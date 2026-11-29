import * as THREE from 'three';
import { Quality } from '../../core/Quality';
import type { LevelContext } from '../Level';
import { makeMaterials } from '../bab1/Batch';
import { travel } from '../progress';
import { AaraActor } from './Aara';

/** South Road gateway position leading out of Kota Botanica into Map 3: Pantai Botanica. */
export const BEACH_GATE_POS = { x: 0, z: 104 } as const;
export const BEACH_RETURN_SPOT = { x: 0, y: 0, z: 98.5, yaw: Math.PI } as const;

const AARA_POS = { x: 12.0, z: 22.0, yaw: -2.5 } as const;
const SHELL_CLUES: readonly { x: number; z: number; hint: string }[] = [
  { x: 0, z: 42, hint: 'Wah, kerang laut berkilau! Hiu Kilat pasti menunggu di selatan!' },
  { x: 0, z: 68, hint: 'Kerang kedua! Suara ombak Pantai Botanica sudah mulai terdengar!' },
  { x: 0, z: 92, hint: 'Kerang ketiga! Gerbang Pantai Botanica ada tepat di depan kita!' },
];

function makeGateBannerTexture(title: string, sub: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 176;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#0c4a6e';
    g.strokeStyle = '#72efdd';
    g.lineWidth = 10;
    g.beginPath();
    g.roundRect(6, 6, 500, 164, 24);
    g.fill();
    g.stroke();

    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.font = '900 40px system-ui, "Arial Rounded MT Bold", sans-serif';
    g.lineWidth = 8;
    g.strokeStyle = 'rgba(0,0,0,0.45)';
    g.fillStyle = '#ffe066';
    g.strokeText(title, 256, 70);
    g.fillText(title, 256, 70);

    g.font = '800 26px system-ui, "Arial Rounded MT Bold", sans-serif';
    g.fillStyle = '#ffffff';
    g.fillText(sub, 256, 130);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * South Road ocean gateway in Kota Botanica (`(0, 104)`) leading to Map 3: Pantai Botanica (`pantai`).
 */
export class BeachCityGate {
  private readonly disposables: { dispose(): void }[] = [];
  private readonly ring: THREE.Mesh;
  private time = 0;
  private entering = false;

  constructor(ctx: LevelContext, isEnabled: () => boolean) {
    const g = new THREE.Group();
    g.position.set(BEACH_GATE_POS.x, 0, BEACH_GATE_POS.z);

    const pillarGeo = this.track(new THREE.CylinderGeometry(0.26, 0.3, 4.6, 12));
    const tealMat = this.track(new THREE.MeshStandardMaterial({ color: 0x0891b2, roughness: 0.42 }));
    const goldMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.3, metalness: 0.4 }));
    const capGeo = this.track(new THREE.SphereGeometry(0.38, 12, 10));

    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(pillarGeo, tealMat);
      p.position.set(sx * 3.8, 2.3, 0);
      p.castShadow = Quality.shadows;
      const cap = new THREE.Mesh(capGeo, goldMat);
      cap.position.set(sx * 3.8, 4.72, 0);
      g.add(p, cap);
    }

    const tex = this.track(makeGateBannerTexture('PANTAI BOTANICA', '↓ Masuk ke Pantai'));
    const banner = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(6.8, 1.7, 0.26)),
      this.track(new THREE.MeshBasicMaterial({ map: tex })),
    );
    banner.position.set(0, 4.05, 0);
    g.add(banner);

    const ringGeo = this.track(new THREE.RingGeometry(1.5, 1.85, 32));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = this.track(new THREE.MeshBasicMaterial({ color: 0x00f5d4, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false }));
    this.ring = new THREE.Mesh(ringGeo, ringMat);
    this.ring.position.set(0, 0.06, -1.8);
    g.add(this.ring);

    ctx.root.add(g);

    ctx.interactions.add({
      position: new THREE.Vector3(BEACH_GATE_POS.x, 0.6, BEACH_GATE_POS.z - 1.8),
      radius: 3.4,
      icon: 'hand',
      promptHeight: 2.0,
      enabled: () => !this.entering && isEnabled(),
      onInteract: () => {
        if (this.entering) return;
        this.entering = true;
        ctx.sfx.coin();
        ctx.fx.sparkles.burst(BEACH_GATE_POS.x, 1.2, BEACH_GATE_POS.z - 1.5, 24, 2.5, 0x00f5d4, { life: 0.7, up: 2.5, gravity: 2 });
        void travel(ctx.game, 'pantai', 'beachFromKota');
      },
    });
    ctx.onDispose(() => this.dispose());
  }

  private track<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    return x;
  }

  update(dt: number): void {
    this.time += dt;
    const pulse = 1 + 0.06 * Math.sin(this.time * 3.2);
    this.ring.scale.set(pulse, 1, pulse);
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
  }
}

