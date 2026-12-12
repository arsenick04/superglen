import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { Quality } from '../../core/Quality';
import type { LevelContext } from '../Level';
import { ICON_DOWN, ICON_UP } from '../minigames/beach/BeachDive';
import '../minigames/beach/beach.css';
import { CITY_LAYOUT } from './CityData';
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
import { NORTH_FENCE_Z, SWIM_BUOY_COAST_DIST } from './IslandScenery';

const GLEN_SWIM_SPEED = 3.8;
const SUPER_SWIM_SPEED = 4.9;
const UNDER_SWIM_SPEED = 3.4;
const DIVE_VERT_SPEED = 2.25;
const CURRENT_SPEED = 0.45; // gentle, fun downstream flow inside the river
const BLEND = 0.42;
const FEET_OFFSET = 0.55;
const WADE_OUT_TIME = 0.56;
/**
 * True half-submerged floating depth relative to Player.ts (`spinGroup.worldY = feetY + 0.57`):
 *   - `SINK_IDLE = 0.61` -> `spinGroup.worldY = waterY - 0.04`: horizontal buoyant float with head, shoulders & upper back above water while chest, belly & kicking legs stay underwater!
 *   - `SINK_SWIM = 0.58` -> `spinGroup.worldY = waterY - 0.01`: classic horizontal freestyle gliding right on the waterline!
 *   - `SINK_UNDER = 0.57` -> `spinGroup.worldY = waterY + this.sy` while diving underwater.
 */
const SINK_IDLE = 0.61;
const SINK_SWIM = 0.58;
const SINK_UNDER = 0.57;
/** Stop swimming cleanly right inside the visible red-and-white coastal buoy rope (`SWIM_BUOY_COAST_DIST = 17.5`) and North river log boom (`NORTH_FENCE_Z = -138.5`). */
const SWIM_MAX_COAST_DIST = SWIM_BUOY_COAST_DIST - 1.15;
const RIVER_NORTH_LIMIT = NORTH_FENCE_Z + 1.3;
const HARD_EDGE = 181;

