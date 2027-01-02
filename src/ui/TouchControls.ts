import type { Action } from '../input/Input';
import type { PlayerMode } from '../player/PlayerConfig';

/** One on-screen button. Layout is data so the Superglen layout (3 buttons in an arc) can swap in. */
export interface TouchButtonDef {
  action: Action;
  /** Inline SVG markup (no text: the player cannot read). */
  icon: string;
  color: string;
  /** CSS px hit target, must stay >= 80. */
  size: number;
  /** Distance of the button's right/bottom edge from the screen corner (safe area is added). */
  right: number;
  bottom: number;
  /** If set, the button hangs from the top edge instead of standing on the bottom edge. */
  top?: number;
  /** Optional: computes size/position from the visible viewport (overrides the static fields above). */
  place?: (m: ViewMetrics) => Placement;
}

const JUMP_ICON =
  '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 8 L54 32 H41 V56 H23 V32 H10 Z" fill="#fff" stroke="#fff" stroke-width="4" stroke-linejoin="round"/></svg>';

const INTERACT_ICON =
  '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M12 10 H52 A8 8 0 0 1 60 18 V38 A8 8 0 0 1 52 46 H34 L20 58 V46 H12 A8 8 0 0 1 4 38 V18 A8 8 0 0 1 12 10 Z" fill="#fff"/><circle cx="20" cy="28" r="4.5" fill="#e8453c"/><circle cx="32" cy="28" r="4.5" fill="#e8453c"/><circle cx="44" cy="28" r="4.5" fill="#e8453c"/></svg>';

// Lompat Barongsai: two stacked chevrons (jump + air jump).
const BARONGSAI_ICON =
  '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M10 32 L32 10 L54 32" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 54 L32 32 L54 54" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" opacity="0.85"/></svg>';

// Laser: lightning bolt.
const LASER_ICON =
  '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M38 4 L14 36 H28 L24 60 L50 26 H35 Z" fill="#fff" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>';

// Selang air: water drop (fire hose level only, replaces the bolt on the laser button).
const HOSE_ICON =
  '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 6 C32 6 14 28 14 40 A18 18 0 0 0 50 40 C50 28 32 6 32 6 Z" fill="#fff"/><path d="M24 42 A8 8 0 0 0 32 50" fill="none" stroke="#3aa6e8" stroke-width="4" stroke-linecap="round"/></svg>';

// Perisai: shield.
const SHIELD_ICON =
  '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 6 L54 14 V32 C54 45 45 54 32 59 C19 54 10 45 10 32 V14 Z" fill="#fff"/><path d="M32 16 L45 21 V32 C45 40 40 46 32 50 Z" fill="#1fb5a8" opacity="0.55"/></svg>';

const FLIGHT_ICON =
  '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 5 C22 15 23 24 24 30 L17 38 V51 L27 46 L32 56 L37 46 L47 51 V38 L40 30 C41 24 42 15 32 5 Z" fill="#fff"/><circle cx="32" cy="27" r="5" fill="#44b8f4"/></svg>';

// Sepeda: a bicycle bell (the jump button rings it while riding).
const BELL_ICON =
  '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 6 C20 6 14 16 14 28 V38 L8 48 H56 L50 38 V28 C50 16 44 6 32 6 Z" fill="#fff"/><circle cx="32" cy="54" r="5.5" fill="#fff"/><circle cx="32" cy="9" r="3.5" fill="#fff"/></svg>';

// Berubah: star.
const STAR_ICON =
  '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 5 L39.5 23 L59 24.5 L44 37 L48.8 56 L32 45.5 L15.2 56 L20 37 L5 24.5 L24.5 23 Z" fill="#ffe066" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>';

/** Visible page size and safe-area insets (CSS px). */
export interface ViewMetrics {
  w: number;
  h: number;
  insetTop: number;
  insetRight: number;
  insetBottom: number;
  insetLeft: number;
}

export interface Placement {
  size: number;
  right: number;
  bottom: number;
  top?: number;
}

