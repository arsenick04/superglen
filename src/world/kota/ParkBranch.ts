import * as THREE from 'three';
import { registerTemplate, type Sh } from './CityMesher';

let branch: Sh | undefined;

// Unit bough along +X. The moss ridge sits at the collider top and the bark curves under it.
export function parkBranch(): Sh {
  if (branch !== undefined) return branch;
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  // Cross sections taper to a blunt tip and bend slightly across the limb.
  const rings = [[-0.5, 0.50, 0, 1], [-0.21, 0.48, 0.02, 0.98],
    [0.14, 0.43, -0.06, 0.86], [0.41, 0.39, 0.06, 0.74], [0.5, 0.26, 0.04, 0.60]];
  const profile = [
    [-0.79, 0, 69, 128, 23], [0, 0, 156, 201, 47], [0.79, 0, 80, 141, 26],
    [1, 0.25, 104, 45, 15], [0.71, 0.80, 68, 27, 9], [0, 1, 42, 15, 6],
    [-0.71, 0.80, 68, 27, 9], [-1, 0.25, 104, 45, 15],
  ];
  const n = profile.length;
  for (const [i, [x, width, bend, depth]] of rings.entries()) {
    for (const [j, [z, drop, r, g, b]] of profile.entries()) {
      pos.push(x, 0.5 - drop * depth, bend + z * width);
      col.push(r, g, b);
      if (i > 0) {
        const v = (i - 1) * n + j, next = (i - 1) * n + (j + 1) % n;
        idx.push(v, next, v + n, next, next + n, v + n);
      }
    }
  }
  // End grain. The opposite end is inside the trunk.
  const end = pos.length / 3;
  pos.push(0.5, 0.22, 0.04);
  col.push(220, 120, 43);
  for (let j = 0; j < n; j++) idx.push(end, end - n + j, end - n + (j + 1) % n);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  branch = registerTemplate(Float32Array.from(pos), Float32Array.from(geo.getAttribute('normal').array),
    Uint8Array.from(col), Uint16Array.from(idx));
  geo.dispose();
  return branch;
}
