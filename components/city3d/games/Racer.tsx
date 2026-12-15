"use client";
/**
 * Pulse Racer — a pseudo-3D arcade racer (the classic "segment road" technique): curves and
 * hills, rumble strips, roadside trees and lamp posts, traffic to weave through, a sunset sky.
 * Three laps against the clock; your best time is kept on this device.
 *
 * Keys: ←/→ or A/D steer, ↑/W accelerate, ↓/S brake, Space nitro. On touch: the on-screen pads.
 */
import { useEffect, useRef, useState } from "react";

type Seg = { i: number; curve: number; y1: number; y2: number; sprite?: { kind: "tree" | "lamp" | "sign"; x: number } };
type Car = { z: number; x: number; speed: number; color: string };

const SEG = 200, ROAD = 2000, LANES = 3, DRAW = 260, CAM_H = 1000, FOV = 100, LAPS = 3;
const MAX = SEG / (1 / 60) * 1.0; // ~12000 units/s
const ACCEL = MAX / 5, BRAKE = -MAX, DECEL = -MAX / 5, OFF_DECEL = -MAX / 2, OFF_LIMIT = MAX / 4, CENTRIFUGAL = 0.3;

function buildTrack(): Seg[] {
  const segs: Seg[] = [];
  let y = 0;
  const ease = (t: number) => (1 - Math.cos(t * Math.PI)) / 2;
  const add = (n: number, curve: number, hill: number) => {
    const y0 = y;
    for (let k = 0; k < n; k++) segs.push({ i: segs.length, curve: curve * Math.sin((k / n) * Math.PI), y1: y0 + hill * ease(k / n), y2: y0 + hill * ease((k + 1) / n) });
    y = y0 + hill;
  };
  add(60, 0, 0);
  add(100, 3, 1500);
  add(80, 0, -1500);
  add(120, -4, 0);
  add(60, 0, 2500);
  add(100, 5, -2500);
  add(80, -2, 800);
  add(120, 0, -800);
  add(100, 3.5, 0);
  add(80, -5, 0);
  add(60, 0, 0);
  segs.forEach((s, k) => {
    if (k % 12 === 0) s.sprite = { kind: k % 36 === 0 ? "lamp" : "tree", x: k % 24 === 0 ? -1.6 - (k % 5) * 0.2 : 1.6 + (k % 7) * 0.15 };
    if (k % 150 === 75) s.sprite = { kind: "sign", x: -1.5 };
  });
  return segs;
}

