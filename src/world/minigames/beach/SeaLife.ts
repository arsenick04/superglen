import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Quality } from '../../../core/Quality';
import { SEA, mulberry, patchSea, seabedY, seaUniforms, tierCount } from './SeaShared';
import { loadSeaModels, type SeaModelName } from './SeaModels';

type Disposables = { dispose(): void }[];

/** One fish: small body (length 1 along +Z), flat tail, dorsal fin and two eyes. Vertex colours: body white, eyes dark. */
function fishGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const paint = (g: THREE.BufferGeometry, r: number, gr: number, b: number): THREE.BufferGeometry => {
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    const n = g.attributes.position.count;
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      c[i * 3] = r;
      c[i * 3 + 1] = gr;
      c[i * 3 + 2] = b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return g;
  };
  const body = paint(new THREE.SphereGeometry(0.5, 10, 7), 1, 1, 1);
  body.scale(0.34, 0.52, 0.86);
  // Paler belly: darken the back a little.
  const bp = body.attributes.position as THREE.BufferAttribute;
  const bc = body.attributes.color as THREE.BufferAttribute;
  for (let i = 0; i < bp.count; i++) {
    const k = 0.78 + 0.22 * Math.min(1, Math.max(0, (0.26 - bp.getY(i)) / 0.5 + 0.5));
    bc.setXYZ(i, k, k, k);
  }
  body.translate(0, 0, 0.1);
  parts.push(body);
  const tail = paint(new THREE.ConeGeometry(0.3, 0.42, 4), 0.92, 0.92, 0.92);
  tail.rotateX(Math.PI / 2); // apex toward the body (+Z), wide end points back
  tail.scale(0.12, 1.15, 1);
  tail.translate(0, 0, -0.52);
  parts.push(tail);
  const fin = paint(new THREE.ConeGeometry(0.14, 0.3, 4), 0.9, 0.9, 0.9);
  fin.rotateX(-Math.PI / 2);
  fin.scale(0.18, 1, 1);
  fin.translate(0, 0.27, -0.02);
  parts.push(fin);
  for (const s of [-1, 1]) {
    const eye = paint(new THREE.SphereGeometry(0.055, 6, 5), 0.04, 0.04, 0.06);
    eye.translate(s * 0.15, 0.08, 0.38);
    parts.push(eye);
  }
  const g = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  return g;
}

const WHITE = new THREE.Color(0xffffff);

interface School {
  cx: number;
  cz: number;
  cy: number;
  ax: number;
  az: number;
  w1: number;
  w2: number;
  ph: number;
  first: number;
  n: number;
  /** Orbit radius of the school (m). */
  rad: number;
  size: number;
  speed: number;
}

/** Soft-bounded fish schools drawn as ONE instanced mesh; they swirl around a wandering centre and swim away from the diver. */
export class FishSchools {
  /** One instanced mesh per species: 0 tintable reef fish, 1 Moorish idol, 2 cardinal fish (swapped to the CC0 models when loaded). */
  readonly group = new THREE.Group();
  private readonly meshes: THREE.InstancedMesh[] = [];
  private readonly specCount: number[] = [0, 0, 0];
  private readonly spec: Uint8Array;
  private readonly slot: Uint16Array;
  private readonly fallbackCol: THREE.Color[][] = [[], [], []];
  /** True once the real models replaced the procedural stand-in. */
  modelsLoaded = false;
  readonly count: number;
  private readonly schools: School[] = [];
  // Per-fish state (flat arrays, nothing allocated per frame).
  private readonly pos: Float32Array;
  private readonly prev: Float32Array;
  private readonly flee: Float32Array;
  private readonly vel: Float32Array;
  private readonly orbA: Float32Array;
  private readonly orbR: Float32Array;
  private readonly orbH: Float32Array;
  private readonly orbW: Float32Array;
  private readonly sch: Uint8Array;
  private readonly sc: Float32Array;
  private readonly big: Uint8Array;
  private t = 0;
  fleeing = 0;

