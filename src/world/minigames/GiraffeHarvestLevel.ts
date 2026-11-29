import * as THREE from 'three';
import { startGate } from '../../core/StartGate';
import type { Level, LevelContext } from '../Level';
import { leaveGiraffeHarvest } from '../progress';
import { GiraffeModel } from './GiraffeModel';
import './giraffe.css';

const ARENA_HALF = 15.2;
const TREE_RING_R = 9.2;
const TREE_COUNT = 6;
const MATCH_SECONDS = 60;
const PICK_RADIUS = 1.85;
const WIN_BONUS = 15;
const FINISH_BONUS = 10;

type HarvestPhase = 'waiting' | 'countdown' | 'playing' | 'finished';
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

/**
 * Mini-game 2 (Babak 2): Lomba Petik Buah vs Jerapah Jangkung.
 * Sunny tropical orchard where Superglen uses Lompat Irama + Terbang to harvest
 * apples, mangoes, bonus order fruits, and golden star-fruits faster than Jerapah Jangkung!
 */
export class GiraffeHarvestLevel implements Level {
  readonly id = 'giraffe-harvest';
  readonly spawn = { x: 0, y: 0, z: 5.5, yaw: Math.PI };

  private ctx!: LevelContext;
  private giraffe!: GiraffeModel;
  private readonly trees: TreeSpot[] = [];
  private readonly fruits: FruitNode[] = [];
  private readonly disposables: { dispose(): void }[] = [];

  private phase: HarvestPhase = 'waiting';
  private countdownT = 3.1;
  private lastCountLabel = '';
  private timeLeft = MATCH_SECONDS;
  private totalTime = 0;
  private playerScore = 0;
  private giraffeScore = 0;
  private starPicked = 0;
  private finishing = false;
  private leaving = false;

  // Fruit order bonus + golden star fruit timers
  private orderKind: 'apple' | 'mango' | null = null;
  private orderTimer = 8;
  private starSpawnTimer = 7.5;

  // Giraffe AI state (zero per-frame allocations)
  private gX = 0;
  private gZ = -4.5;
  private gYaw = 0;
  private gTargetTree = 0;
  private gState: 'walk' | 'reach' = 'walk';
  private gReachT = 0;
  private gReachDur = 1.4;
  private gSpeed = 0;

  // Pre-allocated temp vector for player feet check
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

