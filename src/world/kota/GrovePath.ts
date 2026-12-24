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

// A slightly crowned top, a bevel and a cool recessed foot. Shared vertices
// keep highlights continuous over the worn shoulder.
export function wornStone(w: number, d: number, seed: number, tint: number) {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const axis = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.62);
  const base = new THREE.Color(tint);
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a = i * 2 * Math.PI / n;
    const r = 0.5 + 0.046 * Math.sin(a * 3 + seed * 17);
    const x = w * axis(Math.cos(a)) * r, z = d * axis(Math.sin(a)) * r;
    const bevel = 0.82 + 0.05 * Math.cos(a * 4 + seed * 8);
    positions.push(x * 0.94, -0.08, z * 0.94, x, 0.021, z, x * bevel, 0.051, z * bevel);
    for (const k of [0.22, 0.59, 0.99 + 0.07 * Math.sin(a * 3)]) {
      colors.push(base.r * k, base.g * k, base.b * (0.85 * k + 0.15));
    }
    const v = 3 * i, next = 3 * ((i + 1) % n);
    for (let j = 0; j < 2; j++) indices.push(v + j, v + j + 1, next + j, next + j, v + j + 1, next + j + 1);
    indices.push(n * 3, next + 2, v + 2);
  }
  positions.push(0, 0.058, 0);
  colors.push(base.r, base.g, base.b);
  return sculpt(positions, colors, indices);
}

function sculpt(positions: number[], colors: number[], indices: number[]) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function template(positions: number[], colors: number[], indices: number[]) {
  const g = sculpt(positions, colors, indices);
  const id = registerTemplate(Float32Array.from(positions), Float32Array.from(g.getAttribute('normal').array),
    Uint8Array.from(colors), Uint16Array.from(indices));
  g.dispose();
  return id;
}

// A cushion of overlapping leaves. Only the exposed hemisphere needs faces.
// Bake the darker hollows and chartreuse tips into the shared chunk template.
let shrub: Sh | undefined;
export function groveShrub(): Sh {
  if (shrub !== undefined) return shrub;
  const pos = [0, 1, 0], col = [243, 255, 166], idx: number[] = [];
  const sides = 10;
  for (let i = 0; i < sides; i++) {
    const a = i * Math.PI * 2 / sides;
    const x = Math.cos(a), z = Math.sin(a);
    const t = 0.95 + Math.sin(a * 5) * 0.085;
    pos.push(x * 0.56, 0.84 * t, z * 0.56, x * t, 0.39, z * t, x * t, -0.48, z * t);
    col.push(191, 225, 134, 85, 148, 118, 16, 54, 65);
    const v = i * 3 + 1, next = (i + 1) % sides * 3 + 1;
    idx.push(0, next, v);
    for (let j = 0; j < 2; j++) idx.push(v+j, next+j, v+j+1, v+j+1, next+j, next+j+1);
  }
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4, x = Math.cos(a), z = Math.sin(a);
    const r = 0.22 + 0.62 * (i % 7) / 6, y = Math.sqrt(1 - r*r);
    const v = pos.length / 3;
    pos.push(x*r, y-0.12, z*r);
    for (const side of [-1, 1]) {
      pos.push(x*(r+0.16)-side*z*0.12, y+0.036, z*(r+0.16)+side*x*0.12);
    }
    pos.push(x*(r+0.29), y+0.17-r*0.14, z*(r+0.29));
    col.push(48, 104, 88, 164, 208, 126, 110, 168, 97, 235, 255, 170);
    idx.push(v, v+2, v+1, v+1, v+2, v+3);
  }
  shrub = template(pos, col, idx);
  return shrub;
}

// Five cupped petals with a rounded lip around the pollen cap.
let flower: Sh | undefined;
export function groveFlower(): Sh {
  if (flower !== undefined) return flower;
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 0.4, x = Math.cos(a), z = Math.sin(a);
    const v = pos.length / 3;
    for (const [r, w, h] of [[0,0,0],[0.105,-0.072,0.044],[0.17,-0.045,0.083],
      [0.17,0.045,0.083],[0.105,0.072,0.044],[0.103,0,0.014]]) {
      pos.push(x*r-z*w, h, z*r+x*w);
    }
    col.push(195, 65, 55, 246, 185, 185, 255, 255, 245, 255, 248, 230, 244, 183, 167, 242, 140, 151);
    for (let j = 0; j < 5; j++) idx.push(v+5, v+(j+1)%5, v+j);
  }
  flower = template(pos, col, idx);
  return flower;
}

// Arching blades, rooted below the ground seam and lit from both directions.
let tuft: Sh | undefined;
export function groveTuft(): Sh {
  if (tuft !== undefined) return tuft;
  const pos: number[] = [], normals: number[] = [], colors: number[] = [], idx: number[] = [];
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, x = Math.cos(a), z = Math.sin(a);
    const reach = 0.09 + i * 0.028, h = 0.34 - 0.024 * i;
    for (const [r, w, y] of [[0.05, -0.03, -0.036], [0.05, 0.03, -0.036],
      [reach * 0.4, -0.016, h * 0.72], [reach, 0, h]]) {
      pos.push(r * x - w * z, y, r * z + w * x);
      normals.push(0, 1, 0);
    }
    colors.push(26, 62, 58, 26, 62, 58, 141, 202, 132, 255, 255, 181);
    const v = i * 4;
    for (let k = v; k < v + 2; k++) idx.push(k, k + 1, k + 2, k + 2, k + 1, k);
  }
  tuft = registerTemplate(Float32Array.from(pos), Float32Array.from(normals), Uint8Array.from(colors), Uint16Array.from(idx));
  return tuft;
}
