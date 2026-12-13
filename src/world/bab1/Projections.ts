import * as THREE from 'three';
import { paint, panels } from '../InteriorArt';
import { ring, tube } from './Round';
import type { Kit } from './Kit';

const tau = Math.PI * 2;

// Three different instruments share a single atlas. Nothing on the canvas repaints per frame.
function instruments(g: CanvasRenderingContext2D) {
  const cyan = '#7dfbff',
    amber = '#ffbe58';
  function orbit(x: number, y: number, r: number, h = r, tilt = 0) {
    g.beginPath();
    g.ellipse(x, y, r, h, tilt, 0, tau);
    g.stroke();
  }
  ['BOTANICA   /   TOPOGRAFI', 'BARONGSAI   /   INTI', 'ORBIT   /   RELAI'].forEach((name, index) => {
    g.save();
    g.translate(0, index * 256);
    const bg = g.createRadialGradient(256, 128, 8, 256, 128, 260);
    bg.addColorStop(0, '#105975');
    bg.addColorStop(1, '#05132c');
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 256);
    g.strokeStyle = '#216083';
    for (let i = 0; i < 512; i += 24) {
      for (let j = 40; j < 240; j += 24) g.strokeRect(i, j, 1, 1);
    }
    g.strokeStyle = cyan;
    g.lineWidth = 2;
    g.strokeRect(5, 5, 502, 246);
    g.font = 'bold 15px monospace';
    g.fillStyle = cyan;
    g.fillText(name, 18, 26);
    g.fillStyle = amber;
    g.fillText('SG  /  0' + (index + 1), 418, 26);
    for (let i = 0; i < 2; i++) {
      g.save();
      g.translate(i ? 494 : 18, 44);
      g.scale(i ? -1 : 1, 1);
      for (let j = 0; j < 32; j++) g.fillRect(0, j * 6, j % 5 ? 4 : 14, 1);
      g.restore();
    }
    g.translate(256, 135);
    if (index === 0) {
      for (let j = 0; j < 17; j++) {
        g.beginPath();
        for (let x = -198; x <= 198; x += 3) {
          const a = x * 0.034 + j * 0.13;
          g.lineTo(x, (j - 8) * 9 + 17 * Math.sin(a) + 7 * Math.cos(2 * a) + 3 * Math.sin(6 * a));
        }
        g.stroke();
      }
      g.strokeStyle = amber;
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(-150, 56);
      g.lineTo(-35, -14);
      g.lineTo(80, 17);
      g.lineTo(145, -54);
      g.stroke();
      for (const [x, y] of [
        [-150, 56],
        [-35, -14],
        [80, 17],
        [145, -54],
      ])
        orbit(x, y, 9);
    } else if (index === 1) {
      orbit(0, 0, 99);
      for (const s of [-1, 1]) {
        g.save();
        g.scale(s, 1);
        g.lineWidth = 4;
        g.stroke(
          new Path2D(
            'M0 -44 Q70 -98 86 -27 L114 -61 Q122 -16 76 13 L61 59 Q42 76 0 75 M0 -10 Q12 -38 59 -42 M0 32 Q26 0 50 33 Q68 57 0 48 M0 48 L0 75 M0 -44 L0 -90 Q25 -82 16 -55',
          ),
        );
        orbit(38, -5, 25);
        orbit(36, -6, 11);
        g.strokeStyle = amber;
        g.lineWidth = 2;
        g.stroke(new Path2D('M48 31 L160 -40 H211 M70 54 H181'));
        g.restore();
      }
    } else {
      orbit(0, 0, 87);
      for (let i = 1; i < 5; i++) {
        orbit(0, 0, 17 * i, 87);
        orbit(0, 0, 87, i * 17);
      }
      g.strokeStyle = amber;
      g.lineWidth = 3;
      orbit(0, 0, 191, 35, -0.42);
      orbit(0, 0, 165, 40, 0.52);
      orbit(174, -78, 7);
    }
    g.restore();
  });
}

