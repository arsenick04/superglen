import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Sleek, rounded, beveled modern traffic vehicles (Astro Bot / Mario Odyssey / Wuling Air EV tactile style)
 * replacing the sharp low-poly boxy cars & buses in Kota Botanica.
 *
 * Contract with `CityModels.paintMaterial(true)` and `CityLife`:
 *  - Front faces +Z, centered in X/Z, wheel bottoms rest cleanly on y = 0.
 *  - Attributes: `position`, `normal`, `color` (linear RGB), `aMask` (1 = body paint tinted per instance, 0 = fixed),
 *    `aWheel` (vec4: wheel hub xyz + radius, +10 on front axle for `CityLife` axle/roll math; 0 = non-wheel).
 *  - Glass sentinel color: linear RGB `(0.20, 0.55, 0.81)` with `aMask = 0` triggers reflective tinted glazing.
 */

export type ModernVehicleId =
  | 'car_n1'
  | 'car_n2'
  | 'car_suv_q'
  | 'car_sports'
  | 'car_taxi_q'
  | 'bus_city'
  | 'bus_school';

interface PartBuilder {
  parts: THREE.BufferGeometry[];
}

const tmpColor = new THREE.Color();

// Linear sentinel values matching `paintMaterial(true)` in CityModels.ts
const PAINT_BODY = 0.30; // linear luminance 0.30 -> exact 1.0x instanceColor
const PAINT_SHADE = 0.24; // subtle darker accent panel tinted by instanceColor
const GLASS_HEX = 0x7cc4e8; // triggers reflective tinted glass shader (r<0.35, g>0.45, b>0.74 in linear)
const TIRE_HEX = 0x252832;
const RIM_HEX = 0xd6dce6;
const HUB_HEX = 0x8a95a6;
const TRIM_HEX = 0x303644;
const CHROME_HEX = 0xdce4ee;
const HEADLIGHT_HEX = 0xfff6c4;
const TAILLIGHT_HEX = 0xff4646;
const AMBER_HEX = 0xffb32c;
const TAXI_YELLOW_HEX = 0xffd13b;
const SCHOOL_YELLOW_HEX = 0xffc629;
const BUS_STRIPE_HEX = 0x35537a;
const BUS_AC_HEX = 0xf2f5fa;

function toPart(
  raw: THREE.BufferGeometry,
  colorSpec: number | 'paint' | 'paintShade',
  wheel?: [number, number, number, number],
): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw;
  if (g !== raw) raw.dispose();
  if (g.hasAttribute('uv')) g.deleteAttribute('uv');
  if (!g.hasAttribute('normal')) g.computeVertexNormals();

  const count = g.getAttribute('position').count;
  const col = new Float32Array(count * 3);
  const mask = new Float32Array(count);
  const wh = new Float32Array(count * 4);

  let r: number;
  let gr: number;
  let b: number;
  let m: number;
  if (colorSpec === 'paint') {
    r = gr = b = PAINT_BODY;
    m = 1;
  } else if (colorSpec === 'paintShade') {
    r = gr = b = PAINT_SHADE;
    m = 1;
  } else {
    tmpColor.setHex(colorSpec);
    r = tmpColor.r;
    gr = tmpColor.g;
    b = tmpColor.b;
    m = 0;
  }

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    col[i3] = r;
    col[i3 + 1] = gr;
    col[i3 + 2] = b;
    mask[i] = m;
    if (wheel) {
      const i4 = i * 4;
      wh[i4] = wheel[0];
      wh[i4 + 1] = wheel[1];
      wh[i4 + 2] = wheel[2];
      wh[i4 + 3] = wheel[3];
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aMask', new THREE.BufferAttribute(mask, 1));
  g.setAttribute('aWheel', new THREE.BufferAttribute(wh, 4));
  return g;
}

