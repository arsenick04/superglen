import * as THREE from 'three';
import { Quality } from '../../core/Quality';

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Soft pale beige / cream beach sand (not yellow) with grain, wind ripples, soft blotches, a bump map and a few muted tiny shells. */
export function makeBeachSandTextures(repeatX = 16, repeatY = 16): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const s = 512;
  const col = document.createElement('canvas');
  col.width = s;
  col.height = s;
  const g = col.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = s;
  bump.height = s;
  const bg = bump.getContext('2d')!;

  g.fillStyle = '#e6d8b8';
  g.fillRect(0, 0, s, s);
  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, s, s);

  // Soft wind-blown sand ripples.
  for (let y = 0; y < s; y += 16) {
    const gr = g.createLinearGradient(0, y, 0, y + 16);
    gr.addColorStop(0, 'rgba(250, 245, 230, 0.24)');
    gr.addColorStop(0.5, 'rgba(176, 156, 124, 0.2)');
    gr.addColorStop(1, 'rgba(250, 245, 230, 0.24)');
    g.fillStyle = gr;
    g.fillRect(0, y, s, 16);

    bg.fillStyle = 'rgba(170,170,170,0.22)';
    bg.fillRect(0, y, s, 6);
    bg.fillStyle = 'rgba(95,95,95,0.22)';
    bg.fillRect(0, y + 8, s, 6);
  }

  const rnd = seeded(41199);
  // Soft low-frequency blotches (damp patches, drifts) so large sand areas are not flat; tiled by wrapping at the edges.
  for (let i = 0; i < 46; i++) {
    const x = rnd() * s;
    const y = rnd() * s;
    const r = 30 + rnd() * 70;
    const dark = rnd() > 0.5;
    for (const ox of [-s, 0, s]) {
      for (const oy of [-s, 0, s]) {
        const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        gr.addColorStop(0, dark ? 'rgba(150, 132, 104, 0.16)' : 'rgba(255, 250, 238, 0.18)');
        gr.addColorStop(1, 'rgba(0, 0, 0, 0)');
        g.fillStyle = gr;
        g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
  }
  for (let i = 0; i < 3600; i++) {
    const x = rnd() * s;
    const y = rnd() * s;
    const k = rnd();
    g.fillStyle = k > 0.6 ? 'rgba(255, 252, 240, 0.38)' : k > 0.15 ? 'rgba(150, 130, 104, 0.3)' : 'rgba(96, 84, 70, 0.34)';
    g.fillRect(x, y, 1.6 + rnd() * 1.4, 1.6 + rnd() * 1.4);
    bg.fillStyle = k > 0.6 ? 'rgba(190,190,190,0.5)' : 'rgba(90,90,90,0.5)';
    bg.fillRect(x, y, 2, 2);
  }

  // Cheerful tiny pastel sea shells & coral flecks.
  const shells = ['#fbf5ea', '#eec4b4', '#e6d3a0', '#d6e8e6'];
  for (let i = 0; i < 32; i++) {
    g.fillStyle = shells[i % shells.length];
    g.beginPath();
    g.arc(rnd() * s, rnd() * s, 2.4 + rnd() * 2.2, 0, Math.PI * 2);
    g.fill();
  }

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.anisotropy = 4;

  const bumpTex = new THREE.CanvasTexture(bump);
  bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.repeat.set(repeatX, repeatY);
  bumpTex.anisotropy = 4;

  return { map, bump: bumpTex };
}

/** Crystal-clear sunlit tropical turquoise ocean water texture with luminous caustics & gentle foam streaks. */
export function makeOceanWaterTextures(repeatX = 4, repeatY = 24): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const s = 512;
  const col = document.createElement('canvas');
  col.width = s;
  col.height = s;
  const g = col.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = s;
  bump.height = s;
  const bg = bump.getContext('2d')!;

  const base = g.createLinearGradient(0, 0, s, 0);
  base.addColorStop(0.0, '#0ea5c6');
  base.addColorStop(0.5, '#22d3ee');
  base.addColorStop(1.0, '#0ea5c6');
  g.fillStyle = base;
  g.fillRect(0, 0, s, s);

  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, s, s);

  const rnd = seeded(52081);
  // Shimmering sunlit underwater caustic rings.
  for (let i = 0; i < 140; i++) {
    const x = rnd() * s;
    const y = rnd() * s;
    const rx = 14 + rnd() * 34;
    const ry = 8 + rnd() * 18;
    g.strokeStyle = rnd() > 0.35 ? 'rgba(204, 251, 255, 0.34)' : 'rgba(255, 255, 255, 0.25)';
    g.lineWidth = 2.4;
    g.beginPath();
    g.ellipse(x, y, rx, ry, rnd() * Math.PI, 0, Math.PI * 2);
    g.stroke();

    bg.strokeStyle = 'rgba(200,200,200,0.3)';
    bg.lineWidth = 3;
    bg.beginPath();
    bg.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    bg.stroke();
  }

  // Subtle horizontal wave shimmer bands.
  for (let y = 24; y < s; y += 64) {
    g.fillStyle = 'rgba(255, 255, 255, 0.16)';
    g.fillRect(0, y, s, 6);
  }

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.anisotropy = 4;

  const bumpTex = new THREE.CanvasTexture(bump);
  bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.repeat.set(repeatX, repeatY);
  bumpTex.anisotropy = 4;

  return { map, bump: bumpTex };
}

