import * as THREE from 'three';
import { Quality } from '../../core/Quality';

/**
 * Painted 512x512 steel-blue dorsal + pearl-white ventral countershaded shark skin texture
 * with subtle dermal-denticle sheen, abdominal muscle shading, and neck gill slits.
 * Cylinder/Lathe/Sphere UV convention (after rotation.y = -Math.PI/2):
 * U = 0.5 is +Z (front chest/belly/snout), U = 0 / 1 is -Z (dorsal back).
 */
function makeSharkSkinTextures(): {
  torsoMap: THREE.CanvasTexture;
  limbMap: THREE.CanvasTexture;
  skinBump: THREE.CanvasTexture;
  leatherBump: THREE.CanvasTexture;
} {
  // 1. Torso/Head countershaded texture (white front chest/abs at U=0.5, steel-blue back/sides).
  const tc = document.createElement('canvas');
  tc.width = 512;
  tc.height = 512;
  const tg = tc.getContext('2d')!;

  const baseBlue = tg.createLinearGradient(0, 0, 0, 512);
  baseBlue.addColorStop(0.0, '#2E4C7D');
  baseBlue.addColorStop(0.5, '#3A5C92');
  baseBlue.addColorStop(1.0, '#2B4673');
  tg.fillStyle = baseBlue;
  tg.fillRect(0, 0, 512, 512);

  // Soft pearl-white front ventral countershading centered at x = 256 (U = 0.5).
  const bellyGrad = tg.createLinearGradient(148, 0, 364, 0);
  bellyGrad.addColorStop(0.0, 'rgba(238,243,250,0)');
  bellyGrad.addColorStop(0.18, 'rgba(238,243,250,0.92)');
  bellyGrad.addColorStop(0.5, 'rgba(248,250,255,1)');
  bellyGrad.addColorStop(0.82, 'rgba(238,243,250,0.92)');
  bellyGrad.addColorStop(1.0, 'rgba(238,243,250,0)');
  tg.fillStyle = bellyGrad;
  tg.fillRect(140, 0, 232, 512);

  // Subtle sculpted pectoral & abdominal muscle definition on the white front chest!
  tg.strokeStyle = 'rgba(140, 160, 190, 0.36)';
  tg.lineWidth = 4;
  tg.lineCap = 'round';
  // Center linea alba
  tg.beginPath();
  tg.moveTo(256, 130);
  tg.lineTo(256, 440);
  tg.stroke();
  // Pectoral & 6-pack horizontal soft creases
  for (const py of [195, 265, 330, 395]) {
    tg.beginPath();
    tg.moveTo(205, py);
    tg.quadraticCurveTo(230, py + 8, 252, py);
    tg.moveTo(260, py);
    tg.quadraticCurveTo(282, py + 8, 307, py);
    tg.stroke();
  }

  // 2. Limb/Tail countershaded texture (blue outer, pale inner/underside).
  const lc = document.createElement('canvas');
  lc.width = 256;
  lc.height = 256;
  const lg = lc.getContext('2d')!;
  lg.fillStyle = '#36568A';
  lg.fillRect(0, 0, 256, 256);
  const innerGrad = lg.createLinearGradient(68, 0, 188, 0);
  innerGrad.addColorStop(0, 'rgba(236,242,250,0)');
  innerGrad.addColorStop(0.28, 'rgba(240,245,252,0.92)');
  innerGrad.addColorStop(0.5, '#F4F7FC');
  innerGrad.addColorStop(0.72, 'rgba(240,245,252,0.92)');
  innerGrad.addColorStop(1, 'rgba(236,242,250,0)');
  lg.fillStyle = innerGrad;
  lg.fillRect(68, 0, 120, 256);

  // 3. Fine shark-skin dermal bump.
  const sb = document.createElement('canvas');
  sb.width = 128;
  sb.height = 128;
  const sbg = sb.getContext('2d')!;
  sbg.fillStyle = '#808080';
  sbg.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1600; i++) {
    const x = (i * 53) % 128;
    const y = (i * 97) % 128;
    sbg.fillStyle = i % 2 === 0 ? '#8c8c8c' : '#747474';
    sbg.fillRect(x, y, 2, 2);
  }

  // 4. Worn pebbled biker-leather bump.
  const lb = document.createElement('canvas');
  lb.width = 128;
  lb.height = 128;
  const lbg = lb.getContext('2d')!;
  lbg.fillStyle = '#808080';
  lbg.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    const x = (i * 71) % 128;
    const y = (i * 43) % 128;
    lbg.fillStyle = i % 2 === 0 ? '#989898' : '#686868';
    lbg.beginPath();
    lbg.arc(x, y, 2.2, 0, Math.PI * 2);
    lbg.fill();
  }

  const torsoMap = new THREE.CanvasTexture(tc);
  torsoMap.colorSpace = THREE.SRGBColorSpace;
  const limbMap = new THREE.CanvasTexture(lc);
  limbMap.colorSpace = THREE.SRGBColorSpace;
  const skinBump = new THREE.CanvasTexture(sb);
  skinBump.wrapS = THREE.RepeatWrapping;
  skinBump.wrapT = THREE.RepeatWrapping;
  skinBump.repeat.set(6, 6);
  const leatherBump = new THREE.CanvasTexture(lb);
  leatherBump.wrapS = THREE.RepeatWrapping;
  leatherBump.wrapT = THREE.RepeatWrapping;
  leatherBump.repeat.set(5, 5);

  return { torsoMap, limbMap, skinBump, leatherBump };
}

