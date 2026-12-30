import type { SceneryColliders } from './CollisionCells';
import * as THREE from 'three';
import { DAY, NIGHT, SUNSET } from '../../config/sky';
import type { LevelContext } from '../Level';
import { ATLAS_TILES, T } from './CityAtlas';
import { CITY_LAYOUT, chunkIndex, type Solid } from './CityData';
import { inSawahZone } from './CityLandmarks';
import { inUnderpass, onRiverBridge, riverCenterX, riverHalfWidth, riverSample } from './CityRiver';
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

  const cMeadow = new THREE.Color(0x72be5b);
  const cHighland = new THREE.Color(0x4c915c);
  const cSunny = new THREE.Color(0xa8d669);
  const cSand = new THREE.Color(0xf4dca8);
  const cWetSand = new THREE.Color(0xd8b77c);
  const cSeabed = new THREE.Color(0x77bdbc);
  const cRiverBank = new THREE.Color(0xcab690);
  const cRiverBed = new THREE.Color(0x5cb3b0);
  const cRock = new THREE.Color(0xc8967a);

  const roads = CITY_LAYOUT.roads;
  const underRoadCorridor = (x: number, z: number): boolean => {
    if (onRiverBridge(x, z, 0.5)) return false;
    for (let i = 0; i < roads.length; i++) {
      const r = roads[i];
      if (x >= r.x0 + 0.3 && x <= r.x1 - 0.3 && z >= r.z0 + 0.3 && z <= r.z1 - 0.3) return true;
    }
    return false;
  };

  for (let r = 0; r <= n; r++) {
    const z = -TERRAIN_HALF + r * step;
    for (let c = 0; c <= n; c++) {
      const x = -TERRAIN_HALF + c * step;
      const idx = r * stride + c;
      const y = terrainHeight(x, z);
      const [nx, ny, nz] = terrainNormal(x, z);
      const i3 = idx * 3;
      const cd = islandCoastDist(x, z);
      // Tuck the coarse 2.5 m grass mesh neatly beneath draped asphalt, sidewalks, plazas & steep underpass walls (visual only; collider is untouched!).
      let yDrop = cd < -6 ? 0.022 : 0.01;
      if (inUnderpass(x, z, 1.5)) yDrop = 0.55;
      else if (underRoadCorridor(x, z)) yDrop = 0.08;
      pos[i3] = x;
      pos[i3 + 1] = y - yDrop;
      pos[i3 + 2] = z;
      nrm[i3] = nx;
      nrm[i3 + 1] = ny;
      nrm[i3 + 2] = nz;
      uv[idx * 2] = (x + TERRAIN_HALF) * invM;
      uv[idx * 2 + 1] = (z + TERRAIN_HALF) * invM;

      const mRim = mountainRimWeight(x, z);
      const patch = noise2(x * 0.035, z * 0.035);
      const fine = noise2(x * 0.11 + 17, z * 0.11 - 9);

      // Base tropical turf with natural Bandung highland depth on taller hills.
      tmpCol.copy(cMeadow);
      tmpCol.lerp(cSunny, smoothstep(0.35, 0.85, patch) * 0.62);
      tmpCol.lerp(cHighland, smoothstep(0.6, 2.0, y) * 0.45 + mRim * 0.35);
      // Subtle grass speckle variation so meadows never look flat.
      tmpCol.multiplyScalar(0.90 + fine * 0.18);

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
        // Keep patches of warm sand between the deeper, blue-green channels.
        tmpColB.lerp(cSeabed, deep * (0.56 + 0.38 * fine));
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
          // Bake soft gutter shade into the road grid, with continuous colour across junctions.
          let tint = 1;
          if (it.tile === T.asphalt) {
            const edge = nx > nz ? Math.min(rz, nz - rz) * dz : Math.min(cx, nx - cx) * dx;
            tint = (0.78 + 0.22 * smoothstep(0, 1.8, edge)) * (0.95 + noise2(x * 0.17, z * 0.17) * 0.10);
          } else if (it.tile === T.grass) {
            tint = 0.83 + noise2(x * 0.10, z * 0.10) * 0.30;
          }
          col[v3] = rC * tint;
          col[v3 + 1] = gC * tint;
          col[v3 + 2] = bC * tint;
          if (it.tile > 0) {
            if (it.tile === T.asphalt) {
              // Atlas U spans a whole carriageway. Trim painted borders because the city draws its own markings.
              uv[v * 2] = 0.09 + 0.82 * (nx > nz ? rz / nz : cx / nx);
              uv[v * 2 + 1] = (nx > nz ? x : z) * invM;
            } else {
              uv[v * 2] = (x - it.x0) * invM;
              uv[v * 2 + 1] = (z - it.z0) * invM;
            }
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
attribute float aRim;
varying vec3 vWorld;
varying float vCoast;
varying float vRim;
uniform float uTime;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float swell = sin(wp.x * 0.045 + uTime * 1.15) * cos(wp.z * 0.038 - uTime * 0.9) * 0.14;
  swell += sin((wp.x + wp.z) * 0.09 - uTime * 1.6) * 0.05;
  // Keep the playable reef close to the swimmer's waterline.
  wp.y += swell * (0.16 + 1.55 * smoothstep(10.0, 48.0, aCoast));
  vWorld = wp.xyz;
  vCoast = aCoast;
  vRim = aRim;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const OCEAN_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uShallow;
uniform vec3 uDeep;
uniform vec3 uSky;
uniform vec3 uSunDir;
uniform vec3 uGlint;
varying vec3 vWorld;
varying float vCoast;
varying float vRim;

void main() {
  // Never render the ocean sheet deep inland or under the northern mountain foothills/riverbed!
  if (vCoast < -18.0 || (vRim > 0.30 && vCoast < 14.0)) discard;
  // Distance from shore -> turquoise shallows to rich tropical azure.
  float depthT = smoothstep(-2.0, 62.0, vCoast);
  vec3 water = mix(uShallow, uDeep, depthT);

  // Crisp animated wave ripples & sunlit sparkles.
  vec2 p = vWorld.xz * 0.14;
  float w1 = sin(p.x * 1.7 + uTime * 1.3 + sin(p.y * 1.1 - uTime * 0.8));
  float w2 = cos(p.y * 2.1 - uTime * 1.5 + cos(p.x * 1.4 + uTime * 0.7));
  float ripple = (w1 + w2) * 0.5;
  water += vec3(0.035, 0.055, 0.07) * ripple;

  // Fine wind ripples break up the broad swell. Fade them before they alias.
  vec3 V = normalize(cameraPosition - vWorld);
  float range = length(cameraPosition - vWorld);
  float detail = 1.0 - smoothstep(28.0, 90.0, range);
  vec2 chop = sin(vWorld.xz * vec2(2.4, 3.8) + vec2(w2, w1) * 2.8 + uTime * vec2(1.6, -2.1));
  vec2 tilt = vec2(w1, w2) * 0.065 + chop * (0.047 * detail);
  vec3 N = normalize(vec3(tilt.x, 1.0, tilt.y));
  if (!gl_FrontFacing) {
    // The surface seen from below reflects the lagoon at grazing angles.
    // Break the light into moving scallops and keep the distant sky out.
    float windowLight = smoothstep(0.06, 0.75, dot(N, -V));
    vec2 web = sin(vWorld.xz * vec2(3.6, 4.9) + chop * 1.4 + uTime * vec2(-0.56, 0.75));
    float glimmer = 1.0 - smoothstep(0.0, 0.26, abs(web.x + web.y));
    float veil = (0.56 + 0.23 * ripple + 0.14 * chop.x + 0.07 * chop.y);
    vec3 ceiling = mix(uDeep * 0.54, uShallow, veil * 0.67 + windowLight * 0.3);
    ceiling += (uSky + uGlint) * (windowLight * 0.28 + glimmer * 0.15 * (0.24 + windowLight));
    ceiling = mix(ceiling, uDeep * 0.77, smoothstep(2.0, 17.0, range));
    gl_FragColor = vec4(ceiling, 0.96);
    #include <colorspace_fragment>
    return;
  }

  float grazing = 1.0 - clamp(dot(N, V), 0.0, 1.0);
  water = mix(water, uSky, 0.48 * pow(grazing, 2.4));
  vec3 reflected = reflect(-V, N);
  float alignment = max(dot(reflected, uSunDir), 0.0);
  float sparkle = pow(alignment, 145.0);
  float sunPath = pow(alignment, 14.0) * (0.20 + 0.14 * ripple);
  // Narrow broken highlights along the wavelets, fading before they alias.
  float flash = sin(vWorld.x * 11.0 + 5.0 * chop.y + 2.0 * chop.x - uTime * 2.4);
  float flecks = smoothstep(0.70, 0.96, chop.x * chop.y) * smoothstep(0.76, 1.0, flash)
               * smoothstep(0.08, 0.65, ripple) * (1.0 - smoothstep(14.0, 48.0, range));
  water += uGlint * (sparkle * (0.72 + 0.55 * chop.x * detail) + sunPath + 0.52 * flecks * detail);

  // Coast distance increases offshore. Fronts travel toward the sand, where
  // the sloping beach actually crosses sea level, several metres past zero.
  float front = vCoast + uTime * 1.28 + 0.48 * ripple + 0.14 * chop.y;
  float crest = abs(fract(front / 4.6) - 0.5);
  float shoreBand = smoothstep(2.0, 6.0, vCoast) * (1.0 - smoothstep(7.5, 15.0, vCoast));
  float foam = shoreBand * (1.0 - smoothstep(0.02, 0.19, crest)) * (0.76 + 0.24 * chop.x);
  water = mix(water, mix(uSky, vec3(1.0), 0.82), foam * 0.92);

  // Horizon atmospheric blend so ocean melts seamlessly into the blue sky.
  float dist = length(vWorld.xz);
  float haze = smoothstep(185.0, 520.0, dist);
  water = mix(water, uSky, haze * 0.88);

  // Translucent shallow turquoise reef near shore so golden seabed, colorful corals & submerged legs remain clearly visible!
  float alpha = mix(0.43, 0.96, depthT) + foam * 0.38 + 0.12 * grazing;
  gl_FragColor = vec4(water, alpha);
  #include <colorspace_fragment>
}
`;

export interface OceanHandle {
  clock: { value: number };
  mesh: THREE.Mesh;
  update(dt: number): void;
  setMood(mode: 'day' | 'sunset' | 'night', weather?: 'clear' | 'rain'): void;
  dispose(): void;
}

export function buildOcean(): OceanHandle {
  // 1600 x 1600 m plane (96x96 grid -> crisp shoreline foam & cove waves in 1 single draw call!).
  const size = 1600;
  const seg = 96;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const coast = new Float32Array(pos.count);
  const rim = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    coast[i] = islandCoastDist(x, z);
    rim[i] = mountainRimWeight(x, z);
  }
  geo.setAttribute('aCoast', new THREE.BufferAttribute(coast, 1));
  geo.setAttribute('aRim', new THREE.BufferAttribute(rim, 1));

  const mat = new THREE.ShaderMaterial({
    vertexShader: OCEAN_VERT,
    fragmentShader: OCEAN_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uShallow: { value: new THREE.Color(0x6adfd6) },
      uDeep: { value: new THREE.Color(0x2e94c4) },
      uSky: { value: new THREE.Color(0x6ecff7) },
      uSunDir: { value: new THREE.Vector3(...DAY.sunOffset).normalize() },
      uGlint: { value: new THREE.Color(0xfff5d4) },
    },
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'island-ocean';
  mesh.position.y = SEA_LEVEL;
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;

  return {
    mesh,
    clock: mat.uniforms.uTime,
    update(dt: number) {
      mat.uniforms.uTime.value += dt;
    },
    setMood(mode: 'day' | 'sunset' | 'night', weather: 'clear' | 'rain' = 'clear') {
      const rainy = weather === 'rain';
      mat.uniforms.uSunDir.value.set(...(mode === 'night' ? NIGHT.sunOffset : mode === 'sunset' ? SUNSET.discOffset : DAY.sunOffset)).normalize();
      mat.uniforms.uGlint.value.setHex(
        mode === 'night' ? 0x799acc : mode === 'sunset' ? (rainy ? 0xcf8462 : 0xff812a) : rainy ? 0xdbefff : 0xfff5d4,
      );
      if (mode === 'night') {
        mat.uniforms.uShallow.value.setHex(0x19476b);
        mat.uniforms.uDeep.value.setHex(0x0b1f3b);
        mat.uniforms.uSky.value.setHex(0x162544);
      } else if (mode === 'sunset') {
        mat.uniforms.uShallow.value.setHex(rainy ? 0x459ca3 : 0x49b2b4);
        mat.uniforms.uDeep.value.setHex(rainy ? 0x26527e : 0x285a8f);
        mat.uniforms.uSky.value.setHex(rainy ? 0xc9968c : 0xf5a96b);
      } else {
        mat.uniforms.uShallow.value.setHex(rainy ? 0x5ec6cc : 0x6adfd6);
        mat.uniforms.uDeep.value.setHex(rainy ? 0x2f82ad : 0x2e94c4);
        mat.uniforms.uSky.value.setHex(rainy ? 0x9fc4de : 0x6ecff7);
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

  const cForest = new THREE.Color(0x1f7a34);
  const cMidGrass = new THREE.Color(0x369a40);
  const cHighRidge = new THREE.Color(0x5eb84c);
  const cRock = new THREE.Color(0x6d5f54);
  const cSand = new THREE.Color(0xf4d58d);
  const cMist = new THREE.Color(0x4288cc);

  // Build ring vertices from outer skirt (r = 1) up to a sculpted natural mountain ridge summit.
  const gridX: number[][] = [];
  const gridY: number[][] = [];
  const gridZ: number[][] = [];

  for (let ri = 0; ri <= rings; ri++) {
    const t = ri / rings; // 0 = base skirt, 1 = summit shoulder
    const rowX: number[] = [];
    const rowY: number[] = [];
    const rowZ: number[] = [];
    for (let si = 0; si <= segs; si++) {
      const a = (si / segs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // Natural angular mountain contour with varied shoulders & ravines.
      const radNoise =
        1 +
        0.18 * Math.sin(a * 3 + seed * 1.7) +
        0.12 * Math.cos(a * 5 - seed * 2.3) +
        0.07 * Math.sin(a * 7 + seed * 0.9);
      const rFrac = (0.06 + 0.94 * (1 - t)) * radNoise;
      const lx = ca * rx * rFrac;
      const lz = sa * rz * rFrac;
      const wx = cx + lx * cosY - lz * sinY;
      const wz = cz + lx * sinY + lz * cosY;

      // Sculpted volcanic ridge profile with crisp ravines and craggy shoulders (never smooth plastic domes!).
      const ridge = ridgedFbm(wx * 0.022 + seed * 3.1, wz * 0.022 - seed * 2.7);
      const profile = Math.pow(Math.sin(t * Math.PI * 0.5), 1.24);
      const detail = t * (1 - t * 0.45) * (ridge - 0.36) * height * 0.44;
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

  // Push vertices & compute valid outward-upward normals from neighboring grid points.
  let topAvgY = 0;
  for (let si = 0; si < segs; si++) topAvgY += gridY[rings][si];
  topAvgY /= segs;

  for (let ri = 0; ri <= rings; ri++) {
    for (let si = 0; si <= segs; si++) {
      const wx = gridX[ri][si];
      const wy = gridY[ri][si];
      const wz = gridZ[ri][si];
      buf.pos.push(wx, wy, wz);

      let nx = 0;
      let ny = 1;
      let nz = 0;
      if (ri < rings) {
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
        nx = by * tz - bz * ty;
        ny = bz * tx - bx * tz;
        nz = bx * ty - by * tx;
        const len = Math.hypot(nx, ny, nz);
        if (len > 1e-4) {
          nx /= len;
          ny /= len;
          nz /= len;
          if (ny < 0) {
            nx = -nx;
            ny = -ny;
            nz = -nz;
          }
        } else {
          nx = 0;
          ny = 1;
          nz = 0;
        }
      } else {
        // Soft rounded summit normal pointing mostly upward + slightly outward.
        const ox = wx - cx;
        const oz = wz - cz;
        const ol = Math.hypot(ox, oz) || 1;
        nx = (ox / ol) * 0.22;
        ny = 0.975;
        nz = (oz / ol) * 0.22;
      }
      buf.nrm.push(nx, ny, nz);

      // Storybook mossy green slopes hugging warm peach-clay cliff faces (IMG_3901) + paler sky-blue distant mist!
      const altT = clamp01((wy - baseY) / Math.max(1, height));
      const slope = 1 - ny;
      tmpCol.copy(cForest);
      tmpCol.lerp(cMidGrass, smoothstep(0.14, 0.58, altT));
      tmpCol.lerp(cHighRidge, smoothstep(0.55, 0.95, altT) * 0.72);
      const rockT = smoothstep(0.20, 0.48, slope) * smoothstep(0.12, 0.42, altT) * (1 - smoothstep(0.74, 0.95, altT) * 0.72);
      tmpCol.lerp(cRock, rockT * 0.72);
      if (baseY < 0 && wy < 1.1) {
        // Warm golden sandy cove skirt on offshore tropical islets.
        tmpCol.lerp(cSand, smoothstep(1.1, -0.3, wy));
      }
      if (mist > 0) tmpCol.lerp(cMist, mist);
      buf.col.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }
  }

  // Add closed smooth dome summit center vertex so there is zero opening or spike at the peak!
  const apexIdx = buf.pos.length / 3;
  const apexY = topAvgY + height * 0.018;
  buf.pos.push(cx, apexY, cz);
  buf.nrm.push(0, 1, 0);
  tmpCol.copy(cMidGrass).lerp(cHighRidge, 0.75);
  if (mist > 0) tmpCol.lerp(cMist, mist);
  buf.col.push(tmpCol.r, tmpCol.g, tmpCol.b);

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
  // Close the summit cap cleanly with outward-facing triangles.
  const topRow = baseV + rings * rowStride;
  for (let si = 0; si < segs; si++) {
    buf.idx.push(topRow + si, topRow + si + 1, apexIdx);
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

  // These are scenery, not physics surfaces. Keep the entire noisy skirt
  // beyond the northern fence or the buoy line plus the zoomed-out camera.
  // Check triangle interiors as well as summits in scripts/shore-check.ts.
  const nearPeaks: [number, number, number, number, number, number, number][] = [
    // [cx, cz, rx, rz, height, yaw, seed]
    [-125, -212, 54, 42, 26, 0.25, 1.1],
    [-64, -218, 62, 46, 36, -0.18, 2.4],
    [4, -216, 68, 50, 44, 0.12, 3.7],
    [76, -216, 66, 48, 48, -0.24, 4.9],
    [144, -218, 64, 52, 45, 0.35, 6.2],
    [225, -136, 56, 58, 38, -0.32, 7.5],
    [242, -68, 50, 56, 29, 0.18, 8.8],
    [244, -6, 44, 46, 20, -0.22, 9.4],
  ];
  for (const [cx, cz, rx, rz, h, yaw, seed] of nearPeaks) {
    appendSculptedPeak(buf, cx, cz, rx, rz, h, yaw, seed, 0.08, -1.5, 10, 22);
  }

  // Layer B: Distant grand mountain silhouettes (pulled cleanly inside cameraFar so they never clip hollow!).
  const farPeaks: [number, number, number, number, number, number, number][] = [
    [-168, -225, 84, 62, 54, 0.2, 11.3],
    [-75, -242, 96, 68, 68, -0.15, 12.7],
    [32, -248, 104, 72, 74, 0.14, 14.1],
    [138, -232, 96, 70, 68, -0.28, 15.6],
    [224, -182, 86, 74, 58, 0.32, 17.2],
    [263, -92, 78, 72, 46, -0.18, 18.5],
  ];
  for (const [cx, cz, rx, rz, h, yaw, seed] of farPeaks) {
    appendSculptedPeak(buf, cx, cz, rx, rz, h, yaw, seed, 0.42, -2.5, 9, 20);
  }

  // Layer C: Scenic tropical offshore islets out in the blue ocean (West, South-West, South, East) so the sea feels alive!
  const islets: [number, number, number, number, number, number, number][] = [
    [-232, -38, 34, 26, 15, 0.4, 21.1],
    [-240, 110, 40, 30, 18, -0.5, 22.8],
    [-82, 228, 44, 32, 19, 0.25, 24.3],
    [106, 224, 42, 28, 16, -0.35, 25.9],
    [228, 118, 36, 28, 15, 0.6, 27.4],
  ];
  for (const [cx, cz, rx, rz, h, yaw, seed] of islets) {
    appendSculptedPeak(buf, cx, cz, rx, rz, h, yaw, seed, 0.16, -4.0, 9, 18);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(buf.nrm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(buf.col, 3));
  geo.setIndex(buf.idx);
  geo.computeBoundingSphere();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.02,
    envMapIntensity: 0.76,
  });

  // Procedural rainforest canopy texture + volcanic cliff strata & ridge relief (0 extra textures),
  // while letting high ridges stay crisp and bold above distant valley haze.
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec3 vMtnWorld;\nvarying vec3 vMtnNorm;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMtnWorld = position;\nvMtnNorm = normalize(normal);')
      .replace('#include <fog_pars_vertex>', '#include <fog_pars_vertex>\n#if defined(USE_FOG) && !defined(FOG_EXP2)\nuniform float fogFar;\n#endif')
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        #if defined(USE_FOG) && !defined(FOG_EXP2)
          float ridge = smoothstep(4.0, 52.0, position.y);
          vFogDepth = min(vFogDepth, fogFar * mix(0.84, 0.44, ridge));
        #endif`);
    shader.fragmentShader = `
      varying vec3 vMtnWorld;
      varying vec3 vMtnNorm;
      float mtnHash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }
      float mtnNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mtnHash(i), mtnHash(i + vec2(1.0, 0.0)), f.x),
          mix(mtnHash(i + vec2(0.0, 1.0)), mtnHash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
    ` + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float mtnN1 = 0.5;
        float mtnN2 = 0.5;
        {
          vec3 mp = vMtnWorld;
          float slope = 1.0 - clamp(vMtnNorm.y, 0.0, 1.0);
          // Fast organic 2-layer rotated value noise (zero grid pattern, mobile-friendly, NaN-proof).
          float nMacro = mtnNoise(mp.xz * 0.042);
          vec2 pRot = mat2(0.80, -0.60, 0.60, 0.80) * mp.xz;
          float nFine = mtnNoise(pRot * 0.135 + vec2(13.7, 7.3));
          mtnN1 = nMacro;
          mtnN2 = nFine;
          // Warped volcanic cliff strata on steeper slopes.
          float strata = mtnNoise(vec2(mp.y * 0.22 + nMacro * 2.4, (mp.x + mp.z) * 0.025));
          float cliffMask = smoothstep(0.22, 0.52, slope);
          vec3 cliffCol = mix(vec3(0.26, 0.24, 0.23), vec3(0.46, 0.41, 0.36), strata);
          vec3 forestCol = diffuseColor.rgb * (0.80 + 0.30 * nMacro + 0.16 * (nFine - 0.5));
          diffuseColor.rgb = mix(forestCol, cliffCol, cliffMask * 0.68);
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 bumpN = normal + vec3((mtnN2 - 0.5) * 0.26, (mtnN1 - 0.5) * 0.18, 0.0);
          normal = normalize(bumpN + vec3(0.0, 0.0, 1e-4));
        }`);
  };
  mat.customProgramCacheKey = () => 'island-mountains-realistic-v4';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'island-mountains';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  return mesh;
}

// ---- 5. Tropical Coastal Coconut Palms (Pohon Kelapa, 1 single batched draw call!) -----------------------------------------

function appendTaperedSeg(
  buf: MergeBuf,
  x0: number, y0: number, z0: number, r0: number,
  x1: number, y1: number, z1: number, r1: number,
  colHex: number,
  sides = 6,
): void {
  const baseV = buf.pos.length / 3;
  tmpCol.setHex(colHex);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dy, dz) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const uz = dz / len;
  // Build perpendicular basis (px, pz) around axis u.
  let tx = Math.abs(uy) < 0.9 ? 0 : 1;
  let ty = Math.abs(uy) < 0.9 ? 1 : 0;
  let tz = 0;
  let bx = uy * tz - uz * ty;
  let by = uz * tx - ux * tz;
  let bz = ux * ty - uy * tx;
  const bl = Math.hypot(bx, by, bz) || 1;
  bx /= bl; by /= bl; bz /= bl;
  const cx = uy * bz - uz * by;
  const cy = uz * bx - ux * bz;
  const cz = ux * by - uy * bx;

  for (let i = 0; i <= sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const nx = bx * ca + cx * sa;
    const ny = by * ca + cy * sa;
    const nz = bz * ca + cz * sa;
    buf.pos.push(x0 + nx * r0, y0 + ny * r0, z0 + nz * r0);
    buf.nrm.push(nx, ny, nz);
    buf.col.push(tmpCol.r, tmpCol.g, tmpCol.b);
    buf.pos.push(x1 + nx * r1, y1 + ny * r1, z1 + nz * r1);
    buf.nrm.push(nx, ny, nz);
    buf.col.push(tmpCol.r, tmpCol.g, tmpCol.b);
  }
  for (let i = 0; i < sides; i++) {
    const a = baseV + i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    buf.idx.push(a, c, b, b, c, d);
  }
}

function appendPalmFrond(
  buf: MergeBuf,
  ox: number, oy: number, oz: number,
  yaw: number,
  len: number,
  arch: number,
  colHex: number,
): void {
  const baseV = buf.pos.length / 3;
  const dirX = Math.sin(yaw);
  const dirZ = Math.cos(yaw);
  const sideX = Math.cos(yaw);
  const sideZ = -Math.sin(yaw);
  const segs = 5;
  tmpCol.setHex(colHex);

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const dist = t * len;
    // Graceful tropical arch: rises near crown, droops at tip!
    const yOff = Math.sin(t * Math.PI * 0.78) * arch - t * t * arch * 0.72;
    const w = Math.sin(Math.pow(t, 0.72) * Math.PI) * (len * 0.19) + (1 - t) * 0.08;
    const droop = w * 0.34;
    const cx = ox + dirX * dist;
    const cy = oy + yOff;
    const cz = oz + dirZ * dist;
    const bright = 0.88 + 0.2 * Math.sin(t * Math.PI);
    const cr = Math.min(1, tmpCol.r * bright);
    const cg = Math.min(1, tmpCol.g * bright);
    const cb = Math.min(1, tmpCol.b * bright);

    // 3 vertices across each rib: left edge, raised center spine, right edge (gives crisp V-shaped tropical palm leaf!).
    buf.pos.push(cx - sideX * w, cy - droop, cz - sideZ * w);
    buf.nrm.push(-sideX * 0.35, 0.92, -sideZ * 0.35);
    buf.col.push(cr * 0.9, cg * 0.92, cb * 0.9);

    buf.pos.push(cx, cy + 0.06, cz);
    buf.nrm.push(0, 1, 0);
    buf.col.push(cr, cg, cb);

    buf.pos.push(cx + sideX * w, cy - droop, cz + sideZ * w);
    buf.nrm.push(sideX * 0.35, 0.92, sideZ * 0.35);
    buf.col.push(cr * 0.9, cg * 0.92, cb * 0.9);
  }
  for (let i = 0; i < segs; i++) {
    const r0 = baseV + i * 3;
    const r1 = r0 + 3;
    // Left half + right half (double-sided visual feel with top faces)
    buf.idx.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1);
    buf.idx.push(r0 + 1, r1 + 1, r0 + 2, r0 + 2, r1 + 1, r1 + 2);
    // Underside so fronds look full from below!
    buf.idx.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
    buf.idx.push(r0 + 1, r0 + 2, r1 + 1, r0 + 2, r1 + 2, r1 + 1);
  }
}

function appendCoconut(buf: MergeBuf, cx: number, cy: number, cz: number, r: number, colHex: number): void {
  const baseV = buf.pos.length / 3;
  tmpCol.setHex(colHex);
  // Compact 6-vertex octahedron-like coconut cluster (super light!)
  const pts: [number, number, number][] = [
    [0, r, 0],
    [r, 0, 0], [0, 0, r], [-r, 0, 0], [0, 0, -r],
    [0, -r, 0],
  ];
  for (const [px, py, pz] of pts) {
    buf.pos.push(cx + px, cy + py, cz + pz);
    const l = Math.hypot(px, py, pz) || 1;
    buf.nrm.push(px / l, py / l, pz / l);
    buf.col.push(tmpCol.r, tmpCol.g, tmpCol.b);
  }
  const f = [
    0, 2, 1, 0, 3, 2, 0, 4, 3, 0, 1, 4,
    5, 1, 2, 5, 2, 3, 5, 3, 4, 5, 4, 1,
  ];
  for (const i of f) buf.idx.push(baseV + i);
}

// Capture only the vertices just emitted for this obstacle, before the next
// part of the batched scenery is appended. Solids are cached with the city.
function coastHull(out: Solid[], kind: string, buf: MergeBuf, start: number): void {
  const hull = buf.pos.slice(start);
  const bounds = new THREE.Box3().setFromArray(hull);
  const c = bounds.getCenter(new THREE.Vector3()).toArray();
  const s = bounds.getSize(new THREE.Vector3()).toArray();
  out.push({ id: kind + '-' + out.length, shape: 'hull', c, s, hull, chunk: chunkIndex(c[0], c[2]) });
}

/**
 * Curved Indonesian coconut palms (Pohon Kelapa) lining the sunny sandy beaches of Pulau Botanica
 * (South, West, East coastline) in ONE single batched draw call!
 */
export function buildCoastalPalms(
  coast: Solid[] | undefined,
  roads: readonly { x0: number; z0: number; x1: number; z1: number }[],
  buildings: readonly { x: number; z: number; w: number; d: number }[],
): THREE.Mesh {
  const buf: MergeBuf = { pos: [], nrm: [], col: [], idx: [] };
  const onRoad = (x: number, z: number): boolean =>
    roads.some((r) => x > r.x0 - 2.6 && x < r.x1 + 2.6 && z > r.z0 - 2.6 && z < r.z1 + 2.6);
  const onBld = (x: number, z: number): boolean =>
    buildings.some((b) => Math.abs(x - b.x) < b.w / 2 + 2.8 && Math.abs(z - b.z) < b.d / 2 + 2.8);

  const frondColors = [0x46a83a, 0x52b63f, 0x3b9936, 0x62bd44];
  const trunkColors = [0x8b6745, 0x7c5b3c, 0x94704d];

  for (let gx = -168; gx <= 168; gx += 12) {
    for (let gz = -168; gz <= 168; gz += 12) {
      const x = gx + (hash2(gx, gz) - 0.5) * 7.5;
      const z = gz + (hash2(gx + 31, gz - 17) - 0.5) * 7.5;
      const cd = islandCoastDist(x, z);
      // Sunny coastal beach belt (around the rim of the island, away from northern mountain slopes & river estuary).
      if (cd < -26 || cd > 2.5) continue;
      if (mountainRimWeight(x, z) > 0.24) continue;
      if (riverSample(x, z).dist < riverSample(x, z).halfW + 3.5) continue;
      if (inSawahZone(x, z, 2.5)) continue;
      if (onRoad(x, z) || onBld(x, z)) continue;
      const y0 = terrainHeight(x, z);
      if (y0 < -0.15) continue;
      // Organic clumping so beach palms grow in breezy coastal groves instead of a rigid grid.
      if (hash2(gx * 3, gz * 5) > 0.62) continue;

      const h = 7.2 + hash2(gx + 7, gz + 13) * 3.8;
      // Lean gracefully toward the ocean!
      const leanYaw = Math.atan2(x, z) + (hash2(gx - 9, gz + 3) - 0.5) * 1.1;
      const leanAmt = 1.15 + hash2(gx + 19, gz - 23) * 1.35;
      const ldx = Math.sin(leanYaw);
      const ldz = Math.cos(leanYaw);
      const segs = 6;
      const tCol = trunkColors[Math.floor(hash2(gx + 5, gz + 11) * trunkColors.length)];

      let px = x;
      let segmentStart = buf.pos.length;
      let py = y0 - 0.22;
      let pz = z;
      for (let s = 1; s <= segs; s++) {
        const u = s / segs;
        const nx = x + ldx * leanAmt * (u * u);
        const ny = y0 - 0.22 + h * u;
        const nz = z + ldz * leanAmt * (u * u);
        const r0 = 0.34 * (1 - ((s - 1) / segs) * 0.56);
        const r1 = 0.34 * (1 - u * 0.56);
        appendTaperedSeg(buf, px, py, pz, r0, nx, ny, nz, r1, s % 2 === 0 ? tCol : 0x765537, 6);
        if (coast && (s === segs / 2 || s === segs)) {
          coastHull(coast, 'palm', buf, segmentStart);
          segmentStart = buf.pos.length;
        }
        px = nx; py = ny; pz = nz;
      }

      // Cluster of 3 coconuts right beneath the palm crown!
      for (let c = 0; c < 3; c++) {
        const ca = leanYaw + c * 2.1;
        appendCoconut(buf, px + Math.cos(ca) * 0.24, py - 0.24, pz + Math.sin(ca) * 0.24, 0.2, c === 0 ? 0x6c4c28 : 0x628c2f);
      }

      // 8 arching tropical palm fronds radiating from the crown!
      const fronds = 8;
      const fBase = hash2(gx + 41, gz - 29) * Math.PI * 2;
      for (let f = 0; f < fronds; f++) {
        const fyaw = fBase + (f / fronds) * Math.PI * 2 + (hash2(gx + f, gz - f) - 0.5) * 0.22;
        const flen = 2.9 + hash2(gx + f * 7, gz) * 1.1;
        const arch = 1.05 + (f % 2) * 0.38;
        const fCol = frondColors[(f + Math.floor(hash2(gx, gz + f) * 4)) % frondColors.length];
        appendPalmFrond(buf, px, py, pz, fyaw, flen, arch, fCol);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(buf.nrm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(buf.col, 3));
  geo.setIndex(buf.idx);
  geo.computeBoundingSphere();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.82,
    metalness: 0,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'island-coastal-palms';
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

// ---- 6. Radiant 3D Sky Sun + Golden Sunbeam Corona (1 additive billboard draw call!) ----------------------------------------

const SUN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SUN_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uCoreColor;
uniform vec3 uGlowColor;
uniform float uRayStrength;
varying vec2 vUv;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;

  if (uRayStrength == 0.0) {
    // Opaque orange against the sky. Additive white highlights wash it out.
    float edge = max(fwidth(r), 0.002);
    float mask = 1.0 - smoothstep(0.19 - edge, 0.19 + edge, r);
    if (mask <= 0.0) discard;
    gl_FragColor = vec4(mix(uGlowColor, uCoreColor, smoothstep(-0.19, 0.19, p.y)), mask);
    #include <colorspace_fragment>
    return;
  }

  // Bright crisp solar disc in the center.
  float disc = 1.0 - smoothstep(0.11, 0.165, r);
  // Warm golden atmospheric bloom & corona.
  float halo = exp(-r * 3.3) * 0.72 + exp(-r * 6.5) * 0.45;

  // Gentle slowly rotating golden sunbeams (sinar matahari!).
  float ang = atan(p.y, p.x);
  float rays1 = 0.5 + 0.5 * sin(ang * 10.0 + uTime * 0.18);
  float rays2 = 0.5 + 0.5 * sin(ang * 6.0 - uTime * 0.12);
  float rayMask = smoothstep(0.12, 0.25, r) * (1.0 - smoothstep(0.32, 0.98, r));
  float rays = pow(rays1 * 0.65 + rays2 * 0.35, 2.2) * rayMask * uRayStrength;

  vec3 col = uGlowColor * (halo + rays) + uCoreColor * disc;
  float alpha = clamp(disc + halo * 0.85 + rays * 0.75, 0.0, 1.0);
  gl_FragColor = vec4(col, alpha);
}
`;

export interface SkySunHandle {
  mesh: THREE.Mesh;
  update(dt: number, sunOffset: THREE.Vector3, camera: THREE.Camera): void;
  setMood(mode: 'day' | 'sunset' | 'night', weather?: 'clear' | 'rain'): void;
  dispose(): void;
}

export function buildSkySun(): SkySunHandle {
  const geo = new THREE.PlaneGeometry(148, 148);
  const mat = new THREE.ShaderMaterial({
    vertexShader: SUN_VERT,
    fragmentShader: SUN_FRAG,
    transparent: true,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uCoreColor: { value: new THREE.Color(0xfffbe0) },
      uGlowColor: { value: new THREE.Color(0xffd466) },
      uRayStrength: { value: 0.48 },
    },
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'island-sky-sun';
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  let setting = false;

  return {
    mesh,
    update(dt: number, sunOffset: THREE.Vector3, camera: THREE.Camera) {
      mat.uniforms.uTime.value += dt;
      if (setting) {
        mesh.position.set(...SUNSET.discOffset);
        mesh.position.y *= 1 - THREE.MathUtils.smoothstep(mat.uniforms.uTime.value, 0, SUNSET.setSeconds);
      } else mesh.position.copy(sunOffset);
      mesh.position.setLength(340).add(camera.position);
      mesh.quaternion.copy(camera.quaternion);
    },
    setMood(mode: 'day' | 'sunset' | 'night', weather: 'clear' | 'rain' = 'clear') {
      setting = mode === 'sunset';
      mat.blending = setting ? THREE.NormalBlending : THREE.AdditiveBlending;
      mat.uniforms.uTime.value = 0;
      // Hide direct sun disc at night and soften away behind rain clouds during daytime showers.
      mesh.visible = mode !== 'night' && !(weather === 'rain' && mode === 'day');
      if (mode === 'sunset') {
        mat.uniforms.uCoreColor.value.setHex(weather === 'rain' ? 0xf2965c : 0xff760c);
        mat.uniforms.uGlowColor.value.setHex(weather === 'rain' ? 0xd96b48 : 0xf73a04);
        mat.uniforms.uRayStrength.value = 0;
        mesh.scale.setScalar(weather === 'rain' ? 1.05 : 1.22);
      } else {
        mat.uniforms.uCoreColor.value.setHex(0xfffbe6);
        mat.uniforms.uGlowColor.value.setHex(0xffe1a0);
        mat.uniforms.uRayStrength.value = 0.12;
        mesh.scale.setScalar(0.72);
      }
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

// ---- 7. Visible Map Boundaries, Coastal Swim Buoys, Coral Reef Rocks & Underwater Reef Garden (1 draw call + colliders!) ----

/** Exact `islandCoastDist` contour where the coastal red-and-white swim buoy safety rope sits. */
export const SWIM_BUOY_COAST_DIST = 17.5;
/** Exact Z line of the North mountain reserve fence, road-end guardrails & Sungai Botanica river log boom. */
export const NORTH_FENCE_Z = -138.5;

/** Binary-search exact polar radius where `islandCoastDist(r * cos(ang), r * sin(ang)) == targetDist`. */
export function solveCoastRadius(ang: number, targetDist: number): number {
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  let lo = 115;
  let hi = 215;
  for (let i = 0; i < 11; i++) {
    const mid = (lo + hi) * 0.5;
    if (islandCoastDist(mid * ca, mid * sa) < targetDist) lo = mid;
    else hi = mid;
  }
  return (lo + hi) * 0.5;
}

/** Append a yaw-rotated axis-aligned box into `MergeBuf` (zero allocations). */
function appendYawBox(
  buf: MergeBuf,
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
  yaw: number,
  colHex: number,
): void {
  const hx = sx * 0.5;
  const hy = sy * 0.5;
  const hz = sz * 0.5;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  tmpCol.setHex(colHex);
  const r = tmpCol.r;
  const g = tmpCol.g;
  const b = tmpCol.b;

  const faces: readonly { n: [number, number, number]; v: readonly [number, number, number][] }[] = [
    { n: [0, 1, 0], v: [[-hx, hy, -hz], [-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz]] },
    { n: [0, -1, 0], v: [[-hx, -hy, hz], [-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz]] },
    { n: [0, 0, 1], v: [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]] },
    { n: [0, 0, -1], v: [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]] },
    { n: [1, 0, 0], v: [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]] },
    { n: [-1, 0, 0], v: [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]] },
  ];

  for (const f of faces) {
    const baseV = buf.pos.length / 3;
    const nx = f.n[0] * c + f.n[2] * s;
    const ny = f.n[1];
    const nz = -f.n[0] * s + f.n[2] * c;
    for (const [lx, ly, lz] of f.v) {
      const wx = cx + lx * c + lz * s;
      const wy = cy + ly;
      const wz = cz - lx * s + lz * c;
      buf.pos.push(wx, wy, wz);
      buf.nrm.push(nx, ny, nz);
      buf.col.push(r, g, b);
    }
    buf.idx.push(baseV, baseV + 1, baseV + 2, baseV, baseV + 2, baseV + 3);
  }
}

/** Append a smooth, closed organic faceted coastal reef boulder / mossy cliff rock into `MergeBuf` (zero notched tops!). */
function appendBoulder(
  coast: Solid[] | undefined,
  buf: MergeBuf,
  cx: number,
  baseY: number,
  cz: number,
  rx: number,
  ry: number,
  rz: number,
  seed: number,
  baseHex: number,
  topHex: number,
  wetRim = false,
): void {
  const rings = 4;
  const segs = 10;
  const baseV = buf.pos.length / 3;
  const cBase = new THREE.Color(baseHex);
  const cTop = new THREE.Color(topHex);
  const cWet = new THREE.Color(0x4b5d5c);

  for (let ri = 0; ri < rings; ri++) {
    const v = ri / rings; // 0 = buried base -> 0.75 = upper shoulder
    const yFrac = Math.sin(v * Math.PI * 0.5);
    const radFrac = v === 0 ? 1.06 : Math.cos(v * Math.PI * 0.48) * 0.98;
    for (let si = 0; si <= segs; si++) {
      const a = (si / segs) * Math.PI * 2;
      const lump =
        0.86 +
        0.18 * Math.sin(a * 2 + seed * 3.1 + v * 1.4) +
        0.10 * Math.cos(a * 3 - seed * 1.9);
      const lx = Math.cos(a) * rx * radFrac * lump;
      const lz = Math.sin(a) * rz * radFrac * lump;
      // Smooth periodic height wobble (wrap si===segs to si===0 so seam never cracks!)
      const sWrap = si === segs ? 0 : si;
      const wy = baseY + ry * yFrac * (0.92 + 0.10 * Math.sin(sWrap * 1.7 + seed + ri));
      buf.pos.push(cx + lx, wy, cz + lz);
      const nx = Math.cos(a) * (1 - v * 0.55);
      const ny = 0.25 + v * 0.85;
      const nz = Math.sin(a) * (1 - v * 0.55);
      const inv = 1 / (Math.hypot(nx, ny, nz) || 1);
      buf.nrm.push(nx * inv, ny * inv, nz * inv);

      tmpCol.copy(cBase).lerp(cTop, smoothstep(0.35, 0.92, v));
      if (wetRim && wy < SEA_LEVEL + 0.35) {
        tmpCol.lerp(cWet, smoothstep(SEA_LEVEL + 0.35, SEA_LEVEL - 0.15, wy) * 0.65);
      }
      const shade = 0.92 + 0.12 * Math.cos(sWrap * 2.1 + seed);
      buf.col.push(
        Math.min(1, tmpCol.r * shade),
        Math.min(1, tmpCol.g * shade),
        Math.min(1, tmpCol.b * shade),
      );
    }
  }
  // Smooth closed apex cap vertex (eliminates split/notched rock peaks!)
  const apexV = buf.pos.length / 3;
  buf.pos.push(cx, baseY + ry, cz);
  buf.nrm.push(0, 1, 0);
  buf.col.push(cTop.r, cTop.g, cTop.b);

  const stride = segs + 1;
  for (let ri = 0; ri < rings - 1; ri++) {
    for (let si = 0; si < segs; si++) {
      const a = baseV + ri * stride + si;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      buf.idx.push(a, c, b, b, c, d);
    }
  }
  if (coast) coastHull(coast, 'boulder', buf, baseV * 3);
  const topRing = baseV + (rings - 1) * stride;
  for (let si = 0; si < segs; si++) {
    buf.idx.push(topRing + si, apexV, topRing + si + 1);
  }
}

/**
 * Mounts clear, kid-friendly visible map boundaries and lush underwater coastal reef scenery in ONE batched draw call + solid Rapier colliders:
 *   1. Floating red-and-white resort swim buoys & safety rope along the exact coastal swimming boundary (`cd = 17.5`)
 *   2. Emergent volcanic coral reef rock outcrops (`Batu Karang Laut`) framing the outer ocean edge (`cd = 20..25`)
 *   3. Colorful underwater corals, waving seagrass & starfish on the coastal swimming lagoon seabed (`cd = 4.2..16.0`)
 *   4. Continuous sloped North mountain reserve fence (`z = -138.5`), highway-end red/white guardrails & Sungai Botanica river log boom
 *   5. NW & NE coastal cliff boulders sealing the beach-to-mountain rim cleanly with solid colliders
 */
export function mountMapBoundariesAndReef(ctx: LevelContext, physics: SceneryColliders, coast?: Solid[]) {
  const reefPlants: { x: number; z: number; radius: number }[] = [];
  const buf: MergeBuf = { pos: [], nrm: [], col: [], idx: [] };

  // =========================================================================================================================
  // 1. FLOATING RED-AND-WHITE COASTAL SWIM BUOYS & SAFETY ROPE (clearly marks swimmable sea vs outer reef!)
  // =========================================================================================================================
  const buoyCount = 128;
  const buoyPts: { x: number; z: number; valid: boolean }[] = [];
  for (let i = 0; i < buoyCount; i++) {
    const ang = (i / buoyCount) * Math.PI * 2;
    const r = solveCoastRadius(ang, SWIM_BUOY_COAST_DIST);
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    const valid = mountainRimWeight(x, z) < 0.29 && z > NORTH_FENCE_Z + 6;
    buoyPts.push({ x, z, valid });
  }

  for (let i = 0; i < buoyCount; i++) {
    const p = buoyPts[i];
    if (!p.valid) continue;
    // Classic bright red-and-white resort swim buoy bobbing naturally on the surface (rounded submerged keel, NO rigid dark pole!)
    appendTaperedSeg(buf, p.x, SEA_LEVEL - 0.34, p.z, 0.08, p.x, SEA_LEVEL - 0.14, p.z, 0.34, 0xdbeafe, 8);
    appendTaperedSeg(buf, p.x, SEA_LEVEL - 0.14, p.z, 0.34, p.x, SEA_LEVEL + 0.08, p.z, 0.44, 0xf8fafc, 8);
    appendTaperedSeg(buf, p.x, SEA_LEVEL + 0.08, p.z, 0.44, p.x, SEA_LEVEL + 0.42, p.z, 0.42, 0xe8453c, 8);
    appendTaperedSeg(buf, p.x, SEA_LEVEL + 0.42, p.z, 0.42, p.x, SEA_LEVEL + 0.62, p.z, 0.20, 0xffffff, 8);
    appendTaperedSeg(buf, p.x, SEA_LEVEL + 0.62, p.z, 0.18, p.x, SEA_LEVEL + 0.78, p.z, 0.05, 0xffc928, 6);

    // Connect consecutive valid buoys with a floating safety rope + 2 white/orange mini-floats!
    const next = buoyPts[(i + 1) % buoyCount];
    if (next.valid) {
      const dist = Math.hypot(next.x - p.x, next.z - p.z);
      if (dist > 0.5 && dist < 16) {
        const ropeSegs = 3;
        for (let s = 0; s < ropeSegs; s++) {
          const t0 = s / ropeSegs;
          const t1 = (s + 1) / ropeSegs;
          const x0 = p.x + (next.x - p.x) * t0;
          const z0 = p.z + (next.z - p.z) * t0;
          const x1 = p.x + (next.x - p.x) * t1;
          const z1 = p.z + (next.z - p.z) * t1;
          const y0 = SEA_LEVEL + 0.04 - Math.sin(t0 * Math.PI) * 0.03;
          const y1 = SEA_LEVEL + 0.04 - Math.sin(t1 * Math.PI) * 0.03;
          appendTaperedSeg(buf, x0, y0, z0, 0.05, x1, y1, z1, 0.05, s === 1 ? 0xff7b29 : 0xfef3c7, 5);
          if (s > 0) {
            const dx = (next.x - p.x) / dist;
            const dz = (next.z - p.z) / dist;
            appendTaperedSeg(
              buf,
              x0 - dx * 0.24, y0, z0 - dz * 0.24, 0.13,
              x0 + dx * 0.24, y0, z0 + dz * 0.24, 0.13,
              s % 2 === 0 ? 0xffffff : 0xff6b35,
              6,
            );
          }
        }
      }
    }
  }

  // =========================================================================================================================
  // 2. EMERGENT COASTAL CORAL REEF ROCKS (`Batu Karang Laut`) framing the outer ocean behind the buoy line
  // =========================================================================================================================
  const reefAngles = 54;
  for (let i = 0; i < reefAngles; i++) {
    const ang = ((i + 0.35) / reefAngles) * Math.PI * 2;
    const j = hash2(i * 13.7, 9.1);
    const r = solveCoastRadius(ang, SWIM_BUOY_COAST_DIST + 3.6 + j * 4.2);
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    if (mountainRimWeight(x, z) >= 0.30 || z <= NORTH_FENCE_Z + 8) continue;
    if (hash2(i * 5.3, 21.4) > 0.78) continue;

    const bedY = terrainHeight(x, z);
    const topAboveSea = 0.85 + hash2(i * 7.1, 3.3) * 1.45;
    const totalH = (SEA_LEVEL + topAboveSea) - (bedY - 0.7);
    const rx = 2.4 + hash2(i * 2.9, 15.2) * 1.9;
    const rz = 2.2 + hash2(i * 4.7, 8.8) * 1.8;
    appendBoulder(coast, buf, x, bedY - 0.7, z, rx, totalH, rz, i + 11, 0xb8a38d, 0xd8cab2, true);
    // Companion lower reef boulder right beside the main sea stack
    const ca = ang + 0.045 * (i % 2 === 0 ? 1 : -1);
    const cr = r + (i % 2 === 0 ? 1.8 : -1.2);
    const cx2 = Math.cos(ca) * cr;
    const cz2 = Math.sin(ca) * cr;
    const bed2 = terrainHeight(cx2, cz2);
    appendBoulder(coast, buf, cx2, bed2 - 0.6, cz2, rx * 0.65, totalH * 0.66, rz * 0.65, i + 77, 0xaa9985, 0x8dbd6c, true);
  }

  // =========================================================================================================================
  // 3. COLORFUL UNDERWATER CORAL REEF GARDEN & SEAGRASS (lush tropical reef rewarding coastal ocean diving!)
  // =========================================================================================================================
  for (let gx = -176; gx <= 176; gx += 6) {
    for (let gz = -110; gz <= 176; gz += 6) {
      const x = gx + (hash2(gx + 19, gz - 7) - 0.5) * 4.6;
      const z = gz + (hash2(gx - 11, gz + 23) - 0.5) * 4.6;
      const cd = islandCoastDist(x, z);
      if (cd < 4.5 || cd > SWIM_BUOY_COAST_DIST - 1.2) continue;
      if (mountainRimWeight(x, z) >= 0.28) continue;
      if (Math.abs(x - 24) < 4.4 && z > 148 && z < 165) continue;
      const bedY = terrainHeight(x, z);
      if (bedY > SEA_LEVEL - 0.55) continue;
      const roll = hash2(gx * 3.7, gz * 5.1);
      if (roll > 0.78) continue;
      if (roll < 0.62) reefPlants.push({ x, z, radius: roll < 0.36 ? 1.15 : 0.6 });

      if (roll < 0.36) {
        // Keep the original base and its collider. ReefGarden draws the living tips nearby.
        appendBoulder(coast, buf, x, bedY - 0.16, z, 0.56, 0.42, 0.56, gx + gz, 0x526882, 0xe5be9f, false);
      } else if (roll >= 0.62) {
        // Cheerful bright tropical starfish resting flat on the sandy seabed!
        const sHex = hash2(gx + 2, gz + 5) < 0.5 ? 0xff5252 : 0xff922b;
        const baseAng = hash2(gx, gz) * Math.PI * 2;
        for (let arm = 0; arm < 5; arm++) {
          const aa = baseAng + (arm / 5) * Math.PI * 2;
          const tx = x + Math.cos(aa) * 0.52, tz = z + Math.sin(aa) * 0.52;
          appendTaperedSeg(
            buf,
            x, bedY + 0.08, z, 0.15,
            tx, terrainHeight(tx, tz) + 0.04, tz, 0.04,
            sHex,
            4,
          );
        }
      }
    }
  }

  // =========================================================================================================================
  // 4. NORTH MOUNTAIN RESERVE BARRIER FENCE, ROAD-END GUARDRAILS & RIVER LOG BOOM (`z = NORTH_FENCE_Z = -138.5`)
  // =========================================================================================================================
  const fz = NORTH_FENCE_Z;
  const rCx = riverCenterX(fz);
  const rHw = riverHalfWidth(fz);
  const boomLeftX = rCx - rHw - 1.3;
  const boomRightX = rCx + rHw + 1.3;
  const fMinX = -148;
  const fMaxX = 148;

  // River log boom cleanly anchored between twin riverbank stone bollards!
  {
    const rvMid = riverSample(rCx, fz);
    const wy = rvMid.waterY;
    const bLen = boomRightX - boomLeftX;
    // Floating timber log spanning riverbank-to-riverbank right on the river water surface
    appendTaperedSeg(buf, boomLeftX, wy + 0.06, fz, 0.24, boomRightX, wy + 0.06, fz, 0.24, 0x8b5a2b, 8);
    // 3 cheerful red/white warning floats beaded along the river log boom
    for (let k = 1; k <= 3; k++) {
      const fx = boomLeftX + (bLen * k) / 4;
      appendTaperedSeg(buf, fx, wy - 0.04, fz, 0.28, fx, wy + 0.42, fz, 0.22, k % 2 === 1 ? 0xe8453c : 0xffffff, 7);
    }
    // Twin sturdy warm-sandstone riverbank bollards anchoring both ends of the log boom & fence!
    for (const bx of [boomLeftX, boomRightX]) {
      const by = Math.max(wy + 0.1, terrainHeight(bx, fz));
      appendYawBox(buf, bx, by + 0.65, fz, 0.84, 1.7, 0.84, 0, 0xdfd0b6);
      appendYawBox(buf, bx, by + 1.56, fz, 0.98, 0.20, 0.98, 0, 0xc9b494);
    }
    physics.addFixedCuboid({ x: bLen * 0.5 + 0.5, y: 1.5, z: 0.45 }, { x: rCx, y: wy + 0.7, z: fz });
  }

  // Build sloped continuous North fence & highway-end guardrails on the West span (`fMinX..boomLeftX`) and East span (`boomRightX..fMaxX`)!
  const onNorthHighway = (x: number): boolean => (x >= -58.5 && x <= -41.5) || (x >= 41.5 && x <= 58.5);
  const fenceSpans: readonly [number, number][] = [
    [fMinX, boomLeftX],
    [boomRightX, fMaxX],
  ];

  for (const [spanA, spanB] of fenceSpans) {
    const count = Math.max(1, Math.round((spanB - spanA) / 4));
    const step = (spanB - spanA) / count;
    for (let i = 0; i < count; i++) {
      const x0 = spanA + i * step;
      const x1 = spanA + (i + 1) * step;
      const mx = (x0 + x1) * 0.5;
      const y0 = terrainHeight(x0, fz);
      const y1 = terrainHeight(x1, fz);
      const my = (y0 + y1) * 0.5;

      if (onNorthHighway(mx)) {
        // Classic red-and-white Indonesian road-end guardrail (`Palang Batas Jalan`) closing the northern highway ends!
        const stripe = i % 2 === 0 ? 0xe8453c : 0xf8fafc;
        const stripe2 = stripe === 0xe8453c ? 0xf8fafc : 0xe8453c;
        appendYawBox(buf, x0, y0 + 0.62, fz, 0.26, 1.28, 0.26, 0, 0x4b8f96);
        appendTaperedSeg(buf, x0, y0 + 0.96, fz, 0.13, x1, y1 + 0.96, fz, 0.13, stripe, 6);
        appendTaperedSeg(buf, x0, y0 + 0.50, fz, 0.11, x1, y1 + 0.50, fz, 0.11, stripe2, 6);
        physics.addFixedCuboid({ x: step * 0.5 + 0.05, y: 1.1, z: 0.35 }, { x: mx, y: my + 0.9, z: fz });
        continue;
      }

      // Rustic highland timber-and-sandstone mountain reserve fence with smoothly sloped rails following the hillside!
      const isStonePillar = i % 3 === 0 && i > 0;
      if (isStonePillar) {
        appendYawBox(buf, x0, y0 + 0.72, fz, 0.62, 1.68, 0.62, 0, 0xdfd0b6);
        appendYawBox(buf, x0, y0 + 1.62, fz, 0.76, 0.18, 0.76, 0, 0xc9b494);
      } else if (i > 0) {
        appendYawBox(buf, x0, y0 + 0.64, fz, 0.22, 1.50, 0.22, 0, 0x9b643b);
      }
      // Smoothly sloped double warm timber rails (ZERO stair-stepping on hills!)
      appendTaperedSeg(buf, x0, y0 + 1.06, fz, 0.085, x1, y1 + 1.06, fz, 0.085, 0xc78b56, 6);
      appendTaperedSeg(buf, x0, y0 + 0.56, fz, 0.085, x1, y1 + 0.56, fz, 0.085, 0xb27746, 6);

      // Warm peach-clay mossy highland boulders tucked behind the reserve fence (IMG_3901!)
      if (hash2(x0 * 1.7, fz) < 0.42) {
        const bx = mx + (hash2(x0, 5) - 0.5) * 1.5;
        const bz = fz - 2.4 - hash2(x0, 9) * 1.8;
        const by = terrainHeight(bx, bz);
        const br = 1.45 + hash2(x0 + 3, 12) * 1.4;
        appendBoulder(coast, buf, bx, by - 0.45, bz, br, br * 0.82, br * 0.9, x0 + 31, 0xc9967a, 0x76b856, false);
      }

      physics.addFixedCuboid({ x: step * 0.5 + 0.05, y: 1.05, z: 0.35 }, { x: mx, y: my + 0.9, z: fz });
    }
  }
  // End sandstone pillars at fMinX and fMaxX
  for (const ex of [fMinX, fMaxX]) {
    const ey = terrainHeight(ex, fz);
    appendYawBox(buf, ex, ey + 0.78, fz, 0.74, 1.75, 0.74, 0, 0xdfd0b6);
    appendYawBox(buf, ex, ey + 1.70, fz, 0.88, 0.20, 0.88, 0, 0xc9b494);
  }

  // =========================================================================================================================
  // 5. NW & NE COASTAL CLIFF BOULDERS (`Batu Tebing Pantai`) — warm peach-clay rock topped with lush storybook moss!
  // =========================================================================================================================
  // Locate the NW & NE anchor points where the floating swim buoy chain ends, and bridge them smoothly to (fMinX, fz) & (fMaxX, fz)!
  const cliffChains: readonly [number, number][][] = [
    // NW headland boulders: from North fence west end (-148, -138.5) down to NW ocean buoy start (-158, -88)
    [
      [-149.5, -136.5],
      [-152.0, -130.0],
      [-154.5, -123.0],
      [-156.5, -115.5],
      [-158.0, -108.0],
      [-159.0, -100.5],
      [-159.5, -93.0],
      [-159.5, -86.5],
    ],
    // NE headland boulders: from North fence east end (+148, -138.5) down along rocky NE cliffs to NE ocean buoy start (+177, -28)
    [
      [150.0, -136.0],
      [154.5, -128.0],
      [158.5, -119.0],
      [162.5, -110.0],
      [166.0, -100.5],
      [169.0, -90.5],
      [172.0, -80.5],
      [174.5, -70.5],
      [176.5, -60.5],
      [178.0, -50.5],
      [179.0, -40.5],
      [179.2, -31.0],
    ],
  ];

  for (let ci = 0; ci < cliffChains.length; ci++) {
    const chain = cliffChains[ci];
    for (let bi = 0; bi < chain.length; bi++) {
      const [bx, bz] = chain[bi];
      const by = terrainHeight(bx, bz);
      const isSeaEdge = by < SEA_LEVEL + 0.4;
      const rx = 4.6 + hash2(ci * 17 + bi, 2.1) * 1.6;
      const rz = 4.8 + hash2(ci * 23 + bi, 5.7) * 1.6;
      const ry = (isSeaEdge ? 3.8 : 4.6) + hash2(ci * 11 + bi, 8.3) * 2.2;
      appendBoulder(
        coast, buf,
        bx,
        Math.min(by, SEA_LEVEL) - 0.8,
        bz,
        rx,
        ry,
        rz,
        ci * 100 + bi + 5,
        0xc9967a,
        isSeaEdge ? 0x98b57c : 0x76b856,
        isSeaEdge,
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(buf.nrm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(buf.col, 3));
  geo.setIndex(buf.idx);
  geo.computeBoundingSphere();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.02,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'island-boundaries-reef';
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  ctx.root.add(mesh);

  ctx.onDispose(() => {
    ctx.root.remove(mesh);
    geo.dispose();
    mat.dispose();
  });
  return reefPlants;
}
