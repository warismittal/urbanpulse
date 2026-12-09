/**
 * Waris Golf Links: a three-hole course on its own reclaimed platform south of
 * New Town (entered from the end of the avenue at x = 239), with a clubhouse,
 * a golf cart, and a ball you can actually play.
 *
 *   Hole 1  par 3  ~55 m  bunker short-left of the green
 *   Hole 2  par 3  ~45 m  over the pond
 *   Hole 3  par 4  ~77 m  two bunkers guarding the green
 *
 * The ball flies with gravity and air drag, bounces and rolls differently on
 * green, fringe, fairway, rough and sand, splashes into the pond (one-stroke
 * penalty, dropped where it went in) and drops into the cup when it arrives
 * slowly enough (faster putts lip out).
 */
import * as THREE from "three";
import { at, canvasTexture, tint, type Part } from "./parts";
import { mergeParts } from "./vehicles";
import { patchFoliage } from "./shaders";

export const LINKS = { x0: 150, x1: 300, z0: -298, z1: -212, gate: { x: 239, z: -212 } };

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
  { n: 1, par: 3, tee: { x: 232, z: -222 }, green: { x: 178, z: -233, r: 7 }, cup: { x: 177, z: -234 }, fairway: 6, bunkers: [{ x: 188, z: -226, r: 3 }, { x: 172, z: -241, r: 2.4 }], ponds: [] },
  { n: 2, par: 3, tee: { x: 168, z: -250 }, green: { x: 197, z: -284, r: 6.5 }, cup: { x: 198, z: -285 }, fairway: 5, bunkers: [{ x: 205, z: -279, r: 2.5 }], ponds: [{ x: 183, z: -267, r: 6 }] },
  { n: 3, par: 4, tee: { x: 214, z: -288 }, green: { x: 285, z: -258, r: 7.5 }, cup: { x: 286, z: -257 }, fairway: 7, bunkers: [{ x: 262, z: -275, r: 3.2 }, { x: 291, z: -249, r: 2.6 }], ponds: [] },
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

export class GolfLinks {
  group = new THREE.Group();
  /** Walkable / solid meshes (for the ride's ground index). */
  meshes: THREE.Mesh[] = [];
  /** The golf cart (parked by the clubhouse; the ride drives it). */
  cart: THREE.Group;
  cartHome = { x: 247.5, z: -219, yaw: Math.PI };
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

