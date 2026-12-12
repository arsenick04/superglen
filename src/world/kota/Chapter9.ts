import * as THREE from 'three';
import { startGate } from '../../core/StartGate';
import type { LevelContext } from '../Level';
import { travel } from '../progress';
import { AaraActor } from './Aara';
import { roadGroundY } from './CityTerrain';

/** Grand East Road gateway out of Kota Botanica leading to Padang Savana. */
export const SAVANA_GATE_SPOT = { x: 104, z: 0 } as const;

/** Feet spot just inside Kota Botanica when returning from Padang Savana. */
export const SAVANA_RETURN_SPOT = { x: 98.5, y: roadGroundY(98.5, 0), z: 0, yaw: -Math.PI / 2 } as const;

const AARA_SPOT = { x: 8, z: 18 } as const;
const CLUE_SPOTS: readonly { x: number; z: number; hint: string }[] = [
  { x: 36, z: 0, hint: 'Jejak pertama! Wah, jejak cakar emas Cheetah Lincah ini mengarah lurus ke jalan timur!' },
  { x: 64, z: 0, hint: 'Jejak kedua! Debunya masih berputar—Cheetah Lincah baru saja lewat sini!' },
  { x: 88, z: 0, hint: 'Jejak ketiga! Lihat ke depan, {nama}—jejaknya masuk ke Gerbang Padang Savana!' },
];

