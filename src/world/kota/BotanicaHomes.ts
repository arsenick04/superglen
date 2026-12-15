import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Parkour } from '../../config/parkour';
import { paint } from '../InteriorArt';
import { FACE_VEC, treePlatforms, type CityBuilding, type CityLayout, type CityPiece } from './CityData';
import { groundY, roadGroundY } from './CityTerrain';
import { box, cone, cyl, merge, sph, type Part } from './ColorMesh';

const CREAM = 0xfff2cf;
const OAK = 0x985336;
const GLASS = 0x39738c;
const GOLD_RIM = 0xffe48a;

/**
 * Calmer IMG_3900-inspired pastel storybook palette for Glen's three northern neighbours:
 * warm milk-cream walls keep the block harmonious while coral-terracotta, sage-teal,
 * and warm apricot tiled roofs bring cheerful storybook accents.
 */
const homes = new Map([
  ['perumahan-house-57', { wall: 0xfff4e2, roof: 0xdf6b59, trim: 0xc25b4b, door: 0xc95f4a, peaks: 2 }],
  ['perumahan-house-56', { wall: 0xf4f2e8, roof: 0x4b9a90, trim: 0x3d7d76, door: 0x4b84a8, peaks: 0 }],
  ['perumahan-house-55', { wall: 0xfaf2da, roof: 0xe08747, trim: 0x588c68, door: 0x4e8c67, peaks: 1 }],
]);

/** Stage 1 showcase block: Glen's protected family home + 3 northern neighbours, yards, trees, and front lamps. */
export function isInGlenShowcaseBlock(x: number, z: number): boolean {
  return x >= -75.5 && x <= -56.4 && z >= -44.2 && z <= -4.4;
}

/** Curated garden lawn zone inside the showcase block (skips generic scattered bushes/grass so storybook beds stay clean). */
export function isInGlenGardenVerge(x: number, z: number): boolean {
  return x >= -72.0 && x <= -57.8 && z >= -42.2 && z <= -6.2;
}

export function homeStyle(b: CityBuilding) {
  // The family home has its own model (`custom:rumah_glen`). Its generated lot ID may change — ALWAYS protected.
  if (b.glen) return undefined;
  return b.kind === 'house' && b.face === 2 ? homes.get(b.id) : undefined;
}

// Tile relief in the upper part of the atlas. Solid matte-clay parts sample the clean white margin at v = 0.04.
function tiles(g: CanvasRenderingContext2D) {
  g.fillStyle = 'white';
  g.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 10; row++) {
    for (let i = -1; i < 17; i++) {
      const x = 32 * i + (row % 2) * 16;
      const y = row * 44;
      const shade = g.createLinearGradient(0, y, 0, y + 54);
      shade.addColorStop(0, '#b5b5b5');
      shade.addColorStop(0.62, '#ffffff');
      shade.addColorStop(1, '#e2e2e2');
      g.fillStyle = shade;
      g.strokeStyle = '#a4a4a4';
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

function prepNonIndexed(geometry: THREE.BufferGeometry, tiled = false): THREE.BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  if (g !== geometry) geometry.dispose();
  if (!tiled) {
    let uv = g.getAttribute('uv');
    if (!uv) {
      uv = new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2);
      g.setAttribute('uv', uv);
    }
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, 0.04);
  }
  return g;
}

