import * as THREE from 'three';

/** Shared wind clock ticked once per frame from Game.ts (zero per-frame allocations). */
const windUniform = { value: 0 };

export function tickWind(dt: number): void {
  windUniform.value = (windUniform.value + dt) % 6283.185;
}

/**
 * Adds lightweight GPU vertex wind sway to any lit foliage material (works for both plain meshes and InstancedMesh).
 * Keeps trunks/bases firmly rooted while leaves, canopies, bushes, and flowers sway gently in rolling gusts.
 */
export function addWindSway(
  mat: THREE.MeshStandardMaterial,
  opts: { amp?: number; speed?: number; minH?: number; maxH?: number } = {},
): void {
  const amp = (opts.amp ?? 0.095).toFixed(4);
  const speed = (opts.speed ?? 1.75).toFixed(3);
  const minH = (opts.minH ?? 0.12).toFixed(3);
  const maxH = (opts.maxH ?? 1.6).toFixed(3);
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    prev.call(mat, shader, renderer);
    shader.uniforms.uWindTime = windUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          float wH = smoothstep(${minH}, ${maxH}, position.y);
          if (wH > 0.001) {
            #ifdef USE_INSTANCING
              vec2 wAnchor = instanceMatrix[3].xz;
            #else
              vec2 wAnchor = modelMatrix[3].xz;
            #endif
            float wPhase = uWindTime * ${speed} + wAnchor.x * 0.19 + wAnchor.y * 0.15 + position.x * 0.7 + position.z * 0.6;
            float wGust = 0.72 + 0.28 * sin(uWindTime * 0.55 + (wAnchor.x - wAnchor.y) * 0.06);
            float wAmt = ${amp} * wH * wGust;
            transformed.x += sin(wPhase) * wAmt + sin(wPhase * 2.13 + position.y) * (wAmt * 0.22);
            transformed.z += cos(wPhase * 0.87 + 1.1) * (wAmt * 0.65);
          }
        }`,
      );
  };
  mat.customProgramCacheKey = () => `${prevKey()}|wind-${amp}-${speed}`;
  mat.needsUpdate = true;
}

/** Explicit cutout foliage pipeline with gentle GPU wind sway; FBX exports use BLEND even for solid bark. */
export function treeMaterial(source: THREE.Material): THREE.Material {
  if (!(source instanceof THREE.MeshStandardMaterial)) return source;
  const foliage = /Leaves/i.test(source.name);
  const material = new THREE.MeshStandardMaterial({
    name: source.name,
    color: source.color,
    map: source.map,
    roughness: foliage ? 0.82 : 0.88,
    metalness: 0,
    transparent: false,
    opacity: 1,
    // Preserve small leaf clusters after texture minification at normal camera distance.
    alphaTest: foliage ? 0.15 : 0,
    side: THREE.DoubleSide,
    shadowSide: THREE.DoubleSide,
    depthWrite: true,
    depthTest: true,
  });
  if (material.map) material.map.anisotropy = 4;
  if (foliage) addWindSway(material, { amp: 0.11, speed: 1.85, minH: 0.2, maxH: 2.2 });
  return material;
}
