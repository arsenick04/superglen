import * as THREE from 'three';
import type { LevelContext } from '../Level';
import { box, cyl, merge, sph, type Part } from './ColorMesh';
import { riverCenterX, riverHalfWidth, riverSlopeDXDZ, riverWaterY } from './CityRiver';
import { groundY } from './CityTerrain';

/**
 * ALIVE SUNGAI BOTANICA:
 *   1. 4 animated traditional wooden boats (Perahu Sampan) drifting gracefully along Sungai Botanica
 *      (passing smoothly right underneath the elevated flyovers & taller arched bridges!) with cheerful
 *      passengers/rowers in woven bamboo caping hats, animated rowing paddles, and water-wake ripples.
 *   2. 6 peaceful citizens fishing along the riverbanks & Dermaga docks (seated on wooden stools with
 *      curved bamboo fishing rods, thin lines, and gently bobbing red-and-white fishing floats!).
 *
 * Lightweight & zero per-frame allocations: 1 static merged mesh for seated anglers + rods, 4 tiny boat groups
 * animated in-place, and 6 bobbing float spheres.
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

function makeBoatModel(shirtHex: number, hullHex: number): { group: THREE.Group; oar: THREE.Mesh } {
  const group = new THREE.Group();
  const parts: Part[] = [
    // Curved sampan wooden hull (pointed bow + stern)
    { g: box(1.12, 0.34, 2.85), c: hullHex, p: [0, 0.14, 0] },
    { g: box(0.76, 0.32, 0.72), c: hullHex, p: [0, 0.17, 1.65] },
    { g: box(0.76, 0.32, 0.72), c: hullHex, p: [0, 0.17, -1.65] },
    { g: box(1.06, 0.08, 2.75), c: 0x6b4423, p: [0, 0.32, 0] }, // dark rim gunwale
    // Wooden bench seats
    { g: box(0.95, 0.08, 0.34), c: 0xc9965c, p: [0, 0.28, -0.35] },
    { g: box(0.95, 0.08, 0.34), c: 0xc9965c, p: [0, 0.28, 0.65] },
    // Cheerful rower seated in the boat
    { g: box(0.42, 0.52, 0.3), c: shirtHex, p: [0, 0.62, -0.35] },
    { g: sph(0.18, 8, 6), c: 0xf1c29b, p: [0, 1.04, -0.35] },
    // Traditional Indonesian woven bamboo caping hat!
    { g: cyl(0.06, 0.36, 0.22, 10), c: 0xe6c473, p: [0, 1.24, -0.35] },
    // Colorful woven basket / fruit cargo at the bow
    { g: cyl(0.24, 0.18, 0.28, 8), c: 0xd9a05b, p: [0, 0.44, 0.95] },
    { g: sph(0.12, 6, 5), c: 0xff9f43, p: [0.06, 0.6, 0.96] },
    { g: sph(0.11, 6, 5), c: 0x67b838, p: [-0.08, 0.59, 0.92] },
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
  oar.position.set(0.56, 0.62, -0.22);
  group.add(oar);

  // Subtle white bow-wake ring hugging the water surface
  const wakeGeo = new THREE.RingGeometry(0.65, 1.05, 12);
  wakeGeo.rotateX(-Math.PI / 2);
  wakeGeo.scale(0.8, 1, 1.9);
  const wakeMat = new THREE.MeshBasicMaterial({ color: 0xe8fbff, transparent: true, opacity: 0.36, depthWrite: false });
  const wake = new THREE.Mesh(wakeGeo, wakeMat);
  wake.position.y = 0.03;
  group.add(wake);

  return { group, oar };
}

export function mountRiverLife(ctx: LevelContext): RiverLifeHandle {
  const { root } = ctx;
  const boats: BoatSlot[] = [];
  const floats: FloatSlot[] = [];
  const disposables: { dispose(): void }[] = [];

  // ---- 1. 4 Drifting Wooden Boats along Sungai Botanica (gliding smoothly under our new tall flyovers & bridges!) ----
  const boatDefs: [number, number, number, 1 | -1, number, number, number, number][] = [
    // [zMin, zMax, startZ, dir, speed, latOff, shirtHex, hullHex]
    [-92, -8, -42, 1, 1.65, -1.2, 0xe85d3f, 0x9c6638],
    [-12, 46, 18, 1, 1.45, 1.1, 0x2ec4b6, 0xa87140],
    [24, 98, 66, -1, 1.55, -1.1, 0xf2b632, 0x8c5930],
    [62, 134, 108, -1, 1.4, 1.2, 0x4dabf7, 0xa66d3c],
  ];

  for (let i = 0; i < boatDefs.length; i++) {
    const [zMin, zMax, startZ, dir, speed, latOff, shirt, hull] = boatDefs[i];
    const { group, oar } = makeBoatModel(shirt, hull);
    group.name = `river-boat-${i}`;
    root.add(group);
    group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        disposables.push(o.geometry);
        if (o.material instanceof THREE.Material) disposables.push(o.material);
      }
    });
    boats.push({ group, oar, zMin, zMax, z: startZ, dir, speed, latOff, phase: i * 1.7 });
  }

  // ---- 2. 6 Peaceful Citizens Fishing (Warga Memancing) along banks & wooden docks! ----
  const anglerSpots: { x: number; z: number; faceX: number; shirt: number; hat: number; onDockY?: number }[] = [
    // Seated on Dermaga Alun-Alun & Dermaga Metropolitan!
    { x: 31.8, z: 12.6, faceX: 1, shirt: 0x3b82f6, hat: 0xe6c473, onDockY: 0.14 },
    { x: 4.5, z: 76.6, faceX: -1, shirt: 0xe67e22, hat: 0xf4d35e, onDockY: 0.32 },
    // Seated peacefully along grassy riverbanks (clear of bridges & roads)
    { x: riverCenterX(-18) - riverHalfWidth(-18) - 1.1, z: -18, faceX: 1, shirt: 0x27ae60, hat: 0xe6c473 },
    { x: riverCenterX(24) + riverHalfWidth(24) + 1.1, z: 24, faceX: -1, shirt: 0x9b59b6, hat: 0xf5e6c8 },
    { x: riverCenterX(62) - riverHalfWidth(62) - 1.1, z: 62, faceX: 1, shirt: 0xe84393, hat: 0xe6c473 },
    { x: riverCenterX(112) + riverHalfWidth(112) + 1.1, z: 112, faceX: -1, shirt: 0x16a085, hat: 0xffe082 },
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

    // Wooden folding stool + woven fish bucket beside them
    anglerParts.push({ g: box(0.42, 0.38, 0.42), c: 0x8f5b34, p: [sp.x, y0 + 0.19, sp.z] });
    anglerParts.push({ g: cyl(0.18, 0.15, 0.28, 8), c: 0x4dabf7, p: [sp.x - dir * 0.22, y0 + 0.14, sp.z + 0.56] });
    // Seated citizen (legs, torso, arms, head, caping hat)
    anglerParts.push({ g: box(0.32, 0.44, 0.34), c: 0x34495e, p: [sp.x + dir * 0.14, y0 + 0.36, sp.z] });
    anglerParts.push({ g: box(0.34, 0.52, 0.38), c: sp.shirt, p: [sp.x, y0 + 0.68, sp.z] });
    anglerParts.push({ g: sph(0.17, 8, 6), c: 0xf1c29b, p: [sp.x + dir * 0.04, y0 + 1.1, sp.z] });
    anglerParts.push({ g: cyl(0.05, 0.34, 0.2, 10), c: sp.hat, p: [sp.x + dir * 0.04, y0 + 1.29, sp.z] });

    // Long slender bamboo fishing rod extending gracefully over the water!
    const rodLen = 3.2;
    const tipX = sp.x + dir * 2.85;
    const tipY = y0 + 1.72;
    anglerParts.push({
      g: cyl(0.016, 0.032, rodLen, 6),
      c: 0xc29b48,
      p: [sp.x + dir * 1.48, y0 + 1.22, sp.z],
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
  anglerMesh.name = 'river-anglers';
  anglerMesh.castShadow = false;
  anglerMesh.receiveShadow = true;
  root.add(anglerMesh);
  disposables.push(anglerGeo, anglerMat);

  let t = 0;

  return {
    update(dt: number) {
      t += dt;
      // Gently glide all 4 wooden sampans along the winding river centerline!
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
        b.group.position.set(cx + b.latOff, wy + bob, b.z);
        // Align boat cleanly along the winding river tangent in its direction of travel!
        const yaw = Math.atan2(slope * b.dir, b.dir);
        b.group.rotation.set(Math.sin(t * 1.9 + b.phase) * 0.025, yaw, Math.cos(t * 2.1 + b.phase) * 0.03);
        // Smooth gentle rowing motion!
        const stroke = Math.sin(t * 3.1 + b.phase);
        b.oar.rotation.set(stroke * 0.42, 0, -0.32 + Math.cos(t * 3.1 + b.phase) * 0.16);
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
