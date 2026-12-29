import * as THREE from 'three';
import { Quality } from '../../core/Quality';
import { ShadowFollower } from '../../core/ShadowSnap';
import { startGate } from '../../core/StartGate';
import type { Level, LevelContext } from '../Level';
import { applySky } from '../kota/Sky';
import { mountWorldVisualPolish, type WorldPolishHandle } from '../../fx/WorldVisualPolish';
import { WorldAtmosphere } from '../../fx/WorldAtmosphere';
import { natureAsset } from '../kota/CityNature';
import { AaraActor } from '../kota/Aara';
import { makeMaterials } from '../bab1/Batch';
import { leaveOrchardHarvest, orchardAutoStart, takeArrival } from '../progress';
import { GiraffeModel } from './GiraffeModel';
import { addOverheadBunting, mountSavanaNature, type SavanaProp } from './SavanaAssets';
import { GiraffeRival, giraffeMood } from '../../config/miniRivals';
import './giraffe.css';

const ARENA_HALF = 17.5;
const TREE_RING_R = 10.2;
const TREE_COUNT = 6;
const MATCH_SECONDS = 75;
const PICK_RADIUS = 1.9;
const WIN_BONUS = 15;
const FINISH_BONUS = 10;
/** A taken fruit never regrows on the same spot: its slot rests this long, and a fresh fruit appears on ANOTHER slot. */
const SLOT_COOLDOWN = 9;
const REGROW_DELAY = 4.5;
/** New fruit never appears closer than this to the player (so it cannot be re-grabbed at once). */
const REGROW_MIN_PLAYER_DIST = 4;
type OrchardPhase = 'explore' | 'waiting' | 'countdown' | 'playing' | 'finished';
type FruitKind = 'apple' | 'mango' | 'star';

interface TreeSpot {
  x: number;
  z: number;
  angle: number;
}

interface FruitNode {
  treeIdx: number;
  x: number;
  y: number;
  z: number;
  kind: FruitKind;
  active: boolean;
  respawnT: number;
  group: THREE.Group;
  appleMesh: THREE.Mesh;
  mangoMesh: THREE.Mesh;
  starMesh: THREE.Mesh;
  haloMesh: THREE.Mesh;
}

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Lush emerald tropical orchard grass PBR texture with sunlit wildflowers & subtle bump map. */
function makeOrchardMeadowTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const s = 512;
  const col = document.createElement('canvas');
  col.width = s;
  col.height = s;
  const g = col.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = s;
  bump.height = s;
  const bg = bump.getContext('2d')!;

  g.fillStyle = '#6db848';
  g.fillRect(0, 0, s, s);
  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, s, s);

  const rnd = seeded(71044);
  for (let i = 0; i < 110; i++) {
    const x = rnd() * s;
    const y = rnd() * s;
    const r = 18 + rnd() * 44;
    const hi = rnd() > 0.45;
    const gr = g.createRadialGradient(x, y, 2, x, y, r);
    gr.addColorStop(0, hi ? 'rgba(154, 214, 92, 0.35)' : 'rgba(66, 134, 48, 0.28)');
    gr.addColorStop(1, 'rgba(109, 184, 72, 0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }

  for (let i = 0; i < 2400; i++) {
    const x = rnd() * s;
    const y = rnd() * s;
    const len = 5 + rnd() * 10;
    const hi = rnd() > 0.5;
    g.strokeStyle = hi ? 'rgba(182, 232, 114, 0.32)' : 'rgba(54, 112, 36, 0.28)';
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rnd() - 0.5) * 4, y - len);
    g.stroke();

    bg.fillStyle = hi ? 'rgba(198,198,198,0.22)' : 'rgba(62,62,62,0.22)';
    bg.fillRect(x, y, 2.5, 4);
  }

  // Tiny cheerful sunlit clover & daisy dots.
  const petals = ['#fff6cc', '#ffd166', '#ffb4a2'];
  for (let i = 0; i < 55; i++) {
    g.fillStyle = petals[i % petals.length];
    g.beginPath();
    g.arc(rnd() * s, rnd() * s, 2.4 + rnd() * 2, 0, Math.PI * 2);
    g.fill();
  }

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(16, 16);
  map.anisotropy = 4;

  const bumpTex = new THREE.CanvasTexture(bump);
  bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.repeat.set(16, 16);
  bumpTex.anisotropy = 4;

  return { map, bump: bumpTex };
}

