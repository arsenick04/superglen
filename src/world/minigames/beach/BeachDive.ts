import * as THREE from 'three';
import { Quality } from '../../../core/Quality';
import type { LevelContext } from '../../Level';
import { FishSchools, SeaCreatures } from './SeaLife';
import { PEARL_SPOTS, SeaFloor } from './SeaFloor';
import { SEA, mulberry, patchWavesOnly, seabedY, seaUniforms, waveH } from './SeaShared';
import { SeaQuest } from './SeaQuest';
import './beach.css';

type Disposables = { dispose(): void }[];

export interface BeachDiveDeps {
  hemi: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
  /** True while a story step (race start, travel) owns the player: never start swimming then. */
  isBusy: () => boolean;
  /** The ocean surface (its geometry and animated texture) so the underside can be drawn from below. */
  oceanGeo: THREE.BufferGeometry;
  oceanPos: THREE.Vector3;
  waterMap: THREE.Texture;
  disposables: Disposables;
  /** Put the level's own objective marker back (the mission "Harta Karun Warga" borrows it). */
  restoreObjective: () => void;
}

const SURFACE_SPEED = 3.6;
const UNDER_SPEED = 3.2;
const VERT_SPEED = 2.4;
const SINK = 0.32; // prone body: feet this far below the "surface" height (same as the shark race)
const PEARL_R = 1.15;
/** Time to lie down into the swim pose (and to stand up again), in seconds. */
const BLEND = 0.5;
/** Water depth (m) at which wading turns into swimming, and back (hysteresis). */
const SWIM_DEPTH = 0.62;
const WADE_DEPTH = 0.42;
const PIER_Y = 0.34;
/** Capsule centre to the soles (player capsule height 1.1 / 2 + skin offset 0.02). */
const FEET_OFFSET = 0.57;
const CLIMB_TIME = 0.55;
const smooth01 = (v: number): number => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};

export const ICON_DOWN =
  '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 12v28M19 29l13 15 13-15" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>' +
  '<circle cx="14" cy="50" r="3.6" fill="#e0fbff"/><circle cx="50" cy="52" r="4.6" fill="#e0fbff"/><circle cx="40" cy="57" r="2.6" fill="#e0fbff"/></svg>';
