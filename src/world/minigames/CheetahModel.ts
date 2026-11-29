import * as THREE from 'three';

/**
 * Stylized, friendly 3D Cheetah Cepat with golden spotted coat, tear-stripe markings,
 * sporty red racing headband with fluttering ribbons, and articulated gallop / idle animation.
 * Local forward is +Z (so `rotation.y = Math.PI` faces -Z, matching Player.facing).
 */
export class CheetahModel {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly tail = new THREE.Group();
  private readonly ribbonL = new THREE.Mesh();
  private readonly ribbonR = new THREE.Mesh();
  private readonly legs: { fl: THREE.Group; fr: THREE.Group; bl: THREE.Group; br: THREE.Group };
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mats: THREE.Material[] = [];
  private phase = 0;

  constructor(scale = 1) {
    this.root.scale.setScalar(scale);

    const coat = this.mat(0xf2b138, 0.52, 0.04);
    const cream = this.mat(0xfff1cc, 0.58, 0.02);
    const spot = this.mat(0x2c1d13, 0.65, 0.04);
    const red = this.mat(0xe63946, 0.42, 0.08);
    const gold = this.mat(0xffd166, 0.35, 0.25);
    const white = this.mat(0xffffff, 0.2, 0.02);
    const noseMat = this.mat(0x2b1d17, 0.35, 0.12);

    this.body.position.y = 0.72;
    this.root.add(this.body);

    // Sleek torso + cream belly + chest.
    const torso = this.mesh(new THREE.CapsuleGeometry(0.28, 0.78, 8, 14), coat);
    torso.rotation.x = Math.PI / 2;
    torso.scale.set(0.95, 1.0, 1.02);
    this.body.add(torso);

    const belly = this.mesh(new THREE.CapsuleGeometry(0.22, 0.68, 6, 12), cream);
    belly.rotation.x = Math.PI / 2;
    belly.position.set(0, -0.09, 0.02);
    this.body.add(belly);

    const chest = this.mesh(new THREE.SphereGeometry(0.29, 12, 10), cream);
    chest.position.set(0, -0.02, 0.38);
    chest.scale.set(0.92, 0.96, 0.9);
    this.body.add(chest);

    // Cheetah spots on back & flanks.
    const spotGeo = this.trackGeo(new THREE.SphereGeometry(0.065, 8, 6));
    const spotCoords: readonly [number, number, number, number][] = [
      [0.24, 0.08, 0.18, 1.0],
      [-0.24, 0.08, 0.16, 1.0],
      [0.25, 0.02, -0.05, 1.15],
      [-0.25, 0.03, -0.07, 1.1],
      [0.22, 0.11, -0.26, 0.95],
      [-0.22, 0.11, -0.28, 0.95],
      [0.09, 0.26, 0.12, 0.9],
      [-0.1, 0.26, -0.08, 0.95],
      [0.08, 0.25, -0.28, 0.85],
      [0.19, -0.04, 0.08, 0.8],
      [-0.19, -0.04, 0.06, 0.8],
    ];
    for (const [x, y, z, s] of spotCoords) {
      const sp = new THREE.Mesh(spotGeo, spot);
      sp.position.set(x, y, z);
      sp.scale.set(s, s * 0.72, s);
      this.body.add(sp);
    }

    // Sporty racing scarf around neck.
    const collar = this.mesh(new THREE.TorusGeometry(0.24, 0.055, 8, 18), red);
    collar.position.set(0, 0.13, 0.44);
    collar.rotation.x = Math.PI * 0.38;
    this.body.add(collar);
    const badge = this.mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 12), gold);
    badge.rotation.x = Math.PI / 2;
    badge.position.set(0, 0.03, 0.65);
    this.body.add(badge);

    // Head group (cute rounded cat head, muzzle, tear stripes, big friendly eyes, racing headband).
    this.head.position.set(0, 0.3, 0.56);
    this.body.add(this.head);

    const neck = this.mesh(new THREE.CylinderGeometry(0.16, 0.21, 0.28, 10), coat);
    neck.position.set(0, -0.14, -0.06);
    neck.rotation.x = 0.28;
    this.head.add(neck);

    const cranium = this.mesh(new THREE.SphereGeometry(0.25, 14, 12), coat);
    cranium.scale.set(1.04, 0.96, 1.06);
    this.head.add(cranium);

    const muzzle = this.mesh(new THREE.SphereGeometry(0.14, 12, 10), cream);
    muzzle.position.set(0, -0.06, 0.2);
    muzzle.scale.set(1.05, 0.82, 0.95);
    this.head.add(muzzle);

    const nose = this.mesh(new THREE.SphereGeometry(0.055, 10, 8), noseMat);
    nose.position.set(0, -0.02, 0.31);
    nose.scale.set(1.15, 0.78, 0.85);
    this.head.add(nose);

    // Friendly eyes + specular sparkle + iconic cheetah tear stripes.
    const eyeGeo = this.trackGeo(new THREE.SphereGeometry(0.058, 10, 8));
    const pupilGeo = this.trackGeo(new THREE.SphereGeometry(0.034, 8, 6));
    const glintGeo = this.trackGeo(new THREE.SphereGeometry(0.014, 6, 6));
    const tearGeo = this.trackGeo(new THREE.CapsuleGeometry(0.018, 0.09, 4, 6));
    const earGeo = this.trackGeo(new THREE.SphereGeometry(0.08, 10, 8));
    const innerEarGeo = this.trackGeo(new THREE.SphereGeometry(0.048, 8, 6));

    for (const sx of [-1, 1]) {
      const eyeW = new THREE.Mesh(eyeGeo, white);
      eyeW.position.set(sx * 0.11, 0.04, 0.2);
      this.head.add(eyeW);

      const pupil = new THREE.Mesh(pupilGeo, spot);
      pupil.position.set(sx * 0.118, 0.04, 0.245);
      this.head.add(pupil);

      const glint = new THREE.Mesh(glintGeo, white);
      glint.position.set(sx * 0.132, 0.06, 0.268);
      this.head.add(glint);

      const tear = new THREE.Mesh(tearGeo, spot);
      tear.position.set(sx * 0.088, -0.045, 0.235);
      tear.rotation.z = sx * 0.22;
      tear.rotation.x = 0.28;
      this.head.add(tear);

      const ear = new THREE.Mesh(earGeo, coat);
      ear.position.set(sx * 0.17, 0.2, -0.02);
      ear.scale.set(0.85, 1.15, 0.55);
      this.head.add(ear);

      const earTip = new THREE.Mesh(innerEarGeo, spot);
      earTip.position.set(sx * 0.18, 0.22, -0.04);
      earTip.scale.set(0.9, 0.9, 0.5);
      this.head.add(earTip);

      const earIn = new THREE.Mesh(innerEarGeo, cream);
      earIn.position.set(sx * 0.165, 0.19, 0.015);
      earIn.scale.set(0.75, 0.85, 0.45);
      this.head.add(earIn);
    }

    // Sporty red racing headband + gold lightning emblem + fluttering ribbons.
    const band = this.mesh(new THREE.TorusGeometry(0.225, 0.042, 8, 20), red);
    band.rotation.x = Math.PI / 2 - 0.18;
    band.position.set(0, 0.12, 0.02);
    this.head.add(band);

    const gem = this.mesh(new THREE.OctahedronGeometry(0.055, 0), gold);
    gem.position.set(0, 0.15, 0.245);
    gem.scale.set(1.1, 0.75, 0.55);
    this.head.add(gem);

    const ribGeo = this.trackGeo(new THREE.BoxGeometry(0.06, 0.018, 0.34));
    ribGeo.translate(0, 0, -0.17);
    this.ribbonL.geometry = ribGeo;
    this.ribbonL.material = red;
    this.ribbonL.position.set(-0.08, 0.13, -0.2);
    this.ribbonR.geometry = ribGeo;
    this.ribbonR.material = gold;
    this.ribbonR.position.set(0.08, 0.12, -0.2);
    this.head.add(this.ribbonL, this.ribbonR);

    // Articulated legs (4 corners).
    const makeLeg = (x: number, z: number): THREE.Group => {
      const g = new THREE.Group();
      g.position.set(x, -0.1, z);
      const upper = this.mesh(new THREE.CapsuleGeometry(0.09, 0.32, 6, 10), coat);
      upper.position.y = -0.2;
      g.add(upper);
      const lower = this.mesh(new THREE.CapsuleGeometry(0.068, 0.26, 6, 10), cream);
      lower.position.y = -0.44;
      g.add(lower);
      const paw = this.mesh(new THREE.SphereGeometry(0.085, 8, 6), cream);
      paw.position.set(0, -0.58, 0.05);
      paw.scale.set(1.0, 0.65, 1.3);
      g.add(paw);
      const legSpot = new THREE.Mesh(spotGeo, spot);
      legSpot.position.set(Math.sign(x) * 0.065, -0.16, 0);
      legSpot.scale.setScalar(0.65);
      g.add(legSpot);
      this.body.add(g);
      return g;
    };

    this.legs = {
      fl: makeLeg(-0.19, 0.34),
      fr: makeLeg(0.19, 0.34),
      bl: makeLeg(-0.2, -0.34),
      br: makeLeg(0.2, -0.34),
    };

    // Long spotted balancing tail.
    this.tail.position.set(0, 0.05, -0.54);
    this.body.add(this.tail);
    const tailSeg1 = this.mesh(new THREE.CapsuleGeometry(0.055, 0.55, 6, 10), coat);
    tailSeg1.rotation.x = Math.PI * 0.42;
    tailSeg1.position.set(0, 0.08, -0.28);
    this.tail.add(tailSeg1);
    const tailTip = this.mesh(new THREE.SphereGeometry(0.072, 8, 6), cream);
    tailTip.position.set(0, 0.16, -0.6);
    this.tail.add(tailTip);
    for (let i = 0; i < 3; i++) {
      const ts = new THREE.Mesh(spotGeo, spot);
      ts.position.set(0, 0.05 + i * 0.04, -0.18 - i * 0.14);
      ts.scale.set(0.85, 0.6, 0.85);
      this.tail.add(ts);
    }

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

  /** Bounding cheetah gallop animation. Zero allocations. */
  updateRun(dt: number, speed: number, jumpY = 0): void {
    const rate = Math.max(4, speed * 1.15);
    this.phase += dt * rate;
    const s = Math.sin(this.phase);
    const c = Math.cos(this.phase);
    const air = jumpY > 0.06;

    // Bounding stride: front legs swing forward together while hind legs drive back.
    const stride = air ? 0.85 : 0.92;
    this.legs.fl.rotation.x = air ? -0.75 : s * stride;
    this.legs.fr.rotation.x = air ? -0.62 : Math.sin(this.phase + 0.35) * stride;
    this.legs.bl.rotation.x = air ? 0.72 : -s * stride;
    this.legs.br.rotation.x = air ? 0.6 : -Math.sin(this.phase + 0.35) * stride;

    this.body.position.y = 0.72 + (air ? 0.05 : Math.abs(c) * 0.14);
    this.body.rotation.x = air ? -0.18 : c * 0.14;
    this.head.rotation.x = -this.body.rotation.x * 0.75;
    this.head.rotation.y = Math.sin(this.phase * 0.5) * 0.08;

    this.tail.rotation.x = -0.1 + c * 0.22;
    this.tail.rotation.y = Math.sin(this.phase * 0.7) * 0.26;
    this.ribbonL.rotation.y = 0.25 + Math.sin(this.phase * 1.8) * 0.22;
    this.ribbonR.rotation.y = -0.25 + Math.cos(this.phase * 1.9) * 0.22;
  }

  /** Cheerful bouncing idle animation for the Kota Botanica portal & finish pose. */
  updateIdle(dt: number): void {
    this.phase += dt * 3.4;
    const b = Math.sin(this.phase);
    this.body.position.y = 0.72 + Math.max(0, b) * 0.08;
    this.body.rotation.x = Math.sin(this.phase * 0.5) * 0.04;
    this.head.rotation.y = Math.sin(this.phase * 0.7) * 0.22;
    this.head.rotation.x = -0.06 + Math.sin(this.phase) * 0.06;
    this.legs.fl.rotation.x = Math.max(0, b) * -0.55; // friendly paw bounce
    this.legs.fr.rotation.x = 0;
    this.legs.bl.rotation.x = 0;
    this.legs.br.rotation.x = 0;
    this.tail.rotation.y = Math.sin(this.phase * 1.4) * 0.45;
    this.tail.rotation.x = 0.12;
    this.ribbonL.rotation.y = 0.18 + Math.sin(this.phase * 1.3) * 0.14;
    this.ribbonR.rotation.y = -0.18 + Math.cos(this.phase * 1.2) * 0.14;
  }

  dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
  }
}
