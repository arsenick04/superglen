import * as THREE from 'three';
import { isInGlenShowcaseBlock } from './BotanicaHomes';
import { CITY, FACE_VEC, type CityLayout } from './CityData';
import { inSawahZone, inWorshipSite } from './CityLandmarks';
import { inRiverChannel, inUnderpass, onRiverBridge } from './CityRiver';
import { groundY, roadGroundY } from './CityTerrain';
import { box, cone, cyl, merge, sph, type Part } from './ColorMesh';
import { Quality } from '../../core/Quality';

const CREAM = 0xfff2cf;
const STONE = 0xdcc8ad;
const TEAL = 0x4b8f96;
const TEAL_DARK = 0x3b767d;
const GOLD_HOOD = 0xe8a44c;
const OAK = 0xbd7a4a;
const OAK_DARK = 0x945934;
const CORAL = 0xdf6b59;
const SKY_SIGN = 0x56b4e6;

export interface StorybookFurnitureHandle {
  update(camera: THREE.Camera, px: number, pz: number): void;
  setMood(mood: 'day' | 'sunset' | 'night', weather?: 'clear' | 'rain'): void;
  dispose(): void;
}

function prepPart(
  g: THREE.BufferGeometry,
  c: number,
  p: [number, number, number] = [0, 0, 0],
  r: [number, number, number] = [0, 0, 0],
  s: [number, number, number] = [1, 1, 1],
): Part {
  const nonIdx = g.index ? g.toNonIndexed() : g;
  if (nonIdx !== g) g.dispose();
  nonIdx.deleteAttribute('uv');
  return { g: nonIdx, c, p, r, s };
}

/** Determine Y-rotation so a streetlamp's +X arm points cleanly toward the nearest road centreline. */
export function lampYaw(layout: CityLayout, x: number, z: number): number {
  let bestDist = Infinity;
  let yaw = 0;
  for (const r of layout.roads) {
    const alongX = r.x1 - r.x0 > r.z1 - r.z0;
    const cx = (r.x0 + r.x1) / 2;
    const cz = (r.z0 + r.z1) / 2;
    if (alongX) {
      if (x < r.x0 - 2 || x > r.x1 + 2) continue;
      const d = Math.abs(z - cz);
      if (d < bestDist) {
        bestDist = d;
        // Local +X rotated by -PI/2 points +Z; by +PI/2 points -Z.
        yaw = z < cz ? -Math.PI / 2 : Math.PI / 2;
      }
    } else {
      if (z < r.z0 - 2 || z > r.z1 + 2) continue;
      const d = Math.abs(x - cx);
      if (d < bestDist) {
        bestDist = d;
        yaw = x < cx ? 0 : Math.PI;
      }
    }
  }
  return yaw;
}

/** Build reusable storybook rounded lantern streetlamp geometry (pole + globe, centered at base). */
function buildLampGeometries(): { pole: THREE.BufferGeometry; globe: THREE.BufferGeometry } {
  const parts: Part[] = [
    prepPart(cyl(0.22, 0.28, 0.34, 7), STONE, [0, 0.17, 0]),
    prepPart(cyl(0.075, 0.11, 3.05, 7), TEAL, [0, 1.85, 0]),
    prepPart(cyl(0.125, 0.125, 0.11, 7), CREAM, [0, 0.41, 0]),
    prepPart(cyl(0.105, 0.105, 0.09, 7), CREAM, [0, 3.27, 0]),
    prepPart(cyl(0.048, 0.052, 0.68, 6), TEAL, [0.32, 3.41, 0], [0, 0, Math.PI / 2]),
    prepPart(sph(0.095, 6, 4), CREAM, [0, 3.45, 0]),
    prepPart(cone(0.30, 0.23, 7), GOLD_HOOD, [0.62, 3.54, 0]),
    prepPart(cyl(0.23, 0.27, 0.055, 7), CREAM, [0.62, 3.41, 0]),
  ];
  const globeParts: Part[] = [
    prepPart(sph(0.20, 6, 4), 0xfff0b2, [0.62, 3.23, 0]),
  ];
  return { pole: merge(parts), globe: merge(globeParts) };
}

/**
 * Build reusable storybook wooden park bench + cozy terracotta flower planter at +X end.
 * Matches CityData's exact 1.8 x 0.6 x 0.5m bench collider footprint with ultra-lean geometry!
 */