function cottage(b: CityBuilding, style: NonNullable<ReturnType<typeof homeStyle>>) {
  const parts: Part[] = [];
  const w = b.d;
  const depth = b.w;
  const h = b.wall;
  const front = depth / 2;

  function add(geometry: THREE.BufferGeometry, c: number, x: number, y: number, z: number, angle = 0, tiled = false) {
    parts.push({ g: prepNonIndexed(geometry, tiled), c, p: [x, y, z], r: [0, 0, angle] });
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

  // Soft rounded cottage body, warm sandstone plinth, and cream eave cornice.
  add(new RoundedBoxGeometry(w, h + 0.44, depth, 1, 0.24), style.wall, 0, h / 2 - 0.22, 0);
  add(new RoundedBoxGeometry(w + 0.1, 0.38, depth + 0.1, 1, 0.12), 0xdcc0a0, 0, 0.12, 0);
  add(new RoundedBoxGeometry(w + 0.48, 0.26, depth + 0.48, 1, 0.12), CREAM, 0, h - 0.15, 0);

  // Four pitched tiled roof slopes aligned exactly with the roof's walkable parkour plateau.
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
  add(new RoundedBoxGeometry(w + 0.67, 0.16, depth + 0.67, 1, 0.07), style.roof, 0, h - 0.045, 0);
  add(box(0.55, 0.08, 0.55), style.roof, 0, h + rise - 0.03, 0);

  // Arched storybook door + porthole window
  const awning = b.pieces.find((p) => p.type === 'awning');
  const door = awning ? b.z - awning.z : 0;
  arch(door, 0, front - 0.02, 1.66, 2.54, OAK, 0.14);
  arch(door, 0, front + 0.11, 1.5, 2.46, CREAM);
  arch(door, 0.04, front + 0.2, 1.2, 2.28, style.door);
  for (const dx of [-0.34, -0.11, 0.11, 0.34]) add(box(0.02, 1.4, 0.02), OAK, door + dx, 0.78, front + 0.28);
  add(sph(0.088), 0xffc84a, door + 0.37, 0.96, front + 0.34);

  function porthole(x: number, y: number, z: number, r: number) {
    for (const [i, c] of [OAK, CREAM, GLASS].entries()) {
      add(cyl(r * (1 - i * 0.15), r * (1 - i * 0.15), 0.06, 16).rotateX(Math.PI / 2), c, x, y, z + i * 0.05);
    }
    add(box(0.045, 1.4 * r, 0.05), CREAM, x, y, z + 0.14);
    add(box(1.4 * r, 0.045, 0.05), CREAM, x, y, z + 0.14);
  }
  porthole(door, 1.82, front + 0.29, 0.3);

  // Left-side front window (clear of the right-side wooden pergola step!) + cozy side windows.
  const leftWinX = -2.06;
  const winY = 1.04;
  if (style.peaks === 0) porthole(leftWinX, 1.77, front + 0.05, 0.65);
  else {
    arch(leftWinX, winY, front - 0.02, 1.18, 1.58, style.trim, 0.13);
    arch(leftWinX, winY + 0.09, front + 0.12, 0.98, 1.39, CREAM);
    arch(leftWinX, winY + 0.17, front + 0.21, 0.84, 1.23, GLASS);
    add(box(0.07, 1.24, 0.05), CREAM, leftWinX, winY + 0.78, front + 0.3);
    add(box(0.86, 0.07, 0.05), CREAM, leftWinX, winY + 0.82, front + 0.3);
  }
  add(new RoundedBoxGeometry(1.36, 0.14, 0.44, 1, 0.05), CREAM, leftWinX, winY, front + 0.12);
  add(new RoundedBoxGeometry(1.12, 0.24, 0.3, 1, 0.06), style.trim, leftWinX, winY - 0.09, front + 0.32);
  for (let i = -2; i <= 2; i++) {
    add(sph(0.15, 6, 4), 0x73b050, leftWinX + i * 0.21, winY + 0.1, front + 0.37);
    if (i % 2 === 0) add(sph(0.085, 6, 4), i === 0 ? 0xf6af53 : 0xeb92a5, leftWinX + i * 0.21, winY + 0.2, front + 0.43);
  }

  // Right-side front upper porthole tucked neatly ABOVE the wooden garden shelf (zero overlap!).
  porthole(1.88, 2.74, front + 0.05, 0.42);

  for (const s of [-1, 1]) {
    for (const side of [-1, 1]) {
      add(box(0.13, 1.44, 1.26), CREAM, (s * w) / 2, 1.81, side * 1.3);
      add(box(0.1, 1.22, 1.04), GLASS, s * (w / 2 + 0.05), 1.81, side * 1.3);
      add(box(0.1, 1.24, 0.08), CREAM, s * (w / 2 + 0.1), 1.81, side * 1.3);
      add(box(0.1, 0.08, 1.06), CREAM, s * (w / 2 + 0.1), 1.86, side * 1.3);
    }
  }

  // Cozy roof gable dormers
  const peaks = style.peaks === 2 ? [-1.7, 1.7] : style.peaks === 1 ? [0] : [];
  for (const x of peaks) {
    const peak = new THREE.Shape();
    peak.moveTo(-1.12, 0);
    peak.lineTo(0, 1.18);
    peak.lineTo(1.12, 0);
    peak.closePath();
    add(new THREE.ExtrudeGeometry(peak, { depth: 2.55, bevelEnabled: false }), CREAM, x, h - 0.18, front - 2.28);
    for (const s of [-1, 1]) {
      add(new RoundedBoxGeometry(1.9, 0.19, 2.72, 1, 0.08), style.roof, x + s * 0.6, h + 0.45, front - 0.88, -s * 0.81);
    }
    porthole(x, h + 0.26, front + 0.29, 0.27);
  }

  // Integrated stylized parkour pieces (replaces clunky white AC box & boxy pink awning at exact collider bounds!)
  for (const p of b.pieces) {
    addStyledParkourPiece(parts, b, p, style);
  }

  const [fx, fz] = FACE_VEC[b.face];
  const model = merge(parts);
  // Bake warm eave shade & grounded base occlusion into vertex colours.
  const { position, color } = model.attributes;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const shade = 1 - 0.22 * Math.exp(-Math.abs(y - h) * 4) - 0.2 * Math.exp(-Math.abs(y) * 3);
    color.setXYZ(i, color.getX(i) * shade, color.getY(i) * shade, color.getZ(i) * shade);
  }
  return model.rotateY(Math.atan2(fx, fz)).translate(b.x, b.base, b.z);
}