/**
 * Mini-Story Chapter 11 ("Gelombang Hiu Kilat") in Kota Botanica.
 * Activates automatically after `bab10` (Kebun Buah) completes (or via `?ch11=1` preview):
 * 1. Meet Aara at South Alun-Alun `(12, 22)` — fishermen report a super-fast playful shark at Pantai Botanica!
 * 2. Follow 3 glowing pearlescent sea-shell clues along South Avenue (`z = 42, 68, 92`).
 * 3. Reach the South Road `PANTAI BOTANICA` gateway at `(0, 104)` to enter Map 3!
 */
export class Chapter11 {
  private readonly ctx: LevelContext;
  private readonly aara: AaraActor;
  private readonly shellMeshes: THREE.Group[] = [];
  private readonly disposables: { dispose(): void }[] = [];
  private readonly bannerEl: HTMLDivElement;
  private readonly bannerText: HTMLSpanElement;
  private step: '' | 'shells' | 'beach';
  private clue: number;
  private busy = false;
  private time = 0;

  constructor(ctx: LevelContext) {
    this.ctx = ctx;
    const saved = ctx.save.data.bab11;
    this.step = saved.step === 'shells' || saved.step === 'beach' ? saved.step : '';
    this.clue = Math.max(0, Math.min(SHELL_CLUES.length, saved.clue));

    const mats = makeMaterials();
    this.aara = new AaraActor(mats.lit, ctx.dialog);
    this.aara.setLevel(3);
    this.aara.place(AARA_POS.x, AARA_POS.z, AARA_POS.yaw);
    ctx.root.add(this.aara.group);

    // 3 glowing pearlescent ocean shell clues along South Avenue!
    const shellGeo = this.track(new THREE.SphereGeometry(0.45, 14, 10));
    shellGeo.scale(1.15, 0.55, 1.0);
    const shellMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xfde2e4, emissive: 0x06b6d4, emissiveIntensity: 0.55, roughness: 0.25 }),
    );
    const ringGeo = this.track(new THREE.RingGeometry(0.65, 0.88, 24));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = this.track(new THREE.MeshBasicMaterial({ color: 0x00f5d4, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));

    for (let i = 0; i < SHELL_CLUES.length; i++) {
      const c = SHELL_CLUES[i];
      const g = new THREE.Group();
      g.position.set(c.x, 0.05, c.z);
      const s = new THREE.Mesh(shellGeo, shellMat);
      s.position.y = 0.42;
      const ring = new THREE.Mesh(ringGeo, ringMat);
      g.add(s, ring);
      g.visible = this.step === 'shells' && i === this.clue;
      ctx.root.add(g);
      this.shellMeshes.push(g);
    }

    ctx.interactions.add({
      position: new THREE.Vector3(AARA_POS.x, 0.9, AARA_POS.z),
      radius: 3.0,
      icon: 'talk',
      promptHeight: 2.0,
      enabled: () => this.step === '' && !this.busy,
      onInteract: () => this.talkToAara(),
    });

    this.bannerEl = document.createElement('div');
    this.bannerEl.style.cssText =
      'position:fixed;top:max(14px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:12;pointer-events:none;background:rgba(255,255,255,0.92);color:#0c4a6e;padding:6px 16px;border-radius:999px;font:800 clamp(12px,2vw,15px) system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,0.18);display:flex;align-items:center;gap:8px;white-space:nowrap;';
    const dot = document.createElement('span');
    dot.style.cssText = 'width:10px;height:10px;border-radius:50%;background:#06b6d4;flex-shrink:0;';
    this.bannerText = document.createElement('span');
    this.bannerEl.append(dot, this.bannerText);
    ctx.ui.appendChild(this.bannerEl);

    this.refreshState();
    ctx.onDispose(() => this.dispose());
  }

  get gateReady(): boolean {
    return this.step === 'beach';
  }

  private track<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    return x;
  }

  private refreshState(): void {
    for (let i = 0; i < this.shellMeshes.length; i++) {
      this.shellMeshes[i].visible = this.step === 'shells' && i === this.clue;
    }
    if (this.step === '') {
      this.bannerText.textContent = 'Chapter 11: Gelombang Hiu Kilat — temui Aara di Alun-Alun';
      this.ctx.objectives.set(new THREE.Vector3(AARA_POS.x, 1.0, AARA_POS.z));
    } else if (this.step === 'shells') {
      this.bannerText.textContent = `Chapter 11: Ikuti kerang berkilau ke selatan (${this.clue}/${SHELL_CLUES.length})`;
      const c = SHELL_CLUES[this.clue];
      if (c) this.ctx.objectives.set(new THREE.Vector3(c.x, 0.7, c.z));
    } else {
      this.bannerText.textContent = 'Chapter 11: Masuk ke Gerbang Pantai Botanica di Jalan Selatan!';
      this.ctx.objectives.set(new THREE.Vector3(BEACH_GATE_POS.x, 1.0, BEACH_GATE_POS.z - 1.8));
    }
  }

  private talkToAara(): void {
    if (this.busy || this.step !== '') return;
    this.busy = true;
    const ctx = this.ctx;
    ctx.seq.run(async () => {
      this.aara.emote('wave', 2.4);
      await ctx.dialog.say(
        { id: 'bab11_kota_1', speaker: 'aara', text: 'Halo {nama}! Nelayan mengirim kabar—ada Hiu Kilat yang sangat lincah sedang bermain ombak di Pantai Botanica di selatan kota!' },
        { lockControls: true },
      );
      await ctx.dialog.say(
        { id: 'bab11_kota_2', speaker: 'aara', text: 'Dia meninggalkan jejak kerang berkilau di sepanjang Jalan Selatan untuk mengajak Superglen balap renang!' },
        { lockControls: true },
      );
      await ctx.dialog.say(
        { id: 'bab11_kota_3', speaker: 'nino', text: 'Ayo ikuti 3 kerang berkilau di Jalan Selatan menuju Gerbang Pantai Botanica, {nama}!' },
        { lockControls: true },
      );
      this.step = 'shells';
      this.clue = 0;
      ctx.save.setBab11('shells', 0);
      this.refreshState();
      this.busy = false;
    });
  }

  update(dt: number): void {
    this.time += dt;
    this.aara.update(dt);

    if (this.step === 'shells' && !this.busy && this.clue < SHELL_CLUES.length) {
      const mesh = this.shellMeshes[this.clue];
      if (mesh) {
        mesh.rotation.y = this.time * 2.2;
        mesh.position.y = 0.06 + Math.sin(this.time * 4) * 0.08;
      }
      const p = this.ctx.player.position;
      const c = SHELL_CLUES[this.clue];
      if (Math.hypot(p.x - c.x, p.z - c.z) < 2.6) {
        this.busy = true;
        this.ctx.sfx.bling();
        this.ctx.fx.sparkles.burst(c.x, 0.8, c.z, 22, 2.2, 0x00f5d4, { life: 0.7, up: 2.2, gravity: 2 });
        const hint = c.hint;
        const nextClue = this.clue + 1;
        this.ctx.seq.run(async () => {
          await this.ctx.dialog.say({ id: `bab11_clue_${nextClue}`, speaker: 'nino', text: hint }, { lockControls: false });
          this.clue = nextClue;
          if (this.clue >= SHELL_CLUES.length) {
            this.step = 'beach';
            this.ctx.save.setBab11('beach', SHELL_CLUES.length);
          } else {
            this.ctx.save.setBab11('shells', this.clue);
          }
          this.refreshState();
          this.busy = false;
        });
      }
    }
  }

  dispose(): void {
    this.aara.dispose();
    this.bannerEl.remove();
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
  }
}
