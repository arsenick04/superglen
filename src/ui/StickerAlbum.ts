/**
 * Buku Stiker & Sahabat Botanica — interactive collectible sticker album for kids.
 *
 * Displays 12 illustrated character & animal friend cards (using existing public/portraits/*.webp).
 * Each unlocked sticker opens a glowing spotlight detail card with a fun kid-friendly fact and
 * a big "Dengar Suara" button playing the character's real ElevenLabs voice clip.
 */

import type { SaveStore } from '../core/Save';
import type { AudioManager } from '../audio/AudioManager';
import type { Sfx } from '../audio/Sfx';
import type { Haptics } from '../audio/Haptics';
import { flow } from '../world/progress';
import { attachScroll, bindTap, type ScrollHandle } from './Scrollable';
import './paket2.css';

export interface StickerCard {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly group: 'sahabat' | 'hewan';
  readonly portrait: string;
  readonly accent: string;
  readonly habitat: string;
  readonly fact: string;
  readonly voiceId: string;
  /** Chapter id required to unlock in story mode (null = unlocked from the start). */
  readonly chapter: string | null;
  readonly unlockHint: string;
}

export const STICKERS: readonly StickerCard[] = [
  {
    id: 'superglen',
    name: 'Superglen',
    role: 'Pahlawan Barongsai',
    group: 'sahabat',
    portrait: 'superglen',
    accent: '#ef4444',
    habitat: 'Kota Botanica',
    fact: 'Glen berubah jadi Superglen dengan kostum Barongsai merah-emas yang bisa Lompat Irama, terbang, laser, dan perisai!',
    voiceId: 'bab2_glen_siap',
    chapter: null,
    unlockHint: 'Terbuka sejak awal!',
  },
  {
    id: 'nino',
    name: 'Nino',
    role: 'Pemandu Lab Rahasia',
    group: 'sahabat',
    portrait: 'nino',
    accent: '#38bdf8',
    habitat: 'Lab Bukit Barongsai',
    fact: 'Robot pintar yang selalu ramah menemani, melatih kekuatan, dan memberi Tantangan Pintar seru!',
    voiceId: 'bab1_nino_halo',
    chapter: null,
    unlockHint: 'Terbuka sejak awal!',
  },
  {
    id: 'aara',
    name: 'Aara',
    role: 'Sahabat Penerjemah',
    group: 'sahabat',
    portrait: 'aara',
    accent: '#ec4899',
    habitat: 'Sekolah & Alun-Alun',
    fact: 'Teman sekolah Glen yang cerdas dan punya alat penerjemah bahasa hewan ciptaan sendiri!',
    voiceId: 'bab4_aara_halo',
    chapter: null,
    unlockHint: 'Terbuka sejak awal!',
  },
  {
    id: 'curut',
    name: 'Curut Cemberut',
    role: 'Si Pecinta Kue',
    group: 'hewan',
    portrait: 'curut_cemberut',
    accent: '#f59e0b',
    habitat: 'Pasar Botanica',
    fact: 'Dulu suka cemberut dan mengambil kue di pasar, tapi setelah dijinakkan Superglen ia jadi rajin membantu!',
    voiceId: 'bab3_nino_hebat',
    chapter: 'bab3',
    unlockHint: 'Selesaikan Chapter 3 (Pasar)',
  },
  {
    id: 'ular',
    name: 'Ular Melar',
    role: 'Si Tubuh Lentur',
    group: 'hewan',
    portrait: 'ular_melar',
    accent: '#22c55e',
    habitat: 'Lapangan Sekolah',
    fact: 'Badannya bisa memanjang seperti karet saat kaget! Sekarang ia ramah dan tinggal bahagia di taman.',
    voiceId: 'bab5_ular_maaf',
    chapter: 'bab5',
    unlockHint: 'Selesaikan Chapter 5 (Ular Melar)',
  },
  {
    id: 'rakus',
    name: 'Tikus Rakus',
    role: 'Raja Camilan Baik',
    group: 'hewan',
    portrait: 'tikus_rakus',
    accent: '#a855f7',
    habitat: 'Gudang Kota',
    fact: 'Dulu badannya membesar karena suka makan sendirian. Kini ia tahu kalau berbagi makanan itu jauh lebih enak!',
    voiceId: 'bab12_greet_rakus',
    chapter: 'bab6',
    unlockHint: 'Selesaikan Chapter 6 (Tikus Rakus)',
  },
  {
    id: 'elang',
    name: 'Elang Belang',
    role: 'Penjaga Langit',
    group: 'hewan',
    portrait: 'elang_belang',
    accent: '#0ea5e9',
    habitat: 'Langit Metropolitan',
    fact: 'Sayap birunya sejuk seperti es dan sayap merahnya hangat seperti api. Ia suka terbang tinggi menjaga kota!',
    voiceId: 'zoo_bulu_start',
    chapter: 'bab7',
    unlockHint: 'Selesaikan Chapter 7 (Elang Belang)',
  },
  {
    id: 'gorila',
    name: 'Gorilla Gembira',
    role: 'Sahabat Hutan Kuat',
    group: 'hewan',
    portrait: 'gorilla_gembira',
    accent: '#16a34a',
    habitat: 'Hutan Botanica',
    fact: 'Gorila berhati lembut yang sangat sayang pada hutannya. Ia paling suka main lempar bola bareng teman-teman!',
    voiceId: 'bab12_greet_gorila',
    chapter: 'bab8',
    unlockHint: 'Selesaikan Chapter 8 (Gorilla Gembira)',
  },
  {
    id: 'cheetah',
    name: 'Cheetah Lincah',
    role: 'Pelari Secepat Kilat',
    group: 'hewan',
    portrait: 'cheetah_lincah',
    accent: '#eab308',
    habitat: 'Padang Savana',
    fact: 'Hewan darat tercepat di dunia! Ia suka mengajak Superglen lomba lari seru melintasi Padang Savana.',
    voiceId: 'bab9_intro_1',
    chapter: 'bab9',
    unlockHint: 'Selesaikan Chapter 9 (Padang Savana)',
  },
  {
    id: 'jerapah',
    name: 'Jerapah Serakah',
    role: 'Pemetik Buah Tinggi',
    group: 'hewan',
    portrait: 'jerapah_serakah',
    accent: '#f97316',
    habitat: 'Kebun Buah Bukit',
    fact: 'Lehernya sangat tinggi sehingga mudah meraih buah bintang paling manis di pucuk pohon!',
    voiceId: 'bab10_meet_2',
    chapter: 'bab10',
    unlockHint: 'Selesaikan Chapter 10 (Kebun Buah)',
  },
  {
    id: 'hiu',
    name: 'Hiu Biru',
    role: 'Perenang Kilat Laut',
    group: 'hewan',
    portrait: 'hiu_biru',
    accent: '#2563eb',
    habitat: 'Pantai Botanica',
    fact: 'Hiu ramah berompi keren yang jago melesat di ombak laut dan suka balap renang melewati cincin!',
    voiceId: 'bab12_greet_hiu',
    chapter: 'bab11',
    unlockHint: 'Selesaikan Chapter 11 (Pantai Botanica)',
  },
  {
    id: 'lumba',
    name: 'Lumba-Lumba Lala',
    role: 'Bintang Atraksi Air',
    group: 'hewan',
    portrait: 'lumba',
    accent: '#06b6d4',
    habitat: 'Kebun Binatang Botanica',
    fact: 'Lumba-lumba ceria yang pintar melompat tinggi melewati lingkaran emas dan menyapa semua penonton!',
    voiceId: 'bab13_ribbon_4',
    chapter: 'bab13',
    unlockHint: 'Selesaikan Chapter 13 (Atraksi Lumba-Lumba)',
  },
];

