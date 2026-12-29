import * as THREE from 'three';
import { Quality } from '../../core/Quality';
import { ShadowFollower } from '../../core/ShadowSnap';
import { startGate } from '../../core/StartGate';
import type { Level, LevelContext } from '../Level';
import { applySky } from '../kota/Sky';
import { mountWorldVisualPolish, type WorldPolishHandle } from '../../fx/WorldVisualPolish';
import { WorldAtmosphere } from '../../fx/WorldAtmosphere';
import { AaraActor } from '../kota/Aara';
import { merge } from '../kota/ColorMesh';
import { makeMaterials } from '../bab1/Batch';
import { NinoActor } from '../bab2/NinoActor';
import { startDolphinShow, takeArrival, travel } from '../progress';
import { addOverheadBunting, mountSavanaNature, type SavanaProp } from '../minigames/SavanaAssets';
import { buildBeachUmbrella, makeOceanWaterTextures } from '../minigames/BeachAssets';
import { makeZooBanner } from '../kota/Chapter12';
import type { Category } from '../../quiz/types';
import { FRIENDS, ZooFriend, type FriendDef } from './ZooFriends';
import { makeParkGrassTexture, makeSignAtlas, ZooParts } from './ZooAssets';
import { ZooHearts, ZooUI } from './ZooUI';
import { PondSwim } from './PondSwim';
import { ZooGames } from './ZooGames';
import { Crowd } from '../kota/Crowd';
import { Audience } from './Audience';
import { inShowZone, ShowPool, SHOW } from './ShowPool';

const ARRIVE = { x: 0, y: 0, z: 27.5, yaw: Math.PI } as const;
const GATE = { x: 0, z: 33.5 } as const;
const DOCK_END = { x: 0, z: -23.4 } as const;
const ALL = (1 << FRIENDS.length) - 1;
const bits = (m: number): number => {
  let n = 0;
  for (let i = 0; i < FRIENDS.length; i++) if (m & (1 << i)) n++;
  return n;
};

interface Station {
  category: Category;
  x: number;
  z: number;
  yaw: number;
  slot: number;
  roof: number;
  line: { id: string; text: string };
}

/** Three Tantangan Pintar stations; the plate slot is the atlas cell (8 = hewan, 9 = mandarin, 10 = membaca). */
const STATIONS: readonly Station[] = [
  { category: 'hewan', x: -8, z: 13, yaw: Math.PI / 2, slot: 8, roof: 0xf08c00, line: { id: 'bab12_pos_hewan', text: 'Ini Pos Tantangan Hewan! Ayo coba jawab, {nama}!' } },
  { category: 'mandarin', x: 8, z: 13, yaw: -Math.PI / 2, slot: 9, roof: 0xe03131, line: { id: 'bab12_pos_mandarin', text: 'Ini Pos Tantangan Mandarin! Ayo belajar bersama, {nama}!' } },
  { category: 'membaca', x: -4.6, z: -11, yaw: 0, slot: 10, roof: 0x1c7ed6, line: { id: 'bab12_pos_membaca', text: 'Ini Pos Tantangan Membaca! Siap membaca, {nama}?' } },
];

/** Back from Atraksi Lumba-Lumba: on the plaza in front of the show pad, facing the pool. */
const SHOW_RETURN = { x: 22.6, y: 0, z: SHOW.spot.z, yaw: Math.PI / 2 } as const;

/** Where each friend stands at the party: an arc in front of the child on the plaza. */
const PARTY_PLAYER = { x: 0, z: 4.4 };

/**
 * Map 4 (Part 2): Kebun Binatang / Taman Sahabat Botanica (`?level=kebun-binatang`, Chapter 12).
 * A bright open park (no bars): low wooden fences, hedges, a plaza, paths, a pond with a dock for Hiu Biru and a pen for each
 * friend. The child greets every friend, gives it a healthy snack from a 3-choice card, tries the Tantangan Pintar stations,
 * and when all eight are greeted and fed the friends join Pesta Sahabat on the plaza. Afterwards the zoo stays open and a gate
 * with a golden beam leads back to Kota Botanica.
 *
 * Phone budget: all static pieces are merged (one lit mesh, one flat mesh, one sign mesh), nature is instanced (a few draws).
 */
export class ZooLevel implements Level {
  readonly id = 'kebun-binatang';
  spawn: { x: number; y: number; z: number; yaw: number } = { ...ARRIVE };

  private ctx!: LevelContext;
  private sun!: THREE.DirectionalLight;
  private polish: WorldPolishHandle | null = null;
  private follower: ShadowFollower | null = null;
  private readonly sunOffset = new THREE.Vector3(24, 34, 18);
  private readonly disposables: { dispose(): void }[] = [];
  private friends: ZooFriend[] = [];
  private aara!: AaraActor;
  private atmo!: WorldAtmosphere;
  private nino!: NinoActor;
  private ui!: ZooUI;
  private hearts!: ZooHearts;
  private waterMap: THREE.CanvasTexture | null = null;
  private waterBump: THREE.CanvasTexture | null = null;
  private guideBannerEl: HTMLDivElement | null = null;
  private ring: THREE.Mesh | null = null;
  private shark: ZooFriend | null = null;
  private swim!: PondSwim;
  private games!: ZooGames;
  private busy = false;
  private time = 0;
  private greet = 0;
  private feed = 0;
  private quiz = 0;
  private party: 'idle' | 'running' | 'done' = 'idle';
  private storyOn = true;
  private showPool!: ShowPool;
  private crowd!: Crowd;
  private audience!: Audience;
  /** Chapter 13 (Peresmian): 'off' = not started / done, 'ready' = the crowd waits for the ribbon, 'running' = the ceremony plays. */
  private ceremony: 'off' | 'ready' | 'running' = 'off';
  private crowdOn = false;
  private readonly tmp = new THREE.Vector3();

