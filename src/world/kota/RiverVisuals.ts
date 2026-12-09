import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { LevelContext } from '../Level';
import {
  RIVER_BRIDGES,
  RIVER_DOCKS,
  riverCenterX,
  riverHalfWidth,
  riverSlopeDXDZ,
  riverWaterY,
  type RiverBridge,
  type RiverDock,
} from './CityRiver';
import { box, cyl, sph, merge, type Part } from './ColorMesh';

// ---- 1. Animated GLSL Flowing River Ribbon (1 draw call) --------------------------------------------------------------------

const RIVER_VERT = /* glsl */ `
attribute vec2 aFlowUv;
varying vec3 vWorld;
varying vec2 vFlowUv;
uniform float uTime;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float across = abs(aFlowUv.x * 2.0 - 1.0);
  float wave = sin(aFlowUv.y * 0.65 - uTime * 2.4 + aFlowUv.x * 4.0) * 0.035;
  wp.y += wave * (1.0 - across * 0.6);
  vWorld = wp.xyz;
  vFlowUv = aFlowUv;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const RIVER_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uShallow;
uniform vec3 uCenter;
uniform vec3 uSunDir;
varying vec3 vWorld;
varying vec2 vFlowUv;

void main() {
  float across = abs(vFlowUv.x * 2.0 - 1.0); // 0 center -> 1 bank edge
  float bankT = smoothstep(0.32, 0.96, across);
  vec3 water = mix(uCenter, uShallow, bankT);

  // Flowing downstream ripples & sunlit caustic streaks.
  float flow = vFlowUv.y * 0.42 - uTime * 1.85;
  float r1 = sin(flow * 2.3 + sin(vFlowUv.x * 9.0 + uTime * 0.9) * 1.1);
  float r2 = cos(flow * 3.7 - vFlowUv.x * 13.0 + uTime * 0.6);
  float ripple = (r1 + r2) * 0.5;
  water += vec3(0.045, 0.075, 0.085) * ripple;

  // Bright caustic shimmer ribbon near center current.
  float caustic = smoothstep(0.55, 0.95, sin(flow * 4.5 + vFlowUv.x * 11.0) * cos(flow * 2.9 - vFlowUv.x * 7.5));
  water += vec3(0.14, 0.22, 0.24) * caustic * (1.0 - bankT * 0.6);

  // Specular sun sparkle on moving current.
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 N = normalize(vec3(r1 * 0.1, 1.0, r2 * 0.1));
  vec3 H = normalize(V + normalize(uSunDir));
  float spec = pow(max(dot(N, H), 0.0), 38.0);
  water += vec3(1.0, 0.97, 0.86) * spec * 0.58;

  // Soft white foam hugging both banks & lively current streaks.
  float edgeFoam = smoothstep(0.76, 0.98, across) * (0.55 + 0.45 * sin(flow * 3.1 + vWorld.x * 0.5));
  water = mix(water, vec3(0.94, 0.99, 1.0), edgeFoam * 0.58);

  // Semi-transparent near banks so sandy pebble riverbed shows through!
  float alpha = mix(0.84, 0.66, bankT);
  gl_FragColor = vec4(water, alpha);
}
`;

function buildRiverRibbon(): { mesh: THREE.Mesh; mat: THREE.ShaderMaterial } {
  const zMin = -182;
  const zMax = 182;
  const rows = 182; // 2 m spacing along river
  const cols = 8;
  const verts = (rows + 1) * (cols + 1);
  const pos = new Float32Array(verts * 3);
  const flowUv = new Float32Array(verts * 2);
  const idx = new Uint32Array(rows * cols * 6);

  let arcLen = 0;
  let prevX = riverCenterX(zMin);
  let prevZ = zMin;

  for (let r = 0; r <= rows; r++) {
    const z = zMin + ((zMax - zMin) * r) / rows;
    const cx = riverCenterX(z);
    if (r > 0) arcLen += Math.hypot(cx - prevX, z - prevZ);
    prevX = cx;
    prevZ = z;

    const slope = riverSlopeDXDZ(z);
    const inv = 1 / Math.hypot(1, slope);
    // Perpendicular unit vector pointing east across the river channel.
    const px = inv;
    const pz = -slope * inv;
    const halfW = riverHalfWidth(z) * 1.24; // tuck slightly into sloping banks so zero gap shows
    const wy = riverWaterY(z);

    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const lat = (u * 2 - 1) * halfW;
      const v = r * (cols + 1) + c;
      pos[v * 3] = cx + px * lat;
      pos[v * 3 + 1] = wy;
      pos[v * 3 + 2] = z + pz * lat;
      flowUv[v * 2] = u;
      flowUv[v * 2 + 1] = arcLen;
    }
  }

  let k = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = a + 1;
      const d = a + (cols + 1);
      const e = d + 1;
      idx[k++] = a;
      idx[k++] = d;
      idx[k++] = b;
      idx[k++] = b;
      idx[k++] = d;
      idx[k++] = e;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aFlowUv', new THREE.BufferAttribute(flowUv, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingSphere();

  const mat = new THREE.ShaderMaterial({
    vertexShader: RIVER_VERT,
    fragmentShader: RIVER_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uShallow: { value: new THREE.Color(0x40d8d8) },
      uCenter: { value: new THREE.Color(0x1697b8) },
      uSunDir: { value: new THREE.Vector3(0.55, 0.68, 0.35).normalize() },
    },
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'sungai-botanica';
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  return { mesh, mat };
}

