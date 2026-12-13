import * as THREE from 'three';
import { landscape, paint, panels } from '../InteriorArt';
import type { Kit } from './Kit';
import { HALL_HALF } from './Layout';
import { ring, tube } from './Round';

export function moonHall(root: THREE.Group, kit: Kit) {
  const views = [],
    lights = [];
  const bronze = 0xbd824a;
  for (const s of [-1, 1]) {
    for (const z of [-46, -50, -54]) {
      const x = s * (HALL_HALF - 0.14);
      views.push(new THREE.CircleGeometry(1.05, 40).rotateY((-s * Math.PI) / 2).translate(x, 2.1, z));
      ring(kit.lit, 1.07, 0.105, [x, 2.1, z], 0x452123, [0, Math.PI / 2, 0]);
      ring(kit.deco, 1.025, 0.024, [x - s * 0.1, 2.1, z], bronze, [0, Math.PI / 2, 0]);
      for (const d of [-0.8, -0.6, 0.6, 0.8]) {
        kit.deco.box([0.05, 2 * Math.sqrt(1 - d * d), 0.05], [x - s * 0.05, 2.1, z + d], 0x391e20);
      }
    }
    for (const z of [-45, -50, -55]) lights.push(new THREE.PlaneGeometry(2.9, 2.9).translate(s * 3.2, 3.25, z + 0.36));
    for (const z of [-47, -53]) {
      // Scrolled braces under the eaves, with a second slender brass edge.
      for (const dy of [0, 0.16]) {
        tube(
          kit.deco,
          [
            [4.3 * s, 2.6 + dy, z],
            [3.86 * s, 2.88 + dy, z],
            [3.7 * s, 3.28 + dy, z],
            [2.87 * s, 3.5 + dy, z],
            [2.6 * s, 3.86 + dy, z],
            [0, 4 + dy, z],
          ],
          dy ? 0.16 : 0.04,
          dy ? 0x542824 : bronze,
        );
      }
      for (const r of [0.35, 0.23]) ring(kit.deco, r, 0.037, [3.41 * s, 3.08, z], bronze);
      tube(
        kit.deco,
        [
          [4.2 * s, 3.8, z],
          [2.3 * s, 3.29, z],
          [0, 3.83, z],
        ],
        0.024,
        bronze,
      );
    }
  }
  panels(
    root,
    paint(256, 256, (g) => landscape(g, true)),
    views,
  );
  const glow = panels(
    root,
    paint(128, 128, (g) => {
      const falloff = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      falloff.addColorStop(0, '#ffbd62cc');
      falloff.addColorStop(0.35, '#ff6a273d');
      falloff.addColorStop(1, '#ff591000');
      g.fillStyle = falloff;
      g.fillRect(0, 0, 128, 128);
    }),
    lights,
    true,
  );
  glow.blending = THREE.AdditiveBlending;

  // A single circular seal cut down its centre so both halves ride the sliding door.
  return new THREE.MeshBasicMaterial({
    toneMapped: false,
    map: paint(512, 512, (g) => {
      const lacquer = g.createLinearGradient(0, 0, 512, 512);
      lacquer.addColorStop(0, '#582626');
      lacquer.addColorStop(1, '#251520');
      g.fillStyle = lacquer;
      g.fillRect(0, 0, 512, 512);
      g.translate(256, 256);
      g.strokeStyle = '#e5b565';
      for (const r of [248, 236, 215]) {
        g.lineWidth = r === 248 ? 14 : 3;
        g.beginPath();
        g.arc(0, 0, r, 0, Math.PI * 2);
        g.stroke();
      }
      // Stylized Barongsai brow, muzzle and crest, engraved into the brass seal.
      g.lineWidth = 9;
      for (const side of [-1, 1]) {
        g.save();
        g.scale(side, 1);
        g.stroke(new Path2D('M0 -48 Q28 -88 69 -77 L124 -120 L119 -61 Q152 -22 111 28 Q110 85 0 106 M18 -12 Q53 -57 96 -20 Q71 16 35 7 M0 28 Q35 6 79 46 M0 66 Q41 75 57 57'));
        g.restore();
      }
      g.stroke(new Path2D('M0 -58 L-21 -84 L0 -123 L21 -84 Z'));
      for (let i = 0; i < 48; i++) {
        g.rotate(Math.PI / 24);
        g.strokeRect(218, -8, 14, 16);
      }
    }),
  });
}
