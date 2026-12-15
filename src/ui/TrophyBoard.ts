/**
 * Papan Trofi & Rekor Mini-Game — kid-friendly trophy showcase and mini-game medal board.
 *
 * Automatically computes unlocked adventure trophies and mini-game medals (Emas / Perak / Perunggu)
 * directly from SaveStore so existing saves get instant credit without extra storage bloat.
 */

import type { SaveStore } from '../core/Save';
import type { Sfx } from '../audio/Sfx';
import type { Haptics } from '../audio/Haptics';
import { flow } from '../world/progress';
import { attachScroll, bindTap, type ScrollHandle } from './Scrollable';
import './paket4.css';

export interface TrophyBoardDeps {
  save: SaveStore;
  sfx: Sfx;
  haptics: Haptics;
  canOpen: () => boolean;
  onOpenChange: (open: boolean) => void;
}

type MedalTier = 'gold' | 'silver' | 'bronze' | 'none';

interface MinigameRecordDef {
  readonly id: string;
  readonly title: string;
  readonly portrait: string;
  readonly accent: string;
  readonly describe: (save: SaveStore) => { value: string; sub: string; tier: MedalTier };
}

interface TrophyDef {
  readonly id: string;
  readonly title: string;
  readonly desc: string;
  readonly hint: string;
  readonly portrait: string;
  readonly accent: string;
  readonly check: (save: SaveStore) => boolean;
}

const MEDAL_LABELS: Record<MedalTier, string> = {
  gold: 'Medali Emas',
  silver: 'Medali Perak',
  bronze: 'Medali Perunggu',
  none: 'Belum Ada Rekor',
};

const MINIGAME_RECORDS: readonly MinigameRecordDef[] = [
  {
    id: 'cheetah',
    title: 'Balap Cheetah',
    portrait: 'cheetah_lincah',
    accent: '#f59e0b',
    describe: (save) => {
      const sec = save.data.records.cheetahSec;
      if (sec <= 0) return { value: '--', sub: 'Lari cepat di Padang Savana!', tier: 'none' };
      const tier: MedalTier = sec <= 45 ? 'gold' : sec <= 65 ? 'silver' : 'bronze';
      return { value: `${sec.toFixed(1)} dtk`, sub: 'Waktu Tercepat', tier };
    },
  },
  {
    id: 'giraffe',
    title: 'Petik Buah',
    portrait: 'jerapah_serakah',
    accent: '#22c55e',
    describe: (save) => {
      const best = save.data.records.giraffeBest;
      if (best <= 0) return { value: '--', sub: 'Panen buah di Kebun Bukit!', tier: 'none' };
      const tier: MedalTier = best >= 18 ? 'gold' : best >= 12 ? 'silver' : 'bronze';
      return { value: `${best} buah`, sub: 'Panen Terbanyak', tier };
    },
  },
  {
    id: 'shark',
    title: 'Renang Hiu',
    portrait: 'hiu_biru',
    accent: '#0284c7',
    describe: (save) => {
      const sec = save.data.records.sharkSec;
      if (sec <= 0) return { value: '--', sub: 'Berenang di Pantai Botanica!', tier: 'none' };
      const tier: MedalTier = sec <= 50 ? 'gold' : sec <= 70 ? 'silver' : 'bronze';
      return { value: `${sec.toFixed(1)} dtk`, sub: 'Renang Tercepat', tier };
    },
  },
  {
    id: 'dolphin',
    title: 'Lumba-Lumba',
    portrait: 'lumba',
    accent: '#06b6d4',
    describe: (save) => {
      const stars = save.data.records.dolphinStars;
      const rings = save.data.records.dolphinRings;
      if (stars <= 0 && !save.isChapterDone('bab13')) {
        return { value: '--', sub: 'Tampil di Kolam Kebun Binatang!', tier: 'none' };
      }
      const effStars = Math.max(1, stars);
      const tier: MedalTier = effStars >= 3 ? 'gold' : effStars >= 2 ? 'silver' : 'bronze';
      const val = rings > 0 ? `${'★'.repeat(effStars)} · ${rings}` : '★'.repeat(effStars);
      return { value: val, sub: rings > 0 ? 'Bintang & Cincin Terbaik' : 'Atraksi Selesai', tier };
    },
  },
];

