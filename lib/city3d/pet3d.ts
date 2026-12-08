/**
 * Your pet: a golden retriever puppy (Bruno, in a black hoodie and a
 * backwards cap), a grey tabby kitten (Mochi, with a bell) or a panda cub
 * (Bao, in round glasses). Real shell-textured fur, big glossy eyes that
 * blink (the puppy winks when you wave), a tongue that comes out when
 * panting after a run, and springy ears and tail.
 *
 * Motion is smoothed end to end: the follow target is filtered, speed and
 * turning are rate-limited, gaits (walk → trot → gallop, the panda's waddle)
 * blend by speed, and sitting/lying blend in and out with eased weights.
 */
import * as THREE from "three";
import { at } from "./parts";
import { figureMaterial, paint, type Surf } from "./avatar3d";
import { furShells, mergeAttrs, setFur, type FurOpts } from "./fur3d";

export type PetKind = "dog" | "cat" | "panda";

const FUR: Surf = [0.85, 0, 0.3];
const NOSE: Surf = [0.3, 0, 0];
const EYE: Surf = [0.04, 0.35, 0];
const CLOTH: Surf = [0.9, 0, 0.7];
const METAL: Surf = [0.25, 1, 0];
const TONGUE: Surf = [0.35, 0, -1];

interface Owner {
  x: number;
  y: number;
  z: number;
  yaw: number;
  v: number;
  state: string;
}

interface Ground {
  probe(x: number, z: number, maxY?: number): { ground: number };
}

/** A damped spring (secondary motion for ears and tail). */
class Spring {
  x = 0;
  v = 0;
  constructor(private k = 60, private c = 9) {}
  step(target: number, dt: number) {
    this.v += (this.k * (target - this.x) - this.c * this.v) * dt;
    this.x += this.v * dt;
    return this.x;
  }
}

const PETS: Record<PetKind, { name: string; fur: FurOpts; furLen: number }> = {
  dog: { name: "Bruno", fur: { shells: 22, density: 520, gravity: 0.45, thickness: 0.44 }, furLen: 0.03 },
  cat: { name: "Mochi", fur: { shells: 18, density: 820, gravity: 0.25, thickness: 0.4 }, furLen: 0.014 },
  panda: { name: "Bao", fur: { shells: 22, density: 460, gravity: 0.3, thickness: 0.46 }, furLen: 0.032 },
};

export class Pet {
  root = new THREE.Group();
  pos = new THREE.Vector3();
  yaw = 0;
  v = 0;
  readonly name: string;
  private j: Record<string, THREE.Object3D> = {};
  private goal = new THREE.Vector2();
  private phase = 0;
  private t = 0;
  private idleT = 0;
  private trickT = -1;
  private sit = 0;
  private curl = 0;
  private energy = 0;
  private blinkT = 2;
  private blink = 0;
  private wink = 0;
  private yawRate = 0;
  private ears = [new Spring(70, 7), new Spring(70, 7)];
  private tail = new Spring(40, 6);
  private headLag = new Spring(90, 14);
  private dims: { hip: number; leg: number };

  constructor(readonly kind: PetKind, opts: { outfit?: boolean } = {}) {
    const spec = PETS[kind];
    this.name = spec.name;
    const dog = kind === "dog", cat = kind === "cat", panda = kind === "panda";
    const outfit = opts.outfit ?? true;
    const base: Record<string, THREE.BufferGeometry[]> = {};
    const fur: Record<string, THREE.BufferGeometry[]> = {};
    const J = (name: string, parent: THREE.Object3D, x: number, y: number, z: number) => {
      const o = new THREE.Group();
      o.position.set(x, y, z);
      parent.add(o);
      this.j[name] = o;
      base[name] = [];
      fur[name] = [];
      return o;
    };
    /** Add a part; `len` > 0 grows fur on it (scaled by the coat length). */
    const add = (joint: string, g: THREE.BufferGeometry, c: string, s: Surf, len: number, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => {
      g.scale(sx, sy, sz);
      if (rx) g.rotateX(rx);
      if (ry) g.rotateY(ry);
      if (rz) g.rotateZ(rz);
      const p = setFur(paint(at(g, x, y, z), c, s), len * spec.furLen);
      base[joint].push(p);
      if (len > 0) fur[joint].push(p);
    };
    const sph = (r: number, w = 22, h = 16) => new THREE.SphereGeometry(r, w, h);
    /** Shorten the fur on the last part added to a joint where fn(x, y, z) < 1 (faces, under clothes). */
    const fade = (joint: string, fn: (x: number, y: number, z: number) => number) => {
      const g = base[joint][base[joint].length - 1];
      const p = g.getAttribute("position"), f = g.getAttribute("fur");
      for (let i = 0; i < p.count; i++) f.setX(i, f.getX(i) * THREE.MathUtils.clamp(fn(p.getX(i), p.getY(i), p.getZ(i)), 0, 1));
    };
    const smooth = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);
    const cap = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 6, 14);

