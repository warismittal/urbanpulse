/**
 * Life in the city: Victorian street lamps, a vintage steam train with a level
 * crossing, the airliner's full landing / taxi / take-off cycle, a working
 * fairground (Ferris wheel, carousel, swing ride, string lights, crowd),
 * rowing boats with lanterns and the river ferry, bird flocks, aviation
 * warning lights, and an open horizon of distant islands, ships and a
 * lighthouse.
 *
 * Everything is driven by `engine.night` (0 day .. 1 night) so lights come on
 * at dusk and go off at dawn.
 */
import { airCon } from "./aircon3d";
import { PoliceStation } from "./police3d";
import * as THREE from "three";
import { Deliveries } from "./delivery3d";
import { ADVENTURE, CENTER, CLOCK_TOWER, FAIR, FAIR_SQUARE, NT_NODE0, PLACES, RAIL, RUNWAY } from "./config";
import type { CityEngine } from "./engine";
import type { Traffic3D } from "./traffic3d";
import { mergeParts } from "./vehicles";
import { at, GEAR, glowMat, type Part, person, softTexture, tint, vmat } from "./parts";
import { Scenery } from "./scenery3d";
import { NewTown } from "./district3d";
import { FallingLeaves, Potholes, weatherMetals } from "./wear3d";

const cyl3 = (rt: number, rb: number, h: number, x: number, y: number, z: number, c: string, seg = 12) => tint(at(new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z), c);
const box3 = (w: number, h: number, d: number, x: number, y: number, z: number, c: string) => tint(at(new THREE.BoxGeometry(w, h, d), x, y, z), c);

/* ================================================================ lamps */

class StreetLamps {
  group = new THREE.Group();
  private glass: THREE.MeshBasicMaterial;
  private pools: THREE.MeshBasicMaterial;
  count = 0;

