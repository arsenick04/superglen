import * as THREE from 'three';

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Generates a 512x512 painted Pixar-style sporty shark skin texture:
 * vibrant ocean-blue back, countershaded pearl-white belly, sporty gold-cyan lightning racing stripes,
 * subtle gill slits, and fine smooth dermal bump map.
 */
function makeSharkSkinTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const s = 512;
  const col = document.createElement('canvas');
  col.width = s;
  col.height = s;
  const g = col.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = s;
  bump.height = s;
  const bg = bump.getContext('2d')!;

  // LatheGeometry wraps U around the circumference (0..1) and V along length (0 tail .. 1 snout).
  // After rotateX(PI/2), U = 0.25 is dorsal top (+Y) and U = 0.75 is belly (-Y).
  const grad = g.createLinearGradient(0, 0, s, 0);
  grad.addColorStop(0.0, '#2a8bc2');
  grad.addColorStop(0.18, '#175e96'); // deep ocean blue dorsal back
  grad.addColorStop(0.32, '#1d71ad');
  grad.addColorStop(0.47, '#3fa7d6'); // flank transition
  grad.addColorStop(0.56, '#e9f6ff'); // crisp pearl-white belly
  grad.addColorStop(0.92, '#e9f6ff');
  grad.addColorStop(1.0, '#2a8bc2');
  g.fillStyle = grad;
  g.fillRect(0, 0, s, s);

  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, s, s);

  // Subtle sunlit water caustics dappling along the blue dorsal back.
  const rnd = seeded(90931);
  for (let i = 0; i < 90; i++) {
    const x = rnd() * s * 0.45;
    const y = rnd() * s;
    const r = 10 + rnd() * 24;
    const cg = g.createRadialGradient(x, y, 1, x, y, r);
    cg.addColorStop(0, 'rgba(125, 226, 255, 0.24)');
    cg.addColorStop(1, 'rgba(29, 113, 173, 0)');
    g.fillStyle = cg;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }

  // Sporty cyan + golden lightning racing stripes along both flanks (around U = 0.48 and U = 0.02)!
  for (const stripeX of [s * 0.03, s * 0.48]) {
    g.strokeStyle = '#00f5d4';
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(stripeX, s * 0.16);
    g.lineTo(stripeX + 8, s * 0.36);
    g.lineTo(stripeX - 6, s * 0.56);
    g.lineTo(stripeX + 6, s * 0.78);
    g.stroke();

    g.strokeStyle = '#ffd166';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(stripeX + 10, s * 0.22);
    g.lineTo(stripeX + 15, s * 0.44);
    g.lineTo(stripeX + 4, s * 0.68);
    g.stroke();
  }

  // Cute subtle gill slits near the pectoral region.
  g.strokeStyle = 'rgba(12, 52, 84, 0.45)';
  g.lineWidth = 4;
  for (const gx of [s * 0.09, s * 0.43]) {
    for (let k = 0; k < 3; k++) {
      const gy = s * (0.58 + k * 0.045);
      g.beginPath();
      g.moveTo(gx - 12, gy);
      g.lineTo(gx + 12, gy + 5);
      g.stroke();
    }
  }

  // Fine smooth hydrodynamic dermal sheen texture in bump map.
  for (let i = 0; i < 1600; i++) {
    const x = rnd() * s;
    const y = rnd() * s;
    bg.fillStyle = rnd() > 0.5 ? 'rgba(170,170,170,0.18)' : 'rgba(90,90,90,0.18)';
    bg.fillRect(x, y, 2, 7);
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

/** Glossy expressive Pixar-style shark eye texture (bright ocean-amber iris + white catchlights). */
function makeSharkEyeTexture(): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const g = c.getContext('2d')!;

  const sc = g.createRadialGradient(s / 2, s / 2, s * 0.25, s / 2, s / 2, s * 0.5);
  sc.addColorStop(0, '#ffffff');
  sc.addColorStop(0.84, '#f0fbff');
  sc.addColorStop(1, '#c7e6f5');
  g.fillStyle = sc;
  g.fillRect(0, 0, s, s);

  const cx = s * 0.5;
  const cy = s * 0.5;
  const ir = s * 0.35;
  const ig = g.createRadialGradient(cx, cy - ir * 0.1, ir * 0.12, cx, cy, ir);
  ig.addColorStop(0, '#ffd166');
  ig.addColorStop(0.45, '#0ea5e9');
  ig.addColorStop(0.85, '#034a78');
  ig.addColorStop(1, '#082032');
  g.fillStyle = ig;
  g.beginPath();
  g.arc(cx, cy, ir, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = '#071420';
  g.beginPath();
  g.arc(cx, cy, ir * 0.48, 0, Math.PI * 2);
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

/** Extrudes a smooth, sleek hydrofoil fin shape with subtle rounded bevels. */
function makeCurvedFinGeo(build: (s: THREE.Shape) => void, depth: number): THREE.ExtrudeGeometry {
  const sh = new THREE.Shape();
  build(sh);
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.4,
    bevelSize: depth * 0.35,
    bevelSegments: 3,
    curveSegments: 12,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/**
 * Sculpted, Pixar-style 3D PBR Hiu Kilat (friendly sporty racing shark) with 512x512 painted skin & bump maps,
 * streamlined LatheGeometry torpedo body, cheerful smile, glossy Pixar eyes, red-gold swimming goggles,
 * gracefully curved hydrofoil fins, and a 2-segment articulated sweeping crescent tail.
 * Local forward is +Z. Full length ~2.7 m at scale = 1.
 */
export class SharkModel {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly tailMid = new THREE.Group();
  private readonly tailFin = new THREE.Group();
  private readonly pecL = new THREE.Group();
  private readonly pecR = new THREE.Group();
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mats: THREE.Material[] = [];
  private readonly texs: THREE.Texture[] = [];
  private phase = 0;

  constructor(scale = 1) {
    this.root.scale.setScalar(scale);

    const { map: skinMap, bump: skinBump } = makeSharkSkinTextures();
    const eyeMap = makeSharkEyeTexture();
    this.texs.push(skinMap, skinBump, eyeMap);

    const skinMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: skinMap,
        bumpMap: skinBump,
        bumpScale: 0.014,
        roughness: 0.28,
        metalness: 0.08,
      }),
    );
    const finMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1b6ca8,
        bumpMap: skinBump,
        bumpScale: 0.012,
        roughness: 0.3,
        metalness: 0.08,
      }),
    );
    const bellyMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xeef8ff, roughness: 0.38 }));
    const mouthMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xe85d75, roughness: 0.55 }));
    const toothMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 }));
    const redMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.4 }));
    const goldMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.25, metalness: 0.5 }));
    const lensMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x00f5d4, emissive: 0x0284c7, emissiveIntensity: 0.35, roughness: 0.1, metalness: 0.35 }),
    );
    const eyeMat = this.trackMat(new THREE.MeshStandardMaterial({ map: eyeMap, roughness: 0.12, metalness: 0.06 }));

    this.body.position.set(0, 0.72, 0);
    this.root.add(this.body);

    // ---- Streamlined Torpedo Body (LatheGeometry along +Z, rotated so blue dorsal back is strictly on +Y!) ----
    const torsoPts: THREE.Vector2[] = [
      new THREE.Vector2(0.08, -0.78),
      new THREE.Vector2(0.18, -0.52),
      new THREE.Vector2(0.32, -0.18),
      new THREE.Vector2(0.41, 0.22),
      new THREE.Vector2(0.40, 0.58),
      new THREE.Vector2(0.33, 0.88),
      new THREE.Vector2(0.22, 1.08),
      new THREE.Vector2(0.11, 1.19),
      new THREE.Vector2(0.001, 1.24),
    ];
    const torsoGeo = this.trackGeo(new THREE.LatheGeometry(torsoPts, 28));
    torsoGeo.rotateX(Math.PI / 2);
    // Shift U so dorsal deep-blue band (U = 0.25) sits squarely on top (+Y) and pearl belly sits underneath (-Y).
    torsoGeo.rotateZ(Math.PI / 2);
    const torso = new THREE.Mesh(torsoGeo, skinMat);
    torso.scale.set(0.95, 0.88, 1.0);
    this.body.add(torso);

    // Smooth pearl belly chin pad for clean cartoon contrast.
    const chin = this.mesh(new THREE.SphereGeometry(0.28, 14, 10), bellyMat);
    chin.scale.set(0.94, 0.5, 2.2);
    chin.position.set(0, -0.22, 0.26);
    this.body.add(chin);

    // ---- Friendly Cheerful Shark Grin + Cute Rounded Teeth ----
    const smile = this.mesh(new THREE.TorusGeometry(0.15, 0.036, 8, 18, Math.PI), mouthMat);
    smile.position.set(0, -0.15, 0.86);
    smile.rotation.x = Math.PI * 0.64;
    this.body.add(smile);

    const toothGeo = this.trackGeo(new THREE.ConeGeometry(0.026, 0.055, 6));
    for (let i = -2; i <= 2; i++) {
      const t = new THREE.Mesh(toothGeo, toothMat);
      const a = i * 0.34;
      t.position.set(Math.sin(a) * 0.135, -0.135 - Math.abs(i) * 0.008, 0.89 + Math.cos(a) * 0.075);
      t.rotation.x = Math.PI;
      this.body.add(t);
    }

    // ---- Expressive Glossy Pixar Eyes + Sporty Red-Gold Swimming Goggles ----
    const eyeGeo = this.trackGeo(new THREE.SphereGeometry(0.088, 14, 12));
    eyeGeo.rotateY(-Math.PI / 2);
    const rimGeo = this.trackGeo(new THREE.TorusGeometry(0.095, 0.022, 8, 16));
    const lensGeo = this.trackGeo(new THREE.CylinderGeometry(0.084, 0.084, 0.028, 14));
    lensGeo.rotateX(Math.PI / 2);

    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(sx * 0.265, 0.08, 0.78);
      eye.rotation.y = sx * 0.55;
      this.body.add(eye);

      const gog = new THREE.Group();
      gog.position.set(sx * 0.145, 0.28, 0.72);
      gog.rotation.x = -0.35;
      gog.rotation.y = sx * 0.28;
      gog.add(new THREE.Mesh(rimGeo, goldMat), new THREE.Mesh(lensGeo, lensMat));
      this.body.add(gog);
    }

    const strap = this.mesh(new THREE.TorusGeometry(0.32, 0.032, 8, 22), redMat);
    strap.position.set(0, 0.19, 0.54);
    strap.rotation.x = Math.PI / 2 - 0.38;
    strap.scale.set(1.06, 0.96, 1.0);
    this.body.add(strap);

    // ---- Iconic Swept Curved Dorsal Fin + Golden Racing Chevron ----
    const dorsalGeo = this.trackGeo(
      makeCurvedFinGeo((sh) => {
        sh.moveTo(0.36, 0);
        sh.quadraticCurveTo(0.18, 0.42, -0.24, 0.56);
        sh.quadraticCurveTo(-0.08, 0.26, -0.18, 0);
      }, 0.022),
    );
    dorsalGeo.rotateY(Math.PI / 2);
    const dorsal = new THREE.Mesh(dorsalGeo, finMat);
    dorsal.position.set(0, 0.30, 0.14);
    this.body.add(dorsal);

    const dorsalStripe = this.mesh(new THREE.BoxGeometry(0.05, 0.055, 0.22), goldMat);
    dorsalStripe.position.set(0, 0.54, -0.02);
    dorsalStripe.rotation.x = 0.42;
    this.body.add(dorsalStripe);

    // ---- Twin Gracefully Swept Hydrofoil Pectoral Fins ----
    const pecGeo = this.trackGeo(
      makeCurvedFinGeo((sh) => {
        sh.moveTo(0, 0.08);
        sh.quadraticCurveTo(0.42, -0.02, 0.72, -0.32);
        sh.quadraticCurveTo(0.36, -0.34, 0.02, -0.22);
      }, 0.02),
    );
    pecGeo.rotateX(Math.PI / 2);

    this.pecL.position.set(-0.34, -0.1, 0.32);
    const pL = new THREE.Mesh(pecGeo, finMat);
    pL.scale.x = -1;
    pL.rotation.z = 0.22;
    this.pecL.add(pL);
    const bandL = this.mesh(new THREE.TorusGeometry(0.082, 0.02, 6, 14), redMat);
    bandL.position.set(-0.18, -0.04, -0.1);
    bandL.rotation.y = Math.PI / 2;
    this.pecL.add(bandL);
    this.body.add(this.pecL);

    this.pecR.position.set(0.34, -0.1, 0.32);
    const pR = new THREE.Mesh(pecGeo, finMat);
    pR.rotation.z = -0.22;
    this.pecR.add(pR);
    const bandR = this.mesh(new THREE.TorusGeometry(0.082, 0.02, 6, 14), redMat);
    bandR.position.set(0.18, -0.04, -0.1);
    bandR.rotation.y = Math.PI / 2;
    this.pecR.add(bandR);
    this.body.add(this.pecR);

    // ---- 2-Segment Articulated Sweeping Crescent Tail ----
    this.tailMid.position.set(0, 0, -0.72);
    this.body.add(this.tailMid);

    const peduncle = this.mesh(new THREE.CylinderGeometry(0.10, 0.19, 0.56, 14), skinMat);
    peduncle.rotation.x = Math.PI / 2;
    peduncle.rotation.z = Math.PI / 2;
    peduncle.position.set(0, 0, -0.24);
    this.tailMid.add(peduncle);

    this.tailFin.position.set(0, 0, -0.5);
    this.tailMid.add(this.tailFin);

    const caudalGeo = this.trackGeo(
      makeCurvedFinGeo((sh) => {
        sh.moveTo(0, 0.07);
        sh.quadraticCurveTo(-0.18, 0.36, -0.56, 0.58);
        sh.quadraticCurveTo(-0.32, 0.22, -0.22, 0.0);
        sh.quadraticCurveTo(-0.28, -0.18, -0.44, -0.38);
        sh.quadraticCurveTo(-0.14, -0.24, 0, -0.07);
      }, 0.02),
    );
    caudalGeo.rotateY(-Math.PI / 2);
    const caudal = new THREE.Mesh(caudalGeo, finMat);
    this.tailFin.add(caudal);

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

  /** Smooth multi-segment S-wave swimming stroke + gentle banking. Zero allocations. */
  updateSwim(dt: number, speed: number, leapY = 0): void {
    this.phase += dt * Math.max(4.5, speed * 0.85);
    const s = Math.sin(this.phase);
    const sLag = Math.sin(this.phase - 0.85);

    this.body.rotation.y = s * 0.1;
    this.body.rotation.z = s * 0.08;
    this.body.rotation.x = leapY > 0.15 ? -0.22 : Math.sin(this.phase * 0.5) * 0.04;
    this.body.position.y = 0.72 + Math.sin(this.phase * 0.9) * 0.05;

    this.tailMid.rotation.y = -s * 0.34;
    this.tailFin.rotation.y = -sLag * 0.44;
    this.pecL.rotation.z = 0.12 * s;
    this.pecR.rotation.z = -0.12 * s;
  }

  /** Playful floating figure-8 idle sway in clear shallows. */
  updateIdle(dt: number): void {
    this.updateSwim(dt, 4.2, 0);
  }

  dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    for (const t of this.texs) t.dispose();
  }
}
