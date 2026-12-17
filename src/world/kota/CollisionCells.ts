import type { QuatLike, Vec3Like } from '../../core/Physics';
import { chunkIndex, type Solid } from './CityData';

export type CityCollider = Solid & { rotation?: QuatLike };
export interface CollisionCell {
  rect: [number, number, number, number];
  solids: CityCollider[];
}

// Record static scenery once during construction. Rapier bodies are created only
// around the player. Keep this per level, separate from the cached visual recipes.
export class SceneryColliders {
  readonly solids: CityCollider[] = [];

  addFixedCuboid(h: Vec3Like, p: Vec3Like, rotation?: QuatLike): void {
    this.solids.push({ id: 'scenery' + this.solids.length, chunk: chunkIndex(p.x, p.z),
      shape: 'box', c: [p.x, p.y, p.z], s: [2 * h.x, 2 * h.y, 2 * h.z], rotation });
  }

  addFixedCylinder(h: number, r: number, p: Vec3Like): void {
    this.solids.push({ id: 'scenery' + this.solids.length, chunk: chunkIndex(p.x, p.z),
      shape: 'cyl', c: [p.x, p.y, p.z], s: [2 * r, 2 * h, 2 * r] });
  }
}

// Each shape belongs to one cell. Expand its bounds to the actual geometry so
// long ramps, roof overhangs and colliders crossing cell boundaries load in time.
export function collisionCells(chunks: { solids: Solid[] }[], scenery: CityCollider[]) {
  const cells = new Map<string, CollisionCell>();
  function add(s: CityCollider) {
    const [x, , z] = s.c;
    const key = Math.floor(x / 12) + ',' + Math.floor(z / 12);
    let cell = cells.get(key);
    if (!cell) {
      cell = { rect: [x, z, x, z], solids: [] };
      cells.set(key, cell);
    }
    cell.solids.push(s);
    const r = cell.rect;
    const radius = s.rotation ? Math.hypot(...s.s) / 2 : 0;
    const w = radius || s.s[0] / 2, d = radius || s.s[2] / 2;
    r[0] = Math.min(r[0], x - w);
    r[1] = Math.min(r[1], z - d);
    r[2] = Math.max(r[2], x + w);
    r[3] = Math.max(r[3], z + d);
    if (s.hull) for (let i = 0; i < s.hull.length; i += 3) {
      r[0] = Math.min(r[0], s.hull[i]);
      r[1] = Math.min(r[1], s.hull[i + 2]);
      r[2] = Math.max(r[2], s.hull[i]);
      r[3] = Math.max(r[3], s.hull[i + 2]);
    }
  }
  for (const chunk of chunks) for (const s of chunk.solids) add(s);
  for (const s of scenery) add(s);
  return Array.from(cells.values());
}
