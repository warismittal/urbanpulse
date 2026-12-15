/**
 * Friends mode: roam the city together.
 *
 * Peer-to-peer over WebRTC data channels using PeerJS (loaded from the
 * jsDelivr CDN at runtime, signalling through the free PeerJS cloud server, so
 * no backend of our own). One player hosts a room and shares an invite link
 * (`/?join=CODE`); friends who open it connect to the host, and the host relays
 * everyone's position to everyone else (a star).
 *
 * What is shared: name, character look (his or hers, outfit, hair), position,
 * heading, what you're doing (walking, running, driving, the golf cart, the
 * bike, flying…), speed, and chat. The rest of the city (traffic, weather, the
 * clock) runs on each device on its own.
 *
 * Friends appear as full characters with a name tag (and a chat bubble), in a
 * car, scooter or golf cart when they drive; when they fly, sail or ride the
 * train only their name tag is shown, at their position.
 */
import * as THREE from "three";
import { Avatar, type AvatarLook, type AvatarState } from "./avatar3d";
import { buildVehicle } from "./vehicles";
import { Horse, type Coat } from "./horse3d";
import { TAKE_LABEL, buildDrivable, flashBeacons, takeProfile, type TakeType } from "./takeover";
import { golfCart } from "./golf3d";

const PEERJS = "https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js";
const PREFIX = "urbanpulse-room-";
const SEND_HZ = 10;

type Conn = {
  peer: string;
  open: boolean;
  send: (d: unknown) => void;
  close: () => void;
  on: (ev: string, f: (x?: unknown) => void) => void;
};
type PeerT = {
  id: string;
  on: (ev: string, f: (x: never) => void) => void;
  connect: (id: string, o?: object) => Conn;
  destroy: () => void;
};

export interface NetState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  mode: string;
  state: string;
  v: number;
  paint?: string;
  /** A vehicle they took over (traffic type such as "bus", or "ambulance"), and its siren. */
  veh?: string;
  siren?: boolean;
  /** On the golf course: where your ball is, and your round so far (e.g. "Hole 2 · 3 shots"). */
  ball?: [number, number, number];
  golf?: string;
}
type Msg =
  | { t: "hello"; id: string; name: string; look: Partial<AvatarLook> }
  | { t: "roster"; players: { id: string; name: string; look: Partial<AvatarLook> }[] }
  | ({ t: "s"; id: string } & NetState)
  | { t: "chat"; id: string; name: string; text: string }
  | { t: "bye"; id: string };

let peerLib: Promise<new (id?: string, o?: object) => PeerT> | null = null;
function loadPeer() {
  peerLib ??= new Promise((res, rej) => {
    const w = window as unknown as { Peer?: new (id?: string, o?: object) => PeerT };
    if (w.Peer) return res(w.Peer);
    const s = document.createElement("script");
    s.src = PEERJS;
    s.async = true;
    s.onload = () => (w.Peer ? res(w.Peer) : rej(new Error("PeerJS did not load")));
    s.onerror = () => rej(new Error("Could not load PeerJS (offline or blocked?)"));
    document.head.appendChild(s);
  });
  return peerLib;
}

