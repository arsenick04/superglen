import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { isInGlenShowcaseBlock } from './BotanicaHomes';
import type { CityLayout, DistrictId } from './CityData';
import { inSawahZone, inWorshipSite } from './CityLandmarks';
import { inRiverChannel, inUnderpass, onRiverBridge } from './CityRiver';
import { groundY } from './CityTerrain';
import { cyl, merge, type Part } from './ColorMesh';

export interface StorybookNatureGeometries {
  treeTrunk: THREE.BufferGeometry;
  treeCanopy: THREE.BufferGeometry;
  pine: THREE.BufferGeometry;
  bush: THREE.BufferGeometry;
  flowerLeaf: THREE.BufferGeometry;
  flowerBloom: THREE.BufferGeometry;
  grass: THREE.BufferGeometry;
  rock: THREE.BufferGeometry;
  dispose(): void;
}

const tmpColA = new THREE.Color();
const tmpColB = new THREE.Color();
const tmpColC = new THREE.Color();

/** Convert geometry to non-indexed and bake vertical + radial storybook clay shading into vertex colours. */
function shadePart(
  geometry: THREE.BufferGeometry,
  topHex: number,
  midHex: number,
  botHex: number,
  yMin: number,
  yMax: number,
  pos: [number, number, number] = [0, 0, 0],
  rot: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1],
): THREE.BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  if (g !== geometry) geometry.dispose();
  if (scale[0] !== 1 || scale[1] !== 1 || scale[2] !== 1) g.scale(scale[0], scale[1], scale[2]);
  if (rot[0] || rot[1] || rot[2]) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rot[0], rot[1], rot[2]));
    g.applyMatrix4(m);
  }
  if (pos[0] || pos[1] || pos[2]) g.translate(pos[0], pos[1], pos[2]);
  g.deleteAttribute('uv');

  const p = g.getAttribute('position');
  const cols = new Float32Array(p.count * 3);
  tmpColA.setHex(botHex);
  tmpColB.setHex(midHex);
  tmpColC.setHex(topHex);
  const out = new THREE.Color();
  const span = Math.max(0.001, yMax - yMin);
  for (let i = 0; i < p.count; i++) {
    const t = THREE.MathUtils.clamp((p.getY(i) - yMin) / span, 0, 1);
    if (t < 0.5) out.lerpColors(tmpColA, tmpColB, t * 2);
    else out.lerpColors(tmpColB, tmpColC, (t - 0.5) * 2);
    cols[i * 3] = out.r;
    cols[i * 3 + 1] = out.g;
    cols[i * 3 + 2] = out.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return g;
}

