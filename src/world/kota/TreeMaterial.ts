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
            // Broad gusts travel across the street. Only the tips ripple locally.
            // The same wave crosses grass and trees. Tall crowns lag behind the lower branches.
            float wPhase = uWindTime * 1.45 - dot(wAnchor, vec2(0.21, 0.16)) - 0.55 * wH;
            float wGust = 0.72 + 0.42 * sin(wPhase * 0.4);
            float wAmt = ${amp} * wH * wGust;
            float ripple = sin(uWindTime * ${speed} * 2.4 + dot(position, vec3(1.7, 1.1, 1.3)));
            vec2 bend = vec2(0.8, 0.6) * (0.35 + sin(wPhase) * 0.85) + vec2(0.18, -0.24) * ripple * wH;
            #ifdef USE_INSTANCING
              // Undo each plant's random yaw so adjacent crowns lean together.
              bend = vec2(dot(bend, normalize(instanceMatrix[0].xz)), dot(bend, normalize(instanceMatrix[2].xz)));
            #endif
            transformed.xz += bend * wAmt;
            // Slight downward flex at the tips, with no displacement at the roots.
            transformed.y -= wAmt * 0.15 * dot(bend, bend);
          }
        }`,
      );
  };
  mat.customProgramCacheKey = () => `${prevKey()}|wind-${amp}-${speed}-${minH}-${maxH}`;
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
