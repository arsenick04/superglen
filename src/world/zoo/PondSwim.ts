import * as THREE from 'three';
import { Quality } from '../../core/Quality';
import type { LevelContext } from '../Level';
import { ICON_DOWN, ICON_UP } from '../minigames/beach/BeachDive';
import '../minigames/beach/beach.css';

/**
 * Swimming in the zoo pond (Hiu Biru's pond), built on the same player pose as the beach swim (BeachDive): the body lies down into the
 * prone freestyle pose (`Player.setExternalPose` + `setExternalSwim`, same SINK / BLEND / button look and CSS), "Naik" (jump) goes up and
 * "Selam" (touch button, Shift or C) dives a little. The pond is 1.5 m deep and the water is clear, so the dive is shallow.
 *
 * Getting in is a real movement: off the dock edge (walking or jumping) the player FALLS (the pond has no floor collider; a safety floor
 * sits far below), on contact with the water there is a splash and a ripple, the fall carries on and the body lies down over BLEND seconds.
 * Getting out: swim to the dock (or any bank) and push toward it (or press "Naik"): a short hop that stands the body up again.
 */
export const POND = { x0: -11.5, x1: 11.5, z0: -32.5, z1: -20.1, surface: 0.06, bed: -1.5 } as const;
/** The dock deck (top 0.34 m). */
const DOCK = { hx: 1.6, z0: -24.5, z1: -19.0, top: 0.34 } as const;

const SURFACE_SPEED = 3.4;
const UNDER_SPEED = 3.0;
const VERT_SPEED = 2.2;
const SINK = 0.32; // prone body: feet this far below the "surface" height (same as the beach)
const BLEND = 0.5;
const FEET_OFFSET = 0.57;
const MIN_SY = -0.55; // shallow dive
const CLIMB_TIME = 0.55;
const smooth01 = (v: number): number => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};

export class PondSwim {
  swimming = false;
  /** Swimmer state (world metres; sy = body height: 0 = floating on the surface). */
  sx = 0;
  sy = 0;
  sz = 0;
  yaw = 0;
  /** Hold-dive forced by tests: true / false / null (real input). */
  forced: boolean | null = null;
  climbing = false;
  /** Times the child got into / out of the water (tests). */
  entered = 0;
  exited = 0;

  private vx = 0;
  private vy = 0;
  private vz = 0;
  private swimK = 0;
  private diveK = 0;
  private clock = 0;
  private bobT = 0;
  private armIdx = 0;
  private bubbleT = 0;
  private deepT = 0;
  private pulseUp = false;
  private warm = 0;
  private snap = false;
  private diveHeld = false;
  private keyDive = false;
  private tapT = 0;
  private hintT = 0;
  private iconT = 0;
  private lastUnder = false;
  private readonly climb = { t: 0, x0: 0, z0: 0, f0: 0, x1: 0, z1: 0, y1: 0, yaw0: 0, yaw1: 0 };
  private readonly root: HTMLDivElement;
  private readonly btn: HTMLButtonElement;
  private readonly hintEl: HTMLDivElement;
  private jumpOrig: { el: HTMLElement; html: string; bg: string } | null = null;
  private readonly ring: THREE.Mesh;
  private ringT = 9;

  constructor(
    private readonly ctx: LevelContext,
    private readonly isBusy: () => boolean,
    disposables: { dispose(): void }[],
  ) {
    const rGeo = new THREE.RingGeometry(0.3, 0.46, 28);
    rGeo.rotateX(-Math.PI / 2);
    const rMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    disposables.push(rGeo, rMat);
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
    this.hintEl.textContent = 'Shift = Selam  •  Spasi = Naik';
    const down = (e: Event): void => {
      e.preventDefault();
      e.stopPropagation();
      this.diveHeld = true;
      this.tapT = 0.7;
      this.btn.classList.add('held');
      try {
        const pe = e as PointerEvent;
        (pe.target as Element | null)?.setPointerCapture(pe.pointerId);
      } catch {
        /* capture is optional */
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
    for (const ev of ['mousedown', 'touchstart', 'contextmenu'] as const) this.btn.addEventListener(ev, (e) => { e.stopPropagation(); e.preventDefault(); });
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    ctx.onDispose(() => this.dispose());
  }


  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyC') {
      this.keyDive = true;
      if (this.swimming) e.preventDefault();
    }
  };
  private readonly onKeyUp = (e: KeyboardEvent): void => {
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyC') this.keyDive = false;
  };
  private readonly onBlur = (): void => {
    this.keyDive = false;
    this.diveHeld = false;
    this.btn.classList.remove('held');
  };

