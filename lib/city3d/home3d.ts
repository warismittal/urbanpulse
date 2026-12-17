/**
 * Waris Palace: a white neoclassical residence (a cross between Buckingham
 * Palace and the White House) on the lantern-square block opposite the
 * museum's west gate.
 *
 * Outside: gold-tipped iron railings between stone piers, a pair of grand
 * double gates that swing open for the family car, the delivery rider and
 * you, a gatehouse guard, a tiered fountain whose water falls drop by drop,
 * a car park with the family's cars, lawns, hedges and lanterns. The house
 * has a two-storey Ionic portico with a pediment and a balcony, pedimented
 * windows, quoins, a balustraded parapet, chimneys, split AC units and
 * rooftop condensers with spinning fans, a helipad with a helicopter that
 * takes off and lands, and the national flag.
 *
 * Inside (walk in through the front door): a marble entrance hall with a
 * grand staircase; living room, kitchen, dining room and a security room on
 * the ground floor; master bedroom, bathroom, study and home gym upstairs.
 * People live there: someone scrolls their phone on the sofa, the chef cooks
 * with steam rising off the pan, two people eat dinner, the guard watches the
 * CCTV wall, someone sleeps, someone showers behind frosted glass and someone
 * reads the newspaper. The roof and upper floor lift away when you walk in
 * (or in live ops, X-ray view), like a dollhouse.
 *
 * Security: five CCTV cameras; four of them feed a live wall of monitors in
 * the security room (rendered from the cameras' own viewpoints) and the
 * live-ops panel, with motion events logged as they happen.
 */
import * as THREE from "three";
import { Mirror } from "./mirror3d";
import { Avatar, type AvatarLook, type AvatarState } from "./avatar3d";
import type { Rect } from "./amenities3d";
import type { CityEngine } from "./engine";
import { at, canvasTexture, tint, type Part } from "./parts";
import { patchFoliage } from "./shaders";
import { Vision, type VisionTarget } from "./vision";
import { supercar } from "./supercar";
import { buildVehicle, mergeParts } from "./vehicles";

type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;
type Level = "site" | "L0" | "L1" | "roof";
type Mat = "stone" | "trim" | "marble" | "wood" | "fabric" | "metal" | "gold" | "glow" | "grass" | "pavement" | "dark" | "leaf" | "bloom";

const WHITE = "#f1ede3";
const CREAM = "#e6dfcf";
const STONE = "#d9d2c2";
const GOLD = "#d4a548";
const IRON = "#16191d";
const F_SERIF = "'Playfair Display', Georgia, serif";
const F_SANS = "Inter, Helvetica, Arial, sans-serif";

/** Residents and what they are doing. */
export interface Resident {
  id: string;
  name: string;
  room: string;
  doing: string;
  avatar: Avatar;
  state: AvatarState;
  level: "L0" | "L1" | "site";
}

/** One CCTV camera and its live picture. */
export interface Feed {
  name: string;
  cam: THREE.PerspectiveCamera;
  rt: THREE.WebGLRenderTarget | null;
  canvas: HTMLCanvasElement | null;
  pan: number;
  base: number;
  pos: THREE.Vector3;
  look: THREE.Vector3;
}

interface Mover {
  stop?: number;
  obj: THREE.Object3D;
  path: [number, number][];
  speed: number;
  d: number;
  total: number;
  lens: number[];
}

export class Home {
  group = new THREE.Group();
  /** Meshes you can walk on and bump into. */
  meshes: THREE.Mesh[] = [];
  levels: Record<Level, THREE.Group> = { site: new THREE.Group(), L0: new THREE.Group(), L1: new THREE.Group(), roof: new THREE.Group() };
  residents: Resident[] = [];
  /** Things you can do at home: where to sit / stand / lie, and the pose. */
  actSpots: Record<
    string,
    {
      x: number;
      y: number;
      z: number;
      yaw: number;
      state: AvatarState;
      /** Lying on your back (true) / face down ("prone"). */
      lie?: boolean | "prone";
      /** Something in your hands for it. */
      prop?: "barbell" | "dumbbells";
      stand: { x: number; z: number };
      label: string;
    }
  > = {};
  /** Set by the ride while you're in the shower (the water runs). */
  showering: { x: number; z: number } | null = null;
  feeds: Feed[] = [];
  log: { at: string; text: string }[] = [];
  /** 0: whole house; 1: roof off; 2: roof and upper floor off. */
  xray = 0;
  /** Where you are while walking (set by the ride), for the automatic cut-away. */
  player: { x: number; y: number; z: number } | null = null;
  /** Live ops wants the CCTV pictures. */
  feedsWanted = false;
  /** Object detection on the feeds (YOLOv8 via ONNX when the model is served, else the scene tracker). */
  vision: Vision | null = null;
  /** Other things the cameras can see (traffic outside the gate, the pet), set by the city / ride. */
  extraTargets: (() => VisionTarget[]) | null = null;
  /** Latest detections per feed (for the panel's list). */
  detections: Record<string, { cls: string; conf: number; track: number }[]> = {};
  gateOpen = 0;
  gateHold = 0;
  acTemp = 23;
  /** House services you can use (from the ride panel). */
  lightsOn = true;
  acOn = true;
  private acManual = false;
  private offs = { car: 0, rider: 0, heli: 0 };
  private req: { car?: boolean; rider?: boolean; heli?: boolean } = {};
  name = "Waris Palace";
  centre: { x: number; z: number };
  heli = { x: 0, y: 0, z: 0, phase: "On the helipad", speed: 0 };
  car = { x: 0, z: 0, doing: "Parked" };
  rider = { x: 0, z: 0, doing: "Out on deliveries", visible: false };

  private parts = new Map<string, Part[]>();
  private mats: Record<Mat, THREE.Material>;
  private glassMat: THREE.MeshStandardMaterial;
  private frosted: THREE.MeshStandardMaterial;
  private screens: THREE.MeshBasicMaterial[] = [];
  private winGlow: THREE.MeshStandardMaterial;
  private lights: THREE.PointLight[] = [];
  private lift = -1;
  private leaves: THREE.Object3D[] = [];
  private fans: THREE.Object3D[] = [];
  private rotor!: THREE.Object3D;
  private tailRotor!: THREE.Object3D;
  private heliObj!: THREE.Group;
  private beacon!: THREE.Mesh;
  private flag!: THREE.Mesh;
  private flagBase!: Float32Array;
  private carObj!: THREE.Object3D;
  private riderObj!: THREE.Object3D;
  private carMover!: Mover;
  private riderMover!: Mover;
  private drops!: THREE.InstancedMesh;
  private drop: { p: THREE.Vector3; v: THREE.Vector3; stage: number }[] = [];
  private ripples: THREE.Mesh[] = [];
  private shower!: THREE.InstancedMesh;
  private showerDrops: THREE.Vector3[] = [];
  private steam: THREE.Mesh[] = [];
  private camMeshes: THREE.Object3D[] = [];
  private lastT = -1;
  private feedT = 0;
  private feedI = 0;
  private buf: Uint8Array | null = null;
  news!: THREE.Mesh;
  private tmp = new THREE.Object3D();

  // Layout.
  private X0: number;
  private X1: number;
  private Z0: number;
  private Z1: number;
  private CZ: number;
  private px0: number;
  private px1: number;
  private pz0: number;
  private pz1: number;
  private fx: number;
  private readonly FL0 = 0.9;
  private readonly FH = 3.8;
  private readonly FL1 = 4.7;
  private readonly TOP = 8.5;

