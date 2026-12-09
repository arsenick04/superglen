import * as THREE from 'three';
import type { LevelContext } from '../Level';
import { box, cyl, merge, sph, type Part } from './ColorMesh';
import { Clip, type Crowd, VARIANT_COUNT, randomLook } from './Crowd';
import { riverCenterX, riverHalfWidth, riverSlopeDXDZ, riverWaterY } from './CityRiver';
import { groundY } from './CityTerrain';

/**
 * ALIVE SUNGAI BOTANICA:
 *   1. 4 animated traditional wooden boats (Perahu Sampan) drifting gracefully along Sungai Botanica
 *      (passing smoothly right underneath the elevated flyovers & taller arched bridges!) with sleek
 *      GPU-skinned `Crowd` human rowers wearing woven bamboo caping hats, animated paddles, and wake rings.
 *   2. 6 peaceful `Crowd` citizens fishing along the riverbanks & Dermaga docks (seated naturally on
 *      wooden stools with curved bamboo fishing rods, thin lines, and gently bobbing red-and-white floats!).
 *
 * Lightweight & zero per-frame allocations: people share the city's sleek `Crowd` renderer (0 extra draw calls!),
 * props merge into 1 static mesh, 4 boat groups animate in-place, and 6 bobbing float spheres.
 */

interface BoatSlot {
  group: THREE.Group;
  oar: THREE.Mesh;
  zMin: number;
  zMax: number;
  z: number;
  dir: 1 | -1;
  speed: number;
  latOff: number;
  phase: number;
  variant: number;
  look: number;
}

interface AnglerCrowdSlot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  variant: number;
  look: number;
}

interface FloatSlot {
  mesh: THREE.Mesh;
  baseY: number;
  phase: number;
}

export interface RiverLifeHandle {
  update(dt: number): void;
  dispose(): void;
}

function makeSeededRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeBoatModel(hullHex: number): { group: THREE.Group; oar: THREE.Mesh } {
  const group = new THREE.Group();
  const parts: Part[] = [
    // Curved sampan wooden hull (pointed bow + stern)
    { g: box(1.16, 0.34, 2.95), c: hullHex, p: [0, 0.14, 0] },
    { g: box(0.78, 0.32, 0.74), c: hullHex, p: [0, 0.17, 1.7] },
    { g: box(0.78, 0.32, 0.74), c: hullHex, p: [0, 0.17, -1.7] },
    { g: box(1.1, 0.08, 2.85), c: 0x6b4423, p: [0, 0.32, 0] }, // dark rim gunwale
    // Wooden bench seats
    { g: box(0.98, 0.08, 0.36), c: 0xc9965c, p: [0, 0.28, -0.35] },
    { g: box(0.98, 0.08, 0.36), c: 0xc9965c, p: [0, 0.28, 0.65] },
    // Traditional Indonesian woven bamboo caping hat perched snugly on the full-scale adult Crowd rower's head!
    { g: cyl(0.05, 0.34, 0.18, 12), c: 0xe6c473, p: [0, 1.34, -0.34] },
    // Colorful woven basket / fruit cargo at the bow
    { g: cyl(0.24, 0.18, 0.28, 8), c: 0xd9a05b, p: [0, 0.44, 0.98] },
    { g: sph(0.12, 6, 5), c: 0xff9f43, p: [0.06, 0.6, 0.99] },
    { g: sph(0.11, 6, 5), c: 0x67b838, p: [-0.08, 0.59, 0.95] },
  ];
  const hullGeo = merge(parts);
  const hullMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.76, metalness: 0.04 });
  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  hullMesh.castShadow = false;
  hullMesh.receiveShadow = true;
  group.add(hullMesh);

  // Animated wooden paddle pivoting smoothly on the right side
  const oarGeo = merge([
    { g: cyl(0.028, 0.028, 1.45, 6), c: 0x8f5b34, p: [0, -0.45, 0] },
    { g: box(0.18, 0.42, 0.04), c: 0xc9965c, p: [0, -1.12, 0] },
  ]);
  const oar = new THREE.Mesh(oarGeo, hullMat);
  oar.position.set(0.56, 0.64, -0.12);
  group.add(oar);

  // Subtle white bow-wake ring hugging the water surface
  const wakeGeo = new THREE.RingGeometry(0.68, 1.08, 12);
  wakeGeo.rotateX(-Math.PI / 2);
  wakeGeo.scale(0.8, 1, 1.9);
  const wakeMat = new THREE.MeshBasicMaterial({ color: 0xe8fbff, transparent: true, opacity: 0.36, depthWrite: false });
  const wake = new THREE.Mesh(wakeGeo, wakeMat);
  wake.position.y = 0.03;
  group.add(wake);

  return { group, oar };
}

