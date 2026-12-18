/**
 * Aira: Waris's girlfriend, who comes along when you play as him.
 *
 * On foot she walks (or runs) at his left side, matching his pace, and turns to face the way he
 * faces when he stops. She rides pillion when he takes a bike, arms round his waist (and waits out
 * of sight while he drives a car, flies, sails or rides). The couple's moments:
 * - ☕ Coffee date: a little café table set appears where you stand; both sit, cups in hand,
 *   sipping and chatting. Move to get up.
 * - 🏋️ Gym together: when he works out in the home gym she takes another station and trains
 *   alongside him (curls with her own dumbbells, or squats).
 * - 💋 Kiss: she steps in close, up on her toes, arms round his neck.
 *
 * The figure is an ordinary hero avatar (her portrait face on a head built to it), driven here
 * like the pet: a target beside him, steered and smoothed.
 */
import * as THREE from "three";
import { Avatar, type AvatarLook, type AvatarState, type Workout } from "./avatar3d";

export type PartnerDoing = "follow" | "kiss" | "coffee" | "gym" | "pillion" | "away";

interface Ground {
  probe(x: number, z: number, maxY?: number): { ground: number };
}

export interface PartnerCtx {
  mode: string | null;
  x: number;
  y: number;
  z: number;
  yaw: number;
  v: number;
  /** His vehicle while he rides a bike (she sits behind him on it). */
  bike: THREE.Object3D | null;
  /** A free gym station for her while he works out (position, facing, which lift). */
  gym: { x: number; y: number; z: number; yaw: number; kind: Workout } | null;
}

/** Her coffee cup / his: a takeaway cup with a lid and sleeve. */
export function coffeeCup() {
  const g = new THREE.Group();
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.028, 0.11, 16), new THREE.MeshStandardMaterial({ color: "#f3efe6", roughness: 0.7 }));
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.0345, 0.031, 0.045, 16), new THREE.MeshStandardMaterial({ color: "#8a5a36", roughness: 0.9 }));
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.037, 0.012, 16), new THREE.MeshStandardMaterial({ color: "#2b2b2e", roughness: 0.5 }));
  lid.position.y = 0.06;
  g.add(cup, sleeve, lid);
  g.position.set(0, -0.06, 0.03);
  return g;
}

/** A small café set: a round marble-top table and two bistro chairs facing across it. */
function cafeSet() {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: "#2a2b2f", roughness: 0.45, metalness: 0.6 });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.03, 28), new THREE.MeshStandardMaterial({ color: "#efebe4", roughness: 0.3 }));
  top.position.set(0, 0.74, 0.62);
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 10), metal);
  leg.position.set(0, 0.37, 0.62);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.02, 20), metal);
  foot.position.set(0, 0.01, 0.62);
  g.add(top, leg, foot);
  // A little vase with a flower on the table.
  const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.1, 12), new THREE.MeshStandardMaterial({ color: "#9bc3c9", roughness: 0.2, transparent: true, opacity: 0.8 }));
  vase.position.set(0.12, 0.8, 0.66);
  const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), new THREE.MeshStandardMaterial({ color: "#d9465f", roughness: 0.6 }));
  bloom.position.set(0.12, 0.9, 0.66);
  g.add(vase, bloom);
  for (const [z, ry] of [[-0.02, 0], [1.26, Math.PI]] as const) {
    const c = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.04, 20), new THREE.MeshStandardMaterial({ color: "#7a4b2e", roughness: 0.6 }));
    seat.position.y = 0.46;
    const back = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.014, 6, 20, Math.PI), metal);
    back.position.set(0, 0.68, -0.19);
    for (const [lx, lz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.46, 6), metal);
      l.position.set(lx, 0.23, lz);
      c.add(l);
    }
    c.add(seat, back);
    c.position.z = z;
    c.rotation.y = ry;
    g.add(c);
  }
  g.traverse((o) => ((o as THREE.Mesh).castShadow = true));
  return g;
}

export class Partner {
  readonly name = "Aira";
  readonly avatar: Avatar;
  doing: PartnerDoing = "follow";
  private pos = new THREE.Vector3();
  private yaw = 0;
  private v = 0;
  private placed = false;
  private kissT = 0;
  private date: THREE.Group | null = null;
  private cup: THREE.Object3D | null = null;
  private bells: THREE.Object3D[] = [];
  private gymKind: Workout | null = null;
  private sweatV = 0;

