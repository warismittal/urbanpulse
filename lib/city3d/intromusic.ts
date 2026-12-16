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
 * The site plays a pre-rendered loop of it (`public/music/pulse.mp3`, made with `renderHook`) for
 * the whole session — see lib/music.ts. If that file can't be fetched, lib/music.ts plays this
 * live instead with `createHook`.
 *
 * To re-make the file after changing the music: in a browser, `await renderHook(44100)`, write the
 * buffer out as 16-bit PCM, and encode it (e.g. `ffmpeg -f s16le -ar 44100 -ac 2 -i hook.pcm
 * -c:a libmp3lame -b:a 128k public/music/pulse.mp3`). LOOP_START / LOOP_END are copied into
 * lib/music.ts.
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
  // Seeded randomness (re-seeded each bar), so a bar sounds the same every time round the loop.
  let seed = 1;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };

  // Shared bits: white noise, a hall reverb, a dotted-eighth echo for the voice.
  const noise = oc.createBuffer(1, sr * 2, sr);
  {
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1;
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
        lp += (rnd() * 2 - 1 - lp) * 0.35; // a darker, warmer tail
        d[i] = k < 0.018 ? 0 : lp * Math.exp(-k * 2.3);
      }
    }
    verb.buffer = ir;
  }
  const verbIn = oc.createGain();
  verbIn.gain.value = 0.62;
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
    s.start(at, rnd() * 1.5, dur + attack + 0.05);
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
  const voice = (m: number, at: number, dur: number, vel: number, deep = true) => {
    const f = hz(m), end = at + dur + 0.35;
    const g = oc.createGain();
    env(g.gain, at, vel, 0.05, Math.max(0, dur - 0.08), 0.3);
    // A dark, round "oh" for the low baritone lead; a brighter "ah" for the high answer.
    const [a, b] = deep ? formants(560, 960, g) : formants(720, 1180, g);
    const c3 = oc.createBiquadFilter();
    c3.type = "bandpass";
    c3.frequency.value = 2650;
    c3.Q.value = 9;
    const c3g = oc.createGain();
    c3g.gain.value = 0.35;
    c3.connect(c3g).connect(g);
    g.connect(voiceBus);
    const vib = oc.createOscillator(), vd = oc.createGain();
    vib.frequency.value = deep ? 4.6 : 5.2;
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
    seed = 1 + i * 7919;
    const tb = (beat: number) => at + beat * BEAT;
    const ch = CHORDS[i];
    const groove = i >= 2 && i <= 9;
    const breakdown = i === 10 || i === 11;
    const build = i >= 12;
    // Vinyl crackle over the intro.
    if (i === 0) for (let k = 0; k < 90; k++) burst(at + rnd() * BAR * 2, 0.004, "highpass", 3000, 0.7, 0.05 + rnd() * 0.08, fxBus, 0.001);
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
      clap(tb(1) + 0.012, 0.45);
      clap(tb(3) + 0.012, 0.5);
      for (let k = 0; k < 8; k++) shaker(tb(k / 2) + (k % 2 ? 0.035 : 0), k % 2 ? 0.04 : 0.025); // a lazy swing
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
    // The lead is sung low, a husky baritone an octave down; the breakdown answers it softly, up high.
    for (const [b, beat, len, n] of HOOK) if (b === i) {
      voice(n - 12, tb(beat), len * BEAT, 0.42);
      burst(tb(beat), len * BEAT * 0.9, "bandpass", 1400, 0.9, 0.012, voiceBus, 0.04); // breath under the note
    }
    if (breakdown) for (const [b, beat, len, n] of HOOK.slice(0, 8)) if (b + 8 === i) voice(n, tb(beat), len * BEAT, 0.13, false);
  };
  return { bar };
}

/** Bar after bar i (the intro plays once, then bars 3–14 loop). */
export const nextBar = (i: number) => (i + 1 >= BARS ? LOOP_FROM : i + 1);
export const HOOK_BAR = BAR;

/**
 * Render offline: the intro, one full loop, and the first three loop bars again. The music file
 * (`public/music/pulse.mp3`) is made from this: play it from the top once, then loop between
 * `LOOP_START` and `LOOP_END` — two bars into the loop, where the reverb from before has died
 * away (so both points sound the same), and whatever tiny offset an mp3 decoder adds at the
 * front shifts both alike: the join stays seamless.
 */
export async function renderHook(sampleRate = 32000, mix: Partial<Record<Stem, number>> = {}) {
  const order = [...Array.from({ length: BARS }, (_, i) => i), LOOP_FROM, LOOP_FROM + 1, LOOP_FROM + 2];
  const oc = new OfflineAudioContext(2, Math.ceil((T0 + order.length * BAR) * sampleRate), sampleRate);
  const h = createHook(oc, oc.destination, mix);
  // Schedule each bar ~3 s ahead, as the live player does (so the graph stays small).
  order.forEach((bi, k) => {
    const at = T0 + k * BAR, when = at - 3;
    if (when <= 0) h.bar(bi, at);
    else
      oc.suspend(Math.round(when * 100) / 100).then(() => {
        h.bar(bi, at);
        oc.resume();
      });
  });
  return oc.startRendering();
}
/** Loop points in the rendered file (seconds). */
export const LOOP_START = T0 + (LOOP_FROM + 2) * BAR;
export const LOOP_END = T0 + (BARS + 2) * BAR;
