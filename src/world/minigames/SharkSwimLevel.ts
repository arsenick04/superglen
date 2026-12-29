import * as THREE from 'three';
import { Quality } from '../../core/Quality';
import { ShadowFollower } from '../../core/ShadowSnap';
import { startGate } from '../../core/StartGate';
import { GateVoice, englishGateClips } from '../../audio/GateVoice';
import type { Level, LevelContext } from '../Level';
import { applySky } from '../kota/Sky';
import { mountWorldVisualPolish, type WorldPolishHandle } from '../../fx/WorldVisualPolish';
import { natureAsset } from '../kota/CityNature';
import { leaveSharkSwim, sharkStoryMode } from '../progress';
import { addOverheadBunting } from './SavanaAssets';
import { buildCoconutPalm, makeOceanWaterTextures } from './BeachAssets';
import { SharkModel } from './SharkModel';
import { SharkHitPenalty, SharkRival, rivalBandSpeed } from '../../config/miniRivals';
import './shark.css';

const LANES = [-2.5, 0, 2.5] as const;
const TRACK_LEN = 640;
const TRACK_HALF_W = 4.6;
const BASE_SPEED = 9.2;
const BUBBLE_SPEED_EXTRA = 3.2;
const SUPER_TURBO_EXTRA = 5.0;
const GATE_FOCUS_MULT = 0.66;
const STUMBLE_MULT = SharkHitPenalty.mult;
const JUMP_VEL = 10.6;
const DOLPHIN_JUMP_VEL = 14.8;
const GRAVITY = 27.0;
const DIVE_Y = -1.0;
/** How far the swimmer's feet-origin sinks so the flat body floats with its back at the surface. */
const SWIM_SINK = 0.32;
const DIVE_DUR = 0.95;
const BUBBLE_DUR = 4.6;
const WIN_BONUS = 15;
const FINISH_BONUS = 10;
const GATE_BONUS = 5;

type SwimPhase = 'waiting' | 'countdown' | 'swimming' | 'finished';

interface OceanObstacle {
  /** 'float' = low surfboard (jump over); 'rope' = high floating rope banner (dive under); 'reef' = coral rock (switch lane). */
  kind: 'float' | 'rope' | 'reef';
  lane: number;
  z: number;
  hit: boolean;
  mesh: THREE.Object3D;
}

interface OceanItem {
  kind: 'bubble' | 'ring';
  lane: number;
  z: number;
  used: boolean;
  mesh: THREE.Group;
}

interface SeaCoin {
  lane: number;
  z: number;
  y: number;
  taken: boolean;
  mesh: THREE.Mesh;
}

interface EnglishGate {
  z: number;
  word: string;
  answer: number;
  correctLane: number;
  options: [number, number, number];
  resolved: boolean;
  panels: [THREE.Mesh, THREE.Mesh, THREE.Mesh];
}

interface EnglishNum {
  word: string;
  ans: number;
}

const ENG_EASY: readonly EnglishNum[] = [
  { word: 'ONE = ?', ans: 1 },
  { word: 'TWO = ?', ans: 2 },
  { word: 'THREE = ?', ans: 3 },
  { word: 'FOUR = ?', ans: 4 },
  { word: 'FIVE = ?', ans: 5 },
];

const ENG_NEXT: readonly EnglishNum[] = [
  { word: 'FOUR = ?', ans: 4 },
  { word: 'FIVE = ?', ans: 5 },
  { word: 'SIX = ?', ans: 6 },
  { word: 'SEVEN = ?', ans: 7 },
  { word: 'EIGHT = ?', ans: 8 },
  { word: 'NINE = ?', ans: 9 },
  { word: 'TEN = ?', ans: 10 },
];

