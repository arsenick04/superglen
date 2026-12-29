import type { CityFinish } from './CityFinish';
import type { SceneryColliders } from './CollisionCells';
import { DAY, NIGHT, SUNSET } from '../../config/sky';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { LevelContext } from '../Level';
import {
  CITY_UNDERPASSES,
  RIVER_BRIDGES,
  RIVER_DOCKS,
  bridgeProfile,
  riverCenterX,
  riverHalfWidth,
  riverSlopeDXDZ,
  riverWaterY,
  type CityUnderpass,
  type RiverBridge,
  type RiverDock,
} from './CityRiver';
import { CITY_LAYOUT } from './CityData';
import { groundY, rawTerrainHeight, terrainHeight } from './CityTerrain';
import { box, cyl, sph, merge, type Part } from './ColorMesh';

// ---- 1. Animated GLSL Flowing River Ribbon (1 draw call) --------------------------------------------------------------------

const RIVER_VERT = /* glsl */ `
attribute vec2 aFlowUv;
varying vec4 vClip;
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
  vClip = gl_Position;
}
`;

const RIVER_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uShallow;
uniform vec3 uCenter;
uniform vec3 uSunDir;
uniform vec3 uGlint;
uniform vec3 uSky;
#ifdef PLANAR
uniform sampler2D uMirror;
uniform float uReflection;
#endif
varying vec4 vClip;
varying vec3 vWorld;
varying vec2 vFlowUv;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float flowFbm(vec2 p) {
  float v = 0.0;
  float a = 0.55;
  for (int i = 0; i < 3; i++) {
    v += a * vnoise(p);
    p = p * vec2(2.05, 1.92) + vec2(13.7, 7.3);
    a *= 0.48;
  }
  return v;
}

void main() {
  float across = abs(vFlowUv.x * 2.0 - 1.0); // 0 center -> 1 bank edge
  float bankT = smoothstep(0.28, 0.96, across);
  vec3 water = mix(uCenter, uShallow, bankT);

  // Smooth elongated downstream flow coordinates (stretched 6x along the stream -> silky streaks, ZERO polka-dots!).
  float t = uTime;
  vec2 stA = vec2(vFlowUv.x * 5.2, vFlowUv.y * 0.11 - t * 0.52);
  vec2 stB = vec2(vFlowUv.x * 8.4 + 2.1, vFlowUv.y * 0.16 - t * 0.78);
  float warp = (vnoise(vec2(vFlowUv.x * 3.0, vFlowUv.y * 0.08 - t * 0.25)) - 0.5) * 0.85;
  float n1 = flowFbm(stA + vec2(warp, 0.0));
  float n2 = flowFbm(stB - vec2(warp * 0.6, 0.0));

  // Soft silky current color variation (flowing longitudinal ribbons).
  float current = (n1 * 0.6 + n2 * 0.4) - 0.5;
  water += vec3(0.055, 0.105, 0.115) * current;

  // Crisp stylized anime/cartoon elongated water-flow highlights drifting smoothly downstream!
  float streak = smoothstep(0.55, 0.75, n1) * (1.0 - bankT * 0.55);
  float fineLine = smoothstep(0.61, 0.79, n2) * (1.0 - bankT * 0.35);
  water += vec3(0.16, 0.28, 0.30) * streak * 0.55;
  water = mix(water, vec3(0.86, 0.98, 1.0), fineLine * 0.34);

  // Soft sunlit specular glints along the silky current crests.
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 N = normalize(vec3((n1 - 0.5) * 0.20, 1.0, (n2 - 0.5) * 0.14));
  float grazing = 1.0 - clamp(dot(V, N), 0.0, 1.0);
  water = mix(water, uSky, 0.48 * grazing * grazing);
  #ifdef PLANAR
  if (uReflection > 0.0 && V.y > 0.0) {
    vec2 ripple = vec2(n1 - 0.5, n2 - 0.5) * vec2(0.016, 0.028);
    vec4 echo = texture2D(uMirror, vClip.xy / vClip.w * 0.5 + 0.5 + ripple);
    float fresnel = 0.30 + 0.60 * grazing * grazing;
    water = mix(water, echo.rgb * (uSky * 0.36 + 0.78), uReflection * echo.a * fresnel * (1.0 - 0.45 * bankT));
  }
  #endif
  float spec = pow(max(dot(reflect(-V, N), uSunDir), 0.0), 110.0);
  float riffle = sin(vFlowUv.y * 5.1 - t * 3.8 + n2 * 19.0);
  float flecks = smoothstep(0.86, 0.99, riffle) * smoothstep(0.45, 0.72, n1);
  // Sunlit turquoise subsurface translucency along shallow edges & backlit wave crests.
  float sssAngle = pow(max(dot(-V, uSunDir), 0.0), 2.8);
  float sssGlow = (0.35 + 0.65 * bankT) * (0.22 + 0.78 * sssAngle) * (0.65 + 0.35 * n1);
  water += mix(vec3(0.05, 0.36, 0.34), uShallow * 0.42, 0.5) * uGlint * sssGlow * 0.38;
  water += uGlint * (spec * (0.30 + n1 * 0.65) + flecks * 0.38 * (1.0 - bankT));

  // Crisp organic creamy-white foam hugging both riverbanks (IMG_3901 storybook stream!).
  float foamNoise = vnoise(vec2(vFlowUv.x * 6.0, vFlowUv.y * 0.28 - t * 0.65));
  float edgeFoam = smoothstep(0.74, 0.97, across + (foamNoise - 0.5) * 0.16);
  water = mix(water, vec3(0.97, 0.995, 1.0), edgeFoam * (0.28 + 0.54 * foamNoise));

  // Semi-transparent near banks so warm pebble riverbed & shallow stones show through, melting cleanly into coastal ocean at z=152..168!
  float estuaryFade = 1.0 - smoothstep(152.0, 168.0, vWorld.z);
  float alpha = mix(0.84, 0.62, bankT) * estuaryFade;
  gl_FragColor = vec4(water, alpha);
  #include <colorspace_fragment>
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
    const halfW = riverHalfWidth(z) * 1.08; // tucked cleanly inside the firm carved riverbanks (zero water spill!)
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
      uShallow: { value: new THREE.Color(0x77dfd5) },
      uCenter: { value: new THREE.Color(0x389cc2) },
      uSunDir: { value: new THREE.Vector3(...DAY.sunOffset).normalize() },
      uGlint: { value: new THREE.Color(0xfff5d4) },
      uSky: { value: new THREE.Color(0x6ecff7) },
    },
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'sungai-botanica';
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  return { mesh, mat };
}

