import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { LevelContext } from '../Level';
import { box, cyl, merge, sph, type Part } from './ColorMesh';
import { buildModernVehicle } from './ModernVehicles';
import { paintMaterial } from './CityModels';
import { buildBusWrapGeometry } from './CityBrands';
import { charGroundY, groundY, roadGroundY } from './CityTerrain';
import { Clip, type Crowd, type PoseState, crowdColor, drawPose, newPose, packLook, stepPose } from './Crowd';

/**
 * MINI-STORY: "Tur Bus Trans Botanica & Kuliner Pasar" (`CityBusTour.ts`).
 *
 * Fitur interaktif ramah anak (5+ tahun) & terintegrasi penuh dengan slot brand kota:
 *  1. **Bus Wisata Trans Botanica** (model modern membulat + wrapping brand aktif `CityBrands.busWrapMaterial`
 *     + papan atap `★ BUS WISATA ★` + balon ceria + roda berputar & pitch otomatis mengikuti flyover!).
 *  2. **3 Rute Tur Keliling Kota** mengikuti lajur kiri legal melewati hampir seluruh landmark & media brand:
 *     - Leg 1 (`alun_to_pasar`): Halte Alun-Alun Barat -> Masjid/Gereja -> SW Videotron -> Bank/RS -> Flyover Metropolitan -> Halte Pasar Timur.
 *     - Leg 2 (`pasar_to_mall`): Halte Pasar Timur -> Bando LED Metropolitan -> Depan Mall Botanica (Giant Rooftop LED!).
 *     - Leg 3 (`mall_to_alun`): Depan Mall Botanica -> Billboard Pasar -> Flyover Taman Timur (Bando LED Timur) -> Little Avery School -> NW Videotron -> Halte Alun-Alun Barat.
 *  3. **Misi Kuliner Pasar -> Festival Mall**:
 *     - Bantu Bu Rina di Stand Kuliner Pasar mengumpulkan 3 jajanan spesial menyala (Bakpao Hangat, Buah Segar Bukit, Kue Pelangi),
 *       lalu antar Keranjang Kuliner Botanica (bisa naik Bus Wisata atau jalan/sepeda/terbang!) ke Stand Festival Kuliner di depan Mall Botanica!
 *     - Hadiah +20 koin + bisa naik Bus Wisata keliling kota kapan saja (dan bisa turun kapan pun lewat tombol `Turun dari Bus`).
 *
 * Nol collider statis baru (`check:reach` tetap 0 error/warning), nol alokasi per frame di `update(dt)`.
 */

export type TourStep = 'idle' | 'pasar_talk' | 'collect' | 'pasar_return' | 'deliver' | 'done';
export type BusStopId = 'alun' | 'pasar' | 'mall';
export type BusCamMode = 'chase' | 'window_left' | 'window_right' | 'panorama';

const CAM_ORDER: readonly BusCamMode[] = ['chase', 'window_left', 'window_right', 'panorama'];
const CAM_LABEL: Record<BusCamMode, string> = {
  chase: '📷 Belakang',
  window_left: '🪟 Jendela Kiri',
  window_right: '🪟 Jendela Kanan',
  panorama: '✨ Panorama',
};

interface Waypoint {
  x: number;
  z: number;
  comment?: string;
  voiceId?: string;
}

interface TourLeg {
  id: 'alun_to_pasar' | 'pasar_to_mall' | 'mall_to_alun';
  from: BusStopId;
  to: BusStopId;
  label: string;
  points: readonly Waypoint[];
}

interface StopSpot {
  id: BusStopId;
  name: string;
  busX: number;
  busZ: number;
  busYaw: number;
  exitX: number;
  exitZ: number;
  exitYaw: number;
  driverX: number;
  driverZ: number;
  driverYaw: number;
}

const STOPS: Record<BusStopId, StopSpot> = {
  alun: {
    id: 'alun',
    name: 'Halte Alun-Alun Barat',
    busX: -46.2,
    busZ: -26.0,
    busYaw: 0,
    exitX: -41.6,
    exitZ: -26.0,
    exitYaw: Math.PI / 2,
    driverX: -41.8,
    driverZ: -23.0,
    driverYaw: -Math.PI * 0.42,
  },
  pasar: {
    id: 'pasar',
    name: 'Halte Pasar Timur',
    busX: 53.6,
    busZ: 18.0,
    busYaw: Math.PI,
    exitX: 58.6,
    exitZ: 18.0,
    exitYaw: Math.PI / 2,
    driverX: 58.6,
    driverZ: 14.8,
    driverYaw: -Math.PI * 0.5,
  },
  mall: {
    id: 'mall',
    name: 'Depan Mall Botanica',
    busX: 74.5,
    busZ: 91.5,
    busYaw: -Math.PI / 2,
    exitX: 78.5,
    exitZ: 98.8,
    exitYaw: 0,
    driverX: 80.5,
    driverZ: 99.6,
    driverYaw: Math.PI,
  },
};

// Legal left-hand Indonesian traffic lanes smoothly cornered with gentle chamfers!
const LEGS: Record<TourLeg['id'], TourLeg> = {
  alun_to_pasar: {
    id: 'alun_to_pasar',
    from: 'alun',
    to: 'pasar',
    label: 'Menuju Pasar Botanica',
    points: [
      { x: -46.2, z: -26.0, comment: 'Berangkat dari Halte Alun-Alun! Duduk manis ya!', voiceId: 'bustour_nar_alun_start' },
      { x: -47.5, z: -12.0 },
      { x: -47.5, z: 16.0, comment: 'Di kiri ada Masjid & Gereja Alun-Alun Botanica!', voiceId: 'bustour_nar_masjid' },
      { x: -47.5, z: 42.0, comment: 'Lihat Giant Videotron Simpang Bank di kiri kita!', voiceId: 'bustour_nar_vid_sw' },
      { x: -44.0, z: 47.5 },
      { x: -16.0, z: 47.5, comment: 'Di kanan ada Bank Botanica & Rumah Sakit!', voiceId: 'bustour_nar_bank_rs' },
      { x: 18.0, z: 47.5, comment: 'Serunya melintasi Flyover Metropolitan di atas Sungai Botanica!', voiceId: 'bustour_nar_flyover_metro' },
      { x: 48.0, z: 47.5 },
      { x: 52.5, z: 42.5, comment: 'Belok kiri menuju Pasar Kios Botanica!', voiceId: 'bustour_nar_turn_pasar' },
      { x: 52.5, z: 24.0 },
      { x: 53.6, z: 18.0, comment: 'Sampai di Halte Pasar Timur! Ayo temui Bu Rina!' },
    ],
  },
  pasar_to_mall: {
    id: 'pasar_to_mall',
    from: 'pasar',
    to: 'mall',
    label: 'Menuju Festival Kuliner Mall Botanica',
    points: [
      { x: 53.6, z: 18.0, comment: 'Keranjang Kuliner siap! Ayo meluncur ke Mall Botanica!', voiceId: 'bustour_nar_pasar_start' },
      { x: 52.5, z: 26.0 },
      { x: 52.5, z: 44.0 },
      { x: 56.5, z: 47.5, comment: 'Kita melintas tepat di bawah Bando LED Metropolitan!', voiceId: 'bustour_nar_bando_south' },
      { x: 74.0, z: 47.5 },
      { x: 88.5, z: 47.5 },
      { x: 91.5, z: 52.5, comment: 'Sebentar lagi sampai di kawasan Mall Botanica!', voiceId: 'bustour_nar_near_mall' },
      { x: 91.5, z: 87.5 },
      { x: 87.5, z: 91.5, comment: 'Lihat Giant LED besar di atap Mall Botanica!', voiceId: 'bustour_nar_mall_led' },
      { x: 74.5, z: 91.5, comment: 'Sampai di Depan Mall Botanica! Stand Festival ada di samping pintu Mall!' },
    ],
  },
  mall_to_alun: {
    id: 'mall_to_alun',
    from: 'mall',
    to: 'alun',
    label: 'Tur Keliling Kembali ke Alun-Alun',
    points: [
      { x: 74.5, z: 91.5, comment: 'Ayo nikmati tur keliling melewati Flyover Taman Timur!', voiceId: 'bustour_nar_mall_start' },
      { x: 56.5, z: 91.5 },
      { x: 52.5, z: 87.0 },
      { x: 52.5, z: 42.0, comment: 'Melaju ke utara menyusuri Jalan Utama Timur!', voiceId: 'bustour_nar_east_ave' },
      { x: 52.5, z: -2.0, comment: 'Di kanan ada Pasar Kios & Billboard Pasar Botanica!', voiceId: 'bustour_nar_pasar_bb' },
      { x: 52.5, z: -24.0, comment: 'Keren! Kita melintas di bawah Bando LED Flyover Taman Timur!', voiceId: 'bustour_nar_flyover_east' },
      { x: 52.5, z: -48.0 },
      { x: 47.5, z: -52.5, comment: 'Belok kiri menuju Jalan Utama Utara!', voiceId: 'bustour_nar_north_ave' },
      { x: 8.0, z: -52.5, comment: 'Di kanan ada jalur menuju Bukit & Kebun Binatang!', voiceId: 'bustour_nar_bukit_zoo' },
      { x: -24.0, z: -52.5, comment: 'Di kanan ada Little Avery School & Giant Videotron Barat!', voiceId: 'bustour_nar_school_vid' },
      { x: -44.0, z: -52.5 },
      { x: -47.5, z: -47.5 },
      { x: -46.2, z: -26.0, comment: 'Kembali di Halte Alun-Alun Barat! Terima kasih sudah naik bus!' },
    ],
  },
};

