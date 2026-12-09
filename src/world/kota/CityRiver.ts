/**
 * SUNGAI BOTANICA — Single-source-of-truth winding river spline, riverbed profile, water elevation,
 * 5 zonal bridges, and 2 riverside swimming docks (PURE MATH, no Three.js / Rapier).
 *
 * Flows organically across the entire Pulau Botanica:
 *   North-East Mountain Spring (Bukit Forest)
 *     -> Jembatan Bukit (North Ave z = -50)
 *     -> Jembatan Batu Timur (East Ave x = 50)
 *     -> Alun-Alun East Park + Jembatan Lengkung Alun-Alun (z = 0) + Dermaga Berenang
 *     -> Jembatan Modern Metropolitan (South Ave z = +50)
 *     -> Metropolitan Riverfront (between Bank & Rumah Sakit) + Jembatan Baja (z = +93) + Dermaga
 *     -> Widening coastal delta pouring into the South Tropical Ocean!
 */

export const RIVER_SEA_LEVEL = -0.55;

/** Control points [x, z] monotonically increasing in z from NE mountain spring to South ocean estuary. */
export const RIVER_PTS: readonly (readonly [number, number])[] = [
  [76, -185],  // Hulu pegunungan Utara-Timur
  [75, -142],  // Hutan pinus Bukit utara
  [74, -112],  // Timur rumah kebun bukit, barat Bukit Lab (102, -102)
  [65, -78],   // Hutan Bukit Barongsai (barat jalur lama x = 78)
  [64, -50],   // Jembatan 1: Jalan Utara (z = -50)
  [50, -34],   // Jembatan 2: Jalan Timur (x = 50)
  [35.5, -16], // Taman Timur Alun-Alun
  [35.5, 0],   // Jembatan 3: Jembatan Lengkung Alun-Alun
  [35.5, 20],  // Dermaga Berenang Alun-Alun
  [34.5, 36],  // Belokan selatan Alun-Alun (bersih dari ruko x <= 24)
  [16, 50],    // Jembatan 4: Jalan Selatan Metropolitan (z = +50)
  [0.5, 68],   // Kanal Metropolitan (tepat antara Bank x<=-13 & RS x>=+13)
  [-2, 93],    // Jembatan 5: Jalan Lokal Metropolitan (z = +93)
  [-5.5, 120], // Antara Menara Koin & ruko Metropolitan
  [-15, 150],  // Muara melebar menuju pantai selatan
  [-24, 185],  // Laut Tropis Selatan
];