// ---- 2. Zonal Bridges & Swimming Docks (Merged Static Geometry + Rapier Deck Colliders) -------------------------------------

function buildBridgeParts(b: RiverBridge, parts: Part[], glowParts: Part[], physics: SceneryColliders): void {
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

  const deckAt = (lx: number): number => {
    const wx = b.x + lx * cosY;
    const wz = b.z - lx * sinY;
    const baseY = rawTerrainHeight(wx, wz);
    const k = bridgeProfile(b, lx);
    return baseY + Math.max(0, b.crownY - baseY) * k;
  };

  // Warm storybook zonal bridge palette (harmonizes with Stage 3 honey curbs & teal/cream lantern streetlamps).
  const isFly = !!b.flyover;
  const deckCol = isFly ? 0xe4dfd4 : b.style === 'alun' ? 0xf0dfc2 : b.style === 'metro' ? 0xe5e6e0 : 0xebdcc2;
  const trimCol = isFly ? 0xfff4df : b.style === 'alun' ? 0xdf6b59 : b.style === 'metro' ? 0xf8f3e8 : 0xdfcca9;
  const pierCol = isFly ? 0xc2b6a4 : b.style === 'alun' ? 0xcfa982 : 0xb5aa98;
  const accentCol = b.style === 'bukit' ? 0x76b856 : b.style === 'alun' ? 0xf2b632 : b.style === 'metro' ? 0x4b9a96 : 0x7ba084;
  const railCol = isFly ? 0xfff7e6 : b.style === 'alun' ? 0xf4c24d : b.style === 'metro' ? 0xfff7e6 : 0xf6ebd6;

  // 1) Smoothly curved elevated flyover / bridge deck (high segment count -> < 1 mm chord error!) + exact Rapier colliders!
  const segs = isFly ? 24 : 18;
  const segLen = b.span / segs;
  const deckThick = isFly ? 0.68 : 0.52;
  const qTmp = new THREE.Quaternion();
  const eTmp = new THREE.Euler();

  for (let i = 0; i < segs; i++) {
    const lx0 = -b.span / 2 + i * segLen;
    const lx1 = lx0 + segLen;
    const lxm = (lx0 + lx1) / 2;
    const y0 = deckAt(lx0);
    const y1 = deckAt(lx1);
    const yMid = deckAt(lxm);
    const slope = Math.atan2(y1 - y0, segLen);
    const hyp = Math.hypot(segLen, y1 - y0) + 0.08;
    // ColorMesh uses 'XYZ' Euler order: alongX pitches around Z; alongZ (yaw=pi/2) pitches around X!
    const rx = alongX ? 0 : slope;
    const rz = alongX ? slope : 0;

    // Visual deck underside girder: top sits strictly below draped road surface (-0.09 m) so concrete never pokes through asphalt!
    addBox(parts, lxm, yMid - deckThick / 2 - 0.09, 0, hyp, deckThick, b.width + 0.36, deckCol, rx, rz);
    for (const sd of [-1, 1]) {
      // Side girder fascia strictly outside road width and below deck surface.
      addBox(parts, lxm, yMid - 0.34, sd * (b.width / 2 + 0.24), hyp, isFly ? 0.58 : 0.42, 0.3, trimCol, rx, rz);
      if (isFly) {
        // Low warm-sandstone highway parapet curb strictly along outer flyover edge.
        addBox(parts, lxm, yMid + 0.32, sd * (b.width / 2 + 0.06), hyp, 0.52, 0.26, trimCol, rx, rz);
      }
    }

    // Physical Rapier deck collider: top surface flush with visual draped deck so Glen's shoes ride cleanly on top of bridge ramps!
    const wx = b.x + lxm * cosY;
    const wz = b.z - lxm * sinY;
    const deckTopY = Math.max(yMid, (y0 + y1) * 0.5) + 0.008;
    eTmp.set(rx, yaw, rz, 'XYZ');
    qTmp.setFromEuler(eTmp);
    const qObj = { x: qTmp.x, y: qTmp.y, z: qTmp.z, w: qTmp.w };
    physics.addFixedCuboid(
      { x: hyp / 2, y: deckThick / 2, z: b.width / 2 },
      { x: wx, y: deckTopY - (deckThick / 2) * Math.cos(slope), z: wz },
      qObj,
    );
    // Solid Rapier railing / parapet colliders along both sides of every bridge & flyover so Glen cannot walk through them (still easily jumpable!).
    const railH = isFly ? 0.88 : 0.84;
    const railLat = b.width / 2 - 0.04;
    for (const sd of [-1, 1]) {
      const rwx = b.x + lxm * cosY + sd * railLat * sinY;
      const rwz = b.z - lxm * sinY + sd * railLat * cosY;
      physics.addFixedCuboid(
        { x: hyp / 2, y: railH / 2, z: 0.16 },
        { x: rwx, y: yMid + railH / 2, z: rwz },
        qObj,
      );
    }
  }

  // 2) Tall sculpted concrete viaduct piers planted deep into riverbanks & bed (leaving wide boat/swimming channel in center!).
  // Use the lowest deck underside across the pier's footprint so horizontal pier tops NEVER poke through sloping ramps!
  const pierOffsets = isFly ? [-b.span * 0.32, -b.span * 0.17, b.span * 0.17, b.span * 0.32] : [-b.span * 0.28, b.span * 0.28];
  const pierRot = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
  for (const px of pierOffsets) {
    const pyTop = Math.min(deckAt(px - 0.9), deckAt(px + 0.9)) - deckThick - 0.08;
    const pierBottom = -2.8;
    const pierH = Math.max(0.6, pyTop - pierBottom);
    const pierMidY = pierBottom + pierH * 0.5;
    if (isFly) {
      // Modern twin cylindrical concrete flyover columns + flared pier cap cross-beam (with solid Rapier colliders!).
      for (const sd of [-1, 1]) {
        const lz = sd * (b.width * 0.28);
        addCyl(parts, px, pierMidY, lz, 0.72, pierH, pierCol);
        addBox(parts, px, pyTop - 0.24, lz, 1.65, 0.48, 1.65, trimCol);
        physics.addFixedCuboid(
          { x: 0.72, y: pierH / 2, z: 0.72 },
          { x: b.x + px * cosY + lz * sinY, y: pierMidY, z: b.z - px * sinY + lz * cosY },
          pierRot,
        );
      }
      addBox(parts, px, pyTop - 0.34, 0, 1.25, 0.66, b.width - 1.2, pierCol);
      physics.addFixedCuboid(
        { x: 0.63, y: 0.33, z: (b.width - 1.2) / 2 },
        { x: b.x + px * cosY, y: pyTop - 0.34, z: b.z - px * sinY },
        pierRot,
      );
    } else {
      for (const sd of [-1, 1]) {
        const lz = sd * (b.width * 0.34);
        addBox(parts, px, pierMidY, lz, 1.25, pierH, 1.25, pierCol);
        physics.addFixedCuboid(
          { x: 0.63, y: pierH / 2, z: 0.63 },
          { x: b.x + px * cosY + lz * sinY, y: pierMidY, z: b.z - px * sinY + lz * cosY },
          pierRot,
        );
      }
      addBox(parts, px, pyTop - 0.28, 0, 1.05, 0.52, b.width - 0.6, pierCol);
      physics.addFixedCuboid(
        { x: 0.53, y: 0.26, z: (b.width - 0.6) / 2 },
        { x: b.x + px * cosY, y: pyTop - 0.28, z: b.z - px * sinY },
        pierRot,
      );
    }
  }

  // 3) Scenic railings, pastel-teal storybook lampposts & warm glowing lanterns along both sides.
  const railZ = b.width / 2 - 0.14;
  const posts = isFly ? 8 : 6;
  for (const sd of [-1, 1]) {
    for (let i = 0; i <= posts; i++) {
      const lx = -b.span / 2 + (b.span * i) / posts;
      const py = deckAt(lx);
      const isLamp = isFly ? i === 2 || i === 4 || i === 6 : i === 0 || i === posts || i === posts / 2;
      const postH = isFly ? 0.95 : isLamp ? 1.18 : 0.88;
      if (!isFly || isLamp) {
        addBox(parts, lx, py + postH / 2, sd * railZ, isLamp ? 0.32 : 0.2, postH, isLamp ? 0.32 : 0.2, trimCol);
      }
      if (isLamp) {
        // Harmonized pastel-teal & gold storybook lamps matching Stage 3 streetlamps!
        const poleH = isFly ? 3.2 : 0.36;
        addCyl(parts, lx, py + postH + poleH / 2, sd * railZ, isFly ? 0.08 : 0.055, poleH, isFly ? 0x4b8f96 : 0x4b8f96);
        if (isFly) {
          addBox(parts, lx, py + postH + poleH - 0.05, sd * (railZ - 0.48), 0.14, 0.1, 1.0, 0x4b8f96);
          addCyl(parts, lx, py + postH + poleH + 0.05, sd * (railZ - 0.88), 0.22, 0.14, 0xe8a44c);
          addSph(glowParts, lx, py + postH + poleH - 0.16, sd * (railZ - 0.88), 0.22, 0xfff2c2);
        } else {
          addCyl(parts, lx, py + postH + poleH + 0.38, sd * railZ, 0.22, 0.12, 0xe8a44c);
          addSph(glowParts, lx, py + postH + poleH + 0.20, sd * railZ, 0.22, 0xfff0b2);
        }
      }
      if (i < posts) {
        const lxNext = -b.span / 2 + (b.span * (i + 1)) / posts;
        const lxm = (lx + lxNext) / 2;
        const y0 = deckAt(lx);
        const y1 = deckAt(lxNext);
        const ym = (y0 + y1) / 2;
        const sl = Math.atan2(y1 - y0, lxNext - lx);
        const rl = Math.hypot(lxNext - lx, y1 - y0);
        const rRx = alongX ? 0 : sl;
        const rRz = alongX ? sl : 0;
        addBox(parts, lxm, ym + (isFly ? 0.86 : 0.78), sd * railZ, rl, 0.11, 0.14, railCol, rRx, rRz);
        if (!isFly) addBox(parts, lxm, ym + 0.42, sd * railZ, rl, 0.08, 0.1, railCol, rRx, rRz);
      }
    }
    // Signature overhead parabolic steel arch on Metropolitan Flyover & Bank Bridge!
    if (b.style === 'metro') {
      const archSegs = 8;
      const archH = isFly ? 5.0 : 4.2;
      const spanFrac = isFly ? 0.56 : 0.84;
      for (let i = 0; i < archSegs; i++) {
        const t0 = i / archSegs;
        const t1 = (i + 1) / archSegs;
        const x0 = -b.span * spanFrac * 0.5 + b.span * spanFrac * t0;
        const x1 = -b.span * spanFrac * 0.5 + b.span * spanFrac * t1;
        const y0 = deckAt(x0) + Math.sin(t0 * Math.PI) * archH;
        const y1 = deckAt(x1) + Math.sin(t1 * Math.PI) * archH;
        const xm = (x0 + x1) / 2;
        const ym = (y0 + y1) / 2;
        const sl = Math.atan2(y1 - y0, x1 - x0);
        const len = Math.hypot(x1 - x0, y1 - y0) + 0.08;
        addBox(parts, xm, ym, sd * (railZ + 0.08), len, 0.36, 0.36, 0xffffff, alongX ? 0 : sl, alongX ? sl : 0);
        if (i > 0) {
          const dY = deckAt(x0);
          const cabH = y0 - dY;
          if (cabH > 0.4) addCyl(parts, x0, dY + cabH / 2, sd * (railZ + 0.08), 0.045, cabH, accentCol);
        }
      }
    }
  }
}

