import type { SceneryColliders } from './CollisionCells';
import * as THREE from 'three';
import type { LevelContext } from '../Level';
import { CITY_LAYOUT } from './CityData';
import { SAWAH_ZONES } from './CityLandmarks';
import { riverCenterX, riverHalfWidth } from './CityRiver';
import { groundY, terrainHeight } from './CityTerrain';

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
  sx = 1, sy = 1, sz = 1,
  rx = 0, ry = 0, rz = 0,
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
  mesh.receiveShadow = true;
  return mesh;
}

export function mountRegionalScenery(ctx: LevelContext, physics: SceneryColliders): void {
  const lit: Buf = { pos: [], nrm: [], col: [], idx: [] };
  const glass: Buf = { pos: [], nrm: [], col: [], idx: [] };

  const box1 = new THREE.BoxGeometry(1, 1, 1);
  const cyl1 = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
  const cone4 = new THREE.ConeGeometry(0.71, 1, 4);
  cone4.rotateY(Math.PI / 4);
  const cone8 = new THREE.ConeGeometry(0.5, 1, 8);

  // =========================================================================================================================
  // 1. DESA & SAWAH TERASERING (East Pulau Botanica: lush terraced rice paddies, wooden Saung, bamboo groves, scarecrow!)
  // =========================================================================================================================
  const PADDY_GREENS = [0x78c841, 0x89d648, 0x67b838, 0x92db52];
  const BUND_BROWN = 0x9b8259;
  const BAMBOO_GREEN = 0x5c9e3e;
  const BAMBOO_LEAF = 0x4ca338;
  const THATCH = 0xc98845;
  const WOOD = 0x8f5b34;

  for (const sz of SAWAH_ZONES) {
    const tiers = 4;
    const tierW = (sz.x1 - sz.x0) / tiers;
    const lenZ = sz.z1 - sz.z0;
    const midZ = (sz.z0 + sz.z1) * 0.5;

    for (let t = 0; t < tiers; t++) {
      const tx = sz.x0 + (t + 0.5) * tierW;
      const baseY = terrainHeight(tx, midZ);
      // Gentle authentic terraced steps rising slightly inward toward the village!
      const stepY = baseY + (tiers - 1 - t) * 0.16;
      const paddyCol = PADDY_GREENS[t % PADDY_GREENS.length];

      // Earthen terrace retaining bund (pematang sawah — non-overlapping width per tier!)
      pushGeo(lit, box1, BUND_BROWN, tx, stepY - 0.18, midZ, tierW - 0.02, 0.52, lenZ + 0.24 - t * 0.02);
      // Shimmering wet rice-paddy water mirror surface
      pushGeo(glass, box1, 0x6ec9d6, tx, stepY + 0.085, midZ, tierW - 0.55, 0.04, lenZ - 0.65);

      // Transverse cross-bund dividers splitting each terrace into authentic Indonesian petak sawah!
      for (const dz of [-lenZ * 0.25, lenZ * 0.25]) {
        pushGeo(lit, box1, BUND_BROWN, tx, stepY + 0.12, midZ + dz, tierW - 0.12, 0.12, 0.42);
      }

      // Lush rows of slender emerald-lime rice paddy tufts (organic clustered stalks, never blocky cubes!).
      for (let rz = sz.z0 + 1.3; rz <= sz.z1 - 1.3; rz += 1.85) {
        if (Math.abs(rz - sz.saungZ) < 2.6 && Math.abs(tx - sz.saungX) < 2.6) continue;
        for (let rx = tx - tierW * 0.34; rx <= tx + tierW * 0.34; rx += 1.05) {
          const jitter = Math.sin(rx * 2.7 + rz * 1.9) * 0.16;
          const h = 0.48 + (Math.cos(rx + rz) * 0.5 + 0.5) * 0.22;
          const bx = rx + jitter;
          const by = stepY + 0.08 + h * 0.46;
          pushGeo(lit, cone8, paddyCol, bx, by, rz, 0.32, h, 0.32, 0.16, rx * 1.3, -0.12);
          pushGeo(lit, cone8, 0x9ce05a, bx + 0.12, by - 0.04, rz + 0.08, 0.24, h * 0.85, 0.24, -0.18, rz * 1.1, 0.14);
        }
      }
    }

    // Traditional Indonesian wooden Saung (Gazebo Sawah) overlooking the rice terraces!
    const sy = terrainHeight(sz.saungX, sz.saungZ) + 0.48;
    // Wooden stilt deck (walkable!)
    pushGeo(lit, box1, WOOD, sz.saungX, sy + 0.45, sz.saungZ, 3.2, 0.18, 3.2);
    // Corner bamboo stilts & roof posts
    for (const [ox, oz] of [[-1.35, -1.35], [1.35, -1.35], [-1.35, 1.35], [1.35, 1.35]]) {
      pushGeo(lit, cyl1, BAMBOO_GREEN, sz.saungX + ox, sy + 1.35, sz.saungZ + oz, 0.14, 2.8, 0.14);
    }
    // Cozy bamboo railing on 3 sides (open toward west village side)
    pushGeo(lit, box1, BAMBOO_GREEN, sz.saungX + 1.35, sy + 0.92, sz.saungZ, 0.09, 0.1, 2.7);
    pushGeo(lit, box1, BAMBOO_GREEN, sz.saungX, sy + 0.92, sz.saungZ - 1.35, 2.7, 0.1, 0.09);
    pushGeo(lit, box1, BAMBOO_GREEN, sz.saungX, sy + 0.92, sz.saungZ + 1.35, 2.7, 0.1, 0.09);
    // Warm pitched thatched/terracotta Javanese joglo-saung roof
    pushGeo(lit, cone4, THATCH, sz.saungX, sy + 3.45, sz.saungZ, 4.4, 1.55, 4.4);
    // Walkable Rapier collider for the Saung deck so Glen can jump onto it!
    physics.addFixedCuboid({ x: 1.6, y: 0.3, z: 1.6 }, { x: sz.saungX, y: sy + 0.25, z: sz.saungZ });

    // Cheerful Orang-orangan Sawah (Indonesian Scarecrow with caping hat!) in the middle of the paddy!
    const scX = sz.x0 + 9.8;
    const scZ = midZ + (sz.z0 < 0 ? 5.5 : -5.5);
    const scY = terrainHeight(scX, scZ) + 0.35;
    pushGeo(lit, cyl1, WOOD, scX, scY + 0.95, scZ, 0.09, 1.9, 0.09);
    pushGeo(lit, cyl1, WOOD, scX, scY + 1.35, scZ, 0.07, 1.4, 0.07, 0, 0, Math.PI / 2);
    pushGeo(lit, box1, 0xe85d3f, scX, scY + 1.28, scZ, 0.52, 0.65, 0.34); // bright cheerful shirt
    pushGeo(lit, cyl1, 0xf2d09b, scX, scY + 1.78, scZ, 0.34, 0.34, 0.34); // straw head
    pushGeo(lit, cone8, 0xe5c16c, scX, scY + 2.08, scZ, 0.88, 0.36, 0.88); // woven bamboo caping hat!

    // Tall graceful Bamboo Groves (Rumpun Bambu) framing the north & south ends of the Sawah!
    for (const bz of [sz.z0 - 1.5, sz.z1 + 1.5]) {
      for (let k = 0; k < 7; k++) {
        const ang = (k / 7) * Math.PI * 2;
        const bx = sz.x0 + 3.2 + Math.cos(ang) * 1.4;
        const bzz = bz + Math.sin(ang) * 1.4;
        const by = groundY(bx, bzz);
        const bh = 6.2 + (k % 3) * 1.4;
        const tiltX = Math.cos(ang) * 0.09;
        const tiltZ = Math.sin(ang) * 0.09;
        pushGeo(lit, cyl1, BAMBOO_GREEN, bx, by + bh * 0.5, bzz, 0.14, bh, 0.14, tiltX, 0, tiltZ);
        pushGeo(lit, cone8, BAMBOO_LEAF, bx + tiltZ * 2, by + bh + 0.3, bzz + tiltX * 2, 1.35, 1.6, 1.35);
      }
    }
  }

  // =========================================================================================================================
  // 2. METROPOLITAN SKYLINE & WATERFRONT PROMENADE (South Kota: Bank & Rumah Sakit district)
  // =========================================================================================================================
  const METRO_WHITE = 0xf4f8fc;
  const METRO_STEEL = 0xc5d4e2;
  const METRO_GLASS = 0x56b4e9;
  const METRO_ACCENT = 0x1e9e92;

  // Crown the Bank, Rumah Sakit & Metropolitan rukos with sleek modern glass upper stories & architectural spires!
  // (Placed purely visually inside the rooftop footprint of Bank/RS/Metropolitan rukos, well above walkable roof colliders
  //  or as modern side-towers on open setback corners so parkour reachability stays 100% untouched!)
  const bankBld = CITY_LAYOUT.buildings.find((b) => b.kind === 'bank');
  if (bankBld) {
    // Sleek modern glass corporate spire & illuminated skyline crown behind Bank Botanica
    const bx = bankBld.x;
    const bz = bankBld.z + 10.5;
    const by = groundY(bx, bz);
    pushGeo(lit, box1, METRO_WHITE, bx, by + 7.5, bz, 9.6, 15.0, 6.2);
    pushGeo(glass, box1, METRO_GLASS, bx, by + 7.8, bz, 9.8, 12.6, 5.4);
    for (let fl = 2.5; fl <= 13.5; fl += 2.6) {
      pushGeo(lit, box1, METRO_WHITE, bx, by + fl, bz, 10.0, 0.32, 6.4);
    }
    pushGeo(lit, box1, METRO_ACCENT, bx, by + 15.35, bz, 8.2, 0.75, 5.0);
    pushGeo(lit, cyl1, METRO_STEEL, bx, by + 17.6, bz, 0.16, 4.2, 0.16);
    physics.addFixedCuboid({ x: 4.8, y: 7.5, z: 3.1 }, { x: bx, y: by + 7.5, z: bz });
  }

  const hospBld = CITY_LAYOUT.buildings.find((b) => b.kind === 'hospital');
  if (hospBld) {
    // Modern sky-glass Medical Center Wing behind Rumah Sakit with crisp rooftop helipad ring!
    const hx = hospBld.x;
    const hz = hospBld.z + 10.5;
    const hy = groundY(hx, hz);
    pushGeo(lit, box1, METRO_WHITE, hx, hy + 6.5, hz, 9.4, 13.0, 6.0);
    pushGeo(glass, box1, 0x73c9f5, hx, hy + 6.8, hz, 9.6, 10.8, 5.2);
    for (let fl = 2.4; fl <= 12.0; fl += 2.6) {
      pushGeo(lit, box1, METRO_WHITE, hx, hy + fl, hz, 9.8, 0.3, 6.2);
    }
    // Red medical cross emblem on the high glass wing (staggered bar depth prevents coplanar center flicker!)
    pushGeo(lit, box1, 0xe8453c, hx, hy + 11.4, hz - 3.16, 1.8, 0.45, 0.14);
    pushGeo(lit, box1, 0xe8453c, hx, hy + 11.4, hz - 3.16, 0.45, 1.8, 0.18);
    physics.addFixedCuboid({ x: 4.7, y: 6.5, z: 3.0 }, { x: hx, y: hy + 6.5, z: hz });
  }

  // Sleek modern glass waterfront promenade bollards along Sungai Botanica's Metropolitan Canal (z = 60..124)!
  for (let z = 62; z <= 122; z += 6) {
    if (Math.abs(z - 93) < 9 || Math.abs(z - 75) < 5) continue; // leave Bridge 5 & Dermaga Metropolitan open
    const cx = riverCenterX(z);
    const hw = riverHalfWidth(z);
    for (const sd of [-1, 1]) {
      const px = cx + sd * (hw + 2.2);
      const py = groundY(px, z);
      pushGeo(lit, cyl1, METRO_STEEL, px, py + 0.55, z, 0.16, 1.1, 0.16);
      pushGeo(glass, box1, 0xa8e6ff, px, py + 1.15, z, 0.22, 0.22, 0.22);
      physics.addFixedCuboid({ x: 0.14, y: 0.6, z: 0.14 }, { x: px, y: py + 0.6, z });
    }
  }

  // Distinct Hospital Ambulance parked cleanly beside Rumah Sakit (front-right emergency bay) so RS feels unmistakable vs Bank!
  if (hospBld) {
    const ax = hospBld.x + 12.8;
    const az = hospBld.z - 4.5;
    const ay = groundY(ax, az);
    pushGeo(lit, box1, 0xffffff, ax, ay + 0.95, az, 1.85, 1.3, 3.6);
    pushGeo(lit, box1, 0xe8453c, ax, ay + 0.72, az, 1.9, 0.24, 3.64); // red medical stripe
    pushGeo(glass, box1, 0x73c9f5, ax, ay + 1.18, az - 1.25, 1.65, 0.56, 0.85); // windshield
    pushGeo(lit, box1, 0x2d3436, ax - 0.88, ay + 0.34, az - 1.1, 0.22, 0.62, 0.62);
    pushGeo(lit, box1, 0x2d3436, ax + 0.88, ay + 0.34, az - 1.1, 0.22, 0.62, 0.62);
    pushGeo(lit, box1, 0x2d3436, ax - 0.88, ay + 0.34, az + 1.1, 0.22, 0.62, 0.62);
    pushGeo(lit, box1, 0x2d3436, ax + 0.88, ay + 0.34, az + 1.1, 0.22, 0.62, 0.62);
    pushGeo(lit, box1, 0xe8453c, ax, ay + 1.7, az - 0.9, 0.55, 0.18, 0.22); // siren bar
    physics.addFixedCuboid({ x: 0.95, y: 0.85, z: 1.85 }, { x: ax, y: ay + 0.85, z: az });
  }

  // =========================================================================================================================
  // 3. PASAR TRADISIONAL BOTANICA (Festive colorful market canopies, bunting flags & Gapura Pasar archways!)
  // =========================================================================================================================
  const BUNTING_COLS = [0xe8453c, 0xf59f00, 0x2ec4b6, 0x4dabf7, 0xffd23f, 0x51cf66];
  // Welcoming Gapura Pasar archways at Pasar West entrances (x = 61, z = 0 & z = 93) with solid pillar colliders!
  for (const gz of [0, 93]) {
    const gx = 61;
    const gy = groundY(gx, gz);
    for (const sd of [-1, 1]) {
      pushGeo(lit, box1, 0xc86446, gx, gy + 2.3, gz + sd * 5.2, 0.72, 4.6, 0.72);
      pushGeo(lit, cone4, 0xd9432f, gx, gy + 5.15, gz + sd * 5.2, 1.35, 1.1, 1.35);
      physics.addFixedCuboid({ x: 0.38, y: 2.3, z: 0.38 }, { x: gx, y: gy + 2.3, z: gz + sd * 5.2 });
    }
    pushGeo(lit, box1, 0xf2b632, gx, gy + 4.45, gz, 0.48, 0.62, 11.2);
    pushGeo(lit, box1, 0xd9432f, gx, gy + 4.82, gz, 0.56, 0.24, 11.6);
    physics.addFixedCuboid({ x: 0.3, y: 0.42, z: 5.8 }, { x: gx, y: gy + 4.55, z: gz });
  }
  // Overhead festive triangular market bunting flags spanning across the gravel Pasar alleys!
  const buntingLines: [number, number, boolean][] = [
    [76, 0, false],
    [93, -24, true],
    [93, 24, true],
    [108, 0, false],
    [76, 93, false],
    [93, 72, true],
    [93, 112, true],
    [108, 93, false],
  ];
  for (let bi = 0; bi < buntingLines.length; bi++) {
    const [bx, bz, alongX] = buntingLines[bi];
    const by = groundY(bx, bz) + 4.25;
    // Twin bamboo poles flanking the gravel market lane
    for (const sd of [-1, 1]) {
      const px = alongX ? bx + sd * 5.0 : bx;
      const pz = alongX ? bz : bz + sd * 5.0;
      const py = groundY(px, pz);
      pushGeo(lit, cyl1, BAMBOO_GREEN, px, py + 2.25, pz, 0.14, 4.5, 0.14);
    }
    // String of 7 colorful drooping market pennant flags + overhead tarp strip!
    for (let k = -3; k <= 3; k++) {
      const off = k * 1.35;
      const sag = (1 - (k * k) / 11) * 0.48;
      const fx = alongX ? bx + off : bx;
      const fz = alongX ? bz : bz + off;
      const col = BUNTING_COLS[(bi * 3 + k + 9) % BUNTING_COLS.length];
      pushGeo(lit, cone4, col, fx, by - sag, fz, 0.56, 0.62, 0.16, Math.PI, alongX ? 0 : Math.PI / 2, 0);
    }
  }

  // =========================================================================================================================
  // 4. LITTLE AVERY SCHOOL (Calm Campus Gate, High-Contrast Signboards & Indonesian Merah-Putih Flagpole!)
  // =========================================================================================================================
  const schoolDisposables: { dispose(): void }[] = [];
  const schoolBld = CITY_LAYOUT.buildings.find((b) => b.kind === 'school');
  if (schoolBld) {
    // Tall white flagpole with Indonesian Merah-Putih flag neatly inside the green front school courtyard (solid pedestal!).
    const fx = schoolBld.x - 9.4;
    const fz = schoolBld.z + schoolBld.d / 2 + 1.5;
    const fy = groundY(fx, fz);
    pushGeo(lit, box1, 0xe8e4dc, fx, fy + 0.25, fz, 1.3, 0.5, 1.3);
    pushGeo(lit, cyl1, 0xf8fafc, fx, fy + 4.4, fz, 0.1, 8.2, 0.1);
    pushGeo(lit, box1, 0xe8453c, fx + 0.85, fy + 7.95, fz, 1.65, 0.52, 0.08); // Merah
    pushGeo(lit, box1, 0xffffff, fx + 0.85, fy + 7.43, fz, 1.65, 0.52, 0.08); // Putih
    physics.addFixedCuboid({ x: 0.65, y: 0.25, z: 0.65 }, { x: fx, y: fy + 0.25, z: fz });
    // Welcoming Blue-and-White School Gate pillars framing the ACTUAL campus entrance street (x = 0, z = -60.5) with solid colliders!
    const gx = 0;
    const gz = -60.5;
    const gy = groundY(gx, gz);
    for (const sd of [-1, 1]) {
      pushGeo(lit, box1, 0xf5f8fc, gx + sd * 5.6, gy + 1.85, gz, 0.82, 3.7, 0.82);
      pushGeo(lit, box1, 0x2f7fd1, gx + sd * 5.6, gy + 3.85, gz, 1.0, 0.34, 1.0);
      physics.addFixedCuboid({ x: 0.42, y: 1.9, z: 0.42 }, { x: gx + sd * 5.6, y: gy + 1.9, z: gz });
    }
    pushGeo(lit, box1, 0x2f7fd1, gx, gy + 3.62, gz, 10.42, 0.42, 0.42);
    physics.addFixedCuboid({ x: 5.2, y: 0.55, z: 0.25 }, { x: gx, y: gy + 4.05, z: gz });

    // Crisp high-resolution CanvasTexture signboard: "LITTLE AVERY SCHOOL"
    const cvs = document.createElement('canvas');
    cvs.width = 1024;
    cvs.height = 168;
    const g2 = cvs.getContext('2d');
    if (g2) {
      // Vibrant school-blue gradient plaque with crisp golden trim & rounded corners
      const grad = g2.createLinearGradient(0, 0, 0, cvs.height);
      grad.addColorStop(0, '#1e6ec7');
      grad.addColorStop(1, '#144c91');
      g2.fillStyle = grad;
      g2.fillRect(0, 0, cvs.width, cvs.height);
      g2.strokeStyle = '#ffd15c';
      g2.lineWidth = 14;
      g2.strokeRect(10, 10, cvs.width - 20, cvs.height - 20);
      g2.strokeStyle = 'rgba(255,255,255,0.45)';
      g2.lineWidth = 3;
      g2.strokeRect(22, 22, cvs.width - 44, cvs.height - 44);
      // Crisp bold title text
      g2.font = '900 72px "Arial Rounded MT Bold", "Nunito", system-ui, -apple-system, sans-serif';
      g2.textAlign = 'center';
      g2.textBaseline = 'middle';
      g2.fillStyle = 'rgba(10, 28, 58, 0.55)';
      g2.fillText('★  LITTLE AVERY SCHOOL  ★', cvs.width / 2 + 3, cvs.height / 2 + 5);
      g2.fillStyle = '#ffffff';
      g2.fillText('★  LITTLE AVERY SCHOOL  ★', cvs.width / 2, cvs.height / 2 + 1);
    }
    const signTex = new THREE.CanvasTexture(cvs);
    signTex.colorSpace = THREE.SRGBColorSpace;
    signTex.anisotropy = 4;
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.42, metalness: 0.05 });
    const backMat = new THREE.MeshStandardMaterial({ color: 0x1a5ca8, roughness: 0.55 });
    // 1) Main building facade signboard covering 100% of the school's built-in blue eye-level entrance marquee!
    const bSignGeo = new THREE.BoxGeometry(9.2, 1.32, 0.22);
    bSignGeo.clearGroups();
    bSignGeo.addGroup(0, 24, 0);
    bSignGeo.addGroup(24, 6, 1);
    bSignGeo.addGroup(30, 6, 0);
    const bSignMesh = new THREE.Mesh(bSignGeo, [backMat, signMat]);
    bSignMesh.name = 'little-avery-school-facade-sign';
    bSignMesh.position.set(schoolBld.x, schoolBld.base + 3.98, schoolBld.z + schoolBld.d / 2 + 0.38);
    ctx.root.add(bSignMesh);
    // 2) Double-sided campus gate banner right over the welcoming blue-and-white School Gate!
    const gSignGeo = new THREE.BoxGeometry(8.0, 1.15, 0.22);
    gSignGeo.clearGroups();
    gSignGeo.addGroup(0, 24, 0);
    gSignGeo.addGroup(24, 12, 1);
    const gSignMesh = new THREE.Mesh(gSignGeo, [backMat, signMat]);
    gSignMesh.name = 'little-avery-school-gate-sign';
    gSignMesh.position.set(gx, gy + 4.25, gz);
    ctx.root.add(gSignMesh);
    schoolDisposables.push(signTex, signMat, backMat, bSignGeo, gSignGeo);
    ctx.onDispose(() => {
      ctx.root.remove(bSignMesh, gSignMesh);
    });
  }

  // Crisp 3D facade signboards for Mall Botanica (big building, replaces old "PASAR" marquee) & Gudang Kota!
  const addFacadeSign = (b: { x: number; z: number; d: number; base: number; wall: number } | undefined, title: string, topCol: string, botCol: string, yOff: number): void => {
    if (!b) return;
    const cvs = document.createElement('canvas');
    cvs.width = 1024;
    cvs.height = 176;
    const g2 = cvs.getContext('2d');
    if (g2) {
      const grad = g2.createLinearGradient(0, 0, 0, cvs.height);
      grad.addColorStop(0, topCol);
      grad.addColorStop(1, botCol);
      g2.fillStyle = grad;
      g2.fillRect(0, 0, cvs.width, cvs.height);
      g2.strokeStyle = '#ffd43b';
      g2.lineWidth = 14;
      g2.strokeRect(10, 10, cvs.width - 20, cvs.height - 20);
      g2.font = '900 76px "Arial Rounded MT Bold", "Nunito", system-ui, -apple-system, sans-serif';
      g2.textAlign = 'center';
      g2.textBaseline = 'middle';
      g2.fillStyle = 'rgba(0,0,0,0.45)';
      g2.fillText(title, cvs.width / 2 + 3, cvs.height / 2 + 5);
      g2.fillStyle = '#ffffff';
      g2.fillText(title, cvs.width / 2, cvs.height / 2 + 1);
    }
    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const frontMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, metalness: 0.06 });
    const geo = new THREE.PlaneGeometry(8.5, 1.45);
    const mesh = new THREE.Mesh(geo, frontMat);
    mesh.rotation.y = Math.PI;
    // These south district buildings have face=1 (facing -Z toward the avenue).
    mesh.position.set(b.x, b.base + yOff, b.z - b.d / 2 - 0.06);
    ctx.root.add(mesh);
    schoolDisposables.push(tex, frontMat, geo);
    ctx.onDispose(() => ctx.root.remove(mesh));
  };
  addFacadeSign(bankBld, 'BANK BOTANICA', '#217e8b', '#154460', 4.1);
  addFacadeSign(hospBld, 'RUMAH SAKIT', '#d54c5b', '#9c344f', 4.1);
  addFacadeSign(CITY_LAYOUT.buildings.find((b) => b.kind === 'pasar'), '★  MALL BOTANICA  ★', '#7950f2', '#4c2db3', 4.25);
  addFacadeSign(CITY_LAYOUT.buildings.find((b) => b.kind === 'gudang'), 'GUDANG KOTA', '#d9632f', '#9c3f18', 4.25);

  // =========================================================================================================================
  // 5. PERUMAHAN BANDUNG HOMEY (Warm wooden neighborhood Gapura & flower arches along West Hills!)
  // =========================================================================================================================
  for (const gz of [0, 93]) {
    const gx = -61;
    const gy = groundY(gx, gz);
    for (const sd of [-1, 1]) {
      pushGeo(lit, box1, 0xd8cbb8, gx, gy + 1.8, gz + sd * 5.2, 0.78, 3.6, 0.78);
      pushGeo(lit, box1, WOOD, gx, gy + 3.9, gz + sd * 5.2, 0.92, 0.8, 0.92);
      physics.addFixedCuboid({ x: 0.42, y: 2.1, z: 0.42 }, { x: gx, y: gy + 2.1, z: gz + sd * 5.2 });
    }
    // Warm timber pergola beam overhead welcoming residents into the Bandung hillside neighborhood!
    pushGeo(lit, box1, WOOD, gx, gy + 4.35, gz, 0.55, 0.36, 11.4);
    for (let k = -4; k <= 4; k++) {
      pushGeo(lit, box1, 0xb87b4b, gx, gy + 4.6, gz + k * 1.15, 1.25, 0.14, 0.16);
    }
    physics.addFixedCuboid({ x: 0.6, y: 0.28, z: 5.7 }, { x: gx, y: gy + 4.45, z: gz });
  }

  // =========================================================================================================================
  // 6. SOLID WOODEN FENCE COLLIDERS (Barongsai hillside trail fences are real solid barriers — never walk-through!)
  // =========================================================================================================================
  const fQuat = new THREE.Quaternion();
  const fEuler = new THREE.Euler();
  for (const f of CITY_LAYOUT.fences) {
    const dx = f.x1 - f.x0;
    const dz = f.z1 - f.z0;
    const dy = f.base1 - f.base0;
    const horiz = Math.hypot(dx, dz);
    if (horiz < 0.2) continue;
    const len3 = Math.hypot(horiz, dy);
    const yaw = Math.atan2(dx, dz);
    const pitch = -Math.atan2(dy, horiz);
    fEuler.set(pitch, yaw, 0, 'YXZ');
    fQuat.setFromEuler(fEuler);
    const mx = (f.x0 + f.x1) * 0.5;
    const mz = (f.z0 + f.z1) * 0.5;
    const my = (f.base0 + f.base1) * 0.5 + 0.55;
    physics.addFixedCuboid(
      { x: 0.16, y: 0.56, z: len3 * 0.5 },
      { x: mx, y: my, z: mz },
      { x: fQuat.x, y: fQuat.y, z: fQuat.z, w: fQuat.w },
    );
  }

  // =========================================================================================================================
  // 7. PANTAI SELATAN BOTANICA (Walkable coastal wooden pier over shallow surf + colorful beach umbrellas on the golden sand!)
  // =========================================================================================================================
  {
    const pierX = 24;
    const pierZ0 = 150.5;
    const pierZ1 = 164.0;
    const pierMidZ = (pierZ0 + pierZ1) * 0.5;
    const pierLen = pierZ1 - pierZ0;
    const deckY = 0.28;
    // Wooden deck planks + side stringers over the shallow turquoise surf
    pushGeo(lit, box1, 0xb87b4b, pierX, deckY, pierMidZ, 2.8, 0.16, pierLen);
    pushGeo(lit, box1, 0x8f5b34, pierX - 1.32, deckY + 0.06, pierMidZ, 0.16, 0.18, pierLen);
    pushGeo(lit, box1, 0x8f5b34, pierX + 1.32, deckY + 0.06, pierMidZ, 0.16, 0.18, pierLen);
    // Walkable Rapier collider for the pier deck + gentle sand entry step
    physics.addFixedCuboid({ x: 1.4, y: 0.25, z: pierLen * 0.5 }, { x: pierX, y: deckY - 0.17, z: pierMidZ });
    pushGeo(lit, box1, 0xa86f42, pierX, deckY - 0.18, pierZ0 - 0.55, 2.7, 0.22, 1.1);
    physics.addFixedCuboid({ x: 1.35, y: 0.2, z: 0.55 }, { x: pierX, y: deckY - 0.25, z: pierZ0 - 0.55 });
    // Timber support pilings planted deeply into the seabed + mooring bollards at the ocean end
    for (let pz = pierZ0 + 0.8; pz <= pierZ1 - 0.4; pz += 3.2) {
      const end = pz > pierZ1 - 2.0;
      for (const sd of [-1.22, 1.22]) {
        pushGeo(lit, cyl1, 0x6b4528, pierX + sd, deckY - 1.55, pz, 0.22, 3.6, 0.22);
        if (end) pushGeo(lit, cyl1, 0x7a5032, pierX + sd, deckY + 0.48, pz, 0.24, 0.85, 0.24);
      }
    }
    // Two colorful sunny beach umbrellas & loungers resting naturally on the golden sand!
    const beachSpots: [number, number, number][] = [
      [17.5, 149.5, 0xe8453c],
      [-52.0, 149.0, 0x0ea5e9],
    ];
    for (const [ux, uz, uCol] of beachSpots) {
      const uy = groundY(ux, uz);
      // Umbrella pole & crisp tiered tropical canopy (non-overlapping top cap!)
      pushGeo(lit, cyl1, 0xf2e2c4, ux, uy + 1.25, uz, 0.09, 2.5, 0.09);
      pushGeo(lit, cone8, uCol, ux, uy + 2.45, uz, 2.8, 0.72, 2.8);
      pushGeo(lit, cone8, 0xfff8e7, ux, uy + 2.72, uz, 1.15, 0.34, 1.15);
      physics.addFixedCylinder(1.25, 0.09, { x: ux, y: uy + 1.25, z: uz });
      physics.addFixedCylinder(0.26, 1.35, { x: ux, y: uy + 2.42, z: uz });
      // Cozy wooden beach lounger beside the shade
      pushGeo(lit, box1, 0xd4a373, ux + 1.2, uy + 0.16, uz + 0.3, 0.9, 0.14, 1.85);
      pushGeo(lit, box1, 0xfff8e7, ux + 1.2, uy + 0.27, uz + 0.25, 0.74, 0.08, 1.55);
      pushGeo(lit, box1, 0xffd15c, ux + 1.2, uy + 0.43, uz - 0.45, 0.74, 0.1, 0.55, -0.45, 0, 0);
    }
  }

  box1.dispose();
  cyl1.dispose();
  cone4.dispose();
  cone8.dispose();

  const litMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.08 });
  const glassMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.16,
    metalness: 0.32,
    envMapIntensity: 1.25,
  });

  const litMesh = makeBufMesh(lit, litMat, 'regional-scenery-lit', true);
  const glassMesh = makeBufMesh(glass, glassMat, 'regional-scenery-glass', false);
  ctx.root.add(litMesh, glassMesh);

  ctx.onDispose(() => {
    litMesh.geometry.dispose();
    litMat.dispose();
    glassMesh.geometry.dispose();
    glassMat.dispose();
    for (const d of schoolDisposables) d.dispose();
  });
}
