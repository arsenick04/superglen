import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { LevelContext, TimeOfDay } from '../Level';
import { CITY_LAYOUT } from './CityData';
import { RIVER_BRIDGES } from './CityRiver';
import { groundY } from './CityTerrain';
import { pickHalteSpots } from './StorybookFurniture';

/**
 * KOTA BOTANICA — Sistem Slot Brand & Media Kota (`CityBrands.ts`).
 *
 * Menyediakan 9 slot penempatan brand ramah anak & non-intrusif di seluruh kota:
 *   1. `mall_led`            — Giant LED di atap depan Mall Botanica (13.4 × 4.6 m)
 *   2. `alun_videotron_nw`   — Giant T-Pole Videotron sudut Barat Laut Alun-Alun (7.4 × 3.7 m, 2 sisi)
 *   3. `alun_videotron_sw`   — Giant T-Pole Videotron sudut Barat Daya Alun-Alun / Bank (7.4 × 3.7 m, 2 sisi)
 *   4. `flyover_bando_east`  — Bando LED melintang di atas Flyover Taman Timur (12.8 × 2.4 m, 2 sisi)
 *   5. `flyover_bando_south` — Bando LED melintang di Jalan Utama Metropolitan / Mall (12.8 × 2.4 m, 2 sisi)
 *   6. `billboard_pasar`     — Billboard berlampu di dekat Pasar Kios Botanica (5.8 × 2.9 m, 2 sisi)
 *   7. `billboard_bank`      — Billboard berlampu di Simpang Bank & Rumah Sakit (5.8 × 2.9 m, 2 sisi)
 *   8. `halte_lightbox`      — Light-box menyala di seluruh Halte Bus Kota Botanica (1.14 × 0.80 m)
 *   9. `bus_wrap`            — Wrapping banner di kedua sisi seluruh Bus Kota Trans Botanica (3.06 × 0.62 m)
 *
 * Setiap slot dapat diganti materinya cukup lewat `public/brands/config.json` (teks/warna atau gambar PNG/JPG/WebP)
 * tanpa mengubah kode. Poster placeholder penuh warna dirender sejak frame 1 sehingga TIDAK PERNAH tampil hitam.
 */

export type BrandIcon =
  | 'milk'
  | 'lantern'
  | 'star'
  | 'bolt'
  | 'leaf'
  | 'coin'
  | 'fruit'
  | 'book'
  | 'icecream'
  | 'bus';

export interface BrandSlide {
  badge: string;
  title: string;
  subtitle: string;
  cta?: string;
  bgTop: string;
  bgBottom: string;
  accent: string;
  icon?: BrandIcon;
  /** Optional relative asset path under `public/` (e.g. `"brands/sponsor-a.jpg"`). */
  image?: string;
}

export interface BrandSlotConfig {
  label?: string;
  slides: BrandSlide[];
}

export interface BrandConfig {
  version: number;
  cycleSeconds: number;
  slots: Record<string, BrandSlotConfig>;
}

const DEFAULT_CONFIG: BrandConfig = {
  version: 1,
  cycleSeconds: 7,
  slots: {
    mall_led: {
      label: 'Giant LED Atap Mall Botanica',
      slides: [
        { badge: 'MALL BOTANICA • GIANT LED', title: 'SUSU BINTANG', subtitle: 'Kuat, Sehat & Pintar Setiap Hari!', cta: 'SLOT BRAND UTAMA', bgTop: '#1b74e4', bgBottom: '#0e3f8f', accent: '#ffd43b', icon: 'milk' },
        { badge: 'ACARA KOTA BOTANICA', title: 'FESTIVAL BARONGSAI', subtitle: 'Pentas Ceria Akhir Pekan di Alun-Alun!', cta: 'GRATIS UNTUK KELUARGA', bgTop: '#e03131', bgBottom: '#8f1522', accent: '#ffd43b', icon: 'lantern' },
        { badge: 'PUSAT BELANJA KELUARGA', title: 'MALL BOTANICA', subtitle: 'Dunia Mainan, Buku Cerita & Jajanan Lezat', cta: 'BUKA SETIAP HARI', bgTop: '#7048e8', bgBottom: '#3b1d8f', accent: '#63e6be', icon: 'star' },
      ],
    },
    alun_videotron_nw: {
      label: 'Giant Videotron Alun-Alun Barat Laut',
      slides: [
        { badge: 'GIANT VIDEOTRON • ALUN-ALUN', title: 'SEPATU KILAT', subtitle: 'Lari & Lompat Makin Lincah!', cta: 'SLOT SPONSOR UTAMA', bgTop: '#ff7a18', bgBottom: '#c93b1a', accent: '#ffe066', icon: 'bolt' },
        { badge: 'KAMPANYE RAMAH ANAK', title: 'KOTA BOTANICA', subtitle: 'Kota Bersih, Hijau & Ceria Bersama!', cta: 'JAGA KEBERSIHAN', bgTop: '#12b886', bgBottom: '#086655', accent: '#ffe066', icon: 'leaf' },
        { badge: 'MEDIA KOTA BOTANICA', title: 'RUANG SPONSOR', subtitle: 'Tampilkan Brand Ramah Keluarga di Sini!', cta: 'SLOT VIDEOTRON BARAT', bgTop: '#4263eb', bgBottom: '#1f2e8f', accent: '#66d9e8', icon: 'star' },
      ],
    },
    alun_videotron_sw: {
      label: 'Giant Videotron Simpang Bank & RS',
      slides: [
        { badge: 'GIANT VIDEOTRON • SIMPANG BANK', title: 'TABUNGAN CILIK', subtitle: 'Ayo Rajin Menabung di Bank Botanica!', cta: 'SLOT BRAND PERBANKAN', bgTop: '#0ca678', bgBottom: '#0b5269', accent: '#ffd43b', icon: 'coin' },
        { badge: 'SEGAR SETIAP PAGI', title: 'VITAMIN BUAH', subtitle: 'Energi Alami dari Kebun Bukit Botanica!', cta: '100% BUAH SEGAR', bgTop: '#f59f00', bgBottom: '#d9480f', accent: '#fff3bf', icon: 'fruit' },
        { badge: 'MEDIA KOTA BOTANICA', title: 'RUANG SPONSOR', subtitle: 'Lokasi Strategis Simpang Metropolitan', cta: 'SLOT VIDEOTRON SELATAN', bgTop: '#ae3ec9', bgBottom: '#5f1d7a', accent: '#ffd43b', icon: 'star' },
      ],
    },
    flyover_bando_east: {
      label: 'Bando LED Flyover Taman Timur',
      slides: [
        { badge: 'BANDO FLYOVER TIMUR', title: 'JUS BUAH BUKIT', subtitle: '100% Segar Alami • Slot Bando Jembatan Layang', cta: 'SEGAR & SEHAT', bgTop: '#2f9e44', bgBottom: '#1b5e2e', accent: '#ffe066', icon: 'fruit' },
        { badge: 'INFO KOTA BOTANICA', title: 'SELAMAT DATANG DI ALUN-ALUN', subtitle: 'Patuhi Lampu Lalu Lintas & Sayangi Hewan!', cta: 'KOTA RAMAH ANAK', bgTop: '#1c7ed6', bgBottom: '#10457d', accent: '#ffd43b', icon: 'star' },
      ],
    },
    flyover_bando_south: {
      label: 'Bando LED Flyover Metropolitan',
      slides: [
        { badge: 'BANDO FLYOVER METROPOLITAN', title: 'SEPEDA CERIA', subtitle: 'Ayo Gowes Sehat Keliling Kota Botanica!', cta: 'SLOT BANDO SELATAN', bgTop: '#1098ad', bgBottom: '#0b4f6c', accent: '#ffe066', icon: 'bolt' },
        { badge: 'WISATA PULAU BOTANICA', title: 'PANTAI & KEBUN BINATANG', subtitle: 'Jelajahi Keindahan Pulau Bersama Superglen!', cta: 'AYO BERPETUALANG', bgTop: '#f76707', bgBottom: '#b03212', accent: '#fff3bf', icon: 'lantern' },
      ],
    },
    billboard_pasar: {
      label: 'Billboard Dekat Pasar Kios Botanica',
      slides: [
        { badge: 'BILLBOARD PASAR BOTANICA', title: 'BAKPAO & BUAH SEGAR', subtitle: 'Hangat, Manis & Lezat Setiap Pagi!', cta: 'SLOT BILLBOARD PASAR', bgTop: '#f06543', bgBottom: '#b03018', accent: '#ffe066', icon: 'fruit' },
        { badge: 'SARAPAN KELUARGA', title: 'ROTI MENTEGA CERIA', subtitle: 'Lembut & Bergizi Sebelum Berangkat Sekolah!', cta: 'ENAK & BERGIZI', bgTop: '#e67700', bgBottom: '#9c4200', accent: '#fff3bf', icon: 'milk' },
      ],
    },
    billboard_bank: {
      label: 'Billboard Simpang Bank & Rumah Sakit',
      slides: [
        { badge: 'BILLBOARD SIMPANG BANK', title: 'BUKU PINTAR SD', subtitle: 'Belajar Membaca & Berhitung Makin Seru!', cta: 'SLOT BRAND EDUKASI', bgTop: '#5c7cfa', bgBottom: '#3142a8', accent: '#ffd43b', icon: 'book' },
        { badge: 'KESEHATAN KELUARGA', title: 'KLINIK GIGI CERIA', subtitle: 'Sikat Gigi Pagi & Malam Biar Senyum Sehat!', cta: 'SENYUM BERSINAR', bgTop: '#15aabf', bgBottom: '#0c5c75', accent: '#ffe066', icon: 'star' },
      ],
    },
    halte_lightbox: {
      label: 'Light-Box Halte Bus Kota Botanica',
      slides: [
        { badge: 'LIGHT-BOX HALTE', title: 'ES KRIM PELANGI', subtitle: 'Manis & Segar di Kota Botanica!', cta: 'SLOT HALTE BUS', bgTop: '#e64980', bgBottom: '#8f1f52', accent: '#ffe066', icon: 'icecream' },
        { badge: 'TRANS BOTANICA', title: 'NAIK BUS KOTA', subtitle: 'Nyaman, Aman & Ramah Lingkungan!', cta: 'HALTE RESMI', bgTop: '#228be6', bgBottom: '#134e8a', accent: '#63e6be', icon: 'bus' },
      ],
    },
    bus_wrap: {
      label: 'Wrapping Sisi Bus Kota Trans Botanica',
      slides: [
        { badge: 'TRANS BOTANICA • SLOT BUS', title: 'SUSU BINTANG', subtitle: 'Jelajahi Kota Bersama Superglen!', cta: 'SEHAT & KUAT', bgTop: '#1b74e4', bgBottom: '#0e3f8f', accent: '#ffd43b', icon: 'bus' },
      ],
    },
  },
};

