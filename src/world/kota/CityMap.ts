import type { MapSource } from '../MapSource';
import { CITY, CITY_LAYOUT, DISTRICTS, type DistrictId } from './CityData';
import { SAWAH_ZONES, WORSHIP_SITES } from './CityLandmarks';
import { CITY_UNDERPASSES, RIVER_BRIDGES, riverCenterX, riverHalfWidth } from './CityRiver';
import { islandCoastDist, mountainRimWeight } from './CityTerrain';

const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
const MAP_FONT = '"Arial Rounded MT Bold", "Nunito", "Quicksand", ui-rounded, system-ui, -apple-system, sans-serif';

/** Landmark kinds that get a crisp vector icon on the map. */
type Glyph =
  | 'tower'
  | 'school'
  | 'bank'
  | 'hospital'
  | 'gudang'
  | 'home'
  | 'secret'
  | 'pasar'
  | 'mall'
  | 'zoo'
  | 'savana'
  | 'orchard'
  | 'beach';

/** Landmarks the child needs on the small minimap; towers & warehouse stay off the minimap. */
const MINI_GLYPHS: ReadonlySet<Glyph> = new Set<Glyph>([
  'school',
  'bank',
  'hospital',
  'home',
  'secret',
  'pasar',
  'mall',
  'zoo',
  'savana',
  'orchard',
  'beach',
]);

/** Landmarks that get a clean pill label on the big map. */
const LABELLED: ReadonlySet<Glyph> = new Set<Glyph>([
  'school',
  'bank',
  'hospital',
  'home',
  'secret',
  'pasar',
  'mall',
  'gudang',
]);

/** Subtle district watermark anchors in open corners/quadrants so they never fight landmark pins. */
const NAME_AT: Record<DistrictId, readonly [number, number]> = {
  perumahan: [-106, 128],
  sekolah: [-102, -134],
  alun: [0, -32],
  pasar: [108, 36],
  bank: [0, 134],
  bukit: [104, -134],
};

interface Mark {
  x: number;
  z: number;
  glyph: Glyph;
  color: number;
  name: string;
}

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function buildMarks(): Mark[] {
  const L = CITY_LAYOUT;
  const poiName = new Map(L.pois.map((p) => [p.id, p.name]));
  const color = (d: DistrictId): number => DISTRICTS.find((x) => x.id === d)?.color ?? 0xffffff;
  const out: Mark[] = [];
  for (const b of L.buildings) {
    if (b.kind === 'oldBarongsai') continue;
    const glyph: Glyph | null =
      b.kind === 'tower'
        ? 'tower'
        : b.kind === 'school'
          ? 'school'
          : b.kind === 'bank'
            ? 'bank'
            : b.kind === 'hospital'
              ? 'hospital'
              : b.kind === 'gudang'
                ? 'gudang'
                : b.kind === 'pasar'
                  ? 'mall'
                  : null;
    if (!glyph) continue;
    out.push({ x: b.x, z: b.z, glyph, color: color(b.district), name: poiName.get(b.id) ?? '' });
  }
  const pasarKios = L.pois.find((p) => p.id === 'pasarKios');
  if (pasarKios) out.push({ x: pasarKios.x, z: pasarKios.z, glyph: 'pasar', color: 0xff9f43, name: pasarKios.name });
  const home = L.pois.find((p) => p.id === 'rumahGlen');
  if (home) out.push({ x: home.x, z: home.z, glyph: 'home', color: 0xe8453c, name: home.name });
  return out;
}

/**
 * Kota Botanica illustrated map: clean pastel districts, crisp vector landmark pins,
 * decluttered rounded pill labels (collision-avoided), and Part 2 adventure gateways.
 */
export class CityMap implements MapSource {
  /** Wider than the town grid so the organic sandy beaches & shallow swimming sea frame the island on both full map and minimap. */
  readonly half = CITY.half + 32;
  version = 0;
  private readonly marks = buildMarks();
  private readonly secretPos = ((): { x: number; z: number } => {
    const b = CITY_LAYOUT.buildings.find((v) => v.kind === 'oldBarongsai');
    return b ? { x: b.x, z: b.z } : { x: CITY_LAYOUT.lab.door.x, z: CITY_LAYOUT.lab.door.z };
  })();