function makeGateSign(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 176;
  const g = c.getContext('2d');
  if (g) {
    // Warm African savanna sunset gradient
    const bg = g.createLinearGradient(0, 6, 0, 170);
    bg.addColorStop(0, '#9a3412');
    bg.addColorStop(0.55, '#d97706');
    bg.addColorStop(1, '#78350f');
    g.fillStyle = bg;
    g.strokeStyle = '#ffe066';
    g.lineWidth = 10;
    g.beginPath();
    g.roundRect(6, 6, 500, 164, 24);
    g.fill();
    g.stroke();

    // Decorative sunset sun & twin acacia silhouettes on left/right edges
    g.fillStyle = 'rgba(255, 224, 102, 0.25)';
    g.beginPath();
    g.arc(256, 150, 92, Math.PI, 0);
    g.fill();
    for (const sx of [56, 456]) {
      g.fillStyle = '#451a03';
      g.fillRect(sx - 4, 88, 8, 58);
      g.beginPath();
      g.ellipse(sx, 86, 28, 10, 0, 0, Math.PI * 2);
      g.fill();
    }

    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.font = '900 44px "Arial Rounded MT Bold", ui-rounded, system-ui, sans-serif';
    g.lineWidth = 8;
    g.strokeStyle = '#3b1506';
    g.fillStyle = '#fff3bf';
    g.strokeText('PADANG SAVANA', 256, 68);
    g.fillText('PADANG SAVANA', 256, 68);

    g.font = '800 26px "Arial Rounded MT Bold", ui-rounded, system-ui, sans-serif';
    g.fillStyle = '#ffe066';
    g.fillText('Masuk ke Kawasan Savana →', 256, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Permanent East Road Savana Gateway in Kota Botanica — Safari timber & sandstone arch with golden sun crest.
 */
export class SavanaCityGate {
  private readonly ring: THREE.Mesh;
  private readonly disposables: { dispose(): void }[] = [];
  private time = 0;
  private leaving = false;

  constructor(ctx: LevelContext, isEnabled: () => boolean) {
    const g = new THREE.Group();
    const gy = roadGroundY(SAVANA_GATE_SPOT.x, SAVANA_GATE_SPOT.z);
    g.position.set(SAVANA_GATE_SPOT.x, gy, SAVANA_GATE_SPOT.z);
    g.rotation.y = -Math.PI / 2;
    ctx.root.add(g);

    const track = <T extends { dispose(): void }>(x: T): T => {
      this.disposables.push(x);
      return x;
    };

    // Safari timber logs + sandstone plinths + decorative tribal rope rings + savanna foliage tufts.
    const pillarGeo = track(new THREE.CylinderGeometry(0.3, 0.38, 6.0, 12));
    const plinthGeo = track(new THREE.BoxGeometry(1.1, 0.9, 1.1));
    const ropeGeo = track(new THREE.TorusGeometry(0.36, 0.065, 8, 16));
    ropeGeo.rotateX(Math.PI / 2);
    const bushGeo = track(new THREE.DodecahedronGeometry(0.55, 0));

    const timberMat = track(new THREE.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.78 }));
    const stoneMat = track(new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.82 }));
    const ropeMat = track(new THREE.MeshStandardMaterial({ color: 0xf4d35e, roughness: 0.65 }));
    const goldMat = track(new THREE.MeshStandardMaterial({ color: 0xffc300, roughness: 0.28, metalness: 0.4 }));
    const bushMat = track(new THREE.MeshStandardMaterial({ color: 0xaab838, roughness: 0.85 }));

    for (const sx of [-1, 1]) {
      const px = sx * 4.6;
      const plinth = new THREE.Mesh(plinthGeo, stoneMat);
      plinth.position.set(px, 0.45, 0);
      const p = new THREE.Mesh(pillarGeo, timberMat);
      p.position.set(px, 3.0, 0);
      g.add(plinth, p);

      for (const ry of [1.4, 3.4, 5.4]) {
        const rope = new THREE.Mesh(ropeGeo, ropeMat);
        rope.position.set(px, ry, 0);
        g.add(rope);
      }

      // Savanna golden-olive grass tufts flanking each stone plinth
      const bush = new THREE.Mesh(bushGeo, bushMat);
      bush.scale.set(1.2, 0.72, 1.1);
      bush.position.set(px + sx * 0.72, 0.35, 0.25);
      g.add(bush);
    }

    // Twin rustic horizontal safari timber beams framing the signboard
    const beamGeo = track(new THREE.CylinderGeometry(0.18, 0.18, 10.4, 10));
    beamGeo.rotateZ(Math.PI / 2);
    for (const by of [4.15, 6.08]) {
      const beam = new THREE.Mesh(beamGeo, timberMat);
      beam.position.set(0, by, 0);
      g.add(beam);
    }

    // Radiant golden Savanna Sun crest crowning the top!
    const sunDisc = new THREE.Mesh(track(new THREE.CylinderGeometry(0.72, 0.72, 0.16, 18)), goldMat);
    sunDisc.rotation.x = Math.PI / 2;
    sunDisc.position.set(0, 6.65, 0);
    g.add(sunDisc);
    const rayGeo = track(new THREE.ConeGeometry(0.14, 0.48, 6));
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI * 0.45 + (i / 8) * Math.PI * 0.9;
      const ray = new THREE.Mesh(rayGeo, goldMat);
      ray.position.set(Math.sin(a) * 0.95, 6.65 + Math.cos(a) * 0.95, 0);
      ray.rotation.z = -a;
      g.add(ray);
    }

    const signTex = track(makeGateSign());
    const sign = new THREE.Mesh(
      track(new THREE.BoxGeometry(8.6, 1.9, 0.28)),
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

    const interactPos = new THREE.Vector3(SAVANA_GATE_SPOT.x - 1.2, gy + 0.6, SAVANA_GATE_SPOT.z);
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
        ctx.fx.sparkles.burst(interactPos.x, gy + 1.0, interactPos.z, 24, 2.8, 0xffd166, { life: 0.7, up: 2.5, gravity: 2 });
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
        position: new THREE.Vector3(AARA_SPOT.x, roadGroundY(AARA_SPOT.x, AARA_SPOT.z) + 0.7, AARA_SPOT.z),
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
      const cy = roadGroundY(c.x, c.z);
      const g = new THREE.Group();
      g.position.set(c.x, cy + 0.04, c.z);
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
        center: new THREE.Vector3(c.x, cy + 0.8, c.z),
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
