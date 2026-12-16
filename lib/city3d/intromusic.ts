/**
 * "Pulse" — UrbanPulse's opening hook. An original piece, synthesised in the browser (no audio
 * file to download): a slow, soulful stomp-and-clap groove at 75 BPM in D minor.
 *
 *   bars 1–2   intro: electric piano, a hummed choir, a little vinyl crackle, a riser
 *   bars 3–10  the groove: stomps on 1 and 3, a roomful of claps on 2 and 4, a shaker, deep sub
 *              bass, the piano pushing the off-beats, and the hook sung by a formant "voice"
 *   bars 11–12 breakdown: drums drop out, the choir swells
 *   bars 13–14 the build: stomps on every beat, claps doubling up — and back to bar 3
 *
 * Chords: Dm9 – B♭maj7 – F(add9) – C(sus4→C). It's played live — each bar scheduled a few seconds
 * ahead on the audio clock, so it starts at once and loops seamlessly (reverb tails ring across
 * the join). `renderHook` renders it offline for previews.
 *
 * `IntroMusic` plays it on the loading screen: browsers only allow sound after a tap or a key, so
 * it starts on your first one (or straight away if the browser already allows it), and fades out
 * once the city has flown in. 🎵 on the loading card turns it off (remembered).
 */

const BPM = 75;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
const T0 = 0.1;
const BARS = 14;
const LOOP_FROM = 2;

const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

type Chord = { piano: number[]; pad: number[]; bass: number; sus?: number[] };
const DM: Chord = { piano: [50, 57, 60, 64, 65], pad: [62, 65, 69], bass: 38 };
const BB: Chord = { piano: [46, 53, 57, 62], pad: [62, 65, 69], bass: 34 };
const F: Chord = { piano: [53, 60, 67, 69], pad: [60, 65, 69], bass: 41 };
const C: Chord = { piano: [48, 55, 64, 67], pad: [60, 64, 67], bass: 36, sus: [48, 55, 65, 67] };
const CHORDS = [DM, BB, DM, BB, F, C, DM, BB, F, C, DM, BB, F, C];

/** The hook: [bar, beat, length in beats, midi note]. Bars 3–6 the call, 7–10 the answer. */
const HOOK: [number, number, number, number][] = [
  // call
  [2, 0.5, 0.5, 62], [2, 1, 1.5, 69], [2, 2.5, 0.5, 67], [2, 3, 1, 65],
  [3, 0, 1.5, 62], [3, 1.5, 0.5, 65], [3, 2, 0.5, 67], [3, 2.5, 1.5, 69],
  [4, 0, 1, 72], [4, 1, 0.5, 69], [4, 1.5, 0.5, 67], [4, 2, 1, 65], [4, 3, 1, 67],
  [5, 0, 2, 64], [5, 3, 0.5, 60], [5, 3.5, 0.5, 62],
  // answer
  [6, 0, 0.5, 62], [6, 0.5, 1, 69], [6, 1.5, 1, 67], [6, 2.5, 1.5, 69],
  [7, 0, 1.5, 74], [7, 1.5, 0.5, 72], [7, 2, 1, 69], [7, 3, 1, 67],
  [8, 0, 1, 69], [8, 1, 0.5, 67], [8, 1.5, 0.5, 65], [8, 2, 1, 64], [8, 3, 1, 65],
  [9, 0, 1, 64], [9, 1, 3, 62],
  // the pickup back into the loop
  [13, 3, 0.5, 60], [13, 3.5, 0.5, 62],
];

export type Stem = "piano" | "pad" | "voice" | "bass" | "drums" | "claps" | "fx";

/**
 * Build the instruments and the mix on an audio context (live or offline), feeding `out`.
 * Returns `bar(i, at)`, which schedules everything that plays in bar i starting at time `at`.
 */
