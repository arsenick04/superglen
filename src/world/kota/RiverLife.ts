import { Quality } from '../../core/Quality';
import RAPIER from '@dimforge/rapier3d-compat';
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
 *      animated standing `Crowd` sampan boatmen wearing woven bamboo caping hats, animated paddles,
 *      wake rings, and solid kinematic Rapier hull colliders (so Glen can land/ride on them and never clips through!).
 *   2. 6 lively animated standing `Crowd` citizens fishing along the riverbanks & Dermaga docks (natural
 *      breathing idle pose, friendly wave when Glen walks close, animated bamboo fishing rods held beside their
 *      right hand with gentle fish-nibble tugs, dynamic lines, and bobbing red-and-white floats!).
 *
 * Lightweight & zero per-frame allocations: people share the city's sleek `Crowd` renderer (0 extra draw calls!).
 */

interface BoatSlot {
  group: THREE.Group;
  oar: THREE.Mesh;
  body: RAPIER.RigidBody;
  zMin: number;
  zMax: number;
  z: number;
  prevX: number;
  prevZ: number;
  dir: 1 | -1;
  speed: number;
  latOff: number;
  phase: number;
  variant: number;
  look: number;
  ct: number;
}

interface AnglerCrowdSlot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  dir: number;
  variant: number;
  look: number;
  ct: number;
  phase: number;
  rodGroup: THREE.Group;
  lineMesh: THREE.Mesh;
  tipLocalX: number;
  tipLocalY: number;
  waterY: number;
  floatMesh: THREE.Mesh;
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
  // Revolve a continuous shell, then raise both ends above the waterline.
  const shell = (...profile: [number, number][]): THREE.BufferGeometry => {
    const geo = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 20);
    const pos = geo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      pos.setXYZ(i, pos.getX(i) * 0.62, pos.getY(i) + 0.19 * z ** 4, z * 2.06);
    }
    geo.computeVertexNormals();
    return geo;
  };
  const parts: Part[] = [
    { g: shell([0, -0.09], [0.72, -0.06], [0.92, 0.1], [1, 0.31]), c: hullHex },
    { g: shell([1, 0.31], [1.02, 0.35], [0.99, 0.38], [0.9, 0.36]), c: 0xffda91 },
    { g: shell([0.9, 0.36], [0.78, 0.13], [0, 0.1]), c: 0x885032 },
    // Flat wooden floorboards & front bench seat
    { g: box(0.76, 0.06, 2.15), c: 0xb88450, p: [0, 0.14, -0.05] },
    { g: box(0.98, 0.08, 0.36), c: 0xc9965c, p: [0, 0.28, 0.65] },
    // Traditional Indonesian woven bamboo caping hat perched cleanly on the standing sampan boatman's head!
    { g: cyl(0.05, 0.34, 0.16, 12), c: 0xe6c473, p: [0, 1.72, -0.34] },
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

  // Long traditional Indonesian sampan rowing/punting oar pivoting gracefully at the boatman's right hand!
  const oarGeo = merge([
    { g: cyl(0.026, 0.026, 2.05, 6), c: 0x8f5b34, p: [0, -0.62, 0] },
    { g: box(0.18, 0.44, 0.04), c: 0xc9965c, p: [0, -1.55, 0] },
  ]);
  const oar = new THREE.Mesh(oarGeo, hullMat);
  oar.position.set(0.42, 1.18, -0.24);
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
  const { root, physics } = ctx;
  const boats: BoatSlot[] = [];
  const anglers: AnglerCrowdSlot[] = [];
  const disposables: { dispose(): void }[] = [];
  const rnd = makeSeededRand(70421);

  // ---- 1. 4 Drifting Wooden Boats along Sungai Botanica (solid kinematic hull colliders so Glen can stand/ride on them & never clips through!) ----
  const boatDefs: [number, number, number, 1 | -1, number, number, number][] = [
    // [zMin, zMax, startZ, dir, speed, latOff, hullHex]
    [-92, -8, -42, 1, 1.65, -1.2, 0x9c6638],
    [-12, 46, 18, 1, 1.45, 1.1, 0xa87140],
    [24, 98, 66, -1, 1.55, -1.1, 0x8c5930],
    [62, 134, 108, -1, 1.4, 1.2, 0xa66d3c],
  ];

  const boatPos = { x: 0, y: 0, z: 0 };
  const boatRot = { x: 0, y: 0, z: 0, w: 1 };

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
    const initX = riverCenterX(startZ) + latOff;
    const initY = riverWaterY(startZ) + 0.14;
    const body = physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(initX, initY, startZ),
    );
    physics.track(body);
    // Solid boat hull collider: matches full sampan hull width (1.16 m), deck height (0.34 m), and length (3.9 m)!
    physics.world.createCollider(RAPIER.ColliderDesc.cuboid(0.58, 0.22, 1.95), body);

    boats.push({
      group,
      oar,
      body,
      zMin,
      zMax,
      z: startZ,
      prevX: initX,
      prevZ: startZ,
      dir,
      speed,
      latOff,
      phase: i * 1.7,
      variant: i % VARIANT_COUNT,
      look: randomLook(rnd),
      ct: rnd(),
    });
  }

  // ---- 2. 6 Lively Standing Citizens Fishing (Warga Memancing) along banks & wooden docks! ----
  const anglerSpots: { x: number; z: number; faceX: number; hat: number; onDockY?: number }[] = [
    // Standing naturally on Dermaga Alun-Alun & Dermaga Metropolitan!
    { x: 30.8, z: 12.6, faceX: 1, hat: 0xe6c473, onDockY: 0.14 },
    { x: 3.3, z: 76.6, faceX: -1, hat: 0xf4d35e, onDockY: 0.32 },
    // Standing peacefully along grassy riverbanks (clear of bridges & roads)
    { x: riverCenterX(-18) - riverHalfWidth(-18) - 1.3, z: -18, faceX: 1, hat: 0xe6c473 },
    { x: riverCenterX(24) + riverHalfWidth(24) + 1.3, z: 24, faceX: -1, hat: 0xf5e6c8 },
    { x: riverCenterX(62) - riverHalfWidth(62) - 1.3, z: 62, faceX: 1, hat: 0xe6c473 },
    { x: riverCenterX(112) + riverHalfWidth(112) + 1.3, z: 112, faceX: -1, hat: 0xffe082 },
  ];

  const anglerParts: Part[] = [];
  const floatGeo = merge([
    { g: sph(0.085, 8, 6), c: 0xff3b30, p: [0, 0.04, 0] },
    { g: sph(0.075, 8, 6), c: 0xffffff, p: [0, -0.02, 0] },
  ]);
  const floatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 });
  const rodMat = new THREE.MeshStandardMaterial({ color: 0xc29b48, roughness: 0.72 });
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xf4f9ff });
  const rodGeo = cyl(0.014, 0.03, 3.25, 6);
  // Orient rod from handle at origin (0,0,0) outward along +X/+Y (~24 deg upward arc)
  rodGeo.translate(0, 1.625, 0);
  rodGeo.rotateZ(-1.16);
  const lineGeo = cyl(0.006, 0.006, 1, 4);
  disposables.push(floatGeo, floatMat, rodMat, lineMat, rodGeo, lineGeo);

  const tipLocalX = Math.sin(1.16) * 3.25;
  const tipLocalY = Math.cos(1.16) * 3.25;

  for (let i = 0; i < anglerSpots.length; i++) {
    const sp = anglerSpots[i];
    const y0 = sp.onDockY ?? groundY(sp.x, sp.z);
    const dir = sp.faceX; // +1 faces east (+x), -1 faces west (-x)
    const wy = riverWaterY(sp.z);
    const yaw = dir > 0 ? Math.PI / 2 : -Math.PI / 2;

    // Cute fish bucket + red tackle box resting neatly beside their feet (no awkward brown stool cube!)
    anglerParts.push({ g: cyl(0.20, 0.16, 0.34, 8), c: 0x4dabf7, p: [sp.x - dir * 0.25, y0 + 0.17, sp.z + 0.56] });
    anglerParts.push({ g: box(0.38, 0.22, 0.24), c: 0xd9534f, p: [sp.x - dir * 0.36, y0 + 0.11, sp.z - 0.52] });
    // Traditional woven bamboo caping hat perched snugly on the standing fisherman's head!
    anglerParts.push({ g: cyl(0.05, 0.34, 0.16, 12), c: sp.hat, p: [sp.x, y0 + 1.62, sp.z] });

    // Animated bamboo fishing rod pivoting smoothly from the angler's right hand (cleanly beside hip, never through torso!)
    const handX = sp.x + dir * 0.22;
    const handY = y0 + 0.96;
    const handZ = sp.z + dir * 0.28;
    const rodGroup = new THREE.Group();
    rodGroup.position.set(handX, handY, handZ);
    if (dir < 0) rodGroup.rotation.y = Math.PI;
    const rodMesh = new THREE.Mesh(rodGeo, rodMat);
    rodGroup.add(rodMesh);
    root.add(rodGroup);

    // Dynamic vertical fishing line connecting animated rod tip straight down to the bobbing float!
    const lineMesh = new THREE.Mesh(lineGeo, lineMat);
    root.add(lineMesh);

    // Animated bobbing red-and-white fishing float (pelampung) right on the water!
    const floatMesh = new THREE.Mesh(floatGeo, floatMat);
    const floatX = handX + dir * tipLocalX;
    floatMesh.position.set(floatX, wy + 0.02, handZ);
    root.add(floatMesh);

    anglers.push({
      x: sp.x,
      y: y0,
      z: sp.z,
      yaw,
      dir,
      variant: (i + 2) % VARIANT_COUNT,
      look: randomLook(rnd),
      ct: rnd(),
      phase: i * 1.37,
      rodGroup,
      lineMesh,
      tipLocalX,
      tipLocalY,
      waterY: wy,
      floatMesh,
    });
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
      const pp = ctx.player.visualPosition;
      const pl = ctx.player;
      const pPos = pl.position;
      const range2 = (94 * Quality.chunkScale) ** 2;

      // 1) Gently glide all 4 wooden sampans along the winding river centerline, sync solid Rapier hull colliders & animate boatmen!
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
        const bob = Math.sin(t * 1.8 + b.phase) * 0.022;
        const bx = cx + b.latOff;
        b.group.position.set(bx, wy + bob, b.z);
        const yaw = Math.atan2(slope * b.dir, b.dir);
        b.group.rotation.set(Math.sin(t * 1.9 + b.phase) * 0.025, yaw, Math.cos(t * 2.1 + b.phase) * 0.03);

        // Update solid kinematic Rapier collider so Glen can land/ride on the boat and never walks or swims through it!
        boatPos.x = bx;
        boatPos.y = wy + bob + 0.14;
        boatPos.z = b.z;
        boatRot.y = Math.sin(yaw * 0.5);
        boatRot.w = Math.cos(yaw * 0.5);
        b.body.setNextKinematicTranslation(boatPos);
        b.body.setNextKinematicRotation(boatRot);

        // If Glen is standing on top of the drifting sampan deck, carry him smoothly along with the boat!
        const dmx = bx - b.prevX;
        const dmz = b.z - b.prevZ;
        if (pl.grounded && Math.abs(pPos.x - bx) < 0.85 && Math.abs(pPos.z - b.z) < 2.1 && Math.abs(pPos.y - 0.55 - (wy + bob + 0.36)) < 0.25) {
          pl.carry(dmx, dmz);
        }
        b.prevX = bx;
        b.prevZ = b.z;

        // Always simulate the hull. Hide its rider and oar together at distance.
        b.group.visible = (pp.x - bx) ** 2 + (pp.z - b.z) ** 2 < range2;
        if (!b.group.visible) continue;
        const stroke = Math.sin(t * 1.9 + b.phase);
        b.oar.rotation.set(stroke * 0.38, 0, -0.26 + Math.cos(t * 1.9 + b.phase) * 0.14);

        b.ct += dt * crowd.natural(b.variant, Clip.idle);
        if (b.ct >= 1) b.ct -= Math.floor(b.ct);
        const rx = bx - Math.sin(yaw) * 0.34;
        const rz = b.z - Math.cos(yaw) * 0.34;
        crowd.add(b.variant, b.look, rx, wy + bob + 0.17, rz, yaw, 1.06, crowd.row(b.variant, Clip.idle, b.ct), 0, 0);
      }

      // 2) Animate all 6 standing fishermen (natural breathing/shifting idle + friendly wave when Glen walks close + swaying rod & fish nibbles!).
      for (let i = 0; i < anglers.length; i++) {
        const a = anglers[i];
        const dx = pp.x - a.x;
        const dz = pp.z - a.z;
        a.rodGroup.visible = a.lineMesh.visible = a.floatMesh.visible = dx * dx + dz * dz < range2;
        if (!a.rodGroup.visible) continue;
        const nearGlen = dx * dx + dz * dz < 64; // within 8 m -> friendly wave!
        const clip = nearGlen ? Clip.wave : Clip.idle;
        a.ct += dt * crowd.natural(a.variant, clip);
        if (a.ct >= 1) a.ct -= Math.floor(a.ct);
        const swayYaw = a.yaw + Math.sin(t * 0.75 + a.phase) * 0.1;
        crowd.add(a.variant, a.look, a.x, a.y, a.z, swayYaw, 1.08, crowd.row(a.variant, clip, a.ct), 0, 0);

        // Gentle fishing rod breathing sway + periodic cute fish-nibble dip!
        const nibbleCycle = (t * 0.35 + a.phase) % 1;
        const nibble = nibbleCycle < 0.18 ? Math.sin((nibbleCycle / 0.18) * Math.PI * 3) * 0.065 : 0;
        const pitch = Math.sin(t * 1.45 + a.phase) * 0.045 + nibble;
        a.rodGroup.rotation.z = pitch;
        a.rodGroup.rotation.y = (a.dir < 0 ? Math.PI : 0) + Math.sin(t * 0.7 + a.phase) * 0.05;

        // Keep fishing line & bobbing float perfectly locked beneath the animated rod tip!
        const cP = Math.cos(pitch);
        const sP = Math.sin(pitch);
        const rxTip = a.tipLocalX * cP - a.tipLocalY * sP;
        const ryTip = a.tipLocalX * sP + a.tipLocalY * cP;
        const tipX = a.rodGroup.position.x + a.dir * rxTip;
        const tipY = a.rodGroup.position.y + ryTip;
        const tipZ = a.rodGroup.position.z;
        const floatY = a.waterY + 0.02 + Math.sin(t * 3.2 + a.phase) * 0.03 - Math.abs(nibble) * 0.9;
        a.floatMesh.position.set(tipX, floatY, tipZ);
        const lineH = Math.max(0.2, tipY - floatY);
        a.lineMesh.position.set(tipX, floatY + lineH * 0.5, tipZ);
        a.lineMesh.scale.set(1, lineH, 1);
      }
    },
    dispose() {
      for (const b of boats) {
        root.remove(b.group);
        physics.removeBody(b.body);
      }
      for (const a of anglers) {
        root.remove(a.rodGroup);
        root.remove(a.lineMesh);
        root.remove(a.floatMesh);
      }
      root.remove(anglerMesh);
      for (const d of disposables) d.dispose();
    },
  };
}