  /** D3: residents with a mission to give (both maps) and parked bikes (full map only). Null: nothing of that yet. */
  d3: {
    residents(): { x: number; z: number }[];
    bikes(): { x: number; z: number }[];
    care?(): { x: number; z: number; kind: 'stall' | 'rs' }[];
    shop?(): { x: number; z: number };
  } | null = null;

  /** Objective star (set by the level); undefined = follow the objective beam. */
  goal: (() => { x: number; z: number } | null) | undefined = undefined;

  /** Part 2 adventure gateway markers (set when each gate is open). */
  zoo: { x: number; z: number } | null = null;
  savana: { x: number; z: number } | null = null;
  orchard: { x: number; z: number } | null = null;
  beach: { x: number; z: number } | null = null;

  constructor(private readonly found: () => boolean) {}

  /** The hidden building or gates changed: redraw the static layer. */
  invalidate(): void {
    this.version++;
  }

  shownSecret(): { x: number; z: number } | null {
    return this.found() ? this.secretPos : null;
  }

  draw(g: CanvasRenderingContext2D, px: number, big: boolean, viewportPx = px): void {
    const L = CITY_LAYOUT;
    const mapHalf = this.half;
    const k = px / (mapHalf * 2);
    const X = (x: number): number => (x + mapHalf) * k;
    const Z = (z: number): number => (z + mapHalf) * k;
    g.clearRect(0, 0, px, px);

    /** Trace the organic Pulau Botanica coastline contour at coast offset `offset` (0 = shore, -8 = inland turf). */
    const traceCoast = (offset: number): void => {
      const steps = 96;
      g.beginPath();
      for (let i = 0; i <= steps; i++) {
        const ang = (i / steps) * Math.PI * 2;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        // Binary-search exact radius where `islandCoastDist(r*ca, r*sa) == offset`!
        let lo = 110;
        let hi = 215;
        for (let it = 0; it < 9; it++) {
          const mid = (lo + hi) * 0.5;
          if (islandCoastDist(mid * ca, mid * sa) < offset) lo = mid;
          else hi = mid;
        }
        const r = (lo + hi) * 0.5;
        const mx = X(r * ca);
        const my = Z(r * sa);
        if (i === 0) g.moveTo(mx, my);
        else g.lineTo(mx, my);
      }
      g.closePath();
    };

    // 1. Tropical azure ocean + turquoise coastal swimming lagoon + buoy boundary + organic golden sandy island silhouette!
    g.fillStyle = '#339ed6';
    g.fillRect(0, 0, px, px);
    traceCoast(17.5);
    g.fillStyle = '#53c8e6';
    g.fill();
    // Subtle red-white dashed coastal swim buoy ring along the swimmable ocean lagoon (matches 3D buoys!)
    g.save();
    g.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    g.lineWidth = Math.max(1.2, px * 0.003);
    g.setLineDash([Math.max(3, px * 0.012), Math.max(3, px * 0.012)]);
    g.stroke();
    g.restore();
    traceCoast(6);
    g.fillStyle = '#89e4f2';
    g.fill();
    // Sandy beach ring framing the island
    traceCoast(0);
    g.fillStyle = '#f2dca4';
    g.fill();

    // Clip inland turf, soft district watercolor washes, roads & river cleanly inside the organic island shore!
    g.save();
    traceCoast(-5);
    g.fillStyle = big ? '#d7efb8' : '#dcedbf';
    g.fill();
    g.clip();

    // Soft organic radial watercolor washes per region (NO rigid dashed 3x3 boxes!).
    const regionWashes: [number, number, number, string][] = [
      [-92, 42, 78, 'rgba(235, 168, 136, 0.28)'], // Perumahan Bandung Homey (warm terracotta hills)
      [-65, -96, 76, 'rgba(116, 185, 255, 0.28)'], // Sekolah (calm sky-blue campus)
      [0, 0, 52, 'rgba(246, 206, 102, 0.30)'], // Alun-Alun (golden civic heart)
      [96, 44, 76, 'rgba(245, 178, 102, 0.28)'], // Pasar & Desa (warm amber market)
      [0, 96, 60, 'rgba(90, 212, 202, 0.26)'], // Metropolitan Bank & RS (crisp cyan)
      [104, -104, 72, 'rgba(92, 176, 86, 0.34)'], // Bukit Barongsai (deep pine forest)
    ];
    for (const [rx, rz, rr, col] of regionWashes) {
      const grad = g.createRadialGradient(X(rx), Z(rz), rr * k * 0.15, X(rx), Z(rz), rr * k);
      grad.addColorStop(0, col);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(X(rx), Z(rz), rr * k, 0, Math.PI * 2);
      g.fill();
    }

    // Subtle topographic highland contour loops for West Bandung Hills & North/NE Mountain Foothills!
    g.strokeStyle = 'rgba(84, 148, 76, 0.26)';
    g.lineWidth = Math.max(1, px / 300);
    for (const [hx, hz, rx, rz] of [[-98, 25, 36, 52], [-96, 88, 30, 36], [102, -102, 34, 34], [-18, -124, 58, 22]] as const) {
      g.beginPath();
      g.ellipse(X(hx), Z(hz), rx * k, rz * k, 0, 0, Math.PI * 2);
      g.stroke();
    }
    // North/NE lush mountain rim shading
    for (let gx = -140; gx <= 140; gx += 28) {
      const mz = -142;
      if (mountainRimWeight(gx, mz) > 0.25) {
        g.beginPath();
        g.arc(X(gx), Z(mz), 28 * k, 0, Math.PI * 2);
        g.fillStyle = 'rgba(72, 152, 74, 0.36)';
        g.fill();
      }
    }

    // 2. Hills, plazas, fields, sand and ponds.
    for (const h of L.hills) {
      g.beginPath();
      g.arc(X(h.x), Z(h.z), h.rBottom * k, 0, Math.PI * 2);
      g.fillStyle = 'rgba(110,186,92,0.52)';
      g.fill();
      g.beginPath();
      g.arc(X(h.x), Z(h.z), h.rTop * k, 0, Math.PI * 2);
      g.fillStyle = 'rgba(82,162,74,0.56)';
      g.fill();
    }
    for (const r of L.ground) {
      if (r.kind !== 'plaza' && r.kind !== 'field' && r.kind !== 'sand') continue;
      g.fillStyle = r.kind === 'plaza' ? '#fff3d1' : r.kind === 'sand' ? '#f7e4b2' : '#c2eba0';
      g.fillRect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * k, (r.z1 - r.z0) * k);
    }
    g.fillStyle = '#5fc5ec';
    for (const p of L.ponds) {
      g.beginPath();
      g.arc(X(p.x), Z(p.z), Math.max(1.5, p.r * k), 0, Math.PI * 2);
      g.fill();
    }