  build(ctx: LevelContext): void {
    this.ctx = ctx;
    this.disposables.length = 0;
    this.follower = null;
    this.waterMap = null;
    this.waterBump = null;
    this.guideBannerEl = null;
    this.busy = false;
    this.time = 0;
    this.friends = [];

    const saved = ctx.save.data.bab12;
    this.greet = saved.greet & ALL;
    this.feed = saved.feed & ALL;
    this.quiz = saved.quiz & 7;
    const done = ctx.save.isChapterDone('bab12');
    this.storyOn = !done;
    this.party = done ? 'done' : 'idle';
    if (done) {
      this.greet = ALL;
      this.feed = ALL;
    }
    const arrival = takeArrival(this.id);
    this.spawn = arrival === 'zooAfterShow' ? { ...SHOW_RETURN } : { ...ARRIVE };
    // Chapter 13 (Peresmian Kebun Binatang): after Chapter 12 (and its outro) the zoo is crowded and the ribbon waits. `?ch13=1` forces it.
    const ch13Preview = new URLSearchParams(window.location.search).get('ch13') === '1';
    const bab13Done = ctx.save.isChapterDone('bab13');
    this.crowdOn = (done && ctx.save.isChapterDone('bab12-outro')) || ch13Preview;
    this.ceremony = this.crowdOn && !bab13Done ? 'ready' : 'off';

    // Bright sunny park: sky, soft fog, one shadow-casting sun that follows the child.
    ctx.scene.background = new THREE.Color(0x8fdcff);
    ctx.scene.fog = new THREE.Fog(0xd5f3ff, 55, 175);
    const hemi = new THREE.HemisphereLight(0xeaf8ff, 0xb9e08a, 1.25);
    this.sun = new THREE.DirectionalLight(0xfff0cc, 2.3);
    applySky(ctx.scene, () => {
      hemi.intensity = 0.98;
      this.sun.intensity = 2.1;
    });
    this.sun.castShadow = Quality.shadows;
    if (Quality.shadows) {
      const s = this.sun.shadow;
      s.camera.near = 6;
      s.camera.far = 95;
      s.radius = Quality.isTouch ? 2.0 : 2.8;
      s.bias = -0.0004;
      s.normalBias = 0.04;
      this.follower = new ShadowFollower(this.sun, this.sunOffset, 28, Quality.shadowMapSize);
    }
    ctx.root.add(hemi, this.sun, this.sun.target);
    this.polish = mountWorldVisualPolish(ctx, {
      mood: 'day',
      surface: 'grass',
      inWater: () => Boolean(this.swim?.swimming),
      rayColor: 0xfff4c8,
      rayStrength: 0.16,
      rays: [
        [-18, 0, -14, 1.2], [18, 0, -16, 1.2], [0, 0, -24, 1.25],
        [-22, 0, 12, 1.15], [20, 0, 14, 1.15], [0, 0, 4, 1.1],
      ],
    });
    ctx.onDispose(() => { this.polish = null; });
    ctx.audio.music.setScene('jelajah');

    ctx.game.setPlayerMode('superglen', false);
    ctx.game.setTransformAllowed(true);
    ctx.game.setSkills({ laser: true, shield: true, fly: true });
    ctx.player.flight.maxFlyHeight = 14;
    const bounds = { minX: -38.5, maxX: 38.5, minZ: -35.5, maxZ: 36 };
    ctx.player.flight.bounds = bounds;
    ctx.player.flight.groundBounds = bounds;

    this.buildPhysicsShell(ctx);
    this.buildPark(ctx);
    this.buildPeople(ctx);
    this.buildCrowd(ctx);
    this.buildFriends(ctx);
    this.swim = new PondSwim(ctx, () => this.busy || this.party === 'running', this.disposables);
    this.games = new ZooGames(ctx, { friends: this.friends, swim: this.swim, isBusy: () => this.busy || this.party === 'running', disposables: this.disposables });
    this.buildInteractions(ctx);

    this.ui = new ZooUI(ctx.ui);
    this.hearts = new ZooHearts(ctx.root);
    this.refreshProgress();

    if (!done && !ch13Preview) {
      ctx.seq.run(async () => {
        await ctx.seq.waitUntil(() => startGate.started);
        await ctx.seq.wait(0.5);
        if (ctx.save.data.bab12.step !== 'play' && this.greet === 0 && this.feed === 0) await this.intro();
        else this.showQuestHint();
      });
    } else if (!ctx.save.isChapterDone('bab12-outro') && !ch13Preview) {
      ctx.seq.run(async () => {
        await ctx.seq.waitUntil(() => startGate.started);
        await ctx.seq.wait(0.45);
        await this.outro();
      });
    } else if (this.ceremony === 'ready') {
      ctx.objectives.set(new THREE.Vector3(SHOW.spot.x, 1.0, SHOW.spot.z));
      if (arrival !== 'zooAfterShow' && !ctx.save.isChapterDone('bab13-intro')) {
        ctx.seq.run(async () => {
          await ctx.seq.waitUntil(() => startGate.started);
          await ctx.seq.wait(0.6);
          await this.showIntro();
        });
      }
    }

    this.exposeTestHooks(ctx);
    this.publish();

    ctx.onDispose(() => {
      this.guideBannerEl?.remove();
      this.guideBannerEl = null;
      this.ui.dispose();
      this.hearts.dispose();
      this.games.dispose();
      this.showPool.dispose();
      this.crowd.dispose();
      this.aara.dispose();
      for (const f of this.friends) f.dispose();
      this.friends = [];
      for (const d of this.disposables) d.dispose();
      this.disposables.length = 0;
    });
  }