function buildBenchGeometry(): THREE.BufferGeometry {
  const parts: Part[] = [
    // Soft ground contact shadow strip
    prepPart(cyl(0.96, 1.0, 0.02, 7), 0x45744a, [0, 0.012, 0], [0, 0, 0], [1.0, 1.0, 0.42]),
    // Warm oak seat planks (seat top sits cleanly at y = 0.48m)
    prepPart(box(1.78, 0.09, 0.24), OAK, [0, 0.44, 0.13]),
    prepPart(box(1.78, 0.09, 0.24), OAK_DARK, [0, 0.44, -0.13]),
    // Warm backrest slats leaning gently backward (-Z)
    prepPart(box(1.76, 0.17, 0.08), OAK, [0, 0.72, -0.25], [-0.14, 0, 0]),
    prepPart(box(1.76, 0.15, 0.08), 0xcf8c58, [0, 0.90, -0.28], [-0.14, 0, 0]),
  ];
  // Sturdy pastel-teal curved legs & cream armrests on both ends
  for (const sx of [-0.74, 0.74]) {
    parts.push(
      prepPart(cyl(0.052, 0.058, 0.44, 6), TEAL, [sx, 0.22, 0.20]),
      prepPart(cyl(0.052, 0.058, 0.90, 6), TEAL, [sx, 0.45, -0.23]),
      prepPart(box(0.09, 0.08, 0.48), TEAL_DARK, [sx, 0.34, 0]),
      prepPart(box(0.11, 0.075, 0.50), CREAM, [sx, 0.62, -0.02]),
      prepPart(cyl(0.08, 0.095, 0.08, 6), STONE, [sx, 0.04, 0.20]),
      prepPart(cyl(0.08, 0.095, 0.08, 6), STONE, [sx, 0.04, -0.23]),
    );
  }
  // Charming rounded terracotta flower pot tucked beside the +X end
  const px = 1.15;
  parts.push(
    prepPart(cyl(0.26, 0.20, 0.34, 7), 0xd97855, [px, 0.17, 0]),
    prepPart(cyl(0.29, 0.28, 0.065, 7), CREAM, [px, 0.35, 0]),
    prepPart(sph(0.24, 6, 4), 0x82b958, [px, 0.49, 0], [0, 0, 0], [1.1, 0.85, 1.1]),
    prepPart(sph(0.14, 5, 4), 0xa6d26c, [px + 0.13, 0.56, 0.08]),
    prepPart(sph(0.09, 5, 4), 0xf08fa6, [px - 0.10, 0.65, 0.10]),
    prepPart(sph(0.085, 5, 4), 0xf6af53, [px + 0.11, 0.67, -0.06]),
  );
  return merge(parts);
}

/** Build reusable cozy storybook Halte Kota Botanica (bus shelter + bench + lollipop bus sign, local +Z faces road). */
function buildHalteGeometry(): THREE.BufferGeometry {
  const parts: Part[] = [
    // Warm honey sandstone shelter platform pad
    prepPart(box(3.4, 0.10, 1.45), 0xe9d3b0, [0, 0.05, 0]),
    // Back timber & cream slat screen (kept compact at local -Z so sidewalk walkway in front stays wide open!)
    prepPart(box(2.85, 1.95, 0.10), CREAM, [0, 1.25, -0.56]),
    prepPart(box(2.45, 1.10, 0.13), 0x7bc2d9, [0, 1.48, -0.55]),
    // Cute colorful city map poster inset inside shelter
    prepPart(box(1.15, 0.72, 0.15), 0xfff8e6, [-0.55, 1.50, -0.54]),
    prepPart(box(0.95, 0.18, 0.16), CORAL, [-0.55, 1.72, -0.54]),
    // Four sturdy pastel-teal columns with sandstone plinths
    ...([-1.35, 1.35] as const).flatMap((sx) => [
      prepPart(cyl(0.08, 0.095, 2.35, 7), TEAL, [sx, 1.26, -0.52]),
      prepPart(cyl(0.075, 0.09, 2.32, 7), TEAL, [sx, 1.24, 0.42]),
      prepPart(cyl(0.14, 0.16, 0.18, 7), STONE, [sx, 0.16, -0.52]),
      prepPart(cyl(0.14, 0.16, 0.18, 7), STONE, [sx, 0.16, 0.42]),
    ]),
    // Gently sloped coral-terracotta roof + cream valance trim + rounded front eaves
    prepPart(box(3.55, 0.18, 1.72), CORAL, [0, 2.52, -0.04], [0.10, 0, 0]),
    prepPart(box(3.62, 0.10, 1.78), CREAM, [0, 2.40, -0.04], [0.10, 0, 0]),
    // Cozy warm oak waiting bench tucked inside
    prepPart(box(2.1, 0.09, 0.42), OAK, [0, 0.50, -0.24]),
    prepPart(box(0.10, 0.42, 0.34), TEAL_DARK, [-0.82, 0.28, -0.24]),
    prepPart(box(0.10, 0.42, 0.34), TEAL_DARK, [0.82, 0.28, -0.24]),
    // Cheerful sky-blue bus-stop lollipop sign post on the right end (+X)
    prepPart(cyl(0.045, 0.055, 2.35, 6), TEAL_DARK, [1.82, 1.20, 0.28]),
    prepPart(cyl(0.12, 0.14, 0.14, 6), STONE, [1.82, 0.10, 0.28]),
    prepPart(cyl(0.32, 0.32, 0.09, 9), CREAM, [1.82, 2.42, 0.28], [Math.PI / 2, 0, 0]),
    prepPart(cyl(0.25, 0.25, 0.11, 9), SKY_SIGN, [1.82, 2.42, 0.28], [Math.PI / 2, 0, 0]),
    prepPart(box(0.24, 0.14, 0.13), GOLD_HOOD, [1.82, 2.42, 0.28]),
  ];
  return merge(parts);
}

