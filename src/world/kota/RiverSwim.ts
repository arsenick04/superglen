import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { Quality } from '../../core/Quality';
import type { LevelContext } from '../Level';
import { ICON_DOWN, ICON_UP } from '../minigames/beach/BeachDive';
import '../minigames/beach/beach.css';
import { CITY, CITY_LAYOUT } from './CityData';
import {
  RIVER_DOCKS,
  bridgeDeckY,
  inRiverChannel,
  riverCenterX,
  riverSample,
  riverSlopeDXDZ,
  riverWaterY,
} from './CityRiver';
import { groundY } from './CityTerrain';

const GLEN_SWIM_SPEED = 3.8;
const SUPER_SWIM_SPEED = 4.9;
const UNDER_SCALE = 0.85;
const CURRENT_SPEED = 0.52; // gentle, fun downstream flow
const VERT_SPEED = 2.3;
const SINK = 0.32;
const BLEND = 0.45;
const FEET_OFFSET = 0.55;
const MIN_SY = -0.62; // shallow clear river dive
const CLIMB_TIME = 0.48;

const smooth01 = (v: number): number => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};

/**
 * Free-roaming river swimming for Glen & Superglen along the entire winding Sungai Botanica.
 * Reuses the exact `Player.setExternalPose` + `setExternalSwim` prone freestyle animation from Pantai & Zoo:
 *   - Walk or jump off any bank, bridge, or wooden swimming dock -> splash into the river & swim!
 *   - Gentle downstream current, arm-stroke spray, expanding ripples, shallow dive (`Shift` / `C` / touch `Selam`).
 *   - Kid-safe (never drowns): push toward either bank/dock OR press `Spasi` / `Naik` to hop effortlessly back onto dry land.
 */
export class RiverSwim {
  swimming = false;
  climbing = false;
  sx = 0;
  sy = 0; // relative to local riverWaterY(sz)
  sz = 0;
  yaw = 0;

  private vx = 0;
  private vy = 0;
  private vz = 0;
  private swimK = 0;
  private diveK = 0;
  private clock = 0;
  private bobT = 0;
  private armIdx = 0;
  private bubbleT = 0;
  private reenterT = 0;
  private snap = false;
  private diveHeld = false;
  private keyDive = false;
  private tapT = 0;
  private lastUnder = false;
  private hintT = 0;
  private readonly climb = { t: 0, x0: 0, z0: 0, f0: 0, x1: 0, z1: 0, y1: 0, yaw0: 0, yaw1: 0 };

