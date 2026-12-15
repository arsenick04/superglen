import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Parkour } from '../../config/parkour';
import { paint } from '../InteriorArt';
import { FACE_VEC, type CityBuilding, type CityLayout } from './CityData';
import { box, cyl, merge, sph, type Part } from './ColorMesh';

const cream = 0xfff2cf;
const oak = 0x985336;
const glass = 0x39738c;
const homes = new Map([
  ['perumahan-house-58', { wall: 0xffdc98, roof: 0xe05442, trim: 0x258f88, door: 0xd14b31, peaks: 1 }],
  ['perumahan-house-57', { wall: 0xffc5a4, roof: 0x398a84, trim: 0x39777c, door: 0x9e4f39, peaks: 2 }],
  ['perumahan-house-56', { wall: 0xc2e3e6, roof: 0x9d6593, trim: 0x64558c, door: 0x4579a2, peaks: 0 }],
  ['perumahan-house-55', { wall: 0xe3ebbb, roof: 0xd77a42, trim: 0x528366, door: 0x48896b, peaks: 1 }],
]);

export function homeStyle(b: CityBuilding) {
  return b.kind === 'house' && b.face === 2 ? homes.get(b.id) : undefined;
}

// Tile relief in the upper part of the atlas. Solid trim samples the white margin.
function tiles(g: CanvasRenderingContext2D) {
  g.fillStyle = 'white';
  g.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 10; row++) {
    for (let i = -1; i < 17; i++) {
      const x = 32 * i + (row % 2) * 16,
        y = row * 44;
      const shade = g.createLinearGradient(0, y, 0, y + 54);
      shade.addColorStop(0, '#aaaaaa');
      shade.addColorStop(0.63, '#fff');
      shade.addColorStop(1, '#ddd');
      g.fillStyle = shade;
      g.strokeStyle = '#999';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 32, y);
      g.lineTo(x + 32, y + 39);
      g.arc(x + 16, y + 39, 16, 0, Math.PI);
      g.closePath();
      g.fill();
      g.stroke();
    }
  }
}

