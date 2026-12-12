import * as THREE from 'three';
import { Quality } from '../../core/Quality';
import type { LevelContext } from '../Level';
import { makeMaterials } from '../bab1/Batch';
import { travel } from '../progress';
import { AaraActor } from './Aara';
import { roadGroundY } from './CityTerrain';

/** North Road gateway position leading out of Kota Botanica into Map 4: Kebun Binatang Botanica. */
export const ZOO_GATE_POS = { x: 0, z: -104 } as const;
/** Where the child stands when coming back from the zoo: in front of the gate, facing south (away from it). */
export const ZOO_RETURN_SPOT = { x: 0, y: roadGroundY(0, -98.5), z: -98.5, yaw: 0 } as const;

const AARA_POS = { x: -9.0, z: -25.0, yaw: 0.9 } as const;

type ClueKind = 'paw' | 'feather' | 'leaf';
const CLUES: readonly { x: number; z: number; kind: ClueKind; hint: string }[] = [
  { x: 0, z: -54, kind: 'paw', hint: 'Jejak cakar! Pasti ada sahabat yang menunggu di ujung Jalan Utara!' },
  { x: 0, z: -76, kind: 'feather', hint: 'Bulu yang cantik! Kita makin dekat dengan taman!' },
  { x: 0, z: -94, kind: 'leaf', hint: 'Daun hijau! Gerbang Kebun Binatang Botanica ada di depan kita!' },
];