  constructor(traffic: Traffic3D) {
    const spots: { x: number; y: number; z: number; yaw: number }[] = [];
    const seen = new Set<string>();
    for (const e of traffic.edges) {
      const key = `${Math.min(e.from, e.to)}-${Math.max(e.from, e.to)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      // New Town and its causeway have their own lantern lamps.
      if (e.from >= NT_NODE0 || e.to >= NT_NODE0) continue;
      const a = traffic.nodes[e.from];
      const step = 21;
      const n = Math.floor((e.length - 16) / step);
      for (let k = 0; k <= n; k++) {
        const s = 8 + k * step + ((e.length - 16) - n * step) / 2;
        if (s < 7 || s > e.length - 7) continue;
        const side = k % 2 === 0 ? 1 : -1;
        const lat = (e.name === "River Bridge" ? 4.3 : 5.3) * side;
        spots.push({ x: a.x + e.dir.x * s + e.dir.y * lat, z: a.y + e.dir.y * s - e.dir.x * lat, y: traffic.heightAt(e.id, s), yaw: Math.atan2(e.dir.x, e.dir.y) + (side > 0 ? -Math.PI / 2 : Math.PI / 2) });
      }
    }
    this.count = spots.length;

    // Cast-iron Victorian post: plinth, fluted column, scroll arm, lantern cage and cap.
    const iron = "#1f2a24";
    const post = mergeParts([
      tint(at(new THREE.CylinderGeometry(0.32, 0.4, 0.55, 8), 0, 0.27, 0), iron),
      tint(at(new THREE.CylinderGeometry(0.2, 0.28, 0.5, 8), 0, 0.8, 0), iron),
      tint(at(new THREE.CylinderGeometry(0.08, 0.12, 3.6, 8), 0, 2.8, 0), iron),
      tint(at(new THREE.TorusGeometry(0.16, 0.035, 6, 12).rotateX(Math.PI / 2), 0, 4.2, 0), iron),
      tint(at(new THREE.BoxGeometry(0.06, 0.06, 0.9), 0, 4.45, 0.35), iron),
      tint(at(new THREE.CylinderGeometry(0.26, 0.16, 0.12, 4).rotateY(Math.PI / 4), 0, 4.6, 0.75), iron),
      tint(at(new THREE.ConeGeometry(0.36, 0.38, 4).rotateY(Math.PI / 4), 0, 5.28, 0.75), iron),
      tint(at(new THREE.SphereGeometry(0.06, 6, 4), 0, 5.52, 0.75), iron),
    ]);
    const lantern = tint(at(new THREE.CylinderGeometry(0.27, 0.19, 0.48, 4).rotateY(Math.PI / 4), 0, 4.92, 0.75), "#ffe0a3");
    const posts = new THREE.InstancedMesh(post, vmat(0.55, 0.5), spots.length);
    this.glass = glowMat();
    const lamps = new THREE.InstancedMesh(lantern, this.glass, spots.length);
    // Pools of light on the ground at night.
    const poolGeo = new THREE.CircleGeometry(6.5, 24);
    poolGeo.rotateX(-Math.PI / 2);
    this.pools = new THREE.MeshBasicMaterial({ map: softTexture(64), color: "#ffc27a", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4 });
    const pools = new THREE.InstancedMesh(poolGeo, this.pools, spots.length);
    pools.renderOrder = 2;
    const m = new THREE.Object3D();
    spots.forEach((p, i) => {
      m.position.set(p.x, p.y, p.z);
      m.rotation.set(0, p.yaw, 0);
      m.updateMatrix();
      posts.setMatrixAt(i, m.matrix);
      lamps.setMatrixAt(i, m.matrix);
      m.position.set(p.x + Math.sin(p.yaw) * 0.75, p.y + 0.12, p.z + Math.cos(p.yaw) * 0.75);
      m.updateMatrix();
      pools.setMatrixAt(i, m.matrix);
    });
    posts.castShadow = true;
    for (const im of [posts, lamps, pools]) im.frustumCulled = false;
    this.group.add(posts, lamps, pools);
  }

  /** Power cut in the old city (live-ops substation trip). */
  blackout = false;

  update(night: number, t: number) {
    // Lamps warm up over a few seconds with a slight flicker, like gas mantles.
    const on = this.blackout ? 0 : THREE.MathUtils.smoothstep(night, 0.15, 0.55);
    this.glass.color.setRGB(0.55 + on * 3.2, 0.5 + on * 2.4, 0.42 + on * 1.3).multiplyScalar(0.97 + 0.03 * Math.sin(t * 13));
    this.pools.opacity = on * 0.55;
  }
}

/* ================================================================ train */

interface TrainCar {
  obj: THREE.Group;
  offset: number; // distance behind the front of the train
  length: number;
  wheels: THREE.Object3D[];
}

class SteamTrain {
  group = new THREE.Group();
  private cars: TrainCar[] = [];
  private x = RAIL.x0 - 60;
  private dir = 1;
  private v = 0;
  private phase: "hidden" | "run" | "dwell" = "hidden";
  private timer = 6;
  private puffs: THREE.Sprite[] = [];
  private puffData: { life: number; vx: number; vy: number; vz: number; s0: number }[] = [];
  private puffClock = 0;
  private windows: THREE.MeshBasicMaterial;
  private headlamp: THREE.MeshBasicMaterial;
  private beam: THREE.SpotLight;
  private stationStopped = false;
  status = "In the west tunnel";
  /** Someone is riding in the cab: shorter waits in the tunnels and at the station. */
  riding = false;
  /** True while the rider walks the saloon coach (its exterior is hidden). */
  insideCoach = false;

  get rideState() {
    const coach = this.cars[3] ?? this.cars[this.cars.length - 1];
    return { x: this.x, dir: this.dir, v: this.v, visible: this.phase !== "hidden", loco: this.cars[0].length, phase: this.phase, coach: coach.offset + coach.length / 2, coachFront: coach.offset };
  }
  /** Called with true when the train nears a level crossing at x. */
  crossings: { x: number; closed: boolean; onChange?: (closed: boolean) => void }[] = [];

  constructor(scene: THREE.Group) {
    this.windows = new THREE.MeshBasicMaterial({ color: "#ffd38a", toneMapped: false });
    this.headlamp = new THREE.MeshBasicMaterial({ color: "#fff1c4", toneMapped: false });
    this.cars.push(this.makeLoco());
    this.cars.push(this.makeTender(this.cars[0].offset + this.cars[0].length + 0.6));
    let off = this.cars[1].offset + this.cars[1].length + 0.8;
    for (let i = 0; i < 3; i++) {
      const c = this.makeCoach(off, i);
      this.cars.push(c);
      off += c.length + 0.8;
    }
    for (const c of this.cars) this.group.add(c.obj);

    this.beam = new THREE.SpotLight("#ffe7b0", 0, 70, 0.45, 0.6, 1.5);
    this.group.add(this.beam, this.beam.target);

    const tex = softTexture(64);
    for (let i = 0; i < 46; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: "#e9e6df", transparent: true, opacity: 0, depthWrite: false }));
      s.visible = false;
      this.puffs.push(s);
      this.puffData.push({ life: 0, vx: 0, vy: 0, vz: 0, s0: 1 });
      scene.add(s);
    }
    this.buildPortals();
  }

  /** Locomotive: boiler, smokebox, chimney, dome, cab, red driving wheels and a cow-catcher. Faces +x. */
  private makeLoco(): TrainCar {
    const g = new THREE.Group();
    const L = 9.5;
    const black = "#1c1c1f";
    const brass = "#c9a441";
    const red = "#a3241e";
    const body = mergeParts([
      tint(at(new THREE.BoxGeometry(L, 0.35, 2.4), -L / 2, 1.05, 0), black), // frame
      tint(at(new THREE.CylinderGeometry(0.95, 0.95, 5.6, 16).rotateZ(Math.PI / 2), -3.9, 2.25, 0), black), // boiler
      tint(at(new THREE.CylinderGeometry(1.0, 1.0, 0.25, 16).rotateZ(Math.PI / 2), -1.15, 2.25, 0), brass), // smokebox ring
      tint(at(new THREE.CylinderGeometry(0.98, 0.98, 0.9, 16).rotateZ(Math.PI / 2), -0.65, 2.25, 0), "#26262a"), // smokebox
      tint(at(new THREE.CylinderGeometry(0.28, 0.36, 1.25, 10), -1.0, 3.6, 0), black), // chimney
      tint(at(new THREE.CylinderGeometry(0.42, 0.38, 0.14, 10), -1.0, 4.25, 0), black),
      tint(at(new THREE.SphereGeometry(0.5, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), -3.6, 3.15, 0), brass), // dome
      tint(at(new THREE.CylinderGeometry(0.22, 0.22, 0.5, 8), -5.2, 3.35, 0), brass), // whistle stack
      tint(at(new THREE.BoxGeometry(2.6, 2.4, 2.5), -8.0, 2.45, 0), red), // cab
      tint(at(new THREE.BoxGeometry(3.0, 0.18, 2.8), -8.0, 3.72, 0), black), // cab roof
      tint(at(new THREE.BoxGeometry(0.2, 0.9, 2.5), -0.05, 0.75, 0), "#7a1712"), // buffer beam
      tint(at(new THREE.ConeGeometry(1.3, 1.1, 4, 1).rotateZ(-Math.PI / 2).rotateX(Math.PI / 4), 0.5, 0.6, 0), "#3a3a3d"), // cow-catcher
      tint(at(new THREE.BoxGeometry(5.6, 0.12, 0.18), -3.9, 1.5, 1.05), brass), // running boards
      tint(at(new THREE.BoxGeometry(5.6, 0.12, 0.18), -3.9, 1.5, -1.05), brass),
    ]);
    g.add(new THREE.Mesh(body, vmat(0.45, 0.45)));
    const win = new THREE.Mesh(at(new THREE.BoxGeometry(1.2, 0.7, 2.52), -8.0, 2.95, 0), this.windows);
    g.add(win);
    const lamp = new THREE.Mesh(at(new THREE.CylinderGeometry(0.26, 0.26, 0.3, 10).rotateZ(Math.PI / 2), 0.05, 2.7, 0), this.headlamp);
    g.add(lamp);
    const wheels: THREE.Object3D[] = [];
    const wgeo = mergeParts([tint(new THREE.CylinderGeometry(0.8, 0.8, 0.18, 16).rotateX(Math.PI / 2), red), tint(at(new THREE.BoxGeometry(1.5, 0.12, 0.2), 0, 0, 0), "#d8d2c4")]);
    const sgeo = mergeParts([tint(new THREE.CylinderGeometry(0.45, 0.45, 0.16, 12).rotateX(Math.PI / 2), black)]);
    for (const [x, geo, y] of [[-2.2, sgeo, 0.45], [-4.2, wgeo, 0.8], [-6.0, wgeo, 0.8], [-7.8, wgeo, 0.8]] as [number, Part, number][]) {
      for (const z of [-1.15, 1.15]) {
        const w = new THREE.Mesh(geo, vmat(0.5, 0.5));
        w.position.set(x, y, z);
        g.add(w);
        wheels.push(w);
      }
    }
    // Coupling rods.
    const rod = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 0.08), new THREE.MeshStandardMaterial({ color: "#d8d2c4", metalness: 0.8, roughness: 0.3 }));
    rod.name = "rod";
    rod.position.set(-6.0, 0.8, 1.3);
    g.add(rod);
    const rod2 = rod.clone();
    rod2.position.z = -1.3;
    g.add(rod2);
    return { obj: g, offset: 0, length: L, wheels };
  }

  private makeTender(offset: number): TrainCar {
    const g = new THREE.Group();
    const L = 4.6;
    const body = mergeParts([
      tint(at(new THREE.BoxGeometry(L, 0.3, 2.4), -L / 2, 1.0, 0), "#1c1c1f"),
      tint(at(new THREE.BoxGeometry(L - 0.2, 1.7, 2.5), -L / 2, 2.0, 0), "#a3241e"),
      tint(at(new THREE.BoxGeometry(L - 0.6, 0.5, 2.1), -L / 2, 3.0, 0), "#141414"), // coal
      tint(at(new THREE.BoxGeometry(L - 0.1, 0.1, 2.55), -L / 2, 2.9, 0), "#c9a441"),
    ]);
    g.add(new THREE.Mesh(body, vmat(0.6, 0.3)));
    const wheels = this.bogies(g, L, 0.5);
    return { obj: g, offset, length: L, wheels };
  }

  private makeCoach(offset: number, i: number): TrainCar {
    const g = new THREE.Group();
    const L = 10.5;
    const paint = i % 2 ? "#2f4a3a" : "#5b1f22";
    const cream = "#e9dcc0";
    const roof = new THREE.CylinderGeometry(1.45, 1.45, L, 14, 1, false, 0.55, Math.PI - 1.1).rotateZ(Math.PI / 2);
    const body = mergeParts([
      tint(at(new THREE.BoxGeometry(L, 0.3, 2.3), -L / 2, 1.0, 0), "#1c1c1f"),
      tint(at(new THREE.BoxGeometry(L - 0.1, 1.0, 2.6), -L / 2, 1.75, 0), paint),
      tint(at(new THREE.BoxGeometry(L - 0.1, 0.25, 2.62), -L / 2, 2.4, 0), cream),
      tint(at(new THREE.BoxGeometry(L - 0.1, 0.4, 2.6), -L / 2, 3.12, 0), paint),
      tint(at(roof, -L / 2, 2.3, 0), "#3b3b3e"),
      tint(at(new THREE.BoxGeometry(0.5, 2.0, 2.0), -0.15, 2.0, 0), "#2a2a2c"), // vestibules
      tint(at(new THREE.BoxGeometry(0.5, 2.0, 2.0), -L + 0.15, 2.0, 0), "#2a2a2c"),
    ]);
    g.add(new THREE.Mesh(body, vmat(0.55, 0.2)));
    // Window band (lit at night).
    for (let k = 0; k < 6; k++) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.55, 2.64), this.windows);
      w.position.set(-1.2 - k * 1.6, 2.72, 0);
      g.add(w);
    }
    const wheels = this.bogies(g, L, 0.45);
    return { obj: g, offset, length: L, wheels };
  }

  private bogies(g: THREE.Group, L: number, r: number) {
    const wheels: THREE.Object3D[] = [];
    const geo = mergeParts([tint(new THREE.CylinderGeometry(r, r, 0.16, 12).rotateX(Math.PI / 2), "#202022"), tint(new THREE.BoxGeometry(r * 1.6, 0.08, 0.18), "#8a8a8a")]);
    for (const x of [-1.2, -2.4, -L + 2.4, -L + 1.2]) {
      for (const z of [-1.1, 1.1]) {
        const w = new THREE.Mesh(geo, vmat(0.5, 0.5));
        w.position.set(x, r, z);
        g.add(w);
        wheels.push(w);
      }
    }
    return wheels;
  }

  private buildPortals() {
    const stone = "#7d7468";
    for (const [x, face] of [[RAIL.x0, -1], [RAIL.x1, 1]] as [number, number][]) {
      const parts = [
        tint(at(new THREE.BoxGeometry(3, 9, 14), x + face * 1.5, RAIL.y + 4.5, RAIL.z), stone),
        tint(at(new THREE.BoxGeometry(5, 4, 20), x + face * 4.5, RAIL.y + 2, RAIL.z), "#6b8f4e"), // hillside
      ];
      const portal = new THREE.Mesh(mergeParts(parts), vmat(0.95, 0));
      portal.castShadow = true;
      portal.receiveShadow = true;
      // Dark opening.
      const hole = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 5.4), new THREE.MeshBasicMaterial({ color: "#050506" }));
      hole.position.set(x - face * 0.02, RAIL.y + 2.7, RAIL.z);
      hole.rotation.y = face > 0 ? -Math.PI / 2 : Math.PI / 2;
      const arch = new THREE.Mesh(new THREE.CircleGeometry(2.1, 16, 0, Math.PI), new THREE.MeshBasicMaterial({ color: "#050506" }));
      arch.position.set(x - face * 0.02, RAIL.y + 5.4, RAIL.z);
      arch.rotation.y = hole.rotation.y;
      this.group.add(portal, hole, arch);
    }
  }

  private trainLength() {
    const c = this.cars[this.cars.length - 1];
    return c.offset + c.length;
  }

  update(dt: number, night: number, t: number) {
    const total = this.trainLength();
    const vmax = 13;
    if (this.phase === "hidden") {
      if (this.riding) this.timer = Math.min(this.timer, 2.5);
      this.timer -= dt;
      this.group.visible = false;
      if (this.timer <= 0) {
        this.phase = "run";
        this.stationStopped = false;
        this.x = this.dir > 0 ? RAIL.x0 - 2 : RAIL.x1 + 2;
        this.v = vmax * 0.6;
      }
    } else if (this.phase === "dwell") {
      if (this.riding) this.timer = Math.min(this.timer, 8);
      this.timer -= dt;
      this.v = 0;
      this.status = `Boarding at Railway Station · departs in ${Math.ceil(this.timer)} s`;
      if (this.timer <= 0) this.phase = "run";
    }
    if (this.phase === "run") {
      // Brake for the station (front of the train stops past the platform centre).
      const stopAt = RAIL.station + this.dir * (total / 2);
      const toStop = (stopAt - this.x) * this.dir;
      let target = vmax;
      if (!this.stationStopped && toStop > 0) target = Math.min(vmax, Math.sqrt(2 * 0.7 * toStop) + 0.2);
      this.v += THREE.MathUtils.clamp(target - this.v, -1.2 * dt, 0.55 * dt);
      this.x += this.dir * this.v * dt;
      if (!this.stationStopped && toStop <= 0.3) {
        this.stationStopped = true;
        this.phase = "dwell";
        this.timer = 22;
        this.v = 0;
      } else this.status = this.stationStopped ? `Departing ${this.dir > 0 ? "east" : "west"} · ${(this.v * 3.6).toFixed(0)} km/h` : `Arriving at Railway Station · ${(this.v * 3.6).toFixed(0)} km/h`;
      // Into the far tunnel: hide and come back the other way.
      const tail = this.x - this.dir * total;
      if ((this.dir > 0 && tail > RAIL.x1 + 1) || (this.dir < 0 && tail < RAIL.x0 - 1)) {
        this.phase = "hidden";
        this.timer = 26;
        this.dir *= -1;
        this.status = `In the ${this.dir > 0 ? "west" : "east"} tunnel · next run in 26 s`;
      }
    }
    if (this.phase !== "hidden") {
      this.group.visible = true;
      for (const c of this.cars) {
        const x = this.x - this.dir * c.offset;
        c.obj.position.set(x, RAIL.y, RAIL.z);
        c.obj.rotation.y = this.dir > 0 ? 0 : Math.PI;
        // Hide cars still inside a tunnel.
        const back = x - this.dir * c.length;
        c.obj.visible = Math.max(x, back) > RAIL.x0 + 0.5 && Math.min(x, back) < RAIL.x1 - 0.5;
        // Walking the aisle: the coach's own shell is swapped for its interior.
        if (this.insideCoach && c === (this.cars[3] ?? this.cars[this.cars.length - 1])) c.obj.visible = false;
        for (const w of c.wheels) w.rotation.z -= (this.v * dt) / 0.7;
      }
      const loco = this.cars[0].obj;
      const ang = this.cars[0].wheels[2]?.rotation.z ?? 0;
      loco.children.filter((o) => o.name === "rod").forEach((r, i) => {
        r.position.x = -6.0 + Math.cos(ang) * 0.45;
        r.position.y = 0.8 + Math.sin(ang) * 0.45 * (i ? 1 : -1);
      });
      // Headlamp beam at night.
      this.beam.intensity = night * 220;
      this.beam.visible = night > 0.15;
      this.beam.position.set(this.x + this.dir * 0.3, RAIL.y + 2.7, RAIL.z);
      this.beam.target.position.set(this.x + this.dir * 30, RAIL.y, RAIL.z);
      // Chuff: puff rate grows with speed, plus a lazy plume while standing.
      this.puffClock -= dt;
      if (this.puffClock <= 0 && this.cars[0].obj.visible) {
        this.puffClock = this.v > 0.5 ? Math.max(0.12, 1.1 - this.v * 0.07) : 0.9;
        this.emit(this.x - this.dir * 1.0, RAIL.y + 4.4, RAIL.z, this.v);
      }
    }
    this.windows.color.setRGB(0.3 + night * 2.4, 0.25 + night * 1.75, 0.18 + night * 0.9);
    this.headlamp.color.setRGB(0.6 + night * 3, 0.58 + night * 2.8, 0.5 + night * 2);

    // Level crossings close while the train is within 70 m.
    for (const c of this.crossings) {
      const head = this.x;
      const tail = this.x - this.dir * total;
      const near = this.phase !== "hidden" && Math.min(Math.abs(head - c.x), Math.abs(tail - c.x), (head - c.x) * (tail - c.x) < 0 ? 0 : 999) < 70 && !((this.dir > 0 && tail > c.x + 4) || (this.dir < 0 && tail < c.x - 4));
      if (near !== c.closed) {
        c.closed = near;
        c.onChange?.(near);
      }
    }

    for (let i = 0; i < this.puffs.length; i++) {
      const d = this.puffData[i];
      const s = this.puffs[i];
      if (d.life <= 0) continue;
      d.life -= dt;
      s.position.x += d.vx * dt;
      s.position.y += d.vy * dt;
      s.position.z += d.vz * dt;
      d.vy *= 1 - dt * 0.25;
      const age = 1 - d.life / 4.5;
      s.scale.setScalar(d.s0 + age * 7);
      (s.material as THREE.SpriteMaterial).opacity = Math.max(0, (1 - age) * 0.7);
      (s.material as THREE.SpriteMaterial).color.setScalar(0.92 - night * 0.55 + Math.sin(t + i) * 0.02);
      if (d.life <= 0) s.visible = false;
    }
  }

  private emit(x: number, y: number, z: number, v: number) {
    const i = this.puffData.findIndex((d) => d.life <= 0);
    if (i < 0) return;
    const d = this.puffData[i];
    d.life = 4.5;
    d.vx = -this.dir * v * 0.35 + (Math.random() - 0.5) * 0.6;
    d.vy = 2.2 + Math.random() * 1.2;
    d.vz = (Math.random() - 0.5) * 0.8 + 0.4;
    d.s0 = 1.2;
    const s = this.puffs[i];
    s.visible = true;
    s.position.set(x, y, z);
  }

  get position() {
    return { x: this.x, z: RAIL.z, visible: this.phase !== "hidden" };
  }
}

/* ============================================================ crossing */

class LevelCrossing {
  group = new THREE.Group();
  private arms: THREE.Object3D[] = [];
  private lamps: THREE.MeshBasicMaterial;
  private angle = 0;
  closed = false;

  constructor(x: number, y: number) {
    this.lamps = new THREE.MeshBasicMaterial({ color: "#ff2a1a", toneMapped: false });
    const pole = new THREE.MeshStandardMaterial({ color: "#e9e6df", roughness: 0.6 });
    for (const side of [-1, 1]) {
      const z = RAIL.z + side * 5.2;
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.3, 0.5), pole);
      base.position.set(x - side * 5.4, y + 0.65, z);
      this.group.add(base);
      const pivot = new THREE.Group();
      pivot.position.set(x - side * 5.4, y + 1.2, z);
      const armGeo = new THREE.BoxGeometry(9.5, 0.18, 0.16);
      armGeo.translate(side * 4.75, 0, 0);
      const stripe = new THREE.Mesh(armGeo, new THREE.MeshStandardMaterial({ color: "#d7261e", roughness: 0.5 }));
      pivot.add(stripe);
      this.group.add(pivot);
      this.arms.push(pivot);
      const sig = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), this.lamps);
      sig.position.set(x - side * 5.4, y + 2.4, z);
      this.group.add(sig);
    }
  }

  update(dt: number, t: number) {
    const goal = this.closed ? 0 : 1.35;
    this.angle += THREE.MathUtils.clamp(goal - this.angle, -dt * 0.9, dt * 0.9);
    this.arms.forEach((a, i) => (a.rotation.z = (i === 0 ? 1 : -1) * this.angle));
    const on = this.closed && Math.floor(t * 2.5) % 2 === 0;
    this.lamps.color.setRGB(on ? 4 : 0.25, on ? 0.4 : 0.05, on ? 0.3 : 0.04);
  }
}

/* ============================================================== airliner */

interface Seg {
  kind: "path" | "circle" | "hold";
  len: number; // metres (or seconds for hold)
  v0: number;
  v1: number;
  at: (u: number) => THREE.Vector3; // u in metres along
  label: string;
  ground?: boolean;
}

function bezierSeg(p0: THREE.Vector3, p1: THREE.Vector3, p2: THREE.Vector3, p3: THREE.Vector3, v0: number, v1: number, label: string, ground = false): Seg {
  const curve = new THREE.CubicBezierCurve3(p0, p1, p2, p3);
  const len = curve.getLength();
  return { kind: "path", len, v0, v1, label, ground, at: (u) => curve.getPointAt(THREE.MathUtils.clamp(u / len, 0, 1)) };
}

class Airliner {
  private segs: Seg[] = [];
  private i = 0;
  private u = 0;
  private v = 30;
  private hold = 0;
  private yaw = 0;
  private pitch = 0;
  private roll = 0;
  private lift = 0;
  private departAt = -1;
  static readonly SLOT = 180;
  private prev = new THREE.Vector3();
  private navR: THREE.Mesh;
  private navG: THREE.Mesh;
  private strobe: THREE.Mesh;
  private landing: THREE.SpotLight;
  private runwayLights: THREE.MeshBasicMaterial;
  status = "Holding over the bay";
  group = new THREE.Group();
  /** Where the airliner is (live tracking). */
  get position() {
    return this.plane.position;
  }
  /** Ground speed, m/s. */
  get speed() {
    return this.v;
  }

  constructor(private plane: THREE.Object3D) {
    // Ground clearance from the model's bounding box.
    plane.position.set(0, 0, 0);
    plane.rotation.set(0, 0, 0);
    plane.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(plane);
    this.lift = -box.min.y;
    const span = Math.max(box.max.x - box.min.x, 6);

    const mk = (c: THREE.ColorRepresentation) => new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
    this.navR = mk(new THREE.Color(3, 0.2, 0.2));
    this.navG = mk(new THREE.Color(0.2, 3, 0.4));
    this.strobe = mk(new THREE.Color(4, 4, 4));
    this.navR.position.set(span / 2, box.min.y + (box.max.y - box.min.y) * 0.35, (box.min.z + box.max.z) / 2);
    this.navG.position.set(-span / 2, this.navR.position.y, this.navR.position.z);
    this.strobe.position.set(0, box.max.y, box.min.z);
    plane.add(this.navR, this.navG, this.strobe);
    this.landing = new THREE.SpotLight("#fff4dc", 0, 160, 0.35, 0.5, 1.4);
    this.landing.position.set(0, box.min.y + 1, box.max.z);
    const tgt = new THREE.Object3D();
    tgt.position.set(0, -10, box.max.z + 60);
    plane.add(this.landing, tgt);
    this.landing.target = tgt;

    // Runway edge lights.
    this.runwayLights = new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false });
    const pts: THREE.Vector3[] = [];
    for (let x = RUNWAY.x0; x <= RUNWAY.x1; x += 6) for (const dz of [-5.5, 5.5]) pts.push(new THREE.Vector3(x, RUNWAY.y + 0.12, RUNWAY.z + dz));
    // Approach lights east of the threshold.
    for (let k = 1; k <= 8; k++) pts.push(new THREE.Vector3(RUNWAY.x1 + k * 7, RUNWAY.y + 0.2, RUNWAY.z));
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 6, 4), this.runwayLights, pts.length);
    const m = new THREE.Matrix4();
    pts.forEach((p, i) => im.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z)));
    this.group.add(im);

    this.buildCycle();
    const p = this.segs[0].at(0);
    this.prev.copy(p);
  }

  private buildCycle() {
    const C = new THREE.Vector3(CENTER[0], 95, CENTER[2]);
    const R = 330;
    const ry = RUNWAY.y + this.lift;
    const z = RUNWAY.z;
    const V = (x: number, y: number, zz: number) => new THREE.Vector3(x, y, zz);
    const circ = (a0: number, a1: number, label: string): Seg => {
      const len = Math.abs(a1 - a0) * R;
      return { kind: "circle", len, v0: 34, v1: 34, label, at: (u) => {
        const a = a0 + (a1 - a0) * (u / len);
        return V(C.x + Math.cos(a) * R, C.y + Math.sin(a * 3) * 4, C.z + Math.sin(a) * R);
      } };
    };
    // Clockwise holding pattern (angle decreasing), joined at π and left at π/2 a lap later.
    const join = Math.PI;
    const leave = Math.PI / 2 - Math.PI * 2;
    const pLeave = V(C.x + Math.cos(leave) * R, C.y, C.z + Math.sin(leave) * R);
    const gate = V(RUNWAY.x1 + 300, 58, z);
    const td = V(RUNWAY.x1 - 6, ry, z);
    this.segs = [
      circ(join, leave, "Holding over the bay"),
      // Downwind, base and final: a left-hand circuit onto the runway heading west.
      bezierSeg(pLeave, pLeave.clone().add(V(260, -10, 0)), gate.clone().add(V(260, 0, 0)), gate, 34, 30, "Turning final, runway 27"),
      bezierSeg(gate, gate.clone().add(V(-120, -22, 0)), td.clone().add(V(90, 3, 0)), td, 30, 24, "On final approach · gear down"),
      bezierSeg(td, td.clone().add(V(-30, 0, 0)), V(RUNWAY.x0 + 40, ry, z), V(RUNWAY.x0 + 22, ry, z), 24, 6, "Touchdown · reversers", true),
      // Vacate the runway and taxi to the gate.
      bezierSeg(V(RUNWAY.x0 + 22, ry, z), V(RUNWAY.x0 - 6, ry, z), V(RUNWAY.gate[0] - 34, ry, RUNWAY.gate[1]), V(RUNWAY.gate[0], ry, RUNWAY.gate[1]), 6, 2, "Taxiing to the stand", true),
      { kind: "hold", len: 28, v0: 0, v1: 0, label: "On stand · boarding", ground: true, at: () => V(RUNWAY.gate[0], ry, RUNWAY.gate[1]) },
      bezierSeg(V(RUNWAY.gate[0], ry, RUNWAY.gate[1]), V(RUNWAY.gate[0] + 60, ry, RUNWAY.gate[1]), V(RUNWAY.x1 + 22, ry, z), V(RUNWAY.x1 - 4, ry, z), 2, 3, "Taxiing to runway 27", true),
      { kind: "hold", len: 6, v0: 0, v1: 0, label: "Lined up · cleared for take-off", ground: true, at: () => V(RUNWAY.x1 - 4, ry, z) },
      bezierSeg(V(RUNWAY.x1 - 4, ry, z), V(RUNWAY.x1 - 40, ry, z), V(RUNWAY.x0 + 10, ry, z), V(RUNWAY.x0 - 10, ry + 2, z), 3, 34, "Take-off roll", true),
      bezierSeg(V(RUNWAY.x0 - 10, ry + 2, z), V(RUNWAY.x0 - 140, 30, z), V(C.x + Math.cos(join) * R, C.y, C.z + Math.sin(join) * R - 160), V(C.x + Math.cos(join) * R, C.y, C.z + Math.sin(join) * R), 34, 34, "Climbing out"),
    ];
  }

  update(dt: number, night: number, t: number) {
    const seg = this.segs[this.i];
    let pos: THREE.Vector3;
    let label = seg.label;
    if (seg.kind === "hold") {
      this.hold += dt;
      this.v = 0;
      pos = seg.at(0);
      // Scheduled departures: the flight leaves the stand on the next 3-minute slot (after at least 25 s of boarding).
      const stand = seg.label.startsWith("On stand");
      if (stand && this.departAt < 0) this.departAt = Math.max(t + 25, Math.ceil(t / Airliner.SLOT) * Airliner.SLOT);
      const done = stand ? t >= this.departAt : this.hold >= seg.len;
      if (stand) {
        const left = Math.max(0, Math.ceil(this.departAt - t));
        label = `On stand · boarding · departs in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
      }
      if (done) {
        this.hold = 0;
        this.departAt = -1;
        this.next();
      }
    } else {
      const f = THREE.MathUtils.clamp(this.u / seg.len, 0, 1);
      const vt = Math.sqrt(Math.max(0.25, seg.v0 * seg.v0 + (seg.v1 * seg.v1 - seg.v0 * seg.v0) * f));
      this.v += (vt - this.v) * Math.min(1, dt * 2);
      this.u += Math.max(0.4, this.v) * dt;
      pos = seg.at(this.u);
      if (this.u >= seg.len) {
        this.u -= seg.len;
        this.next();
      }
    }
    this.status = label;
    const d = pos.clone().sub(this.prev);
    const h = Math.hypot(d.x, d.z);
    if (h > 1e-3) {
      const yaw = Math.atan2(d.x, d.z);
      let dy = yaw - this.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      const rate = dy / Math.max(dt, 1e-3);
      this.yaw = Math.atan2(Math.sin(this.yaw + dy), Math.cos(this.yaw + dy));
      const rollGoal = seg.ground ? 0 : THREE.MathUtils.clamp(-rate * 0.9, -0.5, 0.5);
      this.roll += (rollGoal - this.roll) * Math.min(1, dt * 1.5);
      let pitchGoal = -Math.atan2(d.y, h);
      if (seg.ground && seg.label.startsWith("Take-off") && this.v > 22) pitchGoal = -0.14; // rotate
      if (!seg.ground && seg.label.startsWith("On final")) pitchGoal = -0.06; // flare attitude
      if (seg.ground && !seg.label.startsWith("Take-off")) pitchGoal = 0;
      this.pitch += (pitchGoal - this.pitch) * Math.min(1, dt * 2);
    }
    this.prev.copy(pos);
    this.plane.position.copy(pos);
    this.plane.rotation.set(this.pitch, this.yaw, this.roll, "YXZ");

