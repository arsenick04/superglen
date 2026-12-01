import * as THREE from 'three';
import type { LevelContext } from '../Level';
import type { ZooFriend } from './ZooFriends';
import type { PondSwim } from './PondSwim';

/**
 * Three short, replayable mini-games of the zoo (30 to 90 seconds each, coins as the reward, never a loss):
 *  - "Kejar Bola Gorila": six bouncy balls roll around Gorilla's jungle; touch them all (they run away a little).
 *  - "Balap Kolam Hiu": swim through six floating rings, racing Hiu Biru (gently: he never gets more than one ring ahead).
 *  - "Tangkap Bulu Elang": catch the feathers that Elang Belang drops from the sky.
 * A glowing pad with an emoji starts each one (press the talk / action button on it); the animal explains in one short line, a pill shows
 * the count, the end card gives the coins and offers "play again". Nothing allocates after the constructor.
 */
export type GameId = 'bola' | 'renang' | 'bulu';

interface GameDef {
  id: GameId;
  emoji: string;
  /** Pad position and the animal (index into FRIENDS) that talks. */
  pad: { x: number; z: number };
  friend: number;
  total: number;
  color: number;
  startLine: { id: string; text: string };
  winLine: { id: string; text: string };
  /** Pill text while playing: `{n}` / `{t}`. */
  pill: string;
  /** Hint pill before the first catch. */
  hint: string;
  /** Seconds after which the game ends with whatever was caught. */
  limit: number;
}

const GAMES: Record<GameId, GameDef> = {
  bola: {
    id: 'bola', emoji: '⚽', pad: { x: -16.9, z: -32.4 }, friend: 4, total: 6, color: 0xffa94d,
    startLine: { id: 'zoo_bola_start', text: 'Uu-uu-aa! Bolaku menggelinding ke mana-mana! Kejar semua bola, {nama}!' },
    winLine: { id: 'zoo_bola_win', text: 'Uu-uu-aa! Hebat, semua bola tertangkap! Ini koin untukmu!' },
    pill: '⚽ Bola {n}/{t}', hint: 'Kejar bola di hutan Gorilla!', limit: 90,
  },
  renang: {
    id: 'renang', emoji: '🏊', pad: { x: 0, z: -20.1 }, friend: 7, total: 6, color: 0x4dabf7,
    startLine: { id: 'zoo_renang_start', text: 'Ayo balapan di kolam, {nama}! Berenanglah lewati semua cincin!' },
    winLine: { id: 'zoo_renang_win', text: 'Byur! Kamu cepat sekali berenang! Ini koin untukmu!' },
    pill: '🏊 Cincin {n}/{t}', hint: 'Lompat ke kolam, lalu lewati cincin!', limit: 100,
  },
  bulu: {
    id: 'bulu', emoji: '🪶', pad: { x: 17.0, z: -9.3 }, friend: 3, total: 8, color: 0x74c0fc,
    startLine: { id: 'zoo_bulu_start', text: 'Kwiik! Bulu-buluku berjatuhan! Tangkap sebanyak mungkin, {nama}!' },
    winLine: { id: 'zoo_bulu_win', text: 'Kwiik! Hebat, kamu pandai menangkap! Ini koin untukmu!' },
    pill: '🪶 Bulu {n}/{t}', hint: 'Lari ke kandang Elang dan tangkap bulu!', limit: 80,
  },
};

const TIE_LINE = { id: 'zoo_renang_tie', text: 'Byur! Aku sampai duluan, tapi kamu hebat! Ayo coba lagi!' };

/** Pond rings: the swim route, in order. */
const RINGS: readonly (readonly [number, number])[] = [
  [-5.5, -24.5], [-9.5, -28.0], [-5.0, -31.2], [2.5, -30.6], [8.5, -28.0], [6.0, -23.0],
];
const RING_Y = 0.45;
/** Ball area (inside Gorilla's pen) and feather area (inside Elang's pen). */
const BALL_AREA = { x0: -31.6, x1: -20.8, z0: -33.0, z1: -23.2 };
const FEATHER_AREA = { x0: 20.8, x1: 28.8, z0: -18.6, z1: -9.6 };

