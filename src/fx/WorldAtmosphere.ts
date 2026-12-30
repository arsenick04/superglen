import * as THREE from 'three';
import { Quality } from '../core/Quality';
import type { LevelContext } from '../world/Level';
import { hasPhotoSky } from '../world/kota/Sky';

export type AtmospherePreset = 'kota' | 'savana' | 'orchard' | 'beach' | 'zoo';

interface PresetSpec {
  /** Number of 3D drifting cloud clusters in the sky. */
  clouds: number;
  /** Cloud horizontal wrap span (m), altitude range, and drift speed (m/s). */
  cloudSpan: number;
  cloudMinY: number;
  cloudMaxY: number;
  cloudSpeed: number;
  cloudTop: number;
  cloudBot: number;
  /** Floating ambient particles (pollen / petals / golden savanna motes / sea mist). */
  moteColors: readonly number[];
  moteSize: number;
  moteRise: number;
  moteDrift: number;
}

const PRESETS: Record<AtmospherePreset, PresetSpec> = {
  kota: {
    clouds: 16,
    cloudSpan: 340,
    cloudMinY: 42,
    cloudMaxY: 58,
    cloudSpeed: 1.55,
    cloudTop: 0xfffdf6,
    cloudBot: 0xd0e6fb,
    moteColors: [0xfff4b8, 0xffd6e7, 0xffffff, 0xfff8d6],
    moteSize: 0.14,
    moteRise: 0.16,
    moteDrift: 0.55,
  },
  savana: {
    clouds: 12,
    cloudSpan: 240,
    cloudMinY: 36,
    cloudMaxY: 52,
    cloudSpeed: 2.1,
    cloudTop: 0xfff5dc,
    cloudBot: 0xf4cfa0,
    moteColors: [0xffe08a, 0xffc66d, 0xfff4d0],
    moteSize: 0.16,
    moteRise: 0.2,
    moteDrift: 0.9,
  },
  orchard: {
    clouds: 12,
    cloudSpan: 220,
    cloudMinY: 34,
    cloudMaxY: 48,
    cloudSpeed: 1.4,
    cloudTop: 0xfffdf8,
    cloudBot: 0xd4ecff,
    moteColors: [0xffcfe2, 0xfff5c2, 0xffffff, 0xd8f8c4],
    moteSize: 0.15,
    moteRise: 0.14,
    moteDrift: 0.5,
  },
  beach: {
    clouds: 14,
    cloudSpan: 260,
    cloudMinY: 36,
    cloudMaxY: 54,
    cloudSpeed: 2.2,
    cloudTop: 0xffffff,
    cloudBot: 0xc4e8ff,
    moteColors: [0xe6fbff, 0xffffff, 0xbef0ff],
    moteSize: 0.13,
    moteRise: 0.22,
    moteDrift: 0.8,
  },
  zoo: {
    clouds: 14,
    cloudSpan: 240,
    cloudMinY: 36,
    cloudMaxY: 50,
    cloudSpeed: 1.5,
    cloudTop: 0xfffdf6,
    cloudBot: 0xcfe8ff,
    moteColors: [0xfff3b0, 0xd4f7c5, 0xffd9e8, 0xffffff],
    moteSize: 0.14,
    moteRise: 0.17,
    moteDrift: 0.52,
  },
};

const MOTE_VERT = /* glsl */ `
attribute vec3 aColor;
attribute float aPhase;
uniform float uTime;
uniform float uSize;
uniform float uScale;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float dist = max(1.0, -mv.z);
  float fade = smoothstep(18.0, 6.0, dist) * smoothstep(0.6, 2.2, dist);
  vAlpha = fade * (0.48 + 0.34 * sin(uTime * 1.9 + aPhase));
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp((uSize * uScale) / dist, 1.5, 16.0);
}`;