/** Find up to 6 clean, unobstructed main-avenue sidewalk verge locations for Halte Kota Botanica shelters. */
export function pickHalteSpots(layout: CityLayout): { x: number; z: number; yaw: number }[] {
  const candidates: { x: number; z: number; yaw: number }[] = [
    // Perumahan West avenue facing +X (south of Glen's block, clear of driveway & crossings)
    { x: -57.4, z: 18, yaw: Math.PI / 2 },
    // Alun-Alun West avenue facing -X (tucked cleanly clear of climbable trees)
    { x: -42.6, z: -26, yaw: -Math.PI / 2 },
    // Sekolah North avenue facing +Z
    { x: -16, z: -57.4, yaw: 0 },
    // Pasar East avenue facing -X
    { x: 57.4, z: 18, yaw: -Math.PI / 2 },
    // Bank / RS South avenue facing -Z
    { x: -18, z: 57.4, yaw: Math.PI },
    // Alun-Alun South avenue facing +Z
    { x: 18, z: 42.6, yaw: 0 },
  ];

  const valid: { x: number; z: number; yaw: number }[] = [];
  for (const c of candidates) {
    if (isInGlenShowcaseBlock(c.x, c.z)) continue;
    if (inRiverChannel(c.x, c.z, 3.0) || onRiverBridge(c.x, c.z, 2.5) || inUnderpass(c.x, c.z, 3.0)) continue;
    if (inWorshipSite(c.x, c.z, 2.5) || inSawahZone(c.x, c.z, 2.5)) continue;
    const hitRoad = layout.roads.some((r) => {
      const half = r.main ? CITY.main.road : CITY.local.road;
      const cx = (r.x0 + r.x1) / 2;
      const cz = (r.z0 + r.z1) / 2;
      const alongX = r.x1 - r.x0 > r.z1 - r.z0;
      return alongX
        ? c.x > r.x0 - 1.5 && c.x < r.x1 + 1.5 && Math.abs(c.z - cz) < half + 1.15
        : c.z > r.z0 - 1.5 && c.z < r.z1 + 1.5 && Math.abs(c.x - cx) < half + 1.15;
    });
    if (hitRoad) continue;
    const hitBuilding = layout.buildings.some(
      (b) =>
        (Math.abs(c.x - b.x) < b.w / 2 + 2.4 && Math.abs(c.z - b.z) < b.d / 2 + 2.4) ||
        b.pieces.some((p) => Math.abs(c.x - p.x) < p.w / 2 + 2.0 && Math.abs(c.z - p.z) < p.d / 2 + 2.0),
    );
    if (hitBuilding) continue;
    const hitProp =
      layout.trees.some((t) => Math.hypot(c.x - t.x, c.z - t.z) < 4.2) ||
      layout.lamps.some((l) => Math.hypot(c.x - l.x, c.z - l.z) < 2.4) ||
      layout.benches.some((b) => Math.hypot(c.x - b.x, c.z - b.z) < 2.8) ||
      layout.ponds.some((p) => Math.hypot(c.x - p.x, c.z - p.z) < p.r + 2.4) ||
      layout.places.signs.some((s) => Math.hypot(c.x - s.x, c.z - s.z) < 2.6) ||
      layout.places.bikes.some((b) => Math.hypot(c.x - b.x, c.z - b.z) < 2.6);
    if (hitProp) continue;
    valid.push(c);
  }
  return valid;
}

/**
 * Single-draw-call welcoming rounded-oval doorstep stepping stones leading from sidewalks into residential front yards
 * (ultra-lean 7-sided stone pads, protects Glen's family home & Stage 1 showcase block).
 */
