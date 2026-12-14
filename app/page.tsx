"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Ambulance,
  BrainCircuit,
  Clapperboard,
  Clock,
  Plane,
  TrainFront,
  FerrisWheel,
  Mountain,
  ArrowRight,
  Car,
  Cctv,
  CloudFog,
  Droplets,
  Factory,
  Flame,
  LayoutDashboard,
  MapPin,
  Megaphone,
  Smartphone,
  Square,
  Users,
  Milk,
  Tent,
  Waves,
} from "lucide-react";
import { CityView, WorldLabels, useCity3D, type PaletteId, type Quality } from "@/components/city3d/CityView";
import { RideLayer } from "@/components/city3d/RideUI";
import type { RideMode } from "@/lib/city3d/ride";
import { Segmented, Toggle } from "@/components/common/kit";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { ADVENTURE, BARRAGE, CAMP, CCTV_NODES, CLOCK_TOWER, FAIR, FARM, HOTEL, PALETTES, PLACES, RAIL, ROAD_NODES, RUNWAY } from "@/lib/city3d/config";
import { formatHour } from "@/lib/city3d/daynight";
import type { ScenarioArea, ScenarioKind3 } from "@/lib/city3d/layers3d";
import { STATIONS, aqiBand, stationReading } from "@/lib/sim/environment";
import { SCENES, eventLog, startSurveillance } from "@/lib/sim/surveillance";
import { useCity, useNow } from "@/lib/store/city-store";
import { cn, formatAgo } from "@/lib/utils";
import { useAuth } from "@/lib/auth/auth-context";
import { canOpen, roleInfo } from "@/lib/auth/roles";

type Mode = "overview" | "live" | "traffic" | "emergency" | "surveillance" | "environment" | "citizen";

const MODES: { id: Mode; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "overview", label: "City", icon: LayoutDashboard },
  { id: "live", label: "Live", icon: Activity },
  { id: "traffic", label: "Traffic", icon: Car },
  { id: "emergency", label: "Emergency", icon: Flame },
  { id: "surveillance", label: "CCTV", icon: Cctv },
  { id: "environment", label: "Air", icon: CloudFog },
  { id: "citizen", label: "Citizen", icon: Smartphone },
];

const VIEWS: { id: string; label: string; x: number; z: number; r: number; phi: number; theta?: number }[] = [
  { id: "city", label: "City", x: -60, z: -90, r: 330, phi: 0.93 },
  { id: "downtown", label: "Downtown", x: 0, z: -95, r: 170, phi: 0.95 },
  { id: "river", label: "River", x: -120, z: -40, r: 230, phi: 0.85 },
  { id: "airport", label: "Airport", x: -10, z: -225, r: 190, phi: 0.9 },
  { id: "fair", label: "Fair", x: FAIR.x, z: FAIR.z, r: 80, phi: 1.0 },
  { id: "adventure", label: "Adventure", x: ADVENTURE.bungee.x + 10, z: ADVENTURE.bungee.z + 20, r: 150, phi: 1.12 },
  { id: "clock", label: "Clock tower", x: CLOCK_TOWER.x, z: CLOCK_TOWER.z, r: 70, phi: 1.12 },
  { id: "farm", label: "Farm", x: -221, z: 39, r: 60, phi: 1.05 },
  { id: "camp", label: "Campsite", x: CAMP.x, z: CAMP.z, r: 42, phi: 1.0 },
  { id: "dam", label: "Barrage", x: (BARRAGE.x0 + BARRAGE.x1) / 2, z: BARRAGE.z - 10, r: 115, phi: 1.0, theta: Math.PI + 0.55 },
  { id: "newtown", label: "New Town", x: 135, z: -100, r: 260, phi: 0.95, theta: 0.6 },
  { id: "mall", label: "New Town · Mall & hotel", x: 145, z: -52, r: 120, phi: 1.08, theta: 0.3 },
  { id: "school", label: "New Town · Mount Litera & playway", x: 145, z: -146, r: 95, phi: 1.0, theta: 0.25 },
  { id: "nursery", label: "New Town · Nursery & inn", x: 145, z: -190, r: 95, phi: 1.0, theta: 0.3 },
  { id: "statue", label: "New Town · Statue in the park", x: 121.5, z: -98.5, r: 32, phi: 1.32, theta: 0.15 },
  { id: "museum", label: "New Town Museum (giant monument)", x: 215.5, z: -80, r: 160, phi: 1.1, theta: 0.6 },
  { id: "museumgate", label: "Museum west gate (from the school side)", x: 201.5, z: -122, r: 55, phi: 1.2, theta: -1.45 },
  { id: "home", label: "Waris Palace (home)", x: 215.5, z: -192.5, r: 70, phi: 1.1, theta: -1.2 },
  { id: "policestation", label: "New Town Police Station", x: 262.5, z: -98.5, r: 60, phi: 1.1, theta: -1.0 },
  { id: "golf", label: "Waris Golf Links", x: -320, z: -95, r: 150, phi: 0.9, theta: 0.9 },
  { id: "library", label: "Grand Library", x: 239, z: -262, r: 150, phi: 1.0, theta: 0.2 },
  { id: "cafes", label: "Heritage · Café row & phone boxes", x: 258, z: -75, r: 60, phi: 1.2, theta: -1.2 },
  { id: "campus", label: "VARWIX · Grabito · Ideociety", x: 300, z: -100, r: 190, phi: 1.05, theta: -0.9 },
  { id: "sports", label: "New Town · Sports park (live games)", x: 165, z: -100, r: 40, phi: 1.0, theta: 0.4 },
  { id: "lighthouse", label: "Lighthouse", x: 232, z: 254, r: 95, phi: 1.2, theta: 2.3 },
  { id: "hotel", label: "Hotel", x: (HOTEL.x0 + HOTEL.x1) / 2 - 8, z: (HOTEL.z0 + HOTEL.z1) / 2, r: 75, phi: 1.12 },
  { id: "rail", label: "Station", x: RAIL.station, z: RAIL.z, r: 120, phi: 1.0 },
  { id: "sea", label: "Horizon", x: -98, z: -106, r: 900, phi: 1.32 },
];

/** Map a 3D city point onto the 2D digital-twin map, so citizen reports land in the same store. */
function to2D(x: number, z: number) {
  const u = (x + 240) / 287;
  const v = (z + 260) / 312;
  return { x: 40 + Math.max(0, Math.min(1, u)) * 960, y: 40 + Math.max(0, Math.min(1, v)) * 720 };
}

