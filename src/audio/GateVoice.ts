import type { AudioManager } from './AudioManager';

/** Existing Nino praise / try-again clips (public/audio). */
const PRAISE = ['nino_pujian_01', 'nino_pujian_02', 'nino_pujian_03', 'nino_pujian_05', 'nino_pujian_06', 'nino_pujian_07', 'nino_pujian_08'];
const RETRY = ['nino_coba_01', 'nino_coba_02', 'nino_coba_03', 'nino_coba_04'];

const GAP_MS = 220;

export interface GateClips {
  ids: string[];
  fallback: string[];
}

/** Clip ids for an "a + b = ?" gate question. A specific clip first, the existing generic "Berapa hasil tambahnya?" as fallback. */
export function mathGateClips(a: number, b: number): GateClips {
  return { ids: [`gerbang_hitung_${a}_${b}`], fallback: ['quiz_hitung_015'] };
}

/** Clip ids for an English number gate ("ONE = ?"): the English word, then Nino asks which number it is. */
export function englishGateClips(n: number): GateClips {
  return { ids: [`gerbang_en_${n}`, 'gerbang_nino_angka'], fallback: ['quiz_nino_kunci'] };
}

/**
 * Voice for mini-game quiz gates (cheetah race, shark swim). Plays a short sequence of clips; a newer ask / praise / retry
 * cuts the previous one (generation token + AudioManager.playVoice stops the running clip), so speech never stacks.
 * Missing clips are skipped; if none of the wanted clips exist the fallback clips play instead.
 */
export class GateVoice {
  private gen = 0;
  /** Every request in order (test hook: `window.__gateVoiceLog`). */
  readonly requested: string[] = [];

  constructor(private readonly audio: AudioManager) {
    if ((window as unknown as { __SG_TEST?: boolean }).__SG_TEST === true) {
      (window as unknown as { __gateVoiceLog?: string[] }).__gateVoiceLog = this.requested;
    }
  }

  ask(clips: GateClips): void {
    this.play(clips.ids, clips.fallback);
  }

  praise(): void {
    this.play([PRAISE[Math.floor(Math.random() * PRAISE.length)]], []);
  }

  retry(): void {
    this.play([RETRY[Math.floor(Math.random() * RETRY.length)]], []);
  }

  stop(): void {
    this.gen++;
    this.audio.stopVoice();
  }

  private play(ids: string[], fallback: string[]): void {
    const g = ++this.gen;
    this.requested.push(ids.join('+'));
    if (this.requested.length > 40) this.requested.shift();
    let list = ids.filter((id) => this.audio.hasFile(id));
    if (list.length === 0) list = fallback.filter((id) => this.audio.hasFile(id));
    if (list.length === 0) {
      this.audio.stopVoice();
      return;
    }
    void (async () => {
      for (let i = 0; i < list.length; i++) {
        if (g !== this.gen) return;
        const r = await this.audio.playVoice(list[i]);
        if (g !== this.gen || !r.played) return;
        await r.ended;
        if (g !== this.gen) return;
        if (i < list.length - 1) await new Promise<void>((res) => setTimeout(res, GAP_MS));
      }
    })();
  }
}
