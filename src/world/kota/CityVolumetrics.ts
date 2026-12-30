import * as THREE from 'three';
import { Quality } from '../../core/Quality';
import type { LevelContext, TimeOfDay, WeatherMode } from '../Level';
import { CITY_LAYOUT } from './CityData';
import { groundY, roadGroundY } from './CityTerrain';
import { lampYaw } from './StorybookFurniture';

/** Scenic sunlit spots for diagonal volumetric sun god-rays (parks, riverfront, hilltop Lab, Alun-Alun, school). */
const SUN_RAY_SPOTS: readonly [number, number, number][] = [
  // [x, z, radiusScale]
  // Alun-Alun & riverfront
  [-11, -13, 1.05], [11, -13, 1.05], [-16, 10, 0.95], [18, 12, 1.0],
  [33, -18, 1.15], [34, 14, 1.15], [32, 46, 1.05],
  // Taman Utara / Grove
  [-18, -76, 1.2], [4, -82, 1.25], [22, -74, 1.15], [-6, -96, 1.1],
  // Rumah Glen & Perumahan
  [-62, -14, 0.95], [-84, -22, 1.05], [-72, 16, 1.0], [-92, 58, 1.05],
  // Sekolah & Bukit Lab approach
  [-42, -96, 1.05], [88, -74, 1.2], [102, -88, 1.25], [114, -100, 1.15],
  // Pasar & Bank & South Coast
  [76, -12, 1.05], [86, 42, 1.05], [-24, 72, 1.05], [16, 86, 1.0],
  [-40, 128, 1.2], [18, 134, 1.2], [78, 126, 1.15],
];

const MAX_LAMP_CONES = 32;
const LAMP_HEAD_Y = 3.24;
const LAMP_ARM_OFFSET = 0.62;

const SUN_SHAFT_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying float vInstPhase;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vInstPhase = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831853;
    vec4 mv = viewMatrix * wp;
    vViewPos = -mv.xyz;
    vNormalView = normalize(mat3(viewMatrix) * mat3(modelMatrix) * mat3(instanceMatrix) * normal);
    gl_Position = projectionMatrix * mv;
  }
`;

/** Soft volumetric diagonal sunbeam (Fresnel-feathered, shimmer-animated, fades cleanly near camera & far horizon). */
const SUN_SHAFT_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uStrength;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying float vInstPhase;
  void main() {
    vec3 V = normalize(vViewPos);
    vec3 N = normalize(vNormalView);
    float facing = abs(dot(N, V));
    // Soft realistic atmospheric sun-shaft core with ultra-feathered edges (never harsh cartoon cones).
    float radial = pow(smoothstep(0.12, 0.96, facing), 2.45);
    // Gentle fade at ground & far higher/softer into the photographic sky.
    float vFade = smoothstep(0.0, 0.28, vUv.y) * (1.0 - smoothstep(0.46, 1.0, vUv.y));
    // Distance fade: vanishes right in front of lens so it never obscures Glen, fades gracefully far away.
    float dist = length(vViewPos);
    float dFade = smoothstep(5.0, 14.0, dist) * (1.0 - smoothstep(48.0, 88.0, dist));
    // Subtle drifting light striations like sunlit dust motes / leaf gaps.
    float rays = 0.72 + 0.28 * sin(vUv.x * 18.8495 + vInstPhase + uTime * 0.45);
    float pulse = 0.90 + 0.10 * sin(uTime * 0.9 + vInstPhase);
    float alpha = uStrength * 0.52 * radial * vFade * dFade * rays * pulse;
    if (alpha < 0.002) discard;
    gl_FragColor = vec4(uColor, alpha);
    #include <colorspace_fragment>
  }
`;

const LAMP_CONE_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vec4 mv = viewMatrix * wp;
    vViewPos = -mv.xyz;
    vNormalView = normalize(mat3(viewMatrix) * mat3(modelMatrix) * mat3(instanceMatrix) * normal);
    gl_Position = projectionMatrix * mv;
  }