    // 2b. Winding Sungai Botanica flowing north-east mountain spring all the way out to the south tropical sea!
    {
      const step = 4;
      g.beginPath();
      for (let z = -mapHalf; z <= mapHalf; z += step) {
        const rx = X(riverCenterX(z) - riverHalfWidth(z));
        const rz = Z(z);
        if (z === -mapHalf) g.moveTo(rx, rz);
        else g.lineTo(rx, rz);
      }
      for (let z = mapHalf; z >= -mapHalf; z -= step) {
        g.lineTo(X(riverCenterX(z) + riverHalfWidth(z)), Z(z));
      }
      g.closePath();
      g.fillStyle = '#3bb8e6';
      g.fill();
      g.strokeStyle = 'rgba(232, 248, 255, 0.78)';
      g.lineWidth = Math.max(1, px / 240);
      g.stroke();
    }

    // 3. Clean roads (distinct warm gravel color for Pasar market lanes vs crisp white for city avenues!).
    const edge = Math.max(1.3, px / 190);
    g.fillStyle = 'rgba(140,122,94,0.42)';
    for (const r of L.roads) {
      g.fillRect(X(r.x0) - edge, Z(r.z0) - edge, Math.max(1, (r.x1 - r.x0) * k) + edge * 2, Math.max(1, (r.z1 - r.z0) * k) + edge * 2);
    }
    for (const r of L.roads) {
      const rcx = (r.x0 + r.x1) * 0.5;
      const rcz = (r.z0 + r.z1) * 0.5;
      const isPasarGravel = !r.main && rcx > 55 && rcz > -45;
      g.fillStyle = r.main ? '#ffffff' : isPasarGravel ? '#e6cfa3' : '#f7f2e4';
      g.fillRect(X(r.x0), Z(r.z0), Math.max(1, (r.x1 - r.x0) * k), Math.max(1, (r.z1 - r.z0) * k));
    }

    // Release island clip so labels, bridges, and ocean landmarks render crisply!
    g.restore();