function inCoastalOcean(x: number, z: number): boolean {
  if (mountainRimWeight(x, z) >= 0.34) return false;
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

/** Ultra-soft feathered underwater caustic shadow (delicate diffused tint, never a harsh circular blob!). */
function makeSoftShadowTexture(): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d')!;
  const half = size / 2;
  const grad = g.createRadialGradient(half, half, 1, half, half, half);
  grad.addColorStop(0.0, 'rgba(6, 48, 68, 0.24)');
  grad.addColorStop(0.35, 'rgba(8, 58, 80, 0.12)');
  grad.addColorStop(0.70, 'rgba(10, 68, 92, 0.03)');
  grad.addColorStop(1.0, 'rgba(10, 68, 92, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft feathered concentric water ripple texture (replaces flat white geometric hoops!). */
function makeSoftRippleTexture(): THREE.CanvasTexture {
  const size = 96;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d')!;
  const half = size / 2;
  const grad = g.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(235, 252, 255, 0.0)');
  grad.addColorStop(0.34, 'rgba(235, 252, 255, 0.0)');
  grad.addColorStop(0.46, 'rgba(225, 250, 255, 0.22)');
  grad.addColorStop(0.56, 'rgba(235, 252, 255, 0.04)');
  grad.addColorStop(0.68, 'rgba(244, 254, 255, 0.56)');
  grad.addColorStop(0.76, 'rgba(255, 255, 255, 0.72)');
  grad.addColorStop(0.84, 'rgba(232, 251, 255, 0.26)');
  grad.addColorStop(0.95, 'rgba(220, 248, 255, 0.04)');
  grad.addColorStop(1.0, 'rgba(220, 248, 255, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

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
 * Natural surface swimming (Sungai Botanica + coastal ocean) AND coastal ocean diving around Pulau Botanica:
 *   - Sungai Botanica: gentle surface swimming with natural bank/dock walk-out.
 *   - Coastal Ocean (West/South/East beaches inside the red-and-white swim buoys): surface swimming PLUS full underwater diving
 *     (Shift / C or cyan `Selam` touch button to dive down among colorful corals & seagrass, Space / `Naik` to ascend, gentle buoyancy!).
 *   - Soft feathered radial underwater shadow + soft feathered concentric ripples + underwater air bubbles + turquoise underwater fog.
 *   - Zero invisible walls: ocean containment aligns directly to the visible red-and-white swim buoy safety rope (`SWIM_BUOY_COAST_DIST`).
 */
export class RiverSwim {
  swimming = false;
  climbing = false;
  underwater = false;
  inSea = false;
  sx = 0;
  sy = 0; // vertical offset relative to waterY (0 = surface, negative = underwater diving depth)
  sz = 0;
  yaw = 0;

  private vx = 0;
  private vy = 0;
  private vz = 0;
  private swimK = 0;
  private moveK = 0; // 0 = upright treading water, 1 = forward half-submerged swimming
  private underK = 0; // 0 = surface posture, 1 = streamlined underwater diving posture
  private diveTilt = 0; // pitch tilt while diving down
  private camBlend = 0;
  private clock = 0;
  private bobT = 0;
  private armIdx = 0;
  private kickIdx = 0;
  private rippleT = 0;
  private bubbleT = 0;
  private reenterT = 0;
  private snap = false;
  private hintT = 0;
  private lastSubmerged = false;
  private lastHintSea = false;
  private diveHeld = false;
  private keyDive = false;
  private readonly wade = { t: 0, x0: 0, z0: 0, f0: 0, x1: 0, z1: 0, y1: 0, yaw0: 0, yaw1: 0 };

  private readonly root: HTMLDivElement;
  private readonly uwEl: HTMLDivElement;
  private readonly btn: HTMLButtonElement;
  private readonly hintEl: HTMLDivElement;
  private jumpOrig: { el: HTMLElement; html: string; bg: string } | null = null;
  private readonly ripples: RippleSlot[] = [];
  private nextRipple = 0;
  private readonly swimShadow: THREE.Mesh;
  private readonly swimShadowMat: THREE.MeshBasicMaterial;
  private readonly probeRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 });

  // Underwater atmosphere state (reused objects -> zero per-frame allocations)
  private aboveFog: THREE.Fog | THREE.FogExp2 | null = null;
  private aboveBg: THREE.Scene['background'] = null;
  private readonly uwFog = new THREE.Fog(0x21a0c9, 0.8, 44);
  private readonly uwBg = new THREE.Color(0x21a0c9);
  private readonly fwd = new THREE.Vector3();
  private readonly lookT = new THREE.Vector3();
  private readonly tmpV = new THREE.Vector3();

  constructor(
    private readonly ctx: LevelContext,
    private readonly isBusy: () => boolean,
  ) {
    // Pool of 6 reusable soft feathered concentric water ripples right on the water surface!
    const rTex = makeSoftRippleTexture();
    const rGeo = new THREE.PlaneGeometry(1.45, 1.45);
    rGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: rTex,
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
      this.ripples.push({ mesh, mat, t: 9, dur: 1, baseScale: 0.45, maxScale: 2.1, maxAlpha: 0.58 });
    }

    // Ultra-soft radial-gradient underwater shadow beneath Glen (blends smoothly with clear turquoise water!)
    const shTex = makeSoftShadowTexture();
    const shGeo = new THREE.PlaneGeometry(1.55, 1.85);
    shGeo.rotateX(-Math.PI / 2);
    this.swimShadowMat = new THREE.MeshBasicMaterial({
      map: shTex,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    this.swimShadow = new THREE.Mesh(shGeo, this.swimShadowMat);
    this.swimShadow.visible = false;
    this.swimShadow.renderOrder = 1; // renders UNDER translucent river & coastal ocean water surfaces (renderOrder=2)!
    ctx.root.add(this.swimShadow);

    const root = document.createElement('div');
    root.className = Quality.isTouch ? 'sg-dive touch' : 'sg-dive';
    root.innerHTML =
      '<div class="sg-dive-uw"></div>' +
      `<button type="button" class="sg-dive-btn" aria-label="Selam"><span class="tc-button-visual" style="background:#0ea5e9">${ICON_DOWN}</span></button>` +
      '<div class="sg-dive-hint"></div>';
    ctx.ui.appendChild(root);
    this.root = root;
    this.uwEl = root.querySelector('.sg-dive-uw') as HTMLDivElement;
    this.btn = root.querySelector('.sg-dive-btn') as HTMLButtonElement;
    this.hintEl = root.querySelector('.sg-dive-hint') as HTMLDivElement;
    this.btn.style.display = 'none';

    const onDown = (e: Event): void => {
      e.preventDefault();
      e.stopPropagation();
      this.diveHeld = true;
      this.btn.classList.add('held');
      try {
        const pe = e as PointerEvent;
        if (pe.target) (pe.target as Element).setPointerCapture(pe.pointerId);
      } catch {
        /* pointer capture optional */
      }
    };
    const onUp = (e: Event): void => {
      e.stopPropagation();
      this.diveHeld = false;
      this.btn.classList.remove('held');
    };
    this.btn.addEventListener('pointerdown', onDown);
    this.btn.addEventListener('pointerup', onUp);
    this.btn.addEventListener('pointercancel', onUp);
    this.btn.addEventListener('lostpointercapture', onUp);
    for (const ev of ['mousedown', 'touchstart', 'contextmenu'] as const) {
      this.btn.addEventListener(ev, (e) => {
        e.stopPropagation();
        e.preventDefault();
      });
    }
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);

    ctx.onDispose(() => {
      window.removeEventListener('keydown', this.onKeyDown);
      window.removeEventListener('keyup', this.onKeyUp);
      window.removeEventListener('blur', this.onBlur);
      this.setUnderwaterLook(false);
      this.restoreJumpBtn();
      this.setDiveVisible(false);
      this.root.remove();
      rGeo.dispose();
      rTex.dispose();
      for (const rp of this.ripples) {
        ctx.root.remove(rp.mesh);
        rp.mat.dispose();
      }
      ctx.root.remove(this.swimShadow);
      shGeo.dispose();
      shTex.dispose();
      this.swimShadowMat.dispose();
      if (this.swimming || this.climbing) ctx.player.clearExternalPose();
    });
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyC') {
      this.keyDive = true;
      if (this.swimming && this.inSea) e.preventDefault();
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

  private setDiveVisible(show: boolean): void {
    const display = show ? 'flex' : 'none';
    if (this.btn.style.display === display) return;
    this.btn.style.display = display;
    document.documentElement.classList.toggle('coastal-dive', show);
  }

  private positionDiveButton(): void {
    if (!Quality.isTouch) return;
    const show = this.swimming && this.inSea;
    this.setDiveVisible(show);
    if (!show) return;
    const b = this.btn.style;
    const slot = document.querySelector('.tc-button[data-action="interact"]')?.getBoundingClientRect();
    if (slot && slot.width > 0) {
      b.width = b.height = `${slot.width}px`;
      b.right = `${window.innerWidth - slot.right}px`;
      b.bottom = `${window.innerHeight - slot.bottom}px`;
      return;
    }
    const jump = document.querySelector('.tc-button[data-action="jump"]') as HTMLElement | null;
    if (jump) {
      const r = jump.getBoundingClientRect();
      if (r.width > 0) {
        const size = Math.round(r.width);
        b.width = b.height = `${size}px`;
        b.right = `${Math.round(window.innerWidth - r.left + 8)}px`;
        b.bottom = `${Math.round(window.innerHeight - r.bottom)}px`;
        return;
      }
    }
    b.width = b.height = '68px';
    b.right = '94px';
    b.bottom = '16px';
  }

  private setUnderwaterLook(on: boolean): void {
    if (on === this.underwater) return;
    this.underwater = on;
    const scene = this.ctx.scene;
    this.uwEl.classList.toggle('on', on);
    if (on) {
      this.aboveFog = scene.fog;
      this.aboveBg = scene.background;
      scene.fog = this.uwFog;
      scene.background = this.uwBg;
    } else {
      if (this.aboveFog) scene.fog = this.aboveFog;
      if (this.aboveBg !== null) scene.background = this.aboveBg;
      this.aboveFog = null;
      this.aboveBg = null;
    }
  }

  private updateHint(sea: boolean): void {
    if (sea) {
      this.hintEl.textContent = Quality.isTouch
        ? 'Laut Pantai • Tahan tombol biru untuk Menyelam!'
        : 'Laut Pantai • Tahan Shift / C = Menyelam  •  Spasi = Naik';
    } else {
      this.hintEl.textContent = Quality.isTouch
        ? 'Berenang • Arahkan ke pantai atau tepi untuk naik'
        : 'Berenang • Arahkan ke pantai atau tepi untuk naik';
    }
    this.lastHintSea = sea;
  }

  private spawnRipple(x: number, y: number, z: number, baseScale = 0.45, maxScale = 2.0, dur = 1.05, maxAlpha = 0.56): void {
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
    this.spawnRipple(x, y, z, 0.48, big ? 2.7 : 1.85, big ? 1.1 : 0.85, big ? 0.65 : 0.5);
    this.ctx.fx.sparkles.burst(x, y + 0.1, z, big ? 16 : 8, big ? 2.2 : 1.3, 0xe8fdff, {
      life: 0.5,
      up: big ? 2.2 : 1.3,
      gravity: 5.5,
    });
  }

  private enter(x: number, z: number, waterY: number, sea: boolean): void {
    const pl = this.ctx.player;
    this.swimming = true;
    this.climbing = false;
    this.inSea = sea;
    this.sx = x;
    this.sz = z;
    this.sy = 0;
    this.vx = pl.velocity.x * 0.6;
    this.vz = pl.velocity.z * 0.6;
    this.vy = 0;
    this.yaw = pl.facing;
    this.swimK = 0.2;
    this.moveK = Math.hypot(this.vx, this.vz) > 0.6 ? 0.6 : 0;
    this.underK = 0;
    this.diveTilt = 0;
    this.lastSubmerged = false;
    this.rippleT = 0.15;
    this.bubbleT = 0.25;
    this.snap = true;
    this.hintT = 5.5;
    this.updateHint(sea);
    this.root.classList.add('on');
    this.hintEl.classList.add('show');
    this.setJumpIcon(true);
    this.positionDiveButton();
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
    this.inSea = false;
    this.diveHeld = false;
    this.btn.classList.remove('held');
    this.setDiveVisible(false);
    this.setUnderwaterLook(false);
    this.wade.t = 0;
    this.wade.x0 = this.sx;
    this.wade.z0 = this.sz;
    this.wade.f0 = wy + this.sy - sink * smooth01(this.swimK);
    this.wade.x1 = tx;
    this.wade.z1 = tz;
    this.wade.y1 = ty;
    this.wade.yaw0 = this.yaw;
    this.wade.yaw1 = targetYaw;
    this.root.classList.remove('on');
    this.hintEl.classList.remove('show');
    this.setJumpIcon(false);
    this.spawnRipple(this.sx, wy, this.sz, 0.45, 1.8, 0.8, 0.48);
    this.ctx.sfx.land(0.22);
  }

  private exitTo(x: number, y: number, z: number, yaw: number): void {
    this.swimming = false;
    this.climbing = false;
    this.inSea = false;
    this.diveHeld = false;
    this.reenterT = 0.65;
    this.swimShadow.visible = false;
    this.btn.classList.remove('held');
    this.setDiveVisible(false);
    this.setUnderwaterLook(false);
    this.root.classList.remove('on');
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
    this.inSea = false;
    this.diveHeld = false;
    this.reenterT = 0.6;
    this.swimShadow.visible = false;
    this.btn.classList.remove('held');
    this.setDiveVisible(false);
    this.setUnderwaterLook(false);
    this.root.classList.remove('on');
    this.hintEl.classList.remove('show');
    this.setJumpIcon(false);
    this.ctx.player.clearExternalPose();
  }

  fixedUpdate(dt: number): void {
    const { ctx } = this;
    const pl = ctx.player;
    if (this.reenterT > 0) this.reenterT -= dt;

    // Abort cleanly if a cinematic/dialog/boss takes over, Superglen starts flying, or the player was teleported away!
    if (this.swimming || this.climbing) {
      const pPos = pl.position;
      if (this.isBusy() || pl.flight.isFlying || Math.hypot(pPos.x - this.sx, pPos.z - this.sz) > 8) {
        this.abort();
        return;
      }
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
        this.enter(pos.x, pos.z, inRiv ? rv.waterY : SEA_LEVEL, inSea);
      }
      return;
    }

    // ---- Active swimming & coastal ocean diving ----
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
    const jumpHeld = ctl && inp.isDown('jump');
    const divePressed = ctl && (this.diveHeld || this.keyDive);

    // Superglen can burst straight into flight from the water surface by pressing Fly!
    if (ctl && pl.mode === 'superglen' && pl.flight.enabled && inp.wasPressed('flight')) {
      const wy = this.waterYAt(this.sx, this.sz);
      this.showSplash(this.sx, wy, this.sz, true);
      this.exitTo(this.sx, wy + 1.0, this.sz, this.yaw);
      pl.flight.autoLaunch(5.5);
      return;
    }

    this.swimK += Math.max(-dt / BLEND, Math.min(dt / BLEND, 1 - this.swimK));
    const k = smooth01(this.swimK);
    const rv = riverSample(this.sx, this.sz);
    const inOceanNow = inCoastalOcean(this.sx, this.sz) || this.sz >= 156;
    this.inSea = inOceanNow;
    if (inOceanNow !== this.lastHintSea) {
      this.updateHint(inOceanNow);
      this.hintEl.classList.add('show');
      this.hintT = 4.5;
    }

    const isSubmerged = this.sy < -0.45;
    const baseSp = isSubmerged ? UNDER_SWIM_SPEED : pl.mode === 'superglen' ? SUPER_SWIM_SPEED : GLEN_SWIM_SPEED;
    const sp = baseSp * amt;

    // Gentle downstream drift in the river; calm gentle sea in the coastal lagoon.
    const flowMul = inOceanNow ? 0 : CURRENT_SPEED;
    const targetVx = wx * sp + rv.flowX * flowMul;
    const targetVz = wz * sp + rv.flowZ * flowMul;
    const kk = 1 - Math.exp(-dt * (amt > 0 ? 5.2 : 3.0));
    this.vx += (targetVx - this.vx) * kk;
    this.vz += (targetVz - this.vz) * kk;

    // Collide horizontally with solid bridge piers, beach pier pilings, coastal cliff boulders & kinematic boat hulls!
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
      r.origin.y = curWy + this.sy + 0.14;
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

    // ---- Visible-barrier containment (slides smoothly along the floating red-and-white buoy line & North river log boom!) ----
    if (this.sz < RIVER_NORTH_LIMIT) {
      this.sz = RIVER_NORTH_LIMIT;
      if (this.vz < 0) this.vz = 0;
    }
    const cd = islandCoastDist(this.sx, this.sz);
    if (cd > SWIM_MAX_COAST_DIST) {
      // Finite-difference outward normal of `islandCoastDist` so Glen slides gracefully along the visible floating buoy rope!
      const eps = 0.5;
      const gx = (islandCoastDist(this.sx + eps, this.sz) - islandCoastDist(this.sx - eps, this.sz)) / (2 * eps);
      const gz = (islandCoastDist(this.sx, this.sz + eps) - islandCoastDist(this.sx, this.sz - eps)) / (2 * eps);
      const gLen = Math.hypot(gx, gz) || 1;
      const nx = gx / gLen;
      const nz = gz / gLen;
      const excess = cd - SWIM_MAX_COAST_DIST;
      this.sx -= nx * excess;
      this.sz -= nz * excess;
      const outDot = this.vx * nx + this.vz * nz;
      if (outDot > 0) {
        this.vx -= nx * outDot;
        this.vz -= nz * outDot;
      }
    }
    // Safety clamp far inside TERRAIN_HALF
    if (this.sx < -HARD_EDGE) this.sx = -HARD_EDGE;
    else if (this.sx > HARD_EDGE) this.sx = HARD_EDGE;
    if (this.sz > HARD_EDGE) this.sz = HARD_EDGE;

    // ---- Vertical motion: Coastal Ocean Diving (Shift/C/Selam) & Ascent (Space/Naik) + Gentle Buoyancy ----
    const wyAfter = this.waterYAt(this.sx, this.sz);
    const seaFloor = terrainHeight(this.sx, this.sz);
    const inOpenSea = inCoastalOcean(this.sx, this.sz) || this.sz >= 156;
    const canDiveHere = inOpenSea && seaFloor <= SEA_LEVEL - 0.95;

    if (canDiveHere) {
      let vyTarget = 0;
      if (divePressed) vyTarget = -DIVE_VERT_SPEED;
      else if (jumpHeld) vyTarget = DIVE_VERT_SPEED;
      else if (this.sy < -0.15) vyTarget = 0.34; // kid-friendly gentle upward buoyancy!
      this.vy += (vyTarget - this.vy) * (1 - Math.exp(-dt * (divePressed || jumpHeld ? 6.2 : 2.6)));
      this.sy += this.vy * dt;

      const surfY = Math.sin(this.bobT * 2.4) * 0.028;
      if (this.sy > surfY) {
        this.sy = surfY;
        if (this.vy > 0) this.vy = 0;
      }
      const floorRel = seaFloor + 0.62 - wyAfter;
      if (this.sy < floorRel) {
        this.sy = Math.min(surfY, floorRel);
        if (this.vy < 0) this.vy = 0;
      }
    } else {
      // Smoothly return to surface buoyancy when entering shallow beach water or Sungai Botanica!
      const surfY = Math.sin(this.bobT * 2.5) * 0.028;
      this.sy += (surfY - this.sy) * (1 - Math.exp(-dt * 5.0));
      this.vy = 0;
    }

    const submergedNow = this.sy < -0.45;
    if (submergedNow !== this.lastSubmerged) {
      this.lastSubmerged = submergedNow;
      this.showSplash(this.sx, wyAfter, this.sz, true);
      if (!submergedNow) this.ctx.sfx.land(0.32);
    }

    // 1) Easy natural walk-out onto a wooden river dock or the South Beach pier when at surface!
    const nearSurface = this.sy > -0.42;
    if (nearSurface && (amt > 0 || jumpPressed)) {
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
    const slope = riverSlopeDXDZ(this.sz);
    const invCos = 1 / Math.hypot(1, slope);
    const bankSide = rv2.signed >= 0 ? 1 : -1;
    const bnx = bankSide * invCos;
    const bnz = -bankSide * slope * invCos;

    if (inOpenSea) {
      // Natural sandy-beach walk-out when swimming onto shallow coastal sand
      const nearShore = seaFloor > SEA_LEVEL - 0.28 || islandCoastDist(this.sx, this.sz) < -0.5;
      if (nearSurface && ((nearShore && amt > 0) || (jumpPressed && seaFloor > SEA_LEVEL - 0.6))) {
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
      // Keep smoothly south of the rocky NE/NW coastal cliff boulders
      if (mountainRimWeight(this.sx, this.sz) > 0.30 && this.sz < -25) {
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

    // Smoothly blend between upright water-treading, half-submerged surface freestyle, and streamlined underwater diving!
    const wantMove = amt > 0.1 && hs > 0.55 ? 1 : 0;
    this.moveK += (wantMove - this.moveK) * (1 - Math.exp(-dt * 5.5));
    const mk = smooth01(this.moveK);

    const wantUnder = submergedNow ? 1 : 0;
    this.underK += (wantUnder - this.underK) * (1 - Math.exp(-dt * 6.0));
    const uk = smooth01(this.underK);

    const wantTilt = submergedNow && this.vy < -0.4 ? 0.72 : submergedNow && this.vy > 0.4 ? -0.35 : 0;
    this.diveTilt += (wantTilt - this.diveTilt) * (1 - Math.exp(-dt * 6.0));

    // Lively freestyle strokes & flutter kicks (relaxed buoyant tread when idle, crisp glide when moving, graceful strokes underwater!).
    this.bobT += dt;
    this.clock += dt * (0.30 + 1.02 * Math.min(1, hs / baseSp)) * (1 - 0.22 * uk);
    const roll = Math.sin(this.clock * Math.PI * 2 + 0.6) * (0.05 + 0.16 * Math.max(mk, uk));

    // Pitch & vertical offset (relative to spinGroup.worldY = feetY + 0.57):
    //   Surface (uk=0): horizontal buoyant floating (diveParam = -0.56 idle ~68 deg .. -0.14 moving ~78 deg!)
    //   Underwater (uk=1): streamlined horizontal/angled diving (diveParam = 0.08 + diveTilt)
    const surfaceDive = -0.56 + (-0.14 - -0.56) * mk;
    const underDive = 0.08 + this.diveTilt;
    const diveParam = surfaceDive + (underDive - surfaceDive) * uk;
    const surfaceSink = SINK_IDLE + (SINK_SWIM - SINK_IDLE) * mk;
    const sink = surfaceSink + (SINK_UNDER - surfaceSink) * uk;
    const surfBob = Math.sin(this.bobT * 2.3) * 0.028 * (1 - uk) * k;

    pl.setExternalPose(this.sx, wyAfter + this.sy + surfBob - sink * k, this.sz, this.yaw, hs, true, this.vy, 0, this.snap, false, 0);
    pl.setExternalSwim(k, diveParam, this.clock, roll);
    this.snap = false;

    // Delicate elongated underwater caustic tint beneath horizontal body (fades cleanly as Glen dives!)
    const shadowVis = 1 - smooth01((-this.sy - 0.2) / 1.1);
    if (shadowVis > 0.03) {
      this.swimShadow.visible = true;
      this.swimShadow.position.set(this.sx, wyAfter - 0.16, this.sz);
      this.swimShadow.rotation.y = this.yaw;
      this.swimShadow.scale.set(0.64 + 0.10 * mk, 1, 1.02 + 0.34 * mk);
      this.swimShadowMat.opacity = 0.32 * k * shadowVis;
    } else {
      this.swimShadow.visible = false;
    }

    // Soft feathered concentric ripples on water surface (pause when submerged deep underwater!)
    const fx = ctx.fx.sparkles;
    if (!submergedNow) {
      this.rippleT -= dt;
      if (this.rippleT <= 0) {
        const isMoving = mk > 0.35;
        this.rippleT = isMoving ? 0.30 : 0.84;
        const fxDir = Math.sin(this.yaw);
        const fzDir = Math.cos(this.yaw);
        this.spawnRipple(
          this.sx + fxDir * (isMoving ? 0.24 : 0),
          wyAfter,
          this.sz + fzDir * (isMoving ? 0.24 : 0),
          isMoving ? 0.44 : 0.48,
          isMoving ? 2.25 : 1.65,
          isMoving ? 0.98 : 1.28,
          isMoving ? 0.68 : 0.48,
        );
      }

      // Crisp white water spray from alternating arm strokes & trailing kicking feet!
      if (k > 0.55 && mk > 0.25) {
        const fxDir = Math.sin(this.yaw);
        const fzDir = Math.cos(this.yaw);
        const aIdx = Math.floor(this.clock * 2);
        if (aIdx !== this.armIdx) {
          this.armIdx = aIdx;
          const side = aIdx % 2 === 0 ? -0.36 : 0.36;
          fx.burst(
            this.sx + fxDir * 0.56 + fzDir * side,
            wyAfter + 0.06,
            this.sz + fzDir * 0.56 - fxDir * side,
            5,
            1.15,
            0xf2feff,
            { life: 0.38, up: 1.35, gravity: 4.5 },
          );
        }
        const kIdx = Math.floor(this.clock * 4);
        if (kIdx !== this.kickIdx) {
          this.kickIdx = kIdx;
          fx.burst(
            this.sx - fxDir * 0.66,
            wyAfter + 0.04,
            this.sz - fzDir * 0.66,
            3,
            0.85,
            0xe8fdff,
            { life: 0.32, up: 0.85, gravity: 4.2 },
          );
        }
      }
    } else {
      // Rising shimmering underwater air bubbles drifting up ahead of Glen while diving!
      this.bubbleT -= dt;
      if (this.bubbleT <= 0) {
        this.bubbleT = 0.28 + Math.random() * 0.20;
        const fxDir = Math.sin(this.yaw);
        const fzDir = Math.cos(this.yaw);
        const side = (Math.random() - 0.5) * 0.45;
        fx.burst(
          this.sx + fxDir * 0.68 + fzDir * side,
          wyAfter + this.sy + 0.26,
          this.sz + fzDir * 0.68 - fxDir * side,
          2,
          0.32,
          0xc8f7ff,
          { life: 1.15, up: 0.85, gravity: -1.9 },
        );
      }
    }
  }

  /** Check that (tx, ty, tz) is open dry ground free of buildings, tower podiums, piers, fences, or walls. */
  private isClimbSpotClear(tx: number, tz: number, ty: number): boolean {
    if (tx < -HARD_EDGE || tx > HARD_EDGE || tz < RIVER_NORTH_LIMIT || tz > HARD_EDGE) return false;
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

    // Fade soft underwater shadow out smoothly as Glen walks onto dry land
    if (u < 0.55) {
      const wy = this.waterYAt(this.sx, this.sz);
      this.swimShadow.visible = true;
      this.swimShadow.position.set(this.sx, wy - 0.16, this.sz);
      this.swimShadowMat.opacity = 0.48 * (1 - u / 0.55);
    } else {
      this.swimShadow.visible = false;
    }

    // Play normal walking animation (`airborne = false`, `speed = 2.6`) as Glen wades out naturally!
    this.ctx.player.setExternalPose(this.sx, feet, this.sz, this.yaw, 2.6, false, 0, 0, false, false, 0);
    this.ctx.player.setExternalSwim(k, -2.2, this.clock, 0);
    if (u >= 1) this.exitTo(c.x1, c.y1, c.z1, c.yaw1);
  }

  update(dt: number): void {
    // Animate expanding soft ripples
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

    // Keep Selam button positioned cleanly next to Jump/Naik on touch screens
    if (this.swimming) this.positionDiveButton();

    // Smooth underwater camera & turquoise underwater atmosphere when diving in the coastal sea!
    const cam = this.ctx.cameraRig.camera;
    const pv = this.ctx.player.visualPosition;
    let camY = cam.position.y;
    if (this.swimming && this.inSea) {
      const deep = this.sy < -0.65;
      this.camBlend += ((deep ? 1 : 0) - this.camBlend) * (1 - Math.exp(-dt * 4.0));
      if (this.camBlend > 0.01) {
        cam.getWorldDirection(this.fwd);
        this.tmpV.copy(pv).sub(cam.position);
        this.lookT.copy(cam.position).addScaledVector(this.fwd, this.tmpV.dot(this.fwd));
        let y = cam.position.y;
        const targetUnderY = SEA_LEVEL - 0.32;
        if (y > targetUnderY) y += (targetUnderY - y) * this.camBlend;
        const fl = terrainHeight(cam.position.x, cam.position.z) + 0.35;
        if (y < fl) y = fl;
        cam.position.y = y;
        cam.lookAt(this.lookT);
        camY = y;
      }
      const uw = this.underwater ? camY < SEA_LEVEL + 0.04 : camY < SEA_LEVEL - 0.08;
      this.setUnderwaterLook(uw);
    } else {
      this.camBlend = 0;
      this.setUnderwaterLook(false);
    }
  }
}