const PASAR_BOOTH = { x: 69.5, z: 7.5, yaw: Math.PI }; // Faces -Z toward Pasar Kios street (z=0), clear of streetlamp!
const MALL_BOOTH = { x: 85.5, z: 101.2, yaw: Math.PI }; // Faces -Z toward Mall road (z=93)

interface TreatDef {
  id: string;
  name: string;
  emoji: string;
  x: number;
  z: number;
  color: number;
}

const TREATS: readonly TreatDef[] = [
  { id: 'bakpao', name: 'Bakpao Hangat', emoji: '🥟', x: 78.0, z: 2.5, color: 0xffd43b },
  { id: 'buah', name: 'Buah Segar Bukit', emoji: '🍊', x: 93.0, z: 2.5, color: 0xff922b },
  { id: 'kue', name: 'Kue Pelangi', emoji: '🧁', x: 105.0, z: -2.5, color: 0xf06595 },
];

// =============================================================================================================================
// 3D Procedural Props (Booths, Rooftop Marquee, Glowing Culinary Collectibles)
// =============================================================================================================================

function makeBannerTexture(title: string, subtitle: string, bgTop: string, bgBot: string, border: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 144;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createLinearGradient(0, 0, 0, c.height);
    grad.addColorStop(0, bgTop);
    grad.addColorStop(1, bgBot);
    g.fillStyle = grad;
    g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = border;
    g.lineWidth = 12;
    g.strokeRect(8, 8, c.width - 16, c.height - 16);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '900 44px "Arial Rounded MT Bold", "Nunito", system-ui, sans-serif';
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillText(title, c.width / 2 + 2, 58);
    g.fillStyle = '#ffffff';
    g.fillText(title, c.width / 2, 55);
    g.font = '800 24px "Arial Rounded MT Bold", "Nunito", system-ui, sans-serif';
    g.fillStyle = border;
    g.fillText(subtitle, c.width / 2, 106);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Build a cheerful Astro-Bot-style striped kuliner festival stall (pure visual decoration, zero static colliders). */
function buildKulinerBoothGeo(
  stripeA: number,
  stripeB: number,
  accent: number,
  x: number,
  z: number,
  yaw: number,
): THREE.BufferGeometry {
  const parts: Part[] = [
    // Warm cream deck pad
    { g: box(3.4, 0.12, 2.0), c: 0xede0c8, p: [0, 0.06, 0] },
    // Wooden counter + rounded overhang lip
    { g: box(2.8, 0.96, 0.96), c: 0xc58d58, p: [0, 0.56, 0.20] },
    { g: box(2.96, 0.10, 1.12), c: 0xf4e4c9, p: [0, 1.07, 0.20] },
    // Accent front apron stripe
    { g: box(2.6, 0.22, 0.06), c: accent, p: [0, 0.72, 0.70] },
    // 4 crisp painted wooden awning posts
    { g: cyl(0.065, 0.075, 2.45, 7), c: 0x2f435a, p: [-1.42, 1.32, -0.58] },
    { g: cyl(0.065, 0.075, 2.45, 7), c: 0x2f435a, p: [1.42, 1.32, -0.58] },
    { g: cyl(0.065, 0.075, 2.40, 7), c: 0x2f435a, p: [-1.42, 1.30, 0.62] },
    { g: cyl(0.065, 0.075, 2.40, 7), c: 0x2f435a, p: [1.42, 1.30, 0.62] },
    // Decorative food display on counter: steaming bamboo baskets, fruit bowl, rainbow cupcakes
    { g: cyl(0.24, 0.22, 0.16, 8), c: 0xd9a05b, p: [-0.85, 1.20, 0.22] },
    { g: sph(0.11, 7, 5), c: 0xfff8e6, p: [-0.93, 1.32, 0.20], s: [1, 0.78, 1] },
    { g: sph(0.11, 7, 5), c: 0xfff8e6, p: [-0.77, 1.32, 0.24], s: [1, 0.78, 1] },
    { g: cyl(0.24, 0.18, 0.14, 8), c: 0x4ca6a8, p: [0.0, 1.19, 0.24] },
    { g: sph(0.11, 7, 5), c: 0xff7a18, p: [-0.08, 1.30, 0.22] },
    { g: sph(0.11, 7, 5), c: 0xe8453c, p: [0.09, 1.30, 0.24] },
    { g: sph(0.10, 7, 5), c: 0x69db7c, p: [0.0, 1.36, 0.20] },
    { g: cyl(0.26, 0.26, 0.10, 8), c: 0xffd43b, p: [0.85, 1.17, 0.22] },
    { g: sph(0.12, 7, 5), c: 0xf06595, p: [0.78, 1.29, 0.22] },
    { g: sph(0.12, 7, 5), c: 0x63e6be, p: [0.94, 1.29, 0.22] },
    // Festive corner balloon bunch on +X side
    { g: cyl(0.015, 0.015, 1.25, 4), c: 0xffffff, p: [1.56, 2.95, 0.55] },
    { g: sph(0.26, 8, 6), c: stripeA, p: [1.56, 3.68, 0.55], s: [1, 1.15, 1] },
    { g: sph(0.24, 8, 6), c: accent, p: [1.82, 3.48, 0.48], s: [1, 1.15, 1] },
    { g: sph(0.22, 8, 6), c: 0x4dabf7, p: [1.34, 3.52, 0.68], s: [1, 1.15, 1] },
  ];

  // Striped sloped festival canopy roof
  for (let i = 0; i < 8; i++) {
    const sx = -1.40 + i * 0.40;
    const col = i % 2 === 0 ? stripeA : stripeB;
    parts.push(
      { g: box(0.40, 0.10, 1.95), c: col, p: [sx, 2.58, 0.08], r: [0.16, 0, 0] },
      { g: sph(0.16, 6, 4), c: col, p: [sx, 2.38, 1.00], s: [1.2, 0.72, 0.6] },
    );
  }
  const geo = merge(parts);
  geo.rotateY(yaw);
  geo.translate(x, groundY(x, z), z);
  return geo;
}

/** Build a big, colorful, impossible-to-miss 3D culinary treat prop for kids! */
function buildTreatMesh(treat: TreatDef, lit: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const parts: Part[] = [];
  if (treat.id === 'bakpao') {
    // Bamboo steamer basket + 3 cute fluffy cream bakpao buns!
    parts.push(
      { g: cyl(0.56, 0.50, 0.24, 10), c: 0xd9a05b, p: [0, 0.0, 0] },
      { g: cyl(0.58, 0.58, 0.06, 10), c: 0xb67b3a, p: [0, 0.12, 0] },
      { g: sph(0.24, 10, 7), c: 0xfff8e6, p: [-0.20, 0.26, 0.10], s: [1.05, 0.80, 1.05] },
      { g: sph(0.24, 10, 7), c: 0xfff8e6, p: [0.22, 0.26, 0.08], s: [1.05, 0.80, 1.05] },
      { g: sph(0.26, 10, 7), c: 0xfff4d4, p: [0.0, 0.34, -0.14], s: [1.05, 0.82, 1.05] },
      // Tiny cheerful pink stamp dot on top of each bakpao
      { g: sph(0.06, 6, 4), c: 0xf06595, p: [0.0, 0.54, -0.14] },
    );
  } else if (treat.id === 'buah') {
    // Cheerful wicker basket brimming with glossy bright oranges, red apples & green melons!
    parts.push(
      { g: cyl(0.52, 0.38, 0.34, 10), c: 0xc58d58, p: [0, 0.0, 0] },
      { g: sph(0.22, 9, 7), c: 0xff922b, p: [-0.18, 0.26, 0.12] },
      { g: sph(0.22, 9, 7), c: 0xe8453c, p: [0.20, 0.26, 0.10] },
      { g: sph(0.22, 9, 7), c: 0x69db7c, p: [0.0, 0.28, -0.16] },
      { g: sph(0.20, 9, 7), c: 0xffd43b, p: [0.02, 0.42, 0.04] },
      { g: box(0.24, 0.06, 0.12), c: 0x2f9e44, p: [0.16, 0.58, 0.04], r: [0, 0, 0.35] },
    );
  } else {
    // Festive 3-tier rainbow cupcake / cake!
    parts.push(
      { g: cyl(0.48, 0.48, 0.10, 10), c: 0xffffff, p: [0, -0.06, 0] },
      { g: cyl(0.42, 0.42, 0.22, 10), c: 0xf06595, p: [0, 0.10, 0] },
      { g: cyl(0.34, 0.34, 0.20, 10), c: 0x63e6be, p: [0, 0.30, 0] },
      { g: cyl(0.24, 0.24, 0.18, 10), c: 0xffd43b, p: [0, 0.48, 0] },
      { g: sph(0.11, 8, 6), c: 0xe03131, p: [0, 0.64, 0] },
    );
  }
  const mesh = new THREE.Mesh(merge(parts), lit);
  mesh.castShadow = true;
  g.add(mesh);

  // Soft glowing ground halo ring so kids spot it instantly from afar!
  const ringGeo = new THREE.RingGeometry(0.68, 0.92, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: treat.color,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.78,
    toneMapped: false,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = -0.82;
  g.add(ring);

  return g;
}

/**
 * Build a cheerful Astro-Bot-style 3D sightseeing bus interior cabin (shown ONLY in `window_left` / `window_right` modes).
 * Matches `bus_city` dimensions (`w=2.26`, sill `y=1.24`, window top `y=2.26`, pillars at `z=-2.05,-0.65,0.75,2.10`) so
 * Glen's view feels authentically framed inside a real tourist bus looking out the wide panoramic window!
 */
function buildBusCabinInterior(lit: THREE.Material): THREE.Group {
  const cabin = new THREE.Group();
  cabin.visible = false;
  const parts: Part[] = [
    // Warm wooden-plank cabin floor & curved cream ceiling
    { g: box(2.20, 0.08, 6.40), c: 0x8b6b4a, p: [0, 0.48, 0] },
    { g: box(2.24, 0.12, 6.50), c: 0xf6f1e6, p: [0, 2.52, 0] },
    // Lower side wall panels & inviting warm-cream windowsills on both sides (x = ±1.08)
    { g: box(0.08, 0.74, 6.40), c: 0x26749e, p: [1.10, 0.87, 0] },
    { g: box(0.08, 0.74, 6.40), c: 0x26749e, p: [-1.10, 0.87, 0] },
    { g: box(0.16, 0.10, 6.40), c: 0xf8e7c2, p: [1.05, 1.30, 0] },
    { g: box(0.16, 0.10, 6.40), c: 0xf8e7c2, p: [-1.05, 1.30, 0] },
    // Upper side valance above panoramic windows
    { g: box(0.14, 0.24, 6.40), c: 0x1e5c82, p: [1.07, 2.38, 0] },
    { g: box(0.14, 0.24, 6.40), c: 0x1e5c82, p: [-1.07, 2.38, 0] },
    // Dark sleek window frame trim top & bottom
    { g: box(0.05, 0.04, 6.40), c: 0x243042, p: [1.11, 2.25, 0] },
    { g: box(0.05, 0.04, 6.40), c: 0x243042, p: [-1.11, 2.25, 0] },
    // Front & rear cabin bulkheads (leaving front windshield open above y=1.24)
    { g: box(2.22, 0.80, 0.14), c: 0x26354d, p: [0, 0.88, 3.16] },
    { g: box(2.22, 2.04, 0.14), c: 0x24678f, p: [0, 1.50, -3.16] },
    // Overhead yellow grab rails along both sides
    { g: cyl(0.022, 0.022, 5.8, 6), c: 0xffd43b, p: [0.68, 2.28, 0], r: [Math.PI / 2, 0, 0] },
    { g: cyl(0.022, 0.022, 5.8, 6), c: 0xffd43b, p: [-0.68, 2.28, 0], r: [Math.PI / 2, 0, 0] },
  ];

  // Sleek dark vertical window pillars placed cleanly at Glen's panoramic window frame edges (z = -1.02..+1.26)
  for (const pz of [-2.35, -1.02, 1.26, 2.55]) {
    parts.push(
      { g: box(0.08, 1.06, 0.11), c: 0x263246, p: [1.09, 1.76, pz] },
      { g: box(0.08, 1.06, 0.11), c: 0x263246, p: [-1.09, 1.76, pz] },
    );
  }

  // Cheerful hanging yellow bus hand-straps near top-left & top-right window corners (authentic bus detail, center wide open!)
  for (const sz of [-0.78, 0.98, 2.05]) {
    for (const sx of [-0.76, 0.76]) {
      parts.push(
        { g: box(0.015, 0.12, 0.020), c: 0x2a3342, p: [sx, 2.22, sz] },
        { g: box(0.020, 0.075, 0.068), c: 0xffd43b, p: [sx, 2.13, sz] },
      );
    }
  }

  // Cozy bright red-and-gold tourist bus seats along left & right rows (framing lower foreground corner naturally)
  for (const seatZ of [-1.45, 1.25, 2.25]) {
    for (const sx of [-0.66, 0.66]) {
      parts.push(
        { g: box(0.68, 0.12, 0.50), c: 0xe03131, p: [sx, 0.88, seatZ] },
        { g: box(0.66, 0.58, 0.11), c: 0xe03131, p: [sx, 1.16, seatZ - 0.22] },
        { g: box(0.56, 0.13, 0.13), c: 0xffd43b, p: [sx, 1.44, seatZ - 0.22] },
      );
    }
  }

  const mesh = new THREE.Mesh(merge(parts), lit);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  cabin.add(mesh);
  return cabin;
}

// =============================================================================================================================
// CityBusTour Runtime System
// =============================================================================================================================

interface SampledSegment {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  len: number;
  cumStart: number;
  comment?: string;
  voiceId?: string;
}

export class CityBusTour {
  private readonly root = new THREE.Group();
  private readonly busGroup = new THREE.Group();
  private readonly busExteriorGroup = new THREE.Group();
  private readonly busCabinGroup: THREE.Group;
  private readonly busBodyMesh: THREE.InstancedMesh;
  private readonly busRollAttr: THREE.InstancedBufferAttribute;
  private readonly busWrapMesh: THREE.Mesh;
  private readonly balloonGroup = new THREE.Group();
  private readonly treatMeshes: THREE.Group[] = [];
  private readonly treatTaken: boolean[] = [false, false, false];
  private readonly disposables: { dispose(): void }[] = [];

  // Animated Crowd NPCs (zero extra draw calls!)
  private readonly driverPose: PoseState = newPose(0.15);
  private readonly rinaPose: PoseState = newPose(0.55);
  private readonly raniPose: PoseState = newPose(0.85);
  private readonly driverLook = packLook(0, crowdColor(0x1c7ed6), crowdColor(0x1b2b48), crowdColor(0x2a1f18));
  private readonly rinaLook = packLook(2, crowdColor(0xf06543), crowdColor(0xffffff), crowdColor(0x3a241b));
  private readonly raniLook = packLook(1, crowdColor(0x7950f2), crowdColor(0xffd43b), crowdColor(0x2e1f18));

  // Tour state
  private step: TourStep = 'idle';
  private stop: BusStopId = 'alun';
  private riding = false;
  private busy = false;
  private activeLeg: TourLeg | null = null;
  private segs: SampledSegment[] = [];
  private legTotalLen = 0;
  private legDist = 0;
  private legLastCommentIdx = -1;

  // Live bus transform
  private busX = STOPS.alun.busX;
  private busY = 0;
  private busZ = STOPS.alun.busZ;
  private busYaw = STOPS.alun.busYaw;
  private busPitch = 0;
  private busRoll = 0;
  private t = 0;

  // Smooth multi-angle bus tour camera state (zero per-frame allocations!)
  private camMode: BusCamMode = 'chase';
  private camX = 0;
  private camY = 0;
  private camZ = 0;
  private camLookX = 0;
  private camLookY = 0;
  private camLookZ = 0;
  private camInit = false;
  private readonly camPose: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
  private readonly dummyMat = new THREE.Matrix4();
  private readonly tmpVec = new THREE.Vector3();

  // Dynamic interaction anchor (follows Pak Budi & Bus Wisata across Alun-Alun, Pasar, and Mall!)
  private readonly busInteractPos = new THREE.Vector3();

  // Compact kid-friendly HUD overlays (auto-fading so they never block gameplay or minimap!)
  private readonly hudEl: HTMLDivElement;
  private readonly hudTextEl: HTMLSpanElement;
  private hudTimer = 0;
  private hudSticky = false;
  private readonly rideBarEl: HTMLDivElement;
  private readonly rideCaptionEl: HTMLDivElement;
  private captionTimer = 0;
  private readonly camBtn: HTMLButtonElement;
  private readonly dismountBtn: HTMLButtonElement;
  private readonly onKeyDown: (e: KeyboardEvent) => void;

  constructor(
    private readonly ctx: LevelContext,
    lit: THREE.Material,
    private readonly crowd: Crowd,
    busWrapMaterial: THREE.Material,
    private readonly canOffer: () => boolean,
    private readonly beforeBoard?: () => void,
    private readonly onObjectiveChange?: (goal: { x: number; z: number } | null) => void,
  ) {
    this.root.name = 'kota-bus-tour-kuliner';
    if (ctx.save.data.city.missions.includes('tour_kuliner')) {
      this.step = 'done';
    }

    // 1. Build Hero Bus Wisata Trans Botanica (1-instance InstancedMesh matching `paintMaterial(true)` + live brand wrap!)
    const busGeo = buildModernVehicle('bus_city');
    this.busRollAttr = new THREE.InstancedBufferAttribute(new Float32Array([0]), 1);
    this.busRollAttr.setUsage(THREE.DynamicDrawUsage);
    busGeo.setAttribute('aRoll', this.busRollAttr);
    const busPaint = paintMaterial(true);
    this.busBodyMesh = new THREE.InstancedMesh(busGeo, busPaint, 1);
    this.dummyMat.identity();
    this.busBodyMesh.setMatrixAt(0, this.dummyMat);
    this.busBodyMesh.setColorAt(0, new THREE.Color(0x1fa3d6)); // Cheerful sky-turquoise Trans Botanica livery!
    this.busBodyMesh.instanceMatrix.needsUpdate = true;
    if (this.busBodyMesh.instanceColor) this.busBodyMesh.instanceColor.needsUpdate = true;
    this.busBodyMesh.castShadow = true;
    this.busBodyMesh.receiveShadow = true;
    this.busBodyMesh.frustumCulled = false;
    this.busExteriorGroup.add(this.busBodyMesh);

    // Side brand wrapping banner sharing live `CityBrands.busWrapMaterial`!
    const wrapGeo = buildBusWrapGeometry();
    this.busWrapMesh = new THREE.Mesh(wrapGeo, busWrapMaterial);
    this.busWrapMesh.receiveShadow = true;
    this.busExteriorGroup.add(this.busWrapMesh);

    // Rooftop "★ BUS WISATA ★" illuminated marquee crest
    const roofTex = makeBannerTexture('★ BUS WISATA ★', 'TRANS BOTANICA', '#1864ab', '#0f3c70', '#ffd43b');
    const roofMat = new THREE.MeshStandardMaterial({
      map: roofTex,
      emissiveMap: roofTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });
    const roofBoxGeo = new THREE.BoxGeometry(1.62, 0.44, 0.22);
    const roofBoxMat = new THREE.MeshStandardMaterial({ color: 0x1e2c44, roughness: 0.4, metalness: 0.2 });
    const roofFrame = new THREE.Mesh(roofBoxGeo, roofBoxMat);
    roofFrame.position.set(0, 2.96, 1.55);
    this.busExteriorGroup.add(roofFrame);
    const signGeo = new THREE.PlaneGeometry(1.52, 0.36);
    const frontSign = new THREE.Mesh(signGeo, roofMat);
    frontSign.position.set(0, 2.96, 1.67);
    const backSign = new THREE.Mesh(signGeo, roofMat);
    backSign.position.set(0, 2.96, 1.43);
    backSign.rotation.y = Math.PI;
    this.busExteriorGroup.add(frontSign, backSign);

    // Cheerful bobbing rooftop tour balloons at rear
    const bGeo = merge([
      { g: cyl(0.014, 0.014, 0.85, 4), c: 0xffffff, p: [0, 0.42, 0] },
      { g: sph(0.24, 8, 6), c: 0xff5a5f, p: [-0.14, 0.96, 0.04], s: [1, 1.16, 1] },
      { g: sph(0.24, 8, 6), c: 0xffd43b, p: [0.16, 1.02, -0.06], s: [1, 1.16, 1] },
      { g: sph(0.22, 8, 6), c: 0x38d9a9, p: [0.02, 0.88, -0.18], s: [1, 1.16, 1] },
    ]);
    const bMesh = new THREE.Mesh(bGeo, lit);
    this.balloonGroup.position.set(0, 2.66, -2.55);
    this.balloonGroup.add(bMesh);
    this.busExteriorGroup.add(this.balloonGroup);
    this.busGroup.add(this.busExteriorGroup);

    // Dedicated 3D cabin interior (visible ONLY in `window_left` / `window_right` camera modes!)
    this.busCabinGroup = buildBusCabinInterior(lit);
    this.busGroup.add(this.busCabinGroup);
    this.root.add(this.busGroup);
    this.disposables.push(busGeo, busPaint, wrapGeo, roofTex, roofMat, roofBoxGeo, roofBoxMat, signGeo, bGeo);
    this.busCabinGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) this.disposables.push(obj.geometry);
    });

    // 2. Build Pasar Kuliner Booth (Bu Rina) & Mall Festival Kuliner Booth (Kak Rani)
    const pasarGeo = buildKulinerBoothGeo(0xf06543, 0xfff3df, 0xffd43b, PASAR_BOOTH.x, PASAR_BOOTH.z, PASAR_BOOTH.yaw);
    const mallGeo = buildKulinerBoothGeo(0x7950f2, 0xfff3df, 0x63e6be, MALL_BOOTH.x, MALL_BOOTH.z, MALL_BOOTH.yaw);
    const boothsGeo = mergeGeometries([pasarGeo, mallGeo], false);
    pasarGeo.dispose();
    mallGeo.dispose();
    if (boothsGeo) {
      const boothsMesh = new THREE.Mesh(boothsGeo, lit);
      boothsMesh.castShadow = true;
      boothsMesh.receiveShadow = true;
      this.root.add(boothsMesh);
      this.disposables.push(boothsGeo);
    }

    // Crisp signboards above both Kuliner booths
    this.addBoothSign('★ KULINER PASAR ★', 'Dapur Bu Rina', '#f06543', '#b8321b', '#ffe066', PASAR_BOOTH);
    this.addBoothSign('★ FESTIVAL KULINER ★', 'Depan Mall Botanica', '#7048e8', '#3c1e96', '#63e6be', MALL_BOOTH);

    // 3. Build 3 glowing floating culinary collectibles along Pasar Kios street (shown during `collect` step!)
    for (const tr of TREATS) {
      const m = buildTreatMesh(tr, lit);
      m.position.set(tr.x, groundY(tr.x, tr.z) + 0.92, tr.z);
      m.visible = false;
      this.root.add(m);
      this.treatMeshes.push(m);
    }

    // Initial bus pose at Halte Alun-Alun Barat
    this.snapBusToStop('alun');

    // 4. Register Interactions:
    // (a) Pak Budi / Bus Wisata boarding interaction (dynamically moves to whichever Halte the bus is parked at!)
    ctx.interactions.add({
      position: this.busInteractPos,
      radius: 4.4,
      icon: 'talk',
      promptHeight: 2.2,
      enabled: () => !this.riding && !this.busy && this.canOffer(),
      onInteract: () => this.onTalkDriver(),
    });

    // (b) Bu Rina at Stand Kuliner Pasar
    const rinaY = groundY(PASAR_BOOTH.x, PASAR_BOOTH.z);
    ctx.interactions.add({
      position: new THREE.Vector3(PASAR_BOOTH.x, rinaY + 0.6, PASAR_BOOTH.z - 1.3),
      radius: 3.4,
      icon: 'talk',
      promptHeight: 2.1,
      enabled: () => !this.riding && !this.busy && this.canOffer(),
      onInteract: () => this.onTalkRina(),
    });

    // (c) Kak Rani at Stand Festival Kuliner Depan Mall Botanica
    const mallY = groundY(MALL_BOOTH.x, MALL_BOOTH.z);
    ctx.interactions.add({
      position: new THREE.Vector3(MALL_BOOTH.x, mallY + 0.6, MALL_BOOTH.z - 1.3),
      radius: 3.6,
      icon: 'talk',
      promptHeight: 2.1,
      enabled: () => !this.riding && !this.busy && this.canOffer(),
      onInteract: () => this.onTalkMallHost(),
    });

    // 5. Sleek, unobtrusive bottom toast (never overlaps minimap on iPhone!) + compact Ride Bar with auto-fading subtitle
    this.hudEl = document.createElement('div');
    this.hudEl.style.cssText =
      'position:fixed;bottom:max(12px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);z-index:12;pointer-events:none;background:rgba(16,30,56,0.78);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);color:#ffffff;border:1.5px solid rgba(255,212,59,0.75);padding:5px 13px;border-radius:999px;font:700 clamp(11px,1.6vw,13px) "Arial Rounded MT Bold",system-ui,sans-serif;box-shadow:0 4px 12px rgba(0,0,0,0.22);display:none;align-items:center;gap:6px;white-space:nowrap;max-width:min(70vw,360px);overflow:hidden;text-overflow:ellipsis;transition:opacity 0.35s ease;opacity:0;';
    this.hudTextEl = document.createElement('span');
    this.hudEl.appendChild(this.hudTextEl);
    ctx.ui.appendChild(this.hudEl);

    const isTouch = typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window);
    this.rideBarEl = document.createElement('div');
    this.rideBarEl.style.cssText =
      'position:fixed;bottom:max(10px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);z-index:20;display:none;flex-direction:column;align-items:center;gap:6px;max-width:min(72vw,440px);pointer-events:none;';
    this.rideCaptionEl = document.createElement('div');
    this.rideCaptionEl.style.cssText =
      'background:rgba(14,24,44,0.68);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);color:#ffffff;border:1px solid rgba(255,255,255,0.22);padding:4px 12px;border-radius:999px;font:700 clamp(11px,1.5vw,13px) "Arial Rounded MT Bold",system-ui,sans-serif;text-align:center;box-shadow:0 4px 12px rgba(0,0,0,0.20);line-height:1.3;transition:opacity 0.35s ease;opacity:0;';

    const btnRow = document.createElement('div');
    btnRow.style.cssText = 'display:flex;align-items:center;gap:8px;pointer-events:none;';

    this.camBtn = document.createElement('button');
    this.camBtn.type = 'button';
    this.camBtn.textContent = CAM_LABEL[this.camMode];
    this.camBtn.title = isTouch ? 'Ganti sudut kamera bus' : 'Ganti sudut kamera bus (C)';
    this.camBtn.style.cssText =
      'pointer-events:auto;cursor:pointer;background:rgba(20,42,78,0.84);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);color:#ffffff;border:2px solid rgba(116,192,252,0.85);padding:6px 13px;border-radius:999px;font:800 clamp(11px,1.55vw,13px) "Arial Rounded MT Bold",system-ui,sans-serif;box-shadow:0 4px 12px rgba(0,0,0,0.24);white-space:nowrap;';
    for (const ev of ['pointerdown', 'touchstart', 'mousedown']) {
      this.camBtn.addEventListener(ev, (e) => e.stopPropagation());
    }
    this.camBtn.addEventListener('click', () => this.cycleCameraMode());

    this.dismountBtn = document.createElement('button');
    this.dismountBtn.type = 'button';
    this.dismountBtn.textContent = isTouch ? 'Turun Bus' : 'Turun Bus (E)';
    this.dismountBtn.style.cssText =
      'pointer-events:auto;cursor:pointer;background:linear-gradient(180deg,#ff922b,#e8590c);color:#ffffff;border:2px solid rgba(255,243,191,0.88);padding:6px 14px;border-radius:999px;font:800 clamp(11px,1.55vw,13px) "Arial Rounded MT Bold",system-ui,sans-serif;box-shadow:0 4px 12px rgba(0,0,0,0.24);white-space:nowrap;';
    for (const ev of ['pointerdown', 'touchstart', 'mousedown']) {
      this.dismountBtn.addEventListener(ev, (e) => e.stopPropagation());
    }
    this.dismountBtn.addEventListener('click', () => this.dismountBus(false));
    btnRow.append(this.camBtn, this.dismountBtn);
    this.rideBarEl.append(this.rideCaptionEl, btnRow);
    ctx.ui.appendChild(this.rideBarEl);

    this.onKeyDown = (e: KeyboardEvent) => {
      if (!this.riding) return;
      if (e.code === 'KeyE' || e.code === 'Escape') {
        e.preventDefault();
        this.dismountBus(false);
      } else if (e.code === 'KeyC') {
        e.preventDefault();
        this.cycleCameraMode();
      }
    };
    window.addEventListener('keydown', this.onKeyDown);

    ctx.root.add(this.root);

    // Optional debug test handle (consistent with `__d3` & `__life`)
    if ((window as unknown as { __SG_TEST?: boolean }).__SG_TEST === true) {
      const w = window as unknown as { __busTour?: unknown };
      w.__busTour = {
        step: () => this.step,
        stop: () => this.stop,
        riding: () => this.riding,
        cameraMode: () => this.camMode,
        setCamera: (mode: BusCamMode) => this.setCameraMode(mode),
        busPos: () => ({ x: this.busX, y: this.busY, z: this.busZ, yaw: this.busYaw }),
        startLeg: (legId: TourLeg['id'], progress = 0) => this.debugJumpToLeg(legId, progress),
        setStep: (s: TourStep) => this.applyStep(s),
        dismount: () => this.dismountBus(false),
      };
      ctx.onDispose(() => {
        delete w.__busTour;
      });
    }

    ctx.onDispose(() => this.dispose());
  }

  private addBoothSign(
    title: string,
    sub: string,
    bgTop: string,
    bgBot: string,
    border: string,
    booth: { x: number; z: number; yaw: number },
  ): void {
    const tex = makeBannerTexture(title, sub, bgTop, bgBot, border);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.25,
      roughness: 0.35,
    });
    const geo = new THREE.PlaneGeometry(2.65, 0.74);
    const mesh = new THREE.Mesh(geo, mat);
    const gy = groundY(booth.x, booth.z);
    const sinY = Math.sin(booth.yaw);
    const cosY = Math.cos(booth.yaw);
    mesh.position.set(booth.x + sinY * 0.96, gy + 3.05, booth.z + cosY * 0.96);
    mesh.rotation.y = booth.yaw;
    this.root.add(mesh);
    this.disposables.push(tex, mat, geo);
  }

  /** Where the parked Bus Wisata is right now (for map / debug). */
  busSpot(): { x: number; z: number } {
    return { x: this.busX, z: this.busZ };
  }

  /** Point the golden objective beam, arrow, and minimap star directly to Pak Budi & Bus Wisata (used by `?tour=1`). */
  guideToStart(): void {
    const sp = STOPS[this.stop];
    this.showHud('🚌 Temui Pak Budi di Halte untuk naik Bus');
    this.setObjective(sp.driverX, sp.driverZ);
  }

  private snapBusToStop(stopId: BusStopId): void {
    this.stop = stopId;
    const sp = STOPS[stopId];
    this.busX = sp.busX;
    this.busZ = sp.busZ;
    this.busYaw = sp.busYaw;
    this.busPitch = 0;
    this.busY = roadGroundY(sp.busX, sp.busZ) + 0.015;
    this.busGroup.position.set(this.busX, this.busY, this.busZ);
    this.busGroup.rotation.set(0, this.busYaw, 0, 'YXZ');
    this.busInteractPos.set(sp.driverX, groundY(sp.driverX, sp.driverZ) + 0.6, sp.driverZ);
  }

  private applyStep(next: TourStep): void {
    this.step = next;
    for (let i = 0; i < this.treatMeshes.length; i++) {
      this.treatMeshes[i].visible = next === 'collect' && !this.treatTaken[i];
    }
    if (next === 'pasar_talk') {
      if (!this.riding) this.showHud('🥟 Temui Bu Rina di Stand Kuliner Pasar', false);
      this.setObjective(PASAR_BOOTH.x, PASAR_BOOTH.z);
    } else if (next === 'collect') {
      const got = this.treatTaken.filter(Boolean).length;
      this.showHud(`🥟 Jajanan Pasar ${got}/3`, true);
      const nextIdx = this.treatTaken.findIndex((v) => !v);
      if (nextIdx >= 0) this.setObjective(TREATS[nextIdx].x, TREATS[nextIdx].z);
    } else if (next === 'pasar_return') {
      this.showHud('🧺 Bawa 3 Jajanan ke Bu Rina', false);
      this.setObjective(PASAR_BOOTH.x, PASAR_BOOTH.z);
    } else if (next === 'deliver') {
      if (!this.riding) this.showHud('🚌 Antar Kuliner ke Depan Mall Botanica', false);
      this.setObjective(MALL_BOOTH.x, MALL_BOOTH.z);
    } else {
      this.hideHud();
      this.clearObjective();
    }
  }

  private setObjective(x: number, z: number): void {
    this.ctx.objectives.set(this.tmpVec.set(x, groundY(x, z) + 0.8, z));
    this.onObjectiveChange?.({ x, z });
  }

  private clearObjective(): void {
    this.ctx.objectives.clear();
    this.onObjectiveChange?.(null);
  }

  private showHud(text: string, sticky = false): void {
    if (this.riding) return;
    this.hudTextEl.textContent = text;
    this.hudSticky = sticky;
    this.hudTimer = sticky ? 0 : 3.6;
    this.hudEl.style.display = 'flex';
    this.hudEl.style.opacity = '1';
  }

  private hideHud(): void {
    this.hudTimer = 0;
    this.hudSticky = false;
    this.hudEl.style.opacity = '0';
    this.hudEl.style.display = 'none';
  }

  private showRideCaption(text: string): void {
    this.rideCaptionEl.textContent = text;
    this.rideCaptionEl.style.opacity = '1';
    this.captionTimer = 4.2;
  }

  // ---- Interactions ---------------------------------------------------------------------------------------------------------

  private onTalkDriver(): void {
    if (this.busy || this.riding) return;
    this.busy = true;
    const { dialog, seq } = this.ctx;
    seq.run(async () => {
      try {
        if (this.stop === 'alun') {
          if (this.step === 'idle') {
            await dialog.say(
              { id: 'bustour_driver_intro', speaker: 'supir', text: 'Halo, {nama}! Hari ini ada Festival Kuliner di depan Mall Botanica. Ayo naik Bus Wisata Trans Botanica ke Pasar untuk bantu Bu Rina!' },
              { lockControls: true },
            );
            this.applyStep('pasar_talk');
            this.boardBus('alun_to_pasar');
          } else {
            await dialog.say(
              { id: 'bustour_driver_alun_again', speaker: 'supir', text: 'Halo lagi, {nama}! Mau keliling Kota Botanica naik Bus Wisata menuju Pasar? Ayo naik!' },
              { lockControls: true },
            );
            this.boardBus('alun_to_pasar');
          }
        } else if (this.stop === 'pasar') {
          if (this.step === 'deliver') {
            await dialog.say(
              { id: 'bustour_driver_pasar_deliver', speaker: 'supir', text: 'Wah, Keranjang Kulinernya harum sekali! Ayo naik, Pak Budi antar langsung ke depan Mall Botanica lewat Bando LED!' },
              { lockControls: true },
            );
            this.boardBus('pasar_to_mall');
          } else {
            await dialog.say(
              { id: 'bustour_driver_pasar_free', speaker: 'supir', text: 'Mau lanjut naik Bus Wisata ke depan Mall Botanica, {nama}? Ayo berangkat!' },
              { lockControls: true },
            );
            this.boardBus('pasar_to_mall');
          }
        } else {
          await dialog.say(
            { id: 'bustour_driver_mall_home', speaker: 'supir', text: 'Siap menikmati tur keliling pulang lewat Flyover Taman Timur & Little Avery School menuju Alun-Alun? Ayo naik, {nama}!' },
            { lockControls: true },
          );
          this.boardBus('mall_to_alun');
        }
      } finally {
        this.busy = false;
      }
    });
  }

  private onTalkRina(): void {
    if (this.busy || this.riding) return;
    this.busy = true;
    const { dialog, seq, sfx } = this.ctx;
    seq.run(async () => {
      try {
        if (this.step === 'idle' || this.step === 'pasar_talk') {
          await dialog.say(
            { id: 'bustour_rina_intro', speaker: 'koki', text: 'Halo, {nama}! Sebentar lagi Festival Kuliner di depan Mall Botanica dimulai, tapi 3 jajanan spesialku masih di kios Pasar. Bisa tolong ambilkan Bakpao, Buah Segar, dan Kue Pelangi?' },
            { lockControls: true },
          );
          this.treatTaken.fill(false);
          sfx.bling();
          this.applyStep('collect');
        } else if (this.step === 'collect') {
          await dialog.say(
            { id: 'bustour_rina_remind', speaker: 'koki', text: 'Masih ada jajanan spesial yang berkilau di sepanjang jalan kios Pasar, {nama}. Semangat mencarinya ya!' },
            { lockControls: true },
          );
        } else if (this.step === 'pasar_return') {
          sfx.coinDone();
          await dialog.say(
            { id: 'bustour_rina_complete', speaker: 'koki', text: 'Hore, lengkap semua! Ini Keranjang Kuliner Botanica yang harum. Tolong antar ke Stand Festival di depan Mall Botanica ya — Pak Budi menunggu di Halte Pasar!' },
            { lockControls: true },
          );
          this.applyStep('deliver');
          // Bring bus to Halte Pasar Timur if player walked directly to Pasar without taking Leg 1!
          if (this.stop !== 'pasar') this.snapBusToStop('pasar');
        } else if (this.step === 'deliver') {
          await dialog.say(
            { id: 'bustour_rina_deliver_hint', speaker: 'koki', text: 'Stand Festival Kuliner ada di samping pintu depan Mall Botanica. Kamu bisa naik Bus Wisata Pak Budi di Halte Pasar!' },
            { lockControls: true },
          );
        } else {
          await dialog.say(
            { id: 'bustour_rina_replay', speaker: 'koki', text: 'Terima kasih banyak sudah membantu Festival Kuliner, {nama}! Mau main kumpulkan 3 jajanan Pasar lagi?' },
            { lockControls: true },
          );
          this.treatTaken.fill(false);
          sfx.bling();
          this.applyStep('collect');
        }
      } finally {
        this.busy = false;
      }
    });
  }

  private onTalkMallHost(): void {
    if (this.busy || this.riding) return;
    this.busy = true;
    const { dialog, seq, sfx, fx, save, quiz } = this.ctx;
    seq.run(async () => {
      try {
        if (this.step === 'deliver') {
          sfx.coinDone();
          const my = groundY(MALL_BOOTH.x, MALL_BOOTH.z);
          for (let i = 0; i < 3; i++) {
            fx.sparkles.burst(MALL_BOOTH.x + (i - 1) * 1.1, my + 2.2, MALL_BOOTH.z - 0.8, 20, 4.2, -1, { gravity: 2.6, life: 1.3, up: 1.2 });
          }
          const firstTime = !save.data.city.missions.includes('tour_kuliner');
          if (firstTime) {
            save.finishCityMission('tour_kuliner', 20);
          } else {
            save.addCoins(10);
          }
          quiz.coinsChanged();
          this.applyStep('done');
          // Park Pak Budi's bus right in front of Mall so Glen can hop on the return tour!
          if (this.stop !== 'mall') this.snapBusToStop('mall');
          await dialog.say(
            {
              id: firstTime ? 'bustour_mall_done_first' : 'bustour_mall_done_replay',
              speaker: 'koki',
              text: firstTime
                ? 'Hore!! Keranjang Kuliner Botanica sampai tepat waktu! Festival Kuliner Mall resmi dibuka! Ini hadiah 20 koin untukmu, {nama}! Pak Budi siap mengantar tur keliling pulang ke Alun-Alun!'
                : 'Wah, terima kasih banyak, {nama}! Jajanannya lezat sekali! Ini tambahan 10 koin untukmu!',
            },
            { lockControls: true },
          );
        } else {
          await dialog.say(
            { id: 'bustour_mall_welcome', speaker: 'koki', text: 'Selamat datang di Stand Festival Kuliner depan Mall Botanica, {nama}! Kunjungi Bu Rina di Pasar atau naik Bus Wisata Pak Budi di Halte Alun-Alun ya!' },
            { lockControls: true },
          );
        }
      } finally {
        this.busy = false;
      }
    });
  }

  // ---- Bus Riding Engine ----------------------------------------------------------------------------------------------------

  private cycleCameraMode(): void {
    const idx = CAM_ORDER.indexOf(this.camMode);
    this.setCameraMode(CAM_ORDER[(idx + 1) % CAM_ORDER.length]);
    this.ctx.sfx.bling();
  }

  private setCameraMode(mode: BusCamMode): void {
    this.camMode = mode;
    this.camBtn.textContent = CAM_LABEL[mode];
    const inCabin = this.riding && (mode === 'window_left' || mode === 'window_right');
    this.busExteriorGroup.visible = !inCabin;
    this.busCabinGroup.visible = inCabin;
    this.camInit = false;
    if (this.riding) this.updateChaseCamera(1);
  }

  private boardBus(legId: TourLeg['id']): void {
    this.beforeBoard?.();
    const leg = LEGS[legId];
    this.activeLeg = leg;
    this.segs = [];
    let cum = 0;
    for (let i = 0; i < leg.points.length - 1; i++) {
      const a = leg.points[i];
      const b = leg.points[i + 1];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < 0.01) continue;
      this.segs.push({ x0: a.x, z0: a.z, x1: b.x, z1: b.z, len, cumStart: cum, comment: a.comment, voiceId: a.voiceId });
      cum += len;
    }
    this.legTotalLen = cum;
    this.legDist = 0;
    this.legLastCommentIdx = -1;
    this.riding = true;
    this.camInit = false;
    const inCabin = this.camMode === 'window_left' || this.camMode === 'window_right';
    this.busExteriorGroup.visible = !inCabin;
    this.busCabinGroup.visible = inCabin;
    this.camBtn.textContent = CAM_LABEL[this.camMode];

    this.hideHud();
    this.ctx.game.setControlsEnabled(false);
    this.ctx.player.object.visible = false;
    this.ctx.sfx.bell();
    // Point the minimap star & arrow to where the Bus Wisata is heading (never a stale Lab marker!).
    if (leg.to === 'pasar') this.setObjective(PASAR_BOOTH.x, PASAR_BOOTH.z);
    else if (leg.to === 'mall') this.setObjective(MALL_BOOTH.x, MALL_BOOTH.z);
    else this.setObjective(STOPS.alun.busX, STOPS.alun.busZ);
    this.rideBarEl.style.display = 'flex';
    this.showRideCaption(leg.points[0]?.comment ?? leg.label);
    this.sampleBusPose(0);
    this.updateChaseCamera(1);
  }

  /** Test helper to jump smoothly onto a given tour leg & normalized progress (0..1) for screenshots. */
  private debugJumpToLeg(legId: TourLeg['id'], progress: number): void {
    this.boardBus(legId);
    this.legDist = Math.max(0, Math.min(1, progress)) * this.legTotalLen;
    this.camInit = false;
    this.sampleBusPose(this.legDist);
    this.updateChaseCamera(1);
  }

  private dismountBus(arrivedAtDestination: boolean): void {
    if (!this.riding) return;
    const leg = this.activeLeg;
    this.riding = false;
    this.activeLeg = null;
    this.busExteriorGroup.visible = true;
    this.busCabinGroup.visible = false;
    this.captionTimer = 0;
    this.rideCaptionEl.style.opacity = '0';
    this.rideBarEl.style.display = 'none';
    this.ctx.audio.stopVoice();
    this.ctx.cameraRig.testPose = null;
    this.ctx.player.object.visible = true;

    if (arrivedAtDestination && leg) {
      this.snapBusToStop(leg.to);
      const sp = STOPS[leg.to];
      this.ctx.player.placeAt(sp.exitX, groundY(sp.exitX, sp.exitZ), sp.exitZ, sp.exitYaw);
      this.ctx.cameraRig.snapBehind(sp.exitYaw);
      this.ctx.sfx.bling();
      this.ctx.game.setControlsEnabled(true);
      // Friendly arrival nudge with VO!
      if (leg.to === 'pasar' && this.step === 'pasar_talk') {
        void this.ctx.dialog.say({ id: 'bustour_driver_arrive_pasar', speaker: 'supir', text: 'Sudah sampai di Halte Pasar Timur! Stand Kuliner Bu Rina ada tepat di depan jalan kios Pasar!' });
      } else if (leg.to === 'mall' && this.step === 'deliver') {
        void this.ctx.dialog.say({ id: 'bustour_driver_arrive_mall', speaker: 'supir', text: 'Sampai di depan Mall Botanica! Ayo serahkan Keranjang Kuliner ke Stand Festival di samping pintu Mall!' });
      } else if (leg.to === 'alun') {
        if (this.step === 'done' || this.step === 'idle') {
          this.hideHud();
          this.clearObjective();
        }
        void this.ctx.dialog.say({ id: 'bustour_driver_arrive_alun', speaker: 'supir', text: 'Selamat datang kembali di Alun-Alun Botanica! Seru sekali tur kotanya, {nama}!' });
      }
    } else {
      // Safe immediate curbside drop-off right beside the bus!
      const sideX = this.busX + Math.cos(this.busYaw) * 3.4;
      const sideZ = this.busZ - Math.sin(this.busYaw) * 3.4;
      this.ctx.player.placeAt(sideX, groundY(sideX, sideZ), sideZ, this.busYaw);
      this.ctx.cameraRig.snapBehind(this.busYaw);
      this.ctx.game.setControlsEnabled(true);
      // Park the bus cleanly at the leg's destination stop so Pak Budi is easy to find again
      if (leg) this.snapBusToStop(leg.to);
      if (this.step === 'done' || this.step === 'idle') {
        this.hideHud();
        this.clearObjective();
      }
    }
  }

  private sampleBusPose(dist: number): void {
    if (this.segs.length === 0) return;
    let segIdx = this.segs.length - 1;
    for (let i = 0; i < this.segs.length; i++) {
      if (dist <= this.segs[i].cumStart + this.segs[i].len) {
        segIdx = i;
        break;
      }
    }
    const seg = this.segs[segIdx];
    const u = Math.max(0, Math.min(1, (dist - seg.cumStart) / Math.max(0.001, seg.len)));
    const nx = seg.x0 + (seg.x1 - seg.x0) * u;
    const nz = seg.z0 + (seg.z1 - seg.z0) * u;
    const targetYaw = Math.atan2(seg.x1 - seg.x0, seg.z1 - seg.z0);

    // Shortest-angle smooth steering across turns
    let dy = (targetYaw - this.busYaw) % (Math.PI * 2);
    if (dy > Math.PI) dy -= Math.PI * 2;
    else if (dy < -Math.PI) dy += Math.PI * 2;
    this.busYaw = this.camInit ? this.busYaw + dy * 0.14 : targetYaw;

    this.busX = nx;
    this.busZ = nz;

    // Sample front & rear axle road heights so the bus climbs Flyover Metropolitan & Flyover Taman Timur smoothly!
    const sy = Math.sin(this.busYaw);
    const cy = Math.cos(this.busYaw);
    const yF = roadGroundY(nx + sy * 2.15, nz + cy * 2.15);
    const yB = roadGroundY(nx - sy * 2.05, nz - cy * 2.05);
    const slope = (yF - yB) / 4.2;
    this.busPitch = -Math.atan(slope);
    this.busY = (yF + yB) * 0.5 + 0.02;

    this.busGroup.position.set(this.busX, this.busY, this.busZ);
    this.busGroup.rotation.set(this.busPitch, this.busYaw, 0, 'YXZ');

    // Keep player physics anchor riding gently above bus roof so ChunkStreamer & CityDressing stay loaded around the bus!
    this.ctx.player.teleport(this.busX, this.busY + 1.9, this.busZ);

    if (seg.comment && segIdx !== this.legLastCommentIdx) {
      this.legLastCommentIdx = segIdx;
      this.showRideCaption(seg.comment);
      if (seg.voiceId) void this.ctx.audio.playVoice(seg.voiceId);
    }
  }

  /** Transform a bus-local point (lx, ly, lz) into world space matching `busGroup.rotation('YXZ')`, zero allocations! */
  private busLocalPoint(lx: number, ly: number, lz: number, out: THREE.Vector3): THREE.Vector3 {
    const sy = Math.sin(this.busYaw);
    const cy = Math.cos(this.busYaw);
    const sp = Math.sin(this.busPitch);
    const cp = Math.cos(this.busPitch);
    const y1 = ly * cp - lz * sp;
    const z1 = ly * sp + lz * cp;
    return out.set(this.busX + lx * cy + z1 * sy, this.busY + y1, this.busZ - lx * sy + z1 * cy);
  }

  private updateChaseCamera(dt: number): void {
    const mode = this.camMode;
    let wantX: number;
    let wantY: number;
    let wantZ: number;
    let lookX: number;
    let lookY: number;
    let lookZ: number;

    if (mode === 'window_left' || mode === 'window_right') {
      // Inside-cabin Glen window seat view: warm sill at bottom, valance & yellow strap at top, crisp side pillars framing the city!
      const side = mode === 'window_left' ? 1 : -1;
      const swayY = Math.sin(this.t * 2.2) * 0.012;
      this.busLocalPoint(-side * 0.18, 1.74 + swayY, -0.10, this.tmpVec);
      wantX = this.tmpVec.x;
      wantY = this.tmpVec.y;
      wantZ = this.tmpVec.z;
      this.busLocalPoint(side * 15.0, 1.66 + swayY, 2.6, this.tmpVec);
      lookX = this.tmpVec.x;
      lookY = this.tmpVec.y;
      lookZ = this.tmpVec.z;
      // Rigidly locked to cabin seat so window pillars & sill never jitter relative to the viewport!
      this.camX = wantX;
      this.camY = wantY;
      this.camZ = wantZ;
      this.camLookX = lookX;
      this.camLookY = lookY;
      this.camLookZ = lookZ;
      this.camInit = true;
    } else {
      if (mode === 'panorama') {
        // Elevated scenic three-quarter sightseeing angle showing bus roof, balloons, brand wrap & city skyline!
        this.busLocalPoint(4.5, 5.2, -7.2, this.tmpVec);
        wantX = this.tmpVec.x;
        wantY = this.tmpVec.y;
        wantZ = this.tmpVec.z;
        this.busLocalPoint(-0.4, 1.9, 5.5, this.tmpVec);
        lookX = this.tmpVec.x;
        lookY = this.tmpVec.y;
        lookZ = this.tmpVec.z;
      } else {
        // Classic scenic chase view behind & above Bus Wisata
        const sy = Math.sin(this.busYaw);
        const cy = Math.cos(this.busYaw);
        wantX = this.busX - sy * 10.8;
        wantY = this.busY + 4.6;
        wantZ = this.busZ - cy * 10.8;
        lookX = this.busX + sy * 6.5;
        lookY = this.busY + 2.1;
        lookZ = this.busZ + cy * 6.5;
      }

      if (!this.camInit) {
        this.camX = wantX;
        this.camY = wantY;
        this.camZ = wantZ;
        this.camLookX = lookX;
        this.camLookY = lookY;
        this.camLookZ = lookZ;
        this.camInit = true;
      } else {
        const k = 1 - Math.exp(-5.0 * Math.min(dt, 0.1));
        this.camX += (wantX - this.camX) * k;
        this.camY += (wantY - this.camY) * k;
        this.camZ += (wantZ - this.camZ) * k;
        this.camLookX += (lookX - this.camLookX) * k;
        this.camLookY += (lookY - this.camLookY) * k;
        this.camLookZ += (lookZ - this.camLookZ) * k;
      }
    }

    this.camPose[0] = this.camX;
    this.camPose[1] = this.camY;
    this.camPose[2] = this.camZ;
    this.camPose[3] = this.camLookX;
    this.camPose[4] = this.camLookY;
    this.camPose[5] = this.camLookZ;
    this.ctx.cameraRig.testPose = this.camPose;
  }

  // ---- Per-Frame Update (Zero Allocations!) ---------------------------------------------------------------------------------

  update(dt: number): void {
    const step = Math.min(dt, 0.08);
    this.t += step;

    // Auto-fade non-sticky HUD toast & ride narration subtitle so screen stays clean!
    if (this.hudTimer > 0 && !this.hudSticky) {
      this.hudTimer -= step;
      if (this.hudTimer <= 0) {
        this.hudEl.style.opacity = '0';
        this.hudEl.style.display = 'none';
      } else if (this.hudTimer <= 0.35) {
        this.hudEl.style.opacity = '0';
      }
    }
    if (this.captionTimer > 0) {
      this.captionTimer -= step;
      if (this.captionTimer <= 0) {
        this.rideCaptionEl.style.opacity = '0';
      }
    }

    // Gentle rooftop balloon bobbing
    this.balloonGroup.position.y = 2.66 + Math.sin(this.t * 2.6) * 0.08;
    this.balloonGroup.rotation.z = Math.sin(this.t * 1.9) * 0.08;

    // Advance bus tour movement while riding at a calm, leisurely sightseeing pace (smooth start & stop easing!)
    if (this.riding && this.activeLeg) {
      const rem = Math.max(0, this.legTotalLen - this.legDist);
      const startEase = Math.min(1, this.legDist / 12);
      const endEase = Math.min(1, rem / 14);
      const cruise = 6.4;
      const speed = Math.min(3.2 + (cruise - 3.2) * startEase, 2.8 + (cruise - 2.8) * endEase);
      const move = speed * step;
      this.legDist += move;
      this.busRoll += move;
      (this.busRollAttr.array as Float32Array)[0] = this.busRoll;
      this.busRollAttr.needsUpdate = true;

      if (this.legDist >= this.legTotalLen) {
        this.sampleBusPose(this.legTotalLen);
        this.dismountBus(true);
      } else {
        this.sampleBusPose(this.legDist);
        this.updateChaseCamera(step);
      }
    }

    // Animate & check collection of the 3 glowing Pasar culinary treats
    const p = this.ctx.player.visualPosition;
    if (this.step === 'collect') {
      let collectedNow = false;
      for (let i = 0; i < TREATS.length; i++) {
        if (this.treatTaken[i]) continue;
        const m = this.treatMeshes[i];
        const tr = TREATS[i];
        const gy = groundY(tr.x, tr.z);
        m.position.y = gy + 0.92 + Math.sin(this.t * 3.0 + i * 1.4) * 0.14;
        m.rotation.y += step * 1.6;
        const dx = p.x - tr.x;
        const dz = p.z - tr.z;
        if (dx * dx + dz * dz < 2.25 * 2.25 && Math.abs(p.y - (gy + 0.9)) < 2.4) {
          this.treatTaken[i] = true;
          m.visible = false;
          collectedNow = true;
          this.ctx.sfx.coin();
          this.ctx.fx.sparkles.burst(tr.x, gy + 1.0, tr.z, 16, 2.8, tr.color, { gravity: 2.0, life: 0.75, up: 0.9 });
        }
      }
      if (collectedNow) {
        const count = this.treatTaken.filter(Boolean).length;
        if (count >= TREATS.length) {
          this.ctx.sfx.coinDone();
          this.applyStep('pasar_return');
        } else {
          this.applyStep('collect');
        }
      }
    }

    // Render animated Crowd NPCs (Pak Budi at active Halte, Bu Rina at Pasar, Kak Rani at Mall)
    if (this.crowd.ready) {
      const showR2 = 64 * 64;
      if (!this.riding) {
        const sp = STOPS[this.stop];
        const ddx = sp.driverX - p.x;
        const ddz = sp.driverZ - p.z;
        if (ddx * ddx + ddz * ddz < showR2) {
          const near = ddx * ddx + ddz * ddz < 49;
          stepPose(this.crowd, 3, this.driverPose, near ? Clip.wave : Clip.idle, step * 0.85);
          const dy = charGroundY(sp.driverX, sp.driverZ);
          const yaw = near ? Math.atan2(p.x - sp.driverX, p.z - sp.driverZ) : sp.driverYaw;
          drawPose(this.crowd, 3, this.driverLook, sp.driverX, dy, sp.driverZ, yaw, 1.03, this.driverPose);
        }
      }

      // Bu Rina warmly greeting beside Stand Kuliner Pasar (clear of counter)
      const rx = PASAR_BOOTH.x - 1.85;
      const rz = PASAR_BOOTH.z - 0.35;
      if ((rx - p.x) ** 2 + (rz - p.z) ** 2 < showR2) {
        const near = (rx - p.x) ** 2 + (rz - p.z) ** 2 < 49;
        stepPose(this.crowd, 2, this.rinaPose, near ? Clip.wave : Clip.idle, step * 0.85);
        const ry = charGroundY(rx, rz);
        const yaw = near ? Math.atan2(p.x - rx, p.z - rz) : PASAR_BOOTH.yaw;
        drawPose(this.crowd, 2, this.rinaLook, rx, ry, rz, yaw, 1.0, this.rinaPose);
      }

      // Kak Rani hosting beside Stand Festival Kuliner Depan Mall Botanica
      const mx = MALL_BOOTH.x - 1.85;
      const mz = MALL_BOOTH.z - 0.35;
      if ((mx - p.x) ** 2 + (mz - p.z) ** 2 < showR2) {
        const near = (mx - p.x) ** 2 + (mz - p.z) ** 2 < 49;
        stepPose(this.crowd, 1, this.raniPose, near ? Clip.wave : Clip.idle, step * 0.85);
        const my = charGroundY(mx, mz);
        const yaw = near ? Math.atan2(p.x - mx, p.z - mz) : MALL_BOOTH.yaw;
        drawPose(this.crowd, 1, this.raniLook, mx, my, mz, yaw, 1.0, this.raniPose);
      }
    }
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    if (this.riding) {
      this.riding = false;
      this.ctx.audio.stopVoice();
      this.ctx.cameraRig.testPose = null;
      this.ctx.player.object.visible = true;
      this.ctx.game.setControlsEnabled(true);
    }
    this.hudEl.remove();
    this.rideBarEl.remove();
    this.ctx.root.remove(this.root);
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
    for (const m of this.treatMeshes) {
      m.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (obj.material instanceof THREE.Material && obj.material !== this.busWrapMesh.material) {
            // Only dispose our own ring materials (lit is shared by KotaLevel)
            if (obj.material instanceof THREE.MeshBasicMaterial) obj.material.dispose();
          }
        }
      });
    }
    this.busBodyMesh.dispose();
  }
}