/**
 * Draw integrated storybook parkour ledges (`ac` -> wooden garden pergola deck, `awning` -> rounded scalloped porch canopy)
 * in the cottage's local frame (where +Z = outward facade normal +X in world for face=2, and local +X = world -Z).
 */
function addStyledParkourPiece(
  parts: Part[],
  b: CityBuilding,
  p: CityPiece,
  style: NonNullable<ReturnType<typeof homeStyle>>,
): void {
  // For face=2 (facing +X): world (dx, dz) maps to local (lx = -dz, lz = +dx).
  const lx = b.z - p.z;
  const lz = p.x - b.x;
  const topY = p.top - b.base;
  const pw = p.d; // span along facade (local X)
  const pd = p.w; // depth outward from wall (local Z)

  const push = (g: THREE.BufferGeometry, c: number, x: number, y: number, z: number, r: [number, number, number] = [0, 0, 0]) => {
    parts.push({ g: prepNonIndexed(g, false), c, p: [x, y, z], r });
  };

  if (p.type === 'ac') {
    // Charming wooden garden pergola / planter-shelf porch (zero clunky white AC box!).
    const deckH = 0.22;
    push(new RoundedBoxGeometry(pw + 0.06, deckH, pd + 0.06, 1, 0.07), 0xd8a874, lx, topY - deckH / 2, lz);
    // Warm golden rim along top front & side edges so kids immediately read it as a climbable step.
    push(new RoundedBoxGeometry(pw + 0.08, 0.055, 0.08, 1, 0.02), GOLD_RIM, lx, topY - 0.015, lz + pd / 2 + 0.01);
    // Two rounded cream support posts reaching down to the lawn + lower wooden bench shelf.
    const postH = Math.max(0.4, topY - deckH);
    for (const sx of [-1, 1]) {
      push(cyl(0.075, 0.085, postH, 8), CREAM, lx + sx * (pw / 2 - 0.14), postH / 2, lz + pd / 2 - 0.14);
      push(cyl(0.06, 0.07, postH, 8), OAK, lx + sx * (pw / 2 - 0.14), postH / 2, lz - pd / 2 + 0.12);
    }
    // Lower garden flower box nestled under the deck
    push(new RoundedBoxGeometry(pw - 0.22, 0.34, 0.44, 1, 0.08), 0xc97b54, lx, 0.2, lz + 0.1);
    for (let i = -1; i <= 1; i++) {
      push(sph(0.22, 7, 5), 0x76b852, lx + i * 0.32, 0.46, lz + 0.12);
      push(sph(0.11, 6, 4), i === 0 ? 0xf6af53 : 0xeb92a5, lx + i * 0.32, 0.62, lz + 0.2);
    }
  } else if (p.type === 'awning') {
    // Soft rounded scalloped storybook canopy over the arched front door (replaces boxy pink stripe!).
    const thick = p.thick ?? 0.25;
    push(new RoundedBoxGeometry(pw + 0.1, thick, pd + 0.1, 1, 0.09), style.roof, lx, topY - thick / 2, lz);
    // Soft cream top highlight trim for jump clarity
    push(new RoundedBoxGeometry(pw + 0.06, 0.06, 0.09, 1, 0.025), GOLD_RIM, lx, topY - 0.01, lz + pd / 2 + 0.01);
    // Rounded cream scallop trim along the front valance
    const scallops = 6;
    for (let i = 0; i < scallops; i++) {
      const sx = lx - pw / 2 + (pw / scallops) * (i + 0.5);
      push(sph(0.14, 7, 5), CREAM, sx, topY - thick - 0.02, lz + pd / 2 - 0.02);
    }
    // Graceful cream porch columns on the outer corners down to the yard
    const colH = Math.max(0.5, topY - thick);
    for (const sx of [-1, 1]) {
      push(cyl(0.075, 0.09, colH, 8), CREAM, lx + sx * (pw / 2 - 0.12), colH / 2, lz + pd / 2 - 0.12);
      push(cyl(0.12, 0.14, 0.18, 8), 0xdcc0a0, lx + sx * (pw / 2 - 0.12), 0.09, lz + pd / 2 - 0.12);
    }
  }
}

