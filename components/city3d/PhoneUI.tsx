"use client";
/**
 * Your phone, in your hand: a home screen of apps.
 *
 *  📞 Phone — call people (friends online, family, the riding club…); you hold it to your ear.
 *  💬 Messages — chat with friends who are online (or your contacts, who reply).
 *  📸 Camera — selfie (front) or the view (back): the shot goes to your gallery.
 *  🟣 Pulsegram — post your photos with a caption; likes come in; the city posts too.
 *  🛵 PulseEats — order food to wherever you're standing; a rider (or a drone) brings it.
 *  🎮 Games — Chess and Pulse Racer.  🗺️ Maps — go anywhere.  🔦 Torch.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { Ride } from "@/lib/city3d/ride";

type App = "home" | "phone" | "messages" | "camera" | "gram" | "eats" | "games" | "maps";
type Photo = { url: string; caption: string; likes: number; t: number; posted: boolean };

const CONTACTS: { name: string; emoji: string; lines: string[] }[] = [
  { name: "Mom", emoji: "👩", lines: ["Hello beta! Have you eaten?", "Don't stay out too late, okay?", "Bring some sweets on your way home.", "Call me when you reach. Love you!"] },
  { name: "Kabir", emoji: "🧑🏽", lines: ["Bro! Game Zone tonight?", "I'll beat you at Pulse Racer this time.", "Meet at the pier at eight.", "Okay okay, see you there!"] },
  { name: "Ananya", emoji: "👩🏻", lines: ["Hiii! Are you at the library?", "Save me a seat at the reading desks.", "I'm bringing chai.", "Byeee!"] },
  { name: "Riding Club", emoji: "🐴", lines: ["Waris Riding Club, good evening!", "Rani has been groomed and saddled.", "The arena's free after six.", "See you at the stable!"] },
  { name: "Game Zone", emoji: "🎮", lines: ["Waris Game Zone, how can we help?", "Two racing cabinets are free right now.", "Chess night is every Friday.", "Thanks for calling!"] },
  { name: "PulseEats", emoji: "🛵", lines: ["PulseEats support here.", "Your rider is on the way.", "They'll come right to where you're standing.", "Enjoy your meal!"] },
];
const MENU = [
  { item: "Margherita pizza", emoji: "🍕", price: 349 },
  { item: "Chicken biryani", emoji: "🍛", price: 289 },
  { item: "Masala chai", emoji: "☕", price: 60 },
  { item: "Butter chicken & naan", emoji: "🍲", price: 399 },
  { item: "Burger & fries", emoji: "🍔", price: 229 },
  { item: "Mango ice cream", emoji: "🍨", price: 120 },
  { item: "Roses (a dozen)", emoji: "🌹", price: 499 },
  { item: "Groceries", emoji: "🛒", price: 650 },
];
const CITY_POSTS = [
  { who: "newtown.cafe", emoji: "☕", bg: "linear-gradient(135deg,#f6d365,#fda085)", text: "Sunset from the café street tonight 🧡", likes: 312 },
  { who: "waris.ridingclub", emoji: "🐴", bg: "linear-gradient(135deg,#a1c4fd,#c2e9fb)", text: "Rani's mane after her bath ✨ Book a ride at the stable!", likes: 1204 },
  { who: "grandlibrary", emoji: "📚", bg: "linear-gradient(135deg,#667eea,#764ba2)", text: "The green lamps are on. Reading desks open till ten.", likes: 541 },
  { who: "gamezone.pier", emoji: "🎮", bg: "linear-gradient(135deg,#ff0080,#7928ca)", text: "New Pulse Racer lap record: 2:41.08 🏎️ Can you beat it?", likes: 876 },
  { who: "urbanpulse.ops", emoji: "🚦", bg: "linear-gradient(135deg,#43e97b,#38f9d7)", text: "Green wave on the main avenue for the ambulance — thanks for pulling over, everyone!", likes: 2290 },
];
const PLACES: { id: Parameters<Ride["goTo"]>[0]; label: string; emoji: string }[] = [
  { id: "home", label: "Home (palace)", emoji: "🏰" },
  { id: "gamezone", label: "Waris Game Zone", emoji: "🎮" },
  { id: "readingRoom", label: "Library reading desks", emoji: "📖" },
  { id: "stable", label: "Riding stable", emoji: "🐴" },
  { id: "golf", label: "Golf links", emoji: "⛳" },
  { id: "museum", label: "Museum", emoji: "🦖" },
  { id: "gym", label: "Home gym", emoji: "🏋️" },
  { id: "police", label: "Police station", emoji: "🚓" },
];
const GLOW: Record<App, string> = { home: "#8ab4ff", phone: "#7ee08f", messages: "#7ee08f", camera: "#ffffff", gram: "#e07ce8", eats: "#ffa45c", games: "#6fd3ff", maps: "#9be7a1" };

function loadPhotos(): Photo[] {
  try {
    return JSON.parse(localStorage.getItem("urbanpulse:photos") || "[]");
  } catch {
    return [];
  }
}
function savePhotos(p: Photo[]) {
  try {
    localStorage.setItem("urbanpulse:photos", JSON.stringify(p.slice(0, 12)));
  } catch {
    /* full or unavailable: keep in memory */
  }
}

