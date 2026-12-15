/**
 * PulseEats: delivery riders on orange scooters.
 *
 *  - Riders work the city all day: ride the roads (in the left lane) to a door, park, walk the
 *    order to the door, and ride on to the next.
 *  - Order from your phone and one comes to you: they ride to the nearest road, park, and walk
 *    the last stretch to wherever you are standing, then hand it over. Too far from a road (the
 *    meadow, the pier)? A delivery drone flies it in instead.
 */
import * as THREE from "three";
import type { CityEngine } from "./engine";
import type { Traffic3D } from "./traffic3d";
import { Avatar } from "./avatar3d";
import { canvasTexture } from "./parts";

const LANE = 1.9;
const SPEED = 9;

export interface Order {
  id: number;
  item: string;
  emoji: string;
  status: "placed" | "preparing" | "on the way" | "arriving" | "delivered";
  eta: number;
  by: "rider" | "drone";
  /** Distance to you (m), while on the way. */
  dist: number;
}

type Job = { kind: "npc" } | { kind: "you"; order: Order; to: () => THREE.Vector3; done: (o: Order) => void };
type Rider = {
  scooter: THREE.Group;
  a: Avatar;
  path: THREE.Vector3[];
  i: number;
  f: number;
  state: "ride" | "park" | "walk" | "back" | "wait";
  timer: number;
  job: Job;
  park: THREE.Vector3;
  walkTo: THREE.Vector3;
  yaw: number;
};

function brandTexture() {
  return canvasTexture(256, 256, (g, W, H) => {
    g.fillStyle = "#ff6a1a";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#fff";
    g.font = "bold 54px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("Pulse", W / 2, H / 2 - 30);
    g.fillText("Eats", W / 2, H / 2 + 34);
    g.beginPath();
    g.arc(W / 2, H / 2 + 92, 14, 0, Math.PI * 2);
    g.fill();
  });
}

function buildScooter(tex: THREE.Texture | null) {
  const g = new THREE.Group();
  const orange = new THREE.MeshStandardMaterial({ color: "#ff6a1a", roughness: 0.4, metalness: 0.2 });
  const dark = new THREE.MeshStandardMaterial({ color: "#1c1d22", roughness: 0.6 });
  const chrome = new THREE.MeshStandardMaterial({ color: "#cfd3da", roughness: 0.25, metalness: 0.9 });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    o.castShadow = true;
    g.add(o);
    return o;
  };
  for (const z of [0.6, -0.55]) add(new THREE.TorusGeometry(0.2, 0.07, 8, 16), dark, 0, 0.27, z, 0, Math.PI / 2, 0);
  add(new THREE.BoxGeometry(0.34, 0.16, 1.0), orange, 0, 0.36, 0.02); // floorboard
  add(new THREE.BoxGeometry(0.36, 0.42, 0.55), orange, 0, 0.56, -0.38); // rear body
  add(new THREE.BoxGeometry(0.34, 0.1, 0.55), dark, 0, 0.8, -0.32); // seat
  add(new THREE.BoxGeometry(0.3, 0.7, 0.14), orange, 0, 0.66, 0.5, -0.25); // front shield
  add(new THREE.CylinderGeometry(0.025, 0.025, 0.4, 8), chrome, 0, 0.98, 0.58, -0.25);
  add(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 8), chrome, 0, 1.15, 0.62, 0, 0, Math.PI / 2); // handlebar
  add(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: "#fff4d0" }), 0, 0.98, 0.64);
  // The delivery box on the back, branded.
  const boxMat = tex ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }) : orange;
  add(new THREE.BoxGeometry(0.46, 0.44, 0.46), boxMat, 0, 1.08, -0.52);
  return g;
}

function buildDrone() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.4), new THREE.MeshStandardMaterial({ color: "#f4f5f7", roughness: 0.4 }));
  g.add(body);
  const rotors: THREE.Mesh[] = [];
  for (const [x, z] of [[0.35, 0.35], [-0.35, 0.35], [0.35, -0.35], [-0.35, -0.35]]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.5), new THREE.MeshStandardMaterial({ color: "#2a2b30" }));
    arm.position.set(x / 2, 0, z / 2);
    arm.rotation.y = Math.atan2(x, z);
    g.add(arm);
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.01, 0.04), new THREE.MeshStandardMaterial({ color: "#1a1b1f" }));
    r.position.set(x, 0.08, z);
    g.add(r);
    rotors.push(r);
  }
  const pkg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.28), new THREE.MeshStandardMaterial({ color: "#ff6a1a" }));
  pkg.position.y = -0.2;
  g.add(pkg);
  g.userData.rotors = rotors;
  g.userData.pkg = pkg;
  return g;
}

export class Deliveries {
  group = new THREE.Group();
  riders: Rider[] = [];
  orders: Order[] = [];
  private tex: THREE.Texture | null = null;
  private drone: { g: THREE.Group; to: () => THREE.Vector3; order: Order; done: (o: Order) => void; t: number; from: THREE.Vector3 } | null = null;
  private seq = 1;

