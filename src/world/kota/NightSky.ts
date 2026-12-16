import * as THREE from 'three';
import { NIGHT, RAIN, SUNSET } from '../../config/sky';

/** Procedural equirect backgrounds for night (moon, stars), sunset (west glow, low sun), and gentle daytime rain. One-off, small, no per-frame cost. */

type V3 = readonly number[];
const W = 1024, H = 512;

/** Direction vector to equirect (u, v) as three.js maps it: u = atan2(z, x)/2pi + 0.5, v = asin(y)/pi + 0.5. */
function uv(d: V3): [number, number] {
  const l = Math.hypot(d[0], d[1], d[2]);
  return [Math.atan2(d[2], d[0]) / (2 * Math.PI) + 0.5, Math.asin(d[1] / l) / Math.PI + 0.5];
}

function make(data: Uint8Array): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, W, H);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

const mix = (a: V3, b: V3, t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const put = (data: Uint8Array, o: number, c: V3) => {
  data[o] = Math.round(255 * Math.min(1, c[0]));
  data[o + 1] = Math.round(255 * Math.min(1, c[1]));
  data[o + 2] = Math.round(255 * Math.min(1, c[2]));
  data[o + 3] = 255;
};
const du = (a: number, b: number) => Math.min(Math.abs(a - b), 1 - Math.abs(a - b));

export function nightBackground(): THREE.DataTexture {
  const data = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    const v = (y + 0.5) / H;
    const t = Math.pow(Math.max(0, Math.sin((v - 0.5) * Math.PI)), 0.6);
    const c = mix(NIGHT.skyHorizon, NIGHT.skyTop, t);
    for (let x = 0; x < W; x++) put(data, (y * W + x) * 4, c);
  }
  // Moon: bright disc with a soft halo.
  const [mu, mv] = uv(NIGHT.sunOffset);
  const mc = new THREE.Color(NIGHT.moonColor);
  const r = NIGHT.moonRadius;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = du((x + 0.5) / W, mu) * 2 * Math.cos((mv - 0.5) * Math.PI), dy = ((y + 0.5) / H - mv); // u spans 2pi, v spans pi
    const d = Math.hypot(dx, dy) / r;
    if (d > 4) continue;
    const o = (y * W + x) * 4;
    const halo = Math.max(0, 1 - d / 4) ** 2 * 0.35;
    const disc = 1 - THREE.MathUtils.smoothstep(d, 0.85, 1.0);
    const k = Math.max(halo, disc);
    data[o] = Math.round(data[o] + (mc.r * 255 - data[o]) * k);
    data[o + 1] = Math.round(data[o + 1] + (mc.g * 255 - data[o + 1]) * k);
    data[o + 2] = Math.round(data[o + 2] + (mc.b * 255 - data[o + 2]) * k);
  }
  return make(data);
}

/** Cozy, bright pastel-blue rainy daytime sky (soft misty clouds — playful, never gloomy dark). */
export function rainDayBackground(): THREE.DataTexture {
  const data = new Uint8Array(W * H * 4);
  const bandY = new Float32Array(W);
  const bandW = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    const a = ((x + 0.5) / W) * 2 * Math.PI;
    bandY[x] = 0.24 + 0.05 * Math.sin(3 * a + 0.4) + 0.022 * Math.sin(7 * a);
    bandW[x] = 0.065 + 0.025 * Math.sin(5 * a) + 0.012 * Math.sin(13 * a);
  }
  const c = [0, 0, 0];
  for (let y = 0; y < H; y++) {
    const v = (y + 0.5) / H;
    const elev = Math.max(0, Math.sin((v - 0.5) * Math.PI));
    const base = mix(RAIN.skyHorizon, RAIN.skyTop, Math.pow(elev, 0.58));
    for (let x = 0; x < W; x++) {
      const puff = THREE.MathUtils.smoothstep(bandW[x] - Math.abs(elev - bandY[x]), -0.02, 0.05);
      // Soft creamy-silver cloud mist overhead so the rainy sky still feels airy and kid-friendly.
      c[0] = THREE.MathUtils.lerp(base[0], 0.83, puff * 0.42);
      c[1] = THREE.MathUtils.lerp(base[1], 0.90, puff * 0.42);
      c[2] = THREE.MathUtils.lerp(base[2], 0.95, puff * 0.42);
      put(data, (y * W + x) * 4, c);
    }
  }
  return make(data);
}

