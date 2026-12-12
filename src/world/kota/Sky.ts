import * as THREE from 'three';
import { Quality } from '../../core/Quality';
import { DAY } from '../../config/sky';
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
let back: THREE.Texture | null = null;
let cityBack: THREE.Texture | null = null;
let loading: Promise<void> | null = null;
let R: THREE.WebGLRenderer | null = null;

/** Boot: download both pictures (no renderer needed yet). Resolves (never rejects) when done, failed or after `timeoutMs`. */
export function preloadSky(timeoutMs = 12000): Promise<void> {
  if (Quality.cheapMaterials) return Promise.resolve(); // TV ringan: no environment picture
  loading ??= new Promise<void>((resolve) => {
    const base = import.meta.env.BASE_URL;
    const timer = setTimeout(resolve, timeoutMs);
    new HDRLoader().loadAsync(`${base}env/sky/sky_1k.hdr`)
      .then((h) => {
        h.mapping = THREE.EquirectangularReflectionMapping;
        hdr = h;
      })
      .catch(() => undefined)
      .finally(() => {
        clearTimeout(timer);
        resolve();
      });
  });
  return loading;
}

/** A vibrant Nintendo-style procedural equirectangular sky: azure zenith, luminous horizon, warm sun halo, and shaded cumulus clouds. */
function blueBackground(city: boolean): THREE.Texture {
  const cached = city ? cityBack : back;
  if (cached) return cached;
  const w = 1024, h = 512;
  const data = new Uint8Array(w * h * 4);
  const sun = city ? new THREE.Vector3(...DAY.sunOffset) : new THREE.Vector3(0.57, 0.73, 0.36);
  const { x: sx, y: sy, z: sz } = sun.normalize();
  const clouds: [number, number, number][] = [
    [0.08, 0.67, 1.05],
    [0.24, 0.74, 0.85],
    [0.41, 0.69, 1.15],
    [0.58, 0.76, 0.9],
    [0.74, 0.68, 1.1],
    [0.90, 0.73, 0.92],
  ];
  const puffs: [number, number, number][] = [
    [-0.032, -0.004, 0.024],
    [-0.014, 0.008, 0.029],
    [0.008, 0.014, 0.034],
    [0.029, 0.005, 0.026],
    [0.044, -0.004, 0.020],
  ];
  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    // Equirectangular: v=1 top (+Y), v=0.5 horizon, v=0 nadir (-Y).
    const phi = (v - 0.5) * Math.PI;
    const cosPhi = Math.cos(phi);
    const dy = Math.sin(phi);
    const elevation = Math.max(0, dy);
    const t = Math.pow(elevation, city ? 0.65 : 0.52);
    const horizonGlow = Math.pow(1 - elevation, city ? 6 : 3.2);
    const red = city ? 0.35 - 0.27 * t + horizonGlow * 0.36 : 0.32 - 0.27 * t + horizonGlow * 0.08;
    const green = city ? 0.79 - 0.40 * t + horizonGlow * 0.09 : 0.74 - 0.38 * t + horizonGlow * 0.04;
    const blue = city ? 0.98 - 0.12 * t : 0.99 - 0.09 * t;
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w;
      const theta = (u - 0.5) * Math.PI * 2;
      const dx = cosPhi * Math.cos(theta);
      const dz = cosPhi * Math.sin(theta);
      const sunDot = Math.max(0, dx * sx + dy * sy + dz * sz);
      // Only the city has an animated sun. Other levels keep their baked disc.
      const sunHalo = Math.pow(sunDot, 10) * 0.34 + Math.pow(sunDot, 90) * (city ? 0.4 : 0.55);
      const disc = city ? 0 : THREE.MathUtils.smoothstep(sunDot, 0.9965, 0.9992);
      let r = Math.min(1, red + sunHalo * 0.65 + disc * 0.65);
      let g = Math.min(1, green + sunHalo * 0.48 + disc * 0.6);
      let b = Math.min(1, blue + sunHalo * 0.12 + disc * 0.35);

      // Painterly shaded cumulus clouds (sunlit warm-white tops + soft periwinkle undersides).
      let cloud = 0;
      let shade = 0.5;
      if (v > 0.53 && v < 0.92) {
        for (const [cu, cv, sc] of clouds) {
          let du = u - cu;
          if (du > 0.5) du -= 1;
          else if (du < -0.5) du += 1;
          if (Math.abs(du) > 0.12 * sc) continue;
          for (const [px, py, rad] of puffs) {
            const rx = rad * sc;
            const ry = rad * sc * 0.52;
            const qx = (du - px * sc) / rx;
            const qy = (v - cv - py * sc) / ry;
            const q = qx * qx + qy * qy;
            const cVal = 1 - THREE.MathUtils.smoothstep(q, 0.52, 1.38);
            if (cVal > cloud) {
              cloud = cVal;
              // Top of each puff catches warm sunlight; bottom gets soft sky shadow.
              shade = THREE.MathUtils.clamp(0.55 + qy * 0.45, 0.1, 1.0);
            }
          }
        }
      }
      if (cloud > 0.001) {
        const cAlpha = cloud * 0.93;
        const cr = THREE.MathUtils.lerp(0.81, 1.00, shade);
        const cg = THREE.MathUtils.lerp(0.89, 0.99, shade);
        const cb = THREE.MathUtils.lerp(0.98, 0.96, shade);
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

/** Apply to a scene (synchronous: the pictures were preloaded at boot). `onApplied` lets the level tone its other lights down. */
export function applySky(scene: THREE.Scene, onApplied: () => void): void {
  if (Quality.cheapMaterials) {
    scene.background = new THREE.Color(0x5ab8ff); // simple sky: a vivid blue colour, no environment map (PMREM); the lights keep their full strength
    return;
  }
  scene.background = blueBackground(scene.userData.cityDaylight === true);
  scene.backgroundIntensity = 1;
  if (!env && hdr && R) {
    const pm = new THREE.PMREMGenerator(R);
    env = pm.fromEquirectangular(hdr).texture;
    pm.dispose();
    hdr.dispose();
    hdr = null;
  }
  if (!env) return;
  scene.environment = env;
  scene.environmentIntensity = 0.52;
  onApplied();
}
