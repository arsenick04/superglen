import { RIVER_DOCKS, riverCenterX, riverHalfWidth, riverSlopeDXDZ } from './CityRiver';
import { terrainHeight, TERRAIN_SIZE, TERRAIN_CELLS } from './CityTerrain';

// Sample the triangular mesh, not the continuous height function or a
// sea-level clamp. The difference at a carved bank can exceed a metre.
function bankY(x: number, z: number): number {
  const step = TERRAIN_SIZE / TERRAIN_CELLS;
  const x0 = Math.floor(x / step) * step, z0 = Math.floor(z / step) * step;
  const u = (x - x0) / step, v = (z - z0) / step;
  const b = terrainHeight(x0 + step, z0), c = terrainHeight(x0, z0 + step);
  const y = u + v <= 1
    ? terrainHeight(x0, z0) * (1 - u - v) + b * u + c * v
    : terrainHeight(x0 + step, z0 + step) * (u + v - 1) + b * (1 - v) + c * (1 - u);
  return y - 0.022; // inland mesh inset in buildIslandTerrainMesh
}

function bankSpot(z: number, dir: number, setback: number) {
  const x = riverCenterX(z) - dir * (riverHalfWidth(z) + setback) * Math.hypot(1, riverSlopeDXDZ(z));
  return { x, y: bankY(x, z), z, dir, dock: false };
}

// Choose flat reaches with room for both the feet and the equipment.
// A horizontal offset from a steep bend is not the distance to its bank.
export const FISHING_SPOTS = [
  ...RIVER_DOCKS.map(d => ({
    x: d.x - d.side * (d.length / 2 - 0.9), y: d.deckY, z: d.z + d.width / 2 - 1.1, dir: -d.side, dock: true,
  })),
  bankSpot(-11, 1, 2.75), bankSpot(24, -1, 2.75),
  bankSpot(60.5, 1, 3.55), bankSpot(112, -1, 3.55),
];
