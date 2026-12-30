/** City lighting (bold semi-realistic PBR — Astro Bot / Mario Odyssey punch). Offsets point towards the visible sun or moon. */
export const DAY = {
  sunOffset: [38, 34, 23] as const,
  fog: 0x8cc8f2, near: 62, far: 320,
  hemiSky: 0x6cb4ff, hemiGround: 0x6e604e, hemiIntensity: 0.44,
  envIntensity: 0.78,
  lightColor: 0xfff2d6, lightIntensity: 2.85,
  shadowIntensity: 0.97,
};

// Crisp golden-hour morning light with bold contrast and warm directional bounce.
export const MORNING = {
  sunOffset: [46, 24, 18] as const,
  fog: 0xdcc0a4, near: 55, far: 290,
  hemiSky: 0x84bcf5, hemiGround: 0x7c6650, hemiIntensity: 0.48,
  envIntensity: 0.75,
  lightColor: 0xffd28e, lightIntensity: 2.75,
  shadowIntensity: 0.95,
};

export const NIGHT = {
  // Deep cobalt moonlit night with punchy moonlight highlights & warm glowing lantern pools.
  skyTop: [0.05, 0.10, 0.28], skyHorizon: [0.20, 0.34, 0.60],
  fog: 0x203560, near: 42, far: 240,
  hemiSky: 0x5c80c4, hemiGround: 0x33405c, hemiIntensity: 0.54,
  envIntensity: 0.62,
  moonColor: 0xd8ecff, moonIntensity: 1.55,
  sunOffset: [-26, 38, -34] as const, // light direction and moon position (same vector)
  moonRadius: 0.045, // radians-ish in texture u/v units
  stars: 320, brightStars: 22, starSize: 1.6, starBrightSize: 9, starRadius: 160, // size in screen px (constant)
  lampColor: 0xffcb6e, lampIntensity: 3.1, lampDistance: 20, // warm pool that follows the player
  shadowIntensity: 0.76,
};

export const SUNSET = {
  // Rich golden-orange western sun vs deep royal twilight-indigo shadows.
  sunOffset: [-58, 14, 6] as const,
  discOffset: [-58, 2.4, 6] as const,
  setSeconds: 90,
  skyTop: [0.14, 0.22, 0.58], skyEast: [0.88, 0.54, 0.62],
  bandInner: [1.0, 0.76, 0.38], bandOuter: [0.98, 0.42, 0.36],
  bandWidth: 0.38,
  fog: 0xd99582, near: 46, far: 270,
  hemiSky: 0x6f84cf, hemiGround: 0x6e4a38, hemiIntensity: 0.44,
  envIntensity: 0.72,
  lightColor: 0xff9238, lightIntensity: 3.35,
  shadowIntensity: 0.96,
};

/** Crisp sunlit tropical shower ("Gerimis"): rich moody sky, vivid mirror puddles, strong contrast. */
export const RAIN = {
  skyTop: [0.32, 0.48, 0.68], skyHorizon: [0.58, 0.71, 0.82],
  dayFog: 0x7fa0ba,
  sunsetFog: 0xb08078,
  nightFog: 0x1e3054,
  dayHemiSky: 0x82a4c4, dayHemiGround: 0x545d66,
  dayLightColor: 0xd4e8f8,
  sunScale: 0.48,
  hemiScale: 1.12,
  envScale: 0.98,
  fogNearScale: 0.64,
  fogFarScale: 0.70,
  shadowIntensity: 0.46,
};
