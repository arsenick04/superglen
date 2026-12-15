import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface SkyCloudsHandle {
  readonly mesh: THREE.InstancedMesh;
  update(dt: number): void;
  setMood(mood: 'day' | 'sunset' | 'night'): void;
  dispose(): void;
}

/**
 * Single-draw-call 3D puffy cumulus cloud ring floating gently around Kota Botanica.
 * Styled after clay/storybook miniature clouds (#FFF7E4 warm cream tops + soft sky-blue undersides),
 * placed high above `flyHeight` so Superglen never clips them while enjoying full parallax depth.
 */
export function buildSkyClouds(): SkyCloudsHandle {
  const puffs: [number, number, number, number, number, number][] = [
    // [x, y, z, rx, ry, rz]
    [0, 1.05, 0, 2.35, 1.85, 1.95],
    [-2.1, 0.35, 0.25, 1.85, 1.45, 1.65],
    [2.15, 0.42, -0.15, 1.9, 1.5, 1.7],
    [-3.55, -0.25, -0.1, 1.35, 1.05, 1.3],
    [3.65, -0.2, 0.15, 1.4, 1.08, 1.32],
    [-0.95, 1.45, -0.55, 1.55, 1.3, 1.45],
    [1.1, 1.35, 0.5, 1.5, 1.25, 1.4],
  ];

  const geos: THREE.BufferGeometry[] = [];
  const topCol = new THREE.Color(0xfff9ea);
  const botCol = new THREE.Color(0xcde3f5);
  const tmpCol = new THREE.Color();

  for (const [px, py, pz, rx, ry, rz] of puffs) {
    const g = new THREE.SphereGeometry(1, 8, 5);
    g.scale(rx, ry, rz);
    g.translate(px, py, pz);
    const nonIdx = g.index ? g.toNonIndexed() : g;
    if (nonIdx !== g) g.dispose();
    const pos = nonIdx.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = THREE.MathUtils.clamp((y + 1.1) / 3.4, 0, 1);
      tmpCol.lerpColors(botCol, topCol, t);
      cols[i * 3] = tmpCol.r;
      cols[i * 3 + 1] = tmpCol.g;
      cols[i * 3 + 2] = tmpCol.b;
    }
    nonIdx.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geos.push(nonIdx);
  }

  const merged = mergeGeometries(geos);
  for (const g of geos) g.dispose();

  // MeshBasicMaterial with baked top-to-bottom vertex gradient: crisp clay-white luminosity regardless of sun angle, fog disabled so clouds stay bright and clean on the horizon.
  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    color: 0xffffff,
    fog: false,
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
  });

  const COUNT = 20;
  const mesh = new THREE.InstancedMesh(merged, mat, COUNT);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < COUNT; i++) {
    const angle = (i / COUNT) * Math.PI * 2 + (i % 2 ? 0.08 : -0.04);
    const ring = i % 3;
    const radius = ring === 0 ? 155 : ring === 1 ? 190 : 225;
    const height = ring === 0 ? 34 + (i % 4) * 5 : ring === 1 ? 46 + (i % 3) * 7 : 56 + (i % 4) * 6;
    const sc = (ring === 0 ? 3.2 : ring === 1 ? 4.3 : 5.4) * (0.85 + ((i * 37) % 10) * 0.032);
    dummy.position.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
    dummy.rotation.set(0, -angle + Math.PI / 2, 0);
    dummy.scale.set(sc * 1.12, sc * 0.92, sc);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;

  return {
    mesh,
    update(dt: number): void {
      mesh.rotation.y += dt * 0.0042;
    },
    setMood(mood: 'day' | 'sunset' | 'night'): void {
      if (mood === 'night') {
        mat.color.setHex(0x5b6e9c);
        mat.opacity = 0.28;
      } else if (mood === 'sunset') {
        mat.color.setHex(0xffc79e);
        mat.opacity = 0.92;
      } else {
        mat.color.setHex(0xffffff);
        mat.opacity = 0.96;
      }
    },
    dispose(): void {
      merged.dispose();
      mat.dispose();
    },
  };
}
