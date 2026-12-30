import { finishBuilding, finishGround, type CityFinish } from './CityFinish';
import * as THREE from 'three';
import { ATLAS_PX, ATLAS_TILES } from './CityAtlas';
import { Quality } from '../../core/Quality';
import { SHADE_SPAN } from './GroundShade';

/**
 * The lit material of the city: MeshStandardMaterial with vertex colours, multiplied by one shared texture atlas
 * (public/textures/city-atlas.webp, made by scripts/make-city-atlas.mjs). One material = no extra draw calls: every part picks
 * its tile with the `aTile` vertex attribute and its coordinates with `aUv` (see CityMesher.ts). Tile 0 is plain white (no texture).
 *
 * Tiles are sampled with textureLod and a manual level of detail clamped to 2 (every tile has a 4 px gutter, so bilinear and two
 * mip levels never bleed into the neighbour); wrapping tiles fade to their mean colour beyond that (no shimmer far away, and the
 * far skyline stays calm). Decals never fade. Until the image arrives (or if it fails) the placeholder is white: plain colours.
 */
export interface CityMaterial {
  material: THREE.MeshStandardMaterial;
  /** Bytes of the atlas file once loaded (report). */
  readonly loaded: boolean;
}

const LOD_MAX = 2;

let shared: THREE.Texture | null = null;
let loading = false;
const uniforms = {
  uAtlas: { value: new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1) as THREE.Texture },
  uRect: { value: ATLAS_TILES.map((t) => new THREE.Vector4(t.rect[0], t.rect[1], t.rect[2], t.rect[3])) },
  uAvg: { value: ATLAS_TILES.map((t) => new THREE.Vector3(t.avg[0], t.avg[1], t.avg[2])) },
  uWrap: { value: ATLAS_TILES.map((t) => t.wrap) },
};
(uniforms.uAtlas.value as THREE.DataTexture).needsUpdate = true;

function loadAtlas(): void {
  if (shared || loading) return;
  loading = true;
  new THREE.TextureLoader().load(
    `${import.meta.env.BASE_URL}textures/city-atlas.webp`,
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      shared = tex;
      uniforms.uAtlas.value = tex;
    },
    undefined,
    () => {
      loading = false; // stays plain white
    },
  );
}

const NT = ATLAS_TILES.length;

/**
 * `offset`: depth bias [factor, units] for layers that lie ON other surfaces (the chunk "deco" layer: door / window decals, awning trims,
 * crate straps ...). Negative = nearer. It is the safety net behind the real 2-3 cm separations of CityBuilder: slope-scaled, so it
 * also holds at grazing angles, and in depth-buffer units, so it grows with the distance like the depth resolution does.
 */
export function makeCityMaterial(offset?: readonly [number, number], shade?: THREE.DataTexture, tide?: { value: number }, fx?: CityFinish): THREE.MeshStandardMaterial {
  loadAtlas();
  // 'TV ringan': Lambert (no PBR) with the same atlas injection (the shader chunks used below exist in both materials).
  const cheap = Quality.cheapMaterials;
  const m = (cheap
    ? new THREE.MeshLambertMaterial({ vertexColors: true })
    : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0, envMapIntensity: 1.0 })) as THREE.MeshStandardMaterial;
  if (offset) {
    m.polygonOffset = true;
    m.polygonOffsetFactor = offset[0];
    m.polygonOffsetUnits = offset[1];
  }
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uAtlas = uniforms.uAtlas;
    shader.uniforms.uRect = uniforms.uRect;
    shader.uniforms.uAvg = uniforms.uAvg;
    shader.uniforms.uWrap = uniforms.uWrap;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aUv;\nattribute float aTile;\nvarying vec2 vTuv;\nflat varying float vTile;\nvarying vec2 vAo;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTuv = aUv;\nvTile = aTile;\nvAo = vec2((modelMatrix * vec4(transformed, 1.0)).y, abs(normal.y));');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D uAtlas;
