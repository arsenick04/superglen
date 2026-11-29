import * as THREE from 'three';
import { Quality } from '../../core/Quality';

/**
 * Procedural 512x512 golden cheetah fur albedo + hair-grain bump map.
 * Matches Cheetah Lincah's warm amber coat with crisp solid dark spots.
 */
function makeCheetahFurTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d')!;

  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#DF9B3D');
  grad.addColorStop(0.45, '#EBB258');
  grad.addColorStop(0.82, '#F4CB7C');
  grad.addColorStop(1.0, '#FBE4B4');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);

  // Fine directional fur strokes.
  for (let i = 0; i < 2200; i++) {
    const x = (i * 173) % 512;
    const y = (i * 97) % 512;
    g.strokeStyle = i % 2 === 0 ? 'rgba(255,244,212,0.22)' : 'rgba(168,102,24,0.16)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 2, y + 7);
    g.stroke();
  }

  // Solid oval cheetah spots (denser on upper/mid regions, sparser near cream edges).
  let seed = 419;
  const rnd = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 210; i++) {
    const x = rnd() * 512;
    const y = rnd() * 455;
    const r = 3.2 + rnd() * 5.2;
    const rot = rnd() * Math.PI;
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.fillStyle = 'rgba(34, 20, 10, 0.90)';
    g.beginPath();
    g.ellipse(0, 0, r * 1.18, r * 0.86, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  const bc = document.createElement('canvas');
  bc.width = 256;
  bc.height = 256;
  const bg = bc.getContext('2d')!;
  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const x = (i * 67) % 256;
    const y = (i * 131) % 256;
    bg.strokeStyle = i % 2 === 0 ? '#9c9c9c' : '#666666';
    bg.lineWidth = 1;
    bg.beginPath();
    bg.moveTo(x, y);
    bg.lineTo(x + 1, y + 5);
    bg.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;

  const bump = new THREE.CanvasTexture(bc);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  return { map, bump };
}

/**
 * Painted 512x512 tactical charcoal wetsuit texture with signature orange seam piping
 * and center front zipper matching Cheetah Lincah's official character sheet.
 */
function makeWetsuitTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d')!;

  // Base slate-charcoal neoprene.
  g.fillStyle = '#2d3139';
  g.fillRect(0, 0, 512, 512);

  // Darker side & flank panels (Cylinder/Lathe U=0.5 is +Z front, U=0/1 is -Z back, U=0.25/0.75 are sides).
  for (const cx of [128, 384]) {
    const sideGrad = g.createLinearGradient(cx - 56, 0, cx + 56, 0);
    sideGrad.addColorStop(0, '#2d3139');
    sideGrad.addColorStop(0.2, '#181a20');
    sideGrad.addColorStop(0.8, '#181a20');
    sideGrad.addColorStop(1, '#2d3139');
    g.fillStyle = sideGrad;
    g.fillRect(cx - 56, 0, 112, 512);
  }

  // Subtle neoprene grain.
  for (let y = 0; y < 512; y += 4) {
    g.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.03)';
    g.fillRect(0, y, 512, 2);
  }

  // Center front zipper line at U = 0.5 (x = 256).
  g.strokeStyle = '#14161b';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(256, 18);
  g.lineTo(256, 495);
  g.stroke();
  g.strokeStyle = '#525866';
  g.lineWidth = 1.6;
  g.setLineDash([4, 3]);
  g.beginPath();
  g.moveTo(256, 22);
  g.lineTo(256, 490);
  g.stroke();
  g.setLineDash([]);

  // Signature bright orange contour piping lines curving along front & back princess seams!
  g.strokeStyle = '#f59e0b';
  g.lineWidth = 6.5;
  g.lineCap = 'round';
  for (const s of [-1, 1]) {
    // Front princess piping (around x = 256 +/- 58..42).
    g.beginPath();
    g.moveTo(256 + s * 68, 12);
    g.bezierCurveTo(256 + s * 64, 150, 256 + s * 42, 290, 256 + s * 58, 504);
    g.stroke();

    // Back princess piping (around x = 0/512 +/- 54).
    const bx = s < 0 ? 52 : 460;
    g.beginPath();
    g.moveTo(bx, 16);
    g.bezierCurveTo(bx - s * 14, 180, bx - s * 18, 330, bx - s * 6, 504);
    g.stroke();
  }

  const bc = document.createElement('canvas');
  bc.width = 128;
  bc.height = 128;
  const bg = bc.getContext('2d')!;
  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    for (let x = 0; x < 128; x += 2) {
      bg.fillStyle = (x + y) % 4 === 0 ? '#8c8c8c' : '#747474';
      bg.fillRect(x, y, 2, 2);
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(bc);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(6, 6);
  return { map, bump };
}

