import * as THREE from 'three';
import { SHADE_SPAN } from './GroundShade';
import { Quality } from '../../core/Quality';
import type { LevelContext, TimeOfDay } from '../Level';
import { CITY_LAYOUT, showCityTree } from './CityData';
import { bridgeProfile, riverCenterX, riverWaterY, RIVER_BRIDGES, RIVER_DOCKS } from './CityRiver';
import { groundY, rawTerrainHeight } from './CityTerrain';
import { box, merge, sph, type Part } from './ColorMesh';

// A periodic height field. RG stores tangent slopes, B grain and A the broad
// low spots that hold water. One mipmapped fetch for all three properties.
function surfaceMap(): THREE.DataTexture {
  const n = 128;
  const h = new Float32Array(n * n);
  const bytes = new Uint8Array(n * n * 4);
  let seed = 9521;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const ease = (f: number) => f * f * (3 - 2 * f);
  for (let cells = 4; cells <= n; cells *= 2) {
    const grid = Float32Array.from({ length: cells * cells }, random);
    const weight = cells <= 16 ? 0.25 : cells === n ? 0.15 : 0.05;
    for (let j = 0; j < n; j++) {
      const y = j * cells / n, b = Math.floor(y), fy = ease(y - b);
      const row = b * cells, next = ((b + 1) % cells) * cells;
      for (let i = 0; i < n; i++) {
        const x = i * cells / n, a = Math.floor(x), fx = ease(x - a), c = (a + 1) % cells;
        const top = grid[row + a] * (1 - fx) + grid[row + c] * fx;
        const bottom = grid[next + a] * (1 - fx) + grid[next + c] * fx;
        const k = i + j * n;
        h[k] += weight * (top * (1 - fy) + bottom * fy);
        if (cells === 16) bytes[k * 4 + 3] = Math.round(h[k] * 340);
      }
    }
  }
  const at = (x: number, y: number) => h[(x & (n - 1)) + (y & (n - 1)) * n];
  const slope = (f: number) => THREE.MathUtils.clamp(Math.round(127.5 + f * 480), 0, 255);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const k = 4 * (y * n + x);
    bytes[k] = slope(at(x - 1, y) - at(x + 1, y));
    bytes[k + 1] = slope(at(x, y - 1) - at(x, y + 1));
    bytes[k + 2] = Math.round(at(x, y) * 255);
  }
  const t = new THREE.DataTexture(bytes, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// Only silhouettes affect a rippled reflection. Merge static outlines once
// instead of drawing the entire city, characters and shadow maps twice.
function mirrorGeometry() {
  const parts: Part[] = [];
  for (const b of CITY_LAYOUT.buildings) {
    const y = b.base + b.wall;
    parts.push({ g: box(b.w, b.wall, b.d), c: b.wallColor, p: [b.x, y - b.wall / 2, b.z] });
    if (b.roofH > 0) parts.push({ g: box(b.w, b.roofH * 0.6, b.d), c: b.roofColor, p: [b.x, y + b.roofH * 0.3, b.z] });
  }
  for (const t of CITY_LAYOUT.trees) {
    if (!showCityTree(t)) continue;
    const s = t.s, y = groundY(t.x, t.z);
    parts.push({ g: box(0.34 * s, 3 * s, 0.34 * s), c: 0x604338, p: [t.x, y + 1.5 * s, t.z] },
      { g: sph(1.65 * s, 5, 3), c: 0x538446, p: [t.x, y + 3.5 * s, t.z] });
  }
  for (const b of RIVER_BRIDGES) {
    const x = b.axis === 'x';
    const deck = new THREE.BoxGeometry(x ? b.span : b.width, 0.76, x ? b.width : b.span, x ? 10 : 1, 1, x ? 1 : 10);
    const positions = deck.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      const dx = positions.getX(i), dz = positions.getZ(i);
      const base = rawTerrainHeight(b.x + dx, b.z + dz);
      const rise = Math.max(0, b.crownY - base) * bridgeProfile(b, x ? dx : dz);
      positions.setY(i, positions.getY(i) + base + rise - 0.18);
    }
    parts.push({ g: deck, p: [b.x, 0, b.z], c: b.style === 'alun' ? 0xad3f29 : 0xbda284 });
  }
  for (const d of RIVER_DOCKS) parts.push({ g: box(d.width, 0.38, d.length), c: 0x985633, p: [d.x, d.deckY - 0.18, d.z] });
  const spans = parts.map(p => ({ x: p.p![0], z: p.p![2], count: p.g.index!.count }));
  const geometry = merge(parts);
  const index = geometry.index!;
  index.setUsage(THREE.DynamicDrawUsage);
  const source = index.array.slice();
  let lastX = Infinity, lastZ = Infinity;
  function select(x: number, z: number): void {
    if ((x - lastX) ** 2 + (z - lastZ) ** 2 < 36) return;
    lastX = x;
    lastZ = z;
    let read = 0, write = 0;
    for (let i = 0; i < spans.length; i++) {
      const span = spans[i];
      if ((x - span.x) ** 2 + (z - span.z) ** 2 < 64 * 64) {
        for (let k = 0; k < span.count; k++) index.array[write++] = source[read + k];
      }
      read += span.count;
    }
    geometry.setDrawRange(0, write);
    index.needsUpdate = true;
  }
  return { geometry, select };
}