export default function City3DPage() {
  const [palette, setPalette] = useState<PaletteId | "auto">("auto");
  // Phones get the lighter renderer by default.
  const [quality, setQuality] = useState<Quality>(() => (typeof window !== "undefined" && window.innerWidth < 768 ? "medium" : "high"));
  const [mode, setMode] = useState<Mode>("overview");
  const [reporting, setReporting] = useState<null | "pothole" | "garbage" | "water">(null);
  const [riding, setRiding] = useState<RideMode | null>(null);
  const { addComplaint } = useCity();
  const { toast } = useToast();

  const onCanvasClick = (x: number, z: number) => {
    if (!reporting) return;
    const p = to2D(x, z);
    const c = addComplaint({ category: reporting, description: `Reported from the 3D city at (${x.toFixed(0)}, ${z.toFixed(0)})`, x: p.x, y: p.y, sector: 0, reporter: "You" });
    toast({ tone: "success", title: `Complaint ${c.id} filed`, description: "Track it in the Citizen app." });
    setReporting(null);
  };

  return (
    <CityView key={quality} palette={palette} quality={quality} onCanvasClick={onCanvasClick}>
      <div className={cn("pointer-events-none fixed inset-x-0 bottom-0 top-14 z-10 transition-opacity duration-300", riding && "invisible opacity-0")}>
        <SidePanel mode={mode} setMode={setMode} reporting={reporting} setReporting={setReporting} />
        <TopRight palette={palette} setPalette={setPalette} quality={quality} setQuality={setQuality} />
        <AlertTicker />
        <ZoomControls />
        {reporting ? (
          <div className="pointer-events-auto absolute left-1/2 top-4 -translate-x-1/2 rounded-full bg-black/70 px-4 py-2 text-[13px] text-white shadow-pop">
            Click the spot in the city to report a {reporting === "water" ? "water leak" : reporting}.{" "}
            <button className="ml-2 underline" onClick={() => setReporting(null)}>
              Cancel
            </button>
          </div>
        ) : null}
      </div>
      {riding ? null : <PlaceLabels mode={mode} />}
      <RideLayer onRiding={setRiding} />
      <ModeSync mode={mode} />
      <CityActions setMode={setMode} />
      <div className="h-[calc(100vh-56px)]" aria-hidden="true" />
    </CityView>
  );
}

/** Actions sent from the command palette and the SOS button. */
function CityActions({ setMode }: { setMode: (m: Mode) => void }) {
  const h = useCity3D();
  useEffect(() => {
    if (!h) return;
    const on = (e: Event) => {
      const d = (e as CustomEvent).detail as { type: string; [k: string]: unknown };
      if (d.type === "fly") h.engine.rig.flyTo(d.x as number, d.z as number, (d.r as number) ?? 120, 0.95);
      if (d.type === "hour") h.engine.setHour(d.value as number);
      if (d.type === "film") h.engine.setFilm(!h.engine.film);
      if (d.type === "mode") setMode(d.value as Mode);
      if (d.type === "ambulance" || d.type === "sos") {
        const unit = (d.unit as "ambulance" | "fire" | "police") ?? "ambulance";
        const base = PLACES.find((p) => p.kind === (unit === "ambulance" ? "hospital" : unit))!;
        const dests = PLACES.filter((p) => p.kind === "residential" || p.kind === "station" || p.kind === "civic");
        const to = dests[Math.floor(Math.random() * dests.length)];
        const label = `${unit === "ambulance" ? "Ambulance" : unit === "fire" ? "Fire engine" : "Police"} → ${to.name}`;
        if (h.traffic.dispatch(unit, label, base.x, base.z, to.x, to.z)) {
          setMode("traffic");
          h.engine.rig.flyTo(base.x, base.z, 150, 0.9);
        }
      }
    };
    window.addEventListener("urbanpulse:city", on);
    return () => window.removeEventListener("urbanpulse:city", on);
  }, [h, setMode]);
  return null;
}

function ModeSync({ mode }: { mode: Mode }) {
  const h = useCity3D();
  const { pushAlert } = useCity();
  useEffect(() => {
    if (!h) return;
    h.sensors.setMode(mode);
    h.live.setVisible(mode === "live");
    if (mode !== "live") h.live.track(null);
    h.traffic.setHeatVisible(mode === "traffic" || mode === "overview");
    h.traffic.setAIVisible(mode === "traffic");
  }, [h, mode]);
  // Start the sky at the visitor's local time; the clock then runs at an hour a minute.
  useEffect(() => {
    if (!h) return;
    const d = new Date();
    h.engine.setHour(d.getHours() + d.getMinutes() / 60);
  }, [h]);
  // Live events from the 3D simulation feed the shared alert store.
  useEffect(() => {
    if (!h) return;
    let seen = h.traffic.events.length;
    let lastPlane = "";
    let crossing = false;
    const t = window.setInterval(() => {
      const ev = h.traffic.events;
      for (; seen < ev.length; seen++) {
        if (ev[seen].text.includes("arrived")) pushAlert({ severity: "info", source: "traffic", title: ev[seen].text, body: "Signal pre-emption cleared the route.", public: false });
      }
      const st = h.life.status();
      if (st.plane !== lastPlane && /Touchdown|Take-off roll/.test(st.plane)) pushAlert({ severity: "info", source: "traffic", title: st.plane.startsWith("Touchdown") ? "Flight landed on runway 27" : "Flight departing runway 27", body: "Airport operations", public: false });
      lastPlane = st.plane;
      if (st.crossingClosed && !crossing) pushAlert({ severity: "info", source: "traffic", title: "Level crossing closed on Airport Road", body: "Train approaching — traffic held at the barriers.", public: false });
      crossing = st.crossingClosed;
    }, 1000);
    return () => window.clearInterval(t);
  }, [h, pushAlert]);
  // Air-quality pillars use the same station model as the Environment dashboard.
  const now = useNow(5000);
  useEffect(() => {
    if (!h) return;
    const hour = new Date(now).getHours() + new Date(now).getMinutes() / 60;
    const rs = STATIONS.map((st) => stationReading(st, 0, hour));
    h.sensors.setAqi(
      rs.map((r) => r.aqi),
      rs.map((r) => aqiBand(r.aqi).color)
    );
  }, [h, now]);
  return null;
}

function PlaceLabels({ mode }: { mode: Mode }) {
  const items = useMemo(
    () =>
      PLACES.filter((p) => p.kind !== "park").map((p) => ({ id: p.id, text: p.name, x: p.x, y: p.height + 18, z: p.z })),
    []
  );
  return <WorldLabels items={items} visible={mode === "overview" || mode === "citizen"} />;
}

/* --------------------------------------------------------------- panels */

const glass = "pointer-events-auto rounded-card border border-white/40 bg-white/75 shadow-pop backdrop-blur-md dark:border-white/10 dark:bg-[#141816]/80";