    // Coats.
    const A = dog ? "#d9a35e" : cat ? "#8c8782" : "#f1ede4"; // main
    const B = dog ? "#f2d6a6" : cat ? "#f2eee7" : "#f6f3ec"; // chest, muzzle, socks
    const D = dog ? "#b7803f" : cat ? "#4f4a46" : "#18181a"; // ears / stripes / panda black
    const LEG = panda ? D : A;
    const hip = dog ? 0.36 : cat ? 0.2 : 0.3;
    const leg = dog ? 0.15 : cat ? 0.095 : 0.12;
    const S = dog ? 1 : cat ? 0.6 : 1.05;
    this.dims = { hip, leg };

    // Body: rounder and shorter than an adult — they're young.
    const body = J("body", this.root, 0, hip, 0);
    const underHoodie = (_x: number, _y: number, z: number) => (dog && outfit ? 0.06 + 0.94 * smooth(-0.05, -0.14, z) : 1);
    add("body", sph(0.16 * S), A, FUR, 1, 0, 0.01 * S, 0, 1.0, 0.95, panda ? 1.35 : 1.6);
    fade("body", underHoodie);
    add("body", sph(0.14 * S), B, FUR, 1, 0, -0.03 * S, 0.12 * S, 0.95, 0.95, 1.0); // chest
    fade("body", underHoodie);
    if (panda) {
      add("body", sph(0.165 * S), D, FUR, 1, 0, 0.04 * S, 0.1 * S, 1.06, 0.7, 0.55); // black shoulder band
      add("body", sph(0.14 * S), A, FUR, 1, 0, 0.02 * S, -0.12 * S, 1.02, 0.95, 1.0);
    }
    if (cat)
      for (let k = -3; k <= 3; k++) {
        const z = k * 0.045, rz = 0.16 * S * Math.sqrt(Math.max(0, 1 - (z / (0.26 * S)) ** 2));
        add("body", new THREE.TorusGeometry(rz + 0.004, 0.01, 6, 22, Math.PI * 0.8), D, FUR, 1, 0, 0.012 * S, z, 1, 0.95, 1, 0, 0, Math.PI * 0.1);
      }
    if (dog && outfit) {
      // Black hoodie over the chest and back, white bone on the chest, the hood bunched behind the neck.
      add("body", sph(0.168, 26, 18), "#141416", CLOTH, 0, 0, 0.02, 0.08, 1.05, 1.0, 1.05);
      add("body", new THREE.TorusGeometry(0.1, 0.035, 10, 24), "#141416", CLOTH, 0, 0, 0.13, 0.16, 1.1, 0.8, 1, Math.PI / 2 - 0.5);
      for (const s of [-1, 1]) {
        add("body", sph(0.012, 10, 8), "#f2f2f2", CLOTH, 0, s * 0.018, -0.02, 0.24, 1, 1, 0.5);
        add("body", sph(0.012, 10, 8), "#f2f2f2", CLOTH, 0, s * 0.018, -0.045, 0.235, 1, 1, 0.5);
      }
      add("body", new THREE.BoxGeometry(0.04, 0.012, 0.006), "#f2f2f2", CLOTH, 0, 0, -0.032, 0.238, 1, 1, 1, 0, Math.PI / 2, 0);
      for (const s of [-1, 1]) add("body", new THREE.CylinderGeometry(0.004, 0.004, 0.08, 6), "#e8e8e8", CLOTH, 0, s * 0.03, 0.02, 0.2); // drawstrings
    }