/** Extrude a 2D side silhouette (x = rear..front, y = height) centered along X width with smooth rounded bevels. */
function extrudeProfile(
  pts: (readonly [number, number] | readonly ['q', number, number, number, number])[],
  width: number,
  bevelThickness: number,
  bevelSize: number,
  bevelSegments = 3,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const first = pts[0] as readonly [number, number];
  shape.moveTo(first[0], first[1]);
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    if (p[0] === 'q') shape.quadraticCurveTo(p[1], p[2], p[3], p[4]);
    else shape.lineTo(p[0], p[1]);
  }
  shape.closePath();
  const innerW = Math.max(0.06, width - bevelThickness * 2);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: innerW,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments: 8,
  });
  g.translate(0, 0, -innerW / 2);
  g.rotateY(-Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

/** Add a rounded beveled box oriented in world coordinates (width X, height Y, length Z). */
function roundedBox(
  w: number,
  h: number,
  l: number,
  r: number,
  x: number,
  y: number,
  z: number,
): THREE.BufferGeometry {
  const rad = Math.min(r, w * 0.42, h * 0.42, l * 0.42);
  const hw = l / 2 - rad;
  const hh = h / 2 - rad;
  const g = extrudeProfile(
    [
      [-hw, -hh],
      [hw, -hh],
      ['q', hw + rad, -hh, hw + rad, -hh + rad],
      [hw + rad, hh - rad],
      ['q', hw + rad, hh, hw, hh],
      [-hw, hh],
      ['q', -hw - rad, hh, -hw - rad, hh - rad],
      [-hw - rad, -hh + rad],
      ['q', -hw - rad, -hh, -hw, -hh],
    ],
    w,
    rad,
    rad * 0.65,
    2,
  );
  g.translate(x, y, z);
  return g;
}

/** Add 4 sculpted 3D wheels (tire + alloy rim + center cap + recessed wheel well) tagged with `aWheel`. */
function addWheels(
  b: PartBuilder,
  halfTrack: number,
  frontZ: number,
  rearZ: number,
  radius: number,
  tireW: number,
): void {
  const hubs: [number, number, boolean][] = [
    [-halfTrack, frontZ, true],
    [halfTrack, frontZ, true],
    [-halfTrack, rearZ, false],
    [halfTrack, rearZ, false],
  ];
  for (const [wx, wz, isFront] of hubs) {
    const flagR = isFront ? radius + 10 : radius;
    const wTag: [number, number, number, number] = [wx, radius, wz, flagR];
    const sideSign = wx < 0 ? -1 : 1;

    // Rounded rubber tire
    const tire = new THREE.CylinderGeometry(radius, radius, tireW, 14);
    tire.rotateZ(Math.PI / 2);
    tire.translate(wx, radius, wz);
    b.parts.push(toPart(tire, TIRE_HEX, wTag));

    // Slightly proud rounded alloy rim face
    const rim = new THREE.CylinderGeometry(radius * 0.60, radius * 0.60, tireW + 0.025, 12);
    rim.rotateZ(Math.PI / 2);
    rim.translate(wx + sideSign * 0.006, radius, wz);
    b.parts.push(toPart(rim, RIM_HEX, wTag));

    // Center hub cap
    const hub = new THREE.CylinderGeometry(radius * 0.24, radius * 0.24, tireW + 0.045, 10);
    hub.rotateZ(Math.PI / 2);
    hub.translate(wx + sideSign * 0.01, radius, wz);
    b.parts.push(toPart(hub, HUB_HEX, wTag));

    // Dark recessed wheel arch shadow behind each wheel
    const arch = new THREE.CylinderGeometry(radius * 1.15, radius * 1.15, tireW * 0.85, 10, 1, false, 0, Math.PI);
    arch.rotateZ(Math.PI / 2);
    arch.rotateX(-Math.PI / 2);
    arch.translate(wx - sideSign * 0.06, radius + 0.02, wz);
    b.parts.push(toPart(arch, TRIM_HEX));
  }
}

/** Add cute rounded LED headlights, ruby taillights, front grille & side mirrors. */
function addCarDetails(
  b: PartBuilder,
  w: number,
  frontZ: number,
  rearZ: number,
  lampY: number,
  tailY: number,
  mirrorY: number,
  mirrorZ: number,
  bodyPaint: number | 'paint' | 'paintShade',
): void {
  const lx = w * 0.34;
  for (const s of [-1, 1]) {
    // Rounded capsule headlights
    const hl = new THREE.SphereGeometry(0.115, 8, 6);
    hl.scale(1.25, 0.85, 0.55);
    hl.translate(s * lx, lampY, frontZ);
    b.parts.push(toPart(hl, HEADLIGHT_HEX));

    // Rounded ruby taillights
    const tl = new THREE.SphereGeometry(0.105, 8, 6);
    tl.scale(1.35, 0.72, 0.45);
    tl.translate(s * (lx + 0.02), tailY, rearZ);
    b.parts.push(toPart(tl, TAILLIGHT_HEX));

    // Cute rounded side mirror
    const mir = new THREE.SphereGeometry(0.085, 8, 6);
    mir.scale(1.25, 0.78, 0.95);
    mir.translate(s * (w * 0.52), mirrorY, mirrorZ);
    b.parts.push(toPart(mir, bodyPaint));
  }
  // Clean sculpted front intake grille & chrome trim bar
  b.parts.push(toPart(roundedBox(w * 0.48, 0.14, 0.10, 0.04, 0, lampY - 0.12, frontZ - 0.02), TRIM_HEX));
  b.parts.push(toPart(roundedBox(w * 0.34, 0.045, 0.08, 0.015, 0, lampY - 0.01, frontZ + 0.01), CHROME_HEX));
  // Lower front & rear sculpted bumper skirts
  b.parts.push(toPart(roundedBox(w * 0.94, 0.14, 0.24, 0.05, 0, 0.27, frontZ - 0.12), TRIM_HEX));
  b.parts.push(toPart(roundedBox(w * 0.94, 0.14, 0.24, 0.05, 0, 0.27, rearZ + 0.12), TRIM_HEX));
}

function finalize(b: PartBuilder): THREE.BufferGeometry {
  const merged = mergeGeometries(b.parts, false);
  for (const p of b.parts) p.dispose();
  if (!merged) throw new Error('ModernVehicles: mergeGeometries failed');
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/** 1. `car_n1` — Sleek curved modern compact hatchback (L 3.9 m). */
function buildHatchback(): THREE.BufferGeometry {
  const b: PartBuilder = { parts: [] };
  const w = 1.72;
  // Smooth beveled lower body
  b.parts.push(toPart(extrudeProfile([
    [-1.82, 0.28], [1.80, 0.28],
    ['q', 1.94, 0.30, 1.94, 0.48],
    [1.90, 0.72],
    ['q', 1.84, 0.88, 1.56, 0.92],
    [1.04, 0.95], [-1.36, 0.98],
    ['q', -1.84, 0.98, -1.92, 0.78],
    [-1.94, 0.44],
    ['q', -1.94, 0.28, -1.82, 0.28],
  ], w, 0.13, 0.08, 3), 'paint'));

  // Rounded sculpted upper cabin
  b.parts.push(toPart(extrudeProfile([
    [-1.50, 0.92], [0.92, 0.92],
    ['q', 0.62, 1.38, 0.34, 1.44],
    [-0.94, 1.45],
    ['q', -1.36, 1.42, -1.50, 0.92],
  ], w - 0.26, 0.11, 0.06, 3), 'paint'));

  // Flush wrap-around glossy dark windshield + side windows (clearly proud of cabin bevel!)
  b.parts.push(toPart(extrudeProfile([
    [-1.48, 0.98], [0.94, 0.97],
    ['q', 0.64, 1.37, 0.35, 1.40],
    [-0.94, 1.41],
    ['q', -1.34, 1.38, -1.48, 0.98],
  ], w - 0.22, 0.06, 0.03, 2), GLASS_HEX));

  // Crisp dark B-pillar separating front & rear side windows
  b.parts.push(toPart(roundedBox(w - 0.20, 0.42, 0.11, 0.02, 0, 1.19, -0.22), TRIM_HEX));

  addCarDetails(b, w, 1.92, -1.92, 0.64, 0.74, 0.98, 0.68, 'paint');
  addWheels(b, w * 0.455, 1.18, -1.16, 0.34, 0.23);
  return finalize(b);
}

/** 2. `car_n2` — Cute rounded modern city car / micro-EV (L 3.5 m, Mini/Air EV charm!). */
function buildCityCompact(): THREE.BufferGeometry {
  const b: PartBuilder = { parts: [] };
  const w = 1.66;
  b.parts.push(toPart(extrudeProfile([
    [-1.62, 0.27], [1.60, 0.27],
    ['q', 1.74, 0.29, 1.74, 0.48],
    [1.70, 0.74],
    ['q', 1.62, 0.90, 1.36, 0.92],
    [0.90, 0.94], [-1.32, 0.96],
    ['q', -1.72, 0.96, -1.74, 0.76],
    [-1.74, 0.44],
    ['q', -1.74, 0.27, -1.62, 0.27],
  ], w, 0.14, 0.08, 3), 'paint'));

  // Two-tone cute rounded greenhouse roof cap
  b.parts.push(toPart(extrudeProfile([
    [-1.38, 0.91], [0.80, 0.91],
    ['q', 0.58, 1.39, 0.30, 1.44],
    [-0.98, 1.44],
    ['q', -1.32, 1.41, -1.38, 0.91],
  ], w - 0.24, 0.10, 0.055, 3), 0xf6f8fc));

  // Glossy panoramic dark wrap-around glass (proud front windshield + wide side glass!)
  b.parts.push(toPart(extrudeProfile([
    [-1.36, 0.97], [0.82, 0.96],
    ['q', 0.60, 1.35, 0.31, 1.38],
    [-0.98, 1.38],
    ['q', -1.28, 1.35, -1.36, 0.97],
  ], w - 0.20, 0.055, 0.03, 2), GLASS_HEX));

  // Dark B-pillar
  b.parts.push(toPart(roundedBox(w - 0.18, 0.40, 0.10, 0.02, 0, 1.18, -0.24), TRIM_HEX));

  addCarDetails(b, w, 1.72, -1.72, 0.66, 0.74, 0.96, 0.58, 'paint');
  addWheels(b, w * 0.455, 1.06, -1.04, 0.33, 0.22);
  return finalize(b);
}

/** 3. `car_suv_q` — Rounded beveled family crossover SUV with roof rails (L 4.2 m). */
function buildCrossoverSuv(): THREE.BufferGeometry {
  const b: PartBuilder = { parts: [] };
  const w = 1.88;
  b.parts.push(toPart(extrudeProfile([
    [-1.96, 0.34], [1.94, 0.34],
    ['q', 2.08, 0.36, 2.08, 0.56],
    [2.04, 0.86],
    ['q', 1.98, 1.04, 1.72, 1.06],
    [1.14, 1.08], [-1.72, 1.10],
    ['q', -2.06, 1.10, -2.08, 0.88],
    [-2.08, 0.52],
    ['q', -2.08, 0.34, -1.96, 0.34],
  ], w, 0.14, 0.08, 3), 'paint'));

  // Spacious rounded SUV cabin
  b.parts.push(toPart(extrudeProfile([
    [-1.78, 1.04], [1.00, 1.04],
    ['q', 0.70, 1.60, 0.38, 1.66],
    [-1.40, 1.66],
    ['q', -1.70, 1.62, -1.78, 1.04],
  ], w - 0.28, 0.11, 0.06, 3), 'paint'));

  // Flush wrap-around glossy tinted SUV glass
  b.parts.push(toPart(extrudeProfile([
    [-1.76, 1.11], [1.02, 1.10],
    ['q', 0.72, 1.56, 0.39, 1.59],
    [-1.40, 1.59],
    ['q', -1.68, 1.56, -1.76, 1.11],
  ], w - 0.24, 0.06, 0.03, 2), GLASS_HEX));

  // Dark B & C window pillars
  b.parts.push(toPart(roundedBox(w - 0.22, 0.48, 0.12, 0.02, 0, 1.35, -0.18), TRIM_HEX));
  b.parts.push(toPart(roundedBox(w - 0.22, 0.48, 0.13, 0.02, 0, 1.35, -1.06), TRIM_HEX));

  // Silver roof rails
  for (const s of [-1, 1]) {
    b.parts.push(toPart(roundedBox(0.07, 0.07, 1.70, 0.025, s * (w * 0.33), 1.73, -0.52), CHROME_HEX));
  }

  addCarDetails(b, w, 2.06, -2.06, 0.76, 0.86, 1.12, 0.74, 'paint');
  addWheels(b, w * 0.455, 1.30, -1.28, 0.40, 0.26);
  return finalize(b);
}

/** 4. `car_sports` — Aerodynamic curved sport coupe with rear spoiler (L 3.8 m). */
function buildSportCoupe(): THREE.BufferGeometry {
  const b: PartBuilder = { parts: [] };
  const w = 1.82;
  b.parts.push(toPart(extrudeProfile([
    [-1.78, 0.24], [1.78, 0.24],
    ['q', 1.92, 0.26, 1.90, 0.44],
    ['q', 1.82, 0.68, 1.46, 0.76],
    [0.92, 0.82], [-1.34, 0.88],
    ['q', -1.84, 0.88, -1.90, 0.68],
    [-1.90, 0.38],
    ['q', -1.90, 0.24, -1.78, 0.24],
  ], w, 0.14, 0.075, 3), 'paint'));

  // Low teardrop fastback cabin
  b.parts.push(toPart(extrudeProfile([
    [-1.30, 0.80], [0.80, 0.78],
    ['q', 0.40, 1.20, 0.04, 1.25],
    [-0.54, 1.24],
    ['q', -1.00, 1.19, -1.30, 0.80],
  ], w - 0.34, 0.11, 0.055, 3), 'paint'));

  // Wrap-around dark visor glass (clearly proud of fastback curve!)
  b.parts.push(toPart(extrudeProfile([
    [-1.26, 0.85], [0.82, 0.83],
    ['q', 0.42, 1.18, 0.05, 1.21],
    [-0.52, 1.20],
    ['q', -0.96, 1.15, -1.26, 0.85],
  ], w - 0.30, 0.055, 0.03, 2), GLASS_HEX));

  // Sleek aerodynamic rear wing
  b.parts.push(toPart(roundedBox(w * 0.86, 0.06, 0.24, 0.025, 0, 1.02, -1.66), 'paintShade'));
  for (const s of [-1, 1]) {
    b.parts.push(toPart(roundedBox(0.06, 0.16, 0.16, 0.02, s * 0.48, 0.92, -1.64), TRIM_HEX));
  }

  addCarDetails(b, w, 1.88, -1.88, 0.54, 0.66, 0.86, 0.52, 'paint');
  addWheels(b, w * 0.455, 1.18, -1.16, 0.33, 0.25);
  return finalize(b);
}

/** 5. `car_taxi_q` — Curvy modern city taxi with glowing roof beacon (L 4.0 m). */
function buildCityTaxi(): THREE.BufferGeometry {
  const b: PartBuilder = { parts: [] };
  const w = 1.74;
  b.parts.push(toPart(extrudeProfile([
    [-1.88, 0.28], [1.86, 0.28],
    ['q', 2.00, 0.30, 2.00, 0.48],
    [1.96, 0.72],
    ['q', 1.88, 0.88, 1.60, 0.91],
    [1.06, 0.94], [-1.30, 0.95],
    ['q', -1.86, 0.94, -1.98, 0.78],
    [-2.00, 0.44],
    ['q', -2.00, 0.28, -1.88, 0.28],
  ], w, 0.13, 0.08, 3), TAXI_YELLOW_HEX));

  // Rounded sedan cabin
  b.parts.push(toPart(extrudeProfile([
    [-1.24, 0.90], [0.92, 0.90],
    ['q', 0.62, 1.37, 0.32, 1.43],
    [-0.76, 1.43],
    ['q', -1.06, 1.37, -1.24, 0.90],
  ], w - 0.26, 0.11, 0.06, 3), TAXI_YELLOW_HEX));

  // Glossy window band (proud front/rear windshields + side glass)
  b.parts.push(toPart(extrudeProfile([
    [-1.22, 0.96], [0.94, 0.95],
    ['q', 0.64, 1.34, 0.33, 1.38],
    [-0.75, 1.38],
    ['q', -1.04, 1.34, -1.22, 0.96],
  ], w - 0.22, 0.055, 0.03, 2), GLASS_HEX));

  // Dark B-pillar
  b.parts.push(toPart(roundedBox(w - 0.20, 0.41, 0.11, 0.02, 0, 1.17, -0.18), TRIM_HEX));

  // Cute rounded glowing TAXI roof sign
  b.parts.push(toPart(roundedBox(0.56, 0.17, 0.24, 0.06, 0, 1.54, -0.18), HEADLIGHT_HEX));
  // Subtle dark side accent stripe
  b.parts.push(toPart(roundedBox(w + 0.015, 0.09, 2.30, 0.02, 0, 0.62, -0.05), TRIM_HEX));

  addCarDetails(b, w, 1.98, -1.98, 0.63, 0.72, 0.97, 0.66, TAXI_YELLOW_HEX);
  addWheels(b, w * 0.455, 1.24, -1.22, 0.34, 0.23);
  return finalize(b);
}

/** 6. `bus_city` — Modern sleek aerodynamic rounded Trans Botanica city bus (L 7.2 m). */
function buildCityBus(): THREE.BufferGeometry {
  const b: PartBuilder = { parts: [] };
  const w = 2.26;
  // Smooth aerodynamic lower & upper hull with sloped curved front nose & rounded roof!
  b.parts.push(toPart(extrudeProfile([
    [-3.40, 0.38], [3.34, 0.38],
    ['q', 3.58, 0.42, 3.60, 0.72],
    [3.56, 1.36],
    ['q', 3.48, 2.26, 3.12, 2.54],
    ['q', 2.86, 2.68, 2.36, 2.68],
    [-3.06, 2.68],
    ['q', -3.52, 2.66, -3.58, 2.22],
    [-3.60, 0.68],
    ['q', -3.58, 0.38, -3.40, 0.38],
  ], w, 0.20, 0.14, 3), 'paint'));

  // Sleek dark navy lower skirt band
  b.parts.push(toPart(roundedBox(w + 0.03, 0.44, 6.72, 0.10, 0, 0.64, -0.02), BUS_STRIPE_HEX));

  // Flush panoramic dark wrap-around windows (front windshield + side glass ribbon)
  b.parts.push(toPart(extrudeProfile([
    [-3.22, 1.24], [3.38, 1.24],
    ['q', 3.30, 2.08, 3.00, 2.26],
    [-3.22, 2.26],
  ], w + 0.03, 0.08, 0.05, 2), GLASS_HEX));

  // Sleek vertical body pillars breaking up the panoramic glass naturally
  for (const pz of [-2.05, -0.65, 0.75, 2.10]) {
    b.parts.push(toPart(roundedBox(w + 0.05, 1.04, 0.14, 0.03, 0, 1.75, pz), TRIM_HEX));
  }

  // Aerodynamic rounded roof AC pod (pure modern city bus silhouette!)
  b.parts.push(toPart(roundedBox(1.48, 0.24, 2.50, 0.10, 0, 2.76, -0.25), BUS_AC_HEX));

  // Front LED route destination display strip
  b.parts.push(toPart(roundedBox(1.36, 0.18, 0.10, 0.04, 0, 2.38, 3.22), AMBER_HEX));

  // Headlights, taillights & bus mirrors
  for (const s of [-1, 1]) {
    const hl = new THREE.SphereGeometry(0.14, 8, 6);
    hl.scale(1.35, 0.80, 0.50);
    hl.translate(s * 0.78, 0.84, 3.55);
    b.parts.push(toPart(hl, HEADLIGHT_HEX));

    const tl = new THREE.SphereGeometry(0.13, 8, 6);
    tl.scale(0.85, 1.55, 0.45);
    tl.translate(s * 0.86, 1.08, -3.56);
    b.parts.push(toPart(tl, TAILLIGHT_HEX));

    // Curved wing mirrors on front corners
    b.parts.push(toPart(roundedBox(0.14, 0.28, 0.14, 0.04, s * (w * 0.55), 1.78, 3.24), TRIM_HEX));
  }
  b.parts.push(toPart(roundedBox(1.32, 0.20, 0.12, 0.05, 0, 0.68, 3.54), TRIM_HEX));
  addWheels(b, w * 0.46, 2.15, -2.05, 0.46, 0.30);
  return finalize(b);
}

/** 7. `bus_school` — Cute rounded modern school bus with curved nose & roof beacons (L 7.0 m). */
function buildSchoolBus(): THREE.BufferGeometry {
  const b: PartBuilder = { parts: [] };
  const w = 2.20;
  // Friendly rounded school bus silhouette (sloped curved bonnet + rounded beveled cabin roof!)
  b.parts.push(toPart(extrudeProfile([
    [-3.32, 0.38], [3.26, 0.38],
    ['q', 3.48, 0.42, 3.50, 0.68],
    [3.46, 1.18],
    ['q', 3.40, 1.42, 3.04, 1.46],
    [2.32, 1.50],
    ['q', 2.08, 2.38, 1.72, 2.54],
    [-3.02, 2.56],
    ['q', -3.44, 2.54, -3.50, 2.12],
    [-3.50, 0.66],
    ['q', -3.48, 0.38, -3.32, 0.38],
  ], w, 0.19, 0.13, 3), SCHOOL_YELLOW_HEX));

  // Classic charcoal safety stripe along sides
  b.parts.push(toPart(roundedBox(w + 0.04, 0.18, 5.42, 0.04, 0, 1.18, -0.58), TRIM_HEX));

  // Flush panoramic school bus windows
  b.parts.push(toPart(extrudeProfile([
    [-3.16, 1.42], [2.14, 1.42],
    ['q', 1.98, 2.16, 1.70, 2.24],
    [-3.16, 2.24],
  ], w + 0.03, 0.08, 0.05, 2), GLASS_HEX));

  // Window pillars
  for (const pz of [-2.20, -1.10, 0.0, 1.10]) {
    b.parts.push(toPart(roundedBox(w + 0.05, 0.86, 0.15, 0.03, 0, 1.83, pz), SCHOOL_YELLOW_HEX));
  }

  // Front rounded hood grille & chrome bar
  b.parts.push(toPart(roundedBox(1.24, 0.44, 0.12, 0.06, 0, 0.96, 3.46), TRIM_HEX));
  b.parts.push(toPart(roundedBox(w * 0.94, 0.22, 0.28, 0.06, 0, 0.46, 3.38), TRIM_HEX));
  b.parts.push(toPart(roundedBox(w * 0.94, 0.22, 0.28, 0.06, 0, 0.46, -3.38), TRIM_HEX));

  // Headlights, taillights & cute roof amber safety lights
  for (const s of [-1, 1]) {
    const hl = new THREE.SphereGeometry(0.145, 8, 6);
    hl.scale(1.15, 1.0, 0.55);
    hl.translate(s * 0.78, 0.98, 3.46);
    b.parts.push(toPart(hl, HEADLIGHT_HEX));

    const tl = new THREE.SphereGeometry(0.13, 8, 6);
    tl.scale(1.0, 1.25, 0.48);
    tl.translate(s * 0.82, 1.02, -3.46);
    b.parts.push(toPart(tl, TAILLIGHT_HEX));

    // Roof amber safety beacon lamps
    const beacon = new THREE.SphereGeometry(0.095, 8, 6);
    beacon.scale(1.1, 0.9, 0.7);
    beacon.translate(s * 0.66, 2.40, 1.88);
    b.parts.push(toPart(beacon, AMBER_HEX));
  }

  addWheels(b, w * 0.46, 2.28, -2.02, 0.45, 0.29);
  return finalize(b);
}

const CACHE = new Map<ModernVehicleId, THREE.BufferGeometry>();

/** Return a cloned sculpted modern vehicle geometry (matching `paintMaterial(true)` attributes). */
export function buildModernVehicle(id: ModernVehicleId): THREE.BufferGeometry {
  let base = CACHE.get(id);
  if (!base) {
    switch (id) {
      case 'car_n1': base = buildHatchback(); break;
      case 'car_n2': base = buildCityCompact(); break;
      case 'car_suv_q': base = buildCrossoverSuv(); break;
      case 'car_sports': base = buildSportCoupe(); break;
      case 'car_taxi_q': base = buildCityTaxi(); break;
      case 'bus_city': base = buildCityBus(); break;
      case 'bus_school': base = buildSchoolBus(); break;
    }
    CACHE.set(id, base);
  }
  return base.clone();
}