    // 3b. Bridge accent bars where avenues & paths cross Sungai Botanica.
    for (const br of RIVER_BRIDGES) {
      const bx = X(br.x);
      const bz = Z(br.z);
      const lenPx = Math.max(4, br.span * k);
      const widPx = Math.max(2.6, br.width * k);
      g.save();
      g.translate(bx, bz);
      if (br.axis === 'z') g.rotate(Math.PI / 2);
      g.fillStyle = '#fff9ec';
      g.strokeStyle = '#c48f45';
      g.lineWidth = Math.max(1, px / 280);
      g.fillRect(-lenPx / 2, -widPx / 2, lenPx, widPx);
      g.strokeRect(-lenPx / 2, -widPx / 2, lenPx, widPx);
      g.restore();
    }
    for (const up of CITY_UNDERPASSES) {
      const ux = X(up.x);
      const uz = Z(up.z);
      const rLen = Math.max(4, up.roofSpan * k);
      const rWid = Math.max(4, (up.width + 1.6) * k);
      g.save();
      g.translate(ux, uz);
      if (up.axis === 'z') g.rotate(Math.PI / 2);
      g.fillStyle = '#7bd36b';
      g.strokeStyle = '#3d6e35';
      g.lineWidth = Math.max(1, px / 280);
      g.fillRect(-rLen / 2, -rWid / 2, rLen, rWid);
      g.strokeRect(-rLen / 2, -rWid / 2, rLen, rWid);
      g.restore();
    }

    // 3c. East Desa terraced rice paddies (Sawah Terasering) & 4 Alun-Alun Houses of Worship badges.
    for (const sz of SAWAH_ZONES) {
      const sx0 = X(sz.x0);
      const sz0 = Z(sz.z0);
      const sw = (sz.x1 - sz.x0) * k;
      const sh = (sz.z1 - sz.z0) * k;
      g.fillStyle = '#9be066';
      g.fillRect(sx0, sz0, sw, sh);
      g.strokeStyle = '#6db344';
      g.lineWidth = Math.max(1, px / 300);
      for (let t = 1; t < 4; t++) {
        const lx = sx0 + (sw * t) / 4;
        g.beginPath();
        g.moveTo(lx, sz0);
        g.lineTo(lx, sz0 + sh);
        g.stroke();
      }
      g.strokeRect(sx0, sz0, sw, sh);
    }
    for (const ws of WORSHIP_SITES) {
      const wx = X(ws.x);
      const wz = Z(ws.z);
      const rad = Math.max(3.5, viewportPx * (big ? 0.017 : 0.045));
      g.save();
      g.beginPath();
      g.arc(wx, wz, rad, 0, Math.PI * 2);
      g.fillStyle = hex(ws.color);
      g.fill();
      g.lineWidth = Math.max(1.2, rad * 0.22);
      g.strokeStyle = '#ffffff';
      g.stroke();
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `900 ${Math.max(6, Math.round(rad * 1.1))}px ${MAP_FONT}`;
      const sym = ws.id === 'masjid' ? 'M' : ws.id === 'gereja' ? 'G' : ws.id === 'wihara' ? 'W' : 'P';
      g.fillText(sym, wx, wz + 0.5);
      g.restore();
    }

    // 4. Subtle uppercase district watermarks BEHIND pins on the big map (zero visual clutter!).
    if (big) {
      g.save();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = 'rgba(92, 66, 38, 0.34)';
      for (const d of DISTRICTS) {
        const at = NAME_AT[d.id];
        const text = (d.id === 'bank' ? 'BANK & RS' : d.name).toUpperCase();
        let size = Math.round(px * 0.028);
        g.font = `900 ${size}px ${MAP_FONT}`;
        const maxW = px * 0.25;
        const w = g.measureText(text).width;
        if (w > maxW) {
          size = Math.floor((size * maxW) / w);
          g.font = `900 ${size}px ${MAP_FONT}`;
        }
        g.fillText(text, X(at[0]), Z(at[1]));
      }
      g.restore();
    }

    // 5. Crisp vector pins (skip tower clutter on full map so landmarks breathe!).
    const R = viewportPx * (big ? 0.031 : 0.098);
    const sec = this.shownSecret();

    // Subtle parked bikes on big map (compact teal pins, drawn underneath landmarks).
    if (big) {
      for (const b of this.d3?.bikes() ?? []) this.bikeGlyph(g, X(b.x), Z(b.z), R * 0.56);
    }

