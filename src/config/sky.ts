/** City lighting. Offsets point towards the visible sun or moon. */
export const DAY = {
  sunOffset: [38, 34, 23] as const,
  fog: 0x8ad1f2, near: 24, far: 174,
  hemiSky: 0x7fd2f7, hemiGround: 0xe8c4ad, hemiIntensity: 0.96,
  lightColor: 0xffe8c6, lightIntensity: 2.55,
};

// Warm sunlight over a cooler, misty street after sleeping at home.
export const MORNING = {
  fog: 0xffe4cf, near: 5, far: 114,
  hemiSky: 0xbadfff, hemiGround: 0xeabab0, hemiIntensity: 1.04,
  lightColor: 0xffcc8f, lightIntensity: 2.42,
  envIntensity: 0.36,
};

export const NIGHT = {
  // Readable moonlit blue (not navy-black): bright ambient so a child can see the street.
  skyTop: [0.07, 0.12, 0.30], skyHorizon: [0.30, 0.42, 0.68],
  fog: 0x405988, near: 10, far: 147,
  hemiSky: 0xa9c2f0, hemiGround: 0x6f86a8, hemiIntensity: 1.05,
  envIntensity: 0.28,
  moonColor: 0xf2f6ff, moonIntensity: 1.05,
  sunOffset: [-26, 38, -34] as const, // light direction and moon position (same vector)
  moonRadius: 0.045, // radians-ish in texture u/v units
  stars: 320, brightStars: 22, starSize: 1.6, starBrightSize: 9, starRadius: 160, // size in screen px (constant)
  lampColor: 0xffc878, lampIntensity: 2.2, lampDistance: 15, // warm pool that follows the player
};

export const SUNSET = {
  // Sun and warm band sit in the WEST (-x). East (+x) is purple-blue.
  // Keep the shadow light above grazing incidence while the visible disc sets.
  sunOffset: [-58, 14, 6] as const,
  discOffset: [-58, 2.4, 6] as const,
  setSeconds: 90,
  skyTop: [0.18, 0.25, 0.60], skyEast: [0.94, 0.64, 0.69],
  bandInner: [1.0, 0.80, 0.47], bandOuter: [1.0, 0.50, 0.49],
  bandWidth: 0.38,
  fog: 0xffb59d, near: 7, far: 124,
  hemiSky: 0xb3bcff, hemiGround: 0xe79885, hemiIntensity: 1.02,
  envIntensity: 0.29,
  lightColor: 0xffb55c, lightIntensity: 3.32,
};