uniform vec4 uRect[${NT}];
uniform vec3 uAvg[${NT}];
uniform float uWrap[${NT}];
varying vec2 vTuv;
flat varying float vTile;
varying vec2 vAo;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  int ti = int(vTile + 0.5);
  vec4 cr = uRect[ti];
  float wr = uWrap[ti];
  vec2 uvt = wr > 0.5 ? fract(vTuv) : clamp(vTuv, 0.0, 1.0);
  vec2 d1 = dFdx(vTuv) * cr.zw * ${ATLAS_PX.toFixed(1)};
  vec2 d2 = dFdy(vTuv) * cr.zw * ${ATLAS_PX.toFixed(1)};
  float lod = 0.5 * log2(max(max(dot(d1, d1), dot(d2, d2)), 1e-8));
  // uAtlas uses an sRGB GPU format: sampling already decodes to the same linear space as vertex colours and uAvg.
  vec3 tx = textureLod(uAtlas, cr.xy + uvt * cr.zw, clamp(lod, 0.0, ${LOD_MAX.toFixed(1)})).rgb;
  tx = mix(tx, uAvg[ti], wr * smoothstep(2.0, 4.2, lod));
  diffuseColor.rgb *= tx;
  // Warm sunlit upward bounce vs rich cool-tinted ambient occlusion near the ground & crevices.
  vec3 skyLift = mix(vec3(0.92, 0.94, 0.98), vec3(1.04, 1.02, 0.99), smoothstep(0.35, 0.82, vAo.y));
  vec3 groundAo = mix(vec3(0.66, 0.71, 0.82), vec3(1.0), smoothstep(0.0, 1.85, vAo.x));
  diffuseColor.rgb *= skyLift * mix(vec3(1.0), groundAo, 1.0 - smoothstep(0.4, 0.72, vAo.y));
}`,
      );
    if (shade) {
      shader.uniforms.uGroundShade = { value: shade };
      shader.vertexShader = 'varying vec2 vShadeUv;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vShadeUv = position.xz / ${SHADE_SPAN.toFixed(1)} + 0.5;`,
      );
      shader.fragmentShader = 'uniform sampler2D uGroundShade;\nvarying vec2 vShadeUv;\n' + shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float shade = texture2D(uGroundShade, vShadeUv).r;
        ${fx ? `
        // Soft dappled sunlight filtering through tree canopies onto roads & lawns (gentle breeze sway).
        vec2 dappleW = (vShadeUv - 0.5) * ${SHADE_SPAN.toFixed(1)};
        vec2 swayOff = vec2(sin(uWindTime * 0.85 + dappleW.y * 0.14), cos(uWindTime * 0.72 + dappleW.x * 0.14)) * 0.18;
        float leafGap = texture2D(uGrain, (dappleW + swayOff) * 0.24).b;
        float penumbra = smoothstep(0.12, 0.42, shade) * (1.0 - smoothstep(0.58, 0.84, shade));
        shade = clamp(shade - penumbra * smoothstep(0.48, 0.84, leafGap) * 0.26 * (1.0 - uRain * 0.7), 0.0, 1.0);
        ` : ''}
        // Soften distant imprints before their source plants leave the visible batches.
        shade *= 1.0 - 0.76 * smoothstep(26.0, 66.0, vViewPosition.z);
        diffuseColor.rgb *= 1.0 - vec3(0.86, 0.72, 0.46) * shade;`,
      );
    }
    if (shade && tide) {
      // The lagoon floor already has world UVs. Only submerged perimeter
      // fragments evaluate the moving caustics, never city underpasses.
      shader.uniforms.uTide = tide;
      shader.fragmentShader = 'uniform float uTide;\n' + shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 coastXZ = (vShadeUv - 0.5) * ${SHADE_SPAN.toFixed(1)};
        if (vAo.x < -0.60 && max(abs(coastXZ.x), abs(coastXZ.y)) > 138.0) {
          // Stationary sand ridges beneath a finer, drifting web of sunlight.
          float nearBed = 1.0 - smoothstep(6.0, 20.0, vViewPosition.z);
          vec2 q = coastXZ * 3.45;
          vec2 warped = q + sin(q.yx * 0.73 + uTide * vec2(0.59, -0.41));
          vec2 bands = sin(warped + uTide * vec2(-0.38, 0.55));
          float line = 1.0 - smoothstep(0.0, 0.2, abs(bands.x + bands.y));
          float ripple = sin(dot(q, vec2(2.0, 3.6)) + 1.9 * sin(q.x + q.y * 0.25));
          float ridge = ripple * (0.057 - 0.026 * ripple);
          float depth = smoothstep(0.6, 1.3, -vAo.x);
          diffuseColor.rgb *= 1.0 + depth * (nearBed * (ridge + 0.34 * line) + 0.13 * bands.x - 0.09);
        }`,
      );
    }
    if (!cheap) {
      // Sharp PBR material contrast ("ice shines, rubber doesn't"): glossy sky-reflecting windows, metallic zinc roofs,
      // satin glazed tiles, vs velvety matte plaster, grass, and dry asphalt.
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
{
  int pbrTi = int(vTile + 0.5);
  if (pbrTi >= 15 && pbrTi <= 18) roughnessFactor = 0.09;      // windows: crisp glossy HDRI-reflecting glass
  else if (pbrTi == 3) roughnessFactor = 0.28;                 // roofZinc: bright metallic roof sheen
  else if (pbrTi == 2 || pbrTi >= 21) roughnessFactor = 0.42;  // roofTerra & shop signs: satin ceramic glaze
  else if (pbrTi == 19 || pbrTi == 20) roughnessFactor = 0.40; // doors: varnished wood / paint
  else if (pbrTi == 5) roughnessFactor = 0.76;                 // asphalt: matte aggregate (glossy only when wet!)
  else if (pbrTi == 6) roughnessFactor = 0.84;                 // paving stone: natural matte
  else if (pbrTi == 7) roughnessFactor = 0.94;                 // grass: soft velvety matte
  else roughnessFactor = 0.90;                                 // plaster walls: warm matte clay/stucco
}`,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>
{
  int metTi = int(vTile + 0.5);
  if (metTi >= 15 && metTi <= 18) metalnessFactor = 0.34;      // window glass HDRI reflection boost
  else if (metTi == 3) metalnessFactor = 0.44;                 // zinc roofs
  else if (metTi >= 21) metalnessFactor = 0.10;                // painted metal shop signs
}`,
        );
      if (fx) {
        if (shade) finishGround(shader, fx);
        else finishBuilding(shader, fx);
        shader.uniforms.uGrade = fx.grade;
        shader.uniforms.uShadowTint = fx.shadowTint;
        shader.uniforms.uVibrance = fx.vibrance;
        shader.fragmentShader = 'uniform vec3 uGrade;\nuniform vec3 uShadowTint;\nuniform float uVibrance;\n' + shader.fragmentShader.replace(
          '#include <opaque_fragment>', `
          // Filmic Pixar-style split-tone grade: cool shadow toe, warm golden highlights, gentle S-curve & natural vibrance.
          float lum = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
          float light = smoothstep(0.04, 0.78, lum);
          outgoingLight *= mix(uShadowTint, uGrade, light);
          // Subtle midtone contrast lift (never crushes blacks or clips bright pastels).
          vec3 sCurve = outgoingLight * outgoingLight * (3.0 - 2.0 * clamp(outgoingLight, 0.0, 1.0));
          outgoingLight = mix(outgoingLight, sCurve, 0.09);
          // Gentle natural vibrance (lifts muted colors without oversaturating already-vivid paint).
          float gMax = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
          float gMin = min(outgoingLight.r, min(outgoingLight.g, outgoingLight.b));
          float sat = gMax - gMin;
          float gLum = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
          outgoingLight = mix(vec3(gLum), outgoingLight, 1.0 + uVibrance * (1.0 - clamp(sat * 1.4, 0.0, 1.0)));
          #include <opaque_fragment>`);
      }
    }
  };
  m.customProgramCacheKey = () => `city-atlas-v8-${fx ? 'film' : 'base'}-${cheap ? 'lambert' : 'pbr'}-${shade && tide ? 'lagoon' : shade ? 'ground' : 'prop'}`;
  return m;
}
