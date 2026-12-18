/**
 * Ride mode: drive a car through the streets, fly a light aircraft off the
 * runway, run a speedboat round the coast, or sit in the steam train's cab.
 *
 * The visitor's vehicle collides with the city itself: a one-off spatial index
 * of the model's triangles gives the road height under each wheel (bridges and
 * slopes included) and tells walls from kerbs. Chase and cockpit cameras,
 * mouse/touch look-around, keyboard and on-screen controls, and a synthesised
 * engine note.
 */
import * as THREE from "three";
import { CENTER, PLACES, RAIL, ROAD_LINKS, ROAD_NAMES, ROAD_NODES, RUNWAY } from "./config";
import type { CityEngine } from "./engine";
import { at, softTexture, tint } from "./parts";
import type { Car3, Traffic3D, Unit3 } from "./traffic3d";
import { buildVehicle, mergeParts } from "./vehicles";
import { Pet, type PetKind } from "./pet3d";
import { Carriage } from "./carriage3d";
import type { CityLife } from "./world3d";
import { NEWTOWN } from "./district3d";
import type { Home } from "./home3d";
import { Avatar, WARIS_GYM, WARIS_HOODIE, isWorkout, prewarmHero, type AvatarLook, type AvatarState, type Workout } from "./avatar3d";
import { supercar } from "./supercar";
import { Cockpit } from "./cockpit3d";
import { CoachInterior } from "./coach3d";
import { CLUBS, HOLES, LINKS } from "./golf3d";
import { Friends } from "./net";
import { POTHOLES } from "./wear3d";
import { buildSpeedboat } from "./boat3d";
import type { Horse } from "./horse3d";
import { HorseSound, type Ground } from "./horsesound";
import { MEADOW } from "./meadow3d";
import { getMusic } from "../music";
import { clipRecorder } from "./clips";
import type { Expression } from "./avatar3d";
import { Mirror } from "./mirror3d";
import { Partner, coffeeCup } from "./partner";
import { buildDrivable, flashBeacons, takeMarker, takeProfile, type TakeProfile, type TakeType } from "./takeover";

/** New Town Museum (see heritage3d / museum3d): body, doors and galleries. */
const MUSEUM = { cx: 217.5, x0: 205.5, x1: 229.5, z0: -143, z1: -44.5, lobbyZ: -48.5, ancientZ: -56, dinoZ: -102.25, westX: 201.5, westZ: -122 };

export type RideMode = "walk" | "car" | "bike" | "plane" | "boat" | "train" | "horse";
export type RideView = "chase" | "cockpit" | "window" | "aisle";

/* =========================================================== ground index */

enum Kind {
  Ground = 0,
  Solid = 1,
  Water = 2,
  Skip = 3,
}

function classify(name: string): Kind {
  if (/tree|forest|^leaf$|^bloom$/.test(name)) return Kind.Skip;
  if (/water|sea/.test(name)) return Kind.Water;
  if (/asphalt|road_paint|pavement|terrain|grass|earth|sand|apron|runway|taxiway|bridge|beach/.test(name)) return Kind.Ground;
  return Kind.Solid;
}

/** Surfaces under a point: the highest drivable ground, the top of anything solid, and water. */
export interface Probe {
  ground: number; // -Infinity if none
  solid: number; // -Infinity if none
  water: number; // -Infinity if none
}

/**
 * Uniform 2D grid over the city's triangles (world space). A vertical probe
 * only tests the triangles in its cell; walls (vertical faces) drop out.
 */
export class GroundIndex {
  private tri: Float32Array;
  private kind: Uint8Array;
  /** 1 where the triangle faces up (its normal points to the sky). */
  private up: Uint8Array;
  private start: Int32Array;
  private items: Int32Array;
  private x0: number;
  private z0: number;
  private nx: number;
  private nz: number;
  private cell = 4;

  constructor(meshes: { mesh: THREE.Mesh; kind?: Kind }[]) {
    const tris: number[] = [];
    const kinds: number[] = [];
    const ups: number[] = [];
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (const { mesh, kind } of meshes) {
      const g = mesh.geometry;
      const P = g.getAttribute("position");
      if (!P) continue;
      mesh.updateWorldMatrix(true, false);
      const M = mesh.matrixWorld;
      const flip = (M.determinant?.() ?? 1) < 0;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const idx = g.index;
      const count = idx ? idx.count : P.count;
      const groups = g.groups.length ? g.groups : [{ start: 0, count, materialIndex: 0 }];
      for (const gr of groups) {
        const k = kind ?? classify((mats[gr.materialIndex ?? 0] ?? mats[0]).name || "");
        if (k === Kind.Skip) continue;
        const end = Math.min(count, gr.start + gr.count);
        for (let t = gr.start; t + 2 < end; t += 3) {
          const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
          a.fromBufferAttribute(P, i0).applyMatrix4(M);
          b.fromBufferAttribute(P, i1).applyMatrix4(M);
          c.fromBufferAttribute(P, i2).applyMatrix4(M);
          // Skip walls: no footprint for a vertical probe.
          const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
          if (Math.abs(area) < 1e-4) continue;
          tris.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
          kinds.push(k);
          // Facing: 1 up, 0 down, 2 steep (near-vertical facets don't decide "inside").
          const ex = b.x - a.x, ey = b.y - a.y, ez = b.z - a.z, fx = c.x - a.x, fy = c.y - a.y, fz = c.z - a.z;
          const nl = Math.hypot(ey * fz - ez * fy, ez * fx - ex * fz, ex * fy - ey * fx) || 1;
          const ny = (-area / nl) * (flip ? -1 : 1);
          ups.push(ny > 0.25 ? 1 : ny < -0.25 ? 0 : 2);
        }
      }
    }
    this.tri = new Float32Array(tris);
    this.kind = new Uint8Array(kinds);
    this.up = new Uint8Array(ups);
    const n = kinds.length;
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < n; i++) {
      for (let v = 0; v < 3; v++) {
        const x = this.tri[i * 9 + v * 3], z = this.tri[i * 9 + v * 3 + 2];
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }
    }
    if (!n) minX = minZ = maxX = maxZ = 0;
    this.x0 = minX;
    this.z0 = minZ;
    this.nx = Math.max(1, Math.ceil((maxX - minX) / this.cell) + 1);
    this.nz = Math.max(1, Math.ceil((maxZ - minZ) / this.cell) + 1);
    // Two passes: count per cell, then fill (CSR layout).
    const counts = new Int32Array(this.nx * this.nz + 1);
    const span = (i: number) => {
      const o = i * 9;
      const xs = [this.tri[o], this.tri[o + 3], this.tri[o + 6]], zs = [this.tri[o + 2], this.tri[o + 5], this.tri[o + 8]];
      return [
        Math.floor((Math.min(...xs) - this.x0) / this.cell),
        Math.floor((Math.max(...xs) - this.x0) / this.cell),
        Math.floor((Math.min(...zs) - this.z0) / this.cell),
        Math.floor((Math.max(...zs) - this.z0) / this.cell),
      ];
    };
    for (let i = 0; i < n; i++) {
      const [c0, c1, r0, r1] = span(i);
      for (let r = r0; r <= r1; r++) for (let cc = c0; cc <= c1; cc++) counts[r * this.nx + cc + 1]++;
    }
    for (let k = 1; k < counts.length; k++) counts[k] += counts[k - 1];
    this.start = counts;
    this.items = new Int32Array(counts[counts.length - 1]);
    const fill = new Int32Array(this.nx * this.nz);
    for (let i = 0; i < n; i++) {
      const [c0, c1, r0, r1] = span(i);
      for (let r = r0; r <= r1; r++) {
        for (let cc = c0; cc <= c1; cc++) {
          const cell = r * this.nx + cc;
          this.items[this.start[cell] + fill[cell]++] = i;
        }
      }
    }
  }

  /**
   * For someone on foot at (x, z) with feet at y: the floor they can stand on
   * (ground or anything solid within a step), whether they would be inside
   * something solid (an odd number of solid faces overhead, so the point is
   * enclosed), whether there is headroom, and the water level.
   */
  walk(x: number, z: number, y: number, step = 0.55, head = 1.85) {
    let floor = -Infinity, water = -Infinity, above = 0, lowest = Infinity, lowSolid = Infinity, lowUp = 0;
    const cc = Math.floor((x - this.x0) / this.cell), r = Math.floor((z - this.z0) / this.cell);
    if (cc < 0 || r < 0 || cc >= this.nx || r >= this.nz) return { floor, water, inside: false, bump: false };
    const cell = r * this.nx + cc;
    const T = this.tri;
    for (let k = this.start[cell]; k < this.start[cell + 1]; k++) {
      const i = this.items[k], o = i * 9;
      const ax = T[o], az = T[o + 2], bx = T[o + 3], bz = T[o + 5], cx = T[o + 6], cz = T[o + 8];
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
      if (l1 < 0 || l1 > 1) continue;
      const l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
      if (l2 < 0 || l2 > 1) continue;
      const l3 = 1 - l1 - l2;
      if (l3 < 0) continue;
      const ty = l1 * T[o + 1] + l2 * T[o + 4] + l3 * T[o + 7];
      const kind = this.kind[i];
      if (kind === Kind.Water) {
        if (ty > water && ty <= y + step) water = ty;
      } else if (ty <= y + step) {
        if (ty > floor) floor = ty;
      } else if (kind === Kind.Solid) {
        above++;
        if (ty < lowest) lowest = ty;
        // (ties go to "up": a wall topped by a slab is still a wall)
        const u = this.up[i];
        if (u === 2) {
          /* steep: ignore for the facing test */
        } else if (ty < lowSolid - 1e-3) {
          lowSolid = ty;
          lowUp = u;
        } else if (ty < lowSolid + 1e-3 && u === 1) {
          lowSolid = Math.min(lowSolid, ty);
          lowUp = 1;
        }
      } else if (ty < y + head) lowest = Math.min(lowest, ty);
    }
    // Inside something solid? Look at the nearest solid face overhead: if it faces down
    // you're under a ceiling, in a room (whatever paint or decals lie on the roof). If it
    // faces up it's the top of the thing you're in: inside, when it's close (walls,
    // furniture), or when the count of faces overhead is odd (tall, closed buildings).
    const inside = lowUp === 1 && (lowSolid < y + 6 || above % 2 === 1);
    return { floor, water, inside, bump: lowest < y + head };
  }

  /** Surfaces at (x, z), ignoring anything higher than maxY. */
  probe(x: number, z: number, maxY = Infinity, out: Probe = { ground: -Infinity, solid: -Infinity, water: -Infinity }) {
    out.ground = out.solid = out.water = -Infinity;
    const cc = Math.floor((x - this.x0) / this.cell), r = Math.floor((z - this.z0) / this.cell);
    if (cc < 0 || r < 0 || cc >= this.nx || r >= this.nz) return out;
    const cell = r * this.nx + cc;
    const T = this.tri;
    for (let k = this.start[cell]; k < this.start[cell + 1]; k++) {
      const i = this.items[k], o = i * 9;
      const ax = T[o], az = T[o + 2], bx = T[o + 3], bz = T[o + 5], cx = T[o + 6], cz = T[o + 8];
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
      if (l1 < -1e-4 || l1 > 1.0001) continue;
      const l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
      if (l2 < -1e-4 || l2 > 1.0001) continue;
      const l3 = 1 - l1 - l2;
      if (l3 < -1e-4) continue;
      const y = l1 * T[o + 1] + l2 * T[o + 4] + l3 * T[o + 7];
      const kind = this.kind[i];
      if (kind === Kind.Solid) {
        if (y > out.solid) out.solid = y;
      } else if (y <= maxY) {
        if (kind === Kind.Ground) {
          if (y > out.ground) out.ground = y;
        } else if (y > out.water) out.water = y;
      }
    }
    return out;
  }
}

/* ============================================================== vehicles */

function box(w: number, h: number, d: number, x: number, y: number, z: number, c: THREE.ColorRepresentation) {
  return tint(at(new THREE.BoxGeometry(w, h, d), x, y, z), c);
}

/** Single-engine high-wing light aircraft, nose towards +z. */
function planeGeometry() {
  const fus = new THREE.CylinderGeometry(0.55, 0.32, 7.2, 12);
  fus.rotateX(Math.PI / 2);
  const nose = new THREE.SphereGeometry(0.56, 12, 8);
  nose.scale(1, 1, 1.2);
  const parts = [
    tint(at(fus, 0, 1.4, 0), "#f4f4f2"),
    tint(at(nose, 0, 1.4, 3.6), "#f4f4f2"),
    box(0.06, 0.12, 6.6, 0.52, 1.45, -0.1, "#c8312b"),
    box(0.06, 0.12, 6.6, -0.52, 1.45, -0.1, "#c8312b"),
    box(10.6, 0.14, 1.5, 0, 2.15, 0.6, "#f4f4f2"),
    box(1.2, 0.15, 1.5, 4.7, 2.16, 0.6, "#c8312b"),
    box(1.2, 0.15, 1.5, -4.7, 2.16, 0.6, "#c8312b"),
    box(1.05, 0.55, 1.6, 0, 1.92, 1.2, "#3b6f8f"), // cabin glazing
    box(3.6, 0.1, 0.9, 0, 1.55, -3.4, "#f4f4f2"),
    box(0.1, 1.4, 1.1, 0, 2.15, -3.5, "#f4f4f2"),
    box(0.11, 0.5, 0.9, 0, 2.6, -3.5, "#c8312b"),
    box(0.08, 0.95, 0.08, 0.9, 1.1, 1.0, "#444"),
    box(0.08, 0.95, 0.08, -0.9, 1.1, 1.0, "#444"),
    tint(at(new THREE.CylinderGeometry(0.28, 0.28, 0.16, 12).rotateZ(Math.PI / 2), 0.95, 0.55, 1.0), "#1d1d1d"),
    tint(at(new THREE.CylinderGeometry(0.28, 0.28, 0.16, 12).rotateZ(Math.PI / 2), -0.95, 0.55, 1.0), "#1d1d1d"),
    tint(at(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 10).rotateZ(Math.PI / 2), 0, 0.85, 3.0), "#1d1d1d"),
    box(0.06, 0.8, 0.06, 0, 1.0, 3.0, "#444"),
    // Wing struts.
    box(0.07, 1.2, 0.07, 1.6, 1.55, 0.8, "#cfcfcf"),
    box(0.07, 1.2, 0.07, -1.6, 1.55, 0.8, "#cfcfcf"),
  ];
  return mergeParts(parts);
}

/** Sport motorbike with its rider tucked in, front towards +z. */
function bikeGeometry(paint: string, rider = true) {
  const wheel = (z: number) => {
    const t = new THREE.TorusGeometry(0.31, 0.085, 8, 20);
    t.rotateY(Math.PI / 2);
    const hub = new THREE.CylinderGeometry(0.2, 0.2, 0.08, 12);
    hub.rotateZ(Math.PI / 2);
    return [tint(at(t, 0, 0.34, z), "#151515"), tint(at(hub, 0, 0.34, z), "#9aa0a6")];
  };
  const fork = new THREE.BoxGeometry(0.07, 0.75, 0.07);
  fork.rotateX(-0.42);
  const torso = new THREE.BoxGeometry(0.38, 0.62, 0.24);
  torso.rotateX(0.75);
  const arm = (x: number) => {
    const a = new THREE.BoxGeometry(0.09, 0.09, 0.5);
    a.rotateX(0.35);
    return tint(at(a, x, 1.22, 0.38), "#1f2a44");
  };
  const thigh = (x: number) => tint(at(new THREE.BoxGeometry(0.14, 0.14, 0.5), x, 0.98, -0.05), "#1f2a44");
  const shin = (x: number) => {
    const g = new THREE.BoxGeometry(0.12, 0.45, 0.12);
    g.rotateX(-0.5);
    return tint(at(g, x, 0.7, 0.12), "#1f2a44");
  };
  return mergeParts([
    ...wheel(0.74),
    ...wheel(-0.72),
    tint(at(fork, 0, 0.72, 0.6), "#8a8f96"),
    box(0.14, 0.26, 1.05, 0, 0.62, -0.02, "#2b2e33"),
    box(0.44, 0.3, 0.55, 0, 0.95, 0.18, paint),
    box(0.3, 0.1, 0.55, 0, 0.92, -0.33, "#1b1b1b"),
    box(0.5, 0.42, 0.36, 0, 0.98, 0.62, paint),
    box(0.38, 0.24, 0.04, 0, 1.28, 0.74, "#8fc7da"),
    box(0.26, 0.16, 0.42, 0, 0.98, -0.72, paint),
    tint(at(new THREE.CylinderGeometry(0.06, 0.07, 0.6, 8).rotateX(Math.PI / 2 - 0.15), 0.17, 0.52, -0.6), "#9aa0a6"),
    box(0.62, 0.04, 0.04, 0, 1.12, 0.58, "#1b1b1b"),
    ...(rider ? riderParts() : []),
  ]);
  function riderParts() {
    return [
    tint(at(torso, 0, 1.25, -0.02), "#1f2a44"),
    tint(at(new THREE.SphereGeometry(0.16, 12, 10), 0, 1.58, 0.2), paint),
    box(0.24, 0.07, 0.04, 0, 1.58, 0.35, "#141414"),
    arm(-0.2),
    arm(0.2),
    thigh(-0.17),
    thigh(0.17),
    shin(-0.2),
    shin(0.2),
    ];
  }
}

/** What the driver sees of the car: dashboard, binnacle, pillars, roof header, mirror. */
/** What a car in traffic is called when you take it. */

function carCabin() {
  const pillar = (x: number) => {
    const g = new THREE.BoxGeometry(0.07, 0.48, 0.07);
    g.rotateX(-0.75);
    g.rotateZ(x > 0 ? 0.12 : -0.12);
    return tint(at(g, x, 1.03, 0.33), "#16171a");
  };
  return mergeParts([
    box(1.76, 0.16, 0.5, 0, 0.76, 0.56, "#16171a"),
    box(1.76, 0.05, 0.1, 0, 0.82, 0.33, "#26282d"),
    box(0.52, 0.12, 0.22, -0.38, 0.85, 0.42, "#101113"),
    box(0.16, 0.06, 0.01, -0.46, 0.87, 0.305, "#5ee0ff"),
    box(0.16, 0.06, 0.01, -0.29, 0.87, 0.305, "#ff9e3d"),
    pillar(0.8),
    pillar(-0.8),
    box(1.5, 0.07, 0.16, 0, 1.24, 0.12, "#16171a"),
    box(0.26, 0.07, 0.03, 0, 1.17, 0.16, "#2a2c31"),
  ]);
}

/* ================================================================== audio */

class EngineSound {
  private ctx: AudioContext | null = null;
  private osc: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private gain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  muted = false;

  start() {
    if (this.ctx || typeof window === "undefined") return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.osc = this.ctx.createOscillator();
    this.osc2 = this.ctx.createOscillator();
    this.osc.type = "sawtooth";
    this.osc2.type = "square";
    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = "lowpass";
    this.filter.frequency.value = 600;
    this.gain = this.ctx.createGain();
    this.gain.gain.value = 0;
    this.osc.connect(this.filter);
    this.osc2.connect(this.filter);
    this.filter.connect(this.gain).connect(this.ctx.destination);
    this.osc.start();
    this.osc2.start();
  }

  /** rpm 0..1 sets pitch, load 0..1 sets loudness. */
  set(base: number, rpm: number, load: number) {
    if (!this.ctx || !this.osc || !this.osc2 || !this.gain || !this.filter) return;
    const t = this.ctx.currentTime;
    const f = base * (1 + rpm * 2.2);
    this.osc.frequency.setTargetAtTime(f, t, 0.08);
    this.osc2.frequency.setTargetAtTime(f * 0.5, t, 0.08);
    this.filter.frequency.setTargetAtTime(400 + rpm * 1600, t, 0.1);
    this.gain.gain.setTargetAtTime(this.muted ? 0 : 0.025 + load * 0.05, t, 0.1);
  }

  /** A two-tone wail for police cars, ambulances and fire engines. */
  private sir: { osc: OscillatorNode; lfo: OscillatorNode; gain: GainNode } | null = null;
  siren(on: boolean) {
    if (!this.ctx) return;
    if (on && !this.sir && !this.muted) {
      const ctx = this.ctx, osc = ctx.createOscillator(), lfo = ctx.createOscillator(), depth = ctx.createGain(), gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.value = 900;
      lfo.type = "sine";
      lfo.frequency.value = 0.55;
      depth.gain.value = 320;
      lfo.connect(depth).connect(osc.frequency);
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(0.018, ctx.currentTime, 0.1);
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 2200;
      osc.connect(lp).connect(gain).connect(ctx.destination);
      osc.start();
      lfo.start();
      this.sir = { osc, lfo, gain };
    } else if ((!on || this.muted) && this.sir) {
      const { osc, lfo, gain } = this.sir, t = this.ctx.currentTime;
      gain.gain.setTargetAtTime(0, t, 0.05);
      osc.stop(t + 0.3);
      lfo.stop(t + 0.3);
      this.sir = null;
    }
  }

  stop() {
    if (!this.ctx) return;
    this.sir = null;
    this.gain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    const ctx = this.ctx;
    window.setTimeout(() => ctx.close().catch(() => {}), 300);
    this.ctx = null;
    this.osc = this.osc2 = null;
    this.gain = null;
    this.filter = null;
  }
}

/* =================================================================== ride */

const UP = new THREE.Vector3(0, 1, 0);

/** Handling for the two road vehicles. */
/* ------------------------------------------------------ your own car */

export type CarModel = "coupe" | "sports" | "sedan" | "hatch" | "suv" | "ev";
export interface CarConfig {
  model: CarModel;
  paint: string;
  rim: string;
  trim: string;
  wing: boolean;
}
/** Models you can pick, with their handling (m/s, m/s²). */
export const CAR_MODELS: { id: CarModel; label: string; blurb: string; vmax: number; boost: number; accel: number; lock: number }[] = [
  { id: "coupe", label: "Track coupé", blurb: "Rear engine, big wing", vmax: 33, boost: 46, accel: 6.5, lock: 0.55 },
  { id: "sports", label: "Roadster", blurb: "Light and twitchy", vmax: 35, boost: 48, accel: 7.2, lock: 0.6 },
  { id: "ev", label: "Electric", blurb: "Instant torque, silent", vmax: 31, boost: 43, accel: 8.5, lock: 0.52 },
  { id: "sedan", label: "Saloon", blurb: "Comfy cruiser", vmax: 27, boost: 37, accel: 4.6, lock: 0.5 },
  { id: "hatch", label: "Hatchback", blurb: "Nippy in town", vmax: 25, boost: 34, accel: 5.2, lock: 0.62 },
  { id: "suv", label: "SUV", blurb: "High seat, heavy", vmax: 25, boost: 34, accel: 4.2, lock: 0.45 },
];
export const CAR_PAINTS = ["#b9bcc0", "#f26a12", "#c8102e", "#1d1f22", "#1f5fbf", "#f6f6f2", "#2f8f5b", "#f2c230", "#7a3fa0", "#8e4a26", "#2fa3a0", "#e85d9a"];
export const CAR_RIMS = ["#b08a52", "#2a2a2c", "#d9d9d9", "#c8102e"];
export const CAR_TRIMS = ["#141518", "#d9d9d9", "#c8102e", "#b08a52"];
const CAR_KEY = "urbanpulse:car";
function loadCar(): CarConfig {
  const def: CarConfig = { model: "coupe", paint: CAR_PAINTS[0], rim: CAR_RIMS[0], trim: CAR_TRIMS[0], wing: true };
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(CAR_KEY) : null;
    if (raw) return { ...def, ...JSON.parse(raw) };
  } catch {
    /* storage unavailable */
  }
  return def;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Do two rectangles on the ground overlap? Each is a centre, a heading (forward = sin, cos) and
 * half-length / half-width. Separating-axis test on the four edge directions.
 */
function rectsOverlap(ax: number, az: number, ay: number, aL: number, aW: number, bx: number, bz: number, by: number, bL: number, bW: number) {
  const af = [Math.sin(ay), Math.cos(ay)], as = [Math.cos(ay), -Math.sin(ay)];
  const bf = [Math.sin(by), Math.cos(by)], bs = [Math.cos(by), -Math.sin(by)];
  const dx = bx - ax, dz = bz - az;
  for (const u of [af, as, bf, bs]) {
    const ra = aL * Math.abs(af[0] * u[0] + af[1] * u[1]) + aW * Math.abs(as[0] * u[0] + as[1] * u[1]);
    const rb = bL * Math.abs(bf[0] * u[0] + bf[1] * u[1]) + bW * Math.abs(bs[0] * u[0] + bs[1] * u[1]);
    if (Math.abs(dx * u[0] + dz * u[1]) > ra + rb) return false;
  }
  return true;
}

const WORKOUT_NAME: Record<Workout, string> = { pushup: "Push-ups", bench: "Bench press", muscleup: "Muscle-ups", squat: "Back squats", curl: "Dumbbell curls", deadlift: "Deadlifts", press: "Overhead press" };

const ROAD = {
  car: { wheelbase: 2.6, vmax: 33, boost: 46, accel: 6.5, lock: 0.55, half: 0.8, nose: 2.2, r: 2.2, sound: 55 },
  bike: { wheelbase: 1.45, vmax: 38, boost: 53, accel: 8.5, lock: 0.5, half: 0.28, nose: 1.0, r: 1.2, sound: 85 },
};

export type Outfit = "hoodie" | "gym";


