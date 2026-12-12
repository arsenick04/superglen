import * as THREE from 'three';
import { startGate } from '../../core/StartGate';
import type { LevelContext } from '../Level';
import { startOrchardHarvest } from '../progress';
import { AaraActor } from './Aara';
import { roadGroundY } from './CityTerrain';

/** Grand West Road gateway out of Kota Botanica leading to Kebun Buah Bukit. */
export const ORCHARD_GATE_SPOT = { x: -104, z: 0 } as const;

/** Feet spot just inside Kota Botanica when returning from Kebun Buah Bukit. */
export const ORCHARD_RETURN_SPOT = { x: -98.5, y: roadGroundY(-98.5, 0), z: 0, yaw: Math.PI / 2 } as const;

const AARA_SPOT = { x: -14, z: -8 } as const;
const FRUIT_CLUES: readonly { x: number; z: number; hint: string }[] = [
  { x: -36, z: 0, hint: 'Buah pertama! Wah, apel dan mangga segar ini jatuh di Jalan Barat!' },
  { x: -64, z: 0, hint: 'Buah kedua! Baunya harum sekali—jalan ini mengarah ke bukit kebun buah!' },
  { x: -88, z: 0, hint: 'Buah ketiga! Itu dia Gerbang Kebun Buah Bukit di depan, {nama}! Ayo masuk!' },
];