  constructor(private engine: CityEngine, r: Rect) {
    this.X0 = r.x0;
    this.X1 = r.x1;
    this.Z0 = r.z0;
    this.Z1 = r.z1;
    this.CZ = (r.z0 + r.z1) / 2;
    this.px0 = r.x1 - 15.4;
    this.px1 = r.x1 - 1.9;
    this.pz0 = this.CZ - 12;
    this.pz1 = this.CZ + 12;
    this.fx = (r.x0 + 0.7 + this.px0 - 3.2) / 2;
    this.centre = { x: (r.x0 + r.x1) / 2, z: this.CZ };

    const v = (rough: number, metal: number, name = "") => {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal });
      m.name = name;
      return m;
    };
    this.mats = {
      stone: v(0.82, 0.02),
      trim: v(0.6, 0.02),
      marble: v(0.18, 0.05),
      wood: v(0.55, 0.05),
      fabric: v(0.95, 0),
      metal: v(0.32, 0.85),
      gold: v(0.28, 1),
      glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      grass: v(0.95, 0, "grass"),
      pavement: v(0.85, 0, "pavement"),
      dark: v(0.5, 0.3),
      leaf: v(0.9, 0, "leaf"),
      bloom: v(0.8, 0, "bloom"),
    };
    // Garden trees and flowers move in the breeze; leaves get the city's greens.
    (this.mats.leaf as THREE.MeshStandardMaterial).flatShading = true;
    patchFoliage(this.mats.leaf, { base: 0.5 });
    patchFoliage(this.mats.bloom, { base: 0.1, sway: 0.6, recolor: false });
    this.glassMat = new THREE.MeshStandardMaterial({ color: "#3a4d5c", roughness: 0.06, metalness: 0.5, transparent: true, opacity: 0.45, depthWrite: false, emissive: "#ffcf8a", emissiveIntensity: 0 });
    this.winGlow = this.glassMat;
    this.frosted = new THREE.MeshStandardMaterial({ color: "#dfe9ee", roughness: 0.3, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide });
    for (const l of Object.values(this.levels)) this.group.add(l);

    this.site();
    this.palace();
    this.interior();
    this.roof();
    this.people();
    this.vehicles();
    this.cctv();
    this.flush();
    this.note("Security system armed — 5 cameras online");
  }

  /* ------------------------------------------------------------ helpers */

  private add(level: Level, mat: Mat, g: Part) {
    const k = level + ":" + mat;
    let a = this.parts.get(k);
    if (!a) this.parts.set(k, (a = []));
    a.push(g);
  }
  private bx(level: Level, mat: Mat, w: number, h: number, d: number, x: number, y: number, z: number, c: string, ry = 0) {
    if (w <= 0 || h <= 0 || d <= 0) return;
    const g = new THREE.BoxGeometry(w, h, d);
    if (ry) g.rotateY(ry);
    this.add(level, mat, tint(at(g, x, y, z), c));
  }
  /** Box by its corners (x0..x1, y0..y1, z0..z1). */
  private bb(level: Level, mat: Mat, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: string) {
    this.bx(level, mat, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, c);
  }
  private cy(level: Level, mat: Mat, rt: number, rb: number, h: number, x: number, y: number, z: number, c: string, seg = 24) {
    this.add(level, mat, tint(at(new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z), c));
  }
  private sp(level: Level, mat: Mat, r: number, x: number, y: number, z: number, c: string, sx = 1, sy = 1, sz = 1, seg = 20) {
    const g = new THREE.SphereGeometry(r, seg, Math.max(8, seg * 0.6));
    g.scale(sx, sy, sz);
    this.add(level, mat, tint(at(g, x, y, z), c));
  }
  private lathe(level: Level, mat: Mat, pts: [number, number][], x: number, y: number, z: number, c: string, seg = 24) {
    this.add(level, mat, tint(at(new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), seg), x, y, z), c));
  }
  private pic(level: Level, draw: Draw, tw: number, th: number, w: number, h: number, x: number, y: number, z: number, ry: number, glow = 0) {
    const t = canvasTexture(tw, th, draw);
    const m = glow ? new THREE.MeshBasicMaterial({ map: t, toneMapped: false }) : new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    p.position.set(x, y, z);
    p.rotation.y = ry;
    this.levels[level].add(p);
    return p;
  }
  private flush() {
    for (const [k, parts] of this.parts) {
      const [level, mat] = k.split(":") as [Level, Mat];
      const mesh = new THREE.Mesh(mergeParts(parts), this.mats[mat]);
      mesh.castShadow = mat !== "glow" && mat !== "grass" && mat !== "pavement";
      mesh.receiveShadow = true;
      this.levels[level].add(mesh);
      if (mat !== "glow") this.meshes.push(mesh);
    }
    this.parts.clear();
  }
  private note(text: string) {
    const h = this.engine.hour ?? 12;
    const hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
    this.log.unshift({ at: `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`, text });
    if (this.log.length > 12) this.log.pop();
  }

  /* ------------------------------------------------------------- grounds */

  private site() {
    const { X0, X1, Z0, Z1, CZ, fx } = this;
    const S: Level = "site";
    // Lawn over the whole plot, paths and the forecourt on top.
    this.bb(S, "grass", X0, X1, 0, 0.24, Z0, Z1, "#5f9a45");
    for (let k = 0; k < 40; k++) {
      // Mown stripes: alternate shades.
      const z = Z0 + 0.5 + k * ((Z1 - Z0 - 1) / 40);
      if (k % 2) this.bb(S, "grass", X0 + 0.8, this.px0 - 3.5, 0.24, 0.245, z, z + (Z1 - Z0 - 1) / 40, "#6aa64e");
    }
    // Forecourt: a paved ring round the fountain, linking gate, portico and car park.
    const ring = new THREE.RingGeometry(3.2, 5.7, 64, 1);
    ring.rotateX(-Math.PI / 2);
    this.add(S, "pavement", tint(at(new THREE.CylinderGeometry(5.7, 5.7, 0.06, 64), fx, 0.27, CZ), "#cfc6b4"));
    this.add(S, "pavement", tint(at(ring, fx, 0.305, CZ), "#bdb3a0"));
    this.bb(S, "pavement", X0 + 0.7, fx, 0.24, 0.3, CZ - 2.9, CZ + 2.9, "#cfc6b4"); // gateway apron
    this.bb(S, "pavement", fx, this.px0 - 3.0, 0.24, 0.3, CZ - 4.6, CZ + 4.6, "#cfc6b4"); // to the portico
    // Car park (south) with bay lines.
    const cz0 = Z0 + 1.2, cz1 = Z0 + 7.6;
    this.bb(S, "pavement", X0 + 1.2, this.px0 - 0.5, 0.24, 0.3, cz0, cz1, "#55595f");
    this.bb(S, "pavement", fx - 2.5, fx + 2.5, 0.24, 0.3, cz1 - 0.1, CZ - 4.5, "#55595f");
    for (let k = 0; k <= 4; k++) this.bb(S, "pavement", X0 + 2 + k * 3.1 - 0.05, X0 + 2 + k * 3.1 + 0.05, 0.3, 0.31, cz0 + 0.3, cz0 + 5.2, "#f2f2ee");
    // A pergola over the car park.
    for (let k = 0; k <= 4; k++)
      for (const z of [cz0 + 0.3, cz0 + 5.2]) this.bx(S, "wood", 0.18, 2.6, 0.18, X0 + 2 + k * 3.1, 1.55, z, "#6b4a31");
    for (let k = 0; k < 18; k++) this.bx(S, "wood", 0.1, 0.12, 5.4, X0 + 1.9 + k * 0.72, 2.9, cz0 + 2.75, "#7a5638");
    for (const z of [cz0 + 0.3, cz0 + 5.2]) this.bx(S, "wood", 12.8, 0.2, 0.2, X0 + 8.2, 2.78, z, "#6b4a31");
    // Paths round the house.
    this.bb(S, "pavement", this.px0 - 0.6, this.px1 + 0.6, 0.24, 0.3, this.pz0 - 1.2, this.pz0, "#d6cdbb");
    this.bb(S, "pavement", this.px0 - 0.6, this.px1 + 0.6, 0.24, 0.3, this.pz1, this.pz1 + 1.2, "#d6cdbb");
    this.bb(S, "pavement", this.px1, X1 - 0.8, 0.24, 0.3, this.pz0, this.pz1, "#d6cdbb");
    // Garden (north): hedges, flower beds, a gazebo and trees.
    const gz0 = CZ + 6.5, gz1 = Z1 - 1.2;
    for (const [x0, x1, z0, z1] of [[X0 + 1.4, this.px0 - 1.5, gz1 - 0.6, gz1], [X0 + 1.4, X0 + 2, gz0, gz1]] as [number, number, number, number][]) this.bb(S, "fabric", x0, x1, 0.24, 1.1, z0, z1, "#2f5e2b");
    for (let k = 0; k < 6; k++) {
      const x = X0 + 3.5 + k * 1.8;
      this.bb(S, "grass", x - 0.7, x + 0.7, 0.24, 0.42, gz0 + 0.4, gz0 + 1.3, "#5a3d2a");
      for (let j = 0; j < 6; j++) this.sp(S, "bloom", 0.13, x - 0.55 + j * 0.22, 0.5, gz0 + 0.6 + (j % 2) * 0.4, ["#e2416b", "#f2c230", "#ffffff", "#b07ad9", "#ff7a2f"][(k + j) % 5], 1, 1, 1, 8);
    }
    // Gazebo.
    const gx = X0 + 6, gzc = gz1 - 3.2;
    this.cy(S, "trim", 1.9, 2.0, 0.3, gx, 0.39, gzc, WHITE, 32);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      this.cy(S, "trim", 0.08, 0.09, 2.5, gx + Math.cos(a) * 1.7, 1.79, gzc + Math.sin(a) * 1.7, WHITE, 12);
    }
    this.add(S, "trim", tint(at(new THREE.ConeGeometry(2.25, 1.3, 32, 1), gx, 3.6, gzc), "#4f7f6a"));
    this.sp(S, "gold", 0.12, gx, 4.35, gzc, GOLD);
    // Trees in several greens.
    const greens = ["#2f6b2c", "#3f7f33", "#4f8f3a", "#5c9a3f", "#6aa84a"];
    const tree = (x: number, z: number, s: number, i: number) => {
      this.cy(S, "wood", 0.14 * s, 0.2 * s, 2.2 * s, x, 1.1 * s + 0.24, z, "#5b4029", 10);
      for (let k = 0; k < 5; k++) {
        const a = k * 1.3 + i, rr = k ? 0.7 * s : 0;
        const c = greens[(i + k) % greens.length];
        this.sp(S, "leaf", (k ? 0.9 : 1.2) * s, x + Math.cos(a) * rr, (2.7 + (k ? 0.3 * Math.sin(a * 2) : 0.6)) * s, z + Math.sin(a) * rr, c, 1, 0.85, 1, 12);
      }
      // Smaller leaf clusters round the crown for a fuller, more detailed canopy.
      for (let k = 0; k < 9; k++) {
        const a = k * 0.7 + i * 1.9, rr = (0.95 + (k % 3) * 0.18) * s;
        this.sp(S, "leaf", (0.38 + (k % 2) * 0.12) * s, x + Math.cos(a) * rr, (2.3 + (k % 4) * 0.42) * s, z + Math.sin(a) * rr, greens[(k + i + 2) % greens.length], 1, 0.8, 1, 8);
      }
      this.sp(S, "leaf", 0.45 * s, x + 0.3 * s, 3.6 * s, z - 0.2 * s, "#9cc35a", 1, 0.7, 1, 10); // sunlit top
    };
    [[X0 + 2.2, Z0 + 9.5, 1.0], [X0 + 2.4, Z1 - 2.6, 1.1], [this.px0 - 2.4, Z1 - 2.2, 0.9], [X1 - 1.4, Z0 + 1.6, 0.8], [X1 - 1.4, Z1 - 1.6, 0.8], [this.px0 - 2.2, Z0 + 9.8, 0.85]].forEach(([x, z, s], i) => tree(x, z, s, i));
    // Lantern posts along the forecourt.
    for (const [x, z] of [[X0 + 2.5, CZ - 3.6], [X0 + 2.5, CZ + 3.6], [this.px0 - 4, CZ - 5.2], [this.px0 - 4, CZ + 5.2], [fx, CZ - 6.4], [fx, CZ + 6.4]]) {
      this.cy(S, "metal", 0.06, 0.09, 3.2, x, 1.85, z, IRON, 10);
      this.cy(S, "metal", 0.16, 0.12, 0.2, x, 0.34, z, IRON, 10);
      this.cy(S, "glow", 0.16, 0.12, 0.42, x, 3.66, z, "#ffd38a", 12);
      this.add(S, "metal", tint(at(new THREE.ConeGeometry(0.24, 0.22, 12), x, 3.98, z), IRON));
    }
    this.fence();
    this.fountain();
  }

  private fence() {
    const { X0, X1, Z0, Z1, CZ } = this;
    const S: Level = "site";
    const fx0 = X0 + 0.7, fx1 = X1 - 0.7, fz0 = Z0 + 0.7, fz1 = Z1 - 0.7;
    const gate = 2.8;
    const pier = (x: number, z: number, big = false) => {
      const w = big ? 0.85 : 0.55, h = big ? 3.3 : 1.9;
      this.bx(S, "stone", w, h, w, x, 0.24 + h / 2, z, STONE);
      this.bx(S, "trim", w + 0.14, 0.14, w + 0.14, x, 0.24 + h + 0.07, z, WHITE);
      this.bx(S, "trim", w + 0.1, 0.2, w + 0.1, x, 0.34, z, WHITE);
      if (big) {
        this.lathe(S, "gold", [[0, 0], [0.22, 0.04], [0.3, 0.25], [0.18, 0.5], [0.12, 0.62], [0.2, 0.75], [0, 0.85]], x, 0.24 + h + 0.14, z, GOLD, 20);
      } else this.sp(S, "gold", 0.1, x, 0.24 + h + 0.24, z, GOLD, 1, 1, 1, 10);
    };
    const run = (ax: "x" | "z", c: number, a0: number, a1: number) => {
      const n = Math.max(1, Math.round((a1 - a0) / 3.4));
      for (let k = 0; k <= n; k++) {
        const a = a0 + ((a1 - a0) * k) / n;
        if (ax === "x") pier(a, c);
        else pier(c, a);
        if (k === n) break;
        const b0 = a + 0.3, b1 = a0 + ((a1 - a0) * (k + 1)) / n - 0.3;
        const len = b1 - b0, mid = (b0 + b1) / 2;
        // Low wall, rails and gold-tipped bars.
        if (ax === "x") {
          this.bx(S, "stone", len, 0.5, 0.4, mid, 0.49, c, STONE);
          for (const y of [0.85, 1.65]) this.bx(S, "metal", len, 0.05, 0.04, mid, y, c, IRON);
        } else {
          this.bx(S, "stone", 0.4, 0.5, len, c, 0.49, mid, STONE);
          for (const y of [0.85, 1.65]) this.bx(S, "metal", 0.04, 0.05, len, c, y, mid, IRON);
        }
        for (let t = b0 + 0.08; t < b1; t += 0.16) {
          const [x, z] = ax === "x" ? [t, c] : [c, t];
          this.bx(S, "metal", 0.03, 1.15, 0.03, x, 1.3, z, IRON);
          this.add(S, "gold", tint(at(new THREE.ConeGeometry(0.035, 0.12, 6), x, 1.94, z), GOLD));
        }
      }
    };
    run("x", fz0, fx0, fx1);
    run("x", fz1, fx0, fx1);
    run("z", fx1, fz0, fz1);
    run("z", fx0, fz0, CZ - gate - 0.45);
    run("z", fx0, CZ + gate + 0.45, fz1);
    // Gate piers with lanterns and the house name.
    for (const s of [-1, 1]) {
      pier(fx0, CZ + s * (gate + 0.45), true);
      this.cy(S, "glow", 0.13, 0.1, 0.38, fx0 - 0.55, 2.4, CZ + s * (gate + 0.45), "#ffd690", 12);
      this.bx(S, "metal", 0.28, 0.04, 0.04, fx0 - 0.42, 2.62, CZ + s * (gate + 0.45), IRON);
    }
    this.pic("site", plaque, 512, 160, 0.78, 0.25, fx0 - 0.43, 2.3, CZ - gate - 0.45, -Math.PI / 2);
    this.pic("site", plaque, 512, 160, 0.78, 0.25, fx0 - 0.43, 2.3, CZ + gate + 0.45, -Math.PI / 2);
    // The double gates: two ornate leaves hinged at the piers.
    for (const s of [-1, 1]) {
      const hinge = new THREE.Group();
      hinge.position.set(fx0, 0.24, CZ + s * gate);
      const p: Part[] = [];
      const B = (w: number, h: number, d: number, x: number, y: number, z: number, c: string) => p.push(tint(at(new THREE.BoxGeometry(w, h, d), x, y, z), c));
      const L = -s * gate; // leaf runs from the hinge towards the centre line
      B(0.08, 0.1, Math.abs(L), 0, 0.25, L / 2, IRON);
      B(0.08, 0.1, Math.abs(L), 0, 1.4, L / 2, IRON);
      B(0.08, 0.1, Math.abs(L), 0, 2.3, L / 2, IRON);
      B(0.1, 2.7, 0.1, 0, 1.4, 0, IRON);
      B(0.1, 2.5, 0.1, 0, 1.3, L, IRON);
      const n = 16;
      for (let k = 1; k < n; k++) {
        const z = (L * k) / n;
        const top = 2.3 + 0.55 * Math.sin((Math.PI * k) / n) * (s > 0 ? 1 : 1); // rising arch towards the middle
        const archTop = 2.3 + 0.55 * Math.sin((Math.PI * (k / n)) / 2 + (s > 0 ? 0 : 0));
        void top;
        B(0.035, archTop - 0.25, 0.035, 0, 0.25 + (archTop - 0.25) / 2, z, IRON);
        p.push(tint(at(new THREE.ConeGeometry(0.05, 0.16, 6), 0, archTop + 0.08, z), GOLD));
      }
      // Scrollwork rings and a gold crest at the meeting point.
      for (let k = 0; k < 4; k++) {
        const ring = new THREE.TorusGeometry(0.22, 0.025, 6, 20);
        ring.rotateY(Math.PI / 2);
        p.push(tint(at(ring, 0, 1.85, (L * (k + 0.5)) / 4), GOLD));
      }
      const crest = new THREE.CircleGeometry(0.32, 24);
      crest.rotateY(Math.PI / 2);
      p.push(tint(at(crest, 0.06, 1.85, L * 0.92), GOLD));
      const leaf = new THREE.Mesh(mergeParts(p), this.mats.metal);
      leaf.castShadow = true;
      hinge.add(leaf);
      hinge.userData.s = s;
      this.levels.site.add(hinge);
      this.leaves.push(hinge);
    }
    // Gatehouse (inside, north of the gate) with the guard.
    const gx = fx0 + 1.6, gz = CZ + gate + 2.2;
    this.bx(S, "stone", 1.6, 2.4, 1.6, gx, 1.44, gz, WHITE);
    this.bx(S, "trim", 1.9, 0.18, 1.9, gx, 2.73, gz, CREAM);
    this.add(S, "trim", tint(at(new THREE.ConeGeometry(1.35, 0.6, 4), gx, 3.12, gz).rotateY(Math.PI / 4), "#4f6e86"));
    this.bx(S, "dark", 0.04, 0.8, 1.1, gx - 0.81, 1.8, gz, "#1b2733");
  }

  /** A tiered stone fountain; the water is real drops (see update). */
  private fountain() {
    const { fx, CZ } = this;
    const S: Level = "site";
    this.lathe(S, "stone", [[2.45, 0.24], [2.55, 0.3], [2.6, 0.75], [2.4, 0.78], [2.35, 0.36], [0, 0.36]], fx, 0, CZ, STONE, 64);
    this.lathe(S, "stone", [[0.55, 0.36], [0.4, 0.6], [0.32, 1.1], [0.45, 1.3], [1.45, 1.45], [1.52, 1.62], [1.38, 1.66], [0.3, 1.5], [0.22, 1.9], [0.3, 2.25], [0.78, 2.38], [0.82, 2.5], [0.7, 2.52], [0.18, 2.45], [0.12, 2.7], [0.07, 2.95], [0, 3.0]], fx, 0, CZ, CREAM, 48);
    const water = new THREE.MeshStandardMaterial({ color: "#4d93b6", roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.85 });
    for (const [r, y] of [[2.36, 0.66], [1.38, 1.58], [0.7, 2.46]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.04, 48), water);
      w.position.set(fx, y, CZ);
      this.levels.site.add(w);
    }
    // Drops: a crown jet from the finial, curtains off each bowl's rim.
    const N = 900;
    const g = new THREE.SphereGeometry(0.028, 6, 4);
    g.scale(1, 1.8, 1);
    this.drops = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: "#cfeaf7", roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.85, emissive: "#9fd6f2", emissiveIntensity: 0.25 }), N);
    this.drops.frustumCulled = false;
    this.levels.site.add(this.drops);
    for (let i = 0; i < N; i++) {
      const d = { p: new THREE.Vector3(), v: new THREE.Vector3(), stage: 0 };
      this.spawnDrop(d, Math.random());
      this.drop.push(d);
    }
    const rm = new THREE.MeshBasicMaterial({ color: "#e6f6ff", transparent: true, opacity: 0.4, depthWrite: false });
    for (let k = 0; k < 14; k++) {
      const rg = new THREE.RingGeometry(0.06, 0.09, 20);
      rg.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(rg, rm.clone());
      m.userData.t = Math.random();
      m.userData.y = 0.69;
      this.levels.site.add(m);
      this.ripples.push(m);
    }
  }
  private spawnDrop(d: { p: THREE.Vector3; v: THREE.Vector3; stage: number }, age = 0) {
    const { fx, CZ } = this;
    const r = Math.random();
    const a = Math.random() * Math.PI * 2;
    if (r < 0.4) {
      // Crown jet from the top.
      d.stage = 0;
      d.p.set(fx, 3.0, CZ);
      const sp = 0.35 + Math.random() * 0.25;
      d.v.set(Math.cos(a) * sp, 2.6 + Math.random() * 0.5, Math.sin(a) * sp);
    } else if (r < 0.65) {
      // Off the upper bowl's lip.
      d.stage = 1;
      d.p.set(fx + Math.cos(a) * 0.83, 2.48, CZ + Math.sin(a) * 0.83);
      d.v.set(Math.cos(a) * 0.25, -0.1, Math.sin(a) * 0.25);
    } else {
      // Off the lower bowl's lip into the basin.
      d.stage = 2;
      d.p.set(fx + Math.cos(a) * 1.53, 1.6, CZ + Math.sin(a) * 1.53);
      d.v.set(Math.cos(a) * 0.3, -0.1, Math.sin(a) * 0.3);
    }
    // Stagger so the stream is continuous from the start.
    for (let k = 0; k < age * 30; k++) this.stepDrop(d, 1 / 60, false);
  }
  private stepDrop(d: { p: THREE.Vector3; v: THREE.Vector3; stage: number }, dt: number, respawn = true) {
    d.v.y -= 9.8 * dt;
    d.p.addScaledVector(d.v, dt);
    const r = Math.hypot(d.p.x - this.fx, d.p.z - this.CZ);
    const floor = r < 0.78 ? 2.46 : r < 1.45 ? 1.58 : 0.66;
    if (d.p.y < floor && d.v.y < 0) {
      if (!respawn) return;
      if (floor === 0.66 && Math.random() < 0.08) {
        const rp = this.ripples.find((m) => m.userData.t >= 1);
        if (rp) {
          rp.userData.t = 0;
          rp.position.set(d.p.x, 0.69, d.p.z);
        }
      }
      this.spawnDrop(d, 0);
    }
  }

  /* -------------------------------------------------------------- palace */

  private palace() {
    const { px0, px1, pz0, pz1, CZ, FL0, FL1, TOP } = this;
    // Rusticated base and the ground- and first-floor slabs.
    this.bb("L0", "stone", px0 - 0.15, px1 + 0.15, 0.24, FL0, pz0 - 0.15, pz1 + 0.15, "#cfc7b6");
    for (let y = 0.4; y < FL0; y += 0.22) this.bb("L0", "stone", px0 - 0.2, px1 + 0.2, y, y + 0.03, pz0 - 0.2, pz1 + 0.2, "#bdb4a2");
    this.bb("L1", "marble", px0, px1, FL1 - 0.25, FL1, pz0, pz1, "#efe8dc"); // replaced by the floor plan below
    // Facades: piers between windows, sills, lintels and pediments; glass in the openings.
    const bays = (a0: number, a1: number, n: number) => Array.from({ length: n }, (_, i) => a0 + ((a1 - a0) * (i + 0.5)) / n);
    const zBays = bays(pz0, pz1, 9);
    const xBays = bays(px0, px1, 5);
    const facade = (level: "L0" | "L1", side: "W" | "E" | "S" | "N") => {
      const y0 = level === "L0" ? FL0 : FL1, h = this.FH;
      const along = side === "W" || side === "E" ? zBays : xBays;
      const fixed = side === "W" ? px0 : side === "E" ? px1 : side === "S" ? pz0 : pz1;
      const a0 = side === "W" || side === "E" ? pz0 : px0, a1 = side === "W" || side === "E" ? pz1 : px1;
      const out = side === "W" || side === "S" ? -1 : 1;
      const T = 0.3;
      const wall = (b0: number, b1: number, yy0: number, yy1: number) => {
        if (b1 <= b0 || yy1 <= yy0) return;
        if (side === "W" || side === "E") this.bb(level, "stone", fixed - T / 2, fixed + T / 2, yy0, yy1, b0, b1, WHITE);
        else this.bb(level, "stone", b0, b1, yy0, yy1, fixed - T / 2, fixed + T / 2, WHITE);
      };
      const ww = 1.25, wh = level === "L0" ? 2.45 : 2.3, sill = level === "L0" ? 0.75 : 0.8;
      let prev = a0;
      along.forEach((c, i) => {
        const door = i === Math.floor(along.length / 2) && (side === "W" || (side === "E" && level === "L0"));
        const w = door ? 1.9 : ww, s = door ? 0 : sill, hh = door ? (level === "L0" ? 3.1 : 2.9) : wh;
        wall(prev, c - w / 2, y0, y0 + h);
        wall(c - w / 2, c + w / 2, y0, y0 + s);
        wall(c - w / 2, c + w / 2, y0 + s + hh, y0 + h);
        prev = c + w / 2;
        // Glass (not in doorways that you walk through).
        const pane = (wd: number, ht: number, cy: number) => {
          const g = new THREE.PlaneGeometry(wd, ht);
          if (side === "W") g.rotateY(-Math.PI / 2);
          if (side === "E") g.rotateY(Math.PI / 2);
          if (side === "S") g.rotateY(Math.PI);
          const m = new THREE.Mesh(g, this.glassMat);
          if (side === "W" || side === "E") m.position.set(fixed + out * 0.02, cy, c);
          else m.position.set(c, cy, fixed + out * 0.02);
          this.levels[level].add(m);
        };
        const P = (dw: number, dh: number, dd: number, ox: number, oy: number, col: string, mat: Mat = "trim") => {
          // A trim piece on the facade: ox along the wall, oy up, dd out of the wall.
          if (side === "W" || side === "E") this.bx(level, mat, dd, dh, dw, fixed + out * (0.15 + dd / 2), oy, c + ox, col);
          else this.bx(level, mat, dw, dh, dd, c + ox, oy, fixed + out * (0.15 + dd / 2), col);
        };
        if (!door) {
          pane(w, hh, y0 + s + hh / 2);
          // Glazing bars.
          P(0.04, hh, 0.04, 0, y0 + s + hh / 2, "#f6f3ec");
          for (let k = 1; k < 4; k++) P(w, 0.04, 0.04, 0, y0 + s + (hh * k) / 4, "#f6f3ec");
          // Architrave, sill, keystone/pediment.
          for (const sx of [-1, 1]) P(0.14, hh + 0.2, 0.1, sx * (w / 2 + 0.07), y0 + s + hh / 2, CREAM);
          P(w + 0.45, 0.12, 0.22, 0, y0 + s - 0.06, CREAM);
          if (level === "L0") {
            if (i % 2) {
              // Triangular pediment.
              for (const sx of [-1, 1]) {
                const g = new THREE.BoxGeometry(0.72, 0.1, 0.18);
                g.rotateZ(sx * -0.42);
                if (side === "W" || side === "E") {
                  g.rotateY(Math.PI / 2);
                  this.add(level, "trim", tint(at(g, fixed + out * 0.27, y0 + s + hh + 0.38, c + sx * 0.33), CREAM));
                } else this.add(level, "trim", tint(at(g, c + sx * 0.33, y0 + s + hh + 0.38, fixed + out * 0.27), CREAM));
              }
              P(w + 0.5, 0.12, 0.2, 0, y0 + s + hh + 0.12, CREAM);
            } else {
              P(w + 0.5, 0.16, 0.24, 0, y0 + s + hh + 0.14, CREAM);
              P(0.22, 0.28, 0.12, 0, y0 + s + hh + 0.02, CREAM); // keystone
            }
          } else P(w + 0.3, 0.1, 0.16, 0, y0 + s + hh + 0.1, CREAM);
          // Balconette railings upstairs.
          if (level === "L1") for (let k = -3; k <= 3; k++) P(0.03, 0.55, 0.03, k * 0.18, y0 + 0.28, IRON, "metal");
        } else {
          // Doors: panelled double doors (opened inward, so you can walk in), a fanlight above.
          const ty = y0 + hh + 0.35;
          P(w + 0.6, 0.14, 0.3, 0, y0 + hh + 0.05, CREAM);
          if (level === "L0") {
            for (const sx of [-1, 1]) P(0.12, hh, 0.12, sx * (w / 2 + 0.06), y0 + hh / 2, CREAM);
            pane(w, 0.5, ty);
          } else pane(w, hh, y0 + hh / 2);
        }
      });
      wall(prev, a1, y0, y0 + h);
      // String course between floors and quoins at the corners.
      if (level === "L0") {
        if (side === "W" || side === "E") this.bb(level, "trim", fixed - 0.2, fixed + 0.2, FL1 - 0.1, FL1 + 0.12, pz0 - 0.2, pz1 + 0.2, CREAM);
        else this.bb(level, "trim", px0 - 0.2, px1 + 0.2, FL1 - 0.1, FL1 + 0.12, fixed - 0.2, fixed + 0.2, CREAM);
      }
      for (let y = y0 + 0.1; y < y0 + h - 0.1; y += 0.5) {
        const wq = ((y - y0) / 0.5) % 2 < 1 ? 0.7 : 0.45;
        for (const e of [a0, a1]) {
          if (side === "W" || side === "E") this.bb(level, "trim", fixed + out * 0.15, fixed + out * 0.21, y, y + 0.42, e === a0 ? e : e - wq, e === a0 ? e + wq : e, CREAM);
          else this.bb(level, "trim", e === a0 ? e : e - wq, e === a0 ? e + wq : e, y, y + 0.42, fixed + out * 0.15, fixed + out * 0.21, CREAM);
        }
      }
    };
    for (const lv of ["L0", "L1"] as const) for (const sd of ["W", "E", "S", "N"] as const) facade(lv, sd);
    // Wall lanterns either side of the front door.
    for (const s of [-1, 1]) {
      this.cy("L0", "glow", 0.12, 0.09, 0.34, px0 - 0.32, FL0 + 2.4, CZ + s * 1.5, "#ffd690", 12);
      this.bx("L0", "metal", 0.3, 0.04, 0.04, px0 - 0.2, FL0 + 2.62, CZ + s * 1.5, IRON);
    }
    // Split AC units on the side and back walls.
    for (const lv of ["L0", "L1"] as const) {
      const y = (lv === "L0" ? FL0 : FL1) + 3.0;
      for (const x of [px0 + 3, px0 + 10.5]) for (const s of [-1, 1]) this.acUnit(lv, x, y, s < 0 ? pz0 - 0.32 : pz1 + 0.32, s < 0 ? Math.PI : 0);
      for (const z of [CZ - 7.5, CZ + 7.5]) this.acUnit(lv, px1 + 0.32, y, z, Math.PI / 2);
    }
    // Ground condensers behind the house.
    for (const z of [CZ - 8, CZ - 4, CZ + 4, CZ + 8]) this.condenser("site", px1 + 0.75, 0.3, z, 0.9);
    this.portico();
    // Cornice, frieze and the balustraded parapet (roof level).
    this.bb("roof", "trim", px0 - 0.35, px1 + 0.35, TOP, TOP + 0.22, pz0 - 0.35, pz1 + 0.35, CREAM);
    this.bb("roof", "trim", px0 - 0.25, px1 + 0.25, TOP + 0.22, TOP + 0.5, pz0 - 0.25, pz1 + 0.25, WHITE);
    this.bb("roof", "stone", px0, px1, TOP + 0.3, TOP + 0.5, pz0, pz1, "#a39c8f"); // roof deck
    const bal = (x0: number, x1: number, z0: number, z1: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(len / 0.28);
      for (let k = 0; k <= n; k++) {
        const t = k / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
        if (k % 12 === 0) this.bx("roof", "trim", 0.36, 0.95, 0.36, x, TOP + 0.98, z, WHITE);
        else this.lathe("roof", "trim", [[0.05, 0], [0.1, 0.08], [0.07, 0.2], [0.11, 0.42], [0.06, 0.62], [0.09, 0.7], [0.06, 0.76]], x, TOP + 0.5, z, WHITE, 10);
      }
      this.bb("roof", "trim", Math.min(x0, x1) - 0.18, Math.max(x0, x1) + 0.18, TOP + 1.26, TOP + 1.42, Math.min(z0, z1) - 0.18, Math.max(z0, z1) + 0.18, CREAM);
    };
    bal(px0 - 0.1, px0 - 0.1, pz0 - 0.1, pz1 + 0.1);
    bal(px1 + 0.1, px1 + 0.1, pz0 - 0.1, pz1 + 0.1);
    bal(px0 - 0.1, px1 + 0.1, pz0 - 0.1, pz0 - 0.1);
    bal(px0 - 0.1, px1 + 0.1, pz1 + 0.1, pz1 + 0.1);
    // Urns on the parapet corners.
    for (const x of [px0 - 0.1, px1 + 0.1]) for (const z of [pz0 - 0.1, pz1 + 0.1]) this.lathe("roof", "stone", [[0, 0], [0.24, 0.04], [0.3, 0.3], [0.18, 0.55], [0.13, 0.62], [0.26, 0.74], [0, 0.8]], x, TOP + 1.42, z, CREAM, 20);
  }

  private portico() {
    const { px0, CZ, FL0, FL1, TOP } = this;
    const x0 = px0 - 3.1;
    // Floor and steps.
    this.bb("L0", "marble", x0, px0, 0.24, FL0, CZ - 4.6, CZ + 4.6, "#e9e3d6");
    for (let k = 0; k < 4; k++) this.bb("L0", "marble", x0 - 0.35 * (k + 1), x0 - 0.35 * k, 0.24, FL0 - 0.165 * (k + 1), CZ - 3.6, CZ + 3.6, "#e2dccf");
    // Six Ionic columns the full two storeys.
    for (const dz of [-4.0, -2.4, -0.8, 0.8, 2.4, 4.0]) {
      const x = x0 + 0.45, z = CZ + dz;
      this.bx("L0", "trim", 0.78, 0.28, 0.78, x, FL0 + 0.14, z, CREAM);
      this.lathe("L0", "trim", [[0.38, 0], [0.38, 0.1], [0.33, 0.16], [0.35, 0.24], [0.3, 0.3]], x, FL0 + 0.28, z, CREAM, 32);
      // Fluted shaft: a tapering cylinder with shallow ribs.
      const shaft = new THREE.CylinderGeometry(0.27, 0.31, TOP - FL0 - 0.95, 40, 1);
      const P = shaft.getAttribute("position");
      for (let i = 0; i < P.count; i++) {
        const a = Math.atan2(P.getZ(i), P.getX(i));
        const k = 1 - 0.035 * Math.max(0, Math.cos(a * 20));
        P.setXYZ(i, P.getX(i) * k, P.getY(i), P.getZ(i) * k);
      }
      shaft.computeVertexNormals();
      this.add("L0", "trim", tint(at(shaft, x, FL0 + 0.58 + (TOP - FL0 - 0.95) / 2, z), WHITE));
      // Ionic capital: echinus, abacus and two volutes.
      this.cy("L0", "trim", 0.36, 0.29, 0.16, x, TOP - 0.3, z, CREAM, 32);
      this.bx("L0", "trim", 0.8, 0.1, 0.8, x, TOP - 0.17, z, CREAM);
      for (const s of [-1, 1]) {
        const vol = new THREE.TorusGeometry(0.12, 0.05, 8, 20);
        this.add("L0", "trim", tint(at(vol, x - 0.02, TOP - 0.3, z + s * 0.34), CREAM));
      }
    }
    // Balcony behind the columns at first-floor level.
    this.bb("L1", "marble", x0 + 0.95, px0, FL1 - 0.25, FL1, CZ - 4.4, CZ + 4.4, "#ece6da");
    for (let z = CZ - 4.3; z <= CZ + 4.3; z += 0.26) this.lathe("L1", "trim", [[0.04, 0], [0.08, 0.07], [0.055, 0.18], [0.085, 0.36], [0.05, 0.52], [0.07, 0.58], [0.05, 0.62]], x0 + 1.05, FL1, z, WHITE, 10);
    this.bb("L1", "trim", x0 + 0.92, x0 + 1.18, FL1 + 0.62, FL1 + 0.74, CZ - 4.4, CZ + 4.4, CREAM);
    // Entablature with a frieze, and the pediment with a gilded medallion.
    this.bb("roof", "trim", x0 - 0.05, px0, TOP - 0.1, TOP + 0.75, CZ - 4.75, CZ + 4.75, CREAM);
    this.bb("roof", "trim", x0 - 0.18, px0, TOP + 0.75, TOP + 0.92, CZ - 4.9, CZ + 4.9, WHITE);
    const tri = new THREE.Shape();
    tri.moveTo(-4.9, 0);
    tri.lineTo(4.9, 0);
    tri.lineTo(0, 2.0);
    tri.lineTo(-4.9, 0);
    const ped = new THREE.ExtrudeGeometry(tri, { depth: 3.1, bevelEnabled: false });
    ped.rotateY(-Math.PI / 2);
    this.add("roof", "trim", tint(at(ped, px0, TOP + 0.92, CZ), WHITE));
    const rim = new THREE.Shape();
    rim.moveTo(-5.1, -0.05);
    rim.lineTo(5.1, -0.05);
    rim.lineTo(0, 2.12);
    rim.lineTo(-5.1, -0.05);
    const hole = new THREE.Path();
    hole.moveTo(-4.6, 0.12);
    hole.lineTo(4.6, 0.12);
    hole.lineTo(0, 1.84);
    hole.lineTo(-4.6, 0.12);
    rim.holes.push(hole);
    const rg = new THREE.ExtrudeGeometry(rim, { depth: 0.25, bevelEnabled: false });
    rg.rotateY(-Math.PI / 2);
    this.add("roof", "trim", tint(at(rg, x0 - 0.18 + 0.25, TOP + 0.92, CZ), CREAM));
    const med = new THREE.CylinderGeometry(0.5, 0.5, 0.08, 40);
    med.rotateZ(Math.PI / 2);
    this.add("roof", "gold", tint(at(med, x0 - 0.02, TOP + 1.6, CZ), GOLD));
    this.pic("roof", (c, w, h) => {
      c.fillStyle = "#d4a548";
      c.beginPath();
      c.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#7a5a1c";
      c.font = `700 ${h * 0.62}px ${F_SERIF}`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("W", w / 2, h / 2 + 4);
    }, 128, 128, 0.82, 0.82, x0 - 0.07, TOP + 1.6, CZ, -Math.PI / 2);
    // Name in the frieze.
    this.pic("roof", (c, w, h) => {
      c.fillStyle = "#e6dfcf";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#6b5a3a";
      c.font = `600 ${h * 0.58}px ${F_SERIF}`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("W A R I S   P A L A C E", w / 2, h / 2 + 2);
    }, 1024, 96, 7.6, 0.6, x0 - 0.07, TOP + 0.35, CZ, -Math.PI / 2);
  }

  private acUnit(level: Level, x: number, y: number, z: number, ry: number) {
    const g: Part[] = [tint(new THREE.BoxGeometry(0.95, 0.3, 0.22), "#f4f4f2")];
    for (let k = 0; k < 6; k++) g.push(tint(at(new THREE.BoxGeometry(0.8, 0.012, 0.02), 0, -0.1 + k * 0.035, 0.115), "#c9cdd0"));
    g.push(tint(at(new THREE.BoxGeometry(0.04, 0.03, 0.02), 0.38, 0.09, 0.115), "#3cff8c"));
    const m = mergeParts(g);
    m.rotateY(ry);
    this.add(level, "trim", at(m, x, y, z));
  }
  private condenser(level: Level, x: number, y: number, z: number, s = 1) {
    this.bx(level, "metal", 0.85 * s, 0.75 * s, 0.85 * s, x, y + 0.375 * s, z, "#d7dadb");
    for (let k = 0; k < 7; k++) this.bx(level, "metal", 0.87 * s, 0.015, 0.87 * s, x, y + (0.1 + k * 0.09) * s, z, "#a9adb0");
    const fan = new THREE.Group();
    const fg: Part[] = [];
    for (let k = 0; k < 4; k++) {
      const b = new THREE.BoxGeometry(0.32 * s, 0.015, 0.09 * s);
      b.translate(0.16 * s, 0, 0);
      b.rotateY((k * Math.PI) / 2);
      fg.push(tint(b, "#2b2e31"));
    }
    fg.push(tint(new THREE.CylinderGeometry(0.06 * s, 0.06 * s, 0.04, 12), "#2b2e31"));
    fan.add(new THREE.Mesh(mergeParts(fg), this.mats.dark));
    fan.position.set(x, y + 0.77 * s, z);
    this.levels[level].add(fan);
    this.fans.push(fan);
    this.cy(level, "metal", 0.36 * s, 0.36 * s, 0.03, x, y + 0.765 * s, z, "#7e8285", 24);
  }

  /* ------------------------------------------------------------ interior */

  private interior() {
    const { px0, px1, pz0, pz1, CZ, FL0, FL1, TOP } = this;
    const T = 0.15;
    // Floors: marble in the hall, oak in the rooms; first-floor slab with the stairwell open.
    this.bb("L0", "marble", px0 + 0.15, px1 - 0.15, FL0 - 0.02, FL0, pz0 + 0.15, pz1 - 0.15, "#e8e2d6");
    const chk = canvasTexture(256, 256, (c, w, h) => {
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
        c.fillStyle = (i + j) % 2 ? "#1e1e22" : "#f1ede4";
        c.fillRect((i * w) / 8, (j * h) / 8, w / 8, h / 8);
      }
    });
    if (chk) {
      chk.wrapS = chk.wrapT = THREE.RepeatWrapping;
      chk.repeat.set(4, 3);
    }
    const hallFloor = new THREE.Mesh(new THREE.PlaneGeometry(px1 - px0 - 0.3, 7), new THREE.MeshStandardMaterial({ map: chk, roughness: 0.15, metalness: 0.1 }));
    hallFloor.rotation.x = -Math.PI / 2;
    hallFloor.position.set((px0 + px1) / 2, FL0 + 0.005, CZ);
    hallFloor.receiveShadow = true;
    this.levels.L0.add(hallFloor);
    for (const [z0, z1] of [[pz0 + 0.15, CZ - 3.5], [CZ + 3.5, pz1 - 0.15]]) this.bb("L0", "wood", px0 + 0.15, px1 - 0.15, FL0, FL0 + 0.01, z0, z1, "#a87b52");
    // Upper floor slab, leaving the stairwell open.
    const sx0 = px0 + 5.6, sx1 = px0 + 11.6, sz0 = CZ - 1.45, sz1 = CZ + 1.45;
    this.parts.delete("L1:marble"); // drop the placeholder slab from palace()
    this.bb("L1", "marble", px0 - 0.0, px1, FL1 - 0.25, FL1, pz0, sz0, "#efe8dc");
    this.bb("L1", "marble", px0, px1, FL1 - 0.25, FL1, sz1, pz1, "#efe8dc");
    this.bb("L1", "marble", px0, sx0, FL1 - 0.25, FL1, sz0, sz1, "#efe8dc");
    this.bb("L1", "marble", sx1, px1, FL1 - 0.25, FL1, sz0, sz1, "#efe8dc");
    for (const [z0, z1] of [[pz0 + 0.15, CZ - 3.5], [CZ + 3.5, pz1 - 0.15]]) this.bb("L1", "wood", px0 + 0.15, px1 - 0.15, FL1, FL1 + 0.01, z0, z1, "#9c7450");
    // The balcony's slab sits outside the facade (see portico); re-add the portico's balcony.
    const x0 = px0 - 3.1;
    this.bb("L1", "marble", x0 + 0.95, px0, FL1 - 0.25, FL1, CZ - 4.4, CZ + 4.4, "#ece6da");
    // Partitions with doorways (both floors).
    const walls = (lv: "L0" | "L1", y0: number) => {
      const h = this.FH - 0.25, ym = y0 + h;
      const zw = (z: number, gaps: [number, number][]) => {
        let a = px0 + 0.15;
        for (const [g0, g1] of [...gaps, [px1 - 0.15, px1 - 0.15] as [number, number]]) {
          this.bb(lv, "stone", a, g0, y0, ym, z - T / 2, z + T / 2, "#f3efe6");
          this.bb(lv, "stone", g0, g1, y0 + 2.3, ym, z - T / 2, z + T / 2, "#f3efe6");
          a = g1;
        }
      };
      const xw = (x: number, z0: number, z1: number, g0: number, g1: number) => {
        this.bb(lv, "stone", x - T / 2, x + T / 2, y0, ym, z0, g0, "#f3efe6");
        this.bb(lv, "stone", x - T / 2, x + T / 2, y0 + 2.3, ym, g0, g1, "#f3efe6");
        this.bb(lv, "stone", x - T / 2, x + T / 2, y0, ym, g1, z1, "#f3efe6");
      };
      zw(CZ - 3.5, [[px0 + 2.4, px0 + 3.7], [px0 + 9.4, px0 + 10.7]]);
      zw(CZ + 3.5, [[px0 + 2.4, px0 + 3.7], [px0 + 9.4, px0 + 10.7]]);
      xw(px0 + 7, pz0 + 0.15, CZ - 3.5, CZ - 7.6, CZ - 6.4);
      xw(px0 + 7, CZ + 3.5, pz1 - 0.15, CZ + 6.4, CZ + 7.6);
      // Skirting boards.
      for (const z of [CZ - 3.5, CZ + 3.5]) for (const s of [-1, 1]) this.bb(lv, "wood", px0 + 0.15, px1 - 0.15, y0, y0 + 0.12, z + s * 0.09 - 0.01, z + s * 0.09 + 0.01, "#7a5638");
    };
    walls("L0", FL0);
    walls("L1", FL1);
    // The grand staircase: marble steps with a red runner, gilded balusters.
    const n = 20, rise = (FL1 - FL0) / n, run = (sx1 - (px0 + 5.9)) / n;
    for (let k = 0; k < n; k++) {
      const xa = px0 + 5.9 + k * run;
      this.bb("L0", "marble", xa, xa + run, FL0, FL0 + rise * (k + 1), sz0 + 0.05, sz1 - 0.05, "#ece6da");
      this.bb("L0", "fabric", xa, xa + run, FL0 + rise * (k + 1), FL0 + rise * (k + 1) + 0.012, CZ - 0.75, CZ + 0.75, "#8e1c22");
      for (const s of [-1, 1]) this.cy("L0", "gold", 0.025, 0.025, 0.85, xa + run / 2, FL0 + rise * (k + 1) + 0.42, CZ + s * 1.3, GOLD, 8);
    }
    for (const s of [-1, 1]) {
      const len = Math.hypot(sx1 - px0 - 5.9, FL1 - FL0);
      const rail = new THREE.BoxGeometry(len, 0.07, 0.1);
      rail.rotateZ(Math.atan2(FL1 - FL0, sx1 - px0 - 5.9));
      this.add("L0", "wood", tint(at(rail, (px0 + 5.9 + sx1) / 2, (FL0 + FL1) / 2 + 0.88, CZ + s * 1.3), "#5a3a24"));
    }
    // Upstairs: railings round the stairwell.
    for (const z of [sz0, sz1]) for (let x = sx0 + 0.1; x < sx1; x += 0.25) this.cy("L1", "gold", 0.022, 0.022, 0.9, x, FL1 + 0.45, z, GOLD, 8);
    for (const z of [sz0, sz1]) this.bb("L1", "wood", sx0, sx1, FL1 + 0.9, FL1 + 0.97, z - 0.05, z + 0.05, "#5a3a24");
    for (let z = sz0; z < sz1; z += 0.25) this.cy("L1", "gold", 0.022, 0.022, 0.9, sx0, FL1 + 0.45, z, GOLD, 8);
    // Ceiling under the roof, inside.
    this.bb("roof", "stone", px0 + 0.15, px1 - 0.15, TOP - 0.02, TOP + 0.3, pz0 + 0.15, pz1 - 0.15, "#f6f3ec");
    // Chandeliers (hall, both floors).
    const chand = (lv: Level, x: number, y: number, z: number, r = 0.7) => {
      this.cy(lv, "gold", 0.015, 0.015, 0.8, x, y + 0.4, z, GOLD, 6);
      const ring = new THREE.TorusGeometry(r, 0.03, 8, 32);
      ring.rotateX(Math.PI / 2);
      this.add(lv, "gold", tint(at(ring, x, y, z), GOLD));
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        this.cy(lv, "glow", 0.035, 0.035, 0.14, x + Math.cos(a) * r, y + 0.1, z + Math.sin(a) * r, "#fff0c8", 8);
      }
      for (let k = 0; k < 14; k++) this.sp(lv, "glow", 0.04, x + Math.cos(k) * r * 0.6, y - 0.2 - (k % 3) * 0.08, z + Math.sin(k) * r * 0.6, "#eef6ff", 1, 1.6, 1, 6);
    };
    chand("L0", px0 + 3, FL1 - 0.9, CZ, 0.8);
    chand("L1", px0 + 3, TOP - 0.9, CZ, 0.7);
    chand("L0", px0 + 3.5, FL1 - 0.9, CZ + 7.5, 0.6);
    // Warm lights: hall and rooms, both floors (the same strength day and night).
    for (const [x, y, z] of [[px0 + 3.5, FL1 - 1.0, CZ], [px0 + 3.5, TOP - 1.0, CZ], [px0 + 9.5, FL1 - 1.0, CZ - 6], [px0 + 9.5, TOP - 1.0, CZ + 6]]) {
      const l = new THREE.PointLight("#ffe2bd", 0, 24, 1.1);
      l.position.set(x, y, z);
      this.lights.push(l);
      this.levels[y > FL1 ? "L1" : "L0"].add(l);
    }
    this.rooms();
  }

  private rooms() {
    const { px0, px1, pz0, pz1, CZ, FL0, FL1 } = this;
    const L0: Level = "L0", L1: Level = "L1";
    /* Living room (ground floor, south-front). */
    const lz = (pz0 + CZ - 3.5) / 2, lx = px0 + 3.5;
    // Rug.
    this.pic(L0, rug, 512, 340, 4.2, 2.8, lx, FL0 + 0.015, lz, 0).rotation.set(-Math.PI / 2, 0, 0);
    // L-shaped sofa (cream) facing the TV on the south wall.
    const sofa = (lv: Level, x: number, y: number, z: number, w: number, ry: number, c = "#d9cbb3") => {
      const g: Part[] = [
        tint(at(new THREE.BoxGeometry(w, 0.42, 0.9), 0, 0.21, 0), c),
        tint(at(new THREE.BoxGeometry(w, 0.5, 0.22), 0, 0.62, -0.34), c),
        tint(at(new THREE.BoxGeometry(0.2, 0.6, 0.9), -w / 2 + 0.1, 0.3, 0), c),
        tint(at(new THREE.BoxGeometry(0.2, 0.6, 0.9), w / 2 - 0.1, 0.3, 0), c),
      ];
      for (let k = 0; k < Math.round(w / 0.8); k++) g.push(tint(at(new THREE.BoxGeometry(0.72, 0.12, 0.66), -w / 2 + 0.5 + k * 0.78, 0.48, 0.06), "#e6dac4"));
      for (let k = 0; k < 3; k++) g.push(tint(at(new THREE.BoxGeometry(0.42, 0.38, 0.12), -w / 2 + 0.6 + k * (w - 1.2) / 2, 0.68, -0.2).rotateX(-0.2), ["#8e1c22", "#2f5e7a", "#d4a548"][k]));
      const m = mergeParts(g);
      m.rotateY(ry);
      this.add(lv, "fabric", at(m, x, y, z));
    };
    sofa(L0, lx, FL0, lz + 1.7, 3.2, Math.PI);
    sofa(L0, lx - 2.2, FL0, lz + 0.3, 2.2, Math.PI / 2);
    this.bx(L0, "wood", 1.4, 0.38, 0.8, lx, FL0 + 0.19, lz + 0.2, "#4a3426");
    this.bx(L0, "marble", 1.5, 0.04, 0.9, lx, FL0 + 0.4, lz + 0.2, "#f2efe8");
    this.sp(L0, "fabric", 0.14, lx + 0.4, FL0 + 0.52, lz + 0.2, "#e2416b", 1, 0.6, 1, 10);
    // TV wall with a live match on screen.
    this.bx(L0, "wood", 3.4, 0.5, 0.45, lx, FL0 + 0.25, pz0 + 0.4, "#2b2420");
    this.bx(L0, "dark", 2.3, 1.32, 0.06, lx, FL0 + 1.55, pz0 + 0.24, "#0b0c0e");
    const tv = this.pic(L0, cricket, 512, 288, 2.2, 1.24, lx, FL0 + 1.55, pz0 + 0.28, 0, 1);
    tv.userData.tv = true;
    this.screens.push(tv.material as THREE.MeshBasicMaterial);
    for (const s of [-1, 1]) this.cy(L0, "dark", 0.1, 0.12, 1.0, lx + s * 1.5, FL0 + 1.0, pz0 + 0.4, "#18191b", 16);
    // Floor lamp, plants, wall art, an AC unit.
    this.cy(L0, "metal", 0.015, 0.015, 1.6, px0 + 0.9, FL0 + 0.8, CZ - 4.3, GOLD, 8);
    this.add(L0, "glow", tint(at(new THREE.ConeGeometry(0.25, 0.3, 20, 1, true), px0 + 0.9, FL0 + 1.65, CZ - 4.3), "#ffe2b0"));
    this.plant(L0, px0 + 6.4, FL0, pz0 + 0.7);
    this.plant(L0, px0 + 0.8, FL0, pz0 + 0.8);
    this.pic(L0, painting(0), 256, 192, 1.4, 1.05, px0 + 6.82, FL0 + 1.9, lz, -Math.PI / 2);
    this.acUnit(L0, lx, FL0 + 3.15, CZ - 3.66, Math.PI);
    /* Kitchen (ground floor, south-back). */
    const kx0 = px0 + 7.1, kx1 = px1 - 0.15;
    // Counters along the south and east walls, upper cabinets, stove, sink, fridge, island.
    this.bb(L0, "wood", kx0 + 0.3, kx1, FL0, FL0 + 0.88, pz0 + 0.15, pz0 + 0.8, "#efe9df");
    this.bb(L0, "marble", kx0 + 0.25, kx1, FL0 + 0.88, FL0 + 0.93, pz0 + 0.15, pz0 + 0.84, "#2a2b2e");
    this.bb(L0, "wood", kx0 + 0.3, kx1, FL0 + 1.6, FL0 + 2.4, pz0 + 0.15, pz0 + 0.5, "#efe9df");
    this.bb(L0, "wood", kx1 - 0.65, kx1, FL0, FL0 + 0.88, pz0 + 0.8, CZ - 4.3, "#efe9df");
    this.bb(L0, "marble", kx1 - 0.69, kx1, FL0 + 0.88, FL0 + 0.93, pz0 + 0.8, CZ - 4.3, "#2a2b2e");
    for (let x = kx0 + 0.6; x < kx1 - 0.2; x += 0.6) this.bx(L0, "metal", 0.12, 0.02, 0.02, x, FL0 + 0.7, pz0 + 0.81, "#b8bcc0");
    const sx = kx0 + 2.4;
    this.bx(L0, "metal", 0.9, 0.03, 0.6, sx, FL0 + 0.945, pz0 + 0.48, "#16171a"); // hob
    for (const [dx, dz] of [[-0.22, -0.14], [0.22, -0.14], [-0.22, 0.14], [0.22, 0.14]]) {
      const ring = new THREE.TorusGeometry(0.08, 0.012, 6, 20);
      ring.rotateX(Math.PI / 2);
      this.add(L0, "glow", tint(at(ring, sx + dx, FL0 + 0.965, pz0 + 0.48 + dz), dx < 0 && dz > 0 ? "#3a7bff" : "#5a2a10"));
    }
    this.cy(L0, "metal", 0.17, 0.15, 0.08, sx - 0.22, FL0 + 1.0, pz0 + 0.62, "#2b2d30", 24); // pan
    this.bx(L0, "metal", 0.04, 0.03, 0.32, sx - 0.22, FL0 + 1.02, pz0 + 0.86, "#2b2d30");
    this.cy(L0, "fabric", 0.14, 0.14, 0.02, sx - 0.22, FL0 + 1.045, pz0 + 0.62, "#d58b2c", 20); // the curry
    this.cy(L0, "metal", 0.15, 0.15, 0.3, sx + 0.22, FL0 + 1.1, pz0 + 0.34, "#c9cdd0", 24); // pot
    this.bx(L0, "metal", 0.95, 0.5, 0.45, sx, FL0 + 1.85, pz0 + 0.38, "#c9cdd0"); // hood
    this.bx(L0, "metal", 0.75, 0.04, 0.5, kx0 + 4.2, FL0 + 0.91, pz0 + 0.48, "#c9cdd0"); // sink
    this.cy(L0, "metal", 0.02, 0.02, 0.35, kx0 + 4.2, FL0 + 1.1, pz0 + 0.3, "#c9cdd0", 8);
    this.bb(L0, "metal", kx0 + 0.3, kx0 + 1.2, FL0, FL0 + 2.1, pz0 + 0.15, pz0 + 0.85, "#cfd3d6"); // fridge
    this.bx(L0, "metal", 0.03, 1.1, 0.03, kx0 + 1.15, FL0 + 1.3, pz0 + 0.88, "#8a8e92");
    this.bb(L0, "wood", kx0 + 1.6, kx0 + 4.4, FL0, FL0 + 0.9, lz - 0.1, lz + 0.8, "#2f3e4f"); // island
    this.bb(L0, "marble", kx0 + 1.5, kx0 + 4.5, FL0 + 0.9, FL0 + 0.95, lz - 0.2, lz + 0.9, "#f3f1ec");
    for (let k = 0; k < 3; k++) {
      const x = kx0 + 2.1 + k * 0.9;
      this.cy(L0, "metal", 0.02, 0.02, 0.7, x, FL0 + 0.35, lz + 1.25, "#2b2d30", 8);
      this.cy(L0, "fabric", 0.2, 0.18, 0.08, x, FL0 + 0.72, lz + 1.25, "#2f3e4f", 20);
    }
    for (let k = 0; k < 5; k++) this.sp(L0, "fabric", 0.07, kx0 + 2 + k * 0.12, FL0 + 1.0, lz + 0.35, ["#e8261c", "#f2c230", "#5aa83a", "#ff7a2f", "#e8261c"][k], 1, 1, 1, 8); // fruit
    // Steam off the pan.
    const steamMat = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.18, depthWrite: false });
    for (let k = 0; k < 8; k++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), steamMat.clone());
      s.userData.t = k / 8;
      s.userData.x = sx - 0.22;
      s.userData.z = pz0 + 0.62;
      s.userData.y = FL0 + 1.06;
      this.levels.L0.add(s);
      this.steam.push(s);
    }
    /* Dining (ground floor, north-front). */
    const dz = (CZ + 3.5 + pz1) / 2, dx = px0 + 3.5;
    this.bb(L0, "wood", dx - 1.9, dx + 1.9, FL0 + 0.72, FL0 + 0.78, dz - 0.6, dz + 0.6, "#5a3a24");
    for (const ox of [-1.6, 1.6]) for (const oz of [-0.45, 0.45]) this.bx(L0, "wood", 0.08, 0.72, 0.08, dx + ox, FL0 + 0.36, dz + oz, "#4a2f1d");
    for (let k = 0; k < 4; k++)
      for (const s of [-1, 1]) {
        const x = dx - 1.35 + k * 0.9, z = dz + s * 0.95;
        this.chair(L0, x, FL0, z, s > 0 ? Math.PI : 0);
        this.cy(L0, "trim", 0.16, 0.16, 0.015, x, FL0 + 0.79, dz + s * 0.35, "#ffffff", 24);
        this.cy(L0, "trim", 0.035, 0.03, 0.14, x + 0.22, FL0 + 0.85, dz + s * 0.3, "#d7eef6", 10);
      }
    for (let k = 0; k < 3; k++) this.cy(L0, "gold", 0.03, 0.05, 0.4, dx - 0.6 + k * 0.6, FL0 + 0.98, dz, GOLD, 10);
    this.pic(L0, painting(1), 256, 192, 1.6, 1.2, dx, FL0 + 2.0, pz1 - 0.24, Math.PI);
    this.plant(L0, px0 + 0.7, FL0, pz1 - 0.7);
    /* Security room (ground floor, north-back): the CCTV wall. */
    const qx = px1 - 0.4, qz = (CZ + 3.5 + pz1) / 2;
    this.bb(L0, "wood", qx - 2.2, qx - 1.4, FL0, FL0 + 0.76, qz - 1.4, qz + 1.4, "#2b2d30");
    this.bb(L0, "dark", qx - 2.25, qx - 1.35, FL0 + 0.76, FL0 + 0.8, qz - 1.45, qz + 1.45, "#16171a");
    this.bx(L0, "dark", 0.25, 0.02, 0.6, qx - 1.8, FL0 + 0.81, qz, "#0d0e10"); // keyboard
    this.bx(L0, "dark", 0.1, 2.0, 3.2, qx - 0.05, FL0 + 1.8, qz, "#0d0e10"); // monitor wall frame
    for (let k = 0; k < 4; k++) {
      const m = new THREE.MeshBasicMaterial({ color: "#1a2a35", toneMapped: false });
      this.screens.push(m);
      const p = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 0.85), m);
      p.position.set(qx - 0.11, FL0 + 1.32 + Math.floor(k / 2) * 0.95, qz - 0.76 + (k % 2) * 1.52);
      p.rotation.y = -Math.PI / 2;
      p.userData.feed = k;
      this.levels.L0.add(p);
      this.camMeshes.push(p);
    }
    this.bx(L0, "metal", 0.6, 2.0, 0.6, qx - 0.35, FL0 + 1.0, qz + 2.4, "#1c1e21"); // server rack
    for (let k = 0; k < 10; k++) this.bx(L0, "glow", 0.02, 0.02, 0.02, qx - 0.66, FL0 + 0.3 + k * 0.17, qz + 2.3 + (k % 3) * 0.06, k % 4 ? "#3cff8c" : "#ff4a3a");
    this.chair(L0, qx - 2.7, FL0, qz, -Math.PI / 2, "#1c1e21");
    /* Hall: portraits, urns. */
    this.pic(L0, portrait, 256, 320, 1.2, 1.5, px1 - 0.24, FL0 + 2.1, CZ, -Math.PI / 2);
    for (const s of [-1, 1]) this.lathe(L0, "stone", [[0, 0], [0.18, 0.02], [0.25, 0.4], [0.14, 0.75], [0.11, 0.8], [0.2, 0.9], [0, 0.95]], px0 + 0.6, FL0, CZ + s * 3.0, "#d8cfbf", 20);
    /* Master bedroom (first floor, south-front). */
    const bx0 = px0 + 0.15, bz = (pz0 + CZ - 3.5) / 2;
    const bedX = bx0 + 2.2;
    this.bb(L1, "wood", bedX - 1.05, bedX + 1.05, FL1, FL1 + 0.45, bz - 1.2, bz + 1.0, "#3e2a1f"); // base
    this.bb(L1, "fabric", bedX - 1.0, bedX + 1.0, FL1 + 0.45, FL1 + 0.7, bz - 1.15, bz + 0.95, "#f4f1ea"); // mattress
    this.bb(L1, "fabric", bedX - 1.05, bedX + 1.05, FL1, FL1 + 1.6, bz - 1.38, bz - 1.2, "#6b2e3a"); // headboard
    for (const s of [-1, 1]) this.bb(L1, "fabric", bedX + s * 0.48 - 0.4, bedX + s * 0.48 + 0.4, FL1 + 0.7, FL1 + 0.86, bz - 1.12, bz - 0.78, "#ffffff");
    for (const s of [-1, 1]) {
      this.bb(L1, "wood", bedX + s * 1.5 - 0.3, bedX + s * 1.5 + 0.3, FL1, FL1 + 0.55, bz - 1.3, bz - 0.8, "#3e2a1f");
      this.cy(L1, "glow", 0.12, 0.16, 0.25, bedX + s * 1.5, FL1 + 0.85, bz - 1.05, "#ffe2b0", 16);
      this.cy(L1, "metal", 0.02, 0.02, 0.25, bedX + s * 1.5, FL1 + 0.65, bz - 1.05, GOLD, 8);
    }
    // Walk-in wardrobe along the east wall: open shelving in walnut, a rail of shirts,
    // hoodies and jackets, folded knits, a shoe rack, a full-length mirror and a bench.
    {
      const wx = px0 + 6.85, za = pz0 + 0.35, zb = CZ - 4.0;
      this.bb(L1, "wood", wx - 0.62, wx, FL1, FL1 + 2.6, za, za + 0.06, "#4a3426");
      this.bb(L1, "wood", wx - 0.62, wx, FL1, FL1 + 2.6, zb - 0.06, zb, "#4a3426");
      this.bb(L1, "wood", wx - 0.62, wx, FL1 + 2.54, FL1 + 2.6, za, zb, "#4a3426");
      this.bb(L1, "wood", wx - 0.04, wx, FL1, FL1 + 2.6, za, zb, "#5a4030");
      const rail = new THREE.CylinderGeometry(0.018, 0.018, zb - za - 0.2, 10);
      rail.rotateX(Math.PI / 2);
      this.add(L1, "metal", tint(at(rail, wx - 0.3, FL1 + 1.95, (za + zb) / 2), GOLD));
      const cols = ["#c3262d", "#1d1d22", "#2f5e7a", "#e9e6df", "#6b7a3a", "#8e4a26", "#f2c230", "#5b3f8c", "#3a3d42", "#d6d2c8", "#1f3b6e", "#a34a6a"];
      let k = 0;
      for (let z = za + 0.25; z < zb - 0.2; z += 0.16, k++) {
        const c = cols[k % cols.length], long = k % 3 === 0;
        this.bb(L1, "fabric", wx - 0.52, wx - 0.08, FL1 + (long ? 0.75 : 1.05), FL1 + 1.9, z - 0.05, z + 0.05, c);
        this.bb(L1, "fabric", wx - 0.5, wx - 0.1, FL1 + 1.82, FL1 + 1.93, z - 0.045, z + 0.045, c); // shoulders
        this.cy(L1, "metal", 0.006, 0.006, 0.08, wx - 0.3, FL1 + 1.98, z, "#bfc3c7", 6); // hanger hook
      }
      for (const yy of [2.2, 2.42]) {
        this.bb(L1, "wood", wx - 0.6, wx - 0.04, FL1 + yy - 0.02, FL1 + yy, za, zb, "#5a4030");
        for (let z = za + 0.2, j = 0; z < zb - 0.25; z += 0.34, j++) this.bb(L1, "fabric", wx - 0.5, wx - 0.12, FL1 + yy, FL1 + yy + 0.1, z, z + 0.28, cols[(j + 3) % cols.length]);
      }
      // Shoe rack below the short hems.
      this.bb(L1, "wood", wx - 0.55, wx - 0.05, FL1 + 0.3, FL1 + 0.33, za + 0.1, zb - 0.1, "#5a4030");
      for (let z = za + 0.25, j = 0; z < zb - 0.3; z += 0.36, j++) {
        const sc = ["#18191c", "#f2f2f2", "#8e4a26", "#c3262d"][j % 4];
        for (const o of [-0.06, 0.06]) this.bb(L1, "fabric", wx - 0.45, wx - 0.17, FL1 + 0.33, FL1 + 0.42, z + o - 0.045, z + o + 0.045, sc);
      }
      // Full-length mirror and a velvet bench.
      this.bb(L1, "metal", wx - 0.66, wx - 0.62, FL1 + 0.2, FL1 + 2.1, zb + 0.15, zb + 0.95, GOLD);
      // A real mirror: you see yourself (and the room) in it.
      const m = new Mirror(0.7, 1.8, { tint: "#f2f4f2", room: new THREE.Box3(new THREE.Vector3(wx - 6, FL1 - 0.3, zb - 6), new THREE.Vector3(wx, FL1 + 3.4, zb + 6)) });
      m.position.set(wx - 0.67, FL1 + 1.15, zb + 0.55);
      m.rotation.y = -Math.PI / 2;
      this.levels[L1].add(m);
      // A slim gold frame round it.
      const fx0 = wx - 0.69, fx1 = wx - 0.655;
      this.bb(L1, "metal", fx0, fx1, FL1 + 2.05, FL1 + 2.1, zb + 0.15, zb + 0.95, "#c9a24a");
      this.bb(L1, "metal", fx0, fx1, FL1 + 0.2, FL1 + 0.25, zb + 0.15, zb + 0.95, "#c9a24a");
      this.bb(L1, "metal", fx0, fx1, FL1 + 0.2, FL1 + 2.1, zb + 0.15, zb + 0.2, "#c9a24a");
      this.bb(L1, "metal", fx0, fx1, FL1 + 0.2, FL1 + 2.1, zb + 0.9, zb + 0.95, "#c9a24a");
      this.bb(L1, "fabric", wx - 2.1, wx - 1.5, FL1, FL1 + 0.45, (za + zb) / 2 - 0.6, (za + zb) / 2 + 0.6, "#6b2e3a");
      this.actSpots.wardrobe = { x: wx - 1.0, y: FL1, z: (za + zb) / 2, yaw: Math.PI / 2, state: "idle", stand: { x: wx - 1.0, z: (za + zb) / 2 + 1.0 }, label: "Walk-in wardrobe — pick your outfit" };
    }
    this.pic(L1, painting(2), 256, 192, 1.5, 1.1, bedX, FL1 + 2.3, bz - 1.37, 0);
    this.acUnit(L1, bedX, FL1 + 3.2, pz0 + 0.3, 0);
    // Duvet over the sleeper (a resident lies under it, see people()).
    this.bb(L1, "fabric", bedX - 1.02, bedX + 1.02, FL1 + 0.7, FL1 + 0.95, bz - 0.5, bz + 0.97, "#c7d6e4");
    /* Bathroom (first floor, south-back). */
    const wx0 = px0 + 7.1;
    const tile = canvasTexture(256, 256, (c, w, h) => {
      c.fillStyle = "#dfe7ea";
      c.fillRect(0, 0, w, h);
      c.strokeStyle = "#b9c4c8";
      c.lineWidth = 3;
      for (let k = 0; k <= 8; k++) {
        c.beginPath();
        c.moveTo((k * w) / 8, 0);
        c.lineTo((k * w) / 8, h);
        c.moveTo(0, (k * h) / 8);
        c.lineTo(w, (k * h) / 8);
        c.stroke();
      }
    });
    if (tile) {
      tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
      tile.repeat.set(6, 3);
    }
    const tiles = new THREE.Mesh(new THREE.PlaneGeometry(px1 - wx0 - 0.4, 3.0), new THREE.MeshStandardMaterial({ map: tile, roughness: 0.2 }));
    tiles.position.set((wx0 + px1) / 2, FL1 + 1.5, pz0 + 0.16);
    this.levels.L1.add(tiles);
    // Shower: glass cubicle, rain head, tray; the resident showers behind frosted glass.
    const shx = px1 - 1.1, shz = pz0 + 1.1;
    this.bb(L1, "marble", shx - 0.85, shx + 0.85, FL1, FL1 + 0.06, shz - 0.85, shz + 0.85, "#f2f2f0");
    for (const [w, d, x, z] of [[1.7, 0.02, shx, shz + 0.85], [0.02, 1.7, shx - 0.85, shz]] as [number, number, number, number][]) {
      const g = new THREE.Mesh(new THREE.BoxGeometry(w, 2.2, d), this.frosted);
      g.position.set(x, FL1 + 1.15, z);
      this.levels.L1.add(g);
    }
    this.cy(L1, "metal", 0.02, 0.02, 0.6, shx, FL1 + 2.35, shz - 0.6, "#c9cdd0", 8);
    this.cy(L1, "metal", 0.16, 0.16, 0.03, shx, FL1 + 2.2, shz - 0.3, "#c9cdd0", 24);
    const dropGeo = new THREE.SphereGeometry(0.012, 5, 3);
    dropGeo.scale(1, 3, 1);
    this.shower = new THREE.InstancedMesh(dropGeo, new THREE.MeshStandardMaterial({ color: "#dff3ff", transparent: true, opacity: 0.8, roughness: 0.05 }), 160);
    this.shower.frustumCulled = false;
    this.levels.L1.add(this.shower);
    for (let k = 0; k < 160; k++) this.showerDrops.push(new THREE.Vector3(shx + (Math.random() - 0.5) * 0.3, FL1 + 2.2 - Math.random() * 2.1, shz - 0.3 + (Math.random() - 0.5) * 0.3));
    // Tub, vanity with mirror, towels.
    this.bb(L1, "marble", wx0 + 0.4, wx0 + 2.2, FL1, FL1 + 0.55, pz0 + 0.3, pz0 + 1.1, "#fbfbf9");
    this.bb(L1, "trim", wx0 + 0.5, wx0 + 2.1, FL1 + 0.48, FL1 + 0.5, pz0 + 0.4, pz0 + 1.0, "#9fd0e6");
    this.bb(L1, "wood", wx0 + 2.7, wx0 + 4.1, FL1, FL1 + 0.82, CZ - 4.2, CZ - 3.6, "#3e2a1f");
    this.bb(L1, "marble", wx0 + 2.65, wx0 + 4.15, FL1 + 0.82, FL1 + 0.86, CZ - 4.25, CZ - 3.6, "#f2f2f0");
    this.bb(L1, "metal", wx0 + 2.8, wx0 + 4.0, FL1 + 1.2, FL1 + 2.1, CZ - 3.62, CZ - 3.6, "#cfe2ea");
    for (let k = 0; k < 3; k++) this.bb(L1, "fabric", wx0 + 0.5 + k * 0.5, wx0 + 0.9 + k * 0.5, FL1 + 1.0, FL1 + 1.6, CZ - 3.64, CZ - 3.6, ["#ffffff", "#d9c7a8", "#ffffff"][k]);
    /* Study (first floor, north-front): armchair, bookshelves, desk. */
    const tz = (CZ + 3.5 + pz1) / 2, tx = px0 + 2.6;
    this.armchair(L1, tx, FL1, tz + 0.4, Math.PI * 0.85);
    this.cy(L1, "metal", 0.015, 0.015, 1.5, tx + 0.9, FL1 + 0.75, tz + 0.9, GOLD, 8);
    this.add(L1, "glow", tint(at(new THREE.ConeGeometry(0.2, 0.25, 20, 1, true), tx + 0.9, FL1 + 1.55, tz + 0.9), "#ffe2b0"));
    for (let s = 0; s < 2; s++) {
      const x0 = px0 + 0.3 + s * 3.4;
      this.bb(L1, "wood", x0, x0 + 3.0, FL1, FL1 + 2.6, pz1 - 0.55, pz1 - 0.2, "#4a3426");
      for (let shelf = 0; shelf < 5; shelf++) {
        const y = FL1 + 0.15 + shelf * 0.5;
        for (let b = 0; b < 16; b++) {
          const hb = 0.28 + ((b * 7 + shelf * 3) % 5) * 0.03;
          this.bx(L1, "fabric", 0.14, hb, 0.24, x0 + 0.15 + b * 0.18, y + hb / 2, pz1 - 0.42, ["#8e1c22", "#2f5e7a", "#d4a548", "#2f6d4f", "#e6dfcf", "#4a3426"][(b + shelf) % 6]);
        }
      }
    }
    this.bb(L1, "wood", px0 + 4.4, px0 + 6.4, FL1 + 0.74, FL1 + 0.78, CZ + 4.2, CZ + 5.2, "#5a3a24"); // desk
    for (const ox of [4.5, 6.3]) this.bx(L1, "wood", 0.06, 0.74, 0.9, px0 + ox, FL1 + 0.37, CZ + 4.7, "#4a2f1d");
    this.bx(L1, "dark", 0.6, 0.38, 0.03, px0 + 5.4, FL1 + 1.0, CZ + 4.4, "#0b0c0e"); // laptop screen
    this.bx(L1, "metal", 0.6, 0.02, 0.4, px0 + 5.4, FL1 + 0.8, CZ + 4.65, "#9a9ea3");
    /* Home gym (first floor, north-back). */
    const gx0 = px0 + 7.2, gz = (CZ + 3.5 + pz1) / 2;
    this.bb(L1, "fabric", gx0, px1 - 0.2, FL1, FL1 + 0.02, CZ + 3.6, pz1 - 0.2, "#1d1f22"); // rubber floor
    this.bb(L1, "dark", gx0 + 0.4, gx0 + 2.4, FL1, FL1 + 0.22, gz - 0.4, gz + 0.4, "#202226"); // treadmill
    this.bb(L1, "dark", gx0 + 2.2, gx0 + 2.35, FL1, FL1 + 1.3, gz - 0.4, gz + 0.4, "#2b2d30");
    this.bb(L1, "glow", gx0 + 2.18, gx0 + 2.2, FL1 + 1.1, FL1 + 1.3, gz - 0.25, gz + 0.25, "#1d6cff");
    this.bb(L1, "dark", gx0 + 3.4, gx0 + 4.6, FL1 + 0.4, FL1 + 0.5, gz - 0.2, gz + 0.2, "#1d1f22"); // bench
    for (let k = 0; k < 6; k++) {
      const x = gx0 + 3.2 + k * 0.32;
      for (const s of [-1, 1]) this.cy(L1, "metal", 0.07, 0.07, 0.06, x, FL1 + 0.5 + Math.floor(k / 3) * 0.3, pz1 - 0.4 + s * 0.12, "#2b2d30", 16);
    }
    this.bb(L1, "metal", gx0 + 3.1, gx0 + 5.1, FL1 + 0.35, FL1 + 0.38, pz1 - 0.6, pz1 - 0.2, "#7e8285");
    // The mirror wall (a real one: watch your form, or flex).
    this.bb(L1, "metal", gx0 + 0.25, gx0 + 4.85, FL1 + 0.26, FL1 + 2.44, CZ + 3.6, CZ + 3.62, "#2b2d30");
    const gm = new Mirror(4.5, 2.1, { res: 768, room: new THREE.Box3(new THREE.Vector3(gx0 - 0.5, FL1 - 0.3, CZ + 3.6), new THREE.Vector3(px1 + 0.5, FL1 + 3.4, pz1 + 0.5)) });
    gm.position.set(gx0 + 2.55, FL1 + 1.35, CZ + 3.63);
    this.levels[L1].add(gm);
    this.pic(L1, (c, w, h) => {
      c.fillStyle = "#101114";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#f2c230";
      c.font = `900 ${h * 0.4}px ${F_SANS}`;
      c.textAlign = "center";
      c.fillText("NO PAIN", w / 2, h * 0.45);
      c.fillText("NO GAIN", w / 2, h * 0.88);
    }, 256, 192, 1.2, 0.9, px1 - 0.24, FL1 + 2.0, gz, -Math.PI / 2);
    this.acUnit(L1, gx0 + 2, FL1 + 3.2, pz1 - 0.3, Math.PI);
    this.gymKit(gx0, CZ, FL1);
  }

  /**
   * The rest of the home gym: a power rack with a loaded barbell and plates, a cable
   * crossover, a rowing machine, an exercise bike, a punching bag, kettlebells,
   * medicine balls, a Swiss ball, a yoga mat, a pull-up bar, a wall TV and a water cooler.
   * Positions are from the room's west edge (a) and the house centreline (b).
   */
  private gymKit(gx0: number, CZ: number, FL1: number) {
    const L1: Level = "L1";
    const X = (a: number) => gx0 + a, Z = (b: number) => CZ + b, Y = (h: number) => FL1 + h;
    // Your workouts (Ride.homeAction / E at the kit). x, y, z is where the figure's root goes:
    // for push-ups that's your toes, on the bench a point a hip-height past your feet.
    this.actSpots.pushup = { x: X(1.75), y: Y(0.03), z: Z(4.8), yaw: Math.PI / 2, state: "pushup", lie: "prone", stand: { x: X(2.3), z: Z(5.4) }, label: "Push-ups on the gym floor (facing the mirror wall)" };
    this.actSpots.bench = { x: X(2.6), y: Y(0.62), z: Z(7.75), yaw: -Math.PI / 2, state: "bench", lie: true, prop: "barbell", stand: { x: X(4.0), z: Z(7.05) }, label: "Bench press" };
    this.actSpots.muscleup = { x: X(5.35), y: Y(0.15), z: Z(9.55), yaw: 0, state: "muscleup", stand: { x: X(5.35), z: Z(8.35) }, label: "Muscle-ups on the rack's pull-up bar" };
    this.actSpots.squat = { x: X(4.9), y: Y(0.02), z: Z(6.0), yaw: Math.PI, state: "squat", prop: "barbell", stand: { x: X(4.9), z: Z(6.0) }, label: "Back squats (watch your form in the mirror)" };
    this.actSpots.deadlift = { x: X(3.4), y: Y(0.02), z: Z(6.1), yaw: Math.PI, state: "deadlift", prop: "barbell", stand: { x: X(3.4), z: Z(6.1) }, label: "Deadlifts (bar from the floor)" };
    this.actSpots.press = { x: X(3.4), y: Y(0.02), z: Z(4.95), yaw: Math.PI, state: "press", prop: "barbell", stand: { x: X(3.4), z: Z(4.95) }, label: "Overhead press (in front of the mirror)" };
    this.actSpots.curl = { x: X(1.9), y: Y(0.02), z: Z(6.9), yaw: Math.PI, state: "curl", prop: "dumbbells", stand: { x: X(1.9), z: Z(6.9) }, label: "Dumbbell curls" };
    const steel = "#3a3d42", chrome = "#c9ccd0", black = "#16171a", red = "#c3262d", yellow = "#f2c230";
    const cylX = (mat: "metal" | "dark" | "fabric", r: number, len: number, a: number, h: number, b: number, c: string, seg = 20) => this.add(L1, mat, tint(at(new THREE.CylinderGeometry(r, r, len, seg).rotateZ(Math.PI / 2), X(a), Y(h), Z(b)), c));
    const cylZ = (mat: "metal" | "dark" | "fabric", r: number, len: number, a: number, h: number, b: number, c: string, seg = 20) => this.add(L1, mat, tint(at(new THREE.CylinderGeometry(r, r, len, seg).rotateX(Math.PI / 2), X(a), Y(h), Z(b)), c));
    // Power rack on a lifting platform, barbell racked on the J-hooks, plates on both ends.
    this.bb(L1, "wood", X(4.45), X(6.05), Y(0.02), Y(0.06), Z(8.5), Z(10.7), "#8a6a45");
    this.bb(L1, "fabric", X(4.45), X(6.05), Y(0.06), Y(0.07), Z(9.1), Z(10.1), black);
    for (const a of [4.8, 5.9]) for (const b of [8.95, 10.25]) this.bx(L1, "metal", 0.08, 2.35, 0.08, X(a), Y(1.24), Z(b), steel);
    for (const a of [4.8, 5.9]) this.bx(L1, "metal", 0.08, 0.08, 1.38, X(a), Y(2.38), Z(9.6), steel);
    for (const b of [8.95, 10.25]) this.bx(L1, "metal", 1.18, 0.08, 0.08, X(5.35), Y(2.38), Z(b), steel);
    this.bx(L1, "metal", 1.25, 0.05, 0.05, X(5.35), Y(2.3), Z(9.6), chrome); // pull-up handle on top
    for (const b of [8.95, 10.25]) this.bx(L1, "metal", 0.14, 0.06, 0.12, X(4.72), Y(1.32), Z(b), red); // J-hooks
    cylZ("metal", 0.016, 2.2, 4.72, 1.4, 9.6, chrome, 12); // the bar
    for (const s of [-1, 1]) {
      cylZ("metal", 0.026, 0.42, 4.72, 1.4, 9.6 + s * 0.88, chrome, 12); // sleeves
      cylZ("dark", 0.225, 0.05, 4.72, 1.4, 9.6 + s * 0.72, red); // 25 kg
      cylZ("dark", 0.225, 0.045, 4.72, 1.4, 9.6 + s * 0.77, "#1f5fbf"); // 20 kg
      cylZ("dark", 0.16, 0.035, 4.72, 1.4, 9.6 + s * 0.815, yellow); // 15 kg
      cylZ("metal", 0.04, 0.04, 4.72, 1.4, 9.6 + s * 0.85, chrome, 12); // collar
    }
    // Spare plates leaning on the platform; a plate tree.
    for (let k = 0; k < 3; k++) this.add(L1, "dark", tint(at(new THREE.CylinderGeometry(0.225 - k * 0.03, 0.225 - k * 0.03, 0.05, 20).rotateZ(Math.PI / 2).rotateZ(-0.2), X(4.25 - k * 0.06), Y(0.24), Z(10.95)), [red, "#1f5fbf", yellow][k]));
    this.cy(L1, "metal", 0.03, 0.03, 1.2, X(3.9), Y(0.6), Z(8.85), steel, 10);
    this.cy(L1, "metal", 0.25, 0.25, 0.04, X(3.9), Y(0.02), Z(8.85), steel, 20);
    for (let k = 0; k < 4; k++) cylX("dark", 0.2 - k * 0.025, 0.04, 3.9 + (k % 2 ? 0.07 : -0.07), 0.4 + k * 0.25, 8.85, [black, "#1f5fbf", red, black][k]);
    // Cable crossover along the mirror wall: two towers with weight stacks, a top beam, pulleys, handles.
    for (const a of [3.95, 5.85]) {
      this.bx(L1, "metal", 0.36, 2.3, 0.42, X(a), Y(1.15), Z(4.15), steel);
      this.bx(L1, "dark", 0.2, 0.9, 0.12, X(a), Y(0.55), Z(4.4), black); // stack
      for (let k = 0; k < 8; k++) this.bx(L1, "metal", 0.21, 0.01, 0.13, X(a), Y(0.15 + k * 0.11), Z(4.4), chrome);
      this.cy(L1, "metal", 0.06, 0.06, 0.05, X(a), Y(2.0), Z(4.42), chrome, 14);
      this.bx(L1, "metal", 0.01, 1.55, 0.01, X(a + (a < 5 ? 0.2 : -0.2)), Y(1.25), Z(4.45), black); // cable
      this.bx(L1, "metal", 0.16, 0.04, 0.04, X(a + (a < 5 ? 0.2 : -0.2)), Y(0.47), Z(4.45), yellow); // handle
    }
    this.bx(L1, "metal", 2.0, 0.12, 0.12, X(4.9), Y(2.36), Z(4.15), steel);
    // Rowing machine: rail, sliding seat, flywheel housing, footrests, handle.
    this.bx(L1, "metal", 2.3, 0.06, 0.14, X(1.7), Y(0.22), Z(9.6), chrome);
    for (const a of [0.7, 2.75]) this.bx(L1, "metal", 0.08, 0.2, 0.34, X(a), Y(0.1), Z(9.6), steel);
    this.bx(L1, "fabric", 0.34, 0.06, 0.28, X(2.0), Y(0.29), Z(9.6), black);
    cylZ("dark", 0.26, 0.2, 0.62, 0.38, 9.6, black, 24);
    cylZ("metal", 0.08, 0.22, 0.62, 0.38, 9.6, chrome, 14);
    for (const s of [-1, 1]) this.bx(L1, "dark", 0.18, 0.04, 0.12, X(1.05), Y(0.24), Z(9.6 + s * 0.1), black);
    this.bx(L1, "metal", 0.04, 0.04, 0.5, X(1.2), Y(0.45), Z(9.6), steel);
    // Exercise bike: frame, flywheel, seat, bars and a little console.
    {
      const a = 1.05, b = 10.95;
      this.bx(L1, "metal", 0.9, 0.06, 0.4, X(a), Y(0.03), Z(b), steel);
      cylZ("dark", 0.24, 0.07, a - 0.32, 0.32, b, "#2b2d30", 24);
      this.add(L1, "metal", tint(at(new THREE.BoxGeometry(0.07, 0.95, 0.07).rotateZ(0.35), X(a + 0.05), Y(0.5), Z(b)), steel));
      this.add(L1, "metal", tint(at(new THREE.BoxGeometry(0.07, 0.95, 0.07).rotateZ(-0.3), X(a - 0.2), Y(0.55), Z(b)), steel));
      this.bx(L1, "fabric", 0.28, 0.07, 0.2, X(a + 0.22), Y(0.98), Z(b), black);
      this.bx(L1, "metal", 0.05, 0.05, 0.52, X(a - 0.36), Y(1.1), Z(b), steel);
      this.bx(L1, "glow", 0.12, 0.08, 0.02, X(a - 0.36), Y(1.18), Z(b - 0.02), "#2fa3ff");
    }
    // Punching bag on a chain from the ceiling.
    this.cy(L1, "fabric", 0.18, 0.18, 1.0, X(1.3), Y(1.45), Z(5.7), red, 20);
    this.sp(L1, "fabric", 0.18, X(1.3), Y(1.95), Z(5.7), red, 1, 0.3, 1, 16);
    this.sp(L1, "fabric", 0.18, X(1.3), Y(0.95), Z(5.7), red, 1, 0.3, 1, 16);
    this.cy(L1, "metal", 0.012, 0.012, 1.3, X(1.3), Y(2.65), Z(5.7), chrome, 6);
    this.bx(L1, "metal", 0.4, 0.06, 0.06, X(1.3), Y(3.3), Z(5.7), steel);
    // Kettlebells and medicine balls along the back wall.
    for (let k = 0; k < 6; k++) {
      const a = 0.4 + k * 0.36, r = 0.09 + k * 0.012;
      this.sp(L1, "dark", r, X(a), Y(r * 0.95), Z(11.45), [black, black, "#1f5fbf", yellow, red, black][k], 1, 0.95, 1, 14);
      this.add(L1, "metal", tint(at(new THREE.TorusGeometry(r * 0.55, 0.018, 6, 14, Math.PI), X(a), Y(r * 1.7), Z(11.45)), black));
    }
    for (let k = 0; k < 3; k++) this.sp(L1, "fabric", 0.16, X(2.95 + k * 0.05), Y(0.16 + k * 0.3), Z(11.0), ["#3f7f33", "#1f5fbf", red][k], 1, 1, 1, 16);
    this.sp(L1, "fabric", 0.32, X(3.0), Y(0.33), Z(6.3), "#2fa3ff", 1, 1, 1, 20); // Swiss ball
    this.bb(L1, "fabric", X(0.35), X(1.0), Y(0.02), Y(0.03), Z(4.1), Z(5.0), "#7d4fa3"); // yoga mat
    for (let k = 0; k < 3; k++) cylZ("fabric", 0.07, 0.62, 0.45, 0.07 + k * 0.14, 6.6, ["#2fa3a0", "#ff7a2f", "#7d4fa3"][k], 14); // rolled mats
    // Pull-up bar on the east wall; wall TV playing a workout; a water cooler.
    for (const b of [5.7, 6.9]) this.bx(L1, "metal", 0.4, 0.06, 0.06, X(5.9), Y(2.25), Z(b), steel);
    cylZ("metal", 0.02, 1.3, 5.72, 2.25, 6.3, chrome, 10);
    this.pic(L1, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, "#0d2238");
      g.addColorStop(1, "#1d5c8c");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#f2c230";
      c.font = `900 ${h * 0.16}px ${F_SANS}`;
      c.fillText("HIIT · ROUND 3", w * 0.06, h * 0.22);
      c.fillStyle = "#ffffff";
      c.font = `800 ${h * 0.34}px ${F_SANS}`;
      c.fillText("00:45", w * 0.06, h * 0.62);
      c.font = `600 ${h * 0.11}px ${F_SANS}`;
      c.fillText("burpees · squat jumps · plank", w * 0.06, h * 0.84);
      c.fillStyle = "#c3262d";
      c.fillRect(w * 0.06, h * 0.9, w * 0.62, h * 0.04);
    }, 512, 288, 1.5, 0.85, X(6.06), Y(1.75), Z(8.9), -Math.PI / 2, 0.8);
    this.bx(L1, "dark", 0.06, 0.9, 1.55, X(6.08), Y(1.75), Z(8.9), black);
    this.cy(L1, "fabric", 0.15, 0.15, 0.95, X(0.3), Y(0.48), Z(8.75), "#eef2f4", 16);
    this.cy(L1, "glow", 0.13, 0.13, 0.36, X(0.3), Y(1.14), Z(8.75), "#7fd2ff", 16);
  }

  private plant(lv: Level, x: number, y: number, z: number) {
    this.lathe(lv, "stone", [[0, 0], [0.2, 0], [0.26, 0.45], [0.28, 0.5], [0, 0.5]], x, y, z, "#e8e2d6", 20);
    for (let k = 0; k < 7; k++) this.sp(lv, "fabric", 0.22, x + Math.cos(k * 0.9) * 0.15, y + 0.75 + (k % 3) * 0.18, z + Math.sin(k * 0.9) * 0.15, ["#2f6b2c", "#3f7f33", "#5c9a3f"][k % 3], 1, 1.2, 1, 10);
  }
  private chair(lv: Level, x: number, y: number, z: number, ry: number, c = "#6b2e3a") {
    const g: Part[] = [
      tint(at(new THREE.BoxGeometry(0.46, 0.08, 0.46), 0, 0.46, 0), c),
      tint(at(new THREE.BoxGeometry(0.46, 0.6, 0.06), 0, 0.8, -0.2), "#4a2f1d"),
    ];
    for (const ox of [-0.19, 0.19]) for (const oz of [-0.19, 0.19]) g.push(tint(at(new THREE.BoxGeometry(0.05, 0.44, 0.05), ox, 0.22, oz), "#4a2f1d"));
    const m = mergeParts(g);
    m.rotateY(ry);
    this.add(lv, "wood", at(m, x, y, z));
  }
  private armchair(lv: Level, x: number, y: number, z: number, ry: number) {
    const c = "#2f4d3a";
    const g: Part[] = [
      tint(at(new THREE.BoxGeometry(0.9, 0.42, 0.85), 0, 0.21, 0), c),
      tint(at(new THREE.BoxGeometry(0.9, 0.7, 0.2), 0, 0.75, -0.33), c),
      tint(at(new THREE.BoxGeometry(0.16, 0.25, 0.85), -0.37, 0.54, 0), c),
      tint(at(new THREE.BoxGeometry(0.16, 0.25, 0.85), 0.37, 0.54, 0), c),
    ];
    const m = mergeParts(g);
    m.rotateY(ry);
    this.add(lv, "fabric", at(m, x, y, z));
  }

  /* ---------------------------------------------------------------- roof */

  private roof() {
    const { px0, px1, pz0, pz1, CZ, TOP } = this;
    const R: Level = "roof", y = TOP + 0.5;
    const hx = (px0 + px1) / 2 + 0.4;
    // Helipad: dark circle, yellow ring, white H, edge lights.
    this.cy(R, "stone", 4.4, 4.4, 0.04, hx, y + 0.02, CZ, "#2f3236", 64);
    const ring = new THREE.RingGeometry(3.7, 3.95, 64);
    ring.rotateX(-Math.PI / 2);
    this.add(R, "trim", tint(at(ring, hx, y + 0.045, CZ), "#f2c230"));
    for (const [w, d, x, z] of [[0.5, 3.0, -0.8, 0], [0.5, 3.0, 0.8, 0], [1.6, 0.5, 0, 0]] as [number, number, number, number][]) this.bx(R, "trim", w, 0.01, d, hx + x, y + 0.05, CZ + z, "#ffffff");
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      this.cy(R, "glow", 0.06, 0.06, 0.08, hx + Math.cos(a) * 4.25, y + 0.08, CZ + Math.sin(a) * 4.25, k % 2 ? "#3cff8c" : "#ffffff", 8);
    }
    // Chimneys, AC condensers with fans, solar panels and a water tank.
    for (const z of [pz0 + 1.2, pz1 - 1.2])
      for (const x of [px0 + 1.4, px1 - 1.4]) {
        this.bx(R, "stone", 0.9, 1.5, 0.6, x, y + 0.75, z, WHITE);
        this.bx(R, "trim", 1.05, 0.15, 0.75, x, y + 1.55, z, CREAM);
        for (const s of [-1, 1]) this.cy(R, "stone", 0.1, 0.12, 0.35, x + s * 0.22, y + 1.8, z, "#a0664a", 12);
      }
    for (const z of [pz0 + 2.3, pz0 + 3.5, pz1 - 2.3, pz1 - 3.5]) this.condenser(R, px1 - 1.0, y, z, 0.9);
    for (let k = 0; k < 4; k++) {
      const g = new THREE.BoxGeometry(1.6, 0.05, 1.0);
      g.rotateX(-0.35);
      this.add(R, "metal", tint(at(g, px0 + 2.0 + k * 1.75, y + 0.5, pz0 + 1.0), "#1e3354"));
    }
    this.cy(R, "metal", 0.7, 0.7, 1.3, px0 + 2.2, y + 0.65, pz1 - 2.4, "#e9e9e6", 24);
    // Flagpole with the tricolour.
    const fx = px0 + 1.0;
    this.cy(R, "metal", 0.05, 0.06, 5, fx, y + 2.5, CZ, "#e9e9e6", 12);
    this.sp(R, "gold", 0.1, fx, y + 5.05, CZ, GOLD);
    const fg = new THREE.PlaneGeometry(2.4, 1.6, 16, 6);
    fg.translate(1.2, 0, 0);
    const ft = canvasTexture(300, 200, (c, w, h) => {
      c.fillStyle = "#ff9933";
      c.fillRect(0, 0, w, h / 3);
      c.fillStyle = "#ffffff";
      c.fillRect(0, h / 3, w, h / 3);
      c.fillStyle = "#138808";
      c.fillRect(0, (2 * h) / 3, w, h / 3);
      c.strokeStyle = "#000080";
      c.lineWidth = 3;
      c.beginPath();
      c.arc(w / 2, h / 2, h / 7, 0, Math.PI * 2);
      c.stroke();
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2;
        c.beginPath();
        c.moveTo(w / 2, h / 2);
        c.lineTo(w / 2 + Math.cos(a) * (h / 7), h / 2 + Math.sin(a) * (h / 7));
        c.lineWidth = 1;
        c.stroke();
      }
    });
    this.flag = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ map: ft, color: ft ? "#ffffff" : "#ff9933", side: THREE.DoubleSide, roughness: 0.8 }));
    this.flag.position.set(fx, y + 4.1, CZ);
    this.flag.rotation.y = -Math.PI / 2;
    this.flagBase = (fg.getAttribute("position").array as Float32Array).slice();
    this.levels.roof.add(this.flag);
    // The helicopter (outside the cut-away groups so it stays when the roof lifts).
    this.heliObj = this.helicopter();
    this.heliObj.position.set(hx, y + 0.05, CZ);
    this.heliObj.rotation.y = -Math.PI / 2;
    this.group.add(this.heliObj);
    this.heli = { x: hx, y: y + 0.05, z: CZ, phase: "On the helipad", speed: 0 };
  }

  private helicopter() {
    const g = new THREE.Group();
    const p: Part[] = [];
    const body = new THREE.SphereGeometry(1, 28, 18);
    body.scale(0.95, 0.95, 1.9);
    p.push(tint(at(body, 0, 1.45, 0.3), "#f4f4f2"));
    const stripe = new THREE.CylinderGeometry(0.97, 0.97, 0.25, 28, 1, true);
    stripe.rotateX(Math.PI / 2);
    stripe.scale(1, 1, 1);
    p.push(tint(at(stripe, 0, 1.45, -0.6), "#1a3d7a"));
    const glass = new THREE.SphereGeometry(0.9, 24, 14, -Math.PI / 2, Math.PI, 0, Math.PI * 0.6);
    glass.scale(0.95, 0.8, 1.2);
    glass.rotateX(-0.3);
    p.push(tint(at(glass, 0, 1.6, 1.15), "#1b2733"));
    const boom = new THREE.CylinderGeometry(0.12, 0.32, 4.2, 16);
    boom.rotateX(Math.PI / 2);
    p.push(tint(at(boom, 0, 1.7, -3.3), "#f4f4f2"));
    p.push(tint(at(new THREE.BoxGeometry(0.08, 1.0, 0.7), 0, 2.1, -5.3), "#1a3d7a"));
    p.push(tint(at(new THREE.BoxGeometry(1.3, 0.06, 0.4), 0, 1.75, -5.1), "#f4f4f2"));
    for (const s of [-1, 1]) {
      p.push(tint(at(new THREE.BoxGeometry(0.08, 0.08, 3.0), s * 0.85, 0.08, 0.2), "#2b2d30"));
      for (const z of [-0.6, 1.0]) p.push(tint(at(new THREE.BoxGeometry(0.06, 0.55, 0.06).rotateZ(s * 0.35), s * 0.72, 0.38, z), "#2b2d30"));
    }
    p.push(tint(at(new THREE.CylinderGeometry(0.12, 0.16, 0.45, 12), 0, 2.55, 0.2), "#2b2d30"));
    const m = new THREE.Mesh(mergeParts(p), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.4 }));
    m.castShadow = true;
    g.add(m);
    this.rotor = new THREE.Group();
    const rp: Part[] = [];
    for (let k = 0; k < 4; k++) {
      const b = new THREE.BoxGeometry(5.0, 0.04, 0.24);
      b.translate(2.5, 0, 0);
      b.rotateY((k * Math.PI) / 2);
      rp.push(tint(b, "#1d1f22"));
    }
    this.rotor.add(new THREE.Mesh(mergeParts(rp), this.mats.dark));
    this.rotor.position.set(0, 2.8, 0.2);
    g.add(this.rotor);
    this.tailRotor = new THREE.Group();
    const tr = new THREE.BoxGeometry(0.05, 1.1, 0.12);
    this.tailRotor.add(new THREE.Mesh(tint(tr, "#1d1f22"), this.mats.dark));
    this.tailRotor.position.set(0.12, 2.1, -5.25);
    g.add(this.tailRotor);
    this.beacon = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: "#ff2a1a", toneMapped: false }));
    this.beacon.position.set(0, 2.65, -5.3);
    g.add(this.beacon);
    return g;
  }

  /* -------------------------------------------------------------- people */

  private people() {
    const { px0, px1, pz0, pz1, CZ, FL0, FL1 } = this;
    const look = (o: Partial<AvatarLook>): Partial<AvatarLook> => ({ ...o, outfit: "bomber", hairStyle: "quiff", glasses: false });
    const add = (id: string, name: string, room: string, doing: string, state: AvatarState, lv: "L0" | "L1" | "site", lk: Partial<AvatarLook>, x: number, y: number, z: number, ry: number, lie = false) => {
      const a = new Avatar({ look: look(lk) });
      a.update(0.016, state, 0, 0);
      if (lie) {
        const holder = new THREE.Group();
        holder.position.set(x, y, z);
        holder.rotation.y = ry;
        a.root.rotation.x = -Math.PI / 2;
        holder.add(a.root);
        this.levels[lv].add(holder);
      } else {
        a.root.position.set(x, y, z);
        a.root.rotation.y = ry;
        this.levels[lv].add(a.root);
      }
      this.residents.push({ id, name, room, doing, avatar: a, state, level: lv });
    };
    const lz = (pz0 + CZ - 3.5) / 2;
    // Your own spots: the sofa facing the TV, the shower, the study armchair, the bed.
    this.actSpots.tv = { x: px0 + 3.5, y: FL0 + 0.35, z: lz + 1.6, yaw: Math.PI, state: "sit", stand: { x: px0 + 3.5 + 1.8, z: lz + 2.1 }, label: "Watching cricket on the TV" };
    add("chef", "Chef Raju", "Kitchen", "Cooking dal makhani", "cook", "L0", { skin: "#b9825b", jacket: "#f4f4f2", trim: "#f4f4f2", tee: "#f4f4f2", jeans: "#2b2d30", hair: "#1b120d", beardOn: true }, px0 + 9.5 - 0.22, FL0, pz0 + 1.35, Math.PI);
    const dz = (CZ + 3.5 + pz1) / 2;
    add("diner1", "Meera", "Dining room", "Having dinner", "eat", "L0", { skin: "#e6bc9a", jacket: "#8e1c22", tee: "#8e1c22", jeans: "#3a2a4a", hair: "#2a1a12", beardOn: false }, px0 + 3.5 - 0.45, FL0 + 0.36, dz - 0.95, 0);
    add("diner2", "Arjun", "Dining room", "Having dinner", "eat", "L0", { skin: "#c68a64", jacket: "#2f6d4f", tee: "#2f6d4f", jeans: "#2b2d30", hair: "#1b120d", beardOn: true }, px0 + 3.5 + 0.45, FL0 + 0.36, dz + 0.95, Math.PI);
    add("guard", "Officer Singh", "Security room", "Watching the CCTV wall", "type", "L0", { skin: "#b9825b", jacket: "#1f2e4a", tee: "#1f2e4a", jeans: "#1f2e4a", hair: "#1b120d", beardOn: true }, px1 - 0.4 - 2.6, FL0 + 0.36, dz, Math.PI / 2);
    const bz = (pz0 + CZ - 3.5) / 2;
    this.actSpots.sleep = { x: px0 + 0.15 + 2.2 + 0.3, y: FL1 + 0.84, z: bz + 0.85, yaw: 0, state: "sleep", lie: true, stand: { x: px0 + 4.4, z: bz + 0.6 }, label: "Fast asleep" };
    this.actSpots.shower = { x: px1 - 1.1, y: FL1 + 0.06, z: pz0 + 1.2, yaw: 0, state: "shower", stand: { x: px1 - 1.1, z: pz0 + 2.6 }, label: "In the shower" };
    const tz = (CZ + 3.5 + pz1) / 2;
    this.actSpots.read = { x: px0 + 2.6, y: FL1 + 0.32, z: tz + 0.4, yaw: Math.PI * 0.85, state: "read", stand: { x: px0 + 3.4, z: tz - 0.6 }, label: "Reading the newspaper" };
    add("gate", "Bahadur", "Gatehouse", "On duty at the gate", "idle", "site", { skin: "#b9825b", jacket: "#5a5f3a", tee: "#5a5f3a", jeans: "#3a3d2a", hair: "#1b120d", beardOn: true }, this.X0 + 2.0, 0.3, CZ + 3.6, -Math.PI / 2);
    // Newspaper in the reader's hands.
    const nt = canvasTexture(256, 180, newspaper);
    this.news = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.44), new THREE.MeshStandardMaterial({ map: nt, color: nt ? "#ffffff" : "#e8e4da", side: THREE.DoubleSide, roughness: 0.9 }));
    // (held by you when you sit down to read: see Ride.homeAction)
    this.news.position.set(0, 1.0, 0.48);
    this.news.rotation.x = -0.3;
    this.news.visible = false;
  }

  /* ------------------------------------------------------------ vehicles */

  private vehicles() {
    const { X0, Z0, CZ, fx, px0 } = this;
    const S = this.levels.site;
    // The family's cars in the car park.
    const bays = (k: number) => X0 + 2 + k * 3.1 + 1.55;
    const cz = Z0 + 1.2 + 3.0;
    const sc = supercar("#141518", "#c8102e", "#c8102e", { wing: true });
    sc.group.position.set(bays(0), 0.3, cz);
    sc.group.rotation.y = Math.PI;
    S.add(sc.group);
    const park = (type: "suv" | "jeep" | "sedan", paint: string, k: number) => {
      const v = buildVehicle(type);
      const m = new THREE.Mesh(v.body, new THREE.MeshStandardMaterial({ vertexColors: true, color: paint, roughness: 0.3, metalness: 0.45 }));
      m.position.set(bays(k), 0.3, cz);
      m.rotation.y = Math.PI;
      m.castShadow = true;
      S.add(m);
      return m;
    };
    park("jeep", "#3f4a2f", 1);
    park("sedan", "#e9e6df", 3);
    // The family SUV does the school run: round the fountain to the portico and back.
    const suv = buildVehicle("suv");
    this.carObj = new THREE.Mesh(suv.body, new THREE.MeshStandardMaterial({ vertexColors: true, color: "#1d1d1f", roughness: 0.25, metalness: 0.5 }));
    this.carObj.castShadow = true;
    S.add(this.carObj);
    const ring = (a0: number, a1: number, r: number) => {
      const out: [number, number][] = [];
      const n = 12;
      for (let k = 0; k <= n; k++) {
        const a = a0 + ((a1 - a0) * k) / n;
        out.push([fx + Math.cos(a) * r, CZ + Math.sin(a) * r]);
      }
      return out;
    };
    const out: [number, number][] = [[bays(2), cz], [bays(2), cz + 4.2], [fx, CZ - 4.45], ...ring(-Math.PI / 2, -0.15, 4.45), [px0 - 4.4, CZ + 0.4]];
    const back: [number, number][] = [...ring(0.15, Math.PI * 1.5, 4.45), [bays(2), cz + 4.2], [bays(2), cz]];
    this.carMover = this.mover(this.carObj, [...out, ...back], 3.2);
    this.carMover.stop = this.carMover.lens[out.length - 1];
    // A Grabito rider who delivers to the door now and then.
    const sco = buildVehicle("scooter");
    this.riderObj = new THREE.Mesh(sco.body, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 }));
    this.riderObj.castShadow = true;
    this.riderObj.visible = false;
    S.add(this.riderObj);
    const rIn: [number, number][] = [[X0 - 4, CZ - 30], [X0 - 4, CZ - 2], [X0 - 1, CZ], [X0 + 2.5, CZ], ...ring(Math.PI, 0.25, 4.45), [px0 - 4.6, CZ + 1.9]];
    const rOut: [number, number][] = [...ring(0.4, Math.PI, 4.45), [X0 + 2.5, CZ], [X0 - 1, CZ], [X0 - 4, CZ + 2], [X0 - 4, CZ + 30]];
    this.riderMover = this.mover(this.riderObj, [...rIn, ...rOut], 4.2);
    this.riderMover.stop = this.riderMover.lens[rIn.length - 1];
  }
  private mover(obj: THREE.Object3D, path: [number, number][], speed: number): Mover {
    const lens: number[] = [0];
    for (let k = 1; k < path.length; k++) lens.push(lens[k - 1] + Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]));
    const m = { obj, path, speed, d: 0, total: lens[lens.length - 1], lens };
    this.place(m, 0);
    return m;
  }
  /** Put a mover at distance d along its path; returns its position. */
  private place(m: Mover, d: number) {
    d = Math.max(0, Math.min(m.total, d));
    let k = 1;
    while (k < m.lens.length - 1 && m.lens[k] < d) k++;
    const a = m.path[k - 1], b = m.path[k];
    const seg = m.lens[k] - m.lens[k - 1] || 1;
    const t = (d - m.lens[k - 1]) / seg;
    const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
    m.obj.position.set(x, 0.3, z);
    if (seg > 0.05) {
      const want = Math.atan2(b[0] - a[0], b[1] - a[1]);
      let dy = want - m.obj.rotation.y;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      m.obj.rotation.y += dy * 0.25;
    }
    return { x, z };
  }

  /* ---------------------------------------------------------------- CCTV */

  private cctv() {
    const { X0, X1, Z0, Z1, CZ, px0, px1, pz0, pz1, TOP } = this;
    const cam = (x: number, y: number, z: number, lx: number, ly: number, lz: number, name: string, feed: boolean) => {
      // Housing on a bracket, aimed at the target.
      const g = new THREE.Group();
      const p: Part[] = [
        tint(at(new THREE.BoxGeometry(0.16, 0.14, 0.36), 0, 0, 0.1), "#f2f2f0"),
        tint(at(new THREE.BoxGeometry(0.22, 0.03, 0.42), 0, 0.085, 0.1), "#f2f2f0"),
        tint(at(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 12).rotateX(Math.PI / 2), 0, 0, 0.29), "#0b0c0e"),
      ];
      const m = new THREE.Mesh(mergeParts(p), this.mats.trim);
      g.add(m);
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 4), new THREE.MeshBasicMaterial({ color: "#ff2a1a", toneMapped: false }));
      led.position.set(0.05, 0.03, 0.28);
      g.add(led);
      g.position.set(x, y, z);
      g.lookAt(lx, ly, lz);
      this.levels.site.add(g);
      if (!feed) return;
      const c = new THREE.PerspectiveCamera(62, 16 / 10, 0.3, 160);
      c.position.set(x, y, z);
      const look = new THREE.Vector3(lx, ly, lz);
      c.lookAt(look);
      const base = Math.atan2(lx - x, lz - z);
      let canvas: HTMLCanvasElement | null = null;
      let rt: THREE.WebGLRenderTarget | null = null;
      if (typeof document !== "undefined") {
        canvas = document.createElement("canvas");
        canvas.width = 320;
        canvas.height = 200;
        rt = new THREE.WebGLRenderTarget(320, 200, { depthBuffer: true });
        rt.texture.colorSpace = THREE.SRGBColorSpace;
      }
      this.feeds.push({ name, cam: c, rt, canvas, pan: 0, base, pos: new THREE.Vector3(x, y, z), look });
      this.camMeshes.push(g);
    };
    const fx0 = X0 + 0.7;
    cam(fx0, 3.9, CZ - 3.25, X0 - 8, 0.8, CZ + 6, "CAM 1 · Main gate", true);
    cam(px0 - 0.4, TOP - 0.4, pz0 + 0.3, this.fx, 0.5, CZ, "CAM 2 · Forecourt & fountain", true);
    cam(X1 - 0.9, 2.6, Z1 - 0.9, X0 + 5, 0.4, CZ + 2, "CAM 3 · North garden", true);
    cam(px0 - 0.4, TOP - 0.4, pz0 - 0.3, X0 + 6, 0.3, Z0 + 3, "CAM 4 · Car park", true);
    cam(px1 + 0.4, TOP - 0.4, pz1 + 0.3, X1 - 1, 0.3, Z0 + 1, "CAM 5 · Rear", false);
    // Point the monitor wall at the feeds.
    for (const m of this.camMeshes) {
      const k = m.userData.feed;
      if (k === undefined) continue;
      const f = this.feeds[k];
      if (f?.rt) {
        const mat = (m as THREE.Mesh).material as THREE.MeshBasicMaterial;
        mat.map = f.rt.texture;
        mat.color.set("#ffffff");
        mat.needsUpdate = true;
      }
    }
  }

  /** Render the CCTV pictures (one camera per call, round-robin). */
  private renderFeeds() {
    const r = this.engine.renderer;
    const f = this.feeds[this.feedI++ % this.feeds.length];
    if (!f?.rt || !r) return;
    const monitors = this.camMeshes.filter((m) => m.userData.feed !== undefined);
    for (const m of monitors) m.visible = false;
    const auto = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    const prev = r.getRenderTarget();
    r.setRenderTarget(f.rt);
    r.render(this.engine.scene, f.cam);
    r.setRenderTarget(prev);
    r.shadowMap.autoUpdate = auto;
    for (const m of monitors) m.visible = true;
    if (!f.canvas || !this.feedsWanted) return;
    const w = f.rt.width, h = f.rt.height;
    if (!this.buf || this.buf.length !== w * h * 4) this.buf = new Uint8Array(w * h * 4);
    try {
      r.readRenderTargetPixels(f.rt, 0, 0, w, h, this.buf);
    } catch {
      return;
    }
    const ctx = f.canvas.getContext("2d");
    if (!ctx) return;
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) img.data.set(this.buf.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    ctx.putImageData(img, 0, 0);
    // Overlay: camera name, clock, REC dot, scanlines.
    const hr = this.engine.hour;
    const hh = Math.floor(hr), mm = Math.floor((hr - hh) * 60), ss = Math.floor((((hr - hh) * 60) % 1) * 60);
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(0, 0, w, 22);
    ctx.fillStyle = "#fff";
    ctx.font = "600 11px Inter, Arial, sans-serif";
    ctx.fillText(f.name, 6, 15);
    ctx.textAlign = "right";
    ctx.fillText(`${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`, w - 26, 15);
    ctx.textAlign = "left";
    ctx.fillStyle = Math.floor(performance.now() / 600) % 2 ? "#ff3b30" : "rgba(255,59,48,0.25)";
    ctx.beginPath();
    ctx.arc(w - 12, 11, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.04)";
    for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
    // Detection overlay.
    this.vision ??= new Vision();
    const dets = this.vision.detect({ name: f.name, cam: f.cam, canvas: f.canvas }, this.visionTargets());
    this.detections[f.name] = dets.map((d) => ({ cls: d.cls, conf: d.conf, track: d.track }));
  }

  /** Everyone and everything the simulation knows is in view of the cameras. */
  private visionTargets(): VisionTarget[] {
    const out: VisionTarget[] = [];
    const p = new THREE.Vector3();
    for (const r of this.residents) {
      if (!r.avatar.root.visible || !r.avatar.root.parent) continue;
      r.avatar.root.getWorldPosition(p);
      if (this.inside(p.x, p.z)) continue; // the cameras are outdoors: nobody is seen through the walls
      out.push({ id: `res-${r.id}`, cls: "person", x: p.x, y: p.y, z: p.z, w: 0.55, h: r.state === "sleep" ? 0.5 : r.state === "sit" || r.state === "type" || r.state === "eat" ? 1.3 : 1.75 });
    }
    if (this.player && !this.inside(this.player.x, this.player.z)) out.push({ id: "player", cls: "person", x: this.player.x, y: this.player.y, z: this.player.z, w: 0.55, h: 1.8 });
    out.push({ id: "family-suv", cls: "car", x: this.car.x, y: 0.3, z: this.car.z, w: 1.95, h: 1.7, d: 4.7 });
    if (this.extraTargets) out.push(...this.extraTargets());
    return out;
  }

  /* -------------------------------------------------------------- update */

  /** Fly-to target for live ops. */
  tracked() {
    const out: { id: string; label: string; icon: string; group: "Home"; x: number; y: number; z: number; speedKmh: number; info: string }[] = [];
    const icon: Record<string, string> = { phone: "📱", chef: "🍳", diner1: "🍽️", diner2: "🍽️", guard: "🛡️", sleep: "😴", shower: "🚿", reader: "📰", gate: "💂" };
    for (const r of this.residents) {
      const p = new THREE.Vector3();
      r.avatar.root.getWorldPosition(p);
      out.push({ id: `home-${r.id}`, label: `${r.name} · ${r.room}`, icon: icon[r.id] ?? "🏠", group: "Home", x: p.x, y: p.y, z: p.z, speedKmh: 0, info: r.doing });
    }
    out.push({ id: "home-heli", label: "VT-WRS helicopter", icon: "🚁", group: "Home", x: this.heli.x, y: this.heli.y, z: this.heli.z, speedKmh: this.heli.speed * 3.6, info: this.heli.phase });
    out.push({ id: "home-car", label: "Family SUV", icon: "🚙", group: "Home", x: this.car.x, y: 0.3, z: this.car.z, speedKmh: 0, info: this.car.doing });
    if (this.rider.visible) out.push({ id: "home-rider", label: "Grabito rider", icon: "🛵", group: "Home", x: this.rider.x, y: 0.3, z: this.rider.z, speedKmh: 15, info: this.rider.doing });
    return out;
  }

  status() {
    return {
      gate: this.gateOpen > 0.9 ? "Open" : this.gateOpen < 0.05 ? "Closed · locked" : "Moving",
      people: this.residents.length,
      cameras: 5,
      ac: this.acOn ? this.acTemp : 0,
      lights: this.lightsOn,
      power: 18 + (this.engine.night > 0.5 ? 9 : 4) + (this.heli.phase === "On the helipad" ? 0 : 2),
      heli: this.heli.phase,
      car: this.car.doing,
    };
  }

  /** Open the gates for a while (live ops button, or you walking up). */
  openGate(hold = 8) {
    if (this.gateHold <= 0 && this.gateOpen < 0.5) this.note("Gate opened");
    this.gateHold = Math.max(this.gateHold, hold);
  }

  /** Where you start on foot (the entrance hall, facing the front door) and where your car and bike wait (outside the gate). */
  spots() {
    const { px0, CZ, X0 } = this;
    return {
      hall: { x: px0 + 2.0, z: CZ, yaw: -Math.PI / 2 },
      door: { x: px0 - 1.6, z: CZ + 0.5, yaw: -Math.PI / 2 },
      // Rooms: just inside each doorway (ground floor y ≈ 0.9, first floor y ≈ 4.7).
      living: { x: px0 + 3.05, z: CZ - 4.9, yaw: Math.PI, y: this.FL0 },
      kitchen: { x: px0 + 10.05, z: CZ - 4.9, yaw: Math.PI, y: this.FL0 },
      security: { x: px0 + 10.05, z: CZ + 4.9, yaw: 0, y: this.FL0 },
      upstairs: { x: px0 + 12.4, z: CZ, yaw: -Math.PI / 2, y: this.FL1 },
      bedroom: { x: px0 + 3.05, z: CZ - 4.9, yaw: Math.PI, y: this.FL1 },
      gym: { x: px0 + 10.05, z: CZ + 4.9, yaw: 0, y: this.FL1 },
      car: { x: X0 - 3.0, z: CZ - 6.5, yaw: 0 },
      bike: { x: X0 - 3.0, z: CZ + 6.0, yaw: 0 },
    };
  }
  /** Inside the palace grounds / inside the house itself. */
  contains(x: number, z: number) {
    return x > this.X0 && x < this.X1 && z > this.Z0 && z < this.Z1;
  }
  inside(x: number, z: number) {
    return x > this.px0 && x < this.px1 && z > this.pz0 && z < this.pz1;
  }
  /** Ceiling height over someone standing at height y indoors (for the camera). */
  ceiling(y: number) {
    return y < this.FL1 - 0.6 ? this.FL1 - 0.55 : this.TOP - 0.45;
  }
  /** On the grand staircase. */
  onStairs(x: number, z: number) {
    return x > this.px0 + 5.6 && x < this.px0 + 11.8 && Math.abs(z - this.CZ) < 1.5;
  }

  /** Services: the family car to the portico, a Grabito order, a helicopter ride, lights, AC. */
  callCar() {
    this.req.car = true;
    this.note("Car requested — the SUV is coming round to the portico");
  }
  orderFood() {
    this.req.rider = true;
    this.note("Order placed on Grabito — a rider is on the way");
  }
  heliTrip() {
    this.req.heli = true;
    this.note("Helicopter VT-WRS — spooling up for a city tour");
  }
  toggleLights() {
    this.lightsOn = !this.lightsOn;
    this.note(this.lightsOn ? "Lights on" : "Lights off");
  }
  toggleAC() {
    this.acOn = !this.acOn;
    this.note(this.acOn ? `AC on · ${this.acTemp}°C` : "AC off");
  }
  setAC(delta: number) {
    this.acManual = true;
    this.acOn = true;
    this.acTemp = THREE.MathUtils.clamp(this.acTemp + delta, 16, 30);
    this.note(`AC set to ${this.acTemp}°C`);
  }

  update(t: number, night: number) {
    const dt = this.lastT < 0 ? 0.016 : Math.min(0.1, Math.max(0, t - this.lastT));
    // Requests shift each cycle so it starts now.
    // (an offset o such that (t + base + o) mod period = at)
    const align = (period: number, at: number, base: number) => (((at - t - base) % period) + period) % period;
    if (this.req.car) this.offs.car = align(70, 8, 0);
    if (this.req.rider) this.offs.rider = align(95, 0, 40);
    if (this.req.heli) this.offs.heli = align(120, 34, 15);
    this.req = {};
    this.lastT = t;
    const { CZ, X0, FL1 } = this;
    const p0 = this.player;
    // Indoors at night with the lights on, the rooms are lit softly and evenly, like a bright day
    // inside: the city's grade eases to a warm-white fill (see CityEngine.indoorTarget), the lamps
    // stay at their daytime strength (warm pools, no glare), and the windows don't glow at you.
    const cam = this.engine.camera.position;
    const inRoom = (x: number, y: number, z: number, m: number) => x > this.px0 - m && x < this.px1 + m && z > this.pz0 - m && z < this.pz1 + m && y > this.FL0 - 0.5 && y < this.TOP + 0.5;
    const indoors = inRoom(cam.x, cam.y, cam.z, 0.4) || (!!p0 && this.inside(p0.x, p0.z) && p0.y < this.TOP && inRoom(cam.x, cam.y, cam.z, 6));
    const fill = this.lightsOn && indoors ? THREE.MathUtils.smoothstep(night, 0.05, 0.6) : 0;
    this.engine.indoorTarget = fill;
    this.winGlow.emissiveIntensity = this.lightsOn ? night * 0.9 * (1 - fill * 0.85) : 0;
    for (const l of this.lights) l.intensity = this.lightsOn ? 12 : 0;
    if (this.lift !== 0) {
      // (Older builds put an emissive "lift" on the finishes at night; it flattened everything.)
      this.lift = 0;
      for (const k of ["stone", "trim", "marble", "wood", "fabric"] as Mat[]) (this.mats[k] as THREE.MeshStandardMaterial).emissiveIntensity = 0;
    }
    // Cut-away: when you walk in (or in X-ray view), lift the roof and upper floor.
    let cut = this.xray;
    const p = this.player;
    // (the roof stays on when you're indoors; X-ray is a manual view from the panel)
    this.levels.roof.visible = cut < 1;
    this.levels.L1.visible = cut < 2;
    // Residents.
    for (const r of this.residents) r.avatar.update(dt, r.state, 0, 0);
    this.news.rotation.z = Math.sin(t * 0.5) * 0.04;
    // Gates: open for the car, the rider, or you.
    const near = (x: number, z: number, d: number) => Math.hypot(x - X0, z - CZ) < d;
    if ((p && near(p.x, p.z, 7)) || (this.rider.visible && near(this.rider.x, this.rider.z, 13))) this.openGate(3);
    this.gateHold -= dt;
    const want = this.gateHold > 0 ? 1 : 0;
    const prevG = this.gateOpen;
    this.gateOpen += THREE.MathUtils.clamp(want - this.gateOpen, -dt * 0.4, dt * 0.6);
    if (prevG > 0.05 && this.gateOpen <= 0.05) this.note("Gate closed and locked");
    for (const h of this.leaves) h.rotation.y = h.userData.s * -1.65 * (this.gateOpen * this.gateOpen * (3 - 2 * this.gateOpen));
    // Fountain drops.
    const N = this.drop.length;
    for (let i = 0; i < N; i++) {
      const d = this.drop[i];
      this.stepDrop(d, dt);
      this.tmp.position.copy(d.p);
      const sp = d.v.length();
      this.tmp.scale.set(1, 1 + Math.min(1.5, sp * 0.25), 1);
      this.tmp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), sp > 0.01 ? d.v.clone().normalize() : new THREE.Vector3(0, 1, 0));
      this.tmp.updateMatrix();
      this.drops.setMatrixAt(i, this.tmp.matrix);
    }
    this.drops.instanceMatrix.needsUpdate = true;
    for (const m of this.ripples) {
      m.userData.t = Math.min(1, m.userData.t + dt * 1.2);
      const k = m.userData.t;
      m.scale.setScalar(1 + k * 6);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.45 * (1 - k);
      m.visible = k < 1;
    }
    // Shower and steam (only while that floor is showing).
    this.shower.visible = !!this.showering;
    if (this.levels.L1.visible && this.showering) {
      const base = this.showering;
      for (let i = 0; i < this.showerDrops.length; i++) {
        const q = this.showerDrops[i];
        q.y -= dt * 4.5;
        if (q.y < FL1 + 0.08) q.set(base.x + (Math.random() - 0.5) * 0.3, FL1 + 2.18, base.z - 0.1 + (Math.random() - 0.5) * 0.3);
        this.tmp.position.copy(q);
        this.tmp.scale.setScalar(1);
        this.tmp.quaternion.identity();
        this.tmp.updateMatrix();
        this.shower.setMatrixAt(i, this.tmp.matrix);
      }
      this.shower.instanceMatrix.needsUpdate = true;
    }
    for (const s of this.steam) {
      s.userData.t = (s.userData.t + dt * 0.35) % 1;
      const k = s.userData.t;
      s.position.set(s.userData.x + Math.sin(k * 9 + s.id) * 0.06, s.userData.y + k * 0.9, s.userData.z + Math.cos(k * 7) * 0.05);
      s.scale.setScalar(0.6 + k * 1.8);
      (s.material as THREE.MeshBasicMaterial).opacity = 0.22 * Math.sin(k * Math.PI);
    }
    // AC fans, flag.
    if (this.acOn) for (const f of this.fans) f.rotation.y += dt * 14;
    const fp = this.flag.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < fp.count; i++) {
      const x = this.flagBase[i * 3];
      fp.setZ(i, Math.sin(x * 2.4 - t * 5) * 0.12 * (x / 2.4) + Math.sin(x * 4 - t * 7) * 0.03 * (x / 2.4));
    }
    fp.needsUpdate = true;
    this.flag.geometry.computeVertexNormals();
    // The family cars stay parked in the car park (nobody drives round the house), and
    // delivery riders stay out on the city's roads.
    const cm = this.carMover;
    cm.d = 0;
    const cp = this.place(cm, 0);
    this.car = { x: cp.x, z: cp.z, doing: "Parked in the car park" };
    this.riderObj.visible = false;
    this.rider = { x: this.X0 - 4, z: CZ, doing: "—", visible: false };
    // The helicopter: parked, spool up, lift off, circle the city, come back and land.
    const hc = (t + 15 + this.offs.heli) % 120;
    const pad = { x: (this.px0 + this.px1) / 2 + 0.4, y: this.TOP + 0.55, z: CZ };
    let rotorSpeed = 0;
    let hx = pad.x, hy = pad.y, hz = pad.z, yaw = -Math.PI / 2, phase = "On the helipad";
    if (hc < 40) rotorSpeed = hc > 34 ? (hc - 34) * 6 : 0;
    else if (hc < 46) {
      rotorSpeed = 40;
      phase = "Lifting off";
      const k = (hc - 40) / 6;
      hy = pad.y + 28 * k * k;
    } else if (hc < 98) {
      rotorSpeed = 40;
      phase = "Airborne · city loop";
      const k = (hc - 46) / 52;
      const a = k * Math.PI * 2;
      const R = 90;
      const ox = Math.sin(a) * R, oz = (1 - Math.cos(a)) * R * 0.6;
      hx = pad.x - ox;
      hz = pad.z - oz;
      hy = pad.y + 28 + Math.sin(k * Math.PI) * 25;
      yaw = Math.atan2(-Math.cos(a) * R, -Math.sin(a) * R * 0.6);
      // Ease in/out of the circuit.
      const e = Math.min(1, k * 8, (1 - k) * 8);
      hx = pad.x + (hx - pad.x) * e;
      hz = pad.z + (hz - pad.z) * e;
    } else if (hc < 106) {
      rotorSpeed = 40;
      phase = "Landing";
      const k = (hc - 98) / 8;
      hy = pad.y + 28 * (1 - k) * (1 - k);
    } else {
      rotorSpeed = Math.max(0, 40 - (hc - 106) * 4);
      phase = rotorSpeed > 0 ? "Landed · rotors winding down" : "On the helipad";
    }
    if (phase !== this.heli.phase && (phase === "Lifting off" || phase === "Landing")) this.note(phase === "Lifting off" ? "Helicopter VT-WRS lifting off from the roof" : "Helicopter VT-WRS on approach — clearing the helipad");
    const prevH = new THREE.Vector3(this.heli.x, this.heli.y, this.heli.z);
    this.heliObj.position.set(hx, hy - 0.5, hz);
    this.heliObj.rotation.y += (yaw - this.heliObj.rotation.y) * Math.min(1, dt * 2);
    this.heliObj.rotation.z = phase.startsWith("Airborne") ? 0.12 : 0;
    this.rotor.rotation.y += rotorSpeed * dt;
    this.tailRotor.rotation.x += rotorSpeed * 1.6 * dt;
    (this.beacon.material as THREE.MeshBasicMaterial).color.set(Math.floor(t * 1.5) % 2 ? "#ff2a1a" : "#3a0805");
    this.heli = { x: hx, y: hy, z: hz, phase, speed: dt > 0 ? prevH.distanceTo(new THREE.Vector3(hx, hy, hz)) / dt : 0 };
    // AC thermostat drifts with the day.
    if (!this.acManual) this.acTemp = 22 + Math.round((1 - night) * 2);
    // CCTV: pan the cameras; render a feed four times a second when someone's watching.
    for (const f of this.feeds) {
      f.pan = Math.sin(t * 0.25 + f.base) * 0.35;
      const dir = f.look.clone().sub(f.pos);
      dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), f.pan);
      f.cam.lookAt(f.pos.clone().add(dir));
    }
    // Each feed is a whole extra render of the city, so only when someone's watching:
    // the CCTV panel is open, or you're standing in the security room.
    const p2 = this.player;
    const inSecurity = !!p2 && p2.y < this.FL1 - 0.6 && p2.x > this.px0 + 7 && p2.z > this.CZ + 3.5 && this.inside(p2.x, p2.z);
    this.feedT -= dt;
    if ((this.feedsWanted || inSecurity) && this.feedT <= 0) {
      this.feedT = this.feedsWanted ? 0.3 : 0.5;
      this.renderFeeds();
    }
    for (const m of this.screens) if (!m.map) m.color.setScalar(0.6 + night * 0.6);
  }
}

