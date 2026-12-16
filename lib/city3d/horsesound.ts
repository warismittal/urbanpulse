/**
 * Horse riding sounds, synthesised with Web Audio (no audio files to download):
 *
 *  - Hoofbeats on every footfall, shaped by the ground: a soft thud on grass, a dull crunch in
 *    the arena sand, a crisp clip-clop on paving and roads. Harder at the canter and gallop.
 *  - Breathing: a snort of breath once per stride at the canter and gallop (horses breathe in
 *    time with their stride).
 *  - Tack: a faint jingle of the bit and buckles at the trot and faster, and a leather creak.
 *  - Wind rushing past at speed.
 *  - A snort when you mount or get off, a whinny when the horse rears, and a heavy landing
 *    after a jump.
 */

export type Ground = "grass" | "sand" | "dirt" | "hard";

export class HorseSound {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private wind: { src: AudioBufferSourceNode; gain: GainNode; filt: BiquadFilterNode } | null = null;
  muted = false;

  start() {
    if (this.ctx || typeof window === "undefined") return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    ctx.resume?.().catch(() => {});
    this.out = ctx.createGain();
    this.out.gain.value = 0.9;
    // A compressor keeps a landing or a whinny from clipping.
    const comp = ctx.createDynamicsCompressor();
    this.out.connect(comp).connect(ctx.destination);
    // One second of white noise, reused by everything.
    const n = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, n, n);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    // Wind: looped noise through a low-pass, louder with speed.
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.value = 500;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filt).connect(gain).connect(this.out);
    src.start();
    this.wind = { src, gain, filt };
  }

  stop() {
    const ctx = this.ctx;
    if (!ctx) return;
    this.wind?.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    this.ctx = null;
    this.out = null;
    this.wind = null;
    window.setTimeout(() => ctx.close().catch(() => {}), 600);
  }

  /** Called every frame while riding: speed (m/s) drives the wind. */
  tick(speed: number) {
    const ctx = this.ctx, w = this.wind;
    if (!ctx || !w) return;
    const s = Math.min(1, Math.abs(speed) / 13);
    w.gain.gain.setTargetAtTime(this.muted ? 0 : s * s * 0.09, ctx.currentTime, 0.2);
    w.filt.frequency.setTargetAtTime(300 + s * 900, ctx.currentTime, 0.2);
  }

  /** A burst of filtered noise: the building block for hooves, breath and jingle. */
  private burst(opts: { at?: number; dur: number; type: BiquadFilterType; f: number; q?: number; gain: number; attack?: number; f2?: number }) {
    const ctx = this.ctx, out = this.out;
    if (!ctx || !out || !this.noise || this.muted) return;
    const t = (opts.at ?? ctx.currentTime) + 0.001;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter();
    f.type = opts.type;
    f.frequency.setValueAtTime(opts.f, t);
    if (opts.f2) f.frequency.exponentialRampToValueAtTime(opts.f2, t + opts.dur);
    f.Q.value = opts.q ?? 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(opts.gain, t + (opts.attack ?? 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random() * 0.8, opts.dur + 0.05);
  }

  /** A short pitched knock (the "clop" in clip-clop, the thump under a landing). */
  private knock(at: number, f0: number, f1: number, dur: number, gain: number, type: OscillatorType = "sine") {
    const ctx = this.ctx, out = this.out;
    if (!ctx || !out || this.muted) return;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, at);
    o.frequency.exponentialRampToValueAtTime(f1, at + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + dur + 0.02);
  }

  /** One hoof landing. */
  hoof(ground: Ground, hard: number, front: boolean) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const t = ctx.currentTime + Math.random() * 0.012;
    const k = (0.6 + hard * 0.5) * (front ? 1 : 0.85);
    const p = 0.9 + Math.random() * 0.2;
    if (ground === "hard") {
      // Shod hooves on paving: a bright click and a hollow wooden knock.
      this.burst({ at: t, dur: 0.05, type: "bandpass", f: 2600 * p, q: 2.5, gain: 0.32 * k });
      this.knock(t, 820 * p, 380 * p, 0.07, 0.22 * k, "triangle");
      this.knock(t, 140, 70, 0.08, 0.18 * k);
    } else if (ground === "sand") {
      this.burst({ at: t, dur: 0.11, type: "lowpass", f: 1400 * p, q: 0.7, gain: 0.22 * k, attack: 0.01 });
      this.knock(t, 110, 55, 0.1, 0.26 * k);
    } else {
      // Turf and dirt: a muffled thud with a little scuff of grass.
      this.burst({ at: t, dur: 0.09, type: "lowpass", f: (ground === "dirt" ? 900 : 650) * p, q: 0.8, gain: 0.2 * k, attack: 0.006 });
      this.knock(t, 95, 48, 0.12, 0.34 * k);
    }
    // Tack: the bit and buckles jingle now and then at the trot and faster.
    if (hard > 0.6 && Math.random() < 0.18) {
      for (let i = 0; i < 2; i++) this.knock(t + 0.02 + i * 0.035, 4200 + Math.random() * 1600, 3600, 0.05, 0.025, "sine");
    }
    if (hard > 0.6 && Math.random() < 0.06) this.burst({ at: t + 0.03, dur: 0.18, type: "bandpass", f: 380, q: 6, gain: 0.03, attack: 0.05 }); // leather creak
  }

  /** A breath out, once per stride at the canter and gallop. */
  breath(hard: number) {
    if (!this.ctx) return;
    this.burst({ dur: 0.16 + hard * 0.06, type: "bandpass", f: 520 + Math.random() * 120, f2: 300, q: 1.4, gain: 0.05 + hard * 0.07, attack: 0.03 });
  }

  /** A snort: a fluttering blast of breath through the nostrils. */
  snort() {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    for (let i = 0; i < 7; i++) this.burst({ at: t + i * 0.045, dur: 0.06, type: "bandpass", f: 700 - i * 40, q: 1.6, gain: 0.16 * (1 - i / 9), attack: 0.005 });
  }

  /** A whinny: a rising squeal that falls away with a whinnying tremolo, then a nicker. */
  whinny() {
    const ctx = this.ctx, out = this.out;
    if (!ctx || !out || this.muted) return;
    const t = ctx.currentTime + 0.02, D = 1.5;
    const o = ctx.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(620, t);
    o.frequency.linearRampToValueAtTime(1150, t + 0.22);
    o.frequency.linearRampToValueAtTime(1000, t + 0.5);
    o.frequency.exponentialRampToValueAtTime(420, t + D);
    // Tremolo in the pitch, quickening as it falls.
    const lfo = ctx.createOscillator();
    lfo.frequency.setValueAtTime(9, t);
    lfo.frequency.linearRampToValueAtTime(15, t + D);
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(20, t);
    depth.gain.linearRampToValueAtTime(70, t + D);
    lfo.connect(depth).connect(o.frequency);
    // Two formants make it sound like a throat rather than a synth.
    const f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter();
    f1.type = f2.type = "bandpass";
    f1.frequency.value = 1100;
    f2.frequency.value = 2500;
    f1.Q.value = 4;
    f2.Q.value = 6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.06);
    g.gain.setValueAtTime(0.5, t + 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + D);
    o.connect(f1).connect(g);
    o.connect(f2).connect(g);
    g.connect(out);
    o.start(t);
    lfo.start(t);
    o.stop(t + D + 0.05);
    lfo.stop(t + D + 0.05);
    // Breathy edge and a little nicker at the end.
    this.burst({ at: t, dur: D * 0.8, type: "bandpass", f: 1600, q: 1.2, gain: 0.05, attack: 0.08 });
    for (let i = 0; i < 4; i++) this.burst({ at: t + D + 0.05 + i * 0.07, dur: 0.06, type: "bandpass", f: 400, q: 2, gain: 0.07, attack: 0.01 });
  }

  /** Coming down after a jump: both pairs of hooves and a grunt. */
  land(ground: Ground) {
    const ctx = this.ctx;
    if (!ctx) return;
    this.hoof(ground, 1.2, true);
    window.setTimeout(() => this.hoof(ground, 1.2, true), 40);
    window.setTimeout(() => this.hoof(ground, 1.1, false), 190);
    window.setTimeout(() => this.hoof(ground, 1.1, false), 230);
    this.knock(ctx.currentTime + 0.01, 70, 38, 0.22, 0.45);
    this.burst({ at: ctx.currentTime + 0.05, dur: 0.2, type: "bandpass", f: 300, q: 1.5, gain: 0.08, attack: 0.02 });
  }

  /** Taking off: the push from the hind legs and a sharp breath. */
  takeoff(ground: Ground) {
    if (!this.ctx) return;
    this.hoof(ground, 1.1, false);
    window.setTimeout(() => this.hoof(ground, 1.1, false), 30);
    this.burst({ dur: 0.18, type: "bandpass", f: 650, q: 1.2, gain: 0.1, attack: 0.02 });
  }
}
