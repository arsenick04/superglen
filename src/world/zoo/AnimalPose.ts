import * as THREE from 'three';

/**
 * Posing of the owner's static (unrigged) animal meshes without a skeleton: per-vertex region weights (arms or wings, head) are baked into
 * two attributes and the vertex shader rotates those regions about a pivot. Everything is expressed in fractions of the model height `H`
 * (the geometry is already scaled to metres, feet at y = 0, centred on x / z, face toward +z). The uniforms are the animation channels:
 * the caller writes plain numbers every frame, nothing allocates.
 */
export interface PoseConfig {
  /** Shoulder (arm / wing) pivot: |x| and y as a fraction of H. Omit for a head-only rig. */
  arm?: {
    px: number;
    py: number;
    /** Weight ramps: |x| from x0 to x1 and y from y0 to y1 (fractions of H). */
    x0: number;
    x1: number;
    y0: number;
    y1: number;
  };
  /** Head: the rotation pivot (y, z as a fraction of H), weight ramp above it and a cap on |x| (so arms / wings stay out of it). */
  head?: { py: number; pz: number; band: number; maxX: number };
}

export interface PoseRig {
  /** Arm drop (rad, positive = lower the arm) and swing forward (rad), wing sweep back (rad). */
  readonly drop: { value: number };
  readonly swing: { value: number };
  readonly sweep: { value: number };
  /** Shortens the arm / wing toward the shoulder (0..1), for folded wings. */
  readonly shrink: { value: number };
  /** Head turn (yaw) and nod (pitch, positive = look down), radians. */
  readonly headYaw: { value: number };
  readonly headPitch: { value: number };
}

export function makePoseRig(geometry: THREE.BufferGeometry, material: THREE.MeshStandardMaterial, H: number, cfg: PoseConfig, key: string): PoseRig {
  const pos = geometry.getAttribute('position');
  const n = pos.count;
  const arm = new Float32Array(n * 4);
  const head = new Float32Array(n);
  const A = cfg.arm;
  const Hd = cfg.head;
  const ss = THREE.MathUtils.smoothstep;
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const side = x < 0 ? -1 : 1;
    let aw = 0;
    if (A) {
      aw = ss(Math.abs(x), A.x0 * H, A.x1 * H) * ss(y, A.y0 * H, A.y1 * H);
      arm[i * 4] = side * A.px * H;
      arm[i * 4 + 1] = A.py * H;
      arm[i * 4 + 2] = side;
      arm[i * 4 + 3] = aw;
    }
    if (Hd) head[i] = ss(y, Hd.py * H, (Hd.py + Hd.band) * H) * (1 - ss(Math.abs(x), Hd.maxX * H * 0.7, Hd.maxX * H)) * (1 - aw);
  }
  geometry.setAttribute('zArm', new THREE.BufferAttribute(arm, 4));
  geometry.setAttribute('zHead', new THREE.BufferAttribute(head, 1));
  const rig: PoseRig = { drop: { value: 0 }, swing: { value: 0 }, sweep: { value: 0 }, shrink: { value: 0 }, headYaw: { value: 0 }, headPitch: { value: 0 } };
  const pivot = new THREE.Vector3(0, (Hd?.py ?? 0.8) * H, (Hd?.pz ?? 0) * H);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.zDrop = rig.drop;
    shader.uniforms.zSwing = rig.swing;
    shader.uniforms.zSweep = rig.sweep;
    shader.uniforms.zShrink = rig.shrink;
    shader.uniforms.zHeadYaw = rig.headYaw;
    shader.uniforms.zHeadPitch = rig.headPitch;
    shader.uniforms.zPivot = { value: pivot };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 zArm;
attribute float zHead;
uniform float zDrop;
uniform float zSwing;
uniform float zSweep;
uniform float zShrink;
uniform float zHeadYaw;
uniform float zHeadPitch;
uniform vec3 zPivot;
mat3 zArmRot() {
  float w = zArm.w;
  float a = -zArm.z * zDrop * w;
  float c = cos(a), s = sin(a);
  float f = -zSwing * w, cf = cos(f), sf = sin(f);
  float y = zArm.z * zSweep * w, cy = cos(y), sy = sin(y);
  return mat3(cy, 0., -sy, 0., 1., 0., sy, 0., cy) * mat3(1., 0., 0., 0., cf, sf, 0., -sf, cf) * mat3(c, s, 0., -s, c, 0., 0., 0., 1.);
}
mat3 zHeadRot() {
  float yw = zHeadYaw * zHead, c = cos(yw), s = sin(yw);
  float p = zHeadPitch * zHead, cp = cos(p), sp = sin(p);
  return mat3(c, 0., -s, 0., 1., 0., s, 0., c) * mat3(1., 0., 0., 0., cp, sp, 0., -sp, cp);
}`,
      )
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = zHeadRot() * (zArmRot() * objectNormal);')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vec3 zSh = vec3(zArm.xy, 0.);
transformed = zSh + zArmRot() * (transformed - zSh) * (1.0 - zShrink * zArm.w);
transformed = zPivot + zHeadRot() * (transformed - zPivot);`,
      );
  };
  material.customProgramCacheKey = () => `zoo-pose-${key}`;
  return rig;
}

export interface NeckSway {
  /** Seconds (the caller adds dt every frame). */
  readonly t: { value: number };
  /** 0 = still, 1 = the gentle idle sway. */
  readonly amp: { value: number };
}

/** Sideways sway of the coiled snake's rising neck: the coil (below `fromY`, a fraction of H) stays, the neck leans more the higher it is. */
export function makeNeckSway(material: THREE.MeshStandardMaterial, H: number, fromY = 0.2): NeckSway {
  const sway: NeckSway = { t: { value: 0 }, amp: { value: 1 } };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.zT = sway.t;
    shader.uniforms.zAmp = sway.amp;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float zT;\nuniform float zAmp;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
float zK = clamp((position.y - ${(fromY * H).toFixed(4)}) / ${(0.8 * H).toFixed(4)}, 0.0, 1.0);
zK = zK * zK;
transformed.x += sin(zT * 0.9) * ${(0.06 * H).toFixed(4)} * zK * zAmp;
transformed.z += sin(zT * 0.6 + 1.0) * ${(0.045 * H).toFixed(4)} * zK * zAmp;
transformed.y += sin(zT * 1.7) * ${(0.012 * H).toFixed(4)} * zK * zAmp;`,
      );
  };
  material.customProgramCacheKey = () => `zoo-neck-${H.toFixed(2)}`;
  return sway;
}

/** The same offset as the shader, for things that ride on the neck (the tongue). */
export function neckOffset(sway: NeckSway, H: number, k: number, out: THREE.Vector3): THREE.Vector3 {
  const kk = k * k;
  const t = sway.t.value;
  const a = sway.amp.value;
  return out.set(Math.sin(t * 0.9) * 0.06 * H * kk * a, Math.sin(t * 1.7) * 0.012 * H * kk * a, Math.sin(t * 0.6 + 1) * 0.045 * H * kk * a);
}
