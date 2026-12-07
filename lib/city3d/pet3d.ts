/**
 * Your pet: a golden retriever ("Bruno") or a grey tabby cat ("Mochi") that
 * walks at your side, trots or gallops to keep up when you run, sits when you
 * stop (the cat curls up after a while), and does a trick on G (the dog spins,
 * the cat stretches). Same rig style and shader as the main character: a
 * four-legged joint tree, procedural gaits (walk, trot, gallop), tail wag,
 * ear bounce and head tracking.
 */
import * as THREE from "three";
import { at } from "./parts";
import { figureMaterial, mergeSurf, paint, type Surf } from "./avatar3d";

export type PetKind = "dog" | "cat";

const FUR: Surf = [0.85, 0, 0.55];
const NOSE: Surf = [0.25, 0, 0];
const EYE: Surf = [0.05, 0.3, 0];
const COLLAR: Surf = [0.5, 0, 0.3];
const TAG: Surf = [0.2, 1, 0];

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

export class Pet {
  root = new THREE.Group();
  pos = new THREE.Vector3();
  yaw = 0;
  v = 0;
  readonly name: string;
  private j: Record<string, THREE.Object3D> = {};
  private phase = 0;
  private t = 0;
  private idleT = 0;
  private trickT = -1;
  private sit = 0;
  private curl = 0;
  private dims: { hip: number; leg: number; len: number };