/** The walk-in wardrobe: tops, bottoms, shoes (each piece a partial look). */
export const WARDROBE = {
  tops: [
    { id: "hoodie-red", label: "Red hoodie", swatch: "#c3262d", look: { outfit: "hoodie", jacket: "#c3262d", trim: "#efe7dc", tee: "#f4f1ea" } },
    { id: "hoodie-black", label: "Black hoodie", swatch: "#1d1d22", look: { outfit: "hoodie", jacket: "#1d1d22", trim: "#2a2a30", tee: "#f4f1ea" } },
    { id: "hoodie-navy", label: "Navy hoodie", swatch: "#1f3b6e", look: { outfit: "hoodie", jacket: "#1f3b6e", trim: "#e9e6df", tee: "#f4f1ea" } },
    { id: "hoodie-grey", label: "Grey hoodie", swatch: "#8a8d93", look: { outfit: "hoodie", jacket: "#8a8d93", trim: "#d6d2c8", tee: "#f4f1ea" } },
    { id: "hoodie-olive", label: "Olive hoodie", swatch: "#5b6a35", look: { outfit: "hoodie", jacket: "#5b6a35", trim: "#e9e6df", tee: "#f4f1ea" } },
    { id: "sweat-white", label: "White sweatshirt", swatch: "#eeebe4", look: { outfit: "bomber", jacket: "#eeebe4", trim: "#e3dfd6", tee: "#eeebe4", zip: "#eeebe4" } },
    { id: "sweat-mustard", label: "Mustard sweatshirt", swatch: "#d2a12b", look: { outfit: "bomber", jacket: "#d2a12b", trim: "#b98a1f", tee: "#d2a12b", zip: "#d2a12b" } },
    { id: "kurta", label: "White kurta", swatch: "#f6f2e6", look: { outfit: "bomber", jacket: "#f6f2e6", trim: "#f6f2e6", tee: "#f6f2e6", zip: "#d4a548" } },
    { id: "blazer", label: "Navy blazer & shirt", swatch: "#1b2a4a", look: { outfit: "bomber", jacket: "#1b2a4a", trim: "#16223c", tee: "#f4f4f2", zip: "#f4f4f2" } },
    { id: "denim", label: "Denim jacket", swatch: "#4b6a8f", look: { outfit: "bomber", jacket: "#4b6a8f", trim: "#3c5676", tee: "#f4f1ea", zip: "#c9a24a" } },
    { id: "rose", label: "Rose hoodie", swatch: "#d9728a", look: { outfit: "hoodie", jacket: "#d9728a", trim: "#f7e6ea", tee: "#f7f1ea" } },
    { id: "lavender", label: "Lavender sweatshirt", swatch: "#a993d6", look: { outfit: "bomber", jacket: "#a993d6", trim: "#9580c4", tee: "#a993d6", zip: "#a993d6" } },
    { id: "kurti", label: "Teal kurti", swatch: "#1f8a8a", look: { outfit: "bomber", jacket: "#1f8a8a", trim: "#d9b24a", tee: "#1f8a8a", zip: "#d9b24a" } },
    { id: "shirt-white", label: "Open white shirt (his)", swatch: "#f4f2ec", look: { outfit: "shirt", jacket: "#f4f2ec", trim: "#f4f2ec", tee: "#f4f2ec", chain: "silver" } },
    { id: "shirt-butter", label: "Fitted butter-yellow shirt, open (his)", swatch: "#efe3a2", look: { outfit: "shirt", jacket: "#efe3a2", trim: "#efe3a2", tee: "#efe3a2", jeans: "#17171a" } },
    { id: "shirt-crisp", label: "Fitted crisp white shirt, open (his)", swatch: "#f6f5f1", look: { outfit: "shirt", jacket: "#f6f5f1", trim: "#f6f5f1", tee: "#f6f5f1", chain: "silver" } },
    { id: "shirt-noir", label: "Open black shirt (his)", swatch: "#151417", look: { outfit: "shirt", jacket: "#19181b", trim: "#19181b", tee: "#19181b", chain: "silver" } },
    { id: "shirt-stripe", label: "Open pinstripe shirt (his)", swatch: "#7a7466", look: { outfit: "shirt", jacket: "#8a8474", trim: "#8a8474", tee: "#8a8474", chain: "silver", pattern: { kind: "stripes", color: "#5e5a4e" } } },
    { id: "tee-charcoal", label: "Charcoal tee", swatch: "#3a3b3f", look: { outfit: "knit", jacket: "#3a3b3f", trim: "#3a3b3f", tee: "#3a3b3f" } },
    { id: "riding-shirt", label: "White riding shirt", swatch: "#f7f6f2", look: { outfit: "knit", jacket: "#f7f6f2", trim: "#f7f6f2", tee: "#f7f6f2" } },
    { id: "shirt-black", label: "Open charcoal linen shirt (his)", swatch: "#2c2826", look: { outfit: "shirt", jacket: "#2c2826", trim: "#2c2826", tee: "#2c2826", chain: "silver" } },
    { id: "stripe-knit", label: "Striped off-shoulder sweater", swatch: "#1d2542", look: { outfit: "knit", jacket: "#efe8d6", trim: "#efe8d6", tee: "#efe8d6", offShoulder: true, pattern: { kind: "stripes", color: "#1d2542" } } },
    { id: "eyelet", label: "White eyelet blouse", swatch: "#f6f4ee", look: { outfit: "knit", jacket: "#f6f4ee", trim: "#f6f4ee", tee: "#f6f4ee", pattern: { kind: "eyelet", color: "#e4ded2" } } },
    { id: "cream-knit", label: "Cream knit sweater", swatch: "#e9dcc3", look: { outfit: "knit", jacket: "#e9dcc3", trim: "#e9dcc3", tee: "#e9dcc3" } },
    { id: "gym", label: "Gym (shirtless · sports top for her)", swatch: "#e2b694", look: { outfit: "gym" } },
  ],
  bottoms: [
    { id: "jeans-dark", label: "Dark jeans", swatch: "#17181c", look: { jeans: "#17181c" } },
    { id: "jeans-blue", label: "Blue jeans", swatch: "#34507a", look: { jeans: "#34507a" } },
    { id: "chinos", label: "Beige chinos", swatch: "#c8b48e", look: { jeans: "#c8b48e" } },
    { id: "joggers", label: "Grey joggers", swatch: "#4a4e57", look: { jeans: "#4a4e57" } },
    { id: "black", label: "Black trousers", swatch: "#0e0f12", look: { jeans: "#0e0f12" } },
    { id: "white", label: "White pyjama", swatch: "#f2efe8", look: { jeans: "#f2efe8" } },
    { id: "wide-jeans", label: "Wide-leg jeans", swatch: "#7593bd", look: { jeans: "#7593bd", wide: true } },
    { id: "palazzo", label: "Pink palazzo", swatch: "#e28fa0", look: { jeans: "#e28fa0", wide: true } },
    { id: "breeches", label: "Navy riding breeches", swatch: "#1d2640", look: { jeans: "#1d2640" } },
    { id: "wide-black", label: "Black wide trousers", swatch: "#141417", look: { jeans: "#141417", wide: true } },
  ],
  shoes: [
    { id: "black", label: "Black sneakers", swatch: "#18191c", look: { shoes: "#18191c", laces: "#d6252b", sole: "#3b3c40" } },
    { id: "white", label: "White sneakers", swatch: "#f2f2f2", look: { shoes: "#f2f2f2", laces: "#f2f2f2", sole: "#e8e8e8" } },
    { id: "brown", label: "Brown boots", swatch: "#6b3f22", look: { shoes: "#6b3f22", laces: "#3a2414", sole: "#241a12" } },
    { id: "red", label: "Red runners", swatch: "#c3262d", look: { shoes: "#c3262d", laces: "#ffffff", sole: "#f2f2f2" } },
  ],
  /** Her frocks and dresses (jacket = fabric, trim = sash). hem: metres below the hips; flare: skirt spread. */
  dresses: [
    // Kurtas (from the references): a straight kurta to the knee with an embroidered V yoke,
    // fitted churidar underneath, and a sheer dupatta over both shoulders.
    { id: "kurta-rose", label: "Ivory kurta with pink roses & pink dupatta", swatch: "#f1e7dc", look: { outfit: "dress", jacket: "#f3ebe0", trim: "#e7c7b3", leggings: true, jeans: "#f1e7dc", pattern: { kind: "floral", color: "#e48b9a", accent: "#8fae7e" }, dress: { hem: 0.42, flare: 0.1, sleeve: "long" }, dupatta: { color: "#f3a6b6", accent: "#f9dbe2" } } },
    { id: "kurta-sky", label: "Powder-blue chikankari kurta & dupatta", swatch: "#bcd6ea", look: { outfit: "dress", jacket: "#bcd6ea", trim: "#d9e8f3", leggings: true, jeans: "#bcd6ea", pattern: { kind: "eyelet", color: "#eef5fb" }, dress: { hem: 0.45, flare: 0.12, sleeve: "long" }, dupatta: { color: "#c5dcef", accent: "#f2f7fb" } } },
    { id: "cream-flow", label: "Cream flowing maxi dress", swatch: "#f3ead8", look: { outfit: "dress", jacket: "#f3ead8", trim: "#efe4cf", dress: { hem: 0.78, flare: 0.3, sleeve: "long" }, pattern: { kind: "eyelet", color: "#e7dcc6" } } },
    { id: "renaissance", label: "Green renaissance gown", swatch: "#3e5a3a", look: { outfit: "dress", jacket: "#3e5a3a", trim: "#efe6d2", offShoulder: true, dress: { hem: 0.86, flare: 0.36, sleeve: "long" } } },
    { id: "floral-gown", label: "White floral gown, pink bodice", swatch: "#f4ecec", look: { outfit: "dress", jacket: "#f5f0ee", trim: "#e9a9b6", offShoulder: true, pattern: { kind: "floral", color: "#e9a9b6", accent: "#8fb08a" }, dress: { hem: 0.84, flare: 0.34, sleeve: "long" } } },
    { id: "frock-rose", label: "Rose frock", swatch: "#e48aa0", look: { outfit: "dress", jacket: "#e48aa0", trim: "#fbe9ee", dress: { hem: 0.4, flare: 0.17, sleeve: "puff" } } },
    { id: "sundress", label: "Yellow sundress", swatch: "#f3cf55", look: { outfit: "dress", jacket: "#f3cf55", trim: "#ffffff", dress: { hem: 0.44, flare: 0.15, sleeve: "strap" } } },
    { id: "polka", label: "Polka-dot frock", swatch: "#24365f", look: { outfit: "dress", jacket: "#24365f", trim: "#f4f1ea", dress: { hem: 0.4, flare: 0.17, sleeve: "short", dots: "#f4f1ea" } } },
    { id: "lilac", label: "Lilac skater dress", swatch: "#b9a3e3", look: { outfit: "dress", jacket: "#b9a3e3", trim: "#6f56a8", dress: { hem: 0.34, flare: 0.2, sleeve: "short" } } },
    { id: "white-lace", label: "White summer dress", swatch: "#f6f3ec", look: { outfit: "dress", jacket: "#f6f3ec", trim: "#d9b24a", dress: { hem: 0.48, flare: 0.14, sleeve: "puff" } } },
    { id: "red-gown", label: "Red evening dress", swatch: "#a5182c", look: { outfit: "dress", jacket: "#a5182c", trim: "#1a0b10", dress: { hem: 0.62, flare: 0.14, sleeve: "strap" } } },
    { id: "mint", label: "Mint floral frock", swatch: "#9fd8c0", look: { outfit: "dress", jacket: "#9fd8c0", trim: "#ffffff", dress: { hem: 0.4, flare: 0.17, sleeve: "puff", dots: "#f7b6c8" } } },
    { id: "black-dress", label: "Little black dress", swatch: "#17161b", look: { outfit: "dress", jacket: "#17161b", trim: "#17161b", dress: { hem: 0.36, flare: 0.1, sleeve: "strap" } } },
    { id: "black-leather", label: "Black dress & cropped leather jacket", swatch: "#1c1c20", look: { outfit: "dress", jacket: "#141317", trim: "#141317", crop: "#222226", dress: { hem: 0.3, flare: 0.05, sleeve: "long" } } },
    { id: "anarkali", label: "Pink anarkali & palazzo", swatch: "#e59aaa", look: { outfit: "dress", jacket: "#e59aaa", trim: "#c9566e", wide: true, jeans: "#e28fa0", pattern: { kind: "floral", color: "#fbe6ea", accent: "#c9566e" }, dress: { hem: 0.5, flare: 0.2, sleeve: "long" } } },
  ],
  /** Her shoes: ballet flats (plus all the sneakers). */
  flats: [
    { id: "flats-blush", label: "Blush flats", swatch: "#e9b9b5", look: { shoeStyle: "flats", shoes: "#e9b9b5", laces: "#f7e3e0", sole: "#c99a95" } },
    { id: "flats-black", label: "Black flats", swatch: "#151418", look: { shoeStyle: "flats", shoes: "#151418", laces: "#151418", sole: "#2a2a2e" } },
    { id: "flats-gold", label: "Gold flats", swatch: "#d4ab55", look: { shoeStyle: "flats", shoes: "#d4ab55", laces: "#f1dc9c", sole: "#9a7a35" } },
    { id: "flats-red", label: "Red flats", swatch: "#c3262d", look: { shoeStyle: "flats", shoes: "#c3262d", laces: "#ffffff", sole: "#6e1418" } },
    { id: "boots-black", label: "Black knee boots", swatch: "#121214", look: { shoeStyle: "boots", shoes: "#121214", laces: "#121214", sole: "#0b0b0c" } },
    { id: "boots-riding", label: "Brown riding boots", swatch: "#5a3418", look: { shoeStyle: "boots", shoes: "#5a3418", laces: "#5a3418", sole: "#1e140c" } },
    { id: "boots-tan", label: "Tan knee boots", swatch: "#8a5a34", look: { shoeStyle: "boots", shoes: "#8a5a34", laces: "#8a5a34", sole: "#2a1a10" } },
  ],
} as const;
export type WardrobePick = {
  top: string;
  bottom: string;
  shoes: string;
  glasses: boolean;
  curly: boolean;
  beard: boolean;
  body: "male" | "female";
  herHair: "long" | "ponytail" | "waves";
  /** Her own outfit (a dress id or any top id) and shoes — kept separately from his. */
  herTop: string;
  herBottom: string;
  herShoes: string;
  /** His hair: natural waves, curls or a quiff; stubble or a full beard; a chain; a hoop earring. */
  hisHair?: "wavy" | "curly" | "quiff" | "swept" | "flow";
  /** His hair colour: near-black, dark brown or caramel. */
  hisHairColor?: "dark" | "brown" | "caramel";
  /** His face: the painted portrait (from his reference art; default) or the sculpted face. */
  face?: "art" | "sculpt";
  /** Set once the saved look has been moved to the update-38 portrait face. */
  v38?: boolean;
  /** …and to update 39's swept-back hair (suits the portrait face). */
  v39?: boolean;
  /** Her face: the painted portrait (from her ranger concept art; default) or the sculpted face. */
  herFace?: "art" | "sculpt";
  v42?: boolean;
  /** Her face-framing lengths (with the waist-length waves). */
  framing?: boolean;
  /** Her nose pin. */
  nosePin?: boolean;
  /** His chest hair (with an open shirt or shirtless). */
  chestHair?: boolean;
  /** Her satin hair bow. */
  bow?: boolean;
  /** Set once the saved look has been moved to the update-31 characters. */
  v31?: boolean;
  /** Set once the saved look has been moved to the update-32 characters. */
  v32?: boolean;
  stubble?: boolean;
  chain?: boolean;
  hoop?: boolean;
  /** Her curtain bangs, earrings, bindi, claw clip and small sunglasses. */
  herBangs?: boolean;
  herEarrings?: "hoops" | "jhumka";
  bindi?: boolean;
  clip?: boolean;
  sunnies?: boolean;
};
const DEFAULT_PICK: WardrobePick = {
  top: "shirt-crisp",
  bottom: "jeans-dark",
  shoes: "black",
  glasses: false,
  curly: true,
  beard: true,
  body: "male",
  herHair: "waves",
  herTop: "kurta-rose",
  herBottom: "jeans-blue",
  herShoes: "flats-blush",
  hisHair: "swept",
  hisHairColor: "brown",
  face: "art",
  v38: true,
  v39: true,
  herFace: "art",
  v42: true,
  framing: true,
  nosePin: true,
  v32: true,
  chestHair: true,
  bow: false,
  v31: true,
  stubble: false,
  chain: true,
  hoop: false,
  herBangs: true,
  herEarrings: "jhumka",
  bindi: false,
  clip: false,
  sunnies: false,
};
/** Her base look (the girl character): same rig, moves and abilities as his. */
const HER: Partial<AvatarLook> = { skin: "#e8bb9c", hair: "#24150e", body: "female", beardOn: false, earrings: true, eyewear: "round" };

/** A car you can jump into that isn't yours (from traffic, or the golf cart). */
type Loaner = { obj: THREE.Group; pos: THREE.Vector3; yaw: number; label: string; keep?: boolean; prof: TakeProfile; paint?: string };
/** Something you could take over: a car in traffic, an emergency unit parked at a scene, or one you left parked. */
type TakeTarget = { car?: Car3; unit?: Unit3; loaner?: number; label: string; prof: TakeProfile; x: number; z: number; v: number; yaw: number; swap?: boolean };

export class Ride {
  mode: RideMode | null = null;
  view: RideView = "chase";
  /** Live figures for the HUD. */
  hud = { speed: 0, alt: 0, throttle: 0, status: "", crashed: false, gear: "D" };
  /** On-screen controls write here (-1..1); merged with the keyboard. */
  touch = { steer: 0, throttle: 0, pitch: 0 };
  sound = new EngineSound();

  private index: GroundIndex | null = null;
  private keys = new Set<string>();
  private obj: THREE.Group | null = null;
  private wheel: THREE.Object3D | null = null;
  private prop: THREE.Object3D | null = null;
  /** The plane's cockpit interior (shown in the cockpit view). */
  private cockpit: Cockpit | null = null;
  /** The saloon coach you can walk through (train, aisle view). */
  private coachIn: CoachInterior | null = null;
  private aisle = { x: -5.25, z: 0, yaw: 0 };
  private lastAlt = 0;
  private pos = new THREE.Vector3();
  private vel = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0;
  private roll = 0;
  private v = 0; // forward speed (m/s)
  private steer = 0;
  private vy = 0;
  private throttle = 0;
  private liftT = 0;
  private onGround = true;
  private crashT = 0;
  private bumpT = 0;
  private t = 0;
  private nameClock = 0;
  private look = { yaw: 0, pitch: 0, dragging: false, x: 0, y: 0, dist: 4.2 };
  /** Touch pointers on the canvas (two fingers = pinch to zoom). */
  private pointers = new Map<number, { x: number; y: number }>();
  private pinch = 0;
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private saved: { fov: number; near: number } | null = null;
  private wake: { m: THREE.Mesh; life: number }[] = [];
  private wakeClock = 0;
  private probeA: Probe = { ground: 0, solid: 0, water: 0 };
  private listeners: (() => void)[] = [];
  /** The visitor's character (walks, sits in the car, rides the bike). */
  avatar: Avatar | null = null;
  private emote: AvatarState | null = null;
  /* Aira, his girlfriend: walks with him, rides pillion, coffee dates, gym together, a kiss. */
  private partner: Partner | null = null;
  private myCup: THREE.Object3D | null = null;
  partnerOn = (() => {
    try {
      return typeof localStorage === "undefined" || localStorage.getItem("urbanpulse:partner") !== "off";
    } catch {
      return true;
    }
  })();
  /** Is Aira with you right now (playing as Waris, on foot or on a bike)? */
  get partnerHere() {
    return this.partnerOn && this.pick.body !== "female" && !!this.partner?.visible;
  }
  get partnerName() {
    return "Aira";
  }
  togglePartner() {
    this.partnerOn = !this.partnerOn;
    try {
      localStorage.setItem("urbanpulse:partner", this.partnerOn ? "on" : "off");
    } catch {
      /* storage unavailable */
    }
    if (!this.partnerOn) this.partner?.dispose();
    this.hud.status = this.partnerOn ? "❤️ Aira is with you — ☕ coffee date, 💋 kiss; she rides pillion on bikes and trains with you in the gym." : "Aira heads off for now.";
    this.onChange?.();
  }
  /** 💋 A kiss (on foot, with her close by). */
  kiss() {
    const pt = this.partner;
    if (!pt || !this.partnerHere || this.mode !== "walk" || this.homeSeat) return;
    if (pt.onDate) this.endDate();
    pt.kiss();
    this.emote = "kiss";
    this.avatar?.trigger("kiss");
    this.onChange?.();
  }
  /** ☕ A coffee date: a café table set where you stand; both sit with coffee. Move to get up. */
  coffeeDate() {
    const pt = this.partner;
    if (!pt || !this.partnerHere || this.mode !== "walk" || this.homeSeat) return;
    if (pt.onDate) return this.endDate();
    pt.startDate(this.pos.x, this.pos.y, this.pos.z, this.yaw);
    this.emote = "sip";
    if (this.avatar && !this.myCup) {
      this.myCup = coffeeCup();
      this.avatar.attach("handR", this.myCup);
    }
    this.hud.status = "☕ Coffee with Aira. Move to get up.";
    this.onChange?.();
  }
  get onDate() {
    return !!this.partner?.onDate;
  }
  private endDate() {
    this.partner?.endDate();
    this.myCup?.removeFromParent();
    this.myCup = null;
    if (this.emote === "sip") this.emote = null;
    this.onChange?.();
  }
  private partnerStep(dt: number) {
    const want = this.partnerOn && this.pick.body !== "female" && (this.mode === "walk" || this.mode === "bike");
    if (!want) {
      if (this.partner?.visible) this.partner.update(dt, { mode: null, x: 0, y: 0, z: 0, yaw: 0, v: 0, bike: null, gym: null });
      if (this.myCup) this.endDate();
      return;
    }
    this.partner ??= new Partner(this.engine.scene, {
      ...WARIS_HOODIE,
      // A deep-red frock with gold flowers.
      outfit: "dress",
      jacket: "#7a1c22",
      trim: "#c9a24a",
      pattern: { kind: "floral", color: "#c9a24a", accent: "#a83a3f" },
      dress: { hem: 0.5, flare: 0.2, sleeve: "puff" },
      ...(WARDROBE.flats[0].look as Partial<AvatarLook>),
    });
    const pt = this.partner;
    // Coffee and kiss end when he moves.
    if (pt.onDate && this.emote !== "sip") this.endDate();
    if (this.emote === "kiss" && !pt.kissing) this.emote = null;
    // In the gym: she takes another station.
    let gym: { x: number; y: number; z: number; yaw: number; kind: Workout } | null = null;
    const hs = this.homeSeat;
    if (hs && isWorkout(hs.state) && this.home) {
      const kind: Workout = hs.state === "curl" ? "squat" : "curl";
      const sp = this.home.actSpots[kind];
      if (sp) gym = { x: sp.x, y: sp.y, z: sp.z, yaw: sp.yaw, kind };
    }
    pt.update(dt, { mode: this.mode, x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: this.yaw, v: this.mode === "walk" ? this.v : 0, bike: this.mode === "bike" ? this.obj : null, gym }, this.index ?? undefined);
  }
  /** What he's doing on the spot right now (a dance, a wave…), for the UI. */
  get currentEmote() {
    return this.emote;
  }
  private air = false;
  private camYaw = 0;
  /** First-person eye height (smoothed) and head-bob phase. */
  private fpY = 0;
  private fpBob = 0;
  private lockOff = -1e9;
  /** Vehicles left parked while walking: get back in with E. */
  private garage = new Map<"car" | "bike", { obj: THREE.Group; pos: THREE.Vector3; yaw: number; spin: THREE.Object3D[]; front: THREE.Object3D[] }>();
  private spin: THREE.Object3D[] = [];
  private frontWheels: THREE.Object3D[] = [];
  private actT = 0;
  private actState: AvatarState = "idle";
  /** True while standing on the basketball court (shows the Shoot button). */
  canShoot = false;
  /** Nearby vehicle you could get into (for the HUD prompt). */
  nearby: "car" | "bike" | null = null;
  /** Name of the car you could jump into right now (for the HUD button). */
  get takeLabel() {
    const t = this.nearTake;
    if (!t || (this.mode !== "walk" && !t.swap)) return null;
    return `${t.prof.icon} ${t.label}`;
  }
  /** Taking over on the move: true when the target is moving (you keep its speed) or you're swapping from your own vehicle. */
  get takeInfo() {
    const t = this.nearTake;
    if (!t || (this.mode !== "walk" && !t.swap)) return null;
    return { label: t.label, icon: t.prof.icon, kmh: Math.round(t.v * 3.6), swap: !!t.swap, more: this.takeList.length > 1 ? this.takeList.length : 0 };
  }
  /** What you're driving now, if you took it over (for the HUD). */
  get takenInfo() {
    if (this.mode !== "car" || !this.loaner) return null;
    return { label: this.loaner.label, icon: this.loaner.prof.icon, siren: !!this.loaner.prof.beacons, sirenOn: this.siren };
  }
  /** Everything you could take over right now, nearest first (Tab cycles). */
  private takeList: TakeTarget[] = [];
  private takePick = 0;
  /** The one you'd take if you pressed E. */
  private nearTake: TakeTarget | null = null;
  private marker = takeMarker();
  /** Beacons and siren on (L) in a vehicle that has them. */
  siren = false;
  private lastPothole = -1;
  /** The horse you're riding, and the one you're standing next to. */
  horse: Horse | null = null;
  private nearHorse: Horse | null = null;
  /** Riding pace you've set (m/s): W/S step it up and down; Shift gallops. */
  private horsePace = 0;
  private horseRear = false;
  /** Hoofbeats, breathing, tack, wind, snorts and whinnies while you ride. */
  horseSound = new HorseSound();
  private horseJumpReq = false;
  /** Third-person riding camera distance (1 = default) and the circling shot's angle. */
  private horseZoom = 1;
  private horseCine = 0;
  private viewBeforeHorse: RideView = "chase";
  private boatProp: THREE.Object3D | null = null;
  /** Cars you've borrowed and parked somewhere (you can get back in). */
  private loaners: Loaner[] = [];
  /** The borrowed car you're driving now (null in your own car). */
  private loaner: Omit<Loaner, "obj" | "pos" | "yaw"> | null = null;
  /** Golf: addressing the ball (aim, club, power meter), and when the camera may leave the ball. */
  private golfAddr: { aim: number; club: number; power: number; dir: number; charging: boolean; w: boolean; s: boolean } | null = null;
  private golfTouch = false;
  /** A swing in progress: an optional auto backswing (assist), then the downswing; the ball is struck at impact. */
  private golfSwing: { t: number; back: number; aim: number; power: number; club: number; struck: boolean } | null = null;
  /** Assist: one-button shots (club and power picked for the pin) and a target mark on the power meter. */
  golfAssist = (() => {
    try {
      return localStorage.getItem("urbanpulse:golf-assist") !== "off";
    } catch {
      return true;
    }
  })();
  private golfWalkAsk = -1e9;
  private golfCamT = 0;
  private golfClub: THREE.Object3D | null = null;
  onChange?: () => void;

  /** Friends mode: rooms, invite links and everyone else's characters. */
  friends: Friends;
  /** What your character is doing (sent to friends). */
  private netState = "idle";

  constructor(private engine: CityEngine, private life: CityLife, private traffic: Traffic3D) {
    // In a mirror you see your whole self, even while looking through your own eyes.
    Mirror.before.push(() => {
      if (this.avatar && this.view === "cockpit") this.avatar.headVisible = true;
    });
    Mirror.after.push(() => {
      if (this.avatar && this.view === "cockpit" && !this.portrait) this.avatar.headVisible = false;
    });
    this.friends = new Friends(engine.scene);
    this.friends.getState = () =>
      this.mode
        ? {
            x: +this.pos.x.toFixed(2),
            y: +this.pos.y.toFixed(2),
            z: +this.pos.z.toFixed(2),
            yaw: +this.yaw.toFixed(3),
            mode: this.mode === "car" && this.obj === this.golf.cart ? "cart" : this.mode,
            state: this.mode === "walk" ? this.netState : this.mode,
            v: +this.v.toFixed(2),
            paint: this.mode === "car" ? (this.loaner ? this.loaner.paint : this.car.paint) : undefined,
            ...(this.mode === "car" && this.loaner && this.loaner.prof.type !== "cart" ? { veh: this.loaner.prof.type, siren: this.siren || undefined } : {}),
            ...(this.mode === "horse" && this.horse ? { veh: this.horse.coat } : {}),
            ...(this.golf.on(this.pos.x, this.pos.z) && this.golf.total > 0
              ? { ball: [+this.golf.bp.x.toFixed(2), +this.golf.bp.y.toFixed(2), +this.golf.bp.z.toFixed(2)] as [number, number, number], golf: `hole ${this.golf.current.n} · ${this.golf.total} shots` }
              : {}),
          }
        : null;
    engine.onFrame.add(this.netTick);
    // Sculpting your character takes about a second: do it early, while the city settles.
    if (typeof window !== "undefined") {
      const warm = () => {
        if (!this.avatar) prewarmHero(this.heroLook());
      };
      const ric = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
      if (ric) ric(warm, { timeout: 6000 });
      else setTimeout(warm, 3000);
    }
    try {
      const k = localStorage.getItem("urbanpulse:pet");
      this.petOutfit = localStorage.getItem("urbanpulse:petOutfit") !== "off";
      if (k === "dog" || k === "cat" || k === "panda") this.pet = new Pet(k, { outfit: this.petOutfit });
    } catch {
      /* storage unavailable */
    }
  }

