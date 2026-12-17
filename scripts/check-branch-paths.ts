// Run with node --import tsx scripts/check-branch-paths.ts
import { CITY_LAYOUT } from '../src/world/kota/CityData';
import { clearOfBranches, walkOffset, walkSections } from '../src/world/kota/BranchPaths';

let samples = 0, sections = 0;
for (const road of CITY_LAYOUT.roads) {
  const x = road.x1 - road.x0 > road.z1 - road.z0;
  for (const dir of [-1, 1]) {
    const c = (x ? road.z0 + road.z1 : road.x0 + road.x1) / 2 + dir * (road.main ? 6.5 : 4.75);
    const line = { ax: x ? 'x' as const : 'z' as const, c, dir,
      a0: (x ? road.x0 : road.z0) + 4, a1: (x ? road.x1 : road.z1) - 4 };
    for (const { a0, a1, bends } of walkSections(line)) {
      sections++;
      for (let s = a0; s <= a1; s += 0.05) {
        for (const jitter of [-0.55, 0, 0.55]) {
          const t = c + walkOffset(bends, s, dir, jitter);
          if (!clearOfBranches(x ? s : t, x ? t : s)) throw Error('Blocked sidewalk at ' + [line.ax, s, t]);
          samples++;
        }
      }
    }
  }
}
if (!samples) throw Error('No walkable sections');
console.log({ samples, sections });
