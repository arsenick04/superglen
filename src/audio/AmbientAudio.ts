import { strokeSprite, waterClip } from './WaterSounds';
/**
 * Spatial ambient soundscape (Web Audio, zero per-frame allocations):
 *   - Ocean surf: warm low-passed pink noise modulated by a slow 0.16 Hz wave-surge LFO (Pantai Botanica & sea)
 *   - River flow: crossfaded river recording with a filtered noise fallback (Sungai Botanica & zoo pools)
 *   - Nature breeze & birds: airy treetop breeze + occasional cheerful soft tropical bird chirps (Bukit, parks, Alun-Alun, Zoo)
 *   - Underwater muffle: cozy deep-blue low-frequency water rumble when diving underwater
 *
 * Wiring:
 *   - shares DrumSynth's AudioContext and connects to AudioManager's `sfxOut` lane gain, so the Sound toggle,
 *     SFX volume slider, `?mute=1`, and cinematic mute apply automatically
 *   - smoothly ducks to 0.35x while a character voice clip is playing (`isVoicePlaying()`)
 *   - built lazily once when the AudioContext is running; `update(dt)` only writes AudioParams (zero GC)
 */

export interface AmbientOptions {
  getContext: () => AudioContext | null;
  getOut: () => AudioNode | null;
  isMuted: () => boolean;
  isVoicePlaying: () => boolean;
}

const AmbientConfig = {
  /** Overall ambient trim inside the sfx lane (kept subtle so music & voice always lead). */
  masterLevel: 0.42,
  /** Ducking multiplier while a voice line is speaking. */
  voiceDuck: 0.35,
  /** Layer peak gains. */
  oceanGain: 0.52,
  riverGain: 0.78,
  natureGain: 0.06,
  underGain: 0.43,
  /** Gentle bird chirp interval range (seconds) when nature > 0.25. */
  birdMinGap: 4.5,
  birdMaxGap: 9.2,
  /** Soft pentatonic bird base frequencies (Hz). */
  birdNotes: [2093, 2349.32, 2637.02, 2959.96, 3135.96] as readonly number[],
} as const;

interface AmbientGraph {
  master: GainNode;
  oceanGain: GainNode;
  oceanFilter: BiquadFilterNode;
  riverGain: GainNode;
  natureGain: GainNode;
  underGain: GainNode;
  src: AudioBufferSourceNode;
  lfo: OscillatorNode;
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

export class AmbientAudio {
  private graph: AmbientGraph | null = null;
  private graphCtx: AudioContext | null = null;
  private pinkBuf: AudioBuffer | null = null;
  private pinkCtx: AudioContext | null = null;
  private active = false;

  // Target spatial weights (0..1)
  private tOcean = 0;
  private tRiver = 0;
  private tNature = 0;
  private tUnder = 0;

  // Smoothed spatial weights (0..1)
  private cOcean = 0;
  private cRiver = 0;
  private cNature = 0;
  private cUnder = 0;
  private cMaster = 0;

  // Deterministic lightweight pseudo-random for bird chirps (zero allocations)
  private birdTimer = 3.2;
  private rng = 0x51a7f3;
  private birdsPlayed = 0;

  constructor(private readonly opts: AmbientOptions) {}

  /** Set target spatial weights (0..1) for the 4 ambient layers (zero allocations). */
  setMix(ocean: number, river: number, nature: number, underwater = 0): void {
    this.tOcean = clamp01(ocean);
    this.tRiver = clamp01(river);
    this.tNature = clamp01(nature);
    this.tUnder = clamp01(underwater);
  }

  /** Silence ambient beds cleanly (level unload, pause, mute, cinematic). */
  stop(): void {
    this.tOcean = 0;
    this.tRiver = 0;
    this.tNature = 0;
    this.tUnder = 0;
    this.cMaster = 0;
    this.active = false;
    const g = this.graph;
    const ctx = this.graphCtx;
    if (g && ctx) {
      try {
        const t = ctx.currentTime;
        g.master.gain.setTargetAtTime(0, t, 0.04);
      } catch {
        // ignore closed context
      }
    }
  }

