import * as THREE from 'three';
import { Quality } from '../../core/Quality';
import type { LevelContext } from '../Level';
import { startSharkSwim } from '../progress';
import { SharkModel } from '../minigames/SharkModel';

/** Northeast Alun-Alun Replay Arch spot (clear of fountain, buildings, Cheetah & Giraffe portals). */
export const SHARK_PORTAL_POS = { x: 9.8, z: -14.2 } as const;
export const SHARK_RETURN_SPOT = { x: 9.8, y: 0, z: -11.4, yaw: 0 } as const;

function makeArchTexture(bestSec: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 176;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#0c4a6e';
    g.strokeStyle = '#72efdd';
    g.lineWidth = 10;
    g.beginPath();
    g.roundRect(6, 6, 500, 164, 24);
    g.fill();
    g.stroke();

    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.font = '900 38px system-ui, "Arial Rounded MT Bold", sans-serif';
    g.lineWidth = 8;
    g.strokeStyle = 'rgba(0,0,0,0.45)';
    g.fillStyle = '#ffe066';
    g.strokeText('BALAP RENANG HIU', 256, 70);
    g.fillText('BALAP RENANG HIU', 256, 70);

    const sub = bestSec > 0 ? `🏆 Rekor: ${bestSec.toFixed(2)} dtk` : 'Tantang Hiu Kilat!';
    g.font = '800 28px system-ui, "Arial Rounded MT Bold", sans-serif';
    g.fillStyle = '#ffffff';
    g.fillText(sub, 256, 130);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Story-gated Alun-Alun Replay Arch for Balap Renang vs Hiu Kilat.
 * Appears only after Chapter 11 (`bab11`) completes (or in sandbox `?free=1`).
 */
export class SharkPortal {
  private readonly shark: SharkModel;
  private readonly ring: THREE.Mesh;
  private readonly disposables: { dispose(): void }[] = [];
  private time = 0;
  private starting = false;

  constructor(ctx: LevelContext, isEnabled: () => boolean) {
    const g = new THREE.Group();
    g.position.set(SHARK_PORTAL_POS.x, 0, SHARK_PORTAL_POS.z);

    const pillarGeo = this.track(new THREE.CylinderGeometry(0.18, 0.22, 3.7, 12));
    const tealMat = this.track(new THREE.MeshStandardMaterial({ color: 0x0891b2, roughness: 0.42 }));
    const goldMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.3, metalness: 0.4 }));
    const capGeo = this.track(new THREE.SphereGeometry(0.28, 12, 10));

    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(pillarGeo, tealMat);
      p.position.set(sx * 1.85, 1.85, 0);
      p.castShadow = Quality.shadows;
      const cap = new THREE.Mesh(capGeo, goldMat);
      cap.position.set(sx * 1.85, 3.82, 0);
      g.add(p, cap);
    }

    const tex = this.track(makeArchTexture(ctx.save.data.records.sharkSec));
    const banner = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(3.7, 1.25, 0.2)),
      this.track(new THREE.MeshBasicMaterial({ map: tex })),
    );
    banner.position.set(0, 3.3, 0);
    g.add(banner);

    // Shimmering ocean ripple pad under Hiu Kilat!
    const poolGeo = this.track(new THREE.CircleGeometry(1.55, 28));
    poolGeo.rotateX(-Math.PI / 2);
    const poolMat = this.track(new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.55 }));
    const pool = new THREE.Mesh(poolGeo, poolMat);
    pool.position.y = 0.03;
    g.add(pool);

    const ringGeo = this.track(new THREE.RingGeometry(1.35, 1.62, 32));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = this.track(new THREE.MeshBasicMaterial({ color: 0x00f5d4, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    this.ring = new THREE.Mesh(ringGeo, ringMat);
    this.ring.position.y = 0.05;
    g.add(this.ring);

    this.shark = new SharkModel(0.86);
    this.shark.root.position.set(0, 0.16, 0);
    this.shark.root.rotation.y = 0.25;
    g.add(this.shark.root);

    ctx.root.add(g);

    ctx.interactions.add({
      position: new THREE.Vector3(SHARK_PORTAL_POS.x, 0.6, SHARK_PORTAL_POS.z + 1.0),
      radius: 2.8,
      icon: 'hand',
      promptHeight: 2.0,
      enabled: () => !this.starting && isEnabled(),
      onInteract: () => {
        if (this.starting) return;
        this.starting = true;
        ctx.sfx.coin();
        ctx.fx.sparkles.burst(SHARK_PORTAL_POS.x, 1.0, SHARK_PORTAL_POS.z, 22, 2.2, 0x00f5d4, { life: 0.7, up: 2.5, gravity: 2 });
        void startSharkSwim(ctx.game, 'kota', false);
      },
    });
    ctx.onDispose(() => this.dispose());
  }

  private track<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    return x;
  }

  update(dt: number): void {
    this.time += dt;
    this.shark.updateIdle(dt);
    this.shark.root.position.y = 0.16 + Math.sin(this.time * 2.4) * 0.08;
    const pulse = 1 + 0.06 * Math.sin(this.time * 3.4);
    this.ring.scale.set(pulse, 1, pulse);
  }

  dispose(): void {
    this.shark.dispose();
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
  }
}
