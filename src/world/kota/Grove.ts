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
  // Shared rings keep the bends watertight, including at the flared roots.
  const fork = new THREE.Vector3(-0.022, 0.36, 0);
  // Spend the triangles saved on narrow branches on five twisting root ridges.
  // Radius, height, lateral bend, ridge strength, twist in radians.
  const profile = [
    [0.013, 0.89, 0, 0, 0],
    [0.03, 0.52, 0.006, 0.11, -0.21],
    [0.041, fork.y, fork.x, 0.06, -0.14],
    [0.037, 0.19, -0.004, 0.11, 0.06],
    [0.049, 0.069, 0.005, 0.22, 0.18],
    [0.085, -0.008, 0, 0.43, 0.31],
  ];
  const sides = 10;
  const trunk = new THREE.CylinderGeometry(1, 1, 1, sides, profile.length - 1, true);
  const vertices = trunk.getAttribute('position');
  for (let i = 0; i < vertices.count; i++) {
    const ring = Math.floor(i / (sides + 1));
    const [radius, y, offset, ridge, twist] = profile[ring];
    const col = i % (sides + 1);
    const angle = col * Math.PI * 2 / sides + twist;
    const r = radius * (1 + ridge * (col % 2 ? -1 : 1 + 0.29 * Math.sin(angle * 3)));
    vertices.setXYZ(i, offset + r * Math.sin(angle), y, r * Math.cos(angle));
  }
  trunk.computeVertexNormals();
  // CylinderGeometry splits its UV seam. Match the lighting across it.
  const normals = trunk.getAttribute('normal');
  const seam = new THREE.Vector3(), other = new THREE.Vector3();
  for (let i = 0; i < vertices.count; i += sides + 1) {
    seam.fromBufferAttribute(normals, i).add(other.fromBufferAttribute(normals, i + sides)).normalize();
    normals.setXYZ(i, seam.x, seam.y, seam.z);
    normals.setXYZ(i + sides, seam.x, seam.y, seam.z);
  }
  wood.push(trunk);
  for (let i = 0; i < 5; i++) {
    const angle = i * 2.4,
      x = Math.cos(angle),
      z = Math.sin(angle);
    // Vary the fork heights. A tapered continuous sweep avoids the hard
    // elbow and exposed cylinder ends seen from underneath the tree.
    const start = fork.clone();
    start.y += 0.046 * Math.sin(i * 3.7);
    const curve = new THREE.CubicBezierCurve3(
      start,
      new THREE.Vector3(x * 0.07 - 0.012, start.y + 0.144, z * 0.07),
      new THREE.Vector3(x * 0.23 + z * 0.067, 0.41 + 0.04 * i, z * 0.23 - x * 0.067),
      new THREE.Vector3(x * 0.242, 0.685 + 0.064 * Math.sin(4 * i), z * 0.242),
    );
    const branch = new THREE.TubeGeometry(curve, 3, 1, 4, false);
    const pos = branch.getAttribute('position');
    const point = new THREE.Vector3(), offset = new THREE.Vector3();
    for (let j = 0; j <= 3; j++) {
      curve.getPointAt(j / 3, point);
      for (let k = j * 5; k < (j + 1) * 5; k++) {
        offset.fromBufferAttribute(pos, k).sub(point).multiplyScalar(0.032 - j * 0.007).add(point);
        pos.setXYZ(k, offset.x, offset.y, offset.z);
      }
    }
    wood.push(branch);
  }
  // Separate sprays at the five branch tips, with small hanging clusters and a high centre.
  function spray(angle: number, reach: number, y: number, width: number, rise: number, small = false, distant = false) {
    const g = new THREE.SphereGeometry(1, distant ? 6 : small ? 6 : 8, distant ? 3 : small ? 4 : 5);
    const pos = g.getAttribute('position');
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k), v = pos.getY(k), z = pos.getZ(k);
      // Fuller lower skirt, narrowing toward the light. Keep the smooth ellipsoid normals.
      const skirt = 1 - 0.19 * v + 0.08 * Math.sin(5 * z + angle) * Math.cos(4 * x);
      pos.setXYZ(k, x * skirt - 0.1 * v, v, z * skirt);
    }
    g.scale(width, rise, width * 0.91);
    g.translate(reach, y, 0);
    g.rotateY(-angle);
    return g;
  }
  // Street trees reuse the trunk, atlas and crown profile but need fewer hanging clusters.
  const street: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const angle = i * 2.4, y = 0.673 + 0.064 * Math.sin(4 * i);
    leaves.push(spray(angle, 0.254, y, 0.193 + 0.017 * Math.cos(i), 0.147));
    leaves.push(spray(angle + 0.36, 0.346, y - 0.049, 0.106, 0.089, true));
    street.push(spray(angle, 0.22, y, 0.209, 0.164, true, true));
  }
  for (let i = 0; i < 3; i++) {
    const angle = 0.5 + i * Math.PI * 2 / 3, y = 0.79 + i * 0.023;
    leaves.push(spray(angle, 0.136, y, 0.194, 0.145, true));
    street.push(spray(angle, 0.123, y, 0.196, 0.145, true, true));
  }
  leaves.push(spray(0, 0.015, 0.874, 0.184, 0.126));
  street.push(spray(0, 0.015, 0.874, 0.184, 0.126, true, true));
  function bake(parts: THREE.BufferGeometry[], bark: boolean) {
    const geo = mergeGeometries(parts);
    const pos = geo.getAttribute('position'),
      normal = geo.getAttribute('normal');
    const colors = new Float32Array(pos.count * 3);
    const color = new THREE.Color(),
      dark = new THREE.Color(bark ? 0x653b30 : 0x637d85),
      light = new THREE.Color(bark ? 0xe4ab78 : 0xfff7b9);
    for (let j = 0; j < pos.count; j++) {
      const sun = normal.getY(j) * 0.34 - normal.getX(j) * 0.17;
      const groove = bark && j < vertices.count && (j % (sides + 1)) % 2 ? 0.24 : 0;
      const t = bark ? 0.36 + pos.getY(j) * 0.34 + sun * 0.55 - groove : (pos.getY(j) - 0.53) * 2.1 + sun * 1.06;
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
  // Stagger the rows with a deterministic jitter. Curved sides, a shaded
  // fold and a lit tip break up the old regular scallop pattern.
  const blade = c.createLinearGradient(0, -8, 0, 9);
  blade.addColorStop(0, '#58785b');
  blade.addColorStop(0.58, '#c6dfa3');
  blade.addColorStop(1, '#fffed8');
  for (let j = -2; j < 34; j++) {
    for (let i = -2; i < 18; i++) {
      const phase = (i & 15) * 17 + (j & 31) * 43;
      c.save();
      c.translate(i * 16 + (j & 1) * 8 + 3 * Math.cos(phase), j * 8 + 2 * Math.sin(phase));
      c.rotate(Math.sin(phase * 2) * 0.67);
      for (const side of [-1, 1]) {
        c.save();
        c.translate(side * 4, 0);
        c.rotate(-side * (0.4 + 0.25 * Math.sin(phase)));
        c.beginPath();
        c.moveTo(0, -8);
        c.bezierCurveTo(-9, -2, -6, 6, 0, 9);
        c.bezierCurveTo(6, 6, 9, -2, 0, -8);
        c.fillStyle = blade;
        c.fill();
        c.strokeStyle = '#5b804f';
        c.stroke();
        c.beginPath();
        c.moveTo(0, -6);
        c.quadraticCurveTo(side * 2, 1, 0, 6);
        c.strokeStyle = 'rgba(70,99,41,0.42)';
        c.stroke();
        c.restore();
      }
      c.restore();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  ctx.onDispose(() => map.dispose());
  return { trunk: bake(wood, true), crown: bake(leaves, false), streetCrown: bake(street, false), map };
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
  meadow.addColorStop(0, 'rgba(114,179,68,.46)');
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
      c.strokeStyle = 'rgba(196,167,93,.16)';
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
  // Cluster fine strokes into patches, following both curved paths and the sand edge.
  c.lineWidth = 0.078;
  for (let i = 0; i < 2400; i++) {
    const x = random() * 27 - 86, z = random() * 27 + 59;
    const dx = x - groveX, dz = z - groveZ;
    if (Math.abs(dx - bend(dz)) < 1 || Math.abs(dz - bend(dx)) < 1 ||
        Math.hypot(dx - 7.4, dz - 7.4) < 4.7) continue;
    const lean = Math.sin(x * 1.3 + z) * 0.1;
    c.strokeStyle = i % 2 ? 'rgba(38,98,48,.29)' : 'rgba(255,249,164,.36)';
    c.beginPath();
    for (let j = 0; j < 5; j++) {
      const u = x + random() * 0.38, v = z + random() * 0.23;
      c.moveTo(u, v);
      c.lineTo(u + lean, v - 0.08 - random() * 0.13);
    }
    c.stroke();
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
    // Warm soil and scattered fallen leaves at the foot of each tree.
    const soil = c.createRadialGradient(p.x, p.z, 0, p.x, p.z, h * 0.19);
    soil.addColorStop(0, '#9c6342');
    soil.addColorStop(0.53, 'rgba(185,120,61,.82)');
    soil.addColorStop(1, 'rgba(192,140,73,0)');
    c.fillStyle = soil;
    c.fillRect(p.x - h * 0.2, p.z - h * 0.2, h * 0.4, h * 0.4);
    for (let i = 0; i < 24; i++) {
      const angle = random() * Math.PI * 2, r = h * (0.09 + random() * 0.14);
      c.fillStyle = i % 3 ? '#da983f' : '#ffe285';
      c.beginPath();
      c.ellipse(p.x + r * Math.cos(angle), p.z + r * Math.sin(angle), 0.112, 0.05, angle * 3, 0, Math.PI * 2);
      c.fill();
    }
    spot(p.x, p.z, h * 0.155, h * 0.13, 0.46);
    spot(p.x, p.z, h * 0.08, h * 0.07, 0.72);
  }
  eachBed((x, z, side) => {
    spot(x + side * 0.34, z, 1.23, 1.39, 0.49);
    spot(x, z, 0.86, 0.92, 0.53);
    spot(x - side * 0.58, z, 0.36, 0.89, 0.31);
  });
  for (const dir of [-1, 1]) {
    for (let t = 3.2; t <= 11.2; t += groveStride) {
      const u = dir * t;
      spot(groveX + bend(u), groveZ + u, 0.98, 0.69, 0.57);
      spot(groveX + u, groveZ + bend(u), 0.69, 0.98, 0.57);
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