export function createHook(oc: BaseAudioContext, out: AudioNode, mix: Partial<Record<Stem, number>> = {}) {
  const m = (k: Stem) => mix[k] ?? 1;
  const sr = oc.sampleRate;

  // Shared bits: white noise, a hall reverb, a dotted-eighth echo for the voice.
  const noise = oc.createBuffer(1, sr * 2, sr);
  {
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const master = oc.createGain();
  master.gain.value = 0.8;
  const comp = oc.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.ratio.value = 3;
  comp.attack.value = 0.01;
  comp.release.value = 0.25;
  master.connect(comp).connect(out);
  const verb = oc.createConvolver();
  {
    const n = Math.floor(sr * 2.6), ir = oc.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const k = i / sr;
        lp += (Math.random() * 2 - 1 - lp) * 0.35; // a darker, warmer tail
        d[i] = k < 0.018 ? 0 : lp * Math.exp(-k * 2.3);
      }
    }
    verb.buffer = ir;
  }
  const verbIn = oc.createGain();
  verbIn.gain.value = 0.55;
  verbIn.connect(verb).connect(master);
  const echo = oc.createDelay(1.5);
  echo.delayTime.value = BEAT * 0.75;
  const echoFb = oc.createGain();
  echoFb.gain.value = 0.28;
  const echoTone = oc.createBiquadFilter();
  echoTone.type = "lowpass";
  echoTone.frequency.value = 2200;
  const echoOut = oc.createGain();
  echoOut.gain.value = 0.22;
  echo.connect(echoTone).connect(echoFb).connect(echo);
  echoTone.connect(echoOut);
  echoOut.connect(master);
  echoOut.connect(verbIn);

  /** A bus: gain → pan → master, with a reverb send. */
  const bus = (gain: number, send: number, pan = 0, lowpass = 0) => {
    const g = oc.createGain();
    g.gain.value = gain;
    let head: AudioNode = g;
    if (lowpass) {
      const f = oc.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = lowpass;
      g.connect(f);
      head = f;
    }
    const p = oc.createStereoPanner();
    p.pan.value = pan;
    head.connect(p).connect(master);
    if (send) {
      const s = oc.createGain();
      s.gain.value = send;
      head.connect(s).connect(verbIn);
    }
    return g;
  };
  // Levels balanced by measuring each part alone (see docs): kick-and-bass forward, the voice
  // just over the piano, the choir underneath, the claps cracking out of the reverb.
  const pianoBus = bus(0.8 * m("piano"), 0.28 * m("piano"), 0, 3200);
  const padBus = bus(0.66 * m("pad"), 0.7 * m("pad"), 0, 2400);
  const voiceBus = bus(1.8 * m("voice"), 0.35 * m("voice"));
  const voiceEcho = oc.createGain();
  voiceEcho.gain.value = m("voice");
  voiceBus.connect(voiceEcho).connect(echo);
  const bassBus = bus(0.32 * m("bass"), 0.02 * m("bass"), 0, 300);
  const drumBus = bus(1.1 * m("drums"), 0.12 * m("drums"));
  const clapBus = bus(1.9 * m("claps"), 0.55 * m("claps"));
  const fxBus = bus(0.8 * m("fx"), 0.4 * m("fx"));

  const env = (g: AudioParam, at: number, peak: number, attack: number, hold: number, release: number) => {
    g.setValueAtTime(0.0001, at);
    g.exponentialRampToValueAtTime(peak, at + attack);
    g.setValueAtTime(peak, at + attack + hold);
    g.exponentialRampToValueAtTime(0.0001, at + attack + hold + release);
  };
  const osc = (type: OscillatorType, f: number, at: number, end: number, out: AudioNode, detune = 0) => {
    const o = oc.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.detune.value = detune;
    o.connect(out);
    o.start(at);
    o.stop(end);
    return o;
  };
  const burst = (at: number, dur: number, type: BiquadFilterType, f: number, q: number, peak: number, out: AudioNode, attack = 0.002) => {
    const s = oc.createBufferSource();
    s.buffer = noise;
    const flt = oc.createBiquadFilter();
    flt.type = type;
    flt.frequency.value = f;
    flt.Q.value = q;
    const g = oc.createGain();
    env(g.gain, at, peak, attack, 0, dur);
    s.connect(flt).connect(g).connect(out);
    s.start(at, Math.random() * 1.5, dur + attack + 0.05);
  };

  /* Instruments. */
  // Electric piano: a sine with a soft second harmonic, a chorused twin and a bell-like tine.
  const piano = (m: number, at: number, dur: number, vel: number) => {
    const f = hz(m), g = oc.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vel, at + 0.006);
    g.gain.exponentialRampToValueAtTime(vel * 0.35, at + 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur + 0.9);
    g.connect(pianoBus);
    const end = at + dur + 0.95;
    osc("sine", f, at, end, g);
    const h2 = oc.createGain();
    h2.gain.setValueAtTime(0.3, at);
    h2.gain.exponentialRampToValueAtTime(0.01, at + 0.6);
    h2.connect(g);
    osc("sine", f * 2, at, end, h2);
    const tine = oc.createGain();
    tine.gain.setValueAtTime(0.12, at);
    tine.gain.exponentialRampToValueAtTime(0.001, at + 0.18);
    tine.connect(g);
    osc("sine", f * 7.02, at, at + 0.25, tine);
  };
  const chord = (notes: number[], at: number, dur: number, vel: number, roll = 0) =>
    notes.forEach((m, i) => piano(m, at + i * roll, dur, vel * (i === 0 ? 1 : 0.8)));

  // Choir "ooh": detuned saws through two vowel formants, slow swell.
  const formants = (F1: number, F2: number, out: AudioNode) => {
    const a = oc.createBiquadFilter(), b = oc.createBiquadFilter(), sum = oc.createGain();
    a.type = b.type = "bandpass";
    a.frequency.value = F1;
    b.frequency.value = F2;
    a.Q.value = 5;
    b.Q.value = 7;
    const bg = oc.createGain();
    bg.gain.value = 0.6;
    a.connect(sum);
    b.connect(bg).connect(sum);
    sum.connect(out);
    return [a, b] as const;
  };
  const pad = (notes: number[], at: number, dur: number, vel: number) => {
    for (const m of notes) {
      const g = oc.createGain();
      env(g.gain, at, vel, 0.9, Math.max(0, dur - 0.9), 1.4);
      const [a, b] = formants(330, 820, g);
      g.connect(padBus);
      for (const d of [-8, 7]) {
        const o = osc("sawtooth", hz(m), at, at + dur + 1.6, a, d);
        o.connect(b);
      }
    }
  };

  // The voice: a saw and a square through "ah" formants, with a slide between notes and a
  // vibrato that blooms on longer notes.
  let lastVoice = 0;
  const voice = (m: number, at: number, dur: number, vel: number) => {
    const f = hz(m), end = at + dur + 0.35;
    const g = oc.createGain();
    env(g.gain, at, vel, 0.05, Math.max(0, dur - 0.08), 0.3);
    const [a, b] = formants(720, 1180, g);
    const c3 = oc.createBiquadFilter();
    c3.type = "bandpass";
    c3.frequency.value = 2650;
    c3.Q.value = 9;
    const c3g = oc.createGain();
    c3g.gain.value = 0.35;
    c3.connect(c3g).connect(g);
    g.connect(voiceBus);
    const vib = oc.createOscillator(), vd = oc.createGain();
    vib.frequency.value = 5.2;
    vd.gain.setValueAtTime(0, at);
    vd.gain.linearRampToValueAtTime(dur > 0.6 ? f * 0.022 : f * 0.008, at + Math.min(dur, 0.6));
    vib.connect(vd);
    vib.start(at);
    vib.stop(end);
    for (const [type, k] of [["sawtooth", 1], ["square", 0.35]] as const) {
      const o = oc.createOscillator();
      o.type = type;
      const from = lastVoice && at - lastVoice < 0.2 ? lastVoice : f;
      o.frequency.setValueAtTime(from, at);
      o.frequency.exponentialRampToValueAtTime(f, at + 0.07);
      vd.connect(o.frequency);
      const og = oc.createGain();
      og.gain.value = k;
      o.connect(og);
      og.connect(a);
      og.connect(b);
      og.connect(c3);
      o.start(at);
      o.stop(end);
    }
    lastVoice = f;
    // A breath before each phrase.
    burst(at - 0.04, 0.08, "bandpass", 1800, 1.2, 0.02 * vel, voiceBus, 0.02);
  };

  // Sub bass: sine and a soft octave, gently saturated.
  const shaper = oc.createWaveShaper();
  {
    const c = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) {
      const x = (i / 1023) * 2 - 1;
      c[i] = Math.tanh(x * 1.3) / Math.tanh(1.3);
    }
    shaper.curve = c;
  }
  shaper.connect(bassBus);
  const bass = (m: number, at: number, dur: number, vel: number) => {
    const g = oc.createGain();
    env(g.gain, at, vel, 0.012, Math.max(0, dur - 0.15), 0.25);
    g.connect(shaper);
    osc("sine", hz(m), at, at + dur + 0.3, g);
    const o2 = oc.createGain();
    o2.gain.value = 0.25;
    o2.connect(g);
    osc("triangle", hz(m + 12), at, at + dur + 0.3, o2);
  };

  // Stomp: a falling thump with a wooden knock — feet on a stage.
  const stomp = (at: number, vel: number) => {
    const g = oc.createGain();
    env(g.gain, at, vel, 0.003, 0.02, 0.38);
    g.connect(drumBus);
    const o = oc.createOscillator();
    o.frequency.setValueAtTime(115, at);
    o.frequency.exponentialRampToValueAtTime(43, at + 0.14);
    o.connect(g);
    o.start(at);
    o.stop(at + 0.5);
    burst(at, 0.09, "lowpass", 320, 0.8, vel * 0.6, drumBus);
    burst(at, 0.06, "bandpass", 190, 2.2, vel * 0.5, drumBus);
  };
  // Clap: a crowd — three quick bursts and a tail, twice, a hair apart and spread left/right.
  const clapL = oc.createStereoPanner(), clapR = oc.createStereoPanner();
  clapL.pan.value = -0.35;
  clapR.pan.value = 0.35;
  clapL.connect(clapBus);
  clapR.connect(clapBus);
  const clap = (at: number, vel: number) => {
    for (const [out, off] of [[clapL, 0], [clapR, 0.009]] as const) {
      for (let k = 0; k < 3; k++) burst(at + off + k * 0.011, 0.012, "bandpass", 1250 + k * 80, 1.1, vel, out, 0.001);
      burst(at + off + 0.03, 0.2, "bandpass", 1150, 0.9, vel * 0.55, out, 0.002);
    }
  };
  const shaker = (at: number, vel: number) => burst(at, 0.06, "highpass", 6500, 0.7, vel, drumBus, 0.012);
  const riser = (a: number, b: number, vel: number) => {
    const s = oc.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    const f = oc.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 2;
    f.frequency.setValueAtTime(400, a);
    f.frequency.exponentialRampToValueAtTime(6000, b);
    const g = oc.createGain();
    g.gain.setValueAtTime(0.0001, a);
    g.gain.exponentialRampToValueAtTime(vel, b - 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, b + 0.05);
    s.connect(f).connect(g).connect(fxBus);
    s.start(a);
    s.stop(b + 0.1);
  };

  /* The arrangement, a bar at a time. */
  const bar = (i: number, at: number) => {
    const tb = (beat: number) => at + beat * BEAT;
    const ch = CHORDS[i];
    const groove = i >= 2 && i <= 9;
    const breakdown = i === 10 || i === 11;
    const build = i >= 12;
    // Vinyl crackle over the intro.
    if (i === 0) for (let k = 0; k < 90; k++) burst(at + Math.random() * BAR * 2, 0.004, "highpass", 3000, 0.7, 0.05 + Math.random() * 0.08, fxBus, 0.001);
    // Piano: rolled whole notes in the intro and breakdown; pushing the off-beats in the groove.
    if (!groove && !build) chord(ch.piano, at, 3.6, i < 2 ? 0.16 : 0.13, 0.045);
    else {
      chord(ch.piano, at, 1.4, 0.15, 0.012);
      chord(ch.sus && i % 2 ? ch.sus : ch.piano.slice(1), tb(1.5), 0.6, 0.09, 0.008);
      chord(ch.sus ?? ch.piano.slice(1), tb(2.5), 0.45, 0.08, 0.008);
      chord(ch.piano.slice(1), tb(3.5), 0.5, 0.07, 0.008);
    }
    // Choir: always there, bigger in the breakdown.
    pad(ch.pad, at, BAR, breakdown ? 0.11 : i < 2 ? 0.06 : 0.07);
    // Bass from the groove on: root, and a push into the next bar.
    if (i >= 2 && !breakdown) {
      bass(ch.bass, at, BEAT * 2.4, 0.5);
      bass(ch.bass, tb(2.5), BEAT * 0.9, 0.38);
      bass(ch.bass + (i % 2 ? 7 : 12), tb(3.5), BEAT * 0.45, 0.3);
    } else if (breakdown) bass(ch.bass, at, BAR * 0.9, 0.35);
    // Drums.
    if (groove) {
      stomp(tb(0), 0.95);
      stomp(tb(2), 0.9);
      if (i % 2) stomp(tb(3.75), 0.45);
      clap(tb(1), 0.55);
      clap(tb(3), 0.6);
      for (let k = 0; k < 8; k++) shaker(tb(k / 2), k % 2 ? 0.05 : 0.03);
    } else if (breakdown) stomp(tb(0), 0.6);
    else if (build) {
      for (let k = 0; k < 4; k++) stomp(tb(k), 0.75 + (i - 12) * 0.1);
      clap(tb(1), 0.5);
      clap(tb(3), 0.55);
      if (i === 13) for (let k = 4; k < 8; k++) clap(tb(k / 2), 0.3 + (k - 4) * 0.08);
    }
    // The intro's lift into the groove, and the build's into the loop.
    if (i === 1) {
      riser(tb(2), at + BAR, 0.12);
      clap(tb(3), 0.35);
      clap(tb(3.5), 0.45);
    }
    if (i === 12) riser(at, at + BAR * 2, 0.14);
    // The hook (and, in the breakdown, a softer echo of the call an octave down).
    for (const [b, beat, len, n] of HOOK) if (b === i) voice(n, tb(beat), len * BEAT, 0.3);
    if (breakdown) for (const [b, beat, len, n] of HOOK.slice(0, 8)) if (b + 8 === i) voice(n - 12, tb(beat), len * BEAT, 0.16);
  };
  return { bar };
}

