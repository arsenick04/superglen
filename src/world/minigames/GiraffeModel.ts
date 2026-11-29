import * as THREE from 'three';

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Generates a 512x512 painted reticulated giraffe coat texture (golden-cream net +
 * organic polygonal caramel-chestnut patches + fine directional fur strokes) and bump map.
 */
function makeGiraffeFurTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const s = 512;
  const col = document.createElement('canvas');
  col.width = s;
  col.height = s;
  const g = col.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = s;
  bump.height = s;
  const bg = bump.getContext('2d')!;

  // Warm sunny golden-cream base coat.
  const base = g.createLinearGradient(0, 0, 0, s);
  base.addColorStop(0.0, '#fae08c');
  base.addColorStop(0.65, '#f7d472');
  base.addColorStop(1.0, '#fff2cc');
  g.fillStyle = base;
  g.fillRect(0, 0, s, s);

  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, s, s);

  const rnd = seeded(60612);

  // Authentic reticulated giraffe polygonal patches (Voronoi-like jittered grid).
  const cols = 8;
  const rows = 8;
  const cellW = s / cols;
  const cellH = s / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = (c + 0.25 + rnd() * 0.5) * cellW;
      const cy = (r + 0.25 + rnd() * 0.5) * cellH;
      const rad = cellW * (0.34 + rnd() * 0.14);
      const sides = 5 + Math.floor(rnd() * 3);

      g.save();
      g.translate(cx, cy);
      g.rotate(rnd() * Math.PI);
      const pg = g.createRadialGradient(0, 0, rad * 0.15, 0, 0, rad);
      pg.addColorStop(0, '#9a4712');
      pg.addColorStop(0.75, '#b65b1c');
      pg.addColorStop(1, 'rgba(182, 91, 28, 0.72)');
      g.fillStyle = pg;
      g.beginPath();
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2;
        const rr = rad * (0.8 + rnd() * 0.32);
        const px = Math.cos(a) * rr;
        const py = Math.sin(a) * rr;
        if (k === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.fill();
      g.restore();
    }
  }

  // Fine velvety fur brush strokes over the entire coat.
  for (let i = 0; i < 3200; i++) {
    const x = rnd() * s;
    const y = rnd() * s;
    const len = 6 + rnd() * 12;
    const light = rnd() > 0.5;
    g.strokeStyle = light ? 'rgba(255, 245, 210, 0.14)' : 'rgba(110, 48, 12, 0.12)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rnd() - 0.5) * 3, y + len);
    g.stroke();

    bg.strokeStyle = light ? 'rgba(210,210,210,0.22)' : 'rgba(50,50,50,0.22)';
    bg.lineWidth = 1.2;
    bg.beginPath();
    bg.moveTo(x, y);
    bg.lineTo(x + (rnd() - 0.5) * 2.5, y + len);
    bg.stroke();
  }

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const bumpTex = new THREE.CanvasTexture(bump);
  bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.anisotropy = 4;

  return { map, bump: bumpTex };
}

