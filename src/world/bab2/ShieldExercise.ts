import { ninoLine } from '../../gameplay/NinoVariasi';
import { BallThrower } from '../../gameplay/props/BallThrower';
import { PADS, THROWER } from './Layout';
import { GOAL, Limiter, type Env, type Exercise, type RunOptions } from './Env';

const FALLBACK = 30;
const BALL_COLORS = [0xff5a4f, 0xffc94d, 0x4dabf7, 0x5fbf5a, 0xff8fb1];

/** Per-block thrower patterns: 2 standard shots, then new angle (3rd), then twin multi-direction volleys (4th & 5th). */
const WAVE_MAIN: readonly (readonly [number, number])[] = [
  [THROWER.x, THROWER.z],
  [THROWER.x, THROWER.z],
  [PADS.shield.x, PADS.shield.z - 9], // 3rd: north angle
  [PADS.shield.x + 7, PADS.shield.z + 8], // 4th: south-east angle
  [THROWER.x, THROWER.z], // 5th: east + north twin volley
];
const WAVE_FLANK: readonly (readonly [number, number] | null)[] = [
  null,
  null,
  null,
  [PADS.shield.x - 8, PADS.shield.z], // 4th: west flanker (2 balls from opposite sides!)
  [PADS.shield.x, PADS.shield.z - 9], // 5th: north flanker (2 balls from 90° angles!)
];

/**
 * Nino's ball machine tosses soft rubber balls (with the usual warning arc) every ~3 s while the player stands inside
 * the station circle. First 2 blocks are standard single shots; blocks 3-5 mix things up with new angles and a second
 * flanking machine tossing twin balls from two directions. After 30 s without a block the machines slow down and Nino
 * repeats the hint, so every child gets there.
 */
export class ShieldExercise implements Exercise {
  readonly kind = 'shield' as const;
  active = false;
  count = 0;
  fallbacks = 0;
  readonly thrower: BallThrower;
  private readonly flank: BallThrower;

  private resolve: (() => void) | null = null;
  private voice = false;
  private idle = 0;
  private time = 0;
  private lastThrown = 0;
  private readonly cobaLagi = new Limiter(8);
  private unsubs: (() => void)[] = [];
  private readonly baseInterval = 3;
  private readonly baseSpeed = 7;

  constructor(private readonly env: Env) {
    this.thrower = new BallThrower(env.ctx, { x: THROWER.x, z: THROWER.z, range: 24, interval: this.baseInterval, speed: this.baseSpeed, dizzyTime: 1.2, color: BALL_COLORS[0] });
    this.thrower.enabled = false;
    this.flank = new BallThrower(env.ctx, { x: PADS.shield.x - 8, z: PADS.shield.z, range: 24, interval: this.baseInterval, speed: this.baseSpeed, dizzyTime: 1.2, color: BALL_COLORS[2] });
    this.flank.enabled = false;
    this.flank.group.visible = false;
  }

  /** The player stands inside the painted circle. */
  get inside(): boolean {
    const p = this.env.ctx.player.visualPosition;
    return Math.hypot(p.x - PADS.shield.x, p.z - PADS.shield.z) < PADS.shield.r;
  }

  /** Move the main & flanking ball machines for the current wave (`this.count`). */
  private applyWave(fx: boolean): void {
    const idx = Math.min(WAVE_MAIN.length - 1, this.count);
    const [mx, mz] = WAVE_MAIN[idx];
    const movedMain = Math.abs(this.thrower.group.position.x - mx) > 0.1 || Math.abs(this.thrower.group.position.z - mz) > 0.1;
    this.thrower.group.position.set(mx, 0, mz);
    if (fx && movedMain) this.env.ctx.fx.sparkles.burst(mx, 1.0, mz, 14, 2.4, 0xffe14d, { gravity: 1.5, life: 0.6, up: 0.8 });

    const fp = WAVE_FLANK[idx];
    if (fp) {
      const movedFlank = !this.flank.group.visible || Math.abs(this.flank.group.position.x - fp[0]) > 0.1 || Math.abs(this.flank.group.position.z - fp[1]) > 0.1;
      this.flank.group.position.set(fp[0], 0, fp[1]);
      this.flank.group.visible = true;
      if (fx && movedFlank) this.env.ctx.fx.sparkles.burst(fp[0], 1.0, fp[1], 14, 2.4, 0x4dabf7, { gravity: 1.5, life: 0.6, up: 0.8 });
    } else {
      this.flank.group.visible = false;
      this.flank.enabled = false;
    }
    const waveSpeed = idx >= 4 ? this.baseSpeed + 1.1 : idx >= 2 ? this.baseSpeed + 0.5 : this.baseSpeed;
    this.thrower.speed = waveSpeed;
    this.flank.speed = waveSpeed;
    this.flank.interval = this.thrower.interval;
  }

