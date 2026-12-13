import * as THREE from 'three';
import { landscape, paint, panels } from '../InteriorArt';
import { tube } from '../bab1/Round';
import type { Kit } from '../bab1/Kit';
import { HALL, PADS } from './Layout';

function track(g: CanvasRenderingContext2D) {
  const { minX, minZ, maxX, maxZ } = HALL;
  g.scale(g.canvas.width / (maxX - minX), g.canvas.height / (maxZ - minZ));
  g.translate(-minX, -minZ);
  const mat = g.createLinearGradient(minX, 0, maxX, 0);
  mat.addColorStop(0, '#11253d');
  mat.addColorStop(0.5, '#315c75');
  mat.addColorStop(1, '#11253d');
  g.fillStyle = mat;
  g.fillRect(minX, minZ, maxX - minX, maxZ - minZ);
  for (const s of [-1, 1]) {
    g.save();
    g.scale(s, 1);
    for (const [x, width] of [
      [14.7, 1.4],
      [13.5, 0.11],
      [15.8, 0.1],
    ]) {
      g.strokeStyle = width > 1 ? '#df6137' : '#a5d2e1';
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(x, 2);
      g.lineTo(x, -32);
      g.quadraticCurveTo(x, -42, 0, -42 + (14.7 - x));
      g.stroke();
    }
    for (let z = -4; z > -31; z -= 6) {
      g.fillStyle = '#ffdfbc';
      g.beginPath();
      g.moveTo(14.7, z - 0.8);
      g.lineTo(15.3, z + 0.3);
      g.lineTo(14.7, z);
      g.lineTo(14.1, z + 0.3);
      g.fill();
    }
    g.restore();
  }
  g.textAlign = 'center';
  for (const [p, title, tint] of [
    [PADS.fly, '01   TERBANG', '#ffaf41'],
    [PADS.laser, '02   BIDIK', '#ff7952'],
    [PADS.shield, '03   PERISAI', '#50f3ed'],
  ] as const) {
    g.save();
    g.translate(p.x, p.z);
    g.fillStyle = '#142d47';
    g.strokeStyle = tint;
    g.lineWidth = 0.12;
    g.beginPath();
    g.arc(0, 0, p.r, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = '#e4faff';
    g.font = 'bold 0.7px sans-serif';
    g.fillText(title, 0, p.r + 1.48);
    for (let j = 0; j < 60; j++) {
      g.rotate(Math.PI / 30);
      g.fillRect(-0.055, p.r + 0.18, 0.11, j % 5 ? 0.14 : 0.46);
    }
    g.restore();
  }
}

export function arenaArt(root: THREE.Group, kit: Kit) {
  const { minX, minZ, maxX, maxZ } = HALL;
  const windows = [];
  for (const s of [-1, 1]) {
    const x = s * (maxX - 0.15);
    windows.push(new THREE.PlaneGeometry(maxZ - minZ, 5.8).rotateY((-s * Math.PI) / 2).translate(x, 8.6, (maxZ + minZ) / 2));
    for (const y of [0.55, 4.2, 5.55, 11.6]) {
      kit.deco.box([0.38, 0.36, maxZ - minZ], [x, y, -22], 0x344962);
      kit.glow.box([0.4, 0.075, maxZ - minZ], [x, y, -22], y === 4.2 ? 0xff854f : 0x78dfff);
    }
    for (let z = minZ + 3; z < maxZ; z += 8) {
      for (const dy of [0, 0.5]) {
        tube(
          dy ? kit.lit : kit.glow,
          [
            [s * 17.4, 5, z],
            [s * 16.6, 8.2 + dy, z],
            [s * 13, 11 + dy, z],
            [s * 7, 12 + dy, z],
            [0, 12.1 + dy, z],
          ],
          dy ? 0.44 : 0.065,
          dy ? 0x516e89 : 0xc2faff,
          20,
          8,
        );
      }
      for (let i = 0; i < 4; i++)
        kit.deco.box([0.24, 2.8, 0.34], [x, 2.24, z + 1.65 + i * 0.65], i === 0 ? 0xf26433 : 0x47688b, [0.35, 0, 0]);
    }
  }
  panels(
    root,
    paint(1024, 192, (g) => landscape(g, false)),
    windows,
  );
  const surface = paint(768, 1024, track);
  surface.anisotropy = 4;
  panels(root, surface, [
    new THREE.PlaneGeometry(maxX - minX, maxZ - minZ).rotateX(-Math.PI / 2).translate(0, 0.006, (maxZ + minZ) / 2),
  ]);
}
