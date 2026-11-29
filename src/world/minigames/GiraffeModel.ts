import * as THREE from 'three';
import { Quality } from '../../core/Quality';

/**
 * Procedural 512x512 reticulated/savanna giraffe polygon-patch coat texture + fur bump map.
 * Warm cream-gold channels separating rich russet-chestnut polygonal giraffe patches.
 */
function makeGiraffeCoatTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d')!;

  g.fillStyle = '#F6D5A4';
  g.fillRect(0, 0, 512, 512);

  // Tileable Voronoi-style polygonal giraffe patches via jittered grid cells.
  const cols = 8;
  const rows = 8;
  let seed = 733;
  const rnd = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const pts: { x: number; y: number; shade: string }[] = [];
  const shades = ['#B55419', '#C66322', '#9E4512', '#BE5C1E'];
  for (let ry = -1; ry <= rows; ry++) {
    for (let cx = -1; cx <= cols; cx++) {
      const bx = ((cx + 0.2 + rnd() * 0.6) / cols) * 512;
      const by = ((ry + 0.2 + rnd() * 0.6) / rows) * 512;
      pts.push({ x: bx, y: by, shade: shades[(Math.abs(cx * 3 + ry * 7)) % shades.length] });
    }
  }

  // Paint soft polygonal patches by shrinking cell polygons around each Voronoi site.
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (p.x < -40 || p.x > 552 || p.y < -40 || p.y > 552) continue;
    g.save();
    g.translate(p.x, p.y);
    g.fillStyle = p.shade;
    g.beginPath();
    const sides = 6;
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2 + (i % 5) * 0.21;
      // Compute half-distance toward nearest neighbor in direction `a` for organic giraffe channels.
      let maxR = 29;
      const dirX = Math.cos(a);
      const dirY = Math.sin(a);
      for (let j = 0; j < pts.length; j++) {
        if (i === j) continue;
        const dx = pts[j].x - p.x;
        const dy = pts[j].y - p.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > 110 * 110) continue;
        const proj = dx * dirX + dy * dirY;
        if (proj > 4) {
          const half = (d2 / (2 * proj)) - 5.2;
          if (half < maxR) maxR = Math.max(10, half);
        }
      }
      const vx = dirX * maxR;
      const vy = dirY * maxR;
      if (s === 0) g.moveTo(vx, vy);
      else g.lineTo(vx, vy);
    }
    g.closePath();
    g.lineJoin = 'round';
    g.lineWidth = 5;
    g.strokeStyle = p.shade;
    g.stroke();
    g.fill();
    g.restore();
  }

  // Subtle fur grain overlay.
  for (let i = 0; i < 1800; i++) {
    const x = (i * 137) % 512;
    const y = (i * 89) % 512;
    g.strokeStyle = i % 2 === 0 ? 'rgba(255,242,216,0.16)' : 'rgba(92,38,8,0.12)';
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 1, y + 6);
    g.stroke();
  }

  const bc = document.createElement('canvas');
  bc.width = 256;
  bc.height = 256;
  const bg = bc.getContext('2d')!;
  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const x = (i * 73) % 256;
    const y = (i * 139) % 256;
    bg.strokeStyle = i % 2 === 0 ? '#969696' : '#6a6a6a';
    bg.lineWidth = 1;
    bg.beginPath();
    bg.moveTo(x, y);
    bg.lineTo(x + 1, y + 5);
    bg.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const bump = new THREE.CanvasTexture(bc);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  return { map, bump };
}

/** Tailored royal-purple wool suit fabric texture with subtle herringbone sheen & striped tie swatch. */
function makePurpleSuitTexture(): { suitBump: THREE.CanvasTexture; tieMap: THREE.CanvasTexture } {
  const bc = document.createElement('canvas');
  bc.width = 128;
  bc.height = 128;
  const bg = bc.getContext('2d')!;
  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    for (let x = 0; x < 128; x += 4) {
      bg.fillStyle = ((x + y) & 4) === 0 ? '#8b8b8b' : '#757575';
      bg.fillRect(x, y, 2, 2);
    }
  }
  const suitBump = new THREE.CanvasTexture(bc);
  suitBump.wrapS = THREE.RepeatWrapping;
  suitBump.wrapT = THREE.RepeatWrapping;
  suitBump.repeat.set(8, 8);

  const tc = document.createElement('canvas');
  tc.width = 128;
  tc.height = 128;
  const tg = tc.getContext('2d')!;
  tg.fillStyle = '#4c1d6e';
  tg.fillRect(0, 0, 128, 128);
  tg.strokeStyle = '#9d6bce';
  tg.lineWidth = 10;
  for (let i = -128; i < 256; i += 28) {
    tg.beginPath();
    tg.moveTo(i, 0);
    tg.lineTo(i + 128, 128);
    tg.stroke();
  }
  const tieMap = new THREE.CanvasTexture(tc);
  tieMap.colorSpace = THREE.SRGBColorSpace;
  return { suitBump, tieMap };
}

