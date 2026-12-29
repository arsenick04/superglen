import * as THREE from 'three';
import { Quality } from '../../core/Quality';
import { ShadowFollower } from '../../core/ShadowSnap';
import { startGate } from '../../core/StartGate';
import { buildShowCourse, DolphinShow as D, leapApex, LAP, type ShowCourse } from '../../config/dolphinShow';
import type { Level, LevelContext } from '../Level';
import { applySky } from '../kota/Sky';
import { mountWorldVisualPolish, type WorldPolishHandle } from '../../fx/WorldVisualPolish';
import { box, cyl, merge, sph, type Part } from '../kota/ColorMesh';
import { Crowd } from '../kota/Crowd';
import { makeZooBanner } from '../kota/Chapter12';
import { Audience } from '../zoo/Audience';
import { leaveDolphinShow } from '../progress';
import { buildCoconutPalm, makeOceanWaterTextures } from './BeachAssets';
import { DolphinModel } from './DolphinModel';
import './dolphin.css';

const TAU = Math.PI * 2;
/** Superglen's body centre sits this far above the pose origin (the feet) in the swim and leap poses. */
const CENTER_TO_FEET = 0.55;
const SPRING_K = 14;
const SPRING_C = 8;
const COUNTDOWN = 3.1;
const STAND_R0 = 44;

type Phase = 'waiting' | 'countdown' | 'show' | 'finish';

/** One swimmer (Superglen or a dolphin): lateral offset, depth, vertical speed and the state of the current leap. */
interface Body {
  l: number;
  y: number;
  vy: number;
  air: boolean;
  /** Seconds since the launch, the launch speed and depth. */
  ta: number;
  v0: number;
  y0: number;
  /** Barrel roll / flip progress (0 = none, 1 = done). */
  spin: number;
  spinOn: boolean;
}

const newBody = (l = 0, y = -1.7): Body => ({ l, y, vy: 0, air: false, ta: 0, v0: 0, y0: 0, spin: 0, spinOn: false });

interface RingView {
  group: THREE.Group;
  halo: THREE.Mesh;
  mesh: THREE.Mesh;
  done: boolean;
  missed: boolean;
  /** 0..1 pop animation after the ring was collected. */
  pop: number;
}

interface HoopView {
  group: THREE.Group;
  mesh: THREE.Mesh;
  passed: boolean;
  pulse: number;
}

function setText(el: HTMLElement, v: string): void {
  if (el.textContent !== v) el.textContent = v;
}

