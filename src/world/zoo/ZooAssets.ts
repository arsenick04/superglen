import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, cone, cyl, sph, type Part } from '../kota/ColorMesh';

/** Axis-aligned collider: centre and half extents. */
export interface ZooSolid {
  c: readonly [number, number, number];
  h: readonly [number, number, number];
}

/** Sign slots of the atlas (one 512 x 128 cell each, 2 columns x 8 rows in a 1024 x 1024 canvas). */
export const SIGN_TEXT: readonly { emoji: string; text: string; bg: string; border: string }[] = [
  { emoji: '🐭', text: 'Curut Cemberut', bg: '#8e6bbf', border: '#ffe066' },
  { emoji: '🐍', text: 'Ular Melar', bg: '#2f9e5b', border: '#ffe066' },
  { emoji: '🐀', text: 'Tikus Rakus', bg: '#c26a3d', border: '#ffe066' },
  { emoji: '🦅', text: 'Elang Belang', bg: '#2f80c9', border: '#ffe066' },
  { emoji: '🦍', text: 'Gorilla Gembira', bg: '#4b5563', border: '#ffe066' },
  { emoji: '🐆', text: 'Cheetah Lincah', bg: '#d98a1f', border: '#ffffff' },
  { emoji: '🦒', text: 'Jerapah Serakah', bg: '#a855c8', border: '#ffffff' },
  { emoji: '🦈', text: 'Hiu Biru', bg: '#0e7490', border: '#72efdd' },
  { emoji: '🐾', text: 'Tantangan Hewan', bg: '#e8590c', border: '#ffffff' },
  { emoji: '🏮', text: 'Tantangan Mandarin', bg: '#c92a2a', border: '#ffe066' },
  { emoji: '📖', text: 'Tantangan Membaca', bg: '#1c7ed6', border: '#ffffff' },
  { emoji: '🎉', text: 'Taman Sahabat', bg: '#e64980', border: '#ffe066' },
];

/** Soft meadow texture (colour only: one cheap lookup per pixel). */
export function makeParkGrassTexture(repeatX: number, repeatY: number): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#86d062';
    g.fillRect(0, 0, s, s);
    let seed = 4242;
    const rnd = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 46; i++) {
      const x = rnd() * s;
      const y = rnd() * s;
      const r = 14 + rnd() * 30;
      const gr = g.createRadialGradient(x, y, 1, x, y, r);
      const light = rnd() > 0.5;
      gr.addColorStop(0, light ? 'rgba(170,230,110,0.45)' : 'rgba(96,180,80,0.38)');
      gr.addColorStop(1, 'rgba(134,208,98,0)');
      g.fillStyle = gr;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.lineWidth = 1.3;
    for (let i = 0; i < 420; i++) {
      const x = rnd() * s;
      const y = rnd() * s;
      g.strokeStyle = rnd() > 0.5 ? 'rgba(210,245,150,0.4)' : 'rgba(70,150,64,0.34)';
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (rnd() - 0.5) * 4, y - 3 - rnd() * 5);
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  return tex;
}

/** One canvas with every name plate of the zoo (a single material and draw call for all of them). */
export function makeSignAtlas(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const g = c.getContext('2d');
  if (g) {
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    SIGN_TEXT.forEach((s, i) => {
      const x = (i % 2) * 512;
      const y = (i >> 1) * 128;
      g.fillStyle = s.bg;
      g.strokeStyle = s.border;
      g.lineWidth = 9;
      g.beginPath();
      g.roundRect(x + 7, y + 7, 498, 114, 26);
      g.fill();
      g.stroke();
      g.textAlign = 'left';
      g.font = '64px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
      g.fillStyle = '#fff';
      g.fillText(s.emoji, x + 26, y + 68);
      let size = 52;
      g.font = `900 ${size}px system-ui, "Arial Rounded MT Bold", sans-serif`;
      const maxW = 360;
      const w = g.measureText(s.text).width;
      if (w > maxW) {
        size = Math.floor((size * maxW) / w);
        g.font = `900 ${size}px system-ui, "Arial Rounded MT Bold", sans-serif`;
      }
      g.textAlign = 'center';
      g.lineWidth = 8;
      g.strokeStyle = 'rgba(0,0,0,0.4)';
      g.fillStyle = '#fff6c9';
      g.strokeText(s.text, x + 304, y + 66);
      g.fillText(s.text, x + 304, y + 66);
    });
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** A plate geometry showing atlas cell `slot` (uv only; positioned with the matrix by the caller). */
function plateGeo(slot: number, w: number, h: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  const col = slot % 2;
  const row = slot >> 1;
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, col * 0.5 + u * 0.5, 1 - (row + 1) / 8 + v / 8);
  }
  return g;
}

const WOOD = 0xc98f55;
const WOOD_DARK = 0xa06a35;