  /** Per rendered frame: smoothly steer AudioParams toward spatial weights (zero allocations). */
  update(dt: number): void {
    const ctx = this.opts.getContext();
    const out = this.opts.getOut();
    const muted = this.opts.isMuted();
    const wantAny = !muted && (this.tOcean > 0.005 || this.tRiver > 0.005 || this.tNature > 0.005 || this.tUnder > 0.005);

    if (!ctx || !out || ctx.state !== 'running' || !wantAny) {
      if (this.active && this.graph && this.graphCtx) {
        try {
          this.graph.master.gain.setTargetAtTime(0, this.graphCtx.currentTime, 0.06);
        } catch {
          // ignore
        }
        this.active = false;
        this.cMaster = 0;
      }
      return;
    }

    if (!this.graph || this.graphCtx !== ctx) {
      this.graph = this.buildGraph(ctx, out);
      this.graphCtx = ctx;
      if (!this.graph) return;
    }

    const g = this.graph;
    const k = Math.min(1, dt * 3.5);
    this.cOcean += (this.tOcean - this.cOcean) * k;
    this.cRiver += (this.tRiver - this.cRiver) * k;
    this.cNature += (this.tNature - this.cNature) * k;
    this.cUnder += (this.tUnder - this.cUnder) * k;

    // Diving softly muffles surface ocean/river/nature layers while bringing up cozy deep-water rumble.
    const surfaceScale = 1 - this.cUnder * 0.89;
    const duck = this.opts.isVoicePlaying() ? AmbientConfig.voiceDuck : 1;
    const targetMaster = AmbientConfig.masterLevel * duck;
    this.cMaster += (targetMaster - this.cMaster) * Math.min(1, dt * 6);
    this.active = true;

    const t = ctx.currentTime;
    try {
      g.master.gain.setTargetAtTime(this.cMaster, t, 0.08);
      g.oceanGain.gain.setTargetAtTime(this.cOcean * surfaceScale * AmbientConfig.oceanGain, t, 0.12);
      g.riverGain.gain.setTargetAtTime(this.cRiver * surfaceScale * AmbientConfig.riverGain, t, 0.12);
      g.natureGain.gain.setTargetAtTime(this.cNature * surfaceScale * AmbientConfig.natureGain, t, 0.14);
      g.underGain.gain.setTargetAtTime(this.cUnder * AmbientConfig.underGain, t, 0.1);
    } catch {
      // ignore closed context
    }

    // Occasional gentle tropical bird chirp when outdoors in nature (silent underwater & while speaking).
    if (this.cNature > 0.25 && this.cUnder < 0.2 && !this.opts.isVoicePlaying()) {
      this.birdTimer -= dt;
      if (this.birdTimer <= 0) {
        this.playBirdChirp(ctx, g.master, this.cNature);
        const r = this.rand();
        this.birdTimer = AmbientConfig.birdMinGap + (AmbientConfig.birdMaxGap - AmbientConfig.birdMinGap) * r;
      }
    }
  }

  private rand(): number {
    this.rng = (this.rng * 1664525 + 1013904223) >>> 0;
    return (this.rng & 0xffff) / 0xffff;
  }

  /** Seamless 4-second looping pink noise buffer (created once per AudioContext). */
  private getPinkNoise(ctx: AudioContext): AudioBuffer | null {
    if (this.pinkBuf && this.pinkCtx === ctx) return this.pinkBuf;
    try {
      const len = Math.max(1, Math.floor(ctx.sampleRate * 4));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      // Paul Kellet's pink noise filter with deterministic LCG seed
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      let s = 0x13579bdf;
      for (let i = 0; i < len; i++) {
        s = (s * 1664525 + 1013904223) >>> 0;
        const white = ((s >>> 16) / 32768) - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.065;
        b6 = white * 0.115926;
      }
      // Crossfade last 2048 samples into start so loop boundary is 100% click-free.
      const fade = Math.min(2048, len >> 2);
      for (let i = 0; i < fade; i++) {
        const a = i / fade;
        const tail = len - fade + i;
        data[tail] = data[tail] * (1 - a) + data[i] * a;
      }
      this.pinkBuf = buf;
      this.pinkCtx = ctx;
      return buf;
    } catch {
      return null;
    }
  }

