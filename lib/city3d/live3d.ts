/**
 * Live operations: what an "ideal city" control room watches minute by minute.
 *
 * - Live tracking: the steam train, the airliner, every emergency unit on a
 *   call, the buses and a few taxis. Pick one and the camera follows it, with
 *   a beacon over it and its speed and status in the panel.
 * - Monitoring simulations, all ticking in real time from the city clock:
 *   the power grid (four districts, rooftop solar, substation trips that black
 *   out the streets until a crew restores them), the water network (reservoir,
 *   zone pressures, leaks found by acoustic sensors and fixed by a crew that
 *   drives the real roads), smart bins that call a refuse truck when nearly
 *   full, and car-park occupancy.
 *
 * Each site has a floating status marker in the 3D city (green / amber / red).
 */
import * as THREE from "three";
import type { CityEngine } from "./engine";
import type { Traffic3D } from "./traffic3d";
import type { CityLife } from "./world3d";
import { PLACES, RAIL } from "./config";

export type Tone = "good" | "warn" | "bad";

export interface Tracked {
  id: string;
  label: string;
  icon: string;
  group: "Transit" | "Emergency" | "Fleet" | "Home" | "Patrol";
  x: number;
  y: number;
  z: number;
  speedKmh: number;
  info: string;
}

export interface District {
  id: string;
  name: string;
  x: number;
  z: number;
  cap: number; // MW
  share: number;
  load: number;
  up: boolean;
  customers: number;
  crew: boolean;
  restoreAt: number;
}

export interface Zone {
  id: string;
  name: string;
  x: number;
  z: number;
  pressure: number; // bar
  leak: number; // 0..1 severity
  detected: boolean;
  crew: boolean;
  fixAt: number;
}

export interface Bin {
  id: string;
  name: string;
  x: number;
  z: number;
  fill: number; // %
  rate: number; // % per second
  truck: boolean;
}

export interface Lot {
  id: string;
  name: string;
  cap: number;
  occ: number;
  peak: number; // hour of peak use
}

interface Marker {
  sprite: THREE.Sprite;
  canvas: HTMLCanvasElement;
  tex: THREE.CanvasTexture;
  drawn: string;
}

const place = (id: string, dx = 0, dz = 0) => {
  const p = PLACES.find((q) => q.id === id);
  return { x: (p?.x ?? 0) + dx, z: (p?.z ?? 0) + dz };
};
const DEPOT = place("fire");
const TONE: Record<Tone, string> = { good: "#1f9d55", warn: "#e0a100", bad: "#d6333a" };

export class LiveOps {
  group = new THREE.Group();
  following: string | null = null;
  log: { at: string; text: string; tone: Tone }[] = [];
  autoDispatch = true;
  solar = 0;

  districts: District[] = [
    { id: "old", name: "Old city", x: -40, z: -100, cap: 120, share: 0.72, load: 0, up: true, customers: 182000, crew: false, restoreAt: 0 },
    { id: "nt", name: "New Town", x: 205, z: -110, cap: 64, share: 0.62, load: 0, up: true, customers: 46000, crew: false, restoreAt: 0 },
    { id: "air", name: "Airport & port", ...place("airport", 20, -10), cap: 48, share: 0.66, load: 0, up: true, customers: 3200, crew: false, restoreAt: 0 },
    { id: "rail", name: "Rail & industry", ...place("station", 10, 0), cap: 36, share: 0.58, load: 0, up: true, customers: 8100, crew: false, restoreAt: 0 },
  ];
  zones: Zone[] = [
    { id: "z1", name: "Downtown", x: 0, z: -95, pressure: 3.2, leak: 0, detected: false, crew: false, fixAt: 0 },
    { id: "z2", name: "Riverside", x: -120, z: -40, pressure: 3.2, leak: 0, detected: false, crew: false, fixAt: 0 },
    { id: "z3", name: "Airport", x: -10, z: -215, pressure: 3.2, leak: 0, detected: false, crew: false, fixAt: 0 },
    { id: "z4", name: "New Town west", x: 140, z: -100, pressure: 3.2, leak: 0, detected: false, crew: false, fixAt: 0 },
    { id: "z5", name: "New Town east", x: 262, z: -120, pressure: 3.2, leak: 0, detected: false, crew: false, fixAt: 0 },
  ];
  reservoir = 78;
  bins: Bin[] = [
    { id: "b1", name: "Harbour Square Mall", ...place("mall", -8, 10), fill: 46, rate: 0.2, truck: false },
    { id: "b2", name: "Sports park", ...place("sportspark", -10, 6), fill: 22, rate: 0.12, truck: false },
    { id: "b3", name: "Museum forecourt", x: 217, z: -33, fill: 61, rate: 0.15, truck: false },
    { id: "b4", name: "Café Row", ...place("cafes", -8, 0), fill: 70, rate: 0.22, truck: false },
    { id: "b5", name: "Railway Station", ...place("station", 0, -8), fill: 38, rate: 0.18, truck: false },
    { id: "b6", name: "Civil Hospital", ...place("hospital", 10, 10), fill: 15, rate: 0.1, truck: false },
    { id: "b7", name: "Fairground", ...place("fair", 6, 0), fill: 52, rate: 0.16, truck: false },
  ];
  lots: Lot[] = [
    { id: "p1", name: "VARWIX car park", cap: 60, occ: 0, peak: 11 },
    { id: "p2", name: "Harbour Square Mall", cap: 420, occ: 0, peak: 18.5 },
    { id: "p3", name: "Airport multi-storey", cap: 900, occ: 0, peak: 14 },
    { id: "p4", name: "Railway Station", cap: 260, occ: 0, peak: 9 },
    { id: "p5", name: "Museum & heritage", cap: 140, occ: 0, peak: 15 },
  ];