const MOTE_FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 > 1.0) discard;
  float soft = pow(1.0 - r2, 1.8);
  gl_FragColor = vec4(vColor, soft * vAlpha);
}`;

/** Build one stylized fluffy cloud cluster geometry with vertex-shaded warm top and soft sky-blue underside. */
function makeCloudGeometry(topHex: number, botHex: number): THREE.BufferGeometry {
  const puffs: [number, number, number, number, number, number][] = [
    [0.0, 0.45, 0.0, 2.6, 1.55, 2.1],
    [-2.2, 0.1, 0.25, 1.95, 1.2, 1.65],
    [2.1, 0.15, -0.2, 2.05, 1.25, 1.75],
    [-0.95, 0.95, -0.35, 1.65, 1.15, 1.45],
    [1.05, 0.8, 0.4, 1.55, 1.05, 1.35],
  ];
  const base = new THREE.IcosahedronGeometry(1, 1);
  const srcPos = base.attributes.position as THREE.BufferAttribute;
  const srcIdx = base.index;
  const countPer = srcIdx ? srcIdx.count : srcPos.count;
  const totalVerts = countPer * puffs.length;
  const positions = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);
  const topC = new THREE.Color(topHex);
  const botC = new THREE.Color(botHex);
  const tmpC = new THREE.Color();

  let o = 0;
  for (const [ox, oy, oz, sx, sy, sz] of puffs) {
    for (let k = 0; k < countPer; k++) {
      const vi = srcIdx ? srcIdx.getX(k) : k;
      const vx = srcPos.getX(vi);
      let vy = srcPos.getY(vi);
      const vz = srcPos.getZ(vi);
      // Flatten the bottom slightly so clouds feel like plush Nintendo cumulus puffs.
      if (vy < 0) vy *= 0.55;
      const px = ox + vx * sx;
      const py = oy + vy * sy;
      const pz = oz + vz * sz;
      positions[o * 3] = px;
      positions[o * 3 + 1] = py;
      positions[o * 3 + 2] = pz;
      const shade = THREE.MathUtils.clamp((py + 0.6) / 2.6, 0, 1);
      tmpC.copy(botC).lerp(topC, shade);
      colors[o * 3] = tmpC.r;
      colors[o * 3 + 1] = tmpC.g;
      colors[o * 3 + 2] = tmpC.b;
      o++;
    }
  }
  base.dispose();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function hash01(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

interface CloudSlot {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  yaw: number;
  speed: number;
  phase: number;
}

/**
 * Lightweight living-world atmosphere:
 *  - 1 InstancedMesh of slow-drifting 3D stylized fluffy clouds
 *  - 1 Points layer of sunlit biome motes / blossom petals wrapping around the player
 *  - Optional sparkling water arcs & ripples on city fountains (uses the shared sparkle/ring pools: 0 extra draw calls)
 *
 * Skips cloud/mote draw calls on the `tv` tier and allocates nothing per frame.
 */
export class WorldAtmosphere {
  private readonly spec: PresetSpec;
  private readonly cloudMesh: THREE.InstancedMesh | null = null;
  private readonly cloudMat: THREE.MeshBasicMaterial | null = null;
  private readonly cloudSlots: CloudSlot[] = [];
  private readonly dummy = new THREE.Object3D();

  private readonly motePoints: THREE.Points | null = null;
  private readonly motePos: Float32Array | null = null;
  private readonly moteSeed: Float32Array | null = null;
  private readonly moteTime = { value: 0 };
  private readonly moteScale = { value: 400 };

  private readonly fountains: readonly { x: number; y?: number; z: number; r: number }[];
  private readonly rainLines: THREE.LineSegments | null = null;
  private readonly rainMat: THREE.LineBasicMaterial | null = null;
  private readonly rainPos: Float32Array | null = null;
  private readonly rainVel: Float32Array | null = null;
  private readonly rainState: Float32Array | null = null; // [rx, ry, rz] relative to anchor
  private weather: 'clear' | 'rain' = 'clear';
  private rainRippleTimer = 0;
  private fountainTimer = 0;
  private rippleTimer = 0;
  private t = 0;

  constructor(
    private readonly ctx: LevelContext,
    preset: AtmospherePreset,
    opts?: { fountains?: readonly { x: number; y?: number; z: number; r: number }[]; centerX?: number; centerZ?: number },
  ) {
    this.spec = PRESETS[preset];
    this.fountains = opts?.fountains ?? [];
    const cx = opts?.centerX ?? 0;
    const cz = opts?.centerZ ?? 0;
    const disposables: { dispose(): void }[] = [];

    if (Quality.tier !== 'tv') {
      // 1) Stylized 3D drifting clouds (1 draw call).
      const geo = makeCloudGeometry(this.spec.cloudTop, this.spec.cloudBot);
      const mat = new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        fog: true,
        depthWrite: false,
      });
      disposables.push(geo, mat);
      const count = Quality.tier === 'low' ? Math.ceil(this.spec.clouds * 0.6) : this.spec.clouds;
      const mesh = new THREE.InstancedMesh(geo, mat, count);
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.renderOrder = -1;
      const span = this.spec.cloudSpan;
      for (let i = 0; i < count; i++) {
        const s = 1.7 + hash01(i * 13.7 + 1) * 2.2;
        this.cloudSlots.push({
          x: cx + (hash01(i * 7.3 + 2) - 0.5) * span,
          y: this.spec.cloudMinY + hash01(i * 19.1 + 3) * (this.spec.cloudMaxY - this.spec.cloudMinY),
          z: cz + (hash01(i * 11.9 + 4) - 0.5) * span,
          sx: s * (0.95 + hash01(i * 5.1 + 5) * 0.45),
          sy: s * (0.72 + hash01(i * 3.7 + 6) * 0.25),
          sz: s * (0.85 + hash01(i * 9.3 + 7) * 0.35),
          yaw: hash01(i * 17.3 + 8) * Math.PI * 2,
          speed: this.spec.cloudSpeed * (0.72 + hash01(i * 23.1 + 9) * 0.58),
          phase: hash01(i * 29.7 + 10) * Math.PI * 2,
        });
      }
      ctx.root.add(mesh);
      this.cloudMesh = mesh;
      this.cloudMat = mat;
      this.syncClouds(0, cx);

      // 2) Sunlit ambient motes / petals around the player (1 draw call).
      const nMotes = Quality.tier === 'low' ? 28 : 56;
      const mg = new THREE.BufferGeometry();
      const pos = new Float32Array(nMotes * 3);
      const col = new Float32Array(nMotes * 3);
      const phase = new Float32Array(nMotes);
      const seed = new Float32Array(nMotes * 2);
      const tmp = new THREE.Color();
      const palette = this.spec.moteColors;
      for (let i = 0; i < nMotes; i++) {
        pos[i * 3] = cx + (hash01(i * 31.1 + 11) - 0.5) * 24;
        pos[i * 3 + 1] = 0.6 + hash01(i * 37.3 + 12) * 9.5;
        pos[i * 3 + 2] = cz + (hash01(i * 41.7 + 13) - 0.5) * 24;
        tmp.setHex(palette[i % palette.length]);
        col[i * 3] = tmp.r;
        col[i * 3 + 1] = tmp.g;
        col[i * 3 + 2] = tmp.b;
        phase[i] = hash01(i * 43.9 + 14) * Math.PI * 2;
        seed[i * 2] = 0.6 + hash01(i * 47.1 + 15) * 0.9;
        seed[i * 2 + 1] = hash01(i * 53.3 + 16) * Math.PI * 2;
      }
      mg.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
      mg.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
      mg.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
      const mm = new THREE.ShaderMaterial({
        vertexShader: MOTE_VERT,
        fragmentShader: MOTE_FRAG,
        uniforms: {
          uTime: this.moteTime,
          uSize: { value: this.spec.moteSize },
          uScale: this.moteScale,
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      });
      disposables.push(mg, mm);
      const pts = new THREE.Points(mg, mm);
      pts.frustumCulled = false;
      pts.renderOrder = 3;
      pts.onBeforeRender = (renderer, _scene, camera) => {
        this.moteScale.value = renderer.domElement.height * 0.5 * (camera as THREE.PerspectiveCamera).projectionMatrix.elements[5];
      };
      ctx.root.add(pts);
      this.motePoints = pts;
      // Keep Kota daylight crisp and clean (no distracting white flying dots); show subtle fireflies at night only!
      if (preset === 'kota') pts.visible = false;
      this.motePos = pos;
      this.moteSeed = seed;

      // 3) Gentle storybook rain streaks (1 draw call, hidden unless weather === 'rain').
      if (preset === 'kota') {
        const nDrops = Quality.tier === 'low' ? 96 : 168;
        const rPos = new Float32Array(nDrops * 6);
        const rState = new Float32Array(nDrops * 3);
        const rVel = new Float32Array(nDrops);
        for (let i = 0; i < nDrops; i++) {
          rState[i * 3] = (hash01(i * 19.7 + 3) - 0.5) * 28;
          rState[i * 3 + 1] = hash01(i * 23.3 + 7) * 16;
          rState[i * 3 + 2] = (hash01(i * 29.1 + 11) - 0.5) * 28;
          rVel[i] = 11.5 + hash01(i * 37.9 + 5) * 4.5;
        }
        const rg = new THREE.BufferGeometry();
        rg.setAttribute('position', new THREE.BufferAttribute(rPos, 3).setUsage(THREE.DynamicDrawUsage));
        const rm = new THREE.LineBasicMaterial({
          color: 0xdcf4ff,
          transparent: true,
          opacity: 0.52,
          depthWrite: false,
          fog: true,
        });
        disposables.push(rg, rm);
        const lines = new THREE.LineSegments(rg, rm);
        lines.name = 'storybook-rain';
        lines.frustumCulled = false;
        lines.renderOrder = 4;
        lines.visible = false;
        ctx.root.add(lines);
        this.rainLines = lines;
        this.rainMat = rm;
        this.rainPos = rPos;
        this.rainState = rState;
        this.rainVel = rVel;
      }
    }

    ctx.onDispose(() => {
      if (this.cloudMesh) this.cloudMesh.removeFromParent();
      if (this.motePoints) this.motePoints.removeFromParent();
      if (this.rainLines) this.rainLines.removeFromParent();
      for (const d of disposables) d.dispose();
    });
  }

  /** Dim clouds and tint them gently for sunset, night, or rain scenes (e.g. KotaLevel). */
  setMood(mood: 'day' | 'sunset' | 'night', weather: 'clear' | 'rain' = this.weather): void {
    this.weather = weather;
    const rainy = weather === 'rain';
    if (this.motePoints && this.spec === PRESETS.kota) {
      // Cozy golden fireflies appear on clear nights (hide during rain so drops read crisply).
      this.motePoints.visible = mood === 'night' && !rainy;
    }
    if (this.rainLines && this.rainMat) {
      this.rainLines.visible = rainy;
      if (mood === 'night') {
        this.rainMat.color.setHex(0xb8d4ff);
        this.rainMat.opacity = 0.44;
      } else if (mood === 'sunset') {
        this.rainMat.color.setHex(0xffe1c9);
        this.rainMat.opacity = 0.48;
      } else {
        this.rainMat.color.setHex(0xdcf4ff);
        this.rainMat.opacity = 0.54;
      }
    }
    if (!this.cloudMat || !this.cloudMesh) return;
    this.cloudMesh.visible = !(mood === 'day' && !rainy && hasPhotoSky());
    if (mood === 'night') {
      this.cloudMat.color.setHex(rainy ? 0x3b4d78 : 0x52689c);
      this.cloudMat.opacity = rainy ? 0.54 : 0.44;
    } else if (mood === 'sunset') {
      this.cloudMat.color.setHex(rainy ? 0xd4a398 : 0xffcca0);
      this.cloudMat.opacity = 0.90;
    } else {
      this.cloudMat.color.setHex(rainy ? 0xc2d5e8 : 0xffffff);
      this.cloudMat.opacity = rainy ? 0.95 : 0.90;
    }
  }

  private syncClouds(dt: number, anchorX: number): void {
    const mesh = this.cloudMesh;
    if (!mesh) return;
    const half = this.spec.cloudSpan * 0.5;
    const d = this.dummy;
    for (let i = 0; i < this.cloudSlots.length; i++) {
      const c = this.cloudSlots[i];
      c.x += c.speed * dt;
      if (c.x - anchorX > half) c.x -= this.spec.cloudSpan;
      else if (c.x - anchorX < -half) c.x += this.spec.cloudSpan;
      const bob = Math.sin(this.t * 0.45 + c.phase) * 0.45;
      const pulse = 1 + Math.sin(this.t * 0.35 + c.phase * 1.3) * 0.03;
      d.position.set(c.x, c.y + bob, c.z);
      d.rotation.set(0, c.yaw, 0);
      d.scale.set(c.sx * pulse, c.sy, c.sz * pulse);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  update(dt: number, px: number, py: number, pz: number): void {
    this.t += dt;
    this.syncClouds(dt, px);

    if (this.motePoints && this.motePoints.visible && this.motePos && this.moteSeed) {
      this.moteTime.value = this.t;
      const a = this.motePos;
      const s = this.moteSeed;
      const drift = this.spec.moteDrift;
      const rise = this.spec.moteRise;
      for (let i = 0, j = 0; i < a.length; i += 3, j += 2) {
        const sp = s[j];
        const ph = s[j + 1];
        a[i] += (drift * 0.55 + Math.sin(this.t * 0.7 * sp + ph) * drift) * dt;
        a[i + 1] += (rise + Math.cos(this.t * 0.9 * sp + ph) * 0.14) * dt;
        a[i + 2] += Math.cos(this.t * 0.6 * sp + ph * 1.3) * drift * 0.65 * dt;

        let dx = a[i] - px;
        let dy = a[i + 1] - (py + 3.5);
        let dz = a[i + 2] - pz;
        if (dx > 12) dx -= 24;
        else if (dx < -12) dx += 24;
        if (dy > 5.5) dy -= 11;
        else if (dy < -5.5) dy += 11;
        if (dz > 12) dz -= 24;
        else if (dz < -12) dz += 24;
        a[i] = px + dx;
        a[i + 1] = Math.max(0.35, py + 3.5 + dy);
        a[i + 2] = pz + dz;
      }
      (this.motePoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // Gentle storybook rain streaks wrapping smoothly around the player (zero per-frame allocations).
    if (this.rainLines && this.rainLines.visible && this.rainPos && this.rainState && this.rainVel) {
      const rp = this.rainPos;
      const rs = this.rainState;
      const rv = this.rainVel;
      const n = rv.length;
      const windX = 1.35;
      const windZ = 0.55;
      for (let i = 0; i < n; i++) {
        const s3 = i * 3;
        let rx = rs[s3] + windX * dt;
        let ry = rs[s3 + 1] - rv[i] * dt;
        let rz = rs[s3 + 2] + windZ * dt;
        if (ry < 0) ry += 16;
        if (rx > 14) rx -= 28;
        else if (rx < -14) rx += 28;
        if (rz > 14) rz -= 28;
        else if (rz < -14) rz += 28;
        rs[s3] = rx;
        rs[s3 + 1] = ry;
        rs[s3 + 2] = rz;
        const wx = px + rx;
        const wy = Math.max(0.05, py - 0.5 + ry);
        const wz = pz + rz;
        const p6 = i * 6;
        rp[p6] = wx;
        rp[p6 + 1] = wy;
        rp[p6 + 2] = wz;
        rp[p6 + 3] = wx - windX * 0.052;
        rp[p6 + 4] = wy + 0.68;
        rp[p6 + 5] = wz - windZ * 0.052;
      }
      (this.rainLines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

      // Occasional soft raindrop rings on the ground around Glen (uses shared GroundRings pool: 0 extra draw calls).
      this.rainRippleTimer -= dt;
      if (this.rainRippleTimer <= 0) {
        this.rainRippleTimer = 0.22;
        const ang = hash01(this.t * 17.3) * Math.PI * 2;
        const rad = 1.6 + hash01(this.t * 31.7 + 1.4) * 9.5;
        this.ctx.fx.rings.spawn(px + Math.cos(ang) * rad, py + 0.05, pz + Math.sin(ang) * rad, 0.52, 0.45, 0xc8ebff, 0.34);
      }
    }

    // Live sparkling water arcs & ripples for nearby city fountains (0 extra draw calls).
    if (this.fountains.length > 0 && Quality.tier !== 'tv') {
      this.fountainTimer -= dt;
      this.rippleTimer -= dt;
      if (this.fountainTimer <= 0) {
        this.fountainTimer = 0.16;
        for (let i = 0; i < this.fountains.length; i++) {
          const f = this.fountains[i];
          const dx = f.x - px;
          const dz = f.z - pz;
          if (dx * dx + dz * dz > 48 * 48) continue;
          const fy = f.y ?? 0;
          this.ctx.fx.sparkles.burst(f.x, fy + 1.75, f.z, 3, 1.4, 0xd8f8ff, { life: 0.75, up: 3.1, gravity: 7.2 });
          if (this.rippleTimer <= 0) {
            this.ctx.fx.rings.spawn(f.x, fy + 0.48, f.z, Math.max(1.8, f.r * 0.72), 1.05, 0xa8ecff, 0.45);
          }
        }
        if (this.rippleTimer <= 0) this.rippleTimer = 0.95;
      }
    }
  }
}