// ---- 2. Zonal Bridges & Swimming Docks (Merged Static Geometry + Rapier Deck Colliders) -------------------------------------

function buildBridgeParts(b: RiverBridge, parts: Part[], glowParts: Part[], physics: LevelContext['physics']): void {
  const alongX = b.axis === 'x';
  const yaw = alongX ? 0 : Math.PI / 2;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  // Local (lx along span, ly up, lz across width) -> world (wx, wy, wz)
  const addBox = (
    target: Part[],
    lx: number,
    ly: number,
    lz: number,
    sx: number,
    sy: number,
    sz: number,
    color: number,
    rx = 0,
    rz = 0,
  ): void => {
    const wx = b.x + lx * cosY + lz * sinY;
    const wz = b.z - lx * sinY + lz * cosY;
    target.push({
      g: box(sx, sy, sz),
      c: color,
      p: [wx, ly, wz],
      r: [rx, yaw, rz],
    });
  };

  const addCyl = (target: Part[], lx: number, ly: number, lz: number, r: number, h: number, color: number): void => {
    const wx = b.x + lx * cosY + lz * sinY;
    const wz = b.z - lx * sinY + lz * cosY;
    target.push({ g: cyl(r, r, h, 8), c: color, p: [wx, ly, wz] });
  };

  const addSph = (target: Part[], lx: number, ly: number, lz: number, r: number, color: number): void => {
    const wx = b.x + lx * cosY + lz * sinY;
    const wz = b.z - lx * sinY + lz * cosY;
    target.push({ g: sph(r, 8, 6), c: color, p: [wx, ly, wz] });
  };

  const archAt = (lx: number): number => {
    const u = Math.min(1, Math.abs(lx) / (b.span / 2));
    const a = Math.cos(u * Math.PI * 0.5);
    return b.baseY + b.archRise * a * a;
  };

  // Zonal color palette.
  const deckCol = b.style === 'bukit' ? 0xb58657 : b.style === 'alun' ? 0xebdcc0 : b.style === 'metro' ? 0xd9e1e8 : 0xe4d7bf;
  const trimCol = b.style === 'bukit' ? 0x7c5334 : b.style === 'alun' ? 0xd9432f : b.style === 'metro' ? 0xf5f9fc : 0xcabca4;
  const accentCol = b.style === 'bukit' ? 0x6f7368 : b.style === 'alun' ? 0xf2b632 : b.style === 'metro' ? 0x2ec4b6 : 0x8f9a8e;
  const railCol = b.style === 'bukit' ? 0x8a5d3b : b.style === 'alun' ? 0xf2b632 : b.style === 'metro' ? 0xffffff : 0xf4ede0;

  // 1) Arched deck slab (7 segments) + matching smooth Rapier colliders so walking, biking & skating feel silky!
  const segs = 7;
  const segLen = b.span / segs;
  const deckThick = 0.52;
  const qTmp = new THREE.Quaternion();
  const eTmp = new THREE.Euler();

  for (let i = 0; i < segs; i++) {
    const lx0 = -b.span / 2 + i * segLen;
    const lx1 = lx0 + segLen;
    const lxm = (lx0 + lx1) / 2;
    const y0 = archAt(lx0);
    const y1 = archAt(lx1);
    const ym = (y0 + y1) / 2;
    const slope = Math.atan2(y1 - y0, segLen);
    const hyp = Math.hypot(segLen, y1 - y0) + 0.08;

    // Visual deck underside & fascia beam (top lies 3 cm under DrapedLayer road surface so zero z-fight!).
    addBox(parts, lxm, ym - deckThick / 2 - 0.03, 0, hyp, deckThick, b.width + 0.35, deckCol, 0, slope);
    for (const sd of [-1, 1]) {
      addBox(parts, lxm, ym - 0.16, sd * (b.width / 2 + 0.16), hyp, 0.42, 0.28, trimCol, 0, slope);
    }

    // Physical Rapier deck collider matching exact arch top `ym`!
    const wx = b.x + lxm * cosY;
    const wz = b.z - lxm * sinY;
    eTmp.set(0, yaw, slope, 'YXZ');
    qTmp.setFromEuler(eTmp);
    physics.addFixedCuboid(
      { x: hyp / 2, y: deckThick / 2, z: b.width / 2 },
      { x: wx, y: ym - deckThick / 2, z: wz },
      { x: qTmp.x, y: qTmp.y, z: qTmp.z, w: qTmp.w },
    );
  }

  // 2) Support piers planted deep into the riverbed.
  const pierOffsets = [-b.span * 0.36, b.span * 0.36];
  for (const px of pierOffsets) {
    const py = archAt(px);
    const pierH = py + 2.4;
    for (const sd of [-1, 1]) {
      addBox(parts, px, py - pierH / 2 - 0.1, sd * (b.width * 0.36), 1.4, pierH, 1.4, accentCol);
    }
    // Cross-beam under the bridge deck.
    addBox(parts, px, py - 0.72, 0, 1.1, 0.55, b.width - 0.4, accentCol);
  }

  // 3) Low scenic railings, pillars & glowing bridge lanterns along both sides (low enough for Glen to hop over into the river!).
  const railZ = b.width / 2 - 0.14;
  const posts = 6;
  for (const sd of [-1, 1]) {
    for (let i = 0; i <= posts; i++) {
      const lx = -b.span / 2 + (b.span * i) / posts;
      const py = archAt(lx);
      const isEnd = i === 0 || i === posts || i === posts / 2;
      const postH = isEnd ? 1.18 : 0.88;
      addBox(parts, lx, py + postH / 2, sd * railZ, isEnd ? 0.36 : 0.2, postH, isEnd ? 0.36 : 0.2, trimCol);
      if (isEnd) {
        // Warm globe lantern atop key bridge posts!
        addCyl(parts, lx, py + postH + 0.18, sd * railZ, 0.05, 0.36, trimCol);
        addSph(glowParts, lx, py + postH + 0.46, sd * railZ, 0.22, b.style === 'metro' ? 0xd8f8ff : 0xffe896);
      }
      if (i < posts) {
        const lxNext = -b.span / 2 + (b.span * (i + 1)) / posts;
        const lxm = (lx + lxNext) / 2;
        const y0 = archAt(lx);
        const y1 = archAt(lxNext);
        const ym = (y0 + y1) / 2;
        const sl = Math.atan2(y1 - y0, lxNext - lx);
        const rl = Math.hypot(lxNext - lx, y1 - y0);
        addBox(parts, lxm, ym + 0.78, sd * railZ, rl, 0.12, 0.14, railCol, 0, sl);
        addBox(parts, lxm, ym + 0.42, sd * railZ, rl, 0.08, 0.1, railCol, 0, sl);
      }
    }
    // Signature overhead parabolic steel arch on Modern Metropolitan bridges!
    if (b.style === 'metro') {
      const archSegs = 8;
      const archH = 4.2;
      for (let i = 0; i < archSegs; i++) {
        const t0 = i / archSegs;
        const t1 = (i + 1) / archSegs;
        const x0 = -b.span * 0.46 + b.span * 0.92 * t0;
        const x1 = -b.span * 0.46 + b.span * 0.92 * t1;
        const y0 = archAt(x0) + Math.sin(t0 * Math.PI) * archH;
        const y1 = archAt(x1) + Math.sin(t1 * Math.PI) * archH;
        const xm = (x0 + x1) / 2;
        const ym = (y0 + y1) / 2;
        const sl = Math.atan2(y1 - y0, x1 - x0);
        const len = Math.hypot(x1 - x0, y1 - y0) + 0.08;
        addBox(parts, xm, ym, sd * (railZ + 0.08), len, 0.34, 0.34, 0xffffff, 0, sl);
        // Vertical suspender cable down to deck.
        if (i > 0) {
          const deckY = archAt(x0);
          const cabH = y0 - deckY;
          if (cabH > 0.4) addCyl(parts, x0, deckY + cabH / 2, sd * (railZ + 0.08), 0.045, cabH, accentCol);
        }
      }
    }
  }
}