  private t = 0;
  private beacon = new THREE.Group();
  private beam: THREE.Mesh;
  private ring: THREE.Mesh;
  private markers = new Map<string, Marker>();
  private fleet: number[] = [];

  constructor(private engine: CityEngine, private traffic: Traffic3D, private life: CityLife) {
    this.group.visible = false;
    engine.scene.add(this.group);
    // Tracking beacon: a glowing ring on the ground and a tall beam of light.
    const glow = new THREE.MeshBasicMaterial({ color: "#3ee6ff", transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(3.2, 4.0, 40), glow);
    this.ring.rotation.x = -Math.PI / 2;
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 60, 10, 1, true), new THREE.MeshBasicMaterial({ color: "#3ee6ff", transparent: true, opacity: 0.28, depthWrite: false, toneMapped: false }));
    this.beam.position.y = 30;
    this.beacon.add(this.ring, this.beam);
    this.beacon.visible = false;
    engine.scene.add(this.beacon);
    for (const d of this.districts) this.marker(`pw-${d.id}`, d.x, d.z, 46);
    for (const z of this.zones) this.marker(`wt-${z.id}`, z.x, z.z, 36);
    for (const b of this.bins) this.marker(`bn-${b.id}`, b.x, b.z, 16);
    engine.onFrame.add(this.frame);
  }

  dispose() {
    this.engine.onFrame.delete(this.frame);
    this.group.removeFromParent();
    this.beacon.removeFromParent();
  }

  /** Show the status markers (the Live tab). Tracking keeps working when hidden. */
  setVisible(on: boolean) {
    this.group.visible = on;
    this.life.newtown.home.feedsWanted = on;
  }

  /* ------------------------------------------------------------ tracking */

  /** Everything that can be tracked right now. */
  tracked(): Tracked[] {
    const out: Tracked[] = [];
    const tr = this.life.train.rideState;
    if (tr.visible) out.push({ id: "train", label: "Steam train · Riverside line", icon: "🚂", group: "Transit", x: tr.x, y: RAIL.y, z: RAIL.z, speedKmh: tr.v * 3.6, info: this.life.train.status });
    const ap = this.life.airliner;
    if (ap) {
      const p = ap.position;
      out.push({ id: "plane", label: "Flight AI-27 · airliner", icon: "✈️", group: "Transit", x: p.x, y: p.y, z: p.z, speedKmh: ap.speed * 3.6, info: `${ap.status} · alt ${Math.max(0, Math.round(p.y))} m` });
    }
    for (const u of this.traffic.units) {
      if (u.done) continue;
      const utility = /crew|truck/i.test(u.label);
      const icon = /refuse/i.test(u.label) ? "🚛" : utility ? "🔧" : u.kind === "ambulance" ? "🚑" : u.kind === "fire" ? "🚒" : "🚓";
      out.push({ id: `unit-${u.id}`, label: u.label, icon, group: utility ? "Fleet" : "Emergency", x: u.car.x, y: u.car.y, z: u.car.z, speedKmh: u.car.v * 3.6, info: u.arrivedAt !== undefined ? "On scene" : `Responding · ${this.traffic.edges[u.car.edge]?.name ?? ""}` });
    }
    let bus = 0;
    for (const c of this.traffic.cars) {
      if (c.spec.type !== "bus" || c.priority) continue;
      bus++;
      out.push({ id: `car-${c.id}`, label: `City bus ${100 + (c.id % 900)}`, icon: "🚌", group: "Fleet", x: c.x, y: c.y, z: c.z, speedKmh: c.v * 3.6, info: this.traffic.edges[c.edge]?.name ?? "" });
      if (bus >= 4) break;
    }
    // A few taxis, kept stable while they stay on the map.
    const alive = new Set(this.traffic.cars.map((c) => c.id));
    this.fleet = this.fleet.filter((id) => alive.has(id));
    for (const c of this.traffic.cars) {
      if (this.fleet.length >= 3) break;
      if (c.spec.type === "sedan" && !c.priority && !this.fleet.includes(c.id)) this.fleet.push(c.id);
    }
    this.fleet.forEach((id, i) => {
      const c = this.traffic.cars.find((q) => q.id === id);
      if (c) out.push({ id: `car-${c.id}`, label: `Taxi ${["Alpha", "Bravo", "Charlie"][i]} · ${String(c.id).padStart(4, "0")}`, icon: "🚕", group: "Fleet", x: c.x, y: c.y, z: c.z, speedKmh: c.v * 3.6, info: this.traffic.edges[c.edge]?.name ?? "" });
    });
    // Police patrols and Grabito riders on the road.
    let pol = 0, del = 0;
    for (const c of this.traffic.cars) {
      if (c.priority) continue;
      if (c.spec.type === "patrol" && pol < 3) {
        pol++;
        out.push({ id: `car-${c.id}`, label: `Police patrol · PCR ${10 + (c.id % 80)}`, icon: "🚓", group: "Patrol", x: c.x, y: c.y, z: c.z, speedKmh: c.v * 3.6, info: this.traffic.edges[c.edge]?.name ?? "" });
      } else if (c.spec.type === "scooter" && del < 3) {
        del++;
        out.push({ id: `car-${c.id}`, label: `Grabito rider #${100 + (c.id % 900)}`, icon: "🛵", group: "Patrol", x: c.x, y: c.y, z: c.z, speedKmh: c.v * 3.6, info: this.traffic.edges[c.edge]?.name ?? "" });
      } else if (c.spec.type === "schoolvan" && del < 5) {
        del++;
        out.push({ id: `car-${c.id}`, label: `Mount Litera school van ${c.id % 20}`, icon: "🚐", group: "Patrol", x: c.x, y: c.y, z: c.z, speedKmh: c.v * 3.6, info: this.traffic.edges[c.edge]?.name ?? "" });
      }
    }
    // Waris Palace: who's home and what they're doing, the helicopter, the cars.
    out.push(...this.life.newtown.home.tracked());
    // Officers on foot at the Police Station.
    out.push(...this.life.police.tracked());
    return out;
  }

  /** Follow something with the camera (null to stop). */
  track(id: string | null) {
    this.following = id;
    this.beacon.visible = !!id;
    if (id) {
      const t = this.tracked().find((x) => x.id === id);
      if (t) {
        this.engine.rig.flyTo(t.x, t.z, t.id === "plane" ? 260 : 110, 0.9, undefined, 1.2);
        this.note(`Tracking ${t.label}`, "good");
      }
    }
  }

  /* --------------------------------------------------------- simulations */

  /** Trip a substation: the district goes dark until a crew restores it. */
  tripSubstation(id: string) {
    const d = this.districts.find((x) => x.id === id);
    if (!d || !d.up) return;
    d.up = false;
    d.crew = false;
    this.note(`Substation trip — ${d.name}: ${d.customers.toLocaleString("en-IN")} customers off supply`, "bad");
    window.setTimeout(() => {
      if (d.up) return;
      const u = this.traffic.dispatch("fire", "Grid crew", DEPOT.x, DEPOT.z, d.x, d.z, () => {
        d.restoreAt = this.t + 10;
        this.note(`Grid crew on site at ${d.name}; switching to the backup feeder`, "warn");
      });
      d.crew = !!u;
      if (!u) d.restoreAt = this.t + 25;
      this.note(`Fault located by SCADA in 4 s — grid crew dispatched to ${d.name}`, "warn");
    }, 4000);
  }

  /** A water main bursts in a zone (random if none given). */
  injectLeak(id?: string) {
    const free = this.zones.filter((z) => !z.leak);
    const z = (id ? this.zones.find((q) => q.id === id) : free[Math.floor(Math.random() * free.length)]) ?? free[0];
    if (!z || z.leak) return;
    z.leak = 0.05;
    z.detected = false;
    z.crew = false;
    this.note(`Pressure dropping in ${z.name}`, "warn");
  }

  /** Send the refuse truck to a bin now. */
  collect(id: string) {
    const b = this.bins.find((x) => x.id === id);
    if (!b || b.truck) return;
    b.truck = true;
    const u = this.traffic.dispatch("fire", "Refuse truck", DEPOT.x, DEPOT.z, b.x, b.z, () => {
      b.fill = 3;
      b.truck = false;
      this.note(`Bin emptied at ${b.name}`, "good");
    });
    if (!u) {
      b.fill = 3;
      b.truck = false;
    } else this.note(`Refuse truck routed to ${b.name} (${Math.round(b.fill)}% full)`, "warn");
  }

  /* --------------------------------------------------------------- frame */

  private frame = (dt: number) => {
    dt = Math.min(dt, 0.1);
    this.t += dt;
    const h = this.engine.hour;
    // Following: keep the camera centred, beacon over the target.
    if (this.following) {
      const t = this.tracked().find((x) => x.id === this.following);
      if (!t) {
        this.note("Tracked vehicle left the map", "warn");
        this.following = null;
        this.beacon.visible = false;
      } else {
        this.engine.rig.follow(t.x, t.z, 1 - Math.exp(-dt * 4));
        this.beacon.position.set(t.x, t.y + 0.15, t.z);
        const s = 1 + 0.15 * Math.sin(this.t * 5);
        this.ring.scale.setScalar(s);
        this.beam.visible = t.id !== "plane";
      }
    }

    // Power: demand follows the day (morning and evening peaks); rooftop solar offsets it.
    const day = 0.55 + 0.25 * Math.exp(-((h - 9) ** 2) / 6) + 0.38 * Math.exp(-((h - 20) ** 2) / 5);
    this.solar = 42 * Math.max(0, Math.sin((Math.PI * (h - 6)) / 13)) * (0.85 + 0.1 * Math.sin(this.t * 0.07));
    const traffic = Math.min(1, this.traffic.cars.length / 200);
    this.districts.forEach((d, i) => {
      if (!d.up && d.restoreAt && this.t > d.restoreAt) {
        d.up = true;
        d.restoreAt = 0;
        d.crew = false;
        this.note(`Supply restored — ${d.name}`, "good");
      }
      const want = d.cap * d.share * day * (1 + 0.04 * Math.sin(this.t * 0.31 + i * 1.7) + (d.id === "old" ? 0.06 * traffic : 0));
      d.load += ((d.up ? want : 0) - d.load) * Math.min(1, dt * (d.up ? 0.8 : 4));
      if (d.up && d.load > d.cap * 0.95 && Math.random() < dt * 0.02) this.note(`${d.name} near capacity (${Math.round((d.load / d.cap) * 100)}%) — demand response sent to smart thermostats`, "warn");
    });
    this.life.newtown.blackout = !this.districts[1].up;
    this.life.lamps.blackout = !this.districts[0].up;

    // Water: the reservoir drains by day and refills overnight; leaks drop zone pressure.
    const draw = h > 6 && h < 22 ? 0.012 : -0.02;
    this.reservoir = THREE.MathUtils.clamp(this.reservoir - draw * dt, 35, 96);
    for (const z of this.zones) {
      if (z.leak > 0 && z.leak < 1) z.leak = Math.min(1, z.leak + dt * 0.12);
      const base = 3.3 - 0.4 * (day - 0.55) - (this.reservoir < 50 ? 0.4 : 0);
      const want = base - z.leak * 1.7;
      z.pressure += (want - z.pressure) * Math.min(1, dt * 1.5);
      if (z.leak > 0.3 && !z.detected) {
        z.detected = true;
        this.note(`Leak localised by acoustic sensors in ${z.name} (±25 m) — valve throttled, crew dispatched`, "bad");
        const u = this.traffic.dispatch("fire", "Water crew", DEPOT.x, DEPOT.z, z.x, z.z, () => {
          z.fixAt = this.t + 12;
          this.note(`Water crew repairing the main in ${z.name}`, "warn");
        });
        z.crew = !!u;
        if (!u) z.fixAt = this.t + 30;
      }
      if (z.fixAt && this.t > z.fixAt) {
        z.leak = 0;
        z.detected = false;
        z.crew = false;
        z.fixAt = 0;
        this.note(`Main repaired — ${z.name} pressure back to normal`, "good");
      }
    }

    // Bins fill with footfall (faster in the day); full ones call a truck.
    for (const b of this.bins) {
      if (!b.truck) b.fill = Math.min(100, b.fill + b.rate * dt * (h > 7 && h < 23 ? 1 : 0.25));
      if (this.autoDispatch && b.fill > 85 && !b.truck) this.collect(b.id);
    }

    // Car parks: occupancy follows each lot's own peak hour.
    for (const l of this.lots) {
      const k = 0.15 + 0.8 * Math.exp(-((h - l.peak) ** 2) / 10) + 0.04 * Math.sin(this.t * 0.2 + l.cap);
      l.occ += (l.cap * Math.min(0.99, k) - l.occ) * Math.min(1, dt * 0.5);
    }

    // Markers.
    if (this.group.visible) {
      for (const d of this.districts) {
        const load = d.load / d.cap;
        this.draw(`pw-${d.id}`, "⚡", d.up ? `${Math.round(d.load)} MW` : "OFF", !d.up ? "bad" : load > 0.9 ? "warn" : "good");
      }
      for (const z of this.zones) this.draw(`wt-${z.id}`, "💧", `${z.pressure.toFixed(1)} bar`, z.pressure < 2.2 ? "bad" : z.pressure < 2.8 ? "warn" : "good");
      for (const b of this.bins) this.draw(`bn-${b.id}`, b.truck ? "🚛" : "🗑️", `${Math.round(b.fill)}%`, b.fill > 85 ? "bad" : b.fill > 60 ? "warn" : "good");
      const pulse = 1 + 0.12 * Math.sin(this.t * 6);
      for (const [id, m] of this.markers) {
        const bad = m.drawn.endsWith("bad");
        const s = (id.startsWith("bn-") ? 7 : 11) * (bad ? pulse : 1);
        m.sprite.scale.set(s, s * 1.25, 1);
      }
    }
  };

  /* -------------------------------------------------------------- helpers */

  /** Overall city health 0–100 from the live systems. */
  health() {
    const grid = this.districts.reduce((a, d) => a + (d.up ? (d.load / d.cap > 0.95 ? 0.7 : 1) : 0), 0) / this.districts.length;
    const water = this.zones.reduce((a, z) => a + Math.min(1, z.pressure / 3), 0) / this.zones.length;
    const waste = 1 - this.bins.reduce((a, b) => a + (b.fill > 85 ? 1 : 0), 0) / this.bins.length;
    const st = this.traffic.stats();
    const mobility = Math.min(1, st.speedKmh / 20);
    return Math.round((grid * 0.3 + water * 0.25 + waste * 0.15 + mobility * 0.3) * 100);
  }

  private note(text: string, tone: Tone) {
    const h = this.engine.hour;
    const at = `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.floor((h % 1) * 60)).padStart(2, "0")}`;
    this.log.unshift({ at, text, tone });
    if (this.log.length > 40) this.log.pop();
  }

  private marker(id: string, x: number, z: number, y: number) {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 160;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    sprite.position.set(x, y, z);
    sprite.renderOrder = 10;
    this.group.add(sprite);
    this.markers.set(id, { sprite, canvas, tex, drawn: "" });
  }

  private draw(id: string, icon: string, text: string, tone: Tone) {
    const m = this.markers.get(id);
    if (!m) return;
    const key = `${icon}|${text}|${tone}`;
    if (m.drawn === key) return;
    m.drawn = key;
    const c = m.canvas.getContext("2d");
    if (!c) return;
    c.clearRect(0, 0, 128, 160);
    c.fillStyle = TONE[tone];
    c.beginPath();
    c.arc(64, 56, 48, 0, Math.PI * 2);
    c.fill();
    c.lineWidth = 6;
    c.strokeStyle = "#ffffff";
    c.stroke();
    c.beginPath();
    c.moveTo(48, 98);
    c.lineTo(64, 122);
    c.lineTo(80, 98);
    c.fill();
    c.font = "48px system-ui, 'Apple Color Emoji', 'Segoe UI Emoji'";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(icon, 64, 58);
    c.fillStyle = "rgba(0,0,0,0.72)";
    c.fillRect(8, 126, 112, 30);
    c.fillStyle = "#ffffff";
    c.font = "bold 22px system-ui";
    c.fillText(text, 64, 142);
    m.tex.needsUpdate = true;
  }
}
