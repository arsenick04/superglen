import * as THREE from 'three';
import { Parkour } from '../config/parkour';
import type { DrumSynth } from '../audio/DrumSynth';
import type { Player } from '../player/Player';
import type { Sparkles } from '../world/bab1/Fx';
import type { GroundRings } from './GroundRings';
import type { BillboardRings } from './BillboardRings';

const GOLD = 0xffc400;
const SPARK_GOLD = 0xffd23f;

/**
 * Everything the child sees and hears around the jump rhythm, driven by `player.events`:
 *  - a ring of light on the ground below that closes in during the last 0.35 s of a fall, pulses inside the good
 *    window and glows gold inside the perfect window (so the child learns when to press)
 *  - the drum note per rhythm jump (DrumSynth), a festive sparkle burst + gold ring on good/perfect, a lion roar at
 *    level 4, the soft boing on big landings
 *  - an air trail of sparkles from level 2 up
 * Pooled and allocation free per frame; the ring's material is the same plain MeshBasicMaterial program as the other
 * rings, so no shader compiles in play (it is shown once for the pre-warm).
 */
const AUTO_BURST = { gravity: 3, life: 0.6 };
const GOOD_BURST = { gravity: 3, life: 0.9, up: 0.9 };
const LION_BURST = { gravity: 1.5, life: 1.2, up: 0.5 };
const KICK_BURST = { gravity: 3.5, life: 0.55, up: 0.6 };
const LAND_DUST = { gravity: 1.6, life: 0.45, up: 0.55 };
const DUST = 0xfff3d6;
const STEP_DUST = 0xf4ebd4;

/** Number of history segments in Superglen's glowing Barongsai flight / high-rhythm ribbon trail. */
const RIBBON_SEGS = 16;

export class RhythmFx {
  private readonly ring: THREE.Mesh;
  private readonly ringMat: THREE.MeshBasicMaterial;
  private ringState = -1;
  private clock = 0;
  private trailAcc = 0;
  private stepAcc = 0;
  private stepSide = 1;
  private warming = false;
  private readonly offs: (() => void)[] = [];
  private readonly feet = new THREE.Vector3();
  /** Wall-kick hint: a curved arrow that always faces the camera, shown at the contact point while a kick is possible. */
  private readonly hint: THREE.Mesh;
  private readonly hintMat: THREE.MeshBasicMaterial;
  private hintShown = false;

  // Pooled Barongsai gold-red ribbon trail (1 draw call, zero per-frame allocations).
  private readonly ribbon: THREE.Mesh;
  private readonly ribbonPos: Float32Array;
  private readonly ribbonPts = new Float32Array(RIBBON_SEGS * 3);
  private ribbonCount = 0;
  private ribbonSampleAcc = 0;

  constructor(
    scene: THREE.Scene,
    private readonly player: Player,
    private readonly sparkles: Sparkles,
    private readonly groundRings: GroundRings,
    private readonly flashes: BillboardRings,
    private readonly bump: () => void,
    private readonly synth: DrumSynth,
    private readonly camera: THREE.Camera,
  ) {
    const geo = new THREE.RingGeometry(0.78, 1, 44);
    geo.rotateX(-Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: Parkour.fx.colorFar,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.ring = new THREE.Mesh(geo, this.ringMat);
    this.ring.visible = false;
    this.ring.frustumCulled = false;
    this.ring.renderOrder = 2;
    scene.add(this.ring);

    this.hintMat = new THREE.MeshBasicMaterial({
      map: makeKickIcon(),
      color: Parkour.wallKick.hint.color,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
      fog: false,
    });
    this.hint = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.hintMat);
    this.hint.visible = false;
    this.hint.frustumCulled = false;
    this.hint.renderOrder = 7;
    scene.add(this.hint);

    // Glowing Barongsai energy ribbon trail (pre-allocated triangle strip via indexed triangles).
    const rGeo = new THREE.BufferGeometry();
    this.ribbonPos = new Float32Array(RIBBON_SEGS * 2 * 3);
    const rCol = new Float32Array(RIBBON_SEGS * 2 * 3);
    const rIdx: number[] = [];
    const cHead = new THREE.Color(0xff4a26);
    const cMid = new THREE.Color(0xffd23f);
    const cTmp = new THREE.Color();
    for (let i = 0; i < RIBBON_SEGS; i++) {
      const t = i / (RIBBON_SEGS - 1);
      const fade = Math.pow(1 - t, 1.65);
      cTmp.copy(cHead).lerp(cMid, Math.min(1, t * 1.4)).multiplyScalar(fade);
      for (let s = 0; s < 2; s++) {
        const o = (i * 2 + s) * 3;
        rCol[o] = cTmp.r;
        rCol[o + 1] = cTmp.g;
        rCol[o + 2] = cTmp.b;
      }
      if (i < RIBBON_SEGS - 1) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        rIdx.push(a, b, c, b, d, c);
      }
    }
    rGeo.setAttribute('position', new THREE.BufferAttribute(this.ribbonPos, 3).setUsage(THREE.DynamicDrawUsage));
    rGeo.setAttribute('color', new THREE.BufferAttribute(rCol, 3));
    rGeo.setIndex(rIdx);
    const rMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    this.ribbon = new THREE.Mesh(rGeo, rMat);
    this.ribbon.visible = false;
    this.ribbon.frustumCulled = false;
    this.ribbon.renderOrder = 4;
    scene.add(this.ribbon);

