"use client";
/**
 * Pulse GP — the 3D racer at the Game Zone's racing cabinets (see lib/games/racer3d.ts).
 *
 * Pick Race (against five rivals) or Time Trial, and a difficulty; then lights out and away.
 * Keys: ↑/W throttle, ↓/S brake & reverse, ←/→ or A/D steer, Space nitro, Shift handbrake drift,
 * C camera, R back on track, P pause, M mute. Touch: the pads along the bottom.
 */
import { useEffect, useRef, useState } from "react";
import { PulseGP, type Difficulty, type RaceHud, type RaceMode } from "@/lib/games/racer3d";
import { LAPS, formatTime, loadRecord } from "@/lib/games/pulsegp";
import { TRACKS, trackDef } from "@/lib/games/racetrack";

type Keys = PulseGP["keys"];

function savedCar() {
  try {
    const c = JSON.parse(localStorage.getItem("urbanpulse:car") || "{}");
    return { paint: typeof c.paint === "string" ? c.paint : "#c8102e", rim: typeof c.rim === "string" ? c.rim : "#b08a52" };
  } catch {
    return { paint: "#c8102e", rim: "#b08a52" };
  }
}

const ord = (n: number) => `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"}`;

export default function Racer3D({ onClose }: { onClose?: () => void }) {
  const [setup, setSetup] = useState<{ mode: RaceMode; difficulty: Difficulty; track: string } | null>(null);
  if (!setup) return <Menu onStart={setSetup} onClose={onClose} />;
  return <Race key={`${setup.mode}-${setup.difficulty}-${setup.track}`} mode={setup.mode} difficulty={setup.difficulty} track={setup.track} onMenu={() => setSetup(null)} />;
}

/** The track's outline for the picker (a small SVG path). */
const outline = (id: string) => {
  const c = trackDef(id).ctrl;
  const xs = c.map((p) => p[0]), zs = c.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const k = 40 / Math.max(x1 - x0, z1 - z0);
  return "M" + c.map((p) => `${((p[0] - x0) * k + 4).toFixed(1)},${((p[1] - z0) * k + 4).toFixed(1)}`).join("L") + "Z";
};
const LAST_TRACK = "urbanpulse:pulsegp:track";