  build(ctx: LevelContext): void {
    this.ctx = ctx;
    this.trees.length = 0;
    this.fruits.length = 0;
    this.disposables.length = 0;

    // Bright sunny tropical orchard morning sky.
    ctx.scene.background = new THREE.Color(0x8ed8ff);
    ctx.scene.fog = new THREE.Fog(0xcff0ff, 34, 95);

    const hemi = new THREE.HemisphereLight(0xe4f7ff, 0x99d164, 1.35);
    const sun = new THREE.DirectionalLight(0xfff2cf, 2.2);
    sun.position.set(16, 28, 18);
    ctx.root.add(hemi, sun);

    ctx.audio.music.setScene('latihan');

    // Full Superglen Lompat Irama + Terbang (no combat laser/shield needed here).
    ctx.game.setPlayerMode('superglen', false);
    ctx.game.setTransformAllowed(false);
    ctx.game.setSkills({ laser: false, shield: false, fly: true });
    ctx.player.flight.maxFlyHeight = 11.5;
    const bounds = { minX: -ARENA_HALF + 0.8, maxX: ARENA_HALF - 0.8, minZ: -ARENA_HALF + 0.8, maxZ: ARENA_HALF - 0.8 };
    ctx.player.flight.bounds = bounds;
    ctx.player.flight.groundBounds = bounds;

    // Ground collider + invisible outer fence colliders.
    ctx.physics.addFixedCuboid({ x: ARENA_HALF + 4, y: 0.5, z: ARENA_HALF + 4 }, { x: 0, y: -0.5, z: 0 });
    const wallH = 6;
    ctx.physics.addFixedCuboid({ x: ARENA_HALF + 1, y: wallH, z: 0.4 }, { x: 0, y: wallH, z: -ARENA_HALF - 0.4 });
    ctx.physics.addFixedCuboid({ x: ARENA_HALF + 1, y: wallH, z: 0.4 }, { x: 0, y: wallH, z: ARENA_HALF + 0.4 });
    ctx.physics.addFixedCuboid({ x: 0.4, y: wallH, z: ARENA_HALF + 1 }, { x: -ARENA_HALF - 0.4, y: wallH, z: 0 });
    ctx.physics.addFixedCuboid({ x: 0.4, y: wallH, z: ARENA_HALF + 1 }, { x: ARENA_HALF + 0.4, y: wallH, z: 0 });

    this.buildOrchard(ctx);
    this.buildFruits(ctx.root);

    this.giraffe = new GiraffeModel(0.95);
    ctx.root.add(this.giraffe.root);

    this.buildHud(ctx.ui);
    this.resetMatch(true);

    if ((window as unknown as { __SG_TEST?: boolean }).__SG_TEST === true) {
      (window as unknown as { __giraffeHarvest?: unknown }).__giraffeHarvest = {
        getState: () => ({
          phase: this.phase,
          timeLeft: Math.round(this.timeLeft * 10) / 10,
          playerScore: this.playerScore,
          giraffeScore: this.giraffeScore,
          starPicked: this.starPicked,
          activeFruits: this.fruits.filter((f) => f.active).length,
          orderKind: this.orderKind,
        }),
        skipCountdown: () => {
          if (this.phase === 'waiting' || this.phase === 'countdown') {
            this.phase = 'playing';
            this.hudRoot.style.visibility = 'visible';
            this.countEl.classList.remove('show');
            this.ctx.game.setControlsEnabled(true);
          }
        },
        pickNextFruit: () => {
          const f = this.fruits.find((x) => x.active);
          if (!f) return null;
          this.ctx.player.teleport(f.x, f.y, f.z);
          this.ctx.player.updateVisual(1, 0);
          return { x: f.x, y: f.y, z: f.z, kind: f.kind };
        },
        spawnStarNow: () => this.spawnStarFruit(),
        setTimeLeft: (s: number) => {
          this.timeLeft = s;
        },
      };
    }

    ctx.onDispose(() => {
      this.giraffe.dispose();
      for (const d of this.disposables) d.dispose();
      this.disposables.length = 0;
      this.hudRoot.remove();
      delete (window as unknown as { __giraffeHarvest?: unknown }).__giraffeHarvest;
    });
  }