  constructor(readonly kind: PetKind) {
    this.name = kind === "dog" ? "Bruno" : "Mochi";
    const dog = kind === "dog";
    const parts: Record<string, THREE.BufferGeometry[]> = {};
    const J = (name: string, parent: THREE.Object3D, x: number, y: number, z: number) => {
      const o = new THREE.Group();
      o.position.set(x, y, z);
      parent.add(o);
      this.j[name] = o;
      parts[name] = [];
      return o;
    };
    const add = (joint: string, g: THREE.BufferGeometry, c: string, s: Surf, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => {
      g.scale(sx, sy, sz);
      if (rx) g.rotateX(rx);
      if (ry) g.rotateY(ry);
      if (rz) g.rotateZ(rz);
      parts[joint].push(paint(at(g, x, y, z), c, s));
    };
    const sph = (r: number, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h);
    const cap = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 4, 10);

    // Coats: golden retriever (feathered, cream chest) or grey tabby (striped, white bib and socks).
    const A = dog ? "#c98a3d" : "#8a8580";
    const B = dog ? "#e7c48a" : "#f1ede6";
    const D = dog ? "#a96d2b" : "#4f4a46";
    const S = dog ? 1 : 0.52; // size
    const hip = (dog ? 0.5 : 0.25), len = dog ? 0.34 : 0.19, leg = dog ? 0.22 : 0.12;
    this.dims = { hip, leg, len };

    const body = J("body", this.root, 0, hip, 0);
    add("body", sph(0.2 * S, 22, 16), A, FUR, 0, 0.02 * S, 0, 1.0, 0.95, 2.0);
    add("body", sph(0.17 * S, 18, 14), B, FUR, 0, -0.03 * S, 0.2 * S, 0.95, 0.95, 1.1); // chest
    add("body", sph(0.18 * S, 18, 12), A, FUR, 0, 0.04 * S, -0.22 * S, 1.05, 0.95, 1.1); // haunches
    if (!dog)
      for (let k = -3; k <= 3; k++) {
        // Tabby stripes: hoops over the back, sized to the body at that point.
        const z = k * 0.055, rz = 0.2 * S * Math.sqrt(Math.max(0, 1 - (z / (0.4 * S)) ** 2));
        add("body", new THREE.TorusGeometry(rz + 0.002, 0.009, 4, 18, Math.PI * 0.8), D, FUR, 0, 0.02 * S, z, 1, 0.95, 1, 0, 0, Math.PI * 0.1);
      }
    // Neck and head.
    const neck = J("neck", body, 0, 0.1 * S, 0.33 * S);
    add("neck", cap(0.085 * S, 0.12 * S), A, FUR, 0, 0.05 * S, 0.02 * S, 1, 1, 1, -0.6);
    if (dog) add("neck", new THREE.TorusGeometry(0.088, 0.014, 6, 20), "#b3262c", COLLAR, 0, 0.0, 0.0, 1, 1, 1, Math.PI / 2 - 0.6);
    else add("neck", new THREE.TorusGeometry(0.046, 0.008, 6, 20), "#2a6fbf", COLLAR, 0, 0.0, 0.0, 1, 1, 1, Math.PI / 2 - 0.6);
    add("neck", new THREE.CylinderGeometry(0.018 * S + 0.006, 0.018 * S + 0.006, 0.004, 12), "#e3b547", TAG, 0, -0.08 * S, 0.06 * S, 1, 1, 1, Math.PI / 2);
    J("head", neck, 0, 0.15 * S, 0.06 * S);
    add("head", sph(0.105 * S, 20, 16), A, FUR, 0, 0, 0, 1.0, 0.95, 1.05);
    if (dog) {
      add("head", cap(0.055, 0.08), A, FUR, 0, -0.03, 0.12, 1, 0.85, 1, Math.PI / 2); // muzzle
      add("head", sph(0.05, 14, 10), B, FUR, 0, -0.055, 0.11, 1.0, 0.6, 1.4); // lower jaw
      add("head", sph(0.022, 12, 10), "#1b1716", NOSE, 0, -0.012, 0.2, 1.25, 0.9, 1);
      for (const s of [-1, 1]) {
        add("head", sph(0.016, 10, 8), "#20140c", EYE, s * 0.045, 0.03, 0.085);
        add("head", sph(0.05, 12, 10), D, FUR, s * 0.088, -0.02, -0.005, 0.35, 1.25, 0.8, 0, 0, s * 0.25); // floppy ears
      }
    } else {
      add("head", sph(0.045, 12, 10), B, FUR, 0, -0.025, 0.05, 1.2, 0.8, 0.9); // muzzle
      add("head", sph(0.009, 8, 6), "#d98b8b", NOSE, 0, -0.008, 0.094, 1.3, 0.9, 0.9);
      for (const s of [-1, 1]) {
        add("head", sph(0.013, 10, 8), "#9bbf3a", EYE, s * 0.026, 0.012, 0.078, 1.1, 0.8, 0.6);
        add("head", sph(0.006, 6, 4), "#111", EYE, s * 0.026, 0.012, 0.085, 0.4, 1, 0.5);
        add("head", new THREE.ConeGeometry(0.026, 0.05, 4), A, FUR, s * 0.033, 0.05, -0.005, 1, 1, 0.5, 0, 0, s * -0.3); // pointy ears
        add("head", new THREE.ConeGeometry(0.016, 0.03, 4), "#d9a3a3", FUR, s * 0.033, 0.048, 0.003, 1, 1, 0.3, 0, 0, s * -0.3);
        for (const k of [-1, 1]) add("head", new THREE.BoxGeometry(0.05, 0.0012, 0.0012), "#f4f4f4", NOSE, s * 0.045, -0.02 + k * 0.006, 0.075, 1, 1, 1, 0, 0, s * k * 0.15); // whiskers
      }
      for (let k = 0; k < 3; k++) add("head", new THREE.BoxGeometry(0.008, 0.002, 0.03), D, FUR, (k - 1) * 0.016, 0.048, 0.045 - k * 0.002); // forehead "M"
    }
    // Tail: segments from the rump, feathered (dog) or striped (cat).
    let parent: THREE.Object3D = body;
    const tl = dog ? 0.1 : 0.07;
    for (let k = 0; k < 4; k++) {
      const name = "tail" + k;
      J(name, parent, 0, k === 0 ? 0.08 * S : 0, k === 0 ? -0.38 * S : -tl);
      const r = (dog ? 0.035 : 0.022) * (1 - k * 0.15);
      add(name, cap(r, tl), dog ? (k > 1 ? B : A) : k % 2 ? D : A, FUR, 0, 0, -tl / 2, dog ? 1.3 : 1, 1, 1, Math.PI / 2);
      parent = this.j[name];
    }
    // Legs: upper, lower, paw.
    for (const [nm, x, z, front] of [
      ["FL", -1, 1, true],
      ["FR", 1, 1, true],
      ["BL", -1, -1, false],
      ["BR", 1, -1, false],
    ] as [string, number, number, boolean][]) {
      J("up" + nm, body, x * 0.1 * S, -0.02 * S, z * 0.3 * S);
      add("up" + nm, cap((front ? 0.05 : 0.065) * S, leg * 0.75), front ? A : A, FUR, 0, -leg / 2, 0);
      J("lo" + nm, this.j["up" + nm], 0, -leg, 0);
      add("lo" + nm, cap(0.035 * S, leg * 0.85), dog || front ? A : A, FUR, 0, -leg / 2, 0);
      J("paw" + nm, this.j["lo" + nm], 0, -leg, 0);
      add("paw" + nm, sph(0.045 * S, 12, 8), dog ? A : B, FUR, 0, -0.012 * S, 0.02 * S, 1, 0.6, 1.35);
    }

    const mat = figureMaterial();
    for (const name in parts) {
      if (!parts[name].length) continue;
      const m = new THREE.Mesh(mergeSurf(parts[name]), mat);
      m.castShadow = true;
      this.j[name].add(m);
    }
  }

