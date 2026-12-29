import * as THREE from 'three';
import { Quality } from '../../core/Quality';
import { ShadowFollower } from '../../core/ShadowSnap';
import { startGate } from '../../core/StartGate';
import { GateVoice, mathGateClips } from '../../audio/GateVoice';
import type { Level, LevelContext } from '../Level';
import { applySky } from '../kota/Sky';
import { mountWorldVisualPolish, type WorldPolishHandle } from '../../fx/WorldVisualPolish';
import { natureAsset } from '../kota/CityNature';
import { cheetahStoryMode, leaveCheetahRace } from '../progress';
import { CheetahModel } from './CheetahModel';
import {
  addOverheadBunting,
  buildSavanaMesas,
  makeSavannaGrassTextures,
  makeSavannaLogTexture,
  makeSavannaTrackTextures,
  mountSavanaNature,
  type SavanaProp,
} from './SavanaAssets';
import { CheetahRival, HitPenalty, rivalBandSpeed } from '../../config/miniRivals';
import './cheetah.css';

const LANES = [-2.5, 0, 2.5] as const;
const TRACK_LEN = 680;
const TRACK_HALF_W = 4.6;
// Subway-Surfers-paced speed tailored for a 5-year-old (~58–68 s across 680 m).
const BASE_SPEED = 9.4;
const TURBO_EXTRA = 3.2;
const SUPER_TURBO_EXTRA = 4.2;
const FLY_SPEED_EXTRA = 3.6;
const GATE_FOCUS_MULT = 0.66;
const STUMBLE_MULT = HitPenalty.mult;
const JUMP_VEL = 10.6;
const BARONGSAI_JUMP_VEL = 15.2;
const GRAVITY = 27.5;
const FAST_DROP_VEL = -14.0;
const FLY_ALT = 3.9;
const FLY_DURATION = 5.4;
const WIN_BONUS = 15;
const FINISH_BONUS = 10;
const GATE_BONUS = 5;

type RacePhase = 'waiting' | 'countdown' | 'running' | 'finished';

interface Obstacle {
  kind: 'log' | 'rock';
  lane: number;
  z: number;
  hit: boolean;
  mesh: THREE.Object3D;
}

interface BoostPad {
  lane: number;
  z: number;
  used: boolean;
  mesh: THREE.Mesh;
}

interface PowerItem {
  kind: 'drum' | 'wings';
  lane: number;
  z: number;
  used: boolean;
  mesh: THREE.Group;
}

interface TrackCoin {
  lane: number;
  z: number;
  y: number;
  taken: boolean;
  mesh: THREE.Mesh;
}

interface SmartGate {
  z: number;
  question: string;
  answer: number;
  correctLane: number;
  options: [number, number, number];
  resolved: boolean;
  panels: [THREE.Mesh, THREE.Mesh, THREE.Mesh];
}

interface MathPrompt {
  q: string;
  ans: number;
}

const MATH_EASY: readonly MathPrompt[] = [
  { q: '1 + 1 = ?', ans: 2 },
  { q: '1 + 2 = ?', ans: 3 },
  { q: '2 + 1 = ?', ans: 3 },
  { q: '2 + 2 = ?', ans: 4 },
  { q: '3 + 1 = ?', ans: 4 },
  { q: '2 + 3 = ?', ans: 5 },
  { q: '4 + 1 = ?', ans: 5 },
];