/** Build one illuminated concrete Road Underpass with retaining walls, striped clearance portals & walkable green park bridge overhead! */
function buildUnderpassParts(u: CityUnderpass, parts: Part[], glowParts: Part[], physics: SceneryColliders): void {
  const alongX = u.axis === 'x';
  const yaw = alongX ? 0 : Math.PI / 2;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const groundRef = rawTerrainHeight(u.x, u.z);
  const roofY = groundRef + 0.42; // walkable overhead garden bridge deck!
  const roofThick = 0.48;

  const addBox = (target: Part[], lx: number, ly: number, lz: number, sx: number, sy: number, sz: number, color: number): void => {
    const wx = u.x + lx * cosY + lz * sinY;
    const wz = u.z - lx * sinY + lz * cosY;
    target.push({ g: box(sx, sy, sz), c: color, p: [wx, ly, wz], r: [0, yaw, 0] });
  };

  const CONCRETE = 0xe7dfd0;
  const WALL_TRIM = 0xfaf2e1;
  const DARK_STRIPE = 0x3b4852;
  const WARN_YELLOW = 0xffcf40;
  const PARK_GRASS = 0x7bc25c;

  // 1) Concrete retaining walls flanking both sides of the sunken trench (underground walls continuous; ground-level guard parapets open cleanly at the central park bridge!).
  const wingLen = Math.max(1, (u.span - 2 - u.roofSpan) * 0.5);
  const wingCenter = u.roofSpan * 0.5 + wingLen * 0.5;
  for (const sd of [-1, 1]) {
    const lz = sd * (u.width * 0.5 + 0.45);
    // Underground concrete tunnel wall (sits at/below ground level, NEVER blocking the overhead bridge entrance!)
    const underH = u.depth + 0.4;
    addBox(parts, 0, groundRef - underH * 0.5 + 0.05, lz, u.span - 2, underH, 0.72, CONCRETE);
    const wxFull = u.x + lz * sinY;
    const wzFull = u.z + lz * cosY;
    physics.addFixedCuboid(
      { x: alongX ? (u.span - 2) * 0.5 : 0.42, y: underH * 0.5, z: alongX ? 0.42 : (u.span - 2) * 0.5 },
      { x: wxFull, y: groundRef - underH * 0.5 + 0.05, z: wzFull },
    );
    // Ground-level safety rim parapets ONLY along the two open-trench wings (leaving the central park bridge & Bank stairs 100% OPEN!).
    for (const sx of [-1, 1]) {
      const lxWing = sx * wingCenter;
      addBox(parts, lxWing, groundRef + 0.16, lz, wingLen, 0.24, 0.86, WALL_TRIM);
      addBox(parts, lxWing, groundRef + 0.56, sd * (u.width * 0.5 + 0.58), wingLen, 0.58, 0.26, WALL_TRIM);
      const wxW = u.x + lxWing * cosY + lz * sinY;
      const wzW = u.z - lxWing * sinY + lz * cosY;
      physics.addFixedCuboid(
        { x: alongX ? wingLen * 0.5 : 0.44, y: 0.44, z: alongX ? 0.44 : wingLen * 0.5 },
        { x: wxW, y: groundRef + 0.44, z: wzW },
      );
    }
  }

  // 2) Covered tunnel roof slab & lush landscaped overhead pedestrian park bridge!
  addBox(parts, 0, roofY - roofThick * 0.5, 0, u.roofSpan, roofThick, u.width + 1.8, CONCRETE);
  // Crisp pedestrian walkway paving + twin lush green garden planter strips on the roof bridge!
  const walkW = u.roofSpan - 3.2;
  addBox(parts, 0, roofY + 0.04, 0, walkW, 0.1, u.width + 2.0, 0xf2e0be);
  for (const sx of [-1, 1]) {
    const px = sx * (u.roofSpan * 0.5 - 0.85);
    addBox(parts, px, roofY + 0.26, 0, 1.5, 0.44, u.width + 1.6, WALL_TRIM);
    addBox(parts, px, roofY + 0.49, 0, 1.15, 0.12, u.width + 1.2, PARK_GRASS);
    // Solid Rapier collider for each raised green planter strip so Glen stands cleanly on top instead of sinking waist-deep!
    const pwx = u.x + px * cosY;
    const pwz = u.z - px * sinY;
    physics.addFixedCuboid(
      { x: alongX ? 0.75 : (u.width + 1.6) * 0.5, y: 0.275, z: alongX ? (u.width + 1.6) * 0.5 : 0.75 },
      { x: pwx, y: roofY + 0.275, z: pwz },
    );
    // Cute rounded storybook shrubs with tiny blossoms lining the overhead park bridge!
    let bi = 0;
    for (let pz = -u.width * 0.36; pz <= u.width * 0.36; pz += 3.2) {
      const wx = u.x + px * cosY + pz * sinY;
      const wz = u.z - px * sinY + pz * cosY;
      parts.push({ g: sph(0.55, 7, 5), c: 0x7dc256, p: [wx, roofY + 0.80, wz] });
      parts.push({ g: sph(0.16, 5, 4), c: bi++ % 2 === 0 ? 0xf092a8 : 0xf6af53, p: [wx, roofY + 1.28, wz] });
    }
    // Signature yellow-and-black striped safety portal clearance beams at both tunnel mouths!
    const mouthX = sx * (u.roofSpan * 0.5 + 0.08);
    for (let k = -3; k <= 3; k++) {
      addBox(parts, mouthX, roofY - 0.28, k * 1.9, 0.22, 0.34, 0.95, k % 2 === 0 ? WARN_YELLOW : DARK_STRIPE);
    }
  }

  // 2b) Wide, inviting 3-step grand stone stairs on BOTH ends of the overhead park bridge (connecting directly to the Bank & Alun-Alun!).
  const stepCount = 3;
  const stepRun = 0.44;
  const stepBaseZ = u.width * 0.5 + 0.9;
  for (const sd of [-1, 1]) {
    for (let st = 0; st < stepCount; st++) {
      const frac = 1 - (st + 0.5) / stepCount;
      const topY = groundRef + (roofY - groundRef) * frac + 0.04;
      const h = Math.max(0.14, topY - (groundRef - 0.12));
      const lz = sd * (stepBaseZ + (st + 0.5) * stepRun);
      addBox(parts, 0, topY - h * 0.5, lz, walkW + 0.3, h, stepRun + 0.04, st % 2 === 0 ? 0xf4e8ce : 0xe7d6b6);
      const swx = u.x + lz * sinY;
      const swz = u.z + lz * cosY;
      physics.addFixedCuboid(
        { x: alongX ? (walkW + 0.3) * 0.5 : (stepRun + 0.04) * 0.5, y: h * 0.5, z: alongX ? (stepRun + 0.04) * 0.5 : (walkW + 0.3) * 0.5 },
        { x: swx, y: topY - h * 0.5, z: swz },
      );
    }
  }

  // 3) Warm glowing ceiling LED light strips inside the underpass tunnel (cheery & bright for kids!).
  for (const sx of [-3.2, 0, 3.2]) {
    for (const sz of [-3.2, 3.2]) {
      addBox(glowParts, sx, roofY - roofThick - 0.04, sz, 2.2, 0.08, 0.36, 0xfff5cc);
    }
  }

  // 4) Walkable static Rapier collider for the overhead pedestrian park bridge!
  physics.addFixedCuboid(
    { x: alongX ? u.roofSpan * 0.5 : (u.width + 2.0) * 0.5, y: roofThick * 0.5, z: alongX ? (u.width + 2.0) * 0.5 : u.roofSpan * 0.5 },
    { x: u.x, y: roofY + 0.08 - roofThick * 0.5, z: u.z },
  );

  // 5) Smooth sloped Rapier deck colliders along the sunken underpass road floor so Glen never sinks into the 2.5 m heightfield chord on ramps!
  const rampSegs = 16;
  const rLen = u.span / rampSegs;
  const rThick = 0.36;
  const eU = new THREE.Euler();
  const qU = new THREE.Quaternion();
  for (let i = 0; i < rampSegs; i++) {
    const lx0 = -u.span * 0.5 + i * rLen;
    const lx1 = lx0 + rLen;
    const lxm = (lx0 + lx1) * 0.5;
    const y0 = terrainHeight(u.x + lx0 * cosY, u.z - lx0 * sinY);
    const y1 = terrainHeight(u.x + lx1 * cosY, u.z - lx1 * sinY);
    const yMid = terrainHeight(u.x + lxm * cosY, u.z - lxm * sinY);
    const sl = Math.atan2(y1 - y0, rLen);
    const hyp = Math.hypot(rLen, y1 - y0) + 0.06;
    const rx = alongX ? 0 : sl;
    const rz = alongX ? sl : 0;
    eU.set(rx, yaw, rz, 'XYZ');
    qU.setFromEuler(eU);
    const topY = Math.max(yMid, (y0 + y1) * 0.5) + 0.008;
    physics.addFixedCuboid(
      { x: hyp * 0.5, y: rThick * 0.5, z: (u.width - 0.3) * 0.5 },
      { x: u.x + lxm * cosY, y: topY - (rThick * 0.5) * Math.cos(sl), z: u.z - lxm * sinY },
      { x: qU.x, y: qU.y, z: qU.z, w: qU.w },
    );
  }
}

