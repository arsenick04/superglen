import * as THREE from 'three';
import { Quality } from '../../../core/Quality';

/** Swim zone of Pantai Botanica (world metres). The shore is at z = SEA.shoreZ (sand for z greater than it). */
export const SEA = {
  minX: -18,
  maxX: 18,
  minZ: -44,
  shoreZ: 0.9,
  /** Walking into the water: the walking player starts wading (BeachDive drives the feet along the sea floor) at this z, before the ground ends at shoreZ. */
  wadeZ: 1.7,
  /** Wading back to the beach: the walking player takes over again at this z. */
  exitZ: 2.0,
  maxDepth: 9.2,
} as const;

export function mulberry(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Height of the sea floor (<= 0 in the sea, 0 on the beach). The one truth for visuals, props, fish and the swimmer. */
export function seabedY(x: number, z: number): number {
  if (z >= SEA.shoreZ) return 0;
  const t = Math.min(1, (SEA.shoreZ - z) / 26);
  const base = -SEA.maxDepth * (1 - (1 - t) * (1 - t));
  const wob = (Math.sin(x * 0.33 + 1.3) * Math.cos(z * 0.29) * 0.28 + Math.sin(x * 0.85 + z * 0.62) * 0.08) * Math.min(1, t * 3);
  const edge = smooth(15, 30, Math.abs(x)) * 5.5;
  const far = smooth(48, 80, -z) * 4.5;
  return Math.min(-0.05, base + wob + edge + far);
}

/** Shared animated uniforms of every sea material. */
export const seaUniforms = {
  uTime: { value: 0 },
  /** 0..1 strength of the light web on the sea floor and the reef. */
  uCaus: { value: 0.5 },
};

const CAUSTIC_FN = /* glsl */ `
uniform float uTime;
uniform float uCaus;
varying vec3 vSeaPos;
float seaCaustic(vec2 p, float t) {
  vec2 q = p * 0.55;
  float a = sin(q.x * 1.7 + t * 0.9 + sin(q.y * 1.3 - t * 0.7) * 1.8);
  float b = sin(q.y * 1.9 - t * 0.8 + sin(q.x * 1.1 + t * 0.6) * 1.6);
  float v = 1.0 - abs(a * b);
  return pow(clamp(v, 0.0, 1.0), 6.0);
}
`;

/**
 * Patch a standard material: moving light web (caustics) on the surfaces under water, and optional wind-like sway
 * (sea grass: bends more the higher the vertex is; `swayHeight` is the blade height in object space).
 */
export function patchSea(mat: THREE.Material, opts: { sway?: number; glow?: number } = {}): void {
  if (Quality.cheapMaterials) return;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = seaUniforms.uTime;
    sh.uniforms.uCaus = seaUniforms.uCaus;
    let vs = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec3 vSeaPos;');
    if (opts.sway) {
      const h = opts.sway.toFixed(2);
      vs = vs.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          float hh = clamp(position.y / ${h}, 0.0, 1.0);
          #ifdef USE_INSTANCING
            vec2 ip = vec2(instanceMatrix[3].x, instanceMatrix[3].z);
          #else
            vec2 ip = vec2(0.0);
          #endif
          float ph = ip.x * 0.7 + ip.y * 0.5;
          transformed.x += sin(uTime * 1.7 + ph) * hh * hh * 0.28;
          transformed.z += sin(uTime * 1.3 + ph * 1.3 + 1.7) * hh * hh * 0.2;
        }`,
      );
    }
    vs = vs.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      #ifdef USE_INSTANCING
        vSeaPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
      #else
        vSeaPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      #endif`,
    );
    sh.vertexShader = vs;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${CAUSTIC_FN}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float cz = seaCaustic(vSeaPos.xz, uTime);
          float shallow = smoothstep(-11.0, -0.4, vSeaPos.y);
          diffuseColor.rgb *= 1.0 + uCaus * cz * 1.1 * shallow;
        }`,
      )
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * ${(opts.glow ?? 0).toFixed(2)};`);
  };
  mat.customProgramCacheKey = () => `sea${opts.sway ?? 0}_${opts.glow ?? 0}`;
}

/** Number of things at a given tier: `n` at high, scaled down for lighter tiers (never below `min`). */
export function tierCount(n: number, min = 1): number {
  const k = Quality.tier === 'high' ? 1 : Quality.tier === 'medium' ? 0.75 : Quality.tier === 'low' ? 0.5 : 0.28;
  return Math.max(min, Math.round(n * k));
}

/** Height of the sea surface above its rest level at (x, z) and time t. MUST match `seaWave` in WAVE_GLSL (the swimmer rides the waves). */
export function waveH(x: number, z: number, t: number): number {
  const far = smooth(2, 38, -z);
  const near = 0.45 + 0.55 * smooth(-3, 3, -z);
  const a = (0.06 + 0.1 * far) * near;
  let h = Math.sin(z * 0.55 + t * 1.5 + 0.5 * Math.sin(x * 0.21)) * a;
  h += Math.sin(x * 0.37 + z * 0.29 + t * 1.1) * (0.035 + 0.05 * far) * near;
  h += Math.sin(x * 1.15 - z * 0.83 + t * 2.3) * 0.018 * near;
  return h;
}

