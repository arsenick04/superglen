import * as THREE from 'three';
import { islandCoastDist, mountainRimWeight, SEA_LEVEL, terrainHeight } from './CityTerrain';
import { solveCoastRadius, SWIM_BUOY_COAST_DIST } from './IslandScenery';

export type Plant = { x: number; z: number; radius: number };
type Band = [height: number, reach: number, width: number, color: number];
const coral = [0xff5d6c, 0xff8557, 0xf76093, 0xa879eb];
const sponge = [0xffac48, 0xb873ff, 0xff7696];
const tau = Math.PI * 2;

// Build curved branches, hollow sponges and leaves from cross sections. The
// last ring of a sponge turns inward to make a dark cup with a rolled lip.
class GardenGeometry {
  readonly positions: number[] = [];
  readonly colors: number[] = [];
  readonly flutter: number[] = [];
  readonly indices: number[] = [];
  private readonly color = new THREE.Color();

  private stem(x: number, y: number, z: number, angle: number, sides: number,
    bands: Band[], leaf = false): void {
    const dx = Math.cos(angle), dz = Math.sin(angle);
    for (let j = 0; j < bands.length; j++) {
      const [height, reach, width, hex] = bands[j];
      const first = this.flutter.length;
      const c = this.color.setHex(hex);
      for (let k = 0; k < sides; k++) {
        const a = tau * k / sides;
        const u = reach + Math.cos(a) * width * (leaf ? 0.32 : 1);
        const v = Math.sin(a) * width;
        this.positions.push(x + u * dx - v * dz, y + height, z + u * dz + v * dx);
        this.colors.push(c.r, c.g, c.b);
        this.flutter.push(leaf ? Math.max(height, 0) ** 2 : 0);
        if (!j) continue;
        const b = first + k, n = first + (k + 1) % sides;
        this.indices.push(b - sides, b, n - sides, n - sides, b, n);
      }
    }
  }

  patch(p: Plant, outer: boolean): void {
    const { x, z } = p;
    const y = terrainHeight(x, z);
    const seed = Math.abs(Math.floor(x * 19 + z * 37));
    const h = Math.min(outer ? 0.95 : 1.48, SEA_LEVEL - y - 0.16);
    if (!outer && p.radius > 1) {
      const base = coral[seed % coral.length];
      // Off-axis forks grow out of each main arm rather than floating by it.
      for (let i = 0; i < 5; i++) {
        const a = seed + i * 2.4;
        const d = i === 0 ? 0.12 : 0.53 + 0.13 * Math.sin(a);
        const top = h * (i === 0 ? 1 : 0.68 + 0.18 * Math.cos(a));
        const w = Math.min(0.116, top * 0.22);
        this.stem(x, y, z, a, 6, [
          [0.05, 0, w, 0x9a3d69], [top * 0.48, d * 0.65, w, base],
          [top * 0.82, d, w * 0.73, base], [top * 0.95, d, w * 0.61, 0xffbe93],
          [top, d, 0.001, 0xffefd2],
        ]);
        this.stem(x + Math.cos(a) * d * 0.65, y + top * 0.48, z + Math.sin(a) * d * 0.65, a + 1.22, 5, [
          [0, 0, w * 0.66, base], [top * 0.18, 0.17, w * 0.56, base],
          [top * 0.35, 0.21, w * 0.48, 0xffb59e], [top * 0.39, 0.21, 0.001, 0xfff7de],
        ]);
      }
    }
    if (outer || p.radius > 1) {
      for (let i = 0; i < 3; i++) {
        const a = seed + i * 2.16, d = outer ? 0.21 : 0.64;
        const cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d;
        const bed = terrainHeight(cx, cz);
        const height = Math.min(SEA_LEVEL - bed - 0.14, h * (0.66 + 0.19 * Math.cos(a)) * (outer ? 1 : 0.58));
        if (height < 0.18) continue;
        const w = Math.min(0.16, height * 0.32);
        const body = sponge[seed % sponge.length];
        this.stem(cx, bed, cz, a, 8, [
          [-0.08, 0, w * 0.76, 0x863162], [height * 0.73, 0.08, w, body],
          [height * 0.95, 0.1, w * 1.08, body], [height, 0.1, w * 0.85, 0xffebba],
          [height * 0.92, 0.1, w * 0.6, body], [height * 0.63, 0.08, 0.001, 0x48264d],
        ]);
      }
    }
    const tall = !outer && p.radius < 1;
    for (let i = 0; i < (tall ? 8 : 5); i++) {
      const a = seed + i * 2.4;
      const d = tall ? 0.1 : outer ? 0.34 : 0.58;
      const cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d;
      const bed = terrainHeight(cx, cz);
      const length = Math.min(SEA_LEVEL - bed - 0.14, h * (tall ? 0.77 : 0.34) * (1 + 0.23 * Math.sin(a)));
      if (length < 0.12) continue;
      const reach = tall ? 0.26 : 0.18;
      this.stem(cx, bed, cz, a, 4, [
        [-0.075, 0, 0.044, 0x126055], [length * 0.32, 0.11, 0.104, 0x16a583],
        [length * 0.7, 0.075, 0.092, i % 2 ? 0x63ce6f : 0x32d9be],
        [length, reach, 0.002, 0xd1ef79],
      ], true);
    }
  }
}