function buildDockParts(d: RiverDock, parts: Part[], glowParts: Part[], physics: LevelContext['physics']): void {
  const dir = -d.side; // +1 if on west bank (extending east into river), -1 if on east bank
  const wood = 0xb88450;
  const darkWood = 0x7c5332;
  const waterY = riverWaterY(d.z);

  // Main timber dock platform.
  parts.push({ g: box(d.length, 0.24, d.width), c: wood, p: [d.x, d.deckY - 0.12, d.z] });
  // Plank grooves (subtle dark trim beams along edges).
  for (const sz of [-1, 1]) {
    parts.push({ g: box(d.length + 0.1, 0.16, 0.16), c: darkWood, p: [d.x, d.deckY - 0.04, d.z + sz * (d.width / 2 - 0.08)] });
  }
  // Pilings into riverbed.
  for (const sx of [-0.42, 0.42]) {
    for (const sz of [-0.42, 0.42]) {
      const px = d.x + sx * d.length;
      const pz = d.z + sz * d.width;
      parts.push({ g: cyl(0.14, 0.16, d.deckY + 2.3, 8), c: darkWood, p: [px, (d.deckY - 2.1) / 2, pz] });
      // Corner bollards rising above deck.
      parts.push({ g: cyl(0.15, 0.15, 0.55, 8), c: darkWood, p: [px, d.deckY + 0.27, pz] });
    }
  }
  // Inviting wooden stairs stepping right down into the river water!
  const stepX = d.x + dir * (d.length / 2 + 0.55);
  parts.push({ g: box(1.1, 0.18, 2.2), c: wood, p: [stepX, (d.deckY + waterY) / 2, d.z] });
  parts.push({ g: box(1.0, 0.16, 2.0), c: wood, p: [stepX + dir * 0.75, waterY - 0.05, d.z] });

  // Lifebuoy post + cheerful dock lantern so kids spot the swimming dock immediately!
  const postX = d.x + dir * (d.length / 2 - 0.4);
  const postZ = d.z - d.width / 2 + 0.35;
  parts.push({ g: cyl(0.08, 0.08, 2.1, 8), c: darkWood, p: [postX, d.deckY + 1.05, postZ] });
  parts.push({ g: box(0.45, 0.45, 0.14), c: 0xff5a5f, p: [postX, d.deckY + 1.15, postZ + 0.12] });
  parts.push({ g: box(0.22, 0.22, 0.18), c: 0xffffff, p: [postX, d.deckY + 1.15, postZ + 0.12] });
  glowParts.push({ g: sph(0.22, 8, 6), c: 0xffe896, p: [postX, d.deckY + 2.25, postZ] });

  // Solid Rapier deck collider.
  physics.addFixedCuboid({ x: d.length / 2, y: 0.2, z: d.width / 2 }, { x: d.x, y: d.deckY - 0.2, z: d.z });
}