    // Lights: nav always on, strobe blinks, landing light on approach and at night.
    const blink = Math.floor(t * 1.2) % 2 === 0 && (t * 1.2) % 1 < 0.12;
    this.strobe.visible = blink;
    const approach = this.i >= 1 && this.i <= 3;
    this.landing.intensity = approach || this.i === 8 ? 60 + night * 400 : 0;
    this.landing.visible = this.landing.intensity > 0;
    const k = 0.4 + night * 3;
    this.runwayLights.color.setRGB(k, k * 0.95, k * 0.8);
  }

  private next() {
    this.i = (this.i + 1) % this.segs.length;
  }

  get phaseIndex() {
    return this.i;
  }
}

/* ============================================================ fairground */

class Fairground {
  group = new THREE.Group();
  private wheel = new THREE.Group();
  private gondolas: THREE.Object3D[] = [];
  private wheelBulbs!: THREE.InstancedMesh;
  private carousel = new THREE.Group();
  private horses: THREE.Object3D[] = [];
  private swingTop = new THREE.Group();
  private chairs: THREE.Object3D[] = [];
  private strings: THREE.InstancedMesh;
  private bulbMat: THREE.MeshBasicMaterial;
  private people: THREE.InstancedMesh;
  private crowd: { x: number; z: number; tx: number; tz: number; v: number; c: THREE.Color }[] = [];
  private rides = {
    wheel: { speed: 0, t: 0 },
    carousel: { speed: 0, t: 6 },
    swing: { speed: 0, t: 14 },
  };
  private wheelAngle = 0;
  private carAngle = 0;
  private swingAngle = 0;
  status = { wheel: "Loading", carousel: "Loading", swing: "Loading", visitors: 0 };
  readonly x: number;
  readonly z: number;
  readonly y: number;

  constructor(engine: CityEngine) {
    this.x = FAIR.x;
    this.z = FAIR.z;
    this.y = engine.surfaceY(FAIR.x, FAIR.z, (m) => /pavement|earth|grass|terrain|asphalt|road/i.test(m), 6) ?? 0.2;
    this.group.position.set(this.x, this.y, this.z);
    this.bulbMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

    // The square's own paving is the ground; the rides sit on it at a scale that fits the square.

    this.buildWheel();
    this.buildCarousel();
    this.buildSwing();
    this.buildStalls();

    // Festoon lights strung between poles round the plaza.
    const poles: THREE.Vector3[] = [];
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      poles.push(new THREE.Vector3(Math.cos(a) * 21, 5.2, Math.sin(a) * 21));
    }
    const bulbs: THREE.Vector3[] = [];
    const poleGeo = new THREE.CylinderGeometry(0.1, 0.12, 5.2, 6);
    poleGeo.translate(0, 2.6, 0);
    const poleMat = new THREE.MeshStandardMaterial({ color: "#4a3a2a" });
    for (let k = 0; k < poles.length; k++) {
      const a = poles[k];
      const b = poles[(k + 1) % poles.length];
      const pm = new THREE.Mesh(poleGeo, poleMat);
      pm.position.set(a.x, 0, a.z);
      this.group.add(pm);
      for (let i = 1; i < 10; i++) {
        const t = i / 10;
        const p = a.clone().lerp(b, t);
        p.y -= Math.sin(Math.PI * t) * 1.3;
        bulbs.push(p);
      }
      // Spokes to the Ferris wheel hub for a canopy of lights.
      if (k % 2 === 0) {
        const hub = new THREE.Vector3(0, 9, 0);
        for (let i = 1; i < 9; i++) {
          const t = i / 9;
          const p = a.clone().lerp(hub, t);
          p.y -= Math.sin(Math.PI * t) * 1.6;
          if (Math.hypot(p.x, p.z) > 9) bulbs.push(p);
        }
      }
    }
    const bulbGeo = tint(new THREE.SphereGeometry(0.16, 6, 4), "#ffffff");
    this.strings = new THREE.InstancedMesh(bulbGeo, this.bulbMat, bulbs.length);
    const m = new THREE.Matrix4();
    const pal = ["#ffd36b", "#ff6b6b", "#6bd6ff", "#9dff6b", "#ff9de0"].map((c) => new THREE.Color(c));
    bulbs.forEach((p, i) => {
      this.strings.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z));
      this.strings.setColorAt(i, pal[i % pal.length]);
    });
    this.group.add(this.strings);

    // Visitors milling about.
    const N = 70;
    const person = mergeParts([tint(at(new THREE.CylinderGeometry(0.22, 0.26, 1.1, 6), 0, 0.55, 0), "#ffffff"), tint(at(new THREE.SphereGeometry(0.2, 6, 5), 0, 1.35, 0), "#d9a77e")]);
    this.people = new THREE.InstancedMesh(person, vmat(0.8, 0), N);
    this.people.castShadow = true;
    const clothes = ["#2f5f9e", "#c43a32", "#f2c230", "#3a8f6a", "#e9e6df", "#7d4fa3", "#ff8a3d"];
    for (let i = 0; i < N; i++) {
      const p = this.freeSpot();
      const q = this.freeSpot();
      this.crowd.push({ x: p.x, z: p.z, tx: q.x, tz: q.z, v: 0.9 + Math.random() * 0.6, c: new THREE.Color(clothes[i % clothes.length]) });
    }
    // Rides, stalls and lights are modelled at full size and scaled to fit the square; people stay life-size.
    const rides = new THREE.Group();
    rides.scale.setScalar(FAIR.scale);
    for (const c of [...this.group.children]) rides.add(c);
    this.group.add(rides, this.people);
    this.group.traverse((o) => {
      const mm = o as THREE.Mesh;
      if (mm.isMesh && !(mm.material as THREE.Material).transparent) mm.castShadow = true;
    });
  }

  /** Somewhere on the plaza clear of the rides. */
  private freeSpot() {
    for (;;) {
      const a = Math.random() * Math.PI * 2;
      const r = 4 + Math.random() * 18;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (Math.hypot(x + 8, z - 2) < 6 && Math.abs(z - 2) < 3.5) continue; // wheel base
      if (Math.hypot(x - 9, z + 6) < 7.5) continue; // carousel
      if (Math.hypot(x - 8, z - 10) < 8) continue; // swing
      return { x, z };
    }
  }

  private buildWheel() {
    const R = 12;
    const hubY = 14;
    const steel = "#e8e4dc";
    const parts: Part[] = [];
    for (const zz of [-1.2, 1.2]) {
      parts.push(tint(at(new THREE.TorusGeometry(R, 0.18, 6, 64), 0, 0, zz), steel));
      parts.push(tint(at(new THREE.TorusGeometry(R * 0.55, 0.12, 6, 40), 0, 0, zz), steel));
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const sp = new THREE.BoxGeometry(0.1, R, 0.1);
        sp.translate(0, R / 2, 0);
        sp.rotateZ(a);
        sp.translate(0, 0, zz);
        parts.push(tint(sp, steel));
      }
    }
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const bar = new THREE.CylinderGeometry(0.07, 0.07, 2.6, 6).rotateX(Math.PI / 2);
      bar.translate(Math.cos(a) * R, Math.sin(a) * R, 0);
      parts.push(tint(bar, steel));
    }
    parts.push(tint(new THREE.CylinderGeometry(0.8, 0.8, 3.2, 12).rotateX(Math.PI / 2), "#c43a32"));
    const rim = new THREE.Mesh(mergeParts(parts), vmat(0.35, 0.6));
    this.wheel.add(rim);
    this.wheel.position.set(-8, hubY, 2);
    // A-frame legs.
    const legs: Part[] = [];
    for (const zz of [-2.2, 2.2]) {
      for (const s of [-1, 1]) {
        const len = Math.hypot(hubY, 7);
        const l = new THREE.BoxGeometry(0.45, len, 0.45);
        l.translate(0, len / 2, 0);
        l.rotateZ(s * Math.atan2(7, hubY));
        l.translate(s * 7, 0, zz);
        legs.push(tint(l, "#c43a32"));
      }
    }
    legs.push(tint(at(new THREE.BoxGeometry(5, 0.8, 4), 0, 0.4, 0), "#6e4a2e")); // boarding platform
    const frame = new THREE.Mesh(mergeParts(legs), vmat(0.5, 0.4));
    frame.position.set(-8, 0, 2);
    this.group.add(frame, this.wheel);

    // Gondolas hang from the rim and stay level.
    const gcols = ["#ff6b6b", "#ffd36b", "#6bd6ff", "#9dff6b"];
    for (let k = 0; k < 16; k++) {
      const g = mergeParts([
        tint(at(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 4), 0, -0.6, 0), "#888888"),
        tint(at(new THREE.CylinderGeometry(0.9, 0.7, 1.1, 8), 0, -1.7, 0), gcols[k % 4]),
        tint(at(new THREE.ConeGeometry(1.0, 0.5, 8), 0, -0.95, 0), "#f4f2ec"),
      ]);
      const o = new THREE.Mesh(g, vmat(0.5, 0.2));
      this.gondolas.push(o);
      this.group.add(o);
    }
    // Bulbs on the rim (chase lights).
    const bulb = tint(new THREE.SphereGeometry(0.2, 6, 4), "#ffffff");
    this.wheelBulbs = new THREE.InstancedMesh(bulb, this.bulbMat, 96);
    const m = new THREE.Matrix4();
    for (let i = 0; i < 96; i++) {
      const a = (i / 48) * Math.PI * 2;
      const zz = i < 48 ? -1.35 : 1.35;
      this.wheelBulbs.setMatrixAt(i, m.makeTranslation(Math.cos(a) * (R + 0.25), Math.sin(a) * (R + 0.25), zz));
      this.wheelBulbs.setColorAt(i, new THREE.Color("#ffffff"));
    }
    this.wheel.add(this.wheelBulbs);
  }

  private buildCarousel() {
    const stripes: Part[] = [];
    const seg = 16;
    for (let k = 0; k < seg; k++) {
      const c = new THREE.ConeGeometry(7, 2.4, 2, 1, true, (k / seg) * Math.PI * 2, (Math.PI * 2) / seg);
      c.translate(0, 6.2, 0);
      stripes.push(tint(c, k % 2 ? "#f4f2ec" : "#d23b4a"));
      const v = new THREE.CylinderGeometry(7, 7, 0.7, 2, 1, true, (k / seg) * Math.PI * 2, (Math.PI * 2) / seg);
      v.translate(0, 4.65, 0);
      stripes.push(tint(v, k % 2 ? "#d23b4a" : "#f4f2ec"));
    }
    stripes.push(tint(at(new THREE.CylinderGeometry(6.8, 7, 0.5, 24), 0, 0.25, 0), "#8a5a33"));
    stripes.push(tint(at(new THREE.CylinderGeometry(0.8, 0.8, 4.4, 12), 0, 2.4, 0), "#e7c35a"));
    stripes.push(tint(at(new THREE.SphereGeometry(0.5, 8, 6), 0, 7.6, 0), "#e7c35a"));
    this.carousel.add(new THREE.Mesh(mergeParts(stripes), vmat(0.5, 0.2)));
    const hcols = ["#f4f2ec", "#3a3f44", "#c9a441", "#8a5a33"];
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const r = k % 2 ? 5.2 : 3.8;
      const horse = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.3, 6), new THREE.MeshStandardMaterial({ color: "#e7c35a", metalness: 0.8, roughness: 0.3 }));
      pole.position.y = 2.6;
      const body = new THREE.Mesh(
        mergeParts([
          tint(at(new THREE.BoxGeometry(0.5, 0.6, 1.5), 0, 0, 0), hcols[k % 4]),
          tint(at(new THREE.BoxGeometry(0.35, 0.8, 0.35), 0, 0.45, 0.7), hcols[k % 4]),
          tint(at(new THREE.BoxGeometry(0.3, 0.3, 0.55), 0, 0.85, 0.95), hcols[k % 4]),
          tint(at(new THREE.BoxGeometry(0.12, 0.8, 0.12), 0.15, -0.6, 0.5), hcols[k % 4]),
          tint(at(new THREE.BoxGeometry(0.12, 0.8, 0.12), -0.15, -0.6, -0.5), hcols[k % 4]),
          tint(at(new THREE.BoxGeometry(0.55, 0.1, 0.5), 0, 0.33, -0.1), "#c43a32"),
        ]),
        vmat(0.6, 0.1)
      );
      body.name = "horse";
      horse.add(pole, body);
      horse.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      horse.rotation.y = -a;
      this.horses.push(body);
      this.carousel.add(horse);
    }
    this.carousel.position.set(9, 0, -6);
    this.group.add(this.carousel);
  }

  private buildSwing() {
    const tower = new THREE.Mesh(
      mergeParts([
        tint(at(new THREE.CylinderGeometry(0.6, 1.0, 12, 10), 0, 6, 0), "#3a6fb0"),
        tint(at(new THREE.CylinderGeometry(2.6, 2.6, 0.6, 16), 0, 0.3, 0), "#2c2c30"),
      ]),
      vmat(0.4, 0.5)
    );
    tower.position.set(8, 0, 10);
    this.group.add(tower);
    const top = mergeParts([tint(at(new THREE.CylinderGeometry(5, 3.2, 1.2, 20), 0, 0, 0), "#ffd36b"), tint(at(new THREE.ConeGeometry(5.1, 1.6, 20), 0, 1.4, 0), "#d23b4a")]);
    this.swingTop.add(new THREE.Mesh(top, vmat(0.5, 0.2)));
    this.swingTop.position.set(8, 12.3, 10);
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      const pivot = new THREE.Group();
      pivot.position.set(Math.cos(a) * 4.6, -0.5, Math.sin(a) * 4.6);
      pivot.rotation.y = -a;
      const arm = new THREE.Group();
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 5.5, 4), new THREE.MeshStandardMaterial({ color: "#9a9a9a", metalness: 0.9 }));
      chain.position.y = -2.75;
      const seat = new THREE.Mesh(tint(new THREE.BoxGeometry(0.7, 0.15, 0.6), ["#ff6b6b", "#6bd6ff", "#9dff6b"][k % 3]), vmat(0.5, 0.2));
      seat.position.y = -5.5;
      const rider = new THREE.Mesh(tint(at(new THREE.CylinderGeometry(0.18, 0.2, 0.8, 6), 0, 0.45, 0), "#2f5f9e"), vmat(0.8, 0));
      rider.position.y = -5.5;
      arm.add(chain, seat, rider);
      pivot.add(arm);
      this.chairs.push(arm);
      this.swingTop.add(pivot);
    }
    this.group.add(this.swingTop);
  }

  private buildStalls() {
    const cols = ["#d23b4a", "#3a8f6a", "#e0a22b", "#3a6fb0", "#7d4fa3"];
    for (let k = 0; k < 5; k++) {
      const a = Math.PI * 0.95 + (k / 5) * Math.PI * 0.75;
      const x = Math.cos(a) * 18.5;
      const z = Math.sin(a) * 18.5;
      const parts: Part[] = [tint(at(new THREE.BoxGeometry(3.4, 2.2, 2.4), 0, 1.1, 0), "#f4f2ec")];
      for (let s = 0; s < 6; s++) parts.push(tint(at(new THREE.BoxGeometry(0.58, 0.12, 3.0).rotateX(0.18), -1.45 + s * 0.58, 2.6, 0.3), s % 2 ? "#f4f2ec" : cols[k]));
      parts.push(tint(at(new THREE.BoxGeometry(3.4, 0.5, 0.3), 0, 1.0, 1.3), cols[k]));
      const stall = new THREE.Mesh(mergeParts(parts), vmat(0.7, 0));
      stall.position.set(x, 0, z);
      stall.rotation.y = -a - Math.PI / 2;
      this.group.add(stall);
    }
  }

  private runCycle(r: { speed: number; t: number }, dt: number, run: number, rest: number, top: number) {
    r.t = (r.t + dt) % (run + rest);
    const running = r.t < run;
    // Smooth spin-up and spin-down.
    const goal = running ? top : 0;
    r.speed += THREE.MathUtils.clamp(goal - r.speed, -dt * top * 0.35, dt * top * 0.35);
    return running ? (r.speed < top * 0.98 ? "Starting" : "Running") : r.speed > 0.01 ? "Slowing" : "Loading";
  }

  update(dt: number, night: number, t: number) {
    this.status.wheel = this.runCycle(this.rides.wheel, dt, 70, 18, 0.11);
    this.status.carousel = this.runCycle(this.rides.carousel, dt, 40, 14, 0.55);
    this.status.swing = this.runCycle(this.rides.swing, dt, 32, 18, 1.05);
    this.wheelAngle += this.rides.wheel.speed * dt;
    this.wheel.rotation.z = this.wheelAngle;
    const R = 12;
    this.gondolas.forEach((g, k) => {
      const a = (k / 16) * Math.PI * 2 + this.wheelAngle;
      g.position.set(-8 + Math.cos(a) * R, 14 + Math.sin(a) * R, 2);
      g.rotation.z = Math.sin(t * 1.3 + k) * 0.04 * (this.rides.wheel.speed / 0.11);
    });
    this.carAngle += this.rides.carousel.speed * dt;
    this.carousel.rotation.y = this.carAngle;
    this.horses.forEach((h, k) => (h.position.y = 1.6 + Math.sin(this.carAngle * 3 + k * 1.7) * 0.45 * Math.min(1, this.rides.carousel.speed / 0.3)));
    this.swingAngle += this.rides.swing.speed * dt;
    this.swingTop.rotation.y = this.swingAngle;
    // Chairs fly outwards with speed (tan θ = ω² r / g).
    const w = this.rides.swing.speed;
    const tilt = Math.atan((w * w * 6.5) / 9.81);
    this.swingTop.rotation.z = Math.sin(this.swingAngle * 0.5) * 0.05 * (w / 1.05);
    for (const c of this.chairs) c.rotation.z = tilt;

    // Lights: a chase on the wheel, twinkle on the festoons — always a little lit, bright at night.
    const k = 0.5 + night * 2.8;
    const col = new THREE.Color();
    for (let i = 0; i < 96; i++) {
      const chase = (Math.floor(t * 8) + i) % 6 < 3 ? 1 : 0.35;
      col.setHSL(((i % 48) / 48 + t * 0.05) % 1, 0.9, 0.6).multiplyScalar(k * chase);
      this.wheelBulbs.setColorAt(i, col);
    }
    if (this.wheelBulbs.instanceColor) this.wheelBulbs.instanceColor.needsUpdate = true;
    this.bulbMat.color.setScalar(1);
    const sm = this.strings.material as THREE.MeshBasicMaterial;
    sm.color.setScalar(1);
    this.strings.instanceColor?.array && this.twinkle(t, k);

    // Crowd: walk to a random spot, pause, pick another. More visitors in the evening.
    const target = Math.round(this.crowd.length * (0.45 + 0.55 * THREE.MathUtils.smoothstep(night, 0.1, 0.6)));
    const m = new THREE.Object3D();
    let shown = 0;
    for (let i = 0; i < this.crowd.length; i++) {
      const p = this.crowd[i];
      if (i >= target) continue;
      const dx = p.tx - p.x;
      const dz = p.tz - p.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.3) {
        if (Math.random() < dt * 0.25) {
          const q = this.freeSpot();
          p.tx = q.x;
          p.tz = q.z;
        }
      } else {
        p.x += ((dx / d) * p.v * dt) / FAIR.scale;
        p.z += ((dz / d) * p.v * dt) / FAIR.scale;
      }
      m.position.set(p.x * FAIR.scale, Math.abs(Math.sin(t * 7 + i)) * 0.05 * (d > 0.3 ? 1 : 0), p.z * FAIR.scale);
      m.rotation.y = Math.atan2(dx, dz);
      m.updateMatrix();
      this.people.setMatrixAt(shown, m.matrix);
      this.people.setColorAt(shown, p.c);
      shown++;
    }
    this.people.count = shown;
    this.people.instanceMatrix.needsUpdate = true;
    if (this.people.instanceColor) this.people.instanceColor.needsUpdate = true;
    this.status.visitors = shown * 9;
  }

  private base?: Float32Array;
  private twinkle(t: number, k: number) {
    const ic = this.strings.instanceColor!;
    if (!this.base) this.base = Float32Array.from(ic.array as Float32Array);
    const a = ic.array as Float32Array;
    for (let i = 0; i < a.length / 3; i++) {
      const f = k * (0.8 + 0.2 * Math.sin(t * 3 + i * 1.7));
      a[i * 3] = this.base[i * 3] * f;
      a[i * 3 + 1] = this.base[i * 3 + 1] * f;
      a[i * 3 + 2] = this.base[i * 3 + 2] * f;
    }
    ic.needsUpdate = true;
  }
}