  /** Put the pet somewhere straight away (next to you when you appear). */
  place(x: number, y: number, z: number, yaw: number) {
    this.pos.set(x, y, z);
    this.yaw = yaw;
    this.v = 0;
    this.root.position.copy(this.pos);
    this.root.rotation.set(0, yaw, 0);
  }

  /** G: the dog spins, the cat stretches. */
  trick() {
    this.trickT = 0;
  }

  update(dt: number, o: Owner, ground?: Ground) {
    dt = Math.min(dt, 0.05);
    this.t += dt;
    const dog = this.kind === "dog";
    // Where to be: beside you (dog on your right, cat a little behind).
    const fx = Math.sin(o.yaw), fz = Math.cos(o.yaw), rx = -fz, rz = fx;
    const side = dog ? 0.95 : 0.7, back = dog ? 0.25 : 0.6;
    const tx = o.x + rx * side - fx * back, tz = o.z + rz * side - fz * back;
    const dx = tx - this.pos.x, dz = tz - this.pos.z, dist = Math.hypot(dx, dz);
    if (dist > 16) {
      this.place(tx, o.y, tz, o.yaw);
      return;
    }
    const max = dog ? 9.5 : 7.5;
    const want = dist < 0.18 ? 0 : Math.min(max, Math.max(o.v * (dist > 1 ? 1.25 : 1), dist * 2.2));
    this.v += (want - this.v) * Math.min(1, dt * (want > this.v ? 4 : 6));
    if (this.v > 0.05 && dist > 0.05) {
      const head = Math.atan2(dx, dz);
      let d = head - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * 7);
      this.pos.x += Math.sin(this.yaw) * this.v * dt;
      this.pos.z += Math.cos(this.yaw) * this.v * dt;
    } else {
      // Settle facing the way you face.
      let d = o.yaw - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * 1.5);
    }
    // Don't walk through you.
    const ox = this.pos.x - o.x, oz = this.pos.z - o.z, od = Math.hypot(ox, oz);
    if (od < 0.45 && od > 1e-3) {
      this.pos.x = o.x + (ox / od) * 0.45;
      this.pos.z = o.z + (oz / od) * 0.45;
    }
    const g = ground?.probe(this.pos.x, this.pos.z, o.y + 1.2).ground;
    const gy = g !== undefined && Number.isFinite(g) && Math.abs(g - o.y) < 1.5 ? g : o.y;
    this.pos.y += (gy - this.pos.y) * Math.min(1, dt * 12);
    this.root.position.copy(this.pos);
    this.root.rotation.set(0, this.yaw, 0);

    // Resting: sit after a moment; the cat curls up after a while; both lie down if you sit.
    const moving = this.v > 0.25;
    this.idleT = moving ? 0 : this.idleT + dt;
    const sitWant = !moving && (this.idleT > (dog ? 1.2 : 0.6) || o.state === "sit") ? 1 : 0;
    this.sit += (sitWant - this.sit) * Math.min(1, dt * 4);
    const curlWant = !moving && (o.state === "sit" || (!dog && this.idleT > 9)) ? 1 : 0;
    this.curl += (curlWant - this.curl) * Math.min(1, dt * 2);
    this.pose(dt, o);
  }

  private pose(dt: number, o: Owner) {
    const dog = this.kind === "dog";
    const { hip, leg } = this.dims;
    const v = this.v;
    const gallop = v > (dog ? 4.8 : 3.6);
    const stride = gallop ? (dog ? 1.6 : 0.9) : dog ? 0.9 : 0.5;
    this.phase += ((v * dt) / stride) * Math.PI * 2;
    const φ = this.phase;
    const A = Math.min(1, v / (dog ? 2.5 : 1.6)) * (gallop ? 0.85 : 0.55);
    const r: Record<string, [number, number, number]> = {};
    // Walk/trot: diagonal pairs; gallop: front pair then back pair.
    const off: Record<string, number> = gallop ? { FL: 0, FR: 0.35, BL: Math.PI, BR: Math.PI + 0.35 } : { FL: 0, BR: 0, FR: Math.PI, BL: Math.PI };
    for (const k of ["FL", "FR", "BL", "BR"]) {
      const s = Math.sin(φ + off[k]), c = Math.cos(φ + off[k]);
      const front = k[0] === "F";
      const lift = Math.max(0, c);
      r["up" + k] = [-A * s, 0, 0];
      r["lo" + k] = [(front ? 1.3 : 0.9) * A * lift, 0, 0];
      r["paw" + k] = [-(front ? 0.6 : 0.4) * A * lift, 0, 0];
    }
    const bob = gallop ? Math.sin(φ) * 0.05 : Math.abs(Math.sin(φ)) * 0.015 * Math.min(1, v);
    let bodyX = gallop ? Math.cos(φ) * 0.12 : 0, bodyY = 0;
    let hipY = hip + bob;
    // Sit: haunches down, front legs straight, chest up.
    const sk = this.sit * (1 - this.curl);
    if (sk > 0.01) {
      for (const k of ["BL", "BR"]) {
        r["up" + k] = [THREE.MathUtils.lerp(r["up" + k][0], -1.35, sk), 0, 0];
        r["lo" + k] = [THREE.MathUtils.lerp(r["lo" + k][0], 2.4, sk), 0, 0];
        r["paw" + k] = [THREE.MathUtils.lerp(r["paw" + k][0], -1.0, sk), 0, 0];
      }
      for (const k of ["FL", "FR"]) {
        r["up" + k] = [THREE.MathUtils.lerp(r["up" + k][0], 0.55, sk), 0, 0];
        r["lo" + k] = [THREE.MathUtils.lerp(r["lo" + k][0], -0.1, sk), 0, 0];
        r["paw" + k] = [THREE.MathUtils.lerp(r["paw" + k][0], -0.45, sk), 0, 0];
      }
      bodyX = THREE.MathUtils.lerp(bodyX, -0.55, sk);
      hipY = THREE.MathUtils.lerp(hipY, hip * 0.8, sk);
    }
    // Lying down / curled up.
    if (this.curl > 0.01) {
      const ck = this.curl;
      for (const k of ["FL", "FR", "BL", "BR"]) {
        const front = k[0] === "F";
        r["up" + k] = [THREE.MathUtils.lerp(r["up" + k]?.[0] ?? 0, front ? -1.45 : 1.3, ck), 0, 0];
        r["lo" + k] = [THREE.MathUtils.lerp(r["lo" + k]?.[0] ?? 0, front ? 0.1 : -2.3, ck), 0, 0];
      }
      bodyX = THREE.MathUtils.lerp(bodyX, 0, ck);
      bodyY = dog ? 0 : 0.25 * ck;
      hipY = THREE.MathUtils.lerp(hipY, leg * 0.55, ck);
    }
    // Trick.
    let spin = 0;
    if (this.trickT >= 0) {
      this.trickT += dt;
      const k = Math.min(1, this.trickT / (dog ? 1.1 : 1.6));
      if (dog) {
        spin = k * Math.PI * 2;
        hipY += Math.sin(k * Math.PI) * 0.18;
      } else {
        const st = Math.sin(k * Math.PI);
        r.upFL = [-1.2 * st, 0, 0];
        r.upFR = [-1.2 * st, 0, 0];
        bodyX = 0.35 * st;
        hipY = THREE.MathUtils.lerp(hipY, hip * 0.75, st);
      }
      if (k >= 1) this.trickT = -1;
    }
    // Tail: dog wags (faster when you're close and moving), cat holds it up with a hooked tip.
    const wag = dog ? Math.sin(this.t * (v > 0.3 ? 14 : 9)) * (0.6 - this.curl * 0.4) : Math.sin(this.t * 1.3) * 0.2;
    for (let k = 0; k < 4; k++) {
      const up = dog ? (k === 0 ? 0.7 : 0.15) * (1 - sk * 0.8) : k === 0 ? 1.1 - this.curl * 1.3 : k === 3 ? -0.6 : 0.1 - this.curl * 0.2;
      r["tail" + k] = [up, wag * (k + 1) * 0.35 + (this.curl > 0.5 && !dog ? 0.6 * k * this.curl : 0), 0];
    }
    // Head: bobs with the gait, looks up at you when sitting, ears flop.
    const look = this.sit * 0.35;
    r.neck = [0.15 - look - this.curl * 0.6, Math.sin(this.t * 0.4) * 0.25 * (1 - Math.min(1, v)), 0];
    r.head = [-0.1 - (gallop ? Math.sin(φ) * 0.1 : Math.abs(Math.sin(φ)) * 0.06) + look * 0.4, 0, Math.sin(this.t * 0.7) * 0.08 * this.sit];
    r.body = [bodyX, spin, bodyY];
    const k = 1 - Math.exp(-dt * 12);
    for (const name in r) {
      const o2 = this.j[name];
      if (!o2) continue;
      const t = r[name];
      o2.rotation.x += (t[0] - o2.rotation.x) * k;
      o2.rotation.y = name === "body" ? t[1] : o2.rotation.y + (t[1] - o2.rotation.y) * k;
      o2.rotation.z += (t[2] - o2.rotation.z) * k;
    }
    this.j.body.position.y += (hipY - this.j.body.position.y) * k;
    // Look up at you when you wave or dance.
    if (o.state === "wave" || o.state === "dance") this.j.neck.rotation.x += (-0.5 - this.j.neck.rotation.x) * k;
  }
}
