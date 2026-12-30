/** City lighting (semi-realistic modern PBR). Offsets point towards the visible sun or moon. */
export const DAY = {
  sunOffset: [38, 34, 23] as const,
  fog: 0xbcd8ee, near: 36, far: 250,
  hemiSky: 0x8eb8eb, hemiGround: 0x766c5c, hemiIntensity: 0.46,
  envIntensity: 0.68,
  lightColor: 0xfff0d6, lightIntensity: 2.55,
  shadowIntensity: 0.96,
};

// Crisp golden-hour morning light with long sculpted shadows and warm bounce.
export const MORNING = {
  sunOffset: [46, 24, 18] as const,
  fog: 0xdccbb8, near: 32, far: 230,
  hemiSky: 0x9ec4eb, hemiGround: 0x84705d, hemiIntensity: 0.50,
  envIntensity: 0.66,
  lightColor: 0xffd59c, lightIntensity: 2.45,
  shadowIntensity: 0.94,
};

export const NIGHT = {
  // Deep moonlit twilight-blue with crisp moonlight highlights & warm lantern pools.
  skyTop: [0.06, 0.11, 0.28], skyHorizon: [0.22, 0.34, 0.58],
  fog: 0x263a62, near: 28, far: 200,
  hemiSky: 0x6280b8, hemiGround: 0x384560, hemiIntensity: 0.56,
  envIntensity: 0.56,
  moonColor: 0xd8e8ff, moonIntensity: 1.45,
  sunOffset: [-26, 38, -34] as const, // light direction and moon position (same vector)
  moonRadius: 0.045, // radians-ish in texture u/v units
  stars: 320, brightStars: 22, starSize: 1.6, starBrightSize: 9, starRadius: 160, // size in screen px (constant)
  lampColor: 0xffcd7a, lampIntensity: 2.85, lampDistance: 19, // warm pool that follows the player
  shadowIntensity: 0.74,
};

export const SUNSET = {
  // Sun and warm band sit in the WEST (-x). East (+x) is cool twilight-blue.
  // Keep the shadow light above grazing incidence while the visible disc sets.
  sunOffset: [-58, 14, 6] as const,
  discOffset: [-58, 2.4, 6] as const,
  setSeconds: 90,
  skyTop: [0.16, 0.24, 0.56], skyEast: [0.86, 0.58, 0.64],
  bandInner: [1.0, 0.78, 0.44], bandOuter: [0.96, 0.46, 0.42],
  bandWidth: 0.38,
  fog: 0xdca593, near: 28, far: 215,
  hemiSky: 0x7c8ec9, hemiGround: 0x735240, hemiIntensity: 0.46,
  envIntensity: 0.65,
  lightColor: 0xff9b48, lightIntensity: 3.05,
  shadowIntensity: 0.94,
};

/** Realistic sunlit tropical shower ("Gerimis"): cool misty sky, strong wet reflections, crisp contrast. */
export const RAIN = {
  skyTop: [0.38, 0.52, 0.68], skyHorizon: [0.64, 0.74, 0.82],
  dayFog: 0x90a8ba,
  sunsetFog: 0xb88b82,
  nightFog: 0x223354,
  dayHemiSky: 0x8fa8be, dayHemiGround: 0x5c6368,
  dayLightColor: 0xd4e4f2,
  sunScale: 0.46,
  hemiScale: 1.15,
  envScale: 0.95,
  fogNearScale: 0.68,
  fogFarScale: 0.72,
  shadowIntensity: 0.44,
};
