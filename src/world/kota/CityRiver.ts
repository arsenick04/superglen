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
  [73, -185],  // Hulu pegunungan Utara-Timur
  [73, -142],  // Hutan pinus Bukit utara
  [72, -118],  // Timur rumah kebun bukit (62.5)
  [69.5, -102],// Lembah barat Bukit Lab (102, -102, r=25 -> x>=77; margin > 7.5 m!)
  [70, -76],   // Lembah barat jalur Barongsai (x=98 -> 28 m jauhnya!)
  [73, -50],   // Flyover 1: Jalan Utara (z = -50)
  [67, -36],   // Lengkung timur menjauhi persimpangan (50, -50)
  [50, -24],   // Flyover 2: Jalan Timur (x = 50)
  [34.2, -12], // Taman Timur Alun-Alun (bersih dari Wihara x<=24 & trotoar x=42)
  [34.2, 0],   // Jembatan 3: Jembatan Lengkung Alun-Alun
  [34.2, 20],  // Dermaga Berenang Alun-Alun
  [31.5, 39],  // Lurus di timur alun-ruko-12 (x<=24.5) & jauh dari trotoar x=42
  [19.5, 50],  // Flyover 4: melintas tepat di bawah pusat Flyover Metropolitan (x=6.5..36.5, bebas total dari sumbu x=0!)
  [4.5, 60],   // Bersih dari sudut barat-laut RS (x>=13) & sudut timur-laut Bank (x<=-13)
  [0, 68],     // Kanal Metropolitan (tepat tengah antara Bank x<=-13 & RS x>=+13!)
  [0, 74],     // Dermaga Metropolitan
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

