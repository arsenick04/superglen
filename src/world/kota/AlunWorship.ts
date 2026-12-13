import * as THREE from 'three';
import type { LevelContext } from '../Level';
import { WORSHIP_SITES, type WorshipSite } from './CityLandmarks';
import { groundY } from './CityTerrain';

// ---- Lightweight merged geometry builder (zero per-frame alloc) --------------------------------------------------------------

interface Buf {
  pos: number[];
  nrm: number[];
  col: number[];
  idx: number[];
}

const tmpC = new THREE.Color();
const tmpV = new THREE.Vector3();
const tmpN = new THREE.Vector3();
const tmpM = new THREE.Matrix4();
const tmpNM = new THREE.Matrix3();
const tmpQ = new THREE.Quaternion();
const tmpS = new THREE.Vector3();
const tmpP = new THREE.Vector3();
const tmpE = new THREE.Euler();

function pushGeo(
  buf: Buf,
  geo: THREE.BufferGeometry,
  colorHex: number,
  px: number, py: number, pz: number,
  rx = 0, ry = 0, rz = 0,
  sx = 1, sy = 1, sz = 1,
): void {
  tmpC.setHex(colorHex);
  tmpP.set(px, py, pz);
  tmpE.set(rx, ry, rz);
  tmpQ.setFromEuler(tmpE);
  tmpS.set(sx, sy, sz);
  tmpM.compose(tmpP, tmpQ, tmpS);
  tmpNM.getNormalMatrix(tmpM);

  const gPos = geo.attributes.position as THREE.BufferAttribute;
  const gNrm = geo.attributes.normal as THREE.BufferAttribute;
  const base = buf.pos.length / 3;
  for (let i = 0; i < gPos.count; i++) {
    tmpV.fromBufferAttribute(gPos, i).applyMatrix4(tmpM);
    buf.pos.push(tmpV.x, tmpV.y, tmpV.z);
    tmpN.fromBufferAttribute(gNrm, i).applyMatrix3(tmpNM).normalize();
    buf.nrm.push(tmpN.x, tmpN.y, tmpN.z);
    buf.col.push(tmpC.r, tmpC.g, tmpC.b);
  }
  const gi = geo.index;
  if (gi) {
    for (let i = 0; i < gi.count; i++) buf.idx.push(base + gi.getX(i));
  } else {
    for (let i = 0; i < gPos.count; i++) buf.idx.push(base + i);
  }
}

function makeBufMesh(buf: Buf, mat: THREE.Material, name: string, castShadow: boolean): THREE.Mesh {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(buf.nrm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(buf.col, 3));
  geo.setIndex(buf.idx);
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = !castShadow ? false : true;
  return mesh;
}

/** Transform helper placing parts in local space of a worship site `(s.x, y0, s.z)` rotated by `s.yaw`. */
function makePlacer(s: WorshipSite, y0: number) {
  const cos = Math.cos(s.yaw);
  const sin = Math.sin(s.yaw);
  return {
    add(buf: Buf, geo: THREE.BufferGeometry, col: number, lx: number, ly: number, lz: number, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0): void {
      const wx = s.x + lx * cos + lz * sin;
      const wz = s.z - lx * sin + lz * cos;
      pushGeo(buf, geo, col, wx, y0 + ly, wz, rx, s.yaw + ry, rz, sx, sy, sz);
    },
  };
}