function buildHouseYardStones(layout: CityLayout): THREE.Mesh | null {
  const parts: Part[] = [];
  let idx = 0;
  for (const b of layout.buildings) {
    if (b.kind !== 'house' || b.glen || isInGlenShowcaseBlock(b.x, b.z)) continue;
    const [fx, fz] = FACE_VEC[b.face];
    const half = b.face < 2 ? b.d / 2 : b.w / 2;
    const doorPiece = b.pieces.find((p) => p.type === 'awning');
    const baseDoorX = doorPiece ? (b.face < 2 ? doorPiece.x : b.x) : b.x;
    const baseDoorZ = doorPiece ? (b.face < 2 ? b.z : doorPiece.z) : b.z;
    // Two gentle honey/warm-grey flat oval stepping stones bridging from the doorstep out toward the sidewalk!
    for (let step = 0; step < 2; step++) {
      const dist = half + 0.95 + step * 1.15;
      const sx = baseDoorX + fx * dist + (step === 1 ? -fz * 0.14 : fz * 0.08);
      const sz = baseDoorZ + fz * dist + (step === 1 ? fx * 0.14 : -fx * 0.08);
      if (isInGlenShowcaseBlock(sx, sz) || inRiverChannel(sx, sz, 1.0) || onRiverBridge(sx, sz, 0.8)) continue;
      if (layout.roads.some((r) => sx > r.x0 - 0.15 && sx < r.x1 + 0.15 && sz > r.z0 - 0.15 && sz < r.z1 + 0.15)) continue;
      const sy = groundY(sx, sz);
      const col = idx++ % 2 === 0 ? 0xe7c79d : 0xb7aea2;
      const scaleX = b.face < 2 ? 0.44 : 0.33;
      const scaleZ = b.face < 2 ? 0.33 : 0.44;
      const yaw = (step === 0 ? 0.08 : -0.10) * (idx % 2 ? 1 : -1);
      parts.push(
        prepPart(cyl(1, 1.08, 0.08, 7), col, [sx, sy + 0.04, sz], [0, yaw, 0], [scaleX, 1, scaleZ]),
      );
    }
  }
  if (!parts.length) return null;
  const geom = merge(parts);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.name = 'storybook-yard-stones';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}

/**
 * Mounts Stage 3 city-wide storybook furniture (lantern streetlamps, wooden benches + flower pots,
 * cozy Halte shelters, and residential front-yard stepping stones) using lean InstancedMeshes.
 */
