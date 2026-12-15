/**
 * Waris Golf Links: a three-hole course on its own reclaimed platform off the
 * west coast, right beside the forest — fenced all round, with a main gate at
 * the end of a causeway from Forest Road and a wicket gate and footbridge on
 * the forest side — with a clubhouse, a golf cart, and a ball you can play.
 *
 *   Hole 1  par 3  ~55 m  bunker short-left of the green
 *   Hole 2  par 3  ~45 m  over the pond
 *   Hole 3  par 4  ~77 m  two bunkers guarding the green
 *
 * The ball flies with gravity and air drag, bounces and rolls differently on
 * green, fringe, fairway, rough and sand, rebounds off the fence, splashes into
 * the pond (one-stroke penalty, dropped where it went in) and drops into the cup
 * when it arrives slowly enough (faster putts lip out). Assist works out the
 * club and power for a shot at the pin, for one-button play.
 */
import * as THREE from "three";
import { Avatar } from "./avatar3d";
import { at, canvasTexture, tint, type Part } from "./parts";
import { mergeParts } from "./vehicles";
import { patchFoliage } from "./shaders";
import { MEADOW } from "./meadow3d";

/**
 * The course sits on its own reclaimed platform off the west coast, right beside
 * the forest (a footbridge from the forest edge to the east gate) and reached by
 * car along a causeway from the end of Forest Road to the main (north) gate.
 */
export const LINKS = { x0: -402, x1: -252, z0: -146, z1: -60, gate: { x: -313, z: -60 }, east: { z: -80 }, road: { z: -27.5, x0: -244 } };

export type Surface = "green" | "fringe" | "fairway" | "rough" | "bunker" | "water" | "out";
export interface Hole {
  n: number;
  par: number;
  tee: { x: number; z: number };
  green: { x: number; z: number; r: number };
  cup: { x: number; z: number };
  fairway: number; // half-width
  bunkers: { x: number; z: number; r: number }[];
  ponds: { x: number; z: number; r: number }[];
}

export const HOLES: Hole[] = [
  { n: 1, par: 3, tee: { x: -320, z: -70 }, green: { x: -374, z: -81, r: 7 }, cup: { x: -375, z: -82 }, fairway: 6, bunkers: [{ x: -364, z: -74, r: 3 }, { x: -380, z: -89, r: 2.4 }], ponds: [] },
  { n: 2, par: 3, tee: { x: -384, z: -98 }, green: { x: -355, z: -132, r: 6.5 }, cup: { x: -354, z: -133 }, fairway: 5, bunkers: [{ x: -347, z: -127, r: 2.5 }], ponds: [{ x: -369, z: -115, r: 6 }] },
  { n: 3, par: 4, tee: { x: -338, z: -136 }, green: { x: -267, z: -106, r: 7.5 }, cup: { x: -266, z: -105 }, fairway: 7, bunkers: [{ x: -290, z: -123, r: 3.2 }, { x: -261, z: -97, r: 2.6 }], ponds: [] },
];

export const CLUBS = [
  { id: "driver", label: "Driver", speed: 42, loft: 12, putt: false },
  { id: "iron", label: "7-iron", speed: 23, loft: 25, putt: false },
  { id: "wedge", label: "Wedge", speed: 16.5, loft: 46, putt: false },
  { id: "putter", label: "Putter", speed: 5.2, loft: 0, putt: true },
] as const;

const G = 9.81, R = 0.05, DRAG = 0.0024;
const Y0 = 0.07; // playing surface height
const DECEL: Record<Surface, number> = { green: 0.65, fringe: 2.0, fairway: 2.1, rough: 4.6, bunker: 9, water: 9, out: 2 };
/** On landing: [vertical restitution, horizontal speed kept]. */
const BOUNCE: Record<Surface, [number, number]> = { green: [0.2, 0.42], fringe: [0.22, 0.42], fairway: [0.3, 0.5], rough: [0.16, 0.3], bunker: [0, 0.1], water: [0, 0], out: [0.3, 0.5] };

