import * as THREE from 'three';
import { fishGeometry, jellyBatch, reefBatch, turtleGeometry } from '../minigames/beach/ReefModels';
import { loadSeaModels } from '../minigames/beach/SeaModels';
import { islandCoastDist, mountainRimWeight, SEA_LEVEL, terrainHeight } from './CityTerrain';
import { solveCoastRadius, SWIM_BUOY_COAST_DIST } from './IslandScenery';
import { ReefGarden, type Plant } from './ReefGarden';

const tail = /* glsl */ `
  float tailWeight = max(0.0, 0.14 - position.z);
  transformed.x += sin(uReefTime * 9.0 + phase - position.z * 3.0) * tailWeight * tailWeight * 0.47;
`;
const paddle = /* glsl */ `
  float tip = max(0.0, abs(position.x) - 0.42);
  float beat = sin(2.5 * uReefTime + phase - tip * 1.8);
  transformed.y += tip * beat * 0.62;
  transformed.z += tip * cos(2.5 * uReefTime + phase) * 0.24;
`;

// Local coordinates follow the shoreline. Check the whole swimming lane at
// construction, so a moving animal needs no terrain or collision queries.
function reefSites(plants: readonly Plant[]) {
  const sites = [];
  for (let i = 0; i < 96; i++) {
    const angle = i * Math.PI / 48 - 0.052;
    const r = solveCoastRadius(angle, SWIM_BUOY_COAST_DIST - 3.35);
    const x = r * Math.cos(angle), z = r * Math.sin(angle);
    if (z < (x > 0 ? -22 : -72) || mountainRimWeight(x, z) > 0.08) continue;
    const dx = islandCoastDist(x + 1, z) - islandCoastDist(x - 1, z);
    const dz = islandCoastDist(x, z + 1) - islandCoastDist(x, z - 1);
    const norm = Math.hypot(dx, dz), nx = dx / norm, nz = dz / norm;
    // Local +Z is tangential to the beach, local +X points to sea.
    const clear = (across: number, along: number, w: number, d: number, depth: number) => {
      for (const p of plants) {
        const u = (p.x - x) * nx + (p.z - z) * nz - across;
        const v = (p.z - z) * nx - (p.x - x) * nz - along;
        if (Math.abs(u) < w + p.radius && Math.abs(v) < d + p.radius) return false;
      }
      for (let k = -1; k <= 1; k++) {
        const sx = x + (across - w) * nx - (along + k * d) * nz;
        const sz = z + (across - w) * nz + (along + k * d) * nx;
        if (terrainHeight(sx, sz) > SEA_LEVEL - depth) return false;
      }
      return true;
    };
    const school = clear(-1.16, 0, 1.23, 3.15, 1.12);
    const turtle = clear(0.91, 0, 1.46, 3.65, 1.35);
    const jellies = clear(1.35, -4.8, 1, 1.45, 1.86);
    if (school || turtle || jellies) sites.push({ x, z, nx, nz, yaw: Math.atan2(-nz, nx),
      phase: i * 2.4, school, turtle, jellies });
  }
  return sites;
}

/** Four animal batches and one garden on the coast. No model download, animation or draw inland. */
export class ReefLife {
  readonly garden: ReefGarden;
  private readonly sites;
  private readonly animals = [
    reefBatch('idol', fishGeometry(), 24, tail),
    reefBatch('cardinal', fishGeometry(), 24, tail),
    reefBatch('turtle', turtleGeometry(), 8, paddle),
    jellyBatch(16),
  ];
  private readonly frustum = new THREE.Frustum();
  private readonly vp = new THREE.Matrix4();
  private readonly bounds = new THREE.Sphere();
  private readonly eye = new THREE.Vector3();
  private readonly obj = new THREE.Object3D();
  private t = 0;
  private requested = false;
  private disposed = false;

  constructor(root: THREE.Object3D, plants: readonly Plant[]) {
    this.sites = reefSites(plants);
    this.garden = new ReefGarden(root, plants);
    for (const batch of this.animals) {
      batch.mesh.visible = false;
      root.add(batch.mesh);
    }
    this.animals[0].mesh.material.color.setHex(0xffbc32);
    this.animals[1].mesh.material.color.setHex(0xff7864);
  }

