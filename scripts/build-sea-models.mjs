// Bakes the Quaternius CC0 "Animated Fish Pack" models (art/quaternius-fish/*.glb) into ONE small static GLB for the bay of Pantai Botanica:
// public/models/sea/sea.glb (nodes: fish_a, idol, cardinal, manta).
//  - skinned rest pose baked into plain meshes (no skeleton, no animation: the game wiggles the instanced meshes in the vertex shader),
//  - material colours baked to vertex colours (one material in the game),
//  - fish are oriented along +Z (head at +Z, tail at -Z), Y up, normalised length; the manta is normalised to a wing span,
//  - simplified with meshoptimizer.
// Run: node scripts/build-sea-models.mjs
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Document, NodeIO } from '@gltf-transform/core';
import { MeshoptSimplifier } from 'meshoptimizer';

const SRC = 'art/quaternius-fish';
const OUT = 'public/models/sea/sea.glb';

/** colour(materialName, linearRgb) -> [r, g, b] linear. `grey`: a tintable pattern (instance colour gives the hue). */
const GREY = (m, c) => {
  const lum = { Bottom: 1.0, Top: 0.78, Fins: 0.9 }[m] ?? 0.9;
  return [lum, lum, lum];
};
const lin = (hex) => new THREE.Color(hex).toArray();
const IDOL = (m) => ({ MoorishIdol_Main: lin(0xffd23a), MoorishIdol_Dark: lin(0x1d2230), Eyes: lin(0x0b0b10) })[m];
const CARDINAL = (m) => ({ CardinalFish_Fins: lin(0xff6a4d), CardinalFish_Main: lin(0xff3d3d), CardinalFish_Light: lin(0xffc7b0), Eyes: lin(0x0b0b10) })[m];
const MANTA = (m) => ({ Bottom: lin(0xdfe9f5), Top: lin(0x3f5f9a) })[m];

const species = [
  { node: 'fish_a', file: 'Fish1', colour: (m, c) => GREY(m, c), length: 1.2, tris: 700 },
  { node: 'idol', file: 'MoorishIdol', colour: (m) => IDOL(m), length: 1.2, tris: 900 },
  { node: 'cardinal', file: 'CardinalFish', colour: (m) => CARDINAL(m), length: 1.2, tris: 900 },
  { node: 'manta', file: 'MantaRay', colour: (m) => MANTA(m), span: 3.4, tris: 1500 },
];

await MeshoptSimplifier.ready;
const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene('sea');
const report = [];

for (const sp of species) {
  const buf = fs.readFileSync(`${SRC}/${sp.file}.glb`);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const gltf = await new Promise((res, rej) => new GLTFLoader().parse(ab, '', res, rej));
  gltf.scene.updateMatrixWorld(true);
  const parts = [];
  const v = new THREE.Vector3();
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const src = o.geometry;
    const n = src.attributes.position.count;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      if (o.isSkinnedMesh) o.getVertexPosition(i, v);
      else v.fromBufferAttribute(src.attributes.position, i);
      v.applyMatrix4(o.matrixWorld);
      pos.set([v.x, v.y, v.z], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(src.index.clone());
    const c = sp.colour(o.material.name, o.material.color.toArray()) ?? o.material.color.toArray();
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set(c, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(g);
  });
  let g = mergeGeometries(parts, false);
  // Normalise: centre x/y, scale to the target length (fish: z extent) or span (manta: x extent).
  g.computeBoundingBox();
  const bb = g.boundingBox;
  const size = bb.getSize(new THREE.Vector3());
  const k = sp.span ? sp.span / size.x : sp.length / size.z;
  const cx = (bb.min.x + bb.max.x) / 2;
  const cy = (bb.min.y + bb.max.y) / 2;
  const cz = (bb.min.z + bb.max.z) / 2;
  const m = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-cx, -cy, -cz + (sp.span ? 0 : 0.05 / k)));
  g.applyMatrix4(m);
  // Simplify (keeps vertex colours as attributes).
  const idx = Uint32Array.from(g.index.array);
  const posA = g.attributes.position.array;
  const colA = g.attributes.color.array;
  const [simp] = MeshoptSimplifier.simplifyWithAttributes(idx, posA, 3, colA, 3, [1, 1, 1], null, Math.min(idx.length, sp.tris * 3), 0.03, []);
  const remap = new Map();
  const P = [];
  const C = [];
  const I = [];
  for (const vi of simp) {
    let r = remap.get(vi);
    if (r === undefined) {
      r = P.length / 3;
      remap.set(vi, r);
      P.push(posA[vi * 3], posA[vi * 3 + 1], posA[vi * 3 + 2]);
      C.push(colA[vi * 3], colA[vi * 3 + 1], colA[vi * 3 + 2]);
    }
    I.push(r);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  out.setIndex(I);
  out.computeVertexNormals();
  out.computeBoundingBox();
  const ob = out.boundingBox;
  report.push(`${sp.node}: ${I.length / 3} tris, ${P.length / 3} verts, bbox x ${ob.min.x.toFixed(2)}..${ob.max.x.toFixed(2)} y ${ob.min.y.toFixed(2)}..${ob.max.y.toFixed(2)} z ${ob.min.z.toFixed(2)}..${ob.max.z.toFixed(2)}`);

  const q = (a, scale) => Int16Array.from(a, (x) => Math.round(x * scale));
  void q;
  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(Float32Array.from(P)).setBuffer(buffer))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(out.attributes.normal.array.slice()).setBuffer(buffer))
    .setAttribute('COLOR_0', doc.createAccessor().setType('VEC3').setArray(Float32Array.from(C)).setBuffer(buffer))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(Uint16Array.from(I)).setBuffer(buffer));
  const mesh = doc.createMesh(sp.node).addPrimitive(prim);
  scene.addChild(doc.createNode(sp.node).setMesh(mesh));
}
fs.mkdirSync('public/models/sea', { recursive: true });
await new NodeIO().write(OUT, doc);
console.log(report.join('\n'));
console.log(OUT, fs.statSync(OUT).size, 'bytes');