function TopRight({ palette, setPalette, quality, setQuality }: { palette: PaletteId | "auto"; setPalette: (p: PaletteId | "auto") => void; quality: Quality; setQuality: (q: Quality) => void }) {
  const h = useCity3D();
  const [, tick] = useState(0);
  const [rate, setRate] = useState("60");
  const film = h?.engine.film ?? false;
  const [show, setShow] = useState(() => typeof window === "undefined" || window.innerWidth >= 768);
  useEffect(() => {
    const t = window.setInterval(() => tick((x) => x + 1), 1000);
    return () => window.clearInterval(t);
  }, []);
  const hour = h?.engine.hour ?? 17;
  const setSpeed = (v: string) => {
    setRate(v);
    if (!h) return;
    if (v === "live") {
      const d = new Date();
      h.engine.setHour(d.getHours() + d.getMinutes() / 60);
      h.engine.timeRate = 1 / 3600;
    } else h.engine.timeRate = v === "0" ? 0 : 1 / Number(v);
    setPalette("auto");
  };
  return (
    <div className="pointer-events-none absolute right-2 top-2 flex max-w-[calc(100vw-16px)] flex-col items-end gap-2 md:right-4 md:top-4 md:max-w-[min(720px,calc(100vw-440px))]">
      <button
        onClick={() => setShow(!show)}
        aria-expanded={show}
        className={cn(glass, "flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-medium tabular-nums text-ink md:hidden")}
      >
        <Clock className="h-4 w-4 text-muted" /> {formatHour(hour)} · {show ? "Close" : "View & time"}
      </button>
      {show ? (
      <>
      <div className={cn(glass, "flex flex-wrap items-center justify-end gap-2 p-2")}>
        <label className="flex items-center gap-1.5 rounded-control border border-hair pl-2 text-[12px] text-muted">
          <MapPin className="h-3.5 w-3.5" />
          <select
            aria-label="Camera view"
            value=""
            onChange={(e) => {
              const view = VIEWS.find((x) => x.id === e.target.value);
              if (view) h?.engine.rig.flyTo(view.x, view.z, view.r, view.phi, view.theta);
            }}
            className="h-8 cursor-pointer bg-transparent pr-2 text-[12px] text-ink outline-none"
          >
            <option value="" disabled>
              Fly to…
            </option>
            {VIEWS.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
        <Segmented ariaLabel="Quality" value={quality} onChange={(q) => setQuality(q)} options={[{ id: "high", label: "HQ" }, { id: "medium", label: "Fast" }]} />
      </div>
      <div className={cn(glass, "flex flex-wrap items-center justify-end gap-2 p-2")}>
        <span className="flex items-center gap-1.5 pl-1 text-[13px] font-semibold tabular-nums text-ink">
          <Clock className="h-4 w-4 text-muted" /> {formatHour(hour)}
        </span>
        <input
          aria-label="Time of day"
          type="range"
          min={0}
          max={23.9}
          step={0.1}
          value={hour}
          onChange={(e) => {
            h?.engine.setHour(Number(e.target.value));
            setPalette("auto");
            tick((x) => x + 1);
          }}
          className="w-28"
        />
        <Segmented
          ariaLabel="Clock speed"
          value={rate}
          onChange={setSpeed}
          options={[
            { id: "live", label: "Live" },
            { id: "60", label: "1 h/min" },
            { id: "10", label: "Fast" },
            { id: "0", label: "Pause" },
          ]}
        />
        <Segmented
          ariaLabel="Look"
          value={String(palette)}
          onChange={(v) => setPalette(v === "auto" ? "auto" : (Number(v) as PaletteId))}
          options={[{ id: "auto", label: "Sun" }, ...([1, 2, 3] as PaletteId[]).map((id) => ({ id: String(id), label: PALETTES[id].name }))]}
        />
        <button
          onClick={() => {
            h?.engine.setFilm(!film);
            tick((x) => x + 1);
          }}
          aria-pressed={film}
          className={cn("flex items-center gap-1 rounded-control px-2 py-1 text-[12px] transition-colors", film ? "bg-primary text-on-primary" : "text-muted hover:bg-black/5 hover:text-ink dark:hover:bg-white/5")}
          title="Vintage film look"
        >
          <Clapperboard className="h-3.5 w-3.5" /> Film
        </button>
      </div>
      </>
      ) : null}
    </div>
  );
}

/** Big, thumb-friendly zoom and recentre buttons (all eased). */
function ZoomControls() {
  const h = useCity3D();
  if (!h) return null;
  const btn = cn(glass, "grid h-11 w-11 place-items-center text-[20px] font-medium text-ink active:scale-95 transition-transform");
  return (
    <div className="pointer-events-auto absolute right-2 top-1/2 flex -translate-y-1/2 flex-col gap-2 md:bottom-36 md:right-4 md:top-auto md:translate-y-0">
      <button className={btn} aria-label="Zoom in" onClick={() => h.engine.rig.zoomBy(0.6)}>
        +
      </button>
      <button className={btn} aria-label="Zoom out" onClick={() => h.engine.rig.zoomBy(1.6)}>
        −
      </button>
      <button className={cn(btn, "text-[13px]")} aria-label="Show the whole city" onClick={() => h.engine.rig.flyTo(-60, -90, window.innerWidth < 768 ? 560 : 360, 0.95, 0.77)}>
        ⌂
      </button>
    </div>
  );
}

function AlertTicker() {
  const { alerts } = useCity();
  const now = useNow(10000);
  const list = alerts.slice(0, 3);
  if (!list.length) return null;
  return (
    <div className={cn(glass, "absolute bottom-4 right-4 hidden w-[min(380px,calc(100vw-32px))] p-3 lg:block")}>
      <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted">Latest alerts</p>
      <ul className="space-y-1.5">
        {list.map((a) => (
          <li key={a.id} className="flex gap-2 text-[12px] leading-5">
            <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", a.severity === "critical" ? "bg-danger" : a.severity === "warning" ? "bg-warning" : "bg-info")} />
            <span className="min-w-0">
              <span className="font-medium text-ink">{a.title}</span>
              <span className="text-muted"> · {formatAgo(a.ts, now)}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SidePanel({
  mode,
  setMode,
  reporting,
  setReporting,
}: {
  mode: Mode;
  setMode: (m: Mode) => void;
  reporting: string | null;
  setReporting: (r: null | "pothole" | "garbage" | "water") => void;
}) {
  const h = useCity3D();
  const { user } = useAuth();
  const allowed = user ? roleInfo(user.role).modes : [];
  const modes = MODES.filter((m) => allowed.includes(m.id));
  const [, setTick] = useState(0);
  // Folded by default on phones so the city fills the screen.
  const [open, setOpen] = useState(() => typeof window === "undefined" || window.innerWidth >= 768);
  useEffect(() => {
    const t = window.setInterval(() => setTick((x) => x + 1), 500);
    return () => window.clearInterval(t);
  }, []);
  useEffect(() => {
    if (user && !allowed.includes(mode)) setMode("overview");
  }, [user, allowed, mode, setMode]);
  return (
    <aside
      className={cn(
        glass,
        "absolute flex flex-col overflow-hidden transition-[max-height,width] duration-300 ease-out",
        // Phone: a bottom sheet. Desktop: a side panel that can fold away.
        "inset-x-2 bottom-2 md:inset-x-auto md:bottom-4 md:left-4 md:top-4 md:w-[380px]",
        open ? "max-h-[48vh] md:max-h-none" : "max-h-[86px] md:bottom-auto md:max-h-[132px]"
      )}
    >
      <div className={cn("px-3 pb-2 pt-1.5 md:px-4 md:pt-3", open && "border-b border-black/5 dark:border-white/10")}>
        {/* Phone: a grab handle that opens and closes the sheet. */}
        <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? "Close panel" : "Open panel"} className="mx-auto mb-1 flex h-5 w-full items-center justify-center md:hidden">
          <span className="h-1 w-10 rounded-full bg-black/25 dark:bg-white/30" />
        </button>
        <div className="hidden items-start justify-between gap-2 md:flex">
          <div>
            <p className="text-[15px] font-semibold text-ink">Live city</p>
            <p className="text-[12px] text-muted">{h ? "Drag to orbit · right-drag to pan · scroll to zoom" : "Loading…"}</p>
          </div>
          <button
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            className="rounded-control px-2 py-1 text-[12px] text-muted hover:bg-black/5 hover:text-ink dark:hover:bg-white/5"
          >
            {open ? "Hide panel" : "Show panel"}
          </button>
        </div>
        <div className="grid gap-1 md:mt-2.5" style={{ gridTemplateColumns: `repeat(${Math.max(1, modes.length)}, minmax(0, 1fr))` }} role="tablist" aria-label="Layer">
          {modes.map((m) => (
            <button
              key={m.id}
              role="tab"
              aria-selected={mode === m.id}
              onClick={() => {
                setMode(m.id);
                setOpen(true);
              }}
              className={cn(
                "flex flex-col items-center gap-0.5 rounded-control px-1 py-1.5 text-[10px] font-medium transition-colors",
                mode === m.id ? "bg-primary text-on-primary" : "text-muted hover:bg-black/5 hover:text-ink dark:hover:bg-white/5"
              )}
            >
              <m.icon className="h-4 w-4" />
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <div key={mode} className={cn("min-h-0 flex-1 animate-[fadein_.3s_ease-out] overflow-y-auto px-4 py-3", !open && "hidden")}>
        {!h ? <p className="text-[13px] text-muted">The city is loading…</p> : null}
        {h && mode === "overview" ? <OverviewMode /> : null}
        {h && mode === "live" ? <LiveMode /> : null}
        {h && mode === "traffic" ? <TrafficMode /> : null}
        {h && mode === "emergency" ? <EmergencyMode /> : null}
        {h && mode === "surveillance" ? <CctvMode /> : null}
        {h && mode === "environment" ? <AirMode /> : null}
        {h && mode === "citizen" ? <CitizenMode reporting={reporting} setReporting={setReporting} /> : null}
      </div>
    </aside>
  );
}

function Kpi({ label, value, tone }: { label: string; value: React.ReactNode; tone?: "good" | "warn" | "bad" }) {
  return (
    <div className="rounded-control bg-black/[0.04] px-3 py-2 dark:bg-white/5">
      <p className="text-[11px] text-muted">{label}</p>
      <p className={cn("text-[17px] font-semibold tabular-nums", tone === "bad" ? "text-danger" : tone === "warn" ? "text-warning" : tone === "good" ? "text-success" : "text-ink")}>{value}</p>
    </div>
  );
}

function MoreLink({ href, label }: { href: string; label: string }) {
  const { user } = useAuth();
  if (!user || !canOpen(user.role, href)) return null;
  return (
    <Link href={href} className="mt-4 flex items-center justify-between rounded-control border border-black/10 px-3 py-2 text-[13px] text-ink hover:bg-black/5 dark:border-white/10 dark:hover:bg-white/5">
      {label}
      <ArrowRight className="h-4 w-4 text-muted" />
    </Link>
  );
}

function FlyList({ items }: { items: { id: string; label: string; sub?: string; x: number; z: number }[] }) {
  const h = useCity3D()!;
  return (
    <ul className="space-y-0.5">
      {items.map((it) => (
        <li key={it.id}>
          <button onClick={() => h.engine.rig.flyTo(it.x, it.z, 120, 0.95)} className="flex w-full items-center justify-between gap-2 rounded-[6px] px-2 py-1.5 text-left text-[13px] hover:bg-black/5 dark:hover:bg-white/5">
            <span className="min-w-0">
              <span className="block truncate text-ink">{it.label}</span>
              {it.sub ? <span className="block truncate text-[11px] text-muted">{it.sub}</span> : null}
            </span>
            <MapPin className="h-3.5 w-3.5 shrink-0 text-muted" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function OverviewMode() {
  const h = useCity3D()!;
  const s = h.traffic.stats();
  const sc = h.scenarios.status;
  const { alerts } = useCity();
  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        <Kpi label="Vehicles on road" value={s.vehicles} />
        <Kpi label="Avg speed" value={`${s.speedKmh.toFixed(0)} km/h`} tone={s.speedKmh < 15 ? "warn" : "good"} />
        <Kpi label="Signals" value={`${s.signals} adaptive`} />
        <Kpi label="Active incident" value={sc ? sc.phase : "None"} tone={sc ? "bad" : "good"} />
      </div>
      <LifeStatus />
      <p className="eyebrow mb-1 mt-4">Key buildings</p>
      <FlyList items={PLACES.filter((p) => ["command", "hospital", "police", "fire", "civic", "airport", "station"].includes(p.kind)).map((p) => ({ id: p.id, label: p.name, x: p.x, z: p.z }))} />
      <p className="mt-4 text-[12px] text-muted">{alerts.length} alerts on record. The full KPI dashboard and analytics are one click away.</p>
      <MoreLink href="/overview" label="Open the dashboard" />
    </div>
  );
}

/** Waris Palace: live CCTV, who's home, gates, helicopter; fly there or look inside. */
function HomePanel() {
  const h = useCity3D()!;
  const home = h.life.newtown.home;
  const st = home.status();
  const boxes = useRef<(HTMLDivElement | null)[]>([]);
  const [, tick] = useState(0);
  useEffect(() => {
    // Mount the live CCTV canvases (the house paints them four times a second).
    home.feeds.forEach((f, i) => {
      const box = boxes.current[i];
      if (box && f.canvas && f.canvas.parentElement !== box) {
        f.canvas.className = "block h-auto w-full rounded-[6px] bg-black";
        box.appendChild(f.canvas);
      }
    });
    const id = window.setInterval(() => tick((x) => x + 1), 1000);
    return () => window.clearInterval(id);
  }, [home]);
  const small = "rounded-control px-2 py-1 text-[11.5px] font-medium hover:bg-black/5 dark:hover:bg-white/5";
  return (
    <div className="mb-3 rounded-card border border-hair p-2.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-[13px] font-semibold text-ink">🏛️ Waris Palace · live</p>
        <div className="flex gap-1">
          <button className={small} onClick={() => h.engine.rig.flyTo(home.centre.x, home.centre.z, 70, 0.85)}>
            Fly there
          </button>
          <button className={small} onClick={() => ((home.xray = (home.xray + 1) % 3), tick((x) => x + 1))}>
            {home.xray === 0 ? "X-ray" : home.xray === 1 ? "Ground floor" : "Whole house"}
          </button>
          <button className={small} onClick={() => (home.openGate(10), tick((x) => x + 1))}>
            Open gate
          </button>
        </div>
      </div>
      <div className="mb-2 flex flex-wrap gap-1">
        {(
          [
            ["🚁 Heli tour", () => home.heliTrip()],
            [home.lightsOn ? "💡 Lights off" : "💡 Lights on", () => home.toggleLights()],
            [home.acOn ? "❄️ AC off" : "❄️ AC on", () => home.toggleAC()],
            ["AC −", () => home.setAC(-1)],
            ["AC +", () => home.setAC(1)],
          ] as [string, () => void][]
        ).map(([label, f]) => (
          <button key={label} className={cn(small, "border border-hair")} onClick={() => (f(), tick((x) => x + 1))}>
            {label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {home.feeds.map((f, i) => (
          <div key={f.name} ref={(el) => void (boxes.current[i] = el)} className="relative overflow-hidden rounded-[6px] bg-black" aria-label={f.name} />
        ))}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11.5px]">
        <span className="text-muted">Gate</span>
        <span className="text-right text-ink">{st.gate}</span>
        <span className="text-muted">People inside</span>
        <span className="text-right text-ink">{st.people}</span>
        <span className="text-muted">Cameras</span>
        <span className="text-right text-success">{st.cameras} online · recording</span>
        <span className="text-muted">Detection</span>
        <span className="text-right text-ink">
          {home.vision?.engine === "yolo" ? `YOLOv8n · ${home.vision.ms.toFixed(0)} ms` : "Scene tracker"} ·{" "}
          {Object.values(home.detections).reduce((n, d) => n + d.length, 0)} objects
        </span>
        <span className="text-muted">AC</span>
        <span className="text-right text-ink">{st.ac ? `${st.ac} °C` : "AC off"} · {st.power} kW</span>
        <span className="text-muted">Helicopter</span>
        <span className="text-right text-ink">{st.heli}</span>
        <span className="text-muted">Family SUV</span>
        <span className="text-right text-ink">{st.car}</span>
      </div>
      <ul className="mt-2 max-h-24 space-y-0.5 overflow-auto text-[11px] text-muted">
        {home.log.slice(0, 6).map((e, i) => (
          <li key={i}>
            <span className="tabular-nums">{e.at}</span> · {e.text}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Live ops: track vehicles, and watch (and stress-test) the grid, water, bins and car parks. */
function LiveMode() {
  const h = useCity3D()!;
  const L = h.live;
  const items = L.tracked();
  const health = L.health();
  const demand = L.districts.reduce((a, d) => a + d.load, 0);
  const off = L.districts.filter((d) => !d.up);
  const tone = (t: "good" | "warn" | "bad") => (t === "bad" ? "text-danger" : t === "warn" ? "text-warning" : "text-success");
  const bar = (v: number, t: "good" | "warn" | "bad") => (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
      <div className={cn("h-full rounded-full", t === "bad" ? "bg-danger" : t === "warn" ? "bg-warning" : "bg-success")} style={{ width: `${Math.max(2, Math.min(100, v * 100))}%` }} />
    </div>
  );
  const small = "rounded-control px-2 py-1 text-[11.5px] font-medium hover:bg-black/5 disabled:opacity-40 dark:hover:bg-white/5";
  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        <Kpi label="City health" value={`${health}/100`} tone={health > 80 ? "good" : health > 60 ? "warn" : "bad"} />
        <Kpi label="Grid demand" value={`${Math.round(demand)} MW`} tone={off.length ? "bad" : "good"} />
        <Kpi label="Rooftop solar" value={`${Math.round(L.solar)} MW`} tone={L.solar > 5 ? "good" : undefined} />
        <Kpi label="Reservoir" value={`${Math.round(L.reservoir)}%`} tone={L.reservoir < 50 ? "warn" : "good"} />
      </div>

      <p className="eyebrow mb-1 mt-4">Live tracking</p>
      {L.following ? (
        <div className="mb-2 flex items-center justify-between rounded-control bg-primary/10 px-3 py-2 text-[12.5px]">
          <span className="min-w-0 truncate">
            Following <b>{items.find((i) => i.id === L.following)?.label ?? "…"}</b>
          </span>
          <button className={small} onClick={() => L.track(null)}>
            Stop
          </button>
        </div>
      ) : (
        <p className="mb-1 text-[12px] text-muted">Tap a vehicle to follow it with the camera.</p>
      )}
      <HomePanel />

      {(["Transit", "Emergency", "Fleet", "Patrol", "Home"] as const).map((g) => {
        const rows = items.filter((i) => i.group === g);
        if (!rows.length) return g === "Emergency" ? <p key={g} className="px-2 py-1 text-[11.5px] text-muted">No emergency units on a call — start a scenario in Emergency to see them here.</p> : null;
        return (
          <ul key={g} className="space-y-0.5">
            {g === "Patrol" || g === "Home" ? <li className="eyebrow mt-2 px-2 text-[10.5px]">{g === "Home" ? "Waris Palace · people & vehicles" : "Police patrols, riders & school vans"}</li> : null}
            {rows.map((it) => (
              <li key={it.id}>
                <button
                  onClick={() => L.track(L.following === it.id ? null : it.id)}
                  aria-pressed={L.following === it.id}
                  className={cn("flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-left text-[13px] hover:bg-black/5 dark:hover:bg-white/5", L.following === it.id && "bg-primary/10")}
                >
                  <span aria-hidden className="text-[16px]">{it.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-ink">{it.label}</span>
                    <span className="block truncate text-[11px] text-muted">{it.info}</span>
                  </span>
                  <span className="shrink-0 text-[12px] tabular-nums text-muted">{Math.round(it.speedKmh)} km/h</span>
                </button>
              </li>
            ))}
          </ul>
        );
      })}

      <p className="eyebrow mb-1 mt-4">Power grid</p>
      <ul className="space-y-2">
        {L.districts.map((d) => {
          const k = d.load / d.cap;
          const t = !d.up ? "bad" : k > 0.9 ? "warn" : "good";
          return (
            <li key={d.id} className="text-[12.5px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-ink">{d.name}</span>
                <span className={cn("tabular-nums", tone(t))}>{d.up ? `${Math.round(d.load)} / ${d.cap} MW` : d.crew ? "Off · crew en route" : d.restoreAt ? "Off · restoring" : "Off"}</span>
                <button className={small} disabled={!d.up} onClick={() => L.tripSubstation(d.id)}>
                  Trip
                </button>
              </div>
              {bar(k, t)}
            </li>
          );
        })}
      </ul>

      <div className="mt-4 flex items-center justify-between">
        <p className="eyebrow">Water network</p>
        <button className={small} onClick={() => L.injectLeak()}>
          Burst a main
        </button>
      </div>
      <ul className="space-y-1">
        {L.zones.map((z) => {
          const t = z.pressure < 2.2 ? "bad" : z.pressure < 2.8 ? "warn" : "good";
          return (
            <li key={z.id} className="flex items-center justify-between gap-2 text-[12.5px]">
              <button className="truncate text-left text-ink hover:underline" onClick={() => h.engine.rig.flyTo(z.x, z.z, 140, 0.95)}>
                {z.name}
              </button>
              <span className="text-[11px] text-muted">{z.leak ? (z.fixAt ? "repairing" : z.detected ? "leak found · crew out" : "pressure falling") : "normal"}</span>
              <span className={cn("w-16 text-right tabular-nums", tone(t))}>{z.pressure.toFixed(2)} bar</span>
            </li>
          );
        })}
      </ul>

      <p className="eyebrow mb-1 mt-4">Smart bins</p>
      <ul className="space-y-1.5">
        {L.bins.map((b) => {
          const t = b.fill > 85 ? "bad" : b.fill > 60 ? "warn" : "good";
          return (
            <li key={b.id} className="text-[12.5px]">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-ink">{b.name}</span>
                <span className={cn("tabular-nums", tone(t))}>{b.truck ? "truck en route" : `${Math.round(b.fill)}%`}</span>
                <button className={small} disabled={b.truck} onClick={() => L.collect(b.id)}>
                  Collect
                </button>
              </div>
              {bar(b.fill / 100, t)}
            </li>
          );
        })}
      </ul>
      <Toggle checked={L.autoDispatch} onChange={(v) => (L.autoDispatch = v)} label="Auto-dispatch refuse trucks" hint="Bins over 85% call the nearest truck on their own." />

      <p className="eyebrow mb-1 mt-3">Car parks</p>
      <ul className="space-y-1.5">
        {L.lots.map((l) => {
          const k = l.occ / l.cap;
          const t = k > 0.92 ? "bad" : k > 0.75 ? "warn" : "good";
          return (
            <li key={l.id} className="text-[12.5px]">
              <div className="flex justify-between">
                <span className="text-ink">{l.name}</span>
                <span className={cn("tabular-nums", tone(t))}>{Math.max(0, Math.round(l.cap - l.occ))} free</span>
              </div>
              {bar(k, t)}
            </li>
          );
        })}
      </ul>

      <p className="eyebrow mb-1 mt-4">Control-room log</p>
      {L.log.length ? (
        <ul className="space-y-1">
          {L.log.slice(0, 10).map((e, i) => (
            <li key={i} className="flex gap-2 text-[12px]">
              <span className="shrink-0 tabular-nums text-muted">{e.at}</span>
              <span className={cn(e.tone === "bad" ? "text-danger" : e.tone === "warn" ? "text-warning" : "text-ink")}>{e.text}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[12px] text-muted">All systems normal. Try tripping a substation or bursting a main.</p>
      )}
    </div>
  );
}

function LifeStatus() {
  const h = useCity3D()!;
  const st = h.life.status();
  const rows: { icon: React.ComponentType<{ className?: string }>; label: string; value: string; x: number; z: number; r: number }[] = [
    { icon: TrainFront, label: "Heritage steam train", value: st.train, x: RAIL.station, z: RAIL.z, r: 110 },
    { icon: Plane, label: "Flight AI-27", value: st.plane, x: (RUNWAY.x0 + RUNWAY.x1) / 2, z: RUNWAY.z, r: 200 },
    { icon: Mountain, label: "Adventure Zone", value: `Paragliding: ${st.adventure.paragliders} in the air · bungee: ${st.adventure.bungee} (${st.adventure.jumps} jumps) · rafting: ${st.adventure.rafting}`, x: ADVENTURE.bungee.x + 10, z: ADVENTURE.bungee.z + 20, r: 150 },
    { icon: Milk, label: "Alpine Dairy Farm", value: st.farm, x: (FARM.pasture.x0 + FARM.pasture.x1) / 2, z: (FARM.pasture.z0 + FARM.pasture.z1) / 2, r: 60 },
    { icon: Tent, label: "Pine Hollow Campsite", value: st.camp, x: CAMP.x, z: CAMP.z, r: 42 },
    { icon: Waves, label: "River Barrage", value: st.barrage, x: (BARRAGE.x0 + BARRAGE.x1) / 2, z: BARRAGE.z - 6, r: 120 },
    { icon: Clock, label: "Clock tower", value: `Shows ${formatHour(h.engine.hour)} on all four faces · Swiss flag flying`, x: CLOCK_TOWER.x, z: CLOCK_TOWER.z, r: 70 },
    { icon: FerrisWheel, label: "Riverside Fair", value: `Wheel ${st.fair.wheel.toLowerCase()} · carousel ${st.fair.carousel.toLowerCase()} · ~${st.fair.visitors} visitors`, x: FAIR.x, z: FAIR.z, r: 95 },
  ];
  return (
    <>
      <p className="eyebrow mb-1 mt-4">City life · {formatHour(h.engine.hour)}</p>
      <ul className="space-y-0.5">
        {rows.map((r) => (
          <li key={r.label}>
            <button onClick={() => h.engine.rig.flyTo(r.x, r.z, r.r, 0.98)} className="flex w-full items-start gap-2 rounded-[6px] px-2 py-1.5 text-left hover:bg-black/5 dark:hover:bg-white/5">
              <r.icon className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
              <span className="min-w-0">
                <span className="block text-[13px] text-ink">{r.label}</span>
                <span className="block text-[11px] leading-4 text-muted">{r.value}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-[11px] text-muted">{st.lamps} street lamps switch on at dusk{st.crossingClosed ? " · level crossing closed" : ""}.</p>
    </>
  );
}

function EdgeAIPanel() {
  const h = useCity3D()!;
  const tr = h.traffic;
  const ai = tr.stats().ai;
  const total = Object.values(ai.states).reduce((a, b) => a + b, 0) || 1;
  const bar: [keyof typeof ai.states, string, string][] = [
    ["free", "Clear road", "#2fd07a"],
    ["follow", "Following", "#35b7ff"],
    ["yield", "Yielding", "#ffb21e"],
    ["brake", "Braking for hazard", "#ff4b3a"],
    ["stop", "Stopped (signal / queue)", "#ff2a6a"],
  ];
  return (
    <div className="mt-4 rounded-control border border-black/10 p-3 dark:border-white/10">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
          <BrainCircuit className="h-4 w-4 text-primary" /> On-board perception (edge AI)
        </p>
        <Toggle checked={tr.aiVisible} onChange={(v) => tr.setAIVisible(v)} label="" />
      </div>
      <p className="mt-1 text-[11px] leading-4 text-muted">Every vehicle projects its planned path and checks it against the footprints of nearby vehicles; junctions are reserved so crossing paths never overlap. Scan beams show each car&apos;s state.</p>
      <div className="mt-2 flex h-2 overflow-hidden rounded-full" aria-hidden="true">
        {bar.map(([k, , c]) => (
          <span key={k} style={{ width: `${(ai.states[k] / total) * 100}%`, background: c }} />
        ))}
      </div>
      <ul className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px]">
        {bar.map(([k, label, c]) => (
          <li key={k} className="flex items-center justify-between gap-1">
            <span className="flex items-center gap-1 text-muted">
              <span className="h-2 w-2 rounded-full" style={{ background: c }} /> {label}
            </span>
            <span className="tabular-nums text-ink">{ai.states[k]}</span>
          </li>
        ))}
      </ul>
      <div className="mt-2 grid grid-cols-3 gap-1.5">
        <Kpi label="Path checks/s" value={ai.checksPerSec.toLocaleString()} />
        <Kpi label="Fleet scan" value={`${ai.latencyMs} ms`} />
        <Kpi label="Overlaps" value={ai.overlaps} tone={ai.overlaps ? "bad" : "good"} />
        <Kpi label="Yields" value={ai.yields} />
        <Kpi label="Hazard brakes" value={ai.brakes} />
        <Kpi label="Junction holds" value={ai.conflictsHeld} />
        <Kpi label="Box kept clear" value={ai.boxHeld} />
        <Kpi label="Re-routes" value={ai.reroutes} />
        <Kpi label="Min gap" value={`${Math.max(0, ai.minClearance).toFixed(1)} m`} tone={ai.minClearance < 0 ? "warn" : "good"} />
      </div>
      <p className="mt-1.5 text-[10px] leading-4 text-muted">Overlaps and min gap come from an independent audit of every vehicle pair, twice a second.</p>
    </div>
  );
}

function TrafficMode() {
  const h = useCity3D()!;
  const tr = h.traffic;
  const s = tr.stats();
  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        <Kpi label="Vehicles" value={s.vehicles} />
        <Kpi label="Avg speed" value={`${s.speedKmh.toFixed(0)} km/h`} tone={s.speedKmh < 15 ? "warn" : "good"} />
        <Kpi label="Queued" value={`${Math.round(s.stoppedPct * 100)}%`} />
        <Kpi label="Phase changes" value={tr.switches} />
      </div>
      <p className="eyebrow mb-1 mt-3">Demand</p>
      <Segmented
        ariaLabel="Traffic level"
        value={tr.target <= 80 ? "night" : tr.target >= 210 ? "rush" : "day"}
        onChange={(v) => tr.setTarget(v === "night" ? 70 : v === "rush" ? 260 : 150)}
        options={[
          { id: "night", label: "Quiet" },
          { id: "day", label: "Normal" },
          { id: "rush", label: "Rush hour" },
        ]}
      />
      <label className="mt-2 block text-[12px] text-muted" htmlFor="fleet3d">
        Vehicles on the island: {tr.target}
      </label>
      <input id="fleet3d" type="range" min={0} max={320} step={4} value={tr.target} onChange={(e) => tr.setTarget(Number(e.target.value))} className="w-full" />
      <label className="mt-1 block text-[12px] text-muted" htmlFor="speed3d">
        Speed limit: {Math.round(40 * tr.speedLimit)} km/h
      </label>
      <input id="speed3d" type="range" min={0.5} max={1.3} step={0.05} value={tr.speedLimit} onChange={(e) => (tr.speedLimit = Number(e.target.value))} className="w-full" />
      <label className="mt-1 block text-[12px] text-muted" htmlFor="cycle3d">
        Signal phase: {tr.cycle} s {tr.adaptive ? "(adaptive maximum ×1.6)" : "(fixed)"}
      </label>
      <input id="cycle3d" type="range" min={10} max={40} step={2} value={tr.cycle} onChange={(e) => (tr.cycle = Number(e.target.value))} className="w-full" />
      <Button size="sm" variant="secondary" className="mt-2 w-full" onClick={() => tr.clearJams()}>
        Clear jams (tow stuck vehicles)
      </Button>
      <Toggle checked={tr.adaptive} onChange={(v) => (tr.adaptive = v)} label="Adaptive signals" hint="Serve the longer queue; off = fixed 20 s cycle." />
      <Toggle checked={tr.priorityEnabled} onChange={(v) => (tr.priorityEnabled = v)} label="Emergency green wave" hint="Signals ahead of ambulances turn green; traffic pulls over." />
      <Button
        size="sm"
        className="mt-2 w-full"
        onClick={() => {
          const dests = PLACES.filter((p) => p.kind === "residential" || p.kind === "station" || p.kind === "airport");
          const d = dests[Math.floor(Math.random() * dests.length)];
          const hosp = PLACES.find((p) => p.kind === "hospital")!;
          tr.dispatch("ambulance", `Ambulance → ${d.name}`, hosp.x, hosp.z, d.x, d.z);
          h.engine.rig.flyTo(hosp.x, hosp.z, 150, 0.9);
        }}
      >
        <Ambulance className="h-4 w-4" /> Dispatch ambulance
      </Button>
      <ul className="mt-2 space-y-1.5">
        {tr.units
          .filter((u) => u.kind === "ambulance")
          .slice(0, 4)
          .map((u) => {
            const took = (u.arrivedAt ?? tr.t) - u.startedAt;
            return (
              <li key={u.id} className="rounded-control bg-black/[0.04] px-2.5 py-1.5 text-[12px] dark:bg-white/5">
                <p className="text-ink">{u.label}</p>
                <p className="text-muted">
                  {u.done ? "Arrived in" : "Elapsed"} {took.toFixed(0)} s · {u.signalsCleared} signals cleared
                  {u.done && u.estimate > took ? <span className="text-success"> · {(u.estimate - took).toFixed(0)} s saved</span> : null}
                </p>
              </li>
            );
          })}
      </ul>
      <EdgeAIPanel />
      <p className="eyebrow mb-1 mt-4">Most congested roads</p>
      <ul className="space-y-1 text-[12px]">
        {s.worst.map((w) => (
          <li key={w.id} className="flex justify-between">
            <span className="text-ink">{w.name}</span>
            <span className="tabular-nums text-muted">{Math.round(w.value * 100)}/100</span>
          </li>
        ))}
      </ul>
      <MoreLink href="/traffic" label="Full traffic analytics (thousands of vehicles, CV, forecast)" />
    </div>
  );
}

const SCENARIOS: { id: ScenarioKind3; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "fire", label: "Building fire", icon: Flame },
  { id: "flood", label: "Flood", icon: Droplets },
  { id: "accident", label: "Road accident", icon: Car },
  { id: "gas", label: "Gas leak", icon: Factory },
  { id: "earthquake", label: "Earthquake", icon: Activity },
  { id: "evacuation", label: "Evacuation", icon: Users },
];

function EmergencyMode() {
  const h = useCity3D()!;
  const sc = h.scenarios;
  const [level, setLevel] = useState(2);
  const [area, setArea] = useState<ScenarioArea>("city");
  const { pushAlert } = useCity();
  const { toast } = useToast();
  const st = sc.status;
  return (
    <div>
      <div className="mb-2">
        <Segmented
          ariaLabel="Where"
          value={area}
          onChange={(v) => setArea(v as ScenarioArea)}
          options={[
            { id: "city", label: "Old city" },
            { id: "newtown", label: "New Town" },
          ]}
        />
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {SCENARIOS.map((s) => (
          <button
            key={s.id}
            onClick={() => sc.start(s.id, { level, area })}
            className={cn("flex flex-col items-center gap-1 rounded-control border px-1 py-2 text-[11px] transition-colors", sc.active === s.id ? "border-danger bg-danger-soft text-danger" : "border-black/10 text-ink hover:bg-black/5 dark:border-white/10 dark:hover:bg-white/5")}
          >
            <s.icon className="h-4 w-4" />
            {s.label}
          </button>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <Segmented ariaLabel="Severity" value={String(level)} onChange={(v) => setLevel(Number(v))} options={[{ id: "1", label: "Minor" }, { id: "2", label: "Major" }, { id: "3", label: "Severe" }]} />
        {sc.active ? (
          <Button size="sm" variant="secondary" onClick={() => sc.stop()}>
            <Square className="h-3.5 w-3.5" /> Stop
          </Button>
        ) : null}
      </div>
      {sc.active === "gas" || sc.active === "fire" ? (
        <div className="mt-2">
          <label className="text-[12px] text-muted" htmlFor="wind3d">
            Wind from {Math.round(sc.windFrom)}°
          </label>
          <input id="wind3d" type="range" min={0} max={359} defaultValue={sc.windFrom} onChange={(e) => (sc.windFrom = Number(e.target.value))} className="w-full" />
        </div>
      ) : null}
      {st ? (
        <div className="mt-3">
          <p className="text-[14px] font-semibold text-ink">{st.title}</p>
          <p className="text-[12px] text-muted">
            {st.phase} · T+{Math.floor(st.elapsed / 60)}:{String(Math.floor(st.elapsed % 60)).padStart(2, "0")}
          </p>
          <div className="mt-2 grid grid-cols-1 gap-1.5">
            {st.metrics.map((m) => (
              <div key={m.label} className="flex justify-between text-[12px]">
                <span className="text-muted">{m.label}</span>
                <span className={cn("font-medium tabular-nums", m.tone === "bad" ? "text-danger" : m.tone === "warn" ? "text-warning" : m.tone === "good" ? "text-success" : "text-ink")}>{m.value}</span>
              </div>
            ))}
          </div>
          {st.units.length ? (
            <>
              <p className="eyebrow mb-1 mt-3">Responders</p>
              <ul className="space-y-1 text-[12px]">
                {st.units.map((u, i) => (
                  <li key={i} className="flex justify-between">
                    <span className="text-ink">{u.label}</span>
                    <span className="text-muted">{u.status}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          <p className="eyebrow mb-1 mt-3">Log</p>
          <ul className="space-y-1 text-[12px] text-ink">
            {st.log.map((l, i) => (
              <li key={i}>
                <span className="tabular-nums text-muted">+{Math.floor(l.t / 60)}m </span>
                {l.text}
              </li>
            ))}
          </ul>
          <p className="mt-3 rounded-control bg-black/[0.04] px-2.5 py-2 text-[12px] text-ink dark:bg-white/5">{st.advice}</p>
          <Button
            size="sm"
            className="mt-2 w-full"
            onClick={() => {
              pushAlert({ severity: st.kind === "accident" ? "warning" : "critical", source: "emergency", title: st.title, body: `${st.phase}. ${st.advice}`, public: true });
              toast({ tone: "success", title: "Broadcast sent", description: "Shown in the Citizen app's alerts." });
            }}
          >
            <Megaphone className="h-4 w-4" /> Broadcast to citizens
          </Button>
        </div>
      ) : (
        <p className="mt-3 text-[12px] text-muted">Pick where and a scenario. Responders drive the real roads (over the causeway for New Town), signals turn green ahead of them, and flooded or blocked roads close in the traffic model.</p>
      )}
      <MoreLink href="/emergency" label="Detailed scenario models and timelines" />
    </div>
  );
}

function CctvMode() {
  const now = useNow(1000);
  useEffect(() => startSurveillance(), []);
  const events = eventLog.slice(0, 6);
  return (
    <div>
      <p className="eyebrow mb-1">Junction cameras</p>
      <FlyList items={CCTV_NODES.map((c) => ({ id: String(c.node), label: c.name, sub: "Vehicle counting · congestion", x: ROAD_NODES[c.node][0], z: ROAD_NODES[c.node][1] }))} />
      <p className="eyebrow mb-1 mt-4">Analytics events</p>
      <ul className="space-y-1.5">
        {events.length === 0 ? <li className="text-[12px] text-muted">Waiting for events…</li> : null}
        {events.map((e) => (
          <li key={e.id} className="text-[12px]">
            <span className={cn("mr-1.5 inline-block h-2 w-2 rounded-full", e.severity === "critical" ? "bg-danger" : e.severity === "warning" ? "bg-warning" : "bg-info")} />
            <span className="text-ink">{e.title}</span>
            <span className="text-muted"> · {SCENES.find((s) => s.id === e.camera)?.name} · {formatAgo(e.ts, now)}</span>
          </li>
        ))}
      </ul>
      <MoreLink href="/surveillance" label="Open the camera wall" />
    </div>
  );
}

function AirMode() {
  const now = useNow(5000);
  const hour = new Date(now).getHours() + new Date(now).getMinutes() / 60;
  const rs = STATIONS.map((st) => ({ st, r: stationReading(st, 0, hour) })).sort((a, b) => b.r.aqi - a.r.aqi);
  const avg = Math.round(rs.reduce((a, x) => a + x.r.aqi, 0) / rs.length);
  const band = aqiBand(avg);
  return (
    <div>
      <div className="flex items-center gap-3">
        <span className="grid h-14 w-14 place-items-center rounded-full text-[18px] font-semibold" style={{ background: band.color, color: avg > 100 && avg <= 300 ? "#1a1a1a" : "#fff" }}>
          {avg}
        </span>
        <div>
          <p className="text-[14px] font-semibold text-ink">City AQI · {band.label}</p>
          <p className="text-[12px] leading-5 text-muted">{band.advice}</p>
        </div>
      </div>
      <p className="mt-3 text-[12px] text-muted">Pillars over the city show each monitoring site — taller and redder is worse.</p>
      <ul className="mt-2 space-y-1 text-[12px]">
        {rs.slice(0, 8).map(({ st, r }) => (
          <li key={st.id} className="flex items-center justify-between">
            <span className="text-ink">{st.name.replace("CAAQMS ", "")}</span>
            <span className="rounded px-1.5 font-medium tabular-nums" style={{ background: aqiBand(r.aqi).color, color: r.aqi > 100 && r.aqi <= 300 ? "#1a1a1a" : "#fff" }}>
              {r.aqi}
            </span>
          </li>
        ))}
      </ul>
      <MoreLink href="/environment" label="PM2.5/PM10, noise, heat, green cover, ML forecast" />
    </div>
  );
}

function CitizenMode({ reporting, setReporting }: { reporting: string | null; setReporting: (r: null | "pothole" | "garbage" | "water") => void }) {
  const { complaints } = useCity();
  return (
    <div>
      <p className="text-[13px] text-ink">Report a problem by clicking where it is in the city.</p>
      <div className="mt-2 grid grid-cols-3 gap-1.5">
        {(
          [
            ["pothole", "Pothole"],
            ["garbage", "Garbage"],
            ["water", "Water leak"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setReporting(id)}
            className={cn("rounded-control border px-2 py-2 text-[12px]", reporting === id ? "border-primary bg-primary-soft text-primary" : "border-black/10 text-ink hover:bg-black/5 dark:border-white/10")}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="mt-3 text-[12px] text-muted">{complaints.length} complaints filed — track them in the Citizen app.</p>
      <p className="eyebrow mb-1 mt-4">Emergency services</p>
      <FlyList items={PLACES.filter((p) => ["hospital", "police", "fire", "shelter"].includes(p.kind)).map((p) => ({ id: p.id, label: p.name, sub: p.kind === "shelter" ? "Relief shelter" : p.kind === "hospital" ? "Hospital · 108" : p.kind === "police" ? "Police · 112" : "Fire · 101", x: p.x, z: p.z }))} />
      <MoreLink href="/citizen" label="Open the Citizen app" />
    </div>
  );
}