export class Projections {
  private readonly screens: THREE.MeshBasicMaterial;
  private readonly layers = new THREE.Group();
  private readonly light = new THREE.LineBasicMaterial({
    color: 0x63faff,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

  constructor(root: THREE.Group, kit: Kit) {
    const faces = [];
    for (const s of [-1, 1]) {
      for (const z of [-65.7, -73.8]) {
        const face = new THREE.PlaneGeometry(4.7, 2.35);
        const uv = face.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setY(i, (uv.getY(i) + (z > -70 ? 1 : s < 0 ? 0 : 2)) / 3);
        faces.push(face.rotateY((-s * Math.PI) / 2).translate(s * 6.71, 2.11, z));
      }
      for (const z of [-63, -68.35, -71.1, -76]) {
        tube(
          kit.deco,
          [
            [s * 6.85, -0.9, z],
            [s * 6.85, 3.27, z],
            [s * 5.8, 4.65, z],
            [s * 3.8, 5.32, z],
          ],
          0.16,
          0x496284,
          14,
        );
      }
      // Project from the ceiling over the practice poles, from the floor on the clear side.
      const x = s * 4.28,
        z = -74.1;
      for (const r of [1.28, 1.46]) ring(kit.glow, r, 0.025, [x, s < 0 ? -0.84 : 5.49, z], 0x4adcee, [Math.PI / 2, 0, 0]);
      const lines: number[] = [];
      function arc(r: number, y: number, tilt: number) {
        for (let i = 0; i < 48; i++)
          for (const j of [i, i + 1]) {
            const a = (j * tau) / 48;
            lines.push(r * Math.cos(a), y + r * Math.sin(a) * Math.sin(tilt), r * Math.sin(a) * Math.cos(tilt));
          }
      }
      if (s < 0) {
        for (let j = -6; j <= 6; j++) {
          const a = (j * Math.PI) / 14;
          arc(1.1 * Math.cos(a), 1.1 * Math.sin(a), 0);
        }
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 8;
          for (let j = 0; j < 32; j++)
            for (const k of [j, j + 1]) {
              const r = 1.1 * Math.cos((k * tau) / 32);
              lines.push(r * Math.cos(a), 1.1 * Math.sin((k * tau) / 32), r * Math.sin(a));
            }
        }
        arc(1.65, 0, 0.55);
        arc(1.56, 0, -0.8);
      } else {
        // A floating relief map, sampled as stacked contour lines.
        for (let j = 0; j < 24; j++) {
          for (let i = 0; i < 56; i++)
            for (const k of [i, i + 1]) {
              const a = (k * tau) / 56;
              const r = (1.53 - j * 0.054) * (1 + 0.12 * Math.sin(5 * a + j * 0.23) + 0.09 * Math.sin(9 * a));
              lines.push(Math.cos(a) * r, 0.079 * j - 0.9, Math.sin(a) * r);
            }
        }
      }
      const source = s < 0 ? -2.44 : 3.32;
      const tip = s < 0 ? -1.24 : 1.04;
      for (let j = 0; j < 16; j++) {
        const a = (j * tau) / 16;
        lines.push(Math.cos(a) * 1.25, source, Math.sin(a) * 1.25, Math.cos(a) * 0.86, tip, Math.sin(a) * 0.86);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
      const volume = new THREE.LineSegments(geo, this.light);
      volume.position.set(x, s < 0 ? 1.6 : 2.17, z);
      this.layers.add(volume);
      ring(kit.deco, 2.14, 0.19, [x, 1.63, -75.86], 0x294567);
      ring(kit.glow, 2.04, 0.028, [x, 1.63, -75.65], 0x158bcc);
    }
    for (const r of [3.5, 4.4]) {
      ring(kit.lit, r, 0.19, [0, 4.82, -69], 0x354763, [Math.PI / 2, 0, 0], tau, undefined, 6, 64);
      for (let i = 0; i < 8; i++)
        ring(kit.glow, r, 0.055, [0, 4.63, -69], 0x91faff, [Math.PI / 2, 0, (i * tau) / 8], 0.71, undefined, 6, 10);
    }
    root.add(this.layers);
    this.screens = panels(root, paint(512, 768, instruments), faces);
    this.update(0, 0, 0);
  }

  setVisible(visible: boolean) {
    this.layers.visible = this.screens.visible = visible;
  }

  update(t: number, boot: number, chaos: number) {
    this.screens.color.setScalar(0.19 + 0.81 * boot);
    this.light.opacity = 0.1 + boot * 0.61 + chaos * 0.18 * Math.sin(t * 5);
    this.layers.children[0].rotation.y = t * 0.31;
    this.layers.children[1].rotation.y = -t * 0.21;
  }
}