function makeSignTexture(
  text: string,
  opts: { bg: string; border: string; color?: string; w?: number; h?: number; fontSize?: number; sub?: string },
): THREE.CanvasTexture {
  const w = opts.w ?? 512;
  const h = opts.h ?? 160;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = opts.bg;
    g.strokeStyle = opts.border;
    g.lineWidth = 12;
    g.beginPath();
    g.roundRect(8, 8, w - 16, h - 16, 26);
    g.fill();
    g.stroke();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    if (opts.sub) {
      g.font = '800 28px system-ui, "Arial Rounded MT Bold", sans-serif';
      g.fillStyle = '#72efdd';
      g.fillText(opts.sub, w / 2, h * 0.25);
    }
    g.font = `900 ${opts.fontSize ?? 72}px system-ui, "Arial Rounded MT Bold", sans-serif`;
    g.lineWidth = 10;
    g.strokeStyle = 'rgba(0,0,0,0.45)';
    g.fillStyle = opts.color ?? '#ffffff';
    const ty = opts.sub ? h * 0.65 : h * 0.52;
    g.strokeText(text, w / 2, ty);
    g.fillText(text, w / 2, ty);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeCheckeredTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    const cell = 16;
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 16; x++) {
        g.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#0c4a6e';
        g.fillRect(x * cell, y * cell, cell, cell);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** DOM write helpers: touch the DOM only when the value really changed (iOS Safari repaints over the WebGL canvas on every write). */
function setText(el: HTMLElement, v: string): void {
  if (el.textContent !== v) el.textContent = v;
}
function setCls(el: HTMLElement, name: string, on: boolean): void {
  if (el.classList.contains(name) !== on) el.classList.toggle(name, on);
}

function fmtSec(sec: number): string {
  return `${sec.toFixed(2)} dtk`;
}

/**
 * Chapter 11 / Mini-Game 3: Balap Renang vs Hiu Biru (`?level=shark-swim`).
 * 640 m sunlit turquoise ocean 3-lane swimming race with zoomed Subway-Surfers camera,
 * horizontal swimming pose, Lompat Ombak (jump), Menyelam (dive under rope banners),
 * Gelembung Turbo bubble shields, Cincin Lompat Lumba-Lumba Barongsai flips,
 * 5 kid-friendly Gerbang Pintar Inggris gates (ONE..TEN) with Fokus Pintar slow-down,
 * sculpted PBR Hiu Biru rival, and iOS-safe touch buttons.
 */
export class SharkSwimLevel implements Level {
  readonly id = 'shark-swim';
  readonly spawn = { x: 0, y: 0, z: 0, yaw: Math.PI };

  private ctx!: LevelContext;
  private shark!: SharkModel;
  private sun!: THREE.DirectionalLight;
  private polish: WorldPolishHandle | null = null;
  private follower: ShadowFollower | null = null;
  private readonly sunOffset = new THREE.Vector3(24, 34, 18);
  private waterMap: THREE.CanvasTexture | null = null;
  private waterBump: THREE.CanvasTexture | null = null;
  private bubbleShield!: THREE.Mesh;

  private readonly obstacles: OceanObstacle[] = [];
  private readonly items: OceanItem[] = [];
  private readonly coins: SeaCoin[] = [];
  private readonly gates: EnglishGate[] = [];
  private readonly disposables: { dispose(): void }[] = [];

  // Zero-alloc camera pose [cx, cy, cz, lx, ly, lz].
  private readonly camPose: [number, number, number, number, number, number] = [0, 2.7, 4.45, 0, 1.1, -11.5];
  private camX = 0;
  private camFov = 50;
  private splashTimer = 0;

  // Player swimmer state
  private phase: SwimPhase = 'waiting';
  private countdownT = 3.1;
  private lastCountLabel = '';
  private lane = 1;
  private playerX = 0;
  private playerY = 0;
  private playerVy = 0;
  private playerZ = 0;
  private playerTilt = 0;
  private diveT = 0;
  /** Forward speed (m/s) used in the last swimming step (test hook: diving must not reduce it). */
  private speedNow = 0;
  /** Swim pose blend (0 = upright for jumps, 1 = flat in the water), nose-down blend, stroke clock (cycles), underwater tint, splash timers. */
  private swimK = 1;
  private diveK = 0;
  private swimClock = 0;
  private uwK = 0;
  private wasUnder = false;
  private lastArmSplash = 0;
  private bubbleTimer = 0;
  private turboT = 0;
  private turboExtra = 0;
  private bubbleT = 0;
  private dolphinT = 0;
  private bubbleCount = 0;
  private dolphinCount = 0;
  private diveCount = 0;
  private gateFocus = false;
  private stumbleT = 0;
  private invulnT = 0;
  private elapsed = 0;
  private trackCoins = 0;
  private gateCoins = 0;
  private gatesRight = 0;
  private totalTime = 0;
  private finishing = false;
  private leaving = false;
  private activeGateIdx = -1;
  private gateVoice!: GateVoice;
  private isStoryRun = false;

  // Hiu Biru rival state
  private sharkLane = 2;
  private sharkX: number = LANES[2];
  private sharkY = 0;
  private sharkVy = 0;
  private sharkZ = 0;
  private sharkFinishT = 0;
  private sharkLaneCooldown = 0;
  /** Rival AI (see config/miniRivals.ts): sprint clocks, dive, trips, per-obstacle plan (0 undecided, 1 handles it, 2 misjudges, 3 tripped). */
  private rivalBurstT = 0;
  private rivalBurstTimer = 6;
  private rivalStumbleT = 0;
  private sharkDiveT = 0;
  private rivalPlan = new Uint8Array(0);
  private rivalSeed = 1;
  private rivalSide = 0;
  private rivalNoteCool = 0;
  private sharkSpeedNow = 9.3;

  // Swipe / gamepad state
  private swipeId: number | null = null;
  private swipeStartX = 0;
  private swipeStartY = 0;
  private swipeFired = false;
  private padPrevLeft = false;
  private padPrevRight = false;
  private padPrevJump = false;
  private padPrevDive = false;

  // HUD DOM elements
  private hudRoot!: HTMLDivElement;
  private speedEl!: HTMLDivElement;
  private uwEl!: HTMLDivElement;
  private timerEl!: HTMLSpanElement;
  private bestEl!: HTMLSpanElement;
  private coinEl!: HTMLSpanElement;
  private fillEl!: HTMLDivElement;
  private glenMarkerEl!: HTMLSpanElement;
  private sharkMarkerEl!: HTMLSpanElement;
  private gatePromptEl!: HTMLDivElement;
  private gateSubEl!: HTMLElement;
  private gateQuestionEl!: HTMLSpanElement;
  private chipEls: HTMLElement[] = [];
  private chipsEl!: HTMLElement;
  private chipLane = -2;
  private powerEl!: HTMLDivElement;
  private toastEl!: HTMLDivElement;
  private toastTimer = 0;
  private toastCool = 0;
  private toastKey = '';
  private hudTimeAcc = 0;
  private lastTimeTxt = '';
  private trackW = 0;
  private lastFill = -1;
  private lastGlenPx = -9999;
  private lastSharkPx = -9999;
  private lastUw = '';
  private progressEl!: HTMLElement;
  private countEl!: HTMLDivElement;
  private hintEl!: HTMLDivElement;
  private finishEl!: HTMLDivElement;
  private finishTitleEl!: HTMLHeadingElement;
  private finishSubEl!: HTMLParagraphElement;
  private finishBadgeEl!: HTMLDivElement;
  private statTimeEl!: HTMLElement;
  private statCoinsEl!: HTMLElement;
  private statGatesEl!: HTMLElement;
  private backBtnEl!: HTMLButtonElement;
  private againBtnEl!: HTMLButtonElement;

  build(ctx: LevelContext): void {
    this.ctx = ctx;
    this.obstacles.length = 0;
    this.items.length = 0;
    this.coins.length = 0;
    this.gates.length = 0;
    this.disposables.length = 0;
    this.follower = null;
    this.waterMap = null;
    this.waterBump = null;
    this.leaving = false;
    this.isStoryRun = sharkStoryMode;

    // Bright tropical sky + sparkling ocean horizon.
    ctx.scene.background = new THREE.Color(0x88dcff);
    ctx.scene.fog = new THREE.Fog(0xc4f4ff, 62, 195);

    const hemi = new THREE.HemisphereLight(0xe4f9ff, 0x1cb5d6, 1.3);
    this.sun = new THREE.DirectionalLight(0xfff1cc, 2.3);
    applySky(ctx.scene, () => {
      hemi.intensity = 0.98;
      this.sun.intensity = 2.15;
    });
    this.sun.castShadow = Quality.shadows;
    if (Quality.shadows) {
      const s = this.sun.shadow;
      s.camera.near = 6;
      s.camera.far = 95;
      s.radius = Quality.isTouch ? 2.0 : 2.8;
      s.bias = -0.0004;
      s.normalBias = 0.04;
      this.follower = new ShadowFollower(this.sun, this.sunOffset, 26, Quality.shadowMapSize);
    }
    ctx.root.add(hemi, this.sun, this.sun.target);
    this.polish = mountWorldVisualPolish(ctx, {
      mood: 'day',
      particles: false,
      rayColor: 0xe6fbff,
      rayStrength: 0.16,
      rays: [
        [-14, 0, -25, 1.25], [14, 0, -65, 1.25], [-16, 0, -110, 1.25],
        [15, 0, -155, 1.25], [-14, 0, -205, 1.25], [14, 0, -255, 1.25],
      ],
    });
    ctx.onDispose(() => { this.polish = null; });

    ctx.audio.music.setScene('pertarungan');
    this.gateVoice = new GateVoice(ctx.audio);

    ctx.game.setPlayerMode('superglen', false);
    ctx.game.setTransformAllowed(false);
    ctx.game.setSkills({ laser: false, shield: false, fly: false });
    ctx.game.setControlsEnabled(false);

    ctx.physics.addFixedCuboid({ x: 12, y: 0.5, z: TRACK_LEN / 2 + 30 }, { x: 0, y: -0.5, z: -TRACK_LEN / 2 });

    this.buildOceanEnvironment(ctx.root);
    this.buildOceanCourse(ctx.root);

    // Shimmering Gelembung Turbo bubble shield mesh that wraps Superglen when active.
    const bGeo = this.track(new THREE.SphereGeometry(1.12, 18, 14));
    const bMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x72efdd,
        emissive: 0x00bbf9,
        emissiveIntensity: 0.4,
        transparent: true,
        opacity: 0.34,
        roughness: 0.08,
        metalness: 0.25,
      }),
    );
    this.bubbleShield = new THREE.Mesh(bGeo, bMat);
    this.bubbleShield.visible = false;
    ctx.root.add(this.bubbleShield);

    this.shark = new SharkModel(1.14);
    this.shark.root.rotation.y = Math.PI;
    ctx.root.add(this.shark.root);

    this.buildHud(ctx.ui);
    document.documentElement.classList.add('sg-race-mode');
    this.bindInputs();
    this.resetRun(true);

    if ((window as unknown as { __SG_TEST?: boolean }).__SG_TEST === true) {
      (window as unknown as { __sharkSwim?: unknown }).__sharkSwim = {
        getState: () => ({
          phase: this.phase,
          lane: this.lane,
          trackLen: TRACK_LEN,
          baseSpeed: BASE_SPEED,
          playerX: Math.round(this.playerX * 100) / 100,
          playerY: Math.round(this.playerY * 100) / 100,
          playerZ: Math.round(this.playerZ * 100) / 100,
          sharkZ: Math.round(this.sharkZ * 100) / 100,
          sharkFinishT: Math.round(this.sharkFinishT * 100) / 100,
          stumbleT: Math.round(this.stumbleT * 100) / 100,
          obstacles: this.obstacles.map((o) => ({ kind: o.kind, lane: o.lane, z: o.z, hit: o.hit })),
          items: this.items.map((it) => ({ kind: it.kind, lane: it.lane, z: it.z, used: it.used })),
          elapsed: Math.round(this.elapsed * 100) / 100,
          bubbleT: Math.round(this.bubbleT * 100) / 100,
          diveT: Math.round(this.diveT * 100) / 100,
          speedNow: Math.round(this.speedNow * 100) / 100,
          bubbleCount: this.bubbleCount,
          dolphinCount: this.dolphinCount,
          diveCount: this.diveCount,
          gateFocus: this.gateFocus,
          trackCoins: this.trackCoins,
          gateCoins: this.gateCoins,
          gatesRight: this.gatesRight,
          gates: this.gates.map((g) => ({ z: g.z, word: g.word, answer: g.answer, correctLane: g.correctLane, resolved: g.resolved })),
        }),
        moveLane: (d: -1 | 1) => this.shiftLane(d),
        jump: () => this.triggerJump(),
        dive: () => this.triggerDive(),
        skipCountdown: () => {
          if (this.phase === 'waiting' || this.phase === 'countdown') {
            this.phase = 'swimming';
            this.hudRoot.style.visibility = 'visible';
            this.countEl.classList.remove('show');
            this.hintEl.classList.add('hide');
          }
        },
        warpTo: (z: number, lane?: number) => {
          this.playerZ = z;
          if (lane !== undefined) {
            this.lane = Math.max(0, Math.min(2, lane));
            this.playerX = LANES[this.lane];
          }
          this.sharkZ = Math.min(0, z + 3.5);
        },
      };
    }

    ctx.onDispose(() => {
      this.gateVoice.stop();
      ctx.player.clearExternalPose();
      ctx.cameraRig.setArenaPose(null);
      this.shark.dispose();
      for (const d of this.disposables) d.dispose();
      this.disposables.length = 0;
      this.unbindInputs();
      this.hudRoot.remove();
      document.documentElement.classList.remove('sg-race-mode');
      delete (window as unknown as { __sharkSwim?: unknown }).__sharkSwim;
    });
  }

  private track<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    return x;
  }

  private buildOceanEnvironment(root: THREE.Group): void {
    const len = TRACK_LEN + 120;
    const midZ = -TRACK_LEN / 2 - 12;

    // 1. Warm sunlit sandy seabed below the crystal water (visible when diving!).
    const bedGeo = this.track(new THREE.PlaneGeometry(240, len));
    bedGeo.rotateX(-Math.PI / 2);
    const bedMat = this.track(new THREE.MeshStandardMaterial({ color: 0x0b7285, roughness: 0.92 }));
    const bed = new THREE.Mesh(bedGeo, bedMat);
    bed.position.set(0, -1.55, midZ);
    root.add(bed);

    // 2. Sparkling translucent crystal-turquoise ocean water surface!
    const { map: wMap, bump: wBump } = makeOceanWaterTextures(14, Math.round(len / 9));
    this.waterMap = this.track(wMap);
    this.waterBump = this.track(wBump);
    const oceanGeo = this.track(new THREE.PlaneGeometry(240, len));
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = this.track(
      new THREE.MeshStandardMaterial({
        map: wMap,
        bumpMap: wBump,
        bumpScale: 0.08,
        roughness: 0.08,
        metalness: 0.22,
        envMapIntensity: 1.55,
        transparent: true,
        opacity: 0.84,
      }),
    );
    const ocean = new THREE.Mesh(oceanGeo, oceanMat);
    ocean.position.set(0, 0.02, midZ);
    ocean.receiveShadow = Quality.shadows;
    root.add(ocean);

    // 3. Crisp floating white foam lane dividers & colorful racing buoy lines along both flanks!
    const laneLineGeo = this.track(new THREE.PlaneGeometry(0.18, len));
    laneLineGeo.rotateX(-Math.PI / 2);
    const laneLineMat = this.track(new THREE.MeshBasicMaterial({ color: 0xe0fbff, transparent: true, opacity: 0.55 }));
    for (const lx of [-1.25, 1.25]) {
      const l = new THREE.Mesh(laneLineGeo, laneLineMat);
      l.position.set(lx, 0.05, midZ);
      root.add(l);
    }

    const ropeGeo = this.track(new THREE.CylinderGeometry(0.05, 0.05, len, 6));
    ropeGeo.rotateX(Math.PI / 2);
    const ropeMat = this.track(new THREE.MeshStandardMaterial({ color: 0xfff8e7, roughness: 0.6 }));
    for (const sx of [-1, 1]) {
      const r = new THREE.Mesh(ropeGeo, ropeMat);
      r.position.set(sx * (TRACK_HALF_W + 0.15), 0.18, midZ);
      root.add(r);
    }

    const buoyGeo = this.track(new THREE.SphereGeometry(0.28, 10, 8));
    const buoyMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 }));
    const buoyCount = Math.floor((TRACK_LEN + 24) / 8) * 2;
    const buoys = new THREE.InstancedMesh(buoyGeo, buoyMat, buoyCount);
    const palette = [new THREE.Color(0xff595e), new THREE.Color(0xffca3a), new THREE.Color(0xffffff), new THREE.Color(0x00f5d4)];
    const m4 = new THREE.Matrix4();
    let bIdx = 0;
    for (let z = 8; z >= -TRACK_LEN - 12; z -= 8) {
      for (const sx of [-1, 1]) {
        if (bIdx < buoyCount) {
          m4.makeTranslation(sx * (TRACK_HALF_W + 0.15), 0.16, z);
          buoys.setMatrixAt(bIdx, m4);
          buoys.setColorAt(bIdx, palette[bIdx % palette.length]);
          bIdx++;
        }
      }
    }
    buoys.count = bIdx;
    buoys.instanceMatrix.needsUpdate = true;
    if (buoys.instanceColor) buoys.instanceColor.needsUpdate = true;
    root.add(buoys);

    // Overhead tropical pennant bunting arches along the bay (high at 6.4 m).
    for (const bz of [-48, -155, -275, -395, -515, -605]) {
      addOverheadBunting(root, TRACK_HALF_W + 1.1, 6.4, bz, this.disposables);
    }

    // Scenic tropical sandy islets with coconut palms flanking the 640 m bay!
    const sandIslGeo = this.track(new THREE.SphereGeometry(7.5, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2));
    const sandIslMat = this.track(new THREE.MeshStandardMaterial({ color: 0xf2d388, roughness: 0.9 }));
    for (let i = 0; i < 24; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const iz = -16 - i * 26.5;
      const ix = side * (14.5 + (i % 3) * 5.2);
      const isl = new THREE.Mesh(sandIslGeo, sandIslMat);
      isl.position.set(ix, -0.35, iz);
      isl.scale.set(1.1 + (i % 3) * 0.25, 0.24, 1.3);
      root.add(isl);
      buildCoconutPalm(root, ix, iz, i * 1.5, 5.8 + (i % 3) * 0.9, this.disposables);
    }

    // Start & Finish ocean checkered buoys + grand FINISH! bay arch.
    const checkTex = this.track(makeCheckeredTexture());
    const lineGeo = this.track(new THREE.PlaneGeometry(TRACK_HALF_W * 2, 1.5));
    lineGeo.rotateX(-Math.PI / 2);
    const lineMat = this.track(new THREE.MeshBasicMaterial({ map: checkTex }));
    const startStrip = new THREE.Mesh(lineGeo, lineMat);
    startStrip.position.set(0, 0.06, -1.6);
    const finishStrip = new THREE.Mesh(lineGeo, lineMat);
    finishStrip.position.set(0, 0.06, -TRACK_LEN);
    root.add(startStrip, finishStrip);

    const pillarGeo = this.track(new THREE.CylinderGeometry(0.32, 0.38, 6.4, 12));
    const pillarMat = this.track(new THREE.MeshStandardMaterial({ color: 0x0891b2, roughness: 0.42 }));
    const capGeo = this.track(new THREE.SphereGeometry(0.46, 12, 10));
    const capMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.3, metalness: 0.35 }));
    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(pillarGeo, pillarMat);
      p.position.set(sx * (TRACK_HALF_W + 0.65), 3.2, -TRACK_LEN);
      p.castShadow = Quality.shadows;
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(sx * (TRACK_HALF_W + 0.65), 6.5, -TRACK_LEN);
      root.add(p, cap);
    }
    const finTex = this.track(makeSignTexture('FINISH!', { bg: '#0c4a6e', border: '#00f5d4', color: '#ffe066', fontSize: 94 }));
    const finBanner = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(TRACK_HALF_W * 2 + 1.5, 1.75, 0.36)),
      this.track(new THREE.MeshBasicMaterial({ map: finTex })),
    );
    finBanner.position.set(0, 5.25, -TRACK_LEN);
    root.add(finBanner);
  }

  private buildOceanCourse(root: THREE.Group): void {
    // Low obstacle ('float'): bright coral-yellow surfboard/buoy raft (jump over!).
    const surfGeo = this.track(new THREE.CapsuleGeometry(0.32, 1.45, 6, 12));
    surfGeo.rotateZ(Math.PI / 2);
    const surfMat = this.track(new THREE.MeshStandardMaterial({ color: 0xff7b00, emissive: 0x7c2d12, emissiveIntensity: 0.18, roughness: 0.32 }));
    const surfStripeGeo = this.track(new THREE.BoxGeometry(1.4, 0.12, 0.68));
    const surfStripeMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffe066, roughness: 0.35 }));

    // High obstacle ('rope'): floating overhead buoy gate banner (DIVE UNDER with ⬇!).
    const rPostGeo = this.track(new THREE.CylinderGeometry(0.1, 0.12, 2.35, 8));
    const rPostMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
    const rBarGeo = this.track(new THREE.BoxGeometry(2.15, 0.72, 0.22));
    const diveTex = this.track(makeSignTexture('⬇ SELAM', { bg: '#0284c7', border: '#72efdd', color: '#ffffff', w: 320, h: 112, fontSize: 54 }));
    const rBarMat = this.track(new THREE.MeshBasicMaterial({ map: diveTex }));

    // Tall obstacle ('reef'): sculpted Quaternius rock coral reef with bright flag (switch lane!).
    const rockAsset = natureAsset('rock');
    const fallbackReefGeo = rockAsset ? null : this.track(new THREE.DodecahedronGeometry(0.95, 1));
    const fallbackReefMat = rockAsset ? null : this.track(new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.8 }));
    const warnPoleGeo = this.track(new THREE.CylinderGeometry(0.05, 0.05, 1.15, 6));
    const warnPoleMat = this.track(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8 }));
    const warnFlagGeo = this.track(new THREE.BoxGeometry(0.92, 0.38, 0.08));
    const warnFlagMat = this.track(new THREE.MeshStandardMaterial({ color: 0xff595e, emissive: 0x7f1d1d, roughness: 0.4 }));

    // Power-up 1: Gelembung Turbo (glowing giant iridescent turquoise-gold ocean bubble!).
    const bubOuterGeo = this.track(new THREE.SphereGeometry(0.68, 16, 14));
    const bubOuterMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x72efdd, emissive: 0x00bbf9, emissiveIntensity: 0.5, transparent: true, opacity: 0.65, roughness: 0.1 }),
    );
    const bubCoreGeo = this.track(new THREE.OctahedronGeometry(0.28, 0));
    const bubCoreMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffa600, emissiveIntensity: 0.6, roughness: 0.2, metalness: 0.5 }));

    // Power-up 2: Cincin Lompat Lumba-Lumba (golden ocean hoop launching Superglen's 360° Barongsai Dolphin Flip!).
    const hoopGeo = this.track(new THREE.TorusGeometry(0.95, 0.11, 10, 24));
    const hoopMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xff9f1c, emissiveIntensity: 0.55, roughness: 0.2, metalness: 0.6 }));

    // Sea coin (golden pearl-coin).
    const coinGeo = this.track(new THREE.CylinderGeometry(0.36, 0.36, 0.1, 16));
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xffa600, emissiveIntensity: 0.35, roughness: 0.22, metalness: 0.55 }),
    );

    const addFloat = (lane: number, z: number): void => {
      const g = new THREE.Group();
      const s = new THREE.Mesh(surfGeo, surfMat);
      s.position.y = 0.26;
      s.castShadow = Quality.shadows;
      const st = new THREE.Mesh(surfStripeGeo, surfStripeMat);
      st.position.y = 0.42;
      g.add(s, st);
      g.position.set(LANES[lane], 0, z);
      root.add(g);
      this.obstacles.push({ kind: 'float', lane, z, hit: false, mesh: g });
    };

    const addRope = (lane: number, z: number): void => {
      const g = new THREE.Group();
      for (const sx of [-1.05, 1.05]) {
        const p = new THREE.Mesh(rPostGeo, rPostMat);
        p.position.set(sx, 1.15, 0);
        g.add(p);
      }
      const bar = new THREE.Mesh(rBarGeo, rBarMat);
      bar.position.set(0, 1.65, 0);
      g.add(bar);
      g.position.set(LANES[lane], 0, z);
      root.add(g);
      this.obstacles.push({ kind: 'rope', lane, z, hit: false, mesh: g });
    };

    const addReef = (lane: number, z: number): void => {
      const g = new THREE.Group();
      if (rockAsset) {
        const r = new THREE.Mesh(rockAsset.geometry, rockAsset.material);
        const s = 1.65 / Math.max(0.5, rockAsset.size.y);
        r.scale.set(s * 0.9, s, s * 0.85);
        r.castShadow = Quality.shadows;
        g.add(r);
      } else if (fallbackReefGeo && fallbackReefMat) {
        const r = new THREE.Mesh(fallbackReefGeo, fallbackReefMat);
        r.position.y = 0.85;
        g.add(r);
      }
      const pole = new THREE.Mesh(warnPoleGeo, warnPoleMat);
      pole.position.set(0, 1.72, 0);
      const fl = new THREE.Mesh(warnFlagGeo, warnFlagMat);
      fl.position.set(0.42, 2.12, 0);
      g.add(pole, fl);
      g.position.set(LANES[lane], 0, z);
      root.add(g);
      this.obstacles.push({ kind: 'reef', lane, z, hit: false, mesh: g });
    };

    const addCoin = (lane: number, z: number, y = 0.72): void => {
      const m = new THREE.Mesh(coinGeo, coinMat);
      m.position.set(LANES[lane], y, z);
      root.add(m);
      this.coins.push({ lane, z, y, taken: false, mesh: m });
    };

    const addBubble = (lane: number, z: number): void => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(bubOuterGeo, bubOuterMat), new THREE.Mesh(bubCoreGeo, bubCoreMat));
      g.position.set(LANES[lane], 0.95, z);
      root.add(g);
      this.items.push({ kind: 'bubble', lane, z, used: false, mesh: g });
    };

    const addDolphinRing = (lane: number, z: number): void => {
      const g = new THREE.Group();
      const hoop = new THREE.Mesh(hoopGeo, hoopMat);
      hoop.position.y = 1.1;
      g.add(hoop);
      g.position.set(LANES[lane], 0, z);
      root.add(g);
      this.items.push({ kind: 'ring', lane, z, used: false, mesh: g });
      // High rainbow sea-coin arc celebrating Superglen's Dolphin Barongsai Flip!
      const arc: readonly [number, number][] = [
        [-2.2, 2.1],
        [-4.4, 3.25],
        [-6.6, 3.75],
        [-8.8, 3.25],
        [-11.0, 2.1],
      ];
      for (const [dz, y] of arc) addCoin(lane, z + dz, y);
    };

    // ---- 640 m Hand-tuned Ocean Marathon Course ----
    // Safe breathing room [gateZ + 24, gateZ - 14] around all 5 English Gates (-110, -225, -340, -455, -565)!

    // Segment 1 (0 .. -110): Warm-up coins, surfboard jump, FIRST Dolphin Ring flip, FIRST Dive Rope!
    addCoin(1, -14); addCoin(1, -18); addCoin(1, -22);
    addFloat(1, -30); addCoin(1, -30, 1.8);
    addDolphinRing(1, -48); addReef(1, -54); addReef(0, -54);
    addRope(2, -72); addCoin(2, -72, -0.35); addReef(0, -72);

    // Segment 2 (-110 .. -225): FIRST Gelembung Turbo shield + ocean reefs + Dolphin Ring!
    addBubble(1, -128);
    addReef(0, -142); addReef(1, -142); addCoin(1, -142); addCoin(1, -148);
    addFloat(1, -158); addReef(2, -158);
    addDolphinRing(2, -172); addReef(2, -178); addFloat(0, -178);
    addRope(1, -196); addCoin(1, -196, -0.35);

    // Segment 3 (-225 .. -340): Triple surfboard jump, Dive Rope lane, Bubble Turbo!
    addFloat(0, -244); addFloat(1, -244); addFloat(2, -244); addCoin(1, -244, 1.8);
    addRope(0, -264); addRope(1, -264); addRope(2, -264); addCoin(1, -264, -0.35);
    addBubble(0, -280); addCoin(0, -288); addCoin(0, -294);
    addReef(0, -300); addReef(2, -300); addFloat(1, -300);

    // Segment 4 (-340 .. -455): Dolphin Ring + Dive Rope + Bubble Turbo!
    addCoin(2, -358); addCoin(2, -362);
    addDolphinRing(2, -372); addReef(2, -378); addReef(1, -378);
    addRope(0, -396); addReef(2, -396); addCoin(0, -396, -0.35);
    addBubble(1, -412); addReef(1, -422); addFloat(0, -422); addCoin(1, -426);

    // Segment 5 (-455 .. -565): Fast-paced weave + Dolphin Ring + Bubble Turbo!
    addFloat(0, -474); addReef(2, -474); addCoin(1, -474);
    addDolphinRing(1, -490); addReef(0, -496); addReef(1, -496);
    addRope(1, -514); addRope(2, -514); addCoin(1, -514, -0.35);
    addBubble(2, -528); addCoin(2, -534); addCoin(2, -538);

    // Final Home Stretch (-565 .. -640): Final Dolphin Flip + golden coins to FINISH!
    addDolphinRing(1, -588); addFloat(0, -594); addReef(1, -594); addFloat(2, -594);
    addRope(1, -614); addCoin(1, -614, -0.35); addCoin(1, -622); addCoin(1, -628);

    // 5 Kid-friendly "Gerbang Pintar Inggris" (ONE..TEN) gates!
    // Test runs (headless difficulty simulations) get a fixed gate layout; real play is random.
    let courseSeed = 20240607;
    const courseRand = (window as unknown as { __SG_TEST?: boolean }).__SG_TEST === true
      ? (): number => {
          courseSeed = (Math.imul(courseSeed, 1664525) + 1013904223) >>> 0;
          return courseSeed / 4294967296;
        }
      : Math.random;
    const shuffle = <T>(arr: readonly T[]): T[] => {
      const a = [...arr];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(courseRand() * (i + 1));
        const tmp = a[i];
        a[i] = a[j];
        a[j] = tmp;
      }
      return a;
    };
    const easyPool = shuffle(ENG_EASY);
    const nextPool = shuffle(ENG_NEXT);
    const gateZs = [-110, -225, -340, -455, -565];
    const laneColors = ['#0284c7', '#10b981', '#8b5cf6'];
    const gatePostGeo = this.track(new THREE.CylinderGeometry(0.24, 0.28, 5.4, 10));
    const gatePostMat = this.track(new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.42 }));
    const panelGeo = this.track(new THREE.PlaneGeometry(2.4, 3.1));

    for (let gi = 0; gi < gateZs.length; gi++) {
      const z = gateZs[gi];
      const prompt = gi < 2 ? easyPool[gi] : nextPool[gi - 2];
      const correctLane = Math.floor(courseRand() * 3);
      const wrong = new Set<number>();
      while (wrong.size < 2) {
        const delta = (courseRand() < 0.5 ? -1 : 1) * (1 + Math.floor(courseRand() * 2));
        const cand = Math.max(1, Math.min(10, prompt.ans + delta));
        if (cand !== prompt.ans) wrong.add(cand);
      }
      const wrongs = [...wrong];
      const options: [number, number, number] = [0, 0, 0];
      let wi = 0;
      for (let l = 0; l < 3; l++) options[l] = l === correctLane ? prompt.ans : wrongs[wi++];

      for (const sx of [-1, 1]) {
        const p = new THREE.Mesh(gatePostGeo, gatePostMat);
        p.position.set(sx * (TRACK_HALF_W + 0.45), 2.7, z);
        p.castShadow = Quality.shadows;
        root.add(p);
      }
      const qTex = this.track(
        makeSignTexture(prompt.word, {
          bg: '#0c4a6e',
          border: '#72efdd',
          color: '#ffffff',
          w: 640,
          h: 192,
          fontSize: 80,
          sub: 'GERBANG PINTAR INGGRIS',
        }),
      );
      const sign = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(TRACK_HALF_W * 2 + 1.2, 1.9, 0.3)),
        this.track(new THREE.MeshBasicMaterial({ map: qTex })),
      );
      sign.position.set(0, 5.2, z);
      root.add(sign);

      const panels: THREE.Mesh[] = [];
      for (let l = 0; l < 3; l++) {
        const pTex = this.track(
          makeSignTexture(String(options[l]), {
            bg: laneColors[l],
            border: '#ffffff',
            color: '#ffffff',
            w: 256,
            h: 320,
            fontSize: 152,
          }),
        );
        const pMat = this.track(new THREE.MeshBasicMaterial({ map: pTex, transparent: true, opacity: 0.88, side: THREE.DoubleSide }));
        const panel = new THREE.Mesh(panelGeo, pMat);
        panel.position.set(LANES[l], 1.85, z);
        root.add(panel);
        panels.push(panel);
      }

      this.gates.push({
        z,
        word: prompt.word,
        answer: prompt.ans,
        correctLane,
        options,
        resolved: false,
        panels: panels as [THREE.Mesh, THREE.Mesh, THREE.Mesh],
      });
    }
  }

  private buildHud(ui: HTMLElement): void {
    const root = document.createElement('div');
    root.className = 'sg-swim';
    root.innerHTML = `
      <div class="sg-swim-uw"></div>
      <div class="sg-swim-speed"></div>
      <div class="sg-swim-top">
        <div class="sg-swim-progress" aria-label="Kemajuan balap renang">
          <div class="sg-swim-track-line"><div class="sg-swim-fill"></div></div>
          <span class="sg-swim-marker shark" >🦈</span>
          <span class="sg-swim-marker glen" >⭐</span>
          <span class="sg-swim-flag">🏁</span>
        </div>
        <span class="sg-swim-pill">⏱️ <span class="sg-s-time">0.00 dtk</span></span>
        <span class="sg-swim-pill best">🏆 <span class="sg-s-best">--</span></span>
        <span class="sg-swim-pill gold">🪙 <span class="sg-s-coin">0</span></span>
        <button type="button" class="sg-swim-exit">Keluar</button>
      </div>
      <div class="sg-swim-chips" aria-hidden="true"><span class="sg-swim-chip" style="--c:#0284c7"></span><span class="sg-swim-chip" style="--c:#10b981"></span><span class="sg-swim-chip" style="--c:#8b5cf6"></span></div>
      <div class="sg-swim-gate-prompt"><small class="sg-s-qsub">GERBANG PINTAR INGGRIS</small><span class="sg-s-q"></span></div>
      <div class="sg-swim-power"></div>
      <div class="sg-swim-toast"></div>
      <div class="sg-swim-count">3</div>
      <div class="sg-swim-hint">◀ ▶ Geser • ⬆ Lompat Ombak • ⬇ Menyelam • Ambil 🫧 & 🐬!</div>
      <div class="sg-swim-controls">
        <div class="sg-swim-lr">
          <button type="button" class="sg-swim-btn left" aria-label="Pindah kiri">◀</button>
          <button type="button" class="sg-swim-btn right" aria-label="Pindah kanan">▶</button>
        </div>
        <div class="sg-swim-ud">
          <button type="button" class="sg-swim-btn dive" aria-label="Menyelam">⬇</button>
          <button type="button" class="sg-swim-btn jump" aria-label="Lompat ombak">⬆</button>
        </div>
      </div>
      <div class="sg-swim-finish">
        <div class="sg-swim-card">
          <h2 class="sg-s-ftitle"></h2>
          <p class="sg-swim-sub sg-s-fsub"></p>
          <div class="sg-swim-record-badge sg-s-fbadge" style="display:none">🔥 REKOR BARU!</div>
          <div class="sg-swim-stats">
            <div class="sg-swim-stat"><b class="sg-s-ftime">0.00</b><span>Waktu</span></div>
            <div class="sg-swim-stat"><b class="sg-s-fcoins">+0</b><span>Koin</span></div>
            <div class="sg-swim-stat"><b class="sg-s-fgates">0/5</b><span>Gerbang</span></div>
          </div>
          <div class="sg-swim-actions">
            <button type="button" class="sg-swim-cta again">Main Lagi</button>
            <button type="button" class="sg-swim-cta back">Kembali</button>
          </div>
        </div>
      </div>
    `;
    ui.appendChild(root);
    this.hudRoot = root;

    this.speedEl = root.querySelector('.sg-swim-speed')!;
    this.uwEl = root.querySelector('.sg-swim-uw')!;
    this.timerEl = root.querySelector('.sg-s-time')!;
    this.bestEl = root.querySelector('.sg-s-best')!;
    this.coinEl = root.querySelector('.sg-s-coin')!;
    this.fillEl = root.querySelector('.sg-swim-fill')!;
    this.progressEl = root.querySelector('.sg-swim-progress')!;
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => {
        this.trackW = this.progressEl.clientWidth;
        this.lastGlenPx = this.lastSharkPx = -9999;
      });
      ro.observe(this.progressEl);
      this.ctx.onDispose(() => ro.disconnect());
    }
    this.glenMarkerEl = root.querySelector('.sg-swim-marker.glen')!;
    this.sharkMarkerEl = root.querySelector('.sg-swim-marker.shark')!;
    this.gatePromptEl = root.querySelector('.sg-swim-gate-prompt')!;
    this.gateSubEl = root.querySelector('.sg-s-qsub')!;
    this.gateQuestionEl = root.querySelector('.sg-s-q')!;
    this.chipsEl = root.querySelector('.sg-swim-chips')!;
    this.chipEls = [...root.querySelectorAll<HTMLElement>('.sg-swim-chip')];
    this.powerEl = root.querySelector('.sg-swim-power')!;
    this.toastEl = root.querySelector('.sg-swim-toast')!;
    this.countEl = root.querySelector('.sg-swim-count')!;
    this.hintEl = root.querySelector('.sg-swim-hint')!;
    this.finishEl = root.querySelector('.sg-swim-finish')!;
    this.finishTitleEl = root.querySelector('.sg-s-ftitle')!;
    this.finishSubEl = root.querySelector('.sg-s-fsub')!;
    this.finishBadgeEl = root.querySelector('.sg-s-fbadge')!;
    this.statTimeEl = root.querySelector('.sg-s-ftime')!;
    this.statCoinsEl = root.querySelector('.sg-s-fcoins')!;
    this.statGatesEl = root.querySelector('.sg-s-fgates')!;
    this.backBtnEl = root.querySelector('.sg-swim-cta.back')!;
    this.againBtnEl = root.querySelector('.sg-swim-cta.again')!;

    // pointerdown guarantees instant taps on iOS Safari even while TouchSource prevents default on touchstart.
    const bindAction = (el: Element, fn: () => void): void => {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        fn();
      });
      el.addEventListener('keydown', (e) => {
        const ke = e as KeyboardEvent;
        if (ke.code === 'Enter' || ke.code === 'Space') {
          ke.preventDefault();
          fn();
        }
      });
    };
    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'touchstart'] as const) {
      this.finishEl.addEventListener(ev, (e) => e.stopPropagation());
    }
    bindAction(root.querySelector('.sg-swim-btn.left')!, () => this.shiftLane(-1));
    bindAction(root.querySelector('.sg-swim-btn.right')!, () => this.shiftLane(1));
    bindAction(root.querySelector('.sg-swim-btn.jump')!, () => this.triggerJump());
    bindAction(root.querySelector('.sg-swim-btn.dive')!, () => this.triggerDive());
    bindAction(root.querySelector('.sg-swim-exit')!, () => this.exitSwim());
    bindAction(this.againBtnEl, () => this.resetRun(false));
    bindAction(this.backBtnEl, () => this.exitSwim());

    this.refreshBestLabel();
  }

  private refreshBestLabel(): void {
    const best = this.ctx.save.data.records.sharkSec;
    this.bestEl.textContent = best > 0 ? fmtSec(best) : '--';
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (this.phase !== 'swimming' || e.repeat) return;
    const k = e.code;
    if (k === 'ArrowLeft' || k === 'KeyA') {
      e.preventDefault();
      this.shiftLane(-1);
    } else if (k === 'ArrowRight' || k === 'KeyD') {
      e.preventDefault();
      this.shiftLane(1);
    } else if (k === 'Space' || k === 'ArrowUp' || k === 'KeyW') {
      e.preventDefault();
      this.triggerJump();
    } else if (k === 'ArrowDown' || k === 'KeyS') {
      e.preventDefault();
      this.triggerDive();
    }
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'swimming') return;
    if ((e.target as HTMLElement | null)?.closest('button')) return;
    if (this.swipeId !== null) return;
    this.swipeId = e.pointerId;
    this.swipeStartX = e.clientX;
    this.swipeStartY = e.clientY;
    this.swipeFired = false;
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (this.swipeId !== e.pointerId || this.swipeFired || this.phase !== 'swimming') return;
    const dx = e.clientX - this.swipeStartX;
    const dy = e.clientY - this.swipeStartY;
    if (Math.hypot(dx, dy) < 26) return;
    this.swipeFired = true;
    if (Math.abs(dx) >= Math.abs(dy)) this.shiftLane(dx > 0 ? 1 : -1);
    else if (dy < 0) this.triggerJump();
    else this.triggerDive();
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (this.swipeId === e.pointerId) {
      this.swipeId = null;
      this.swipeFired = false;
    }
  };

  private bindInputs(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('pointerdown', this.onPointerDown, { passive: true });
    window.addEventListener('pointermove', this.onPointerMove, { passive: true });
    window.addEventListener('pointerup', this.onPointerUp, { passive: true });
    window.addEventListener('pointercancel', this.onPointerUp, { passive: true });
  }

  private unbindInputs(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
  }

  private pollGamepad(): void {
    if (this.phase !== 'swimming' || typeof navigator === 'undefined' || !navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    let left = false;
    let right = false;
    let jump = false;
    let dive = false;
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (!p) continue;
      if ((p.axes[0] ?? 0) < -0.5 || p.buttons[14]?.pressed) left = true;
      if ((p.axes[0] ?? 0) > 0.5 || p.buttons[15]?.pressed) right = true;
      if (p.buttons[0]?.pressed || p.buttons[12]?.pressed) jump = true;
      if (p.buttons[1]?.pressed || p.buttons[13]?.pressed) dive = true;
    }
    if (left && !this.padPrevLeft) this.shiftLane(-1);
    if (right && !this.padPrevRight) this.shiftLane(1);
    if (jump && !this.padPrevJump) this.triggerJump();
    if (dive && !this.padPrevDive) this.triggerDive();
    this.padPrevLeft = left;
    this.padPrevRight = right;
    this.padPrevJump = jump;
    this.padPrevDive = dive;
  }

  private shiftLane(dir: -1 | 1): void {
    if (this.phase !== 'swimming') return;
    const next = Math.max(0, Math.min(2, this.lane + dir));
    if (next === this.lane) return;
    this.lane = next;
    this.playerTilt = -dir * 0.26;
    this.ctx.sfx.ollie();
  }

  private triggerJump(): void {
    if (this.phase !== 'swimming') return;
    if (this.playerY <= 0.12) {
      this.diveT = 0;
      this.playerY = Math.max(0, this.playerY);
      this.playerVy = JUMP_VEL;
      this.ctx.sfx.jump(false);
    }
  }

  private triggerDive(): void {
    if (this.phase !== 'swimming') return;
    if (this.playerY > 0.18) {
      this.playerVy = -14.5;
    }
    this.diveT = DIVE_DUR;
    this.diveCount++;
    this.ctx.sfx.ollie();
    this.ctx.fx.sparkles.burst(this.playerX, Math.max(0.2, this.playerY), this.playerZ, 12, 1.8, 0x72efdd, { life: 0.45, up: 1.4, gravity: 2 });
  }

  private showToast(msg: string, tone: 'turbo' | 'good' | 'oops' = 'turbo'): void {
    // Same toast still on screen: just extend it, never rewrite the DOM (a rewritten class restarts the CSS transition).
    const key = msg + tone;
    if (key !== this.toastKey || !this.toastEl.classList.contains('show')) {
      this.toastKey = key;
      setText(this.toastEl, msg);
      this.toastEl.className = `sg-swim-toast show${tone === 'good' ? ' good' : tone === 'oops' ? ' oops' : ''}`;
    }
    this.toastTimer = 1.35;
    this.toastCool = 2.5;
  }

  private resetRun(waitForGate: boolean): void {
    this.phase = waitForGate && !startGate.started ? 'waiting' : 'countdown';
    this.hudRoot.style.visibility = this.phase === 'waiting' ? 'hidden' : 'visible';
    this.countdownT = 3.1;
    this.lastCountLabel = '';
    this.lane = 1;
    this.playerX = LANES[1];
    this.playerY = 0;
    this.playerVy = 0;
    this.playerZ = 0;
    this.playerTilt = 0;
    this.diveT = 0;
    this.turboT = 0;
    this.turboExtra = 0;
    this.bubbleT = 0;
    this.dolphinT = 0;
    this.bubbleCount = 0;
    this.dolphinCount = 0;
    this.diveCount = 0;
    this.gateFocus = false;
    this.stumbleT = 0;
    this.invulnT = 0;
    this.elapsed = 0;
    this.trackCoins = 0;
    this.gateCoins = 0;
    this.gatesRight = 0;
    this.finishing = false;
    this.leaving = false;
    this.activeGateIdx = -1;
    this.splashTimer = 0;

    this.sharkLane = 2;
    this.sharkX = LANES[2];
    this.sharkY = 0;
    this.sharkVy = 0;
    this.sharkZ = -SharkRival.startLead;
    this.sharkFinishT = 0;
    this.sharkLaneCooldown = 0;
    this.rivalBurstT = 0;
    this.rivalBurstTimer = SharkRival.burstEvery * 0.45;
    this.rivalStumbleT = 0;
    this.sharkDiveT = 0;
    this.rivalPlan = new Uint8Array(this.obstacles.length);
    this.rivalSeed = (window as unknown as { __SG_TEST?: boolean }).__SG_TEST === true ? 12345 : (Math.random() * 2147483647) | 1;
    this.rivalSide = 0;
    this.rivalNoteCool = 0;
    this.sharkSpeedNow = SharkRival.pace;

    for (const o of this.obstacles) {
      o.hit = false;
      o.mesh.visible = true;
    }
    for (const it of this.items) {
      it.used = false;
      it.mesh.visible = true;
    }
    for (const c of this.coins) {
      c.taken = false;
      c.mesh.visible = true;
    }
    for (const g of this.gates) {
      g.resolved = false;
      for (const panel of g.panels) panel.visible = true;
    }

    this.bubbleShield.visible = false;
    this.speedEl.classList.remove('on');
    this.finishEl.classList.remove('show');
    this.gatePromptEl.classList.remove('show', 'focus');
    this.chipsEl.classList.remove('show');
    this.powerEl.classList.remove('show');
    this.toastEl.classList.remove('show');
    this.hintEl.classList.remove('hide');
    this.coinEl.textContent = '0';
    this.timerEl.textContent = '0.00 dtk';
    this.lastTimeTxt = '';
    this.hudTimeAcc = 0;
    this.toastKey = '';
    this.toastCool = 0;
    this.lastFill = -1;
    this.trackW = this.progressEl.clientWidth;
    this.placeProgress(0, 0);

    this.swimK = 1;
    this.diveK = 0;
    this.uwK = 0;
    this.wasUnder = false;
    this.poseSwimmer(0, Math.PI, 0, true, 0);
    this.shark.root.position.set(this.sharkX, -0.25, this.sharkZ);
    this.camX = 0;
    this.camFov = 50;
    this.updateCameraPose(1);
    this.ctx.cameraRig.setArenaPose(this.camPose, this.camFov);
  }

  private exitSwim(): void {
    if (this.leaving) return;
    this.leaving = true;
    void leaveSharkSwim(this.ctx.game);
  }

  private updateCameraPose(dt: number): void {
    const k = 1 - Math.exp(-Math.min(1, dt * 8));
    this.camX += (this.playerX * 0.56 - this.camX) * k;

    const portrait = typeof window !== 'undefined' && window.innerWidth / Math.max(1, window.innerHeight) < 0.85;
    const baseFov = portrait ? 55 : 50;
    // Diving keeps the full forward speed, so it also keeps the "fast" feel (a little extra FOV, never a slowdown).
    const targetFov = this.bubbleT > 0 || this.turboT > 0 ? baseFov + 5 : this.diveT > 0 ? baseFov + 3 : baseFov;
    this.camFov += (targetFov - this.camFov) * (1 - Math.exp(-Math.min(1, dt * 6)));

    const backZ = portrait ? 5.7 : 5.0;
    const shake = this.stumbleT > 0.25 && !this.ctx.save.data.settings.reduceShake ? Math.sin(this.totalTime * 55) * 0.12 : 0;
    this.camPose[0] = this.camX + shake;
    this.camPose[1] = 3.0 + Math.max(-0.25, this.playerY * 0.58);
    this.camPose[2] = this.playerZ + backZ;
    this.camPose[3] = this.camX * 0.72;
    this.camPose[4] = -0.1 + Math.max(-0.35, this.playerY * 0.45);
    this.camPose[5] = this.playerZ - 5.5;
    this.ctx.cameraRig.setArenaPose(this.camPose, this.camFov);
  }

  fixedUpdate(dt: number): void {
    this.pollGamepad();

    if (this.phase === 'waiting') {
      if (startGate.started) {
        this.phase = 'countdown';
        this.hudRoot.style.visibility = 'visible';
      }
      this.ctx.player.setExternalPose(this.playerX, 0, this.playerZ, Math.PI, 0, true, 0, 0, false, true, 0);
      return;
    }

    if (this.phase === 'countdown') {
      this.countdownT -= dt;
      const label = this.countdownT > 2 ? '3' : this.countdownT > 1 ? '2' : this.countdownT > 0 ? '1' : 'RENANG!';
      if (label !== this.lastCountLabel) {
        this.lastCountLabel = label;
        this.countEl.textContent = label;
        this.countEl.classList.add('show');
        if (label === 'RENANG!') {
          this.ctx.sfx.battleStart();
          this.phase = 'swimming';
          this.hintEl.classList.add('hide');
        } else {
          this.ctx.sfx.blip();
        }
      }
      this.poseSwimmer(dt, Math.PI, 0, false, 0);
      return;
    }

    if (this.phase === 'finished') {
      this.swimK = 0;
      this.diveK = 0;
      this.ctx.player.setExternalSwim(0, 0, 0, 0);
      this.setUnderwater(0, dt);
      this.ctx.player.setExternalPose(this.playerX, 0.25, this.playerZ, 0, 0, false, 0, 0, false, false, 0);
      return;
    }

    this.elapsed += dt;
    if (this.elapsed > 0.65 && this.countEl.classList.contains('show')) {
      this.countEl.classList.remove('show');
    }
    if (this.turboT > 0) this.turboT = Math.max(0, this.turboT - dt);
    if (this.bubbleT > 0) this.bubbleT = Math.max(0, this.bubbleT - dt);
    if (this.dolphinT > 0) this.dolphinT = Math.max(0, this.dolphinT - dt);
    if (this.diveT > 0) this.diveT = Math.max(0, this.diveT - dt);
    if (this.stumbleT > 0) this.stumbleT = Math.max(0, this.stumbleT - dt);
    if (this.invulnT > 0) this.invulnT = Math.max(0, this.invulnT - dt);

    const hasBubble = this.bubbleT > 0;
    setCls(this.speedEl, 'on', this.turboT > 0 || hasBubble);

    let speed = BASE_SPEED;
    if (hasBubble) speed += BUBBLE_SPEED_EXTRA;
    else if (this.turboT > 0) speed += this.turboExtra;
    if (this.gateFocus) speed *= GATE_FOCUS_MULT;
    if (this.stumbleT > 0 && !hasBubble) speed *= STUMBLE_MULT;

    const prevZ = this.playerZ;
    this.speedNow = speed; // diving never changes it: only obstacle hits (stumble), gate focus and turbo do
    this.playerZ -= speed * dt;

    const targetX = LANES[this.lane];
    const xLerp = 1 - Math.exp(-16 * dt);
    const dx = targetX - this.playerX;
    this.playerX += dx * xLerp;
    this.playerTilt += (Math.max(-0.32, Math.min(0.32, -dx * 0.2)) - this.playerTilt) * (1 - Math.exp(-14 * dt));

    // Vertical physics: jump arc > surface swim > underwater dive!
    if (this.playerY > 0.02 || this.playerVy > 0) {
      this.playerY += this.playerVy * dt;
      this.playerVy -= GRAVITY * dt;
      if (this.playerY <= 0) {
        this.playerY = 0;
        this.playerVy = 0;
        this.ctx.sfx.land(0.45);
        this.ctx.fx.sparkles.burst(this.playerX, 0.2, this.playerZ, 12, 1.8, 0xe0fbff, { life: 0.45, up: 1.6, gravity: 3 });
      }
    } else {
      const targetY = this.diveT > 0 ? DIVE_Y : 0;
      this.playerY += (targetY - this.playerY) * (1 - Math.exp(-14 * dt));
    }

    const yaw = Math.PI - dx * 0.12;
    const auraLvl = this.dolphinT > 0 ? 1.8 : hasBubble ? 1.4 : this.turboT > 0 ? 1.0 : 0;
    this.poseSwimmer(dt, yaw, speed, false, auraLvl);

    // Bubble shield visual hugs Superglen smoothly.
    this.bubbleShield.visible = hasBubble;
    if (hasBubble) {
      this.bubbleShield.position.set(this.playerX, this.playerY + 0.65, this.playerZ);
      const bs = 1 + 0.05 * Math.sin(this.totalTime * 8);
      this.bubbleShield.scale.setScalar(bs);
    }

    // Sparkling ocean splash / bubble wake trail!
    this.splashTimer -= dt;
    if (this.splashTimer <= 0) {
      this.splashTimer = hasBubble || this.dolphinT > 0 ? 0.09 : 0.18;
      const col = hasBubble ? 0x00f5d4 : this.dolphinT > 0 ? 0xffd166 : 0xe0fbff;
      this.ctx.fx.sparkles.burst(this.playerX, Math.max(0.15, this.playerY + 0.25), this.playerZ + 0.55, 4, 0.8, col, { life: 0.36, up: 0.9, gravity: 1.6 });
      this.ctx.fx.sparkles.burst(this.sharkX, 0.15, this.sharkZ + 0.8, 3, 0.7, 0xcffafe, { life: 0.34, up: 0.8, gravity: 1.6 });
    }

    this.checkCoins();
    this.checkOceanItems();
    this.checkObstacles();
    this.checkEnglishGates(prevZ);
    this.stepShark(dt);

    if (this.playerZ <= -TRACK_LEN && !this.finishing) {
      this.finishSwim();
    }
  }

  /**
   * Pose Glen / Superglen: flat in the water (prone, back just above the surface) while swimming, upright only for jumps.
   * Also runs the stroke clock, hand splashes, the dive bubbles and the underwater tint.
   */
  private poseSwimmer(dt: number, yaw: number, speed: number, snap: boolean, aura: number): void {
    const swimming = this.playerY <= 0.25 && this.dolphinT <= 0;
    this.swimK += ((swimming ? 1 : 0) - this.swimK) * (1 - Math.exp(-dt * 12));
    this.diveK += ((this.diveT > 0 ? 1 : 0) - this.diveK) * (1 - Math.exp(-dt * 7));
    this.swimClock += dt * (this.phase === 'swimming' ? 1.15 * (this.turboT > 0 || this.bubbleT > 0 ? 1.4 : 1) : 0.4);
    const k = this.swimK;
    const roll = Math.sin(this.swimClock * Math.PI * 2 + 0.6) * 0.2 - this.playerTilt * 0.9;
    this.ctx.player.setExternalPose(this.playerX, this.playerY - SWIM_SINK * k, this.playerZ, yaw, speed, true, this.playerVy, 0, snap, false, aura);
    this.ctx.player.setExternalSwim(k, this.diveK, this.swimClock, roll);

    const under = this.playerY < -0.3;
    this.setUnderwater(under ? 1 : 0, dt);
    if (this.phase !== 'swimming') {
      this.wasUnder = under;
      return;
    }
    const fx = this.ctx.fx.sparkles;
    // Entering / leaving the water: a ring of splash at the surface.
    if (under !== this.wasUnder) {
      this.wasUnder = under;
      fx.burst(this.playerX, 0.1, this.playerZ, under ? 22 : 26, under ? 2.4 : 3.0, 0xe8fdff, { life: 0.6, up: under ? 2.2 : 2.8, gravity: 5 });
      fx.burst(this.playerX, 0.05, this.playerZ, 12, 1.2, 0x72efdd, { life: 0.5, up: 0.4, gravity: 1 });
      if (!under) this.ctx.sfx.land(0.4);
    }
    if (k > 0.6) {
      // A hand enters the water ahead of the head once per stroke (left and right alternate): splash.
      const c2 = this.swimClock * 2;
      const idx = Math.floor(c2);
      if (idx !== this.lastArmSplash) {
        this.lastArmSplash = idx;
        if (!under) {
          const sx = this.playerX + (idx % 2 === 0 ? -0.28 : 0.28);
          fx.burst(sx, 0.08, this.playerZ - 0.75, 4, 1.1, 0xf2feff, { life: 0.4, up: 1.4, gravity: 4 });
        }
      }
    }
    // Bubbles rising from the diver.
    this.bubbleTimer -= dt;
    if (under && this.bubbleTimer <= 0) {
      this.bubbleTimer = 0.07;
      fx.burst(this.playerX, this.playerY + 0.1, this.playerZ - 0.3, 2, 0.5, 0xbdf3ff, { life: 1.1, up: 0.9, gravity: -2.2 });
    }
  }

  private setUnderwater(target: number, dt: number): void {
    this.uwK += (target - this.uwK) * (1 - Math.exp(-dt * 9));
    const v = this.uwK < 0.01 ? '0' : this.uwK.toFixed(2);
    if (v !== this.lastUw) {
      this.lastUw = v;
      this.uwEl.style.opacity = v;
    }
  }

  private checkCoins(): void {
    for (let i = 0; i < this.coins.length; i++) {
      const c = this.coins[i];
      if (c.taken) continue;
      if (Math.abs(c.z - this.playerZ) < 1.35 && Math.abs(LANES[c.lane] - this.playerX) < 1.2 && Math.abs(c.y - (this.playerY + 0.6)) < 1.35) {
        c.taken = true;
        c.mesh.visible = false;
        this.trackCoins++;
        this.coinEl.textContent = String(this.trackCoins + this.gateCoins);
        this.ctx.sfx.coin();
        this.ctx.fx.sparkles.burst(LANES[c.lane], c.y, c.z, 8, 1.4, 0xffd166, { life: 0.45, up: 1.5, gravity: 3 });
      }
    }
  }

  private checkOceanItems(): void {
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (it.used) continue;
      if (Math.abs(it.z - this.playerZ) > 1.7 || Math.abs(LANES[it.lane] - this.playerX) > 1.2) continue;

      if (it.kind === 'bubble') {
        it.used = true;
        it.mesh.visible = false;
        this.bubbleCount++;
        this.bubbleT = BUBBLE_DUR;
        this.stumbleT = 0;
        this.invulnT = Math.max(this.invulnT, BUBBLE_DUR + 0.4);
        this.ctx.sfx.ringPass();
        this.ctx.sfx.bling();
        this.ctx.fx.sparkles.burst(this.playerX, 0.9, this.playerZ, 26, 2.8, 0x00f5d4, { life: 0.75, up: 2.8, gravity: 1.8 });
        this.showToast('🫧 GELEMBUNG TURBO!', 'good');
      } else if (it.kind === 'ring') {
        it.used = true;
        this.dolphinCount++;
        this.dolphinT = 1.25;
        this.diveT = 0;
        this.invulnT = Math.max(this.invulnT, 1.25);
        this.playerY = Math.max(0.1, this.playerY);
        this.playerVy = DOLPHIN_JUMP_VEL;
        this.ctx.player.triggerExternalFlip();
        this.ctx.sfx.jump(true);
        this.ctx.sfx.bling();
        this.ctx.fx.sparkles.burst(this.playerX, 1.1, this.playerZ, 28, 3.0, 0xffd166, { life: 0.75, up: 3.2, gravity: 2.0 });
        this.showToast('🐬 LOMPAT LUMBA-LUMBA!', 'turbo');
      }
    }
  }

  private checkObstacles(): void {
    for (let i = 0; i < this.obstacles.length; i++) {
      const o = this.obstacles[i];
      if (o.hit) continue;
      const zDist = Math.abs(o.z - this.playerZ);
      const xDist = Math.abs(LANES[o.lane] - this.playerX);
      if (zDist >= 0.95 || xDist >= 0.92) continue;

      // Gelembung Turbo splashes safely through ANY obstacle with joyful sparkles!
      if (this.bubbleT > 0) {
        o.hit = true;
        o.mesh.visible = false;
        this.ctx.sfx.blip();
        this.ctx.fx.sparkles.burst(LANES[o.lane], 0.8, o.z, 16, 2.2, 0x72efdd, { life: 0.55, up: 2.2, gravity: 2 });
        continue;
      }

      if (this.invulnT > 0) continue;

      let collided = false;
      if (o.kind === 'float') collided = this.playerY < 0.55 && this.playerY > -0.45;
      else if (o.kind === 'rope') collided = this.playerY > -0.42 && this.playerY < 2.2;
      else collided = this.playerY < 1.95;

      if (collided) {
        o.hit = true;
        o.mesh.visible = false;
        this.stumbleT = SharkHitPenalty.dur;
        this.invulnT = 1.1;
        this.turboT = 0;
        this.ctx.sfx.thump();
        this.ctx.fx.stars.show(this.ctx.player.visualPosition, 0.85, 0.7);
        this.showToast(o.kind === 'rope' ? 'Tekan ⬇ untuk menyelam!' : 'Awas! Lompat atau geser!', 'oops');
        break;
      }
    }
  }

  private checkEnglishGates(prevZ: number): void {
    let nearIdx = -1;
    let focusNow = false;
    for (let i = 0; i < this.gates.length; i++) {
      const g = this.gates[i];
      if (g.resolved) continue;
      const distAhead = this.playerZ - g.z;
      if (distAhead > 0 && distAhead < 65 && nearIdx === -1) {
        nearIdx = i;
        if (distAhead < 34) focusNow = true;
      }
      if (prevZ >= g.z && this.playerZ <= g.z) {
        g.resolved = true;
        const chosenLane = this.lane;
        g.panels[chosenLane].visible = false;
        if (chosenLane === g.correctLane) {
          this.gatesRight++;
          this.gateCoins += GATE_BONUS;
          this.coinEl.textContent = String(this.trackCoins + this.gateCoins);
          this.turboT = 2.1;
          this.turboExtra = SUPER_TURBO_EXTRA;
          this.ctx.sfx.quizRight();
          this.ctx.sfx.bling();
          this.ctx.fx.sparkles.burst(this.playerX, 1.4, g.z, 28, 3.2, 0x00f5d4, { life: 0.9, up: 3, gravity: 3 });
          this.showToast(`PINTAR! +${GATE_BONUS} Koin 🌊`, 'good');
          this.gateVoice.praise();
        } else {
          this.ctx.sfx.quizWrong();
          this.showToast(`Jawabannya ${g.answer}! Semangat!`, 'oops');
          this.gateVoice.retry();
        }
      }
    }
    this.gateFocus = focusNow;
    if (nearIdx !== this.activeGateIdx) {
      this.activeGateIdx = nearIdx;
      if (nearIdx >= 0) {
        setText(this.gateQuestionEl, this.gates[nearIdx].word);
        this.gatePromptEl.classList.add('show');
        const opts = this.gates[nearIdx].options;
        for (let i = 0; i < 3; i++) this.chipEls[i].textContent = String(opts[i]);
        this.chipsEl.classList.add('show');
        this.chipLane = -2;
        this.gateVoice.ask(englishGateClips(this.gates[nearIdx].answer));
      } else {
        this.gatePromptEl.classList.remove('show', 'focus');
        this.chipsEl.classList.remove('show');
      }
    }
    if (nearIdx >= 0) {
      if (this.chipLane !== this.lane) {
        this.chipLane = this.lane;
        for (let i = 0; i < 3; i++) setCls(this.chipEls[i], 'on', i === this.lane);
      }
      setCls(this.gatePromptEl, 'focus', focusNow);
      setText(this.gateSubEl, focusNow ? 'FOKUS! PILIH ANGKA YANG BENAR' : 'GERBANG PINTAR INGGRIS');
    }
  }

  /** Bar as scaleX and markers as translate3d (compositor only, no layout); written only when the value changed. */
  private placeProgress(gp: number, sp: number): void {
    const fill = Math.round(gp * 400) / 400;
    if (fill !== this.lastFill) {
      this.lastFill = fill;
      this.fillEl.style.transform = `scaleX(${fill})`;
    }
    const w = this.trackW;
    const gx = Math.round(w * (0.06 + gp * 0.84));
    if (gx !== this.lastGlenPx) {
      this.lastGlenPx = gx;
      this.glenMarkerEl.style.transform = `translate3d(${gx}px,-50%,0) translateX(-50%)`;
    }
    const sx = Math.round(w * (0.06 + sp * 0.84));
    if (sx !== this.lastSharkPx) {
      this.lastSharkPx = sx;
      this.sharkMarkerEl.style.transform = `translate3d(${sx}px,-50%,0) translateX(-50%)`;
    }
  }

  private rivalRand(): number {
    this.rivalSeed = (Math.imul(this.rivalSeed, 1664525) + 1013904223) >>> 0;
    return this.rivalSeed / 4294967296;
  }

  private stepShark(dt: number): void {
    const R = SharkRival;
    if (this.sharkLaneCooldown > 0) this.sharkLaneCooldown -= dt;
    if (this.rivalStumbleT > 0) this.rivalStumbleT -= dt;
    if (this.rivalNoteCool > 0) this.rivalNoteCool -= dt;
    if (this.toastCool > 0) this.toastCool -= dt;
    if (this.sharkDiveT > 0) this.sharkDiveT -= dt;

    let hazardFloat = false;
    let hazardReef = false;
    let hazardRope = false;
    for (let i = 0; i < this.obstacles.length; i++) {
      const o = this.obstacles[i];
      const ahead = this.sharkZ - o.z;
      if (o.lane !== this.sharkLane || ahead > 6.5 || ahead < -0.6) continue;
      if (this.rivalPlan[i] === 0) this.rivalPlan[i] = this.rivalRand() < R.stumbleChance ? 2 : 1;
      if (this.rivalPlan[i] === 2) {
        // Misjudged it: swims straight in and gets bonked (dizzy stars); the child can catch up.
        const hit = o.kind === 'float' ? this.sharkY < 0.55 && this.sharkY > -0.45 : o.kind === 'rope' ? this.sharkY > -0.42 && this.sharkY < 2.2 : this.sharkY < 1.95;
        if (ahead < 0.6 && hit) {
          this.rivalPlan[i] = 3;
          this.rivalStumbleT = R.stumbleDur;
          this.ctx.fx.stars.show(this.shark.root.position, 0.8, 0.6);
        }
        continue;
      }
      if (this.rivalPlan[i] === 1 && ahead > 0) {
        if (o.kind === 'float') hazardFloat = true;
        else if (o.kind === 'reef') hazardReef = true;
        else if (ahead < 4.8) hazardRope = true;
      }
    }
    if (hazardReef && this.sharkLaneCooldown <= 0) {
      const candidates = this.sharkLane === 1 ? [0, 2] : [1];
      for (const c of candidates) {
        const blocked = this.obstacles.some((o) => o.kind === 'reef' && o.lane === c && this.sharkZ - o.z > -1 && this.sharkZ - o.z < 8);
        if (!blocked) {
          this.sharkLane = c;
          this.sharkLaneCooldown = 0.6;
          break;
        }
      }
    } else if (hazardFloat && this.sharkY <= 0.02 && this.sharkY > -0.1) {
      this.sharkVy = 9.0;
    }
    // Ropes: the shark dives under them like the child does (same dive time).
    if (hazardRope && this.sharkDiveT <= 0.2) this.sharkDiveT = DIVE_DUR;

    // Speed: rubber band around the child (catches up when behind, eases a little when far ahead) + bubble turbo + gate hesitation.
    const lead = this.sharkZ - this.playerZ; // metres the child is ahead
    let sSpeed = rivalBandSpeed(R, lead);
    if (this.rivalBurstT > 0) {
      this.rivalBurstT -= dt;
      sSpeed += R.burstExtra;
      this.ctx.fx.sparkles.burst(this.sharkX, 0.2, this.sharkZ + 1.0, 1, 0.9, 0x72efdd, { life: 0.4, up: 0.8, gravity: -0.5 });
    } else {
      this.rivalBurstTimer -= dt;
      if (this.rivalBurstTimer <= 0) {
        this.rivalBurstTimer = R.burstEvery * (0.7 + 0.6 * this.rivalRand());
        if (lead > -R.burstMaxAhead) {
          this.rivalBurstT = R.burstDur;
          if (this.toastTimer <= 0 && this.toastCool <= 0) this.showToast('Hiu Biru gelembung turbo! 🫧', 'oops');
        }
      }
    }
    for (let i = 0; i < this.gates.length; i++) {
      const dz = this.sharkZ - this.gates[i].z;
      if (dz > 0 && dz < R.gateSlowDist) {
        sSpeed *= R.gateSlowMult;
        break;
      }
    }
    if (this.rivalStumbleT > 0) sSpeed *= R.stumbleMult;
    this.sharkSpeedNow = sSpeed;

    // Overtake notes (with hysteresis) so the child feels the race.
    const side = lead > 4 ? 1 : lead < -4 ? -1 : this.rivalSide;
    if (side !== this.rivalSide) {
      if (this.rivalSide !== 0 && this.rivalNoteCool <= 0 && this.toastTimer <= 0 && this.toastCool <= 0) {
        this.showToast(side === 1 ? 'Kamu menyalip Hiu Biru! 🏁' : 'Hiu Biru menyalip! Ayo kejar! 🦈', side === 1 ? 'good' : 'oops');
        this.rivalNoteCool = 5;
      }
      this.rivalSide = side;
    }

    this.sharkZ -= sSpeed * dt;
    if (this.sharkZ <= -TRACK_LEN && this.sharkFinishT === 0) {
      this.sharkFinishT = this.elapsed;
    }

    this.sharkX += (LANES[this.sharkLane] - this.sharkX) * (1 - Math.exp(-10 * dt));
    if (this.sharkY > 0.02 || this.sharkVy > 0) {
      this.sharkY += this.sharkVy * dt;
      this.sharkVy -= GRAVITY * dt;
      if (this.sharkY < 0) {
        this.sharkY = 0;
        this.sharkVy = 0;
      }
    } else {
      const ty = this.sharkDiveT > 0 ? DIVE_Y : 0;
      this.sharkY += (ty - this.sharkY) * (1 - Math.exp(-14 * dt));
    }
    this.shark.root.position.set(this.sharkX, -0.22 + this.sharkY, this.sharkZ);
  }

  private finishSwim(): void {
    this.finishing = true;
    this.phase = 'finished';
    this.bubbleT = 0;
    this.dolphinT = 0;
    this.diveT = 0;
    this.gateFocus = false;
    this.bubbleShield.visible = false;
    this.speedEl.classList.remove('on');
    this.gatePromptEl.classList.remove('show', 'focus');
    this.chipsEl.classList.remove('show');
    this.powerEl.classList.remove('show');
    this.countEl.classList.remove('show');
    this.toastEl.classList.remove('show');

    const won = this.sharkFinishT === 0 || this.elapsed <= this.sharkFinishT;
    const firstStoryWin = this.isStoryRun && !this.ctx.save.isChapterDone('bab11');
    if (firstStoryWin) {
      this.ctx.save.markChapterDone('bab11');
      this.ctx.save.setBab11('', 3);
    }
    const reward = (firstStoryWin ? 25 : won ? WIN_BONUS : FINISH_BONUS) + this.trackCoins + this.gateCoins;
    this.ctx.save.addCoins(reward);
    const isNewRecord = this.ctx.save.recordBestTime('sharkSec', this.elapsed);
    this.refreshBestLabel();

    this.ctx.sfx.fanfare();
    this.ctx.fx.sparkles.burst(this.playerX, 1.6, this.playerZ, 45, 4.5, 0x00f5d4, { life: 1.4, up: 4.5, gravity: 3 });

    this.finishTitleEl.textContent = won ? '🏆 MENANG! Perenang Tercepat!' : '🌟 HEBAT! Sampai Garis Finis!';
    this.finishSubEl.textContent = firstStoryWin
      ? 'Hiu Biru kagum sekali dan sekarang jadi sahabat lautan Superglen!'
      : won
        ? 'Hiu Biru terpukau dengan kecepatan renang Superglen!'
        : 'Seru sekali! Ayo berenang lagi untuk mengalahkan Hiu Biru!';
    this.finishBadgeEl.style.display = isNewRecord ? 'inline-block' : 'none';
    this.statTimeEl.textContent = fmtSec(this.elapsed);
    this.statCoinsEl.textContent = `+${reward}`;
    this.statGatesEl.textContent = `${this.gatesRight}/${this.gates.length}`;
    this.backBtnEl.textContent = firstStoryWin ? 'Lanjut Cerita' : 'Kembali';
    // First story clear: only one big button, so a 5-year-old continues the story instead of replaying by accident.
    this.againBtnEl.style.display = firstStoryWin ? 'none' : '';
    this.finishEl.classList.add('show');
  }

  update(dt: number): void {
    this.totalTime += dt;

    const vp = this.ctx.player.visualPosition;
    if (this.follower) this.follower.follow(vp);
    else {
      this.sun.position.copy(vp).add(this.sunOffset);
      this.sun.target.position.copy(vp);
    }

    if (this.waterMap) this.waterMap.offset.y = (this.totalTime * 0.25) % 1;
    if (this.waterBump) this.waterBump.offset.y = (this.totalTime * 0.32) % 1;
    this.polish?.update(dt);

    const spin = this.totalTime * 3.4;
    for (let i = 0; i < this.coins.length; i++) {
      const c = this.coins[i];
      if (!c.taken) c.mesh.rotation.y = spin + i * 0.4;
    }

    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (it.used && it.kind === 'bubble') continue;
      if (it.kind === 'bubble') {
        it.mesh.rotation.y = this.totalTime * 2.2 + i;
        it.mesh.position.y = 0.95 + Math.sin(this.totalTime * 3.5 + i) * 0.16;
      } else {
        const s = 1 + 0.06 * Math.sin(this.totalTime * 4.6 + i);
        it.mesh.scale.set(s, s, 1);
      }
    }

    if (this.phase === 'swimming') {
      this.shark.updateSwim(dt, 10.5 * Math.max(0.85, Math.min(1.4, this.sharkSpeedNow / SharkRival.pace)), Math.max(0, this.sharkY));
      // Timer text at ~10 Hz; bar and markers only when their pixel position changed.
      this.hudTimeAcc += dt;
      if (this.hudTimeAcc >= 0.1 || this.lastTimeTxt === '') {
        this.hudTimeAcc = 0;
        const tt = fmtSec(this.elapsed);
        if (tt !== this.lastTimeTxt) {
          this.lastTimeTxt = tt;
          this.timerEl.textContent = tt;
        }
      }
      this.placeProgress(Math.max(0, Math.min(1, -this.playerZ / TRACK_LEN)), Math.max(0, Math.min(1, -this.sharkZ / TRACK_LEN)));

      if (this.bubbleT > 0) {
        setText(this.powerEl, `🫧 GELEMBUNG ${Math.ceil(this.bubbleT)} dtk`);
        setCls(this.powerEl, 'show', true);
      } else if (this.dolphinT > 0) {
        setText(this.powerEl, '🐬 LOMPAT LUMBA-LUMBA!');
        setCls(this.powerEl, 'show', true);
      } else if (this.diveT > 0) {
        setText(this.powerEl, '🌊 MENYELAM!');
        setCls(this.powerEl, 'show', true);
      } else {
        setCls(this.powerEl, 'show', false);
      }
    } else {
      this.shark.updateIdle(dt);
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.remove('show');
    }

    this.updateCameraPose(dt);

    const info = this.ctx.game.debugInfo;
    info.swimState = this.phase;
    info.lane = this.lane;
    info.progress = Math.round(Math.max(0, Math.min(100, (-this.playerZ / TRACK_LEN) * 100)));
    info.coins = this.trackCoins + this.gateCoins;
    info.gatesRight = this.gatesRight;
    info.elapsed = Math.round(this.elapsed * 100) / 100;
  }

  dispose(): void {}
}