const ICE = { config: { iceServers: [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:stun1.l.google.com:19302" }, { urls: "stun:global.stun.twilio.com:3478" }] } };

/** A friend in the world: their character, a name tag, and whatever they're driving. */
export class Remote {
  root = new THREE.Group();
  avatar: Avatar | null = null;
  private tag: THREE.Sprite;
  private tagCtx: CanvasRenderingContext2D | null = null;
  private tagTex: THREE.CanvasTexture | null = null;
  private vehicle: THREE.Object3D | null = null;
  private vehKey = "";
  /** Last two states for smoothing (we draw ~120 ms behind). */
  private a: NetState | null = null;
  private b: NetState | null = null;
  private tA = 0;
  private tB = 0;
  bubble = "";
  bubbleT = 0;
  mode = "walk";
  lastSeen = 0;
  private yaw = 0;
  private lookKey = "";
  /** Their golf ball (white, with a coloured marker so you can tell it from yours). */
  private ball: THREE.Group | null = null;
  golf = "";
  private lastState = "";

  constructor(public id: string, public name: string, public look: Partial<AvatarLook>) {
    if (typeof document !== "undefined") {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 192;
      this.tagCtx = c.getContext("2d");
      this.tagTex = new THREE.CanvasTexture(c);
      this.tagTex.colorSpace = THREE.SRGBColorSpace;
    }
    this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tagTex ?? null, transparent: true, depthTest: false }));
    this.tag.scale.set(2.4, 0.9, 1);
    this.tag.renderOrder = 10;
    this.root.add(this.tag);
    this.drawTag();
  }

  setLook(look: Partial<AvatarLook>) {
    const key = JSON.stringify(look);
    if (key === this.lookKey) return;
    this.lookKey = key;
    this.look = look;
    // Sculpting a character takes about a second: do it a moment later, off the message handler.
    window.setTimeout(() => {
      if (key !== this.lookKey) return;
      const old = this.avatar;
      this.avatar = new Avatar({ detail: "hero", look });
      if (old) old.root.removeFromParent();
      this.root.add(this.avatar.root);
      this.placeAvatar();
    }, 60);
  }

  drawTag() {
    const g = this.tagCtx;
    if (!g || !this.tagTex) return;
    g.clearRect(0, 0, 512, 192);
    const icon = this.mode === "horse" ? "🐴 " : this.mode === "plane" ? "✈️ " : this.mode === "boat" ? "🚤 " : this.mode === "train" ? "🚂 " : this.look.body === "female" ? "👧 " : "👦 ";
    const label = icon + this.name + (this.golf ? ` · ⛳ ${this.golf}` : "");
    g.font = "700 46px Inter, Arial, sans-serif";
    const w = Math.min(500, g.measureText(label).width + 40);
    const y0 = this.bubble ? 0 : 96;
    if (this.bubble) {
      g.font = "500 34px Inter, Arial, sans-serif";
      const bw = Math.min(508, g.measureText(this.bubble).width + 36);
      g.fillStyle = "rgba(255,255,255,0.92)";
      g.beginPath();
      g.roundRect?.((512 - bw) / 2, 4, bw, 74, 22);
      g.fill();
      g.fillStyle = "#111";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(this.bubble.length > 34 ? this.bubble.slice(0, 33) + "…" : this.bubble, 256, 42);
    }
    g.font = "700 46px Inter, Arial, sans-serif";
    g.fillStyle = "rgba(10,14,20,0.72)";
    g.beginPath();
    g.roundRect?.((512 - w) / 2, y0 + 96 - 82, w, 72, 36);
    g.fill();
    g.fillStyle = "#ffffff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(label, 256, y0 + 96 - 46);
    this.tagTex.needsUpdate = true;
  }

  push(s: NetState, now: number) {
    this.a = this.b ?? s;
    this.tA = this.b ? this.tB : now - 100;
    this.b = s;
    this.tB = now;
    this.lastSeen = now;
    if (s.mode !== this.mode) {
      this.mode = s.mode;
      this.drawTag();
    }
  }

  private placeAvatar() {
    const av = this.avatar;
    if (!av) return;
    if (this.horse) {
      av.root.removeFromParent();
      this.horse.seat.add(av.root);
      av.root.rotation.set(0, 0, 0);
      av.root.position.set(0, -0.92, -0.14);
      av.hold("ride");
    } else if (this.vehicle && (this.mode === "car" || this.mode === "cart" || this.mode === "bike")) {
      av.root.removeFromParent();
      this.vehicle.add(av.root);
      av.root.rotation.set(0, 0, 0);
      const P = this.veh ? takeProfile(this.veh as TakeType) : null;
      if (P) av.root.position.set(...P.seat);
      else if (this.mode === "car") av.root.position.set(-0.4, -0.54, -0.42);
      else if (this.mode === "cart") av.root.position.set(-0.25, -0.06, -0.1);
      else av.root.position.set(0, -0.02, -0.16);
      av.hold(this.ridePose);
    } else {
      av.root.removeFromParent();
      this.root.add(av.root);
      av.root.position.set(0, 0, 0);
    }
    av.root.visible = this.mode !== "plane" && this.mode !== "boat" && this.mode !== "train";
  }
  /** Their horse, when they're riding. */
  private horse: Horse | null = null;

  /** The type of vehicle they took over, if any. */
  private veh: string | undefined;
  private get ridePose(): AvatarState {
    return this.mode === "bike" || (this.veh && takeProfile(this.veh as TakeType).pose === "bike") ? "bike" : "drive";
  }
  private setVehicle(mode: string, paint?: string, veh?: string) {
    const key = mode + (paint ?? "") + (veh ?? "");
    if (key === this.vehKey) return;
    this.vehKey = key;
    if (this.vehicle) {
      this.vehicle.removeFromParent();
      if (!this.horse) this.vehicle.traverse((o) => (o as THREE.Mesh).geometry?.dispose?.());
      this.vehicle = null;
      this.horse = null;
    }
    if (mode === "horse") {
      const coat = (["bay", "chestnut", "black", "grey", "paint"] as const).includes(veh as Coat) ? (veh as Coat) : "bay";
      this.horse = new Horse(coat, "", true);
      this.horse.ridden = true;
      this.vehicle = this.horse.root;
      this.root.add(this.vehicle);
      this.placeAvatar();
      return;
    }
    // Only vehicles we know how to build (the message comes from another browser).
    this.veh = mode === "car" && veh && veh !== "cart" && Object.prototype.hasOwnProperty.call(TAKE_LABEL, veh) ? veh : undefined;
    if (this.veh) this.vehicle = buildDrivable(this.veh as Exclude<TakeType, "cart">, paint);
    else if (mode === "car" || mode === "bike") {
      const geo = buildVehicle(mode === "car" ? "sports" : "scooter", { rider: false });
      const g = new THREE.Group();
      g.add(
        new THREE.Mesh(geo.body, new THREE.MeshPhysicalMaterial({ vertexColors: true, color: paint ?? (mode === "car" ? "#c8102e" : "#2b6cb0"), roughness: 0.32, metalness: 0.4, clearcoat: 0.6 })),
        new THREE.Mesh(geo.lights, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })),
      );
      this.vehicle = g;
    } else if (mode === "cart") this.vehicle = golfCart();
    if (this.vehicle) this.root.add(this.vehicle);
    this.placeAvatar();
  }

  update(dt: number, now: number) {
    const a = this.a, b = this.b;
    if (!a || !b) return;
    // Draw a little behind the latest message, between the last two.
    const span = Math.max(30, this.tB - this.tA);
    const k = THREE.MathUtils.clamp((now - 120 - this.tA) / span, 0, 1.4);
    const x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k, z = a.z + (b.z - a.z) * k;
    let dy = b.yaw - a.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const yaw = a.yaw + dy * Math.min(1, k);
    const turn = dt > 0 ? Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)) / dt : 0;
    this.yaw = yaw;
    this.setVehicle(b.mode, b.paint, b.veh);
    this.root.position.set(x, y, z);
    if (this.horse) {
      this.vehicle!.rotation.y = yaw;
      this.horse.update(dt, { speed: b.v, turn });
      if (this.avatar) this.avatar.update(dt, "ride", Math.abs(b.v), turn);
    } else if (this.vehicle) {
      this.vehicle.rotation.y = yaw;
      if (this.avatar) this.avatar.update(dt, this.ridePose, b.v, 0);
      if (this.veh) flashBeacons(this.vehicle, !!b.siren, now / 1000);
    } else if (this.avatar) {
      this.avatar.root.rotation.y = yaw;
      this.avatar.update(dt, (b.state || "idle") as AvatarState, b.v, turn);
    }
    this.tag.position.set(0, this.veh === "bus" || this.veh === "fire" ? 4 : this.veh === "ambulance" || this.veh === "schoolvan" ? 3.3 : this.mode === "horse" ? 3.1 : this.mode === "car" || this.mode === "cart" ? 2.7 : 2.25, 0);
    // A fresh swing restarts their golf animation.
    if (this.avatar && b.state !== this.lastState) {
      if (b.state === "golfhit") ((this.avatar.golfB = 0.9), this.avatar.trigger("golfhit"));
      if (b.state === "golfaddr") this.avatar.golfB = 0;
      this.lastState = b.state;
    }
    if ((b.golf ?? "") !== this.golf) {
      this.golf = b.golf ?? "";
      this.drawTag();
    }
    if (b.ball) {
      if (!this.ball) {
        this.ball = new THREE.Group();
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 10), new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.35, emissive: "#ffffff", emissiveIntensity: 0.15 }));
        const mark = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.25, 4), new THREE.MeshBasicMaterial({ color: "#ff7ad9" }));
        mark.rotation.x = Math.PI;
        mark.position.y = 0.55;
        mark.name = "mark";
        this.ball.add(m, mark);
        this.root.add(this.ball);
      }
      this.ball.visible = true;
      this.ball.position.set(b.ball[0] - x, b.ball[1] - y, b.ball[2] - z);
      const mk = this.ball.getObjectByName("mark");
      if (mk) mk.position.y = 0.5 + Math.sin(now / 250) * 0.06;
    } else if (this.ball) this.ball.visible = false;
    if (this.bubbleT > 0) {
      this.bubbleT -= dt;
      if (this.bubbleT <= 0) {
        this.bubble = "";
        this.drawTag();
      }
    }
  }

  say(text: string) {
    this.bubble = text;
    this.bubbleT = 6;
    this.drawTag();
  }

  dispose() {
    this.root.removeFromParent();
    this.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose?.());
  }
}