/** Bar after bar i (the intro plays once, then bars 3–14 loop). */
export const nextBar = (i: number) => (i + 1 >= BARS ? LOOP_FROM : i + 1);
export const HOOK_BAR = BAR;

/** Render the intro and one full loop offline (for previews and tests). */
export async function renderHook(sampleRate = 32000, mix: Partial<Record<Stem, number>> = {}) {
  const bars = BARS + (BARS - LOOP_FROM);
  const oc = new OfflineAudioContext(2, Math.ceil((T0 + bars * BAR + 3.5) * sampleRate), sampleRate);
  const h = createHook(oc, oc.destination, mix);
  // Schedule each bar ~3 s ahead, as the live player does (so the graph stays small).
  for (let k = 0, i = 0; k < bars; k++, i = nextBar(i)) {
    const at = T0 + k * BAR, when = at - 3, bi = i;
    if (when <= 0) h.bar(bi, at);
    else
      oc.suspend(Math.round(when * 100) / 100).then(() => {
        h.bar(bi, at);
        oc.resume();
      });
  }
  return oc.startRendering();
}

const PREF = "urbanpulse:introMusic";

/** The hook on the loading screen, played live: bars are scheduled a few seconds ahead. */
export class IntroMusic {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private timer = 0;
  private gestureBound = false;
  private stopped = false;
  /** Called when it starts or stops making sound (for the 🎵 button). */
  onChange: ((playing: boolean) => void) | null = null;

