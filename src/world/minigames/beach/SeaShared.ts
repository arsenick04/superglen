import * as THREE from 'three';
import { Quality } from '../../../core/Quality';

/** Swim zone of Pantai Botanica (world metres). The shore is at z = SEA.shoreZ (sand for z greater than it). */
export const SEA = {
  minX: -18,
  maxX: 18,
  minZ: -44,
  shoreZ: 0.9,
  /** Walking into the water: the walking player switches to swimming at this z (before the ground ends at shoreZ). */
  enterZ: 1.25,
  /** Swimming back to the beach: stand up again at this z. */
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

/**
 * The ocean surface seen from above: clear (see-through) over the swim area so the child can see the reef and the fish from the
 * beach and the pier, milky further out toward the horizon.
 */
export function patchOceanAlpha(mat: THREE.MeshStandardMaterial): void {
  mat.transparent = true;
  mat.opacity = 1;
  mat.depthWrite = false;
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vOcPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvOcPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vOcPos;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float inX = 1.0 - smoothstep(18.0, 30.0, abs(vOcPos.x));
          float inZ = 1.0 - smoothstep(40.0, 62.0, -vOcPos.z);
          float clear = inX * inZ;
          diffuseColor.a = mix(0.93, 0.5, clear);
        }`,
      );
  };
  mat.customProgramCacheKey = () => 'oceanAlpha';
}