function makeGateBanner(title: string, sub: string, bg: string, border: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 176;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = bg;
    g.strokeStyle = border;
    g.lineWidth = 10;
    g.beginPath();
    g.roundRect(6, 6, 500, 164, 24);
    g.fill();
    g.stroke();

    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.font = '900 40px system-ui, "Arial Rounded MT Bold", sans-serif';
    g.lineWidth = 8;
    g.strokeStyle = 'rgba(0,0,0,0.45)';
    g.fillStyle = '#ffe066';
    g.strokeText(title, 256, 70);
    g.fillText(title, 256, 70);

    g.font = '800 28px system-ui, "Arial Rounded MT Bold", sans-serif';
    g.fillStyle = '#ffffff';
    g.fillText(sub, 256, 130);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Map 2 (Part 2): Kebun Buah Bukit HD (`?level=kebun-buah`).
 * Seamless open tropical orchard + Lomba Petik Buah vs sculpted PBR Jerapah Serakah!
 * Uses HDRI Sky, real sun shadows, PBR wildflower meadow textures, Quaternius 3D trees/bushes/flowers/rocks,
 * bouncy Barongsai harvest drums, Aara with her translator, Chapter 10 story intro/outro, and Best Harvest records.
 */
export class OrchardLevel implements Level {
  readonly id = 'kebun-buah';
  readonly spawn = { x: 0, y: 0, z: 12.2, yaw: Math.PI };

  private ctx!: LevelContext;
  private sun!: THREE.DirectionalLight;
  private polish: WorldPolishHandle | null = null;
  private follower: ShadowFollower | null = null;
  private readonly sunOffset = new THREE.Vector3(22, 32, 18);
  private giraffe!: GiraffeModel;
  private aara!: AaraActor;
  private atmo!: WorldAtmosphere;
  private talkRing!: THREE.Mesh;
  private readonly trees: TreeSpot[] = [];
  private readonly fruits: FruitNode[] = [];
  private readonly disposables: { dispose(): void }[] = [];

  private phase: OrchardPhase = 'explore';
  private countdownT = 3.1;
  private lastCountLabel = '';
  private timeLeft = MATCH_SECONDS;
  private totalTime = 0;
  private playerScore = 0;
  private giraffeScore = 0;
  private starPicked = 0;
  private finishing = false;
  private leaving = false;
  private dialogBusy = false;

  private orderKind: 'apple' | 'mango' | null = null;
  private orderTimer = 8;
  private starSpawnTimer = 7.5;

  // Giraffe AI state
  private gX = 2.0;
  private gZ = -2.0;
  private gYaw = -0.3;
  private gTarget: FruitNode | null = null;
  private gStandX = 0;
  private gStandZ = 0;
  private regrowTimers: number[] = [];
  private frozenGiraffe = false;
  /** Test only: a kinematic stand-in for the child (see the `botMatch` hook). */
  private botPos: THREE.Vector3 | null = null;
  private gState: 'walk' | 'reach' = 'walk';
  private gReachT = 0;
  private gReachDur = 1.4;
  private gSpeed = 0;

  private readonly pPos = new THREE.Vector3();

  // HUD DOM elements
  private hudRoot!: HTMLDivElement;
  private glenScoreEl!: HTMLSpanElement;
  private giraffeScoreEl!: HTMLSpanElement;
  private timerPillEl!: HTMLSpanElement;
  private timerEl!: HTMLSpanElement;
  private bestEl!: HTMLSpanElement;
  private orderEl!: HTMLDivElement;
  private toastEl!: HTMLDivElement;
  private toastTimer = 0;
  private countEl!: HTMLDivElement;
  private hintEl!: HTMLDivElement;
  private finishEl!: HTMLDivElement;
  private finishTitleEl!: HTMLHeadingElement;
  private finishSubEl!: HTMLParagraphElement;
  private finishBadgeEl!: HTMLDivElement;
  private statPlayerEl!: HTMLElement;
  private statGiraffeEl!: HTMLElement;
  private statCoinsEl!: HTMLElement;
  private backBtnEl!: HTMLButtonElement;
  private againBtnEl!: HTMLButtonElement;

  build(ctx: LevelContext): void {
    this.ctx = ctx;
    this.trees.length = 0;
    this.fruits.length = 0;
    this.disposables.length = 0;
    this.follower = null;
    this.leaving = false;
    this.dialogBusy = false;
    takeArrival(this.id);

    // HDRI Sky + lush sunny tropical orchard light + real sun shadows.
    ctx.scene.background = new THREE.Color(0x95dbff);
    ctx.scene.fog = new THREE.Fog(0xd4f2dc, 42, 130);

    const hemi = new THREE.HemisphereLight(0xe4f7ff, 0x8cc95c, 1.25);
    this.sun = new THREE.DirectionalLight(0xfff0cc, 2.3);
    applySky(ctx.scene, () => {
      hemi.intensity = 0.95;
      this.sun.intensity = 2.15;
    });
    this.sun.castShadow = Quality.shadows;
    if (Quality.shadows) {
      const s = this.sun.shadow;
      s.camera.near = 6;
      s.camera.far = 90;
      s.radius = Quality.isTouch ? 2.0 : 2.8;
      s.bias = -0.0004;
      s.normalBias = 0.04;
      this.follower = new ShadowFollower(this.sun, this.sunOffset, 26, Quality.shadowMapSize);
    }
    ctx.root.add(hemi, this.sun, this.sun.target);
    this.polish = mountWorldVisualPolish(ctx, {
      mood: 'day',
      surface: 'grass',
      rayColor: 0xf4ffbd,
      rayStrength: 0.17,
      rays: [
        [-16, 0, -14, 1.2], [14, 0, -16, 1.15], [0, 0, -24, 1.25],
        [-20, 0, 8, 1.1], [20, 0, 10, 1.1], [-10, 0, 22, 1.1], [12, 0, 20, 1.1],
      ],
    });
    ctx.onDispose(() => { this.polish = null; });

    ctx.audio.music.setScene('jelajah');

    ctx.game.setPlayerMode('superglen', false);
    ctx.game.setTransformAllowed(true);
    ctx.game.setSkills({ laser: false, shield: false, fly: true });
    ctx.player.flight.maxFlyHeight = 12.5;
    const bounds = { minX: -ARENA_HALF + 0.9, maxX: ARENA_HALF - 0.9, minZ: -ARENA_HALF + 0.9, maxZ: ARENA_HALF - 0.9 };
    ctx.player.flight.bounds = bounds;
    ctx.player.flight.groundBounds = bounds;

    // Ground + perimeter colliders.
    ctx.physics.addFixedCuboid({ x: ARENA_HALF + 5, y: 0.5, z: ARENA_HALF + 5 }, { x: 0, y: -0.5, z: 0 });
    const wallH = 6;
    ctx.physics.addFixedCuboid({ x: ARENA_HALF + 1, y: wallH, z: 0.4 }, { x: 0, y: wallH, z: -ARENA_HALF - 0.4 });
    ctx.physics.addFixedCuboid({ x: ARENA_HALF + 1, y: wallH, z: 0.4 }, { x: 0, y: wallH, z: ARENA_HALF + 0.4 });
    ctx.physics.addFixedCuboid({ x: 0.4, y: wallH, z: ARENA_HALF + 1 }, { x: -ARENA_HALF - 0.4, y: wallH, z: 0 });
    ctx.physics.addFixedCuboid({ x: 0.4, y: wallH, z: ARENA_HALF + 1 }, { x: ARENA_HALF + 0.4, y: wallH, z: 0 });

    this.buildOrchardScenery(ctx);
    this.buildFruits(ctx.root);
    this.buildCharactersAndGates(ctx);
    this.buildHud(ctx.ui);

    const autoParam = new URLSearchParams(window.location.search).get('auto') === '1';
    if (orchardAutoStart || autoParam) {
      this.startHarvestCountdown(true);
    } else {
      this.enterExploreMode();
    }

    if ((window as unknown as { __SG_TEST?: boolean }).__SG_TEST === true) {
      (window as unknown as { __orchard?: unknown }).__orchard = {
        getState: () => ({
          phase: this.phase,
          timeLeft: Math.round(this.timeLeft * 10) / 10,
          playerScore: this.playerScore,
          giraffeScore: this.giraffeScore,
          starPicked: this.starPicked,
          activeFruits: this.fruits.filter((f) => f.active).length,
          fruits: this.fruits.map((f) => ({ x: f.x, y: f.y, z: f.z, kind: f.kind, active: f.active })),
          giraffeTarget: this.gTarget ? { x: this.gTarget.x, y: this.gTarget.y, z: this.gTarget.z } : null,
          giraffeState: this.gState,
          orderKind: this.orderKind,
        }),
        startNow: () => {
          this.startHarvestCountdown(false);
          this.phase = 'playing';
          this.hudRoot.style.visibility = 'visible';
          this.countEl.classList.remove('show');
          this.ctx.game.setControlsEnabled(true);
        },
        pickNextFruit: () => {
          const f = this.fruits.find((x) => x.active);
          if (!f) return null;
          this.ctx.player.teleport(f.x, f.y, f.z);
          this.ctx.player.updateVisual(1, 0);
          return { x: f.x, y: f.y, z: f.z, kind: f.kind };
        },
        spawnStarNow: () => this.spawnStarFruit(),
        /** Test: run the gameplay step for this many seconds at once (the headless renderer is too slow to wait in real time). */
        simulate: (sec: number) => {
          for (let t = 0; t < sec; t += 1 / 60) this.fixedUpdate(1 / 60);
        },
        /**
         * Test: plays a whole round with a simple model of a child (flies/walks straight to the nearest fruit at `speed` m/s,
         * thinks `think` s before each new target). `idle` stands still. Returns the final score.
         */
        botMatch: (prof: { speed: number; think: number; stars: boolean; idle?: boolean }) => {
          const pos = new THREE.Vector3(0, 0.6, 5.5);
          this.botPos = pos;
          // Fixed random numbers during the simulated round (regrowing fruit, order kind) so the result is repeatable.
          const realRandom = Math.random;
          let rs = 987654321;
          Math.random = () => {
            rs = (Math.imul(rs, 1664525) + 1013904223) >>> 0;
            return rs / 4294967296;
          };
          let tgt = -1;
          let thinkT = prof.think;
          const dt = 1 / 60;
          let guard = 0;
          while (this.phase === 'playing' && !this.finishing && guard++ < 60 * 120) {
            if (!prof.idle) {
              if (tgt < 0 || !this.fruits[tgt].active) {
                tgt = -1;
                thinkT -= dt;
                if (thinkT <= 0) {
                  let best = Infinity;
                  for (let i = 0; i < this.fruits.length; i++) {
                    const f = this.fruits[i];
                    if (!f.active) continue;
                    let c = Math.hypot(f.x - pos.x, f.y - pos.y, f.z - pos.z);
                    if (prof.stars && f.kind === 'star') c -= 4;
                    if (prof.stars && this.orderKind && f.kind === this.orderKind) c -= 2;
                    if (c < best) {
                      best = c;
                      tgt = i;
                    }
                  }
                  thinkT = prof.think;
                }
              } else {
                const f = this.fruits[tgt];
                const dx = f.x - pos.x;
                const dy = f.y - pos.y;
                const dz = f.z - pos.z;
                const d = Math.hypot(dx, dy, dz);
                if (d > 1.5) {
                  const k = Math.min(1, (prof.speed * dt) / d);
                  pos.x += dx * k;
                  pos.y += dy * k;
                  pos.z += dz * k;
                }
              }
            }
            this.fixedUpdate(dt);
          }
          this.botPos = null;
          Math.random = realRandom;
          return { player: this.playerScore, giraffe: this.giraffeScore, phase: this.phase };
        },
        freezeGiraffe: (on: boolean) => {
          this.frozenGiraffe = on;
        },
        /** Test: a giraffe pick of the fruit at this index (same code path as the AI). */
        giraffeTake: (idx: number) => this.takeFruit(this.fruits[idx]),
        setTimeLeft: (s: number) => {
          this.timeLeft = s;
        },
      };
    }

    ctx.onDispose(() => {
      this.giraffe.dispose();
      this.aara.dispose();
      for (const d of this.disposables) d.dispose();
      this.disposables.length = 0;
      this.hudRoot.remove();
      delete (window as unknown as { __orchard?: unknown }).__orchard;
    });
  }

  private track<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    return x;
  }

  private buildOrchardScenery(ctx: LevelContext): void {
    const root = ctx.root;

    // PBR lush tropical orchard meadow.
    const { map: mMap, bump: mBump } = makeOrchardMeadowTextures();
    this.track(mMap);
    this.track(mBump);
    const lawnGeo = this.track(new THREE.PlaneGeometry(160, 160));
    lawnGeo.rotateX(-Math.PI / 2);
    const lawnMat = this.track(new THREE.MeshStandardMaterial({ map: mMap, bumpMap: mBump, bumpScale: 0.06, roughness: 0.9 }));
    const lawn = new THREE.Mesh(lawnGeo, lawnMat);
    lawn.position.y = -0.02;
    lawn.receiveShadow = Quality.shadows;
    root.add(lawn);

    // Warm sandy circular garden path & sunny center plaza.
    const pathGeo = this.track(new THREE.RingGeometry(TREE_RING_R - 2.3, TREE_RING_R + 1.5, 48));
    pathGeo.rotateX(-Math.PI / 2);
    const pathMat = this.track(new THREE.MeshStandardMaterial({ color: 0xe3c382, roughness: 0.9 }));
    const path = new THREE.Mesh(pathGeo, pathMat);
    path.position.y = 0.01;
    path.receiveShadow = Quality.shadows;
    root.add(path);

    const centerGeo = this.track(new THREE.CircleGeometry(3.6, 28));
    centerGeo.rotateX(-Math.PI / 2);
    const centerMat = this.track(new THREE.MeshStandardMaterial({ color: 0xebd08a, roughness: 0.88 }));
    const center = new THREE.Mesh(centerGeo, centerMat);
    center.position.y = 0.015;
    center.receiveShadow = Quality.shadows;
    root.add(center);

    // Overhead festive pennant bunting welcoming Superglen into Kebun Buah!
    addOverheadBunting(root, 6.2, 5.4, 7.5, this.disposables);

    // Charming white wooden picket perimeter fence.
    const fenceMat = this.track(new THREE.MeshStandardMaterial({ color: 0xfef9ef, roughness: 0.72 }));
    const postGeo = this.track(new THREE.BoxGeometry(0.24, 1.35, 0.24));
    const railGeo = this.track(new THREE.BoxGeometry(ARENA_HALF * 2, 0.16, 0.12));
    const perSide = 14;
    const posts = new THREE.InstancedMesh(postGeo, fenceMat, perSide * 4);
    const m4 = new THREE.Matrix4();
    let pIdx = 0;
    for (let i = 0; i < perSide; i++) {
      const t = -ARENA_HALF + (i / (perSide - 1)) * ARENA_HALF * 2;
      m4.makeTranslation(t, 0.67, -ARENA_HALF); posts.setMatrixAt(pIdx++, m4);
      m4.makeTranslation(t, 0.67, ARENA_HALF); posts.setMatrixAt(pIdx++, m4);
      m4.makeTranslation(-ARENA_HALF, 0.67, t); posts.setMatrixAt(pIdx++, m4);
      m4.makeTranslation(ARENA_HALF, 0.67, t); posts.setMatrixAt(pIdx++, m4);
    }
    posts.castShadow = Quality.shadows;
    posts.instanceMatrix.needsUpdate = true;
    root.add(posts);

    for (const y of [0.48, 1.02]) {
      for (const sz of [-1, 1]) {
        const r = new THREE.Mesh(railGeo, fenceMat);
        r.position.set(0, y, sz * ARENA_HALF);
        root.add(r);
      }
      for (const sx of [-1, 1]) {
        const r = new THREE.Mesh(railGeo, fenceMat);
        r.rotation.y = Math.PI / 2;
        r.position.set(sx * ARENA_HALF, y, 0);
        root.add(r);
      }
    }

    // Lush rolling tropical green hills on the horizon.
    const hillGeo = this.track(new THREE.SphereGeometry(16, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2));
    const hillMat = this.track(new THREE.MeshStandardMaterial({ color: 0x5aa844, roughness: 0.94 }));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.25;
      const h = new THREE.Mesh(hillGeo, hillMat);
      h.position.set(Math.cos(a) * 44, -0.8, Math.sin(a) * 44);
      h.scale.set(1.6, 0.72 + (i % 3) * 0.22, 1.4);
      root.add(h);
    }

    // 6 Giant Scenic Fruit Trees using real Quaternius 3D tree geometry + bouncy Barongsai harvest drums!
    const treeAsset = natureAsset('tree_a');
    const fallbackTrunkGeo = treeAsset ? null : this.track(new THREE.CylinderGeometry(0.55, 0.85, 4.7, 12));
    const fallbackTrunkMat = treeAsset ? null : this.track(new THREE.MeshStandardMaterial({ color: 0x7c4a24, roughness: 0.88 }));
    const fallbackCrownGeo = treeAsset ? null : this.track(new THREE.DodecahedronGeometry(2.4, 1));
    const fallbackCrownMat = treeAsset ? null : this.track(new THREE.MeshStandardMaterial({ color: 0x3da34d, roughness: 0.78 }));

    const drumGeo = this.track(new THREE.CylinderGeometry(1.15, 1.05, 0.38, 20));
    const drumMat = this.track(new THREE.MeshStandardMaterial({ color: 0xd93829, emissive: 0x5c1109, emissiveIntensity: 0.18, roughness: 0.42 }));
    const drumBandGeo = this.track(new THREE.TorusGeometry(1.12, 0.06, 8, 24));
    drumBandGeo.rotateX(Math.PI / 2);
    const drumBandMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.3, metalness: 0.45 }));
    const drumTopGeo = this.track(new THREE.CylinderGeometry(0.98, 0.98, 0.06, 20));
    const drumTopMat = this.track(new THREE.MeshStandardMaterial({ color: 0xfff5db, roughness: 0.5 }));

    for (let i = 0; i < TREE_COUNT; i++) {
      // Offset by PI/6 so the South entrance -> Center plaza -> North horizon stays wide open!
      const angle = (i / TREE_COUNT) * Math.PI * 2 - Math.PI / 2 + Math.PI / TREE_COUNT;
      const x = Math.cos(angle) * TREE_RING_R;
      const z = Math.sin(angle) * TREE_RING_R;
      this.trees.push({ x, z, angle });

      if (treeAsset) {
        const m = new THREE.Mesh(treeAsset.geometry, treeAsset.material);
        const targetH = 7.4;
        const s = targetH / Math.max(1, treeAsset.size.y);
        m.position.set(x, 0, z);
        m.rotation.y = angle + i * 0.9;
        m.scale.set(s * 1.15, s, s * 1.15);
        m.castShadow = Quality.shadows;
        m.receiveShadow = Quality.shadows;
        root.add(m);
      } else if (fallbackTrunkGeo && fallbackTrunkMat && fallbackCrownGeo && fallbackCrownMat) {
        const tr = new THREE.Mesh(fallbackTrunkGeo, fallbackTrunkMat);
        tr.position.set(x, 2.35, z);
        const cr = new THREE.Mesh(fallbackCrownGeo, fallbackCrownMat);
        cr.position.set(x, 5.4, z);
        root.add(tr, cr);
      }
      ctx.physics.addFixedCylinder(2.5, 0.85, { x, y: 2.5, z });

      // Bouncy Barongsai harvest drum pad right inside each tree trunk for joyful Lompat Irama bounces!
      const dx = x - Math.cos(angle) * 2.35;
      const dz = z - Math.sin(angle) * 2.35;
      const drum = new THREE.Mesh(drumGeo, drumMat);
      drum.position.set(dx, 0.19, dz);
      drum.castShadow = Quality.shadows;
      const band = new THREE.Mesh(drumBandGeo, drumBandMat);
      band.position.set(dx, 0.35, dz);
      const top = new THREE.Mesh(drumTopGeo, drumTopMat);
      top.position.set(dx, 0.39, dz);
      root.add(drum, band, top);
      const col = ctx.physics.addFixedCylinder(0.2, 1.15, { x: dx, y: 0.2, z: dz });
      ctx.player.rhythm.registerBounce(col.collider);
    }

    // Surrounding real 3D Quaternius perimeter orchard trees, flowerbeds, bushes, grass tufts, & rocks!
    const props: SavanaProp[] = [];
    const leafTints = [0xffffff, 0xe8ffd8, 0xd8f8c8, 0xfff5d4];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const dist = 21.5 + (i % 4) * 3.8;
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      const s = 1.1 + (i % 3) * 0.22;
      props.push({ id: i % 4 === 0 ? 'pine_a' : 'tree_a', x, y: 0, z, yaw: a * 1.7, sx: s, sy: s, sz: s, tint: leafTints[i % leafTints.length] });
    }
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2 + 0.1;
      const dist = 14.5 + (i % 4) * 1.6;
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      if (Math.abs(x) < 4.5 && z > 10) continue; // keep South exit clear
      const id = i % 3 === 0 ? 'flowerbed' : i % 3 === 1 ? 'bush' : 'grass';
      const s = 0.85 + (i % 3) * 0.25;
      props.push({ id, x, y: 0, z, yaw: i * 1.9, sx: s, sy: s, sz: s, tint: 0xffffff });
    }
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.3;
      const dist = 15.8 + (i % 2) * 3.5;
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      if (Math.abs(x) < 5 && z > 10) continue;
      const s = 0.9 + (i % 3) * 0.35;
      props.push({ id: 'rock', x, y: 0, z, yaw: i * 1.3, sx: s, sy: s * 0.8, sz: s, tint: 0xd8d2c5 });
    }
    mountSavanaNature(root, props, this.disposables);
  }

  private buildFruits(root: THREE.Group): void {
    const appleGeo = this.track(new THREE.SphereGeometry(0.44, 14, 12));
    const appleMat = this.track(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x7f1d1d, emissiveIntensity: 0.25, roughness: 0.22 }));
    const mangoGeo = this.track(new THREE.SphereGeometry(0.44, 14, 12));
    mangoGeo.scale(0.86, 1.18, 0.86);
    const mangoMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffb703, emissive: 0x7c4800, emissiveIntensity: 0.25, roughness: 0.22 }));
    const starGeo = this.track(new THREE.OctahedronGeometry(0.58, 0));
    const starMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffae00, emissiveIntensity: 0.65, roughness: 0.16, metalness: 0.5 }));
    const leafGeo = this.track(new THREE.ConeGeometry(0.14, 0.28, 6));
    const leafMat = this.track(new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.5 }));
    const haloGeo = this.track(new THREE.RingGeometry(0.58, 0.75, 22));
    const haloMat = this.track(new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.68, side: THREE.DoubleSide, depthWrite: false }));

    const offsets: readonly [number, number, number][] = [
      [-1.85, 2.55, 0],
      [0.5, 5.5, 2.45],
      [0.5, 6.4, -2.45],
    ];

    for (let ti = 0; ti < this.trees.length; ti++) {
      const tr = this.trees[ti];
      const cos = Math.cos(tr.angle);
      const sin = Math.sin(tr.angle);
      for (let oi = 0; oi < offsets.length; oi++) {
        const [radial, y, tangent] = offsets[oi];
        const fx = tr.x + cos * radial - sin * tangent;
        const fz = tr.z + sin * radial + cos * tangent;
        const kind: FruitKind = (ti + oi) % 2 === 0 ? 'apple' : 'mango';

        const g = new THREE.Group();
        g.position.set(fx, y, fz);

        const appleMesh = new THREE.Mesh(appleGeo, appleMat);
        const mangoMesh = new THREE.Mesh(mangoGeo, mangoMat);
        const starMesh = new THREE.Mesh(starGeo, starMat);
        const leaf = new THREE.Mesh(leafGeo, leafMat);
        leaf.position.set(0.08, 0.48, 0);
        leaf.rotation.z = -0.5;
        const haloMesh = new THREE.Mesh(haloGeo, haloMat);
        g.add(appleMesh, mangoMesh, starMesh, leaf, haloMesh);
        root.add(g);

        const node: FruitNode = {
          treeIdx: ti,
          x: fx,
          y,
          z: fz,
          kind,
          active: true,
          respawnT: 0,
          group: g,
          appleMesh,
          mangoMesh,
          starMesh,
          haloMesh,
        };
        this.applyFruitVisual(node);
        this.fruits.push(node);
      }
    }
  }

  private buildCharactersAndGates(ctx: LevelContext): void {
    const root = ctx.root;

    // Sculpted PBR Jerapah Serakah + Aara in the sunny orchard center!
    this.giraffe = new GiraffeModel(0.95);
    this.giraffe.root.position.set(this.gX, 0, this.gZ);
    this.giraffe.root.rotation.y = this.gYaw;
    root.add(this.giraffe.root);

    const mats = makeMaterials();
    this.aara = new AaraActor(mats.lit, ctx.dialog);
    this.atmo = new WorldAtmosphere(ctx, 'orchard');
    this.aara.setLevel(3);
    this.aara.place(-2.1, -1.6, 0.35);
    root.add(this.aara.group);

    const ringGeo = this.track(new THREE.RingGeometry(1.4, 1.68, 32));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = this.track(new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false }));
    this.talkRing = new THREE.Mesh(ringGeo, ringMat);
    this.talkRing.position.set(0, 0.05, -0.8);
    root.add(this.talkRing);

    ctx.interactions.add({
      position: new THREE.Vector3(0, 0.6, -0.8),
      radius: 3.6,
      icon: 'talk',
      promptHeight: 2.1,
      enabled: () => this.phase === 'explore' && !this.dialogBusy && !this.leaving,
      onInteract: () => this.onTalkGiraffe(),
    });

    // South Return Gate: KOTA BOTANICA
    const pillarGeo = this.track(new THREE.CylinderGeometry(0.24, 0.28, 4.4, 12));
    const blueMat = this.track(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45 }));
    const goldMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.3, metalness: 0.35 }));
    const capGeo = this.track(new THREE.SphereGeometry(0.35, 12, 10));
    const kotaTex = this.track(makeGateBanner('KOTA BOTANICA', 'Kembali ke Kota', '#1e3a5f', '#72efdd'));
    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(pillarGeo, blueMat);
      p.position.set(sx * 2.8, 2.2, 16.2);
      p.castShadow = Quality.shadows;
      const cap = new THREE.Mesh(capGeo, goldMat);
      cap.position.set(sx * 2.8, 4.55, 16.2);
      root.add(p, cap);
    }
    const kotaBanner = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(5.0, 1.55, 0.24)),
      this.track(new THREE.MeshBasicMaterial({ map: kotaTex })),
    );
    kotaBanner.position.set(0, 3.95, 16.2);
    kotaBanner.rotation.y = Math.PI;
    root.add(kotaBanner);

    ctx.interactions.add({
      position: new THREE.Vector3(0, 0.6, 15.2),
      radius: 2.8,
      icon: 'hand',
      promptHeight: 1.9,
      enabled: () => this.phase === 'explore' && !this.dialogBusy && !this.leaving,
      onInteract: () => this.exitOrchard(),
    });
  }

  private applyFruitVisual(f: FruitNode): void {
    f.appleMesh.visible = f.kind === 'apple';
    f.mangoMesh.visible = f.kind === 'mango';
    f.starMesh.visible = f.kind === 'star';
    f.haloMesh.scale.setScalar(f.kind === 'star' ? 1.45 : 0.9);
    f.group.visible = f.active;
  }

  private buildHud(ui: HTMLElement): void {
    const root = document.createElement('div');
    root.className = 'sg-harv';
    root.innerHTML = `
      <div class="sg-harv-top">
        <span class="sg-harv-pill glen">⭐ Superglen: <span class="sg-h-pscore">0</span></span>
        <span class="sg-harv-pill giraffe">🦒 Jerapah: <span class="sg-h-gscore">0</span></span>
        <span class="sg-harv-pill time">⏱️ <span class="sg-h-time">75 dtk</span></span>
        <span class="sg-harv-pill best">🏆 <span class="sg-h-best">--</span></span>
        <button type="button" class="sg-harv-exit">Keluar</button>
      </div>
      <div class="sg-harv-order"></div>
      <div class="sg-harv-toast"></div>
      <div class="sg-harv-count">3</div>
      <div class="sg-harv-hint">Lompat di drum atau terbang ke puncak pohon untuk memetik buah!</div>
      <div class="sg-harv-finish">
        <div class="sg-harv-card">
          <h2 class="sg-h-ftitle"></h2>
          <p class="sg-harv-sub sg-h-fsub"></p>
          <div class="sg-harv-record-badge sg-h-fbadge" style="display:none">🔥 REKOR BARU!</div>
          <div class="sg-harv-stats">
            <div class="sg-harv-stat"><b class="sg-h-fp">0</b><span>Superglen</span></div>
            <div class="sg-harv-stat"><b class="sg-h-fg">0</b><span>Jerapah</span></div>
            <div class="sg-harv-stat"><b class="sg-h-fcoins">+0</b><span>Koin</span></div>
          </div>
          <div class="sg-harv-actions">
            <button type="button" class="sg-harv-cta again">Main Lagi</button>
            <button type="button" class="sg-harv-cta back">Kembali</button>
          </div>
        </div>
      </div>
    `;
    ui.appendChild(root);
    this.hudRoot = root;

    this.glenScoreEl = root.querySelector('.sg-h-pscore')!;
    this.giraffeScoreEl = root.querySelector('.sg-h-gscore')!;
    this.timerPillEl = root.querySelector('.sg-harv-pill.time')!;
    this.timerEl = root.querySelector('.sg-h-time')!;
    this.bestEl = root.querySelector('.sg-h-best')!;
    this.orderEl = root.querySelector('.sg-harv-order')!;
    this.toastEl = root.querySelector('.sg-harv-toast')!;
    this.countEl = root.querySelector('.sg-harv-count')!;
    this.hintEl = root.querySelector('.sg-harv-hint')!;
    this.finishEl = root.querySelector('.sg-harv-finish')!;
    this.finishTitleEl = root.querySelector('.sg-h-ftitle')!;
    this.finishSubEl = root.querySelector('.sg-h-fsub')!;
    this.finishBadgeEl = root.querySelector('.sg-h-fbadge')!;
    this.statPlayerEl = root.querySelector('.sg-h-fp')!;
    this.statGiraffeEl = root.querySelector('.sg-h-fg')!;
    this.statCoinsEl = root.querySelector('.sg-h-fcoins')!;
    this.backBtnEl = root.querySelector('.sg-harv-cta.back')!;
    this.againBtnEl = root.querySelector('.sg-harv-cta.again')!;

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
    bindAction(root.querySelector('.sg-harv-exit')!, () => this.exitOrchard());
    bindAction(this.againBtnEl, () => this.startHarvestCountdown(false));
    bindAction(this.backBtnEl, () => this.exitOrchard());

    this.refreshBestLabel();
  }

  private refreshBestLabel(): void {
    const best = this.ctx.save.data.records.giraffeBest;
    this.bestEl.textContent = best > 0 ? String(best) : '--';
  }

  private showToast(msg: string, isStar = false): void {
    this.toastEl.textContent = msg;
    this.toastEl.className = `sg-harv-toast show${isStar ? ' star' : ''}`;
    this.toastTimer = 1.25;
  }

  private enterExploreMode(): void {
    this.phase = 'explore';
    this.hudRoot.style.visibility = 'hidden';
    this.finishEl.classList.remove('show');
    this.talkRing.visible = true;
    this.aara.group.visible = true;
    this.gX = 2.0;
    this.gZ = -2.0;
    this.gYaw = -0.35;
    this.gSpeed = 0;
    this.giraffe.root.position.set(this.gX, 0, this.gZ);
    this.giraffe.root.rotation.y = this.gYaw;
    this.ctx.game.setControlsEnabled(true);
    this.ctx.audio.music.setScene('jelajah');
    if (!this.ctx.save.isChapterDone('bab10')) {
      this.ctx.objectives.set(new THREE.Vector3(0, 0.8, -0.8));
    }
  }

  private onTalkGiraffe(): void {
    if (this.dialogBusy || this.phase !== 'explore') return;
    this.dialogBusy = true;
    const ctx = this.ctx;
    const isStory = !ctx.save.isChapterDone('bab10');
    ctx.objectives.clear();

    ctx.seq.run(async () => {
      if (isStory) {
        this.aara.emote('wave', 2.5);
        await ctx.dialog.say(
          { id: 'bab10_meet_1', speaker: 'aara', text: 'Lihat di pucuk pohon, {nama}! Buah Bintang untuk Pesta Kota Botanica ada di atas sana—dan Jerapah Serakah sedang memanen semuanya!' },
          { lockControls: true },
        );
        await ctx.dialog.say(
          { id: 'bab10_meet_2', speaker: 'aara', text: 'Jerapah bilang: "Hahaha, leherku paling tinggi di bukit ini! Kalau Superglen bisa memetik buah lebih banyak dariku, semua buah ini kita bagikan ke Kota Botanica!"' },
          { lockControls: true },
        );
        await ctx.dialog.say(
          { id: 'bab10_meet_3', speaker: 'nino', text: 'Pakai drum Lompat Irama dan kekuatan Terbang Superglen, {nama}! Incar Pesanan Buah dan Buah Bintang Emas (+3)!' },
          { lockControls: true },
        );
        await ctx.game.playCinematic('giraffe-before');
      } else {
        ctx.sfx.coin();
        ctx.fx.sparkles.burst(0, 1.0, -0.8, 22, 2.4, 0x80ed99, { life: 0.7, up: 2.5, gravity: 2 });
      }
      this.dialogBusy = false;
      this.startHarvestCountdown(false);
    });
  }

  private startHarvestCountdown(waitForGate: boolean): void {
    this.phase = waitForGate && !startGate.started ? 'waiting' : 'countdown';
    this.hudRoot.style.visibility = this.phase === 'waiting' ? 'hidden' : 'visible';
    this.talkRing.visible = false;
    this.aara.group.visible = false;
    this.countdownT = 3.1;
    this.lastCountLabel = '';
    this.timeLeft = MATCH_SECONDS;
    this.playerScore = 0;
    this.giraffeScore = 0;
    this.starPicked = 0;
    this.finishing = false;
    this.orderKind = null;
    this.orderTimer = 7.0;
    this.starSpawnTimer = 8.0;

    this.gX = 0;
    this.gZ = -4.2;
    this.gYaw = 0;
    this.gTarget = null;
    this.regrowTimers.length = 0;
    this.gState = 'walk';
    this.gReachT = 0;
    this.gSpeed = 0;
    this.giraffe.root.position.set(this.gX, 0, this.gZ);
    this.giraffe.root.rotation.y = this.gYaw;

    for (let i = 0; i < this.fruits.length; i++) {
      const f = this.fruits[i];
      f.active = true;
      f.respawnT = 0;
      f.kind = i % 2 === 0 ? 'apple' : 'mango';
      this.applyFruitVisual(f);
    }

    this.ctx.player.placeAt(0, 0, 5.5, Math.PI);
    this.ctx.cameraRig.snapBehind(Math.PI);
    this.ctx.game.setControlsEnabled(false);
    this.ctx.audio.music.setScene('latihan');

    this.glenScoreEl.textContent = '0';
    this.giraffeScoreEl.textContent = '0';
    this.timerEl.textContent = `${MATCH_SECONDS} dtk`;
    this.timerPillEl.classList.remove('urgent');
    this.orderEl.className = 'sg-harv-order';
    this.toastEl.classList.remove('show');
    this.finishEl.classList.remove('show');
    this.hintEl.classList.remove('hide');
  }

  private exitOrchard(): void {
    if (this.leaving) return;
    this.leaving = true;
    void leaveOrchardHarvest(this.ctx.game);
  }

  private spawnStarFruit(): void {
    const highNodes = this.fruits.filter((f, idx) => idx % 3 !== 0 && f.kind !== 'star' && f.active);
    if (highNodes.length === 0) return;
    const pick = highNodes[Math.floor(Math.random() * highNodes.length)];
    pick.kind = 'star';
    this.applyFruitVisual(pick);
    this.ctx.sfx.bling();
    this.ctx.fx.sparkles.burst(pick.x, pick.y, pick.z, 22, 2.5, 0xffe066, { life: 0.85, up: 2.5, gravity: 2 });
    this.showToast('⭐ Buah Bintang Emas muncul di atas pohon! (+3)', true);
  }

  private updateOrder(dt: number): void {
    this.orderTimer -= dt;
    if (this.orderTimer <= 0) {
      if (this.orderKind === null) {
        this.orderKind = Math.random() < 0.5 ? 'apple' : 'mango';
        this.orderTimer = 10.5;
        this.orderEl.textContent =
          this.orderKind === 'apple' ? '🍎 Pesanan Buah: Apel Merah! (+2 Bonus)' : '🥭 Pesanan Buah: Mangga Kuning! (+2 Bonus)';
        this.orderEl.className = `sg-harv-order show ${this.orderKind}`;
        this.ctx.sfx.blip();
      } else {
        this.orderKind = null;
        this.orderTimer = 6.0;
        this.orderEl.className = 'sg-harv-order';
      }
    }
  }

  /** The one place a fruit leaves the pool (player and giraffe). Returns false when somebody already took it. */
  private takeFruit(f: FruitNode): boolean {
    if (!f.active) return false;
    f.active = false;
    f.group.visible = false;
    f.respawnT = SLOT_COOLDOWN;
    this.regrowTimers.push(REGROW_DELAY);
    return true;
  }

  /** A fresh fruit grows on a slot that is not resting and not next to the player. */
  private regrowOne(): boolean {
    const px = this.pPos.x;
    const pz = this.pPos.z;
    let count = 0;
    for (let i = 0; i < this.fruits.length; i++) {
      const f = this.fruits[i];
      if (f.active || f.respawnT > 0) continue;
      const dx = px - f.x;
      const dz = pz - f.z;
      if (dx * dx + dz * dz < REGROW_MIN_PLAYER_DIST * REGROW_MIN_PLAYER_DIST) continue;
      count++;
    }
    if (count === 0) return false;
    let k = Math.floor(Math.random() * count);
    for (let i = 0; i < this.fruits.length; i++) {
      const f = this.fruits[i];
      if (f.active || f.respawnT > 0) continue;
      const dx = px - f.x;
      const dz = pz - f.z;
      if (dx * dx + dz * dz < REGROW_MIN_PLAYER_DIST * REGROW_MIN_PLAYER_DIST) continue;
      if (k-- === 0) {
        f.active = true;
        f.kind = Math.random() < 0.5 ? 'apple' : 'mango';
        this.applyFruitVisual(f);
        this.ctx.fx.sparkles.burst(f.x, f.y, f.z, 6, 1.2, 0xfff3b0, { life: 0.45, up: 1.2, gravity: 2 });
        return true;
      }
    }
    return false;
  }

  /** Giraffe picks the nearest real fruit; fruit the child is closing in on counts as nearer (so it really competes). */
  private chooseGiraffeTarget(): void {
    let best: FruitNode | null = null;
    let bestCost = Infinity;
    for (let i = 0; i < this.fruits.length; i++) {
      const f = this.fruits[i];
      if (!f.active) continue;
      const gx = f.x - this.gX;
      const gz = f.z - this.gZ;
      let cost = Math.sqrt(gx * gx + gz * gz);
      const px = f.x - this.pPos.x;
      const pz = f.z - this.pPos.z;
      if (px * px + pz * pz < GiraffeRival.contestRadius * GiraffeRival.contestRadius) cost -= GiraffeRival.contestBonus;
      if (f.kind === 'star') cost -= GiraffeRival.starBonus;
      if (cost < bestCost) {
        bestCost = cost;
        best = f;
      }
    }
    this.gTarget = best;
    if (best) {
      // Stand on the inner side of the fruit (towards the plaza) so the giraffe is not inside the tree.
      const len = Math.hypot(best.x, best.z) || 1;
      this.gStandX = best.x - (best.x / len) * 1.5;
      this.gStandZ = best.z - (best.z / len) * 1.5;
    }
  }

  private stepGiraffe(dt: number): void {
    if (this.frozenGiraffe) {
      this.gSpeed = 0;
      return;
    }
    const lead = this.giraffeScore - this.playerScore;
    if (this.gState === 'walk') {
      if (!this.gTarget || !this.gTarget.active) this.chooseGiraffeTarget();
      const tgt = this.gTarget;
      if (!tgt) {
        this.gSpeed = 0;
      } else {
        const dx = this.gStandX - this.gX;
        const dz = this.gStandZ - this.gZ;
        const dist = Math.hypot(dx, dz);
        const mood = giraffeMood(lead);
        const speed = GiraffeRival.speed * mood;
        if (dist < 0.5) {
          this.gState = 'reach';
          this.gReachT = 0;
          this.gReachDur = GiraffeRival.reach / mood;
          this.gSpeed = 0;
          this.gYaw = Math.atan2(tgt.x - this.gX, tgt.z - this.gZ);
        } else {
          this.gSpeed = speed;
          const step = Math.min(dist, speed * dt);
          this.gX += (dx / dist) * step;
          this.gZ += (dz / dist) * step;
          const wantYaw = Math.atan2(dx, dz);
          let diff = wantYaw - this.gYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.gYaw += diff * Math.min(1, dt * 6);
        }
      }
    } else {
      this.gSpeed = 0;
      this.gReachT += dt;
      const tgt = this.gTarget;
      if (!tgt || !tgt.active) {
        // The child was faster: the fruit is gone, the giraffe looks for another one.
        this.gState = 'walk';
        this.gTarget = null;
      } else if (this.gReachT >= this.gReachDur) {
        if (this.takeFruit(tgt)) {
          const pts = tgt.kind === 'star' ? 3 : 1;
          this.giraffeScore += pts;
          this.giraffeScoreEl.textContent = String(this.giraffeScore);
          this.ctx.fx.sparkles.burst(tgt.x, tgt.y, tgt.z, 10, 1.5, 0x80ed99, { life: 0.5, up: 1.5, gravity: 3 });
        }
        this.gTarget = null;
        this.gState = 'walk';
      }
    }

    this.giraffe.root.position.set(this.gX, 0, this.gZ);
    this.giraffe.root.rotation.y = this.gYaw;
  }

  private finishMatch(): void {
    this.finishing = true;
    this.phase = 'finished';
    this.ctx.game.setControlsEnabled(false);
    this.orderEl.className = 'sg-harv-order';
    this.toastEl.classList.remove('show');
    this.countEl.classList.remove('show');
    this.hintEl.classList.add('hide');

    const won = this.playerScore >= this.giraffeScore;
    const firstStoryClear = !this.ctx.save.isChapterDone('bab10');
    if (firstStoryClear) {
      this.ctx.save.markChapterDone('bab10');
      this.ctx.save.setBab10('', 3);
    }
    const harvestBonus = Math.min(15, Math.floor(this.playerScore / 2));
    const coins = (firstStoryClear ? 25 : won ? WIN_BONUS : FINISH_BONUS) + harvestBonus;
    this.ctx.save.addCoins(coins);
    const isNewRecord = this.ctx.save.recordBestScore('giraffeBest', this.playerScore);
    this.refreshBestLabel();

    this.ctx.sfx.fanfare();
    const p = this.ctx.player.visualPosition;
    this.ctx.fx.sparkles.burst(p.x, p.y + 1.2, p.z, 42, 4.2, 0xffd166, { life: 1.4, up: 4.5, gravity: 3 });

    this.finishTitleEl.textContent = won ? '🏆 MENANG! Panen Terbanyak!' : '🌟 HEBAT! Keranjang Penuh Buah!';
    this.finishSubEl.textContent = firstStoryClear
      ? 'Jerapah Serakah sekarang jadi sahabat kita! Semua buah dibagikan ke Kota Botanica, dan Ruang Latihan terbuka!'
      : won
        ? 'Jerapah Serakah kagum melihat Superglen memetik buah secepat kilat!'
        : 'Seru sekali! Ayo lompat & terbang lagi untuk mengalahkan Jerapah Serakah!';
    this.finishBadgeEl.style.display = isNewRecord ? 'inline-block' : 'none';
    this.statPlayerEl.textContent = String(this.playerScore);
    this.statGiraffeEl.textContent = String(this.giraffeScore);
    this.statCoinsEl.textContent = `+${coins}`;
    this.backBtnEl.textContent = firstStoryClear ? 'Kembali ke Kota' : 'Kembali';
    // First story clear: only one big button, so a 5-year-old continues the story instead of replaying by accident.
    this.againBtnEl.style.display = firstStoryClear ? 'none' : '';
    // First story win: the owner's victory film first, then the result card (re-lock controls since CinematicPlayer unlocks on end).
    if (firstStoryClear) {
      void this.ctx.game.playCinematic('giraffe-after').then(() => {
        this.ctx.game.setControlsEnabled(false);
        this.finishEl.classList.add('show');
      });
    } else {
      this.finishEl.classList.add('show');
    }
  }

  fixedUpdate(dt: number): void {
    if (this.phase === 'explore' || this.phase === 'finished') return;

    if (this.phase === 'waiting') {
      if (startGate.started) {
        this.phase = 'countdown';
        this.hudRoot.style.visibility = 'visible';
      }
      return;
    }

    if (this.phase === 'countdown') {
      this.countdownT -= dt;
      const label = this.countdownT > 2 ? '3' : this.countdownT > 1 ? '2' : this.countdownT > 0 ? '1' : 'PETIK!';
      if (label !== this.lastCountLabel) {
        this.lastCountLabel = label;
        this.countEl.textContent = label;
        this.countEl.classList.add('show');
        if (label === 'PETIK!') {
          this.ctx.sfx.battleStart();
          this.phase = 'playing';
          this.ctx.game.setControlsEnabled(true);
        } else {
          this.ctx.sfx.blip();
        }
      }
      return;
    }

    // ---- Playing phase ----
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft < MATCH_SECONDS - 0.7 && this.countEl.classList.contains('show')) {
      this.countEl.classList.remove('show');
    }
    if (this.timeLeft < MATCH_SECONDS - 5 && !this.hintEl.classList.contains('hide')) {
      this.hintEl.classList.add('hide');
    }

    const sec = Math.ceil(this.timeLeft);
    this.timerEl.textContent = `${sec} dtk`;
    this.timerPillEl.classList.toggle('urgent', sec <= 10);

    this.starSpawnTimer -= dt;
    if (this.starSpawnTimer <= 0) {
      this.starSpawnTimer = 11.5;
      this.spawnStarFruit();
    }

    this.updateOrder(dt);

    this.pPos.copy(this.botPos ?? this.ctx.player.position);
    for (let i = 0; i < this.fruits.length; i++) {
      const f = this.fruits[i];
      if (!f.active) {
        if (f.respawnT > 0) f.respawnT -= dt;
        continue;
      }
      const dx = this.pPos.x - f.x;
      const dy = this.pPos.y - f.y;
      const dz = this.pPos.z - f.z;
      if (dx * dx + dy * dy + dz * dz <= PICK_RADIUS * PICK_RADIUS) {
        if (!this.takeFruit(f)) continue;

        let pts = f.kind === 'star' ? 3 : 1;
        let bonus = false;
        if (f.kind === 'star') {
          this.starPicked++;
          this.ctx.sfx.bling();
          this.ctx.sfx.quizRight();
          this.showToast('⭐ BUAH BINTANG EMAS! +3', true);
        } else if (this.orderKind && f.kind === this.orderKind) {
          pts += 2;
          bonus = true;
          this.ctx.sfx.bling();
          this.showToast(f.kind === 'apple' ? '🍎 Apel Pesanan! +3 Bonus!' : '🥭 Mangga Pesanan! +3 Bonus!');
        } else {
          this.ctx.sfx.coin();
        }
        this.playerScore += pts;
        this.glenScoreEl.textContent = String(this.playerScore);
        const col = f.kind === 'star' ? 0xffe066 : f.kind === 'apple' ? 0xff595e : 0xffbe0b;
        this.ctx.fx.sparkles.burst(f.x, f.y, f.z, bonus || f.kind === 'star' ? 24 : 12, 2.2, col, { life: 0.65, up: 2.2, gravity: 3 });
      }
    }

    for (let i = this.regrowTimers.length - 1; i >= 0; i--) {
      this.regrowTimers[i] -= dt;
      if (this.regrowTimers[i] <= 0 && this.regrowOne()) {
        this.regrowTimers[i] = this.regrowTimers[this.regrowTimers.length - 1];
        this.regrowTimers.pop();
      }
    }

    this.stepGiraffe(dt);

    if (this.timeLeft <= 0 && !this.finishing) {
      this.finishMatch();
    }
  }

  update(dt: number): void {
    this.totalTime += dt;

    const p = this.ctx.player.visualPosition;
    if (this.follower) this.follower.follow(p);
    else {
      this.sun.position.copy(p).add(this.sunOffset);
      this.sun.target.position.copy(p);
    }
    this.polish?.update(dt);

    for (let i = 0; i < this.fruits.length; i++) {
      const f = this.fruits[i];
      if (!f.active) continue;
      f.group.position.y = f.y + Math.sin(this.totalTime * 2.8 + i * 0.9) * 0.14;
      f.group.rotation.y = this.totalTime * (f.kind === 'star' ? 2.8 : 1.4) + i * 0.5;
    }

    const reach01 = this.gState === 'reach' ? Math.sin(Math.min(1, this.gReachT / this.gReachDur) * Math.PI) : 0;
    if (this.phase === 'playing') this.giraffe.update(dt, this.gSpeed, reach01);
    else this.giraffe.updateIdle(dt);

    this.aara.update(dt);
    this.atmo.update(dt, p.x, p.y, p.z);
    if (this.talkRing.visible) {
      const pulse = 1 + 0.06 * Math.sin(this.totalTime * 3.2);
      this.talkRing.scale.set(pulse, 1, pulse);
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.remove('show');
    }

    const info = this.ctx.game.debugInfo;
    info.orchardState = this.phase;
    info.playerScore = this.playerScore;
    info.giraffeScore = this.giraffeScore;
    info.timeLeft = Math.round(this.timeLeft * 10) / 10;
  }

  dispose(): void {}
}
