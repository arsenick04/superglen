import { MAX_COINS, type SaveStore } from '../core/Save';
import type { QuizEngine } from '../quiz/QuizEngine';
import { CATEGORY_NAMES } from './QuizIcons';
import { attachScroll, bindTap, type ScrollHandle } from './Scrollable';
import './paket4.css';

export interface ParentsDeps {
  save: SaveStore;
  quiz: QuizEngine;
  setEasyJump: (on: boolean) => void;
  setEasyFight: (on: boolean) => void;
  setReduceShake: (on: boolean) => void;
  setSound: (on: boolean) => void;
  setMusic: (on: boolean) => void;
  /** Called after "reset progres" has cleared the save (the game reloads so every level starts clean). */
  afterReset: () => void;
}

type ParentsTab = 'summary' | 'detail';

const LEVEL_LABELS: readonly string[] = ['', 'Lv 1 Pemula', 'Lv 2 Sedang', 'Lv 3 Mahir'];
const STORY_CHAPTERS = ['bab1', 'bab2', 'bab3', 'bab4', 'bab5', 'bab6', 'bab7', 'bab8', 'bab9', 'bab10', 'bab11', 'bab12', 'bab13'] as const;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function formatPlayTime(sec: number): string {
  const mins = Math.floor(Math.max(0, sec) / 60);
  if (mins < 60) return `${mins} mnt`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}j ${m}m` : `${h} jam`;
}

/**
 * The hidden page for parents: opened by a 3 s long-press on the logo of the start screen (touch) or the small gear on the PC
 * help card. Plain Indonesian text:
 * - Tab "Ringkasan" (default): per category level / answered / first-try rate with visual accuracy bar & "lancar / perlu latihan"
 *   label, coins / stickers / fragments / play time, the accessibility & audio switches, sticker album, and guarded progress reset.
 *   Designed to fit cleanly on compact landscape phones (844x281) without overflow.
 * - Tab "Detail & Level": visual accuracy chart, manual 1..3 difficulty controls per topic, smart learning recommendation,
 *   and mini-game + city activity summary.
 */
export class ParentsPage {
  readonly element: HTMLDivElement;
  private shown = false;
  private confirming = false;
  private tab: ParentsTab = 'summary';
  private bodyScroll: ScrollHandle | null = null;

  constructor(
    root: HTMLElement,
    private readonly deps: ParentsDeps,
  ) {
    this.element = el('div', 'parents');
    this.element.hidden = true;
    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'touchstart', 'wheel']) this.element.addEventListener(ev, (e) => e.stopPropagation());
    root.appendChild(this.element);
  }

  get open(): boolean {
    return this.shown;
  }

  show(): void {
    try {
      document.exitPointerLock?.();
    } catch {
      // ignore
    }
    this.shown = true;
    this.confirming = false;
    this.tab = 'summary';
    this.element.hidden = false;
    this.render();
  }

  close(): void {
    this.shown = false;
    this.element.hidden = true;
  }

  setTab(tab: ParentsTab): void {
    if (this.tab === tab) return;
    this.tab = tab;
    this.confirming = false;
    if (this.shown) this.render();
  }

  private button(label: string, cls: string, fn: () => void): HTMLButtonElement {
    const b = el('button', cls, label);
    bindTap(b, fn);
    return b;
  }

  private render(): void {
    const { save, quiz } = this.deps;
    const root = this.element;
    const prevTop = root.querySelector<HTMLElement>('.parents-body')?.scrollTop ?? 0;
    root.replaceChildren();
    root.dataset.tab = this.tab;

    const head = el('div', 'parents-head');
    const titleGroup = el('div', 'parents-head-left');
    titleGroup.append(el('h1', '', 'Untuk Orang Tua'));

    const tabs = el('div', 'parents-tabs');
    const tSum = this.button('Ringkasan', `parents-tab${this.tab === 'summary' ? ' on' : ''}`, () => this.setTab('summary'));
    tSum.dataset.tab = 'summary';
    const tDet = this.button('Detail & Level', `parents-tab${this.tab === 'detail' ? ' on' : ''}`, () => this.setTab('detail'));
    tDet.dataset.tab = 'detail';
    tabs.append(tSum, tDet);
    titleGroup.append(tabs);

    head.append(titleGroup, this.button('Tutup', 'plain parents-close', () => this.close()));

    const wrap = el('div', 'parents-body-wrap');
    const body = el('div', `parents-body${this.tab === 'detail' ? ' parents-body-detail' : ''}`);
    if (this.tab === 'summary') this.renderSummary(body, save, quiz);
    else this.renderDetail(body, save, quiz);

    wrap.append(body);
    this.bodyScroll = attachScroll(body, 'y', wrap);
    root.append(head, wrap);
    if (prevTop > 0 && this.tab === 'summary') body.scrollTop = prevTop;
    if (this.confirming) root.querySelector('.parents-confirm')?.scrollIntoView({ block: 'nearest' });
    this.bodyScroll?.refresh();
    requestAnimationFrame(() => this.bodyScroll?.refresh());
  }

  private renderSummary(body: HTMLElement, save: SaveStore, quiz: QuizEngine): void {
    const q = save.data.quiz;
    const chaptersDone = STORY_CHAPTERS.filter((c) => save.isChapterDone(c)).length;

    // ---- Left: progress per category ----
    const left = el('div', 'parents-col');
    const tableWrap = el('div', 'parents-table-wrap');
    tableWrap.dataset.scrollable = 'x';
    const table = el('table');
    table.innerHTML = '<thead><tr><th>Kategori</th><th>Level</th><th>Dijawab</th><th>Sekali benar</th><th>Status</th></tr></thead>';
    const tb = el('tbody');
    for (const s of quiz.categoryStats()) {
      const tr = el('tr');
      tr.dataset.category = s.category;
      const pct = s.asked > 0 ? Math.round(s.rate * 100) : 0;
      const rateText = s.asked > 0 ? `${pct}%` : '-';
      const rateTd = el('td', 'rate');
      const rateRow = el('div', 'p-rate-cell');
      rateRow.append(el('span', 'p-rate-val', rateText));
      if (s.asked > 0) {
        const bar = el('span', 'p-rate-bar');
        const fill = el('span', `p-rate-fill ${s.label === 'lancar' ? 'lancar' : s.label === 'perlu latihan' ? 'latih' : 'none'}`);
        fill.style.width = `${pct}%`;
        bar.appendChild(fill);
        rateRow.appendChild(bar);
      }
      rateTd.appendChild(rateRow);

      const pill = el('span', `pill ${s.label === 'lancar' ? 'lancar' : s.label === 'perlu latihan' ? 'latih' : 'none'}`, s.label === 'baru mulai' ? 'baru mulai' : s.label);
      const status = el('td');
      status.appendChild(pill);
      tr.append(el('td', '', CATEGORY_NAMES[s.category]), el('td', 'lv', `${s.level} / 3`), el('td', 'asked', String(s.asked)), rateTd, status);
      tb.appendChild(tr);
    }
    table.appendChild(tb);
    tableWrap.appendChild(table);
    const sum = el('div', 'parents-sum');
    sum.append(
      el('span', 'p-coins', `Koin: ${q.coins}`),
      el('span', 'p-stickers', `Stiker: ${q.stickers.length}`),
      el('span', 'p-fragments', `Kepingan memori: ${q.fragments}`),
      el('span', 'p-challenges', `Tantangan selesai: ${q.challenges}`),
      el('span', 'p-playtime', `Waktu main: ${formatPlayTime(save.data.meta.playSec)}`),
      el('span', 'p-chapters', `Bab: ${chaptersDone}/${STORY_CHAPTERS.length}`),
    );
    left.append(
      tableWrap,
      sum,
      el(
        'div',
        'parents-note',
        'Level naik pelan kalau anak sering benar di percobaan pertama, atau atur manual di tab "Detail & Level". Halaman ini dibuka dengan menekan lama logo (3 detik) di layar awal, atau roda gigi kecil di kartu bantuan PC.',
      ),
    );

    // ---- Right: settings, album, reset ----
    const right = el('div', 'parents-col');
    right.append(
      this.toggle('Lompat mudah (tahan tombol lompat)', 'easy', save.data.settings.easyJump, (on) => {
        this.deps.setEasyJump(on);
        this.render();
      }),
    );
    right.append(
      this.toggle('Mode mudah (musuh lebih lemah)', 'easyfight', save.data.settings.easyFight, (on) => {
        this.deps.setEasyFight(on);
        this.render();
      }),
    );
    right.append(
      this.toggle('Kurangi guncangan (kamera saat bertarung)', 'reduceshake', save.data.settings.reduceShake, (on) => {
        this.deps.setReduceShake(on);
        this.render();
      }),
    );
    right.append(
      this.toggle('Suara', 'sound', save.data.settings.sound, (on) => {
        this.deps.setSound(on);
        this.render();
      }),
    );
    right.append(
      this.toggle('Musik', 'music', save.data.settings.music, (on) => {
        this.deps.setMusic(on);
        this.render();
      }),
    );
    const actions = el('div', 'parents-actions');
    right.append(actions);
    actions.append(
      this.button('Album stiker', 'parents-album', () => {
        void quiz.showAlbum();
      }),
    );
    actions.append(
      this.button('Isi Koin Penuh (tes)', 'plain parents-fillcoins', () => {
        save.setCoins(MAX_COINS);
        quiz.coinsChanged();
        this.render();
      }),
    );
    if (this.confirming) {
      const c = el('div', 'parents-confirm');
      c.append(
        el('span', '', 'Yakin hapus semua progres cerita dan Tantangan Pintar?'),
        this.button('Ya, hapus', 'warn parents-reset-yes', () => {
          save.resetProgress();
          this.close();
          this.deps.afterReset();
        }),
        this.button('Batal', 'plain parents-reset-no', () => {
          this.confirming = false;
          this.render();
        }),
      );
      right.appendChild(c);
    } else {
      actions.append(
        this.button('Reset progres', 'warn parents-reset', () => {
          this.confirming = true;
          this.render();
        }),
      );
    }

    body.append(left, right);
  }

  private renderDetail(body: HTMLElement, save: SaveStore, quiz: QuizEngine): void {
    const stats = quiz.categoryStats();
    const rec = save.data.records;
    const chaptersDone = STORY_CHAPTERS.filter((c) => save.isChapterDone(c)).length;

    // ---- Left: Per-topic chart & manual difficulty tuner ----
    const left = el('div', 'parents-col');
    left.append(el('h2', 'p-sec-title', 'Grafik Belajar & Atur Tingkat Soal'));
    const list = el('div', 'p-topic-list');
    for (const s of stats) {
      const card = el('div', 'p-topic-card');
      card.dataset.category = s.category;
      const top = el('div', 'p-topic-top');
      const pct = s.asked > 0 ? Math.round(s.rate * 100) : 0;
      const metaText = s.asked > 0 ? `${s.firstTry}/${s.asked} sekali benar (${pct}%)` : 'Belum ada soal dijawab';
      top.append(
        el('strong', 'p-topic-name', CATEGORY_NAMES[s.category]),
        el('span', `pill ${s.label === 'lancar' ? 'lancar' : s.label === 'perlu latihan' ? 'latih' : 'none'}`, s.label),
      );
      const track = el('div', 'p-chart-track');
      const fill = el('div', `p-chart-fill ${s.label === 'lancar' ? 'lancar' : s.label === 'perlu latihan' ? 'latih' : 'none'}`);
      fill.style.width = `${s.asked > 0 ? Math.max(8, pct) : 4}%`;
      track.appendChild(fill);

      const bottom = el('div', 'p-topic-bottom');
      bottom.append(el('span', 'p-topic-meta', metaText));
      const lvBtns = el('div', 'p-lv-group');
      for (const lv of [1, 2, 3] as const) {
        const b = this.button(LEVEL_LABELS[lv], `p-lv-btn${s.level === lv ? ' on' : ''}`, () => {
          quiz.setCategoryLevel(s.category, lv);
          this.render();
        });
        b.dataset.lv = String(lv);
        b.setAttribute('aria-pressed', String(s.level === lv));
        lvBtns.appendChild(b);
      }
      bottom.appendChild(lvBtns);
      card.append(top, track, bottom);
      list.appendChild(card);
    }
    left.appendChild(list);

    // ---- Right: Smart learning insight + activity & mini-game summary ----
    const right = el('div', 'parents-col');
    right.append(el('h2', 'p-sec-title', 'Saran Belajar untuk Orang Tua'));
    const insight = el('div', 'p-insight-card');
    const askedStats = stats.filter((s) => s.asked >= 3);
    const fluent = askedStats.filter((s) => s.label === 'lancar').map((s) => CATEGORY_NAMES[s.category]);
    const practice = askedStats.filter((s) => s.label === 'perlu latihan').map((s) => CATEGORY_NAMES[s.category]);
    let advice = 'Ajak anak mencoba Tantangan Pintar dari Nino atau gerbang kota untuk melihat peta kekuatan belajarnya.';
    if (practice.length > 0 && fluent.length > 0) {
      advice = `Anak sudah lancar di ${fluent.join(', ')}! Coba temani latihan pelan di topik ${practice.join(', ')} (bisa turunkan ke Lv 1 Pemula di sebelah kiri agar anak makin percaya diri).`;
    } else if (practice.length > 0) {
      advice = `Topik ${practice.join(', ')} masih perlu pendampingan santai. Anda bisa pilih Lv 1 Pemula di sebelah kiri agar soal lebih ramah untuk anak usia 5 tahun.`;
    } else if (fluent.length > 0) {
      advice = `Hebat! Anak sudah lancar di ${fluent.join(', ')}. Jika terasa terlalu mudah, coba naikkan ke Lv 2 atau Lv 3 untuk tantangan baru!`;
    }
    insight.append(el('p', 'p-insight-text', advice));
    right.appendChild(insight);

    right.append(el('h2', 'p-sec-title', 'Rekor Mini-Game & Aktivitas'));
    const grid = el('div', 'p-rec-grid');
    const items: [string, string][] = [
      ['Waktu Bermain', formatPlayTime(save.data.meta.playSec)],
      ['Progres Cerita', `${chaptersDone} / ${STORY_CHAPTERS.length} Bab`],
      ['Misi Warga Kota', `${save.data.city.missions.length} selesai`],
      ['Koin Kota', `${save.data.city.coins.length} diambil`],
      ['Balap Cheetah', rec.cheetahSec > 0 ? `${rec.cheetahSec.toFixed(1)} dtk` : 'Belum main'],
      ['Petik Buah Jerapah', rec.giraffeBest > 0 ? `${rec.giraffeBest} buah` : 'Belum main'],
      ['Renang Hiu Biru', rec.sharkSec > 0 ? `${rec.sharkSec.toFixed(1)} dtk` : 'Belum main'],
      ['Lumba-Lumba', rec.dolphinStars > 0 ? `${'★'.repeat(rec.dolphinStars)} (${rec.dolphinRings} cincin)` : 'Belum main'],
    ];
    for (const [k, v] of items) {
      const box = el('div', 'p-rec-item');
      box.append(el('span', 'p-rec-k', k), el('strong', 'p-rec-v', v));
      grid.appendChild(box);
    }
    right.appendChild(grid);

    body.append(left, right);
  }

  private toggle(label: string, id: string, on: boolean, set: (on: boolean) => void): HTMLElement {
    const row = el('div', 'toggle');
    row.dataset.setting = id;
    const sw = this.button('', `switch${on ? ' on' : ''}`, () => set(!on));
    sw.setAttribute('role', 'switch');
    sw.setAttribute('aria-checked', String(on));
    sw.setAttribute('aria-label', label);
    row.append(el('span', '', label), sw);
    return row;
  }
}