function makeOrchardGateSign(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 176;
  const g = c.getContext('2d');
  if (g) {
    const bg = g.createLinearGradient(0, 6, 0, 170);
    bg.addColorStop(0, '#1b5e20');
    bg.addColorStop(0.55, '#2e7d32');
    bg.addColorStop(1, '#144318');
    g.fillStyle = bg;
    g.strokeStyle = '#a3e635';
    g.lineWidth = 10;
    g.beginPath();
    g.roundRect(6, 6, 500, 164, 24);
    g.fill();
    g.stroke();

    // Painted apple & orange badges flanking the title
    for (const [fx, col] of [[50, '#ef4444'], [462, '#fb923c']] as const) {
      g.fillStyle = col;
      g.beginPath();
      g.arc(fx, 92, 24, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#4ade80';
      g.beginPath();
      g.ellipse(fx + 10, 64, 12, 6, -0.5, 0, Math.PI * 2);
      g.fill();
    }

    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.font = '900 38px "Arial Rounded MT Bold", ui-rounded, system-ui, sans-serif';
    g.lineWidth = 8;
    g.strokeStyle = '#082012';
    g.fillStyle = '#fef08a';
    g.strokeText('KEBUN BUAH BUKIT', 256, 68);
    g.fillText('KEBUN BUAH BUKIT', 256, 68);

    g.font = '800 26px "Arial Rounded MT Bold", ui-rounded, system-ui, sans-serif';
    g.fillStyle = '#dcfce7';
    g.fillText('← Masuk ke Kebun Buah', 256, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Permanent West Road Kebun Buah Bukit Gateway — Wooden orchard pergola draped with leafy vines & giant colorful fruits!
 */
export class OrchardCityGate {
  private readonly ring: THREE.Mesh;
  private readonly disposables: { dispose(): void }[] = [];
  private time = 0;
  private leaving = false;

  constructor(ctx: LevelContext, isEnabled: () => boolean) {
    const g = new THREE.Group();
    const gy = roadGroundY(ORCHARD_GATE_SPOT.x, ORCHARD_GATE_SPOT.z);
    g.position.set(ORCHARD_GATE_SPOT.x, gy, ORCHARD_GATE_SPOT.z);
    g.rotation.y = Math.PI / 2;
    ctx.root.add(g);

    const track = <T extends { dispose(): void }>(x: T): T => {
      this.disposables.push(x);
      return x;
    };

    const postGeo = track(new THREE.BoxGeometry(0.56, 5.9, 0.56));
    const planterGeo = track(new THREE.BoxGeometry(1.15, 0.85, 1.15));
    const pergolaBeamGeo = track(new THREE.BoxGeometry(10.6, 0.34, 0.58));
    const leafGeo = track(new THREE.SphereGeometry(0.56, 10, 8));
    const fruitGeo = track(new THREE.SphereGeometry(0.32, 12, 10));

    const woodMat = track(new THREE.MeshStandardMaterial({ color: 0x7c4a21, roughness: 0.72 }));
    const whiteMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 }));
    const leafMat = track(new THREE.MeshStandardMaterial({ color: 0x2f9e44, roughness: 0.68 }));
    const appleMat = track(new THREE.MeshStandardMaterial({ color: 0xe03131, roughness: 0.25 }));
    const mangoMat = track(new THREE.MeshStandardMaterial({ color: 0xfab005, roughness: 0.28 }));
    const orangeMat = track(new THREE.MeshStandardMaterial({ color: 0xfd7e14, roughness: 0.3 }));
    const fruitMats = [appleMat, mangoMat, orangeMat];

    for (const sx of [-1, 1]) {
      const px = sx * 4.6;
      const planter = new THREE.Mesh(planterGeo, whiteMat);
      planter.position.set(px, 0.42, 0);
      const post = new THREE.Mesh(postGeo, woodMat);
      post.position.set(px, 3.0, 0);
      g.add(planter, post);

      // Lush leafy canopy clusters crowning each pergola post
      for (const [ox, oy, oz, sc] of [[-0.28, 6.1, 0.12, 1.15], [0.28, 6.25, -0.1, 1.0], [0, 6.45, 0.15, 0.9]] as const) {
        const lf = new THREE.Mesh(leafGeo, leafMat);
        lf.scale.setScalar(sc);
        lf.position.set(px + ox, oy, oz);
        g.add(lf);
      }

      // Giant apples/oranges nestled on the leafy post tops
      const topFruit = new THREE.Mesh(fruitGeo, sx < 0 ? appleMat : orangeMat);
      topFruit.position.set(px - sx * 0.32, 6.05, 0.46);
      g.add(topFruit);
    }

    // Pergola rafters across the top + hanging colorful fruits & vine clusters
    const topBeam = new THREE.Mesh(pergolaBeamGeo, woodMat);
    topBeam.position.set(0, 6.15, 0);
    g.add(topBeam);
    for (let i = 0; i < 7; i++) {
      const fx = -3.3 + i * 1.1;
      const lf = new THREE.Mesh(leafGeo, leafMat);
      lf.scale.set(0.95, 0.55, 0.72);
      lf.position.set(fx, 6.45, 0);
      const fr = new THREE.Mesh(fruitGeo, fruitMats[i % fruitMats.length]);
      fr.scale.setScalar(i % 2 === 0 ? 0.92 : 0.78);
      fr.position.set(fx, 6.28, 0.36);
      g.add(lf, fr);
    }

    const signTex = track(makeOrchardGateSign());
    const sign = new THREE.Mesh(
      track(new THREE.BoxGeometry(8.6, 1.9, 0.28)),
      track(new THREE.MeshBasicMaterial({ map: signTex })),
    );
    sign.position.set(0, 5.05, 0);
    g.add(sign);

    const ringGeo = track(new THREE.RingGeometry(1.5, 1.85, 32));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = track(new THREE.MeshBasicMaterial({ color: 0x80ed99, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false }));
    this.ring = new THREE.Mesh(ringGeo, ringMat);
    this.ring.position.set(0, 0.06, 0);
    g.add(this.ring);

    const interactPos = new THREE.Vector3(ORCHARD_GATE_SPOT.x + 1.2, gy + 0.6, ORCHARD_GATE_SPOT.z);
    ctx.interactions.add({
      position: interactPos,
      radius: 4.0,
      icon: 'hand',
      promptHeight: 2.2,
      enabled: () => !this.leaving && isEnabled(),
      onInteract: () => {
        if (this.leaving) return;
        this.leaving = true;
        ctx.sfx.coin();
        ctx.fx.sparkles.burst(interactPos.x, gy + 1.0, interactPos.z, 24, 2.8, 0x80ed99, { life: 0.7, up: 2.5, gravity: 2 });
        void startOrchardHarvest(ctx.game, 'orchardGate', false);
      },
    });

    ctx.onDispose(() => {
      for (const d of this.disposables) d.dispose();
      this.disposables.length = 0;
    });
  }

  update(dt: number): void {
    this.time += dt;
    const pulse = 1 + 0.06 * Math.sin(this.time * 3.0);
    this.ring.scale.set(pulse, 1, pulse);
  }
}

/**
 * Chapter 10 ("Panen Tinggi di Kebun Buah"):
 * Runs in Kota Botanica after Chapter 9 (`bab9` done, `bab10` not done).
 *   step ''        -> Meet Aara near Alun-Alun Barat (hear about Pesta Buah & Jerapah Serakah!)
 *   step 'fruits'  -> Follow 3 glowing fallen fruit clues heading West along West Avenue
 *   step 'orchard' -> Enter the Kebun Buah Bukit gateway at the West edge of Kota Botanica!
 */
export class Chapter10 {
  private aara: AaraActor | null = null;
  private readonly clues: THREE.Group[] = [];
  private readonly disposables: { dispose(): void }[] = [];
  private busy = false;
  private time = 0;
  private step: '' | 'fruits' | 'orchard';
  private clueIdx: number;

  get active(): boolean {
    return !this.ctx.save.isChapterDone('bab10');
  }

  get gateReady(): boolean {
    return this.step === 'orchard' || this.ctx.save.isChapterDone('bab10');
  }

  constructor(
    private readonly ctx: LevelContext,
    lit: THREE.Material,
    private readonly setGoal: (g: { x: number; z: number } | null) => void,
    private readonly showHud: (label: string, color: number) => void,
  ) {
    const saved = ctx.save.data.bab10;
    this.step = saved.step === 'fruits' || saved.step === 'orchard' ? saved.step : '';
    this.clueIdx = Math.max(0, Math.min(3, saved.clue));

    if (this.step === '') {
      this.aara = new AaraActor(lit, ctx.dialog);
      this.aara.setLevel(3);
      this.aara.place(AARA_SPOT.x, AARA_SPOT.z, 0.55);
      ctx.root.add(this.aara.group);

      ctx.interactions.add({
        position: new THREE.Vector3(AARA_SPOT.x, roadGroundY(AARA_SPOT.x, AARA_SPOT.z) + 0.7, AARA_SPOT.z),
        radius: 3.0,
        icon: 'talk',
        promptHeight: 2.0,
        enabled: () => this.step === '' && !this.busy,
        onInteract: () => this.runIntro(),
      });
    }

    // Build 3 glowing fallen-fruit clues along West Avenue.
    const ringGeo = this.track(new THREE.RingGeometry(0.95, 1.32, 24));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = this.track(new THREE.MeshBasicMaterial({ color: 0x80ed99, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    const appleGeo = this.track(new THREE.SphereGeometry(0.32, 12, 10));
    const appleMat = this.track(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x7f1d1d, emissiveIntensity: 0.35, roughness: 0.25 }));
    const mangoGeo = this.track(new THREE.SphereGeometry(0.32, 12, 10));
    mangoGeo.scale(0.86, 1.18, 0.86);
    const mangoMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffb703, emissive: 0x7c4800, emissiveIntensity: 0.35, roughness: 0.25 }));

    for (let i = 0; i < FRUIT_CLUES.length; i++) {
      const c = FRUIT_CLUES[i];
      const cy = roadGroundY(c.x, c.z);
      const g = new THREE.Group();
      g.position.set(c.x, cy + 0.04, c.z);

      const ring = new THREE.Mesh(ringGeo, ringMat);
      const a = new THREE.Mesh(appleGeo, appleMat);
      a.position.set(-0.24, 0.36, 0.14);
      const m = new THREE.Mesh(mangoGeo, mangoMat);
      m.position.set(0.24, 0.4, -0.1);
      g.add(ring, a, m);
      g.visible = this.step === 'fruits' && i === this.clueIdx;
      ctx.root.add(g);
      this.clues.push(g);

      const idx = i;
      ctx.interactions.addZone({
        shape: 'sphere',
        center: new THREE.Vector3(c.x, cy + 0.8, c.z),
        radius: 3.4,
        once: false,
        onEnter: () => {
          if (this.step === 'fruits' && this.clueIdx === idx && !this.busy) {
            this.collectClue(idx);
          }
        },
      });
    }

    ctx.onDispose(() => {
      this.aara?.dispose();
      for (const d of this.disposables) d.dispose();
      this.disposables.length = 0;
    });
  }

  private track<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    return x;
  }

  start(): void {
    this.refreshGoal();
    if (this.step === '') {
      this.ctx.seq.run(async () => {
        await this.ctx.seq.waitUntil(() => startGate.started);
        await this.ctx.seq.wait(0.8);
        if (this.step !== '') return;
        this.showHud('Chapter 10: Panen Tinggi — temui Aara di Alun-Alun', 0x80ed99);
      });
    }
  }

  private refreshGoal(): void {
    if (this.step === '') {
      this.setGoal({ x: AARA_SPOT.x, z: AARA_SPOT.z });
      this.ctx.objectives.set(new THREE.Vector3(AARA_SPOT.x, 0.8, AARA_SPOT.z));
    } else if (this.step === 'fruits' && this.clueIdx < FRUIT_CLUES.length) {
      const c = FRUIT_CLUES[this.clueIdx];
      this.setGoal({ x: c.x, z: c.z });
      this.ctx.objectives.set(new THREE.Vector3(c.x, 0.5, c.z));
      this.clues.forEach((g, i) => { g.visible = i === this.clueIdx; });
    } else {
      this.clues.forEach((g) => { g.visible = false; });
      this.setGoal({ x: ORCHARD_GATE_SPOT.x, z: ORCHARD_GATE_SPOT.z });
      this.ctx.objectives.set(new THREE.Vector3(ORCHARD_GATE_SPOT.x, 1.0, ORCHARD_GATE_SPOT.z));
    }
  }

  private runIntro(): void {
    if (this.busy) return;
    this.busy = true;
    const ctx = this.ctx;
    ctx.seq.run(async () => {
      this.aara?.emote('wave', 2.5);
      await ctx.dialog.say(
        { id: 'bab10_intro_1', speaker: 'aara', text: '{nama}! Pesta Buah Kota Botanica sebentar lagi dimulai, tapi buah-buah terbaik ada di puncak pohon tinggi di Kebun Buah Bukit!' },
        { lockControls: true },
      );
      await ctx.dialog.say(
        { id: 'bab10_intro_2', speaker: 'nino', text: 'Sensor Lab mendeteksi seekor Jerapah Serakah sedang memanen di sana! Ikuti 3 buah jatuh di Jalan Barat menuju Gerbang Kebun Buah Bukit, {nama}!' },
        { lockControls: true },
      );
      await ctx.dialog.say(
        { id: 'bab10_intro_3', speaker: 'aara', text: 'Aku menyusul ke Kebun Buah dengan alat penerjemahku ya! Siapkan kekuatan Lompat Irama dan Terbang Superglen!' },
        { lockControls: true },
      );
      this.step = 'fruits';
      this.clueIdx = 0;
      ctx.save.setBab10('fruits', 0);
      if (this.aara) this.aara.group.visible = false;
      this.showHud('Ikuti Buah Jatuh (0/3)', 0x80ed99);
      this.refreshGoal();
      this.busy = false;
    });
  }

  private collectClue(idx: number): void {
    this.busy = true;
    const ctx = this.ctx;
    const spot = FRUIT_CLUES[idx];
    ctx.sfx.bling();
    ctx.fx.sparkles.burst(spot.x, 0.6, spot.z, 26, 2.8, 0x80ed99, { life: 0.9, up: 2.5, gravity: 2 });
    this.clues[idx].visible = false;

    ctx.seq.run(async () => {
      await ctx.dialog.say({ id: `bab10_clue_${idx + 1}`, speaker: 'nino', text: spot.hint }, { lockControls: false });
      this.clueIdx = idx + 1;
      if (this.clueIdx >= FRUIT_CLUES.length) {
        this.step = 'orchard';
        ctx.save.setBab10('orchard', 3);
        this.showHud('Masuk Gerbang Kebun Buah Bukit!', 0x80ed99);
      } else {
        ctx.save.setBab10('fruits', this.clueIdx);
        this.showHud(`Ikuti Buah Jatuh (${this.clueIdx}/3)`, 0x80ed99);
      }
      this.refreshGoal();
      this.busy = false;
    });
  }

  update(dt: number): void {
    this.time += dt;
    this.aara?.update(dt);
    const pulse = 1 + 0.08 * Math.sin(this.time * 4.2);
    for (let i = 0; i < this.clues.length; i++) {
      const c = this.clues[i];
      if (c.visible) {
        c.scale.set(pulse, 1, pulse);
        c.rotation.y = this.time * 1.6;
      }
    }
  }
}