`;

/** Warm misty volumetric light cone + lantern bulb bloom beneath street lamps at dusk, night, and rain. */
const LAMP_CONE_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uStrength;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  void main() {
    vec3 V = normalize(vViewPos);
    vec3 N = normalize(vNormalView);
    float facing = abs(dot(N, V));
    float radial = pow(smoothstep(0.05, 0.95, facing), 1.6);
    // vUv.y = 1 at bulb top, 0 at ground: bright warm bloom near bulb, silky cone fading softly down to sidewalk.
    float topBloom = pow(vUv.y, 4.2) * 0.85;
    float coneFade = smoothstep(0.0, 0.38, vUv.y) * (0.24 + 0.76 * vUv.y);
    float dist = length(vViewPos);
    float dFade = smoothstep(1.8, 5.0, dist) * (1.0 - smoothstep(38.0, 68.0, dist));
    float alpha = uStrength * radial * (coneFade * 0.42 + topBloom) * dFade;
    if (alpha < 0.002) discard;
    vec3 col = mix(uColor, vec3(1.0, 0.97, 0.86), clamp(topBloom * 0.7, 0.0, 1.0));
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }
`;

/**
 * Lightweight atmospheric volumetric lights for Kota Botanica (max 2 instanced draw calls, 0 per-frame allocations):
 * 1) Diagonal sunlit god-rays through trees & landmarks (active in clear morning, day, and sunset).
 * 2) Warm misty street-lamp light cones (active at sunset, night, and rain; 0 draw calls in clear daytime).
 */
export class CityVolumetrics {
  private readonly sunMesh: THREE.InstancedMesh;
  private readonly sunMat: THREE.ShaderMaterial;
  private readonly lampMesh: THREE.InstancedMesh;
  private readonly lampMat: THREE.ShaderMaterial;
  private readonly pose = new THREE.Object3D();
  private readonly sunUp = new THREE.Vector3(0, 1, 0);
  private readonly sunDir = new THREE.Vector3();
  private readonly quat = new THREE.Quaternion();
  private readonly lamps: readonly { x: number; z: number; y: number }[];
  private lastLampX = Infinity;
  private lastLampZ = Infinity;
  private lampsOn = false;