    // Track pin bounding boxes on big map so labels never cover icons or each other.
    const boxes: Box[] = [];
    const reservePin = (cx: number, cy: number, r: number): void => {
      if (!big) return;
      boxes.push({ x0: cx - r * 1.05, y0: cy - r * 1.05, x1: cx + r * 1.05, y1: cy + r * 1.05 });
    };

    for (const m of this.marks) {
      if (m.glyph === 'tower') continue; // omit repetitive towers to keep full map airy & clean
      if (!big && !MINI_GLYPHS.has(m.glyph)) continue;
      const mx = X(m.x);
      const mz = Z(m.z);
      this.glyph(g, mx, mz, R, m.glyph, m.color);
      reservePin(mx, mz, R);
    }
    if (sec) {
      const sx = X(sec.x);
      const sz = Z(sec.z);
      this.glyph(g, sx, sz, R * 1.08, 'secret', 0xf59e0b);
      reservePin(sx, sz, R * 1.08);
    }
    // 4 Part 2 Adventure Gateways
    if (this.zoo) {
      const zx = X(this.zoo.x);
      const zz = Z(this.zoo.z);
      this.glyph(g, zx, zz, R * 1.05, 'zoo', 0x2f9e44);
      reservePin(zx, zz, R * 1.05);
    }
    if (this.savana) {
      const gx = X(this.savana.x);
      const gz = Z(this.savana.z);
      this.glyph(g, gx, gz, R * 1.05, 'savana', 0xe8590c);
      reservePin(gx, gz, R * 1.05);
    }
    if (this.orchard) {
      const gx = X(this.orchard.x);
      const gz = Z(this.orchard.z);
      this.glyph(g, gx, gz, R * 1.05, 'orchard', 0x74b816);
      reservePin(gx, gz, R * 1.05);
    }
    if (this.beach) {
      const gx = X(this.beach.x);
      const gz = Z(this.beach.z);
      this.glyph(g, gx, gz, R * 1.05, 'beach', 0x0c8599);
      reservePin(gx, gz, R * 1.05);
    }

    let shopSpot: { x: number; z: number } | undefined;
    if (this.d3) {
      // On full map, keep healing stalls compact (only RS gets the big hospital pin) to avoid crowding!
      for (const c of this.d3.care?.() ?? []) {
        if (big && c.kind === 'rs') continue; // Hospital pin already marks RS cleanly on big map
        this.careGlyph(g, X(c.x), Z(c.z), R * (big ? 0.52 : 0.55), c.kind);
      }
      shopSpot = this.d3.shop?.();
      if (shopSpot) {
        const sx = X(shopSpot.x);
        const sz = Z(shopSpot.z);
        this.shopGlyph(g, sx, sz, R * (big ? 0.92 : 0.65));
        reservePin(sx, sz, R * 0.92);
      }
      // Mission givers drawn on top so active "!" badges are never hidden.
      for (const q of this.d3.residents()) {
        const qx = X(q.x);
        const qz = Z(q.z);
        this.questGlyph(g, qx, qz, R * (big ? 0.68 : 0.56));
        reservePin(qx, qz, R * 0.68);
      }
    }