/** Warm amber-brown aristocrat giraffe eye texture. */
function makeGiraffeEyeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;

  g.fillStyle = '#fcfaf4';
  g.fillRect(0, 0, 128, 128);

  const cx = 64;
  const cy = 66;
  const ir = 40;
  const iris = g.createRadialGradient(cx, cy + 4, 5, cx, cy, ir);
  iris.addColorStop(0.0, '#d98a3c');
  iris.addColorStop(0.55, '#8c4716');
  iris.addColorStop(1.0, '#3a1a06');
  g.fillStyle = iris;
  g.beginPath();
  g.arc(cx, cy, ir, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = '#120b07';
  g.beginPath();
  g.arc(cx, cy, ir * 0.42, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(cx - 11, cy - 11, 8.5, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(cx + 9, cy + 9, 4, 0, Math.PI * 2);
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
 * Jerapah Serakah — Official Pixar-style anthropomorphic gentleman giraffe:
 * Royal purple 3-piece suit (jacket with lapels & lavender pocket square, buttoned waistcoat,
 * white dress shirt collar & cuffs, striped purple tie, gold chain necklace, gold finger rings),
 * 4-segment articulated long giraffe neck with short dark mane, half-lidded smug expression,
 * ossicones flanking a purple top hat, cloven hooves, and 5-segment tufted giraffe tail.
 * Total height ~3.30 m at scale = 1. Feet stand at y = 0; local forward is +Z.
 */
export class GiraffeModel {
  readonly root = new THREE.Group();

  private readonly poseRoot = new THREE.Group();
  private readonly hips = new THREE.Group();
  private readonly waist = new THREE.Group();
  private readonly chest = new THREE.Group();
  private readonly neckSegs: THREE.Group[] = [];
  private readonly head = new THREE.Group();
  private readonly jaw = new THREE.Group();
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

  private walkPhase = 0;
  private idleTime = 0;
  private walkBlend = 0;
  private reachBlend = 0;

  constructor(scale = 1) {
    this.root.scale.setScalar(scale);
    this.root.add(this.poseRoot);

    const { map: coatMap, bump: coatBump } = makeGiraffeCoatTextures();
    const { suitBump, tieMap } = makePurpleSuitTexture();
    const eyeMap = makeGiraffeEyeTexture();
    this.texs.push(coatMap, coatBump, suitBump, tieMap, eyeMap);

    const coatMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: coatMap,
        bumpMap: coatBump,
        bumpScale: 0.02,
        roughness: 0.74,
      }),
    );
    const tanFurMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf4cfa0,
        bumpMap: coatBump,
        bumpScale: 0.014,
        roughness: 0.76,
      }),
    );
    const maneMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b1e0e,
        roughness: 0.86,
      }),
    );
    const hoofMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2a1810,
        roughness: 0.42,
        metalness: 0.08,
      }),
    );
    const suitPurpleMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x522266,
        bumpMap: suitBump,
        bumpScale: 0.012,
        roughness: 0.54,
        metalness: 0.04,
      }),
    );
    const suitVestMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x612b78,
        bumpMap: suitBump,
        bumpScale: 0.01,
        roughness: 0.5,
      }),
    );
    const hatBandMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2c0f3b,
        roughness: 0.35,
        metalness: 0.12,
      }),
    );
    const whiteShirtMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf7f8fc,
        roughness: 0.48,
      }),
    );
    const pocketSqMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd8b4fe,
        roughness: 0.44,
      }),
    );
    const tieMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: tieMap,
        roughness: 0.38,
      }),
    );
    const goldMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        roughness: 0.2,
        metalness: 0.86,
      }),
    );
    const eyeMat = this.trackMat(
      new THREE.MeshBasicMaterial({ map: eyeMap }),
    );

    const cast = Quality.shadows;

    // ---- 1. HIPS & SUIT SEAT (standing hip height y = 1.04; giraffe has slightly prominent seat like IMG_3483 side view) ----
    this.hips.position.set(0, 1.04, 0);
    this.poseRoot.add(this.hips);

    const pelvisGeo = this.trackGeo(new THREE.SphereGeometry(0.175, 20, 16));
    pelvisGeo.scale(1.02, 0.92, 1.12);
    const pelvisMesh = new THREE.Mesh(pelvisGeo, suitPurpleMat);
    pelvisMesh.position.set(0, 0.01, -0.025);
    pelvisMesh.castShadow = cast;
    this.hips.add(pelvisMesh);

    // ---- 2. WAIST & TAILORED 3-PIECE PURPLE SUIT CHEST ----
    this.waist.position.set(0, 0.11, 0);
    this.hips.add(this.waist);

    const waistGeo = this.trackGeo(new THREE.CylinderGeometry(0.162, 0.172, 0.2, 22));
    waistGeo.scale(1.02, 1.0, 0.88);
    const waistMesh = new THREE.Mesh(waistGeo, suitPurpleMat);
    waistMesh.position.y = 0.08;
    waistMesh.castShadow = cast;
    this.waist.add(waistMesh);

    // Lower jacket skirts flaring slightly over hips.
    const skirtGeo = this.trackGeo(new THREE.CylinderGeometry(0.172, 0.194, 0.18, 22, 1, true, -Math.PI * 0.82, Math.PI * 1.64));
    skirtGeo.scale(1.04, 1.0, 0.94);
    const skirtMesh = new THREE.Mesh(skirtGeo, suitPurpleMat);
    skirtMesh.position.set(0, -0.04, -0.01);
    skirtMesh.rotation.y = Math.PI; // open front V at +Z
    this.waist.add(skirtMesh);

    this.chest.position.set(0, 0.18, 0);
    this.waist.add(this.chest);

    const chestProfile = [
      new THREE.Vector2(0.158, 0.0),
      new THREE.Vector2(0.184, 0.12),
      new THREE.Vector2(0.205, 0.26),
      new THREE.Vector2(0.188, 0.35),
      new THREE.Vector2(0.106, 0.39),
    ];
    const chestGeo = this.trackGeo(new THREE.LatheGeometry(chestProfile, 24));
    chestGeo.scale(1.08, 1.0, 0.84);
    const chestMesh = new THREE.Mesh(chestGeo, suitPurpleMat);
    chestMesh.castShadow = cast;
    this.chest.add(chestMesh);

    // Front waistcoat panel + 4 waistcoat buttons.
    const vestGeo = this.trackGeo(new THREE.CylinderGeometry(0.145, 0.135, 0.28, 16, 1, false, -0.45, 0.9));
    vestGeo.scale(1.06, 1.0, 0.88);
    const vestPanel = new THREE.Mesh(vestGeo, suitVestMat);
    vestPanel.position.set(0, 0.12, 0.018);
    this.chest.add(vestPanel);

    const btnGeo = this.trackGeo(new THREE.SphereGeometry(0.0085, 8, 8));
    for (let b = 0; b < 4; b++) {
      const btn = new THREE.Mesh(btnGeo, hatBandMat);
      btn.position.set(0, 0.03 + b * 0.048, 0.156 + b * 0.004);
      this.chest.add(btn);
    }

    // Crisp white dress-shirt V-bib + collar + striped purple silk tie.
    const shirtBibGeo = this.trackGeo(new THREE.ConeGeometry(0.092, 0.19, 4));
    shirtBibGeo.rotateX(Math.PI);
    shirtBibGeo.scale(1.0, 1.0, 0.42);
    const shirtBib = new THREE.Mesh(shirtBibGeo, whiteShirtMat);
    shirtBib.position.set(0, 0.305, 0.158);
    shirtBib.rotation.x = -0.12;
    this.chest.add(shirtBib);

    const collarGeo = this.trackGeo(new THREE.CylinderGeometry(0.102, 0.112, 0.062, 20));
    const shirtCollar = new THREE.Mesh(collarGeo, whiteShirtMat);
    shirtCollar.position.set(0, 0.395, 0.006);
    this.chest.add(shirtCollar);

    const tieKnot = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.034, 0.034, 0.026)), tieMat);
    tieKnot.position.set(0, 0.368, 0.148);
    const tieBladeGeo = this.trackGeo(new THREE.BoxGeometry(0.038, 0.145, 0.016));
    const tieBlade = new THREE.Mesh(tieBladeGeo, tieMat);
    tieBlade.position.set(0, 0.29, 0.168);
    tieBlade.rotation.x = -0.12;
    this.chest.add(tieKnot, tieBlade);

    // Notched purple jacket lapels + lavender pocket square on left chest.
    const lapelGeo = this.trackGeo(new THREE.BoxGeometry(0.048, 0.24, 0.02));
    for (const sx of [-1, 1]) {
      const lapel = new THREE.Mesh(lapelGeo, suitPurpleMat);
      lapel.position.set(sx * 0.072, 0.258, 0.162);
      lapel.rotation.z = sx * 0.34;
      lapel.rotation.x = -0.14;
      lapel.rotation.y = sx * 0.22;
      this.chest.add(lapel);
    }
    const pSqGeo = this.trackGeo(new THREE.ConeGeometry(0.026, 0.038, 3));
    const pocketSq = new THREE.Mesh(pSqGeo, pocketSqMat);
    pocketSq.position.set(-0.118, 0.258, 0.158);
    pocketSq.rotation.z = 0.18;
    this.chest.add(pocketSq);

    // Shiny gold chain necklace draped over the collar & tie!
    const chainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.098, 0.39, 0.055),
      new THREE.Vector3(-0.082, 0.33, 0.168),
      new THREE.Vector3(0, 0.295, 0.184),
      new THREE.Vector3(0.082, 0.33, 0.168),
      new THREE.Vector3(0.098, 0.39, 0.055),
    ]);
    const goldChain = new THREE.Mesh(this.trackGeo(new THREE.TubeGeometry(chainCurve, 20, 0.0085, 8, false)), goldMat);
    this.chest.add(goldChain);

    // ---- 3. 4-SEGMENT ARTICULATED LONG GIRAFFE NECK + SHORT DARK MANE ----
    const neckLens = [0.27, 0.26, 0.25, 0.24];
    const neckBotR = [0.094, 0.085, 0.077, 0.07];
    const neckTopR = [0.085, 0.077, 0.07, 0.064];
    let neckParent: THREE.Group = this.chest;
    for (let i = 0; i < neckLens.length; i++) {
      const seg = new THREE.Group();
      seg.position.set(0, i === 0 ? 0.4 : neckLens[i - 1], i === 0 ? 0.008 : 0);
      neckParent.add(seg);

      const len = neckLens[i];
      const nGeo = this.trackGeo(new THREE.CylinderGeometry(neckTopR[i], neckBotR[i], len + 0.03, 18));
      // Offset UV slightly per segment for continuous giraffe patches.
      const nMesh = new THREE.Mesh(nGeo, coatMat);
      nMesh.position.y = len * 0.5;
      nMesh.castShadow = cast;
      seg.add(nMesh);

      // Short crisp dark-brown mane strip running up the back (-Z) of the neck!
      const maneGeo = this.trackGeo(new THREE.BoxGeometry(0.022, len + 0.015, 0.042));
      const mane = new THREE.Mesh(maneGeo, maneMat);
      mane.position.set(0, len * 0.5, -(neckBotR[i] + 0.01));
      seg.add(mane);

      this.neckSegs.push(seg);
      neckParent = seg;
    }

    // ---- 4. SMUG ARISTOCRAT GIRAFFE HEAD + OSSICONES + PURPLE TOP HAT ----
    this.head.position.set(0, neckLens[neckLens.length - 1], 0.01);
    neckParent.add(this.head);

    const craniumGeo = this.trackGeo(new THREE.SphereGeometry(0.112, 20, 16));
    craniumGeo.scale(0.94, 0.96, 1.16);
    const cranium = new THREE.Mesh(craniumGeo, coatMat);
    cranium.position.set(0, 0.078, 0.01);
    cranium.castShadow = cast;
    this.head.add(cranium);

    // Tapered elongated giraffe snout + pale tan muzzle tip + sculpted nostrils + sly smirk.
    const snoutGeo = this.trackGeo(new THREE.CylinderGeometry(0.052, 0.082, 0.17, 16));
    snoutGeo.rotateX(Math.PI / 2);
    snoutGeo.scale(0.95, 0.78, 1.0);
    const snout = new THREE.Mesh(snoutGeo, coatMat);
    snout.position.set(0, 0.052, 0.135);
    snout.rotation.x = 0.16;
    snout.castShadow = cast;
    this.head.add(snout);

    const muzzleGeo = this.trackGeo(new THREE.SphereGeometry(0.056, 16, 14));
    muzzleGeo.scale(0.98, 0.78, 1.08);
    const muzzle = new THREE.Mesh(muzzleGeo, tanFurMat);
    muzzle.position.set(0, 0.038, 0.222);
    this.head.add(muzzle);

    const nostrilGeo = this.trackGeo(new THREE.SphereGeometry(0.011, 8, 8));
    nostrilGeo.scale(0.7, 1.1, 1.3);
    for (const sx of [-1, 1]) {
      const nostril = new THREE.Mesh(nostrilGeo, hoofMat);
      nostril.position.set(sx * 0.024, 0.056, 0.264);
      nostril.rotation.z = sx * -0.35;
      this.head.add(nostril);
    }

    // Articulated lower jaw (for greedy chewing & fruit-munching) + smug smirk line.
    this.jaw.position.set(0, 0.022, 0.115);
    this.head.add(this.jaw);
    const jawGeo = this.trackGeo(new THREE.CapsuleGeometry(0.036, 0.095, 5, 10));
    jawGeo.rotateX(Math.PI / 2);
    jawGeo.scale(0.95, 0.62, 1.0);
    const jawMesh = new THREE.Mesh(jawGeo, tanFurMat);
    jawMesh.position.set(0, -0.008, 0.075);
    this.jaw.add(jawMesh);

    const smirkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.038, 0.026, 0.245),
      new THREE.Vector3(0, 0.022, 0.268),
      new THREE.Vector3(0.042, 0.036, 0.242),
    ]);
    const smirk = new THREE.Mesh(this.trackGeo(new THREE.TubeGeometry(smirkCurve, 10, 0.004, 6, false)), hoofMat);
    this.head.add(smirk);

    // Half-lidded smug eyes + arched aristocratic brows!
    const eyeGeo = this.trackGeo(new THREE.SphereGeometry(0.029, 14, 12));
    eyeGeo.scale(0.95, 1.0, 0.68);
    const lidGeo = this.trackGeo(new THREE.SphereGeometry(0.0315, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56));
    lidGeo.scale(0.97, 1.02, 0.72);
    const browGeo = this.trackGeo(new THREE.CapsuleGeometry(0.006, 0.036, 4, 8));

    const makeSmugEye = (sx: number): THREE.Mesh => {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(sx * 0.068, 0.092, 0.092);
      eye.rotation.y = sx * 0.36 - Math.PI / 2;
      this.head.add(eye);

      // Default half-lowered lid (-0.42 rad) gives the exact smug/greedy look in IMG_3483.jpeg!
      const lid = new THREE.Mesh(lidGeo, tanFurMat);
      lid.position.set(sx * 0.068, 0.092, 0.093);
      lid.rotation.y = sx * 0.36;
      lid.rotation.x = -0.42;
      this.head.add(lid);

      const brow = new THREE.Mesh(browGeo, maneMat);
      brow.position.set(sx * 0.068, 0.125, 0.096);
      brow.rotation.z = Math.PI / 2 + sx * 0.14;
      brow.rotation.y = sx * 0.36;
      this.head.add(brow);
      return lid;
    };
    this.lidL = makeSmugEye(1);
    this.lidR = makeSmugEye(-1);

    // Wide horizontal giraffe ears + ossicones + jaunty Royal Purple Top Hat!
    const earOuterGeo = this.trackGeo(new THREE.ConeGeometry(0.038, 0.115, 12));
    earOuterGeo.scale(1.0, 1.0, 0.45);
    const earInnerGeo = this.trackGeo(new THREE.ConeGeometry(0.024, 0.085, 10));
    earInnerGeo.scale(1.0, 1.0, 0.35);

    const buildEar = (pivot: THREE.Group, sx: number): void => {
      pivot.position.set(sx * 0.092, 0.118, -0.025);
      pivot.rotation.z = sx * -1.18;
      pivot.rotation.y = sx * -0.18;
      const outer = new THREE.Mesh(earOuterGeo, tanFurMat);
      outer.position.y = 0.055;
      const inner = new THREE.Mesh(earInnerGeo, hoofMat);
      inner.position.set(0, 0.05, 0.01);
      pivot.add(outer, inner);
      this.head.add(pivot);
    };
    buildEar(this.earL, 1);
    buildEar(this.earR, -1);

    const ossiStalkGeo = this.trackGeo(new THREE.CylinderGeometry(0.012, 0.015, 0.075, 10));
    const ossiTuftGeo = this.trackGeo(new THREE.SphereGeometry(0.02, 10, 8));
    for (const sx of [-1, 1]) {
      const stalk = new THREE.Mesh(ossiStalkGeo, coatMat);
      stalk.position.set(sx * 0.066, 0.185, -0.018);
      stalk.rotation.z = sx * -0.28;
      const tuft = new THREE.Mesh(ossiTuftGeo, maneMat);
      tuft.position.set(sx * 0.078, 0.224, -0.018);
      this.head.add(stalk, tuft);
    }

    // Royal Purple Top Hat perched smartly between/above the ossicones!
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, 0.168, -0.006);
    hatGroup.rotation.x = -0.14;
    this.head.add(hatGroup);

    const brimGeo = this.trackGeo(new THREE.TorusGeometry(0.098, 0.016, 10, 26));
    brimGeo.rotateX(Math.PI / 2);
    brimGeo.scale(1.04, 0.65, 1.12);
    const brimBase = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.098, 0.098, 0.012, 24)), suitPurpleMat);
    const brimRim = new THREE.Mesh(brimGeo, suitPurpleMat);
    brimRim.position.y = 0.006;

    const crownGeo = this.trackGeo(new THREE.CylinderGeometry(0.084, 0.072, 0.145, 24));
    const crown = new THREE.Mesh(crownGeo, suitPurpleMat);
    crown.position.y = 0.076;
    crown.castShadow = cast;

    const bandGeo = this.trackGeo(new THREE.CylinderGeometry(0.0755, 0.074, 0.028, 24));
    const band = new THREE.Mesh(bandGeo, hatBandMat);
    band.position.y = 0.022;
    hatGroup.add(brimBase, brimRim, crown, band);

    // ---- 5. ARMS: Purple suit sleeves -> crisp white shirt cuffs -> spotted giraffe hands with GOLD RINGS ----
    const upperArmGeo = this.trackGeo(new THREE.CapsuleGeometry(0.048, 0.24, 6, 14));
    const forearmGeo = this.trackGeo(new THREE.CapsuleGeometry(0.041, 0.22, 6, 14));
    const shirtCuffGeo = this.trackGeo(new THREE.CylinderGeometry(0.042, 0.044, 0.032, 16));
    const palmGeo = this.trackGeo(new THREE.BoxGeometry(0.056, 0.062, 0.032));
    const fingerGeo = this.trackGeo(new THREE.CapsuleGeometry(0.0095, 0.032, 4, 8));
    const ringGeo = this.trackGeo(new THREE.TorusGeometry(0.0115, 0.0038, 8, 14));
    ringGeo.rotateX(Math.PI / 2);

    const buildArm = (sx: number): ArmRig => {
      const shoulder = new THREE.Group();
      shoulder.position.set(sx * 0.21, 0.33, 0);
      this.chest.add(shoulder);

      const upper = new THREE.Mesh(upperArmGeo, suitPurpleMat);
      upper.position.y = -0.145;
      upper.castShadow = cast;
      shoulder.add(upper);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.29, 0);
      shoulder.add(elbow);

      const fore = new THREE.Mesh(forearmGeo, suitPurpleMat);
      fore.position.y = -0.13;
      fore.castShadow = cast;
      const cuff = new THREE.Mesh(shirtCuffGeo, whiteShirtMat);
      cuff.position.y = -0.255;
      elbow.add(fore, cuff);

      const wrist = new THREE.Group();
      wrist.position.set(0, -0.27, 0);
      elbow.add(wrist);

      const palm = new THREE.Mesh(palmGeo, coatMat);
      palm.position.set(0, -0.034, 0.004);
      wrist.add(palm);

      for (let f = 0; f < 4; f++) {
        const fx = (f - 1.5) * 0.0135;
        const finger = new THREE.Mesh(fingerGeo, tanFurMat);
        finger.position.set(fx, -0.08, 0.005);
        wrist.add(finger);
        // Flashy gold rings on two fingers of each hand (matching IMG_3483.jpeg!).
        if (f === 1 || f === 2) {
          const gRing = new THREE.Mesh(ringGeo, goldMat);
          gRing.position.set(fx, -0.068, 0.005);
          wrist.add(gRing);
        }
      }
      const thumb = new THREE.Mesh(fingerGeo, tanFurMat);
      thumb.position.set(sx * -0.033, -0.044, 0.018);
      thumb.rotation.z = sx * 0.45;
      wrist.add(thumb);

      return { shoulder, elbow, wrist };
    };
    this.armL = buildArm(1);
    this.armR = buildArm(-1);

    // ---- 6. LEGS: Slim purple trousers -> bare tan giraffe ankles -> dark brown cloven hooves ----
    const thighGeo = this.trackGeo(new THREE.CylinderGeometry(0.088, 0.068, 0.46, 18));
    const shinTrouserGeo = this.trackGeo(new THREE.CylinderGeometry(0.066, 0.052, 0.36, 16));
    const pasternGeo = this.trackGeo(new THREE.CylinderGeometry(0.036, 0.042, 0.11, 14));
    const hoofGeo = this.trackGeo(new THREE.CylinderGeometry(0.042, 0.054, 0.055, 16));
    hoofGeo.scale(0.94, 1.0, 1.28);
    const cleftGeo = this.trackGeo(new THREE.BoxGeometry(0.008, 0.058, 0.04));

    const buildLeg = (sx: number): LegRig => {
      const hip = new THREE.Group();
      hip.position.set(sx * 0.102, -0.02, 0);
      this.hips.add(hip);

      const thigh = new THREE.Mesh(thighGeo, suitPurpleMat);
      thigh.position.y = -0.23;
      thigh.castShadow = cast;
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.set(0, -0.46, 0);
      hip.add(knee);

      const shin = new THREE.Mesh(shinTrouserGeo, suitPurpleMat);
      shin.position.y = -0.18;
      shin.castShadow = cast;
      knee.add(shin);

      // Bare tan giraffe ankle emerging below slim purple trouser hem + cloven hoof touching y = 0.
      const ankle = new THREE.Group();
      ankle.position.set(0, -0.42, 0);
      knee.add(ankle);

      const pastern = new THREE.Mesh(pasternGeo, tanFurMat);
      pastern.position.y = -0.038;
      const hoof = new THREE.Mesh(hoofGeo, hoofMat);
      hoof.position.set(0, -0.112, 0.018);
      hoof.castShadow = cast;
      const cleft = new THREE.Mesh(cleftGeo, suitPurpleMat);
      cleft.position.set(0, -0.112, 0.068);
      ankle.add(pastern, hoof, cleft);

      return { hip, knee, ankle };
    };
    this.legL = buildLeg(1);
    this.legR = buildLeg(-1);

    // ---- 7. 5-SEGMENT THIN SPOTTED TAIL WITH DARK BRUSH TUFT ----
    const tailLens = [0.11, 0.11, 0.11, 0.10, 0.09];
    let tParent: THREE.Group = this.hips;
    for (let i = 0; i < tailLens.length; i++) {
      const tg = new THREE.Group();
      tg.position.set(0, i === 0 ? -0.02 : -tailLens[i - 1], i === 0 ? -0.155 : 0);
      tParent.add(tg);

      const len = tailLens[i];
      const segMesh = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.014, 0.017, len, 8)),
        coatMat,
      );
      segMesh.position.y = -len * 0.5;
      tg.add(segMesh);

      if (i === tailLens.length - 1) {
        const tuftGeo = this.trackGeo(new THREE.ConeGeometry(0.036, 0.15, 10));
        tuftGeo.rotateX(Math.PI);
        const tuft = new THREE.Mesh(tuftGeo, maneMat);
        tuft.position.y = -len - 0.055;
        tg.add(tuft);
      }

      this.tailSegs.push(tg);
      tParent = tg;
    }

    this.applyPose();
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
   * Aristocratic dandy strut + 4-segment S-wave neck follow-through + greedy high-canopy fruit pluck (`reach01`).
   * Zero per-frame heap allocations.
   */
  update(dt: number, walkSpeed: number, reach01 = 0): void {
    const clampedDt = Math.min(0.05, Math.max(0, dt));
    const walkTarget = walkSpeed > 0.12 && reach01 < 0.1 ? Math.min(1, walkSpeed / 3.2) : 0;
    const reachTarget = Math.min(1, Math.max(0, reach01));

    const kw = 1 - Math.exp(-10 * clampedDt);
    this.walkBlend += (walkTarget - this.walkBlend) * kw;
    this.reachBlend += (reachTarget - this.reachBlend) * (1 - Math.exp(-14 * clampedDt));

    this.idleTime += clampedDt;
    const freq = 3.2 + Math.min(8, walkSpeed) * 0.65;
    this.walkPhase += clampedDt * freq * (0.2 + 0.8 * this.walkBlend);
    this.applyPose();
  }

  /** Smug gentleman idle with breathing, sly glances, hand-rubbing gesture, chewing & neck S-sway. */
  updateIdle(dt: number): void {
    this.update(dt, 0, 0);
  }

  private applyPose(): void {
    const wb = this.walkBlend;
    const rb = this.reachBlend;
    const ib = Math.max(0, 1 - wb - rb * 0.7);
    const t = this.idleTime;
    const p = this.walkPhase;

    const sL = Math.sin(p);
    const cL = Math.cos(p);
    const sR = -sL;
    const cR = -cL;

    // Periodic greedy hand-rub / lapel-admire gesture during idle!
    const gloatRaw = Math.sin(t * 0.68);
    const gloatPose = ib * Math.max(0, Math.min(1, (gloatRaw - 0.25) * 2.4));

    // ---- Hips, torso strut, breathing & stretch ----
    const idleShiftX = Math.sin(t * 1.15) * 0.028 * ib;
    const strutBobY = Math.abs(Math.cos(p)) * 0.042 * wb + rb * 0.08;
    this.poseRoot.position.set(idleShiftX, strutBobY, 0);
    this.poseRoot.rotation.x = wb * 0.06 - rb * 0.05;

    this.hips.rotation.y = sL * 0.15 * wb + Math.sin(t * 0.8) * 0.04 * ib;
    this.hips.rotation.z = cL * 0.055 * wb - idleShiftX * 1.2;

    this.waist.rotation.y = -sL * 0.1 * wb;
    this.waist.rotation.x = Math.sin(t * 2.2) * 0.018 * ib - rb * 0.08;

    const breath = 1 + Math.sin(t * 2.2) * 0.018;
    this.chest.scale.set(breath, 1 + rb * 0.04, breath);
    this.chest.rotation.y = -sL * 0.14 * wb + rb * 0.12;
    this.chest.rotation.x = -0.04 * gloatPose - rb * 0.1;

    // ---- 4-Segment Articulated Long Neck S-Curve Follow-Through & High Reach ----
    for (let i = 0; i < this.neckSegs.length; i++) {
      const seg = this.neckSegs[i];
      const lag = i * 0.52;
      // Graceful S-wave lag during walk & idle; tall arched reach upward/forward when plucking fruit!
      const walkBob = Math.sin(p * 2 - lag) * 0.042 * wb;
      const walkSway = Math.sin(p - lag) * 0.032 * wb;
      const idleWaveX = Math.sin(t * 1.4 - lag) * 0.022 * ib;
      const idleWaveZ = Math.sin(t * 0.95 - lag) * 0.026 * ib;
      const reachArch = rb * (i < 2 ? 0.09 : -0.14); // lower neck leans slightly in, upper neck arches up!

      seg.rotation.x = (i === 0 ? 0.06 : -0.025) + walkBob + idleWaveX + reachArch;
      seg.rotation.z = walkSway + idleWaveZ;
      seg.rotation.y = Math.sin(t * 0.72 - lag * 0.5) * 0.06 * ib;
    }

    // ---- Head stabilization, smug look-around, greedy jaw munch & half-lidded blink ----
    const slyYaw = Math.sin(t * 0.75) * 0.24 * ib;
    this.head.rotation.x = -0.06 * wb - rb * 0.34 + Math.sin(rb * Math.PI * 3) * 0.06 * rb;
    this.head.rotation.y = slyYaw * 0.7 - sL * 0.05 * wb;
    this.head.rotation.z = Math.sin(t * 1.05) * 0.045 * ib;

    // Greedy munching jaw when plucking fruit + subtle aristocrat chew in idle!
    const munch = rb * (0.22 + Math.abs(Math.sin(t * 11)) * 0.28) + ib * Math.max(0, Math.sin(t * 3.4)) * 0.05;
    this.jaw.rotation.x = munch;

    // Half-lidded smug resting position (-0.42), happy squint during reach, crisp blink every ~3.9 s.
    const blinkPhase = t % 3.9;
    const blink = blinkPhase < 0.15 ? Math.sin((blinkPhase / 0.15) * Math.PI) : 0;
    const lidRot = -0.42 + rb * 0.14 + blink * 0.48;
    this.lidL.rotation.x = lidRot;
    this.lidR.rotation.x = lidRot;

    this.earL.rotation.y = -0.18 + Math.sin(t * 2.8) * 0.1 * ib + rb * 0.2;
    this.earR.rotation.y = 0.18 - Math.sin(t * 2.8 + 0.9) * 0.1 * ib - rb * 0.2;

    // ---- Aristocratic Biped Strut Legs ----
    const hipL = sL * 0.56 * wb;
    const hipR = sR * 0.56 * wb;
    const kneeL = Math.max(0, cL * 0.68 + 0.2) * wb + Math.max(0, idleShiftX * 1.8) * ib;
    const kneeR = Math.max(0, cR * 0.68 + 0.2) * wb + Math.max(0, -idleShiftX * 1.8) * ib;
    const ankleL = -hipL * 0.35 - kneeL * 0.35 + rb * 0.14; // slight tiptoe stretch when plucking high fruit!
    const ankleR = -hipR * 0.35 - kneeR * 0.35 + rb * 0.14;

    this.legL.hip.rotation.x = hipL;
    this.legL.knee.rotation.x = kneeL;
    this.legL.ankle.rotation.x = ankleL;

    this.legR.hip.rotation.x = hipR;
    this.legR.knee.rotation.x = kneeR;
    this.legR.ankle.rotation.x = ankleR;

    // ---- Dandy Suit Arms: jaunty swing, greedy hand-rub in idle, high canopy fruit grab on reach01 ----
    // Left (+X) arm reaches high up into the tree canopy during reach01!
    const walkShL = -sL * 0.52 * wb;
    const walkShR = -sR * 0.52 * wb;
    const walkElbL = (-0.38 - Math.max(0, sL) * 0.28) * wb;
    const walkElbR = (-0.38 - Math.max(0, sR) * 0.28) * wb;

    const rubOsc = Math.sin(t * 6.5) * 0.12 * gloatPose;
    const idleShL = -0.45 * gloatPose + rubOsc;
    const idleShR = -0.45 * gloatPose - rubOsc;
    const idleElbL = -0.22 * (1 - gloatPose) - 1.42 * gloatPose;
    const idleElbR = -0.22 * (1 - gloatPose) - 1.42 * gloatPose;

    // High reach on armL (-2.55 rad lifts arm straight overhead toward the fruit!); positive rotZ flares +X arm outward.
    this.armL.shoulder.rotation.x = walkShL + idleShL * ib - 2.52 * rb;
    this.armL.shoulder.rotation.z = 0.20 * (1 - rb) - 0.24 * gloatPose * ib + 0.10 * rb;
    this.armL.shoulder.rotation.y = -0.35 * gloatPose * ib;
    this.armL.elbow.rotation.x = walkElbL + idleElbL * ib - 0.35 * rb;
    this.armL.wrist.rotation.x = Math.sin(t * 9) * 0.25 * rb;

    this.armR.shoulder.rotation.x = walkShR + idleShR * ib + 0.25 * rb;
    this.armR.shoulder.rotation.z = -0.20 + 0.24 * gloatPose * ib - 0.18 * rb;
    this.armR.shoulder.rotation.y = 0.35 * gloatPose * ib;
    this.armR.elbow.rotation.x = walkElbR + idleElbR * ib - 0.65 * rb;

    // ---- 5-Segment Tufted Giraffe Tail ----
    for (let i = 0; i < this.tailSegs.length; i++) {
      const tg = this.tailSegs[i];
      const u = i / (this.tailSegs.length - 1);
      const swish = Math.sin(t * (2.2 + rb * 4) + p * 0.6 - i * 0.65);
      tg.rotation.x = i === 0 ? 0.18 + wb * 0.16 + rb * 0.22 : -0.03;
      tg.rotation.z = swish * (0.08 + u * 0.18);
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