  constructor(ctx: LevelContext) {
    // 1. Diagonal sun god-rays (open tapered cylinder: narrower up high, broader toward ground).
    const sunGeo = new THREE.CylinderGeometry(1.35, 3.1, 18.0, 12, 1, true);
    sunGeo.translate(0, 9.0, 0);
    this.sunMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xfff1c4) },
        uStrength: { value: 0.16 },
        uTime: { value: 0 },
      },
      vertexShader: SUN_SHAFT_VERT,
      fragmentShader: SUN_SHAFT_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.sunMesh = new THREE.InstancedMesh(sunGeo, this.sunMat, SUN_RAY_SPOTS.length);
    this.sunMesh.name = 'city-sun-shafts';
    this.sunMesh.frustumCulled = false;
    this.sunMesh.renderOrder = 4;

    // 2. Warm volumetric street-lamp cones (open cone: narrow at lamp bulb top, wide soft pool below).
    const lampGeo = new THREE.CylinderGeometry(0.24, 2.35, LAMP_HEAD_Y, 10, 1, true);
    lampGeo.translate(0, LAMP_HEAD_Y * 0.5, 0);
    this.lampMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xffca6b) },
        uStrength: { value: 0 },
      },
      vertexShader: LAMP_CONE_VERT,
      fragmentShader: LAMP_CONE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.lampMesh = new THREE.InstancedMesh(lampGeo, this.lampMat, MAX_LAMP_CONES);
    this.lampMesh.name = 'city-lamp-cones';
    this.lampMesh.frustumCulled = false;
    this.lampMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.lampMesh.renderOrder = 4;
    this.lampMesh.visible = false;

    this.lamps = CITY_LAYOUT.lamps.map((l) => {
      const yaw = lampYaw(CITY_LAYOUT, l.x, l.z);
      return {
        x: l.x + Math.cos(yaw) * LAMP_ARM_OFFSET,
        z: l.z - Math.sin(yaw) * LAMP_ARM_OFFSET,
        y: roadGroundY(l.x, l.z),
      };
    });

    ctx.root.add(this.sunMesh, this.lampMesh);
    ctx.onDispose(() => {
      this.sunMesh.dispose();
      sunGeo.dispose();
      this.sunMat.dispose();
      this.lampMesh.dispose();
      lampGeo.dispose();
      this.lampMat.dispose();
    });
  }

  /** Align volumetric sunbeams to the active sun direction & tune intensities for mood/weather. */
  setMood(mood: TimeOfDay, weather: WeatherMode, sunOffset: THREE.Vector3, morning = false): void {
    if (Quality.cheapMaterials) {
      this.sunMesh.visible = false;
      this.lampMesh.visible = false;
      this.lampsOn = false;
      return;
    }
    const rainy = weather === 'rain';
    // Sunbeams: glowing in clear morning/day/sunset, off at night or rain.
    const sunOn = mood !== 'night' && !rainy;
    this.sunMesh.visible = sunOn;
    if (sunOn) {
      if (mood === 'sunset') {
        this.sunMat.uniforms.uColor.value.setHex(0xffab5e);
        this.sunMat.uniforms.uStrength.value = Quality.tier === 'low' ? 0.18 : 0.27;
      } else if (morning) {
        this.sunMat.uniforms.uColor.value.setHex(0xffe0a6);
        this.sunMat.uniforms.uStrength.value = Quality.tier === 'low' ? 0.15 : 0.24;
      } else {
        this.sunMat.uniforms.uColor.value.setHex(0xfff4cf);
        this.sunMat.uniforms.uStrength.value = Quality.tier === 'low' ? 0.11 : 0.16;
      }
      // Tilt rays along the sun vector (clamped so very low sunset rays still angle gracefully down).
      this.sunDir.copy(sunOffset);
      if (this.sunDir.y < 14) this.sunDir.y = 14;
      this.sunDir.normalize();
      this.quat.setFromUnitVectors(this.sunUp, this.sunDir);
      for (let i = 0; i < SUN_RAY_SPOTS.length; i++) {
        const [x, z, sc] = SUN_RAY_SPOTS[i];
        const y = groundY(x, z);
        this.pose.position.set(x, y - 0.5, z);
        this.pose.quaternion.copy(this.quat);
        this.pose.scale.set(sc, 1.0, sc);
        this.pose.updateMatrix();
        this.sunMesh.setMatrixAt(i, this.pose.matrix);
      }
      this.sunMesh.instanceMatrix.needsUpdate = true;
    }

    // Street-lamp volumetric cones: active at night, sunset, or rain (0 draw calls during clear day!).
    this.lampsOn = mood === 'night' || mood === 'sunset' || rainy;
    this.lampMesh.visible = this.lampsOn;
    if (this.lampsOn) {
      this.lampMat.uniforms.uColor.value.setHex(mood === 'night' ? 0xffcb6e : rainy ? 0xffe4a8 : 0xffbe6b);
      this.lampMat.uniforms.uStrength.value = mood === 'night' ? 0.36 : mood === 'sunset' ? 0.22 : 0.19;
      this.lastLampX = Infinity;
      this.lastLampZ = Infinity;
    }
  }

  /** Per-frame shimmer & lightweight nearby street-lamp batch update (zero allocations). */
  update(dt: number, px: number, pz: number): void {
    if (this.sunMesh.visible) {
      this.sunMat.uniforms.uTime.value = (this.sunMat.uniforms.uTime.value + dt) % 1000;
    }
    if (!this.lampsOn) return;
    if ((px - this.lastLampX) ** 2 + (pz - this.lastLampZ) ** 2 < 16) return;
    this.lastLampX = px;
    this.lastLampZ = pz;
    let count = 0;
    const maxR2 = 62 * 62;
    this.pose.rotation.set(0, 0, 0);
    this.pose.scale.set(1, 1, 1);
    for (let i = 0; i < this.lamps.length && count < MAX_LAMP_CONES; i++) {
      const l = this.lamps[i];
      const dx = l.x - px;
      const dz = l.z - pz;
      if (dx * dx + dz * dz > maxR2) continue;
      this.pose.position.set(l.x, l.y + 0.05, l.z);
      this.pose.updateMatrix();
      this.lampMesh.setMatrixAt(count++, this.pose.matrix);
    }
    this.lampMesh.count = count;
    this.lampMesh.visible = count > 0;
    if (count > 0) this.lampMesh.instanceMatrix.needsUpdate = true;
  }
}
