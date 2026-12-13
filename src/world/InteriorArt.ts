import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Baked once at level creation. Level manager owns the resulting meshes and textures. */
export function paint(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function panels(root: THREE.Group, map: THREE.Texture, faces: THREE.BufferGeometry[], transparent = false) {
  const material = new THREE.MeshBasicMaterial({ map, toneMapped: false, transparent, depthWrite: !transparent });
  root.add(new THREE.Mesh(mergeGeometries(faces), material));
  for (const face of faces) face.dispose();
  return material;
}

/** Layered ink wash, with a different silhouette for each ridge. */
export function landscape(g: CanvasRenderingContext2D, night: boolean) {
  const { width: w, height: h } = g.canvas;
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, night ? '#153648' : '#378bc6');
  sky.addColorStop(0.64, night ? '#a4cec0' : '#ffebbf');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff1b9';
  g.beginPath();
  g.arc(w * 0.59, h * 0.32, h * 0.13, 0, Math.PI * 2);
  g.fill();
  ['#78a7ab', '#497987', '#254958', '#102633'].forEach((color, i) => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x++) {
      const a = x / h + 3.8 * i;
      const y = 0.61 + i * 0.12 - 0.23 * Math.abs(Math.sin(5 * a) + 0.23 * Math.sin(18 * a) + 0.05 * Math.cos(89 * a));
      g.lineTo(x, y * h);
    }
    g.lineTo(w, h);
    g.fill();
  });
}