function Menu({ onStart, onClose }: { onStart: (s: { mode: RaceMode; difficulty: Difficulty; track: string }) => void; onClose?: () => void }) {
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [track, setTrack] = useState(() => {
    try {
      return localStorage.getItem(LAST_TRACK) || "pulse";
    } catch {
      return "pulse";
    }
  });
  const record = typeof window === "undefined" ? { best: 0, wins: 0, races: 0 } : loadRecord(track);
  const def = trackDef(track);
  const pick = (id: string) => {
    setTrack(id);
    try {
      localStorage.setItem(LAST_TRACK, id);
    } catch {
      /* storage unavailable */
    }
  };
  return (
    <div className="flex h-full w-full items-center justify-center overflow-auto bg-[radial-gradient(ellipse_at_top,#3a1d4a,#0b0b12_70%)] p-4 text-white">
      <div className="w-full max-w-md">
        <div className="text-center">
          <div className="text-[12px] font-semibold uppercase tracking-[0.3em] text-pink-300/80">Waris Game Zone</div>
          <div className="mt-1 bg-gradient-to-r from-pink-400 to-cyan-300 bg-clip-text text-[40px] font-black italic leading-none text-transparent">PULSE GP</div>
          <div className="mt-2 text-[13px] text-white/70">
            {LAPS} laps of <b className="text-white">{def.name}</b>. {def.blurb} Your city car&apos;s paint, five rivals, lights out.
          </div>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2 text-center">
          <Stat label="Best lap" value={record.best ? formatTime(record.best) : "—"} />
          <Stat label="Wins" value={String(record.wins)} />
          <Stat label="Races" value={String(record.races)} />
        </div>
        <div className="mt-5 text-[11px] font-semibold uppercase tracking-[0.2em] text-white/50">Circuit</div>
        <div className="mt-2 grid grid-cols-5 gap-1.5">
          {TRACKS.map((t) => (
            <button key={t.id} title={t.blurb} className={"flex flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[9.5px] font-semibold leading-tight " + (track === t.id ? "bg-white text-black" : "bg-white/10 text-white")} onClick={() => pick(t.id)}>
              <svg viewBox="0 0 48 48" className="h-8 w-8">
                <path d={outline(t.id)} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
              </svg>
              <span className="text-center">{t.name}</span>
            </button>
          ))}
        </div>
        <div className="mt-5 text-[11px] font-semibold uppercase tracking-[0.2em] text-white/50">Difficulty</div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {(["easy", "normal", "hard"] as const).map((d) => (
            <button key={d} className={"rounded-xl px-3 py-2 text-[13px] font-semibold capitalize " + (difficulty === d ? "bg-white text-black" : "bg-white/10 text-white")} onClick={() => setDifficulty(d)}>
              {d}
            </button>
          ))}
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button className="rounded-xl bg-gradient-to-r from-pink-500 to-orange-400 px-4 py-3 text-[15px] font-bold shadow-lg active:scale-95" onClick={() => onStart({ mode: "race", difficulty, track })}>
            🏁 Race
          </button>
          <button className="rounded-xl bg-white/12 px-4 py-3 text-[15px] font-bold ring-1 ring-white/20 active:scale-95" onClick={() => onStart({ mode: "trial", difficulty, track })}>
            ⏱ Time trial
          </button>
        </div>
        <div className="mt-5 rounded-xl bg-white/5 p-3 text-[12px] leading-5 text-white/70">
          <b className="text-white">Drive:</b> ↑/W throttle · ↓/S brake · ←/→ steer · <b>Space</b> nitro · <b>Shift</b> handbrake drift (refills nitro) · <b>C</b> camera · <b>R</b> back on track · <b>P</b> pause · <b>M</b> mute
        </div>
        {onClose ? (
          <button className="mt-3 w-full rounded-xl px-4 py-2 text-[13px] text-white/60" onClick={onClose}>
            Leave the cabinet
          </button>
        ) : null}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white/8 px-2 py-2 ring-1 ring-white/10">
      <div className="font-mono text-[15px] font-bold">{value}</div>
      <div className="text-[10px] uppercase tracking-widest text-white/50">{label}</div>
    </div>
  );
}

const KEYMAP: Record<string, keyof Keys> = {
  arrowleft: "left",
  a: "left",
  arrowright: "right",
  d: "right",
  arrowup: "up",
  w: "up",
  arrowdown: "down",
  s: "down",
  " ": "nitro",
  shift: "drift",
};

