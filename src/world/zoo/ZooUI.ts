import * as THREE from 'three';
import type { FriendDef } from './ZooFriends';
import './zoo.css';

/** Binds a tap that survives the iOS touchstart preventDefault of the touch layer: pointerdown (+ Enter / Space on focus). */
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

function isolate(el: HTMLElement): void {
  for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'touchstart'] as const) {
    el.addEventListener(ev, (e) => e.stopPropagation());
  }
}

const STAR_SVG =
  '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 4 L40 23 L60 24.5 L45 38 L49.5 58 L32 47.5 L14.5 58 L19 38 L4 24.5 L24 23 Z" fill="#ffd23f" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><path d="M32 14 L36 25 L32 33 L28 25 Z" fill="#fff6b8" opacity="0.8"/></svg>';

/** The 3-choice snack card, the progress pill and the big finish title of the zoo (all plain HTML over the game). */
export class ZooUI {
  private readonly card: HTMLDivElement;
  private readonly cardTitle: HTMLDivElement;
  private readonly cardMsg: HTMLDivElement;
  private readonly buttons: HTMLButtonElement[] = [];
  private readonly hud: HTMLDivElement;
  private readonly hudGreet: HTMLSpanElement;
  private readonly hudFeed: HTMLSpanElement;
  private readonly title: HTMLDivElement;
  private resolve: ((ok: boolean) => void) | null = null;
  private def: FriendDef | null = null;
  private wrong = 0;
  private releasedLock = false;
  private readonly onKey = (e: KeyboardEvent): void => {
    if (!this.resolve) return;
    if (e.key >= '1' && e.key <= '3') {
      e.preventDefault();
      e.stopPropagation();
      this.pick(Number(e.key) - 1);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.close(false);
    }
  };

  constructor(parent: HTMLElement) {
    this.card = document.createElement('div');
    this.card.className = 'zoo-card';
    const panel = document.createElement('div');
    panel.className = 'zoo-card-panel';
    this.cardTitle = document.createElement('div');
    this.cardTitle.className = 'zoo-card-title';
    const x = document.createElement('button');
    x.className = 'zoo-x';
    x.type = 'button';
    x.setAttribute('aria-label', 'Nanti saja');
    x.textContent = '✕';
    bindTap(x, () => this.close(false));
    const row = document.createElement('div');
    row.className = 'zoo-card-row';
    for (let i = 0; i < 3; i++) {
      const b = document.createElement('button');
      b.className = 'zoo-snack';
      b.type = 'button';
      b.dataset.i = String(i);
      bindTap(b, () => this.pick(i));
      row.append(b);
      this.buttons.push(b);
    }
    this.cardMsg = document.createElement('div');
    this.cardMsg.className = 'zoo-card-msg';
    panel.append(x, this.cardTitle, row, this.cardMsg);
    this.card.append(panel);
    isolate(this.card);
    parent.append(this.card);

    this.hud = document.createElement('div');
    this.hud.className = 'zoo-hud';
    this.hud.style.display = 'none';
    const dot = document.createElement('span');
    dot.className = 'zoo-dot';
    this.hudGreet = document.createElement('span');
    const sep = document.createElement('span');
    sep.className = 'zoo-sep';
    sep.textContent = '|';
    this.hudFeed = document.createElement('span');
    this.hud.append(dot, this.hudGreet, sep, this.hudFeed);
    parent.append(this.hud);

    this.title = document.createElement('div');
    this.title.className = 'zoo-title';
    this.title.innerHTML = `${STAR_SVG}<div class="t1">Superglen Part 2:</div><div class="t2">Selesai!</div>`;
    parent.append(this.title);
  }

  get cardOpen(): boolean {
    return this.resolve !== null;
  }

  /** Progress pill: "Sahabat disapa n/8" and "Makanan n/8". */
  setProgress(greeted: number, fed: number, total: number, visible: boolean): void {
    this.hud.style.display = visible ? 'flex' : 'none';
    this.hudGreet.textContent = `🐾 Sahabat disapa ${greeted}/${total}`;
    this.hudFeed.textContent = `🍎 Makanan ${fed}/${total}`;
  }

  /** Big finish title (shown for the caller to time). */
  showTitle(on: boolean): void {
    this.title.classList.toggle('show', on);
  }

