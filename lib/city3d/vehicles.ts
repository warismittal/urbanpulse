/**
 * Procedural low-poly vehicles: sports car, sedan, SUV, hatchback, EV, city
 * bus, plus emergency units (ambulance, fire engine, police car).
 *
 * Each type is one merged geometry with vertex colours: white body parts
 * (tinted per instance with the paint colour), dark glass, black tyres and
 * chrome. Head and tail lights are a second geometry drawn with an emissive
 * material, so they glow at night through bloom.
 */
import * as THREE from "three";

export type VehicleType = "sports" | "sedan" | "suv" | "hatch" | "ev" | "bus" | "pickup" | "van" | "coffeevan" | "cashvan" | "servicevan" | "coupe" | "wagon" | "jeep" | "taxi" | "schoolvan" | "scooter" | "patrol";

export interface VehicleSpec {
  type: VehicleType;
  length: number;
  width: number;
  vmax: number; // m/s
  accel: number;
  share: number; // fleet share
  paints: string[];
}

export const VEHICLES: VehicleSpec[] = [
  { type: "hatch", length: 3.7, width: 1.7, vmax: 11.5, accel: 2.0, share: 0.18, paints: ["#c43a32", "#f2f0ea", "#2f5f9e", "#d9a441", "#7aa6c2", "#9a9ea3"] },
  { type: "sedan", length: 4.5, width: 1.8, vmax: 12.5, accel: 2.1, share: 0.17, paints: ["#e9e6df", "#3a3f44", "#9a9ea3", "#6b1f24", "#1f2e4a", "#c9c2b0"] },
  { type: "suv", length: 4.7, width: 1.95, vmax: 12, accel: 1.9, share: 0.13, paints: ["#3a3f44", "#f2f0ea", "#6b7f4a", "#1f2e4a", "#7d6a55"] },
  { type: "ev", length: 4.4, width: 1.85, vmax: 12.5, accel: 2.8, share: 0.08, paints: ["#f4f4f2", "#2d6fa3", "#bfc5c9", "#1e1f22", "#b8322b"] },
  { type: "sports", length: 4.3, width: 1.9, vmax: 14, accel: 3.2, share: 0.04, paints: ["#e8261c", "#f2c230", "#1f1f1f", "#2fa3a0", "#f6f6f6"] },
  { type: "bus", length: 10.5, width: 2.4, vmax: 10, accel: 1.2, share: 0.05, paints: ["#e0a22b", "#3a8f6a", "#c84a35"] },
  { type: "pickup", length: 5.2, width: 1.9, vmax: 11.5, accel: 1.8, share: 0.05, paints: ["#f2f0ea", "#8a1f1f", "#3a3f44", "#c9b48a", "#2f5f9e"] },
  { type: "van", length: 4.8, width: 1.85, vmax: 11.5, accel: 1.7, share: 0.035, paints: ["#ffffff"] }, // Grabito delivery
  { type: "coffeevan", length: 4.8, width: 1.85, vmax: 11.5, accel: 1.7, share: 0.02, paints: ["#f3e9d8"] }, // Lofi Coffee
  { type: "cashvan", length: 4.8, width: 1.85, vmax: 11.5, accel: 1.7, share: 0.015, paints: ["#1b2233"] }, // VARWIX secure logistics
  { type: "servicevan", length: 4.8, width: 1.85, vmax: 11.5, accel: 1.7, share: 0.015, paints: ["#ffffff"] }, // Ideociety services
  { type: "coupe", length: 4.4, width: 1.85, vmax: 13.5, accel: 3.0, share: 0.04, paints: ["#1d4f91", "#e8e8e8", "#d4a017", "#2b2b2e", "#7a1e2c"] },
  { type: "wagon", length: 4.7, width: 1.82, vmax: 12, accel: 2.0, share: 0.04, paints: ["#5d6b4e", "#e9e6df", "#3c4a5c", "#8a5a3c"] },
  { type: "jeep", length: 4.0, width: 1.85, vmax: 11, accel: 2.0, share: 0.04, paints: ["#3f4a2f", "#b21f24", "#e9e6df", "#1d1d1f", "#d88a1c"] },
  { type: "taxi", length: 4.4, width: 1.78, vmax: 12, accel: 2.0, share: 0.05, paints: ["#f2c230"] },
  { type: "schoolvan", length: 5.6, width: 2.0, vmax: 10.5, accel: 1.5, share: 0.02, paints: ["#f2b705"] },
  { type: "scooter", length: 1.9, width: 0.8, vmax: 11, accel: 2.6, share: 0.075, paints: ["#ffffff"] },
  { type: "patrol", length: 4.6, width: 1.85, vmax: 13, accel: 2.4, share: 0.02, paints: ["#ffffff"] },
];

const WHITE = new THREE.Color(1, 1, 1);
const GLASS = new THREE.Color(0.09, 0.12, 0.15);
const TYRE = new THREE.Color(0.06, 0.06, 0.07);
const RIM = new THREE.Color(0.75, 0.76, 0.78);
const TRIM = new THREE.Color(0.18, 0.18, 0.2);

type Part = THREE.BufferGeometry;