  run(o: RunOptions): Promise<void> {
    const { ctx, row } = this.env;
    this.voice = o.voice;
    this.active = true;
    this.count = 0;
    this.idle = 0;
    this.fallbacks = 0;
    this.thrower.interval = this.baseInterval;
    this.thrower.speed = this.baseSpeed;
    this.flank.interval = this.baseInterval;
    this.flank.speed = this.baseSpeed;
    this.applyWave(false);
    this.lastThrown = this.thrower.thrown;
    this.cobaLagi.reset();
    row.show('shield');
    for (const u of this.unsubs) u();
    this.unsubs = [
      ctx.player.skills.on('shieldBlock', () => this.onBlock()),
      ctx.player.skills.on('ballHit', () => {
        if (this.active && this.voice && this.cobaLagi.try(this.time)) void ctx.dialog.say(ninoLine('coba_lagi'));
      }),
    ];
    return new Promise<void>((res) => {
      this.resolve = res;
    });
  }

  stop(): void {
    this.active = false;
    this.resolve = null;
    for (const u of this.unsubs) u();
    this.unsubs = [];
    this.thrower.enabled = false;
    this.flank.enabled = false;
    this.flank.group.visible = false;
    this.thrower.group.position.set(THROWER.x, 0, THROWER.z);
  }

  goal(out: { x: number; y: number; z: number }): boolean {
    if (!this.active) return false;
    out.x = PADS.shield.x;
    out.y = 0;
    out.z = PADS.shield.z;
    return true;
  }

  private onBlock(): void {
    if (!this.active) return;
    const { ctx, row } = this.env;
    this.count++;
    this.idle = 0;
    this.fallbacks = 0;
    row.set(this.count);
    if (this.voice && this.count < GOAL && this.count % 2 === 1) void ctx.dialog.say(ninoLine('pujian'));
    if (this.count >= GOAL) {
      this.active = false;
      for (const u of this.unsubs) u();
      this.unsubs = [];
      this.thrower.enabled = false;
      this.flank.enabled = false;
      this.flank.group.visible = false;
      this.thrower.group.position.set(THROWER.x, 0, THROWER.z);
      const done = this.resolve;
      this.resolve = null;
      done?.();
      return;
    }
    this.applyWave(true);
  }

  tick(dt: number): void {
    this.time += dt;
    const t = this.thrower;
    const f = this.flank;
    const canFire = this.active && this.inside;
    t.enabled = canFire;
    t.color = BALL_COLORS[t.thrown % BALL_COLORS.length];
    t.tick(dt);
    f.enabled = canFire && f.group.visible;
    f.color = BALL_COLORS[(f.thrown + 2) % BALL_COLORS.length];
    f.tick(dt);
    if (t.thrown !== this.lastThrown) {
      this.lastThrown = t.thrown;
      this.env.nino.hop();
    }
    if (!this.active) return;
    this.idle += dt;
    if (this.idle >= FALLBACK) {
      this.idle = 0;
      this.fallbacks++;
      t.interval = Math.min(6, t.interval * 1.5);
      t.speed = Math.max(4.5, t.speed * 0.85);
      f.interval = t.interval;
      f.speed = t.speed;
      if (this.voice) void this.env.ctx.dialog.say('bab2_nino_perisai');
    }
  }
}
