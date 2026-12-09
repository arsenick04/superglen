import * as THREE from 'three';
import type { Input } from '../../input/Input';
import type { Player } from '../Player';

export const ShieldConfig = {
  /** One press gives a child time to move through an entire attack pattern. */
  duration: 3,
  /** Walking/flying speed while the dome is up. */
  speedScale: 0.6,
  /** Shell radius (m) and how far in front of the capsule centre the dome is centred. */
  radius: 1.25,
  forward: 0,
  popIn: 0.2,
  popOut: 0.12,
} as const;

const SHIELD_VERT = /* glsl */ `
varying vec3 vLocal;
varying vec3 vNorm;
varying vec3 vView;
void main() {
  vLocal = position;
  vNorm = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SHIELD_FRAG = /* glsl */ `
uniform float uTime;
uniform float uFlash;
uniform float uOpacity;
varying vec3 vLocal;
varying vec3 vNorm;
varying vec3 vView;

// Lightweight procedural hexagonal distance (0 at hex edge, >0 inside cell).
float hexEdge(vec2 p) {
  p.x *= 1.1547;
  p.y += mod(floor(p.x), 2.0) * 0.5;
  vec2 f = abs(fract(p) - 0.5);
  return abs(max(f.x * 1.5 + f.y, f.y * 2.0) - 1.0);
}

void main() {
  float ndv = abs(dot(normalize(vNorm), normalize(vView)));
  float fresnel = pow(1.0 - ndv, 2.2);

  // Spherical UV for crisp hex honeycomb across the dome.
  float ang = atan(vLocal.z, vLocal.x);
  vec2 uv = vec2(ang * 2.8, vLocal.y * 4.5);
  float edge = 1.0 - smoothstep(0.02, 0.14, hexEdge(uv));

  // Upward holographic scan band + impact shockwave pulse.
  float scan = smoothstep(0.75, 1.0, sin(vLocal.y * 5.0 - uTime * 4.5));
  float ripple = uFlash * (0.55 + 0.45 * sin(vLocal.y * 18.0 - uTime * 28.0));

  vec3 baseCol = mix(vec3(0.08, 0.58, 1.0), vec3(0.45, 0.94, 1.0), fresnel * 0.75 + edge * 0.35);
  vec3 col = baseCol + vec3(0.55, 0.95, 1.0) * (edge * 0.42 + scan * 0.25);
  col = mix(col, vec3(1.0, 0.92, 0.48), clamp(ripple * 0.75, 0.0, 1.0));

  float alpha = (0.14 + fresnel * 0.66 + edge * 0.20 + scan * 0.12 + ripple * 0.35) * uOpacity;
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
}`;

/**
 * Perisai cahaya: one press raises a holographic hex-energy dome around Superglen for three seconds.
 * While raised: 60% speed, no laser, and incoming projectiles bounce back from every direction.
 *
 * Events: player.skills 'shieldUp' / 'shieldDown' / 'shieldBlock'. State: player.skills.shield.up.
 */
export class Shield {
  private readonly group = new THREE.Group();
  private readonly dome: THREE.Mesh;
  private readonly mat: THREE.ShaderMaterial;
  private upTime = 0;
  /** Visual animation clocks: 0..1 pop progress. */
  private pop = 0;
  private flash = 0;
  private t = 0;
  private warming = false;
  private lastBlocks = 0;

  constructor(
    scene: THREE.Scene,
    private readonly player: Player,
    private readonly input: Input,
  ) {
    this.mat = new THREE.ShaderMaterial({
      vertexShader: SHIELD_VERT,
      fragmentShader: SHIELD_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uFlash: { value: 0 },
        uOpacity: { value: 0 },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), this.mat);
    this.dome.renderOrder = 4;
    this.dome.frustumCulled = false;
    this.group.add(this.dome);
    this.group.visible = false;
    scene.add(this.group);
    player.skills.shield.radius = ShieldConfig.radius;
  }

  get isUp(): boolean {
    return this.player.skills.shield.up;
  }

  private canRaise(): boolean {
    const p = this.player;
    return p.skills.unlocked.shield && p.mode === 'superglen' && p.inputEnabled;
  }

  /** Fixed step, BEFORE the player moves (it sets the speed scale). */
  fixedUpdate(dt: number): void {
    const hub = this.player.skills;
    const st = hub.shield;
    const can = this.canRaise();
    const want = can && this.input.wasPressed('shield');
    if (!st.up) {
      if (want) {
        st.up = true;
        this.upTime = 0;
        hub.emit('shieldUp', undefined);
      }
    } else {
      this.upTime += dt;
      if (!can || this.upTime >= ShieldConfig.duration) {
        st.up = false;
        hub.emit('shieldDown', undefined);
      }
    }
    this.player.speedScale = st.up ? ShieldConfig.speedScale : 1;

    // Dome follows the body (latest physics state).
    const p = this.player.position;
    const yaw = this.player.facing;
    st.yaw = yaw;
    st.x = p.x + Math.sin(yaw) * ShieldConfig.forward;
    st.y = p.y;
    st.z = p.z + Math.cos(yaw) * ShieldConfig.forward;
  }

  /** Per rendered frame: follow the interpolated body, pop-in/out animation, hex-energy shimmer & block flash. */
  update(dt: number): void {
    const st = this.player.skills.shield;
    const blocks = this.player.skills.stats.shieldBlocks;
    if (blocks !== this.lastBlocks) {
      this.lastBlocks = blocks;
      this.flash = 1; // a shot just bounced: gold-cyan shockwave ripple across the dome
    }
    const target = st.up ? 1 : 0;
    const rate = st.up ? 1 / ShieldConfig.popIn : 1 / ShieldConfig.popOut;
    this.pop += Math.sign(target - this.pop) * Math.min(Math.abs(target - this.pop), dt * rate);
    this.group.visible = this.warming || this.pop > 0.001;
    if (this.pop <= 0.001) return;
    this.t += dt;
    this.flash = Math.max(0, this.flash - dt * 3.2);
    const v = this.player.visualPosition;
    const yaw = this.player.object.rotation.y;
    this.group.position.set(v.x + Math.sin(yaw) * ShieldConfig.forward, v.y, v.z + Math.cos(yaw) * ShieldConfig.forward);
    this.group.rotation.y = yaw + this.t * 0.35;
    // easeOutBack on the way in, plain shrink on the way out.
    const x = this.pop;
    const s = st.up ? 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2) : x;
    const r = ShieldConfig.radius;
    this.group.scale.set(r * s, r * s * 0.95, r * s);
    this.mat.uniforms.uTime.value = this.t;
    this.mat.uniforms.uFlash.value = this.flash;
    this.mat.uniforms.uOpacity.value = Math.min(1, (0.9 + 0.1 * Math.sin(this.t * 8)) * Math.min(1, this.pop * 1.5));
  }

  warm(on: boolean): void {
    this.warming = on;
    this.group.visible = on || this.pop > 0.001;
  }
}
