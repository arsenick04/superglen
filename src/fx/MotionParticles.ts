import * as THREE from 'three';
import { Quality } from '../core/Quality';
import { PlayerConfig } from '../player/PlayerConfig';
import type { FootSurface } from '../audio/Sfx';
import type { LevelContext } from '../world/Level';

const POOL = 128;
const FEET_OFFSET = PlayerConfig.height / 2;

/** Tiny radial soft-glow sprite (32x32, 0 network requests) so particles look like silky dust puffs, droplets & stardust. */
function makeSoftSprite(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(16, 16, 1, 16, 16, 15);
    grad.addColorStop(0.0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.72)');
    grad.addColorStop(0.8, 'rgba(255,255,255,0.20)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const VERT = /* glsl */ `
attribute float aSize;
attribute float aAlpha;
varying vec3 vCol;
varying float vAlpha;
void main() {
  vCol = color;
  vAlpha = aAlpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = clamp(aSize * (290.0 / max(-mv.z, 1.0)), 1.5, 42.0);
  gl_Position = projectionMatrix * mv;
}
`;

const FRAG = /* glsl */ `
uniform sampler2D uSprite;
varying vec3 vCol;
varying float vAlpha;
void main() {
  if (vAlpha <= 0.01) discard;
  vec4 s = texture2D(uSprite, gl_PointCoord);
  float a = s.a * vAlpha;
  if (a <= 0.01) discard;
  gl_FragColor = vec4(vCol * s.rgb, a);
  #include <colorspace_fragment>
}
`;

/**
 * Surface-aware dynamic locomotion particles (1 draw call, 0 per-frame heap allocations):
 * - Bike & Skateboard wheels: water spray droplets in rain, warm road dust, green grass flecks, golden beach sand puffs.
 * - Running feet: subtle rhythmic surface-matched puffs.
 * - Superglen flight: radiant golden-amber & coral Barongsai stardust + wind wisps trailing behind boots.
 */
export class MotionParticles {
  private readonly points: THREE.Points;
  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.ShaderMaterial;
  private readonly sprite: THREE.CanvasTexture;
  private readonly pos: Float32Array;
  private readonly col: Float32Array;
  private readonly size: Float32Array;
  private readonly alpha: Float32Array;
  private readonly vx = new Float32Array(POOL);
  private readonly vy = new Float32Array(POOL);
  private readonly vz = new Float32Array(POOL);
  private readonly age = new Float32Array(POOL);
  private readonly life = new Float32Array(POOL);
  private readonly baseSize = new Float32Array(POOL);
  private readonly baseAlpha = new Float32Array(POOL);
  private readonly grav = new Float32Array(POOL);
  private readonly posAttr: THREE.BufferAttribute;
  private readonly colAttr: THREE.BufferAttribute;
  private readonly sizeAttr: THREE.BufferAttribute;
  private readonly alphaAttr: THREE.BufferAttribute;
  private cursor = 0;
  private emitAcc = 0;
  private wasAirborneRide = false;
  private activeCount = 0;

  constructor(ctx: LevelContext) {
    this.pos = new Float32Array(POOL * 3);
    this.col = new Float32Array(POOL * 3);
    this.size = new Float32Array(POOL);
    this.alpha = new Float32Array(POOL);
    this.life.fill(0);

    this.geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.pos, 3);
    this.colAttr = new THREE.BufferAttribute(this.col, 3);
    this.sizeAttr = new THREE.BufferAttribute(this.size, 1);
    this.alphaAttr = new THREE.BufferAttribute(this.alpha, 1);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.colAttr.setUsage(THREE.DynamicDrawUsage);
    this.sizeAttr.setUsage(THREE.DynamicDrawUsage);
    this.alphaAttr.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', this.posAttr);
    this.geo.setAttribute('color', this.colAttr);
    this.geo.setAttribute('aSize', this.sizeAttr);
    this.geo.setAttribute('aAlpha', this.alphaAttr);

    this.sprite = makeSoftSprite();
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uSprite: { value: this.sprite } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.name = 'player-motion-particles';
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this.points.visible = false;
    ctx.root.add(this.points);

    ctx.onDispose(() => {
      this.geo.dispose();
      this.mat.dispose();
      this.sprite.dispose();
    });
  }

  private spawn(
    x: number, y: number, z: number,
    vx: number, vy: number, vz: number,
    r: number, g: number, b: number,
    size: number, life: number, alpha: number, grav: number,
  ): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % POOL;
    const i3 = i * 3;
    this.pos[i3] = x;
    this.pos[i3 + 1] = y;
    this.pos[i3 + 2] = z;
    this.col[i3] = r;
    this.col[i3 + 1] = g;
    this.col[i3 + 2] = b;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.vz[i] = vz;
    this.age[i] = 0;
    this.life[i] = life;
    this.baseSize[i] = size;
    this.baseAlpha[i] = alpha;
    this.grav[i] = grav;
    this.size[i] = size;
    this.alpha[i] = alpha;
  }

  /** Step particles and emit surface-matched spray/dust/stardust (zero allocations). */
  update(
    dt: number,
    player: LevelContext['player'],
    surface: FootSurface,
    rainy: boolean,
    inWater: boolean,
  ): void {
    if (Quality.cheapMaterials) {
      this.points.visible = false;
      return;
    }

    const p = player.visualPosition;
    const v = player.velocity;
    const hSpeed = Math.hypot(v.x, v.z);
    const riding = player.rideKind !== 'none';
    const flying = player.flight.isFlying;
    const density = Quality.tier === 'low' ? 0.55 : 1.0;

    // Skateboard / bike landing burst (crisp playful puff/spark when touching down from an ollie or hop!).
    if (riding && this.wasAirborneRide && player.grounded && !inWater) {
      const n = Quality.tier === 'low' ? 5 : 9;
      for (let k = 0; k < n; k++) {
        const ang = (k / n) * Math.PI * 2 + Math.random() * 0.4;
        const spd = 1.1 + Math.random() * 1.4;
        const spark = player.rideKind === 'skateboard' && k % 2 === 0;
        this.spawn(
          p.x + Math.cos(ang) * 0.22,
          (p.y - FEET_OFFSET) + 0.08,
          p.z + Math.sin(ang) * 0.22,
          Math.cos(ang) * spd,
          0.9 + Math.random() * 1.1,
          Math.sin(ang) * spd,
          spark ? 1.0 : rainy ? 0.85 : 0.96,
          spark ? 0.86 : rainy ? 0.94 : 0.91,
          spark ? 0.36 : rainy ? 1.0 : 0.78,
          spark ? 0.24 : 0.34,
          0.36 + Math.random() * 0.20,
          spark ? 0.92 : 0.58,
          spark ? 4.2 : 2.6,
        );
      }
    }
    this.wasAirborneRide = riding && !player.grounded;

    // Continuous emission based on locomotion & ground surface.
    if (flying && hSpeed > 2.6) {
      // Superglen flight: radiant golden-amber stardust + airy wind wisps trailing behind jet boots!
      const rate = (16 + Math.min(hSpeed, 14) * 1.4) * density;
      this.emitAcc += dt * rate;
      const inv = 1 / Math.max(hSpeed, 0.001);
      const bx = -v.x * inv;
      const bz = -v.z * inv;
      const rx = -bz;
      const rz = bx;
      while (this.emitAcc >= 1) {
        this.emitAcc -= 1;
        const side = (Math.random() < 0.5 ? -1 : 1) * (0.14 + Math.random() * 0.16);
        const gold = Math.random() < 0.68;
        this.spawn(
          p.x + bx * 0.35 + rx * side,
          (p.y - FEET_OFFSET) + 0.16 + Math.random() * 0.35,
          p.z + bz * 0.35 + rz * side,
          bx * (1.8 + Math.random() * 1.6) + rx * (Math.random() - 0.5) * 0.9,
          -0.25 + (Math.random() - 0.5) * 0.7,
          bz * (1.8 + Math.random() * 1.6) + rz * (Math.random() - 0.5) * 0.9,
          gold ? 1.0 : 0.96,
          gold ? (0.76 + Math.random() * 0.18) : 0.97,
          gold ? 0.28 : 1.0,
          gold ? (0.24 + Math.random() * 0.16) : (0.34 + Math.random() * 0.18),
          0.34 + Math.random() * 0.26,
          gold ? 0.88 : 0.42,
          0.2,
        );
      }
    } else if (!inWater && player.grounded && (riding ? hSpeed > 1.8 : hSpeed > 2.7)) {
      const rate = (riding ? 14 + Math.min(hSpeed, 12) * 2.2 : 6 + Math.min(hSpeed, 8) * 0.9) * density;
      this.emitAcc += dt * rate;
      const inv = 1 / Math.max(hSpeed, 0.001);
      const bx = -v.x * inv;
      const bz = -v.z * inv;
      const rx = -bz;
      const rz = bx;
      const rearDist = player.rideKind === 'bike' ? 0.52 : player.rideKind === 'skateboard' ? 0.34 : 0.18;
      while (this.emitAcc >= 1) {
        this.emitAcc -= 1;
        const spread = (Math.random() - 0.5) * (riding ? 0.28 : 0.22);
        const kick = (riding ? 1.35 : 0.55) + Math.random() * (riding ? 1.55 : 0.5);
        const up = (rainy ? 1.65 : riding ? 0.95 : 0.58) + Math.random() * (rainy ? 1.25 : 0.75);
        let r = 0.94, g = 0.90, b = 0.80, sz = 0.32, al = 0.46, gr = 2.2, lf = 0.44;
        if (rainy && (surface === 'asphalt' || surface === 'wood')) {
          // Crisp sparkling rain spray off wheels & running shoes!
          r = 0.84; g = 0.94; b = 1.0;
          sz = riding ? 0.24 + Math.random() * 0.14 : 0.18 + Math.random() * 0.10;
          al = 0.72; gr = 6.2; lf = 0.36 + Math.random() * 0.16;
        } else if (surface === 'grass') {
          // Fresh sunlit meadow grass flecks & petals!
          const fresh = Math.random() < 0.75;
          r = fresh ? 0.52 : 0.96; g = fresh ? 0.84 : 0.88; b = fresh ? 0.34 : 0.44;
          sz = 0.22 + Math.random() * 0.14;
          al = 0.62; gr = 4.5; lf = 0.40 + Math.random() * 0.20;
        } else if (surface === 'sand') {
          // Warm golden beach sand grains!
          r = 0.98; g = 0.88; b = 0.64;
          sz = 0.28 + Math.random() * 0.16;
          al = 0.60; gr = 4.2; lf = 0.42 + Math.random() * 0.18;
        } else {
          // Warm dry road/sidewalk dust wisp.
          r = 0.93; g = 0.90; b = 0.84;
          sz = (riding ? 0.32 : 0.24) + Math.random() * 0.16;
          al = riding ? 0.44 : 0.30; gr = 1.1; lf = 0.42 + Math.random() * 0.20;
        }
        this.spawn(
          p.x + bx * rearDist + rx * spread,
          (p.y - FEET_OFFSET) + 0.06,
          p.z + bz * rearDist + rz * spread,
          bx * kick + rx * (Math.random() - 0.5) * 0.85,
          up,
          bz * kick + rz * (Math.random() - 0.5) * 0.85,
          r, g, b, sz, lf, al, gr,
        );
      }
    } else {
      this.emitAcc = 0;
    }

    // Integrate active particles (0 allocations).
    let alive = 0;
    for (let i = 0; i < POOL; i++) {
      const l = this.life[i];
      if (l <= 0) {
        this.alpha[i] = 0;
        continue;
      }
      const a = this.age[i] + dt;
      if (a >= l) {
        this.life[i] = 0;
        this.alpha[i] = 0;
        continue;
      }
      this.age[i] = a;
      alive++;
      const i3 = i * 3;
      this.vy[i] -= this.grav[i] * dt;
      const drag = Math.max(0, 1 - dt * 2.1);
      this.vx[i] *= drag;
      this.vz[i] *= drag;
      this.pos[i3] += this.vx[i] * dt;
      this.pos[i3 + 1] += this.vy[i] * dt;
      this.pos[i3 + 2] += this.vz[i] * dt;
      const u = a / l;
      // Gently expand dust puffs while droplets stay crisp; fade smoothly to zero.
      const puffScale = this.grav[i] < 2.5 ? 1.0 + u * 0.9 : 1.0 - u * 0.35;
      this.size[i] = this.baseSize[i] * puffScale;
      this.alpha[i] = this.baseAlpha[i] * (1.0 - u) * (1.0 - u * 0.35);
    }

    const hadActive = this.activeCount > 0;
    this.activeCount = alive;
    this.points.visible = alive > 0;
    if (alive > 0 || hadActive) {
      this.posAttr.needsUpdate = true;
      this.colAttr.needsUpdate = true;
      this.sizeAttr.needsUpdate = true;
      this.alphaAttr.needsUpdate = true;
    }
  }
}
