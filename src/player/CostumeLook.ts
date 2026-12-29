import * as THREE from 'three';

/**
 * Toko Mainan: colours for the Glen / Superglen models WITHOUT new textures. The models are one skinned mesh with one atlas
 * texture, so the recolour happens in the fragment shader: texels that are "costume coloured" (Superglen: the red cloth; Glen:
 * the orange shirt and shorts) get another hue; everything else (skin, hair, eyes, gold trim, blue accents) is untouched.
 *
 * Face protection uses 3D rest-pose position (`vSgPos`) in addition to the UV face island:
 *   - On `glen.glb`, the entire head sits above `y = 0.24` while the entire school uniform sits below it, so no uniform UV
 *     island is ever accidentally masked out (fixing leftover orange patches on the vest/shorts).
 *   - On `superglen.glb`, Tripo3D scattered mouth/tongue/cheek triangles across multiple tiny UV islands, so the 3D front-face
 *     box (`|x| < 0.21, y in -0.055..0.24, z > 0.115`) protects 100% of Glen's cheeks, lips, and tongue across every costume.
 *
 * Special modes:
 *   - Mode 2 (`sg-merahputih`): vibrant crimson upper Barongsai + gleaming snow-white hero armor with animated golden-red ki
 *     energy sheen (paired with 3D Super Saiyan flame & lightning aura in `CostumeAura.ts`).
 *   - Mode 4 (`sg-holo`): animated iridescent cyan -> electric blue -> violet -> magenta hologram with scanlines and glow.
 * One program per kind, the look is only a uniform, so changing clothes never recompiles a shader.
 */
export type LookKind = 'glen' | 'superglen';

/** x = mode (0 off, 1 flat hue, 2 Merah Putih Super Saiyan, 3 stripes, 4 Hologram), y = hue 0..1, z = saturation scale, w = value scale. */
export interface LookParams {
  mode: number;
  hue: number;
  sat: number;
  val: number;
}

const OFF: LookParams = { mode: 0, hue: 0, sat: 1, val: 1 };

const LOOKS: Record<string, LookParams> = {
  'sg-red': OFF,
  'sg-blue': { mode: 1, hue: 0.6, sat: 1, val: 1 },
  'sg-green': { mode: 1, hue: 0.37, sat: 0.95, val: 0.9 },
  'sg-purple': { mode: 1, hue: 0.76, sat: 0.95, val: 1 },
  'sg-gold': { mode: 1, hue: 0.118, sat: 0.92, val: 1.12 },
  'sg-merahputih': { mode: 2, hue: 0, sat: 1, val: 1 },
  'sg-holo': { mode: 4, hue: 0.53, sat: 1, val: 1.18 },
  'sg-hitamemas': { mode: 5, hue: 0.12, sat: 1, val: 1 },
  'sg-perak': { mode: 6, hue: 0.6, sat: 1, val: 1 },
  'sg-pelangi': { mode: 7, hue: 0, sat: 1, val: 1 },
  'sg-api': { mode: 8, hue: 0.03, sat: 1, val: 1 },
  'sg-es': { mode: 9, hue: 0.54, sat: 1, val: 1 },
  'sg-galaksi': { mode: 10, hue: 0.67, sat: 1, val: 1 },
  'glen-hitamemas': { mode: 5, hue: 0.12, sat: 1, val: 1 },
  'glen-polkadot': { mode: 11, hue: 0.0, sat: 0.9, val: 0.95 },
  'glen-batik': { mode: 12, hue: 0.07, sat: 1, val: 1 },
  'glen-kaossg': { mode: 13, hue: 0.0, sat: 0.95, val: 0.92 },
  'glen-orange': OFF,
  'glen-blue': { mode: 1, hue: 0.6, sat: 0.95, val: 0.95 },
  'glen-green': { mode: 1, hue: 0.36, sat: 0.9, val: 0.85 },
  'glen-yellow': { mode: 1, hue: 0.135, sat: 1, val: 1.06 },
  'glen-red': { mode: 1, hue: 0.0, sat: 1, val: 0.9 },
  'glen-striped': { mode: 3, hue: 0.6, sat: 0.95, val: 0.95 },
};