    // Neck and head (big, round, puppy-proportioned).
    const neck = J("neck", body, 0, 0.07 * S, 0.2 * S);
    add("neck", cap(0.08 * S, 0.08 * S), panda ? D : A, FUR, 1, 0, 0.04 * S, 0.0, 1, 1, 1, -0.5);
    if (cat) add("neck", new THREE.TorusGeometry(0.052, 0.007, 8, 24), "#c8243a", CLOTH, 0, 0, 0.01, 0.0, 1, 1, 1, Math.PI / 2 - 0.5);
    if (cat) add("neck", sph(0.012, 12, 10), "#e3b547", METAL, 0, 0, -0.045, 0.035);
    J("head", neck, 0, 0.13 * S, 0.04 * S);
    const hr = (dog ? 0.125 : cat ? 0.082 / 0.6 : 0.13) * S; // head radius
    add("head", sph(hr, 28, 22), A, FUR, 1, 0, 0, 0, 1.06, 0.98, 1.0);
    // Short fur on the face so the eyes stay clear; none under the cap.
    fade("head", (_x, y, z) => (1 - 0.8 * smooth(0.25 * hr, 0.7 * hr, z)) * (dog && outfit ? 1 - 0.95 * smooth(0.15 * hr, 0.35 * hr, y) : 1));
    // Muzzle, nose, mouth.
    if (dog) {
      add("head", sph(0.062, 20, 14), B, FUR, 0.3, 0, -0.04, 0.1, 1.05, 0.82, 1.0);
      add("head", sph(0.026, 16, 12), "#1c1715", NOSE, 0, 0, -0.012, 0.162, 1.3, 0.95, 0.9);
    } else if (cat) {
      add("head", sph(0.04, 16, 12), B, FUR, 0.4, 0, -0.03, 0.08, 1.25, 0.78, 0.8);
      add("head", sph(0.01, 10, 8), "#d98b8b", NOSE, 0, 0, -0.012, 0.115, 1.4, 0.9, 0.9);
    } else {
      add("head", sph(0.06, 20, 14), B, FUR, 0.3, 0, -0.045, 0.1, 1.1, 0.8, 1.0);
      add("head", sph(0.024, 16, 12), "#1a1a1c", NOSE, 0, 0, -0.02, 0.155, 1.35, 0.85, 0.9);
    }
    // Jaw (opens to pant) with the tongue.
    const mz = dog ? 0.12 : cat ? 0.08 : 0.115;
    J("jaw", this.j.head, 0, dog ? -0.065 : cat ? -0.045 : -0.07, dog ? 0.05 : 0.04);
    add("jaw", sph(dog ? 0.05 : cat ? 0.03 : 0.048, 16, 12), B, FUR, 0.25, 0, -0.008, mz - 0.07, 1.0, 0.5, 1.15);
    add("jaw", cap(dog ? 0.022 : 0.012, dog ? 0.04 : 0.02), "#e27f8f", TONGUE, 0, 0, 0.0, mz - 0.03, 1.2, 0.45, 1, Math.PI / 2 - 0.25);
    // Eyes: big, dark and glossy with a catchlight; eyelids that blink.
    const er = dog ? 0.027 : cat ? 0.022 : 0.024;
    const iris = dog ? "#2b1a0f" : cat ? "#8fae3a" : "#24160e";
    for (const s of [-1, 1]) {
      const side = s < 0 ? "L" : "R";
      const ex = s * (dog ? 0.055 : cat ? 0.042 : 0.058), ey = dog ? 0.025 : cat ? 0.02 : 0.02, ez = hr * (dog ? 0.86 : cat ? 0.86 : 0.84);
      if (panda) add("head", sph(0.045, 18, 14), D, FUR, 0.5, ex * 1.05, ey - 0.008, ez - 0.012, 0.9, 1.3, 0.55, 0, 0, s * -0.55); // eye patches
      add("head", sph(er, 20, 16), iris, EYE, 0, ex, ey, ez);
      if (cat) add("head", sph(er * 0.45, 10, 8), "#0d0d0d", EYE, 0, ex, ey, ez + er * 0.62, 0.35, 1.1, 0.4);
      add("head", sph(er * 0.22, 8, 6), "#ffffff", EYE, 0, ex + s * -er * 0.25, ey + er * 0.35, ez + er * 0.85); // catchlight
      J("lid" + side, this.j.head, ex, ey, ez);
      add("lid" + side, new THREE.SphereGeometry(er * 1.12, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), panda ? D : A, FUR, 0.15);
      // Brows that give expression.
      if (!panda) add("head", new THREE.CapsuleGeometry(0.008, 0.02, 4, 8), dog ? "#c58d4a" : D, FUR, 0.5, ex, ey + er * 1.45, ez - 0.004, 1, 1, 1, 0, 0, Math.PI / 2 + s * 0.2);
    }
    // Ears on springy joints.
    for (const s of [-1, 1]) {
      const side = s < 0 ? "L" : "R";
      if (dog) {
        J("ear" + side, this.j.head, s * 0.095, 0.06, -0.01);
        add("ear" + side, sph(0.06, 18, 14), "#c18a46", FUR, 1.3, s * 0.012, -0.06, 0, 0.42, 1.25, 0.85, 0, 0, s * 0.2);
      } else if (cat) {
        J("ear" + side, this.j.head, s * 0.06, 0.075, -0.005);
        add("ear" + side, new THREE.ConeGeometry(0.035, 0.065, 4, 1), A, FUR, 0.5, 0, 0.028, 0, 1, 1, 0.45, 0, Math.PI / 4, s * -0.25);
        add("ear" + side, new THREE.ConeGeometry(0.022, 0.045, 4, 1), "#e6a9ad", NOSE, 0, 0, 0.022, 0.008, 1, 1, 0.3, 0, Math.PI / 4, s * -0.25);
      } else {
        J("ear" + side, this.j.head, s * 0.1, 0.1, -0.02);
        add("ear" + side, sph(0.042, 16, 12), D, FUR, 1, 0, 0.01, 0, 1, 1, 0.6);
      }
    }
    if (cat) for (const s of [-1, 1]) for (const k of [-1, 0, 1]) add("head", new THREE.CylinderGeometry(0.0008, 0.0004, 0.09, 4), "#f6f6f6", NOSE, 0, s * 0.07, -0.03 + k * 0.007, 0.09, 1, 1, 1, 0, 0, s * (Math.PI / 2 + k * 0.12)); // whiskers
    // Accessories: the puppy's backwards cap; the panda's round glasses.
    if (dog && outfit) {
      add("head", new THREE.SphereGeometry(0.128, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.42), "#d9d0bd", CLOTH, 0, 0, 0.02, -0.01, 1.08, 0.95, 1.05, -0.15);
      add("head", new THREE.CylinderGeometry(0.11, 0.11, 0.008, 28, 1, false, -Math.PI / 2, Math.PI), "#cfc5b0", CLOTH, 0, 0, 0.055, -0.1, 0.9, 1, 1.1, -0.25);
      add("head", new THREE.BoxGeometry(0.05, 0.03, 0.004), "#141416", CLOTH, 0, 0, 0.07, -0.118, 1, 1, 1, -0.3); // strap gap
      add("head", sph(0.008, 8, 6), "#3a3a3a", CLOTH, 0, 0.098, 0.065, 0.03, 0.4, 1, 1); // paw-print dot on the side
    }
    if (panda && outfit) {
      for (const s of [-1, 1]) add("head", new THREE.TorusGeometry(0.036, 0.0035, 8, 32), "#2a2a2a", METAL, 0, s * 0.058, 0.02, 0.142, 1.1, 0.9, 1, 0, s * 0.12, 0);
      add("head", new THREE.BoxGeometry(0.035, 0.004, 0.004), "#2a2a2a", METAL, 0, 0, 0.03, 0.148);
      for (const s of [-1, 1]) add("head", new THREE.BoxGeometry(0.004, 0.004, 0.12), "#2a2a2a", METAL, 0, s * 0.1, 0.03, 0.07);
    }
    // Tail.
    let parent: THREE.Object3D = body;
    const tl = dog ? 0.07 : cat ? 0.06 : 0.03;
    const segs = panda ? 1 : 5;
    for (let k = 0; k < segs; k++) {
      const name = "tail" + k;
      J(name, parent, 0, k === 0 ? 0.06 * S : 0, k === 0 ? -0.23 * S : -tl);
      const r = panda ? 0.035 : (dog ? 0.025 : 0.016) * (1 - k * 0.1);
      add(name, panda ? sph(r, 12, 10) : cap(r, tl), dog ? (k > 2 ? B : A) : cat ? (k % 2 ? D : A) : A, FUR, dog ? 1.5 : 1, 0, 0, -tl / 2, 1, 1, 1, Math.PI / 2);
      parent = this.j[name];
    }
    // Chunky legs and big paws.
    for (const [nm, x, z, front] of [
      ["FL", -1, 1, true],
      ["FR", 1, 1, true],
      ["BL", -1, -1, false],
      ["BR", 1, -1, false],
    ] as [string, number, number, boolean][]) {
      J("up" + nm, body, x * 0.085 * S, -0.03 * S, z * (panda ? 0.15 : 0.17) * S);
      add("up" + nm, cap((front ? 0.05 : 0.06) * S, leg * 0.7), dog && outfit && front ? "#141416" : LEG, dog && outfit && front ? CLOTH : FUR, dog && outfit && front ? 0 : 1, 0, -leg / 2, 0);
      J("lo" + nm, this.j["up" + nm], 0, -leg, 0);
      add("lo" + nm, cap(0.04 * S, leg * 0.75), LEG, FUR, 0.7, 0, -leg / 2, 0);
      J("paw" + nm, this.j["lo" + nm], 0, -leg, 0);
      add("paw" + nm, sph(0.048 * S, 16, 12), cat ? B : LEG, FUR, 0.5, 0, -0.008 * S, 0.018 * S, 1.05, 0.6, 1.3);
      add("paw" + nm, sph(0.02 * S, 10, 8), panda ? "#2c2c30" : "#3b2a26", NOSE, 0, 0, -0.03 * S, -0.005, 1.2, 0.35, 1); // pad
    }

