import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Quality } from '../../../core/Quality';
import { makeBeachSandTextures } from '../BeachAssets';
import { SEA, mulberry, patchSea, seabedY, tierCount } from './SeaShared';

type Disposables = { dispose(): void }[];

/** Coral reef patches: centre x, z and radius. They sit north of the pier so the way out is an adventure. */
export const REEFS: readonly [number, number, number][] = [
  [-8.5, -9.5, 4.2],
  [9.5, -11, 4.0],
  [0, -16, 3.6],
  [-12.5, -21, 5.0],
  [5, -23, 5.4],
  [13, -28, 4.4],
  [-6, -32, 5.4],
  [8.5, -38, 5.0],
  [-13, -39, 4.5],
  [0, -41, 3.6],
];

/** Where the glowing pearls hide (reef centres, a little above the floor). */
export const PEARL_SPOTS: readonly [number, number][] = [
  [-8.5, -9.5],
  [9.5, -11],
  [-12.5, -21],
  [5, -23],
  [13, -28],
  [-6, -32],
  [8.5, -38],
  [-13, -39],
];

const CORAL_COLORS = [0xff5d8f, 0xff8c42, 0xffd23f, 0xb967ff, 0x2ec4b6, 0xff6b6b, 0xf15bb5, 0x5ad1ff, 0xff9fb2];
const ROCK_COLORS = [0x7a7f8c, 0x8d8478, 0x6b7280, 0x9a8f80, 0x77808f];
const GRASS_COLORS = [0x2f9e44, 0x51cf66, 0x20c997, 0x74b816, 0x38d9a9];

const UP = new THREE.Vector3(0, 1, 0);

function strip(g: THREE.BufferGeometry): THREE.BufferGeometry {
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
  return g;
}

function limb(r0: number, r1: number, len: number, base: THREE.Vector3, dir: THREE.Vector3, tip = true): THREE.BufferGeometry[] {
  const q = new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize());
  const m = new THREE.Matrix4().compose(base, q, new THREE.Vector3(1, 1, 1));
  const out: THREE.BufferGeometry[] = [];
  const c = strip(new THREE.CylinderGeometry(r1, r0, len, 6, 1));
  c.translate(0, len / 2, 0);
  c.applyMatrix4(m);
  out.push(c);
  if (tip) {
    const s = strip(new THREE.SphereGeometry(r1 * 1.15, 6, 4));
    s.translate(0, len, 0);
    s.applyMatrix4(m);
    out.push(s);
  }
  return out;
}

function geoStaghorn(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(...limb(0.13, 0.09, 0.4, new THREE.Vector3(0, -0.05, 0), new THREE.Vector3(0, 1, 0), false));
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4 + 0.4;
    const tilt = 0.5 + 0.22 * (i % 3);
    const dir = new THREE.Vector3(Math.sin(tilt) * Math.cos(a), Math.cos(tilt), Math.sin(tilt) * Math.sin(a));
    const base = new THREE.Vector3(0, 0.3 + (i % 2) * 0.08, 0);
    const len = 0.55 + (i % 2) * 0.12;
    parts.push(...limb(0.075, 0.045, len, base, dir));
    const end = base.clone().addScaledVector(dir, len);
    const tilt2 = tilt + 0.55;
    const a2 = a + 0.9;
    const d2 = new THREE.Vector3(Math.sin(tilt2) * Math.cos(a2), Math.cos(tilt2) * 0.8 + 0.3, Math.sin(tilt2) * Math.sin(a2));
    parts.push(...limb(0.05, 0.03, 0.3, end, d2));
  }
  const g = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  return g;
}

function geoBrain(): THREE.BufferGeometry {
  const g = strip(new THREE.SphereGeometry(0.46, 16, 10));
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const k = 1 + 0.07 * Math.sin(x * 22 + z * 9) * Math.sin(z * 21 - x * 6) + 0.04 * Math.sin(y * 18);
    p.setXYZ(i, x * k * 1.1, y * k * 0.72, z * k);
  }
  g.computeVertexNormals();
  return g;
}

