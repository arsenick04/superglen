import * as THREE from 'three';
import { enemyModels, type EnemyId } from '../kota/EnemyModels';
import { CheetahModel } from '../minigames/CheetahModel';
import { GiraffeModel } from '../minigames/GiraffeModel';
import { SharkModel } from '../minigames/SharkModel';
import { makeNeckSway, makePoseRig, neckOffset, type NeckSway, type PoseConfig, type PoseRig } from './AnimalPose';

export type FriendId = 'curut' | 'ular' | 'rakus' | 'elang' | 'gorila' | 'cheetah' | 'jerapah' | 'hiu';

export interface Snack {
  emoji: string;
  label: string;
}

export interface FriendDef {
  id: FriendId;
  name: string;
  /** Dialog speaker id (the bubble shows the name tag). */
  speaker: string;
  /** Where the animal stands and which way it looks (yaw 0 = +z). */
  x: number;
  z: number;
  yaw: number;
  /** Where the child stands to greet it, and how far the prompt reaches. */
  spot: { x: number; z: number; r: number };
  /** Three snacks; `correct` is the index of the one this animal likes. */
  snacks: readonly [Snack, Snack, Snack];
  correct: 0 | 1 | 2;
  /** Friend lines (voiced for rakus, gorila and hiu: bab12_greet_<id> / bab12_thanks_<id>). */
  greet: string;
  thanks: string;
  /** Heart / confetti colour. */
  color: number;
  /** Ground height the animal stands at (on a rock); the shark swims at 0.06. */
  y?: number;
}

const KEJU: Snack = { emoji: '🧀', label: 'Keju' };
const IKAN: Snack = { emoji: '🐟', label: 'Ikan' };
const DAUN: Snack = { emoji: '🍃', label: 'Daun' };
const PISANG: Snack = { emoji: '🍌', label: 'Pisang' };
const JAGUNG: Snack = { emoji: '🌽', label: 'Jagung' };
const TELUR: Snack = { emoji: '🥚', label: 'Telur' };
const AYAM: Snack = { emoji: '🍗', label: 'Ayam' };
const IKAN_KECIL: Snack = { emoji: '🐟', label: 'Ikan kecil' };

/** West pens face east (+x), east pens face west (-x). Pens are 10 m wide; the animal stands 3 m inside the opening. */
const W = { yaw: Math.PI / 2, x: -22.6, sx: -19.4 };
const E = { yaw: -Math.PI / 2, x: 22.6, sx: 19.4 };

