import * as THREE from 'three';
import { Quality } from '../../core/Quality';
import { natureAsset, type NatureId } from '../kota/CityNature';

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Sun-baked golden savanna grassland PBR texture + subtle bump map. */
export function makeSavannaGrassTextures(repeatX: number, repeatY: number): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const s = 512;
  const col = document.createElement('canvas');
  col.width = s;
  col.height = s;
  const g = col.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = s;
  bump.height = s;
  const bg = bump.getContext('2d')!;

  g.fillStyle = '#9db852';
  g.fillRect(0, 0, s, s);
  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, s, s);

  const rnd = seeded(90901);

  // Warm sun-dappled dry savanna soil patches & lush olive clusters.
  for (let i = 0; i < 120; i++) {
    const x = rnd() * s;
    const y = rnd() * s;
    const r = 18 + rnd() * 44;
    const warm = rnd() > 0.45;
    const gr = g.createRadialGradient(x, y, 2, x, y, r);
    gr.addColorStop(0, warm ? 'rgba(202, 179, 92, 0.34)' : 'rgba(116, 152, 58, 0.3)');
    gr.addColorStop(1, 'rgba(157, 184, 82, 0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }

  // Fine painted savanna grass tufts & texture grain.
  for (let i = 0; i < 2400; i++) {
    const x = rnd() * s;
    const y = rnd() * s;
    const len = 5 + rnd() * 10;
    const hi = rnd() > 0.5;
    g.strokeStyle = hi ? 'rgba(232, 215, 126, 0.3)' : 'rgba(92, 124, 42, 0.28)';
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rnd() - 0.5) * 5, y - len);
    g.stroke();

    bg.fillStyle = hi ? 'rgba(195,195,195,0.22)' : 'rgba(65,65,65,0.22)';
    bg.fillRect(x, y, 2.5, 4);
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

/** Sun-baked terracotta-ochre dirt track PBR texture with 3-lane running ruts & gravel speckle. */
export function makeSavannaTrackTextures(repeatY: number): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const s = 512;
  const col = document.createElement('canvas');
  col.width = s;
  col.height = s;
  const g = col.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = s;
  bump.height = s;
  const bg = bump.getContext('2d')!;

  // Warm savanna clay base with darker earthen shoulders & bright sun-packed lane centers.
  const base = g.createLinearGradient(0, 0, s, 0);
  base.addColorStop(0.0, '#b56e3a');
  base.addColorStop(0.08, '#d4904d');
  base.addColorStop(0.22, '#e2a65f');
  base.addColorStop(0.36, '#d69550');
  base.addColorStop(0.5, '#e5aa64');
  base.addColorStop(0.64, '#d69550');
  base.addColorStop(0.78, '#e2a65f');
  base.addColorStop(0.92, '#d4904d');
  base.addColorStop(1.0, '#b56e3a');
  g.fillStyle = base;
  g.fillRect(0, 0, s, s);

  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, s, s);

  const rnd = seeded(44112);

  // Subtle dusty soil washes & pebble speckles.
  for (let i = 0; i < 3200; i++) {
    const x = rnd() * s;
    const y = rnd() * s;
    const r = 1 + rnd() * 2.8;
    const light = rnd() > 0.45;
    g.fillStyle = light ? 'rgba(255, 232, 185, 0.2)' : 'rgba(128, 72, 28, 0.22)';
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();

    bg.fillStyle = light ? 'rgba(210,210,210,0.32)' : 'rgba(55,55,55,0.32)';
    bg.fillRect(x, y, r * 1.4, r * 1.4);
  }

  // Natural worn chalk dashed lane dividers baked seamlessly into the track.
  g.fillStyle = 'rgba(255, 246, 218, 0.88)';
  for (const lx of [s * 0.364, s * 0.636]) {
    for (let y = 24; y < s; y += 128) {
      g.beginPath();
      g.roundRect(lx - 5, y, 10, 62, 5);
      g.fill();
    }
  }

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, repeatY);
  map.anisotropy = 4;

  const bumpTex = new THREE.CanvasTexture(bump);
  bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.repeat.set(1, repeatY);
  bumpTex.anisotropy = 4;

  return { map, bump: bumpTex };
}

