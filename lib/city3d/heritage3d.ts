/**
 * New Town's heritage quarter, east of the original grid: a domed basilica, a
 * colonnaded Hall of Heroes with a portico and pediment, a marble rotunda
 * under a green copper dome ringed with statues, and a Gothic town hall with a
 * clock tower whose hands keep the city's time. Along the eastern street:
 * café terraces with striped awnings and red arched doors, a lantern square
 * with red telephone booths, and a sports-car showroom. Also the bronze
 * statue at the heart of Central Park ("Admin Annoyance Terminal") and the
 * district's cast-iron lantern street lamps.
 */
import * as THREE from "three";
import { Avatar } from "./avatar3d";
import type { MatBatch, Rect } from "./amenities3d";
import { at, canvasTexture, person, tint, type Part, vmat } from "./parts";
import { supercar } from "./supercar";
import { mergeParts } from "./vehicles";

type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;

const STONE = "#e4d8c2";
const STONE2 = "#cfc1a7";
const GRANITE = "#5a524b";
const LEAD = "#5a6662";
const COPPER = "#62a08a";
const GOLD = "#d4a548";
const IRON = "#1d2125";
const RED = "#c8231d";
const F_SERIF = "'Playfair Display', Georgia, serif";
const F_SANS = "Inter, Helvetica, Arial, sans-serif";
const F_CHALK = "'Bebas Neue', 'Anton', Impact, sans-serif";

/* ============================================================ textures */

function inscription(text: string, bg = "#d9ccb3", fg = "#3b3226"): Draw {
  return (c, w, h) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.fillStyle = "rgba(0,0,0,0.08)";
    for (let i = 0; i < 300; i++) c.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    c.fillStyle = fg;
    c.textAlign = "center";
    c.textBaseline = "middle";
    let size = h * 0.62;
    c.font = `600 ${size}px ${F_SERIF}`;
    while (c.measureText(text).width > w * 0.94 && size > 6) c.font = `600 ${(size *= 0.94)}px ${F_SERIF}`;
    c.fillText(text, w / 2, h * 0.55);
  };
}

