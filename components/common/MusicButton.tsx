"use client";

import React, { useEffect, useRef, useState } from "react";
import { Music, VolumeX } from "lucide-react";
import { IconButton } from "@/components/ui/button";
import { getMusic, type MusicState } from "@/lib/music";

/**
 * 🎵 in the top bar: the session's music ("Pulse"). Click for on/off and volume. The music
 * itself starts on the first tap anywhere (browsers don't allow sound before that).
 */
export function MusicButton() {
  const [s, setS] = useState<MusicState | null>(null);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const m = getMusic();
    if (!m) return;
    const off = m.subscribe(setS);
    m.start();
    return off;
  }, []);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);
  if (!s) return null;
  const m = getMusic();
  return (
    <div ref={box} className="relative">
      <IconButton
        onClick={() => setOpen(!open)}
        aria-label="Music"
        aria-expanded={open}
        title={s.enabled ? (s.waiting ? "Music — tap anywhere to start" : "Music on") : "Music off"}
        className="h-9 w-9 border border-hair hover:border-hair-strong"
      >
        {s.enabled ? <Music className={"h-[18px] w-[18px] " + (s.playing ? "text-primary" : "")} /> : <VolumeX className="h-[18px] w-[18px]" />}
      </IconButton>
      {open ? (
        <div role="dialog" aria-label="Music" className="absolute right-0 z-50 mt-2 w-60 rounded-card border border-hair bg-overlay p-3 shadow-pop">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[13px] font-semibold text-ink">Pulse</p>
              <p className="text-[11.5px] text-muted">{!s.enabled ? "Off" : s.waiting ? "Tap anywhere to start" : s.playing ? "Playing" : "Starting…"}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={s.enabled}
              onClick={() => m?.toggle()}
              className={"relative h-6 w-11 rounded-full transition-colors " + (s.enabled ? "bg-primary" : "bg-black/20 dark:bg-white/20")}
            >
              <span className={"absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-[left] " + (s.enabled ? "left-[22px]" : "left-0.5")} />
            </button>
          </div>
          <label className="mt-3 flex items-center gap-2 text-[12px] text-muted">
            Volume
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(s.volume * 100)}
              onChange={(e) => m?.setVolume(Number(e.target.value) / 100)}
              disabled={!s.enabled}
              className="flex-1 accent-[var(--color-primary,#3b82f6)]"
              aria-label="Music volume"
            />
          </label>
        </div>
      ) : null}
    </div>
  );
}
