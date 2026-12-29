import * as THREE from 'three';
import { Quality } from '../../core/Quality';
import { ShadowFollower } from '../../core/ShadowSnap';
import { startGate } from '../../core/StartGate';
import type { Level, LevelContext } from '../Level';
import { applySky } from '../kota/Sky';
import { mountWorldVisualPolish, type WorldPolishHandle } from '../../fx/WorldVisualPolish';
import { WorldAtmosphere } from '../../fx/WorldAtmosphere';
import { AaraActor } from '../kota/Aara';
import { makeMaterials } from '../bab1/Batch';
import { startCheetahRace, takeArrival, travel } from '../progress';
import { CheetahModel } from './CheetahModel';
import {
  addOverheadBunting,
  buildSavanaMesas,
  makeSavannaGrassTextures,
  makeSavannaTrackTextures,
  mountSavanaNature,
  type SavanaProp,
} from './SavanaAssets';

const HUB_HALF = 22;

function makeBanner(title: string, sub: string, bg: string, border: string): THREE.CanvasTexture {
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
    g.font = '900 44px system-ui, "Arial Rounded MT Bold", sans-serif';
    g.lineWidth = 8;
    g.strokeStyle = 'rgba(0,0,0,0.45)';
    g.fillStyle = '#ffe066';
    g.strokeText(title, 256, 70);
    g.fillText(title, 256, 70);

    g.font = '800 28px system-ui, "Arial Rounded MT Bold", sans-serif';
    g.fillStyle = '#ffffff';
    g.fillText(sub, 256, 130);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Map 1 (Part 2): Padang Savana (`?level=savana`).
 * Open sunlit savanna clearing with HDRI sky, sculpted Quaternius trees & rocks,
 * sandstone mesas, Aara with her translator, sculpted PBR Cheetah Lincah,
 * Chapter 9 intro/outro story dialogues, and direct gates to the Savanna Race & Kota Botanica.
 */
export class SavanaHubLevel implements Level {
  readonly id = 'savana';
  spawn = { x: 0, y: 0, z: 12, yaw: Math.PI };

  private ctx!: LevelContext;
  private sun!: THREE.DirectionalLight;
  private follower: ShadowFollower | null = null;
  private readonly sunOffset = new THREE.Vector3(24, 34, 18);
  private cheetah!: CheetahModel;
  private aara!: AaraActor;
  private atmo!: WorldAtmosphere;
  private polish: WorldPolishHandle | null = null;
  private raceRing!: THREE.Mesh;
  private guideBannerEl: HTMLDivElement | null = null;
  private readonly disposables: { dispose(): void }[] = [];
  private time = 0;
  private busy = false;

  build(ctx: LevelContext): void {
    this.ctx = ctx;
    this.disposables.length = 0;
    this.follower = null;
    this.guideBannerEl = null;
    this.busy = false;

    const arrival = takeArrival(this.id);
    const ch9Done = ctx.save.isChapterDone('bab9');
    const outroPending = ch9Done && arrival === 'savanaAfterRace' && !ctx.save.isChapterDone('bab9-outro');
    if (arrival === 'savanaAfterRace') {
      // Face Aara/Cheetah briefly if the story outro is about to play, else face straight toward the KOTA BOTANICA gate (+Z).
      this.spawn = { x: 0, y: 0, z: -4.2, yaw: outroPending ? Math.PI : 0 };
    } else {
      this.spawn = { x: 0, y: 0, z: 12, yaw: Math.PI };
    }

    // HDRI Sky + golden savanna afternoon warmth + real sun shadows.
    ctx.scene.background = new THREE.Color(0x98d8ff);
    ctx.scene.fog = new THREE.Fog(0xedd9b1, 44, 150);

    const hemi = new THREE.HemisphereLight(0xdcefff, 0xd8a85c, 1.25);
    this.sun = new THREE.DirectionalLight(0xffe6ba, 2.3);
    applySky(ctx.scene, () => {
      hemi.intensity = 0.95;
      this.sun.intensity = 2.15;
    });
    this.sun.castShadow = Quality.shadows;
    if (Quality.shadows) {
      const s = this.sun.shadow;
      s.camera.near = 6;
      s.camera.far = 95;
      s.radius = Quality.isTouch ? 2.0 : 2.8;
      s.bias = -0.0004;
      s.normalBias = 0.04;
      this.follower = new ShadowFollower(this.sun, this.sunOffset, 28, Quality.shadowMapSize);
    }
    ctx.root.add(hemi, this.sun, this.sun.target);
    this.polish = mountWorldVisualPolish(ctx, {
      mood: 'morning',
      surface: 'sand',
      sunOffset: [24, 34, 18],
      rayColor: 0xffe49e,
      rayStrength: 0.19,
      rays: [
        [-14, 0, -14, 1.2], [14, 0, -12, 1.15], [0, 0, -24, 1.25],
        [-18, 0, 8, 1.1], [18, 0, 10, 1.1], [-8, 0, 22, 1.05], [10, 0, 20, 1.05],
      ],
    });
    ctx.onDispose(() => { this.polish = null; });

    ctx.audio.music.setScene('jelajah');

    ctx.game.setPlayerMode('superglen', false);
    ctx.game.setTransformAllowed(true);
    ctx.game.setSkills({ laser: true, shield: true, fly: true });
    ctx.player.flight.maxFlyHeight = 14;
    const bounds = { minX: -HUB_HALF + 1, maxX: HUB_HALF - 1, minZ: -HUB_HALF + 1, maxZ: HUB_HALF - 1 };
    ctx.player.flight.bounds = bounds;
    ctx.player.flight.groundBounds = bounds;

    // Ground + perimeter colliders.
    ctx.physics.addFixedCuboid({ x: HUB_HALF + 6, y: 0.5, z: HUB_HALF + 6 }, { x: 0, y: -0.5, z: 0 });
    ctx.physics.addFixedCuboid({ x: HUB_HALF + 2, y: 5, z: 0.5 }, { x: 0, y: 5, z: -HUB_HALF - 0.5 });
    ctx.physics.addFixedCuboid({ x: HUB_HALF + 2, y: 5, z: 0.5 }, { x: 0, y: 5, z: HUB_HALF + 0.5 });
    ctx.physics.addFixedCuboid({ x: 0.5, y: 5, z: HUB_HALF + 2 }, { x: -HUB_HALF - 0.5, y: 5, z: 0 });
    ctx.physics.addFixedCuboid({ x: 0.5, y: 5, z: HUB_HALF + 2 }, { x: HUB_HALF + 0.5, y: 5, z: 0 });

    this.buildScenery(ctx.root);
    this.buildCharactersAndGates(ctx);

    // Preload cinematics & Chapter 9 voice lines.
    if (!ch9Done) ctx.game.preloadCinematic('cheetah-before');
    else if (outroPending) ctx.game.preloadCinematic('cheetah-after');

    // Story guidance or post-race friendship celebration + unmistakable return-to-city guidance.
    const kotaGateTarget = new THREE.Vector3(0, 0.8, 16.5);
    if (!ch9Done) {
      ctx.objectives.set(new THREE.Vector3(0, 0.5, -8.5));
    } else if (outroPending) {
      ctx.seq.run(async () => {
        await ctx.seq.waitUntil(() => startGate.started);
        await ctx.game.playCinematic('cheetah-after');
        await ctx.seq.wait(0.25);
        this.aara.emote('cheer', 3.0);
        await ctx.dialog.say(
          { id: 'bab9_outro_1', speaker: 'aara', text: 'Horeee! Cheetah Lincah kagum sekali pada Superglen! Dia bilang sekarang kita sahabat balap!' },
          { lockControls: true },
        );
        // Turn Superglen & camera toward the glowing blue KOTA BOTANICA gate so a 5-year-old immediately sees where to walk!
        ctx.player.placeAt(0, 0, -4.2, 0);
        ctx.cameraRig.snapBehind(0);
        ctx.objectives.set(kotaGateTarget);
        this.showReturnGuide('🏙️ Misi Selesai! Jalan ke Gerbang KOTA BOTANICA di depanmu!');
        await ctx.dialog.say(
          { id: 'bab9_outro_2', speaker: 'nino', text: 'Keren, {nama}! Sekarang ayo kembali ke Kota Botanica lewat gerbang biru di depanmu untuk petualangan berikutnya!' },
          { lockControls: true },
        );
        ctx.save.markChapterDone('bab9-outro');
      });
    } else if (arrival === 'savanaAfterRace' || !ctx.save.isChapterDone('bab10')) {
      ctx.objectives.set(kotaGateTarget);
      this.showReturnGuide('🏙️ Ayo kembali ke Gerbang KOTA BOTANICA untuk lanjut petualangan!');
    }

    ctx.onDispose(() => {
      this.guideBannerEl?.remove();
      this.guideBannerEl = null;
      this.cheetah.dispose();
      this.aara.dispose();
      for (const d of this.disposables) d.dispose();
      this.disposables.length = 0;
    });
  }

  private showReturnGuide(text: string): void {
    if (!this.guideBannerEl) {
      const el = document.createElement('div');
      el.style.cssText =
        'position:fixed;bottom:max(78px,calc(env(safe-area-inset-bottom,0px) + 72px));left:50%;transform:translateX(-50%);' +
        'z-index:6;pointer-events:none;padding:10px 22px;border-radius:999px;' +
        'background:linear-gradient(135deg,rgba(15,38,74,0.94),rgba(29,78,216,0.94));' +
        'border:3px solid #72efdd;box-shadow:0 6px 20px rgba(0,0,0,0.35);' +
        'color:#fff;font:800 clamp(14px,2.3vw,18px)/1.25 system-ui,"Arial Rounded MT Bold",sans-serif;' +
        'text-align:center;max-width:min(90vw,560px);text-shadow:0 2px 4px rgba(0,0,0,0.45);';
      this.ctx.ui.appendChild(el);
      this.guideBannerEl = el;
    }
    this.guideBannerEl.textContent = text;
  }

  private track<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    return x;
  }

  private buildScenery(root: THREE.Group): void {
    // Wide PBR savanna meadow.
    const { map: gMap, bump: gBump } = makeSavannaGrassTextures(24, 24);
    this.track(gMap);
    this.track(gBump);
    const groundGeo = this.track(new THREE.PlaneGeometry(180, 180));
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = this.track(new THREE.MeshStandardMaterial({ map: gMap, bumpMap: gBump, bumpScale: 0.08, roughness: 0.92 }));
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = -0.02;
    ground.receiveShadow = Quality.shadows;
    root.add(ground);

    // Warm dirt approach track from Kota gate (z = +16) to the Race Gate (z = -12).
    const { map: tMap, bump: tBump } = makeSavannaTrackTextures(4);
    this.track(tMap);
    this.track(tBump);
    const roadGeo = this.track(new THREE.PlaneGeometry(7.2, 34));
    roadGeo.rotateX(-Math.PI / 2);
    const roadMat = this.track(new THREE.MeshStandardMaterial({ map: tMap, bumpMap: tBump, bumpScale: 0.05, roughness: 0.88 }));
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.position.set(0, 0.01, 1);
    road.receiveShadow = Quality.shadows;
    root.add(road);

    // Overhead festive pennant bunting welcoming Superglen to Padang Savana!
    addOverheadBunting(root, 6.2, 5.2, 6, this.disposables);
    addOverheadBunting(root, 6.2, 5.2, -3, this.disposables);

    // Real 3D Quaternius MegaKit trees, bushes, golden grass tufts, & boulders around the clearing perimeter.
    const props: SavanaProp[] = [];
    const treeTints = [0xf2d974, 0xd8c35a, 0xa8c652, 0xe8ba5a];
    const bushTints = [0xc2be4e, 0x99b848, 0xd8b24c];
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2;
      const dist = 16 + (i % 4) * 5.2;
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      if (Math.abs(x) < 6.5 && z > 8) continue; // keep South arrival clear
      if (Math.abs(x) < 6.5 && z < -8) continue; // keep North race gate clear
      const s = 1.0 + (i % 4) * 0.18;
      props.push({ id: 'tree_a', x, y: 0, z, yaw: a * 2.1, sx: s * 1.15, sy: s * 0.92, sz: s * 1.15, tint: treeTints[i % treeTints.length] });
    }
    for (let i = 0; i < 55; i++) {
      const a = (i / 55) * Math.PI * 2 + 0.15;
      const dist = 10.5 + (i % 5) * 3.8;
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      if (Math.abs(x) < 4.5) continue;
      const s = 0.85 + (i % 3) * 0.28;
      props.push({ id: i % 3 === 0 ? 'bush' : 'grass', x, y: 0, z, yaw: i * 1.4, sx: s, sy: s, sz: s, tint: bushTints[i % bushTints.length] });
    }
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + 0.4;
      const dist = 13.5 + (i % 3) * 4.5;
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      if (Math.abs(x) < 5.5) continue;
      const s = 1.0 + (i % 3) * 0.5;
      props.push({ id: 'rock', x, y: 0, z, yaw: i * 1.9, sx: s, sy: s * 0.8, sz: s, tint: 0xd99b62 });
    }
    mountSavanaNature(root, props, this.disposables);

    // Scenic sandstone mesas on the horizon.
    buildSavanaMesas(
      root,
      [
        [-52, -48, 1.5, 1.0],
        [48, -54, 1.8, 1.2],
        [-64, 14, 1.4, 0.85],
        [62, 18, 1.6, 0.95],
        [0, -76, 2.2, 1.1],
      ],
      this.disposables,
    );
  }

  private buildCharactersAndGates(ctx: LevelContext): void {
    const root = ctx.root;
    const pillarGeo = this.track(new THREE.CylinderGeometry(0.24, 0.28, 4.6, 12));
    const redMat = this.track(new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.45 }));
    const blueMat = this.track(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45 }));
    const goldMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.3, metalness: 0.35 }));
    const capGeo = this.track(new THREE.SphereGeometry(0.36, 12, 10));

    // ---- North Gate: LINTASAN SAVANA (start Balapan Cheetah Lincah) ----
    const best = ctx.save.data.records.cheetahSec;
    const raceSub = best > 0 ? `🏆 Rekor: ${best.toFixed(2)} dtk` : 'Tantang Cheetah Lincah!';
    const raceTex = this.track(makeBanner('LINTASAN SAVANA', raceSub, '#142942', '#ffd166'));
    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(pillarGeo, redMat);
      p.position.set(sx * 3.2, 2.3, -12);
      p.castShadow = Quality.shadows;
      const cap = new THREE.Mesh(capGeo, goldMat);
      cap.position.set(sx * 3.2, 4.75, -12);
      root.add(p, cap);
    }
    const raceBanner = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(5.6, 1.75, 0.28)),
      this.track(new THREE.MeshBasicMaterial({ map: raceTex })),
    );
    raceBanner.position.set(0, 4.15, -12);
    root.add(raceBanner);

    const padGeo = this.track(new THREE.CylinderGeometry(1.35, 1.48, 0.08, 28));
    const padMat = this.track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.35, roughness: 0.45 }));
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(0, 0.04, -8.5);
    root.add(pad);

    const ringGeo = this.track(new THREE.RingGeometry(1.45, 1.68, 32));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = this.track(new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false }));
    this.raceRing = new THREE.Mesh(ringGeo, ringMat);
    this.raceRing.position.set(0, 0.06, -8.5);
    root.add(this.raceRing);

    // Sculpted PBR Cheetah Lincah + Aara right beside the race pad!
    this.cheetah = new CheetahModel(1.12);
    this.cheetah.root.position.set(2.1, 0, -9.2);
    this.cheetah.root.rotation.y = -0.4;
    root.add(this.cheetah.root);

    const mats = makeMaterials();
    this.aara = new AaraActor(mats.lit, ctx.dialog);
    this.atmo = new WorldAtmosphere(ctx, 'savana');
    this.aara.setLevel(3);
    this.aara.place(-2.2, -9.2, 0.4);
    root.add(this.aara.group);

    ctx.interactions.add({
      position: new THREE.Vector3(0, 0.5, -8.5),
      radius: 3.4,
      icon: 'hand',
      promptHeight: 2.0,
      enabled: () => !this.busy,
      onInteract: () => this.onTalkCheetah(),
    });

    // ---- South Gate: KEMBALI KE KOTA BOTANICA ----
    const kotaTex = this.track(makeBanner('KOTA BOTANICA', 'Kembali ke Kota', '#1e3a5f', '#72efdd'));
    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(pillarGeo, blueMat);
      p.position.set(sx * 2.9, 2.3, 17.5);
      p.castShadow = Quality.shadows;
      const cap = new THREE.Mesh(capGeo, goldMat);
      cap.position.set(sx * 2.9, 4.75, 17.5);
      root.add(p, cap);
    }
    const kotaBanner = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(5.1, 1.6, 0.26)),
      this.track(new THREE.MeshBasicMaterial({ map: kotaTex })),
    );
    kotaBanner.position.set(0, 4.1, 17.5);
    kotaBanner.rotation.y = Math.PI;
    root.add(kotaBanner);

    ctx.interactions.add({
      position: new THREE.Vector3(0, 0.6, 16.5),
      radius: 2.8,
      icon: 'hand',
      promptHeight: 1.9,
      enabled: () => !this.busy,
      onInteract: () => {
        if (this.busy) return;
        this.busy = true;
        void travel(ctx.game, 'kota', 'savanaGate');
      },
    });
  }

  private onTalkCheetah(): void {
    if (this.busy) return;
    this.busy = true;
    const ctx = this.ctx;
    const isStory = !ctx.save.isChapterDone('bab9');
    ctx.objectives.clear();

    ctx.seq.run(async () => {
      if (isStory) {
        this.aara.emote('wave', 2.5);
        await ctx.dialog.say(
          { id: 'bab9_meet_1', speaker: 'aara', text: 'Wah, itu dia si pelari kilat! Ternyata seekor Cheetah Lincah! Alat penerjemahku menyala, dengarkan ya!' },
          { lockControls: true },
        );
        await ctx.dialog.say(
          { id: 'bab9_meet_2', speaker: 'aara', text: 'Cheetah bilang: "Hihi, aku pelari tercepat di Padang Savana! Kalau Superglen bisa menyalipku sampai finis, aku janji tidak ngebut sembarangan di kota lagi!"' },
          { lockControls: true },
        );
        await ctx.dialog.say(
          { id: 'bab9_meet_3', speaker: 'nino', text: 'Ayo {nama}! Tunjukkan kecepatan Superglen—dan pilih jalur jawaban yang benar di Gerbang Pintar supaya dapat Turbo!' },
          { lockControls: true },
        );
        await ctx.game.playCinematic('cheetah-before');
      } else {
        ctx.sfx.coin();
        ctx.fx.sparkles.burst(0, 0.8, -8.5, 24, 2.5, 0xffd166, { life: 0.7, up: 2.5, gravity: 2 });
      }
      await startCheetahRace(ctx.game, 'savana', isStory);
    });
  }

  update(dt: number): void {
    this.time += dt;
    const p = this.ctx.player.visualPosition;
    if (this.follower) this.follower.follow(p);
    else {
      this.sun.position.copy(p).add(this.sunOffset);
      this.sun.target.position.copy(p);
    }
    this.cheetah.updateIdle(dt);
    this.aara.update(dt);
    this.atmo.update(dt, p.x, p.y, p.z);
    this.polish?.update(dt);
    const pulse = 1 + 0.06 * Math.sin(this.time * 3.2);
    this.raceRing.scale.set(pulse, 1, pulse);
  }

  dispose(): void {}
}
