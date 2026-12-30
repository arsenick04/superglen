import * as THREE from 'three';
import { Quality } from '../../core/Quality';
import { DAY, MORNING, NIGHT, SUNSET } from '../../config/sky';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';

/**
 * L18 sky and image-based light for the city: Poly Haven "Kloofendal 48d Partly Cloudy (Pure Sky)" (CC0, scripts/env-kenney.mjs).
 * The 1k HDR becomes a PMREM environment (soft sky light and reflections on every MeshStandardMaterial). A clean blue gradient
 * with sparse white clouds supplies the visible sky. Loaded at boot next to Rapier so the city is built and its shaders warmed up WITH the
 * environment (a late environment would recompile every material in the middle of play). If it fails the level keeps its flat sky
 * colour and hemisphere light. The sun in the picture stands at about (0.57, 0.73, 0.36): the city's sun comes from the same side.
 */
let hdr: THREE.DataTexture | null = null;
let env: THREE.Texture | null = null;
let photoSky: THREE.Texture | null = null;
let back: THREE.Texture | null = null;
let cityBack: THREE.Texture | null = null;
let loading: Promise<void> | null = null;
let R: THREE.WebGLRenderer | null = null;

/** Boot: download HDRI environment + 4K photorealistic sky dome in parallel. Resolves (never rejects) when done, failed or after `timeoutMs`. */
export function preloadSky(timeoutMs = 12000): Promise<void> {
  if (Quality.cheapMaterials) return Promise.resolve(); // TV ringan: no environment picture
  loading ??= new Promise<void>((resolve) => {
    const base = import.meta.env.BASE_URL;
    const timer = setTimeout(resolve, timeoutMs);
    const loadHdr = new HDRLoader().loadAsync(`${base}env/sky/sky_1k.hdr`)
      .then((h) => {
        h.mapping = THREE.EquirectangularReflectionMapping;
        hdr = h;
      })
      .catch(() => undefined);
    const loadPhoto = new THREE.TextureLoader().loadAsync(`${base}env/sky/sky_4k.webp`)
      .then((t) => {
        t.mapping = THREE.EquirectangularReflectionMapping;
        t.colorSpace = THREE.SRGBColorSpace;
        t.magFilter = THREE.LinearFilter;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.generateMipmaps = true;
        photoSky = t;
      })
      .catch(() => undefined);
    Promise.allSettled([loadHdr, loadPhoto]).finally(() => {
      clearTimeout(timer);
      resolve();
    });
  });
  return loading;
}

