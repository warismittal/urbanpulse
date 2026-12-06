/**
 * The visitor's character, modelled on Waris: a stocky build about 1.76 m
 * tall, round face with a short dark beard, swept-up hair, aviator
 * sunglasses, a rust-brown bomber jacket over a black tee, black jeans, black
 * sneakers with red laces and a steel watch on the left wrist.
 *
 * Rig: hips → spine → chest → neck → head, two-segment arms and legs, feet.
 * Each joint's parts are merged into one vertex-coloured mesh (about 18 draw
 * calls a figure), so a dozen figures can play in the sports park. Motion is
 * procedural: idle breathing, walk/run cycles, jump, wave, dance, sit, phone,
 * driving and riding poses, a basketball shot, a racket swing and a kick,
 * blended smoothly. The same rig in bronze is the statue in Central Park.
 */
import * as THREE from "three";
import { at, tint, type Part } from "./parts";
import { mergeParts } from "./vehicles";

export type AvatarState = "idle" | "walk" | "run" | "jump" | "wave" | "dance" | "sit" | "drive" | "bike" | "pockets" | "phone" | "shoot" | "swing" | "kick";

export interface AvatarLook {
  skin: string;
  hair: string;
  beard: string;
  jacket: string;
  trim: string;
  tee: string;
  jeans: string;
  shoes: string;
  laces: string;
  sole: string;
  glasses: boolean;
  beardOn: boolean;
}

/** Waris, from his photos. */
export const WARIS: AvatarLook = {
  skin: "#b47a52",
  hair: "#221610",
  beard: "#1a120d",
  jacket: "#8e4a26",
  trim: "#5e2e16",
  tee: "#121316",
  jeans: "#17181c",
  shoes: "#18191c",
  laces: "#d6252b",
  sole: "#3b3c40",
  glasses: true,
  beardOn: true,
};

type Pose = Record<string, [number, number, number]>;

export class Avatar {
  root = new THREE.Group();
  state: AvatarState = "idle";
  private j: Record<string, THREE.Object3D> = {};
  private headMesh: THREE.Object3D | null = null;
  private phase = 0;
  private t = 0;
  private act = 0;
  private hipY = 0.97;