function colorize(g: Part, c: THREE.Color): Part {
  const geo = g.index ? g.toNonIndexed() : g;
  const n = geo.getAttribute("position").count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geo.deleteAttribute("uv");
  return geo;
}

/**
 * Box whose top face is shrunk front/back (windscreen rake) and sideways
 * (tumblehome). `rakeF`/`rakeR` are metres pulled in at the top.
 */
function cabin(w: number, h: number, l: number, rakeF: number, rakeR: number, tuck = 0.12): Part {
  const g = new THREE.BoxGeometry(w, h, l);
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) > 0) {
      const z = p.getZ(i);
      p.setZ(i, z > 0 ? z - rakeF : z + rakeR);
      p.setX(i, p.getX(i) * (1 - tuck));
    }
  }
  g.computeVertexNormals();
  return g;
}

function box(w: number, h: number, l: number, x: number, y: number, z: number, c: THREE.Color, rakeF = 0, rakeR = 0): Part {
  const g = rakeF || rakeR ? cabin(w, h, l, rakeF, rakeR, 0.04) : new THREE.BoxGeometry(w, h, l);
  g.translate(x, y, z);
  return colorize(g, c);
}

function wheels(width: number, r: number, zs: number[], tread = 0.26): Part[] {
  const out: Part[] = [];
  for (const z of zs) {
    for (const s of [-1, 1]) {
      const t = new THREE.CylinderGeometry(r, r, tread, 12);
      t.rotateZ(Math.PI / 2);
      t.translate((s * (width - tread)) / 2, r, z);
      out.push(colorize(t, TYRE));
      const h = new THREE.CylinderGeometry(r * 0.55, r * 0.55, tread + 0.02, 8);
      h.rotateZ(Math.PI / 2);
      h.translate((s * (width - tread)) / 2, r, z);
      out.push(colorize(h, RIM));
    }
  }
  return out;
}