const PILL_CSS = 'zoo-game-pill';

function bindTap(el: HTMLElement, fn: () => void): void {
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    fn();
  });
  el.addEventListener('keydown', (e) => {
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      e.stopPropagation();
      fn();
    }
  });
}

function emojiTexture(emoji: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  if (g) {
    g.font = '96px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(emoji, 64, 70);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

interface Ball {
  mesh: THREE.Mesh;
  vx: number;
  vz: number;
  caught: boolean;
  pop: number;
}

interface Feather {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  ph: number;
  wait: number;
}

export interface ZooGamesDeps {
  friends: readonly ZooFriend[];
  swim: PondSwim;
  /** True while a story step, dialog or the snack card owns the screen. */
  isBusy: () => boolean;
  disposables: { dispose(): void }[];
}

export class ZooGames {
  /** The running game, or null. */
  active: GameId | null = null;
  /** True from the press on the pad until the end card is closed (blocks the other prompts). */
  engaged = false;
  count = 0;
  /** Coins given by the last finished game (tests). */
  lastCoins = 0;
  plays: Record<GameId, number> = { bola: 0, renang: 0, bulu: 0 };

  private readonly pill: HTMLDivElement;
  private readonly end: HTMLDivElement;
  private readonly endTitle: HTMLDivElement;
  private readonly endCoins: HTMLDivElement;
  private readonly again: HTMLButtonElement;
  private readonly done: HTMLButtonElement;
  private endResolve: ((again: boolean) => void) | null = null;
  private time = 0;
  private hintOn = true;
  private readonly balls: Ball[] = [];
  private readonly feathers: Feather[] = [];
  private readonly rings: THREE.Mesh[] = [];
  private readonly ringMatNext: THREE.MeshStandardMaterial;
  private readonly ringMatDone: THREE.MeshStandardMaterial;
  private readonly ringMatIdle: THREE.MeshStandardMaterial;
  private readonly pads: { g: THREE.Group; spr: THREE.Sprite; disc: THREE.Mesh; id: GameId }[] = [];
  private readonly gems: THREE.Mesh[] = [];
  private sharkRing = 0;
  private sharkDone = false;
  private sharkFirst = false;
  private readonly tmp = new THREE.Vector3();

  constructor(private readonly ctx: LevelContext, private readonly deps: ZooGamesDeps) {
    const track = <T extends { dispose(): void }>(x: T): T => {
      deps.disposables.push(x);
      return x;
    };
    // Tracker pill (under the zoo progress pill).
    this.pill = document.createElement('div');
    this.pill.className = PILL_CSS;
    this.pill.style.display = 'none';
    ctx.ui.appendChild(this.pill);
    // End card: big emoji, coins and two big buttons (again / done), no words on the buttons.
    this.end = document.createElement('div');
    this.end.className = 'zoo-end';
    const panel = document.createElement('div');
    panel.className = 'zoo-end-panel';
    this.endTitle = document.createElement('div');
    this.endTitle.className = 'zoo-end-title';
    this.endCoins = document.createElement('div');
    this.endCoins.className = 'zoo-end-coins';
    const row = document.createElement('div');
    row.className = 'zoo-end-row';
    this.again = document.createElement('button');
    this.again.type = 'button';
    this.again.className = 'zoo-end-btn again';
    this.again.setAttribute('aria-label', 'Main lagi');
    this.again.textContent = '🔁';
    this.done = document.createElement('button');
    this.done.type = 'button';
    this.done.className = 'zoo-end-btn ok';
    this.done.setAttribute('aria-label', 'Selesai');
    this.done.textContent = '✅';
    bindTap(this.again, () => this.closeEnd(true));
    bindTap(this.done, () => this.closeEnd(false));
    row.append(this.again, this.done);
    panel.append(this.endTitle, this.endCoins, row);
    this.end.append(panel);
    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'touchstart'] as const) this.end.addEventListener(ev, (e) => e.stopPropagation());
    ctx.ui.appendChild(this.end);

    // Balls (Gorilla's jungle).
    const bGeo = track(new THREE.SphereGeometry(0.36, 14, 10));
    const bCols = [0xff6b6b, 0xffd43b, 0x51cf66, 0x4dabf7, 0xda77f2, 0xff922b];
    for (let i = 0; i < GAMES.bola.total; i++) {
      const m = new THREE.Mesh(bGeo, track(new THREE.MeshStandardMaterial({ color: bCols[i], roughness: 0.35, metalness: 0.05 })));
      m.visible = false;
      ctx.root.add(m);
      this.balls.push({ mesh: m, vx: 0, vz: 0, caught: false, pop: 0 });
    }
    // Feathers (Elang's pen): thin diamonds, blue and red.
    const fGeo = track(new THREE.PlaneGeometry(0.42, 1.25));
    const fBlue = track(new THREE.MeshStandardMaterial({ color: 0x4dabf7, side: THREE.DoubleSide, emissive: 0x1c7ed6, emissiveIntensity: 0.35 }));
    const fRed = track(new THREE.MeshStandardMaterial({ color: 0xff6b6b, side: THREE.DoubleSide, emissive: 0xe03131, emissiveIntensity: 0.35 }));
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(fGeo, i % 2 === 0 ? fBlue : fRed);
      m.visible = false;
      ctx.root.add(m);
      this.feathers.push({ mesh: m, x: 0, y: 0, z: 0, ph: i * 1.7, wait: 0 });
    }
    // Pond rings.
    const rGeo = track(new THREE.TorusGeometry(0.85, 0.13, 8, 24));
    this.ringMatNext = track(new THREE.MeshStandardMaterial({ color: 0xffd43b, emissive: 0xffa500, emissiveIntensity: 0.7, roughness: 0.4 }));
    this.ringMatIdle = track(new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x74c0fc, emissiveIntensity: 0.25, roughness: 0.4, transparent: true, opacity: 0.8 }));
    this.ringMatDone = track(new THREE.MeshStandardMaterial({ color: 0x69db7c, emissive: 0x2f9e44, emissiveIntensity: 0.5, transparent: true, opacity: 0.25 }));
    for (let i = 0; i < RINGS.length; i++) {
      const m = new THREE.Mesh(rGeo, this.ringMatIdle);
      const a = RINGS[i];
      const b = RINGS[(i + 1) % RINGS.length];
      m.position.set(a[0], RING_Y, a[1]);
      // The ring's axis points along the route.
      m.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]);
      m.visible = false;
      ctx.root.add(m);
      this.rings.push(m);
    }
    // Start pads: a glowing disc and a bobbing emoji.
    for (const id of ['bola', 'renang', 'bulu'] as const) {
      const def = GAMES[id];
      const g = new THREE.Group();
      g.position.set(def.pad.x, 0, def.pad.z);
      const dGeo = track(new THREE.CylinderGeometry(1.15, 1.15, 0.06, 28));
      const disc = new THREE.Mesh(dGeo, track(new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.8 })));
      disc.position.y = id === 'renang' ? 0.36 : 0.06;
      const rim = new THREE.Mesh(track(new THREE.TorusGeometry(1.15, 0.07, 6, 28)), track(new THREE.MeshBasicMaterial({ color: 0xffffff })));
      rim.rotation.x = Math.PI / 2;
      rim.position.y = disc.position.y + 0.03;
      const tex = track(emojiTexture(def.emoji));
      const spr = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false })));
      spr.scale.setScalar(1.25);
      spr.position.y = disc.position.y + 1.7;
      // A spinning gem above the disc (readable even where the emoji font is missing).
      const gem = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.34)), track(new THREE.MeshBasicMaterial({ color: def.color })));
      gem.position.y = disc.position.y + 0.8;
      g.add(disc, rim, spr, gem);
      ctx.root.add(g);
      this.gems.push(gem);
      this.pads.push({ g, spr, disc, id });
    }
    this.addInteractions();
  }

  private addInteractions(): void {
    for (const id of ['bola', 'renang', 'bulu'] as const) {
      const def = GAMES[id];
      this.ctx.interactions.add({
        position: new THREE.Vector3(def.pad.x, id === 'renang' ? 0.6 : 0.5, def.pad.z),
        radius: 1.7,
        icon: 'press',
        promptHeight: 2.4,
        enabled: () => !this.engaged && !this.deps.isBusy() && !this.deps.swim.swimming,
        onInteract: () => this.start(id),
      });
    }
  }

  /** Press on a pad: the animal explains, then the game runs; after the end card the child may play again. */
  start(id: GameId): void {
    if (this.engaged) return;
    this.engaged = true;
    const ctx = this.ctx;
    const def = GAMES[id];
    ctx.seq.run(async () => {
      let first = true;
      for (;;) {
        const friend = this.deps.friends[def.friend];
        if (first) {
          friend.cheer(1.5);
          await ctx.dialog.say({ id: def.startLine.id, speaker: friend.def.speaker, text: def.startLine.text }, { lockControls: true });
        }
        first = false;
        const result = await this.play(id);
        const again = await this.showEnd(id, result);
        if (!again) break;
      }
      this.engaged = false;
    });
  }

  private play(id: GameId): Promise<{ n: number; coins: number; first: boolean }> {
    const ctx = this.ctx;
    const def = GAMES[id];
    this.count = 0;
    this.time = 0;
    this.hintOn = true;
    this.sharkRing = 0;
    this.sharkDone = false;
    this.sharkFirst = false;
    this.active = id;
    this.plays[id]++;
    if (id === 'bola') this.initBalls();
    else if (id === 'bulu') this.initFeathers();
    else this.initRings();
    this.setPill(def.hint);
    ctx.sfx.pop();
    return new Promise((resolve) => {
      this.finish = (n: number): void => {
        this.finish = null;
        resolve({ n, coins: 0, first: !this.sharkFirst });
      };
    });
  }

  private finish: ((n: number) => void) | null = null;

  private endGame(): void {
    const id = this.active;
    if (!id) return;
    this.active = null;
    this.hidePieces();
    const friend = this.deps.friends[GAMES[id].friend];
    friend.cheer(3.5);
    friend.goal = null;
    this.pill.style.display = 'none';
    this.finish?.(this.count);
  }

  private async showEnd(id: GameId, r: { n: number; first: boolean }): Promise<boolean> {
    const ctx = this.ctx;
    const def = GAMES[id];
    const full = r.n >= def.total;
    // Coins: 1 for trying, up to 3 for finishing (renang: 3 only when first, else 2).
    let coins = full ? (id === 'renang' && !r.first ? 2 : 3) : Math.max(r.n > 0 ? 1 : 0, Math.floor((r.n / def.total) * 2));
    if (r.n === 0) coins = 0;
    this.lastCoins = coins;
    if (coins > 0) {
      ctx.save.addCoins(coins);
      ctx.quiz.coinsChanged();
      ctx.sfx.coin();
    }
    ctx.sfx.fanfare();
    const friend = this.deps.friends[def.friend];
    const p = friend.headWorld(this.tmp);
    ctx.fx.sparkles.burst(p.x, p.y + 0.4, p.z, 30, 4, -1, { life: 1.2, up: 1.5, gravity: 3 });
    if (full) {
      const line = id === 'renang' && !r.first ? TIE_LINE : def.winLine;
      await ctx.dialog.say({ id: line.id, speaker: friend.def.speaker, text: line.text }, { lockControls: true });
    }
    this.endTitle.textContent = `${def.emoji} ${full ? 'Hebat!' : 'Bagus!'}`;
    this.endCoins.textContent = coins > 0 ? `+${coins} 🪙` : '🙂';
    this.end.style.display = 'flex';
    return new Promise<boolean>((res) => {
      this.endResolve = res;
    });
  }

  private closeEnd(again: boolean): void {
    const r = this.endResolve;
    if (!r) return;
    this.endResolve = null;
    this.end.style.display = 'none';
    r(again);
  }

  /** Test helper: stop the running game as if the time was up. */
  abort(): void {
    this.endGame();
  }

  /** Test helper: tap one of the end card buttons. */
  pressEnd(again: boolean): void {
    this.closeEnd(again);
  }

  get endOpen(): boolean {
    return this.endResolve !== null;
  }

  private setPill(text: string): void {
    this.pill.style.display = 'flex';
    this.pill.textContent = text;
  }

  private updatePill(): void {
    const id = this.active;
    if (!id) return;
    const def = GAMES[id];
    if (this.hintOn && this.count === 0 && this.time < 7) return;
    this.hintOn = false;
    this.pill.textContent = def.pill.replace('{n}', String(this.count)).replace('{t}', String(def.total));
  }

  private hidePieces(): void {
    for (const b of this.balls) b.mesh.visible = false;
    for (const f of this.feathers) f.mesh.visible = false;
    for (const r of this.rings) r.visible = false;
  }

  // ---- Kejar Bola ------------------------------------------------------------------------------------------------------------

  private initBalls(): void {
    const A = BALL_AREA;
    this.balls.forEach((b, i) => {
      const a = (i / this.balls.length) * Math.PI * 2;
      b.mesh.position.set((A.x0 + A.x1) / 2 + Math.cos(a) * 3.6, 0.36, (A.z0 + A.z1) / 2 + Math.sin(a) * 3.2);
      const dir = a + 1.1;
      b.vx = Math.cos(dir) * 1.8;
      b.vz = Math.sin(dir) * 1.8;
      b.caught = false;
      b.pop = 0;
      b.mesh.scale.setScalar(1);
      b.mesh.visible = true;
    });
  }

  private updateBalls(dt: number): void {
    const ctx = this.ctx;
    const p = ctx.player.visualPosition;
    const A = BALL_AREA;
    for (const b of this.balls) {
      if (b.caught) {
        if (b.pop > 0) {
          b.pop -= dt * 3;
          b.mesh.scale.setScalar(Math.max(0.001, b.pop));
          if (b.pop <= 0) b.mesh.visible = false;
        }
        continue;
      }
      const m = b.mesh;
      const dx = m.position.x - p.x;
      const dz = m.position.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < 1.0 && p.y < 2.6) {
        b.caught = true;
        b.pop = 1;
        this.count++;
        ctx.sfx.coin();
        ctx.fx.sparkles.burst(m.position.x, 0.6, m.position.z, 14, 2.4, -1, { life: 0.7, up: 2, gravity: 3 });
        this.deps.friends[GAMES.bola.friend].cheer(1.0);
        continue;
      }
      // Run away a little from the child (always slower than the child's run) and wander.
      let sp = 1.9;
      if (d < 3.6) {
        const k = (3.6 - d) / 3.6;
        b.vx += (dx / (d || 1)) * k * 7 * dt;
        b.vz += (dz / (d || 1)) * k * 7 * dt;
        sp = 1.9 + k * 1.6;
      }
      const v = Math.hypot(b.vx, b.vz) || 1;
      b.vx = (b.vx / v) * Math.min(v, sp);
      b.vz = (b.vz / v) * Math.min(v, sp);
      if (v < 1.0) {
        b.vx *= 1.5 / v;
        b.vz *= 1.5 / v;
      }
      m.position.x += b.vx * dt;
      m.position.z += b.vz * dt;
      if (m.position.x < A.x0) { m.position.x = A.x0; b.vx = Math.abs(b.vx); }
      if (m.position.x > A.x1) { m.position.x = A.x1; b.vx = -Math.abs(b.vx); }
      if (m.position.z < A.z0) { m.position.z = A.z0; b.vz = Math.abs(b.vz); }
      if (m.position.z > A.z1) { m.position.z = A.z1; b.vz = -Math.abs(b.vz); }
      // Bounce a little and roll.
      m.position.y = 0.36 + Math.abs(Math.sin(this.time * 4 + m.position.x)) * 0.25;
      m.rotation.x += b.vz * dt * 2.5;
      m.rotation.z -= b.vx * dt * 2.5;
    }
    if (this.count >= GAMES.bola.total) this.endGame();
  }

  // ---- Tangkap Bulu ---------------------------------------------------------------------------------------------------------

  private respawnFeather(f: Feather): void {
    const A = FEATHER_AREA;
    f.x = A.x0 + Math.random() * (A.x1 - A.x0);
    f.z = A.z0 + Math.random() * (A.z1 - A.z0);
    // Never over the pedestal of the eagle.
    if (Math.hypot(f.x - 22.5, f.z + 14) < 1.7) f.x += 2.2;
    f.y = 6.5 + Math.random() * 2.5;
    f.wait = 0;
    f.mesh.visible = true;
  }

  private initFeathers(): void {
    this.feathers.forEach((f, i) => {
      this.respawnFeather(f);
      f.y = 3.2 + i * 1.3;
    });
  }

  private updateFeathers(dt: number): void {
    const ctx = this.ctx;
    const p = ctx.player.visualPosition;
    for (const f of this.feathers) {
      if (f.wait > 0) {
        f.wait -= dt;
        if (f.wait <= 0) this.respawnFeather(f);
        continue;
      }
      f.y -= dt * 1.15;
      f.ph += dt * 2.4;
      const sx = Math.sin(f.ph) * 0.5;
      const m = f.mesh;
      m.position.set(f.x + sx, f.y, f.z + Math.cos(f.ph * 0.7) * 0.3);
      m.rotation.set(Math.sin(f.ph) * 0.8, f.ph * 0.5, Math.cos(f.ph) * 0.8);
      const dx = m.position.x - p.x;
      const dz = m.position.z - p.z;
      if (dx * dx + dz * dz < 1.15 * 1.15 && f.y > 0.1 && f.y < p.y + 1.7 && f.y > p.y - 0.9) {
        this.count++;
        ctx.sfx.coin();
        ctx.fx.sparkles.burst(m.position.x, m.position.y, m.position.z, 12, 2.2, 0x74c0fc, { life: 0.6, up: 1.8, gravity: 2 });
        this.deps.friends[GAMES.bulu.friend].cheer(0.8);
        f.wait = 0.5;
        m.visible = false;
        continue;
      }
      if (f.y <= 0.08) {
        // Missed: it lands and fades; a new one falls soon.
        f.wait = 0.9;
        m.visible = false;
      }
    }
    if (this.count >= GAMES.bulu.total) this.endGame();
  }

  // ---- Balap Kolam ----------------------------------------------------------------------------------------------------------

  private initRings(): void {
    this.rings.forEach((r) => {
      r.visible = true;
      r.material = this.ringMatIdle;
    });
    this.rings[0].material = this.ringMatNext;
    const shark = this.deps.friends[GAMES.renang.friend];
    shark.goal = null;
  }

  private updateRings(dt: number): void {
    const swim = this.deps.swim;
    const shark = this.deps.friends[GAMES.renang.friend];
    const n = RINGS.length;
    // The child.
    if (swim.swimming && !swim.climbing && this.count < n) {
      const r = RINGS[this.count];
      const dx = swim.sx - r[0];
      const dz = swim.sz - r[1];
      const wy = swim.surfaceY + swim.sy;
      if (dx * dx + dz * dz < 1.25 * 1.25 && Math.abs(wy - RING_Y) < 1.0) {
        this.rings[this.count].material = this.ringMatDone;
        this.count++;
        this.ctx.sfx.coin();
        this.ctx.fx.sparkles.burst(r[0], RING_Y, r[1], 16, 2.2, 0xffd43b, { life: 0.7, up: 1.6, gravity: 1 });
        if (this.count < n) this.rings[this.count].material = this.ringMatNext;
      }
    }
    // The shark: one ring ahead at most, gentle speed; waits at the dock until the child is in the water.
    if (!this.sharkDone) {
      if (!swim.swimming && this.count === 0) {
        shark.goal = null;
      } else if (this.sharkRing < n) {
        const r = RINGS[this.sharkRing];
        if (this.sharkRing > this.count) {
          shark.goal = { x: shark.x, z: shark.z, speed: 0 }; // wait for the child
        } else {
          shark.goal = { x: r[0], z: r[1], speed: 2.5 };
          if (Math.hypot(shark.x - r[0], shark.z - r[1]) < 0.9) this.sharkRing++;
        }
      } else {
        this.sharkDone = true;
        this.sharkFirst = this.count < n;
        shark.goal = null;
      }
    }
    // Rings turn and bob.
    for (let i = 0; i < n; i++) {
      this.rings[i].position.y = RING_Y + Math.sin(this.time * 2 + i) * 0.05;
    }
    if (this.count >= n) this.endGame();
    void dt;
  }

  /** Per frame (rendered): game logic, pad animation, timeout. */
  update(dt: number): void {
    this.time += dt;
    for (const gm of this.gems) gm.rotation.y += dt * 2.2;
    for (const p of this.pads) {
      p.spr.position.y = (p.id === 'renang' ? 0.36 : 0.06) + 1.7 + Math.sin(this.time * 2.4 + p.g.position.x) * 0.12;
      const show = !this.engaged;
      p.g.visible = show;
      (p.disc.material as THREE.MeshBasicMaterial).opacity = 0.6 + 0.25 * Math.sin(this.time * 3);
    }
    const id = this.active;
    if (!id) return;
    if (id === 'bola') this.updateBalls(dt);
    else if (id === 'bulu') this.updateFeathers(dt);
    else this.updateRings(dt);
    this.updatePill();
    if (this.active && this.time > GAMES[id].limit) this.endGame();
  }

  /** Test hooks: positions of the things to touch. */
  info(): { active: GameId | null; count: number; total: number; engaged: boolean; endOpen: boolean; lastCoins: number; plays: Record<GameId, number>; pill: string; targets: { x: number; y: number; z: number }[]; sharkRing: number } {
    const id = this.active;
    const t: { x: number; y: number; z: number }[] = [];
    if (id === 'bola') for (const b of this.balls) if (!b.caught) t.push({ x: b.mesh.position.x, y: 0, z: b.mesh.position.z });
    if (id === 'bulu') for (const f of this.feathers) if (f.mesh.visible) t.push({ x: f.mesh.position.x, y: f.y, z: f.mesh.position.z });
    if (id === 'renang') for (let i = this.count; i < RINGS.length; i++) t.push({ x: RINGS[i][0], y: RING_Y, z: RINGS[i][1] });
    return { active: id, count: this.count, total: id ? GAMES[id].total : 0, engaged: this.engaged, endOpen: this.endOpen, lastCoins: this.lastCoins, plays: this.plays, pill: this.pill.textContent ?? '', targets: t, sharkRing: this.sharkRing };
  }

  dispose(): void {
    this.pill.remove();
    this.end.remove();
  }
}
