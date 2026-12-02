import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * A friendly cartoon dolphin built from code (no asset: the Quaternius sea pack has no dolphin). Grey-blue back fading into a light
 * belly (vertex colours), a short beak with a smile, big eyes, dorsal fin, pectoral fins and tail flukes. The body is one lathe-like
 * mesh along +Z (nose at +Z). `update()` bends it: the tail beats up and down and the whole body can arch for a leap, by moving the
 * existing vertices (no allocation per frame). Orientation: yaw = `root.rotation.y`, nose-up pitch = `-root.rotation.x`.
 */

const RINGS = 28;
const SIDES = 18;

/** Body radius (as a share of the length) along the body: t = 0 nose, t = 1 tail stock. */
const PROFILE: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.012, 0.016],
  [0.04, 0.024],
  [0.09, 0.028],
  [0.14, 0.052],
  [0.19, 0.093],
  [0.28, 0.12],
  [0.4, 0.132],
  [0.52, 0.126],
  [0.64, 0.104],
  [0.76, 0.073],
  [0.86, 0.046],
  [0.94, 0.031],
  [1, 0.024],
];

function radiusAt(t: number): number {
  for (let i = 1; i < PROFILE.length; i++) {
    const a = PROFILE[i - 1];
    const b = PROFILE[i];
    if (t <= b[0]) {
      const k = (t - a[0]) / (b[0] - a[0]);
      const s = k * k * (3 - 2 * k);
      return a[1] + (b[1] - a[1]) * s;
    }
  }
  return PROFILE[PROFILE.length - 1][1];
}

const smooth = (a: number, b: number, x: number): number => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** Vertical lowering of the beak against the rounded forehead (share of the length). */
function lowerAt(t: number): number {
  return -0.02 * (1 - smooth(0.05, 0.2, t));
}

export class DolphinModel {
  readonly root = new THREE.Group();
  readonly length: number;
  private readonly body: THREE.Mesh;
  private readonly pos: Float32Array;
  private readonly baseT: Float32Array;
  private readonly baseY: Float32Array;
  private readonly flukes = new THREE.Group();
  private readonly disposables: { dispose(): void }[] = [];
  private phase = 0;

  constructor(length = 2.6, backColor = 0x5f93c4, bellyColor = 0xf3f8fc) {
    this.length = length;
    const L = length;
    const verts = (RINGS + 1) * (SIDES + 1);
    this.pos = new Float32Array(verts * 3);
    this.baseT = new Float32Array(verts);
    this.baseY = new Float32Array(verts);
    const col = new Float32Array(verts * 3);
    const uv = new Float32Array(verts * 2);
    const back = new THREE.Color(backColor);
    const dark = new THREE.Color(backColor).multiplyScalar(0.78);
    const belly = new THREE.Color(bellyColor);
    const mid = new THREE.Color(backColor).lerp(belly, 0.45);
    const c = new THREE.Color();
    let v = 0;
    for (let i = 0; i <= RINGS; i++) {
      const t = i / RINGS;
      const r = radiusAt(t) * L;
      const z = L * (0.5 - t);
      const yc = lowerAt(t) * L;
      for (let j = 0; j <= SIDES; j++) {
        const a = (j / SIDES) * Math.PI * 2;
        const cx = Math.cos(a);
        const sy = Math.sin(a);
        this.pos[v * 3] = cx * r * 0.94;
        this.pos[v * 3 + 1] = yc + sy * r * 1.04;
        this.pos[v * 3 + 2] = z;
        this.baseT[v] = t;
        this.baseY[v] = yc + sy * r * 1.04;
        // Back dark ridge, grey-blue sides, pale belly; the beak and the cheeks are a touch lighter.
        const k = smooth(-0.3, 0.3, sy);
        c.copy(belly).lerp(mid, smooth(-0.35, 0.05, sy)).lerp(back, k);
        c.lerp(dark, smooth(0.55, 1, sy) * 0.8);
        if (t < 0.16) c.lerp(belly, 0.18);
        col[v * 3] = c.r;
        col[v * 3 + 1] = c.g;
        col[v * 3 + 2] = c.b;
        uv[v * 2] = j / SIDES;
        uv[v * 2 + 1] = t;
        v++;
      }
    }
    const idx: number[] = [];
    for (let i = 0; i < RINGS; i++) {
      for (let j = 0; j < SIDES; j++) {
        const a = i * (SIDES + 1) + j;
        const b = a + SIDES + 1;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(this.pos, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', posAttr);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    // The body is bent every frame: never cull it by its first bounding sphere.
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), L * 0.9);
    this.disposables.push(geo);
    const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.04 });
    this.disposables.push(skin);
    this.body = new THREE.Mesh(geo, skin);
    this.body.frustumCulled = false;
    this.root.add(this.body);

