import * as THREE from 'three';

/**
 * Stylized, friendly 3D Jerapah Jangkung with sunny yellow spotted coat, tall articulated neck,
 * fuzzy ossicones, green orchard bandana, and woven side fruit basket.
 * Local forward is +Z. Full height ~4.1 m at scale = 1.
 */
export class GiraffeModel {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly neckPivot = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly tail = new THREE.Group();
  private readonly legs: { fl: THREE.Group; fr: THREE.Group; bl: THREE.Group; br: THREE.Group };
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mats: THREE.Material[] = [];
  private phase = 0;

  constructor(scale = 1) {
    this.root.scale.setScalar(scale);

    const coat = this.mat(0xf7c948, 0.56, 0.04);
    const cream = this.mat(0xfff2cf, 0.62, 0.02);
    const spot = this.mat(0x9b5016, 0.65, 0.04);
    const hoof = this.mat(0x3a2212, 0.72, 0.06);
    const green = this.mat(0x22c55e, 0.48, 0.06);
    const basketMat = this.mat(0xb87434, 0.8, 0.04);
    const appleMat = this.mat(0xef4444, 0.35, 0.1);
    const mangoMat = this.mat(0xffb703, 0.35, 0.1);
    const white = this.mat(0xffffff, 0.2, 0.02);
    const dark = this.mat(0x231710, 0.4, 0.08);

    this.body.position.y = 1.48;
    this.root.add(this.body);

    // Torso (slightly sloped upward toward the shoulders, classic giraffe silhouette).
    const torso = this.mesh(new THREE.CapsuleGeometry(0.42, 0.92, 8, 14), coat);
    torso.rotation.x = Math.PI / 2 - 0.14;
    this.body.add(torso);

    const belly = this.mesh(new THREE.CapsuleGeometry(0.32, 0.76, 6, 12), cream);
    belly.rotation.x = Math.PI / 2 - 0.14;
    belly.position.set(0, -0.14, 0);
    this.body.add(belly);

    // Giraffe patches on body.
    const patchGeo = this.trackGeo(new THREE.BoxGeometry(0.18, 0.18, 0.18));
    const bodySpots: readonly [number, number, number, number][] = [
      [0.37, 0.14, 0.24, 1.15],
      [-0.37, 0.12, 0.22, 1.15],
      [0.39, -0.02, -0.08, 1.25],
      [-0.39, 0.0, -0.1, 1.2],
      [0.35, 0.16, -0.34, 1.05],
      [-0.35, 0.15, -0.34, 1.05],
      [0.14, 0.41, 0.1, 1.0],
      [-0.16, 0.38, -0.18, 1.05],
    ];
    for (const [x, y, z, s] of bodySpots) {
      const sp = new THREE.Mesh(patchGeo, spot);
      sp.position.set(x, y, z);
      sp.scale.set(s * 0.5, s, s);
      sp.rotation.z = 0.25;
      this.body.add(sp);
    }

    // Cute woven fruit basket strapped to the giraffe's right flank.
    const basket = new THREE.Group();
    basket.position.set(0.49, 0.06, -0.02);
    const cup = this.mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.32, 10), basketMat);
    const rim = this.mesh(new THREE.TorusGeometry(0.22, 0.032, 6, 14), spot);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.15;
    const f1 = this.mesh(new THREE.SphereGeometry(0.1, 8, 8), appleMat);
    f1.position.set(-0.06, 0.19, 0.04);
    const f2 = this.mesh(new THREE.SphereGeometry(0.1, 8, 8), mangoMat);
    f2.position.set(0.07, 0.2, -0.04);
    basket.add(cup, rim, f1, f2);
    this.body.add(basket);

    // Four long slender giraffe legs.
    const makeLeg = (x: number, z: number): THREE.Group => {
      const g = new THREE.Group();
      g.position.set(x, -0.22, z);
      const upper = this.mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.72, 8), coat);
      upper.position.y = -0.34;
      const lower = this.mesh(new THREE.CylinderGeometry(0.078, 0.068, 0.62, 8), cream);
      lower.position.y = -0.94;
      const foot = this.mesh(new THREE.CylinderGeometry(0.082, 0.098, 0.14, 8), hoof);
      foot.position.y = -1.24;
      const sp = new THREE.Mesh(patchGeo, spot);
      sp.position.set(Math.sign(x) * 0.08, -0.28, 0);
      sp.scale.set(0.45, 0.85, 0.75);
      g.add(upper, lower, foot, sp);
      this.body.add(g);
      return g;
    };

    this.legs = {
      fl: makeLeg(-0.24, 0.46),
      fr: makeLeg(0.24, 0.46),
      bl: makeLeg(-0.24, -0.44),
      br: makeLeg(0.24, -0.44),
    };

    // Long articulated neck pivot at front of shoulders.
    this.neckPivot.position.set(0, 0.24, 0.56);
    this.body.add(this.neckPivot);

    const neck = this.mesh(new THREE.CylinderGeometry(0.16, 0.26, 2.05, 12), coat);
    neck.position.set(0, 1.0, 0.14);
    neck.rotation.x = 0.14;
    this.neckPivot.add(neck);

    // Green orchard bandana around base of neck.
    const scarf = this.mesh(new THREE.TorusGeometry(0.27, 0.065, 8, 16), green);
    scarf.rotation.x = Math.PI / 2 - 0.18;
    scarf.position.set(0, 0.16, 0.04);
    this.neckPivot.add(scarf);

    // Neck patches + cute fuzzy mane along back of neck.
    const maneGeo = this.trackGeo(new THREE.ConeGeometry(0.08, 0.22, 6));
    for (let i = 0; i < 6; i++) {
      const y = 0.35 + i * 0.28;
      const z = 0.04 + i * 0.04;
      const ns = new THREE.Mesh(patchGeo, spot);
      ns.position.set((i % 2 === 0 ? 1 : -1) * 0.17, y, z + 0.05);
      ns.scale.set(0.45, 0.9, 0.85);
      this.neckPivot.add(ns);

      const m = new THREE.Mesh(maneGeo, spot);
      m.position.set(0, y, z - 0.18);
      m.rotation.x = -Math.PI * 0.55;
      this.neckPivot.add(m);
    }

    // Head atop the tall neck.
    this.head.position.set(0, 2.05, 0.32);
    this.neckPivot.add(this.head);

    const cranium = this.mesh(new THREE.SphereGeometry(0.24, 12, 10), coat);
    cranium.scale.set(0.92, 0.92, 1.12);
    this.head.add(cranium);

    const snout = this.mesh(new THREE.CapsuleGeometry(0.13, 0.2, 6, 10), cream);
    snout.rotation.x = Math.PI / 2 + 0.14;
    snout.position.set(0, -0.06, 0.26);
    this.head.add(snout);

    // Friendly big eyes, floppy ears, and twin fuzzy ossicones.
    const eyeWGeo = this.trackGeo(new THREE.SphereGeometry(0.056, 10, 8));
    const pupilGeo = this.trackGeo(new THREE.SphereGeometry(0.032, 8, 6));
    const glintGeo = this.trackGeo(new THREE.SphereGeometry(0.014, 6, 6));
    const hornGeo = this.trackGeo(new THREE.CylinderGeometry(0.026, 0.034, 0.22, 8));
    const bobbleGeo = this.trackGeo(new THREE.SphereGeometry(0.05, 8, 8));
    const earGeo = this.trackGeo(new THREE.SphereGeometry(0.095, 8, 6));

    for (const sx of [-1, 1]) {
      const ew = new THREE.Mesh(eyeWGeo, white);
      ew.position.set(sx * 0.14, 0.06, 0.15);
      const pu = new THREE.Mesh(pupilGeo, dark);
      pu.position.set(sx * 0.165, 0.06, 0.185);
      const gl = new THREE.Mesh(glintGeo, white);
      gl.position.set(sx * 0.18, 0.08, 0.205);
      this.head.add(ew, pu, gl);

      const horn = new THREE.Mesh(hornGeo, coat);
      horn.position.set(sx * 0.09, 0.26, -0.02);
      horn.rotation.z = -sx * 0.12;
      const bob = new THREE.Mesh(bobbleGeo, spot);
      bob.position.set(sx * 0.105, 0.38, -0.02);
      this.head.add(horn, bob);

      const ear = new THREE.Mesh(earGeo, coat);
      ear.position.set(sx * 0.24, 0.14, -0.06);
      ear.scale.set(1.3, 0.55, 0.65);
      ear.rotation.z = -sx * 0.25;
      this.head.add(ear);
    }

    // Tufted swinging tail.
    this.tail.position.set(0, 0.08, -0.66);
    this.body.add(this.tail);
    const tStick = this.mesh(new THREE.CylinderGeometry(0.03, 0.024, 0.62, 6), coat);
    tStick.position.set(0, -0.28, -0.08);
    tStick.rotation.x = 0.24;
    const tTuft = this.mesh(new THREE.SphereGeometry(0.075, 8, 6), spot);
    tTuft.position.set(0, -0.58, -0.16);
    tTuft.scale.set(0.85, 1.35, 0.85);
    this.tail.add(tStick, tTuft);

    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  }

  private mat(color: number, roughness: number, metalness: number): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    this.mats.push(m);
    return m;
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geos.push(g);
    return g;
  }

  private mesh(geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
    this.geos.push(geo);
    return new THREE.Mesh(geo, mat);
  }

  /** Walking + optional neck reach animation (reach01 = 0..1 while plucking high fruit). */
  update(dt: number, walkSpeed: number, reach01 = 0): void {
    const moving = walkSpeed > 0.2;
    this.phase += dt * (moving ? Math.max(3.5, walkSpeed * 1.45) : 3.2);
    const s = Math.sin(this.phase);
    const c = Math.cos(this.phase);

    if (moving) {
      this.legs.fl.rotation.x = s * 0.5;
      this.legs.br.rotation.x = s * 0.5;
      this.legs.fr.rotation.x = -s * 0.5;
      this.legs.bl.rotation.x = -s * 0.5;
      this.body.position.y = 1.48 + Math.abs(c) * 0.06;
    } else {
      this.legs.fl.rotation.x *= 0.85;
      this.legs.fr.rotation.x *= 0.85;
      this.legs.bl.rotation.x *= 0.85;
      this.legs.br.rotation.x *= 0.85;
      this.body.position.y = 1.48 + Math.sin(this.phase * 0.8) * 0.03;
    }

    // Neck sways gracefully while walking, or stretches high & munches when reaching for fruit.
    this.neckPivot.rotation.x = reach01 > 0.05 ? -0.12 - reach01 * 0.14 : (moving ? 0.08 + s * 0.09 : 0.04 * Math.sin(this.phase * 0.7));
    this.neckPivot.rotation.z = reach01 > 0.05 ? 0 : 0.05 * Math.sin(this.phase * 0.5);
    this.head.rotation.x = reach01 > 0.05 ? -0.25 + Math.sin(this.phase * 3.5) * 0.16 : 0.06 * s;
    this.head.rotation.y = reach01 > 0.05 ? 0 : 0.18 * Math.sin(this.phase * 0.65);
    this.tail.rotation.z = Math.sin(this.phase * 1.6) * 0.32;
  }

  /** Friendly idle wave/sway for Kota Botanica & Ruang Latihan portals. */
  updateIdle(dt: number): void {
    this.update(dt, 0, 0);
  }

  dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
  }
}