  /** Open the card for a friend; resolves true when the child picked the right snack, false when it was closed. */
  choose(def: FriendDef): Promise<boolean> {
    if (this.resolve) this.close(false);
    this.def = def;
    this.wrong = 0;
    this.cardTitle.innerHTML = '';
    this.cardTitle.append('Beri makanan sehat untuk ');
    const b = document.createElement('b');
    b.textContent = def.name;
    this.cardTitle.append(b, '!');
    this.cardMsg.textContent = 'Pilih makanan yang cocok untuknya.';
    def.snacks.forEach((s, i) => {
      const btn = this.buttons[i];
      btn.className = 'zoo-snack';
      btn.innerHTML = '';
      const e = document.createElement('span');
      e.className = 'e';
      e.textContent = s.emoji;
      const l = document.createElement('span');
      l.className = 'l';
      l.textContent = s.label;
      btn.append(e, l);
    });
    // The mouse must be free to click the cards (the game captures it for camera look); it is captured again on close.
    this.releasedLock = !!document.pointerLockElement && typeof document.exitPointerLock === 'function';
    if (this.releasedLock) document.exitPointerLock();
    this.card.style.display = 'flex';
    document.addEventListener('keydown', this.onKey, true);
    this.buttons[0].focus({ preventScroll: true });
    return new Promise<boolean>((res) => {
      this.resolve = res;
    });
  }

  /** Test helper: the index (0..2) of the right button of the open card, or -1. */
  get correctIndex(): number {
    return this.resolve && this.def ? this.def.correct : -1;
  }

  /** Pick button `i` (a tap, a key or a test). */
  pick(i: number): void {
    const def = this.def;
    if (!this.resolve || !def) return;
    const btn = this.buttons[i];
    if (!btn || btn.classList.contains('wrong')) return;
    if (i === def.correct) {
      btn.classList.add('right');
      this.close(true);
      return;
    }
    this.wrong++;
    btn.classList.add('wrong');
    this.cardMsg.textContent = `Hmm, ${def.name} belum mau itu. Coba yang lain ya!`;
    if (this.wrong >= 2) this.buttons[def.correct].classList.add('hint');
  }

  private close(ok: boolean): void {
    const r = this.resolve;
    this.resolve = null;
    document.removeEventListener('keydown', this.onKey, true);
    this.card.style.display = 'none';
    if (this.releasedLock) {
      this.releasedLock = false;
      try {
        const r2 = document.querySelector('canvas')?.requestPointerLock() as unknown;
        if (r2 instanceof Promise) r2.catch(() => undefined);
      } catch {
        // no gesture: the next click captures the mouse
      }
    }
    r?.(ok);
  }

  dispose(): void {
    document.removeEventListener('keydown', this.onKey, true);
    this.resolve = null;
    this.card.remove();
    this.hud.remove();
    this.title.remove();
  }
}

/** Little hearts that float up over a friend (a pool of sprites; nothing is created after the constructor). */
export class ZooHearts {
  private readonly sprites: THREE.Sprite[] = [];
  private readonly life: number[] = [];
  private readonly vx: number[] = [];
  private readonly tex: THREE.CanvasTexture;
  private readonly mats: THREE.SpriteMaterial[] = [];

  constructor(root: THREE.Group, count = 14) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = c.getContext('2d');
    if (g) {
      g.fillStyle = '#ff4d6d';
      g.strokeStyle = '#fff';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(32, 56);
      g.bezierCurveTo(2, 34, 8, 6, 32, 20);
      g.bezierCurveTo(56, 6, 62, 34, 32, 56);
      g.fill();
      g.stroke();
    }
    this.tex = new THREE.CanvasTexture(c);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    for (let i = 0; i < count; i++) {
      const m = new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
      const s = new THREE.Sprite(m);
      s.visible = false;
      s.renderOrder = 20;
      root.add(s);
      this.sprites.push(s);
      this.mats.push(m);
      this.life.push(0);
      this.vx.push(0);
    }
  }

  /** `n` hearts rising from (x, y, z). */
  burst(x: number, y: number, z: number, n = 5): void {
    let left = n;
    for (let i = 0; i < this.sprites.length && left > 0; i++) {
      if (this.life[i] > 0) continue;
      this.life[i] = 1.4 + Math.random() * 0.5;
      this.vx[i] = (Math.random() - 0.5) * 0.7;
      const s = this.sprites[i];
      s.position.set(x + (Math.random() - 0.5) * 0.9, y + Math.random() * 0.3, z + (Math.random() - 0.5) * 0.9);
      s.scale.setScalar(0.2);
      s.visible = true;
      left--;
    }
  }

  update(dt: number): void {
    for (let i = 0; i < this.sprites.length; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const s = this.sprites[i];
      if (this.life[i] <= 0) {
        s.visible = false;
        continue;
      }
      s.position.y += dt * 1.0;
      s.position.x += this.vx[i] * dt;
      const k = Math.min(1, (1.6 - this.life[i]) * 4);
      s.scale.setScalar(0.25 + 0.45 * k);
      this.mats[i].opacity = Math.min(1, this.life[i] * 1.6);
    }
  }

  dispose(): void {
    this.tex.dispose();
    for (const m of this.mats) m.dispose();
  }
}
