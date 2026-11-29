import * as THREE from 'three';

/** Deterministic pseudo-random for consistent painted fur & spot patterns. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Generates a rich painted 512x512 cheetah fur albedo texture + matching fur bump map.
 * Soft directional brush strokes, golden-to-cream ventral gradient, and organic cheetah spots.
 */
function makeCheetahFurTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const col = document.createElement('canvas');
  col.width = size;
  col.height = size;
  const g = col.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bg = bump.getContext('2d')!;

  // Rich golden savanna coat gradient (warmer tawny on top, creamy belly toward edges).
  const grad = g.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0.0, '#e59a28');
  grad.addColorStop(0.28, '#f4b942');
  grad.addColorStop(0.65, '#f2b138');
  grad.addColorStop(0.88, '#fae09e');
  grad.addColorStop(1.0, '#fff2d1');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);

  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, size, size);

  const rnd = seeded(202604);

  // Fine directional fur strokes (both color variation & bump depth).
  for (let i = 0; i < 3600; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const len = 7 + rnd() * 14;
    const light = rnd() > 0.5;
    g.strokeStyle = light ? 'rgba(255, 240, 195, 0.16)' : 'rgba(155, 86, 16, 0.14)';
    g.lineWidth = 1.2 + rnd() * 1.4;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rnd() - 0.5) * 4, y + len);
    g.stroke();

    bg.strokeStyle = light ? 'rgba(215, 215, 215, 0.25)' : 'rgba(45, 45, 45, 0.22)';
    bg.lineWidth = 1.3;
    bg.beginPath();
    bg.moveTo(x, y);
    bg.lineTo(x + (rnd() - 0.5) * 3, y + len);
    bg.stroke();
  }

  // Organic cheetah spots (soft-edged dark espresso ovals, sparser near cream belly).
  for (let i = 0; i < 150; i++) {
    const x = rnd() * size;
    const y = rnd() * (size * 0.82);
    const rx = 6 + rnd() * 9;
    const ry = rx * (0.7 + rnd() * 0.48);
    const rot = (rnd() - 0.5) * 1.2;

    // Soft fur-feathered outer halo + rich dark core.
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    const sg = g.createRadialGradient(0, 0, rx * 0.2, 0, 0, rx);
    sg.addColorStop(0, 'rgba(38, 23, 14, 0.94)');
    sg.addColorStop(0.68, 'rgba(48, 29, 16, 0.88)');
    sg.addColorStop(1, 'rgba(140, 82, 24, 0)');
    g.fillStyle = sg;
    g.scale(1, ry / rx);
    g.beginPath();
    g.arc(0, 0, rx, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const bumpTex = new THREE.CanvasTexture(bump);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.anisotropy = 4;

  return { map, bump: bumpTex };
}

/** Painted glossy Pixar-style golden-amber feline iris texture with catchlights. */
function makeEyeTexture(): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const g = c.getContext('2d')!;

  // Warm off-white sclera.
  const sc = g.createRadialGradient(s / 2, s / 2, s * 0.28, s / 2, s / 2, s * 0.5);
  sc.addColorStop(0, '#ffffff');
  sc.addColorStop(0.82, '#fff8ea');
  sc.addColorStop(1, '#e6d3b3');
  g.fillStyle = sc;
  g.fillRect(0, 0, s, s);

  // Expressive honey-amber iris with limbal ring.
  const cx = s * 0.5;
  const cy = s * 0.5;
  const ir = s * 0.34;
  const ig = g.createRadialGradient(cx, cy - ir * 0.12, ir * 0.18, cx, cy, ir);
  ig.addColorStop(0, '#ffdf73');
  ig.addColorStop(0.45, '#e88b19');
  ig.addColorStop(0.84, '#8c4308');
  ig.addColorStop(1, '#2a1406');
  g.fillStyle = ig;
  g.beginPath();
  g.arc(cx, cy, ir, 0, Math.PI * 2);
  g.fill();

  // Deep glossy pupil.
  g.fillStyle = '#140c08';
  g.beginPath();
  g.arc(cx, cy, ir * 0.52, 0, Math.PI * 2);
  g.fill();

  // Dual crisp specular catchlights (big upper-left + tiny lower-right).
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(cx - ir * 0.28, cy - ir * 0.28, ir * 0.22, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(cx + ir * 0.24, cy + ir * 0.22, ir * 0.1, 0, Math.PI * 2);
  g.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Sculpted, Pixar-style 3D Cheetah Cepat with painted PBR fur & rosette textures,
 * lofted athletic feline body, 2-segment articulated limbs with knees & sculpted paws,
 * curved tear-stripe cat face with amber eyes, red racing scarf, and gold-rimmed aviator goggles.
 * Local forward is +Z (so `rotation.y = Math.PI` faces -Z, matching Player.facing).
 */
export class CheetahModel {
  readonly root = new THREE.Group();
  private readonly pelvis = new THREE.Group();
  private readonly chest = new THREE.Group();
  private readonly neck = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly tail = new THREE.Group();
  private readonly ribbonL = new THREE.Mesh();
  private readonly ribbonR = new THREE.Mesh();
  private readonly legs: {
    fl: { hip: THREE.Group; knee: THREE.Group };
    fr: { hip: THREE.Group; knee: THREE.Group };
    bl: { hip: THREE.Group; knee: THREE.Group };
    br: { hip: THREE.Group; knee: THREE.Group };
  };
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mats: THREE.Material[] = [];
  private readonly texs: THREE.Texture[] = [];
  private phase = 0;

  constructor(scale = 1) {
    this.root.scale.setScalar(scale);

    const { map: furMap, bump: furBump } = makeCheetahFurTextures();
    const eyeMap = makeEyeTexture();
    this.texs.push(furMap, furBump, eyeMap);

    const furMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: furMap,
        bumpMap: furBump,
        bumpScale: 0.032,
        roughness: 0.72,
        metalness: 0.02,
      }),
    );
    const creamFur = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff1d0,
        bumpMap: furBump,
        bumpScale: 0.02,
        roughness: 0.76,
        metalness: 0.01,
      }),
    );
    const darkFur = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 0.68, metalness: 0.04 }));
    const innerEarMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf7b99a, roughness: 0.72 }));
    const noseMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x3b2219, roughness: 0.25, metalness: 0.1 }));
    const scarfMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.45, metalness: 0.06 }));
    const goldMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.28, metalness: 0.55 }));
    const lensMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0c4a6e,
        emissiveIntensity: 0.35,
        roughness: 0.12,
        metalness: 0.35,
      }),
    );
    const eyeMat = this.trackMat(new THREE.MeshStandardMaterial({ map: eyeMap, roughness: 0.15, metalness: 0.05 }));

    // ---- Pelvis & Sculpted Athletic Torso (LatheGeometry with deep chest & sleek tucked waist) ----
    this.pelvis.position.set(0, 0.78, 0);
    this.root.add(this.pelvis);

    const torsoPts: THREE.Vector2[] = [
      new THREE.Vector2(0.001, -0.62),
      new THREE.Vector2(0.18, -0.56),
      new THREE.Vector2(0.28, -0.36), // muscular haunches
      new THREE.Vector2(0.22, -0.05), // sleek tucked cheetah waist
      new THREE.Vector2(0.29, 0.28), // deep athletic ribcage
      new THREE.Vector2(0.31, 0.46), // rounded chest
      new THREE.Vector2(0.19, 0.62),
      new THREE.Vector2(0.001, 0.67),
    ];
    const torsoGeo = this.trackGeo(new THREE.LatheGeometry(torsoPts, 20));
    torsoGeo.rotateX(Math.PI / 2);
    const torso = new THREE.Mesh(torsoGeo, furMat);
    torso.scale.set(0.92, 1.04, 1.0);
    this.pelvis.add(torso);

    // Soft cream chest & underbelly contour.
    const bellyGeo = this.trackGeo(new THREE.SphereGeometry(0.25, 16, 12));
    const belly = new THREE.Mesh(bellyGeo, creamFur);
    belly.scale.set(0.84, 0.78, 2.15);
    belly.position.set(0, -0.11, 0.08);
    this.pelvis.add(belly);

    // Front chest group for subtle gallop spine flexion.
    this.chest.position.set(0, 0.06, 0.32);
    this.pelvis.add(this.chest);

    const chestTuft = this.mesh(new THREE.SphereGeometry(0.24, 14, 12), creamFur);
    chestTuft.scale.set(0.95, 1.02, 0.9);
    chestTuft.position.set(0, -0.04, 0.2);
    this.chest.add(chestTuft);

    // Sporty crimson racing bandana + golden lightning medallion around neck base.
    const bandana = this.mesh(new THREE.TorusGeometry(0.23, 0.058, 10, 22), scarfMat);
    bandana.rotation.x = Math.PI * 0.38;
    bandana.position.set(0, 0.14, 0.18);
    this.chest.add(bandana);

    const bandanaKnot = this.mesh(new THREE.ConeGeometry(0.14, 0.22, 8), scarfMat);
    bandanaKnot.rotation.x = Math.PI * 0.75;
    bandanaKnot.position.set(0, -0.02, 0.36);
    this.chest.add(bandanaKnot);

    const medal = this.mesh(new THREE.OctahedronGeometry(0.065, 0), goldMat);
    medal.position.set(0, 0.03, 0.42);
    medal.scale.set(0.95, 1.2, 0.45);
    this.chest.add(medal);

    // Fluttering curved scarf ribbons behind the neck.
    const ribCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.03, -0.16),
      new THREE.Vector3(0, -0.02, -0.34),
      new THREE.Vector3(0, 0.02, -0.5),
    ]);
    const ribGeo = this.trackGeo(new THREE.TubeGeometry(ribCurve, 10, 0.028, 6, false));
    ribGeo.scale(1.6, 0.45, 1);
    this.ribbonL.geometry = ribGeo;
    this.ribbonL.material = scarfMat;
    this.ribbonL.position.set(-0.07, 0.22, 0.02);
    this.ribbonR.geometry = ribGeo;
    this.ribbonR.material = goldMat;
    this.ribbonR.position.set(0.07, 0.2, 0.02);
    this.chest.add(this.ribbonL, this.ribbonR);

    // ---- Tapered Sculpted Neck & Expressive Pixar Cat Head ----
    this.neck.position.set(0, 0.18, 0.2);
    this.chest.add(this.neck);

    const neckGeo = this.trackGeo(new THREE.CylinderGeometry(0.145, 0.21, 0.34, 14));
    const neckMesh = new THREE.Mesh(neckGeo, furMat);
    neckMesh.position.set(0, 0.1, 0.04);
    neckMesh.rotation.x = 0.24;
    this.neck.add(neckMesh);

    this.head.position.set(0, 0.27, 0.14);
    this.neck.add(this.head);

    // Sculpted rounded cranium + fluffy cheeks + snout bridge + chin.
    const cranium = this.mesh(new THREE.SphereGeometry(0.245, 18, 16), furMat);
    cranium.scale.set(1.06, 0.96, 1.08);
    this.head.add(cranium);

    const brow = this.mesh(new THREE.SphereGeometry(0.18, 14, 10), furMat);
    brow.scale.set(1.18, 0.52, 0.72);
    brow.position.set(0, 0.11, 0.13);
    this.head.add(brow);

    const snoutBridge = this.mesh(new THREE.CapsuleGeometry(0.068, 0.08, 8, 12), furMat);
    snoutBridge.rotation.x = Math.PI / 2 + 0.18;
    snoutBridge.position.set(0, -0.015, 0.165);
    this.head.add(snoutBridge);

    // Puffed friendly cream whisker pads (left & right cheeks) + lower chin.
    const cheekGeo = this.trackGeo(new THREE.SphereGeometry(0.088, 12, 10));
    for (const sx of [-1, 1]) {
      const ch = new THREE.Mesh(cheekGeo, creamFur);
      ch.position.set(sx * 0.078, -0.072, 0.21);
      ch.scale.set(1.08, 0.82, 0.9);
      this.head.add(ch);

      // Soft cheek fur tuft on outer side of face.
      const tuft = new THREE.Mesh(cheekGeo, furMat);
      tuft.position.set(sx * 0.22, -0.04, 0.04);
      tuft.scale.set(0.65, 0.82, 0.72);
      this.head.add(tuft);
    }
    const chin = this.mesh(new THREE.SphereGeometry(0.068, 10, 8), creamFur);
    chin.position.set(0, -0.125, 0.2);
    chin.scale.set(1.05, 0.62, 0.85);
    this.head.add(chin);

    // Glossy cat nose clearly sculpted on the tip of the snout!
    const nose = this.mesh(new THREE.SphereGeometry(0.056, 12, 10), noseMat);
    nose.position.set(0, -0.025, 0.285);
    nose.scale.set(1.28, 0.82, 0.85);
    this.head.add(nose);

    // Glossy painted amber eyes + signature contoured cheetah tear-stripes + velvet rounded ears.
    const eyeGeo = this.trackGeo(new THREE.SphereGeometry(0.068, 16, 14));
    eyeGeo.rotateY(-Math.PI / 2); // face UV center toward +Z
    const earGeo = this.trackGeo(new THREE.SphereGeometry(0.085, 12, 10));
    const earInGeo = this.trackGeo(new THREE.SphereGeometry(0.054, 10, 8));

    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(sx * 0.105, 0.045, 0.2);
      eye.rotation.y = sx * 0.26;
      this.head.add(eye);

      // Sleek curved tear-stripe tube hugging the face from inner eye corner down to mouth.
      const tearCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.065, 0.018, 0.245),
        new THREE.Vector3(sx * 0.088, -0.032, 0.275),
        new THREE.Vector3(sx * 0.095, -0.088, 0.268),
      ]);
      const tearGeo = this.trackGeo(new THREE.TubeGeometry(tearCurve, 8, 0.015, 6, false));
      this.head.add(new THREE.Mesh(tearGeo, darkFur));

      // Rounded velvet cheetah ear (dark outer rim + golden coat + peach inner hollow).
      const earGroup = new THREE.Group();
      earGroup.position.set(sx * 0.175, 0.2, -0.02);
      earGroup.rotation.z = -sx * 0.22;
      earGroup.rotation.y = sx * 0.2;
      const eBack = new THREE.Mesh(earGeo, darkFur);
      eBack.scale.set(0.9, 1.08, 0.42);
      eBack.position.z = -0.018;
      const eFront = new THREE.Mesh(earGeo, furMat);
      eFront.scale.set(0.86, 1.04, 0.42);
      const eIn = new THREE.Mesh(earInGeo, innerEarMat);
      eIn.scale.set(0.8, 0.9, 0.35);
      eIn.position.set(0, -0.008, 0.024);
      earGroup.add(eBack, eFront, eIn);
      this.head.add(earGroup);
    }

    // Sleek racing aviator goggles perched on forehead (red strap + gold rims + glossy cyan lenses).
    const strap = this.mesh(new THREE.TorusGeometry(0.235, 0.032, 8, 22), scarfMat);
    strap.rotation.x = Math.PI / 2 - 0.22;
    strap.position.set(0, 0.12, 0.01);
    this.head.add(strap);

    const rimGeo = this.trackGeo(new THREE.TorusGeometry(0.068, 0.016, 8, 16));
    const lensGeo = this.trackGeo(new THREE.SphereGeometry(0.064, 12, 10));
    for (const sx of [-1, 1]) {
      const gog = new THREE.Group();
      gog.position.set(sx * 0.088, 0.16, 0.205);
      gog.rotation.x = -0.28;
      gog.rotation.y = sx * 0.24;
      const rim = new THREE.Mesh(rimGeo, goldMat);
      const lens = new THREE.Mesh(lensGeo, lensMat);
      lens.scale.set(1, 1, 0.42);
      gog.add(rim, lens);
      this.head.add(gog);
    }

    // ---- 4 Fully 2-Segment Articulated Feline Legs (Hip/Shoulder -> Knee/Elbow -> Sculpted Paw) ----
    const makeLimb = (x: number, y: number, z: number, isFront: boolean): { hip: THREE.Group; knee: THREE.Group } => {
      const hip = new THREE.Group();
      hip.position.set(x, y, z);

      // Muscular upper leg (shoulder / haunch).
      const upperLen = isFront ? 0.34 : 0.36;
      const upper = this.mesh(new THREE.CapsuleGeometry(isFront ? 0.085 : 0.105, upperLen, 8, 12), furMat);
      upper.position.set(0, -upperLen * 0.48, isFront ? 0 : -0.02);
      upper.scale.set(0.92, 1, isFront ? 1.05 : 1.22);
      hip.add(upper);

      // Lower shin / forearm pivot at knee/elbow.
      const knee = new THREE.Group();
      knee.position.set(0, -upperLen, 0);
      hip.add(knee);

      const lowerLen = 0.32;
      const lower = this.mesh(new THREE.CapsuleGeometry(0.058, lowerLen, 6, 10), furMat);
      lower.position.set(0, -lowerLen * 0.48, 0.01);
      knee.add(lower);

      // Sculpted paw with 3 little toe bumps.
      const paw = this.mesh(new THREE.SphereGeometry(0.075, 10, 8), creamFur);
      paw.scale.set(1.05, 0.58, 1.38);
      paw.position.set(0, -lowerLen - 0.03, 0.055);
      knee.add(paw);

      const toeGeo = this.trackGeo(new THREE.SphereGeometry(0.028, 6, 6));
      for (const tx of [-0.042, 0, 0.042]) {
        const toe = new THREE.Mesh(toeGeo, creamFur);
        toe.position.set(tx, -lowerLen - 0.04, 0.125);
        knee.add(toe);
      }

      if (isFront) this.chest.add(hip);
      else this.pelvis.add(hip);
      return { hip, knee };
    };

    this.legs = {
      fl: makeLimb(-0.19, -0.08, 0.08, true),
      fr: makeLimb(0.19, -0.08, 0.08, true),
      bl: makeLimb(-0.2, -0.04, -0.36, false),
      br: makeLimb(0.2, -0.04, -0.36, false),
    };

    // ---- Flowing S-Curve Spotted Cheetah Tail with Dark Rings & Cream Tip ----
    this.tail.position.set(0, 0.06, -0.56);
    this.pelvis.add(this.tail);

    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.04, -0.24),
      new THREE.Vector3(0, 0.05, -0.52),
      new THREE.Vector3(0, 0.18, -0.76),
    ]);
    const tailGeo = this.trackGeo(new THREE.TubeGeometry(tailCurve, 16, 0.048, 10, false));
    this.tail.add(new THREE.Mesh(tailGeo, furMat));

    const ringGeo = this.trackGeo(new THREE.TorusGeometry(0.05, 0.015, 6, 12));
    for (const t of [0.38, 0.56, 0.74]) {
      const pt = tailCurve.getPoint(t);
      const rg = new THREE.Mesh(ringGeo, darkFur);
      rg.position.copy(pt);
      this.tail.add(rg);
    }
    const tailTip = this.mesh(new THREE.SphereGeometry(0.065, 10, 8), creamFur);
    tailTip.position.copy(tailCurve.getPoint(1));
    tailTip.scale.set(0.92, 0.92, 1.35);
    this.tail.add(tailTip);

    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.mats.push(m);
    return m;
  }

  private mesh(geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
    this.geos.push(geo);
    return new THREE.Mesh(geo, mat);
  }

  /** Athletic 2-segment feline gallop with spine flexion & knee bend. Zero allocations. */
  updateRun(dt: number, speed: number, jumpY = 0): void {
    const rate = Math.max(4.5, speed * 1.15);
    this.phase += dt * rate;
    const c = Math.cos(this.phase);
    const air = jumpY > 0.06;

    // Front limbs reach forward together while hind limbs drive powerfully back.
    const f1 = Math.sin(this.phase);
    const f2 = Math.sin(this.phase + 0.38);
    this.legs.fl.hip.rotation.x = air ? -0.82 : f1 * 0.88;
    this.legs.fl.knee.rotation.x = air ? 0.55 : Math.max(0, -f1) * 0.95;
    this.legs.fr.hip.rotation.x = air ? -0.68 : f2 * 0.88;
    this.legs.fr.knee.rotation.x = air ? 0.45 : Math.max(0, -f2) * 0.95;

    const b1 = Math.sin(this.phase + Math.PI);
    const b2 = Math.sin(this.phase + Math.PI + 0.35);
    this.legs.bl.hip.rotation.x = air ? 0.78 : b1 * 0.92;
    this.legs.bl.knee.rotation.x = air ? -0.45 : -Math.max(0, b1) * 0.82;
    this.legs.br.hip.rotation.x = air ? 0.65 : b2 * 0.92;
    this.legs.br.knee.rotation.x = air ? -0.35 : -Math.max(0, b2) * 0.82;

    // Spine flexion + bounding height.
    this.pelvis.position.y = 0.78 + (air ? 0.06 : Math.abs(c) * 0.14);
    this.pelvis.rotation.x = air ? -0.18 : c * 0.15;
    this.chest.rotation.x = -this.pelvis.rotation.x * 0.55;
    this.neck.rotation.x = -this.pelvis.rotation.x * 0.45;
    this.head.rotation.y = Math.sin(this.phase * 0.5) * 0.07;

    // Balancing S-tail & streaming scarf ribbons.
    this.tail.rotation.x = -0.06 + c * 0.22;
    this.tail.rotation.y = Math.sin(this.phase * 0.7) * 0.24;
    this.ribbonL.rotation.y = 0.22 + Math.sin(this.phase * 1.9) * 0.26;
    this.ribbonR.rotation.y = -0.22 + Math.cos(this.phase * 2.0) * 0.26;
  }

  /** Friendly energetic idle animation for Savana hub, Kota portal, and Ruang Latihan. */
  updateIdle(dt: number): void {
    this.phase += dt * 3.2;
    const b = Math.sin(this.phase);
    this.pelvis.position.y = 0.78 + Math.max(0, b) * 0.06;
    this.pelvis.rotation.x = Math.sin(this.phase * 0.5) * 0.04;
    this.chest.rotation.x = 0;
    this.neck.rotation.x = Math.sin(this.phase * 0.8) * 0.05;
    this.head.rotation.y = Math.sin(this.phase * 0.7) * 0.24;
    this.head.rotation.x = -0.04 + Math.sin(this.phase) * 0.05;

    // Playful paw tap!
    this.legs.fl.hip.rotation.x = Math.max(0, b) * -0.55;
    this.legs.fl.knee.rotation.x = Math.max(0, b) * 0.65;
    this.legs.fr.hip.rotation.x = 0;
    this.legs.fr.knee.rotation.x = 0;
    this.legs.bl.hip.rotation.x = 0;
    this.legs.bl.knee.rotation.x = 0;
    this.legs.br.hip.rotation.x = 0;
    this.legs.br.knee.rotation.x = 0;

    this.tail.rotation.y = Math.sin(this.phase * 1.4) * 0.42;
    this.tail.rotation.x = 0.08;
    this.ribbonL.rotation.y = 0.16 + Math.sin(this.phase * 1.3) * 0.14;
    this.ribbonR.rotation.y = -0.16 + Math.cos(this.phase * 1.2) * 0.14;
  }

  dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    for (const t of this.texs) t.dispose();
  }
}