/** Below this visible height the compact "short" arrangement is used (Safari with its bars shown). */
export const SHORT_HEIGHT = 360;
export const MIN_BUTTON = 80;
/** Touch buttons must stay out of the joystick zone (fraction of width, see TouchConfig.joystickZone). */
const JOYSTICK_ZONE = 0.45;

const isShort = (m: ViewMetrics): boolean => m.h < SHORT_HEIGHT;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** Jump is the biggest hit target; its visible disc is compact (CSS). */
function jumpSize(m: ViewMetrics): number {
  return isShort(m) ? 84 : 88;
}

/** Horizontal gap between the buttons of the short bottom row; shrinks (down to 6) when width is tight. */
function shortGap(m: ViewMetrics, buttons: number): number {
  const free = m.w * (1 - JOYSTICK_ZONE) - m.insetRight - 4;
  const used = SHORT_MARGIN + jumpSize(m) + (buttons - 1) * MIN_BUTTON;
  return clamp((free - used) / buttons, 6, 14);
}
const SHORT_MARGIN = 10;
const SHORT_BOTTOM = 10;
const SHORT_RAISE = 18;

/** Transform star: tucked neatly into top-right corner. */
function transformPlacement(m: ViewMetrics): Placement {
  return isShort(m)
    ? { size: MIN_BUTTON, right: 12, bottom: 0, top: 6 }
    : { size: MIN_BUTTON, right: 12, bottom: 0, top: 8 };
}

function jumpPlacement(m: ViewMetrics): Placement {
  return isShort(m)
    ? { size: jumpSize(m), right: SHORT_MARGIN, bottom: SHORT_BOTTOM }
    : { size: 88, right: 14, bottom: 14 };
}

function interactPlacement(m: ViewMetrics): Placement {
  if (!isShort(m)) return { size: MIN_BUTTON, right: 108, bottom: 16 };
  const g = shortGap(m, 2);
  return { size: MIN_BUTTON, right: SHORT_MARGIN + jumpSize(m) + g, bottom: SHORT_BOTTOM + 4 };
}

function laserPlacement(m: ViewMetrics): Placement {
  if (!isShort(m)) return { size: MIN_BUTTON, right: 108, bottom: 16 };
  const g = shortGap(m, 3);
  return { size: MIN_BUTTON, right: SHORT_MARGIN + jumpSize(m) + g, bottom: SHORT_BOTTOM };
}

/** Tall: cleanly above jump along the right edge. Short: compact corner arc. */
function shieldPlacement(m: ViewMetrics): Placement {
  if (!isShort(m)) return { size: MIN_BUTTON, right: 16, bottom: 106 };
  const g = shortGap(m, 3);
  return {
    size: MIN_BUTTON,
    right: SHORT_MARGIN + jumpSize(m) + g + MIN_BUTTON + g,
    bottom: SHORT_BOTTOM + SHORT_RAISE,
  };
}

/** Glen mode: Lompat (bottom-right) and Bicara/Ambil tucked right beside it. Jump must stay first. */
export const GLEN_BUTTONS: readonly TouchButtonDef[] = [
  { action: 'jump', icon: JUMP_ICON, color: '#ff9f1c', size: 88, right: 14, bottom: 14, place: jumpPlacement },
  { action: 'interact', icon: INTERACT_ICON, color: '#e8453c', size: 80, right: 108, bottom: 16, place: interactPlacement },
  { action: 'transform', icon: STAR_ICON, color: '#6c5ce7', size: 80, right: 12, bottom: 0, top: 8, place: transformPlacement },
];

/**
 * Superglen mode: compact corner cluster hugging the bottom-right edge so center-screen camera rotation is unobstructed.
 */
export const SUPERGLEN_BUTTONS: readonly TouchButtonDef[] = [
  { action: 'jump', icon: BARONGSAI_ICON, color: '#f2b705', size: 88, right: 14, bottom: 14, place: jumpPlacement },
  { action: 'laser', icon: LASER_ICON, color: '#e8453c', size: 80, right: 108, bottom: 16, place: laserPlacement },
  { action: 'shield', icon: SHIELD_ICON, color: '#1fa8b8', size: 80, right: 16, bottom: 106, place: shieldPlacement },
  { action: 'transform', icon: STAR_ICON, color: '#6c5ce7', size: 80, right: 12, bottom: 0, top: 8, place: transformPlacement },
];