const WAVE_GLSL = /* glsl */ `
uniform float uTime;
float seaWave(vec2 p, float t) {
  float far = smoothstep(2.0, 38.0, -p.y);
  float near = 0.45 + 0.55 * smoothstep(-3.0, 3.0, -p.y);
  float a = (0.06 + 0.1 * far) * near;
  float h = sin(p.y * 0.55 + t * 1.5 + 0.5 * sin(p.x * 0.21)) * a;
  h += sin(p.x * 0.37 + p.y * 0.29 + t * 1.1) * (0.035 + 0.05 * far) * near;
  h += sin(p.x * 1.15 - p.y * 0.83 + t * 2.3) * 0.018 * near;
  return h;
}
`;

/** Vertex waves for a mesh that is the sea surface (no lighting needed: the under-side). */
export function patchWavesOnly(mat: THREE.Material): void {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = seaUniforms.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${WAVE_GLSL}`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        { vec2 wp = (modelMatrix * vec4(position, 1.0)).xz; transformed.y += seaWave(wp, uTime); }`,
      );
  };
  mat.customProgramCacheKey = () => 'seaWavesOnly';
}

/**
 * The ocean surface seen from above: animated waves (vertex heights + matching normals), a depth gradient (turquoise at the shore,
 * deep blue further out; the sea floor and the fish show through the shallows), lapping foam at the shoreline and whitecaps far out.
 * The world position of the plane is used, so any plane that covers the bay works.
 */
export function patchOcean(mat: THREE.MeshStandardMaterial): void {
  mat.transparent = true;
  mat.opacity = 1;
  mat.depthWrite = false;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = seaUniforms.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${WAVE_GLSL}\nvarying vec3 vOcPos;\nvarying float vOcH;`)
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        vec2 wp0 = (modelMatrix * vec4(position, 1.0)).xz;
        float wh = seaWave(wp0, uTime);
        {
          float e = 0.5;
          float hx = seaWave(wp0 + vec2(e, 0.0), uTime) - seaWave(wp0 - vec2(e, 0.0), uTime);
          float hz = seaWave(wp0 + vec2(0.0, e), uTime) - seaWave(wp0 - vec2(0.0, e), uTime);
          objectNormal = normalize(vec3(-hx / (2.0 * e) * 3.0, 1.0, -hz / (2.0 * e) * 3.0));
        }`,
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.y += wh; vOcH = wh;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvOcPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec3 vOcPos;\nvarying float vOcH;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          // Depth gradient (same shape as seabedY): shallow turquoise -> mid blue -> deep navy.
          float dz = clamp((0.9 - vOcPos.z) / 26.0, 0.0, 1.0);
          float depth01 = 1.0 - (1.0 - dz) * (1.0 - dz);
          depth01 = max(depth01, 0.7 * smoothstep(16.0, 34.0, abs(vOcPos.x)));
          vec3 cShallow = vec3(0.02, 0.66, 0.62);
          vec3 cMid = vec3(0.0, 0.25, 0.60);
          vec3 cDeep = vec3(0.0, 0.05, 0.30);
          vec3 col = mix(cShallow, cMid, smoothstep(0.0, 0.42, depth01));
          col = mix(col, cDeep, smoothstep(0.35, 1.0, depth01));
          float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
          col *= 0.62 + 0.9 * lum;
          // Lapping foam at the shoreline (the plane ends at z = 1.0) and a thin foam line ahead of it.
          float fd = 1.0 - vOcPos.z;
          float lap = 0.5 + 0.5 * sin(uTime * 0.9);
          float nz = 0.5 * sin(vOcPos.x * 1.7 + uTime * 0.6) + 0.5 * sin(vOcPos.x * 0.63 - uTime * 0.4);
          float reach = 0.6 + 1.2 * lap + 0.3 * nz;
          float foam = smoothstep(0.0, 0.4, reach - fd) * (0.55 + 0.45 * (1.0 - smoothstep(0.0, reach, fd)));
          foam = max(foam, (1.0 - smoothstep(0.0, 0.13, abs(fd - (reach + 0.5)))) * 0.75);
          float crest = smoothstep(0.075, 0.2, vOcH) * (0.5 + 0.5 * sin(vOcPos.x * 3.1 + vOcPos.z * 2.3 + uTime * 1.4)) * smoothstep(4.0, 14.0, -vOcPos.z);
          float white = clamp(foam + crest * 0.8, 0.0, 1.0);
          diffuseColor.rgb = mix(col, vec3(1.0), white * 0.9);
          float clearA = mix(0.42, 0.93, smoothstep(0.05, 0.75, depth01));
          diffuseColor.a = mix(clearA, 1.0, white);
        }`,
      );
  };
  mat.customProgramCacheKey = () => 'oceanWaves2';
}

/** Wet sand: the sand darkens and turns a little cooler near the waterline (z = 1), following the lapping foam. */
export function patchWetSand(mat: THREE.Material): void {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = seaUniforms.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWetPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWetPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec3 vWetPos;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float lap = 0.5 + 0.5 * sin(uTime * 0.9);
          float nz = 0.5 * sin(vWetPos.x * 1.7 + uTime * 0.6) + 0.5 * sin(vWetPos.x * 0.63 - uTime * 0.4);
          float d = vWetPos.z - 1.0 - (0.9 + 1.2 * lap + 0.3 * nz);
          float wet = 1.0 - smoothstep(0.0, 3.2, d);
          float mottle = 0.5 + 0.5 * sin(vWetPos.x * 0.21 + sin(vWetPos.z * 0.17) * 2.0) * sin(vWetPos.z * 0.23 + vWetPos.x * 0.07);
          diffuseColor.rgb *= 1.0 - 0.06 * mottle;
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.58, 0.55, 0.52), wet);
        }`,
      );
  };
  mat.customProgramCacheKey = () => 'wetSand';
}