/** A rounded banner texture with a gold title and a white sub-line (the title shrinks to fit). */
export function makeZooBanner(title: string, sub: string, bg: string, border: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 176;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = bg;
    g.strokeStyle = border;
    g.lineWidth = 10;
    g.beginPath();
    g.roundRect(6, 6, 500, 164, 24);
    g.fill();
    g.stroke();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    let size = 40;
    g.font = `900 ${size}px system-ui, "Arial Rounded MT Bold", sans-serif`;
    const w = g.measureText(title).width;
    if (w > 450) {
      size = Math.floor((size * 450) / w);
      g.font = `900 ${size}px system-ui, "Arial Rounded MT Bold", sans-serif`;
    }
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
 * North Road gateway in Kota Botanica (`(0, -104)`, on the road, clear of every building) leading to Map 4: Kebun Binatang Botanica.
 */
export class ZooCityGate {
  private readonly disposables: { dispose(): void }[] = [];
  private readonly ring: THREE.Mesh;
  private time = 0;
  private entering = false;

  constructor(ctx: LevelContext, isEnabled: () => boolean) {
    const g = new THREE.Group();
    const gy = roadGroundY(ZOO_GATE_POS.x, ZOO_GATE_POS.z);
    g.position.set(ZOO_GATE_POS.x, gy, ZOO_GATE_POS.z);

    const pillarGeo = this.track(new THREE.CylinderGeometry(0.28, 0.34, 4.9, 12));
    const plinthGeo = this.track(new THREE.BoxGeometry(1.05, 1.0, 1.05));
    const greenMat = this.track(new THREE.MeshStandardMaterial({ color: 0x2f9e44, roughness: 0.55 }));
    const woodMat = this.track(new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.72 }));
    const stoneMat = this.track(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.82 }));
    const goldMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.28, metalness: 0.42 }));
    const leafGeo = this.track(new THREE.SphereGeometry(0.42, 10, 8));

    for (const sx of [-1, 1]) {
      const px = sx * 3.8;
      const plinth = new THREE.Mesh(plinthGeo, stoneMat);
      plinth.position.set(px, 0.5, 0);
      const p = new THREE.Mesh(pillarGeo, woodMat);
      p.position.set(px, 2.55, 0);
      p.castShadow = Quality.shadows;
      const leafCap = new THREE.Mesh(leafGeo, greenMat);
      leafCap.scale.set(1.2, 0.9, 1.1);
      leafCap.position.set(px, 5.15, 0);
      g.add(plinth, p, leafCap);
    }

    // Timber gable beam + festive colorful zoo bunting pennants under the sign!
    const beamGeo = this.track(new THREE.BoxGeometry(8.2, 0.3, 0.44));
    const topBeam = new THREE.Mesh(beamGeo, woodMat);
    topBeam.position.set(0, 5.05, 0);
    g.add(topBeam);

    const pennantGeo = this.track(new THREE.ConeGeometry(0.24, 0.46, 3));
    pennantGeo.rotateX(Math.PI);
    const pennantColors = [0xff6b6b, 0xffd43b, 0x51cf66, 0x4dabf7, 0xff922b, 0xcc5de8];
    for (let i = 0; i < 9; i++) {
      const mat = this.track(new THREE.MeshStandardMaterial({ color: pennantColors[i % pennantColors.length], roughness: 0.45 }));
      const flag = new THREE.Mesh(pennantGeo, mat);
      const t = i / 8;
      const sag = Math.sin(t * Math.PI) * 0.28;
      flag.position.set(-3.1 + t * 6.2, 3.05 - sag, 0.16);
      g.add(flag);
    }

    // Sculpted giant golden Animal Paw-Print emblem crowning the zoo arch!
    const pawPad = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.42, 12, 10)), goldMat);
    pawPad.scale.set(1.15, 0.9, 0.45);
    pawPad.position.set(0, 5.55, 0.08);
    g.add(pawPad);
    const toeGeo = this.track(new THREE.SphereGeometry(0.18, 10, 8));
    for (const [tx, ty] of [[-0.48, 5.95], [-0.18, 6.18], [0.18, 6.18], [0.48, 5.95]] as const) {
      const toe = new THREE.Mesh(toeGeo, goldMat);
      toe.scale.set(1.0, 1.0, 0.5);
      toe.position.set(tx, ty, 0.08);
      g.add(toe);
    }

    // The banner faces +z (the child walks up the road from the south).
    const tex = this.track(makeZooBanner('KEBUN BINATANG BOTANICA', '↑ Masuk ke Taman Sahabat', '#14532d', '#b2f2bb'));
    const banner = new THREE.Mesh(this.track(new THREE.BoxGeometry(6.8, 1.72, 0.26)), this.track(new THREE.MeshBasicMaterial({ map: tex })));
    banner.position.set(0, 4.05, 0);
    g.add(banner);

    const ringGeo = this.track(new THREE.RingGeometry(1.5, 1.85, 32));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = this.track(new THREE.MeshBasicMaterial({ color: 0x69db7c, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false }));
    this.ring = new THREE.Mesh(ringGeo, ringMat);
    this.ring.position.set(0, 0.06, 1.8);
    g.add(this.ring);
    ctx.root.add(g);

    ctx.interactions.add({
      position: new THREE.Vector3(ZOO_GATE_POS.x, gy + 0.6, ZOO_GATE_POS.z + 1.8),
      radius: 3.4,
      icon: 'hand',
      promptHeight: 2.0,
      enabled: () => !this.entering && isEnabled(),
      onInteract: () => {
        if (this.entering) return;
        this.entering = true;
        ctx.sfx.coin();
        ctx.fx.sparkles.burst(ZOO_GATE_POS.x, gy + 1.2, ZOO_GATE_POS.z + 1.5, 24, 2.5, 0x69db7c, { life: 0.7, up: 2.5, gravity: 2 });
        void travel(ctx.game, 'kebun-binatang', 'zooFromKota');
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
 * Chapter 12 ("Pesta Sahabat") in Kota Botanica. Active after `bab11` and until `bab12` is done (or via `?ch12=1`):
 * 1. Aara and Nino at the north Alun-Alun invite the child to a party for all the animal friends.
 * 2. Three glowing clues along the North Road: a paw print, a feather, a leaf (`z = -54, -76, -94`).
 * 3. The `KEBUN BINATANG BOTANICA` gateway at `(0, -104)` opens the zoo (Map 4).
 */
export class Chapter12 {
  private readonly ctx: LevelContext;
  private readonly aara: AaraActor;
  private readonly clueMeshes: THREE.Group[] = [];
  private readonly disposables: { dispose(): void }[] = [];
  private readonly bannerEl: HTMLDivElement;
  private readonly bannerText: HTMLSpanElement;
  private step: '' | 'clues' | 'zoo';
  private clue: number;
  private busy = false;
  private time = 0;

  constructor(ctx: LevelContext, hint?: (label: string, color: number) => void) {
    this.ctx = ctx;
    const saved = ctx.save.data.bab12;
    this.step = saved.step === 'clues' ? 'clues' : saved.step === 'zoo' || saved.step === 'play' ? 'zoo' : '';
    this.clue = Math.max(0, Math.min(CLUES.length, saved.clue));

    const mats = makeMaterials();
    this.aara = new AaraActor(mats.lit, ctx.dialog);
    this.aara.setLevel(3);
    this.aara.place(AARA_POS.x, AARA_POS.z, AARA_POS.yaw);
    ctx.root.add(this.aara.group);

    const pawMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffc233, emissive: 0xff9f1c, emissiveIntensity: 0.5, roughness: 0.35 }));
    const featherMat = this.track(new THREE.MeshStandardMaterial({ color: 0x74c0fc, emissive: 0x339af0, emissiveIntensity: 0.5, roughness: 0.35 }));
    const leafMat = this.track(new THREE.MeshStandardMaterial({ color: 0x69db7c, emissive: 0x2f9e44, emissiveIntensity: 0.5, roughness: 0.35 }));
    const ringGeo = this.track(new THREE.RingGeometry(0.75, 0.98, 24));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = this.track(new THREE.MeshBasicMaterial({ color: 0x69db7c, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    const padGeo = this.track(new THREE.SphereGeometry(0.34, 12, 8));
    padGeo.scale(1, 0.6, 1);
    const toeGeo = this.track(new THREE.SphereGeometry(0.15, 10, 8));
    const featherGeo = this.track(new THREE.SphereGeometry(0.2, 12, 8));
    featherGeo.scale(0.8, 0.12, 3.0);
    const quillGeo = this.track(new THREE.CylinderGeometry(0.02, 0.02, 1.3, 5));
    quillGeo.rotateX(Math.PI / 2);
    const leafGeo = this.track(new THREE.SphereGeometry(0.3, 12, 8));
    leafGeo.scale(1, 0.1, 1.9);

    for (let i = 0; i < CLUES.length; i++) {
      const c = CLUES[i];
      const g = new THREE.Group();
      g.position.set(c.x, roadGroundY(c.x, c.z) + 0.05, c.z);
      const art = new THREE.Group();
      art.position.y = 0.55;
      if (c.kind === 'paw') {
        art.add(new THREE.Mesh(padGeo, pawMat));
        for (let k = 0; k < 4; k++) {
          const a = -0.9 + k * 0.6;
          const toe = new THREE.Mesh(toeGeo, pawMat);
          toe.position.set(Math.sin(a) * 0.5, 0.05, -Math.cos(a) * 0.5);
          art.add(toe);
        }
        art.rotation.x = -0.5;
      } else if (c.kind === 'feather') {
        art.add(new THREE.Mesh(featherGeo, featherMat), new THREE.Mesh(quillGeo, featherMat));
        art.rotation.z = 0.5;
      } else {
        art.add(new THREE.Mesh(leafGeo, leafMat), new THREE.Mesh(quillGeo, leafMat));
        art.rotation.z = -0.4;
      }
      g.add(art, new THREE.Mesh(ringGeo, ringMat));
      g.visible = this.step === 'clues' && i === this.clue;
      ctx.root.add(g);
      this.clueMeshes.push(g);
    }

    ctx.interactions.add({
      position: new THREE.Vector3(AARA_POS.x, roadGroundY(AARA_POS.x, AARA_POS.z) + 0.9, AARA_POS.z),
      radius: 3.0,
      icon: 'talk',
      promptHeight: 2.0,
      enabled: () => this.step === '' && !this.busy,
      onInteract: () => this.talkToAara(),
    });

    this.bannerEl = document.createElement('div');
    this.bannerEl.style.cssText =
      'position:fixed;top:max(14px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:12;pointer-events:none;background:rgba(255,255,255,0.92);color:#14532d;padding:6px 16px;border-radius:999px;font:800 clamp(12px,2vw,15px) system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,0.18);display:flex;align-items:center;gap:8px;white-space:nowrap;';
    const dot = document.createElement('span');
    dot.style.cssText = 'width:10px;height:10px;border-radius:50%;background:#51cf66;flex-shrink:0;';
    this.bannerText = document.createElement('span');
    this.bannerEl.append(dot, this.bannerText);
    ctx.ui.appendChild(this.bannerEl);

    this.refreshState();
    // Arriving (or loading a save) with bab11 done and bab12 not started: say where to go next. The objective beam + minimap star are set in refreshState.
    if (this.step === '') hint?.('Temui Aara di Alun-Alun: Kebun Binatang menunggu!', 0x51cf66);
    ctx.onDispose(() => this.dispose());
  }

  get gateReady(): boolean {
    return this.step === 'zoo';
  }

  /** Test helper: the story step ('' / 'clues' / 'zoo') and clues found. */
  get info(): { step: string; clue: number } {
    return { step: this.step, clue: this.clue };
  }

  private track<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    return x;
  }

  private refreshState(): void {
    const info = this.ctx.game.debugInfo;
    info.ch12Step = this.step;
    info.ch12Clue = this.clue;
    for (let i = 0; i < this.clueMeshes.length; i++) {
      this.clueMeshes[i].visible = this.step === 'clues' && i === this.clue;
    }
    if (this.step === '') {
      this.bannerText.textContent = 'Chapter 12: Pesta Sahabat — temui Aara di Alun-Alun';
      this.ctx.objectives.set(new THREE.Vector3(AARA_POS.x, 1.0, AARA_POS.z));
    } else if (this.step === 'clues') {
      this.bannerText.textContent = `Chapter 12: Ikuti petunjuk ke utara (${this.clue}/${CLUES.length})`;
      const c = CLUES[this.clue];
      if (c) this.ctx.objectives.set(new THREE.Vector3(c.x, 0.7, c.z));
    } else {
      this.bannerText.textContent = 'Chapter 12: Masuk ke Gerbang Kebun Binatang Botanica di Jalan Utara!';
      this.ctx.objectives.set(new THREE.Vector3(ZOO_GATE_POS.x, 1.0, ZOO_GATE_POS.z + 1.8));
    }
  }

  private talkToAara(): void {
    if (this.busy || this.step !== '') return;
    this.busy = true;
    const ctx = this.ctx;
    ctx.seq.run(async () => {
      this.aara.emote('wave', 2.4);
      await ctx.dialog.say(
        { id: 'bab12_kota_1', speaker: 'aara', text: 'Halo {nama}! Aku punya kabar gembira! Semua sahabat hewan kita sekarang tinggal di taman baru, Kebun Binatang Botanica!' },
        { lockControls: true },
      );
      await ctx.dialog.say(
        { id: 'bab12_kota_2', speaker: 'aara', text: 'Mereka mengundang kita ke Pesta Sahabat! Di Jalan Utara ada jejak cakar, bulu, dan daun yang menunjukkan jalannya!' },
        { lockControls: true },
      );
      await ctx.dialog.say(
        { id: 'bab12_kota_3', speaker: 'nino', text: 'Ayo, {nama}! Ikuti jejak cakar, bulu, dan daun di Jalan Utara sampai Gerbang Kebun Binatang Botanica!' },
        { lockControls: true },
      );
      this.step = 'clues';
      this.clue = 0;
      ctx.save.setBab12({ step: 'clues', clue: 0 });
      this.refreshState();
      this.busy = false;
    });
  }

  update(dt: number): void {
    this.time += dt;
    this.aara.update(dt);

    if (this.step === 'clues' && !this.busy && this.clue < CLUES.length) {
      const mesh = this.clueMeshes[this.clue];
      if (mesh) {
        mesh.rotation.y = this.time * 2.0;
        mesh.position.y = 0.06 + Math.sin(this.time * 4) * 0.08;
      }
      const p = this.ctx.player.position;
      const c = CLUES[this.clue];
      if (Math.hypot(p.x - c.x, p.z - c.z) < 2.6) {
        this.busy = true;
        this.ctx.sfx.bling();
        this.ctx.fx.sparkles.burst(c.x, 0.8, c.z, 22, 2.2, 0x69db7c, { life: 0.7, up: 2.2, gravity: 2 });
        const hint = c.hint;
        const nextClue = this.clue + 1;
        this.ctx.seq.run(async () => {
          await this.ctx.dialog.say({ id: `bab12_clue_${nextClue}`, speaker: 'nino', text: hint }, { lockControls: false });
          this.clue = nextClue;
          if (this.clue >= CLUES.length) {
            this.step = 'zoo';
            this.ctx.save.setBab12({ step: 'zoo', clue: CLUES.length });
          } else {
            this.ctx.save.setBab12({ step: 'clues', clue: this.clue });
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
