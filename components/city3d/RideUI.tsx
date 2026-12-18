"use client";

import React, { useEffect, useRef, useState } from "react";
import { CAR_MODELS, CAR_PAINTS, CAR_RIMS, CAR_TRIMS, WARDROBE, type Ride, type RideMode, type WardrobePick } from "@/lib/city3d/ride";
import { useCity3D } from "@/components/city3d/CityView";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth/auth-context";
import { PhoneUI } from "@/components/city3d/PhoneUI";
import dynamic from "next/dynamic";
const BookReader = dynamic(() => import("@/components/city3d/BookReader"), { ssr: false });
const ChessGame = dynamic(() => import("@/components/city3d/games/ChessGame"), { ssr: false });
const Racer3D = dynamic(() => import("@/components/city3d/games/Racer3D"), { ssr: false });

const MODES: { id: RideMode; label: string; icon: string; blurb: string }[] = [
  { id: "walk", label: "Walk around", icon: "🚶", blurb: "Start at home · museum, hop in a car" },
  { id: "car", label: "Drive a car", icon: "🚗", blurb: "Your own car — pick & customise it" },
  { id: "bike", label: "Ride a bike", icon: "🏍️", blurb: "Superbike, leans into turns" },
  { id: "plane", label: "Fly a plane", icon: "✈️", blurb: "Take off from runway 09" },
  { id: "boat", label: "Speedboat", icon: "🚤", blurb: "Open sea off the harbour" },
  { id: "train", label: "Train ride", icon: "🚂", blurb: "Window seat or the driver's cab" },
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
      r.friends.onChange = () => tick((x) => x + 1);
      setRide(r);
    });
    return () => {
      alive = false;
      r?.dispose();
    };
  }, [h]);

  useEffect(() => onRiding(mode), [mode, onRiding]);

  // While riding, hide the map overlays (sensor pins, CCTV cones, congestion ribbons).
  useEffect(() => {
    if (!h || !mode) return;
    const pins = h.sensors.pins.visible, cctv = h.sensors.cctv.visible, heat = h.traffic.heatVisible;
    h.sensors.pins.visible = false;
    h.sensors.cctv.visible = false;
    h.traffic.setHeatVisible(false);
    return () => {
      h.sensors.pins.visible = pins;
      h.sensors.cctv.visible = cctv;
      h.traffic.setHeatVisible(heat);
    };
  }, [h, mode]);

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

  const [garageOpen, setGarageOpen] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(false);
  // An invite link (/?join=CODE) opens with a "join your friends" card.
  const [invite, setInvite] = useState<string | null>(() => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("join")));
  const inviteAt = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("at");
  const joinInvite = () => {
    if (!ride || !invite) return;
    ride.start("walk");
    void ride.friends.join(invite);
    // A golf invite drops you on the first tee.
    if (inviteAt === "golf") window.setTimeout(() => ride.goTo("golf"), 400);
    setInvite(null);
    setFriendsOpen(true);
    window.history.replaceState(null, "", window.location.pathname);
  };
  // Player profile ("sign in"): your name and character, kept on this device and used everywhere (friends, wardrobe).
  const [profile, setProfile] = useState<Profile | null>(() => loadProfile());
  const [signInOpen, setSignInOpen] = useState(false);
  const { user } = useAuth();
  useEffect(() => {
    // Signed in to UrbanPulse: play under that name straight away (no extra card).
    if (loadProfile()) return;
    if (user) {
      const p: Profile = { name: user.name.slice(0, 20), body: "male", since: Date.now() };
      saveProfile(p);
      setProfile(p);
      return;
    }
    // Otherwise (first visit without an account) ask who's playing, unless they skipped it this session.
    let skipped = false;
    try {
      skipped = sessionStorage.getItem("urbanpulse:guest") === "1";
    } catch {
      /* storage unavailable */
    }
    if (!skipped) setSignInOpen(true);
  }, [user]);
  useEffect(() => {
    if (!ride || !profile) return;
    if (ride.friends.name !== profile.name) ride.friends.setName(profile.name);
  }, [ride, profile]);
  const signIn = (p: Profile) => {
    saveProfile(p);
    setProfile(p);
    setSignInOpen(false);
    if (ride) {
      ride.friends.setName(p.name);
      if (ride.pick.body !== p.body) ride.wear({ body: p.body });
    }
  };
  const signOut = () => {
    saveProfile(null);
    setProfile(null);
    setSignInOpen(true);
  };
  const asGuest = () => {
    try {
      sessionStorage.setItem("urbanpulse:guest", "1");
    } catch {
      /* storage unavailable */
    }
    setSignInOpen(false);
  };
  const signInCard = signInOpen ? <SignIn initial={profile} invite={invite} golf={inviteAt === "golf"} onSignIn={signIn} onGuest={asGuest} /> : null;
  const [placesOpen, setPlacesOpen] = useState(false);
  const [homeOpen, setHomeOpen] = useState(false);
  const [wardrobeOpen, setWardrobeOpen] = useState(false);

  // Refresh the dashboard ten times a second while riding.
  useEffect(() => {
    if (!mode) return;
    const t = window.setInterval(() => tick((x) => x + 1), 100);
    return () => window.clearInterval(t);
  }, [mode]);

  if (!ride || !h) return null;

  if (!mode) {
    return (
      <>
      {signInCard}
      <div className="pointer-events-none fixed bottom-[104px] left-1/2 z-20 -translate-x-1/2 md:bottom-6">
        {open ? (
          <div className={cn(glass, "mb-2 grid w-[min(94vw,760px)] grid-cols-2 gap-2 p-2 md:grid-cols-6")}>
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
        {invite ? (
          <div className={cn(glass, "pointer-events-auto mb-2 flex w-[min(94vw,520px)] items-center gap-3 p-3")}>
            <span className="text-[26px]">👥</span>
            <span className="flex-1 text-[13px] text-ink">
              <b>You&apos;re invited</b> {inviteAt === "golf" ? "to play golf at Waris Golf Links" : "to roam UrbanPulse with friends"} · room <b>{invite}</b>
            </span>
            <button className="rounded-full bg-emerald-600 px-4 py-2 text-[13px] font-semibold text-white active:scale-95" onClick={joinInvite}>
              Join &amp; ride
            </button>
            <button className="text-[13px] text-muted" onClick={() => setInvite(null)} aria-label="Dismiss">
              ✕
            </button>
          </div>
        ) : null}
        <div className="flex items-center justify-center gap-2">
          <button
            onClick={() => setSignInOpen(true)}
            className={cn(glass, "flex items-center gap-1.5 rounded-full px-3 py-2 text-[13px] font-semibold text-ink active:scale-95")}
            aria-label={profile ? `Playing as ${profile.name}. Change name or character` : "Sign in"}
          >
            <span aria-hidden>{profile ? (profile.body === "female" ? "👧" : "👦") : "👤"}</span> {profile ? profile.name : "Sign in"}
          </button>
          {profile && !user ? (
            <button onClick={signOut} className="pointer-events-auto rounded-full px-2 py-2 text-[12px] text-muted hover:underline">
              Sign out
            </button>
          ) : null}
          <button
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            className="pointer-events-auto flex items-center gap-2 rounded-full bg-[#111] px-5 py-2.5 text-[14px] font-semibold text-white shadow-pop transition-transform active:scale-95 dark:bg-white dark:text-[#111]"
          >
            <span aria-hidden>🎮</span> {open ? "Close" : "Ride the city"}
          </button>
        </div>
      </div>
      </>
    );
  }

  const hud = ride.hud;
  const road = mode === "car" || mode === "bike";
  const speedLines = road ? Math.max(0, Math.min(1, (hud.speed - 80) / 90)) : 0;
  const isPlane = mode === "plane";
  const isTrain = mode === "train";
  const isWalk = mode === "walk";
  const trainWindow = isTrain && ride.view === "window";
  return (
    <div className="pointer-events-none fixed inset-0 z-30 select-none">
      {signInCard}
      {/* Train window seat: the carriage's frame, curtains and sill around the view. */}
      {trainWindow ? (
        <div aria-hidden className="pointer-events-none absolute inset-0">
          {/* Lens vignette only — the compartment itself is 3D. */}
          <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse 75% 70% at 50% 46%, transparent 60%, rgba(0,0,0,0.35) 100%)" }} />
          <div className="absolute bottom-24 right-4 rounded-md bg-black/45 px-3 py-1.5 text-[11.5px] text-white/85 backdrop-blur-sm md:right-6">
            <span className="text-white/55">Coach B · seat 12 · </span>
            {Math.round(hud.speed)} km/h
          </div>
        </div>
      ) : null}
      {/* Speed lines at the edges when you're really moving. */}
      <div
        aria-hidden
        className="absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: speedLines,
          background: "repeating-conic-gradient(from 0deg at 50% 55%, rgba(255,255,255,0) 0deg 2.2deg, rgba(255,255,255,0.22) 2.2deg 2.5deg)",
          WebkitMaskImage: "radial-gradient(ellipse at 50% 55%, transparent 38%, black 85%)",
          maskImage: "radial-gradient(ellipse at 50% 55%, transparent 38%, black 85%)",
        }}
      />
      {/* Top: what you're in, where you are, and the buttons. */}
      <div className="absolute inset-x-3 top-16 flex items-start justify-between gap-2 md:inset-x-5">
        <div className={cn(dark, "px-4 py-2.5")}>
          <div className="text-[11px] uppercase tracking-[0.14em] text-white/60">{MODES.find((m) => m.id === mode)?.label}</div>
          <div className="max-w-[56vw] truncate text-[14px] font-medium">{hud.status || "—"}</div>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          {isWalk ? (
            <>
              <button className={cn(dark, "px-3 py-2.5 text-[13px] font-semibold active:scale-95", placesOpen && "bg-white/25")} onClick={() => setPlacesOpen((o) => !o)} aria-expanded={placesOpen}>
                📍 Go to
              </button>
              <button className={cn(dark, "px-3 py-2.5 text-[13px] font-semibold active:scale-95", homeOpen && "bg-white/25")} onClick={() => setHomeOpen((o) => !o)} aria-expanded={homeOpen}>
                🏠 Home
              </button>
              <button className={cn(dark, "px-3 py-2.5 text-[13px] font-semibold active:scale-95")} onClick={() => ride.goTo("gym")} title="Go to the home gym with your gym kit on">
                🏋️ Gym
              </button>
              <span className={cn(dark, "flex items-center overflow-hidden p-0 text-[15px] font-semibold")}>
                <button className="px-3 py-2 hover:bg-white/10 active:scale-95" onClick={() => ride.zoom(1 / 1.35)} aria-label="Zoom in" title="Zoom in (+ / scroll / pinch)">
                  ＋
                </button>
                <button className="px-3 py-2 hover:bg-white/10 active:scale-95" onClick={() => ride.zoom(1.35)} aria-label="Zoom out" title="Zoom out (− / scroll / pinch)">
                  −
                </button>
                <button className="px-2.5 py-2 text-[12px] hover:bg-white/10 active:scale-95" onClick={() => ride.frontView()} title="Swing the camera round to face you">
                  🎥 Front
                </button>
                <button className="px-2.5 py-2 text-[12px] hover:bg-white/10 active:scale-95" onClick={() => ride.resetView()} title="Back behind your shoulder">
                  ↺
                </button>
              </span>
            </>
          ) : null}
          <button className={cn(dark, "px-3 py-2.5 text-[13px] font-semibold active:scale-95", (friendsOpen || ride.friends.active) && "bg-emerald-600/90")} onClick={() => setFriendsOpen((o) => !o)} aria-expanded={friendsOpen}>
            👥 Friends{ride.friends.active ? ` · ${ride.friends.count}` : ""}
          </button>
          {mode === "car" || isWalk ? (
            <button className={cn(dark, "px-3 py-2.5 text-[13px] font-semibold active:scale-95", garageOpen && "bg-white/25")} onClick={() => setGarageOpen((o) => !o)} aria-expanded={garageOpen}>
              🎨 My car
            </button>
          ) : null}
          {isWalk ? (
            <div className={cn(dark, "flex items-center gap-1 px-1.5 py-1.5")} role="group" aria-label="Your look">
              {(["hoodie", "gym"] as const).map((k) => (
                <button
                  key={k}
                  aria-pressed={ride.outfit === k}
                  onClick={() => ride.setLook(k)}
                  className={cn("rounded-full px-2.5 py-1 text-[13px] active:scale-95", ride.outfit === k ? "bg-white/25 font-semibold" : "text-white/75 hover:bg-white/10")}
                >
                  {k === "hoodie" ? "🔴 Hoodie" : "💪 Gym"}
                </button>
              ))}
              <button onClick={() => setWardrobeOpen((o) => !o)} aria-expanded={wardrobeOpen} className={cn("rounded-full px-2.5 py-1 text-[13px] active:scale-95", wardrobeOpen ? "bg-white/25 font-semibold" : "text-white/75 hover:bg-white/10")}>
                👕 Wardrobe
              </button>
            </div>
          ) : null}
          {isWalk ? (
            <div className={cn(dark, "flex items-center gap-1 px-1.5 py-1.5")} role="group" aria-label="Pet">
              {(["none", "dog", "cat", "panda"] as const).map((k) => (
                <button
                  key={k}
                  aria-pressed={ride.petKind === k}
                  onClick={() => ride.setPet(k)}
                  className={cn("rounded-full px-2.5 py-1 text-[13px] active:scale-95", ride.petKind === k ? "bg-white/25 font-semibold" : "text-white/75 hover:bg-white/10")}
                >
                  {k === "none" ? "No pet" : k === "dog" ? "🐶 Bruno" : k === "cat" ? "🐱 Mochi" : "🐼 Bao"}
                </button>
              ))}
              {ride.petKind === "dog" || ride.petKind === "panda" ? (
                <button
                  aria-pressed={ride.petOutfit}
                  className={cn("rounded-full px-2.5 py-1 text-[13px] active:scale-95", ride.petOutfit ? "bg-white/20" : "text-white/70 hover:bg-white/10")}
                  onClick={() => ride.setPet(ride.petKind as "dog" | "panda", !ride.petOutfit)}
                >
                  {ride.petKind === "dog" ? "🧢 Hoodie" : "👓 Glasses"}
                </button>
              ) : null}
              {ride.pet ? (
                <button className="rounded-full px-2.5 py-1 text-[13px] text-white/80 hover:bg-white/10 active:scale-95" onClick={() => ride.pet?.trick()}>
                  Trick (G)
                </button>
              ) : null}
            </div>
          ) : null}
          {isWalk ? (
            <button className={cn(dark, "px-3 py-2.5 text-[13px] font-semibold active:scale-95", ride.runMode && "bg-emerald-600/90")} onClick={() => ride.toggleRun()}>
              {ride.runMode ? "🏃 Running (R)" : "🚶 Walk · R to run"}
            </button>
          ) : null}
          {isWalk && ride.canShoot ? (
            <button className={cn(dark, "bg-orange-600/90 px-3 py-2.5 text-[13px] font-semibold active:scale-95")} onClick={() => ride.shoot()}>
              🏀 Shoot (Q)
            </button>
          ) : null}
          {!ride.nearby && ride.takeInfo ? (
            <>
              <button
                className={cn(dark, ride.takeInfo.swap ? "bg-amber-600/90" : "bg-sky-700/90", "px-3 py-2.5 text-[13px] font-semibold active:scale-95")}
                onClick={() => ride.takeOver()}
              >
                {ride.takeInfo.icon} {ride.takeInfo.swap ? "Swap into" : "Take over"} the {ride.takeInfo.label}
                {ride.takeInfo.kmh > 3 ? ` · ${ride.takeInfo.kmh} km/h` : ""} (E)
              </button>
              {ride.takeInfo.more ? (
                <button className={cn(dark, "px-3 py-2.5 text-[13px] font-medium active:scale-95")} onClick={() => ride.cycleTake()} aria-label={`Next vehicle, ${ride.takeInfo.more} in reach`}>
                  ⇥ Next ({ride.takeInfo.more}) (Tab)
                </button>
              ) : null}
            </>
          ) : null}
          {ride.takenInfo?.siren ? (
            <button className={cn(dark, ride.takenInfo.sirenOn ? "bg-red-600/90" : "", "px-3 py-2.5 text-[13px] font-semibold active:scale-95")} aria-pressed={ride.takenInfo.sirenOn} onClick={() => ride.toggleSiren()}>
              🚨 Siren {ride.takenInfo.sirenOn ? "on" : "off"} (L)
            </button>
          ) : null}
          {isWalk && ride.golfInfo ? (
            <button className={cn(dark, "bg-green-700/90 px-3 py-2.5 text-[13px] font-semibold active:scale-95")} onClick={() => ride.golfPlay()}>
              ⛳ {ride.golfInfo.addressing ? "Step away (Q)" : ride.golfInfo.toBall > 4 ? "Go to my ball (Q)" : "Play your ball (Q)"}
            </button>
          ) : null}
          {isWalk && ride.nearby ? (
            <button className={cn(dark, "bg-emerald-600/90 px-3 py-2.5 text-[13px] font-semibold active:scale-95")} onClick={() => ride.enterOrExit()}>
              {ride.nearby === "car" ? "🚗 Get in (E)" : "🏍️ Get on (E)"}
            </button>
          ) : null}
          {road ? (
            <button className={cn(dark, "px-3 py-2.5 text-[13px] font-medium active:scale-95")} onClick={() => ride.enterOrExit(false)}>
              🚶 Get out{ride.takenInfo ? ` of the ${ride.takenInfo.label}` : ""} (E)
            </button>
          ) : null}
          {road ? (
            <button className={cn(dark, "px-3 py-2.5 text-[13px] font-medium active:scale-95")} onClick={() => ride.switchVehicle()}>
              {ride.takenInfo ? "🚗 Back to my car" : mode === "car" ? "🏍️ Switch to bike" : "🚗 Switch to car"}
            </button>
          ) : null}
          <button className={cn(dark, "px-3 py-2.5 text-[13px] font-medium active:scale-95")} onClick={() => ride.toggleView()}>
            {isTrain ? (ride.view === "cockpit" ? "🪟 Window seat" : ride.view === "window" ? "🎥 Outside view" : "🚂 Driver's cab") : isWalk ? (ride.view === "chase" ? "👀 First person" : "🎥 Third person") : ride.view === "chase" ? "🎥 Inside view" : "🎥 Chase view"}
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

      {garageOpen && (mode === "car" || isWalk) ? <Garage ride={ride} onClose={() => setGarageOpen(false)} /> : null}
      {placesOpen && isWalk ? (
        <div className={cn(dark, "absolute right-3 top-[214px] max-h-[calc(100vh-380px)] w-[250px] overflow-auto p-2 md:right-5")}>
          {(
            [
              ["home", "🏠", "Home", "Waris Palace · front door"],
              ["living", "🛋️", "Living room", "Ground floor · TV, sofa"],
              ["kitchen", "🍳", "Kitchen", "Ground floor · Chef Raju"],
              ["security", "📹", "Security room", "Ground floor · CCTV wall"],
              ["upstairs", "🪜", "Upstairs", "Top of the grand staircase"],
              ["bedroom", "🛏️", "Bedroom", "First floor"],
              ["gym", "🏋️", "Home gym", "First floor"],
              ["museum", "🏛️", "Museum", "Lobby — walk the galleries"],
              ["dino", "🦖", "Dinosaur Hall", "T. rex, Stegosaurus, Pteranodons"],
              ["treasury", "💎", "Royal Treasury", "Crown jewels · the great diamond"],
              ["library", "📚", "Grand Library", "Steps and the great doors"],
              ["libraryRotunda", "🏛️", "Library Rotunda", "Reading room under the dome"],
              ["libraryStacks", "📖", "Library stacks", "Rows of books, rolling ladders"],
              ["police", "👮", "Police station", "Walk in · control room, lock-up"],
              ["museumWest", "🚪", "Museum west gate", "Walk in through the open doors"],
              ["golf", "⛳", "Golf links", "Hole 1 tee · Q to play"],
              ["golfCart", "🛺", "Golf cart", "By the clubhouse · E to drive"],
              ["gamezone", "🎮", "Game Zone", "Racing & chess · E at a seat"],
              ["readingRoom", "📖", "Reading desks", "Grand Library · E to read"],
              ["stable", "🐴", "Stable", "Saddled horses · E to ride"],
              ["meadow", "🌾", "Riding meadow", "Grassy fields, bridle path"],
              ["arena", "🏇", "Riding arena", "Sand school with jumps"],
            ] as const
          ).map(([id, icon, label, sub]) => (
            <button
              key={id}
              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-white/10 active:scale-[0.98]"
              onClick={() => {
                ride.goTo(id);
                setPlacesOpen(false);
              }}
            >
              <span className="text-[20px]">{icon}</span>
              <span>
                <span className="block text-[13px] font-semibold">{label}</span>
                <span className="block text-[11px] text-white/60">{sub}</span>
              </span>
            </button>
          ))}
          <p className="px-2.5 pb-1 pt-1.5 text-[11px] leading-snug text-white/55">Or walk: your palace is just south of the museum (cross the street north); the police station is east of the museum.</p>
        </div>
      ) : null}
      {homeOpen && isWalk ? <HomeServices ride={ride} onClose={() => setHomeOpen(false)} onWardrobe={() => (setHomeOpen(false), setWardrobeOpen(true))} /> : null}
      {wardrobeOpen && isWalk ? <Wardrobe ride={ride} onClose={() => setWardrobeOpen(false)} /> : null}
      {friendsOpen ? <FriendsPanel ride={ride} onClose={() => setFriendsOpen(false)} /> : null}

      {/* Speedometer. */}
      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 md:bottom-8">
        <div className={cn(dark, "flex items-end gap-4 px-5 py-3")}>
          <div className="text-center">
            <div className="text-[40px] font-semibold leading-none tabular-nums">{Math.round(hud.speed)}</div>
            <div className="mt-1 text-[11px] uppercase tracking-[0.14em] text-white/60">km/h</div>
          </div>
          {road || isWalk || mode === "horse" ? (
            <div className="pb-1 text-center">
              <div className="text-[24px] font-semibold leading-none">{hud.gear}</div>
              <div className="mt-1 text-[11px] uppercase tracking-[0.14em] text-white/60">{road ? "gear" : "pace"}</div>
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
            ? "Drag to look around · C to switch window seat / outside / driver's cab · Esc to get off"
            : isWalk
              ? "Drag to orbit (drag down = bird's-eye) · scroll / pinch / + − to zoom · Start: your palace front door · 📍 Go to: museum, Dinosaur Hall · 🏠 Home: CCTV, gate, car, food, helicopter, lights, AC · W/A/S/D move · R run mode · Shift sprint · Space jump · G pet trick · drag to turn the camera · E get in a car or bike · Q shoot hoops on the court · run into the football to kick · 1 wave · 2 dance · 6 bhangra · 7 salsa · 8 moonwalk · 9 kiss Aira · 0 coffee date · 3 sit · 4 phone · C first person · Esc exit"
            : isPlane
              ? "Hold W for power — she lifts off at 95 km/h and climbs to 70 m by herself · ↑ or Space climb · ↓ or X dive · A/D or ←/→ bank · S slow down · C view · Esc exit"
              : road
                ? "W/↑ accelerate · S/↓ brake & reverse · A/D or ←/→ steer · Shift boost · Space handbrake · E get out · B car/bike · P paint · C view · drag to look · Esc exit"
                : "W/↑ throttle · S/↓ reverse · A/D or ←/→ steer · Shift boost · C view · drag to look · Esc exit"}
        </p>
      </div>

      {isWalk && ride.golfInfo ? <GolfPad ride={ride} /> : null}
      {ride.golfCartInfo ? <CartPanel ride={ride} /> : null}
      {ride.horseInfo ? <HorsePanel ride={ride} /> : null}
      {ride.portrait && !ride.selfieCam ? <PortraitPanel ride={ride} /> : null}
      {ride.selfieCam ? <SelfieFaces ride={ride} /> : null}
      {ride.phoneOpen ? <PhoneUI ride={ride} /> : null}
      {ride.overlay ? <GameOverlay ride={ride} /> : null}
      {ride.workoutReps >= 0 ? <WorkoutPanel ride={ride} /> : null}
      {ride.carrying ? (
        <button className={cn(dark, "absolute bottom-56 left-1/2 -translate-x-1/2 px-4 py-2.5 text-[14px] font-semibold active:scale-95 md:bottom-52")} onClick={() => ride.putDown()}>
          {ride.carrying} — put it down & enjoy
        </button>
      ) : null}
      {ride.horseNear ? (
        <button className={cn(dark, "absolute bottom-56 left-1/2 -translate-x-1/2 px-4 py-2.5 text-[14px] font-semibold active:scale-95 md:bottom-52")} onClick={() => ride.enterOrExit()}>
          🐴 Ride {ride.horseNear}
        </button>
      ) : null}
      {/* Touch controls (phones and tablets). */}
      {isWalk && !ride.golfInfo ? (
        <div className="absolute bottom-40 left-1/2 flex -translate-x-1/2 gap-2 md:bottom-36">
          {([["wave", "👋"], ["sit", "🪑"], ["phone", "📱"], ["flex", "💪"]] as const).map(([e, icon]) => (
            <button key={e} aria-label={e} className={cn(dark, "grid h-11 w-11 place-items-center text-[20px] active:scale-95")} onClick={() => ride.act(e)}>
              {icon}
            </button>
          ))}
          <DanceButton ride={ride} />
          {ride.pick.body !== "female" ? (
            <button aria-label="Aira" title={ride.partnerOn ? "Aira is with you (tap to let her go)" : "Bring Aira along"} className={cn(dark, "grid h-11 w-11 place-items-center text-[20px] active:scale-95", ride.partnerOn ? "ring-2 ring-pink-300/80" : "opacity-70")} onClick={() => ride.togglePartner()}>
              {ride.partnerOn ? "❤️" : "🤍"}
            </button>
          ) : null}
          {ride.partnerHere ? (
            <>
              <button aria-label="Coffee date" title="Coffee date with Aira (0)" className={cn(dark, "grid h-11 w-11 place-items-center text-[20px] active:scale-95", ride.onDate ? "ring-2 ring-white/70" : "")} onClick={() => ride.coffeeDate()}>
                ☕
              </button>
              <button aria-label="Kiss" title="Kiss Aira (9)" className={cn(dark, "grid h-11 w-11 place-items-center text-[20px] active:scale-95")} onClick={() => ride.kiss()}>
                💋
              </button>
            </>
          ) : null}
          <button aria-label="Phone" title="Your phone (P)" className={cn(dark, "grid h-11 w-11 place-items-center text-[20px] active:scale-95", ride.phoneOpen ? "ring-2 ring-white/70" : "")} onClick={() => ride.togglePhone()}>
            📱
          </button>
          <button aria-label="Portrait" title="Portrait close-up (K)" className={cn(dark, "grid h-11 w-11 place-items-center text-[20px] active:scale-95")} onClick={() => ride.setPortrait(ride.portrait ? null : "close")}>
            📸
          </button>
        </div>
      ) : null}
      {!isTrain ? <TouchControls ride={ride} plane={isPlane} walk={isWalk} /> : null}
    </div>
  );
}