    const finMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(backColor).multiplyScalar(0.8), roughness: 0.4, side: THREE.DoubleSide });
    this.disposables.push(finMat);
    const m4 = new THREE.Matrix4();
    const qt = new THREE.Quaternion();
    const eu = new THREE.Euler();
    const place = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): THREE.BufferGeometry => {
      eu.set(rx, ry, rz, 'YXZ');
      qt.setFromEuler(eu);
      m4.compose(new THREE.Vector3(x, y, z), qt, new THREE.Vector3(sx, sy, sz));
      g.applyMatrix4(m4);
      return g;
    };
    const tint = (g: THREE.BufferGeometry, hex: number): THREE.BufferGeometry => {
      const n = g.getAttribute('position').count;
      const arr = new Float32Array(n * 3);
      const c3 = new THREE.Color(hex);
      for (let i = 0; i < n; i++) {
        arr[i * 3] = c3.r;
        arr[i * 3 + 1] = c3.g;
        arr[i * 3 + 2] = c3.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      return g;
    };
    const finParts: THREE.BufferGeometry[] = [];

    // Dorsal fin: swept back triangle with a concave rear edge (side view in u = forward, v = up).
    {
      const sh = new THREE.Shape();
      sh.moveTo(0.06, 0);
      sh.quadraticCurveTo(0.03, 0.09, -0.045, 0.19);
      sh.quadraticCurveTo(-0.045, 0.08, -0.1, 0);
      sh.closePath();
      const g = new THREE.ShapeGeometry(sh, 6);
      g.scale(L, L, L);
      g.rotateY(-Math.PI / 2);
      finParts.push(place(g, 0, radiusAt(0.46) * L * 0.98, L * (0.5 - 0.46)));
    }
    // Pectoral fins (a teardrop pointing out, down and back).
    {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0.02);
      sh.quadraticCurveTo(0.07, 0.05, 0.17, -0.03);
      sh.quadraticCurveTo(0.07, -0.02, 0, -0.03);
      sh.closePath();
      const fz = L * (0.5 - 0.3);
      const fy = -radiusAt(0.3) * L * 0.55;
      const fx = radiusAt(0.3) * L * 0.8;
      for (const side of [-1, 1]) {
        const g = new THREE.ShapeGeometry(sh, 6);
        g.scale(L, L, L);
        finParts.push(side === 1 ? place(g, fx, fy, fz, 0.15, 0.55, -0.55) : place(g, -fx, fy, fz, 0.15, Math.PI - 0.55, -0.55));
      }
    }
    const finGeo = mergeGeometries(finParts, false);
    for (const g of finParts) g.dispose();
    if (finGeo) {
      this.disposables.push(finGeo);
      this.root.add(new THREE.Mesh(finGeo, finMat));
    }
    // Tail flukes: horizontal crescent on the tail stock.
    {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0);
      sh.bezierCurveTo(0.05, -0.01, 0.16, -0.03, 0.2, -0.13);
      sh.bezierCurveTo(0.13, -0.09, 0.06, -0.085, 0.012, -0.075);
      sh.lineTo(-0.012, -0.075);
      sh.bezierCurveTo(-0.06, -0.085, -0.13, -0.09, -0.2, -0.13);
      sh.bezierCurveTo(-0.16, -0.03, -0.05, -0.01, 0, 0);
      const g = new THREE.ShapeGeometry(sh, 8);
      g.scale(L, L, L);
      g.rotateX(Math.PI / 2);
      this.disposables.push(g);
      this.flukes.add(new THREE.Mesh(g, finMat));
      this.root.add(this.flukes);
    }
    // Face: big white eyes with dark pupils and a smile on each side of the beak, merged into one coloured mesh.
    {
      const face: THREE.BufferGeometry[] = [];
      const et = 0.185;
      const er = radiusAt(et) * L;
      for (const side of [-1, 1]) {
        const ex = side * er * 0.86;
        const ey = lowerAt(et) * L + er * 0.32;
        const ez = L * (0.5 - et);
        face.push(tint(place(new THREE.SphereGeometry(0.024 * L, 12, 10), ex, ey, ez), 0xffffff));
        face.push(tint(place(new THREE.SphereGeometry(0.0155 * L, 10, 8), ex + side * 0.0045 * L, ey, ez + 0.0125 * L, 0, 0, 0, 1, 1.1, 0.7), 0x14213d));
        face.push(tint(place(new THREE.SphereGeometry(0.005 * L, 6, 5), ex + side * 0.0075 * L + 0.004 * L, ey + 0.008 * L, ez + 0.0215 * L), 0xffffff));
        const pts: THREE.Vector3[] = [];
        for (let k = 0; k <= 6; k++) {
          const t = 0.03 + (k / 6) * 0.13;
          const rr = radiusAt(t) * L;
          const lift = (k / 6) * (k / 6) * 0.018 * L;
          pts.push(new THREE.Vector3(side * rr * 0.96, lowerAt(t) * L - rr * 0.34 + lift, L * (0.5 - t)));
        }
        face.push(tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.0045 * L, 5, false), 0x24456a));
      }
      const fg = mergeGeometries(face, false);
      for (const g of face) g.dispose();
      if (fg) {
        this.disposables.push(fg);
        const fm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 });
        this.disposables.push(fm);
        this.root.add(new THREE.Mesh(fg, fm));
      }
    }
    this.root.rotation.order = 'YXZ';
    this.deform(0, 0);
  }

  /** Body beat and arch at the current phase. */
  private deform(amp: number, arch: number): void {
    const L = this.length;
    const p = this.pos;
    const ph = this.phase;
    const n = this.baseT.length;
    for (let v = 0; v < n; v++) {
      const t = this.baseT[v];
      const s = smooth(0.32, 1, t);
      const beat = amp * L * s * s * Math.sin(ph - t * 4.2);
      const bow = -arch * L * (t - 0.42) * (t - 0.42);
      p[v * 3 + 1] = this.baseY[v] + beat + bow;
    }
    (this.body.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    // Flukes follow the end of the tail stock and tilt with its slope.
    const yEnd = lowerAt(1) * L + amp * L * Math.sin(ph - 4.2) + -arch * L * 0.58 * 0.58;
    const tp = 0.94;
    const sp = smooth(0.32, 1, tp);
    const yPrev = lowerAt(tp) * L + amp * L * sp * sp * Math.sin(ph - tp * 4.2) + -arch * L * (tp - 0.42) * (tp - 0.42);
    this.flukes.position.set(0, yEnd, -L * 0.5);
    this.flukes.rotation.x = Math.atan2(yEnd - yPrev, L * 0.06) * 0.9;
  }

  /** `beatHz`: tail beats per second; `amp`: beat size (0.04 is calm, 0.08 strong); `arch`: body arch (0..1, a leap bends the dolphin). */
  update(dt: number, beatHz: number, amp: number, arch = 0): void {
    this.phase += dt * beatHz * Math.PI * 2;
    if (this.phase > 600) this.phase %= Math.PI * 2;
    this.deform(amp, arch);
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
  }
}
