"use client";

import React, { useEffect, useRef, useState } from "react";
import type { Ride, RideMode } from "@/lib/city3d/ride";
import { useCity3D } from "@/components/city3d/CityView";
import { cn } from "@/lib/utils";

const MODES: { id: RideMode; label: string; icon: string; blurb: string }[] = [
  { id: "car", label: "Drive a car", icon: "🚗", blurb: "Sports car on Harbour Drive" },
  { id: "plane", label: "Fly a plane", icon: "✈️", blurb: "Take off from runway 09" },
  { id: "boat", label: "Speedboat", icon: "🚤", blurb: "Open sea off the harbour" },
  { id: "train", label: "Train cab", icon: "🚂", blurb: "Ride the steam train" },
];

const glass = "pointer-events-auto rounded-card border border-white/40 bg-white/75 shadow-pop backdrop-blur-md dark:border-white/10 dark:bg-[#141816]/80";
const dark = "pointer-events-auto rounded-2xl bg-black/55 text-white shadow-pop backdrop-blur-md";

/**
 * Ride mode: a launcher (car, plane, boat, train) and, while riding, a
 * dashboard with speed, controls help, view/sound/exit buttons and touch
 * controls for phones.
 */
export function RideLayer({ onRiding }: { onRiding: (m: RideMode | null) => void }) {
  const h = useCity3D();
  const [ride, setRide] = useState<Ride | null>(null);
  const [mode, setMode] = useState<RideMode | null>(null);
  const [open, setOpen] = useState(false);
  const [, tick] = useState(0);

  // The ride code (and three.js) loads with the 3D city.
  useEffect(() => {
    if (!h) return;
    let alive = true;
    let r: Ride | null = null;
    import("@/lib/city3d/ride").then(({ Ride }) => {
      if (!alive) return;
      r = new Ride(h.engine, h.life, h.traffic);
      r.onChange = () => {
        setMode(r!.mode);
        tick((x) => x + 1);
      };
      setRide(r);
    });
    return () => {
      alive = false;
      r?.dispose();
    };
  }, [h]);

  useEffect(() => onRiding(mode), [mode, onRiding]);

  // Command palette: "Drive a car" etc.
  useEffect(() => {
    if (!ride) return;
    const on = (e: Event) => {
      const d = (e as CustomEvent).detail as { type: string; mode?: RideMode };
      if (d.type === "ride" && d.mode) ride.start(d.mode);
    };
    window.addEventListener("urbanpulse:city", on);
    return () => window.removeEventListener("urbanpulse:city", on);
  }, [ride]);

  // Refresh the dashboard ten times a second while riding.
  useEffect(() => {
    if (!mode) return;
    const t = window.setInterval(() => tick((x) => x + 1), 100);
    return () => window.clearInterval(t);
  }, [mode]);

  if (!ride || !h) return null;

  if (!mode) {
    return (
      <div className="pointer-events-none fixed bottom-[104px] left-1/2 z-20 -translate-x-1/2 md:bottom-6">
        {open ? (
          <div className={cn(glass, "mb-2 grid w-[min(92vw,520px)] grid-cols-2 gap-2 p-2 md:grid-cols-4")}>
            {MODES.map((m) => (
              <button
                key={m.id}
                onClick={() => {
                  setOpen(false);
                  ride.start(m.id);
                }}
                className="flex flex-col items-start rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-black/5 active:scale-[0.98] dark:hover:bg-white/10"
              >
                <span className="text-[22px] leading-none">{m.icon}</span>
                <span className="mt-1.5 text-[13px] font-semibold text-ink">{m.label}</span>
                <span className="text-[11px] text-muted">{m.blurb}</span>
              </button>
            ))}
          </div>
        ) : null}
        <div className="flex justify-center">
          <button
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            className="pointer-events-auto flex items-center gap-2 rounded-full bg-[#111] px-5 py-2.5 text-[14px] font-semibold text-white shadow-pop transition-transform active:scale-95 dark:bg-white dark:text-[#111]"
          >
            <span aria-hidden>🎮</span> {open ? "Close" : "Ride the city"}
          </button>
        </div>
      </div>
    );
  }

  const hud = ride.hud;
  const isPlane = mode === "plane";
  const isTrain = mode === "train";
  return (
    <div className="pointer-events-none fixed inset-0 z-30 select-none">
      {/* Top: what you're in, where you are, and the buttons. */}
      <div className="absolute inset-x-3 top-16 flex items-start justify-between gap-2 md:inset-x-5">
        <div className={cn(dark, "px-4 py-2.5")}>
          <div className="text-[11px] uppercase tracking-[0.14em] text-white/60">{MODES.find((m) => m.id === mode)?.label}</div>
          <div className="max-w-[56vw] truncate text-[14px] font-medium">{hud.status || "—"}</div>
        </div>
        <div className="flex gap-2">
          <button className={cn(dark, "px-3 py-2.5 text-[13px] font-medium active:scale-95")} onClick={() => ride.toggleView()}>
            {ride.view === "chase" ? "🎥 Inside view" : "🎥 Chase view"}
          </button>
          <button
            className={cn(dark, "px-3 py-2.5 text-[13px] active:scale-95")}
            aria-label={ride.sound.muted ? "Unmute engine" : "Mute engine"}
            onClick={() => {
              ride.sound.muted = !ride.sound.muted;
              tick((x) => x + 1);
            }}
          >
            {ride.sound.muted ? "🔇" : "🔊"}
          </button>
          <button className={cn(dark, "bg-red-600/90 px-4 py-2.5 text-[13px] font-semibold active:scale-95")} onClick={() => ride.stop()}>
            Exit
          </button>
        </div>
      </div>

      {hud.crashed ? (
        <div className="absolute left-1/2 top-1/3 -translate-x-1/2 rounded-2xl bg-red-600/85 px-6 py-3 text-[18px] font-semibold text-white shadow-pop">💥 Crashed — respawning</div>
      ) : null}

      {/* Speedometer. */}
      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 md:bottom-8">
        <div className={cn(dark, "flex items-end gap-4 px-5 py-3")}>
          <div className="text-center">
            <div className="text-[40px] font-semibold leading-none tabular-nums">{Math.round(hud.speed)}</div>
            <div className="mt-1 text-[11px] uppercase tracking-[0.14em] text-white/60">km/h</div>
          </div>
          {mode === "car" ? (
            <div className="pb-1 text-center">
              <div className="text-[24px] font-semibold leading-none">{hud.gear}</div>
              <div className="mt-1 text-[11px] uppercase tracking-[0.14em] text-white/60">gear</div>
            </div>
          ) : null}
          {isPlane ? (
            <>
              <div className="pb-1 text-center">
                <div className="text-[24px] font-semibold leading-none tabular-nums">{Math.round(hud.alt)}</div>
                <div className="mt-1 text-[11px] uppercase tracking-[0.14em] text-white/60">alt m</div>
              </div>
              <div className="pb-1">
                <div className="h-2 w-20 overflow-hidden rounded-full bg-white/20">
                  <div className="h-full bg-amber-400" style={{ width: `${Math.round(hud.throttle * 100)}%` }} />
                </div>
                <div className="mt-1.5 text-[11px] uppercase tracking-[0.14em] text-white/60">throttle</div>
              </div>
            </>
          ) : null}
        </div>
        <p className="mt-2 hidden text-center text-[12px] text-white drop-shadow md:block">
          {isTrain
            ? "Drag to look around · C to switch view · Esc to get off"
            : isPlane
              ? "W/S throttle · ↑/↓ climb/dive · A/D or ←/→ bank · Shift boost · drag to look · C view · Esc exit"
              : "W/↑ accelerate · S/↓ brake & reverse · A/D or ←/→ steer · Shift boost · Space handbrake · drag to look · C view · Esc exit"}
        </p>
      </div>

      {/* Touch controls (phones and tablets). */}
      {!isTrain ? <TouchControls ride={ride} plane={isPlane} /> : null}
    </div>
  );
}

