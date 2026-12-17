/**
 * PulseEats: delivery riders on orange scooters.
 *
 *  - Riders work the city all day: ride the roads to a door, park at the kerb, walk the order to
 *    the door, and ride on to the next. On the road they are proper traffic (Traffic3D guests):
 *    left lane, stop at red lights, give way at junctions, keep their distance from the car in
 *    front, never ride through another vehicle.
 *  - Order from your phone and one comes to you: they ride to the nearest road, park, and walk
 *    the last stretch to wherever you are standing, then hand it over. Too far from a road (the
 *    meadow, the pier)? A delivery drone flies it in instead.
 */
import * as THREE from "three";
import type { CityEngine } from "./engine";
import type { Car3, Traffic3D } from "./traffic3d";
import type { VehicleSpec } from "./vehicles";
import { Avatar } from "./avatar3d";
import { canvasTexture } from "./parts";

/** A delivery scooter on the road: 40 km/h tops, nippy off the line. */
const SCOOTER: VehicleSpec = { type: "scooter", length: 1.9, width: 0.8, vmax: 11, accel: 2.8, share: 0, paints: ["#ff6a1a"] };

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
  /** Its place in the traffic while riding. */
  car: Car3 | null;
  /** How long it has been held up (not at a red light). */
  held: number;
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
    const r: Rider = { scooter, a, car: null, held: 0, state: "wait", timer: 0, job: { kind: "npc" }, park: new THREE.Vector3(), walkTo: new THREE.Vector3(), yaw: 0 };
    scooter.visible = a.root.visible = false;
    this.riders.push(r);
    return r;
  }

  /** Put rider r on the road from junction a to junction b (null if there's no room there now). */
  private launch(r: Rider, a: number, b: number, scatter = false) {
    const c = this.traffic.addGuest(a, b, SCOOTER, () => this.arrived(r), {
      scatter,
      // Towed out of a hopeless jam: try again in a bit.
      lost: () => {
        r.car = null;
        if (r.job.kind === "you") this.routeYou(r);
        else {
          r.state = "wait";
          r.timer = 3;
        }
      },
    });
    if (!c) return false;
    r.car = c;
    r.held = 0;
    r.state = "ride";
    r.a.prop("box", false);
    r.a.arms = null;
    return true;
  }

  /** Pulled up at the end of the route: park at the kerb (on the left). */
  private arrived(r: Rider) {
    const c = r.car;
    r.car = null;
    if (!c) return;
    r.yaw = c.yaw;
    const left = new THREE.Vector3(Math.cos(c.yaw), 0, -Math.sin(c.yaw));
    r.park.set(c.x, c.y, c.z).addScaledVector(left, 1.5);
    r.scooter.position.copy(r.park);
    r.state = "park";
    r.timer = 1.2;
  }

  private npcJob(r: Rider, scatter = false) {
    const T = this.traffic;
    const nodes = T.nodes.length;
    for (let tries = 0; tries < 8; tries++) {
      const a = Math.floor(Math.random() * nodes), b = Math.floor(Math.random() * nodes);
      const d = Math.hypot(T.nodes[a].x - T.nodes[b].x, T.nodes[a].y - T.nodes[b].y);
      if (d < 250 || d > 1100) continue;
      if (this.launch(r, a, b, scatter)) {
        r.job = { kind: "npc" };
        return;
      }
    }
    r.state = "wait";
    r.timer = 5;
  }

  /** Route a rider on your order to the junction nearest you, from a few blocks away. */
  private routeYou(r: Rider, fresh = false): boolean {
    if (r.job.kind !== "you") return false;
    const T = this.traffic, me = r.job.to();
    const near = T.nearestNode(me.x, me.z);
    // From where the rider is if it's already out, else from a few blocks away.
    const here = !fresh && (r.scooter.visible || r.state !== "wait") ? T.nearestNode(r.scooter.position.x, r.scooter.position.z) : -1;
    const starts: number[] = here >= 0 && here !== near ? [here] : [];
    for (let k = 0; k < 40 && starts.length < 6; k++) {
      const c = Math.floor(Math.random() * T.nodes.length);
      const d = Math.hypot(T.nodes[c].x - T.nodes[near].x, T.nodes[c].y - T.nodes[near].y);
      if (d > 140 && d < 420) starts.push(c);
    }
    for (const a of starts) if (this.launch(r, a, near)) return true;
    return false;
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
      if (nd > 90 || !T.nodes.length || o.by === "drone") {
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
      // A rider from a few blocks away: a free one (waiting, or out of sight), or a new one.
      const free = this.riders.find((x) => x.job.kind === "npc" && (x.state === "wait" || !x.scooter.visible));
      const r = free ?? (this.riders.length < 8 ? this.makeRider() : null);
      if (!r) {
        o.by = "drone";
        return dispatch();
      }
      if (r.car) this.traffic.removeGuest(r.car);
      r.car = null;
      r.state = "wait";
      r.job = { kind: "you", order: o, to, done };
      if (!this.routeYou(r)) {
        r.job = { kind: "npc" };
        r.timer = 2;
        o.by = "drone";
        return dispatch();
      }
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
      // The traffic sim drives it; we just sit the scooter where its car is.
      const c = r.car;
      if (!c) {
        r.state = "wait";
        r.timer = 2;
      } else {
        r.scooter.position.set(c.x, c.y, c.z);
        r.yaw = c.yaw;
        r.scooter.rotation.set(-c.pitch, c.yaw, 0, "YXZ");
        if (r.job.kind === "you") {
          const me = r.job.to();
          r.job.order.dist = Math.round(r.scooter.position.distanceTo(me));
          if (r.job.order.dist < 120) r.job.order.status = "arriving";
        }
        // Held up in a jam (a red light doesn't count) for a long time.
        r.held = c.v < 0.1 && c.reason !== "red" ? r.held + dt : 0;
        if (r.job.kind === "you" && r.held > 60) {
          // Your order: park here and walk the rest of the way.
          this.traffic.removeGuest(c);
          this.arrived(r);
        } else if (r.held > 40 && !near) {
          // Out of sight: start again somewhere that's moving.
          this.traffic.removeGuest(c);
          r.car = null;
          if (r.job.kind === "you") {
            if (!this.routeYou(r, true)) {
              r.car = c;
              this.arrived(r);
            }
          } else this.npcJob(r, true);
        }
      }
    } else if (r.state === "park") {
      r.timer -= dt;
      if (r.timer <= 0) {
        r.state = "walk";
        // Off on the kerb side (left), and to the door.
        const left = new THREE.Vector3(Math.cos(r.yaw), 0, -Math.sin(r.yaw));
        r.scooter.rotation.set(0, r.yaw, 0);
        r.a.root.position.copy(r.park).addScaledVector(left, 0.7);
        r.a.prop("box", true);
        r.a.arms = "carry";
        r.walkTo.copy(r.job.kind === "you" ? r.job.to() : r.park.clone().addScaledVector(left, 6));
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
      if (near) r.a.update(dt, "bike", r.state === "ride" && r.car ? r.car.v : 0, 0);
    }
    r.a.root.visible = r.scooter.visible = r.state !== "wait" && (near || r.job.kind === "you");
  }
}