export function mountAlunWorship(ctx: LevelContext): void {
  const lit: Buf = { pos: [], nrm: [], col: [], idx: [] };
  const glow: Buf = { pos: [], nrm: [], col: [], idx: [] };

  const box1 = new THREE.BoxGeometry(1, 1, 1);
  const cyl1 = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
  const cone4 = new THREE.ConeGeometry(0.71, 1, 4); // square pyramid rotated 45 deg
  cone4.rotateY(Math.PI / 4);
  const domeGeo = new THREE.SphereGeometry(0.5, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const sph1 = new THREE.SphereGeometry(0.5, 10, 8);
  const torus1 = new THREE.TorusGeometry(0.5, 0.14, 8, 16, Math.PI * 1.45);

  const CREAM = 0xfaf3e3;
  const STONE = 0xe4dac6;
  const GOLD = 0xf4c430;

  for (const s of WORSHIP_SITES) {
    const y0 = groundY(s.x, s.z);
    const P = makePlacer(s, y0);
    const rot = { x: 0, y: Math.sin(s.yaw / 2), z: 0, w: Math.cos(s.yaw / 2) };
    const cosY = Math.cos(s.yaw);
    const sinY = Math.sin(s.yaw);
    const worldAt = (lx: number, ly: number, lz: number) => ({
      x: s.x + lx * cosY + lz * sinY,
      y: y0 + ly,
      z: s.z - lx * sinY + lz * cosY,
    });
    const addBox = (lx: number, ly: number, lz: number, hx: number, hy: number, hz: number) => {
      ctx.physics.addFixedCuboid({ x: hx, y: hy, z: hz }, worldAt(lx, ly, lz), rot);
    };
    const addCyl = (lx: number, ly: number, lz: number, r: number, h: number) => {
      ctx.physics.addFixedCylinder(h / 2, r, worldAt(lx, ly, lz));
    };

    if (s.id === 'masjid') {
      // ---- 1. MASJID RAYA BOTANICA (NW Alun-Alun) ----
      const EMERALD = 0x1f8a5b;
      const EMERALD_LIGHT = 0x2fb377;
      // Stone courtyard plinth + front steps facing Alun-Alun (+z local)
      P.add(lit, box1, STONE, 0, 0.22, 0, 9.2, 0.44, 9.2);
      P.add(lit, box1, STONE, 0, 0.11, 4.9, 4.2, 0.22, 0.8);
      // Main ivory prayer hall
      P.add(lit, box1, CREAM, 0, 2.35, -0.4, 7.6, 3.85, 7.4);
      // Emerald ornamental frieze & parapet crown
      P.add(lit, box1, EMERALD, 0, 4.35, -0.4, 7.9, 0.34, 7.7);
      P.add(lit, box1, GOLD, 0, 4.56, -0.4, 8.0, 0.12, 7.8);
      // Front arched veranda portico + 4 slender pillars
      P.add(lit, box1, CREAM, 0, 3.65, 3.8, 5.2, 0.4, 1.4);
      P.add(lit, box1, EMERALD, 0, 3.92, 3.8, 5.4, 0.2, 1.5);
      for (const px of [-2.2, -0.85, 0.85, 2.2]) {
        P.add(lit, cyl1, CREAM, px, 2.0, 4.15, 0.3, 3.2, 0.3);
        P.add(lit, box1, GOLD, px, 3.45, 4.15, 0.38, 0.14, 0.38);
      }
      // Grand central emerald dome (kubah) on octagonal cream drum + golden crescent spire
      P.add(lit, cyl1, CREAM, 0, 5.05, -0.4, 4.8, 0.95, 4.8);
      P.add(lit, cyl1, GOLD, 0, 5.55, -0.4, 5.0, 0.14, 5.0);
      P.add(lit, domeGeo, EMERALD, 0, 5.55, -0.4, 4.9, 4.4, 4.9);
      P.add(lit, cyl1, GOLD, 0, 8.1, -0.4, 0.1, 1.1, 0.1);
      P.add(glow, torus1, 0xffe066, 0, 8.72, -0.4, 0.55, 0.55, 0.55, 0, 0, 0.65);
      // Four cute corner mini-domes
      for (const [cx, cz] of [[-3.1, -3.4], [3.1, -3.4], [-3.1, 2.6], [3.1, 2.6]]) {
        P.add(lit, domeGeo, EMERALD_LIGHT, cx, 4.6, cz, 1.5, 1.35, 1.5);
        P.add(lit, cyl1, GOLD, cx, 5.42, cz, 0.06, 0.42, 0.06);
      }
      // Tall corner Minaret (Menara Masjid) at front-left (clear of prayer hall & portico walls!)
      P.add(lit, box1, CREAM, -4.05, 2.5, 3.85, 1.48, 4.6, 1.48);
      P.add(lit, cyl1, CREAM, -4.05, 6.6, 3.85, 1.22, 4.0, 1.22);
      P.add(lit, cyl1, EMERALD, -4.05, 7.6, 3.85, 1.62, 0.36, 1.62);
      P.add(lit, cyl1, GOLD, -4.05, 8.65, 3.85, 1.32, 0.16, 1.32);
      P.add(lit, domeGeo, EMERALD, -4.05, 8.7, 3.85, 1.35, 1.55, 1.35);
      P.add(lit, cyl1, GOLD, -4.05, 9.75, 3.85, 0.07, 0.65, 0.07);
      // Warm arched glowing windows & entrance door
      P.add(lit, box1, 0x6b4423, 0, 1.55, 3.34, 1.8, 2.3, 0.14);
      for (const wx of [-2.4, 2.4]) {
        P.add(glow, box1, 0xfff0b8, wx, 2.2, 3.35, 0.95, 1.65, 0.08);
      }
      for (const wz of [-2.4, -0.4, 1.6]) {
        P.add(glow, box1, 0xfff0b8, -3.84, 2.25, wz, 0.08, 1.6, 0.95);
        P.add(glow, box1, 0xfff0b8, 3.84, 2.25, wz, 0.08, 1.6, 0.95);
      }
      // Solid Rapier colliders: prayer hall + central drum/kubah (stepped cylinders) + tall minaret + corner domes!
      addBox(0, 2.3, 0, 4.5, 2.3, 4.5);
      addCyl(0, 5.05, -0.4, 2.45, 1.0);
      addCyl(0, 6.05, -0.4, 2.32, 1.0);
      addCyl(0, 6.95, -0.4, 1.85, 0.8);
      addCyl(0, 7.55, -0.4, 1.15, 0.5);
      addCyl(-4.05, 4.85, 3.85, 0.78, 9.7);
      for (const [cx, cz] of [[-3.1, -3.4], [3.1, -3.4], [-3.1, 2.6], [3.1, 2.6]]) {
        addCyl(cx, 4.95, cz, 0.72, 0.75);
      }
    } else if (s.id === 'gereja') {
      // ---- 2. GEREJA BOTANICA (SW Alun-Alun — Bandung Heritage White Church) ----
      const SLATE = 0x4a6fa5;
      const WHITE = 0xfdfaf3;
      const WOOD = 0x7c4a2d;
      // Stone steps & foundation
      P.add(lit, box1, STONE, 0, 0.22, 0, 8.4, 0.44, 10.2);
      P.add(lit, box1, STONE, 0, 0.11, 5.4, 3.6, 0.22, 0.8);
      // Main nave body
      P.add(lit, box1, WHITE, 0, 2.45, -0.4, 7.2, 4.1, 8.8);
      // Classic pitched roof (two angled slabs with slight length stagger to avoid gable ridge coplanar flicker)
      P.add(lit, box1, SLATE, -1.95, 5.35, -0.4, 4.4, 0.26, 9.32, 0, 0, 0.56);
      P.add(lit, box1, SLATE, 1.95, 5.35, -0.4, 4.4, 0.26, 9.26, 0, 0, -0.56);
      // Front & rear gable triangular infill
      P.add(lit, cone4, WHITE, 0, 5.4, 3.9, 6.9, 2.1, 0.35);
      P.add(lit, cone4, WHITE, 0, 5.4, -4.7, 6.9, 2.1, 0.35);
      // Tall front Bell Tower & Steeple (Menara Lonceng)
      P.add(lit, box1, WHITE, 0, 5.2, 3.4, 2.6, 5.8, 2.4);
      P.add(lit, box1, STONE, 0, 8.15, 3.4, 2.85, 0.22, 2.65);
      P.add(lit, cone4, SLATE, 0, 9.8, 3.4, 2.55, 3.2, 2.55);
      // Radiant golden cross on top of the steeple (non-coplanar bars!)
      P.add(glow, box1, 0xffe066, 0, 11.95, 3.4, 0.18, 1.35, 0.19);
      P.add(glow, box1, 0xffe066, 0, 12.18, 3.4, 0.85, 0.18, 0.16);
      // Warm double entrance doors + rose stained-glass window
      P.add(lit, box1, WOOD, 0, 1.55, 4.62, 1.85, 2.35, 0.18);
      P.add(lit, box1, STONE, 0, 2.85, 4.66, 2.25, 0.28, 0.26);
      P.add(glow, cyl1, 0x8bd8ff, 0, 4.55, 4.64, 1.55, 0.12, 1.55, Math.PI / 2, 0, 0);
      P.add(glow, cyl1, 0xffe699, 0, 4.55, 4.68, 0.85, 0.12, 0.85, Math.PI / 2, 0, 0);
      // Tall stained-glass lancet windows along both sides
      for (const wz of [-3.0, -0.8, 1.4]) {
        P.add(glow, box1, 0x9fe0ff, -3.64, 2.55, wz, 0.08, 2.05, 0.82);
        P.add(glow, box1, 0x9fe0ff, 3.64, 2.55, wz, 0.08, 2.05, 0.82);
      }
      // Solid Rapier colliders: nave + pitched roof + bell tower + steeple!
      addBox(0, 2.4, 0, 4.1, 2.4, 5.0);
      addBox(0, 5.25, -0.4, 3.4, 0.65, 4.6);
      addBox(0, 6.1, -0.4, 1.75, 0.5, 4.6);
      addBox(0, 5.2, 3.4, 1.38, 2.95, 1.28);
      addBox(0, 9.0, 3.4, 1.05, 0.85, 1.05);
      addBox(0, 10.55, 3.4, 0.55, 0.75, 0.55);
    } else if (s.id === 'wihara') {
      // ---- 3. WIHARA DAMAI (NE Alun-Alun — Red & Gold Pagoda Pavilion) ----
      const CRIMSON = 0xc92a2a;
      const ROOF_RED = 0xa61e1e;
      const IVORY = 0xfef5e4;
      // Warm tiered stone terrace & entrance stairs
      P.add(lit, box1, STONE, 0, 0.28, 0, 8.4, 0.56, 8.0);
      P.add(lit, box1, STONE, 0, 0.14, 4.35, 3.4, 0.28, 0.9);
      // Crimson-and-ivory sanctuary hall
      P.add(lit, box1, IVORY, 0, 2.05, -0.2, 6.2, 3.0, 5.8);
      P.add(lit, box1, CRIMSON, 0, 3.45, -0.2, 6.5, 0.36, 6.1);
      // Iconic red veranda columns around the hall
      for (const [px, pz] of [[-3.4, 3.1], [-1.3, 3.1], [1.3, 3.1], [3.4, 3.1], [-3.4, -3.3], [3.4, -3.3]]) {
        P.add(lit, cyl1, CRIMSON, px, 2.0, pz, 0.34, 3.0, 0.34);
        P.add(lit, box1, STONE, px, 0.65, pz, 0.5, 0.26, 0.5);
      }
      // Tier 1 sweeping pagoda roof + proud golden ridge trim (clear of roof base edges)
      P.add(lit, cone4, ROOF_RED, 0, 4.58, -0.1, 9.2, 1.85, 8.6);
      P.add(lit, box1, GOLD, 0, 3.66, -0.1, 9.3, 0.14, 8.7);
      // Upper clerestory & Tier 2 pagoda roof + golden lotus finial
      P.add(lit, box1, CRIMSON, 0, 5.45, -0.1, 4.4, 1.15, 4.1);
      P.add(lit, cone4, ROOF_RED, 0, 6.88, -0.1, 6.2, 1.75, 5.8);
      P.add(lit, box1, GOLD, 0, 6.0, -0.1, 6.3, 0.14, 5.9);
      P.add(glow, sph1, 0xffd43b, 0, 7.85, -0.1, 0.72, 0.85, 0.72);
      P.add(lit, cyl1, GOLD, 0, 8.45, -0.1, 0.1, 0.65, 0.1);
      // Red lacquered double doors + hanging glowing festival lanterns!
      P.add(lit, box1, CRIMSON, 0, 1.65, 2.75, 1.85, 2.2, 0.16);
      P.add(lit, box1, GOLD, 0, 2.85, 2.8, 2.2, 0.42, 0.14);
      for (const lx of [-2.4, 0, 2.4]) {
        P.add(glow, sph1, 0xff5a36, lx, 3.15, 3.65, 0.45, 0.56, 0.45);
        P.add(lit, box1, GOLD, lx, 3.46, 3.65, 0.22, 0.08, 0.22);
      }
      // Solid Rapier colliders: sanctuary + Tier 1 pagoda roof + clerestory + Tier 2 pagoda roof!
      addBox(0, 2.2, 0, 4.1, 2.2, 3.9);
      addBox(0, 4.25, -0.1, 4.35, 0.65, 4.05);
      addBox(0, 5.75, -0.1, 2.8, 0.9, 2.6);
      addBox(0, 7.15, -0.1, 1.45, 0.65, 1.35);
    } else {
      // ---- 4. PURA TAMAN BOTANICA (SE Alun-Alun — Nusantara Balinese Candi Bentar & Meru) ----
      const TERRA = 0xc86446;
      const SANDSTONE = 0xd9b382;
      const MERU_DARK = 0x3b3532;
      // Warm sandstone courtyard platform & cleanly mitered perimeter walls (zero corner overlap!)
      P.add(lit, box1, SANDSTONE, 0, 0.25, 0, 8.2, 0.5, 7.8);
      P.add(lit, box1, TERRA, -3.9, 1.0, -0.26, 0.36, 1.1, 6.52);
      P.add(lit, box1, TERRA, 3.9, 1.0, -0.26, 0.36, 1.1, 6.52);
      P.add(lit, box1, TERRA, 0, 1.0, -3.7, 8.16, 1.1, 0.36);
      // Iconic Split Gateway (Candi Bentar) at the front entrance (+z local)!
      for (const sd of [-1, 1]) {
        P.add(lit, box1, TERRA, sd * 1.95, 1.45, 3.35, 1.35, 2.2, 1.15);
        P.add(lit, box1, SANDSTONE, sd * 1.95, 2.6, 3.35, 1.5, 0.24, 1.3);
        P.add(lit, box1, TERRA, sd * 2.08, 3.35, 3.35, 1.05, 1.3, 0.95);
        P.add(lit, box1, SANDSTONE, sd * 2.18, 4.15, 3.35, 0.85, 0.22, 0.8);
        P.add(lit, cone4, TERRA, sd * 2.22, 4.75, 3.35, 0.72, 1.0, 0.72);
      }
      // Central 3-tiered Meru Shrine at the heart of the Pura courtyard!
      P.add(lit, box1, TERRA, 0, 1.35, -1.15, 3.4, 1.75, 3.4);
      P.add(lit, box1, SANDSTONE, 0, 2.3, -1.15, 3.65, 0.22, 3.65);
      P.add(lit, box1, GOLD, 0, 1.45, 0.6, 1.15, 1.55, 0.14);
      // 3 stacked tiered dark-ijuk Meru roofs tapering skyward
      P.add(lit, cone4, MERU_DARK, 0, 3.4, -1.15, 4.8, 1.7, 4.8);
      P.add(lit, box1, TERRA, 0, 4.25, -1.15, 2.1, 0.65, 2.1);
      P.add(lit, cone4, MERU_DARK, 0, 5.2, -1.15, 3.65, 1.45, 3.65);
      P.add(lit, box1, TERRA, 0, 5.95, -1.15, 1.45, 0.55, 1.45);
      P.add(lit, cone4, MERU_DARK, 0, 6.75, -1.15, 2.6, 1.25, 2.6);
      P.add(glow, cyl1, 0xffd43b, 0, 7.65, -1.15, 0.18, 0.72, 0.18);
      // Two small ceremonial golden umbrellas (Tedung) flanking the shrine!
      for (const sd of [-1, 1]) {
        P.add(lit, cyl1, GOLD, sd * 2.6, 1.9, 0.9, 0.08, 2.8, 0.08);
        P.add(glow, cone4, 0xffd43b, sd * 2.6, 3.35, 0.9, 1.1, 0.45, 1.1);
      }
      // Solid Rapier colliders: courtyard + Candi Bentar split gate towers + 3-tiered Meru shrine!
      addBox(0, 1.8, 0, 3.9, 1.8, 3.7);
      for (const sd of [-1, 1]) addBox(sd * 2.05, 3.25, 3.35, 0.72, 1.75, 0.62);
      addBox(0, 3.35, -1.15, 2.25, 0.78, 2.25);
      addBox(0, 5.05, -1.15, 1.65, 0.8, 1.65);
      addBox(0, 6.6, -1.15, 1.05, 0.72, 1.05);
    }
  }

  box1.dispose();
  cyl1.dispose();
  cone4.dispose();
  domeGeo.dispose();
  sph1.dispose();
  torus1.dispose();

  const litMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0.06 });
  const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

  const litMesh = makeBufMesh(lit, litMat, 'alun-worship-lit', true);
  const glowMesh = makeBufMesh(glow, glowMat, 'alun-worship-glow', false);
  ctx.root.add(litMesh, glowMesh);

  ctx.onDispose(() => {
    litMesh.geometry.dispose();
    litMat.dispose();
    glowMesh.geometry.dispose();
    glowMat.dispose();
  });
}