/* --------------------------------------------------------- artwork */

const plaque: Draw = (c, w, h) => {
  c.fillStyle = "#1d2125";
  c.fillRect(0, 0, w, h);
  c.strokeStyle = "#d4a548";
  c.lineWidth = 6;
  c.strokeRect(8, 8, w - 16, h - 16);
  c.fillStyle = "#d4a548";
  c.font = `700 ${h * 0.4}px ${F_SERIF}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("WARIS PALACE", w / 2, h * 0.44);
  c.font = `500 ${h * 0.14}px ${F_SANS}`;
  c.fillText("PRIVATE RESIDENCE · CCTV IN OPERATION", w / 2, h * 0.78);
};

const rug: Draw = (c, w, h) => {
  c.fillStyle = "#7a1c22";
  c.fillRect(0, 0, w, h);
  c.strokeStyle = "#d4a548";
  c.lineWidth = 10;
  c.strokeRect(14, 14, w - 28, h - 28);
  c.strokeStyle = "#1f3b6e";
  c.lineWidth = 6;
  c.strokeRect(34, 34, w - 68, h - 68);
  c.fillStyle = "#d4a548";
  for (let k = 0; k < 6; k++) {
    c.beginPath();
    c.ellipse(w / 2, h / 2, 140 - k * 22, 90 - k * 14, 0, 0, Math.PI * 2);
    c.globalAlpha = 0.25 + (k % 2) * 0.35;
    c.fill();
  }
  c.globalAlpha = 1;
};

const cricket: Draw = (c, w, h) => {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#5fa1d8");
  g.addColorStop(0.45, "#3f8a3a");
  g.addColorStop(1, "#2f6b2c");
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  c.fillStyle = "#d9c48a";
  c.fillRect(w * 0.44, h * 0.35, w * 0.12, h * 0.6);
  c.fillStyle = "#1a2a4a";
  c.fillRect(0, h - 44, w, 44);
  c.fillStyle = "#fff";
  c.font = `700 22px ${F_SANS}`;
  c.fillText("IND 287/4  (42.3)", 16, h - 15);
  c.fillStyle = "#f2c230";
  c.fillText("LIVE", w - 74, h - 15);
};

const portrait: Draw = (c, w, h) => {
  c.fillStyle = "#3a2a1a";
  c.fillRect(0, 0, w, h);
  c.fillStyle = "#d4a548";
  c.fillRect(8, 8, w - 16, h - 16);
  c.fillStyle = "#24303c";
  c.fillRect(22, 22, w - 44, h - 44);
  c.fillStyle = "#e6bc9a";
  c.beginPath();
  c.ellipse(w / 2, h * 0.38, w * 0.17, h * 0.15, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#1b120d";
  c.beginPath();
  c.ellipse(w / 2, h * 0.27, w * 0.18, h * 0.07, 0, Math.PI, Math.PI * 2);
  c.fill();
  c.fillStyle = "#1b120d";
  c.beginPath();
  c.ellipse(w / 2, h * 0.47, w * 0.14, h * 0.07, 0, 0, Math.PI);
  c.fill();
  c.fillStyle = "#c3262d";
  c.beginPath();
  c.moveTo(w * 0.22, h * 0.9);
  c.quadraticCurveTo(w / 2, h * 0.5, w * 0.78, h * 0.9);
  c.fill();
  c.fillStyle = "#d4a548";
  c.font = `600 15px ${F_SERIF}`;
  c.textAlign = "center";
  c.fillText("Waris", w / 2, h - 30);
};

function painting(k: number): Draw {
  return (c, w, h) => {
    c.fillStyle = "#5a3a1c";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#d4a548";
    c.fillRect(6, 6, w - 12, h - 12);
    const pal = [
      ["#f2c27a", "#e07a4a", "#3a6b8a"],
      ["#9cc3d9", "#3f7f6a", "#e9d8b0"],
      ["#2b2b4a", "#e2416b", "#f2c230"],
    ][k % 3];
    const g = c.createLinearGradient(0, 16, 0, h - 16);
    g.addColorStop(0, pal[0]);
    g.addColorStop(1, pal[2]);
    c.fillStyle = g;
    c.fillRect(16, 16, w - 32, h - 32);
    c.fillStyle = pal[1];
    c.beginPath();
    c.moveTo(16, h - 16);
    c.quadraticCurveTo(w * 0.35, h * 0.35, w * 0.6, h * 0.6);
    c.quadraticCurveTo(w * 0.8, h * 0.45, w - 16, h - 16);
    c.fill();
    c.fillStyle = "#fff6d8";
    c.beginPath();
    c.arc(w * 0.7, h * 0.32, 12, 0, Math.PI * 2);
    c.fill();
  };
}

const newspaper: Draw = (c, w, h) => {
  c.fillStyle = "#efebe1";
  c.fillRect(0, 0, w, h);
  c.fillStyle = "#111";
  c.font = `900 20px ${F_SERIF}`;
  c.textAlign = "center";
  c.fillText("The UrbanPulse Times", w / 2, 24);
  c.fillRect(10, 30, w - 20, 2);
  c.font = `800 14px ${F_SANS}`;
  c.fillText("NEW TOWN MUSEUM UNVEILS", w / 2, 50);
  c.fillText("T-REX FOSSIL", w / 2, 66);
  c.fillStyle = "#555";
  for (let col = 0; col < 3; col++) for (let l = 0; l < 11; l++) c.fillRect(12 + col * 80, 78 + l * 9, 70 - ((l * 13 + col * 7) % 18), 3);
};