  constructor(private scene: THREE.Object3D, base: Partial<AvatarLook>) {
    this.avatar = new Avatar({
      detail: "hero",
      look: {
        ...base,
        body: "female",
        // Her own face (from her portrait, on a head built to it), warm olive skin, dark-brown
        // waves with warm ends, gold drop earrings and a fine gold chain.
        portrait: "/faces/aira-face.png",
        portraitFit: "aira",
        skin: "#c47d65",
        hair: "#2a1a12",
        tips: "#7a4a2a",
        hairStyle: "waves",
        eyes: "#5a3b22",
        beardOn: false,
        earrings: "jhumka",
        chain: "gold",
        framing: true,
        bangs: false,
        glasses: false,
        nosePin: false,
      } as AvatarLook,
    });
  }

  get visible() {
    return !!this.avatar.root.parent;
  }

  /** Put her beside him (on arrival, after a teleport). */
  place(x: number, y: number, z: number, yaw: number) {
    const rx = -Math.cos(yaw), rz = Math.sin(yaw);
    this.pos.set(x - rx * 0.8, y, z - rz * 0.8);
    this.yaw = yaw;
    this.v = 0;
    this.placed = true;
  }

  dispose() {
    this.endDate();
    this.avatar.root.removeFromParent();
  }

  /* ------------------------------------------------------------ moments */

  kiss() {
    this.kissT = 3.6;
    this.doing = "kiss";
  }
  get kissing() {
    return this.kissT > 0;
  }

  /** Café table set where he stands (his chair under him, hers across the table). */
  startDate(x: number, y: number, z: number, yaw: number) {
    this.endDate();
    const g = cafeSet();
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    this.scene.add(g);
    this.date = g;
    this.doing = "coffee";
    this.cup = coffeeCup();
    this.avatar.attach("handR", this.cup);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    this.pos.set(x + fx * 1.26, y, z + fz * 1.26);
    this.yaw = yaw + Math.PI;
  }
  endDate() {
    this.date?.removeFromParent();
    this.date = null;
    this.cup?.removeFromParent();
    this.cup = null;
    if (this.doing === "coffee") this.doing = "follow";
  }
  get onDate() {
    return !!this.date;
  }

  /* ------------------------------------------------------------ per frame */