  private track<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    return x;
  }

  private buildOrchard(ctx: LevelContext): void {
    const root = ctx.root;

    // Lush emerald orchard meadow + outer sunlit grass hills.
    const lawnGeo = this.track(new THREE.CircleGeometry(65, 36));
    lawnGeo.rotateX(-Math.PI / 2);
    const lawnMat = this.track(new THREE.MeshStandardMaterial({ color: 0x7bc950, roughness: 0.92 }));
    const lawn = new THREE.Mesh(lawnGeo, lawnMat);
    lawn.position.y = -0.02;
    root.add(lawn);

    // Warm sandy ring path connecting the 6 giant fruit trees.
    const pathGeo = this.track(new THREE.RingGeometry(TREE_RING_R - 2.3, TREE_RING_R + 1.6, 48));
    pathGeo.rotateX(-Math.PI / 2);
    const pathMat = this.track(new THREE.MeshStandardMaterial({ color: 0xe2c07d, roughness: 0.9 }));
    const path = new THREE.Mesh(pathGeo, pathMat);
    path.position.y = 0.01;
    root.add(path);

    // Center sunny meadow carpet with woven fruit emblem.
    const centerGeo = this.track(new THREE.CircleGeometry(3.4, 28));
    centerGeo.rotateX(-Math.PI / 2);
    const centerMat = this.track(new THREE.MeshStandardMaterial({ color: 0xf4d35e, roughness: 0.85 }));
    const center = new THREE.Mesh(centerGeo, centerMat);
    center.position.y = 0.015;
    root.add(center);

    // White wooden orchard perimeter fence (instanced posts + rails).
    const fenceMat = this.track(new THREE.MeshStandardMaterial({ color: 0xfef9ef, roughness: 0.72 }));
    const postGeo = this.track(new THREE.BoxGeometry(0.24, 1.35, 0.24));
    const railGeo = this.track(new THREE.BoxGeometry(ARENA_HALF * 2, 0.16, 0.12));
    const perSide = 12;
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

    // Distant cheerful rolling hills outside the orchard.
    const hillGeo = this.track(new THREE.SphereGeometry(14, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2));
    const hillMat = this.track(new THREE.MeshStandardMaterial({ color: 0x62b043, roughness: 0.94 }));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.3;
      const h = new THREE.Mesh(hillGeo, hillMat);
      h.position.set(Math.cos(a) * 34, -0.5, Math.sin(a) * 34);
      h.scale.set(1.5, 0.65 + (i % 3) * 0.2, 1.3);
      root.add(h);
    }

    // 6 Giant Tropical Fruit Trees with bounce drums for Lompat Irama + lush treetops for Terbang!
    const trunkGeo = this.track(new THREE.CylinderGeometry(0.58, 0.85, 4.7, 12));
    const trunkMat = this.track(new THREE.MeshStandardMaterial({ color: 0x7c4a24, roughness: 0.88 }));
    const foliageGeo = this.track(new THREE.DodecahedronGeometry(2.35, 1));
    const foliageMats = [
      this.track(new THREE.MeshStandardMaterial({ color: 0x3da34d, roughness: 0.78 })),
      this.track(new THREE.MeshStandardMaterial({ color: 0x52b755, roughness: 0.78 })),
    ];
    const drumGeo = this.track(new THREE.CylinderGeometry(1.1, 1.0, 0.36, 18));
    const drumMat = this.track(new THREE.MeshStandardMaterial({ color: 0xff9f1c, emissive: 0x6b3200, emissiveIntensity: 0.2, roughness: 0.45 }));
    const drumTopGeo = this.track(new THREE.CylinderGeometry(0.95, 0.95, 0.06, 18));
    const drumTopMat = this.track(new THREE.MeshStandardMaterial({ color: 0xfff3d1, roughness: 0.5 }));

    for (let i = 0; i < TREE_COUNT; i++) {
      const angle = (i / TREE_COUNT) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(angle) * TREE_RING_R;
      const z = Math.sin(angle) * TREE_RING_R;
      this.trees.push({ x, z, angle });

      // Trunk mesh + solid trunk collider.
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.set(x, 2.35, z);
      root.add(trunk);
      ctx.physics.addFixedCylinder(2.35, 0.78, { x, y: 2.35, z });

      // Layered fluffy treetop canopy (3 overlapping domes).
      const fm = foliageMats[i % foliageMats.length];
      const cMain = new THREE.Mesh(foliageGeo, fm);
      cMain.position.set(x, 5.4, z);
      cMain.scale.set(1.25, 0.92, 1.25);
      const cA = new THREE.Mesh(foliageGeo, foliageMats[(i + 1) % 2]);
      cA.position.set(x + Math.cos(angle + 1.1) * 1.35, 4.9, z + Math.sin(angle + 1.1) * 1.35);
      cA.scale.set(0.82, 0.7, 0.82);
      const cB = new THREE.Mesh(foliageGeo, fm);
      cB.position.set(x + Math.cos(angle - 1.1) * 1.35, 5.1, z + Math.sin(angle - 1.1) * 1.35);
      cB.scale.set(0.78, 0.68, 0.78);
      root.add(cMain, cA, cB);

      // Bouncy harvest drum pad right beside each tree (inward toward orchard center) so Glen can Lompat Irama straight to the treetops!
      const dx = x - Math.cos(angle) * 2.15;
      const dz = z - Math.sin(angle) * 2.15;
      const drum = new THREE.Mesh(drumGeo, drumMat);
      drum.position.set(dx, 0.18, dz);
      const top = new THREE.Mesh(drumTopGeo, drumTopMat);
      top.position.set(dx, 0.37, dz);
      root.add(drum, top);
      const col = ctx.physics.addFixedCylinder(0.2, 1.1, { x: dx, y: 0.2, z: dz });
      ctx.player.rhythm.registerBounce(col.collider);
    }
  }

  private buildFruits(root: THREE.Group): void {
    const appleGeo = this.track(new THREE.SphereGeometry(0.42, 12, 10));
    const appleMat = this.track(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x6b0d0d, emissiveIntensity: 0.28, roughness: 0.28 }));
    const mangoGeo = this.track(new THREE.SphereGeometry(0.42, 12, 10));
    mangoGeo.scale(0.86, 1.18, 0.86);
    const mangoMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffb703, emissive: 0x7c4800, emissiveIntensity: 0.28, roughness: 0.28 }));
    const starGeo = this.track(new THREE.OctahedronGeometry(0.56, 0));
    const starMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffae00, emissiveIntensity: 0.65, roughness: 0.18, metalness: 0.45 }));
    const leafGeo = this.track(new THREE.ConeGeometry(0.14, 0.28, 6));
    const leafMat = this.track(new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.5 }));
    const haloGeo = this.track(new THREE.RingGeometry(0.56, 0.72, 20));
    const haloMat = this.track(new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false }));

    // 3 fruit spots per tree (18 total): 1 low-mid reachable with 1 jump, 2 high treetop reachable with bounce/fly.
    const offsets: readonly [number, number, number][] = [
      [-1.7, 2.5, 0], // inward low-mid
      [0.6, 5.4, 2.35], // high side A
      [0.6, 6.2, -2.35], // high side B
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
        leaf.position.set(0.08, 0.46, 0);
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
        <span class="sg-harv-pill time">⏱️ <span class="sg-h-time">60 dtk</span></span>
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

    root.querySelector('.sg-harv-exit')!.addEventListener('click', () => this.exitHarvest());
    root.querySelector('.sg-harv-cta.again')!.addEventListener('click', () => this.resetMatch(false));
    root.querySelector('.sg-harv-cta.back')!.addEventListener('click', () => this.exitHarvest());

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

  private resetMatch(waitForGate: boolean): void {
    this.phase = waitForGate && !startGate.started ? 'waiting' : 'countdown';
    this.hudRoot.style.visibility = this.phase === 'waiting' ? 'hidden' : 'visible';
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
    this.gTargetTree = Math.floor(Math.random() * TREE_COUNT);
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

    this.ctx.player.placeAt(this.spawn.x, this.spawn.y, this.spawn.z, this.spawn.yaw);
    this.ctx.cameraRig.snapBehind(this.spawn.yaw);
    this.ctx.game.setControlsEnabled(false);

    this.glenScoreEl.textContent = '0';
    this.giraffeScoreEl.textContent = '0';
    this.timerEl.textContent = `${MATCH_SECONDS} dtk`;
    this.timerPillEl.classList.remove('urgent');
    this.orderEl.className = 'sg-harv-order';
    this.toastEl.classList.remove('show');
    this.finishEl.classList.remove('show');
    this.hintEl.classList.remove('hide');
  }

  private exitHarvest(): void {
    if (this.leaving) return;
    this.leaving = true;
    void leaveGiraffeHarvest(this.ctx.game);
  }

  private spawnStarFruit(): void {
    // Pick a high treetop node (index % 3 !== 0) to turn into a glowing Golden Star Fruit!
    const highNodes = this.fruits.filter((f, idx) => idx % 3 !== 0 && f.kind !== 'star');
    if (highNodes.length === 0) return;
    const pick = highNodes[Math.floor(Math.random() * highNodes.length)];
    pick.kind = 'star';
    pick.active = true;
    pick.respawnT = 0;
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

  private stepGiraffe(dt: number): void {
    const tr = this.trees[this.gTargetTree];
    // Stand just inside the tree trunk facing the tree canopy.
    const standX = tr.x - Math.cos(tr.angle) * 2.5;
    const standZ = tr.z - Math.sin(tr.angle) * 2.5;

    if (this.gState === 'walk') {
      const dx = standX - this.gX;
      const dz = standZ - this.gZ;
      const dist = Math.hypot(dx, dz);
      // Gentle kid-friendly rubber-banding so the harvest stays fun and winnable.
      const lead = this.giraffeScore - this.playerScore;
      const speed = lead > 3 ? 2.9 : lead < -4 ? 4.9 : 3.9;
      if (dist < 0.45) {
        this.gState = 'reach';
        this.gReachT = 0;
        this.gReachDur = lead > 3 ? 2.2 : 1.45;
        this.gSpeed = 0;
        this.gYaw = Math.atan2(tr.x - this.gX, tr.z - this.gZ);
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
    } else {
      this.gSpeed = 0;
      this.gReachT += dt;
      if (this.gReachT >= this.gReachDur) {
        // Pluck an active fruit from this tree if available.
        const fruit = this.fruits.find((f) => f.treeIdx === this.gTargetTree && f.active && f.kind !== 'star');
        if (fruit) {
          fruit.active = false;
          fruit.respawnT = 3.2;
          fruit.group.visible = false;
          this.giraffeScore += 1;
          this.giraffeScoreEl.textContent = String(this.giraffeScore);
          this.ctx.fx.sparkles.burst(fruit.x, fruit.y, fruit.z, 10, 1.5, 0x80ed99, { life: 0.5, up: 1.5, gravity: 3 });
        }
        // Pick a different tree that currently has active fruit.
        const nextTrees = this.trees
          .map((_, idx) => idx)
          .filter((idx) => idx !== this.gTargetTree && this.fruits.some((f) => f.treeIdx === idx && f.active));
        this.gTargetTree = nextTrees.length > 0
          ? nextTrees[Math.floor(Math.random() * nextTrees.length)]
          : (this.gTargetTree + 1) % TREE_COUNT;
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
    const harvestBonus = Math.min(15, Math.floor(this.playerScore / 2));
    const coins = (won ? WIN_BONUS : FINISH_BONUS) + harvestBonus;
    this.ctx.save.addCoins(coins);
    const isNewRecord = this.ctx.save.recordBestScore('giraffeBest', this.playerScore);
    this.refreshBestLabel();

    this.ctx.sfx.fanfare();
    const p = this.ctx.player.visualPosition;
    this.ctx.fx.sparkles.burst(p.x, p.y + 1.2, p.z, 42, 4.2, 0xffd166, { life: 1.4, up: 4.5, gravity: 3 });

    this.finishTitleEl.textContent = won ? '🏆 MENANG! Panen Terbanyak!' : '🌟 HEBAT! Keranjang Penuh Buah!';
    this.finishSubEl.textContent = won
      ? 'Jerapah Jangkung kagum melihat Superglen memetik buah secepat kilat!'
      : 'Seru sekali! Ayo lompat & terbang lagi untuk mengalahkan Jerapah Jangkung!';
    this.finishBadgeEl.style.display = isNewRecord ? 'inline-block' : 'none';
    this.statPlayerEl.textContent = String(this.playerScore);
    this.statGiraffeEl.textContent = String(this.giraffeScore);
    this.statCoinsEl.textContent = `+${coins}`;
    this.finishEl.classList.add('show');
  }

  fixedUpdate(dt: number): void {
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

    if (this.phase === 'finished') return;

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

    // Respawn picked fruits & periodic golden star fruit.
    this.starSpawnTimer -= dt;
    if (this.starSpawnTimer <= 0) {
      this.starSpawnTimer = 11.5;
      this.spawnStarFruit();
    }

    this.updateOrder(dt);

    // Check Superglen fruit harvest pickups (body center for generous flight/jump grabs).
    this.pPos.copy(this.ctx.player.position);
    for (let i = 0; i < this.fruits.length; i++) {
      const f = this.fruits[i];
      if (!f.active) {
        f.respawnT -= dt;
        if (f.respawnT <= 0) {
          f.active = true;
          f.kind = Math.random() < 0.5 ? 'apple' : 'mango';
          this.applyFruitVisual(f);
        }
        continue;
      }
      const dx = this.pPos.x - f.x;
      const dy = this.pPos.y - f.y;
      const dz = this.pPos.z - f.z;
      if (dx * dx + dy * dy + dz * dz <= PICK_RADIUS * PICK_RADIUS) {
        f.active = false;
        f.respawnT = 2.8;
        f.group.visible = false;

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

    this.stepGiraffe(dt);

    if (this.timeLeft <= 0 && !this.finishing) {
      this.finishMatch();
    }
  }

  update(dt: number): void {
    this.totalTime += dt;

    // Gentle fruit bobbing & spinning.
    for (let i = 0; i < this.fruits.length; i++) {
      const f = this.fruits[i];
      if (!f.active) continue;
      f.group.position.y = f.y + Math.sin(this.totalTime * 2.8 + i * 0.9) * 0.14;
      f.group.rotation.y = this.totalTime * (f.kind === 'star' ? 2.8 : 1.4) + i * 0.5;
    }

    const reach01 = this.gState === 'reach' ? Math.sin(Math.min(1, this.gReachT / this.gReachDur) * Math.PI) : 0;
    if (this.phase === 'playing') this.giraffe.update(dt, this.gSpeed, reach01);
    else this.giraffe.updateIdle(dt);

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.remove('show');
    }

    const info = this.ctx.game.debugInfo;
    info.harvestState = this.phase;
    info.playerScore = this.playerScore;
    info.giraffeScore = this.giraffeScore;
    info.timeLeft = Math.round(this.timeLeft * 10) / 10;
  }

  dispose(): void {}
}
