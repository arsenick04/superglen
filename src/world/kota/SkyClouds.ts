import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DAY, MORNING, NIGHT, SUNSET } from '../../config/sky';

export interface SkyCloudsHandle {
  readonly mesh: THREE.InstancedMesh;
  update(dt: number): void;
  setMood(mood: 'day' | 'sunset' | 'night', weather?: 'clear' | 'rain', morning?: boolean): void;
  dispose(): void;
}

const CLOUD_VERT = /* glsl */ `
  varying vec3 vColor;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  void main() {
    vColor = color;
    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

/** Pixar/storybook 3D clouds with warm sun-aligned subsurface scattering & silver-lining rim glow. */
const CLOUD_FRAG = /* glsl */ `
  uniform vec3 uTint;
  uniform vec3 uRimColor;
  uniform vec3 uSunDir;
  uniform float uRimStrength;
  uniform float uOpacity;
  varying vec3 vColor;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    // Warm sunlit top-side diffuse wrap + luminous backlit subsurface silver-lining
    float sunWrap = smoothstep(-0.45, 0.85, dot(N, uSunDir));
    float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.1);
    float forwardScatter = pow(max(dot(-V, uSunDir), 0.0), 3.2);
    vec3 base = vColor * uTint * mix(0.90, 1.06, sunWrap);
    vec3 sss = uRimColor * uRimStrength * (fresnel * (0.45 + 0.55 * sunWrap) + forwardScatter * (0.35 + 0.65 * fresnel));
    gl_FragColor = vec4(base + sss, uOpacity);
    #include <colorspace_fragment>
  }
`;

/**
 * Single-draw-call 3D puffy cumulus cloud ring floating gently around Kota Botanica.
 * Styled after clay/storybook miniature clouds with warm subsurface silver-lining glow,
 * placed high above `flyHeight` so Superglen never clips them while enjoying full parallax depth.
 */
export function buildSkyClouds(): SkyCloudsHandle {
  const puffs: [number, number, number, number, number, number][] = [
    // [x, y, z, rx, ry, rz]
    [0, 1.05, 0, 2.35, 1.85, 1.95],
    [-2.1, 0.35, 0.25, 1.85, 1.45, 1.65],
    [2.15, 0.42, -0.15, 1.9, 1.5, 1.7],
    [-3.55, -0.25, -0.1, 1.35, 1.05, 1.3],
    [3.65, -0.2, 0.15, 1.4, 1.08, 1.32],
    [-0.95, 1.45, -0.55, 1.55, 1.3, 1.45],
    [1.1, 1.35, 0.5, 1.5, 1.25, 1.4],
  ];

  const geos: THREE.BufferGeometry[] = [];
  const topCol = new THREE.Color(0xffffff);
  const botCol = new THREE.Color(0xd7eafa);
  const tmpCol = new THREE.Color();

  for (const [px, py, pz, rx, ry, rz] of puffs) {
    const g = new THREE.SphereGeometry(1, 8, 5);
    g.scale(rx, ry, rz);
    g.translate(px, py, pz);
    const nonIdx = g.index ? g.toNonIndexed() : g;
    if (nonIdx !== g) g.dispose();
    const pos = nonIdx.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = THREE.MathUtils.clamp((y + 1.1) / 3.4, 0, 1);
      tmpCol.lerpColors(botCol, topCol, t);
      cols[i * 3] = tmpCol.r;
      cols[i * 3 + 1] = tmpCol.g;
      cols[i * 3 + 2] = tmpCol.b;
    }
    nonIdx.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geos.push(nonIdx);
  }

  const merged = mergeGeometries(geos);
  for (const g of geos) g.dispose();

  const uTint = { value: new THREE.Color(0xffffff) };
  const uRimColor = { value: new THREE.Color(0xfff1cc) };
  const uSunDir = { value: new THREE.Vector3(...DAY.sunOffset).normalize() };
  const uRimStrength = { value: 0.34 };
  const uOpacity = { value: 0.96 };

  const mat = new THREE.ShaderMaterial({
    vertexColors: true,
    fog: false,
    transparent: true,
    depthWrite: false,
    uniforms: { uTint, uRimColor, uSunDir, uRimStrength, uOpacity },
    vertexShader: CLOUD_VERT,
    fragmentShader: CLOUD_FRAG,
  });

  // 14 well-spaced sculptural cumulus puffs so generous vivid blue sky shines between every cloud.
  const COUNT = 14;
  const mesh = new THREE.InstancedMesh(merged, mat, COUNT);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < COUNT; i++) {
    const angle = (i / COUNT) * Math.PI * 2 + (i % 2 ? 0.1 : -0.05);
    const ring = i % 2;
    const radius = ring === 0 ? 164 : 212;
    const height = ring === 0 ? 44 + (i % 3) * 8 : 58 + (i % 3) * 9;
    const sc = (ring === 0 ? 2.65 : 3.55) * (0.86 + ((i * 37) % 10) * 0.03);
    dummy.position.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
    dummy.rotation.set(0, -angle + Math.PI / 2, 0);
    dummy.scale.set(sc * 1.1, sc * 0.9, sc);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;

  return {
    mesh,
    update(dt: number): void {
      mesh.rotation.y += dt * 0.0042;
    },
    setMood(mood: 'day' | 'sunset' | 'night', weather: 'clear' | 'rain' = 'clear', morning = false): void {
      const rainy = weather === 'rain';
      if (mood === 'night') {
        uTint.value.setHex(rainy ? 0x4b5f8c : 0x6b82b8);
        uRimColor.value.setHex(0xbad6ff);
        uSunDir.value.set(...NIGHT.sunOffset).normalize();
        uRimStrength.value = rainy ? 0.14 : 0.36;
        uOpacity.value = rainy ? 0.48 : 0.38;
      } else if (mood === 'sunset') {
        uTint.value.setHex(rainy ? 0xd6a59e : 0xffc699);
        uRimColor.value.setHex(0xff9d4d);
        uSunDir.value.set(...SUNSET.sunOffset).normalize();
        uRimStrength.value = rainy ? 0.24 : 0.54;
        uOpacity.value = 0.95;
      } else if (morning) {
        uTint.value.setHex(rainy ? 0xd4dbe6 : 0xfff5e4);
        uRimColor.value.setHex(0xffd28a);
        uSunDir.value.set(...MORNING.sunOffset).normalize();
        uRimStrength.value = rainy ? 0.18 : 0.46;
        uOpacity.value = 0.96;
      } else {
        uTint.value.setHex(rainy ? 0xc6d8ea : 0xffffff);
        uRimColor.value.setHex(0xfff1cc);
        uSunDir.value.set(...DAY.sunOffset).normalize();
        uRimStrength.value = rainy ? 0.16 : 0.34;
        uOpacity.value = rainy ? 0.97 : 0.96;
      }
    },
    dispose(): void {
      merged.dispose();
      mat.dispose();
    },
  };
}