    // One base mesh (solid coat, shadows) and one instanced shell stack per joint.
    const mat = figureMaterial();
    for (const name in base) {
      if (base[name].length) {
        const m = new THREE.Mesh(mergeAttrs(base[name], { position: { size: 3, fill: 0 }, normal: { size: 3, fill: 0 }, color: { size: 3, fill: 1 }, surf: { size: 3, fill: 0.8 } }), mat);
        m.castShadow = true;
        this.j[name].add(m);
      }
      if (fur[name].length) this.j[name].add(furShells(mergeAttrs(fur[name], { position: { size: 3, fill: 0 }, normal: { size: 3, fill: 0 }, color: { size: 3, fill: 1 }, fur: { size: 1, fill: 0 } }), spec.fur));
    }
    this.j.lidL.rotation.x = this.j.lidR.rotation.x = -1.5;
  }

  place(x: number, y: number, z: number, yaw: number) {
    this.pos.set(x, y, z);
    this.goal.set(x, z);
    this.yaw = yaw;
    this.v = 0;
    this.root.position.copy(this.pos);
    this.root.rotation.set(0, yaw, 0);
  }

  /** G: the puppy spins, the kitten stretches, the panda rolls over. */
  trick() {
    this.trickT = 0;
  }

  update(dt: number, o: Owner, ground?: Ground) {
    dt = Math.min(dt, 0.05);
    this.t += dt;
    const dog = this.kind === "dog", cat = this.kind === "cat";
    // Target: beside you (dog on the right, kitten trailing, panda on the left), smoothed.
    const fx = Math.sin(o.yaw), fz = Math.cos(o.yaw), rx = -fz, rz = fx;
    const side = dog ? 0.85 : cat ? 0.6 : -0.85, back = dog ? 0.2 : cat ? 0.55 : 0.3;
    const tx = o.x + rx * side - fx * back, tz = o.z + rz * side - fz * back;
    if (Math.hypot(tx - this.pos.x, tz - this.pos.z) > 16) {
      this.place(tx, o.y, tz, o.yaw);
      return;
    }
    this.goal.x += (tx - this.goal.x) * Math.min(1, dt * 5);
    this.goal.y += (tz - this.goal.y) * Math.min(1, dt * 5);
    // Steering: match your velocity, plus a correction towards the spot beside you.
    const max = dog ? 8.5 : cat ? 7.5 : 7;
    let vx = fx * o.v + (this.goal.x - this.pos.x) * 2.2;
    let vz = fz * o.v + (this.goal.y - this.pos.z) * 2.2;
    const sp = Math.hypot(vx, vz);
    if (sp > max) {
      vx *= max / sp;
      vz *= max / sp;
    }
    const want = sp < 0.12 ? 0 : Math.min(max, sp);
    const target = want > 0 ? Math.atan2(vx, vz) : this.yaw + Math.atan2(Math.sin(o.yaw - this.yaw), Math.cos(o.yaw - this.yaw)) * 0.6;
    let d = target - this.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const rate = THREE.MathUtils.clamp(d * 6, -7, 7);
    this.yawRate += (rate - this.yawRate) * Math.min(1, dt * 10);
    this.yaw += this.yawRate * dt;
    // Slow down while still turning towards where it wants to go.
    const align = want > 0 ? Math.max(0.2, Math.cos(d)) : 1;
    const accel = want * align > this.v ? 6 : 9; // m/s²
    this.v += THREE.MathUtils.clamp(want * align - this.v, -accel * dt, accel * dt);
    this.pos.x += Math.sin(this.yaw) * this.v * dt;
    this.pos.z += Math.cos(this.yaw) * this.v * dt;
    const ox = this.pos.x - o.x, oz = this.pos.z - o.z, od = Math.hypot(ox, oz);
    if (od < 0.42 && od > 1e-3) {
      this.pos.x = o.x + (ox / od) * 0.42;
      this.pos.z = o.z + (oz / od) * 0.42;
    }
    const g = ground?.probe(this.pos.x, this.pos.z, o.y + 1.2).ground;
    const gy = g !== undefined && Number.isFinite(g) && Math.abs(g - o.y) < 1.5 ? g : o.y;
    this.pos.y += (gy - this.pos.y) * Math.min(1, dt * 10);
    this.root.position.copy(this.pos);
    this.root.rotation.set(0, this.yaw, 0);

    // Resting and panting.
    const moving = this.v > 0.25;
    this.idleT = moving ? 0 : this.idleT + dt;
    this.energy = THREE.MathUtils.clamp(this.energy + (this.v > 3 ? dt * 0.25 : -dt * 0.06), 0, 1);
    const ease = (x: number) => x * x * (3 - 2 * x);
    const sitWant = !moving && (this.idleT > (dog ? 1.0 : 0.6) || o.state === "sit") ? 1 : 0;
    this.sit += (sitWant - this.sit) * Math.min(1, dt * 2.5);
    const curlWant = !moving && (o.state === "sit" || (!dog && this.idleT > 10)) ? 1 : 0;
    this.curl += (curlWant - this.curl) * Math.min(1, dt * 1.5);
    // Blinks; the puppy winks when you wave.
    this.blinkT -= dt;
    if (this.blinkT < 0) {
      this.blink = 1;
      this.blinkT = 2.5 + Math.random() * 4;
    }
    this.blink = Math.max(0, this.blink - dt * 7);
    const winkWant = dog && o.state === "wave" ? 1 : 0;
    this.wink += (winkWant - this.wink) * Math.min(1, dt * 6);
    this.pose(dt, o, ease(this.sit), ease(this.curl));
  }

  private pose(dt: number, o: Owner, sk0: number, ck: number) {
    const dog = this.kind === "dog", cat = this.kind === "cat", panda = this.kind === "panda";
    const { hip, leg } = this.dims;
    const v = this.v;
    // Gait weights blend smoothly with speed.
    const gal = THREE.MathUtils.smoothstep(v, dog ? 3.8 : 3, dog ? 5.2 : 4.2) * (panda ? 0.4 : 1);
    const stride = THREE.MathUtils.lerp(dog ? 0.55 : cat ? 0.35 : 0.45, dog ? 1.2 : 0.8, gal);
    this.phase += ((v * dt) / stride) * Math.PI * 2;
    const φ = this.phase;
    const A = Math.min(1, v / (dog ? 1.6 : 1.2)) * THREE.MathUtils.lerp(0.55, 0.85, gal);
    const r: Record<string, [number, number, number]> = {};
    const offTrot: Record<string, number> = { FL: 0, BR: 0, FR: Math.PI, BL: Math.PI };
    const offGal: Record<string, number> = { FL: 0, FR: 0.4, BL: Math.PI, BR: Math.PI + 0.4 };
    for (const k of ["FL", "FR", "BL", "BR"]) {
      const ph = φ + THREE.MathUtils.lerp(offTrot[k], offGal[k], gal);
      const s = Math.sin(ph), c = Math.cos(ph);
      const lift = Math.max(0, c);
      r["up" + k] = [-A * s, 0, panda ? 0.05 * (k[1] === "L" ? 1 : -1) : 0];
      r["lo" + k] = [(k[0] === "F" ? 1.3 : 0.9) * A * lift, 0, 0];
      r["paw" + k] = [-(k[0] === "F" ? 0.6 : 0.4) * A * lift, 0, 0];
    }
    const bob = THREE.MathUtils.lerp(Math.abs(Math.sin(φ)) * 0.012 * Math.min(1, v), Math.sin(φ) * 0.04, gal);
    let bodyX = gal * Math.cos(φ) * 0.1, bodyZ = panda ? Math.sin(φ) * 0.09 * Math.min(1, v) : 0;
    let hipY = hip + bob;
    // Sit: haunches down, front legs straight, chest up.
    const sk = sk0 * (1 - ck);
    const mix = (key: string, val: number, w: number) => (r[key] = [THREE.MathUtils.lerp(r[key]?.[0] ?? 0, val, w), r[key]?.[1] ?? 0, r[key]?.[2] ?? 0]);
    if (sk > 0.001) {
      for (const k of ["BL", "BR"]) {
        mix("up" + k, -1.35, sk);
        mix("lo" + k, 2.4, sk);
        mix("paw" + k, -1.0, sk);
      }
      for (const k of ["FL", "FR"]) {
        mix("up" + k, 0.5, sk);
        mix("lo" + k, -0.1, sk);
        mix("paw" + k, -0.4, sk);
      }
      bodyX = THREE.MathUtils.lerp(bodyX, panda ? -0.9 : -0.55, sk);
      hipY = THREE.MathUtils.lerp(hipY, hip * (panda ? 0.62 : 0.78), sk);
    }
    if (ck > 0.001) {
      for (const k of ["FL", "FR", "BL", "BR"]) {
        const front = k[0] === "F";
        mix("up" + k, front ? -1.45 : 1.3, ck);
        mix("lo" + k, front ? 0.1 : -2.3, ck);
      }
      bodyX = THREE.MathUtils.lerp(bodyX, 0, ck);
      bodyZ = THREE.MathUtils.lerp(bodyZ, cat ? 0.3 : 0, ck);
      hipY = THREE.MathUtils.lerp(hipY, leg * 0.6, ck);
    }
    // Tricks.
    let spin = 0;
    if (this.trickT >= 0) {
      this.trickT += dt;
      const dur = dog ? 1.2 : cat ? 1.6 : 2.0;
      const k = Math.min(1, this.trickT / dur), e = k * k * (3 - 2 * k);
      if (dog) {
        spin = e * Math.PI * 2;
        hipY += Math.sin(k * Math.PI) * 0.16;
      } else if (cat) {
        const st = Math.sin(k * Math.PI);
        mix("upFL", -1.25, st);
        mix("upFR", -1.25, st);
        bodyX = THREE.MathUtils.lerp(bodyX, 0.35, st);
      } else {
        bodyZ = e * Math.PI * 2; // roly-poly
        hipY = THREE.MathUtils.lerp(hipY, hip * 0.8, Math.sin(k * Math.PI));
      }
      if (k >= 1) this.trickT = -1;
    }
    // Tail and ears: springs driven by motion.
    const wagF = dog ? (v > 0.3 ? 13 : 8) : 1.2;
    const wag = Math.sin(this.t * wagF) * (dog ? 0.5 + this.energy * 0.2 : 0.18) * (1 - ck * 0.7);
    const tailY = this.tail.step(wag - this.yawRate * 0.15, dt);
    const segs = panda ? 1 : 5;
    for (let k = 0; k < segs; k++) {
      const up = dog ? (k === 0 ? 0.75 : 0.12) * (1 - sk * 0.7) : cat ? (k === 0 ? 1.15 - ck * 1.4 : k === segs - 1 ? -0.55 : 0.08 - ck * 0.25) : 0.3;
      r["tail" + k] = [up, tailY * (dog ? 0.4 : 0.6) * (k + 1) * 0.5 + (cat ? ck * 0.55 * k : 0), 0];
    }
    const bounce = gal * Math.sin(φ) * 0.5 + Math.abs(Math.sin(φ)) * 0.25 * Math.min(1, v);
    const earBase = dog ? 0.05 : cat ? 0 : 0;
    ["L", "R"].forEach((s, i) => {
      const e = this.ears[i].step(bounce + (i ? -1 : 1) * this.yawRate * 0.12, dt);
      r["ear" + s] = dog ? [earBase - e * 0.5, 0, (i ? -1 : 1) * e * 0.25] : [e * 0.15, 0, (i ? -1 : 1) * Math.sin(this.t * 0.9 + i) * 0.04];
    });
    // Head: steadies against the body bob, looks up at you when sitting, tilts cutely.
    const lag = this.headLag.step(-bodyX * 0.5 - bob * 1.5, dt);
    const look = sk * 0.4;
    r.neck = [0.12 - look - ck * 0.55, Math.sin(this.t * 0.35) * 0.3 * (1 - Math.min(1, v)) * (1 - ck), 0];
    r.head = [-0.08 + lag + look * 0.3, 0, Math.sin(this.t * 0.6) * 0.14 * sk];
    if (o.state === "wave" || o.state === "dance") r.neck = [-0.45, 0, 0];
    // Panting after running: jaw opens, tongue lolls.
    const pant = this.energy * (1 - ck) * (dog ? 1 : 0.5);
    r.jaw = [pant * (0.28 + Math.sin(this.t * 14) * 0.06) + (o.state === "wave" ? 0.15 : 0), 0, 0];
    const blink = Math.sin(Math.min(1, this.blink) * Math.PI);
    r.lidL = [THREE.MathUtils.lerp(-1.5, 1.1, Math.max(blink, ck * 0.8, this.wink)), 0, 0];
    r.lidR = [THREE.MathUtils.lerp(-1.5, 1.1, Math.max(blink, ck * 0.8)), 0, 0];
    r.body = [bodyX, spin, bodyZ];
    const k = 1 - Math.exp(-dt * 9);
    for (const name in r) {
      const ob = this.j[name];
      if (!ob) continue;
      const t = r[name];
      ob.rotation.x += (t[0] - ob.rotation.x) * (name.startsWith("lid") ? 1 : k);
      ob.rotation.y = name === "body" ? t[1] : ob.rotation.y + (t[1] - ob.rotation.y) * k;
      ob.rotation.z = name === "body" && this.kind === "panda" && this.trickT >= 0 ? t[2] : ob.rotation.z + (t[2] - ob.rotation.z) * k;
    }
    this.j.body.position.y += (hipY - this.j.body.position.y) * k;
  }
}