function Hold({ label, onDown, onUp, className }: { label: string; onDown: () => void; onUp: () => void; className?: string }) {
  const active = useRef(false);
  const up = () => {
    if (!active.current) return;
    active.current = false;
    onUp();
  };
  return (
    <button
      aria-label={label}
      onPointerDown={(e) => {
        e.preventDefault();
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        active.current = true;
        onDown();
      }}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
      onContextMenu={(e) => e.preventDefault()}
      className={cn("pointer-events-auto grid h-16 w-16 touch-none place-items-center rounded-full bg-black/45 text-[22px] text-white shadow-pop backdrop-blur-md active:scale-95 active:bg-black/65", className)}
    >
      {label}
    </button>
  );
}

function TouchControls({ ride, plane }: { ride: Ride; plane: boolean }) {
  const t = ride.touch;
  return (
    <div className="lg:hidden">
      <div className="absolute bottom-28 left-4 flex flex-col items-center gap-2 md:bottom-10">
        {plane ? <Hold label="▲" onDown={() => (t.pitch = 1)} onUp={() => (t.pitch = 0)} /> : null}
        <div className="flex gap-2">
          <Hold label="◀" onDown={() => (t.steer = -1)} onUp={() => (t.steer = 0)} />
          <Hold label="▶" onDown={() => (t.steer = 1)} onUp={() => (t.steer = 0)} />
        </div>
        {plane ? <Hold label="▼" onDown={() => (t.pitch = -1)} onUp={() => (t.pitch = 0)} /> : null}
      </div>
      <div className="absolute bottom-28 right-4 flex flex-col items-center gap-2 md:bottom-10">
        <Hold label={plane ? "＋" : "⬆"} className="h-20 w-20 bg-emerald-600/70" onDown={() => (t.throttle = 1)} onUp={() => (t.throttle = 0)} />
        <Hold label={plane ? "－" : "⬇"} className="bg-red-600/70" onDown={() => (t.throttle = -1)} onUp={() => (t.throttle = 0)} />
      </div>
    </div>
  );
}