const segDist = (px: number, pz: number, a: { x: number; z: number }, b: { x: number; z: number }) => {
  const dx = b.x - a.x, dz = b.z - a.z;
  const t = THREE.MathUtils.clamp(((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(a.x + dx * t - px, a.z + dz * t - pz);
};

export function surfaceAt(x: number, z: number): Surface {
  if (x < LINKS.x0 + 1 || x > LINKS.x1 - 1 || z < LINKS.z0 + 1 || z > LINKS.z1) return "out";
  for (const h of HOLES) {
    for (const p of h.ponds) if (Math.hypot(x - p.x, z - p.z) < p.r) return "water";
    for (const b of h.bunkers) if (Math.hypot(x - b.x, z - b.z) < b.r) return "bunker";
    const dg = Math.hypot(x - h.green.x, z - h.green.z);
    if (dg < h.green.r) return "green";
    if (dg < h.green.r + 1.3) return "fringe";
  }
  for (const h of HOLES) if (segDist(x, z, h.tee, h.green) < h.fairway) return "fairway";
  return "rough";
}

export type BallState = "rest" | "flight" | "roll" | "holed";

/** Little synthesised sounds: the strike, a putt, the ball dropping in the cup, a splash. */
let actx: AudioContext | null = null;
export function golfSfx(kind: "drive" | "iron" | "putt" | "cup" | "splash" | "fence", vol = 1) {
  if (typeof window === "undefined") return;
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    actx ??= new AC();
    const c = actx, t = c.currentTime;
    if (c.state === "suspended") void c.resume();
    const out = c.createGain();
    out.connect(c.destination);
    // A burst of filtered noise (the click of the strike / the splash) plus a short tone (the ring).
    const noise = (dur: number, f: number, q: number, g: number) => {
      const b = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
      const src = c.createBufferSource(), bp = c.createBiquadFilter(), gn = c.createGain();
      src.buffer = b;
      bp.type = "bandpass";
      bp.frequency.value = f;
      bp.Q.value = q;
      gn.gain.value = g * vol;
      src.connect(bp).connect(gn).connect(out);
      src.start(t);
    };
    const tone = (f: number, dur: number, g: number, type: OscillatorType = "sine") => {
      const o = c.createOscillator(), gn = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      gn.gain.setValueAtTime(g * vol, t);
      gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(gn).connect(out);
      o.start(t);
      o.stop(t + dur + 0.02);
    };
    if (kind === "drive") (noise(0.09, 2600, 1.2, 0.9), tone(1450, 0.12, 0.12, "triangle"));
    else if (kind === "iron") (noise(0.07, 3400, 1.6, 0.7), tone(2100, 0.09, 0.1, "triangle"));
    else if (kind === "putt") (noise(0.04, 1800, 2, 0.35), tone(900, 0.06, 0.05));
    else if (kind === "cup") (tone(620, 0.08, 0.25, "triangle"), window.setTimeout(() => golfSfx("putt", 0.5), 90));
    else if (kind === "fence") (noise(0.12, 900, 0.8, 0.4), tone(330, 0.2, 0.08, "square"));
    else noise(0.5, 700, 0.5, 0.8);
  } catch {
    /* audio unavailable */
  }
}

export class GolfLinks {
  group = new THREE.Group();
  /** Walkable / solid meshes (for the ride's ground index). */
  meshes: THREE.Mesh[] = [];
  /** The golf cart (parked by the clubhouse; the ride drives it). */
  cart: THREE.Group;
  cartHome = { x: -304.5, z: -67, yaw: Math.PI };
  ball = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.35, emissive: "#ffffff", emissiveIntensity: 0.15 }));
  /** Ball state and the round. */
  bp = new THREE.Vector3(HOLES[0].tee.x, Y0 + R, HOLES[0].tee.z);
  bv = new THREE.Vector3();
  state: BallState = "rest";
  hole = 0;
  strokes = [0, 0, 0];
  /** Where the last shot was played from (for penalty drops). */
  private last = this.bp.clone();
  /** Last thing that happened (for the HUD), and how long to show it. */
  note = "";
  noteT = 0;
  private flags: THREE.Object3D[] = [];
  private trail: THREE.Line;
  private trailPts: THREE.Vector3[] = [];
  private aimLine: THREE.Line;
  private aimRing: THREE.Mesh;
  best: number | null = null;
  private lipped = false;
  private colliders: Part[] = [];
  private lampSpots: THREE.Vector3[] = [];

  constructor() {
    const g = this.group;
    const P: Record<string, Part[]> = { ground: [], green: [], sand: [], water: [], path: [], road: [], house: [], trim: [], fence: [], trees: [], dark: [] };
    const box = (k: string, w: number, h: number, d: number, x: number, y: number, z: number, c: string, ry = 0) => {
      const b = new THREE.BoxGeometry(w, h, d);
      if (ry) b.rotateY(ry);
      P[k].push(tint(at(b, x, y, z), c));
    };
    const disc = (k: string, r: number, y: number, x: number, z: number, c: string, h = 0.03, seg = 40) => P[k].push(tint(at(new THREE.CylinderGeometry(r, r, h, seg), x, y, z), c));
    const { x0, x1, z0, z1 } = LINKS;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    // Platform: seawall and lawn (the rough).
    const wall = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 12, z1 - z0), new THREE.MeshStandardMaterial({ color: "#b3ada1", roughness: 0.95 }));
    wall.position.set(cx, -6.05, cz);
    wall.receiveShadow = true;
    g.add(wall);
    box("ground", x1 - x0 - 0.4, 0.1, z1 - z0, cx, 0.0, cz, "#4f8a3a");
    // Mown stripes on each fairway, tee boxes.
    for (const h of HOLES) {
      const dx = h.green.x - h.tee.x, dz = h.green.z - h.tee.z, len = Math.hypot(dx, dz);
      const ry = Math.atan2(dx, dz);
      const n = Math.ceil(len / 4);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        const b = new THREE.BoxGeometry(h.fairway * 2, 0.02, len / n + 0.02);
        b.rotateY(ry);
        P.ground.push(tint(at(b, h.tee.x + dx * t, 0.06, h.tee.z + dz * t), k % 2 ? "#6fae4a" : "#79b852"));
      }
      // Rounded fairway ends.
      for (const e of [h.tee, h.green]) disc("ground", h.fairway, 0.06, e.x, e.z, "#74b34e", 0.02, 28);
      box("ground", 4.5, 0.06, 4.5, h.tee.x, 0.08, h.tee.z, "#86c25c", ry);
      for (const s of [-1, 1]) P.trim.push(tint(at(new THREE.SphereGeometry(0.12, 10, 8), h.tee.x + Math.cos(ry) * s * 1.6, 0.18, h.tee.z - Math.sin(ry) * s * 1.6), h.n === 3 ? "#2f6fd6" : "#d63a2f"));
      // Fringe, green, cup.
      disc("green", h.green.r + 1.3, 0.065, h.green.x, h.green.z, "#6db64a", 0.03, 48);
      disc("green", h.green.r, 0.07, h.green.x, h.green.z, "#8fd160", 0.035, 48);
      disc("dark", 0.11, 0.075, h.cup.x, h.cup.z, "#0b0b0b", 0.04, 16);
      for (const b of h.bunkers) disc("sand", b.r, 0.064, b.x, b.z, "#e8d6a3", 0.03, 32);
      for (const p of h.ponds) {
        disc("sand", p.r + 0.6, 0.058, p.x, p.z, "#8a7a55", 0.02, 36);
        disc("water", p.r, 0.065, p.x, p.z, "#2c6f8f", 0.02, 36);
      }
      // Flag: pole and a numbered pennant (it flutters).
      const flag = new THREE.Group();
      flag.position.set(h.cup.x, 0.07, h.cup.z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.3, 8), new THREE.MeshStandardMaterial({ color: "#f4f4f2", roughness: 0.4 }));
      pole.position.y = 1.15;
      flag.add(pole);
      const tex = canvasTexture(128, 80, (c, w, hh) => {
        c.fillStyle = h.n === 3 ? "#f2c230" : "#e2231a";
        c.fillRect(0, 0, w, hh);
        c.fillStyle = h.n === 3 ? "#111" : "#fff";
        c.font = "900 60px Inter, Arial, sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(String(h.n), w / 2, hh / 2 + 3);
      });
      const pen = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.4, 6, 1), new THREE.MeshStandardMaterial({ map: tex ?? null, color: tex ? "#ffffff" : "#e2231a", side: THREE.DoubleSide, roughness: 0.8 }));
      pen.geometry.translate(0.31, 0, 0);
      pen.position.set(0.02, 2.08, 0);
      flag.add(pen);
      g.add(flag);
      this.flags.push(pen);
    }
    // Cart path from the gate down the east side.
    for (let z = z1 - 1; z > z0 + 8; z -= 3) box("path", 2.4, 0.03, 3.02, LINKS.gate.x + (z < -98 ? 12 : 0), 0.065, z, "#cfc8b8");
    box("path", 14, 0.03, 2.4, LINKS.gate.x + 6, 0.065, -98, "#cfc8b8");
    // A path in from the east wicket gate to the clubhouse.
    box("path", x1 - 1 - (LINKS.gate.x + 14), 0.03, 2.4, (x1 - 1 + LINKS.gate.x + 14) / 2, 0.065, LINKS.east.z, "#cfc8b8");
    // A proper fence all round: dark-green posts every 2.5 m, top and mid rails and
    // chain-link panels 2.2 m high, with a wide main gate (north, from the causeway)
    // and a wicket gate on the east side, where a footbridge crosses to the forest.
    const FH = 2.2;
    const gaps = { n: [LINKS.gate.x - 4, LINKS.gate.x + 4] as [number, number], e: [LINKS.east.z - 1.6, LINKS.east.z + 1.6] as [number, number] };
    const links: Part[] = [];
    const run = (ax: number, az: number, bx: number, bz: number) => {
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.3) return;
      const ry = -Math.atan2(bz - az, bx - ax);
      const n = Math.max(1, Math.round(len / 2.5));
      for (let i = 0; i <= n; i++) box("fence", 0.09, FH + 0.1, 0.09, ax + ((bx - ax) * i) / n, (FH + 0.1) / 2, az + ((bz - az) * i) / n, "#1f3d2a");
      for (const y of [FH, FH * 0.5, 0.12]) box("fence", len, 0.05, 0.05, (ax + bx) / 2, y, (az + bz) / 2, "#1f3d2a", ry);
      const pl = new THREE.PlaneGeometry(len, FH - 0.1);
      pl.rotateY(ry);
      links.push(at(pl, (ax + bx) / 2, FH / 2 + 0.02, (az + bz) / 2));
      // Collision: an invisible wall the ride can't walk or drive through.
      const c = new THREE.BoxGeometry(len + 0.4, FH, 0.7);
      c.rotateY(ry);
      this.colliders.push(at(c, (ax + bx) / 2, FH / 2, (az + bz) / 2));
    };
    const e = 0.3;
    // South: a gate through to the riding meadow and its bridge.
    run(x0 + e, z0 + e, MEADOW.gate.x - 2.6, z0 + e);
    run(MEADOW.gate.x + 2.6, z0 + e, x1 - e, z0 + e);
    for (const s of [-1, 1]) box("fence", 0.16, 2.9, 0.16, MEADOW.gate.x + s * 2.7, 1.45, z0 + e, "#f4f4f2");
    box("dark", 5.8, 0.3, 0.3, MEADOW.gate.x, 2.95, z0 + e, "#2f5d3a");
    run(x0 + e, z0 + e, x0 + e, z1 - e); // west
    run(x0 + e, z1 - e, gaps.n[0], z1 - e); // north, west of the gate
    run(gaps.n[1], z1 - e, x1 - e, z1 - e); // north, east of the gate
    run(x1 - e, z1 - e, x1 - e, gaps.e[1]); // east, north of the wicket
    run(x1 - e, gaps.e[0], x1 - e, z0 + e); // east, south of the wicket
    {
      const tex = canvasTexture(64, 64, (c, w, h) => {
        c.clearRect(0, 0, w, h);
        c.strokeStyle = "rgba(40,70,48,0.95)";
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(0, 0), c.lineTo(w, h), c.moveTo(w, 0), c.lineTo(0, h);
        c.stroke();
      });
      if (tex) {
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(1, 1);
      }
      const geo = mergeParts(links.map((g) => tint(g, "#ffffff")));
      // Repeat the diamond every ~12 cm along the run and up the panel.
      const uv = geo.getAttribute("uv") as THREE.BufferAttribute | undefined;
      const pos = geo.getAttribute("position") as THREE.BufferAttribute;
      if (uv) for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + pos.getZ(i)) / 0.12, pos.getY(i) / 0.12);
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex ?? null, color: tex ? "#ffffff" : "#2f5d3a", transparent: true, opacity: tex ? 1 : 0.25, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.7, metalness: 0.3 }));
      mesh.name = "golf_fence_mesh";
      g.add(mesh);
    }
    // East wicket gate (open), with a little arch, and the footbridge to the forest.
    for (const s of [-1, 1]) box("fence", 0.16, 2.9, 0.16, x1 - e, 1.45, LINKS.east.z + s * 1.7, "#f4f4f2");
    box("dark", 0.3, 0.3, 3.8, x1 - e, 2.95, LINKS.east.z, "#2f5d3a");
    box("path", 15.5, 0.3, 3, x1 + 7.3, -0.1, LINKS.east.z, "#a9875f"); // deck
    for (const s of [-1, 1]) {
      box("fence", 15.5, 0.06, 0.06, x1 + 7.3, 1.0, LINKS.east.z + s * 1.45, "#7a5a3a");
      for (let k = 0; k <= 6; k++) box("fence", 0.1, 1.0, 0.1, x1 + 0.3 + k * 2.4, 0.5, LINKS.east.z + s * 1.45, "#7a5a3a");
    }
    for (let k = 0; k < 3; k++) box("dark", 0.35, 8, 0.35, x1 + 3 + k * 4.5, -4, LINKS.east.z, "#5e4a36"); // piles
    // The causeway: from the end of Forest Road west over the water, then south to the main gate.
    {
      const R = LINKS.road, W = 12;
      const xa = R.x0 + 4, xb = LINKS.gate.x - W / 2;
      box("road", xa - xb, 0.9, W, (xa + xb) / 2, -0.5, R.z, "#3b3d42");
      box("road", W, 0.9, R.z - z1 + W / 2, LINKS.gate.x, -0.5, (R.z + W / 2 + z1) / 2, "#3b3d42");
      for (const s of [-1, 1]) box("path", xa - xb, 0.02, 2.2, (xa + xb) / 2, -0.04, R.z + s * (W / 2 - 1.1), "#c9c3b5");
      for (const s of [-1, 1]) box("path", 2.2, 0.02, R.z - z1 + W / 2, LINKS.gate.x + s * (W / 2 - 1.1), -0.04, (R.z + W / 2 + z1) / 2, "#c9c3b5");
      for (let x = xa - 3; x > xb + W; x -= 6) box("path", 3, 0.02, 0.18, x, -0.035, R.z, "#f2f2ee"); // centre dashes
      // Railings on the outside edges and lamps every 15 m.
      const rail = (ax: number, az: number, bx: number, bz: number) => {
        const len = Math.hypot(bx - ax, bz - az), ry = -Math.atan2(bz - az, bx - ax);
        box("fence", len, 0.07, 0.07, (ax + bx) / 2, 1.05, (az + bz) / 2, "#ffffff", ry);
        for (let k = 0; k <= len; k += 2.5) box("fence", 0.07, 1.05, 0.07, ax + ((bx - ax) * k) / len, 0.5, az + ((bz - az) * k) / len, "#ffffff");
        const c = new THREE.BoxGeometry(len, 1.6, 0.5);
        c.rotateY(ry);
        this.colliders.push(at(c, (ax + bx) / 2, 0.8, (az + bz) / 2));
      };
      rail(xa, R.z + W / 2 - 0.2, xb + 0.2, R.z + W / 2 - 0.2);
      rail(xa, R.z - W / 2 + 0.2, xb + W, R.z - W / 2 + 0.2);
      rail(xb + 0.2, R.z + W / 2 - 0.2, xb + 0.2, z1 + 0.4);
      rail(xb + W - 0.2, R.z - W / 2 + 0.2, xb + W - 0.2, z1 + 0.4);
      for (let x = xa - 6; x > xb + W + 1; x -= 15) {
        box("fence", 0.12, 5, 0.12, x, 2.5, R.z - W / 2 + 0.3, "#2b2d31");
        box("fence", 0.9, 0.12, 0.12, x, 5, R.z - W / 2 + 0.7, "#2b2d31");
        this.lampSpots.push(new THREE.Vector3(x, 4.85, R.z - W / 2 + 1.1));
      }
      // Sign at the Forest Road end.
      const tex = canvasTexture(512, 160, (c, w, h) => {
        c.fillStyle = "#1f3d2a";
        c.fillRect(0, 0, w, h);
        c.fillStyle = "#f3efe6";
        c.font = "700 54px 'Playfair Display', Georgia, serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText("⛳ Waris Golf Links →", w / 2, h / 2 + 2);
      });
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(4, 1.25), new THREE.MeshStandardMaterial({ map: tex ?? null, color: tex ? "#ffffff" : "#1f3d2a", side: THREE.DoubleSide, roughness: 0.6 }));
      sg.position.set(xa - 1, 2.6, R.z - W / 2 - 0.4);
      g.add(sg);
      for (const s of [-1, 1]) box("fence", 0.12, 3.2, 0.12, xa - 1 + s * 1.9, 1.6, R.z - W / 2 - 0.45, "#2b2d31");
    }
    // Clubhouse: a white pavilion with a green roof, veranda and sign.
    const hx = -294, hz = -71;
    box("house", 13, 3.6, 7.5, hx, 1.85, hz, "#f3efe6");
    box("trim", 13.6, 0.3, 8.1, hx, 3.75, hz, "#e2ddd2");
    {
      const roof = new THREE.ConeGeometry(8.6, 2.4, 4, 1);
      roof.rotateY(Math.PI / 4);
      roof.scale(1.08, 1, 0.66);
      P.dark.push(tint(at(roof, hx, 5.1, hz), "#2f5d3a"));
    }
    for (let k = 0; k < 4; k++) box("trim", 2.2, 1.5, 0.06, hx - 4.6 + k * 3.05, 2.1, hz + 3.78, "#9fc3d6"); // windows (north side, facing the causeway)
    box("trim", 1.6, 2.4, 0.06, hx - 6.53, 1.3, hz, "#6b3a1f", Math.PI / 2); // door (west, towards the gate)
    box("house", 3.2, 0.12, 8.6, hx - 8.2, 2.9, hz, "#e2ddd2"); // veranda roof
    for (const z of [hz - 4, hz + 4]) box("trim", 0.14, 2.8, 0.14, hx - 9.6, 1.45, z, "#ffffff");
    box("ground", 3.4, 0.12, 8.6, hx - 8.2, 0.1, hz, "#bfb6a3");
    const signTex = canvasTexture(1024, 200, (c, w, hh) => {
      c.fillStyle = "#1f3d2a";
      c.fillRect(0, 0, w, hh);
      c.strokeStyle = "#d9b24a";
      c.lineWidth = 8;
      c.strokeRect(10, 10, w - 20, hh - 20);
      c.fillStyle = "#f3efe6";
      c.font = "700 92px 'Playfair Display', Georgia, serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("Waris Golf Links", w / 2, hh / 2 + 4);
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.17), new THREE.MeshStandardMaterial({ map: signTex ?? null, color: signTex ? "#ffffff" : "#1f3d2a", roughness: 0.6 }));
    sign.position.set(hx, 3.0, hz + 3.8);
    g.add(sign);
    // Gate arch over the entrance.
    for (const s of [-1, 1]) box("trim", 0.3, 3.4, 0.3, LINKS.gate.x + s * 4, 1.7, z1 - 0.8, "#ffffff");
    box("dark", 8.6, 0.5, 0.35, LINKS.gate.x, 3.5, z1 - 0.8, "#2f5d3a");
    // Trees round the edge and between the holes.
    let seed = 41;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    // Deep, natural greens with a little olive-yellow (the foliage shader varies them further).
    const greens = ["#24401c", "#2e4d22", "#3a5a26", "#46632a", "#55702f"];
    const pick = (i: number) => greens[((i % greens.length) + greens.length) % greens.length];
    const tree = (x: number, z: number, s: number) => {
      const conifer = rnd() < 0.45; // the forest side has plenty of pines
      if (conifer) {
        P.dark.push(tint(at(new THREE.CylinderGeometry(0.1 * s, 0.17 * s, 2.4 * s, 7), x, 1.2 * s, z), "#4a3424"));
        for (let k = 0; k < 4; k++) {
          const c = new THREE.ConeGeometry((1.55 - k * 0.32) * s, (1.9 - k * 0.2) * s, 9, 1);
          c.rotateY(rnd() * 3);
          P.trees.push(tint(at(c, x, (1.7 + k * 0.95) * s, z), pick(k + Math.floor(x * 3))));
        }
        return;
      }
      P.dark.push(tint(at(new THREE.CylinderGeometry(0.14 * s, 0.2 * s, 2.2 * s, 7), x, 1.1 * s, z), "#5a3f2a"));
      for (const [bx, bz, a] of [[0.5, 0, 0.6], [-0.4, 0.4, 2.2], [0, -0.5, 4]]) P.dark.push(tint(at(new THREE.CylinderGeometry(0.05 * s, 0.08 * s, 1.1 * s, 5).rotateZ(bx * 0.9).rotateX(bz * 0.9), x + bx * 0.5 * s, 2.3 * s, z + bz * 0.5 * s), a > 3 ? "#4f3826" : "#5a3f2a"));
      for (let k = 0; k < 6; k++) {
        const a = k * 1.3 + x, rr = k ? 0.95 * s : 0;
        const g = new THREE.IcosahedronGeometry((k ? 0.95 + rnd() * 0.25 : 1.4) * s, 1);
        g.scale(1, 0.82, 1);
        P.trees.push(tint(at(g, x + Math.cos(a) * rr, (2.7 + (k ? 0.15 + (k % 2) * 0.35 : 0.75)) * s, z + Math.sin(a) * rr), pick(k + Math.floor(x))));
      }
    };
    const clear = (x: number, z: number) => surfaceAt(x, z) === "rough" && Math.hypot(x - hx, z - hz) > 12 && Math.abs(x - LINKS.gate.x) > 4 && !(Math.abs(z - LINKS.east.z) < 4 && x > LINKS.gate.x) && !HOLES.some((h) => Math.hypot(x - h.tee.x, z - h.tee.z) < 8);
    for (let x = x0 + 4; x < x1 - 3; x += 7 + rnd() * 5) {
      if (clear(x, z0 + 4)) tree(x, z0 + 4 + rnd() * 3, 0.9 + rnd() * 0.5);
    }
    for (let z = z0 + 8; z < z1 - 6; z += 7 + rnd() * 5) {
      if (clear(x0 + 4, z)) tree(x0 + 4 + rnd() * 3, z, 0.9 + rnd() * 0.5);
      if (clear(x1 - 4, z)) tree(x1 - 4 - rnd() * 3, z, 0.9 + rnd() * 0.5);
    }
    for (let k = 0; k < 40; k++) {
      const x = x0 + 8 + rnd() * (x1 - x0 - 16), z = z0 + 8 + rnd() * (z1 - z0 - 16);
      if (clear(x, z) && HOLES.every((h) => segDist(x, z, h.tee, h.green) > h.fairway + 4)) tree(x, z, 0.8 + rnd() * 0.6);
    }
    // Meshes.
    const mat = (rough: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, ...extra });
    const mats: Record<string, THREE.Material> = {
      ground: mat(0.95),
      green: mat(0.75),
      sand: mat(1),
      water: mat(0.08, { metalness: 0.2 }),
      path: mat(0.9),
      road: mat(0.85),
      house: mat(0.8),
      trim: mat(0.6),
      fence: mat(0.55, { metalness: 0.2 }),
      dark: mat(0.8),
      trees: (() => {
        const m = mat(0.9, { flatShading: true });
        patchFoliage(m, { base: 0.3 });
        return m;
      })(),
    };
    for (const k in P) {
      if (!P[k].length) continue;
      const m = new THREE.Mesh(mergeParts(P[k]), mats[k]);
      // Names the ride understands: lawn, greens, paths and the causeway are ground (drivable);
      // sand is ground too; the pond is water; the rest is solid.
      m.name = k === "trees" ? "leaf" : ({ ground: "golf_grass", green: "golf_grass_green", sand: "golf_sand", water: "golf_water", path: "golf_pavement", road: "golf_asphalt" } as Record<string, string>)[k] ?? "golf_" + k;
      (mats[k] as THREE.MeshStandardMaterial).name = m.name;
      m.receiveShadow = true;
      m.castShadow = !["ground", "green", "sand", "water", "path", "road"].includes(k);
      g.add(m);
      if (k !== "trees") this.meshes.push(m);
    }
    // Invisible fence colliders (walk and drive).
    if (this.colliders.length) {
      const c = new THREE.Mesh(mergeParts(this.colliders.map((q) => tint(q, "#000000"))), new THREE.MeshBasicMaterial({ name: "golf_fence" }));
      c.name = "golf_fence";
      c.visible = false;
      g.add(c);
      this.meshes.push(c);
    }
    // Causeway lamps (glow at night).
    if (this.lampSpots.length) {
      const lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: "#ffe2a8", toneMapped: false }), this.lampSpots.length);
      const m4 = new THREE.Matrix4();
      this.lampSpots.forEach((v, i) => lamps.setMatrixAt(i, m4.makeTranslation(v.x, v.y, v.z)));
      g.add(lamps);
    }
    // The cart.
    this.cart = golfCart();
    g.add(this.routeLine, this.beacon);
    {
      // Headlights that glow at night, and Caddie Meera in the passenger seat.
      this.lights = new THREE.MeshBasicMaterial({ color: "#fff6c8", toneMapped: false });
      for (const x of [-0.45, 0.45]) {
        const l = new THREE.Mesh(new THREE.CircleGeometry(0.07, 12), this.lights);
        l.position.set(x, 0.62, 1.185);
        this.cart.add(l);
      }
      const cad = new Avatar({ detail: "crowd", look: { body: "female", outfit: "bomber", hair: "#2a1a12", beard: "#2a1a12", earrings: true, jacket: "#2f5d3a", trim: "#f4f1ea", tee: "#f4f1ea", jeans: "#e9e2cf", shoes: "#f4f4f0", laces: "#f4f4f0", sole: "#cfcfcf", hairStyle: "ponytail", glasses: false, beardOn: false, skin: "#c98e66", shoeStyle: "sneaker" } });
      cad.root.position.set(0.27, -0.06, -0.1);
      cad.update(0.016, "drive", 0, 0);
      this.cart.add(cad.root);
      this.caddie = cad;
    }
    this.parkCart();
    g.add(this.cart);
    // Ball, trail and aim guide.
    this.ball.castShadow = true;
    this.ball.position.copy(this.bp);
    g.add(this.ball);
    this.trail = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.6 }));
    this.trail.frustumCulled = false;
    g.add(this.trail);
    this.aimLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: "#fff27a", dashSize: 0.6, gapSize: 0.4 }));
    this.aimLine.frustumCulled = false;
    this.aimLine.visible = false;
    g.add(this.aimLine);
    this.aimRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#fff27a", transparent: true, opacity: 0.8 }));
    this.aimRing.visible = false;
    g.add(this.aimRing);
    try {
      const b = JSON.parse(localStorage.getItem("urbanpulse:golf-best") || "null");
      if (typeof b === "number") this.best = b;
    } catch {
      /* storage unavailable */
    }
  }

  parkCart() {
    this.cart.position.set(this.cartHome.x, 0.07, this.cartHome.z);
    this.cart.rotation.set(0, this.cartHome.yaw, 0);
  }

  get current() {
    return HOLES[this.hole];
  }
  get par() {
    return HOLES.reduce((n, h) => n + h.par, 0);
  }
  get total() {
    return this.strokes.reduce((a, b) => a + b, 0);
  }
  distToPin() {
    const c = this.current.cup;
    return Math.hypot(this.bp.x - c.x, this.bp.z - c.z);
  }
  /** Is (x, z) on the golf platform? */
  on(x: number, z: number) {
    return x > LINKS.x0 && x < LINKS.x1 && z > LINKS.z0 && z < LINKS.z1;
  }
  /** Best club for the shot from where the ball lies: the putter on and round the green, otherwise the club whose best shot finishes nearest the pin. */
  suggestClub() {
    const d = this.distToPin(), s = surfaceAt(this.bp.x, this.bp.z);
    if (s === "green" || s === "fringe" || d < 9) return 3;
    const yaw = this.aimAtPin();
    let best = 0, bestD = Infinity;
    for (const c of [2, 1, 0]) {
      // Short clubs first: a club that can get there is easier to control.
      if (this.carry(yaw, 1, c) < d * 0.6) continue;
      const r = this.bestShot(yaw, c);
      if (r.miss < bestD - 0.5) ((bestD = r.miss), (best = c));
      if (bestD < 4) break;
    }
    return bestD === Infinity ? 0 : best;
  }
  /** How far a shot carries (or, putting, rolls) on flat ground. */
  carry(yaw: number, power: number, club: number) {
    const { land } = this.predict(yaw, power, club);
    return Math.hypot(land.x - this.bp.x, land.z - this.bp.z);
  }
  /**
   * Play a shot out in full (flight, bounces, roll, the cup, the pond, the fence)
   * without touching the real ball, and report where it ends up.
   */
  simulate(yaw: number, power: number, club: number) {
    const save = { bp: this.bp.clone(), bv: this.bv.clone(), state: this.state, lipped: this.lipped, note: this.note, noteT: this.noteT };
    this.dry = true;
    this.dryEnd = "";
    this.bv.copy(this.launch(yaw, power, club));
    this.state = CLUBS[club].putt ? "roll" : "flight";
    if (CLUBS[club].putt) this.bv.y = 0;
    for (let i = 0; i < 4000 && (this.state === "flight" || this.state === "roll") && !this.dryEnd; i++) this.step(1 / 120);
    const end = { x: this.bp.x, z: this.bp.z, result: this.dryEnd || "rest" };
    this.bp.copy(save.bp);
    this.bv.copy(save.bv);
    this.state = save.state;
    this.lipped = save.lipped;
    this.note = save.note;
    this.noteT = save.noteT;
    this.dry = false;
    return end;
  }
  /** The power whose whole shot (with roll) finishes nearest the pin, and by how much it misses. */
  bestShot(yaw: number, club: number) {
    const cup = this.current.cup;
    const score = (pw: number) => {
      const r = this.simulate(yaw, pw, club);
      if (r.result === "holed") return 0;
      const m = Math.hypot(r.x - cup.x, r.z - cup.z);
      return r.result === "penalty" ? m + 60 : m;
    };
    let bestP = 0.5, bestS = Infinity;
    for (let i = 1; i <= 24; i++) {
      const pw = i / 24, sc = score(pw);
      if (sc < bestS) ((bestS = sc), (bestP = pw));
    }
    // Refine round the best sample.
    let lo = Math.max(0.03, bestP - 1 / 24), hi = Math.min(1, bestP + 1 / 24);
    for (let i = 0; i < 12; i++) {
      const a = lo + (hi - lo) * 0.382, b = lo + (hi - lo) * 0.618;
      if (score(a) < score(b)) hi = b;
      else lo = a;
    }
    const p = (lo + hi) / 2, sp = score(p);
    return sp <= bestS ? { power: p, miss: sp } : { power: bestP, miss: bestS };
  }
  /** Assist: the power that leaves this club's shot (with its run-out) closest to the pin. */
  autoPower(yaw: number, club: number) {
    const key = `${this.hole}|${this.bp.x.toFixed(2)}|${this.bp.z.toFixed(2)}|${yaw.toFixed(3)}|${club}`;
    if (this.autoKey !== key) ((this.autoKey = key), (this.autoVal = this.bestShot(yaw, club).power));
    return this.autoVal;
  }
  private autoKey = "";
  private autoVal = 0.5;
  /** Dry run (assist): no sounds, notes, strokes or penalties — just where the ball ends up. */
  private dry = false;
  private dryEnd = "";

  /**
   * Assist's aim: starts at the pin and allows for the crosswind — plays the shot out,
   * sees which side of the pin it finishes, and aims off by that much (a few passes).
   */
  aimForWind(club: number) {
    let yaw = this.aimAtPin();
    if (CLUBS[club].putt || this.windSpeed < 0.3) return yaw;
    const cup = this.current.cup;
    let best = yaw, bestMiss = Infinity;
    for (let k = 0; k < 4; k++) {
      const b = this.bestShot(yaw, club);
      const r = this.simulate(yaw, b.power, club);
      if (b.miss < bestMiss) ((bestMiss = b.miss), (best = yaw));
      const want = Math.atan2(cup.x - this.bp.x, cup.z - this.bp.z), got = Math.atan2(r.x - this.bp.x, r.z - this.bp.z);
      let e = want - got;
      e = Math.atan2(Math.sin(e), Math.cos(e));
      if (Math.abs(e) < 0.003) break;
      yaw += THREE.MathUtils.clamp(e, -0.25, 0.25);
    }
    return best;
  }

  /** Straight-line yaw from the ball to the pin. */
  aimAtPin() {
    const c = this.current.cup;
    return Math.atan2(c.x - this.bp.x, c.z - this.bp.z);
  }

  /** Initial velocity for a shot (no dispersion). */
  private launch(yaw: number, power: number, club: number) {
    const C = CLUBS[club];
    const sp = C.speed * Math.max(0.03, power);
    const lo = (C.loft * Math.PI) / 180;
    return new THREE.Vector3(Math.sin(yaw) * Math.cos(lo) * sp, Math.sin(lo) * sp, Math.cos(yaw) * Math.cos(lo) * sp);
  }

  /** Where a shot would come down / stop (for the aim guide). */
  predict(yaw: number, power: number, club: number) {
    const p = this.bp.clone(), v = this.launch(yaw, power, club);
    const pts = [p.clone()];
    const h = 1 / 60;
    if (CLUBS[club].putt) {
      let sp = v.length();
      const d = new THREE.Vector3(v.x, 0, v.z).normalize();
      for (let i = 0; i < 1200 && sp > 0.05; i++) {
        sp -= DECEL[surfaceAt(p.x, p.z)] * h;
        p.addScaledVector(d, Math.max(0, sp) * h);
        if (i % 6 === 0) pts.push(p.clone());
      }
      pts.push(p.clone());
      return { pts, land: p };
    }
    for (let i = 0; i < 1200; i++) {
      v.y -= G * h;
      this.drag(v, h);
      p.addScaledVector(v, h);
      if (i % 3 === 0) pts.push(p.clone());
      if (p.y <= Y0 + R && v.y < 0) break;
    }
    p.y = Y0 + R;
    pts.push(p.clone());
    return { pts, land: p };
  }

  /** Show / hide the aim guide. */
  showAim(on: boolean, yaw = 0, power = 0.6, club = 0) {
    this.aimLine.visible = this.aimRing.visible = on;
    if (!on) return;
    const { pts, land } = this.predict(yaw, power, club);
    this.aimLine.geometry.dispose();
    this.aimLine.geometry = new THREE.BufferGeometry().setFromPoints(pts.map((q) => q.clone().setY(q.y + 0.03)));
    this.aimLine.computeLineDistances();
    this.aimRing.position.set(land.x, Y0 + 0.02, land.z);
  }

  /** Hit the ball. */
  hit(yaw: number, power: number, club: number) {
    if (this.state !== "rest") return;
    const C = CLUBS[club];
    // A little dispersion, more at full power and with the long clubs.
    const spray = C.putt ? 0.004 : (0.012 + Math.max(0, power - 0.85) * 0.12) * (club === 0 ? 1.3 : 1);
    yaw += (Math.random() - 0.5) * 2 * spray;
    this.last.copy(this.bp);
    this.bv.copy(this.launch(yaw, power, club));
    this.state = C.putt ? "roll" : "flight";
    if (C.putt) this.bv.y = 0;
    this.strokes[this.hole]++;
    this.trailPts = [this.bp.clone()];
    (this.trail.material as THREE.LineBasicMaterial).opacity = 0.75;
    this.showAim(false);
    this.lastShot = { club, power, from: this.bp.clone() };
    this.carryAt = null;
    golfSfx(C.putt ? "putt" : club === 0 ? "drive" : "iron", 0.4 + power * 0.6);
  }
  /** The shot in progress (for the "carry" read-out). */
  lastShot: { club: number; power: number; from: THREE.Vector3 } | null = null;
  private carryAt: THREE.Vector3 | null = null;
  /** The last finished shot: club, power, carry (m), total (m), distance left to the pin (m) and the lie. */
  stats: { club: string; power: number; carry: number; total: number; left: number; lie: string } | null = null;

  /**
   * Wind for this hole (m/s, blowing towards +x / +z). Air drag acts on the ball's speed
   * relative to the air, so a headwind knocks a shot down and a crosswind drifts it.
   */
  wind = (() => {
    const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 3;
    return { x: Math.sin(a) * sp, z: Math.cos(a) * sp };
  })();
  private newWind() {
    const sp = Math.random() < 0.15 ? 0 : 1 + Math.random() * 5, a = Math.random() * Math.PI * 2;
    this.wind = { x: Math.sin(a) * sp, z: Math.cos(a) * sp };
    this.autoKey = "";
  }
  get windSpeed() {
    return Math.hypot(this.wind.x, this.wind.z);
  }
  private drag(v: THREE.Vector3, h: number) {
    // Wind is stronger up where the ball flies than at the flag (×1.6).
    const rx = v.x - this.wind.x * 1.6, rz = v.z - this.wind.z * 1.6, ry = v.y;
    const k = DRAG * Math.hypot(rx, ry, rz) * h;
    v.x -= rx * k;
    v.y -= ry * k;
    v.z -= rz * k;
  }

  private say(s: string, t = 3.5) {
    if (this.dry) return;
    this.note = s;
    this.noteT = t;
  }

  private penalty(why: string) {
    if (this.dry) return void (this.dryEnd = "penalty");
    this.strokes[this.hole]++;
    this.bp.copy(this.last);
    this.bv.set(0, 0, 0);
    this.state = "rest";
    this.say(`${why} — one-stroke penalty, dropped where you played from`);
  }

  private holed() {
    if (this.dry) return void (this.dryEnd = "holed");
    const s = this.strokes[this.hole], h = this.current, d = s - h.par;
    const name = s === 1 ? "HOLE IN ONE! 🎉" : d <= -2 ? "Eagle! 🦅" : d === -1 ? "Birdie! 🐦" : d === 0 ? "Par ✅" : d === 1 ? "Bogey" : d === 2 ? "Double bogey" : `${s} strokes`;
    this.state = "holed";
    golfSfx("cup");
    this.bv.set(0, 0, 0);
    this.bp.set(h.cup.x, Y0 - 0.06, h.cup.z);
    const last = this.hole === HOLES.length - 1;
    if (last) {
      const tot = this.total, vs = tot - this.par;
      if (this.best === null || tot < this.best) {
        this.best = tot;
        try {
          localStorage.setItem("urbanpulse:golf-best", String(tot));
        } catch {
          /* storage unavailable */
        }
      }
      this.say(`${name} · Round over: ${tot} (${vs === 0 ? "level par" : vs > 0 ? `+${vs}` : vs}) · best ${this.best} · Q to play again`, 8);
    } else this.say(`${name} · Hole ${h.n} in ${s} · Q to walk to the hole ${h.n + 1} tee`, 6);
  }

  /** After holing out: tee up on the next hole (or start a new round). */
  nextHole() {
    if (this.state !== "holed") return;
    if (this.hole === HOLES.length - 1) {
      this.hole = 0;
      this.strokes = [0, 0, 0];
    } else this.hole++;
    const t = this.current.tee;
    this.bp.set(t.x, Y0 + R, t.z);
    this.state = "rest";
    this.stats = null;
    this.newWind();
  }

  /** Start over from the first tee. */
  reset() {
    this.hole = 0;
    this.strokes = [0, 0, 0];
    this.bp.set(HOLES[0].tee.x, Y0 + R, HOLES[0].tee.z);
    this.bv.set(0, 0, 0);
    this.state = "rest";
    this.stats = null;
    this.newWind();
  }

  /** Places the cart can drive you to. */
  spots(): { id: string; label: string; icon: string; x: number; z: number }[] {
    const out: { id: string; label: string; icon: string; x: number; z: number }[] = [];
    for (const h of HOLES) {
      const dx = h.green.x - h.tee.x, dz = h.green.z - h.tee.z, L = Math.hypot(dx, dz);
      out.push({ id: `tee${h.n}`, label: `Hole ${h.n} tee`, icon: "🏌️", x: h.tee.x - (dx / L) * 3, z: h.tee.z - (dz / L) * 3 });
      out.push({ id: `green${h.n}`, label: `Hole ${h.n} green`, icon: "⛳", x: h.green.x - (dx / L) * (h.green.r + 3), z: h.green.z - (dz / L) * (h.green.r + 3) });
    }
    out.push({ id: "clubhouse", label: "Clubhouse", icon: "🏠", x: this.cartHome.x, z: this.cartHome.z - 2 });
    out.push({ id: "gate", label: "Main gate", icon: "🚪", x: LINKS.gate.x, z: LINKS.z1 - 5 });
    out.push({ id: "bridge", label: "Forest footbridge", icon: "🌲", x: LINKS.x1 - 5, z: LINKS.east.z });
    return out;
  }

  /**
   * A cart route from a to b that keeps off the pond, the bunkers and the greens (as a
   * greenkeeper would want) and inside the fence: the shortest path through waypoints
   * set round each hazard. Returns the waypoints after `a`, ending at `b`.
   */
  route(a: { x: number; z: number }, b: { x: number; z: number }): { x: number; z: number }[] {
    type O = { x: number; z: number; r: number };
    const obs: O[] = [];
    for (const h of HOLES) {
      for (const p of h.ponds) obs.push({ x: p.x, z: p.z, r: p.r + 2 });
      for (const q of h.bunkers) obs.push({ x: q.x, z: q.z, r: q.r + 1.4 });
      obs.push({ x: h.green.x, z: h.green.z, r: h.green.r + 1.4 });
    }
    // A hazard you're starting in, or heading into (a ball in a bunker), doesn't count.
    const live = obs.filter((o) => Math.hypot(a.x - o.x, a.z - o.z) > o.r && Math.hypot(b.x - o.x, b.z - o.z) > o.r);
    const m = 2.5, { x0, x1, z0, z1 } = LINKS;
    const inside = (p: { x: number; z: number }) => p.x > x0 + m && p.x < x1 - m && p.z > z0 + m && p.z < z1 - m;
    const clear = (p: { x: number; z: number }, q: { x: number; z: number }) => live.every((o) => segDist(o.x, o.z, p, q) >= o.r - 0.05);
    const nodes = [a, b];
    for (const o of live)
      for (let k = 0; k < 8; k++) {
        const t = (k / 8) * Math.PI * 2, rr = o.r * 1.1 + 0.6;
        const p = { x: o.x + Math.cos(t) * rr, z: o.z + Math.sin(t) * rr };
        if (inside(p) && live.every((w) => Math.hypot(p.x - w.x, p.z - w.z) >= w.r)) nodes.push(p);
      }
    if (clear(a, b)) return [b];
    const N = nodes.length, dist = new Array(N).fill(Infinity), prev = new Array(N).fill(-1), done = new Array(N).fill(false);
    dist[0] = 0;
    for (;;) {
      let u = -1;
      for (let i = 0; i < N; i++) if (!done[i] && (u < 0 || dist[i] < dist[u])) u = i;
      if (u < 0 || dist[u] === Infinity || u === 1) break;
      done[u] = true;
      for (let v = 0; v < N; v++) {
        if (done[v]) continue;
        const d = dist[u] + Math.hypot(nodes[v].x - nodes[u].x, nodes[v].z - nodes[u].z);
        if (d < dist[v] && clear(nodes[u], nodes[v])) ((dist[v] = d), (prev[v] = u));
      }
    }
    if (prev[1] < 0) return [b];
    const out: { x: number; z: number }[] = [];
    for (let v = 1; v > 0; v = prev[v]) out.unshift(nodes[v]);
    return out;
  }

  /** Show (or hide) the cart's route: a dotted line on the grass and a beacon at the destination. */
  showRoute(from: { x: number; z: number } | null, to: { x: number; z: number } | null, via: { x: number; z: number }[] = []) {
    if (!from || !to) {
      this.routeLine.visible = this.beacon.visible = false;
      return;
    }
    const pts: THREE.Vector3[] = [];
    let p = from;
    for (const q of [...via, to]) {
      const n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 2));
      for (let k = pts.length ? 1 : 0; k <= n; k++) pts.push(new THREE.Vector3(p.x + ((q.x - p.x) * k) / n, Y0 + 0.06, p.z + ((q.z - p.z) * k) / n));
      p = q;
    }
    this.routeLine.geometry.dispose();
    this.routeLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    this.routeLine.computeLineDistances();
    this.routeLine.visible = true;
    this.beacon.position.set(to.x, Y0, to.z);
    this.beacon.visible = true;
  }
  private routeLine = (() => {
    const l = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: "#5ad1ff", dashSize: 0.8, gapSize: 0.6, transparent: true, opacity: 0.95 }));
    l.visible = false;
    return l;
  })();
  private beacon = (() => {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.25, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#5ad1ff", transparent: true, opacity: 0.85, toneMapped: false, side: THREE.DoubleSide }));
    ring.position.y = 0.05;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 8).translate(0, 1.3, 0), new THREE.MeshBasicMaterial({ color: "#5ad1ff", toneMapped: false }));
    const flag = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 4).rotateX(Math.PI).translate(0, 2.9, 0), new THREE.MeshBasicMaterial({ color: "#5ad1ff", toneMapped: false }));
    g.add(ring, pole, flag);
    g.visible = false;
    return g;
  })();
  /** Caddie Meera rides along in the cart's passenger seat. */
  private caddie: Avatar | null = null;
  private lights: THREE.MeshBasicMaterial | null = null;

  update(dt: number, t: number, night = 0) {
    if (this.caddie) this.caddie.update(dt, "drive", 0, 0);
    if (this.lights) this.lights.color.setRGB(1, 0.96, 0.8).multiplyScalar(0.35 + night * 2.2);
    if (this.beacon.visible) {
      this.beacon.rotation.y += dt * 1.5;
      this.beacon.children[0].scale.setScalar(1 + Math.sin(t * 4) * 0.12);
    }
    for (const [i, f] of this.flags.entries()) {
      const pos = (f as THREE.Mesh).geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let k = 0; k < pos.count; k++) {
        const x = pos.getX(k);
        pos.setZ(k, Math.sin(t * 6 + x * 7 + i) * 0.05 * (x / 0.62));
      }
      pos.needsUpdate = true;
    }
    this.noteT -= dt;
    if (this.state === "flight" || this.state === "roll") {
      const h = 1 / 120;
      // Fixed 120 Hz steps; up to a quarter-second per frame, so even a slow device plays shots in real time.
      for (let s = 0; s < Math.min(30, Math.ceil(dt / h)) && (this.state === "flight" || this.state === "roll"); s++) this.step(h);
      if (this.trailPts.length < 600) this.trailPts.push(this.bp.clone());
      this.trail.geometry.dispose();
      this.trail.geometry = new THREE.BufferGeometry().setFromPoints(this.trailPts);
    } else if (this.trailPts.length && this.state === "rest") {
      // fade the trail out
      const m = this.trail.material as THREE.LineBasicMaterial;
      m.opacity = Math.max(0, m.opacity - dt * 0.4);
      if (m.opacity <= 0) {
        this.trailPts = [];
        this.trail.geometry.dispose();
        this.trail.geometry = new THREE.BufferGeometry();
        m.opacity = 0.6;
      }
    }
    this.ball.position.copy(this.bp);
    this.ball.visible = this.state !== "holed";
  }

  /** The fence: a ball that reaches it below the top rail rebounds back in. */
  private fence(prevX: number, prevZ: number) {
    const p = this.bp, v = this.bv, { x0, x1, z0, z1 } = LINKS, m = 0.45;
    const inGate = (Math.abs(p.x - LINKS.gate.x) < 4 && p.z > z1 - 1) || (Math.abs(p.z - LINKS.east.z) < 1.6 && p.x > x1 - 1);
    if (p.y > 2.25 || inGate) return false;
    let hit = false;
    if (p.x < x0 + m || p.x > x1 - m) ((v.x = -v.x * 0.35), (p.x = prevX), (hit = true));
    if (p.z < z0 + m || p.z > z1 - m) ((v.z = -v.z * 0.35), (p.z = prevZ), (hit = true));
    if (hit) {
      v.x *= 0.6;
      v.z *= 0.6;
      if (!this.dry) golfSfx("fence", Math.min(1, v.length() / 10 + 0.2));
      this.say("Off the fence!", 2);
    }
    return hit;
  }

  private step(h: number) {
    const p = this.bp, v = this.bv;
    const px = p.x, pz = p.z;
    if (this.state === "flight") {
      v.y -= G * h;
      this.drag(v, h);
      p.addScaledVector(v, h);
      this.fence(px, pz);
      if (this.carryAt === null && p.y <= Y0 + R + 0.02 && v.y < 0) this.carryAt = p.clone();
      const s = surfaceAt(p.x, p.z);
      if (s === "out") {
        if (p.y < -0.6) return this.penalty("Out of bounds — into the sea");
        return;
      }
      if (p.y <= Y0 + R && v.y < 0) {
        p.y = Y0 + R;
        if (s === "water") return this.dry || golfSfx("splash"), this.penalty("Splash! In the pond");
        // A pin-high ball that lands right on the cup drops.
        if (Math.hypot(p.x - this.current.cup.x, p.z - this.current.cup.z) < 0.12 && v.length() < 9) return this.holed();
        const [e, f] = BOUNCE[s];
        v.y = -v.y * e;
        v.x *= f;
        v.z *= f;
        if (s === "bunker") this.say("In the bunker 🏖️", 2.5);
        if (v.y < 1.1) {
          v.y = 0;
          this.state = "roll";
        }
      }
      return;
    }
    // Rolling.
    const s = surfaceAt(p.x, p.z);
    if (s === "water") return this.penalty("Rolled into the pond");
    if (s === "out") return this.penalty("Rolled out of bounds");
    const sp = Math.hypot(v.x, v.z);
    const cup = this.current.cup;
    const dc = Math.hypot(p.x - cup.x, p.z - cup.z);
    if (dc < 0.11) {
      if (sp < 1.9) return this.holed();
      // Too fast: it lips out (once) and wobbles off line.
      if (!this.lipped && sp < 3.5) {
        const a = (Math.random() - 0.5) * 0.8;
        const c = Math.cos(a), sn = Math.sin(a);
        [v.x, v.z] = [v.x * c - v.z * sn, v.x * sn + v.z * c];
        v.multiplyScalar(0.7);
        this.say("Lipped out! 😬", 2.5);
      }
      this.lipped = true;
    } else this.lipped = false;
    const nsp = Math.max(0, sp - DECEL[s] * h);
    if (nsp <= 0.04) {
      v.set(0, 0, 0);
      this.state = "rest";
      const d = this.distToPin();
      const lie = s === "green" ? "on the green" : s === "fringe" ? "on the fringe" : s === "fairway" ? "on the fairway" : s === "bunker" ? "in the bunker" : "in the rough";
      this.say(`Ball ${lie} · ${d < 1 ? `${Math.round(d * 100)} cm` : `${d.toFixed(1)} m`} from the pin`, 3);
      if (!this.dry && this.lastShot) {
        const f = this.lastShot.from;
        const carry = this.carryAt && !CLUBS[this.lastShot.club].putt ? Math.hypot(this.carryAt.x - f.x, this.carryAt.z - f.z) : 0;
        this.stats = { club: CLUBS[this.lastShot.club].label, power: this.lastShot.power, carry, total: Math.hypot(p.x - f.x, p.z - f.z), left: d, lie };
      }
      return;
    }
    v.x *= nsp / sp;
    v.z *= nsp / sp;
    p.x += v.x * h;
    p.z += v.z * h;
    p.y = Y0 + R;
    this.fence(px, pz);
  }
}

