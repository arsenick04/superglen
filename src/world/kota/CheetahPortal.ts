import * as THREE from 'three';
import type { LevelContext } from '../Level';
import { startCheetahRace } from '../progress';
import { CheetahModel } from '../minigames/CheetahModel';

/** Open Alun-Alun Southeast plaza tiles, clear of all benches, signposts, buildings, trees, and residents. */
export const CHEETAH_PORTAL = { x: 9.8, z: 14.2, yaw: -Math.PI * 0.78 } as const;

/** Feet spot just in front of the Savanna Race Arch when returning to Kota Botanica. */
export const CHEETAH_RETURN_SPOT = {
  x: CHEETAH_PORTAL.x + Math.sin(CHEETAH_PORTAL.yaw) * 3.4,
  y: 0,
  z: CHEETAH_PORTAL.z + Math.cos(CHEETAH_PORTAL.yaw) * 3.4,
  yaw: CHEETAH_PORTAL.yaw + Math.PI,
} as const;

function makeArchBanner(bestSec: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const g = c.getContext('2d');
  if (g) {
    // Festive savanna gold-and-navy sign with checkered top border.
    g.fillStyle = '#142942';
    g.strokeStyle = '#ffd166';
    g.lineWidth = 10;
    g.beginPath();
    g.roundRect(6, 6, 500, 180, 26);
    g.fill();
    g.stroke();

    // Checkered race stripe along top edge.
    const sq = 22;
    for (let i = 0; i < 20; i++) {
      g.fillStyle = i % 2 === 0 ? '#ffffff' : '#18181b';
      g.fillRect(36 + i * sq, 16, sq, 18);
    }

    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.font = '900 46px system-ui, "Arial Rounded MT Bold", sans-serif';
    g.lineWidth = 8;
    g.strokeStyle = '#071320';
    g.fillStyle = '#ffe066';
    g.strokeText('BALAPAN CHEETAH!', 256, 88);
    g.fillText('BALAPAN CHEETAH!', 256, 88);

    g.font = '800 30px system-ui, "Arial Rounded MT Bold", sans-serif';
    g.fillStyle = bestSec > 0 ? '#72efdd' : '#ffffff';
    const sub = bestSec > 0 ? `🏆 Rekor: ${bestSec.toFixed(2)} dtk` : 'Ayo Lomba Lari!';
    g.fillText(sub, 256, 146);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Festive Savanna Race Arch + animated waving Cheetah Lincah in Alun-Alun Kota Botanica.
 * Interacting launches the 3-lane Balapan Cheetah Lincah mini-game (`cheetah-race`).
 */
export class CheetahPortal {
  private readonly cheetah: CheetahModel;
  private readonly ring: THREE.Mesh;
  private readonly disposables: { dispose(): void }[] = [];
  private time = 0;
  private launching = false;

  constructor(ctx: LevelContext, isEnabled: () => boolean) {
    const g = new THREE.Group();
    g.position.set(CHEETAH_PORTAL.x, 0, CHEETAH_PORTAL.z);
    g.rotation.y = CHEETAH_PORTAL.yaw;
    ctx.root.add(g);

    const track = <T extends { dispose(): void }>(x: T): T => {
      this.disposables.push(x);
      return x;
    };

    const pillarGeo = track(new THREE.CylinderGeometry(0.18, 0.22, 3.6, 12));
    const pillarMat = track(new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.45 }));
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

    const bannerTex = track(makeArchBanner(ctx.save.data.records.cheetahSec));
    const bannerMat = track(new THREE.MeshBasicMaterial({ map: bannerTex }));
    const bannerGeo = track(new THREE.BoxGeometry(4.4, 1.4, 0.22));
    const banner = new THREE.Mesh(bannerGeo, bannerMat);
    banner.position.set(0, 3.45, 0);
    g.add(banner);

    // Glowing savanna start pad on the grass.
    const padGeo = track(new THREE.CylinderGeometry(1.15, 1.25, 0.08, 28));
    const padMat = track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.35, roughness: 0.45 }));
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(0, 0.04, 0.55);
    g.add(pad);

    const ringGeo = track(new THREE.RingGeometry(1.22, 1.42, 32));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = track(new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    this.ring = new THREE.Mesh(ringGeo, ringMat);
    this.ring.position.set(0, 0.06, 0.55);
    g.add(this.ring);

    // Friendly waving Cheetah Lincah standing right beside the arch.
    this.cheetah = new CheetahModel(1.0);
    this.cheetah.root.position.set(1.35, 0, 0.9);
    this.cheetah.root.rotation.y = -0.35;
    g.add(this.cheetah.root);

    // World-space interaction point on the glowing pad.
    const padWorld = new THREE.Vector3(
      CHEETAH_PORTAL.x + Math.sin(CHEETAH_PORTAL.yaw) * 0.55,
      0.5,
      CHEETAH_PORTAL.z + Math.cos(CHEETAH_PORTAL.yaw) * 0.55,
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
        ctx.fx.sparkles.burst(padWorld.x, 0.8, padWorld.z, 26, 2.8, 0xffd166, { life: 0.8, up: 2.5, gravity: 2 });
        void startCheetahRace(ctx.game, 'kota');
      },
    });

    ctx.onDispose(() => {
      this.cheetah.dispose();
      for (const d of this.disposables) d.dispose();
      this.disposables.length = 0;
    });
  }

  update(dt: number): void {
    this.time += dt;
    this.cheetah.updateIdle(dt);
    const pulse = 1 + 0.06 * Math.sin(this.time * 3.2);
    this.ring.scale.set(pulse, 1, pulse);
  }
}