  constructor(engine: CityEngine, private traffic: Traffic3D, npc = 4) {
    void engine;
    this.group.name = "deliveries";
    this.tex = brandTexture();
    const start = () => {
      for (let k = 0; k < npc; k++) {
        const r = this.makeRider();
        if (r) this.npcJob(r, true);
      }
    };
    if (typeof window === "undefined") start();
    else if (typeof requestIdleCallback === "function") requestIdleCallback(start, { timeout: 5000 });
    else setTimeout(start, 2000);
  }

  private makeRider(): Rider | null {
    const scooter = buildScooter(this.tex);
    const a = new Avatar({ look: { jacket: "#ff6a1a", trim: "#1c1d22", tee: "#1c1d22", outfit: "bomber", glasses: false } });
    // A helmet.
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), new THREE.MeshStandardMaterial({ color: "#ff6a1a", roughness: 0.3 }));
    helmet.position.set(0, 0.11, -0.005);
    a.attach("head", helmet);
    this.group.add(scooter, a.root);
    const r: Rider = { scooter, a, path: [], i: 0, f: 0, state: "wait", timer: 0, job: { kind: "npc" }, park: new THREE.Vector3(), walkTo: new THREE.Vector3(), yaw: 0 };
    this.riders.push(r);
    return r;
  }

  /** Road path between two nodes as points in the left lane, every few metres. */
  private roadPath(a: number, b: number) {
    const T = this.traffic;
    const route = a === b ? [T.edges.find((e) => e.from === a)?.id ?? 0] : T.route(a, b);
    if (!route || !route.length) return null;
    const pts: THREE.Vector3[] = [];
    for (const eid of route) {
      const e = T.edges[eid];
      const A = T.nodes[e.from];
      for (let s = e.s0; s <= e.s1; s += 4) pts.push(new THREE.Vector3(A.x + e.dir.x * s + e.dir.y * LANE, T.heightAt(eid, s) + 0.02, A.y + e.dir.y * s - e.dir.x * LANE));
    }
    return pts.length > 1 ? pts : null;
  }

  private npcJob(r: Rider, scatter = false) {
    const T = this.traffic;
    const nodes = T.nodes.length;
    for (let tries = 0; tries < 8; tries++) {
      const a = Math.floor(Math.random() * nodes), b = Math.floor(Math.random() * nodes);
      const d = Math.hypot(T.nodes[a].x - T.nodes[b].x, T.nodes[a].y - T.nodes[b].y);
      if (d < 250 || d > 1100) continue;
      const p = this.roadPath(a, b);
      if (!p) continue;
      r.path = p;
      r.i = scatter ? Math.floor(Math.random() * (p.length - 2)) : 0;
      r.f = 0;
      r.state = "ride";
      r.job = { kind: "npc" };
      r.a.prop("box", false);
      return;
    }
    r.state = "wait";
    r.timer = 5;
  }

  /** Order something to wherever `to()` is (your position, read as the rider gets close). */
  order(item: string, emoji: string, to: () => THREE.Vector3, done: (o: Order) => void, onUpdate?: () => void): Order {
    const me = to();
    const o: Order = { id: this.seq++, item, emoji, status: "placed", eta: 0, by: "rider", dist: 0 };
    this.orders.unshift(o);
    this.orders = this.orders.slice(0, 8);
    const T = this.traffic;
    const near = T.nearestNode(me.x, me.z);
    const nd = T.nodes[near] ? Math.hypot(T.nodes[near].x - me.x, T.nodes[near].y - me.z) : Infinity;
    // Preparing first (a short wait), then out for delivery.
    setTimeout(() => {
      o.status = "preparing";
      onUpdate?.();
    }, 1200);
    const dispatch = () => {
      if (nd > 90 || !T.nodes.length) {
        // Off the road network: the drone brings it.
        o.by = "drone";
        const g = buildDrone();
        const from = me.clone().add(new THREE.Vector3(80, 60, -40));
        g.position.copy(from);
        this.group.add(g);
        this.drone = { g, to, order: o, done, t: 0, from };
        o.status = "on the way";
        onUpdate?.();
        return;
      }
      // A rider from a few blocks away.
      let start = -1;
      for (let k = 0; k < 30 && start < 0; k++) {
        const c = Math.floor(Math.random() * T.nodes.length);
        const d = Math.hypot(T.nodes[c].x - T.nodes[near].x, T.nodes[c].y - T.nodes[near].y);
        if (d > 140 && d < 420) start = c;
      }
      const path = this.roadPath(start < 0 ? near : start, near);
      const r = this.riders.find((x) => x.job.kind === "npc") ?? this.makeRider();
      if (!r || !path) {
        o.by = "drone";
        return dispatch();
      }
      r.path = path;
      r.i = 0;
      r.f = 0;
      r.state = "ride";
      r.job = { kind: "you", order: o, to, done };
      r.a.prop("box", false);
      o.status = "on the way";
      onUpdate?.();
    };
    setTimeout(dispatch, 6000);
    return o;
  }

  update(dt: number, cam?: THREE.Vector3) {
    for (const r of this.riders) this.step(r, dt, cam);
    if (this.drone) {
      const D = this.drone;
      D.t += dt;
      const tgt = D.to().clone().add(new THREE.Vector3(0.9, 1.6, 0.9));
      const p = D.g.position;
      const d = p.distanceTo(tgt);
      D.order.dist = Math.round(d);
      if (d > 0.3) p.addScaledVector(tgt.clone().sub(p).normalize(), Math.min(d, (d > 20 ? 14 : 4) * dt));
      D.g.rotation.y += dt * 0.3;
      for (const rot of D.g.userData.rotors as THREE.Mesh[]) rot.rotation.y += dt * 60;
      if (d < 0.5 && D.order.status !== "delivered") {
        D.order.status = "delivered";
        (D.g.userData.pkg as THREE.Mesh).visible = false;
        D.done(D.order);
        D.t = -100;
      }
      if (D.order.status === "delivered") {
        p.y += dt * 6;
        if (D.t > -94) {
          D.g.removeFromParent();
          this.drone = null;
        }
      } else if (d < 25) D.order.status = "arriving";
    }
  }

  private step(r: Rider, dt: number, cam?: THREE.Vector3) {
    const near = !cam || r.scooter.position.distanceTo(cam) < 160;
    if (r.state === "wait") {
      r.timer -= dt;
      if (r.timer <= 0) this.npcJob(r);
    } else if (r.state === "ride") {
      // Along the road path at scooter speed.
      let move = SPEED * dt;
      while (move > 0 && r.i < r.path.length - 1) {
        const a = r.path[r.i], b = r.path[r.i + 1];
        const L = a.distanceTo(b) || 0.01;
        const left = (1 - r.f) * L;
        if (move < left) {
          r.f += move / L;
          move = 0;
        } else {
          move -= left;
          r.i++;
          r.f = 0;
        }
      }
      const a = r.path[Math.min(r.i, r.path.length - 1)], b = r.path[Math.min(r.i + 1, r.path.length - 1)];
      r.scooter.position.lerpVectors(a, b, r.f);
      if (b.distanceTo(a) > 0.01) r.yaw = Math.atan2(b.x - a.x, b.z - a.z);
      r.scooter.rotation.y = r.yaw;
      if (r.job.kind === "you") {
        const me = r.job.to();
        r.job.order.dist = Math.round(r.scooter.position.distanceTo(me));
        if (r.job.order.dist < 120) r.job.order.status = "arriving";
      }
      if (r.i >= r.path.length - 1) {
        // Park, take the order out of the box.
        r.state = "park";
        r.timer = 1.2;
        r.park.copy(r.scooter.position);
      }
    } else if (r.state === "park") {
      r.timer -= dt;
      if (r.timer <= 0) {
        r.state = "walk";
        r.a.root.position.copy(r.park).add(new THREE.Vector3(Math.cos(r.yaw), 0, -Math.sin(r.yaw)).multiplyScalar(-0.7));
        r.a.prop("box", true);
        r.a.arms = "carry";
        const side = new THREE.Vector3(Math.cos(r.yaw), 0, -Math.sin(r.yaw)).multiplyScalar(-6);
        r.walkTo.copy(r.job.kind === "you" ? r.job.to() : r.park.clone().add(side));
      }
    } else if (r.state === "walk" || r.state === "back") {
      const goal = r.state === "walk" ? (r.job.kind === "you" ? r.job.to() : r.walkTo) : r.park;
      const p = r.a.root.position;
      const d = Math.hypot(goal.x - p.x, goal.z - p.z);
      const stopAt = r.state === "walk" && r.job.kind === "you" ? 1.0 : 0.3;
      if (d > stopAt) {
        const sp = 1.5 * dt;
        p.x += ((goal.x - p.x) / d) * Math.min(sp, d);
        p.z += ((goal.z - p.z) / d) * Math.min(sp, d);
        p.y += (goal.y - p.y) * Math.min(1, dt * 2);
        r.a.root.rotation.y = Math.atan2(goal.x - p.x, goal.z - p.z);
        r.a.update(dt, "walk", 1.4, 0);
        return;
      }
      if (r.state === "walk") {
        // Hand-over.
        if (r.job.kind === "you") {
          r.job.order.status = "delivered";
          r.job.done(r.job.order);
        }
        r.a.prop("box", false);
        r.a.arms = null;
        r.state = "back";
        r.a.trigger("wave");
        r.timer = 1;
      } else {
        r.job = { kind: "npc" };
        this.npcJob(r);
      }
    }
    // On the scooter while riding or parked-waiting; on foot otherwise.
    const onFoot = r.state === "walk" || r.state === "back";
    if (!onFoot) {
      r.a.root.position.copy(r.scooter.position);
      r.a.root.rotation.y = r.yaw;
      r.a.root.position.add(new THREE.Vector3(Math.sin(r.yaw) * -0.25, -0.18, Math.cos(r.yaw) * -0.25));
      if (near) r.a.update(dt, "bike", r.state === "ride" ? SPEED : 0, 0);
    }
    r.a.root.visible = r.scooter.visible = near || r.job.kind === "you";
  }
}