  private loadFish(): void {
    this.requested = true;
    void loadSeaModels().then(models => {
      if (this.disposed) return;
      for (let i = 0; i < 2; i++) {
        const src = models.get(i === 0 ? 'idol' : 'cardinal');
        if (!src) continue;
        const mesh = this.animals[i].mesh;
        mesh.geometry.dispose();
        mesh.geometry = src.clone();
        mesh.material.color.setHex(0xffffff);
      }
    });
  }

  private place(kind: number, site: ReturnType<typeof reefSites>[number], u: number, v: number,
    depth: number, heading: number, scale: number): void {
    const mesh = this.animals[kind].mesh;
    if (mesh.count >= mesh.instanceMatrix.count) return;
    const obj = this.obj;
    obj.position.set(site.x + u * site.nx - v * site.nz, SEA_LEVEL - depth, site.z + u * site.nz + v * site.nx);
    // Cull individuals before batching, including those behind the swimmer.
    this.bounds.center.copy(obj.position);
    this.bounds.radius = scale;
    if (!this.frustum.intersectsSphere(this.bounds)) return;
    const distance = this.eye.distanceTo(obj.position);
    if (distance < 0.45 || distance >= 18) return;
    scale *= Math.min(1, (18 - distance) * 0.2, (distance - 0.45) * 1.6);
    obj.rotation.y = site.yaw + heading;
    obj.scale.setScalar(scale);
    obj.updateMatrix();
    mesh.setMatrixAt(mesh.count++, obj.matrix);
  }

  update(dt: number, camera: THREE.Camera, nearShore: boolean): void {
    for (let i = 0; i < this.animals.length; i++) {
      const mesh = this.animals[i].mesh;
      mesh.visible = false;
      mesh.count = 0;
    }
    this.garden.update(dt, camera.position, nearShore);
    if (!nearShore || camera.position.y > 13) return;
    this.eye.copy(camera.position);
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const t = this.t += dt;
    for (let i = 0; i < this.sites.length; i++) {
      const s = this.sites[i];
      const dist = (this.eye.x - s.x) ** 2 + (this.eye.z - s.z) ** 2;
      if (dist > 24 ** 2) continue;
      const pace = 1 + 0.12 * Math.sin(s.phase);
      if (s.school) {
        if (!this.requested && typeof window !== 'undefined') this.loadFish();
        for (let k = 0; k < 5; k++) {
          const a = t * 0.48 * pace + s.phase - k * 0.48;
          const u = -1.16 + 0.61 * Math.sin(a) + (k % 2 ? 0.22 : -0.22);
          const v = (2.75 - k * 0.13) * Math.cos(a);
          this.place(k % 2, s, u, v, 0.57 + 0.16 * Math.sin(t * 1.4 + k * 2 + s.phase),
            Math.atan2(0.61 * Math.cos(a), -2.75 * Math.sin(a)), 0.37 + k % 3 * 0.06);
        }
      }
      if (s.turtle) {
        const a = t * 0.32 * pace + s.phase;
        this.place(2, s, 0.91 + 0.62 * Math.sin(a), 2.7 * Math.cos(a), 0.75 + 0.15 * Math.cos(a * 2),
          Math.atan2(0.62 * Math.cos(a), -2.7 * Math.sin(a)), 0.94);
      }
      if (s.jellies) {
        for (let k = 0; k < 2; k++) {
          const a = t * 0.54 + s.phase + k * Math.PI;
          this.place(3, s, 1.35 + Math.sin(a) * 0.46, -4.8 + (k ? 0.6 : -0.6) + Math.cos(a) * 0.27,
            0.67 + k * 0.31 + 0.105 * Math.cos(a * 5), 0, k ? 0.76 : 1);
        }
      }
    }
    for (let i = 0; i < this.animals.length; i++) {
      const batch = this.animals[i];
      if (!batch.mesh.count) continue;
      batch.time.value = t;
      batch.mesh.visible = true;
      batch.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    this.disposed = true;
    this.garden.dispose();
    for (const batch of this.animals) batch.dispose();
  }
}