/** Vivid emerald-green feline eye texture matching IMG_3481.jpeg. */
function makeGreenEyeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;

  g.fillStyle = '#faf8f2';
  g.fillRect(0, 0, 128, 128);

  const cx = 64;
  const cy = 64;
  const ir = 44;
  const iris = g.createRadialGradient(cx, cy + 5, 6, cx, cy, ir);
  iris.addColorStop(0.0, '#7ae582');
  iris.addColorStop(0.55, '#2ea843');
  iris.addColorStop(0.88, '#166527');
  iris.addColorStop(1.0, '#0d3816');
  g.fillStyle = iris;
  g.beginPath();
  g.arc(cx, cy, ir, 0, Math.PI * 2);
  g.fill();

  // Pupil
  g.fillStyle = '#0c0f12';
  g.beginPath();
  g.ellipse(cx, cy, ir * 0.34, ir * 0.44, 0, 0, Math.PI * 2);
  g.fill();

  // Dual Pixar catchlights
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(cx - 12, cy - 13, 9.5, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(cx + 11, cy + 10, 4.5, 0, Math.PI * 2);
  g.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface ArmRig {
  shoulder: THREE.Group;
  elbow: THREE.Group;
  wrist: THREE.Group;
}

interface LegRig {
  hip: THREE.Group;
  knee: THREE.Group;
  ankle: THREE.Group;
}

/**
 * Cheetah Lincah — Official Pixar-style anthropomorphic biped sprinter:
 * slender golden-spotted feline in a dark charcoal wetsuit with bright orange seam piping,
 * forehead swim/racing goggles, bare spotted forearms, fingerless tactical gloves,
 * utility pouch belt, chunky lace-up boots, and an 8-segment articulated ringed tail.
 * Feet stand at y = 0; local forward is +Z (`root.rotation.y = Math.PI` faces -Z).
 */
export class CheetahModel {
  readonly root = new THREE.Group();

  private readonly poseRoot = new THREE.Group();
  private readonly hips = new THREE.Group();
  private readonly waist = new THREE.Group();
  private readonly chest = new THREE.Group();
  private readonly neck = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly earL = new THREE.Group();
  private readonly earR = new THREE.Group();
  private readonly lidL: THREE.Mesh;
  private readonly lidR: THREE.Mesh;
  private readonly armL: ArmRig;
  private readonly armR: ArmRig;
  private readonly legL: LegRig;
  private readonly legR: LegRig;
  private readonly tailSegs: THREE.Group[] = [];

  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mats: THREE.Material[] = [];
  private readonly texs: THREE.Texture[] = [];

  private runPhase = 0;
  private idleTime = 0;
  private moveBlend = 0;
  private airBlend = 0;
  private tailVel = 0;

  constructor(scale = 1) {
    this.root.scale.setScalar(scale);
    this.root.add(this.poseRoot);

    const { map: furMap, bump: furBump } = makeCheetahFurTextures();
    const { map: suitMap, bump: suitBump } = makeWetsuitTextures();
    const eyeMap = makeGreenEyeTexture();
    this.texs.push(furMap, furBump, suitMap, suitBump, eyeMap);

    const furMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: furMap,
        bumpMap: furBump,
        bumpScale: 0.022,
        roughness: 0.74,
        metalness: 0.02,
      }),
    );
    const creamFurMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfdf0d2,
        bumpMap: furBump,
        bumpScale: 0.015,
        roughness: 0.78,
      }),
    );
    const darkFurMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x24160c,
        roughness: 0.8,
      }),
    );
    const suitTorsoMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: suitMap,
        bumpMap: suitBump,
        bumpScale: 0.015,
        roughness: 0.46,
        metalness: 0.08,
      }),
    );
    const suitDarkMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1d2026,
        bumpMap: suitBump,
        bumpScale: 0.012,
        roughness: 0.44,
        metalness: 0.08,
      }),
    );
    const suitPadMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x353a44,
        bumpMap: suitBump,
        bumpScale: 0.012,
        roughness: 0.5,
        metalness: 0.06,
      }),
    );
    const orangePipingMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 0.12,
        roughness: 0.38,
      }),
    );
    const leatherBlackMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x16181d,
        roughness: 0.36,
        metalness: 0.14,
      }),
    );
    const goggleLensMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x101318,
        roughness: 0.12,
        metalness: 0.65,
      }),
    );
    const noseMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x8f3f3f,
        roughness: 0.42,
      }),
    );
    const eyeWhiteMat = this.trackMat(
      new THREE.MeshBasicMaterial({ map: eyeMap }),
    );

    const cast = Quality.shadows;

    // ---- 1. HIPS, PELVIS & UTILITY BELT (standing hip height y = 0.86) ----
    this.hips.position.set(0, 0.86, 0);
    this.poseRoot.add(this.hips);

    const pelvisGeo = this.trackGeo(new THREE.SphereGeometry(0.148, 20, 16));
    pelvisGeo.scale(1.06, 0.88, 0.84);
    const pelvisMesh = new THREE.Mesh(pelvisGeo, suitTorsoMat);
    pelvisMesh.rotation.y = -Math.PI / 2; // align U=0.5 with +Z front
    pelvisMesh.castShadow = cast;
    this.hips.add(pelvisMesh);

    // Tactical belt + center buckle + 4 utility pouches.
    const beltGeo = this.trackGeo(new THREE.CylinderGeometry(0.154, 0.158, 0.052, 24));
    beltGeo.scale(1.04, 1, 0.84);
    const beltMesh = new THREE.Mesh(beltGeo, leatherBlackMat);
    beltMesh.position.y = 0.055;
    this.hips.add(beltMesh);

    const buckleGeo = this.trackGeo(new THREE.BoxGeometry(0.058, 0.062, 0.026));
    const buckle = new THREE.Mesh(buckleGeo, suitPadMat);
    buckle.position.set(0, 0.055, 0.132);
    this.hips.add(buckle);

    const pouchGeo = this.trackGeo(new THREE.BoxGeometry(0.052, 0.074, 0.068));
    for (const sx of [-1, 1]) {
      const sidePouch = new THREE.Mesh(pouchGeo, leatherBlackMat);
      sidePouch.position.set(sx * 0.162, 0.05, 0.01);
      sidePouch.rotation.z = sx * -0.08;
      const frontPouch = new THREE.Mesh(pouchGeo, leatherBlackMat);
      frontPouch.scale.set(0.85, 0.88, 0.72);
      frontPouch.position.set(sx * 0.118, 0.05, 0.095);
      frontPouch.rotation.y = sx * 0.52;
      this.hips.add(sidePouch, frontPouch);
    }

    // ---- 2. WAIST & ATHLETIC CHEST (Lathe sculpted wetsuit torso) ----
    this.waist.position.set(0, 0.09, 0);
    this.hips.add(this.waist);

    const waistGeo = this.trackGeo(new THREE.CylinderGeometry(0.132, 0.144, 0.15, 22));
    waistGeo.scale(1.02, 1, 0.8);
    const waistMesh = new THREE.Mesh(waistGeo, suitTorsoMat);
    waistMesh.rotation.y = -Math.PI / 2;
    waistMesh.position.y = 0.055;
    waistMesh.castShadow = cast;
    this.waist.add(waistMesh);

    this.chest.position.set(0, 0.12, 0);
    this.waist.add(this.chest);

    const chestProfile = [
      new THREE.Vector2(0.128, 0.0),
      new THREE.Vector2(0.152, 0.08),
      new THREE.Vector2(0.168, 0.17),
      new THREE.Vector2(0.155, 0.24),
      new THREE.Vector2(0.088, 0.275),
    ];
    const chestGeo = this.trackGeo(new THREE.LatheGeometry(chestProfile, 24));
    chestGeo.scale(1.06, 1, 0.82);
    const chestMesh = new THREE.Mesh(chestGeo, suitTorsoMat);
    chestMesh.rotation.y = -Math.PI / 2;
    chestMesh.castShadow = cast;
    this.chest.add(chestMesh);

    // High wetsuit collar with front V-notch showing golden neck fur.
    const collarGeo = this.trackGeo(new THREE.CylinderGeometry(0.086, 0.096, 0.056, 20, 1, true, 0.35, Math.PI * 2 - 0.7));
    const collar = new THREE.Mesh(collarGeo, suitDarkMat);
    collar.position.set(0, 0.282, 0);
    collar.rotation.y = Math.PI; // open V-notch faces +Z
    this.chest.add(collar);

    // Sleek contoured shoulder pads + orange shoulder piping rings.
    const shPadGeo = this.trackGeo(new THREE.SphereGeometry(0.056, 16, 12));
    shPadGeo.scale(1.05, 0.95, 0.96);
    const shPipeGeo = this.trackGeo(new THREE.TorusGeometry(0.064, 0.0065, 8, 20));
    for (const sx of [-1, 1]) {
      const sp = new THREE.Mesh(shPadGeo, suitPadMat);
      sp.position.set(sx * 0.168, 0.215, 0);
      const ring = new THREE.Mesh(shPipeGeo, orangePipingMat);
      ring.position.set(sx * 0.148, 0.212, 0);
      ring.rotation.y = Math.PI / 2;
      ring.rotation.x = sx * 0.25;
      this.chest.add(sp, ring);
    }

    // ---- 3. NECK, HEAD, EXPRESSIVE FACE & FOREHEAD GOGGLES ----
    this.neck.position.set(0, 0.268, 0.008);
    this.chest.add(this.neck);

    const neckGeo = this.trackGeo(new THREE.CylinderGeometry(0.064, 0.076, 0.12, 16));
    const neckMesh = new THREE.Mesh(neckGeo, furMat);
    neckMesh.position.y = 0.05;
    neckMesh.castShadow = cast;
    this.neck.add(neckMesh);

    const throatGeo = this.trackGeo(new THREE.CapsuleGeometry(0.036, 0.06, 6, 10));
    const throat = new THREE.Mesh(throatGeo, creamFurMat);
    throat.position.set(0, 0.048, 0.044);
    throat.scale.set(1.0, 1.0, 0.55);
    this.neck.add(throat);

    this.head.position.set(0, 0.095, 0.01);
    this.neck.add(this.head);

    // Feline cranium + furry cheek ruffs (Pixar triangular-rounded cat silhouette).
    const skullGeo = this.trackGeo(new THREE.SphereGeometry(0.132, 24, 20));
    skullGeo.scale(1.06, 0.98, 1.04);
    const skull = new THREE.Mesh(skullGeo, furMat);
    skull.position.set(0, 0.075, 0);
    skull.castShadow = cast;
    this.head.add(skull);

    const cheekGeo = this.trackGeo(new THREE.SphereGeometry(0.072, 16, 14));
    cheekGeo.scale(1.12, 0.82, 0.9);
    for (const sx of [-1, 1]) {
      const cheek = new THREE.Mesh(cheekGeo, furMat);
      cheek.position.set(sx * 0.072, 0.036, 0.036);
      const creamCheek = new THREE.Mesh(cheekGeo, creamFurMat);
      creamCheek.scale.set(0.8, 0.68, 0.76);
      creamCheek.position.set(sx * 0.062, 0.018, 0.058);
      this.head.add(cheek, creamCheek);
    }

    // Muzzle bridge, cream whisker pads, chin & terracotta feline nose.
    const bridgeGeo = this.trackGeo(new THREE.BoxGeometry(0.054, 0.054, 0.088));
    const bridge = new THREE.Mesh(bridgeGeo, furMat);
    bridge.position.set(0, 0.058, 0.112);
    bridge.rotation.x = 0.24;
    this.head.add(bridge);

    const padGeo = this.trackGeo(new THREE.SphereGeometry(0.036, 14, 12));
    padGeo.scale(1.06, 0.82, 0.92);
    for (const sx of [-1, 1]) {
      const pad = new THREE.Mesh(padGeo, creamFurMat);
      pad.position.set(sx * 0.028, 0.03, 0.134);
      this.head.add(pad);
    }

    const chinGeo = this.trackGeo(new THREE.SphereGeometry(0.038, 14, 12));
    chinGeo.scale(1.08, 0.65, 0.92);
    const chin = new THREE.Mesh(chinGeo, creamFurMat);
    chin.position.set(0, -0.002, 0.12);
    this.head.add(chin);

    const noseGeo = this.trackGeo(new THREE.SphereGeometry(0.02, 12, 10));
    noseGeo.scale(1.22, 0.76, 0.88);
    const nose = new THREE.Mesh(noseGeo, noseMat);
    nose.position.set(0, 0.05, 0.168);
    this.head.add(nose);

    // Friendly confident upturned feline smile + signature curved black cheetah tear-stripes.
    const smileCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.042, 0.030, 0.148),
      new THREE.Vector3(-0.018, 0.016, 0.164),
      new THREE.Vector3(0, 0.020, 0.167),
      new THREE.Vector3(0.018, 0.016, 0.164),
      new THREE.Vector3(0.042, 0.030, 0.148),
    ]);
    const smileMesh = new THREE.Mesh(this.trackGeo(new THREE.TubeGeometry(smileCurve, 12, 0.0042, 6, false)), darkFurMat);
    this.head.add(smileMesh);

    for (const sx of [-1, 1]) {
      const tearCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.034, 0.068, 0.128),
        new THREE.Vector3(sx * 0.044, 0.044, 0.146),
        new THREE.Vector3(sx * 0.048, 0.016, 0.145),
      ]);
      const tear = new THREE.Mesh(this.trackGeo(new THREE.TubeGeometry(tearCurve, 10, 0.0062, 6, false)), darkFurMat);
      this.head.add(tear);
    }

    // Expressive emerald-green eyes + blinking eyelids + arched brows.
    const eyeGeo = this.trackGeo(new THREE.SphereGeometry(0.032, 16, 14));
    eyeGeo.scale(0.95, 1.04, 0.62);
    const lidGeo = this.trackGeo(new THREE.SphereGeometry(0.0345, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54));
    lidGeo.scale(0.96, 1.05, 0.66);
    const browGeo = this.trackGeo(new THREE.CapsuleGeometry(0.0065, 0.038, 4, 8));

    const makeEye = (sx: number): THREE.Mesh => {
      const eye = new THREE.Mesh(eyeGeo, eyeWhiteMat);
      eye.position.set(sx * 0.054, 0.082, 0.114);
      eye.rotation.y = sx * 0.22 - Math.PI / 2;
      this.head.add(eye);

      const lid = new THREE.Mesh(lidGeo, furMat);
      lid.position.set(sx * 0.054, 0.082, 0.115);
      lid.rotation.y = sx * 0.22;
      lid.rotation.x = -1.22; // open position (rotates down to 0.05 on blink)
      this.head.add(lid);

      const brow = new THREE.Mesh(browGeo, darkFurMat);
      brow.position.set(sx * 0.056, 0.116, 0.122);
      brow.rotation.z = Math.PI / 2 + sx * -0.16;
      brow.rotation.y = sx * 0.22;
      this.head.add(brow);
      return lid;
    };
    this.lidL = makeEye(1);
    this.lidR = makeEye(-1);

    // Rounded cheetah ears (dark back with pale ocellus spot, cream inner fluff).
    const earOuterGeo = this.trackGeo(new THREE.SphereGeometry(0.048, 14, 12));
    earOuterGeo.scale(0.95, 1.15, 0.42);
    const earInnerGeo = this.trackGeo(new THREE.SphereGeometry(0.033, 12, 10));
    earInnerGeo.scale(0.9, 1.05, 0.35);
    const earSpotGeo = this.trackGeo(new THREE.SphereGeometry(0.018, 10, 8));
    earSpotGeo.scale(1.0, 0.9, 0.35);

    const buildEar = (pivot: THREE.Group, sx: number): void => {
      pivot.position.set(sx * 0.098, 0.168, -0.012);
      pivot.rotation.z = sx * -0.34;
      pivot.rotation.y = sx * 0.22;
      const outer = new THREE.Mesh(earOuterGeo, darkFurMat);
      outer.position.y = 0.028;
      const inner = new THREE.Mesh(earInnerGeo, creamFurMat);
      inner.position.set(0, 0.026, 0.012);
      const backSpot = new THREE.Mesh(earSpotGeo, creamFurMat);
      backSpot.position.set(0, 0.032, -0.015);
      pivot.add(outer, inner, backSpot);
      this.head.add(pivot);
    };
    buildEar(this.earL, 1);
    buildEar(this.earR, -1);

    // Forehead swim/racing goggles (pushed cleanly up onto forehead like IMG_3481.jpeg!).
    const goggleGroup = new THREE.Group();
    goggleGroup.position.set(0, 0.162, 0.098);
    goggleGroup.rotation.x = -0.46;
    this.head.add(goggleGroup);

    const gFrameGeo = this.trackGeo(new THREE.TorusGeometry(0.038, 0.0095, 10, 20));
    gFrameGeo.scale(1.22, 0.88, 0.9);
    const gLensGeo = this.trackGeo(new THREE.SphereGeometry(0.036, 14, 12));
    gLensGeo.scale(1.18, 0.84, 0.36);
    for (const sx of [-1, 1]) {
      const gf = new THREE.Mesh(gFrameGeo, leatherBlackMat);
      gf.position.set(sx * 0.048, 0, 0);
      gf.rotation.y = sx * 0.22;
      const gl = new THREE.Mesh(gLensGeo, goggleLensMat);
      gl.position.set(sx * 0.048, 0, 0.006);
      gl.rotation.y = sx * 0.22;
      goggleGroup.add(gf, gl);
    }
    const gBridge = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.026, 0.013, 0.014)), leatherBlackMat);
    goggleGroup.add(gBridge);

    // Elastic head strap wrapping from forehead goggles down behind skull.
    const strapGeo = this.trackGeo(new THREE.TorusGeometry(0.132, 0.009, 8, 28));
    strapGeo.scale(1.04, 1.0, 0.98);
    const strap = new THREE.Mesh(strapGeo, leatherBlackMat);
    strap.position.set(0, 0.118, -0.004);
    strap.rotation.x = Math.PI / 2 - 0.36;
    this.head.add(strap);

    // ---- 4. ARMS: Wetsuit upper sleeves -> bare spotted forearms -> fingerless black gloves ----
    const upperArmGeo = this.trackGeo(new THREE.CapsuleGeometry(0.046, 0.17, 6, 14));
    const cuffRingGeo = this.trackGeo(new THREE.TorusGeometry(0.044, 0.006, 8, 18));
    cuffRingGeo.rotateX(Math.PI / 2);
    const forearmGeo = this.trackGeo(new THREE.CapsuleGeometry(0.039, 0.15, 6, 14));
    const glovePalmGeo = this.trackGeo(new THREE.BoxGeometry(0.056, 0.058, 0.034));
    const fingerGeo = this.trackGeo(new THREE.CapsuleGeometry(0.0095, 0.026, 4, 8));

    const buildArm = (sx: number): ArmRig => {
      const shoulder = new THREE.Group();
      shoulder.position.set(sx * 0.178, 0.215, 0);
      this.chest.add(shoulder);

      const upper = new THREE.Mesh(upperArmGeo, suitDarkMat);
      upper.position.y = -0.11;
      upper.castShadow = cast;
      const cuff = new THREE.Mesh(cuffRingGeo, suitPadMat);
      cuff.position.y = -0.205;
      shoulder.add(upper, cuff);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.22, 0);
      shoulder.add(elbow);

      // Bare spotted cheetah fur forearm below elbow sleeve!
      const fore = new THREE.Mesh(forearmGeo, furMat);
      fore.position.y = -0.095;
      fore.castShadow = cast;
      elbow.add(fore);

      const wrist = new THREE.Group();
      wrist.position.set(0, -0.19, 0);
      elbow.add(wrist);

      // Fingerless tactical black glove + furry spotted fingers & thumb.
      const gloveWrist = new THREE.Mesh(cuffRingGeo, leatherBlackMat);
      gloveWrist.scale.setScalar(0.92);
      const glovePalm = new THREE.Mesh(glovePalmGeo, leatherBlackMat);
      glovePalm.position.set(0, -0.032, 0.004);
      wrist.add(gloveWrist, glovePalm);

      for (let f = 0; f < 4; f++) {
        const fx = (f - 1.5) * 0.0135;
        const finger = new THREE.Mesh(fingerGeo, furMat);
        finger.position.set(fx, -0.074, 0.005);
        wrist.add(finger);
      }
      const thumb = new THREE.Mesh(fingerGeo, furMat);
      thumb.position.set(sx * -0.032, -0.042, 0.018);
      thumb.rotation.z = sx * 0.45;
      wrist.add(thumb);

      return { shoulder, elbow, wrist };
    };
    this.armL = buildArm(1);
    this.armR = buildArm(-1);

    // ---- 5. LEGS: Wetsuit thighs & shins with orange knee accents -> chunky black lace-up boots ----
    const thighGeo = this.trackGeo(new THREE.CylinderGeometry(0.082, 0.064, 0.39, 18));
    thighGeo.scale(1.0, 1.0, 0.96);
    const kneeCapGeo = this.trackGeo(new THREE.SphereGeometry(0.062, 14, 12));
    kneeCapGeo.scale(0.95, 1.05, 0.92);
    const shinGeo = this.trackGeo(new THREE.CylinderGeometry(0.061, 0.046, 0.35, 16));
    const kneePipeGeo = this.trackGeo(new THREE.TorusGeometry(0.061, 0.0055, 8, 18, Math.PI));
    const bootShaftGeo = this.trackGeo(new THREE.CylinderGeometry(0.054, 0.058, 0.12, 16));
    const bootFootGeo = this.trackGeo(new THREE.CapsuleGeometry(0.052, 0.11, 6, 14));
    bootFootGeo.rotateX(Math.PI / 2);
    bootFootGeo.scale(1.02, 0.72, 1.0);
    const bootSoleGeo = this.trackGeo(new THREE.BoxGeometry(0.106, 0.026, 0.215));
    const laceGeo = this.trackGeo(new THREE.BoxGeometry(0.048, 0.008, 0.012));

    const buildLeg = (sx: number): LegRig => {
      const hip = new THREE.Group();
      hip.position.set(sx * 0.098, -0.02, 0);
      this.hips.add(hip);

      const thigh = new THREE.Mesh(thighGeo, suitTorsoMat);
      thigh.position.y = -0.195;
      thigh.rotation.y = -Math.PI / 2;
      thigh.castShadow = cast;
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.set(0, -0.39, 0);
      hip.add(knee);

      const kneeCap = new THREE.Mesh(kneeCapGeo, suitDarkMat);
      const kneePipe = new THREE.Mesh(kneePipeGeo, orangePipingMat);
      kneePipe.position.set(0, 0.035, 0.004);
      kneePipe.rotation.x = Math.PI / 2 + 0.35;
      kneePipe.rotation.z = -Math.PI / 2;

      const shin = new THREE.Mesh(shinGeo, suitTorsoMat);
      shin.position.y = -0.175;
      shin.rotation.y = -Math.PI / 2;
      shin.castShadow = cast;
      knee.add(kneeCap, kneePipe, shin);

      const ankle = new THREE.Group();
      ankle.position.set(0, -0.35, 0);
      knee.add(ankle);

      const shaft = new THREE.Mesh(bootShaftGeo, leatherBlackMat);
      shaft.position.y = -0.025;
      shaft.castShadow = cast;
      const foot = new THREE.Mesh(bootFootGeo, leatherBlackMat);
      foot.position.set(0, -0.068, 0.042);
      foot.castShadow = cast;
      const sole = new THREE.Mesh(bootSoleGeo, suitDarkMat);
      sole.position.set(0, -0.087, 0.04);
      ankle.add(shaft, foot, sole);

      for (let l = 0; l < 3; l++) {
        const lace = new THREE.Mesh(laceGeo, suitPadMat);
        lace.position.set(0, 0.005 - l * 0.024, 0.056 + l * 0.01);
        ankle.add(lace);
      }

      return { hip, knee, ankle };
    };
    this.legL = buildLeg(1);
    this.legR = buildLeg(-1);

    // ---- 6. 8-SEGMENT ARTICULATED SPOTTED & RINGED TAIL ----
    const segLengths = [0.11, 0.11, 0.11, 0.105, 0.10, 0.095, 0.09, 0.085];
    const segRadii = [0.034, 0.032, 0.03, 0.029, 0.028, 0.028, 0.03, 0.034];
    let parent: THREE.Group = this.hips;
    for (let i = 0; i < segLengths.length; i++) {
      const g = new THREE.Group();
      if (i === 0) {
        g.position.set(0, 0.01, -0.105);
      } else {
        g.position.set(0, -segLengths[i - 1], 0);
      }
      parent.add(g);

      const len = segLengths[i];
      const r = segRadii[i];
      const segMat = i >= 7 ? darkFurMat : i >= 5 && i % 2 === 1 ? darkFurMat : furMat;
      const geo = this.trackGeo(new THREE.CapsuleGeometry(r, len * 0.72, 5, 10));
      const mesh = new THREE.Mesh(geo, segMat);
      mesh.position.y = -len * 0.5;
      mesh.castShadow = cast;
      g.add(mesh);

      this.tailSegs.push(g);
      parent = g;
    }

    // Apply initial natural idle pose so frame 0 looks poised.
    this.applyPose(0);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.mats.push(m);
    return m;
  }

  /**
   * Fluid biped athletic sprint + mid-air hurdle tuck, blending smoothly with idle at low speed.
   * Zero per-frame heap allocations.
   */
  updateRun(dt: number, speed: number, jumpY = 0): void {
    const clampedDt = Math.min(0.05, Math.max(0, dt));
    const runTarget = Math.min(1, Math.max(0, speed / 3.2));
    const airTarget = jumpY > 0.04 ? 1 : 0;
    const k = 1 - Math.exp(-12 * clampedDt);
    this.moveBlend += (runTarget - this.moveBlend) * k;
    this.airBlend += (airTarget - this.airBlend) * (1 - Math.exp(-14 * clampedDt));

    this.idleTime += clampedDt;
    const strideFreq = 5.2 + Math.min(14, speed) * 0.68;
    this.runPhase += clampedDt * strideFreq * (0.25 + 0.75 * this.moveBlend);
    this.applyPose(clampedDt);
  }

  /**
   * Expressive friendly idle: breathing, contrapposto weight shifts, occasional hero hands-on-hips pose,
   * natural blinking, ear flicks, and silky 8-segment S-wave tail swish. Zero allocations.
   */
  updateIdle(dt: number): void {
    const clampedDt = Math.min(0.05, Math.max(0, dt));
    const k = 1 - Math.exp(-10 * clampedDt);
    this.moveBlend += (0 - this.moveBlend) * k;
    this.airBlend += (0 - this.airBlend) * k;
    this.idleTime += clampedDt;
    this.applyPose(clampedDt);
  }

  private applyPose(dt: number): void {
    const mb = this.moveBlend;
    const ab = this.airBlend;
    const ib = 1 - mb;
    const t = this.idleTime;
    const p = this.runPhase;

    const sL = Math.sin(p);
    const cL = Math.cos(p);
    const sR = -sL;
    const cR = -cL;

    // Smooth hero hands-on-hips cycle during idle (matches pre-race cinematic confidence!).
    const heroRaw = Math.sin(t * 0.55 - 0.6);
    const heroPose = ib * Math.max(0, Math.min(1, (heroRaw - 0.15) * 2.2));

    // ---- Torso, breathing, forward lean & pelvic counter-rotation ----
    const idleShiftX = Math.sin(t * 1.35) * 0.028 * ib;
    const runBounceY = Math.abs(Math.cos(p)) * 0.055 * mb * (1 - ab * 0.6);
    const idleBreath = Math.sin(t * 2.6) * 0.012 * ib;

    this.poseRoot.position.set(idleShiftX, runBounceY + idleBreath * 0.4, 0);
    // Forward athletic lean into +Z when sprinting; slight airborne parkour tuck.
    this.poseRoot.rotation.x = mb * (0.29 - ab * 0.12);

    this.hips.rotation.y = sL * 0.20 * mb + Math.sin(t * 0.9) * 0.05 * ib;
    this.hips.rotation.z = cL * 0.065 * mb - idleShiftX * 1.4;
    this.hips.rotation.x = -0.04 * heroPose;

    this.waist.rotation.y = -sL * 0.14 * mb;
    this.waist.rotation.z = -cL * 0.04 * mb + idleShiftX * 0.8;
    this.waist.rotation.x = Math.sin(p * 2) * 0.045 * mb + Math.sin(t * 2.6) * 0.02 * ib;

    const breathScale = 1 + Math.sin(t * 2.6 + p * 0.3) * (0.018 * ib + 0.026 * mb);
    this.chest.scale.set(breathScale, 1 + (breathScale - 1) * 0.5, breathScale);
    this.chest.rotation.y = -sL * 0.18 * mb - Math.sin(t * 0.9) * 0.04 * ib;
    this.chest.rotation.x = 0.06 * mb - 0.04 * heroPose;

    // ---- Head stabilization, friendly look-around, blinking & ear flicks ----
    const lookYaw = Math.sin(t * 0.82) * 0.22 * ib + Math.sin(t * 1.9) * 0.05 * ib;
    const lookPitch = Math.sin(t * 1.25) * 0.05 * ib;
    this.neck.rotation.x = -0.14 * mb + lookPitch * 0.4;
    this.neck.rotation.y = sL * 0.06 * mb + lookYaw * 0.35;

    this.head.rotation.x = -0.16 * mb + Math.sin(p * 2 + 0.6) * 0.035 * mb + lookPitch * 0.6;
    this.head.rotation.y = sL * 0.08 * mb + lookYaw * 0.65;
    this.head.rotation.z = Math.sin(t * 1.1) * 0.045 * ib - cL * 0.03 * mb;

    // Periodic crisp natural eye blink every ~3.5 s.
    const blinkCycle = t % 3.5;
    const blink = blinkCycle < 0.14 ? Math.sin((blinkCycle / 0.14) * Math.PI) : 0;
    const lidRot = -1.22 + blink * 1.26;
    this.lidL.rotation.x = lidRot;
    this.lidR.rotation.x = lidRot;

    // Expressive feline ear flicks + aerodynamic pin-back at high speed.
    const flickL = Math.max(0, Math.sin(t * 3.7) - 0.88) * 1.8 * ib;
    const flickR = Math.max(0, Math.sin(t * 4.3 + 1.9) - 0.9) * 1.8 * ib;
    this.earL.rotation.x = -0.26 * mb + Math.sin(p * 2) * 0.06 * mb - flickL;
    this.earR.rotation.x = -0.26 * mb + Math.sin(p * 2 + 0.4) * 0.06 * mb - flickR;

    // ---- Biped Legs: stride swing + realistic positive knee bend + ankle push-off + jump tuck ----
    // Positive hip.rotation.x swings leg BACK (-Z), negative hip.rotation.x swings leg FORWARD (+Z)!
    // Wait: let's check right-hand rule on leg pointing -Y:
    // y = -L -> y' = -L cos(theta), z' = -L sin(theta)!
    // When theta < 0, z' = -L sin(theta) > 0 (+Z FORWARD)!
    // When theta > 0, z' < 0 (-Z BACKWARD)!
    // And for the knee, natural anatomical knee bend folds the shin BACKWARD (-Z), which is theta > 0!
    const runHipL = sL * 0.86;
    const runHipR = sR * 0.86;
    const runKneeL = Math.max(0, cL * 0.95 + 0.38);
    const runKneeR = Math.max(0, cR * 0.95 + 0.38);
    const runAnkleL = -0.15 + Math.max(0, sL) * 0.42 - Math.max(0, -sL) * 0.18;
    const runAnkleR = -0.15 + Math.max(0, sR) * 0.42 - Math.max(0, -sR) * 0.18;

    // Mid-air parkour hurdle pose (lead left leg tucked high forward, right leg trailing).
    const airHipL = -1.05;
    const airKneeL = 1.32;
    const airHipR = 0.52;
    const airKneeR = 0.58;

    const groundWeight = mb * (1 - ab);
    const airWeight = mb * ab;
    const idleKneeL = Math.max(0, idleShiftX * 2.2);
    const idleKneeR = Math.max(0, -idleShiftX * 2.2);

    this.legL.hip.rotation.x = runHipL * groundWeight + airHipL * airWeight - idleKneeL * 0.45;
    this.legL.hip.rotation.z = 0.03 * ib + 0.05 * heroPose;
    this.legL.knee.rotation.x = runKneeL * groundWeight + airKneeL * airWeight + idleKneeL;
    this.legL.ankle.rotation.x = runAnkleL * groundWeight + 0.2 * airWeight - idleKneeL * 0.5;

    this.legR.hip.rotation.x = runHipR * groundWeight + airHipR * airWeight - idleKneeR * 0.45;
    this.legR.hip.rotation.z = -0.03 * ib - 0.05 * heroPose;
    this.legR.knee.rotation.x = runKneeR * groundWeight + airKneeR * airWeight + idleKneeR;
    this.legR.ankle.rotation.x = runAnkleR * groundWeight + 0.25 * airWeight - idleKneeR * 0.5;

    // ---- Biped Arms: opposite leg pump in sprint, raised balance in jump, relaxed / hero hips in idle ----
    // Left arm swings forward when right leg swings forward (sR < 0 -> armL swings forward: rotation.x < 0).
    // And anatomical elbow bend folds forearm FORWARD (+Z), which for a -Y arm is rotation.x < 0!
    const sprintShL = -sL * 0.92 + 0.12;
    const sprintShR = -sR * 0.92 + 0.12;
    const sprintElbL = -1.38 - Math.max(0, sL) * 0.32;
    const sprintElbR = -1.38 - Math.max(0, sR) * 0.32;

    const idleRelaxShL = Math.sin(t * 1.5) * 0.06 * (1 - heroPose) + 0.16 * heroPose;
    const idleRelaxShR = -Math.sin(t * 1.5) * 0.06 * (1 - heroPose) + 0.16 * heroPose;
    // Positive rotZ flares +X left arm outward; negative rotZ flares -X right arm outward!
    const idleShZ_L = 0.22 * (1 - heroPose) + 0.56 * heroPose;
    const idleShZ_R = -0.22 * (1 - heroPose) - 0.56 * heroPose;
    const idleElbL = -0.26 * (1 - heroPose) - 1.25 * heroPose;
    const idleElbR = -0.26 * (1 - heroPose) - 1.25 * heroPose;

    this.armL.shoulder.rotation.x = sprintShL * groundWeight - 0.85 * airWeight + idleRelaxShL * ib;
    this.armL.shoulder.rotation.z = 0.18 * groundWeight + 0.52 * airWeight + idleShZ_L * ib;
    this.armL.shoulder.rotation.y = -0.15 * groundWeight - 0.55 * heroPose * ib;
    this.armL.elbow.rotation.x = sprintElbL * groundWeight - 0.75 * airWeight + idleElbL * ib;
    this.armL.wrist.rotation.z = -0.25 * heroPose * ib;

    this.armR.shoulder.rotation.x = sprintShR * groundWeight - 0.75 * airWeight + idleRelaxShR * ib;
    this.armR.shoulder.rotation.z = -0.18 * groundWeight - 0.52 * airWeight + idleShZ_R * ib;
    this.armR.shoulder.rotation.y = 0.15 * groundWeight + 0.55 * heroPose * ib;
    this.armR.elbow.rotation.x = sprintElbR * groundWeight - 0.75 * airWeight + idleElbR * ib;
    this.armR.wrist.rotation.z = 0.25 * heroPose * ib;

    // ---- 8-Segment Articulated Tail: overlapping traveling S-wave + natural J-curl ----
    this.tailVel += dt * (2.3 * ib + 7.5 * mb);
    const basePitch = 0.52 + 0.58 * mb + 0.18 * ab; // lifts horizontally behind during sprint
    for (let i = 0; i < this.tailSegs.length; i++) {
      const seg = this.tailSegs[i];
      const u = i / (this.tailSegs.length - 1);
      const wave = Math.sin(this.tailVel - i * 0.58);
      const curlUp = i >= 4 ? -0.34 * (ib * 0.9 + mb * 0.45) : -0.05;
      seg.rotation.x = (i === 0 ? basePitch : curlUp) + Math.cos(this.tailVel * 0.8 - i * 0.45) * 0.06 * (1 + u);
      seg.rotation.z = wave * (0.09 + u * 0.16) * (ib * 1.1 + mb * 0.85);
      seg.rotation.y = wave * 0.06 * u;
    }
  }

  dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    for (const t of this.texs) t.dispose();
    this.geos.length = 0;
    this.mats.length = 0;
    this.texs.length = 0;
  }
}