function mergeSafe(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  if (!merged) throw new Error('StorybookNature: mergeGeometries failed');
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Build lean, plush clay-storybook vegetation geometries matching MegaKit target sizes so every
 * existing collider, climbable branch platform, and scale factor stays 100% aligned.
 */
export function buildStorybookNatureGeometries(sizes: {
  tree_a: THREE.Vector3;
  pine_a: THREE.Vector3;
  bush: THREE.Vector3;
  flowerbed: THREE.Vector3;
  grass: THREE.Vector3;
  rock: THREE.Vector3;
}): StorybookNatureGeometries {
  // 1a. Organic branching tree trunk (graceful slimmer proportions, normalized height 1.0 -> scaled to tree_a.y).
  const th = sizes.tree_a.y;
  const trunkParts: THREE.BufferGeometry[] = [
    // Subtle grounded root shadow disc
    shadePart(new THREE.CylinderGeometry(0.14, 0.16, 0.006, 7), 0x45744a, 0x45744a, 0x3b6742, 0, 0.01, [0, 0.004, 0]),
    // Flared warm oak lower trunk
    shadePart(new THREE.CylinderGeometry(0.036, 0.058, 0.34, 7), 0x91603d, 0x825335, 0x674027, 0, 0.34, [0, 0.17, 0]),
    // Gently leaning upper trunk
    shadePart(new THREE.CylinderGeometry(0.025, 0.038, 0.32, 6), 0x9a6946, 0x8a5b3b, 0x764c30, 0.28, 0.62, [0.012, 0.45, -0.007], [0.05, 0, -0.065]),
    // Three organic forked branches reaching into the rounded crown
    shadePart(new THREE.CylinderGeometry(0.014, 0.024, 0.24, 5), 0x986643, 0x885939, 0x744b2f, 0.46, 0.74, [0.084, 0.59, 0.040], [0.18, 0, -0.46]),
    shadePart(new THREE.CylinderGeometry(0.014, 0.024, 0.23, 5), 0x986643, 0x885939, 0x744b2f, 0.46, 0.74, [-0.080, 0.58, -0.034], [-0.18, 0, 0.44]),
    shadePart(new THREE.CylinderGeometry(0.013, 0.022, 0.23, 5), 0x986643, 0x885939, 0x744b2f, 0.46, 0.74, [0.016, 0.60, -0.078], [-0.44, 0, -0.08]),
  ];
  const treeTrunk = mergeSafe(trunkParts);
  treeTrunk.scale(th, th, th);
  treeTrunk.computeBoundingBox();

  // 1b. Volumetric clustered rounded tree canopy (6 plush overlapping domes, neutral sunlit-white -> cool shadow vertex colours).
  const canopyLobes: [number, number, number, number, number, number, number, number][] = [
    // [ox, oy, oz, rx, ry, topHex, midHex, botHex]
    [0, 0.68, 0, 0.29, 0.20, 0xe8f0e8, 0xc8d8d0, 0x8ea9a8],
    [-0.18, 0.71, 0.08, 0.22, 0.17, 0xf6fbf2, 0xdbe6dc, 0x9cb4b2],
    [0.19, 0.70, -0.07, 0.22, 0.17, 0xf6fbf2, 0xdbe6dc, 0x9cb4b2],
    [0.05, 0.73, 0.18, 0.20, 0.16, 0xf8fcf4, 0xe0eadf, 0xa2b8b5],
    [-0.06, 0.73, -0.18, 0.20, 0.16, 0xf2f7f0, 0xd4e0d8, 0x95adb0],
    [0.01, 0.85, 0.01, 0.24, 0.17, 0xffffff, 0xedf4ea, 0xb8ccc6],
  ];
  const canopyParts = canopyLobes.map(([ox, oy, oz, rx, ry, cTop, cMid, cBot]) =>
    shadePart(new THREE.SphereGeometry(1, 6, 5), cTop, cMid, cBot, oy - ry, oy + ry, [ox, oy, oz], [0, 0, 0], [rx, ry, rx]),
  );
  const treeCanopy = mergeSafe(canopyParts);
  treeCanopy.scale(th, th, th);
  treeCanopy.computeBoundingBox();

  // 2. Soft rounded storybook toy-pine (IMG_3900): warm oak trunk + 3 plush rounded-bottom pine tiers + soft tip cap.
  const ph = sizes.pine_a.y;
  const pineParts: THREE.BufferGeometry[] = [
    shadePart(new THREE.CylinderGeometry(0.13, 0.15, 0.006, 7), 0x45744a, 0x45744a, 0x3b6742, 0, 0.01, [0, 0.004, 0]),
    shadePart(new THREE.CylinderGeometry(0.030, 0.048, 0.32, 6), 0x90603e, 0x7f5133, 0x653f27, 0, 0.32, [0, 0.16, 0]),
    // Lower tier + plush rounded underside cushion (solid from below!)
    shadePart(new THREE.ConeGeometry(0.265, 0.36, 7, 1, false), 0x94c966, 0x6ca855, 0x457c58, 0.23, 0.59, [0, 0.41, 0]),
    shadePart(new THREE.SphereGeometry(1, 6, 4), 0x6ba754, 0x518b52, 0x3b6b50, 0.19, 0.31, [0, 0.25, 0], [0, 0, 0], [0.255, 0.065, 0.255]),
    // Middle tier + cushion
    shadePart(new THREE.ConeGeometry(0.21, 0.34, 7, 1, false), 0xa4d472, 0x76b35a, 0x4b8459, 0.44, 0.78, [0, 0.61, 0], [0, 0.39, 0]),
    shadePart(new THREE.SphereGeometry(1, 6, 4), 0x75b259, 0x589355, 0x417452, 0.40, 0.51, [0, 0.455, 0], [0, 0, 0], [0.20, 0.055, 0.20]),
    // Top tier + soft rounded apex puff
    shadePart(new THREE.ConeGeometry(0.145, 0.30, 7, 1, false), 0xb7df7e, 0x86c060, 0x558e5b, 0.66, 0.96, [0, 0.81, 0]),
    shadePart(new THREE.SphereGeometry(1, 6, 4), 0xc5e88b, 0xa8d674, 0x7eb85c, 0.90, 1.0, [0, 0.955, 0], [0, 0, 0], [0.052, 0.048, 0.052]),
  ];
  const pine = mergeSafe(pineParts);
  pine.scale(ph, ph, ph);
  pine.computeBoundingBox();

  // 3. Velvety rounded storybook bush (3 overlapping plush domes + subtle contact shadow).
  const bh = sizes.bush.y;
  const bushParts: THREE.BufferGeometry[] = [
    shadePart(new THREE.CylinderGeometry(0.62, 0.68, 0.02, 7), 0x447349, 0x447349, 0x3a6440, 0, 0.02, [0, 0.012, 0]),
    shadePart(new THREE.SphereGeometry(1, 6, 4), 0xb7dc76, 0x80b956, 0x477e5d, 0.02, 0.96, [0, 0.44, 0], [0, 0, 0], [0.58, 0.46, 0.56]),
    shadePart(new THREE.SphereGeometry(1, 6, 4), 0xc2e380, 0x8cc35e, 0x4f875d, 0.02, 0.82, [0.34, 0.35, 0.18], [0, 0, 0], [0.42, 0.36, 0.40]),
    shadePart(new THREE.SphereGeometry(1, 6, 4), 0xa9d26c, 0x73ae50, 0x427758, 0.02, 0.78, [-0.34, 0.33, -0.14], [0, 0, 0], [0.40, 0.34, 0.38]),
  ];
  const bush = mergeSafe(bushParts);
  bush.scale(bh, bh, bh);
  bush.computeBoundingBox();

  // 4a. Flowerbed foliage cushion (fresh lush spring green, untinted).
  const fh = sizes.flowerbed.y;
  const flowerLeafParts: THREE.BufferGeometry[] = [
    shadePart(new THREE.CylinderGeometry(0.56, 0.62, 0.02, 7), 0x46764b, 0x46764b, 0x3c6742, 0, 0.02, [0, 0.012, 0]),
    shadePart(new THREE.SphereGeometry(1, 6, 4), 0xa9d46d, 0x78b552, 0x477e5a, 0.0, 0.56, [0, 0.25, 0], [0, 0, 0], [0.54, 0.28, 0.52]),
    shadePart(new THREE.SphereGeometry(1, 5, 4), 0xb3da74, 0x82bd58, 0x4d845c, 0.0, 0.48, [0.28, 0.21, 0.16], [0, 0, 0], [0.35, 0.23, 0.33]),
  ];
  const flowerLeaf = mergeSafe(flowerLeafParts);
  flowerLeaf.scale(fh, fh, fh);
  flowerLeaf.computeBoundingBox();

  // 4b. Flowerbed blossoms (5 plump neutral white-to-cream domes so instanceColor creates crisp district-grouped flowers!).
  const bloomSpots: [number, number, number, number][] = [
    [0.02, 0.58, 0.04, 0.165],
    [0.29, 0.48, 0.18, 0.145],
    [-0.26, 0.46, 0.20, 0.145],
    [0.20, 0.47, -0.24, 0.14],
    [-0.24, 0.45, -0.20, 0.14],
  ];
  const flowerBloomParts = bloomSpots.map(([bx, by, bz, r]) =>
    shadePart(new THREE.SphereGeometry(1, 5, 4), 0xffffff, 0xfaf6ee, 0xd8d6d2, by - r * 0.8, by + r * 0.8, [bx, by, bz], [0, 0, 0], [r, r * 0.82, r]),
  );
  const flowerBloom = mergeSafe(flowerBloomParts);
  flowerBloom.scale(fh, fh, fh);
  flowerBloom.computeBoundingBox();

  // 5. Soft storybook grass tuft (5 tapered curved blades blending sunlit lime tips into lawn green).
  const gh = sizes.grass.y;
  const blades: [number, number, number, number, number][] = [
    // [ox, oz, h, tilt, yaw]
    [0, 0, 0.96, 0.12, 0.2],
    [0.16, 0.08, 0.82, 0.34, 1.4],
    [-0.15, 0.11, 0.78, 0.36, 2.7],
    [0.10, -0.16, 0.84, 0.32, 4.1],
    [-0.14, -0.12, 0.74, 0.38, 5.4],
  ];
  const grassParts = blades.map(([ox, oz, bh0, tilt, yaw]) =>
    shadePart(
      new THREE.ConeGeometry(0.11, bh0, 4, 1, false),
      0xc4e580,
      0x8bc35a,
      0x538c4c,
      0,
      bh0,
      [ox, bh0 * 0.46, oz],
      [tilt * Math.cos(yaw), yaw, tilt * Math.sin(yaw)],
      [1.0, 1.0, 0.55],
    ),
  );
  const grass = mergeSafe(grassParts);
  grass.scale(gh, gh, gh);
  grass.computeBoundingBox();

  // 6. Smooth clay-storybook boulder (IMG_3901 / IMG_3902), scaled to MegaKit's exact rock bounds so visual matches hull collider.
  const rs = sizes.rock;
  const rockParts: THREE.BufferGeometry[] = [
    shadePart(new THREE.SphereGeometry(1, 7, 5), 0xd2cbc0, 0xb2aaa0, 0x77736e, 0.0, 0.95, [0, 0.44, 0], [0, 0.2, 0], [0.47, 0.45, 0.44]),
    shadePart(new THREE.SphereGeometry(1, 6, 4), 0xc7c2b6, 0xa8a197, 0x706c68, 0.0, 0.78, [0.22, 0.34, 0.14], [0, -0.4, 0], [0.30, 0.34, 0.29]),
    shadePart(new THREE.SphereGeometry(1, 6, 4), 0xb8c49e, 0xa49e94, 0x6f6b67, 0.0, 0.76, [-0.20, 0.32, -0.14], [0, 0.5, 0], [0.28, 0.32, 0.27]),
  ];
  const rock = mergeSafe(rockParts);
  rock.scale(rs.x, rs.y, rs.z);
  rock.computeBoundingBox();

  return {
    treeTrunk,
    treeCanopy,
    pine,
    bush,
    flowerLeaf,
    flowerBloom,
    grass,
    rock,
    dispose(): void {
      treeTrunk.dispose();
      treeCanopy.dispose();
      pine.dispose();
      bush.dispose();
      flowerLeaf.dispose();
      flowerBloom.dispose();
      grass.dispose();
      rock.dispose();
    },
  };
}

// ---- District-grouped storybook nature palettes (BOTANICA_HOMES.md) ------------------------------------------------------------------

const TREE_PALETTES: Record<DistrictId, readonly number[]> = {
  perumahan: [0x82b958, 0x94c75f, 0x74b051, 0xa3d069, 0x82b958, 0x8ec25c, 0xf095aa, 0xf2a0b4, 0xf5af55],
  alun:      [0x8ac25a, 0xa0d066, 0x77b452, 0x92c65e, 0x82b958, 0xf299af, 0xee8ea6, 0xf7b856],
  sekolah:   [0x82b958, 0x98cb62, 0x74b051, 0xa5d16c, 0x88bf5b, 0x7eb655, 0xf6bd58, 0xf3a2b6],
  pasar:     [0x82b958, 0x96c75e, 0x74b051, 0x8bc15a, 0x80b756, 0xf6af53, 0xf29f46, 0xf2967a],
  bank:      [0x7cb860, 0x8fc46a, 0x6ea856, 0x84bc62, 0x97ca70, 0xf2a3b7, 0xf5d6a8],
  bukit:     [0x70ad50, 0x82b958, 0x629f4c, 0x7ab454, 0x8bc15c, 0x6ba74e, 0xf2a248, 0xeb92a5],
};

const FLOWER_PALETTES: Record<DistrictId, readonly number[]> = {
  perumahan: [0xf08fa6, 0xf7b056, 0xfff4d2, 0xf29bb2],
  alun:      [0xf291a8, 0xffe05e, 0xf58574, 0xf6af53],
  sekolah:   [0xffe05e, 0x7acaf5, 0xfff5d6, 0xf599af],
  pasar:     [0xf6a94a, 0xf27e72, 0xffd954, 0xf8b96a],
  bank:      [0xf09bb0, 0x85d2f2, 0xfff7e0, 0xf5b895],
  bukit:     [0xffe066, 0xf6af53, 0xeb92a5, 0xfff3cc],
};

const BUSH_TINTS = [0xffffff, 0xf2ffd8, 0xe8f8cc, 0xf8f6d2];
const PINE_TINTS = [0xffffff, 0xf0fad8, 0xdff2e4, 0xd4ebd9];

export function districtTreeCanopyTint(district: DistrictId, h: number): number {
  const list = TREE_PALETTES[district];
  return list[Math.floor(h * 997) % list.length];
}

export function districtFlowerTint(district: DistrictId, h: number): number {
  const list = FLOWER_PALETTES[district];
  return list[Math.floor(h * 991) % list.length];
}

export function storybookBushTint(h: number): number {
  return BUSH_TINTS[Math.floor(h * 983) % BUSH_TINTS.length];
}

export function storybookPineTint(h: number): number {
  return PINE_TINTS[Math.floor(h * 977) % PINE_TINTS.length];
}

// ---- City-wide Park & Pond Stepping Stones (single merged draw call) ------------------------------------------------------------------

function hash2(a: number, b: number, k = 0): number {
  const s = Math.sin(a * 12.9898 + b * 78.233 + k * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Single-draw-call rounded honey (#E7C79D) & warm-grey (#B7AEA2) stepping stones with soft contact shadows
 * across neighborhood park paths, around city ponds, and along Alun-Alun corner garden walks (IMG_3902).
 */
export function buildCityParkSteppingStones(layout: CityLayout): THREE.Mesh | null {
  const parts: Part[] = [];
  const push = (
    g: THREE.BufferGeometry,
    c: number,
    px: number,
    py: number,
    pz: number,
    r: [number, number, number] = [0, 0, 0],
  ): void => {
    const nonIdx = g.index ? g.toNonIndexed() : g;
    if (nonIdx !== g) g.dispose();
    nonIdx.deleteAttribute('uv');
    parts.push({ g: nonIdx, c, p: [px, py, pz], r });
  };

  const blocked = (x: number, z: number): boolean =>
    isInGlenShowcaseBlock(x, z) ||
    inRiverChannel(x, z, 1.2) ||
    onRiverBridge(x, z, 1.0) ||
    inUnderpass(x, z, 1.6) ||
    inWorshipSite(x, z, 1.2) ||
    inSawahZone(x, z, 1.0) ||
    layout.roads.some((r) => x > r.x0 - 0.6 && x < r.x1 + 0.6 && z > r.z0 - 0.6 && z < r.z1 + 0.6) ||
    layout.buildings.some((b) => Math.abs(x - b.x) < b.w / 2 + 0.9 && Math.abs(z - b.z) < b.d / 2 + 0.9) ||
    layout.benches.some((b) => Math.abs(x - b.x) < 1.35 && Math.abs(z - b.z) < 1.35) ||
    layout.trees.some((t) => Math.abs(x - t.x) < 0.9 && Math.abs(z - t.z) < 0.9) ||
    layout.ponds.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 0.45);

  const placed: [number, number][] = [];
  const addStone = (x: number, z: number, idx: number, yawBias = 0): void => {
    if (blocked(x, z)) return;
    for (let i = 0; i < placed.length; i++) {
      const dx = placed[i][0] - x;
      const dz = placed[i][1] - z;
      if (dx * dx + dz * dz < 1.15 * 1.15) return;
    }
    placed.push([x, z]);
    const h = hash2(x, z, 17);
    const garden = Math.abs(x + 72.5) < 12 && Math.abs(z - 72.5) < 12;
    const sw = garden ? 0.88 + h * 0.28 : 0.72 + h * 0.2;
    const sd = 0.54 + hash2(x, z, 23) * 0.16;
    const yaw = yawBias + (hash2(x, z, 31) - 0.5) * (garden ? 0.85 : 0.36);
    const y = groundY(x, z);
    const col = idx % 2 === 0 ? 0xe7c79d : 0xb7aea2;
    push(cyl(Math.max(sw, sd) * 0.58, Math.max(sw, sd) * 0.62, 0.025, 8), 0x497c4c, x, y + 0.014, z);
    const stone = new RoundedBoxGeometry(sw, 0.11, sd, 1, 0.045);
    if (garden) {
      // Soften corners and vary the outline without lifting the walkable surface.
      const pos = stone.getAttribute('position');
      for (let v = 0; v < pos.count; v++) {
        const u = pos.getX(v), w = pos.getZ(v);
        pos.setX(v, u * (1 - 1.34 * w * w + (h - 0.5) * w));
        pos.setZ(v, w * (1 - 0.48 * u * u) + u * 0.08);
      }
    }
    push(stone, col, x, y + 0.052, z, [0, yaw, 0]);
  };

  let idx = 0;

  // 1. Every neighborhood park POI: stepping stones meandering along the 4 sand garden arms & circling its flowerbed!
  for (const poi of layout.pois) {
    if (!poi.id.startsWith('park')) continue;
    const cx = poi.x;
    const cz = poi.z;
    for (const dir of [-1, 1]) {
      for (let step = 3.2; step <= 11.2; step += 1.65) {
        const wobble = Math.sin(step * 1.15 + cx) * 0.32;
        addStone(cx + wobble, cz + dir * step, idx++, 0);
        addStone(cx + dir * step, cz + wobble, idx++, Math.PI / 2);
      }
    }
    // Gentle stone ring around the central flowerbed
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2 + 0.2;
      addStone(cx + Math.cos(ang) * 2.95, cz + Math.sin(ang) * 2.95, idx++, -ang);
    }
  }

  // 2. Cozy lakeside stepping stone arcs hugging every city pond (IMG_3901 / IMG_3902 feel!)
  for (const pond of layout.ponds) {
    const ringR = pond.r + 1.15;
    for (let a = 0; a < 7; a++) {
      const ang = (a / 7) * Math.PI * 2 + 0.35;
      addStone(pond.x + Math.cos(ang) * ringR, pond.z + Math.sin(ang) * ringR, idx++, -ang);
    }
  }

  // 3. Alun-Alun corner garden diagonal stepping stone trails connecting central plaza to the 4 leafy corners
  const alunTrails: [number, number][] = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  for (const [qx, qz] of alunTrails) {
    for (let k = 0; k < 7; k++) {
      const t = 23.5 + k * 1.65;
      const sway = Math.sin(k * 0.9) * 0.45;
      const sx = qx * (t * 0.78 + sway);
      const sz = qz * (t * 0.78 - sway);
      addStone(sx, sz, idx++, Math.atan2(qx, qz));
    }
  }

  if (!parts.length) return null;
  const geom = merge(parts);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.name = 'storybook-park-stones';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}
