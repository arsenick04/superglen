import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { Quality } from '../../core/Quality';
import type { LevelContext } from '../Level';
import { ICON_UP } from '../minigames/beach/BeachDive';
import '../minigames/beach/beach.css';
import { CITY, CITY_LAYOUT } from './CityData';
import {
  RIVER_DOCKS,
  bridgeDeckY,
  inRiverChannel,
  riverCenterX,
  riverSample,
  riverSlopeDXDZ,
} from './CityRiver';
import {
  SEA_LEVEL,
  groundY,
  islandCoastDist,
  mountainRimWeight,
  terrainHeight,
} from './CityTerrain';

const GLEN_SWIM_SPEED = 3.8;
const SUPER_SWIM_SPEED = 4.9;
const CURRENT_SPEED = 0.45; // gentle, fun downstream flow inside the river
const BLEND = 0.42;
const FEET_OFFSET = 0.55;
const WADE_OUT_TIME = 0.56;
/**
 * Half-submerged depth relative to Player.ts (`spinGroup.worldY = feetY + 1.10`):
 * `SINK = 1.20..1.22` places Glen's hips at `waterY - 0.11 m` so chest/shoulders/head break the surface while shorts & kicking legs sit genuinely underwater!
 */
const SINK_IDLE = 1.20;
const SINK_SWIM = 1.22;
/** Playable coastal ocean outer limits (West/East/South beaches + ~18 m shallow swimming reef, North mountain rim stays inland). */
const OCEAN_MIN_X = -173;
const OCEAN_MAX_X = 173;
const OCEAN_MIN_Z = -CITY.playHalf + 3;
const OCEAN_MAX_Z = 177;

function inCoastalOcean(x: number, z: number): boolean {
  if (mountainRimWeight(x, z) >= 0.35) return false;
  if (islandCoastDist(x, z) <= -4) return false;
  return terrainHeight(x, z) <= SEA_LEVEL - 0.14;
}

function onBeachPier(x: number, z: number): boolean {
  return Math.abs(x - 24) <= 1.6 && z >= 149.8 && z <= 164.2;
}

const smooth01 = (v: number): number => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};

interface RippleSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  t: number;
  dur: number;
  baseScale: number;
  maxScale: number;
  maxAlpha: number;
}

/**
 * Natural surface swimming for Glen & Superglen across both winding Sungai Botanica AND the sunny shallow coastal sea
 * framing Pulau Botanica (West, South & East sandy beaches!):
 *   - Pure surface swimming (deep ocean diving stays special at Chapter 11 Pantai Botanica!).
 *   - Genuine half-submerged posture: upright water-treading when still, head-up freestyle when moving,
 *     with torso & kicking legs visibly submerged beneath translucent water!
 *   - Soft underwater shadow + expanding concentric white ripple rings + arm/kick spray.
 *   - Natural wading/walking exit onto any riverbank, wooden dock, beach pier, or golden sandy beach (zero weird frog-jump!).
 */
export class RiverSwim {
  swimming = false;
  climbing = false;
  sx = 0;
  sy = 0; // small buoyancy bob relative to water surface
  sz = 0;
  yaw = 0;

  private vx = 0;
  private vy = 0;
  private vz = 0;
  private swimK = 0;
  private moveK = 0; // 0 = upright treading water, 1 = forward half-submerged swimming
  private clock = 0;
  private bobT = 0;
  private armIdx = 0;
  private kickIdx = 0;
  private rippleT = 0;
  private reenterT = 0;
  private snap = false;
  private hintT = 0;
  private readonly wade = { t: 0, x0: 0, z0: 0, f0: 0, x1: 0, z1: 0, y1: 0, yaw0: 0, yaw1: 0 };