  private track<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    return x;
  }

  // ---- Static world ----------------------------------------------------------------------------------------------------------

  private buildPhysicsShell(ctx: LevelContext): void {
    const p = ctx.physics;
    // Ground in four slabs around the pond hole (x +-12.85, z -33.5 .. -19); a safety floor far under the water (the swimmer never reaches it).
    p.addFixedCuboid({ x: 19.575, y: 0.5, z: 52 }, { x: -32.425, y: -0.5, z: 0 });
    p.addFixedCuboid({ x: 19.575, y: 0.5, z: 52 }, { x: 32.425, y: -0.5, z: 0 });
    p.addFixedCuboid({ x: 12.85, y: 0.5, z: 35.5 }, { x: 0, y: -0.5, z: 16.5 });
    p.addFixedCuboid({ x: 12.85, y: 0.5, z: 9.25 }, { x: 0, y: -0.5, z: -42.75 });
    p.addFixedCuboid({ x: 12.85, y: 0.5, z: 7.25 }, { x: 0, y: -2.2, z: -26.25 });
    // Tall park walls (the hedges and trees of the edge hide them).
    p.addFixedCuboid({ x: 0.5, y: 6, z: 40 }, { x: -40.5, y: 6, z: 0 });
    p.addFixedCuboid({ x: 0.5, y: 6, z: 40 }, { x: 40.5, y: 6, z: 0 });
    p.addFixedCuboid({ x: 41, y: 6, z: 0.5 }, { x: 0, y: 6, z: -37.5 });
    p.addFixedCuboid({ x: 41, y: 6, z: 0.5 }, { x: 0, y: 6, z: 37.5 });
    // The pond: the child walks around it and out on the dock (the gap at the south side).
    p.addFixedCuboid({ x: 0.2, y: 2.5, z: 7 }, { x: -12.4, y: 2.5, z: -26 });
    p.addFixedCuboid({ x: 0.2, y: 2.5, z: 7 }, { x: 12.4, y: 2.5, z: -26 });
    p.addFixedCuboid({ x: 12.6, y: 2.5, z: 0.2 }, { x: 0, y: 2.5, z: -33.2 });
    p.addFixedCuboid({ x: 5.4, y: 2.5, z: 0.2 }, { x: -7.2, y: 2.5, z: -19.2 });
    p.addFixedCuboid({ x: 5.4, y: 2.5, z: 0.2 }, { x: 7.2, y: 2.5, z: -19.2 });
    // Dock deck (top 0.34 m) with a small step.
    p.addFixedCuboid({ x: 1.6, y: 0.17, z: 2.75 }, { x: 0, y: 0.17, z: -21.75 });
    p.addFixedCuboid({ x: 1.6, y: 0.09, z: 0.45 }, { x: 0, y: 0.09, z: -18.55 });
  }

  /** Pen decorations around the animal's home (local a = toward the path, b = along z). */
  private buildPen(parts: ZooParts, f: FriendDef, cx: number, cz: number, di: 1 | -1): void {
    const X = (a: number): number => cx + di * a;
    const floor: Record<string, number> = { curut: 0xf4e1a0, ular: 0xead9a2, rakus: 0xe9cf8a, elang: 0xcfd6dc, gorila: 0x79c25f, cheetah: 0xe6cc72, jerapah: 0xd6e497 };
    const col = floor[f.id];
    if (col !== undefined) parts.floorRect(cx - 5, cz - 5.5, cx + 5, cz + 5.5, col, 0.04);
    const L = parts.lit;
    const rock = (a: number, b: number, r: number, c = 0x9aa0a6): void => {
      L.push({ g: new THREE.SphereGeometry(r, 8, 6), c, p: [X(a), r * 0.55, cz + b], s: [1.2, 0.75, 1] });
    };
    switch (f.id) {
      case 'curut':
        L.push({ g: new THREE.CylinderGeometry(0.95, 0.95, 0.75, 14), c: 0xffd43b, p: [X(-2.6), 0.38, cz - 2.4] });
        for (const [a, b] of [[-0.3, 0.2], [0.35, -0.3], [0.1, 0.45]] as const) {
          L.push({ g: new THREE.SphereGeometry(0.16, 6, 4), c: 0xe0a800, p: [X(-2.6 + a), 0.76, cz - 2.4 + b], s: [1, 0.35, 1] });
        }
        L.push({ g: new THREE.BoxGeometry(1.7, 1.2, 1.7), c: 0xc98f55, p: [X(-3.4), 0.6, cz + 2.4] });
        L.push({ g: new THREE.ConeGeometry(1.5, 0.9, 4), c: 0xd9480f, p: [X(-3.4), 1.65, cz + 2.4], r: [0, Math.PI / 4, 0] });
        L.push({ g: new THREE.BoxGeometry(0.5, 0.55, 0.5), c: 0xb8763a, p: [X(-1.2), 0.28, cz + 3.4] });
        break;
      case 'ular':
        rock(-3, -2.8, 0.9);
        rock(-3.5, 2.6, 0.7, 0xaeb4ba);
        L.push({ g: new THREE.CylinderGeometry(0.3, 0.3, 2.8, 8), c: 0x8a5a2b, p: [X(-1.4), 0.3, cz + 3.0], r: [0, 0, Math.PI / 2] });
        L.push({ g: new THREE.CylinderGeometry(1.5, 1.6, 0.25, 14), c: 0xc9a56a, p: [X(-2.2), 0.13, cz - 0.3] });
        break;
      case 'rakus':
        for (const [a, b] of [[-3, -2.6], [-3, 2.8], [-1.6, 3.6]] as const) {
          L.push({ g: new THREE.CylinderGeometry(0.6, 0.6, 1.0, 10), c: 0xe8c547, p: [X(a), 0.6, cz + b], r: [0, 0, Math.PI / 2] });
        }
        for (const b of [-1.2, 0, 1.2]) {
          L.push({ g: new THREE.CylinderGeometry(0.06, 0.07, 1.8, 5), c: 0x5fa83a, p: [X(-3.6), 0.9, cz + b] });
          L.push({ g: new THREE.SphereGeometry(0.2, 6, 5), c: 0xffd43b, p: [X(-3.6), 1.5, cz + b + 0.1], s: [0.7, 1.5, 0.7] });
        }
        break;
      case 'elang':
        // Rock pedestal under the eagle and a tall perch pole with a crossbar.
        L.push({ g: new THREE.CylinderGeometry(0.85, 1.05, 0.6, 10), c: 0xaeb4ba, p: [X(1.9), 0.3, cz] });
        L.push({ g: new THREE.CylinderGeometry(0.12, 0.16, 3.2, 6), c: 0x8a5a2b, p: [X(-3), 1.6, cz - 2.6] });
        L.push({ g: new THREE.BoxGeometry(0.12, 0.12, 1.8), c: 0x8a5a2b, p: [X(-3), 3.0, cz - 2.6] });
        L.push({ g: new THREE.CylinderGeometry(0.12, 0.16, 2.4, 6), c: 0x8a5a2b, p: [X(-3), 1.2, cz + 2.8] });
        rock(-2, 3.4, 0.6);
        break;
      case 'gorila':
        for (const [a, b, h] of [[-3.6, -3.6, 4.6], [-4.4, 1.0, 5.2], [-3.2, 4.2, 4.2]] as const) {
          L.push({ g: new THREE.CylinderGeometry(0.28, 0.4, h, 7), c: 0x7a4e2a, p: [X(a), h / 2, cz + b] });
          L.push({ g: new THREE.SphereGeometry(1.7, 9, 7), c: 0x2f9e44, p: [X(a), h + 0.4, cz + b], s: [1.1, 0.8, 1.1] });
        }
        for (const [a, b] of [[-1, -3.4], [-1.2, 3.8]] as const) {
          L.push({ g: new THREE.CylinderGeometry(0.07, 0.09, 1.4, 5), c: 0x5fa83a, p: [X(a), 0.7, cz + b] });
          L.push({ g: new THREE.ConeGeometry(0.7, 0.2, 5), c: 0x40c057, p: [X(a), 1.5, cz + b], r: [0.4, 0, 0] });
        }
        rock(-2.4, -1.2, 0.8, 0x868e96);
        break;
      case 'cheetah':
        L.push({ g: new THREE.CylinderGeometry(0.16, 0.22, 2.6, 6), c: 0x8a5a2b, p: [X(-3.4), 1.3, cz - 2.6] });
        L.push({ g: new THREE.CylinderGeometry(0.08, 0.12, 1.6, 5), c: 0x8a5a2b, p: [X(-3.0), 2.5, cz - 2.2], r: [0, 0, -0.9] });
        L.push({ g: new THREE.CylinderGeometry(0.4, 0.45, 2.2, 8), c: 0x8a5a2b, p: [X(-1.6), 0.4, cz + 3.0], r: [0, 0, Math.PI / 2] });
        rock(-3, 2.2, 1.0, 0xcfa56a);
        rock(-2, -3.4, 0.6, 0xcfa56a);
        break;
      case 'jerapah':
        for (const [a, b] of [[-3.8, -3.2], [-3.2, 3.6]] as const) {
          L.push({ g: new THREE.CylinderGeometry(0.2, 0.32, 5.6, 6), c: 0x7a4e2a, p: [X(a), 2.8, cz + b] });
          L.push({ g: new THREE.CylinderGeometry(2.0, 1.4, 0.6, 9), c: 0x40a050, p: [X(a), 5.7, cz + b] });
        }
        // A feeding basket of leaves on a pole.
        L.push({ g: new THREE.CylinderGeometry(0.07, 0.07, 2.8, 5), c: 0x7a4e2a, p: [X(-0.2), 1.4, cz - 3.6] });
        L.push({ g: new THREE.CylinderGeometry(0.5, 0.35, 0.4, 8), c: 0xb8763a, p: [X(-0.2), 2.9, cz - 3.6] });
        L.push({ g: new THREE.SphereGeometry(0.42, 7, 5), c: 0x51cf66, p: [X(-0.2), 3.2, cz - 3.6] });
        break;
      default:
        break;
    }
  }

  private buildPark(ctx: LevelContext): void {
    const root = ctx.root;
    // Ground: a soft meadow.
    // The meadow is one shape with a rectangular hole where the pond basin is (uv = world metres; 1 tile per 6 m).
    const grassTex = this.track(makeParkGrassTexture(1 / 6, 1 / 6));
    const gShape = new THREE.Shape();
    gShape.moveTo(-132, -120);
    gShape.lineTo(132, -120);
    gShape.lineTo(132, 120);
    gShape.lineTo(-132, 120);
    gShape.closePath();
    const hole = new THREE.Path();
    hole.moveTo(-12.85, 19);
    hole.lineTo(-12.85, 33.5);
    hole.lineTo(12.85, 33.5);
    hole.lineTo(12.85, 19);
    hole.closePath();
    gShape.holes.push(hole);
    const groundGeo = this.track(new THREE.ShapeGeometry(gShape));
    groundGeo.rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(groundGeo, this.track(new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.95 })));
    ground.position.y = 0;
    ground.receiveShadow = Quality.shadows;
    root.add(ground);

    const parts = new ZooParts();
    const L = parts.lit;

    // Paths and plaza (flat coloured pieces; later pieces sit a hair higher so they never z-fight).
    const PATH = 0xf0dcae;
    parts.floorRect(-2, -19, 2, 33, PATH, 0.03);
    parts.floorRect(7, -1.7, 17, 1.7, PATH, 0.03);
    parts.floorRect(-17, -1.7, -7, 1.7, PATH, 0.03);
    parts.floorRect(2, 16.3, 17, 19.7, PATH, 0.03);
    parts.floorRect(-17, 16.3, -2, 19.7, PATH, 0.03);
    parts.floorRect(2, -15.7, 17.5, -12.3, PATH, 0.03);
    parts.floorRect(-17.5, -15.7, -2, -12.3, PATH, 0.03);
    parts.floorRect(15.2, -30, 18.8, 21, PATH, 0.032);
    parts.floorRect(-18.8, -30, -15.2, 21, PATH, 0.032);
    parts.floorRect(-19.6, -29.7, -15.2, -26.3, PATH, 0.034);
    parts.floorDisc(0, 0, 7.6, PATH, 0.036);
    parts.floorDisc(0, 0, 6.2, 0xffc078, 0.04);
    parts.floorDisc(0, 0, 5.4, 0xfff0cf, 0.044);
    parts.floorDisc(0, 0, 1.9, 0xff8fab, 0.048);
    parts.floorDisc(0, 0, 1.2, 0xffd6e0, 0.052);

    // The pen of every friend: floor, fence with an opening toward the path, decorations, name sign.
    const pens: readonly { f: FriendDef; cx: number; cz: number; di: 1 | -1 }[] = [
      { f: FRIENDS[0], cx: -24.5, cz: 18, di: 1 },
      { f: FRIENDS[1], cx: -24.5, cz: 2, di: 1 },
      { f: FRIENDS[2], cx: -24.5, cz: -14, di: 1 },
      { f: FRIENDS[3], cx: 24.5, cz: -14, di: -1 },
      { f: FRIENDS[5], cx: 24.5, cz: 18, di: -1 },
      { f: FRIENDS[6], cx: 24.5, cz: 2, di: -1 },
    ];
    pens.forEach(({ f, cx, cz, di }) => {
      const slot = FRIENDS.indexOf(f);
      this.buildPen(parts, f, cx, cz, di);
      parts.fenceRect(cx - 5, cz - 5.5, cx + 5, cz + 5.5, di === 1 ? 'e' : 'w', [cz - 3, cz + 3]);
      // Sign beside the opening on the path side, facing the path.
      parts.signPost(cx + di * 5.5, cz + 4.4, di === 1 ? Math.PI / 2 : -Math.PI / 2, slot, 2.0);
    });
    // Gorilla's jungle corner (a bigger pen with its own trees).
    {
      const f = FRIENDS[4];
      parts.floorRect(-33, -34, -19.5, -22, 0x79c25f, 0.04);
      parts.fenceRect(-33, -34, -19.5, -22, 'e', [-31, -25]);
      this.buildPen(parts, f, -27, -28, 1);
      parts.signPost(-18.2, -23.6, Math.PI / 2, 4, 2.0);
    }
    // The pond and the dock.
    const { map: wMap, bump: wBump } = makeOceanWaterTextures(5, 3);
    this.waterMap = this.track(wMap);
    this.waterBump = this.track(wBump);
    const pondGeo = this.track(new THREE.PlaneGeometry(24, 14));
    pondGeo.rotateX(-Math.PI / 2);
    const pondMat = this.track(new THREE.MeshStandardMaterial({ map: wMap, bumpMap: wBump, bumpScale: 0.05, roughness: 0.16, metalness: 0.1, color: 0xbfeaff, transparent: true, opacity: 0.74, depthWrite: false }));
    const pond = new THREE.Mesh(pondGeo, pondMat);
    pond.position.set(0, 0.06, -26);
    pond.receiveShadow = Quality.shadows;
    pond.renderOrder = 2;
    root.add(pond);
    // The basin under the clear water: sandy floor and walls (a box seen from inside; its open top is culled), 1.5 m deep.
    const basinGeo = this.track(new THREE.BoxGeometry(25.7, 1.5, 14.5));
    const basin = new THREE.Mesh(basinGeo, this.track(new THREE.MeshStandardMaterial({ color: 0xe6d6a2, roughness: 0.95, side: THREE.BackSide })));
    basin.position.set(0, -0.75, -26.25);
    root.add(basin);
    const STONE = 0xc4b79c;
    L.push({ g: new THREE.BoxGeometry(25, 0.3, 0.9), c: STONE, p: [0, 0.14, -33.1] });
    L.push({ g: new THREE.BoxGeometry(0.9, 0.3, 14.9), c: STONE, p: [-12.4, 0.14, -26] });
    L.push({ g: new THREE.BoxGeometry(0.9, 0.3, 14.9), c: STONE, p: [12.4, 0.14, -26] });
    L.push({ g: new THREE.BoxGeometry(10.6, 0.3, 0.9), c: STONE, p: [-7.1, 0.14, -19.1] });
    L.push({ g: new THREE.BoxGeometry(10.6, 0.3, 0.9), c: STONE, p: [7.1, 0.14, -19.1] });
    // Lily pads and reeds.
    for (const [x, z] of [[-8, -22], [-6.4, -23.4], [9, -30], [7.4, -22], [-10, -31]] as const) parts.flat.push({ g: new THREE.CylinderGeometry(0.55, 0.55, 0.02, 10), c: 0x2f9e44, p: [x, 0.08, z] });
    for (const [x, z] of [[-11.2, -32.2], [-10.4, -32.6], [11.2, -32.4], [10.6, -32.8], [-11.4, -20.2], [11.4, -20.2]] as const) {
      L.push({ g: new THREE.CylinderGeometry(0.04, 0.05, 1.6, 4), c: 0x5fa83a, p: [x, 0.8, z] });
      L.push({ g: new THREE.CylinderGeometry(0.09, 0.09, 0.4, 5), c: 0x8a5a2b, p: [x, 1.5, z] });
    }
    // Dock: planks, posts and a rope on both sides.
    L.push({ g: new THREE.BoxGeometry(3.2, 0.34, 5.5), c: 0xb67b43, p: [0, 0.17, -21.75] });
    L.push({ g: new THREE.BoxGeometry(3.2, 0.18, 0.9), c: 0xb67b43, p: [0, 0.09, -18.55] });
    for (const sx of [-1, 1]) {
      for (const z of [-24.2, -22.2, -20.2]) L.push({ g: new THREE.CylinderGeometry(0.1, 0.12, 1.1, 6), c: 0x7c4f24, p: [sx * 1.45, 0.85, z] });
      L.push({ g: new THREE.CylinderGeometry(0.035, 0.035, 4.0, 5), c: 0xf4e3c1, p: [sx * 1.45, 1.3, -22.2], r: [Math.PI / 2, 0, 0] });
    }
    parts.signPost(3.6, -18.3, 0, 7);

    // Entrance arch and the exit gate.
    for (const sx of [-1, 1]) {
      L.push({ g: new THREE.CylinderGeometry(0.28, 0.34, 4.8, 10), c: 0x2f9e44, p: [sx * 3.6, 2.4, 21] });
      L.push({ g: new THREE.SphereGeometry(0.42, 10, 8), c: 0xffd166, p: [sx * 3.6, 4.95, 21] });
    }
    L.push({ g: new THREE.BoxGeometry(7.6, 0.3, 0.4), c: 0x2f9e44, p: [0, 4.7, 21] });
    parts.plateAt(0, 5.55, 21.0, 0, 11, 5.0);
    for (const sx of [-1, 1]) {
      L.push({ g: new THREE.CylinderGeometry(0.26, 0.3, 4.4, 10), c: 0x1971c2, p: [sx * 3.2, 2.2, GATE.z] });
      L.push({ g: new THREE.SphereGeometry(0.36, 10, 8), c: 0xffd166, p: [sx * 3.2, 4.55, GATE.z] });
    }

    // Plaza fountain-free party spot: flower ring and benches. Lamps and benches along the paths.
    for (const [x, z, alongX, face] of [[-9.2, 4.5, false, 1], [9.2, 4.5, false, -1], [-9.2, -4.5, false, 1], [9.2, -4.5, false, -1], [16, 28.5, true, 1], [-16, 28.5, true, 1], [16.9, -23.5, false, -1]] as const) {
      parts.bench(x, z, alongX, face);
    }
    for (const [x, z] of [[3.4, 28], [-3.4, 28], [3.4, 11], [-3.4, 11], [3.4, -9], [-3.4, -9], [17, 10], [-17, 10], [17, -6], [-17, -6], [3.4, 24], [-3.4, 24]] as const) parts.lamp(x, z);

    // Picnic corner (south east): blanket, basket and fruit.
    parts.floorRect(11.4, 21.2, 16.6, 26.4, 0xff6b6b, 0.045);
    parts.floorRect(11.9, 21.7, 16.1, 25.9, 0xfff5f5, 0.05);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2 === 0) parts.floorRect(11.9 + i * 1.05, 21.7 + j * 1.05, 12.95 + i * 1.05, 22.75 + j * 1.05, 0xff8787, 0.054);
    L.push({ g: new THREE.BoxGeometry(0.9, 0.45, 0.6), c: 0xb8763a, p: [14, 0.25, 23.8] });
    L.push({ g: new THREE.SphereGeometry(0.16, 8, 6), c: 0xe03131, p: [13.7, 0.6, 23.8] });
    L.push({ g: new THREE.SphereGeometry(0.16, 8, 6), c: 0xffd43b, p: [14.1, 0.6, 23.7] });
    L.push({ g: new THREE.SphereGeometry(0.16, 8, 6), c: 0x82c91e, p: [14.3, 0.6, 23.95] });
    parts.floorRect(-16.6, 21.2, -11.4, 26.4, 0x4dabf7, 0.045);
    parts.floorRect(-16.1, 21.7, -11.9, 25.9, 0xe7f5ff, 0.05);

    // Quiz stations.
    for (const s of STATIONS) parts.kiosk(s.x, s.z, s.yaw, s.roof, s.slot);

    // Kolam Atraksi Lumba-Lumba (north east corner): tank, gantry with the hoop, grandstand, plaza and ribbon.
    this.showPool = new ShowPool(ctx, parts, this.disposables);

    // Hedges framing the plaza and the entrance, and a soft border along the park walls.
    for (const [x0, z0, x1, z1] of [[-12, 8.4, -4.4, 8.4], [4.4, 8.4, 12, 8.4], [4.4, -8.4, 12, -8.4], [-39, 36, -6, 36], [6, 36, 39, 36], [-39, -36.4, -13.5, -36.4], [13.5, -36.4, 39, -36.4], [-39.2, -36, -39.2, 36], [39.2, -36, 39.2, 36]] as const) parts.hedge(x0, z0, x1, z1, 1.1, 1.2);
    // Rolling hills behind the walls.
    for (const [x, z, sx, sz] of [[-66, -30, 22, 16], [66, -26, 24, 18], [-60, 40, 20, 14], [64, 44, 22, 16], [0, -78, 40, 18], [-50, -70, 20, 12], [52, -72, 22, 13]] as const) {
      L.push({ g: new THREE.SphereGeometry(1, 16, 8), c: 0x7fcf6a, p: [x, -2.5, z], s: [sx, 9, sz] });
    }

    // Merge everything: one lit mesh, one flat mesh, one sign mesh.
    const mats = makeMaterials();
    const litMat = this.track(mats.lit);
    this.track(mats.glow);
    const litGeo = this.track(merge(parts.lit));
    const lit = new THREE.Mesh(litGeo, litMat);
    lit.castShadow = Quality.shadows;
    lit.receiveShadow = Quality.shadows;
    root.add(lit);
    const flatMat = this.track(
      Quality.cheapMaterials
        ? new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
        : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    );
    const flatGeo = this.track(merge(parts.flat));
    const flat = new THREE.Mesh(flatGeo, flatMat);
    flat.receiveShadow = Quality.shadows;
    root.add(flat);
    const plateGeo = parts.plateGeometry();
    if (plateGeo) {
      this.track(plateGeo);
      const atlas = this.track(makeSignAtlas());
      const plates = new THREE.Mesh(plateGeo, this.track(new THREE.MeshBasicMaterial({ map: atlas, side: THREE.DoubleSide })));
      root.add(plates);
    }
    for (const s of parts.solids) ctx.physics.addFixedCuboid({ x: s.h[0], y: s.h[1], z: s.h[2] }, { x: s.c[0], y: s.c[1], z: s.c[2] });

    // Bunting over the path and beach umbrellas at the picnic.
    addOverheadBunting(root, 5.8, 5.4, 10.8, this.disposables);
    addOverheadBunting(root, 5.8, 5.4, -15.5, this.disposables);
    buildBeachUmbrella(root, 13.2, 22.6, 0xff6b6b, 0.3, this.disposables);
    buildBeachUmbrella(root, -14, 22.8, 0x4dabf7, -0.3, this.disposables);

    // Real MegaKit trees, bushes, flower beds, grass tufts and rocks (instanced: a few draw calls).
    const props: SavanaProp[] = [];
    const tints = [0xa6e07a, 0x8fd464, 0xb9e88b, 0x7fcf6a];
    let n = 0;
    const tree = (x: number, z: number, s = 1.0): void => {
      if (inShowZone(x, z)) return;
      props.push({ id: n % 4 === 0 ? 'pine_a' : 'tree_a', x, y: 0, z, yaw: n * 2.3, sx: s * 1.1, sy: s, sz: s * 1.1, tint: tints[n % tints.length] });
      n++;
    };
    for (let x = -37; x <= 37; x += 4.6) {
      tree(x + (x % 3), -35.2, 1.25);
      if (Math.abs(x) > 9) tree(x - 1.3, 35, 1.15);
    }
    for (let z = -32; z <= 32; z += 5.2) {
      tree(-37.6, z, 1.2);
      tree(37.6, z + 1.5, 1.2);
    }
    for (const [x, z] of [[-21, 26], [21, 27.5], [-30, 8.6], [30, 8.6], [-31, -5], [31, -5], [31, 26], [-31, 27], [-20.4, -34], [-4, 30], [5, 30.6]] as const) tree(x, z, 1.0 + (n % 3) * 0.15);
    const small: SavanaProp[] = [];
    const flowerTints = [0xffffff, 0xffe0f0, 0xfff3b0];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.2;
      const x = Math.cos(a) * 9.8;
      const z = Math.sin(a) * 9.8;
      if (Math.abs(x) < 3.2 || (Math.abs(z) < 3.2 && Math.abs(x) > 5)) continue;
      small.push({ id: 'flowerbed', x, y: 0, z, yaw: a, sx: 1.1, sy: 1.1, sz: 1.1, tint: flowerTints[i % 3] });
    }
    // Flower beds around the show plaza (the tank takes the rest of the corner).
    for (const [x, z] of [[19.6, -32.8], [19.6, -20.9], [21.5, -33.2], [22.9, -20.9]] as const) small.push({ id: 'flowerbed', x, y: 0, z, yaw: x, sx: 1.1, sy: 1.1, sz: 1.1, tint: flowerTints[(x | 0) % 3] });
    for (let i = 0; i < 46; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (4 + ((i * 7) % 33));
      const z = -34 + ((i * 13) % 68);
      if (Math.abs(x) < 3.2 && z > -20) continue;
      if (inShowZone(x, z)) continue;
      if (Math.abs(x) > 18.5 && Math.abs(x) < 30.5 && ((z > 12 && z < 24) || (z > -4 && z < 8) || (z > -20 && z < -8))) continue;
      small.push({ id: i % 3 === 0 ? 'bush' : 'grass', x, y: 0, z, yaw: i * 1.4, sx: 1, sy: 1, sz: 1, tint: tints[i % tints.length] });
    }
    for (const [x, z, s] of [[-31, 21, 1.1], [31, 21, 1.0], [-31, -9, 0.9], [32, -9, 1.2], [-17, -34, 1.0]] as const) small.push({ id: 'rock', x, y: 0, z, yaw: x, sx: s, sy: s * 0.8, sz: s, tint: 0xd5d0c4 });
    mountSavanaNature(root, props.concat(small), this.disposables);
  }

  private buildPeople(ctx: LevelContext): void {
    const mats = makeMaterials();
    this.track(mats.lit);
    this.track(mats.glow);
    this.aara = new AaraActor(mats.lit, ctx.dialog);
    this.atmo = new WorldAtmosphere(ctx, 'zoo');
    this.aara.setLevel(3);
    // While the ribbon waits, the hosts stand by it (facing the carpet).
    const atShow = this.ceremony === 'ready';
    if (atShow) this.aara.place(SHOW.aara.x, SHOW.aara.z, 2.9);
    else this.aara.place(5, 17, 0.3);
    ctx.root.add(this.aara.group);
    this.nino = new NinoActor(ctx, atShow ? SHOW.nino.x : -5, atShow ? SHOW.nino.z : 17);
    ctx.root.add(this.nino.group);
  }

  /** The zoo is busy once Chapter 12 is done: spectators on the plaza, the paths and the grandstand (GPU-skinned, instanced). */
  private buildCrowd(ctx: LevelContext): void {
    this.crowd = new Crowd(ctx.root);
    this.audience = new Audience(this.crowd, 13);
    if (this.crowdOn) this.showPool.populate(this.audience, true, true);
    this.showPool.setRibbonCut(ctx.save.isChapterDone('bab13-ribbon') || ctx.save.isChapterDone('bab13'), false);
  }

  private buildFriends(ctx: LevelContext): void {
    for (const def of FRIENDS) {
      const f = new ZooFriend(def, (d) => this.track(d));
      ctx.root.add(f.group);
      this.friends.push(f);
      if (def.id === 'hiu') this.shark = f;
    }
    // Party arc: in front of the child, on the plaza (north of the child, looking toward the child).
    const n = this.friends.length;
    for (let i = 0; i < n; i++) {
      const a = -1.05 + (2.1 * i) / (n - 1);
      const R = 9;
      const x = Math.sin(a) * R;
      const z = PARTY_PLAYER.z - Math.cos(a) * R + 1.6;
      this.friends[i].setPartySpot(x, z, Math.atan2(PARTY_PLAYER.x - x, PARTY_PLAYER.z - z));
    }
    // Rings of ripples at the shark's rest spot.
    const ringGeo = this.track(new THREE.RingGeometry(0.8, 1.0, 24));
    ringGeo.rotateX(-Math.PI / 2);
    this.ring = new THREE.Mesh(ringGeo, this.track(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false })));
    this.ring.position.set(FRIENDS[7].x, 0.09, FRIENDS[7].z);
    ctx.root.add(this.ring);
  }

  // ---- Interactions ----------------------------------------------------------------------------------------------------------

  private buildInteractions(ctx: LevelContext): void {
    FRIENDS.forEach((def, i) => {
      ctx.interactions.add({
        position: new THREE.Vector3(def.spot.x, def.id === 'hiu' ? 0.4 : 0.6, def.spot.z),
        radius: def.spot.r,
        icon: 'talk',
        promptHeight: def.id === 'jerapah' ? 3.2 : 2.1,
        enabled: () => !this.busy && this.party !== 'running' && !this.swim.swimming && !this.games.engaged,
        onInteract: () => this.meetFriend(i),
      });
    });
    STATIONS.forEach((s, i) => {
      const fx = s.x + 1.7 * Math.sin(s.yaw);
      const fz = s.z + 1.7 * Math.cos(s.yaw);
      ctx.interactions.add({
        position: new THREE.Vector3(fx, 0.6, fz),
        radius: 2.4,
        icon: 'press',
        promptHeight: 2.0,
        enabled: () => !this.busy && this.party !== 'running' && !this.swim.swimming && !this.games.engaged,
        onInteract: () => this.runStation(i),
      });
    });
    // The ribbon of the show pool (Chapter 13), and afterwards the pad that starts the dolphin show again.
    ctx.interactions.add({
      position: new THREE.Vector3(SHOW.spot.x, 0.6, SHOW.spot.z),
      radius: SHOW.spot.r,
      icon: 'hand',
      promptHeight: 2.0,
      enabled: () => !this.busy && this.party !== 'running' && !this.swim.swimming && !this.games.engaged && (this.ceremony === 'ready' || this.showPool.ribbonCut),
      onInteract: () => this.onShowSpot(),
    });
    // Exit gate to Kota Botanica.
    const kotaTex = this.track(makeZooBanner('KOTA BOTANICA', 'Kembali ke Kota', '#1e3a5f', '#72efdd'));
    const banner = new THREE.Mesh(this.track(new THREE.BoxGeometry(5.6, 1.6, 0.24)), this.track(new THREE.MeshBasicMaterial({ map: kotaTex })));
    banner.position.set(0, 3.95, GATE.z);
    banner.rotation.y = Math.PI;
    ctx.root.add(banner);
    const ringGeo = this.track(new THREE.RingGeometry(1.45, 1.7, 32));
    ringGeo.rotateX(-Math.PI / 2);
    const gateRing = new THREE.Mesh(ringGeo, this.track(new THREE.MeshBasicMaterial({ color: 0x74c0fc, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })));
    gateRing.position.set(0, 0.07, GATE.z - 1.6);
    ctx.root.add(gateRing);
    this.gateRing = gateRing;
    ctx.interactions.add({
      position: new THREE.Vector3(0, 0.6, GATE.z - 1.6),
      radius: 2.8,
      icon: 'hand',
      promptHeight: 1.9,
      enabled: () => !this.busy && this.party !== 'running',
      onInteract: () => {
        if (this.busy) return;
        this.busy = true;
        void travel(ctx.game, 'kota', 'zooGate');
      },
    });
  }

  private gateRing: THREE.Mesh | null = null;

  // ---- Story -----------------------------------------------------------------------------------------------------------------

  private showReturnGuide(text: string): void {
    if (!this.guideBannerEl) {
      const el = document.createElement('div');
      el.style.cssText =
        'position:fixed;bottom:max(78px,calc(env(safe-area-inset-bottom,0px) + 72px));left:50%;transform:translateX(-50%);' +
        'z-index:6;pointer-events:none;padding:10px 22px;border-radius:999px;' +
        'background:linear-gradient(135deg,rgba(15,38,74,0.94),rgba(29,78,216,0.94));' +
        'border:3px solid #72efdd;box-shadow:0 6px 20px rgba(0,0,0,0.35);' +
        'color:#fff;font:800 clamp(14px,2.3vw,18px)/1.25 system-ui,"Arial Rounded MT Bold",sans-serif;' +
        'text-align:center;max-width:min(90vw,560px);text-shadow:0 2px 4px rgba(0,0,0,0.45);';
      this.ctx.ui.appendChild(el);
      this.guideBannerEl = el;
    }
    this.guideBannerEl.textContent = text;
  }

  private showQuestHint(): void {
    this.refreshProgress();
  }

  /** First arrival of Chapter 13: the crowd, the new pool and where to go. */
  private async showIntro(): Promise<void> {
    const ctx = this.ctx;
    if (this.busy || this.ceremony !== 'ready') return;
    this.busy = true;
    this.aara.emote('wave', 2.6);
    await ctx.dialog.say(
      { id: 'bab13_zoo_1', speaker: 'aara', text: 'Wah, ramai sekali di Kebun Binatang hari ini, {nama}! Semua warga kota datang untuk peresmian!' },
      { lockControls: true },
    );
    await ctx.dialog.say(
      { id: 'bab13_zoo_2', speaker: 'nino', text: 'Ada kolam baru untuk Atraksi Lumba-Lumba! Ayo ke pita merah di dekat kolam besar, {nama}!' },
      { lockControls: true },
    );
    ctx.save.markChapterDone('bab13-intro');
    this.busy = false;
    this.publish();
  }

  /** Press at the ribbon: the ceremony (first time) or straight into the dolphin show (pad, replay). */
  private onShowSpot(): void {
    if (this.busy || this.party === 'running') return;
    if (this.showPool.ribbonCut) {
      this.busy = true;
      this.ctx.sfx.coin();
      this.ctx.fx.sparkles.burst(SHOW.spot.x, 1.0, SHOW.spot.z, 20, 2.4, 0x4dabf7, { life: 0.7, up: 2.4, gravity: 2 });
      void startDolphinShow(this.ctx.game, false);
      return;
    }
    if (this.ceremony === 'ready') void this.runCeremony();
  }

  /**
   * Peresmian: Pak Wali Kota speaks (3 short lines), the child cuts the ribbon (it swings down, confetti, the crowd cheers), Lala the
   * dolphin greets from the pool, Nino announces the show and the mini-game starts.
   */
  private async runCeremony(): Promise<void> {
    const ctx = this.ctx;
    this.busy = true;
    this.ceremony = 'running';
    this.publish();
    ctx.objectives.clear();
    ctx.game.setControlsEnabled(false);
    ctx.player.placeAt(SHOW.spot.x, 0, SHOW.spot.z, Math.PI / 2);
    ctx.cameraRig.snapBehind(Math.PI / 2);
    this.audience.cheer(2.5);
    ctx.sfx.bling();
    await ctx.dialog.say(
      { id: 'bab13_ribbon_1', speaker: 'walikota', text: 'Selamat datang, warga Kota Botanica! Hari ini kita meresmikan wahana baru di Kebun Binatang!' },
      { lockControls: true },
    );
    await ctx.dialog.say(
      { id: 'bab13_ribbon_2', speaker: 'walikota', text: 'Terima kasih, {nama}! Kamu sudah berteman dengan Hiu Biru, Gorilla Gembira, dan semua hewan di sini.' },
      { lockControls: true },
    );
    await ctx.dialog.say(
      { id: 'bab13_ribbon_cameo', speaker: 'gorila', text: 'Hu ha ha! Betul sekali! Aku, Hiu Biru, dan semua teman di sini senang sekali bermain bersamamu, {nama}!' },
      { lockControls: true },
    );
    await ctx.dialog.say(
      { id: 'bab13_ribbon_3', speaker: 'walikota', text: 'Wahana barunya adalah Atraksi Lumba-Lumba! Mari kita gunting pitanya bersama. Tiga, dua, satu!' },
      { lockControls: true },
    );
    // The ribbon is cut: it swings down, confetti over the plaza, everybody cheers.
    ctx.game.setControlsEnabled(false);
    this.showPool.setRibbonCut(true, true);
    ctx.sfx.fanfare();
    ctx.player.emote('cheer', 5);
    this.aara.emote('cheer', 5);
    this.nino.emote('cheer', 5);
    this.audience.cheer(9);
    const burst = (x: number, y: number, z: number): void => ctx.fx.sparkles.burst(x, y, z, 34, 4.5, -1, { life: 1.6, up: 2.2, gravity: 3 });
    burst(SHOW.ribbon.x, 1.4, (SHOW.ribbon.z0 + SHOW.ribbon.z1) / 2);
    for (let k = 0; k < 4; k++) {
      burst(21.5, 3.6, -30 + k * 2.6);
      burst(SHOW.cx - 2 + k * 1.4, 4, SHOW.cz - 1 + (k % 2) * 2);
      if (k === 1) ctx.sfx.bling();
      await ctx.seq.wait(0.7);
    }
    // Lala swims up to the plaza side of the pool and says hello.
    this.showPool.greet(true);
    await ctx.seq.wait(0.8);
    await ctx.dialog.say(
      { id: 'bab13_ribbon_4', speaker: 'lumba', text: 'Cit cit! Halo, {nama}! Aku Lumba-Lumba Lala. Ayo berenang dan melompat bersamaku!' },
      { lockControls: true },
    );
    await ctx.dialog.say(
      { id: 'bab13_ribbon_5', speaker: 'nino', text: 'Hore, wahananya dibuka! Berenanglah lewati cincin, lalu lompat tinggi lewat lingkaran besar, {nama}!' },
      { lockControls: true },
    );
    this.showPool.greet(false);
    ctx.save.markChapterDone('bab13-ribbon');
    this.ceremony = 'off';
    this.publish();
    await ctx.seq.wait(0.3);
    ctx.game.setControlsEnabled(true);
    void startDolphinShow(ctx.game, true);
  }

  private async intro(): Promise<void> {
    const ctx = this.ctx;
    this.busy = true;
    this.aara.emote('wave', 2.6);
    await ctx.dialog.say(
      { id: 'bab12_zoo_1', speaker: 'aara', text: 'Selamat datang di Kebun Binatang Botanica, {nama}! Lihat, semua sahabat kita ada di sini!' },
      { lockControls: true },
    );
    await ctx.dialog.say(
      { id: 'bab12_zoo_2', speaker: 'nino', text: 'Sapa setiap sahabat, lalu beri makanan sehat yang cocok untuknya. Kalau semua sudah, kita mulai Pesta Sahabat!' },
      { lockControls: true },
    );
    await ctx.dialog.say(
      { id: 'bab12_zoo_3', speaker: 'aara', text: 'Ada juga tiga Pos Tantangan Pintar di taman. Coba jawab pertanyaannya, ya!' },
      { lockControls: true },
    );
    ctx.save.setBab12({ step: 'play' });
    this.busy = false;
    this.refreshProgress();
  }

  private readonly allAtParty = (): boolean => {
    for (let i = 0; i < this.friends.length; i++) if (!this.friends[i].atParty) return false;
    return true;
  };

  private allDone(): boolean {
    return this.greet === ALL && this.feed === ALL;
  }

  private refreshProgress(): void {
    const g = this.storyOn ? bits(this.greet) : FRIENDS.length;
    const f = this.storyOn ? bits(this.feed) : FRIENDS.length;
    this.ui.setProgress(g, f, FRIENDS.length, true);
    this.publish();
  }

  private publish(): void {
    const info = this.ctx.game.debugInfo;
    info.zooGreeted = bits(this.greet);
    info.zooFed = bits(this.feed);
    info.zooQuiz = bits(this.quiz);
    info.zooParty = this.party;
    info.zooBusy = this.busy;
    info.zooCard = this.ui?.cardOpen ?? false;
    info.zooFriends = FRIENDS.length;
    info.zooCeremony = this.ceremony;
    info.zooRibbon = this.showPool?.ribbonCut ?? false;
  }

  private burstHearts(f: ZooFriend, n = 5): void {
    const p = f.headWorld(this.tmp);
    this.hearts.burst(p.x, p.y, p.z, n);
    this.ctx.fx.sparkles.burst(p.x, p.y - 0.4, p.z, 12, 2.0, f.def.color, { life: 0.8, up: 2, gravity: 2 });
  }

  /** Greet a friend, and offer the snack card until it is fed. */
  private meetFriend(i: number): void {
    if (this.busy || this.party === 'running') return;
    this.busy = true;
    const ctx = this.ctx;
    const friend = this.friends[i];
    const def = friend.def;
    const bit = 1 << i;
    ctx.seq.run(async () => {
      this.publish();
      if (!(this.greet & bit)) {
        friend.cheer(2.4);
        this.burstHearts(friend, 6);
        ctx.sfx.bling();
        await ctx.dialog.say({ id: `bab12_greet_${def.id}`, speaker: def.speaker, text: def.greet }, { lockControls: true });
        this.greet |= bit;
        ctx.save.setBab12({ greet: this.greet });
        this.refreshProgress();
      }
      if (!(this.feed & bit)) {
        ctx.game.setControlsEnabled(false);
        this.publish();
        const ok = await this.ui.choose(def);
        ctx.game.setControlsEnabled(true);
        if (ok) {
          friend.cheer(3);
          friend.eat(2.6);
          this.burstHearts(friend, 8);
          ctx.sfx.coin();
          this.feed |= bit;
          ctx.save.setBab12({ feed: this.feed });
          ctx.save.addCoins(1);
          this.refreshProgress();
          await ctx.dialog.say({ id: `bab12_thanks_${def.id}`, speaker: def.speaker, text: def.thanks }, { lockControls: true });
          if (bits(this.feed) === 4 && this.storyOn) {
            await ctx.dialog.say({ id: 'bab12_half', speaker: 'nino', text: 'Hebat! Sudah separuh sahabat yang kita beri makanan!' }, { lockControls: true });
          }
        }
      } else if (this.greet & bit) {
        friend.cheer(2);
        this.burstHearts(friend, 4);
        ctx.sfx.pop();
        await ctx.dialog.say({ id: `bab12_again_${def.id}`, speaker: def.speaker, text: 'Senang bertemu lagi, teman! Ayo bermain di taman!' }, { lockControls: true });
      }
      this.busy = false;
      this.publish();
      if (this.storyOn && this.party === 'idle' && this.allDone()) await this.runParty();
    });
  }

  private runStation(i: number): void {
    if (this.busy || this.party === 'running') return;
    this.busy = true;
    const ctx = this.ctx;
    const s = STATIONS[i];
    ctx.seq.run(async () => {
      this.publish();
      this.aara.emote('wave', 2);
      await ctx.dialog.say({ id: s.line.id, speaker: 'aara', text: s.line.text }, { lockControls: true });
      const res = await ctx.quiz.run({ category: s.category, count: 3, reason: 'story', promptSpeaker: 'aara' });
      if (res.completed) {
        this.quiz |= 1 << i;
        ctx.save.setBab12({ quiz: this.quiz });
        ctx.fx.sparkles.burst(s.x, 2.4, s.z, 22, 3, -1, { life: 1.2, up: 1.5, gravity: 3 });
      }
      this.busy = false;
      this.publish();
    });
  }

  /** Pesta Sahabat: every friend walks to the plaza, confetti, the big title, the chapter is saved, then the way home. */
  private async runParty(): Promise<void> {
    const ctx = this.ctx;
    this.party = 'running';
    this.busy = true;
    this.publish();
    ctx.objectives.clear();
    ctx.audio.music.setScene('berubah');
    await ctx.dialog.say(
      { id: 'bab12_party_1', speaker: 'aara', text: 'Semua sahabat sudah kita sapa dan kenyang! Waktunya Pesta Sahabat, {nama}!' },
      { lockControls: true },
    );
    ctx.game.setControlsEnabled(false);
    ctx.player.placeAt(PARTY_PLAYER.x, 0, PARTY_PLAYER.z, Math.PI);
    ctx.cameraRig.snapBehind(Math.PI);
    this.aara.place(-2.4, PARTY_PLAYER.z - 0.4, 0);
    this.nino.placeAt(2.4, PARTY_PLAYER.z - 0.4);
    ctx.fx.sparkles.burst(0, 1.5, PARTY_PLAYER.z, 40, 4, -1, { life: 1.2, up: 1.5, gravity: 3 });
    for (const f of this.friends) {
      f.setParty(true);
      f.cheer(1.2);
    }
    await ctx.seq.waitUntil(this.allAtParty);
    this.aara.emote('cheer', 7);
    this.nino.emote('cheer', 7);
    ctx.player.emote('cheer', 7);
    ctx.sfx.fanfare();
    for (const f of this.friends) f.cheer(8);
    this.ui.showTitle(true);
    for (let k = 0; k < 6; k++) {
      for (const f of this.friends) {
        const p = f.headWorld(this.tmp);
        ctx.fx.sparkles.burst(p.x, p.y + 0.6, p.z, 18, 4, -1, { life: 1.5, up: 1.2, gravity: 3 });
        if (k % 2 === 0) this.hearts.burst(p.x, p.y, p.z, 2);
      }
      ctx.fx.sparkles.burst(0, 3.2, PARTY_PLAYER.z, 30, 5, -1, { life: 1.6, up: 1, gravity: 3 });
      if (k === 2) ctx.sfx.bling();
      await ctx.seq.wait(0.9);
    }
    await ctx.seq.wait(0.8);
    this.ui.showTitle(false);
    // The chapter is done: save it, the friends walk home, the way back to the city opens.
    ctx.save.markChapterDone('bab12');
    ctx.save.setBab12({ step: 'play', greet: ALL, feed: ALL });
    this.storyOn = false;
    this.party = 'done';
    this.refreshProgress();
    ctx.game.setControlsEnabled(true);
    await ctx.dialog.say(
      { id: 'bab12_party_2', speaker: 'nino', text: 'Hore! Kota Botanica dan semua sahabat hewan sekarang hidup rukun. Terima kasih, {nama}, kamu pahlawan yang baik hati!' },
      { lockControls: true },
    );
    await ctx.dialog.say({ id: 'bab12_party_3', speaker: 'glen', text: 'Aku senang sekali punya banyak sahabat!' }, { lockControls: true });
    for (const f of this.friends) f.setParty(false);
    this.busy = false;
    await this.outro();
  }

  /** After the party: Nino points to the gate home (also after a reload before the way home was shown). */
  private async outro(): Promise<void> {
    const ctx = this.ctx;
    this.busy = true;
    const gateTarget = new THREE.Vector3(GATE.x, 0.8, GATE.z - 1.6);
    ctx.objectives.set(gateTarget);
    this.showReturnGuide('🏙️ Pesta selesai! Jalan ke Gerbang KOTA BOTANICA di depanmu untuk pulang!');
    await ctx.dialog.say(
      { id: 'bab12_outro_1', speaker: 'nino', text: 'Perjalanan Part 2 selesai, {nama}! Kamu boleh bermain di taman sesukamu. Kalau mau pulang, lewat gerbang biru di dekat pintu masuk!' },
      { lockControls: true },
    );
    await ctx.dialog.say(
      { id: 'bab12_outro_2', speaker: 'aara', text: 'Sampai jumpa di petualangan berikutnya, {nama}! Semua sahabat akan selalu menunggumu di sini!' },
      { lockControls: true },
    );
    ctx.save.markChapterDone('bab12-outro');
    this.busy = false;
    this.publish();
  }

  // ---- Test hooks -------------------------------------------------------------------------------------------------------------

  private exposeTestHooks(ctx: LevelContext): void {
    const w = window as unknown as { __SG_TEST?: boolean; __zoo?: unknown };
    if (w.__SG_TEST !== true) return;
    w.__zoo = {
      /** Same as walking up to friend i and pressing the talk button. */
      interact: (i: number) => this.meetFriend(i),
      station: (i: number) => this.runStation(i),
      friends: () => FRIENDS.map((f, i) => ({ id: f.id, name: f.name, i, spot: f.spot, x: this.friends[i].group.position.x, y: this.friends[i].group.position.y, z: this.friends[i].group.position.z })),
      stations: () => STATIONS.map((s) => ({ category: s.category, x: s.x, z: s.z, yaw: s.yaw })),
      state: () => ({ greet: bits(this.greet), feed: bits(this.feed), quiz: bits(this.quiz), party: this.party, busy: this.busy, story: this.storyOn, card: this.ui.cardOpen, correct: this.ui.correctIndex }),
      pick: (i: number) => this.ui.pick(i),
      swim: () => ({ swimming: this.swim.swimming, climbing: this.swim.climbing, x: this.swim.sx, y: this.swim.sy, z: this.swim.sz, yaw: this.swim.yaw, entered: this.swim.entered, exited: this.swim.exited, k: ctx.game.debugInfo.swim, shark: { x: this.shark?.x ?? 0, z: this.shark?.z ?? 0, swimming: this.shark?.swimming ?? false, escort: this.shark?.escort.on ?? false, attend: this.shark?.attend ?? false } }),
      forceDive: (v: boolean | null) => { this.swim.forced = v; },
      swimWarp: (x: number, y: number, z: number) => this.swim.warp(x, y, z),
      game: (id: 'bola' | 'renang' | 'bulu') => this.games.start(id),
      gameInfo: () => this.games.info(),
      gameEnd: (again: boolean) => this.games.pressEnd(again),
      gameAbort: () => this.games.abort(),
      save: () => ctx.save.data.bab12,
      show: () => ({ ceremony: this.ceremony, ...this.showPool.info(), crowd: this.audience.count, crowdDrawn: this.audience.drawn, crowdShown: this.crowd.shown, cheering: this.audience.cheering, busy: this.busy }),
      /** Same as walking up to the ribbon (or the pad) and pressing the action button. */
      showSpot: () => this.onShowSpot(),
    };
  }

  fixedUpdate(dt: number): void {
    this.swim.fixedUpdate(dt);
  }

  // ---- Frame ---------------------------------------------------------------------------------------------------------------

  update(dt: number): void {
    this.time += dt;
    const p = this.ctx.player.visualPosition;
    if (this.follower) this.follower.follow(p);
    else {
      this.sun.position.copy(p).add(this.sunOffset);
      this.sun.target.position.copy(p);
    }
    if (this.waterMap) {
      this.waterMap.offset.y = (this.time * 0.05) % 1;
      this.waterMap.offset.x = Math.sin(this.time * 0.4) * 0.04;
    }
    if (this.waterBump) this.waterBump.offset.y = (this.time * 0.08) % 1;
    this.polish?.update(dt);

    const shark = this.shark;
    if (shark) {
      const dx = p.x - DOCK_END.x;
      const dz = p.z - DOCK_END.z;
      shark.attend = this.party !== 'running' && !this.swim.swimming && dx * dx + dz * dz < 64;
      shark.escort.on = this.swim.swimming && this.party !== 'running';
      shark.escort.x = this.swim.sx;
      shark.escort.z = this.swim.sz;
      shark.escort.yaw = this.swim.yaw;
    }
    // The animals look at the child when it is near.
    for (let i = 0; i < this.friends.length; i++) {
      const f = this.friends[i];
      const near = Math.hypot(f.x - p.x, f.z - p.z) < 9;
      f.watch(p.x, p.z, near);
    }
    for (let i = 0; i < this.friends.length; i++) this.friends[i].update(dt);
    if (this.ring && shark) {
      // Ripples under the shark while it is in the water.
      const inPond = shark.atHome;
      this.ring.visible = inPond;
      if (inPond) {
        this.ring.position.set(shark.group.position.x, 0.09, shark.group.position.z);
        const k = 1 + 0.18 * Math.sin(this.time * 3);
        this.ring.scale.set(k, 1, k);
      }
    }
    this.swim.update(dt);
    this.showPool.update(dt, p.x, p.z);
    this.crowd.begin();
    const cam = this.ctx.cameraRig.camera;
    cam.getWorldDirection(this.tmp);
    this.audience.setView(cam.position.x, cam.position.z, this.tmp.x, this.tmp.z, 70);
    this.audience.update(dt);
    this.crowd.end();
    this.games.update(dt);
    this.hearts.update(dt);
    this.aara.update(dt);
    this.nino.update(dt);
    this.atmo.update(dt, p.x, p.y, p.z);
    if (this.gateRing) {
      const k = 1 + 0.07 * Math.sin(this.time * 3.4);
      this.gateRing.scale.set(k, 1, k);
    }
  }

  dispose(): void {}
}