  static get enabled() {
    try {
      return localStorage.getItem(PREF) !== "off";
    } catch {
      return true;
    }
  }
  static set enabled(on: boolean) {
    try {
      localStorage.setItem(PREF, on ? "on" : "off");
    } catch {
      /* storage unavailable */
    }
  }

  get playing() {
    return !!this.ctx && this.ctx.state === "running" && !this.stopped;
  }

  /** Start (fading in). If the browser wants a tap first, it starts on the first tap or key. */
  play() {
    if (this.stopped || this.ctx || !IntroMusic.enabled || typeof window === "undefined") return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    const g = (this.gain = ctx.createGain());
    g.gain.value = 0.0001;
    g.connect(ctx.destination);
    const hook = createHook(ctx, g);
    // Look-ahead scheduler: keep ~3 s of bars queued (generous, so a busy main thread while the
    // city loads can't make it stutter). While the context waits for a tap, time stands still.
    let i = 0, at = 0;
    const pump = () => {
      if (!this.ctx) return;
      if (at === 0) at = ctx.currentTime + 0.15;
      while (at < ctx.currentTime + 3) {
        hook.bar(i, at);
        at += HOOK_BAR;
        i = nextBar(i);
      }
    };
    const go = () => {
      if (this.ctx !== ctx || this.stopped) return;
      pump();
      if (!this.timer) this.timer = window.setInterval(pump, 400);
      const now = ctx.currentTime;
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
      g.gain.exponentialRampToValueAtTime(0.75, now + 1.5);
      this.onChange?.(true);
    };
    if (ctx.state === "running") go();
    else {
      ctx.resume().then(() => ctx.state === "running" && go()).catch(() => {});
      this.waitForGesture(() => ctx.resume().then(go).catch(() => {}));
    }
  }