// Palette matching Astro Bot / Storybook Botanica architecture (sleek rounded navy/slate + warm cream + gold)
const FRAME_NAVY = 0x263248;
const FRAME_SLATE = 0x3b4a63;
const FRAME_DARK = 0x1b2434;
const PLINTH_CREAM = 0xebe0cb;
const TRIM_GOLD = 0xf6c445;
const TRIM_TEAL = 0x4ca6a8;
const LAMP_GLOW = 0xfff3c4;

const _col = new THREE.Color();
const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();

function prepGeo(
  raw: THREE.BufferGeometry,
  hex: number,
  pos: [number, number, number],
  rot: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1],
): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw;
  if (g !== raw) raw.dispose();
  if (g.hasAttribute('uv')) g.deleteAttribute('uv');
  _euler.set(rot[0], rot[1], rot[2], 'YXZ');
  _quat.setFromEuler(_euler);
  _pos.set(pos[0], pos[1], pos[2]);
  _scale.set(scale[0], scale[1], scale[2]);
  _mat4.compose(_pos, _quat, _scale);
  g.applyMatrix4(_mat4);
  if (!g.hasAttribute('normal')) g.computeVertexNormals();

  _col.setHex(hex);
  const count = g.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = _col.r;
    colors[i * 3 + 1] = _col.g;
    colors[i * 3 + 2] = _col.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

/** Transform a local geometry part by a parent world placement (x, y, z, yaw). */
function addLocalPart(
  out: THREE.BufferGeometry[],
  raw: THREE.BufferGeometry,
  hex: number,
  parent: { x: number; y: number; z: number; yaw: number },
  localPos: [number, number, number],
  localRot: [number, number, number] = [0, 0, 0],
): void {
  const g = prepGeo(raw, hex, localPos, localRot);
  _euler.set(0, parent.yaw, 0, 'YXZ');
  _quat.setFromEuler(_euler);
  _pos.set(parent.x, parent.y, parent.z);
  _scale.set(1, 1, 1);
  _mat4.compose(_pos, _quat, _scale);
  g.applyMatrix4(_mat4);
  out.push(g);
}

// =============================================================================================================================
// High-Craft Canvas2D Poster & LED Artwork Renderer (Zero Black Frames!)
// =============================================================================================================================

function drawRoundedRect(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  g.beginPath();
  g.moveTo(x + rr, y);
  g.lineTo(x + w - rr, y);
  g.quadraticCurveTo(x + w, y, x + w, y + rr);
  g.lineTo(x + w, y + h - rr);
  g.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  g.lineTo(x + rr, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - rr);
  g.lineTo(x, y + rr);
  g.quadraticCurveTo(x, y, x + rr, y);
  g.closePath();
}

function drawStarPath(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points = 5,
): void {
  g.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.closePath();
}

