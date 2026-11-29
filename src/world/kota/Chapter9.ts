import * as THREE from 'three';
import { startGate } from '../../core/StartGate';
import type { LevelContext } from '../Level';
import { travel } from '../progress';
import { AaraActor } from './Aara';

/** Grand East Road gateway out of Kota Botanica leading to Padang Savana. */
export const SAVANA_GATE_SPOT = { x: 104, z: 0 } as const;

/** Feet spot just inside Kota Botanica when returning from Padang Savana. */
export const SAVANA_RETURN_SPOT = { x: 98.5, y: 0, z: 0, yaw: -Math.PI / 2 } as const;

const AARA_SPOT = { x: 8, z: 18 } as const;
const CLUE_SPOTS: readonly { x: number; z: number; hint: string }[] = [
  { x: 36, z: 0, hint: 'Jejak pertama! Wah, jejak cakar emas Cheetah Lincah ini mengarah lurus ke jalan timur!' },
  { x: 64, z: 0, hint: 'Jejak kedua! Debunya masih berputar—Cheetah Lincah baru saja lewat sini!' },
  { x: 88, z: 0, hint: 'Jejak ketiga! Lihat ke depan, {nama}—jejaknya masuk ke Gerbang Padang Savana!' },
];

function makeGateSign(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#142942';
    g.strokeStyle = '#ffd166';
    g.lineWidth = 10;
    g.beginPath();
    g.roundRect(6, 6, 500, 148, 24);
    g.fill();
    g.stroke();

    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.font = '900 44px system-ui, "Arial Rounded MT Bold", sans-serif';
    g.lineWidth = 8;
    g.strokeStyle = '#071320';
    g.fillStyle = '#ffe066';
    g.strokeText('PADANG SAVANA', 256, 64);
    g.fillText('PADANG SAVANA', 256, 64);

    g.font = '800 28px system-ui, "Arial Rounded MT Bold", sans-serif';
    g.fillStyle = '#ffffff';
    g.fillText('Masuk ke Kawasan Savana →', 256, 120);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Permanent East Road Savana Gateway in Kota Botanica.
 * Visible once Part 1 is complete (during Chapter 9 and permanently after Chapter 9).
 */
export class SavanaCityGate {
  private readonly ring: THREE.Mesh;
  private readonly disposables: { dispose(): void }[] = [];
  private time = 0;
  private leaving = false;

  constructor(ctx: LevelContext, isEnabled: () => boolean) {
    const g = new THREE.Group();
    g.position.set(SAVANA_GATE_SPOT.x, 0, SAVANA_GATE_SPOT.z);
    g.rotation.y = -Math.PI / 2;
    ctx.root.add(g);

    const track = <T extends { dispose(): void }>(x: T): T => {
      this.disposables.push(x);
      return x;
    };

    // Tall straddling highway pillars (clear of traffic lanes at z = +-4.8).
    const pillarGeo = track(new THREE.CylinderGeometry(0.28, 0.34, 5.8, 12));
    const pillarMat = track(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.5 }));
    const goldMat = track(new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.3, metalness: 0.35 }));
    const capGeo = track(new THREE.SphereGeometry(0.42, 12, 10));

    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(pillarGeo, pillarMat);
      p.position.set(sx * 4.6, 2.9, 0);
      const cap = new THREE.Mesh(capGeo, goldMat);
      cap.position.set(sx * 4.6, 5.95, 0);
      g.add(p, cap);
    }

    const signTex = track(makeGateSign());
    const sign = new THREE.Mesh(
      track(new THREE.BoxGeometry(8.6, 1.85, 0.3)),
      track(new THREE.MeshBasicMaterial({ map: signTex })),
    );
    sign.position.set(0, 5.1, 0);
    g.add(sign);

    // Glowing golden travel pad right inside the gateway.
    const ringGeo = track(new THREE.RingGeometry(1.5, 1.85, 32));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = track(new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    this.ring = new THREE.Mesh(ringGeo, ringMat);
    this.ring.position.set(0, 0.06, 0);
    g.add(this.ring);

    const interactPos = new THREE.Vector3(SAVANA_GATE_SPOT.x - 1.2, 0.6, SAVANA_GATE_SPOT.z);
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
        ctx.fx.sparkles.burst(interactPos.x, 1.0, interactPos.z, 24, 2.8, 0xffd166, { life: 0.7, up: 2.5, gravity: 2 });
        void travel(ctx.game, 'savana', 'savanaFromKota');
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
 * Chapter 9 ("Jejak Kilat di Kota"):
 * Runs in Kota Botanica after Part 1 (`ending` done, `bab9` not done).
 *   step ''       -> Meet Aara in Alun-Alun (hear about the lightning-fast yellow runner!)
 *   step 'tracks' -> Follow 3 glowing Golden Paw-Print clues heading East along East Avenue
 *   step 'savana' -> Enter the Padang Savana gateway at the East edge of Kota Botanica!
 */
export class Chapter9 {
  private aara: AaraActor | null = null;
  private readonly clues: THREE.Group[] = [];
  private readonly disposables: { dispose(): void }[] = [];
  private busy = false;
  private time = 0;
  private step: '' | 'tracks' | 'savana';
  private clueIdx: number;

  get active(): boolean {
    return !this.ctx.save.isChapterDone('bab9');
  }

  get gateReady(): boolean {
    return this.step === 'savana' || this.ctx.save.isChapterDone('bab9');
  }

  constructor(
    private readonly ctx: LevelContext,
    lit: THREE.Material,
    private readonly setGoal: (g: { x: number; z: number } | null) => void,
    private readonly showHud: (label: string, color: number) => void,
  ) {
    const saved = ctx.save.data.bab9;
    this.step = saved.step === 'tracks' || saved.step === 'savana' ? saved.step : '';
    this.clueIdx = Math.max(0, Math.min(3, saved.clue));

    // Aara waits excitedly in Alun-Alun during step ''.
    if (this.step === '') {
      this.aara = new AaraActor(lit, ctx.dialog);
      this.aara.setLevel(3);
      this.aara.place(AARA_SPOT.x, AARA_SPOT.z, -0.45);
      ctx.root.add(this.aara.group);

      ctx.interactions.add({
        position: new THREE.Vector3(AARA_SPOT.x, 0.7, AARA_SPOT.z),
        radius: 3.0,
        icon: 'talk',
        promptHeight: 2.0,
        enabled: () => this.step === '' && !this.busy,
        onInteract: () => this.runIntro(),
      });
    }

    // Build 3 glowing golden paw-print clues along East Avenue.
    const discGeo = this.track(new THREE.RingGeometry(0.95, 1.32, 24));
    discGeo.rotateX(-Math.PI / 2);
    const discMat = this.track(new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    const padGeo = this.track(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 12));
    const toeGeo = this.track(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 10));
    const pawMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffb703, emissive: 0xff9f1c, emissiveIntensity: 0.75, roughness: 0.3 }));

    for (let i = 0; i < CLUE_SPOTS.length; i++) {
      const c = CLUE_SPOTS[i];
      const g = new THREE.Group();
      g.position.set(c.x, 0.04, c.z);
      g.rotation.y = Math.PI / 2; // paw toes point East (+X)

      const ring = new THREE.Mesh(discGeo, discMat);
      const pad = new THREE.Mesh(padGeo, pawMat);
      g.add(ring, pad);
      for (const [tx, tz] of [[-0.36, 0.48], [-0.12, 0.62], [0.12, 0.62], [0.36, 0.48]]) {
        const toe = new THREE.Mesh(toeGeo, pawMat);
        toe.position.set(tx, 0, tz);
        g.add(toe);
      }
      g.visible = this.step === 'tracks' && i === this.clueIdx;
      ctx.root.add(g);
      this.clues.push(g);

      const idx = i;
      ctx.interactions.addZone({
        shape: 'sphere',
        center: new THREE.Vector3(c.x, 0.8, c.z),
        radius: 3.4,
        once: false,
        onEnter: () => {
          if (this.step === 'tracks' && this.clueIdx === idx && !this.busy) {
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
        this.showHud('Chapter 9: Jejak Kilat — temui Aara di Alun-Alun', 0xffd166);
      });
    }
  }

  private refreshGoal(): void {
    if (this.step === '') {
      this.setGoal({ x: AARA_SPOT.x, z: AARA_SPOT.z });
      this.ctx.objectives.set(new THREE.Vector3(AARA_SPOT.x, 0.8, AARA_SPOT.z));
    } else if (this.step === 'tracks' && this.clueIdx < CLUE_SPOTS.length) {
      const c = CLUE_SPOTS[this.clueIdx];
      this.setGoal({ x: c.x, z: c.z });
      this.ctx.objectives.set(new THREE.Vector3(c.x, 0.5, c.z));
      this.clues.forEach((g, i) => { g.visible = i === this.clueIdx; });
    } else {
      this.clues.forEach((g) => { g.visible = false; });
      this.setGoal({ x: SAVANA_GATE_SPOT.x, z: SAVANA_GATE_SPOT.z });
      this.ctx.objectives.set(new THREE.Vector3(SAVANA_GATE_SPOT.x, 1.0, SAVANA_GATE_SPOT.z));
    }
  }

  private runIntro(): void {
    if (this.busy) return;
    this.busy = true;
    const ctx = this.ctx;
    ctx.seq.run(async () => {
      this.aara?.emote('wave', 2.5);
      await ctx.dialog.say(
        { id: 'bab9_intro_1', speaker: 'aara', text: '{nama}! Tadi ada bayangan kuning secepat kilat melesat lewat Alun-Alun! Topi warga sampai beterbangan!' },
        { lockControls: true },
      );
      await ctx.dialog.say(
        { id: 'bab9_intro_2', speaker: 'nino', text: 'Sensor Lab mendeteksi jejak energi lari menuju timur kota, {nama}! Ikuti 3 jejak cakar emasnya ke arah Padang Savana!' },
        { lockControls: true },
      );
      await ctx.dialog.say(
        { id: 'bab9_intro_3', speaker: 'aara', text: 'Aku tunggu di Padang Savana bersama alat penerjemahku ya, {nama}! Hati-hati!' },
        { lockControls: true },
      );
      this.step = 'tracks';
      this.clueIdx = 0;
      ctx.save.setBab9('tracks', 0);
      if (this.aara) this.aara.group.visible = false;
      this.showHud('Ikuti Jejak Kilat (0/3)', 0xffd166);
      this.refreshGoal();
      this.busy = false;
    });
  }

  private collectClue(idx: number): void {
    this.busy = true;
    const ctx = this.ctx;
    const spot = CLUE_SPOTS[idx];
    ctx.sfx.bling();
    ctx.fx.sparkles.burst(spot.x, 0.6, spot.z, 26, 2.8, 0xffd166, { life: 0.9, up: 2.5, gravity: 2 });
    this.clues[idx].visible = false;

    ctx.seq.run(async () => {
      await ctx.dialog.say({ id: `bab9_clue_${idx + 1}`, speaker: 'nino', text: spot.hint }, { lockControls: false });
      this.clueIdx = idx + 1;
      if (this.clueIdx >= CLUE_SPOTS.length) {
        this.step = 'savana';
        ctx.save.setBab9('savana', 3);
        this.showHud('Masuk Gerbang Padang Savana!', 0xffd166);
      } else {
        ctx.save.setBab9('tracks', this.clueIdx);
        this.showHud(`Ikuti Jejak Kilat (${this.clueIdx}/3)`, 0xffd166);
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
      if (c.visible) c.scale.set(pulse, 1, pulse);
    }
  }
}