// ---- Story layouts (every level except the test area) ----------------------------------------------
// Compact 2-column corner layout along the far right edge (`right <= 188 px`) leaving middle-right wide open for camera look!

function storyInteractPlacement(m: ViewMetrics): Placement {
  if (!isShort(m)) return interactPlacement(m);
  return { size: MIN_BUTTON, right: SHORT_MARGIN + jumpSize(m) + shortGap(m, 3), bottom: SHORT_BOTTOM + 4 };
}

/** Laser in the story set: tall = above Bicara; short = stacked directly above Bicara. */
function storyLaserPlacement(m: ViewMetrics): Placement {
  if (!isShort(m)) return { size: MIN_BUTTON, right: 106, bottom: 102 };
  const i = storyInteractPlacement(m);
  return { size: MIN_BUTTON, right: i.right, bottom: i.bottom + MIN_BUTTON + 4 };
}

const STORY_INTERACT: TouchButtonDef = { action: 'interact', icon: INTERACT_ICON, color: '#e8453c', size: 80, right: 108, bottom: 16, place: storyInteractPlacement };
const STORY_LASER: TouchButtonDef = { action: 'laser', icon: LASER_ICON, color: '#e8453c', size: 80, right: 106, bottom: 102, place: storyLaserPlacement };
const STORY_PUNCH: TouchButtonDef = {
  ...STORY_INTERACT, action: 'laser', color: '#e14826',
  icon: '<svg viewBox="0 0 64 64" fill="white" aria-hidden="true"><rect x="10" y="13" width="9" height="19" rx="4"/><rect x="22" y="8" width="9" height="22" rx="4"/><rect x="34" y="10" width="9" height="20" rx="4"/><rect x="46" y="15" width="9" height="17" rx="4"/><path d="M10 33 Q11 41 19 46 V55 H47 V48 Q55 43 55 35 H34 Q29 39 35 42 H43 V45 H34 Q25 43 30 33 Z"/></svg>',
};
const STORY_HOSE: TouchButtonDef = { ...STORY_LASER, icon: HOSE_ICON, color: '#2f8fe0' };
const STORY_SHIELD: TouchButtonDef = { action: 'shield', icon: SHIELD_ICON, color: '#1fa8b8', size: 80, right: 16, bottom: 106, place: shieldPlacement };
const STORY_FLIGHT: TouchButtonDef = { action: 'flight', icon: FLIGHT_ICON, color: '#438bfa', size: 80, right: 16, bottom: 192, place: (m) => isShort(m) ? { size: MIN_BUTTON, right: 12, bottom: 0, top: 90 } : { size: MIN_BUTTON, right: 16, bottom: 192 } };
const GLEN_JUMP = GLEN_BUTTONS[0];
const SUPERGLEN_JUMP = SUPERGLEN_BUTTONS[0];
const TRANSFORM = GLEN_BUTTONS[2];

/** What the current level allows on screen. */
export interface ControlProfile {
  /** The test area keeps its old full button sets (incl. the temporary Glen <-> Superglen star). */
  legacyTest: boolean;
  /** Show the "Berubah" star (only where the story allows the transformation). */
  transform: boolean;
  /** Unlocked skills (Superglen mode only). */
  laser: boolean;
  shield: boolean;
  flight: boolean;
  /** Riding a bike (Glen): the big button rings the bell instead of jumping. */
  bike: boolean;
  /** Fire hose level: the laser button shows a water drop. */
  hose?: boolean;
  silat?: boolean;
}

const BIKE_JUMP: TouchButtonDef = { action: 'jump', icon: BELL_ICON, color: '#2ec4b6', size: 104, right: 24, bottom: 24, place: jumpPlacement };

const layoutCache = new Map<string, readonly TouchButtonDef[]>();

