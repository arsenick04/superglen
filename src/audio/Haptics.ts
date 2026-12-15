/**
 * Gentle, kid-friendly tactile feedback for mobile touch (Android/Capacitor `navigator.vibrate`)
 * and controllers (Gamepad `vibrationActuator.playEffect('dual-rumble')`).
 *
 * Design:
 *  - strictly zero allocations during gameplay (pre-allocated rumble parameter objects & vibrate patterns)
 *  - safe no-op on iOS Safari or browsers without vibration/rumble support (never throws)
 *  - respects the Sound switch, `?mute=1`, hidden tab, and per-kind cooldowns so rapid events never buzz continuously
 */

export type HapticKind = 'tap' | 'rhythm' | 'laser' | 'shield' | 'splash' | 'hit' | 'fanfare';

interface HapticSpec {
  readonly pattern: number | readonly number[];
  readonly cooldownMs: number;
  readonly rumble: {
    readonly startDelay: number;
    readonly duration: number;
    readonly weakMagnitude: number;
    readonly strongMagnitude: number;
  };
}

const SPECS: Record<HapticKind, HapticSpec> = {
  tap: {
    pattern: 10,
    cooldownMs: 70,
    rumble: { startDelay: 0, duration: 28, weakMagnitude: 0.16, strongMagnitude: 0.04 },
  },
  rhythm: {
    pattern: [14, 24, 18],
    cooldownMs: 110,
    rumble: { startDelay: 0, duration: 65, weakMagnitude: 0.34, strongMagnitude: 0.18 },
  },
  laser: {
    pattern: 14,
    cooldownMs: 100,
    rumble: { startDelay: 0, duration: 48, weakMagnitude: 0.28, strongMagnitude: 0.12 },
  },
  shield: {
    pattern: 24,
    cooldownMs: 140,
    rumble: { startDelay: 0, duration: 85, weakMagnitude: 0.25, strongMagnitude: 0.36 },
  },
  splash: {
    pattern: [12, 20, 14],
    cooldownMs: 160,
    rumble: { startDelay: 0, duration: 70, weakMagnitude: 0.22, strongMagnitude: 0.1 },
  },
  hit: {
    pattern: 34,
    cooldownMs: 220,
    rumble: { startDelay: 0, duration: 120, weakMagnitude: 0.3, strongMagnitude: 0.48 },
  },
  fanfare: {
    pattern: [16, 36, 16, 36, 28],
    cooldownMs: 500,
    rumble: { startDelay: 0, duration: 180, weakMagnitude: 0.42, strongMagnitude: 0.22 },
  },
};

type VibratingGamepad = Gamepad & {
  vibrationActuator?: {
    playEffect?: (type: string, params: HapticSpec['rumble']) => Promise<unknown>;
  };
};

export class Haptics {
  private readonly lastMs: Record<HapticKind, number> = {
    tap: -1e9,
    rhythm: -1e9,
    laser: -1e9,
    shield: -1e9,
    splash: -1e9,
    hit: -1e9,
    fanfare: -1e9,
  };
  private count = 0;
  private lastKind: HapticKind | '' = '';

  constructor(private readonly isEnabled: () => boolean) {}

  play(kind: HapticKind): void {
    if (!this.isEnabled() || typeof document === 'undefined' || document.hidden) return;
    const spec = SPECS[kind];
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastMs[kind] < spec.cooldownMs) return;
    this.lastMs[kind] = now;
    this.count++;
    this.lastKind = kind;

    // 1. Mobile vibration API (Android / Capacitor WebView; silently skipped on iOS Safari).
    try {
      const nav = typeof navigator !== 'undefined' ? navigator : null;
      if (nav && typeof nav.vibrate === 'function') {
        nav.vibrate(spec.pattern as VibratePattern);
      }
    } catch {
      // ignore unsupported or blocked vibration
    }

    // 2. Gamepad dual-rumble (only when a controller is actually connected).
    try {
      const nav = typeof navigator !== 'undefined' ? navigator : null;
      if (nav && typeof nav.getGamepads === 'function') {
        const pads = nav.getGamepads();
        for (let i = 0; i < pads.length; i++) {
          const pad = pads[i] as VibratingGamepad | null;
          const act = pad?.vibrationActuator;
          if (act && typeof act.playEffect === 'function') {
            act.playEffect('dual-rumble', spec.rumble).catch(() => undefined);
          }
        }
      }
    } catch {
      // ignore gamepad rumble errors
    }
  }

  debugHandle(): Record<string, unknown> {
    const self = this;
    return {
      get count() {
        return self.count;
      },
      get lastKind() {
        return self.lastKind;
      },
      play(kind: HapticKind) {
        self.play(kind);
      },
    };
  }
}