export function mountRiverLife(ctx: LevelContext, crowd: Crowd): RiverLifeHandle {
  const { root } = ctx;
  const boats: BoatSlot[] = [];
  const anglers: AnglerCrowdSlot[] = [];
  const floats: FloatSlot[] = [];
  const disposables: { dispose(): void }[] = [];
  const rnd = makeSeededRand(70421);

  // ---- 1. 4 Drifting Wooden Boats along Sungai Botanica (gliding smoothly under our tall flyovers & bridges!) ----
  const boatDefs: [number, number, number, 1 | -1, number, number, number][] = [
    // [zMin, zMax, startZ, dir, speed, latOff, hullHex]
    [-92, -8, -42, 1, 1.65, -1.2, 0x9c6638],
    [-12, 46, 18, 1, 1.45, 1.1, 0xa87140],
    [24, 98, 66, -1, 1.55, -1.1, 0x8c5930],
    [62, 134, 108, -1, 1.4, 1.2, 0xa66d3c],
  ];

  for (let i = 0; i < boatDefs.length; i++) {
    const [zMin, zMax, startZ, dir, speed, latOff, hull] = boatDefs[i];
    const { group, oar } = makeBoatModel(hull);
    group.name = `river-boat-${i}`;
    root.add(group);
    group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        disposables.push(o.geometry);
        if (o.material instanceof THREE.Material) disposables.push(o.material);
      }
    });
    boats.push({
      group,
      oar,
      zMin,
      zMax,
      z: startZ,
      dir,
      speed,
      latOff,
      phase: i * 1.7,
      variant: i % VARIANT_COUNT,
      look: randomLook(rnd),
    });
  }

  // ---- 2. 6 Peaceful Stylized Human Citizens Fishing (Warga Memancing) along banks & wooden docks! ----
  const anglerSpots: { x: number; z: number; faceX: number; hat: number; onDockY?: number }[] = [
    // Seated on Dermaga Alun-Alun & Dermaga Metropolitan!
    { x: 31.8, z: 12.6, faceX: 1, hat: 0xe6c473, onDockY: 0.14 },
    { x: 4.5, z: 76.6, faceX: -1, hat: 0xf4d35e, onDockY: 0.32 },
    // Seated peacefully along grassy riverbanks (clear of bridges & roads)
    { x: riverCenterX(-18) - riverHalfWidth(-18) - 1.2, z: -18, faceX: 1, hat: 0xe6c473 },
    { x: riverCenterX(24) + riverHalfWidth(24) + 1.2, z: 24, faceX: -1, hat: 0xf5e6c8 },
    { x: riverCenterX(62) - riverHalfWidth(62) - 1.2, z: 62, faceX: 1, hat: 0xe6c473 },
    { x: riverCenterX(112) + riverHalfWidth(112) + 1.2, z: 112, faceX: -1, hat: 0xffe082 },
  ];

  const anglerParts: Part[] = [];
  const floatGeo = merge([
    { g: sph(0.085, 8, 6), c: 0xff3b30, p: [0, 0.04, 0] },
    { g: sph(0.075, 8, 6), c: 0xffffff, p: [0, -0.02, 0] },
  ]);
  const floatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 });
  disposables.push(floatGeo, floatMat);

  for (let i = 0; i < anglerSpots.length; i++) {
    const sp = anglerSpots[i];
    const y0 = sp.onDockY ?? groundY(sp.x, sp.z);
    const dir = sp.faceX; // +1 faces east (+x), -1 faces west (-x)
    const wy = riverWaterY(sp.z);
    const yaw = dir > 0 ? Math.PI / 2 : -Math.PI / 2;

    // Register sleek GPU-skinned full-size adult human citizen (scale 1.12 matching walking city adults!)
    anglers.push({
      x: sp.x + dir * 0.14,
      y: y0 - 0.34,
      z: sp.z,
      yaw,
      variant: (i + 2) % VARIANT_COUNT,
      look: randomLook(rnd),
    });

    // Wooden folding stool + woven fish bucket beside them + bamboo caping hat snugly on their head!
    anglerParts.push({ g: box(0.48, 0.52, 0.48), c: 0x8f5b34, p: [sp.x, y0 + 0.26, sp.z] });
    anglerParts.push({ g: cyl(0.20, 0.16, 0.32, 8), c: 0x4dabf7, p: [sp.x - dir * 0.24, y0 + 0.16, sp.z + 0.60] });
    anglerParts.push({ g: cyl(0.05, 0.34, 0.18, 12), c: sp.hat, p: [sp.x + dir * 0.10, y0 + 1.54, sp.z] });

    // Long slender bamboo fishing rod held in their hands extending gracefully over the water!
    const rodLen = 3.3;
    const tipX = sp.x + dir * 3.05;
    const tipY = y0 + 1.92;
    anglerParts.push({
      g: cyl(0.018, 0.036, rodLen, 6),
      c: 0xc29b48,
      p: [sp.x + dir * 1.62, y0 + 1.40, sp.z],
      r: [0, 0, -dir * 1.22],
    });
    // Thin vertical fishing line from rod tip down to water surface
    const lineH = Math.max(0.4, tipY - wy);
    anglerParts.push({
      g: cyl(0.006, 0.006, lineH, 4),
      c: 0xffffff,
      p: [tipX, wy + lineH * 0.5, sp.z],
    });

    // Animated bobbing red-and-white fishing float (pelampung) right on the water!
    const fMesh = new THREE.Mesh(floatGeo, floatMat);
    fMesh.position.set(tipX, wy + 0.02, sp.z);
    root.add(fMesh);
    floats.push({ mesh: fMesh, baseY: wy + 0.02, phase: i * 1.3 });
  }

  const anglerGeo = merge(anglerParts);
  const anglerMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.76, metalness: 0.04 });
  const anglerMesh = new THREE.Mesh(anglerGeo, anglerMat);
  anglerMesh.name = 'river-anglers-props';
  anglerMesh.castShadow = false;
  anglerMesh.receiveShadow = true;
  root.add(anglerMesh);
  disposables.push(anglerGeo, anglerMat);

  let t = 0;

  return {
    update(dt: number) {
      t += dt;
      // Gently glide all 4 wooden sampans along the winding river centerline & draw their sleek Crowd rowers!
      for (let i = 0; i < boats.length; i++) {
        const b = boats[i];
        b.z += b.dir * b.speed * dt;
        if (b.z > b.zMax) {
          b.z = b.zMax;
          b.dir = -1;
        } else if (b.z < b.zMin) {
          b.z = b.zMin;
          b.dir = 1;
        }
        const cx = riverCenterX(b.z);
        const slope = riverSlopeDXDZ(b.z);
        const wy = riverWaterY(b.z);
        const bob = Math.sin(t * 2.4 + b.phase) * 0.035;
        const bx = cx + b.latOff;
        b.group.position.set(bx, wy + bob, b.z);
        // Align boat cleanly along the winding river tangent in its direction of travel!
        const yaw = Math.atan2(slope * b.dir, b.dir);
        b.group.rotation.set(Math.sin(t * 1.9 + b.phase) * 0.025, yaw, Math.cos(t * 2.1 + b.phase) * 0.03);
        // Smooth gentle rowing motion!
        const stroke = Math.sin(t * 3.1 + b.phase);
        b.oar.rotation.set(stroke * 0.42, 0, -0.32 + Math.cos(t * 3.1 + b.phase) * 0.16);
        // Place full-size adult seated Crowd human rower right on the sampan's rear wooden bench!
        const rx = bx - Math.sin(yaw) * 0.18;
        const rz = b.z - Math.cos(yaw) * 0.18;
        crowd.add(b.variant, b.look, rx, wy + bob - 0.46, rz, yaw, 1.08, crowd.row(b.variant, Clip.ride, 0), 0, 0);
      }
      // Draw all 6 full-size adult seated Crowd human anglers along docks & riverbanks!
      for (let i = 0; i < anglers.length; i++) {
        const a = anglers[i];
        crowd.add(a.variant, a.look, a.x, a.y, a.z, a.yaw, 1.12, crowd.row(a.variant, Clip.ride, 0), 0, 0);
      }
      // Bob fishing floats on the river ripples (occasional cute fish nibble dip!)
      for (let i = 0; i < floats.length; i++) {
        const f = floats[i];
        const nibble = Math.sin(t * 1.1 + f.phase) > 0.88 ? -0.09 * Math.abs(Math.sin(t * 12 + f.phase)) : 0;
        f.mesh.position.y = f.baseY + Math.sin(t * 3.2 + f.phase) * 0.025 + nibble;
      }
    },
    dispose() {
      for (const b of boats) root.remove(b.group);
      for (const f of floats) root.remove(f.mesh);
      root.remove(anglerMesh);
      const seen = new Set<object>();
      for (const d of disposables) {
        if (seen.has(d)) continue;
        seen.add(d);
        d.dispose();
      }
    },
  };
}