const TROPHIES: readonly TrophyDef[] = [
  {
    id: 'lab',
    title: 'Pahlawan Baru',
    desc: 'Menemukan Lab Rahasia Nino dan berubah menjadi Superglen!',
    hint: 'Selesaikan Chapter 1 (Lab Rahasia)',
    portrait: 'superglen',
    accent: '#ef4444',
    check: (s) => s.isChapterDone('bab1'),
  },
  {
    id: 'hangar',
    title: 'Jagoan Barongsai',
    desc: 'Lulus latihan Lompat Irama, terbang, laser, dan perisai!',
    hint: 'Selesaikan Chapter 2 (Hangar Latihan)',
    portrait: 'nino',
    accent: '#38bdf8',
    check: (s) => s.isChapterDone('bab2'),
  },
  {
    id: 'pasar',
    title: 'Penjaga Pasar',
    desc: 'Menjinakkan Curut Cemberut dan menenangkan Pasar Botanica!',
    hint: 'Selesaikan Chapter 3 (Pasar)',
    portrait: 'curut_cemberut',
    accent: '#f59e0b',
    check: (s) => s.isChapterDone('bab3'),
  },
  {
    id: 'detektif',
    title: 'Detektif Cilik',
    desc: 'Mengumpulkan semua petunjuk rahasia bersama Aara!',
    hint: 'Selesaikan Chapter 4 (Detektif)',
    portrait: 'aara',
    accent: '#ec4899',
    check: (s) => s.isChapterDone('bab4'),
  },
  {
    id: 'hewan_kota',
    title: 'Sahabat Hewan',
    desc: 'Menjinakkan Ular Melar dan Tikus Rakus dengan lembut!',
    hint: 'Selesaikan Chapter 5 & 6',
    portrait: 'ular_melar',
    accent: '#22c55e',
    check: (s) => s.isChapterDone('bab5') && s.isChapterDone('bab6'),
  },
  {
    id: 'langit_hutan',
    title: 'Penjaga Langit & Hutan',
    desc: 'Menolong Elang Belang dan Gorilla Gembira!',
    hint: 'Selesaikan Chapter 7 & 8',
    portrait: 'elang_belang',
    accent: '#6366f1',
    check: (s) => s.isChapterDone('bab7') && s.isChapterDone('bab8'),
  },
  {
    id: 'pesta_zoo',
    title: 'Juara Pesta Sahabat',
    desc: 'Menyapa dan merayakan pesta ceria di Kebun Binatang Botanica!',
    hint: 'Selesaikan Chapter 12 (Kebun Binatang)',
    portrait: 'gorilla_gembira',
    accent: '#a855f7',
    check: (s) => s.isChapterDone('bab12'),
  },
  {
    id: 'pintar',
    title: 'Bintang Pintar',
    desc: 'Menyelesaikan 5 Tantangan Pintar bersama Nino!',
    hint: 'Selesaikan 5 Tantangan Pintar',
    portrait: 'nino',
    accent: '#eab308',
    check: (s) => s.data.quiz.challenges >= 5,
  },
  {
    id: 'kolektor',
    title: 'Kolektor Koin',
    desc: 'Mengumpulkan banyak koin berkilau di seluruh Kota Botanica!',
    hint: 'Ambil 20 koin kota atau kumpulkan 100 koin',
    portrait: 'superglen',
    accent: '#f97316',
    check: (s) => s.data.city.coins.length >= 20 || s.data.quiz.coins >= 100,
  },
  {
    id: 'penolong',
    title: 'Penolong Warga',
    desc: 'Membantu warga Kota Botanica menyelesaikan misi harian!',
    hint: 'Selesaikan 3 misi warga kota',
    portrait: 'walikota',
    accent: '#14b8a6',
    check: (s) => s.data.city.missions.length >= 3,
  },
];

