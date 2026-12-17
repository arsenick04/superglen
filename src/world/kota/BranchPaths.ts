import { CITY_LAYOUT, treePlatforms } from './CityData';

// Enclose the four arms, including clearance for shoulders and swaying hands.
// Generated once, shared by park placement, patrol routes and battle reactions.
const trees = CITY_LAYOUT.trees.flatMap(tree => {
  const steps = treePlatforms(tree);
  if (!steps.length) return [];
  let left = tree.x, right = tree.x, back = tree.z, front = tree.z;
  for (const { center: c, size: s } of steps) {
    left = Math.min(left, c[0] - s[0] / 2);
    right = Math.max(right, c[0] + s[0] / 2);
    back = Math.min(back, c[2] - s[2] / 2);
    front = Math.max(front, c[2] + s[2] / 2);
  }
  return [{ left: left - 0.55, right: right + 0.55, back: back - 0.55, front: front + 0.55 }];
});

export function clearOfBranches(x: number, z: number, w = 0, d = 0): boolean {
  for (let i = 0; i < trees.length; i++) {
    const t = trees[i];
    if (x + w >= t.left && x - w <= t.right && z + d >= t.back && z - d <= t.front) return false;
  }
  return true;
}

interface WalkLine { ax: 'x' | 'z'; c: number; a0: number; a1: number; dir: number }
export interface Bend { from: number; to: number; limit: number }

export function walkSections(line: WalkLine) {
  const x = line.ax === 'x';
  const bends: Bend[] = [];
  for (const t of trees) {
    const lo = x ? t.back : t.left, hi = x ? t.front : t.right;
    const limit = line.dir > 0 ? lo - line.c : line.c - hi;
    if (limit > 0.56 || lo > line.c + 0.9 || hi < line.c - 0.9) continue;
    bends.push({ from: (x ? t.left : t.back) - 0.1, to: (x ? t.right : t.front) + 0.1, limit: limit - 0.03 });
  }
  // Leave a turning space at a fully blocked stretch instead of stepping into traffic.
  const sections = [];
  let a0 = line.a0;
  for (const b of bends.sort((a, b) => a.from - b.from)) {
    if (b.limit >= -0.8 || b.to < a0 || b.from > line.a1) continue;
    if (b.from - a0 >= 9) sections.push({ a0, a1: b.from, bends });
    a0 = Math.max(a0, b.to);
  }
  if (line.a1 - a0 >= 9) sections.push({ a0, a1: line.a1, bends });
  return sections;
}

export function walkOffset(bends: Bend[], s: number, dir: number, jitter: number) {
  let offset = jitter * dir;
  for (let i = 0; i < bends.length; i++) {
    const b = bends[i];
    if (b.limit < -0.8) continue;
    const t = Math.max(0, 1 - Math.max(0, b.from - s, s - b.to) / 2);
    offset = Math.min(offset, 0.56 + (b.limit - 0.56) * t * t * (3 - 2 * t));
  }
  return offset * dir;
}