function buildDockParts(d: RiverDock, parts: Part[], glowParts: Part[], physics: SceneryColliders): void {
  const dir = -d.side; // +1 if on west bank (extending east into river), -1 if on east bank
  const wood = 0xc98f58;
  const darkWood = 0x8d5c38;
  const creamCap = 0xfff2cf;
  const waterY = riverWaterY(d.z);

  // Main warm honey-oak dock platform.
  parts.push({ g: box(d.length, 0.24, d.width), c: wood, p: [d.x, d.deckY - 0.12, d.z] });
  // Plank edge trim beams.
  for (const sz of [-1, 1]) {
    parts.push({ g: box(d.length + 0.1, 0.16, 0.16), c: darkWood, p: [d.x, d.deckY - 0.04, d.z + sz * (d.width / 2 - 0.08)] });
  }
  // Pilings into riverbed + rounded cream bollard caps.
  for (const sx of [-0.42, 0.42]) {
    for (const sz of [-0.42, 0.42]) {
      const px = d.x + sx * d.length;
      const pz = d.z + sz * d.width;
      parts.push({ g: cyl(0.14, 0.16, d.deckY + 2.3, 7), c: darkWood, p: [px, (d.deckY - 2.1) / 2, pz] });
      parts.push({ g: cyl(0.15, 0.15, 0.52, 7), c: darkWood, p: [px, d.deckY + 0.26, pz] });
      parts.push({ g: sph(0.15, 6, 4), c: creamCap, p: [px, d.deckY + 0.55, pz] });
    }
  }
  // Inviting wooden stairs stepping right down into the river water!
  const stepX = d.x + dir * (d.length / 2 + 0.55);
  parts.push({ g: box(1.1, 0.18, 2.2), c: wood, p: [stepX, (d.deckY + waterY) / 2, d.z] });
  parts.push({ g: box(1.0, 0.16, 2.0), c: wood, p: [stepX + dir * 0.75, waterY - 0.05, d.z] });

  // Storybook teal lantern post + bright red-and-white lifebuoy so kids spot the swimming exit immediately!
  const postX = d.x + dir * (d.length / 2 - 0.4);
  const postZ = d.z - d.width / 2 + 0.35;
  parts.push({ g: cyl(0.08, 0.095, 2.1, 7), c: 0x4b8f96, p: [postX, d.deckY + 1.05, postZ] });
  parts.push({ g: cyl(0.24, 0.24, 0.10, 8), c: 0xe8a44c, p: [postX, d.deckY + 2.38, postZ] });
  parts.push({ g: sph(0.24, 7, 5), c: 0xef5a52, p: [postX, d.deckY + 1.15, postZ + 0.12], s: [1, 1, 0.45] });
  parts.push({ g: sph(0.12, 6, 4), c: 0xffffff, p: [postX, d.deckY + 1.15, postZ + 0.15], s: [1, 1, 0.5] });
  glowParts.push({ g: sph(0.21, 7, 5), c: 0xfff0b2, p: [postX, d.deckY + 2.20, postZ] });

  // Solid Rapier deck collider.
  physics.addFixedCuboid({ x: d.length / 2, y: 0.2, z: d.width / 2 }, { x: d.x, y: d.deckY - 0.2, z: d.z });
}

