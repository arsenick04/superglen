import * as THREE from 'three';
import { Quality } from '../../core/Quality';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { LevelContext } from '../Level';
import { CITY_LAYOUT, districtAt, showCityTree, treePlatforms, type CityTree } from './CityData';
import { isInGlenShowcaseBlock } from './BotanicaHomes';
import {
  buildCityParkSteppingStones,
  districtFlowerTint,
} from './StorybookNature';
import { addWindSway } from './TreeMaterial';

/**
 * The city's vegetation: Quaternius "Stylized Nature MegaKit" (CC0) provides shared size metrics and fallback assets
 * for other levels (`natureAsset`), while Kota Botanica renders lean procedural clay-storybook instanced vegetation
 * (`StorybookNature.ts`) with district-grouped foliage & flower palettes, split trunk/canopy and leaf/bloom layers,
 * gentle GPU wind sway, and radius-streamed frustum culling.
 *
 * Colliders and climbing steps belong to CityData / CityBuilder; this is strictly visual.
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
  /** Instance tint (multiplies vertex/atlas colours). */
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
const RADIUS: Record<NatureId, number> = { tree_a: 140, pine_a: 165, bush: 58, flowerbed: 52, grass: 42, rock: 95 };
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

/** Shared geometry + material of a variant, for other levels (ForestScenery) & rock hull sizing. Never dispose them. */
export function natureAsset(id: NatureId): { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial; size: THREE.Vector3 } | null {
  const a = assets.get(id);
  const m = id === 'rock' ? (rockMaterial ?? material) : material;
  return a && m ? { geometry: a.geometry, material: m, size: a.size } : null;
}

/** Model size at scale 1 (for fitting). */
export function natureSize(id: NatureId): THREE.Vector3 | null {
  return assets.get(id)?.size ?? null;
}

