/** City lighting. Offsets point towards the visible sun or moon. */
export const DAY = {
  sunOffset: [38, 34, 23] as const,
  fog: 0x88d2f4, near: 26, far: 178,
  hemiSky: 0x82d4f8, hemiGround: 0xeac7ae, hemiIntensity: 0.98,
  envIntensity: 0.44,
  lightColor: 0xffeac9, lightIntensity: 2.58,
  shadowIntensity: 0.78,
};

// Warm golden-peach sunlight over a fresh morning street after sleeping at home.
export const MORNING = {
  sunOffset: [46, 24, 18] as const,
  fog: 0xffe4cf, near: 16, far: 146,
  hemiSky: 0xbbe0ff, hemiGround: 0xebbfb0, hemiIntensity: 1.02,
  lightColor: 0xffd196, lightIntensity: 2.48,
  envIntensity: 0.40,
  shadowIntensity: 0.72,
};

export const NIGHT = {
  // Readable moonlit blue (not navy-black): cozy lantern-lit ambient so a child can see the street clearly.
  skyTop: [0.08, 0.14, 0.34], skyHorizon: [0.30, 0.43, 0.70],
  fog: 0x3b5486, near: 16, far: 152,
  hemiSky: 0xadc6f4, hemiGround: 0x6c82aa, hemiIntensity: 1.08,
  envIntensity: 0.31,
  moonColor: 0xedf4ff, moonIntensity: 1.12,
  sunOffset: [-26, 38, -34] as const, // light direction and moon position (same vector)
  moonRadius: 0.045, // radians-ish in texture u/v units
  stars: 320, brightStars: 22, starSize: 1.6, starBrightSize: 9, starRadius: 160, // size in screen px (constant)
  lampColor: 0xffcd7a, lampIntensity: 2.65, lampDistance: 18, // warm pool that follows the player
  shadowIntensity: 0.48,
};

export const SUNSET = {
  // Sun and warm band sit in the WEST (-x). East (+x) is lavender-blue.
  // Keep the shadow light above grazing incidence while the visible disc sets.
  sunOffset: [-58, 14, 6] as const,
  discOffset: [-58, 2.4, 6] as const,
  setSeconds: 90,
  skyTop: [0.19, 0.27, 0.62], skyEast: [0.95, 0.66, 0.71],
  bandInner: [1.0, 0.82, 0.49], bandOuter: [1.0, 0.52, 0.49],
  bandWidth: 0.40,
  fog: 0xffb898, near: 16, far: 148,
  hemiSky: 0xb7c2ff, hemiGround: 0xec9e84, hemiIntensity: 1.04,
  envIntensity: 0.34,
  lightColor: 0xffb259, lightIntensity: 3.18,
  shadowIntensity: 0.72,
};

/** Gentle kid-friendly tropical shower ("Gerimis Cerah"): bright pastel mist, never dark or scary. */
export const RAIN = {
  skyTop: [0.46, 0.67, 0.84], skyHorizon: [0.73, 0.85, 0.92],
  dayFog: 0xa4c9df,
  sunsetFog: 0xd9a89c,
  nightFog: 0x354b75,
  dayHemiSky: 0xa6cceb, dayHemiGround: 0xc2b9ae,
  dayLightColor: 0xdcebf7,
  sunScale: 0.56,
  hemiScale: 1.12,
  envScale: 0.86,
  fogNearScale: 0.72,
  fogFarScale: 0.78,
  shadowIntensity: 0.34,
};