/**
 * Smooth rounded clay riverbank boulders & shallow waterline stepping stones hugging Sungai Botanica (IMG_3901).
 * Kept cleanly along the sloping banks & shallow edges so swimming channels, docks, and bridges remain 100% open!
 */
function buildRiverbankStones(parts: Part[]): void {
  const hash1 = (v: number): number => {
    const s = Math.sin(v * 12.9898 + 4.1414) * 43758.5453;
    return s - Math.floor(s);
  };
  const nearBridgeOrDock = (x: number, z: number): boolean => {
    for (const b of RIVER_BRIDGES) {
      if (Math.hypot(x - b.x, z - b.z) < Math.max(b.span, b.width) * 0.55 + 3.2) return true;
    }
    for (const d of RIVER_DOCKS) {
      if (Math.hypot(x - d.x, z - d.z) < 5.6) return true;
    }
    return false;
  };

  const stoneColors = [0xc9c0b4, 0xbab1a4, 0xd8c3a8, 0xc79a7e];
  // Clustered rounded clay stones hugging both riverbanks from highland Bukit down to the coastal estuary.
  for (let z = -126; z <= 134; z += 7.5) {
    const cx = riverCenterX(z);
    const hw = riverHalfWidth(z);
    const wy = riverWaterY(z);
    for (const side of [-1, 1] as const) {
      const h = hash1(z * 1.7 + side * 31.3);
      if (h > 0.72) continue;
      const lat = side * (hw * (0.94 + h * 0.24));
      const x = cx + lat;
      const zz = z + (hash1(z + side * 9) - 0.5) * 3.0;
      if (nearBridgeOrDock(x, zz)) continue;
      const y = Math.max(wy - 0.18, terrainHeight(x, zz));
      const r = 0.55 + hash1(z * 3.1 + side * 7) * 0.52;
      const col = stoneColors[Math.floor(hash1(z * 2.3 + side * 19) * stoneColors.length)];
      // Main smooth rounded riverbank boulder + cozy companion pebble
      parts.push({
        g: sph(1, 6, 4),
        c: col,
        p: [x, y + r * 0.24, zz],
        r: [0, h * Math.PI, 0],
        s: [r * 1.25, r * 0.62, r * 1.0],
      });
      if (h < 0.45) {
        const r2 = r * 0.56;
        parts.push({
          g: sph(1, 5, 4),
          c: stoneColors[(Math.floor(h * 11) + 1) % stoneColors.length],
          p: [x - side * r * 0.65, y + r2 * 0.16, zz + 0.65],
          s: [r2 * 1.15, r2 * 0.55, r2 * 0.95],
        });
      }
      // Occasional velvety moss tuft hugging the upper boulder shoulder (IMG_3901!)
      if (h < 0.34) {
        parts.push({
          g: sph(1, 5, 4),
          c: 0x7cc057,
          p: [x + side * r * 0.35, y + r * 0.48, zz - 0.2],
          s: [r * 0.65, r * 0.36, r * 0.62],
        });
      }
    }
  }

  // Shallow scenic stepping stone clusters right beside the clear turquoise water edge near Alun-Alun & Bukit banks!
  const shallowZones: [number, number, -1 | 1][] = [
    [19, 26, -1],
    [-26, -18, 1],
    [-76, -68, -1],
  ];
  for (const [z0, z1, side] of shallowZones) {
    let idx = 0;
    for (let z = z0; z <= z1; z += 1.65) {
      const cx = riverCenterX(z);
      const hw = riverHalfWidth(z);
      const wy = riverWaterY(z);
      const wobble = Math.sin(z * 1.2) * 0.35;
      const x = cx + side * (hw * 0.80 + wobble);
      if (nearBridgeOrDock(x, z)) continue;
      parts.push({
        g: cyl(0.46, 0.52, 0.28, 7),
        c: idx++ % 2 === 0 ? 0xe7c79d : 0xc0b7ab,
        p: [x, wy - 0.04, z],
        r: [0, idx * 0.45, 0],
        s: [1.15, 1, 0.88],
      });
    }
  }
}