// Index once in coastline order, with the seam in the unplayable northern
// hills. Contiguous nearby beds share a single draw, no dynamic buffer writes.
export class ReefGarden {
  private readonly spans: { x: number; z: number; first: number; end: number }[] = [];
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  private readonly clock = { value: 0 };
  readonly beds: Plant[];

  constructor(root: THREE.Object3D, plants: readonly Plant[]) {
    const beds: (Plant & { outer?: boolean })[] = [...plants];
    this.beds = beds;
    // A second, low fringe outside the swimming lane frames the view to sea.
    for (let i = 0; i < 160; i++) {
      const a = tau * (i + 0.22 * Math.sin(5 * i)) / 160;
      const r = solveCoastRadius(a, SWIM_BUOY_COAST_DIST + 0.35);
      const x = r * Math.cos(a), z = r * Math.sin(a);
      if (mountainRimWeight(x, z) < 0.1 && islandCoastDist(x, z) > SWIM_BUOY_COAST_DIST) {
        beds.push({ x, z, radius: 0.75, outer: true });
      }
    }
    beds.sort((a, b) => Math.atan2(a.x, a.z) - Math.atan2(b.x, b.z));
    const data = new GardenGeometry();
    for (const p of beds) {
      const first = data.indices.length;
      data.patch(p, !!p.outer);
      this.spans.push({ x: p.x, z: p.z, first, end: data.indices.length });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(data.colors, 3));
    geo.setAttribute('flutter', new THREE.Float32BufferAttribute(data.flutter, 1));
    geo.setIndex(data.indices);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    mat.onBeforeCompile = shader => {
      shader.uniforms.uCurrent = this.clock;
      shader.vertexShader = 'uniform float uCurrent; attribute float flutter;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', `#include <begin_vertex>
          transformed.xz += flutter * 0.077 * sin(uCurrent * 1.55 + position.x * 1.8 + position.z) * vec2(1., 0.52);`);
    };
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.name = 'lagoon-garden';
    this.mesh.visible = false;
    root.add(this.mesh);
  }

  update(dt: number, eye: THREE.Vector3, nearShore: boolean): void {
    this.mesh.visible = false;
    if (!nearShore || eye.y > 32) return;
    this.clock.value += dt;
    let first = Infinity, end = 0;
    for (let i = 0; i < this.spans.length; i++) {
      const p = this.spans[i];
      if ((eye.x - p.x) ** 2 + (eye.z - p.z) ** 2 > 26 ** 2) continue;
      first = Math.min(first, p.first);
      end = p.end;
    }
    if (end > first) {
      this.mesh.geometry.setDrawRange(first, end - first);
      this.mesh.visible = true;
    }
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