export class CityFinish {
  readonly grain = { value: surfaceMap() };
  readonly rain = { value: 0 };
  readonly grade = { value: new THREE.Vector3(1.05, 1.02, 0.96) };
  readonly shadowTint = { value: new THREE.Vector3(0.89, 0.96, 1.07) };
  readonly vibrance = { value: 0.10 };
  readonly sky = { value: new THREE.Color(0x96c5e8) };
  readonly shutter = { value: new THREE.Vector2() };
  readonly windTime = { value: 0 };
  readonly mirror = { value: null as THREE.Texture | null };
  readonly plane = { value: 0 };
  readonly strength = { value: 0 };
  private readonly reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  constructor(ctx: LevelContext) {
    const scene = ctx.scene;
    const reflected = new THREE.Scene();
    const rw = Quality.tier === 'high' ? 384 : 256;
    const rh = Quality.tier === 'high' ? 216 : 144;
    const target = new THREE.WebGLRenderTarget(rw, rh);
    this.mirror.value = target.texture;
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide, vertexColors: true,
      uniforms: { planeY: this.plane },
      vertexShader: `
        uniform float planeY;
        varying vec3 tint;
        void main() {
          vec3 p = position;
          p.y = 2.0 * planeY - p.y;
          tint = color * (0.72 + 0.25 * normal.y + 0.12 * normal.x);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        varying vec3 tint;
        void main() { gl_FragColor = vec4(tint, 1.0); }`,
    });
    const batch = mirrorGeometry();
    const silhouette = new THREE.Mesh(batch.geometry, material);
    silhouette.frustumCulled = false;
    reflected.add(silhouette);
    const cached = new THREE.Matrix4();
    const projected = new THREE.Matrix4();
    let lastY = Infinity;
    const before = scene.onBeforeRender;
    const clear = new THREE.Color();
    scene.onBeforeRender = (renderer, world, camera, geometry, mat, group) => {
      before.call(scene, renderer, world, camera, geometry, mat, group);
      if (world.overrideMaterial) return;
      const p = camera.position;
      const dist = Math.abs(p.x - riverCenterX(p.z));
      const river = dist < 16 && p.z > -155 && p.z < 160;
      const blend = river ? 1 - THREE.MathUtils.smoothstep(dist, 9, 16) : 0;
      const y = river ? riverWaterY(p.z) * blend : 0;
      this.plane.value = y;
      this.strength.value = 0;
      if (Quality.cheapMaterials || (!river && !this.rain.value) || p.y < y + 0.04 || p.y > 18) return;
      const strength = (this.rain.value || blend) * (1 - THREE.MathUtils.smoothstep(p.y, 12, 18));
      // The reflected layer is static. A stationary camera reuses the
      // projection while the water shader keeps animating the ripples.
      projected.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      if (y === lastY && projected.equals(cached)) {
        this.strength.value = strength;
        return;
      }
      batch.select(p.x, p.z);
      const previous = renderer.getRenderTarget();
      const prevAutoClear = renderer.autoClear;
      renderer.getClearColor(clear);
      const alpha = renderer.getClearAlpha();
      try {
        renderer.setRenderTarget(target);
        renderer.autoClear = true;
        renderer.setClearColor(0, 0);
        if (typeof renderer.clear === 'function') renderer.clear();
        renderer.render(reflected, camera);
        cached.copy(projected);
        lastY = y;
        this.strength.value = strength;
      } finally {
        renderer.autoClear = prevAutoClear;
        renderer.setRenderTarget(previous);
        renderer.setClearColor(clear, alpha);
      }
    };
    ctx.onDispose(() => {
      scene.onBeforeRender = before;
      silhouette.geometry.dispose();
      material.dispose();
      target.dispose();
      this.grain.value.dispose();
    });
  }

  setMood(mood: TimeOfDay, rain: boolean, morning = false): void {
    this.rain.value = rain ? 1 : 0;
    this.sky.value.setHex(mood === 'night' ? 0x48669a : mood === 'sunset' ? 0xeb9e7a : morning ? 0xf2cfa8 : 0x76b8f2);
    if (mood === 'sunset') {
      this.shadowTint.value.set(0.78, 0.85, 1.12);
      this.grade.value.set(1.14, 0.98, 0.85);
      this.vibrance.value = rain ? 0.12 : 0.20;
    } else if (mood === 'night') {
      this.shadowTint.value.set(0.80, 0.90, 1.14);
      this.grade.value.set(1.04, 1.02, 0.98);
      this.vibrance.value = 0.14;
    } else if (morning) {
      this.shadowTint.value.set(0.84, 0.92, 1.10);
      this.grade.value.set(1.10, 1.02, 0.90);
      this.vibrance.value = rain ? 0.10 : 0.18;
    } else {
      this.shadowTint.value.set(0.82, 0.92, 1.10);
      this.grade.value.set(1.07, 1.025, 0.95);
      this.vibrance.value = rain ? 0.10 : 0.18;
    }
  }

  update(player: LevelContext['player'], dt = 1 / 60): void {
    this.windTime.value = (this.windTime.value + dt) % 1000;
    const velocity = player.velocity;
    // Only texture detail moves during fast travel. No history buffer or blur on Glen.
    const speed = Math.hypot(velocity.x, velocity.z);
    const amount = this.reduced.matches || Quality.tier === 'low' || !(player.flight.isFlying || player.ride)
      ? 0 : THREE.MathUtils.smoothstep(speed, 4.8, 7);
    this.shutter.value.set(velocity.x, velocity.z).multiplyScalar(amount / 100);
  }
}