function cottage(b: CityBuilding, style: NonNullable<ReturnType<typeof homeStyle>>) {
  const parts: Part[] = [];
  const w = b.d,
    depth = b.w,
    h = b.wall,
    front = depth / 2;
  function add(geometry: THREE.BufferGeometry, c: number, x: number, y: number, z: number, angle = 0, tiled = false) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    if (!tiled) {
      const uv = g.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, 0.04);
    }
    parts.push({ g, c, p: [x, y, z], r: [0, 0, angle] });
  }
  function arch(x: number, y: number, z: number, width: number, height: number, c: number, thickness = 0.08) {
    const r = width / 2;
    const shape = new THREE.Shape();
    shape.moveTo(-r, 0);
    shape.lineTo(r, 0);
    shape.absarc(0, height - r, r, 0, Math.PI, false);
    shape.closePath();
    add(new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 6 }), c, x, y, z);
  }
  add(new RoundedBoxGeometry(w, h + 0.44, depth, 1, 0.24), style.wall, 0, h / 2 - 0.22, 0);
  add(new RoundedBoxGeometry(w + 0.08, 0.38, depth + 0.08, 1, 0.12), 0xd8b391, 0, 0.12, 0);
  add(new RoundedBoxGeometry(w + 0.48, 0.26, depth + 0.48, 1, 0.12), cream, 0, h - 0.15, 0);
  // Four pitched slopes follow the roof's walkable plateau.
  const k = Parkour.world.roofPlateau;
  const rise = b.roofH * (1 - k);
  for (let i = 0; i < 4; i++) {
    const a = ((i % 2 ? b.roofW : b.roofD) + 0.48) / 2;
    const d = ((i % 2 ? b.roofD : b.roofW) + 0.48) / 2;
    const slope = new THREE.BufferGeometry();
    slope.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-a, 0, d, a, 0, d, a * k, rise, d * k, -a * k, rise, d * k], 3),
    );
    slope.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0.135, 1, 0.135, 0.5 + k / 2, 1, 0.5 - k / 2, 1], 2));
    slope.setIndex([0, 1, 2, 0, 2, 3]);
    slope.computeVertexNormals();
    add(slope.rotateY((i * Math.PI) / 2), style.roof, 0, h, 0, 0, true);
    const edge = new THREE.Vector3(a, 0, d).applyAxisAngle(new THREE.Vector3(0, 1, 0), (i * Math.PI) / 2);
    const top = edge.clone().multiplyScalar(k);
    top.y = rise;
    const axis = top.clone().sub(edge);
    const ridge = cyl(0.075, 0.095, axis.length(), 8);
    ridge.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()));
    add(ridge, style.roof, (edge.x + top.x) / 2, h + rise / 2, (edge.z + top.z) / 2);
  }
  add(new RoundedBoxGeometry(w + 0.67, 0.15, depth + 0.67, 1, 0.07), style.roof, 0, h - 0.045, 0);
  add(box(0.55, 0.08, 0.55), style.roof, 0, h + rise - 0.03, 0);
  const awning = b.pieces.find((p) => p.type === 'awning');
  const door = awning ? b.z - awning.z : 0;
  arch(door, 0, front - 0.02, 1.66, 2.64, oak, 0.14);
  arch(door, 0, front + 0.11, 1.51, 2.56, cream);
  arch(door, 0.04, front + 0.2, 1.21, 2.36, style.door);
  for (const dx of [-0.36, -0.12, 0.12, 0.36]) add(box(0.018, 1.46, 0.018), oak, door + dx, 0.8, front + 0.28);
  add(sph(0.091), 0xffbe38, door + 0.39, 0.98, front + 0.34);
  function porthole(x: number, y: number, z: number, r: number) {
    for (const [i, c] of [oak, cream, glass].entries())
      add(cyl(r * (1 - i * 0.15), r * (1 - i * 0.15), 0.06, 20).rotateX(Math.PI / 2), c, x, y, z + i * 0.05);
    add(box(0.045, 1.4 * r, 0.05), cream, x, y, z + 0.14);
    add(box(1.4 * r, 0.045, 0.05), cream, x, y, z + 0.14);
  }
  porthole(door, 1.86, front + 0.29, 0.32);
  for (const s of [-1, 1]) {
    const x = s * (b.glen ? 1.8 : s < 0 ? 2.06 : 1.44);
    const y = 1.03;
    if (style.peaks === 0) porthole(x, 1.77, front + 0.05, 0.67);
    else {
      arch(x, y, front - 0.02, 1.21, 1.6, style.trim, 0.13);
      arch(x, y + 0.09, front + 0.12, 1.01, 1.41, cream);
      arch(x, y + 0.17, front + 0.21, 0.86, 1.25, glass);
      add(box(0.07, 1.26, 0.05), cream, x, y + 0.79, front + 0.3);
      add(box(0.88, 0.07, 0.05), cream, x, y + 0.83, front + 0.3);
    }
    add(box(1.38, 0.13, 0.46), cream, x, y, front + 0.12);
    add(box(1.12, 0.25, 0.32), style.trim, x, y - 0.09, front + 0.32);
    for (let i = -2; i <= 2; i++) {
      add(sph(0.16, 6, 4), 0x699842, x + i * 0.21, y + 0.1, front + 0.38);
      add(sph(0.085, 6, 4), i % 2 ? 0xffbd32 : 0xff7079, x + i * 0.21, y + 0.21, front + 0.45);
    }
    for (const side of [-1, 1]) {
      add(box(0.13, 1.49, 1.31), cream, (s * w) / 2, 1.81, side * 1.3);
      add(box(0.1, 1.27, 1.09), glass, s * (w / 2 + 0.05), 1.81, side * 1.3);
      add(box(0.1, 1.28, 0.08), cream, s * (w / 2 + 0.1), 1.81, side * 1.3);
      add(box(0.1, 0.08, 1.1), cream, s * (w / 2 + 0.1), 1.86, side * 1.3);
    }
  }
  const peaks = style.peaks === 2 ? [-1.7, 1.7] : style.peaks === 1 ? [0] : [];
  for (const x of peaks) {
    const peak = new THREE.Shape();
    peak.moveTo(-1.15, 0);
    peak.lineTo(0, 1.2);
    peak.lineTo(1.15, 0);
    peak.closePath();
    add(new THREE.ExtrudeGeometry(peak, { depth: 2.55, bevelEnabled: false }), cream, x, h - 0.18, front - 2.28);
    for (const s of [-1, 1])
      add(new RoundedBoxGeometry(1.93, 0.19, 2.75, 1, 0.08), style.roof, x + s * 0.61, h + 0.45, front - 0.88, -s * 0.81);
    if (b.glen) {
      add(cyl(0.34, 0.34, 0.08, 24).rotateX(Math.PI / 2), style.trim, x, h + 0.26, front + 0.32);
    } else porthole(x, h + 0.26, front + 0.29, 0.28);
  }
  if (b.glen) {
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5,
        r = i % 2 ? 0.146 : 0.29;
      if (i === 0) star.moveTo(0, r);
      else star.lineTo(r * Math.sin(a), r * Math.cos(a));
    }
    star.closePath();
    add(new THREE.ExtrudeGeometry(star, { depth: 0.05, bevelEnabled: false }), 0xffc42b, 0, h + 0.26, front + 0.36);
  }
  const [fx, fz] = FACE_VEC[b.face];
  const model = merge(parts);
  // Bake the soft eave shade into the near-white plaster and darken the base.
  const { position, color } = model.attributes;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const shade = 1 - 0.27 * Math.exp(-Math.abs(y - h) * 4) - 0.24 * Math.exp(-Math.abs(y) * 3);
    color.setXYZ(i, color.getX(i) * shade, color.getY(i) * shade, color.getZ(i) * shade);
  }
  return model.rotateY(Math.atan2(fx, fz)).translate(b.x, b.base, b.z);
}

export function addBotanicaHomes(layout: CityLayout, root: THREE.Object3D) {
  const row: THREE.BufferGeometry[] = [];
  const texture = paint(512, 512, tiles);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, map: texture, roughness: 0.92 });
  for (const building of layout.buildings) {
    const style = homeStyle(building);
    if (!style) continue;
    row.push(cottage(building, style));
  }
  const mesh = new THREE.Mesh(mergeGeometries(row), material);
  for (const home of row) home.dispose();
  mesh.castShadow = mesh.receiveShadow = true;
  root.add(mesh);
}
