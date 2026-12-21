import * as THREE from 'three';
import type { Player } from '../../player/Player';
import { SkateConfig } from '../../config/skate';
import type { AaraActor } from './Aara';
import { FOLLOW } from './Bab5Data';
import { BikeVisual, bikeTemplateNow, loadBikeTemplate, type BikeMotionSource } from './BikeModel';
import { SkateVisual, type SkateMotionSource } from './SkateboardModel';
import { bicycleGeo } from './Scooter';
import { RIVER_DOCKS, inRiverChannel, onRiverBridge, riverSample } from './CityRiver';
import { SEA_LEVEL, charGroundY, islandCoastDist, mountainRimWeight, terrainHeight } from './CityTerrain';

const FEET = 0.55;
/** Aara's cheerful coral-orange bicycle paint matching her vest & shoes. */
const AARA_BIKE_COLOR = 0xff7a5c;

export type AaraBehavior = 'walk' | 'bike' | 'skateboard' | 'swim';

/** One spot of Glen's trail (feet position). */
interface Crumb {
  x: number;
  y: number;
  z: number;
  water: boolean;
}

function onRiverDock(x: number, z: number): boolean {
  for (let i = 0; i < RIVER_DOCKS.length; i++) {
    const d = RIVER_DOCKS[i];
    if (Math.abs(x - d.x) <= d.length * 0.55 && Math.abs(z - d.z) <= d.width * 0.55) return true;
  }
  return false;
}

/** Water surface Y if (x, z) is in swimmable river/coastal water (and not on a bridge or wooden dock), else null. */
function waterSurfaceAt(x: number, z: number): number | null {
  if (onRiverBridge(x, z, 0.35) || onRiverDock(x, z)) return null;
  if (inRiverChannel(x, z, -0.25)) return riverSample(x, z).waterY;
  if (mountainRimWeight(x, z) < 0.34 && islandCoastDist(x, z) > -4 && terrainHeight(x, z) <= SEA_LEVEL - 0.14) {
    return SEA_LEVEL;
  }
  return null;
}

/**
 * Aara follows Glen (Chapter 5 & forest interludes) and matches his locomotion:
 * walking/running, riding her own coral bicycle, riding her own skateboard, and swimming half-submerged in water.
 * Pure visual companion: no collider, never pushes Glen, zero per-frame allocations.
 */
export class AaraFollower {
  private readonly trail: Crumb[] = [];
  private last: Crumb = { x: 0, y: 0, z: 0, water: false };
  private haveLast = false;
  /** Test counters & live state. */
  teleports = 0;
  distance = 0;
  behavior: AaraBehavior = 'walk';

  // Reusable locomotion state (zero per-frame allocations).
  private readonly vel = { x: 0, z: 0 };
  private moving = false;
  private swimWeight = 0;
  private swimPhase = 0;
  private slopePitch = 0;
  private bikeVisual: BikeVisual | null = null;
  private bikeFallback: THREE.Mesh | null = null;
  private bikeRequested = false;
  private skateVisual: SkateVisual | null = null;
  private disposed = false;

  private readonly bikeSrc: BikeMotionSource;
  private readonly skateSrc: SkateMotionSource;

  constructor(
    private readonly aara: AaraActor,
    private readonly player: Player,
  ) {
    const g = aara.group;
    const vel = this.vel;
    this.bikeSrc = {
      velocity: vel,
      verticalVelocity: 0,
      object: g,
    };
    this.skateSrc = {
      velocity: vel,
      verticalVelocity: 0,
      grounded: true,
      object: g,
      wantsMove: () => this.moving,
      topSpeed: () => SkateConfig.ride.runSpeed,
    };
    aara.onDispose(() => this.dispose());
  }