/** A full-screen activity: a book from the library, chess, or Pulse GP. */
function GameOverlay({ ride }: { ride: Ride }) {
  const close = () => ride.closeOverlay();
  const title = ride.overlay === "book" ? "📖 Grand Library" : ride.overlay === "chess" ? "♟️ Chess" : "🏎️ Pulse GP";
  return (
    <div className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-black/55 p-2 backdrop-blur-sm sm:p-6">
      <div className="relative flex h-full max-h-[760px] w-full max-w-[1100px] flex-col overflow-hidden rounded-2xl bg-[#111216] shadow-2xl ring-1 ring-white/10">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 text-white">
          <div className="text-[14px] font-semibold">{title}</div>
          <button className="rounded-md bg-white/10 px-3 py-1 text-[13px]" onClick={close}>
            ✕ Close {ride.overlayFrom === "seat" ? "& get up" : ""}
          </button>
        </div>
        <div className="relative min-h-0 flex-1">
          {ride.overlay === "book" ? <BookReader onClose={close} /> : ride.overlay === "chess" ? <ChessGame /> : <Racer3D onClose={close} />}
        </div>
      </div>
    </div>
  );
}

/** The selfie camera's expression picker (front camera on your phone). */
const WORKOUTS = [
  ["pushup", "🤸", "Push-ups"],
  ["bench", "🏋️", "Bench"],
  ["muscleup", "🧗", "Muscle-ups"],
  ["squat", "🦵", "Squats"],
  ["deadlift", "🏋️‍♂️", "Deadlift"],
  ["press", "🙌", "OH press"],
  ["curl", "💪", "Curls"],
] as const;