/** Half-width (m) of the water surface at world Z (crisp mountain stream in north hills, firm urban river in city, estuary only past coast). */
export function riverHalfWidth(z: number): number {
  const upper = 3.5;
  const city = 4.2;
  const estuary = 8.5;
  if (z < -50) return upper + (city - upper) * smoothstep(-130, -50, z);
  if (z > 130) return city + (estuary - city) * smoothstep(130, 178, z);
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
export function inRiverChannel(x: number, z: number, margin = 2.0): boolean {
  if (z < -186 || z > 186) return false;
  const cx = riverCenterX(z);
  if (Math.abs(x - cx) > 20 + margin) return false;
  const slope = riverSlopeDXDZ(z);
  const dist = Math.abs(x - cx) / Math.hypot(1, slope);
  return dist < riverHalfWidth(z) + margin;
}

/**
 * Compute target terrain height after carving the U-shaped riverbed & firm sculpted banks into `baseY`.
 * Inside the water channel (`dist < halfW`), bed drops smoothly to `waterY - 1.55 m` so Glen & Superglen can swim freely!
 * Along the firm banks (`halfW .. halfW + 2.2`), terrain rises cleanly back up to `baseY` — NEVER spilling into surrounding hills or buildings!
 */
export function applyRiverCarve(x: number, z: number, baseY: number): number {
  if (z < -188 || z > 188) return baseY;
  const cx = riverCenterX(z);
  if (Math.abs(x - cx) > 24) return baseY;
  const slope = riverSlopeDXDZ(z);
  const dist = Math.abs(x - cx) / Math.hypot(1, slope);
  const halfW = riverHalfWidth(z);
  const bankOuter = halfW + 2.2;
  if (dist >= bankOuter) return baseY;

  const wy = riverWaterY(z);
  const bedCenter = wy - 1.55;
  // Smooth U-shaped underwater channel with firm sculpted banks.
  const u = clamp01(dist / halfW);
  const channelY = bedCenter + (wy - 0.16 - bedCenter) * (u * u * u);
  const bankBlend = smoothstep(halfW - 0.35, bankOuter, dist);
  const carved = channelY * (1 - bankBlend) + baseY * bankBlend;
  return Math.min(baseY, carved);
}

// ---- Zonal Bridges & Swimming Docks ------------------------------------------------------------------------------------------

export type BridgeStyle = 'bukit' | 'bandung' | 'alun' | 'metro';

export interface RiverBridge {
  id: string;
  name: string;
  style: BridgeStyle;
  /** True for elevated highway viaduct flyovers with tall concrete piers & long approach ramps. */
  flyover?: boolean;
  /** Center of the bridge deck. */
  x: number;
  z: number;
  /** Direction of travel across the bridge: 'x' (east-west road) or 'z' (north-south road). */
  axis: 'x' | 'z';
  /** Total span along `axis` (m), extending well beyond both riverbanks for seamless dry approaches. */
  span: number;
  /** Total deck width perpendicular to `axis` (m), matching road + sidewalks. */
  width: number;
  /** Target deck elevation (m) at mid-span crown (tall enough for boats & swimmers to pass freely underneath!). */
  crownY: number;
}

export const RIVER_BRIDGES: readonly RiverBridge[] = [
  {
    id: 'bridge-bukit',
    name: 'Flyover Bukit',
    style: 'bukit',
    flyover: true,
    x: 73,
    z: -50,
    axis: 'x',
    span: 27,
    width: 16.0,
    crownY: 3.7,
  },
  {
    id: 'bridge-bandung',
    name: 'Flyover Taman Timur',
    style: 'bandung',
    flyover: true,
    x: 50,
    z: -24,
    axis: 'z',
    span: 32,
    width: 16.0,
    crownY: 3.5,
  },
  {
    id: 'bridge-alun',
    name: 'Jembatan Alun-Alun',
    style: 'alun',
    x: 34.2,
    z: 0,
    axis: 'x',
    span: 15.2,
    width: 7.4,
    crownY: 2.2,
  },
  {
    id: 'bridge-metro',
    name: 'Flyover Metropolitan',
    style: 'metro',
    flyover: true,
    x: 21.5,
    z: 50,
    axis: 'x',
    span: 30,
    width: 16.0,
    crownY: 3.85,
  },
  {
    id: 'bridge-bank',
    name: 'Jembatan Bank & RS',
    style: 'metro',
    x: -2,
    z: 93,
    axis: 'x',
    span: 24,
    width: 12.0,
    crownY: 2.75,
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
    x: 29.1,
    z: 11,
    side: -1,
    width: 5.4,
    length: 5.2,
    deckY: 0.14,
  },
  {
    id: 'dock-metro',
    name: 'Dermaga Metropolitan',
    x: 5.2,
    z: 75,
    side: 1,
    width: 5.4,
    length: 5.2,
    deckY: 0.32,
  },
];

/**
 * Smooth S-curve profile `0..1` along a bridge or flyover (`1` across central span, smoothly tapering with zero slope to `0` at `|u| = 1`).
 * Guarantees zero cracks, zero steps, and zero water gaps where highway approaches meet normal ground!
 */
export function bridgeProfile(b: RiverBridge, along: number): number {
  const halfSpan = b.span * 0.5;
  const u = Math.min(1, Math.abs(along) / halfSpan);
  if (u >= 1) return 0;
  // Flyovers keep a wider level crown across the central 28% before smoothly sloping down on both ramps.
  const flat = b.flyover ? 0.24 : 0.12;
  if (u <= flat) return 1;
  const t = (u - flat) / (1 - flat);
  return 0.5 + 0.5 * Math.cos(t * Math.PI);
}

/**
 * Elevation (m) of any bridge/flyover deck at `(x, z)` blended seamlessly from `baseY` (un-carved terrain height),
 * or `null` when `(x, z)` is not on a bridge footprint.
 */
export function bridgeDeckY(x: number, z: number, pad = 0, baseY = 0): number | null {
  for (let i = 0; i < RIVER_BRIDGES.length; i++) {
    const b = RIVER_BRIDGES[i];
    const along = b.axis === 'x' ? x - b.x : z - b.z;
    const across = b.axis === 'x' ? z - b.z : x - b.x;
    const halfSpan = b.span * 0.5 + pad;
    const halfW = b.width * 0.5 + pad;
    if (Math.abs(along) <= halfSpan && Math.abs(across) <= halfW) {
      const k = bridgeProfile(b, along);
      return baseY + Math.max(0, b.crownY - baseY) * k;
    }
  }
  return null;
}

/** True when (x, z) is over any bridge/flyover deck footprint. */
export function onRiverBridge(x: number, z: number, pad = 0): boolean {
  return bridgeDeckY(x, z, pad, 0) !== null;
}

// ---- 2 Road Underpasses (sunken tunnel approaches + lush pedestrian garden bridges overhead!) --------------------------------

export interface CityUnderpass {
  id: string;
  name: string;
  x: number;
  z: number;
  /** Direction of the sunken road: 'x' or 'z'. */
  axis: 'x' | 'z';
  /** Total sunken trench length including both entry/exit ramps (m). */
  span: number;
  /** Length of the covered tunnel ceiling & overhead pedestrian park bridge (m). */
  roofSpan: number;
  /** Width of the sunken highway corridor (m). */
  width: number;
  /** Tunnel road depth below surrounding ground (m) — 2.4 m gives ~3.0 m vertical headroom! */
  depth: number;
}

export const CITY_UNDERPASSES: readonly CityUnderpass[] = [
  {
    id: 'underpass-perumahan',
    name: 'Underpass Taman Perumahan–Alun-Alun',
    x: -50,
    z: 25,
    axis: 'z',
    span: 30,
    roofSpan: 12,
    width: 15.2,
    depth: 2.35,
  },
  {
    id: 'underpass-metro',
    name: 'Underpass Alun-Alun–Metropolitan',
    x: -24,
    z: 50,
    axis: 'x',
    span: 30,
    roofSpan: 12,
    width: 14.4,
    depth: 2.35,
  },
];

/** Carve the smooth sunken tunnel approaches of both underpasses directly into the Rapier Heightfield & terrain mesh. */
export function applyUnderpassCarve(x: number, z: number, y: number): number {
  for (let i = 0; i < CITY_UNDERPASSES.length; i++) {
    const u = CITY_UNDERPASSES[i];
    const along = u.axis === 'x' ? x - u.x : z - u.z;
    const across = u.axis === 'x' ? z - u.z : x - u.x;
    const halfSpan = u.span * 0.5;
    const halfW = u.width * 0.5;
    if (Math.abs(along) >= halfSpan || Math.abs(across) >= halfW + 1.8) continue;

    // Smooth longitudinal trough (flat through tunnel roof, smooth cosine entry/exit ramps).
    const flatHalf = u.roofSpan * 0.5 + 1.5;
    let kLong = 1;
    if (Math.abs(along) > flatHalf) {
      const t = (Math.abs(along) - flatHalf) / Math.max(0.1, halfSpan - flatHalf);
      kLong = 0.5 + 0.5 * Math.cos(clamp01(t) * Math.PI);
    }
    // Crisp concrete retaining wall cut along the road edges (blends rapidly outside the road corridor).
    const wallBlend = 1 - smoothstep(halfW - 0.3, halfW + 1.6, Math.abs(across));
    const dip = u.depth * kLong * wallBlend;
    y -= dip;
  }
  return y;
}

export function inUnderpass(x: number, z: number, pad = 0): boolean {
  for (let i = 0; i < CITY_UNDERPASSES.length; i++) {
    const u = CITY_UNDERPASSES[i];
    const along = u.axis === 'x' ? x - u.x : z - u.z;
    const across = u.axis === 'x' ? z - u.z : x - u.x;
    if (Math.abs(along) <= u.span * 0.5 + pad && Math.abs(across) <= u.width * 0.5 + pad) return true;
  }
  return false;
}