function hash(a: number, b: number, k = 0): number {
  const s = Math.sin(a * 12.9898 + b * 78.233 + k * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

interface Group {
  id: NatureId;
  items: NaturePut[];
  mesh: THREE.InstancedMesh;
  /** Optional paired tinted layer (tree canopy over untinted oak trunk; flower blossoms over untinted leaf cushion). */
  accentMesh?: THREE.InstancedMesh;
  /** True when the primary mesh uses per-instance colours. */
  tintPrimary: boolean;
  bakedGrove?: boolean;
  nearby: Uint32Array;
  visible: Uint32Array;
  count: number;
}

/** Instanced clay-storybook vegetation around the player; the city owns all colliders. */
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
    const treeA = assets.get('tree_a');
    const pineA = assets.get('pine_a');
    const bushA = assets.get('bush');
    const flowerA = assets.get('flowerbed');
    const grassA = assets.get('grass');
    const rockA = assets.get('rock');
    if (!treeA || !pineA || !bushA || !flowerA || !grassA || !rockA) return;

    if (!material) return;

    // Upgrade the shared MegaKit textured foliage material with bold vibrant colors, lush emerald self-AO, and sunlit leaf translucency.
    // Keep roughness matte (0.94) and moderate envMapIntensity (0.42) so double-sided leaf cards never catch milky sky-HDRI glare.
    const leafMat = material.clone();
    leafMat.roughness = 0.94;
    leafMat.metalness = 0;
    leafMat.envMapIntensity = 0.42;
    leafMat.alphaTest = 0.48;
    leafMat.onBeforeCompile = (shader) => {
      shader.vertexShader = 'varying float vLeafUp;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvLeafUp = normal.y;',
      );
      shader.fragmentShader = 'varying float vLeafUp;\n' + shader.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
          // Bold vibrant Astro Bot / Mario foliage punch + rich emerald canopy self-AO (deep green undersides, bright sunlit crowns).
          float fLum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          diffuseColor.rgb = mix(vec3(fLum), diffuseColor.rgb, 1.22);
          float crownLift = smoothstep(-0.55, 0.75, vLeafUp);
          diffuseColor.rgb *= mix(vec3(0.58, 0.76, 0.68), vec3(1.12, 1.08, 0.95), crownLift);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        #if NUM_DIR_LIGHTS > 0
          vec3 sunDir = directionalLights[0].direction;
          vec3 viewDir = normalize(vViewPosition);
          float backlit = smoothstep(0.10, 0.96, dot(-sunDir, viewDir));
          float edge = 1.0 - saturate(dot(normal, viewDir));
          float wrap = smoothstep(-0.72, 0.35, dot(normal, sunDir));
          vec3 transmitted = diffuseColor.rgb * directionalLights[0].color * vec3(1.06, 1.02, 0.56);
          totalEmissiveRadiance += transmitted * wrap * (0.045 + backlit * (0.14 + 0.22 * edge));
        #endif`);
    };
    leafMat.customProgramCacheKey = () => 'megakit-bold-leaves-v2';
    addWindSway(leafMat, { amp: 0.085, speed: 1.55, minH: 0.14, maxH: 1.45 });
    ctx.onDispose(() => leafMat.dispose());

    const rockMat = (rockMaterial ?? material).clone();
    rockMat.roughness = 0.86;
    rockMat.metalness = 0.04;
    rockMat.envMapIntensity = 0.78;
    ctx.onDispose(() => rockMat.dispose());

    // Gentle luminous botanical tints that keep MegaKit's brown oak bark natural while giving rich foliage variety.
    const oakTints = [0xffffff, 0xf2ffdc, 0xe4ffe6, 0xfff4d6, 0xffe4ec] as const;
    const pineTints = [0xffffff, 0xeaffea, 0xe0f8e8, 0xf2ffe6] as const;
    const bushTints = [0xffffff, 0xeeffda, 0xe2ffe8, 0xfff7dc] as const;
    const pickTint = (palette: readonly number[], hv: number): number => palette[Math.floor(hv * palette.length) % palette.length];

    const items = new Map<NatureId, NaturePut[]>();
    const add = (p: NaturePut): void => { (items.get(p.id) ?? items.set(p.id, []).get(p.id))?.push(p); };

    for (const tree of CITY_LAYOUT.trees) {
      if (!showCityTree(tree) || isInGlenShowcaseBlock(tree.x, tree.z)) continue;
      const crown = treePlatforms(tree)[4];
      const baseHeight = crown ? crown.center[1] + crown.size[1] / 2 - tree.base : (tree.kind === 'pine' ? 4.6 : 4.5) * tree.s;
      // Solid climbable trees keep exact collider height; decorative shade/forest trees grow tall and graceful.
      const height = crown ? baseHeight : baseHeight * (tree.kind === 'pine' ? 1.24 : 1.38);
      const hv = hash(tree.x, tree.z, 2);
      const id: NatureId = tree.kind === 'pine' ? 'pine_a' : 'tree_a';
      const a = assets.get(id);
      if (!a) continue;
      const s = height / a.size.y;
      const tint = tree.kind === 'pine' ? pickTint(pineTints, hv) : pickTint(oakTints, hv);
      const wScale = crown
        ? (tree.kind === 'pine' ? 0.85 + hash(tree.z, tree.x, 3) * 0.24 : 0.92 + hash(tree.z, tree.x, 3) * 0.24)
        : (tree.kind === 'pine' ? 0.82 + hash(tree.z, tree.x, 3) * 0.18 : 0.78 + hash(tree.z, tree.x, 3) * 0.20);
      add({ id, x: tree.x, y: tree.base - (crown ? 0.06 : 0.20), z: tree.z, yaw: Math.sin(tree.x * 7 + tree.z) * Math.PI, s, w: wScale, tint });
    }

    for (const p of GREEN_PLAN) {
      const hv = hash(p.x, p.z, 19);
      let tint = 0xffffff;
      if (p.id === 'tree_a') tint = pickTint(oakTints, hv);
      else if (p.id === 'pine_a') tint = pickTint(pineTints, hv);
      else if (p.id === 'bush') tint = pickTint(bushTints, hv);
      else if (p.id === 'flowerbed') tint = districtFlowerTint(districtAt(p.x, p.z).id, hv);
      else if (p.id === 'grass') tint = pickTint(bushTints, hv);
      add({ ...p, tint });
    }

    const setupInstanced = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      capacity: number,
      castsShadow: boolean,
      needsColor: boolean,
      name: string,
    ): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(geo, mat, capacity);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (needsColor) mesh.setColorAt(0, this.tint.set(0xffffff));
      mesh.castShadow = castsShadow && Quality.propShadows;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.name = name;
      ctx.root.add(mesh);
      ctx.onDispose(() => mesh.dispose());
      return mesh;
    };

    for (const [id, list] of items) {
      const capacity = Math.min(list.length, CAP[id]);
      if (capacity <= 0) continue;
      const casts = CASTS.has(id);
      const a = assets.get(id);
      if (!a) continue;
      const mat = id === 'rock' ? rockMat : leafMat;
      const tintPrimary = id !== 'rock';
      const mesh = setupInstanced(a.geometry, mat, capacity, casts, tintPrimary, `nature-${id}`);
      this.groups.push({ id, items: list, mesh, tintPrimary, nearby: new Uint32Array(capacity), visible: new Uint32Array(capacity), count: 0 });
    }

    // Single-draw-call rounded stepping stones across neighborhood parks, around city ponds, and Alun-Alun corner lawns.
    const parkStones = buildCityParkSteppingStones(CITY_LAYOUT);
    if (parkStones) {
      ctx.root.add(parkStones);
      ctx.onDispose(() => {
        parkStones.geometry.dispose();
        (parkStones.material as THREE.Material).dispose();
      });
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
      const { id, items, mesh, accentMesh, tintPrimary, nearby, visible } = group;
      if (shadowFlip) {
        const cast = CASTS.has(id) && Quality.propShadows;
        mesh.castShadow = cast;
        if (accentMesh) accentMesh.castShadow = cast;
      }
      if (!moved && mesh.castShadow) continue;
      const solid = CASTS.has(id) || id === 'rock';
      const crownRange = CASTS.has(id) ? Quality.chunkScale : 1;
      // Keep the small grove intact over its baked ground shadows throughout the park.
      const R = Math.max(group.bakedGrove ? 40 + EDGE : solid ? 25 : 0, RADIUS[id] * Quality.natureRadius * crownRange);
      if (moved) {
        const cap = group.bakedGrove ? nearby.length : Math.max(1, Math.round(nearby.length * Quality.natureDensity));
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
      if (accentMesh) accentMesh.count = n;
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
        if (tintPrimary) mesh.setColorAt(i, this.tint.set(p.tint));
        if (accentMesh) {
          accentMesh.setMatrixAt(i, d.matrix);
          accentMesh.setColorAt(i, this.tint.set(p.tint));
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (tintPrimary && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      if (accentMesh) {
        accentMesh.instanceMatrix.needsUpdate = true;
        if (accentMesh.instanceColor) accentMesh.instanceColor.needsUpdate = true;
      }
    }
  }
}