export function sunsetBackground(): THREE.DataTexture {
  const data = new Uint8Array(W * H * 4);
  const [su, sv] = uv(SUNSET.discOffset);
  const warmth = new Float32Array(W);
  // Wispy backlit cloud banks above the skyline. Integer frequencies wrap
  // seamlessly across the western seam. All trigonometry is per column.
  const cloudHeight = new Float32Array(W), cloudWidth = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    const u = (x + 0.5) / W, a = u * 2 * Math.PI;
    warmth[x] = Math.max(0, 1 - du(u, su) / SUNSET.bandWidth);
    cloudHeight[x] = 0.31 + 0.043 * Math.sin(4 * a) + 0.018 * Math.sin(9 * a);
    cloudWidth[x] = Math.max(0, 0.024 + 0.044 * Math.sin(7 * a) + 0.017 * Math.sin(19 * a) + 0.007 * Math.sin(39 * a));
  }
  const c = [0, 0, 0];
  for (let y = 0; y < H; y++) {
    const v = (y + 0.5) / H;
    const elev = Math.max(0, Math.sin((v - 0.5) * Math.PI)); // 0 at horizon, 1 zenith
    const base = mix(SUNSET.skyEast, SUNSET.skyTop, Math.sqrt(elev));
    const low = Math.exp(-elev * 3.5);
    const high = Math.exp(-elev * 1.65);
    const dy = (v - sv) * Math.PI;
    // Bake a broad apricot band, leaving the sun itself to the animated billboard.
    for (let x = 0; x < W; x++) {
      const west = warmth[x];
      // Warm scattering centred on the sun, baked once into the sky texture.
      const dx = (1 - west) * SUNSET.bandWidth * 2 * Math.PI;
      const glow = 0.65 * west * west / (1 + 12 * (dx * dx + dy * dy));
      const height = elev - cloudHeight[x];
      const density = THREE.MathUtils.smoothstep(cloudWidth[x] - Math.abs(height), -0.012, 0.038);
      const lining = THREE.MathUtils.smoothstep(height, -0.045, 0.025);
      for (let i = 0; i < 3; i++) {
        const mid = THREE.MathUtils.lerp(base[i], SUNSET.bandOuter[i], high * west * west);
        const sky = THREE.MathUtils.lerp(mid, SUNSET.bandInner[i], low * west);
        const blush = THREE.MathUtils.lerp(SUNSET.bandInner[i], SUNSET.skyTop[i], lining * 0.68);
        const bank = THREE.MathUtils.lerp(sky, blush, density * 0.62);
        c[i] = THREE.MathUtils.lerp(bank, i === 0 ? 1 : i === 1 ? 0.54 : 0.23, glow);
      }
      put(data, (y * W + x) * 4, c);
    }
  }
  return make(data);
}

/** Crisp night stars as GL points (constant pixel size, centred on the player, hidden behind buildings). Twinkle = one opacity write per frame. */
export class StarField {
  readonly group = new THREE.Group();
  private readonly small: THREE.PointsMaterial;
  private readonly bright: THREE.PointsMaterial;
  private readonly cross: THREE.CanvasTexture;
  private t = 0;

  constructor() {
    let s = 987654;
    const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const make = (n: number, minEl: number) => {
      const pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        // Fewer near the horizon: elevation sine biased toward the zenith.
        const el = Math.asin(minEl + (1 - minEl) * Math.sqrt(rnd())), az = rnd() * Math.PI * 2;
        pos[i * 3] = Math.cos(el) * Math.cos(az) * NIGHT.starRadius;
        pos[i * 3 + 1] = Math.sin(el) * NIGHT.starRadius;
        pos[i * 3 + 2] = Math.cos(el) * Math.sin(az) * NIGHT.starRadius;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      return g;
    };
    const base = { sizeAttenuation: false, fog: false, depthWrite: false, transparent: true, color: 0xffffff } as const;
    this.small = new THREE.PointsMaterial({ ...base, size: NIGHT.starSize });
    // Tiny sparkle cross for the bright ones.
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g2 = c.getContext('2d');
    if (g2) {
      g2.fillStyle = '#fff';
      g2.fillRect(15, 4, 2, 24);
      g2.fillRect(4, 15, 24, 2);
      g2.fillRect(13, 13, 6, 6);
    }
    this.cross = new THREE.CanvasTexture(c);
    this.bright = new THREE.PointsMaterial({ ...base, size: NIGHT.starBrightSize, map: this.cross });
    const sp = new THREE.Points(make(NIGHT.stars, 0.08), this.small);
    const bp = new THREE.Points(make(NIGHT.brightStars, 0.25), this.bright);
    for (const o of [sp, bp]) { o.frustumCulled = false; o.renderOrder = -1; this.group.add(o); }
  }

  update(dt: number, x: number, z: number): void {
    this.group.position.set(x, 0, z);
    this.t += dt;
    this.bright.opacity = 0.75 + 0.25 * Math.sin(this.t * 2.3);
    this.small.opacity = 0.85 + 0.15 * Math.sin(this.t * 1.1 + 1.3);
  }

  dispose(): void {
    for (const o of this.group.children) (o as THREE.Points).geometry.dispose();
    this.small.dispose(); this.bright.dispose(); this.cross.dispose();
  }
}