/** Rich warm sandstone mesa texture with horizontal sedimentary bands. */
export function makeMesaTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#c97b42');
  grad.addColorStop(0.22, '#de9b5c');
  grad.addColorStop(0.45, '#bf6a36');
  grad.addColorStop(0.7, '#d98f52');
  grad.addColorStop(1.0, '#a65e32');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);

  const rnd = seeded(7711);
  for (let i = 0; i < 40; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(255, 224, 178, 0.14)' : 'rgba(92, 42, 16, 0.14)';
    g.fillRect(0, rnd() * 256, 256, 4 + rnd() * 10);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Carved rustic timber bark texture with bold kid-friendly yellow-gold jump chevrons. */
export function makeSavannaLogTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#7a4a23';
  g.fillRect(0, 0, 256, 128);
  const rnd = seeded(5519);
  for (let i = 0; i < 140; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(62, 34, 14, 0.45)' : 'rgba(155, 102, 52, 0.35)';
    g.fillRect(rnd() * 256, rnd() * 128, 22 + rnd() * 44, 3 + rnd() * 4);
  }
  // Bold golden painted chevron bands so a 5-year-old spots jumpable logs instantly.
  g.fillStyle = '#ffd166';
  for (let x = 24; x < 230; x += 48) {
    g.fillRect(x, 0, 18, 128);
    g.fillStyle = '#f97316';
    g.fillRect(x + 18, 0, 6, 128);
    g.fillStyle = '#ffd166';
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export interface SavanaProp {
  id: NatureId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  sx: number;
  sy: number;
  sz: number;
  tint: number;
}

/**
 * Instantiates real preloaded 3D Quaternius MegaKit trees, bushes, grass tufts, and sculpted boulders
 * with warm savanna tints and shadow casting (one InstancedMesh draw call per type!).
 */
export function mountSavanaNature(root: THREE.Group, items: readonly SavanaProp[], disposables: { dispose(): void }[]): void {
  const byId = new Map<NatureId, SavanaProp[]>();
  for (const it of items) {
    let arr = byId.get(it.id);
    if (!arr) {
      arr = [];
      byId.set(it.id, arr);
    }
    arr.push(it);
  }

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  for (const [id, list] of byId.entries()) {
    const asset = natureAsset(id);
    if (asset) {
      const im = new THREE.InstancedMesh(asset.geometry, asset.material, list.length);
      im.castShadow = Quality.shadows && (id === 'tree_a' || id === 'pine_a' || id === 'rock');
      im.receiveShadow = Quality.shadows;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.set(p.sx, p.sy, p.sz);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        color.setHex(p.tint);
        im.setColorAt(i, color);
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      root.add(im);
    } else if (id === 'tree_a') {
      // Fallback only if MegaKit has not finished loading.
      const tGeo = new THREE.CylinderGeometry(0.24, 0.38, 4.0, 8);
      const tMat = new THREE.MeshStandardMaterial({ color: 0x734926, roughness: 0.9 });
      const cGeo = new THREE.DodecahedronGeometry(2.2, 1);
      const cMat = new THREE.MeshStandardMaterial({ color: 0x6b9e3c, roughness: 0.82 });
      disposables.push(tGeo, tMat, cGeo, cMat);
      const trunks = new THREE.InstancedMesh(tGeo, tMat, list.length);
      const crowns = new THREE.InstancedMesh(cGeo, cMat, list.length);
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        dummy.position.set(p.x, p.y + 2.0 * p.sy, p.z);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.set(p.sx, p.sy, p.sz);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
        dummy.position.set(p.x, p.y + 4.3 * p.sy, p.z);
        dummy.scale.set(p.sx * 1.2, p.sy * 0.6, p.sz * 1.2);
        dummy.updateMatrix();
        crowns.setMatrixAt(i, dummy.matrix);
      }
      trunks.instanceMatrix.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = true;
      root.add(trunks, crowns);
    }
  }
}

/** Builds a sculpted flat-top sandstone savanna mesa/butte for the scenic horizon. */
export function buildSavanaMesas(root: THREE.Group, spots: readonly [number, number, number, number][], disposables: { dispose(): void }[]): void {
  const tex = makeMesaTexture();
  const geo = new THREE.CylinderGeometry(11, 20, 14, 11);
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.94, metalness: 0 });
  disposables.push(tex, geo, mat);
  for (const [x, z, sx, sy] of spots) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, 6.2 * sy, z);
    m.scale.set(sx, sy, sx * 0.82);
    m.rotation.y = x * 0.17;
    root.add(m);
  }
}

/** Adds cheerful sagging pennant bunting stretched between two wooden poles overhead. */
export function addOverheadBunting(
  root: THREE.Group,
  halfSpan: number,
  height: number,
  z: number,
  disposables: { dispose(): void }[],
): void {
  const poleGeo = new THREE.CylinderGeometry(0.14, 0.18, height + 0.5, 8);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x7c4a24, roughness: 0.85 });
  const ropePts: THREE.Vector3[] = [];
  for (let i = 0; i <= 10; i++) {
    const u = i / 10;
    const x = -halfSpan + u * halfSpan * 2;
    const sag = Math.sin(u * Math.PI) * 0.72;
    ropePts.push(new THREE.Vector3(x, height - sag, z));
  }
  const ropeCurve = new THREE.CatmullRomCurve3(ropePts);
  const ropeGeo = new THREE.TubeGeometry(ropeCurve, 16, 0.032, 6, false);
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0x4b2e16, roughness: 0.9 });
  const flagGeo = new THREE.ConeGeometry(0.24, 0.52, 3);
  flagGeo.rotateX(Math.PI);
  const colors = [0xff595e, 0xffca3a, 0x00bbf9, 0x8ac926, 0xff924c];
  const flagMats = colors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.48 }));
  disposables.push(poleGeo, poleMat, ropeGeo, ropeMat, flagGeo, ...flagMats);

  for (const sx of [-1, 1]) {
    const p = new THREE.Mesh(poleGeo, poleMat);
    p.position.set(sx * halfSpan, (height + 0.5) / 2, z);
    p.castShadow = Quality.shadows;
    root.add(p);
  }
  root.add(new THREE.Mesh(ropeGeo, ropeMat));

  for (let i = 1; i <= 9; i++) {
    const pt = ropeCurve.getPoint(i / 10);
    const f = new THREE.Mesh(flagGeo, flagMats[i % flagMats.length]);
    f.position.set(pt.x, pt.y - 0.25, pt.z);
    root.add(f);
  }
}
