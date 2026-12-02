/**
 * Atraksi Superglen & Lumba-Lumba (Chapter 13): all numbers of the show in one place.
 *
 * The course is a circle of radius `radius` around the show lagoon. Superglen swims clockwise at a constant speed with two dolphins; the
 * path position is the arc length `s` (m). Every segment is: underwater rings, a short "ramp" where the swimmers are guided down and
 * lined up, then a leap through a big hoop in the air. The four hoops sit 90 degrees apart (a gap of three quarters of a lap).
 */
export const DolphinShow = {
  radius: 30,
  speed: 8.2,
  /** Where the path starts on the circle (rad). */
  startAngle: Math.PI / 2,
  gravity: 22,
  leapVy: 16.65,
  /** Depth the leap starts from, apex height of the player's arc. */
  leapY0: -2.2,
  apexY: 4.1,
  /** Hoop centre height and radius (the last one is the big star ring). */
  hoopY: 3.95,
  hoopRadius: 2.9,
  finaleRadius: 3.5,
  /** Swimming limits (depth below the surface, lateral offset from the path, m). */
  depthMin: -3.2,
  depthMax: -0.8,
  lateralMax: 3.4,
  /** Rings: drawn radius, hit radius (generous), spacing along the path (m). */
  ringRadius: 1.6,
  ringHit: 1.95,
  ringSpacing: 15,
  /** Dolphins swim this far to each side of Superglen. */
  dolphinSide: 1.9,
  /** Ramp guidance starts this far before the launch point (m). */
  rampLength: 14,
  /** A press of the jump button counts as a trick from this far before the ramp until just after the apex (m). */
  trickLead: 10,
  hoops: 4,
  firstHoop: 118,
  /** Show ends this far after the last hoop (m). */
  runOut: 16,
  /** Reward: coins = base + rings + tricks * perTrick + extra stars, plus the first time. */
  coinsBase: 5,
  coinsPerTrick: 2,
  coinsPerExtraStar: 3,
  coinsFirst: 25,
} as const;

export interface ShowRing {
  s: number;
  /** Lateral offset (+ = outward) and depth (negative = below the surface). */
  l: number;
  y: number;
}

export interface ShowHoop {
  /** Arc length of the hoop plane, the point where the leap starts, and where the guidance starts. */
  s: number;
  launch: number;
  ramp: number;
  /** Radius of this hoop (the finale is bigger). */
  r: number;
}

export interface ShowCourse {
  rings: ShowRing[];
  hoops: ShowHoop[];
  /** Arc length where the show is over. */
  end: number;
}

const TAU = Math.PI * 2;

/** Time and distance from the start of a leap to its apex. */
export function leapApex(): { t: number; ds: number } {
  const t = DolphinShow.leapVy / DolphinShow.gravity;
  return { t, ds: t * DolphinShow.speed };
}

/** One lap in metres. */
export const LAP = TAU * DolphinShow.radius;

/** Build the ring and hoop list (deterministic). */
export function buildShowCourse(): ShowCourse {
  const D = DolphinShow;
  const { ds } = leapApex();
  const gap = LAP * 0.75;
  const hoops: ShowHoop[] = [];
  for (let i = 0; i < D.hoops; i++) {
    const s = D.firstHoop + gap * i;
    hoops.push({ s, launch: s - ds, ramp: s - ds - D.rampLength, r: i === D.hoops - 1 ? D.finaleRadius : D.hoopRadius });
  }
  const rings: ShowRing[] = [];
  let j = 0;
  for (let i = 0; i < D.hoops; i++) {
    const from = i === 0 ? 22 : hoops[i - 1].s + 22;
    const to = hoops[i].ramp - 8;
    for (let s = from; s <= to; s += D.ringSpacing) {
      // A gentle weave that grows a little: left and right, up and down, never out of reach.
      const amp = 1.1 + 0.5 * Math.min(1, j / 14);
      rings.push({ s, l: amp * Math.sin(j * 1.9 + 0.7), y: -1.75 + 0.75 * Math.sin(j * 2.7 + 1.1) * Math.min(1, 0.5 + j / 10) });
      j++;
    }
  }
  return { rings, hoops, end: hoops[hoops.length - 1].s + D.runOut };
}
