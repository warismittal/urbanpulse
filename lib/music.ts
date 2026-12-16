/**
 * Background music for the whole session: "Pulse", UrbanPulse's own hook (see
 * lib/city3d/intromusic.ts for how it's made).
 *
 * It plays a pre-rendered loop (`public/music/pulse.mp3`, ~0.9 MB) through a single Web Audio
 * buffer source — the intro once, then a seamless loop — so it costs almost nothing to play and
 * can't stutter while the city loads or a game runs. (If the file can't be fetched it falls back
 * to synthesising the same music live.)
 *
 *  - Starts on the first tap or key (browsers allow no sound before that) and keeps playing
 *    across pages for the rest of the session.
 *  - Full level on the loading screen, a softer bed once you're in the city, and it dips under a
 *    game or book (`duck`). Pauses while the tab is hidden.
 *  - On/off and volume are remembered (the 🎵 button in the top bar).
 */
const SRC = "/music/pulse.mp3";
const LOOP_START = 12.9; // = intromusic LOOP_START (T0 + 4 bars at 75 BPM)
const LOOP_END = 51.3; // = intromusic LOOP_END (T0 + 16 bars)
const PREF = "urbanpulse:music";

export type MusicScene = "loading" | "city";
const SCENE_LEVEL: Record<MusicScene, number> = { loading: 1, city: 0.5 };
const DUCK = 0.2;

export interface MusicState {
  enabled: boolean;
  playing: boolean;
  /** Waiting for a tap to be allowed to start. */
  waiting: boolean;
  volume: number;
}

class Music {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private src: AudioBufferSourceNode | null = null;
  private buffer: Promise<AudioBuffer | null> | null = null;
  private live: { stop: () => void } | null = null;
  private scene: MusicScene = "city";
  private ducks = new Set<string>();
  private listeners = new Set<(s: MusicState) => void>();
  private gestureBound = false;
  state: MusicState;