// Insert after the city atlas on ground surfaces: organic noise, tire ruts, sand ripples, grass relief, wet puddles & reflections.
export function finishGround(shader: THREE.WebGLProgramParametersWithUniforms, fx: CityFinish): void {
  Object.assign(shader.uniforms, {
    uGrain: fx.grain, uRain: fx.rain, uShutter: fx.shutter, uWindTime: fx.windTime,
    uMirror: fx.mirror, uPlane: fx.plane, uReflection: fx.strength, uWetSky: fx.sky,
  });
  shader.vertexShader = 'varying vec4 vClip;\n' + shader.vertexShader.replace(
    '#include <project_vertex>', '#include <project_vertex>\nvClip = gl_Position;',
  );
  shader.fragmentShader = `
    varying vec4 vClip;
    uniform sampler2D uGrain, uMirror;
    uniform float uRain, uPlane, uReflection, uWindTime;
    uniform vec2 uShutter;
    uniform vec3 uWetSky;
  ` + shader.fragmentShader
    .replace('diffuseColor.rgb *= tx;', `
      // Integrate the albedo over the same short exposure as the normal map.
      // Recover the two atlas axes in world space. This also covers roads
      // rotated 90 degrees without blurring the edges of their painted lines.
      if (dot(uShutter,uShutter) > 0.00001 && (ti == 5 || ti == 6 || ti == 7)) {
        vec2 gx = dFdx(vShadeUv) * ${SHADE_SPAN.toFixed(1)};
        vec2 gy = dFdy(vShadeUv) * ${SHADE_SPAN.toFixed(1)};
        float determinantUV = gx.x * gy.y - gx.y * gy.x;
        vec2 screen = vec2(dot(uShutter, vec2(gy.y,-gy.x)), dot(uShutter, vec2(-gx.y,gx.x)));
        vec2 stepUv = (dFdx(vTuv) * screen.x + dFdy(vTuv) * screen.y) / max(abs(determinantUV), 1e-8);
        float amount = smoothstep(0.24, 0.96, abs(vClip.x / vClip.w)) * (1.0 - smoothstep(8.0, 18.0, vViewPosition.z));
        float level = clamp(lod, 0.0, 2.0);
        vec3 sideA = textureLod(uAtlas, cr.xy + fract(vTuv - stepUv) * cr.zw, level).rgb;
        vec3 sideB = textureLod(uAtlas, cr.xy + fract(vTuv + stepUv) * cr.zw, level).rgb;
        tx = mix(tx, (sideA + sideB) * 0.5, amount * 0.56);
      }
      diffuseColor.rgb *= tx;`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      vec2 ground = (vShadeUv - 0.5) * ${SHADE_SPAN.toFixed(1)};
      vec2 grainUv = ground * 0.34;
      vec2 uvX = dFdx(grainUv), uvY = dFdy(grainUv);
      vec4 grain = texture2D(uGrain, grainUv);
      vec4 macroGrain = texture2D(uGrain, ground * 0.055);
      float closeUp = 1.0 - smoothstep(12.0, 42.0, vViewPosition.z);
      float blur = smoothstep(0.24, 0.96, abs(vClip.x / vClip.w)) * closeUp;
      if (dot(uShutter,uShutter) > 0.00001 && blur > 0.01) {
        vec2 trail = uShutter * 0.32 * blur;
        grain = (grain + textureGrad(uGrain, grainUv - trail, uvX, uvY) + textureGrad(uGrain, grainUv + trail, uvX, uvY)) / 3.0;
      }
      bool asphalt = abs(vTile - 5.0) < 0.1;
      bool stone = abs(vTile - 6.0) < 0.1;
      bool grass = abs(vTile - 7.0) < 0.1;
      bool coastalSand = abs(vTile) < 0.1 && (ground.y > 118.0 || max(abs(ground.x), abs(ground.y)) > 128.0);
      float wet = 0.0;
      vec2 tilt = grain.rg - 0.5;
      if (asphalt || stone) {
        // U spans both lanes. Convert lateral distance to metres using the
        // road's local Jacobian so the two grooves stay the same width.
        vec2 dx = dFdx(ground), dy = dFdy(ground);
        float det = dx.x * dy.y - dx.y * dy.x;
        vec2 axis = vec2(dy.y, -dy.x) * dFdx(vTuv.x) + vec2(-dx.y, dx.x) * dFdy(vTuv.x);
        float scale = max(length(axis), 0.00000001);
        float lane = (abs(vTuv.x - 0.5) - 0.205) * abs(det) / scale;
        float groove = abs(lane) - 0.72 + 0.12 * (grain.a - 0.5);
        float rut = asphalt ? (1.0 - smoothstep(0.03, 0.23, abs(groove))) * closeUp : 0.0;
        wet = uRain * (stone ? 0.38 : 1.0) * smoothstep(0.32, 0.72, grain.a + 0.14 * rut);
        tilt *= 1.0 - wet * 0.92;
        tilt -= axis / scale * sign(det * lane * (vTuv.x - 0.5)) * groove * rut * 4.2;
        // Bold deep slate-charcoal asphalt & crisp warm travertine sidewalks for high road/marking contrast.
        diffuseColor.rgb *= asphalt ? vec3(0.68, 0.71, 0.78) : vec3(0.95, 0.93, 0.88);
        diffuseColor.rgb *= (1.0 - 0.22 * rut) * (1.0 - uRain * 0.07 - 0.24 * wet);
        diffuseColor.rgb *= 0.94 + 0.12 * macroGrain.b;
      } else if (grass) {
        // Bold lush Astro Bot / Mario Odyssey meadow: rich deep emerald troughs + bright sunlit grass crests!
        float gLum0 = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        diffuseColor.rgb = mix(vec3(gLum0), diffuseColor.rgb, 1.18);
        vec3 warmMeadow = vec3(0.98, 1.06, 0.80);
        vec3 lushMeadow = vec3(0.64, 0.94, 0.70);
        diffuseColor.rgb *= mix(lushMeadow, warmMeadow, smoothstep(0.20, 0.78, macroGrain.b));
        diffuseColor.rgb *= 1.0 + (grain.b - 0.5) * closeUp * 0.28;
        tilt *= 1.45;
      } else if (coastalSand) {
        // Warm golden sunlit beach sand ripples + wet specular shoreline band.
        float wave = sin(ground.y * 4.2 + ground.x * 0.65 + macroGrain.a * 4.8);
        tilt = mix(tilt, vec2(0.18 * wave, 0.55 * cos(ground.y * 4.2 + macroGrain.a * 4.8)), 0.66);
        diffuseColor.rgb *= vec3(1.02, 0.96, 0.84);
        diffuseColor.rgb *= 1.0 + (grain.b - 0.5) * closeUp * 0.20 + wave * closeUp * 0.045;
        float shoreWet = smoothstep(0.32, -0.10, vAo.x) * (1.0 - smoothstep(-0.35, -0.65, vAo.x));
        wet = max(wet, shoreWet * 0.88);
        diffuseColor.rgb *= 1.0 - shoreWet * 0.22;
      }
      if (!grass && !coastalSand) {
        diffuseColor.rgb *= 1.0 + (grain.b - 0.5) * closeUp * (asphalt ? 0.64 : 0.44);
      }
    `)
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor + (grain.b - 0.5) * (grass ? 0.14 : 0.40) * closeUp, grass ? 0.84 : 0.26, 0.98);
      roughnessFactor = mix(roughnessFactor, 0.08, wet);
    `)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = normalize(normal + mat3(viewMatrix) * vec3(tilt.x, 0.0, tilt.y) * closeUp * (grass ? 0.46 : coastalSand ? 0.42 : 0.42));
    `)
    .replace('#include <opaque_fragment>', `
      if (wet > 0.01 && uReflection > 0.0) {
        vec2 uvMirror = vClip.xy / vClip.w * 0.5 + 0.5 + tilt * 0.035;
        vec4 reflected = texture2D(uMirror, uvMirror);
        float rim = 1.0 - saturate(dot(normalize(vViewPosition), normal));
        float levelMask = 1.0 - smoothstep(0.34, 0.75, abs(vAo.x - uPlane));
        vec3 puddle = mix(uWetSky, reflected.rgb * 0.66 + uWetSky * 0.14, reflected.a);
        outgoingLight = mix(outgoingLight, puddle * uGrade, uReflection * levelMask * wet * (0.10 + 0.44 * rim * rim));
      }
      #include <opaque_fragment>`);
}