export interface StickerAlbumDeps {
  ui: HTMLElement;
  save: SaveStore;
  audio: AudioManager;
  sfx: Sfx;
  haptics: Haptics;
  canOpen: () => boolean;
  onOpenChange: (open: boolean) => void;
}

const ICO_SPEAKER =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4zm12.5 3a4.5 4.5 0 0 0-2.5-4.03v8.05A4.5 4.5 0 0 0 16.5 12zm0-8.5v2.06a7 7 0 0 1 0 12.88v2.06a9 9 0 0 0 0-17z" fill="currentColor"/></svg>';
const ICO_LOCK =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 10h-1V7a4 4 0 0 0-8 0v3H7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2zm-7-3a2 2 0 0 1 4 0v3h-4V7z" fill="currentColor"/></svg>';
const ICO_CLOSE =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';

function mk<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export class StickerAlbum {
  private readonly root: HTMLDivElement;
  private readonly countEl: HTMLSpanElement;
  private readonly grid: HTMLDivElement;
  private readonly scrollHost: HTMLDivElement;
  private readonly scroll: ScrollHandle;
  private readonly detail: HTMLDivElement;
  private readonly tabBtns: { key: 'all' | 'sahabat' | 'hewan'; el: HTMLButtonElement }[] = [];
  private filter: 'all' | 'sahabat' | 'hewan' = 'all';
  private isOpen = false;
  private selectedId = '';

  constructor(private readonly deps: StickerAlbumDeps) {
    const stop = (e: Event): void => e.stopPropagation();

    this.root = mk('div', 'album-overlay');
    this.root.hidden = true;
    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'touchstart', 'wheel']) {
      this.root.addEventListener(ev, stop);
    }

    const shell = mk('div', 'album-shell');
    const head = mk('div', 'album-head');
    const titleWrap = mk('div', 'album-title-wrap');
    titleWrap.append(mk('div', 'album-title', 'Album Stiker Botanica'));
    this.countEl = mk('span', 'album-count', '0 / 12');
    titleWrap.append(this.countEl);

    const tabs = mk('div', 'album-tabs');
    for (const [key, label] of [
      ['all', 'Semua'],
      ['sahabat', 'Sahabat'],
      ['hewan', 'Teman Hewan'],
    ] as const) {
      const b = mk('button', 'album-tab', label);
      b.type = 'button';
      bindTap(b, () => {
        this.filter = key;
        this.deps.sfx.blip();
        this.render();
      });
      tabs.append(b);
      this.tabBtns.push({ key, el: b });
    }

    const closeBtn = mk('button', 'album-close');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Tutup Album Stiker');
    closeBtn.innerHTML = ICO_CLOSE;
    bindTap(closeBtn, () => this.close());

    head.append(titleWrap, tabs, closeBtn);

    const body = mk('div', 'album-body');
    this.scrollHost = mk('div', 'album-grid-wrap');
    this.grid = mk('div', 'album-grid');
    this.scrollHost.append(this.grid);
    this.scroll = attachScroll(this.grid, 'y', this.scrollHost);

    this.detail = mk('div', 'album-detail');
    this.detail.hidden = true;

    body.append(this.scrollHost, this.detail);
    shell.append(head, body);
    this.root.append(shell);
    deps.ui.appendChild(this.root);

    window.addEventListener('keydown', (e) => {
      if (this.isOpen && e.code === 'Escape') {
        e.preventDefault();
        if (!this.detail.hidden) this.hideDetail();
        else this.close();
      }
    });
  }

  get openState(): boolean {
    return this.isOpen;
  }

  private isUnlocked(card: StickerCard): boolean {
    if (!card.chapter) return true;
    if (flow.free || flow.sandbox) return true;
    return this.deps.save.isChapterDone(card.chapter);
  }

  open(): void {
    if (this.isOpen || !this.deps.canOpen()) return;
    this.isOpen = true;
    this.selectedId = '';
    this.detail.hidden = true;
    this.render();
    this.root.hidden = false;
    this.deps.sfx.pop();
    this.deps.haptics.play('tap');
    this.deps.onOpenChange(true);
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.hidden = true;
    this.detail.hidden = true;
    this.deps.audio.stopVoice();
    this.deps.onOpenChange(false);
  }

  private render(): void {
    let unlockedTotal = 0;
    for (const c of STICKERS) if (this.isUnlocked(c)) unlockedTotal++;
    this.countEl.textContent = `${unlockedTotal} / ${STICKERS.length} Terbuka`;

    for (const t of this.tabBtns) t.el.classList.toggle('on', t.key === this.filter);

    const base = import.meta.env.BASE_URL;
    const list = this.filter === 'all' ? STICKERS : STICKERS.filter((c) => c.group === this.filter);
    const nodes: HTMLElement[] = [];

    for (const card of list) {
      const unlocked = this.isUnlocked(card);
      const btn = mk('button', `sticker-card${unlocked ? ' unlocked' : ' locked'}`);
      btn.type = 'button';
      btn.style.setProperty('--accent', card.accent);
      btn.dataset.sticker = card.id;

      const frame = mk('div', 'sticker-pic-wrap');
      const img = document.createElement('img');
      img.className = 'sticker-pic';
      img.src = `${base}portraits/${card.portrait}.webp`;
      img.alt = unlocked ? card.name : 'Stiker Terkunci';
      img.draggable = false;
      frame.append(img);
      if (!unlocked) {
        const lock = mk('div', 'sticker-lock');
        lock.innerHTML = ICO_LOCK;
        frame.append(lock);
      } else {
        frame.append(mk('span', 'sticker-star', '★'));
      }

      const name = mk('div', 'sticker-name', unlocked ? card.name : '???');
      const role = mk('div', 'sticker-role', unlocked ? card.role : card.unlockHint);
      btn.append(frame, name, role);

      bindTap(btn, () => {
        if (!unlocked) {
          btn.classList.remove('shake');
          void btn.offsetWidth;
          btn.classList.add('shake');
          this.deps.sfx.blip();
          return;
        }
        this.showDetail(card);
      });
      nodes.push(btn);
    }

    this.grid.replaceChildren(...nodes);
    this.grid.scrollTop = 0;
    this.scroll.refresh();
  }

  private showDetail(card: StickerCard): void {
    this.selectedId = card.id;
    this.deps.sfx.sparkle();
    this.deps.haptics.play('tap');

    const base = import.meta.env.BASE_URL;
    const box = mk('div', 'album-spot');
    box.style.setProperty('--accent', card.accent);

    const top = mk('div', 'album-spot-top');
    top.append(mk('span', 'album-spot-tag', card.habitat));
    const back = mk('button', 'album-spot-close');
    back.type = 'button';
    back.setAttribute('aria-label', 'Kembali ke daftar stiker');
    back.innerHTML = ICO_CLOSE;
    bindTap(back, () => this.hideDetail());
    top.append(back);

    const portraitWrap = mk('div', 'album-spot-pic-wrap');
    const img = document.createElement('img');
    img.className = 'album-spot-pic';
    img.src = `${base}portraits/${card.portrait}.webp`;
    img.alt = card.name;
    img.draggable = false;
    portraitWrap.append(img);

    const name = mk('h2', 'album-spot-name', card.name);
    const role = mk('div', 'album-spot-role', card.role);
    const fact = mk('p', 'album-spot-fact', card.fact);

    const voiceBtn = mk('button', 'album-voice-btn');
    voiceBtn.type = 'button';
    voiceBtn.innerHTML = `<span class="album-voice-ico">${ICO_SPEAKER}</span><span>Dengar Suara</span>`;
    bindTap(voiceBtn, () => {
      this.deps.haptics.play('tap');
      void this.deps.audio.playVoice(card.voiceId);
    });

    box.append(top, portraitWrap, name, role, fact, voiceBtn);
    this.detail.replaceChildren(box);
    this.detail.hidden = false;
  }

  private hideDetail(): void {
    this.detail.hidden = true;
    this.selectedId = '';
    this.deps.audio.stopVoice();
  }

  debugHandle(): Record<string, unknown> {
    const self = this;
    return {
      get open() {
        return self.isOpen;
      },
      get selectedId() {
        return self.selectedId;
      },
      get total() {
        return STICKERS.length;
      },
      get unlocked() {
        let n = 0;
        for (const c of STICKERS) if (self.isUnlocked(c)) n++;
        return n;
      },
      show() {
        self.open();
      },
      hide() {
        self.close();
      },
      select(id: string) {
        const c = STICKERS.find((s) => s.id === id);
        if (c && self.isUnlocked(c)) self.showDetail(c);
      },
    };
  }
}