export interface RiverVisualsHandle {
  update(dt: number): void;
  setMood(mode: 'day' | 'sunset' | 'night'): void;
  dispose(): void;
}

export function mountRiverVisuals(ctx: LevelContext): RiverVisualsHandle {
  const { root, physics } = ctx;
  const { mesh: waterMesh, mat: waterMat } = buildRiverRibbon();
  root.add(waterMesh);

  const solidParts: Part[] = [];
  const glowParts: Part[] = [];
  for (const b of RIVER_BRIDGES) buildBridgeParts(b, solidParts, glowParts, physics);
  for (const d of RIVER_DOCKS) buildDockParts(d, solidParts, glowParts, physics);

  const solidGeo = merge(solidParts);
  const solidMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.04 });
  const solidMesh = new THREE.Mesh(solidGeo, solidMat);
  solidMesh.name = 'river-bridges-docks';
  solidMesh.castShadow = false;
  solidMesh.receiveShadow = true;
  solidMesh.frustumCulled = false;
  root.add(solidMesh);

  let glowMesh: THREE.Mesh | null = null;
  let glowGeo: THREE.BufferGeometry | null = null;
  let glowMat: THREE.MeshBasicMaterial | null = null;
  if (glowParts.length > 0) {
    glowGeo = merge(glowParts);
    glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    glowMesh = new THREE.Mesh(glowGeo, glowMat);
    glowMesh.name = 'river-bridge-lanterns';
    glowMesh.frustumCulled = false;
    root.add(glowMesh);
  }
  void mergeGeometries;

  return {
    update(dt: number) {
      waterMat.uniforms.uTime.value += dt;
    },
    setMood(mode: 'day' | 'sunset' | 'night') {
      if (mode === 'night') {
        waterMat.uniforms.uShallow.value.setHex(0x1f5c78);
        waterMat.uniforms.uCenter.value.setHex(0x0f3252);
      } else if (mode === 'sunset') {
        waterMat.uniforms.uShallow.value.setHex(0x4ca9ad);
        waterMat.uniforms.uCenter.value.setHex(0x28678c);
      } else {
        waterMat.uniforms.uShallow.value.setHex(0x40d8d8);
        waterMat.uniforms.uCenter.value.setHex(0x1697b8);
      }
    },
    dispose() {
      waterMesh.geometry.dispose();
      waterMat.dispose();
      solidGeo.dispose();
      solidMat.dispose();
      glowGeo?.dispose();
      glowMat?.dispose();
    },
  };
}
