/** node --import tsx scripts/reef-check.ts — sample the actual animation and terrain without WebGL. */
import { strict as assert } from 'node:assert';
import * as THREE from 'three';
import type { LevelContext } from '../src/world/Level';
import { SceneryColliders } from '../src/world/kota/CollisionCells';
import { islandCoastDist, SEA_LEVEL, terrainHeight } from '../src/world/kota/CityTerrain';
import { mountMapBoundariesAndReef, solveCoastRadius, SWIM_BUOY_COAST_DIST } from '../src/world/kota/IslandScenery';
import { ReefLife } from '../src/world/kota/ReefLife';

const root = new THREE.Group();
const plants = mountMapBoundariesAndReef({ root, onDispose() {} } as LevelContext, new SceneryColliders());
const animals = new ReefLife(root, plants);
const camera = new THREE.PerspectiveCamera(75, 2, 0.1, 60);
const matrix = new THREE.Matrix4(), p = new THREE.Vector3();
const batches = root.children.filter((o): o is THREE.InstancedMesh => o instanceof THREE.InstancedMesh);
assert.equal(batches.length, 4);
let samples = 0;
const seen = [new Set(), new Set(), new Set()];
for (let i = 0; i <= 108; i++) {
  const angle = Math.PI * i / 100 - 0.05;
  const r = solveCoastRadius(angle, 14);
  const x = r * Math.cos(angle), z = r * Math.sin(angle);
  camera.position.set(x, SEA_LEVEL + 3, z);
  camera.lookAt(x, SEA_LEVEL - 1, z);
  for (let k = 0; k < 110; k++) {
    animals.update(0.2, camera, true);
    for (const mesh of batches) {
      assert.equal(mesh.visible, mesh.count > 0);
      const jelly = mesh.name === 'reef-jelly', turtle = mesh.name === 'reef-turtle';
      for (let j = 0; j < mesh.count; j++) {
        seen[Math.floor(i / 37)].add(mesh.name);
        mesh.getMatrixAt(j, matrix);
        p.setFromMatrixPosition(matrix);
        const scale = matrix.getMaxScaleOnAxis();
        const radius = scale * (turtle ? 0.9 : jelly ? 0.39 : 0.68);
        const height = scale * (turtle ? 0.32 : jelly ? 0.35 : 0.42);
        assert(p.y + height < SEA_LEVEL);
        assert(p.y - (jelly ? 0.77 * scale : height) > terrainHeight(p.x, p.z));
        assert(islandCoastDist(p.x, p.z) + radius < SWIM_BUOY_COAST_DIST);
        for (const a of plants) assert((p.x - a.x) ** 2 + (p.z - a.z) ** 2 > (a.radius + radius) ** 2);
        samples++;
      }
    }
  }
}
for (const region of seen) assert.equal(region.size, 4, 'Expected both fish, turtle and jelly on each coast');
animals.update(1 / 60, camera, false);
assert(batches.every(m => !m.visible && !m.count));
animals.dispose();
assert(batches.every(m => !m.parent));
console.log(samples, 'animal positions checked across east, south and west beaches');