/** While you work out: the rep count, other exercises, done. */
/** 💃 opens a little menu of dances: freestyle, bhangra, salsa and the moonwalk / pop routine. */
const DANCES = [
  ["dance", "🕺", "Freestyle", "2"],
  ["bhangra", "🥁", "Bhangra", "6"],
  ["salsa", "💃", "Salsa", "7"],
  ["moonwalk", "🌙", "Moonwalk & pop", "8"],
] as const;
function DanceButton({ ride }: { ride: Ride }) {
  const [open, setOpen] = useState(false);
  const cur = ride.currentEmote;
  const on = DANCES.some(([e]) => cur === e);
  return (
    <div className="relative">
      <button aria-label="Dance" title="Dance (2 freestyle · 6 bhangra · 7 salsa · 8 moonwalk)" className={cn(dark, "grid h-11 w-11 place-items-center text-[20px] active:scale-95", on ? "ring-2 ring-white/70" : "")} onClick={() => (on && !open && cur ? ride.act(cur) : setOpen((o) => !o))}>
        💃
      </button>
      {open ? (
        <div className="absolute bottom-12 left-1/2 flex -translate-x-1/2 flex-col gap-1 rounded-2xl bg-black/70 p-1.5 backdrop-blur">
          {DANCES.map(([e, icon, label, key]) => (
            <button
              key={e}
              className={cn("flex items-center gap-2 whitespace-nowrap rounded-xl px-3 py-1.5 text-left text-[13px] text-white hover:bg-white/15", cur === e ? "bg-white/20" : "")}
              onClick={() => {
                ride.act(e);
                setOpen(false);
              }}
            >
              <span className="text-[16px]">{icon}</span>
              {label}
              <span className="ml-auto pl-3 font-mono text-[10px] text-white/50">{key}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function WorkoutPanel({ ride }: { ride: Ride }) {
  const doing = ride.doing;
  // Tick twice a second for the timers and meters.
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(t);
  }, []);
  const g = ride.gymStats;
  const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
  const bar = (label: string, v: number, color: string) => (
    <div className="flex items-center gap-1.5">
      <span className="w-12 text-right text-[10px] uppercase tracking-wide text-white/60">{label}</span>
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/15">
        <div className="h-full rounded-full" style={{ width: `${Math.round(v * 100)}%`, background: color }} />
      </div>
    </div>
  );
  return (
    <div className="pointer-events-auto absolute left-1/2 top-20 z-20 flex -translate-x-1/2 flex-col items-center gap-2">
      <div className="flex items-center gap-4 rounded-2xl bg-black/60 px-5 py-2 text-white backdrop-blur">
        <div className="text-center">
          <div className="font-mono text-[40px] font-black leading-none">{ride.workoutReps}</div>
          <div className="text-[11px] uppercase tracking-[0.2em] text-white/70">reps</div>
        </div>
        <div className="flex flex-col gap-0.5 text-[11px] text-white/80">
          <div>
            ⏱ set <span className="font-mono font-semibold text-white">{mmss(g.setSec)}</span> · session <span className="font-mono">{mmss(g.sessionSec)}</span>
          </div>
          <div>
            🔁 {g.sets} set{g.sets === 1 ? "" : "s"} done · {g.totalReps} reps · 🔥 ≈{Math.round(g.kcal)} kcal
          </div>
          {bar("Pump", g.pump, "#e0574f")}
          {bar("Sweat", g.sweat, "#5fb3e6")}
        </div>
      </div>
      <div className="flex gap-1.5 rounded-2xl bg-black/50 p-1.5 backdrop-blur">
        {WORKOUTS.map(([k, e, label]) => (
          <button key={k} title={label} className={cn("rounded-xl px-2.5 py-1.5 text-[12px] text-white", doing === k ? "bg-white/30" : "bg-white/10 hover:bg-white/20")} onClick={() => ride.homeAction(k)}>
            {e} <span className="hidden sm:inline">{label}</span>
          </button>
        ))}
        <button className="rounded-xl bg-white/10 px-2.5 py-1.5 text-[12px] text-white hover:bg-white/20" onClick={() => ride.stopWorkout()}>
          ✓ Done
        </button>
      </div>
    </div>
  );
}

function SelfieFaces({ ride }: { ride: Ride }) {
  const faces = [
    ["neutral", "😐"],
    ["smile", "🙂"],
    ["grin", "😁"],
    ["smirk", "😏"],
    ["wink", "😉"],
    ["smoulder", "🔥"],
    ["pout", "😗"],
  ] as const;
  return (
    <div className="pointer-events-auto absolute left-3 top-20 flex flex-col gap-1.5">
      {faces.map(([id, icon]) => (
        <button key={id} className={cn(dark, "grid h-10 w-10 place-items-center text-[20px]", ride.expression === id ? "ring-2 ring-white/70" : "")} onClick={() => ride.setExpression(id)}>
          {icon}
        </button>
      ))}
    </div>
  );
}

/** Portrait mode: framing (close-up, bust, full figure), moving round, and the face. */
function PortraitPanel({ ride }: { ride: Ride }) {
  const chip = (on: boolean) => cn(dark, "px-3 py-2 text-[13px] font-semibold active:scale-95", on ? "ring-2 ring-white/70" : "");
  const faces = [
    ["neutral", "😐", "Natural"],
    ["smile", "🙂", "Smile"],
    ["grin", "😁", "Grin"],
    ["smirk", "😏", "Smirk"],
    ["wink", "😉", "Wink"],
    ["smoulder", "🔥", "Smoulder"],
    ["pout", "😗", "Pout"],
    ["surprised", "😮", "Surprised"],
  ] as const;
  return (
    <div className="pointer-events-auto absolute left-1/2 top-20 flex w-[min(94vw,640px)] -translate-x-1/2 flex-col items-center gap-2">
      <div className="flex flex-wrap justify-center gap-2">
        {(
          [
            ["close", "Close-up"],
            ["bust", "Bust"],
            ["full", "Full figure"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} className={chip(ride.portrait === id)} onClick={() => ride.setPortrait(id)}>
            {label}
          </button>
        ))}
        <button className={chip(false)} aria-label="Move left" onClick={() => ride.orbitPortrait(-0.25)}>
          ⟲
        </button>
        <button className={chip(false)} aria-label="Move right" onClick={() => ride.orbitPortrait(0.25)}>
          ⟳
        </button>
        <button className={chip(false)} onClick={() => ride.setPortrait(null)}>
          ✕ Done
        </button>
      </div>
      <div className="flex flex-wrap justify-center gap-1.5">
        {faces.map(([id, icon, label]) => (
          <button key={id} className={chip(ride.expression === id)} onClick={() => ride.setExpression(id)}>
            {icon} {label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** On horseback: the pace, the gait, jump, rear and dismount. */
function HorsePanel({ ride }: { ride: Ride }) {
  const h = ride.horseInfo!;
  const btn = cn(dark, "grid h-11 min-w-11 place-items-center px-3 text-[14px] font-semibold active:scale-95");
  return (
    <div className="absolute bottom-40 left-1/2 flex -translate-x-1/2 items-center gap-2 md:bottom-36">
      <button className={btn} aria-label="Slower" onClick={() => ride.horseStep(-1)}>
        −
      </button>
      <div className={cn(dark, "px-4 py-2 text-center")}>
        <div className="text-[13px] font-semibold">🐴 {h.name}</div>
        <div className="text-[11px] uppercase tracking-[0.14em] text-white/60">
          {h.gait} · {h.kmh} km/h
        </div>
      </div>
      <button className={btn} aria-label="Faster" onClick={() => ride.horseStep(1)}>
        +
      </button>
      <button className={cn(btn, h.canJump ? "ring-2 ring-amber-300/80" : "opacity-60")} onClick={() => ride.jump()} title="Jump (Space or J) — needs a trot or faster">
        ⤴ Jump
      </button>
      <button className={btn} onClick={() => ride.rear()}>
        Rear
      </button>
      <button className={btn} onClick={() => ride.enterOrExit()}>
        Get off
      </button>
    </div>
  );
}

/** Friends mode: your name, create / join a room, the invite link, who's here, and chat. */
function FriendsPanel({ ride, onClose }: { ride: Ride; onClose: () => void }) {
  const f = ride.friends;
  const [name, setName] = useState(f.name);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const [copied, setCopied] = useState(false);
  const link = f.inviteLink();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked: the link is shown to copy by hand */
    }
  };
  const share = () => {
    const nav = navigator as Navigator & { share?: (d: { title: string; text: string; url: string }) => Promise<void> };
    if (nav.share) void nav.share({ title: "UrbanPulse", text: `Come roam the city with me (room ${f.code})`, url: link }).catch(() => undefined);
    else void copy();
  };
  const input = "w-full rounded-xl bg-white/10 px-2.5 py-2 text-[12.5px] text-white placeholder:text-white/40 outline-none focus:bg-white/15";
  const b = "rounded-xl bg-white/10 px-3 py-2 text-[12.5px] font-semibold hover:bg-white/20 active:scale-95";
  return (
    <div className={cn(dark, "absolute right-3 top-[150px] max-h-[calc(100vh-330px)] w-[min(94vw,360px)] overflow-auto p-3 md:right-5")} onKeyDown={(e) => e.stopPropagation()}>
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[14px] font-semibold">👥 Ride with friends</div>
          <div className="text-[11px] text-white/60">Invite friends with a link — everyone roams the same city together</div>
        </div>
        <button className="rounded-full px-2 py-1 text-[13px] text-white/70 hover:bg-white/10" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      <label className="mt-2 block text-[11px] font-semibold uppercase tracking-wide text-white/55">Your name</label>
      <div className="mt-1 flex gap-1.5">
        <input className={input} value={name} maxLength={20} onChange={(e) => setName(e.target.value)} onBlur={() => f.setName(name)} placeholder="Your name" />
        <button className={b} onClick={() => f.setName(name)}>
          Save
        </button>
      </div>
      {f.status === "off" || f.status === "error" ? (
        <>
          {f.status === "error" ? <div className="mt-2 rounded-lg bg-red-500/20 px-2 py-1.5 text-[11.5px] text-red-100">{f.error}</div> : null}
          <button className={cn(b, "mt-3 w-full bg-emerald-600/90 py-2.5 text-[13px]")} onClick={() => (f.setName(name), void f.hostRoom())}>
            ➕ Create a room &amp; invite friends
          </button>
          <div className="mt-2 flex gap-1.5">
            <input className={input} value={code} onChange={(e) => setCode(e.target.value)} placeholder="Room code or invite link" />
            <button className={b} onClick={() => (f.setName(name), void f.join(code))}>
              Join
            </button>
          </div>
        </>
      ) : f.status === "connecting" ? (
        <div className="mt-3 text-[12.5px] text-white/75">Connecting…</div>
      ) : (
        <>
          <div className="mt-3 rounded-xl bg-white/5 p-2">
            <div className="text-[11px] text-white/60">{f.status === "hosting" ? "Your room" : "Room"}</div>
            <div className="text-[20px] font-bold tracking-[0.2em]">{f.code}</div>
            <div className="mt-1 break-all text-[11px] text-white/60">{link}</div>
            <div className="mt-2 flex gap-1.5">
              <button className={b} onClick={copy}>
                {copied ? "✓ Copied" : "🔗 Copy link"}
              </button>
              <button className={b} onClick={share}>
                📤 Share
              </button>
              <button
                className={b}
                title="A link that drops your friend on the first tee"
                onClick={() => {
                  void navigator.clipboard?.writeText(f.inviteLink("golf")).then(() => {
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1800);
                  });
                }}
              >
                ⛳ Golf invite
              </button>
              <button className={cn(b, "ml-auto bg-red-500/30")} onClick={() => f.leave()}>
                Leave
              </button>
            </div>
          </div>
          <div className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-white/55">Here now · {f.count}</div>
          <div className="mt-1 space-y-0.5 text-[12.5px]">
            <div>
              {ride.pick.body === "female" ? "👧" : "👦"} {f.name} <span className="text-white/50">(you{f.status === "hosting" ? ", host" : ""})</span>
            </div>
            {[...f.players.values()].map((p) => (
              <div key={p.id}>
                {p.look.body === "female" ? "👧" : "👦"} {p.name} <span className="text-white/50">· {p.mode === "walk" ? "on foot" : p.mode === "cart" ? "golf cart" : p.mode}{p.golf ? ` · ⛳ ${p.golf}` : ""}</span>
              </div>
            ))}
          </div>
          <div className="mt-2 max-h-32 space-y-0.5 overflow-auto rounded-xl bg-white/5 p-2 text-[12px]">
            {f.chat.slice(-12).map((c, i) => (
              <div key={i} className={c.name ? "" : "text-white/50 italic"}>
                {c.name ? <b className={c.me ? "text-emerald-300" : "text-sky-300"}>{c.name}: </b> : null}
                {c.text}
              </div>
            ))}
          </div>
          <form
            className="mt-1.5 flex gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              f.say(msg);
              setMsg("");
            }}
          >
            <input className={input} value={msg} maxLength={140} onChange={(e) => setMsg(e.target.value)} placeholder="Say something…" />
            <button className={b} type="submit">
              Send
            </button>
          </form>
        </>
      )}
      <div className="mt-2 text-[10.5px] leading-snug text-white/45">Peer-to-peer (WebRTC via PeerJS). Friends see each other move, drive and chat; traffic and the clock run on each device.</div>
    </div>
  );
}

/**
 * Golf: scorecard and status, big buttons for everything (play / go to the ball,
 * auto shot, call the cart, invite a friend, assist on/off), and while addressing
 * the ball — aim, club and a hold-to-swing button with the power meter (with
 * assist, a mark shows the power that reaches the pin).
 */
function GolfPad({ ride }: { ride: Ride }) {
  const g = ride.golfInfo;
  const [invited, setInvited] = useState("");
  const [showMap, setShowMap] = useState(false);
  if (!g) return null;
  const t = ride.touch;
  const btn = cn(dark, "min-h-11 px-3 py-2 text-[13px] font-semibold active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white");
  const inPlay = g.state === "flight" || g.state === "roll";
  const invite = async () => {
    const f = ride.friends;
    if (!f.active) await f.hostRoom();
    const link = f.inviteLink("golf");
    if (!link) return setInvited("Couldn't open a room — try again");
    const nav = navigator as Navigator & { share?: (d: { title: string; text: string; url: string }) => Promise<void> };
    try {
      const canShare = typeof nav.share === "function";
      if (canShare) await nav.share!({ title: "Golf at UrbanPulse", text: `Play a round with me at Waris Golf Links (room ${f.code})`, url: link });
      else await navigator.clipboard.writeText(link);
      setInvited(canShare ? "Invite sent" : "Invite link copied — send it to a friend");
    } catch {
      setInvited(link);
    }
  };
  return (
    <div className="pointer-events-none absolute bottom-40 left-1/2 flex w-[min(96vw,480px)] -translate-x-1/2 flex-col items-center gap-2 md:bottom-36" role="region" aria-label="Golf controls">
      <div className={cn(dark, "flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-[12.5px]")} aria-live="polite">
        <span className="font-semibold">⛳ Hole {g.hole} · par {g.par}</span>
        <span className="text-white/75">{g.toPin.toFixed(0)} m to the pin</span>
        <span className="ml-auto flex gap-1.5">
          {g.card.map((c) => (
            <span key={c.n} className={cn("rounded-md px-1.5 py-0.5", c.n === g.hole ? "bg-white/25 font-semibold" : "bg-white/10")}>
              {c.n}: {c.strokes || "–"}/{c.par}
            </span>
          ))}
          <span className="rounded-md bg-white/10 px-1.5 py-0.5">Σ {g.total}{g.best !== null ? ` · best ${g.best}` : ""}</span>
        </span>
        <WindBadge wind={g.wind} />
        {g.stats ? (
          <span className="w-full text-[12px] text-white/80">
            Last shot · {g.stats.club} {Math.round(g.stats.power * 100)}%{g.stats.carry > 0 ? ` · carry ${g.stats.carry.toFixed(0)} m` : ""} · total {g.stats.total.toFixed(g.stats.total < 10 ? 1 : 0)} m · {g.stats.lie} · {g.stats.left < 1 ? `${Math.round(g.stats.left * 100)} cm` : `${g.stats.left.toFixed(0)} m`} left
          </span>
        ) : null}
        {g.note ? <span className="w-full text-[13px] font-semibold text-lime-200">{g.note}</span> : null}
      </div>
      {g.addressing ? (
        <div className="flex w-full items-end justify-between gap-2">
          <div className="flex gap-2">
            <Hold label="◀" aria="Aim left" onDown={() => (t.steer = -1)} onUp={() => (t.steer = 0)} className="h-14 w-14" />
            <Hold label="▶" aria="Aim right" onDown={() => (t.steer = 1)} onUp={() => (t.steer = 0)} className="h-14 w-14" />
          </div>
          <div className="flex flex-col items-center gap-1.5">
            <button className={btn} onClick={() => ride.golfClubNext(1)} aria-label={`Club: ${g.club}. Change club`}>
              🏌️ {g.club} ↻
            </button>
            {g.assist ? (
              <button className={cn(btn, "bg-amber-500/90 text-black")} onClick={() => ride.golfAuto()}>
                🎯 Auto shot (Enter)
              </button>
            ) : null}
          </div>
          <div className="flex flex-col items-center gap-1">
            <div className="relative h-3 w-28 overflow-hidden rounded-full bg-black/55" role="meter" aria-label="Swing power" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(g.power * 100)}>
              <div className={cn("h-full", g.power > 0.9 ? "bg-red-500" : "bg-lime-400")} style={{ width: `${Math.round(g.power * 100)}%` }} />
              {g.ideal !== null ? <div className="absolute inset-y-0 w-1 bg-white shadow" style={{ left: `calc(${Math.round(g.ideal * 100)}% - 2px)` }} title="Power for the pin" /> : null}
            </div>
            <Hold label="Swing" aria="Hold to swing, let go to hit" onDown={() => ride.golfCharge(true)} onUp={() => ride.golfCharge(false)} className="h-16 w-16 bg-green-700/85 text-[13px] font-bold" />
          </div>
        </div>
      ) : (
        <div className="pointer-events-auto flex w-full flex-wrap justify-center gap-2">
          <button className={cn(btn, "bg-green-700/90")} disabled={inPlay || g.swinging} onClick={() => ride.golfPlay()}>
            ⛳ {g.toBall > 4 ? "Go to my ball" : "Address the ball"} (Q)
          </button>
          {g.assist ? (
            <button className={cn(btn, "bg-amber-500/90 text-black")} disabled={inPlay || g.swinging} onClick={() => ride.golfAuto()}>
              🎯 Auto shot (Enter)
            </button>
          ) : null}
          <button className={cn(btn, "bg-sky-700/90")} onClick={() => ride.golfRideCart()}>
            🛺 Ride the cart to my ball (Y)
          </button>
          <button className={btn} aria-pressed={g.flyover} onClick={() => ride.golfFlyover()}>
            👁 {g.flyover ? "Stop flyover" : "Hole flyover"} (O)
          </button>
          <button className={btn} aria-expanded={showMap} onClick={() => setShowMap(!showMap)}>
            🗺 {showMap ? "Hide map" : "Course map"}
          </button>
          <button className={btn} onClick={() => ride.golfCallCart()}>
            📣 Call the cart (T)
          </button>
          <button className={btn} onClick={() => void invite()}>
            👥 Invite a friend
          </button>
          <button className={btn} aria-pressed={g.assist} onClick={() => ride.setGolfAssist(!g.assist)}>
            {g.assist ? "🟢 Assist on" : "⚪ Assist off"}
          </button>
        </div>
      )}
      {invited ? <div className={cn(dark, "max-w-full break-all px-3 py-1.5 text-[11.5px]")}>{invited}</div> : null}
      {showMap && !g.addressing ? <CourseMap ride={ride} hint="Tap anywhere on the course — the cart picks you up and drives you there" /> : null}
    </div>
  );
}

/** Wind for the shot: an arrow (up = with you, down = in your face) and a plain-words reading. */
function WindBadge({ wind }: { wind: { speed: number; along: number; cross: number } }) {
  if (wind.speed < 0.3) return <span className="rounded-md bg-white/10 px-1.5 py-0.5">💨 calm</span>;
  const deg = (Math.atan2(wind.cross, wind.along) * 180) / Math.PI;
  const words = [Math.abs(wind.along) > 0.6 ? (wind.along > 0 ? "helping" : "into you") : "", Math.abs(wind.cross) > 0.6 ? (wind.cross > 0 ? "left → right" : "right → left") : ""].filter(Boolean).join(", ");
  return (
    <span className="flex items-center gap-1 rounded-md bg-white/10 px-1.5 py-0.5" aria-label={`Wind ${wind.speed.toFixed(1)} metres per second, ${words}`}>
      <span aria-hidden className="inline-block text-sky-300" style={{ transform: `rotate(${deg}deg)` }}>
        ↑
      </span>
      {wind.speed.toFixed(1)} m/s <span className="text-white/60">{words}</span>
    </span>
  );
}

/**
 * Top-down course map: the three holes, your ball, the cart, you, friends on the course and
 * the cart's destination. Tap a spot to drive there.
 */
function CourseMap({ ride, hint }: { ride: Ride; hint: string }) {
  const m = ride.golfMap;
  if (!m) return null;
  const { x0, x1, z0, z1 } = m.links, W = x1 - x0, H = z1 - z0;
  const tap = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    ride.golfCartTo({ x: x0 + ((e.clientX - r.left) / r.width) * W, z: z0 + ((e.clientY - r.top) / r.height) * H });
  };
  const P = (p: { x: number; z: number }) => ({ cx: p.x - x0, cy: p.z - z0 });
  const windDeg = (Math.atan2(m.wind.z, m.wind.x) * 180) / Math.PI;
  return (
    <div className={cn(dark, "w-full p-2")}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full cursor-crosshair rounded-xl" onClick={tap} role="img" aria-label="Course map. Tap to drive the cart there.">
        <rect width={W} height={H} fill="#3d6b35" rx={3} />
        {m.holes.map((h) => (
          <g key={h.n} opacity={h.n === m.hole ? 1 : 0.6}>
            <line x1={h.tee.x - x0} y1={h.tee.z - z0} x2={h.green.x - x0} y2={h.green.z - z0} stroke="#8fc46f" strokeWidth={9} strokeLinecap="round" />
            <circle {...P(h.green)} r={h.green.r} fill="#a8dc86" />
            <rect x={h.tee.x - x0 - 2} y={h.tee.z - z0 - 2} width={4} height={4} fill="#d9e8c7" />
            <text x={h.tee.x - x0} y={h.tee.z - z0 + 7} fontSize={5} fill="white" textAnchor="middle">
              {h.n}
            </text>
            <line x1={h.cup.x - x0} y1={h.cup.z - z0} x2={h.cup.x - x0} y2={h.cup.z - z0 - 6} stroke="white" strokeWidth={0.6} />
            <path d={`M${h.cup.x - x0} ${h.cup.z - z0 - 6} l4 1.2 l-4 1.2z`} fill="#e0352b" />
          </g>
        ))}
        {m.dest ? (
          <>
            <line x1={m.cart.x - x0} y1={m.cart.z - z0} x2={m.dest.x - x0} y2={m.dest.z - z0} stroke="#5ad1ff" strokeWidth={0.8} strokeDasharray="2 1.5" />
            <circle {...P(m.dest)} r={2.6} fill="none" stroke="#5ad1ff" strokeWidth={1} />
          </>
        ) : null}
        {m.friends.map((f, i) => (
          <circle key={i} {...P(f)} r={1.8} fill="#f6a5d0" stroke="white" strokeWidth={0.4}>
            <title>{f.name}</title>
          </circle>
        ))}
        <circle {...P(m.ball)} r={1.6} fill="white" stroke="black" strokeWidth={0.4} />
        <rect x={m.cart.x - x0 - 2} y={m.cart.z - z0 - 1.3} width={4} height={2.6} rx={0.6} fill="#f4f4f0" stroke="#2f5d3a" strokeWidth={0.5} />
        <circle {...P(m.me)} r={1.7} fill="#ffcc33" stroke="black" strokeWidth={0.4} />
        <g transform={`translate(${W - 9} 9) rotate(${windDeg})`}>
          <circle r={6} fill="black" opacity={0.35} />
          <path d="M-4 0 H3 M1 -2 L4 0 L1 2" stroke="#9be0ff" strokeWidth={1} fill="none" />
        </g>
      </svg>
      <p className="mt-1 text-[11px] text-white/70">{hint} · ⚪ ball · 🟡 you · ▭ cart{m.friends.length ? " · 🩷 friends" : ""}</p>
    </div>
  );
}

/** In the golf cart: where to go (ball, tees, greens, clubhouse…), pace, cinematic camera and the map. */
function CartPanel({ ride }: { ride: Ride }) {
  const c = ride.golfCartInfo;
  const [open, setOpen] = useState(false);
  if (!c) return null;
  const btn = cn(dark, "min-h-11 px-3 py-2 text-[13px] font-semibold active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white");
  return (
    <div className="pointer-events-none absolute bottom-40 left-1/2 flex w-[min(96vw,480px)] -translate-x-1/2 flex-col items-center gap-2 md:bottom-36" role="region" aria-label="Golf cart">
      {c.auto ? (
        <span className={cn(dark, "px-3 py-2 text-[13px] font-semibold")} aria-live="polite">
          🛺 Driving to {c.dest} · {c.toDest.toFixed(0)} m · steer or brake to take over
        </span>
      ) : null}
      <div className="pointer-events-auto flex flex-wrap justify-center gap-2">
        <button className={cn(btn, "bg-sky-700/90")} onClick={() => ride.golfCartToBall()}>
          ⚪ To my ball (Q)
        </button>
        <button className={btn} aria-expanded={open} onClick={() => setOpen(!open)}>
          🧭 {open ? "Close" : "Choose where"}
        </button>
        <button className={btn} onClick={() => ride.setCartSpeed(c.speed === "relaxed" ? "normal" : c.speed === "normal" ? "fast" : "relaxed")} aria-label={`Pace: ${c.speed}. Change pace`}>
          {c.speed === "relaxed" ? "🐢 Relaxed" : c.speed === "fast" ? "🐇 Fast" : "🚶 Normal"} (X)
        </button>
        <button className={btn} aria-pressed={c.cine} onClick={() => ride.toggleCartCine()}>
          🎬 {c.cine ? "Cinematic on" : "Cinematic"} (N)
        </button>
        <button className={btn} onClick={() => ride.enterOrExit(false)}>
          🚶 Get out (E)
        </button>
      </div>
      {open ? (
        <>
          <div className={cn(dark, "grid w-full grid-cols-3 gap-1.5 p-2")}>
            {c.spots.map((s) => (
              <button key={s.id} className="min-h-10 rounded-xl bg-white/10 px-2 py-1.5 text-[12px] font-semibold hover:bg-white/20 active:scale-95" onClick={() => ride.golfCartTo(s.id)}>
                {s.icon} {s.label}
              </button>
            ))}
          </div>
          <CourseMap ride={ride} hint="Tap the map to drive anywhere on the course · 1–3 = hole tees" />
        </>
      ) : null}
    </div>
  );
}

function Hold({ label, aria, onDown, onUp, className }: { label: string; aria?: string; onDown: () => void; onUp: () => void; className?: string }) {
  const active = useRef(false);
  const up = () => {
    if (!active.current) return;
    active.current = false;
    onUp();
  };
  return (
    <button
      aria-label={aria ?? label}
      onKeyDown={(e) => {
        // Keyboard users: hold Space/Enter on the focused button like a finger.
        if ((e.key === " " || e.key === "Enter") && !active.current) {
          e.preventDefault();
          e.stopPropagation();
          active.current = true;
          onDown();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          e.stopPropagation();
          up();
        }
      }}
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

function TouchControls({ ride, plane, walk }: { ride: Ride; plane: boolean; walk?: boolean }) {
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
        {walk ? <Hold label="🏃" className="bg-sky-600/70" onDown={() => (t.pitch = 1)} onUp={() => (t.pitch = 0)} /> : null}
      </div>
    </div>
  );
}


/** Pick and customise your car: model, paint, wheels, trim and wing. Saved in this browser. */
function Garage({ ride, onClose }: { ride: Ride; onClose: () => void }) {
  const c = ride.car;
  const isCoupe = c.model === "coupe";
  const bar = (v: number, max: number) => (
    <div className="h-1 w-full overflow-hidden rounded-full bg-white/15">
      <div className="h-full rounded-full bg-emerald-400" style={{ width: `${Math.round((v / max) * 100)}%` }} />
    </div>
  );
  const swatch = (col: string, on: boolean, pick: () => void, label: string) => (
    <button
      key={col}
      aria-label={label}
      aria-pressed={on}
      onClick={pick}
      className={cn("h-7 w-7 rounded-full border-2 shadow-inner transition-transform active:scale-90", on ? "scale-110 border-white" : "border-white/20")}
      style={{ background: `radial-gradient(circle at 35% 30%, rgba(255,255,255,0.55), transparent 45%), ${col}` }}
    />
  );
  return (
    <div className={cn(dark, "absolute right-3 top-32 max-h-[calc(100vh-190px)] w-[300px] overflow-y-auto p-4 md:right-5")}>
      <div className="mb-3 flex items-center justify-between">
        <div>
          <div className="text-[11px] uppercase tracking-[0.14em] text-white/60">Garage</div>
          <div className="text-[15px] font-semibold">{ride.carModel.label}</div>
        </div>
        <button onClick={onClose} className="rounded-full px-2 py-1 text-[13px] text-white/70 hover:bg-white/10" aria-label="Close garage">
          ✕
        </button>
      </div>
      <div className="mb-1 text-[11px] uppercase tracking-[0.14em] text-white/60">Model</div>
      <div className="grid grid-cols-2 gap-1.5">
        {CAR_MODELS.map((m) => (
          <button
            key={m.id}
            onClick={() => ride.setCar({ model: m.id })}
            aria-pressed={c.model === m.id}
            className={cn("rounded-xl border px-2.5 py-2 text-left transition-colors", c.model === m.id ? "border-emerald-400 bg-emerald-500/20" : "border-white/10 bg-white/5 hover:bg-white/10")}
          >
            <div className="text-[13px] font-semibold">{m.label}</div>
            <div className="mb-1.5 text-[10.5px] text-white/60">{m.blurb}</div>
            <div className="space-y-1">
              {bar(m.boost, 48)}
              {bar(m.accel, 8.5)}
            </div>
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-end gap-3 text-[10px] text-white/50">
        <span>top bar: top speed</span>
        <span>lower: acceleration</span>
      </div>
      <div className="mb-1.5 mt-3 text-[11px] uppercase tracking-[0.14em] text-white/60">Paint</div>
      <div className="flex flex-wrap gap-2">{CAR_PAINTS.map((p) => swatch(p, c.paint === p, () => ride.setCar({ paint: p }), `Paint ${p}`))}</div>
      <label className="mt-2 flex items-center gap-2 text-[12px] text-white/70">
        Custom
        <input type="color" value={c.paint} onChange={(e) => ride.setCar({ paint: e.target.value })} className="h-7 w-12 cursor-pointer rounded border-0 bg-transparent" />
      </label>
      {isCoupe ? (
        <>
          <div className="mb-1.5 mt-3 text-[11px] uppercase tracking-[0.14em] text-white/60">Wheels</div>
          <div className="flex gap-2">{CAR_RIMS.map((p) => swatch(p, c.rim === p, () => ride.setCar({ rim: p }), `Wheels ${p}`))}</div>
          <div className="mb-1.5 mt-3 text-[11px] uppercase tracking-[0.14em] text-white/60">Trim & stripes</div>
          <div className="flex gap-2">{CAR_TRIMS.map((p) => swatch(p, c.trim === p, () => ride.setCar({ trim: p }), `Trim ${p}`))}</div>
          <label className="mt-3 flex items-center justify-between text-[13px]">
            Rear wing
            <button
              role="switch"
              aria-checked={c.wing}
              onClick={() => ride.setCar({ wing: !c.wing })}
              className={cn("relative h-6 w-11 rounded-full transition-colors", c.wing ? "bg-emerald-500" : "bg-white/20")}
            >
              <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all", c.wing ? "left-[22px]" : "left-0.5")} />
            </button>
          </label>
        </>
      ) : (
        <p className="mt-3 text-[11.5px] text-white/55">Wheels, trim and the wing can be changed on the track coupé.</p>
      )}
      <p className="mt-3 text-[11px] text-white/50">{ride.mode === "car" ? "Changes apply straight away. P cycles paint." : "Your parked car changes too — walk up and press E."}</p>
    </div>
  );
}

/** Waris Palace services while you're walking: CCTV, gate, car, food, helicopter, lights, AC. */
function HomeServices({ ride, onClose, onWardrobe }: { ride: Ride; onClose: () => void; onWardrobe: () => void }) {
  const home = ride.home;
  const boxes = useRef<(HTMLDivElement | null)[]>([]);
  const [, tick] = useState(0);
  useEffect(() => {
    const was = home.feedsWanted;
    home.feedsWanted = true;
    home.feeds.forEach((f, i) => {
      const box = boxes.current[i];
      if (box && f.canvas && f.canvas.parentElement !== box) {
        f.canvas.className = "block h-auto w-full rounded-md bg-black";
        box.appendChild(f.canvas);
      }
    });
    const id = window.setInterval(() => tick((x) => x + 1), 500);
    return () => {
      home.feedsWanted = was;
      window.clearInterval(id);
    };
  }, [home]);
  const st = home.status();
  const btn = "rounded-xl bg-white/10 px-2.5 py-2 text-left text-[12px] font-medium hover:bg-white/20 active:scale-95";
  const act = (f: () => void) => () => {
    f();
    tick((x) => x + 1);
  };
  return (
    <div className={cn(dark, "absolute left-3 top-[150px] max-h-[calc(100vh-330px)] w-[min(92vw,330px)] overflow-auto p-3 md:left-5")}>
      <div className="mb-2 flex items-center justify-between">
        <div>
          <div className="text-[14px] font-semibold">🏛️ Waris Palace</div>
          <div className="text-[11px] text-white/60">Home services · live</div>
        </div>
        <button className="rounded-full px-2 py-1 text-[13px] text-white/70 hover:bg-white/10" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {home.feeds.map((f, i) => (
          <div key={f.name} ref={(el) => void (boxes.current[i] = el)} className="overflow-hidden rounded-md bg-black" aria-label={f.name} />
        ))}
      </div>
      <div className="mt-1.5 rounded-lg bg-white/5 px-2 py-1.5 text-[10.5px] leading-snug text-white/65">
        <div className="font-semibold text-white/80">
          {home.vision?.engine === "yolo" ? `🧠 YOLOv8n (ONNX) · ${home.vision.ms.toFixed(0)} ms / frame` : "🧠 Detection: scene tracker (YOLO-style boxes)"}
        </div>
        {home.feeds.map((f) => {
          const d = home.detections[f.name] ?? [];
          const c: Record<string, number> = {};
          for (const x of d) c[x.cls] = (c[x.cls] ?? 0) + 1;
          const line = Object.entries(c).map(([k, n]) => `${n} ${k}${n > 1 ? "s" : ""}`).join(", ");
          return (
            <div key={f.name}>
              {f.name.split(" · ")[0]}: {line || "clear"}
            </div>
          );
        })}
        {home.vision?.engine !== "yolo" && <div className="mt-0.5 text-white/45">Add public/models/yolov8n.onnx to run the real model on these pixels.</div>}
      </div>
      <div className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-white/55">Do something</div>
      <div className="mt-1 grid grid-cols-2 gap-1.5">
        <button className={btn} onClick={act(() => ride.homeAction("tv"))}>📺 Watch TV</button>
        <button className={btn} onClick={act(() => ride.homeAction("shower"))}>🚿 Take a shower</button>
        <button className={btn} onClick={act(() => ride.homeAction("read"))}>📰 Read the paper</button>
        <button className={btn} onClick={act(() => ride.homeAction("sleep"))}>😴 Sleep</button>
        <button className={cn(btn, "col-span-2")} onClick={act(() => (ride.homeAction("wardrobe"), onWardrobe()))}>👕 Walk-in wardrobe</button>
      </div>
      <div className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-white/55">Home gym</div>
      <div className="mt-1 grid grid-cols-2 gap-1.5">
        {WORKOUTS.map(([k, e, label]) => (
          <button key={k} className={btn} onClick={act(() => ride.homeAction(k))}>
            {e} {label}
          </button>
        ))}
      </div>
      <div className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-white/55">House</div>
      <div className="mt-1 grid grid-cols-2 gap-1.5">
        <button className={btn} onClick={act(() => home.openGate(12))}>🚪 Open gate</button>
        <button className={btn} onClick={act(() => home.heliTrip())}>🚁 Helicopter tour</button>
        <button className={btn} onClick={act(() => home.toggleLights())}>{home.lightsOn ? "💡 Lights off" : "💡 Lights on"}</button>
        <button className={btn} onClick={act(() => home.toggleAC())}>{home.acOn ? "❄️ AC off" : "❄️ AC on"}</button>
        <div className="col-span-2 flex items-center justify-between rounded-xl bg-white/10 px-2.5 py-1.5 text-[12px]">
          <span>AC {home.acOn ? `${home.acTemp} °C` : "off"}</span>
          <span className="flex gap-1">
            <button className="rounded-lg px-2.5 py-0.5 hover:bg-white/20" onClick={act(() => home.setAC(-1))} aria-label="Cooler">−</button>
            <button className="rounded-lg px-2.5 py-0.5 hover:bg-white/20" onClick={act(() => home.setAC(1))} aria-label="Warmer">+</button>
          </span>
        </div>
        <button className={btn} onClick={act(() => (home.xray = (home.xray + 1) % 3))}>
          {home.xray === 0 ? "👁️ See inside" : home.xray === 1 ? "👁️ Ground floor" : "👁️ Normal view"}
        </button>
        <button className={btn} onClick={act(() => ride.goTo("home"))}>📍 Go home</button>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11.5px]">
        <span className="text-white/60">Gate</span>
        <span className="text-right">{st.gate}</span>
        <span className="text-white/60">Helicopter</span>
        <span className="text-right">{st.heli}</span>
        <span className="text-white/60">Family SUV</span>
        <span className="text-right">{st.car}</span>
        <span className="text-white/60">Power</span>
        <span className="text-right">{st.power} kW</span>
      </div>
      <ul className="mt-2 space-y-0.5 text-[11px] text-white/60">
        {home.log.slice(0, 4).map((e, i) => (
          <li key={i}>
            <span className="tabular-nums">{e.at}</span> · {e.text}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The walk-in wardrobe: tops, bottoms, shoes, glasses, hair, beard. */
function Wardrobe({ ride, onClose }: { ride: Ride; onClose: () => void }) {
  const [, tick] = useState(0);
  const [busy, setBusy] = useState(false);
  const p = ride.pick;
  const wear = (change: Partial<WardrobePick>) => {
    setBusy(true);
    // Let the "dressing…" note paint before the figure is rebuilt.
    window.setTimeout(() => {
      ride.wear(change);
      setBusy(false);
      tick((x) => x + 1);
    }, 30);
  };
  const her = p.body === "female";
  const herDress = her && WARDROBE.dresses.some((d) => d.id === p.herTop);
  const row = (title: string, items: readonly { id: string; label: string; swatch: string }[], cur: string, key: "top" | "bottom" | "shoes" | "herTop" | "herBottom" | "herShoes") => (
    <div className="mt-2">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-white/55">{title}</div>
      <div className="mt-1 grid grid-cols-3 gap-1.5">
        {items.map((it) => (
          <button
            key={it.id}
            onClick={() => wear({ [key]: it.id } as Partial<WardrobePick>)}
            aria-pressed={cur === it.id}
            className={cn("flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-left text-[11.5px] hover:bg-white/15 active:scale-95", cur === it.id ? "bg-white/25 font-semibold" : "bg-white/5")}
          >
            <span className="h-4 w-4 shrink-0 rounded-full border border-white/40" style={{ background: it.swatch }} />
            <span className="leading-tight">{it.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
  const tog = (label: string, on: boolean, change: Partial<WardrobePick>) => (
    <button onClick={() => wear(change)} aria-pressed={on} className={cn("rounded-xl px-2.5 py-1.5 text-[12px] active:scale-95", on ? "bg-white/25 font-semibold" : "bg-white/5 hover:bg-white/15")}>
      {label}
    </button>
  );
  return (
    <div className={cn(dark, "absolute left-3 top-[150px] max-h-[calc(100vh-330px)] w-[min(94vw,380px)] overflow-auto p-3 md:left-5")}>
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[14px] font-semibold">👕 Walk-in wardrobe</div>
          <div className="text-[11px] text-white/60">{busy ? "Dressing up…" : "Pick a top, bottoms and shoes — saved for next time"}</div>
        </div>
        <button className="rounded-full px-2 py-1 text-[13px] text-white/70 hover:bg-white/10" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      <div className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-white/55">Character</div>
      <div className="mt-1 grid grid-cols-2 gap-1.5">
        {tog("👦 Waris", p.body !== "female", { body: "male" })}
        {tog("👧 Her", p.body === "female", { body: "female" })}
      </div>
      {her ? (
        <>
          {row("Dresses & frocks", WARDROBE.dresses, p.herTop, "herTop")}
          {row("Tops", WARDROBE.tops, p.herTop, "herTop")}
          {!herDress && row("Bottoms", WARDROBE.bottoms, p.herBottom, "herBottom")}
          {row("Shoes", [...WARDROBE.flats, ...WARDROBE.shoes], p.herShoes, "herShoes")}
        </>
      ) : (
        <>
          {row("Tops", WARDROBE.tops, p.top, "top")}
          {row("Bottoms", WARDROBE.bottoms, p.bottom, "bottom")}
          {row("Shoes", WARDROBE.shoes, p.shoes, "shoes")}
        </>
      )}
      <div className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-white/55">Style</div>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {tog("👓 Glasses", p.glasses, { glasses: !p.glasses })}
        {p.body === "female" ? (
          <>
            {tog("🌊 Waist-length waves", p.herHair === "waves", { herHair: "waves" })}
            {tog("💁‍♀️ Shoulder length", p.herHair === "long", { herHair: "long" })}
            {tog("🎀 Bow", !!p.bow, { bow: !p.bow })}
            {tog("Face-framing", p.framing !== false, { framing: p.framing === false })}
            {tog("Nose pin", p.nosePin !== false, { nosePin: p.nosePin === false })}
            {tog("🎀 Ponytail", p.herHair === "ponytail", { herHair: "ponytail" })}
            {tog("🎨 Her portrait face", p.herFace !== "sculpt", { herFace: p.herFace === "sculpt" ? "art" : "sculpt" })}
            {tog("✨ Curtain bangs", p.herBangs !== false, { herBangs: p.herBangs === false })}
            {tog("🪷 Jhumkas", p.herEarrings === "jhumka", { herEarrings: p.herEarrings === "jhumka" ? "hoops" : "jhumka" })}
            {tog("🔴 Bindi", !!p.bindi, { bindi: !p.bindi })}
            {tog("🐢 Claw clip", !!p.clip, { clip: !p.clip })}
            {tog("🕶️ Sunglasses", !!p.sunnies, { sunnies: !p.sunnies })}
            {tog("📿 Necklace", !!p.chain, { chain: !p.chain })}
          </>
        ) : (
          <>
            {tog("🎨 Portrait face", p.face !== "sculpt", { face: p.face === "sculpt" ? "art" : "sculpt" })}
            {tog("🌊 Medium waves", (p.hisHair ?? "") === "flow", { hisHair: "flow" })}
            {tog("💈 Swept back", (p.hisHair ?? "") === "swept", { hisHair: "swept" })}
            {tog("Dark", (p.hisHairColor ?? "dark") === "dark", { hisHairColor: "dark" })}
            {tog("Brown", p.hisHairColor === "brown", { hisHairColor: "brown" })}
            {tog("Caramel", p.hisHairColor === "caramel", { hisHairColor: "caramel" })}
            {tog("🌊 Wavy hair", (p.hisHair ?? "") === "wavy", { hisHair: "wavy" })}
            {tog("Chest hair", p.chestHair !== false, { chestHair: p.chestHair === false })}
            {tog("🌀 Curls", p.hisHair === "curly" || (!p.hisHair && p.curly), { hisHair: "curly", curly: true })}
            {tog("💇 Quiff", p.hisHair === "quiff" || (!p.hisHair && !p.curly), { hisHair: "quiff", curly: false })}
            {tog("🧔 Beard", p.beard, { beard: !p.beard })}
            {p.beard ? tog(p.stubble ? "Stubble" : "Full beard", true, { stubble: !p.stubble }) : null}
            {tog("⛓️ Chain", p.chain !== false, { chain: p.chain === false })}
            {tog("💍 Hoop earring", !!p.hoop, { hoop: !p.hoop })}
          </>
        )}
      </div>
      <button className="mt-2 w-full rounded-xl bg-white/10 px-2.5 py-2 text-[12px] hover:bg-white/20" onClick={() => ride.homeAction("wardrobe")}>
        📍 Go to the wardrobe room (bedroom, first floor)
      </button>
    </div>
  );
}

/* ------------------------------------------------------------ sign in */

export type Profile = { name: string; body: "male" | "female"; since: number };
const PROFILE_KEY = "urbanpulse:profile";
function loadProfile(): Profile | null {
  try {
    const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "null");
    if (p && typeof p.name === "string" && p.name.trim()) return { name: p.name.slice(0, 20), body: p.body === "female" ? "female" : "male", since: Number(p.since) || Date.now() };
  } catch {
    /* storage unavailable */
  }
  return null;
}
function saveProfile(p: Profile | null) {
  try {
    if (p) localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
    else localStorage.removeItem(PROFILE_KEY);
    if (p) localStorage.setItem("urbanpulse:name", p.name);
  } catch {
    /* storage unavailable */
  }
}

/**
 * Sign in: pick a name and who you play as. It's a player profile saved on this
 * device (no password, no account server); your name shows to friends you ride
 * or play golf with.
 */
function SignIn({ initial, invite, golf, onSignIn, onGuest }: { initial: Profile | null; invite: string | null; golf: boolean; onSignIn: (p: Profile) => void; onGuest: () => void }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [body, setBody] = useState<"male" | "female">(initial?.body ?? "male");
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  const ok = name.trim().length >= 2;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (ok) onSignIn({ name: name.trim().slice(0, 20), body, since: initial?.since ?? Date.now() });
  };
  const pick = (b: "male" | "female", label: string, icon: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={body === b}
      onClick={() => setBody(b)}
      className={cn("flex flex-1 flex-col items-center gap-1 rounded-2xl border-2 px-3 py-3 text-[13px] font-semibold transition-colors", body === b ? "border-emerald-500 bg-emerald-500/10" : "border-black/10 hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10")}
    >
      <span className="text-[34px] leading-none" aria-hidden>
        {icon}
      </span>
      {label}
    </button>
  );
  return (
    <div className="pointer-events-auto fixed inset-0 z-50 grid place-items-center bg-black/45 p-4 backdrop-blur-sm" onKeyDown={(e) => (e.stopPropagation(), e.key === "Escape" && onGuest())}>
      <form role="dialog" aria-modal="true" aria-labelledby="signin-title" onSubmit={submit} className={cn(glass, "w-[min(94vw,420px)] p-5 text-ink")}>
        <div id="signin-title" className="text-[20px] font-bold">
          {initial ? "Your player" : "Welcome to UrbanPulse 🌆"}
        </div>
        <p className="mt-1 text-[13px] text-muted">
          {invite ? <>Sign in to join your friend&apos;s room <b>{invite}</b>{golf ? " on the golf course" : ""}.</> : initial ? "The name friends see when you ride or play golf together, and who you play as." : "Sign in to play — drive, fly, explore the city and play golf with friends."}
        </p>
        <label htmlFor="signin-name" className="mt-4 block text-[12px] font-semibold uppercase tracking-wide text-muted">
          Your name
        </label>
        <input
          id="signin-name"
          ref={ref}
          value={name}
          maxLength={20}
          autoComplete="nickname"
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Waris"
          className="mt-1 w-full rounded-xl border border-black/10 bg-white/80 px-3 py-2.5 text-[15px] outline-none focus:border-emerald-500 dark:border-white/15 dark:bg-white/10"
        />
        <div className="mt-3 text-[12px] font-semibold uppercase tracking-wide text-muted">Play as</div>
        <div className="mt-1 flex gap-2" role="radiogroup" aria-label="Character">
          {pick("male", "Waris", "👦")}
          {pick("female", "Her", "👧")}
        </div>
        <button type="submit" disabled={!ok} className="mt-4 w-full rounded-full bg-emerald-600 px-4 py-3 text-[15px] font-semibold text-white shadow-pop transition-opacity disabled:opacity-40 active:scale-[0.99]">
          {initial ? "Save & continue" : "Enter the city"}
        </button>
        <button type="button" onClick={onGuest} className="mt-2 w-full rounded-full px-4 py-2 text-[13px] text-muted hover:underline">
          {initial ? "Cancel" : "Just look around as a guest"}
        </button>
        <p className="mt-2 text-center text-[11px] text-muted">Your profile is saved on this device only — no password needed.</p>
      </form>
    </div>
  );
}