/** Confident dark-navy cartoon shark eye with bright white sclera & specular catchlights. */
function makeSharkEyeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;

  g.fillStyle = '#f8fafc';
  g.fillRect(0, 0, 128, 128);

  const cx = 64;
  const cy = 64;
  const ir = 40;
  const iris = g.createRadialGradient(cx, cy + 4, 4, cx, cy, ir);
  iris.addColorStop(0.0, '#3b82f6');
  iris.addColorStop(0.55, '#1e3a8a');
  iris.addColorStop(1.0, '#091128');
  g.fillStyle = iris;
  g.beginPath();
  g.arc(cx, cy, ir, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = '#050811';
  g.beginPath();
  g.arc(cx, cy, ir * 0.48, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(cx - 11, cy - 11, 9, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(cx + 10, cy + 9, 4, 0, Math.PI * 2);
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
 * Hiu Biru — Official Pixar-style anthropomorphic blue shark:
 * Broad-shouldered muscular steel-blue shark with pearl-white chest/abs countershading,
 * open dark-brown/black leather biker vest with notched studded lapels & zipper pockets,
 * big curved dorsal fin poking through the back of the vest, studded leather wristbands,
 * dark cargo pants with side pockets, chunky lace-up combat boots, and a 7-segment muscular
 * shark tail ending in a crescent caudal fin.
 * Smoothly blends between upright beach/city idle (feet on y = 0) and horizontal ocean crawl + tail swim!
 */
export class SharkModel {
  readonly root = new THREE.Group();

  private readonly poseRoot = new THREE.Group();
  private readonly hips = new THREE.Group();
  private readonly waist = new THREE.Group();
  private readonly chest = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly lidL: THREE.Mesh;
  private readonly lidR: THREE.Mesh;
  private readonly dorsalFin: THREE.Mesh;
  private readonly armL: ArmRig;
  private readonly armR: ArmRig;
  private readonly legL: LegRig;
  private readonly legR: LegRig;
  private readonly tailSegs: THREE.Group[] = [];

  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mats: THREE.Material[] = [];
  private readonly texs: THREE.Texture[] = [];

  private swimPhase = 0;
  private idleTime = 0;
  private swimBlend = 0;
  private leapBlend = 0;

  constructor(scale = 1) {
    this.root.scale.setScalar(scale);
    this.root.add(this.poseRoot);

    const { torsoMap, limbMap, skinBump, leatherBump } = makeSharkSkinTextures();
    const eyeMap = makeSharkEyeTexture();
    this.texs.push(torsoMap, limbMap, skinBump, leatherBump, eyeMap);

    const blueSkinMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x36568a,
        bumpMap: skinBump,
        bumpScale: 0.014,
        roughness: 0.36,
        metalness: 0.06,
      }),
    );
    const pearlSkinMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf1f5fb,
        bumpMap: skinBump,
        bumpScale: 0.01,
        roughness: 0.42,
      }),
    );
    const limbSkinMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: limbMap,
        bumpMap: skinBump,
        bumpScale: 0.012,
        roughness: 0.38,
        metalness: 0.05,
      }),
    );
    const leatherVestMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x26211e,
        bumpMap: leatherBump,
        bumpScale: 0.022,
        roughness: 0.38,
        metalness: 0.14,
      }),
    );
    const cargoPantsMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x222522,
        roughness: 0.72,
        metalness: 0.02,
      }),
    );
    const bootBlackMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x15171a,
        bumpMap: leatherBump,
        bumpScale: 0.012,
        roughness: 0.34,
        metalness: 0.16,
      }),
    );
    const silverStudMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xdbe4ee,
        roughness: 0.22,
        metalness: 0.85,
      }),
    );
    const gillDarkMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1a2c4c,
        roughness: 0.55,
      }),
    );
    const eyeMat = this.trackMat(
      new THREE.MeshBasicMaterial({ map: eyeMap }),
    );

    const cast = Quality.shadows;

    // ---- 1. STOCKY HIPS & CARGO PANTS WAISTBAND + BELT (standing hip height y = 0.76) ----
    this.hips.position.set(0, 0.76, 0);
    this.poseRoot.add(this.hips);

    const pelvisGeo = this.trackGeo(new THREE.SphereGeometry(0.215, 20, 16));
    pelvisGeo.scale(1.08, 0.78, 0.92);
    const pelvisMesh = new THREE.Mesh(pelvisGeo, cargoPantsMat);
    pelvisMesh.castShadow = cast;
    this.hips.add(pelvisMesh);

    const beltGeo = this.trackGeo(new THREE.CylinderGeometry(0.222, 0.225, 0.052, 24));
    beltGeo.scale(1.06, 1.0, 0.9);
    const belt = new THREE.Mesh(beltGeo, bootBlackMat);
    belt.position.y = 0.068;
    const buckle = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.058, 0.056, 0.024)), silverStudMat);
    buckle.position.set(0, 0.068, 0.202);
    this.hips.add(belt, buckle);

    // ---- 2. MUSCULAR COUNTERSHADED TORSO + SCULPTED WHITE PECS/ABS + OPEN BIKER LEATHER VEST ----
    this.waist.position.set(0, 0.09, 0);
    this.hips.add(this.waist);

    const absGeo = this.trackGeo(new THREE.CylinderGeometry(0.232, 0.212, 0.22, 24));
    absGeo.scale(1.08, 1.0, 0.86);
    const absMesh = new THREE.Mesh(absGeo, blueSkinMat);
    absMesh.position.y = 0.09;
    absMesh.castShadow = cast;
    this.waist.add(absMesh);

    // Smooth pearl-white front abdominal plastron (+Z arc between open vest edges, theta=0 is +Z in CylinderGeometry!).
    const absFrontGeo = this.trackGeo(new THREE.CylinderGeometry(0.234, 0.214, 0.224, 18, 1, false, -0.54, 1.08));
    absFrontGeo.scale(1.085, 1.0, 0.87);
    const absFront = new THREE.Mesh(absFrontGeo, pearlSkinMat);
    absFront.position.y = 0.09;
    this.waist.add(absFront);

    const abCreaseGeo = this.trackGeo(new THREE.CapsuleGeometry(0.005, 0.095, 4, 6));
    abCreaseGeo.rotateZ(Math.PI / 2);
    const abCreaseMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xc8d4e3, roughness: 0.5 }));
    for (const ry of [0.05, 0.115, 0.175]) {
      const crease = new THREE.Mesh(abCreaseGeo, abCreaseMat);
      crease.position.set(0, ry, 0.192);
      this.waist.add(crease);
    }

    this.chest.position.set(0, 0.17, 0);
    this.waist.add(this.chest);

    const chestProfile = [
      new THREE.Vector2(0.228, 0.0),
      new THREE.Vector2(0.268, 0.14),
      new THREE.Vector2(0.292, 0.28),
      new THREE.Vector2(0.258, 0.39),
      new THREE.Vector2(0.182, 0.45),
    ];
    const chestGeo = this.trackGeo(new THREE.LatheGeometry(chestProfile, 26));
    chestGeo.scale(1.12, 1.0, 0.86);
    const chestMesh = new THREE.Mesh(chestGeo, blueSkinMat);
    chestMesh.castShadow = cast;
    this.chest.add(chestMesh);

    // Smooth sculpted pearl-white front chest shell (in LatheGeometry x=r*sin(phi), z=r*cos(phi), so phi = 0 IS +Z!).
    const frontWhiteGeo = this.trackGeo(new THREE.LatheGeometry(chestProfile, 18, -0.52, 1.04));
    frontWhiteGeo.scale(1.125, 1.0, 0.875);
    const frontWhite = new THREE.Mesh(frontWhiteGeo, pearlSkinMat);
    this.chest.add(frontWhite);

    const pecLine = new THREE.Mesh(abCreaseGeo, abCreaseMat);
    pecLine.scale.set(1.35, 1, 1);
    pecLine.position.set(0, 0.21, 0.254);
    this.chest.add(pecLine);

    // Open Leather Biker Vest wrapping back & sides while leaving [-0.46..+0.46] around phi=0 (+Z) open in front!
    const vestOpenAngle = 0.46;
    const vestSweep = Math.PI * 2 - vestOpenAngle * 2;
    const vestShellProfile = [
      new THREE.Vector2(0.242, -0.14),
      new THREE.Vector2(0.258, 0.04),
      new THREE.Vector2(0.284, 0.18),
      new THREE.Vector2(0.304, 0.30),
      new THREE.Vector2(0.266, 0.41),
    ];
    const vestGeo = this.trackGeo(new THREE.LatheGeometry(vestShellProfile, 26, vestOpenAngle, vestSweep));
    vestGeo.scale(1.13, 1.0, 0.88);
    (leatherVestMat as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    const vestMesh = new THREE.Mesh(vestGeo, leatherVestMat);
    vestMesh.castShadow = cast;
    this.chest.add(vestMesh);

    // Thick biker vest collar + notched front lapels with silver studs + diagonal zipper & coin pocket!
    const vestCollarGeo = this.trackGeo(new THREE.CylinderGeometry(0.195, 0.225, 0.075, 20, 1, true, vestOpenAngle + 0.1, vestSweep - 0.2));
    vestCollarGeo.scale(1.08, 1.0, 0.92);
    const vestCollar = new THREE.Mesh(vestCollarGeo, leatherVestMat);
    vestCollar.position.y = 0.42;
    this.chest.add(vestCollar);

    const lapelGeo = this.trackGeo(new THREE.BoxGeometry(0.088, 0.25, 0.022));
    const studGeo = this.trackGeo(new THREE.ConeGeometry(0.0085, 0.014, 8));
    studGeo.rotateX(Math.PI / 2);
    const zipGeo = this.trackGeo(new THREE.BoxGeometry(0.078, 0.012, 0.012));
    const pocketFlapGeo = this.trackGeo(new THREE.BoxGeometry(0.068, 0.036, 0.018));

    for (const sx of [-1, 1]) {
      const lapel = new THREE.Mesh(lapelGeo, leatherVestMat);
      lapel.position.set(sx * 0.168, 0.275, 0.225);
      lapel.rotation.z = sx * -0.24;
      lapel.rotation.y = sx * 0.38;
      lapel.rotation.x = -0.14;
      this.chest.add(lapel);

      const stud = new THREE.Mesh(studGeo, silverStudMat);
      stud.position.set(sx * 0.195, 0.33, 0.236);
      stud.rotation.y = sx * 0.35;
      this.chest.add(stud);

      // Vertical front zipper trim along both open vest edges
      const edgeZip = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.009, 0.42, 0.012)), silverStudMat);
      edgeZip.position.set(sx * 0.125, 0.09, 0.226);
      this.chest.add(edgeZip);
    }

    // Asymmetrical biker chest zipper & snap coin pocket on left vest panel (-X) matching IMG_3482.jpeg!
    const diagZip = new THREE.Mesh(zipGeo, silverStudMat);
    diagZip.position.set(-0.195, 0.205, 0.212);
    diagZip.rotation.z = 0.42;
    diagZip.rotation.y = -0.42;
    const coinPocket = new THREE.Mesh(pocketFlapGeo, leatherVestMat);
    coinPocket.position.set(-0.185, -0.025, 0.208);
    coinPocket.rotation.y = -0.4;
    const pocketSnap = new THREE.Mesh(studGeo, silverStudMat);
    pocketSnap.position.set(-0.185, -0.03, 0.218);
    pocketSnap.rotation.y = -0.4;
    this.chest.add(diagZip, coinPocket, pocketSnap);

    // Big Curved Dorsal Fin poking cleanly out through the back (-Z) of the leather vest!
    const dorsalShape = new THREE.Shape();
    dorsalShape.moveTo(0, 0);
    dorsalShape.quadraticCurveTo(0.16, 0.12, 0.32, 0.04);
    dorsalShape.quadraticCurveTo(0.22, -0.04, 0.18, -0.18);
    dorsalShape.lineTo(0, -0.18);
    dorsalShape.closePath();
    const dorsalGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(dorsalShape, {
        depth: 0.026,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.01,
        bevelSegments: 3,
      }),
    );
    dorsalGeo.center();
    this.dorsalFin = new THREE.Mesh(dorsalGeo, blueSkinMat);
    this.dorsalFin.rotation.y = -Math.PI / 2; // sweep backward toward -Z
    this.dorsalFin.position.set(0, 0.25, -0.32);
    this.dorsalFin.castShadow = cast;
    this.chest.add(this.dorsalFin);

    // ---- 3. THICK SHARK NECK WITH GILL SLITS + CONICAL SNOUT HEAD & FRIENDLY-COCKY GRIN ----
    this.head.position.set(0, 0.42, 0.02);
    this.chest.add(this.head);

    // Thick muscular steel-blue neck/skull base + pearl-white front throat arc!
    const headProfile = [
      new THREE.Vector2(0.185, -0.04),
      new THREE.Vector2(0.192, 0.06),
      new THREE.Vector2(0.178, 0.16),
      new THREE.Vector2(0.142, 0.25),
      new THREE.Vector2(0.065, 0.30),
    ];
    const headBaseGeo = this.trackGeo(new THREE.LatheGeometry(headProfile, 24));
    headBaseGeo.scale(1.02, 1.0, 1.08);
    const headBase = new THREE.Mesh(headBaseGeo, blueSkinMat);
    headBase.castShadow = cast;
    this.head.add(headBase);

    const throatWhiteGeo = this.trackGeo(new THREE.LatheGeometry(headProfile.slice(0, 3), 14, -0.56, 1.12));
    throatWhiteGeo.scale(1.025, 1.0, 1.09);
    this.head.add(new THREE.Mesh(throatWhiteGeo, pearlSkinMat));

    // Forward-projecting conical blue shark snout + pearl-white lower jaw/chin!
    const snoutTopGeo = this.trackGeo(new THREE.ConeGeometry(0.135, 0.24, 20));
    snoutTopGeo.rotateX(Math.PI / 2);
    snoutTopGeo.scale(1.05, 0.62, 1.0);
    const snoutTop = new THREE.Mesh(snoutTopGeo, blueSkinMat);
    snoutTop.position.set(0, 0.155, 0.175);
    snoutTop.rotation.x = 0.08;
    snoutTop.castShadow = cast;
    this.head.add(snoutTop);

    const jawWhiteGeo = this.trackGeo(new THREE.SphereGeometry(0.145, 20, 16));
    jawWhiteGeo.scale(1.04, 0.68, 1.16);
    const jawWhite = new THREE.Mesh(jawWhiteGeo, pearlSkinMat);
    jawWhite.position.set(0, 0.085, 0.095);
    this.head.add(jawWhite);

    // Wide friendly-cocky shark grin crease + clean subtle white tooth strip + nostrils!
    const grinCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.105, 0.105, 0.165),
      new THREE.Vector3(-0.055, 0.096, 0.228),
      new THREE.Vector3(0, 0.098, 0.246),
      new THREE.Vector3(0.055, 0.096, 0.228),
      new THREE.Vector3(0.105, 0.114, 0.165),
    ]);
    const grinLine = new THREE.Mesh(this.trackGeo(new THREE.TubeGeometry(grinCurve, 16, 0.0065, 6, false)), gillDarkMat);
    this.head.add(grinLine);

    const nostrilGeo = this.trackGeo(new THREE.SphereGeometry(0.011, 8, 8));
    for (const sx of [-1, 1]) {
      const nostril = new THREE.Mesh(nostrilGeo, gillDarkMat);
      nostril.position.set(sx * 0.048, 0.142, 0.245);
      this.head.add(nostril);

      // 3 Gill slits on each side of the thick neck!
      for (let gIdx = 0; gIdx < 3; gIdx++) {
        const gill = new THREE.Mesh(this.trackGeo(new THREE.CapsuleGeometry(0.0045, 0.058, 4, 6)), gillDarkMat);
        gill.position.set(sx * (0.178 - gIdx * 0.005), 0.065, 0.02 - gIdx * 0.026);
        gill.rotation.z = sx * 0.15;
        gill.rotation.x = 0.22;
        this.head.add(gill);
      }
    }

    // Confident eyes + blinking lids + heavy sculpted blue shark brow ridges!
    const eyeGeo = this.trackGeo(new THREE.SphereGeometry(0.028, 14, 12));
    eyeGeo.scale(0.95, 0.95, 0.68);
    const lidGeo = this.trackGeo(new THREE.SphereGeometry(0.0305, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54));
    lidGeo.scale(0.97, 0.97, 0.72);
    const browGeo = this.trackGeo(new THREE.CapsuleGeometry(0.016, 0.058, 5, 10));

    const makeEye = (sx: number): THREE.Mesh => {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(sx * 0.072, 0.188, 0.158);
      eye.rotation.y = sx * 0.34 - Math.PI / 2;
      this.head.add(eye);

      const lid = new THREE.Mesh(lidGeo, blueSkinMat);
      lid.position.set(sx * 0.072, 0.188, 0.159);
      lid.rotation.y = sx * 0.34;
      lid.rotation.x = -0.85;
      this.head.add(lid);

      const brow = new THREE.Mesh(browGeo, blueSkinMat);
      brow.position.set(sx * 0.068, 0.215, 0.168);
      brow.rotation.z = Math.PI / 2 + sx * 0.22;
      brow.rotation.y = sx * 0.32;
      this.head.add(brow);
      return lid;
    };
    this.lidL = makeEye(1);
    this.lidR = makeEye(-1);

    // ---- 4. MUSCULAR COUNTERSHADED ARMS + STUDDED WRISTBANDS + THICK HANDS ----
    const deltoidGeo = this.trackGeo(new THREE.SphereGeometry(0.105, 16, 14));
    deltoidGeo.scale(1.05, 1.08, 0.96);
    const bicepGeo = this.trackGeo(new THREE.CapsuleGeometry(0.086, 0.16, 6, 16));
    const forearmGeo = this.trackGeo(new THREE.CylinderGeometry(0.082, 0.062, 0.22, 16));
    const wristBandGeo = this.trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.046, 18));
    const spikeStudGeo = this.trackGeo(new THREE.ConeGeometry(0.011, 0.024, 8));
    const palmGeo = this.trackGeo(new THREE.BoxGeometry(0.084, 0.082, 0.046));
    const fingerGeo = this.trackGeo(new THREE.CapsuleGeometry(0.015, 0.036, 4, 8));

    const buildArm = (sx: number): ArmRig => {
      const shoulder = new THREE.Group();
      shoulder.position.set(sx * 0.31, 0.33, 0);
      this.chest.add(shoulder);

      const delt = new THREE.Mesh(deltoidGeo, blueSkinMat);
      delt.position.set(sx * 0.02, -0.02, 0);
      delt.castShadow = cast;

      const bicep = new THREE.Mesh(bicepGeo, limbSkinMat);
      bicep.position.set(sx * 0.025, -0.145, 0);
      bicep.rotation.y = sx > 0 ? 0 : Math.PI; // white countershading faces inward/front!
      bicep.castShadow = cast;
      shoulder.add(delt, bicep);

      const elbow = new THREE.Group();
      elbow.position.set(sx * 0.03, -0.255, 0);
      shoulder.add(elbow);

      const fore = new THREE.Mesh(forearmGeo, limbSkinMat);
      fore.position.y = -0.11;
      fore.rotation.y = -Math.PI / 2;
      fore.castShadow = cast;

      // Studded leather wristband with blunt kid-friendly silver studs!
      const band = new THREE.Mesh(wristBandGeo, leatherVestMat);
      band.position.y = -0.21;
      elbow.add(fore, band);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const spike = new THREE.Mesh(spikeStudGeo, silverStudMat);
        spike.position.set(Math.cos(a) * 0.076, -0.21, Math.sin(a) * 0.076);
        spike.rotation.z = -Math.cos(a) * (Math.PI / 2);
        spike.rotation.x = Math.sin(a) * (Math.PI / 2);
        elbow.add(spike);
      }

      const wrist = new THREE.Group();
      wrist.position.set(0, -0.24, 0);
      elbow.add(wrist);

      const palm = new THREE.Mesh(palmGeo, blueSkinMat);
      palm.position.set(0, -0.044, 0.004);
      wrist.add(palm);

      for (let f = 0; f < 4; f++) {
        const fx = (f - 1.5) * 0.0195;
        const finger = new THREE.Mesh(fingerGeo, blueSkinMat);
        finger.position.set(fx, -0.098, 0.006);
        wrist.add(finger);
      }
      const thumb = new THREE.Mesh(fingerGeo, pearlSkinMat);
      thumb.position.set(sx * -0.048, -0.056, 0.022);
      thumb.rotation.z = sx * 0.48;
      wrist.add(thumb);

      return { shoulder, elbow, wrist };
    };
    this.armL = buildArm(1);
    this.armR = buildArm(-1);

    // ---- 5. STOCKY CARGO PANTS LEGS + SIDE CARGO POCKETS + HEAVY COMBAT BOOTS ----
    const thighGeo = this.trackGeo(new THREE.CylinderGeometry(0.118, 0.104, 0.33, 18));
    const cargoPocketGeo = this.trackGeo(new THREE.BoxGeometry(0.042, 0.135, 0.118));
    const shinGeo = this.trackGeo(new THREE.CylinderGeometry(0.102, 0.088, 0.25, 16));
    const bootShaftGeo = this.trackGeo(new THREE.CylinderGeometry(0.084, 0.09, 0.14, 16));
    const bootFootGeo = this.trackGeo(new THREE.CapsuleGeometry(0.074, 0.13, 6, 14));
    bootFootGeo.rotateX(Math.PI / 2);
    bootFootGeo.scale(1.06, 0.74, 1.0);
    const bootSoleGeo = this.trackGeo(new THREE.BoxGeometry(0.156, 0.034, 0.265));
    const laceBarGeo = this.trackGeo(new THREE.BoxGeometry(0.068, 0.01, 0.016));

    const buildLeg = (sx: number): LegRig => {
      const hip = new THREE.Group();
      hip.position.set(sx * 0.132, -0.02, 0);
      this.hips.add(hip);

      const thigh = new THREE.Mesh(thighGeo, cargoPantsMat);
      thigh.position.y = -0.165;
      thigh.castShadow = cast;
      const pocket = new THREE.Mesh(cargoPocketGeo, cargoPantsMat);
      pocket.position.set(sx * 0.108, -0.175, 0);
      hip.add(thigh, pocket);

      const knee = new THREE.Group();
      knee.position.set(0, -0.33, 0);
      hip.add(knee);

      const shin = new THREE.Mesh(shinGeo, cargoPantsMat);
      shin.position.y = -0.125;
      shin.castShadow = cast;
      knee.add(shin);

      const ankle = new THREE.Group();
      ankle.position.set(0, -0.29, 0);
      knee.add(ankle);

      const shaft = new THREE.Mesh(bootShaftGeo, bootBlackMat);
      shaft.position.y = -0.03;
      shaft.castShadow = cast;
      const foot = new THREE.Mesh(bootFootGeo, bootBlackMat);
      foot.position.set(0, -0.086, 0.052);
      foot.castShadow = cast;
      const sole = new THREE.Mesh(bootSoleGeo, bootBlackMat);
      sole.position.set(0, -0.108, 0.05);
      ankle.add(shaft, foot, sole);

      for (let l = 0; l < 4; l++) {
        const lace = new THREE.Mesh(laceBarGeo, silverStudMat);
        lace.position.set(0, 0.015 - l * 0.024, 0.084 + l * 0.008);
        ankle.add(lace);
      }

      return { hip, knee, ankle };
    };
    this.legL = buildLeg(1);
    this.legR = buildLeg(-1);

    // ---- 6. 7-SEGMENT MUSCULAR SHARK TAIL + CRESCENT CAUDAL FIN ----
    const tailLens = [0.13, 0.13, 0.12, 0.115, 0.11, 0.10, 0.09];
    const tailRadii = [0.105, 0.092, 0.078, 0.065, 0.052, 0.042, 0.034];
    let tParent: THREE.Group = this.hips;
    for (let i = 0; i < tailLens.length; i++) {
      const tg = new THREE.Group();
      tg.position.set(0, i === 0 ? 0.01 : -tailLens[i - 1], i === 0 ? -0.15 : 0);
      tParent.add(tg);

      const len = tailLens[i];
      const rTop = tailRadii[i];
      const rBot = i < tailRadii.length - 1 ? tailRadii[i + 1] : 0.026;
      const segGeo = this.trackGeo(new THREE.CylinderGeometry(rBot, rTop, len + 0.025, 16));
      const segMesh = new THREE.Mesh(segGeo, limbSkinMat);
      segMesh.rotation.y = -Math.PI / 2; // white underside faces +Z/down, blue dorsal faces -Z/back!
      segMesh.position.y = -len * 0.5;
      segMesh.castShadow = cast;
      tg.add(segMesh);

      // Small pelvic/anal finlet on segment 3 matching IMG_3482.jpeg side view!
      if (i === 3) {
        const finletGeo = this.trackGeo(new THREE.ConeGeometry(0.032, 0.085, 8));
        finletGeo.scale(0.35, 1.0, 1.0);
        const finlet = new THREE.Mesh(finletGeo, pearlSkinMat);
        finlet.position.set(0, -0.05, 0.055);
        finlet.rotation.x = 2.2;
        tg.add(finlet);
      }

      // Sculpted asymmetrical crescent shark caudal fin on final segment!
      if (i === tailLens.length - 1) {
        const caudalShape = new THREE.Shape();
        caudalShape.moveTo(0, 0);
        // Swept tall upper lobe (-Z / dorsal side)
        caudalShape.quadraticCurveTo(-0.14, -0.08, -0.30, -0.26);
        caudalShape.quadraticCurveTo(-0.16, -0.22, -0.05, -0.12);
        // Crisp lower lobe (+Z / ventral side)
        caudalShape.quadraticCurveTo(0.08, -0.20, 0.19, -0.22);
        caudalShape.quadraticCurveTo(0.11, -0.08, 0, 0);
        const caudalGeo = this.trackGeo(
          new THREE.ExtrudeGeometry(caudalShape, {
            depth: 0.018,
            bevelEnabled: true,
            bevelThickness: 0.008,
            bevelSize: 0.008,
            bevelSegments: 2,
          }),
        );
        caudalGeo.translate(0, 0, -0.009);
        const caudal = new THREE.Mesh(caudalGeo, blueSkinMat);
        caudal.rotation.y = Math.PI / 2; // align fin plane with YZ so lateral Z-swish slices cleanly!
        caudal.position.set(0, -len + 0.02, 0);
        caudal.castShadow = cast;
        tg.add(caudal);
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
   * Powerful ocean swimming mode: pitches smoothly into prone freestyle + lateral 7-segment shark tail drive,
   * with streamlined dolphin breach arc when `leapY > 0.05`. Zero per-frame heap allocations.
   */
  updateSwim(dt: number, speed: number, leapY = 0): void {
    const clampedDt = Math.min(0.05, Math.max(0, dt));
    const ks = 1 - Math.exp(-10 * clampedDt);
    this.swimBlend += (1 - this.swimBlend) * ks;
    const leapTarget = leapY > 0.05 ? Math.min(1, leapY / 0.8) : 0;
    this.leapBlend += (leapTarget - this.leapBlend) * (1 - Math.exp(-12 * clampedDt));

    this.idleTime += clampedDt;
    const rate = 3.8 + Math.min(14, speed) * 0.55;
    this.swimPhase += clampedDt * rate;
    this.applyPose();
  }

  /**
   * Upright standing idle on beach pier / Alun-Alun / Ruang Latihan:
   * breathing, contrapposto weight shift, friendly tough-guy arm flex, blinking, and tail sway.
   */
  updateIdle(dt: number): void {
    const clampedDt = Math.min(0.05, Math.max(0, dt));
    const ks = 1 - Math.exp(-10 * clampedDt);
    this.swimBlend += (0 - this.swimBlend) * ks;
    this.leapBlend += (0 - this.leapBlend) * ks;
    this.idleTime += clampedDt;
    this.applyPose();
  }

  private applyPose(): void {
    const sb = this.swimBlend;
    const lb = this.leapBlend;
    const ib = 1 - sb;
    const t = this.idleTime;
    const sp = this.swimPhase;

    // Periodic friendly bicep-flex / shoulder-roll cycle when standing idle!
    const flexRaw = Math.sin(t * 0.62 - 0.5);
    const flexPose = ib * Math.max(0, Math.min(1, (flexRaw - 0.3) * 2.5));

    // ---- Whole-body upright <-> prone ocean-swimmer transition ----
    // When poseRoot pitches +85 deg around X, hips (0, 0.76, 0) naturally move to y ~ +0.06, z ~ +0.76!
    // Setting poseRoot.y = +0.26 * sb keeps Hiu Biru's muscular back, crawl arms, & dorsal fin right above the ocean waves!
    const idleShiftX = Math.sin(t * 1.1) * 0.025 * ib;
    const swimBobY = Math.sin(sp * 2) * 0.04 * sb * (1 - lb);
    this.poseRoot.position.set(idleShiftX, (0.26 + swimBobY) * sb, -0.95 * sb);
    const swimPitch = (Math.PI * 0.47) - lb * 0.28;
    this.poseRoot.rotation.x = swimPitch * sb;

    // ---- Hips, Waist & Chest roll + breathing ----
    const swimRoll = Math.sin(sp) * 0.22 * sb * (1 - lb * 0.6);
    this.hips.position.y = 0.76;
    this.hips.rotation.y = swimRoll * 0.6 + Math.sin(t * 0.85) * 0.04 * ib;
    this.hips.rotation.z = -idleShiftX * 1.1;

    this.waist.rotation.y = swimRoll * 0.4;
    this.waist.rotation.x = Math.sin(t * 2.3) * 0.018 * ib;

    const breath = 1 + Math.sin(t * 2.3 + sp * 0.4) * (0.022 * ib + 0.028 * sb) + flexPose * 0.03;
    this.chest.scale.set(breath, 1 + (breath - 1) * 0.4, breath);
    this.chest.rotation.y = swimRoll * 0.8 - Math.sin(t * 0.85) * 0.04 * ib;
    this.chest.rotation.x = -0.05 * flexPose;

    // Subtle secondary sway on the big dorsal fin!
    this.dorsalFin.rotation.z = Math.sin(sp * 1.6 + t * 2.0) * (0.04 * ib + 0.09 * sb);

    // ---- Head look-ahead in swim & friendly nod in idle + blinking ----
    const idleYaw = Math.sin(t * 0.78) * 0.20 * ib;
    this.head.rotation.x = -0.68 * sb + lb * 0.18 + Math.sin(t * 1.5) * 0.04 * ib;
    this.head.rotation.y = idleYaw - swimRoll * 0.45;
    this.head.rotation.z = Math.sin(t * 1.0) * 0.035 * ib;

    const blinkCycle = t % 3.7;
    const blink = blinkCycle < 0.14 ? Math.sin((blinkCycle / 0.14) * Math.PI) : 0;
    const lidRot = -0.85 + blink * 0.92;
    this.lidL.rotation.x = lidRot;
    this.lidR.rotation.x = lidRot;

    // ---- Muscular Arms: freestyle front-crawl in water, superhero reach on dolphin leap, tough-friendly outward A-pose idle ----
    const crawlWeight = sb * (1 - lb);
    const leapWeight = sb * lb;

    const strokeL = sp % (Math.PI * 2);
    const strokeR = (sp + Math.PI) % (Math.PI * 2);
    const recovL = Math.max(0, Math.sin(strokeL)); // >0 during above-water recovery (0..PI)
    const recovR = Math.max(0, Math.sin(strokeR));

    const idleArmX_L = Math.sin(t * 1.4) * 0.06 * (1 - flexPose) - 0.55 * flexPose;
    const idleArmX_R = -Math.sin(t * 1.4) * 0.06 * (1 - flexPose) - 0.55 * flexPose;
    // Positive rotZ flares +X left arm outward; negative rotZ flares -X right arm outward!
    const idleArmZ_L = 0.24 + 0.42 * flexPose;
    const idleArmZ_R = -0.24 - 0.42 * flexPose;
    const idleElb_L = -0.32 - 1.38 * flexPose;
    const idleElb_R = -0.32 - 1.38 * flexPose;

    this.armL.shoulder.rotation.x = strokeL * crawlWeight + Math.PI * 0.95 * leapWeight + idleArmX_L * ib;
    this.armL.shoulder.rotation.z = (0.28 + recovL * 0.35) * crawlWeight + 0.18 * leapWeight + idleArmZ_L * ib;
    this.armL.elbow.rotation.x = (-0.35 - recovL * 0.65) * crawlWeight - 0.2 * leapWeight + idleElb_L * ib;

    this.armR.shoulder.rotation.x = strokeR * crawlWeight + Math.PI * 0.95 * leapWeight + idleArmX_R * ib;
    this.armR.shoulder.rotation.z = (-0.28 - recovR * 0.35) * crawlWeight - 0.18 * leapWeight + idleArmZ_R * ib;
    this.armR.elbow.rotation.x = (-0.35 - recovR * 0.65) * crawlWeight - 0.2 * leapWeight + idleElb_R * ib;

    // ---- Cargo-Booted Legs: flutter kick in swim, grounded contrapposto in idle ----
    const kickL = Math.sin(sp * 2) * 0.32 * sb;
    const kickR = -kickL;
    const idleKneeL = Math.max(0, idleShiftX * 1.6) * ib;
    const idleKneeR = Math.max(0, -idleShiftX * 1.6) * ib;

    this.legL.hip.rotation.x = kickL - idleKneeL * 0.4;
    this.legL.hip.rotation.z = 0.05 * ib;
    this.legL.knee.rotation.x = Math.max(0, -kickL * 0.8) + idleKneeL;
    this.legL.ankle.rotation.x = 0.55 * sb - idleKneeL * 0.4;

    this.legR.hip.rotation.x = kickR - idleKneeR * 0.4;
    this.legR.hip.rotation.z = -0.05 * ib;
    this.legR.knee.rotation.x = Math.max(0, -kickR * 0.8) + idleKneeR;
    this.legR.ankle.rotation.x = 0.55 * sb - idleKneeR * 0.4;

    // ---- 7-Segment Shark Tail: grounded curved sway in idle, powerful lateral propulsion wave in swim! ----
    const tailFreq = 2.0 * ib + 7.5 * sb;
    const tailPhase = t * tailFreq + sp * 0.9;
    // In standing idle, curve backward (+0.62 rad at base) so the tail sweeps behind boots without digging into floor;
    // in prone swim, straighten along the body (+0.12 rad) so it drives straight behind like a torpedo!
    for (let i = 0; i < this.tailSegs.length; i++) {
      const tg = this.tailSegs[i];
      const u = i / (this.tailSegs.length - 1);
      const wave = Math.sin(tailPhase - i * 0.56);
      const standCurve = i === 0 ? 0.58 : i >= 4 ? -0.06 : 0.05;
      const swimCurve = i === 0 ? 0.10 : 0.0;
      tg.rotation.x = standCurve * ib + swimCurve * sb;
      tg.rotation.z = wave * (0.07 + u * 0.14) * (ib * 0.85 + sb * 1.65);
      tg.rotation.y = wave * (0.05 + u * 0.12) * (ib * 0.7 + sb * 1.4);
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