/* ============================================================ clock tower */

/**
 * A Victorian / Swiss town clock tower: stone shaft with quoins and lancet
 * windows, a four-faced clock stage that keeps the city's time, a slate
 * mansard roof with dormers, an open lantern, a copper dome, a gilded spire
 * and the Swiss flag. Faces glow at night; the hands follow engine.hour.
 */
class ClockTower {
  group = new THREE.Group();
  private hands: { hour: THREE.Object3D; minute: THREE.Object3D }[] = [];
  private faceMat: THREE.MeshStandardMaterial;
  private flag: THREE.Group;
  private lastChime = -1;
  chimes = 0;

  constructor(engine: CityEngine) {
    const y0 = engine.surfaceY(CLOCK_TOWER.x, CLOCK_TOWER.z, (m) => /pavement|earth|grass|terrain|asphalt|road/i.test(m), 6) ?? 0.2;
    this.group.position.set(CLOCK_TOWER.x, y0, CLOCK_TOWER.z);
    const stone = "#ddd2bd";
    const quoin = "#bfb39b";
    const dark = "#2b3036";
    const slate = "#3f5560";
    const copper = "#5f8f80";
    const gold = "#d4af37";
    const P: Part[] = [];
    const W = 5.6; // shaft width
    const H = 21;
    // Plinth and shaft.
    P.push(tint(at(new THREE.BoxGeometry(W + 1.4, 1.2, W + 1.4), 0, 0.6, 0), quoin));
    P.push(tint(at(new THREE.BoxGeometry(W, H, W), 0, 1.2 + H / 2, 0), stone));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.push(tint(at(new THREE.BoxGeometry(0.9, H, 0.9), (sx * W) / 2, 1.2 + H / 2, (sz * W) / 2), quoin));
    // Belt courses.
    for (const y of [6, 12, 18]) P.push(tint(at(new THREE.BoxGeometry(W + 0.5, 0.35, W + 0.5), 0, y, 0), quoin));
    // Lancet windows, three tiers on each face.
    for (let side = 0; side < 4; side++) {
      const a = (side * Math.PI) / 2;
      for (const [y, h] of [[3.7, 2.6], [9.2, 3.2], [15.2, 3.4]] as [number, number][]) {
        for (const off of [-0.9, 0.9]) {
          const win = new THREE.BoxGeometry(0.75, h, 0.2);
          win.translate(off, y, W / 2 + 0.02);
          win.rotateY(a);
          P.push(tint(win, dark));
          const arch = new THREE.CylinderGeometry(0.375, 0.375, 0.2, 10, 1, false, 0, Math.PI);
          arch.rotateX(Math.PI / 2);
          arch.rotateZ(Math.PI / 2);
          arch.translate(off, y + h / 2, W / 2 + 0.02);
          arch.rotateY(a);
          P.push(tint(arch, dark));
        }
      }
    }
    // Clock stage, slightly proud of the shaft, with corner pilasters and a bracketed cornice.
    const cy = 1.2 + H + 3.4;
    const CW = W + 0.9;
    P.push(tint(at(new THREE.BoxGeometry(CW, 6.8, CW), 0, cy, 0), stone));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.push(tint(at(new THREE.BoxGeometry(0.7, 6.8, 0.7), (sx * CW) / 2, cy, (sz * CW) / 2), quoin));
    P.push(tint(at(new THREE.BoxGeometry(CW + 1.2, 0.6, CW + 1.2), 0, cy + 3.7, 0), quoin));
    P.push(tint(at(new THREE.BoxGeometry(CW + 0.6, 0.5, CW + 0.6), 0, cy - 3.6, 0), quoin));
    for (let k = -2; k <= 2; k++) {
      for (let side = 0; side < 4; side++) {
        const br = new THREE.BoxGeometry(0.3, 0.6, 0.5);
        br.translate(k * 1.4, cy + 3.15, CW / 2 + 0.25);
        br.rotateY((side * Math.PI) / 2);
        P.push(tint(br, quoin));
      }
    }
    // Gilded urns on the cornice corners.
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      P.push(tint(at(new THREE.CylinderGeometry(0.25, 0.35, 0.7, 8), (sx * (CW + 0.8)) / 2, cy + 4.35, (sz * (CW + 0.8)) / 2), gold));
      P.push(tint(at(new THREE.SphereGeometry(0.28, 8, 6), (sx * (CW + 0.8)) / 2, cy + 4.9, (sz * (CW + 0.8)) / 2), gold));
    }
    // Mansard roof with a dormer per side.
    const roofY = cy + 4.0;
    const roof = new THREE.CylinderGeometry(2.3, (CW + 1.0) / Math.SQRT2, 6.2, 4, 1);
    roof.rotateY(Math.PI / 4);
    P.push(tint(at(roof, 0, roofY + 3.1, 0), slate));
    for (let side = 0; side < 4; side++) {
      const d = new THREE.BoxGeometry(1.3, 1.6, 1.0);
      d.translate(0, roofY + 2.2, CW / 2 - 0.6);
      d.rotateY((side * Math.PI) / 2);
      P.push(tint(d, stone));
      const dw = new THREE.BoxGeometry(0.7, 1.0, 0.1);
      dw.translate(0, roofY + 2.1, CW / 2 - 0.06);
      dw.rotateY((side * Math.PI) / 2);
      P.push(tint(dw, dark));
      const dr = new THREE.ConeGeometry(0.95, 0.9, 4);
      dr.rotateY(Math.PI / 4);
      dr.translate(0, roofY + 3.4, CW / 2 - 0.6);
      dr.rotateY((side * Math.PI) / 2);
      P.push(tint(dr, slate));
    }
    // Open lantern: deck, eight columns, entablature.
    const ly = roofY + 6.2;
    P.push(tint(at(new THREE.BoxGeometry(3.6, 0.4, 3.6), 0, ly + 0.2, 0), quoin));
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      P.push(tint(at(new THREE.CylinderGeometry(0.13, 0.15, 2.6, 6), Math.cos(a) * 1.45, ly + 1.7, Math.sin(a) * 1.45), stone));
    }
    P.push(tint(at(new THREE.CylinderGeometry(1.85, 1.85, 0.45, 16), 0, ly + 3.2, 0), quoin));
    // Copper dome, gilded ball and spire.
    P.push(tint(at(new THREE.SphereGeometry(1.7, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0, ly + 3.4, 0), copper));
    for (let k = 0; k < 8; k++) {
      const rib = new THREE.TorusGeometry(1.72, 0.05, 4, 16, Math.PI / 2);
      rib.rotateY((k / 8) * Math.PI * 2);
      rib.translate(0, ly + 3.4, 0);
      P.push(tint(rib, gold));
    }
    P.push(tint(at(new THREE.SphereGeometry(0.32, 10, 8), 0, ly + 5.3, 0), gold));
    P.push(tint(at(new THREE.CylinderGeometry(0.04, 0.12, 4.2, 6), 0, ly + 7.4, 0), gold));
    const body = new THREE.Mesh(mergeParts(P), vmat(0.75, 0.08));
    body.castShadow = true;
    body.receiveShadow = true;
    this.group.add(body);

    // Four clock faces with Roman-style hour marks and moving hands.
    this.faceMat = new THREE.MeshStandardMaterial({ color: "#f7f1e1", roughness: 0.5, emissive: "#ffd894", emissiveIntensity: 0 });
    const R = 2.15;
    for (let side = 0; side < 4; side++) {
      const face = new THREE.Group();
      face.rotation.y = (side * Math.PI) / 2;
      const holder = new THREE.Group();
      holder.position.set(0, cy, CW / 2 + 0.06);
      face.add(holder);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(R, 40), this.faceMat);
      holder.add(disc);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R + 0.08, 0.14, 8, 40), new THREE.MeshStandardMaterial({ color: gold, metalness: 0.8, roughness: 0.3 }));
      holder.add(ring);
      const ticks: Part[] = [];
      for (let k = 0; k < 60; k++) {
        const a = (k / 60) * Math.PI * 2;
        const big = k % 5 === 0;
        const t = new THREE.BoxGeometry(big ? 0.12 : 0.04, big ? 0.42 : 0.16, 0.02);
        t.translate(0, R - (big ? 0.32 : 0.16), 0.02);
        t.rotateZ(-a);
        ticks.push(tint(t, "#1d1d1f"));
      }
      ticks.push(tint(at(new THREE.TorusGeometry(R * 0.55, 0.025, 4, 40), 0, 0, 0.02), "#1d1d1f"));
      holder.add(new THREE.Mesh(mergeParts(ticks), new THREE.MeshBasicMaterial({ vertexColors: true })));
      const handMat = new THREE.MeshStandardMaterial({ color: "#121214", metalness: 0.5, roughness: 0.4 });
      const hourHand = new THREE.Group();
      const hh = new THREE.Mesh(at(new THREE.BoxGeometry(0.16, R * 0.55, 0.04), 0, R * 0.22, 0.06), handMat);
      hourHand.add(hh);
      const minuteHand = new THREE.Group();
      const mh = new THREE.Mesh(at(new THREE.BoxGeometry(0.09, R * 0.82, 0.04), 0, R * 0.36, 0.1), handMat);
      minuteHand.add(mh);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.12, 12).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: gold, metalness: 0.8 }));
      hub.position.z = 0.12;
      holder.add(hourHand, minuteHand, hub);
      this.hands.push({ hour: hourHand, minute: minuteHand });
      this.group.add(face);
    }

    // Swiss flag on the spire.
    this.flag = new THREE.Group();
    this.flag.position.set(0, ly + 8.6, 0);
    const red = new THREE.Mesh(at(new THREE.BoxGeometry(1.6, 1.6, 0.04), 0.85, 0, 0), new THREE.MeshStandardMaterial({ color: "#d52b1e", side: THREE.DoubleSide }));
    const crossMat = new THREE.MeshStandardMaterial({ color: "#ffffff" });
    const c1 = new THREE.Mesh(at(new THREE.BoxGeometry(1.0, 0.32, 0.06), 0.85, 0, 0), crossMat);
    const c2 = new THREE.Mesh(at(new THREE.BoxGeometry(0.32, 1.0, 0.06), 0.85, 0, 0), crossMat);
    this.flag.add(red, c1, c2);
    this.group.add(this.flag);
  }

  update(hour: number, night: number, t: number) {
    const h = ((hour % 24) + 24) % 24;
    const minute = (h % 1) * Math.PI * 2;
    const hr = ((h % 12) / 12) * Math.PI * 2;
    for (const x of this.hands) {
      x.minute.rotation.z = -minute;
      x.hour.rotation.z = -hr;
    }
    this.faceMat.emissiveIntensity = night * 0.9;
    this.flag.rotation.y = Math.sin(t * 0.7) * 0.35 + 0.4;
    // Count the hours as they strike (for the status line).
    const whole = Math.floor(h);
    if (whole !== this.lastChime) {
      if (this.lastChime >= 0) this.chimes++;
      this.lastChime = whole;
    }
  }
}