/** Rotates a part list around Y by `yaw` and moves it to (x, z). */
function place(parts: readonly Part[], x: number, z: number, yaw: number): Part[] {
  const cs = Math.cos(yaw);
  const sn = Math.sin(yaw);
  return parts.map((p) => {
    const [px, py, pz] = p.p ?? [0, 0, 0];
    const [rx, ry, rz] = p.r ?? [0, 0, 0];
    return { ...p, p: [x + px * cs + pz * sn, py, z - px * sn + pz * cs] as const, r: [rx, ry + yaw, rz] as const };
  });
}

/**
 * Collects the static pieces of the zoo (fences, hedges, benches, lamps, kiosks, signs, floor patches, decorations) as coloured
 * parts. `ZooLevel` merges `lit` / `flat` into one mesh each and `plates` into one atlas mesh, so the whole park costs a handful
 * of draw calls. Colliders stay low (under 1 m) apart from the outer wall: every pen is open and the child can step over.
 */
export class ZooParts {
  readonly lit: Part[] = [];
  readonly flat: Part[] = [];
  readonly solids: ZooSolid[] = [];
  private readonly plates: THREE.BufferGeometry[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly pos = new THREE.Vector3();
  private readonly one = new THREE.Vector3(1, 1, 1);

  /** Wooden rail fence along x or z (a straight, axis-aligned run). */
  fence(x0: number, z0: number, x1: number, z1: number): void {
    const alongX = Math.abs(z1 - z0) < 1e-6;
    const len = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
    if (len < 0.2) return;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const n = Math.max(1, Math.round(len / 1.8));
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const px = x0 + (x1 - x0) * u;
      const pz = z0 + (z1 - z0) * u;
      this.lit.push({ g: box(0.14, 1.0, 0.14), c: WOOD_DARK, p: [px, 0.5, pz] });
      this.lit.push({ g: sph(0.1, 6, 4), c: WOOD, p: [px, 1.02, pz] });
    }
    for (const y of [0.84, 0.48]) {
      this.lit.push({ g: alongX ? box(len, 0.09, 0.07) : box(0.07, 0.09, len), c: WOOD, p: [cx, y, cz] });
    }
    this.solids.push({ c: [cx, 0.45, cz], h: alongX ? [len / 2, 0.45, 0.1] : [0.1, 0.45, len / 2] });
  }

  /** Fence rectangle with an opening on one side: `gap` = [from, to] along that side (or null for closed). */
  fenceRect(x0: number, z0: number, x1: number, z1: number, open: 'w' | 'e' | 'n' | 's' | null, gap: readonly [number, number] | null): void {
    const side = (a: number, b: number, c: number, d: number, o: boolean, along: 'x' | 'z'): void => {
      if (!o || !gap) {
        this.fence(a, b, c, d);
        return;
      }
      if (along === 'z') {
        this.fence(a, b, c, gap[0]);
        this.fence(a, gap[1], c, d);
      } else {
        this.fence(a, b, gap[0], d);
        this.fence(gap[1], b, c, d);
      }
    };
    side(x0, z0, x0, z1, open === 'w', 'z');
    side(x1, z0, x1, z1, open === 'e', 'z');
    side(x0, z0, x1, z0, open === 'n', 'x');
    side(x0, z1, x1, z1, open === 's', 'x');
  }

  /** Low rounded hedge (a box with a lighter top). */
  hedge(x0: number, z0: number, x1: number, z1: number, h = 0.9, w = 0.9): void {
    const alongX = Math.abs(z1 - z0) < 1e-6;
    const len = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    this.lit.push({ g: alongX ? box(len, h, w) : box(w, h, len), c: 0x3f9d4a, p: [cx, h / 2, cz] });
    this.lit.push({ g: alongX ? box(len - 0.1, 0.2, w * 0.86) : box(w * 0.86, 0.2, len - 0.1), c: 0x62c05a, p: [cx, h + 0.05, cz] });
    this.solids.push({ c: [cx, h / 2, cz], h: alongX ? [len / 2, h / 2, w / 2] : [w / 2, h / 2, len / 2] });
  }

  /** Park bench (`alongX`: the long side runs along x; the back is on the -z / -x side, so it faces +z / +x). */
  bench(x: number, z: number, alongX: boolean, faceSign: 1 | -1 = 1): void {
    const parts: Part[] = [
      { g: box(1.6, 0.1, 0.5), c: 0xb8763a, p: [0, 0.46, 0] },
      { g: box(1.6, 0.46, 0.08), c: 0xb8763a, p: [0, 0.8, -0.24] },
      { g: box(0.1, 0.46, 0.46), c: 0x5b6770, p: [-0.7, 0.23, 0] },
      { g: box(0.1, 0.46, 0.46), c: 0x5b6770, p: [0.7, 0.23, 0] },
    ];
    const yaw = alongX ? (faceSign === 1 ? 0 : Math.PI) : faceSign === 1 ? Math.PI / 2 : -Math.PI / 2;
    this.lit.push(...place(parts, x, z, yaw));
    this.solids.push({ c: [x, 0.4, z], h: alongX ? [0.8, 0.4, 0.26] : [0.26, 0.4, 0.8] });
  }

