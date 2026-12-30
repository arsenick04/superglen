import { groveTree, gardenShade, inGrove } from './Grove';
import * as THREE from 'three';
import { Quality } from '../../core/Quality';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { LevelContext } from '../Level';
import { CITY_LAYOUT, districtAt, showCityTree, treePlatforms, type CityTree } from './CityData';
import { isInGlenShowcaseBlock } from './BotanicaHomes';
import {
  buildCityParkSteppingStones,
  buildStorybookNatureGeometries,
  districtFlowerTint,
  districtTreeCanopyTint,
  storybookBushTint,
  storybookPineTint,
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

    const story = buildStorybookNatureGeometries({
      tree_a: treeA.size,
      pine_a: pineA.size,
      bush: bushA.size,
      flowerbed: flowerA.size,
      grass: grassA.size,
      rock: rockA.size,
    });
    ctx.onDispose(() => story.dispose());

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
      const dist = districtAt(tree.x, tree.z).id;
      const tint = tree.kind === 'pine' ? storybookPineTint(hv) : districtTreeCanopyTint(dist, hv);
      const wScale = crown
        ? (tree.kind === 'pine' ? 0.85 + hash(tree.z, tree.x, 3) * 0.24 : 0.92 + hash(tree.z, tree.x, 3) * 0.24)
        : (tree.kind === 'pine' ? 0.82 + hash(tree.z, tree.x, 3) * 0.18 : 0.78 + hash(tree.z, tree.x, 3) * 0.20);
      add({ id, x: tree.x, y: tree.base - (crown ? 0.06 : 0.20), z: tree.z, yaw: Math.sin(tree.x * 7 + tree.z) * Math.PI, s, w: wScale, tint });
    }

    for (const p of GREEN_PLAN) {
      const dist = districtAt(p.x, p.z).id;
      const hv = hash(p.x, p.z, 19);
      let tint = p.tint;
      if (p.id === 'tree_a') tint = districtTreeCanopyTint(dist, hv);
      else if (p.id === 'pine_a') tint = storybookPineTint(hv);
      else if (p.id === 'bush') tint = storybookBushTint(hv);
      else if (p.id === 'flowerbed') tint = districtFlowerTint(dist, hv);
      else if (p.id === 'rock') tint = 0xffffff;
      add({ ...p, tint });
    }

    // Matte clay-storybook materials (calm GPU wind sway on canopies, bushes, flowers, and grass; rooted trunks & boulders).
    const makeClayMat = (opts?: { leaves?: boolean; sway?: { amp: number; speed: number; minH: number; maxH: number }; roughness?: number; doubleSide?: boolean }): THREE.MeshStandardMaterial => {
      const m = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: opts?.roughness ?? 0.9,
        metalness: 0,
        envMapIntensity: 0.72,
        side: opts?.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      });
      if (opts?.leaves) {
        // Tactile miniature-leaf cluster detail (IMG_3901/3902 & Astro Bot velvety canopy tufts) + warm sunlit translucency.
        m.onBeforeCompile = (shader) => {
          shader.vertexShader = 'varying float vLeafUp;\nvarying vec3 vLeafPos;\n' + shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\nvLeafUp = normal.y;\nvLeafPos = position;',
          );
          shader.fragmentShader = 'varying float vLeafUp;\nvarying vec3 vLeafPos;\n' + shader.fragmentShader
            .replace('#include <color_fragment>', `#include <color_fragment>
              // Fine organic tufted miniature-leaf dimples (velvety Astro Bot / IMG_3902 canopy texture, zero glare).
              vec3 lp = vLeafPos * 10.5;
              float tuftA = sin(lp.x + sin(lp.z * 0.85)) * cos(lp.y * 1.12 + cos(lp.x * 0.7)) * sin(lp.z - lp.y * 0.6);
              float tuftB = cos(lp.x * 2.1 - lp.z * 1.7) * sin(lp.y * 2.3 + lp.x * 1.3);
              float leafTuft = tuftA * 0.65 + tuftB * 0.35;
              // Soft canopy self-AO: cool lush shade on undersides, bright warm sunlight on upper crowns.
              float crownLift = smoothstep(-0.65, 0.75, vLeafUp);
              diffuseColor.rgb *= mix(vec3(0.74, 0.84, 0.92), vec3(1.05, 1.04, 0.96), crownLift);
              diffuseColor.rgb *= 1.0 + leafTuft * 0.085;`)
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
              {
                vec3 lp2 = vLeafPos * 12.0;
                float bx = cos(lp2.x + lp2.z * 0.7) * sin(lp2.y * 1.1);
                float by = sin(lp2.y * 1.2 - lp2.x * 0.8) * cos(lp2.z * 1.1);
                normal = normalize(normal + vec3(bx * 0.14, by * 0.14, 0.0) + vec3(0.0, 0.0, 1e-4));
              }`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            #if NUM_DIR_LIGHTS > 0
              vec3 sunDir = directionalLights[0].direction;
              vec3 viewDir = normalize(vViewPosition);
              float backlit = smoothstep(0.08, 0.96, dot(-sunDir, viewDir));
              float edge = 1.0 - saturate(dot(normal, viewDir));
              float thickness = 1.0 - smoothstep(0.06, 0.64, max(diffuseColor.g, diffuseColor.r));
              float wrap = smoothstep(-0.78, 0.32, dot(normal, sunDir));
              float scatter = exp2(-2.3 * thickness) * (0.22 + 0.78 * edge) * (0.24 + 0.85 * backlit);
              vec3 transmitted = diffuseColor.rgb * directionalLights[0].color * vec3(1.04, 0.98, 0.56);
              totalEmissiveRadiance += transmitted * wrap * (0.045 + backlit * (0.12 + 0.20 * edge) + scatter * 0.48);
            #endif`);
        };
        m.customProgramCacheKey = () => 'botanica-leaves-v4';
      }
      if (opts?.sway) addWindSway(m, opts.sway);
      ctx.onDispose(() => m.dispose());
      return m;
    };

    const trunkMat = makeClayMat({ roughness: 0.92 });
    const canopyMat = makeClayMat({ leaves: true,
      roughness: 0.88,
      sway: { amp: 0.13, speed: 1.2, minH: treeA.size.y * 0.5, maxH: treeA.size.y },
    });
    const pineMat = makeClayMat({ leaves: true,
      roughness: 0.89,
      sway: { amp: 0.10, speed: 1.15, minH: pineA.size.y * 0.28, maxH: pineA.size.y },
    });
    const bushMat = makeClayMat({ leaves: true,
      roughness: 0.89,
      sway: { amp: 0.055, speed: 1.85, minH: bushA.size.y * 0.12, maxH: bushA.size.y },
    });
    const flowerLeafMat = makeClayMat({ leaves: true,
      roughness: 0.9,
      sway: { amp: 0.045, speed: 2.0, minH: flowerA.size.y * 0.1, maxH: flowerA.size.y },
    });
    const flowerBloomMat = makeClayMat({
      roughness: 0.85,
      sway: { amp: 0.055, speed: 2.0, minH: flowerA.size.y * 0.1, maxH: flowerA.size.y },
    });
    const grassMat = makeClayMat({
      roughness: 0.9,
      doubleSide: true,
      sway: { amp: 0.085, speed: 2.25, minH: grassA.size.y * 0.08, maxH: grassA.size.y },
    });
    const rockMat = makeClayMat({ roughness: 0.94 });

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

      if (id === 'tree_a') {
        // Assign each oak to one batch. The protected showcase was excluded at collection.
        const grove: NaturePut[] = [], streets: NaturePut[] = [], other: NaturePut[] = [];
        for (const p of list) {
          if (inGrove(p.x, p.z)) grove.push(p);
          else if (districtAt(p.x, p.z).id === 'perumahan') streets.push(p);
          else other.push(p);
        }
        const local = groveTree(ctx, treeA.size.y);
        const leafMat = makeClayMat({ leaves: true, sway: { amp: 0.09, speed: 1.2, minH: treeA.size.y * 0.5, maxH: treeA.size.y } });
        leafMat.map = local.map;
        gardenShade(ctx, grove, treeA.size.y);
        for (const [i, p] of grove.entries()) p.tint = [0x9fc94b, 0x7cb856, 0xeda35a, 0xf583a1, 0xa8d259][i % 5];
        for (const subset of [grove, streets, other]) {
          const localTree = subset !== other;
          const crown = subset === grove ? local.crown : subset === streets ? local.streetCrown : story.treeCanopy;
          const n = Math.min(capacity, subset.length);
          if (!n) continue;
          const mesh = setupInstanced(localTree ? local.trunk : story.treeTrunk, trunkMat, n, casts, false, 'nature-tree-trunk');
          const accentMesh = setupInstanced(crown, localTree ? leafMat : canopyMat, n, casts, true, 'nature-tree-canopy');
          this.groups.push({ id, items: subset, bakedGrove: subset === grove, mesh, accentMesh, tintPrimary: false, nearby: new Uint32Array(n), visible: new Uint32Array(n), count: 0 });
        }
      } else if (id === 'flowerbed') {
        const mesh = setupInstanced(story.flowerLeaf, flowerLeafMat, capacity, false, false, 'nature-flower-leaf');
        const accentMesh = setupInstanced(story.flowerBloom, flowerBloomMat, capacity, false, true, 'nature-flower-bloom');
        this.groups.push({ id, items: list, mesh, accentMesh, tintPrimary: false, nearby: new Uint32Array(capacity), visible: new Uint32Array(capacity), count: 0 });
      } else {
        const geo = id === 'pine_a' ? story.pine : id === 'bush' ? story.bush : id === 'grass' ? story.grass : story.rock;
        const mat = id === 'pine_a' ? pineMat : id === 'bush' ? bushMat : id === 'grass' ? grassMat : rockMat;
        const tintPrimary = id === 'pine_a' || id === 'bush' || id === 'grass';
        const mesh = setupInstanced(geo, mat, capacity, casts, tintPrimary, `nature-${id}`);
        this.groups.push({ id, items: list, mesh, tintPrimary, nearby: new Uint32Array(capacity), visible: new Uint32Array(capacity), count: 0 });
      }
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