/** Build a lush storybook organic branching tree (IMG_3902) in world coordinates. */
function addStorybookTree(
  parts: Part[],
  x: number,
  y: number,
  z: number,
  scale: number,
  palette: 'green' | 'sakura' | 'orange',
  climbSteps?: ReturnType<typeof treePlatforms>,
): void {
  const push = (g: THREE.BufferGeometry, c: number, px: number, py: number, pz: number, r: [number, number, number] = [0, 0, 0], s: [number, number, number] = [1, 1, 1]) => {
    parts.push({ g: prepNonIndexed(g, false), c, p: [px, py, pz], r, s });
  };

  const bark = 0x8f5e3c;
  const barkDark = 0x774c30;
  const [leafHi, leafMid, leafLo] =
    palette === 'sakura'
      ? [0xffc2d4, 0xeb92a5, 0xc96982]
      : palette === 'orange'
        ? [0xffcc70, 0xf6af53, 0xd47c32]
        : [0xb9d978, 0x82b958, 0x467f60];

  // Ground contact shadow pad right beneath trunk
  push(cyl(0.95 * scale, 1.05 * scale, 0.03, 12), 0x45744a, x, y + 0.015, z);

  // Flared root base + slightly curved organic trunk
  const crownTop = climbSteps?.length ? climbSteps[4].center[1] + climbSteps[4].size[1] / 2 : y + 4.9 * scale;
  const trunkH = Math.max(1.8, (crownTop - y) * 0.56);
  push(cyl(0.22 * scale, 0.34 * scale, trunkH * 0.55, 9), barkDark, x, y + trunkH * 0.275, z);
  push(cyl(0.15 * scale, 0.23 * scale, trunkH * 0.55, 9), bark, x + 0.06 * scale, y + trunkH * 0.74, z - 0.04 * scale, [0.05, 0, -0.07]);

  // Three organic branching forks leading into the puffy canopy
  const forkY = y + trunkH * 0.88;
  const branches: [number, number, number, number, number][] = [
    [0.52, 0.52, 0.25, -0.45, 0.2],
    [-0.5, 0.48, -0.22, 0.42, -0.2],
    [0.12, 0.56, -0.48, -0.1, -0.42],
  ];
  for (const [bx, by, bz, rz, rx] of branches) {
    push(cyl(0.08 * scale, 0.13 * scale, 1.15 * scale, 7), bark, x + bx * scale, forkY + by * scale, z + bz * scale, [rx, 0, rz]);
  }

  // If climbable, wrap each physics branch platform in an organic rounded mossy bough!
  if (climbSteps && climbSteps.length >= 4) {
    for (const step of climbSteps.slice(0, 4)) {
      const [cx, cy, cz] = step.center;
      const [sw, sh, sd] = step.size;
      push(new RoundedBoxGeometry(sw, Math.max(0.24, sh), sd, 1, 0.1), bark, cx, cy - 0.04, cz);
      push(new RoundedBoxGeometry(sw * 0.88, 0.12, sd * 0.88, 1, 0.05), leafMid, cx, cy + sh / 2 - 0.02, cz);
    }
  }

  // Clustered puffy volumetric rounded canopy domes (baked sunlit top / mid / cool shadow underside)
  const cy = crownTop - 0.95 * scale;
  const lobes: [number, number, number, number, number, number][] = [
    // [ox, oy, oz, rx, ry, col]
    [0, -0.22, 0, 1.48, 1.05, leafLo],
    [-0.88, -0.05, 0.42, 1.05, 0.88, leafMid],
    [0.92, -0.08, -0.35, 1.08, 0.86, leafMid],
    [0.25, 0.05, 0.88, 0.98, 0.84, leafMid],
    [-0.28, 0.08, -0.86, 1.02, 0.85, leafLo],
    [0.12, 0.62, 0.1, 1.24, 0.96, leafHi],
    [-0.55, 0.48, 0.25, 0.86, 0.72, leafHi],
    [0.58, 0.44, -0.18, 0.84, 0.7, leafHi],
  ];
  for (const [ox, oy, oz, rx, ry, col] of lobes) {
    push(sph(1, 7, 5), col, x + ox * scale, cy + oy * scale, z + oz * scale, [0, 0, 0], [rx * scale, ry * scale, rx * scale]);
  }
}

