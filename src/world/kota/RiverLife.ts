import { Quality } from '../../core/Quality';
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { LevelContext } from '../Level';
import { box, cyl, merge, sph, type Part } from './ColorMesh';
import { Clip, type Crowd, VARIANT_COUNT, randomLook } from './Crowd';
import { riverCenterX, riverSlopeDXDZ, riverWaterY } from './CityRiver';
import { FISHING_SPOTS } from './FishingSpots';

/**
 * ALIVE SUNGAI BOTANICA:
 *   1. 4 animated traditional wooden boats (Perahu Sampan) drifting gracefully along Sungai Botanica
 *      (passing smoothly right underneath the elevated flyovers & taller arched bridges!) with sleek
 *      animated standing `Crowd` sampan boatmen wearing woven bamboo caping hats, animated paddles,
 *      wake rings, and solid kinematic Rapier hull colliders (so Glen can land/ride on them and never clips through!).
 *   2. 6 lively animated standing `Crowd` citizens fishing along the riverbanks & Dermaga docks (natural
 *      baked fishing pose, animated bamboo rods anchored to their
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

  // Compact all four batches in lockstep with visible residents. A culled
  // angler never leaves a hat, bucket or rod floating in the scene.
  const anglers = FISHING_SPOTS.map((spot, i) => ({
    ...spot, variant: (i + 2) % VARIANT_COUNT, look: randomLook(rnd), phase: i * 1.37,
  }));
  function batch(name: string, geo: THREE.BufferGeometry, mat: THREE.Material) {
    const mesh = new THREE.InstancedMesh(geo, mat, anglers.length);
    mesh.name = name;
    mesh.count = 0;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    root.add(mesh);
    disposables.push(mesh, geo, mat);
    return mesh;
  }
  const gear = batch('river-anglers-props', merge([
    // Enamel pail with rim and water, lidded tackle box, woven caping.
    { g: cyl(0.19, 0.145, 0.32, 10), c: 0x4594ba, p: [-0.29, 0.15, 0.56] },
    { g: cyl(0.204, 0.204, 0.036, 10), c: 0xfcebc2, p: [-0.29, 0.31, 0.56] },
    { g: cyl(0.171, 0.171, 0.012, 10), c: 0x267b9e, p: [-0.29, 0.33, 0.56] },
    { g: box(0.38, 0.2, 0.25), c: 0xcb5141, p: [-0.36, 0.09, -0.51] },
    { g: box(0.4, 0.052, 0.27), c: 0xffb667, p: [-0.36, 0.21, -0.51] },
    { g: box(0.06, 0.083, 0.028), c: 0xffe7b6, p: [-0.36, 0.17, -0.38] },
    { g: cyl(0.035, 0.35, 0.19, 16), c: 0xf0c373, p: [0, 1.63, 0] },
    { g: cyl(0.34, 0.353, 0.027, 16), c: 0x9e5c36, p: [0, 1.54, 0] },
  ]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
  gear.receiveShadow = true;
  const floats = batch('river-floats', merge([
    { g: sph(0.085, 8, 5), c: 0xff3b30, p: [0, 0.04, 0] },
    { g: sph(0.075, 8, 5), c: 0xffffff, p: [0, -0.02, 0] },
  ]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }));
  const rods = batch('river-rods', merge([
    { g: cyl(0.012, 0.026, 1, 6), c: 0xd7a253, p: [0, 0.5, 0] },
    { g: cyl(0.032, 0.032, 0.09, 6), c: 0x744127, p: [0, -0.011, 0] },
  ]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }));
  const lines = batch('river-lines', cyl(0.006, 0.006, 1, 4), new THREE.MeshBasicMaterial({ color: 0xf4f9ff }));
  const batches = [gear, rods, lines, floats];
  const pose = new THREE.Object3D(), hand = new THREE.Vector3();
  const scale = 1.08;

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

      let count = 0;
      for (let i = 0; i < anglers.length; i++) {
        const a = anglers[i];
        const dx = pp.x - a.x, dz = pp.z - a.z;
        if (dx * dx + dz * dz >= range2) continue;
        const yaw = a.dir * Math.PI / 2;
        const row = crowd.row(a.variant, Clip.fish, 0);
        if (!crowd.add(a.variant, a.look, a.x, a.y, a.z, yaw, scale, row, 0, 0)) continue;
        pose.position.set(a.x, a.y, a.z);
        pose.rotation.set(0, a.dir < 0 ? Math.PI : 0, 0);
        pose.scale.setScalar(1);
        pose.updateMatrix();
        gear.setMatrixAt(count, pose.matrix);

        crowd.fishingGrip(a.variant, hand);
        const cycle = (t * 0.35 + a.phase) % 1;
        const nibble = cycle < 0.18 ? Math.sin(cycle / 0.18 * Math.PI * 3) * 0.065 : 0;
        const angle = 1.23 + Math.sin(t * 1.45 + a.phase) * 0.045 + nibble;
        const length = a.dock ? 2.65 : 4.65;
        pose.position.set(a.x + a.dir * hand.z * scale, a.y + hand.y * scale, a.z - a.dir * hand.x * scale);
        pose.rotation.z = -angle;
        pose.scale.y = length;
        pose.updateMatrix();
        rods.setMatrixAt(count, pose.matrix);

        // The tip is local (0,1,0). Use the rod transform for both line and float.
        hand.set(0, 1, 0).applyMatrix4(pose.matrix);
        const water = riverWaterY(hand.z) + 0.02 + Math.sin(t * 3.2 + a.phase) * 0.03 - Math.abs(nibble) * 0.9;
        pose.position.set(hand.x, water, hand.z);
        pose.rotation.set(0, 0, 0);
        pose.scale.y = 1;
        pose.updateMatrix();
        floats.setMatrixAt(count, pose.matrix);
        pose.position.y = (hand.y + water) * 0.5;
        pose.scale.y = hand.y - water;
        pose.updateMatrix();
        lines.setMatrixAt(count++, pose.matrix);
      }
      for (let i = 0; i < batches.length; i++) {
        batches[i].count = count;
        if (count) batches[i].instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      for (const b of boats) {
        root.remove(b.group);
        physics.removeBody(b.body);
      }
      for (const batch of batches) root.remove(batch);
      for (const d of disposables) d.dispose();
    },
  };
}
