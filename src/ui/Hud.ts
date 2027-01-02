import { Quality } from '../core/Quality';
import { fpsPref } from '../core/FpsPref';
import { startGate } from '../core/StartGate';
import { touchMode } from '../core/TouchMode';
import { QuizIcons } from './QuizIcons';
import { padGlyph } from './PadGlyphs';

/** Long-press on the start-screen logo (touch) opens the parents' page after this long. */
const PARENTS_HOLD_MS = 3000;

const TAP_ICON =
  '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="rgba(255,255,255,0.2)" stroke="#ffe88a" stroke-width="2.5"/><path d="M19.5 14.5 L34.5 24 L19.5 33.5 Z" fill="#fff" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/></svg>';

const ROTATE_ICON =
  '<svg viewBox="0 0 120 120" aria-hidden="true">' +
  '<defs>' +
  '<linearGradient id="rp-screen" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#38bdf8"/><stop offset="65%" stop-color="#7dd3fc"/><stop offset="100%" stop-color="#fde68a"/></linearGradient>' +
  '<linearGradient id="rp-arc" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffe566"/><stop offset="100%" stop-color="#ff8c2b"/></linearGradient>' +
  '</defs>' +
  '<path class="rotate-arc" d="M24 88 A44 44 0 0 0 96 88" fill="none" stroke="url(#rp-arc)" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="6 7"/>' +
  '<path class="rotate-arrow" d="M90 80 L98 89 L87 94" fill="none" stroke="#ffd23f" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>' +
  '<g class="rotate-phone">' +
  '<rect x="37" y="16" width="46" height="78" rx="11" fill="#0f172a" stroke="#e2e8f0" stroke-width="3.2"/>' +
  '<rect x="42" y="22" width="36" height="66" rx="7" fill="url(#rp-screen)"/>' +
  '<circle cx="67" cy="34" r="5" fill="#fff7b2" opacity="0.95"/>' +
  '<path d="M42 74 Q54 63 66 72 T78 70 L78 88 L42 88 Z" fill="#34d399"/>' +
  '<path d="M42 79 Q56 71 78 78 L78 88 L42 88 Z" fill="#10b981"/>' +
  '<rect x="52" y="25" width="16" height="3.6" rx="1.8" fill="#0f172a"/>' +
  '<path d="M45 27 L58 27 L45 50 Z" fill="#fff" opacity="0.22"/>' +
  '</g>' +
  '</svg>';

/**
 * DOM HUD overlay: FPS meter, PC start/help card, touch start screen, rotate-phone screen.
 * Mounted in the #ui root. All text is Indonesian. The DOM is only touched when something changes.
 */
const TIER_LABEL = { high: 'T', medium: 'S', low: 'R', tv: 'TV' } as const;

export class Hud {
  private lastTierShown = '';
  private readonly fpsEl: HTMLDivElement | null;
  private readonly card: HTMLDivElement;
  private readonly bar: HTMLDivElement;
  private readonly barPc: HTMLDivElement;
  private readonly barPad: HTMLDivElement;
  private readonly canLock: boolean;
  private readonly list: HTMLUListElement | HTMLDivElement;
  private lastFpsShown = -1;
  private story = false;
  private transformHelp = false;
  private skillsState = { silat: false, laser: false, shield: false, fly: false, flightToggle: true };
  private skillLines: string[] = [];
  private dismissed = false;
  /** The parents' page (set by the game). Opened by the logo long-press and the small gear on the PC help card. */
  onParents: (() => void) | null = null;
  /** Runs the opening cinematic before the start gate unlocks story/audio. */
  onBeforeStart: (() => Promise<void>) | null = null;
  private starting = false;
  private holdTimer = 0;
  private holdStart = 0;
  private suppressTap = false;