  constructor(disposables: Disposables) {
    const total = tierCount(170, 36);
    this.count = total;
    const phase = new Float32Array(total);
    const rnd = mulberry(4242);
    for (let i = 0; i < total; i++) phase[i] = rnd() * 6.28;
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.45, metalness: 0.1 });
    disposables.push(mat);
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = seaUniforms.uTime;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aPhase;\nuniform float uTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          {
            float w = clamp(0.1 - position.z, 0.0, 1.0);
            float s = sin(uTime * 9.0 + aPhase);
            transformed.x += s * w * w * 0.9;
            transformed.x += sin(uTime * 9.0 + aPhase + position.z * 5.0) * 0.03;
          }`,
        );
    };
    mat.customProgramCacheKey = () => 'seafish';
    this.disposables = disposables;

    this.spec = new Uint8Array(total);
    this.slot = new Uint16Array(total);
    this.pos = new Float32Array(total * 3);
    this.prev = new Float32Array(total * 3);
    this.flee = new Float32Array(total * 3);
    this.vel = new Float32Array(total * 3);
    this.orbA = new Float32Array(total);
    this.orbR = new Float32Array(total);
    this.orbH = new Float32Array(total);
    this.orbW = new Float32Array(total);
    this.sch = new Uint8Array(total);
    this.sc = new Float32Array(total);
    this.big = new Uint8Array(total);

    // School layout: centre x, z, depth, count share, species (0 tintable reef fish, 1 Moorish idol, 2 cardinal fish), colours, fish length (m).
    const defs: { x: number; z: number; y: number; share: number; sp: number; cols: number[]; size: number; rad: number; speed: number }[] = [
      { x: -7, z: -10, y: -2.2, share: 0.14, sp: 1, cols: [0xffd23f, 0xffe066], size: 0.3, rad: 1.6, speed: 0.7 },
      { x: 8, z: -13, y: -2.8, share: 0.16, sp: 0, cols: [0x4dabf7, 0x74c0fc, 0x3b82f6], size: 0.28, rad: 1.7, speed: 0.6 },
      { x: -2, z: -20, y: -3.6, share: 0.14, sp: 2, cols: [0xff8c42, 0xff6b35], size: 0.26, rad: 1.5, speed: 0.8 },
      { x: 11, z: -25, y: -4.2, share: 0.13, sp: 0, cols: [0xe9ecef, 0xced4da, 0xa5d8ff], size: 0.24, rad: 2.2, speed: 0.55 },
      { x: -11, z: -28, y: -3.4, share: 0.14, sp: 0, cols: [0xff6bcb, 0xf783ac], size: 0.3, rad: 1.7, speed: 0.65 },
      { x: 2, z: -33, y: -4.8, share: 0.15, sp: 0, cols: [0x38d9a9, 0x20c997, 0x69db7c], size: 0.28, rad: 1.8, speed: 0.6 },
      { x: -4, z: -40, y: -5.4, share: 0.12, sp: 1, cols: [0xffd23f, 0x4dabf7], size: 0.34, rad: 2.0, speed: 0.5 },
    ];
    const bigCount = Math.max(2, Math.round(total * 0.025));
    const body = total - bigCount;
    let idx = 0;
    const colors: THREE.Color[] = new Array<THREE.Color>(total);
    const take = (i: number, sp: number): void => {
      this.spec[i] = sp;
      this.slot[i] = this.specCount[sp]++;
    };
    for (let s = 0; s < defs.length; s++) {
      const d = defs[s];
      const n = s === defs.length - 1 ? body - idx : Math.max(3, Math.round(body * d.share));
      this.schools.push({
        cx: d.x,
        cz: d.z,
        cy: d.y,
        ax: 4 + rnd() * 4,
        az: 3 + rnd() * 4,
        w1: 0.12 + rnd() * 0.1,
        w2: 0.09 + rnd() * 0.1,
        ph: rnd() * 6.28,
        first: idx,
        n,
        rad: d.rad,
        size: d.size,
        speed: d.speed,
      });
      for (let k = 0; k < n && idx < body; k++, idx++) {
        this.sch[idx] = s;
        take(idx, d.sp);
        this.orbA[idx] = rnd() * 6.28;
        this.orbR[idx] = d.rad * (0.25 + rnd() * 0.85);
        this.orbH[idx] = (rnd() - 0.5) * 1.5;
        this.orbW[idx] = d.speed * (0.7 + rnd() * 0.6) * (rnd() < 0.5 ? 1 : -1) * 0.75 + (rnd() < 0.5 ? 0.3 : -0.3);
        this.sc[idx] = d.size * (0.8 + rnd() * 0.4);
        colors[idx] = new THREE.Color(d.cols[(rnd() * d.cols.length) | 0]);
      }
    }
    // A few big lazy fish (do not flee, swim wide slow circles).
    const bigCols = [0x5c7cfa, 0xf59f00, 0x12b886];
    for (let b = 0; b < bigCount; b++, idx++) {
      this.sch[idx] = 0;
      take(idx, 0);
      this.big[idx] = 1;
      this.orbA[idx] = rnd() * 6.28;
      this.orbR[idx] = 8 + rnd() * 6;
      this.orbH[idx] = 0;
      this.orbW[idx] = (rnd() < 0.5 ? 1 : -1) * (0.09 + rnd() * 0.05);
      this.sc[idx] = 0.9 + rnd() * 0.5;
      colors[idx] = new THREE.Color(bigCols[b % bigCols.length]);
    }
    // One instanced mesh per species, procedural stand-in geometry first (swapped for the CC0 models when they arrive).
    const phaseBySpec: Float32Array[] = [0, 1, 2].map((sp) => new Float32Array(Math.max(1, this.specCount[sp])));
    for (let i = 0; i < total; i++) {
      this.fallbackCol[this.spec[i]][this.slot[i]] = colors[i];
      phaseBySpec[this.spec[i]][this.slot[i]] = phase[i];
    }
    for (let sp = 0; sp < 3; sp++) {
      const geo = fishGeometry();
      geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phaseBySpec[sp], 1));
      const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, this.specCount[sp]));
      mesh.count = this.specCount[sp];
      mesh.frustumCulled = false;
      this.meshes.push(mesh);
      this.group.add(mesh);
    }
    this.phaseBySpec = phaseBySpec;
    this.marr = this.meshes.map((m) => m.instanceMatrix.array as Float32Array);
    this.paintColors(false);
    void loadSeaModels().then((models) => this.useModels(models));
    this.update(0, 0, -99, -99, false);
    for (let i = 0; i < total; i++) {
      this.prev[i * 3] = this.pos[i * 3];
      this.prev[i * 3 + 1] = this.pos[i * 3 + 1];
      this.prev[i * 3 + 2] = this.pos[i * 3 + 2];
    }
  }

  /** `px,py,pz`: the diver; fish within about 4.5 m swim away (gently), the rest keep schooling. */
  update(dt: number, px: number, py: number, pz: number, near: boolean): void {
    this.t += dt;
    const t = this.t;
    const pos = this.pos;
    const prev = this.prev;
    const flee = this.flee;
    const vel = this.vel;
    const marr = this.marr;
    const R = 4.6;
    const decay = dt > 0 ? Math.exp(-dt * 0.9) : 1;
    let fleeing = 0;
    for (let i = 0; i < this.count; i++) {
      const o = i * 3;
      const sc = this.schools[this.sch[i]];
      const isBig = this.big[i] === 1;
      let cx: number;
      let cz: number;
      let cy: number;
      if (isBig) {
        cx = 0;
        cz = -24;
        cy = -5.2;
      } else {
        cx = sc.cx + Math.sin(t * sc.w1 + sc.ph) * sc.ax;
        cz = sc.cz + Math.cos(t * sc.w2 + sc.ph * 1.7) * sc.az;
        cy = sc.cy + Math.sin(t * 0.21 + sc.ph) * 0.8;
      }
      const a = this.orbA[i] + t * this.orbW[i];
      const r = this.orbR[i] * (isBig ? 1 : 1 + 0.2 * Math.sin(t * 0.7 + i));
      let x = cx + Math.cos(a) * r * (isBig ? 1.4 : 1);
      let z = cz + Math.sin(a) * r;
      let y = cy + this.orbH[i] + Math.sin(t * 0.9 + i * 1.7) * 0.25;
      // Fish swim away from the diver: an offset that grows while the diver is close and fades afterwards.
      if (!isBig && near) {
        const dx = x + flee[o] - px;
        const dy = y + flee[o + 1] - py;
        const dz = z + flee[o + 2] - pz;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < R * R && d2 > 1e-4) {
          const d = Math.sqrt(d2);
          const push = (1 - d / R) * 5.5 * dt;
          flee[o] += (dx / d) * push;
          flee[o + 1] += (dy / d) * push * 0.5;
          flee[o + 2] += (dz / d) * push;
          fleeing++;
        }
      }
      flee[o] *= decay;
      flee[o + 1] *= decay;
      flee[o + 2] *= decay;
      x += flee[o];
      y += flee[o + 1];
      z += flee[o + 2];
      // Stay in the sea: inside the buoys, under the surface, above the floor.
      x = Math.min(SEA.maxX - 0.8, Math.max(SEA.minX + 0.8, x));
      z = Math.min(-1.5, Math.max(SEA.minZ + 0.8, z));
      y = Math.min(-0.4, Math.max(seabedY(x, z) + 0.35, y));
      pos[o] = x;
      pos[o + 1] = y;
      pos[o + 2] = z;
      // Heading from the real motion, smoothed.
      if (dt > 0) {
        const k = 1 - Math.exp(-dt * 6);
        vel[o] += ((x - prev[o]) / dt - vel[o]) * k;
        vel[o + 1] += ((y - prev[o + 1]) / dt - vel[o + 1]) * k;
        vel[o + 2] += ((z - prev[o + 2]) / dt - vel[o + 2]) * k;
      }
      prev[o] = x;
      prev[o + 1] = y;
      prev[o + 2] = z;
      const vx = vel[o];
      const vy = vel[o + 1];
      const vz = vel[o + 2];
      const hs = Math.hypot(vx, vz);
      const yaw = hs > 0.02 ? Math.atan2(vx, vz) : 0;
      const pit = hs > 0.02 ? -Math.atan2(vy, hs) * 0.8 : 0;
      const s = Math.sin(yaw);
      const c = Math.cos(yaw);
      const sp = Math.sin(pit);
      const cp = Math.cos(pit);
      const sz = this.sc[i];
      const m = marr[this.spec[i]];
      const e = this.slot[i] * 16;
      m[e] = c * sz * 0.85;
      m[e + 1] = 0;
      m[e + 2] = -s * sz * 0.85;
      m[e + 3] = 0;
      m[e + 4] = s * sp * sz * 0.85;
      m[e + 5] = cp * sz * 0.85;
      m[e + 6] = c * sp * sz * 0.85;
      m[e + 7] = 0;
      m[e + 8] = s * cp * sz * 1.2;
      m[e + 9] = -sp * sz * 1.2;
      m[e + 10] = c * cp * sz * 1.2;
      m[e + 11] = 0;
      m[e + 12] = x;
      m[e + 13] = y;
      m[e + 14] = z;
      m[e + 15] = 1;
    }
    this.fleeing = fleeing;
    for (let sp = 0; sp < 3; sp++) this.meshes[sp].instanceMatrix.needsUpdate = true;
  }

  private phaseBySpec: Float32Array[] = [];
  private marr: Float32Array[] = [];
  private disposables: Disposables;

  /** Instance colours: the stand-in fish use the school colours; the real species models bring their own colours (white tint), the grey reef fish are tinted. */
  private paintColors(models: boolean): void {
    for (let sp = 0; sp < 3; sp++) {
      const mesh = this.meshes[sp];
      const cols = this.fallbackCol[sp];
      for (let k = 0; k < cols.length; k++) mesh.setColorAt(k, models && sp > 0 ? WHITE : cols[k]);
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  private useModels(models: Map<SeaModelName, THREE.BufferGeometry>): void {
    const names: SeaModelName[] = ['fish_a', 'idol', 'cardinal'];
    let any = false;
    for (let sp = 0; sp < 3; sp++) {
      const src = models.get(names[sp]);
      if (!src) continue;
      const geo = src.clone();
      geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(this.phaseBySpec[sp], 1));
      this.disposables.push(geo);
      this.meshes[sp].geometry.dispose();
      this.meshes[sp].geometry = geo;
      any = true;
    }
    if (!any) return;
    this.modelsLoaded = true;
    this.paintColors(true);
  }
}

// -------------------------------------------------------------------------------------------------------------------------------
// Friendly big creatures: two sea turtles and a manta ray. They never flee and never bite: they just glide by.
// -------------------------------------------------------------------------------------------------------------------------------
class Turtle {
  readonly group = new THREE.Group();
  private readonly flippers: THREE.Object3D[] = [];
  constructor(mat: { shell: THREE.Material; skin: THREE.Material; belly: THREE.Material }, geo: { shell: THREE.BufferGeometry; head: THREE.BufferGeometry; flip: THREE.BufferGeometry; belly: THREE.BufferGeometry; eye: THREE.BufferGeometry; eyeMat: THREE.Material }) {
    const shell = new THREE.Mesh(geo.shell, mat.shell);
    shell.position.y = 0.12;
    const belly = new THREE.Mesh(geo.belly, mat.belly);
    belly.position.y = -0.04;
    const head = new THREE.Mesh(geo.head, mat.skin);
    head.position.set(0, 0.06, 0.66);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(geo.eye, geo.eyeMat);
      eye.position.set(s * 0.1, 0.1, 0.76);
      this.group.add(eye);
    }
    this.group.add(shell, belly, head);
    const sides = [-1, 1, -1, 1];
    sides.forEach((side, i) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.42, 0.02, i < 2 ? 0.34 : -0.34);
      const f = new THREE.Mesh(geo.flip, mat.skin);
      f.position.set(side * 0.32, 0, 0);
      f.scale.set(i < 2 ? 1 : 0.65, 1, i < 2 ? 1 : 0.8);
      pivot.add(f);
      pivot.userData.side = side;
      this.group.add(pivot);
      this.flippers.push(pivot);
    });
  }
  flap(t: number): void {
    for (let i = 0; i < this.flippers.length; i++) {
      const f = this.flippers[i];
      const side = f.userData.side as number;
      f.rotation.z = side * (0.35 + Math.sin(t * 2.2 + (i < 2 ? 0 : 1.2)) * 0.5);
    }
  }
}

export class SeaCreatures {
  readonly group = new THREE.Group();
  private readonly turtles: { t: Turtle; cx: number; cz: number; r: number; w: number; y: number; ph: number }[] = [];
  private readonly ray: THREE.Mesh;
  private readonly rayGeo: THREE.PlaneGeometry;
  private readonly rayBase: Float32Array;
  private readonly rayTail: THREE.Mesh;

  constructor(disposables: Disposables) {
    const track = <T extends { dispose(): void }>(x: T): T => {
      disposables.push(x);
      return x;
    };
    const shellGeo = track(new THREE.SphereGeometry(0.5, 14, 9));
    shellGeo.scale(0.9, 0.42, 1.15);
    const bellyGeo = track(new THREE.SphereGeometry(0.46, 12, 7));
    bellyGeo.scale(0.9, 0.22, 1.1);
    const headGeo = track(new THREE.SphereGeometry(0.17, 10, 8));
    headGeo.scale(0.95, 0.85, 1.25);
    const flipGeo = track(new THREE.SphereGeometry(0.3, 10, 6));
    flipGeo.scale(1, 0.13, 0.45);
    const eyeGeo = track(new THREE.SphereGeometry(0.035, 6, 5));
    const shellMat = track(new THREE.MeshStandardMaterial({ color: 0x7a9a3a, roughness: 0.55 }));
    const skinMat = track(new THREE.MeshStandardMaterial({ color: 0xa6c957, roughness: 0.7 }));
    const bellyMat = track(new THREE.MeshStandardMaterial({ color: 0xf2e3b0, roughness: 0.8 }));
    const eyeMat = track(new THREE.MeshBasicMaterial({ color: 0x111111 }));
    patchSea(shellMat);
    patchSea(skinMat);
    const n = Quality.tier === 'high' || Quality.tier === 'medium' ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const t = new Turtle({ shell: shellMat, skin: skinMat, belly: bellyMat }, { shell: shellGeo, head: headGeo, flip: flipGeo, belly: bellyGeo, eye: eyeGeo, eyeMat });
      t.group.scale.setScalar(1.25 + i * 0.25);
      this.group.add(t.group);
      this.turtles.push({ t, cx: i === 0 ? -5 : 7, cz: i === 0 ? -17 : -30, r: i === 0 ? 8.5 : 7, w: (i === 0 ? 0.11 : -0.09), y: i === 0 ? -3.6 : -5.4, ph: i * 2.1 });
    }

    // Manta ray: a bent plane (CPU-animated, ~100 vertices).
    this.rayGeo = track(new THREE.PlaneGeometry(2, 2, 14, 8));
    this.rayGeo.rotateX(-Math.PI / 2);
    this.rayBase = new Float32Array(this.rayGeo.attributes.position.array.length);
    this.rayBase.set(this.rayGeo.attributes.position.array as Float32Array);
    const rayMat = track(new THREE.MeshStandardMaterial({ color: 0x4b5f86, roughness: 0.6, side: THREE.DoubleSide }));
    this.ray = new THREE.Mesh(this.rayGeo, rayMat);
    this.rayObj = this.ray;
    this.ray.frustumCulled = false;
    const tailGeo = track(new THREE.ConeGeometry(0.06, 1.8, 5));
    tailGeo.rotateX(-Math.PI / 2);
    tailGeo.translate(0, 0, -1.5);
    this.rayTail = new THREE.Mesh(tailGeo, rayMat);
    this.ray.add(this.rayTail);
    if (Quality.tier !== 'tv') {
      this.group.add(this.ray);
      // The CC0 manta model (flaps its wings in the vertex shader) replaces the procedural one when it has loaded.
      void loadSeaModels().then((models) => {
        const src = models.get('manta');
        if (!src) return;
        const geo = src.clone();
        const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 });
        mat.onBeforeCompile = (sh) => {
          sh.uniforms.uTime = seaUniforms.uTime;
          sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nuniform float uTime;')
            .replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
              {
                float ax = clamp(abs(position.x) / 1.7, 0.0, 1.0);
                transformed.y += sin(uTime * 2.0 - ax * 1.7) * 0.5 * pow(ax, 1.3);
                transformed.x += sin(uTime * 1.5 + position.z * 1.1) * smoothstep(-1.2, -2.7, position.z) * 0.22;
              }`,
            );
        };
        mat.customProgramCacheKey = () => 'seamanta';
        disposables.push(geo, mat);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false;
        mesh.scale.setScalar(1.15);
        this.group.add(mesh);
        this.ray.visible = false;
        this.rayObj = mesh;
        this.modelLoaded = true;
      });
    }
    this.flapRay(0);
  }

  private rayObj: THREE.Object3D;
  modelLoaded = false;

  private flapRay(t: number): void {
    const p = this.rayGeo.attributes.position as THREE.BufferAttribute;
    const b = this.rayBase;
    for (let i = 0; i < p.count; i++) {
      const u = b[i * 3]; // -1..1 across the wings
      const v = b[i * 3 + 2]; // -1..1 along the body
      const au = Math.abs(u);
      const chord = 0.78 * (1 - Math.pow(au, 1.5)) + 0.04;
      const x = u * 1.35;
      const z = v * chord - 0.32 * au * au;
      const y = Math.sin(t * 2.0 - au * 1.7) * 0.42 * Math.pow(au, 1.2) + 0.1 * (1 - au) * (1 - v * v);
      p.setXYZ(i, x, y, z);
    }
    p.needsUpdate = true;
    this.rayGeo.computeVertexNormals();
  }

  update(t: number): void {
    for (const e of this.turtles) {
      const a = e.ph + t * e.w;
      const x = e.cx + Math.cos(a) * e.r;
      const z = e.cz + Math.sin(a) * e.r;
      const dir = e.w > 0 ? 1 : -1;
      const hx = -Math.sin(a) * dir;
      const hz = Math.cos(a) * dir;
      const g = e.t.group;
      g.position.set(x, e.y + Math.sin(t * 0.8 + e.ph) * 0.35, z);
      g.rotation.y = Math.atan2(hx, hz);
      g.rotation.z = Math.sin(t * 1.1 + e.ph) * 0.06;
      e.t.flap(t + e.ph);
    }
    // Ray: wide slow loop deep in the bay.
    const ra = t * 0.07 + 1;
    const rx = Math.cos(ra) * 11;
    const rz = -31 + Math.sin(ra * 1.3) * 7;
    this.rayObj.position.set(rx, -6.2 + Math.sin(t * 0.5) * 0.5, rz);
    // The model has its head at +Z: face the swimming direction. (The old stand-in is drawn the other way round.)
    this.rayObj.rotation.y = Math.atan2(-Math.sin(ra) * 11, Math.cos(ra * 1.3) * 7 * 1.3) + (this.modelLoaded ? 0 : Math.PI);
    this.rayObj.rotation.z = Math.sin(t * 0.6) * 0.06;
    if (!this.modelLoaded) this.flapRay(t);
  }
}