export const FRIENDS: readonly FriendDef[] = [
  {
    id: 'curut', name: 'Curut Cemberut', speaker: 'curut', x: W.x, z: 18, yaw: W.yaw, spot: { x: W.sx - 0.4, z: 18, r: 3.6 },
    snacks: [IKAN, DAUN, KEJU], correct: 2,
    greet: 'Hai, teman! Dulu aku cemberut, sekarang aku senang sekali!',
    thanks: 'Nyam, kejunya enak! Terima kasih, teman!',
    color: 0xb18cf0,
  },
  {
    id: 'ular', name: 'Ular Melar', speaker: 'ular', x: W.x, z: 2, yaw: W.yaw, spot: { x: W.sx - 0.4, z: 2, r: 3.6 },
    snacks: [TELUR, PISANG, DAUN], correct: 0,
    greet: 'Ssst, halo teman! Aku bisa melar panjang, tapi sekarang aku tidak galak lagi!',
    thanks: 'Nyam nyam, telurnya lezat! Terima kasih!',
    color: 0x6fd27e,
  },
  {
    id: 'rakus', name: 'Tikus Rakus', speaker: 'rakus', x: W.x, z: -14, yaw: W.yaw, spot: { x: W.sx - 0.4, z: -14, r: 3.6 },
    snacks: [IKAN, JAGUNG, DAUN], correct: 1,
    greet: 'Halo, teman! Sekarang aku suka berbagi makanan, tidak rakus lagi!',
    thanks: 'Jagung manis! Aku mau berbagi dengan semua teman!',
    color: 0xf4a261,
  },
  {
    id: 'elang', name: 'Elang Belang', speaker: 'elang', x: E.x, z: -14, yaw: E.yaw, spot: { x: E.sx + 0.4, z: -14, r: 3.6 },
    snacks: [PISANG, JAGUNG, IKAN_KECIL], correct: 2,
    greet: 'Kwiik, halo teman! Dari atas sini, Taman Sahabat kelihatan indah!',
    thanks: 'Ikan kecil yang segar! Terima kasih, teman!',
    color: 0x74c0fc,
    y: 0.6,
  },
  {
    id: 'gorila', name: 'Gorilla Gembira', speaker: 'gorila', x: -23.4, z: -28, yaw: Math.PI / 2, spot: { x: -19.4, z: -28, r: 3.8 },
    snacks: [IKAN, PISANG, KEJU], correct: 1,
    greet: 'Uu-uu-aa, halo teman! Hutanku sudah hijau lagi. Terima kasih sudah menolong!',
    thanks: 'Pisang! Manis sekali. Uu-uu-aa, terima kasih!',
    color: 0xffd43b,
  },
  {
    id: 'cheetah', name: 'Cheetah Lincah', speaker: 'cheetah', x: E.x, z: 18, yaw: E.yaw, spot: { x: E.sx + 0.4, z: 18, r: 3.6 },
    snacks: [PISANG, DAUN, AYAM], correct: 2,
    greet: 'Wuzz, halo teman! Aku Cheetah Lincah. Ayo balapan lagi kapan-kapan!',
    thanks: 'Nyam! Sekarang aku punya tenaga untuk berlari lagi!',
    color: 0xffa94d,
  },
  {
    id: 'jerapah', name: 'Jerapah Serakah', speaker: 'jerapah', x: E.x, z: 2, yaw: E.yaw, spot: { x: E.sx + 0.4, z: 2, r: 3.6 },
    snacks: [DAUN, IKAN, KEJU], correct: 0,
    greet: 'Halo, teman! Dari sini aku bisa melihat seluruh taman. Sekarang aku suka berbagi!',
    thanks: 'Daun segar! Terima kasih, aku akan berbagi dengan semua!',
    color: 0xda77f2,
  },
  {
    id: 'hiu', name: 'Hiu Biru', speaker: 'hiu', x: 3.6, z: -25.2, yaw: -Math.PI / 2, spot: { x: 0, z: -23.4, r: 3.6 },
    snacks: [PISANG, IKAN, DAUN], correct: 1,
    greet: 'Halo, teman! Air di taman ini jernih dan segar sekali!',
    thanks: 'Ikan segar! Byur, terima kasih, teman!',
    color: 0x66d9e8,
  },
];

/** The shark's lap in the pond (centre and radii, metres). */
export const LAP = { cx: 0, cz: -29.2, rx: 8.6, rz: 2.7 } as const;

