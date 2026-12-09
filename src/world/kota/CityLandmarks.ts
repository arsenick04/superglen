/**
 * Pure-data landmarks metadata for Pulau Kota Botanica Part 3 (no Three.js, no Rapier, no DOM):
 *   - 4 Houses of Worship around Alun-Alun (Masjid, Gereja, Wihara, Pura)
 *   - East Desa Terraced Rice Paddies (Sawah Terasering & wooden Saung)
 *
 * Read safely by `CityData.ts`, `CityPlaces.ts`, `CityBuilder.ts`, `CityMap.ts`, `AlunWorship.ts`, and `RegionalScenery.ts`.
 */

export type WorshipKind = 'masjid' | 'gereja' | 'wihara' | 'pura';

export interface WorshipSite {
  id: WorshipKind;
  name: string;
  x: number;
  z: number;
  w: number;
  d: number;
  yaw: number;
  color: number;
}

export const WORSHIP_SITES: readonly WorshipSite[] = [
  { id: 'masjid', name: 'Masjid Raya Botanica', x: -32, z: -14, w: 9.6, d: 9.6, yaw: Math.PI / 2, color: 0x1e9e68 },
  { id: 'gereja', name: 'Gereja Botanica', x: -32, z: 14, w: 8.8, d: 10.6, yaw: Math.PI / 2, color: 0x4b7bec },
  { id: 'wihara', name: 'Wihara Damai', x: 20, z: -15, w: 8.8, d: 8.4, yaw: -Math.PI / 2, color: 0xd63031 },
  { id: 'pura', name: 'Pura Taman Botanica', x: 19.5, z: 15, w: 8.4, d: 8.0, yaw: -Math.PI / 2, color: 0xe17055 },
];

export function inWorshipSite(x: number, z: number, margin = 1.4): boolean {
  for (const s of WORSHIP_SITES) {
    if (Math.abs(x - s.x) < s.w * 0.5 + margin && Math.abs(z - s.z) < s.d * 0.5 + margin) return true;
  }
  return false;
}

export interface SawahZone {
  id: string;
  name: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  saungX: number;
  saungZ: number;
}

export const SAWAH_ZONES: readonly SawahZone[] = [
  { id: 'sawah-utara', name: 'Sawah Terasering Utara', x0: 129, x1: 145, z0: -39, z1: -11, saungX: 132.5, saungZ: -25 },
  { id: 'sawah-selatan', name: 'Sawah Terasering Selatan', x0: 129, x1: 145, z0: 11, z1: 39, saungX: 132.5, saungZ: 25 },
];

export function inSawahZone(x: number, z: number, margin = 1.2): boolean {
  for (const s of SAWAH_ZONES) {
    if (x > s.x0 - margin && x < s.x1 + margin && z > s.z0 - margin && z < s.z1 + margin) return true;
  }
  return false;
}
