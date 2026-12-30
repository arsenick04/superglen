import * as THREE from 'three';
import { Quality } from '../core/Quality';
import { DAY, MORNING, NIGHT, SUNSET } from '../config/sky';
import type { FootSurface } from '../audio/Sfx';
import type { LevelContext, TimeOfDay } from '../world/Level';
import { applySky, hasPhotoSky, setCityEnvironment } from '../world/kota/Sky';
import { buildSkyClouds, type SkyCloudsHandle } from '../world/kota/SkyClouds';
import { MotionParticles } from './MotionParticles';

export interface WorldPolishOptions {
  /** Mood preset driving 3D subsurface cloud colors, god-ray tint, and optional HDRI probe. */
  mood?: 'day' | 'morning' | 'sunset' | 'night';
  /** Surface type for MotionParticles, or a dynamic resolver per position. */
  surface?: FootSurface | ((x: number, y: number, z: number) => FootSurface);
  /** Optional predicate returning true while player is swimming (suppresses ground dust/sand). */
  inWater?: () => boolean;
  /** Optional sun/moon direction vector for angling volumetric god-rays. */
  sunOffset?: readonly [number, number, number];
  /** World positions [x, y, z, radiusScale] for diagonal volumetric god-rays. */
  rays?: readonly [number, number, number, number][];
  /** Override volumetric god-ray tint hex. */
  rayColor?: number;
  /** Override volumetric god-ray opacity strength (default 0.16). */
  rayStrength?: number;
  /** Mount 3D backlit subsurface clouds overhead (default true). */
  clouds?: boolean;
  /** Apply HDRI environment map if the level did not already call applySky() (default false). */
  applyHdri?: boolean;
  /** Keep the level's existing scene.background when applyHdri is true (default true for night/sunset). */
  preserveBackground?: boolean;
  /** Mount dynamic surface-aware MotionParticles (default true). */
  particles?: boolean;
}

export interface WorldPolishHandle {
  update(dt: number): void;
}

const RAY_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying float vPhase;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vPhase = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831853;
    vec4 mv = viewMatrix * wp;
    vViewPos = -mv.xyz;
    vNormalView = normalize(mat3(viewMatrix) * mat3(modelMatrix) * mat3(instanceMatrix) * normal);
    gl_Position = projectionMatrix * mv;
  }
`;

const RAY_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uStrength;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying float vPhase;
  void main() {
    vec3 V = normalize(vViewPos);
    vec3 N = normalize(vNormalView);
    float facing = abs(dot(N, V));
    float radial = pow(smoothstep(0.12, 0.96, facing), 2.45);
    float vFade = smoothstep(0.0, 0.28, vUv.y) * (1.0 - smoothstep(0.46, 1.0, vUv.y));
    float dist = length(vViewPos);
    float dFade = smoothstep(5.0, 14.0, dist) * (1.0 - smoothstep(64.0, 118.0, dist));
    float rays = 0.72 + 0.28 * sin(vUv.x * 18.8495 + vPhase + uTime * 0.45);
    float pulse = 0.90 + 0.10 * sin(uTime * 0.9 + vPhase);
    float alpha = uStrength * 0.52 * radial * vFade * dFade * rays * pulse;
    if (alpha < 0.002) discard;
    gl_FragColor = vec4(uColor, alpha);
    #include <colorspace_fragment>
  }
`;

/**
 * Reusable film-grade visual polish kit for non-city worlds & arenas (1-3 draw calls, 0 per-frame allocations):
 * - 3D backlit subsurface clouds (`SkyClouds.ts`, skipped when 4K photographic sky dome is shown)
 * - Soft atmospheric diagonal sun/moon shafts (`world-god-rays`, 1 instanced draw call)
 * - Dynamic surface-aware `MotionParticles` (savana dust, orchard grass/petals, beach sand, Superglen flight stardust)
 * - Optional HDRI PMREM sky environment (`applySky` + `setCityEnvironment`)
 * Automatically disposes all GPU resources when the level unloads.
 */
