import { Clip, type Crowd, type PoseState, VARIANT_COUNT, drawPose, newPose, randomLook, stepPose } from '../kota/Crowd';

/**
 * A crowd of spectators drawn with the GPU-skinned `Crowd` renderer: people who stand and now and then wave, cheer all together on
 * command, and a few who walk back and forth along a line. Everything is preallocated in `add*()`; `update()` writes the people into
 * the crowd (the owner calls `crowd.begin()` before and `crowd.end()` after, so several owners can share one crowd).
 */
interface Person {
  variant: number;
  look: number;
  scale: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pose: PoseState;
  /** Seconds until the next wave starts / stops (standing people). */
  timer: number;
  waving: boolean;
  /** Always waves (the speaker). */
  always: boolean;
  /** Walkers: other end of the line, ground speed, progress 0..1 and direction. */
  walker: boolean;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  speed: number;
  u: number;
  dir: number;
  pause: number;
}

export interface AddOptions {
  variant?: number;
  look?: number;
  scale?: number;
  always?: boolean;
}

export class Audience {
  private readonly people: Person[] = [];
  private seed: number;
  private cheerT = 0;
  /** Number of people written into the crowd in the last update. */
  drawn = 0;
  /** Camera view for culling (people far away or behind the camera are not drawn: skinned people are costly on phones). */
  private vx = 0;
  private vz = 0;
  private fx = 0;
  private fz = 1;
  private range2 = Infinity;

  constructor(private readonly crowd: Crowd, seed = 1) {
    this.seed = seed >>> 0 || 1;
  }

  /** Deterministic 0..1 numbers (a crowd looks the same every visit and tests stay stable). */
  private rnd(): number {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  get count(): number {
    return this.people.length;
  }

  private make(x: number, y: number, z: number, yaw: number, o: AddOptions): Person {
    const variant = o.variant ?? Math.min(VARIANT_COUNT - 1, Math.floor(this.rnd() * VARIANT_COUNT));
    const look = o.look ?? randomLook(() => this.rnd());
    return {
      variant, look, scale: o.scale ?? 0.92 + this.rnd() * 0.16, x, y, z, yaw,
      pose: newPose(this.rnd()), timer: 1 + this.rnd() * 7, waving: false, always: o.always === true,
      walker: false, ax: x, az: z, bx: x, bz: z, speed: 0, u: 0, dir: 1, pause: 0,
    };
  }

  addStanding(x: number, y: number, z: number, yaw: number, o: AddOptions = {}): void {
    this.people.push(this.make(x, y, z, yaw, o));
  }

  /** A person who strolls from (ax, az) to (bx, bz) and back at `speed` m/s. */
  addWalker(ax: number, az: number, bx: number, bz: number, speed = 1.0, o: AddOptions = {}): void {
    const p = this.make(ax, 0, az, 0, o);
    p.walker = true;
    p.bx = bx;
    p.bz = bz;
    p.speed = speed;
    p.u = this.rnd();
    p.pose.clip = Clip.walk;
    p.pose.pclip = Clip.walk;
    p.pose.bl = 0;
    this.people.push(p);
  }

  /** Where the camera is and which way it looks on the ground plane (unit vector); people beyond `range` m or behind it are skipped. */
  setView(x: number, z: number, fx: number, fz: number, range: number): void {
    this.vx = x;
    this.vz = z;
    const l = Math.hypot(fx, fz) || 1;
    this.fx = fx / l;
    this.fz = fz / l;
    this.range2 = range * range;
  }

  /** Everybody waves and cheers for `seconds`. */
  cheer(seconds: number): void {
    this.cheerT = Math.max(this.cheerT, seconds);
  }

  get cheering(): boolean {
    return this.cheerT > 0;
  }

  update(dt: number): void {
    if (this.cheerT > 0) this.cheerT = Math.max(0, this.cheerT - dt);
    const cheer = this.cheerT > 0;
    let n = 0;
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i];
      const dx0 = p.x - this.vx;
      const dz0 = p.z - this.vz;
      // Culled: too far, or more than 6 m behind the camera plane (walkers are tested at their current position).
      if (dx0 * dx0 + dz0 * dz0 > this.range2 || dx0 * this.fx + dz0 * this.fz < -6) {
        if (p.walker) p.u += (p.dir * p.speed * dt) / Math.max(0.01, Math.hypot(p.bx - p.ax, p.bz - p.az));
        if (p.walker && (p.u >= 1 || p.u <= 0)) {
          p.u = p.u >= 1 ? 1 : 0;
          p.dir = -p.dir;
        }
        if (p.walker) {
          p.x = p.ax + (p.bx - p.ax) * p.u;
          p.z = p.az + (p.bz - p.az) * p.u;
        }
        continue;
      }
      if (p.walker) {
        const dx = p.bx - p.ax;
        const dz = p.bz - p.az;
        const len = Math.max(0.01, Math.hypot(dx, dz));
        if (p.pause > 0) {
          p.pause -= dt;
          stepPose(this.crowd, p.variant, p.pose, Clip.idle, dt);
        } else {
          p.u += (p.dir * p.speed * dt) / len;
          if (p.u >= 1 || p.u <= 0) {
            p.u = p.u >= 1 ? 1 : 0;
            p.dir = -p.dir;
            p.pause = 0.8 + this.rnd() * 1.6;
          }
          stepPose(this.crowd, p.variant, p.pose, Clip.walk, dt);
          // Feet on the ground: the clip runs at the speed that matches the stride.
          const cps = this.crowd.cps(p.variant, Clip.walk, p.speed, p.scale);
          p.pose.ct += (cps - this.crowd.natural(p.variant, Clip.walk)) * dt;
          if (p.pose.ct >= 1) p.pose.ct -= Math.floor(p.pose.ct);
          if (p.pose.ct < 0) p.pose.ct += 1;
          p.yaw = Math.atan2(dx * p.dir, dz * p.dir);
        }
        p.x = p.ax + dx * p.u;
        p.z = p.az + dz * p.u;
        if (drawPose(this.crowd, p.variant, p.look, p.x, 0, p.z, p.yaw, p.scale, p.pose)) n++;
        continue;
      }
      p.timer -= dt;
      if (p.timer <= 0) {
        p.waving = !p.waving && this.rnd() < 0.4;
        p.timer = p.waving ? 1.6 + this.rnd() * 2.0 : 2 + this.rnd() * 7;
      }
      stepPose(this.crowd, p.variant, p.pose, cheer || p.waving || p.always ? Clip.wave : Clip.idle, dt);
      if (drawPose(this.crowd, p.variant, p.look, p.x, p.y, p.z, p.yaw, p.scale, p.pose)) n++;
    }
    this.drawn = n;
  }
}