const CLOSE_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 L18 18 M18 6 L6 18" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';

const LOCK_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="3" fill="currentColor"/><path d="M8 11 V8 a4 4 0 0 1 8 0 v3" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>';

const MEDAL_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3 H17 L15 9 H9 Z" fill="currentColor" opacity="0.72"/><circle cx="12" cy="15" r="6.5" fill="currentColor"/><path d="M12 11.4 L13.1 13.7 L15.6 14 L13.8 15.8 L14.2 18.2 L12 17 L9.8 18.2 L10.2 15.8 L8.4 14 L10.9 13.7 Z" fill="#fff"/></svg>';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export class TrophyBoard {
  readonly element: HTMLDivElement;
  private isOpen = false;
  private scroll: ScrollHandle | null = null;
  private readonly bodyEl: HTMLDivElement;
  private readonly bodyWrap: HTMLDivElement;
  private readonly countEl: HTMLSpanElement;
  private readonly barFill: HTMLDivElement;
  private readonly toastEl: HTMLDivElement;
  private toastTimer = 0;

  constructor(
    root: HTMLElement,
    private readonly deps: TrophyBoardDeps,
  ) {
    this.element = el('div', 'trophy-overlay');
    this.element.hidden = true;
    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'touchstart', 'wheel']) {
      this.element.addEventListener(ev, (e) => e.stopPropagation());
    }

    const shell = el('div', 'trophy-shell');

    // Header
    const head = el('div', 'trophy-head');
    const titleWrap = el('div', 'trophy-title-wrap');
    titleWrap.append(el('h2', 'trophy-title', 'Papan Trofi & Rekor'));
    const progRow = el('div', 'trophy-prog-row');
    this.countEl = el('span', 'trophy-count', '0 / 10 Trofi');
    const bar = el('div', 'trophy-bar');
    this.barFill = el('div', 'trophy-bar-fill');
    bar.appendChild(this.barFill);
    progRow.append(this.countEl, bar);
    titleWrap.appendChild(progRow);

    const closeBtn = el('button', 'trophy-close');
    closeBtn.setAttribute('aria-label', 'Tutup Papan Trofi');
    closeBtn.innerHTML = CLOSE_SVG;
    bindTap(closeBtn, () => this.close());
    head.append(titleWrap, closeBtn);

    // Scrollable body
    this.bodyWrap = el('div', 'trophy-body-wrap');
    this.bodyEl = el('div', 'trophy-body');
    this.bodyWrap.appendChild(this.bodyEl);
    this.scroll = attachScroll(this.bodyEl, 'y', this.bodyWrap);

    // Mini celebratory toast inside modal
    this.toastEl = el('div', 'trophy-toast');
    this.toastEl.hidden = true;

    shell.append(head, this.bodyWrap, this.toastEl);
    this.element.appendChild(shell);
    root.appendChild(this.element);

    window.addEventListener('keydown', (e) => {
      if (this.isOpen && e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.close();
      }
    });
  }

  get openState(): boolean {
    return this.isOpen;
  }

  open(): void {
    if (this.isOpen || !this.deps.canOpen()) return;
    try {
      document.exitPointerLock?.();
    } catch {
      // ignore
    }
    this.isOpen = true;
    this.element.hidden = false;
    this.render();
    this.deps.onOpenChange(true);
    this.deps.sfx.blip();
    this.deps.haptics.play('tap');
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.element.hidden = true;
    this.toastEl.hidden = true;
    window.clearTimeout(this.toastTimer);
    this.deps.onOpenChange(false);
    this.deps.sfx.blip();
  }

  private showToast(msg: string): void {
    window.clearTimeout(this.toastTimer);
    this.toastEl.textContent = msg;
    this.toastEl.hidden = false;
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.hidden = true;
    }, 2600);
  }

  private unlocked(def: TrophyDef): boolean {
    if (flow.free) return true;
    return def.check(this.deps.save);
  }

  private render(): void {
    const save = this.deps.save;
    const unlockedCount = TROPHIES.filter((t) => this.unlocked(t)).length;
    this.countEl.textContent = `${unlockedCount} / ${TROPHIES.length} Trofi Terbuka`;
    this.barFill.style.width = `${Math.round((unlockedCount / TROPHIES.length) * 100)}%`;

    this.bodyEl.replaceChildren();

    // Section 1: Mini-game Medals
    const recSec = el('section', 'trophy-section');
    recSec.append(el('h3', 'trophy-sec-head', 'Rekor Mini-Game Botanica'));
    const recGrid = el('div', 'trophy-rec-grid');
    for (const r of MINIGAME_RECORDS) {
      const info = r.describe(save);
      const card = el('div', `trophy-rec-card tier-${info.tier}`);
      card.dataset.minigame = r.id;
      card.style.setProperty('--accent', r.accent);

      const img = document.createElement('img');
      img.className = 'trophy-rec-img';
      img.src = `${import.meta.env.BASE_URL}portraits/${r.portrait}.webp`;
      img.alt = r.title;
      img.draggable = false;

      const meta = el('div', 'trophy-rec-meta');
      meta.append(
        el('div', 'trophy-rec-name', r.title),
        el('div', 'trophy-rec-val', info.value),
        el('div', 'trophy-rec-sub', info.sub),
      );

      const badge = el('div', `trophy-medal tier-${info.tier}`);
      badge.innerHTML = MEDAL_SVG;
      badge.title = MEDAL_LABELS[info.tier];

      card.append(img, meta, badge);
      recGrid.appendChild(card);
    }
    recSec.appendChild(recGrid);

    // Section 2: Adventure Trophies
    const trSec = el('section', 'trophy-section');
    trSec.append(el('h3', 'trophy-sec-head', 'Koleksi Trofi Petualangan'));
    const trGrid = el('div', 'trophy-grid');
    for (const t of TROPHIES) {
      const open = this.unlocked(t);
      const card = el('button', `trophy-card${open ? ' unlocked' : ' locked'}`);
      card.dataset.trophy = t.id;
      card.style.setProperty('--accent', t.accent);

      const badgeWrap = el('div', 'trophy-avatar-wrap');
      const img = document.createElement('img');
      img.className = 'trophy-avatar';
      img.src = `${import.meta.env.BASE_URL}portraits/${t.portrait}.webp`;
      img.alt = open ? t.title : 'Trofi Terkunci';
      img.draggable = false;
      badgeWrap.appendChild(img);
      if (!open) {
        const lock = el('span', 'trophy-lock');
        lock.innerHTML = LOCK_SVG;
        badgeWrap.appendChild(lock);
      }

      const info = el('div', 'trophy-card-info');
      info.append(
        el('div', 'trophy-card-title', open ? t.title : '???'),
        el('div', 'trophy-card-desc', open ? t.desc : t.hint),
      );

      card.append(badgeWrap, info);
      bindTap(card, () => {
        if (open) {
          this.deps.sfx.bling();
          this.deps.haptics.play('fanfare');
          this.showToast(`🏆 ${t.title} — ${t.desc}`);
        } else {
          this.deps.sfx.blip();
          this.showToast(`🔒 ${t.hint}`);
        }
      });
      trGrid.appendChild(card);
    }
    trSec.appendChild(trGrid);

    this.bodyEl.append(recSec, trSec);
    this.bodyEl.scrollTop = 0;
    this.scroll?.refresh();
    requestAnimationFrame(() => this.scroll?.refresh());
  }

  debugHandle(): Record<string, unknown> {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;
    return {
      get open() {
        return self.isOpen;
      },
      show: () => this.open(),
      close: () => this.close(),
      unlockedCount: () => TROPHIES.filter((t) => this.unlocked(t)).length,
      total: TROPHIES.length,
    };
  }
}
