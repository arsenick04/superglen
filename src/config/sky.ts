/** City lighting. Offsets point towards the visible sun or moon. */
export const DAY = {
  sunOffset: [38, 34, 23] as const,
  fog: 0xb6dff7, near: 10, far: 274,
  hemiSky: 0xc2dfff, hemiGround: 0xf2c8ac, hemiIntensity: 0.88,
  lightColor: 0xffebcc, lightIntensity: 2.62,
};

export const NIGHT = {
  // Readable moonlit blue (not navy-black): bright ambient so a child can see the street.
  skyTop: [0.07, 0.12, 0.30], skyHorizon: [0.30, 0.42, 0.68],
  fog: 0x3d5584,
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
  sunOffset: [-58, 14, 6] as const,
  skyTop: [0.18, 0.25, 0.60], skyEast: [0.94, 0.64, 0.69],
  bandInner: [1.0, 0.80, 0.47], bandOuter: [1.0, 0.50, 0.49],
  bandWidth: 0.38,
  fog: 0xe4a3a0, near: 6, far: 252,
  hemiSky: 0xbabaff, hemiGround: 0xf39b78, hemiIntensity: 0.9,
  envIntensity: 0.29,
  lightColor: 0xffaa61, lightIntensity: 3.15,
};
