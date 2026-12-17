// Run with node --import tsx scripts/check-collision-cells.ts
import assert from 'node:assert/strict';
import { collisionCells, SceneryColliders } from '../src/world/kota/CollisionCells';
import type { Solid } from '../src/world/kota/CityData';

const scenery = new SceneryColliders();
const q = Math.SQRT1_2;
scenery.addFixedCuboid({ x: 24, y: 1, z: 2 }, { x: -1, y: 3, z: -1 }, { x: 0, y: q, z: 0, w: q });
scenery.addFixedCylinder(3, 2, { x: 1, y: 0, z: 1 });
const ledge: Solid = {
  id: 'ledge', chunk: 0, shape: 'hull', c: [36, 2, 20], s: [1, 1, 1],
  hull: [19, 0, 17, 37, 0, 19, 36, 1, 21, 36, 0, 25],
};
const cells = collisionCells([{ solids: [ledge] }], scenery.solids);
assert.equal(cells.length, 3);
assert.equal(cells.flatMap(cell => cell.solids).length, 3);
function covers(solid: Solid, x: number, z: number) {
  const cell = cells.find(c => c.solids.includes(solid));
  assert.ok(cell);
  const [left, top, right, bottom] = cell.rect;
  assert.ok(left <= x && x <= right && top <= z && z <= bottom, solid.id);
}
covers(scenery.solids[0], -3, -25);
covers(scenery.solids[0], 1, 23);
covers(scenery.solids[1], -1, 1);
covers(scenery.solids[1], 1, 3);
covers(ledge, 19, 17);
covers(ledge, 36, 25);
