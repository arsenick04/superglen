import * as THREE from 'three';
import { Quality } from '../../core/Quality';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { LevelContext } from '../Level';
import { CITY_LAYOUT, showCityTree, treePlatforms, type CityTree } from './CityData';
import { isInGlenShowcaseBlock } from './BotanicaHomes';
import { addWindSway } from './TreeMaterial';

/**
 * The city's vegetation: Quaternius "Stylized Nature MegaKit" (CC0), optimised by scripts/build-megakit.mjs into
 * public/env/megakit/megakit.glb (about 340 KB): ONE material and ONE atlas for every variant (trees, pines, bushes, flower beds,
 * grass tufts, rocks), each variant a few hundred triangles. Every variant is one InstancedMesh (one draw call; trees also in the shadow
 * pass), refilled from the placement lists whenever the player has moved 3 m: only what is within a radius
 * of the player is drawn, everything shrinks away over the last 10 m of that radius instead of popping.
 *
 * Colliders and climbing steps belong to the city data; this is only the look. When the file is missing, the city keeps its
 * Kenney / procedural trees and plants (`natureReady()` is false and nothing here is used).
 */
export type NatureId = 'tree_a' | 'pine_a' | 'bush' | 'flowerbed' | 'grass' | 'rock';

interface Asset {
  geometry: THREE.BufferGeometry;
  /** Bounding box size at scale 1. */
  size: THREE.Vector3;
}

/** A decorative plant / rock placed by the city builder (no collider). */
export interface NaturePut {
  id: NatureId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Uniform scale of the model. */
  s: number;
  /** Instance tint (multiplies the atlas colours). */
  tint: number;
  /** Extra horizontal stretch (default 1): trees come stout or slim. */
  w?: number;
}

const assets = new Map<NatureId, Asset>();
let material: THREE.MeshStandardMaterial | null = null;
let rockMaterial: THREE.MeshStandardMaterial | null = null;
let loading: Promise<void> | null = null;
let frozen = false;
/** Filled by CityBuilder.scatterGreen while the city is built (once per page). */
export const GREEN_PLAN: NaturePut[] = [];

/** Draw radius (m) per variant, and the most instances drawn at once (tall trees stay visible across the island!). */
const RADIUS: Record<NatureId, number> = { tree_a: 140, pine_a: 165, bush: 58, flowerbed: 50, grass: 42, rock: 95 };
const CAP: Record<NatureId, number> = { tree_a: 520, pine_a: 550, bush: 380, flowerbed: 260, grass: 340, rock: 220 };
const CASTS = new Set<NatureId>(['tree_a', 'pine_a']);
const EDGE = 12;