    // 6. Decluttered rounded pill labels on the big map (collision-checked & clamped inside canvas!).
    if (big) {
      const fs = Math.max(10, Math.round(px * 0.0235));
      const padX = Math.round(fs * 0.55);
      const pillH = Math.round(fs * 1.52);
      const margin = Math.round(px * 0.02);
      g.font = `800 ${fs}px ${MAP_FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';

      const hits = (b: Box): boolean => {
        for (const o of boxes) {
          if (b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0) return true;
        }
        return false;
      };

      const placePill = (text: string, anchorX: number, anchorY: number, accent: string, pinR: number): void => {
        const tw = g.measureText(text).width;
        const pw = Math.ceil(tw + padX * 2);
        const halfW = pw / 2;
        const halfH = pillH / 2;
        const gap = pinR + halfH + Math.max(4, px * 0.008);

        // Try below, above, right, left, then slight nudges — pick the first collision-free slot!
        const candidates: [number, number][] = [
          [anchorX, anchorY + gap],
          [anchorX, anchorY - gap],
          [anchorX + pinR + halfW + 5, anchorY],
          [anchorX - pinR - halfW - 5, anchorY],
          [anchorX, anchorY + gap + pillH * 0.85],
          [anchorX, anchorY - gap - pillH * 0.85],
        ];
        let bestX = Math.max(margin + halfW, Math.min(px - margin - halfW, anchorX));
        let bestY = Math.max(margin + halfH, Math.min(px - margin - halfH, anchorY + gap));
        for (const [cx0, cy0] of candidates) {
          const cx = Math.max(margin + halfW, Math.min(px - margin - halfW, cx0));
          const cy = Math.max(margin + halfH, Math.min(px - margin - halfH, cy0));
          const box: Box = { x0: cx - halfW - 2, y0: cy - halfH - 2, x1: cx + halfW + 2, y1: cy + halfH + 2 };
          if (!hits(box)) {
            bestX = cx;
            bestY = cy;
            break;
          }
        }
        boxes.push({ x0: bestX - halfW - 2, y0: bestY - halfH - 2, x1: bestX + halfW + 2, y1: bestY + halfH + 2 });

        // Draw crisp rounded pill with subtle drop shadow & colored accent rim.
        const rx = bestX - halfW;
        const ry = bestY - halfH;
        const rad = halfH;
        g.save();
        g.shadowColor = 'rgba(30, 20, 10, 0.22)';
        g.shadowBlur = Math.max(3, px * 0.006);
        g.shadowOffsetY = Math.max(1.5, px * 0.003);
        g.beginPath();
        g.roundRect(rx, ry, pw, pillH, rad);
        g.fillStyle = 'rgba(255, 254, 248, 0.96)';
        g.fill();
        g.restore();

        g.beginPath();
        g.roundRect(rx, ry, pw, pillH, rad);
        g.lineWidth = Math.max(1.5, px * 0.0028);
        g.strokeStyle = accent;
        g.stroke();

        g.fillStyle = '#243047';
        g.fillText(text, bestX, bestY + 0.5);
      };

      // Priority order: Part 2 gateways & key story landmarks first so they get ideal spots!
      if (this.zoo) placePill('Kebun Binatang', X(this.zoo.x), Z(this.zoo.z), '#2f9e44', R * 1.05);
      if (this.savana) placePill('Padang Savana', X(this.savana.x), Z(this.savana.z), '#e8590c', R * 1.05);
      if (this.orchard) placePill('Kebun Buah', X(this.orchard.x), Z(this.orchard.z), '#74b816', R * 1.05);
      if (this.beach) placePill('Pantai Botanica', X(this.beach.x), Z(this.beach.z), '#0c8599', R * 1.05);
      if (sec) placePill('Lab Nino', X(sec.x), Z(sec.z), '#e69500', R * 1.08);
      if (shopSpot) placePill('Toko Mainan', X(shopSpot.x), Z(shopSpot.z), '#8e4fd8', R * 0.92);
      placePill('Pantai Selatan', X(24), Z(154), '#0ea5e9', R * 0.9);

      for (const m of this.marks) {
        if (!m.name || !LABELLED.has(m.glyph)) continue;
        const shortName =
          m.glyph === 'school'
            ? 'Sekolah'
            : m.glyph === 'hospital'
              ? 'Rumah Sakit'
              : m.glyph === 'home'
                ? 'Rumah Glen'
                : m.name;
        placePill(shortName, X(m.x), Z(m.z), hex(m.color), R);
      }
    }
  }

  /** Helper: circular white pin with soft drop shadow & colored border. */
  private pinDisc(g: CanvasRenderingContext2D, x: number, y: number, r: number, stroke: string, fill = '#ffffff'): void {
    g.save();
    g.shadowColor = 'rgba(20, 24, 38, 0.25)';
    g.shadowBlur = Math.max(3, r * 0.35);
    g.shadowOffsetY = Math.max(1.5, r * 0.14);
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
    g.restore();

    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.lineWidth = Math.max(1.8, r * 0.22);
    g.strokeStyle = stroke;
    g.stroke();
  }

  /** A resident with a mission: bright orange pin with a bold white "!". */
  private questGlyph(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    this.pinDisc(g, x, y, r, '#ffffff', '#ff922b');
    g.fillStyle = '#ffffff';
    g.fillRect(x - r * 0.14, y - r * 0.56, r * 0.28, r * 0.64);
    g.beginPath();
    g.arc(x, y + r * 0.44, r * 0.17, 0, Math.PI * 2);
    g.fill();
  }

  /** Toko Mainan: white pin with purple ring and red-gold gift box. */
  private shopGlyph(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    this.pinDisc(g, x, y, r, '#8e4fd8');
    g.fillStyle = '#ff5a5f';
    g.fillRect(x - r * 0.46, y - r * 0.12, r * 0.92, r * 0.58);
    g.fillStyle = '#ff7b7f';
    g.fillRect(x - r * 0.54, y - r * 0.36, r * 1.08, r * 0.28);
    g.fillStyle = '#ffd43b';
    g.fillRect(x - r * 0.1, y - r * 0.36, r * 0.2, r * 0.82);
  }

  /** Healing places: compact heart pin. */
  private careGlyph(g: CanvasRenderingContext2D, x: number, y: number, r: number, kind: 'stall' | 'rs'): void {
    this.pinDisc(g, x, y, r, kind === 'stall' ? '#ff9f1c' : '#e53935');
    g.fillStyle = '#ff4d6d';
    g.beginPath();
    g.moveTo(x, y + r * 0.52);
    g.bezierCurveTo(x - r * 0.86, y - r * 0.05, x - r * 0.48, y - r * 0.66, x, y - r * 0.18);
    g.bezierCurveTo(x + r * 0.48, y - r * 0.66, x + r * 0.86, y - r * 0.05, x, y + r * 0.52);
    g.fill();
  }

  /** Parked bike: compact teal dot with tiny bicycle silhouette. */
  private bikeGlyph(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    this.pinDisc(g, x, y, r, '#20c997');
    g.strokeStyle = '#2b3a55';
    g.lineWidth = Math.max(1.1, r * 0.18);
    const w = r * 0.4;
    for (const dx of [-w, w]) {
      g.beginPath();
      g.arc(x + dx, y + r * 0.22, r * 0.24, 0, Math.PI * 2);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(x - w, y + r * 0.22);
    g.lineTo(x - r * 0.04, y - r * 0.24);
    g.lineTo(x + w, y + r * 0.22);
    g.stroke();
  }

  /** Crisp custom vector landmark icon inside a circular badge (consistent on all devices). */
  private glyph(g: CanvasRenderingContext2D, x: number, y: number, r: number, kind: Glyph, color: number): void {
    this.pinDisc(g, x, y, r, hex(color));
    g.save();
    g.translate(x, y);
    switch (kind) {
      case 'home': {
        // Cozy red-roofed house
        g.fillStyle = '#ffe3b3';
        g.fillRect(-r * 0.42, -r * 0.05, r * 0.84, r * 0.55);
        g.fillStyle = '#e8453c';
        g.beginPath();
        g.moveTo(-r * 0.56, 0);
        g.lineTo(0, -r * 0.56);
        g.lineTo(r * 0.56, 0);
        g.closePath();
        g.fill();
        g.fillStyle = '#8b4513';
        g.fillRect(-r * 0.14, r * 0.14, r * 0.28, r * 0.36);
        break;
      }
      case 'school': {
        // Blue-roofed school building with clock
        g.fillStyle = '#ffe8a3';
        g.fillRect(-r * 0.48, -r * 0.08, r * 0.96, r * 0.56);
        g.fillStyle = '#339af0';
        g.beginPath();
        g.moveTo(-r * 0.56, -r * 0.06);
        g.lineTo(0, -r * 0.52);
        g.lineTo(r * 0.56, -r * 0.06);
        g.closePath();
        g.fill();
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.arc(0, -r * 0.22, r * 0.13, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#1c7ed6';
        g.fillRect(-r * 0.14, r * 0.16, r * 0.28, r * 0.32);
        break;
      }
      case 'hospital': {
        // Crisp bold red medical cross
        g.fillStyle = '#e03131';
        g.fillRect(-r * 0.18, -r * 0.5, r * 0.36, r * 1.0);
        g.fillRect(-r * 0.5, -r * 0.18, r * 1.0, r * 0.36);
        break;
      }
      case 'bank': {
        // Classical bank temple with 3 pillars
        g.fillStyle = '#2b59c3';
        g.beginPath();
        g.moveTo(-r * 0.54, -r * 0.16);
        g.lineTo(0, -r * 0.56);
        g.lineTo(r * 0.54, -r * 0.16);
        g.closePath();
        g.fill();
        g.fillRect(-r * 0.52, r * 0.36, r * 1.04, r * 0.15);
        for (const cx of [-0.34, 0, 0.34]) {
          g.fillRect(cx * r - r * 0.09, -r * 0.12, r * 0.18, r * 0.46);
        }
        break;
      }
      case 'pasar': {
        // Striped market awning + stall
        g.fillStyle = '#ffd43b';
        g.fillRect(-r * 0.46, 0, r * 0.92, r * 0.48);
        for (let i = 0; i < 4; i++) {
          g.fillStyle = i % 2 === 0 ? '#f03e3e' : '#ffffff';
          g.fillRect(-r * 0.52 + i * r * 0.26, -r * 0.42, r * 0.26, r * 0.42);
        }
        g.fillStyle = '#5c940d';
        g.fillRect(-r * 0.34, r * 0.14, r * 0.68, r * 0.22);
        break;
      }
      case 'mall': {
        // Modern shopping-bag icon for Mall Botanica
        g.strokeStyle = '#ffd43b';
        g.lineWidth = Math.max(1.8, r * 0.16);
        g.beginPath();
        g.arc(0, -r * 0.18, r * 0.24, Math.PI, 0);
        g.stroke();
        g.fillStyle = '#7950f2';
        g.fillRect(-r * 0.44, -r * 0.18, r * 0.88, r * 0.68);
        g.fillStyle = '#ffd43b';
        g.fillRect(-r * 0.32, r * 0.04, r * 0.64, r * 0.18);
        break;
      }
      case 'gudang': {
        // Wooden cargo crate
        g.fillStyle = '#c07a3b';
        g.fillRect(-r * 0.44, -r * 0.4, r * 0.88, r * 0.82);
        g.strokeStyle = '#7c4a1d';
        g.lineWidth = Math.max(1.5, r * 0.12);
        g.strokeRect(-r * 0.44, -r * 0.4, r * 0.88, r * 0.82);
        g.beginPath();
        g.moveTo(-r * 0.44, -r * 0.4);
        g.lineTo(r * 0.44, r * 0.42);
        g.stroke();
        break;
      }
      case 'secret': {
        // Golden Lab Nino / Barongsai star crest
        g.fillStyle = '#f59e0b';
        g.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = (i * Math.PI) / 5 - Math.PI / 2;
          const rad = i % 2 === 0 ? r * 0.58 : r * 0.28;
          if (i === 0) g.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        g.closePath();
        g.fill();
        g.fillStyle = '#e03131';
        g.beginPath();
        g.arc(0, 0, r * 0.18, 0, Math.PI * 2);
        g.fill();
        break;
      }
      case 'zoo': {
        // Friendly green animal paw print
        g.fillStyle = '#2f9e44';
        g.beginPath();
        g.ellipse(0, r * 0.18, r * 0.3, r * 0.24, 0, 0, Math.PI * 2);
        g.fill();
        for (const [tx, ty] of [[-0.36, -0.14], [-0.13, -0.34], [0.13, -0.34], [0.36, -0.14]]) {
          g.beginPath();
          g.arc(tx * r, ty * r, r * 0.13, 0, Math.PI * 2);
          g.fill();
        }
        break;
      }
      case 'savana': {
        // Golden savanna sun & acacia silhouette
        g.fillStyle = '#f59e0b';
        g.beginPath();
        g.arc(0, -r * 0.12, r * 0.32, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#5c3c10';
        g.fillRect(-r * 0.06, r * 0.05, r * 0.12, r * 0.42);
        g.fillStyle = '#74b816';
        g.beginPath();
        g.ellipse(0, 0, r * 0.46, r * 0.15, 0, 0, Math.PI * 2);
        g.fill();
        break;
      }
      case 'orchard': {
        // Bright red apple + green leaf
        g.fillStyle = '#e03131';
        g.beginPath();
        g.arc(0, r * 0.12, r * 0.38, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#40c057';
        g.beginPath();
        g.ellipse(r * 0.18, -r * 0.32, r * 0.2, r * 0.11, -0.5, 0, Math.PI * 2);
        g.fill();
        break;
      }
      case 'beach': {
        // Turquoise ocean waves + warm sun
        g.fillStyle = '#ffd43b';
        g.beginPath();
        g.arc(r * 0.2, -r * 0.26, r * 0.2, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#0c8599';
        g.lineWidth = Math.max(2, r * 0.16);
        g.lineCap = 'round';
        for (const wy of [0.06, 0.32]) {
          g.beginPath();
          g.moveTo(-r * 0.44, wy * r);
          g.quadraticCurveTo(-r * 0.22, (wy - 0.16) * r, 0, wy * r);
          g.quadraticCurveTo(r * 0.22, (wy + 0.16) * r, r * 0.44, wy * r);
          g.stroke();
        }
        break;
      }
      default:
        break;
    }
    g.restore();
  }
}