/** A carved relief for the pediment: robed figures in low relief, stone on stone. */
const relief: Draw = (c, w, h) => {
  c.fillStyle = "#d2c5ab";
  c.fillRect(0, 0, w, h);
  const n = 13;
  for (let i = 0; i < n; i++) {
    const x = w * (0.08 + (0.84 * i) / (n - 1));
    const centre = 1 - Math.abs(i - (n - 1) / 2) / ((n - 1) / 2);
    const fh = h * (0.28 + centre * 0.6);
    const base = h * 0.97;
    const lit = "#ebe1cd", shade = "#b3a68b";
    c.fillStyle = shade;
    c.beginPath();
    c.ellipse(x + 3, base - fh * 0.45, fh * 0.16, fh * 0.45, (i - 6) * 0.04, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = lit;
    c.beginPath();
    c.ellipse(x, base - fh * 0.45, fh * 0.15, fh * 0.45, (i - 6) * 0.04, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.arc(x, base - fh * 0.95, fh * 0.09, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = shade;
    c.lineWidth = 2;
    for (let k = 0; k < 4; k++) {
      c.beginPath();
      c.moveTo(x - fh * 0.08 + k * fh * 0.05, base - fh * 0.75);
      c.lineTo(x - fh * 0.1 + k * fh * 0.06, base - fh * 0.05);
      c.stroke();
    }
  }
};

/** Bronze laurel wreath above a brass plaque with the statue's name. */
const plaque: Draw = (c, w, h) => {
  c.fillStyle = "#4b443e";
  c.fillRect(0, 0, w, h);
  c.fillStyle = "rgba(255,255,255,0.035)";
  for (let y = 0; y < h; y += h / 6) c.fillRect(0, y, w, 2);
  for (let x = 0; x < w; x += w / 4) c.fillRect(x, 0, 2, h);
  const cx = w / 2, cy = h * 0.42, r = h * 0.28;
  for (const s of [-1, 1]) {
    c.strokeStyle = "#c79a45";
    c.lineWidth = 6;
    c.beginPath();
    c.arc(cx, cy, r, s < 0 ? Math.PI * 0.55 : Math.PI * 0.45, s < 0 ? Math.PI * 1.35 : -Math.PI * 0.35, s > 0);
    c.stroke();
    for (let k = 0; k < 9; k++) {
      const a = s < 0 ? Math.PI * (0.6 + k * 0.085) : Math.PI * (0.4 - k * 0.085);
      const lx = cx + Math.cos(a) * r, ly = cy + Math.sin(a) * r;
      c.fillStyle = k % 2 ? "#e2b862" : "#b98a3c";
      for (const o of [-1, 1]) {
        c.beginPath();
        c.ellipse(lx + Math.cos(a + o * 1.2) * 14, ly + Math.sin(a + o * 1.2) * 14, 16, 6, a + o * 1.2, 0, Math.PI * 2);
        c.fill();
      }
    }
  }
  const pw = w * 0.62, ph = h * 0.17, py = h * 0.74;
  const g = c.createLinearGradient(0, py, 0, py + ph);
  g.addColorStop(0, "#f0cf7d");
  g.addColorStop(1, "#a97d32");
  c.fillStyle = g;
  c.fillRect(cx - pw / 2, py, pw, ph);
  c.strokeStyle = "#7a5a22";
  c.lineWidth = 3;
  c.strokeRect(cx - pw / 2 + 5, py + 5, pw - 10, ph - 10);
  c.fillStyle = "#3a2a10";
  c.textAlign = "center";
  c.textBaseline = "middle";
  let size = ph * 0.5;
  c.font = `700 ${size}px ${F_SERIF}`;
  while (c.measureText("ADMIN ANNOYANCE TERMINAL").width > pw * 0.9) c.font = `700 ${(size *= 0.95)}px ${F_SERIF}`;
  c.fillText("ADMIN ANNOYANCE TERMINAL", cx, py + ph * 0.54);
};

const clockFace: Draw = (c, w) => {
  const r = w / 2;
  c.fillStyle = "#1f2a24";
  c.fillRect(0, 0, w, w);
  c.fillStyle = "#c9a54e";
  c.beginPath();
  c.arc(r, r, r * 0.98, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#f4efe0";
  c.beginPath();
  c.arc(r, r, r * 0.86, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = "#2a2a2a";
  for (let k = 0; k < 60; k++) {
    const a = (k / 60) * Math.PI * 2;
    c.lineWidth = k % 5 ? 2 : 5;
    const r0 = k % 5 ? r * 0.8 : r * 0.74;
    c.beginPath();
    c.moveTo(r + Math.sin(a) * r0, r - Math.cos(a) * r0);
    c.lineTo(r + Math.sin(a) * r * 0.84, r - Math.cos(a) * r * 0.84);
    c.stroke();
  }
  const roman = ["XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
  c.fillStyle = "#1d1d1d";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = `600 ${r * 0.16}px ${F_SERIF}`;
  roman.forEach((t, k) => {
    const a = (k / 12) * Math.PI * 2;
    c.fillText(t, r + Math.sin(a) * r * 0.6, r - Math.cos(a) * r * 0.6);
  });
  // Gothic tracery in the centre.
  c.strokeStyle = "#b9a36b";
  c.lineWidth = 3;
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    c.beginPath();
    c.moveTo(r + Math.sin(a) * r * 0.1, r - Math.cos(a) * r * 0.1);
    c.lineTo(r + Math.sin(a) * r * 0.45, r - Math.cos(a) * r * 0.45);
    c.stroke();
  }
};

function chalkboard(title: string, lines: string[]): Draw {
  return (c, w, h) => {
    c.fillStyle = "#6b4a2e";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#232622";
    c.fillRect(w * 0.06, h * 0.05, w * 0.88, h * 0.9);
    c.fillStyle = "#f2efe6";
    c.textAlign = "center";
    c.font = `${h * 0.14}px ${F_CHALK}`;
    c.fillText(title, w / 2, h * 0.2);
    c.font = `${h * 0.065}px ${F_SANS}`;
    lines.forEach((l, i) => c.fillText(l, w / 2, h * (0.34 + i * 0.1)));
  };
}

function shopName(text: string, bg: string, fg: string, script = false): Draw {
  return (c, w, h) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.fillStyle = fg;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = script ? `italic 700 ${h * 0.62}px Georgia, serif` : `${h * 0.66}px ${F_CHALK}`;
    c.fillText(text, w / 2, h * 0.55);
  };
}

const telephone: Draw = (c, w, h) => {
  c.fillStyle = "#f6f4ee";
  c.fillRect(0, 0, w, h);
  c.fillStyle = "#151515";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = `600 ${h * 0.62}px ${F_SANS}`;
  c.fillText("TELEPHONE", w / 2, h * 0.55);
};

/* ============================================================ lamps */

/** A cast-iron street lamp: fluted post, scroll bracket and a hexagonal lantern towards (ox, oz). */
export function lanternLamp(x: number, z: number, ox: number, oz: number, iron: Part[], glow: Part[], h = 5.2) {
  const P = (g: THREE.BufferGeometry, c: string, dst = iron) => dst.push(tint(g, c));
  P(at(new THREE.CylinderGeometry(0.2, 0.26, 0.5, 8), x, 0.25, z), IRON);
  P(at(new THREE.CylinderGeometry(0.075, 0.11, h - 0.5, 8), x, 0.5 + (h - 0.5) / 2, z), IRON);
  P(at(new THREE.SphereGeometry(0.1, 8, 6), x, h + 0.05, z), IRON);
  for (let k = 0; k < 3; k++) P(at(new THREE.TorusGeometry(0.1, 0.02, 4, 10).rotateX(Math.PI / 2), x, 1.2 + k * 0.08, z), IRON);
  // Bracket arm with a scroll under it.
  const ang = Math.atan2(ox, oz);
  const arm = new THREE.BoxGeometry(0.06, 0.06, 1.15);
  arm.translate(0, 0, 0.575);
  arm.rotateY(ang);
  P(at(arm, x, h - 0.25, z), IRON);
  const scroll = new THREE.TorusGeometry(0.22, 0.022, 4, 14, Math.PI * 1.5);
  scroll.rotateY(Math.PI / 2);
  scroll.rotateY(ang);
  P(at(scroll, x + ox * 0.35, h - 0.5, z + oz * 0.35), IRON);
  const lx = x + ox * 1.05, lz = z + oz * 1.05, ly = h - 0.95;
  P(at(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 4), lx, h - 0.4, lz), IRON);
  P(at(new THREE.CylinderGeometry(0.05, 0.3, 0.2, 6), lx, ly + 0.42, lz), IRON); // cap
  P(at(new THREE.ConeGeometry(0.04, 0.16, 6), lx, ly + 0.6, lz), IRON);
  P(at(new THREE.CylinderGeometry(0.3, 0.2, 0.05, 6), lx, ly + 0.3, lz), IRON);
  P(at(new THREE.CylinderGeometry(0.2, 0.08, 0.14, 6), lx, ly - 0.3, lz), IRON);
  P(at(new THREE.SphereGeometry(0.04, 6, 4), lx, ly - 0.42, lz), IRON);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const bar = new THREE.BoxGeometry(0.025, 0.58, 0.025);
    bar.rotateX(0.17);
    bar.rotateY(a);
    P(at(bar, lx + Math.sin(a) * 0.25, ly, lz + Math.cos(a) * 0.25), IRON);
  }
  glow.push(tint(at(new THREE.CylinderGeometry(0.28, 0.19, 0.56, 6), lx, ly, lz), "#ffffff"));
}

/* ============================================================ heritage */

export interface HeritageBlocks {
  basilica: Rect;
  hall: Rect;
  rotunda: Rect;
  townhall: Rect;
  cafes: Rect;
  square: Rect;
  shops: Rect;
  showroom: Rect;
  park: Rect;
}

export class Heritage {
  group = new THREE.Group();
  meshes: THREE.Mesh[] = [];
  private S: Part[] = [];
  private M: Part[] = [];
  private G: Part[] = [];
  private W: Part[] = [];
  private P: Part[] = [];
  private I: Part[] = [];
  private L: Part[] = [];
  private lit: THREE.MeshStandardMaterial[] = [];
  private winMat = new THREE.MeshStandardMaterial({ color: "#26303a", roughness: 0.25, metalness: 0.4, emissive: "#ffc98a", emissiveIntensity: 0 });
  lampMat = new THREE.MeshBasicMaterial({ color: "#ffd690", toneMapped: false });
  private clocks: { hour: THREE.Object3D; minute: THREE.Object3D }[] = [];
  private jets: THREE.Mesh[] = [];
  private turntables: THREE.Object3D[] = [];
  private spot: THREE.SpotLight;
  private glassMat = new THREE.MeshPhysicalMaterial({ color: "#cfe6ee", roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });

  constructor(private B: MatBatch, r: HeritageBlocks) {
    this.basilica(r.basilica);
    this.hall(r.hall);
    this.rotunda(r.rotunda);
    this.townhall(r.townhall);
    this.terrace(r.cafes, [
      { name: "lumen café", board: chalkboard("COFFEE", ["espresso · flat white", "cold brew · chai", "croissants", "open 7 am"]), stripes: ["#1aa19a", "#f5efe0", "#ef7d2d", "#f5efe0"] },
      { name: "Crumb & Co.", board: chalkboard("BAKERY", ["sourdough", "cinnamon buns", "pain au choc", "fresh at 8"]), stripes: ["#c8231d", "#f5efe0"] },
      { name: "Page Turner", board: chalkboard("BOOKS", ["new arrivals", "poetry corner", "kids' shelf", "café inside"]), stripes: ["#2f6d4f", "#f5efe0"] },
    ]);
    this.terrace(r.shops, [
      { name: "Petal Room", board: chalkboard("FLOWERS", ["roses · lilies", "orchids", "bouquets", "same-day"]), stripes: ["#d9658f", "#f5efe0"] },
      { name: "Gelato Vivo", board: chalkboard("GELATO", ["pistachio", "mango", "dark choc", "sorbets"]), stripes: ["#f2c230", "#f5efe0", "#1aa19a", "#f5efe0"] },
      { name: "The Barber", board: chalkboard("BARBER", ["cut & beard", "hot towel shave", "walk-ins", "till 9 pm"]), stripes: ["#1f3b6e", "#f5efe0", "#c8231d", "#f5efe0"] },
    ]);
    this.square(r.square);
    this.showroom(r.showroom);
    this.statue(r.park);
    this.spot = new THREE.SpotLight("#ffe2b0", 0, 30, 0.45, 0.6, 1.2);
    const pc = { x: (r.park.x0 + r.park.x1) / 2, z: (r.park.z0 + r.park.z1) / 2 };
    this.spot.position.set(pc.x, 1.0, pc.z + 9);
    this.spot.target.position.set(pc.x, 8, pc.z);
    this.group.add(this.spot, this.spot.target);

    const add = (parts: Part[], mat: THREE.Material, solid = true) => {
      if (!parts.length) return;
      const m = new THREE.Mesh(mergeParts(parts), mat);
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
      if (solid) this.meshes.push(m);
    };
    add(this.S, vmat(0.85, 0.02));
    add(this.M, vmat(0.45, 0.4));
    add(this.G, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.95 }));
    add(this.W, this.winMat);
    add(this.P, vmat(0.55, 0.1));
    add(this.I, vmat(0.5, 0.6));
    add(this.L, this.lampMat, false);
  }

  /* ------------------------------------------------------------ helpers */

  private box(a: Part[], w: number, h: number, d: number, x: number, y: number, z: number, c: string, ry = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (ry) g.rotateY(ry);
    a.push(tint(at(g, x, y, z), c));
  }
  private cyl(a: Part[], rt: number, rb: number, h: number, x: number, y: number, z: number, c: string, seg = 16, open = false) {
    a.push(tint(at(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), x, y, z), c));
  }
  private lathe(a: Part[], pts: [number, number][], x: number, y: number, z: number, c: string, seg = 32, phi0 = 0, phiL = Math.PI * 2) {
    const g = new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg, phi0, phiL);
    a.push(tint(at(g, x, y, z), c));
  }
  /** Place a geometry built in a local frame (facing +z) at (x, z) turned by ry. */
  private put(a: Part[], g: THREE.BufferGeometry, c: string, x: number, y: number, z: number, ry: number) {
    g.rotateY(ry);
    a.push(tint(at(g, x, y, z), c));
  }
  private litMat(t: THREE.Texture | null, fallback: string, boost = 1) {
    const m = new THREE.MeshStandardMaterial({ map: t, color: t ? "#ffffff" : fallback, emissive: "#ffffff", emissiveMap: t, emissiveIntensity: 0, roughness: 0.7 });
    m.userData.boost = boost;
    this.lit.push(m);
    return m;
  }
  private plane(draw: Draw, tw: number, th: number, w: number, h: number, x: number, y: number, z: number, ry: number, fallback = STONE2, boost = 0.4) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.litMat(canvasTexture(tw, th, draw), fallback, boost));
    p.position.set(x, y, z);
    p.rotation.y = ry;
    this.group.add(p);
    return p;
  }
  private column(x: number, y0: number, z: number, h: number, r: number, c = STONE) {
    this.cyl(this.S, r * 1.35, r * 1.4, 0.3, x, y0 + 0.15, z, STONE2, 12);
    this.cyl(this.S, r * 0.88, r, h - 0.75, x, y0 + 0.3 + (h - 0.75) / 2, z, c, 14);
    this.cyl(this.S, r * 1.4, r * 0.95, 0.3, x, y0 + h - 0.3, z, STONE2, 12);
    this.box(this.S, r * 2.9, 0.16, r * 2.9, x, y0 + h - 0.07, z, STONE2);
  }
  private colonnade(cx: number, cz: number, y0: number, R: number, n: number, h: number, r: number) {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      this.column(cx + Math.cos(a) * R, y0, cz + Math.sin(a) * R, h, r);
    }
  }
  /** Ribbed dome: a lathe of a quarter-ellipse (or a pointed profile) with raised ribs. */
  private dome(cx: number, y: number, cz: number, r: number, h: number, c: string, ribs: number, ribC: string, ribArr = this.M, pointed = 0) {
    const pts: [number, number][] = [];
    for (let i = 0; i <= 18; i++) {
      const a = (i / 18) * (Math.PI / 2);
      const rr = r * Math.cos(a) * (1 - pointed * Math.sin(a) * 0.15);
      pts.push([Math.max(0.001, rr), h * Math.sin(a)]);
    }
    this.lathe(this.M, pts, cx, y, cz, c, 40);
    const rib = pts.map(([rr, hh]) => [rr * 1.018 + 0.03, hh + 0.02] as [number, number]);
    for (let k = 0; k < ribs; k++) this.lathe(ribArr, rib, cx, y, cz, ribC, 2, (k / ribs) * Math.PI * 2, 0.04);
  }
  private balustrade(cx: number, cz: number, y: number, R: number, c = STONE) {
    this.cyl(this.S, R, R, 0.16, cx, y + 0.95, cz, c, 48, true);
    this.cyl(this.S, R + 0.05, R + 0.05, 0.2, cx, y + 0.1, cz, c, 48, true);
    const n = Math.round((R * Math.PI * 2) / 0.45);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      this.cyl(this.S, 0.07, 0.1, 0.75, cx + Math.cos(a) * R, y + 0.55, cz + Math.sin(a) * R, c, 6);
    }
  }
  private straightBalustrade(x0: number, z0: number, x1: number, z1: number, y: number) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const ry = Math.atan2(x1 - x0, z1 - z0);
    this.put(this.S, new THREE.BoxGeometry(0.3, 0.16, len), STONE, (x0 + x1) / 2, y + 0.95, (z0 + z1) / 2, ry);
    this.put(this.S, new THREE.BoxGeometry(0.35, 0.18, len), STONE, (x0 + x1) / 2, y + 0.09, (z0 + z1) / 2, ry);
    for (let k = 0.2; k < len; k += 0.42) this.cyl(this.S, 0.07, 0.1, 0.75, x0 + ((x1 - x0) * k) / len, y + 0.55, z0 + ((z1 - z0) * k) / len, STONE, 6);
  }
  /** Round-headed window (dark glass, warm at night) in a stone surround, facing ry. */
  private archWindow(x: number, y: number, z: number, ry: number, w: number, h: number) {
    const rect = new THREE.BoxGeometry(w, h - w / 2, 0.12);
    rect.translate(0, (h - w / 2) / 2, 0.02);
    this.put(this.W, rect, "#fff", x, y, z, ry);
    const top = new THREE.CircleGeometry(w / 2, 14, 0, Math.PI);
    top.translate(0, h - w / 2, 0.085);
    this.put(this.W, top, "#fff", x, y, z, ry);
    const sur = new THREE.BoxGeometry(w + 0.36, h + 0.2, 0.08);
    sur.translate(0, (h + 0.2) / 2 - 0.1, -0.02);
    this.put(this.S, sur, STONE2, x, y, z, ry);
    for (const s of [-0.25, 0.25]) {
      const m = new THREE.BoxGeometry(0.04, h - w / 2, 0.05);
      m.translate(s * w, (h - w / 2) / 2, 0.09);
      this.put(this.S, m, STONE, x, y, z, ry);
    }
  }
  private pediment(x: number, y: number, z: number, w: number, h: number, d: number, ry: number, c = STONE) {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0);
    s.lineTo(w / 2, 0);
    s.lineTo(0, h);
    s.lineTo(-w / 2, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
    g.translate(0, 0, -d / 2);
    this.put(this.S, g, c, x, y, z, ry);
  }
  /** Lantern on top of a dome: a ring of little columns, a cap, a gilt ball and cross. */
  private lantern(cx: number, y: number, cz: number, r: number, cap: string) {
    this.cyl(this.S, r + 0.2, r + 0.3, 0.4, cx, y + 0.2, cz, STONE2, 16);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      this.cyl(this.S, 0.1, 0.12, 2.0, cx + Math.cos(a) * r, y + 1.4, cz + Math.sin(a) * r, STONE, 8);
    }
    this.cyl(this.W, r * 0.85, r * 0.85, 1.9, cx, y + 1.4, cz, "#fff", 12);
    this.cyl(this.S, r + 0.25, r + 0.25, 0.3, cx, y + 2.5, cz, STONE2, 16);
    this.dome(cx, y + 2.65, cz, r + 0.1, r * 0.9, cap, 8, GOLD, this.G);
    this.cyl(this.M, 0.08, 0.12, 0.8, cx, y + 2.65 + r * 0.9 + 0.4, cz, cap, 8);
    this.G.push(tint(at(new THREE.SphereGeometry(0.32, 14, 10), cx, y + 2.65 + r * 0.9 + 1.0, cz), GOLD));
    this.box(this.G, 0.1, 1.1, 0.1, cx, y + 2.65 + r * 0.9 + 1.8, cz, GOLD);
    this.box(this.G, 0.6, 0.1, 0.1, cx, y + 2.65 + r * 0.9 + 1.95, cz, GOLD);
  }
  private statuette(x: number, y: number, z: number, s = 1.7, c = "#ece6da") {
    const g = person(c);
    g.scale(s, s, s);
    this.S.push(tint(at(g, x, y, z), c));
    this.S.push(tint(at(new THREE.BoxGeometry(0.5, 0.25, 0.5), x, y - 0.1, z), STONE2));
  }

  /* ----------------------------------------------------------- basilica */

  private basilica(r: Rect) {
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2 - 1.5;
    const B = this.B;
    B.box("m_pavement", r.x1 - r.x0, 0.3, r.z1 - r.z0, cx, 0.1, (r.z0 + r.z1) / 2);
    // Cross-shaped body.
    const H = 13;
    this.box(this.S, 22, H, 16, cx, H / 2 + 0.25, cz, STONE);
    this.box(this.S, 12, H, 24, cx, H / 2 + 0.25, cz, STONE);
    for (const [w, d] of [[22.6, 16.6], [12.6, 24.6]]) {
      this.box(this.S, w, 0.7, d, cx, H + 0.6, cz, STONE2);
      this.box(this.S, w + 0.2, 0.5, d + 0.2, cx, 0.5, cz, STONE2);
      this.box(this.S, w, 0.25, d, cx, 6.2, cz, STONE2);
    }
    for (const s of [-1, 1]) for (const k of [-1, 0, 1]) {
      this.archWindow(cx + s * 11.02, 7.0, cz + k * 4.5, s * Math.PI / 2, 1.6, 4.0);
      this.archWindow(cx + s * 11.02, 1.4, cz + k * 4.5, s * Math.PI / 2, 1.3, 3.0);
    }
    // Rooftop balustrades on the transepts.
    for (const s of [-1, 1]) {
      this.straightBalustrade(cx + s * 11, cz - 8, cx + s * 11, cz + 8, H + 0.95);
      this.straightBalustrade(cx + s * 6, cz - 8, cx + s * 11, cz - 8, H + 0.95);
      this.straightBalustrade(cx + s * 6, cz + 8, cx + s * 11, cz + 8, H + 0.95);
    }
    this.straightBalustrade(cx - 6, cz - 12, cx + 6, cz - 12, H + 0.95);
    // Pilasters.
    for (const s of [-1, 1]) for (let k = -3; k <= 3; k++) this.box(this.S, 0.3, H, 0.6, cx + s * 11.1, H / 2 + 0.25, cz + k * 2.3, STONE2);
    // Twin bell towers on the front corners with little domes.
    const fz = cz + 12;
    for (const s of [-1, 1]) {
      const tx = cx + s * 8.2, tz = fz - 2;
      this.box(this.S, 4.6, 24, 4.6, tx, 12.25, tz, STONE);
      this.box(this.S, 5.0, 0.5, 5.0, tx, 13.6, tz, STONE2);
      this.box(this.S, 5.0, 0.6, 5.0, tx, 24.4, tz, STONE2);
      for (const ry of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        this.archWindow(tx + Math.sin(ry) * 2.32, 17.2, tz + Math.cos(ry) * 2.32, ry, 1.5, 4.6);
      }
      this.cyl(this.S, 1.9, 2.1, 1.6, tx, 25.5, tz, STONE, 16);
      this.dome(tx, 26.3, tz, 2.0, 2.6, LEAD, 8, LEAD);
      this.cyl(this.M, 0.25, 0.5, 1.4, tx, 29.4, tz, LEAD, 8);
      this.G.push(tint(at(new THREE.SphereGeometry(0.28, 12, 8), tx, 30.3, tz), GOLD));
      this.box(this.G, 0.08, 0.8, 0.08, tx, 30.9, tz, GOLD);
    }
    // Portico: four columns, pediment and inscription between the towers.
    for (let k = 0; k < 4; k++) this.column(cx - 4.2 + k * 2.8, 0.6, fz + 1.2, 9, 0.48);
    this.box(this.S, 12.2, 1.3, 2.8, cx, 10.2, fz + 0.4, STONE);
    this.pediment(cx, 10.85, fz + 0.4, 12.4, 2.8, 2.6, 0);
    this.plane(inscription("BASILICA OF NEW TOWN"), 1024, 96, 10.4, 0.98, cx, 10.2, fz + 1.81, 0);
    this.plane(relief, 1024, 256, 9.4, 2.0, cx, 11.85, fz + 1.72, 0);
    this.box(this.P, 2.6, 4.6, 0.2, cx, 2.9, fz - 0.95, "#4a2f1f");
    for (let k = 0; k < 4; k++) this.box(this.S, 13 - k * 0.4, 0.2, 1.2 - k * 0.2, cx, 0.35 + k * 0.2, fz + 2.4 + (3 - k) * 0.35, STONE2);
    // Drum with columns, windows, cornice, balustrade; ribbed lead dome; lantern.
    const dy = H + 1;
    this.cyl(this.S, 6.2, 6.4, 1.0, cx, dy, cz, STONE2, 32);
    this.cyl(this.S, 5.6, 5.6, 7.0, cx, dy + 4, cz, STONE, 32);
    this.colonnade(cx, cz, dy + 0.5, 6.1, 16, 6.6, 0.3);
    for (let k = 0; k < 8; k++) {
      const a = ((k + 0.5) / 8) * Math.PI * 2;
      this.archWindow(cx + Math.cos(a) * 5.62, dy + 1.5, cz + Math.sin(a) * 5.62, Math.PI / 2 - a, 1.4, 3.8);
    }
    this.cyl(this.S, 6.6, 6.6, 0.6, cx, dy + 7.4, cz, STONE2, 32);
    this.balustrade(cx, cz, dy + 7.7, 6.3);
    this.cyl(this.S, 5.5, 5.6, 1.4, cx, dy + 8.4, cz, STONE, 32);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      this.box(this.S, 0.5, 1.6, 0.5, cx + Math.cos(a) * 6.4, dy + 8.4, cz + Math.sin(a) * 6.4, STONE2);
      this.G.push(tint(at(new THREE.SphereGeometry(0.2, 8, 6), cx + Math.cos(a) * 6.4, dy + 9.4, cz + Math.sin(a) * 6.4), "#b9b3a6"));
    }
    this.dome(cx, dy + 9.1, cz, 5.6, 6.2, LEAD, 16, "#4e5955", this.M, 1);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const dx = cx + Math.cos(a) * 4.6, dz = cz + Math.sin(a) * 4.6;
      this.box(this.M, 0.9, 1.1, 0.9, dx, dy + 11.3, dz, LEAD, -a);
      this.box(this.W, 0.5, 0.6, 0.95, dx, dy + 11.3, dz, "#fff", -a);
    }
    this.lantern(cx, dy + 15.0, cz, 1.3, LEAD);
  }

  /* -------------------------------------------------------- hall of heroes */

  private hall(r: Rect) {
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2 - 3;
    this.B.box("m_pavement", r.x1 - r.x0, 0.3, r.z1 - r.z0, cx, 0.1, (r.z0 + r.z1) / 2);
    const H = 14;
    this.box(this.S, 24, H, 16, cx, H / 2 + 0.25, cz, STONE);
    this.box(this.S, 24.6, 1.0, 16.6, cx, H + 0.6, cz, STONE2);
    this.box(this.S, 24.4, 0.6, 16.4, cx, 0.55, cz, STONE2);
    for (const s of [-1, 1]) this.box(this.S, 24.2, 0.25, 0.3, cx, 7, cz + s * 8.05, STONE2);
    // Front portico: six columns, entablature with the inscription, a sculpted pediment.
    const fz = cz + 8;
    this.box(this.S, 24, 0.6, 7.2, cx, 0.5, fz + 3.6, STONE2);
    for (let k = 0; k < 5; k++) this.box(this.S, 24 - k * 0.2, 0.2, 1.0, cx, 0.12 + k * 0.18, fz + 7.6 + (4 - k) * 0.3, STONE2);
    for (let k = 0; k < 6; k++) {
      this.column(cx - 10 + k * 4, 0.8, fz + 6.2, 11.5, 0.62);
      if (k === 0 || k === 5) this.column(cx - 10 + k * 4, 0.8, fz + 2.4, 11.5, 0.62);
    }
    this.box(this.S, 23.6, 1.6, 7.4, cx, 13.1, fz + 3.7, STONE);
    this.box(this.S, 24.4, 0.4, 7.9, cx, 14.1, fz + 3.8, STONE2);
    this.pediment(cx, 14.3, fz + 3.8, 24.6, 4.4, 7.6, 0);
    this.plane(inscription("TO THE GREAT MINDS · THE GRATEFUL CITY"), 1536, 96, 21, 1.1, cx, 13.1, fz + 7.42, 0);
    this.plane(relief, 1024, 220, 17.6, 3.0, cx, 15.6, fz + 7.62, 0);
    for (let k = -1; k <= 1; k++) {
      this.box(this.P, 2.0, 4.8, 0.2, cx + k * 6, 3.4, fz + 0.12, k === 0 ? "#3b2a1c" : "#463424");
      this.plane(relief, 512, 256, 3.4, 1.6, cx + k * 6, 7.8, fz + 0.12, 0);
    }
    // Colonnaded drum, balustrade, attic, dome and lantern.
    const dy = H + 1.1;
    this.cyl(this.S, 6.8, 7.0, 1.4, cx, dy + 0.3, cz, STONE2, 36);
    this.cyl(this.S, 5.0, 5.0, 6.4, cx, dy + 4.0, cz, STONE, 32);
    this.colonnade(cx, cz, dy + 1.0, 6.1, 20, 6.0, 0.3);
    for (let k = 0; k < 10; k++) {
      const a = ((k + 0.5) / 10) * Math.PI * 2;
      this.archWindow(cx + Math.cos(a) * 5.02, dy + 2.0, cz + Math.sin(a) * 5.02, Math.PI / 2 - a, 1.1, 3.0);
    }
    this.cyl(this.S, 6.6, 6.6, 0.7, cx, dy + 7.3, cz, STONE2, 40);
    this.balustrade(cx, cz, dy + 7.65, 6.2);
    this.cyl(this.S, 4.9, 5.0, 2.6, cx, dy + 9.0, cz, STONE, 32);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      this.box(this.W, 0.6, 1.0, 0.1, cx + Math.cos(a) * 4.95, dy + 9.0, cz + Math.sin(a) * 4.95, "#fff", Math.PI / 2 - a);
    }
    this.dome(cx, dy + 10.3, cz, 5.0, 5.4, "#c9c2b4", 16, "#bdb5a6");
    this.lantern(cx, dy + 15.4, cz, 1.0, "#c9c2b4");
  }

  /* -------------------------------------------------------- marble rotunda */

  private rotunda(r: Rect) {
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2 - 1;
    this.B.box("m_pavement", r.x1 - r.x0, 0.3, r.z1 - r.z0, cx, 0.1, (r.z0 + r.z1) / 2);
    const R = 11;
    this.cyl(this.S, R + 0.4, R + 0.6, 0.8, cx, 0.6, cz, STONE2, 48);
    this.cyl(this.S, R, R, 12.5, cx, 7.2, cz, "#ddd4c4", 48);
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      this.column(cx + Math.cos(a) * (R + 0.15), 1.0, cz + Math.sin(a) * (R + 0.15), 12.0, 0.34);
      const wa = a + Math.PI / 16;
      this.archWindow(cx + Math.cos(wa) * (R + 0.02), 6.4, cz + Math.sin(wa) * (R + 0.02), Math.PI / 2 - wa, 1.5, 3.6);
      this.box(this.W, 1.2, 1.0, 0.1, cx + Math.cos(wa) * (R + 0.02), 2.6, cz + Math.sin(wa) * (R + 0.02), "#fff", Math.PI / 2 - wa);
    }
    this.cyl(this.S, R + 0.9, R + 0.9, 1.2, cx, 13.9, cz, STONE2, 48);
    this.balustrade(cx, cz, 14.5, R + 0.5);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      this.statuette(cx + Math.cos(a) * (R + 0.5), 15.85, cz + Math.sin(a) * (R + 0.5), 1.55);
    }
    // Drum, green copper dome with gilt ribs and oval dormers, lantern.
    this.cyl(this.S, R - 0.6, R - 0.4, 2.2, cx, 15.6, cz, "#ddd4c4", 48);
    this.dome(cx, 16.6, cz, R - 0.5, 9.0, COPPER, 20, GOLD, this.G);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + Math.PI / 2;
      const dx = cx + Math.cos(a) * (R - 2.0), dz = cz + Math.sin(a) * (R - 2.0);
      this.box(this.M, 1.6, 1.5, 1.2, dx, 19.2, dz, "#7a2b1e", Math.PI / 2 - a);
      const ring = new THREE.TorusGeometry(0.45, 0.08, 6, 18);
      this.put(this.G, ring, GOLD, dx + Math.cos(a) * 0.62, 19.3, dz + Math.sin(a) * 0.62, Math.PI / 2 - a);
      const ov = new THREE.CircleGeometry(0.42, 14);
      this.put(this.W, ov, "#fff", dx + Math.cos(a) * 0.63, 19.3, dz + Math.sin(a) * 0.63, Math.PI / 2 - a);
    }
    this.cyl(this.M, 2.2, 2.4, 1.0, cx, 25.4, cz, COPPER, 20);
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      this.cyl(this.M, 0.1, 0.12, 2.4, cx + Math.cos(a) * 1.9, 27.0, cz + Math.sin(a) * 1.9, COPPER, 6);
    }
    this.cyl(this.W, 1.6, 1.6, 2.3, cx, 27.0, cz, "#fff", 16);
    this.cyl(this.G, 2.25, 2.25, 0.25, cx, 28.3, cz, GOLD, 24);
    this.dome(cx, 28.4, cz, 2.2, 2.4, COPPER, 10, GOLD, this.G);
    this.cyl(this.M, 0.1, 0.18, 1.2, cx, 31.3, cz, COPPER, 8);
    this.G.push(tint(at(new THREE.SphereGeometry(0.3, 12, 8), cx, 32.0, cz), GOLD));
    this.box(this.G, 0.1, 1.2, 0.1, cx, 32.8, cz, GOLD);
    this.box(this.G, 0.62, 0.1, 0.1, cx, 32.95, cz, GOLD);
    // Entrance portico facing the avenue, with inscription tablets.
    const fz = cz + R + 1.4;
    for (let k = 0; k < 4; k++) this.column(cx - 3.3 + k * 2.2, 1.0, fz + 1.3, 8.5, 0.4);
    this.box(this.S, 8.4, 1.0, 3.4, cx, 9.9, fz, STONE);
    this.pediment(cx, 10.4, fz, 8.8, 2.0, 3.2, 0);
    this.plane(inscription("MARBLE ROTUNDA · CONCERT HALL", "#cfc5b3"), 1024, 96, 7.6, 0.72, cx, 9.9, fz + 1.72, 0);
    this.box(this.P, 2.0, 4.0, 0.2, cx, 2.9, fz - 1.25, "#3b2a1c");
    for (let k = 0; k < 4; k++) this.box(this.S, 9 - k * 0.3, 0.2, 1.0, cx, 0.35 + k * 0.2, fz + 3.6 - k * 0.3, STONE2);
  }

  /* ------------------------------------------------- town hall + clock */

  private townhall(r: Rect) {
    const B = this.B;
    B.box("m_pavement", r.x1 - r.x0, 0.3, r.z1 - r.z0, (r.x0 + r.x1) / 2, 0.1, (r.z0 + r.z1) / 2);
    const SAND = "#d9c49a", SAND2 = "#c4ad80", SLATE = "#4a4f55";
    // Gothic hall along the block, buttressed bays and a steep slate roof with pinnacles.
    const hx0 = r.x0 + 1, hx1 = r.x1 - 9, hz0 = r.z0 + 3, hz1 = r.z1 - 6;
    const hcx = (hx0 + hx1) / 2, hcz = (hz0 + hz1) / 2, hw = hx1 - hx0, hd = hz1 - hz0, H = 13;
    this.box(this.S, hw, H, hd, hcx, H / 2 + 0.25, hcz, SAND);
    this.box(this.S, hw + 0.4, 0.5, hd + 0.4, hcx, H + 0.25, hcz, SAND2);
    for (let x = hx0 + 1; x <= hx1 - 0.9; x += 2.1) {
      for (const s of [-1, 1]) {
        const z = s < 0 ? hz0 : hz1;
        this.box(this.S, 0.5, H + 1.4, 0.6, x, (H + 1.4) / 2 + 0.25, z + s * 0.3, SAND2);
        this.cyl(this.S, 0.0, 0.3, 1.6, x, H + 2.4, z + s * 0.3, SAND2, 4);
      }
      if (x + 1.05 < hx1) for (const s of [-1, 1]) {
        const z = s < 0 ? hz0 : hz1;
        for (const y of [1.6, 6.2]) this.archWindow(x + 1.05, y, z + s * 0.01, s < 0 ? Math.PI : 0, 0.9, 3.6);
      }
    }
    const roof = new THREE.Shape();
    roof.moveTo(-hd / 2 - 0.2, 0);
    roof.lineTo(hd / 2 + 0.2, 0);
    roof.lineTo(0, 5);
    roof.lineTo(-hd / 2 - 0.2, 0);
    const rg = new THREE.ExtrudeGeometry(roof, { depth: hw, bevelEnabled: false });
    rg.rotateY(Math.PI / 2);
    this.M.push(tint(at(rg, hx0, H + 0.5, hcz), SLATE));
    for (let x = hx0 + 2; x < hx1; x += 3) this.cyl(this.G, 0, 0.1, 1.2, x, H + 6.0, hcz, GOLD, 4);
    // The clock tower.
    const tx = r.x1 - 5, tz = r.z1 - 6.5, TW = 6.4;
    this.box(this.S, TW, 38, TW, tx, 19.25, tz, SAND);
    for (const s of [-1, 1]) for (const q of [-1, 1]) this.box(this.S, 0.6, 38, 0.6, tx + s * (TW / 2), 19.25, tz + q * (TW / 2), SAND2);
    for (const ry of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const nx = Math.sin(ry), nz = Math.cos(ry);
      for (let y = 3; y < 34; y += 4.2) for (const o of [-1.4, 0, 1.4]) {
        const ox = Math.cos(ry) * o, oz = -Math.sin(ry) * o;
        this.archWindow(tx + nx * (TW / 2 + 0.01) + ox, y, tz + nz * (TW / 2 + 0.01) + oz, ry, 0.7, 2.8);
      }
    }
    // Clock stage: wider, four faces, hands that follow the city's clock.
    const cy = 41.5;
    this.box(this.S, TW + 1.2, 7, TW + 1.2, tx, cy, tz, SAND);
    this.box(this.S, TW + 1.6, 0.6, TW + 1.6, tx, cy - 3.5, tz, SAND2);
    this.box(this.S, TW + 1.6, 0.6, TW + 1.6, tx, cy + 3.5, tz, SAND2);
    const faceTex = canvasTexture(512, 512, clockFace);
    for (const ry of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const nx = Math.sin(ry), nz = Math.cos(ry);
      const d = (TW + 1.2) / 2 + 0.03;
      const face = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 5.4), this.litMat(faceTex, "#f4efe0", 1.4));
      face.position.set(tx + nx * d, cy, tz + nz * d);
      face.rotation.y = ry;
      this.group.add(face);
      const hands = new THREE.Group();
      hands.position.set(tx + nx * (d + 0.06), cy, tz + nz * (d + 0.06));
      hands.rotation.y = ry;
      const handMat = new THREE.MeshStandardMaterial({ color: "#151515", roughness: 0.4, metalness: 0.5 });
      const hour = new THREE.Group(), minute = new THREE.Group();
      const hm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.25, 0.05).translate(0, 0.55, 0), handMat);
      const mm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.0, 0.05).translate(0, 0.9, 0.03), handMat);
      hour.add(hm);
      minute.add(mm);
      hands.add(hour, minute);
      this.group.add(hands);
      this.clocks.push({ hour, minute });
    }
    // Belfry, slate spire with gilded pinnacles.
    this.box(this.S, TW + 0.6, 4.5, TW + 0.6, tx, cy + 6.0, tz, SAND);
    for (const ry of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const nx = Math.sin(ry), nz = Math.cos(ry);
      for (const o of [-1.5, 0, 1.5]) this.archWindow(tx + nx * ((TW + 0.6) / 2 + 0.01) + Math.cos(ry) * o, cy + 4.2, tz + nz * ((TW + 0.6) / 2 + 0.01) - Math.sin(ry) * o, ry, 0.8, 3.2);
    }
    const spire = new THREE.ConeGeometry(4.9, 12, 4);
    spire.rotateY(Math.PI / 4);
    this.M.push(tint(at(spire, tx, cy + 14.2, tz), SLATE));
    for (const s of [-1, 1]) for (const q of [-1, 1]) {
      this.cyl(this.S, 0.35, 0.45, 2.4, tx + s * 3.3, cy + 9.4, tz + q * 3.3, SAND2, 6);
      this.cyl(this.G, 0, 0.32, 2.2, tx + s * 3.3, cy + 11.7, tz + q * 3.3, GOLD, 6);
    }
    this.cyl(this.G, 0.05, 0.2, 2.6, tx, cy + 21.4, tz, GOLD, 6);
    this.G.push(tint(at(new THREE.SphereGeometry(0.3, 10, 8), tx, cy + 20.4, tz), GOLD));
    // Name over the hall's door.
    this.plane(inscription("NEW TOWN HALL", "#d9c49a"), 768, 96, 8, 1.0, hcx, 11.6, hz1 + 0.62, 0);
    this.box(this.P, 2.4, 4.2, 0.2, hcx, 2.4, hz1 + 0.05, "#3b2a1c");
    // Lantern lamps and a red phone box in front, like a London street corner.
    for (const x of [hx0 + 3, hcx, hx1 - 2]) lanternLamp(x, r.z1 - 2, 0, -1, this.I, this.L, 4.2);
    this.phoneBox(tx - 4.5, r.z1 - 2.2, 0);
  }

  /* ---------------------------------------------------- phone boxes */

  private phoneBox(x: number, z: number, ry: number) {
    const parts: [THREE.BufferGeometry, string][] = [];
    const B = (w: number, h: number, d: number, px: number, py: number, pz: number, c: string) => parts.push([new THREE.BoxGeometry(w, h, d).translate(px, py, pz), c]);
    B(1.05, 0.12, 1.05, 0, 0.06, 0, "#9a1812");
    B(0.92, 2.3, 0.92, 0, 1.27, 0, RED);
    for (const [cx, cz] of [[-0.46, -0.46], [0.46, -0.46], [-0.46, 0.46], [0.46, 0.46]]) B(0.12, 2.45, 0.12, cx, 1.3, cz, RED);
    B(1.04, 0.16, 1.04, 0, 2.5, 0, RED);
    const dome = new THREE.SphereGeometry(0.55, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    dome.scale(1, 0.4, 1);
    parts.push([dome.translate(0, 2.58, 0), RED]);
    // Glazed sides: pale glass with red glazing bars.
    for (const ary of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
      const panel: [THREE.BufferGeometry, string][] = [];
      panel.push([new THREE.BoxGeometry(0.7, 1.55, 0.02).translate(0, 1.25, 0.47), "#d6e0e4"]);
      for (const u of [-0.12, 0.12]) panel.push([new THREE.BoxGeometry(0.035, 1.55, 0.04).translate(u, 1.25, 0.475), RED]);
      for (let k = 0; k < 7; k++) panel.push([new THREE.BoxGeometry(0.7, 0.035, 0.04).translate(0, 0.5 + k * 0.25, 0.475), RED]);
      for (const [g, c] of panel) parts.push([g.rotateY(ary), c]);
    }
    for (const [g, c] of parts) this.put(this.P, g, c, x, 0.25, z, ry);
    const t = canvasTexture(256, 40, telephone);
    for (const ary of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
      const a = ary + ry;
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.12), this.litMat(t, "#f6f4ee", 1.2));
      p.position.set(x + Math.sin(a) * 0.475, 0.25 + 2.27, z + Math.cos(a) * 0.475);
      p.rotation.y = a;
      this.group.add(p);
    }
  }

  /* ------------------------------------------------------ café terraces */

  /**
   * A two-storey terrace facing the street (-x), three shopfronts in the
   * style of a corner café: striped scalloped awning, red arched window and
   * door with fan lights, a wall lantern, a chalkboard, plants and a bicycle.
   */
  private terrace(r: Rect, shops: { name: string; board: Draw; stripes: string[] }[]) {
    const B = this.B;
    B.box("m_pavement", r.x1 - r.x0, 0.3, r.z1 - r.z0, (r.x0 + r.x1) / 2, 0.1, (r.z0 + r.z1) / 2);
    const fx = r.x0 + 5, bx1 = r.x1 - 0.5, bz0 = r.z0 + 1, bz1 = r.z1 - 1;
    const len = bz1 - bz0, bw = bx1 - fx, H = 9;
    const CREAM = "#ece4d2", WALL2 = "#d7cbb3";
    this.box(this.S, bw, H, len, (fx + bx1) / 2, H / 2 + 0.25, (bz0 + bz1) / 2, CREAM);
    this.box(this.S, bw + 0.3, 0.4, len + 0.3, (fx + bx1) / 2, H + 0.45, (bz0 + bz1) / 2, WALL2);
    this.box(this.S, 0.08, 1.0, len, fx - 0.02, 0.75, (bz0 + bz1) / 2, "#c8bea9"); // plinth
    // Weathered patches on the render.
    for (let k = 0; k < 14; k++) this.box(this.S, 0.02, 0.3 + Math.random() * 0.8, 0.4 + Math.random() * 1.2, fx - 0.015, 1 + Math.random() * 7, bz0 + 1 + Math.random() * (len - 2), Math.random() > 0.5 ? "#d9cdb5" : "#f3eee2");
    const ry = -Math.PI / 2; // facing the street (-x)
    const n = shops.length, seg = len / n;
    shops.forEach((s, i) => {
      const zc = bz0 + seg * (i + 0.5);
      // Local frame: u along the facade (towards -z when facing -x), v outwards.
      const L = (u: number, v: number): [number, number] => [fx - v, zc + u];
      const add = (arr: Part[], g: THREE.BufferGeometry, c: string, u: number, y: number, v: number) => {
        const [x, z] = L(u, v);
        this.put(arr, g, c, x, y, z, ry);
      };
      // Arched window (shutter open) and arched door.
      for (const [u, w, h, door] of [[-1.3, 1.6, 2.4, false], [1.4, 1.3, 2.8, true]] as [number, number, number, boolean][]) {
        const y0 = door ? 0.25 : 1.0;
        const rect = new THREE.BoxGeometry(w, h, 0.08);
        add(this.W, rect, "#fff", u, y0 + h / 2, 0.02);
        for (const s2 of [-1, 1]) add(this.P, new THREE.BoxGeometry(0.12, h, 0.14), RED, u + s2 * (w / 2 + 0.06), y0 + h / 2, 0.05);
        add(this.P, new THREE.BoxGeometry(w + 0.24, 0.14, 0.14), RED, u, y0 + h + 0.05, 0.05);
        if (!door) add(this.P, new THREE.BoxGeometry(w + 0.4, 0.1, 0.3), RED, u, y0 - 0.05, 0.12);
        const arch = new THREE.TorusGeometry(w / 2 + 0.06, 0.07, 6, 18, Math.PI);
        add(this.P, arch, RED, u, y0 + h + 0.1, 0.05);
        const fan = new THREE.CircleGeometry(w / 2, 14, 0, Math.PI);
        add(this.W, fan, "#fff", u, y0 + h + 0.1, 0.03);
        for (const a of [Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4]) {
          const bar = new THREE.BoxGeometry(0.04, w / 2, 0.05);
          bar.translate(0, w / 4, 0);
          bar.rotateZ(a - Math.PI / 2);
          add(this.P, bar, RED, u, y0 + h + 0.1, 0.06);
        }
        // Glazing bars.
        add(this.P, new THREE.BoxGeometry(0.05, h, 0.06), RED, u, y0 + h / 2, 0.06);
        for (let k = 1; k < 4; k++) add(this.P, new THREE.BoxGeometry(w, 0.05, 0.06), RED, u, y0 + (h * k) / 4, 0.06);
        if (door) add(this.P, new THREE.BoxGeometry(w - 0.1, h * 0.42, 0.07), RED, u, y0 + h * 0.21, 0.07);
        else {
          // Open shutter hinged on the right.
          const sh = new THREE.BoxGeometry(w / 2, h, 0.06);
          sh.translate(w / 4, 0, 0);
          sh.rotateY(-1.1);
          add(this.P, sh, RED, u + w / 2 + 0.1, y0 + h / 2, 0.1);
          add(this.P, new THREE.CylinderGeometry(0.17, 0.13, 0.28, 10), "#c8562a", u - 0.4, y0 + 0.14, 0.25);
          add(this.S, new THREE.SphereGeometry(0.26, 8, 6), "#4f8f43", u - 0.4, y0 + 0.45, 0.25);
        }
      }
      // Wall lantern between them.
      const [lx, lz] = L(0.05, 0.3);
      add(this.I, new THREE.BoxGeometry(0.05, 0.05, 0.3), IRON, 0.05, 2.75, 0.15);
      this.I.push(tint(at(new THREE.CylinderGeometry(0.04, 0.16, 0.12, 6), lx, 2.82, lz), IRON));
      this.L.push(tint(at(new THREE.CylinderGeometry(0.15, 0.11, 0.3, 6), lx, 2.6, lz), "#fff"));
      this.I.push(tint(at(new THREE.CylinderGeometry(0.11, 0.05, 0.08, 6), lx, 2.42, lz), IRON));
      // Chalkboard on the wall.
      const [cbx, cbz] = L(0.05, 0.05);
      this.plane(s.board, 256, 384, 0.7, 1.05, cbx, 1.55, cbz, ry, "#232622", 0.25);
      // Scalloped striped awning across the shop.
      const aw = seg - 0.6, stripes = Math.round(aw / 0.35);
      for (let k = 0; k < stripes; k++) {
        const u = -aw / 2 + (k + 0.5) * (aw / stripes);
        const st = new THREE.BoxGeometry(aw / stripes + 0.005, 0.05, 1.5);
        st.rotateX(0.32);
        add(this.P, st, s.stripes[k % s.stripes.length], u, 3.75, 0.72);
        const sc = new THREE.CircleGeometry(aw / stripes / 2, 8, Math.PI, Math.PI);
        add(this.P, sc, s.stripes[k % s.stripes.length], u, 3.48, 1.44);
      }
      // Shop name above the awning, an air-conditioner, upstairs windows with shutters and window boxes.
      const [nx, nz] = L(0, 0.04);
      this.plane(shopName(s.name, "#f3eee2", "#2b2b2b", true), 512, 96, 3.4, 0.64, nx, 4.55, nz, ry, "#f3eee2", 0.8);
      add(this.P, new THREE.BoxGeometry(0.8, 0.55, 0.3), "#cbbd9f", -seg / 2 + 0.9, 4.6, 0.16);
      add(this.P, new THREE.CylinderGeometry(0.2, 0.2, 0.04, 14).rotateX(Math.PI / 2), "#3a3a3a", -seg / 2 + 0.9, 4.6, 0.32);
      for (const u of [-1.5, 1.5]) {
        add(this.W, new THREE.BoxGeometry(1.0, 1.6, 0.06), "#fff", u, 6.6, 0.02);
        for (const s2 of [-1, 1]) add(this.P, new THREE.BoxGeometry(0.5, 1.6, 0.05), "#2f6d4f", u + s2 * 0.78, 6.6, 0.05);
        add(this.P, new THREE.BoxGeometry(1.1, 0.25, 0.3), "#8b5a2b", u, 5.7, 0.18);
        for (let k = 0; k < 4; k++) add(this.S, new THREE.SphereGeometry(0.13, 6, 4), k % 2 ? "#e24a7a" : "#4f8f43", u - 0.4 + k * 0.27, 5.92, 0.2);
      }
      // A teal step-through bicycle with a basket leaning by the window, and potted plants by the door.
      if (i % 2 === 0) {
        const bike: [THREE.BufferGeometry, string][] = [];
        for (const bu of [-0.55, 0.55]) bike.push([new THREE.TorusGeometry(0.34, 0.03, 6, 20).translate(bu, 0.36, 0), "#222"]);
        bike.push([new THREE.BoxGeometry(1.0, 0.07, 0.07).rotateZ(-0.5).translate(-0.05, 0.6, 0), "#1aa19a"]);
        bike.push([new THREE.BoxGeometry(0.07, 0.6, 0.07).rotateZ(0.2).translate(0.15, 0.7, 0), "#1aa19a"]);
        bike.push([new THREE.BoxGeometry(0.3, 0.07, 0.14).translate(0.2, 1.0, 0), "#9a4a2a"]);
        bike.push([new THREE.BoxGeometry(0.05, 0.55, 0.05).rotateZ(-0.25).translate(-0.48, 0.85, 0), "#1aa19a"]);
        bike.push([new THREE.BoxGeometry(0.08, 0.05, 0.55).translate(-0.55, 1.12, 0), "#333"]);
        bike.push([new THREE.BoxGeometry(0.3, 0.22, 0.32).translate(-0.72, 1.0, 0), "#9a7046"]);
        for (const [g, c] of bike) {
          g.rotateZ(0.05);
          add(this.P, g, c, -2.8, 0.25, 0.25);
        }
      }
      for (const u of [2.4, 0.4]) {
        add(this.P, new THREE.CylinderGeometry(0.22, 0.17, 0.4, 10), "#c8562a", u, 0.45, 0.35);
        add(this.S, new THREE.SphereGeometry(0.34, 8, 6), "#3f7d3a", u, 0.95, 0.35);
      }
      // Pavement café tables in front.
      for (const u of [-1.6, 1.0]) {
        const [tx2, tz2] = L(u, 2.6);
        this.cyl(this.I, 0.04, 0.04, 0.72, tx2, 0.61, tz2, IRON, 6);
        this.cyl(this.P, 0.38, 0.38, 0.04, tx2, 0.98, tz2, "#f1ede4", 16);
        for (const o of [-0.65, 0.65]) {
          this.box(this.I, 0.4, 0.05, 0.4, tx2 + o, 0.7, tz2, IRON);
          this.box(this.I, 0.05, 0.45, 0.4, tx2 + o + (o > 0 ? 0.2 : -0.2), 0.95, tz2, IRON);
        }
      }
    });
    // A pair of people at a table.
    const pz = bz0 + seg * 0.5;
    for (const [dx, dz, c] of [[-2.6, -1.0, "#e24a3b"], [-2.6, 0.4, "#2f5f9e"]] as [number, number, string][]) {
      const g = person(c);
      g.scale(1.45, 1.45, 1.45);
      this.P.push(at(g, fx + dx, 0.25, pz + dz));
    }
  }

  /* ---------------------------------------------------------- square */

  private square(r: Rect) {
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    this.B.box("m_pavement", r.x1 - r.x0, 0.3, r.z1 - r.z0, cx, 0.1, cz);
    // Paving rings and a small fountain bowl.
    for (const [rad, c] of [[7, "#bdb3a2"], [6.6, "#d6cdbd"], [3.2, "#bdb3a2"], [2.9, "#d6cdbd"]] as [number, string][]) this.cyl(this.S, rad, rad, 0.04, cx, 0.27 + (7 - rad) * 0.001, cz, c, 40);
    this.cyl(this.S, 1.8, 2.0, 0.7, cx, 0.6, cz, STONE2, 24);
    this.cyl(this.S, 0.3, 0.45, 1.6, cx, 1.2, cz, STONE, 12);
    this.cyl(this.S, 0.9, 0.3, 0.3, cx, 2.1, cz, STONE, 16);
    const water = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.65, 0.06, 24), new THREE.MeshStandardMaterial({ color: "#5fa9c4", roughness: 0.08, metalness: 0.2 }));
    water.position.set(cx, 0.92, cz);
    this.group.add(water);
    // Red phone boxes in a row, lantern lamps round the square, benches and planters.
    for (let k = 0; k < 3; k++) this.phoneBox(r.x0 + 1.4, r.z1 - 3 - k * 1.3, -Math.PI / 2);
    for (const [dx, dz] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) lanternLamp(cx + dx, cz + dz, -Math.sign(dx) * 0.7, -Math.sign(dz) * 0.7, this.I, this.L, 4.4);
    for (const [dx, dz, ry] of [[0, -5, 0], [0, 5, Math.PI], [5, 0, -Math.PI / 2]] as [number, number, number][]) {
      const g = [
        tint(at(new THREE.BoxGeometry(1.8, 0.08, 0.45), 0, 0.45, 0), "#6a4a30"),
        tint(at(new THREE.BoxGeometry(1.8, 0.4, 0.06), 0, 0.72, -0.22), "#6a4a30"),
        tint(at(new THREE.BoxGeometry(0.08, 0.45, 0.45), -0.8, 0.22, 0), IRON),
        tint(at(new THREE.BoxGeometry(0.08, 0.45, 0.45), 0.8, 0.22, 0), IRON),
      ];
      this.put(this.I, mergeParts(g), "#fff", cx + dx, 0.25, cz + dz, ry);
    }
    for (const [dx, dz] of [[-8, -12], [8, -12], [-8, 12], [8, 12]]) {
      this.cyl(this.S, 0.7, 0.55, 0.8, cx + dx, 0.65, cz + dz, STONE2, 10);
      this.S.push(tint(at(new THREE.SphereGeometry(0.75, 8, 6), cx + dx, 1.35, cz + dz), "#3f7d3a"));
      for (let k = 0; k < 6; k++) this.S.push(tint(at(new THREE.SphereGeometry(0.14, 5, 4), cx + dx + Math.cos(k) * 0.6, 1.6, cz + dz + Math.sin(k) * 0.6), k % 2 ? "#e24a3b" : "#f2c230"));
    }
    // Flower kiosk.
    this.box(this.P, 2.4, 2.2, 1.6, r.x1 - 2.5, 1.35, r.z0 + 3, "#2f6d4f");
    this.box(this.P, 2.8, 0.15, 2.2, r.x1 - 2.5, 2.55, r.z0 + 3, "#f5efe0");
    for (let k = 0; k < 8; k++) this.S.push(tint(at(new THREE.SphereGeometry(0.16, 5, 4), r.x1 - 3.5 + (k % 4) * 0.6, 1.0 + Math.floor(k / 4) * 0.35, r.z0 + 3.9), ["#e24a7a", "#f2c230", "#ffffff", "#b388d9"][k % 4]));
    for (const [dx, dz, c] of [[-3, 2, "#2f5f9e"], [2.5, -3.5, "#e24a3b"], [4, 3, "#7d4fa3"]] as [number, number, string][]) {
      const g = person(c);
      g.scale(1.55, 1.55, 1.55);
      this.P.push(at(g, cx + dx, 0.25, cz + dz));
    }
  }

  /* -------------------------------------------------------- showroom */

  private showroom(r: Rect) {
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    this.B.box("m_pavement", r.x1 - r.x0, 0.3, r.z1 - r.z0, cx, 0.1, cz);
    const x0 = r.x0 + 2, x1 = r.x1 - 1, z0 = r.z0 + 2, z1 = r.z1 - 2, H = 6;
    this.box(this.S, x1 - x0, 0.15, z1 - z0, (x0 + x1) / 2, 0.32, cz, "#e9eaec");
    this.box(this.I, x1 - x0 + 0.6, 0.6, z1 - z0 + 0.6, (x0 + x1) / 2, H + 0.3, cz, "#e9eaec");
    for (const x of [x0, x1]) for (const z of [z0, z1]) this.box(this.I, 0.25, H, 0.25, x, H / 2 + 0.3, z, "#2a2d31");
    const glass = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, H - 0.1, z1 - z0), this.glassMat);
    glass.position.set((x0 + x1) / 2, H / 2 + 0.3, cz);
    glass.renderOrder = 2;
    this.group.add(glass);
    this.plane(shopName("VELOCE MOTORS", "#121417", "#f2f2f2"), 1024, 128, 9, 1.1, x0 - 0.35, H + 0.3, cz, -Math.PI / 2, "#121417", 1.6);
    // Two coupés on slowly turning plinths.
    for (const [k, paint, rim] of [[0, "#b9bcc0", "#b08a52"], [1, "#f26a12", "#2a2a2c"]] as [number, string, string][]) {
      const tt = new THREE.Group();
      tt.position.set((x0 + x1) / 2, 0.4, z0 + (z1 - z0) * (0.28 + k * 0.44));
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.0, 0.14, 40), new THREE.MeshStandardMaterial({ color: "#2a2d31", roughness: 0.3, metalness: 0.6 }));
      const car = supercar(paint, rim);
      car.group.position.y = 0.07;
      tt.add(plinth, car.group);
      this.group.add(tt);
      this.turntables.push(tt);
    }
  }

  /* --------------------------------------------------------- statue */

  /** The bronze statue on a granite pedestal at the heart of Central Park, ringed by fountains. */
  private statue(r: Rect) {
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    // Three circular granite steps and a fountain ring.
    for (let k = 0; k < 3; k++) this.cyl(this.S, 6.4 - k * 0.7, 6.5 - k * 0.7, 0.24, cx, 0.34 + k * 0.24, cz, k % 2 ? "#6a625a" : GRANITE, 48);
    const topY = 0.22 + 3 * 0.24;
    this.cyl(this.S, 4.6, 4.6, 0.5, cx, topY + 0.25, cz, "#6a625a", 40, true);
    this.cyl(this.S, 4.75, 4.75, 0.1, cx, topY + 0.5, cz, "#7a7168", 40, true);
    const water = new THREE.Mesh(new THREE.RingGeometry(2.1, 4.55, 40), new THREE.MeshStandardMaterial({ color: "#5aa6c2", roughness: 0.06, metalness: 0.25 }));
    water.rotation.x = -Math.PI / 2;
    water.position.set(cx, topY + 0.35, cz);
    this.group.add(water);
    const jetMat = new THREE.MeshStandardMaterial({ color: "#eef8fb", transparent: true, opacity: 0.6, depthWrite: false, roughness: 0.2 });
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      const big = k % 2 === 0;
      const j = new THREE.Mesh(new THREE.ConeGeometry(big ? 0.22 : 0.12, big ? 2.4 : 1.0, 10, 1, true), jetMat);
      j.position.set(cx + Math.cos(a) * 3.4, topY + 0.35 + (big ? 1.2 : 0.5), cz + Math.sin(a) * 3.4);
      j.userData.h = big ? 2.4 : 1.0;
      this.group.add(j);
      this.jets.push(j);
    }
    // Granite pedestal: plinth, die with the laurel plaque on all four sides, cornice.
    const py = topY;
    this.box(this.S, 3.8, 0.7, 3.8, cx, py + 0.35, cz, GRANITE);
    this.box(this.S, 3.3, 0.3, 3.3, cx, py + 0.85, cz, "#6a625a");
    this.box(this.S, 3.0, 3.2, 3.0, cx, py + 2.6, cz, "#4f4842");
    this.box(this.S, 3.5, 0.35, 3.5, cx, py + 4.35, cz, "#6a625a");
    this.box(this.S, 3.2, 0.2, 3.2, cx, py + 4.6, cz, GRANITE);
    const tex = canvasTexture(1024, 1024, plaque);
    for (const ry of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.9), this.litMat(tex, "#4b443e", 0.6));
      p.position.set(cx + Math.sin(ry) * 1.51, py + 2.6, cz + Math.cos(ry) * 1.51);
      p.rotation.y = ry;
      this.group.add(p);
    }
    // The figure: the visitor's own rig, cast in bronze, standing tall with hands in pockets.
    const bronze = new THREE.MeshStandardMaterial({ color: "#8c6a3f", roughness: 0.38, metalness: 0.85 });
    const fig = new Avatar({ material: bronze });
    fig.hold("pockets");
    fig.root.scale.setScalar(3.4);
    fig.root.position.set(cx, py + 4.7, cz);
    this.group.add(fig.root);
    // Lamp posts round the plaza.
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      lanternLamp(cx + Math.cos(a) * 8, cz + Math.sin(a) * 8, -Math.cos(a) * 0.6, -Math.sin(a) * 0.6, this.I, this.L, 4.2);
    }
  }

  update(t: number, night: number, hour: number) {
    this.winMat.emissiveIntensity = night * 0.75;
    this.lampMat.color.setScalar(0.3 + night * 2.4);
    for (const m of this.lit) m.emissiveIntensity = m.emissiveMap ? (0.05 + night * 0.6) * (m.userData.boost ?? 1) : 0;
    const h = ((hour % 12) + 12) % 12;
    for (const c of this.clocks) {
      c.hour.rotation.z = -(h / 12) * Math.PI * 2;
      c.minute.rotation.z = -((hour % 1) * Math.PI * 2);
    }
    this.jets.forEach((j, i) => {
      j.scale.y = 0.85 + Math.sin(t * 2.6 + i) * 0.15;
      j.rotation.x = Math.PI;
    });
    for (const tt of this.turntables) tt.rotation.y = t * 0.25;
    this.spot.intensity = night * 60;
  }
}
