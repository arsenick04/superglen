/**
 * Mode Foto & Pose Superglen — kid-friendly 3D photo booth over the live game world.
 *
 * Hides gameplay HUD clutter (`html.photo-mode`) while keeping camera orbit/zoom active so children can
 * pose Glen / Superglen (Hore, Halo, Lompat, Berubah), switch Kota Botanica's time of day (Pagi / Senja / Malam),
 * toggle a festive Superglen postcard frame, snap a crisp PNG screenshot, preview it as an instant Polaroid,
 * and download it straight to their device.
 */

import type { TimeOfDay } from '../world/Level';
import type { Sfx } from '../audio/Sfx';
import type { Haptics } from '../audio/Haptics';
import { bindTap } from './Scrollable';
import './paket2.css';

export interface PhotoModeDeps {
  ui: HTMLElement;
  sfx: Sfx;
  haptics: Haptics;
  canOpen: () => boolean;
  onOpenChange: (open: boolean) => void;
  /** Render one fresh WebGL frame synchronously and return the canvas element. */
  captureCanvas: () => HTMLCanvasElement;
  /** Play a fun pose emote or hop on the player. */
  onPose: (pose: 'cheer' | 'wave' | 'hop') => void;
  /** True when player is allowed to switch Glen <-> Superglen right now. */
  canTransform: () => boolean;
  onToggleMode: () => void;
  /** Optional time-of-day switcher when in Kota Botanica. */
  hasTimeOfDay: () => boolean;
  getTimeOfDay: () => TimeOfDay;
  setTimeOfDay: (mood: TimeOfDay) => void;
}

const ICO_CAMERA =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4l-1.5 2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-2.5L15 4H9zm3 4.5A4.5 4.5 0 1 1 7.5 13 4.5 4.5 0 0 1 12 8.5zm0 2a2.5 2.5 0 1 0 2.5 2.5A2.5 2.5 0 0 0 12 10.5z" fill="currentColor"/></svg>';
const ICO_CLOSE =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';