  private readonly root: HTMLDivElement;
  private readonly btn: HTMLButtonElement;
  private readonly hintEl: HTMLDivElement;
  private jumpOrig: { el: HTMLElement; html: string; bg: string } | null = null;
  private readonly ring: THREE.Mesh;
  private ringT = 9;
  private ringY = 0;
  private readonly probeRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 });

  constructor(
    private readonly ctx: LevelContext,
    private readonly isBusy: () => boolean,
  ) {
    const rGeo = new THREE.RingGeometry(0.32, 0.5, 28);
    rGeo.rotateX(-Math.PI / 2);
    const rMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.ring = new THREE.Mesh(rGeo, rMat);
    this.ring.visible = false;
    this.ring.renderOrder = 4;
    ctx.root.add(this.ring);

    const root = document.createElement('div');
    root.className = Quality.isTouch ? 'sg-dive touch' : 'sg-dive';
    root.innerHTML =
      `<button type="button" class="sg-dive-btn" aria-label="Selam"><span class="tc-button-visual" style="background:#0ea5e9">${ICON_DOWN}</span></button>` +
      '<div class="sg-dive-hint"></div>';
    ctx.ui.appendChild(root);
    this.root = root;
    this.btn = root.querySelector('.sg-dive-btn') as HTMLButtonElement;
    this.hintEl = root.querySelector('.sg-dive-hint') as HTMLDivElement;
    this.hintEl.textContent = Quality.isTouch ? 'Berenang di Sungai — Tekan Naik di tepi' : 'Berenang • Shift: Selam • Spasi: Naik ke tepi';

    const down = (e: Event): void => {
      e.preventDefault();
      e.stopPropagation();
      this.diveHeld = true;
      this.tapT = 0.65;
      this.btn.classList.add('held');
      try {
        const pe = e as PointerEvent;
        (pe.target as Element | null)?.setPointerCapture(pe.pointerId);
      } catch {
        /* capture optional */
      }
    };
    const up = (e: Event): void => {
      e.stopPropagation();
      this.diveHeld = false;
      this.btn.classList.remove('held');
    };
    this.btn.addEventListener('pointerdown', down);
    this.btn.addEventListener('pointerup', up);
    this.btn.addEventListener('pointercancel', up);
    this.btn.addEventListener('lostpointercapture', up);
    for (const ev of ['mousedown', 'touchstart', 'contextmenu'] as const) {
      this.btn.addEventListener(ev, (e) => {
        e.stopPropagation();
        e.preventDefault();
      });
    }

    const onKey = (e: KeyboardEvent): void => {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyC') {
        this.keyDive = e.type === 'keydown';
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);

    ctx.onDispose(() => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      this.restoreJumpBtn();
      this.root.remove();
      rGeo.dispose();
      rMat.dispose();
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

  private showSplash(x: number, y: number, z: number, big = true): void {
    this.ring.position.set(x, y + 0.04, z);
    this.ringY = y + 0.04;
    this.ring.scale.set(0.4, 1, 0.4);
    this.ring.visible = true;
    this.ringT = 0;
    this.ctx.fx.sparkles.burst(x, y + 0.12, z, big ? 16 : 8, big ? 2.4 : 1.5, 0xe8fdff, {
      life: 0.55,
      up: big ? 2.5 : 1.6,
      gravity: 5.5,
    });
  }

  private enter(x: number, z: number, waterY: number): void {
    const pl = this.ctx.player;
    this.swimming = true;
    this.climbing = false;
    this.sx = x;
    this.sz = z;
    this.sy = Math.max(MIN_SY * 0.5, Math.min(0, pl.position.y - FEET_OFFSET - waterY));
    this.vx = pl.velocity.x * 0.65;
    this.vz = pl.velocity.z * 0.65;
    this.vy = Math.max(-2.2, Math.min(0, pl.verticalVelocity * 0.25));
    this.yaw = pl.facing;
    this.swimK = 0.15;
    this.diveK = 0;
    this.lastUnder = false;
    this.snap = true;
    this.hintT = 5.5;
    this.root.classList.add('show');
    this.hintEl.classList.add('show');
    this.setJumpIcon(true);
    this.showSplash(x, waterY, z, true);
    this.ctx.sfx.land(0.45);
  }

  private startClimb(tx: number, tz: number, ty: number, targetYaw: number): void {
    const wy = riverWaterY(this.sz);
    this.swimming = false;
    this.climbing = true;
    this.climb.t = 0;
    this.climb.x0 = this.sx;
    this.climb.z0 = this.sz;
    this.climb.f0 = wy + this.sy - SINK * smooth01(this.swimK);
    this.climb.x1 = tx;
    this.climb.z1 = tz;
    this.climb.y1 = ty;
    this.climb.yaw0 = this.yaw;
    this.climb.yaw1 = targetYaw;
    this.root.classList.remove('show');
    this.hintEl.classList.remove('show');
    this.setJumpIcon(false);
    this.showSplash(this.sx, wy, this.sz, false);
    this.ctx.sfx.jump(false);
  }

  private exitTo(x: number, y: number, z: number, yaw: number): void {
    this.swimming = false;
    this.climbing = false;
    this.reenterT = 0.65;
    this.diveHeld = false;
    this.keyDive = false;
    this.tapT = 0;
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
      this.stepClimb(dt);
      return;
    }

    if (!this.swimming) {
      if (this.reenterT > 0 || pl.flight.isFlying || pl.ride || ctx.dialog.active || this.isBusy()) return;
      const pos = pl.position;
      const feetY = pos.y - FEET_OFFSET;
      const rv = riverSample(pos.x, pos.z);
      if (rv.dist < rv.halfW - 0.12 && feetY <= rv.waterY + 0.04) {
        // Don't trigger while standing on a bridge deck above the river!
        const bDeck = bridgeDeckY(pos.x, pos.z, 0.3);
        if (bDeck !== null && feetY > bDeck - 0.55) return;
        // Also don't trigger while standing on top of a wooden dock deck!
        for (const d of RIVER_DOCKS) {
          if (Math.abs(pos.x - d.x) <= d.length / 2 + 0.2 && Math.abs(pos.z - d.z) <= d.width / 2 + 0.2 && feetY >= d.deckY - 0.3) return;
        }
        this.enter(pos.x, pos.z, rv.waterY);
      }
      return;
    }

    // ---- Active swimming in Sungai Botanica ----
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

    const goDown = ctl && (this.diveHeld || this.keyDive || this.tapT > 0);
    const goUp = ctl && inp.isDown('jump') && !goDown;
    const jumpPressed = ctl && inp.wasPressed('jump') && !goDown;
    if (this.tapT > 0) this.tapT = Math.max(0, this.tapT - dt);

    // Superglen can burst straight into flight from the water by pressing Fly!
    if (ctl && pl.mode === 'superglen' && pl.flight.enabled && inp.wasPressed('flight')) {
      const wy = riverWaterY(this.sz);
      this.showSplash(this.sx, wy, this.sz, true);
      this.exitTo(this.sx, wy + 1.0, this.sz, this.yaw);
      pl.flight.autoLaunch(5.5);
      return;
    }

    this.swimK += Math.max(-dt / BLEND, Math.min(dt / BLEND, 1 - this.swimK));
    const k = smooth01(this.swimK);
    const under = this.sy < -0.28;
    const baseSp = pl.mode === 'superglen' ? SUPER_SWIM_SPEED : GLEN_SWIM_SPEED;
    const sp = baseSp * (under ? UNDER_SCALE : 1) * amt;

    const rv = riverSample(this.sx, this.sz);
    // Gentle downstream drift along the winding river tangent!
    const targetVx = wx * sp + rv.flowX * CURRENT_SPEED;
    const targetVz = wz * sp + rv.flowZ * CURRENT_SPEED;
    const kk = 1 - Math.exp(-dt * (amt > 0 ? 5.2 : 2.8));
    this.vx += (targetVx - this.vx) * kk;
    this.vz += (targetVz - this.vz) * kk;
    // Collide horizontally with solid bridge piers & kinematic boat hulls while swimming (3 shoulder rays so Glen never clips corners!)
    const stepX = this.vx * dt;
    const stepZ = this.vz * dt;
    const stepLen = Math.hypot(stepX, stepZ);
    if (stepLen > 1e-4) {
      const ux = stepX / stepLen;
      const uz = stepZ / stepLen;
      const px = -uz;
      const pz = ux;
      const r = this.probeRay;
      r.origin.y = rv.waterY + this.sy + 0.14;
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

    // Keep inside playable north-south island limits.
    const zLim = CITY.playHalf - 3;
    if (this.sz < -zLim) {
      this.sz = -zLim;
      if (this.vz < 0) this.vz = 0;
    } else if (this.sz > zLim) {
      this.sz = zLim;
      if (this.vz > 0) this.vz = 0;
    }

    // Vertical buoyancy & shallow dive.
    let vyT = 0;
    if (goDown) vyT = -VERT_SPEED;
    else if (goUp) vyT = VERT_SPEED;
    else if (this.sy < -0.04) vyT = 0.85;
    this.vy += (vyT - this.vy) * (1 - Math.exp(-dt * (goDown || goUp ? 6 : 2.5)));
    this.sy += this.vy * dt;
    const surf = Math.sin(this.bobT * 2.2) * 0.018;
    if (this.sy > surf) {
      this.sy = surf;
      if (this.vy > 0) this.vy = 0;
    }
    if (this.sy < MIN_SY) {
      this.sy = MIN_SY;
      if (this.vy < 0) this.vy = 0;
    }

    // Re-sample river geometry at updated position.
    const rv2 = riverSample(this.sx, this.sz);
    const slope = riverSlopeDXDZ(this.sz);
    const invCos = 1 / Math.hypot(1, slope);
    // Outward normal pointing toward the nearest bank (east = +1, west = -1).
    const bankSide = rv2.signed >= 0 ? 1 : -1;
    const bnx = bankSide * invCos;
    const bnz = -bankSide * slope * invCos;

    // 1) Easy exit onto a wooden swimming dock when near it and pushing toward it or pressing Jump!
    if (this.sy > -0.26 && (amt > 0 || goUp)) {
      for (const d of RIVER_DOCKS) {
        const ddx = d.x - this.sx;
        const ddz = d.z - this.sz;
        const dist = Math.hypot(ddx, ddz);
        if (dist < 4.2) {
          const pushToward = (wx * ddx + wz * ddz) / (dist || 1);
          if (pushToward > 0.32 || jumpPressed) {
            this.startClimb(d.x, d.z, d.deckY, Math.atan2(ddx, ddz));
            return;
          }
        }
      }
    }

    // 2) Easy & SAFE exit onto EITHER riverbank! Validates landing clearance against buildings, podiums, and Rapier colliders so Glen is NEVER flung!
    const nearBank = rv2.dist > rv2.halfW - 1.15;
    const pushOut = wx * bnx + wz * bnz;
    if (this.sy > -0.26 && ((nearBank && pushOut > 0.24) || (jumpPressed && rv2.dist > rv2.halfW - 2.8))) {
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
            this.startClimb(tx, tz, ty, Math.atan2(bnx, bnz));
            return;
          }
        }
      }
    }

    // 3) Mid-river Jump press: cheerful upward splash-hop toward nearest bank or forward!
    if (jumpPressed && this.sy > -0.2) {
      this.vy = 1.6;
      this.showSplash(this.sx, rv2.waterY, this.sz, false);
      this.ctx.sfx.land(0.25);
    }

    // Soft containment inside river channel walls (prevents clipping underwater into steep banks).
    const maxLat = rv2.halfW - 0.35;
    if (rv2.dist > maxLat) {
      const excess = rv2.dist - maxLat;
      this.sx -= bnx * excess;
      this.sz -= bnz * excess;
    }

    // Smooth yaw facing swim velocity.
    const hs = Math.hypot(this.vx, this.vz);
    if (hs > 0.45) {
      const want = Math.atan2(this.vx, this.vz);
      let d = want - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * (1 - Math.exp(-dt * 9));
    }

    const diveT = this.sy < -0.28 && (this.vy < -0.35 || hs < 0.5) ? 1 : 0;
    this.diveK += (diveT - this.diveK) * (1 - Math.exp(-dt * 6));
    this.clock += dt * (0.35 + 0.78 * Math.min(1, hs / baseSp)) * (under ? 0.8 : 1.05);
    const roll = Math.sin(this.clock * Math.PI * 2 + 0.6) * 0.18;

    const wy = riverWaterY(this.sz);
    pl.setExternalPose(this.sx, wy + this.sy - SINK * k, this.sz, this.yaw, hs, true, this.vy, 0, this.snap, false, 0);
    pl.setExternalSwim(k, this.diveK, this.clock, roll);
    this.snap = false;

    // Arm-stroke spray & underwater bubbles.
    const fx = ctx.fx.sparkles;
    if (!under && k > 0.6) {
      const idx = Math.floor(this.clock * 2);
      if (idx !== this.armIdx) {
        this.armIdx = idx;
        if (hs > 0.45) {
          const side = idx % 2 === 0 ? -0.28 : 0.28;
          fx.burst(
            this.sx + Math.sin(this.yaw) * 0.7 + Math.cos(this.yaw) * side,
            wy + 0.08,
            this.sz + Math.cos(this.yaw) * 0.7 - Math.sin(this.yaw) * side,
            4,
            1.1,
            0xf2feff,
            { life: 0.4, up: 1.4, gravity: 4 },
          );
        }
      }
    }
    this.bubbleT -= dt;
    if (under && this.bubbleT <= 0) {
      this.bubbleT = 0.26 + Math.random() * 0.2;
      fx.burst(this.sx + Math.sin(this.yaw) * 0.45, wy + this.sy + 0.35, this.sz + Math.cos(this.yaw) * 0.45, 2, 0.36, 0xc5f6fa, {
        life: 0.85,
        up: 1.4,
        gravity: -1.8,
      });
    }
    if (under !== this.lastUnder) {
      this.lastUnder = under;
      fx.burst(this.sx, wy + 0.1, this.sz, under ? 12 : 16, under ? 1.8 : 2.4, 0xe8fdff, {
        life: 0.5,
        up: under ? 1.6 : 2.2,
        gravity: 5,
      });
      if (!under) ctx.sfx.land(0.3);
    }
  }

  /** Check that (tx, ty, tz) is open dry ground free of buildings, tower podiums, piers, fences, or walls. */
  private isClimbSpotClear(tx: number, tz: number, ty: number): boolean {
    if (Math.abs(tx) > CITY.playHalf - 3 || Math.abs(tz) > CITY.playHalf - 3) return false;
    for (const b of CITY_LAYOUT.buildings) {
      const hw = (b.kind === 'tower' ? Math.max(b.w, 12.6) : b.w) / 2 + 1.1;
      const hd = (b.kind === 'tower' ? Math.max(b.d, 12.6) : b.d) / 2 + 1.1;
      if (Math.abs(tx - b.x) < hw && Math.abs(tz - b.z) < hd) return false;
    }
    const world = this.ctx.physics.world;
    const plCol = this.ctx.player.collider;
    const r = this.probeRay;
    // Verify no solid roof/podium sits right above target groundY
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
    // Check 4 cardinal directions at waist & chest height so Glen's capsule never overlaps a wall/pier/fence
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

  private stepClimb(dt: number): void {
    const c = this.climb;
    c.t += dt;
    const u = Math.min(1, c.t / CLIMB_TIME);
    const e = u * u * (3 - 2 * u);
    this.swimK = Math.max(0, this.swimK - dt / BLEND);
    const k = smooth01(this.swimK);
    this.sx = c.x0 + (c.x1 - c.x0) * e;
    this.sz = c.z0 + (c.z1 - c.z0) * e;
    const feet = c.f0 + (c.y1 - c.f0) * e + Math.sin(Math.PI * e) * 0.65;
    let d = c.yaw1 - c.yaw0;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw = c.yaw0 + d * e;
    this.diveK += (0 - this.diveK) * (1 - Math.exp(-dt * 6));
    this.clock += dt * 0.5;
    this.ctx.player.setExternalPose(this.sx, feet, this.sz, this.yaw, 1.2 * (1 - e), u < 0.92, 0, 0, false, false, 0);
    this.ctx.player.setExternalSwim(k, this.diveK, this.clock, 0);
    if (u >= 1) this.exitTo(c.x1, c.y1, c.z1, c.yaw1);
  }

  update(dt: number): void {
    if (this.ringT <= 1) {
      this.ringT += dt / 0.85;
      const u = Math.min(1, this.ringT);
      const sc = 0.4 + u * 2.4;
      this.ring.position.y = this.ringY;
      this.ring.scale.set(sc, 1, sc);
      (this.ring.material as THREE.MeshBasicMaterial).opacity = 0.72 * (1 - u);
      if (u >= 1) this.ring.visible = false;
    }
  }
}