export interface RiverVisualsHandle {
  update(dt: number): void;
  setMood(mode: 'day' | 'sunset' | 'night', weather?: 'clear' | 'rain'): void;
  dispose(): void;
}

export function mountRiverVisuals(ctx: LevelContext, physics: SceneryColliders, finish?: CityFinish): RiverVisualsHandle {
  const { root } = ctx;
  const { mesh: waterMesh, mat: waterMat } = buildRiverRibbon();
  if (finish) {
    waterMat.defines.PLANAR = 1;
    waterMat.uniforms.uMirror = finish.mirror;
    waterMat.uniforms.uReflection = finish.strength;
  }
  root.add(waterMesh);

  const solidParts: Part[] = [];
  const glowParts: Part[] = [];
  for (const b of RIVER_BRIDGES) buildBridgeParts(b, solidParts, glowParts, physics);
  for (const d of RIVER_DOCKS) buildDockParts(d, solidParts, glowParts, physics);
  for (const u of CITY_UNDERPASSES) buildUnderpassParts(u, solidParts, glowParts, physics);
  buildRiverbankStones(solidParts);

  const solidGeo = merge(solidParts);
  const solidMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.02 });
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
    glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xfff5d4, toneMapped: false });
    glowMesh = new THREE.Mesh(glowGeo, glowMat);
    glowMesh.name = 'river-bridge-lanterns';
    glowMesh.frustumCulled = false;
    root.add(glowMesh);
  }
  // 1-draw-call shimmering mirror-water surface over every Alun-Alun & park fountain pond (concentric ripples + Fresnel sky sheen).
  let pondMesh: THREE.Mesh | null = null;
  let pondGeo: THREE.BufferGeometry | null = null;
  let pondMat: THREE.ShaderMaterial | null = null;
  if (CITY_LAYOUT.ponds.length > 0) {
    const pondGeos: THREE.BufferGeometry[] = [];
    for (const p of CITY_LAYOUT.ponds) {
      const span = Math.max(1.2, p.r * 2 - 0.56);
      const g = new THREE.PlaneGeometry(span, span, 1, 1);
      g.rotateX(-Math.PI / 2);
      g.translate(p.x, groundY(p.x, p.z) + 0.255, p.z);
      pondGeos.push(g);
    }
    pondGeo = mergeGeometries(pondGeos, false);
    for (const g of pondGeos) g.dispose();
    if (pondGeo) {
      pondMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: waterMat.uniforms.uTime,
          uShallow: waterMat.uniforms.uShallow,
          uCenter: waterMat.uniforms.uCenter,
          uSky: waterMat.uniforms.uSky,
          uSunDir: waterMat.uniforms.uSunDir,
          uGlint: waterMat.uniforms.uGlint,
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          varying vec3 vWorld;
          void main() {
            vUv = uv;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorld = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform vec3 uShallow;
          uniform vec3 uCenter;
          uniform vec3 uSky;
          uniform vec3 uSunDir;
          uniform vec3 uGlint;
          varying vec2 vUv;
          varying vec3 vWorld;
          void main() {
            vec2 d = vUv * 2.0 - 1.0;
            float r = length(d);
            // Concentric fountain ripples radiating smoothly from the centre pedestal.
            float ring = sin(r * 22.0 - uTime * 3.8);
            float ring2 = sin(r * 38.0 - uTime * 5.2 + atan(d.y, d.x) * 3.0);
            vec2 dir = r > 0.001 ? d / r : vec2(1.0, 0.0);
            vec3 N = normalize(vec3(dir.x * (ring * 0.14 + ring2 * 0.05), 1.0, dir.y * (ring * 0.14 + ring2 * 0.05)));
            vec3 V = normalize(cameraPosition - vWorld);
            float grazing = 1.0 - clamp(dot(V, N), 0.0, 1.0);
            vec3 col = mix(uCenter, uShallow, smoothstep(0.18, 0.92, r));
            // Glossy mirror sky reflection + concentric white fountain foam around centre spout.
            col = mix(col, uSky * 1.06, 0.34 + 0.52 * grazing * grazing);
            float spec = pow(max(dot(reflect(-V, N), uSunDir), 0.0), 96.0);
            col += uGlint * (spec * 0.85 + smoothstep(0.65, 0.98, ring) * 0.08);
            float spoutFoam = (1.0 - smoothstep(0.14, 0.34, r)) * (0.45 + 0.55 * smoothstep(-0.2, 0.8, ring));
            col = mix(col, vec3(0.96, 0.99, 1.0), spoutFoam * 0.62);
            gl_FragColor = vec4(col, 0.90);
            #include <colorspace_fragment>
          }
        `,
        transparent: true,
        depthWrite: false,
      });
      pondMesh = new THREE.Mesh(pondGeo, pondMat);
      pondMesh.name = 'city-mirror-ponds';
      pondMesh.renderOrder = 2;
      pondMesh.frustumCulled = false;
      root.add(pondMesh);
    }
  }

  return {
    update(dt: number) {
      waterMat.uniforms.uTime.value += dt;
    },
    setMood(mode: 'day' | 'sunset' | 'night', weather: 'clear' | 'rain' = 'clear') {
      const rainy = weather === 'rain';
      waterMat.uniforms.uSunDir.value.set(...(mode === 'night' ? NIGHT.sunOffset : mode === 'sunset' ? SUNSET.discOffset : DAY.sunOffset)).normalize();
      waterMat.uniforms.uGlint.value.setHex(
        mode === 'night' ? 0x799acc : mode === 'sunset' ? (rainy ? 0xd98a62 : 0xff812a) : rainy ? 0xdbefff : 0xfff5d4,
      );
      waterMat.uniforms.uSky.value.setHex(
        mode === 'night' ? 0x162544 : mode === 'sunset' ? (rainy ? 0xc9968c : 0xf5a96b) : rainy ? 0x9fc4de : 0x6ecff7,
      );
      if (mode === 'night') {
        waterMat.uniforms.uShallow.value.setHex(0x1f5c78);
        waterMat.uniforms.uCenter.value.setHex(0x0f3252);
      } else if (mode === 'sunset') {
        waterMat.uniforms.uShallow.value.setHex(rainy ? 0x4b9aa4 : 0x52b6b8);
        waterMat.uniforms.uCenter.value.setHex(rainy ? 0x2a617f : 0x2c6e91);
      } else {
        waterMat.uniforms.uShallow.value.setHex(rainy ? 0x69c6cc : 0x77dfd5);
        waterMat.uniforms.uCenter.value.setHex(rainy ? 0x3588ad : 0x389cc2);
      }
      if (glowMat) {
        glowMat.color.setHex(mode === 'night' ? 0xffde78 : mode === 'sunset' || rainy ? 0xffe596 : 0xfff5d4);
      }
    },
    dispose() {
      waterMesh.geometry.dispose();
      waterMat.dispose();
      solidGeo.dispose();
      solidMat.dispose();
      glowGeo?.dispose();
      glowMat?.dispose();
      pondGeo?.dispose();
      pondMat?.dispose();
      if (pondMesh) pondMesh.removeFromParent();
    },
  };
}