  /** Build the collision index the first time someone gets in. */
  private ensureIndex() {
    if (this.index) return this.index;
    const list: { mesh: THREE.Mesh; kind?: Kind }[] = this.engine.cityMeshes.map((mesh) => ({ mesh }));
    this.life.scenery.hospital.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) list.push({ mesh: o as THREE.Mesh, kind: Kind.Solid });
    });
    list.push({ mesh: this.life.scenery.barrage.solid, kind: Kind.Ground });
    for (const mesh of this.life.newtown.meshes) list.push({ mesh });
    for (const g of [this.life.clock.group, this.life.fair.group]) {
      g.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && !(o instanceof THREE.InstancedMesh)) list.push({ mesh: o as THREE.Mesh, kind: Kind.Solid });
      });
    }
    this.index = new GroundIndex(list);
    return this.index;
  }

  start(mode: RideMode) {
    if (this.mode) this.stop(false);
    this.ensureIndex();
    this.mode = mode;
    this.view = mode === "train" ? "window" : "chase";
    this.hud.crashed = false;
    this.crashT = 0;
    const cam = this.engine.camera;
    this.saved = { fov: cam.fov, near: cam.near };
    cam.near = 0.1;
    cam.fov = 62;
    cam.updateProjectionMatrix();
    this.engine.rig.enabled = false;
    this.engine.cameraDriver = this.frame;
    this.engine.shadowFocus = this.pos;
    this.bindInput();
    this.spawn();
    this.friends.setLook(this.heroLook());
    // The golf cart at Waris Golf Links: walk up to it and press E.
    if (!this.loaners.some((l) => l.obj === this.golf.cart) && this.obj !== this.golf.cart) {
      const c = this.golf.cart;
      this.loaners.push({ obj: c, pos: c.position.clone(), yaw: c.rotation.y, label: "golf cart", keep: true, prof: takeProfile("cart") });
    }
    this.camPos.copy(this.pos).addScaledVector(this.forward(), -12).addScaledVector(UP, 5);
    this.camYaw = this.yaw;
    if (mode !== "walk") this.sound.start();
    this.onChange?.();
  }

  stop(notify = true) {
    this.portrait = null;
    if (!this.mode) return;
    if (this.mode === "train") this.life.train.riding = false;
    this.life.train.insideCoach = false;
    if (this.coachIn) this.coachIn.group.visible = false;
    this.traffic.player = null;
    if (typeof document !== "undefined" && document.pointerLockElement) document.exitPointerLock?.();
    this.life.newtown.amenities.games.player = null;
    this.life.newtown.home.player = null;
    this.canShoot = false;
    this.removeObj();
    if (this.avatar) this.avatar.root.removeFromParent();
    this.pet?.root.removeFromParent();
    if (this.carriage) this.carriage.group.visible = false;
    for (const g of this.garage.values()) this.engine.scene.remove(g.obj);
    this.garage.clear();
    for (const l of this.loaners) if (!l.keep) this.engine.scene.remove(l.obj);
    this.loaners = [];
    this.loaner = null;
    this.nearTake = null;
    this.takeList = [];
    this.marker.group.removeFromParent();
    this.siren = false;
    this.sound.siren(false);
    this.golfAddr = null;
    this.golf.showAim(false);
    this.golf.parkCart();
    this.emote = null;
    for (const w of this.wake) this.engine.scene.remove(w.m);
    this.wake = [];
    this.mode = null;
    this.engine.cameraDriver = null;
    this.engine.shadowFocus = null;
    this.engine.rig.enabled = true;
    const cam = this.engine.camera;
    if (this.saved) {
      cam.fov = this.saved.fov;
      cam.near = this.saved.near;
      cam.updateProjectionMatrix();
    }
    this.unbindInput();
    this.sound.stop();
    this.engine.rig.flyTo(this.pos.x, this.pos.z, 160, 0.95, undefined, 1.2);
    if (notify) this.onChange?.();
  }

  /** Swap between the car and the motorbike where you are. */
  switchVehicle() {
    if (this.mode !== "car" && this.mode !== "bike") return;
    if (this.loaner) {
      // Leave the vehicle you took over parked here and carry on in your own car, beside it.
      const v = this.v, side = this.loaner.prof.exit + 1.6;
      this.parkCurrent();
      this.pos.set(this.pos.x - Math.cos(this.yaw) * side, this.pos.y, this.pos.z + Math.sin(this.yaw) * side);
      this.mode = "car";
      this.garage.get("car")?.obj.removeFromParent();
      this.garage.delete("car");
      this.makeRoadVehicle();
      this.v = v * 0.5;
      this.applyView();
      this.onChange?.();
      return;
    }
    this.mode = this.mode === "car" ? "bike" : "car";
    this.v *= 0.5;
    this.removeObj();
    this.garage.get(this.mode)?.obj.removeFromParent();
    this.garage.delete(this.mode);
    this.makeRoadVehicle();
    this.onChange?.();
  }

  toggleView() {
    if (this.mode === "train") this.view = this.view === "cockpit" ? "window" : this.view === "window" ? "aisle" : this.view === "aisle" ? "chase" : "cockpit";
    // On horseback: third person behind → cinematic (circling) → first person from the saddle.
    else if (this.mode === "horse") {
      this.view = this.view === "chase" ? "window" : this.view === "window" ? "cockpit" : "chase";
      this.hud.status = this.view === "chase" ? "🐴 Third person — drag to look round, scroll / pinch to zoom" : this.view === "window" ? "🎬 Cinematic — the camera circles you as you ride" : "👁 First person from the saddle";
      this.look.yaw = this.look.pitch = 0;
    } else this.view = this.view === "chase" ? "cockpit" : "chase";
    if (this.mode === "walk") {
      // Into first person: look where he's facing, level. Back out: the orbit view.
      this.camYaw = this.yaw;
      this.look.yaw = 0;
      this.look.pitch = 0;
      this.fpY = this.pos.y + 1.64;
    }
    if (this.view !== "cockpit" && typeof document !== "undefined" && document.pointerLockElement) document.exitPointerLock?.();
    this.applyView();
    this.onChange?.();
  }

  private netTick = (dt: number) => this.friends.update(dt);

  dispose() {
    this.stop(false);
    this.friends.leave(false);
    this.friends.group.removeFromParent();
    this.engine.onFrame.delete(this.netTick);
  }

  private applyView() {
    const cam = this.engine.camera;
    cam.fov = this.view === "cockpit" && this.mode !== "train" ? (this.mode === "walk" ? 76 : 70) : this.view === "window" ? 58 : 62;
    cam.updateProjectionMatrix();
    if (this.avatar) this.avatar.headVisible = this.view !== "cockpit";
  }

  private removeObj() {
    if (!this.obj) return;
    if (this.horse && this.obj === this.horse.root) {
      if (this.avatar && this.avatar.root.parent === this.horse.seat) this.avatar.root.removeFromParent();
      this.horse.ridden = false;
      this.horse.hands = null;
      this.horse.onStep = this.horse.onStride = this.horse.onLand = null;
      this.horse.root.position.y = this.pos.y;
      this.horseSound.stop();
      this.life.newtown.meadow.group.add(this.horse.root);
      this.horse = null;
      this.obj = null;
      return;
    }
    if (this.avatar && this.avatar.root.parent === this.obj) this.avatar.root.removeFromParent();
    this.engine.scene.remove(this.obj);
    if (this.life?.newtown?.golf && this.obj === this.golf.cart) {
      // The golf cart goes back to its bay by the clubhouse (it belongs to the course).
      // Take out only what the ride added (the steering wheel); the caddie and lamps stay.
      this.obj.remove(...this.obj.children.filter((c) => (c as THREE.Mesh).geometry?.type === "TorusGeometry"));
      this.golf.group.add(this.obj);
      this.golf.parkCart();
      this.obj = null;
      this.loaner = null;
      return;
    }
    this.obj.traverse((o) => (o as THREE.Mesh).geometry?.dispose?.());
    this.obj = null;
    this.loaner = null;
  }

  /* ------------------------------------------------------------- input */

  private bindInput() {
    const typing = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      return !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
    };
    const down = (e: KeyboardEvent) => {
      if (typing(e)) return; // typing a name or a chat message
      const k = e.key.toLowerCase();
      // A book or a game is open: it has the keyboard (Esc closes it).
      if (this.overlay) {
        if (k === "escape") this.closeOverlay();
        return;
      }
      if (k === "p" && (this.mode === "walk" || this.mode === "horse") && !this.portrait) return this.togglePhone();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
      if (k === "escape") {
        // Esc first releases the first-person mouse look; it only ends the ride after that.
        if (document.pointerLockElement || performance.now() - this.lockOff < 400) return;
        if (this.portrait) return this.setPortrait(null);
        return this.stop();
      }
      // Portraits: K cycles close-up → bust → full figure → off; while in one, ←/→ move round
      // and the number keys pick an expression.
      if (k === "k" && this.avatar) return this.setPortrait(this.portrait === null ? "close" : this.portrait === "close" ? "bust" : this.portrait === "bust" ? "full" : null);
      if (this.portrait) {
        if (k === "arrowleft" || k === "arrowright") return this.orbitPortrait(k === "arrowleft" ? -0.18 : 0.18);
        if (k === "arrowup" || k === "arrowdown") return this.orbitPortrait(0, k === "arrowup" ? 0.08 : -0.08);
        const ex = ({ "0": "neutral", "1": "smile", "2": "grin", "3": "smirk", "4": "wink", "5": "smoulder", "6": "pout", "7": "surprised" } as const)[k as "0"];
        if (ex) return this.setExpression(ex);
      }
      if (k === "c" || k === "v") return this.toggleView();
      if (k === "b") return this.switchVehicle();
      if (k === "e" || k === "f") return this.enterOrExit();
      if (k === " " && this.mode === "horse") {
        e.preventDefault();
        // Space: jump when you're moving (trot or faster), rear when you're standing or walking.
        return Math.abs(this.horse?.speed ?? 0) > 2.4 ? this.jump() : this.rear();
      }
      if (k === "j" && this.mode === "horse") return this.jump();
      if (k === "tab" && this.takeList.length > 1) {
        e.preventDefault();
        return this.cycleTake();
      }
      if (k === "l" && this.mode === "car") return this.toggleSiren();
      if (k === "q" && this.mode === "walk") return this.shoot();
      if (k === "q" && this.mode === "car" && this.obj === this.golf.cart) return this.golfCartToBall();
      if (k === "y" && this.mode === "walk" && this.golfInfo) return this.golfRideCart();
      const inCart = this.mode === "car" && this.obj === this.golf.cart;
      if (inCart && ["1", "2", "3"].includes(k)) return this.golfCartTo(`tee${k}`);
      if (inCart && k === "n") return this.toggleCartCine();
      if (inCart && k === "x") return this.setCartSpeed(this.cartSpeed === "relaxed" ? "normal" : this.cartSpeed === "normal" ? "fast" : "relaxed");
      if (k === "o" && this.mode === "walk" && this.golfInfo) return this.golfFlyover();
      if ((k === "enter" || k === "h") && this.mode === "walk" && this.golfInfo) return this.golfAuto();
      if (k === "t" && this.mode === "walk" && this.golfInfo) return this.golfCallCart();
      if (k === "p" && this.mode === "car") return this.repaint();
      if (k === "r" && this.mode === "walk") return this.toggleRun();
      if (k === "g" && this.mode === "walk" && this.pet) return this.pet.trick();
      if (this.mode === "walk" && k === "9") return this.kiss();
      if (this.mode === "walk" && k === "0") return this.coffeeDate();
      if (this.mode === "walk" && ["1", "2", "3", "4", "5", "6", "7", "8"].includes(k))
        return this.act(({ "1": "wave", "2": "dance", "3": "sit", "4": "phone", "5": "flex", "6": "bhangra", "7": "salsa", "8": "moonwalk" } as const)[k as "1"]);
      if (this.mode === "horse" && (k === "=" || k === "+" || k === "-" || k === "_")) return void (this.horseZoom = THREE.MathUtils.clamp(this.horseZoom * (k === "-" || k === "_" ? 1.2 : 1 / 1.2), 0.5, 2.6));
      if (this.mode === "walk" && (k === "=" || k === "+")) return this.zoom(1 / 1.25);
      if (this.mode === "walk" && (k === "-" || k === "_")) return this.zoom(1.25);
      if (k === "m") {
        this.sound.muted = !this.sound.muted;
        this.horseSound.muted = this.sound.muted;
        this.onChange?.();
        return;
      }
      this.keys.add(k);
    };
    const up = (e: KeyboardEvent) => this.keys.delete(e.key.toLowerCase());
    const blur = () => this.keys.clear();
    const dom = this.engine.renderer.domElement;
    const fpWalk = () => this.mode === "walk" && this.view === "cockpit";
    const plc = () => {
      if (!document.pointerLockElement) this.lockOff = performance.now();
    };
    document.addEventListener("pointerlockchange", plc);
    const pd = (e: PointerEvent) => {
      // First person with a mouse: click to look round freely (Esc releases the pointer).
      if (fpWalk() && e.pointerType === "mouse" && document.pointerLockElement !== dom) {
        try {
          const r = dom.requestPointerLock?.() as unknown as Promise<void> | undefined;
          r?.catch?.(() => undefined);
        } catch {
          /* pointer lock unavailable */
        }
      }
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.look.dragging = true;
      this.look.x = e.clientX;
      this.look.y = e.clientY;
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.pinch = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };
    const pm = (e: PointerEvent) => {
      if (typeof document !== "undefined" && document.pointerLockElement === dom) {
        this.look.yaw -= e.movementX * 0.0024;
        this.look.pitch = THREE.MathUtils.clamp(this.look.pitch - e.movementY * 0.0022, -1.3, 1.3);
        return;
      }
      if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 2) {
        // Pinch: zoom in / out.
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinch > 0) {
          if (this.mode === "horse") this.horseZoom = THREE.MathUtils.clamp(this.horseZoom * (this.pinch / Math.max(1, d)), 0.5, 2.6);
          else this.zoom(this.pinch / Math.max(1, d));
        }
        this.pinch = d;
        return;
      }
      if (!this.look.dragging) return;
      this.look.yaw -= (e.clientX - this.look.x) * 0.005;
      // Drag down to rise above (up to a bird's-eye view), up to look from low down.
      this.look.pitch = THREE.MathUtils.clamp(this.look.pitch + (fpWalk() ? 1 : -1) * (e.clientY - this.look.y) * 0.004, fpWalk() ? -1.3 : -1.25, fpWalk() ? 1.3 : 0.55);
      this.look.x = e.clientX;
      this.look.y = e.clientY;
    };
    const pu = (e: PointerEvent) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinch = 0;
      if (this.pointers.size === 0) this.look.dragging = false;
    };
    // Mouse wheel / trackpad: zoom.
    const wh = (e: WheelEvent) => {
      if (this.mode === "horse" && this.view === "chase") {
        e.preventDefault();
        this.horseZoom = THREE.MathUtils.clamp(this.horseZoom * Math.exp(e.deltaY * 0.0012), 0.5, 2.6);
        return;
      }
      if (this.mode !== "walk" || this.view === "cockpit") return;
      e.preventDefault();
      this.zoom(Math.exp(e.deltaY * 0.0012));
    };
    dom.addEventListener("wheel", wh, { passive: false });
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    dom.addEventListener("pointerdown", pd);
    window.addEventListener("pointermove", pm);
    window.addEventListener("pointerup", pu);
    this.listeners = [
      () => window.removeEventListener("keydown", down),
      () => window.removeEventListener("keyup", up),
      () => window.removeEventListener("blur", blur),
      () => dom.removeEventListener("pointerdown", pd),
      () => window.removeEventListener("pointermove", pm),
      () => window.removeEventListener("pointerup", pu),
      () => dom.removeEventListener("wheel", wh),
      () => document.removeEventListener("pointerlockchange", plc),
    ];
  }

  /** Walking camera distance: factor < 1 zooms in, > 1 zooms out (1.2 m … 70 m). */
  zoom(f: number) {
    this.look.dist = THREE.MathUtils.clamp(this.look.dist * f, 1.2, 70);
  }
  get zoomLevel() {
    return this.look.dist;
  }
  /** Back to the usual over-the-shoulder view. */
  resetView() {
    this.look.yaw = 0;
    this.look.pitch = 0;
    this.look.dist = 4.2;
    this.camYaw = this.yaw;
  }

  private unbindInput() {
    for (const f of this.listeners) f();
    this.listeners = [];
    this.keys.clear();
  }

  private key(...k: string[]) {
    return k.some((x) => this.keys.has(x)) ? 1 : 0;
  }

  /* ------------------------------------------------------------- spawn */

  private forward(out = new THREE.Vector3()) {
    return out.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
  }

  private makeRoadVehicle() {
    this.obj = new THREE.Group();
    this.wheel = null;
    this.spin = [];
    this.frontWheels = [];
    if (this.mode === "car") {
      const c = this.car;
      if (c.model === "coupe") {
        const car = supercar(c.paint, c.rim, c.trim, { wing: c.wing });
        this.obj.add(car.group);
        this.spin = car.wheels;
        this.frontWheels = car.front;
      } else {
        const geo = buildVehicle(c.model);
        const body = new THREE.Mesh(geo.body, new THREE.MeshPhysicalMaterial({ vertexColors: true, color: c.paint, roughness: 0.3, metalness: 0.45, clearcoat: 0.8, clearcoatRoughness: 0.1 }));
        body.castShadow = true;
        const lights = new THREE.Mesh(geo.lights, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
        this.obj.add(body, lights);
      }
      const cabin = new THREE.Mesh(carCabin(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
      cabin.position.set(0, 0.1, 0.05);
      cabin.scale.x = 0.95;
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 8, 28), new THREE.MeshStandardMaterial({ color: "#1d1e21", roughness: 0.6 }));
      wheel.position.set(-0.4, 0.86, 0.2);
      wheel.rotation.x = -0.45;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 10).rotateX(Math.PI / 2), wheel.material);
      wheel.add(hub);
      this.wheel = wheel;
      this.obj.add(cabin, wheel);
    } else {
      const bike = new THREE.Mesh(bikeGeometry("#e2231a", false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.4 }));
      bike.castShadow = true;
      const lamps = new THREE.Mesh(
        mergeParts([box(0.16, 0.08, 0.02, 0, 1.02, 0.81, "#fff4d6"), box(0.14, 0.06, 0.02, 0, 0.98, -0.94, "#ff2a2a")]),
        new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
      );
      this.obj.add(bike, lamps);
    }
    this.engine.scene.add(this.obj);
    this.seat();
  }

  /** Put the character in the vehicle's seat. */
  private seat() {
    if (!this.obj || (this.mode !== "car" && this.mode !== "bike")) return;
    const a = this.ensureAvatar();
    a.root.removeFromParent();
    this.obj.add(a.root);
    a.root.rotation.set(0, 0, 0);
    if (this.mode === "car" && this.loaner) a.root.position.set(...this.loaner.prof.seat);
    else if (this.mode === "car") a.root.position.set(-0.4, 0.44 - 0.98, -0.42);
    else a.root.position.set(0, -0.02, -0.16);
    a.hold(this.pose);
    a.headVisible = this.view !== "cockpit";
  }

  private get golf() {
    return this.life.newtown.golf;
  }
  /** Sitting pose for the vehicle you're in (the scooter is ridden like a bike). */
  private get pose(): AvatarState {
    return this.mode === "bike" || this.loaner?.prof.pose === "bike" ? "bike" : "drive";
  }

  private ensureAvatar() {
    if (!this.avatar) this.avatar = new Avatar({ detail: "hero", look: this.heroLook() });
    return this.avatar;
  }

  /** Your look: the rust bomber with aviators, or the red hoodie with round glasses. */
  get outfit(): Outfit {
    return this.pick.top === "gym" ? "gym" : "hoodie";
  }
  /** What you're wearing (from the wardrobe; the Hoodie / Gym buttons are quick picks). */
  pick: WardrobePick = (() => {
    try {
      const v = JSON.parse(localStorage.getItem("urbanpulse:wardrobe") || "null");
      // Saved before update 31: move to the new characters (swept hair, waist-length waves and a bow).
      // …and before update 32: his medium-length waves, her face-framing lengths, the rose kurta, jhumkas.
      if (v && typeof v === "object")
        return {
          ...DEFAULT_PICK,
          ...v,
          ...(v.v31 ? {} : { herHair: "waves", bow: true, chestHair: true, v31: true }),
          ...(v.v38 ? {} : { face: "art", hisHairColor: "brown", hisHair: v.hisHair === "curly" || v.hisHair === "quiff" ? "flow" : v.hisHair, v38: true }),
          ...(v.v32 ? {} : { hisHair: "flow", framing: true, nosePin: true, herTop: "kurta-rose", herEarrings: "jhumka", bow: false, glasses: false, ...(v.top === "hoodie-red" || !v.top ? { top: "shirt-crisp" } : {}), v32: true }),
          ...(v.v39 ? {} : { hisHair: "swept", v39: true }),
          ...(v.v42 ? {} : { herFace: "art", v42: true }),
        };
    } catch {
      /* storage unavailable */
    }
    return { ...DEFAULT_PICK };
  })();
  heroLook(): AvatarLook {
    const p = this.pick;
    const top = WARDROBE.tops.find((t) => t.id === p.top) ?? WARDROBE.tops[0];
    const bottom = WARDROBE.bottoms.find((t) => t.id === p.bottom) ?? WARDROBE.bottoms[0];
    const shoes = WARDROBE.shoes.find((t) => t.id === p.shoes) ?? WARDROBE.shoes[0];
    const gym = top.id === "gym";
    if (p.body === "female") {
      const hTop: { id: string; look: object } = [...WARDROBE.dresses, ...WARDROBE.tops].find((t) => t.id === p.herTop) ?? WARDROBE.dresses[0];
      const hBottom = WARDROBE.bottoms.find((t) => t.id === p.herBottom) ?? WARDROBE.bottoms[1];
      const hShoes: { look: object } = [...WARDROBE.flats, ...WARDROBE.shoes].find((t) => t.id === p.herShoes) ?? WARDROBE.flats[0];
      const hGym = hTop.id === "gym";
      const hDress = WARDROBE.dresses.some((d) => d.id === hTop.id);
      // His open shirt is a plain top on her.
      const shirtAsTop = (hTop.look as Partial<AvatarLook>).outfit === "shirt" ? { outfit: "knit" as const, chain: undefined } : {};
      return {
        ...WARIS_HOODIE,
        shoeStyle: "sneaker",
        ...(hTop.look as Partial<AvatarLook>),
        ...shirtAsTop,
        ...(hGym ? { outfit: "bomber", jacket: "#1d1d22", trim: "#c3262d", tee: "#1d1d22", zip: "#c3262d" } : {}),
        // A dress brings its own bottoms (the anarkali its palazzo).
        ...(hDress ? {} : (hBottom.look as Partial<AvatarLook>)),
        ...(hShoes.look as Partial<AvatarLook>),
        ...HER,
        // Her face from the ranger concept art: its skin tone, no fringe over the painted brows.
        ...(p.herFace !== "sculpt" ? { portrait: "/faces/her-face.png", skin: "#b77b66" } : {}),
        earrings: p.herEarrings ?? "hoops",
        bangs: p.herFace !== "sculpt" ? false : p.herBangs !== false,
        bindi: !!p.bindi,
        clip: !!p.clip,
        chain: p.chain ? "gold" : undefined,
        glasses: hGym ? false : p.sunnies || p.glasses,
        eyewear: p.sunnies ? "rect" : "round",
        hairStyle: p.herHair === "ponytail" || hGym ? "ponytail" : p.herHair === "waves" ? "waves" : "long",
        tips: "#5a3826",
        bow: p.bow && p.herHair !== "ponytail" && !hGym ? "#f1e6cf" : undefined,
        eyes: "#4a2c17",
        framing: p.framing !== false,
        nosePin: p.nosePin !== false,
        hair: "#1c120c",
      } as AvatarLook;
    }
    const hair = p.hisHair ?? (p.curly ? "curly" : "quiff");
    // His face from the reference art: warm tan skin, brown hair with sun-lit ends.
    const art = p.face !== "sculpt";
    return {
      ...(gym ? WARIS_GYM : WARIS_HOODIE),
      ...(top.look as Partial<AvatarLook>),
      ...(bottom.look as Partial<AvatarLook>),
      ...(shoes.look as Partial<AvatarLook>),
      glasses: gym ? false : p.glasses,
      hairStyle: hair,
      hair: { dark: "#1b120d", brown: "#43281a", caramel: "#7a4a24" }[p.hisHairColor ?? "dark"],
      tips: { dark: "#2a1b12", brown: "#80532e", caramel: "#a0703c" }[p.hisHairColor ?? "dark"],
      ...(art ? { portrait: "/faces/waris-face.png", skin: "#b37966" } : {}),
      beardOn: p.beard,
      stubble: !!p.stubble || p.face !== "sculpt", // the portrait wears real stubble strands
      chain: p.chain !== false && (gym || (top.look as Partial<AvatarLook>).outfit === "shirt") ? "silver" : undefined,
      hoop: !!p.hoop,
      chestHair: p.chestHair !== false,
      // From the references: light grey-green eyes, a deeper beard.
      eyes: p.hisHairColor === "caramel" ? "#6f9a63" : "#71806a",
      beard: p.hisHairColor === "caramel" ? "#4a2e18" : "#140d09",
    };
  }
  /** Change clothes (rebuilds your figure; takes a moment the first time for each look). */
  wear(change: Partial<WardrobePick>) {
    this.pick = { ...this.pick, ...change };
    try {
      localStorage.setItem("urbanpulse:wardrobe", JSON.stringify(this.pick));
    } catch {
      /* storage unavailable */
    }
    this.rebuildAvatar();
    this.friends.setLook(this.heroLook());
    const top = [...WARDROBE.dresses, ...WARDROBE.tops].find((t) => t.id === (this.pick.body === "female" ? this.pick.herTop : this.pick.top));
    this.hud.status = change.body ? (change.body === "female" ? "Playing as her" : "Playing as Waris") : `Wearing: ${top?.label ?? "…"}`;
    this.onChange?.();
  }
  setLook(look: Outfit) {
    // Quick picks from the HUD: the red hoodie or gym.
    this.wear({ top: look === "gym" ? "gym" : "hoodie-red" });
  }
  private rebuildAvatar() {
    const old = this.avatar;
    this.avatar = null;
    const a = this.ensureAvatar();
    if (old) {
      const parent = old.root.parent;
      if (parent) {
        parent.add(a.root);
        a.root.position.copy(old.root.position);
        a.root.rotation.copy(old.root.rotation);
        a.root.scale.copy(old.root.scale);
      }
      a.hold(old.state);
      a.headVisible = this.view !== "cockpit";
      old.root.removeFromParent();
    }
    // Carry the gym kit over to the new figure.
    if (this.kitOn) {
      a.prop("earbuds", true);
      a.prop("bottle", !(this.homeSeat && isWorkout(this.homeSeat.state)));
    }
  }

  /** Your car: model, paint, wheels, trim and wing (kept between visits). */
  car: CarConfig = loadCar();
  get carModel() {
    return CAR_MODELS.find((m) => m.id === this.car.model) ?? CAR_MODELS[0];
  }

  /** Change the car; rebuilds it in place whether you're driving it or it's parked. */
  setCar(patch: Partial<CarConfig>) {
    this.car = { ...this.car, ...patch };
    try {
      localStorage.setItem(CAR_KEY, JSON.stringify(this.car));
    } catch {
      /* storage unavailable */
    }
    if (this.mode === "car" && !this.loaner) {
      const pos = this.pos.clone(), yaw = this.yaw, v = this.v;
      this.removeObj();
      this.makeRoadVehicle();
      this.pos.copy(pos);
      this.yaw = yaw;
      this.v = v;
      this.obj!.position.copy(pos);
      this.obj!.rotation.set(0, yaw, 0);
    } else {
      const g = this.garage.get("car");
      if (g) {
        g.obj.removeFromParent();
        this.garage.delete("car");
        const keep = { obj: this.obj, wheel: this.wheel, spin: this.spin, front: this.frontWheels };
        this.park("car", g.pos.x, g.pos.z, g.yaw);
        Object.assign(this, { obj: keep.obj, wheel: keep.wheel, spin: keep.spin, frontWheels: keep.front });
        if (this.mode === "walk" && this.avatar) this.placeWalkerKeep();
      }
    }
    this.hud.status = `${this.carModel.label} · ready`;
    this.onChange?.();
  }

  private placeWalkerKeep() {
    const a = this.avatar!;
    if (!a.root.parent) {
      this.engine.scene.add(a.root);
      a.root.position.copy(this.pos);
      a.root.rotation.set(0, this.yaw, 0);
    }
  }

  /** P: next paint colour. */
  private repaint() {
    if (this.loaner && this.loaner.prof.type !== "cart" && this.obj) {
      // Respray the vehicle you took over.
      const i = CAR_PAINTS.indexOf(this.loaner.paint ?? "");
      const paint = CAR_PAINTS[(i + 1) % CAR_PAINTS.length];
      const body = this.obj.children[0] as THREE.Mesh;
      (body.material as THREE.MeshPhysicalMaterial).color?.set(paint);
      this.loaner.paint = paint;
      this.hud.status = `🎨 Resprayed the ${this.loaner.label}`;
      return this.onChange?.();
    }
    const i = CAR_PAINTS.indexOf(this.car.paint);
    this.setCar({ paint: CAR_PAINTS[(i + 1) % CAR_PAINTS.length] });
  }

  /** Your pet (none, a dog or a cat), kept between visits. */
  pet: Pet | null = null;
  get petKind(): PetKind | "none" {
    return this.pet?.kind ?? "none";
  }
  /** Puppy's hoodie & cap, panda's glasses. */
  petOutfit = true;
  setPet(kind: PetKind | "none", outfit = this.petOutfit) {
    const old = this.pet;
    this.petOutfit = outfit;
    this.pet = kind === "none" ? null : new Pet(kind, { outfit });
    if (old && this.pet && old.root.parent) {
      // Swap in place so the new pet appears where the old one stood.
      this.engine.scene.add(this.pet.root);
      this.pet.place(old.pos.x, old.pos.y, old.pos.z, old.yaw);
    }
    old?.root.removeFromParent();
    try {
      localStorage.setItem("urbanpulse:pet", kind);
      localStorage.setItem("urbanpulse:petOutfit", outfit ? "on" : "off");
    } catch {
      /* storage unavailable */
    }
    const what = kind === "dog" ? "puppy" : kind === "cat" ? "kitten" : "panda cub";
    this.hud.status = this.pet ? `${this.pet.name} the ${what} is with you — G for a trick` : "Walking on your own";
    this.onChange?.();
  }
  private lastYaw = 0;
  private lookAhead = 0;
  /** Walking: the direction you're actually moving (the body turns to follow it). */
  private moveYaw = 0;
  private carriage: Carriage | null = null;

  /** Walk ↔ run. */
  runMode = false;
  toggleRun() {
    this.runMode = !this.runMode;
    this.hud.status = this.runMode ? "Run mode on — Shift to sprint, R to walk" : "Walking — R to run";
    this.onChange?.();
  }

  /* ------------------------------------------------------------------ golf */

  /** Driving the golf cart (and whether it's driving itself to the ball). */
  get golfCartInfo() {
    if (this.mode !== "car" || !this.life?.newtown?.golf || this.obj !== this.golf.cart) return null;
    const D = this.cartDest, dest = D ? this.cartDestXZ() : null;
    return {
      auto: this.cartAuto,
      toBall: Math.hypot(this.golf.bp.x - this.pos.x, this.golf.bp.z - this.pos.z),
      onCourse: this.golf.on(this.pos.x, this.pos.z),
      dest: D ? D.label : "",
      toDest: dest ? Math.hypot(dest.x - this.pos.x, dest.z - this.pos.z) : 0,
      speed: this.cartSpeed,
      cine: this.cartCine,
      spots: this.golf.spots(),
    };
  }
  /** Course map for the tap-to-drive minimap: the holes, your ball, the cart, you and your friends. */
  get golfMap() {
    const g = this.golf;
    if (!this.life?.newtown?.golf) return null;
    const D = this.cartDest ? this.cartDestXZ() : null;
    return {
      links: { x0: LINKS.x0, x1: LINKS.x1, z0: LINKS.z0, z1: LINKS.z1 },
      holes: HOLES.map((h) => ({ n: h.n, tee: h.tee, green: h.green, cup: h.cup })),
      hole: g.current.n,
      ball: { x: g.bp.x, z: g.bp.z },
      cart: { x: g.cart.position.x, z: g.cart.position.z },
      me: { x: this.pos.x, z: this.pos.z, yaw: this.yaw },
      dest: D,
      wind: g.wind,
      friends: this.friends.active ? [...this.friends.players.values()].map((p) => ({ x: p.root.position.x, z: p.root.position.z, name: p.name })).filter((p) => g.on(p.x, p.z)) : [],
    };
  }
  /** For the HUD and touch controls: are we on the course, addressing a ball, with what club / power. */
  get golfInfo() {
    if (this.mode !== "walk" || !this.golf.on(this.pos.x, this.pos.z)) return null;
    const g = this.golf, A = this.golfAddr;
    return {
      hole: g.current.n,
      par: g.current.par,
      stroke: g.strokes[g.hole],
      total: g.total,
      toPin: g.distToPin(),
      addressing: !!A,
      club: A ? CLUBS[A.club].label : CLUBS[g.suggestClub()].label,
      power: A?.power ?? 0,
      charging: !!A?.charging,
      state: g.state,
      card: HOLES.map((h, i) => ({ n: h.n, par: h.par, strokes: g.strokes[i] })),
      best: g.best,
      assist: this.golfAssist,
      /** Assist's power for this club and aim (where the meter's target mark goes). */
      ideal: A && this.golfAssist ? g.autoPower(A.aim, A.club) : null,
      toBall: Math.hypot(g.bp.x - this.pos.x, g.bp.z - this.pos.z),
      swinging: !!this.golfSwing,
      note: g.noteT > 0 ? g.note : "",
      wind: (() => {
        // Relative to the line to the pin: along > 0 helps (tailwind), cross > 0 blows left-to-right.
        const th = A ? A.aim : g.aimAtPin(), fx = Math.sin(th), fz = Math.cos(th);
        return { speed: g.windSpeed, along: g.wind.x * fx + g.wind.z * fz, cross: -g.wind.x * Math.cos(th) + g.wind.z * Math.sin(th) };
      })(),
      stats: g.stats,
      flyover: this.flyT >= 0,
    };
  }
  setGolfAssist(on: boolean) {
    this.golfAssist = on;
    try {
      localStorage.setItem("urbanpulse:golf-assist", on ? "on" : "off");
    } catch {
      /* storage unavailable */
    }
    this.hud.status = on ? "Assist on — the club and power are picked for you (Enter / 🎯 Auto shot)" : "Assist off — judge the power yourself";
    this.onChange?.();
  }
  /** Assist: address the ball if needed, then a full swing with the club and power for the pin. */
  golfAuto() {
    const g = this.golf;
    if (this.golfSwing || g.state === "flight" || g.state === "roll") return;
    if (!this.golfAddr) {
      if (g.state === "holed") g.nextHole();
      this.golfGoToBall();
      this.golfAddress();
    }
    const A = this.golfAddr;
    if (!A) return;
    if (!CLUBS[A.club].putt || g.distToPin() > 9) A.club = g.suggestClub();
    A.aim = g.aimForWind(A.club);
    // A touch of human error, so even assisted shots aren't all identical.
    const power = THREE.MathUtils.clamp(g.autoPower(A.aim, A.club) * (1 + (Math.random() - 0.5) * 0.08), 0.03, 1);
    this.golfStartSwing(A.aim, power, A.club, 0.7);
  }
  /** Bring the golf cart to where you are on the course. */
  golfCallCart() {
    const g = this.golf, L = this.loaners.find((l) => l.obj === g.cart);
    if (!L || this.obj === g.cart) return;
    const side = this.yaw + Math.PI / 2;
    const x = this.pos.x + Math.sin(side) * 2.6, z = this.pos.z + Math.cos(side) * 2.6;
    if (!g.on(x, z)) return;
    g.cart.position.set(x, 0.07, z);
    g.cart.rotation.set(0, this.yaw, 0);
    L.pos.copy(g.cart.position);
    L.yaw = this.yaw;
    this.hud.status = "🛺 Your golf cart is here — press E to drive it";
    this.onChange?.();
  }
  /** One tap: the cart comes to you, you get in, and it drives you to your ball. */
  golfRideCart() {
    const g = this.golf;
    if (this.mode === "car" && this.obj === g.cart) return this.golfCartToBall();
    if (this.mode !== "walk" || this.golfSwing) return;
    this.golfAddr = null;
    g.showAim(false);
    this.golfCallCart();
    const i = this.loaners.findIndex((l) => l.obj === g.cart);
    if (i < 0) return;
    this.takeCar({ loaner: i, label: "golf cart" });
    this.golfCartToBall();
  }
  /** In the cart: drive yourself to the ball (any steering or pedal takes back control). */
  golfCartToBall() {
    const g = this.golf;
    if (this.mode !== "car" || this.obj !== g.cart) return;
    if (g.state === "holed") g.nextHole();
    this.startCart({ label: "your ball", ball: true });
  }
  /**
   * Drive the cart somewhere you choose: one of the course spots (a tee, a green, the clubhouse,
   * the gate, the forest bridge) by id, or any point on the course (tap the minimap).
   * If you're on foot it comes to you first and you hop in.
   */
  golfCartTo(target: string | { x: number; z: number }) {
    const g = this.golf;
    if (target === "ball") return this.mode === "car" && this.obj === g.cart ? this.golfCartToBall() : this.golfRideCart();
    let D: { label: string; x: number; z: number } | null = null;
    if (typeof target === "string") {
      const s = g.spots().find((q) => q.id === target);
      if (s) D = { label: s.label, x: s.x, z: s.z };
    } else if (g.on(target.x, target.z)) D = { label: "your pin on the map", x: target.x, z: target.z };
    if (!D) return;
    if (!(this.mode === "car" && this.obj === g.cart)) {
      if (this.mode !== "walk" || this.golfSwing) return;
      this.golfAddr = null;
      g.showAim(false);
      if (!g.on(this.pos.x, this.pos.z)) {
        this.hud.status = "Walk onto the course to call the cart";
        return this.onChange?.();
      }
      this.golfCallCart();
      const i = this.loaners.findIndex((l) => l.obj === g.cart);
      if (i < 0) return;
      this.takeCar({ loaner: i, label: "golf cart" });
    }
    this.startCart({ ...D, ball: false });
  }
  /** Autopilot pace: relaxed, normal or fast. */
  setCartSpeed(s: "relaxed" | "normal" | "fast") {
    this.cartSpeed = s;
    this.hud.status = `🛺 Cart pace: ${s}`;
    this.onChange?.();
  }
  /** Cinematic cart camera: a slow orbiting, low-angle shot while the autopilot drives. */
  toggleCartCine() {
    this.cartCine = !this.cartCine;
    this.hud.status = this.cartCine ? "🎬 Cinematic cart camera on" : "🎬 Cinematic camera off";
    this.onChange?.();
  }
  cartSpeed: "relaxed" | "normal" | "fast" = "normal";
  cartCine = false;
  private cartDest: { label: string; x?: number; z?: number; ball: boolean } | null = null;
  private cartDestXZ() {
    const D = this.cartDest!;
    return D.ball ? { x: this.golf.bp.x, z: this.golf.bp.z } : { x: D.x!, z: D.z! };
  }
  /** Waypoints still to drive through (round the pond, bunkers and greens) before the destination. */
  private cartVia: { x: number; z: number }[] = [];
  private startCart(D: { label: string; x?: number; z?: number; ball: boolean }) {
    this.cartDest = D;
    const T = this.cartDestXZ();
    this.cartVia = this.golf.route(this.pos, T).slice(0, -1);
    this.cartAuto = true;
    this.cartAutoT = this.cartStuckT = 0;
    this.hud.status = `🛺 Driving you to ${D.label}… (steer or brake to take over)`;
    this.onChange?.();
  }
  private stopCart() {
    this.cartAuto = false;
    this.cartAutoT = this.cartStuckT = 0;
    this.golf.showRoute(null, null);
  }
  /** Cart autopilot: drive to just short of the ball, then hop out and line up the shot. */
  private cartAuto = false;
  private cartAutoT = 0;
  private cartStuckT = 0;
  private cartAutoStep(dt: number): { thr: number; st: number } | null {
    if (!this.cartAuto) return null;
    const g = this.golf;
    if (this.obj !== g.cart || this.mode !== "car" || !this.cartDest) return (this.stopCart(), null);
    const D = this.cartDest, T = this.cartDestXZ();
    // Through the waypoints first (round the hazards), then to the destination.
    while (this.cartVia.length && Math.hypot(this.cartVia[0].x - this.pos.x, this.cartVia[0].z - this.pos.z) < 3.2) this.cartVia.shift();
    const W = this.cartVia[0];
    const dT = Math.hypot(T.x - this.pos.x, T.z - this.pos.z);
    const dx = (W ?? T).x - this.pos.x, dz = (W ?? T).z - this.pos.z, d = W ? Math.max(dT, 20) : dT;
    this.cartAutoT += dt;
    this.cartStuckT = Math.abs(this.v) < 0.3 ? this.cartStuckT + dt : 0;
    g.showRoute(this.pos, T, this.cartVia);
    const near = D.ball ? 3.4 : 2.2;
    // There, or blocked by a tree / the fence, or taking too long: stop (and walk the rest to a ball).
    const arrived = d < near && Math.abs(this.v) < 0.4;
    const giveUp = this.cartAutoT > 60 || this.cartStuckT > 2.5;
    if (arrived || giveUp) {
      this.stopCart();
      this.v = 0;
      if (D.ball) {
        this.enterOrExit(false);
        if ((this.mode as RideMode) === "walk") this.golfPlay();
        else this.hud.status = "🛺 At your ball — press E to get out, then Q to play";
      } else this.hud.status = arrived ? `🛺 Arrived at ${D.label} — E to get out, or pick another stop` : `🛺 Stopped short of ${D.label} (blocked) — steer round, or pick it again`;
      this.cartDest = null;
      this.onChange?.();
      return { thr: 0, st: 0 };
    }
    if (d < near) {
      this.v *= Math.exp(-dt * 6);
      return { thr: 0, st: 0 };
    }
    const want = Math.atan2(dx, dz), err = wrap(want - this.yaw);
    const st = THREE.MathUtils.clamp(-err * 2.2, -1, 1);
    const thr = Math.abs(err) > 1.2 ? 0.35 : d < 9 ? (this.v > 2.5 ? -0.4 : 0.35) : 1;
    return { thr, st };
  }
  /** Walk straight over to your ball. */
  private golfGoToBall() {
    const g = this.golf;
    const d = Math.hypot(g.bp.x - this.pos.x, g.bp.z - this.pos.z);
    if (d < 1.5) return;
    this.pos.set(g.bp.x - 1.2, this.pos.y, g.bp.z - 1.2);
  }
  private golfStartSwing(aim: number, power: number, club: number, back: number) {
    this.golfSwing = { t: 0, back, aim, power, club, struck: false };
    this.golfAddr = null;
    this.golfCamT = 0;
    const a = this.ensureAvatar();
    if (back <= 0) {
      a.golfB = Math.max(0.25, power);
      a.trigger("golfhit");
    }
    this.hud.status = `${CLUBS[club].label} · ${Math.round(power * 100)}% power`;
    this.onChange?.();
  }
  /** The swing: (auto backswing), downswing, strike at impact, follow-through. Owns the frame while it runs. */
  private golfSwingStep(dt: number, a: Avatar) {
    const S = this.golfSwing!;
    const g = this.golf;
    const prev = S.t;
    S.t += dt;
    const top = Math.max(0.25, S.power);
    if (S.t < S.back) {
      const k = S.t / S.back;
      a.golfB = top * k * k * (3 - 2 * k);
      a.update(dt, "golfaddr", 0, 0);
    } else {
      if (prev < S.back || (S.back === 0 && prev === 0)) {
        a.golfB = top;
        if (S.back > 0) a.trigger("golfhit");
      }
      a.update(dt, "golfhit", 0, 0);
      if (!S.struck && S.t >= S.back + 0.14) {
        S.struck = true;
        g.hit(S.aim, S.power, S.club);
      }
    }
    a.root.position.copy(this.pos);
    a.root.rotation.set(0, this.yaw, 0);
    this.netState = "golfhit";
    if (S.t > S.back + 1.2) {
      this.golfSwing = null;
      if (this.golfClub) this.golfClub.visible = false;
    }
  }

  /** Q on the golf course: walk to your ball / address it / tee up the next hole. */
  golfPlay() {
    const g = this.golf;
    if (this.golfAddr) {
      this.golfAddr = null;
      g.showAim(false);
      this.hud.status = "Stepped away from the ball · Q to address it again";
      this.onChange?.();
      return;
    }
    if (g.state === "flight" || g.state === "roll") {
      this.hud.status = "Wait for the ball to stop…";
      return;
    }
    if (this.golfSwing) return;
    if (g.state === "holed") g.nextHole();
    this.golfGoToBall();
    this.golfAddress();
  }

  private golfAddress() {
    const g = this.golf;
    const aim = g.aimAtPin();
    this.golfAddr = { aim, club: g.suggestClub(), power: 0, dir: 1, charging: false, w: false, s: false };
    // Stand side-on, the ball just in front of the toes, the target on the left.
    const face = aim - Math.PI / 2;
    this.pos.set(g.bp.x - Math.sin(face) * 0.52, g.bp.y - 0.12, g.bp.z - Math.cos(face) * 0.52);
    const p = this.index!.probe(this.pos.x, this.pos.z, this.pos.y + 1);
    if (Number.isFinite(p.ground)) this.pos.y = p.ground;
    this.yaw = this.moveYaw = face;
    this.v = 0;
    this.emote = null;
    this.camYaw = aim;
    this.look.yaw = 0;
    this.look.pitch = Math.min(this.look.pitch, 0.1);
    this.look.dist = Math.min(Math.max(this.look.dist, 4.5), 9);
    // A club in his hands.
    if (!this.golfClub) {
      const club = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.95, 6), new THREE.MeshStandardMaterial({ color: "#c9ccd0", metalness: 0.9, roughness: 0.3 }));
      shaft.position.y = -0.5;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 0.05), new THREE.MeshStandardMaterial({ color: "#2b2d31", metalness: 0.7, roughness: 0.35 }));
      head.position.set(0.03, -0.98, 0);
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.22, 8), new THREE.MeshStandardMaterial({ color: "#1c1d20", roughness: 0.9 }));
      grip.position.y = -0.08;
      club.add(shaft, head, grip);
      this.golfClub = club;
    }
    this.ensureAvatar().attach("handR", this.golfClub);
    this.golfClub.visible = true;
    this.onChange?.();
  }

  /** Touch: hold the swing button to fill the power meter, let go to hit. */
  golfCharge(on: boolean) {
    this.golfTouch = on;
  }
  /** Change club (W / S, or the club button). */
  golfClubNext(step = 1) {
    if (!this.golfAddr) return;
    this.golfAddr.club = (this.golfAddr.club + step + CLUBS.length) % CLUBS.length;
    this.onChange?.();
  }

  /** Addressing the ball: aim, pick a club, fill the meter, swing. Returns true while it owns the frame. */
  private golfStep(dt: number, a: Avatar) {
    const A = this.golfAddr;
    if (!A) return false;
    const g = this.golf;
    const turn = THREE.MathUtils.clamp(this.key("d", "arrowright") - this.key("a", "arrowleft") + this.touch.steer, -1, 1);
    A.aim -= turn * dt * (CLUBS[A.club].putt ? 0.35 : 0.7);
    const w = this.keys.has("w") || this.keys.has("arrowup"), sk = this.keys.has("s") || this.keys.has("arrowdown");
    if (w && !A.w) this.golfClubNext(-1);
    if (sk && !A.s) this.golfClubNext(1);
    A.w = w;
    A.s = sk;
    const hold = this.keys.has(" ") || this.golfTouch;
    if (hold) {
      if (!A.charging) {
        A.charging = true;
        A.power = 0;
        A.dir = 1;
      }
      A.power += A.dir * dt / 1.15;
      if (A.power >= 1) (A.power = 1), (A.dir = -1);
      if (A.power <= 0) (A.power = 0), (A.dir = 1);
    } else if (A.charging) {
      // Swing! Down from wherever the backswing got to; the ball goes at impact.
      this.golfStartSwing(A.aim, Math.max(0.04, A.power), A.club, 0);
      return true;
    }
    // Stand at the ball and show where the shot goes.
    const face = A.aim - Math.PI / 2;
    this.pos.x = g.bp.x - Math.sin(face) * 0.52;
    this.pos.z = g.bp.z - Math.cos(face) * 0.52;
    this.yaw = this.moveYaw = face;
    this.camYaw += wrap(A.aim - this.camYaw) * Math.min(1, dt * 6);
    this.look.yaw *= Math.exp(-dt * 4);
    g.showAim(true, A.aim, A.charging ? Math.max(0.04, A.power) : 0.8, A.club);
    a.root.position.copy(this.pos);
    a.root.rotation.set(0, this.yaw, 0);
    // The backswing follows the meter: the fuller it is, the further you take the club back.
    a.golfB = A.charging ? Math.max(0.05, A.power) : 0;
    a.update(dt, "golfaddr", 0, 0);
    this.netState = "golfaddr";
    const meter = "▮".repeat(Math.round(A.power * 10)).padEnd(10, "▯");
    this.hud.status = `Hole ${g.current.n} · par ${g.current.par} · ${g.distToPin().toFixed(0)} m · stroke ${g.strokes[g.hole] + 1} · ${CLUBS[A.club].label} (W/S) · A/D aim · ${A.charging ? `${meter} ${Math.round(A.power * 100)}% — let go to swing` : this.golfAssist ? "hold Space to swing · Enter = auto shot" : "hold Space to swing"}`;
    return true;
  }

  /** Hole flyover: the camera glides from the tee down the fairway to the green, then hands back. */
  golfFlyover() {
    if (this.mode !== "walk" || !this.golf.on(this.pos.x, this.pos.z)) return;
    this.flyT = this.flyT >= 0 ? -1 : 0;
    if (this.flyT >= 0) this.hud.status = `👁 Hole ${this.golf.current.n} flyover — par ${this.golf.current.par}, ${this.golf.windSpeed < 0.5 ? "no wind" : `wind ${this.golf.windSpeed.toFixed(1)} m/s`}`;
    this.onChange?.();
  }
  /** Seconds into the flyover (-1 = not flying). */
  private flyT = -1;
  private cineA = 0;
  private flyStep(dt: number) {
    if (this.flyT < 0) return null;
    this.flyT += dt;
    const D = 7, u = Math.min(1, this.flyT / D), e = u * u * (3 - 2 * u);
    const h = this.golf.current;
    if (u >= 1 || this.mode !== "walk") {
      this.flyT = -1;
      this.onChange?.();
      return null;
    }
    const x = h.tee.x + (h.green.x - h.tee.x) * e, z = h.tee.z + (h.green.z - h.tee.z) * e;
    const dir = Math.atan2(h.green.x - h.tee.x, h.green.z - h.tee.z);
    return { pos: new THREE.Vector3(x - Math.sin(dir) * 14, 16 - e * 8, z - Math.cos(dir) * 14), look: new THREE.Vector3(x + Math.sin(dir) * 10, 0, z + Math.cos(dir) * 10) };
  }

  /** While the ball is in the air (and a moment after it stops) the camera watches it. */
  private golfFocus(dt: number) {
    const g = this.golf;
    if (this.mode !== "walk" || this.golfAddr || !this.golf.on(this.pos.x, this.pos.z)) return null;
    if (g.state === "flight" || g.state === "roll") this.golfCamT = 0;
    else this.golfCamT += dt;
    if (this.golfCamT > 2.2 || g.state === "holed" && this.golfCamT > 3) return null;
    return new THREE.Vector3(g.bp.x, g.bp.y - 1.2, g.bp.z);
  }

  /** Q on the basketball court: take a shot. */
  shoot() {
    if (this.mode !== "walk") return;
    if (this.golf.on(this.pos.x, this.pos.z)) return this.golfPlay();
    const msg = this.life.newtown.amenities.games.shoot(this.pos.x, this.pos.z);
    if (!msg) {
      this.hud.status = "Walk onto the basketball court to shoot";
      return;
    }
    this.actState = "shoot";
    this.actT = 0.8;
    this.avatar?.trigger("shoot");
    this.v = 0;
    this.hud.status = msg;
    this.onChange?.();
  }

  /** Emotes while on foot (press again to stop). */
  act(e: AvatarState) {
    if (this.mode !== "walk") return;
    if (this.carrying) return this.putDown();
    this.emote = this.emote === e ? null : e;
    this.onChange?.();
  }

  /**
   * Find what you could take over. On foot: anything within a few metres (more for moving
   * vehicles, so you can jump into one rolling past). In a vehicle: one driving alongside you at
   * about your speed, for a swap on the move.
   */
  private scanTakeovers() {
    const out: TakeTarget[] = [];
    const inVeh = this.mode === "car" || this.mode === "bike";
    const P = this.pos;
    const fwd = { x: Math.sin(this.yaw), z: Math.cos(this.yaw) };
    const consider = (t: TakeTarget, d: number) => {
      if (inVeh) {
        // Alongside: beside you rather than ahead, near your speed.
        const dx = t.x - P.x, dz = t.z - P.z, ahead = dx * fwd.x + dz * fwd.z;
        const side = Math.abs(dx * fwd.z - dz * fwd.x);
        if (Math.abs(ahead) > 3.5 || side > 5.2 || Math.abs(t.v - Math.abs(this.v)) > 6) return;
        t.swap = true;
        out.push({ ...t, x: t.x, z: t.z });
        (out[out.length - 1] as TakeTarget & { d?: number }).d = side + Math.abs(ahead) * 0.5;
        return;
      }
      const reach = t.v > 1.5 ? 6.5 : 3.6;
      if (d < reach) ((t as TakeTarget & { d?: number }).d = d), out.push(t);
    };
    if (!inVeh)
      this.loaners.forEach((l, i) => {
        consider({ loaner: i, label: l.label, prof: l.prof, x: l.pos.x, z: l.pos.z, v: 0, yaw: l.yaw }, Math.hypot(l.pos.x - P.x, l.pos.z - P.z) - l.prof.spec.half);
      });
    for (const c of this.traffic.cars) {
      if (c.unit || c.guest || Math.abs(c.y - P.y) > 2.5) continue; // (not the delivery riders' scooters)
      if (Math.abs(c.x - P.x) > 14 || Math.abs(c.z - P.z) > 14) continue;
      const prof = takeProfile(c.spec.type);
      consider({ car: c, label: prof.label, prof, x: c.x, z: c.z, v: Math.max(0, c.v), yaw: c.yaw }, Math.hypot(c.x - P.x, c.z - P.z) - c.hw * 0.6);
    }
    // Emergency units parked at a scene (beacons still going).
    if (!inVeh)
      for (const u of this.traffic.units) {
        const pk = u.object.userData.parked as { x: number; y: number; z: number; yaw: number } | undefined;
        if (!u.done || !pk || !u.object.visible) continue;
        const prof = takeProfile(u.kind);
        consider({ unit: u, label: prof.label, prof, x: pk.x, z: pk.z, v: 0, yaw: pk.yaw }, Math.hypot(pk.x - P.x, pk.z - P.z) - 1.2);
      }
    out.sort((p, q) => ((p as TakeTarget & { d: number }).d ?? 0) - ((q as TakeTarget & { d: number }).d ?? 0));
    // Keep the one you Tab-picked if it's still in reach.
    const N = this.nearTake;
    const keep = N ? out.findIndex((t) => (!!t.car && t.car === N.car) || (!!t.unit && t.unit === N.unit) || (t.loaner !== undefined && t.loaner === N.loaner)) : -1;
    this.takeList = out;
    this.takePick = keep >= 0 ? keep : 0;
    this.nearTake = out[this.takePick] ?? null;
    const m = this.marker;
    if (m.group.parent !== this.engine.scene) this.engine.scene.add(m.group);
    m.group.visible = !!this.nearTake;
    if (this.nearTake) {
      const t = this.nearTake, y = t.car ? t.car.y : P.y;
      const sc = Math.max(1, t.prof.spec.nose / 1.6);
      m.group.position.set(t.x, y, t.z);
      m.ring.scale.setScalar(sc);
      const ch = m.chev;
      ch.position.y = (t.prof.type === "bus" || t.prof.type === "fire" ? 4.1 : t.prof.type === "scooter" ? 2.4 : 2.9) + Math.sin(this.t * 4) * 0.18;
      ch.rotation.y = this.t * 2;
      m.mat.color.set(t.swap ? "#ffb02e" : "#5ad1ff");
    }
  }

  /** Tab: the next vehicle you could take over. */
  cycleTake() {
    if (this.takeList.length < 2) return;
    this.takePick = (this.takePick + 1) % this.takeList.length;
    this.nearTake = this.takeList[this.takePick];
    this.onChange?.();
  }

  /** L: beacons and siren on a police car, ambulance or fire engine. Traffic ahead pulls over. */
  toggleSiren() {
    if (!this.loaner?.prof.beacons) return;
    this.siren = !this.siren;
    this.hud.status = this.siren ? `🚨 Siren on — traffic ahead pulls over` : "Siren off";
    this.onChange?.();
  }

  /**
   * Take over a vehicle: one from traffic (it leaves the simulation and you keep its speed),
   * an emergency unit parked at a scene, or one you left parked. From inside a vehicle this is
   * a swap on the move: yours is left where it is and you're in the other one.
   */
  private takeCar(t: { car?: Car3; unit?: Unit3; loaner?: number; label: string; prof?: TakeProfile; swap?: boolean }) {
    let obj: THREE.Group, pos: THREE.Vector3, yaw: number, v = 0;
    let extra: Omit<Loaner, "obj" | "pos" | "yaw">;
    if (t.loaner !== undefined) {
      const l = this.loaners.splice(t.loaner, 1)[0];
      if (!l) return;
      ({ obj, pos, yaw } = l);
      extra = { label: l.label, keep: l.keep, prof: l.prof, paint: l.paint };
    } else if (t.car) {
      const c = t.car;
      const type = c.spec.type as TakeType;
      const prof = takeProfile(type);
      this.traffic.take(c);
      const paint = "#" + c.color.getHexString();
      obj = buildDrivable(type as Exclude<TakeType, "cart">, paint);
      pos = new THREE.Vector3(c.x, c.y, c.z);
      yaw = c.yaw;
      v = Math.max(0, c.v);
      extra = { label: prof.label, prof, paint };
      this.engine.scene.add(obj);
    } else if (t.unit) {
      const u = t.unit, pk = u.object.userData.parked as { x: number; y: number; z: number; yaw: number };
      const prof = takeProfile(u.kind);
      // The unit at the scene is now yours: hide the traffic copy.
      u.object.userData.parkedUntil = 0;
      u.object.visible = false;
      obj = buildDrivable(u.kind);
      pos = new THREE.Vector3(pk.x, pk.y, pk.z);
      yaw = pk.yaw;
      extra = { label: prof.label, prof };
      this.engine.scene.add(obj);
    } else return;
    // Swapping on the move: leave your vehicle where it is.
    const carry = this.mode === "car" || this.mode === "bike" ? this.v : v;
    if (this.mode === "car" || this.mode === "bike") this.parkCurrent();
    const prof = extra.prof;
    if (prof.cabin && !obj.getObjectByName("taken_cabin")) {
      const cabin = new THREE.Mesh(carCabin(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
      cabin.position.set(0, 0.1, 0.05);
      cabin.scale.x = 0.95;
      cabin.name = "taken_cabin";
      obj.add(cabin);
    }
    let wheel: THREE.Mesh | null = null;
    if (prof.wheel) {
      wheel = new THREE.Mesh(new THREE.TorusGeometry(prof.wheel.r, 0.022, 8, 28), new THREE.MeshStandardMaterial({ color: "#1d1e21", roughness: 0.6 }));
      wheel.position.set(...prof.wheel.pos);
      wheel.rotation.x = prof.wheel.rx;
      obj.add(wheel);
    }
    this.mode = "car";
    this.loaner = extra;
    this.obj = obj;
    this.spin = [];
    this.frontWheels = [];
    this.wheel = wheel;
    this.pos.copy(pos);
    this.yaw = yaw;
    this.v = t.swap ? carry : v;
    this.steer = this.pitch = this.roll = 0;
    this.emote = null;
    this.nearTake = null;
    this.takeList = [];
    this.marker.group.visible = false;
    this.siren = false;
    this.look.yaw = this.look.pitch = 0;
    this.seat();
    this.applyView();
    this.sound.start();
    const extras = prof.beacons ? " · L siren" : "";
    this.hud.status = `${prof.icon} You took over the ${extra.label}${this.v > 1 ? " on the move" : ""} — W to drive · E to get out${extras}`;
    this.onChange?.();
  }

  /** Leave the vehicle you're in parked where it is (for a swap on the move). */
  private parkCurrent() {
    const o = this.obj;
    if (!o || (this.mode !== "car" && this.mode !== "bike")) return;
    const a = this.avatar;
    if (a && a.root.parent === o) a.root.removeFromParent();
    if (this.mode === "car" && this.loaner) {
      o.remove(...o.children.filter((c) => (c as THREE.Mesh).geometry?.type === "TorusGeometry"));
      if (this.loaner.prof.beacons) flashBeacons(o, false, 0);
      this.loaners.push({ obj: o, pos: this.pos.clone(), yaw: this.yaw, ...this.loaner });
      const drop = this.loaners.findIndex((l) => !l.keep);
      if (this.loaners.length > 6 && drop >= 0) this.engine.scene.remove(this.loaners.splice(drop, 1)[0].obj);
      this.loaner = null;
    } else this.garage.set(this.mode, { obj: o, pos: this.pos.clone(), yaw: this.yaw, spin: this.spin, front: this.frontWheels });
    this.sound.siren(false);
    this.siren = false;
    this.obj = null;
    this.wheel = null;
  }

  /* ------------------------------------------------------------ riding */

  /** Swing up into the saddle. */
  private mount(h: Horse) {
    this.leaveSeat();
    this.emote = null;
    this.mode = "horse";
    this.horse = h;
    h.ridden = true;
    this.obj = h.root;
    this.engine.scene.add(h.root); // keep its world transform (the meadow group sits at the origin)
    this.pos.copy(h.root.position);
    this.yaw = h.root.rotation.y;
    this.horsePace = 0;
    this.v = 0;
    this.marker.group.visible = false;
    const a = this.avatar;
    if (a) {
      h.seat.add(a.root);
      // Pelvis on the seat of the saddle.
      a.root.position.set(0, -0.92, -0.14);
      a.root.rotation.set(0, 0, 0);
      a.hold("ride");
      a.headVisible = this.view !== "cockpit";
    }
    // Riding is shown in third person: you see yourself in the saddle (C / V for cinematic or first person).
    this.viewBeforeHorse = this.view;
    this.view = "chase";
    this.horseZoom = 1;
    this.camPos.copy(h.root.position).add(new THREE.Vector3(-Math.sin(this.yaw) * 6, 2.6, -Math.cos(this.yaw) * 6));
    this.look.yaw = this.look.pitch = 0;
    this.applyView();
    this.hud.status = `🐴 On ${h.name} — W/S to change pace (walk, trot, canter), Shift to gallop, A/D to steer, Space to jump (or rear when standing), E to get off`;
    // Sounds: every hoof that lands, a breath each stride at speed, the landing after a jump.
    const S = this.horseSound;
    S.muted = this.sound.muted;
    S.start();
    S.snort();
    h.onStep = (front, hard) => S.hoof(this.horseGround(), hard, front);
    h.onStride = () => S.breath(Math.min(1, Math.abs(h.speed) / 13));
    h.onLand = () => {
      S.land(this.horseGround());
      this.bumpT = Math.max(this.bumpT, 0.22);
    };
    this.onChange?.();
  }

  private dismount() {
    const h = this.horse;
    if (!h) return;
    if (Math.abs(h.speed) > 2.8) {
      this.hud.status = "Slow to a walk to get off";
      return this.onChange?.();
    }
    const yaw = this.yaw;
    const side = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw)).multiplyScalar(1.1);
    const out = h.root.position.clone().add(side);
    const idx = this.index!;
    const w = idx.walk(out.x, out.z, out.y + 1);
    this.horseSound.snort();
    this.removeObj();
    this.mode = "walk";
    this.pos.set(out.x, Number.isFinite(w.floor) ? w.floor : out.y, out.z);
    this.v = 0;
    this.vy = 0;
    this.yaw = yaw;
    this.view = this.viewBeforeHorse === "window" || this.viewBeforeHorse === "aisle" ? "chase" : this.viewBeforeHorse;
    this.placeWalker();
    this.applyView();
    this.hud.status = `Off ${h.name} — E to ride again`;
    this.onChange?.();
  }

  /**
   * The first traffic vehicle (car, bus, scooter, emergency unit) whose body would overlap a
   * rectangle at (x, z) facing yaw, with half-length L and half-width W.
   */
  private trafficHit(x: number, z: number, yaw: number, L: number, W: number) {
    for (const c of this.traffic.cars) {
      if (Math.abs(c.x - x) > 12 || Math.abs(c.z - z) > 12) continue;
      if (rectsOverlap(x, z, yaw, L, W, c.x, c.z, c.yaw, c.len / 2, c.hw)) return c;
    }
    return null;
  }

  /**
   * How many points round a vehicle's outline (front corners and centre, both sides, rear corners
   * and centre) are in a building, a wall or over a drop — not just the nose, so the sides and the
   * tail can't swing into a building when you turn or reverse.
   */
  private wallPoints(x: number, z: number, yaw: number, front: number, rear: number, half: number) {
    const idx = this.index!, fx = Math.sin(yaw), fz = Math.cos(yaw), sx = Math.cos(yaw), sz = -Math.sin(yaw);
    let n = 0;
    for (const [a, b] of [[front, -half], [front, 0], [front, half], [0, -half], [0, half], [-rear, -half], [-rear, 0], [-rear, half]]) {
      const pn = idx.probe(x + fx * a + sx * b, z + fz * a + sz * b, this.pos.y + 1.0);
      if ((pn.solid > this.pos.y + 1.6 && pn.solid - Math.max(pn.ground, -50) > 1.2) || !Number.isFinite(pn.ground) || pn.ground < this.pos.y - 4) n++;
    }
    return n;
  }

  /** The same for a horse: points round its body tested the way a walker is (walls, rails, steps too high, deep water). */
  private horsePoints(x: number, z: number, yaw: number, air: number) {
    const idx = this.index!, fx = Math.sin(yaw), fz = Math.cos(yaw), sx = Math.cos(yaw), sz = -Math.sin(yaw);
    let n = 0;
    for (const [a, b] of [[1.3, 0], [1.1, -0.33], [1.1, 0.33], [0, -0.42], [0, 0.42], [-1.0, -0.32], [-1.0, 0.32], [-1.2, 0]]) {
      const px = x + fx * a + sx * b, pz = z + fz * a + sz * b;
      let bad: boolean;
      if (air > 0) {
        const w = idx.walk(px, pz, this.pos.y + air, 0.25, 0.6);
        bad = !Number.isFinite(w.floor) || w.inside || w.bump || (Number.isFinite(w.water) && w.water > w.floor + 0.6);
      } else {
        const w = idx.walk(px, pz, this.pos.y + 0.3, 0.7, 2.6);
        bad = !Number.isFinite(w.floor) || w.inside || w.bump || w.floor > this.pos.y + 0.7 || (Number.isFinite(w.water) && w.water > w.floor + 0.6);
      }
      if (bad) n++;
    }
    return n;
  }

  /** What the rider asks for, the horse does: pace, steering, the ground, rearing. */
  private rideHorse(dt: number) {
    const h = this.horse!;
    const idx = this.index!;
    const k = this.keys;
    const fwd = k.has("w") || k.has("arrowup") || this.touch.throttle > 0.3;
    const back = k.has("s") || k.has("arrowdown") || this.touch.throttle < -0.3;
    const gallop = k.has("shift");
    // W steps up through the paces (and holds the pace once set); S steps down, then backs up.
    const top = gallop ? 13 : 7.2;
    if (fwd) this.horsePace = Math.min(top, Math.max(this.horsePace, 0) + dt * (this.horsePace < 1.6 ? 3 : 2.2));
    else if (gallop && this.horsePace > 7.2) this.horsePace = Math.max(7.2, this.horsePace);
    else if (!gallop && this.horsePace > 7.2) this.horsePace = Math.max(7.2, this.horsePace - dt * 4);
    if (back) this.horsePace = Math.max(-0.9, this.horsePace - dt * (this.horsePace > 0 ? 4 : 0.8));
    // Steering: tighter at a walk than at a gallop.
    const steer = (k.has("a") || k.has("arrowleft") || this.touch.steer < -0.3 ? 1 : 0) - (k.has("d") || k.has("arrowright") || this.touch.steer > 0.3 ? 1 : 0);
    const v = h.speed;
    const rate = steer * (Math.abs(v) < 0.3 ? 1.3 : 1.15 - Math.min(0.75, Math.abs(v) * 0.06));
    const yaw0 = this.yaw;
    if (!h.rearing) this.yaw += rate * dt * (v < -0.1 ? -1 : 1);
    if (this.horseRear) {
      this.horseRear = false;
      if (Math.abs(v) < 3) this.horsePace = 0;
    }
    // Jump: committed once asked for — the horse keeps its pace and clears anything lower
    // than the top of its jump (the arena's show jumps, a hay bale, a low rail).
    let jumpReq = false;
    if (this.horseJumpReq) {
      this.horseJumpReq = false;
      if (h.jumping || h.rearing) {
        /* already busy */
      } else if (v < 2.4) this.hud.status = `Pick up a trot first — ${h.name} needs some pace to jump`;
      else {
        jumpReq = true;
        if (this.horsePace < v) this.horsePace = v;
        this.horseSound.takeoff(this.horseGround());
      }
    }
    const jumping = h.jumping || jumpReq;
    // Ground and obstacles: look a horse-length ahead.
    const nose = this.pos.clone().add(new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(Math.sign(v || 1) * (Math.sign(v || 1) > 0 ? 1.5 : 1.2)));
    let blocked: boolean;
    if (jumping) {
      // In the air, only something taller than the jump (or a wall, or water) stops us.
      const top = this.pos.y + Math.max(0.9, Math.min(1.4, 0.55 + Math.abs(v) * 0.065));
      const air = idx.walk(nose.x, nose.z, top, 0.25, 0.6);
      blocked = !Number.isFinite(air.floor) || air.inside || air.bump || (Number.isFinite(air.water) && air.water > air.floor + 0.6);
    } else {
      const ahead = idx.walk(nose.x, nose.z, this.pos.y + 0.3, 0.7, 2.6);
      blocked = !Number.isFinite(ahead.floor) || ahead.inside || ahead.bump || ahead.floor > this.pos.y + 0.7 || (Number.isFinite(ahead.water) && ahead.water > ahead.floor + 0.6);
    }
    let cmd = this.horsePace;
    if (blocked && Math.sign(cmd) === Math.sign(v || cmd)) {
      cmd = 0;
      if (Math.abs(v) > 3) {
        this.horsePace = 0;
        this.hud.status = `${h.name} pulls up — there's something in the way`;
      }
    }
    if (this.horseRearReq && !h.rearing) this.horseSound.whinny();
    h.update(dt, { speed: cmd, turn: h.jumping ? rate * 0.3 : rate, rear: this.horseRearReq, jump: jumpReq });
    this.horseRearReq = false;
    // Move with the horse's actual speed — but only where its whole body fits: no walking into a
    // wall, through a building corner or a car. In small steps, so nothing thin is skipped over.
    {
      const air = h.jumping ? Math.max(0.9, Math.min(1.4, 0.55 + Math.abs(h.speed) * 0.065)) : 0;
      const nowWalls = this.horsePoints(this.pos.x, this.pos.z, yaw0, air);
      const nowCar = this.trafficHit(this.pos.x, this.pos.z, yaw0, 1.25, 0.45);
      const dist = h.speed * dt, n = Math.max(1, Math.ceil(Math.abs(dist) / 0.3));
      let x = this.pos.x, z = this.pos.z, yw = yaw0, hit = false;
      for (let i = 1; i <= n; i++) {
        const ny = yaw0 + ((this.yaw - yaw0) * i) / n;
        const nx = x + Math.sin(ny) * (dist / n), nz = z + Math.cos(ny) * (dist / n);
        const w = this.horsePoints(nx, nz, ny, air);
        const car = this.trafficHit(nx, nz, ny, 1.25, 0.45);
        // Already touching something (spawned against a wall)? Ease out at a walk, never deeper.
        const wallOk = w === 0 || w < nowWalls || (w === nowWalls && Math.abs(h.speed) < 2);
        const carOk = !car || (car === nowCar && Math.hypot(car.x - nx, car.z - nz) > Math.hypot(car.x - x, car.z - z));
        if (wallOk && carOk) {
          x = nx;
          z = nz;
          yw = ny;
          continue;
        }
        // Blocked: keep the turn if the body still fits turned on the spot, then stop.
        if (this.horsePoints(x, z, ny, air) <= nowWalls && !this.trafficHit(x, z, ny, 1.25, 0.45)) yw = ny;
        hit = true;
        break;
      }
      this.pos.x = x;
      this.pos.z = z;
      this.yaw = yw;
      if (hit && Math.abs(h.speed) > 0.2) {
        if (Math.abs(h.speed) > 4) this.bumpT = Math.max(this.bumpT, 0.2);
        h.speed = 0;
        this.horsePace = 0;
        if (!this.hud.status.includes("pulls up")) this.hud.status = `${h.name} pulls up — there's something in the way`;
      }
    }
    // Over a jump, the ground is what's under the hooves — not the top of the poles we're clearing.
    const here = h.jumping ? idx.walk(this.pos.x, this.pos.z, this.pos.y, 0.15, 0.3) : idx.walk(this.pos.x, this.pos.z, this.pos.y + 0.5, 0.7, 2.6);
    if (Number.isFinite(here.floor)) this.pos.y += (here.floor - this.pos.y) * Math.min(1, dt * 10);
    h.root.position.copy(this.pos);
    h.root.position.y += h.jumpLift;
    h.root.rotation.set(0, this.yaw, 0);
    this.horseSound.tick(h.speed);
    // Rider: posture follows the pace (upright at the walk, forward in a gallop), hands on the reins.
    const a = this.avatar;
    if (a) {
      // Over a jump the rider folds forward (two-point seat), as at a gallop.
      a.update(dt, "ride", h.jumping ? Math.max(13, Math.abs(h.speed)) : Math.abs(h.speed), rate);
      a.root.updateMatrixWorld(true);
      const hl = a.joint("handL"), hr = a.joint("handR");
      if (hl && hr) h.hands = hl.getWorldPosition(new THREE.Vector3()).add(hr.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5);
    }
    this.v = h.speed;
    this.hud.speed = Math.abs(h.speed) * 3.6;
    this.hud.gear = h.rearing ? "REAR" : h.jumping ? "JUMP" : h.gait.toUpperCase();
    this.traffic.player = { x: this.pos.x, z: this.pos.z, r: 1.4, v: Math.max(0, h.speed), yaw: this.yaw };
    this.nameClock -= dt;
    if (this.nameClock <= 0) {
      this.nameClock = 0.5;
      if ((!this.hud.status.includes("pulls up") && !this.hud.status.includes("Pick up")) || Math.random() < 0.1) this.hud.status = `🐴 ${h.name} · ${h.rearing ? "rearing!" : h.jumping ? "jumping!" : h.gait === "stand" ? "standing" : h.gait}${this.life.newtown.meadow.on(this.pos.x, this.pos.z) ? " · Waris Riding Meadow" : ""} · E to get off`;
    }
  }
  private horseRearReq = false;
  /** Space on horseback: rear up. */
  rear() {
    if (this.mode !== "horse") return;
    this.horseRearReq = true;
    this.horseRear = true;
  }
  /** J (or Space at a trot or faster): jump. */
  jump() {
    if (this.mode !== "horse") return;
    this.horseJumpReq = true;
  }
  /** What the hooves are on, for the sound: the arena's sand, the meadow's turf, or paving. */
  private horseGround(): Ground {
    const { x, z } = this.pos, A = MEADOW.arena;
    if (Math.abs(x - A.x) < A.w / 2 && Math.abs(z - A.z) < A.d / 2) return "sand";
    if (this.life.newtown.meadow.on(x, z)) {
      // The bridle path runs 7 m in from the fence.
      const dx = Math.min(x - MEADOW.x0, MEADOW.x1 - x), dz = Math.min(z - MEADOW.z0, MEADOW.z1 - z);
      return Math.abs(Math.min(dx, dz) - 7) < 1.7 ? "dirt" : "grass";
    }
    return "hard";
  }
  /** Riding info for the UI. */
  get horseInfo() {
    const h = this.horse;
    if (this.mode !== "horse" || !h) return null;
    return { name: h.name, gait: h.rearing ? "rear" : h.jumping ? "jump" : h.gait, kmh: Math.round(Math.abs(h.speed) * 3.6), canJump: Math.abs(h.speed) > 2.4 && !h.jumping && !h.rearing };
  }
  /** The horse you could mount right now (on foot). */
  get horseNear() {
    return this.mode === "walk" && this.nearHorse ? this.nearHorse.name : null;
  }
  /** Step the pace up or down (UI buttons). */
  horseStep(dir: 1 | -1) {
    if (this.mode !== "horse") return;
    const paces = [-0.9, 0, 1.6, 4, 7.2, 12.5];
    const i = paces.findIndex((p) => p >= this.horsePace - 0.05);
    this.horsePace = paces[THREE.MathUtils.clamp((i < 0 ? paces.length - 1 : i) + dir, 0, paces.length - 1)];
    this.onChange?.();
  }

  /** Take over the highlighted vehicle (on foot, or alongside it in yours). */
  takeOver() {
    if (this.nearTake && (this.mode === "walk" || this.nearTake.swap)) this.takeCar(this.nearTake);
  }

  /** E: get in (or take over) on foot; in a vehicle, swap to one alongside or get out. `swap: false` always gets out. */
  enterOrExit(swap = true) {
    if (this.mode === "horse") return this.dismount();
    if (this.mode === "walk") {
      if (this.nearHorse) return this.mount(this.nearHorse);
      if (this.nearSpot) return this.nearSpot.act();
      if (!this.nearby && this.nearTake) return this.takeCar(this.nearTake);
      if (!this.nearby) return;
      const g = this.garage.get(this.nearby)!;
      this.garage.delete(this.nearby);
      this.mode = this.nearby;
      this.obj = g.obj;
      this.spin = g.spin;
      this.frontWheels = g.front;
      this.wheel = this.mode === "car" ? (this.obj.children.find((o) => (o as THREE.Mesh).geometry instanceof THREE.TorusGeometry) ?? null) : null;
      this.pos.copy(g.pos);
      this.yaw = g.yaw;
      this.v = 0;
      this.steer = 0;
      this.pitch = 0;
      this.roll = 0;
      this.emote = null;
      this.seat();
      this.sound.start();
      this.hud.status = this.mode === "car" ? `In your ${this.carModel.label.toLowerCase()} — W to drive · E to get out` : "On the bike — W to ride · E to get off";
      this.onChange?.();
    } else if (this.mode === "car" || this.mode === "bike") {
      if (swap && this.nearTake?.swap) return this.takeCar(this.nearTake);
      if (Math.abs(this.v) > 4) {
        this.hud.status = "Slow down to get out";
        return;
      }
      const kind = this.mode;
      const exitSide = this.loaner?.prof.exit ?? 1.7;
      if (kind === "car" && this.loaner) {
        // Leave the borrowed car parked here; you can get back in later.
        // Take the steering wheel we fitted back out (it's added again next time).
        const o = this.obj!;
        o.remove(...o.children.filter((c) => (c as THREE.Mesh).geometry?.type === "TorusGeometry"));
        if (this.loaner.prof.beacons) flashBeacons(o, false, 0);
        this.sound.siren(false);
        this.siren = false;
        this.loaners.push({ obj: o, pos: this.pos.clone(), yaw: this.yaw, ...this.loaner });
        const drop = this.loaners.findIndex((l) => !l.keep);
        if (this.loaners.length > 6 && drop >= 0) this.engine.scene.remove(this.loaners.splice(drop, 1)[0].obj);
        this.loaner = null;
      } else this.garage.set(kind, { obj: this.obj!, pos: this.pos.clone(), yaw: this.yaw, spin: this.spin, front: this.frontWheels });
      const a = this.ensureAvatar();
      a.root.removeFromParent();
      // Step out on the driver's side (the right, for the car).
      const side = kind === "car" ? -exitSide : -1.1;
      this.pos.set(this.pos.x + Math.cos(this.yaw) * side, this.pos.y, this.pos.z - Math.sin(this.yaw) * side);
      this.obj = null;
      this.wheel = null;
      this.mode = "walk";
      this.v = 0;
      this.traffic.player = null;
      this.sound.stop();
      this.placeWalker();
      this.view = "chase";
      this.applyView();
      this.onChange?.();
    }
  }

  /** Waris Palace (for its services panel). */
  get home() {
    return this.life.newtown.home;
  }

  /** Walk mode: jump to a place — home (the palace hall) or the museum (its lobby). */
  goTo(where: "home" | "museum" | "museumWest" | "dino" | "treasury" | "living" | "kitchen" | "security" | "upstairs" | "bedroom" | "gym" | "golf" | "golfCart" | "library" | "libraryRotunda" | "libraryStacks" | "police" | "meadow" | "stable" | "arena" | "gamezone" | "readingRoom") {
    if (this.mode !== "walk") this.start("walk");
    const R = this.life.newtown.meadow.spots;
    const s = this.home.spots();
    const M = MUSEUM;
    const L = this.life.newtown.library.spots;
    const P = this.life.newtown.policeRect;
    const at = {
      home: { ...s.door, label: "Home · Waris Palace — drag to look round, scroll / pinch to zoom" },
      museum: { x: M.cx, z: M.lobbyZ, yaw: Math.PI, label: "New Town Museum · lobby — Ancient Worlds ahead, Dinosaur Hall beyond" },
      museumWest: { x: M.westX, z: M.westZ, yaw: Math.PI / 2, label: "Museum west gate — walk in through the open doors" },
      dino: { x: M.cx + 5.2, z: M.dinoZ, yaw: -Math.PI / 2 + 0.3, label: "Dinosaur Hall · Tyrannosaurus rex" },
      living: { ...s.living, label: "Home · living room (Kabir's on the sofa)" },
      kitchen: { ...s.kitchen, label: "Home · kitchen (Chef Raju's cooking)" },
      security: { ...s.security, label: "Home · security room — the CCTV wall is live" },
      upstairs: { ...s.upstairs, label: "Home · first floor landing — bedroom, bathroom, study, gym" },
      bedroom: { ...s.bedroom, label: "Home · master bedroom" },
      gym: { ...s.gym, label: "Home · home gym" },
      golf: { x: HOLES[0].tee.x + 2.5, z: HOLES[0].tee.z + 2.5, yaw: Math.PI * 1.25, label: "⛳ Waris Golf Links · hole 1 tee — press Q to play" },
      golfCart: { x: this.golf.cartHome.x - 2.2, z: this.golf.cartHome.z, yaw: Math.PI / 2, label: "The golf cart — press E to drive it" },
      treasury: { x: M.cx + 3, z: -76.5, yaw: -Math.PI / 2 - 0.4, label: "Royal Treasury — the Star of New Town and the crown jewels" },
      library: { ...L.steps, label: "Grand Library · walk up the steps and in through the great doors" },
      libraryRotunda: { ...L.rotunda, y: 1.2, label: "Grand Library · the Rotunda Reading Room under the dome" },
      libraryStacks: { ...L.stacks, y: 1.2, label: "Grand Library · West Stacks — history, literature, the arts" },
      meadow: { ...R.meadow, label: "🐴 Waris Riding Meadow — walk up to a horse and press E to ride" },
      gamezone: { ...this.life.newtown.arcade.spots.door, label: "🎮 Waris Game Zone — racing cabinets and chess tables inside; sit at one and press E" },
      readingRoom: { ...this.life.newtown.library.spots.desks, label: "📖 The reading desks — sit at a free chair and press E to read" },
      stable: { ...R.stable, label: "🐴 The stable — Toofan and Rani are tied up at the rail · E to ride" },
      arena: { ...R.arena, label: "🐴 The riding arena — sand, rails and two jumps" },
      police: { x: P.x0 - 3, z: (P.z0 + P.z1) / 2, yaw: Math.PI / 2, label: "New Town Police Station · walk in through the glass doors" },
    }[where] as { x: number; z: number; yaw: number; y?: number; label: string };
    const idx = this.index!;
    this.pos.set(at.x, 0, at.z);
    const w = idx.walk(at.x, at.z, (at.y ?? 0.65) + 0.55);
    this.pos.y = Number.isFinite(w.floor) ? w.floor : 0.3;
    this.yaw = this.moveYaw = at.yaw;
    this.v = this.vy = 0;
    this.emote = null;
    this.placeWalker();
    this.camPos.copy(this.pos).addScaledVector(this.forward(), -5).addScaledVector(UP, 2.5);
    if (this.pet?.root.parent) this.pet.place(this.pos.x + Math.cos(this.yaw) * 0.95, this.pos.y, this.pos.z - Math.sin(this.yaw) * 0.95, this.yaw);
    if (where === "home") this.frontView();
    this.zone = "";
    this.hud.status = at.label;
    this.gymKit(where === "gym");
    if (where === "gym") this.hud.status = "🏋️ Home gym — gym kit on, shaker in hand, earbuds in. Walk up to a station and press E (push-ups, bench, muscle-ups, squats, curls).";
    this.onChange?.();
  }

  /** At home: sit and watch TV, take a shower, read the newspaper, sleep, or open the wardrobe. */
  private homeSeat: (Home["actSpots"][string] & { kind: string }) | null = null;

  /* ------------------------------------------- reading, the game zone, overlays */

  /** A full-screen activity on top of the city: reading a book, chess, or Pulse GP. */
  overlay: null | "book" | "chess" | "racing" = null;
  /** Where the overlay was opened: a seat in the world, or your phone. */
  overlayFrom: "seat" | "phone" | "stand" | null = null;
  /** Something you can do here with E (sit and read, browse the shelves, play a game). */
  private nearSpot: { label: string; act: () => void } | null = null;
  openOverlay(kind: "book" | "chess" | "racing", from: "seat" | "phone" | "stand" = "phone") {
    this.overlay = kind;
    this.overlayFrom = from;
    this.keys.clear();
    // The city pauses behind the overlay (and stops drawing), so the game runs smoothly; the
    // music dips under it.
    this.engine.suspended = true;
    getMusic()?.duck(true);
    this.horseSound.tick(0);
    if (from === "phone" && this.avatar) this.avatar.arms = "phone";
    this.onChange?.();
  }
  closeOverlay() {
    const was = this.overlayFrom;
    this.overlay = null;
    this.overlayFrom = null;
    this.engine.suspended = false;
    getMusic()?.duck(false);
    if (was === "seat") this.leaveSeat();
    if (was === "stand" && this.emote === "readstand") this.emote = null;
    if (this.avatar) {
      this.avatar.prop("book", false);
      if (was === "phone" && !this.phoneOpen) this.avatar.arms = null;
    }
    this.onChange?.();
  }
  /** Sit at a spot (reading chair, racing seat, chess stool) facing `yaw`, then open the activity. */
  private sitAt(x: number, y: number, z: number, yaw: number, state: AvatarState, kind: string, label: string, overlay: "book" | "chess" | "racing") {
    this.leaveSeat();
    const back = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(0.9);
    this.pos.set(x + back.x, y, z + back.z);
    this.v = this.vy = 0;
    this.emote = null;
    this.yaw = this.moveYaw = yaw;
    this.homeSeat = { x, y, z, yaw, state, stand: { x: x + back.x, z: z + back.z }, label, kind };
    if (overlay === "book") this.ensureAvatar().prop("book", true);
    // Camera: over the shoulder, close.
    this.camYaw = yaw;
    this.look.yaw = 0.6;
    this.look.pitch = -0.2;
    this.look.dist = 2.6;
    this.hud.status = `${label} — close the ${overlay === "book" ? "book" : "game"} to get up`;
    this.openOverlay(overlay, "seat");
  }
  /** Things to do with E where you're standing (the library and the Game Zone). */
  private scanSpots() {
    this.nearSpot = null;
    const nt = this.life?.newtown;
    if (!nt) return;
    const P = this.pos;
    // The home gym: walk up to the kit.
    if (this.home && P.y > 4) {
      for (const [k, sp] of Object.entries(this.home.actSpots)) {
        if (!isWorkout(k) || Math.abs(sp.y - P.y) > 1.2) continue;
        const near = Math.hypot(sp.stand.x - P.x, sp.stand.z - P.z) < 1.1 || Math.hypot(sp.x - P.x, sp.z - P.z) < 1.1;
        if (near) {
          this.nearSpot = { label: `💪 E: ${WORKOUT_NAME[k]}`, act: () => this.homeAction(k) };
          return;
        }
      }
    }
    const L = nt.library;
    if (L && Math.abs(P.y - 1.2) < 0.8 && P.x > 190 && P.x < 290 && P.z < -212 && P.z > -300) {
      let best: (typeof L.seats)[number] | null = null, bd = 1.3;
      for (const st of L.seats) {
        if (st.taken) continue;
        const d = Math.hypot(st.x - P.x, st.z - P.z);
        if (d < bd) (bd = d), (best = st);
      }
      if (best) {
        const st = best;
        this.nearSpot = { label: "📖 E to sit and read", act: () => this.sitAt(st.x, st.y, st.z, st.yaw, "readbook", "readbook", "Reading at the Grand Library", "book") };
        return;
      }
      for (const sh of L.shelves)
        if (Math.abs(sh.x - P.x) < 1.4 && Math.abs(sh.z - P.z) < 5.5) {
          this.nearSpot = {
            label: "📚 E to browse the shelves",
            act: () => {
              this.ensureAvatar().prop("book", true);
              this.emote = "readstand";
              this.openOverlay("book", "stand");
            },
          };
          return;
        }
    }
    const G = nt.arcade;
    if (G && G.on(P.x, P.z)) {
      const st = G.stationNear(P.x, P.z, 1.5);
      if (st) this.nearSpot = { label: st.kind === "racing" ? "🏎️ E to play Pulse GP" : "♟️ E to play chess", act: () => this.sitAt(st.x, st.y - 0.0, st.z, st.yaw, st.kind === "racing" ? "racing" : "chess", st.kind, st.kind === "racing" ? "In the racing seat" : "At the chess table", st.kind === "racing" ? "racing" : "chess") };
    }
  }

  /* ---------------------------------------------------------------- phone */

  /** Your phone is out (in your hand, the phone UI open). */
  phoneOpen = false;
  /** On a call with… (name), and since when. */
  call: { name: string; since: number } | null = null;
  torchOn = false;
  /** Your PulseEats orders. */
  get orders() {
    return this.life?.deliveries?.orders ?? [];
  }
  togglePhone(on = !this.phoneOpen) {
    if (this.mode !== "walk" && this.mode !== "horse") on = false;
    this.phoneOpen = on;
    const a = this.avatar;
    if (a) {
      a.prop("phone", on);
      a.arms = on ? (this.call ? "call" : "phone") : null;
      if (!on) a.setTorch(false);
    }
    if (!on) {
      this.call = null;
      this.torchOn = false;
      if (this.portrait && this.selfieCam) this.setPortrait(null);
      this.selfieCam = false;
    }
    this.onChange?.();
  }
  /** Phone screen colour (follows the app). */
  phoneGlow(color: string) {
    this.avatar?.phoneScreen?.color.set(color);
  }
  startCall(name: string) {
    this.call = { name, since: Date.now() };
    getMusic()?.duck(true, "call");
    if (this.avatar) this.avatar.arms = "call";
    // A friend online gets a ring in the chat.
    if ([...this.friends.players.values()].some((p) => p.name === name)) this.friends.say(`📞 calling ${name}…`);
    this.onChange?.();
  }
  endCall() {
    this.call = null;
    getMusic()?.duck(false, "call");
    if (this.avatar && this.phoneOpen) this.avatar.arms = "phone";
    this.onChange?.();
  }
  setTorch(on: boolean) {
    this.torchOn = on;
    this.avatar?.setTorch(on);
    this.onChange?.();
  }
  /** Selfie camera: the phone's front camera (a close portrait), and the selfie pose. */
  selfieCam = false;
  setSelfie(on: boolean) {
    this.selfieCam = on;
    if (on) {
      this.emote = "selfie";
      this.setPortrait("close");
      this.portraitOrbit = 0;
      this.portraitPitch = 0.12;
    } else {
      if (this.emote === "selfie") this.emote = null;
      this.setPortrait(null);
    }
    this.onChange?.();
  }
  /** Film a Pulsegram clip of what the camera sees (up to 15 s); stop early with stopClip. */
  startClip() {
    clipRecorder.start(this.engine);
    this.onChange?.();
  }
  stopClip() {
    clipRecorder.stop();
    this.onChange?.();
  }
  /** Take a picture of what the camera sees now (a selfie, or the view): a small JPEG data URL. */
  snap(done: (url: string) => void) {
    this.engine.capture((c) => {
      const W = 540, H = 720;
      const out = document.createElement("canvas");
      out.width = W;
      out.height = H;
      const g = out.getContext("2d");
      if (!g) return;
      // Centre crop to 3:4.
      const r = Math.min(c.width / W, c.height / H);
      const sw = W * r, sh = H * r;
      g.drawImage(c, (c.width - sw) / 2, (c.height - sh) / 2, sw, sh, 0, 0, W, H);
      done(out.toDataURL("image/jpeg", 0.82));
    });
  }
  /** Order food (or flowers…) to where you are: a PulseEats rider (or a drone) brings it. */
  orderItem(item: string, emoji: string) {
    const d = this.life?.deliveries;
    if (!d) return null;
    const me = () => (this.avatar?.root.parent ? this.avatar.root.getWorldPosition(new THREE.Vector3()) : this.pos.clone());
    const o = d.order(
      item,
      emoji,
      me,
      () => {
        // It's here: you take the box (E or the phone puts it away).
        const a = this.ensureAvatar();
        a.prop("box", true);
        a.arms = "carry";
        this.carrying = `${emoji} ${item}`;
        this.hud.status = `${emoji} Your ${item} is here! (1–5 to put it down and enjoy)`;
        this.onChange?.();
      },
      () => this.onChange?.(),
    );
    this.onChange?.();
    return o;
  }
  /** What you're carrying (a delivery). */
  carrying: string | null = null;
  putDown() {
    if (!this.carrying || !this.avatar) return;
    this.avatar.prop("box", false);
    this.avatar.arms = this.phoneOpen ? "phone" : null;
    this.carrying = null;
    this.emote = "eat";
    this.onChange?.();
  }
  get doing() {
    return this.homeSeat?.kind ?? null;
  }
  homeAction(kind: "tv" | "shower" | "read" | "sleep" | "wardrobe" | Workout) {
    if (this.mode !== "walk") this.start("walk");
    const sp = this.home.actSpots[kind];
    if (!sp) return;
    this.leaveSeat();
    const idx = this.index!;
    this.pos.set(sp.stand.x, 0, sp.stand.z);
    const w = idx.walk(sp.stand.x, sp.stand.z, sp.y + 0.55);
    this.pos.y = Number.isFinite(w.floor) ? w.floor : sp.y;
    this.v = this.vy = 0;
    this.emote = null;
    this.yaw = this.moveYaw = sp.yaw;
    if (kind !== "wardrobe") this.homeSeat = { ...sp, kind };
    if (kind === "read") {
      const n = this.home.news;
      this.ensureAvatar().root.add(n);
      n.visible = true;
    }
    if (kind === "shower") this.home.showering = { x: sp.x, z: sp.z };
    if (isWorkout(kind)) {
      // Gym kit on first (for him: shirtless), then into position with the weights.
      if (this.pick.body !== "female" && this.pick.top !== "gym") this.wear({ top: "gym" });
      const a = this.ensureAvatar();
      a.trigger(kind);
      this.endSet();
      this.reps = -1;
      this.gymProp(sp.prop ?? null);
      this.gymKit(true);
      this.avatar?.prop("bottle", false); // both hands on the weights
      this.session ??= { start: performance.now(), kcal: 0, sets: [] };
      this.setStart = performance.now();
      this.setKind = kind;
    }
    // Camera: close, a little above, looking at you.
    this.camYaw = sp.yaw;
    this.look.yaw = Math.PI * 0.8;
    this.look.pitch = -0.25;
    this.look.dist = 3.4;
    this.camPos.set(sp.x, sp.y + 2.4, sp.z);
    this.hud.status = kind === "wardrobe" ? sp.label : `${sp.label} — W/A/S/D to get up`;
    this.onChange?.();
  }
  private leaveSeat() {
    if (!this.homeSeat) return;
    const k = this.homeSeat.kind;
    if (isWorkout(k)) {
      this.endSet();
      if (this.kitOn) this.avatar?.prop("bottle", true); // shaker back in hand between sets
    }
    this.homeSeat = null;
    if (this.overlay && this.overlayFrom === "seat") {
      this.overlay = null;
      this.overlayFrom = null;
      this.engine.suspended = false;
      getMusic()?.duck(false);
    }
    this.avatar?.prop("book", false);
    if (k === "read") this.home.news.visible = false;
    if (k === "shower") this.home.showering = null;
    if (isWorkout(k)) {
      this.gymProp(null);
      this.hud.status = this.reps > 0 ? `💪 Nice set — ${this.reps} ${WORKOUT_NAME[k as Workout].toLowerCase()}` : "Back on your feet";
    }
    if (this.avatar) this.avatar.root.rotation.x = 0;
    this.onChange?.();
  }

  /* ---------------------------------------------------------------- gym */

  private reps = -1;
  private barbell: THREE.Group | null = null;
  private dumbbells: THREE.Group[] = [];
  /** Finish the set and stand up. */
  stopWorkout() {
    if (this.homeSeat && isWorkout(this.homeSeat.state)) this.leaveSeat();
  }
  /** How many reps in the set you're doing now (−1 when not working out). */
  get workoutReps() {
    return this.homeSeat && isWorkout(this.homeSeat.state) ? Math.max(0, this.reps) : -1;
  }

  /** The bar (in both hands, placed every frame) or a dumbbell in each hand. */
  private gymProp(kind: "barbell" | "dumbbells" | null) {
    this.barbell?.removeFromParent();
    for (const d of this.dumbbells) d.removeFromParent();
    this.dumbbells = [];
    if (kind === "barbell") {
      if (!this.barbell) {
        const g = new THREE.Group();
        const chrome = new THREE.MeshStandardMaterial({ color: "#c9ccd0", metalness: 0.9, roughness: 0.25 });
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 2.0, 10), chrome);
        g.add(bar);
        for (const s of [-1, 1]) {
          const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.36, 10), chrome);
          sleeve.position.y = s * 0.82;
          g.add(sleeve);
          const plates: [number, number, string][] = [[0.225, 0.05, "#c3262d"], [0.225, 0.045, "#1f5fbf"], [0.16, 0.035, "#f2c230"]];
          let off = 0.68;
          for (const [r, w, c] of plates) {
            const pl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 24), new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }));
            pl.position.y = s * (off + w / 2);
            off += w;
            g.add(pl);
          }
        }
        g.traverse((o) => ((o as THREE.Mesh).castShadow = true));
        this.barbell = g;
      }
      this.engine.scene.add(this.barbell);
    } else if (kind === "dumbbells" && this.avatar) {
      for (const hand of ["handL", "handR"]) {
        const g = new THREE.Group();
        const black = new THREE.MeshStandardMaterial({ color: "#1d1e22", roughness: 0.5 });
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.16, 8), new THREE.MeshStandardMaterial({ color: "#c9ccd0", metalness: 0.9, roughness: 0.3 }));
        g.add(handle);
        for (const s of [-1, 1]) {
          const head = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.07, 14), black);
          head.position.y = s * 0.1;
          g.add(head);
        }
        // Across the palm (the hand's own side-to-side axis).
        g.rotation.z = Math.PI / 2;
        g.position.set(0, -0.07, 0.02);
        this.avatar.attach(hand, g);
        this.dumbbells.push(g);
      }
    }
  }

  /** Each frame of a set: move the body with the rep, carry the bar, count the reps. */
  /* Gym session: kit, sets, time, an energy estimate. */
  private kitOn = false;
  private session: { start: number; kcal: number; sets: { kind: Workout; reps: number }[] } | null = null;
  private setStart = 0;
  private setKind: Workout | null = null;
  /** Gym kit for the trip to the gym: the gym look, a shaker in hand, earbuds in. */
  private gymKit(on: boolean) {
    this.kitOn = on;
    if (on && this.pick.body !== "female" && this.pick.top !== "gym") this.wear({ top: "gym" });
    const a = this.avatar;
    a?.prop("bottle", on);
    a?.prop("earbuds", on);
    if (!on) this.session = null;
  }
  private endSet() {
    if (this.session && this.setKind && this.reps > 0) this.session.sets.push({ kind: this.setKind, reps: this.reps });
    this.setKind = null;
  }
  /** For the workout panel: this set's time, the session's sets, total time, kcal (estimate), sweat and pump. */
  get gymStats() {
    const now = performance.now();
    const s = this.session;
    return {
      setSec: this.setKind ? (now - this.setStart) / 1000 : 0,
      sessionSec: s ? (now - s.start) / 1000 : 0,
      sets: s?.sets.length ?? 0,
      totalReps: (s?.sets.reduce((n, x) => n + x.reps, 0) ?? 0) + Math.max(0, this.setKind ? this.reps : 0),
      kcal: s?.kcal ?? 0,
      sweat: this.sweatV,
      pump: Math.max(...this.pumpV),
    };
  }
  /** Sweat builds over a workout (glossy skin, beads) and dries off slowly after. */
  private sweatV = 0;
  /** The pump: worked muscles fill up over a set, and the rep's squeeze shows on top. */
  private pumpV = [0, 0, 0, 0];
  private bodyHeat(a: Avatar, dt: number, kind: Workout | null) {
    this.sweatV = kind ? Math.min(1, this.sweatV + dt * 0.014) : Math.max(0, this.sweatV - dt * 0.004);
    // Rough energy use per second of each lift (a 75 kg man; an estimate, not a tracker).
    if (kind && this.session) this.session.kcal += dt * ({ pushup: 0.13, bench: 0.1, muscleup: 0.17, squat: 0.15, curl: 0.07, deadlift: 0.17, press: 0.11 } as Record<Workout, number>)[kind];
    a.sweat = this.sweatV;
    // Which groups each lift works: arms, chest, shoulders/back, legs.
    const T: Record<Workout, number[]> = { pushup: [0.6, 1, 0.5, 0], bench: [0.6, 1, 0.5, 0], muscleup: [1, 0.5, 1, 0], squat: [0.1, 0, 0.35, 1], curl: [1, 0, 0.2, 0], deadlift: [0.45, 0.1, 1, 0.8], press: [0.8, 0.3, 1, 0] };
    const tgt = kind ? T[kind] : [0, 0, 0, 0];
    const squeeze = kind ? 0.35 + 0.65 * a.rep.depth : 0;
    const out = this.pumpV.map((v, i) => {
      const nv = tgt[i] > v ? Math.min(tgt[i], v + dt * 0.03) : Math.max(tgt[i], v - dt * 0.006);
      this.pumpV[i] = nv;
      return Math.min(1, nv * 0.7 + tgt[i] * squeeze * 0.45);
    });
    a.pump(out[0], out[1], out[2], out[3]);
  }
  private workoutStep(a: Avatar, kind: Workout, prone: boolean) {
    const r = a.rep;
    if (prone) {
      // Push-up: pivot on the toes, from a 23° plank at the top to nearly flat at the bottom.
      a.root.rotation.x = Math.PI / 2 - (0.4 - 0.3 * r.depth);
    }
    if (kind === "muscleup") a.root.position.y += Avatar.muscleLift(r.u);
    if (this.barbell?.parent) {
      a.root.updateMatrixWorld(true);
      const hl = a.joint("handL")?.getWorldPosition(new THREE.Vector3()), hr = a.joint("handR")?.getWorldPosition(new THREE.Vector3());
      if (hl && hr) {
        this.barbell.position.copy(hl).add(hr).multiplyScalar(0.5);
        this.barbell.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), hr.sub(hl).normalize());
      }
    }
    if (r.reps !== this.reps) {
      this.reps = r.reps;
      this.hud.status = `💪 ${WORKOUT_NAME[kind]} · ${r.reps} rep${r.reps === 1 ? "" : "s"} — W/A/S/D to stop`;
      this.onChange?.();
    }
  }

  /** Swing the camera round in front of you, pulled back, to see the palace facade behind you. */
  frontView() {
    this.camYaw = this.yaw;
    this.look.yaw = Math.PI;
    this.look.pitch = -0.15;
    this.look.dist = 14;
    const base = this.camYaw + this.look.yaw, e = 0.42 + 0.165;
    this.camPos.set(this.pos.x - Math.sin(base) * Math.cos(e) * 14, this.pos.y + 1.5 + Math.sin(e) * 14, this.pos.z - Math.cos(base) * Math.cos(e) * 14);
  }

  /** Where you are on foot (museum galleries, home), for the status line. */
  private zone = "";
  private whereAmI() {
    const { x, z, y } = this.pos;
    const M = MUSEUM;
    let zone = "";
    if (x > M.x0 && x < M.x1 && z > M.z0 && z < M.z1 && y > 0.8) {
      zone = z > M.ancientZ ? "New Town Museum · lobby" : z > M.dinoZ + 14 ? "Museum · Ancient Worlds — sarcophagus, statues, artifacts" : z > M.westZ - 3 ? "Museum · Dinosaur Hall — T. rex, Velociraptor, Triceratops" : "Museum · Earth & Stones — meteorite, geode, crystals";
    } else if (Math.hypot(x - M.cx, z - (M.z1 + 5)) < 9) zone = "Museum entrance — walk up the steps and in through the centre doors";
    else if (Math.hypot(x - (M.x0 - 4), z - M.westZ) < 7) zone = "Museum west gate — the doors are open";
    else {
      const h = this.home;
      if (h.onStairs(x, z) && y > 1.1 && y < 4.6) zone = "Home · grand staircase — up to the bedroom, bathroom, study and gym";
      else if (h.contains(x, z)) zone = h.inside(x, z) ? (y > 3.5 ? "Home · upstairs — bedroom, bathroom, study, gym" : "Home · ground floor — living room, kitchen, dining, security room") : "Home · palace grounds — 🏠 Home panel for services";
    }
    if (zone !== this.zone) {
      this.zone = zone;
      if (zone) {
        this.hud.status = zone;
        this.onChange?.();
      }
    }
  }

  private placeWalker() {
    const a = this.ensureAvatar();
    a.root.removeFromParent();
    this.engine.scene.add(a.root);
    a.root.scale.setScalar(1);
    a.root.position.copy(this.pos);
    a.root.rotation.set(0, this.yaw, 0);
    a.headVisible = this.view !== "cockpit";
    this.camYaw = this.yaw;
  }

  /** Park a vehicle (for walking spawns). */
  private park(kind: "car" | "bike", x: number, z: number, yaw: number) {
    const prev = this.mode;
    this.mode = kind;
    this.obj = null;
    this.makeRoadVehicle();
    if (this.avatar) this.avatar.root.removeFromParent();
    const obj = this.obj!;
    const p = this.index!.probe(x, z, 6);
    const pos = new THREE.Vector3(x, Number.isFinite(p.ground) ? p.ground : 0.1, z);
    obj.position.copy(pos);
    obj.rotation.set(0, yaw, 0);
    this.garage.set(kind, { obj, pos, yaw, spin: this.spin, front: this.frontWheels });
    this.obj = null;
    this.wheel = null;
    this.spin = [];
    this.frontWheels = [];
    this.mode = prev;
  }

  private spawn() {
    this.leaveSeat();
    this.v = 0;
    this.vy = 0;
    this.pitch = 0;
    this.roll = 0;
    this.steer = 0;
    this.throttle = 0;
    this.vel.set(0, 0, 0);
    this.look.yaw = this.look.pitch = 0;
    this.look.dist = 4.2;
    this.onGround = true;
    this.removeObj();
    this.wheel = null;
    this.prop = null;
    this.cockpit = null;
    const idx = this.index!;
    if (this.mode === "walk") {
      // Home: start at the front door of Waris Palace, the camera out front so you see the
      // whole facade; your coupé and bike wait outside the gate.
      const h = this.home;
      const s = h.spots();
      this.pos.set(s.door.x, 0.25, s.door.z);
      this.yaw = s.door.yaw;
      const p = idx.walk(this.pos.x, this.pos.z, 1.2);
      this.pos.y = Number.isFinite(p.floor) ? p.floor : 0.9;
      if (!this.garage.has("car")) this.park("car", s.car.x, s.car.z, s.car.yaw);
      if (!this.garage.has("bike")) this.park("bike", s.bike.x, s.bike.z, s.bike.yaw);
      this.placeWalker();
      this.zone = "";
      this.frontView();
      this.hud.status = "Home · Waris Palace — drag to look round, scroll / pinch to zoom · 🏠 Home for services";
    } else if (this.mode === "car" || this.mode === "bike") {
      this.garage.get(this.mode)?.obj.removeFromParent();
      this.garage.delete(this.mode);
      this.makeRoadVehicle();
      // Harbour Drive, heading north into the city.
      this.pos.set(28.5, 0, -108);
      this.yaw = 0;
      for (let k = 0; k < 12 && this.traffic.cars.some((c) => Math.hypot(c.x - this.pos.x, c.z - this.pos.z) < 7); k++) this.pos.z -= 6;
      const p = idx.probe(this.pos.x, this.pos.z, 6);
      this.pos.y = Number.isFinite(p.ground) ? p.ground : 0.2;
      this.hud.status = "Harbour Drive";
    } else if (this.mode === "plane") {
      this.obj = new THREE.Group();
      const plane = new THREE.Mesh(planeGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.2 }));
      plane.castShadow = true;
      const prop = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 0.05), new THREE.MeshStandardMaterial({ color: "#2b2b2b" }));
      prop.position.set(0, 1.4, 4.35);
      this.prop = prop;
      this.cockpit = new Cockpit();
      this.obj.add(plane, prop, this.cockpit.group);
      this.engine.scene.add(this.obj);
      this.pos.set(RUNWAY.x0 + 6, RUNWAY.y, RUNWAY.z);
      this.yaw = Math.PI / 2; // east along the runway
      const p = idx.probe(this.pos.x, this.pos.z, 6);
      this.pos.y = Number.isFinite(p.ground) ? p.ground : RUNWAY.y;
      this.throttle = 0.35;
      this.hud.status = "Runway 09 · hold W for full power — she lifts off and climbs by herself";
    } else if (this.mode === "boat") {
      this.obj = new THREE.Group();
      const boat = buildSpeedboat();
      this.boatProp = boat.getObjectByName("prop") ?? null;
      this.obj.add(boat);
      this.engine.scene.add(this.obj);
      // Open water south-east of the harbour, clear of New Town.
      let x = 45;
      const z = -232;
      for (let k = 0; k < 120; k++) {
        if (this.navigable(x, z) && this.navigable(x + 6, z) && this.navigable(x + 12, z)) break;
        x += 3;
      }
      this.pos.set(x + 8, -8.2, z);
      this.yaw = Math.PI / 2;
      this.hud.status = "Open sea";
    } else {
      this.life.train.riding = true;
      this.hud.status = "Waiting at the tunnel portal";
    }
    this.applyView();
  }

  /** Open water deep enough for the boat at (x, z). */
  private navigable(x: number, z: number) {
    const p = this.index!.probe(x, z, 50, this.probeA);
    if (p.ground > -7.6 || p.solid > -7.6) return false;
    if (Number.isFinite(p.water)) return true;
    return this.engine.beachHeight(x, z) < -8.05;
  }

  /* ------------------------------------------------------------ physics */

  private frame = (dt: number) => {
    if (!this.mode) return;
    dt = Math.min(dt, 0.05);
    this.t += dt;
    if (this.mode !== "walk") this.life.newtown.home.player = null;
    // Your pet walks with you on foot and waits out of sight while you drive or fly.
    if (this.pet) {
      if (this.mode === "walk" && this.avatar?.root.parent && !this.pet.root.parent) {
        this.engine.scene.add(this.pet.root);
        const rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw);
        this.pet.place(this.pos.x + rx * 0.95, this.pos.y, this.pos.z + rz * 0.95, this.yaw);
      } else if (this.mode !== "walk" && this.pet.root.parent) this.pet.root.removeFromParent();
    }
    if (this.mode === "walk") this.walk(dt);
    else if (this.mode === "car" || this.mode === "bike") this.drive(dt);
    else if (this.mode === "plane") this.fly(dt);
    else if (this.mode === "boat") this.sail(dt);
    else if (this.mode === "horse") this.rideHorse(dt);
    this.partnerStep(dt);
    if (this.mode !== "walk" && this.mode !== "car" && this.mode !== "bike") this.marker.group.visible = false;
    this.camera(dt);
    // Look-around eases back when released (on foot the camera stays where you put it).
    if (!this.look.dragging && this.mode !== "walk") {
      this.look.yaw *= Math.exp(-dt * 1.5);
      this.look.pitch *= Math.exp(-dt * 1.5);
    }
  };

  private drive(dt: number) {
    const idx = this.index!;
    const spec = this.mode === "car" ? (this.loaner ? this.loaner.prof.spec : { ...ROAD.car, ...this.carModel }) : ROAD.bike;
    let thr = THREE.MathUtils.clamp(this.key("w", "arrowup") - this.key("s", "arrowdown") + this.touch.throttle, -1, 1);
    let st = THREE.MathUtils.clamp(this.key("d", "arrowright") - this.key("a", "arrowleft") + this.touch.steer, -1, 1);
    if (this.cartAuto) {
      if (thr !== 0 || st !== 0 || this.keys.has(" ")) (this.stopCart(), (this.cartDest = null)); // you took the wheel
      else {
        const ap = this.cartAutoStep(dt);
        if (ap) ((thr = ap.thr), (st = ap.st));
      }
    }
    const boost = this.keys.has("shift");
    const handbrake = this.keys.has(" ");
    const pace = this.cartAuto ? (this.cartSpeed === "relaxed" ? 0.6 : this.cartSpeed === "fast" ? 1.3 : 1) : 1;
    const vmax = (boost ? spec.boost : spec.vmax) * pace;
    // Engine, brakes and drag.
    if (thr > 0) this.v += (this.v < 0 ? 14 : spec.accel * (1 - (this.v / vmax) ** 2)) * thr * dt;
    else if (thr < 0) this.v += (this.v > 0.5 ? -14 : -4 * (1 + this.v / 9)) * -thr * dt;
    this.v -= this.v * 0.12 * dt + Math.sign(this.v) * 0.6 * dt;
    if (this.v > vmax) this.v += (vmax - this.v) * Math.min(1, dt * 1.5);
    if (handbrake) this.v *= Math.exp(-dt * 2.5);
    if (Math.abs(this.v) < 0.05 && thr === 0) this.v = 0;
    // Steering: quicker lock at low speed, gentler at speed.
    const lock = spec.lock / (1 + Math.abs(this.v) * 0.05);
    this.steer += (st * lock - this.steer) * Math.min(1, dt * 6);
    const yawRate = -(this.v / spec.wheelbase) * Math.tan(this.steer);
    // Move in small steps (≤ 0.4 m, so nothing thin is tunnelled through), checking the whole
    // outline of the vehicle — front, sides and tail — against buildings, walls and drops, and its
    // body against every vehicle in traffic. Blocked: stop there (keeping the turn only if the
    // body still fits) and bounce back a little.
    {
      const front = spec.nose, rear = spec.nose * 0.95, half = spec.half;
      const yaw0 = this.yaw, yaw1 = this.yaw + yawRate * dt;
      const nowWalls = this.wallPoints(this.pos.x, this.pos.z, yaw0, front, rear, half);
      const nowCar = this.trafficHit(this.pos.x, this.pos.z, yaw0, (front + rear) / 2, half);
      const dist = this.v * dt, n = Math.max(1, Math.ceil(Math.abs(dist) / 0.4));
      let x = this.pos.x, z = this.pos.z, yw = yaw0, hit = false;
      for (let i = 1; i <= n; i++) {
        const ny = yaw0 + ((yaw1 - yaw0) * i) / n;
        const nx = x + Math.sin(ny) * (dist / n), nz = z + Math.cos(ny) * (dist / n);
        const w = this.wallPoints(nx, nz, ny, front, rear, half);
        const car = this.trafficHit(nx, nz, ny, (front + rear) / 2, half);
        // Already touching something? Ease out slowly, never further in.
        const wallOk = w === 0 || w < nowWalls || (w === nowWalls && Math.abs(this.v) < 3);
        const carOk = !car || (car === nowCar && Math.hypot(car.x - nx, car.z - nz) > Math.hypot(car.x - x, car.z - z));
        if (wallOk && carOk) {
          x = nx;
          z = nz;
          yw = ny;
          continue;
        }
        if (this.wallPoints(x, z, ny, front, rear, half) <= nowWalls && !this.trafficHit(x, z, ny, (front + rear) / 2, half)) yw = ny;
        hit = true;
        break;
      }
      this.pos.x = x;
      this.pos.z = z;
      this.yaw = yw;
      if (hit) {
        if (Math.abs(this.v) > 4) this.bumpT = 0.35;
        this.v = Math.abs(this.v) > 1 ? -this.v * 0.25 : 0;
      }
    }
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const pc = idx.probe(this.pos.x, this.pos.z, this.pos.y + 1.0);
    const g = Number.isFinite(pc.ground) ? pc.ground : this.pos.y;
    if (g < this.pos.y - 0.25) {
      this.vy -= 9.8 * dt;
      this.pos.y = Math.max(g, this.pos.y + this.vy * dt);
    } else {
      this.vy = 0;
      this.pos.y += (g - this.pos.y) * Math.min(1, dt * 18);
    }
    // Pitch from the ground under the axles; roll: cars lean out, bikes lean in.
    const half = spec.wheelbase / 2;
    const f = idx.probe(this.pos.x + fwd.x * half, this.pos.z + fwd.z * half, this.pos.y + 1).ground;
    const b = idx.probe(this.pos.x - fwd.x * half, this.pos.z - fwd.z * half, this.pos.y + 1).ground;
    const tp = Number.isFinite(f) && Number.isFinite(b) ? Math.atan2(f - b, spec.wheelbase) : 0;
    this.pitch += (tp - this.pitch) * Math.min(1, dt * 8);
    const leans = this.mode === "bike" || this.loaner?.prof.pose === "bike";
    const lean = leans ? THREE.MathUtils.clamp(Math.atan((-this.v * yawRate) / 9.8), -0.8, 0.8) : THREE.MathUtils.clamp((this.v * yawRate) / 9.8 * 0.06, -0.06, 0.06);
    this.roll += (lean - this.roll) * Math.min(1, dt * (leans ? 4 : 5));
    this.obj!.position.copy(this.pos);
    this.obj!.rotation.set(-this.pitch, this.yaw, this.roll, "YXZ");
    if (this.wheel) this.wheel.rotation.z = this.steer * 4;
    for (const w of this.spin) w.rotation.x += (this.v * dt) / 0.345;
    for (const f of this.frontWheels) f.rotation.y = this.steer * 0.9;
    if (this.avatar && this.avatar.root.parent === this.obj) this.avatar.update(dt, this.pose);
    // Potholes: a jolt (and a little speed lost) as a wheel drops into one.
    {
      let hit = -1;
      for (let i = 0; i < POTHOLES.length; i++) {
        const p = POTHOLES[i];
        if (Math.abs(p.x - this.pos.x) < 3 && Math.abs(p.z - this.pos.z) < 3 && Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < p.r + spec.half * 0.8) hit = i;
      }
      if (hit >= 0 && hit !== this.lastPothole && Math.abs(this.v) > 2) {
        this.bumpT = Math.min(0.35, 0.08 + Math.abs(this.v) * 0.012);
        this.v *= 0.93;
        this.pitch -= 0.03;
      }
      this.lastPothole = hit;
    }
    const sirenOn = this.siren && !!this.loaner?.prof.beacons;
    if (this.loaner?.prof.beacons) flashBeacons(this.obj!, sirenOn, this.t);
    this.sound.siren(sirenOn);
    this.traffic.player = { x: this.pos.x, z: this.pos.z, r: spec.r, v: Math.max(0, this.v), yaw: this.yaw, siren: sirenOn };
    this.scanTakeovers();
    this.hud.speed = Math.abs(this.v) * 3.6;
    this.hud.gear = this.v < -0.3 ? "R" : this.v < 0.3 && thr === 0 ? "N" : this.mode === "bike" ? String(Math.min(6, 1 + Math.floor(Math.abs(this.v) / 8))) : "D";
    this.nameClock -= dt;
    if (this.nameClock <= 0) {
      this.nameClock = 0.4;
      const t = this.nearTake;
      this.hud.status = t?.swap ? `${t.prof.icon} Alongside a ${t.label} — E to take it over${this.takeList.length > 1 ? " · Tab for the next" : ""}` : this.roadName();
    }
    this.sound.set(spec.sound, Math.min(1, Math.abs(this.v) / vmax + (thr > 0 ? 0.08 : 0)), Math.abs(thr));
  }

  /* ------------------------------------------------------------ on foot */

  private walk(dt: number) {
    const idx = this.index!;
    const a = this.ensureAvatar();
    if (this.golfSwing) {
      this.golfSwingStep(dt, a);
      this.pet?.update(dt, { x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: this.yaw, v: 0, state: "idle" }, this.index ?? undefined);
      return;
    }
    if (this.golfAddr && this.golfStep(dt, a)) {
      this.pet?.update(dt, { x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: this.yaw, v: 0, state: "idle" }, this.index ?? undefined);
      return;
    }
    const fIn = THREE.MathUtils.clamp(this.key("w", "arrowup") - this.key("s", "arrowdown") + this.touch.throttle, -1, 1);
    const sIn = THREE.MathUtils.clamp(this.key("d", "arrowright") - this.key("a", "arrowleft") + this.touch.steer, -1, 1);
    if (this.homeSeat && (fIn !== 0 || sIn !== 0 || this.keys.has(" "))) this.leaveSeat();
    // R toggles run mode; Shift sprints (from walking or running).
    const sprint = this.keys.has("shift") || this.touch.pitch > 0;
    const pace = sprint ? (this.runMode ? 10.5 : 7.5) : this.runMode ? 6.2 : 1.9;
    // Move relative to the camera; the character turns to face where it's going.
    const base = this.camYaw + this.look.yaw;
    let mx = Math.sin(base) * fIn - Math.cos(base) * sIn;
    let mz = Math.cos(base) * fIn + Math.sin(base) * sIn;
    const mag = Math.hypot(mx, mz);
    const target = mag > 0.01 ? pace * Math.min(1, mag) : 0;
    if (mag > 0.01) {
      mx /= mag;
      mz /= mag;
      // You move the way you press (relative to the camera) straight away; the head looks
      // first and the body swings round quickly to follow.
      const dir = Math.atan2(mx, mz);
      if (this.v < 0.3) this.moveYaw = dir;
      else this.moveYaw += wrap(dir - this.moveYaw) * Math.min(1, dt * 14);
      const want = wrap(this.moveYaw - this.yaw);
      this.lookAhead = THREE.MathUtils.clamp(want, -1, 1);
      const rate = this.v > 3 ? 11 : 9;
      this.yaw += THREE.MathUtils.clamp(want * Math.min(1, dt * 10), -rate * dt, rate * dt);
      this.emote = null;
      // The camera drifts in behind you only when you're heading straight on (not while
      // strafing, which used to send you round in circles).
      if (fIn > 0 && Math.abs(sIn) < 0.1 && !this.look.dragging && this.view !== "cockpit") this.camYaw += wrap(this.moveYaw - base) * Math.min(1, dt * 1.2);
      // First person: the body faces where you look (you see the world, not your back).
      if (this.view === "cockpit" && fIn > 0) this.yaw += wrap(base - this.yaw) * Math.min(1, dt * 12);
    } else {
      if (this.view === "cockpit" && !this.homeSeat) this.yaw += wrap(this.camYaw + this.look.yaw - this.yaw) * Math.min(1, dt * 8);
      this.moveYaw = this.yaw;
    }
    this.v += (target - this.v) * Math.min(1, dt * (target > this.v ? 6 : 10));
    if (this.v < 0.02) this.v = 0;
    // Collisions: stay out of anything solid, step up kerbs, don't wade into water.
    const ok = (x: number, z: number) => {
      const w = idx.walk(x, z, this.pos.y);
      if (!Number.isFinite(w.floor) || w.inside || w.bump || w.floor > this.pos.y + 0.55) return false;
      return !(Number.isFinite(w.water) && w.water > w.floor + 0.3);
    };
    // Move in small sub-steps so a sprint can't skip through a thin wall.
    const step = this.v * dt;
    const nSub = Math.max(1, Math.ceil(step / 0.07));
    const sx = Math.sin(this.moveYaw) * (step / nSub), sz = Math.cos(this.moveYaw) * (step / nSub);
    for (let k = 0; k < nSub && step > 0; k++) {
      const nx = this.pos.x + sx, nz = this.pos.z + sz;
      if (ok(nx, nz)) {
        this.pos.x = nx;
        this.pos.z = nz;
      } else if (ok(nx, this.pos.z)) this.pos.x = nx; // slide along walls
      else if (ok(this.pos.x, nz)) this.pos.z = nz;
      else {
        this.v *= 0.3;
        break;
      }
    }
    // Jumping and falling.
    const here = idx.walk(this.pos.x, this.pos.z, this.pos.y);
    const floor = Number.isFinite(here.floor) ? here.floor : this.pos.y;
    if (this.keys.has(" ") && !this.air) {
      this.vy = 4.4;
      this.keys.delete(" ");
      this.emote = null;
    }
    if (this.vy > 0 || this.pos.y > floor + 0.35) {
      this.vy -= 13 * dt;
      this.pos.y += this.vy * dt;
      if (this.pos.y <= floor) {
        this.pos.y = floor;
        this.vy = 0;
      }
    } else {
      this.vy = 0;
      this.pos.y += (floor - this.pos.y) * Math.min(1, dt * 15);
    }
    this.air = this.vy !== 0;
    // Live games nearby: kick the football by running into it, shoot hoops with Q.
    // Waris Palace: open the gates as you walk up, lift the roof when you go inside.
    this.life.newtown.home.player = { x: this.pos.x, y: this.pos.y, z: this.pos.z };
    this.whereAmI();
    const games = this.life.newtown.amenities.games;
    games.player = { x: this.pos.x, z: this.pos.z, y: this.pos.y, vx: Math.sin(this.yaw) * this.v, vz: Math.cos(this.yaw) * this.v };
    if (games.kicked && this.actT <= 0) {
      this.actState = "kick";
      this.actT = 0.45;
      a.trigger("kick");
    }
    this.canShoot = games.canShoot(this.pos.x, this.pos.z);
    this.actT -= dt;
    const state: AvatarState = this.actT > 0 ? this.actState : this.air ? "jump" : this.v > 3.2 ? "run" : this.v > 0.2 ? "walk" : (this.emote ?? "idle");
    // (friends see the upright moves as they are; lying and hanging ones as a flex)
    this.netState = this.homeSeat ? (this.homeSeat.state === "pushup" || this.homeSeat.state === "bench" || this.homeSeat.state === "muscleup" ? "flex" : this.homeSeat.state) : state;
    a.root.position.copy(this.pos);
    a.root.rotation.order = "YXZ"; // (pitch about the body's own axis, then turn)
    this.bodyHeat(a, dt, this.homeSeat && isWorkout(this.homeSeat.state) ? this.homeSeat.state : null);
    a.root.rotation.x = 0;
    a.root.rotation.y = this.yaw;
    if (this.homeSeat) {
      // Sitting / lying / standing under the shower / working out at the spot.
      const st = this.homeSeat;
      a.root.position.set(st.x, st.y, st.z);
      a.root.rotation.y = st.yaw;
      if (st.lie === true) a.root.rotation.x = -Math.PI / 2;
      a.update(dt, st.state, 0, 0);
      if (isWorkout(st.state)) this.workoutStep(a, st.state, st.lie === "prone");
      this.pet?.update(dt, { x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: this.yaw, v: 0, state: "idle" }, this.index ?? undefined);
      return;
    }
    let dy = this.yaw - this.lastYaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.lastYaw = this.yaw;
    if (fIn === 0 && sIn === 0) this.lookAhead *= Math.max(0, 1 - dt * 4);
    a.lookYaw = this.lookAhead;
    a.update(dt, state, this.v, dt > 0 ? dy / dt : 0);
    this.pet?.update(dt, { x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: this.yaw, v: this.v, state }, this.index ?? undefined);
    // Parked vehicles you could get into.
    this.nearby = null;
    let best = 3.4;
    for (const [k, g] of this.garage) {
      const d = Math.hypot(g.pos.x - this.pos.x, g.pos.z - this.pos.z);
      if (d < best) {
        best = d;
        this.nearby = k;
      }
    }
    // Any other vehicle within reach — in traffic, parked at an emergency, or one you left — can be taken over.
    if (!this.nearby && !this.homeSeat) this.scanTakeovers();
    else ((this.nearTake = null), (this.takeList = []), (this.marker.group.visible = false));
    if (!this.homeSeat) this.scanSpots();
    else this.nearSpot = null;
    // A horse close by (in the riding meadow) can be mounted.
    this.nearHorse = null;
    const horses = this.life?.newtown?.meadow?.horses ?? [];
    for (const h of horses) if (!h.ridden && h.root.parent && Math.hypot(h.root.position.x - this.pos.x, h.root.position.z - this.pos.z) < 2.6 && Math.abs(h.root.position.y - this.pos.y) < 1.5) this.nearHorse = h;
    this.traffic.player = { x: this.pos.x, z: this.pos.z, r: 0.6, v: this.v, yaw: this.yaw };
    this.hud.speed = this.v * 3.6;
    this.hud.gear = state === "run" ? (this.v > 6.5 ? "SPRINT" : "RUN") : state === "walk" ? "WALK" : state === "idle" && this.runMode ? "RUN MODE" : state.toUpperCase();
    this.nameClock -= dt;
    const gameLine = games.status(this.pos.x, this.pos.z);
    const gi = this.golfInfo;
    if (gi && this.golf.noteT > 0) this.hud.status = this.golf.note;
    else if (this.nearHorse) this.hud.status = `🐴 Press E to ride ${this.nearHorse.name}`;
    else if (this.nearSpot) this.hud.status = this.nearSpot.label;
    else if (this.nearby) this.hud.status = this.nearby === "car" ? `Press E to drive your ${this.carModel.label.toLowerCase()}` : "Press E to ride the bike";
    else if (this.nearTake) this.hud.status = `${this.nearTake.prof.icon} E to take over the ${this.nearTake.label}${this.nearTake.v > 1 ? ` (moving, ${Math.round(this.nearTake.v * 3.6)} km/h)` : ""}${this.takeList.length > 1 ? ` · Tab: next of ${this.takeList.length}` : ""}`;
    else if (gi && this.actT <= 0 && performance.now() - this.golfWalkAsk > 3500)
      this.hud.status = gi.state === "flight" || gi.state === "roll" ? `Ball in play · ${gi.toPin.toFixed(0)} m from the pin` : `⛳ Waris Golf Links · hole ${gi.hole} (par ${gi.par}) · ${gi.toPin.toFixed(0)} m · round ${gi.total} · Q to play your ball${gi.assist ? " · Enter auto shot" : ""} · T call the cart`;
    else if (gameLine && this.actT <= 0) this.hud.status = gameLine;
    else if (this.nameClock <= 0 && this.actT <= 0) {
      this.nameClock = 0.5;
      let near = "";
      let bd = 28;
      for (const pl of PLACES) {
        const d = Math.hypot(pl.x - this.pos.x, pl.z - this.pos.z);
        if (d < bd && pl.id !== "newtown") {
          bd = d;
          near = pl.name;
        }
      }
      this.hud.status = near ? `On foot · ${near}` : `On foot · ${this.roadName()}`;
    }
  }

  private walkCamera(dt: number) {
    const cam = this.engine.camera;
    const a = this.avatar!;
    cam.up.copy(UP);
    if (this.view === "cockpit") {
      // Through his own eyes: the view turns straight with the mouse / drag (no
      // waiting for the body to swing round), the eye height glides over steps,
      // and walking or running adds a gentle head bob and sway.
      const yaw = this.camYaw + this.look.yaw;
      const lying = this.homeSeat?.kind === "sleep";
      const eye = lying ? 0.7 : a.state === "sit" || this.homeSeat?.kind === "tv" ? 1.05 : 1.64;
      const wantY = this.pos.y + eye;
      this.fpY = Math.abs(this.fpY - wantY) > 2 ? wantY : this.fpY + (wantY - this.fpY) * Math.min(1, dt * 14);
      const moving = Math.min(1, this.v / 2);
      this.fpBob += this.v * dt * (this.v > 4 ? 0.95 : 1.15);
      const bobY = Math.sin(this.fpBob * Math.PI * 2) * 0.03 * moving;
      const sway = Math.sin(this.fpBob * Math.PI) * 0.018 * moving;
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      cam.position.set(this.pos.x + fx * 0.16 - fz * sway, this.fpY + bobY, this.pos.z + fz * 0.16 + fx * sway);
      cam.quaternion.setFromEuler(new THREE.Euler(this.look.pitch, yaw + Math.PI, Math.sin(this.fpBob * Math.PI) * 0.004 * moving, "YXZ"));
      this.camPos.copy(cam.position);
      return;
    }
    const base = this.camYaw + this.look.yaw;
    // Golf: follow the ball in flight.
    const fly = this.flyStep(dt);
    if (fly) {
      this.camPos.lerp(fly.pos, this.flyT < 0.05 ? 1 : 1 - Math.exp(-dt * 4));
      cam.position.copy(this.camPos);
      cam.up.copy(UP);
      cam.lookAt(fly.look);
      return;
    }
    const F = this.golfFocus(dt) ?? this.pos;
    // Orbit: drag to swing round and up (to a bird's-eye view), scroll / pinch / + − to zoom.
    // Indoors (the roof stays on), the camera keeps inside the room: walls pull it in.
    const indoors = this.home.inside(this.pos.x, this.pos.z);
    const dist = (indoors ? Math.min(this.look.dist, 5) : this.look.dist) + Math.min(1.5, this.v * 0.2);
    const elev = THREE.MathUtils.clamp(0.42 - this.look.pitch * 1.1, -0.12, indoors ? 0.7 : 1.45);
    const head = F.clone().addScaledVector(UP, 1.5);
    const want = new THREE.Vector3(
      F.x - Math.sin(base) * Math.cos(elev) * dist,
      F.y + 1.5 + Math.sin(elev) * dist,
      F.z - Math.cos(base) * Math.cos(elev) * dist,
    );
    // Pull in rather than end up inside a wall (only up close: zoomed out, you see over it).
    for (let k = 0; k < (this.look.dist < 9 || indoors ? 8 : 0); k++) {
      const w = this.index!.walk(want.x, want.z, want.y - 0.5, 0.2, 0.6);
      if (!w.inside && !w.bump) break;
      want.lerp(head, 0.3);
    }
    if (indoors) want.y = Math.min(want.y, this.home.ceiling(this.pos.y));
    const p = this.index!.probe(want.x, want.z, want.y + 1);
    if (Number.isFinite(p.ground) && want.y < p.ground + 0.4) want.y = p.ground + 0.4;
    this.camPos.lerp(want, 1 - Math.exp(-dt * 8));
    cam.position.copy(this.camPos);
    const ahead = Math.max(0, 1.2 - this.look.dist * 0.05);
    cam.lookAt(F.x + Math.sin(base) * ahead, F.y + 1.2 + Math.min(0.25, 2 / this.look.dist), F.z + Math.cos(base) * ahead);
  }

  /** Name of the road under the vehicle (nearest link within a few metres). */
  private roadName() {
    const { x, z } = this.pos;
    const inNT = x > NEWTOWN.x0 - 36 && z < NEWTOWN.z1 && z > NEWTOWN.z0;
    let best = 9;
    let name = "";
    for (const [a, b] of ROAD_LINKS) {
      const [ax, az] = ROAD_NODES[a], [bx, bz] = ROAD_NODES[b];
      const dx = bx - ax, dz = bz - az;
      const t = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      const d = Math.hypot(ax + dx * t - x, az + dz * t - z);
      if (d < best) {
        best = d;
        name = ROAD_NAMES[`${a}-${b}`] ?? ROAD_NAMES[`${b}-${a}`] ?? "";
      }
    }
    if (inNT) return name ? `${name} · New Town` : "New Town";
    return name || "Off the main roads";
  }

  private fly(dt: number) {
    const idx = this.index!;
    if (this.crashT > 0) {
      this.crashT -= dt;
      this.hud.crashed = true;
      if (this.crashT <= 0) {
        this.hud.crashed = false;
        this.spawn();
        this.camPos.copy(this.pos).addScaledVector(this.forward(), -16).addScaledVector(UP, 5);
      }
      return;
    }
    const dThr = this.key("w") - this.key("s") + this.touch.throttle;
    this.throttle = THREE.MathUtils.clamp(this.throttle + dThr * dt * 1.4, 0, 1);
    // Climb: ↑ or Space. Dive: ↓ or X.
    const pitchIn = THREE.MathUtils.clamp(this.key("arrowup", " ") - this.key("arrowdown", "x") + this.touch.pitch, -1, 1);
    const bankIn = THREE.MathUtils.clamp(this.key("d", "arrowright") - this.key("a", "arrowleft") + this.touch.steer, -1, 1);
    if (this.cockpit) {
      const climb = dt > 0 ? (this.pos.y - this.lastAlt) / dt : 0;
      this.lastAlt = this.pos.y;
      this.cockpit.group.visible = this.view === "cockpit";
      if (this.cockpit.group.visible)
        this.cockpit.update(dt, { kmh: this.v * 3.6, alt: Math.max(0, this.pos.y), heading: (this.yaw * 180) / Math.PI, pitch: this.pitch, roll: this.roll, climb, throttle: this.throttle, steer: bankIn, pull: pitchIn });
    }
    const boost = this.keys.has("shift") ? 1.25 : 1;
    // Speed: thrust against drag, slowed by climbing.
    const target = (16 + this.throttle * 64) * boost;
    this.v += (target - this.v) * (this.onGround ? 0.5 : 0.35) * dt - Math.sin(this.pitch) * 9.8 * 0.5 * dt;
    this.liftT += dt;
    if (this.onGround) {
      this.v = Math.max(0, this.v - (this.throttle < 0.05 ? 6 : 0) * dt);
      this.roll += (0 - this.roll) * Math.min(1, dt * 5);
      this.yaw -= bankIn * 0.5 * Math.min(1, this.v / 8) * dt;
      // She rotates on her own at about 95 km/h (hold ↓ to stay on the ground).
      const want = this.v > 24 && pitchIn >= 0 ? 0.2 + pitchIn * 0.08 : 0;
      this.pitch += (want - this.pitch) * Math.min(1, dt * 3);
      const liftOff = () => {
        this.onGround = false;
        this.vy = 3;
        this.liftT = 0;
        this.pitch = Math.max(this.pitch, 0.18);
        this.hud.status = "Airborne — climbing out. ↑/Space climb, ↓/X dive, A/D turn";
      };
      if (this.v > 26 && this.pitch > 0.12) liftOff();
      const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      const next = this.pos.clone().addScaledVector(fwd, this.v * dt);
      const p = idx.probe(next.x, next.z, this.pos.y + 1);
      if (!this.onGround) {
        // already lifted off this frame
      } else if (!Number.isFinite(p.ground) || p.solid > this.pos.y + 1.5) {
        // End of the runway (or an obstacle): fast enough → pull up; otherwise stop.
        if (this.v > 20 && pitchIn >= 0) liftOff();
        else {
          this.v = 0;
          this.hud.status = "End of the runway — S to stop, then turn round with A/D";
        }
      } else this.pos.set(next.x, p.ground, next.z);
      if (this.onGround && this.v > 5 && this.v < 26) this.hud.status = `Rolling · ${Math.round(this.v * 3.6)} km/h — lift-off at 95`;
    } else {
      // Bank to turn (with a touch of rudder), pitch to climb or dive; it levels itself when you let go.
      this.roll += (bankIn * 0.75 - this.roll) * Math.min(1, dt * 2.2);
      // Hands off: she climbs out to a safe height by herself, then levels off.
      const agl = this.pos.y - Math.max(0, idx.probe(this.pos.x, this.pos.z).ground);
      const trim = agl < 70 ? 0.17 : agl < 90 ? 0.08 : 0.02;
      if (pitchIn) this.pitch = THREE.MathUtils.clamp(this.pitch + pitchIn * 0.9 * dt, -0.6, 0.6);
      else this.pitch += (trim - this.pitch) * Math.min(1, dt * 1.2);
      this.yaw -= ((9.8 * Math.tan(this.roll)) / Math.max(this.v, 18) + bankIn * 0.12) * dt;
      const stall = this.v < 22 ? (22 - this.v) / 22 : 0;
      if (stall > 0) this.pitch -= stall * 0.6 * dt;
      const fwd = this.forward();
      this.pos.addScaledVector(fwd, this.v * dt);
      this.pos.y -= stall * 6 * dt;
      this.vy = fwd.y * this.v - stall * 6;
      // Keep within the valley.
      const dx = this.pos.x - CENTER[0], dz = this.pos.z - CENTER[2];
      if (Math.hypot(dx, dz) > 880) {
        let d = Math.atan2(dx, dz) + Math.PI - this.yaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        this.yaw += Math.sign(d) * 0.5 * dt;
        this.hud.status = "Turning back — mountains ahead";
      } else this.hud.status = stall > 0 ? "Stall! more throttle (W)" : this.pos.y < 40 ? "Low level" : "Cruising";
      this.pos.y = Math.min(this.pos.y, 420);
      const p = idx.probe(this.pos.x, this.pos.z);
      const g = Number.isFinite(p.ground) ? p.ground : -Infinity;
      if (Number.isFinite(p.solid) && this.pos.y < p.solid && this.pos.y > g) this.crash();
      else if (Number.isFinite(g) && this.pos.y <= g + 0.6 && this.liftT < 2.5) {
        // Just lifted off and sank back a little: keep her in the air.
        this.pos.y = g + 0.6;
        this.pitch = Math.max(this.pitch, 0.15);
      } else if (Number.isFinite(g) && this.pos.y <= g + 0.6) {
        if (this.pitch > -0.25 && Math.abs(this.roll) < 0.4 && this.vy > -8) {
          this.onGround = true;
          this.pos.y = g;
          this.pitch = 0;
          this.hud.status = "Touchdown — S to slow down";
        } else this.crash();
      } else if (this.pos.y < -8) this.crash();
    }
    this.obj!.position.copy(this.pos);
    this.obj!.rotation.set(-this.pitch, this.yaw, this.roll, "YXZ");
    if (this.prop) this.prop.rotation.z += (8 + this.throttle * 60) * dt;
    this.hud.speed = this.v * 3.6;
    this.hud.alt = Math.max(0, this.pos.y);
    this.hud.throttle = this.throttle;
    this.sound.set(70, this.throttle, 0.4 + this.throttle * 0.6);
  }

  private crash() {
    this.crashT = 2.5;
    this.bumpT = 0.6;
    this.hud.crashed = true;
    this.hud.status = "Crashed — back to the runway";
    this.v = 0;
  }

  private sail(dt: number) {
    const thr = THREE.MathUtils.clamp(this.key("w", "arrowup") - this.key("s", "arrowdown") + this.touch.throttle, -1, 1);
    const st = THREE.MathUtils.clamp(this.key("d", "arrowright") - this.key("a", "arrowleft") + this.touch.steer, -1, 1);
    const boost = this.keys.has("shift") ? 1.35 : 1;
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const side = new THREE.Vector3(fwd.z, 0, -fwd.x);
    let vf = this.vel.dot(fwd);
    let vs = this.vel.dot(side);
    vf += (thr > 0 ? 7 * boost : thr < 0 ? 4 : 0) * thr * dt;
    vf *= Math.exp(-dt * (0.18 + Math.abs(vf) * 0.006));
    vs *= Math.exp(-dt * 1.6);
    const steerRate = st * 0.75 * THREE.MathUtils.clamp(Math.abs(vf) / 5, 0.15, 1) * Math.sign(vf || 1);
    this.yaw -= steerRate * dt;
    this.vel.copy(fwd).multiplyScalar(vf).addScaledVector(side, vs);
    const next = this.pos.clone().addScaledVector(this.vel, dt);
    const bow = next.clone().addScaledVector(fwd, 2.6 * Math.sign(vf || 1));
    if (this.navigable(bow.x, bow.z) && this.navigable(next.x, next.z)) {
      this.pos.x = next.x;
      this.pos.z = next.z;
    } else {
      if (this.vel.length() > 4) this.bumpT = 0.3;
      this.vel.multiplyScalar(-0.3);
    }
    const t = this.t;
    const speed = this.vel.length();
    const p = this.index!.probe(this.pos.x, this.pos.z, 50, this.probeA);
    const level = Number.isFinite(p.water) ? p.water : -8.2;
    this.pos.y = level + 0.05 + Math.sin(t * 2.1) * 0.08 + Math.sin(t * 1.3 + this.pos.x * 0.1) * 0.06;
    this.pitch += (Math.min(0.12, vf * 0.006) + Math.sin(t * 1.7) * 0.02 - this.pitch) * Math.min(1, dt * 3);
    this.roll += (-steerRate * 0.25 + Math.sin(t * 1.1) * 0.025 - this.roll) * Math.min(1, dt * 3);
    this.obj!.position.copy(this.pos);
    this.obj!.rotation.set(-this.pitch, this.yaw, this.roll, "YXZ");
    if (this.boatProp) this.boatProp.rotation.z += (6 + Math.abs(thr) * 40) * dt * Math.sign(thr || 1);
    // Foam wake.
    this.wakeClock -= dt;
    if (speed > 2 && this.wakeClock <= 0) {
      this.wakeClock = 0.06;
      let w = this.wake.find((x) => x.life <= 0);
      if (!w && this.wake.length < 70) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: wakeTex(), color: "#ffffff", transparent: true, depthWrite: false }));
        m.rotation.x = -Math.PI / 2;
        m.renderOrder = 3;
        this.engine.scene.add(m);
        w = { m, life: 0 };
        this.wake.push(w);
      }
      if (w) {
        w.life = 1;
        w.m.position.set(this.pos.x - fwd.x * 2.8, level + 0.07, this.pos.z - fwd.z * 2.8);
        w.m.scale.setScalar(1.5);
      }
    }
    for (const w of this.wake) {
      if (w.life <= 0) continue;
      w.life -= dt / 2.5;
      w.m.scale.setScalar(1.5 + (1 - w.life) * 5);
      (w.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, w.life) * 0.7;
      w.m.visible = w.life > 0;
    }
    this.hud.speed = speed * 3.6;
    this.hud.status = Number.isFinite(p.water) ? "On the river" : "Open sea";
    this.sound.set(60, Math.min(1, speed / 28), Math.abs(thr));
  }

  /* ------------------------------------------------------------ cameras */

  /* ---------------------------------------------------------- portraits */

  /** Portrait mode: a close camera on your face (or bust, or full figure) and expressions. */
  portrait: null | "close" | "bust" | "full" = null;
  private portraitOrbit = 0.35;
  private portraitPitch = 0.02;
  setPortrait(shot: null | "close" | "bust" | "full") {
    this.portrait = shot && this.avatar ? shot : null;
    if (this.avatar) this.avatar.headVisible = true;
    if (!this.portrait && this.avatar) this.avatar.headVisible = this.view !== "cockpit";
    this.hud.status = this.portrait ? "📸 Portrait — drag or ←/→ to move round, pick an expression; Esc to leave" : this.hud.status;
    this.onChange?.();
  }
  orbitPortrait(d: number, dp = 0) {
    this.portraitOrbit += d;
    this.portraitPitch = THREE.MathUtils.clamp(this.portraitPitch + dp, -0.5, 0.6);
  }
  /** Your face: smile, grin, smirk, wink, smoulder, pout, surprised (or neutral). */
  get expression(): Expression {
    return this.avatar?.expression ?? "neutral";
  }
  setExpression(e: Expression) {
    if (this.avatar) this.avatar.expression = e;
    this.onChange?.();
  }
  private portraitCamera(dt: number) {
    const cam = this.engine.camera;
    const a = this.avatar!;
    const head = a.joint("head")!;
    head.updateWorldMatrix(true, false);
    const shot = this.portrait!;
    // Aim: the face, the chest, or the middle of the figure; facing where the body faces.
    const face = new THREE.Vector3(0, shot === "close" ? 0.085 : 0.06, 0.04).applyMatrix4(head.matrixWorld);
    const root = a.root.getWorldPosition(new THREE.Vector3());
    const target = shot === "close" ? face : shot === "bust" ? face.clone().lerp(root, 0.22) : face.clone().lerp(root, 0.58);
    const bodyYaw = a.root.parent ? new THREE.Euler().setFromQuaternion(a.root.getWorldQuaternion(new THREE.Quaternion()), "YXZ").y : this.yaw;
    const dist = shot === "close" ? 0.5 : shot === "bust" ? 1.05 : 3.0;
    const yaw = bodyYaw + this.portraitOrbit + this.look.yaw * 0.6;
    const pitch = this.portraitPitch + this.look.pitch * 0.4;
    const want = new THREE.Vector3(target.x + Math.sin(yaw) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, target.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    this.camPos.lerp(want, this.camPos.distanceTo(want) > 3 ? 1 : 1 - Math.exp(-dt * 6));
    cam.position.copy(this.camPos);
    cam.up.copy(UP);
    cam.lookAt(target);
    const fov = shot === "close" ? 28 : shot === "bust" ? 34 : 42;
    cam.fov += (fov - cam.fov) * Math.min(1, dt * 4);
    cam.near = 0.03;
    cam.updateProjectionMatrix();
  }

  private camera(dt: number) {
    const cam = this.engine.camera;
    if (this.portrait && this.avatar?.root.parent) return this.portraitCamera(dt);
    if (cam.near < 0.1) {
      cam.near = 0.1;
      cam.updateProjectionMatrix();
    }
    if (this.mode === "train") return this.trainCamera(dt);
    if (this.mode === "walk") return this.walkCamera(dt);
    const obj = this.obj!;
    const shake = this.bumpT > 0 ? this.bumpT * 0.6 : 0;
    this.bumpT = Math.max(0, this.bumpT - dt);
    const speed = this.hud.speed / 3.6;
    const baseFov = this.view === "cockpit" ? 70 : 62;
    cam.fov += (baseFov + Math.min(16, speed * 0.3) - cam.fov) * Math.min(1, dt * 2);
    cam.updateProjectionMatrix();
    if (this.mode === "horse" && this.view !== "cockpit") return this.horseCamera(dt);
    if (this.cartCine && this.mode === "car" && obj === this.golf.cart && this.view !== "cockpit") {
      // Cinematic: a slow orbit at bumper height, framing the cart against the course.
      this.cineA += dt * 0.22;
      const a = this.yaw + Math.PI * 0.75 + Math.sin(this.cineA) * 1.1;
      const want = new THREE.Vector3(this.pos.x + Math.sin(a) * 7.5, this.pos.y + 1.6 + Math.sin(this.cineA * 0.7) * 0.6, this.pos.z + Math.cos(a) * 7.5);
      this.camPos.lerp(want, this.camPos.distanceTo(want) > 30 ? 1 : 1 - Math.exp(-dt * 2.5));
      cam.position.copy(this.camPos);
      cam.up.copy(UP);
      cam.lookAt(this.pos.x, this.pos.y + 1.1, this.pos.z);
      return;
    }
    if (this.view === "cockpit") {
      const P = this.mode === "car" ? this.loaner?.prof : undefined;
      const seat = P
        ? new THREE.Vector3(...P.eye)
        : this.mode === "horse" ? new THREE.Vector3(0, 2.4, 0.12) : this.mode === "car" ? new THREE.Vector3(-0.4, 1.14, -0.3) : this.mode === "bike" ? new THREE.Vector3(0, 1.62, 0.3) : this.mode === "plane" ? new THREE.Vector3(-0.26, 2.04, 0.78) : new THREE.Vector3(0.45, 1.62, -0.38);
      obj.updateMatrixWorld();
      cam.position.copy(seat).applyMatrix4(obj.matrixWorld);
      const tilt = P ? (P.pose === "bike" ? -0.1 : -0.05) : this.mode === "car" ? -0.05 : this.mode === "bike" ? -0.1 : this.mode === "plane" ? -0.1 : -0.04;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.look.pitch + tilt, Math.PI + this.look.yaw, 0, "YXZ"));
      cam.quaternion.copy(obj.quaternion).multiply(q);
      // Road buzz at speed.
      if (this.mode === "car" || this.mode === "bike") cam.position.y += Math.sin(this.t * 37) * Math.min(0.006, speed * 0.0002);
    } else {
      // Racing-game chase: low and close behind, the vehicle in the lower third.
      const isRoad = this.mode === "car" || this.mode === "bike";
      // Big vehicles (a bus, a fire engine) get the camera further back and higher.
      const P = this.mode === "car" ? this.loaner?.prof : undefined;
      const back = P ? P.chase.back : this.mode === "horse" ? 6.2 : this.mode === "plane" ? 15 : this.mode === "boat" ? 10 : this.mode === "bike" ? 4.6 : 6.2;
      const high = P ? P.chase.high : this.mode === "horse" ? 3.1 : this.mode === "plane" ? 4.2 : this.mode === "boat" ? 3.6 : this.mode === "bike" ? 1.9 : 2.1;
      const dir = new THREE.Vector3(Math.sin(this.yaw + this.look.yaw), 0, Math.cos(this.yaw + this.look.yaw));
      const want = this.pos.clone().addScaledVector(dir, -(back + (isRoad ? Math.min(2.5, speed * 0.05) : 0))).addScaledVector(UP, high - this.look.pitch * 6);
      if (this.mode === "plane") want.addScaledVector(UP, -Math.sin(this.pitch) * back * 0.6);
      // Keep the camera above ground and out of buildings.
      const p = this.index!.probe(want.x, want.z, want.y + 3);
      const floor = Math.max(p.ground, Number.isFinite(p.water) ? p.water : -Infinity) + 0.8;
      if (want.y < floor) want.y = floor;
      if (isRoad && p.solid > want.y - 1 && p.solid < want.y + 60) want.lerp(this.pos.clone().addScaledVector(UP, high + 1), 0.7);
      this.camPos.lerp(want, 1 - Math.exp(-dt * (this.mode === "plane" ? 4 : isRoad ? 7 : 5)));
      cam.position.copy(this.camPos);
      const ahead = this.mode === "plane" ? 22 : isRoad ? 9 + (P ? P.spec.nose - 2.2 : 0) : 8;
      this.camLook.copy(this.pos).addScaledVector(UP, this.mode === "horse" ? 2.1 : this.mode === "plane" ? 1.8 : isRoad ? 1.0 + (P ? Math.max(0, P.chase.high - 2.1) * 0.5 : 0) : 1.4).addScaledVector(this.forward(), ahead);
      cam.up.copy(UP);
      cam.lookAt(this.camLook);
      if (this.mode === "plane") cam.rotateZ(this.roll * 0.4);
      if (this.mode === "bike" || P?.pose === "bike") cam.rotateZ(this.roll * 0.25);
    }
    if (shake) cam.position.add(new THREE.Vector3((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake));
  }

  /**
   * Riding in third person: the camera sits behind and a little to one side (a three-quarter
   * view, so you see the rider's profile and the horse's legs), frames the rider in the upper
   * middle, pulls back as the pace rises, and follows softly. Drag to look round, scroll or
   * pinch to zoom. The cinematic view circles slowly round horse and rider at eye level.
   */
  private horseCamera(dt: number) {
    const cam = this.engine.camera;
    const h = this.horse!;
    const v = Math.abs(h.speed);
    const fwd = this.forward();
    const target = h.root.position.clone().addScaledVector(UP, 1.85).addScaledVector(fwd, 0.15);
    let want: THREE.Vector3;
    let look: THREE.Vector3;
    if (this.view === "window") {
      this.horseCine += dt * (0.16 + v * 0.01);
      const a = this.yaw + Math.PI * 0.5 + Math.sin(this.horseCine) * 1.4;
      const d = 6.5 + Math.sin(this.horseCine * 0.6) * 1.2;
      want = target.clone().add(new THREE.Vector3(Math.sin(a) * d, -0.55 + Math.sin(this.horseCine * 0.8) * 0.5, Math.cos(a) * d));
      look = target.clone().addScaledVector(UP, -0.35).addScaledVector(fwd, Math.min(1.5, v * 0.15));
    } else {
      const dist = (4.6 + Math.min(2.2, v * 0.16)) * this.horseZoom;
      const a = this.yaw + Math.PI + 0.42 + this.look.yaw; // behind, off the left shoulder
      const pitch = THREE.MathUtils.clamp(0.2 + this.look.pitch * 0.6, -0.15, 1.1);
      want = target.clone().add(new THREE.Vector3(Math.sin(a) * Math.cos(pitch) * dist, Math.sin(pitch) * dist + 0.25, Math.cos(a) * Math.cos(pitch) * dist));
      look = target.clone().addScaledVector(fwd, 1.2 + Math.min(2, v * 0.2)).addScaledVector(UP, -0.15);
    }
    // Stay above the ground and out of walls.
    const p = this.index!.probe(want.x, want.z, want.y + 3);
    const floor = Math.max(p.ground, Number.isFinite(p.water) ? p.water : -Infinity) + 0.5;
    if (want.y < floor) want.y = floor;
    this.camPos.lerp(want, this.camPos.distanceTo(want) > 25 ? 1 : 1 - Math.exp(-dt * (this.view === "window" ? 2.5 : 4.5)));
    cam.position.copy(this.camPos);
    if (this.bumpT > 0) cam.position.add(new THREE.Vector3((Math.random() - 0.5) * this.bumpT * 0.3, (Math.random() - 0.5) * this.bumpT * 0.4, 0));
    cam.up.copy(UP);
    cam.lookAt(look);
    const fov = this.view === "window" ? 44 : 58 + Math.min(10, v * 0.6);
    cam.fov += (fov - cam.fov) * Math.min(1, dt * 2);
    cam.updateProjectionMatrix();
  }

  private trainCamera(dt: number) {
    const cam = this.engine.camera;
    const s = this.life.train.rideState;
    this.pos.set(s.x, RAIL.y, RAIL.z);
    this.hud.speed = s.v * 3.6;
    this.hud.status = this.life.train.status;
    this.sound.set(38, Math.min(1, s.v / 13), s.v > 0.5 ? 0.6 : 0.2);
    const d = s.dir;
    let pos: THREE.Vector3;
    let look: THREE.Vector3;
    if (this.view !== "aisle" || !s.visible) {
      if (this.coachIn) this.coachIn.group.visible = false;
      this.life.train.insideCoach = false;
    }
    if (!s.visible) {
      // Waiting by the tunnel mouth for the next run.
      const x = d > 0 ? RAIL.x0 + 16 : RAIL.x1 - 16;
      pos = new THREE.Vector3(x, RAIL.y + 3.6, RAIL.z + 7);
      look = new THREE.Vector3(d > 0 ? RAIL.x0 : RAIL.x1, RAIL.y + 2, RAIL.z);
      this.hud.status = "Waiting at the tunnel portal · train due";
    } else if (this.view === "window") {
      // A window seat in the second coach, looking out over the city.
      const x = s.x - d * s.coach;
      pos = new THREE.Vector3(x, RAIL.y + 2.62 + Math.sin(this.t * 7.3) * 0.006 * Math.min(1, s.v / 5), RAIL.z - 0.7);
      look = new THREE.Vector3(x + d * 2, RAIL.y + 2.25, RAIL.z - 30);
    } else if (this.view === "aisle") {
      // Walk the saloon coach: W/S along the aisle, A/D or drag to look round.
      if (!this.coachIn) {
        this.coachIn = new CoachInterior();
        this.engine.scene.add(this.coachIn.group);
      }
      const ci = this.coachIn;
      ci.group.visible = true;
      this.life.train.insideCoach = true;
      ci.group.position.set(s.x - d * s.coachFront, RAIL.y, RAIL.z);
      ci.group.rotation.y = d > 0 ? 0 : Math.PI;
      ci.update(dt, this.engine.night);
      const fIn = this.key("w", "arrowup") - this.key("s", "arrowdown") + this.touch.throttle;
      const tIn = this.key("d", "arrowright") - this.key("a", "arrowleft") + this.touch.steer;
      this.aisle.yaw -= tIn * dt * 1.8;
      const hd = this.aisle.yaw + this.look.yaw;
      const step = THREE.MathUtils.clamp(fIn, -1, 1) * dt * 1.5;
      [this.aisle.x, this.aisle.z] = CoachInterior.clamp(this.aisle.x + Math.cos(hd) * step, this.aisle.z - Math.sin(hd) * step);
      this.fpBob += Math.abs(step) * 1.2;
      const sway = Math.sin(this.t * 1.7) * 0.004 * Math.min(1, s.v / 8);
      const local = new THREE.Vector3(this.aisle.x, 1.15 + 1.62 + Math.sin(this.fpBob * Math.PI * 2) * 0.02, this.aisle.z);
      ci.group.updateMatrixWorld();
      pos = local.applyMatrix4(ci.group.matrixWorld);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.look.pitch, -Math.PI / 2 + hd, sway, "YXZ"));
      cam.position.copy(pos);
      this.camPos.copy(pos);
      cam.quaternion.copy(ci.group.quaternion).multiply(q);
      cam.up.copy(UP);
      if (this.carriage) this.carriage.group.visible = false;
      this.hud.status = `Saloon coach · W/S walk the aisle · A/D or drag to look · ${this.life.train.status}`;
      return;
    } else if (this.view === "cockpit") {
      // The driver leaning out of the cab: beside the boiler, looking down the line.
      const x = s.x - d * 6.2;
      pos = new THREE.Vector3(x, RAIL.y + 3.7, RAIL.z + d * 1.05);
      look = new THREE.Vector3(x + d * 40, RAIL.y + 2.2, RAIL.z + d * 0.2);
    } else {
      pos = new THREE.Vector3(s.x - d * 22, RAIL.y + 7.5, RAIL.z + 10);
      look = new THREE.Vector3(s.x - d * 4, RAIL.y + 2, RAIL.z);
    }
    const k = 1 - Math.exp(-dt * 6);
    this.camPos.lerp(pos, this.camPos.distanceTo(pos) > 40 || this.view === "window" ? 1 : k);
    cam.position.copy(this.camPos);
    cam.up.copy(UP);
    cam.lookAt(look);
    // The compartment is built around the seat and turns with the carriage, not with your gaze.
    const inside = s.visible && this.view === "window";
    if (inside && !this.carriage) {
      this.carriage = new Carriage();
      this.engine.scene.add(this.carriage.group);
    }
    if (this.carriage) {
      this.carriage.group.visible = inside;
      if (inside) {
        this.carriage.group.position.copy(cam.position);
        this.carriage.group.quaternion.copy(cam.quaternion);
        this.carriage.setNight(this.engine.night);
      }
    }
    cam.rotateY(this.look.yaw);
    cam.rotateX(this.look.pitch);
    if (s.visible && this.view === "cockpit") cam.rotateZ(Math.sin(this.t * 3.1) * 0.006 * Math.min(1, s.v / 6));
    // Window seat: the carriage rocks gently and jolts over rail joints.
    if (s.visible && this.view === "window") {
      const m = Math.min(1, s.v / 8);
      const roll = (Math.sin(this.t * 1.7) * 0.004 + Math.sin(this.t * 0.6) * 0.003) * m;
      const jolt = (Math.abs(Math.sin(this.t * 6.5 * Math.max(0.3, m))) > 0.985 ? 0.012 : 0) * m;
      cam.rotateZ(roll);
      cam.position.y += jolt;
      if (this.carriage) {
        this.carriage.group.rotateZ(roll);
        this.carriage.group.position.y += jolt;
      }
    }
  }
}

let WAKE: THREE.Texture | null = null;
function wakeTex() {
  return (WAKE ??= softTexture(64));
}