  private waitForGesture(go: () => void) {
    if (this.gestureBound) return;
    this.gestureBound = true;
    const once = () => {
      window.removeEventListener("pointerdown", once, true);
      window.removeEventListener("keydown", once, true);
      window.removeEventListener("touchstart", once, true);
      this.gestureBound = false;
      go();
    };
    window.addEventListener("pointerdown", once, true);
    window.addEventListener("keydown", once, true);
    window.addEventListener("touchstart", once, true);
  }

  /** Fade out and stop. */
  fadeOut(seconds = 3) {
    this.stopped = true;
    const ctx = this.ctx, g = this.gain;
    this.ctx = null;
    this.gain = null;
    window.clearInterval(this.timer);
    this.timer = 0;
    this.onChange?.(false);
    if (!ctx || !g) return;
    const now = ctx.currentTime;
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    window.setTimeout(() => ctx.close().catch(() => {}), seconds * 1000 + 150);
  }

  /** The 🎵 button: off (remembered) or back on. Returns whether it's now on. */
  toggle() {
    if (IntroMusic.enabled && !this.stopped) {
      IntroMusic.enabled = false;
      this.fadeOut(0.6);
      return false;
    }
    IntroMusic.enabled = true;
    this.stopped = false;
    this.play();
    return true;
  }
}