function geoTube(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const spec: [number, number, number, number][] = [
    [0, 0, 0.42, 0.12],
    [0.2, 0.08, 0.62, 0.1],
    [-0.16, 0.14, 0.5, 0.11],
    [0.05, -0.2, 0.74, 0.1],
    [-0.1, -0.1, 0.34, 0.09],
    [0.26, -0.14, 0.4, 0.09],
  ];
  for (const [x, z, h, r] of spec) {
    const c = strip(new THREE.CapsuleGeometry(r, h, 3, 8));
    c.translate(x, h / 2 + r * 0.6, z);
    parts.push(c);
  }
  const g = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  return g;
}

function geoFan(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const stem = strip(new THREE.CylinderGeometry(0.05, 0.09, 0.4, 6));
  stem.translate(0, 0.15, 0);
  parts.push(stem);
  const fan = strip(new THREE.SphereGeometry(0.6, 20, 10));
  const p = fan.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const ang = Math.atan2(y, x);
    const rip = Math.sin(ang * 16) * 0.03;
    p.setXYZ(i, x, y * 0.95, z * 0.1 + rip * Math.min(1, Math.hypot(x, y) * 2));
  }
  fan.translate(0, 0.78, 0);
  fan.computeVertexNormals();
  parts.push(fan);
  const g = mergeGeometries(parts, false)!;
  parts.forEach((q) => q.dispose());
  return g;
}

function geoTable(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const stem = strip(new THREE.CylinderGeometry(0.1, 0.17, 0.5, 8));
  stem.translate(0, 0.2, 0);
  const top = strip(new THREE.CylinderGeometry(0.72, 0.5, 0.13, 18));
  top.translate(0, 0.52, 0);
  const rim = strip(new THREE.TorusGeometry(0.66, 0.05, 6, 20));
  rim.rotateX(Math.PI / 2);
  rim.translate(0, 0.58, 0);
  parts.push(stem, top, rim);
  const g = mergeGeometries(parts, false)!;
  parts.forEach((q) => q.dispose());
  return g;
}

function geoRock(): THREE.BufferGeometry {
  const g = strip(new THREE.SphereGeometry(0.5, 9, 7));
  const rnd = mulberry(77);
  const p = g.attributes.position as THREE.BufferAttribute;
  const seen = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    let k = seen.get(key);
    if (k === undefined) {
      k = 0.82 + rnd() * 0.36;
      seen.set(key, k);
    }
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.75, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

function geoGrass(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const rnd = mulberry(5);
  for (let i = 0; i < 7; i++) {
    const h = 0.7 + rnd() * 0.6;
    const g = new THREE.PlaneGeometry(0.1, h, 1, 5);
    const p = g.attributes.position as THREE.BufferAttribute;
    const col = new Float32Array(p.count * 3);
    for (let v = 0; v < p.count; v++) {
      const y = p.getY(v) + h / 2;
      const t = y / h;
      p.setX(v, p.getX(v) * (1 - t * 0.85));
      p.setY(v, y);
      const c = 0.55 + 0.45 * t;
      col[v * 3] = c;
      col[v * 3 + 1] = c;
      col[v * 3 + 2] = c;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const a = rnd() * Math.PI * 2;
    const lean = 0.12 + rnd() * 0.3;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(a) * lean, rnd() * 6.28, -Math.cos(a) * lean)),
      new THREE.Vector3(1, 1, 1),
    );
    g.applyMatrix4(m);
    parts.push(g);
  }
  const g = mergeGeometries(parts, false)!;
  parts.forEach((q) => q.dispose());
  return g;
}

function geoStar(): THREE.BufferGeometry {
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 0.26 : 0.1;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) sh.moveTo(x, y);
    else sh.lineTo(x, y);
  }
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 1 });
  g.rotateX(-Math.PI / 2);
  return g;
}

function geoScallop(): THREE.BufferGeometry {
  const g = strip(new THREE.SphereGeometry(0.2, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2));
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const ang = Math.atan2(z, x);
    const k = 1 + 0.12 * Math.sin(ang * 12);
    p.setXYZ(i, x * k, p.getY(i) * 0.55, z * k * 0.85);
  }
  g.computeVertexNormals();
  return g;
}

function geoConeShell(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const c = strip(new THREE.CylinderGeometry(0.1 - i * 0.022, 0.13 - i * 0.022, 0.1, 8));
    c.translate(0, 0.05 + i * 0.1, 0);
    parts.push(c);
  }
  const g = mergeGeometries(parts, false)!;
  parts.forEach((q) => q.dispose());
  g.rotateZ(Math.PI / 2.4);
  return g;
}