/** Merge geometries that carry position, normal and color. */
export function mergeParts(parts: Part[]): THREE.BufferGeometry {
  let n = 0;
  for (const p of parts) n += p.getAttribute("position").count;
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  let o = 0;
  for (const p of parts) {
    const g = p.index ? p.toNonIndexed() : p;
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    const k = g.getAttribute("position").count * 3;
    pos.set(g.getAttribute("position").array as Float32Array, o);
    nor.set(g.getAttribute("normal").array as Float32Array, o);
    const c = g.getAttribute("color");
    if (c) col.set(c.array as Float32Array, o);
    else col.fill(1, o, o + k);
    o += k;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  out.setAttribute("color", new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}

/**
 * Decal quads. Each quad shows one horizontal band of the texture (v0..v1),
 * so one canvas can hold several labels.
 */
function quads(list: { w: number; h: number; x: number; y: number; z: number; ry: number; v0: number; v1: number; flip?: boolean }[]) {
  const geos: THREE.BufferGeometry[] = [];
  for (const q of list) {
    const g = new THREE.PlaneGeometry(q.w, q.h);
    const uv = g.getAttribute("uv") as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i), v = uv.getY(i);
      uv.setXY(i, q.flip ? 1 - u : u, q.v0 + v * (q.v1 - q.v0));
    }
    g.rotateY(q.ry);
    g.translate(q.x, q.y, q.z);
    geos.push(g);
  }
  const pos: number[] = [], nor: number[] = [], uvs: number[] = [];
  for (const g of geos) {
    const ng = g.toNonIndexed();
    pos.push(...(ng.getAttribute("position").array as Float32Array));
    nor.push(...(ng.getAttribute("normal").array as Float32Array));
    uvs.push(...(ng.getAttribute("uv").array as Float32Array));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  return out;
}

const FONT = "Inter, Helvetica, Arial, sans-serif";

/** Lamp quads: two headlights at +z, two tail lights at -z. */
function lamps(w: number, y: number, zf: number, zr: number, size = 0.3): Part[] {
  const head = new THREE.Color(1.0, 0.95, 0.82);
  const tail = new THREE.Color(1.0, 0.08, 0.05);
  const out: Part[] = [];
  for (const s of [-1, 1]) {
    out.push(box(size * 1.3, size * 0.7, 0.06, s * (w / 2 - 0.3), y, zf, head));
    out.push(box(size * 1.4, size * 0.55, 0.06, s * (w / 2 - 0.25), y, zr, tail));
  }
  return out;
}

/** Printed graphics on a vehicle: textured quads in the vehicle's own frame. */
export interface VehicleDecal {
  geo: THREE.BufferGeometry;
  w: number;
  h: number;
  draw: (c: CanvasRenderingContext2D, w: number, h: number) => void;
}

export interface VehicleMeshes {
  decal?: VehicleDecal;
  body: THREE.BufferGeometry;
  lights: THREE.BufferGeometry;
}

/**
 * Company liveries for the panel vans: the logo and wordmark down both sides
 * (top band of the canvas) and on the rear doors (bottom band).
 */
function vanLivery(type: VehicleType, w: number, l: number): VehicleDecal {
  type Brand = { bg: string; fg: string; accent: string; name: string; tag: string; logo: (c: CanvasRenderingContext2D, x: number, y: number, r: number) => void };
  const B: Record<string, Brand> = {
    van: {
      bg: "#ff6a1a", fg: "#ffffff", accent: "#ffd2b3", name: "grabito", tag: "food delivered in 20 min",
      logo: (c, x, y, r) => {
        // A takeaway bag with a fork through the handle.
        c.fillStyle = "#ffffff";
        c.beginPath(); c.moveTo(x - r * 0.7, y - r * 0.3); c.lineTo(x + r * 0.7, y - r * 0.3); c.lineTo(x + r * 0.85, y + r * 0.9); c.lineTo(x - r * 0.85, y + r * 0.9); c.closePath(); c.fill();
        c.strokeStyle = "#ffffff"; c.lineWidth = r * 0.14;
        c.beginPath(); c.arc(x, y - r * 0.3, r * 0.42, Math.PI, 0); c.stroke();
        c.fillStyle = "#ff6a1a";
        c.fillRect(x - r * 0.05, y - r * 0.05, r * 0.1, r * 0.75);
        for (const k of [-1, 0, 1]) c.fillRect(x + k * r * 0.17 - r * 0.03, y - r * 0.05, r * 0.06, r * 0.3);
      },
    },
    coffeevan: {
      bg: "#3b2418", fg: "#f3e9d8", accent: "#d9a46c", name: "Lofi Coffee", tag: "slow brews · lofi beats",
      logo: (c, x, y, r) => {
        // A cup with three wavy steam lines and a little music note.
        c.fillStyle = "#f3e9d8";
        c.beginPath(); c.moveTo(x - r * 0.65, y - r * 0.1); c.lineTo(x + r * 0.55, y - r * 0.1); c.lineTo(x + r * 0.4, y + r * 0.8); c.lineTo(x - r * 0.5, y + r * 0.8); c.closePath(); c.fill();
        c.strokeStyle = "#f3e9d8"; c.lineWidth = r * 0.12;
        c.beginPath(); c.arc(x + r * 0.62, y + r * 0.3, r * 0.22, -Math.PI / 2, Math.PI / 2); c.stroke();
        c.strokeStyle = "#d9a46c"; c.lineWidth = r * 0.08;
        for (const k of [-1, 0, 1]) { c.beginPath(); c.moveTo(x + k * r * 0.28, y - r * 0.25); c.bezierCurveTo(x + k * r * 0.28 + r * 0.15, y - r * 0.45, x + k * r * 0.28 - r * 0.15, y - r * 0.6, x + k * r * 0.28, y - r * 0.85); c.stroke(); }
      },
    },
    cashvan: {
      bg: "#1b2233", fg: "#ffffff", accent: "#39d0a0", name: "VARWIX", tag: "secure financial logistics",
      logo: (c, x, y, r) => {
        // A shield with a rising chart line.
        c.fillStyle = "#39d0a0";
        c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r * 0.8, y - r * 0.6); c.lineTo(x + r * 0.7, y + r * 0.35); c.quadraticCurveTo(x, y + r * 1.05, x - r * 0.7, y + r * 0.35); c.lineTo(x - r * 0.8, y - r * 0.6); c.closePath(); c.fill();
        c.strokeStyle = "#1b2233"; c.lineWidth = r * 0.14; c.lineJoin = "round";
        c.beginPath(); c.moveTo(x - r * 0.45, y + r * 0.25); c.lineTo(x - r * 0.1, y - r * 0.05); c.lineTo(x + r * 0.1, y + r * 0.12); c.lineTo(x + r * 0.45, y - r * 0.4); c.stroke();
      },
    },
    servicevan: {
      bg: "#ffffff", fg: "#2a3a8f", accent: "#7a5cff", name: "Ideociety", tag: "smart society services",
      logo: (c, x, y, r) => {
        // Three houses joined by a network.
        const g = c.createLinearGradient(x - r, y - r, x + r, y + r);
        g.addColorStop(0, "#7a5cff"); g.addColorStop(1, "#2a3a8f");
        c.fillStyle = g;
        for (const [dx, dy, s] of [[-0.55, 0.25, 0.42], [0.55, 0.25, 0.42], [0, -0.35, 0.5]] as [number, number, number][]) {
          const hx = x + dx * r, hy = y + dy * r, hs = s * r;
          c.beginPath(); c.moveTo(hx - hs, hy); c.lineTo(hx, hy - hs * 0.9); c.lineTo(hx + hs, hy); c.lineTo(hx + hs * 0.75, hy); c.lineTo(hx + hs * 0.75, hy + hs * 0.9); c.lineTo(hx - hs * 0.75, hy + hs * 0.9); c.lineTo(hx - hs * 0.75, hy); c.closePath(); c.fill();
        }
      },
    },
  };
  const b = B[type] ?? B.van;
  return {
    w: 1024,
    h: 512,
    draw: (c, W, H) => {
      const band = (y0: number, h: number, rear: boolean) => {
        c.fillStyle = b.bg;
        c.fillRect(0, y0, W, h);
        // A sweeping accent stripe.
        c.fillStyle = b.accent;
        c.beginPath(); c.moveTo(0, y0 + h * 0.86); c.bezierCurveTo(W * 0.35, y0 + h * 0.7, W * 0.65, y0 + h * 1.0, W, y0 + h * 0.78); c.lineTo(W, y0 + h); c.lineTo(0, y0 + h); c.closePath(); c.fill();
        const r = h * 0.3;
        const lx = rear ? W / 2 - W * 0.22 : W * 0.14;
        b.logo(c, lx, y0 + h * 0.42, r);
        c.fillStyle = b.fg;
        c.textAlign = "left";
        c.textBaseline = "middle";
        c.font = `900 ${h * (rear ? 0.26 : 0.3)}px ${FONT}`;
        c.fillText(b.name, lx + r * 1.3, y0 + h * 0.36);
        c.font = `600 ${h * 0.1}px ${FONT}`;
        c.fillText(b.tag, lx + r * 1.35, y0 + h * 0.62);
      };
      band(0, H / 2, false);
      band(H / 2, H / 2, true);
    },
    geo: quads([
      { w: 3.3, h: 0.78, x: w / 2 + 0.015, y: 1.38, z: -0.62, ry: Math.PI / 2, v0: 0.5, v1: 1 },
      { w: 3.3, h: 0.78, x: -w / 2 - 0.015, y: 1.38, z: -0.62, ry: -Math.PI / 2, v0: 0.5, v1: 1 },
      { w: 1.7, h: 0.8, x: 0, y: 1.45, z: -l / 2 - 0.015, ry: Math.PI, v0: 0, v1: 0.5 },
    ]),
  };
}