// Shared by both outfits. Restore the neutral studio tint outside Botanica.
const edgeLight = { value: new THREE.Color() };
const edgeDirection = { value: 0 };
export function setGlenEdge(color?: number, strength = 0.34): void {
  edgeDirection.value = color === undefined ? 0 : 1;
  edgeLight.value.setHex(color ?? 0xfff8e7).multiplyScalar(strength);
}
setGlenEdge();

/** Shared animation clock for special costumes (updated once per frame from Game.ts; zero per-frame allocations). */
const holoTime = { value: 0 };

export function tickCostumeLook(dt: number): void {
  holoTime.value = (holoTime.value + dt) % 1000;
}

export function setCostumeLookTime(t: number): void {
  holoTime.value = t;
}

export function lookParams(id: string): LookParams {
  return LOOKS[id] ?? OFF;
}

const GLSL_COMMON = /* glsl */ `
varying vec3 vSgPos;
uniform vec4 uSgLook;
uniform float uSgTime;
uniform vec3 uSgEdge;
uniform float uSgDirectional;
uniform float uClosure;
vec3 sgRgb2Hsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  float e = 1.0e-10;
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
}
vec3 sgHsv2Rgb(vec3 c) {
  vec3 p = abs(fract(c.xxx + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
  return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
}
bool sgIn(vec2 uv, vec4 r) { return uv.x > r.x && uv.x < r.z && uv.y > r.y && uv.y < r.w; }
`;