interface InstBatch {
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
  m: THREE.Matrix4[];
  c: THREE.Color[];
}

/** Everything standing on the sea floor: sea floor mesh, corals, rocks, grass, starfish, shells, pier piles, boundary buoys. */
export class SeaFloor {
  readonly group = new THREE.Group();
  coralCount = 0;
  grassCount = 0;
  decorCount = 0;
  drawCalls = 0;

  constructor(disposables: Disposables) {
    const track = <T extends { dispose(): void }>(x: T): T => {
      disposables.push(x);
      return x;
    };
    this.buildFloor(track);
    this.buildReef(track);
    this.buildPiles(track);
    this.buildBuoys(track);
  }

  private buildFloor(track: <T extends { dispose(): void }>(x: T) => T): void {
    const W = 140;
    const D = 90;
    const sx = Quality.tier === 'tv' ? 40 : Quality.tier === 'low' ? 56 : 70;
    const sz = Quality.tier === 'tv' ? 26 : Quality.tier === 'low' ? 34 : 46;
    const geo = track(new THREE.PlaneGeometry(W, D, sx, sz));
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position as THREE.BufferAttribute;
    const col = new Float32Array(p.count * 3);
    const cz0 = SEA.shoreZ + 0.6 - D / 2;
    const sandC = new THREE.Color(0xe6dcc2);
    const deepC = new THREE.Color(0x7fa5a3);
    const tmp = new THREE.Color();
    const rnd = mulberry(901);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i) + cz0;
      p.setZ(i, z);
      const y = seabedY(x, z);
      p.setY(i, y);
      const dep = Math.min(1, -y / 8);
      tmp.copy(sandC).lerp(deepC, dep * 0.7);
      const patch = 0.88 + 0.12 * Math.sin(x * 0.4) * Math.sin(z * 0.37) + (rnd() - 0.5) * 0.04;
      col[i * 3] = tmp.r * patch;
      col[i * 3 + 1] = tmp.g * patch;
      col[i * 3 + 2] = tmp.b * patch;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const { map, bump } = makeBeachSandTextures(30, 20);
    track(map);
    track(bump);
    const mat = track(new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 1, metalness: 0 }));
    patchSea(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = false;
    this.group.add(mesh);
    this.drawCalls++;
  }

  private buildReef(track: <T extends { dispose(): void }>(x: T) => T): void {
    const rnd = mulberry(20260);
    const coralMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0 }));
    patchSea(coralMat, { glow: 0.3 });
    const rockMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }));
    patchSea(rockMat);
    const grassMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }));
    patchSea(grassMat, { sway: 1.3, glow: 0.25 });

    const mk = (geo: THREE.BufferGeometry, mat: THREE.Material): InstBatch => ({ geo: track(geo), mat, m: [], c: [] });
    const stag = mk(geoStaghorn(), coralMat);
    const brain = mk(geoBrain(), coralMat);
    const tube = mk(geoTube(), coralMat);
    const fan = mk(geoFan(), coralMat);
    const table = mk(geoTable(), coralMat);
    const rock = mk(geoRock(), rockMat);
    const grass = mk(geoGrass(), grassMat);
    const star = mk(geoStar(), coralMat);
    const scallop = mk(geoScallop(), coralMat);
    const cone = mk(geoConeShell(), coralMat);

    const d = new THREE.Object3D();
    const add = (b: InstBatch, x: number, z: number, s: number, color: number, sink = 0.05, squash = 1, tilt = 0.12): void => {
      const y = seabedY(x, z) - sink * s;
      d.position.set(x, y, z);
      d.rotation.set((rnd() - 0.5) * tilt * 2, rnd() * Math.PI * 2, (rnd() - 0.5) * tilt * 2);
      d.scale.set(s, s * squash, s);
      d.updateMatrix();
      b.m.push(d.matrix.clone());
      b.c.push(new THREE.Color(color));
    };
    const pick = (a: readonly number[]): number => a[(rnd() * a.length) | 0];
    const dens = Math.max(0.4, Quality.natureDensity);

    for (const [rx, rz, rr] of REEFS) {
      const n = Math.round(17 * dens);
      for (let i = 0; i < n; i++) {
        const a = rnd() * Math.PI * 2;
        const r = Math.sqrt(rnd()) * rr;
        const x = rx + Math.cos(a) * r;
        const z = rz + Math.sin(a) * r;
        const col = pick(CORAL_COLORS);
        const kind = rnd();
        const s = 0.8 + rnd() * 1.1;
        if (kind < 0.26) add(stag, x, z, s, col);
        else if (kind < 0.46) add(brain, x, z, s * 0.95, col, 0.2);
        else if (kind < 0.64) add(tube, x, z, s, col);
        else if (kind < 0.8) add(fan, x, z, s * 1.05, col, 0.05, 1, 0.06);
        else add(table, x, z, s * 0.9, col, 0.05, 1, 0.05);
        this.coralCount++;
      }
      // Rocks around each reef.
      for (let i = 0; i < Math.round(5 * dens); i++) {
        const a = rnd() * Math.PI * 2;
        const r = rr * (0.5 + rnd() * 0.7);
        add(rock, rx + Math.cos(a) * r, rz + Math.sin(a) * r, 0.9 + rnd() * 1.8, pick(ROCK_COLORS), 0.25, 0.9, 0.3);
        this.decorCount++;
      }
      // Sea grass tufts between the corals.
      for (let i = 0; i < Math.round(20 * dens); i++) {
        const a = rnd() * Math.PI * 2;
        const r = Math.sqrt(rnd()) * (rr + 1.5);
        add(grass, rx + Math.cos(a) * r, rz + Math.sin(a) * r, 0.9 + rnd() * 0.9, pick(GRASS_COLORS), 0, 1, 0.1);
        this.grassCount++;
      }
      for (let i = 0; i < Math.round(3 * dens) + 1; i++) {
        const a = rnd() * Math.PI * 2;
        const r = Math.sqrt(rnd()) * rr;
        add(star, rx + Math.cos(a) * r, rz + Math.sin(a) * r, 0.9 + rnd() * 0.7, pick([0xff8a3d, 0xff5d8f, 0xffc233, 0xe85d75]), 0.02, 1, 0.02);
        this.decorCount++;
      }
    }

    // Open sand: lonely rocks, grass, shells and starfish out to the swim limit so nothing is empty.
    for (let i = 0; i < Math.round(60 * dens); i++) {
      const x = SEA.minX + 1 + rnd() * (SEA.maxX - SEA.minX - 2);
      const z = -2.5 - rnd() * (-SEA.minZ - 3);
      const roll = rnd();
      if (roll < 0.28) add(rock, x, z, 0.7 + rnd() * 1.4, pick(ROCK_COLORS), 0.25, 0.9, 0.3);
      else if (roll < 0.6) add(grass, x, z, 0.8 + rnd() * 0.8, pick(GRASS_COLORS), 0, 1, 0.1);
      else if (roll < 0.76) add(scallop, x, z, 1 + rnd() * 0.8, pick([0xffd6e0, 0xfff1e6, 0xffb4a2]), 0.02, 1, 0.1);
      else if (roll < 0.9) add(cone, x, z, 1 + rnd() * 0.8, pick([0xfff1e6, 0xf6d6a8, 0xffc4d6]), 0.02, 1, 0.3);
      else add(star, x, z, 0.8 + rnd() * 0.6, pick([0xff8a3d, 0xff5d8f]), 0.02, 1, 0.02);
      this.decorCount++;
    }
    // Shells and a few starfish in the shallows, near the beach where the child starts to swim.
    for (let i = 0; i < Math.round(26 * dens); i++) {
      const x = SEA.minX + 2 + rnd() * (SEA.maxX - SEA.minX - 4);
      const z = -0.5 - rnd() * 7;
      const roll = rnd();
      if (roll < 0.4) add(scallop, x, z, 1.1 + rnd() * 0.7, pick([0xffd6e0, 0xfff1e6, 0xffb4a2]), 0.02, 1, 0.1);
      else if (roll < 0.7) add(cone, x, z, 1.1 + rnd() * 0.6, pick([0xfff1e6, 0xf6d6a8, 0xffc4d6]), 0.02, 1, 0.3);
      else if (roll < 0.9) add(star, x, z, 1 + rnd() * 0.6, pick([0xff8a3d, 0xff5d8f, 0xffc233]), 0.02, 1, 0.02);
      else add(rock, x, z, 0.5 + rnd() * 0.7, pick(ROCK_COLORS), 0.2, 0.9, 0.3);
      this.decorCount++;
    }
    this.grassCount += 0;

    for (const b of [stag, brain, tube, fan, table, rock, grass, star, scallop, cone]) {
      if (b.m.length === 0) continue;
      const mesh = new THREE.InstancedMesh(b.geo, b.mat, b.m.length);
      for (let i = 0; i < b.m.length; i++) {
        mesh.setMatrixAt(i, b.m[i]);
        mesh.setColorAt(i, b.c[i]);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.drawCalls++;
    }
  }

  /** Barnacled wooden piles under the pier (they stand on the sea floor). */
  private buildPiles(track: <T extends { dispose(): void }>(x: T) => T): void {
    const geo = track(new THREE.CylinderGeometry(0.17, 0.2, 1, 8));
    geo.translate(0, 0.5, 0);
    const mat = track(new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.95 }));
    patchSea(mat);
    const spots: [number, number][] = [];
    for (const sx of [-1, 1]) for (let z = 0.4; z >= -12.2; z -= 3.9) spots.push([sx * 2.95, z]);
    const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
    const d = new THREE.Object3D();
    spots.forEach(([x, z], i) => {
      const y = seabedY(x, z);
      d.position.set(x, y - 0.2, z);
      d.rotation.set(0, i, 0);
      d.scale.set(1, 0.9 - y + 0.2, 1);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
    });
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.drawCalls++;
  }

  /** Orange buoys on the surface mark the swim limit (north and both sides). */
  private buildBuoys(track: <T extends { dispose(): void }>(x: T) => T): void {
    const geo = track(new THREE.SphereGeometry(0.3, 10, 8));
    const mat = track(new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.5, emissive: 0x401800 }));
    const spots: [number, number][] = [];
    const step = 3.2;
    for (let x = SEA.minX - 0.6; x <= SEA.maxX + 0.6; x += step) spots.push([x, SEA.minZ - 0.6]);
    for (let z = SEA.minZ - 0.6; z <= 1.4; z += step) {
      spots.push([SEA.minX - 0.6, z]);
      spots.push([SEA.maxX + 0.6, z]);
    }
    const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
    const d = new THREE.Object3D();
    spots.forEach(([x, z], i) => {
      d.position.set(x, 0.05, z);
      d.rotation.set(0, 0, 0);
      d.scale.setScalar(1);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
    });
    mesh.frustumCulled = false;
    this.buoys = mesh;
    this.buoyBase = spots;
    this.group.add(mesh);
    this.drawCalls++;
    // A white stripe on every buoy, one more draw call.
    const sGeo = track(new THREE.TorusGeometry(0.3, 0.06, 6, 14));
    sGeo.rotateX(Math.PI / 2);
    const sMat = track(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.stripes = new THREE.InstancedMesh(sGeo, sMat, spots.length);
    this.stripes.frustumCulled = false;
    this.group.add(this.stripes);
    this.drawCalls++;
    this.bobBuoys(0);
  }

  private buoys!: THREE.InstancedMesh;
  private stripes!: THREE.InstancedMesh;
  private buoyBase: [number, number][] = [];
  private readonly bd = new THREE.Object3D();

  /** Buoys bob on the waves. */
  bobBuoys(t: number): void {
    const d = this.bd;
    for (let i = 0; i < this.buoyBase.length; i++) {
      const [x, z] = this.buoyBase[i];
      const y = 0.05 + Math.sin(t * 1.6 + i * 0.9) * 0.05;
      d.position.set(x, y, z);
      d.rotation.set(Math.sin(t * 1.3 + i) * 0.1, 0, Math.cos(t * 1.1 + i) * 0.1);
      d.scale.setScalar(1);
      d.updateMatrix();
      this.buoys.setMatrixAt(i, d.matrix);
      this.stripes.setMatrixAt(i, d.matrix);
    }
    this.buoys.instanceMatrix.needsUpdate = true;
    this.stripes.instanceMatrix.needsUpdate = true;
  }
}

export { tierCount };
