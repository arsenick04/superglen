import * as THREE from 'three';
import { registerTemplate, type Sh } from './CityMesher';

// Taman Selatan only. Keep visual path, painted verge and flower beds on the same curves.
export const groveX = -72.5;
export const groveZ = 72.5;
export const onGroveLawn = (x: number, z: number) => Math.abs(x - groveX) < 14 && Math.abs(z - groveZ) < 14;
export const groveStride = 1.35;
export const bend = (t: number) => 0.64 * Math.sin(t * 0.54) * Math.min(1, Math.abs(t) / 4);

export function eachBed(add: (x: number, z: number, side: number, index: number) => void) {
  for (const side of [-1, 1]) {
    for (let j = 0; j < 11; j++) {
      const z = 60 + j * 2.44;
      if (Math.abs(z - groveZ) < 2 || Math.abs(z - groveZ - side * 2.2) < 1.5) continue;
      add(groveX + bend(z - groveZ) + side * (1.94 + Math.sin(j * 1.6) * 0.39), z, side, j);
    }
  }
}

// Three irregular rings and a flat cap. The buried bottom doesn't need faces.
export function wornStone(w: number, d: number, seed: number) {
  const positions: number[] = [],
    indices: number[] = [];
  const axis = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.64);
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    const r = 0.5 + 0.045 * Math.sin(a * 3 + seed * 17);
    const x = w * axis(Math.cos(a)) * r,
      z = d * axis(Math.sin(a)) * r;
    positions.push(x, -0.08, z, x, 0.018, z, x * 0.81, 0.052, z * 0.8);
    const v = 3 * i,
      n = 3 * ((i + 1) % 10);
    for (let j = 0; j < 2; j++) indices.push(v + j, v + j + 1, n + j, n + j, v + j + 1, n + j + 1);
    indices.push(30, n + 2, v + 2);
  }
  positions.push(0, 0.052, 0);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Keep petals and pollen together when the local chunk unloads. Share the template across level visits.
let flower: Sh | undefined;
export function groveFlower(): Sh {
  if (flower !== undefined) return flower;
  const positions: number[] = [0, 0, 0],
    indices: number[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    const r = i % 2 ? 0.098 : 0.178;
    const x = Math.cos(a) * r;
    positions.push(x, i % 2 ? 0.017 : 0.056, Math.sin(a) * r);
    const next = 1 + ((i + 1) % 10);
    indices.push(0, next, i + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  flower = registerTemplate(
    Float32Array.from(positions),
    Float32Array.from(geo.getAttribute('normal').array),
    new Uint8Array(positions.length).fill(255),
    Uint16Array.from(indices),
  );
  geo.dispose();
  return flower;
}

// Five low blades in a fan. Opposing faces keep the silhouette visible from either path.
let tuft: Sh | undefined;
export function groveTuft(): Sh {
  if (tuft !== undefined) return tuft;
  const positions: number[] = [], normals: number[] = [], colors: number[] = [], indices: number[] = [];
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.037, z = (i % 2) * 0.06;
    positions.push(x - 0.032, -0.025, z, x + 0.032, -0.025, z, x * 2.4, 0.3 - Math.abs(x) * 1.8, z + 0.045);
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    colors.push(48, 90, 58, 48, 90, 58, 255, 255, 198);
    const v = i * 3;
    indices.push(v, v + 1, v + 2, v + 2, v + 1, v);
  }
  tuft = registerTemplate(Float32Array.from(positions), Float32Array.from(normals), Uint8Array.from(colors), Uint16Array.from(indices));
  return tuft;
}