  constructor(opts: { look?: Partial<AvatarLook>; material?: THREE.Material; scale?: number } = {}) {
    const L = { ...WARIS, ...opts.look };
    const mat = opts.material ?? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.04 });
    const parts: Record<string, Part[]> = {};
    const J = (name: string, parent: THREE.Object3D, x: number, y: number, z: number) => {
      const o = new THREE.Group();
      o.name = name;
      o.position.set(x, y, z);
      parent.add(o);
      this.j[name] = o;
      parts[name] = [];
      return o;
    };
    /** Add a geometry to a joint: scaled, rotated (x, then z), then moved. */
    const add = (joint: string, g: THREE.BufferGeometry, c: string, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => {
      g.scale(sx, sy, sz);
      if (rx) g.rotateX(rx);
      if (rz) g.rotateZ(rz);
      parts[joint].push(tint(at(g, x, y, z), c));
    };
    /** Rounded limb hanging down from the joint. */
    const limb = (joint: string, rTop: number, r: number, l: number, c: string) => {
      add(joint, new THREE.CylinderGeometry(rTop, r, l, 14, 1, true), c, 0, -l / 2, 0);
      add(joint, new THREE.SphereGeometry(rTop, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), c);
      add(joint, new THREE.SphereGeometry(r, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), c, 0, -l, 0);
    };
    const sph = (r: number, w = 18, h = 12) => new THREE.SphereGeometry(r, w, h);

    // Pelvis and legs (black jeans, black sneakers with red laces).
    const hips = J("hips", this.root, 0, this.hipY, 0);
    add("hips", sph(0.18), L.jeans, 0, -0.03, 0, 1.08, 0.66, 0.82);
    add("hips", new THREE.CylinderGeometry(0.19, 0.19, 0.05, 20), "#0e0e10", 0, 0.05, 0, 1, 1, 0.84);
    for (const s of [-1, 1]) {
      const side = s < 0 ? "L" : "R";
      J("thigh" + side, hips, s * 0.1, -0.05, 0);
      limb("thigh" + side, 0.1, 0.072, 0.41, L.jeans);
      J("shin" + side, this.j["thigh" + side], 0, -0.43, 0);
      limb("shin" + side, 0.07, 0.056, 0.38, L.jeans);
      add("shin" + side, new THREE.CylinderGeometry(0.06, 0.064, 0.06, 14), L.jeans, 0, -0.37, 0); // hem
      J("foot" + side, this.j["shin" + side], 0, -0.42, 0);
      const f = "foot" + side;
      add(f, new THREE.BoxGeometry(0.11, 0.08, 0.27), L.shoes, 0, -0.035, 0.055);
      add(f, sph(0.058, 12, 8), L.shoes, 0, -0.03, 0.17, 0.98, 0.7, 0.95);
      add(f, sph(0.058, 12, 8), L.shoes, 0, -0.03, -0.06, 0.98, 0.8, 0.9);
      add(f, new THREE.BoxGeometry(0.118, 0.03, 0.31), L.sole, 0, -0.072, 0.06);
      for (let k = 0; k < 4; k++) add(f, new THREE.BoxGeometry(0.07, 0.008, 0.012), L.laces, 0, 0.008 - k * 0.006, 0.12 - k * 0.03);
      add(f, new THREE.BoxGeometry(0.004, 0.035, 0.08), "#c9c9c9", s * 0.058, -0.03, 0.06); // side logo stripe
    }

    // Torso: a fuller build, bomber jacket open over a black tee.
    J("spine", hips, 0, 0.08, 0);
    add("spine", new THREE.CylinderGeometry(0.19, 0.195, 0.27, 22), L.jacket, 0, 0.1, 0.005, 1.12, 1, 0.9);
    add("spine", sph(0.19, 20, 12), L.tee, 0, 0.1, 0.03, 1.05, 0.75, 0.82); // belly under the tee
    add("spine", new THREE.CylinderGeometry(0.2, 0.2, 0.06, 22), L.trim, 0, -0.03, 0.005, 1.12, 1, 0.92); // ribbed hem
    J("chest", this.j.spine, 0, 0.24, 0);
    add("chest", sph(0.22, 24, 16), L.jacket, 0, 0.1, 0, 1.12, 0.96, 0.8);
    add("chest", new THREE.CylinderGeometry(0.225, 0.2, 0.2, 24), L.jacket, 0, 0.02, 0, 1.1, 1, 0.82);
    add("chest", new THREE.BoxGeometry(0.13, 0.34, 0.03), L.tee, 0, 0.1, 0.165);
    for (const s of [-1, 1]) {
      add("chest", new THREE.BoxGeometry(0.012, 0.44, 0.014), "#2a1810", s * 0.07, 0.02, 0.168); // zip edges
      add("chest", new THREE.BoxGeometry(0.008, 0.12, 0.01), "#2a1810", s * 0.13, -0.05, 0.158); // pocket zips
      add("chest", new THREE.BoxGeometry(0.1, 0.012, 0.01), L.trim, s * 0.14, 0.2, 0.15); // shoulder seam
    }
    add("chest", new THREE.CylinderGeometry(0.085, 0.105, 0.1, 18, 1, true), L.jacket, 0, 0.3, -0.005); // stand collar
    add("chest", new THREE.CylinderGeometry(0.086, 0.086, 0.02, 18, 1, true), L.trim, 0, 0.35, -0.005);
    J("neck", this.j.chest, 0, 0.3, 0);
    add("neck", new THREE.CylinderGeometry(0.062, 0.068, 0.1, 14), L.skin, 0, 0.04, 0);

    // Head: round full face, short beard, swept-up hair, aviators.
    const head = J("head", this.j.neck, 0, 0.1, 0.008);
    this.headMesh = head;
    add("head", sph(0.105, 28, 20), L.skin, 0, 0.075, 0, 0.96, 1.08, 1.0);
    add("head", sph(0.085, 20, 14), L.skin, 0, 0.025, 0.022, 1.06, 0.82, 1.0); // cheeks/jaw
    if (L.beardOn) {
      add("head", new THREE.SphereGeometry(0.088, 20, 14, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), L.beard, 0, 0.026, 0.026, 1.07, 0.86, 1.04);
      add("head", new THREE.BoxGeometry(0.056, 0.01, 0.014), L.beard, 0, 0.052, 0.103);
      for (const s of [-1, 1]) add("head", new THREE.BoxGeometry(0.012, 0.05, 0.05), L.beard, s * 0.093, 0.06, 0.02); // sideburns
    }
    add("head", new THREE.SphereGeometry(0.11, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), L.hair, 0, 0.1, -0.008, 0.96, 0.8, 1.04);
    add("head", sph(0.07, 16, 10), L.hair, 0, 0.175, 0.03, 1.25, 0.62, 1.05); // swept-up quiff
    add("head", sph(0.05, 14, 8), L.hair, 0, 0.19, 0.06, 1.2, 0.5, 0.9);
    add("head", new THREE.ConeGeometry(0.017, 0.045, 8), L.skin, 0, 0.075, 0.108, 1, 1, 1, Math.PI / 2 + 0.3);
    add("head", sph(0.016, 8, 6), L.skin, 0, 0.058, 0.11, 1.3, 0.8, 0.8); // nose tip
    add("head", new THREE.BoxGeometry(0.03, 0.006, 0.008), "#6b3b2c", 0, 0.038, 0.104); // lips
    for (const s of [-1, 1]) {
      add("head", sph(0.024, 10, 8), L.skin, s * 0.098, 0.07, -0.004, 0.45, 1, 0.8); // ears
      add("head", new THREE.BoxGeometry(0.04, 0.008, 0.012), L.hair, s * 0.035, 0.125, 0.098, 1, 1, 1, 0, s * -0.12); // brows
      if (L.glasses) {
        // Teardrop aviator lens, thin steel rim.
        add("head", sph(0.027, 14, 10), "#3a3633", s * 0.036, 0.096, 0.104, 1.15, 0.95, 0.22, 0, s * 0.18);
        add("head", new THREE.TorusGeometry(0.029, 0.0025, 4, 20), "#cfd2d6", s * 0.036, 0.096, 0.106, 1.12, 0.94, 1, 0, s * 0.18);
        add("head", new THREE.BoxGeometry(0.004, 0.004, 0.11), "#cfd2d6", s * 0.088, 0.1, 0.05);
      }
    }
    if (L.glasses) {
      add("head", new THREE.BoxGeometry(0.024, 0.003, 0.004), "#cfd2d6", 0, 0.106, 0.112);
      add("head", new THREE.BoxGeometry(0.018, 0.003, 0.004), "#cfd2d6", 0, 0.118, 0.11);
    }

    // Arms: jacket sleeves with ribbed cuffs; steel watch on the left wrist.
    for (const s of [-1, 1]) {
      const side = s < 0 ? "L" : "R";
      J("shoulder" + side, this.j.chest, s * 0.225, 0.2, -0.01);
      add("shoulder" + side, sph(0.078, 14, 10), L.jacket);
      J("arm" + side, this.j["shoulder" + side], 0, 0, 0);
      limb("arm" + side, 0.07, 0.06, 0.28, L.jacket);
      J("fore" + side, this.j["arm" + side], 0, -0.31, 0);
      limb("fore" + side, 0.058, 0.05, 0.22, L.jacket);
      add("fore" + side, new THREE.CylinderGeometry(0.052, 0.054, 0.05, 14), L.trim, 0, -0.235, 0);
      if (s < 0) {
        add("foreL", new THREE.CylinderGeometry(0.046, 0.046, 0.026, 16), "#c9ccd0", 0, -0.275, 0);
        add("foreL", new THREE.CylinderGeometry(0.024, 0.024, 0.014, 16), "#dfe2e6", -0.045, -0.275, 0, 1, 1, 1, 0, Math.PI / 2);
      }
      J("hand" + side, this.j["fore" + side], 0, -0.28, 0);
      add("hand" + side, new THREE.BoxGeometry(0.08, 0.09, 0.036), L.skin, 0, -0.05, 0.004);
      add("hand" + side, new THREE.BoxGeometry(0.074, 0.065, 0.032), L.skin, 0, -0.115, 0.01);
      add("hand" + side, new THREE.CylinderGeometry(0.013, 0.013, 0.06, 8), L.skin, s * 0.043, -0.06, 0.022, 1, 1, 1, 0, s * 0.5);
    }

    for (const name in parts) {
      if (!parts[name].length) continue;
      const m = new THREE.Mesh(mergeParts(parts[name]), mat);
      m.castShadow = true;
      this.j[name].add(m);
      if (name === "head") this.headMesh = m;
    }
    if (opts.scale) this.root.scale.setScalar(opts.scale);
  }

  /** Hide the head (first-person views). */
  set headVisible(v: boolean) {
    if (this.headMesh) this.headMesh.visible = v;
  }

  /** Attach something (a racket, a ball) to a joint, e.g. "handR". */
  attach(joint: string, o: THREE.Object3D) {
    this.j[joint]?.add(o);
  }

  /** Jump straight to a state (no blend), e.g. for the statue. */
  hold(state: AvatarState) {
    this.state = state;
    this.apply(this.target(state), 1);
  }

  /** Restart one-shot actions (shot, swing, kick). */
  trigger(state: AvatarState) {
    this.state = state;
    this.act = 0;
  }

  /** Advance the animation; speed is ground speed in m/s. */
  update(dt: number, state: AvatarState, speed = 0) {
    this.t += dt;
    this.act += dt;
    this.state = state;
    const stride = state === "run" ? 2.5 : 1.4;
    if (state === "walk" || state === "run") this.phase += ((speed * dt) / stride) * Math.PI * 2;
    this.apply(this.target(state), 1 - Math.exp(-dt * 12));
  }

  private apply(p: Pose, k: number) {
    for (const name in this.j) {
      const o = this.j[name];
      const r = p[name] ?? [0, 0, 0];
      o.rotation.x += (r[0] - o.rotation.x) * k;
      o.rotation.y += (r[1] - o.rotation.y) * k;
      o.rotation.z += (r[2] - o.rotation.z) * k;
    }
    const h = p.__hip ?? [0, this.hipY, 0];
    const hips = this.j.hips;
    hips.position.y += (h[1] - hips.position.y) * k;
    hips.position.z += (h[2] - hips.position.z) * k;
  }

  private target(state: AvatarState): Pose {
    const t = this.t, φ = this.phase, a = this.act;
    const breathe = Math.sin(t * 1.6) * 0.025;
    const p: Pose = {
      hips: [0, Math.sin(t * 0.4) * 0.03, Math.sin(t * 0.5) * 0.015],
      spine: [breathe * 0.5, 0, 0],
      chest: [breathe, 0, 0],
      head: [Math.sin(t * 0.3) * 0.04, Math.sin(t * 0.23) * 0.35 * Math.max(0, Math.sin(t * 0.11)), 0],
      armL: [0.02, 0, 0.12],
      armR: [0.02, 0, -0.12],
      foreL: [-0.2, 0, 0],
      foreR: [-0.2, 0, 0],
      thighL: [0, 0, 0.03],
      thighR: [0, 0, -0.03],
      shinL: [0.04, 0, 0],
      shinR: [0.04, 0, 0],
      footL: [-0.04, -0.1, 0],
      footR: [-0.04, 0.1, 0],
      __hip: [0, this.hipY, 0],
    };
    switch (state) {
      case "walk":
      case "run": {
        const run = state === "run";
        const A = run ? 0.78 : 0.46;
        const s = Math.sin(φ), c = Math.cos(φ);
        p.thighL = [-A * s, 0, 0.03];
        p.thighR = [A * s, 0, -0.03];
        p.shinL = [0.08 + (run ? 1.5 : 0.95) * Math.max(0, c) ** 1.4, 0, 0];
        p.shinR = [0.08 + (run ? 1.5 : 0.95) * Math.max(0, -c) ** 1.4, 0, 0];
        p.footL = [-0.25 * s - 0.1, 0, 0];
        p.footR = [0.25 * s - 0.1, 0, 0];
        p.armL = [A * 0.8 * s, 0, 0.13];
        p.armR = [-A * 0.8 * s, 0, -0.13];
        p.foreL = [run ? -1.35 : -0.3 - 0.25 * Math.max(0, -s), 0, 0];
        p.foreR = [run ? -1.35 : -0.3 - 0.25 * Math.max(0, s), 0, 0];
        p.hips = [0, -s * 0.1, 0];
        p.chest = [run ? 0.18 : 0.04, s * 0.13, 0];
        p.spine = [run ? 0.12 : 0.02, 0, 0];
        p.head = [run ? -0.2 : -0.04, -s * 0.06, 0];
        p.__hip = [0, this.hipY - (run ? 0.06 : 0.025) + Math.abs(c) * (run ? 0.06 : 0.025), 0];
        break;
      }
      case "jump":
        p.thighL = [-0.9, 0, 0.05];
        p.thighR = [-0.4, 0, -0.05];
        p.shinL = [1.4, 0, 0];
        p.shinR = [1.0, 0, 0];
        p.armL = [-0.6, 0, 0.5];
        p.armR = [-0.6, 0, -0.5];
        p.foreL = [-0.9, 0, 0];
        p.foreR = [-0.9, 0, 0];
        p.chest = [0.15, 0, 0];
        break;
      case "wave":
        p.armR = [0, 0, -2.75];
        p.foreR = [0, 0, -0.35 + Math.sin(t * 9) * 0.45];
        p.handR = [0, 0, Math.sin(t * 9) * 0.2];
        p.head = [0.05, -0.15, 0];
        p.chest = [0, -0.1, 0.04];
        break;
      case "dance": {
        const b = Math.sin(t * 7.5), b2 = Math.sin(t * 3.75);
        p.hips = [0, b2 * 0.3, b * 0.12];
        p.chest = [0.05, -b2 * 0.35, -b * 0.1];
        p.armL = [-1.2 - b * 0.5, 0, 0.9 + b2 * 0.4];
        p.armR = [-1.2 + b * 0.5, 0, -0.9 + b2 * 0.4];
        p.foreL = [-1.3, 0, 0];
        p.foreR = [-1.3, 0, 0];
        p.thighL = [-0.25 - Math.max(0, b) * 0.6, 0, 0.12];
        p.thighR = [-0.25 - Math.max(0, -b) * 0.6, 0, -0.12];
        p.shinL = [0.5 + Math.max(0, b) * 0.8, 0, 0];
        p.shinR = [0.5 + Math.max(0, -b) * 0.8, 0, 0];
        p.head = [Math.abs(b) * 0.15, b2 * 0.2, 0];
        p.__hip = [0, this.hipY - 0.1 + Math.abs(b) * 0.05, 0];
        break;
      }
      case "sit":
        p.thighL = [-1.5, 0, 0.12];
        p.thighR = [-1.5, 0, -0.12];
        p.shinL = [1.9, 0, 0];
        p.shinR = [1.6, 0, 0];
        p.armL = [-0.35, 0, 0.25];
        p.armR = [-0.35, 0, -0.25];
        p.foreL = [-0.9, 0, 0];
        p.foreR = [-0.9, 0, 0];
        p.chest = [0.1, 0, 0];
        p.__hip = [0, 0.17, -0.05];
        break;
      case "drive":
        p.thighL = [-1.4, 0, 0.1];
        p.thighR = [-1.4, 0, -0.1];
        p.shinL = [1.05, 0, 0];
        p.shinR = [1.05, 0, 0];
        p.footL = [-0.4, 0, 0];
        p.footR = [-0.4, 0, 0];
        p.spine = [-0.18, 0, 0];
        p.chest = [-0.05, 0, 0];
        p.armL = [-1.05, 0, 0.2];
        p.armR = [-1.05, 0, -0.2];
        p.foreL = [-0.55, 0, 0];
        p.foreR = [-0.55, 0, 0];
        p.head = [0.12, Math.sin(t * 0.35) * 0.12, 0];
        p.hips = [0, 0, 0];
        break;
      case "bike":
        p.thighL = [-1.1, 0, 0.2];
        p.thighR = [-1.1, 0, -0.2];
        p.shinL = [1.75, 0, 0];
        p.shinR = [1.75, 0, 0];
        p.footL = [-0.5, 0, 0];
        p.footR = [-0.5, 0, 0];
        p.spine = [0.45, 0, 0];
        p.chest = [0.35, 0, 0];
        p.armL = [-1.25, 0, 0.24];
        p.armR = [-1.25, 0, -0.24];
        p.foreL = [-0.35, 0, 0];
        p.foreR = [-0.35, 0, 0];
        p.head = [-0.55, 0, 0];
        p.hips = [0, 0, 0];
        break;
      case "pockets":
        // The statue: feet planted wide, hands pushed into the front pockets, chin up.
        p.thighL = [0, 0, 0.17];
        p.thighR = [0, 0, -0.17];
        p.shinL = [0.02, 0, -0.06];
        p.shinR = [0.02, 0, 0.06];
        p.footL = [0, -0.25, -0.1];
        p.footR = [0, 0.25, 0.1];
        p.armL = [0.12, 0, 0.36];
        p.armR = [0.12, 0, -0.36];
        p.foreL = [-0.85, 0.2, -0.42];
        p.foreR = [-0.85, -0.2, 0.42];
        p.handL = [0, 0, 0.3];
        p.handR = [0, 0, -0.3];
        p.chest = [-0.04, 0, 0];
        p.head = [-0.08, 0, 0];
        p.hips = [0, 0, 0];
        break;
      case "phone":
        p.armR = [-0.35, 0, -0.12];
        p.foreR = [-2.1, 0.3, 0];
        p.head = [0.28, -0.05, 0];
        break;
      case "shoot": {
        // Set (knees bend) → rise → release, over ~0.8 s.
        const k = Math.min(1, a / 0.8);
        const set = Math.max(0, 1 - k * 2.5), rise = Math.min(1, k * 1.6);
        p.thighL = [-0.35 * set, 0, 0.05];
        p.thighR = [-0.35 * set, 0, -0.05];
        p.shinL = [0.7 * set, 0, 0];
        p.shinR = [0.7 * set, 0, 0];
        p.armR = [-1.6 - rise * 1.3, 0, -0.1];
        p.armL = [-1.5 - rise * 1.1, 0, 0.25];
        p.foreR = [-1.4 + rise * 1.2, 0, 0];
        p.foreL = [-1.2 + rise * 0.6, 0, 0];
        p.handR = [-0.6 + rise * 1.2, 0, 0];
        p.head = [-0.25, 0, 0];
        p.__hip = [0, this.hipY - 0.12 * set + 0.12 * Math.sin(Math.min(1, k * 1.5) * Math.PI), 0];
        break;
      }
      case "swing": {
        // Forehand: racket back, then across the body.
        const k = Math.min(1, a / 0.55);
        const sw = Math.sin(k * Math.PI);
        p.chest = [0.1, 1.0 - k * 2.0, 0];
        p.hips = [0, 0.4 - k * 0.8, 0];
        p.armR = [-0.9, 0, -0.6 - sw * 0.6];
        p.foreR = [-0.6, 0, 0];
        p.armL = [-0.6, 0, 0.6];
        p.thighL = [-0.4, 0, 0.1];
        p.thighR = [0.2, 0, -0.1];
        p.shinL = [0.4, 0, 0];
        p.shinR = [0.3, 0, 0];
        break;
      }
      case "kick": {
        const k = Math.min(1, a / 0.45);
        const back = Math.sin(Math.min(1, k * 2) * Math.PI * 0.5), fwd = Math.max(0, k * 2 - 1);
        p.thighR = [0.6 * back * (1 - fwd) - 1.3 * fwd, 0, -0.05];
        p.shinR = [1.2 * back * (1 - fwd) + 0.2 * fwd, 0, 0];
        p.armL = [-0.8, 0, 0.6];
        p.armR = [0.6, 0, -0.5];
        p.chest = [-0.15 * fwd, 0, 0];
        break;
      }
    }
    return p;
  }
}