  update(dt: number, o: PartnerCtx, ground?: Ground) {
    dt = Math.min(dt, 0.05);
    const a = this.avatar;
    const show = o.mode === "walk" || (o.mode === "bike" && !!o.bike);
    if (!show) {
      if (a.root.parent) a.root.removeFromParent();
      this.placed = false;
      this.endDate();
      this.doing = "away";
      return;
    }
    // Pillion: on the bike behind him.
    if (o.mode === "bike" && o.bike) {
      if (a.root.parent !== o.bike) {
        o.bike.add(a.root);
        a.root.position.set(0, 0.02, -0.6);
        a.root.rotation.set(0, 0, 0);
      }
      this.doing = "pillion";
      a.update(dt, "pillion", 0, 0);
      this.placed = false;
      return;
    }
    if (a.root.parent !== this.scene) {
      this.scene.add(a.root);
      if (!this.placed) this.place(o.x, o.y, o.z, o.yaw);
    }
    if (!this.placed) this.place(o.x, o.y, o.z, o.yaw);
    // Gym together: at her station, training.
    if (o.gym) {
      if (this.gymKind !== o.gym.kind) {
        this.dropBells();
        this.gymKind = o.gym.kind;
        a.trigger(o.gym.kind);
        if (o.gym.kind === "curl") this.holdBells();
      }
      this.doing = "gym";
      this.pos.set(o.gym.x, o.gym.y, o.gym.z);
      this.yaw = o.gym.yaw;
      a.root.position.copy(this.pos);
      a.root.rotation.set(0, this.yaw, 0);
      this.sweatV = Math.min(1, this.sweatV + dt * 0.014);
      a.sweat = this.sweatV;
      a.update(dt, o.gym.kind, 0, 0);
      return;
    }
    if (this.sweatV > 0) {
      this.sweatV = Math.max(0, this.sweatV - dt * 0.004);
      a.sweat = this.sweatV;
    }
    if (this.gymKind) {
      this.dropBells();
      this.gymKind = null;
      this.place(o.x, o.y, o.z, o.yaw);
    }
    if (this.doing === "gym") this.doing = "follow";
    // Coffee: seated across the table.
    if (this.date) {
      a.root.position.copy(this.pos);
      a.root.rotation.set(0, this.yaw, 0);
      a.update(dt, "sip", 0, 0);
      return;
    }
    // A kiss: in close, facing him.
    if (this.kissT > 0) {
      this.kissT -= dt;
      const fx = Math.sin(o.yaw), fz = Math.cos(o.yaw);
      const tx = o.x + fx * 0.36, tz = o.z + fz * 0.36;
      this.pos.x += (tx - this.pos.x) * Math.min(1, dt * 8);
      this.pos.z += (tz - this.pos.z) * Math.min(1, dt * 8);
      this.pos.y = o.y;
      this.yaw = o.yaw + Math.PI;
      a.root.position.copy(this.pos);
      a.root.rotation.set(0, this.yaw, 0);
      a.update(dt, "kiss", 0, 0);
      if (this.kissT <= 0) this.doing = "follow";
      return;
    }
    // Following: at his left side, a little behind.
    const fx = Math.sin(o.yaw), fz = Math.cos(o.yaw), rx = -fz, rz = fx;
    const tx = o.x - rx * 0.75 - fx * 0.25, tz = o.z - rz * 0.75 - fz * 0.25;
    if (Math.hypot(tx - this.pos.x, tz - this.pos.z) > 18) this.place(o.x, o.y, o.z, o.yaw);
    let vx = fx * o.v + (tx - this.pos.x) * 2.4;
    let vz = fz * o.v + (tz - this.pos.z) * 2.4;
    const max = 8;
    const sp = Math.hypot(vx, vz);
    if (sp > max) {
      vx *= max / sp;
      vz *= max / sp;
    }
    const want = sp < 0.15 ? 0 : Math.min(max, sp);
    const target = want > 0 ? Math.atan2(vx, vz) : o.yaw;
    let d = target - this.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const turn = THREE.MathUtils.clamp(d * 7, -8, 8);
    this.yaw += turn * dt;
    const align = want > 0 ? Math.max(0.25, Math.cos(d)) : 1;
    const acc = want * align > this.v ? 7 : 10;
    this.v += THREE.MathUtils.clamp(want * align - this.v, -acc * dt, acc * dt);
    this.pos.x += Math.sin(this.yaw) * this.v * dt;
    this.pos.z += Math.cos(this.yaw) * this.v * dt;
    // Never inside him.
    const ox = this.pos.x - o.x, oz = this.pos.z - o.z, od = Math.hypot(ox, oz);
    if (od < 0.5 && od > 1e-3) {
      this.pos.x = o.x + (ox / od) * 0.5;
      this.pos.z = o.z + (oz / od) * 0.5;
    }
    const g = ground?.probe(this.pos.x, this.pos.z, o.y + 1.2).ground;
    const gy = g !== undefined && Number.isFinite(g) && Math.abs(g - o.y) < 1.5 ? g : o.y;
    this.pos.y += (gy - this.pos.y) * Math.min(1, dt * 10);
    a.root.position.copy(this.pos);
    a.root.rotation.set(0, this.yaw, 0);
    this.doing = "follow";
    const state: AvatarState = this.v > 3.2 ? "run" : this.v > 0.25 ? "walk" : "idle";
    a.update(dt, state, this.v, turn);
  }

  private holdBells() {
    for (const hand of ["handL", "handR"]) {
      const g = new THREE.Group();
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.13, 8), new THREE.MeshStandardMaterial({ color: "#c9ccd0", metalness: 0.6, roughness: 0.35 }));
      g.add(handle);
      for (const s of [-1, 1]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 14), new THREE.MeshStandardMaterial({ color: "#d9467a", roughness: 0.5 }));
        w.position.y = s * 0.075;
        g.add(w);
      }
      g.rotation.z = Math.PI / 2;
      g.position.set(0, -0.07, 0.02);
      this.avatar.attach(hand, g);
      this.bells.push(g);
    }
  }
  private dropBells() {
    for (const b of this.bells) b.removeFromParent();
    this.bells = [];
  }
}