export function PhoneUI({ ride }: { ride: Ride }) {
  const [app, setApp] = useState<App>("home");
  const [, tick] = useState(0);
  const [photos, setPhotos] = useState<Photo[]>(() => (typeof window === "undefined" ? [] : loadPhotos()));
  const [flash, setFlash] = useState(false);
  const [caption, setCaption] = useState("");
  const [draft, setDraft] = useState("");
  const [thread, setThread] = useState<{ who: string; text: string; me: boolean }[]>([]);
  const [callLine, setCallLine] = useState("");
  const [nowMs, setNowMs] = useState(0);
  useEffect(() => {
    const id = setInterval(() => {
      setNowMs(Date.now());
      tick((x) => x + 1);
    }, 500);
    return () => clearInterval(id);
  }, []);
  const now = new Date(nowMs || 0);
  useEffect(() => {
    ride.phoneGlow(GLOW[app]);
    if (app !== "camera" && ride.selfieCam) ride.setSelfie(false);
  }, [app, ride]);
  // Your posts gather likes over time.
  useEffect(() => {
    const id = setInterval(() => {
      setPhotos((ps) => {
        const n = ps.map((p) => (p.posted && Math.random() < 0.5 ? { ...p, likes: p.likes + 1 + Math.floor(Math.random() * 4) } : p));
        savePhotos(n);
        return n;
      });
    }, 4000);
    return () => clearInterval(id);
  }, []);
  // On a call: they talk (subtitles), every few seconds.
  const call = ride.call;
  useEffect(() => {
    if (!call) return;
    const c = CONTACTS.find((x) => x.name === call.name);
    let k = 0;
    const id = setInterval(() => {
      const lines = c?.lines ?? ["Hey! Good to hear from you.", "Yes, all good here.", "Talk soon!"];
      setCallLine(lines[k % lines.length]);
      k++;
    }, 3000);
    return () => clearInterval(id);
  }, [call]);

  const friendsOnline = [...ride.friends.players.values()].map((p) => p.name).filter(Boolean);
  const secs = call && nowMs ? Math.max(0, Math.floor((nowMs - call.since) / 1000)) : 0;
  const btn = "rounded-xl bg-white/10 px-3 py-2 text-left text-[13px] active:bg-white/20";
  const shoot = () => {
    setFlash(true);
    setTimeout(() => setFlash(false), 180);
    ride.snap((url) => {
      setPhotos((ps) => {
        const n = [{ url, caption: "", likes: 0, t: Date.now(), posted: false }, ...ps].slice(0, 12);
        savePhotos(n);
        return n;
      });
    });
  };
  const post = (i: number) => {
    setPhotos((ps) => {
      const n = ps.map((p, k) => (k === i ? { ...p, posted: true, caption: caption || "Out in UrbanPulse ✨", likes: 3 } : p));
      savePhotos(n);
      return n;
    });
    setCaption("");
    setApp("gram");
  };
  const send = () => {
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    if (ride.friends.status === "hosting" || ride.friends.status === "joined") ride.friends.say(text);
    else {
      setThread((t) => [...t, { who: "you", text, me: true }]);
      const replies = ["😄", "Haha yes!", "On my way!", "Where are you?", "See you at the Game Zone?", "Sounds good 👍"];
      setTimeout(() => setThread((t) => [...t, { who: "Kabir", text: replies[Math.floor(Math.random() * replies.length)], me: false }]), 1400);
    }
  };
  const feed = useMemo(() => {
    const mine = photos.filter((p) => p.posted).map((p) => ({ who: "you", emoji: "", bg: "", text: p.caption, likes: p.likes, url: p.url }));
    return [...mine, ...CITY_POSTS.map((p) => ({ ...p, url: "" }))];
  }, [photos]);

  const Screen = () => {
    if (call)
      return (
        <div className="flex h-full flex-col items-center justify-between bg-gradient-to-b from-[#1b3a2a] to-[#0d1a12] p-5 text-center">
          <div className="mt-6">
            <div className="text-[52px]">{CONTACTS.find((c) => c.name === call.name)?.emoji ?? "🙂"}</div>
            <div className="mt-2 text-[20px] font-semibold">{call.name}</div>
            <div className="text-[12px] opacity-70">{secs < 2 ? "calling…" : `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`}</div>
          </div>
          <div className="min-h-[3em] rounded-xl bg-black/30 px-3 py-2 text-[13px] italic">{secs < 2 ? "" : `“${callLine}”`}</div>
          <button className="mb-4 grid h-14 w-14 place-items-center rounded-full bg-red-500 text-[24px]" onClick={() => ride.endCall()}>
            📵
          </button>
        </div>
      );
    switch (app) {
      case "home":
        return (
          <div className="grid grid-cols-3 gap-3 p-4 pt-6">
            {(
              [
                ["phone", "📞", "Phone", "#34c759"],
                ["messages", "💬", "Messages", "#30b0c7"],
                ["camera", "📸", "Camera", "#8e8e93"],
                ["gram", "🟣", "Pulsegram", "#c13584"],
                ["eats", "🛵", "PulseEats", "#ff6a1a"],
                ["games", "🎮", "Games", "#5856d6"],
                ["maps", "🗺️", "Maps", "#34aadc"],
              ] as const
            ).map(([id, icon, label, c]) => (
              <button key={id} className="flex flex-col items-center gap-1" onClick={() => setApp(id)}>
                <span className="grid h-14 w-14 place-items-center rounded-2xl text-[28px] shadow-lg" style={{ background: c }}>
                  {icon}
                </span>
                <span className="text-[11px]">{label}</span>
              </button>
            ))}
            <button className="flex flex-col items-center gap-1" onClick={() => ride.setTorch(!ride.torchOn)}>
              <span className={"grid h-14 w-14 place-items-center rounded-2xl text-[28px] shadow-lg " + (ride.torchOn ? "bg-yellow-300" : "bg-[#3a3a3c]")}>🔦</span>
              <span className="text-[11px]">Torch {ride.torchOn ? "on" : "off"}</span>
            </button>
          </div>
        );
      case "phone":
        return (
          <div className="flex flex-col gap-2 p-3">
            {friendsOnline.length ? <div className="px-1 text-[11px] uppercase tracking-wider opacity-60">Friends online</div> : null}
            {friendsOnline.map((n) => (
              <button key={n} className={btn} onClick={() => ride.startCall(n)}>
                🟢 {n}
              </button>
            ))}
            <div className="px-1 text-[11px] uppercase tracking-wider opacity-60">Contacts</div>
            {CONTACTS.map((c) => (
              <button key={c.name} className={btn + " flex items-center justify-between"} onClick={() => ride.startCall(c.name)}>
                <span>
                  {c.emoji} {c.name}
                </span>
                <span>📞</span>
              </button>
            ))}
          </div>
        );
      case "messages": {
        const chat = ride.friends.chat.length ? ride.friends.chat.map((m) => ({ who: m.name, text: m.text, me: m.me })) : thread;
        return (
          <div className="flex h-full flex-col">
            <div className="flex-1 space-y-1.5 overflow-auto p-3">
              {chat.length ? null : <div className="text-center text-[12px] opacity-60">Say hi to Kabir 👋 (or join friends to chat with them)</div>}
              {chat.map((m, i) => (
                <div key={i} className={"max-w-[80%] rounded-2xl px-3 py-1.5 text-[13px] " + (m.me ? "ml-auto bg-[#0a84ff]" : "bg-white/15")}>
                  {!m.me ? <div className="text-[10px] opacity-60">{m.who}</div> : null}
                  {m.text}
                </div>
              ))}
            </div>
            <div className="flex gap-1.5 p-2">
              <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} placeholder="Message" className="min-w-0 flex-1 rounded-full bg-white/10 px-3 py-2 text-[13px] outline-none" />
              <button className="rounded-full bg-[#0a84ff] px-3 text-[13px]" onClick={send}>
                ↑
              </button>
            </div>
          </div>
        );
      }
      case "camera":
        return (
          <div className="flex h-full flex-col">
            <div className="flex gap-1.5 p-2">
              <button className={btn + (ride.selfieCam ? " bg-white/25" : "")} onClick={() => ride.setSelfie(true)}>
                🤳 Selfie
              </button>
              <button className={btn + (!ride.selfieCam ? " bg-white/25" : "")} onClick={() => ride.setSelfie(false)}>
                🏙️ View
              </button>
            </div>
            <div className="px-3 text-[11px] opacity-70">{ride.selfieCam ? "Front camera — strike a pose, pick a face in the portrait bar." : "Back camera — whatever the city camera sees."}</div>
            <div className="flex justify-center py-3">
              <button aria-label="Take photo" className="h-16 w-16 rounded-full border-4 border-white bg-white/30 active:bg-white" onClick={shoot} />
            </div>
            <div className="grid flex-1 grid-cols-3 gap-1 overflow-auto p-2">
              {photos.map((p, i) => (
                <div key={p.t} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt="Your photo" className="aspect-[3/4] w-full rounded object-cover" />
                  {!p.posted ? (
                    <button className="absolute bottom-1 left-1 right-1 rounded bg-black/60 py-0.5 text-[10px]" onClick={() => post(i)}>
                      Post
                    </button>
                  ) : (
                    <span className="absolute bottom-1 left-1 text-[10px]">♥ {p.likes}</span>
                  )}
                </div>
              ))}
            </div>
            <input value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Caption for your next post…" className="m-2 rounded-lg bg-white/10 px-2 py-1.5 text-[12px] outline-none" />
          </div>
        );
      case "gram":
        return (
          <div className="space-y-3 overflow-auto p-2">
            {feed.map((p, i) => (
              <div key={i} className="overflow-hidden rounded-xl bg-white/5">
                <div className="px-2 py-1.5 text-[12px] font-semibold">@{p.who}</div>
                {p.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.url} alt="Post" className="aspect-[3/4] w-full object-cover" />
                ) : (
                  <div className="grid aspect-square w-full place-items-center text-[64px]" style={{ background: p.bg }}>
                    {p.emoji}
                  </div>
                )}
                <div className="px-2 py-1.5 text-[12px]">
                  <span className="mr-2">♥ {p.likes.toLocaleString()}</span>
                  {p.text}
                </div>
              </div>
            ))}
          </div>
        );
      case "eats":
        return (
          <div className="flex h-full flex-col gap-2 overflow-auto p-3">
            {ride.orders.length ? (
              <div className="space-y-1.5">
                {ride.orders.slice(0, 3).map((o) => (
                  <div key={o.id} className="rounded-xl bg-[#ff6a1a]/20 px-3 py-2 text-[12px]">
                    <div className="font-semibold">
                      {o.emoji} {o.item}
                    </div>
                    <div className="opacity-80">
                      {o.status === "delivered" ? "✅ Delivered" : o.status === "on the way" || o.status === "arriving" ? `${o.by === "drone" ? "🚁" : "🛵"} ${o.status} · ${o.dist} m` : o.status === "preparing" ? "👩‍🍳 Preparing" : "🧾 Order placed"}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
            <div className="px-1 text-[11px] uppercase tracking-wider opacity-60">Deliver to where you are</div>
            {MENU.map((m) => (
              <button key={m.item} className={btn + " flex items-center justify-between"} onClick={() => ride.orderItem(m.item, m.emoji)}>
                <span>
                  {m.emoji} {m.item}
                </span>
                <span className="opacity-70">₹{m.price}</span>
              </button>
            ))}
          </div>
        );
      case "games":
        return (
          <div className="flex flex-col gap-2 p-3">
            <button className={btn + " py-4 text-[15px]"} onClick={() => ride.openOverlay("chess", "phone")}>
              ♟️ Chess <span className="block text-[11px] opacity-60">vs the computer or a friend beside you</span>
            </button>
            <button className={btn + " py-4 text-[15px]"} onClick={() => ride.openOverlay("racing", "phone")}>
              🏎️ Pulse Racer <span className="block text-[11px] opacity-60">three laps against the clock</span>
            </button>
            <button className={btn} onClick={() => ride.goTo("gamezone")}>
              🎮 Go to the Waris Game Zone
            </button>
          </div>
        );
      case "maps":
        return (
          <div className="flex flex-col gap-1.5 p-3">
            {PLACES.map((p) => (
              <button key={p.id} className={btn} onClick={() => ride.goTo(p.id)}>
                {p.emoji} {p.label}
              </button>
            ))}
          </div>
        );
    }
  };

  const titles: Record<App, string> = { home: "", phone: "Phone", messages: "Messages", camera: "Camera", gram: "Pulsegram", eats: "PulseEats", games: "Games", maps: "Maps" };
  const boxRef = useRef<HTMLDivElement>(null);
  return (
    <div ref={boxRef} className="pointer-events-auto absolute bottom-24 right-3 z-30 flex h-[min(78vh,620px)] w-[min(92vw,300px)] flex-col overflow-hidden rounded-[34px] border-[6px] border-[#111] bg-[#0b0c10] text-white shadow-2xl md:bottom-6">
      <div className="flex items-center justify-between px-5 pb-1 pt-2 text-[11px] font-semibold">
        <span>{nowMs ? now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "··:··"}</span>
        <span className="h-4 w-16 rounded-full bg-black" />
        <span>📶 🔋</span>
      </div>
      {app !== "home" && !call ? (
        <div className="flex items-center gap-2 px-3 pb-1">
          <button className="text-[13px] text-[#0a84ff]" onClick={() => setApp("home")}>
            ‹ Home
          </button>
          <div className="text-[14px] font-semibold">{titles[app]}</div>
        </div>
      ) : null}
      <div className="relative min-h-0 flex-1 overflow-auto">{Screen()}</div>
      {flash ? <div className="pointer-events-none fixed inset-0 z-50 bg-white/80" /> : null}
      <div className="flex justify-center gap-6 pb-2 pt-1">
        <button className="h-1.5 w-28 rounded-full bg-white/60" aria-label="Home" onClick={() => setApp("home")} />
      </div>
      <button className="absolute right-3 top-7 text-[11px] opacity-60" onClick={() => ride.togglePhone(false)}>
        ✕
      </button>
    </div>
  );
}