  constructor(
    private readonly root: HTMLElement,
    private readonly canvas: HTMLElement,
  ) {
    this.canLock = typeof canvas.requestPointerLock === 'function' && 'pointerLockElement' in document;

    const showFps = new URLSearchParams(window.location.search).get('fps') !== '0';
    if (showFps) {
      this.fpsEl = el('div', 'hud-fps', 'FPS --');
      root.appendChild(this.fpsEl);
      const pill = this.fpsEl;
      fpsPref.onChange((v) => { pill.style.display = v ? '' : 'none'; });
    } else {
      this.fpsEl = null;
    }

    const card = el('div', 'hud-card');
    card.appendChild(el('div', 'hud-start', 'Klik untuk lanjut'));
    this.list = el('ul', 'hud-controls');
    card.appendChild(this.list);
    // Discreet gear for the parents' page (PC: the card is only visible while the mouse is free).
    const gear = el('button', 'hud-gear');
    gear.innerHTML = QuizIcons.gear;
    gear.setAttribute('aria-label', 'Untuk orang tua');
    gear.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.onParents?.();
    });
    card.appendChild(gear);
    root.appendChild(card);
    this.card = card;

    // Compact live control strip visible during play on PC and Controller (hidden on touch/TV).
    this.bar = el('div', 'hud-bar');
    this.bar.style.display = 'none';
    this.barPc = el('div', 'hud-bar-row hud-bar-pc');
    this.barPad = el('div', 'hud-bar-row hud-bar-pad');
    this.bar.append(this.barPc, this.barPad);
    root.appendChild(this.bar);
    this.setStoryHelp(false);

    this.buildStartScreen();

    if (this.canLock) {
      document.addEventListener('pointerlockchange', this.onLockChange);
    } else {
      // No pointer lock (e.g. some browsers): start after the first click or key press.
      const dismiss = (): void => {
        this.dismissed = true;
        this.syncCard();
        if (!touchMode.active) this.beginStart();
      };
      window.addEventListener('mousedown', dismiss, { once: true });
      window.addEventListener('keydown', dismiss, { once: true });
    }

    // Rotate-phone screen: always in the DOM, CSS shows it only for touch UI in portrait.
    const rotate = el('div', 'rotate-overlay');
    rotate.append(el('div', 'rotate-glow g1'), el('div', 'rotate-glow g2'));
    const rCard = el('div', 'rotate-card');
    const rBadge = el('div', 'rotate-badge');
    const rAvatar = document.createElement('img');
    rAvatar.className = 'rotate-avatar';
    rAvatar.src = `${import.meta.env.BASE_URL}portraits/superglen.webp`;
    rAvatar.alt = 'Superglen';
    rAvatar.draggable = false;
    rBadge.append(rAvatar, el('span', 'rotate-brand', 'SUPERGLEN'));
    const rStage = el('div', 'rotate-stage');
    const ri = el('div', 'rotate-icon');
    ri.innerHTML = ROTATE_ICON;
    rStage.append(el('div', 'rotate-ring'), ri);
    rCard.append(
      rBadge,
      rStage,
      el('div', 'rotate-text', 'Putar HP ke samping'),
      el('div', 'rotate-sub', 'Miringkan layar agar petualangan lebih luas & seru!'),
      el('div', 'rotate-pill'),
    );
    rotate.appendChild(rCard);
    root.appendChild(rotate);

    touchMode.onChange(() => this.syncMode());
  }

  /** Key help on the PC card: the test area shows the temporary transform key, story levels the real ones. */
  setStoryHelp(story: boolean): void {
    this.story = story;
    this.renderHelp();
  }

  /** Story levels: show "Q: berubah" once the child may switch Glen <-> Superglen. */
  setTransformHelp(on: boolean): void {
    if (on === this.transformHelp) return;
    this.transformHelp = on;
    this.renderHelp();
  }

  /** Extra key lines for the skills the story has unlocked so far. */
  setSkillHelp(sk: { laser: boolean; shield: boolean; fly: boolean }, flightToggle = true, silat = false): void {
    const lines: string[] = [];
    if (sk.fly) lines.push('Tahan Spasi: terbang');
    if (sk.fly && flightToggle) lines.push('F: mode terbang (tekan lagi untuk turun)');
    if (sk.laser) lines.push(silat ? 'J atau klik kiri: pukul' : 'J atau klik kiri: laser');
    if (sk.shield) lines.push('K atau klik kanan: perisai');
    if (
      lines.join() === this.skillLines.join() &&
      sk.laser === this.skillsState.laser &&
      sk.shield === this.skillsState.shield &&
      sk.fly === this.skillsState.fly &&
      flightToggle === this.skillsState.flightToggle
    ) {
      return;
    }
    this.skillsState = { silat, laser: sk.laser, shield: sk.shield, fly: sk.fly, flightToggle };
    this.skillLines = lines;
    this.renderHelp();
  }

  private renderHelp(): void {
    const lines = this.skillsState.silat ? ['A / D atau panah: maju dan mundur', 'Spasi: lompat'] : this.story
      ? ['W A S D atau panah: jalan', 'Mouse: putar kamera', 'Spasi: lompat', 'E: tekan / bicara / ambil']
      : ['W A S D atau panah: jalan', 'Spasi: lompat', 'E: berubah jadi Superglen', 'Mouse: putar kamera'];
    if (this.story && this.transformHelp) lines.push('Q: berubah');
    lines.push(...this.skillLines);
    if (!this.skillsState.silat) lines.push('M: peta');
    lines.push('Esc: lepas kursor');
    this.list.replaceChildren(...lines.map((t) => el('li', '', t)));

    // Live compact control strip for PC & Controller while playing.
    const pcItems: [string, string][] = [
      ['WASD', 'Jalan'],
      ['Spasi', 'Lompat'],
    ];
    if (!this.skillsState.silat) pcItems.push(['E', 'Aksi']);
    if (this.story && this.transformHelp) pcItems.push(['Q', 'Berubah']);
    if (this.skillsState.fly && this.skillsState.flightToggle) pcItems.push(['F', 'Terbang']);
    if (this.skillsState.laser) pcItems.push(['J', this.skillsState.silat ? 'Pukul' : 'Laser']);
    if (this.skillsState.shield) pcItems.push(['K', 'Perisai']);
    if (this.story && !this.skillsState.silat) pcItems.push(['M', 'Peta']);
    this.barPc.innerHTML = pcItems.map(([k, lbl]) => `<span class="hb-item"><kbd>${k}</kbd>${lbl}</span>`).join('');

    const padItems: [string, string][] = [
      ['<kbd>L</kbd>', 'Jalan'],
      [`<span class="hb-g">${padGlyph('cross')}</span>`, 'Lompat'],
    ];
    if (!this.skillsState.silat) padItems.push([`<span class="hb-g">${padGlyph('square')}</span>`, 'Aksi']);
    if (this.story && this.transformHelp) padItems.push([`<span class="hb-g">${padGlyph('triangle')}</span>`, 'Berubah']);
    if (this.skillsState.fly && this.skillsState.flightToggle) padItems.push(['<kbd>R1</kbd>', 'Terbang']);
    if (this.skillsState.laser) padItems.push(['<kbd>R2</kbd>', this.skillsState.silat ? 'Pukul' : 'Laser']);
    if (this.skillsState.shield) padItems.push(['<kbd>L2</kbd>', 'Perisai']);
    this.barPad.innerHTML = padItems.map(([k, lbl]) => `<span class="hb-item">${k}${lbl}</span>`).join('');
  }

  /** Call whenever the game's fps value is refreshed; the DOM is only written when it changed. */
  setFps(fps: number): void {
    if (!this.fpsEl) return;
    const tier = Quality.tier;
    if (fps === this.lastFpsShown && tier === this.lastTierShown) return;
    this.lastFpsShown = fps;
    this.lastTierShown = tier;
    this.fpsEl.textContent = `FPS ${fps} ${TIER_LABEL[tier]}`;
  }

  private syncMode(): void {
    this.syncCard();
  }

  /**
   * Full-screen logo start screen for PC and touch. On PC it ignores pointer events so the first
   * click lands on the canvas (pointer lock needs that gesture); on touch it takes the tap itself.
   */
  private buildStartScreen(): void {
    const o = el('div', 'start-overlay');
    const fallback = el('div', 'start-title', 'Superglen');
    fallback.style.display = 'none';
    const img = document.createElement('img');
    img.className = 'start-logo';
    img.alt = 'Superglen';
    img.draggable = false;
    img.decoding = 'async';
    img.addEventListener('error', () => {
      img.style.display = 'none';
      fallback.style.display = '';
    });
    img.src = `${import.meta.env.BASE_URL}img/logo.webp`;
    const hint = el('div', 'start-hint');
    hint.appendChild(el('span', 'start-shine'));
    const icon = el('div', 'start-icon');
    icon.innerHTML = TAP_ICON;
    hint.appendChild(icon);
    hint.appendChild(el('span', 'start-text start-text-touch', 'Ketuk untuk mulai'));
    hint.appendChild(el('span', 'start-text start-text-pc', 'Klik untuk mulai'));
    const padText = el('span', 'start-text start-text-pad');
    padText.append(el('span', 'start-pad-glyph'), document.createTextNode('Tekan tombol untuk mulai'));
    (padText.firstChild as HTMLElement).innerHTML = padGlyph('cross');
    hint.appendChild(padText);
    const bg = el('div', 'start-bg');
    const bgArt = document.createElement('img');
    bgArt.className = 'start-bg-art';
    bgArt.alt = '';
    bgArt.draggable = false;
    bgArt.setAttribute('aria-hidden', 'true');
    bgArt.src = `${import.meta.env.BASE_URL}img/start-bg.webp`;
    bg.append(bgArt, el('div', 'start-vignette'), el('div', 'start-rays'));
    for (const c of ['s1', 's2', 's3', 's4', 's5', 's6']) bg.append(el('div', `start-spark ${c}`));
    const stage = el('div', 'start-stage');
    stage.append(el('div', 'start-logo-glow'), img, fallback);
    const badge = el('div', 'start-badge', 'KOTA BOTANICA • PETUALANGAN 3D');
    o.append(bg, badge, stage, hint);
    // Long-press on the logo (3 s): the parents' page. The release of such a press must not start the game.
    for (const target of [img, fallback]) {
      target.addEventListener('pointerdown', () => {
        if (!touchMode.active) return;
        this.holdStart = performance.now();
        window.clearTimeout(this.holdTimer);
        this.holdTimer = window.setTimeout(() => {
          this.suppressTap = true;
          this.onParents?.();
        }, PARENTS_HOLD_MS);
      });
      const cancel = (): void => {
        window.clearTimeout(this.holdTimer);
        if (this.holdStart > 0 && performance.now() - this.holdStart > 800) this.suppressTap = true;
        this.holdStart = 0;
      };
      target.addEventListener('pointerup', cancel);
      target.addEventListener('pointercancel', cancel);
      target.addEventListener('pointerleave', cancel);
    }
    // pointerup (a real user gesture on iOS) rather than pointerdown: audio/fullscreen need it.
    o.addEventListener('pointerup', () => {
      if (this.suppressTap) {
        this.suppressTap = false;
        return;
      }
      if (touchMode.active) this.onStartTap();
    });
    this.root.appendChild(o);
    startGate.onStart(() => {
      o.classList.add('leaving');
      // Remove immediately: the opening cinematic is already covering the page, and
      // leaving the start screen mounted can flash it again on the final video frame.
      o.remove();
      this.syncCard();
    });
  }

  private readonly onStartTap = (): void => {
    try {
      const p = document.documentElement.requestFullscreen?.() as Promise<void> | undefined;
      p?.catch?.(() => undefined);
    } catch {
      // iPhone Safari has no fullscreen API; ignore.
    }
    this.beginStart();
  };

  /** The title menu picked a game: this tap is the start (same as the old start tap; also asks for the mouse on PC). */
  startFromMenu(): void {
    if (touchMode.active) this.onStartTap();
    else {
      try {
        const r = this.canvas.requestPointerLock() as unknown;
        if (r instanceof Promise) r.catch(() => undefined);
      } catch {
        // the card asks for a click later
      }
      this.beginStart();
    }
  }

  private readonly onLockChange = (): void => {
    if (document.pointerLockElement === this.canvas && !touchMode.active) this.beginStart();
    this.syncCard();
  };

  private readonly beginStart = (): void => {
    if (this.starting || startGate.started) return;
    this.starting = true;
    void (async () => {
      try {
        await this.onBeforeStart?.();
      } finally {
        startGate.start();
      }
    })();
  };

  private syncCard(): void {
    const locked = this.canLock && document.pointerLockElement === this.canvas;
    const cardHidden = touchMode.active || locked || this.dismissed || !startGate.started;
    this.card.style.display = cardHidden ? 'none' : '';
    // Show compact live control strip while playing on PC or Controller (never on touch or before start).
    this.bar.style.display = !touchMode.active && startGate.started ? '' : 'none';
  }
}

function el(tag: string, className: string, text?: string): HTMLDivElement {
  const e = document.createElement(tag) as HTMLDivElement;
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}
