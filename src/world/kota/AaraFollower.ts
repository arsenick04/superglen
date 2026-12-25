import * as THREE from 'three';
import { PlayerConfig } from '../../player/PlayerConfig';
import type { Player } from '../../player/Player';
import { SkateConfig } from '../../config/skate';
import type { AaraActor } from './Aara';
import { CITY_LAYOUT } from './CityData';
import { makeFree } from './CityPlaces';
import { FOLLOW } from './Bab5Data';
import { BikeVisual, bikeTemplateNow, loadBikeTemplate, type BikeMotionSource } from './BikeModel';
import { SkateVisual, type SkateMotionSource } from './SkateboardModel';
import { bicycleGeo } from './Scooter';
import { RIVER_DOCKS, inRiverChannel, onRiverBridge, riverWaterY } from './CityRiver';
import { SEA_LEVEL, charGroundY, islandCoastDist, mountainRimWeight, terrainHeight } from './CityTerrain';

const FEET = PlayerConfig.height / 2;
const clearGround = makeFree(CITY_LAYOUT);
/** Aara's cheerful coral-orange bicycle paint matching her vest & shoes. */
const AARA_BIKE_COLOR = 0xff7a5c;

export type AaraBehavior = 'walk' | 'bike' | 'skateboard' | 'swim';

// Aara can use the walking deck, but a roof or a parkour ledge is not a trail.
function dockY(x: number, z: number): number | null {
  for (let i = 0; i < RIVER_DOCKS.length; i++) {
    const d = RIVER_DOCKS[i];
    if (Math.abs(x - d.x) <= d.length / 2 && Math.abs(z - d.z) <= d.width / 2) return d.deckY;
  }
  return null;
}

/** Water surface Y if (x, z) is in swimmable river/coastal water (and not on a bridge or wooden dock), else null. */
function waterSurfaceAt(x: number, z: number): number | null {
  if (onRiverBridge(x, z, 0.35) || dockY(x, z) !== null) return null;
  if (inRiverChannel(x, z, -0.25)) return riverWaterY(z);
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
  // Only XZ coordinates are shared. Aara always stands on her own surface.
  private readonly trail = Array.from({ length: 180 }, () => ({ x: 0, z: 0 }));
  private head = 0;
  private count = 0;
  private floor(x: number, z: number): number {
    return this.indoorFloor ?? dockY(x, z) ?? charGroundY(x, z);
  }

  private water(x: number, z: number): number | null {
    return this.indoorFloor === undefined ? waterSurfaceAt(x, z) : null;
  }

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
    private readonly indoorFloor?: number,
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
    this.count = 0;
    this.vel.x = 0;
    this.vel.z = 0;
    this.moving = false;
    this.slopePitch = 0;
    this.aara.setSlopePitch(0);
    let tx = p.x - Math.sin(f) * 2;
    let tz = p.z - Math.cos(f) * 2;
    // A save may resume on a roof. Dropping the companion straight down
    // there would put her inside the building (or the clock tower podium).
    if (this.indoorFloor === undefined && !this.player.isSwimming &&
        CITY_LAYOUT.buildings.some(b => Math.abs(tx - b.x) < (b.tower ? 6 : b.w / 2) + 0.4 &&
          Math.abs(tz - b.z) < (b.tower ? 6 : b.d / 2) + 0.4)) {
      search: for (let r = 2; r <= 24; r++) {
        for (let i = 0; i < 12; i++) {
          const angle = f + i * Math.PI / 6;
          const x = p.x - r * Math.sin(angle), z = p.z - r * Math.cos(angle);
          if (clearGround(x, z, 0.45) && this.water(x, z) === null) {
            tx = x;
            tz = z;
            break search;
          }
        }
      }
    }
    const wy = this.water(tx, tz);
    if (wy !== null) {
      this.swimWeight = 1;
      this.setBehavior('swim');
      this.aara.setSwim(1, this.swimPhase, 0);
      this.aara.group.position.set(tx, wy - 0.59, tz);
    } else {
      this.swimWeight = 0;
      this.aara.setSwim(0, 0, 0);
      const want: AaraBehavior = this.player.rideKind === 'bike' ? 'bike' : this.player.rideKind === 'skateboard' ? 'skateboard' : 'walk';
      this.setBehavior(want);
      this.aara.group.position.set(tx, this.floor(tx, tz), tz);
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

    // Grounded also means standing on cars, ledges or roofs. Wait below
    // until Glen actually lands on a walkable surface or enters the water.
    const follow = !this.player.flying && (playerSwimming ||
      (this.player.grounded && Math.abs(fy - this.floor(p.x, p.z)) <= 0.38));
    if (follow) {
      const n = this.trail.length;
      const last = this.trail[(this.head + this.count + n - 1) % n];
      if (!this.count || Math.hypot(p.x - last.x, p.z - last.z) > 0.28) {
        const next = this.trail[(this.head + this.count) % n];
        next.x = p.x;
        next.z = p.z;
        if (this.count === n) this.head = (this.head + 1) % n;
        else this.count++;
      }
    }

    const prevX = g.position.x;
    const prevY = g.position.y;
    const prevZ = g.position.z;
    const dp = Math.hypot(p.x - g.position.x, p.z - g.position.z);
    this.distance = dp;

    // Choose Aara's live locomotion behavior: swim when physically in water, else match Glen's bike / skateboard / walk!
    const hereWater = this.water(g.position.x, g.position.z);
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

    if (follow && dp > FOLLOW.teleportDist) {
      const surface = this.water(p.x, p.z);
      g.position.set(p.x, surface !== null ? surface - 0.59 : this.floor(p.x, p.z), p.z);
      this.count = 0;
      this.vel.x = 0;
      this.vel.z = 0;
      this.moving = false;
      this.teleports++;
      return;
    }

    this.moving = false;
    // Follow the trail while Glen is further than the gap.
    while (follow && this.count > 0 && dp > followGap) {
      const c = this.trail[this.head];
      const dx = c.x - g.position.x;
      const dz = c.z - g.position.z;
      const d = Math.hypot(dx, dz);
      const speed = Math.min(topSpeed, baseSpeed + this.count * 0.45);
      const step = speed * dt;
      if (d <= step) {
        const cWater = this.water(c.x, c.z);
        const ny = cWater !== null ? cWater - 0.59 : this.floor(c.x, c.z);
        g.position.set(c.x, ny, c.z);
        this.head = (this.head + 1) % this.trail.length;
        this.count--;
        this.moving = true;
        if (Math.hypot(p.x - g.position.x, p.z - g.position.z) <= followGap) break;
        continue;
      }
      g.position.x += (dx / d) * step;
      g.position.z += (dz / d) * step;
      g.rotation.y = turn(g.rotation.y, Math.atan2(dx, dz), dt * 10);
      this.moving = true;
      break;
    }

    // If Glen is swimming nearby without new trail crumbs yet, wade/paddle toward his flank smoothly.
    if (follow && !this.moving && (inWater || playerSwimming) && dp > followGap + 0.35) {
      const dx = p.x - g.position.x;
      const dz = p.z - g.position.z;
      const step = Math.min(dp - followGap, baseSpeed * dt);
      g.position.x += (dx / dp) * step;
      g.position.z += (dz / dp) * step;
      g.rotation.y = turn(g.rotation.y, Math.atan2(dx, dz), dt * 8);
      this.moving = true;
    }

    const curWater = this.water(g.position.x, g.position.z);
    if (curWater === null) g.position.y = this.floor(g.position.x, g.position.z);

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
