import * as THREE from 'three';
import type { LevelContext } from '../Level';
import { startGiraffeHarvest } from '../progress';
import { GiraffeModel } from '../minigames/GiraffeModel';

/** Open Alun-Alun Southwest plaza tiles, symmetric to CheetahPortal and clear of all benches/signposts/buildings. */
export const GIRAFFE_PORTAL = { x: -9.8, z: 14.2, yaw: Math.PI * 0.78 } as const;

/** Feet spot just in front of the Orchard Arch when returning to Kota Botanica. */
export const GIRAFFE_RETURN_SPOT = {
  x: GIRAFFE_PORTAL.x + Math.sin(GIRAFFE_PORTAL.yaw) * 3.4,
  y: 0,
  z: GIRAFFE_PORTAL.z + Math.cos(GIRAFFE_PORTAL.yaw) * 3.4,
  yaw: GIRAFFE_PORTAL.yaw + Math.PI,
} as const;

function makeOrchardBanner(bestScore: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#143b24';
    g.strokeStyle = '#ffd166';
    g.lineWidth = 10;
    g.beginPath();
    g.roundRect(6, 6, 500, 180, 26);
    g.fill();
    g.stroke();

    // Cheerful fruit accent dots along the top edge.
    const cols = ['#ef4444', '#ffb703', '#80ed99'];
    for (let i = 0; i < 15; i++) {
      g.fillStyle = cols[i % cols.length];
      g.beginPath();
      g.arc(54 + i * 29, 25, 8, 0, Math.PI * 2);
      g.fill();
    }

    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.font = '900 38px system-ui, "Arial Rounded MT Bold", sans-serif';
    g.lineWidth = 8;
    g.strokeStyle = '#082012';
    g.fillStyle = '#ffe066';
    g.strokeText('PETIK BUAH JERAPAH!', 256, 90);
    g.fillText('PETIK BUAH JERAPAH!', 256, 90);

    g.font = '800 30px system-ui, "Arial Rounded MT Bold", sans-serif';
    g.fillStyle = bestScore > 0 ? '#a7f3d0' : '#ffffff';
    const sub = bestScore > 0 ? `🏆 Rekor: ${bestScore} buah` : 'Ayo Panen di Pohon!';
    g.fillText(sub, 256, 148);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Festive Orchard Arch + friendly waving 3D Jerapah Jangkung in Alun-Alun Kota Botanica.
 * Interacting launches Lomba Petik Buah vs Jerapah Jangkung (`giraffe-harvest`).
 */
export class GiraffePortal {
  private readonly giraffe: GiraffeModel;
  private readonly ring: THREE.Mesh;
  private readonly disposables: { dispose(): void }[] = [];
  private time = 0;
  private launching = false;

  constructor(ctx: LevelContext, isEnabled: () => boolean) {
    const g = new THREE.Group();
    g.position.set(GIRAFFE_PORTAL.x, 0, GIRAFFE_PORTAL.z);
    g.rotation.y = GIRAFFE_PORTAL.yaw;
    ctx.root.add(g);

    const track = <T extends { dispose(): void }>(x: T): T => {
      this.disposables.push(x);
      return x;
    };

    const pillarGeo = track(new THREE.CylinderGeometry(0.18, 0.22, 3.6, 12));
    const pillarMat = track(new THREE.MeshStandardMaterial({ color: 0x22a854, roughness: 0.48 }));
    const goldMat = track(new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.35, metalness: 0.25 }));
    const capGeo = track(new THREE.SphereGeometry(0.28, 12, 10));

    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(pillarGeo, pillarMat);
      p.position.set(sx * 2.38, 1.8, 0);
      p.castShadow = true;
      const cap = new THREE.Mesh(capGeo, goldMat);
      cap.position.set(sx * 2.38, 3.72, 0);
      g.add(p, cap);
    }

    const bannerTex = track(makeOrchardBanner(ctx.save.data.records.giraffeBest));
    const bannerMat = track(new THREE.MeshBasicMaterial({ map: bannerTex }));
    const bannerGeo = track(new THREE.BoxGeometry(4.4, 1.4, 0.22));
    const banner = new THREE.Mesh(bannerGeo, bannerMat);
    banner.position.set(0, 3.45, 0);
    g.add(banner);

    // Glowing emerald harvest pad.
    const padGeo = track(new THREE.CylinderGeometry(1.15, 1.25, 0.08, 28));
    const padMat = track(new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x15803d, emissiveIntensity: 0.35, roughness: 0.45 }));
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(0, 0.04, 0.55);
    g.add(pad);

    const ringGeo = track(new THREE.RingGeometry(1.22, 1.42, 32));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = track(new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    this.ring = new THREE.Mesh(ringGeo, ringMat);
    this.ring.position.set(0, 0.06, 0.55);
    g.add(this.ring);

    // Friendly waving Jerapah Jangkung standing beside the orchard arch.
    this.giraffe = new GiraffeModel(0.68);
    this.giraffe.root.position.set(-1.35, 0, 0.9);
    this.giraffe.root.rotation.y = 0.38;
    g.add(this.giraffe.root);

    const padWorld = new THREE.Vector3(
      GIRAFFE_PORTAL.x + Math.sin(GIRAFFE_PORTAL.yaw) * 0.55,
      0.5,
      GIRAFFE_PORTAL.z + Math.cos(GIRAFFE_PORTAL.yaw) * 0.55,
    );

    ctx.interactions.add({
      position: padWorld,
      radius: 2.8,
      icon: 'hand',
      promptHeight: 1.9,
      enabled: () => !this.launching && isEnabled(),
      onInteract: () => {
        if (this.launching) return;
        this.launching = true;
        ctx.sfx.coin();
        ctx.fx.sparkles.burst(padWorld.x, 0.8, padWorld.z, 26, 2.8, 0x80ed99, { life: 0.8, up: 2.5, gravity: 2 });
        void startGiraffeHarvest(ctx.game, 'kota');
      },
    });

    ctx.onDispose(() => {
      this.giraffe.dispose();
      for (const d of this.disposables) d.dispose();
      this.disposables.length = 0;
    });
  }

  update(dt: number): void {
    this.time += dt;
    this.giraffe.updateIdle(dt);
    const pulse = 1 + 0.06 * Math.sin(this.time * 3.2);
    this.ring.scale.set(pulse, 1, pulse);
  }
}
