import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Quality } from '../../core/Quality';
import type { LevelContext } from '../Level';
import { box, cyl, sph } from '../kota/ColorMesh';
import { crowdColor, packLook, skinColorIndex, PaletteBase } from '../kota/Crowd';
import { makeZooBanner } from '../kota/Chapter12';
import { makeOceanWaterTextures } from '../minigames/BeachAssets';
import { DolphinModel } from '../minigames/DolphinModel';
import type { ZooParts } from './ZooAssets';
import type { Audience } from './Audience';

/**
 * Kolam Atraksi Lumba-Lumba: the dolphin show pool in the north east corner of the zoo. A raised oval tank with water, a gantry with a big
 * hoop over the water, a grandstand with an awning on the north side, a plaza with a red carpet, a podium and the ribbon on the west
 * side, bunting, balloons and the sign "Pertunjukan Lumba-Lumba". Two dolphins swim laps and leap through the hoop all day.
 *
 * Static pieces go into the zoo's merged parts (no extra draw calls); only the water, the ribbon halves, the hoop, the signs, the
 * bunting and the dolphins are their own meshes.
 */
export const SHOW = {
  cx: 32.0,
  cz: -26.4,
  /** Outer and inner (water) semi-axes of the oval tank. */
  wallA: 6.0,
  wallB: 4.2,
  waterA: 5.5,
  waterB: 3.7,
  wallH: 1.3,
  waterY: 1.1,
  /** Hoop: centre height above the ground, ring radius. */
  hoopY: 2.7,
  hoopR: 1.9,
  /** The ribbon across the way into the show area, and where the child stands to cut it / start the show. */
  ribbon: { x: 25.4, z0: -30.2, z1: -22.8, y: 1.15 },
  spot: { x: 24.0, z: -26.5, r: 2.5 },
  podium: { x: 24.9, z: -29.4 },
  aara: { x: 24.7, z: -23.7 },
  nino: { x: 23.4, z: -23.9 },
} as const;

/** Area the other zoo decorations (trees, flower beds, benches, random bushes) must keep out of. */
export function inShowZone(x: number, z: number): boolean {
  return x > 18.9 && x < 38.4 && z > -35.0 && z < -20.8;
}

const TAU = Math.PI * 2;
/** Dolphin loop: two straight lanes along z either side of the hoop and a half circle at each end. */
const LANE = 1.15;
const LANE_HALF = 2.1;
const LOOP_LEN = 4 * LANE_HALF + TAU * LANE;
const DOLPHIN_SPEED = 3.4;

function stripedTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 32;
  const g = c.getContext('2d');
  if (g) {
    const cols = ['#ff6b6b', '#ffd43b', '#4dabf7', '#ffd43b'];
    for (let i = 0; i < 16; i++) {
      g.fillStyle = cols[i % cols.length];
      g.fillRect(i * 16, 0, 16, 32);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

function emojiTexture(emoji: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  if (g) {
    g.font = '96px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(emoji, 64, 70);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

interface PoolDolphin {
  model: DolphinModel;
  /** Loop phase offset (m along the loop). */
  off: number;
  x: number;
  y: number;
  z: number;
  prevY: number;
}

export class ShowPool {
  readonly group = new THREE.Group();
  private readonly dolphins: PoolDolphin[] = [];
  private waterMap: THREE.CanvasTexture;
  private waterBump: THREE.CanvasTexture;
  private readonly ribbonL = new THREE.Group();
  private readonly ribbonR = new THREE.Group();
  private readonly bow = new THREE.Group();
  private readonly hoop: THREE.Mesh;
  private readonly hoopMat: THREE.MeshBasicMaterial;
  private readonly pad = new THREE.Group();
  private readonly padDisc: THREE.Mesh;
  private readonly padSpr: THREE.Sprite;
  private readonly padGem: THREE.Mesh;
  private time = 0;
  private loop = 0;
  private cut = false;
  /** 0 = ribbon tied, 1 = cut and fallen. */
  private cutK = 0;
  private greeting = false;
  private greetK = 0;
  private cutAnimating = false;
  /** Number of laps the dolphins leaped through the hoop (tests). */
  leaps = 0;

  constructor(private readonly ctx: LevelContext, parts: ZooParts, disposables: { dispose(): void }[]) {
    const track = <T extends { dispose(): void }>(x: T): T => {
      disposables.push(x);
      return x;
    };
    const root = ctx.root;
    const L = parts.lit;
    const { cx, cz } = SHOW;

    // ---- Plaza, carpet and tiers -------------------------------------------------------------------------------------------
    parts.floorRect(18.8, -31.7, 25.95, -21.3, 0xe8d6b0, 0.034);
    parts.floorRect(18.8, -27.5, 25.4, -25.5, 0xc2255c, 0.042);
    parts.floorRect(18.8, -27.62, 25.4, -27.5, 0xffd43b, 0.044);
    parts.floorRect(18.8, -25.5, 25.4, -25.38, 0xffd43b, 0.044);
    parts.floorRect(25.95, -31.7, 38.2, -30.9, 0xe8d6b0, 0.034);
    parts.floorRect(25.95, -22.2, 38.2, -21.3, 0xe8d6b0, 0.034);

    // Grandstand: three tiers of 1.2 m on the north side (low steps, the child can climb them) and an awning on four posts.
    const stand = [0xf4a261, 0xe9c46a, 0xf4a261];
    for (let i = 0; i < 3; i++) {
      const h = 0.5 * (i + 1);
      const z = -31.8 - 1.2 * i;
      L.push({ g: box(11.2, h, 1.2), c: stand[i], p: [cx, h / 2, z] });
      L.push({ g: box(11.2, 0.12, 0.2), c: 0xe03131, p: [cx, h - 0.06, z + 0.5] });
      parts.solids.push({ c: [cx, h / 2, z], h: [5.6, h / 2, 0.6] });
    }
    for (const x of [26.6, 37.4]) {
      for (const z of [-31.0, -34.6]) L.push({ g: cyl(0.1, 0.12, 4.2, 6), c: 0x7c4f24, p: [x, 2.1, z] });
    }
    const awn = [0xe03131, 0xffffff, 0x1c7ed6, 0xffffff, 0xe03131, 0xffffff, 0x1c7ed6, 0xffffff];
    for (let i = 0; i < awn.length; i++) {
      const w = 11.6 / awn.length;
      L.push({ g: box(w, 0.12, 4.4), c: awn[i], p: [26.2 + w * (i + 0.5), 4.25, -32.8], r: [0.1, 0, 0] });
    }

    // Tank wall: an oval ring 1.3 m high with a lighter coping, tall invisible colliders so nobody walks into the water.
    const ring = (a: number, b: number, a2: number, b2: number, h: number): THREE.BufferGeometry => {
      const s = new THREE.Shape();
      s.absellipse(0, 0, a, b, 0, TAU, false, 0);
      const hole = new THREE.Path();
      hole.absellipse(0, 0, a2, b2, 0, TAU, true, 0);
      s.holes.push(hole);
      const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 36 });
      g.rotateX(-Math.PI / 2);
      // The merged zoo mesh needs indexed geometry (extrusions are not).
      return mergeVertices(g);
    };
    L.push({ g: ring(SHOW.wallA, SHOW.wallB, SHOW.waterA, SHOW.waterB, SHOW.wallH), c: 0x6fb7d9, p: [cx, 0, cz] });
    L.push({ g: ring(SHOW.wallA + 0.12, SHOW.wallB + 0.12, SHOW.waterA - 0.08, SHOW.waterB - 0.08, 0.14), c: 0xfff1cf, p: [cx, SHOW.wallH, cz] });
    const segs = 32;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * TAU;
      const a1 = ((i + 1) / segs) * TAU;
      const mx = SHOW.wallA * Math.cos((a0 + a1) / 2);
      const mz = SHOW.wallB * Math.sin((a0 + a1) / 2);
      const dx = SHOW.wallA * (Math.cos(a1) - Math.cos(a0));
      const dz = SHOW.wallB * (Math.sin(a1) - Math.sin(a0));
      const len = Math.hypot(dx, dz);
      const yaw = Math.atan2(dx, dz);
      ctx.physics.addFixedCuboid({ x: 0.3, y: 3, z: len / 2 + 0.04 }, { x: cx + mx, y: 3, z: cz + mz }, { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
    }

    // Podium with a lectern and a microphone, ribbon posts with golden knobs.
    const pd = SHOW.podium;
    L.push({ g: box(1.7, 0.3, 1.7), c: 0x9c5b2e, p: [pd.x, 0.15, pd.z] });
    L.push({ g: box(0.7, 0.9, 0.5), c: 0xc98f55, p: [pd.x + 0.45, 0.75, pd.z - 0.15] });
    L.push({ g: cyl(0.02, 0.02, 0.5, 5), c: 0x343a40, p: [pd.x + 0.45, 1.35, pd.z - 0.15] });
    L.push({ g: sph(0.07, 8, 6), c: 0x343a40, p: [pd.x + 0.45, 1.62, pd.z - 0.15] });
    parts.solids.push({ c: [pd.x, 0.15, pd.z], h: [0.85, 0.15, 0.85] });
    const rb = SHOW.ribbon;
    for (const z of [rb.z0, rb.z1]) {
      L.push({ g: cyl(0.07, 0.09, 1.5, 8), c: 0xe03131, p: [rb.x, 0.75, z] });
      L.push({ g: sph(0.14, 8, 6), c: 0xffd43b, p: [rb.x, 1.56, z] });
      parts.solids.push({ c: [rb.x, 0.75, z], h: [0.12, 0.75, 0.12] });
    }
    // Balloon bunches at both ribbon posts.
    const bcols = [0xff6b6b, 0xffd43b, 0x4dabf7, 0x69db7c, 0xf783ac, 0xff922b];
    for (let k = 0; k < 2; k++) {
      const z = k === 0 ? rb.z0 : rb.z1;
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + k;
        const x = rb.x - 0.5 + Math.cos(a) * 0.38;
        const zz = z + Math.sin(a) * 0.38;
        const y = 2.4 + (i % 3) * 0.32;
        L.push({ g: sph(0.3, 10, 8), c: bcols[(i + k * 2) % bcols.length], p: [x, y, zz], s: [1, 1.2, 1] });
        L.push({ g: cyl(0.008, 0.008, y - 1.4, 3), c: 0xf1f3f5, p: [(x + rb.x) / 2, (y + 1.4) / 2 - 0.15, (zz + z) / 2] });
      }
    }
    // Poles for the bunting.
    for (const [x, z, h] of [[20.4, -31.3, 4.4], [20.4, -21.7, 4.4], [37.6, -21.9, 4.4]] as const) L.push({ g: cyl(0.08, 0.1, h, 6), c: 0x7c4f24, p: [x, h / 2, z] });
    L.push({ g: cyl(0.08, 0.1, 4.2, 6), c: 0x7c4f24, p: [37.6, 2.1, -22.2] });

    // Gantry over the water: two poles on the wall, a red beam and the sign board; the hoop hangs from the beam.
    const poleX = [cx - SHOW.wallA + 0.25, cx + SHOW.wallA - 0.25];
    for (const x of poleX) {
      L.push({ g: cyl(0.14, 0.18, 7.4, 8), c: 0xe03131, p: [x, SHOW.wallH + 3.7, cz] });
      L.push({ g: sph(0.26, 8, 6), c: 0xffd43b, p: [x, SHOW.wallH + 7.5, cz] });
    }
    L.push({ g: box(SHOW.wallA * 2 - 0.5, 0.26, 0.26), c: 0xe03131, p: [cx, 5.5, cz] });
    L.push({ g: box(SHOW.wallA * 2 - 0.5, 0.1, 0.1), c: 0xffd43b, p: [cx, 5.34, cz] });
    for (const dx of [-0.55, 0.55]) L.push({ g: cyl(0.025, 0.025, 1.1, 4), c: 0x343a40, p: [cx + dx, 5.0, cz] });
    for (const x of poleX) parts.solids.push({ c: [x, 3, cz], h: [0.2, 3, 0.2] });

    // ---- Own meshes -----------------------------------------------------------------------------------------------------------
    // Hoop with coloured stripes.
    const stripes = track(stripedTexture());
    stripes.repeat.set(6, 1);
    this.hoopMat = track(new THREE.MeshBasicMaterial({ map: stripes }));
    this.hoop = new THREE.Mesh(track(new THREE.TorusGeometry(SHOW.hoopR, 0.2, 10, 40)), this.hoopMat);
    this.hoop.position.set(cx, SHOW.hoopY, cz);
    this.group.add(this.hoop);
    // Sign board on both sides of the gantry.
    const signTex = track(makeZooBanner('PERTUNJUKAN LUMBA-LUMBA', 'Wahana baru! Ayo bergabung!', '#0b5d8a', '#ffe066'));
    const signGeo = track(new THREE.PlaneGeometry(6.0, 2.05));
    const signMat = track(new THREE.MeshBasicMaterial({ map: signTex, side: THREE.FrontSide }));
    for (const s of [1, -1]) {
      const m = new THREE.Mesh(signGeo, signMat);
      m.position.set(cx, SHOW.wallH + 5.6, cz + 0.16 * s);
      m.rotation.y = s === 1 ? 0 : Math.PI;
      this.group.add(m);
    }
    L.push({ g: box(6.2, 0.16, 0.14), c: 0xe03131, p: [cx, SHOW.wallH + 6.7 + 0.02, cz] });
    L.push({ g: box(6.2, 0.16, 0.14), c: 0xe03131, p: [cx, SHOW.wallH + 4.5 + 0.03, cz] });

    // Water: a translucent oval; the floor of the tank is light blue tile.
    const { map, bump } = makeOceanWaterTextures(3, 2);
    this.waterMap = track(map);
    this.waterBump = track(bump);
    const waterGeo = track(new THREE.CircleGeometry(1, 48));
    waterGeo.rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(
      waterGeo,
      track(new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 0.045, roughness: 0.06, metalness: 0.24, envMapIntensity: 1.65, color: 0xc6efff, transparent: true, opacity: 0.72, depthWrite: false })),
    );
    water.scale.set(SHOW.waterA, 1, SHOW.waterB);
    water.position.set(cx, SHOW.waterY, cz);
    water.renderOrder = 2;
    water.receiveShadow = Quality.shadows;
    this.group.add(water);
    const floor = new THREE.Mesh(waterGeo, track(new THREE.MeshStandardMaterial({ color: 0x59c4e6, roughness: 0.8 })));
    floor.scale.set(SHOW.waterA, 1, SHOW.waterB);
    floor.position.set(cx, 0.05, cz);
    this.group.add(floor);

    // Ribbon: two halves hinged at the posts, a bow in the middle.
    const ribMat = track(new THREE.MeshStandardMaterial({ color: 0xe03131, roughness: 0.4, side: THREE.DoubleSide }));
    const halfLen = (rb.z1 - rb.z0) / 2;
    const ribGeo = track(new THREE.BoxGeometry(0.03, 0.18, halfLen));
    const mk = (g: THREE.Group, z: number, dir: number): void => {
      g.position.set(rb.x, rb.y + 0.2, z);
      const m = new THREE.Mesh(ribGeo, ribMat);
      m.position.set(0, 0, dir * halfLen / 2);
      g.add(m);
      this.group.add(g);
    };
    mk(this.ribbonL, rb.z0, 1);
    mk(this.ribbonR, rb.z1, -1);
    const bowGeo = track(new THREE.SphereGeometry(0.2, 10, 8));
    const bowMat = track(new THREE.MeshStandardMaterial({ color: 0xb02525, roughness: 0.45 }));
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(bowGeo, bowMat);
      m.position.set(0, 0, s * 0.2);
      m.scale.set(0.5, 1, 1.0);
      this.bow.add(m);
    }
    const knot = new THREE.Mesh(bowGeo, bowMat);
    knot.scale.setScalar(0.6);
    this.bow.add(knot);
    this.bow.position.set(rb.x, rb.y + 0.2, (rb.z0 + rb.z1) / 2);
    this.group.add(this.bow);

    // Bunting: pennants hung on sagging lines.
    const lines: readonly (readonly [number, number, number, number, number, number])[] = [
      [poleX[0], SHOW.wallH + 7.3, cz, 20.4, 4.4, -31.3],
      [poleX[0], SHOW.wallH + 7.3, cz, 20.4, 4.4, -21.7],
      [poleX[1], SHOW.wallH + 7.3, cz, 37.6, 4.2, -34.6],
      [poleX[1], SHOW.wallH + 7.3, cz, 37.6, 4.4, -21.9],
    ];
    const N = 14;
    const flagGeo = track(new THREE.ConeGeometry(0.22, 0.5, 3));
    flagGeo.rotateX(Math.PI);
    const flags = new THREE.InstancedMesh(flagGeo, track(new THREE.MeshStandardMaterial({ roughness: 0.5 })), lines.length * N);
    const lineV: number[] = [];
    const m4 = new THREE.Matrix4();
    const col = new THREE.Color();
    const palette = [0xff6b6b, 0xffd43b, 0x4dabf7, 0x69db7c, 0xf783ac, 0xff922b];
    let fi = 0;
    for (const [x0, y0, z0, x1, y1, z1] of lines) {
      let px = x0;
      let py = y0;
      let pz = z0;
      for (let i = 1; i <= N + 1; i++) {
        const u = i / (N + 1);
        const x = x0 + (x1 - x0) * u;
        const z = z0 + (z1 - z0) * u;
        const y = y0 + (y1 - y0) * u - Math.sin(u * Math.PI) * 0.9;
        lineV.push(px, py, pz, x, y, z);
        if (i <= N) {
          m4.makeRotationY(Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2);
          m4.setPosition(x, y - 0.25, z);
          flags.setMatrixAt(fi, m4);
          flags.setColorAt(fi, col.setHex(palette[fi % palette.length]));
          fi++;
        }
        px = x;
        py = y;
        pz = z;
      }
    }
    flags.instanceMatrix.needsUpdate = true;
    if (flags.instanceColor) flags.instanceColor.needsUpdate = true;
    flags.frustumCulled = false;
    this.group.add(flags);
    const lg = track(new THREE.BufferGeometry());
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lineV, 3));
    this.group.add(new THREE.LineSegments(lg, track(new THREE.LineBasicMaterial({ color: 0x4b2e16 }))));

    // Start pad (visible once the ribbon is cut): glowing disc, bobbing dolphin emoji and a spinning gem.
    this.pad.position.set(SHOW.spot.x, 0, SHOW.spot.z);
    this.padDisc = new THREE.Mesh(track(new THREE.CylinderGeometry(1.15, 1.15, 0.06, 28)), track(new THREE.MeshBasicMaterial({ color: 0x4dabf7, transparent: true, opacity: 0.8 })));
    this.padDisc.position.y = 0.07;
    const rim = new THREE.Mesh(track(new THREE.TorusGeometry(1.15, 0.07, 6, 28)), track(new THREE.MeshBasicMaterial({ color: 0xffffff })));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.1;
    this.padSpr = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: track(emojiTexture('🐬')), transparent: true, depthWrite: false, fog: false })));
    this.padSpr.scale.setScalar(0.95);
    this.padGem = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.34)), track(new THREE.MeshBasicMaterial({ color: 0x4dabf7 })));
    this.padGem.position.y = 0.9;
    this.pad.add(this.padDisc, rim, this.padSpr, this.padGem);
    this.pad.visible = false;
    this.group.add(this.pad);

    // The two show dolphins.
    for (let i = 0; i < 2; i++) {
      const model = new DolphinModel(1.9, i === 0 ? 0x5f93c4 : 0x7aa7b8);
      this.group.add(model.root);
      this.dolphins.push({ model, off: (i * LOOP_LEN) / 2, x: cx, y: 0.6, z: cz, prevY: 0.6 });
    }
    root.add(this.group);
    this.update(0, 0, 0);
  }

  get ribbonCut(): boolean {
    return this.cut;
  }

  /** The dolphins' loop position: x, y, z, yaw and pitch for a distance `d` along the loop. */
  private sample(d: number, out: { x: number; y: number; z: number; yaw: number; pitch: number; roll: number }): void {
    const { cx, cz } = SHOW;
    let u = d % LOOP_LEN;
    if (u < 0) u += LOOP_LEN;
    const straight = 2 * LANE_HALF;
    const half = Math.PI * LANE;
    const base = SHOW.waterY - 0.52;
    const arc = (z: number): number => {
      const k = 1 - (z / LANE_HALF) * (z / LANE_HALF);
      return k > 0 ? (SHOW.hoopY - base) * k : 0;
    };
    // Lane A (x = cx - LANE), moving +z.
    if (u < straight) {
      const z = -LANE_HALF + u;
      out.x = cx - LANE;
      out.z = cz + z;
      out.y = base + arc(z);
      out.yaw = 0;
      out.pitch = Math.atan2(-2 * (SHOW.hoopY - base) * z / (LANE_HALF * LANE_HALF), 1);
      out.roll = 0;
      return;
    }
    u -= straight;
    // South end: half circle from lane A to lane B.
    if (u < half) {
      const a = u / LANE;
      out.x = cx + -Math.cos(a) * LANE;
      out.z = cz + LANE_HALF + Math.sin(a) * LANE;
      out.y = base;
      out.yaw = a;
      out.pitch = 0;
      out.roll = -0.35;
      return;
    }
    u -= half;
    // Lane B (x = cx + LANE), moving -z.
    if (u < straight) {
      const z = LANE_HALF - u;
      out.x = cx + LANE;
      out.z = cz + z;
      out.y = base + arc(z);
      out.yaw = Math.PI;
      out.pitch = Math.atan2(2 * (SHOW.hoopY - base) * z / (LANE_HALF * LANE_HALF), 1);
      out.roll = 0;
      return;
    }
    u -= straight;
    const a = u / LANE;
    out.x = cx + Math.cos(a) * LANE;
    out.z = cz - LANE_HALF - Math.sin(a) * LANE;
    out.y = base;
    out.yaw = Math.PI + a;
    out.pitch = 0;
    out.roll = -0.35;
  }

  private readonly s0 = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };

  /** Cut the ribbon (or load the state): the halves swing down; `animate` plays it. */
  setRibbonCut(cut: boolean, animate: boolean): void {
    this.cut = cut;
    this.cutAnimating = animate;
    if (!animate) this.cutK = cut ? 1 : 0;
    this.pad.visible = cut;
  }

  /** Lala swims to the plaza side of the tank and greets the child. */
  greet(on: boolean): void {
    this.greeting = on;
  }

  /** World position of the dolphin that greets. */
  readonly greetSpot = { x: SHOW.cx - SHOW.waterA + 1.1, y: SHOW.waterY + 0.1, z: SHOW.cz };

  get padVisible(): boolean {
    return this.pad.visible;
  }

  /** Hoop pulse (a stronger glow while the show is announced). */
  setBright(on: boolean): void {
    this.hoopMat.color.setHex(on ? 0xffffff : 0xe8e8e8);
  }

  /** Put the crowd: the plaza, the path, the grandstand and some strollers on the paths. */
  populate(aud: Audience, withMayor: boolean, big: boolean): void {
    const rb = SHOW.ribbon;
    const toward = (x: number, z: number, tx: number, tz: number): number => Math.atan2(tx - x, tz - z);
    const mid = (rb.z0 + rb.z1) / 2;
    // Plaza: four columns, several rows, a free corridor along the carpet and a gap by the podium and the hosts.
    const cols = [19.9, 21.25, 22.6, 23.95];
    let n = 0;
    for (let ci = 0; ci < cols.length; ci++) {
      for (let z = -31.2; z <= -21.8; z += 1.4) {
        const zz = z + (ci % 2) * 0.45;
        if (Math.abs(zz - mid) < 1.15) continue;
        if (Math.hypot(cols[ci] - SHOW.podium.x, zz - SHOW.podium.z) < 1.6) continue;
        if (Math.hypot(cols[ci] - SHOW.aara.x, zz - SHOW.aara.z) < 1.3 || Math.hypot(cols[ci] - SHOW.nino.x, zz - SHOW.nino.z) < 1.3) continue;
        n++;
        if (!big && n % 2 === 0) continue;
        aud.addStanding(cols[ci] + ((n * 7) % 5) * 0.06, 0, zz, toward(cols[ci], zz, rb.x + 0.5, mid));
      }
    }
    // The way in: people along the east path looking at the ribbon.
    for (let i = 0; i < 6; i++) {
      const x = 16.2 + (i % 2) * 1.8;
      const z = -29.2 + i * 1.5;
      aud.addStanding(x, 0, z, toward(x, z, rb.x, mid));
    }
    // Grandstand: three rows facing the water.
    for (let t = 0; t < 3; t++) {
      for (let k = 0; k < 6; k++) {
        const x = 27.6 + k * 1.8 + (t % 2) * 0.5;
        const z = -31.8 - 1.2 * t;
        aud.addStanding(x, 0.5 * (t + 1), z, toward(x, z, SHOW.cx, SHOW.cz), { scale: 0.88 });
      }
    }
    // Strollers on the zoo paths.
    aud.addWalker(1.1, 24, 1.1, -16, 1.0);
    aud.addWalker(-1.1, -15, -1.1, 22, 0.9);
    aud.addWalker(8, 0.9, 16, 0.9, 1.1);
    aud.addWalker(-16, -0.9, -8, -0.9, 1.0);
    aud.addWalker(17, 12, 17, -8, 0.95);
    aud.addWalker(-17, -6, -17, 14, 1.05);
    aud.addWalker(16.8, -10, 16.8, -28, 1.0);
    aud.addWalker(9, 17.9, 15, 17.9, 0.9);
    // A few groups talking on the central plaza.
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + 0.4;
      aud.addStanding(Math.cos(a) * 3.4, 0, Math.sin(a) * 3.4 + 1, toward(Math.cos(a) * 3.4, Math.sin(a) * 3.4 + 1, 0, 1));
    }
    if (withMayor) {
      // Pak Wali Kota: a man in a navy suit with an orange sash on the podium, always waving.
      const look = packLook(skinColorIndex(1), crowdColor(0x1f3a5f), crowdColor(0x1f3a5f), PaletteBase.hair);
      aud.addStanding(SHOW.podium.x, 0.3, SHOW.podium.z, toward(SHOW.podium.x, SHOW.podium.z, 20.5, -27), { variant: 3, look, scale: 1.05, always: true });
    }
  }

  /** Per frame (rendered). `px`, `pz`: where the child is (splashes only near it). */
  update(dt: number, px: number, pz: number): void {
    this.time += dt;
    this.waterMap.offset.y = (this.time * 0.05) % 1;
    this.waterMap.offset.x = Math.sin(this.time * 0.4) * 0.04;
    this.waterBump.offset.y = (this.time * 0.08) % 1;
    this.loop += DOLPHIN_SPEED * dt;
    this.greetK += ((this.greeting ? 1 : 0) - this.greetK) * (1 - Math.exp(-dt * 3));
    const near = Math.hypot(px - SHOW.cx, pz - SHOW.cz) < 26;
    const s = this.s0;
    for (let i = 0; i < this.dolphins.length; i++) {
      const d = this.dolphins[i];
      this.sample(this.loop + d.off, s);
      let x = s.x;
      let y = s.y;
      let z = s.z;
      let yaw = s.yaw;
      let pitch = s.pitch;
      if (i === 0 && this.greetK > 0.001) {
        const k = this.greetK;
        const g = this.greetSpot;
        x += (g.x - x) * k;
        y += (g.y + 0.2 + Math.sin(this.time * 2.6) * 0.07 - y) * k;
        z += (g.z + Math.sin(this.time * 1.3) * 0.2 - z) * k;
        let dy = -Math.PI / 2 - yaw;
        dy -= TAU * Math.round(dy / TAU);
        yaw += dy * k;
        pitch += (0.6 - pitch) * k;
      }
      // A splash whenever the dolphin crosses the water surface.
      if (near && ((d.prevY < SHOW.waterY && y >= SHOW.waterY) || (d.prevY >= SHOW.waterY && y < SHOW.waterY))) {
        this.ctx.fx.sparkles.burst(x, SHOW.waterY + 0.1, z, 7, 1.6, 0xe0fbff, { life: 0.5, up: 1.8, gravity: 4 });
        if (y >= SHOW.waterY && i === 0 && Math.abs(z - SHOW.cz) < 2.2) this.leaps++;
      }
      d.prevY = y;
      d.x = x;
      d.y = y;
      d.z = z;
      const m = d.model;
      m.root.position.set(x, y, z);
      m.root.rotation.y = yaw;
      m.root.rotation.x = -pitch;
      m.root.rotation.z = s.roll * (1 - this.greetK);
      const air = y > SHOW.waterY;
      m.update(dt, air ? 2.2 : 1.6, air ? 0.03 : 0.055, air ? 0.35 : 0);
    }
    // Ribbon swing.
    if (this.cut && this.cutK < 1) this.cutK = this.cutAnimating ? Math.min(1, this.cutK + dt * 1.4) : 1;
    else if (!this.cut && this.cutK > 0) this.cutK = 0;
    const a = this.cutK * this.cutK * 1.45;
    this.ribbonL.rotation.x = a;
    this.ribbonR.rotation.x = -a;
    this.bow.visible = !this.cut;
    // Pad.
    if (this.pad.visible) {
      // The emoji and the gem step aside while the child stands on the pad (they would hang in front of the camera).
      const onPad = Math.hypot(px - SHOW.spot.x, pz - SHOW.spot.z) < 1.6;
      this.padSpr.visible = !onPad;
      this.padGem.visible = !onPad;
      (this.padDisc.material as THREE.MeshBasicMaterial).opacity = 0.6 + 0.25 * Math.sin(this.time * 3);
      this.padSpr.position.y = 2.25 + Math.sin(this.time * 2.4) * 0.1;
      this.padGem.rotation.y += dt * 2.2;
    }
    const k = 1 + 0.03 * Math.sin(this.time * 3);
    this.hoop.scale.set(k, k, 1);
  }

  /** Test helper. */
  info(): { cut: boolean; pad: boolean; dolphins: { x: number; y: number; z: number }[]; leaps: number } {
    return { cut: this.cut, pad: this.pad.visible, dolphins: this.dolphins.map((d) => ({ x: d.x, y: d.y, z: d.z })), leaps: this.leaps };
  }

  dispose(): void {
    for (const d of this.dolphins) d.model.dispose();
    this.dolphins.length = 0;
  }
}