// Organic plaster/stucco grain, tile relief & bold vibrant architectural tones on procedural buildings.
export function finishBuilding(shader: THREE.WebGLProgramParametersWithUniforms, fx: CityFinish): void {
  shader.uniforms.uGrain = fx.grain;
  shader.vertexShader = 'varying vec3 vBldWorld;\n' + shader.vertexShader.replace(
    '#include <begin_vertex>',
    '#include <begin_vertex>\nvBldWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
  );
  shader.fragmentShader = 'uniform sampler2D uGrain;\nvarying vec3 vBldWorld;\n' + shader.fragmentShader
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      vec2 bldUv = vec2(vBldWorld.x + vBldWorld.z, vBldWorld.y * 1.15) * 0.30;
      vec4 bldGrain = texture2D(uGrain, bldUv);
      float bldNear = 1.0 - smoothstep(12.0, 38.0, vViewPosition.z);
      int bTi = int(vTile + 0.5);
      bool bGlass = bTi >= 15 && bTi <= 18;
      if (!bGlass) {
        // Bold rich architectural colors (boosts terracotta, cobalt, red, and cream warmth — never washed out!).
        float bLum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        diffuseColor.rgb = mix(vec3(bLum), diffuseColor.rgb, 1.14);
        diffuseColor.rgb *= 1.0 + (bldGrain.b - 0.5) * bldNear * (bTi == 2 || bTi == 3 ? 0.24 : 0.18);
        roughnessFactor = clamp(roughnessFactor + (bldGrain.b - 0.5) * 0.22 * bldNear, 0.22, 0.96);
      }
    `)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (!bGlass && bldNear > 0.01) {
        vec2 bTilt = (bldGrain.rg - 0.5) * bldNear * (bTi == 2 ? 0.32 : 0.20);
        normal = normalize(normal + mat3(viewMatrix) * vec3(bTilt.x, bTilt.y, bTilt.x * 0.5));
      }
    `);
}