/** Build a rounded pastel-teal & cream storybook lantern streetlamp. */
function addStorybookLamp(parts: Part[], glowParts: Part[], x: number, y: number, z: number): void {
  const push = (g: THREE.BufferGeometry, c: number, px: number, py: number, pz: number, r: [number, number, number] = [0, 0, 0]) => {
    parts.push({ g: prepNonIndexed(g, false), c, p: [px, py, pz], r });
  };
  const teal = 0x4b8f96;
  const coralGold = 0xe8a44c;
  // Soft rounded pedestal + tapered pole + cream collars + curved top hood
  push(cyl(0.24, 0.3, 0.34, 10), 0xdcc8ad, x, y + 0.17, z);
  push(cyl(0.08, 0.12, 3.05, 10), teal, x, y + 1.85, z);
  push(cyl(0.13, 0.13, 0.12, 10), CREAM, x, y + 0.42, z);
  push(cyl(0.11, 0.11, 0.1, 10), CREAM, x, y + 3.28, z);
  // Curved rounded arm extending toward road (+X)
  push(new RoundedBoxGeometry(0.72, 0.11, 0.11, 1, 0.045), teal, x + 0.32, y + 3.42, z);
  push(sph(0.1, 8, 6), CREAM, x, y + 3.46, z);
  push(cone(0.32, 0.24, 10), coralGold, x + 0.62, y + 3.55, z);
  push(cyl(0.24, 0.28, 0.06, 10), CREAM, x + 0.62, y + 3.42, z);
  // Warm glowing lantern globe (separate emissive mesh)
  glowParts.push({ g: prepNonIndexed(sph(0.21, 10, 7), false), c: 0xfff0b2, p: [x + 0.62, y + 3.24, z] });
}

