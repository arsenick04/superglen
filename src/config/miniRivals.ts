/**
 * Rival tuning for the three mini-game contests: Cheetah Lincah (lane race), Hiu Biru (swim race), Jerapah Serakah (orchard).
 * All numbers live here. Goal (owner feedback "agak lebih kompetitif"): a careless child loses clearly, a decent child (answers
 * most gates right, jumps / dives, takes some turbo) wins NARROWLY (rival stays close and overtakes now and then), a perfect
 * child wins comfortably. Checked by the `minigame-sim-*` smoke scenarios (scripts/smoke-test.cjs).
 *
 * Lane races use rubber banding instead of a flat speed boost: the rival catches up when the child is ahead and eases a little
 * when it is far ahead, so the race always feels close.
 */

export interface RaceRival {
  /** Free running speed (m/s) when the two are level. The child's base speed is 9.4 (cheetah) / 9.2 (shark). */
  pace: number;
  /** Catch-up: the child leads by more than `catchDead` metres -> +`catchGain` m/s per extra metre, at most `catchMax` m/s. */
  catchDead: number;
  catchGain: number;
  catchMax: number;
  /** Ease: the rival leads by more than `easeDead` metres -> -`easeGain` m/s per extra metre, at most `easeMax` m/s. */
  easeDead: number;
  easeGain: number;
  easeMax: number;
  /** Sprint (cheetah dash / shark bubble turbo): every `burstEvery` s (+- 30%) for `burstDur` s, +`burstExtra` m/s. */
  burstEvery: number;
  burstDur: number;
  burstExtra: number;
  /** No sprint while the rival already leads by more than this many metres (keeps the sprint a "catch up" move). */
  burstMaxAhead: number;
  /** The rival also thinks at the gates: within `gateSlowDist` m before a gate it runs at `gateSlowMult` of its speed. */
  gateSlowDist: number;
  gateSlowMult: number;
  /** Chance per hazard that the rival misjudges it and trips (slow for `stumbleDur` s at `stumbleMult` of its speed). */
  stumbleChance: number;
  stumbleDur: number;
  stumbleMult: number;
  /** Rival starts this many metres behind / ahead of the child's start line (0 = level). */
  startLead: number;
}

/** Child-side penalty for hitting an obstacle (both lane races): slows to `mult` for `dur` s. Was 0.55 x 0.8 s; milder now because the races were too hard for a 5-year-old. */
export const HitPenalty = { mult: 0.7, dur: 0.75 } as const;

/**
 * Shark race penalty: a bit harsher than the lane race because the shark course has fewer slow-downs (a careless swimmer must still
 * lose by >= 1 s while a slower child wins by 1..3 s). Diving itself never slows Glen: only a hit does.
 */
export const SharkHitPenalty = { mult: 0.38, dur: 1.05 } as const;

/** Cheetah Lincah (savanna lane race, 680 m, child base speed 9.4 m/s). */
export const CheetahRival: RaceRival = {
  pace: 9.3,
  catchDead: 10,
  catchGain: 0.07,
  catchMax: 0.45,
  easeDead: 22,
  easeGain: 0.05,
  easeMax: 0.3,
  burstEvery: 22,
  burstDur: 1.3,
  burstExtra: 1.8,
  burstMaxAhead: 14,
  gateSlowDist: 24,
  gateSlowMult: 0.82,
  stumbleChance: 0.25,
  stumbleDur: 0.9,
  stumbleMult: 0.5,
  startLead: 0,
};

/** Hiu Biru (swim race, 640 m, child base speed 9.2 m/s). Also dives under ropes. */
export const SharkRival: RaceRival = {
  pace: 8.6,
  catchDead: 12,
  catchGain: 0.08,
  catchMax: 0.3,
  easeDead: 22,
  easeGain: 0.05,
  easeMax: 0.3,
  burstEvery: 22,
  burstDur: 1.3,
  burstExtra: 1.6,
  burstMaxAhead: 14,
  gateSlowDist: 24,
  gateSlowMult: 0.82,
  stumbleChance: 0.25,
  stumbleDur: 0.9,
  stumbleMult: 0.5,
  startLead: 0,
};

/**
 * Pure rubber band: the speed (m/s) a race rival wants given `childLead` = metres the child is AHEAD (negative: the rival leads).
 * Bursts, gate hesitation and stumbles are applied by the level on top of this.
 */
export function rivalBandSpeed(c: RaceRival, childLead: number): number {
  if (childLead > c.catchDead) return c.pace + Math.min(c.catchMax, c.catchGain * (childLead - c.catchDead));
  if (childLead < -c.easeDead) return c.pace - Math.min(c.easeMax, c.easeGain * (-childLead - c.easeDead));
  return c.pace;
}

/**
 * Jerapah Serakah (orchard, 75 s round, 18 fruit slots). Speeds in m/s, reach times in s.
 * Rubber band on the SCORE: `lead` = giraffe score - child score. Behind (lead < -hurryDead) it speeds up by `hurryGain` per fruit
 * (up to `hurryMax` x), ahead (lead > easeDead) it eases by `easeGain` per fruit (down to `easeMin` x). Speed and reach time both scale.
 */
export const GiraffeRival = {
  /** Walking speed at level score. */
  speed: 3.6,
  /** Time to pick a fruit once it stands under it, at level score. */
  reach: 1.45,
  hurryDead: 0,
  hurryGain: 0.1,
  hurryMax: 1.5,
  easeDead: 2,
  easeGain: 0.06,
  easeMin: 0.8,
  /** The giraffe prefers fruit the child is closing in on: cost bonus (metres) for fruit within `contestRadius` m of the child. */
  contestBonus: 3.5,
  contestRadius: 7,
  /** Golden star fruit (worth 3): cost bonus (metres) so the giraffe goes for it first when it is not much further away. */
  starBonus: 4,
} as const;

/** Speed / reach multiplier of the giraffe for a score lead (giraffe - child). */
export function giraffeMood(lead: number): number {
  const g = GiraffeRival;
  if (lead < -g.hurryDead) return Math.min(g.hurryMax, 1 + g.hurryGain * (-lead - g.hurryDead));
  if (lead > g.easeDead) return Math.max(g.easeMin, 1 - g.easeGain * (lead - g.easeDead));
  return 1;
}
