/**
 * PULAU KOTA BOTANICA — Single-source-of-truth terrain heightfield & organic island coastline (PURE MATH, no Three.js / Rapier).
 *
 * Read by:
 *   - `CityData.ts` & `CityPlaces.ts` (building bases, props, trees, coins, bikes, residents, `npm run check:reach`)
 *   - `ChunkStreamer.ts` (Rapier Heightfield collider for the entire island)
 *   - `IslandScenery.ts` (subdivided island terrain mesh, draped roads/plazas, ocean, beaches, layered mountains)
 *   - `CityLife.ts` / `CityPeople.ts` / `KotaLevel.ts` (grounding vehicles, pedestrians, portals, bosses)
 *
 * Design goals:
 *   1. Authentic rolling Bandung-style hills & undulating streets (0..~2.0 m inside town; max slope ~6 deg so walking,
 *      biking, skateboarding, and traffic all flow smoothly).
 *   2. Flat welcoming basins at Alun-Alun (center + upcoming 4 Houses of Worship), Bukit Lab footprint (hilltop stays
 *      at exact y = 6.0 m for Chapter 1/2), and boss arenas (Snake Field, Rakus Arena, Zoo Gate).
 *   3. Organic curved island coastline surrounded by sandy beaches & tropical ocean on West/South/East, and rising
 *      into sculpted coastal mountain ridges along North/Northeast behind Bukit Barongsai.
 */

import { applyRiverCarve, applyUnderpassCarve, bridgeDeckY } from './CityRiver';

export const TERRAIN_SIZE = 380;
export const TERRAIN_HALF = TERRAIN_SIZE / 2;
/** 152 cells across 380 m -> 2.5 m vertex spacing (crisp hills, lightweight Rapier heightfield & single-draw-call mesh). */
export const TERRAIN_CELLS = 152;
/** Ocean water level around Pulau Botanica. */
export const SEA_LEVEL = -0.55;

