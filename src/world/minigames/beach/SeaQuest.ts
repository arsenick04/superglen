import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Quality } from '../../../core/Quality';
import type { LevelContext } from '../../Level';
import { box, cone, cyl, merge, sph, type Part } from '../../kota/ColorMesh';
import { personGeo } from '../../kota/CityPeople';
import { Clip, Crowd, bottomColorIndex, crowdColor, drawPose, newPose, packLook, skinColorIndex, stepPose } from '../../kota/Crowd';
import { REEFS } from './SeaFloor';
import { mulberry, seabedY } from './SeaShared';

type Disposables = { dispose(): void }[];

/** Coins that can still be found under water in this page session (all visits together): the sea is not a coin farm. */
const SESSION_TRAIL_CAP = 80;
let trailCoinsTaken = 0;
/** Rewards paid in this session (the first is the biggest). */
let huntRewards = 0;

export const HUNT_COUNT = 5;
const HUNT_REWARD_FIRST = 10;
const HUNT_REWARD_AGAIN = 5;
const COIN_R = 1.05;
const ITEM_R = 1.35;
const RING_R = 1.15;

/** Pak Joko stands at the beginning of the pier (feet y of the deck = 0.34). */
/** Same look as the city resident 'joko' (CityPlaces: shirt 0xf0a020, hair 0x222222; body variant 1 of Crowd.VARIANTS). */
const JOKO_ID_HASH = [...'joko'].reduce((t, c) => (t * 31 + c.charCodeAt(0)) >>> 0, 7);
const JOKO_VARIANT = 1;
const JOKO_SCALE = 0.98;
const JOKO = { x: -2.0, y: 0.34, z: -1.2, yaw: 0.4 };

export type HuntPhase = 'idle' | 'active' | 'ready';

interface Item {
  x: number;
  y: number;
  z: number;
  kind: number;
  taken: boolean;
}

/** The five lost things. Models are tiny coloured primitives merged into one geometry each (about 0.5 m). */
function itemGeo(kind: number): THREE.BufferGeometry {
  const ring = (r: number, t: number): THREE.BufferGeometry => new THREE.TorusGeometry(r, t, 6, 14);
  const parts: Part[] = [];
  switch (kind) {
    case 0: // topi (a straw sun hat)
      parts.push(
        { g: cyl(0.34, 0.34, 0.04, 14), c: 0xf2c14e, p: [0, 0.02, 0] },
        { g: sph(0.2, 12, 8), c: 0xf6d36b, p: [0, 0.07, 0], s: [1, 0.8, 1] },
        { g: cyl(0.205, 0.205, 0.07, 12), c: 0xe8453c, p: [0, 0.09, 0] },
      );
      break;
    case 1: // kacamata renang (swimming goggles)
      parts.push(
        { g: ring(0.13, 0.04), c: 0x2d6cdf, p: [-0.17, 0.14, 0] },
        { g: ring(0.13, 0.04), c: 0x2d6cdf, p: [0.17, 0.14, 0] },
        { g: sph(0.11, 8, 6), c: 0x9fe3ff, p: [-0.17, 0.14, 0], s: [1, 1, 0.3] },
        { g: sph(0.11, 8, 6), c: 0x9fe3ff, p: [0.17, 0.14, 0], s: [1, 1, 0.3] },
        { g: cyl(0.03, 0.03, 0.14, 5), c: 0x2d6cdf, p: [0, 0.14, 0], r: [0, 0, Math.PI / 2] },
        { g: new THREE.TorusGeometry(0.3, 0.025, 5, 16, Math.PI), c: 0xff6b6b, p: [0, 0.14, -0.02], r: [0, 0, Math.PI] },
      );
      break;
    case 2: // bola (a beach ball)
      parts.push(
        { g: sph(0.26, 12, 9), c: 0xe8453c },
        { g: cyl(0.262, 0.262, 0.1, 12), c: 0xffffff, r: [Math.PI / 2, 0, 0] },
        { g: cyl(0.262, 0.262, 0.1, 12), c: 0x4dabf7, r: [0, 0, Math.PI / 2] },
        { g: sph(0.07, 6, 4), c: 0xffd23f, p: [0, 0.26, 0] },
      );
      break;
    case 3: // mainan bebek (rubber duck)
      parts.push(
        { g: sph(0.22, 10, 8), c: 0xffd23f, p: [0, 0.2, 0], s: [1, 0.85, 1.2] },
        { g: sph(0.14, 10, 8), c: 0xffd23f, p: [0, 0.42, 0.14] },
        { g: box(0.12, 0.04, 0.12), c: 0xff8c42, p: [0, 0.4, 0.29] },
        { g: sph(0.03, 5, 4), c: 0x222222, p: [-0.07, 0.46, 0.22] },
        { g: sph(0.03, 5, 4), c: 0x222222, p: [0.07, 0.46, 0.22] },
        { g: cone(0.08, 0.14, 5), c: 0xffd23f, p: [0, 0.26, -0.26], r: [-1.9, 0, 0] },
      );
      break;
    default: // kunci (a big golden key)
      parts.push(
        { g: ring(0.14, 0.05), c: 0xffc933, p: [0, 0.34, 0] },
        { g: box(0.08, 0.5, 0.07), c: 0xffc933, p: [0, 0.0, 0] },
        { g: box(0.2, 0.07, 0.07), c: 0xffc933, p: [0.1, -0.16, 0] },
        { g: box(0.14, 0.07, 0.07), c: 0xffc933, p: [0.07, -0.04, 0] },
      );
  }
  return merge(parts);
}