  /** Lazily prepare Aara's bicycle visual (uses bike.glb when ready, procedural bicycle fallback until then). */
  private ensureBike(): void {
    if (this.bikeVisual || this.disposed) return;
    const now = bikeTemplateNow();
    if (now.tpl) {
      this.attachBikeVisual(now.tpl);
      return;
    }
    if (!this.bikeFallback) {
      const mesh = new THREE.Mesh(bicycleGeo(), this.aara.litMaterial);
      mesh.castShadow = false;
      mesh.visible = false;
      this.aara.group.add(mesh);
      this.bikeFallback = mesh;
    }
    if (!this.bikeRequested) {
      this.bikeRequested = true;
      void loadBikeTemplate().then((tpl) => {
        if (!tpl || this.disposed || this.bikeVisual) return;
        const v = this.attachBikeVisual(tpl);
        if (this.behavior === 'bike') {
          v.root.visible = true;
          v.footDown = 0;
          this.aara.setRide(v, true);
        }
      });
    }
  }

  private attachBikeVisual(tpl: THREE.Object3D): BikeVisual {
    const v = new BikeVisual(tpl, this.aara.litMaterial, AARA_BIKE_COLOR, this.bikeSrc);
    v.root.position.set(0, 0, 0);
    v.root.rotation.set(0, 0, 0);
    v.root.visible = false;
    this.aara.group.add(v.root);
    this.bikeVisual = v;
    if (this.bikeFallback) {
      this.bikeFallback.removeFromParent();
      this.bikeFallback.geometry.dispose();
      this.bikeFallback = null;
    }
    return v;
  }

  /** Lazily build Aara's skateboard visual once on first skateboard follow. */
  private ensureSkate(): SkateVisual {
    if (!this.skateVisual) {
      const v = new SkateVisual(this.aara.litMaterial, this.skateSrc);
      v.root.position.set(0, 0, 0);
      v.root.rotation.set(0, 0, 0);
      v.root.visible = false;
      this.aara.group.add(v.root);
      this.skateVisual = v;
    }
    return this.skateVisual;
  }

  /** Switch Aara's attached ride / swim state cleanly whenever Glen changes mode or enters water. */
  private setBehavior(next: AaraBehavior): void {
    if (next === this.behavior) return;
    // Stow previous ride cleanly.
    if (this.bikeVisual) this.bikeVisual.root.visible = false;
    if (this.bikeFallback) this.bikeFallback.visible = false;
    if (this.skateVisual) this.skateVisual.root.visible = false;

    this.behavior = next;
    if (next === 'bike') {
      this.ensureBike();
      if (this.bikeVisual) {
        this.bikeVisual.rest();
        this.bikeVisual.footDown = 0;
        this.bikeVisual.root.visible = true;
        this.aara.setRide(this.bikeVisual, true);
      } else {
        if (this.bikeFallback) this.bikeFallback.visible = true;
        this.aara.setRide(null, true);
      }
    } else if (next === 'skateboard') {
      const sv = this.ensureSkate();
      sv.rest();
      sv.root.visible = true;
      this.aara.setRide(sv, true);
    } else {
      this.aara.setRide(null, false);
    }
  }

  /** Stand next to the child (a few steps behind him) and forget the old trail. */
  reset(): void {
    const p = this.player.position;
    const f = this.player.facing;
    this.trail.length = 0;
    this.haveLast = false;
    this.vel.x = 0;
    this.vel.z = 0;
    this.moving = false;
    this.slopePitch = 0;
    this.aara.setSlopePitch(0);
    const tx = p.x - Math.sin(f) * 2;
    const tz = p.z - Math.cos(f) * 2;
    const wy = waterSurfaceAt(tx, tz);
    if (wy !== null && this.player.isSwimming) {
      this.swimWeight = 1;
      this.setBehavior('swim');
      this.aara.setSwim(1, this.swimPhase, 0);
      this.aara.group.position.set(tx, wy - 0.59, tz);
    } else {
      this.swimWeight = 0;
      this.aara.setSwim(0, 0, 0);
      const want: AaraBehavior = this.player.rideKind === 'bike' ? 'bike' : this.player.rideKind === 'skateboard' ? 'skateboard' : 'walk';
      this.setBehavior(want);
      const floorY = this.player.grounded ? Math.max(p.y - FEET, charGroundY(tx, tz)) : Math.max(this.aara.group.position.y, charGroundY(tx, tz));
      this.aara.group.position.set(tx, floorY, tz);
    }
    this.aara.group.rotation.y = f;
  }