/** Storybook daytime sky: vivid azure zenith (#248FEB), bright sky blue mid-band (#45B8F2), clean blue horizon (#8AD9F5), and sparse sculpted cream clouds. */
function blueBackground(city: boolean): THREE.Texture {
  const cached = city ? cityBack : back;
  if (cached) return cached;
  const w = 1024, h = 512;
  const data = new Uint8Array(w * h * 4);
  const sun = city ? new THREE.Vector3(...DAY.sunOffset) : new THREE.Vector3(0.57, 0.73, 0.36);
  const { x: sx, y: sy, z: sz } = sun.normalize();

  // Sparse, well-spaced painted distant puffs so 75-80% of the sky stays crisp vivid blue (3D clouds in SkyClouds.ts add main fluffy depth).
  const clouds: [number, number, number, number][] = [
    // [u, v, scale, heightStretch]
    [0.06, 0.625, 0.92, 0.88],
    [0.24, 0.665, 0.86, 0.85],
    [0.43, 0.618, 0.96, 0.90],
    [0.61, 0.680, 0.84, 0.84],
    [0.77, 0.628, 0.90, 0.88],
    [0.92, 0.695, 0.80, 0.82],
  ];
  const puffs: [number, number, number][] = [
    [-0.038, -0.006, 0.022],
    [-0.018, 0.008, 0.029],
    [0.002, 0.017, 0.034],
    [0.022, 0.010, 0.028],
    [0.039, -0.004, 0.021],
  ];

  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    // Equirectangular: v=1 top (+Y), v=0.5 horizon, v=0 nadir (-Y).
    const phi = (v - 0.5) * Math.PI;
    const cosPhi = Math.cos(phi);
    const dy = Math.sin(phi);
    const elevation = Math.max(0, dy);
    const t = Math.pow(elevation, city ? 0.54 : 0.52);
    const horizonGlow = Math.pow(1 - elevation, city ? 6.8 : 4.2);
    // Vivid storybook blue sky: #248FEB zenith -> #45B8F2 mid-sky -> clean bright sky-blue #8AD9F5 horizon (never milky white!).
    const red = city ? 0.41 - 0.27 * t + horizonGlow * 0.11 : 0.39 - 0.25 * t + horizonGlow * 0.13;
    const green = city ? 0.78 - 0.22 * t + horizonGlow * 0.06 : 0.78 - 0.22 * t + horizonGlow * 0.07;
    const blue = city ? 0.95 - 0.03 * t + horizonGlow * 0.01 : 0.95 - 0.04 * t + horizonGlow * 0.02;
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w;
      const theta = (u - 0.5) * Math.PI * 2;
      const dx = cosPhi * Math.cos(theta);
      const dz = cosPhi * Math.sin(theta);
      const sunDot = Math.max(0, dx * sx + dy * sy + dz * sz);
      // Only the city has an animated sun. Other levels keep their baked disc.
      const sunHalo = Math.pow(sunDot, 11) * 0.22 + Math.pow(sunDot, 72) * (city ? 0.30 : 0.48);
      const disc = city ? 0 : THREE.MathUtils.smoothstep(sunDot, 0.9965, 0.9992);
      let r = Math.min(1, red + sunHalo * 0.56 + disc * 0.65);
      let g = Math.min(1, green + sunHalo * 0.42 + disc * 0.6);
      let b = Math.min(1, blue + sunHalo * 0.12 + disc * 0.35);

      // Sculpted clay-storybook cumulus clouds (#FFF9EB sunlit cream tops + soft sky-blue undersides).
      let cloud = 0;
      let shade = 0.55;
      if (v > 0.53 && v < 0.85) {
        for (const [cu, cv, sc, hs] of clouds) {
          let du = u - cu;
          if (du > 0.5) du -= 1;
          else if (du < -0.5) du += 1;
          if (Math.abs(du) > 0.095 * sc) continue;
          if (Math.abs(v - cv) > 0.075 * sc * hs) continue;
          for (const [px, py, rad] of puffs) {
            const rx = rad * sc;
            const ry = rad * sc * 0.62 * hs;
            const qx = (du - px * sc) / rx;
            const qy = (v - cv - py * sc * hs) / ry;
            const q = qx * qx + qy * qy;
            const cVal = 1 - THREE.MathUtils.smoothstep(q, 0.44, 1.12);
            if (cVal > cloud) {
              cloud = cVal;
              // Crisp creamy sunlit dome on top, soft pastel-blue shadow underneath.
              shade = THREE.MathUtils.clamp(0.46 + qy * 0.56, 0.08, 1.0);
            }
          }
        }
      }
      if (cloud > 0.001) {
        const cAlpha = cloud * 0.94;
        const cr = THREE.MathUtils.lerp(0.80, 1.00, shade);
        const cg = THREE.MathUtils.lerp(0.90, 0.98, shade);
        const cb = THREE.MathUtils.lerp(0.97, 0.93, shade);
        r = THREE.MathUtils.lerp(r, cr, cAlpha);
        g = THREE.MathUtils.lerp(g, cg, cAlpha);
        b = THREE.MathUtils.lerp(b, cb, cAlpha);
      }

      const o = (y * w + x) * 4;
      data[o] = Math.round(255 * Math.min(1, Math.max(0, r)));
      data[o + 1] = Math.round(255 * Math.min(1, Math.max(0, g)));
      data[o + 2] = Math.round(255 * Math.min(1, Math.max(0, b)));
      data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  if (city) cityBack = tex;
  else back = tex;
  return tex;
}

/** Called once by Game: the renderer that makes the PMREM. */
export function setSkyRenderer(r: THREE.WebGLRenderer): void {
  R = r;
}

/** True once the real 4K photorealistic sky dome (sky_4k.webp) is ready. */
export function hasPhotoSky(): boolean {
  return photoSky !== null;
}