/* ========================================================= adventure zone */

/** Bungee tower on the riverbank: climb, free fall, rebound on the cord, winch back up. */
class Bungee {
  group = new THREE.Group();
  private jumper: THREE.Group;
  private cord: THREE.Mesh;
  private top: number;
  private tip = new THREE.Vector3();
  private t = 0;
  private y = 0;
  private v = 0;
  phase: "ready" | "fall" | "bounce" | "winch" = "ready";
  jumps = 0;
  readonly cycle = 30;

  constructor(engine: CityEngine) {
    const { x, z, armTo } = ADVENTURE.bungee;
    const base = engine.surfaceY(x, z, (m) => !/tree|forest/.test(m), 10) ?? -2;
    this.top = base + 42;
    this.group.position.set(x, 0, z);
    const steel = "#d23b2f";
    const P: Part[] = [];
    const H = this.top - base;
    // Four-legged lattice tower with cross bracing every 6 m.
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.push(tint(at(new THREE.BoxGeometry(0.35, H, 0.35), sx * 2.2, base + H / 2, sz * 2.2), steel));
    for (let y = base + 3; y < this.top; y += 6) {
      for (const [w, d] of [[4.6, 0.2], [0.2, 4.6]] as [number, number][]) for (const s2 of [-1, 1]) {
        const b = new THREE.BoxGeometry(w, 0.18, d);
        b.translate(w > 1 ? 0 : s2 * 2.2, y, w > 1 ? s2 * 2.2 : 0);
        P.push(tint(b, steel));
        const diag = new THREE.BoxGeometry(w > 1 ? 6.5 : 0.15, 0.15, w > 1 ? 0.15 : 6.5);
        if (w > 1) diag.rotateZ(Math.atan2(6, 4.4) * s2);
        else diag.rotateX(Math.atan2(6, 4.4) * s2);
        diag.translate(w > 1 ? 0 : s2 * 2.2, y + 3, w > 1 ? s2 * 2.2 : 0);
        P.push(tint(diag, steel));
      }
    }
    // Jump platform and boom out over the river, with a railing and a zigzag stair.
    const reach = armTo - x;
    P.push(tint(at(new THREE.BoxGeometry(6, 0.4, 6), 0, this.top, 0), "#3a3f44"));
    P.push(tint(at(new THREE.BoxGeometry(Math.abs(reach), 0.6, 1.6), reach / 2, this.top + 0.1, 0), "#3a3f44"));
    P.push(tint(at(new THREE.BoxGeometry(Math.abs(reach), 0.08, 0.08), reach / 2, this.top + 1.1, 0.8), "#e8e4dc"));
    P.push(tint(at(new THREE.BoxGeometry(Math.abs(reach), 0.08, 0.08), reach / 2, this.top + 1.1, -0.8), "#e8e4dc"));
    P.push(tint(at(new THREE.BoxGeometry(0.4, 2.6, 0.4), reach, this.top + 1.4, 0), steel)); // cord gantry
    P.push(tint(at(new THREE.BoxGeometry(2.4, 0.3, 0.4), reach - 1, this.top + 2.7, 0), steel));
    for (let y = base + 1; y < this.top - 1; y += 3) {
      const st = new THREE.BoxGeometry(1.2, 0.12, 3.6);
      st.rotateX(((y / 3) % 2 ? 1 : -1) * 0.7);
      st.translate(-2.9, y + 1.5, 0);
      P.push(tint(st, "#8a8f94"));
    }
    // Landing pontoon on the water.
    P.push(tint(at(new THREE.BoxGeometry(5, 0.6, 3), reach + 3, ADVENTURE.water + 0.2, 4), "#f2c230"));
    const tower = new THREE.Mesh(mergeParts(P), vmat(0.5, 0.4));
    tower.castShadow = true;
    this.group.add(tower);
    // Banner on the tower.
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.6), new THREE.MeshStandardMaterial({ color: "#ffd36b", side: THREE.DoubleSide }));
    banner.position.set(0, this.top - 4, 2.32);
    this.group.add(banner);
    this.tip.set(reach - 2, this.top + 2.5, 0);
    this.jumper = new THREE.Group();
    const body = new THREE.Mesh(person("#ff7a2f", "#f2c230"), vmat(0.7, 0));
    body.rotation.z = Math.PI; // head first
    this.jumper.add(body);
    this.group.add(this.jumper);
    const cg = new THREE.CylinderGeometry(0.05, 0.05, 1, 5);
    cg.translate(0, -0.5, 0);
    this.cord = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ color: "#1d1d1f" }));
    this.cord.position.copy(this.tip);
    this.group.add(this.cord);
    this.y = this.top + 0.5;
  }

  update(dt: number) {
    const L = 29; // unstretched cord
    const k = 2.4; // spring rate per kg-ish
    this.t += dt;
    const anchorY = this.tip.y;
    if (this.phase === "ready") {
      this.y = this.top + 0.5;
      this.jumper.rotation.z = 0;
      if (this.t > 6) {
        this.phase = "fall";
        this.v = 0;
        this.t = 0;
        this.jumps++;
      }
    } else if (this.phase === "fall" || this.phase === "bounce") {
      const stretch = anchorY - this.y - L;
      let a = -9.81;
      if (stretch > 0) a += k * stretch;
      a -= this.v * (this.phase === "bounce" ? 0.35 : 0.05); // air and cord damping
      this.v += a * dt;
      this.y += this.v * dt;
      if (stretch > 0) this.phase = "bounce";
      this.y = Math.max(this.y, ADVENTURE.water + 1.2);
      this.jumper.rotation.z = Math.PI * Math.min(1, this.t * 1.5);
      if (this.phase === "bounce" && this.t > 12) {
        this.phase = "winch";
        this.t = 0;
      }
    } else {
      // Winched back up to the boom.
      this.y = Math.min(this.top + 0.5, this.y + dt * 2.4);
      this.jumper.rotation.z = Math.PI * (1 - Math.min(1, this.t / 4));
      if (this.y >= this.top + 0.4 && this.t > 4) {
        this.phase = "ready";
        this.t = 0;
      }
    }
    const jx = this.phase === "ready" ? this.tip.x - 1.5 : this.tip.x;
    this.jumper.position.set(jx, this.y, 0);
    const len = Math.max(0.1, anchorY - (this.y + (this.jumper.rotation.z > 1.5 ? 0 : 1)));
    this.cord.scale.set(1, this.phase === "ready" ? 1.2 : len, 1);
    this.cord.visible = true;
  }

  get status() {
    return this.phase === "ready" ? "jumper on the platform" : this.phase === "fall" ? "free fall!" : this.phase === "bounce" ? "bouncing on the cord" : "winching back up";
  }
}

/** Inflatable rafts with paddlers running the rapids down to the river mouth. */
class Rafting {
  group = new THREE.Group();
  private rafts: { obj: THREE.Group; paddles: THREE.Object3D[]; z: number; lane: number; speed: number; seed: number }[] = [];
  private foam: THREE.Mesh[] = [];
  private rapids = [-62, -96, -132];

  constructor() {
    const { x, z0 } = ADVENTURE.raft;
    const W = ADVENTURE.water;
    // White-water patches where the river runs over rocks.
    const foamMat = new THREE.MeshBasicMaterial({ map: softTexture(64), color: "#ffffff", transparent: true, opacity: 0.55, depthWrite: false });
    const rockMat = new THREE.MeshStandardMaterial({ color: "#6d6a64", roughness: 1, flatShading: true });
    for (const rz of this.rapids) {
      for (let k = 0; k < 5; k++) {
        const f = new THREE.Mesh(new THREE.PlaneGeometry(9, 5), foamMat);
        f.rotation.x = -Math.PI / 2;
        f.position.set(x + (k - 2) * 3.2, W + 0.08, rz + (k % 2) * 2);
        this.foam.push(f);
        this.group.add(f);
      }
      for (let k = 0; k < 4; k++) {
        const r = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9 + (k % 2) * 0.5, 0), rockMat);
        r.position.set(x + (k - 1.5) * 4.6 + (k % 2 ? 1 : -1), W + 0.1, rz + (k % 3) - 1);
        r.scale.y = 0.6;
        this.group.add(r);
      }
    }
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      const raftCol = ["#f2c230", "#e8261c", "#2f5f9e"][i];
      // Tube hull: a squashed torus, with a floor.
      const tube = new THREE.TorusGeometry(1.3, 0.38, 8, 20);
      tube.rotateX(Math.PI / 2);
      tube.scale(1, 1, 2.2);
      const hull = new THREE.Mesh(mergeParts([tint(tube, raftCol), tint(at(new THREE.BoxGeometry(2.2, 0.1, 5.0), 0, -0.2, 0), "#2c2c30")]), vmat(0.6, 0));
      g.add(hull);
      const paddles: THREE.Object3D[] = [];
      for (let k = 0; k < 6; k++) {
        const side = k % 2 ? 1 : -1;
        const row = Math.floor(k / 2) - 1;
        const p = new THREE.Mesh(person(GEAR[(k + i) % GEAR.length], "#ffffff"), vmat(0.7, 0));
        p.position.set(side * 0.95, -0.05, row * 1.5);
        p.scale.setScalar(0.85);
        g.add(p);
        const pivot = new THREE.Group();
        pivot.position.set(side * 1.25, 0.6, row * 1.5);
        const paddle = new THREE.Mesh(mergeParts([tint(at(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 5), 0, -0.4, 0), "#2c2c30"), tint(at(new THREE.BoxGeometry(0.22, 0.45, 0.05), 0, -1.2, 0), "#f2c230")]), vmat(0.6, 0));
        pivot.add(paddle);
        pivot.rotation.z = side * 0.5;
        g.add(pivot);
        paddles.push(pivot);
      }
      this.group.add(g);
      this.rafts.push({ obj: g, paddles, z: z0 - i * 40, lane: (i - 1) * 4, speed: 3.2 + i * 0.4, seed: i * 2.1 });
    }
  }

  update(dt: number, t: number) {
    const { x, z0, z1 } = ADVENTURE.raft;
    const W = ADVENTURE.water;
    for (const f of this.foam) (f.material as THREE.MeshBasicMaterial).opacity = 0.42 + Math.sin(t * 3 + f.position.x) * 0.12;
    for (const r of this.rafts) {
      const rough = this.rapids.reduce((a, rz) => Math.max(a, 1 - Math.min(1, Math.abs(r.z - rz) / 9)), 0);
      r.z -= r.speed * (1 + rough * 0.6) * dt; // downstream, towards the river mouth
      if (r.z < z1) r.z = z0 + 10;
      const sway = Math.sin(t * 0.4 + r.seed) * 3 + Math.sin(t * 2.1 + r.seed) * rough * 1.6;
      r.obj.position.set(x + r.lane + sway, W + 0.45 + Math.sin(t * 6 + r.seed) * 0.12 * (0.3 + rough), r.z);
      r.obj.rotation.set(Math.sin(t * 5 + r.seed) * 0.12 * rough, Math.PI + Math.sin(t * 0.7 + r.seed) * (0.15 + rough * 0.5), Math.sin(t * 4.3 + r.seed) * 0.1 * (0.3 + rough));
      r.paddles.forEach((p, k) => (p.rotation.x = Math.sin(t * 3.2 + (k % 2) * 0.4) * 0.7));
      r.obj.visible = r.z < z0 + 2;
    }
  }

  get status() {
    const inRapids = this.rafts.some((r) => this.rapids.some((rz) => Math.abs(r.z - rz) < 8));
    return inRapids ? "a raft is in the rapids" : `${this.rafts.length} rafts on the river`;
  }
}

/**
 * Paraglider wing: an arched, elliptical ram-air canopy (~10.5 m span, 2.8 m
 * root chord) with an airfoil section and alternating-colour cells.
 * Built in local space: span along x, leading edge towards +z, centre at y=0.
 */
