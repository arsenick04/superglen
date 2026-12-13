import * as THREE from 'three';
import { showCityTree, type CityLayout } from './CityData';

// One linear 1 MiB mask shared by the island, roads and plaza. No geometry, depth
// pass or download. X/Z world projection keeps all overlapping paving layers aligned.
export const SHADE_SPAN = 384;
const SIZE = 1024;
const SCALE = SIZE / SHADE_SPAN;

export function groundShade(city: CityLayout, light: THREE.Vector3, existing?: THREE.DataTexture): THREE.DataTexture {
  const pixels = existing ? (existing.image.data as Uint8Array).fill(0) : new Uint8Array(SIZE * SIZE);
  // Rounded boxes with a smooth penumbra. Keep the strongest stamp where they
  // overlap so a cluster of trees cannot turn the ground black.
  function stamp(x: number, z: number, halfW: number, halfD: number, blur: number, opacity: number): void {
    const u = SIZE / 2 + x * SCALE - 0.5, v = SIZE / 2 + z * SCALE - 0.5;
    const w = halfW * SCALE, d = halfD * SCALE, r = blur * SCALE;
    const left = Math.max(0, Math.ceil(u - w - r)), right = Math.min(SIZE - 1, u + w + r);
    const top = Math.max(0, Math.ceil(v - d - r)), bottom = Math.min(SIZE - 1, v + d + r);
    for (let j = top; j <= bottom; j++) {
      const dz = Math.max(0, Math.abs(j - v) - d);
      for (let i = left; i <= right; i++) {
        const dx = Math.max(0, Math.abs(i - u) - w);
        const t = Math.max(0, 1 - (dx * dx + dz * dz) / (r * r));
        const k = j * SIZE + i;
        pixels[k] = Math.max(pixels[k], Math.round(255 * opacity * t * t));
      }
    }
  }
  // Limit the reach of these soft shadows on slopes. Dynamic shadows still
  // supply the fine silhouette on devices with prop shadows enabled.
  const sx = -light.x / Math.max(26, light.y), sz = -light.z / Math.max(26, light.y);
  for (const b of city.buildings) {
    const w = b.w / 2, d = b.d / 2;
    stamp(b.x, b.z, w, d, 1.8, 0.83);
    const reach = Math.min(b.wall, 6);
    for (let i = 1; i <= 4; i++) {
      const h = reach * i / 4;
      stamp(b.x + sx * h, b.z + sz * h, w, d, 0.65 + h * 0.16, 0.58 - i * 0.045);
    }
  }
  for (const t of city.trees) {
    if (!showCityTree(t)) continue;
    stamp(t.x, t.z, 0, 0, 1.24 * t.s, 0.88);
    // Overlapping lobes approximate the crown even on mobile without prop shadows.
    const r = t.s * (t.kind === 'pine' ? 0.78 : 1);
    const x = t.x + 3.1 * sx * t.s, z = t.z + 3.1 * sz * t.s;
    stamp(x, z, 0, 0, 2.6 * r, 0.52);
    for (let i = 0; i < 5; i++) {
      const a = t.x + t.z * 3 + i * 1.257;
      stamp(x + Math.cos(a) * r, z + Math.sin(a) * r, 0, 0, 1.48 * r, 0.42);
    }
  }
  for (const b of city.benches) stamp(b.x, b.z, b.alongX ? 0.8 : 0.2, b.alongX ? 0.2 : 0.8, 0.76, 0.64);
  for (const l of city.lamps) stamp(l.x, l.z, 0, 0, 0.76, 0.75);
  const tex = existing ?? new THREE.DataTexture(pixels, SIZE, SIZE, THREE.RedFormat);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