  lamp(x: number, z: number): void {
    this.lit.push({ g: cyl(0.06, 0.08, 2.7, 6), c: 0x5b6770, p: [x, 1.35, z] });
    this.lit.push({ g: sph(0.26, 8, 6), c: 0xfff3b0, p: [x, 2.8, z] });
    this.lit.push({ g: cone(0.34, 0.22, 8), c: 0x5b6770, p: [x, 3.08, z] });
  }

  /** Flat coloured rectangle on the ground (path, pen floor). */
  floorRect(x0: number, z0: number, x1: number, z1: number, color: number, y = 0.03): void {
    this.flat.push({ g: box(x1 - x0, 0.04, z1 - z0), c: color, p: [(x0 + x1) / 2, y - 0.02, (z0 + z1) / 2] });
  }

  floorDisc(x: number, z: number, r: number, color: number, y = 0.04): void {
    this.flat.push({ g: cyl(r, r, 0.04, 36), c: color, p: [x, y - 0.02, z] });
  }

  /** Name plate on a post. `yaw` turns the plate (0 faces +z, +PI/2 faces +x, -PI/2 faces -x). */
  signPost(x: number, z: number, yaw: number, slot: number, w = 2.4): void {
    const h = w / 4;
    const post: Part[] = [
      { g: box(0.12, 1.5, 0.12), c: WOOD_DARK, p: [-w / 2 + 0.2, 0.75, -0.05] },
      { g: box(0.12, 1.5, 0.12), c: WOOD_DARK, p: [w / 2 - 0.2, 0.75, -0.05] },
      { g: box(w + 0.16, h + 0.16, 0.08), c: 0x7c4f24, p: [0, 1.55, -0.06] },
    ];
    this.lit.push(...place(post, x, z, yaw));
    this.plateAt(x, 1.55, z, yaw, slot, w);
  }

  /** A name plate (atlas cell `slot`, width `w`, height `w / 4`) centred at (x, y, z), facing `yaw`. */
  plateAt(x: number, y: number, z: number, yaw: number, slot: number, w: number): void {
    const g = plateGeo(slot, w, w / 4);
    this.e.set(0, yaw, 0);
    this.q.setFromEuler(this.e);
    this.m.compose(this.pos.set(x, y, z), this.q, this.one);
    g.applyMatrix4(this.m);
    this.plates.push(g);
  }

  /** A tiny market kiosk of a Tantangan Pintar station, front facing `yaw`. */
  kiosk(x: number, z: number, yaw: number, roof: number, slot: number): void {
    const stripe = 0xffffff;
    const parts: Part[] = [
      { g: box(2.2, 0.9, 0.7), c: 0xe9c46a, p: [0, 0.45, 0] },
      { g: box(2.3, 0.1, 0.8), c: WOOD_DARK, p: [0, 0.95, 0] },
      { g: cyl(0.07, 0.07, 2.3, 6), c: WOOD_DARK, p: [-1.05, 1.15, -0.28] },
      { g: cyl(0.07, 0.07, 2.3, 6), c: WOOD_DARK, p: [1.05, 1.15, -0.28] },
      { g: box(2.8, 0.1, 1.5), c: roof, p: [0, 2.35, 0.05] },
      { g: box(0.5, 0.11, 1.5), c: stripe, p: [-0.95, 2.355, 0.05] },
      { g: box(0.5, 0.11, 1.5), c: stripe, p: [0, 2.355, 0.05] },
      { g: box(0.5, 0.11, 1.5), c: stripe, p: [0.95, 2.355, 0.05] },
      { g: cyl(0.3, 0.3, 0.3, 10), c: 0xffd23f, p: [0.5, 1.2, 0.05] },
      { g: sph(0.22, 8, 6), c: 0xff6b81, p: [-0.5, 1.15, 0.05] },
    ];
    this.lit.push(...place(parts, x, z, yaw));
    const swap = Math.abs(Math.sin(yaw)) > 0.7;
    this.solids.push({ c: [x, 0.5, z], h: swap ? [0.4, 0.5, 1.15] : [1.15, 0.5, 0.4] });
    // The plate stands on top of the roof, facing the same way as the front.
    this.plateAt(x + 0.62 * Math.sin(yaw), 3.0, z + 0.62 * Math.cos(yaw), yaw, slot, 2.4);
    this.lit.push(...place([{ g: box(2.5, 0.7, 0.06), c: 0x7c4f24, p: [0, 3.0, 0.58] }], x, z, yaw));
  }

  /** The merged name plates (one geometry), or null when there are none. */
  plateGeometry(): THREE.BufferGeometry | null {
    if (this.plates.length === 0) return null;
    const merged = mergeGeometries(this.plates, false);
    for (const g of this.plates) g.dispose();
    this.plates.length = 0;
    return merged;
  }
}
