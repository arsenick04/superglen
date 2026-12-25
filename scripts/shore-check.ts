/** Run with node --import tsx scripts/shore-check.ts. Test the actual visible meshes. */
import { strict as assert } from 'node:assert';
import * as THREE from 'three';
import { FISHING_SPOTS } from '../src/world/kota/FishingSpots';
import { inRiverChannel, RIVER_DOCKS, riverWaterY } from '../src/world/kota/CityRiver';
import { islandCoastDist, mountainRimWeight } from '../src/world/kota/CityTerrain';
import { buildIslandTerrainMesh, buildMountainsAndIslets, NORTH_FENCE_Z, SWIM_BUOY_COAST_DIST } from '../src/world/kota/IslandScenery';

const terrain = buildIslandTerrainMesh(new THREE.MeshBasicMaterial());
const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
assert.equal(FISHING_SPOTS.length, 6);
for (const spot of FISHING_SPOTS) {
  // Include both soles, the bucket and the tackle box.
  for (const [dx, dz] of [[0, 0], [0, 0.16], [0, -0.16], [-0.29, 0.56], [-0.36, -0.51]]) {
    const x = spot.x + dx * spot.dir, z = spot.z + dz * spot.dir;
    if (spot.dock) {
      assert(RIVER_DOCKS.some(d => Math.abs(x - d.x) < d.length / 2 - 0.2 &&
        Math.abs(z - d.z) < d.width / 2 - 0.2 && spot.y === d.deckY));
    } else {
      ray.ray.origin.set(x, 20, z);
      const y = ray.intersectObject(terrain)[0].point.y;
      assert(Math.abs(y - spot.y) < 0.04 && y > riverWaterY(z) && !inRiverChannel(x, z, 0.5),
        'Unsupported angler or gear at ' + [x, z, y, spot.y]);
    }
  }
}

// Sample each face of the irregular backdrop, including face interiors. Leave
// at least 12 metres beyond the buoy rope for the camera to swing behind Glen.
const mountains = buildMountainsAndIslets().geometry;
const pos = mountains.getAttribute('position'), index = mountains.getIndex()!.array;
let nearest = Infinity;
for (let i = 0; i < index.length; i += 3) {
  const a = index[i], b = index[i + 1], c = index[i + 2];
  for (let u = 0; u <= 6; u++) for (let v = 0; v <= 6 - u; v++) {
    const w = 6 - u - v;
    const x = (u * pos.getX(a) + v * pos.getX(b) + w * pos.getX(c)) / 6;
    const z = (u * pos.getZ(a) + v * pos.getZ(b) + w * pos.getZ(c)) / 6;
    if (z < NORTH_FENCE_Z - 12 || mountainRimWeight(x, z) > 0.47) continue;
    nearest = Math.min(nearest, islandCoastDist(x, z) - SWIM_BUOY_COAST_DIST);
  }
}
assert(nearest >= 12 && Number.isFinite(nearest), 'Camera clearance ' + nearest);
console.log('Six anglers supported. Minimum sampled clearance beyond swim rope', nearest.toFixed(2), 'm');