function wingGeometry(colA: string, colB: string): THREE.BufferGeometry {
  const NS = 26;
  const NC = 9;
  const R = 6.2; // arc radius of the arched span
  const half = 5.25 / R; // half span angle
  const a = new THREE.Color(colA);
  const b = new THREE.Color(colB);
  const w = new THREE.Color("#f5f3ee");
  const point = (s: number, u: number, upper: boolean) => {
    const ang = s * half;
    const chord = 2.8 * Math.sqrt(Math.max(0.06, 1 - 0.8 * s * s));
    const thick = 0.15 * chord * 2.6 * Math.sqrt(u) * (1 - u) * (1 - 0.5 * s * s);
    const off = upper ? thick * 0.75 : -thick * 0.25;
    const nx = Math.sin(ang), ny = Math.cos(ang);
    const sweep = 0.25 * s * s; // tips sit slightly behind the centre
    return new THREE.Vector3(R * nx + nx * off, R * ny - R + ny * off, chord * (0.42 - u) - sweep);
  };
  const pos: number[] = [];
  const col: number[] = [];
  const quad = (p0: THREE.Vector3, p1: THREE.Vector3, p2: THREE.Vector3, p3: THREE.Vector3, c: THREE.Color) => {
    for (const p of [p0, p1, p2, p0, p2, p3]) {
      pos.push(p.x, p.y, p.z);
      col.push(c.r, c.g, c.b);
    }
  };
  for (let i = 0; i < NS; i++) {
    const s0 = -1 + (2 * i) / NS;
    const s1 = -1 + (2 * (i + 1)) / NS;
    const cell = i - NS / 2;
    const c = cell === -1 || cell === 0 ? w : Math.floor((cell + 100) / 3) % 2 ? a : b;
    const under = c.clone().multiplyScalar(0.72);
    for (let j = 0; j < NC; j++) {
      const u0 = (j / NC) ** 1.5;
      const u1 = ((j + 1) / NC) ** 1.5;
      quad(point(s0, u0, true), point(s0, u1, true), point(s1, u1, true), point(s1, u0, true), c);
      quad(point(s0, u0, false), point(s1, u0, false), point(s1, u1, false), point(s0, u1, false), under);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** Suspension lines from the underside of the wing to the two risers at the pilot's shoulders. */
function wingLines(height: number): THREE.BufferGeometry {
  const R = 6.2;
  const half = 5.25 / R;
  const pts: number[] = [];
  for (const s of [-0.95, -0.75, -0.5, -0.25, 0.25, 0.5, 0.75, 0.95]) {
    const ang = s * half;
    const chord = 2.8 * Math.sqrt(Math.max(0.06, 1 - 0.8 * s * s));
    const riser = [s < 0 ? -0.28 : 0.28, 1.15, 0.05];
    for (const u of [0.15, 0.5, 0.85]) {
      const x = R * Math.sin(ang);
      const y = R * Math.cos(ang) - R + height;
      const z = chord * (0.42 - u) - 0.25 * s * s;
      pts.push(riser[0], riser[1], riser[2], x, y, z);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  return g;
}

/** Pilot sitting in a pod harness, legs forward. */
function pilotGeometry(suit: string, helmet: string): THREE.BufferGeometry {
  const pod = new THREE.CapsuleGeometry(0.28, 1.0, 4, 8);
  pod.rotateX(Math.PI / 2 - 0.25);
  return mergeParts([
    tint(at(pod, 0, 0.55, 0.35), "#24262b"),
    tint(at(new THREE.CylinderGeometry(0.2, 0.24, 0.62, 8), 0, 0.98, -0.05), suit),
    tint(at(new THREE.SphereGeometry(0.19, 10, 8), 0, 1.42, -0.02), helmet),
    tint(at(new THREE.BoxGeometry(0.34, 0.45, 0.2), 0, 0.95, -0.32), "#3a3d44"),
  ]);
}

/** Paragliders launching off the mountain ridges and gliding down to the landing field. */
class Paragliders {
  group = new THREE.Group();
  private gliders: { obj: THREE.Group; wing: THREE.Group; lines: THREE.LineSegments; from: THREE.Vector3; t: number; dur: number; wait: number; seed: number; prev: THREE.Vector3; roll: number; yaw: number }[] = [];
  private ground: number;
  private static readonly H = 7.4; // wing height above the pilot

  constructor(engine: CityEngine) {
    const { x, z } = ADVENTURE.landing;
    // Open grass only, never a roof or a tree.
    this.ground = engine.surfaceY(x, z, (m) => /terrain|grass|earth/.test(m), 30) ?? 1;
    const field = new THREE.Mesh(new THREE.RingGeometry(3.2, 4, 40), new THREE.MeshBasicMaterial({ color: "#ff7a2f", side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
    field.rotation.x = -Math.PI / 2;
    field.position.set(x, this.ground + 0.06, z);
    const cross = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 3.2), field.material);
    cross.rotation.x = -Math.PI / 2;
    cross.position.set(x, this.ground + 0.06, z);
    const cross2 = cross.clone();
    cross2.rotation.z = Math.PI / 2;
    this.group.add(field, cross, cross2);
    const sy = engine.surfaceY(x + 6, z - 5, (m) => /terrain|grass|earth/.test(m), 30) ?? this.ground;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 5, 6), new THREE.MeshStandardMaterial({ color: "#e8e4dc" }));
    pole.position.set(x + 6, sy + 2.5, z - 5);
    const sock = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.8, 10, 1, true).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#ff5a1f", side: THREE.DoubleSide }));
    sock.position.set(x + 7, sy + 4.8, z - 5);
    this.group.add(pole, sock);

    const lineMat = new THREE.LineBasicMaterial({ color: "#d9d6cf", transparent: true, opacity: 0.75 });
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group();
      const wing = new THREE.Group();
      const canopy = new THREE.Mesh(wingGeometry(GEAR[i % GEAR.length], GEAR[(i + 3) % GEAR.length]), new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6 }));
      canopy.castShadow = true;
      wing.add(canopy);
      wing.position.y = Paragliders.H;
      g.add(wing);
      const lines = new THREE.LineSegments(wingLines(Paragliders.H), lineMat);
      g.add(lines);
      const pilot = new THREE.Mesh(pilotGeometry(GEAR[(i + 2) % GEAR.length], i % 2 ? "#f2f2f2" : "#1d1d1f"), vmat(0.7, 0));
      g.add(pilot);
      this.group.add(g);
      this.gliders.push({ obj: g, wing, lines, from: new THREE.Vector3(), t: 0, dur: 1, wait: 6 + i * 22, seed: i * 1.7 + 0.3, prev: new THREE.Vector3(), roll: 0, yaw: 0 });
    }
  }

  private launch(gl: (typeof this.gliders)[number]) {
    // Launch from the ridges to the north-west, west or north of the island.
    const a = Math.PI * (0.95 + Math.random() * 0.65);
    gl.from.set(CENTER[0] + Math.cos(a) * 1030, 190 + Math.random() * 60, CENTER[2] + Math.sin(a) * 1030);
    gl.t = 0;
    gl.dur = 110 + Math.random() * 40;
    gl.prev.copy(gl.from);
    gl.wing.position.set(0, Paragliders.H, 0);
    gl.wing.rotation.set(0, 0, 0);
    gl.wing.scale.set(1, 1, 1);
    gl.lines.visible = true;
  }

  update(dt: number, t: number) {
    const L = new THREE.Vector3(ADVENTURE.landing.x, this.ground, ADVENTURE.landing.z);
    for (const gl of this.gliders) {
      if (gl.wait > 0) {
        gl.wait -= dt;
        gl.obj.visible = false;
        if (gl.wait <= 0) this.launch(gl);
        continue;
      }
      gl.t += dt;
      const u = Math.min(1, gl.t / gl.dur);
      gl.obj.visible = true;
      // Glide line towards the field, weaving S-turns and circling in thermals, flaring at the end.
      const base = gl.from.clone().lerp(L, u * u * (3 - 2 * u) * 0.92 + u * 0.08);
      const dir = L.clone().sub(gl.from).setY(0).normalize();
      const side = new THREE.Vector3(-dir.z, 0, dir.x);
      const weave = Math.sin(u * Math.PI * 5 + gl.seed) * 70 * (1 - u) * (1 - u);
      const thermal = u < 0.6 ? 25 * (1 - u) : 0;
      const pos = base.addScaledVector(side, weave);
      pos.x += Math.cos(t * 0.35 + gl.seed) * thermal;
      pos.z += Math.sin(t * 0.35 + gl.seed) * thermal;
      pos.y = (gl.from.y - this.ground) * (1 - u) ** 1.35 + this.ground + 0.05;
      const d = pos.clone().sub(gl.prev);
      if (d.lengthSq() > 1e-6 && gl.t < gl.dur) {
        const yaw = Math.atan2(d.x, d.z);
        let dy = yaw - gl.yaw;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        gl.yaw += dy * Math.min(1, dt * 3);
        gl.roll += (THREE.MathUtils.clamp(-dy / Math.max(dt, 1e-3) * 0.6, -0.4, 0.4) - gl.roll) * Math.min(1, dt * 2);
      }
      gl.prev.copy(pos);
      gl.obj.position.copy(pos);
      // Bank into turns: the whole system swings around the wing, pilot outboard.
      gl.obj.rotation.set(0.06, gl.yaw, gl.roll, "YXZ");
      // Touchdown: the wing falls back behind the pilot and settles on the grass.
      const landed = gl.t - gl.dur;
      if (landed > 0) {
        const k = Math.min(1, landed / 2.5);
        gl.obj.rotation.set(0, gl.yaw, 0, "YXZ");
        gl.wing.rotation.x = -k * 1.45;
        gl.wing.position.set(0, Paragliders.H * (1 - k) + 0.25 * k, -k * (Paragliders.H * 0.75));
        gl.wing.scale.set(1, 1 - k * 0.7, 1);
        gl.lines.visible = k < 0.3;
      } else {
        gl.wing.rotation.x = Math.sin(t * 1.3 + gl.seed) * 0.03;
      }
      if (landed > 10) gl.wait = 8 + Math.random() * 20;
    }
  }

  get airborne() {
    return this.gliders.filter((g) => g.wait <= 0 && g.t < g.dur).length;
  }
}

class AdventureZone {
  group = new THREE.Group();
  bungee: Bungee;
  rafting: Rafting;
  gliders: Paragliders;
  constructor(engine: CityEngine) {
    this.bungee = new Bungee(engine);
    this.rafting = new Rafting();
    this.gliders = new Paragliders(engine);
    this.group.add(this.bungee.group, this.rafting.group, this.gliders.group);
  }
  update(dt: number, t: number) {
    this.bungee.update(dt);
    this.rafting.update(dt, t);
    this.gliders.update(dt, t);
  }
  get status() {
    return { paragliders: this.gliders.airborne, bungee: this.bungee.status, jumps: this.bungee.jumps, rafting: this.rafting.status };
  }
}

/* ================================================================= boats */

class Boats {
  group = new THREE.Group();
  private boats: { obj: THREE.Group; path: THREE.Vector3[]; u: number; dir: number; speed: number; oars: THREE.Object3D[]; lantern: THREE.PointLight; seed: number }[] = [];
  private lanternMat: THREE.MeshBasicMaterial;
  private waterY = -1.5;

  constructor(private engine: CityEngine) {
    this.lanternMat = new THREE.MeshBasicMaterial({ color: "#ffb44d", toneMapped: false });
    // River centreline from the water surface itself.
    const water = engine.meshesWith("m_water");
    const ray = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    const centre: THREE.Vector3[] = [];
    for (let z = -168; z <= 50; z += 6) {
      const xs: number[] = [];
      let y = -1.5;
      for (let x = -175; x <= -66; x += 2) {
        ray.set(new THREE.Vector3(x, 40, z), down);
        const hit = water.length ? ray.intersectObjects(water, false)[0] : undefined;
        if (hit) {
          xs.push(x);
          y = hit.point.y;
        }
      }
      if (xs.length >= 4) centre.push(new THREE.Vector3((xs[0] + xs[xs.length - 1]) / 2, y, z));
    }
    if (centre.length) this.waterY = centre.reduce((a, p) => a + p.y, 0) / centre.length;
    const path = centre.length > 6 ? centre : [new THREE.Vector3(-122, this.waterY, -165), new THREE.Vector3(-122, this.waterY, 48)];

    // (Rowing boats retired; the river keeps the ferry.)
    void path;
  }

  update(dt: number, night: number, t: number) {
    this.lanternMat.color.setRGB(0.6 + night * 3.2, 0.4 + night * 2, 0.15 + night * 0.6);
    for (const b of this.boats) {
      const n = b.path.length - 1;
      if (n < 1) continue;
      const len = n * 6;
      b.u += (b.dir * b.speed * dt) / len;
      if (b.u > 1 || b.u < 0) {
        b.dir *= -1;
        b.u = THREE.MathUtils.clamp(b.u, 0, 1);
      }
      const f = b.u * n;
      const i = Math.min(n - 1, Math.floor(f));
      const p = b.path[i].clone().lerp(b.path[i + 1], f - i);
      const d = b.path[i + 1].clone().sub(b.path[i]).multiplyScalar(b.dir);
      b.obj.position.set(p.x, p.y - 0.1 + Math.sin(t * 1.4 + b.seed) * 0.06, p.z);
      const yaw = Math.atan2(d.x, d.z);
      let dy = yaw - b.obj.rotation.y;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      b.obj.rotation.y += dy * Math.min(1, dt * 0.8);
      b.obj.rotation.z = Math.sin(t * 1.1 + b.seed) * 0.04;
      b.obj.rotation.x = Math.sin(t * 0.9 + b.seed) * 0.02;
      // Rowing stroke.
      const stroke = t * 1.6 + b.seed;
      b.oars.forEach((o, k) => {
        o.rotation.y = (k ? -1 : 1) * Math.sin(stroke) * 0.5;
        o.rotation.z = (k ? 1 : -1) * (0.25 + Math.cos(stroke) * 0.15);
      });
      b.lantern.intensity = night * 14;
      b.lantern.visible = night > 0.15; // no per-pixel light cost by day
    }
    // River ferry from the city model: cruise with a gentle bob.
    const ferry = this.engine.boat;
    if (ferry) {
      const s = Math.sin(t * 0.05);
      // Stay on the reach south of the road bridge so the hull never clips a deck.
      ferry.position.z = -102 + s * 48; // turns back short of the barrage
      ferry.rotation.y = Math.cos(t * 0.05) >= 0 ? Math.PI : 0;
      ferry.rotation.z = Math.sin(t * 0.8) * 0.015;
    }
  }
}

/* ================================================================= birds */

/**
 * Birds with real shape and flight: a body, head, beak and fanned tail, and wings with an
 * inner and outer panel that bend on the downstroke (animated on the GPU per bird). Several
 * kinds: pigeons and mynas flocking over the streets, green parakeets in fast little groups,
 * white egrets flapping slowly low over the water, and black kites soaring high on thermals,
 * gliding with only the odd wingbeat.
 */
type BirdKind = "pigeon" | "myna" | "parakeet" | "egret" | "kite";
const BIRD_KINDS: Record<BirdKind, { span: number; rate: number; glide: number; cols: [string, string, string, string] }> = {
  // cols: back, wing tips, belly, beak
  pigeon: { span: 0.66, rate: 13, glide: 0.15, cols: ["#7d828c", "#3a3d44", "#aab0b8", "#3b3233"] },
  myna: { span: 0.42, rate: 16, glide: 0.1, cols: ["#4a3426", "#171310", "#6b4c38", "#e7b52a"] },
  parakeet: { span: 0.44, rate: 19, glide: 0.05, cols: ["#4fae46", "#2e7f3a", "#9bd36b", "#c8322b"] },
  egret: { span: 0.95, rate: 6.5, glide: 0.25, cols: ["#f4f3ee", "#e8e6df", "#ffffff", "#e3b129"] },
  kite: { span: 1.5, rate: 5, glide: 0.85, cols: ["#5a3d27", "#24180f", "#8a6243", "#2b2420"] },
};