const MATH_MED: readonly MathPrompt[] = [
  { q: '3 + 2 = ?', ans: 5 },
  { q: '3 + 3 = ?', ans: 6 },
  { q: '4 + 2 = ?', ans: 6 },
  { q: '5 + 1 = ?', ans: 6 },
  { q: '4 + 3 = ?', ans: 7 },
  { q: '5 + 2 = ?', ans: 7 },
  { q: '4 + 4 = ?', ans: 8 },
  { q: '5 + 3 = ?', ans: 8 },
  { q: '5 + 4 = ?', ans: 9 },
  { q: '5 + 5 = ?', ans: 10 },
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
      g.fillStyle = '#ffd166';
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
        g.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#18181b';
        g.fillRect(x * cell, y * cell, cell, cell);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeBoostTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#00f5d4');
    grad.addColorStop(0.5, '#00bbf9');
    grad.addColorStop(1, '#ffd166');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 256);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 14;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const y of [62, 132, 202]) {
      g.beginPath();
      g.moveTo(26, y + 20);
      g.lineTo(64, y - 18);
      g.lineTo(102, y + 20);
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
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
 * Chapter 9 / Mini-Game 1: Balapan Cheetah Lincah (HD Savanna 3-lane runner).
 * Subway-Surfers pacing & zoomed-in heroic camera across a 680 m savanna course with
 * 5 kid-friendly Fokus Pintar math gates, Drum Lompat Barongsai flip launchers,
 * Sayap Terbang sky-flight items + aerial coin trails, sculpted PBR Cheetah Lincah, and Best Time records.
 */
export class CheetahRaceLevel implements Level {
  readonly id = 'cheetah-race';
  readonly spawn = { x: 0, y: 0, z: 0, yaw: Math.PI };

  private ctx!: LevelContext;
  private cheetah!: CheetahModel;
  private sun!: THREE.DirectionalLight;
  private polish: WorldPolishHandle | null = null;
  private follower: ShadowFollower | null = null;
  private readonly sunOffset = new THREE.Vector3(24, 34, 18);
  private readonly obstacles: Obstacle[] = [];
  private readonly pads: BoostPad[] = [];
  private readonly items: PowerItem[] = [];
  private readonly coins: TrackCoin[] = [];
  private readonly gates: SmartGate[] = [];
  private readonly disposables: { dispose(): void }[] = [];

  // Pre-allocated camera pose [cx, cy, cz, lx, ly, lz] (zero per-frame allocs).
  private readonly camPose: [number, number, number, number, number, number] = [0, 2.65, 4.35, 0, 1.32, -11];
  private camX = 0;
  private camFov = 50;
  private dustTimer = 0;

  // Player lane-runner state
  private phase: RacePhase = 'waiting';
  private countdownT = 3.2;
  private lastCountLabel = '';
  private lane = 1;
  private playerX = 0;
  private playerY = 0;
  private playerVy = 0;
  private playerZ = 0;
  private playerTilt = 0;
  private turboT = 0;
  private turboExtra = 0;
  private flyT = 0;
  private barongsaiT = 0;
  private barongsaiCount = 0;
  private flyCount = 0;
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

  // Cheetah rival state
  private cheetahLane = 2;
  private cheetahX: number = LANES[2];
  private cheetahY = 0;
  private cheetahVy = 0;
  private cheetahZ = 0;
  private cheetahFinishT = 0;
  private cheetahLaneCooldown = 0;
  /** Rival AI (see config/miniRivals.ts): sprint clocks, trips, per-obstacle plan (0 undecided, 1 handles it, 2 misjudges, 3 tripped). */
  private rivalBurstT = 0;
  private rivalBurstTimer = 6;
  private rivalStumbleT = 0;
  private rivalPlan = new Uint8Array(0);
  private rivalSeed = 1;
  private rivalSide = 0;
  private rivalNoteCool = 0;
  private cheetahSpeedNow = 9.5;

  // Input / swipe state
  private swipeId: number | null = null;
  private swipeStartX = 0;
  private swipeStartY = 0;
  private swipeFired = false;
  private padPrevLeft = false;
  private padPrevRight = false;
  private padPrevJump = false;

  // HUD DOM elements
  private hudRoot!: HTMLDivElement;
  private speedEl!: HTMLDivElement;
  private timerEl!: HTMLSpanElement;
  private bestEl!: HTMLSpanElement;
  private coinEl!: HTMLSpanElement;
  private fillEl!: HTMLDivElement;
  private glenMarkerEl!: HTMLSpanElement;
  private cheetahMarkerEl!: HTMLSpanElement;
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
  private lastCheetahPx = -9999;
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
    this.pads.length = 0;
    this.items.length = 0;
    this.coins.length = 0;
    this.gates.length = 0;
    this.disposables.length = 0;
    this.follower = null;
    this.leaving = false;
    this.isStoryRun = cheetahStoryMode;

    // HDRI Sky + warm golden savanna atmospheric lighting + shadow-casting sun.
    ctx.scene.background = new THREE.Color(0x98d8ff);
    ctx.scene.fog = new THREE.Fog(0xebd8b0, 62, 195);

    const hemi = new THREE.HemisphereLight(0xdcefff, 0xd8a85c, 1.25);
    this.sun = new THREE.DirectionalLight(0xffe7bd, 2.3);
    applySky(ctx.scene, () => {
      hemi.intensity = 0.95;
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
      mood: 'morning',
      surface: 'sand',
      sunOffset: [26, 36, 18],
      rayColor: 0xffe49e,
      rayStrength: 0.18,
      rays: [
        [-14, 0, -25, 1.2], [14, 0, -55, 1.25], [-16, 0, -95, 1.2], [16, 0, -135, 1.25],
        [-14, 0, -175, 1.2], [15, 0, -215, 1.25], [-15, 0, -260, 1.2], [14, 0, -305, 1.25],
      ],
    });
    ctx.onDispose(() => { this.polish = null; });

    ctx.audio.music.setScene('pertarungan');
    this.gateVoice = new GateVoice(ctx.audio);

    // Superglen costume ready, normal Rapier movement locked while runner owns motion.
    ctx.game.setPlayerMode('superglen', false);
    ctx.game.setTransformAllowed(false);
    ctx.game.setSkills({ laser: false, shield: false, fly: false });
    ctx.game.setControlsEnabled(false);

    // Solid floor collider so any level-manager spawn probe lands safely at y = 0.
    ctx.physics.addFixedCuboid({ x: 12, y: 0.5, z: TRACK_LEN / 2 + 30 }, { x: 0, y: -0.5, z: -TRACK_LEN / 2 });

    this.buildEnvironment(ctx.root);
    this.buildCourse(ctx.root);

    this.cheetah = new CheetahModel(1.08);
    this.cheetah.root.rotation.y = Math.PI;
    ctx.root.add(this.cheetah.root);

    this.buildHud(ctx.ui);
    document.documentElement.classList.add('sg-race-mode');
    this.bindInputs();
    this.resetRun(true);

    if ((window as unknown as { __SG_TEST?: boolean }).__SG_TEST === true) {
      (window as unknown as { __cheetahRace?: unknown }).__cheetahRace = {
        getState: () => ({
          phase: this.phase,
          lane: this.lane,
          trackLen: TRACK_LEN,
          baseSpeed: BASE_SPEED,
          playerX: Math.round(this.playerX * 100) / 100,
          playerY: Math.round(this.playerY * 100) / 100,
          playerZ: Math.round(this.playerZ * 100) / 100,
          cheetahZ: Math.round(this.cheetahZ * 100) / 100,
          cheetahFinishT: Math.round(this.cheetahFinishT * 100) / 100,
          stumbleT: Math.round(this.stumbleT * 100) / 100,
          obstacles: this.obstacles.map((o) => ({ kind: o.kind, lane: o.lane, z: o.z, hit: o.hit })),
          pads: this.pads.map((q) => ({ lane: q.lane, z: q.z, used: q.used })),
          elapsed: Math.round(this.elapsed * 100) / 100,
          flyT: Math.round(this.flyT * 100) / 100,
          barongsaiCount: this.barongsaiCount,
          flyCount: this.flyCount,
          gateFocus: this.gateFocus,
          trackCoins: this.trackCoins,
          gateCoins: this.gateCoins,
          gatesRight: this.gatesRight,
          gates: this.gates.map((g) => ({ z: g.z, question: g.question, answer: g.answer, correctLane: g.correctLane, resolved: g.resolved })),
          items: this.items.map((it) => ({ kind: it.kind, lane: it.lane, z: it.z, used: it.used })),
        }),
        moveLane: (d: -1 | 1) => this.shiftLane(d),
        jump: () => this.triggerJump(),
        skipCountdown: () => {
          if (this.phase === 'waiting' || this.phase === 'countdown') {
            this.phase = 'running';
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
          this.cheetahZ = Math.min(0, z + 3.5);
        },
      };
    }

    ctx.onDispose(() => {
      this.gateVoice.stop();
      ctx.player.clearExternalPose();
      ctx.cameraRig.setArenaPose(null);
      this.cheetah.dispose();
      for (const d of this.disposables) d.dispose();
      this.disposables.length = 0;
      this.unbindInputs();
      this.hudRoot.remove();
      document.documentElement.classList.remove('sg-race-mode');
      delete (window as unknown as { __cheetahRace?: unknown }).__cheetahRace;
    });
  }

  private track<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    return x;
  }

  private buildEnvironment(root: THREE.Group): void {
    const len = TRACK_LEN + 120;
    const midZ = -TRACK_LEN / 2 - 12;

    // PBR sun-baked savanna grassland scaled cleanly across the full 680 m course.
    const { map: grassMap, bump: grassBump } = makeSavannaGrassTextures(22, Math.round(len / 8));
    this.track(grassMap);
    this.track(grassBump);
    const grassGeo = this.track(new THREE.PlaneGeometry(240, len));
    grassGeo.rotateX(-Math.PI / 2);
    const grassMat = this.track(
      new THREE.MeshStandardMaterial({
        map: grassMap,
        bumpMap: grassBump,
        bumpScale: 0.08,
        roughness: 0.92,
        metalness: 0,
      }),
    );
    const grass = new THREE.Mesh(grassGeo, grassMat);
    grass.position.set(0, -0.02, midZ);
    grass.receiveShadow = Quality.shadows;
    root.add(grass);

    // PBR terracotta-ochre 3-lane dirt track (gravel, lane ruts, & worn chalk dashes baked in!).
    const { map: trackMap, bump: trackBump } = makeSavannaTrackTextures(Math.round(len / 9));
    this.track(trackMap);
    this.track(trackBump);
    const roadGeo = this.track(new THREE.PlaneGeometry(TRACK_HALF_W * 2, len));
    roadGeo.rotateX(-Math.PI / 2);
    const roadMat = this.track(
      new THREE.MeshStandardMaterial({
        map: trackMap,
        bumpMap: trackBump,
        bumpScale: 0.06,
        roughness: 0.88,
        metalness: 0,
      }),
    );
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.position.set(0, 0.004, midZ);
    road.receiveShadow = Quality.shadows;
    root.add(road);

    // Rustic timber curb rails + fence posts along both shoulders.
    const railGeo = this.track(new THREE.BoxGeometry(0.28, 0.2, len));
    const railMat = this.track(new THREE.MeshStandardMaterial({ color: 0x8d5528, roughness: 0.88 }));
    for (const sx of [-1, 1]) {
      const curb = new THREE.Mesh(railGeo, railMat);
      curb.position.set(sx * (TRACK_HALF_W + 0.14), 0.1, midZ);
      curb.receiveShadow = Quality.shadows;
      root.add(curb);
      const upperRail = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.12, 0.1, len)), railMat);
      upperRail.position.set(sx * (TRACK_HALF_W + 0.95), 0.95, midZ);
      root.add(upperRail);
    }

    // Fence posts + colorful festival pennants along both sides (instanced).
    const postGeo = this.track(new THREE.CylinderGeometry(0.11, 0.14, 1.35, 8));
    const postMat = this.track(new THREE.MeshStandardMaterial({ color: 0x6f411d, roughness: 0.9 }));
    const flagGeo = this.track(new THREE.ConeGeometry(0.26, 0.56, 3));
    flagGeo.rotateZ(-Math.PI / 2);
    const flagMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
    const postCount = Math.floor((TRACK_LEN + 24) / 10) * 2;
    const posts = new THREE.InstancedMesh(postGeo, postMat, postCount);
    const flags = new THREE.InstancedMesh(flagGeo, flagMat, postCount);
    const flagPalette = [new THREE.Color(0xff595e), new THREE.Color(0xffca3a), new THREE.Color(0x00bbf9), new THREE.Color(0x8ac926)];
    const m4 = new THREE.Matrix4();
    let pIdx = 0;
    for (let z = 8; z >= -TRACK_LEN - 12; z -= 10) {
      for (const sx of [-1, 1]) {
        if (pIdx < postCount) {
          m4.makeTranslation(sx * (TRACK_HALF_W + 0.95), 0.67, z);
          posts.setMatrixAt(pIdx, m4);
          m4.makeTranslation(sx * (TRACK_HALF_W + 0.68), 1.18, z);
          flags.setMatrixAt(pIdx, m4);
          flags.setColorAt(pIdx, flagPalette[pIdx % flagPalette.length]);
          pIdx++;
        }
      }
    }
    posts.count = pIdx;
    flags.count = pIdx;
    posts.castShadow = Quality.shadows;
    posts.instanceMatrix.needsUpdate = true;
    flags.instanceMatrix.needsUpdate = true;
    if (flags.instanceColor) flags.instanceColor.needsUpdate = true;
    root.add(posts, flags);

    // Overhead festive pennant bunting crisscrossing the 680 m track (high at 6.4 m so flying clears cleanly!).
    for (const bz of [-48, -148, -268, -388, -508, -628]) {
      addOverheadBunting(root, TRACK_HALF_W + 1.1, 6.4, bz, this.disposables);
    }

    // Real 3D Quaternius MegaKit trees, bushes, golden grass tufts, & boulders flanking the full 680 m track!
    const props: SavanaProp[] = [];
    const treeTints = [0xf2d974, 0xd8c35a, 0xa8c652, 0xe8ba5a];
    const bushTints = [0xc2be4e, 0x99b848, 0xd8b24c];
    for (let i = 0; i < 110; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = 10 - i * 6.4 - (i % 3) * 1.1;
      const dist = 8.4 + ((i * 7) % 15);
      const s = 1.0 + ((i * 11) % 5) * 0.16;
      props.push({
        id: 'tree_a',
        x: side * dist,
        y: 0,
        z,
        yaw: i * 1.7,
        sx: s * 1.12,
        sy: s * 0.92,
        sz: s * 1.12,
        tint: treeTints[i % treeTints.length],
      });
    }
    for (let i = 0; i < 145; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = 6 - i * 4.8;
      const dist = 6.2 + ((i * 5) % 9);
      const s = 0.85 + (i % 4) * 0.25;
      props.push({
        id: i % 3 === 0 ? 'bush' : 'grass',
        x: side * dist,
        y: 0,
        z,
        yaw: i * 2.1,
        sx: s,
        sy: s,
        sz: s,
        tint: bushTints[i % bushTints.length],
      });
    }
    for (let i = 0; i < 58; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = -6 - i * 12.0;
      const dist = 7.4 + ((i * 9) % 14);
      const s = 1.1 + (i % 4) * 0.45;
      props.push({
        id: 'rock',
        x: side * dist,
        y: 0,
        z,
        yaw: i * 1.3,
        sx: s,
        sy: s * 0.82,
        sz: s,
        tint: 0xd99b62,
      });
    }
    mountSavanaNature(root, props, this.disposables);

    // Sculpted sandstone savanna mesas along the 680 m horizon.
    const mesas: [number, number, number, number][] = [];
    for (let i = 0; i < 18; i++) {
      const sx = i % 2 === 0 ? -1 : 1;
      mesas.push([sx * (48 + (i % 3) * 16), -18 - i * 40, 1.25 + (i % 3) * 0.35, 0.72 + (i % 4) * 0.24]);
    }
    buildSavanaMesas(root, mesas, this.disposables);

    // Start & Finish checkered strips + grand FINISH arch.
    const checkTex = this.track(makeCheckeredTexture());
    const lineGeo = this.track(new THREE.PlaneGeometry(TRACK_HALF_W * 2, 1.5));
    lineGeo.rotateX(-Math.PI / 2);
    const lineMat = this.track(new THREE.MeshBasicMaterial({ map: checkTex }));
    const startStrip = new THREE.Mesh(lineGeo, lineMat);
    startStrip.position.set(0, 0.025, -1.6);
    const finishStrip = new THREE.Mesh(lineGeo, lineMat);
    finishStrip.position.set(0, 0.025, -TRACK_LEN);
    root.add(startStrip, finishStrip);

    const pillarGeo = this.track(new THREE.CylinderGeometry(0.32, 0.38, 6.4, 12));
    const pillarMat = this.track(new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.45 }));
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
    const finTex = this.track(makeSignTexture('FINISH!', { bg: '#18181b', border: '#ffd166', color: '#ffe066', fontSize: 94 }));
    const finBanner = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(TRACK_HALF_W * 2 + 1.5, 1.75, 0.36)),
      this.track(new THREE.MeshBasicMaterial({ map: finTex })),
    );
    finBanner.position.set(0, 5.25, -TRACK_LEN);
    root.add(finBanner);
  }

  private buildCourse(root: THREE.Group): void {
    const logTex = this.track(makeSavannaLogTexture());
    const logGeo = this.track(new THREE.CylinderGeometry(0.32, 0.32, 2.08, 14));
    logGeo.rotateZ(Math.PI / 2);
    const logMat = this.track(new THREE.MeshStandardMaterial({ map: logTex, roughness: 0.8 }));

    // Use real sculpted Quaternius boulder geometry for tall obstacles when loaded!
    const rockAsset = natureAsset('rock');
    const fallbackRockGeo = rockAsset ? null : this.track(new THREE.DodecahedronGeometry(0.95, 1));
    const fallbackRockMat = rockAsset ? null : this.track(new THREE.MeshStandardMaterial({ color: 0xb86b3f, roughness: 0.86 }));
    const warnPoleGeo = this.track(new THREE.CylinderGeometry(0.05, 0.05, 1.15, 6));
    const warnPoleMat = this.track(new THREE.MeshStandardMaterial({ color: 0x5c3417, roughness: 0.85 }));
    const warnFlagGeo = this.track(new THREE.BoxGeometry(0.95, 0.38, 0.08));
    const warnFlagMat = this.track(new THREE.MeshStandardMaterial({ color: 0xff595e, emissive: 0x6b0f12, roughness: 0.4 }));

    const boostTex = this.track(makeBoostTexture());
    const boostGeo = this.track(new THREE.PlaneGeometry(1.9, 3.6));
    boostGeo.rotateX(-Math.PI / 2);
    const boostMat = this.track(new THREE.MeshBasicMaterial({ map: boostTex }));

    // Power-up 1: Drum Lompat Barongsai (crimson-gold Barongsai drum with glowing bounce ring).
    const drumBodyGeo = this.track(new THREE.CylinderGeometry(0.86, 0.78, 0.42, 18));
    const drumBodyMat = this.track(new THREE.MeshStandardMaterial({ color: 0xd93829, emissive: 0x69140c, emissiveIntensity: 0.3, roughness: 0.38 }));
    const drumRingGeo = this.track(new THREE.TorusGeometry(0.84, 0.07, 8, 20));
    drumRingGeo.rotateX(Math.PI / 2);
    const drumRingMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xff9f1c, emissiveIntensity: 0.35, roughness: 0.25, metalness: 0.5 }));
    const drumHeadGeo = this.track(new THREE.CylinderGeometry(0.74, 0.74, 0.06, 18));
    const drumHeadMat = this.track(new THREE.MeshStandardMaterial({ color: 0xfff6db, roughness: 0.45 }));

    // Power-up 2: Sayap Terbang Superglen (sculpted golden wings inside a cyan-gold halo!).
    const wingBladeGeo = this.track(new THREE.BoxGeometry(0.66, 0.16, 0.28));
    const wingFeatherGeo = this.track(new THREE.ConeGeometry(0.14, 0.42, 6));
    wingFeatherGeo.rotateZ(-Math.PI / 2);
    const wingCoreGeo = this.track(new THREE.OctahedronGeometry(0.24, 0));
    const wingGoldMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffae00, emissiveIntensity: 0.6, roughness: 0.18, metalness: 0.6 }),
    );
    const wingHaloGeo = this.track(new THREE.TorusGeometry(0.76, 0.055, 8, 24));
    const wingHaloMat = this.track(new THREE.MeshBasicMaterial({ color: 0x00f5d4 }));

    const coinGeo = this.track(new THREE.CylinderGeometry(0.36, 0.36, 0.1, 16));
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xffd166,
        emissive: 0xffa600,
        emissiveIntensity: 0.35,
        roughness: 0.22,
        metalness: 0.55,
      }),
    );

    const addLog = (lane: number, z: number): void => {
      const m = new THREE.Mesh(logGeo, logMat);
      m.position.set(LANES[lane], 0.32, z);
      m.castShadow = Quality.shadows;
      m.receiveShadow = Quality.shadows;
      root.add(m);
      this.obstacles.push({ kind: 'log', lane, z, hit: false, mesh: m });
    };

    const addRock = (lane: number, z: number): void => {
      const g = new THREE.Group();
      if (rockAsset) {
        const r = new THREE.Mesh(rockAsset.geometry, rockAsset.material);
        const s = 1.65 / Math.max(0.5, rockAsset.size.y);
        r.scale.set(s * 0.9, s, s * 0.85);
        r.castShadow = Quality.shadows;
        r.receiveShadow = Quality.shadows;
        g.add(r);
      } else if (fallbackRockGeo && fallbackRockMat) {
        const r = new THREE.Mesh(fallbackRockGeo, fallbackRockMat);
        r.scale.set(0.95, 1.28, 0.88);
        r.position.y = 0.92;
        r.castShadow = Quality.shadows;
        g.add(r);
      }
      // Bright warning pennant atop boulder so a 5-year-old instantly reads "geser jalur!".
      const pole = new THREE.Mesh(warnPoleGeo, warnPoleMat);
      pole.position.set(0, 1.75, 0);
      const fl = new THREE.Mesh(warnFlagGeo, warnFlagMat);
      fl.position.set(0.45, 2.15, 0);
      g.add(pole, fl);
      g.position.set(LANES[lane], 0, z);
      root.add(g);
      this.obstacles.push({ kind: 'rock', lane, z, hit: false, mesh: g });
    };

    const addBoost = (lane: number, z: number): void => {
      const m = new THREE.Mesh(boostGeo, boostMat);
      m.position.set(LANES[lane], 0.03, z);
      root.add(m);
      this.pads.push({ lane, z, used: false, mesh: m });
    };

    const addCoin = (lane: number, z: number, y = 0.75): void => {
      const m = new THREE.Mesh(coinGeo, coinMat);
      m.position.set(LANES[lane], y, z);
      root.add(m);
      this.coins.push({ lane, z, y, taken: false, mesh: m });
    };

    /** Places a crimson-gold Barongsai Drum launcher + a soaring 5-coin rainbow flip arc right after it! */
    const addBarongsaiDrum = (lane: number, z: number): void => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(drumBodyGeo, drumBodyMat);
      body.position.y = 0.21;
      body.castShadow = Quality.shadows;
      const ring = new THREE.Mesh(drumRingGeo, drumRingMat);
      ring.position.y = 0.39;
      const head = new THREE.Mesh(drumHeadGeo, drumHeadMat);
      head.position.y = 0.43;
      g.add(body, ring, head);
      g.position.set(LANES[lane], 0, z);
      root.add(g);
      this.items.push({ kind: 'drum', lane, z, used: false, mesh: g });

      // High rainbow coin arc showcasing Superglen's soaring Lompat Barongsai flip!
      const arcOffsets: readonly [number, number][] = [
        [-2.2, 2.1],
        [-4.4, 3.3],
        [-6.6, 3.85],
        [-8.8, 3.3],
        [-11.0, 2.1],
      ];
      for (const [dz, y] of arcOffsets) addCoin(lane, z + dz, y);
    };

    /** Places a floating Sayap Terbang (Wings) power-up + a thrilling sky trail of 8 floating golden coins! */
    const addFlightWings = (lane: number, z: number, skyLanes: readonly number[]): void => {
      const g = new THREE.Group();
      const core = new THREE.Mesh(wingCoreGeo, wingGoldMat);
      const halo = new THREE.Mesh(wingHaloGeo, wingHaloMat);
      g.add(core, halo);
      for (const sx of [-1, 1]) {
        const blade = new THREE.Mesh(wingBladeGeo, wingGoldMat);
        blade.position.set(sx * 0.44, 0.08, 0);
        blade.rotation.z = sx * 0.32;
        const tip = new THREE.Mesh(wingFeatherGeo, wingGoldMat);
        tip.position.set(sx * 0.82, 0.22, 0);
        tip.rotation.z = sx > 0 ? -Math.PI * 0.35 : Math.PI * 0.35;
        g.add(blade, tip);
      }
      g.position.set(LANES[lane], 1.15, z);
      root.add(g);
      this.items.push({ kind: 'wings', lane, z, used: false, mesh: g });

      // Sky-high aerial coin trail at FLY_ALT so flying feels just like Subway Surfers Jetpack!
      for (let i = 0; i < skyLanes.length; i++) {
        addCoin(skyLanes[i], z - 8 - i * 4.8, FLY_ALT + 0.35);
      }
    };

    // ---- 680 m Hand-tuned Savanna Marathon Course ----
    // Safe breathing room [gateZ + 24, gateZ - 14] around all 5 Gerbang Pintar (-115, -235, -355, -475, -595)!

    // Segment 1 (0 .. -115): Warm-up coins, log jump, FIRST Drum Lompat Barongsai flip!
    addCoin(1, -14); addCoin(1, -18); addCoin(1, -22);
    addLog(1, -30); addCoin(1, -30, 1.75);
    addBarongsaiDrum(1, -50); addRock(1, -56); addRock(0, -56); // Flip right over the boulders!
    addRock(2, -74); addBoost(0, -74); addCoin(0, -80); addCoin(0, -84);

    // Segment 2 (-115 .. -235): Boost, rock weave, Drum Barongsai, FIRST Sayap Terbang flight!
    addBoost(1, -132);
    addRock(0, -144); addRock(2, -144); addCoin(1, -144); addCoin(1, -148);
    addBarongsaiDrum(2, -158); addLog(2, -164); addRock(0, -164);
    addFlightWings(1, -176, [1, 1, 0, 0, 1, 2, 2, 1]);
    // Ground obstacles safely passed underneath while soaring!
    addRock(0, -190); addRock(1, -190); addLog(2, -190);
    addRock(1, -204); addRock(2, -204);

    // Segment 3 (-235 .. -355): Triple log jump, Barongsai Drum flip over rocks, turbo weave!
    addLog(0, -252); addLog(1, -252); addLog(2, -252); addCoin(1, -252, 1.8);
    addRock(1, -268); addBoost(0, -270); addCoin(0, -276);
    addBarongsaiDrum(0, -284); addRock(0, -290); addRock(1, -290);
    addRock(2, -310); addLog(1, -310); addCoin(0, -310); addCoin(0, -314);
    addBoost(2, -324);

    // Segment 4 (-355 .. -475): Drum Barongsai + SECOND Sayap Terbang sky flight!
    addCoin(1, -372); addCoin(1, -376);
    addRock(0, -386); addLog(2, -386); addCoin(1, -386);
    addBarongsaiDrum(1, -400); addRock(1, -406); addRock(2, -406);
    addFlightWings(2, -418, [2, 2, 1, 1, 0, 0, 1, 1]);
    addRock(0, -432); addRock(2, -432); addLog(1, -432);
    addRock(1, -446); addRock(0, -446);

    // Segment 5 (-475 .. -595): Energetic sprint with Drum Barongsai + THIRD Sayap Terbang flight!
    addBoost(0, -492); addCoin(0, -498); addCoin(0, -502);
    addRock(0, -510); addRock(2, -510); addLog(1, -510); addCoin(1, -510, 1.8);
    addBarongsaiDrum(1, -522); addRock(0, -528); addRock(1, -528);
    addFlightWings(0, -540, [0, 1, 2, 2, 1, 1, 0, 1]);
    addRock(0, -554); addRock(1, -554); addRock(2, -566); addLog(0, -566);

    // Final Home Stretch (-595 .. -680): Final celebratory Drum Lompat Barongsai + golden sprint to FINISH!
    addBoost(1, -612);
    addBarongsaiDrum(1, -628); addLog(0, -634); addRock(1, -634); addLog(2, -634);
    addRock(0, -652); addBoost(2, -654); addCoin(2, -660); addCoin(2, -664); addCoin(2, -668);

    // 5 Kid-friendly "Gerbang Pintar" math turbo gates along the 680 m course!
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
    const easyPool = shuffle(MATH_EASY);
    const medPool = shuffle(MATH_MED);
    const gateZs = [-115, -235, -355, -475, -595];
    const laneColors = ['#0ea5e9', '#10b981', '#a855f7'];
    const gatePostGeo = this.track(new THREE.CylinderGeometry(0.24, 0.28, 5.4, 10));
    const gatePostMat = this.track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 }));
    const panelGeo = this.track(new THREE.PlaneGeometry(2.4, 3.1));

    for (let gi = 0; gi < gateZs.length; gi++) {
      const z = gateZs[gi];
      const prompt = gi < 2 ? easyPool[gi] : medPool[gi - 2];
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
        makeSignTexture(prompt.q, {
          bg: '#0f2c42',
          border: '#ffd166',
          color: '#ffffff',
          w: 640,
          h: 192,
          fontSize: 82,
          sub: 'GERBANG PINTAR',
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
        question: prompt.q,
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
    root.className = 'sg-race';
    root.innerHTML = `
      <div class="sg-race-speed"></div>
      <div class="sg-race-top">
        <div class="sg-race-progress" aria-label="Kemajuan balapan">
          <div class="sg-race-track-line"><div class="sg-race-fill"></div></div>
          <span class="sg-race-marker cheetah">🐆</span>
          <span class="sg-race-marker glen">⭐</span>
          <span class="sg-race-flag">🏁</span>
        </div>
        <span class="sg-race-pill">⏱️ <span class="sg-r-time">0.00 dtk</span></span>
        <span class="sg-race-pill best">🏆 <span class="sg-r-best">--</span></span>
        <span class="sg-race-pill gold">🪙 <span class="sg-r-coin">0</span></span>
        <button type="button" class="sg-race-exit">Keluar</button>
      </div>
      <div class="sg-race-chips" aria-hidden="true"><span class="sg-race-chip" style="--c:#0ea5e9"></span><span class="sg-race-chip" style="--c:#10b981"></span><span class="sg-race-chip" style="--c:#a855f7"></span></div>
      <div class="sg-race-gate-prompt"><small class="sg-r-qsub">GERBANG PINTAR</small><span class="sg-r-q"></span></div>
      <div class="sg-race-power"></div>
      <div class="sg-race-toast"></div>
      <div class="sg-race-count">3</div>
      <div class="sg-race-hint">Geser / tekan ◀ ▶ ⬆ • Ambil 🥁 Barongsai & 🪽 Sayap Terbang!</div>
      <div class="sg-race-controls">
        <div class="sg-race-lr">
          <button type="button" class="sg-race-btn left" aria-label="Pindah kiri">◀</button>
          <button type="button" class="sg-race-btn right" aria-label="Pindah kanan">▶</button>
        </div>
        <button type="button" class="sg-race-btn jump" aria-label="Lompat">⬆</button>
      </div>
      <div class="sg-race-finish">
        <div class="sg-race-card">
          <h2 class="sg-r-ftitle"></h2>
          <p class="sg-race-sub sg-r-fsub"></p>
          <div class="sg-race-record-badge sg-r-fbadge" style="display:none">🔥 REKOR BARU!</div>
          <div class="sg-race-stats">
            <div class="sg-race-stat"><b class="sg-r-ftime">0.00</b><span>Waktu</span></div>
            <div class="sg-race-stat"><b class="sg-r-fcoins">+0</b><span>Koin</span></div>
            <div class="sg-race-stat"><b class="sg-r-fgates">0/5</b><span>Gerbang</span></div>
          </div>
          <div class="sg-race-actions">
            <button type="button" class="sg-race-cta again">Main Lagi</button>
            <button type="button" class="sg-race-cta back">Kembali</button>
          </div>
        </div>
      </div>
    `;
    ui.appendChild(root);
    this.hudRoot = root;

    this.speedEl = root.querySelector('.sg-race-speed')!;
    this.timerEl = root.querySelector('.sg-r-time')!;
    this.bestEl = root.querySelector('.sg-r-best')!;
    this.coinEl = root.querySelector('.sg-r-coin')!;
    this.fillEl = root.querySelector('.sg-race-fill')!;
    this.progressEl = root.querySelector('.sg-race-progress')!;
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => {
        this.trackW = this.progressEl.clientWidth;
        this.lastGlenPx = this.lastCheetahPx = -9999;
      });
      ro.observe(this.progressEl);
      this.ctx.onDispose(() => ro.disconnect());
    }
    this.glenMarkerEl = root.querySelector('.sg-race-marker.glen')!;
    this.cheetahMarkerEl = root.querySelector('.sg-race-marker.cheetah')!;
    this.gatePromptEl = root.querySelector('.sg-race-gate-prompt')!;
    this.gateSubEl = root.querySelector('.sg-r-qsub')!;
    this.gateQuestionEl = root.querySelector('.sg-r-q')!;
    this.chipsEl = root.querySelector('.sg-race-chips')!;
    this.chipEls = [...root.querySelectorAll<HTMLElement>('.sg-race-chip')];
    this.powerEl = root.querySelector('.sg-race-power')!;
    this.toastEl = root.querySelector('.sg-race-toast')!;
    this.countEl = root.querySelector('.sg-race-count')!;
    this.hintEl = root.querySelector('.sg-race-hint')!;
    this.finishEl = root.querySelector('.sg-race-finish')!;
    this.finishTitleEl = root.querySelector('.sg-r-ftitle')!;
    this.finishSubEl = root.querySelector('.sg-r-fsub')!;
    this.finishBadgeEl = root.querySelector('.sg-r-fbadge')!;
    this.statTimeEl = root.querySelector('.sg-r-ftime')!;
    this.statCoinsEl = root.querySelector('.sg-r-fcoins')!;
    this.statGatesEl = root.querySelector('.sg-r-fgates')!;
    this.backBtnEl = root.querySelector('.sg-race-cta.back')!;
    this.againBtnEl = root.querySelector('.sg-race-cta.again')!;

    // pointerdown works reliably on iOS Safari even while TouchSource prevents default on touchstart.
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
    bindAction(root.querySelector('.sg-race-btn.left')!, () => this.shiftLane(-1));
    bindAction(root.querySelector('.sg-race-btn.right')!, () => this.shiftLane(1));
    bindAction(root.querySelector('.sg-race-btn.jump')!, () => this.triggerJump());
    bindAction(root.querySelector('.sg-race-exit')!, () => this.exitRace());
    bindAction(this.againBtnEl, () => this.resetRun(false));
    bindAction(this.backBtnEl, () => this.exitRace());

    this.refreshBestLabel();
  }

  private refreshBestLabel(): void {
    const best = this.ctx.save.data.records.cheetahSec;
    this.bestEl.textContent = best > 0 ? fmtSec(best) : '--';
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (this.phase !== 'running' || e.repeat) return;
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
      this.triggerFastDrop();
    }
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'running') return;
    if ((e.target as HTMLElement | null)?.closest('button')) return;
    if (this.swipeId !== null) return;
    this.swipeId = e.pointerId;
    this.swipeStartX = e.clientX;
    this.swipeStartY = e.clientY;
    this.swipeFired = false;
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (this.swipeId !== e.pointerId || this.swipeFired || this.phase !== 'running') return;
    const dx = e.clientX - this.swipeStartX;
    const dy = e.clientY - this.swipeStartY;
    if (Math.hypot(dx, dy) < 26) return;
    this.swipeFired = true;
    if (Math.abs(dx) >= Math.abs(dy)) this.shiftLane(dx > 0 ? 1 : -1);
    else if (dy < 0) this.triggerJump();
    else this.triggerFastDrop();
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
    if (this.phase !== 'running' || typeof navigator === 'undefined' || !navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    let left = false;
    let right = false;
    let jump = false;
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (!p) continue;
      if ((p.axes[0] ?? 0) < -0.5 || p.buttons[14]?.pressed) left = true;
      if ((p.axes[0] ?? 0) > 0.5 || p.buttons[15]?.pressed) right = true;
      if (p.buttons[0]?.pressed || p.buttons[12]?.pressed) jump = true;
    }
    if (left && !this.padPrevLeft) this.shiftLane(-1);
    if (right && !this.padPrevRight) this.shiftLane(1);
    if (jump && !this.padPrevJump) this.triggerJump();
    this.padPrevLeft = left;
    this.padPrevRight = right;
    this.padPrevJump = jump;
  }

  private shiftLane(dir: -1 | 1): void {
    if (this.phase !== 'running') return;
    const next = Math.max(0, Math.min(2, this.lane + dir));
    if (next === this.lane) return;
    this.lane = next;
    this.playerTilt = -dir * 0.24;
    this.ctx.sfx.ollie();
  }

  private triggerJump(): void {
    if (this.phase !== 'running' || this.flyT > 0) return;
    if (this.playerY <= 0.08) {
      this.playerVy = JUMP_VEL;
      this.ctx.sfx.jump(false);
    }
  }

  private triggerFastDrop(): void {
    if (this.phase !== 'running' || this.flyT > 0) return;
    if (this.playerY > 0.15 && this.playerVy > FAST_DROP_VEL) {
      this.playerVy = FAST_DROP_VEL;
    }
  }

  private showToast(msg: string, tone: 'turbo' | 'good' | 'oops' = 'turbo'): void {
    const key = msg + tone;
    if (key !== this.toastKey || !this.toastEl.classList.contains('show')) {
      this.toastKey = key;
      setText(this.toastEl, msg);
      this.toastEl.className = `sg-race-toast show${tone === 'good' ? ' good' : tone === 'oops' ? ' oops' : ''}`;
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
    this.turboT = 0;
    this.turboExtra = 0;
    this.flyT = 0;
    this.barongsaiT = 0;
    this.barongsaiCount = 0;
    this.flyCount = 0;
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
    this.dustTimer = 0;

    this.cheetahLane = 2;
    this.cheetahX = LANES[2];
    this.cheetahY = 0;
    this.cheetahVy = 0;
    this.cheetahZ = -CheetahRival.startLead;
    this.cheetahFinishT = 0;
    this.cheetahLaneCooldown = 0;
    this.rivalBurstT = 0;
    this.rivalBurstTimer = CheetahRival.burstEvery * 0.45;
    this.rivalStumbleT = 0;
    this.rivalPlan = new Uint8Array(this.obstacles.length);
    this.rivalSeed = (window as unknown as { __SG_TEST?: boolean }).__SG_TEST === true ? 12345 : (Math.random() * 2147483647) | 1;
    this.rivalSide = 0;
    this.rivalNoteCool = 0;
    this.cheetahSpeedNow = CheetahRival.pace;

    for (const o of this.obstacles) {
      o.hit = false;
      o.mesh.visible = true;
    }
    for (const p of this.pads) p.used = false;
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

    this.ctx.player.setExternalPose(this.playerX, 0, this.playerZ, Math.PI, 0, false, 0, 0, true, false, 0);
    this.cheetah.root.position.set(this.cheetahX, 0, this.cheetahZ);
    this.camX = 0;
    this.camFov = 50;
    this.updateCameraPose(1);
    this.ctx.cameraRig.setArenaPose(this.camPose, this.camFov);
  }

  private exitRace(): void {
    if (this.leaving) return;
    this.leaving = true;
    void leaveCheetahRace(this.ctx.game);
  }

  private updateCameraPose(dt: number): void {
    const k = 1 - Math.exp(-Math.min(1, dt * 8));
    this.camX += (this.playerX * 0.56 - this.camX) * k;

    // Subway-Surfers zoomed-in heroic angle (slightly wider on portrait phones so all 3 lanes stay crisp).
    const portrait = typeof window !== 'undefined' && window.innerWidth / Math.max(1, window.innerHeight) < 0.85;
    const baseFov = portrait ? 55 : 50;
    const targetFov = this.flyT > 0 ? baseFov + 7 : this.turboT > 0 ? baseFov + 5 : baseFov;
    this.camFov += (targetFov - this.camFov) * (1 - Math.exp(-Math.min(1, dt * 6)));

    const backZ = portrait ? 5.15 : 4.35;
    const flyPull = this.flyT > 0 ? 1.05 : 0;
    const shake = this.stumbleT > 0.25 && !this.ctx.save.data.settings.reduceShake ? Math.sin(this.totalTime * 55) * 0.12 : 0;
    this.camPose[0] = this.camX + shake;
    this.camPose[1] = 2.65 + this.playerY * 0.65;
    this.camPose[2] = this.playerZ + backZ + flyPull;
    this.camPose[3] = this.camX * 0.72;
    this.camPose[4] = 1.32 + this.playerY * 0.55;
    this.camPose[5] = this.playerZ - 11.2;
    this.ctx.cameraRig.setArenaPose(this.camPose, this.camFov);
  }

  fixedUpdate(dt: number): void {
    this.pollGamepad();

    if (this.phase === 'waiting') {
      if (startGate.started) {
        this.phase = 'countdown';
        this.hudRoot.style.visibility = 'visible';
      }
      this.ctx.player.setExternalPose(this.playerX, 0, this.playerZ, Math.PI, 0, false, 0, 0, false, false, 0);
      return;
    }

    if (this.phase === 'countdown') {
      this.countdownT -= dt;
      const label = this.countdownT > 2 ? '3' : this.countdownT > 1 ? '2' : this.countdownT > 0 ? '1' : 'LARI!';
      if (label !== this.lastCountLabel) {
        this.lastCountLabel = label;
        this.countEl.textContent = label;
        this.countEl.classList.add('show');
        if (label === 'LARI!') {
          this.ctx.sfx.battleStart();
          this.phase = 'running';
          this.hintEl.classList.add('hide');
        } else {
          this.ctx.sfx.blip();
        }
      }
      this.ctx.player.setExternalPose(this.playerX, 0, this.playerZ, Math.PI, 0, false, 0, 0, false, false, 0);
      return;
    }

    if (this.phase === 'finished') {
      this.ctx.player.setExternalPose(this.playerX, 0, this.playerZ, 0, 0, false, 0, 0, false, false, 0);
      return;
    }

    this.elapsed += dt;
    if (this.elapsed > 0.65 && this.countEl.classList.contains('show')) {
      this.countEl.classList.remove('show');
    }
    if (this.turboT > 0) this.turboT = Math.max(0, this.turboT - dt);
    if (this.barongsaiT > 0) this.barongsaiT = Math.max(0, this.barongsaiT - dt);
    if (this.stumbleT > 0) this.stumbleT = Math.max(0, this.stumbleT - dt);
    if (this.invulnT > 0) this.invulnT = Math.max(0, this.invulnT - dt);

    // Handle active Sayap Terbang sky-flight (ends smoothly 20 m before any unresolved Gerbang Pintar!).
    let flyingNow = this.flyT > 0;
    if (flyingNow) {
      this.flyT = Math.max(0, this.flyT - dt);
      for (let i = 0; i < this.gates.length; i++) {
        const g = this.gates[i];
        if (!g.resolved && this.playerZ - g.z > 0 && this.playerZ - g.z < 20) {
          this.flyT = 0;
          break;
        }
      }
      if (this.flyT <= 0) {
        flyingNow = false;
        this.invulnT = Math.max(this.invulnT, 1.2);
        this.playerVy = -2.5;
      }
    }

    setCls(this.speedEl, 'on', this.turboT > 0 || flyingNow);

    let speed = BASE_SPEED;
    if (flyingNow) speed += FLY_SPEED_EXTRA;
    else if (this.turboT > 0) speed += this.turboExtra;
    if (this.gateFocus && !flyingNow) speed *= GATE_FOCUS_MULT;
    if (this.stumbleT > 0 && !flyingNow) speed *= STUMBLE_MULT;

    const prevZ = this.playerZ;
    this.playerZ -= speed * dt;

    const targetX = LANES[this.lane];
    const xLerp = 1 - Math.exp(-16 * dt);
    const dx = targetX - this.playerX;
    this.playerX += dx * xLerp;
    this.playerTilt += (Math.max(-0.3, Math.min(0.3, -dx * 0.18)) - this.playerTilt) * (1 - Math.exp(-14 * dt));

    const wasAir = this.playerY > 0.01;
    if (flyingNow) {
      const hoverY = FLY_ALT + Math.sin(this.totalTime * 5.2) * 0.16;
      this.playerY += (hoverY - this.playerY) * (1 - Math.exp(-8 * dt));
      this.playerVy = 0;
    } else if (this.playerY > 0 || this.playerVy > 0) {
      this.playerY += this.playerVy * dt;
      this.playerVy -= GRAVITY * dt;
      if (this.playerY <= 0) {
        this.playerY = 0;
        this.playerVy = 0;
        if (wasAir) this.ctx.sfx.land(0.5);
      }
    }

    const yaw = Math.PI - dx * 0.12;
    const auraLvl = flyingNow ? 1.8 : this.barongsaiT > 0 ? 1.8 : this.turboT > 0 ? 1.0 : 0;
    this.ctx.player.setExternalPose(
      this.playerX,
      this.playerY,
      this.playerZ,
      yaw,
      speed,
      this.playerY > 0.04 || flyingNow,
      this.playerVy,
      this.playerTilt,
      false,
      flyingNow,
      auraLvl,
    );

    // Savanna foot dust puffs or golden flying/Barongsai trails!
    this.dustTimer -= dt;
    if (this.dustTimer <= 0) {
      this.dustTimer = flyingNow || this.barongsaiT > 0 ? 0.08 : this.turboT > 0 ? 0.11 : 0.24;
      if (flyingNow) {
        this.ctx.fx.sparkles.burst(this.playerX, this.playerY + 0.35, this.playerZ + 0.55, 6, 1.0, 0x00f5d4, { life: 0.4, up: 0.3, gravity: 0.4 });
      } else if (this.barongsaiT > 0 && this.playerY > 0.2) {
        this.ctx.fx.sparkles.burst(this.playerX, this.playerY + 0.3, this.playerZ + 0.3, 5, 1.1, 0xffd166, { life: 0.38, up: 0.5, gravity: 1.0 });
      } else if (this.playerY <= 0.05) {
        const dustCol = this.turboT > 0 ? 0xffe066 : 0xe5c38b;
        this.ctx.fx.sparkles.burst(this.playerX, 0.15, this.playerZ + 0.45, this.turboT > 0 ? 5 : 3, 0.7, dustCol, { life: 0.35, up: 0.9, gravity: 1.5 });
      }
      if (this.cheetahY <= 0.05) {
        this.ctx.fx.sparkles.burst(this.cheetahX, 0.15, this.cheetahZ + 0.65, 3, 0.7, 0xe5c38b, { life: 0.35, up: 0.8, gravity: 1.5 });
      }
    }

    this.checkCoins();
    this.checkBoostPads();
    this.checkPowerItems();
    this.checkObstacles();
    this.checkSmartGates(prevZ);
    this.stepCheetah(dt);

    if (this.playerZ <= -TRACK_LEN && !this.finishing) {
      this.finishRace();
    }
  }

  private checkCoins(): void {
    for (let i = 0; i < this.coins.length; i++) {
      const c = this.coins[i];
      if (c.taken) continue;
      if (Math.abs(c.z - this.playerZ) < 1.35 && Math.abs(LANES[c.lane] - this.playerX) < 1.18 && Math.abs(c.y - (this.playerY + 0.75)) < 1.35) {
        c.taken = true;
        c.mesh.visible = false;
        this.trackCoins++;
        this.coinEl.textContent = String(this.trackCoins + this.gateCoins);
        this.ctx.sfx.coin();
        this.ctx.fx.sparkles.burst(LANES[c.lane], c.y, c.z, 8, 1.4, 0xffd166, { life: 0.45, up: 1.5, gravity: 3 });
      }
    }
  }

  private checkBoostPads(): void {
    if (this.flyT > 0) return;
    for (let i = 0; i < this.pads.length; i++) {
      const p = this.pads[i];
      if (p.used) continue;
      if (Math.abs(p.z - this.playerZ) < 1.8 && Math.abs(LANES[p.lane] - this.playerX) < 1.05 && this.playerY < 0.45) {
        p.used = true;
        this.turboT = Math.max(this.turboT, 1.8);
        this.turboExtra = Math.max(this.turboExtra, TURBO_EXTRA);
        this.ctx.sfx.ringPass();
        this.ctx.fx.sparkles.burst(this.playerX, 0.5, this.playerZ, 18, 2.2, 0x00f5d4, { life: 0.6, up: 2, gravity: 2 });
        this.showToast('TURBO! ⚡', 'turbo');
      }
    }
  }

  /** Collect Drum Lompat Barongsai (high 360° flip) or Sayap Terbang (sky flight)! */
  private checkPowerItems(): void {
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (it.used) continue;
      const zOk = Math.abs(it.z - this.playerZ) < 1.65;
      const xOk = Math.abs(LANES[it.lane] - this.playerX) < 1.18;
      if (!zOk || !xOk) continue;

      if (it.kind === 'drum' && this.flyT <= 0 && this.playerY < 1.35) {
        it.used = true;
        this.barongsaiCount++;
        this.barongsaiT = 1.25;
        this.invulnT = Math.max(this.invulnT, 1.25);
        this.playerVy = BARONGSAI_JUMP_VEL;
        this.ctx.player.triggerExternalFlip();
        this.ctx.sfx.jump(true);
        this.ctx.sfx.bling();
        this.ctx.fx.sparkles.burst(this.playerX, 0.8, this.playerZ, 26, 2.8, 0xffd166, { life: 0.75, up: 3.2, gravity: 2.2 });
        this.showToast('🥁 LOMPAT BARONGSAI!', 'turbo');
      } else if (it.kind === 'wings' && this.playerY < 2.6) {
        it.used = true;
        it.mesh.visible = false;
        this.flyCount++;
        this.flyT = FLY_DURATION;
        this.stumbleT = 0;
        this.invulnT = Math.max(this.invulnT, FLY_DURATION + 0.8);
        this.ctx.sfx.bling();
        this.ctx.sfx.ringPass();
        this.ctx.fx.sparkles.burst(this.playerX, 1.5, this.playerZ, 30, 3.2, 0x00f5d4, { life: 0.85, up: 3.5, gravity: 1.5 });
        this.showToast('🪽 TERBANG SUPERGLEN!', 'good');
      }
    }
  }

  private checkObstacles(): void {
    if (this.invulnT > 0 || this.flyT > 0) return;
    for (let i = 0; i < this.obstacles.length; i++) {
      const o = this.obstacles[i];
      if (o.hit) continue;
      const zDist = Math.abs(o.z - this.playerZ);
      const xDist = Math.abs(LANES[o.lane] - this.playerX);
      if (zDist < 0.95 && xDist < 0.92) {
        const clearH = o.kind === 'log' ? 0.58 : 1.95;
        if (this.playerY < clearH) {
          o.hit = true;
          o.mesh.visible = false;
          this.stumbleT = HitPenalty.dur;
          this.invulnT = 1.1;
          this.turboT = 0;
          this.ctx.sfx.thump();
          this.ctx.fx.stars.show(this.ctx.player.visualPosition, 0.85, 0.7);
          this.showToast('Awas! Lompat atau geser!', 'oops');
          break;
        }
      }
    }
  }

  private checkSmartGates(prevZ: number): void {
    let nearIdx = -1;
    let focusNow = false;
    for (let i = 0; i < this.gates.length; i++) {
      const g = this.gates[i];
      if (g.resolved) continue;
      const distAhead = this.playerZ - g.z;
      // Show question 65 m ahead (~7–8 s reading time) and slow down gently within 34 m ("Fokus Pintar").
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
          this.ctx.fx.sparkles.burst(this.playerX, 1.4, g.z, 28, 3.2, 0xffd166, { life: 0.9, up: 3, gravity: 3 });
          this.showToast(`PINTAR! +${GATE_BONUS} Koin ⚡`, 'good');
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
        setText(this.gateQuestionEl, this.gates[nearIdx].question);
        this.gatePromptEl.classList.add('show');
        const opts = this.gates[nearIdx].options;
        for (let i = 0; i < 3; i++) this.chipEls[i].textContent = String(opts[i]);
        this.chipsEl.classList.add('show');
        this.chipLane = -2;
        this.askGate(this.gates[nearIdx]);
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
      setText(this.gateSubEl, focusNow ? 'FOKUS! PILIH JALUR JAWABAN' : 'GERBANG PINTAR');
    }
  }

  /** Reads the gate question aloud ("1 + 2 = ?" -> clip for 1 + 2, or the generic "Berapa hasil tambahnya?"). */
  private askGate(g: SmartGate): void {
    const m = /^(\d+)\s*\+\s*(\d+)/.exec(g.question);
    this.gateVoice.ask(m ? mathGateClips(Number(m[1]), Number(m[2])) : { ids: [], fallback: ['quiz_hitung_015'] });
  }

  /** Bar as scaleX and markers as translate3d (compositor only, no layout); written only when the value changed. */
  private placeProgress(gp: number, cp: number): void {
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
    const cx = Math.round(w * (0.06 + cp * 0.84));
    if (cx !== this.lastCheetahPx) {
      this.lastCheetahPx = cx;
      this.cheetahMarkerEl.style.transform = `translate3d(${cx}px,-50%,0) translateX(-50%)`;
    }
  }

  private rivalRand(): number {
    this.rivalSeed = (Math.imul(this.rivalSeed, 1664525) + 1013904223) >>> 0;
    return this.rivalSeed / 4294967296;
  }

  private stepCheetah(dt: number): void {
    const R = CheetahRival;
    if (this.cheetahLaneCooldown > 0) this.cheetahLaneCooldown -= dt;
    if (this.rivalStumbleT > 0) this.rivalStumbleT -= dt;
    if (this.rivalNoteCool > 0) this.rivalNoteCool -= dt;
    if (this.toastCool > 0) this.toastCool -= dt;

    let hazardLog = false;
    let hazardRock = false;
    for (let i = 0; i < this.obstacles.length; i++) {
      const o = this.obstacles[i];
      const ahead = this.cheetahZ - o.z;
      if (o.lane !== this.cheetahLane || ahead > 6.5 || ahead < -0.6) continue;
      if (this.rivalPlan[i] === 0) this.rivalPlan[i] = this.rivalRand() < R.stumbleChance ? 2 : 1;
      if (this.rivalPlan[i] === 2) {
        // Misjudged it: runs straight in and trips (dizzy stars), then the child can catch up.
        if (ahead < 0.6 && this.cheetahY < (o.kind === 'log' ? 0.58 : 1.95)) {
          this.rivalPlan[i] = 3;
          this.rivalStumbleT = R.stumbleDur;
          this.ctx.fx.stars.show(this.cheetah.root.position, 0.8, 0.6);
        }
        continue;
      }
      if (this.rivalPlan[i] === 1 && ahead > 0) {
        if (o.kind === 'log') hazardLog = true;
        else hazardRock = true;
      }
    }
    if (hazardRock && this.cheetahLaneCooldown <= 0) {
      const candidates = this.cheetahLane === 1 ? [0, 2] : [1];
      for (const c of candidates) {
        const blocked = this.obstacles.some((o) => o.kind === 'rock' && o.lane === c && this.cheetahZ - o.z > -1 && this.cheetahZ - o.z < 8);
        if (!blocked) {
          this.cheetahLane = c;
          this.cheetahLaneCooldown = 0.6;
          break;
        }
      }
    } else if (hazardLog && this.cheetahY <= 0.02) {
      this.cheetahVy = 9.2;
    }

    // Speed: rubber band around the child (catches up when behind, eases a little when far ahead) + sprints + gate hesitation.
    const lead = this.cheetahZ - this.playerZ; // metres the child is ahead
    let cSpeed = rivalBandSpeed(R, lead);
    if (this.rivalBurstT > 0) {
      this.rivalBurstT -= dt;
      cSpeed += R.burstExtra;
      if (this.cheetahY <= 0.05) this.ctx.fx.sparkles.burst(this.cheetahX, 0.2, this.cheetahZ + 0.8, 1, 0.9, 0xffd166, { life: 0.3, up: 0.6, gravity: 1 });
    } else {
      this.rivalBurstTimer -= dt;
      if (this.rivalBurstTimer <= 0) {
        this.rivalBurstTimer = R.burstEvery * (0.7 + 0.6 * this.rivalRand());
        if (lead > -R.burstMaxAhead) {
          this.rivalBurstT = R.burstDur;
          if (this.toastTimer <= 0 && this.toastCool <= 0) this.showToast('Cheetah ngebut! 💨', 'oops');
        }
      }
    }
    for (let i = 0; i < this.gates.length; i++) {
      const dz = this.cheetahZ - this.gates[i].z;
      if (dz > 0 && dz < R.gateSlowDist) {
        cSpeed *= R.gateSlowMult;
        break;
      }
    }
    if (this.rivalStumbleT > 0) cSpeed *= R.stumbleMult;
    this.cheetahSpeedNow = cSpeed;

    // Overtake notes (with hysteresis) so the child feels the race.
    const side = lead > 4 ? 1 : lead < -4 ? -1 : this.rivalSide;
    if (side !== this.rivalSide) {
      if (this.rivalSide !== 0 && this.rivalNoteCool <= 0 && this.toastTimer <= 0 && this.toastCool <= 0) {
        this.showToast(side === 1 ? 'Kamu menyalip Cheetah! 🏁' : 'Cheetah menyalip! Ayo kejar! 🐆', side === 1 ? 'good' : 'oops');
        this.rivalNoteCool = 5;
      }
      this.rivalSide = side;
    }

    this.cheetahZ -= cSpeed * dt;
    if (this.cheetahZ <= -TRACK_LEN && this.cheetahFinishT === 0) {
      this.cheetahFinishT = this.elapsed;
    }

    this.cheetahX += (LANES[this.cheetahLane] - this.cheetahX) * (1 - Math.exp(-10 * dt));
    if (this.cheetahY > 0 || this.cheetahVy > 0) {
      this.cheetahY += this.cheetahVy * dt;
      this.cheetahVy -= GRAVITY * dt;
      if (this.cheetahY < 0) {
        this.cheetahY = 0;
        this.cheetahVy = 0;
      }
    }
    this.cheetah.root.position.set(this.cheetahX, this.cheetahY, this.cheetahZ);
  }

  private finishRace(): void {
    this.finishing = true;
    this.phase = 'finished';
    this.flyT = 0;
    this.barongsaiT = 0;
    this.gateFocus = false;
    this.speedEl.classList.remove('on');
    this.gatePromptEl.classList.remove('show', 'focus');
    this.chipsEl.classList.remove('show');
    this.powerEl.classList.remove('show');
    this.countEl.classList.remove('show');
    this.toastEl.classList.remove('show');

    const won = this.cheetahFinishT === 0 || this.elapsed <= this.cheetahFinishT;
    const firstStoryWin = this.isStoryRun && !this.ctx.save.isChapterDone('bab9');
    if (firstStoryWin) {
      this.ctx.save.markChapterDone('bab9');
      this.ctx.save.setBab9('', 3);
    }
    const reward = (firstStoryWin ? 25 : won ? WIN_BONUS : FINISH_BONUS) + this.trackCoins + this.gateCoins;
    this.ctx.save.addCoins(reward);
    const isNewRecord = this.ctx.save.recordBestTime('cheetahSec', this.elapsed);
    this.refreshBestLabel();

    this.ctx.sfx.fanfare();
    this.ctx.fx.sparkles.burst(this.playerX, 1.6, this.playerZ, 45, 4.5, 0xffd166, { life: 1.4, up: 4.5, gravity: 3 });

    this.finishTitleEl.textContent = won ? '🏆 MENANG! Superglen Tercepat!' : '🌟 HEBAT! Garis Finis!';
    this.finishSubEl.textContent = firstStoryWin
      ? 'Cheetah Lincah kagum dan sekarang jadi sahabat Superglen!'
      : won
        ? 'Cheetah Lincah kagum dengan kecepatan Superglen!'
        : 'Wah, seru banget! Ayo coba lagi untuk mengalahkan Cheetah Lincah!';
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

    // Follow player with sun shadows.
    const vp = this.ctx.player.visualPosition;
    if (this.follower) this.follower.follow(vp);
    else {
      this.sun.position.copy(vp).add(this.sunOffset);
      this.sun.target.position.copy(vp);
    }
    this.polish?.update(dt);

    const spin = this.totalTime * 3.4;
    for (let i = 0; i < this.coins.length; i++) {
      const c = this.coins[i];
      if (!c.taken) c.mesh.rotation.y = spin + i * 0.4;
    }

    // Animate collectible power-ups (spinning golden wings & pulsing Barongsai drums).
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (it.used && it.kind === 'wings') continue;
      if (it.kind === 'wings') {
        it.mesh.rotation.y = this.totalTime * 2.4 + i;
        it.mesh.position.y = 1.18 + Math.sin(this.totalTime * 3.8 + i) * 0.18;
      } else {
        const pulse = 1 + 0.07 * Math.sin(this.totalTime * 5.2 + i);
        it.mesh.scale.set(pulse, 1, pulse);
      }
    }

    if (this.phase === 'running') {
      this.cheetah.updateRun(dt, 11.2 * Math.max(0.85, Math.min(1.4, this.cheetahSpeedNow / CheetahRival.pace)), this.cheetahY);
      this.hudTimeAcc += dt;
      if (this.hudTimeAcc >= 0.1 || this.lastTimeTxt === '') {
        this.hudTimeAcc = 0;
        const tt = fmtSec(this.elapsed);
        if (tt !== this.lastTimeTxt) {
          this.lastTimeTxt = tt;
          this.timerEl.textContent = tt;
        }
      }
      this.placeProgress(Math.max(0, Math.min(1, -this.playerZ / TRACK_LEN)), Math.max(0, Math.min(1, -this.cheetahZ / TRACK_LEN)));

      if (this.flyT > 0) {
        setText(this.powerEl, `🪽 TERBANG ${Math.ceil(this.flyT)} dtk`);
        setCls(this.powerEl, 'show', true);
      } else if (this.barongsaiT > 0) {
        setText(this.powerEl, '🥁 LOMPAT BARONGSAI!');
        setCls(this.powerEl, 'show', true);
      } else {
        setCls(this.powerEl, 'show', false);
      }
    } else {
      this.cheetah.updateIdle(dt);
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.remove('show');
    }

    this.updateCameraPose(dt);

    const info = this.ctx.game.debugInfo;
    info.raceState = this.phase;
    info.lane = this.lane;
    info.progress = Math.round(Math.max(0, Math.min(100, (-this.playerZ / TRACK_LEN) * 100)));
    info.coins = this.trackCoins + this.gateCoins;
    info.gatesRight = this.gatesRight;
    info.elapsed = Math.round(this.elapsed * 100) / 100;
  }

  dispose(): void {}
}