function fragment(kind: LookKind): string {
  // 3D rest-pose face protection:
  // - Glen: everything above neck (y > 0.24) is head/face/hair; entire orange uniform is below y = 0.24.
  // - Superglen: front-center face box covers cheeks, lips, open mouth & tongue across all scattered UV islands.
  const faces =
    kind === 'glen'
      ? '(vSgPos.y > 0.24)'
      : '((abs(vSgPos.x) < 0.215 && vSgPos.y > -0.055 && vSgPos.y < 0.245 && vSgPos.z > 0.105) || sgIn(vMapUv, vec4(0.43, 0.38, 0.56, 0.53)))';
  const mask =
    kind === 'glen'
      ? 'hsv.y > 0.56 && hsv.x > 0.032 && hsv.x < 0.125 && hsv.z > 0.26'
      : 'hsv.z > 0.12 && ((hsv.y > 0.5 && (hsv.x < 0.035 || hsv.x > 0.94)) || (hsv.y > 0.8 && hsv.x >= 0.035 && hsv.x < 0.052))';
  return /* glsl */ `
#include <map_fragment>
// Hide the bright tooth strip when the lips meet.
if (uClosure > 0.72 && abs(vSgPos.x) < 0.10 && vSgPos.z > 0.115 &&
    abs(vSgPos.y - ${kind === 'glen' ? '0.343' : '0.027'}) < 0.028) {
  float teeth = smoothstep(0.18, 0.42, diffuseColor.b);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.045, 0.026), teeth * smoothstep(0.72, 0.92, uClosure));
}
vec3 sgHoloGlow = vec3(0.0);
float sgMetal = 0.0;
float sgRough = 1.0;
if (uSgLook.x > 0.5) {
  vec3 sgS = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(0.4545));
  vec3 sgH = sgRgb2Hsv(sgS);
  vec3 hsv = sgH;
  if (uSgLook.x > 3.5 && uSgLook.x < 4.5) {
    float holoPhase = 0.5 + 0.5 * sin(vSgPos.y * 3.1 - uSgTime * 2.0);
    float holoH = mix(0.50, 0.88, holoPhase);
    float scan = 0.84 + 0.16 * sin(vSgPos.y * 72.0 - uSgTime * 7.0);
    float band = smoothstep(0.78, 1.0, sin(vSgPos.y * 8.0 - uSgTime * 3.2));
    if ((${mask}) && !(${faces})) {
      // Iridescent hologram suit: cyan -> electric blue -> violet -> magenta prism with animated scanlines & emissive glow.
      float lum = dot(sgS, vec3(0.299, 0.587, 0.114));
      float holoS = mix(0.86, 0.32, band);
      float holoV = clamp((0.46 + lum * 0.68) * scan + band * 0.24, 0.0, 1.0);
      vec3 holoSrgb = sgHsv2Rgb(vec3(holoH, holoS, holoV));
      vec3 holoLin = pow(holoSrgb, vec3(2.2));
      diffuseColor.rgb = holoLin;
      sgHoloGlow = holoLin * (0.42 + band * 0.58);
    } else if (!(${faces}) && hsv.x >= 0.085 && hsv.x <= 0.165 && hsv.y >= 0.16 && hsv.y <= 0.72 && hsv.z > 0.62) {
      // Subtle pearlescent silver-cyan shimmer on the Barongsai gold trim & cream fur (never touches skin or eyes).
      vec3 pearlSrgb = mix(sgS, sgHsv2Rgb(vec3(holoH, 0.28, min(1.0, hsv.z * 1.08))), 0.32 + band * 0.28);
      vec3 pearlLin = pow(pearlSrgb, vec3(2.2));
      diffuseColor.rgb = pearlLin;
      sgHoloGlow = pearlLin * (0.08 + band * 0.20);
    }
  } else if ((${mask}) && !(${faces})) {
    float h = uSgLook.y;
    float s = hsv.y * uSgLook.z;
    float v = hsv.z * uSgLook.w;
    if (uSgLook.x > 4.5) {
      float m = uSgLook.x;
      float y = vSgPos.y;
      float t = uSgTime;
      float band = smoothstep(0.82, 1.0, sin(y * 9.0 - t * 2.4));
      float ang = atan(vSgPos.z, vSgPos.x);
      vec2 cell = vec2(ang * 2.4, y * 13.0);
      if (m < 5.5) {
        // Hitam Emas: glossy black cloth, thin gold bands and a travelling gold glint.
        s = 0.08; v = 0.06 + hsv.z * 0.07; sgMetal = 0.55; sgRough = 0.4;
        if (fract(y * 4.2) > 0.9) { h = 0.12; s = 0.9; v = 0.95; sgMetal = 0.9; sgRough = 0.3; sgHoloGlow = vec3(0.7, 0.5, 0.1) * 0.35; }
        sgHoloGlow += vec3(1.0, 0.72, 0.2) * band * 0.3;
      } else if (m < 6.5) {
        // Perak: polished silver with a moving white shine.
        h = 0.6; s = 0.05; v = 0.62 + hsv.z * 0.34; sgMetal = 0.9; sgRough = 0.28;
        sgHoloGlow = vec3(0.55, 0.62, 0.72) * 0.22 + vec3(0.85, 0.92, 1.0) * band * 0.45;
      } else if (m < 7.5) {
        // Pelangi: rainbow bands that slowly drift upward.
        h = fract(y * 1.7 - t * 0.12); s = 0.88; v = max(hsv.z, 0.78);
        sgHoloGlow = sgHsv2Rgb(vec3(h, 0.8, 1.0)) * 0.1;
      } else if (m < 8.5) {
        // Api: yellow at the feet to deep red at the chest, flickering orange glow.
        float fl = 0.5 + 0.5 * sin(y * 14.0 - t * 6.5);
        h = 0.015 + 0.075 * clamp(0.5 - y * 0.9 + fl * 0.25, 0.0, 1.0); s = 0.95; v = min(1.0, hsv.z * 1.1 + 0.15);
        sgHoloGlow = vec3(1.0, 0.38, 0.06) * (0.18 + fl * 0.3);
      } else if (m < 9.5) {
        // Es: icy blue-white with a cold shimmer.
        h = 0.54; s = 0.22 + 0.2 * band; v = min(1.0, 0.82 + hsv.z * 0.3); sgMetal = 0.35; sgRough = 0.25;
        sgHoloGlow = vec3(0.45, 0.75, 1.0) * (0.12 + band * 0.32);
      } else if (m < 10.5) {
        // Galaksi: deep blue-violet cloth with twinkling stars.
        h = 0.67 + 0.07 * sin(y * 6.0 + ang); s = 0.9; v = 0.2 + hsv.z * 0.14;
        vec3 sc = floor(vSgPos * 46.0);
        float hs = fract(sin(dot(sc, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        if (hs > 0.9) sgHoloGlow = vec3(1.0, 0.95, 0.85) * (0.4 + 0.6 * sin(t * 4.0 + hs * 80.0) * 0.5 + 0.3);
        sgHoloGlow += vec3(0.25, 0.12, 0.5) * 0.12;
      } else if (m < 11.5) {
        // Polkadot: base colour with white dots in staggered rows.
        vec2 q = cell; q.x += floor(q.y) * 0.5;
        vec2 f = fract(q) - 0.5;
        if (length(f) < 0.27) { s = 0.04; v = 0.98; }
      } else if (m < 12.5) {
        // Batik: brown sogan cloth with a cream diamond lattice.
        vec2 f = abs(fract(cell) - 0.5);
        float dd = f.x + f.y;
        h = 0.075; s = 0.72; v = 0.42 + hsv.z * 0.12;
        if (dd > 0.36 && dd < 0.46) { s = 0.35; v = 0.92; }
        else if (dd < 0.1) { h = 0.1; s = 0.75; v = 0.95; }
      } else {
        // Kaos Superglen: red shirt with a gold badge on the chest.
        if (vSgPos.z > 0.0) {
          float dc = length(vec2(vSgPos.x, (vSgPos.y - 0.04) * 1.1));
          if (dc < 0.062) { h = 0.12; s = 0.88; v = 1.0; if (dc < 0.04) { h = 0.0; s = 0.95; v = 0.9; } if (dc < 0.02) { h = 0.12; s = 0.7; v = 1.0; } }
        }
      }
    } else if (uSgLook.x > 2.5) {
      if (fract(vSgPos.y * 6.0) > 0.5) { s = 0.06; v = min(1.0, hsv.z * 1.1 + 0.1); }
    } else if (uSgLook.x > 1.5) {
      // Merah Putih Super Saiyan: blazing crimson helmet above + radiant snow-white suit below with pulsing ki sheen.
      float ki = smoothstep(0.68, 1.0, sin(vSgPos.y * 9.0 - uSgTime * 5.2));
      if (vSgPos.y < 0.38) {
        s = 0.04;
        v = min(1.0, hsv.z * 1.18 + 0.22);
        sgHoloGlow = vec3(1.0, 0.92, 0.74) * (0.14 + ki * 0.28);
      } else {
        h = 0.995;
        s = min(1.0, hsv.y * 1.08);
        v = min(1.0, hsv.z * 1.12 + 0.06);
        sgHoloGlow = vec3(1.0, 0.24, 0.14) * (0.20 + ki * 0.38);
      }
    }
    diffuseColor.rgb = pow(sgHsv2Rgb(vec3(h, clamp(s, 0.0, 1.0), clamp(v, 0.0, 1.0))), vec3(2.2));
  } else if (uSgLook.x > 1.5 && uSgLook.x < 2.5 && !(${faces}) && hsv.x >= 0.085 && hsv.x <= 0.165 && hsv.y >= 0.20 && hsv.z > 0.55) {
    // Super Saiyan golden ki gleam along the Barongsai gold emblem & trim on Merah Putih.
    float ki = 0.5 + 0.5 * sin(vSgPos.y * 8.0 - uSgTime * 5.2);
    sgHoloGlow = vec3(1.0, 0.80, 0.25) * (0.12 + ki * 0.20);
  }
}
`;
}