/** Vehicle geometry with its origin on the ground at the centre, facing +z. */
/** `rider: false` leaves the delivery rider off the scooter (when the player rides it). */
export function buildVehicle(type: VehicleType | "ambulance" | "fire" | "police", opts: { rider?: boolean } = {}): VehicleMeshes {
  const p: Part[] = [];
  let L: Part[] = [];
  let decal: VehicleDecal | undefined;
  switch (type) {
    case "hatch": {
      const l = 3.7, w = 1.7;
      p.push(box(w, 0.62, l, 0, 0.62, 0, WHITE));
      p.push(box(w - 0.1, 0.58, 2.2, 0, 1.22, -0.45, GLASS, 0.55, 0.12));
      p.push(box(w - 0.24, 0.06, 1.5, 0, 1.53, -0.55, WHITE));
      p.push(box(w + 0.02, 0.16, 0.25, 0, 0.42, l / 2 - 0.1, TRIM));
      p.push(...wheels(w, 0.31, [1.15, -1.2]));
      L = lamps(w, 0.75, l / 2 + 0.01, -l / 2 - 0.01);
      break;
    }
    case "sedan": {
      const l = 4.5, w = 1.8;
      p.push(box(w, 0.6, l, 0, 0.6, 0, WHITE));
      p.push(box(w - 0.12, 0.55, 2.3, 0, 1.17, -0.15, GLASS, 0.6, 0.5));
      p.push(box(w - 0.3, 0.05, 1.2, 0, 1.46, -0.2, WHITE));
      p.push(box(w + 0.02, 0.14, 0.2, 0, 0.42, l / 2 - 0.08, TRIM));
      p.push(...wheels(w, 0.32, [1.4, -1.4]));
      L = lamps(w, 0.72, l / 2 + 0.01, -l / 2 - 0.01);
      break;
    }
    case "suv": {
      const l = 4.7, w = 1.95;
      p.push(box(w, 0.85, l, 0, 0.8, 0, WHITE));
      p.push(box(w - 0.1, 0.7, 3.2, 0, 1.55, -0.3, GLASS, 0.45, 0.08));
      p.push(box(w - 0.22, 0.08, 2.6, 0, 1.94, -0.35, WHITE));
      p.push(box(w - 0.4, 0.06, 2.2, 0, 2.02, -0.35, TRIM)); // roof rails
      p.push(box(w + 0.04, 0.22, 0.25, 0, 0.5, l / 2 - 0.08, TRIM));
      p.push(...wheels(w, 0.4, [1.5, -1.5], 0.32));
      L = lamps(w, 1.0, l / 2 + 0.01, -l / 2 - 0.01, 0.34);
      break;
    }
    case "ev": {
      const l = 4.4, w = 1.85;
      p.push(box(w, 0.55, l, 0, 0.6, 0, WHITE));
      p.push(box(w - 0.08, 0.55, 3.0, 0, 1.15, -0.1, GLASS, 0.9, 0.75)); // glass canopy
      p.push(...wheels(w, 0.33, [1.38, -1.38]));
      // Full-width light bars.
      L = [box(w - 0.2, 0.06, 0.05, 0, 0.82, l / 2 + 0.01, new THREE.Color(0.85, 0.95, 1.0)), box(w - 0.1, 0.07, 0.05, 0, 0.82, -l / 2 - 0.01, new THREE.Color(1, 0.06, 0.05))];
      break;
    }
    case "sports": {
      const l = 4.3, w = 1.9;
      p.push(box(w, 0.45, l, 0, 0.48, 0, WHITE));
      p.push(box(w - 0.3, 0.4, 1.7, 0, 0.9, -0.3, GLASS, 0.6, 0.5));
      p.push(box(w + 0.02, 0.06, 0.35, 0, 0.88, -l / 2 + 0.18, TRIM)); // spoiler
      p.push(box(0.08, 0.2, 0.08, -0.6, 0.76, -l / 2 + 0.2, TRIM), box(0.08, 0.2, 0.08, 0.6, 0.76, -l / 2 + 0.2, TRIM));
      p.push(...wheels(w, 0.33, [1.35, -1.35], 0.3));
      L = lamps(w, 0.55, l / 2 + 0.01, -l / 2 - 0.01, 0.26);
      break;
    }
    case "bus": {
      const l = 10.5, w = 2.4;
      p.push(box(w, 2.3, l, 0, 1.55, 0, WHITE));
      p.push(box(w + 0.02, 0.7, l - 1.2, 0, 2.05, -0.3, GLASS)); // window band
      p.push(box(w - 0.2, 0.95, 0.04, 0, 2.0, l / 2 + 0.01, GLASS)); // windscreen
      p.push(box(w - 0.4, 0.18, 2.2, 0, 2.8, -1, TRIM)); // AC unit
      p.push(box(w + 0.02, 0.12, l, 0, 0.55, 0, TRIM));
      p.push(...wheels(w, 0.5, [3.3, -3.0], 0.36));
      L = lamps(w, 0.85, l / 2 + 0.01, -l / 2 - 0.01, 0.36);
      L.push(box(1.4, 0.22, 0.04, 0, 2.62, l / 2 + 0.02, new THREE.Color(1.0, 0.6, 0.1))); // destination board
      break;
    }
    case "pickup": {
      const l = 5.2, w = 1.9;
      p.push(box(w, 0.7, l, 0, 0.72, 0, WHITE));
      p.push(box(w - 0.08, 0.66, 1.75, 0, 1.4, 0.75, GLASS, 0.45, 0.08));
      p.push(box(w - 0.2, 0.06, 1.2, 0, 1.75, 0.68, WHITE));
      // Open load bed: walls and a tailgate, ribbed floor.
      for (const s of [-1, 1]) p.push(box(0.08, 0.42, 2.25, (s * (w - 0.08)) / 2, 1.27, -1.35, WHITE));
      p.push(box(w, 0.42, 0.08, 0, 1.27, -l / 2 + 0.04, WHITE));
      p.push(box(w - 0.2, 0.04, 2.2, 0, 1.08, -1.35, TRIM));
      p.push(box(w + 0.06, 0.14, 0.2, 0, 0.5, l / 2 - 0.05, TRIM));
      p.push(box(w + 0.06, 0.14, 0.2, 0, 0.5, -l / 2 + 0.05, TRIM));
      p.push(box(0.9, 0.3, 0.06, 0, 0.85, l / 2 + 0.01, RIM)); // grille
      p.push(...wheels(w, 0.4, [1.65, -1.6], 0.3));
      L = lamps(w, 0.95, l / 2 + 0.01, -l / 2 - 0.01);
      break;
    }
    case "van":
    case "coffeevan":
    case "cashvan":
    case "servicevan": {
      // Branded panel vans (no side windows, so the livery has room).
      const l = 4.8, w = 1.85;
      p.push(box(w, 0.75, l, 0, 0.72, 0, WHITE));
      p.push(box(w - 0.04, 0.85, l - 1.1, 0, 1.5, -0.45, WHITE, 0.0, 0.05));
      p.push(box(w - 0.02, 0.6, 1.0, 0, 1.4, l / 2 - 0.95, GLASS, 0.55, 0));
      for (const s of [-1, 1]) p.push(box(0.02, 0.45, 0.55, (s * (w + 0.01)) / 2, 1.55, l / 2 - 1.35, GLASS)); // cab side windows
      p.push(box(0.02, 0.62, 0.02, w / 2 + 0.01, 1.15, -0.1, TRIM)); // sliding-door line
      decal = vanLivery(type, w, l);
      p.push(box(w - 0.3, 0.05, 2.6, 0, 1.96, -0.6, TRIM)); // roof rails
      p.push(box(w + 0.04, 0.14, 0.22, 0, 0.45, l / 2 - 0.08, TRIM));
      p.push(...wheels(w, 0.33, [1.45, -1.55]));
      L = lamps(w, 0.85, l / 2 + 0.01, -l / 2 - 0.01);
      break;
    }
    case "coupe": {
      const l = 4.4, w = 1.85;
      p.push(box(w, 0.52, l, 0, 0.55, 0, WHITE));
      p.push(box(w - 0.14, 0.44, 2.0, 0, 1.02, -0.35, GLASS, 0.75, 0.85));
      p.push(box(w - 0.4, 0.05, 0.7, 0, 1.25, -0.4, WHITE));
      p.push(box(1.0, 0.05, 0.25, 0, 0.92, -l / 2 + 0.15, TRIM)); // lip spoiler
      p.push(box(w + 0.02, 0.12, 0.25, 0, 0.36, l / 2 - 0.1, TRIM));
      p.push(...wheels(w, 0.33, [1.35, -1.3], 0.28));
      L = lamps(w, 0.68, l / 2 + 0.01, -l / 2 - 0.01, 0.26);
      break;
    }
    case "wagon": {
      const l = 4.7, w = 1.82;
      p.push(box(w, 0.6, l, 0, 0.62, 0, WHITE));
      p.push(box(w - 0.1, 0.58, 3.0, 0, 1.21, -0.55, GLASS, 0.6, 0.12));
      p.push(box(w - 0.22, 0.06, 2.5, 0, 1.52, -0.7, WHITE));
      p.push(box(w - 0.5, 0.05, 2.2, 0, 1.57, -0.7, TRIM)); // roof rails
      p.push(box(w + 0.02, 0.16, 0.25, 0, 0.42, l / 2 - 0.1, TRIM));
      p.push(...wheels(w, 0.32, [1.45, -1.4]));
      L = lamps(w, 0.75, l / 2 + 0.01, -l / 2 - 0.01);
      break;
    }
    case "jeep": {
      const l = 4.0, w = 1.85;
      p.push(box(w, 0.8, l, 0, 0.85, 0, WHITE));
      p.push(box(w - 0.06, 0.7, 2.0, 0, 1.6, -0.45, WHITE));
      p.push(box(w - 0.1, 0.62, 0.05, 0, 1.58, 0.56, GLASS)); // upright windscreen
      for (const s of [-1, 1]) p.push(box(0.03, 0.42, 1.6, (s * w) / 2, 1.65, -0.4, GLASS));
      for (const s of [-1, 1]) p.push(box(0.22, 0.1, l - 0.6, (s * (w + 0.2)) / 2, 0.58, 0, TRIM)); // side steps
      p.push(box(w + 0.1, 0.22, 0.18, 0, 0.55, l / 2 + 0.05, TRIM));
      p.push(box(1.1, 0.35, 0.06, 0, 1.0, l / 2 + 0.01, TRIM)); // slotted grille
      const spare = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 14);
      spare.rotateX(Math.PI / 2);
      spare.translate(0, 1.15, -l / 2 - 0.14);
      p.push(colorize(spare, TYRE));
      p.push(...wheels(w, 0.4, [1.25, -1.3], 0.32));
      L = lamps(w, 1.0, l / 2 + 0.06, -l / 2 - 0.01, 0.28);
      break;
    }
    case "taxi": {
      const l = 4.4, w = 1.78;
      p.push(box(w, 0.6, l, 0, 0.6, 0, WHITE));
      p.push(box(w - 0.1, 0.55, 2.3, 0, 1.17, -0.2, GLASS, 0.55, 0.45));
      p.push(box(w - 0.3, 0.05, 1.3, 0, 1.47, -0.25, WHITE));
      p.push(box(w + 0.02, 0.1, l - 0.4, 0, 0.75, 0, new THREE.Color(0.1, 0.1, 0.1))); // black band
      p.push(box(0.75, 0.2, 0.3, 0, 1.6, -0.25, WHITE)); // roof sign
      p.push(...wheels(w, 0.31, [1.35, -1.35]));
      L = lamps(w, 0.72, l / 2 + 0.01, -l / 2 - 0.01);
      decal = {
        w: 256,
        h: 64,
        draw: (c, W, H) => {
          c.fillStyle = "#f6e27a";
          c.fillRect(0, 0, W, H);
          c.fillStyle = "#111";
          c.font = `900 ${H * 0.7}px ${FONT}`;
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillText("TAXI", W / 2, H / 2 + 2);
        },
        geo: quads([
          { w: 0.72, h: 0.18, x: 0, y: 1.6, z: -0.25 + 0.152, ry: 0, v0: 0, v1: 1 },
          { w: 0.72, h: 0.18, x: 0, y: 1.6, z: -0.25 - 0.152, ry: Math.PI, v0: 0, v1: 1 },
        ]),
      };
      break;
    }
    case "schoolvan": {
      const l = 5.6, w = 2.0;
      p.push(box(w, 0.8, l, 0, 0.78, 0, WHITE));
      p.push(box(w - 0.02, 1.05, l - 1.0, 0, 1.7, -0.5, WHITE));
      p.push(box(w - 0.04, 0.7, 0.9, 0, 1.5, l / 2 - 0.75, GLASS, 0.5, 0));
      for (const s of [-1, 1]) for (let k = 0; k < 4; k++) p.push(box(0.02, 0.5, 0.82, (s * (w + 0.01)) / 2, 1.9, 1.05 - k * 0.95, GLASS));
      for (const s of [-1, 1]) p.push(box(0.03, 0.08, l - 0.3, (s * (w + 0.02)) / 2, 1.25, 0, new THREE.Color(0.08, 0.08, 0.08))); // black rub strip
      p.push(box(w + 0.06, 0.16, 0.25, 0, 0.45, l / 2 - 0.08, TRIM));
      p.push(box(w + 0.06, 0.16, 0.25, 0, 0.45, -l / 2 + 0.08, TRIM));
      p.push(...wheels(w, 0.36, [1.75, -1.85], 0.3));
      L = lamps(w, 0.9, l / 2 + 0.01, -l / 2 - 0.01);
      L.push(box(0.2, 0.12, 0.05, -0.7, 2.28, l / 2 - 0.3, new THREE.Color(1.0, 0.55, 0.05)), box(0.2, 0.12, 0.05, 0.7, 2.28, l / 2 - 0.3, new THREE.Color(1.0, 0.55, 0.05)));
      decal = {
        w: 1024,
        h: 256,
        draw: (c, W, H) => {
          // Top band: the school's name; bottom band: SCHOOL VAN.
          c.fillStyle = "#f2b705";
          c.fillRect(0, 0, W, H);
          c.fillStyle = "#13294b";
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.font = `800 ${H * 0.2}px ${FONT}`;
          c.fillText("MOUNT LITERA", W / 2, H * 0.14);
          c.font = `700 ${H * 0.14}px ${FONT}`;
          c.fillText("INTERNATIONAL SCHOOL", W / 2, H * 0.34);
          c.fillStyle = "#111";
          c.fillRect(0, H * 0.5, W, H * 0.5);
          c.fillStyle = "#f2b705";
          c.font = `900 ${H * 0.3}px ${FONT}`;
          c.fillText("SCHOOL VAN", W / 2, H * 0.76);
        },
        geo: quads([
          { w: 3.2, h: 0.62, x: w / 2 + 0.015, y: 1.0 + 0.0, z: -0.3, ry: Math.PI / 2, v0: 0.5, v1: 1 },
          { w: 3.2, h: 0.62, x: -w / 2 - 0.015, y: 1.0, z: -0.3, ry: -Math.PI / 2, v0: 0.5, v1: 1 },
          { w: 1.9, h: 0.5, x: 0, y: 1.62, z: -l / 2 - 0.015, ry: Math.PI, v0: 0, v1: 0.5 },
          { w: 1.6, h: 0.28, x: 0, y: 2.12, z: l / 2 - 0.97, ry: 0, v0: 0.5, v1: 1 },
        ]),
      };
      break;
    }
    case "scooter": {
      // A delivery rider on a scooter with an insulated Grabito box.
      const orange = new THREE.Color(1.0, 0.42, 0.1);
      const dark = new THREE.Color(0.12, 0.12, 0.14);
      p.push(box(0.36, 0.3, 1.3, 0, 0.45, -0.1, new THREE.Color(0.92, 0.92, 0.9)));
      p.push(box(0.32, 0.5, 0.3, 0, 0.75, 0.48, new THREE.Color(0.92, 0.92, 0.9), 0.12, 0));
      p.push(box(0.06, 0.55, 0.06, 0, 1.05, 0.55, dark)); // steering column
      p.push(box(0.62, 0.04, 0.04, 0, 1.3, 0.55, dark)); // handlebar
      p.push(box(0.34, 0.12, 0.55, 0, 0.66, -0.25, dark)); // seat
      for (const z of [0.62, -0.65]) {
        const t = new THREE.CylinderGeometry(0.24, 0.24, 0.12, 14);
        t.rotateZ(Math.PI / 2);
        t.translate(0, 0.24, z);
        p.push(colorize(t, TYRE));
      }
      p.push(box(0.5, 0.44, 0.48, 0, 1.08, -0.62, orange)); // delivery box
      p.push(box(0.52, 0.04, 0.5, 0, 1.31, -0.62, new THREE.Color(0.85, 0.3, 0.05)));
      // Rider: legs, torso in the Grabito orange jacket, arms to the bars, helmet.
      if (opts.rider !== false) {
      for (const s of [-1, 1]) {
        p.push(box(0.13, 0.13, 0.5, s * 0.12, 0.78, 0.0, new THREE.Color(0.15, 0.17, 0.22)));
        p.push(box(0.12, 0.4, 0.13, s * 0.12, 0.58, 0.26, new THREE.Color(0.15, 0.17, 0.22)));
        p.push(box(0.1, 0.1, 0.42, s * 0.2, 1.22, 0.3, orange));
      }
      p.push(box(0.38, 0.55, 0.24, 0, 1.12, -0.2, orange, 0.0, 0.0));
      const head = new THREE.SphereGeometry(0.15, 14, 10);
      head.translate(0, 1.56, -0.12);
      p.push(colorize(head, orange));
      p.push(box(0.22, 0.08, 0.06, 0, 1.55, 0.02, GLASS)); // visor
      }
      L = [box(0.16, 0.1, 0.04, 0, 0.95, 0.66, new THREE.Color(1, 0.95, 0.82)), box(0.18, 0.08, 0.04, 0, 0.62, -0.78, new THREE.Color(1, 0.08, 0.05))];
      decal = {
        w: 256,
        h: 128,
        draw: (c, W, H) => {
          c.fillStyle = "#ff6a1a";
          c.fillRect(0, 0, W, H);
          c.fillStyle = "#fff";
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.font = `900 ${H * 0.36}px ${FONT}`;
          c.fillText("grabito", W / 2, H * 0.45);
          c.font = `600 ${H * 0.14}px ${FONT}`;
          c.fillText("food in 20 min", W / 2, H * 0.78);
        },
        geo: quads([
          { w: 0.46, h: 0.3, x: 0.252, y: 1.08, z: -0.62, ry: Math.PI / 2, v0: 0, v1: 1 },
          { w: 0.46, h: 0.3, x: -0.252, y: 1.08, z: -0.62, ry: -Math.PI / 2, v0: 0, v1: 1 },
          { w: 0.46, h: 0.3, x: 0, y: 1.08, z: -0.862, ry: Math.PI, v0: 0, v1: 1 },
        ]),
      };
      break;
    }
    case "patrol": {
      const l = 4.6, w = 1.85;
      const blue = new THREE.Color(0.08, 0.2, 0.55);
      p.push(box(w, 0.6, l, 0, 0.6, 0, WHITE));
      p.push(box(w + 0.02, 0.16, l - 0.3, 0, 0.66, 0, blue));
      p.push(box(w - 0.12, 0.55, 2.3, 0, 1.17, -0.15, GLASS, 0.6, 0.5));
      p.push(box(w - 0.3, 0.05, 1.3, 0, 1.46, -0.2, WHITE));
      p.push(box(1.2, 0.1, 0.3, 0, 1.53, -0.15, TRIM)); // light bar base
      p.push(box(w + 0.1, 0.18, 0.2, 0, 0.45, l / 2 + 0.02, TRIM)); // push bar
      p.push(...wheels(w, 0.32, [1.45, -1.45]));
      L = lamps(w, 0.72, l / 2 + 0.01, -l / 2 - 0.01);
      L.push(box(0.55, 0.12, 0.26, -0.3, 1.63, -0.15, new THREE.Color(1, 0.1, 0.1)), box(0.55, 0.12, 0.26, 0.3, 1.63, -0.15, new THREE.Color(0.15, 0.35, 1)));
      decal = {
        w: 512,
        h: 128,
        draw: (c, W, H) => {
          c.fillStyle = "#ffffff";
          c.fillRect(0, 0, W, H);
          c.fillStyle = "#14337a";
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.font = `900 ${H * 0.5}px ${FONT}`;
          c.fillText("POLICE", W / 2, H * 0.42);
          c.font = `700 ${H * 0.16}px ${FONT}`;
          c.fillText("NEW TOWN · DIAL 112", W / 2, H * 0.82);
        },
        geo: quads([
          { w: 1.5, h: 0.36, x: w / 2 + 0.015, y: 0.95, z: -0.3, ry: Math.PI / 2, v0: 0, v1: 1 },
          { w: 1.5, h: 0.36, x: -w / 2 - 0.015, y: 0.95, z: -0.3, ry: -Math.PI / 2, v0: 0, v1: 1 },
        ]),
      };
      break;
    }
    case "ambulance": {
      const l = 5.6, w = 2.1;
      const red = new THREE.Color(0.85, 0.1, 0.1);
      p.push(box(w, 0.75, 1.6, 0, 0.75, l / 2 - 0.8, WHITE));
      p.push(box(w - 0.1, 0.6, 1.0, 0, 1.4, l / 2 - 1.1, GLASS, 0.4, 0));
      p.push(box(w + 0.04, 2.1, 3.9, 0, 1.4, -0.85, WHITE));
      p.push(box(w + 0.06, 0.25, 3.92, 0, 1.25, -0.85, red));
      p.push(...wheels(w, 0.38, [1.8, -1.9], 0.32));
      L = lamps(w, 0.85, l / 2 + 0.01, -l / 2 - 0.01);
      break;
    }
    case "fire": {
      const l = 7.6, w = 2.4;
      const chrome = new THREE.Color(0.8, 0.8, 0.82);
      p.push(box(w, 1.6, 2.1, 0, 1.4, l / 2 - 1.05, WHITE));
      p.push(box(w - 0.1, 0.7, 0.05, 0, 1.75, l / 2 + 0.01, GLASS));
      p.push(box(w, 1.7, 5.3, 0, 1.45, -1.1, WHITE));
      p.push(box(0.5, 0.25, 5.0, 0, 2.45, -1.2, chrome)); // ladder
      p.push(box(w + 0.04, 0.12, l, 0, 0.75, 0, chrome));
      p.push(...wheels(w, 0.5, [2.4, -1.8, -3.0], 0.4));
      L = lamps(w, 0.95, l / 2 + 0.01, -l / 2 - 0.01, 0.36);
      break;
    }
    case "police": {
      const l = 4.6, w = 1.85;
      p.push(box(w, 0.6, l, 0, 0.6, 0, WHITE));
      p.push(box(w + 0.02, 0.32, 2.2, 0, 0.62, -0.1, new THREE.Color(0.95, 0.95, 0.95)));
      p.push(box(w - 0.12, 0.55, 2.3, 0, 1.17, -0.15, GLASS, 0.6, 0.5));
      p.push(...wheels(w, 0.32, [1.45, -1.45]));
      L = lamps(w, 0.72, l / 2 + 0.01, -l / 2 - 0.01);
      break;
    }
  }
  return { body: mergeParts(p), lights: mergeParts(L), decal };
}

/** Pick a vehicle type according to fleet shares (deterministic per id). */
export function pickVehicle(seed: number): VehicleSpec {
  const r = (Math.sin(seed * 12.9898) * 43758.5453) % 1;
  let x = Math.abs(r);
  for (const v of VEHICLES) {
    if (x < v.share) return v;
    x -= v.share;
  }
  return VEHICLES[0];
}
