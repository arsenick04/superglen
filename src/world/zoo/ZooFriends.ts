import * as THREE from 'three';
import { enemyModels, type EnemyId } from '../kota/EnemyModels';
import { camoBallGeo } from '../kota/SnakeBoss';
import { CheetahModel } from '../minigames/CheetahModel';
import { GiraffeModel } from '../minigames/GiraffeModel';
import { SharkModel } from '../minigames/SharkModel';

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
    greet: 'Splash! Halo, teman! Air di taman ini jernih dan segar sekali!',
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
}

const STATIC: Partial<Record<FriendId, StaticSpec>> = {
  curut: { model: 'curut_cemberut', height: 1.25 },
  rakus: { model: 'tikus_rakus', height: 1.7 },
  elang: { model: 'elang_belang', height: 1.6 },
  gorila: { model: 'gorilla_gembira', height: 2.05 },
};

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
  private head: THREE.Mesh | null = null;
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
  private headBase = 0.3 + 8 * 0.1 + 0.3;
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
      if (!enemyModels.has('ular_melar_head')) {
        if (enemyModels.failed.includes('ular_melar_head')) this.buildFallback(0x58b86a, 1.1);
        return;
      }
      const head = enemyModels.geometry('ular_melar_head', 1.05, true);
      const mat = enemyModels.material('ular_melar_head');
      if (!head || !mat) return;
      this.track(head);
      const ball = this.track(camoBallGeo());
      const coilMat = this.track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
      const N = 8;
      const inst = new THREE.InstancedMesh(ball, coilMat, N);
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const p = new THREE.Vector3();
      const s = new THREE.Vector3();
      for (let i = 0; i < N; i++) {
        const a = i * 0.95 + 0.4;
        const r = 0.62 * (1 - i * 0.04);
        const rad = 0.3 * (1 - i * 0.03);
        p.set(Math.cos(a) * r, rad + i * 0.1, Math.sin(a) * r);
        s.setScalar(rad);
        m.compose(p, q, s);
        inst.setMatrixAt(i, m);
      }
      inst.instanceMatrix.needsUpdate = true;
      this.body.add(inst);
      this.head = new THREE.Mesh(head, mat);
      this.head.position.set(0, 0.3 + N * 0.1 + 0.3, 0.12);
      this.body.add(this.head);
      this.built = true;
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
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.castShadow = false;
    this.body.add(this.mesh);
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

  /** World position of the head area (for hearts). */
  headWorld(out: THREE.Vector3): THREE.Vector3 {
    const h = this.def.id === 'jerapah' ? 3.6 : this.def.id === 'gorila' ? 2.2 : this.def.id === 'ular' ? 1.6 : 1.8;
    return out.set(this.px, this.py + h, this.pz);
  }

  /** The shark only: true while the child is at the dock (it swims over and stands up to say hello). */
  attend = false;
  /** The shark only: true while it is in prone swim pose. */
  swimming = false;

  update(dt: number): void {
    this.t += dt;
    if (!this.built) {
      this.recheck -= dt;
      this.waited += dt;
      if (this.recheck <= 0) {
        this.recheck = 0.5;
        this.tryBuild();
        if (!this.built && this.waited > 8) this.buildFallback(0x9a7b5a, 1.4);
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
    const g = this.group;
    g.position.set(this.px, this.py + hop, this.pz);
    g.rotation.y = this.yaw;

    // Gentle idle per model.
    const t = this.t;
    const cheerK = this.cheerLeft > 0 ? 1 : 0;
    if (this.cheetah) {
      this.cheetah.updateIdle(dt);
    } else if (this.giraffe) {
      this.giraffe.updateIdle(dt);
    } else if (this.shark) {
      const swim = this.state === 'home' && this.swimming;
      if (swim) {
        this.shark.updateSwim(dt, 4.5);
        this.shark.root.position.y = Math.sin(t * 2.2) * 0.025;
      } else {
        this.shark.updateIdle(dt);
        this.shark.root.position.y = 0;
      }
    } else if (this.mesh) {
      const sc = 1 + Math.sin(t * 2.1) * 0.012 + cheerK * Math.sin(t * 8) * 0.03;
      this.mesh.scale.set(1 / sc, sc, 1 / sc);
      this.mesh.rotation.y = Math.sin(t * 0.8 + def.x) * 0.06;
      this.mesh.rotation.z = def.id === 'elang' ? Math.sin(t * 1.4) * 0.05 : Math.sin(t * 1.3) * 0.02;
      this.mesh.position.y = def.id === 'elang' ? 0.12 + Math.sin(t * 2.0) * 0.07 : 0;
    }
    if (this.head) {
      this.head.rotation.y = Math.sin(t * 1.2) * 0.35;
      this.head.rotation.x = Math.sin(t * 0.9) * 0.08;
      this.head.position.y = this.headBase + Math.sin(t * 1.7) * 0.06;
    }
  }

  /** Hiu Biru at home: swims lazy laps in the pond, or comes to the dock end when the child is there. Returns the wanted yaw. */
  private pondUpdate(dt: number): number {
    const def = this.def;
    let tx: number;
    let tz: number;
    if (this.attend) {
      tx = def.x;
      tz = def.z;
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
    if (d > 0.1) {
      const sp = Math.min(d, 4.2 * dt);
      this.px += (dx / d) * sp;
      this.pz += (dz / d) * sp;
      this.swimming = true;
      return Math.atan2(dx, dz);
    }
    this.swimming = !this.attend;
    return this.attend ? def.yaw : this.yaw;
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
