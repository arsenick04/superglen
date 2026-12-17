import { bend, eachBed, groveStride, groveX, groveZ } from './GrovePath';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { LevelContext } from '../Level';
import { groundY } from './CityTerrain';
import type { NaturePut } from './CityNature';

export const inGrove = (x: number, z: number) => x > -89 && x < -56 && z > 56 && z < 90;

// An original, forked silhouette in unit tree space. The crown crest stays at the landing height.
export function groveTree(ctx: LevelContext, height: number) {
  const wood: THREE.BufferGeometry[] = [],
    leaves: THREE.BufferGeometry[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  function limb(a: THREE.Vector3, b: THREE.Vector3, base: number, tip: number) {
    const delta = b.clone().sub(a);
    const g = new THREE.CylinderGeometry(tip, base, delta.length() + 0.027, 7, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, delta.normalize()));
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    wood.push(g);
  }
  // Shared rings keep the bends watertight, including at the flared roots.
  const fork = new THREE.Vector3(-0.01, 0.39, 0);
  const profile = [[0.016, 0.89], [0.035, 0.39], [0.041, 0.105], [0.069, 0]];
  const trunk = new THREE.CylinderGeometry(1, 1, 1, 7, 3, true);
  const vertices = trunk.getAttribute('position');
  for (let i = 0; i < vertices.count; i++) {
    const ring = Math.floor(i / 8);
    const [radius, y] = profile[ring];
    const offset = ring === 1 ? fork.x : ring === 2 ? 0.009 : 0;
    vertices.setXYZ(i, offset + radius * vertices.getX(i), y, radius * vertices.getZ(i));
  }
  trunk.computeVertexNormals();
  wood.push(trunk);
  for (let i = 0; i < 5; i++) {
    const angle = i * 2.4,
      x = Math.cos(angle),
      z = Math.sin(angle);
    const elbow = new THREE.Vector3(0.16 * x, 0.51 + 0.04 * (i % 2), 0.16 * z);
    limb(fork, elbow, 0.032, 0.021);
    limb(elbow, new THREE.Vector3(0.225 * x, 0.72, 0.225 * z), 0.022, 0.012);
  }
  for (let i = 0; i < 12; i++) {
    const inner = i >= 7,
      a = i * 2.4,
      d = i === 11 ? 0 : inner ? 0.127 : 0.236;
    const radius = i === 11 ? 0.17 : inner ? 0.158 : 0.135 + 0.02 * (i % 3);
    const y = i === 11 ? 0.86 : inner ? 0.79 : 0.675 + 0.045 * Math.sin(3.7 * i);
    const g = new THREE.SphereGeometry(1, 7, 5);
    const position = g.getAttribute('position');
    for (let k = 0; k < position.count; k++) {
      const px = position.getX(k), py = position.getY(k), pz = position.getZ(k);
      const lobe = 1 + 0.105 * Math.sin(7 * px + i) * Math.cos(6 * pz - py);
      position.setXYZ(k, px * lobe, py, pz * lobe);
    }
    g.computeVertexNormals();
    g.scale(radius, i === 11 ? 0.14 : radius * 0.89, radius * 0.93);
    g.translate(d * Math.cos(a), y, d * Math.sin(a));
    leaves.push(g);
  }
  function bake(parts: THREE.BufferGeometry[], bark: boolean) {
    const geo = mergeGeometries(parts);
    const pos = geo.getAttribute('position'),
      normal = geo.getAttribute('normal');
    const colors = new Float32Array(pos.count * 3);
    const color = new THREE.Color(),
      dark = new THREE.Color(bark ? 0x75402c : 0x517578),
      light = new THREE.Color(bark ? 0xda9962 : 0xfff7c6);
    for (let j = 0; j < pos.count; j++) {
      const sun = normal.getY(j) * 0.34 - normal.getX(j) * 0.17;
      const t = bark ? 0.2 + pos.getY(j) * 0.68 + sun * 0.45 : (pos.getY(j) - 0.51) * 1.7 + sun;
      color
        .copy(dark)
        .lerp(light, THREE.MathUtils.clamp(t, 0, 1))
        .toArray(colors, j * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.scale(height, height, height);
    parts.forEach((p) => p.dispose());
    ctx.onDispose(() => geo.dispose());
    return geo;
  }
  // Overlapping, individually tilted leaf pairs on a small mipmapped atlas.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#759479';
  c.fillRect(0, 0, 256, 256);
  // Layer broad sprays from the shaded underside to the sunlit tips. Wrap both seams.
  const blade = c.createLinearGradient(0, -13, 0, 13);
  blade.addColorStop(0, '#698b69');
  blade.addColorStop(0.52, '#d4e9ab');
  blade.addColorStop(1, '#fffbd2');
  for (let j = -1; j <= 16; j++) {
    for (let i = -1; i <= 16; i++) {
      const phase = (i & 15) * 17 + (j & 15) * 43;
      c.save();
      c.translate(i * 16 + (j & 1) * 8, j * 16 + 3 * Math.cos(phase));
      c.rotate(Math.sin(phase) * 0.44);
      for (const side of [-1, 1]) {
        c.beginPath();
        c.ellipse(side * 4, 0, 6, 13, -side * 0.42, 0, Math.PI * 2);
        c.fillStyle = blade;
        c.fill();
        c.strokeStyle = '#668b5c';
        c.stroke();
      }
      c.restore();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  ctx.onDispose(() => map.dispose());
  return { trunk: bake(wood, true), crown: bake(leaves, false), map };
}

// Bake feathered shade under the crowns and along the foundation, draped over the same terrain as the lawn.
export function gardenShade(ctx: LevelContext, trees: NaturePut[], height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 768;
  const c = canvas.getContext('2d')!;
  c.scale(12, 12);
  c.translate(104, -48);
  // Soft grass grain and worn verges fade at the perimeter of the sample garden.
  const meadow = c.createRadialGradient(-72.5, 72.5, 4, -72.5, 72.5, 16);
  meadow.addColorStop(0, 'rgba(139,194,73,.46)');
  meadow.addColorStop(0.6, 'rgba(86,154,65,.29)');
  meadow.addColorStop(1, 'rgba(126,186,76,0)');
  c.fillStyle = meadow;
  c.fillRect(-89, 56, 33, 33);
  // Paint the paths into the existing shade map rather than drawing rectangular ground patches.
  c.save();
  c.lineCap = 'round';
  for (const axis of [0, 1]) {
    c.beginPath();
    for (let t = -12; t <= 12; t += 0.25) {
      c.lineTo(groveX + (axis ? t : bend(t)), groveZ + (axis ? bend(t) : t));
    }
    for (const width of [2.3, 1.85, 1.4]) {
      c.lineWidth = width;
      c.strokeStyle = 'rgba(224,195,116,.24)';
      c.stroke();
    }
  }
  // Sand beneath the playground with a soft edge.
  c.fillStyle = 'rgba(239,199,131,.48)';
  for (const r of [4.9, 4.5]) {
    c.beginPath();
    c.ellipse(groveX + 7.4, groveZ + 7.4, r, r * 0.93, 0.2, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
  let seed = 61;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 12000; i++) {
    const x = random() * 28 - 86.5,
      z = random() * 28 + 58.5;
    if (Math.abs(x + 72.5) < 1.2 || Math.abs(z - 72.5) < 1.2) continue;
    c.fillStyle = i % 2 ? 'rgba(38,98,48,.20)' : 'rgba(255,249,164,.28)';
    c.fillRect(x, z, 0.08, 0.16);
  }
  function spot(x: number, z: number, w: number, h: number, alpha: number) {
    c.save();
    c.translate(x, z);
    c.scale(w, h);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, 'rgba(18,42,59,' + alpha + ')');
    g.addColorStop(0.65, 'rgba(18,42,59,' + alpha * 0.7 + ')');
    g.addColorStop(1, 'rgba(18,42,59,0)');
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  for (const p of trees) {
    const h = p.s * height;
    spot(p.x, p.z, h * 0.155, h * 0.13, 0.61);
    spot(p.x, p.z, h * 0.08, h * 0.07, 0.72);
    // Soft overlapping pools leave gaps of sunlight around the scalloped canopy edge.
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4 + p.yaw;
      spot(p.x + h * (0.21 + 0.18 * Math.cos(a)), p.z + h * (0.12 + 0.14 * Math.sin(a)),
        h * 0.235, h * 0.19, 0.25);
    }
  }
  eachBed((x, z, side) => {
    spot(x, z, 0.86, 0.92, 0.53);
    spot(x - side * 0.58, z, 0.36, 0.89, 0.31);
  });
  for (const dir of [-1, 1]) {
    for (let t = 3.2; t <= 11.2; t += groveStride) {
      const u = dir * t;
      spot(groveX + bend(u), groveZ + u, 0.95, 0.63, 0.32);
      spot(groveX + u, groveZ + bend(u), 0.63, 0.95, 0.32);
    }
  }
  for (const x of [-80.9, -72.5, -64.1]) {
    spot(x, 101.3, 4.4, 1.35, 0.65);
    spot(x + 0.55, 100.5, 2.05, 1.48, 0.34);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(64, 64, 28, 28).rotateX(-Math.PI / 2).translate(-72, 0, 80);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) pos.setY(i, groundY(pos.getX(i), pos.getZ(i)) + 0.046);
  const mat = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  const mesh = new THREE.Mesh(geo, mat);
  ctx.root.add(mesh);
  ctx.onDispose(() => {
    geo.dispose();
    map.dispose();
    mat.dispose();
  });
}
