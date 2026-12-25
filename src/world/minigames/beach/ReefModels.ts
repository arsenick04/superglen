import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Bake small coloured pieces once. All animals of a species share a single draw.
class Parts {
  private readonly parts: THREE.BufferGeometry[] = [];

  add(g: THREE.BufferGeometry, hex: number): void {
    const c = new THREE.Color(hex);
    const rgb = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i);
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    this.parts.push(g);
  }

  oval(hex: number, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0, segments = 8): void {
    const g = new THREE.SphereGeometry(1, segments, Math.max(4, segments / 2));
    this.add(g.scale(w, h, d).rotateY(yaw).translate(x, y, z), hex);
  }

  bake(): THREE.BufferGeometry {
    const geo = mergeGeometries(this.parts)!;
    for (const p of this.parts) p.dispose();
    return geo;
  }
}

export function turtleGeometry(): THREE.BufferGeometry {
  const p = new Parts();
  p.oval(0xffdf95, 0, -0.045, 0, 0.448, 0.125, 0.546, 0, 14);
  p.oval(0x206859, 0, 0.075, 0, 0.46, 0.194, 0.56, 0, 14);
  // Lighter scutes trace the dome and leave dark seams between plates.
  p.oval(0x8cbd51, 0, 0.235, 0, 0.205, 0.06, 0.23);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    const plate = new THREE.SphereGeometry(1, 8, 4).scale(0.137, 0.043, 0.148);
    plate.rotateX(0.38).rotateY(a).translate(0.284 * Math.sin(a), 0.216, 0.343 * Math.cos(a));
    p.add(plate, i % 2 ? 0x48a370 : 0x62b269);
  }
  p.oval(0x91d975, 0, 0.045, 0.61, 0.195, 0.177, 0.231, 0, 12);
  p.oval(0xffeaa9, 0, -0.016, 0.68, 0.159, 0.096, 0.17);
  for (const s of [-1, 1]) {
    p.oval(0x80c968, s * 0.53, 0, 0.14, 0.355, 0.055, 0.138, s * 0.57);
    p.oval(0x5bb781, s * 0.335, -0.03, -0.395, 0.214, 0.048, 0.105, s * 0.9);
    p.oval(0x183348, s * 0.138, 0.09, 0.742, 0.058, 0.069, 0.057);
    p.oval(0xffffff, s * 0.154, 0.116, 0.785, 0.019, 0.02, 0.018, 0, 6);
  }
  return p.bake();
}

function jellyGeometry(): THREE.BufferGeometry {
  const p = new Parts();
  p.oval(0xe477ce, 0, 0.044, 0, 0.311, 0.248, 0.311, 0, 16);
  p.oval(0xffb7de, 0, 0.109, 0, 0.288, 0.194, 0.288, 0, 16);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, x = Math.sin(a), z = Math.cos(a);
    p.oval(0xffd5ef, x * 0.24, -0.016, z * 0.24, 0.109, 0.069, 0.087, a, 6);
    p.oval(0xfff7e3, x * 0.198, 0.245, z * 0.198, 0.039, 0.02, 0.033, a, 6);
    const strand = new THREE.CylinderGeometry(0.032, 0.009, i % 2 ? 0.46 : 0.62, 5, 6);
    strand.translate(x * 0.155, i % 2 ? -0.29 : -0.37, z * 0.155);
    p.add(strand, i % 2 ? 0xffbada : 0xb294fa);
  }
  return p.bake();
}

export function reefBatch(name: string, geo: THREE.BufferGeometry, capacity: number, motion: string) {
  const jelly = name === 'jelly';
  const mat = new THREE.MeshLambertMaterial({
    vertexColors: true, transparent: jelly, opacity: jelly ? 0.77 : 1, depthWrite: !jelly,
    emissive: jelly ? 0x542555 : 0x101619,
  });
  const time = { value: 0 };
  mat.onBeforeCompile = shader => {
    shader.uniforms.uReefTime = time;
    shader.vertexShader = 'uniform float uReefTime;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nfloat phase = dot(instanceMatrix[3].xz, vec2(0.67, 0.42));\n' + motion);
  };
  mat.customProgramCacheKey = () => 'reef-' + motion;
  const mesh = new THREE.InstancedMesh(geo, mat, capacity);
  mesh.name = 'reef-' + name;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  return { mesh, time, dispose() {
    mesh.removeFromParent();
    mesh.dispose();
    mesh.geometry.dispose();
    mat.dispose();
  } };
}

export function jellyBatch(capacity: number) {
  return reefBatch('jelly', jellyGeometry(), capacity, /* glsl */ `
    float pulse = sin(2.7 * uReefTime + phase);
    transformed.xz *= 1.0 + pulse * 0.105;
    transformed.y *= 1.0 - pulse * 0.115;
    float trail = max(0.0, -position.y - 0.08);
    transformed.x += trail * 0.24 * sin(3.3 * uReefTime + phase + position.y * 9.0 + position.z * 8.0);
    transformed.z += trail * 0.15 * cos(3.0 * uReefTime + phase + position.y * 8.0);
  `);
}

/** One fish: small body (length 1 along +Z), flat tail, dorsal fin and two eyes. Vertex colours: body white, eyes dark. */
export function fishGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const paint = (g: THREE.BufferGeometry, r: number, gr: number, b: number): THREE.BufferGeometry => {
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    const n = g.attributes.position.count;
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      c[i * 3] = r;
      c[i * 3 + 1] = gr;
      c[i * 3 + 2] = b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return g;
  };
  const body = paint(new THREE.SphereGeometry(0.5, 10, 7), 1, 1, 1);
  body.scale(0.34, 0.52, 0.86);
  // Paler belly: darken the back a little.
  const bp = body.attributes.position as THREE.BufferAttribute;
  const bc = body.attributes.color as THREE.BufferAttribute;
  for (let i = 0; i < bp.count; i++) {
    const k = 0.78 + 0.22 * Math.min(1, Math.max(0, (0.26 - bp.getY(i)) / 0.5 + 0.5));
    bc.setXYZ(i, k, k, k);
  }
  body.translate(0, 0, 0.1);
  parts.push(body);
  const tail = paint(new THREE.ConeGeometry(0.3, 0.42, 4), 0.92, 0.92, 0.92);
  tail.rotateX(Math.PI / 2); // apex toward the body (+Z), wide end points back
  tail.scale(0.12, 1.15, 1);
  tail.translate(0, 0, -0.52);
  parts.push(tail);
  const fin = paint(new THREE.ConeGeometry(0.14, 0.3, 4), 0.9, 0.9, 0.9);
  fin.rotateX(-Math.PI / 2);
  fin.scale(0.18, 1, 1);
  fin.translate(0, 0.27, -0.02);
  parts.push(fin);
  for (const s of [-1, 1]) {
    const eye = paint(new THREE.SphereGeometry(0.055, 6, 5), 0.04, 0.04, 0.06);
    eye.translate(s * 0.15, 0.08, 0.38);
    parts.push(eye);
  }
  const g = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  return g;
}