export function mountWorldVisualPolish(ctx: LevelContext, opts: WorldPolishOptions = {}): WorldPolishHandle {
  const mood = opts.mood ?? 'day';
  const tod: TimeOfDay = mood === 'morning' ? 'day' : mood;
  const isMorning = mood === 'morning';

  const keepBg = opts.preserveBackground ?? (mood === 'night' || mood === 'sunset');
  if (opts.applyHdri && !Quality.cheapMaterials) {
    const prevBg = keepBg ? ctx.scene.background : null;
    applySky(ctx.scene, () => {
      setCityEnvironment(ctx.scene, tod, isMorning);
      ctx.scene.environmentIntensity = mood === 'night' ? 0.52 : mood === 'sunset' ? 0.68 : 0.76;
      if (keepBg && prevBg) ctx.scene.background = prevBg;
    });
    if (keepBg && prevBg) ctx.scene.background = prevBg;
  } else if (!Quality.cheapMaterials && (mood === 'sunset' || mood === 'night' || isMorning)) {
    setCityEnvironment(ctx.scene, tod, isMorning);
  }

  let clouds: SkyCloudsHandle | null = null;
  const usingPhotoSky = !keepBg && (mood === 'day' || isMorning) && hasPhotoSky();
  if (opts.clouds !== false && !usingPhotoSky && !Quality.cheapMaterials) {
    clouds = buildSkyClouds();
    clouds.setMood(tod, 'clear', isMorning);
    ctx.root.add(clouds.mesh);
    ctx.onDispose(() => {
      clouds?.dispose();
      clouds = null;
    });
  }

  let rayMat: THREE.ShaderMaterial | null = null;
  const rays = opts.rays;
  if (rays && rays.length > 0 && !Quality.cheapMaterials) {
    const defaultColor =
      mood === 'night' ? 0xa4d0ff : mood === 'sunset' ? 0xffbf7a : isMorning ? 0xffe49e : 0xfff3c8;
    const defaultStrength =
      mood === 'night' ? 0.13 : mood === 'sunset' ? 0.21 : isMorning ? 0.19 : 0.16;
    const sunArr = opts.sunOffset ?? (mood === 'night' ? NIGHT.sunOffset : mood === 'sunset' ? SUNSET.sunOffset : isMorning ? MORNING.sunOffset : DAY.sunOffset);

    const geo = new THREE.CylinderGeometry(1.4, 3.4, 22.0, 12, 1, true);
    geo.translate(0, 11.0, 0);
    rayMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(opts.rayColor ?? defaultColor) },
        uStrength: { value: opts.rayStrength ?? defaultStrength },
        uTime: { value: 0 },
      },
      vertexShader: RAY_VERT,
      fragmentShader: RAY_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.InstancedMesh(geo, rayMat, rays.length);
    mesh.name = 'world-god-rays';
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;

    const dir = new THREE.Vector3(sunArr[0], Math.max(14, sunArr[1]), sunArr[2]).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const pose = new THREE.Object3D();
    for (let i = 0; i < rays.length; i++) {
      const [x, y, z, sc] = rays[i];
      pose.position.set(x, y - 0.6, z);
      pose.quaternion.copy(quat);
      pose.scale.set(sc, 1.0, sc);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    ctx.root.add(mesh);
    ctx.onDispose(() => {
      mesh.dispose();
      geo.dispose();
      rayMat?.dispose();
      rayMat = null;
    });
  }

  let particles: MotionParticles | null = null;
  if (opts.particles !== false && !Quality.cheapMaterials) {
    particles = new MotionParticles(ctx);
    ctx.onDispose(() => {
      particles = null;
    });
  }

  const surf = opts.surface ?? 'grass';
  const inWater = opts.inWater;

  return {
    update(dt: number): void {
      clouds?.update(dt);
      if (rayMat) rayMat.uniforms.uTime.value = (rayMat.uniforms.uTime.value + dt) % 1000;
      if (particles) {
        const p = ctx.player.visualPosition;
        const s = typeof surf === 'function' ? surf(p.x, p.y, p.z) : surf;
        particles.update(dt, ctx.player, s, false, inWater ? inWater() : false);
      }
    },
  };
}