/** Shortest-angle step of `a` toward `b`. */
function turnToward(a: number, b: number, k: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

interface StaticSpec {
  model: EnemyId;
  height: number;
  pose?: PoseConfig;
}

/** Region weights of the static (T-pose / wings-up) meshes, in fractions of the model height (see AnimalPose). */
const STATIC: Partial<Record<FriendId, StaticSpec>> = {
  curut: { model: 'curut_cemberut', height: 1.25, pose: { head: { py: 0.72, pz: 0.04, band: 0.08, maxX: 0.3 } } },
  rakus: { model: 'tikus_rakus', height: 1.7, pose: { head: { py: 0.8, pz: 0.08, band: 0.08, maxX: 0.2 } } },
  elang: {
    model: 'elang_belang',
    height: 1.6,
    pose: { arm: { px: 0.1, py: 0.55, x0: 0.16, x1: 0.3, y0: 0.38, y1: 0.5 }, head: { py: 0.6, pz: 0.1, band: 0.1, maxX: 0.15 } },
  },
  gorila: {
    model: 'gorilla_gembira',
    height: 2.05,
    pose: { arm: { px: 0.224, py: 0.69, x0: 0.224, x1: 0.396, y0: 0.28, y1: 0.48 }, head: { py: 0.84, pz: 0, band: 0.06, maxX: 0.12 } },
  },
};

const SNAKE_H = 2.3;

/**
 * One animal of the zoo: its model (an owner's static GLB, the snake chain, or a rigged Part 2 figure), a gentle idle, a happy
 * hop (`cheer`) and a walk between its home spot and the party spot. Nothing allocates after the constructor.
 */
export class ZooFriend {
  readonly def: FriendDef;
  /** Moves with the animal (position, yaw). The model sits inside `body` so a hop never disturbs the yaw. */
  readonly group = new THREE.Group();
  private readonly body = new THREE.Group();
  private mesh: THREE.Mesh | null = null;
  private rig: PoseRig | null = null;
  private neck: NeckSway | null = null;
  private tongue: THREE.Group | null = null;
  private snakeAsked = false;
  private eatLeft = 0;
  private lookX = 0;
  private lookZ = 0;
  private lookOn = false;
  private headYaw = 0;
  private dropV = 1;
  private readonly tv = new THREE.Vector3();
  private cheetah: CheetahModel | null = null;
  private giraffe: GiraffeModel | null = null;
  private shark: SharkModel | null = null;
  private readonly disposables: { dispose(): void }[] = [];
  private built = false;
  private recheck = 0;
  private waited = 0;
  private t = Math.random() * 6;
  private cheerLeft = 0;
  private state: 'home' | 'walk' | 'party' = 'home';
  private goingParty = false;
  private walkT = 0;
  private px: number;
  private pz: number;
  private py: number;
  private fromX = 0;
  private fromZ = 0;
  private fromY = 0;
  private toX = 0;
  private toZ = 0;
  private toY = 0;
  private partyX = 0;
  private partyZ = 0;
  private partyYaw = 0;
  private yaw: number;
  /** Home water level of the shark (it swims there); 0 for the rest. */
  readonly homeY: number;
  private lapA = Math.PI * 0.2;

  constructor(def: FriendDef, onDispose: (d: { dispose(): void }) => void) {
    this.def = def;
    this.homeY = def.id === 'hiu' ? 0.06 : (def.y ?? 0);
    this.yaw = def.yaw;
    this.px = def.x;
    this.pz = def.z;
    this.py = this.homeY;
    this.group.add(this.body);
    this.group.position.set(def.x, this.homeY, def.z);
    this.group.rotation.y = def.yaw;
    this.addDisposable = onDispose;
    if (def.id === 'cheetah') {
      this.cheetah = new CheetahModel(1.12);
      this.body.add(this.cheetah.root);
      this.built = true;
    } else if (def.id === 'jerapah') {
      this.giraffe = new GiraffeModel(1.0);
      this.body.add(this.giraffe.root);
      this.built = true;
    } else if (def.id === 'hiu') {
      this.shark = new SharkModel(1.0);
      this.body.add(this.shark.root);
      this.built = true;
    } else {
      this.tryBuild();
    }
    this.t += def.x;
  }

  private addDisposable: (d: { dispose(): void }) => void;

  private track<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    this.addDisposable(x);
    return x;
  }

  /** The static GLBs load in the background: build as soon as they are in (or a plain figure after a while). */
  private tryBuild(): void {
    if (this.built) return;
    const id = this.def.id;
    if (id === 'ular') {
      this.buildSnake();
      return;
    }
    const spec = STATIC[id];
    if (!spec) return;
    if (!enemyModels.has(spec.model)) {
      if (enemyModels.failed.includes(spec.model)) this.buildFallback(0x9a7b5a, spec.height);
      return;
    }
    const geo = enemyModels.geometry(spec.model, spec.height);
    const mat = enemyModels.material(spec.model);
    if (!geo || !mat) return;
    this.track(geo);
    let useMat: THREE.Material = mat;
    if (spec.pose) {
      // Own copy of the material: the pose shader must not touch the models the city fights use.
      const own = this.track(mat.clone());
      this.rig = makePoseRig(geo, own, spec.height, spec.pose, id);
      useMat = own;
      this.initRig();
    }
    this.mesh = new THREE.Mesh(geo, useMat);
    this.mesh.castShadow = false;
    this.body.add(this.mesh);
    this.built = true;
  }

  private initRig(): void {
    const r = this.rig;
    if (!r) return;
    if (this.def.id === 'gorila') r.drop.value = this.dropV = 1.0;
    if (this.def.id === 'elang') {
      r.drop.value = 1.35;
      r.shrink.value = 0.3;
      r.sweep.value = 0.5;
    }
  }

  /** The coiled Ular Melar: the owner's full-body model (matches art/reference/enemies/ular_melar.jpg), neck swaying, tongue flicking. */
  private buildSnake(): void {
    if (!enemyModels.has('ular_melar')) {
      if (!this.snakeAsked) {
        this.snakeAsked = true;
        void enemyModels.extra('ular_melar');
      }
      if (enemyModels.failed.includes('ular_melar')) this.buildFallback(0x58b86a, 1.1);
      return;
    }
    const geo = enemyModels.geometry('ular_melar', SNAKE_H);
    const src = enemyModels.material('ular_melar');
    if (!geo || !src) return;
    this.track(geo);
    const mat = this.track(src.clone());
    this.neck = makeNeckSway(mat, SNAKE_H);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.castShadow = false;
    this.body.add(this.mesh);
    // Forked tongue at the mouth (a flick every few seconds).
    const g = new THREE.Group();
    const tm = this.track(new THREE.MeshBasicMaterial({ color: 0xd9577a }));
    const stem = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.014, 0.01, 0.12)), tm);
    stem.position.z = 0.06;
    const f1 = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.009, 0.008, 0.05)), tm);
    f1.position.set(-0.012, 0, 0.14);
    f1.rotation.y = 0.45;
    const f2 = f1.clone();
    f2.position.x = 0.012;
    f2.rotation.y = -0.45;
    g.add(stem, f1, f2);
    g.visible = false;
    this.tongue = g;
    this.body.add(g);
    this.built = true;
  }

  private buildFallback(color: number, height: number): void {
    const g = this.track(new THREE.CapsuleGeometry(height * 0.28, height * 0.5, 4, 10));
    const m = this.track(new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.position.y = height * 0.5;
    this.body.add(this.mesh);
    this.built = true;
  }

  /** Where this friend stands at the party (on an arc in front of the child) and which way it looks. */
  setPartySpot(x: number, z: number, yaw: number): void {
    this.partyX = x;
    this.partyZ = z;
    this.partyYaw = yaw;
  }

  /** Walk to the party spot (true) or back home (false). */
  setParty(on: boolean): void {
    this.fromX = this.px;
    this.fromZ = this.pz;
    this.fromY = this.py;
    this.toX = on ? this.partyX : this.def.x;
    this.toZ = on ? this.partyZ : this.def.z;
    this.toY = on ? 0 : this.homeY;
    this.goingParty = on;
    this.walkT = 0;
    this.state = 'walk';
  }

  get atHome(): boolean {
    return this.state === 'home';
  }

  get atParty(): boolean {
    return this.state === 'party';
  }

  /** Happy hops for a few seconds. */
  cheer(secs: number): void {
    this.cheerLeft = Math.max(this.cheerLeft, secs);
  }

  /** Happy chewing / nodding for a few seconds (after a snack). */
  eat(secs: number): void {
    this.eatLeft = Math.max(this.eatLeft, secs);
  }

  /** The animal looks toward the child (world x / z) while `on`; otherwise it looks around by itself. */
  watch(x: number, z: number, on: boolean): void {
    this.lookX = x;
    this.lookZ = z;
    this.lookOn = on;
  }

  /** World position of the head area (for hearts). */
  headWorld(out: THREE.Vector3): THREE.Vector3 {
    const h = this.def.id === 'jerapah' ? 3.6 : this.def.id === 'gorila' ? 2.2 : this.def.id === 'ular' ? 2.4 : 1.8;
    return out.set(this.px, this.py + h, this.pz);
  }

  /** Current world position of the animal (x, z) for games and tests. */
  get x(): number {
    return this.px;
  }

  get z(): number {
    return this.pz;
  }

  /** The shark only: true while the child is at the dock (it swims over and treads water beside it to say hello). */
  attend = false;
  /** The shark only: true while it is in prone swim pose (always, while it is in the pond). */
  swimming = false;
  /** The shark only: swim beside the child (world x, z, yaw of the child) while `on`. */
  escort = { on: false, x: 0, z: 0, yaw: 0 };
  /** The shark only: swim to this point (the race route) instead of the lap; `speed` m/s. null = free. */
  goal: { x: number; z: number; speed: number } | null = null;
  private swimSpeed = 0;

  update(dt: number): void {
    this.t += dt;
    if (!this.built) {
      this.recheck -= dt;
      this.waited += dt;
      if (this.recheck <= 0) {
        this.recheck = 0.5;
        this.tryBuild();
        if (!this.built && this.waited > (this.def.id === 'ular' ? 14 : 8)) this.buildFallback(0x9a7b5a, 1.4);
      }
    }
    const def = this.def;
    let hop = 0;
    let targetYaw = this.yaw;
    if (this.state === 'walk') {
      this.walkT = Math.min(1, this.walkT + dt / 3.5);
      const e = this.walkT * this.walkT * (3 - 2 * this.walkT);
      this.px = this.fromX + (this.toX - this.fromX) * e;
      this.pz = this.fromZ + (this.toZ - this.fromZ) * e;
      this.py = this.fromY + (this.toY - this.fromY) * e;
      targetYaw = Math.atan2(this.toX - this.fromX, this.toZ - this.fromZ);
      hop = Math.abs(Math.sin(this.t * 7)) * 0.22;
      if (this.walkT >= 1) this.state = this.goingParty ? 'party' : 'home';
    } else if (this.state === 'party') {
      targetYaw = this.partyYaw;
    } else if (this.shark) {
      targetYaw = this.pondUpdate(dt);
    } else {
      targetYaw = def.yaw;
    }
    this.yaw = turnToward(this.yaw, targetYaw, Math.min(1, dt * (this.state === 'home' && this.shark ? 4 : 6)));

    if (this.cheerLeft > 0) {
      this.cheerLeft -= dt;
      hop = Math.max(hop, Math.abs(Math.sin(this.t * 8)) * 0.4);
    }
    if (this.eatLeft > 0) this.eatLeft -= dt;
    const g = this.group;
    g.position.set(this.px, this.py + hop, this.pz);
    g.rotation.y = this.yaw;

    // Idle life per model.
    const t = this.t;
    const cheerK = this.cheerLeft > 0 ? 1 : 0;
    if (this.cheetah) {
      this.cheetah.updateIdle(dt);
    } else if (this.giraffe) {
      this.giraffe.updateIdle(dt);
    } else if (this.shark) {
      if (this.state === 'home' && this.swimming) {
        this.shark.updateSwim(dt, 0.8 + this.swimSpeed * 1.1);
        this.shark.root.position.y = Math.sin(t * 2.2) * 0.025;
      } else {
        this.shark.updateIdle(dt);
        this.shark.root.position.y = 0;
      }
    } else if (this.neck && this.mesh) {
      this.neck.t.value = t;
      // The snake looks at the child like the rest: the whole coil turns a little toward them.
      const want = this.lookOn ? this.bearing(this.lookX, this.lookZ) : 0;
      this.headYaw += (Math.max(-0.7, Math.min(0.7, want)) * 0.6 - this.headYaw) * Math.min(1, dt * 2.5);
      this.mesh.rotation.y = this.headYaw;
      const s = 1 + Math.sin(t * 1.9) * 0.006;
      this.mesh.scale.set(s, 1, s);
      this.updateTongue(t);
    } else if (this.mesh) {
      this.idleStatic(dt, t, cheerK);
    }
  }

  /** Bearing of (x, z) relative to where the animal faces (radians, -PI..PI). */
  private bearing(x: number, z: number): number {
    let d = Math.atan2(x - this.px, z - this.pz) - this.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    return d;
  }

  private updateTongue(t: number): void {
    const tg = this.tongue;
    const nk = this.neck;
    if (!tg || !nk) return;
    // Mouth of the model at (0.01, 0.885, 0.315) of the height; it rides on the neck sway.
    const cyc = (t * 0.55 + 0.3) % 1;
    const flick = cyc < 0.22 ? Math.sin((cyc / 0.22) * Math.PI) : 0;
    tg.visible = flick > 0.05;
    tg.scale.set(1, 1, 0.3 + 0.9 * flick);
    neckOffset(nk, SNAKE_H, 0.93, this.tv);
    const ry = this.mesh?.rotation.y ?? 0;
    const lx = 0.01 * SNAKE_H + this.tv.x;
    const lz = 0.315 * SNAKE_H + this.tv.z;
    tg.position.set(lx * Math.cos(ry) + lz * Math.sin(ry), 0.885 * SNAKE_H + this.tv.y, -lx * Math.sin(ry) + lz * Math.cos(ry));
    tg.rotation.y = ry;
  }

  /** Breathing, weight shift, head look, arm swing / wing ruffle, happy wiggle and chewing of the static meshes. Nothing allocates. */
  private idleStatic(dt: number, t: number, cheerK: number): void {
    const def = this.def;
    const m = this.mesh as THREE.Mesh;
    const eat = this.eatLeft > 0 ? 1 : 0;
    const sc = 1 + Math.sin(t * 2.1) * 0.014 + cheerK * Math.sin(t * 8) * 0.03 + eat * Math.sin(t * 11) * 0.012;
    m.scale.set(1 / sc, sc, 1 / sc);
    // Weight shifting from foot to foot, a happy wiggle when cheered.
    m.rotation.y = Math.sin(t * 0.8 + def.x) * 0.05 + cheerK * Math.sin(t * 6) * 0.12;
    m.rotation.z = Math.sin(t * 1.1 + def.z) * 0.035 + cheerK * Math.sin(t * 8) * 0.06;
    m.rotation.x = eat * 0.07 * (0.5 + 0.5 * Math.sin(t * 9));
    m.position.y = 0;
    const r = this.rig;
    if (!r) return;
    // Head: follows the child when close, otherwise looks around slowly.
    const idle = Math.sin(t * 0.7 + def.x) * 0.5 + Math.sin(t * 1.9) * 0.12;
    const want = this.lookOn ? Math.max(-0.85, Math.min(0.85, this.bearing(this.lookX, this.lookZ) - m.rotation.y)) : idle;
    this.headYaw += (want - this.headYaw) * Math.min(1, dt * 3);
    r.headYaw.value = this.headYaw;
    r.headPitch.value = Math.sin(t * 1.3) * 0.05 + cheerK * 0.1 * Math.sin(t * 8) + eat * (0.18 + 0.22 * Math.sin(t * 10));
    if (def.id === 'gorila') {
      // Relaxed arms hanging with a slow alternating swing; both arms up and waving when cheered; hands toward the mouth when eating.
      const target = cheerK ? -0.55 + Math.sin(t * 9) * 0.35 : eat ? 0.6 : 1.02 + Math.sin(t * 1.1) * 0.04;
      this.dropV += (target - this.dropV) * Math.min(1, dt * (cheerK ? 10 : 5));
      r.drop.value = this.dropV;
      r.swing.value = cheerK || eat ? 0 : Math.sin(t * 1.8) * 0.12;
    } else if (def.id === 'elang') {
      // Wings folded back, a small ruffle now and then; spread and flapping when cheered.
      const ruffle = Math.max(0, Math.sin(t * 0.5)) ** 8;
      const dropT = cheerK ? -0.25 + Math.sin(t * 13) * 0.5 : 1.35 - ruffle * 0.5 + Math.sin(t * 1.6) * 0.03;
      const sweepT = cheerK ? 0.1 : 0.5 - ruffle * 0.3;
      this.dropV += (dropT - this.dropV) * Math.min(1, dt * (cheerK ? 14 : 5));
      r.drop.value = this.dropV;
      r.sweep.value += (sweepT - r.sweep.value) * Math.min(1, dt * 5);
      r.shrink.value += ((cheerK ? 0 : 0.3) - r.shrink.value) * Math.min(1, dt * 6);
    }
  }

  /**
   * Hiu Biru at home: always swimming in the pond (prone freestyle). He swims lazy laps, treads water beside the dock when the child is
   * there, swims beside the child when the child swims, or follows `goal` (the race). Returns the wanted yaw.
   */
  private pondUpdate(dt: number): number {
    const def = this.def;
    let tx: number;
    let tz: number;
    let speed = 4.2;
    let face: number | null = null;
    if (this.goal) {
      tx = this.goal.x;
      tz = this.goal.z;
      speed = this.goal.speed;
    } else if (this.escort.on) {
      const e = this.escort;
      const fx = Math.sin(e.yaw);
      const fz = Math.cos(e.yaw);
      tx = e.x + fz * 1.9 - fx * 0.2;
      tz = e.z - fx * 1.9 - fz * 0.2;
      const d = Math.hypot(tx - this.px, tz - this.pz);
      speed = Math.min(5.6, 0.8 + d * 2.4);
      if (d < 0.6) face = e.yaw;
    } else if (this.attend) {
      tx = def.x - 0.7;
      tz = def.z + 1.6;
      face = def.yaw;
    } else {
      // Next point of the lap (it only advances while the shark is near it, so it never cuts across the dock).
      const d0 = Math.hypot(this.px - (LAP.cx + Math.cos(this.lapA) * LAP.rx), this.pz - (LAP.cz + Math.sin(this.lapA) * LAP.rz));
      if (d0 < 3.2) this.lapA += dt * 0.34;
      tx = LAP.cx + Math.cos(this.lapA) * LAP.rx;
      tz = LAP.cz + Math.sin(this.lapA) * LAP.rz;
    }
    const dx = tx - this.px;
    const dz = tz - this.pz;
    const d = Math.hypot(dx, dz);
    this.swimming = true;
    if (d > 0.15) {
      const sp = Math.min(d, speed * dt);
      this.px += (dx / d) * sp;
      this.pz += (dz / d) * sp;
      // Stay in the pond and out from under the dock.
      this.px = Math.max(-11.3, Math.min(11.3, this.px));
      this.pz = Math.max(-32.3, Math.min(-20.4, this.pz));
      if (Math.abs(this.px) < 2.2 && this.pz > -25.2) this.px = this.px < 0 ? -2.2 : 2.2;
      this.swimSpeed += (sp / Math.max(dt, 1e-4) - this.swimSpeed) * Math.min(1, dt * 4);
      return d > 0.7 || face === null ? Math.atan2(dx, dz) : face;
    }
    this.swimSpeed += (0 - this.swimSpeed) * Math.min(1, dt * 4);
    return face ?? this.yaw;
  }

  dispose(): void {
    this.cheetah?.dispose();
    this.giraffe?.dispose();
    this.shark?.dispose();
    this.group.removeFromParent();
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
  }
}