  private setPulseUp(on: boolean): void {
    if (on === this.pulseUp) return;
    this.pulseUp = on;
    this.ctx.game.pulseButton('jump', on);
  }

  private dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.body.classList.remove('sg-diving');
    this.deepT = 0;
    this.setPulseUp(false);
    this.restoreJumpIcon();
    if (this.swimming) {
      this.swimming = false;
      this.ctx.player.clearExternalPose(); // the next level must not inherit the prone swim pose
    }
    this.root.remove();
  }

  /** Real-time position of the swimmer for the mini-game and the shark escort. */
  get surfaceY(): number {
    return POND.surface;
  }

  fixedUpdate(dt: number): void {
    this.warm++;
    if (!this.swimming) {
      if (this.warm > 8) this.checkEnter();
      if (!this.swimming) return;
    }
    const p = this.ctx.player.position;
    if (!this.snap && (Math.abs(p.x - this.sx) > 0.6 || Math.abs(p.z - this.sz) > 0.6)) {
      this.abort(); // someone else moved the player (travel, respawn): let go quietly
      return;
    }
    this.step(dt);
  }

  private checkEnter(): void {
    const ctx = this.ctx;
    const p = ctx.player;
    if (this.isBusy() || p.flying) return;
    const x = p.position.x;
    const z = p.position.z;
    if (x < POND.x0 - 1 || x > POND.x1 + 1 || z < POND.z0 - 1 || z > DOCK.z1) return;
    const feetY = p.position.y - FEET_OFFSET;
    if ((!p.grounded && feetY < 0.12) || feetY < -0.4) this.enter(x, z, feetY, p.verticalVelocity); // the second case: put down on the safety floor (a teleport)
  }

  private enter(x: number, z: number, feetY: number, vy: number): void {
    const ctx = this.ctx;
    const p = ctx.player;
    this.swimming = true;
    this.climbing = false;
    this.sx = Math.max(POND.x0 - 0.5, Math.min(POND.x1 + 0.5, x));
    this.sz = Math.max(POND.z0 - 0.5, Math.min(POND.z1 + 0.6, z));
    this.sy = Math.max(feetY, MIN_SY);
    this.vx = p.velocity.x;
    this.vz = p.velocity.z;
    this.vy = Math.max(-6, Math.min(0, vy)) * 0.4;
    this.yaw = p.facing;
    this.swimK = 0;
    this.diveK = 0;
    this.snap = false;
    this.entered++;
    this.splash(this.sx, this.sz, 1 + Math.min(1, -vy / 6));
    ctx.game.setSkills({ laser: false, shield: false, fly: false });
    ctx.game.setTransformAllowed(false);
    document.body.classList.add('sg-diving');
    this.root.classList.add('on');
    this.hintT = Quality.isTouch ? 0 : 7;
    this.hintEl.classList.toggle('show', this.hintT > 0);
    this.iconT = 0;
    this.publishInfo();
  }

  /** Leave swim mode without placing the player anywhere (someone else already did). */
  private abort(): void {
    this.swimming = false;
    this.climbing = false;
    this.swimK = 0;
    this.ctx.player.clearExternalPose();
    this.release();
  }

  private exitTo(x: number, y: number, z: number, yaw: number): void {
    this.swimming = false;
    this.climbing = false;
    this.swimK = 0;
    this.exited++;
    this.ctx.player.clearExternalPose();
    this.ctx.player.placeAt(x, y, z, yaw);
    this.release();
  }

  private release(): void {
    const ctx = this.ctx;
    this.deepT = 0;
    this.setPulseUp(false);
    this.restoreJumpIcon();
    ctx.game.setSkills({ laser: true, shield: true, fly: true });
    ctx.game.setTransformAllowed(true);
    document.body.classList.remove('sg-diving');
    this.root.classList.remove('on');
    this.hintEl.classList.remove('show');
    this.diveHeld = false;
    this.btn.classList.remove('held');
    this.publishInfo();
  }

  /** Test helper: put the walking player on the dock tip, or move the swimmer. */
  warp(x: number, y: number, z: number): void {
    this.sx = x;
    this.sy = y;
    this.sz = z;
    this.vx = this.vy = this.vz = 0;
    this.snap = true;
  }

  private splash(x: number, z: number, big: number): void {
    const y = POND.surface + 0.04;
    this.ctx.fx.sparkles.burst(x, y, z, Math.round(18 * big), 2.2 * big, 0xe8fdff, { life: 0.6, up: 2.4 * big, gravity: 5 });
    this.ctx.sfx.land(Math.min(1, 0.35 * big));
    this.ringT = 0;
    this.ring.position.set(x, y, z);
    this.ring.scale.setScalar(0.35 * big);
    this.ring.visible = true;
  }

  private startClimb(x1: number, z1: number, y1: number, yaw1: number): void {
    const c = this.climb;
    c.t = 0;
    c.x0 = this.sx;
    c.z0 = this.sz;
    c.f0 = this.sy - SINK * smooth01(this.swimK);
    c.x1 = x1;
    c.z1 = z1;
    c.y1 = y1;
    c.yaw0 = this.yaw;
    c.yaw1 = yaw1;
    this.climbing = true;
    this.deepT = 0;
    this.setPulseUp(false);
    this.vx = this.vy = this.vz = 0;
    this.ctx.sfx.land(0.25);
    this.splash(this.sx, this.sz, 0.8);
  }

  private step(dt: number): void {
    const ctx = this.ctx;
    const inp = ctx.input;
    const ctl = ctx.game.controlsEnabled;
    this.bobT += dt;
    const pl = ctx.player;
    if (this.climbing) {
      this.stepClimb(dt);
      return;
    }

    let mx = ctl ? inp.move.x : 0;
    let my = ctl ? inp.move.y : 0;
    const len = Math.hypot(mx, my);
    if (len < 0.12) {
      mx = 0;
      my = 0;
    }
    let wx = 0;
    let wz = 0;
    let amt = 0;
    if (len >= 0.12) {
      const cy = ctx.cameraRig.steeringYaw;
      const sn = Math.sin(cy);
      const cs = Math.cos(cy);
      const dx = mx / len;
      const dy = my / len;
      wx = dx * cs - dy * sn;
      wz = -dx * sn - dy * cs;
      amt = 0.45 + 0.55 * Math.min(1, len / 0.8);
    }
    const goDown = ctl && (this.forced ?? (this.diveHeld || this.keyDive || this.tapT > 0));
    const goUp = ctl && inp.isDown('jump') && !goDown;
    if (this.tapT > 0) this.tapT = Math.max(0, this.tapT - dt);

    this.swimK += Math.max(-dt / BLEND, Math.min(dt / BLEND, 1 - this.swimK));
    const k = smooth01(this.swimK);
    const under = this.sy < -0.3;
    const sp = (under ? UNDER_SPEED : SURFACE_SPEED) * amt;
    const kk = 1 - Math.exp(-dt * (amt > 0 ? 5 : 3));
    this.vx += (wx * sp - this.vx) * kk;
    this.vz += (wz * sp - this.vz) * kk;
    this.sx += this.vx * dt;
    this.sz += this.vz * dt;

    // Walls of the pond (soft) and the dock (the swimmer goes around it).
    const m = 0.6;
    if (this.sx > POND.x1 - m) this.vx -= (this.sx - (POND.x1 - m)) * 6 * dt;
    if (this.sx < POND.x0 + m) this.vx += (POND.x0 + m - this.sx) * 6 * dt;
    if (this.sz < POND.z0 + m) this.vz += (POND.z0 + m - this.sz) * 6 * dt;
    if (this.sz > POND.z1 - m) this.vz -= (this.sz - (POND.z1 - m)) * 6 * dt;
    this.sx = Math.min(POND.x1 + 0.2, Math.max(POND.x0 - 0.2, this.sx));
    this.sz = Math.min(POND.z1 + 0.2, Math.max(POND.z0 - 0.2, this.sz));
    const DX = DOCK.hx + 0.5;
    if (Math.abs(this.sx) < DX && this.sz > DOCK.z0 - 0.5) {
      // Inside the dock footprint: out through the nearest side or the end.
      const toEnd = this.sz - (DOCK.z0 - 0.5);
      const toSide = DX - Math.abs(this.sx);
      if (toSide < toEnd) this.sx = this.sx < 0 ? -DX : DX;
      else this.sz = DOCK.z0 - 0.5;
    }

    let vyT = 0;
    if (goDown) vyT = -VERT_SPEED;
    else if (goUp) vyT = VERT_SPEED;
    else if (this.sy < -0.05) vyT = 0.8;
    this.vy += (vyT - this.vy) * (1 - Math.exp(-dt * (goDown || goUp ? 6 : 2.4)));
    this.sy += this.vy * dt;
    const surf = Math.sin(this.bobT * 2.1) * 0.015;
    if (this.sy > surf) {
      this.sy = surf;
      if (this.vy > 0) this.vy = 0;
    }
    if (this.sy < MIN_SY) {
      this.sy = MIN_SY;
      if (this.vy < 0) this.vy = 0;
    }

    // Getting out: at the dock, or at any bank. Push toward it (or press "Naik").
    if (this.sy > -0.25 && (amt > 0 || goUp)) {
      const ax = Math.abs(this.sx);
      const ex = Math.max(0, ax - DOCK.hx);
      const ez = this.sz < DOCK.z0 ? DOCK.z0 - this.sz : 0;
      if (Math.hypot(ex, ez) < 1.3 && this.sz > DOCK.z0 - 1.4) {
        const cx = Math.max(-0.9, Math.min(0.9, this.sx));
        const cz = Math.max(DOCK.z0 + 0.6, Math.min(DOCK.z1 - 0.6, this.sz));
        const ddx = cx - this.sx;
        const ddz = cz - this.sz;
        const dl = Math.hypot(ddx, ddz) || 1;
        if ((wx * ddx + wz * ddz) / dl > 0.3 || goUp) {
          this.startClimb(cx, cz, DOCK.top, Math.atan2(ddx / dl, ddz / dl));
          return;
        }
      }
      const out = goUp ? 0.2 : 0.3;
      if (this.sx > POND.x1 - 0.9 && wx > out) return this.startClimb(POND.x1 + 2.2, this.sz, 0, Math.PI / 2);
      if (this.sx < POND.x0 + 0.9 && wx < -out) return this.startClimb(POND.x0 - 2.2, this.sz, 0, -Math.PI / 2);
      if (this.sz < POND.z0 + 0.9 && wz < -out) return this.startClimb(this.sx, POND.z0 - 2.2, 0, Math.PI);
      if (this.sz > POND.z1 - 0.9 && wz > out && ax > DX + 0.6) return this.startClimb(this.sx, POND.z1 + 2.0, 0, 0);
    }

    const hs = Math.hypot(this.vx, this.vz);
    if (hs > 0.5) {
      const want = Math.atan2(this.vx, this.vz);
      let d = want - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * (1 - Math.exp(-dt * 9));
    }
    const diveT = this.sy < -0.3 && (this.vy < -0.4 || hs < 0.6) ? 1 : 0;
    this.diveK += (diveT - this.diveK) * (1 - Math.exp(-dt * 6));
    this.clock += dt * (0.35 + 0.75 * Math.min(1, hs / SURFACE_SPEED)) * (under ? 0.8 : 1.05);
    const roll = Math.sin(this.clock * Math.PI * 2 + 0.6) * 0.18;
    // `sy` is relative to the water surface.
    pl.setExternalPose(this.sx, POND.surface + this.sy - SINK * k, this.sz, this.yaw, hs, true, this.vy, 0, this.snap, false, 0);
    pl.setExternalSwim(k, this.diveK, this.clock, roll);
    this.snap = false;

    const fx = ctx.fx.sparkles;
    if (!under && k > 0.6) {
      const idx = Math.floor(this.clock * 2);
      if (idx !== this.armIdx) {
        this.armIdx = idx;
        if (hs > 0.4) {
          const side = idx % 2 === 0 ? -0.28 : 0.28;
          fx.burst(this.sx + Math.sin(this.yaw) * 0.7 + Math.cos(this.yaw) * side, POND.surface + 0.08, this.sz + Math.cos(this.yaw) * 0.7 - Math.sin(this.yaw) * side, 4, 1.1, 0xf2feff, { life: 0.4, up: 1.4, gravity: 4 });
        }
      }
    }
    this.bubbleT -= dt;
    if (under && this.bubbleT <= 0) {
      this.bubbleT = 0.28 + Math.random() * 0.22;
      fx.burst(this.sx + Math.sin(this.yaw) * 0.45, POND.surface + this.sy + 0.35, this.sz + Math.cos(this.yaw) * 0.45, 2, 0.38, 0xc5f6fa, { life: 0.9, up: 1.4, gravity: -1.8 });
    }
    if (this.sy < -0.35) this.deepT += dt;
    else this.deepT = 0;
    this.setPulseUp(this.deepT > 6);
    if (under !== this.lastUnder) {
      this.lastUnder = under;
      fx.burst(this.sx, POND.surface + 0.1, this.sz, under ? 14 : 18, under ? 2 : 2.6, 0xe8fdff, { life: 0.55, up: under ? 1.8 : 2.4, gravity: 5 });
      if (!under) ctx.sfx.land(0.3);
    }
  }

  /** Climbing out: a short hop from the water onto the deck / bank while the body stands up. */
  private stepClimb(dt: number): void {
    const c = this.climb;
    c.t += dt;
    const u = Math.min(1, c.t / CLIMB_TIME);
    const e = u * u * (3 - 2 * u);
    this.swimK = Math.max(0, this.swimK - dt / BLEND);
    const k = smooth01(this.swimK);
    this.sx = c.x0 + (c.x1 - c.x0) * e;
    this.sz = c.z0 + (c.z1 - c.z0) * e;
    const feet = POND.surface + c.f0 + (c.y1 - POND.surface - c.f0) * e + Math.sin(Math.PI * e) * 0.5;
    let d = c.yaw1 - c.yaw0;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw = c.yaw0 + d * e;
    this.diveK += (0 - this.diveK) * (1 - Math.exp(-dt * 6));
    this.clock += dt * 0.6;
    this.sy = feet - POND.surface;
    this.ctx.player.setExternalPose(this.sx, feet, this.sz, this.yaw, 1.2 * (1 - e), u < 0.92, 0, 0, false, false, 0);
    this.ctx.player.setExternalSwim(k, this.diveK, this.clock, 0);
    if (u >= 1) this.exitTo(c.x1, c.y1, c.z1, c.yaw1);
  }

  update(dt: number): void {
    if (this.ringT <= 1) {
      this.ringT += dt / 0.9;
      const u = Math.min(1, this.ringT);
      const sc = 0.35 + u * 2.3;
      this.ring.scale.set(sc, 1, sc);
      (this.ring.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - u);
      if (u >= 1) this.ring.visible = false;
    }
    if (this.swimming) {
      this.positionButton();
      this.iconT -= dt;
      if (this.iconT <= 0) {
        this.iconT = 0.3;
        this.swapJumpIcon();
      }
      if (this.hintT > 0) {
        this.hintT -= dt;
        if (this.hintT <= 0) this.hintEl.classList.remove('show');
      }
    }
  }

  /** The Selam button is as big as the jump ("Naik") button and sits next to it on the same line. */
  private positionButton(): void {
    const jump = document.querySelector('.tc-button[data-action="jump"]') as HTMLElement | null;
    const b = this.btn.style;
    if (jump) {
      const r = jump.getBoundingClientRect();
      if (r.width > 0) {
        b.width = b.height = `${Math.round(r.width)}px`;
        b.right = `${Math.round(window.innerWidth - r.left + 10)}px`;
        b.bottom = `${Math.round(window.innerHeight - r.bottom)}px`;
        return;
      }
    }
    b.width = b.height = '104px';
    b.right = '140px';
    b.bottom = '24px';
  }

  private swapJumpIcon(): void {
    const v = document.querySelector('.tc-button[data-action="jump"] .tc-button-visual') as HTMLElement | null;
    if (v && v.dataset.sgUp !== '1') {
      this.jumpOrig = { el: v, html: v.innerHTML, bg: v.style.background };
      v.dataset.sgUp = '1';
      v.innerHTML = ICON_UP;
      v.style.background = '#0ea5e9';
    }
  }

  private restoreJumpIcon(): void {
    const o = this.jumpOrig;
    this.jumpOrig = null;
    if (o && o.el.dataset.sgUp === '1') {
      o.el.innerHTML = o.html;
      o.el.style.background = o.bg;
      delete o.el.dataset.sgUp;
    }
  }

  private publishInfo(): void {
    const di = this.ctx.game.debugInfo;
    di.swim = this.swimming ? 'swim' : 'walk';
  }
}
