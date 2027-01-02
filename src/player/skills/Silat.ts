import { Combat } from '../../config/combat';

const C = Combat.silat;
export type Strike = keyof typeof C.moves;
const chain: readonly Strike[] = ['kiri', 'kanan', 'putar', 'auman'] as const;

/** A fighter has one opponent. The arena decides whether contact at impact actually lands. */
export class Silat {
  move: Strike | null = null;
  time = 0;
  charge = 0;
  combo = 0;
  energy = 0;
  counter = 0;
  private chainLeft = 0;
  private readonly queue = new Array<'tap' | 'air' | 'held'>(chain.length);
  private front = 0;
  private queued = 0;
  private holding = false;
  private airPress = false;

  constructor(private readonly contact: (move: Strike, reach: number) => boolean) {}

  block(): void {
    this.counter = C.counterWindow;
    this.energy = Math.min(C.maxEnergy, this.energy + C.blockGain);
  }

  cancel(): void {
    this.holding = this.airPress = false;
    this.move = null;
    this.time = this.charge = this.queued = this.counter = this.combo = this.chainLeft = 0;
  }

  private enqueue(): void {
    if (this.queued < chain.length) {
      this.queue[(this.front + this.queued++) % chain.length] = this.charge === 1 ? 'held' : this.airPress ? 'air' : 'tap';
    }
    this.holding = this.airPress = false;
    this.charge = 0;
  }

  /** A quick tap (including down + up in one step) is never lost. A held press is one strike, on release. */
  step(dt: number, press: boolean, down: boolean, air: boolean): void {
    this.counter = Math.max(0, this.counter - dt);
    this.chainLeft = Math.max(0, this.chainLeft - dt);
    if (!this.chainLeft) this.combo = 0;
    if (press) {
      if (this.holding) this.enqueue();
      this.holding = true;
      this.airPress = air;
    }
    if (this.holding) {
      if (down) this.charge = Math.min(1, this.charge + dt / C.chargeTime);
      else this.enqueue();
    }
    if (!this.move && this.queued) {
      const action = this.queue[this.front];
      this.front = (this.front + 1) % chain.length;
      this.queued--;
      this.move = this.counter > 0 ? 'balas' : action === 'held' ? 'bara'
        : air || action === 'air' ? 'udara' : chain[this.combo % chain.length];
      this.counter = 0;
      this.time = 0;
    }
    if (!this.move) return;
    const move = this.move;
    const impact = C.moves[move][0], duration = C.moves[move][1];
    const before = this.time;
    this.time += dt;
    if (before < impact && this.time >= impact) {
      const reach = move === 'bara' ? C.chargedReach : move === 'udara' ? C.airReach : C.reach;
      const hit = this.contact(move, reach);
      this.combo = hit ? chain.indexOf(move) + 1 : 0;
      this.chainLeft = duration - impact + C.chainWindow;
      if (hit) this.energy = Math.min(C.maxEnergy, this.energy + C.gain);
    }
    if (this.time >= duration) this.move = null;
  }
}