function drawBrandIcon(
  g: CanvasRenderingContext2D,
  icon: BrandIcon,
  cx: number,
  cy: number,
  r: number,
  accent: string,
): void {
  g.save();
  g.translate(cx, cy);

  // Soft glowing medallion backdrop
  const halo = g.createRadialGradient(0, 0, r * 0.15, 0, 0, r * 1.15);
  halo.addColorStop(0, 'rgba(255,255,255,0.34)');
  halo.addColorStop(0.75, 'rgba(255,255,255,0.16)');
  halo.addColorStop(1, 'rgba(255,255,255,0.0)');
  g.fillStyle = halo;
  g.beginPath();
  g.arc(0, 0, r * 1.15, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = 'rgba(255,255,255,0.94)';
  g.beginPath();
  g.arc(0, 0, r * 0.86, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = Math.max(4, r * 0.08);
  g.strokeStyle = accent;
  g.stroke();

  const s = r * 0.56;
  switch (icon) {
    case 'milk': {
      // Cute milk carton with golden star
      g.fillStyle = '#339af0';
      drawRoundedRect(g, -s * 0.62, -s * 0.45, s * 1.24, s * 1.32, s * 0.16);
      g.fill();
      g.fillStyle = '#ffffff';
      drawRoundedRect(g, -s * 0.52, -s * 0.12, s * 1.04, s * 0.72, s * 0.1);
      g.fill();
      // Roof fold
      g.fillStyle = '#1c7ed6';
      g.beginPath();
      g.moveTo(-s * 0.62, -s * 0.45);
      g.lineTo(-s * 0.25, -s * 0.86);
      g.lineTo(s * 0.25, -s * 0.86);
      g.lineTo(s * 0.62, -s * 0.45);
      g.closePath();
      g.fill();
      // Star badge
      g.fillStyle = '#ffd43b';
      drawStarPath(g, 0, s * 0.22, s * 0.30, s * 0.13);
      g.fill();
      break;
    }
    case 'lantern': {
      // Festive Barongsai lantern
      g.fillStyle = '#e03131';
      g.beginPath();
      g.ellipse(0, 0, s * 0.76, s * 0.62, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#ffd43b';
      g.lineWidth = Math.max(3, s * 0.09);
      g.beginPath();
      g.ellipse(0, 0, s * 0.38, s * 0.62, 0, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = '#ffd43b';
      drawRoundedRect(g, -s * 0.34, -s * 0.76, s * 0.68, s * 0.20, s * 0.06);
      g.fill();
      drawRoundedRect(g, -s * 0.30, s * 0.56, s * 0.60, s * 0.18, s * 0.06);
      g.fill();
      g.fillRect(-s * 0.06, s * 0.74, s * 0.12, s * 0.26);
      break;
    }
    case 'bolt': {
      // Energetic lightning bolt
      g.fillStyle = '#ff922b';
      g.beginPath();
      g.moveTo(s * 0.18, -s * 0.85);
      g.lineTo(-s * 0.55, s * 0.08);
      g.lineTo(-s * 0.02, s * 0.08);
      g.lineTo(-s * 0.22, s * 0.88);
      g.lineTo(s * 0.58, -s * 0.12);
      g.lineTo(s * 0.05, -s * 0.12);
      g.closePath();
      g.fill();
      g.strokeStyle = '#d9480f';
      g.lineWidth = Math.max(3, s * 0.07);
      g.stroke();
      break;
    }
    case 'leaf': {
      // Twin vibrant green Botanica leaves
      g.fillStyle = '#20c997';
      g.beginPath();
      g.ellipse(-s * 0.24, -s * 0.05, s * 0.48, s * 0.28, -0.65, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#2f9e44';
      g.beginPath();
      g.ellipse(s * 0.26, s * 0.08, s * 0.50, s * 0.28, 0.55, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#ffffff';
      g.lineWidth = Math.max(3, s * 0.08);
      g.beginPath();
      g.moveTo(0, s * 0.65);
      g.lineTo(0, -s * 0.25);
      g.stroke();
      break;
    }
    case 'coin': {
      // Golden savings star coin
      g.fillStyle = '#fcc419';
      g.beginPath();
      g.arc(0, 0, s * 0.78, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = Math.max(4, s * 0.10);
      g.strokeStyle = '#e67700';
      g.stroke();
      g.fillStyle = '#fff3bf';
      drawStarPath(g, 0, 0, s * 0.44, s * 0.20);
      g.fill();
      break;
    }
    case 'fruit': {
      // Cheerful sunny orange / apple with green leaf
      g.fillStyle = '#ff6b35';
      g.beginPath();
      g.arc(0, s * 0.14, s * 0.68, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.beginPath();
      g.ellipse(-s * 0.24, -s * 0.10, s * 0.18, s * 0.10, -0.5, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#2f9e44';
      g.beginPath();
      g.ellipse(s * 0.26, -s * 0.60, s * 0.34, s * 0.16, -0.35, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#795026';
      g.lineWidth = Math.max(4, s * 0.10);
      g.beginPath();
      g.moveTo(0, -s * 0.50);
      g.lineTo(-s * 0.06, -s * 0.80);
      g.stroke();
      break;
    }
    case 'book': {
      // Open colorful storybook
      g.fillStyle = '#4c6ef5';
      drawRoundedRect(g, -s * 0.78, -s * 0.46, s * 0.74, s * 1.02, s * 0.12);
      g.fill();
      g.fillStyle = '#364fc7';
      drawRoundedRect(g, s * 0.04, -s * 0.46, s * 0.74, s * 1.02, s * 0.12);
      g.fill();
      g.fillStyle = '#ffffff';
      drawRoundedRect(g, -s * 0.68, -s * 0.36, s * 0.58, s * 0.82, s * 0.08);
      g.fill();
      drawRoundedRect(g, s * 0.10, -s * 0.36, s * 0.58, s * 0.82, s * 0.08);
      g.fill();
      g.fillStyle = '#ffd43b';
      drawStarPath(g, s * 0.39, s * 0.05, s * 0.22, s * 0.10);
      g.fill();
      break;
    }
    case 'icecream': {
      // Cute rainbow scoop ice cream cone
      g.fillStyle = '#f59f00';
      g.beginPath();
      g.moveTo(-s * 0.42, s * 0.05);
      g.lineTo(s * 0.42, s * 0.05);
      g.lineTo(0, s * 0.88);
      g.closePath();
      g.fill();
      g.fillStyle = '#f06595';
      g.beginPath();
      g.arc(-s * 0.22, -s * 0.12, s * 0.36, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#63e6be';
      g.beginPath();
      g.arc(s * 0.22, -s * 0.12, s * 0.36, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffd43b';
      g.beginPath();
      g.arc(0, -s * 0.44, s * 0.36, 0, Math.PI * 2);
      g.fill();
      break;
    }
    case 'bus': {
      // Cute modern Trans Botanica bus silhouette
      g.fillStyle = '#1c7ed6';
      drawRoundedRect(g, -s * 0.84, -s * 0.44, s * 1.68, s * 0.90, s * 0.20);
      g.fill();
      g.fillStyle = '#d0ebff';
      drawRoundedRect(g, -s * 0.68, -s * 0.30, s * 1.36, s * 0.38, s * 0.08);
      g.fill();
      g.fillStyle = '#ffd43b';
      g.fillRect(-s * 0.82, s * 0.16, s * 1.64, s * 0.12);
      g.fillStyle = '#263248';
      g.beginPath();
      g.arc(-s * 0.46, s * 0.48, s * 0.20, 0, Math.PI * 2);
      g.arc(s * 0.46, s * 0.48, s * 0.20, 0, Math.PI * 2);
      g.fill();
      break;
    }
    case 'star':
    default: {
      g.fillStyle = '#fab005';
      drawStarPath(g, 0, 0, s * 0.78, s * 0.36);
      g.fill();
      g.fillStyle = '#fff3bf';
      drawStarPath(g, 0, 0, s * 0.44, s * 0.20);
      g.fill();
      break;
    }
  }

  g.restore();
}

/** Fit bold text cleanly into `maxWidth` without ever clipping off the billboard edge. */
function drawFittedText(
  g: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  baseSize: number,
  weight: string,
  align: CanvasTextAlign = 'left',
): void {
  const family = '"Arial Rounded MT Bold", "Nunito", "Segoe UI", system-ui, -apple-system, sans-serif';
  let size = baseSize;
  g.font = `${weight} ${size}px ${family}`;
  const measured = g.measureText(text).width;
  if (measured > maxWidth && measured > 0) {
    size = Math.max(16, Math.floor((baseSize * maxWidth) / measured));
    g.font = `${weight} ${size}px ${family}`;
  }
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(8, 16, 32, 0.36)';
  g.fillText(text, x + 3, y + 4);
  g.fillStyle = '#ffffff';
  g.fillText(text, x, y);
}

function renderSlideToCanvas(
  canvas: HTMLCanvasElement,
  slide: BrandSlide,
  slideIndex: number,
  slideCount: number,
  isLed: boolean,
  loadedImage?: HTMLImageElement | null,
): void {
  const w = canvas.width;
  const h = canvas.height;
  const g = canvas.getContext('2d');
  if (!g) return;

  g.clearRect(0, 0, w, h);

  // If an external brand image is provided & loaded, render it full-bleed (cover fit) cleanly!
  if (loadedImage && loadedImage.naturalWidth > 0 && loadedImage.naturalHeight > 0) {
    const imgRatio = loadedImage.naturalWidth / loadedImage.naturalHeight;
    const cvsRatio = w / h;
    let sw = loadedImage.naturalWidth;
    let sh = loadedImage.naturalHeight;
    let sx = 0;
    let sy = 0;
    if (imgRatio > cvsRatio) {
      sw = sh * cvsRatio;
      sx = (loadedImage.naturalWidth - sw) * 0.5;
    } else {
      sh = sw / cvsRatio;
      sy = (loadedImage.naturalHeight - sh) * 0.5;
    }
    g.drawImage(loadedImage, sx, sy, sw, sh, 0, 0, w, h);
    drawLedOverlay(g, w, h, slideIndex, slideCount, isLed, slide.accent || '#ffd43b');
    return;
  }

  // Vibrant Astro Bot / modern-city placeholder poster layout
  const bg = g.createLinearGradient(0, 0, w * 0.85, h);
  bg.addColorStop(0, slide.bgTop || '#1b74e4');
  bg.addColorStop(1, slide.bgBottom || '#0e3f8f');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  // Decorative soft sunlit circles & diagonal ribbon sheen
  g.save();
  g.fillStyle = 'rgba(255, 255, 255, 0.08)';
  g.beginPath();
  g.arc(w * 0.86, h * 0.16, h * 0.62, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(w * 0.14, h * 0.92, h * 0.52, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = 'rgba(255, 255, 255, 0.06)';
  g.beginPath();
  g.moveTo(w * 0.58, 0);
  g.lineTo(w * 0.76, 0);
  g.lineTo(w * 0.54, h);
  g.lineTo(w * 0.36, h);
  g.closePath();
  g.fill();
  g.restore();

  // Playful floating star sparkles
  g.fillStyle = slide.accent || '#ffd43b';
  drawStarPath(g, w * 0.92, h * 0.22, h * 0.055, h * 0.022);
  g.fill();
  g.globalAlpha = 0.65;
  drawStarPath(g, w * 0.85, h * 0.78, h * 0.04, h * 0.017);
  g.fill();
  g.globalAlpha = 1;

  const ultraWide = w / h >= 3.0; // Bando LED & Bus Wrap (4:1)
  const compact = w / h <= 1.5;   // Halte Light-Box (4:3)
  const accent = slide.accent || '#ffd43b';

  if (compact) {
    // Vertical stacked poster layout (Halte Light-Box 512x384)
    const iconR = h * 0.21;
    drawBrandIcon(g, slide.icon ?? 'star', w * 0.5, h * 0.34, iconR, accent);

    // Top badge pill
    const badgeH = h * 0.11;
    const badgeW = w * 0.76;
    g.fillStyle = 'rgba(10, 20, 42, 0.42)';
    drawRoundedRect(g, (w - badgeW) * 0.5, h * 0.05, badgeW, badgeH, badgeH * 0.5);
    g.fill();
    g.fillStyle = accent;
    g.font = `800 ${Math.round(h * 0.052)}px "Arial Rounded MT Bold", "Nunito", system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(slide.badge, w * 0.5, h * 0.05 + badgeH * 0.52);

    // Headline + subtitle
    drawFittedText(g, slide.title, w * 0.5, h * 0.64, w * 0.88, Math.round(h * 0.145), '900', 'center');
    drawFittedText(g, slide.subtitle, w * 0.5, h * 0.78, w * 0.88, Math.round(h * 0.068), '700', 'center');

    // Bottom CTA pill
    if (slide.cta) {
      const ctaH = h * 0.105;
      const ctaW = w * 0.58;
      g.fillStyle = accent;
      drawRoundedRect(g, (w - ctaW) * 0.5, h * 0.86, ctaW, ctaH, ctaH * 0.5);
      g.fill();
      g.fillStyle = '#142038';
      g.font = `900 ${Math.round(h * 0.05)}px "Arial Rounded MT Bold", "Nunito", system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(slide.cta, w * 0.5, h * 0.86 + ctaH * 0.53);
    }
  } else if (ultraWide) {
    // Sleek 4:1 horizontal ribbon layout (Flyover Bando LED & Bus Wrap)
    const iconR = h * 0.36;
    drawBrandIcon(g, slide.icon ?? 'star', h * 0.54, h * 0.50, iconR, accent);

    const textX = h * 1.06;
    const ctaW = slide.cta ? w * 0.22 : 0;
    const textMaxW = w - textX - ctaW - h * 0.28;

    // Top badge
    g.fillStyle = accent;
    g.font = `900 ${Math.round(h * 0.125)}px "Arial Rounded MT Bold", "Nunito", system-ui, sans-serif`;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(slide.badge, textX, h * 0.22);

    // Big bold headline
    drawFittedText(g, slide.title, textX, h * 0.51, textMaxW, Math.round(h * 0.28), '900', 'left');
    // Subtitle
    drawFittedText(g, slide.subtitle, textX, h * 0.78, textMaxW, Math.round(h * 0.13), '700', 'left');

    // Right CTA badge pill
    if (slide.cta) {
      const bx = w - ctaW - h * 0.16;
      const bh = h * 0.38;
      const by = (h - bh) * 0.5;
      g.fillStyle = accent;
      drawRoundedRect(g, bx, by, ctaW, bh, bh * 0.5);
      g.fill();
      g.fillStyle = '#142038';
      const fontSz = Math.round(h * 0.125);
      g.font = `900 ${fontSz}px "Arial Rounded MT Bold", "Nunito", system-ui, sans-serif`;
      const mw = g.measureText(slide.cta).width;
      if (mw > ctaW - 24) {
        g.font = `900 ${Math.max(14, Math.floor((fontSz * (ctaW - 24)) / mw))}px "Arial Rounded MT Bold", "Nunito", system-ui, sans-serif`;
      }
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(slide.cta, bx + ctaW * 0.5, by + bh * 0.52);
    }
  } else {
    // Classic 2:1 / 2.6:1 Giant LED & Billboard layout (Mall LED, Alun-Alun Videotrons, City Billboards)
    const iconR = h * 0.34;
    const iconCx = h * 0.54;
    drawBrandIcon(g, slide.icon ?? 'star', iconCx, h * 0.50, iconR, accent);

    const textX = h * 1.04;
    const textMaxW = w - textX - w * 0.055;

    // Top badge pill (auto-scaled so long Indonesian labels never overflow!)
    const family = '"Arial Rounded MT Bold", "Nunito", "Segoe UI", system-ui, sans-serif';
    const badgePadX = 22;
    const badgeMaxTextW = textMaxW - badgePadX * 2;
    let badgeFont = Math.round(h * 0.064);
    g.font = `900 ${badgeFont}px ${family}`;
    let badgeTextW = g.measureText(slide.badge).width;
    if (badgeTextW > badgeMaxTextW && badgeTextW > 0) {
      badgeFont = Math.max(16, Math.floor((badgeFont * badgeMaxTextW) / badgeTextW));
      g.font = `900 ${badgeFont}px ${family}`;
      badgeTextW = g.measureText(slide.badge).width;
    }
    const badgeH = h * 0.135;
    g.fillStyle = 'rgba(10, 20, 42, 0.44)';
    drawRoundedRect(g, textX, h * 0.11, badgeTextW + badgePadX * 2, badgeH, badgeH * 0.5);
    g.fill();
    g.fillStyle = accent;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(slide.badge, textX + badgePadX, h * 0.11 + badgeH * 0.53);

    // Big hero brand title
    drawFittedText(g, slide.title, textX, h * 0.45, textMaxW, Math.round(h * 0.215), '900', 'left');

    // Friendly Indonesian tagline
    drawFittedText(g, slide.subtitle, textX, h * 0.67, textMaxW, Math.round(h * 0.095), '700', 'left');

    // Bottom CTA pill (auto-scaled!)
    if (slide.cta) {
      const ctaPadX = 24;
      const ctaMaxTextW = textMaxW - ctaPadX * 2;
      let ctaFont = Math.round(h * 0.064);
      g.font = `900 ${ctaFont}px ${family}`;
      let ctaTextW = g.measureText(slide.cta).width;
      if (ctaTextW > ctaMaxTextW && ctaTextW > 0) {
        ctaFont = Math.max(16, Math.floor((ctaFont * ctaMaxTextW) / ctaTextW));
        g.font = `900 ${ctaFont}px ${family}`;
        ctaTextW = g.measureText(slide.cta).width;
      }
      const cw = ctaTextW + ctaPadX * 2;
      const ch = h * 0.135;
      g.fillStyle = accent;
      drawRoundedRect(g, textX, h * 0.78, cw, ch, ch * 0.5);
      g.fill();
      g.fillStyle = '#142038';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(slide.cta, textX + cw * 0.5, h * 0.78 + ch * 0.53);
    }
  }

  drawLedOverlay(g, w, h, slideIndex, slideCount, isLed, accent);
}

function drawLedOverlay(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  slideIndex: number,
  slideCount: number,
  isLed: boolean,
  accent: string,
): void {
  // Subtle crisp accent border framing the poster
  g.save();
  g.strokeStyle = 'rgba(255, 255, 255, 0.26)';
  g.lineWidth = Math.max(4, Math.round(h * 0.02));
  g.strokeRect(g.lineWidth * 0.5, g.lineWidth * 0.5, w - g.lineWidth, h - g.lineWidth);

  // Subtle top glass reflection gloss & slide dots on multi-slide LED displays
  if (isLed) {
    const sheen = g.createLinearGradient(0, 0, 0, h * 0.24);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
    sheen.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
    g.fillStyle = sheen;
    g.fillRect(0, 0, w, h * 0.24);

    if (slideCount > 1) {
      const dotR = Math.max(4, Math.round(h * 0.018));
      const gap = dotR * 3.1;
      const totalW = (slideCount - 1) * gap;
      const startX = w - dotR * 3.5 - totalW;
      const dotY = h - dotR * 2.6;
      for (let i = 0; i < slideCount; i++) {
        g.beginPath();
        g.arc(startX + i * gap, dotY, i === slideIndex ? dotR * 1.25 : dotR * 0.85, 0, Math.PI * 2);
        g.fillStyle = i === slideIndex ? accent : 'rgba(255, 255, 255, 0.42)';
        g.fill();
      }
    }
  }
  g.restore();
}

// =============================================================================================================================
// Slot Runtime Manager & 3D Architectural Mounts
// =============================================================================================================================

interface RuntimeSlot {
  id: string;
  isLed: boolean;
  canvas: HTMLCanvasElement;
  tex: THREE.CanvasTexture;
  mat: THREE.MeshStandardMaterial;
  slides: BrandSlide[];
  images: (HTMLImageElement | null)[];
  index: number;
  timer: number;
  baseEmissive: number;
}

export class CityBrands {
  private readonly slots = new Map<string, RuntimeSlot>();
  private readonly group = new THREE.Group();
  private readonly lampMat: THREE.MeshStandardMaterial;
  private cycleSeconds = DEFAULT_CONFIG.cycleSeconds;
  private mood: TimeOfDay = 'day';
  private disposed = false;

  /** Shared material for `bus_city` side ad wrapping (passed into `CityLife`). */
  readonly busWrapMaterial: THREE.MeshStandardMaterial;

  constructor(private readonly ctx: LevelContext) {
    this.group.name = 'kota-brand-media';
    this.lampMat = new THREE.MeshStandardMaterial({
      color: LAMP_GLOW,
      emissive: new THREE.Color(0xffe7a8),
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0,
    });

    // 1. Initialize all 9 slot textures immediately from DEFAULT_CONFIG (zero black frames on frame 1!).
    const mallSlot = this.createSlot('mall_led', 1024, 384, true, 0.46, 0.0);
    const vidNwSlot = this.createSlot('alun_videotron_nw', 1024, 512, true, 0.46, 2.2);
    const vidSwSlot = this.createSlot('alun_videotron_sw', 1024, 512, true, 0.46, 4.4);
    const bandoEastSlot = this.createSlot('flyover_bando_east', 1024, 256, true, 0.44, 1.3);
    const bandoSouthSlot = this.createSlot('flyover_bando_south', 1024, 256, true, 0.44, 3.6);
    const bbPasarSlot = this.createSlot('billboard_pasar', 1024, 512, false, 0.14, 0.8);
    const bbBankSlot = this.createSlot('billboard_bank', 1024, 512, false, 0.14, 3.1);
    const halteSlot = this.createSlot('halte_lightbox', 512, 384, true, 0.36, 1.9);
    const busWrapSlot = this.createSlot('bus_wrap', 1024, 256, false, 0.05, 0.0);
    this.busWrapMaterial = busWrapSlot.mat;

    // 2. Build all static architectural frames merged into 1 draw call + lamp hoods (1 draw call) + screens.
    const frameParts: THREE.BufferGeometry[] = [];
    const lampParts: THREE.BufferGeometry[] = [];

    this.mountMallGiantLed(frameParts, mallSlot);
    this.mountVideotron(frameParts, vidNwSlot, -39.5, -39.5, Math.PI * 0.25);
    this.mountVideotron(frameParts, vidSwSlot, -39.5, 39.5, Math.PI * 0.75);
    this.mountFlyoverBandoEast(frameParts, bandoEastSlot);
    this.mountRoadBandoSouth(frameParts, bandoSouthSlot, 72, 50);
    this.mountCityBillboard(frameParts, lampParts, bbPasarSlot, 70.5, -8.5, 0.22);
    this.mountCityBillboard(frameParts, lampParts, bbBankSlot, -38.5, 60.5, Math.PI * 0.18);
    this.mountHalteLightboxes(frameParts, halteSlot);

    const frameMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.44,
      metalness: 0.22,
      envMapIntensity: 0.9,
    });
    const frameGeo = mergeGeometries(frameParts, false);
    for (const p of frameParts) p.dispose();
    if (frameGeo) {
      const frameMesh = new THREE.Mesh(frameGeo, frameMat);
      frameMesh.name = 'brand-frames-batched';
      frameMesh.castShadow = true;
      frameMesh.receiveShadow = true;
      this.group.add(frameMesh);
    }

    if (lampParts.length > 0) {
      const lampGeo = mergeGeometries(lampParts, false);
      for (const p of lampParts) p.dispose();
      if (lampGeo) {
        const lampMesh = new THREE.Mesh(lampGeo, this.lampMat);
        lampMesh.name = 'brand-spotlights';
        this.group.add(lampMesh);
      }
    }

    ctx.root.add(this.group);

    // 3. Load live `public/brands/config.json` asynchronously so non-coders can update text/images anytime.
    void this.loadExternalConfig();

    ctx.onDispose(() => this.dispose());
  }

  private createSlot(
    id: string,
    width: number,
    height: number,
    isLed: boolean,
    baseEmissive: number,
    phaseOffset: number,
  ): RuntimeSlot {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const slides = (DEFAULT_CONFIG.slots[id]?.slides ?? DEFAULT_CONFIG.slots.mall_led.slides).map((s) => ({ ...s }));
    renderSlideToCanvas(canvas, slides[0], 0, slides.length, isLed, null);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;

    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: baseEmissive,
      roughness: isLed ? 0.24 : 0.42,
      metalness: isLed ? 0.04 : 0.02,
      envMapIntensity: isLed ? 0.35 : 0.55,
    });

    const slot: RuntimeSlot = {
      id,
      isLed,
      canvas,
      tex,
      mat,
      slides,
      images: slides.map(() => null),
      index: 0,
      timer: phaseOffset,
      baseEmissive,
    };
    this.slots.set(id, slot);
    return slot;
  }

  private async loadExternalConfig(): Promise<void> {
    try {
      const url = `${import.meta.env.BASE_URL}brands/config.json`;
      const res = await fetch(url);
      if (!res.ok || this.disposed) return;
      const json = (await res.json()) as Partial<BrandConfig>;
      if (this.disposed) return;
      if (typeof json.cycleSeconds === 'number' && json.cycleSeconds >= 2.5) {
        this.cycleSeconds = json.cycleSeconds;
      }
      if (!json.slots) return;
      for (const [id, slot] of this.slots) {
        const cfg = json.slots[id];
        if (!cfg || !Array.isArray(cfg.slides) || cfg.slides.length === 0) continue;
        slot.slides = cfg.slides.map((s) => ({ ...s }));
        slot.images = slot.slides.map(() => null);
        slot.index = slot.index % slot.slides.length;
        this.redrawSlot(slot);
        slot.slides.forEach((s, idx) => {
          if (s.image) this.preloadSlideImage(slot, idx, s.image);
        });
      }
    } catch {
      // Offline / missing config: keep built-in colorful placeholders seamlessly.
    }
  }

  private preloadSlideImage(slot: RuntimeSlot, idx: number, relPath: string): void {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (this.disposed || idx >= slot.images.length) return;
      slot.images[idx] = img;
      if (slot.index === idx) this.redrawSlot(slot);
    };
    const clean = relPath.replace(/^\/+/, '');
    img.src = /^https?:\/\//.test(relPath) ? relPath : `${import.meta.env.BASE_URL}${clean}`;
  }

  private redrawSlot(slot: RuntimeSlot): void {
    const slide = slot.slides[slot.index];
    if (!slide) return;
    renderSlideToCanvas(slot.canvas, slide, slot.index, slot.slides.length, slot.isLed, slot.images[slot.index]);
    slot.tex.needsUpdate = true;
  }

  /** Helper: add a crisp UV-mapped screen plane (front, and optionally back facing opposite way). */
  private addScreenMesh(
    slot: RuntimeSlot,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    yaw: number,
    doubleSided: boolean,
    depthOffset: number,
  ): void {
    const frontGeo = new THREE.PlaneGeometry(w, h);
    const front = new THREE.Mesh(frontGeo, slot.mat);
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    front.position.set(x + sinY * depthOffset, y, z + cosY * depthOffset);
    front.rotation.y = yaw;
    this.group.add(front);

    if (doubleSided) {
      const backGeo = new THREE.PlaneGeometry(w, h);
      const back = new THREE.Mesh(backGeo, slot.mat);
      back.position.set(x - sinY * depthOffset, y, z - cosY * depthOffset);
      back.rotation.y = yaw + Math.PI;
      this.group.add(back);
    }
  }

  // ---- 1. Giant LED Rooftop Screen on Mall Botanica -------------------------------------------------------------------------
  private mountMallGiantLed(frames: THREE.BufferGeometry[], slot: RuntimeSlot): void {
    const mall = CITY_LAYOUT.buildings.find((b) => b.kind === 'pasar');
    if (!mall) return;
    const roofY = mall.base + mall.wall;
    const screenW = 13.4;
    const screenH = 4.6;
    // Mall Botanica faces -Z (north toward the avenue). Mount cleanly above front parapet!
    const parent = { x: mall.x, y: roofY, z: mall.z - mall.d / 2 + 1.15, yaw: Math.PI };
    const centerY = 3.15;

    // 4 sturdy dark steel support columns anchored into the flat roof + rear diagonal braces
    for (const sx of [-5.2, -1.8, 1.8, 5.2]) {
      addLocalPart(frames, new THREE.BoxGeometry(0.32, 3.6, 0.34), FRAME_SLATE, parent, [sx, 1.55, -0.32]);
      addLocalPart(frames, new THREE.BoxGeometry(0.64, 0.24, 0.72), PLINTH_CREAM, parent, [sx, 0.08, -0.32]);
      // Rear A-brace down to roof deck
      addLocalPart(frames, new THREE.BoxGeometry(0.20, 3.4, 0.22), FRAME_DARK, parent, [sx, 1.65, -1.25], [0.46, 0, 0]);
    }
    // Horizontal steel spine beams
    addLocalPart(frames, new THREE.BoxGeometry(11.6, 0.24, 0.26), FRAME_DARK, parent, [0, 1.05, -0.45]);
    addLocalPart(frames, new THREE.BoxGeometry(11.6, 0.24, 0.26), FRAME_DARK, parent, [0, 4.95, -0.45]);

    // Sleek rounded-feel LED cabinet + warm gold top/bottom accent rails
    addLocalPart(frames, new THREE.BoxGeometry(screenW + 0.76, screenH + 0.72, 0.56), FRAME_NAVY, parent, [0, centerY, -0.10]);
    addLocalPart(frames, new THREE.BoxGeometry(screenW + 0.92, 0.16, 0.66), TRIM_GOLD, parent, [0, centerY + screenH / 2 + 0.38, -0.06]);
    addLocalPart(frames, new THREE.BoxGeometry(screenW + 0.92, 0.14, 0.66), TRIM_GOLD, parent, [0, centerY - screenH / 2 - 0.36, -0.06]);
    // Side chamfer caps
    for (const side of [-1, 1]) {
      addLocalPart(frames, new THREE.CylinderGeometry(0.30, 0.30, screenH + 0.66, 8), FRAME_SLATE, parent, [side * (screenW / 2 + 0.36), centerY, -0.08]);
    }

    // Crisp Giant LED screen facing -Z (yaw = Math.PI -> local +Z points world -Z)
    this.addScreenMesh(slot, screenW, screenH, parent.x, parent.y + centerY, parent.z, parent.yaw, false, 0.21);
  }

  // ---- 2. Giant T-Pole Videotron at Alun-Alun Corners -----------------------------------------------------------------------
  private mountVideotron(
    frames: THREE.BufferGeometry[],
    slot: RuntimeSlot,
    x: number,
    z: number,
    yaw: number,
  ): void {
    const gy = groundY(x, z);
    const parent = { x, y: gy, z, yaw };
    const screenW = 7.4;
    const screenH = 3.7;
    const screenCenterY = 8.65;

    // Octagonal warm sandstone plinth + dark base collar
    addLocalPart(frames, new THREE.CylinderGeometry(0.86, 1.02, 0.66, 8), PLINTH_CREAM, parent, [0, 0.25, 0]);
    addLocalPart(frames, new THREE.CylinderGeometry(0.62, 0.72, 0.30, 10), FRAME_SLATE, parent, [0, 0.68, 0]);
    // Tall tapered architectural steel column towering above streetlamps & signposts + golden rings
    addLocalPart(frames, new THREE.CylinderGeometry(0.36, 0.48, 6.45, 10), FRAME_NAVY, parent, [0, 3.92, 0]);
    addLocalPart(frames, new THREE.CylinderGeometry(0.47, 0.47, 0.18, 10), TRIM_GOLD, parent, [0, 1.85, 0]);
    addLocalPart(frames, new THREE.CylinderGeometry(0.42, 0.42, 0.18, 10), TRIM_GOLD, parent, [0, 6.38, 0]);
    // Sculpted T-head bracket supporting the cabinet
    addLocalPart(frames, new THREE.BoxGeometry(3.5, 0.44, 0.68), FRAME_SLATE, parent, [0, 6.74, 0]);

    // Double-sided rounded-cap LED cabinet
    addLocalPart(frames, new THREE.BoxGeometry(screenW + 0.64, screenH + 0.62, 0.62), FRAME_NAVY, parent, [0, screenCenterY, 0]);
    addLocalPart(frames, new THREE.BoxGeometry(screenW + 0.80, 0.16, 0.70), TRIM_GOLD, parent, [0, screenCenterY + screenH / 2 + 0.32, 0]);
    addLocalPart(frames, new THREE.BoxGeometry(screenW + 0.80, 0.14, 0.70), TRIM_TEAL, parent, [0, screenCenterY - screenH / 2 - 0.30, 0]);
    for (const side of [-1, 1]) {
      addLocalPart(frames, new THREE.CylinderGeometry(0.32, 0.32, screenH + 0.58, 8), FRAME_SLATE, parent, [side * (screenW / 2 + 0.30), screenCenterY, 0]);
    }

    // Both sides display live rotating LED slides!
    this.addScreenMesh(slot, screenW, screenH, x, gy + screenCenterY, z, yaw, true, 0.34);
  }

  // ---- 3a. Bando LED Overpass Gantry on Flyover Taman Timur (`bridge-bandung`) ----------------------------------------------
  private mountFlyoverBandoEast(frames: THREE.BufferGeometry[], slot: RuntimeSlot): void {
    const br = RIVER_BRIDGES.find((b) => b.id === 'bridge-bandung');
    if (!br) return;
    // `bridge-bandung` runs along Z at x=50, z=-24, width=16m, crownY=3.5m.
    // Span gantry across X (yaw = 0 -> faces +Z & -Z straight at oncoming North/South traffic!).
    this.buildBandoGantry(frames, slot, br.x, br.crownY, br.z, 0, br.width * 0.5 - 0.25);
  }

  // ---- 3b. Bando LED Gantry across South Metropolitan Avenue toward Mall Botanica -------------------------------------------
  private mountRoadBandoSouth(frames: THREE.BufferGeometry[], slot: RuntimeSlot, x: number, z: number): void {
    // South avenue runs along X at z=50; pylons sit cleanly on both sidewalks at z=50±7.8 (yaw = Math.PI/2 -> faces +X & -X).
    const gy = Math.min(groundY(x, z - 7.8), groundY(x, z + 7.8));
    this.buildBandoGantry(frames, slot, x, gy, z, Math.PI / 2, 7.85);
  }

  private buildBandoGantry(
    frames: THREE.BufferGeometry[],
    slot: RuntimeSlot,
    x: number,
    baseY: number,
    z: number,
    yaw: number,
    halfSpan: number,
  ): void {
    const parent = { x, y: baseY, z, yaw };
    const screenW = 12.6;
    const screenH = 2.45;
    const beamY = 6.35; // bottom of LED cabinet at baseY + 4.95 m -> clear for all 2.8m city buses!
    const pylonH = 7.45;

    for (const side of [-1, 1]) {
      const px = side * halfSpan;
      // Cream pedestal base + tapered twin architectural pylon
      addLocalPart(frames, new THREE.CylinderGeometry(0.54, 0.64, 0.55, 8), PLINTH_CREAM, parent, [px, 0.20, 0]);
      addLocalPart(frames, new THREE.CylinderGeometry(0.28, 0.36, pylonH, 8), FRAME_NAVY, parent, [px, pylonH * 0.5 + 0.15, 0]);
      addLocalPart(frames, new THREE.CylinderGeometry(0.37, 0.37, 0.18, 8), TRIM_GOLD, parent, [px, 1.85, 0]);
      addLocalPart(frames, new THREE.CylinderGeometry(0.34, 0.34, 0.18, 8), TRIM_GOLD, parent, [px, pylonH - 0.15, 0]);
      // Rounded dome finial on top of each pylon
      addLocalPart(frames, new THREE.SphereGeometry(0.32, 8, 6), TRIM_TEAL, parent, [px, pylonH + 0.20, 0]);
      // Angled corner knee brace connecting pylon into overhead beam
      addLocalPart(frames, new THREE.BoxGeometry(0.24, 1.65, 0.26), FRAME_SLATE, parent, [px - side * 0.55, beamY - 1.35, 0], [0, 0, side * -0.58]);
    }

    // Horizontal full-span steel cross-beam
    addLocalPart(frames, new THREE.BoxGeometry(halfSpan * 2, 0.34, 0.42), FRAME_SLATE, parent, [0, beamY + screenH / 2 + 0.24, 0]);
    addLocalPart(frames, new THREE.BoxGeometry(halfSpan * 2, 0.28, 0.38), FRAME_SLATE, parent, [0, beamY - screenH / 2 - 0.20, 0]);

    // Sleek double-sided LED banner housing
    addLocalPart(frames, new THREE.BoxGeometry(screenW + 0.54, screenH + 0.48, 0.54), FRAME_NAVY, parent, [0, beamY, 0]);
    addLocalPart(frames, new THREE.BoxGeometry(screenW + 0.68, 0.14, 0.62), TRIM_GOLD, parent, [0, beamY + screenH / 2 + 0.28, 0]);
    addLocalPart(frames, new THREE.BoxGeometry(screenW + 0.68, 0.12, 0.62), TRIM_GOLD, parent, [0, beamY - screenH / 2 - 0.26, 0]);

    this.addScreenMesh(slot, screenW, screenH, x, baseY + beamY, z, yaw, true, 0.30);
  }

  // ---- 4. Tall Illuminated Architectural City Billboards (Pasar Kios & Simpang Bank) ----------------------------------------
  private mountCityBillboard(
    frames: THREE.BufferGeometry[],
    lamps: THREE.BufferGeometry[],
    slot: RuntimeSlot,
    x: number,
    z: number,
    yaw: number,
  ): void {
    const gy = groundY(x, z);
    const parent = { x, y: gy, z, yaw };
    const screenW = 5.8;
    const screenH = 2.9;
    const centerY = 5.75;

    // Warm cream concrete plinth + slim teal-accented twin steel legs (modern boulevard billboard!)
    addLocalPart(frames, new THREE.BoxGeometry(3.2, 0.46, 0.92), PLINTH_CREAM, parent, [0, 0.18, 0]);
    for (const sx of [-1.25, 1.25]) {
      addLocalPart(frames, new THREE.CylinderGeometry(0.18, 0.22, 4.35, 8), FRAME_NAVY, parent, [sx, 2.30, 0]);
      addLocalPart(frames, new THREE.CylinderGeometry(0.24, 0.24, 0.14, 8), TRIM_TEAL, parent, [sx, 1.25, 0]);
    }
    // Cross tie bar between columns
    addLocalPart(frames, new THREE.BoxGeometry(2.5, 0.18, 0.22), FRAME_SLATE, parent, [0, 2.65, 0]);

    // Framed double-sided billboard box
    addLocalPart(frames, new THREE.BoxGeometry(screenW + 0.48, screenH + 0.46, 0.44), FRAME_NAVY, parent, [0, centerY, 0]);
    addLocalPart(frames, new THREE.BoxGeometry(screenW + 0.60, 0.14, 0.52), TRIM_GOLD, parent, [0, centerY + screenH / 2 + 0.24, 0]);
    addLocalPart(frames, new THREE.BoxGeometry(screenW + 0.60, 0.12, 0.52), TRIM_GOLD, parent, [0, centerY - screenH / 2 - 0.22, 0]);

    // Cute hooded overhead spotlights illuminating both faces at sunset & night!
    const topY = centerY + screenH / 2 + 0.34;
    for (const side of [-1, 1]) {
      for (const lx of [-1.75, 0, 1.75]) {
        // Spotlight arm
        addLocalPart(frames, new THREE.BoxGeometry(0.08, 0.08, 0.68), FRAME_SLATE, parent, [lx, topY, side * 0.42]);
        // Lamp hood
        addLocalPart(frames, new THREE.BoxGeometry(0.32, 0.12, 0.22), FRAME_DARK, parent, [lx, topY - 0.02, side * 0.72]);
        // Warm glowing bulb face
        addLocalPart(lamps, new THREE.BoxGeometry(0.24, 0.06, 0.16), LAMP_GLOW, parent, [lx, topY - 0.08, side * 0.72]);
      }
    }

    this.addScreenMesh(slot, screenW, screenH, x, gy + centerY, z, yaw, true, 0.25);
  }

  // ---- 5. Backlit Light-Box Posters Mounted on Halte Bus Shelters -----------------------------------------------------------
  private mountHalteLightboxes(frames: THREE.BufferGeometry[], slot: RuntimeSlot): void {
    const spots = pickHalteSpots(CITY_LAYOUT);
    // In StorybookFurniture.ts `buildHalteGeometry()`:
    //   Back panel is at local z = -0.55; left side (-0.55) holds the cute city map poster;
    //   right side (+0.60, y = 1.50) is clean open space for our glowing light-box poster facing +Z toward waiting passengers & road!
    const w = 1.06;
    const h = 0.78;
    const lx = 0.62;
    const ly = 1.50;
    const lz = -0.45;

    for (const sp of spots) {
      const gy = groundY(sp.x, sp.z);
      const parent = { x: sp.x, y: gy, z: sp.z, yaw: sp.yaw };
      // Slim dark-navy backlit frame + warm gold accent border tucked cleanly onto shelter back wall
      addLocalPart(frames, new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.10), FRAME_NAVY, parent, [lx, ly, lz - 0.03]);
      addLocalPart(frames, new THREE.BoxGeometry(w + 0.18, 0.045, 0.12), TRIM_GOLD, parent, [lx, ly + h / 2 + 0.07, lz - 0.02]);
      addLocalPart(frames, new THREE.BoxGeometry(w + 0.18, 0.045, 0.12), TRIM_GOLD, parent, [lx, ly - h / 2 - 0.07, lz - 0.02]);

      const sinY = Math.sin(sp.yaw);
      const cosY = Math.cos(sp.yaw);
      // Transform local [lx, ly, lz + 0.03] to world space
      const wx = sp.x + cosY * lx + sinY * (lz + 0.03);
      const wz = sp.z - sinY * lx + cosY * (lz + 0.03);
      this.addScreenMesh(slot, w, h, wx, gy + ly, wz, sp.yaw, false, 0);
    }
  }

  /** Adapt LED & light-box glow softly to time of day (crisp daylight, warm vibrant glow at sunset & night, never glaring!). */
  setMood(mood: TimeOfDay): void {
    this.mood = mood;
    const ledMult = mood === 'night' ? 1.55 : mood === 'sunset' ? 1.25 : 1.0;
    const bbMult = mood === 'night' ? 2.4 : mood === 'sunset' ? 1.55 : 1.0;
    for (const slot of this.slots.values()) {
      if (slot.id === 'bus_wrap') {
        slot.mat.emissiveIntensity = mood === 'night' ? 0.24 : mood === 'sunset' ? 0.12 : 0.05;
      } else {
        slot.mat.emissiveIntensity = slot.baseEmissive * (slot.isLed ? ledMult : bbMult);
      }
    }
    this.lampMat.emissiveIntensity = mood === 'night' ? 2.2 : mood === 'sunset' ? 1.3 : 0.35;
  }

  /** Advance multi-slide rotation timer (zero per-frame allocations!). */
  update(dt: number): void {
    if (dt <= 0) return;
    const step = Math.min(dt, 0.25);
    const period = this.cycleSeconds;
    for (const slot of this.slots.values()) {
      if (slot.slides.length <= 1) continue;
      slot.timer += step;
      if (slot.timer >= period) {
        slot.timer -= period;
        slot.index = (slot.index + 1) % slot.slides.length;
        this.redrawSlot(slot);
      }
    }
  }

  /** Debug / verification summary of active slots (exposed on `window.__superglen` if needed). */
  summary(): { slots: number; mood: TimeOfDay; ids: string[] } {
    return { slots: this.slots.size, mood: this.mood, ids: Array.from(this.slots.keys()) };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.ctx.root.remove(this.group);
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (obj.material instanceof THREE.Material && !this.isSlotMaterial(obj.material) && obj.material !== this.lampMat) {
          obj.material.dispose();
        }
      }
    });
    for (const slot of this.slots.values()) {
      slot.tex.dispose();
      slot.mat.dispose();
    }
    this.slots.clear();
    this.lampMat.dispose();
  }

  private isSlotMaterial(mat: THREE.Material): boolean {
    for (const slot of this.slots.values()) {
      if (slot.mat === mat) return true;
    }
    return false;
  }
}

/**
 * Builds the lightweight twin-flank UV geometry for wrapping brand banners along both sides of `bus_city`
 * (cleanly nestled between front & rear wheel arches at x = ±1.158, y = 0.59..1.21, z = -1.48..+1.58).
 */
export function buildBusWrapGeometry(): THREE.BufferGeometry {
  const len = 3.06;
  const h = 0.62;
  const cy = 0.90;
  const cz = 0.05;
  const halfX = 1.158;

  // Right flank (+X): rotated +PI/2 so normal points +X and text reads left-to-right from outside
  const right = new THREE.PlaneGeometry(len, h);
  right.rotateY(Math.PI / 2);
  right.translate(halfX, cy, cz);

  // Left flank (-X): rotated -PI/2 so normal points -X and text reads left-to-right from outside
  const left = new THREE.PlaneGeometry(len, h);
  left.rotateY(-Math.PI / 2);
  left.translate(-halfX, cy, cz);

  const merged = mergeGeometries([right, left], false);
  right.dispose();
  left.dispose();
  if (!merged) throw new Error('CityBrands: failed to merge bus wrap geometry');
  return merged;
}