/** Button set for a mode and profile. Results are cached: the same arguments return the same array. */
export function getLayout(mode: PlayerMode, p: ControlProfile): readonly TouchButtonDef[] {
  if (p.legacyTest) return mode === 'superglen' ? SUPERGLEN_BUTTONS : GLEN_BUTTONS;
  const bike = p.bike && mode === 'glen';
  const key = `${mode}|${p.transform ? 1 : 0}${bike ? 'b' : ''}${mode === 'superglen' ? `${p.laser ? 1 : 0}${p.shield ? 1 : 0}${p.flight ? 1 : 0}${p.silat ? 'p' : p.hose ? 'h' : ''}` : ''}`;
  let defs = layoutCache.get(key);
  if (!defs) {
    const list: TouchButtonDef[] = [];
    if (mode === 'superglen') {
      list.push(SUPERGLEN_JUMP);
      if (!p.silat) list.push(STORY_INTERACT);
      if (p.laser) list.push(p.silat ? STORY_PUNCH : p.hose ? STORY_HOSE : STORY_LASER);
      if (p.shield) list.push(STORY_SHIELD);
      if (p.flight) list.push(STORY_FLIGHT);
    } else {
      list.push(bike ? BIKE_JUMP : GLEN_JUMP, GLEN_BUTTONS[1]);
    }
    if (p.transform) list.push(TRANSFORM);
    defs = list;
    layoutCache.set(key, defs);
  }
  return defs;
}

/** DOM for the touch controls. Pure view: TouchSource owns all the event logic. */
export class TouchControls {
  readonly layer: HTMLDivElement;
  readonly buttons = new Map<Action, HTMLDivElement>();
  private readonly base: HTMLDivElement;
  private readonly knob: HTMLDivElement;
  private readonly hint: HTMLDivElement;
  private stickShown = false;
  private jets = false;
  private lastBx = NaN;
  private lastBy = NaN;
  private lastKx = NaN;
  private lastKy = NaN;

  constructor(
    root: HTMLElement,
    private readonly radius: number,
  ) {
    this.layer = div('touch-layer');

    this.hint = div('tc-hint');
    this.hint.appendChild(div('tc-knob'));
    this.hint.style.width = this.hint.style.height = `${radius * 2}px`;
    this.layer.appendChild(this.hint);

    this.base = div('tc-base');
    this.base.style.width = this.base.style.height = `${radius * 2}px`;
    this.knob = div('tc-knob');
    this.base.appendChild(this.knob);
    this.layer.appendChild(this.base);

    this.probe = div('tc-inset-probe');
    document.body.appendChild(this.probe);

    this.setLayout(GLEN_BUTTONS);
    root.appendChild(this.layer);

    window.addEventListener('resize', this.relayout);
    window.addEventListener('orientationchange', this.relayout);
    window.visualViewport?.addEventListener('resize', this.relayout);
  }

  private defs: readonly TouchButtonDef[] = [];
  private readonly pulsing = new Set<Action>();
  private readonly probe: HTMLDivElement;
  private relayoutTimer = 0;
  private lastW = 0;
  private lastH = 0;
  /**
   * Resize, orientation and visualViewport events (Safari fires them while its bars move) are coalesced into one
   * layout ~100 ms later, and skipped when the visible size did not change.
   */
  private readonly relayout = (): void => {
    if (this.relayoutTimer) return;
    this.relayoutTimer = window.setTimeout(() => {
      this.relayoutTimer = 0;
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (w === this.lastW && h === this.lastH) return;
      this.applyPlacement();
    }, 100);
  };

  private metrics(): ViewMetrics {
    const cs = getComputedStyle(this.probe);
    return {
      w: window.innerWidth,
      h: window.innerHeight,
      insetTop: parseFloat(cs.paddingTop) || 0,
      insetRight: parseFloat(cs.paddingRight) || 0,
      insetBottom: parseFloat(cs.paddingBottom) || 0,
      insetLeft: parseFloat(cs.paddingLeft) || 0,
    };
  }