function Race({ mode, difficulty, track, onMenu }: { mode: RaceMode; difficulty: Difficulty; track: string; onMenu: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const mini = useRef<HTMLCanvasElement>(null);
  const game = useRef<PulseGP | null>(null);
  const [hud, setHud] = useState<RaceHud | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    let g: PulseGP;
    try {
      const car = savedCar();
      g = new PulseGP(cv, { mode, difficulty, track, paint: car.paint, rim: car.rim, onHud: setHud, mini: mini.current });
    } catch {
      // No WebGL here: say so (from a callback, not during the effect).
      const t = window.setTimeout(() => setFailed(true), 0);
      return () => window.clearTimeout(t);
    }
    game.current = g;
    const down = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const m = KEYMAP[k];
      if (m) {
        e.preventDefault();
        g.key(m, true);
        return;
      }
      if (e.repeat) return;
      if (k === "c") g.toggleCam();
      else if (k === "p") g.togglePause();
      else if (k === "r") g.resetCar();
      else if (k === "m") g.toggleMute();
    };
    const up = (e: KeyboardEvent) => {
      const m = KEYMAP[e.key.toLowerCase()];
      if (m) g.key(m, false);
    };
    const blur = () => (["left", "right", "up", "down", "nitro", "drift"] as const).forEach((k) => g.key(k, false));
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      g.dispose();
      game.current = null;
    };
  }, [mode, difficulty, track]);

  const pad = (k: keyof Keys, label: string, cls = "") => (
    <button
      className={"select-none touch-none rounded-2xl bg-white/15 px-4 py-3 text-[17px] font-bold text-white backdrop-blur active:bg-white/35 " + cls}
      onPointerDown={(e) => {
        e.preventDefault();
        game.current?.key(k, true);
      }}
      onPointerUp={() => game.current?.key(k, false)}
      onPointerLeave={() => game.current?.key(k, false)}
      onPointerCancel={() => game.current?.key(k, false)}
    >
      {label}
    </button>
  );

  const h = hud;
  return (
    <div className="flex h-full w-full flex-col bg-black text-white">
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <canvas ref={ref} className="absolute inset-0 h-full w-full" />
        {failed ? <div className="absolute inset-0 grid place-items-center text-[14px] text-white/70">3D graphics aren&apos;t available in this browser.</div> : null}
        {/* Top left: position, lap, times. */}
        {h ? (
          <div className="pointer-events-none absolute left-3 top-3 flex gap-3 drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">
            {mode === "race" ? (
              <div className="rounded-xl bg-black/45 px-3 py-1.5 text-center">
                <div className="text-[30px] font-black italic leading-none">
                  P{h.pos}
                  <span className="text-[14px] font-semibold not-italic text-white/60">/{h.of}</span>
                </div>
              </div>
            ) : null}
            <div className="rounded-xl bg-black/45 px-3 py-1.5 font-mono text-[12px] leading-[18px]">
              <div>
                LAP <b className="text-[15px]">{h.lap}</b>/{h.laps}
              </div>
              <div>NOW {formatTime(h.lapTime)}</div>
              <div className="text-white/70">BEST {formatTime(h.best)}</div>
              <div className="text-white/50">TOTAL {formatTime(h.total)}</div>
            </div>
          </div>
        ) : null}
        {/* Right: the map (always mounted: the game draws into it) and the standings. */}
        <div className={"pointer-events-none absolute right-3 top-3 flex flex-col items-end gap-2 " + (h ? "" : "invisible")}>
          <canvas ref={mini} width={160} height={160} className="h-[110px] w-[110px] rounded-xl bg-black/35 sm:h-[140px] sm:w-[140px]" />
          {h && mode === "race" ? (
            <div className="hidden rounded-xl bg-black/45 px-2 py-1.5 text-[11px] sm:block">
              {h.standings.map((s, i) => (
                <div key={s.name} className={"flex items-center gap-1.5 leading-[17px] " + (s.me ? "font-bold text-amber-200" : "text-white/85")}>
                  <span className="w-3 text-right font-mono text-white/60">{i + 1}</span>
                  <span className="h-2.5 w-1 rounded" style={{ background: s.color }} />
                  <span className="w-12 truncate">{s.name}</span>
                  <span className="w-14 text-right font-mono text-white/60">{s.gap}</span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
        {/* Bottom right: speed, gear, nitro. */}
        {h ? (
          <div className="pointer-events-none absolute bottom-3 right-3 rounded-2xl bg-black/45 px-4 py-2 text-right drop-shadow">
            <div className="flex items-end justify-end gap-2">
              <div className="font-mono text-[38px] font-black italic leading-none">{h.kmh}</div>
              <div className="pb-1 text-[10px] tracking-widest text-white/60">KM/H</div>
              <div className="ml-1 rounded-md bg-white/15 px-2 py-0.5 font-mono text-[20px] font-bold">{h.gear}</div>
            </div>
            <div className="mt-1.5 h-2 w-40 overflow-hidden rounded-full bg-white/15">
              <div className="h-2 rounded-full bg-gradient-to-r from-cyan-300 to-blue-500" style={{ width: `${Math.round(h.nitro * 100)}%` }} />
            </div>
            <div className="mt-0.5 text-[9px] tracking-[0.25em] text-cyan-200/80">NITRO · SPACE</div>
          </div>
        ) : null}
        {/* Start lights, banners, wrong way, pause. */}
        {h && h.phase === "grid" ? (
          <div className="pointer-events-none absolute left-1/2 top-[18%] flex -translate-x-1/2 gap-2 rounded-2xl bg-black/60 px-4 py-3">
            {[0, 1, 2, 3, 4].map((k) => (
              <div key={k} className={"h-8 w-8 rounded-full border-2 border-black/60 " + (k < h.lights ? "bg-red-500 shadow-[0_0_18px_#ff2a2a]" : "bg-[#2a0a0a]")} />
            ))}
          </div>
        ) : null}
        {h?.banner ? (
          <div className="pointer-events-none absolute left-1/2 top-[30%] -translate-x-1/2 whitespace-nowrap text-[30px] font-black italic tracking-tight drop-shadow-[0_3px_6px_rgba(0,0,0,0.9)] sm:text-[44px]">{h.banner}</div>
        ) : null}
        {h?.wrong ? <div className="pointer-events-none absolute left-1/2 top-[45%] -translate-x-1/2 rounded-xl bg-red-600/85 px-5 py-2 text-[22px] font-black">WRONG WAY</div> : null}
        {h?.paused ? (
          <div className="absolute inset-0 grid place-items-center bg-black/55">
            <div className="flex flex-col gap-2 text-center">
              <div className="text-[26px] font-black">Paused</div>
              <button className="rounded-xl bg-white px-5 py-2 font-semibold text-black" onClick={() => game.current?.togglePause()}>
                Resume
              </button>
              <button className="rounded-xl bg-white/15 px-5 py-2 font-semibold" onClick={() => game.current?.restart()}>
                Restart
              </button>
              <button className="rounded-xl bg-white/15 px-5 py-2 font-semibold" onClick={onMenu}>
                Menu
              </button>
            </div>
          </div>
        ) : null}
        {h?.results ? (
          <div className="absolute inset-0 grid place-items-center bg-black/60 p-3">
            <div className="w-full max-w-sm rounded-2xl bg-[#14151b]/95 p-4 ring-1 ring-white/10">
              <div className="text-center text-[24px] font-black italic">{mode === "trial" ? "Time trial" : h.pos === 1 ? "🏆 Victory!" : `You finished ${ord(h.pos)}`}</div>
              <div className="mt-3 space-y-1">
                {h.results.map((r) => (
                  <div key={r.name} className={"flex items-center gap-2 rounded-lg px-2 py-1 text-[13px] " + (r.me ? "bg-amber-300/15 font-bold text-amber-100" : "")}>
                    <span className="w-5 font-mono text-white/60">{r.pos}</span>
                    <span className="h-3 w-1.5 rounded" style={{ background: r.color }} />
                    <span className="flex-1">{r.name}</span>
                    <span className="font-mono text-white/70">{r.time != null ? formatTime(r.time) : "—"}</span>
                    <span className="w-20 text-right font-mono text-[11px] text-white/45">{r.best ? formatTime(r.best) : ""}</span>
                  </div>
                ))}
              </div>
              <div className="mt-2 text-center font-mono text-[11px] text-white/50">
                Your best lap ever: {formatTime(h.record.best)} · Wins {h.record.wins}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button className="rounded-xl bg-white px-4 py-2 font-semibold text-black" onClick={() => game.current?.restart()}>
                  Race again
                </button>
                <button className="rounded-xl bg-white/15 px-4 py-2 font-semibold" onClick={onMenu}>
                  Menu
                </button>
              </div>
            </div>
          </div>
        ) : null}
        {/* Small buttons. */}
        <div className="absolute bottom-3 left-3 flex gap-1.5">
          <button className="rounded-lg bg-black/45 px-2.5 py-1.5 text-[12px] font-semibold" onClick={() => game.current?.toggleCam()}>
            🎥 {h?.cam ?? "chase"}
          </button>
          <button className="rounded-lg bg-black/45 px-2.5 py-1.5 text-[12px] font-semibold" onClick={() => game.current?.togglePause()}>
            ⏸
          </button>
          <button className="rounded-lg bg-black/45 px-2.5 py-1.5 text-[12px] font-semibold" onClick={() => game.current?.toggleMute()}>
            {h?.muted ? "🔇" : "🔊"}
          </button>
          <button className="rounded-lg bg-black/45 px-2.5 py-1.5 text-[12px] font-semibold" onClick={() => game.current?.resetCar()}>
            ↺
          </button>
        </div>
      </div>
      {/* Touch pads (handy on phones; work with a mouse too). */}
      <div className="flex items-center justify-between gap-2 p-2 md:hidden">
        <div className="flex gap-2">
          {pad("left", "◀")}
          {pad("right", "▶")}
        </div>
        <div className="flex gap-2">
          {pad("drift", "Drift", "text-[13px]")}
          {pad("nitro", "N₂O", "text-[13px] bg-cyan-500/30")}
          {pad("down", "▼")}
          {pad("up", "▲", "bg-emerald-500/40")}
        </div>
      </div>
    </div>
  );
}