  constructor() {
    const g = this.group;
    const P: Record<string, Part[]> = { ground: [], green: [], sand: [], water: [], house: [], trim: [], trees: [], dark: [] };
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
    for (let z = z1 - 1; z > z0 + 8; z -= 3) box("trim", 2.4, 0.03, 3.02, LINKS.gate.x + (z < -250 ? 12 : 0), 0.065, z, "#cfc8b8");
    box("trim", 14, 0.03, 2.4, LINKS.gate.x + 6, 0.065, -250, "#cfc8b8");
    // Perimeter railing (open to New Town on the north side).
    const post = (x: number, z: number) => box("trim", 0.08, 1.1, 0.08, x, 0.6, z, "#ffffff");
    for (let x = x0 + 0.3; x <= x1 - 0.3; x += 2.5) post(x, z0 + 0.3);
    for (let z = z0 + 0.3; z <= z1 - 0.5; z += 2.5) (post(x0 + 0.3, z), post(x1 - 0.3, z));
    box("trim", x1 - x0 - 0.6, 0.08, 0.08, cx, 1.15, z0 + 0.3, "#ffffff");
    for (const x of [x0 + 0.3, x1 - 0.3]) box("trim", 0.08, 0.08, z1 - z0 - 0.6, x, 1.15, cz, "#ffffff");
    // Clubhouse: a white pavilion with a green roof, veranda and sign.
    const hx = 258, hz = -223;
    box("house", 13, 3.6, 7.5, hx, 1.85, hz, "#f3efe6");
    box("trim", 13.6, 0.3, 8.1, hx, 3.75, hz, "#e2ddd2");
    {
      const roof = new THREE.ConeGeometry(8.6, 2.4, 4, 1);
      roof.rotateY(Math.PI / 4);
      roof.scale(1.08, 1, 0.66);
      P.dark.push(tint(at(roof, hx, 5.1, hz), "#2f5d3a"));
    }
    for (let k = 0; k < 4; k++) box("trim", 2.2, 1.5, 0.06, hx - 4.6 + k * 3.05, 2.1, hz + 3.78, "#9fc3d6"); // windows (north side, facing New Town)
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
    const greens = ["#2f6b2c", "#3f7f33", "#4f8f3a", "#5c9a3f", "#356f2e"];
    const tree = (x: number, z: number, s: number) => {
      P.dark.push(tint(at(new THREE.CylinderGeometry(0.14 * s, 0.2 * s, 2.2 * s, 7), x, 1.1 * s, z), "#5a3f2a"));
      for (let k = 0; k < 5; k++) {
        const a = k * 1.3 + x, rr = k ? 0.9 * s : 0;
        P.trees.push(tint(at(new THREE.IcosahedronGeometry((k ? 1.0 : 1.4) * s, 1), x + Math.cos(a) * rr, (2.6 + (k ? 0.2 : 0.7)) * s, z + Math.sin(a) * rr), greens[(k + Math.floor(x)) % greens.length]));
      }
    };
    const clear = (x: number, z: number) => surfaceAt(x, z) === "rough" && Math.hypot(x - hx, z - hz) > 12 && Math.abs(x - LINKS.gate.x) > 4 && !HOLES.some((h) => Math.hypot(x - h.tee.x, z - h.tee.z) < 8);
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
      house: mat(0.8),
      trim: mat(0.6),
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
      m.name = k === "trees" ? "leaf" : "golf_" + k;
      (mats[k] as THREE.MeshStandardMaterial).name = m.name;
      m.receiveShadow = true;
      m.castShadow = k !== "ground" && k !== "green" && k !== "sand" && k !== "water";
      g.add(m);
      if (k !== "trees") this.meshes.push(m);
    }
    // The cart.
    this.cart = golfCart();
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
  /** Best club for the shot from where the ball lies. */
  suggestClub() {
    const d = this.distToPin(), s = surfaceAt(this.bp.x, this.bp.z);
    if (s === "green" || s === "fringe" || d < 9) return 3;
    if (d > 46) return 0;
    if (d > 24) return 1;
    return 2;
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
      v.multiplyScalar(1 - DRAG * v.length() * h);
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
    this.showAim(false);
  }

  private say(s: string, t = 3.5) {
    this.note = s;
    this.noteT = t;
  }

  private penalty(why: string) {
    this.strokes[this.hole]++;
    this.bp.copy(this.last);
    this.bv.set(0, 0, 0);
    this.state = "rest";
    this.say(`${why} — one-stroke penalty, dropped where you played from`);
  }

  private holed() {
    const s = this.strokes[this.hole], h = this.current, d = s - h.par;
    const name = s === 1 ? "HOLE IN ONE! 🎉" : d <= -2 ? "Eagle! 🦅" : d === -1 ? "Birdie! 🐦" : d === 0 ? "Par ✅" : d === 1 ? "Bogey" : d === 2 ? "Double bogey" : `${s} strokes`;
    this.state = "holed";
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
  }

  /** Start over from the first tee. */
  reset() {
    this.hole = 0;
    this.strokes = [0, 0, 0];
    this.bp.set(HOLES[0].tee.x, Y0 + R, HOLES[0].tee.z);
    this.bv.set(0, 0, 0);
    this.state = "rest";
  }

  update(dt: number, t: number) {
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
      for (let s = 0; s < Math.min(12, Math.ceil(dt / h)) && (this.state === "flight" || this.state === "roll"); s++) this.step(h);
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

  private step(h: number) {
    const p = this.bp, v = this.bv;
    if (this.state === "flight") {
      v.y -= G * h;
      v.multiplyScalar(1 - DRAG * v.length() * h);
      p.addScaledVector(v, h);
      const s = surfaceAt(p.x, p.z);
      if (s === "out") {
        if (p.y < -0.6) return this.penalty("Out of bounds — into the sea");
        return;
      }
      if (p.y <= Y0 + R && v.y < 0) {
        p.y = Y0 + R;
        if (s === "water") return this.penalty("Splash! In the pond");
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
      return;
    }
    v.x *= nsp / sp;
    v.z *= nsp / sp;
    p.x += v.x * h;
    p.z += v.z * h;
    p.y = Y0 + R;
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