  private readonly root: HTMLDivElement;
  private readonly hintEl: HTMLDivElement;
  private jumpOrig: { el: HTMLElement; html: string; bg: string } | null = null;
  private readonly ripples: RippleSlot[] = [];
  private nextRipple = 0;
  private readonly swimShadow: THREE.Mesh;
  private readonly swimShadowMat: THREE.MeshBasicMaterial;
  private readonly probeRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 });

  constructor(
    private readonly ctx: LevelContext,
    private readonly isBusy: () => boolean,
  ) {
    // Pool of 6 reusable expanding concentric water ripple rings right on the water surface!
    const rGeo = new THREE.RingGeometry(0.32, 0.44, 28);
    rGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xf4feff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(rGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 3;
      ctx.root.add(mesh);
      this.ripples.push({ mesh, mat, t: 9, dur: 1, baseScale: 0.4, maxScale: 2.0, maxAlpha: 0.65 });
    }

    // Soft translucent underwater shadow silhouette visible beneath Glen through the clear turquoise water!
    const shGeo = new THREE.CircleGeometry(0.56, 20);
    shGeo.rotateX(-Math.PI / 2);
    this.swimShadowMat = new THREE.MeshBasicMaterial({
      color: 0x073447,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.swimShadow = new THREE.Mesh(shGeo, this.swimShadowMat);
    this.swimShadow.visible = false;
    this.swimShadow.renderOrder = 1; // renders UNDER both translucent river & coastal ocean water surfaces (renderOrder=2)!
    ctx.root.add(this.swimShadow);

    const root = document.createElement('div');
    root.className = Quality.isTouch ? 'sg-dive touch' : 'sg-dive';
    root.innerHTML = '<div class="sg-dive-hint"></div>';
    ctx.ui.appendChild(root);
    this.root = root;
    this.hintEl = root.querySelector('.sg-dive-hint') as HTMLDivElement;
    this.hintEl.textContent = Quality.isTouch ? 'Berenang — Arahkan ke pantai atau tepi untuk naik' : 'Berenang • Arahkan ke pantai atau tepi untuk naik';

    ctx.onDispose(() => {
      this.restoreJumpBtn();
      this.root.remove();
      rGeo.dispose();
      for (const rp of this.ripples) {
        ctx.root.remove(rp.mesh);
        rp.mat.dispose();
      }
      ctx.root.remove(this.swimShadow);
      shGeo.dispose();
      this.swimShadowMat.dispose();
      if (this.swimming || this.climbing) ctx.player.clearExternalPose();
    });
  }

  private setJumpIcon(swim: boolean): void {
    if (!Quality.isTouch) return;
    if (swim) {
      if (this.jumpOrig) return;
      const el = document.querySelector<HTMLElement>('.tc-button[data-action=jump] .tc-button-visual');
      if (!el) return;
      this.jumpOrig = { el, html: el.innerHTML, bg: el.style.background };
      el.innerHTML = ICON_UP;
      el.style.background = '#38bdf8';
    } else {
      this.restoreJumpBtn();
    }
  }

  private restoreJumpBtn(): void {
    if (!this.jumpOrig) return;
    this.jumpOrig.el.innerHTML = this.jumpOrig.html;
    this.jumpOrig.el.style.background = this.jumpOrig.bg;
    this.jumpOrig = null;
  }

  private spawnRipple(x: number, y: number, z: number, baseScale = 0.42, maxScale = 2.0, dur = 1.05, maxAlpha = 0.6): void {
    const rp = this.ripples[this.nextRipple];
    this.nextRipple = (this.nextRipple + 1) % this.ripples.length;
    rp.mesh.position.set(x, y + 0.03, z);
    rp.mesh.scale.set(baseScale, 1, baseScale);
    rp.mesh.visible = true;
    rp.t = 0;
    rp.dur = dur;
    rp.baseScale = baseScale;
    rp.maxScale = maxScale;
    rp.maxAlpha = maxAlpha;
    rp.mat.opacity = maxAlpha;
  }

  private showSplash(x: number, y: number, z: number, big = true): void {
    this.spawnRipple(x, y, z, 0.45, big ? 2.8 : 1.9, big ? 1.1 : 0.85, big ? 0.72 : 0.55);
    this.ctx.fx.sparkles.burst(x, y + 0.1, z, big ? 16 : 8, big ? 2.2 : 1.3, 0xe8fdff, {
      life: 0.5,
      up: big ? 2.2 : 1.3,
      gravity: 5.5,
    });
  }

  private enter(x: number, z: number, waterY: number): void {
    const pl = this.ctx.player;
    this.swimming = true;
    this.climbing = false;
    this.sx = x;
    this.sz = z;
    this.sy = 0;
    this.vx = pl.velocity.x * 0.6;
    this.vz = pl.velocity.z * 0.6;
    this.vy = 0;
    this.yaw = pl.facing;
    this.swimK = 0.2;
    this.moveK = Math.hypot(this.vx, this.vz) > 0.6 ? 0.6 : 0;
    this.rippleT = 0.15;
    this.snap = true;
    this.hintT = 5.0;
    this.root.classList.add('show');
    this.hintEl.classList.add('show');
    this.setJumpIcon(true);
    this.showSplash(x, waterY, z, true);
    this.ctx.sfx.land(0.45);
  }

  private waterYAt(x: number, z: number): number {
    const rv = riverSample(x, z);
    return rv.dist < rv.halfW + 1.5 && z < 158 ? rv.waterY : Math.max(SEA_LEVEL, rv.waterY);
  }

  /** Smooth natural wading/walking out of river or sea onto the bank, beach sand, or pier (zero awkward frog-jump!). */
  private startWadeOut(tx: number, tz: number, ty: number, targetYaw: number): void {
    const wy = this.waterYAt(this.sx, this.sz);
    const sink = SINK_IDLE + (SINK_SWIM - SINK_IDLE) * this.moveK;
    this.swimming = false;
    this.climbing = true;
    this.wade.t = 0;
    this.wade.x0 = this.sx;
    this.wade.z0 = this.sz;
    this.wade.f0 = wy + this.sy - sink * smooth01(this.swimK);
    this.wade.x1 = tx;
    this.wade.z1 = tz;
    this.wade.y1 = ty;
    this.wade.yaw0 = this.yaw;
    this.wade.yaw1 = targetYaw;
    this.root.classList.remove('show');
    this.hintEl.classList.remove('show');
    this.setJumpIcon(false);
    this.spawnRipple(this.sx, wy, this.sz, 0.45, 1.8, 0.8, 0.5);
    this.ctx.sfx.land(0.22);
  }

  private exitTo(x: number, y: number, z: number, yaw: number): void {
    this.swimming = false;
    this.climbing = false;
    this.reenterT = 0.65;
    this.swimShadow.visible = false;
    this.root.classList.remove('show');
    this.hintEl.classList.remove('show');
    this.setJumpIcon(false);
    const pl = this.ctx.player;
    pl.clearExternalPose();
    pl.placeAt(x, y, z, yaw);
  }

  /** Force exit (e.g. if a cutscene or boss fight teleports Glen). */
  abort(): void {
    if (!this.swimming && !this.climbing) return;
    this.swimming = false;
    this.climbing = false;
    this.reenterT = 0.6;
    this.swimShadow.visible = false;
    this.root.classList.remove('show');
    this.hintEl.classList.remove('show');
    this.setJumpIcon(false);
    this.ctx.player.clearExternalPose();
  }

  fixedUpdate(dt: number): void {
    const { ctx } = this;
    const pl = ctx.player;
    if (this.reenterT > 0) this.reenterT -= dt;

    // Abort cleanly if a cinematic/dialog/boss takes over or Superglen starts flying.
    if ((this.swimming || this.climbing) && (this.isBusy() || pl.flight.isFlying)) {
      this.abort();
      return;
    }

    if (this.climbing) {
      this.stepWadeOut(dt);
      return;
    }

    if (!this.swimming) {
      if (this.reenterT > 0 || pl.flight.isFlying || pl.ride || ctx.dialog.active || this.isBusy()) return;
      const pos = pl.position;
      const feetY = pos.y - FEET_OFFSET;
      const rv = riverSample(pos.x, pos.z);
      const inRiv = rv.dist < rv.halfW - 0.12 && feetY <= rv.waterY + 0.04;
      const inSea = !inRiv && inCoastalOcean(pos.x, pos.z) && feetY <= SEA_LEVEL + 0.04;
      if (inRiv || inSea) {
        // Don't trigger while standing on a bridge deck above the river!
        const bDeck = bridgeDeckY(pos.x, pos.z, 0.3);
        if (bDeck !== null && feetY > bDeck - 0.55) return;
        // Don't trigger while standing on a wooden river dock or the South Beach pier!
        for (const d of RIVER_DOCKS) {
          if (Math.abs(pos.x - d.x) <= d.length / 2 + 0.2 && Math.abs(pos.z - d.z) <= d.width / 2 + 0.2 && feetY >= d.deckY - 0.3) return;
        }
        if (onBeachPier(pos.x, pos.z) && feetY >= 0.05) return;
        // Also don't trigger while standing solidly on top of a wooden sampan boat!
        if (pl.grounded && feetY >= (inRiv ? rv.waterY : SEA_LEVEL) + 0.22) return;
        this.enter(pos.x, pos.z, inRiv ? rv.waterY : SEA_LEVEL);
      }
      return;
    }

    // ---- Active surface swimming in Sungai Botanica & coastal ocean ----
    this.bobT += dt;
    if (this.hintT > 0) {
      this.hintT -= dt;
      if (this.hintT <= 0) this.hintEl.classList.remove('show');
    }

    const ctl = pl.inputEnabled && !ctx.dialog.active;
    const inp = ctx.input;
    let wx = 0;
    let wz = 0;
    let amt = 0;
    if (ctl) {
      const mx = inp.move.x;
      const my = inp.move.y;
      const len = Math.hypot(mx, my);
      if (len > 0.08) {
        const dx = mx / len;
        const dy = my / len;
        const yaw = ctx.cameraRig.yaw;
        const sn = Math.sin(yaw);
        const cs = Math.cos(yaw);
        wx = dx * cs - dy * sn;
        wz = -dx * sn - dy * cs;
        amt = 0.45 + 0.55 * Math.min(1, len / 0.8);
      }
    }

    const jumpPressed = ctl && inp.wasPressed('jump');

    // Superglen can burst straight into flight from the water by pressing Fly!
    if (ctl && pl.mode === 'superglen' && pl.flight.enabled && inp.wasPressed('flight')) {
      const wy = this.waterYAt(this.sx, this.sz);
      this.showSplash(this.sx, wy, this.sz, true);
      this.exitTo(this.sx, wy + 1.0, this.sz, this.yaw);
      pl.flight.autoLaunch(5.5);
      return;
    }

    this.swimK += Math.max(-dt / BLEND, Math.min(dt / BLEND, 1 - this.swimK));
    const k = smooth01(this.swimK);
    const baseSp = pl.mode === 'superglen' ? SUPER_SWIM_SPEED : GLEN_SWIM_SPEED;
    const sp = baseSp * amt;

    const rv = riverSample(this.sx, this.sz);
    const inOceanNow = inCoastalOcean(this.sx, this.sz);
    // Gentle downstream drift in the river; calm gentle surf in the open sea.
    const flowMul = inOceanNow ? 0 : CURRENT_SPEED;
    const targetVx = wx * sp + rv.flowX * flowMul;
    const targetVz = wz * sp + rv.flowZ * flowMul;
    const kk = 1 - Math.exp(-dt * (amt > 0 ? 5.2 : 3.0));
    this.vx += (targetVx - this.vx) * kk;
    this.vz += (targetVz - this.vz) * kk;

    // Collide horizontally with solid bridge piers, beach pier pilings & kinematic boat hulls while swimming!
    const stepX = this.vx * dt;
    const stepZ = this.vz * dt;
    const stepLen = Math.hypot(stepX, stepZ);
    const curWy = this.waterYAt(this.sx, this.sz);
    if (stepLen > 1e-4) {
      const ux = stepX / stepLen;
      const uz = stepZ / stepLen;
      const px = -uz;
      const pz = ux;
      const r = this.probeRay;
      r.origin.y = curWy + 0.14;
      r.dir.x = ux;
      r.dir.y = 0;
      r.dir.z = uz;
      let blocked = false;
      for (const side of [0, -0.32, 0.32]) {
        r.origin.x = this.sx + px * side;
        r.origin.z = this.sz + pz * side;
        if (ctx.physics.world.castRay(r, stepLen + 0.58, true, undefined, undefined, pl.collider) !== null) {
          blocked = true;
          break;
        }
      }
      if (blocked) {
        this.vx *= -0.2;
        this.vz *= -0.2;
      } else {
        this.sx += stepX;
        this.sz += stepZ;
      }
    }

    // Keep inside expanded island coastal boundaries (South/West/East shallow sea + North foothills).
    if (this.sx < OCEAN_MIN_X) {
      this.sx = OCEAN_MIN_X;
      if (this.vx < 0) this.vx = 0;
    } else if (this.sx > OCEAN_MAX_X) {
      this.sx = OCEAN_MAX_X;
      if (this.vx > 0) this.vx = 0;
    }
    if (this.sz < OCEAN_MIN_Z) {
      this.sz = OCEAN_MIN_Z;
      if (this.vz < 0) this.vz = 0;
    } else if (this.sz > OCEAN_MAX_Z) {
      this.sz = OCEAN_MAX_Z;
      if (this.vz > 0) this.vz = 0;
    }

    // Gentle organic water buoyancy bobbing (pure surface swimming, no diving).
    this.sy = Math.sin(this.bobT * 2.5) * 0.028;

    // 1) Easy natural walk-out onto a wooden river dock or the South Beach pier when near it!
    if (amt > 0 || jumpPressed) {
      for (const d of RIVER_DOCKS) {
        const ddx = d.x - this.sx;
        const ddz = d.z - this.sz;
        const dist = Math.hypot(ddx, ddz);
        if (dist < 4.2) {
          const pushToward = (wx * ddx + wz * ddz) / (dist || 1);
          if (pushToward > 0.32 || jumpPressed) {
            this.startWadeOut(d.x, d.z, d.deckY, Math.atan2(ddx, ddz));
            return;
          }
        }
      }
      if (Math.abs(this.sx - 24) < 3.4 && this.sz >= 149.5 && this.sz <= 165.5) {
        const ddx = 24 - this.sx;
        const clampedZ = Math.max(151.0, Math.min(163.0, this.sz));
        const ddz = clampedZ - this.sz;
        const dist = Math.hypot(ddx, ddz);
        const pushToward = dist > 0.1 ? (wx * ddx + wz * ddz) / dist : 1;
        if (pushToward > 0.32 || jumpPressed) {
          this.startWadeOut(24, clampedZ, 0.36, Math.atan2(ddx, ddz));
          return;
        }
      }
    }

    // 2) Re-sample river & coastline after movement: handle beach exit OR river-bank exit!
    const rv2 = riverSample(this.sx, this.sz);
    const inOpenSea = inCoastalOcean(this.sx, this.sz) || this.sz >= 156;
    const slope = riverSlopeDXDZ(this.sz);
    const invCos = 1 / Math.hypot(1, slope);
    const bankSide = rv2.signed >= 0 ? 1 : -1;
    const bnx = bankSide * invCos;
    const bnz = -bankSide * slope * invCos;

    if (inOpenSea) {
      // Natural sandy-beach walk-out when swimming onto shallow coastal sand (e.g. terrainHeight > SEA_LEVEL - 0.24)
      const seaFloor = terrainHeight(this.sx, this.sz);
      const nearShore = seaFloor > SEA_LEVEL - 0.28 || islandCoastDist(this.sx, this.sz) < -0.5;
      if ((nearShore && amt > 0) || (jumpPressed && seaFloor > SEA_LEVEL - 0.6)) {
        // Inward vector toward island interior (-pos direction normalized, or push direction when already shallow)
        const rad = Math.hypot(this.sx, this.sz) || 1;
        const inx = -this.sx / rad;
        const inz = -this.sz / rad;
        const candDirs: readonly [number, number][] = amt > 0.1 ? [[wx, wz], [inx, inz]] : [[inx, inz]];
        for (const [cxDir, czDir] of candDirs) {
          for (const d of [1.4, 2.2, 3.2]) {
            const tx = this.sx + cxDir * d;
            const tz = this.sz + czDir * d;
            if (inRiverChannel(tx, tz, 0.2)) continue;
            if (terrainHeight(tx, tz) >= SEA_LEVEL + 0.08) {
              const ty = groundY(tx, tz);
              if (this.isClimbSpotClear(tx, tz, ty)) {
                this.startWadeOut(tx, tz, ty, Math.atan2(cxDir, czDir));
                return;
              }
            }
          }
        }
      }
      // Keep away from steep northern mountain rocks if drifting north-east along the east coast
      if (mountainRimWeight(this.sx, this.sz) > 0.32 && this.sz < -25) {
        this.sz = -25;
        if (this.vz < 0) this.vz = 0;
      }
    } else {
      // Upstream river: natural walk-out onto EITHER riverbank!
      const nearBank = rv2.dist > rv2.halfW - 1.15;
      const pushOut = wx * bnx + wz * bnz;
      if ((nearBank && pushOut > 0.24) || (jumpPressed && rv2.dist > rv2.halfW - 2.8)) {
        const cx = riverCenterX(this.sz);
        const dists = [rv2.halfW + 1.85, rv2.halfW + 2.55, rv2.halfW + 3.25];
        const slides = [0, 1.8, -1.8];
        for (const slide of slides) {
          const tz0 = this.sz + slide;
          const cx0 = slide === 0 ? cx : riverCenterX(tz0);
          for (const landDist of dists) {
            const tx = cx0 + bnx * landDist;
            const tz = tz0 + bnz * landDist;
            if (inRiverChannel(tx, tz, 0.25)) continue;
            const ty = groundY(tx, tz);
            if (this.isClimbSpotClear(tx, tz, ty)) {
              this.startWadeOut(tx, tz, ty, Math.atan2(bnx, bnz));
              return;
            }
          }
        }
      }

      // Soft containment inside river channel walls (opens naturally once entering South coastal sea!).
      const maxLat = rv2.halfW - 0.35;
      if (rv2.dist > maxLat && !inCoastalOcean(this.sx, this.sz)) {
        const excess = rv2.dist - maxLat;
        this.sx -= bnx * excess;
        this.sz -= bnz * excess;
      }
    }

    // Smooth yaw facing swim velocity.
    const hs = Math.hypot(this.vx, this.vz);
    if (hs > 0.5) {
      const want = Math.atan2(this.vx, this.vz);
      let d = want - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * (1 - Math.exp(-dt * 8.5));
    }

    // Smoothly blend between upright water-treading (moveK=0) and natural half-submerged head-up freestyle (moveK=1)!
    const wantMove = amt > 0.1 && hs > 0.55 ? 1 : 0;
    this.moveK += (wantMove - this.moveK) * (1 - Math.exp(-dt * 5.5));
    const mk = smooth01(this.moveK);

    // Drive lively freestyle arm strokes & flutter kicks when swimming, gentle treading cadence when idle.
    this.clock += dt * (0.45 + 0.95 * Math.min(1, hs / baseSp));
    const roll = Math.sin(this.clock * Math.PI * 2 + 0.6) * (0.06 + 0.16 * mk);

    // Pitch: Player.ts computes extPitch = extSwim * (1.42 + 0.42 * extDive).
    // Passing diveParam = -2.4 (idle upright treading -> ~23 deg) to -1.75 (head-up swim -> ~39 deg) keeps torso & kicking legs submerged!
    const diveParam = -2.4 + (-1.75 - -2.4) * mk;
    const sink = SINK_IDLE + (SINK_SWIM - SINK_IDLE) * mk;

    const wy = this.waterYAt(this.sx, this.sz);
    pl.setExternalPose(this.sx, wy + this.sy - sink * k, this.sz, this.yaw, hs, true, this.vy, 0, this.snap, false, 0);
    pl.setExternalSwim(k, diveParam, this.clock, roll);
    this.snap = false;

    // Position soft dark-teal underwater shadow right beneath Glen under the translucent water surface!
    this.swimShadow.visible = true;
    this.swimShadow.position.set(this.sx, wy - 0.16, this.sz);
    this.swimShadow.rotation.y = this.yaw;
    this.swimShadow.scale.set(0.85 + 0.1 * mk, 1, 0.95 + 0.55 * mk);
    this.swimShadowMat.opacity = 0.34 * k;

    // Continuous concentric water ripple rings reacting to swimming movement & idle water-treading!
    this.rippleT -= dt;
    if (this.rippleT <= 0) {
      const isMoving = mk > 0.35;
      this.rippleT = isMoving ? 0.28 : 0.78;
      const fxDir = Math.sin(this.yaw);
      const fzDir = Math.cos(this.yaw);
      this.spawnRipple(
        this.sx + fxDir * (isMoving ? 0.22 : 0),
        wy,
        this.sz + fzDir * (isMoving ? 0.22 : 0),
        isMoving ? 0.36 : 0.42,
        isMoving ? 2.15 : 1.55,
        isMoving ? 0.95 : 1.25,
        isMoving ? 0.62 : 0.42,
      );
    }

    // Crisp white water spray from alternating arm strokes & trailing kicking feet!
    const fx = ctx.fx.sparkles;
    if (k > 0.55 && mk > 0.25) {
      const fxDir = Math.sin(this.yaw);
      const fzDir = Math.cos(this.yaw);
      const aIdx = Math.floor(this.clock * 2);
      if (aIdx !== this.armIdx) {
        this.armIdx = aIdx;
        const side = aIdx % 2 === 0 ? -0.32 : 0.32;
        fx.burst(
          this.sx + fxDir * 0.52 + fzDir * side,
          wy + 0.06,
          this.sz + fzDir * 0.52 - fxDir * side,
          6,
          1.25,
          0xf2feff,
          { life: 0.42, up: 1.5, gravity: 4.5 },
        );
      }
      const kIdx = Math.floor(this.clock * 4);
      if (kIdx !== this.kickIdx) {
        this.kickIdx = kIdx;
        fx.burst(
          this.sx - fxDir * 0.62,
          wy + 0.04,
          this.sz - fzDir * 0.62,
          3,
          0.95,
          0xe8fdff,
          { life: 0.34, up: 0.9, gravity: 4.2 },
        );
      }
    }
  }

  /** Check that (tx, ty, tz) is open dry ground free of buildings, tower podiums, piers, fences, or walls. */
  private isClimbSpotClear(tx: number, tz: number, ty: number): boolean {
    if (tx < OCEAN_MIN_X || tx > OCEAN_MAX_X || tz < OCEAN_MIN_Z || tz > OCEAN_MAX_Z) return false;
    for (const b of CITY_LAYOUT.buildings) {
      const hw = (b.kind === 'tower' ? Math.max(b.w, 12.6) : b.w) / 2 + 1.1;
      const hd = (b.kind === 'tower' ? Math.max(b.d, 12.6) : b.d) / 2 + 1.1;
      if (Math.abs(tx - b.x) < hw && Math.abs(tz - b.z) < hd) return false;
    }
    const world = this.ctx.physics.world;
    const plCol = this.ctx.player.collider;
    const r = this.probeRay;
    r.origin.x = tx;
    r.origin.y = ty + 2.4;
    r.origin.z = tz;
    r.dir.x = 0;
    r.dir.y = -1;
    r.dir.z = 0;
    const downHit = world.castRay(r, 3.2, true, undefined, undefined, plCol);
    if (downHit !== null) {
      const hitY = ty + 2.4 - downHit.timeOfImpact;
      if (hitY > ty + 0.55) return false;
    }
    const dirs: readonly [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const hOff of [0.55, 1.05]) {
      r.origin.y = ty + hOff;
      for (const [dx, dz] of dirs) {
        r.origin.x = tx;
        r.origin.z = tz;
        r.dir.x = dx;
        r.dir.y = 0;
        r.dir.z = dz;
        const hit = world.castRay(r, 0.72, true, undefined, undefined, plCol);
        if (hit !== null) return false;
      }
    }
    return true;
  }

  /** Smooth natural wade-out walk from the river/sea edge straight onto dry ground (no weird jumping!). */
  private stepWadeOut(dt: number): void {
    const c = this.wade;
    c.t += dt;
    const u = Math.min(1, c.t / WADE_OUT_TIME);
    const e = u * u * (3 - 2 * u);
    // Stand upright immediately during the first 45% so Glen smoothly transitions from wading to normal walking!
    this.swimK = Math.max(0, 1 - u / 0.45);
    const k = smooth01(this.swimK);
    this.sx = c.x0 + (c.x1 - c.x0) * e;
    this.sz = c.z0 + (c.z1 - c.z0) * e;
    // Follow real ground elevation smoothly up the sloping riverbank/beach (ZERO jump arc!)
    const linY = c.f0 + (c.y1 - c.f0) * e;
    const feet = Math.max(linY, groundY(this.sx, this.sz));
    let d = c.yaw1 - c.yaw0;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw = c.yaw0 + d * e;
    this.clock += dt * 0.4;

    // Fade underwater shadow out smoothly as Glen walks onto dry land
    if (u < 0.55) {
      const wy = this.waterYAt(this.sx, this.sz);
      this.swimShadow.visible = true;
      this.swimShadow.position.set(this.sx, wy - 0.16, this.sz);
      this.swimShadowMat.opacity = 0.34 * (1 - u / 0.55);
    } else {
      this.swimShadow.visible = false;
    }

    // Play normal walking animation (`airborne = false`, `speed = 2.6`) as Glen wades out naturally!
    this.ctx.player.setExternalPose(this.sx, feet, this.sz, this.yaw, 2.6, false, 0, 0, false, false, 0);
    this.ctx.player.setExternalSwim(k, -2.2, this.clock, 0);
    if (u >= 1) this.exitTo(c.x1, c.y1, c.z1, c.yaw1);
  }

  update(dt: number): void {
    for (let i = 0; i < this.ripples.length; i++) {
      const rp = this.ripples[i];
      if (!rp.mesh.visible) continue;
      rp.t += dt / rp.dur;
      if (rp.t >= 1) {
        rp.mesh.visible = false;
        continue;
      }
      const u = rp.t;
      const easeOut = 1 - (1 - u) * (1 - u);
      const sc = rp.baseScale + (rp.maxScale - rp.baseScale) * easeOut;
      rp.mesh.scale.set(sc, 1, sc);
      rp.mat.opacity = rp.maxAlpha * (1 - u) * (1 - u);
    }
  }
}