function clamp01(t: number): number {
  return t <= 0 ? 0 : t >= 1 ? 1 : t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Flat-basin mask: 0 inside r0, smoothly ramps to 1 at r1. */
function basinMask(x: number, z: number, cx: number, cz: number, r0: number, r1: number): number {
  const d = Math.hypot(x - cx, z - cz);
  return smoothstep(r0, r1, d);
}

/**
 * Organic island coastline radius (m) at polar angle `ang = atan2(z, x)`.
 * Stays safely outside the playable city (`playHalf = 138`, corner ~195 on a square, so we use superellipse + organic wave).
 */
export function islandCoastDist(x: number, z: number): number {
  const ang = Math.atan2(z, x);
  // Organic coves & headlands around the island perimeter.
  const wave =
    Math.sin(ang * 3 + 0.6) * 7.5 +
    Math.cos(ang * 5 - 1.1) * 4.2 +
    Math.sin(ang * 7 + 2.3) * 2.4;
  // Rounded-squircle distance (p = 3.2): encloses the ±138 m playable island smoothly without looking like a rigid box!
  const ax = Math.abs(x);
  const az = Math.abs(z);
  const p = 3.2;
  const r = Math.pow(Math.pow(ax, p) + Math.pow(az, p), 1 / p);
  const baseRadius = 154 + wave;
  return r - baseRadius;
}

/**
 * North/Northeast mountain-rim weight (0..1):
 * High behind Sekolah & Bukit Barongsai (North & Northeast), 0 along West/South/Southeast ocean beaches.
 */
export function mountainRimWeight(x: number, z: number): number {
  // Centered around Northeast (angle ~ -0.75 rad = north-east) spanning North (-PI/2) to East-Northeast (-0.25).
  const north = smoothstep(-55, -135, z);
  const east = smoothstep(-60, 70, x);
  return clamp01(north * (0.45 + 0.55 * east));
}

/** Base rolling terrain height BEFORE carving Sungai Botanica (used for bridge approaches & reference elevation). */
export function rawTerrainHeight(x: number, z: number): number {
  // Broad, graceful rolling Bandung-style hills (wavelengths 105..195 m -> buttery smooth ~2-3 deg road grades, never bumpy!).
  const w1 = 0.5 + 0.5 * Math.sin(x * 0.025 + z * 0.017 + 0.4);
  const w2 = 0.5 + 0.5 * Math.cos(x * 0.018 - z * 0.029 - 0.7);
  const waves = w1 * 0.58 + w2 * 0.42;

  // Regional elevation character across Pulau Botanica:
  //   - West & NW (Bandung Homey Hills): noticeably hillier cozy residential neighborhood (up to ~1.85 m!)
  //   - South (Metropolitan): elevated civic terrace (~0.75..1.15 m)
  //   - East (Desa & Sawah): soft verdant valley swells (~0.4..1.05 m)
  //   - North (Sekolah): calm gentle hillside (~0.45..1.05 m)
  const westBandung = smoothstep(-28, -108, x);
  const southMetro = smoothstep(38, 102, z) * (1 - smoothstep(48, 102, Math.abs(x)));
  const eastDesa = smoothstep(40, 114, x) * smoothstep(-60, 20, z);
  const northSchool = smoothstep(-36, -106, z) * smoothstep(78, -12, x);

  let h =
    0.18 * waves +
    westBandung * (0.68 + 0.98 * waves) +
    southMetro * (0.4 + 0.45 * waves) +
    eastDesa * (0.28 + 0.56 * waves) +
    northSchool * (0.26 + 0.52 * waves);

  // Keep playable heights cleanly bounded for smooth road grades & effortless street coins.
  h = Math.min(1.88, h);

  // Wide, silky-smooth flat basins (30-38 m transitions!) so roads never dip abruptly entering Alun-Alun or arenas:
  const mAlun = basinMask(x, z, 0, 0, 34, 68);
  const mBukit = basinMask(x, z, 102, -102, 27, 56);
  const mSnake = basinMask(x, z, -72.5, -72.5, 18, 46);
  const mRakus = basinMask(x, z, 111, 49, 20, 48);
  const mZoo = basinMask(x, z, 0, -104, 12, 34);
  const basin = mAlun * mBukit * mSnake * mRakus * mZoo;
  h *= basin;

  // Island perimeter transition: beaches & ocean around West/South/East, mountain foothills on North/NE.
  const cd = islandCoastDist(x, z);
  if (cd > -14) {
    const mRim = mountainRimWeight(x, z);
    const coastT = smoothstep(-14, 14, cd); // 0 inland -> 1 shoreline/sea
    const seaT = smoothstep(0, 24, cd);
    // Gentle drop from town elevation -> sandy beach -> clear turquoise coastal diving lagoon (~3.5 m deep near swim buoys).
    const beachAndSea = h * (1 - coastT) + 0.14 * coastT * (1 - seaT) - 4.05 * seaT;
    // Mountain foothills along North/NE edge (rises smoothly into the coastal mountain ridge).
    const ridgeNoise =
      0.5 +
      0.32 * Math.sin(x * 0.065 + z * 0.04) +
      0.18 * Math.cos(x * 0.13 - z * 0.09);
    const foothill = h + smoothstep(-10, 26, cd) * (5.5 + 8.5 * ridgeNoise);
    h = beachAndSea * (1 - mRim) + foothill * mRim;
  }

  return h;
}

/**
 * Continuous rolling terrain height (m) at world `(x, z)` including the carved winding Sungai Botanica riverbed & road underpasses.
 */
export function terrainHeight(x: number, z: number): number {
  const raw = rawTerrainHeight(x, z);
  return applyUnderpassCarve(x, z, applyRiverCarve(x, z, raw));
}

/** Playable ground height (always >= 0 on dry land; dips below 0 inside the carved river channel or underpasses). */
export function groundY(x: number, z: number): number {
  const h = terrainHeight(x, z);
  return h > 0 ? h : 0;
}

/**
 * Road & walkway surface elevation: seamlessly rides across any elevated flyover / bridge deck (blending smoothly
 * from un-carved terrain so approaches never dip into water!), otherwise follows `terrainHeight` (including underpasses!).
 */
export function roadGroundY(x: number, z: number): number {
  const raw = rawTerrainHeight(x, z);
  const by = bridgeDeckY(x, z, 0, raw);
  if (by !== null) return by;
  return applyUnderpassCarve(x, z, applyRiverCarve(x, z, raw));
}

/**
 * Slope-safe standing surface Y for characters, NPCs, Aara & street props on Pulau Botanica:
 * samples `roadGroundY` across a 0.34 m stance footprint (+1.2 cm road/sidewalk margin) so feet never clip
 * into sloped asphalt, draped paving, bridge decks, or road underpasses.
 */
export function charGroundY(x: number, z: number): number {
  const r = 0.34;
  return (
    Math.max(
      roadGroundY(x, z),
      roadGroundY(x + r, z),
      roadGroundY(x - r, z),
      roadGroundY(x, z + r),
      roadGroundY(x, z - r),
    ) + 0.012
  );
}

/** Surface normal of `terrainHeight` at `(x, z)` via central differences. */
export function terrainNormal(x: number, z: number): [number, number, number] {
  const e = 0.75;
  const hx = (terrainHeight(x + e, z) - terrainHeight(x - e, z)) / (2 * e);
  const hz = (terrainHeight(x, z + e) - terrainHeight(x, z - e)) / (2 * e);
  const inv = 1 / Math.hypot(-hx, 1, -hz);
  return [-hx * inv, inv, -hz * inv];
}

/**
 * Rapier 3D Heightfield data for the entire island.
 * Verified column-major convention in `@dimforge/rapier3d-compat`:
 *   col c ∈ [0..ncols] -> X from -TERRAIN_HALF to +TERRAIN_HALF
 *   row r ∈ [0..nrows] -> Z from -TERRAIN_HALF to +TERRAIN_HALF
 *   heights[c * (nrows + 1) + r] = terrainHeight(x, z)
 */
export function buildHeightfieldData(): {
  nrows: number;
  ncols: number;
  heights: Float32Array;
  scale: { x: number; y: number; z: number };
} {
  const n = TERRAIN_CELLS;
  const stride = n + 1;
  const heights = new Float32Array(stride * stride);
  const step = TERRAIN_SIZE / n;
  for (let c = 0; c <= n; c++) {
    const x = -TERRAIN_HALF + c * step;
    const base = c * stride;
    for (let r = 0; r <= n; r++) {
      const z = -TERRAIN_HALF + r * step;
      heights[base + r] = terrainHeight(x, z);
    }
  }
  return {
    nrows: n,
    ncols: n,
    heights,
    scale: { x: TERRAIN_SIZE, y: 1, z: TERRAIN_SIZE },
  };
}