  private buildGraph(ctx: AudioContext, out: AudioNode): AmbientGraph | null {
    const buf = this.getPinkNoise(ctx);
    if (!buf) return null;
    try {
      const master = ctx.createGain();
      master.gain.value = 0;
      master.connect(out);

      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.loopStart = Math.min(2048, buf.length >> 2) / buf.sampleRate;

      // 1. Ocean surf: lowpass modulated by slow 0.16 Hz wave-surge LFO
      const oceanFilter = ctx.createBiquadFilter();
      oceanFilter.type = 'lowpass';
      oceanFilter.frequency.value = 320;
      oceanFilter.Q.value = 0.7;
      const oceanGain = ctx.createGain();
      oceanGain.gain.value = 0;
      src.connect(oceanFilter);
      oceanFilter.connect(oceanGain);
      oceanGain.connect(master);

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.16; // ~6.25 s gentle ocean wave rhythm
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 215;
      lfo.connect(lfoDepth);
      lfoDepth.connect(oceanFilter.frequency);

      // Broadband foam crests over the low swell, then drains back to a quiet hiss.
      const foam = ctx.createBiquadFilter();
      foam.type = 'bandpass';
      foam.frequency.value = 2250;
      foam.Q.value = 0.55;
      const wash = ctx.createGain();
      wash.gain.value = 0.69;
      const tide = ctx.createGain();
      tide.gain.value = 0.59;
      lfo.connect(tide).connect(wash.gain);
      src.connect(foam).connect(wash).connect(oceanGain);

      // 2. Start with a soft wash, then crossfade to the stream over stones.
      // Both paths share spatial gain, dialogue ducking and the dive envelope.
      strokeSprite(ctx);
      const riverGain = ctx.createGain();
      riverGain.gain.value = 0;
      riverGain.connect(master);
      const fallback = ctx.createGain();
      const riverFilter = ctx.createBiquadFilter();
      riverFilter.type = 'bandpass';
      riverFilter.frequency.value = 820;
      riverFilter.Q.value = 0.7;
      src.connect(riverFilter).connect(fallback).connect(riverGain);
      void waterClip(ctx, 'current').then(buffer => {
        if (!buffer || ctx.state === 'closed' || this.graphCtx !== ctx) return;
        const stream = ctx.createBufferSource();
        stream.buffer = buffer;
        stream.loop = true;
        const fade = ctx.createGain();
        fade.gain.value = 0;
        stream.connect(fade).connect(riverGain);
        stream.start();
        fade.gain.setTargetAtTime(1, ctx.currentTime, 0.16);
        fallback.gain.setTargetAtTime(0, ctx.currentTime, 0.16);
      });

      // 3. Nature breeze: soft airy treetop rustle
      const natureFilter = ctx.createBiquadFilter();
      natureFilter.type = 'bandpass';
      natureFilter.frequency.value = 520;
      natureFilter.Q.value = 0.9;
      const natureGain = ctx.createGain();
      natureGain.gain.value = 0;
      src.connect(natureFilter);
      natureFilter.connect(natureGain);
      natureGain.connect(master);

      // 4. Underwater rumble: cozy deep lowpass
      const underFilter = ctx.createBiquadFilter();
      underFilter.type = 'lowpass';
      underFilter.frequency.value = 165;
      underFilter.Q.value = 1.2;
      const underGain = ctx.createGain();
      underGain.gain.value = 0;
      src.connect(underFilter);
      underFilter.connect(underGain);
      underGain.connect(master);

      src.start();
      lfo.start();
      return { master, oceanGain, oceanFilter, riverGain, natureGain, underGain, src, lfo };
    } catch {
      return null;
    }
  }

  /** Play a soft, cheerful two-note tropical bird chirp (rarely called: once every ~5-9 s). */
  private playBirdChirp(ctx: AudioContext, dest: AudioNode, strength: number): void {
    try {
      const notes = AmbientConfig.birdNotes;
      const base = notes[Math.floor(this.rand() * notes.length)];
      const t0 = ctx.currentTime + 0.01;
      const count = this.rand() > 0.45 ? 2 : 3;
      const peak = Math.min(0.09, 0.045 + strength * 0.04);
      for (let i = 0; i < count; i++) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        const start = t0 + i * 0.13;
        const dur = 0.085;
        const f0 = base * (i === 1 ? 1.12 : 1.0);
        const f1 = f0 * (i === count - 1 ? 1.24 : 0.92);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f0, start);
        osc.frequency.exponentialRampToValueAtTime(f1, start + dur);
        env.gain.setValueAtTime(0.0001, start);
        env.gain.linearRampToValueAtTime(peak, start + 0.018);
        env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(env);
        env.connect(dest);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      }
      this.birdsPlayed++;
    } catch {
      // ignore
    }
  }

  debugHandle(): Record<string, unknown> {
    const self = this;
    return {
      get active() {
        return self.active;
      },
      get mix() {
        return {
          ocean: Number(self.cOcean.toFixed(2)),
          river: Number(self.cRiver.toFixed(2)),
          nature: Number(self.cNature.toFixed(2)),
          underwater: Number(self.cUnder.toFixed(2)),
        };
      },
      get target() {
        return {
          ocean: Number(self.tOcean.toFixed(2)),
          river: Number(self.tRiver.toFixed(2)),
          nature: Number(self.tNature.toFixed(2)),
          underwater: Number(self.tUnder.toFixed(2)),
        };
      },
      get birdsPlayed() {
        return self.birdsPlayed;
      },
    };
  }
}
