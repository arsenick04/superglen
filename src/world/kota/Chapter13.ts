import * as THREE from 'three';
import { startGate } from '../../core/StartGate';
import type { LevelContext } from '../Level';
import { ZOO_GATE_POS } from './Chapter12';

/**
 * Chapter 13 ("Peresmian Kebun Binatang") in Kota Botanica. Active after `bab12` and until `bab13` is done (or via `?ch13=1`):
 * a HUD hint, the objective beam and the minimap star point at the zoo gateway at the end of the North Road, and Nino says once that
 * the zoo opens a new attraction today. The ceremony itself and the dolphin show are in the zoo (`ZooLevel`, `DolphinShowLevel`).
 */
export class Chapter13 {
  private readonly bannerEl: HTMLDivElement;

  constructor(ctx: LevelContext, hint?: (label: string, color: number) => void) {
    this.bannerEl = document.createElement('div');
    this.bannerEl.style.cssText =
      'position:fixed;top:max(14px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:12;pointer-events:none;background:rgba(255,255,255,0.92);color:#0b5d8a;padding:6px 16px;border-radius:999px;font:800 clamp(12px,2vw,15px) system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,0.18);display:flex;align-items:center;gap:8px;white-space:nowrap;';
    const dot = document.createElement('span');
    dot.style.cssText = 'width:10px;height:10px;border-radius:50%;background:#4dabf7;flex-shrink:0;';
    const text = document.createElement('span');
    text.textContent = 'Chapter 13: Peresmian Kebun Binatang — ke Gerbang Jalan Utara!';
    this.bannerEl.append(dot, text);
    ctx.ui.appendChild(this.bannerEl);

    ctx.objectives.set(new THREE.Vector3(ZOO_GATE_POS.x, 1.0, ZOO_GATE_POS.z + 1.8));
    ctx.game.debugInfo.ch13Step = 'zoo';
    hint?.('Peresmian Kebun Binatang hari ini! Ayo ke Kebun Binatang!', 0x4dabf7);

    if (!ctx.save.isChapterDone('bab13-kota')) {
      ctx.seq.run(async () => {
        await ctx.seq.waitUntil(() => startGate.started);
        await ctx.seq.wait(1.2);
        await ctx.dialog.say(
          { id: 'bab13_kota_1', speaker: 'nino', text: 'Kabar gembira, {nama}! Hari ini Kebun Binatang meresmikan wahana baru. Ayo ke Kebun Binatang!' },
          { lockControls: true },
        );
        ctx.save.markChapterDone('bab13-kota');
      });
    }
    ctx.onDispose(() => this.bannerEl.remove());
  }
}