/** Build clustered rounded bushes, flower mounds, boulders, stepping stones, and soft curb edging for the Glen Showcase Block. */
function addGlenBlockLandscaping(L: CityLayout, parts: Part[], glowParts: Part[]): void {
  const push = (g: THREE.BufferGeometry, c: number, px: number, py: number, pz: number, r: [number, number, number] = [0, 0, 0], s: [number, number, number] = [1, 1, 1]) => {
    parts.push({ g: prepNonIndexed(g, false), c, p: [px, py, pz], r, s });
  };

  // 1. Replace all 6 CityData trees inside the Glen Showcase Block with lush storybook branching trees!
  for (const t of L.trees) {
    if (!isInGlenShowcaseBlock(t.x, t.z)) continue;
    const platforms = treePlatforms(t);
    // Assign harmonious palette accents matching IMG_3902 (fresh greens + warm sakura pink & autumn orange behind neighbours!)
    const pal: 'green' | 'sakura' | 'orange' =
      t.z < -33 ? 'orange' : t.z < -24 && t.x < -70 ? 'sakura' : 'green';
    addStorybookTree(parts, t.x, t.base, t.z, t.s, pal, platforms.length ? platforms : undefined);
  }
  // Two small decorative sakura & apricot trees framing the north garden corner & backyard sightline (no collision conflict).
  addStorybookTree(parts, -68.4, groundY(-68.4, -41.2), -41.2, 0.72, 'sakura');
  addStorybookTree(parts, -68.6, groundY(-68.6, -24.0), -24.0, 0.68, 'orange');

  // 2. Replace the 2 streetlamps inside the Glen Showcase Block with rounded storybook lantern lamps!
  for (const l of L.lamps) {
    if (!isInGlenShowcaseBlock(l.x, l.z)) continue;
    addStorybookLamp(parts, glowParts, l.x, roadGroundY(l.x, l.z), l.z);
  }
  // Add one matching cozy lamp near the south-east corner of Glen's block verge (clear of driveway & sidewalk walk lane).
  addStorybookLamp(parts, glowParts, -57.2, roadGroundY(-57.2, -15.4), -15.4);

  // 3. Winding warm honey & warm-grey rounded stepping stones (IMG_3902) along the front garden lawn!
  const stones: [number, number, number, number, number][] = [
    // [x, z, w, d, yaw] — meanders cleanly from Glen's front verge north past all 3 cottages
    [-58.85, -14.8, 0.78, 0.56, 0.14],
    [-58.58, -16.0, 0.72, 0.54, -0.18],
    [-58.82, -17.3, 0.8, 0.58, 0.08],
    [-58.65, -18.6, 0.74, 0.54, -0.12],
    [-59.2, -19.5, 0.76, 0.54, 0.22], // branches gently toward cottage 57 door
    [-58.78, -22.2, 0.78, 0.56, -0.1],
    [-58.55, -23.6, 0.74, 0.54, 0.16],
    [-58.82, -25.0, 0.8, 0.58, -0.06],
    [-58.64, -26.4, 0.74, 0.54, 0.12],
    [-59.2, -27.7, 0.76, 0.54, -0.2], // branches gently toward cottage 56 door
    [-58.74, -29.8, 0.78, 0.56, 0.1],
    [-58.54, -31.2, 0.74, 0.54, -0.15],
    [-58.82, -32.6, 0.8, 0.58, 0.06],
    [-58.62, -34.0, 0.74, 0.54, -0.12],
    [-59.2, -36.0, 0.76, 0.54, 0.18], // branches gently toward cottage 55 door
    [-58.75, -38.4, 0.78, 0.56, -0.08],
    [-59.1, -39.8, 0.76, 0.54, 0.28],
    [-60.3, -40.8, 0.74, 0.56, 0.65],
  ];
  for (let i = 0; i < stones.length; i++) {
    const [sx, sz, sw, sd, yaw] = stones[i];
    const sy = groundY(sx, sz);
    const col = i % 2 === 0 ? 0xe7c79d : 0xb7aea2;
    // Soft contact shadow rim directly under each stepping stone
    push(cyl(Math.max(sw, sd) * 0.58, Math.max(sw, sd) * 0.62, 0.025, 10), 0x497c4c, sx, sy + 0.015, sz);
    push(new RoundedBoxGeometry(sw, 0.12, sd, 1, 0.048), col, sx, sy + 0.055, sz, [0, yaw, 0]);
  }

  // 4. Warm cream-honey rounded low garden curb along the lawn-to-sidewalk boundary (open at Glen's door/driveway!).
  const curbSpans: [number, number][] = [
    [-40.5, -21.8],
    [-19.2, -14.8],
  ];
  for (const [z0, z1] of curbSpans) {
    const len = z1 - z0;
    const zMid = (z0 + z1) / 2;
    const cy = groundY(-58.08, zMid);
    push(new RoundedBoxGeometry(0.24, 0.14, len, 1, 0.055), 0xebd8bc, -58.08, cy + 0.06, zMid);
  }

  // 5. Clustered velvety rounded bushes & colorful flower tufts (pink #EB92A5, marigold #F6AF53, buttercup #FFE066)
  // Framing Glen's yard edges (clear of door, Wuling EV, crate steps) and the 3 cottages!
  const bushes: [number, number, number, number][] = [
    // [x, z, scale, flowerCol (0 = plain lush bush)]
    [-59.6, -15.4, 0.85, 0xeb92a5],
    [-60.4, -16.1, 0.65, 0xf6af53],
    [-66.8, -15.5, 0.95, 0xeb92a5],
    [-66.5, -23.8, 0.92, 0xf6af53],
    [-59.7, -23.9, 0.78, 0xeb92a5],
    [-60.5, -24.4, 0.62, 0xffe066],
    [-59.7, -32.4, 0.8, 0xf6af53],
    [-60.5, -33.0, 0.64, 0xeb92a5],
    [-66.6, -32.4, 0.95, 0xffe066],
    [-60.2, -40.2, 0.88, 0xeb92a5],
    [-62.4, -40.8, 0.95, 0xf6af53],
    [-65.2, -40.6, 0.9, 0xffe066],
    [-59.3, -8.2, 0.7, 0xeb92a5], // cheerful corner flower tuft near Glen's south garden edge (clear of crates/door)
    [-65.4, -6.2, 0.82, 0xf6af53],
  ];
  for (const [bx, bz, bs, fcol] of bushes) {
    const by = groundY(bx, bz);
    // Soft ground shadow + 3 overlapping velvety foliage puffs
    push(cyl(0.68 * bs, 0.74 * bs, 0.025, 8), 0x45744a, bx, by + 0.015, bz);
    push(sph(0.48 * bs, 7, 5), 0x76b852, bx, by + 0.34 * bs, bz, [0, 0, 0], [1.15, 0.86, 1.1]);
    push(sph(0.36 * bs, 6, 4), 0x99d164, bx + 0.32 * bs, by + 0.28 * bs, bz + 0.18 * bs);
    push(sph(0.34 * bs, 6, 4), 0x5d9d4a, bx - 0.3 * bs, by + 0.26 * bs, bz - 0.16 * bs);
    if (fcol) {
      push(sph(0.11 * bs, 5, 4), fcol, bx + 0.18 * bs, by + 0.62 * bs, bz + 0.15 * bs);
      push(sph(0.095 * bs, 5, 4), fcol, bx - 0.22 * bs, by + 0.52 * bs, bz + 0.22 * bs);
      push(sph(0.095 * bs, 5, 4), 0xfff5d6, bx + 0.34 * bs, by + 0.48 * bs, bz - 0.05 * bs);
    }
  }

  // 6. Smooth rounded garden boulders (IMG_3902) tucked beside bushes & trees
  const rocks: [number, number, number, number][] = [
    [-60.6, -15.6, 0.46, 0.4],
    [-60.7, -24.6, 0.42, -0.6],
    [-60.8, -33.2, 0.44, 0.9],
    [-61.5, -40.9, 0.56, 0.2],
    [-66.9, -6.0, 0.52, -0.3],
  ];
  for (const [rx, rz, rs, yaw] of rocks) {
    const ry = groundY(rx, rz);
    push(cyl(rs * 1.15, rs * 1.25, 0.025, 8), 0x45744a, rx, ry + 0.015, rz);
    push(sph(rs, 7, 5), 0xb7aea2, rx, ry + rs * 0.52, rz, [0, yaw, 0], [1.28, 0.76, 1.05]);
  }
}

export function addBotanicaHomes(layout: CityLayout, root: THREE.Object3D) {
  const row: THREE.BufferGeometry[] = [];
  const texture = paint(512, 512, tiles);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, map: texture, roughness: 0.9, metalness: 0 });
  for (const building of layout.buildings) {
    const style = homeStyle(building);
    if (!style) continue;
    row.push(cottage(building, style));
  }

  const landscapeParts: Part[] = [];
  const glowParts: Part[] = [];
  addGlenBlockLandscaping(layout, landscapeParts, glowParts);
  if (landscapeParts.length) row.push(merge(landscapeParts));

  const mesh = new THREE.Mesh(mergeGeometries(row), material);
  for (const geom of row) geom.dispose();
  mesh.castShadow = mesh.receiveShadow = true;
  root.add(mesh);

  if (glowParts.length) {
    const glowGeo = merge(glowParts);
    const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    const glowMesh = new THREE.Mesh(glowGeo, glowMat);
    root.add(glowMesh);
  }
}