function birdGeometry() {
  const P: number[] = [], C: number[] = [], W: number[] = [];
  const tri = (a: number[], b: number[], c: number[], col: number[], w: number[]) => {
    P.push(...a, ...b, ...c);
    C.push(...col, ...col, ...col);
    W.push(...w);
  };
  // Vertex colour channels mark the part: (1,0,0) back, (0,1,0) tips, (0,0,1) belly, (1,1,0) beak.
  const BACK = [1, 0, 0], TIP = [0, 1, 0], BELLY = [0, 0, 1], BEAK = [1, 1, 0];
  // Body: a little spindle (8 sides) from tail root to breast, head on top front.
  const ring = (z: number, rx: number, ry: number, y: number) => Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return [Math.cos(a) * rx, y + Math.sin(a) * ry, z];
  });
  const rings = [ring(-0.38, 0.02, 0.02, 0.01), ring(-0.2, 0.085, 0.075, 0), ring(0.05, 0.11, 0.1, 0), ring(0.22, 0.08, 0.08, 0.02), ring(0.33, 0.05, 0.055, 0.06)];
  for (let k = 0; k < rings.length - 1; k++)
    for (let i = 0; i < 8; i++) {
      const a = rings[k][i], b = rings[k][(i + 1) % 8], c = rings[k + 1][(i + 1) % 8], d = rings[k + 1][i];
      const col = (a[1] + b[1]) / 2 < rings[k][0][1] - 0.01 ? BELLY : BACK;
      tri(a, b, c, col, [0, 0, 0]);
      tri(a, c, d, col, [0, 0, 0]);
    }
  // Head and beak.
  const hc = [0, 0.09, 0.38];
  const hr = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2;
    return [Math.cos(a) * 0.05, hc[1] + Math.sin(a) * 0.05, hc[2]];
  });
  for (let i = 0; i < 6; i++) {
    tri(rings[4][(i * 8 / 6) | 0], rings[4][(((i + 1) * 8) / 6) % 8 | 0], hr[(i + 1) % 6], BACK, [0, 0, 0]);
    tri(hr[i], hr[(i + 1) % 6], [0, hc[1] + 0.01, hc[2] + 0.05], BACK, [0, 0, 0]);
    tri(hr[i], [0, hc[1], hc[2] + 0.04], hr[(i + 1) % 6], BACK, [0, 0, 0]);
  }
  for (const s of [-1, 1]) tri([s * 0.015, hc[1] + 0.006, hc[2] + 0.04], [0, hc[1] - 0.012, hc[2] + 0.04], [0, hc[1] - 0.002, hc[2] + 0.13], BEAK, [0, 0, 0]);
  // Tail: a fan of feathers.
  for (let i = -2; i < 2; i++) {
    const a0 = i * 0.18, a1 = (i + 1) * 0.18;
    tri([0, 0.01, -0.34], [Math.sin(a0) * 0.2, 0.0, -0.34 - Math.cos(a0) * 0.22], [Math.sin(a1) * 0.2, 0.0, -0.34 - Math.cos(a1) * 0.22], i === -2 || i === 1 ? TIP : BACK, [0, 0, 0]);
  }
  // Wings: inner (shoulder → wrist) and outer (wrist → tip) panels, swept back, with fingered tips.
  for (const s of [-1, 1]) {
    const sh = [s * 0.08, 0.04, 0.12], sh2 = [s * 0.08, 0.04, -0.12];
    const wr = [s * 0.5, 0.05, 0.08], wr2 = [s * 0.5, 0.05, -0.2];
    tri(sh, wr, wr2, BACK, [s * 0.08, s * 0.5, s * 0.5]);
    tri(sh, wr2, sh2, BACK, [s * 0.08, s * 0.5, s * 0.08]);
    const tips = [[s * 1.0, 0.04, -0.12], [s * 0.94, 0.04, -0.24], [s * 0.84, 0.04, -0.32], [s * 0.72, 0.04, -0.36]];
    tri(wr, tips[0], wr2, TIP, [s * 0.5, s * 1.0, s * 0.5]);
    for (let k = 0; k < tips.length - 1; k++) tri(wr2, tips[k], tips[k + 1], TIP, [s * 0.5, s * Math.abs(tips[k][0]), s * Math.abs(tips[k + 1][0])]);
    tri(wr2, tips[3], [s * 0.5, 0.045, -0.3], TIP, [s * 0.5, s * 0.72, s * 0.5]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute("aWing", new THREE.Float32BufferAttribute(W, 1));
  g.computeVertexNormals();
  return g;
}

class Birds {
  group = new THREE.Group();
  private mesh: THREE.InstancedMesh;
  private time = { value: 0 };
  private flocks: { kind: BirdKind; cx: number; cz: number; r: number; h: number; speed: number; phase: number; members: { dx: number; dy: number; dz: number; f: number; s: number }[] }[] = [];

  constructor() {
    const defs: { kind: BirdKind; cx: number; cz: number; r: number; h: number; speed: number; n: number }[] = [
      { kind: "pigeon", cx: -120, cz: -60, r: 140, h: 40, speed: 0.07, n: 14 },
      { kind: "pigeon", cx: 0, cz: -160, r: 110, h: 34, speed: -0.09, n: 12 },
      { kind: "myna", cx: -200, cz: -10, r: 90, h: 22, speed: 0.11, n: 9 },
      { kind: "pigeon", cx: 80, cz: 40, r: 160, h: 52, speed: -0.06, n: 16 },
      { kind: "parakeet", cx: 210, cz: -120, r: 70, h: 16, speed: 0.16, n: 7 },
      { kind: "parakeet", cx: -300, cz: -100, r: 60, h: 14, speed: -0.18, n: 6 },
      { kind: "myna", cx: 230, cz: -60, r: 50, h: 12, speed: -0.13, n: 6 },
      { kind: "egret", cx: 60, cz: -260, r: 120, h: 9, speed: 0.05, n: 5 },
      { kind: "egret", cx: -60, cz: 120, r: 100, h: 8, speed: -0.045, n: 4 },
      { kind: "kite", cx: -40, cz: -80, r: 70, h: 85, speed: 0.035, n: 3 },
      { kind: "kite", cx: 180, cz: -200, r: 55, h: 70, speed: -0.04, n: 2 },
    ];
    let total = 0;
    for (const d of defs) {
      const spread = d.kind === "kite" ? 60 : d.kind === "egret" ? 14 : 16;
      const members = [];
      for (let i = 0; i < d.n; i++) members.push({ dx: (Math.random() - 0.5) * spread, dy: (Math.random() - 0.5) * (d.kind === "kite" ? 20 : 4), dz: (Math.random() - 0.5) * spread, f: Math.random() * 6, s: 0.9 + Math.random() * 0.2 });
      this.flocks.push({ ...d, phase: Math.random() * 6, members });
      total += d.n;
    }
    const g = birdGeometry();
    const phase = new Float32Array(total), rate = new Float32Array(total), glide = new Float32Array(total);
    const back = new Float32Array(total * 3), tip = new Float32Array(total * 3), belly = new Float32Array(total * 3), beak = new Float32Array(total * 3);
    let i = 0;
    const c = new THREE.Color();
    for (const f of this.flocks)
      for (const b of f.members) {
        const K = BIRD_KINDS[f.kind];
        phase[i] = b.f * 3;
        rate[i] = K.rate * (0.9 + Math.random() * 0.2);
        glide[i] = K.glide;
        const set = (arr: Float32Array, hex: string, j = 0.08) => {
          c.set(hex).multiplyScalar(1 - j / 2 + Math.random() * j);
          arr.set([c.r, c.g, c.b], i * 3);
        };
        set(back, K.cols[0]);
        set(tip, K.cols[1]);
        set(belly, K.cols[2]);
        set(beak, K.cols[3], 0);
        i++;
      }
    g.setAttribute("aPhase", new THREE.InstancedBufferAttribute(phase, 1));
    g.setAttribute("aRate", new THREE.InstancedBufferAttribute(rate, 1));
    g.setAttribute("aGlide", new THREE.InstancedBufferAttribute(glide, 1));
    g.setAttribute("aBack", new THREE.InstancedBufferAttribute(back, 3));
    g.setAttribute("aTip", new THREE.InstancedBufferAttribute(tip, 3));
    g.setAttribute("aBelly", new THREE.InstancedBufferAttribute(belly, 3));
    g.setAttribute("aBeak", new THREE.InstancedBufferAttribute(beak, 3));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 });
    const uTime = this.time;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uBirdT = uTime;
      sh.vertexShader = sh.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
uniform float uBirdT;
attribute float aWing; attribute float aPhase; attribute float aRate; attribute float aGlide;
attribute vec3 aBack; attribute vec3 aTip; attribute vec3 aBelly; attribute vec3 aBeak;`,
        )
        .replace(
          "#include <color_vertex>",
          `#include <color_vertex>
  // Part masks in the vertex colour pick this bird's colours.
  vColor.rgb = color.r * (1.0 - color.g) * aBack + color.g * (1.0 - color.r) * aTip + color.b * aBelly + color.r * color.g * aBeak;`,
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
  if (abs(aWing) > 0.0) {
    float s = sign(aWing);
    // Flapping (a quick downstroke), or gliding with wings held just above level.
    float cyc = sin(uBirdT * aRate + aPhase);
    float glideNow = clamp(aGlide + 0.5 * sin(uBirdT * 0.35 + aPhase), 0.0, 1.0);
    float ang = mix(cyc * 0.85 + 0.15, 0.1 + 0.04 * sin(uBirdT * 1.3 + aPhase), glideNow);
    vec3 p = transformed;
    // The outer panel folds a little more than the inner one.
    if (abs(p.x) > 0.5) {
      float a2 = ang * 0.55 * s;
      vec2 q = vec2(p.x - s * 0.5, p.y);
      p.xy = vec2(q.x * cos(a2) - q.y * sin(a2), q.x * sin(a2) + q.y * cos(a2)) + vec2(s * 0.5, 0.0);
    }
    float a = ang * s;
    vec2 q = vec2(p.x - s * 0.08, p.y);
    p.xy = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a)) + vec2(s * 0.08, 0.0);
    transformed = p;
  }`,
        );
    };
    mat.customProgramCacheKey = () => "urbanpulse-birds";
    this.mesh = new THREE.InstancedMesh(g, mat, total);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.group.add(this.mesh);
  }

  update(dt: number, night: number, t: number) {
    // Birds roost at night.
    this.group.visible = night < 0.7;
    if (!this.group.visible) return;
    this.time.value = t;
    const m = new THREE.Object3D();
    let i = 0;
    for (const f of this.flocks) {
      f.phase += f.speed * dt;
      const a = f.phase;
      const K = BIRD_KINDS[f.kind];
      const soar = f.kind === "kite";
      // A wandering loop (lissajous) rather than a perfect circle; kites circle tighter thermals.
      const cx = f.cx + Math.cos(a) * f.r + (soar ? 0 : Math.sin(a * 2.3) * 25);
      const cz = f.cz + Math.sin(a) * f.r * (soar ? 1 : 0.7) + (soar ? 0 : Math.cos(a * 1.7) * 20);
      const cy = f.h + Math.sin(a * 3) * (soar ? 3 : 4);
      const vx = -Math.sin(a) * f.r * Math.sign(f.speed), vz = Math.cos(a) * f.r * (soar ? 1 : 0.7) * Math.sign(f.speed);
      const yaw = Math.atan2(vx, vz);
      const bank = soar ? -Math.sign(f.speed) * 0.35 : 0;
      for (const b of f.members) {
        const wob = t * 0.7 + b.f;
        if (soar) {
          // Each kite rides its own thermal: offset circles at different heights.
          const ka = a * (1 + b.f * 0.08) + b.f;
          m.position.set(cx + Math.cos(ka) * (18 + b.dx * 0.3), cy + b.dy + Math.sin(wob * 0.3) * 2, cz + Math.sin(ka) * (18 + b.dz * 0.3));
          const dir = Math.sign(f.speed);
          m.rotation.set(0, Math.atan2(-Math.sin(ka) * dir, Math.cos(ka) * dir), bank, "YXZ");
        } else {
          m.position.set(cx + b.dx + Math.sin(wob) * 2, cy + b.dy + Math.sin(wob * 1.3), cz + b.dz + Math.cos(wob) * 2);
          // Climb a little on each wingbeat and pitch with it; bank into the wobble.
          m.rotation.set(-Math.cos(t * K.rate + b.f * 3) * 0.06, yaw + Math.sin(wob) * 0.15, Math.sin(wob * 0.8) * 0.25, "YXZ");
        }
        m.scale.setScalar((K.span / 2) * b.s);
        m.updateMatrix();
        this.mesh.setMatrixAt(i++, m.matrix);
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/* ======================================================== open horizon */

class Horizon {
  group = new THREE.Group();
  haze = { value: new THREE.Color("#dfe9ee") };
  private ships: { obj: THREE.Object3D; a: number; r: number; speed: number }[] = [];
  private beam: THREE.Group;
  private beamMat: THREE.MeshBasicMaterial;
  private lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.2, 1.7), toneMapped: false });
  private lhGlow: THREE.Sprite;
  private surf: THREE.Mesh;
  private aviation: THREE.MeshBasicMaterial;
  private aviationLamps: THREE.Object3D[] = [];
  private shipLights: THREE.MeshBasicMaterial;

  constructor() {
    // Alpine range round the lake: forested foothills, grey rock, snow on the peaks, softened by haze.
    const hash = (x: number, y: number, z: number) => {
      const v = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
      return v - Math.floor(v);
    };
    const forest = new THREE.Color("#4a6646");
    const rockC = new THREE.Color("#7f7c76");
    const rockDark = new THREE.Color("#5f5d5a");
    const snow = new THREE.Color("#f3f6f9");
    // Scene fog would swallow them at this distance; instead they get their own height-based haze
    // (thick at the waterline, thinner on the summits) in the current fog colour.
    const alpMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true, fog: false });
    const haze = this.haze;
    alpMat.onBeforeCompile = (sh) => {
      sh.uniforms.uHaze = haze;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vWY;").replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWY = (modelMatrix * vec4(transformed, 1.0)).y;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vWY;\nuniform vec3 uHaze;")
        .replace("#include <dithering_fragment>", "#include <dithering_fragment>\nfloat hz = 0.2 + 0.72 * (1.0 - smoothstep(-15.0, 170.0, vWY));\ngl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, clamp(hz, 0.0, 0.97));");
    };
    // Sculpted range: one continuous ring of terrain round the lake, shaped by ridged
    // multi-octave noise (sharp crests, eroded valleys), coloured by height and slope.
    const vnoise = (x: number, y: number) => {
      const xi = Math.floor(x), yi = Math.floor(y);
      const xf = x - xi, yf = y - yi;
      const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      const h = (a: number, b: number) => hash(a, b, 17) * 2 - 1;
      return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v;
    };
    const ridged = (x: number, y: number) => {
      let sum = 0, amp = 0.55, f = 1, w = 1;
      for (let o = 0; o < 6; o++) {
        let n = 1 - Math.abs(vnoise(x * f, y * f));
        n *= n * w; // sharpen crests, and let big ridges control the small ones
        w = Math.min(1, n * 1.8);
        sum += n * amp;
        f *= 2.03;
        amp *= 0.5;
      }
      return sum;
    };
    const R0 = 1020, R1 = 1750, NA = 300, NR = 44;
    const pos = new Float32Array((NA + 1) * (NR + 1) * 3);
    const idx: number[] = [];
    for (let a = 0; a <= NA; a++) {
      const th = (a / NA) * Math.PI * 2;
      for (let r = 0; r <= NR; r++) {
        const t = r / NR;
        const rad = R0 + (R1 - R0) * Math.pow(t, 0.85);
        const x = Math.cos(th) * rad, z = Math.sin(th) * rad;
        // A range that is taller in some directions than others, rising out of the water.
        const big = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(th * 3 + 1.3)) * (0.7 + 0.3 * Math.sin(th * 7));
        const env = THREE.MathUtils.smoothstep(t, 0.0, 0.45) * (1 - 0.35 * THREE.MathUtils.smoothstep(t, 0.7, 1));
        const hgt = -14 + env * big * (56 + 322 * ridged(x / 260 + 11, z / 260 - 7));
        pos.set([x, hgt, z], (a * (NR + 1) + r) * 3);
        if (a < NA && r < NR) {
          const i0 = a * (NR + 1) + r, i1 = (a + 1) * (NR + 1) + r;
          idx.push(i0, i1, i0 + 1, i1, i1 + 1, i0 + 1);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const nrm = geo.getAttribute("normal") as THREE.BufferAttribute;
    const col = new Float32Array(pos.length);
    const c = new THREE.Color();
    const meadow = new THREE.Color("#6f8a52");
    for (let k = 0; k < pos.length / 3; k++) {
      const y = pos[k * 3 + 1];
      const up = nrm.getY(k);
      const n = hash(Math.round(pos[k * 3]), Math.round(y), Math.round(pos[k * 3 + 2]));
      const snowLine = 160 + (n - 0.5) * 50;
      if (y > snowLine && up > 0.5) c.copy(snow);
      else if (up < 0.72 || y > snowLine - 40) c.copy(n > 0.5 ? rockC : rockDark).lerp(snow, y > snowLine ? 0.35 : 0);
      else if (y < 30) c.copy(forest).lerp(meadow, n * 0.4);
      else c.copy(forest).lerp(rockC, Math.min(1, (y - 30) / 110) * 0.6);
      col.set([c.r, c.g, c.b], k * 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    alpMat.flatShading = false;
    const range = new THREE.Mesh(geo, alpMat);
    range.position.set(CENTER[0], 0, CENTER[2]);
    this.group.add(range);
    // Lighthouse on a rocky islet: red-and-white banded tower, gallery,
    // glazed lantern room with a copper dome, keeper's cottage and a sweeping beam.
    const lh = new THREE.Group();
    const RK: Part[] = [];
    const rockCols = ["#7f786d", "#8d8577", "#6c665e", "#9a9284"];
    const rocks: [number, number, number, number][] = [[0, 0, 0, 11], [8, -1, 4, 7], [-7, -1.5, 5, 6.5], [3, -2, -8, 7], [-6, -2.5, -6, 5.5], [11, -3, -5, 4.5], [-11, -3.5, 1, 4], [5, -4, 10, 4]];
    rocks.forEach(([x, y, z, r], i) => {
      const g = new THREE.DodecahedronGeometry(r, 1);
      g.scale(1.25, 0.62, 1.05).rotateY(i * 1.3);
      RK.push(tint(at(g, x, y + r * 0.25, z), rockCols[i % rockCols.length]));
    });
    lh.add(new THREE.Mesh(mergeParts(RK), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true })));
    const base = 6.2; // top of the plinth, above the sea
    const T: Part[] = [cyl3(6.2, 6.6, 1.6, 0, base - 0.8, 0, "#d9d4c8", 24), cyl3(6.4, 6.4, 0.25, 0, base + 0.05, 0, "#b9b3a6", 24)];
    // Tapered tower in five bands.
    const H = 27, r0 = 3.5, r1 = 2.3;
    const rAt = (y: number) => r0 + (r1 - r0) * (y / H);
    for (let k = 0; k < 5; k++) {
      const ya = (k * H) / 5, yb = ((k + 1) * H) / 5;
      T.push(cyl3(rAt(yb), rAt(ya), yb - ya, 0, base + (ya + yb) / 2, 0, k % 2 ? "#c8312b" : "#f6f4ef", 24));
    }
    // Door and a spiral of small windows.
    T.push(box3(1.3, 2.3, 0.4, 0, base + 1.15, r0 - 0.05, "#3b2a22"));
    for (let k = 0; k < 6; k++) {
      const y = 5 + k * 3.6, a = k * 1.9;
      const rr = rAt(y) - 0.02;
      const w = new THREE.BoxGeometry(0.6, 1.0, 0.25);
      w.rotateY(a);
      T.push(tint(at(w, Math.sin(a) * rr, base + y, Math.cos(a) * rr), "#24313b"));
    }
    // Gallery deck, railing, lantern room and dome.
    const gy = base + H;
    T.push(cyl3(3.5, 2.6, 0.9, 0, gy + 0.1, 0, "#2b2e33", 24), cyl3(3.6, 3.6, 0.2, 0, gy + 0.6, 0, "#2b2e33", 24));
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      T.push(box3(0.07, 1.1, 0.07, Math.cos(a) * 3.45, gy + 1.25, Math.sin(a) * 3.45, "#2b2e33"));
    }
    const rail = new THREE.TorusGeometry(3.45, 0.06, 4, 32);
    rail.rotateX(Math.PI / 2);
    T.push(tint(at(rail, 0, gy + 1.8, 0), "#2b2e33"));
    T.push(cyl3(1.95, 1.95, 0.7, 0, gy + 1.05, 0, "#2b2e33", 16));
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      T.push(box3(0.12, 2.8, 0.12, Math.cos(a) * 1.85, gy + 2.8, Math.sin(a) * 1.85, "#2b2e33"));
    }
    T.push(cyl3(2.0, 2.0, 0.25, 0, gy + 4.3, 0, "#2b2e33", 16));
    const dome = new THREE.SphereGeometry(2.0, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    dome.scale(1, 0.75, 1);
    T.push(tint(at(dome, 0, gy + 4.4, 0), "#3f7a68"));
    T.push(tint(at(new THREE.SphereGeometry(0.35, 10, 8), 0, gy + 6.1, 0), "#3f7a68"), cyl3(0.05, 0.05, 1.6, 0, gy + 7.1, 0, "#2b2e33", 4));
    // Keeper's cottage on the plinth.
    T.push(box3(5, 3.2, 4, 7.5, base + 1.6, -2, "#f2efe6"), box3(1, 1.8, 0.1, 7.5, base + 0.9, 0.02, "#3b2a22"), box3(0.9, 0.9, 0.1, 9.3, base + 1.9, 0.02, "#24313b"), box3(0.9, 0.9, 0.1, 5.7, base + 1.9, 0.02, "#24313b"));
    const roof = new THREE.CylinderGeometry(2.4, 2.4, 5.4, 3);
    roof.rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 0.75, 1.0);
    T.push(tint(at(roof, 7.5, base + 4.0, -2), "#a3322b"));
    T.push(box3(0.7, 1.6, 0.7, 8.8, base + 4.6, -3, "#a39a8c"));
    const tower = new THREE.Mesh(mergeParts(T), vmat(0.55, 0.1));
    tower.castShadow = true;
    lh.add(tower);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 2.8, 16, 1, true), new THREE.MeshStandardMaterial({ color: "#bfe3ef", transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.4, side: THREE.DoubleSide }));
    glass.position.y = gy + 2.8;
    lh.add(glass);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 12), this.lampMat);
    lamp.position.y = gy + 2.8;
    lh.add(lamp);
    this.lhGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTexture(64), color: new THREE.Color(2.2, 1.9, 1.3), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.lhGlow.scale.setScalar(14);
    this.lhGlow.position.y = gy + 2.8;
    lh.add(this.lhGlow);
    // Two opposite beams, bright at the lamp and fading out over the sea.
    this.beamMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, fog: false });
    const beamGeo = () => {
      const g = new THREE.ConeGeometry(16, 280, 20, 6, true);
      const P = g.getAttribute("position");
      const c = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) {
        const f = Math.pow((P.getY(i) + 140) / 280, 2.2); // 1 at the apex (lamp), 0 far away
        c.set([f * 1.0, f * 0.93, f * 0.75], i * 3);
      }
      g.setAttribute("color", new THREE.BufferAttribute(c, 3));
      g.translate(0, -140, 0);
      return g;
    };
    this.beam = new THREE.Group();
    for (const dir of [1, -1]) {
      const g = beamGeo();
      g.rotateZ((dir * Math.PI) / 2);
      this.beam.add(new THREE.Mesh(g, this.beamMat));
    }
    this.beam.position.y = gy + 2.8;
    lh.add(this.beam);
    // White water around the islet.
    const surf = new THREE.Mesh(new THREE.PlaneGeometry(44, 44), new THREE.MeshBasicMaterial({ map: softTexture(64), color: "#ffffff", transparent: true, opacity: 0.35, depthWrite: false }));
    surf.rotation.x = -Math.PI / 2;
    surf.position.y = 0.05;
    lh.add(surf);
    this.surf = surf;
    lh.position.set(CENTER[0] + 330, -8.2, CENTER[2] + 360);
    this.group.add(lh);

    // Ships on the horizon.
    this.shipLights = new THREE.MeshBasicMaterial({ color: "#ffe3a0", toneMapped: false });
    for (let k = 0; k < 4; k++) {
      const s = new THREE.Group();
      const hull = mergeParts([
        tint(at(new THREE.BoxGeometry(9, 4, 60), 0, 2, 0), ["#2c3e50", "#7a2020", "#1f3b2b", "#3a3f44"][k]),
        tint(at(new THREE.BoxGeometry(8, 7, 9), 0, 7.5, -22), "#f4f2ec"),
        tint(at(new THREE.BoxGeometry(8.5, 3.5, 34), 0, 5.75, 6), ["#d9a441", "#2f5f9e", "#c43a32", "#6b7f4a"][k]), // containers
        tint(at(new THREE.CylinderGeometry(0.9, 1.1, 5, 8), 0, 13, -22), "#2c2c30"),
      ]);
      s.add(new THREE.Mesh(hull, vmat(0.8, 0.2)));
      const win = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.8, 9.2), this.shipLights);
      win.position.set(0, 9, -22);
      s.add(win);
      this.group.add(s);
      this.ships.push({ obj: s, a: k * 1.6, r: 560 + k * 70, speed: (k % 2 ? 1 : -1) * 0.006 });
    }

    // Red aviation warning lights on the tallest towers.
    this.aviation = new THREE.MeshBasicMaterial({ color: "#ff2010", toneMapped: false });
    for (const p of PLACES.filter((pl) => pl.height >= 45)) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), this.aviation);
      m.position.set(p.x, p.height + 1.2, p.z);
      this.aviationLamps.push(m);
      this.group.add(m);
    }
  }

  update(dt: number, night: number, t: number, fog?: THREE.Color) {
    if (fog) this.haze.value.copy(fog);
    for (const s of this.ships) {
      s.a += s.speed * dt;
      s.obj.position.set(CENTER[0] + Math.cos(s.a) * s.r, -8.4 + Math.sin(t * 0.4 + s.a) * 0.3, CENTER[2] + Math.sin(s.a) * s.r);
      s.obj.rotation.y = Math.atan2(-Math.sin(s.a) * Math.sign(s.speed), Math.cos(s.a) * Math.sign(s.speed));
    }
    this.beam.rotation.y = t * 0.6;
    this.beamMat.opacity = night * 0.28;
    this.lampMat.color.setRGB(1.2 + night * 2.2, 1.1 + night * 1.9, 0.9 + night * 1.3);
    (this.lhGlow.material as THREE.SpriteMaterial).opacity = night * 0.8;
    this.surf.rotation.z = t * 0.05;
    (this.surf.material as THREE.MeshBasicMaterial).opacity = 0.28 + Math.sin(t * 0.9) * 0.08;
    this.shipLights.color.setScalar(0.3 + night * 2.5);
    const blink = Math.sin(t * Math.PI) > 0.2;
    this.aviation.color.setRGB(blink ? 1 + night * 3 : 0.2, blink ? 0.1 + night * 0.3 : 0.02, 0.05);
  }
}