/** Boot: download the model file. Resolves (never rejects) when done, failed or after 10 s; availability is frozen after that. */
export function preloadCityNature(): Promise<void> {
  return loading ??= new Promise((resolve) => {
    const timer = setTimeout(() => { frozen = true; resolve(); }, 10000);
    new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}env/megakit/megakit.glb`).then(({ scene }) => {
      if (frozen) return;
      scene.updateMatrixWorld(true);
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const geometry = o.geometry as THREE.BufferGeometry;
        geometry.computeBoundingBox();
        const mat = o.material as THREE.MeshStandardMaterial;
        if (!material) {
          material = mat;
          material.side = THREE.DoubleSide;
          material.shadowSide = THREE.DoubleSide;
          material.alphaTest = Math.max(material.alphaTest, 0.42);
          material.roughness = 0.86;
          material.metalness = 0;
          material.envMapIntensity = 0.78;
          if (material.map) { material.map.anisotropy = 4; material.map.generateMipmaps = true; material.map.minFilter = THREE.LinearMipmapLinearFilter; }
          rockMaterial = material.clone();
          addWindSway(material, { amp: 0.085, speed: 1.7, minH: 0.12, maxH: 1.4 });
        }
        assets.set(o.name as NatureId, { geometry, size: (geometry.boundingBox as THREE.Box3).getSize(new THREE.Vector3()) });
      });
    }).catch((error: unknown) => console.warn('City nature unavailable', error)).finally(() => { clearTimeout(timer); frozen = true; resolve(); });
  });
}

/** True when the MegaKit file loaded: the city draws vegetation with it. */
export function natureReady(): boolean {
  return material !== null && assets.has('tree_a') && assets.has('pine_a') && assets.has('bush') && assets.has('flowerbed') && assets.has('grass');
}

export function hasCityTree(_tree: CityTree): boolean {
  return natureReady();
}

/** Shared geometry + material of a variant, for other levels (ForestScenery). Never dispose them. */
export function natureAsset(id: NatureId): { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial; size: THREE.Vector3 } | null {
  const a = assets.get(id);
  const m = id === 'rock' ? (rockMaterial ?? material) : material;
  return a && m ? { geometry: a.geometry, material: m, size: a.size } : null;
}

/** Model size at scale 1 (for fitting). */
export function natureSize(id: NatureId): THREE.Vector3 | null {
  return assets.get(id)?.size ?? null;
}

const LEAF_TINTS = [0xffffff, 0xefffdb, 0xe0f8c8, 0xf8f0c8, 0xd8f3ce];
const PINE_TINTS = [0xdcf6e4, 0xcbedd8, 0xe8f9e4, 0xc3e6d0];

function hash(a: number, b: number, k = 0): number {
  const s = Math.sin(a * 12.9898 + b * 78.233 + k * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

interface Group {
  id: NatureId;
  items: NaturePut[];
  mesh: THREE.InstancedMesh;
  nearby: Uint32Array;
  visible: Uint32Array;
  count: number;
}

/** Instanced vegetation around the player; the city owns all colliders. */
export class CityNature {
  private readonly groups: Group[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly tint = new THREE.Color();
  private lastX = Infinity;
  private lastZ = Infinity;

  private readonly camera: THREE.Camera;
  private readonly view = new THREE.Frustum();
  private readonly projection = new THREE.Matrix4();
  private readonly bounds = new THREE.Sphere();
  private readonly lastProjection = new THREE.Matrix4();

  constructor(ctx: LevelContext) {
    this.camera = ctx.cameraRig.camera;
    const items = new Map<NatureId, NaturePut[]>();
    const add = (p: NaturePut): void => { (items.get(p.id) ?? items.set(p.id, []).get(p.id))?.push(p); };
    for (const tree of CITY_LAYOUT.trees) {
      if (!showCityTree(tree) || isInGlenShowcaseBlock(tree.x, tree.z)) continue;
      const crown = treePlatforms(tree)[4];
      const baseHeight = crown ? crown.center[1] + crown.size[1] / 2 - tree.base : (tree.kind === 'pine' ? 4.6 : 4.5) * tree.s;
      // Solid climbable trees keep exact collider height; decorative shade/forest trees grow tall and graceful (Bandung canopy!).
      const height = crown ? baseHeight : baseHeight * (tree.kind === 'pine' ? 1.24 : 1.38);
      const hv = hash(tree.x, tree.z, 2);
      const id: NatureId = tree.kind === 'pine' ? 'pine_a' : 'tree_a';
      const a = assets.get(id);
      if (!a) continue;
      const s = height / a.size.y;
      const tints = tree.kind === 'pine' ? PINE_TINTS : LEAF_TINTS;
      const wScale = crown
        ? (tree.kind === 'pine' ? 0.85 + hash(tree.z, tree.x, 3) * 0.24 : 0.92 + hash(tree.z, tree.x, 3) * 0.24)
        : (tree.kind === 'pine' ? 0.82 + hash(tree.z, tree.x, 3) * 0.18 : 0.72 + hash(tree.z, tree.x, 3) * 0.18);
      add({ id, x: tree.x, y: tree.base - (crown ? 0.08 : 0.22), z: tree.z, yaw: Math.sin(tree.x * 7 + tree.z) * Math.PI, s, w: wScale, tint: tints[Math.floor(hv * 997) % tints.length] });
    }
    for (const p of GREEN_PLAN) add(p);
    // Shape the foliage in vertex colours, keeping the shared forest materials unchanged.
    const foliage = material?.clone();
    const canopy = material?.clone();
    if (foliage && canopy) {
      foliage.vertexColors = true;
      canopy.vertexColors = true;
      // MegaKit trees are ~7.3 units tall before instancing, ground cover only 1.9–2.6.
      addWindSway(canopy, { amp: 0.21, speed: 1.25, minH: 2.2, maxH: 7.3 });
      addWindSway(foliage, { amp: 0.14, speed: 2.2, minH: 0.12, maxH: 1.95 });
      ctx.onDispose(() => canopy.dispose());
      ctx.onDispose(() => foliage.dispose());
    }
    for (const [id, list] of items) {
      const a = assets.get(id);
      const mat = id === 'rock' ? (rockMaterial ?? material) : CASTS.has(id) ? canopy : foliage;
      if (!a || !mat) continue;
      if (id !== 'rock' && !a.geometry.hasAttribute('color')) {
        const pos = a.geometry.getAttribute('position');
        const colors = new Uint8Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) {
          const t = THREE.MathUtils.smoothstep(pos.getY(i) / a.size.y, CASTS.has(id) ? 0.34 : 0, 1);
          colors[i * 3] = 106 + 139 * t;
          colors[i * 3 + 1] = 158 + 94 * t;
          colors[i * 3 + 2] = 203 - 19 * t;
        }
        a.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3, true));
      }
      const capacity = Math.min(list.length, CAP[id]);
      const mesh = new THREE.InstancedMesh(a.geometry, mat, capacity);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, this.tint.set(0xffffff));
      mesh.castShadow = CASTS.has(id) && Quality.propShadows;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.name = `nature-${id}`;
      ctx.root.add(mesh);
      ctx.onDispose(() => mesh.dispose()); // geometry and material are shared across city visits
      this.groups.push({ id, items: list, mesh, nearby: new Uint32Array(capacity), visible: new Uint32Array(capacity), count: 0 });
    }
  }

  private seenVersion = Quality.version;

  update(x: number, z: number): void {
    // A quality tier change redraws the lists at once (radius, density, tree shadows).
    const shadowFlip = this.seenVersion !== Quality.version;
    if (shadowFlip) { this.seenVersion = Quality.version; this.lastX = 1e9; }
    const moved = Math.hypot(x - this.lastX, z - this.lastZ) >= 3;
    if (moved) {
      this.lastX = x;
      this.lastZ = z;
    }
    // Game.frameUpdate has already refreshed the camera. Preserve off-camera shadow casters.
    this.projection.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    if (!moved && this.lastProjection.equals(this.projection)) return;
    this.lastProjection.copy(this.projection);
    this.view.setFromProjectionMatrix(this.projection);
    const d = this.dummy;
    for (const group of this.groups) {
      const { id, items, mesh, nearby, visible } = group;
      if (shadowFlip) mesh.castShadow = CASTS.has(id) && Quality.propShadows;
      if (!moved && mesh.castShadow) continue;
      const solid = CASTS.has(id) || id === 'rock';
      const crownRange = CASTS.has(id) ? Quality.chunkScale : 1;
      const R = Math.max(solid ? 25 : 0, RADIUS[id] * Quality.natureRadius * crownRange);
      if (moved) {
        const cap = Math.max(1, Math.round(nearby.length * Quality.natureDensity));
        group.count = 0;
        // Reserve slots for nearby obstacles even at minimum graphics quality.
        for (let pass = solid ? 0 : 1; pass < 2; pass++) {
          const limit = pass === 0 ? nearby.length : cap;
          for (let i = 0; i < items.length && group.count < limit; i++) {
            const dx = items[i].x - x, dz = items[i].z - z;
            const d2 = dx * dx + dz * dz;
            if (d2 <= R * R && (solid && d2 < 12 * 12) === (pass === 0)) nearby[group.count++] = i;
          }
        }
      }
      let changed = moved;
      let n = 0;
      const size = assets.get(id)!.size;
      const radius = size.length() * 0.5;
      for (let i = 0; i < group.count; i++) {
        const index = nearby[i];
        const p = items[index];
        if (!mesh.castShadow) {
          this.bounds.center.set(p.x, p.y + size.y * p.s * 0.5, p.z);
          this.bounds.radius = radius * p.s * Math.max(1, p.w ?? 1) + 1;
          if (!this.view.intersectsSphere(this.bounds)) continue;
        }
        if (visible[n] !== index) changed = true;
        visible[n++] = index;
      }
      if (!changed && n === mesh.count) continue;
      mesh.count = n;
      for (let i = 0; i < n; i++) {
        const p = items[visible[i]];
        const dx = p.x - this.lastX, dz = p.z - this.lastZ;
        const q = dx * dx + dz * dz;
        let s = p.s;
        if (q > (R - EDGE) * (R - EDGE)) s *= Math.max(0.02, (R - Math.sqrt(q)) / EDGE);
        d.position.set(p.x, p.y, p.z);
        d.rotation.set(0, p.yaw, 0);
        const w = p.w ?? 1;
        d.scale.set(s * w, s, s * w);
        d.updateMatrix();
        mesh.setMatrixAt(i, d.matrix);
        mesh.setColorAt(i, this.tint.set(p.tint));
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
}