/** Pak Joko: the person model of the city (Bu Sari / Pak Joko family) with a straw hat. */
function jokoGeo(): THREE.BufferGeometry {
  const person = personGeo(0x4dabf7, 0x1f1a18);
  const hat = merge([
    { g: cyl(0.36, 0.36, 0.04, 16), c: 0xf2c14e, p: [0, 1.4, 0] },
    { g: sph(0.22, 12, 8), c: 0xf6d36b, p: [0, 1.43, 0], s: [1, 0.85, 1] },
    { g: cyl(0.225, 0.225, 0.06, 12), c: 0xe8453c, p: [0, 1.42, 0] },
  ]);
  const g = mergeGeometries([person, hat], false);
  person.dispose();
  hat.dispose();
  if (!g) throw new Error('SeaQuest: joko merge failed');
  return g;
}

function beamTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 128;
  const g = c.getContext('2d')!;
  const v = g.createLinearGradient(0, 128, 0, 0);
  v.addColorStop(0, 'rgba(255,255,255,0.95)');
  v.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  v.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = v;
  g.fillRect(0, 0, 32, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface SeaQuestDeps {
  disposables: Disposables;
  /** Parent of the pill (the dive root, which is only visible while swimming, is NOT it: the pill is on the level UI). */
  ui: HTMLElement;
  isBusy: () => boolean;
  /** Is the player in swim mode right now (talking is for the pier). */
  isSwimming: () => boolean;
  /** Put the level's own objective marker back (the hunt borrows it for "bring them to Pak Joko"). */
  restoreObjective: () => void;
}

/**
 * Under-water coins and the little mission "Harta Karun Warga".
 *  - A trail of coins along the reef and a trail of bubble rings (one coin each). Per visit they are back; in one page session at most
 *    SESSION_TRAIL_CAP of them pay out and a later visit shows fewer, so the sea is not a coin farm.
 *  - Pak Joko on the pier asks for five lost things (topi, kacamata renang, bola, bebek karet, kunci) that glint on the sea floor with a soft
 *    beam of light. Find them, bring them to Pak Joko, get coins and a cheer. Replayable: the things land in other places every time.
 */
export class SeaQuest {
  phase: HuntPhase = 'idle';
  found = 0;
  coinsTaken = 0;
  ringsTaken = 0;
  readonly coinTotal: number;
  readonly items: Item[] = [];

  private readonly ctx: LevelContext;
  private readonly deps: SeaQuestDeps;
  private readonly coins: THREE.InstancedMesh;
  private readonly coinAt: { x: number; y: number; z: number; taken: boolean }[] = [];
  private readonly rings: THREE.InstancedMesh;
  private readonly ringAt: { x: number; y: number; z: number; yaw: number; taken: boolean; pop: number }[] = [];
  private readonly d = new THREE.Object3D();
  /** Coded fallback figure: only when the animated resident models did not load. */
  private readonly joko: THREE.Mesh | null = null;
  private readonly crowd: Crowd;
  private readonly jokoPose = newPose(0.3);
  private jokoYaw = JOKO.yaw;
  private readonly jokoLook = packLook(skinColorIndex(JOKO_ID_HASH >> 3), crowdColor(0xf0a020), bottomColorIndex(JOKO_ID_HASH >> 5), crowdColor(0x222222));
  private readonly mark: THREE.Mesh;
  private readonly itemGeos: THREE.BufferGeometry[] = [];
  private itemMeshes: THREE.Mesh[] = [];
  private readonly itemMat: THREE.MeshStandardMaterial;
  private readonly beams: THREE.InstancedMesh;
  private readonly halos: THREE.InstancedMesh;
  private readonly pill: HTMLDivElement;
  private readonly pillTxt: HTMLSpanElement;
  private readonly dots: HTMLElement[] = [];
  private cheerT = 0;
  private glintT = 0;
  private talking = false;
  private t = 0;
  private readonly allowedCoins: number;

  constructor(ctx: LevelContext, deps: SeaQuestDeps) {
    this.ctx = ctx;
    this.deps = deps;
    const track = <T extends { dispose(): void }>(x: T): T => {
      deps.disposables.push(x);
      return x;
    };

    // ---- coin trails + bubble rings ----------------------------------------------------------------------------------------
    const lowTier = Quality.tier === 'low' || Quality.tier === 'tv';
    const trailA: [number, number][] = [[-6.5, -6], [-9, -10], [-10.5, -15], [-12, -20.5], [-8.5, -26.5], [-6, -31.5], [-2.5, -36]];
    const trailB: [number, number][] = [[6.5, -6], [9.5, -11], [8.5, -17], [5.5, -22.5], [9, -26.5], [12.5, -28.5], [10.5, -34], [8.5, -38.5]];
    const pts: { x: number; y: number; z: number }[] = [];
    for (const trail of [trailA, trailB]) {
      const curve = new THREE.CatmullRomCurve3(trail.map(([x, z]) => new THREE.Vector3(x, Math.min(-1.2, Math.max(-5, seabedY(x, z) + 1.8)), z)));
      const n = Math.max(6, Math.round(curve.getLength() / (lowTier ? 2.8 : 2.2)));
      for (const p of curve.getSpacedPoints(n)) pts.push({ x: p.x, y: p.y, z: p.z });
    }
    // A cap on what a session can take from the sea: later visits get fewer coins (never none).
    this.allowedCoins = Math.max(10, Math.min(pts.length, SESSION_TRAIL_CAP - trailCoinsTaken));
    const shown = pts.length > this.allowedCoins ? subsample(pts, this.allowedCoins) : pts;
    for (const p of shown) this.coinAt.push({ ...p, taken: false });
    this.coinTotal = this.coinAt.length;
    const coinGeo = track(new THREE.CylinderGeometry(0.34, 0.34, 0.07, 16));
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = track(new THREE.MeshStandardMaterial({ color: 0xffc933, emissive: 0xd68a00, emissiveIntensity: 1.0, metalness: 0.4, roughness: 0.3, fog: false }));
    this.coins = new THREE.InstancedMesh(coinGeo, coinMat, Math.max(1, this.coinTotal));
    this.coins.frustumCulled = false;
    ctx.root.add(this.coins);

    const ringGeo = track(new THREE.TorusGeometry(RING_R, 0.09, 8, 24));
    const ringMat = track(new THREE.MeshStandardMaterial({ color: 0x9ff4ff, emissive: 0x2fc7e8, emissiveIntensity: 0.9, transparent: true, opacity: 0.8, roughness: 0.2, fog: false }));
    const ringSpots: [number, number, number][] = [[0, -15.5, -2.0], [-3, -20, -2.7], [2, -24.5, -3.3], [-1, -29, -3.1], [3.5, -33.5, -3.7], [0, -38, -3.3]];
    ringSpots.forEach(([x, z, y], i) => {
      const nx = ringSpots[Math.min(ringSpots.length - 1, i + 1)];
      const px = ringSpots[Math.max(0, i - 1)];
      const yaw = Math.atan2(nx[0] - px[0], nx[1] - px[1]);
      this.ringAt.push({ x, y, z, yaw, taken: false, pop: 0 });
    });
    this.rings = new THREE.InstancedMesh(ringGeo, ringMat, this.ringAt.length);
    this.rings.frustumCulled = false;
    ctx.root.add(this.rings);

    // ---- Pak Joko -----------------------------------------------------------------------------------------------------------
    // The same animated resident as in Kota Botanica (variant, colours and look derived from the id exactly like CityPeople).
    this.crowd = new Crowd(ctx.root);
    ctx.onDispose(() => this.crowd.dispose());
    if (!this.crowd.ready) {
      const jGeo = track(jokoGeo());
      const jMat = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
      const fb = new THREE.Mesh(jGeo, jMat);
      fb.position.set(JOKO.x, JOKO.y, JOKO.z);
      fb.rotation.y = JOKO.yaw;
      fb.castShadow = Quality.shadows;
      ctx.root.add(fb);
      this.joko = fb;
    }
    // A floating gold "!" over his head while there is something to do.
    const exGeo = track(
      merge([
        { g: new THREE.CapsuleGeometry(0.09, 0.22, 3, 8), c: 0xffd23f, p: [0, 0.2, 0] },
        { g: sph(0.1, 8, 6), c: 0xffd23f, p: [0, -0.12, 0] },
      ]),
    );
    this.mark = new THREE.Mesh(exGeo, track(new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0x805a00, emissiveIntensity: 0.7, roughness: 0.4 })));
    this.mark.position.set(JOKO.x, JOKO.y + 2.15, JOKO.z);
    ctx.root.add(this.mark);

    ctx.interactions.add({
      position: new THREE.Vector3(JOKO.x, JOKO.y + 0.6, JOKO.z),
      radius: 2.3,
      icon: 'talk',
      promptHeight: 1.3,
      enabled: () => !this.deps.isBusy() && !this.deps.isSwimming() && !this.talking,
      onInteract: () => this.talk(),
    });

    // ---- the lost things, their beams of light ------------------------------------------------------------------------------
    for (let k = 0; k < HUNT_COUNT; k++) this.itemGeos.push(track(itemGeo(k)));
    this.itemMat = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.1, emissive: 0x38485c, emissiveIntensity: 0.6 }));
    const beamGeo = track(new THREE.CylinderGeometry(0.1, 0.34, 1, 12, 1, true));
    beamGeo.translate(0, 0.5, 0);
    const beamMat = track(
      new THREE.MeshBasicMaterial({ map: track(beamTexture()), color: 0xffd45a, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.beams = new THREE.InstancedMesh(beamGeo, beamMat, HUNT_COUNT);
    this.beams.frustumCulled = false;
    this.beams.renderOrder = 2;
    this.beams.visible = false;
    const haloGeo = track(new THREE.SphereGeometry(0.6, 12, 9));
    const haloMat = track(new THREE.MeshBasicMaterial({ color: 0xfff2a8, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.halos = new THREE.InstancedMesh(haloGeo, haloMat, HUNT_COUNT);
    this.halos.frustumCulled = false;
    this.halos.renderOrder = 2;
    this.halos.visible = false;
    ctx.root.add(this.beams, this.halos);

    // ---- tracker pill ---------------------------------------------------------------------------------------------------------
    const pill = document.createElement('div');
    pill.className = 'sg-hunt-pill';
    pill.innerHTML = '<span class="sg-hunt-txt"></span><span class="sg-hunt-dots">' + '<i></i>'.repeat(HUNT_COUNT) + '</span>';
    ctx.ui.appendChild(pill);
    this.pill = pill;
    this.pillTxt = pill.querySelector('.sg-hunt-txt') as HTMLSpanElement;
    pill.querySelectorAll('i').forEach((e) => this.dots.push(e as HTMLElement));
    ctx.onDispose(() => {
      this.pill.remove();
      this.itemMeshes.forEach((m) => m.removeFromParent());
    });
    this.updateTransforms(0);
  }

  // ------------------------------------------------------------------------------------------------------------------------------
  // Talking to Pak Joko
  // ------------------------------------------------------------------------------------------------------------------------------
  private talk(): void {
    if (this.talking || this.deps.isBusy()) return;
    this.talking = true;
    const ctx = this.ctx;
    const joko = (id: string, text: string) => ctx.dialog.say({ id, speaker: 'res_joko', text }, { lockControls: true });
    ctx.seq.run(async () => {
      try {
        if (this.phase === 'idle') {
          if (huntRewards > 0) await joko('pantai_harta_again', 'Ada barang yang jatuh lagi ke laut! Tolong carikan lagi, ya?');
          else await joko('pantai_harta_1', 'Halo, {nama}! Barang-barang kami jatuh ke laut. Tolong carikan, ya?');
          await joko('pantai_harta_2', 'Cari 5 barang yang berkilau di dasar laut! Selam ke bawah dan ikuti cahayanya!');
          this.startHunt();
        } else if (this.phase === 'active') {
          await joko('pantai_harta_remind', 'Ikuti cahaya yang berkilau di dalam laut, ya!');
        } else {
          this.cheerT = 2.6;
          ctx.sfx.fanfare();
          ctx.synth.cheer();
          await joko('pantai_harta_done_1', 'Horeee! Semua barang sudah kembali! Terima kasih, {nama}!');
          this.reward();
          await joko('pantai_harta_done_2', 'Ini hadiah koin untukmu!');
          this.phase = 'idle';
          this.found = 0;
          this.clearItems();
          this.refreshPill();
          this.deps.restoreObjective();
        }
      } finally {
        this.talking = false;
      }
    });
  }

  private reward(): void {
    const ctx = this.ctx;
    const n = huntRewards === 0 ? HUNT_REWARD_FIRST : HUNT_REWARD_AGAIN;
    huntRewards++;
    ctx.save.addCoins(n);
    ctx.quiz.coinsChanged();
    ctx.sfx.coinDone();
    ctx.fx.sparkles.burst(JOKO.x, JOKO.y + 1.4, JOKO.z, 36, 3.2, 0xffd23f, { life: 1.0, up: 3, gravity: 3 });
    this.rewardCoins = n;
  }
  rewardCoins = 0;

  // ------------------------------------------------------------------------------------------------------------------------------
  // The hunt
  // ------------------------------------------------------------------------------------------------------------------------------
  /** Pick 5 spots in open sand (not on a reef), well apart, and drop the things there. Different places every time. */
  startHunt(): void {
    this.clearItems();
    const cand: [number, number][] = [];
    for (let x = -15; x <= 15; x += 1.5) {
      for (let z = -6; z >= -40; z -= 1.5) {
        const depth = -seabedY(x, z);
        if (depth < 1.4 || depth > 8.2) continue;
        if (Math.abs(x) < 4.2 && z > -13.5) continue; // under the pier
        if (!REEFS.every(([rx, rz, rr]) => Math.hypot(x - rx, z - rz) > rr + 0.9)) continue;
        cand.push([x, z]);
      }
    }
    const rnd = mulberry((Math.random() * 1e9) >>> 0);
    const chosen: [number, number][] = [];
    for (const sep of [8, 6, 4, 2.5]) {
      for (let tries = 0; tries < 300 && chosen.length < HUNT_COUNT && cand.length > 0; tries++) {
        const c = cand[(rnd() * cand.length) | 0];
        if (chosen.every((o) => Math.hypot(o[0] - c[0], o[1] - c[1]) > sep)) chosen.push(c);
      }
    }
    while (chosen.length < HUNT_COUNT) chosen.push([(chosen.length - 2) * 5, -8 - chosen.length]); // safety net, should not happen
    const kinds = [0, 1, 2, 3, 4];
    for (let i = kinds.length - 1; i > 0; i--) {
      const j = (rnd() * (i + 1)) | 0;
      [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
    }
    this.items.length = 0;
    chosen.forEach(([x, z], i) => this.items.push({ x, z, y: seabedY(x, z) + 0.26, kind: kinds[i], taken: false }));
    this.itemMeshes = this.items.map((it) => {
      const m = new THREE.Mesh(this.itemGeos[it.kind], this.itemMat);
      m.position.set(it.x, it.y, it.z);
      m.rotation.y = rnd() * 6.28;
      m.scale.setScalar(1.7);
      m.frustumCulled = false;
      this.ctx.root.add(m);
      return m;
    });
    this.found = 0;
    this.phase = 'active';
    this.beams.visible = this.halos.visible = true;
    this.refreshPill();
    this.updateTransforms(this.t);
  }

  private clearItems(): void {
    for (const m of this.itemMeshes) m.removeFromParent();
    this.itemMeshes = [];
    this.items.length = 0;
    this.beams.visible = this.halos.visible = false;
  }

  private refreshPill(): void {
    const on = this.phase !== 'idle';
    this.pill.classList.toggle('on', on);
    this.pill.classList.toggle('done', this.phase === 'ready');
    this.pillTxt.textContent = `Barang ditemukan ${this.found}/${HUNT_COUNT}`;
    this.dots.forEach((e, i) => e.classList.toggle('on', i < this.found));
  }

  /** Positions of the coins still there (tests). */
  coinPositions(): { x: number; y: number; z: number }[] {
    return this.coinAt.filter((c) => !c.taken).map((c) => ({ x: c.x, y: c.y, z: c.z }));
  }

  /** Called every simulation step while the child swims (x, y, z = swimmer body). Takes coins, rings and the lost things in reach. */
  collect(x: number, y: number, z: number): void {
    const ctx = this.ctx;
    const fx = ctx.fx.sparkles;
    const cy = y + 0.2;
    for (let i = 0; i < this.coinAt.length; i++) {
      const c = this.coinAt[i];
      if (c.taken) continue;
      const dx = c.x - x;
      const dy = c.y - cy;
      const dz = c.z - z;
      if (dx * dx + dy * dy + dz * dz < COIN_R * COIN_R) {
        c.taken = true;
        this.coinsTaken++;
        trailCoinsTaken++;
        ctx.save.addCoins(1);
        ctx.quiz.coinsChanged();
        ctx.sfx.coin();
        fx.burst(c.x, c.y, c.z, 8, 1.4, 0xffd23f, { life: 0.5, up: 1.2, gravity: -0.4 });
      }
    }
    for (const r of this.ringAt) {
      if (r.taken) continue;
      const dx = r.x - x;
      const dy = r.y - cy;
      const dz = r.z - z;
      if (dx * dx + dy * dy + dz * dz < RING_R * RING_R) {
        r.taken = true;
        r.pop = 0.001;
        this.ringsTaken++;
        trailCoinsTaken++;
        ctx.save.addCoins(1);
        ctx.quiz.coinsChanged();
        ctx.sfx.coin();
        fx.burst(r.x, r.y, r.z, 18, 2.2, 0xbdf3ff, { life: 0.8, up: 0.8, gravity: -0.6 });
      }
    }
    if (this.phase === 'active') {
      for (const it of this.items) {
        if (it.taken) continue;
        const dx = it.x - x;
        const dy = it.y - cy;
        const dz = it.z - z;
        if (dx * dx + dz * dz < ITEM_R * ITEM_R && Math.abs(dy) < 1.7) {
          it.taken = true;
          this.found++;
          ctx.sfx.sparkle();
          ctx.sfx.coin();
          fx.burst(it.x, it.y + 0.3, it.z, 22, 2.0, 0xfff2a8, { life: 0.8, up: 1.6, gravity: -0.8 });
          if (this.found >= HUNT_COUNT) {
            this.phase = 'ready';
            ctx.sfx.coinDone();
            ctx.objectives.set(new THREE.Vector3(JOKO.x, JOKO.y + 0.6, JOKO.z));
          }
          this.refreshPill();
        }
      }
    }
  }

  // ------------------------------------------------------------------------------------------------------------------------------
  // Frame update
  // ------------------------------------------------------------------------------------------------------------------------------
  update(dt: number, t: number, near: boolean): void {
    this.t = t;
    this.updateTransforms(t);
    // Pak Joko: gentle sway, a hop when he cheers; the "!" floats while there is something to do.
    if (this.cheerT > 0) this.cheerT = Math.max(0, this.cheerT - dt);
    // He turns to the child when they come near, otherwise looks out over the bay.
    const pp = this.ctx.player.visualPosition;
    const near2 = (pp.x - JOKO.x) * (pp.x - JOKO.x) + (pp.z - JOKO.z) * (pp.z - JOKO.z) < 36;
    const want = near2 ? Math.atan2(pp.x - JOKO.x, pp.z - JOKO.z) : JOKO.yaw;
    let dy = want - this.jokoYaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.jokoYaw += dy * (1 - Math.exp(-dt * 6));
    if (this.joko) {
      const hop = this.cheerT > 0 ? Math.abs(Math.sin(t * 9)) * 0.28 : 0;
      this.joko.position.y = JOKO.y + hop;
      this.joko.rotation.z = Math.sin(t * 1.6) * 0.025;
      this.joko.rotation.y = this.jokoYaw;
    } else {
      // Idle breathing; he waves while talking and cheers (waves) when the child brings the things back.
      stepPose(this.crowd, JOKO_VARIANT, this.jokoPose, this.cheerT > 0 || this.talking ? Clip.wave : Clip.idle, dt);
      this.crowd.begin();
      drawPose(this.crowd, JOKO_VARIANT, this.jokoLook, JOKO.x, JOKO.y, JOKO.z, this.jokoYaw, JOKO_SCALE, this.jokoPose);
      this.crowd.end();
    }
    this.mark.visible = this.phase !== 'active' && !(near2 && (pp.x - JOKO.x) * (pp.x - JOKO.x) + (pp.z - JOKO.z) * (pp.z - JOKO.z) < 12);
    this.mark.position.y = JOKO.y + 2.15 + Math.sin(t * 3) * 0.08;
    this.mark.rotation.y = t * 1.6;
    // A faint glint on every lost thing now and then, so they can be spotted from the surface too.
    if (this.phase === 'active' && near) {
      this.glintT -= dt;
      if (this.glintT <= 0) {
        this.glintT = 0.7;
        for (const it of this.items) if (!it.taken) this.ctx.fx.sparkles.burst(it.x, it.y + 0.4, it.z, 2, 0.6, 0xfff2a8, { life: 0.9, up: 1.2, gravity: -0.5 });
      }
    }
  }

  private updateTransforms(t: number): void {
    const d = this.d;
    for (let i = 0; i < this.coinAt.length; i++) {
      const c = this.coinAt[i];
      d.position.set(c.x, c.y + Math.sin(t * 2 + i * 0.7) * 0.07, c.z);
      d.rotation.set(0, t * 2.2 + i * 0.5, 0);
      d.scale.setScalar(c.taken ? 0 : 1);
      d.updateMatrix();
      this.coins.setMatrixAt(i, d.matrix);
    }
    this.coins.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this.ringAt.length; i++) {
      const r = this.ringAt[i];
      if (r.pop > 0) r.pop += 0.05;
      const s = r.taken ? (r.pop < 0.4 ? 1 + r.pop * 1.5 : 0) : 1 + Math.sin(t * 2 + i) * 0.04;
      d.position.set(r.x, r.y + Math.sin(t * 1.3 + i * 1.1) * 0.12, r.z);
      d.rotation.set(0, r.yaw, t * 0.5 + i);
      d.scale.setScalar(s);
      d.updateMatrix();
      this.rings.setMatrixAt(i, d.matrix);
    }
    this.rings.instanceMatrix.needsUpdate = true;
    if (this.beams.visible) {
      for (let i = 0; i < HUNT_COUNT; i++) {
        const it = this.items[i];
        if (!it) {
          d.scale.setScalar(0);
          d.position.set(0, -50, 0);
          d.rotation.set(0, 0, 0);
          d.updateMatrix();
          this.beams.setMatrixAt(i, d.matrix);
          this.halos.setMatrixAt(i, d.matrix);
          continue;
        }
        const h = Math.max(1.5, -it.y - 0.3);
        const on = it.taken ? 0 : 1;
        d.position.set(it.x, it.y, it.z);
        d.rotation.set(0, 0, 0);
        d.scale.set(on, h * on, on);
        d.updateMatrix();
        this.beams.setMatrixAt(i, d.matrix);
        d.position.y = it.y + 0.3;
        d.scale.setScalar(on * (1 + 0.18 * Math.sin(t * 3 + i)));
        d.updateMatrix();
        this.halos.setMatrixAt(i, d.matrix);
        const m = this.itemMeshes[i];
        if (m) {
          m.visible = !it.taken;
          m.rotation.y += 0.01;
          m.position.y = it.y + Math.sin(t * 1.8 + i) * 0.05;
        }
      }
      this.beams.instanceMatrix.needsUpdate = true;
      this.halos.instanceMatrix.needsUpdate = true;
      (this.beams.material as THREE.MeshBasicMaterial).opacity = 0.34 + 0.14 * Math.sin(t * 2.4);
    }
  }
}

/** `n` evenly spread elements of `a`. */
function subsample<T>(a: readonly T[], n: number): T[] {
  const out: T[] = [];
  for (let i = 0; i < n; i++) out.push(a[Math.min(a.length - 1, Math.floor((i * a.length) / n))]);
  return out;
}