  /** Position and size every button for the current visible viewport. */
  private applyPlacement(): void {
    this.lastW = window.innerWidth;
    this.lastH = window.innerHeight;
    const m = this.metrics();
    for (const d of this.defs) {
      const b = this.buttons.get(d.action);
      if (!b) continue;
      const p: Placement = d.place ? d.place(m) : d;
      b.style.width = b.style.height = `${Math.max(MIN_BUTTON, p.size)}px`;
      b.style.right = `calc(env(safe-area-inset-right) + ${p.right}px)`;
      if (p.top !== undefined) {
        b.style.top = `calc(env(safe-area-inset-top) + ${p.top}px)`;
        b.style.bottom = '';
      } else {
        b.style.bottom = `calc(env(safe-area-inset-bottom) + ${p.bottom}px)`;
        b.style.top = '';
      }
    }
  }

  /** Replace all buttons (Glen <-> Superglen). */
  setLayout(defs: readonly TouchButtonDef[]): void {
    for (const b of this.buttons.values()) b.remove();
    this.buttons.clear();
    this.defs = defs;
    for (const d of defs) {
      const b = div('tc-button');
      b.dataset.action = d.action;
      b.innerHTML = `<span class="tc-button-visual" style="background:${d.color}">${d.icon}</span>`;
      this.layer.appendChild(b);
      this.buttons.set(d.action, b);
      if (this.pulsing.has(d.action)) b.classList.add('pulse');
      if (d.action === 'flight' && this.jets) b.classList.add('jets');
    }
    this.applyPlacement();
  }

  /** Gently pulse a button ("press me now"), e.g. Bicara/Ambil while something is in reach. */
  setPulse(action: Action, on: boolean): void {
    if (on) this.pulsing.add(action);
    else this.pulsing.delete(action);
    this.buttons.get(action)?.classList.toggle('pulse', on);
  }

  /** Jet-booster state on the jump button (a glowing, flickering look while flying). Event driven: no per-frame DOM work. */
  setJets(on: boolean): void {
    this.jets = on;
    this.buttons.get('flight')?.classList.toggle('jets', on);
  }

  setPressed(action: Action, pressed: boolean): void {
    this.buttons.get(action)?.classList.toggle('pressed', pressed);
  }

  /** Show the stick with its base centered at (cx, cy) and the knob offset (kx, ky) in px. */
  showStick(cx: number, cy: number, kx: number, ky: number): void {
    const r = this.radius;
    if (!this.stickShown) {
      this.stickShown = true;
      this.base.style.display = 'block';
      this.hint.style.visibility = 'hidden';
    }
    // Whole pixels are enough and keep the strings (and the style writes) to the moves that matter.
    const bx = Math.round(cx - r);
    const by = Math.round(cy - r);
    if (bx !== this.lastBx || by !== this.lastBy) {
      this.lastBx = bx;
      this.lastBy = by;
      this.base.style.transform = `translate3d(${bx}px, ${by}px, 0)`;
    }
    const nx = Math.round(kx * 2) / 2;
    const ny = Math.round(ky * 2) / 2;
    if (nx !== this.lastKx || ny !== this.lastKy) {
      this.lastKx = nx;
      this.lastKy = ny;
      this.knob.style.transform = `translate3d(calc(-50% + ${nx}px), calc(-50% + ${ny}px), 0)`;
    }
  }

  hideStick(): void {
    if (!this.stickShown) return;
    this.stickShown = false;
    this.lastBx = this.lastBy = this.lastKx = this.lastKy = NaN;
    this.base.style.display = 'none';
    this.hint.style.visibility = 'visible';
  }

  dispose(): void {
    window.removeEventListener('resize', this.relayout);
    window.removeEventListener('orientationchange', this.relayout);
    window.visualViewport?.removeEventListener('resize', this.relayout);
    if (this.relayoutTimer) window.clearTimeout(this.relayoutTimer);
    this.probe.remove();
    this.layer.remove();
  }
}

function div(className: string): HTMLDivElement {
  const e = document.createElement('div');
  e.className = className;
  return e;
}