/** What a rig keeps to change the look later. */
export interface LookHandle {
  readonly closure: { value: number };
  set(id: string): void;
  readonly params: LookParams;
}

/** Patch an own (cloned) rig material so it can be recoloured. Safe on any MeshStandardMaterial with a map. */
export function patchLookMaterial(mat: THREE.MeshStandardMaterial, kind: LookKind): LookHandle {
  const uniform = { value: new THREE.Vector4(0, 0, 1, 1) };
  const handle: LookHandle = {
    closure: { value: 0.9 },
    params: { ...OFF },
    set(id: string): void {
      const p = lookParams(id);
      (handle as { params: LookParams }).params = p;
      uniform.value.set(p.mode, p.hue, p.sat, p.val);
    },
  };
  mat.onBeforeCompile = (shader): void => {
    shader.uniforms.uSgLook = uniform;
    shader.uniforms.uClosure = handle.closure;
    shader.uniforms.uSgTime = holoTime;
    shader.uniforms.uSgEdge = edgeLight;
    shader.uniforms.uSgDirectional = edgeDirection;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSgPos;\nuniform float uClosure;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vSgPos = position;
      // The mouth spans multiple UV islands. Fold the lips together in
      // rest space before skinning, keeping cheeks, nose and chin anchored.
      float lipX = position.x + ${kind === 'glen' ? '0.006' : '0.0'};
      float lipY = position.y - ${kind === 'glen' ? '0.344' : '0.030'} - 1.5 * lipX * lipX;
      if (position.z > 0.09 && abs(lipX) < 0.132 && lipY > -0.097 && lipY < 0.053) {
        float weight = uClosure * (1.0 - smoothstep(0.084, 0.132, abs(lipX)))
                       * smoothstep(-0.097, -0.060, lipY) * (1.0 - smoothstep(0.024, 0.053, lipY));
        transformed.y -= lipY * weight;
        // As the jaw closes, bring the recessed mouth forward with the lips.
        float surface = ${kind === 'glen' ? '0.311' : '0.282'} - 3.4 * lipX * lipX;
        transformed.z += max(0.0, surface - position.z) * weight;
      }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${GLSL_COMMON}`)
      .replace('#include <map_fragment>', fragment(kind))
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float sgRim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 2.5);
          float sgUp = mix(0.48, 1.0, smoothstep(-0.2, 0.65, normal.y));
          float sgWrap = 0.0;
          #if NUM_DIR_LIGHTS > 0
            // Both vectors are in view space. Keep the key on the sunward
            // contour as the player turns, plus a soft animated-film subsurface wrap.
            float ndl = dot(normal, directionalLights[0].direction);
            float sunSide = smoothstep(-0.35, 0.7, ndl);
            sgRim *= mix(1.0, 0.36 + 1.38 * sunSide, uSgDirectional);
            sgWrap = smoothstep(-0.45, 0.35, ndl) * (1.0 - smoothstep(0.25, 0.95, ndl)) * 0.14;
          #endif
          totalEmissiveRadiance += sgHoloGlow + uSgEdge * (sgRim * sgUp + sgWrap * sgUp);
        }`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * sgRough, 0.05, 1.0);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = max(metalnessFactor, sgMetal);');
  };
  mat.customProgramCacheKey = (): string => `sgLook-${kind}-v4`;
  return handle;
}