export function mountStorybookFurniture(layout: CityLayout, root: THREE.Object3D): StorybookFurnitureHandle {
  const disposables: { dispose(): void }[] = [];
  const meshes: THREE.Object3D[] = [];
  const dummy = new THREE.Object3D();

  const batches: { matrices: Float32Array; slots: Int32Array; meshes: THREE.InstancedMesh[]; radius: number }[] = [];
  const viewProjection = new THREE.Matrix4();
  const frustum = new THREE.Frustum();
  const bounds = new THREE.Sphere();
  const matrix = new THREE.Matrix4();

  function addBatch(radius: number, ...instances: THREE.InstancedMesh[]): void {
    const matrices = new Float32Array(instances[0].instanceMatrix.array);
    for (const mesh of instances) {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    }
    const slots = Int32Array.from({ length: matrices.length / 16 }, (_, i) => i * 16);
    batches.push({ matrices, slots, meshes: instances, radius });
  }

  const clayMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0,
    envMapIntensity: 0.72,
  });
  disposables.push(clayMat);

  const globeMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    color: 0xffffff,
    toneMapped: false,
  });
  disposables.push(globeMat);

  // 1. City-wide rounded lantern streetlamps (all L.lamps outside Glen's Stage 1 showcase block).
  const cityLamps = layout.lamps.filter((l) => !isInGlenShowcaseBlock(l.x, l.z));
  if (cityLamps.length > 0) {
    const { pole, globe } = buildLampGeometries();
    disposables.push(pole, globe);
    const poleMesh = new THREE.InstancedMesh(pole, clayMat, cityLamps.length);
    const globeMesh = new THREE.InstancedMesh(globe, globeMat, cityLamps.length);
    poleMesh.name = 'storybook-lamps';
    globeMesh.name = 'storybook-lamp-globes';
    poleMesh.castShadow = Quality.propShadows;
    poleMesh.receiveShadow = true;
    globeMesh.castShadow = false;
    globeMesh.receiveShadow = false;
    for (let i = 0; i < cityLamps.length; i++) {
      const l = cityLamps[i];
      dummy.position.set(l.x, roadGroundY(l.x, l.z), l.z);
      dummy.rotation.set(0, lampYaw(layout, l.x, l.z), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleMesh.setMatrixAt(i, dummy.matrix);
      globeMesh.setMatrixAt(i, dummy.matrix);
    }
    poleMesh.instanceMatrix.needsUpdate = true;
    globeMesh.instanceMatrix.needsUpdate = true;
    root.add(poleMesh, globeMesh);
    meshes.push(poleMesh, globeMesh);
    disposables.push(poleMesh, globeMesh);
    addBatch(4, poleMesh, globeMesh);
  }

  // 2. City-wide rounded oak park benches + terracotta flower pots (exact 1.8 x 0.6 collider footprint).
  if (layout.benches.length > 0) {
    const benchGeo = buildBenchGeometry();
    disposables.push(benchGeo);
    const benchMesh = new THREE.InstancedMesh(benchGeo, clayMat, layout.benches.length);
    benchMesh.name = 'storybook-benches';
    benchMesh.castShadow = Quality.propShadows;
    benchMesh.receiveShadow = true;
    for (let i = 0; i < layout.benches.length; i++) {
      const b = layout.benches[i];
      dummy.position.set(b.x, roadGroundY(b.x, b.z), b.z);
      dummy.rotation.set(0, b.alongX ? 0 : Math.PI / 2, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      benchMesh.setMatrixAt(i, dummy.matrix);
    }
    benchMesh.instanceMatrix.needsUpdate = true;
    root.add(benchMesh);
    meshes.push(benchMesh);
    disposables.push(benchMesh);
    addBatch(2, benchMesh);
  }

  // 3. Cozy Halte Kota Botanica shelters along wide main-avenue sidewalks (clear of all roads/doors/props).
  const haltes = pickHalteSpots(layout);
  if (haltes.length > 0) {
    const halteGeo = buildHalteGeometry();
    disposables.push(halteGeo);
    const halteMesh = new THREE.InstancedMesh(halteGeo, clayMat, haltes.length);
    halteMesh.name = 'storybook-haltes';
    halteMesh.castShadow = Quality.propShadows;
    halteMesh.receiveShadow = true;
    for (let i = 0; i < haltes.length; i++) {
      const h = haltes[i];
      dummy.position.set(h.x, roadGroundY(h.x, h.z), h.z);
      dummy.rotation.set(0, h.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      halteMesh.setMatrixAt(i, dummy.matrix);
    }
    halteMesh.instanceMatrix.needsUpdate = true;
    root.add(halteMesh);
    meshes.push(halteMesh);
    disposables.push(halteMesh);
  }

  // 4. Welcoming residential front-yard doorstep stones (1 draw call, protects Glen's home & Stage 1 block).
  const yardStones = buildHouseYardStones(layout);
  if (yardStones) {
    root.add(yardStones);
    meshes.push(yardStones);
    disposables.push(yardStones.geometry, yardStones.material as THREE.Material);
  }

  return {
    update(camera, px, pz): void {
      frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const shadowReach = Quality.propShadows ? Quality.shadowArea * 2 + 8 : 0;
      for (let b = 0; b < batches.length; b++) {
        const { matrices, slots, meshes, radius } = batches[b];
        let dirty = false;
        let count = 0;
        bounds.radius = radius;
        for (let i = 0; i < matrices.length; i += 16) {
          const x = matrices[i + 12];
          const z = matrices[i + 14];
          bounds.center.set(x, matrices[i + 13] + radius * 0.45, z);
          if ((x - px) ** 2 + (z - pz) ** 2 > shadowReach ** 2 && !frustum.intersectsSphere(bounds)) continue;
          if (slots[count] !== i) {
            slots[count] = i;
            matrix.fromArray(matrices, i);
            for (let m = 0; m < meshes.length; m++) meshes[m].setMatrixAt(count, matrix);
            dirty = true;
          }
          count++;
        }
        for (let m = 0; m < meshes.length; m++) {
          const mesh = meshes[m];
          mesh.count = count;
          mesh.visible = count > 0;
          if (dirty) mesh.instanceMatrix.needsUpdate = true;
        }
      }
    },
    setMood(mood: 'day' | 'sunset' | 'night', weather: 'clear' | 'rain' = 'clear'): void {
      if (mood === 'night') globeMat.color.setHex(0xffde78);
      else if (mood === 'sunset' || weather === 'rain') globeMat.color.setHex(0xffe596);
      else globeMat.color.setHex(0xfff5d4);
    },
    dispose(): void {
      for (const m of meshes) root.remove(m);
      for (const d of disposables) d.dispose();
    },
  };
}