export type FriendsStatus = "off" | "connecting" | "hosting" | "joined" | "error";

export class Friends {
  status: FriendsStatus = "off";
  /** Room code (6 letters/digits). */
  code = "";
  error = "";
  name: string;
  look: Partial<AvatarLook> = {};
  chat: { name: string; text: string; me: boolean; t: number }[] = [];
  players = new Map<string, Remote>();
  onChange?: () => void;
  /** Called every send tick to get your current state (null when not riding). */
  getState: (() => NetState | null) | null = null;
  private peer: PeerT | null = null;
  private conns = new Map<string, Conn>();
  private host: Conn | null = null;
  private sendT = 0;
  group = new THREE.Group();

  constructor(scene: THREE.Object3D) {
    scene.add(this.group);
    let n = "";
    try {
      n = localStorage.getItem("urbanpulse:name") ?? "";
    } catch {
      /* storage unavailable */
    }
    this.name = n || `Guest ${Math.floor(1000 + Math.random() * 9000)}`;
  }

  get active() {
    return this.status === "hosting" || this.status === "joined";
  }
  get myId() {
    return this.peer?.id ?? "";
  }
  get count() {
    return this.players.size + (this.active ? 1 : 0);
  }
  /** The invite link; `at: "golf"` drops your friend straight onto the first tee. */
  inviteLink(at?: "golf") {
    if (!this.code || typeof location === "undefined") return "";
    return `${location.origin}/?join=${this.code}${at ? `&at=${at}` : ""}`;
  }
  setName(n: string) {
    this.name = n.trim().slice(0, 20) || this.name;
    try {
      localStorage.setItem("urbanpulse:name", this.name);
    } catch {
      /* storage unavailable */
    }
    this.hello();
    this.onChange?.();
  }
  setLook(look: Partial<AvatarLook>) {
    this.look = look;
    this.hello();
  }

