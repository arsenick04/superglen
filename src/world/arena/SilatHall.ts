import * as THREE from 'three';
import { Combat } from '../../config/combat';
import type { LevelContext } from '../Level';
import { Kit } from '../bab1/Kit';
import { makeMaterials } from '../bab1/Batch';
import { ring, lathe, ball, rbox, softPool } from '../bab1/Round';
import { landscape, paint, panels } from '../InteriorArt';

const GOLD = 0xf6b246, RED = 0xc63a2e, INK = 0x12253f, JADE = 0x76fff0;
const flat = [Math.PI / 2, 0, 0] as const;
const { targetX: x, targetY: y } = Combat.silat.drill;

/** A floating Barongsai drum, levitating above a projector in the Lab. */
export function silatHall(ctx: LevelContext) {
  const { root } = ctx;
  ctx.scene.background = new THREE.Color(0x152a45);
  const key = new THREE.DirectionalLight(0xffe6c0, 2.05);
  key.position.set(-3, 6, 4);
  const rim = new THREE.DirectionalLight(0x80deff, 2.4);
  rim.position.set(2, 3, -4);
  root.add(new THREE.HemisphereLight(0xfff8e9, 0x94a6c7, 1.42), key, rim);

  const hall = new Kit(ctx.physics, makeMaterials(), false);
  hall.solid([28, 0.3, 18], [0, -0.16, 0], INK);
  const mat = paint(1024, 1024, g => {
    const grad = g.createRadialGradient(512, 512, 0, 512, 512, 480);
    grad.addColorStop(0, '#476c80');
    grad.addColorStop(1, '#132839');
    g.fillStyle = grad;
    g.fillRect(0, 0, 1024, 1024);
    g.translate(512, 512);
    for (const r of [146, 153, 235, 248, 255, 339, 365, 456]) {
      g.strokeStyle = r === 248 ? '#ffba57' : r === 235 ? '#d58542' : '#6c9aa6';
      g.lineWidth = r === 248 ? 9 : 2;
      g.beginPath();
      g.arc(0, 0, r, 0, 2 * Math.PI);
      g.stroke();
    }
    for (let i = 0; i < 96; i++) {
      g.rotate(Math.PI / 48);
      g.fillStyle = i % 4 ? '#6aa5aa' : '#f5e1ad';
      g.fillRect(-1.5, 262, 3, i % 4 ? 5 : 13);
    }
  });
  const floor = new THREE.PlaneGeometry(26, 12).rotateX(-Math.PI / 2);
  const uv = floor.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) * 26 / 7.6, 0.5 + (uv.getY(i) - 0.5) * 12 / 7.6);
  }
  panels(root, mat, [floor]);
  panels(root, paint(1536, 512, g => landscape(g, true)), [new THREE.PlaneGeometry(30, 7.2).translate(0, 3.6, -4.5)]);
  for (const h of [0.12, 0.54, 4.28]) {
    hall.deco.box([30, 0.17, 0.23], [0, h, -4.28], INK);
    hall.glow.box([30, 0.026, 0.03], [0, h + 0.07, -4.15], JADE);
  }
  for (const side of [-1, 1]) {
    for (const dx of [2.5, 4.6, 6.7]) {
      const a = dx * side;
      hall.lit.cyl(0.14, 6, [a, 3, -4], 0x662733);
      for (const h of [0.32, 0.62, 3.25, 3.42]) hall.deco.cyl(0.16, 0.07, [a, h, -4], GOLD);
      const k = a - side * 0.44;
      hall.deco.cyl(0.015, 2.6, [k, 3.66, -3.7], INK);
      ball(hall.lit, [0.24, 0.31, 0.24], [k, 2.15, -3.7], RED);
      for (const h of [1.87, 2.43]) hall.glow.cyl(0.12, 0.05, [k, h, -3.7], GOLD);
      hall.deco.cyl(0.028, 0.23, [k, 1.74, -3.7], GOLD);
      ring(hall.glow, 0.24, 0.014, [k, 2.15, -3.7], 0xffd282, flat);
    }
  }
  lathe(hall.lit, [[0.39, 0], [0.39, 0.04], [0.33, 0.10], [0, 0.10]], [x, 0, 0], INK);
  ring(hall.glow, 0.28, 0.015, [x, 0.11, 0], JADE, flat);
  softPool(root, x, 0.014, 0, 0.7, [0.2, 0.9, 1]);
  hall.build(root);

  const drum = new THREE.Group();
  drum.position.set(x, y, 0);
  const kit = new Kit(ctx.physics, makeMaterials(), false);
  const face = [0, 0, Math.PI / 2] as const;
  lathe(kit.lit, [[0,-0.23],[0.34,-0.23],[0.4,-0.16],[0.44,0],[0.4,0.16],[0.34,0.23],[0,0.23]], [0,0,0], RED, undefined, face, 32);
  for (const side of [-1, 1]) {
    kit.deco.cyl(0.347, 0.022, [side * 0.235,0,0], 0xffe2aa, face);
    ring(kit.deco, 0.358, 0.033, [side * 0.219,0,0], GOLD, [0,Math.PI / 2,0]);
    ring(kit.glow, 0.232, 0.013, [side * 0.248,0,0], 0xf25b34, [0,Math.PI / 2,0]);
    for (let i = 0; i < 12; i++) {
      const t = i * Math.PI / 6;
      kit.deco.sph(0.026, [side * 0.148, Math.cos(t) * 0.405, Math.sin(t) * 0.405], GOLD);
    }
  }
  // The glowing seal on the shell is readable even from the side of the lane.
  ball(kit.deco, [0.14, 0.14, 0.034], [0,0,0.43], INK);
  ring(kit.glow, 0.132, 0.014, [0,0,0.452], GOLD);
  rbox(kit.glow, [0.106,0.106,0.02], [0,0,0.47], JADE, 0.018, [0,0,Math.PI / 4], 1);
  kit.build(drum);
  const pulse = new THREE.Mesh(new THREE.TorusGeometry(0.51, 0.018, 6, 48), new THREE.MeshBasicMaterial({ color: JADE }));
  pulse.rotation.y = Math.PI / 2;
  pulse.position.set(x, y, 0);
  const trail = new THREE.Mesh(
    new THREE.SphereGeometry(1, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0xffb23e, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  trail.visible = false;
  root.add(drum, pulse, trail);
  return { drum, pulse, trail };
}
