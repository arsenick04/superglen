import * as THREE from 'three';
import { startGate } from '../../core/StartGate';
import type { Level, LevelContext } from '../Level';
import { leaveCheetahRace } from '../progress';
import { CheetahModel } from './CheetahModel';
import './cheetah.css';

const LANES = [-2.5, 0, 2.5] as const;
const TRACK_LEN = 380;
const TRACK_HALF_W = 4.6;
const BASE_SPEED = 14.6;
const TURBO_EXTRA = 5.8;
const SUPER_TURBO_EXTRA = 7.2;
const STUMBLE_MULT = 0.56;
const JUMP_VEL = 10.8;
const GRAVITY = 28.5;
const FAST_DROP_VEL = -14.5;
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

const MATH_POOL: readonly MathPrompt[] = [
  { q: '1 + 1 = ?', ans: 2 },
  { q: '1 + 2 = ?', ans: 3 },
  { q: '2 + 2 = ?', ans: 4 },
  { q: '2 + 3 = ?', ans: 5 },
  { q: '3 + 1 = ?', ans: 4 },
  { q: '3 + 2 = ?', ans: 5 },
  { q: '3 + 3 = ?', ans: 6 },
  { q: '4 + 1 = ?', ans: 5 },
  { q: '4 + 2 = ?', ans: 6 },
  { q: '4 + 3 = ?', ans: 7 },
  { q: '5 + 1 = ?', ans: 6 },
  { q: '5 + 2 = ?', ans: 7 },
  { q: '5 + 3 = ?', ans: 8 },
  { q: '4 + 4 = ?', ans: 8 },
  { q: '6 + 2 = ?', ans: 8 },
  { q: '5 + 4 = ?', ans: 9 },
  { q: '6 + 3 = ?', ans: 9 },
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

function makeLogTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#8b5a2b';
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = '#6f451f';
    for (let y = 0; y < 128; y += 16) g.fillRect(0, y, 256, 5);
    // Bright kid-friendly jump-cue stripes in the center.
    g.fillStyle = '#ffd166';
    for (let x = 28; x < 230; x += 48) g.fillRect(x, 0, 20, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function fmtSec(sec: number): string {
  return `${sec.toFixed(2)} dtk`;
}

/**
 * Mini-game 1 (Babak 2): Balapan Cheetah Cepat.
 * 3-lane Subway Surfers-style savanna sprint with obstacles, boost pads, gold coins,
 * 3 "Gerbang Pintar" math turbo gates, animated 3D Cheetah rival, and Best Time records.
 */
export class CheetahRaceLevel implements Level {
  readonly id = 'cheetah-race';
  readonly spawn = { x: 0, y: 0, z: 0, yaw: Math.PI };

  private ctx!: LevelContext;
  private cheetah!: CheetahModel;
  private readonly obstacles: Obstacle[] = [];
  private readonly pads: BoostPad[] = [];
  private readonly coins: TrackCoin[] = [];
  private readonly gates: SmartGate[] = [];
  private readonly disposables: { dispose(): void }[] = [];

  // Pre-allocated camera pose [cx, cy, cz, lx, ly, lz] (zero per-frame allocs).
  private readonly camPose: [number, number, number, number, number, number] = [0, 3.8, 6.8, 0, 1.35, -11];
  private camX = 0;
  private camFov = 58;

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

  // Cheetah rival state
  private cheetahLane = 2;
  private cheetahX: number = LANES[2];
  private cheetahY = 0;
  private cheetahVy = 0;
  private cheetahZ = 0;
  private cheetahFinishT = 0;
  private cheetahLaneCooldown = 0;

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
  private timerEl!: HTMLSpanElement;
  private bestEl!: HTMLSpanElement;
  private coinEl!: HTMLSpanElement;
  private fillEl!: HTMLDivElement;
  private glenMarkerEl!: HTMLSpanElement;
  private cheetahMarkerEl!: HTMLSpanElement;
  private gatePromptEl!: HTMLDivElement;
  private gateQuestionEl!: HTMLSpanElement;
  private toastEl!: HTMLDivElement;
  private toastTimer = 0;
  private countEl!: HTMLDivElement;
  private hintEl!: HTMLDivElement;
  private finishEl!: HTMLDivElement;
  private finishTitleEl!: HTMLHeadingElement;
  private finishSubEl!: HTMLParagraphElement;
  private finishBadgeEl!: HTMLDivElement;
  private statTimeEl!: HTMLElement;
  private statCoinsEl!: HTMLElement;
  private statGatesEl!: HTMLElement;

  build(ctx: LevelContext): void {
    this.ctx = ctx;
    this.obstacles.length = 0;
    this.pads.length = 0;
    this.coins.length = 0;
    this.gates.length = 0;
    this.disposables.length = 0;

    // Bright sunny savanna sky & warm golden fog.
    ctx.scene.background = new THREE.Color(0x89d4ff);
    ctx.scene.fog = new THREE.Fog(0xf4ddb0, 48, 170);

    const hemi = new THREE.HemisphereLight(0xdff4ff, 0xd8a85c, 1.35);
    const sun = new THREE.DirectionalLight(0xfff1d0, 2.2);
    sun.position.set(18, 32, 16);
    ctx.root.add(hemi, sun);

    ctx.audio.music.setScene('pertarungan');

    // Superglen costume ready, normal Rapier movement locked while runner owns motion.
    ctx.game.setPlayerMode('superglen', false);
    ctx.game.setTransformAllowed(false);
    ctx.game.setSkills({ laser: false, shield: false, fly: false });
    ctx.game.setControlsEnabled(false);

    // Solid floor collider so any level-manager spawn probe lands safely at y = 0.
    ctx.physics.addFixedCuboid({ x: 12, y: 0.5, z: TRACK_LEN / 2 + 30 }, { x: 0, y: -0.5, z: -TRACK_LEN / 2 });

    this.buildEnvironment(ctx.root);
    this.buildCourse(ctx.root);

    this.cheetah = new CheetahModel(1.06);
    this.cheetah.root.rotation.y = Math.PI;
    ctx.root.add(this.cheetah.root);

    this.buildHud(ctx.ui);
    this.bindInputs();
    this.resetRun(true);

    // Register test hook only in test mode.
    if ((window as unknown as { __SG_TEST?: boolean }).__SG_TEST === true) {
      (window as unknown as { __cheetahRace?: unknown }).__cheetahRace = {
        getState: () => ({
          phase: this.phase,
          lane: this.lane,
          playerX: Math.round(this.playerX * 100) / 100,
          playerY: Math.round(this.playerY * 100) / 100,
          playerZ: Math.round(this.playerZ * 100) / 100,
          cheetahZ: Math.round(this.cheetahZ * 100) / 100,
          elapsed: Math.round(this.elapsed * 100) / 100,
          trackCoins: this.trackCoins,
          gateCoins: this.gateCoins,
          gatesRight: this.gatesRight,
          gates: this.gates.map((g) => ({ z: g.z, question: g.question, answer: g.answer, correctLane: g.correctLane, resolved: g.resolved })),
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
      ctx.player.clearExternalPose();
      ctx.cameraRig.setArenaPose(null);
      this.cheetah.dispose();
      for (const d of this.disposables) d.dispose();
      this.disposables.length = 0;
      this.unbindInputs();
      this.hudRoot.remove();
      delete (window as unknown as { __cheetahRace?: unknown }).__cheetahRace;
    });
  }

  private track<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    return x;
  }

  private buildEnvironment(root: THREE.Group): void {
    const len = TRACK_LEN + 90;
    const midZ = -TRACK_LEN / 2 - 10;

    // Sunlit savanna grass ground.
    const grassGeo = this.track(new THREE.PlaneGeometry(180, len));
    grassGeo.rotateX(-Math.PI / 2);
    const grassMat = this.track(new THREE.MeshStandardMaterial({ color: 0xa2c653, roughness: 0.92 }));
    const grass = new THREE.Mesh(grassGeo, grassMat);
    grass.position.set(0, -0.02, midZ);
    root.add(grass);

    // Ochre dirt 3-lane track.
    const roadGeo = this.track(new THREE.PlaneGeometry(TRACK_HALF_W * 2, len));
    roadGeo.rotateX(-Math.PI / 2);
    const roadMat = this.track(new THREE.MeshStandardMaterial({ color: 0xd99b52, roughness: 0.86 }));
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.position.set(0, 0.002, midZ);
    root.add(road);

    // Track shoulder borders (warm terracotta).
    const curbGeo = this.track(new THREE.BoxGeometry(0.45, 0.14, len));
    const curbMat = this.track(new THREE.MeshStandardMaterial({ color: 0xc26d38, roughness: 0.82 }));
    for (const sx of [-1, 1]) {
      const curb = new THREE.Mesh(curbGeo, curbMat);
      curb.position.set(sx * (TRACK_HALF_W + 0.15), 0.06, midZ);
      root.add(curb);
    }

    // Cream dashed lane lines between lanes (-1.25 and +1.25).
    const dashGeo = this.track(new THREE.PlaneGeometry(0.18, 2.8));
    dashGeo.rotateX(-Math.PI / 2);
    const dashMat = this.track(new THREE.MeshBasicMaterial({ color: 0xfff3d1 }));
    const dashCount = Math.floor(TRACK_LEN / 6) * 2;
    const dashes = new THREE.InstancedMesh(dashGeo, dashMat, dashCount);
    const m4 = new THREE.Matrix4();
    let idx = 0;
    for (let z = -4; z > -TRACK_LEN; z -= 6) {
      for (const lx of [-1.25, 1.25]) {
        if (idx < dashCount) {
          m4.makeTranslation(lx, 0.015, z);
          dashes.setMatrixAt(idx++, m4);
        }
      }
    }
    dashes.count = idx;
    dashes.instanceMatrix.needsUpdate = true;
    root.add(dashes);

    // Wooden fence posts + festive flags along both track sides (instanced).
    const postGeo = this.track(new THREE.CylinderGeometry(0.12, 0.15, 1.25, 8));
    const postMat = this.track(new THREE.MeshStandardMaterial({ color: 0x7c4a24, roughness: 0.85 }));
    const flagGeo = this.track(new THREE.ConeGeometry(0.28, 0.56, 3));
    flagGeo.rotateZ(-Math.PI / 2);
    const flagMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
    const postCount = Math.floor((TRACK_LEN + 20) / 10) * 2;
    const posts = new THREE.InstancedMesh(postGeo, postMat, postCount);
    const flags = new THREE.InstancedMesh(flagGeo, flagMat, postCount);
    const flagPalette = [new THREE.Color(0xff595e), new THREE.Color(0xffca3a), new THREE.Color(0x00bbf9), new THREE.Color(0x8ac926)];
    let pIdx = 0;
    for (let z = 6; z >= -TRACK_LEN - 10; z -= 10) {
      for (const sx of [-1, 1]) {
        if (pIdx < postCount) {
          m4.makeTranslation(sx * (TRACK_HALF_W + 0.9), 0.62, z);
          posts.setMatrixAt(pIdx, m4);
          m4.makeTranslation(sx * (TRACK_HALF_W + 0.65), 1.05, z);
          flags.setMatrixAt(pIdx, m4);
          flags.setColorAt(pIdx, flagPalette[pIdx % flagPalette.length]);
          pIdx++;
        }
      }
    }
    posts.count = pIdx;
    flags.count = pIdx;
    posts.instanceMatrix.needsUpdate = true;
    flags.instanceMatrix.needsUpdate = true;
    if (flags.instanceColor) flags.instanceColor.needsUpdate = true;
    root.add(posts, flags);

    // Stylized flat-top Acacia savanna trees along the outer savanna (instanced trunks + canopies).
    const trunkGeo = this.track(new THREE.CylinderGeometry(0.22, 0.36, 4.4, 8));
    const trunkMat = this.track(new THREE.MeshStandardMaterial({ color: 0x6f4726, roughness: 0.9 }));
    const crownGeo = this.track(new THREE.CylinderGeometry(2.6, 1.2, 1.05, 10));
    const crownMat = this.track(new THREE.MeshStandardMaterial({ color: 0x5c9436, roughness: 0.8 }));
    const treeCount = 46;
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    for (let i = 0; i < treeCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = 8 - i * 8.6 - (i % 3) * 1.4;
      const dist = 9.5 + ((i * 7) % 14);
      const scale = 0.85 + ((i * 13) % 5) * 0.14;
      pos.set(side * dist, 2.2 * scale, z);
      scl.set(scale, scale, scale);
      m4.compose(pos, q, scl);
      trunks.setMatrixAt(i, m4);
      pos.set(side * dist, 4.55 * scale, z);
      scl.set(scale * 1.15, scale, scale * 1.15);
      m4.compose(pos, q, scl);
      crowns.setMatrixAt(i, m4);
    }
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    root.add(trunks, crowns);

    // Distant warm savanna hills on both sides.
    const hillGeo = this.track(new THREE.SphereGeometry(18, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2));
    const hillMat = this.track(new THREE.MeshStandardMaterial({ color: 0xd4a957, roughness: 0.95 }));
    for (let i = 0; i < 10; i++) {
      const h = new THREE.Mesh(hillGeo, hillMat);
      const sx = i % 2 === 0 ? -1 : 1;
      h.position.set(sx * (44 + (i % 3) * 14), -1, -25 - i * 40);
      h.scale.set(1.4, 0.55 + (i % 3) * 0.2, 1.8);
      root.add(h);
    }

    // Start line checkered strip + START banner.
    const checkTex = this.track(makeCheckeredTexture());
    const lineGeo = this.track(new THREE.PlaneGeometry(TRACK_HALF_W * 2, 1.4));
    lineGeo.rotateX(-Math.PI / 2);
    const lineMat = this.track(new THREE.MeshBasicMaterial({ map: checkTex }));
    const startStrip = new THREE.Mesh(lineGeo, lineMat);
    startStrip.position.set(0, 0.025, -1.6);
    root.add(startStrip);

    // Grand FINISH arch at z = -TRACK_LEN.
    const finishStrip = new THREE.Mesh(lineGeo, lineMat);
    finishStrip.position.set(0, 0.025, -TRACK_LEN);
    root.add(finishStrip);

    const pillarGeo = this.track(new THREE.CylinderGeometry(0.32, 0.38, 6.2, 12));
    const pillarMat = this.track(new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.45 }));
    const capGeo = this.track(new THREE.SphereGeometry(0.45, 12, 10));
    const capMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.35, metalness: 0.2 }));
    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(pillarGeo, pillarMat);
      p.position.set(sx * (TRACK_HALF_W + 0.55), 3.1, -TRACK_LEN);
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(sx * (TRACK_HALF_W + 0.55), 6.3, -TRACK_LEN);
      root.add(p, cap);
    }
    const finTex = this.track(makeSignTexture('FINISH!', { bg: '#18181b', border: '#ffd166', color: '#ffe066', fontSize: 94 }));
    const finBanner = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(TRACK_HALF_W * 2 + 1.5, 1.7, 0.35)),
      this.track(new THREE.MeshBasicMaterial({ map: finTex })),
    );
    finBanner.position.set(0, 5.2, -TRACK_LEN);
    root.add(finBanner);
  }

  private buildCourse(root: THREE.Group): void {
    const logTex = this.track(makeLogTexture());
    const logGeo = this.track(new THREE.CylinderGeometry(0.31, 0.31, 2.05, 12));
    logGeo.rotateZ(Math.PI / 2);
    const logMat = this.track(new THREE.MeshStandardMaterial({ map: logTex, roughness: 0.78 }));

    const rockGeo = this.track(new THREE.DodecahedronGeometry(0.95, 0));
    const rockMat = this.track(new THREE.MeshStandardMaterial({ color: 0xb5653d, roughness: 0.85 }));
    const warnGeo = this.track(new THREE.BoxGeometry(1.5, 0.32, 0.2));
    const warnMat = this.track(new THREE.MeshStandardMaterial({ color: 0xff595e, emissive: 0x6b0f12, roughness: 0.4 }));

    const boostTex = this.track(makeBoostTexture());
    const boostGeo = this.track(new THREE.PlaneGeometry(1.9, 3.6));
    boostGeo.rotateX(-Math.PI / 2);
    const boostMat = this.track(new THREE.MeshBasicMaterial({ map: boostTex }));

    const coinGeo = this.track(new THREE.CylinderGeometry(0.36, 0.36, 0.1, 16));
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xffa600, emissiveIntensity: 0.35, roughness: 0.25, metalness: 0.5 }));

    const addLog = (lane: number, z: number): void => {
      const m = new THREE.Mesh(logGeo, logMat);
      m.position.set(LANES[lane], 0.31, z);
      root.add(m);
      this.obstacles.push({ kind: 'log', lane, z, hit: false, mesh: m });
    };

    const addRock = (lane: number, z: number): void => {
      const g = new THREE.Group();
      const r = new THREE.Mesh(rockGeo, rockMat);
      r.scale.set(0.95, 1.28, 0.88);
      r.position.y = 0.92;
      const w = new THREE.Mesh(warnGeo, warnMat);
      w.position.set(0, 1.92, 0.45);
      g.add(r, w);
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

    // Hand-tuned fun, varied, always-fair savanna course segments (clear around gates at -100, -200, -300).
    // Segment 1 (z = -24 to -82): gentle intro with jumpable logs, boost pad, coin trail.
    addCoin(1, -14); addCoin(1, -18); addCoin(1, -22);
    addLog(1, -30); addCoin(1, -30, 1.75);
    addRock(0, -46); addBoost(2, -46); addCoin(2, -52); addCoin(2, -56);
    addRock(2, -66); addLog(1, -66); addCoin(0, -64); addCoin(0, -68);
    addLog(0, -80); addLog(2, -80);

    // Segment 2 (z = -120 to -182): faster rhythm, double rocks leaving 1 clear lane + boost rewards.
    addBoost(1, -122);
    addRock(0, -134); addRock(2, -134); addCoin(1, -134); addCoin(1, -138);
    addLog(1, -150); addCoin(1, -150, 1.8); addRock(2, -150);
    addRock(0, -166); addRock(1, -166); addCoin(2, -164); addCoin(2, -168); addBoost(2, -174);

    // Segment 3 (z = -220 to -282): exciting slalom & jump combos.
    addLog(0, -222); addLog(1, -222); addLog(2, -222); addCoin(1, -222, 1.8);
    addRock(1, -238); addBoost(0, -240); addCoin(0, -246); addCoin(0, -250);
    addRock(0, -260); addRock(2, -260); addLog(1, -260); addCoin(1, -260, 1.8);
    addRock(1, -276); addRock(2, -276); addCoin(0, -274); addCoin(0, -278);

    // Final sprint (z = -318 to -368): thrilling homestretch with turbo pad & victory coins!
    addBoost(1, -320);
    addRock(0, -334); addLog(2, -334); addCoin(1, -332); addCoin(1, -336);
    addRock(1, -350); addBoost(2, -352); addCoin(2, -358); addCoin(2, -362); addCoin(2, -366);

    // 3 "Gerbang Pintar" math turbo gates at z = -100, -200, -300.
    const pool = [...MATH_POOL];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    const gateZs = [-100, -200, -300];
    const laneColors = ['#0ea5e9', '#10b981', '#a855f7'];
    const gatePostGeo = this.track(new THREE.CylinderGeometry(0.24, 0.28, 5.4, 10));
    const gatePostMat = this.track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 }));
    const panelGeo = this.track(new THREE.PlaneGeometry(2.15, 2.65));

    for (let gi = 0; gi < gateZs.length; gi++) {
      const z = gateZs[gi];
      const prompt = pool[gi];
      const correctLane = Math.floor(Math.random() * 3);
      const wrong = new Set<number>();
      while (wrong.size < 2) {
        const delta = (Math.random() < 0.5 ? -1 : 1) * (1 + Math.floor(Math.random() * 3));
        const cand = Math.max(1, Math.min(10, prompt.ans + delta));
        if (cand !== prompt.ans) wrong.add(cand);
      }
      const wrongs = [...wrong];
      const options: [number, number, number] = [0, 0, 0];
      let wi = 0;
      for (let l = 0; l < 3; l++) options[l] = l === correctLane ? prompt.ans : wrongs[wi++];

      // Arch pillars + big overhead question sign.
      for (const sx of [-1, 1]) {
        const p = new THREE.Mesh(gatePostGeo, gatePostMat);
        p.position.set(sx * (TRACK_HALF_W + 0.4), 2.7, z);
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
      sign.position.set(0, 4.75, z);
      root.add(sign);

      // 3 translucent glowing number panels across the 3 lanes.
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
        panel.position.set(LANES[l], 1.45, z);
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
      <div class="sg-race-top">
        <div class="sg-race-progress" aria-label="Kemajuan balapan">
          <div class="sg-race-track-line"><div class="sg-race-fill"></div></div>
          <span class="sg-race-marker cheetah" style="left:6%">🐆</span>
          <span class="sg-race-marker glen" style="left:6%">⭐</span>
          <span class="sg-race-flag">🏁</span>
        </div>
        <span class="sg-race-pill">⏱️ <span class="sg-r-time">0.00 dtk</span></span>
        <span class="sg-race-pill best">🏆 <span class="sg-r-best">--</span></span>
        <span class="sg-race-pill gold">🪙 <span class="sg-r-coin">0</span></span>
        <button type="button" class="sg-race-exit">Keluar</button>
      </div>
      <div class="sg-race-gate-prompt"><small>GERBANG PINTAR</small><span class="sg-r-q"></span></div>
      <div class="sg-race-toast"></div>
      <div class="sg-race-count">3</div>
      <div class="sg-race-hint">Geser kiri/kanan/atas atau tekan ◀ ▶ ⬆</div>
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
            <div class="sg-race-stat"><b class="sg-r-fgates">0/3</b><span>Gerbang</span></div>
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

    this.timerEl = root.querySelector('.sg-r-time')!;
    this.bestEl = root.querySelector('.sg-r-best')!;
    this.coinEl = root.querySelector('.sg-r-coin')!;
    this.fillEl = root.querySelector('.sg-race-fill')!;
    this.glenMarkerEl = root.querySelector('.sg-race-marker.glen')!;
    this.cheetahMarkerEl = root.querySelector('.sg-race-marker.cheetah')!;
    this.gatePromptEl = root.querySelector('.sg-race-gate-prompt')!;
    this.gateQuestionEl = root.querySelector('.sg-r-q')!;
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

    const bindTap = (sel: string, fn: () => void): void => {
      const el = root.querySelector(sel) as HTMLButtonElement;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        fn();
      });
    };
    bindTap('.sg-race-btn.left', () => this.shiftLane(-1));
    bindTap('.sg-race-btn.right', () => this.shiftLane(1));
    bindTap('.sg-race-btn.jump', () => this.triggerJump());

    root.querySelector('.sg-race-exit')!.addEventListener('click', () => this.exitRace());
    root.querySelector('.sg-race-cta.again')!.addEventListener('click', () => this.resetRun(false));
    root.querySelector('.sg-race-cta.back')!.addEventListener('click', () => this.exitRace());

    this.refreshBestLabel();
  }

  private refreshBestLabel(): void {
    const best = this.ctx.save.data.records.cheetahSec;
    this.bestEl.textContent = best > 0 ? fmtSec(best) : '--';
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (this.phase !== 'running') return;
    if (e.repeat) return;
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
    if (Math.abs(dx) >= Math.abs(dy)) {
      this.shiftLane(dx > 0 ? 1 : -1);
    } else if (dy < 0) {
      this.triggerJump();
    } else {
      this.triggerFastDrop();
    }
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
    if (this.phase !== 'running') return;
    if (this.playerY <= 0.08) {
      this.playerVy = JUMP_VEL;
      this.ctx.sfx.jump(false);
    }
  }

  private triggerFastDrop(): void {
    if (this.phase !== 'running') return;
    if (this.playerY > 0.15 && this.playerVy > FAST_DROP_VEL) {
      this.playerVy = FAST_DROP_VEL;
    }
  }

  private showToast(msg: string, tone: 'turbo' | 'good' | 'oops' = 'turbo'): void {
    this.toastEl.textContent = msg;
    this.toastEl.className = `sg-race-toast show${tone === 'good' ? ' good' : tone === 'oops' ? ' oops' : ''}`;
    this.toastTimer = 1.25;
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
    this.stumbleT = 0;
    this.invulnT = 0;
    this.elapsed = 0;
    this.trackCoins = 0;
    this.gateCoins = 0;
    this.gatesRight = 0;
    this.finishing = false;
    this.activeGateIdx = -1;

    this.cheetahLane = 2;
    this.cheetahX = LANES[2];
    this.cheetahY = 0;
    this.cheetahVy = 0;
    this.cheetahZ = 0;
    this.cheetahFinishT = 0;
    this.cheetahLaneCooldown = 0;

    for (const o of this.obstacles) {
      o.hit = false;
      o.mesh.visible = true;
    }
    for (const p of this.pads) p.used = false;
    for (const c of this.coins) {
      c.taken = false;
      c.mesh.visible = true;
    }
    for (const g of this.gates) {
      g.resolved = false;
      for (const panel of g.panels) panel.visible = true;
    }

    this.finishEl.classList.remove('show');
    this.gatePromptEl.classList.remove('show');
    this.toastEl.classList.remove('show');
    this.hintEl.classList.remove('hide');
    this.coinEl.textContent = '0';
    this.timerEl.textContent = '0.00 dtk';
    this.fillEl.style.width = '0%';
    this.glenMarkerEl.style.left = '6%';
    this.cheetahMarkerEl.style.left = '6%';

    this.ctx.player.setExternalPose(this.playerX, 0, this.playerZ, Math.PI, 0, false, 0, 0, true);
    this.cheetah.root.position.set(this.cheetahX, 0, this.cheetahZ);
    this.camX = 0;
    this.camFov = 58;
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
    this.camX += (this.playerX * 0.42 - this.camX) * k;
    const targetFov = this.turboT > 0 ? 65 : 58;
    this.camFov += (targetFov - this.camFov) * (1 - Math.exp(-Math.min(1, dt * 6)));

    const shake = this.stumbleT > 0.25 && !this.ctx.save.data.settings.reduceShake ? Math.sin(this.totalTime * 55) * 0.14 : 0;
    this.camPose[0] = this.camX + shake;
    this.camPose[1] = 3.75 + this.playerY * 0.34;
    this.camPose[2] = this.playerZ + 6.9;
    this.camPose[3] = this.camX * 0.65;
    this.camPose[4] = 1.38 + this.playerY * 0.18;
    this.camPose[5] = this.playerZ - 12.5;
    this.ctx.cameraRig.setArenaPose(this.camPose, this.camFov);
  }

  fixedUpdate(dt: number): void {
    this.pollGamepad();

    if (this.phase === 'waiting') {
      if (startGate.started) {
        this.phase = 'countdown';
        this.hudRoot.style.visibility = 'visible';
      }
      this.ctx.player.setExternalPose(this.playerX, 0, this.playerZ, Math.PI, 0, false, 0, 0);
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
      this.ctx.player.setExternalPose(this.playerX, 0, this.playerZ, Math.PI, 0, false, 0, 0);
      return;
    }

    if (this.phase === 'finished') {
      this.ctx.player.setExternalPose(this.playerX, 0, this.playerZ, 0, 0, false, 0, 0);
      return;
    }

    // ---- Running phase ----
    this.elapsed += dt;
    if (this.elapsed > 0.65 && this.countEl.classList.contains('show')) {
      this.countEl.classList.remove('show');
    }
    if (this.turboT > 0) this.turboT = Math.max(0, this.turboT - dt);
    if (this.stumbleT > 0) this.stumbleT = Math.max(0, this.stumbleT - dt);
    if (this.invulnT > 0) this.invulnT = Math.max(0, this.invulnT - dt);

    // Forward speed.
    let speed = BASE_SPEED;
    if (this.turboT > 0) speed += this.turboExtra;
    if (this.stumbleT > 0) speed *= STUMBLE_MULT;

    const prevZ = this.playerZ;
    this.playerZ -= speed * dt;

    // Smooth lane X tracking + dynamic lean.
    const targetX = LANES[this.lane];
    const xLerp = 1 - Math.exp(-16 * dt);
    const dx = targetX - this.playerX;
    this.playerX += dx * xLerp;
    this.playerTilt += (Math.max(-0.28, Math.min(0.28, -dx * 0.16)) - this.playerTilt) * (1 - Math.exp(-14 * dt));

    // Jump physics.
    const wasAir = this.playerY > 0.01;
    if (this.playerY > 0 || this.playerVy > 0) {
      this.playerY += this.playerVy * dt;
      this.playerVy -= GRAVITY * dt;
      if (this.playerY <= 0) {
        this.playerY = 0;
        this.playerVy = 0;
        if (wasAir) this.ctx.sfx.land(0.5);
      }
    }

    // Drive Superglen's animated 3D avatar.
    const yaw = Math.PI - dx * 0.12;
    this.ctx.player.setExternalPose(
      this.playerX,
      this.playerY,
      this.playerZ,
      yaw,
      speed,
      this.playerY > 0.04,
      this.playerVy,
      this.playerTilt,
    );

    // ---- Collisions: coins, boost pads, obstacles, Gerbang Pintar ----
    this.checkCoins();
    this.checkBoostPads();
    this.checkObstacles();
    this.checkSmartGates(prevZ);

    // ---- Cheetah Cepat AI ----
    this.stepCheetah(dt);

    // ---- Finish check ----
    if (this.playerZ <= -TRACK_LEN && !this.finishing) {
      this.finishRace();
    }
  }

  private checkCoins(): void {
    for (let i = 0; i < this.coins.length; i++) {
      const c = this.coins[i];
      if (c.taken) continue;
      if (Math.abs(c.z - this.playerZ) < 1.15 && Math.abs(LANES[c.lane] - this.playerX) < 1.05 && Math.abs(c.y - (this.playerY + 0.7)) < 1.15) {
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
    for (let i = 0; i < this.pads.length; i++) {
      const p = this.pads[i];
      if (p.used) continue;
      if (Math.abs(p.z - this.playerZ) < 1.8 && Math.abs(LANES[p.lane] - this.playerX) < 1.05 && this.playerY < 0.45) {
        p.used = true;
        this.turboT = Math.max(this.turboT, 1.6);
        this.turboExtra = Math.max(this.turboExtra, TURBO_EXTRA);
        this.ctx.sfx.ringPass();
        this.ctx.fx.sparkles.burst(this.playerX, 0.5, this.playerZ, 18, 2.2, 0x00f5d4, { life: 0.6, up: 2, gravity: 2 });
        this.showToast('TURBO! ⚡', 'turbo');
      }
    }
  }

  private checkObstacles(): void {
    if (this.invulnT > 0) return;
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
          this.stumbleT = 0.58;
          this.invulnT = 1.0;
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
    for (let i = 0; i < this.gates.length; i++) {
      const g = this.gates[i];
      if (g.resolved) continue;
      const distAhead = this.playerZ - g.z; // positive while gate is ahead
      if (distAhead > 0 && distAhead < 50 && nearIdx === -1) nearIdx = i;
      if (prevZ >= g.z && this.playerZ <= g.z) {
        g.resolved = true;
        const chosenLane = this.lane;
        g.panels[chosenLane].visible = false;
        if (chosenLane === g.correctLane) {
          this.gatesRight++;
          this.gateCoins += GATE_BONUS;
          this.coinEl.textContent = String(this.trackCoins + this.gateCoins);
          this.turboT = 2.25;
          this.turboExtra = SUPER_TURBO_EXTRA;
          this.ctx.sfx.quizRight();
          this.ctx.sfx.bling();
          this.ctx.fx.sparkles.burst(this.playerX, 1.4, g.z, 28, 3.2, 0xffd166, { life: 0.9, up: 3, gravity: 3 });
          this.showToast(`PINTAR! +${GATE_BONUS} Koin ⚡`, 'good');
        } else {
          this.ctx.sfx.quizWrong();
          this.showToast(`Jawabannya ${g.answer}! Semangat!`, 'oops');
        }
      }
    }
    if (nearIdx !== this.activeGateIdx) {
      this.activeGateIdx = nearIdx;
      if (nearIdx >= 0) {
        this.gateQuestionEl.textContent = this.gates[nearIdx].question;
        this.gatePromptEl.classList.add('show');
      } else {
        this.gatePromptEl.classList.remove('show');
      }
    }
  }

  private stepCheetah(dt: number): void {
    if (this.cheetahLaneCooldown > 0) this.cheetahLaneCooldown -= dt;

    // Smart obstacle avoidance for Cheetah Cepat.
    let hazardLog = false;
    let hazardRock = false;
    for (let i = 0; i < this.obstacles.length; i++) {
      const o = this.obstacles[i];
      const ahead = this.cheetahZ - o.z;
      if (ahead > 0 && ahead < 7.5 && o.lane === this.cheetahLane) {
        if (o.kind === 'log') hazardLog = true;
        else hazardRock = true;
      }
    }
    if (hazardRock && this.cheetahLaneCooldown <= 0) {
      // Pick an adjacent open lane.
      const candidates = this.cheetahLane === 1 ? [0, 2] : [1];
      for (const c of candidates) {
        const blocked = this.obstacles.some((o) => o.kind === 'rock' && o.lane === c && this.cheetahZ - o.z > -1 && this.cheetahZ - o.z < 9);
        if (!blocked) {
          this.cheetahLane = c;
          this.cheetahLaneCooldown = 0.6;
          break;
        }
      }
    } else if (hazardLog && this.cheetahY <= 0.02) {
      this.cheetahVy = 9.4;
    }

    // Gentle kid-friendly rubber-banding so races stay close & exciting!
    const diff = this.playerZ - this.cheetahZ; // positive if cheetah is ahead (more negative Z)
    let cSpeed = 14.35;
    if (diff > 9) cSpeed = 12.6; // Cheetah eases off slightly so child can catch up
    else if (diff < -10) cSpeed = 15.8; // Cheetah sprints to keep it exciting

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
    this.gatePromptEl.classList.remove('show');
    this.countEl.classList.remove('show');

    const won = this.cheetahFinishT === 0 || this.elapsed <= this.cheetahFinishT;
    const reward = (won ? WIN_BONUS : FINISH_BONUS) + this.trackCoins + this.gateCoins;
    this.ctx.save.addCoins(reward);
    const isNewRecord = this.ctx.save.recordBestTime('cheetahSec', this.elapsed);
    this.refreshBestLabel();

    this.ctx.sfx.fanfare();
    this.ctx.fx.sparkles.burst(this.playerX, 1.6, this.playerZ, 45, 4.5, 0xffd166, { life: 1.4, up: 4.5, gravity: 3 });

    this.finishTitleEl.textContent = won ? '🏆 MENANG! Superglen Tercepat!' : '🌟 HEBAT! Garis Finis!';
    this.finishSubEl.textContent = won
      ? 'Cheetah Cepat kagum dengan kecepatan Superglen!'
      : 'Wah, seru banget! Ayo coba lagi untuk mengalahkan Cheetah Cepat!';
    this.finishBadgeEl.style.display = isNewRecord ? 'inline-block' : 'none';
    this.statTimeEl.textContent = fmtSec(this.elapsed);
    this.statCoinsEl.textContent = `+${reward}`;
    this.statGatesEl.textContent = `${this.gatesRight}/${this.gates.length}`;
    this.finishEl.classList.add('show');
  }

  update(dt: number): void {
    this.totalTime += dt;

    // Spin coins & animate cheetah.
    const spin = this.totalTime * 3.4;
    for (let i = 0; i < this.coins.length; i++) {
      const c = this.coins[i];
      if (!c.taken) c.mesh.rotation.y = spin + i * 0.4;
    }

    if (this.phase === 'running') {
      this.cheetah.updateRun(dt, 15, this.cheetahY);
      this.timerEl.textContent = fmtSec(this.elapsed);
      const gp = Math.max(0, Math.min(1, -this.playerZ / TRACK_LEN));
      const cp = Math.max(0, Math.min(1, -this.cheetahZ / TRACK_LEN));
      this.fillEl.style.width = `${(gp * 100).toFixed(1)}%`;
      this.glenMarkerEl.style.left = `${(6 + gp * 84).toFixed(1)}%`;
      this.cheetahMarkerEl.style.left = `${(6 + cp * 84).toFixed(1)}%`;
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
