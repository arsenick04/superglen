import * as THREE from 'three';
import { ATLAS_TILES, T } from './CityAtlas';
import { riverSample } from './CityRiver';
import {
  SEA_LEVEL,
  TERRAIN_CELLS,
  TERRAIN_HALF,
  TERRAIN_SIZE,
  islandCoastDist,
  mountainRimWeight,
  roadGroundY,
  terrainHeight,
  terrainNormal,
} from './CityTerrain';

const tmpCol = new THREE.Color();
const tmpColB = new THREE.Color();

function clamp01(t: number): number {
  return t <= 0 ? 0 : t >= 1 ? 1 : t;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

/** Smooth 2D value noise for natural terrain tinting & sculpted mountain ridges. */
function hash2(ix: number, iz: number): number {
  const s = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function noise2(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function ridgedFbm(x: number, z: number): number {
  let sum = 0;
  let amp = 0.56;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    const n = 1 - Math.abs(noise2(x * freq, z * freq) * 2 - 1);
    sum += n * n * amp;
    freq *= 2.08;
    amp *= 0.48;
  }
  return sum;
}

// ---- 1. Subdivided Island Terrain Mesh (1 draw call) ------------------------------------------------------------------------

/**
 * Single draw-call subdivided island ground mesh using `CityMaterial` (grass atlas tile on land, smooth sand on beaches,
 * river pebbles & mossy riverbanks along Sungai Botanica, volcanic rock & mossy slopes on North/NE foothills).
 */
export function buildIslandTerrainMesh(mat: THREE.Material): THREE.Mesh {
  const n = TERRAIN_CELLS;
  const stride = n + 1;
  const verts = stride * stride;
  const pos = new Float32Array(verts * 3);
  const nrm = new Float32Array(verts * 3);
  const col = new Float32Array(verts * 3);
  const uv = new Float32Array(verts * 2);
  const tile = new Uint8Array(verts);
  const invM = 1 / ATLAS_TILES[T.grass].meters;
  const step = TERRAIN_SIZE / n;

  const cMeadow = new THREE.Color(0x6db95b);
  const cHighland = new THREE.Color(0x529b4a);
  const cSunny = new THREE.Color(0x82c762);
  const cSand = new THREE.Color(0xedd59e);
  const cWetSand = new THREE.Color(0xcba86e);
  const cSeabed = new THREE.Color(0x479da0);
  const cRiverBank = new THREE.Color(0x9a9c7a);
  const cRiverBed = new THREE.Color(0x4f938f);
  const cRock = new THREE.Color(0x7d7a72);

  for (let r = 0; r <= n; r++) {
    const z = -TERRAIN_HALF + r * step;
    for (let c = 0; c <= n; c++) {
      const x = -TERRAIN_HALF + c * step;
      const idx = r * stride + c;
      const y = terrainHeight(x, z);
      const [nx, ny, nz] = terrainNormal(x, z);
      const i3 = idx * 3;
      pos[i3] = x;
      pos[i3 + 1] = y;
      pos[i3 + 2] = z;
      nrm[i3] = nx;
      nrm[i3 + 1] = ny;
      nrm[i3 + 2] = nz;
      uv[idx * 2] = (x + TERRAIN_HALF) * invM;
      uv[idx * 2 + 1] = (z + TERRAIN_HALF) * invM;

      const cd = islandCoastDist(x, z);
      const mRim = mountainRimWeight(x, z);
      const patch = noise2(x * 0.035, z * 0.035);
      const fine = noise2(x * 0.11 + 17, z * 0.11 - 9);

      // Base tropical turf with natural Bandung highland depth on taller hills.
      tmpCol.copy(cMeadow);
      tmpCol.lerp(cSunny, smoothstep(0.35, 0.85, patch) * 0.42);
      tmpCol.lerp(cHighland, smoothstep(0.6, 2.0, y) * 0.45 + mRim * 0.35);
      // Subtle grass speckle variation so meadows never look flat.
      tmpCol.multiplyScalar(0.94 + fine * 0.12);

      // Riverbank pebble / sandy shoal shading along Sungai Botanica.
      const rv = riverSample(x, z);
      const riverMix = 1 - smoothstep(rv.halfW - 0.5, rv.halfW + 4.4, rv.dist);
      if (riverMix > 0.01) {
        tmpColB.copy(cRiverBank);
        const sub = smoothstep(rv.waterY + 0.15, rv.waterY - 1.2, y);
        tmpColB.lerp(cWetSand, smoothstep(0.0, 0.45, sub) * 0.7);
        tmpColB.lerp(cRiverBed, smoothstep(0.35, 1.0, sub));
        tmpCol.lerp(tmpColB, riverMix);
      }

      // Beach & coastal sand transition on non-mountain rims.
      const beachMix = smoothstep(-6, 5, cd) * (1 - mRim);
      if (beachMix > 0.01) {
        tmpColB.copy(cSand);
        const wet = smoothstep(0.1, -0.55, y);
        tmpColB.lerp(cWetSand, wet * 0.8);
        const deep = smoothstep(-0.55, -1.9, y);
        tmpColB.lerp(cSeabed, deep);
        tmpCol.lerp(tmpColB, beachMix);
      }

      // Exposed cliff rock on steeper mountain foothills.
      const slope = 1 - ny;
      const rockMix = smoothstep(0.12, 0.34, slope) * (0.4 + 0.6 * mRim);
      if (rockMix > 0.01) tmpCol.lerp(cRock, rockMix * 0.85);

      col[i3] = tmpCol.r;
      col[i3 + 1] = tmpCol.g;
      col[i3 + 2] = tmpCol.b;
      tile[idx] = beachMix > 0.55 || rockMix > 0.5 || riverMix > 0.45 ? 0 : T.grass;
    }
  }

  const indices = new Uint32Array(n * n * 6);
  let k = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const a = r * stride + c;
      const b = a + 1;
      const d = a + stride;
      const e = d + 1;
      // Match Rapier heightfield diagonal split cleanly.
      indices[k++] = a;
      indices[k++] = d;
      indices[k++] = b;
      indices[k++] = b;
      indices[k++] = d;
      indices[k++] = e;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aUv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('aTile', new THREE.BufferAttribute(tile, 1));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeBoundingSphere();

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'island-terrain';
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

// ---- 2. Terrain-Draped Ground / Road / Plaza Builder (1 draw call per level) ------------------------------------------------

export interface DrapedItem {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  yOffset: number;
  color: number;
  tile: number;
  step: number;
}

/**
 * Collects terrain-draped surface strips (roads, sidewalks, crossings, lane markings, district grass tints, plazas)
 * and bakes them into a single `CityMaterial`-compatible `THREE.Mesh` hugging `roadGroundY(x, z)` (rising smoothly over bridges!).
 */
export class DrapedLayer {
  readonly items: DrapedItem[] = [];

  add(x0: number, z0: number, x1: number, z1: number, yOffset: number, color: number, tile: number, step = 4): void {
    if (x1 <= x0 || z1 <= z0) return;
    this.items.push({ x0, z0, x1, z1, yOffset, color, tile, step });
  }

  bake(mat: THREE.Material, name: string): THREE.Mesh | null {
    if (this.items.length === 0) return null;
    let totalVerts = 0;
    let totalIndices = 0;
    const grids: { nx: number; nz: number }[] = [];
    for (const it of this.items) {
      const nx = Math.max(1, Math.ceil((it.x1 - it.x0) / it.step));
      const nz = Math.max(1, Math.ceil((it.z1 - it.z0) / it.step));
      grids.push({ nx, nz });
      totalVerts += (nx + 1) * (nz + 1);
      totalIndices += nx * nz * 6;
    }

    const pos = new Float32Array(totalVerts * 3);
    const nrm = new Float32Array(totalVerts * 3);
    const col = new Float32Array(totalVerts * 3);
    const uv = new Float32Array(totalVerts * 2);
    const tile = new Uint8Array(totalVerts);
    const idx = new Uint32Array(totalIndices);

    let vOff = 0;
    let iOff = 0;

    for (let m = 0; m < this.items.length; m++) {
      const it = this.items[m];
      const { nx, nz } = grids[m];
      const dx = (it.x1 - it.x0) / nx;
      const dz = (it.z1 - it.z0) / nz;
      const invM = it.tile > 0 ? 1 / ATLAS_TILES[it.tile].meters : 0;
      tmpCol.setHex(it.color);
      const rC = tmpCol.r;
      const gC = tmpCol.g;
      const bC = tmpCol.b;
      const stride = nx + 1;

      for (let rz = 0; rz <= nz; rz++) {
        const z = it.z0 + rz * dz;
        for (let cx = 0; cx <= nx; cx++) {
          const x = it.x0 + cx * dx;
          const v = vOff + rz * stride + cx;
          const v3 = v * 3;
          const y = roadGroundY(x, z) + it.yOffset;
          const [unx, uny, unz] = terrainNormal(x, z);
          pos[v3] = x;
          pos[v3 + 1] = y;
          pos[v3 + 2] = z;
          nrm[v3] = unx;
          nrm[v3 + 1] = uny;
          nrm[v3 + 2] = unz;
          col[v3] = rC;
          col[v3 + 1] = gC;
          col[v3 + 2] = bC;
          if (it.tile > 0) {
            uv[v * 2] = (x - it.x0) * invM;
            uv[v * 2 + 1] = (z - it.z0) * invM;
            tile[v] = it.tile;
          }
        }
      }

      for (let rz = 0; rz < nz; rz++) {
        for (let cx = 0; cx < nx; cx++) {
          const a = vOff + rz * stride + cx;
          const b = a + 1;
          const d = a + stride;
          const e = d + 1;
          idx[iOff++] = a;
          idx[iOff++] = d;
          idx[iOff++] = b;
          idx[iOff++] = b;
          idx[iOff++] = d;
          idx[iOff++] = e;
        }
      }

      vOff += (nx + 1) * (nz + 1);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aUv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('aTile', new THREE.BufferAttribute(tile, 1));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    return mesh;
  }
}

// ---- 3. Animated Tropical Ocean with Shoreline Foam (1 draw call) -----------------------------------------------------------

const OCEAN_VERT = /* glsl */ `
attribute float aCoast;
varying vec3 vWorld;
varying float vCoast;
uniform float uTime;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float swell = sin(wp.x * 0.045 + uTime * 1.15) * cos(wp.z * 0.038 - uTime * 0.9) * 0.14;
  swell += sin((wp.x + wp.z) * 0.09 - uTime * 1.6) * 0.05;
  wp.y += swell * smoothstep(-4.0, 22.0, aCoast);
  vWorld = wp.xyz;
  vCoast = aCoast;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const OCEAN_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uShallow;
uniform vec3 uDeep;
uniform vec3 uSky;
uniform vec3 uSunDir;
varying vec3 vWorld;
varying float vCoast;

void main() {
  // Distance from shore -> turquoise shallows to rich tropical azure.
  float depthT = smoothstep(-2.0, 62.0, vCoast);
  vec3 water = mix(uShallow, uDeep, depthT);

  // Crisp animated wave ripples & sunlit sparkles.
  vec2 p = vWorld.xz * 0.14;
  float w1 = sin(p.x * 1.7 + uTime * 1.3 + sin(p.y * 1.1 - uTime * 0.8));
  float w2 = cos(p.y * 2.1 - uTime * 1.5 + cos(p.x * 1.4 + uTime * 0.7));
  float ripple = (w1 + w2) * 0.5;
  water += vec3(0.035, 0.055, 0.07) * ripple;

  // Specular sun glint on water ripples.
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 N = normalize(vec3(w1 * 0.08, 1.0, w2 * 0.08));
  vec3 H = normalize(V + normalize(uSunDir));
  float spec = pow(max(dot(N, H), 0.0), 44.0);
  water += vec3(1.0, 0.96, 0.84) * spec * 0.55;

  // Soft animated white surf foam hugging the organic beaches.
  float foamWave = sin(vCoast * 0.75 - uTime * 2.1 + sin(vWorld.x * 0.08 + vWorld.z * 0.08) * 1.5);
  float shoreBand = 1.0 - smoothstep(-2.0, 9.5, abs(vCoast - 1.5));
  float foam = shoreBand * smoothstep(0.15, 0.78, foamWave * 0.55 + 0.55);
  water = mix(water, vec3(0.93, 0.98, 1.0), foam * 0.72);

  // Horizon atmospheric blend so ocean melts seamlessly into the blue sky.
  float dist = length(vWorld.xz);
  float haze = smoothstep(280.0, 780.0, dist);
  water = mix(water, uSky, haze * 0.88);

  gl_FragColor = vec4(water, 0.96);
}
`;

export interface OceanHandle {
  mesh: THREE.Mesh;
  update(dt: number): void;
  setMood(mode: 'day' | 'sunset' | 'night'): void;
  dispose(): void;
}

export function buildOcean(): OceanHandle {
  // 1600 x 1600 m plane, finer detail near the island via non-linear radial spacing? Simple 76x76 grid is ~11k tris, 1 draw call.
  const size = 1600;
  const seg = 76;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const coast = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    coast[i] = islandCoastDist(x, z);
  }
  geo.setAttribute('aCoast', new THREE.BufferAttribute(coast, 1));

  const mat = new THREE.ShaderMaterial({
    vertexShader: OCEAN_VERT,
    fragmentShader: OCEAN_FRAG,
    transparent: true,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 },
      uShallow: { value: new THREE.Color(0x28c7d4) },
      uDeep: { value: new THREE.Color(0x1278c4) },
      uSky: { value: new THREE.Color(0x7acbff) },
      uSunDir: { value: new THREE.Vector3(0.55, 0.68, 0.35).normalize() },
    },
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'island-ocean';
  mesh.position.y = SEA_LEVEL;
  mesh.renderOrder = 0;
  mesh.frustumCulled = false;

  return {
    mesh,
    update(dt: number) {
      mat.uniforms.uTime.value += dt;
    },
    setMood(mode: 'day' | 'sunset' | 'night') {
      if (mode === 'night') {
        mat.uniforms.uShallow.value.setHex(0x19476b);
        mat.uniforms.uDeep.value.setHex(0x0b1f3b);
        mat.uniforms.uSky.value.setHex(0x162544);
      } else if (mode === 'sunset') {
        mat.uniforms.uShallow.value.setHex(0x3a9fa8);
        mat.uniforms.uDeep.value.setHex(0x24538a);
        mat.uniforms.uSky.value.setHex(0xf5a96b);
      } else {
        mat.uniforms.uShallow.value.setHex(0x28c7d4);
        mat.uniforms.uDeep.value.setHex(0x1278c4);
        mat.uniforms.uSky.value.setHex(0x7acbff);
      }
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

// ---- 4. Sculpted Layered Mountain Ridges & Tropical Offshore Islets (1 draw call!) ------------------------------------------

interface MergeBuf {
  pos: number[];
  nrm: number[];
  col: number[];
  idx: number[];
}

function appendSculptedPeak(
  buf: MergeBuf,
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  height: number,
  yaw: number,
  seed: number,
  mist: number,
  baseY: number,
  rings = 10,
  segs = 22,
): void {
  const baseV = buf.pos.length / 3;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  const cForest = new THREE.Color(0x3a7a42);
  const cMidGrass = new THREE.Color(0x55984b);
  const cHighRidge = new THREE.Color(0x6faa57);
  const cRock = new THREE.Color(0x787670);
  const cSand = new THREE.Color(0xe8d09a);
  const cMist = new THREE.Color(0x6fa8c9);

  // Build ring vertices from outer skirt (r = 1) up to craggy peak (r = 0).
  const gridX: number[][] = [];
  const gridY: number[][] = [];
  const gridZ: number[][] = [];

  for (let ri = 0; ri <= rings; ri++) {
    const t = ri / rings; // 0 = base skirt, 1 = summit
    const rowX: number[] = [];
    const rowY: number[] = [];
    const rowZ: number[] = [];
    for (let si = 0; si <= segs; si++) {
      const a = (si / segs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // Organic star-ridge profile instead of circular cone/sphere!
      const radNoise =
        1 +
        0.22 * Math.sin(a * 3 + seed * 1.7) +
        0.14 * Math.cos(a * 5 - seed * 2.3) +
        0.08 * Math.sin(a * 7 + seed * 0.9);
      const rFrac = (1 - t) * radNoise;
      const lx = ca * rx * rFrac;
      const lz = sa * rz * rFrac;
      const wx = cx + lx * cosY - lz * sinY;
      const wz = cz + lx * sinY + lz * cosY;

      // Ridged elevation profile: natural concave foothills + steep rock face + organic asymmetrical summit.
      const ridge = ridgedFbm(wx * 0.022 + seed * 3.1, wz * 0.022 - seed * 2.7);
      const profile = Math.pow(t, 1.32) * (1 - 0.14 * Math.pow(t, 3));
      const detail = t * (1 - t * 0.35) * (ridge - 0.35) * height * 0.58;
      // Offset summit crest slightly for organic asymmetry.
      const skew = Math.sin(a + seed) * t * (1 - t) * height * 0.14;
      const wy = baseY + Math.max(0, profile * height + detail + skew);

      rowX.push(wx);
      rowY.push(wy);
      rowZ.push(wz);
    }
    gridX.push(rowX);
    gridY.push(rowY);
    gridZ.push(rowZ);
  }

  // Push vertices & compute vertex normals from neighboring grid points.
  for (let ri = 0; ri <= rings; ri++) {
    for (let si = 0; si <= segs; si++) {
      const wx = gridX[ri][si];
      const wy = gridY[ri][si];
      const wz = gridZ[ri][si];
      buf.pos.push(wx, wy, wz);

      const sL = (si + segs - 1) % segs;
      const sR = (si + 1) % segs;
      const rD = Math.max(0, ri - 1);
      const rU = Math.min(rings, ri + 1);
      const tx = gridX[ri][sR] - gridX[ri][sL];
      const ty = gridY[ri][sR] - gridY[ri][sL];
      const tz = gridZ[ri][sR] - gridZ[ri][sL];
      const bx = gridX[rU][si] - gridX[rD][si];
      const by = gridY[rU][si] - gridY[rD][si];
      const bz = gridZ[rU][si] - gridZ[rD][si];
      let nx = by * tz - bz * ty;
      let ny = bz * tx - bx * tz;
      let nz = bx * ty - by * tx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;
      if (ny < 0) {
        nx = -nx;
        ny = -ny;
        nz = -nz;
      }
      buf.nrm.push(nx, ny, nz);

      // Altitude & slope-driven natural mountain shading (forest -> highland grass -> rocky cliffs -> atmospheric mist).
      const altT = clamp01((wy - baseY) / Math.max(1, height));
      const slope = 1 - ny;
      tmpCol.copy(cForest);
      tmpCol.lerp(cMidGrass, smoothstep(0.18, 0.65, altT));
      tmpCol.lerp(cHighRidge, smoothstep(0.62, 0.95, altT) * 0.65);
      const rockT = smoothstep(0.24, 0.56, slope) * smoothstep(0.15, 0.45, altT);
      tmpCol.lerp(cRock, rockT * 0.82);
      if (baseY < 0 && wy < 1.1) {
        // Sandy cove skirt on offshore tropical islets.
        tmpCol.lerp(cSand, smoothstep(1.1, -0.3, wy));
      }
      if (mist > 0) tmpCol.lerp(cMist, mist);
      buf.col.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }
  }

  const rowStride = segs + 1;
  for (let ri = 0; ri < rings; ri++) {
    for (let si = 0; si < segs; si++) {
      const a = baseV + ri * rowStride + si;
      const b = a + 1;
      const c = a + rowStride;
      const d = c + 1;
      buf.idx.push(a, b, c, b, d, c);
    }
  }
}

/**
 * Replaces the old smooth Teletubbies green hemispheres with:
 *   1. A continuous sculpted Bandung-style coastal mountain ridge along North & Northeast behind Sekolah & Bukit Barongsai,
 *   2. A dramatic misty blue-green distant mountain backdrop behind the inner ridge,
 *   3. Scenic offshore tropical islets dotting the surrounding blue ocean (West, South, East).
 * Baked into ONE single static mesh (1 draw call!).
 */
export function buildMountainsAndIslets(): THREE.Mesh {
  const buf: MergeBuf = { pos: [], nrm: [], col: [], idx: [] };

  // Layer A: Foreground lush forested mountain ridges wrapping North & Northeast of the island.
  const nearPeaks: [number, number, number, number, number, number, number][] = [
    // [cx, cz, rx, rz, height, yaw, seed]
    [-125, -182, 54, 42, 26, 0.25, 1.1],
    [-64, -196, 62, 46, 36, -0.18, 2.4],
    [4, -204, 68, 50, 44, 0.12, 3.7],
    [76, -198, 66, 48, 48, -0.24, 4.9],
    [144, -178, 64, 52, 45, 0.35, 6.2],
    [192, -132, 56, 58, 38, -0.32, 7.5],
    [206, -68, 50, 56, 29, 0.18, 8.8],
    [202, -4, 44, 46, 20, -0.22, 9.4],
  ];
  for (const [cx, cz, rx, rz, h, yaw, seed] of nearPeaks) {
    appendSculptedPeak(buf, cx, cz, rx, rz, h, yaw, seed, 0.08, -1.5, 10, 22);
  }

  // Layer B: Distant grand mountain silhouettes (higher, atmospheric blue-teal haze for huge depth!).
  const farPeaks: [number, number, number, number, number, number, number][] = [
    [-185, -245, 92, 68, 56, 0.2, 11.3],
    [-82, -278, 108, 76, 74, -0.15, 12.7],
    [35, -288, 116, 82, 82, 0.14, 14.1],
    [152, -262, 106, 78, 76, -0.28, 15.6],
    [252, -198, 96, 84, 66, 0.32, 17.2],
    [276, -98, 86, 82, 52, -0.18, 18.5],
  ];
  for (const [cx, cz, rx, rz, h, yaw, seed] of farPeaks) {
    appendSculptedPeak(buf, cx, cz, rx, rz, h, yaw, seed, 0.44, -2.5, 9, 20);
  }

  // Layer C: Scenic tropical offshore islets out in the blue ocean (West, South-West, South, East) so the sea feels alive!
  const islets: [number, number, number, number, number, number, number][] = [
    [-258, -42, 36, 28, 16, 0.4, 21.1],
    [-242, 118, 42, 32, 19, -0.5, 22.8],
    [-86, 255, 48, 34, 21, 0.25, 24.3],
    [112, 248, 44, 30, 17, -0.35, 25.9],
    [252, 124, 38, 30, 15, 0.6, 27.4],
  ];
  for (const [cx, cz, rx, rz, h, yaw, seed] of islets) {
    appendSculptedPeak(buf, cx, cz, rx, rz, h, yaw, seed, 0.18, -2.2, 8, 18);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(buf.nrm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(buf.col, 3));
  geo.setIndex(buf.idx);
  geo.computeBoundingSphere();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0,
    envMapIntensity: 0.72,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'island-mountains';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  return mesh;
}