export default function Racer({ onClose }: { onClose?: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const keys = useRef({ left: false, right: false, up: false, down: false, nitro: false });
  const [hud, setHud] = useState({ kmh: 0, lap: 1, time: 0, best: 0, last: 0, done: false, overtakes: 0, nitro: 1 });
  const [run, setRun] = useState(0);

  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext("2d")!;
    const track = buildTrack();
    const LEN = track.length * SEG;
    let best = 0;
    try {
      best = Number(localStorage.getItem("urbanpulse:racer-best") || 0);
    } catch {
      /* no storage */
    }
    const cars: Car[] = Array.from({ length: 26 }, (_, k) => ({ z: ((k + 3) / 26) * LEN, x: [-0.66, 0, 0.66][k % LANES] + (Math.random() - 0.5) * 0.1, speed: MAX * (0.25 + Math.random() * 0.35), color: ["#e04848", "#3b7be0", "#f2c230", "#36b37e", "#f4f4f4", "#222", "#a052d6"][k % 7] }));
    const st = { pos: 0, dist: 0, x: 0, speed: 0, lap: 1, lapT: 0, total: 0, last: 0, done: false, over: 0, nitro: 1, shake: 0 };
    let raf = 0, prev = performance.now(), hudT = 0;
    const segAt = (z: number) => track[Math.floor(((z % LEN) + LEN) % LEN / SEG) % track.length];

    const project = (p: { wx: number; wy: number; wz: number }, camX: number, camY: number, camZ: number, w: number, h: number) => {
      const d = 1 / Math.tan(((FOV / 2) * Math.PI) / 180);
      const cz = p.wz - camZ;
      const sc = d / cz;
      return { x: Math.round(w / 2 + sc * (p.wx - camX) * w / 2), y: Math.round(h / 2 - sc * (p.wy - camY) * h / 2), w: Math.round(sc * ROAD * w / 2), scale: sc };
    };
    const poly = (pts: number[], c: string) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
      ctx.closePath();
      ctx.fill();
    };
    const drawCar = (x: number, y: number, w: number, color: string, player = false) => {
      const h = w * 0.5;
      ctx.save();
      ctx.translate(x, y);
      // Shadow, body, cabin, rear window, tail lights, wheels.
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(-w * 0.52, -h * 0.08, w * 1.04, h * 0.14);
      ctx.fillStyle = "#111";
      ctx.fillRect(-w * 0.48, -h * 0.28, w * 0.2, h * 0.3);
      ctx.fillRect(w * 0.28, -h * 0.28, w * 0.2, h * 0.3);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect?.(-w * 0.5, -h * 0.75, w, h * 0.6, w * 0.08);
      ctx.fill();
      ctx.fillStyle = shade(color, -0.25);
      ctx.beginPath();
      ctx.roundRect?.(-w * 0.34, -h * 1.12, w * 0.68, h * 0.46, w * 0.08);
      ctx.fill();
      ctx.fillStyle = "#1f2a36";
      ctx.fillRect(-w * 0.28, -h * 1.05, w * 0.56, h * 0.3);
      ctx.fillStyle = player && keys.current.down ? "#ff3030" : "#c0262b";
      ctx.fillRect(-w * 0.46, -h * 0.6, w * 0.16, h * 0.12);
      ctx.fillRect(w * 0.3, -h * 0.6, w * 0.16, h * 0.12);
      ctx.fillStyle = "#e9e9e9";
      ctx.fillRect(-w * 0.12, -h * 0.4, w * 0.24, h * 0.1);
      if (player && keys.current.nitro && st.nitro > 0) {
        ctx.fillStyle = "rgba(120,200,255,0.8)";
        for (const s of [-1, 1]) ctx.fillRect(s * w * 0.25 - w * 0.04, -h * 0.2, w * 0.08, h * (0.25 + Math.random() * 0.3));
      }
      ctx.restore();
    };
    const sprite = (kind: string, x: number, y: number, s: number) => {
      const W = s * 9000;
      if (W < 2) return;
      if (kind === "tree") {
        ctx.fillStyle = "#4a3222";
        ctx.fillRect(x - W * 0.06, y - W * 0.6, W * 0.12, W * 0.6);
        for (const [dx, dy, r, c] of [[0, -0.95, 0.42, "#2f6b34"], [-0.18, -0.75, 0.32, "#3d7d3c"], [0.2, -0.78, 0.3, "#357539"]] as const) {
          ctx.fillStyle = c;
          ctx.beginPath();
          ctx.arc(x + dx * W, y + dy * W, r * W, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (kind === "lamp") {
        ctx.fillStyle = "#3a3d44";
        ctx.fillRect(x - W * 0.03, y - W * 1.4, W * 0.06, W * 1.4);
        ctx.fillRect(x - W * 0.25, y - W * 1.4, W * 0.28, W * 0.05);
        ctx.fillStyle = "#ffe7a6";
        ctx.fillRect(x - W * 0.27, y - W * 1.37, W * 0.12, W * 0.04);
      } else {
        ctx.fillStyle = "#3a3d44";
        ctx.fillRect(x - W * 0.04, y - W * 0.9, W * 0.08, W * 0.9);
        ctx.fillStyle = "#1c5bd8";
        ctx.fillRect(x - W * 0.6, y - W * 1.3, W * 1.2, W * 0.45);
        ctx.fillStyle = "#fff";
        ctx.font = `bold ${Math.max(6, W * 0.16)}px system-ui`;
        ctx.textAlign = "center";
        ctx.fillText("URBANPULSE", x, y - W * 1.02);
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const W = cv.width, H = cv.height;
      const k = keys.current;
      // Physics.
      if (!st.done) {
        const seg = segAt(st.pos + CAM_H);
        const ratio = st.speed / MAX;
        const dx = dt * 2 * ratio;
        if (k.left) st.x -= dx;
        if (k.right) st.x += dx;
        st.x -= dx * ratio * seg.curve * CENTRIFUGAL;
        const boost = k.nitro && st.nitro > 0 ? 1.35 : 1;
        if (k.nitro && st.nitro > 0) st.nitro = Math.max(0, st.nitro - dt * 0.25);
        else st.nitro = Math.min(1, st.nitro + dt * 0.03);
        st.speed += (k.up ? ACCEL * boost : k.down ? BRAKE : DECEL) * dt;
        if ((st.x < -1 || st.x > 1) && st.speed > OFF_LIMIT) st.speed += OFF_DECEL * dt;
        st.x = Math.max(-2.2, Math.min(2.2, st.x));
        st.speed = Math.max(0, Math.min(MAX * boost, st.speed));
        // Traffic: drive on; bump if you hit one.
        for (const c of cars) {
          const before = ((c.z - st.pos) % LEN + LEN) % LEN;
          c.z = (c.z + c.speed * dt) % LEN;
          const rel = ((c.z - st.pos) % LEN + LEN) % LEN;
          if (before < LEN / 2 && rel > LEN / 2 && st.speed > c.speed) st.over++;
          if (rel > CAM_H && rel < CAM_H + SEG * 0.8 && Math.abs(c.x - st.x) < 0.32 && st.speed > c.speed) {
            // Bump: you lose speed and get nudged aside.
            st.speed = c.speed * 0.6;
            st.x += st.x > c.x ? 0.12 : -0.12;
            st.shake = 0.35;
          }
        }
        const lapsBefore = Math.floor(st.dist / LEN);
        st.dist += st.speed * dt;
        st.pos = st.dist % LEN;
        st.lapT += dt;
        if (Math.floor(st.dist / LEN) > lapsBefore) {
          st.last = st.lapT;
          st.total += st.lapT;
          st.lapT = 0;
          st.lap++;
          if (st.lap > LAPS) {
            st.done = true;
            st.lap = LAPS;
            if (!best || st.total < best) {
              best = st.total;
              try {
                localStorage.setItem("urbanpulse:racer-best", String(best));
              } catch {
                /* no storage */
              }
            }
          }
        }
      } else st.speed = Math.max(0, st.speed - MAX * dt * 0.6);
      st.shake = Math.max(0, st.shake - dt);

      // Sky, sun and hills.
      const sky = ctx.createLinearGradient(0, 0, 0, H * 0.6);
      sky.addColorStop(0, "#1b2a55");
      sky.addColorStop(0.55, "#e2667a");
      sky.addColorStop(1, "#ffb36b");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#ffd98a";
      ctx.beginPath();
      ctx.arc(W * 0.5, H * 0.46, H * 0.12, 0, Math.PI * 2);
      ctx.fill();
      const pScroll = (st.pos / LEN) * 4;
      for (const [amp, base, col, f] of [[0.08, 0.5, "#5b3a6b", 0.5], [0.06, 0.53, "#3a2a4d", 1]] as const) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += 8) ctx.lineTo(x, H * base - Math.abs(Math.sin(x * 0.006 + pScroll * f * 3)) * H * amp - Math.sin(x * 0.021 + pScroll * f * 7) * H * 0.015);
        ctx.lineTo(W, H);
        ctx.fill();
      }

      // Road: project segments near to far, draw far to near.
      const base = segAt(st.pos);
      const baseIdx = base.i;
      const basePct = (st.pos % SEG) / SEG;
      const playerSeg = segAt(st.pos + CAM_H);
      const playerY = playerSeg.y1 + (playerSeg.y2 - playerSeg.y1) * (((st.pos + CAM_H) % SEG) / SEG);
      let xAcc = 0, dxAcc = -(base.curve * basePct);
      let maxY = H;
      const proj: { s: Seg; p1: ReturnType<typeof project>; p2: ReturnType<typeof project>; clip: number; loop: number }[] = [];
      for (let n = 0; n < DRAW; n++) {
        const s = track[(baseIdx + n) % track.length];
        const loop = baseIdx + n >= track.length ? LEN : 0;
        const camX = st.x * ROAD, camY = playerY + CAM_H, camZ = st.pos - loop;
        const p1 = project({ wx: -xAcc, wy: s.y1, wz: s.i * SEG }, camX, camY, camZ, W, H);
        const p2 = project({ wx: -xAcc - dxAcc, wy: s.y2, wz: (s.i + 1) * SEG }, camX, camY, camZ, W, H);
        xAcc += dxAcc;
        dxAcc += s.curve;
        proj.push({ s, p1, p2, clip: maxY, loop });
        if (p1.scale <= 0 || p2.y >= p1.y || p2.y >= maxY) continue;
        const dark = Math.floor(s.i / 3) % 2 === 0;
        poly([0, p2.y, W, p2.y, W, p1.y, 0, p1.y], dark ? "#3f7a3b" : "#478844");
        const r1 = p1.w / 6, r2 = p2.w / 6;
        poly([p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y], dark ? "#d33" : "#eee");
        poly([p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y], dark ? "#d33" : "#eee");
        poly([p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y], dark ? "#5a5c62" : "#606268");
        if (dark)
          for (let l = 1; l < LANES; l++) {
            const lw1 = p1.w / 40, lw2 = p2.w / 40;
            const lx1 = p1.x - p1.w + (p1.w * 2 * l) / LANES, lx2 = p2.x - p2.w + (p2.w * 2 * l) / LANES;
            poly([lx1 - lw1, p1.y, lx1 + lw1, p1.y, lx2 + lw2, p2.y, lx2 - lw2, p2.y], "#e8e8e8");
          }
        maxY = p2.y;
      }
      // Sprites and traffic, far to near.
      for (let n = proj.length - 1; n > 0; n--) {
        const { s, p1, clip } = proj[n];
        if (p1.scale <= 0) continue;
        if (s.sprite) {
          const sx = p1.x + p1.scale * s.sprite.x * ROAD * W / 2;
          if (p1.y < clip + 40) sprite(s.sprite.kind, sx, p1.y, p1.scale);
        }
        for (const c of cars) {
          if (segAt(c.z).i !== s.i) continue;
          const cx = p1.x + p1.scale * c.x * ROAD * W / 2;
          drawCar(cx, p1.y, p1.scale * ROAD * W / 2 * 0.45, c.color);
        }
      }
      // You.
      const bounce = st.speed > 0 ? Math.sin(now * 0.03) * 1.5 * (st.speed / MAX) : 0;
      const sh = st.shake > 0 ? (Math.random() - 0.5) * 10 * st.shake : 0;
      drawCar(W / 2 + sh, H - 18 + bounce, W * 0.24, "#e8452c", true);
      // Speed lines when flying.
      if (st.speed > MAX * 0.9) {
        ctx.strokeStyle = "rgba(255,255,255,0.25)";
        for (let i = 0; i < 12; i++) {
          const a = Math.random() * Math.PI * 2, r = W * (0.3 + Math.random() * 0.4);
          ctx.beginPath();
          ctx.moveTo(W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r);
          ctx.lineTo(W / 2 + Math.cos(a) * r * 1.2, H / 2 + Math.sin(a) * r * 1.2);
          ctx.stroke();
        }
      }
      hudT -= dt;
      if (hudT <= 0) {
        hudT = 0.1;
        setHud({ kmh: Math.round((st.speed / MAX) * 240), lap: st.lap, time: st.lapT, best, last: st.last, done: st.done, overtakes: st.over, nitro: st.nitro });
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const map: Record<string, keyof typeof keys.current> = { arrowleft: "left", a: "left", arrowright: "right", d: "right", arrowup: "up", w: "up", arrowdown: "down", s: "down", " ": "nitro" };
    const kd = (e: KeyboardEvent) => {
      const k = map[e.key.toLowerCase()];
      if (k) {
        keys.current[k] = true;
        e.preventDefault();
        e.stopPropagation();
      }
      if (e.key === "Escape") onClose?.();
    };
    const ku = (e: KeyboardEvent) => {
      const k = map[e.key.toLowerCase()];
      if (k) {
        keys.current[k] = false;
        e.stopPropagation();
      }
    };
    window.addEventListener("keydown", kd, true);
    window.addEventListener("keyup", ku, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", kd, true);
      window.removeEventListener("keyup", ku, true);
    };
  }, [run, onClose]);

  const pad = (k: keyof typeof keys.current, label: string, cls = "") => (
    <button
      className={"select-none rounded-xl bg-white/15 px-4 py-3 text-[18px] font-bold text-white active:bg-white/35 " + cls}
      onPointerDown={(e) => {
        e.preventDefault();
        keys.current[k] = true;
      }}
      onPointerUp={() => (keys.current[k] = false)}
      onPointerLeave={() => (keys.current[k] = false)}
      onPointerCancel={() => (keys.current[k] = false)}
    >
      {label}
    </button>
  );
  const fmt = (t: number) => (t ? `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, "0")}` : "—");
  return (
    <div className="flex h-full w-full flex-col bg-black text-white">
      <div className="relative min-h-0 flex-1">
        <canvas ref={ref} width={640} height={400} className="h-full w-full object-contain" style={{ imageRendering: "auto" }} />
        <div className="pointer-events-none absolute left-3 top-2 font-mono text-[12px] leading-5 drop-shadow">
          <div>
            LAP {hud.lap}/{LAPS} · {fmt(hud.time)}
          </div>
          <div>LAST {fmt(hud.last)} · BEST {fmt(hud.best)}</div>
          <div>OVERTAKES {hud.overtakes}</div>
        </div>
        <div className="pointer-events-none absolute right-3 top-2 text-right font-mono drop-shadow">
          <div className="text-[26px] font-bold leading-none">{hud.kmh}</div>
          <div className="text-[10px] tracking-widest">KM/H</div>
          <div className="mt-1 h-1.5 w-20 rounded bg-white/20">
            <div className="h-1.5 rounded bg-sky-300" style={{ width: `${hud.nitro * 100}%` }} />
          </div>
          <div className="text-[9px] tracking-widest">NITRO</div>
        </div>
        {hud.done ? (
          <div className="absolute inset-0 grid place-items-center bg-black/55">
            <div className="text-center">
              <div className="text-[22px] font-bold">Finished!</div>
              <div className="mt-1 font-mono text-[13px]">Best: {fmt(hud.best)}</div>
              <button className="mt-3 rounded-lg bg-white px-4 py-2 font-semibold text-black" onClick={() => setRun((r) => r + 1)}>
                Race again
              </button>
            </div>
          </div>
        ) : null}
      </div>
      <div className="flex items-center justify-between gap-2 p-2">
        <div className="flex gap-2">
          {pad("left", "◀")}
          {pad("right", "▶")}
        </div>
        <div className="hidden text-center text-[11px] text-white/60 sm:block">←/→ steer · ↑ gas · ↓ brake · Space nitro</div>
        <div className="flex gap-2">
          {pad("nitro", "⚡")}
          {pad("down", "BRAKE", "text-[13px]")}
          {pad("up", "GAS", "bg-emerald-500/60 text-[13px]")}
        </div>
      </div>
    </div>
  );
}

function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * (1 + k))));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