/** A two-seat golf cart: white body, canopy on four posts, bench, steering wheel and a bag of clubs behind. Nose +z. */
export function golfCart(): THREE.Group {
  const P: Part[] = [];
  const b = (w: number, h: number, d: number, x: number, y: number, z: number, c: string) => P.push(tint(at(new THREE.BoxGeometry(w, h, d), x, y, z), c));
  b(1.2, 0.42, 2.3, 0, 0.5, 0, "#f4f4f0"); // body
  b(1.16, 0.3, 0.6, 0, 0.78, 0.82, "#f4f4f0"); // front cowl
  b(1.0, 0.12, 0.55, 0, 0.82, -0.15, "#c9b48a"); // seat
  b(1.0, 0.5, 0.1, 0, 1.1, -0.42, "#c9b48a"); // seat back
  for (const [x, z] of [[-0.55, 0.9], [0.55, 0.9], [-0.55, -0.5], [0.55, -0.5]]) b(0.05, 1.4, 0.05, x, 1.42, z, "#2b2d31"); // canopy posts
  b(1.3, 0.06, 1.75, 0, 2.14, 0.2, "#2f5d3a"); // canopy
  b(1.1, 0.6, 0.02, 0, 1.45, 0.92, "#bfe0ef"); // windscreen
  for (const [x, z] of [[-0.6, 0.72], [0.6, 0.72], [-0.6, -0.72], [0.6, -0.72]]) {
    const w = new THREE.CylinderGeometry(0.24, 0.24, 0.18, 14);
    w.rotateZ(Math.PI / 2);
    P.push(tint(at(w, x, 0.24, z), "#1c1d20"));
  }
  // Bag of clubs on the back.
  const bag = new THREE.CylinderGeometry(0.17, 0.15, 0.85, 12);
  bag.rotateX(-0.25);
  P.push(tint(at(bag, 0.2, 1.0, -1.05), "#1f3b6e"));
  for (let k = 0; k < 4; k++) P.push(tint(at(new THREE.CylinderGeometry(0.03, 0.03, 0.35, 8), 0.12 + (k % 2) * 0.14, 1.55, -1.15 - Math.floor(k / 2) * 0.08), k === 0 ? "#d9b24a" : "#b9bcc0"));
  b(0.9, 0.06, 0.4, 0, 0.75, -0.95, "#2b2d31"); // rack
  b(0.18, 0.08, 0.04, -0.45, 0.62, 1.16, "#fff6c8"); // headlights
  b(0.18, 0.08, 0.04, 0.45, 0.62, 1.16, "#fff6c8");
  const g = new THREE.Group();
  const m = new THREE.Mesh(mergeParts(P), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.15 }));
  m.castShadow = true;
  m.name = "golf_cart";
  g.add(m);
  return g;
}
