/**
 * New Town's heritage quarter, east of the original grid: the New Town Museum
 * (one giant domed monument with a west triumphal gate facing the school
 * side), a Swiss old-town corner (chalet restaurant, Bern-style arcaded
 * townhouses, column fountain), café terraces with striped awnings, a lantern
 * square with red telephone booths and a sports-car showroom. East of that,
 * the VARWIX office campus with its car park, Grabito HQ and the Ideociety
 * residential society. Also the bronze statue at the heart of Central Park
 * ("Admin Annoyance Terminal") and the district's cast-iron lantern lamps.
 */
import * as THREE from "three";
import { Avatar } from "./avatar3d";
import type { MatBatch, Rect } from "./amenities3d";
import { at, canvasTexture, person, tint, type Part, vmat } from "./parts";
import { supercar } from "./supercar";
import { buildVehicle, mergeParts } from "./vehicles";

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
  museum: Rect;
  swiss: Rect;
  varwix: Rect;
  grabito: Rect;
  ideoTowers: Rect;
  ideoClub: Rect;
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
  private movers: { obj: THREE.Object3D; path: [number, number][]; s: number; speed: number; lens?: number[]; total?: number; d?: number }[] = [];
  private lastT = -1;
  private spot: THREE.SpotLight;
  private glassMat = new THREE.MeshPhysicalMaterial({ color: "#cfe6ee", roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });

  constructor(private B: MatBatch, r: HeritageBlocks) {
    this.museum(r.museum);
    this.swiss(r.swiss);
    this.varwix(r.varwix);
    this.grabito(r.grabito);
    this.ideoTowers(r.ideoTowers);
    this.ideoClub(r.ideoClub);
    this.terrace(r.cafes, [
      { name: "VARWIX Café", board: chalkboard("COFFEE", ["espresso · flat white", "cold brew · chai", "croissants", "open 7 am"]), stripes: ["#1aa19a", "#f5efe0", "#ef7d2d", "#f5efe0"] },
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
    this.spot = new THREE.SpotLight("#ffe2b0", 0, 40, 0.5, 0.6, 1.2);
    const pc = { x: (r.park.x0 + r.park.x1) / 2, z: (r.park.z0 + r.park.z1) / 2 };
    this.spot.position.set(pc.x, 1.2, pc.z + 11);
    this.spot.target.position.set(pc.x, 10, pc.z);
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
  /** A sign board: the picture on a dark backing slab with two legs, facing along ry. */
  private board(draw: Draw, tw: number, th: number, x: number, y: number, z: number, w: number, ry: number, _legs: null = null, bg = "#123d2b", boost = 1.4) {
    const h = (w * th) / tw, nx = Math.sin(ry), nz = Math.cos(ry);
    this.box(this.I, w + 0.3, h + 0.3, 0.14, x, y, z, "#1d1f22", ry);
    for (const s of [-0.35, 0.35]) this.box(this.I, 0.16, y - h / 2, 0.16, x + Math.cos(ry) * s * w, (y - h / 2) / 2, z - Math.sin(ry) * s * w, "#1d1f22");
    this.plane(draw, tw, th, w, h, x + nx * 0.09, y, z + nz * 0.09, ry, bg, boost);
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

  /* --------------------------------------------------- New Town Museum */

  /**
   * One giant monument where the basilica, the hall and the rotunda used to be:
   * a long colonnaded museum with a Panthéon-style portico and pediment, twin
   * bell towers, a great ribbed central dome on a ring of columns, two green
   * copper domes over the galleries and a rounded apse at the back.
   */
  private museum(r: Rect) {
    // The body sits 2 m east of the block's centre to leave room for the west gate.
    const cx = (r.x0 + r.x1) / 2 + 2, GZ = -122;
    this.B.box("m_pavement", r.x1 - r.x0, 0.3, r.z1 - r.z0, (r.x0 + r.x1) / 2, 0.1, (r.z0 + r.z1) / 2);
    const H = 16, W = 24;
    const fz = r.z1 - 9, bz = r.z0 + 9, L = fz - bz, mz = (fz + bz) / 2;
    // Long body with two storeys of arched windows, pilasters and a rooftop balustrade with statues.
    this.box(this.S, W, H, L, cx, H / 2 + 0.25, mz, STONE);
    this.box(this.S, W + 0.8, 0.9, L + 0.8, cx, 0.6, mz, STONE2);
    this.box(this.S, W + 0.8, 1.0, L + 0.8, cx, H + 0.6, mz, STONE2);
    this.box(this.S, W + 0.4, 0.3, L + 0.4, cx, 7.8, mz, STONE2);
    for (const s of [-1, 1]) {
      for (let z = bz + 3; z <= fz - 3; z += 4.5) {
        const door = s < 0 && Math.abs(z - GZ) < 3.6;
        if (!(s < 0 && Math.abs(z - 2.25 - GZ) < 3)) this.box(this.S, 0.35, H, 0.7, cx + s * (W / 2 + 0.1), H / 2 + 0.25, z - 2.25, STONE2);
        if (!door) this.archWindow(cx + s * (W / 2 + 0.02), 1.6, z, s * Math.PI / 2, 1.5, 4.2);
        this.archWindow(cx + s * (W / 2 + 0.02), 9.0, z, s * Math.PI / 2, 1.6, 4.8);
      }
      this.straightBalustrade(cx + s * (W / 2 + 0.2), bz, cx + s * (W / 2 + 0.2), fz, H + 1.1);
      for (let z = bz + 6; z < fz - 4; z += 9) this.statuette(cx + s * (W / 2 + 0.2), H + 1.35, z, 1.7);
    }
    // Front: twin towers and an eight-column portico with an inscription and a sculpted pediment.
    for (const s of [-1, 1]) {
      const tx = cx + s * (W / 2 - 2.2), tz = fz - 2.4;
      this.box(this.S, 5, 28, 5, tx, 14.25, tz, STONE);
      for (const y of [16.5, 28.2]) this.box(this.S, 5.5, 0.6, 5.5, tx, y, tz, STONE2);
      for (const ry of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) this.archWindow(tx + Math.sin(ry) * 2.52, 20.5, tz + Math.cos(ry) * 2.52, ry, 1.6, 5.0);
      this.cyl(this.S, 2.1, 2.3, 1.8, tx, 29.4, tz, STONE, 16);
      this.dome(tx, 30.3, tz, 2.2, 2.9, LEAD, 8, GOLD, this.G);
      this.cyl(this.M, 0.25, 0.5, 1.4, tx, 33.6, tz, LEAD, 8);
      this.G.push(tint(at(new THREE.SphereGeometry(0.3, 12, 8), tx, 34.5, tz), GOLD));
      this.box(this.G, 0.09, 0.9, 0.09, tx, 35.1, tz, GOLD);
    }
    const pz = fz + 4;
    this.box(this.S, W + 1, 0.7, 9, cx, 0.6, pz, STONE2);
    for (let k = 0; k < 6; k++) this.box(this.S, W + 1 - k * 0.2, 0.2, 1.0, cx, 0.12 + k * 0.17, r.z1 - 0.6 - (5 - k) * 0.3, STONE2);
    for (let k = 0; k < 8; k++) {
      this.column(cx - 10.5 + k * 3, 0.95, fz + 7.2, 12.4, 0.62);
      if (k === 0 || k === 7) this.column(cx - 10.5 + k * 3, 0.95, fz + 3.2, 12.4, 0.62);
    }
    this.box(this.S, W + 0.6, 1.8, 8.6, cx, 14.2, pz, STONE);
    this.box(this.S, W + 1.4, 0.45, 9.2, cx, 15.3, pz, STONE2);
    this.pediment(cx, 15.5, pz, W + 1.6, 5.2, 8.9, 0);
    this.plane(inscription("NEW TOWN MUSEUM · ART · HISTORY · SCIENCE"), 1536, 96, W - 2, 1.25, cx, 14.2, pz + 4.32, 0);
    this.plane(relief, 1024, 220, W - 5, 3.6, cx, 17.3, pz + 4.47, 0);
    for (let k = -1; k <= 1; k++) this.box(this.P, 2.4, 5.4, 0.2, cx + k * 6.5, 3.6, fz + 0.12, "#3b2a1c");
    const banner = (title: string, sub: string, col: string): Draw => (c, w, h) => {
      c.fillStyle = col;
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#f4efe2";
      c.textAlign = "center";
      c.font = `600 ${w * 0.1}px ${F_SANS}`;
      c.fillText("NOW SHOWING", w / 2, h * 0.1);
      c.font = `700 ${w * 0.2}px ${F_SERIF}`;
      title.split(" ").forEach((t2, i) => c.fillText(t2, w / 2, h * 0.3 + i * w * 0.22));
      c.font = `${w * 0.09}px ${F_SANS}`;
      c.fillText(sub, w / 2, h * 0.92);
    };
    this.plane(banner("City of Domes", "architecture · 1700–2026", "#8e1c22"), 256, 768, 1.9, 5.6, cx - 3.25, 7.2, fz + 5.2, 0, "#8e1c22", 0.6);
    this.plane(banner("Machines That Think", "AI & data science gallery", "#1c3e6e"), 256, 768, 1.9, 5.6, cx + 3.25, 7.2, fz + 5.2, 0, "#1c3e6e", 0.6);
    // The great dome on a drum ringed with columns.
    const dz = mz - 4, dy = H + 1.1;
    this.cyl(this.S, 12.2, 12.4, 1.4, cx, dy + 0.2, dz, STONE2, 48);
    this.cyl(this.S, 10.4, 10.4, 8.4, cx, dy + 5.0, dz, STONE, 48);
    this.colonnade(cx, dz, dy + 0.9, 11.4, 22, 7.8, 0.36);
    for (let k = 0; k < 11; k++) {
      const a = ((k + 0.5) / 11) * Math.PI * 2;
      this.archWindow(cx + Math.cos(a) * 10.42, dy + 2.2, dz + Math.sin(a) * 10.42, Math.PI / 2 - a, 1.6, 4.6);
    }
    this.cyl(this.S, 12.1, 12.1, 0.8, cx, dy + 9.1, dz, STONE2, 48);
    this.balustrade(cx, dz, dy + 9.5, 11.7);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      this.statuette(cx + Math.cos(a) * 11.7, dy + 10.85, dz + Math.sin(a) * 11.7, 1.9);
    }
    this.cyl(this.S, 10.2, 10.3, 2.6, cx, dy + 10.9, dz, STONE, 48);
    this.dome(cx, dy + 12.2, dz, 10.4, 12.5, "#6f7d78", 24, "#5d6a65", this.M, 1);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const ox = cx + Math.cos(a) * 8.6, oz = dz + Math.sin(a) * 8.6;
      this.box(this.M, 1.3, 1.5, 1.2, ox, dy + 15.2, oz, "#6f7d78", Math.PI / 2 - a);
      this.box(this.W, 0.7, 0.8, 1.25, ox, dy + 15.2, oz, "#fff", Math.PI / 2 - a);
    }
    this.lantern(cx, dy + 24.4, dz, 2.0, "#6f7d78");
    // Green copper domes over the front and back galleries.
    for (const gz of [fz - 14, bz + 12]) {
      this.cyl(this.S, 5.4, 5.6, 1.0, cx, H + 1.6, gz, STONE2, 32);
      this.cyl(this.S, 4.6, 4.6, 3.6, cx, H + 3.8, gz, STONE, 32);
      this.colonnade(cx, gz, H + 2.0, 5.0, 12, 3.6, 0.2);
      this.cyl(this.S, 5.4, 5.4, 0.5, cx, H + 5.8, gz, STONE2, 32);
      this.dome(cx, H + 6.0, gz, 5.0, 5.6, COPPER, 14, GOLD, this.G);
      this.lantern(cx, H + 11.4, gz, 0.9, COPPER);
    }
    // Rounded apse at the back with a colonnade and statues.
    this.cyl(this.S, 9, 9, H, cx, H / 2 + 0.25, bz, STONE, 40);
    this.cyl(this.S, 9.6, 9.6, 1.0, cx, H + 0.6, bz, STONE2, 40);
    for (let k = 0; k <= 10; k++) {
      const a = Math.PI + (k / 10) * Math.PI;
      this.column(cx + Math.cos(a) * 9.35, 0.6, bz + Math.sin(a) * 9.35, 15.2, 0.34);
      if (k % 2 === 0) this.statuette(cx + Math.cos(a) * 9.2, H + 1.35, bz + Math.sin(a) * 9.2, 1.7);
    }
    this.museumGate(r, cx - W / 2, GZ);
    // Lamps and benches along the forecourt.
    for (const s of [-1, 1]) for (const lz of [r.z1 - 2.5, fz - 30, fz - 60]) lanternLamp(cx + s * (W / 2 + 1.8), lz, s * -0.6, 0, this.I, this.L, 4.4);
  }

  /* ------------------------------------------ VARWIX, Grabito, Ideociety */

  /** A plain tower block with window bands (warm at night). */
  private block(x: number, z: number, w: number, d: number, floors: number, fh: number, body: string, band: string, y0 = 0.25) {
    const H = floors * fh;
    this.box(this.S, w, H, d, x, y0 + H / 2, z, body);
    for (let f = 0; f < floors; f++) {
      this.box(this.W, w + 0.06, fh * 0.48, d + 0.06, x, y0 + f * fh + fh * 0.55, z, "#fff");
      this.box(this.S, w + 0.18, 0.16, d + 0.18, x, y0 + (f + 1) * fh - 0.05, z, band);
    }
    return y0 + H;
  }

  /** Grabito HQ: forest-green and cream, orange stripe, a cloud kitchen and a row of delivery scooters. */
  private grabito(r: Rect) {
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    this.B.box("m_pavement", r.x1 - r.x0, 0.3, r.z1 - r.z0, cx, 0.1, cz);
    const GREEN = "#1f4d36", CREAM = "#f3e9d2", ORANGE = "#f08a24";
    const bx = cx + 3, bw = 20, bd = 22;
    const top = this.block(bx, cz, bw, bd, 6, 3.6, GREEN, CREAM);
    this.box(this.P, 1.2, top, bd + 0.2, bx - bw / 2 - 0.1, top / 2 + 0.25, cz, ORANGE);
    this.box(this.S, bw + 0.6, 0.8, bd + 0.6, bx, top + 0.6, cz, CREAM);
    // Rooftop name board facing the street (-x) and the tagline.
    const name: Draw = (c, w, h) => {
      c.fillStyle = "#123d2b";
      c.fillRect(0, 0, w, h);
      c.strokeStyle = "#d8a93f";
      c.lineWidth = 5;
      c.beginPath();
      c.arc(w / 2, h * 1.6, h * 1.35, Math.PI * 1.2, Math.PI * 1.8);
      c.stroke();
      c.fillStyle = "#f3e9d2";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = `700 ${h * 0.56}px ${F_SERIF}`;
      c.fillText("Grabito", w / 2, h * 0.48);
      c.fillStyle = ORANGE;
      c.fillRect(w * 0.27, h * 0.8, w * 0.46, h * 0.04);
      c.beginPath();
      c.ellipse(w * 0.585, h * 0.18, h * 0.04, h * 0.08, 0.6, 0, Math.PI * 2);
      c.fill();
    };
    this.board(name, 1024, 300, bx - bw / 2 + 0.4, top + 4.0, cz, 14, -Math.PI / 2);
    this.plane(shopName("Grab the goodness", "#123d2b", "#d8a93f", true), 768, 96, 10, 1.25, bx - bw / 2 - 0.75, 4.6, cz, -Math.PI / 2, "#123d2b", 1.2);
    this.plane(shopName("GRABITO CLOUD KITCHEN · 24×7", ORANGE, "#ffffff"), 1024, 96, 9, 0.84, bx - bw / 2 - 0.75, 3.3, cz + 0.01, -Math.PI / 2, ORANGE, 1.2);
    // Delivery scooters with insulated boxes, and riders waiting for orders.
    for (let k = 0; k < 9; k++) {
      const sx = r.x0 + 2.2, sz = r.z0 + 3 + k * 2.6;
      const parts: [THREE.BufferGeometry, string][] = [
        [new THREE.TorusGeometry(0.22, 0.06, 6, 14).rotateY(Math.PI / 2).translate(0, 0.28, 0.55), "#151515"],
        [new THREE.TorusGeometry(0.22, 0.06, 6, 14).rotateY(Math.PI / 2).translate(0, 0.28, -0.55), "#151515"],
        [new THREE.BoxGeometry(0.34, 0.3, 1.1).translate(0, 0.5, 0), ORANGE],
        [new THREE.BoxGeometry(0.3, 0.7, 0.12).rotateX(-0.3).translate(0, 0.85, 0.5), ORANGE],
        [new THREE.BoxGeometry(0.5, 0.05, 0.05).translate(0, 1.2, 0.6), "#222"],
        [new THREE.BoxGeometry(0.5, 0.48, 0.5).translate(0, 1.05, -0.45), CREAM],
        [new THREE.BoxGeometry(0.06, 0.2, 0.2).translate(0.26, 1.08, -0.45), GREEN],
      ];
      for (const [g, c] of parts) this.put(this.P, g, c, sx, 0.25, sz, Math.PI / 2 + 0.25);
    }
    for (const [dx, dz] of [[4.2, 4], [4.8, 9], [3.8, 15]]) {
      const g = person(ORANGE);
      g.scale(1.55, 1.55, 1.55);
      this.P.push(at(g, r.x0 + dx, 0.25, r.z0 + dz));
    }
  }

  /** Ideociety: a gated residential society — three towers, a gate with the name, security and a garden. */
  private ideoTowers(r: Rect) {
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    this.B.box("m_grass", r.x1 - r.x0, 0.24, r.z1 - r.z0, cx, 0.12, cz);
    const WHITE = "#eef0f2", TEAL = "#2fb5a0", NAVY = "#0d1b3d";
    const spots: [number, number, string][] = [[cx - 7, cz - 7, "A"], [cx + 7, cz - 7, "B"], [cx - 7, cz + 6, "C"]];
    for (const [x, z, n] of spots) {
      const top = this.block(x, z, 9, 9, 14, 3.1, WHITE, TEAL);
      for (let f = 1; f < 14; f++) for (const s of [-1, 1]) {
        this.box(this.S, 3.2, 0.15, 1.2, x + s * 2.2, 0.25 + f * 3.1, z + 5.1, WHITE);
        this.box(this.W, 3.2, 0.9, 0.06, x + s * 2.2, 0.25 + f * 3.1 + 0.5, z + 5.68, "#fff");
      }
      this.box(this.P, 9.4, 1.2, 9.4, x, top + 0.6, z, TEAL);
      this.plane(shopName(`TOWER ${n}`, NAVY, "#ffffff"), 256, 64, 3, 0.75, x, top - 1.2, z + 4.53, 0, NAVY, 1.2);
    }
    // Garden with a gazebo in the fourth corner.
    const gx = cx + 7, gz = cz + 6;
    this.cyl(this.S, 2.2, 2.2, 0.2, gx, 0.35, gz, "#d6cdbd", 16);
    for (let k = 0; k < 6; k++) this.cyl(this.S, 0.1, 0.1, 2.6, gx + Math.cos(k) * 2, 1.6, gz + Math.sin(k) * 2, WHITE, 6);
    const roof = new THREE.ConeGeometry(2.8, 1.3, 6);
    this.P.push(tint(at(roof, gx, 3.5, gz), TEAL));
    // Compound wall, gate arch with the name, security cabin and a boom barrier.
    const wz = r.z1 - 0.4, g0 = cx - 3, g1 = cx + 3;
    this.box(this.S, g0 - r.x0, 1.8, 0.3, (r.x0 + g0) / 2, 1.15, wz, WHITE);
    this.box(this.S, r.x1 - g1, 1.8, 0.3, (r.x1 + g1) / 2, 1.15, wz, WHITE);
    for (const gx2 of [g0, g1]) this.box(this.P, 0.9, 4.4, 0.9, gx2, 2.45, wz, NAVY);
    const sign: Draw = (c, w, h) => {
      c.fillStyle = NAVY;
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#5fe3c6";
      c.beginPath();
      c.arc(h * 0.6, h * 0.5, h * 0.3, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#ffffff";
      c.textAlign = "left";
      c.textBaseline = "middle";
      c.font = `${h * 0.6}px ${F_CHALK}`;
      c.fillText("IDEOCIETY", h * 1.1, h * 0.54);
    };
    this.board(sign, 768, 160, cx, 4.9, wz, 7.4, 0, null, NAVY, 1.6);
    this.box(this.P, 2.2, 2.6, 2.0, g1 + 2.2, 1.55, wz - 1.3, "#f4f4f4");
    this.box(this.W, 1.6, 0.9, 2.05, g1 + 2.2, 1.9, wz - 1.3, "#fff");
    this.box(this.P, 2.6, 0.15, 2.4, g1 + 2.2, 2.95, wz - 1.3, NAVY);
    this.box(this.P, 0.3, 1.1, 0.3, g0 + 0.6, 0.8, wz + 0.4, "#555a60");
    for (let k = 0; k < 5; k++) this.box(this.P, 1.0, 0.12, 0.12, g0 + 1.2 + k * 1.0, 1.25, wz + 0.4, k % 2 ? "#ffffff" : "#d6252b");
    const guard = person(NAVY);
    guard.scale(1.6, 1.6, 1.6);
    this.P.push(at(guard, g1 + 0.8, 0.25, wz - 1.4));
    for (const [x, z, c] of [[cx - 1, cz + 1, "#e24a3b"], [cx + 2, cz - 1, "#2f5f9e"], [gx - 3, gz + 2, "#7d4fa3"]] as [number, number, string][]) {
      const g = person(c);
      g.scale(1.55, 1.55, 1.55);
      this.P.push(at(g, x, 0.25, z));
    }
  }

  /** Ideociety clubhouse: glass pavilion with solar roof, pool, EV chargers and a play corner. */
  private ideoClub(r: Rect) {
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    this.B.box("m_grass", r.x1 - r.x0, 0.24, r.z1 - r.z0, cx, 0.12, cz);
    const WHITE = "#eef0f2", TEAL = "#2fb5a0", NAVY = "#0d1b3d";
    const hx = cx - 5, hz = cz + 5;
    this.box(this.W, 14, 3.4, 9, hx, 2.0, hz, "#fff");
    this.box(this.S, 14.6, 0.5, 9.6, hx, 3.95, hz, WHITE);
    this.box(this.W, 11, 3.0, 7, hx - 1, 5.7, hz, "#fff");
    this.box(this.S, 11.6, 0.5, 7.6, hx - 1, 7.45, hz, WHITE);
    for (let k = 0; k < 4; k++) {
      const g = new THREE.BoxGeometry(2.4, 0.08, 1.4);
      g.rotateX(-0.35);
      this.P.push(tint(at(g, hx - 5 + k * 2.7, 8.2, hz), "#1c3c78"));
    }
    this.plane(shopName("IDEOCIETY CLUBHOUSE", NAVY, "#ffffff"), 1024, 96, 9, 0.85, hx, 4.6, hz + 4.82, 0, NAVY, 1.4);
    // Pool with deck and loungers.
    const px = cx + 4, pz = cz - 6;
    this.box(this.S, 13, 0.35, 7, px, 0.35, pz, "#f2efe8");
    const water = new THREE.Mesh(new THREE.BoxGeometry(12, 0.1, 6), new THREE.MeshStandardMaterial({ color: "#3ab9de", roughness: 0.06, metalness: 0.15 }));
    water.position.set(px, 0.5, pz);
    this.group.add(water);
    for (let k = 0; k < 4; k++) this.box(this.P, 0.7, 0.3, 1.9, px - 4.5 + k * 3, 0.55, pz + 4.6, "#ffffff");
    // EV chargers with green lights, and a small play corner.
    for (let k = 0; k < 4; k++) {
      const ex = r.x0 + 2, ez = r.z0 + 4 + k * 3.4;
      this.box(this.P, 0.4, 1.5, 0.3, ex, 1.0, ez, WHITE);
      this.box(this.L, 0.3, 0.12, 0.05, ex, 1.5, ez + 0.16, "#fff");
      this.box(this.P, 0.06, 0.06, 0.6, ex + 0.25, 1.1, ez, "#222");
    }
    this.box(this.P, 2.4, 0.08, 2.4, r.x1 - 3, 0.3, r.z0 + 3, "#f2b84b");
    this.box(this.P, 0.4, 1.6, 0.4, r.x1 - 3, 1.1, r.z0 + 3, TEAL);
    const slide = new THREE.BoxGeometry(0.6, 0.06, 2.4);
    slide.rotateX(0.55);
    this.P.push(tint(at(slide, r.x1 - 3, 0.95, r.z0 + 4.4), "#e24a3b"));
    for (const [x, z, c] of [[px - 2, pz + 4.6, "#2f5f9e"], [hx + 5, hz + 5.5, "#e24a3b"], [r.x1 - 4, r.z0 + 4, "#f2c230"]] as [number, number, string][]) {
      const g = person(c);
      g.scale(1.5, 1.5, 1.5);
      this.P.push(at(g, x, 0.25, z));
    }
  }

  /* ------------------------------------------------ shared: arched walls */

  /** A wall slab with a round-arched opening (built standing in XY, extruded along z, centred). */
  private archWall(w: number, h: number, ow: number, oh: number, d: number) {
    const s = new THREE.Shape();
    const r = ow / 2, sy = oh - r;
    s.moveTo(-w / 2, 0);
    s.lineTo(-r, 0);
    s.lineTo(-r, sy);
    s.absarc(0, sy, r, Math.PI, 0, true);
    s.lineTo(r, 0);
    s.lineTo(w / 2, 0);
    s.lineTo(w / 2, h);
    s.lineTo(-w / 2, h);
    s.lineTo(-w / 2, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 14 });
    g.translate(0, 0, -d / 2);
    return g;
  }

  /** Gable roof: a triangular prism. Ridge along x when alongX, else along z. */
  private gable(a: Part[], cx: number, cz: number, w: number, d: number, y: number, h: number, alongX: boolean, c: string) {
    const span = alongX ? d : w, len = alongX ? w : d;
    const s = new THREE.Shape();
    s.moveTo(-span / 2, 0);
    s.lineTo(span / 2, 0);
    s.lineTo(0, h);
    s.lineTo(-span / 2, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false });
    g.translate(0, 0, -len / 2);
    if (alongX) g.rotateY(Math.PI / 2);
    a.push(tint(at(g, cx, y, cz), c));
  }

  /** Hipped roof over a w × d rectangle. */
  private hip(a: Part[], cx: number, cz: number, w: number, d: number, y: number, h: number, c: string) {
    const g = new THREE.ConeGeometry(Math.SQRT1_2, h, 4);
    g.rotateY(Math.PI / 4);
    g.scale(w, 1, d);
    a.push(tint(at(g, cx, y + h / 2, cz), c));
  }

  /** A window facing +z (rotated by ry) with painted shutters and an optional geranium box. */
  private swissWindow(x: number, y: number, z: number, ry: number, shutter: string, flowers: boolean) {
    const g = (w: number, h: number, d: number, ox: number, oy: number, oz: number) => new THREE.BoxGeometry(w, h, d).translate(ox, oy, oz);
    this.put(this.W, g(0.9, 1.3, 0.08, 0, 0, 0.02), "#fff", x, y, z, ry);
    this.put(this.P, g(1.1, 1.5, 0.06, 0, 0, 0.0), "#f7f3ea", x, y, z, ry);
    for (const s of [-1, 1]) this.put(this.P, g(0.42, 1.35, 0.06, s * 0.72, 0, 0.06), shutter, x, y, z, ry);
    if (flowers) {
      this.put(this.P, g(1.1, 0.24, 0.3, 0, -0.82, 0.18), "#6b4a2f", x, y, z, ry);
      this.put(this.P, g(1.05, 0.2, 0.26, 0, -0.62, 0.18), "#d4232f", x, y, z, ry);
      this.put(this.P, g(1.1, 0.08, 0.3, 0, -0.55, 0.12), "#3c7d32", x, y, z, ry);
    }
  }

  /* ------------------------------------------------------ Swiss quarter */

  /**
   * Where the clock tower stood: a little Swiss old town — an Alpine chalet
   * restaurant with carved balconies and geraniums, a row of Bern-style
   * arcaded townhouses in soft pastels with hipped roofs, and a square
   * with a painted column fountain and Swiss flags.
   */
  private swiss(r: Rect) {
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    this.B.box("m_pavement", r.x1 - r.x0, 0.3, r.z1 - r.z0, cx, 0.1, cz);
    const y0 = 0.25;
    // Cobbled lane colour under the arcades and square.
    this.box(this.S, r.x1 - r.x0 - 1, 0.04, r.z1 - r.z0 - 1, cx, y0 + 0.02, cz, "#cbbfae");

    // --- Chalet "Alpenrose": white plaster base, two log storeys, deep gable roof facing the street.
    const hx = r.x0 + 7.5, hz = r.z1 - 9.5, CW = 12, CD = 11;
    const WOOD = "#7a5233", WOOD2 = "#5a3a22", PLASTER = "#f4efe4";
    this.box(this.S, CW, 3.6, CD, hx, y0 + 1.8, hz, PLASTER);
    this.box(this.S, CW + 0.2, 0.5, CD + 0.2, hx, y0 + 0.25, hz, "#9b948a");
    this.box(this.P, CW, 5.8, CD, hx, y0 + 3.6 + 2.9, hz, WOOD);
    for (let y = y0 + 3.9; y < y0 + 9.3; y += 0.55) this.box(this.P, CW + 0.08, 0.06, CD + 0.08, hx, y, hz, WOOD2);
    this.gable(this.P, hx, hz, CW + 3.2, CD + 3.4, y0 + 9.4, 4.6, false, "#4d3a2c");
    this.gable(this.P, hx, hz, CW + 0.2, CD + 0.2, y0 + 9.35, 4.1, false, WOOD);
    for (const s of [-1, 1]) {
      // White carved barge boards along the gable edges on the street front.
      const g = new THREE.BoxGeometry(0.18, 0.35, Math.hypot((CW + 3.2) / 2, 4.6));
      g.rotateX(Math.PI / 2);
      g.rotateZ(s * (Math.PI / 2 - Math.atan2(4.6, (CW + 3.2) / 2)));
      this.P.push(tint(at(g, hx + s * (CW + 3.2) / 4, y0 + 9.4 + 2.3, hz + (CD + 3.4) / 2 + 0.05), "#f2ead8"));
    }
    // Ground-floor windows and door, upper-floor shuttered windows.
    for (const s of [-1, 1]) this.swissWindow(hx + s * 3.6, y0 + 1.9, hz + CD / 2 + 0.01, 0, "#2f6b3a", true);
    this.box(this.P, 1.7, 2.7, 0.15, hx, y0 + 1.35, hz + CD / 2 + 0.05, "#5a3a22");
    for (const fy of [y0 + 5.2, y0 + 8.0]) {
      for (const ox of [-3.8, -1.3, 1.3, 3.8]) this.swissWindow(hx + ox, fy, hz + CD / 2 + 0.01, 0, "#2f6b3a", false);
      for (const oz of [-3, 0, 3]) this.swissWindow(hx - CW / 2 - 0.01, fy, hz + oz, -Math.PI / 2, "#2f6b3a", false);
      // Wrap-round balcony with slatted rail and a line of geraniums.
      const by = fy - 1.45;
      this.box(this.P, CW + 1.6, 0.18, 1.3, hx, by, hz + CD / 2 + 0.65, WOOD2);
      this.box(this.P, 1.3, 0.18, CD, hx - CW / 2 - 0.65, by, hz, WOOD2);
      for (let k = 0; k < 26; k++) this.box(this.P, 0.12, 0.9, 0.05, hx - CW / 2 - 0.75 + k * 0.53, by + 0.5, hz + CD / 2 + 1.27, "#e9dcc0");
      for (let k = 0; k < 20; k++) this.box(this.P, 0.05, 0.9, 0.12, hx - CW / 2 - 1.27, by + 0.5, hz - CD / 2 + 0.3 + k * 0.53, "#e9dcc0");
      this.box(this.P, CW + 1.6, 0.1, 0.1, hx, by + 0.98, hz + CD / 2 + 1.27, WOOD2);
      this.box(this.P, 0.1, 0.1, CD, hx - CW / 2 - 1.27, by + 0.98, hz, WOOD2);
      this.box(this.P, CW + 1.4, 0.22, 0.3, hx, by + 1.12, hz + CD / 2 + 1.2, "#d4232f");
      this.box(this.P, 0.3, 0.22, CD - 0.4, hx - CW / 2 - 1.2, by + 1.12, hz, "#d4232f");
    }
    this.plane(shopName("ALPENROSE", WOOD2, "#f4e7c8", true), 768, 128, 5.2, 0.9, hx, y0 + 11.4, hz + (CD + 3.4) / 2 - 1.6, 0, WOOD2, 1.4);
    this.plane(shopName("FONDUE · RACLETTE · RÖSTI", "#2f6b3a", "#ffffff"), 1024, 96, 6.2, 0.6, hx, y0 + 3.25, hz + CD / 2 + 0.05, 0, "#2f6b3a", 1.2);
    // Café tables on the terrace in front.
    for (const ox of [-4, 0, 4]) {
      this.cyl(this.P, 0.5, 0.5, 0.06, hx + ox, y0 + 0.78, hz + CD / 2 + 2.2, "#f4efe4", 12);
      this.cyl(this.P, 0.05, 0.05, 0.75, hx + ox, y0 + 0.38, hz + CD / 2 + 2.2, "#333", 6);
      this.cyl(this.P, 0.08, 1.3, 0.5, hx + ox, y0 + 2.5, hz + CD / 2 + 2.2, "#c8231d", 8);
      this.cyl(this.P, 0.04, 0.04, 2.3, hx + ox, y0 + 1.4, hz + CD / 2 + 2.2, "#ddd", 6);
    }

    // --- Bern-style arcaded townhouses along the street, in soft pastels.
    const houses = [
      { col: "#f3e3b3", sh: "#2f6b3a", roof: "#9c4a2e", floors: 4, sign: "CHOCOLATERIE" },
      { col: "#d8e6dc", sh: "#8a2c2c", roof: "#8a4128", floors: 5, sign: "UHREN · WATCHES" },
      { col: "#f2cdbd", sh: "#2b4f7a", roof: "#9c4a2e", floors: 4, sign: "KÄSEREI" },
    ];
    const tx0 = r.x0 + 15.6, TWD = (r.x1 - 0.6 - tx0) / 3, front = r.z1 - 1.0, back = r.z1 - 13, FH = 3.1;
    houses.forEach((h, i) => {
      const x = tx0 + TWD * (i + 0.5);
      const top = y0 + 4 + (h.floors - 1) * FH;
      // Ground floor set back behind the arcade; upper floors carried on arches over the pavement.
      this.box(this.S, TWD - 0.1, 4, front - 2.6 - back, x, y0 + 2, (front - 2.6 + back) / 2, h.col);
      this.box(this.S, TWD - 0.1, top - y0 - 4, front - back, x, (y0 + 4 + top) / 2, (front + back) / 2, h.col);
      this.box(this.S, TWD + 0.1, 0.25, front - back + 0.2, x, top + 0.1, (front + back) / 2, "#e9e1cf");
      const arch = this.archWall(TWD - 0.1, 4, TWD - 1.5, 3.4, 0.5);
      this.S.push(tint(at(arch, x, y0, front - 0.25), "#e2d6bf"));
      this.box(this.W, 2.4, 2.4, 0.06, x, y0 + 1.6, front - 2.58, "#fff");
      this.plane(shopName(h.sign, "#3b2a1c", "#f4e7c8"), 768, 96, 3.2, 0.42, x, y0 + 3.2, front - 2.56, 0, "#3b2a1c", 1.2);
      for (let f = 1; f < h.floors; f++) for (const ox of [-0.95, 0.95]) this.swissWindow(x + ox * (TWD / 4.6), y0 + 4 + (f - 1) * FH + 1.6, front + 0.01, 0, h.sh, f % 2 === 1);
      this.hip(this.M, x, (front + back) / 2, TWD + 0.9, front - back + 1.2, top + 0.2, 5.2, h.roof);
      // Dormer on the street side.
      this.box(this.S, 1.3, 1.1, 1.4, x, top + 1.4, front - 1.2, h.col);
      this.box(this.W, 0.8, 0.7, 0.05, x, top + 1.4, front - 0.48, "#fff");
      this.gable(this.M, x, front - 1.2, 1.6, 1.8, top + 1.95, 0.7, false, h.roof);
      // Iron sign bracket.
      this.box(this.I, 0.06, 0.06, 1.0, x + TWD / 2 - 0.5, y0 + 4.8, front + 0.5, "#222");
      this.box(this.G, 0.05, 0.55, 0.55, x + TWD / 2 - 0.5, y0 + 4.45, front + 0.8, GOLD);
    });
    // Oriel bay on the middle house.
    const ox = tx0 + TWD * 1.5;
    this.box(this.S, 2.2, 5.6, 0.9, ox, y0 + 4 + FH + 2.8, front + 0.45, houses[1].col);
    for (const fy of [y0 + 4 + FH + 1.6, y0 + 4 + 2 * FH + 1.6]) this.box(this.W, 1.6, 1.3, 0.05, ox, fy, front + 0.91, "#fff");
    this.hip(this.M, ox, front + 0.45, 2.4, 1.1, y0 + 4 + FH + 5.6, 0.9, houses[1].roof);

    // --- Square behind: painted column fountain, flags and benches.
    const fx = r.x0 + 21, fz = r.z0 + 6;
    this.cyl(this.S, 1.9, 2.0, 0.8, fx, y0 + 0.4, fz, "#b9b2a6", 8);
    const water = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.05, 8), new THREE.MeshStandardMaterial({ color: "#5aa6c2", roughness: 0.05, metalness: 0.3 }));
    water.position.set(fx, y0 + 0.72, fz);
    this.group.add(water);
    this.cyl(this.S, 0.28, 0.34, 3.4, fx, y0 + 2.1, fz, "#b9b2a6", 10);
    this.cyl(this.P, 0.5, 0.4, 0.4, fx, y0 + 3.9, fz, "#c8a44a", 10);
    this.statuette(fx, y0 + 4.2, fz, 1.5, "#2b4f7a");
    for (const s of [-1, 1]) this.box(this.G, 0.05, 0.05, 0.6, fx + s * 0.35, y0 + 1.6, fz + 0.3, GOLD);
    const flag: Draw = (c, w, h) => {
      c.fillStyle = "#d52b1e";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#ffffff";
      c.fillRect(w * 0.41, h * 0.19, w * 0.18, h * 0.62);
      c.fillRect(w * 0.19, h * 0.41, w * 0.62, h * 0.18);
    };
    for (const [px, pz] of [[r.x0 + 1.2, r.z1 - 1.2], [r.x0 + 14, r.z1 - 1.2], [fx + 4, fz - 2], [fx - 4, fz - 2]]) {
      this.cyl(this.I, 0.06, 0.08, 7, px, y0 + 3.5, pz, "#d8d8d8", 6);
      this.plane(flag, 128, 128, 1.4, 1.4, px + 0.75, y0 + 6.2, pz, 0, "#d52b1e", 0.5);
      this.plane(flag, 128, 128, 1.4, 1.4, px + 0.75, y0 + 6.2, pz - 0.01, Math.PI, "#d52b1e", 0.5);
    }
    for (const s of [-1, 1]) {
      this.box(this.P, 2.0, 0.1, 0.5, fx + s * 4, y0 + 0.5, fz + 2.6, "#7a5233");
      this.box(this.P, 2.0, 0.5, 0.08, fx + s * 4, y0 + 0.75, fz + 2.85, "#7a5233");
    }
    // Lantern lamps along the street.
    for (const x of [r.x0 + 2, r.x0 + 15, r.x1 - 2]) lanternLamp(x, r.z1 + 0.6, 0, 0.6, this.I, this.L, 4.2);
  }

  /* ----------------------------------------------- museum west gate */

  /**
   * A grand triumphal gate on the museum's west side, facing the school and
   * sports park down the avenue: a coffered arch between paired columns, an
   * attic with the museum's name, gilded statues and urns, open wrought-iron
   * gates with gold spear-tips, and iron railings on stone piers along the precinct.
   */
  private museumGate(r: Rect, bodyX0: number, gz: number) {
    const gx = r.x0 + 1.1, D = 2.4, y0 = 0.25;
    // The gate is modelled at base size, then scaled up about its foot.
    const K = 1.25;
    const arrs = [this.S, this.G, this.P, this.I, this.L, this.M, this.W];
    const before = arrs.map((a) => a.length);
    const kids0 = this.group.children.length;
    // Arch wall, turned to face west (−x).
    const wall = this.archWall(13, 11.2, 6.2, 9.2, D);
    wall.rotateY(Math.PI / 2);
    this.S.push(tint(at(wall, gx, y0, gz), STONE));
    // Coffered soffit band and a gilded keystone.
    for (let k = 0; k <= 8; k++) {
      const a = Math.PI - (k / 8) * Math.PI;
      this.box(this.S, D + 0.1, 0.5, 0.5, gx, y0 + 6.1 + Math.sin(a) * 3.1, gz + Math.cos(a) * 3.1, STONE2);
    }
    for (const s of [-1, 1]) this.box(this.G, 0.2, 1.1, 0.7, gx + s * (D / 2 + 0.05), y0 + 9.0, gz, GOLD);
    // Paired columns on both faces.
    for (const s of [-1, 1]) for (const oz of [-5.6, -3.9, 3.9, 5.6]) this.column(gx + s * (D / 2 + 0.45), y0, gz + oz, 10.6, 0.42);
    // Entablature, frieze and attic with the museum's name.
    this.box(this.S, D + 1.9, 1.1, 13.6, gx, y0 + 11.15, gz, STONE2);
    this.box(this.G, D + 1.95, 0.16, 13.65, gx, y0 + 10.75, gz, GOLD);
    this.box(this.S, D + 0.8, 3.0, 11.6, gx, y0 + 13.2, gz, STONE);
    this.box(this.S, D + 1.2, 0.4, 12.0, gx, y0 + 14.9, gz, STONE2);
    for (const s of [-1, 1]) this.plane(inscription("NEW TOWN MUSEUM"), 1536, 160, 10.4, 1.4, gx + s * ((D + 0.8) / 2 + 0.02), y0 + 13.3, gz, s * Math.PI / 2);
    // Gilded medallions above the side bays.
    for (const s of [-1, 1]) for (const oz of [-4.75, 4.75]) {
      const ring = new THREE.TorusGeometry(0.55, 0.1, 6, 18);
      ring.rotateY(Math.PI / 2);
      this.G.push(tint(at(ring, gx + s * (D / 2 + 0.06), y0 + 8.6, gz + oz), GOLD));
    }
    // Sculpture on top: a gilded figure between kneeling attendants, urns at the corners.
    this.box(this.S, 2.2, 1.0, 3.0, gx, y0 + 15.6, gz, STONE2);
    const fig = person(GOLD);
    fig.scale(2.6, 2.6, 2.6);
    this.G.push(tint(at(fig, gx, y0 + 16.1, gz), GOLD));
    for (const s of [-1, 1]) {
      this.statuette(gx, y0 + 15.5, gz + s * 3.6, 1.9, GOLD);
      this.lathe(this.G, [[0, 0], [0.35, 0.05], [0.42, 0.35], [0.3, 0.7], [0.18, 0.8], [0.3, 1.0], [0, 1.05]], gx, y0 + 15.1, gz + s * 5.4, GOLD, 14);
    }
    // Hanging banners between the column pairs on the street face.
    const ban = (t: string, col: string): Draw => (c, w, h) => {
      c.fillStyle = col;
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#e8c66a";
      c.fillRect(w * 0.08, h * 0.03, w * 0.84, h * 0.012);
      c.fillRect(w * 0.08, h * 0.955, w * 0.84, h * 0.012);
      c.fillStyle = "#f6efdc";
      c.textAlign = "center";
      c.font = `700 ${w * 0.2}px ${F_SERIF}`;
      t.split(" ").forEach((p, i) => c.fillText(p, w / 2, h * 0.25 + i * w * 0.26));
    };
    this.plane(ban("ART HISTORY SCIENCE", "#7a1c22"), 256, 768, 1.3, 3.9, gx - D / 2 - 0.08, y0 + 5.6, gz - 4.75, -Math.PI / 2, "#7a1c22", 0.6);
    this.plane(ban("FREE ENTRY TODAY", "#1c3e6e"), 256, 768, 1.3, 3.9, gx - D / 2 - 0.08, y0 + 5.6, gz + 4.75, -Math.PI / 2, "#1c3e6e", 0.6);
    // Wrought-iron gates standing open towards the museum.
    for (const side of [-1, 1]) {
      const parts: [THREE.BufferGeometry, string][] = [];
      const L = 1.9;
      for (let k = 0; k <= 12; k++) {
        const u = (k / 12) * L;
        parts.push([new THREE.BoxGeometry(0.05, 6.6, 0.05).translate(u, 3.3, 0), "#1b1c1e"]);
        parts.push([new THREE.ConeGeometry(0.07, 0.3, 6).translate(u, 6.75, 0), GOLD]);
      }
      for (const y of [0.3, 2.2, 5.0, 6.5]) parts.push([new THREE.BoxGeometry(L, 0.08, 0.07).translate(L / 2, y, 0), y > 6 ? GOLD : "#1b1c1e"]);
      for (let k = 0; k < 3; k++) parts.push([new THREE.TorusGeometry(0.4, 0.04, 6, 16).translate(0.5 + k, 3.6, 0), GOLD]);
      const g = mergeParts(parts.map(([geo, c]) => tint(geo, c)));
      // Closed, the leaf would run along z towards the centre; it stands open at 90°, pointing at the museum.
      const closed = side < 0 ? -Math.PI / 2 : Math.PI / 2;
      this.put(this.P, g, "#ffffff", gx + D / 2, y0, gz + side * 3.1, closed - side * (Math.PI / 2));
    }
    arrs.forEach((a, n) => {
      for (let i = before[n]; i < a.length; i++) a[i].translate(-gx, -y0, -gz).scale(K, K, K).translate(gx, y0, gz);
    });
    for (let i = kids0; i < this.group.children.length; i++) {
      const o = this.group.children[i];
      o.position.set(gx + (o.position.x - gx) * K, y0 + (o.position.y - y0) * K, gz + (o.position.z - gz) * K);
      o.scale.multiplyScalar(K);
    }
    // Railings on a stone plinth along the precinct, with piers and gilded finials.
    const rx = r.x0 + 0.4, half = 6.8 * K + 0.3;
    for (const [a, b] of [[r.z0 + 1, gz - half], [gz + half, r.z1 - 1]]) {
      const len = b - a, mid = (a + b) / 2;
      this.box(this.S, 0.6, 0.6, len, rx, y0 + 0.3, mid, STONE2);
      this.box(this.I, 0.06, 0.06, len, rx, y0 + 2.0, mid, "#1b1c1e");
      this.box(this.I, 0.06, 0.06, len, rx, y0 + 1.0, mid, "#1b1c1e");
      for (let z = a + 0.25; z < b; z += 0.32) this.box(this.I, 0.04, 1.75, 0.04, rx, y0 + 1.45, z, "#1b1c1e");
      for (let z = a; z <= b + 0.01; z += len / Math.max(1, Math.round(len / 6))) {
        this.box(this.S, 0.9, 2.6, 0.9, rx, y0 + 1.3, z, STONE);
        this.box(this.S, 1.05, 0.2, 1.05, rx, y0 + 2.7, z, STONE2);
        this.G.push(tint(at(new THREE.SphereGeometry(0.22, 10, 8), rx, y0 + 3.05, z), GOLD));
      }
    }
    // Lamps flanking the gate on the pavement, and a door with a pedimented frame on the museum.
    for (const s of [-1, 1]) lanternLamp(r.x0 - 1.8, gz + s * (half + 1.2), 0.6, 0, this.I, this.L, 5.6);
    this.box(this.P, 0.2, 4.6, 2.6, bodyX0 - 0.08, y0 + 2.5, gz, "#3b2a1c");
    for (const s of [-1, 1]) this.column(bodyX0 - 0.6, y0 + 0.4, gz + s * 2.2, 6.2, 0.32);
    this.box(this.S, 1.4, 0.5, 5.6, bodyX0 - 0.6, y0 + 6.85, gz, STONE2);
    this.pediment(bodyX0 - 0.6, y0 + 7.1, gz, 5.8, 1.6, 1.4, -Math.PI / 2);
    this.box(this.S, 2.2, 0.4, 7, bodyX0 - 1.1, y0 + 0.2, gz, STONE2);
  }

  /* ------------------------------------------------------ VARWIX campus */

  /** A parked or moving car from the shared vehicle kit. */
  private car(type: "sedan" | "suv" | "hatch" | "ev", paint: string, x: number, z: number, ry: number) {
    const geo = buildVehicle(type);
    const m = new THREE.Mesh(geo.body, new THREE.MeshStandardMaterial({ vertexColors: true, color: paint, roughness: 0.35, metalness: 0.4 }));
    m.position.set(x, 0.25, z);
    m.rotation.y = ry;
    m.castShadow = true;
    this.group.add(m);
    return m;
  }

  /** VARWIX: a wide mid-rise office in soft colours, a glass atrium, roof sign and a busy car park. */
  private varwix(r: Rect) {
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    this.B.box("m_pavement", r.x1 - r.x0, 0.3, r.z1 - r.z0, cx, 0.1, cz);
    const CREAM = "#efe7da", SAGE = "#c7d6cc", CORAL = "#d9847c", CHAR = "#3b4045", y0 = 0.25;
    // Main block: wide along the street, seven floors; a lower wing and a setback top floor.
    const bx0 = r.x0 + 12, bx1 = r.x1 - 1, bz0 = r.z0 + 1.5, bz1 = r.z1 - 1.5;
    const bxc = (bx0 + bx1) / 2, bzc = (bz0 + bz1) / 2, BW = bx1 - bx0, BD = bz1 - bz0;
    const top = this.block(bxc, bzc, BW, BD, 7, 3.5, CREAM, SAGE, y0);
    this.box(this.S, BW - 3, 3.2, BD - 4, bxc + 1, top + 1.6, bzc, CREAM);
    this.box(this.W, BW - 2.9, 1.8, BD - 3.9, bxc + 1, top + 1.7, bzc, "#fff");
    this.box(this.S, BW - 2.6, 0.35, BD - 3.6, bxc + 1, top + 3.3, bzc, SAGE);
    this.box(this.S, BW + 0.4, 0.5, BD + 0.4, bxc, top + 0.25, bzc, SAGE);
    // Coral fins up the street face, and corner pilasters.
    for (let z = bz0 + 1; z <= bz1 - 1 + 0.01; z += (BD - 2) / 8) if (Math.abs(z - bzc) > 4.5) this.box(this.P, 0.5, top - y0 - 0.2, 0.3, bx0 - 0.25, (top + y0) / 2, z, CORAL);
    for (const z of [bz0, bz1]) this.box(this.S, 1.2, top - y0, 1.2, bx0, (top + y0) / 2, z, SAGE);
    // Glass atrium entrance with a canopy.
    this.box(this.W, 1.2, 7, 8, bx0 - 0.6, y0 + 3.5, bzc, "#fff");
    this.box(this.S, 1.5, 0.4, 8.6, bx0 - 0.6, y0 + 7.2, bzc, SAGE);
    this.box(this.P, 3.6, 0.25, 6, bx0 - 3.0, y0 + 3.6, bzc, CREAM);
    this.box(this.L, 3.4, 0.05, 5.6, bx0 - 3.0, y0 + 3.46, bzc, "#fff");
    // Roof garden and solar.
    for (let k = 0; k < 4; k++) {
      const g = new THREE.BoxGeometry(2.6, 0.08, 1.5);
      g.rotateZ(0.3);
      this.P.push(tint(at(g, bx1 - 2, top + 3.9, bz0 + 3 + k * 2.2), "#3a5a8c"));
    }
    for (let k = 0; k < 6; k++) this.P.push(tint(at(new THREE.SphereGeometry(0.6, 8, 6), bx0 + 1.3, top + 0.9, bz0 + 2 + k * 2.4), "#6f9a5b"));
    // Logo: a coral V and the name.
    const logo: Draw = (c, w, h) => {
      c.fillStyle = CREAM;
      c.fillRect(0, 0, w, h);
      c.fillStyle = CORAL;
      c.beginPath();
      c.moveTo(w * 0.05, h * 0.18);
      c.lineTo(w * 0.12, h * 0.18);
      c.lineTo(w * 0.16, h * 0.62);
      c.lineTo(w * 0.2, h * 0.18);
      c.lineTo(w * 0.27, h * 0.18);
      c.lineTo(w * 0.19, h * 0.82);
      c.lineTo(w * 0.13, h * 0.82);
      c.closePath();
      c.fill();
      c.fillStyle = CHAR;
      c.textAlign = "left";
      c.textBaseline = "middle";
      c.font = `${h * 0.62}px ${F_CHALK}`;
      c.fillText("VARWIX", w * 0.32, h * 0.55);
    };
    this.board(logo, 512, 160, bx0 + 1.5, top + 6.2, bzc, 12, -Math.PI / 2, null, CREAM, 1.6);
    this.plane(logo, 512, 160, 6, 1.88, bx0 - 0.45, y0 + 9.0, bzc, -Math.PI / 2, CREAM, 1.4);
    this.plane(shopName("financial data science · ML platform", CHAR, "#f1ece2"), 1024, 96, 6.4, 0.6, bx0 - 1.24, y0 + 5.6, bzc, -Math.PI / 2, CHAR, 1.0);
    for (const ry of [0, Math.PI]) this.plane(logo, 512, 160, 8, 2.5, bxc, top - 3, bzc + Math.cos(ry) * (BD / 2 + 0.04), ry, CREAM, 1.2);
    // Car park in front: marked bays, parked cars and two cars circulating.
    const lx = r.x0 + 2.6;
    this.box(this.S, 9.6, 0.04, BD, r.x0 + 5.6, y0 + 0.02, bzc, "#55595e");
    for (let z = bz0; z <= bz1 + 0.01; z += 2.75) this.box(this.P, 4.6, 0.02, 0.1, lx, y0 + 0.05, z, "#f2f2f2");
    const paints = ["#e9e6df", "#9fb7c9", "#c9c2b0", "#d98b84", "#3a3f44", "#a9c2b0", "#f1d9a8", "#e9e6df", "#6f7c8a"];
    const types = ["sedan", "suv", "hatch", "ev"] as const;
    let k = 0;
    for (let z = bz0 + 1.375; z < bz1; z += 2.75, k++) if (k !== 3 && k !== 6) this.car(types[k % 4], paints[k % paints.length], lx, z, -Math.PI / 2);
    const ax0 = r.x0 + 6.6, ax1 = r.x0 + 9.4, az0 = bz0 + 1, az1 = bz1 - 1;
    const loop: [number, number][] = [[ax1, az0], [ax1, az1]];
    for (let i = 1; i < 8; i++) {
      const a = (i / 8) * Math.PI;
      loop.push([(ax0 + ax1) / 2 + Math.cos(a) * (ax1 - ax0) / 2, az1 + Math.sin(a) * 1.2]);
    }
    loop.push([ax0, az1], [ax0, az0]);
    for (let i = 1; i < 8; i++) {
      const a = Math.PI + (i / 8) * Math.PI;
      loop.push([(ax0 + ax1) / 2 + Math.cos(a) * (ax1 - ax0) / 2, az0 + Math.sin(a) * 1.2]);
    }
    for (const [type, paint, off] of [["ev", "#f4f1ea", 0], ["sedan", "#9fb7c9", 0.5]] as const) {
      const m = this.car(type, paint, ax1, az0, 0);
      m.scale.setScalar(0.9);
      this.movers.push({ obj: m, path: loop, s: off, speed: 3.2 });
    }
    // Bollards between the lot and the pavement.
    for (let z = bz0; z <= bz1; z += 2) this.cyl(this.I, 0.12, 0.12, 0.9, r.x0 + 0.4, y0 + 0.45, z, "#c9ccd0", 8);
  }

  /** Move the circulating cars along their loops. */
  private moveCars(dt: number) {
    for (const m of this.movers) {
      if (!m.lens) {
        m.lens = m.path.map((p, i) => {
          const q = m.path[(i + 1) % m.path.length];
          return Math.hypot(q[0] - p[0], q[1] - p[1]);
        });
        m.total = m.lens.reduce((a, b) => a + b, 0);
        m.d = m.s * m.total;
      }
      m.d = (m.d! + m.speed * dt) % m.total!;
      let d = m.d, i = 0;
      while (d > m.lens[i]) d -= m.lens[i++];
      const p = m.path[i], q = m.path[(i + 1) % m.path.length], u = d / (m.lens[i] || 1);
      m.obj.position.x = p[0] + (q[0] - p[0]) * u;
      m.obj.position.z = p[1] + (q[1] - p[1]) * u;
      m.obj.rotation.y = Math.atan2(q[0] - p[0], q[1] - p[1]);
    }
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
    // Three broad circular granite steps (like the photo) with fountain jets round the top step.
    const steps = [7.6, 6.9, 6.2];
    steps.forEach((rad, k) => this.cyl(this.S, rad, rad + 0.08, 0.26, cx, 0.35 + k * 0.26, cz, k % 2 ? "#6a625a" : "#585049", 56));
    const topY = 0.22 + 3 * 0.26;
    this.cyl(this.S, 5.9, 5.9, 0.08, cx, topY + 0.04, cz, "#7a7168", 56);
    const water = new THREE.Mesh(new THREE.RingGeometry(4.4, 5.8, 48), new THREE.MeshStandardMaterial({ color: "#5aa6c2", roughness: 0.05, metalness: 0.3 }));
    water.rotation.x = -Math.PI / 2;
    water.position.set(cx, topY + 0.1, cz);
    this.group.add(water);
    this.cyl(this.S, 4.4, 4.4, 0.35, cx, topY + 0.2, cz, "#4f4842", 48, true);
    this.cyl(this.S, 5.85, 5.85, 0.3, cx, topY + 0.18, cz, "#4f4842", 56, true);
    const jetMat = new THREE.MeshStandardMaterial({ color: "#f2fbff", transparent: true, opacity: 0.62, depthWrite: false, roughness: 0.15 });
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const big = k % 4 === 0;
      const h = big ? 3.2 : k % 2 ? 0.8 : 1.6;
      const j = new THREE.Mesh(new THREE.ConeGeometry(big ? 0.26 : 0.12, h, 10, 1, true), jetMat);
      j.position.set(cx + Math.cos(a) * 5.1, topY + 0.1 + h / 2, cz + Math.sin(a) * 5.1);
      this.group.add(j);
      this.jets.push(j);
    }
    // Square granite pedestal: stepped base, a tall die with the laurel and plaque on the front, cornice.
    const py = topY;
    this.box(this.S, 4.8, 0.6, 4.8, cx, py + 0.3, cz, "#4c4540");
    this.box(this.S, 4.4, 0.45, 4.4, cx, py + 0.82, cz, GRANITE);
    this.box(this.S, 3.9, 3.9, 3.9, cx, py + 3.0, cz, "#4a433d");
    for (const s of [-1, 1]) for (const q of [-1, 1]) this.box(this.S, 0.25, 3.9, 0.25, cx + s * 1.95, py + 3.0, cz + q * 1.95, "#3f3934");
    for (let k = 1; k < 4; k++) this.box(this.S, 3.92, 0.03, 3.92, cx, py + 1.05 + k * 0.98, cz, "#3a3430"); // stone courses
    this.box(this.S, 4.4, 0.4, 4.4, cx, py + 5.15, cz, "#5a524b");
    this.box(this.S, 4.6, 0.3, 4.6, cx, py + 5.5, cz, "#4c4540");
    const tex = canvasTexture(1024, 1024, plaque);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), this.litMat(tex, "#4b443e", 0.6));
    p.position.set(cx, py + 3.0, cz + 1.96);
    this.group.add(p);
    const side = canvasTexture(256, 256, (c, w, h) => {
      c.fillStyle = "#4a433d";
      c.fillRect(0, 0, w, h);
      c.strokeStyle = "#5c544d";
      c.lineWidth = 6;
      c.strokeRect(24, 24, w - 48, h - 48);
    });
    for (const ry of [Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const s2 = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), this.litMat(side, "#4a433d", 0.1));
      s2.position.set(cx + Math.sin(ry) * 1.96, py + 3.0, cz + Math.cos(ry) * 1.96);
      s2.rotation.y = ry;
      this.group.add(s2);
    }
    // The figure: Waris's own rig cast in bronze, about 8 m tall, feet planted wide, hands in pockets.
    const bronze = new THREE.MeshStandardMaterial({ color: "#8f6a3c", roughness: 0.34, metalness: 0.9, emissive: "#2a1a08", emissiveIntensity: 0.25 });
    const fig = new Avatar({ material: bronze, detail: "hero" });
    fig.hold("pockets");
    fig.root.scale.setScalar(4.5);
    fig.root.position.set(cx, py + 5.65, cz);
    this.group.add(fig.root);
    // Lamp posts round the plaza.
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      lanternLamp(cx + Math.cos(a) * 8.6, cz + Math.sin(a) * 8.6, -Math.cos(a) * 0.6, -Math.sin(a) * 0.6, this.I, this.L, 4.4);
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
    const dt = this.lastT < 0 ? 0 : Math.min(0.1, Math.max(0, t - this.lastT));
    this.lastT = t;
    this.moveCars(dt);
    this.spot.intensity = night * 60;
  }
}