function mk<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export class PhotoMode {
  private readonly root: HTMLDivElement;
  private readonly flashEl: HTMLDivElement;
  private readonly todGroup: HTMLDivElement;
  private readonly todBtns: { mood: TimeOfDay; el: HTMLButtonElement }[] = [];
  private readonly btnMode: HTMLButtonElement;
  private readonly btnFrame: HTMLButtonElement;
  private readonly preview: HTMLDivElement;
  private readonly previewImg: HTMLImageElement;
  private readonly saveLink: HTMLAnchorElement;
  private readonly frameDecor: HTMLDivElement;
  private isOpen = false;
  private frameOn = true;
  private shotsTaken = 0;
  private lastDataUrl = '';
  private logoImg: HTMLImageElement | null = null;

  constructor(private readonly deps: PhotoModeDeps) {
    // Preload small logo for optional postcard watermark
    const li = new Image();
    li.src = `${import.meta.env.BASE_URL}img/logo.webp`;
    li.onload = () => {
      this.logoImg = li;
    };

    this.root = mk('div', 'photo-overlay');
    this.root.hidden = true;

    // Live viewfinder decorative postcard frame (toggled by user)
    this.frameDecor = mk('div', 'photo-frame-decor');
    this.frameDecor.append(mk('div', 'photo-frame-badge', 'SUPERGLEN • KOTA BOTANICA'));

    // White shutter flash
    this.flashEl = mk('div', 'photo-flash');

    // Top bar: hint + close button
    const topBar = mk('div', 'photo-top');
    topBar.append(mk('div', 'photo-hint', 'Geser layar untuk atur sudut kamera'));
    const closeBtn = mk('button', 'photo-close');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Keluar Mode Foto');
    closeBtn.innerHTML = ICO_CLOSE;
    bindTap(closeBtn, () => this.close());
    topBar.append(closeBtn);
    this.stopPass(topBar);

    // Bottom frosted toolbar
    const dock = mk('div', 'photo-dock');
    this.stopPass(dock);

    const poses = mk('div', 'photo-group');
    const mkPill = (label: string, onClick: () => void, cls = ''): HTMLButtonElement => {
      const b = mk('button', `photo-pill ${cls}`.trim(), label);
      b.type = 'button';
      bindTap(b, onClick);
      return b;
    };
    poses.append(
      mkPill('Hore!', () => {
        this.deps.onPose('cheer');
        this.deps.sfx.pop();
        this.deps.haptics.play('tap');
      }),
      mkPill('Halo!', () => {
        this.deps.onPose('wave');
        this.deps.sfx.pop();
        this.deps.haptics.play('tap');
      }),
      mkPill('Lompat!', () => {
        this.deps.onPose('hop');
        this.deps.haptics.play('rhythm');
      }),
    );
    this.btnMode = mkPill('Berubah', () => {
      this.deps.onToggleMode();
    }, 'accent');
    poses.append(this.btnMode);

    // Time of day group (shown in Kota Botanica)
    this.todGroup = mk('div', 'photo-group photo-tod-group');
    for (const [mood, label] of [
      ['day', 'Pagi'],
      ['sunset', 'Senja'],
      ['night', 'Malam'],
    ] as [TimeOfDay, string][]) {
      const b = mkPill(label, () => {
        this.deps.setTimeOfDay(mood);
        this.deps.sfx.blip();
        this.deps.haptics.play('tap');
        this.syncTod();
      });
      this.todGroup.append(b);
      this.todBtns.push({ mood, el: b });
    }

    // Frame toggle
    this.btnFrame = mkPill('Bingkai', () => {
      this.frameOn = !this.frameOn;
      this.deps.sfx.blip();
      this.syncFrame();
    });

    // Big Golden Shutter button
    const shutter = mk('button', 'photo-shutter');
    shutter.type = 'button';
    shutter.setAttribute('aria-label', 'Ambil Foto');
    shutter.innerHTML = ICO_CAMERA;
    bindTap(shutter, () => this.snap());

    dock.append(poses, this.todGroup, this.btnFrame, shutter);

    // Instant Polaroid Preview Modal
    this.preview = mk('div', 'photo-preview');
    this.preview.hidden = true;
    this.stopPass(this.preview);
    const polaroid = mk('div', 'photo-polaroid');
    this.previewImg = document.createElement('img');
    this.previewImg.className = 'photo-preview-img';
    this.previewImg.alt = 'Hasil Foto Superglen';
    const caption = mk('div', 'photo-polaroid-cap', 'Foto Keren Superglen!');
    const acts = mk('div', 'photo-preview-acts');
    this.saveLink = document.createElement('a');
    this.saveLink.className = 'photo-save-btn';
    this.saveLink.textContent = 'Simpan Foto';
    this.saveLink.download = 'superglen-foto.png';
    this.saveLink.addEventListener('click', () => {
      this.deps.sfx.coin();
    });
    const againBtn = mk('button', 'photo-again-btn', 'Foto Lagi');
    againBtn.type = 'button';
    bindTap(againBtn, () => {
      this.preview.hidden = true;
      this.deps.sfx.pop();
    });
    acts.append(this.saveLink, againBtn);
    polaroid.append(this.previewImg, caption, acts);
    this.preview.append(polaroid);

    this.root.append(this.frameDecor, this.flashEl, topBar, dock, this.preview);
    deps.ui.appendChild(this.root);

    window.addEventListener('keydown', (e) => {
      if (this.isOpen && e.code === 'Escape') {
        e.preventDefault();
        if (!this.preview.hidden) this.preview.hidden = true;
        else this.close();
      }
    });
  }

  private stopPass(el: HTMLElement): void {
    const stop = (e: Event): void => e.stopPropagation();
    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'touchstart', 'wheel']) {
      el.addEventListener(ev, stop);
    }
  }

  get openState(): boolean {
    return this.isOpen;
  }

  open(): void {
    if (this.isOpen || !this.deps.canOpen()) return;
    this.isOpen = true;
    this.preview.hidden = true;
    this.btnMode.hidden = !this.deps.canTransform();
    const hasTod = this.deps.hasTimeOfDay();
    this.todGroup.hidden = !hasTod;
    if (hasTod) this.syncTod();
    this.syncFrame();
    document.documentElement.classList.add('photo-mode');
    this.root.hidden = false;
    this.deps.sfx.pop();
    this.deps.haptics.play('tap');
    this.deps.onOpenChange(true);
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.preview.hidden = true;
    this.root.hidden = true;
    document.documentElement.classList.remove('photo-mode');
    this.deps.onOpenChange(false);
  }

  private syncTod(): void {
    const cur = this.deps.getTimeOfDay();
    for (const t of this.todBtns) t.el.classList.toggle('on', t.mood === cur);
  }

  private syncFrame(): void {
    this.btnFrame.classList.toggle('on', this.frameOn);
    this.frameDecor.hidden = !this.frameOn;
  }

  /** Capture a crisp snapshot from the live 3D WebGL canvas (+ optional Superglen postcard frame). */
  snap(): string {
    if (!this.isOpen) return '';
    this.deps.sfx.sparkle();
    this.deps.haptics.play('rhythm');

    // Trigger camera flash animation
    this.flashEl.classList.remove('flash');
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add('flash');

    const srcCanvas = this.deps.captureCanvas();
    const w = srcCanvas.width || 1280;
    const h = srcCanvas.height || 720;
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    if (ctx) {
      ctx.drawImage(srcCanvas, 0, 0, w, h);
      if (this.frameOn) {
        const pad = Math.max(10, Math.round(Math.min(w, h) * 0.022));
        // Festive golden inner border
        ctx.strokeStyle = 'rgba(255, 226, 106, 0.92)';
        ctx.lineWidth = Math.max(4, Math.round(pad * 0.35));
        ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

        // Watermark logo in bottom-left corner
        if (this.logoImg && this.logoImg.naturalWidth > 0) {
          const lh = Math.round(h * 0.16);
          const lw = Math.round((this.logoImg.naturalWidth / this.logoImg.naturalHeight) * lh);
          ctx.save();
          ctx.shadowColor = 'rgba(0,0,0,0.4)';
          ctx.shadowBlur = 12;
          ctx.drawImage(this.logoImg, pad * 1.8, h - lh - pad * 1.6, lw, lh);
          ctx.restore();
        }

        // Caption pill in bottom-right corner
        const pillH = Math.max(30, Math.round(h * 0.055));
        const fontPx = Math.max(14, Math.round(pillH * 0.48));
        ctx.font = `800 ${fontPx}px system-ui, sans-serif`;
        const label = 'SUPERGLEN • KOTA BOTANICA';
        const tw = ctx.measureText(label).width;
        const pw = tw + pillH * 1.1;
        const px = w - pw - pad * 1.8;
        const py = h - pillH - pad * 1.8;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.beginPath();
        ctx.roundRect(px, py, pw, pillH, pillH / 2);
        ctx.fill();
        ctx.strokeStyle = '#ffd23f';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = '#fff8dc';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, px + pw / 2, py + pillH / 2 + 1);
      }
    }

    let url = '';
    try {
      url = out.toDataURL('image/png');
    } catch {
      url = '';
    }
    this.shotsTaken++;
    this.lastDataUrl = url;

    if (url) {
      const now = new Date();
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
      this.previewImg.src = url;
      this.saveLink.href = url;
      this.saveLink.download = `superglen-foto-${stamp}.png`;
      this.preview.hidden = false;
    }
    return url;
  }

  debugHandle(): Record<string, unknown> {
    const self = this;
    return {
      get open() {
        return self.isOpen;
      },
      get frameOn() {
        return self.frameOn;
      },
      get shotsTaken() {
        return self.shotsTaken;
      },
      get hasPreview() {
        return !self.preview.hidden && self.lastDataUrl.startsWith('data:image/png');
      },
      show() {
        self.open();
      },
      hide() {
        self.close();
      },
      snap() {
        return self.snap().length > 0;
      },
    };
  }
}