  private changed() {
    this.onChange?.();
  }
  private fail(e: unknown) {
    this.status = "error";
    this.error = e instanceof Error ? e.message : String(e);
    this.changed();
  }

  /** Create a room and become its host. */
  async hostRoom() {
    this.leave(false);
    this.status = "connecting";
    this.error = "";
    this.changed();
    try {
      const Peer = await loadPeer();
      const code = Array.from({ length: 6 }, () => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 31)]).join("");
      const peer = new Peer(PREFIX + code, ICE);
      this.peer = peer;
      peer.on("connection", (c: never) => this.accept(c as Conn));
      // Resolves once the room is open (so the invite link is ready), or on failure.
      await new Promise<void>((res) => {
        peer.on("open", () => {
          this.code = code;
          this.status = "hosting";
          this.sys(`Room ${code} is open — share the invite link`);
          res();
        });
        peer.on("error", (e: never) => (this.fail(e), res()));
        window.setTimeout(res, 12000);
      });
    } catch (e) {
      this.fail(e);
    }
  }

  /** Join a friend's room by code. */
  async join(code: string) {
    code = code.trim().toUpperCase().replace(/^.*JOIN=/i, "").replace(/[&#].*$/, "");
    if (!code) return;
    this.leave(false);
    this.status = "connecting";
    this.error = "";
    this.code = code;
    this.changed();
    try {
      const Peer = await loadPeer();
      const peer = new Peer(undefined, ICE);
      this.peer = peer;
      peer.on("error", (e: never) => this.fail(e));
      peer.on("open", () => {
        const c = peer.connect(PREFIX + code, { reliable: true, serialization: "json" });
        this.host = c;
        const timer = window.setTimeout(() => {
          if (this.status === "connecting") this.fail(new Error(`Couldn't reach room ${code} — check the code, or the host may have left`));
        }, 15000);
        c.on("open", () => {
          window.clearTimeout(timer);
          this.status = "joined";
          this.sys(`Joined room ${code}`);
          this.hello();
        });
        c.on("data", (d) => this.handle(d as Msg, c));
        c.on("close", () => {
          if (this.status === "joined") {
            this.sys("The host left — the room is closed");
            this.leave(false);
          }
        });
      });
    } catch (e) {
      this.fail(e);
    }
  }

  private accept(c: Conn) {
    c.on("open", () => {
      this.conns.set(c.peer, c);
      // Tell the newcomer who's here.
      const roster = [{ id: this.myId, name: this.name, look: this.look }, ...[...this.players.values()].map((p) => ({ id: p.id, name: p.name, look: p.look }))];
      c.send({ t: "roster", players: roster } satisfies Msg);
    });
    c.on("data", (d) => this.handle(d as Msg, c));
    c.on("close", () => {
      this.conns.delete(c.peer);
      this.drop(c.peer);
      this.relay({ t: "bye", id: c.peer }, null);
    });
  }

  /** Host: pass a message on to everyone except where it came from. */
  private relay(m: Msg, from: Conn | null) {
    if (this.status !== "hosting") return;
    for (const c of this.conns.values()) if (c !== from && c.open) c.send(m);
  }

  private remote(id: string, name: string, look: Partial<AvatarLook>) {
    if (id === this.myId) return null;
    let r = this.players.get(id);
    if (!r) {
      r = new Remote(id, name, look);
      this.players.set(id, r);
      this.group.add(r.root);
      this.sys(`${name} joined`);
    }
    if (r.name !== name) {
      r.name = name;
      r.drawTag();
    }
    r.setLook(look);
    return r;
  }

  private drop(id: string) {
    const r = this.players.get(id);
    if (!r) return;
    r.dispose();
    this.players.delete(id);
    this.sys(`${r.name} left`);
  }

  private handle(m: Msg, from: Conn) {
    if (!m || typeof m !== "object") return;
    const now = performance.now();
    if (m.t === "hello") {
      // The host trusts the connection's own id, not the one in the message.
      const id = this.status === "hosting" ? from.peer : m.id;
      this.remote(id, String(m.name).slice(0, 20), m.look ?? {});
      this.relay({ ...m, id }, from);
    } else if (m.t === "roster") {
      for (const p of m.players) this.remote(p.id, String(p.name).slice(0, 20), p.look ?? {});
    } else if (m.t === "s") {
      const id = this.status === "hosting" ? from.peer : m.id;
      const r = this.players.get(id);
      if (r && [m.x, m.y, m.z, m.yaw, m.v].every(Number.isFinite)) r.push(m, now);
      this.relay({ ...m, id }, from);
    } else if (m.t === "chat") {
      const id = this.status === "hosting" ? from.peer : m.id;
      const text = String(m.text).slice(0, 140);
      const r = this.players.get(id);
      r?.say(text);
      this.chat.push({ name: r?.name ?? m.name, text, me: false, t: Date.now() });
      this.chat = this.chat.slice(-30);
      this.relay({ ...m, id, text }, from);
      this.changed();
    } else if (m.t === "bye") this.drop(m.id);
  }

  private broadcast(m: Msg) {
    if (this.status === "hosting") this.relay(m, null);
    else if (this.status === "joined" && this.host?.open) this.host.send(m);
  }

  private hello() {
    if (this.active) this.broadcast({ t: "hello", id: this.myId, name: this.name, look: this.look });
  }

  /** Send a chat message. */
  say(text: string) {
    text = text.trim().slice(0, 140);
    if (!text || !this.active) return;
    this.chat.push({ name: this.name, text, me: true, t: Date.now() });
    this.chat = this.chat.slice(-30);
    this.broadcast({ t: "chat", id: this.myId, name: this.name, text });
    this.changed();
  }

  private sys(text: string) {
    this.chat.push({ name: "", text, me: false, t: Date.now() });
    this.chat = this.chat.slice(-30);
    this.changed();
  }

  /** Leave the room (the host closing it ends it for everyone). */
  leave(notify = true) {
    this.broadcast({ t: "bye", id: this.myId });
    for (const c of this.conns.values()) c.close();
    this.conns.clear();
    this.host?.close();
    this.host = null;
    this.peer?.destroy();
    this.peer = null;
    for (const id of [...this.players.keys()]) {
      this.players.get(id)!.dispose();
      this.players.delete(id);
    }
    this.status = "off";
    this.code = "";
    if (notify) this.changed();
  }

  /** Every frame: send your state (10×/s), move everyone else smoothly. */
  update(dt: number) {
    if (!this.active) return;
    const now = performance.now();
    this.sendT -= dt;
    if (this.sendT <= 0) {
      this.sendT = 1 / SEND_HZ;
      const s = this.getState?.();
      if (s) this.broadcast({ t: "s", id: this.myId, ...s });
    }
    for (const r of this.players.values()) {
      r.update(dt, now);
      // Not heard from for a while: they've probably gone.
      if (now - r.lastSeen > 30000 && r.lastSeen > 0) this.drop(r.id);
    }
  }
}