  constructor() {
    let enabled = true, volume = 0.7;
    try {
      const p = JSON.parse(localStorage.getItem(PREF) || "{}");
      if (p.enabled === false) enabled = false;
      if (typeof p.volume === "number") volume = Math.min(1, Math.max(0, p.volume));
    } catch {
      /* defaults */
    }
    this.state = { enabled, playing: false, waiting: false, volume };
    document.addEventListener("visibilitychange", () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend().catch(() => {});
      else if (this.state.enabled && this.state.playing) this.ctx.resume().catch(() => {});
    });
  }

  subscribe(fn: (s: MusicState) => void) {
    this.listeners.add(fn);
    fn(this.state);
    return () => {
      this.listeners.delete(fn);
    };
  }
  private set(patch: Partial<MusicState>) {
    this.state = { ...this.state, ...patch };
    try {
      localStorage.setItem(PREF, JSON.stringify({ enabled: this.state.enabled, volume: this.state.volume }));
    } catch {
      /* storage unavailable */
    }
    for (const fn of this.listeners) fn(this.state);
  }

  private target() {
    return this.state.volume * SCENE_LEVEL[this.scene] * (this.ducks.size ? DUCK : 1) * 0.8;
  }
  private ramp(seconds: number) {
    const ctx = this.ctx, g = this.gain;
    if (!ctx || !g) return;
    const now = ctx.currentTime;
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, this.target()), now + seconds);
  }

  /** Fetch and decode the loop (once). */
  private load(ctx: AudioContext) {
    this.buffer ??= fetch(SRC)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => ctx.decodeAudioData(b))
      .catch(() => null);
    return this.buffer;
  }

  /** Start (if it's switched on). Safe to call again; before a tap it just waits for one. */
  start() {
    if (!this.state.enabled || typeof window === "undefined") return;
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = 0.0001;
      this.gain.connect(this.ctx.destination);
    }
    const ctx = this.ctx;
    void this.load(ctx).then((buf) => {
      if (!this.state.enabled || this.ctx !== ctx || this.src || this.live) return;
      if (buf) {
        const src = (this.src = ctx.createBufferSource());
        src.buffer = buf;
        src.loop = true;
        src.loopStart = Math.min(LOOP_START, buf.duration - 1);
        src.loopEnd = Math.min(LOOP_END, buf.duration);
        src.connect(this.gain!);
        src.start();
      } else this.startLive(ctx);
      this.kick();
    });
    this.kick();
  }

  /** No file? Play the same music synthesised live. */
  private startLive(ctx: AudioContext) {
    let stopped = false, timer = 0;
    this.live = {
      stop: () => {
        stopped = true;
        window.clearInterval(timer);
      },
    };
    void import("./city3d/intromusic").then(({ createHook, nextBar, HOOK_BAR }) => {
      if (stopped || this.ctx !== ctx) return;
      const hook = createHook(ctx, this.gain!);
      let i = 0, at = 0;
      const pump = () => {
        if (at === 0) at = ctx.currentTime + 0.15;
        while (at < ctx.currentTime + 3) {
          hook.bar(i, at);
          at += HOOK_BAR;
          i = nextBar(i);
        }
      };
      pump();
      timer = window.setInterval(pump, 400);
    });
  }

  /** Get the context running (now if allowed, else on the next tap or key) and fade in. */
  private kick() {
    const ctx = this.ctx;
    if (!ctx) return;
    const go = () => {
      if (this.ctx !== ctx || !this.state.enabled) return;
      if (ctx.state !== "running") return;
      this.ramp(1.5);
      if (!this.state.playing || this.state.waiting) this.set({ playing: true, waiting: false });
    };
    if (ctx.state === "running") return go();
    if (document.hidden) return;
    ctx.resume().then(go).catch(() => {});
    if (!this.state.waiting) this.set({ waiting: true });
    if (this.gestureBound) return;
    this.gestureBound = true;
    const once = () => {
      window.removeEventListener("pointerdown", once, true);
      window.removeEventListener("keydown", once, true);
      window.removeEventListener("touchstart", once, true);
      this.gestureBound = false;
      this.ctx?.resume().then(go).catch(() => {});
    };
    window.addEventListener("pointerdown", once, true);
    window.addEventListener("keydown", once, true);
    window.addEventListener("touchstart", once, true);
  }

  private tap: MediaStreamAudioDestinationNode | null = null;
  /** The music as an audio track (for filming clips with sound), if it's playing. */
  captureTrack(): MediaStreamTrack | null {
    const ctx = this.ctx, g = this.gain;
    if (!ctx || !g || ctx.state !== "running") return null;
    if (!this.tap || this.tap.context !== ctx) {
      this.tap = ctx.createMediaStreamDestination();
      g.connect(this.tap);
    }
    return this.tap.stream.getAudioTracks()[0] ?? null;
  }

  /** Loading screen (full) or in the city / elsewhere (a softer bed). */
  setScene(s: MusicScene) {
    if (this.scene === s) return;
    this.scene = s;
    this.ramp(s === "city" ? 4 : 1);
  }
  /** Dip under a game, a book or a call (each reason separately; it comes back when none is left). */
  duck(on: boolean, reason = "game") {
    const was = this.ducks.size > 0;
    if (on) this.ducks.add(reason);
    else this.ducks.delete(reason);
    if (was !== this.ducks.size > 0) this.ramp(on ? 0.6 : 1.5);
  }

  setVolume(v: number) {
    this.set({ volume: Math.min(1, Math.max(0, v)) });
    this.ramp(0.15);
  }

  setEnabled(on: boolean) {
    if (on === this.state.enabled) return;
    this.set({ enabled: on });
    if (on) {
      this.start();
      return;
    }
    // Off: fade, then release the audio device (the decoded loop is kept for next time).
    const ctx = this.ctx, g = this.gain, src = this.src, live = this.live;
    this.ctx = null;
    this.gain = null;
    this.src = null;
    this.live = null;
    this.set({ playing: false, waiting: false });
    if (!ctx || !g) return;
    const now = ctx.currentTime;
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
    window.setTimeout(() => {
      live?.stop();
      try {
        src?.stop();
      } catch {
        /* already stopped */
      }
      ctx.close().catch(() => {});
    }, 700);
  }
  toggle() {
    this.setEnabled(!this.state.enabled);
  }
}

let instance: Music | null = null;
/** The session's music (null on the server). */
export function getMusic(): Music | null {
  if (typeof window === "undefined") return null;
  return (instance ??= new Music());
}