export const ICON_UP =
  '<svg viewBox="0 0 64 64" width="64%" height="64%" aria-hidden="true"><path d="M32 50V22M20 34l12-14 12 14" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function shaftTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d')!;
  const v = g.createLinearGradient(0, 0, 0, 256);
  v.addColorStop(0, 'rgba(255,255,255,0.9)');
  v.addColorStop(0.6, 'rgba(255,255,255,0.35)');
  v.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = v;
  g.fillRect(0, 0, 64, 256);
  g.globalCompositeOperation = 'destination-in';
  const h = g.createLinearGradient(0, 0, 64, 0);
  h.addColorStop(0, 'rgba(0,0,0,0)');
  h.addColorStop(0.5, 'rgba(0,0,0,1)');
  h.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = h;
  g.fillRect(0, 0, 64, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

type DiveMode = 'wade' | 'swim' | 'climb';

/**
 * Free swimming and diving in the bay of Pantai Botanica (before and after the race, always available).
 *
 * Getting in is a real movement, never a cut:
 *  - off the pier edge (walking or jumping) the player simply FALLS (Rapier gravity, there is no floor under the sea); on contact with the
 *    water there is a splash and a ripple, the fall's momentum carries on, and the body lies down into the prone swim pose over BLEND seconds;
 *  - from the beach the child WADES (upright, feet on the sloping sea floor, slower with depth) and lies down into the swim pose where the
 *    water is deep enough (SWIM_DEPTH); wading back out stands up again, and the walking player takes over at the same spot;
 *  - at the pier the swimmer CLIMBS out with a short hop onto the deck (not a teleport).
 * The stick swims around, "Naik" (jump) goes up, "Selam" (touch button, Shift or C) goes down; let go and a gentle buoyancy floats the swimmer
 * back to the surface (riding the waves). No air meter, no penalty: this is play. While swimming the player is driven from here
 * (Player.setExternalPose / setExternalSwim).
 */
export class BeachDive {
  /** True while this class drives the player (wading, swimming, climbing out). */
  swimming = false;
  mode: DiveMode = 'swim';
  readonly floor: SeaFloor;
  readonly fish: FishSchools;
  readonly creatures: SeaCreatures;
  readonly quest: SeaQuest;
  pearlsTaken = 0;
  underwater = false;

  // swimmer state (world metres; sy = "body height": the feet when upright, 0 = floating on the surface when prone)
  private sx = 0;
  private sy = 0;
  private sz = 0;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private yaw = 0;
  /** 0 (upright) .. 1 (prone swim pose), moved linearly at 1/BLEND per second; the pose uses its smoothstep. */
  private swimK = 0;
  private diveK = 0;
  private clock = 0;
  private bobT = 0;
  private armIdx = 0;
  private bubbleT = 0;
  private deepT = 0;
  private pulseUp = false;
  private snap = false;
  private warm = 0;
  private climb = { t: 0, x0: 0, z0: 0, f0: 0, x1: 0, z1: 0, yaw0: 0, yaw1: 0 };

  private diveHeld = false;
  private keyDive = false;
  private tapT = 0;
  private time = 0;
  private forced: boolean | null = null;

  private readonly root: HTMLDivElement;
  private readonly uwEl: HTMLDivElement;
  private readonly darkEl: HTMLDivElement;
  private darkOp = 0;
  private readonly btn: HTMLButtonElement;
  private readonly hintEl: HTMLDivElement;
  private hintT = 0;
  private iconT = 0;

  // underwater look
  private aboveFog: THREE.Fog | THREE.FogExp2 | null = null;
  private aboveBg: THREE.Scene['background'] = null;
  private readonly uwFog = new THREE.Fog(0x2bb8de, 0.5, 34);
  private readonly uwColor = new THREE.Color(0x2bb8de);
  private readonly shallowC = new THREE.Color(0x2fc0e6);
  private readonly deepC = new THREE.Color(0x02132e);
  private readonly hemiAbove = new THREE.Color();
  private readonly hemiGroundAbove = new THREE.Color();
  private readonly hemiUw = new THREE.Color(0xcdeeff);
  private readonly hemiGroundUw = new THREE.Color(0x3f93b8);
  private hemiK = 0;
  private hemiBase = 1;
  private sunBase = 1;
  private uwFogFar = 40;
  private camBlend = 0;
  private readonly fwd = new THREE.Vector3();
  private readonly lookT = new THREE.Vector3();
  private readonly tmpV = new THREE.Vector3();

  private readonly snow: THREE.Points | null;
  private readonly snowPos: Float32Array | null;
  private readonly shafts: THREE.Mesh[] = [];
  private readonly pearls: THREE.InstancedMesh;
  private readonly halo: THREE.InstancedMesh;
  private readonly pearlAt: { x: number; y: number; z: number; taken: boolean }[] = [];
  private readonly pd = new THREE.Object3D();
  private readonly tmpC = new THREE.Color();
  private readonly ripples: { mesh: THREE.Mesh; t: number; size: number }[] = [];

  constructor(private readonly ctx: LevelContext, private readonly deps: BeachDiveDeps) {
    const track = <T extends { dispose(): void }>(x: T): T => {
      deps.disposables.push(x);
      return x;
    };
    this.uwFogFar = Quality.tier === 'high' ? 58 : Quality.tier === 'medium' ? 48 : Quality.tier === 'low' ? 40 : 28;
    this.uwFog.far = this.uwFogFar;
    this.hemiAbove.copy(deps.hemi.color);
    this.hemiGroundAbove.copy(deps.hemi.groundColor);
    this.hemiBase = deps.hemi.intensity;
    this.sunBase = deps.sun.intensity;

    this.floor = new SeaFloor(deps.disposables);
    this.fish = new FishSchools(deps.disposables);
    this.creatures = new SeaCreatures(deps.disposables);
    ctx.root.add(this.floor.group, this.fish.group, this.creatures.group);

    // The surface seen from below: bright shimmering ceiling (same waves) that melts into the fog far away.
    const underMat = track(new THREE.MeshBasicMaterial({ map: deps.waterMap, color: 0xa9ecff, side: THREE.BackSide, transparent: true, opacity: 0.78, depthWrite: false }));
    patchWavesOnly(underMat);
    const under = new THREE.Mesh(deps.oceanGeo, underMat);
    under.position.copy(deps.oceanPos);
    under.renderOrder = 2;
    ctx.root.add(under);

    // Floating specks ("marine snow") around the camera, only drawn under water.
    const nSnow = Quality.tier === 'tv' ? 0 : Quality.tier === 'low' ? 60 : 110;
    if (nSnow > 0) {
      const g = track(new THREE.BufferGeometry());
      this.snowPos = new Float32Array(nSnow * 3);
      const rnd = mulberry(31);
      for (let i = 0; i < nSnow; i++) {
        this.snowPos[i * 3] = (rnd() - 0.5) * 18;
        this.snowPos[i * 3 + 1] = (rnd() - 0.5) * 10;
        this.snowPos[i * 3 + 2] = (rnd() - 0.5) * 18;
      }
      g.setAttribute('position', new THREE.BufferAttribute(this.snowPos, 3));
      this.snow = new THREE.Points(g, track(new THREE.PointsMaterial({ color: 0xdffcff, size: 0.07, transparent: true, opacity: 0.7, depthWrite: false })));
      this.snow.frustumCulled = false;
      this.snow.visible = false;
      ctx.root.add(this.snow);
    } else {
      this.snow = null;
      this.snowPos = null;
    }

    // Slanting sun shafts (additive, a handful of planes).
    if (Quality.tier === 'high' || Quality.tier === 'medium') {
      const tex = track(shaftTexture());
      const geo = track(new THREE.PlaneGeometry(3.4, 14));
      const mat = track(new THREE.MeshBasicMaterial({ map: tex, color: 0x9fe9ff, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      const spots: [number, number, number][] = [[-6, -8, 0.5], [7, -14, -0.3], [-2, -20, 0.8], [12, -24, 0.1], [-11, -29, -0.6], [3, -35, 0.4]];
      for (const [x, z, yaw] of spots) {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, -7.0, z);
        m.rotation.set(0, yaw, 0.22);
        m.renderOrder = 1;
        m.frustumCulled = false;
        ctx.root.add(m);
        this.shafts.push(m);
      }
    }

    // Glowing pearls to find (1 coin each).
    const pGeo = track(new THREE.SphereGeometry(0.2, 12, 9));
    const pMat = track(new THREE.MeshStandardMaterial({ color: 0xfff4fb, emissive: 0xffc6f0, emissiveIntensity: 0.9, roughness: 0.2, metalness: 0.1 }));
    const hGeo = track(new THREE.SphereGeometry(0.42, 10, 8));
    const hMat = track(new THREE.MeshBasicMaterial({ color: 0xffd6f6, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.pearls = new THREE.InstancedMesh(pGeo, pMat, PEARL_SPOTS.length);
    this.halo = new THREE.InstancedMesh(hGeo, hMat, PEARL_SPOTS.length);
    this.pearls.frustumCulled = this.halo.frustumCulled = false;
    for (const [x, z] of PEARL_SPOTS) this.pearlAt.push({ x: x + 0.9, y: seabedY(x + 0.9, z) + 0.55, z: z + 0.7, taken: false });
    ctx.root.add(this.pearls, this.halo);
    this.updatePearls(0);

    // Splash ripples (a pool of expanding rings on the surface).
    const rGeo = track(new THREE.RingGeometry(0.3, 0.46, 28));
    rGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(rGeo, track(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })));
      m.visible = false;
      m.renderOrder = 4;
      ctx.root.add(m);
      this.ripples.push({ mesh: m, t: 9, size: 1 });
    }

    // Under-water coins, bubble rings and the mission "Harta Karun Warga".
    this.quest = new SeaQuest(ctx, {
      disposables: deps.disposables,
      ui: ctx.ui,
      isBusy: deps.isBusy,
      isSwimming: () => this.swimming,
      restoreObjective: deps.restoreObjective,
    });

    // ---- UI -------------------------------------------------------------------------------------------------------------------
    const root = document.createElement('div');
    root.className = Quality.isTouch ? 'sg-dive touch' : 'sg-dive';
    root.innerHTML =
      '<div class="sg-dive-uw"></div>' +
      '<div class="sg-dive-dark"></div>' +
      `<button type="button" class="sg-dive-btn" aria-label="Selam"><span class="tc-button-visual" style="background:#0ea5e9">${ICON_DOWN}</span></button>` +
      '<div class="sg-dive-hint"></div>';
    ctx.ui.appendChild(root);
    this.root = root;
    this.uwEl = root.querySelector('.sg-dive-uw') as HTMLDivElement;
    this.darkEl = root.querySelector('.sg-dive-dark') as HTMLDivElement;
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
        (e as PointerEvent).target && ((e as PointerEvent).target as Element).setPointerCapture((e as PointerEvent).pointerId);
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
    this.publish();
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
    delete (window as unknown as { __beachDive?: unknown }).__beachDive;
  }

  /** Test / debug helpers (smoke test `pantai-dive`). */
  private publish(): void {
    const w = window as unknown as { __beachDive?: unknown };
    const q = this.quest;
    w.__beachDive = {
      state: () => ({
        swimming: this.swimming,
        mode: this.swimming ? this.mode : 'none',
        swimK: this.swimK,
        underwater: this.underwater,
        sy: this.sy,
        sx: this.sx,
        sz: this.sz,
        fish: this.fish.count,
        fishModels: this.fish.modelsLoaded,
        mantaModel: this.creatures.modelLoaded,
        coral: this.floor.coralCount,
        grass: this.floor.grassCount,
        pearls: this.pearlsTaken,
        fleeing: this.fish.fleeing,
        keyDive: this.keyDive,
        ctl: this.ctx.game.controlsEnabled,
        frozen: this.frozen,
        vy: this.vy,
        camY: this.ctx.cameraRig.camera.position.y,
        playerY: this.ctx.player.visualPosition.y,
        playerFeetY: this.ctx.player.position.y - FEET_OFFSET,
        playerX: this.ctx.player.position.x,
        playerZ: this.ctx.player.position.z,
        grounded: this.ctx.player.grounded,
      }),
      quest: () => ({
        phase: q.phase,
        found: q.found,
        coins: q.coinsTaken,
        rings: q.ringsTaken,
        coinTotal: q.coinTotal,
        coinPos: q.coinPositions(),
        items: q.items.map((it) => ({ x: it.x, y: it.y, z: it.z, kind: it.kind, taken: it.taken })),
        pill: (document.querySelector('.sg-hunt-pill') as HTMLElement | null)?.textContent ?? '',
        pillOn: !!document.querySelector('.sg-hunt-pill.on'),
        coinCount: this.ctx.save.data.quiz.coins,
      }),
      /** The Selam / jump buttons: [selam rect, jump rect]. */
      buttons: () => {
        const r = (el: Element | null) => {
          if (!el) return null;
          const b = el.getBoundingClientRect();
          return { x: b.left, y: b.top, w: b.width, h: b.height, r: b.right, b: b.bottom, display: getComputedStyle(el).display };
        };
        return { dive: r(this.btn), jump: r(document.querySelector('.tc-button[data-action="jump"]')), others: Array.from(document.querySelectorAll('.tc-button:not([data-action="jump"])')).map((e) => r(e)) };
      },
      /** Put the walking player at (x, z) on the beach. */
      walkTo: (x: number, z: number, yaw = Math.PI, y = 0) => {
        this.ctx.player.clearExternalPose();
        this.ctx.player.placeAt(x, y, z, yaw);
        this.ctx.cameraRig.snapBehind(yaw);
      },
      /** Move the swimmer (must already be swimming). */
      warp: (x: number, y: number, z: number) => {
        this.sx = x;
        this.sy = y;
        this.sz = z;
        this.vx = this.vy = this.vz = 0;
        this.snap = true;
      },
      /** true: hold dive, false: let go, null: real input. */
      forceDive: (v: boolean | null) => {
        this.forced = v;
      },
      freeze: (on: boolean) => {
        this.frozen = on;
      },
    };
  }
  private frozen = false;

  // ------------------------------------------------------------------------------------------------------------------------------
  // Simulation (60 Hz, before the player's own step: while swimming the player is driven from here)
  // ------------------------------------------------------------------------------------------------------------------------------
  fixedUpdate(dt: number): void {
    this.warm++;
    if (!this.swimming) {
      if (this.warm > 8) this.checkEnter();
      if (!this.swimming) return;
    }
    const p = this.ctx.player.position;
    if (!this.snap && (Math.abs(p.x - this.sx) > 0.6 || Math.abs(p.z - this.sz) > 0.6)) {
      // Something moved the player (a respawn, a menu "go home"): stop swimming where they were put.
      this.abort();
      return;
    }
    this.step(dt);
  }

  /** Leave swim mode without placing the player anywhere (someone else already did). */
  private abort(): void {
    const ctx = this.ctx;
    this.swimming = false;
    this.swimK = 0;
    this.deepT = 0;
    this.setPulseUp(false);
    ctx.player.clearExternalPose();
    ctx.game.setSkills({ laser: true, shield: true, fly: true });
    ctx.game.setTransformAllowed(true);
    document.body.classList.remove('sg-diving');
    this.root.classList.remove('on');
    this.hintEl.classList.remove('show');
    this.diveHeld = false;
    this.setUnderwater(false);
    this.publishInfo();
  }

  private checkEnter(): void {
    const p = this.ctx.player;
    if (this.deps.isBusy() || p.flying) return;
    const x = p.position.x;
    const z = p.position.z;
    if (Math.abs(x) > 24 || z > 30 || z < -80) return;
    const feetY = p.position.y - FEET_OFFSET;
    const onPier = Math.abs(x) < 3.4 && z > -13.0 && z < SEA.wadeZ;
    if (p.grounded) {
      // Walking in from the beach: wade (the sea floor slopes down from the waterline).
      if (z < SEA.wadeZ && !onPier && feetY < 0.3) this.enter(x, z, feetY, 0, 'wade');
    } else if (z < SEA.shoreZ + 0.3 && feetY < 0.08) {
      // In the air over the water (walked or jumped off the pier edge or its end): the water catches the fall.
      this.enter(x, z, feetY, p.verticalVelocity, 'fall');
    }
  }

  private enter(x: number, z: number, feetY: number, vy: number, how: 'wade' | 'fall'): void {
    const ctx = this.ctx;
    const p = ctx.player;
    this.swimming = true;
    this.sx = x;
    this.sz = z;
    this.sy = Math.max(feetY, seabedY(x, z));
    this.vx = p.velocity.x;
    this.vz = p.velocity.z;
    this.yaw = p.facing;
    this.swimK = 0;
    this.diveK = 0;
    this.deepT = 0;
    this.setPulseUp(false);
    this.snap = false; // no jump: the swimmer continues exactly where the falling / walking player was
    if (how === 'fall') {
      // The fall's momentum carries on into the water (a splash, then the water slows the body down).
      this.vy = Math.max(-6, Math.min(0, vy)) * 0.4;
      this.mode = -seabedY(x, z) > SWIM_DEPTH ? 'swim' : 'wade';
      this.splash(x, z, 1 + Math.min(1, -vy / 6));
    } else {
      this.vy = 0;
      this.mode = 'wade';
    }
    ctx.game.setSkills({ laser: false, shield: false, fly: false });
    ctx.game.setTransformAllowed(false);
    document.body.classList.add('sg-diving');
    this.root.classList.add('on');
    this.hintT = Quality.isTouch ? 0 : 7;
    this.hintEl.classList.toggle('show', this.hintT > 0);
    this.iconT = 0;
    this.publishInfo();
  }

  /** The walking player takes over again at the swimmer's own spot (feet on `y`): no visible change. */
  private exitTo(x: number, y: number, z: number, yaw: number): void {
    const ctx = this.ctx;
    this.swimming = false;
    this.swimK = 0;
    this.deepT = 0;
    this.setPulseUp(false);
    ctx.player.clearExternalPose();
    ctx.player.placeAt(x, y, z, yaw);
    this.restoreJumpIcon();
    ctx.game.setSkills({ laser: true, shield: true, fly: true });
    ctx.game.setTransformAllowed(true);
    document.body.classList.remove('sg-diving');
    this.root.classList.remove('on');
    this.hintEl.classList.remove('show');
    this.diveHeld = false;
    this.btn.classList.remove('held');
    this.setUnderwater(false);
    this.publishInfo();
  }

  /** Splash: droplets, a ripple ring and the landing sound. `big` 1..2. */
  private splash(x: number, z: number, big: number): void {
    const y = waveH(x, z, seaUniforms.uTime.value) + 0.05;
    this.ctx.fx.sparkles.burst(x, y, z, Math.round(20 * big), 2.4 * big, 0xe8fdff, { life: 0.6, up: 2.6 * big, gravity: 5 });
    this.ctx.sfx.land(Math.min(1, 0.35 * big));
    const r = this.ripples.find((e) => e.t > 1) ?? this.ripples[0];
    r.t = 0;
    r.size = big;
    r.mesh.position.set(x, y, z);
    r.mesh.visible = true;
  }

  private startClimb(px: number, yaw1: number): void {
    const c = this.climb;
    c.t = 0;
    c.x0 = this.sx;
    c.z0 = this.sz;
    c.f0 = this.sy - SINK * smooth01(this.swimK);
    c.x1 = px;
    c.z1 = this.sz;
    c.yaw0 = this.yaw;
    c.yaw1 = yaw1;
    this.mode = 'climb';
    this.deepT = 0;
    this.setPulseUp(false);
    this.vx = this.vy = this.vz = 0;
    this.ctx.sfx.land(0.25);
    this.splash(this.sx, this.sz, 0.8);
  }

  private step(dt: number): void {
    const ctx = this.ctx;
    const inp = ctx.input;
    const ctl = ctx.game.controlsEnabled && !this.frozen;
    this.time += dt;
    this.bobT += dt;
    const tNow = seaUniforms.uTime.value;
    const pl = ctx.player;

    if (this.mode === 'climb') {
      this.stepClimb(dt);
      return;
    }

    // ---- horizontal: stick relative to the camera ----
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
    const bed = seabedY(this.sx, this.sz);
    const depth = -bed;
    const goDown = ctl && (this.forced ?? (this.diveHeld || this.keyDive || this.tapT > 0));
    const goUp = ctl && inp.isDown('jump') && !goDown;
    if (this.tapT > 0) this.tapT = Math.max(0, this.tapT - dt);

    // ---- wading <-> swimming (hysteresis), and the blend of the pose ----
    if (this.mode === 'wade' && depth > SWIM_DEPTH) {
      this.mode = 'swim';
      this.vy = Math.max(this.vy, -0.6); // the slope's fall must not become a plunge
    }
    else if (this.mode === 'swim' && depth < WADE_DEPTH && !goDown) this.mode = 'wade';
    const kTarget = this.mode === 'swim' ? 1 : 0;
    const dk = dt / BLEND;
    this.swimK += Math.max(-dk, Math.min(dk, kTarget - this.swimK));
    const k = smooth01(this.swimK);

    const under = this.sy < -0.5 && this.mode === 'swim';
    const wadeSp = 5.0 - 1.9 * Math.min(1, depth / SWIM_DEPTH);
    const swimSp = under ? UNDER_SPEED : SURFACE_SPEED;
    const sp = (wadeSp + (swimSp - wadeSp) * k) * amt;
    const kk = 1 - Math.exp(-dt * (amt > 0 ? 5 : 3));
    this.vx += (wx * sp - this.vx) * kk;
    this.vz += (wz * sp - this.vz) * kk;

    // ---- integrate horizontally ----
    this.sx += this.vx * dt;
    this.sz += this.vz * dt;

    // Soft walls at the buoys: the swimmer is eased back, never stuck.
    const m = 1.2;
    if (this.sx > SEA.maxX - m) this.vx -= (this.sx - (SEA.maxX - m)) * 6 * dt;
    if (this.sx < SEA.minX + m) this.vx += (SEA.minX + m - this.sx) * 6 * dt;
    if (this.sz < SEA.minZ + m) this.vz += (SEA.minZ + m - this.sz) * 6 * dt;
    this.sx = Math.min(SEA.maxX - 0.3, Math.max(SEA.minX + 0.3, this.sx));
    this.sz = Math.max(SEA.minZ + 0.3, this.sz);

    const bed2 = seabedY(this.sx, this.sz);
    const wv = waveH(this.sx, this.sz, tNow);
    let airborne = false;
    if (this.mode === 'wade') {
      // Feet on the sloping sea floor; a fall that has not reached it yet keeps falling (gravity), landing with a little splash.
      const wadeY = Math.max(bed2, -0.5); // waist-deep at most: where the floor is deeper the body already floats up
      if (this.sy > wadeY + 0.005) {
        this.vy -= 20 * dt;
        this.sy += this.vy * dt;
        airborne = this.sy > wadeY + 0.1;
        if (this.sy <= wadeY) {
          this.sy = wadeY;
          if (this.vy < -2.2) this.splash(this.sx, this.sz, 0.7);
          this.vy = 0;
        }
      } else {
        this.sy = wadeY;
        this.vy = 0;
      }
    } else {
      // ---- vertical: Selam (down), Naik / jump (up), otherwise gentle buoyancy ----
      let vyT = 0;
      if (goDown) vyT = -VERT_SPEED;
      else if (goUp) vyT = VERT_SPEED;
      else if (this.sy < -0.2) vyT = 0.75;
      this.vy += (vyT - this.vy) * (1 - Math.exp(-dt * (goDown || goUp ? 6 : 2.4)));
      this.sy += this.vy * dt;
      const surf = wv * 0.9 + Math.sin(this.bobT * 2.1) * 0.015;
      if (this.sy > surf) {
        this.sy = surf;
        if (this.vy > 0) this.vy = 0;
      }
      const floorY = bed2 + 0.9 * k;
      if (this.sy < floorY && floorY < surf) {
        this.sy = floorY;
        if (this.vy < 0) this.vy = 0;
      }
      airborne = true;
    }

    // ---- leaving the water: wade onto the beach, or climb up the pier ----
    if (this.mode === 'wade' && this.sz > SEA.exitZ && this.sy > -0.1) {
      this.exitTo(this.sx, 0, this.sz, this.yaw);
      return;
    }
    const surface = this.sy > -0.5;
    const ax = Math.abs(this.sx);
    if (this.mode === 'swim' && surface && ax > 2.7 && ax < 4.7 && this.sz < 3.2 && this.sz > -12.3) {
      const towards = (this.sx > 0 ? -wx : wx) > 0.3 || goUp;
      if (towards && (amt > 0 || goUp)) {
        this.startClimb(this.sx > 0 ? 2.5 : -2.5, this.sx > 0 ? -Math.PI / 2 : Math.PI / 2);
        return;
      }
    }

    // ---- pose ----
    const hs = Math.hypot(this.vx, this.vz);
    if (hs > 0.5) {
      const want = Math.atan2(this.vx, this.vz);
      let d = want - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * (1 - Math.exp(-dt * 9));
    }
    const diveT = this.mode === 'swim' && this.sy < -0.7 && (this.vy < -0.5 || hs < 0.6) ? 1 : 0;
    this.diveK += (diveT - this.diveK) * (1 - Math.exp(-dt * 6));
    this.clock += dt * (0.35 + 0.75 * Math.min(1, hs / SURFACE_SPEED)) * (under ? 0.8 : 1.05);
    const roll = Math.sin(this.clock * Math.PI * 2 + 0.6) * 0.18;
    pl.setExternalPose(this.sx, this.sy - SINK * k, this.sz, this.yaw, hs, airborne || k > 0.2, this.vy, 0, this.snap, false, 0);
    pl.setExternalSwim(k, this.diveK, this.clock, roll);
    this.snap = false;

    // ---- splashes and bubbles ----
    const fx = ctx.fx.sparkles;
    if (this.mode === 'swim' && !under && k > 0.6) {
      const idx = Math.floor(this.clock * 2);
      if (idx !== this.armIdx) {
        this.armIdx = idx;
        if (hs > 0.4) {
          const sdx = Math.cos(this.yaw) * (idx % 2 === 0 ? -0.28 : 0.28);
          const sdz = -Math.sin(this.yaw) * (idx % 2 === 0 ? -0.28 : 0.28);
          fx.burst(this.sx + Math.sin(this.yaw) * 0.7 + sdx, wv + 0.08, this.sz + Math.cos(this.yaw) * 0.7 + sdz, 4, 1.1, 0xf2feff, { life: 0.4, up: 1.4, gravity: 4 });
        }
      }
    } else if (this.mode === 'wade' && hs > 1.2 && depth > 0.1) {
      // Wading: little splashes at the feet.
      const idx = Math.floor(this.time * 3.4);
      if (idx !== this.armIdx) {
        this.armIdx = idx;
        fx.burst(this.sx, wv + 0.06, this.sz, 3, 1.0, 0xf2feff, { life: 0.35, up: 1.3, gravity: 4 });
      }
    }
    this.bubbleT -= dt;
    if (under && this.bubbleT <= 0) {
      this.bubbleT = 0.25 + Math.random() * 0.2;
      fx.burst(this.sx + Math.sin(this.yaw) * 0.5, this.sy + 0.4, this.sz + Math.cos(this.yaw) * 0.5, 2, 0.4, 0xbdf3ff, { life: 1.3, up: 0.9, gravity: -2.2 });
    }
    if (this.mode === 'swim' && this.sy < -1.4) this.deepT += dt;
    else this.deepT = 0;
    this.setPulseUp(this.deepT > 6);
    // Crossing the surface: one splash.
    if (this.mode === 'swim' && under !== this.lastUnder) {
      this.lastUnder = under;
      fx.burst(this.sx, wv + 0.1, this.sz, under ? 18 : 22, under ? 2.2 : 2.8, 0xe8fdff, { life: 0.55, up: under ? 2.0 : 2.6, gravity: 5 });
      if (!under) ctx.sfx.land(0.3);
    }

    if (this.mode !== 'swim') return;
    // ---- pearls, coins, rings and the lost things ----
    for (let i = 0; i < this.pearlAt.length; i++) {
      const p = this.pearlAt[i];
      if (p.taken) continue;
      const dx = p.x - this.sx;
      const dy = p.y - this.sy - 0.2;
      const dz = p.z - this.sz;
      if (dx * dx + dy * dy + dz * dz < PEARL_R * PEARL_R) {
        p.taken = true;
        this.pearlsTaken++;
        ctx.save.addCoins(1);
        ctx.quiz.coinsChanged();
        ctx.sfx.coin();
        fx.burst(p.x, p.y, p.z, 14, 1.6, 0xffd6f6, { life: 0.7, up: 1.4, gravity: -0.5 });
        this.publishInfo();
      }
    }
    this.quest.collect(this.sx, this.sy, this.sz);
  }
  private lastUnder = false;

  /** Climbing out at the pier: a short hop from the water onto the deck while the body stands up. */
  private stepClimb(dt: number): void {
    const c = this.climb;
    c.t += dt;
    const u = Math.min(1, c.t / CLIMB_TIME);
    const e = u * u * (3 - 2 * u);
    this.swimK = Math.max(0, this.swimK - dt / BLEND);
    const k = smooth01(this.swimK);
    this.sx = c.x0 + (c.x1 - c.x0) * e;
    this.sz = c.z0;
    const feet = c.f0 + (PIER_Y - c.f0) * e + Math.sin(Math.PI * e) * 0.45;
    let d = c.yaw1 - c.yaw0;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw = c.yaw0 + d * e;
    this.diveK += (0 - this.diveK) * (1 - Math.exp(-dt * 6));
    this.clock += dt * 0.6;
    this.sy = feet;
    const airborne = u < 0.92;
    this.ctx.player.setExternalPose(this.sx, feet, this.sz, this.yaw, 1.2 * (1 - e), airborne, 0, 0, false, false, 0);
    this.ctx.player.setExternalSwim(k, this.diveK, this.clock, 0);
    if (u >= 1) this.exitTo(c.x1, PIER_Y, this.sz, c.yaw1);
  }

  // ------------------------------------------------------------------------------------------------------------------------------
  // Frame update: sea animation, underwater look, camera, UI
  // ------------------------------------------------------------------------------------------------------------------------------
  update(dt: number): void {
    const t = performance.now() * 0.001;
    seaUniforms.uTime.value = t;
    const cam = this.ctx.cameraRig.camera;
    const pv = this.ctx.player.visualPosition;

    // Camera: keep it under water while the swimmer is deep, and above the sea floor. The view target stays the rig's own, and the
    // correction is blended in, so diving or surfacing never snaps the picture.
    let camY = cam.position.y;
    if (this.swimming) {
      cam.getWorldDirection(this.fwd);
      this.tmpV.copy(pv).sub(cam.position);
      this.lookT.copy(cam.position).addScaledVector(this.fwd, this.tmpV.dot(this.fwd));
      const deep = this.mode === 'swim' && this.sy < -1.1;
      this.camBlend += ((deep ? 1 : 0) - this.camBlend) * (1 - Math.exp(-dt * 3.5));
      let y = cam.position.y;
      if (y > -0.3) y += (-0.3 - y) * this.camBlend;
      const fl = seabedY(cam.position.x, cam.position.z) + 0.35;
      if (y < fl) y = fl;
      cam.position.y = y;
      cam.lookAt(this.lookT);
      camY = y;
    } else {
      this.camBlend = 0;
    }
    const uw = this.swimming && (this.underwater ? camY < 0.08 : camY < -0.12);
    this.setUnderwater(uw);
    seaUniforms.uCaus.value = uw ? 1 : 0.55;

    // The deeper, the darker and bluer: colour, fog distance, light and a dark vignette.
    const depthT = uw ? Math.min(1, Math.max(0, -camY / 7)) : 0;
    if (uw) {
      this.tmpC.copy(this.shallowC).lerp(this.deepC, Math.pow(depthT, 0.75));
      this.uwColor.copy(this.tmpC);
      this.uwFog.color.copy(this.tmpC);
      this.uwFog.far = this.uwFogFar * (1 - 0.5 * depthT);
      (this.ctx.scene.background as THREE.Color | null)?.copy?.(this.tmpC);
    }
    this.hemiK += ((uw ? 1 : 0) - this.hemiK) * (1 - Math.exp(-dt * 6));
    if (this.hemiK < 0.01 && !uw) {
      // Above water the level owns the lights (the sky loads later and changes them): just remember them.
      this.hemiBase = this.deps.hemi.intensity;
      this.sunBase = this.deps.sun.intensity;
    } else {
      this.deps.hemi.intensity = this.hemiBase * (1 - 0.6 * depthT * this.hemiK);
      this.deps.sun.intensity = this.sunBase * (1 - this.hemiK * (0.2 + 0.7 * depthT));
    }
    this.deps.hemi.color.copy(this.hemiAbove).lerp(this.hemiUw, this.hemiK);
    this.deps.hemi.groundColor.copy(this.hemiGroundAbove).lerp(this.hemiGroundUw, this.hemiK);
    const dark = uw ? Math.min(0.62, depthT * 0.7) : 0;
    if (Math.abs(dark - this.darkOp) > 0.01) {
      this.darkOp = dark;
      this.darkEl.style.opacity = dark.toFixed(2);
    }

    // Sea animation (always: the child sees fish from the beach through the clear water).
    this.fish.update(dt, pv.x, pv.y, pv.z, this.swimming && this.mode === 'swim');
    this.creatures.update(t);
    this.floor.bobBuoys(t);
    this.updatePearls(t);
    this.quest.update(dt, t, true);
    for (let i = 0; i < this.shafts.length; i++) {
      const s = this.shafts[i];
      (s.material as THREE.MeshBasicMaterial).opacity = (0.17 + 0.07 * Math.sin(t * 0.6)) * (1 - 0.7 * depthT);
      s.rotation.y += dt * 0.02 * (i % 2 === 0 ? 1 : -1);
    }
    for (const r of this.ripples) {
      if (r.t > 1) continue;
      r.t += dt / 0.9;
      const u = Math.min(1, r.t);
      const sc = (0.35 + u * 2.3) * r.size;
      r.mesh.scale.set(sc, 1, sc);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - u);
      if (u >= 1) r.mesh.visible = false;
    }
    if (this.snow && this.snowPos) {
      this.snow.visible = uw;
      if (uw) {
        const a = this.snowPos;
        const cx = cam.position.x;
        const cy = cam.position.y;
        const cz = cam.position.z;
        for (let i = 0; i < a.length; i += 3) {
          a[i] += Math.sin(t * 0.4 + i) * 0.1 * dt;
          a[i + 1] += (0.07 + 0.05 * Math.sin(i)) * dt;
          // Wrap in a 18 x 10 x 18 box around the camera.
          let dx = a[i] - cx;
          let dy = a[i + 1] - cy;
          let dz = a[i + 2] - cz;
          if (dx > 9) dx -= 18;
          else if (dx < -9) dx += 18;
          if (dy > 5) dy -= 10;
          else if (dy < -5) dy += 10;
          if (dz > 9) dz -= 18;
          else if (dz < -9) dz += 18;
          a[i] = cx + dx;
          a[i + 1] = cy + dy;
          a[i + 2] = cz + dz;
        }
        (this.snow.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      }
    }

    // UI.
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
    this.publishInfoLite();
  }

  private setUnderwater(on: boolean): void {
    if (on === this.underwater) return;
    this.underwater = on;
    const scene = this.ctx.scene;
    this.uwEl.classList.toggle('on', on);
    if (on) {
      this.aboveFog = scene.fog;
      this.aboveBg = scene.background;
      scene.fog = this.uwFog;
      scene.background = this.uwColor.clone();
    } else {
      if (this.aboveFog) scene.fog = this.aboveFog;
      if (this.aboveBg !== null) scene.background = this.aboveBg;
      this.aboveFog = null;
      this.aboveBg = null;
      this.darkOp = 0;
      this.darkEl.style.opacity = '0';
    }
  }

  private updatePearls(t: number): void {
    const d = this.pd;
    for (let i = 0; i < this.pearlAt.length; i++) {
      const p = this.pearlAt[i];
      const s = p.taken ? 0 : 1;
      d.position.set(p.x, p.y + Math.sin(t * 1.6 + i) * 0.08, p.z);
      d.rotation.set(0, t, 0);
      d.scale.setScalar(s);
      d.updateMatrix();
      this.pearls.setMatrixAt(i, d.matrix);
      d.scale.setScalar(s * (1 + 0.15 * Math.sin(t * 3 + i)));
      d.updateMatrix();
      this.halo.setMatrixAt(i, d.matrix);
    }
    this.pearls.instanceMatrix.needsUpdate = true;
    this.halo.instanceMatrix.needsUpdate = true;
  }

  /**
   * The Selam button is exactly as big as the (big) jump button, which is "Naik" while swimming, and sits right next to it on the same
   * bottom line, wherever the touch layout put the jump button.
   */
  private positionButton(): void {
    const jump = document.querySelector('.tc-button[data-action="jump"]') as HTMLElement | null;
    const b = this.btn.style;
    if (jump) {
      const r = jump.getBoundingClientRect();
      if (r.width > 0) {
        const size = Math.round(r.width);
        b.width = b.height = `${size}px`;
        b.right = `${Math.round(window.innerWidth - r.left + 10)}px`;
        b.bottom = `${Math.round(window.innerHeight - r.bottom)}px`;
        return;
      }
    }
    b.width = b.height = '104px';
    b.right = '140px';
    b.bottom = '24px';
  }

  /** While swimming the jump button is "Naik": an up arrow (restored by the layout when the skills come back). */
  private swapJumpIcon(): void {
    const v = document.querySelector('.tc-button[data-action="jump"] .tc-button-visual') as HTMLElement | null;
    if (v && v.dataset.sgUp !== '1') {
      this.jumpOrig = { el: v, html: v.innerHTML, bg: v.style.background };
      v.dataset.sgUp = '1';
      v.innerHTML = ICON_UP;
      v.style.background = '#0ea5e9';
    }
  }

  private jumpOrig: { el: HTMLElement; html: string; bg: string } | null = null;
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
    di.fish = this.fish.count;
    di.coral = this.floor.coralCount;
    di.pearls = this.pearlsTaken;
  }

  private publishInfoLite(): void {
    const di = this.ctx.game.debugInfo;
    di.swimY = Math.round(this.sy * 100) / 100;
    di.under = this.underwater;
    if (di.swim === undefined) this.publishInfo();
  }
}
