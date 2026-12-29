/**
 * Full-screen transition & animated Superglen loading screen (~250 ms each way).
 * Keeps the exact `.fade` / `.fade.on` / `.fade.instant` contract for smoke tests and reduced-motion.
 * When `out(label)` receives a destination title (e.g. "Menuju Kebun Binatang Botanica..."),
 * shows a joyful Superglen emblem, shimmer loading bar, and rotating Nino tip while the level loads.
 */
import './paket3.css';

export const FADE_MS = 250;

const NINO_TIPS: readonly string[] = [
  'Tips Nino: Ketuk tombol lompat mengikuti irama gendang Barongsai untuk melompat lebih tinggi!',
  'Tips Nino: Kumpulkan koin berkilau di atap kota untuk belanja di Toko Mainan!',
  'Tips Nino: Buka Mode Foto untuk berpose keren bareng teman di Pantai Botanica!',
  'Tips Nino: Aktifkan Perisai untuk memantulkan lemparan musuh!',
  'Tips Nino: Cek Album Stiker untuk mendengar suara teman-teman hewan Botanica!',
  'Tips Nino: Jelajahi taman, sungai, dan bukit Kota Botanica sambil bersepeda atau bermain skateboard!',
];

export class Fade {
  private readonly element: HTMLDivElement;
  private readonly card: HTMLDivElement;
  private readonly titleEl: HTMLDivElement;
  private readonly tipEl: HTMLDivElement;
  private readonly reduced: boolean;
  private timer = 0;
  private tipIndex = 0;

  constructor(root: HTMLElement) {
    this.element = document.createElement('div');
    this.element.className = 'fade';

    const card = document.createElement('div');
    card.className = 'fade-loader';
    card.hidden = true;

    const ringWrap = document.createElement('div');
    ringWrap.className = 'fade-emblem';
    const ring = document.createElement('div');
    ring.className = 'fade-ring';
    const avatar = document.createElement('img');
    avatar.className = 'fade-avatar';
    avatar.src = `${import.meta.env.BASE_URL}portraits/superglen.webp`;
    avatar.alt = 'Superglen';
    avatar.draggable = false;
    ringWrap.append(ring, avatar);

    this.titleEl = document.createElement('div');
    this.titleEl.className = 'fade-title';
    this.titleEl.textContent = 'Memuat Petualangan...';

    const bar = document.createElement('div');
    bar.className = 'fade-bar';

    this.tipEl = document.createElement('div');
    this.tipEl.className = 'fade-tip';

    card.append(ringWrap, this.titleEl, bar, this.tipEl);
    this.card = card;
    this.element.append(card);
    root.appendChild(this.element);
    this.reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /** 1 = fully covered. */
  get covered(): boolean {
    return this.element.classList.contains('on');
  }

  /** Fade to the cover screen (optional destination label reveals the animated Superglen loading card). */
  out(label?: string): Promise<void> {
    if (label) {
      this.titleEl.textContent = label;
      this.tipEl.textContent = NINO_TIPS[this.tipIndex % NINO_TIPS.length];
      this.tipIndex++;
      this.card.hidden = false;
      this.element.classList.add('with-loader');
    } else {
      this.card.hidden = true;
      this.element.classList.remove('with-loader');
    }
    return this.go(true);
  }

  /** Fade back to the game. */
  in(): Promise<void> {
    return this.go(false);
  }

  private go(on: boolean): Promise<void> {
    window.clearTimeout(this.timer);
    this.element.classList.toggle('instant', this.reduced);
    this.element.classList.toggle('on', on);
    if (this.reduced) {
      if (!on) {
        this.card.hidden = true;
        this.element.classList.remove('with-loader');
      }
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      this.timer = window.setTimeout(() => {
        if (!on) {
          this.card.hidden = true;
          this.element.classList.remove('with-loader');
        }
        resolve();
      }, FADE_MS + 20);
    });
  }
}