/** Apply to a scene (synchronous: the pictures were preloaded at boot). `onApplied` lets the level tone its other lights down. */
export function applySky(scene: THREE.Scene, onApplied: () => void): void {
  if (Quality.cheapMaterials) {
    scene.background = new THREE.Color(0x5ab8ff); // simple sky: a vivid blue colour, no environment map (PMREM); the lights keep their full strength
    return;
  }
  if (photoSky) {
    scene.background = photoSky;
    scene.backgroundIntensity = 1.04;
  } else {
    scene.background = blueBackground(scene.userData.cityDaylight === true);
    scene.backgroundIntensity = 1;
  }
  if (!env && hdr && R) {
    const pm = new THREE.PMREMGenerator(R);
    env = pm.fromEquirectangular(hdr).texture;
    morningEnv = makeSkyProbe(pm, {
      sun: MORNING.sunOffset,
      sunNear: 0xffd594,
      sunFar: 0xbce6ff,
      zenith: 0x3b9ae8,
      earth: 0xc29b7d,
      haloPow: 18,
      haloGain: 2.6,
      discPow: 640,
      discGain: 15.0,
      glowRGB: [1.0, 0.72, 0.34],
    });
    evening = makeSkyProbe(pm, {
      sun: SUNSET.discOffset,
      sunNear: 0xff9a53,
      sunFar: 0xf4adc6,
      zenith: 0x5969bc,
      earth: 0x885743,
      haloPow: 24,
      haloGain: 4.0,
      discPow: 820,
      discGain: 22.0,
      glowRGB: [1.0, 0.44, 0.12],
    });
    nightEnv = makeSkyProbe(pm, {
      sun: NIGHT.sunOffset,
      sunNear: 0x9ec4ff,
      sunFar: 0x263c73,
      zenith: 0x101d45,
      earth: 0x6b4528, // warm golden lantern bounce from the city below
      haloPow: 16,
      haloGain: 1.4,
      discPow: 420,
      discGain: 7.5,
      glowRGB: [0.76, 0.88, 1.0],
    });
    pm.dispose();
    hdr.dispose();
    hdr = null;
  }
  if (!env) return;
  scene.environment = env;
  scene.environmentIntensity = 0.52;
  onApplied();
}

// Procedural linear HDRI probes for morning, sunset, and moonlit lantern night (radiance > 1 around sun/moon).
let morningEnv: THREE.Texture | null = null;
let evening: THREE.Texture | null = null;
let nightEnv: THREE.Texture | null = null;

interface SkyProbeSpec {
  sun: readonly [number, number, number];
  sunNear: number;
  sunFar: number;
  zenith: number;
  earth: number;
  haloPow: number;
  haloGain: number;
  discPow: number;
  discGain: number;
  glowRGB: readonly [number, number, number];
}

function makeSkyProbe(pm: THREE.PMREMGenerator, spec: SkyProbeSpec): THREE.Texture {
  const w = 256, h = 128;
  const data = new Uint16Array(w * h * 4);
  const color = new THREE.Color();
  const near = new THREE.Color(spec.sunNear);
  const far = new THREE.Color(spec.sunFar);
  const zenith = new THREE.Color(spec.zenith);
  const earth = new THREE.Color(spec.earth);
  const sun = new THREE.Vector3(...spec.sun).normalize();
  const half = THREE.DataUtils.toHalfFloat;
  const [gr, gg, gb] = spec.glowRGB;
  for (let j = 0; j < h; j++) {
    const lat = Math.PI * ((j + 0.5) / h - 0.5);
    const y = Math.sin(lat);
    for (let i = 0; i < w; i++) {
      const lon = Math.PI * 2 * ((i + 0.5) / w - 0.5);
      const x = Math.cos(lon) * Math.cos(lat), z = Math.sin(lon) * Math.cos(lat);
      const dot = Math.max(0, sun.x * x + sun.y * y + sun.z * z);
      const glow = spec.haloGain * dot ** spec.haloPow + spec.discGain * dot ** spec.discPow;
      color.copy(far).lerp(near, dot).lerp(zenith, Math.sqrt(Math.max(0, y))).lerp(earth, Math.min(1, -Math.min(y, 0) * 6.5));
      const k = (j * w + i) * 4;
      data[k] = half(color.r + glow * gr);
      data[k + 1] = half(color.g + glow * gg);
      data[k + 2] = half(color.b + glow * gb);
      data[k + 3] = half(1);
    }
  }
  const source = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  source.mapping = THREE.EquirectangularReflectionMapping;
  source.needsUpdate = true;
  const texture = pm.fromEquirectangular(source).texture;
  source.dispose();
  return texture;
}

export function setCityEnvironment(scene: THREE.Scene, mood: string, morning = false): void {
  if (!env || Quality.cheapMaterials) return;
  if (mood === 'sunset') scene.environment = evening ?? env;
  else if (mood === 'night') scene.environment = nightEnv ?? env;
  else if (morning) scene.environment = morningEnv ?? env;
  else scene.environment = env;
}