    const ev = player.events;
    this.offs.push(
      ev.on('rhythmJump', (e) => {
        const perfect = e.quality === 'perfect';
        this.synth.drum(e.level, perfect);
        if (e.level >= Parkour.levels.length - 1 && e.quality !== 'normal') this.synth.cheer();
        if (e.quality === 'normal') return;
        player.getFeetPosition(this.feet);
        this.celebrate(this.feet.x, this.feet.y, this.feet.z, e.level, e.quality);
      }),
      ev.on('land', (e) => {
        if (e.impact >= Parkour.boingMinImpact) this.synth.boing();
        if (e.impact >= 3.2) {
          player.getFeetPosition(this.feet);
          const count = Math.min(10, Math.round(3 + e.impact * 0.45));
          const spread = Math.min(2.6, 1.1 + e.impact * 0.1);
          this.sparkles.burst(this.feet.x, this.feet.y + 0.08, this.feet.z, count, spread, STEP_DUST, LAND_DUST);
        }
      }),
      ev.on('wallKick', (e) => {
        const K = Parkour.wallKick;
        this.synth.drum(K.drumLevel, false);
        this.sparkles.burst(e.x + e.nx * 0.1, e.y, e.z + e.nz * 0.1, K.burst, 2.6, DUST, KICK_BURST);
        this.flashes.spawn(e.x + e.nx * 0.12, e.y, e.z + e.nz * 0.12, 0.7, 0.25, DUST, 0.85);
      }),
    );
  }

  /** Burst + gold ring at the feet when a timed press lands. */
  private celebrate(x: number, y: number, z: number, level: number, quality: 'perfect' | 'good' | 'auto' | 'normal'): void {
    const F = Parkour.fx;
    const top = level >= Parkour.levels.length - 1;
    if (quality === 'auto') {
      this.sparkles.burst(x, y + 0.1, z, 5, 1.8, SPARK_GOLD, AUTO_BURST);
      return;
    }
    const perfect = quality === 'perfect';
    this.groundRings.spawn(x, y, z, perfect ? 2.2 : 1.5, perfect ? 0.45 : 0.35, perfect ? GOLD : 0xfff2a8, perfect ? 1 : 0.8);
    this.sparkles.burst(x, y + 0.15, z, perfect ? F.burstPerfect : F.burstGood, perfect ? 4.2 : 3, perfect ? -1 : SPARK_GOLD, GOOD_BURST);
    if (top) {
      // "Lompat Singa": a roar of sparkles, a big flash and a tiny camera dip.
      this.sparkles.burst(x, y + 0.6, z, F.burstLion, 6, -1, LION_BURST);
      this.flashes.spawn(x, y + 0.7, z, 2.6, 0.5, SPARK_GOLD, 0.95);
      this.bump();
    }
  }

  /** Show the ring for one shader pre-warm frame. */
  warm(on: boolean): void {
    this.warming = on;
    this.hint.visible = on || this.hintShown;
    if (on) {
      this.hint.position.set(0, -500, 0);
      this.hintMat.opacity = 0.5;
    }
    this.ring.visible = on || this.ringState >= 0;
    if (on) {
      this.ring.position.set(0, -500, 0);
      this.ringMat.opacity = 0.5;
    }
    this.ribbon.visible = on || this.ribbonCount >= 2;
  }

  /** Per rendered frame: landing ring, air trail, footstep dust puffs, and Barongsai flight ribbon. */
  update(dt: number): void {
    const p = this.player;
    const F = Parkour.fx;
    this.clock += dt;
    const sg = p.mode === 'superglen';
    const eta = p.landEta;
    const show = sg && !p.grounded && !p.flying && p.hasGroundBelow && eta <= F.ringLead;
    if (show) {
      const W = Parkour.windows;
      const k = 1 - Math.max(0, eta) / F.ringLead;
      const ease = k * k * (3 - 2 * k);
      const state = eta <= W.perfect ? 2 : eta <= W.good ? 1 : 0;
      if (state !== this.ringState) {
        this.ringState = state;
        this.ringMat.color.setHex(state === 2 ? F.colorPerfect : state === 1 ? F.colorGood : F.colorFar);
      }
      const pulse = 0.7 + 0.3 * Math.sin(this.clock * Math.PI * 2 * F.ringPulseHz);
      this.ringMat.opacity = state === 2 ? 0.95 : state === 1 ? 0.45 + 0.35 * pulse : 0.18 + 0.2 * ease;
      this.ring.scale.setScalar(F.ringFar + (F.ringNear - F.ringFar) * ease);
      this.ring.position.set(p.visualPosition.x, p.groundBelowY + 0.06, p.visualPosition.z);
      this.ring.visible = true;
    } else if (this.ringState !== -1) {
      this.ringState = -1;
      this.ring.visible = this.warming;
    }

    // Wall-kick hint: a pulsing curved arrow at the contact point.
    const H = Parkour.wallKick.hint;
    if (sg && p.kickHint) {
      const c = p.kickContact;
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * Math.PI * 2 * H.pulseHz);
      this.hint.position.set(c.px + c.nx * H.offset, c.py + H.lift, c.pz + c.nz * H.offset);
      this.hint.quaternion.copy(this.camera.quaternion);
      this.hint.scale.setScalar(H.size * (0.9 + 0.2 * pulse));
      this.hintMat.opacity = 0.65 + 0.35 * pulse;
      this.hint.visible = true;
      this.hintShown = true;
    } else if (this.hintShown) {
      this.hintShown = false;
      this.hint.visible = this.warming;
    }

    // Soft cartoon footstep dust puffs while sprinting on foot (0 extra draw calls).
    const hSpeed = Math.hypot(p.velocity.x, p.velocity.z);
    if (p.grounded && !p.ride && !p.flying && hSpeed > 3.1 && dt > 0) {
      this.stepAcc += dt * (2.6 + hSpeed * 0.45);
      if (this.stepAcc >= 1) {
        this.stepAcc -= 1;
        this.stepSide = -this.stepSide;
        p.getFeetPosition(this.feet);
        const yaw = p.object.rotation.y;
        const rx = Math.cos(yaw) * 0.14 * this.stepSide;
        const rz = -Math.sin(yaw) * 0.14 * this.stepSide;
        const bx = -Math.sin(yaw) * 0.22;
        const bz = -Math.cos(yaw) * 0.22;
        this.sparkles.spawn(
          this.feet.x + rx + bx,
          this.feet.y + 0.08,
          this.feet.z + rz + bz,
          bx * 1.1 + (Math.random() - 0.5) * 0.4,
          0.55 + Math.random() * 0.35,
          bz * 1.1 + (Math.random() - 0.5) * 0.4,
          STEP_DUST,
          0.32 + Math.random() * 0.12,
          1.2,
        );
      }
    } else {
      this.stepAcc = Math.min(this.stepAcc, 0.5);
    }

    // Air trail from level 2 up.
    const lvl = p.rhythmLevel;
    if (sg && lvl >= F.trailFromLevel && !p.grounded && !p.flying && dt > 0) {
      this.trailAcc += dt * F.trailRate * (lvl - F.trailFromLevel + 1);
      const v = p.visualPosition;
      while (this.trailAcc >= 1) {
        this.trailAcc -= 1;
        const a = Math.random() * Math.PI * 2;
        const r = 0.15 + Math.random() * 0.25;
        this.sparkles.spawn(v.x + Math.cos(a) * r, v.y - 0.35 + Math.random() * 0.5, v.z + Math.sin(a) * r, (Math.random() - 0.5) * 0.4, -0.3 - Math.random() * 0.6, (Math.random() - 0.5) * 0.4, Math.random() < 0.7 ? SPARK_GOLD : 0xfff3d6, 0.5 + Math.random() * 0.3, 0.5);
      }
    } else this.trailAcc = 0;

    // Barongsai glowing ribbon trail while flying or soaring on Lompat Irama 2+.
    const wantRibbon = sg && (p.flying || (!p.grounded && lvl >= 2));
    if (wantRibbon && dt > 0) {
      const v = p.visualPosition;
      const yaw = p.object.rotation.y;
      const hx = v.x - Math.sin(yaw) * 0.25;
      const hy = v.y - 0.08;
      const hz = v.z - Math.cos(yaw) * 0.25;
      if (this.ribbonCount === 0) {
        for (let i = 0; i < RIBBON_SEGS; i++) {
          this.ribbonPts[i * 3] = hx;
          this.ribbonPts[i * 3 + 1] = hy;
          this.ribbonPts[i * 3 + 2] = hz;
        }
        this.ribbonCount = 2;
      } else {
        this.ribbonSampleAcc += dt;
        const step = 0.022;
        if (this.ribbonSampleAcc >= step) {
          this.ribbonSampleAcc = Math.min(this.ribbonSampleAcc - step, step);
          for (let i = RIBBON_SEGS - 1; i > 0; i--) {
            this.ribbonPts[i * 3] = this.ribbonPts[(i - 1) * 3];
            this.ribbonPts[i * 3 + 1] = this.ribbonPts[(i - 1) * 3 + 1];
            this.ribbonPts[i * 3 + 2] = this.ribbonPts[(i - 1) * 3 + 2];
          }
          if (this.ribbonCount < RIBBON_SEGS) this.ribbonCount++;
        }
        this.ribbonPts[0] = hx;
        this.ribbonPts[1] = hy;
        this.ribbonPts[2] = hz;
      }
      // Build camera-facing ribbon strip without allocating vectors.
      const camX = this.camera.position.x;
      const camY = this.camera.position.y;
      const camZ = this.camera.position.z;
      const out = this.ribbonPos;
      for (let i = 0; i < RIBBON_SEGS; i++) {
        const px = this.ribbonPts[i * 3];
        const py = this.ribbonPts[i * 3 + 1];
        const pz = this.ribbonPts[i * 3 + 2];
        const ni = i < RIBBON_SEGS - 1 ? i + 1 : i;
        const pi = i > 0 ? i - 1 : i;
        let tx = this.ribbonPts[pi * 3] - this.ribbonPts[ni * 3];
        let ty = this.ribbonPts[pi * 3 + 1] - this.ribbonPts[ni * 3 + 1];
        let tz = this.ribbonPts[pi * 3 + 2] - this.ribbonPts[ni * 3 + 2];
        const tLen = Math.hypot(tx, ty, tz);
        if (tLen < 1e-4) {
          tx = Math.sin(yaw);
          ty = 0;
          tz = Math.cos(yaw);
        } else {
          tx /= tLen;
          ty /= tLen;
          tz /= tLen;
        }
        const vx = camX - px;
        const vy = camY - py;
        const vz = camZ - pz;
        // Side = normalize(tangent x toCamera)
        let sx = ty * vz - tz * vy;
        let sy = tz * vx - tx * vz;
        let sz = tx * vy - ty * vx;
        const sLen = Math.hypot(sx, sy, sz) || 1;
        const halfW = (p.flying ? 0.26 : 0.2) * (1 - i / (RIBBON_SEGS - 1));
        sx = (sx / sLen) * halfW;
        sy = (sy / sLen) * halfW;
        sz = (sz / sLen) * halfW;
        const o0 = i * 6;
        out[o0] = px + sx;
        out[o0 + 1] = py + sy;
        out[o0 + 2] = pz + sz;
        out[o0 + 3] = px - sx;
        out[o0 + 4] = py - sy;
        out[o0 + 5] = pz - sz;
      }
      (this.ribbon.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      this.ribbon.visible = true;
    } else if (this.ribbonCount > 0) {
      this.ribbonCount = 0;
      this.ribbonSampleAcc = 0;
      this.ribbon.visible = this.warming;
    }
  }

  dispose(): void {
    for (const o of this.offs) o();
    this.offs.length = 0;
    this.ribbon.removeFromParent();
    this.ribbon.geometry.dispose();
    (this.ribbon.material as THREE.Material).dispose();
  }
}

/** A bold curved arrow (white with a dark outline, tinted by the material): "kick off here". */
function makeKickIcon(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  if (g) {
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const arc = (): void => {
      g.beginPath();
      g.arc(64, 70, 36, Math.PI * 0.95, Math.PI * 1.95, false);
    };
    const head = (): void => {
      g.beginPath();
      g.moveTo(100, 94);
      g.lineTo(80, 62);
      g.lineTo(120, 62);
      g.closePath();
    };
    g.strokeStyle = '#3b1d12';
    g.lineWidth = 26;
    arc();
    g.stroke();
    g.lineWidth = 10;
    head();
    g.stroke();
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#ffffff';
    g.lineWidth = 14;
    arc();
    g.stroke();
    head();
    g.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
