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
import { startSharkSwim, takeArrival, travel } from '../progress';
import { addOverheadBunting, mountSavanaNature, type SavanaProp } from './SavanaAssets';
import { buildBeachUmbrella, buildCoconutPalm, makeBeachSandTextures, makeOceanWaterTextures } from './BeachAssets';
import { SharkModel } from './SharkModel';
import { BeachDive } from './beach/BeachDive';
import { patchOcean, patchWetSand, SEA } from './beach/SeaShared';

const HUB_HALF = 22;

function makeBeachBanner(title: string, sub: string, bg: string, border: string): THREE.CanvasTexture {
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
    g.font = '900 40px system-ui, "Arial Rounded MT Bold", sans-serif';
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
 * Map 3 (Part 2): Pantai Botanica HD (`?level=pantai`).
 * Sunlit tropical beach bay with HDRI sky, real sun shadows, PBR rippled golden sand,
 * animated crystal-turquoise ocean water, coconut palms, striped beach umbrellas,
 * wooden boardwalk pier, Aara, sculpted PBR Hiu Biru, Chapter 11 intro/outro story dialogs,
 * and direct gates to Balap Renang vs Hiu Biru & Kota Botanica.
 */
export class BeachHubLevel implements Level {
  readonly id = 'pantai';
  spawn = { x: 0, y: 0, z: 12.2, yaw: Math.PI };

  private ctx!: LevelContext;
  private sun!: THREE.DirectionalLight;
  private follower: ShadowFollower | null = null;
  private readonly sunOffset = new THREE.Vector3(24, 34, 18);
  private shark!: SharkModel;
  private aara!: AaraActor;
  private atmo!: WorldAtmosphere;
  private polish: WorldPolishHandle | null = null;
  private talkRing!: THREE.Mesh;
  private waterMap: THREE.CanvasTexture | null = null;
  private waterBump: THREE.CanvasTexture | null = null;
  private guideBannerEl: HTMLDivElement | null = null;
  private readonly disposables: { dispose(): void }[] = [];
  private time = 0;
  private busy = false;
  private dive: BeachDive | null = null;
  /** The objective marker the story wants (the mission "Harta Karun Warga" borrows the marker and gives it back). */
  private baseObjective: THREE.Vector3 | null = null;
  private oceanGeo: THREE.BufferGeometry | null = null;
  private oceanPos = new THREE.Vector3();

  build(ctx: LevelContext): void {
    this.ctx = ctx;
    this.disposables.length = 0;
    this.follower = null;
    this.waterMap = null;
    this.waterBump = null;
    this.guideBannerEl = null;
    this.busy = false;
    this.dive = null;
    this.baseObjective = null;
    this.oceanGeo = null;

    const arrival = takeArrival(this.id);
    const ch11Done = ctx.save.isChapterDone('bab11');
    const outroPending = ch11Done && arrival === 'beachAfterSwim' && !ctx.save.isChapterDone('bab11-outro');
    if (arrival === 'beachAfterSwim') {
      this.spawn = { x: 0, y: 0.35, z: -4.8, yaw: outroPending ? Math.PI : 0 };
    } else {
      this.spawn = { x: 0, y: 0, z: 12.2, yaw: Math.PI };
    }

    // Bright sunny tropical coast HDRI Sky + real sun shadows.
    ctx.scene.background = new THREE.Color(0x88dcff);
    ctx.scene.fog = new THREE.Fog(0xcff6ff, 48, 165);

    const hemi = new THREE.HemisphereLight(0xe6f9ff, 0xf2d18a, 1.3);
    this.sun = new THREE.DirectionalLight(0xfff0cc, 2.35);
    applySky(ctx.scene, () => {
      hemi.intensity = 0.98;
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
      mood: 'day',
      surface: 'sand',
      inWater: () => Boolean(this.dive?.swimming),
      sunOffset: [24, 34, 18],
      rayColor: 0xfff5ce,
      rayStrength: 0.16,
      rays: [
        [-14, 0, -12, 1.2], [14, 0, -10, 1.2], [0, 0, -24, 1.25],
        [-18, 0, 8, 1.15], [18, 0, 8, 1.15],
      ],
    });
    ctx.onDispose(() => { this.polish = null; });

    ctx.audio.music.setScene('jelajah');

    ctx.game.setPlayerMode('superglen', false);
    ctx.game.setTransformAllowed(true);
    ctx.game.setSkills({ laser: true, shield: true, fly: true });
    ctx.player.flight.maxFlyHeight = 14;
    const bounds = { minX: -HUB_HALF + 1, maxX: HUB_HALF - 1, minZ: -12.5, maxZ: HUB_HALF - 1 };
    ctx.player.flight.bounds = bounds;
    ctx.player.flight.groundBounds = bounds;

    // Ground collider: the beach only (z from the waterline to the south wall). The sea has no floor collider: walking into the
    // water switches to swimming (BeachDive); the sea floor is only visual. The pier deck collider stands on its own.
    const groundZ0 = SEA.shoreZ;
    const groundZ1 = HUB_HALF + 8;
    ctx.physics.addFixedCuboid({ x: HUB_HALF + 8, y: 0.5, z: (groundZ1 - groundZ0) / 2 }, { x: 0, y: -0.5, z: (groundZ1 + groundZ0) / 2 });
    // Wooden pier walkway extending from z = +4 to z = -12.5 (elevated 0.34 m above the crystal shallows).
    ctx.physics.addFixedCuboid({ x: 3.1, y: 0.17, z: 8.5 }, { x: 0, y: 0.17, z: -4.2 });
    // Gentle perimeter barriers.
    ctx.physics.addFixedCuboid({ x: HUB_HALF + 2, y: 5, z: 0.5 }, { x: 0, y: 5, z: HUB_HALF + 0.5 });
    ctx.physics.addFixedCuboid({ x: 0.5, y: 5, z: HUB_HALF + 2 }, { x: -HUB_HALF - 0.5, y: 5, z: 0 });
    ctx.physics.addFixedCuboid({ x: 0.5, y: 5, z: HUB_HALF + 2 }, { x: HUB_HALF + 0.5, y: 5, z: 0 });

    this.buildBeachScenery(ctx.root);
    this.buildCharactersAndGates(ctx);
    this.dive = new BeachDive(ctx, {
      hemi,
      sun: this.sun,
      isBusy: () => this.busy,
      oceanGeo: this.oceanGeo!,
      oceanPos: this.oceanPos,
      waterMap: this.waterMap!,
      disposables: this.disposables,
      restoreObjective: () => {
        if (this.baseObjective) ctx.objectives.set(this.baseObjective);
        else ctx.objectives.clear();
      },
    });

    const kotaGateTarget = new THREE.Vector3(0, 0.8, 15.2);
    if (!ch11Done) {
      this.baseObjective = new THREE.Vector3(0, 0.9, -8.2);
      ctx.objectives.set(this.baseObjective);
    } else if (outroPending) {
      ctx.seq.run(async () => {
        await ctx.seq.waitUntil(() => startGate.started);
        await ctx.game.playCinematic('shark-after');
        await ctx.seq.wait(0.45);
        this.aara.emote('cheer', 3.0);
        await ctx.dialog.say(
          { id: 'bab11_outro_1', speaker: 'aara', text: 'Horeee! Hiu Biru senang sekali berenang bersama Superglen! Dia bilang kita sekarang sahabat lautan!' },
          { lockControls: true },
        );
        ctx.player.placeAt(0, 0.35, -4.8, 0);
        ctx.cameraRig.snapBehind(0);
        this.baseObjective = kotaGateTarget;
        ctx.objectives.set(kotaGateTarget);
        this.showReturnGuide('🏙️ Misi Selesai! Jalan ke Gerbang KOTA BOTANICA, lalu temui Aara untuk ke Kebun Binatang!');
        await ctx.dialog.say(
          { id: 'bab11_outro_2', speaker: 'nino', text: 'Hebat, {nama}! Sekarang ayo kembali ke Kota Botanica lewat gerbang biru di depanmu! Kamu juga bisa latihan renang lagi di Ruang Latihan kapan saja!' },
          { lockControls: true },
        );
        await ctx.dialog.say(
          { id: 'bab11_outro_3', speaker: 'nino', text: 'Sahabat-sahabat kita menunggu di Kebun Binatang Botanica, {nama}! Ayo kembali ke kota dan temui Aara di Alun-Alun!' },
          { lockControls: true },
        );
        ctx.save.markChapterDone('bab11-outro');
      });
    } else if (arrival === 'beachAfterSwim') {
      this.baseObjective = kotaGateTarget;
      ctx.objectives.set(kotaGateTarget);
      this.showReturnGuide('🏙️ Jalan ke Gerbang KOTA BOTANICA di depanmu, lalu temui Aara untuk ke Kebun Binatang!');
    }

    ctx.onDispose(() => {
      this.guideBannerEl?.remove();
      this.guideBannerEl = null;
      this.shark.dispose();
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

  private buildBeachScenery(root: THREE.Group): void {
    // 1. Wide sunlit pale-beige beach sand (soft cream, not yellow).
    const { map: sandMap, bump: sandBump } = makeBeachSandTextures(20, 14);
    this.track(sandMap);
    this.track(sandBump);
    const sandGeo = this.track(new THREE.PlaneGeometry(180, 76.5));
    sandGeo.rotateX(-Math.PI / 2);
    const sandMat = this.track(new THREE.MeshStandardMaterial({ map: sandMap, bumpMap: sandBump, bumpScale: 0.06, roughness: 0.92 }));
    patchWetSand(sandMat); // darker, cooler wet sand at the waterline that follows the lapping foam
    const sand = new THREE.Mesh(sandGeo, sandMat);
    sand.position.set(0, -0.02, 39.75); // the beach: z from 1.5 to 78 (the sea floor mesh covers the rest)
    sand.receiveShadow = Quality.shadows;
    root.add(sand);

    // 2. Shimmering crystal-turquoise tropical ocean bay extending north to the horizon!
    const { map: wMap, bump: wBump } = makeOceanWaterTextures(14, 14);
    this.waterMap = this.track(wMap);
    this.waterBump = this.track(wBump);
    // Segmented so the vertex waves (patchOcean) can roll: about 2 m cells (coarser on the light tiers).
    const lightTier = Quality.tier === 'low' || Quality.tier === 'tv';
    const oceanGeo = this.track(new THREE.PlaneGeometry(240, 150, lightTier ? 80 : 120, lightTier ? 50 : 75));
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = this.track(
      new THREE.MeshStandardMaterial({
        map: wMap,
        bumpMap: wBump,
        bumpScale: 0.2,
        roughness: 0.07,
        metalness: 0.22,
        envMapIntensity: 1.55,
      }),
    );
    patchOcean(oceanMat); // waves, depth gradient, shoreline foam; see-through over the shallows
    const ocean = new THREE.Mesh(oceanGeo, oceanMat);
    ocean.position.set(0, 0.02, -74);
    ocean.renderOrder = 3;
    this.oceanGeo = oceanGeo;
    this.oceanPos.copy(ocean.position);
    ocean.receiveShadow = Quality.shadows;
    root.add(ocean);

    // 3. Warm timber boardwalk pier leading straight into the bay!
    const plankMat = this.track(new THREE.MeshStandardMaterial({ color: 0xb67b43, roughness: 0.84 }));
    const postMat = this.track(new THREE.MeshStandardMaterial({ color: 0x7c4f24, roughness: 0.9 }));
    const pierDeck = new THREE.Mesh(this.track(new THREE.BoxGeometry(6.2, 0.34, 17.0)), plankMat);
    pierDeck.position.set(0, 0.17, -4.2);
    pierDeck.receiveShadow = Quality.shadows;
    pierDeck.castShadow = Quality.shadows;
    root.add(pierDeck);

    // Subtle ramp step at south pier entrance (z = +4.4) for effortless walk-up.
    const step = new THREE.Mesh(this.track(new THREE.BoxGeometry(6.2, 0.18, 0.9)), plankMat);
    step.position.set(0, 0.09, 4.7);
    root.add(step);

    const postGeo = this.track(new THREE.CylinderGeometry(0.16, 0.18, 1.35, 10));
    const ropeGeo = this.track(new THREE.CylinderGeometry(0.04, 0.04, 16.0, 6));
    ropeGeo.rotateX(Math.PI / 2);
    const ropeMat = this.track(new THREE.MeshStandardMaterial({ color: 0xf4e3c1, roughness: 0.85 }));
    for (const sx of [-1, 1]) {
      for (let z = 3.6; z >= -12.0; z -= 3.9) {
        const p = new THREE.Mesh(postGeo, postMat);
        p.position.set(sx * 2.95, 0.65, z);
        p.castShadow = Quality.shadows;
        root.add(p);
      }
      const rope = new THREE.Mesh(ropeGeo, ropeMat);
      rope.position.set(sx * 2.95, 1.12, -4.2);
      root.add(rope);
    }

    // Overhead festive beach bunting welcoming Superglen to Pantai Botanica!
    addOverheadBunting(root, 6.4, 6.3, 6.2, this.disposables);

    // 4. Sculpted tropical coconut palms & cheerful beach umbrellas!
    const palms: readonly [number, number, number, number][] = [
      [-11.5, 6.5, 0.6, 7.2],
      [11.8, 7.2, 2.4, 6.8],
      [-16.2, 13.5, 0.2, 7.8],
      [15.8, 14.2, 2.9, 7.5],
      [-9.5, 17.5, -0.5, 6.6],
      [10.2, 18.2, 3.5, 7.0],
      [-18.5, 3.2, 0.9, 6.4],
      [18.8, 3.6, 2.1, 6.6],
    ];
    for (const [x, z, yaw, h] of palms) buildCoconutPalm(root, x, z, yaw, h, this.disposables);

    buildBeachUmbrella(root, -7.8, 7.2, 0xff595e, 0.4, this.disposables);
    buildBeachUmbrella(root, 8.2, 8.4, 0x00bbf9, -0.5, this.disposables);
    buildBeachUmbrella(root, -13.5, 11.2, 0xffca3a, 0.9, this.disposables);
    buildBeachUmbrella(root, 13.8, 12.0, 0x10b981, -0.8, this.disposables);

    // Scenic distant tropical islands on the ocean horizon!
    const islGeo = this.track(new THREE.SphereGeometry(14, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2));
    const islSandMat = this.track(new THREE.MeshStandardMaterial({ color: 0xe0d4b2, roughness: 0.92 }));
    const islHillMat = this.track(new THREE.MeshStandardMaterial({ color: 0x3ea84b, roughness: 0.9 }));
    for (const [ix, iz, sc] of [[-48, -68, 1.5], [52, -74, 1.7], [4, -105, 2.1]] as const) {
      const base = new THREE.Mesh(islGeo, islSandMat);
      base.position.set(ix, -0.4, iz);
      base.scale.set(sc * 1.4, sc * 0.22, sc * 1.1);
      const top = new THREE.Mesh(islGeo, islHillMat);
      top.position.set(ix, 0.2, iz);
      top.scale.set(sc * 0.95, sc * 0.55, sc * 0.85);
      root.add(base, top);
    }

    // Coastal boulders & bushes along the sand perimeter (real Quaternius 3D assets).
    const props: SavanaProp[] = [];
    for (let i = 0; i < 16; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (12 + (i % 4) * 3.2);
      const z = 4 + (i % 5) * 3.8;
      props.push({ id: i % 2 === 0 ? 'rock' : 'bush', x, y: 0, z, yaw: i * 1.4, sx: 1.0, sy: 0.9, sz: 1.0, tint: i % 2 === 0 ? 0xd4c8b4 : 0xd8f8c8 });
    }
    mountSavanaNature(root, props, this.disposables);
  }

  private buildCharactersAndGates(ctx: LevelContext): void {
    const root = ctx.root;

    // Aara on the wooden pier + Sculpted PBR Hiu Biru swimming joyfully right beside the pier!
    const mats = makeMaterials();
    this.aara = new AaraActor(mats.lit, ctx.dialog);
    this.atmo = new WorldAtmosphere(ctx, 'beach');
    this.aara.setLevel(3);
    this.aara.place(-1.7, -8.0, 0.45);
    this.aara.group.position.y = 0.34;
    root.add(this.aara.group);

    this.shark = new SharkModel(1.02);
    this.shark.root.position.set(1.9, 0.34, -8.2);
    this.shark.root.rotation.y = -0.42;
    root.add(this.shark.root);

    // Floating golden interaction ring on the pier in front of Aara & Hiu Biru.
    const ringGeo = this.track(new THREE.RingGeometry(1.25, 1.52, 32));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = this.track(new THREE.MeshBasicMaterial({ color: 0x00f5d4, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    this.talkRing = new THREE.Mesh(ringGeo, ringMat);
    this.talkRing.position.set(0, 0.37, -8.2);
    root.add(this.talkRing);

    // ---- North Pier Gate: ARENA BALAP RENANG ----
    const pillarGeo = this.track(new THREE.CylinderGeometry(0.24, 0.28, 4.4, 12));
    const tealMat = this.track(new THREE.MeshStandardMaterial({ color: 0x0891b2, roughness: 0.42 }));
    const blueMat = this.track(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45 }));
    const goldMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.3, metalness: 0.4 }));
    const capGeo = this.track(new THREE.SphereGeometry(0.35, 12, 10));

    const best = ctx.save.data.records.sharkSec;
    const swimSub = best > 0 ? `🏆 Rekor: ${best.toFixed(2)} dtk` : 'Tantang Hiu Biru!';
    const swimTex = this.track(makeBeachBanner('BALAP RENANG', swimSub, '#0c4a6e', '#00f5d4'));
    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(pillarGeo, tealMat);
      p.position.set(sx * 2.8, 2.54, -11.5);
      p.castShadow = Quality.shadows;
      const cap = new THREE.Mesh(capGeo, goldMat);
      cap.position.set(sx * 2.8, 4.88, -11.5);
      root.add(p, cap);
    }
    const swimBanner = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(5.1, 1.55, 0.24)),
      this.track(new THREE.MeshBasicMaterial({ map: swimTex })),
    );
    swimBanner.position.set(0, 4.25, -11.5);
    root.add(swimBanner);

    ctx.interactions.add({
      position: new THREE.Vector3(0, 0.9, -8.5),
      radius: 3.4,
      icon: 'talk',
      promptHeight: 2.1,
      enabled: () => !this.busy && !this.dive?.swimming,
      onInteract: () => this.onStartChallenge(),
    });

    // ---- South Gate: KOTA BOTANICA ----
    const kotaTex = this.track(makeBeachBanner('KOTA BOTANICA', 'Kembali ke Kota', '#1e3a5f', '#72efdd'));
    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(pillarGeo, blueMat);
      p.position.set(sx * 2.8, 2.2, 16.2);
      p.castShadow = Quality.shadows;
      const cap = new THREE.Mesh(capGeo, goldMat);
      cap.position.set(sx * 2.8, 4.55, 16.2);
      root.add(p, cap);
    }
    const kotaBanner = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(5.0, 1.55, 0.24)),
      this.track(new THREE.MeshBasicMaterial({ map: kotaTex })),
    );
    kotaBanner.position.set(0, 3.95, 16.2);
    kotaBanner.rotation.y = Math.PI;
    root.add(kotaBanner);

    ctx.interactions.add({
      position: new THREE.Vector3(0, 0.6, 15.2),
      radius: 2.8,
      icon: 'hand',
      promptHeight: 1.9,
      enabled: () => !this.busy && !this.dive?.swimming,
      onInteract: () => {
        if (this.busy) return;
        this.busy = true;
        void travel(ctx.game, 'kota', 'beachGate');
      },
    });
  }

  private onStartChallenge(): void {
    if (this.busy) return;
    this.busy = true;
    const ctx = this.ctx;
    const isStory = !ctx.save.isChapterDone('bab11');
    this.baseObjective = null;
    ctx.objectives.clear();

    ctx.seq.run(async () => {
      if (isStory) {
        this.aara.emote('wave', 2.5);
        await ctx.dialog.say(
          { id: 'bab11_meet_1', speaker: 'aara', text: 'Lihat di ujung dermaga itu, {nama}! Itu Hiu Biru—dia memakai rompi kulit keren sekali!' },
          { lockControls: true },
        );
        await ctx.dialog.say(
          { id: 'bab11_meet_2', speaker: 'hiu', text: 'Ayo balap renang melintasi Teluk Botanica! Kalau Superglen sampai finis duluan, aku jadi sahabat laut kalian!' },
          { lockControls: true },
        );
        await ctx.dialog.say(
          { id: 'bab11_meet_3', speaker: 'nino', text: 'Geser jalur, lompati papan ombak, menyelam di bawah tali pelampung, ambil Gelembung Turbo, dan pilih angka Bahasa Inggris yang benar di Gerbang Pintar, {nama}!' },
          { lockControls: true },
        );
        await ctx.game.playCinematic('shark-before');
      } else {
        ctx.sfx.coin();
        ctx.fx.sparkles.burst(0, 1.2, -8.5, 22, 2.4, 0x00f5d4, { life: 0.7, up: 2.5, gravity: 2 });
      }
      await startSharkSwim(ctx.game, 'pantai', isStory);
    });
  }

  fixedUpdate(dt: number): void {
    this.dive?.fixedUpdate(dt);
  }

  update(dt: number): void {
    this.time += dt;

    const p = this.ctx.player.visualPosition;
    if (this.follower) this.follower.follow(p);
    else {
      this.sun.position.copy(p).add(this.sunOffset);
      this.sun.target.position.copy(p);
    }

    // Animate shimmering ocean water & gentle lapping shoreline foam.
    if (this.waterMap) {
      this.waterMap.offset.y = (this.time * 0.08) % 1;
      this.waterMap.offset.x = Math.sin(this.time * 0.4) * 0.04;
    }
    if (this.waterBump) {
      this.waterBump.offset.y = (this.time * 0.11) % 1;
    }

    this.shark.updateIdle(dt);
    this.polish?.update(dt);

    this.aara.update(dt);
    this.atmo.update(dt, p.x, p.y, p.z);
    const pulse = 1 + 0.07 * Math.sin(this.time * 3.4);
    this.talkRing.scale.set(pulse, 1, pulse);
    this.dive?.update(dt);
  }

  dispose(): void {}
}