/**
 * Adds a lightweight stylized Fresnel rim + warm subsurface wrap to any cloned MeshStandardMaterial (Nino, Aara, enemies).
 * Chains any existing onBeforeCompile and adds zero draw calls or lights.
 */
export function addCharacterRim(mat: THREE.MeshStandardMaterial, color = 0xfff2d6, strength = 0.34): void {
  const c = new THREE.Color(color);
  const rimCol = `${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)}`;
  const rimStr = strength.toFixed(3);
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    prev.call(mat, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      {
        float sgRim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 2.5);
        float sgUp = mix(0.48, 1.0, smoothstep(-0.2, 0.65, normal.y));
        float sgWrap = 0.0;
        #if NUM_DIR_LIGHTS > 0
          float ndl = dot(normal, directionalLights[0].direction);
          sgWrap = smoothstep(-0.45, 0.35, ndl) * (1.0 - smoothstep(0.25, 0.95, ndl)) * 0.14;
        #endif
        totalEmissiveRadiance += vec3(${rimCol}) * ((sgRim * sgUp + sgWrap * sgUp) * ${rimStr});
      }`,
    );
  };
  mat.customProgramCacheKey = () => `${prevKey()}|charRimV2-${color.toString(16)}-${rimStr}`;
  mat.needsUpdate = true;
}