/* ================================================================ world */

export class CityLife {
  lamps: StreetLamps;
  train: SteamTrain;
  airliner: Airliner | null = null;
  fair: Fairground;
  clock: ClockTower;
  adventure: AdventureZone;
  boats: Boats;
  birds: Birds;
  horizon: Horizon;
  scenery: Scenery;
  newtown: NewTown;
  police: PoliceStation;
  crossings: LevelCrossing[] = [];
  potholes: Potholes;
  leaves = new FallingLeaves();
  /** PulseEats delivery riders (and your orders). */
  deliveries: Deliveries;
  root = new THREE.Group();

  constructor(private engine: CityEngine, traffic: Traffic3D) {
    this.root.name = "city-life";
    engine.scene.add(this.root);
    // Clear the model's static fair rides and its parked train so the animated ones don't double up.
    const ground = /earth|grass|terrain|tree|asphalt|road_paint|pavement|sand|water/;
    engine.carve([FAIR_SQUARE.x0, 0.45, FAIR_SQUARE.z0 - 3, FAIR_SQUARE.x1 + 2, 45, FAIR_SQUARE.z1 + 2], (m) => !/earth|grass|terrain|tree|asphalt|road_paint/.test(m));
    engine.carve([FAIR_SQUARE.x0 + 2, 0.08, FAIR_SQUARE.z0 + 2, FAIR_SQUARE.x1 - 2, 45, FAIR_SQUARE.z1 - 2], (m) => !ground.test(m));
    engine.carve([-40, 1.6, RAIL.z - 2.9, 32, 6, RAIL.z + 3], (m) => /^\.14_0$|^\.2_2$|^\.9_1$/.test(m));
    // The parked white train at the platform (its body uses the white "road paint" material).
    engine.carve([-40, 1.7, RAIL.z - 2.9, 32, 6, RAIL.z + 3], (m) => /road_paint|^material_4$/.test(m));
    engine.carve([-17.5, 1.62, RAIL.z - 1.8, 0.5, 4.8, RAIL.z + 1.9], (m) => !/pavement|terrain|grass|tree|bridge/.test(m));
    this.lamps = new StreetLamps(traffic);
    this.train = new SteamTrain(this.root);
    this.fair = new Fairground(engine);
    this.clock = new ClockTower(engine);
    this.adventure = new AdventureZone(engine);
    this.boats = new Boats(engine);
    this.birds = new Birds();
    this.horizon = new Horizon();
    this.scenery = new Scenery(engine);
    this.newtown = new NewTown(engine);
    this.root.add(this.newtown.group);
    // The palace CCTV also sees the street: traffic near the house feeds its detector.
    {
      const hr = this.newtown.homeRect;
      const cls = (t: string) => (t === "bus" ? "bus" : t === "scooter" ? "motorcycle" : t === "van" || t === "coffeevan" || t === "cashvan" || t === "servicevan" || t === "pickup" || t === "schoolvan" ? "truck" : "car") as "car";
      this.newtown.home.extraTargets = () =>
        traffic.cars
          .filter((c) => c.x > hr.x0 - 40 && c.x < hr.x1 + 40 && c.z > hr.z0 - 40 && c.z < hr.z1 + 40)
          .map((c) => ({ id: `car-${c.id}`, cls: cls(c.spec.type), x: c.x, y: c.y, z: c.z, w: c.spec.type === "scooter" ? 0.8 : c.hw * 2, h: c.spec.type === "bus" ? 3.2 : c.spec.type === "scooter" ? 1.6 : 1.55, d: c.len }));
    }
    this.police = new PoliceStation(this.newtown.policeRect);
    this.root.add(this.police.group);
    this.newtown.meshes.push(...this.police.meshes);
    // AC units on the city's roofs and walls (scanned once the frame is idle).
    const home = new Set<THREE.Object3D>(this.newtown.home.meshes);
    const scan = () => {
      try {
        const moving = (m: THREE.Object3D) => {
          for (let o: THREE.Object3D | null = m; o; o = o.parent) if (o === engine.boat) return true;
          return false;
        };
        const ac = airCon([...engine.cityMeshes.filter((m) => !moving(m)), ...this.newtown.meshes.filter((m) => !home.has(m))], [
          { x0: 199.5, x1: 235.5, z0: -147, z1: -38.5 }, // museum
          this.newtown.policeRect,
          this.newtown.homeRect,
        ]);
        this.root.add(ac);
      } catch (e) {
        console.warn("aircon", e);
      }
    };
    if (typeof requestIdleCallback === "function") requestIdleCallback(scan, { timeout: 3000 });
    else setTimeout(scan, 500);
    this.root.add(this.lamps.group, this.train.group, this.fair.group, this.clock.group, this.adventure.group, this.boats.group, this.birds.group, this.horizon.group, this.scenery.group);
    if (engine.plane) {
      this.airliner = new Airliner(engine.plane);
      this.root.add(this.airliner.group);
    }
    engine.externalMotion = true;

    // Level crossings wherever a road crosses the railway.
    for (const e of traffic.edges) {
      const a = traffic.nodes[e.from];
      const b = traffic.nodes[e.to];
      if ((a.y - RAIL.z) * (b.y - RAIL.z) >= 0) continue;
      const f = (RAIL.z - a.y) / (b.y - a.y);
      const x = a.x + (b.x - a.x) * f;
      if (x < RAIL.x0 + 5 || x > RAIL.x1 - 5) continue;
      const s = f * e.length;
      traffic.addCrossing(e.id, s);
      if (e.from < e.to) {
        const lc = new LevelCrossing(x, traffic.heightAt(e.id, s));
        this.crossings.push(lc);
        this.root.add(lc.group);
        this.train.crossings.push({ x, closed: false, onChange: (closed) => {
          lc.closed = closed;
          traffic.setCrossingClosed(x, closed);
        } });
      }
    }
    // Wear and weather: potholes on the roads, falling leaves, rusty and shimmering metals.
    this.potholes = new Potholes(traffic);
    this.deliveries = new Deliveries(engine, traffic);
    this.root.add(this.deliveries.group);
    this.root.add(this.potholes.group, this.leaves.group);
    const weather = () => {
      try {
        this.leaves.groundAt = (x, z) => engine.surfaceY(x, z, (m) => !/tree|forest|leaf/.test(m));
        this.leaves.collect(engine.scene);
        weatherMetals(engine.scene);
      } catch (e) {
        console.warn("weather", e);
      }
    };
    if (typeof requestIdleCallback === "function") requestIdleCallback(weather, { timeout: 4000 });
    else setTimeout(weather, 800);
    engine.onFrame.add(this.frame);
  }

  private frame = (dt: number, t: number) => {
    const n = this.engine.night;
    if (this.engine.camera) this.leaves.update(dt, this.engine.camera.position, n);
    this.lamps.update(n, t);
    this.train.update(dt, n, t);
    this.airliner?.update(dt, n, t);
    this.fair.update(dt, n, t);
    this.clock.update(this.engine.hour, n, t);
    this.adventure.update(dt, t);
    this.boats.update(dt, n, t);
    this.birds.update(dt, n, t);
    this.horizon.update(dt, n, t, (this.engine.scene.fog as THREE.Fog | null)?.color);
    this.scenery.update(dt, t, n);
    this.newtown.camPos = this.engine.camera?.position;
    this.newtown.update(t, n, this.engine.hour);
    this.police.update(dt, n);
    this.deliveries.update(dt, this.engine.camera?.position);
    for (const c of this.crossings) c.update(dt, t);
  };

  status() {
    return {
      train: this.train.status,
      plane: this.airliner?.status ?? "—",
      fair: this.fair.status,
      adventure: this.adventure.status,
      ...this.scenery.status,
      lamps: this.lamps.count,
      crossingClosed: this.crossings.some((c) => c.closed),
    };
  }

  dispose() {
    this.engine.onFrame.delete(this.frame);
    this.engine.externalMotion = false;
    this.root.removeFromParent();
  }
}
