import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as THREE from 'three';
import type { LevelContext } from '../Level';

/** Keep the arch and sign readable across the city. Only animate the mascot and pulse up close. */
export function batchGate(ctx: LevelContext, gate: THREE.Group): THREE.Object3D[] {
  const details: THREE.Object3D[] = [];
  const parts: THREE.BufferGeometry[] = [];
  for (const child of gate.children.slice()) {
    if (!(child instanceof THREE.Mesh) || child.material.transparent) {
      details.push(child);
      continue;
    }
    const mat = child.material;
    if (!(mat instanceof THREE.MeshStandardMaterial) || mat.map || mat.emissive.getHex()) continue;
    child.updateMatrix();
    const geo = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
    geo.applyMatrix4(child.matrix);
    geo.deleteAttribute('uv');
    const rgb = new Float32Array(geo.getAttribute('position').count * 3);
    for (let i = 0; i < rgb.length; i += 3) mat.color.toArray(rgb, i);
    geo.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    parts.push(geo);
    gate.remove(child);
  }
  if (parts.length) {
    const geometry = mergeGeometries(parts);
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58 });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    gate.add(mesh);
    for (const part of parts) part.dispose();
    ctx.onDispose(() => {
      material.dispose();
      geometry.dispose();
    });
  }
  return details;
}