function clamp01(t: number): number {
  return t <= 0 ? 0 : t >= 1 ? 1 : t;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

/** Centerline X of Sungai Botanica at world Z (C1-smooth Hermite interpolation). */
export function riverCenterX(z: number): number {
  const n = RIVER_PTS.length;
  if (z <= RIVER_PTS[0][1]) return RIVER_PTS[0][0];
  if (z >= RIVER_PTS[n - 1][1]) return RIVER_PTS[n - 1][0];
  for (let i = 0; i < n - 1; i++) {
    const [x0, z0] = RIVER_PTS[i];
    const [x1, z1] = RIVER_PTS[i + 1];
    if (z >= z0 && z <= z1) {
      const t = (z - z0) / (z1 - z0);
      const s = t * t * (3 - 2 * t);
      return x0 + (x1 - x0) * s;
    }
  }
  return RIVER_PTS[n - 1][0];
}

/** Derivative dX/dZ of the river centerline at world Z. */
export function riverSlopeDXDZ(z: number): number {
  const e = 1.0;
  return (riverCenterX(z + e) - riverCenterX(z - e)) / (2 * e);
}

/** Half-width (m) of the water surface at world Z (narrower in mountain foothills, wider at ocean delta). */
export function riverHalfWidth(z: number): number {
  const upper = 4.2;
  const city = 5.0;
  const estuary = 10.5;
  if (z < -45) return upper + (city - upper) * smoothstep(-140, -45, z);
  if (z > 125) return city + (estuary - city) * smoothstep(125, 178, z);
  return city;
}

/** Water surface height (m) along the river: gently slopes downhill from mountain spring to sea level. */
export function riverWaterY(z: number): number {
  // Northern foothills: +0.35 m -> Alun-Alun: -0.26 m -> South Ocean estuary: -0.55 m (SEA_LEVEL).
  const northBoost = 0.62 * (1 - smoothstep(-165, -45, z));
  const southDrop = 0.29 * smoothstep(20, 148, z);
  return -0.26 + northBoost - southDrop;
}

export interface RiverSample {
  /** Perpendicular distance (m) from the curved river centerline. */
  dist: number;
  /** Signed lateral offset (+ = east bank, - = west bank) in perpendicular metres. */
  signed: number;
  /** Water surface half-width (m) at this Z. */
  halfW: number;
  /** Water surface elevation (m) at this Z. */
  waterY: number;
  /** Unit downstream flow vector (flowX, flowZ). */
  flowX: number;
  flowZ: number;
  /** True when inside the water surface band. */
  inWater: boolean;
}

/** Query exact river metrics at world (x, z). */
export function riverSample(x: number, z: number): RiverSample {
  const cx = riverCenterX(z);
  const slope = riverSlopeDXDZ(z);
  const invCos = Math.hypot(1, slope);
  const signed = (x - cx) / invCos;
  const dist = Math.abs(signed);
  const halfW = riverHalfWidth(z);
  const waterY = riverWaterY(z);
  const flowX = slope / invCos;
  const flowZ = 1 / invCos;
  return { dist, signed, halfW, waterY, flowX, flowZ, inWater: dist < halfW };
}

/** True when (x, z) lies inside the river channel + bank margin (for skipping trees, coins, props, grass). */
export function inRiverChannel(x: number, z: number, margin = 2.4): boolean {
  if (z < -186 || z > 186) return false;
  const cx = riverCenterX(z);
  if (Math.abs(x - cx) > 22 + margin) return false;
  const slope = riverSlopeDXDZ(z);
  const dist = Math.abs(x - cx) / Math.hypot(1, slope);
  return dist < riverHalfWidth(z) + margin;
}

/**
 * Compute target terrain height after carving the U-shaped riverbed & gentle sloping banks into `baseY`.
 * Inside the water channel (`dist < halfW`), bed drops smoothly to `waterY - 1.55 m` so Glen & Superglen can swim freely!
 * Along the banks (`halfW .. halfW + 4.8`), terrain smoothly blends back up to `baseY`.
 */
export function applyRiverCarve(x: number, z: number, baseY: number): number {
  if (z < -188 || z > 188) return baseY;
  const cx = riverCenterX(z);
  if (Math.abs(x - cx) > 28) return baseY;
  const slope = riverSlopeDXDZ(z);
  const dist = Math.abs(x - cx) / Math.hypot(1, slope);
  const halfW = riverHalfWidth(z);
  const bankOuter = halfW + 5.2;
  if (dist >= bankOuter) return baseY;

  const wy = riverWaterY(z);
  const bedCenter = wy - 1.55;
  // Smooth U-shaped underwater channel with gentle wadeable edges near the bank.
  const u = clamp01(dist / halfW);
  const channelY = bedCenter + (wy - 0.18 - bedCenter) * (u * u * u);
  const bankBlend = smoothstep(halfW - 0.4, bankOuter, dist);
  const carved = channelY * (1 - bankBlend) + baseY * bankBlend;
  return Math.min(baseY, carved);
}

// ---- Zonal Bridges & Swimming Docks ------------------------------------------------------------------------------------------

export type BridgeStyle = 'bukit' | 'bandung' | 'alun' | 'metro';

export interface RiverBridge {
  id: string;
  name: string;
  style: BridgeStyle;
  /** Center of the bridge deck. */
  x: number;
  z: number;
  /** Direction of travel across the bridge: 'x' (east-west road) or 'z' (north-south road). */
  axis: 'x' | 'z';
  /** Total span along `axis` (m), anchored solidly into both banks. */
  span: number;
  /** Total deck width perpendicular to `axis` (m), matching road + sidewalks. */
  width: number;
  /** Base deck elevation at the approaches (m); center arches gently by `archRise`. */
  baseY: number;
  /** Gentle arch crown rise (m) at mid-span (kept <= 0.45 m for effortless biking & driving). */
  archRise: number;
}

export const RIVER_BRIDGES: readonly RiverBridge[] = [
  {
    id: 'bridge-bukit',
    name: 'Jembatan Bukit',
    style: 'bukit',
    x: 64,
    z: -50,
    axis: 'x',
    span: 22,
    width: 16.4,
    baseY: 0.48,
    archRise: 0.36,
  },
  {
    id: 'bridge-bandung',
    name: 'Jembatan Taman Timur',
    style: 'bandung',
    x: 50,
    z: -34,
    axis: 'z',
    span: 24,
    width: 16.4,
    baseY: 0.32,
    archRise: 0.36,
  },
  {
    id: 'bridge-alun',
    name: 'Jembatan Alun-Alun',
    style: 'alun',
    x: 35.5,
    z: 0,
    axis: 'x',
    span: 20,
    width: 7.4,
    baseY: 0.06,
    archRise: 0.42,
  },
  {
    id: 'bridge-metro',
    name: 'Jembatan Metropolitan',
    style: 'metro',
    x: 16,
    z: 50,
    axis: 'x',
    span: 24,
    width: 16.4,
    baseY: 0.42,
    archRise: 0.38,
  },
  {
    id: 'bridge-bank',
    name: 'Jembatan Bank & RS',
    style: 'metro',
    x: -2,
    z: 93,
    axis: 'x',
    span: 21,
    width: 12.4,
    baseY: 1.18,
    archRise: 0.32,
  },
];

export interface RiverDock {
  id: string;
  name: string;
  /** Center of the main wooden platform overhanging the bank. */
  x: number;
  z: number;
  /** Which bank it attaches to: -1 = west bank (faces +x into river), +1 = east bank (faces -x). */
  side: -1 | 1;
  width: number;
  length: number;
  deckY: number;
}

export const RIVER_DOCKS: readonly RiverDock[] = [
  {
    id: 'dock-alun',
    name: 'Dermaga Alun-Alun',
    x: 29.8,
    z: 11,
    side: -1,
    width: 5.4,
    length: 5.2,
    deckY: 0.14,
  },
  {
    id: 'dock-metro',
    name: 'Dermaga Metropolitan',
    x: 6.4,
    z: 75,
    side: 1,
    width: 5.4,
    length: 5.2,
    deckY: 0.32,
  },
];

/**
 * Elevation (m) of any bridge deck at (x, z), or `null` when (x, z) is not on a bridge.
 * Used by traffic (`CityLife.ts`), pedestrians, and draped roads so everything glides over the river cleanly.
 */
export function bridgeDeckY(x: number, z: number, pad = 0): number | null {
  for (let i = 0; i < RIVER_BRIDGES.length; i++) {
    const b = RIVER_BRIDGES[i];
    const along = b.axis === 'x' ? x - b.x : z - b.z;
    const across = b.axis === 'x' ? z - b.z : x - b.x;
    const halfSpan = b.span / 2 + pad;
    const halfW = b.width / 2 + pad;
    if (Math.abs(along) <= halfSpan && Math.abs(across) <= halfW) {
      const u = Math.min(1, Math.abs(along) / (b.span / 2));
      const arch = Math.cos(u * Math.PI * 0.5);
      return b.baseY + b.archRise * arch * arch;
    }
  }
  return null;
}

/** True when (x, z) is over any bridge deck footprint. */
export function onRiverBridge(x: number, z: number, pad = 0): boolean {
  return bridgeDeckY(x, z, pad) !== null;
}