/** Builds a sculpted leaning tropical coconut palm tree with curving trunk, lush fronds, & coconuts. */
export function buildCoconutPalm(
  root: THREE.Group,
  x: number,
  z: number,
  yaw: number,
  height: number,
  disposables: { dispose(): void }[],
): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = yaw;

  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.35, height * 0.36, 0),
    new THREE.Vector3(0.85, height * 0.72, 0),
    new THREE.Vector3(1.15, height, 0),
  ]);
  const trunkGeo = new THREE.TubeGeometry(trunkCurve, 10, 0.24, 8, false);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x9c6638, roughness: 0.9 });
  disposables.push(trunkGeo, trunkMat);
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.castShadow = Quality.shadows;
  g.add(trunk);

  const top = trunkCurve.getPoint(1);
  const crown = new THREE.Group();
  crown.position.copy(top);

  const frondGeo = new THREE.BoxGeometry(2.35, 0.08, 0.56);
  frondGeo.translate(1.15, 0, 0);
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x2ea043, roughness: 0.65 });
  const cocoGeo = new THREE.SphereGeometry(0.18, 8, 8);
  const cocoMat = new THREE.MeshStandardMaterial({ color: 0x5c3415, roughness: 0.8 });
  disposables.push(frondGeo, frondMat, cocoGeo, cocoMat);

  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const f = new THREE.Mesh(frondGeo, frondMat);
    f.rotation.y = a;
    f.rotation.z = -0.34 - (i % 2) * 0.14;
    f.castShadow = Quality.shadows;
    crown.add(f);
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const c = new THREE.Mesh(cocoGeo, cocoMat);
    c.position.set(Math.cos(a) * 0.24, -0.22, Math.sin(a) * 0.24);
    crown.add(c);
  }

  g.add(crown);
  root.add(g);
}

/** Builds a cheerful tropical beach parasol + wooden pole + beach towel. */
export function buildBeachUmbrella(
  root: THREE.Group,
  x: number,
  z: number,
  colorHex: number,
  yaw: number,
  disposables: { dispose(): void }[],
): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = yaw;

  const poleGeo = new THREE.CylinderGeometry(0.055, 0.065, 2.55, 8);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xfff8e7, roughness: 0.6 });
  const topGeo = new THREE.ConeGeometry(1.65, 0.68, 10);
  const topMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.55 });
  const towelGeo = new THREE.BoxGeometry(1.4, 0.04, 2.1);
  const towelMat = new THREE.MeshStandardMaterial({ color: 0xfff3b0, roughness: 0.88 });
  disposables.push(poleGeo, poleMat, topGeo, topMat, towelGeo, towelMat);

  const pole = new THREE.Mesh(poleGeo, poleMat);
  pole.position.y = 1.25;
  pole.rotation.z = 0.08;
  const top = new THREE.Mesh(topGeo, topMat);
  top.position.set(-0.1, 2.52, 0);
  top.rotation.z = 0.08;
  top.castShadow = Quality.shadows;
  const towel = new THREE.Mesh(towelGeo, towelMat);
  towel.position.set(0.65, 0.02, 0.1);
  g.add(pole, top, towel);
  root.add(g);
}