/** Expressive glossy warm-brown Pixar giraffe eye texture with specular catchlights. */
function makeGiraffeEyeTexture(): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const g = c.getContext('2d')!;

  const sc = g.createRadialGradient(s / 2, s / 2, s * 0.25, s / 2, s / 2, s * 0.5);
  sc.addColorStop(0, '#ffffff');
  sc.addColorStop(0.84, '#fff8ee');
  sc.addColorStop(1, '#e4d3bc');
  g.fillStyle = sc;
  g.fillRect(0, 0, s, s);

  const cx = s * 0.5;
  const cy = s * 0.5;
  const ir = s * 0.35;
  const ig = g.createRadialGradient(cx, cy - ir * 0.1, ir * 0.15, cx, cy, ir);
  ig.addColorStop(0, '#c97b36');
  ig.addColorStop(0.45, '#7c3f14');
  ig.addColorStop(0.86, '#3c1c07');
  ig.addColorStop(1, '#1c0c04');
  g.fillStyle = ig;
  g.beginPath();
  g.arc(cx, cy, ir, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = '#120804';
  g.beginPath();
  g.arc(cx, cy, ir * 0.52, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(cx - ir * 0.28, cy - ir * 0.28, ir * 0.23, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(cx + ir * 0.22, cy + ir * 0.2, ir * 0.1, 0, Math.PI * 2);
  g.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Sculpted, Pixar-style 3D PBR Jerapah Jangkung with painted reticulated coat & bump maps,
 * lofted sloping torso, tapered curved neck with mane tufts, expressive warm eyes,
 * velvety ears & ossicones, green orchard bandana, woven fruit basket, and 2-segment articulated legs.
 * Local forward is +Z. Full height ~4.1 m at scale = 1.
 */
export class GiraffeModel {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly neckPivot = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly tail = new THREE.Group();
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

    const { map: coatMap, bump: coatBump } = makeGiraffeFurTextures();
    const eyeMap = makeGiraffeEyeTexture();
    this.texs.push(coatMap, coatBump, eyeMap);

    const coatMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: coatMap,
        bumpMap: coatBump,
        bumpScale: 0.028,
        roughness: 0.74,
        metalness: 0.02,
      }),
    );
    const creamMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff2d2,
        bumpMap: coatBump,
        bumpScale: 0.018,
        roughness: 0.78,
      }),
    );
    const maneMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x6b320d, roughness: 0.78 }));
    const hoofMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x2e1b0e, roughness: 0.55, metalness: 0.08 }));
    const innerEarMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf7b99a, roughness: 0.72 }));
    const noseMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x5c3626, roughness: 0.32 }));
    const greenMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.48 }));
    const goldMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.28, metalness: 0.5 }));
    const basketMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xb67232, roughness: 0.85 }));
    const appleMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.28 }));
    const mangoMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xffb703, roughness: 0.28 }));
    const eyeMat = this.trackMat(new THREE.MeshStandardMaterial({ map: eyeMap, roughness: 0.14, metalness: 0.05 }));

    // ---- Lofted Sloping Giraffe Torso ----
    this.body.position.set(0, 1.54, 0);
    this.root.add(this.body);

    const torsoPts: THREE.Vector2[] = [
      new THREE.Vector2(0.001, -0.78),
      new THREE.Vector2(0.24, -0.72),
      new THREE.Vector2(0.36, -0.44), // rounded rump
      new THREE.Vector2(0.38, 0.0),
      new THREE.Vector2(0.45, 0.42), // proud tall shoulders
      new THREE.Vector2(0.36, 0.68),
      new THREE.Vector2(0.001, 0.78),
    ];
    const torsoGeo = this.trackGeo(new THREE.LatheGeometry(torsoPts, 20));
    torsoGeo.rotateX(Math.PI / 2 - 0.16);
    const torso = new THREE.Mesh(torsoGeo, coatMat);
    torso.scale.set(0.92, 1.04, 1.0);
    this.body.add(torso);

    const belly = this.mesh(new THREE.SphereGeometry(0.32, 14, 10), creamMat);
    belly.scale.set(0.84, 0.72, 1.85);
    belly.position.set(0, -0.18, 0.02);
    this.body.add(belly);

    // Cute woven side fruit basket with glossy apples & golden mangoes!
    const basket = new THREE.Group();
    basket.position.set(0.46, 0.04, -0.02);
    const cup = this.mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.34, 12), basketMat);
    const rim = this.mesh(new THREE.TorusGeometry(0.24, 0.035, 8, 16), maneMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.16;
    const f1 = this.mesh(new THREE.SphereGeometry(0.11, 10, 8), appleMat);
    f1.position.set(-0.07, 0.21, 0.05);
    const f2 = this.mesh(new THREE.SphereGeometry(0.11, 10, 8), mangoMat);
    f2.scale.set(0.88, 1.15, 0.88);
    f2.position.set(0.08, 0.22, -0.04);
    const f3 = this.mesh(new THREE.SphereGeometry(0.095, 10, 8), appleMat);
    f3.position.set(0.0, 0.26, 0.03);
    basket.add(cup, rim, f1, f2, f3);
    this.body.add(basket);

    // ---- 4 Fully 2-Segment Articulated Long Giraffe Legs ----
    const makeLimb = (x: number, y: number, z: number, lenScale: number): { hip: THREE.Group; knee: THREE.Group } => {
      const hip = new THREE.Group();
      hip.position.set(x, y, z);

      const uLen = 0.68 * lenScale;
      const upper = this.mesh(new THREE.CylinderGeometry(0.125, 0.092, uLen, 10), coatMat);
      upper.position.y = -uLen * 0.48;
      hip.add(upper);

      const knee = new THREE.Group();
      knee.position.y = -uLen;
      hip.add(knee);

      const joint = this.mesh(new THREE.SphereGeometry(0.088, 8, 8), coatMat);
      knee.add(joint);

      const lLen = 0.66 * lenScale;
      const lower = this.mesh(new THREE.CylinderGeometry(0.082, 0.068, lLen, 10), coatMat);
      lower.position.y = -lLen * 0.5;
      knee.add(lower);

      const fetlock = this.mesh(new THREE.CylinderGeometry(0.072, 0.084, 0.12, 10), creamMat);
      fetlock.position.y = -lLen - 0.03;
      knee.add(fetlock);

      const hoof = this.mesh(new THREE.CylinderGeometry(0.084, 0.105, 0.14, 10), hoofMat);
      hoof.position.set(0, -lLen - 0.13, 0.02);
      knee.add(hoof);

      this.body.add(hip);
      return { hip, knee };
    };

    this.legs = {
      fl: makeLimb(-0.24, -0.12, 0.44, 1.02),
      fr: makeLimb(0.24, -0.12, 0.44, 1.02),
      bl: makeLimb(-0.24, -0.22, -0.46, 0.94),
      br: makeLimb(0.24, -0.22, -0.46, 0.94),
    };

    // ---- Tapered Sculpted Tall Neck with Fuzzy Mane & Green Orchard Bandana ----
    this.neckPivot.position.set(0, 0.28, 0.54);
    this.body.add(this.neckPivot);

    const neckPts: THREE.Vector2[] = [
      new THREE.Vector2(0.29, 0.0),
      new THREE.Vector2(0.24, 0.45),
      new THREE.Vector2(0.19, 1.15),
      new THREE.Vector2(0.155, 1.85),
      new THREE.Vector2(0.145, 2.08),
    ];
    const neckGeo = this.trackGeo(new THREE.LatheGeometry(neckPts, 16));
    const neckMesh = new THREE.Mesh(neckGeo, coatMat);
    neckMesh.rotation.x = 0.14;
    this.neckPivot.add(neckMesh);

    // Emerald orchard bandana + golden leaf charm at neck base.
    const bandana = this.mesh(new THREE.TorusGeometry(0.28, 0.068, 10, 20), greenMat);
    bandana.rotation.x = Math.PI / 2 - 0.18;
    bandana.position.set(0, 0.16, 0.06);
    const charm = this.mesh(new THREE.OctahedronGeometry(0.075, 0), goldMat);
    charm.position.set(0, 0.04, 0.36);
    charm.scale.set(0.9, 1.25, 0.45);
    this.neckPivot.add(bandana, charm);

    // Fluffy chestnut mane tufts running up the back of the neck.
    const maneGeo = this.trackGeo(new THREE.ConeGeometry(0.078, 0.24, 7));
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      const y = 0.25 + t * 1.65;
      const z = Math.sin(0.14) * y - 0.2 + t * 0.04;
      const tuft = new THREE.Mesh(maneGeo, maneMat);
      tuft.position.set(0, y, z);
      tuft.rotation.x = -Math.PI * 0.55;
      this.neckPivot.add(tuft);
    }

    // ---- Expressive Sculpted Giraffe Head ----
    this.head.position.set(0, 2.06, 0.34);
    this.neckPivot.add(this.head);

    const cranium = this.mesh(new THREE.SphereGeometry(0.245, 16, 14), coatMat);
    cranium.scale.set(0.94, 0.94, 1.14);
    this.head.add(cranium);

    const muzzle = this.mesh(new THREE.CapsuleGeometry(0.125, 0.22, 8, 12), creamMat);
    muzzle.rotation.x = Math.PI / 2 + 0.18;
    muzzle.position.set(0, -0.065, 0.26);
    this.head.add(muzzle);

    const noseTip = this.mesh(new THREE.SphereGeometry(0.115, 12, 10), creamMat);
    noseTip.position.set(0, -0.085, 0.38);
    noseTip.scale.set(1.06, 0.78, 0.85);
    this.head.add(noseTip);

    const nostrilGeo = this.trackGeo(new THREE.SphereGeometry(0.024, 6, 6));
    for (const sx of [-1, 1]) {
      const nos = new THREE.Mesh(nostrilGeo, noseMat);
      nos.position.set(sx * 0.048, -0.055, 0.465);
      this.head.add(nos);
    }

    // Glossy Pixar brown eyes, floppy velvety ears, & fuzzy ossicones.
    const eyeGeo = this.trackGeo(new THREE.SphereGeometry(0.068, 14, 12));
    eyeGeo.rotateY(-Math.PI / 2);
    const earGeo = this.trackGeo(new THREE.SphereGeometry(0.105, 10, 8));
    const earInGeo = this.trackGeo(new THREE.SphereGeometry(0.068, 8, 6));
    const hornGeo = this.trackGeo(new THREE.CylinderGeometry(0.026, 0.036, 0.24, 8));
    const bobGeo = this.trackGeo(new THREE.SphereGeometry(0.055, 10, 8));

    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(sx * 0.145, 0.06, 0.145);
      eye.rotation.y = sx * 0.45;
      this.head.add(eye);

      // Cute curved brow ridge.
      const brow = this.mesh(new THREE.SphereGeometry(0.065, 8, 6), coatMat);
      brow.position.set(sx * 0.14, 0.12, 0.13);
      brow.scale.set(0.9, 0.45, 1.1);
      this.head.add(brow);

      // Ossicone (giraffe horn) + fuzzy dark top tuft.
      const horn = new THREE.Mesh(hornGeo, coatMat);
      horn.position.set(sx * 0.088, 0.26, -0.02);
      horn.rotation.z = -sx * 0.12;
      const bob = new THREE.Mesh(bobGeo, maneMat);
      bob.position.set(sx * 0.105, 0.39, -0.02);
      this.head.add(horn, bob);

      // Velvety floppy ear with peach inner hollow.
      const eg = new THREE.Group();
      eg.position.set(sx * 0.23, 0.14, -0.06);
      eg.rotation.z = -sx * 0.22;
      eg.rotation.y = -sx * 0.18;
      const eo = new THREE.Mesh(earGeo, coatMat);
      eo.scale.set(1.38, 0.56, 0.58);
      const ei = new THREE.Mesh(earInGeo, innerEarMat);
      ei.scale.set(1.15, 0.44, 0.38);
      ei.position.set(0, -0.008, 0.032);
      eg.add(eo, ei);
      this.head.add(eg);
    }

    // ---- Tufted Swinging Tail ----
    this.tail.position.set(0, 0.06, -0.72);
    this.body.add(this.tail);
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.25, -0.1),
      new THREE.Vector3(0, -0.58, -0.16),
    ]);
    const tailGeo = this.trackGeo(new THREE.TubeGeometry(tailCurve, 10, 0.028, 6, false));
    this.tail.add(new THREE.Mesh(tailGeo, coatMat));
    const tailTuft = this.mesh(new THREE.SphereGeometry(0.08, 10, 8), maneMat);
    tailTuft.scale.set(0.8, 1.45, 0.8);
    tailTuft.position.copy(tailCurve.getPoint(1));
    this.tail.add(tailTuft);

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

  /** Walking + articulated knee stride + neck stretch & munch when plucking fruit. Zero allocations. */
  update(dt: number, walkSpeed: number, reach01 = 0): void {
    const moving = walkSpeed > 0.2;
    this.phase += dt * (moving ? Math.max(3.6, walkSpeed * 1.45) : 3.0);
    const s = Math.sin(this.phase);
    const c = Math.cos(this.phase);

    if (moving) {
      this.legs.fl.hip.rotation.x = s * 0.48;
      this.legs.fl.knee.rotation.x = Math.max(0, -s) * 0.52;
      this.legs.br.hip.rotation.x = s * 0.48;
      this.legs.br.knee.rotation.x = -Math.max(0, s) * 0.45;
      this.legs.fr.hip.rotation.x = -s * 0.48;
      this.legs.fr.knee.rotation.x = Math.max(0, s) * 0.52;
      this.legs.bl.hip.rotation.x = -s * 0.48;
      this.legs.bl.knee.rotation.x = -Math.max(0, -s) * 0.45;
      this.body.position.y = 1.54 + Math.abs(c) * 0.06;
    } else {
      for (const l of [this.legs.fl, this.legs.fr, this.legs.bl, this.legs.br]) {
        l.hip.rotation.x *= 0.85;
        l.knee.rotation.x *= 0.85;
      }
      this.body.position.y = 1.54 + Math.sin(this.phase * 0.8) * 0.03;
    }

    this.neckPivot.rotation.x = reach01 > 0.05 ? -0.14 - reach01 * 0.16 : moving ? 0.08 + s * 0.08 : 0.04 * Math.sin(this.phase * 0.7);
    this.neckPivot.rotation.z = reach01 > 0.05 ? 0 : 0.04 * Math.sin(this.phase * 0.5);
    this.head.rotation.x = reach01 > 0.05 ? -0.25 + Math.sin(this.phase * 3.8) * 0.16 : 0.06 * s;
    this.head.rotation.y = reach01 > 0.05 ? 0 : 0.2 * Math.sin(this.phase * 0.65);
    this.tail.rotation.z = Math.sin(this.phase * 1.6) * 0.34;
  }

  updateIdle(dt: number): void {
    this.update(dt, 0, 0);
  }

  dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    for (const t of this.texs) t.dispose();
  }
}
