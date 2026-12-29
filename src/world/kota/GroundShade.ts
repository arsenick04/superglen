import * as THREE from 'three';
import { showCityTree, type CityLayout } from './CityData';
import { GREEN_PLAN, natureSize } from './CityNature';

// One linear 1 MiB mask shared by the island, roads and plaza. No geometry, depth
// pass or download. X/Z world projection keeps all overlapping paving layers aligned.
export const SHADE_SPAN = 384;
const SIZE = 1024;
const SCALE = SIZE / SHADE_SPAN;

export function groundShade(city: CityLayout, light: THREE.Vector3, direct: number, existing?: THREE.DataTexture,
  reef?: readonly { x: number; z: number; radius: number }[]): THREE.DataTexture {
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
  // Broad contact under the reef plus a softer lobe away from the light.
  if (reef) for (const p of reef) {
    stamp(p.x, p.z, 0, 0, p.radius + 0.46, 0.87);
    stamp(p.x + sx * 0.52, p.z + sz * 0.52, 0, 0, p.radius + 0.35, direct * 0.53);
  }
  for (const b of city.buildings) {
    const w = b.w / 2, d = b.d / 2;
    stamp(b.x, b.z, w, d, 1.8, 0.83);
    const reach = Math.min(b.wall, 6);
    for (let i = 1; i <= 4; i++) {
      const h = reach * i / 4;
      stamp(b.x + sx * h, b.z + sz * h, w, d, 0.65 + h * 0.16, direct * (0.72 - i * 0.045));
    }
  }
  // Separate root contact from the moving shadow. A low sun stretches the
  // silhouette along the trunk, leaving broken light at the edge of the crown.
  function tree(x: number, z: number, height: number, radius: number): void {
    stamp(x, z, 0, 0, Math.max(0.95, radius * 0.78), 0.88);
    // Diffuse ambient occlusion extends softly across the full canopy footprint
    // ("shade under the trees"), even when rain softens directional shadows.
    stamp(x, z, 0, 0, radius * 1.64, 0.40);
    const dx = sx * height * 0.76;
    const dz = sz * height * 0.76;
    const steps = Math.ceil(Math.hypot(dx, dz) * 2.5);
    for (let i = 1; i < steps; i++) {
      const f = i / steps;
      stamp(x + dx * f, z + dz * f, 0, 0, 0.46 + f * 0.24, direct * (0.64 - f * 0.24));
    }
    // The crown occupies a range of heights. Spread its soft shadow along
    // the light vector so trees cast inviting dappled shade across sidewalks & roads.
    for (let i = -2; i <= 2; i++) {
      const stretch = 1 + i * 0.125;
      stamp(x + dx * stretch, z + dz * stretch, 0, 0, radius * 1.32, direct * (0.80 - 0.08 * Math.abs(i)));
    }
    for (let i = 0; i < 7; i++) {
      const a = x + z * 3 + i * 2.4;
      const f = 0.92 + 0.07 * (i % 3);
      stamp(x + dx * f + Math.cos(a) * radius * 0.68, z + dz * f + Math.sin(a) * radius * 0.68,
        0, 0, radius * 0.76, direct * 0.63);
    }
  }
  for (const t of city.trees) {
    if (!showCityTree(t)) continue;
    tree(t.x, t.z, 4.5 * t.s, t.s * (t.kind === 'pine' ? 1.24 : 1.8));
  }
  // GREEN_PLAN also includes decorative trees and the small plants that never
  // enter the dynamic shadow pass. Reuse the dimensions of their loaded models.
  for (const p of GREEN_PLAN) {
    if (p.id === 'grass') continue;
    const size = natureSize(p.id);
    if (!size) continue;
    const height = p.s * size.y;
    const width = p.s * (p.w ?? 1);
    if (p.id === 'tree_a' || p.id === 'pine_a') {
      tree(p.x, p.z, height, height * (p.w ?? 1) * (p.id === 'pine_a' ? 0.24 : 0.33));
    } else {
      const radius = Math.max(0.54, Math.max(size.x, size.z) * width * 0.68);
      stamp(p.x, p.z, 0, 0, radius, 0.84);
      stamp(p.x + sx * height * 0.48, p.z + sz * height * 0.48, 0, 0, radius, direct * 0.60);
    }
  }
  for (const b of city.benches) stamp(b.x, b.z, b.alongX ? 0.86 : 0.24, b.alongX ? 0.24 : 0.86, 0.84, 0.70);
  for (const l of city.lamps) stamp(l.x, l.z, 0, 0, 0.82, 0.78);
  const tex = existing ?? new THREE.DataTexture(pixels, SIZE, SIZE, THREE.RedFormat);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