  /** Fixed step: record the trail, mirror Glen's locomotion, and move Aara smoothly along it. */
  fixedUpdate(dt: number): void {
    if (this.disposed) return;
    const p = this.player.position;
    const g = this.aara.group;
    const fy = p.y - FEET;
    const playerSwimming = this.player.isSwimming;

    if (this.player.grounded || playerSwimming) {
      if (!this.haveLast || Math.hypot(p.x - this.last.x, p.z - this.last.z) > 0.28 || Math.abs(fy - this.last.y) > 0.25) {
        this.last = { x: p.x, y: fy, z: p.z, water: playerSwimming };
        this.haveLast = true;
        this.trail.push(this.last);
        if (this.trail.length > 180) this.trail.shift();
      }
    }

    const prevX = g.position.x;
    const prevY = g.position.y;
    const prevZ = g.position.z;
    const dp = Math.hypot(p.x - g.position.x, p.z - g.position.z);
    this.distance = dp;

    // Choose Aara's live locomotion behavior: swim when physically in water, else match Glen's bike / skateboard / walk!
    const hereWater = waterSurfaceAt(g.position.x, g.position.z);
    const inWater = hereWater !== null;
    const targetBehavior: AaraBehavior = inWater
      ? 'swim'
      : this.player.rideKind === 'bike'
        ? 'bike'
        : this.player.rideKind === 'skateboard'
          ? 'skateboard'
          : 'walk';
    this.setBehavior(targetBehavior);

    // Follow speed scales up when biking or skateboarding so Aara rides right alongside/behind Glen!
    const baseSpeed =
      targetBehavior === 'bike' ? 6.6 : targetBehavior === 'skateboard' ? 5.6 : targetBehavior === 'swim' ? 3.8 : FOLLOW.speed;
    const topSpeed =
      targetBehavior === 'bike' ? 10.8 : targetBehavior === 'skateboard' ? 8.6 : targetBehavior === 'swim' ? 5.2 : FOLLOW.maxSpeed;
    const followGap = targetBehavior === 'bike' || targetBehavior === 'skateboard' ? 2.8 : FOLLOW.gap;

    if (dp > FOLLOW.teleportDist) {
      // Left far behind: appear at Glen's last recorded ground/water spot (never mid-air).
      const c = this.trail.length > 0 ? this.trail[this.trail.length - 1] : null;
      if (!c) return;
      const cWater = waterSurfaceAt(c.x, c.z);
      const ny = cWater !== null ? cWater - 0.59 : Math.max(c.y, charGroundY(c.x, c.z));
      g.position.set(c.x, ny, c.z);
      this.trail.length = 0;
      this.vel.x = 0;
      this.vel.z = 0;
      this.moving = false;
      this.teleports++;
      return;
    }

    this.moving = false;
    // Follow the trail while Glen is further than the gap.
    while (this.trail.length > 0 && dp > followGap) {
      const c = this.trail[0];
      const dx = c.x - g.position.x;
      const dz = c.z - g.position.z;
      const d = Math.hypot(dx, dz);
      const speed = Math.min(topSpeed, baseSpeed + this.trail.length * 0.45);
      const step = speed * dt;
      if (d <= step) {
        const cWater = waterSurfaceAt(c.x, c.z);
        const ny = cWater !== null ? cWater - 0.59 : Math.max(c.y, charGroundY(c.x, c.z));
        g.position.set(c.x, ny, c.z);
        this.trail.shift();
        this.moving = true;
        if (Math.hypot(p.x - g.position.x, p.z - g.position.z) <= followGap) break;
        continue;
      }
      g.position.x += (dx / d) * step;
      g.position.z += (dz / d) * step;
      const nw = waterSurfaceAt(g.position.x, g.position.z);
      const targetY = nw !== null ? nw - 0.59 : Math.max(c.y, charGroundY(g.position.x, g.position.z));
      g.position.y += (targetY - g.position.y) * Math.min(1, dt * 10);
      if (nw === null && g.position.y < charGroundY(g.position.x, g.position.z)) {
        g.position.y = charGroundY(g.position.x, g.position.z);
      }
      g.rotation.y = turn(g.rotation.y, Math.atan2(dx, dz), dt * 10);
      this.moving = true;
      break;
    }

    // If Glen is swimming nearby without new trail crumbs yet, wade/paddle toward his flank smoothly.
    if (!this.moving && (inWater || playerSwimming) && dp > followGap + 0.35) {
      const dx = p.x - g.position.x;
      const dz = p.z - g.position.z;
      const step = Math.min(dp - followGap, baseSpeed * dt);
      g.position.x += (dx / dp) * step;
      g.position.z += (dz / dp) * step;
      const nw = waterSurfaceAt(g.position.x, g.position.z);
      const targetY = nw !== null ? nw - 0.59 : charGroundY(g.position.x, g.position.z);
      g.position.y += (targetY - g.position.y) * Math.min(1, dt * 10);
      g.rotation.y = turn(g.rotation.y, Math.atan2(dx, dz), dt * 8);
      this.moving = true;
    }

    // Compute smooth velocity & slope pitch for Aara's BikeVisual / SkateVisual / SwimLayer!
    if (dt > 0) {
      const vx = (g.position.x - prevX) / dt;
      const vz = (g.position.z - prevZ) / dt;
      const smoothV = Math.min(1, dt * 14);
      this.vel.x += (vx - this.vel.x) * smoothV;
      this.vel.z += (vz - this.vel.z) * smoothV;
      const hd = Math.hypot(g.position.x - prevX, g.position.z - prevZ);
      const dy = g.position.y - prevY;
      const wantPitch = (targetBehavior === 'bike' || targetBehavior === 'skateboard') && hd > 0.015
        ? Math.max(-0.55, Math.min(0.55, Math.atan2(dy, hd)))
        : 0;
      this.slopePitch += (wantPitch - this.slopePitch) * Math.min(1, dt * 8);
      this.aara.setSlopePitch(this.slopePitch);
    }

    // Smooth swimming blend, waterline float & freestyle stroke cycles!
    const curWater = waterSurfaceAt(g.position.x, g.position.z);
    const wantSwim = curWater !== null || targetBehavior === 'swim' ? 1 : 0;
    this.swimWeight += (wantSwim - this.swimWeight) * Math.min(1, dt * 6);
    if (this.swimWeight < 0.005) this.swimWeight = 0;
    if (this.swimWeight > 0.01) {
      const sp = Math.hypot(this.vel.x, this.vel.z);
      const strokeRate = sp > 0.35 ? 1.15 + Math.min(0.65, sp * 0.14) : 0.48;
      this.swimPhase += dt * strokeRate;
      const bob = Math.sin(this.swimPhase * Math.PI * 2) * 0.025;
      const roll = Math.sin(this.swimPhase * Math.PI * 2) * (sp > 0.35 ? 0.14 : 0.04);
      if (curWater !== null) {
        const wy = curWater - 0.59 + bob;
        g.position.y += (wy - g.position.y) * Math.min(1, dt * 10);
      }
      this.aara.setSwim(this.swimWeight, this.swimPhase, roll);
    } else {
      this.aara.setSwim(0, 0, 0);
    }

    if (dp <= followGap + 0.3 && !this.moving) {
      g.rotation.y = turn(g.rotation.y, Math.atan2(p.x - g.position.x, p.z - g.position.z), dt * 4);
    }
  }

  get position(): THREE.Vector3 {
    return this.aara.group.position;
  }

  private dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.aara.setRide(null, false);
    this.aara.setSwim(0, 0, 0);
    if (this.bikeVisual) {
      this.bikeVisual.root.removeFromParent();
      for (const geo of this.bikeVisual.geometries) geo.dispose();
      this.bikeVisual = null;
    }
    if (this.bikeFallback) {
      this.bikeFallback.removeFromParent();
      this.bikeFallback.geometry.dispose();
      this.bikeFallback = null;
    }
    if (this.skateVisual) {
      this.skateVisual.root.removeFromParent();
      for (const geo of this.skateVisual.geometries) geo.dispose();
      this.skateVisual = null;
    }
  }
}

function turn(cur: number, target: number, k: number): number {
  let d = target - cur;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return cur + d * Math.min(1, k);
}