function stripeTexture(cols: readonly string[], n: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 16;
  const g = c.getContext('2d');
  if (g) {
    const w = 256 / n;
    for (let i = 0; i < n; i++) {
      g.fillStyle = cols[i % cols.length];
      g.fillRect(i * w, 0, w + 1, 16);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/**
 * Chapter 13 / Mini-game: Atraksi Superglen & Lumba-Lumba (`?level=dolphin-show`).
 * Superglen swims clockwise around the show lagoon with two dolphins (Lala and Lulu), through glowing rings under the water, then up
 * a short ramp and out of the water in a high leap through a big hoop (the crowd cheers, splash on the way back in), four times; the
 * last hoop is the big star ring. Steering is gentle (stick or WASD: left / right and up / down, rings are generous and the swimmers are
 * pulled softly to the next ring), the Lompat button (Space) adds a flip in the leap, and a leap happens by itself when it is not pressed.
 * Nobody loses: stars (1 to 3) and coins at the end, then "main lagi" or "selesai".
 */
export class DolphinShowLevel implements Level {
  readonly id = 'dolphin-show';
  readonly spawn = { x: 0, y: 0, z: 0, yaw: 0 };

  private ctx!: LevelContext;
  private course!: ShowCourse;
  private sun!: THREE.DirectionalLight;
  private polish: WorldPolishHandle | null = null;
  private follower: ShadowFollower | null = null;
  private readonly sunOffset = new THREE.Vector3(24, 34, 18);
  private readonly disposables: { dispose(): void }[] = [];
  private waterMap: THREE.CanvasTexture | null = null;
  private waterBump: THREE.CanvasTexture | null = null;
  private crowd!: Crowd;
  private audience!: Audience;
  private readonly rings: RingView[] = [];
  private readonly hoops: HoopView[] = [];
  private readonly ripples: { mesh: THREE.Mesh; t: number }[] = [];
  private ringMatIdle!: THREE.MeshBasicMaterial;
  private ringMatNext!: THREE.MeshBasicMaterial;
  private ringMatDone!: THREE.MeshBasicMaterial;
  private ringMatMiss!: THREE.MeshBasicMaterial;
  private dolphins: DolphinModel[] = [];
  private readonly db: Body[] = [newBody(), newBody()];
  private readonly pl: Body = newBody(0, -1.7);
  private readonly camPose: [number, number, number, number, number, number] = [0, 3, 0, 0, 0, 0];
  private readonly cam = { x: 0, y: 3, z: 0, lx: 0, ly: 0, lz: 0, fov: 52, init: false };

  private phase: Phase = 'waiting';
  private countdownT = COUNTDOWN;
  private lastCount = '';
  private time = 0;
  private elapsed = 0;
  /** Arc length of Superglen, forward speed now, targets of lateral offset and depth. */
  private s = 0;
  private prevS = 0;
  private speedNow = D.speed;
  private tl = 0;
  private ty = -1.7;
  private nextRing = 0;
  private leapIdx = 0;
  private trickArmed = false;
  private trickAt = 0;
  private trickDone = false;
  private swimClock = 0;
  private swimK = 1;
  private diveK = 0;
  private bubbleT = 0;
  private rampOn = false;
  private cueOn = false;

  // Results.
  private ringsGot = 0;
  private hoopsGot = 0;
  private tricks = 0;
  private stars = 0;
  private coinsWon = 0;
  private leaving = false;
  private endOpen = false;
  private releasedLock = false;
  private plays = 0;

  // HUD.
  private hud!: HTMLDivElement;
  private ringsEl!: HTMLElement;
  private hoopsEl!: HTMLElement;
  private tricksEl!: HTMLElement;
  private fillEl!: HTMLElement;
  private marks: HTMLElement[] = [];
  private countEl!: HTMLElement;
  private toastEl!: HTMLElement;
  private cueEl!: HTMLElement;
  private endEl!: HTMLElement;
  private endTitleEl!: HTMLElement;
  private endStarsEl!: HTMLElement;
  private endStatsEl!: HTMLElement;
  private toastT = 0;
  private lastFill = -1;

  build(ctx: LevelContext): void {
    this.ctx = ctx;
    this.course = buildShowCourse();
    this.disposables.length = 0;
    this.rings.length = 0;
    this.hoops.length = 0;
    this.ripples.length = 0;
    this.dolphins = [];
    this.follower = null;
    this.waterMap = null;
    this.waterBump = null;
    this.leaving = false;
    this.endOpen = false;
    this.plays = 0;

    // Bright lagoon: sky, soft fog, one shadow-casting sun.
    ctx.scene.background = new THREE.Color(0x8fdcff);
    ctx.scene.fog = new THREE.Fog(0xcdf1ff, 70, 230);
    const hemi = new THREE.HemisphereLight(0xe4f9ff, 0x1cb5d6, 1.3);
    this.sun = new THREE.DirectionalLight(0xfff1cc, 2.3);
    applySky(ctx.scene, () => {
      hemi.intensity = 1.0;
      this.sun.intensity = 2.1;
    });
    this.sun.castShadow = Quality.shadows;
    if (Quality.shadows) {
      const sh = this.sun.shadow;
      sh.camera.near = 6;
      sh.camera.far = 95;
      sh.radius = Quality.isTouch ? 2.0 : 2.8;
      sh.bias = -0.0004;
      sh.normalBias = 0.04;
      this.follower = new ShadowFollower(this.sun, this.sunOffset, 26, Quality.shadowMapSize);
    }
    ctx.root.add(hemi, this.sun, this.sun.target);
    this.polish = mountWorldVisualPolish(ctx, {
      mood: 'day',
      particles: false,
      rayColor: 0xecfbff,
      rayStrength: 0.16,
      rays: [
        [-18, 0, -18, 1.25], [18, 0, -18, 1.25], [-16, 0, 18, 1.2], [16, 0, 18, 1.2], [0, 0, -28, 1.3],
      ],
    });
    ctx.onDispose(() => { this.polish = null; });
    ctx.audio.music.setScene('berubah');

    ctx.game.setPlayerMode('superglen', false);
    ctx.game.setTransformAllowed(false);
    ctx.game.setSkills({ laser: false, shield: false, fly: false });
    ctx.physics.addFixedCuboid({ x: 90, y: 0.5, z: 90 }, { x: 0, y: -14.5, z: 0 });

    this.buildLagoon(ctx);
    this.buildCourseMeshes(ctx);
    this.buildCrowd(ctx);
    this.buildHud(ctx.ui);

    // Superglen's two friends.
    const cols: readonly [number, number][] = [[0x5f93c4, 2.6], [0x7aa7b8, 2.5]];
    for (const [c, len] of cols) {
      const m = new DolphinModel(len, c);
      ctx.root.add(m.root);
      this.dolphins.push(m);
    }
    this.resetRun(true);
    this.exposeTestHooks();
    ctx.onDispose(() => {
      ctx.player.clearExternalPose();
      ctx.cameraRig.setArenaPose(null);
      ctx.game.pulseButton('jump', false);
      for (const m of this.dolphins) m.dispose();
      this.crowd.dispose();
      for (const d of this.disposables) d.dispose();
      this.disposables.length = 0;
      this.hud.remove();
      delete (window as unknown as { __dolphin?: unknown }).__dolphin;
    });
  }

  private track<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    return x;
  }

  /** World position on the circle: arc length `s`, lateral offset `l` (+ = outward), height `y`. */
  private pos(s: number, l: number, y: number, out: THREE.Vector3): THREE.Vector3 {
    const th = D.startAngle + s / D.radius;
    const r = D.radius + l;
    return out.set(r * Math.cos(th), y, r * Math.sin(th));
  }

  /** Heading (yaw) of the path at arc length `s` (clockwise seen from above). */
  private yawAt(s: number): number {
    return -(D.startAngle + s / D.radius);
  }

  // ---- Scenery ---------------------------------------------------------------------------------------------------------------

  private buildLagoon(ctx: LevelContext): void {
    const root = ctx.root;
    // Sea floor and the translucent water.
    const bedGeo = this.track(new THREE.CircleGeometry(260, 48));
    bedGeo.rotateX(-Math.PI / 2);
    const bed = new THREE.Mesh(bedGeo, this.track(new THREE.MeshStandardMaterial({ color: 0x1aa6c4, roughness: 0.95 })));
    bed.position.y = -8;
    root.add(bed);
    const { map, bump } = makeOceanWaterTextures(30, 30);
    this.waterMap = this.track(map);
    this.waterBump = this.track(bump);
    const waterGeo = this.track(new THREE.CircleGeometry(260, 48));
    waterGeo.rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(
      waterGeo,
      this.track(new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 0.06, roughness: 0.07, metalness: 0.24, envMapIntensity: 1.65, color: 0xc4f0ff, transparent: true, opacity: 0.56, depthWrite: false })),
    );
    water.renderOrder = 2;
    water.receiveShadow = Quality.shadows;
    root.add(water);

    // Buoys along both sides of the swimming lane (one instanced draw).
    const buoyGeo = this.track(new THREE.SphereGeometry(0.26, 10, 8));
    const n = 56;
    const buoys = new THREE.InstancedMesh(buoyGeo, this.track(new THREE.MeshStandardMaterial({ roughness: 0.4 })), n * 2);
    const m4 = new THREE.Matrix4();
    const col = new THREE.Color();
    const pal = [0xff6b6b, 0xffd43b, 0xffffff, 0x4dabf7];
    let k = 0;
    for (const side of [-1, 1]) {
      for (let i = 0; i < n; i++) {
        const th = (i / n) * TAU;
        const r = D.radius + side * 5.6;
        m4.makeTranslation(r * Math.cos(th), 0.12, r * Math.sin(th));
        buoys.setMatrixAt(k, m4);
        buoys.setColorAt(k, col.setHex(pal[i % pal.length]));
        k++;
      }
    }
    buoys.instanceMatrix.needsUpdate = true;
    if (buoys.instanceColor) buoys.instanceColor.needsUpdate = true;
    root.add(buoys);

    // The island in the middle: sand, palms, flags and the big sign.
    const isl = new THREE.Mesh(this.track(new THREE.CylinderGeometry(8.5, 10.5, 1.4, 28)), this.track(new THREE.MeshStandardMaterial({ color: 0xf2d388, roughness: 0.9 })));
    isl.position.y = -0.3;
    root.add(isl);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + 0.3;
      buildCoconutPalm(root, Math.cos(a) * 5.4, Math.sin(a) * 5.4, a * 1.7, 6 + (i % 3) * 0.8, this.disposables);
    }
    const signTex = this.track(makeZooBanner('ATRAKSI LUMBA-LUMBA', 'Superglen & Lala', '#0b5d8a', '#ffe066'));
    const signGeo = this.track(new THREE.PlaneGeometry(9, 3.1));
    const signMat = this.track(new THREE.MeshBasicMaterial({ map: signTex }));
    const posts: Part[] = [
      { g: cyl(0.2, 0.25, 8.4, 8), c: 0xe03131, p: [-4.2, 4.2, 0] },
      { g: cyl(0.2, 0.25, 8.4, 8), c: 0xe03131, p: [4.2, 4.2, 0] },
      { g: sph(0.34, 8, 6), c: 0xffd43b, p: [-4.2, 8.5, 0] },
      { g: sph(0.34, 8, 6), c: 0xffd43b, p: [4.2, 8.5, 0] },
    ];
    const frame = new THREE.Group();
    frame.add(new THREE.Mesh(this.track(merge(posts)), this.track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }))));
    for (const s of [1, -1]) {
      const m = new THREE.Mesh(signGeo, signMat);
      m.position.set(0, 6.7, 0.12 * s);
      m.rotation.y = s === 1 ? 0 : Math.PI;
      frame.add(m);
    }
    frame.position.set(0, 0.4, 0);
    frame.rotation.y = -0.5;
    root.add(frame);

    // Splash ripples (flat rings that grow and fade).
    const rGeo = this.track(new THREE.RingGeometry(0.6, 0.8, 32));
    rGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const mat = this.track(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
      const m = new THREE.Mesh(rGeo, mat);
      m.visible = false;
      m.renderOrder = 3;
      root.add(m);
      this.ripples.push({ mesh: m, t: 1 });
    }

    // Grandstands around the lagoon (four sectors facing the swimmers) built as one stepped lathe each.
    const standMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffcf9e, roughness: 0.85, flatShading: true, side: THREE.DoubleSide }));
    const prof: THREE.Vector2[] = [
      new THREE.Vector2(STAND_R0 - 0.3, -2), new THREE.Vector2(STAND_R0 - 0.3, 1.2), new THREE.Vector2(STAND_R0 + 2.6, 1.2), new THREE.Vector2(STAND_R0 + 2.6, 2.4),
      new THREE.Vector2(STAND_R0 + 5.2, 2.4), new THREE.Vector2(STAND_R0 + 5.2, 3.6), new THREE.Vector2(STAND_R0 + 7.6, 3.6), new THREE.Vector2(STAND_R0 + 7.6, -2),
    ];
    for (const h of this.course.hoops) {
      const thc = D.startAngle + h.s / D.radius;
      const half = 0.3;
      const g = this.track(new THREE.LatheGeometry(prof, 12, Math.PI / 2 - (thc + half), half * 2));
      const stand = new THREE.Mesh(g, standMat);
      stand.receiveShadow = Quality.shadows;
      root.add(stand);
    }
  }

  private buildCourseMeshes(ctx: LevelContext): void {
    const root = ctx.root;
    // Rings: gold = waiting, bright = the next one, green = collected, pale = missed.
    // Drawn after the water (transparent, no depth write) so they glow brightly even deep under the surface.
    const glow = (color: number, opacity: number): THREE.MeshBasicMaterial => this.track(new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    this.ringMatIdle = glow(0xffa31a, 1);
    this.ringMatNext = glow(0xfff06a, 1);
    this.ringMatDone = glow(0x69db7c, 0.85);
    this.ringMatMiss = glow(0xa5d8ff, 0.5);
    const ringGeo = this.track(new THREE.TorusGeometry(D.ringRadius, 0.2, 10, 36));
    const haloGeo = this.track(new THREE.TorusGeometry(D.ringRadius + 0.38, 0.05, 6, 36));
    const haloMat = this.track(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false }));
    const v = new THREE.Vector3();
    for (const r of this.course.rings) {
      const g = new THREE.Group();
      this.pos(r.s, r.l, r.y, v);
      g.position.copy(v);
      g.rotation.y = this.yawAt(r.s);
      const mesh = new THREE.Mesh(ringGeo, this.ringMatIdle);
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.visible = false;
      mesh.renderOrder = 4;
      halo.renderOrder = 4;
      g.add(mesh, halo);
      root.add(g);
      this.rings.push({ group: g, mesh, halo, done: false, missed: false, pop: 0 });
    }
    // Hoops: a striped ring hung from an arch standing on two pontoons; the last one is the big star ring with confetti.
    const stripes = this.track(stripeTexture(['#ff6b6b', '#ffffff', '#ffd43b', '#4dabf7'], 16));
    stripes.repeat.set(3, 1);
    const fire = this.track(stripeTexture(['#e03131', '#f76707', '#ffd43b', '#ff922b'], 12));
    fire.repeat.set(3, 1);
    const stripeMat = this.track(new THREE.MeshBasicMaterial({ map: stripes }));
    const fireMat = this.track(new THREE.MeshBasicMaterial({ map: fire }));
    const lit = this.track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }));
    const starShape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 === 0 ? 0.62 : 0.26;
      const a = (i / 10) * TAU + Math.PI / 2;
      if (i === 0) starShape.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else starShape.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    starShape.closePath();
    const starGeo = this.track(new THREE.ExtrudeGeometry(starShape, { depth: 0.12, bevelEnabled: false }));
    const starMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffd43b, emissive: 0xffa500, emissiveIntensity: 0.6, roughness: 0.35 }));
    this.course.hoops.forEach((h, i) => {
      const g = new THREE.Group();
      this.pos(h.s, 0, 0, v);
      g.position.copy(v);
      g.rotation.y = this.yawAt(h.s);
      const finale = i === this.course.hoops.length - 1;
      const mesh = new THREE.Mesh(this.track(new THREE.TorusGeometry(h.r, finale ? 0.34 : 0.28, 12, 48)), finale ? fireMat : stripeMat);
      mesh.position.y = D.hoopY;
      g.add(mesh);
      const top = D.hoopY + h.r + 1.0;
      const side = h.r + 1.7;
      const parts: Part[] = [
        { g: cyl(0.2, 0.26, top + 0.9, 8), c: 0xe03131, p: [-side, (top - 0.9) / 2, 0] },
        { g: cyl(0.2, 0.26, top + 0.9, 8), c: 0xe03131, p: [side, (top - 0.9) / 2, 0] },
        { g: sph(0.34, 8, 6), c: 0xffd43b, p: [-side, top + 0.05, 0] },
        { g: sph(0.34, 8, 6), c: 0xffd43b, p: [side, top + 0.05, 0] },
        { g: box(side * 2, 0.24, 0.24), c: 0xe03131, p: [0, top - 0.4, 0] },
        { g: cyl(0.03, 0.03, top - 0.4 - D.hoopY - h.r + 0.1, 4), c: 0x343a40, p: [-0.7, (top - 0.4 + D.hoopY + h.r) / 2, 0] },
        { g: cyl(0.03, 0.03, top - 0.4 - D.hoopY - h.r + 0.1, 4), c: 0x343a40, p: [0.7, (top - 0.4 + D.hoopY + h.r) / 2, 0] },
        { g: cyl(0.8, 0.9, 0.5, 14), c: 0xfff1cf, p: [-side, -0.1, 0] },
        { g: cyl(0.8, 0.9, 0.5, 14), c: 0xfff1cf, p: [side, -0.1, 0] },
      ];
      g.add(new THREE.Mesh(this.track(merge(parts)), lit));
      if (finale) {
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * TAU;
          const st = new THREE.Mesh(starGeo, starMat);
          st.position.set(Math.cos(a) * (h.r + 1.1), D.hoopY + Math.sin(a) * (h.r + 1.1), -0.06);
          st.rotation.z = a * 0.5;
          g.add(st);
        }
      }
      root.add(g);
      this.hoops.push({ group: g, mesh, passed: false, pulse: 0 });
    });
    // Start arch: a banner over the water where the show begins.
    const startTex = this.track(makeZooBanner('MULAI!', 'Berenang lewati cincin', '#0b5d8a', '#72efdd'));
    const banner = new THREE.Mesh(this.track(new THREE.PlaneGeometry(5.6, 1.9)), this.track(new THREE.MeshBasicMaterial({ map: startTex, side: THREE.DoubleSide })));
    this.pos(4, 0, 5.4, v);
    banner.position.copy(v);
    banner.rotation.y = this.yawAt(4) + Math.PI; // its face looks back at the swimmers coming up to it
    ctx.root.add(banner);
  }

  private buildCrowd(ctx: LevelContext): void {
    this.crowd = new Crowd(ctx.root);
    this.audience = new Audience(this.crowd, 29);
    const v = new THREE.Vector3();
    // Two rows of cheering people on each grandstand, looking at the swimmers.
    for (const h of this.course.hoops) {
      const thc = D.startAngle + h.s / D.radius;
      for (let row = 0; row < 3; row++) {
        const r = STAND_R0 + 1.3 + row * 2.6;
        const y = 1.2 + row * 1.2;
        const count = 8;
        for (let i = 0; i < count; i++) {
          const th = thc + ((i - (count - 1) / 2) / count) * 0.52 + (row % 2) * 0.012;
          v.set(r * Math.cos(th), y, r * Math.sin(th));
          this.audience.addStanding(v.x, y, v.z, Math.atan2(-v.x, -v.z) + (((i * 7 + row) % 5) - 2) * 0.05, { scale: 0.95 + ((i + row) % 3) * 0.05 });
        }
      }
    }
  }

  // ---- HUD -------------------------------------------------------------------------------------------------------------------

  private buildHud(ui: HTMLElement): void {
    const total = this.course.rings.length;
    const root = document.createElement('div');
    root.className = 'dsh';
    root.innerHTML = `
      <div class="dsh-top">
        <span class="dsh-pill gold dsh-p-rings">⭕ <b class="dsh-rings">0</b>/${total}</span>
        <span class="dsh-pill dsh-p-hoops">🐬 <b class="dsh-hoops">0</b>/${this.course.hoops.length}</span>
        <span class="dsh-pill dsh-p-tricks">🤸 <b class="dsh-tricks">0</b></span>
        <div class="dsh-bar"><div class="dsh-fill"></div></div>
      </div>
      <button type="button" class="dsh-exit" aria-label="Keluar">✖</button>
      <div class="dsh-count"></div>
      <div class="dsh-toast"></div>
      <div class="dsh-cue">🐬 LOMPAT!</div>
      <div class="dsh-end">
        <div class="dsh-panel">
          <div class="dsh-title"></div>
          <div class="dsh-stars"><span>⭐</span><span>⭐</span><span>⭐</span></div>
          <div class="dsh-stats"></div>
          <div class="dsh-row">
            <button type="button" class="dsh-btn again" aria-label="Main lagi">🔁</button>
            <button type="button" class="dsh-btn ok" aria-label="Selesai">✅</button>
          </div>
        </div>
      </div>`;
    ui.appendChild(root);
    this.hud = root;
    const q = <T extends HTMLElement>(sel: string): T => root.querySelector(sel) as T;
    this.ringsEl = q('.dsh-rings');
    this.hoopsEl = q('.dsh-hoops');
    this.tricksEl = q('.dsh-tricks');
    this.fillEl = q('.dsh-fill');
    this.countEl = q('.dsh-count');
    this.toastEl = q('.dsh-toast');
    this.cueEl = q('.dsh-cue');
    this.endEl = q('.dsh-end');
    this.endTitleEl = q('.dsh-title');
    this.endStarsEl = q('.dsh-stars');
    this.endStatsEl = q('.dsh-stats');
    const bar = q('.dsh-bar');
    for (const h of this.course.hoops) {
      const m = document.createElement('i');
      m.className = 'dsh-mark';
      m.style.left = `${(h.s / this.course.end) * 100}%`;
      bar.appendChild(m);
      this.marks.push(m);
    }
    // iOS Safari: tap on pointerdown (a click is delayed or lost over the WebGL canvas); Enter / Space for the keyboard.
    const bind = (el: Element, fn: () => void): void => {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        fn();
      });
      el.addEventListener('keydown', (e) => {
        const ke = e as KeyboardEvent;
        if (ke.code === 'Enter' || ke.code === 'Space') {
          ke.preventDefault();
          ke.stopPropagation();
          fn();
        }
      });
    };
    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'touchstart'] as const) this.endEl.addEventListener(ev, (e) => e.stopPropagation());
    bind(q('.dsh-exit'), () => this.exit());
    bind(q('.dsh-btn.again'), () => this.pressEnd(true));
    bind(q('.dsh-btn.ok'), () => this.pressEnd(false));
  }

  private toast(msg: string, secs = 1.3): void {
    setText(this.toastEl, msg);
    this.toastEl.classList.add('show');
    this.toastT = secs;
  }

  private pop(el: HTMLElement): void {
    const p = el.parentElement;
    if (!p) return;
    p.classList.remove('pop');
    void p.offsetWidth;
    p.classList.add('pop');
  }

  private exit(): void {
    if (this.leaving) return;
    this.leaving = true;
    void leaveDolphinShow(this.ctx.game);
  }

  /** The end card buttons: again = another run, done = back to the zoo. */
  private pressEnd(again: boolean): void {
    if (!this.endOpen || this.leaving) return;
    if (again) {
      this.endEl.classList.remove('show');
      this.endOpen = false;
      if (this.releasedLock) {
        this.releasedLock = false;
        try {
          const r = document.querySelector('canvas')?.requestPointerLock() as unknown;
          if (r instanceof Promise) r.catch(() => undefined);
        } catch {
          // no gesture: the next click captures the mouse
        }
      }
      this.resetRun(false);
    } else {
      this.exit();
    }
  }

  // ---- Run -------------------------------------------------------------------------------------------------------------------

  private resetRun(waitForGate: boolean): void {
    this.phase = waitForGate && !startGate.started ? 'waiting' : 'countdown';
    this.countdownT = COUNTDOWN;
    this.lastCount = '';
    this.s = this.prevS = 0;
    this.speedNow = D.speed;
    this.tl = 0;
    this.ty = -1.7;
    this.nextRing = 0;
    this.leapIdx = 0;
    this.trickArmed = false;
    this.trickDone = false;
    this.trickAt = 0;
    this.elapsed = 0;
    this.ringsGot = 0;
    this.hoopsGot = 0;
    this.tricks = 0;
    this.swimK = 1;
    this.diveK = 0;
    this.rampOn = false;
    this.cueOn = false;
    Object.assign(this.pl, newBody(0, -1.7));
    this.db[0] = newBody(D.dolphinSide, -1.9);
    this.db[1] = newBody(-D.dolphinSide, -1.6);
    for (const r of this.rings) {
      r.done = false;
      r.missed = false;
      r.pop = 0;
      r.group.visible = true;
      r.group.scale.setScalar(1);
      r.mesh.material = this.ringMatIdle;
    }
    for (const h of this.hoops) {
      h.passed = false;
      h.pulse = 0;
    }
    for (const m of this.marks) m.classList.remove('done');
    this.ringsEl.textContent = '0';
    this.hoopsEl.textContent = '0';
    this.tricksEl.textContent = '0';
    this.cueEl.classList.remove('show');
    this.toastEl.classList.remove('show');
    this.ctx.game.pulseButton('jump', false);
    this.endEl.classList.remove('show');
    this.endOpen = false;
    this.cam.init = false;
    this.poseAll(0, true);
    this.updateCamera(1);
  }

  private startShow(): void {
    this.phase = 'show';
    this.plays++;
    this.audience.cheer(1.5);
    this.ctx.sfx.battleStart();
    this.toast('Berenang!', 1.1);
  }

  /** Lompat: a flip in the leap (before, during, or just after the take-off). */
  private jump(): void {
    if (this.phase !== 'show' || this.leapIdx >= this.course.hoops.length) return;
    const h = this.course.hoops[this.leapIdx];
    if (this.trickDone || this.trickArmed) return;
    if (this.s < h.ramp - D.trickLead) {
      // Too early: a little bubble pop, no harm.
      this.ctx.sfx.ollie();
      this.ctx.fx.sparkles.burst(this.pos(this.s, this.pl.l, this.pl.y, this.v1).x, this.pl.y + 0.3, this.v1.z, 6, 1.2, 0xcffafe, { life: 0.5, up: 1.2, gravity: 0.5 });
      return;
    }
    if (this.pl.air) this.startTrick();
    else this.trickArmed = true;
    this.ctx.game.pulseButton('jump', false);
  }

  private startTrick(): void {
    if (this.trickDone) return;
    this.trickDone = true;
    this.trickArmed = false;
    this.tricks++;
    this.pl.spinOn = true;
    this.pl.spin = 0;
    for (const b of this.db) {
      b.spinOn = true;
      b.spin = 0;
    }
    this.ctx.player.triggerExternalFlip();
    this.ctx.sfx.doubleJump();
    this.ctx.sfx.bling();
    this.toast('Salto! 🤸');
    setText(this.tricksEl, String(this.tricks));
    this.pop(this.tricksEl);
    this.audience.cheer(2);
  }

  private readonly v1 = new THREE.Vector3();

  /** Start a leap for a body from its current depth (apex is `apexY` for the player, a little lower or higher for the dolphins). */
  private launch(b: Body, vyMul: number): void {
    b.air = true;
    b.ta = 0;
    b.y0 = Math.min(-0.8, b.y);
    // v0 chosen so the apex is the same as the planned arc whatever the depth: apex = y0 + v0^2 / 2g.
    b.v0 = Math.sqrt(2 * D.gravity * Math.max(2, D.apexY - b.y0)) * vyMul;
    b.vy = b.v0;
  }

  private splash(x: number, z: number, big: boolean): void {
    this.ctx.fx.sparkles.burst(x, 0.15, z, big ? 26 : 12, big ? 4 : 2.4, 0xe8fbff, { life: 0.7, up: big ? 3.2 : 2.2, gravity: 4 });
    for (const r of this.ripples) {
      if (r.t >= 1) {
        r.t = 0;
        r.mesh.position.set(x, 0.06, z);
        r.mesh.visible = true;
        break;
      }
    }
  }

  private collectRing(i: number): void {
    const r = this.rings[i];
    r.done = true;
    r.pop = 0.001;
    r.mesh.material = this.ringMatDone;
    this.ringsGot++;
    setText(this.ringsEl, String(this.ringsGot));
    this.pop(this.ringsEl);
    this.ctx.sfx.ringPass();
    const v = this.v1.copy(r.group.position);
    this.ctx.fx.sparkles.burst(v.x, v.y, v.z, 14, 2.4, 0xffe066, { life: 0.8, up: 1.4, gravity: 1 });
  }

  fixedUpdate(dt: number): void {
    const ctx = this.ctx;
    if (this.phase === 'waiting') {
      if (startGate.started) this.phase = 'countdown';
      this.poseAll(dt, false);
      return;
    }
    if (this.phase === 'countdown') {
      this.countdownT -= dt;
      const label = this.countdownT > 2 ? '3' : this.countdownT > 1 ? '2' : this.countdownT > 0 ? '1' : 'MULAI!';
      if (label !== this.lastCount) {
        this.lastCount = label;
        setText(this.countEl, label);
        this.countEl.classList.add('show');
        if (label === 'MULAI!') {
          this.startShow();
        } else {
          ctx.sfx.blip();
        }
      }
      this.swimClock += dt * 0.5;
      this.poseAll(dt, false);
      return;
    }
    if (this.phase === 'show') this.stepShow(dt);
    else this.stepFinish(dt);
    this.poseAll(dt, false);
  }

  private stepShow(dt: number): void {
    const ctx = this.ctx;
    const course = this.course;
    this.elapsed += dt;
    if (ctx.input.wasPressed('jump')) this.jump();
    if (this.countEl.classList.contains('show') && this.elapsed > 0.8) this.countEl.classList.remove('show');
    this.prevS = this.s;
    this.s += this.speedNow * dt;
    const s = this.s;
    const pl = this.pl;
    const hoop = this.leapIdx < course.hoops.length ? course.hoops[this.leapIdx] : null;

    // ---- Steering ----
    const mv = ctx.input.move;
    const inx = mv.x;
    const iny = mv.y;
    const idle = Math.hypot(inx, iny) < 0.15;
    const ramp = hoop !== null && s >= hoop.ramp && !pl.air;
    if (ramp !== this.rampOn) {
      this.rampOn = ramp;
      if (ramp && !this.trickDone) ctx.game.pulseButton('jump', true);
    }
    if (pl.air) {
      this.tl += (0 - this.tl) * (1 - Math.exp(-6 * dt));
    } else if (ramp) {
      // The ramp: the swimmers are lined up with the hoop and dive a little to gain speed for the leap.
      this.tl += (0 - this.tl) * (1 - Math.exp(-5 * dt));
      this.ty += (D.leapY0 - this.ty) * (1 - Math.exp(-5 * dt));
    } else {
      this.tl = Math.max(-D.lateralMax, Math.min(D.lateralMax, this.tl - inx * 4.2 * dt));
      this.ty = Math.max(D.depthMin, Math.min(D.depthMax, this.ty + iny * 3.4 * dt));
      // Soft help: the next ring pulls the swimmer gently (a lot when the stick is left alone).
      let nr: (typeof course.rings)[number] | null = null;
      while (this.nextRing < course.rings.length && (course.rings[this.nextRing].s < s - 1 || this.rings[this.nextRing].done)) this.nextRing++;
      if (this.nextRing < course.rings.length) nr = course.rings[this.nextRing];
      if (nr && nr.s - s < 20) {
        const k = 1 - Math.exp(-(idle ? 2.2 : 0.7) * dt);
        this.tl += (nr.l - this.tl) * k;
        this.ty += (nr.y - this.ty) * k;
      } else if (idle) {
        const k = 1 - Math.exp(-0.8 * dt);
        this.tl += (0 - this.tl) * k;
        this.ty += (-1.75 - this.ty) * k;
      }
    }

    // ---- Superglen and the dolphins ----
    this.stepBody(pl, dt, this.tl, this.ty, 0);
    this.stepBody(this.db[0], dt, Math.max(-D.lateralMax - 1, Math.min(D.lateralMax + 1, pl.l + D.dolphinSide)), pl.y + Math.sin(this.elapsed * 2.1) * 0.3, 1);
    this.stepBody(this.db[1], dt, Math.max(-D.lateralMax - 1, Math.min(D.lateralMax + 1, pl.l - D.dolphinSide)), pl.y + Math.sin(this.elapsed * 2.6 + 2) * 0.3, 2);

    // ---- Hoop, landing, take-off ----
    if (hoop && pl.air) {
      const h = this.hoops[this.leapIdx];
      if (!h.passed && this.prevS < hoop.s && s >= hoop.s) {
        h.passed = true;
        h.pulse = 1;
        this.hoopsGot++;
        setText(this.hoopsEl, String(this.hoopsGot));
        this.pop(this.hoopsEl);
        this.marks[this.leapIdx]?.classList.add('done');
        const finale = this.leapIdx === course.hoops.length - 1;
        ctx.sfx.fanfare();
        this.audience.cheer(finale ? 6 : 3);
        const p = this.pos(hoop.s, 0, D.hoopY, this.v1);
        ctx.fx.sparkles.burst(p.x, p.y, p.z, finale ? 90 : 36, finale ? 6 : 4.2, -1, { life: 1.6, up: 2.4, gravity: 3 });
        this.toast(finale ? 'Hebat sekali! ⭐' : ['Wow!', 'Keren!', 'Hebat!'][this.leapIdx % 3], 1.4);
      }
    }
    if (pl.air === false && this.prevAir) {
      // Back in the water: the splash and the end of the leap.
      const p = this.pos(s, pl.l, 0, this.v1);
      this.splash(p.x, p.z, true);
      ctx.sfx.land(0.9);
      this.leapIdx++;
      this.trickDone = false;
      this.trickArmed = false;
      if (this.leapIdx >= course.hoops.length) {
        this.beginFinish();
      } else {
        this.nextRing = Math.max(0, this.nextRing);
      }
    }
    const next = this.leapIdx < course.hoops.length ? course.hoops[this.leapIdx] : null;
    if (next && !pl.air && s >= next.launch) {
      this.launch(pl, 1);
      this.launch(this.db[0], 0.97);
      this.launch(this.db[1], 1.03);
      this.rampOn = false;
      ctx.game.pulseButton('jump', false);
      ctx.sfx.jump(true);
      this.audience.cheer(1.2);
      this.trickAt = 0.2;
      // The ring hunt is over for this segment: remaining rings stay where they are.
    }
    if (pl.air && this.trickArmed && pl.ta >= this.trickAt) this.startTrick();
    this.prevAir = pl.air;
    for (let i = 0; i < this.db.length; i++) {
      const b = this.db[i];
      if (!b.air && this.prevDAir[i]) {
        const p = this.pos(s + (i === 0 ? 0.9 : -0.5), b.l, 0, this.v1);
        this.splash(p.x, p.z, false);
      }
      this.prevDAir[i] = b.air;
    }

    // ---- Rings ----
    if (!pl.air) {
      for (let i = this.nextRing; i < this.rings.length; i++) {
        const rc = course.rings[i];
        if (rc.s > s + 1) break;
        const rv = this.rings[i];
        if (rv.done || rv.missed) continue;
        if (this.prevS < rc.s && s >= rc.s) {
          const dl = pl.l - rc.l;
          const dy = pl.y - rc.y;
          if (dl * dl + dy * dy <= D.ringHit * D.ringHit) this.collectRing(i);
          else {
            rv.missed = true;
            rv.mesh.material = this.ringMatMiss;
          }
        }
      }
    }
    // Bubbles behind the swimmer.
    this.bubbleT -= dt;
    if (this.bubbleT <= 0 && !pl.air) {
      this.bubbleT = 0.16;
      const p = this.pos(s - 0.8, pl.l, pl.y, this.v1);
      ctx.fx.sparkles.burst(p.x, p.y, p.z, 2, 0.5, 0xcffafe, { life: 0.6, up: 0.9, gravity: -0.3 });
    }
    // The cue shows during the ramp and the first part of the leap, until the flip is done.
    const cue = (ramp || (pl.air && pl.ta < 0.5)) && !this.trickDone && !this.trickArmed;
    if (cue !== this.cueOn) {
      this.cueOn = cue;
      this.cueEl.classList.toggle('show', cue);
    }
  }

  private prevAir = false;
  private readonly prevDAir: boolean[] = [false, false];

  private beginFinish(): void {
    this.phase = 'finish';
    this.cueOn = false;
    this.cueEl.classList.remove('show');
    this.ctx.game.pulseButton('jump', false);
    this.ctx.seq.run(() => this.finishShow());
  }

  private stepFinish(dt: number): void {
    // Glide to a stop at the surface while the crowd cheers.
    this.speedNow *= Math.exp(-1.4 * dt);
    this.prevS = this.s;
    this.s += this.speedNow * dt;
    this.tl += (0 - this.tl) * (1 - Math.exp(-2 * dt));
    this.stepBody(this.pl, dt, this.tl, -0.9, 0);
    this.stepBody(this.db[0], dt, this.pl.l + D.dolphinSide, -0.9, 1);
    this.stepBody(this.db[1], dt, this.pl.l - D.dolphinSide, -0.9, 2);
    if (this.toastT <= 0) this.toastEl.classList.remove('show');
  }

  /** Stars, coins, the story lines the first time, then the end card. */
  private async finishShow(): Promise<void> {
    const ctx = this.ctx;
    const total = this.course.rings.length;
    const frac = total > 0 ? this.ringsGot / total : 1;
    this.stars = 1 + (frac >= 0.5 ? 1 : 0) + (frac >= 0.8 && this.tricks >= 1 ? 1 : 0);
    const first = !ctx.save.isChapterDone('bab13');
    let coins = D.coinsBase + this.ringsGot + this.tricks * D.coinsPerTrick + (this.stars - 1) * D.coinsPerExtraStar;
    if (first) coins += D.coinsFirst;
    this.coinsWon = coins;
    ctx.save.addCoins(coins);
    ctx.save.recordBestScore('dolphinStars', this.stars);
    ctx.save.recordBestScore('dolphinRings', this.ringsGot);
    if (first) {
      ctx.save.markChapterDone('bab13-ribbon');
      ctx.save.markChapterDone('bab13');
    }
    ctx.sfx.fanfare();
    this.audience.cheer(8);
    const p = this.pos(this.s, 0, 2, this.v1);
    for (let k = 0; k < 5; k++) {
      ctx.fx.sparkles.burst(p.x + (k - 2) * 3, 3 + (k % 2), p.z, 40, 5, -1, { life: 1.6, up: 2.5, gravity: 3 });
      await ctx.seq.wait(0.45);
    }
    await ctx.seq.wait(0.6);
    if (first) {
      await ctx.dialog.say({ id: 'bab13_wrap_1', speaker: 'lumba', text: 'Cit cit! Kita hebat sekali, {nama}! Semua penonton bersorak untukmu!' }, { lockControls: true });
      await ctx.dialog.say({ id: 'bab13_wrap_2', speaker: 'aara', text: 'Atraksi Lumba-Lumba resmi dibuka! Kamu boleh tampil lagi kapan saja dari lingkaran biru di dekat kolam.' }, { lockControls: true });
      await ctx.dialog.say({ id: 'bab13_epilog_1', speaker: 'nino', text: 'Dari Lab rahasia sampai Kebun Binatang, petualangan kita luar biasa sekali, {nama}!' }, { lockControls: true });
      await ctx.dialog.say({ id: 'bab13_epilog_2', speaker: 'aara', text: 'Kota Botanica selalu aman dan ceria karena ada kamu, {nama}. Ayo main dan belajar lagi kapan saja!' }, { lockControls: true });
    }
    this.endTitleEl.textContent = this.stars >= 3 ? 'Luar biasa!' : this.stars === 2 ? 'Hebat!' : 'Bagus sekali!';
    const spans = this.endStarsEl.children;
    for (let i = 0; i < spans.length; i++) spans[i].classList.toggle('on', i < this.stars);
    this.endStatsEl.textContent = '';
    for (const t of [`⭕ ${this.ringsGot}/${total}`, `🤸 ${this.tricks}`, `🪙 +${coins}`]) {
      const sp = document.createElement('span');
      sp.textContent = t;
      this.endStatsEl.appendChild(sp);
    }
    // The mouse must be free to click the buttons (the game captures it for camera look); it is captured again on "main lagi".
    this.releasedLock = !!document.pointerLockElement && typeof document.exitPointerLock === 'function';
    if (this.releasedLock) document.exitPointerLock();
    this.endEl.classList.add('show');
    this.endOpen = true;
    ctx.game.debugInfo.dolphinEnd = true;
  }

  /** Advance one body: in the water a spring pulls it to the target depth, in the air it flies the leap arc. */
  private stepBody(b: Body, dt: number, tl: number, ty: number, slot: number): void {
    b.l += (tl - b.l) * (1 - Math.exp(-(slot === 0 ? 7 : 4.5) * dt));
    if (b.air) {
      b.ta += dt;
      b.y = b.y0 + b.v0 * b.ta - 0.5 * D.gravity * b.ta * b.ta;
      b.vy = b.v0 - D.gravity * b.ta;
      if (b.ta > b.v0 / D.gravity && b.y <= 0) {
        b.air = false;
        b.y = 0;
        b.vy = b.vy * 0.45;
      }
    } else {
      const target = Math.max(D.depthMin, Math.min(-0.45, ty));
      b.vy += ((target - b.y) * SPRING_K - b.vy * SPRING_C) * dt;
      b.y += b.vy * dt;
      if (b.y > -0.2) {
        b.y = -0.2;
        if (b.vy > 0) b.vy = 0;
      }
    }
    if (b.spinOn) {
      b.spin += dt / 0.95;
      if (b.spin >= 1) {
        b.spinOn = false;
        b.spin = 0;
      }
    }
  }

  // ---- Poses and camera ------------------------------------------------------------------------------------------------------

  private readonly v2 = new THREE.Vector3();

  private poseAll(dt: number, snap: boolean): void {
    const ctx = this.ctx;
    const pl = this.pl;
    const s = this.s;
    const yaw = this.yawAt(s) + Math.max(-0.2, Math.min(0.2, (this.tl - pl.l) * 0.06));
    this.swimClock += dt * (this.phase === 'show' ? 1.1 : 0.4);
    // Pose: prone in the water, a heroic flying arc (nose up on the way up, down on the way back) in the air.
    const air = pl.air;
    const k = 1 - Math.exp(-dt * 12);
    this.swimK += ((air ? 0 : 1) - this.swimK) * (snap ? 1 : k);
    const p = this.pos(s, pl.l, pl.y, this.v2);
    if (air) {
      const vyN = Math.max(-1, Math.min(1, pl.vy / D.leapVy));
      const dive = Math.max(-1.5, Math.min(1, 0.21 - 1.7 * vyN));
      ctx.player.setExternalPose(p.x, pl.y - CENTER_TO_FEET, p.z, yaw, D.speed, true, pl.vy, 0, snap, true, 1.4);
      ctx.player.setExternalSwim(0.49, dive, this.swimClock, 0);
    } else {
      const roll = Math.sin(this.swimClock * TAU + 0.6) * 0.2 - (this.tl - pl.l) * 0.12;
      const dv = Math.max(0, Math.min(1, -pl.vy / 6));
      this.diveK += (dv - this.diveK) * (1 - Math.exp(-dt * 8));
      ctx.player.setExternalPose(p.x, pl.y - CENTER_TO_FEET, p.z, yaw, this.speedNow, true, pl.vy, 0, snap, false, this.phase === 'show' ? 0.6 : 0);
      ctx.player.setExternalSwim(this.swimK, this.diveK, this.swimClock, roll);
    }
    // Dolphins.
    for (let i = 0; i < this.dolphins.length; i++) {
      const b = this.db[i];
      const ds = s + (i === 0 ? 1.1 : -0.7);
      const q = this.pos(ds, b.l, b.y, this.v2);
      const m = this.dolphins[i];
      m.root.position.set(q.x, q.y, q.z);
      m.root.rotation.y = this.yawAt(ds);
      const sp = Math.max(1, this.speedNow);
      const pitch = Math.max(-1.1, Math.min(1.1, Math.atan2(b.vy, sp)));
      m.root.rotation.x = -pitch;
      const spin = b.spinOn ? 1 - (1 - b.spin) * (1 - b.spin) : 0;
      m.root.rotation.z = spin * TAU * (i === 0 ? 1 : -1);
      m.update(dt, b.air ? 1.6 : 2.4, b.air ? 0.03 : 0.06, b.air ? 0.4 : 0);
    }
  }

  private updateCamera(dt: number): void {
    const pl = this.pl;
    const cam = this.cam;
    const portrait = typeof window !== 'undefined' && window.innerWidth / Math.max(1, window.innerHeight) < 0.85;
    const back = (portrait ? 8.4 : 6.8) + (pl.air ? 1.8 : 0);
    const v = this.v2;
    // Camera: behind on the path and a little outside the circle, rising a bit with the leap; looks ahead of the swimmer.
    this.pos(this.s - back, pl.l * 0.55 + 2.4, 0, v);
    const air = Math.max(0, pl.y);
    const tx = v.x;
    const tz = v.z;
    const ty = Math.max(1.4, 2.3 + Math.min(0, pl.y) * 0.1 + air * 0.55);
    this.pos(this.s + 5, pl.l * 0.4, 0, v);
    const lx = v.x;
    const lz = v.z;
    const ly = Math.max(-1.0, pl.y * 0.62 - 0.5);
    const targetFov = (portrait ? 58 : 52) + (pl.air ? 6 : 0);
    if (!cam.init || dt >= 1) {
      cam.x = tx; cam.y = ty; cam.z = tz; cam.lx = lx; cam.ly = ly; cam.lz = lz; cam.fov = targetFov;
      cam.init = true;
    } else {
      const k = 1 - Math.exp(-Math.min(1, dt * 6));
      cam.x += (tx - cam.x) * k;
      cam.y += (ty - cam.y) * k;
      cam.z += (tz - cam.z) * k;
      cam.lx += (lx - cam.lx) * k;
      cam.ly += (ly - cam.ly) * k;
      cam.lz += (lz - cam.lz) * k;
      cam.fov += (targetFov - cam.fov) * (1 - Math.exp(-Math.min(1, dt * 3)));
    }
    const cp = this.camPose;
    cp[0] = cam.x; cp[1] = cam.y; cp[2] = cam.z; cp[3] = cam.lx; cp[4] = cam.ly; cp[5] = cam.lz;
    this.ctx.cameraRig.setArenaPose(cp, cam.fov);
  }

  update(dt: number): void {
    this.time += dt;
    const vp = this.ctx.player.visualPosition;
    if (this.follower) this.follower.follow(vp);
    else {
      this.sun.position.copy(vp).add(this.sunOffset);
      this.sun.target.position.copy(vp);
    }
    if (this.waterMap) this.waterMap.offset.y = (this.time * 0.04) % 1;
    if (this.waterBump) this.waterBump.offset.y = (this.time * 0.06) % 1;
    this.polish?.update(dt);

    // Rings: bob, the next one is bright with a halo, collected ones pop away, far ones are hidden.
    const s = this.s;
    let nextShown = false;
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      const rc = this.course.rings[i];
      const ahead = rc.s - s;
      const near = ahead > -14 && ahead < 95;
      r.group.visible = near && r.pop < 1;
      if (!r.group.visible) continue;
      if (r.done) {
        if (r.pop > 0) {
          r.pop = Math.min(1, r.pop + dt * 3);
          r.group.scale.setScalar(1 + r.pop * 0.9);
        }
        r.halo.visible = false;
        continue;
      }
      const isNext = !nextShown && !r.missed && ahead > -1;
      if (isNext) nextShown = true;
      r.halo.visible = isNext;
      if (isNext) {
        r.mesh.material = this.ringMatNext;
        const k = 1 + 0.08 * Math.sin(this.time * 7);
        r.halo.scale.set(k, k, 1);
      } else if (!r.missed) r.mesh.material = this.ringMatIdle;
      r.mesh.rotation.z = this.time * 0.8 + i;
    }
    for (let i = 0; i < this.hoops.length; i++) {
      const h = this.hoops[i];
      h.mesh.rotation.z = this.time * 0.5;
      const target = h.passed ? 1.0 : 1 + 0.04 * Math.sin(this.time * 4 + i);
      h.pulse = Math.max(0, h.pulse - dt * 1.4);
      h.mesh.scale.setScalar(target + h.pulse * 0.25);
    }
    for (const r of this.ripples) {
      if (r.t >= 1) {
        r.mesh.visible = false;
        continue;
      }
      r.t = Math.min(1, r.t + dt * 1.1);
      r.mesh.scale.setScalar(1 + r.t * 5);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - r.t);
    }
    if (this.toastT > 0) {
      this.toastT -= dt;
      if (this.toastT <= 0) this.toastEl.classList.remove('show');
    }
    this.crowd.begin();
    const cam = this.ctx.cameraRig.camera;
    cam.getWorldDirection(this.v2);
    this.audience.setView(cam.position.x, cam.position.z, this.v2.x, this.v2.z, 80);
    this.audience.update(dt);
    this.crowd.end();

    this.updateCamera(dt);

    const w = Math.max(0, Math.min(1, this.s / this.course.end));
    const fill = Math.round(w * 400) / 4;
    if (fill !== this.lastFill) {
      this.lastFill = fill;
      this.fillEl.style.width = `${fill}%`;
    }
    const info = this.ctx.game.debugInfo;
    info.dolphinPhase = this.phase;
    info.dolphinRings = this.ringsGot;
    info.dolphinHoops = this.hoopsGot;
  }

  // ---- Test hooks ------------------------------------------------------------------------------------------------------------

  private exposeTestHooks(): void {
    const w = window as unknown as { __SG_TEST?: boolean; __dolphin?: unknown };
    if (w.__SG_TEST !== true) return;
    w.__dolphin = {
      state: () => ({
        phase: this.phase,
        s: Math.round(this.s * 100) / 100,
        end: this.course.end,
        lap: LAP,
        rings: this.ringsGot,
        ringsTotal: this.course.rings.length,
        hoops: this.hoopsGot,
        hoopsTotal: this.course.hoops.length,
        tricks: this.tricks,
        stars: this.stars,
        coins: this.coinsWon,
        air: this.pl.air,
        ta: Math.round(this.pl.ta * 100) / 100,
        vy: Math.round(this.pl.vy * 100) / 100,
        y: Math.round(this.pl.y * 100) / 100,
        l: Math.round(this.pl.l * 100) / 100,
        leapIdx: this.leapIdx,
        endOpen: this.endOpen,
        plays: this.plays,
        crowd: this.audience.count,
        crowdDrawn: this.audience.drawn,
        cheering: this.audience.cheering,
        nextRing: this.nextRing,
        apex: leapApex().ds,
      }),
      course: () => ({ rings: this.course.rings, hoops: this.course.hoops }),
      /** Jump to arc length `s` (rings behind it count as passed, none are collected). */
      warpTo: (s: number) => {
        this.s = this.prevS = s;
        this.nextRing = 0;
        while (this.nextRing < this.course.rings.length && this.course.rings[this.nextRing].s < s - 1) this.nextRing++;
        this.cam.init = false;
      },
      skipCountdown: () => {
        if (this.phase === 'waiting' || this.phase === 'countdown') {
          this.phase = 'countdown';
          this.countdownT = 0.01;
        }
      },
      jump: () => this.jump(),
      endPress: (again: boolean) => this.pressEnd(again),
    };
  }

  dispose(): void {}
}
