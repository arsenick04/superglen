import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * Sea life models: Quaternius "Animated Fish Pack" (CC0) baked by scripts/build-sea-models.mjs into ONE small static GLB
 * (`public/models/sea/sea.glb`, no skeleton: the game wiggles the instanced meshes in the vertex shader).
 * Every geometry is oriented along +Z (head +Z, tail -Z), Y up, with vertex colours. Fish are ~1.2 long, the manta ~3.4 wide.
 * Loading never fails the level: callers keep their procedural model until (and unless) this resolves with a geometry.
 */
export type SeaModelName = 'fish_a' | 'idol' | 'cardinal' | 'manta';

let promise: Promise<Map<SeaModelName, THREE.BufferGeometry>> | null = null;

export function loadSeaModels(): Promise<Map<SeaModelName, THREE.BufferGeometry>> {
  promise ??= new Promise((resolve) => {
    const out = new Map<SeaModelName, THREE.BufferGeometry>();
    // All callers display stand-ins while loading. Resolving an empty map on a
    // timer would discard successful decodes on slow connections for the whole dive.
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    loader.load(
      `${import.meta.env.BASE_URL}models/sea/sea.glb`,
      (gltf) => {
        for (const name of ['fish_a', 'idol', 'cardinal', 'manta'] as const) {
          const mesh = gltf.scene.getObjectByName(name) as THREE.Mesh | undefined;
          const g = mesh?.isMesh ? mesh.geometry : null;
          if (g && g.getAttribute('position') && g.getAttribute('color')) out.set(name, g);
        }
        resolve(out);
      },
      undefined,
      () => {
        resolve(out);
      },
    );
  });
  return promise;
}
