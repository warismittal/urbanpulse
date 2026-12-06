/**
 * More of the island's life: a dairy farm (cows on the coastal pasture, hens in
 * the yard by the red barn), a campsite with a crackling bonfire in a forest
 * clearing, a river barrage where the river meets the sea, the Civil Hospital
 * re-skinned as a proper hospital (white cladding, red crosses, helipad,
 * emergency bay), and the Harbour Grand hotel with digital billboards.
 */
import * as THREE from "three";
import { BARRAGE, CAMP, FARM, HOSPITAL, HOTEL } from "./config";
import type { CityEngine } from "./engine";
import { at, canvasTexture, HeightGrid, type Part, person, seated, softTexture, tint, vmat } from "./parts";
import { buildVehicle, mergeParts } from "./vehicles";

const ground = (m: string) => /terrain|grass|earth|sand|pavement|forest_floor/.test(m);
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: THREE.ColorRepresentation) => tint(at(new THREE.BoxGeometry(w, h, d), x, y, z), c);
const cyl = (rt: number, rb: number, h: number, x: number, y: number, z: number, c: THREE.ColorRepresentation, seg = 8) => tint(at(new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z), c);

/** Horizontal distance from `from` along `dir` to the first city surface (or `max`). */
function faceDistance(engine: CityEngine, from: THREE.Vector3, dir: THREE.Vector3, max = 40) {
  const ray = new THREE.Raycaster(from, dir.clone().normalize(), 0, max);
  const hit = ray.intersectObjects(engine.cityMeshes, false)[0];
  return hit ? hit.distance : max;
}

/** Wooden post-and-rail fence around a rectangle, with a gate gap on one side. */
function fence(x0: number, x1: number, z0: number, z1: number, h: (x: number, z: number) => number, wood = "#8a6a48", gate = 0.5): Part {
  const P: Part[] = [];
  const side = (ax: number, az: number, bx: number, bz: number, gap: boolean) => {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(len / 2.5));
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      const x = ax + (bx - ax) * f, z = az + (bz - az) * f;
      if (gap && Math.abs(f - gate) < 0.08) continue;
      P.push(box(0.14, 1.25, 0.14, x, h(x, z) + 0.6, z, wood));
      if (i === n) continue;
      const f2 = (i + 1) / n;
      if (gap && Math.abs((f + f2) / 2 - gate) < 0.09) continue;
      const x2 = ax + (bx - ax) * f2, z2 = az + (bz - az) * f2;
      const seg = Math.hypot(x2 - x, z2 - z);
      for (const y of [0.55, 1.0]) {
        const r = new THREE.BoxGeometry(seg, 0.09, 0.07);
        r.rotateY(-Math.atan2(z2 - z, x2 - x));
        P.push(tint(at(r, (x + x2) / 2, (h(x, z) + h(x2, z2)) / 2 + y, (z + z2) / 2), wood));
      }
    }
  };
  side(x0, z0, x1, z0, false);
  side(x1, z0, x1, z1, false);
  side(x1, z1, x0, z1, false);
  side(x0, z1, x0, z0, true);
  return mergeParts(P);
}

/* ================================================================== farm */

function cowGeometry(brown: boolean) {
  const coat = brown ? "#8a5530" : "#f4f1ea";
  const patch = brown ? "#f4f1ea" : "#1e1d1c";
  const P: Part[] = [
    box(0.9, 0.82, 1.9, 0, 1.08, 0, coat),
    box(0.92, 0.4, 0.55, 0, 1.18, rnd(-0.5, 0.2), patch),
    box(0.6, 0.45, 0.5, rnd(-0.17, 0.17), 1.2, rnd(0.25, 0.6), patch),
    tint(at(new THREE.SphereGeometry(0.17, 8, 6), 0, 0.64, -0.45), "#e9a7a1"),
  ];
  for (const [x, z] of [[-0.3, 0.7], [0.3, 0.7], [-0.3, -0.7], [0.3, -0.7]]) {
    P.push(box(0.17, 0.72, 0.17, x, 0.36, z, coat));
    P.push(box(0.19, 0.12, 0.19, x, 0.06, z, "#2b2622"));
  }
  const tail = new THREE.BoxGeometry(0.06, 0.8, 0.06);
  tail.rotateX(0.18);
  P.push(tint(at(tail, 0, 0.98, -0.98), coat));
  P.push(box(0.12, 0.16, 0.12, 0, 0.56, -1.05, "#2b2622"));
  return mergeParts(P);
}

function cowHead(brown: boolean) {
  const coat = brown ? "#8a5530" : "#f4f1ea";
  return mergeParts([
    box(0.42, 0.42, 0.6, 0, -0.08, 0.3, brown ? coat : "#1e1d1c"),
    box(0.38, 0.26, 0.2, 0, -0.18, 0.66, "#e3a39c"),
    box(0.34, 0.08, 0.12, 0, 0.17, 0.22, coat),
    tint(at(new THREE.ConeGeometry(0.05, 0.22, 5).rotateZ(-1.1), 0.26, 0.2, 0.2), "#e8dcc0"),
    tint(at(new THREE.ConeGeometry(0.05, 0.22, 5).rotateZ(1.1), -0.26, 0.2, 0.2), "#e8dcc0"),
    box(0.22, 0.08, 0.12, 0.3, 0.03, 0.18, coat),
    box(0.22, 0.08, 0.12, -0.3, 0.03, 0.18, coat),
  ]);
}

function henGeometry(color: string, rooster: boolean) {
  const s = rooster ? 1.25 : 1;
  const body = new THREE.SphereGeometry(0.17 * s, 8, 6);
  body.scale(1, 0.9, 1.3);
  const tail = new THREE.BoxGeometry(0.05, 0.22 * s, 0.16 * s);
  tail.rotateX(-0.6);
  return mergeParts([
    tint(at(body, 0, 0.27 * s, 0), color),
    tint(at(new THREE.SphereGeometry(0.085 * s, 8, 6), 0, 0.45 * s, 0.17 * s), color),
    tint(at(new THREE.ConeGeometry(0.03, 0.08, 4).rotateX(Math.PI / 2), 0, 0.44 * s, 0.27 * s), "#e9a634"),
    box(0.025, 0.07 * s, 0.1 * s, 0, 0.53 * s, 0.17 * s, "#d22c22"),
    box(0.03, 0.06, 0.03, 0, 0.38 * s, 0.24 * s, "#d22c22"),
    tint(at(tail, 0, 0.36 * s, -0.22 * s), rooster ? "#1c3b2c" : color),
    cyl(0.015, 0.015, 0.14, -0.05, 0.07, 0, "#e9a634", 4),
    cyl(0.015, 0.015, 0.14, 0.05, 0.07, 0, "#e9a634", 4),
  ]);
}

interface Animal {
  obj: THREE.Object3D;
  head?: THREE.Object3D;
  x: number;
  z: number;
  yaw: number;
  tx: number;
  tz: number;
  state: "graze" | "walk" | "peck";
  timer: number;
  seed: number;
  speed: number;
}

class Farm {
  group = new THREE.Group();
  private cows: Animal[] = [];
  private hens: Animal[] = [];
  private pasture: HeightGrid;
  private yard: HeightGrid;

  constructor(engine: CityEngine) {
    const p = FARM.pasture;
    const y = FARM.yard;
    const sample = (x: number, z: number) => engine.surfaceY(x, z, ground, 30);
    this.pasture = new HeightGrid(sample, p.x0 - 1, p.z0 - 1, p.x1 + 1, p.z1 + 1, 1.5, 0.5);
    this.yard = new HeightGrid(sample, y.x0 - 1, y.z0 - 1, y.x1 + 1, y.z1 + 1, 1, 0.5);
    const ph = (x: number, z: number) => this.pasture.at(x, z);
    const yh = (x: number, z: number) => this.yard.at(x, z);
    const wood = vmat(0.9, 0);

    // Pasture: fence, round hay bales, a water trough and an open field shelter.
    const P: Part[] = [fence(p.x0, p.x1, p.z0, p.z1, ph)];
    for (const [bx, bz] of [[p.x1 - 2.5, p.z0 + 2.2], [p.x1 - 4.4, p.z0 + 2.0], [p.x1 - 3.4, p.z0 + 3.9]]) {
      const bale = new THREE.CylinderGeometry(0.75, 0.75, 1.2, 12);
      bale.rotateZ(Math.PI / 2);
      P.push(tint(at(bale, bx, ph(bx, bz) + 0.75, bz), "#d8b25a"));
    }
    const tx = p.x0 + 6, tz = p.z0 + 2;
    P.push(box(2.6, 0.55, 0.8, tx, ph(tx, tz) + 0.3, tz, "#8c9399"), box(2.4, 0.05, 0.6, tx, ph(tx, tz) + 0.56, tz, "#5aa7c9"));
    const sx = p.x0 + 3.2, sz = p.z1 - 3;
    const sy = ph(sx, sz);
    for (const [ox, oz] of [[-2, -1.6], [2, -1.6], [-2, 1.6], [2, 1.6]]) P.push(box(0.2, 2.6, 0.2, sx + ox, sy + 1.3, sz + oz, "#6d5038"));
    const roof = new THREE.BoxGeometry(4.8, 0.18, 4);
    roof.rotateX(0.18);
    P.push(tint(at(roof, sx, sy + 2.75, sz), "#7a2e24"));
    this.group.add(new THREE.Mesh(mergeParts(P), wood));

    for (let i = 0; i < 7; i++) {
      const brown = i % 3 === 2;
      const obj = new THREE.Group();
      const body = new THREE.Mesh(cowGeometry(brown), vmat(0.85, 0));
      body.castShadow = true;
      const head = new THREE.Group();
      head.position.set(0, 1.3, 0.92);
      head.add(new THREE.Mesh(cowHead(brown), vmat(0.85, 0)));
      // A bell on a strap, Swiss style.
      head.add(new THREE.Mesh(mergeParts([box(0.46, 0.06, 0.08, 0, -0.32, 0.1, "#6b2b1d"), cyl(0.07, 0.1, 0.16, 0, -0.43, 0.12, "#d8b247", 8)]), vmat(0.4, 0.6)));
      obj.add(body, head);
      const x = rnd(p.x0 + 3, p.x1 - 3), z = rnd(p.z0 + 2.5, p.z1 - 2.5);
      obj.scale.setScalar(1.25);
      this.group.add(obj);
      this.cows.push({ obj, head, x, z, yaw: rnd(0, 6.28), tx: x, tz: z, state: "graze", timer: rnd(2, 10), seed: i * 1.37, speed: rnd(0.35, 0.55) });
    }

    // Hen yard: chicken-wire fence, a coop on stilts with a ramp, and a feeder.
    const Y: Part[] = [fence(y.x0, y.x1, y.z0, y.z1, yh, "#a98a63", 0.3)];
    const cx = y.x0 + 2.2, cz = y.z0 + 1.8;
    const cy = yh(cx, cz);
    for (const [ox, oz] of [[-1, -0.7], [1, -0.7], [-1, 0.7], [1, 0.7]]) Y.push(box(0.12, 0.6, 0.12, cx + ox, cy + 0.3, cz + oz, "#6d5038"));
    Y.push(box(2.3, 1.3, 1.7, cx, cy + 1.25, cz, "#b0532f"), box(0.5, 0.6, 0.05, cx + 0.5, cy + 1.1, cz + 0.87, "#3d2a1f"), box(0.8, 0.05, 0.4, cx + 0.4, cy + 0.55, cz + 0.87, "#f2efe6"));
    const croof = new THREE.CylinderGeometry(1.25, 1.25, 2.6, 3);
    croof.rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 0.55, 1.25);
    Y.push(tint(at(croof, cx, cy + 2.15, cz), "#5b3b2c"));
    const ramp = new THREE.BoxGeometry(0.45, 0.05, 1.3);
    ramp.rotateX(0.45);
    Y.push(tint(at(ramp, cx + 0.5, cy + 0.32, cz + 1.4), "#8a6a48"));
    const fx = y.x1 - 2.5, fz = y.z1 - 2;
    Y.push(box(1.8, 0.25, 0.4, fx, yh(fx, fz) + 0.15, fz, "#7d8185"), box(1.7, 0.06, 0.3, fx, yh(fx, fz) + 0.29, fz, "#d9b25a"));
    this.group.add(new THREE.Mesh(mergeParts(Y), wood));
    const wire = new THREE.MeshBasicMaterial({ color: "#c9c9c9", transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false });
    const wy = yh((y.x0 + y.x1) / 2, (y.z0 + y.z1) / 2);
    for (const [ax, az, bx, bz] of [[y.x0, y.z0, y.x1, y.z0], [y.x1, y.z0, y.x1, y.z1], [y.x1, y.z1, y.x0, y.z1], [y.x0, y.z1, y.x0, y.z0]]) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(Math.hypot(bx - ax, bz - az), 1.15), wire);
      w.position.set((ax + bx) / 2, wy + 0.6, (az + bz) / 2);
      w.rotation.y = -Math.atan2(bz - az, bx - ax);
      this.group.add(w);
    }
    const farmer = new THREE.Mesh(person("#3b6ea5", "#d9b25a"), vmat(0.8, 0));
    farmer.scale.setScalar(1.45);
    farmer.position.set(fx - 1.6, yh(fx - 1.6, fz + 0.6), fz + 0.6);
    farmer.rotation.y = 1.9;
    this.group.add(farmer);

    const colours = ["#f3efe6", "#a4552b", "#f3efe6", "#a4552b", "#2d2a28", "#c98a4b"];
    for (let i = 0; i < 13; i++) {
      const rooster = i === 0;
      const obj = new THREE.Mesh(henGeometry(rooster ? "#9b3b1e" : colours[i % colours.length], rooster), vmat(0.8, 0));
      obj.scale.setScalar(1.3);
      const x = rnd(y.x0 + 1, y.x1 - 1), z = rnd(y.z0 + 1, y.z1 - 1);
      this.group.add(obj);
      this.hens.push({ obj, x, z, yaw: rnd(0, 6.28), tx: x, tz: z, state: "peck", timer: rnd(0.5, 3), seed: i * 2.3, speed: rnd(0.9, 1.4) });
    }
  }

  private step(a: Animal, dt: number, rect: { x0: number; x1: number; z0: number; z1: number }, others: Animal[], cow: boolean) {
    a.timer -= dt;
    if (a.state === "walk") {
      const dx = a.tx - a.x, dz = a.tz - a.z;
      const d = Math.hypot(dx, dz);
      // Stop short of anyone in the way.
      const blocked = others.some((o) => o !== a && Math.hypot(o.x - (a.x + Math.sin(a.yaw) * (cow ? 2.4 : 0.5)), o.z - (a.z + Math.cos(a.yaw) * (cow ? 2.4 : 0.5))) < (cow ? 1.8 : 0.35));
      if (d < 0.3 || a.timer < 0 || blocked) {
        a.state = cow ? "graze" : "peck";
        a.timer = cow ? rnd(5, 14) : rnd(0.8, 3);
      } else {
        const want = Math.atan2(dx, dz);
        let dy = want - a.yaw;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        a.yaw += THREE.MathUtils.clamp(dy, -dt * (cow ? 0.8 : 5), dt * (cow ? 0.8 : 5));
        const go = Math.abs(dy) < 0.6 ? a.speed : a.speed * 0.2;
        a.x += Math.sin(a.yaw) * go * dt;
        a.z += Math.cos(a.yaw) * go * dt;
      }
    } else if (a.timer < 0) {
      a.state = "walk";
      const r = cow ? 7 : 2.5;
      a.tx = THREE.MathUtils.clamp(a.x + rnd(-r, r), rect.x0 + (cow ? 2.5 : 0.6), rect.x1 - (cow ? 2.5 : 0.6));
      a.tz = THREE.MathUtils.clamp(a.z + rnd(-r, r), rect.z0 + (cow ? 2.2 : 0.6), rect.z1 - (cow ? 2.2 : 0.6));
      a.timer = cow ? 25 : 4;
    }
  }

  update(dt: number, t: number) {
    for (const c of this.cows) {
      this.step(c, dt, FARM.pasture, this.cows, true);
      const walking = c.state === "walk";
      c.obj.position.set(c.x, this.pasture.at(c.x, c.z) + (walking ? Math.abs(Math.sin(t * 3 + c.seed)) * 0.04 : 0), c.z);
      c.obj.rotation.y = c.yaw;
      // Head down to graze, chewing; up and looking around while walking.
      const target = walking ? -0.05 : 0.75 + Math.sin(t * 0.8 + c.seed) * 0.08;
      c.head!.rotation.x += (target - c.head!.rotation.x) * Math.min(1, dt * 2);
      c.head!.rotation.y = walking ? 0 : Math.sin(t * 0.3 + c.seed) * 0.25;
    }
    for (const h of this.hens) {
      this.step(h, dt, FARM.yard, this.hens, false);
      h.obj.position.set(h.x, this.yard.at(h.x, h.z) + (h.state === "walk" ? Math.abs(Math.sin(t * 14 + h.seed)) * 0.04 : 0), h.z);
      h.obj.rotation.y = h.yaw;
      // Pecking: quick nods forward.
      h.obj.rotation.x = h.state === "peck" ? Math.max(0, Math.sin(t * 9 + h.seed)) * 0.7 : 0;
    }
  }

  get status() {
    const grazing = this.cows.filter((c) => c.state === "graze").length;
    return `${grazing} of ${this.cows.length} cows grazing · ${this.hens.length} hens in the yard`;
  }
}

/* ============================================================== campsite */

function tentGeometry(color: string, dome: boolean): Part {
  if (dome) {
    const d = new THREE.SphereGeometry(1.3, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    d.scale(1.15, 0.85, 1);
    const door = new THREE.CircleGeometry(0.55, 12, 0, Math.PI);
    door.rotateY(Math.PI / 2);
    return mergeParts([tint(d, color), tint(at(door, 1.47, 0.02, 0), "#2a2522"), box(2.7, 0.05, 2.4, 0, 0.02, 0, "#3f4a3a")]);
  }
  const r = 1.15;
  const t = new THREE.CylinderGeometry(r, r, 2.5, 3);
  t.rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).translate(0, r * 0.5, 0);
  const door = new THREE.CircleGeometry(r * 0.6, 3);
  door.rotateZ(Math.PI / 2).rotateY(Math.PI / 2);
  const P: Part[] = [tint(t, color), tint(at(door, 1.26, r * 0.3, 0), "#2a2522")];
  // Guy lines' pegs and the ridge pole ends.
  for (const sx of [-1.45, 1.45]) P.push(box(0.05, 1.9, 0.05, sx, 0.95, 0, "#3d3a36"));
  return mergeParts(P);
}

class Campsite {
  group = new THREE.Group();
  private flames: THREE.Mesh[] = [];
  private light: THREE.PointLight;
  private halo: THREE.Sprite;
  private smoke: { s: THREE.Sprite; life: number; vx: number; vz: number }[] = [];
  private sparks: THREE.Points;
  private sparkData: { x: number; y: number; z: number; vy: number; life: number }[] = [];
  private bulbs: THREE.MeshBasicMaterial;
  private campers: THREE.Object3D[] = [];
  private y: number;

  constructor(engine: CityEngine) {
    // Clear the trees from the clearing (only whole trees inside the box go).
    engine.carve(CAMP.clear, (m) => m === "m_forest");
    const g = new HeightGrid((x, z) => engine.surfaceY(x, z, (m) => /terrain|grass|earth/.test(m), 20), CAMP.clear[0], CAMP.clear[2], CAMP.clear[3], CAMP.clear[5], 1.5, -0.3);
    const h = (x: number, z: number) => g.at(x, z);
    const { x: fx, z: fz } = CAMP;
    this.y = h(fx, fz);
    const fy = this.y;

    // Fire pit: ring of stones, crossed logs and a bed of embers.
    const P: Part[] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      P.push(tint(at(new THREE.IcosahedronGeometry(0.26, 0).scale(1, 0.7, 1), fx + Math.cos(a) * 0.95, fy + 0.12, fz + Math.sin(a) * 0.95), i % 2 ? "#7b7873" : "#64615c"));
    }
    for (let i = 0; i < 4; i++) {
      const l = new THREE.CylinderGeometry(0.09, 0.1, 1.3, 6);
      l.rotateZ(1.1).rotateY((i / 4) * Math.PI * 2);
      P.push(tint(at(l, fx, fy + 0.28, fz), "#4a2f1e"));
    }
    // Log benches and campers around the fire.
    const seats = [0.3, 1.9, 3.4, 4.9];
    const shirts = ["#c0392b", "#2f6f9e", "#e2a33b", "#3e8e5a", "#7d4fa3", "#e2e2e2"];
    seats.forEach((a, i) => {
      const bx = fx + Math.cos(a) * 2.6, bz = fz + Math.sin(a) * 2.6;
      const log = new THREE.CylinderGeometry(0.24, 0.26, 2.2, 8);
      log.rotateZ(Math.PI / 2).rotateY(-a + Math.PI / 2);
      P.push(tint(at(log, bx, h(bx, bz) + 0.24, bz), "#6b4a31"));
      for (const off of [-0.45, 0.45]) {
        if (i === 3 && off > 0) continue;
        const px = bx + Math.cos(a + Math.PI / 2) * off, pz = bz + Math.sin(a + Math.PI / 2) * off;
        const c = new THREE.Mesh(seated(shirts[(i * 2 + (off > 0 ? 1 : 0)) % shirts.length]), vmat(0.8, 0));
        c.scale.setScalar(1.35);
        c.position.set(px, h(px, pz) + 0.5, pz);
        c.rotation.y = Math.atan2(fx - px, fz - pz);
        this.group.add(c);
        this.campers.push(c);
      }
    });
    // Firewood stack and a picnic table.
    const wx = fx - 4.6, wz = fz + 3.6;
    for (let r = 0; r < 3; r++) for (let k = 0; k < 4 - r; k++) {
      const l = new THREE.CylinderGeometry(0.12, 0.12, 1.1, 6);
      l.rotateX(Math.PI / 2);
      P.push(tint(at(l, wx + (k - (3 - r) / 2) * 0.25, h(wx, wz) + 0.12 + r * 0.22, wz), r % 2 ? "#7b5435" : "#8f6644"));
    }
    const tx = fx + 3.5, tz = fz + 5.5;
    const ty = h(tx, tz);
    P.push(box(2.0, 0.08, 0.9, tx, ty + 0.78, tz, "#9c7350"), box(2.0, 0.06, 0.3, tx, ty + 0.45, tz - 0.75, "#9c7350"), box(2.0, 0.06, 0.3, tx, ty + 0.45, tz + 0.75, "#9c7350"));
    for (const sx of [-0.8, 0.8]) P.push(box(0.08, 0.78, 1.7, tx + sx, ty + 0.39, tz, "#7b5435"));
    // Camp sign at the track.
    const sgx = fx + 8, sgz = fz + 1;
    P.push(box(0.12, 2.2, 0.12, sgx - 0.9, h(sgx, sgz) + 1.1, sgz, "#5b3f2a"), box(0.12, 2.2, 0.12, sgx + 0.9, h(sgx, sgz) + 1.1, sgz, "#5b3f2a"));
    const site = new THREE.Mesh(mergeParts(P), vmat(0.9, 0));
    site.castShadow = true;
    this.group.add(site);
    const signTex = canvasTexture(512, 192, (c, w, hh) => {
      c.fillStyle = "#6b4a31";
      c.fillRect(0, 0, w, hh);
      c.strokeStyle = "#3d2a1d";
      c.lineWidth = 10;
      c.strokeRect(5, 5, w - 10, hh - 10);
      c.fillStyle = "#f3e6c8";
      c.textAlign = "center";
      c.font = "bold 58px Georgia, serif";
      c.fillText("PINE HOLLOW", w / 2, 86);
      c.font = "34px Georgia, serif";
      c.fillText("campsite · bonfire nightly", w / 2, 146);
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.82), new THREE.MeshStandardMaterial({ map: signTex, color: signTex ? "#ffffff" : "#6b4a31", side: THREE.DoubleSide }));
    sign.position.set(sgx, h(sgx, sgz) + 1.75, sgz + 0.08);
    this.group.add(sign);

    // Tents around the fire, doors facing it.
    const tents: [number, number, string, boolean][] = [
      [-190.5, -100.2, "#e8692b", false],
      [-185.6, -102.2, "#2f8f8a", true],
      [-176.2, -100.4, "#f2c230", false],
      [-177.6, -94.4, "#4f7d3a", true],
      [-189.3, -94.8, "#c43d3d", false],
    ];
    for (const [x, z, col, dome] of tents) {
      const m = new THREE.Mesh(tentGeometry(col, dome), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }));
      m.castShadow = true;
      m.position.set(x, h(x, z), z);
      m.rotation.y = Math.atan2(-(fz - z), fx - x);
      this.group.add(m);
    }

    // String of festoon bulbs from tent to tent.
    const pts = tents.map(([x, z]) => new THREE.Vector3(x, h(x, z) + 2.1, z));
    pts.push(pts[0]);
    const B: Part[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      for (let k = 1; k < 8; k++) {
        const f = k / 8;
        const p = a.clone().lerp(b, f);
        p.y -= Math.sin(f * Math.PI) * 0.55;
        B.push(tint(at(new THREE.SphereGeometry(0.07, 6, 4), p.x, p.y, p.z), k % 3 === 0 ? "#ffd37a" : k % 3 === 1 ? "#ffb46b" : "#fff0c8"));
      }
    }
    this.bulbs = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    this.group.add(new THREE.Mesh(mergeParts(B), this.bulbs));

    // Flames: layered additive cones.
    const flameCols = [new THREE.Color(3.2, 0.9, 0.15), new THREE.Color(3.4, 1.7, 0.3), new THREE.Color(3.5, 2.8, 1.2)];
    for (let i = 0; i < 6; i++) {
      const k = i % 3;
      const m = new THREE.Mesh(new THREE.ConeGeometry(0.42 - k * 0.11, 1.25 - k * 0.3, 7, 1, true).translate(0, (1.25 - k * 0.3) / 2, 0), new THREE.MeshBasicMaterial({ color: flameCols[k], transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
      m.position.set(fx + (i < 3 ? 0 : rnd(-0.18, 0.18)), fy + 0.25, fz + (i < 3 ? 0 : rnd(-0.18, 0.18)));
      this.flames.push(m);
      this.group.add(m);
    }
    this.light = new THREE.PointLight("#ff8a3a", 2, 24, 2);
    this.light.position.set(fx, fy + 1.6, fz);
    this.group.add(this.light);
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTexture(64), color: new THREE.Color(1.6, 0.7, 0.25), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.halo.scale.setScalar(7);
    this.halo.position.set(fx, fy + 1, fz);
    this.group.add(this.halo);

    const smokeMap = softTexture(64);
    for (let i = 0; i < 9; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeMap, color: "#9a9590", transparent: true, opacity: 0, depthWrite: false }));
      this.group.add(s);
      this.smoke.push({ s, life: i / 9, vx: rnd(-0.15, 0.25), vz: rnd(-0.15, 0.15) });
    }
    const sp = new Float32Array(40 * 3);
    for (let i = 0; i < 40; i++) this.sparkData.push({ x: fx, y: fy, z: fz, vy: 0, life: Math.random() });
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
    this.sparks = new THREE.Points(sg, new THREE.PointsMaterial({ color: new THREE.Color(3, 1.4, 0.3), size: 0.12, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.sparks.frustumCulled = false;
    this.group.add(this.sparks);
  }

  update(dt: number, t: number, night: number) {
    const { x: fx, z: fz } = CAMP;
    const flicker = 0.75 + 0.15 * Math.sin(t * 17) + 0.1 * Math.sin(t * 29 + 1.3);
    this.flames.forEach((f, i) => {
      f.scale.set(0.9 + 0.15 * Math.sin(t * 11 + i), (0.75 + 0.35 * Math.abs(Math.sin(t * (6 + i) + i * 1.7))) * (0.85 + night * 0.25), 0.9 + 0.15 * Math.cos(t * 9 + i));
      f.rotation.y = t * (i % 2 ? 1.5 : -1.2);
      f.rotation.z = Math.sin(t * 4 + i) * 0.08;
    });
    this.light.intensity = (1.5 + night * 34) * flicker;
    (this.halo.material as THREE.SpriteMaterial).opacity = night * 0.55 * flicker;
    this.bulbs.color.setScalar(0.35 + night * 2.2);
    for (const s of this.smoke) {
      s.life += dt * 0.14;
      if (s.life > 1) {
        s.life -= 1;
        s.vx = rnd(-0.1, 0.35);
        s.vz = rnd(-0.15, 0.15);
      }
      const L = s.life;
      s.s.position.set(fx + s.vx * L * 14, this.y + 1.4 + L * 11, fz + s.vz * L * 14);
      s.s.scale.setScalar(0.8 + L * 4.5);
      (s.s.material as THREE.SpriteMaterial).opacity = Math.sin(Math.min(1, L * 1.2) * Math.PI) * (0.35 - night * 0.15);
    }
    const pos = this.sparks.geometry.getAttribute("position") as THREE.BufferAttribute;
    this.sparkData.forEach((s, i) => {
      s.life += dt * 0.6;
      if (s.life > 1) {
        s.life = 0;
        s.x = fx + rnd(-0.3, 0.3);
        s.z = fz + rnd(-0.3, 0.3);
        s.y = this.y + 0.6;
        s.vy = rnd(1.2, 2.8);
      }
      s.y += s.vy * dt;
      s.x += Math.sin(t * 3 + i) * dt * 0.4;
      pos.setXYZ(i, s.x, s.y, s.z);
    });
    pos.needsUpdate = true;
    (this.sparks.material as THREE.PointsMaterial).opacity = 0.4 + night * 0.6;
    // Campers sway a little, as if chatting and singing.
    this.campers.forEach((c, i) => (c.rotation.z = Math.sin(t * 1.3 + i * 1.7) * 0.05));
  }

  get status() {
    return `bonfire ${this.light.intensity > 10 ? "blazing" : "crackling"} · ${this.campers.length} campers · 5 tents`;
  }
}

/* =============================================================== barrage */

/** Tileable foam pattern (white blobs with alpha), made without a canvas. */
function foamTexture(size = 128) {
  const data = new Uint8Array(size * size * 4);
  const acc = new Float32Array(size * size);
  for (let k = 0; k < 220; k++) {
    const cx = Math.random() * size, cy = Math.random() * size;
    const r = 2 + Math.random() * 7;
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      const d = Math.hypot(x, y) / r;
      if (d > 1) continue;
      const px = ((Math.floor(cx + x) % size) + size) % size;
      const py = ((Math.floor(cy + y) % size) + size) % size;
      acc[py * size + px] += (1 - d) * 0.6;
    }
  }
  for (let i = 0; i < size * size; i++) {
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = 255;
    data[i * 4 + 3] = Math.round(Math.min(1, acc[i]) * 255);
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Alpha that is 1 at the dam and fades downstream and towards the banks. */
function apronAlpha(size = 64) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / (size - 1), v = y / (size - 1);
    const edge = Math.min(1, Math.min(u, 1 - u) * 9);
    const a = edge * Math.pow(1 - v, 1.6);
    const i = (y * size + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = Math.round(a * 255);
    data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Falling-water streaks: bright vertical threads with gaps (alpha), tileable. */
function streakTexture(w = 64, h = 128) {
  const data = new Uint8Array(w * h * 4);
  const col = Array.from({ length: w }, () => 0.55 + Math.random() * 0.45);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = col[x] * (0.75 + 0.25 * Math.sin((y / h) * Math.PI * 2 * (2 + (x % 5)) + x));
      const a = Math.min(1, 0.55 + k * 0.45);
      const i = (y * w + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = Math.round(200 + 55 * k);
      data[i + 3] = Math.round(a * 255);
    }
  }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/**
 * Spillway barrage across the river mouth: a road deck on piers with blue
 * gate-hoist houses, radial gates lifted, and the river pouring down a curved
 * concrete spillway face between training walls into a churning stilling basin
 * with drifting spray.
 */
class Barrage {
  group = new THREE.Group();
  private foamTex: THREE.Texture;
  private jetTex: THREE.Texture;
  private fallTex: THREE.Texture;
  private lampMat: THREE.MeshBasicMaterial;
  private mist: { s: THREE.Sprite; x: number; life: number }[] = [];
  private toeZ: number;
  /** The concrete structure (deck, piers, spillway), for ride-mode collisions. */
  solid: THREE.Mesh;
  readonly bays: number;
  readonly open: number;

  constructor(engine: CityEngine) {
    const W = -8.1;
    const { z, x0, x1 } = BARRAGE;
    const bankL = engine.surfaceY(x0 - 1, z, ground, 20) ?? 0.3;
    const bankR = engine.surfaceY(x1 + 1, z, ground, 20) ?? 0.3;
    const deck = Math.max(0.6, Math.max(bankL, bankR) + 0.2);
    const L = x1 - x0;
    const n = 10;
    const pierW = 2;
    const bay = (L - pierW * (n + 1)) / n;
    this.bays = n;
    const concrete = "#cfcac0";
    const crestY = deck - 1.7;
    // Spillway profile (downstream face): crest → steep chute → bucket at the toe.
    const P0 = new THREE.Vector2(z - 2.5, crestY), P1 = new THREE.Vector2(z - 6.8, crestY + 0.1);
    const P2 = new THREE.Vector2(z - 8.6, W + 0.6), P3 = new THREE.Vector2(z - 15, W - 0.25);
    const curve = new THREE.CubicBezierCurve(P0, P1, P2, P3);
    const prof = curve.getPoints(24);
    this.toeZ = P3.x;

    // Spillway body: the profile extruded right across the river.
    const extrude = (pts: THREE.Vector2[], depth: number, x: number, c: string) => {
      const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(-(p.x - z), p.y)));
      const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 });
      g.rotateY(Math.PI / 2);
      g.translate(x, 0, z);
      return tint(g, c);
    };
    const P: Part[] = [];
    P.push(extrude([...prof, new THREE.Vector2(P3.x, W - 2.2), new THREE.Vector2(z + 2.5, W - 2.2), new THREE.Vector2(z + 2.5, crestY)], L, x0, concrete));
    // Abutments / wing walls into both banks.
    for (const ax of [x0 - 4, x1 + 4]) P.push(box(8, deck - W + 3, 22, ax, (deck + W - 3) / 2, z - 5.5, concrete));
    const piers: number[] = [];
    const wall = prof.map((p) => new THREE.Vector2(p.x, p.y + 1.9));
    for (let i = 0; i <= n; i++) {
      const px = x0 + pierW / 2 + i * (bay + pierW);
      piers.push(px);
      // Pier upstream of the crest, with a rounded nose.
      P.push(box(pierW, deck - W + 1.5, 6, px, (deck + W - 1.5) / 2, z + 0.5, concrete));
      P.push(cyl(pierW / 2, pierW / 2, deck - W + 1.5, px, (deck + W - 1.5) / 2, z + 3.5, concrete, 12));
      // Training wall down the face, standing proud of the falling water.
      P.push(extrude([...wall, new THREE.Vector2(P3.x, W - 2.2), new THREE.Vector2(z - 2.5, W - 2.2), new THREE.Vector2(z - 2.5, deck)], pierW, px - pierW / 2, "#c4bfb4"));
      if (i > 0 && i < n) {
        // Blue gate-hoist house.
        P.push(box(2.6, 2.8, 2.6, px, deck + 1.8, z - 1.6, "#f1f3f4"));
        P.push(box(3.0, 0.35, 3.0, px, deck + 3.35, z - 1.6, "#2f6fae"));
        P.push(box(2.62, 0.6, 2.62, px, deck + 2.9, z - 1.6, "#2f6fae"));
        P.push(box(0.8, 0.8, 0.06, px, deck + 1.9, z - 0.27, "#24313b"));
      }
    }
    // Deck: roadway with railings and lamps.
    P.push(box(L + 2, 0.9, 6.2, (x0 + x1) / 2, deck - 0.45, z, concrete));
    P.push(box(L + 2, 0.06, 3.2, (x0 + x1) / 2, deck + 0.03, z + 1.3, "#5d6064"));
    for (let x = x0; x < x1; x += 6) P.push(box(2.2, 0.02, 0.15, x, deck + 0.07, z + 1.3, "#f2f2f2"));
    for (const rz of [z + 3.0, z - 3.0]) {
      P.push(box(L + 2, 0.08, 0.08, (x0 + x1) / 2, deck + 1.05, rz, "#e9ecef"), box(L + 2, 0.06, 0.06, (x0 + x1) / 2, deck + 0.6, rz, "#e9ecef"));
      for (let x = x0 - 1; x <= x1 + 1; x += 2) P.push(box(0.07, 1.05, 0.07, x, deck + 0.52, rz, "#e9ecef"));
    }
    const lamps: Part[] = [];
    for (let x = x0 + 6; x < x1; x += 12) {
      P.push(box(0.14, 4, 0.14, x, deck + 2, z + 3.0, "#2f3438"), box(0.9, 0.1, 0.12, x, deck + 4, z + 2.7, "#2f3438"));
      lamps.push(box(0.5, 0.14, 0.3, x, deck + 3.9, z + 2.45, "#ffe2a8"));
    }
    // Radial gates: most lifted clear of the flow, two closed down to the crest.
    let open = 0;
    const openBays: number[] = [];
    for (let i = 0; i < n; i++) {
      const cx = (piers[i] + piers[i + 1]) / 2;
      const isOpen = i !== 2 && i !== 7;
      const gy0 = isOpen ? crestY + 2.2 : crestY - 0.2;
      const gy1 = deck - 0.9;
      if (isOpen) {
        open++;
        openBays.push(cx);
      }
      P.push(box(bay + 0.1, gy1 - gy0, 0.4, cx, (gy0 + gy1) / 2, z - 1.0, "#2f5f86"));
      for (let k = -2; k <= 2; k++) P.push(box(0.16, gy1 - gy0, 0.22, cx + (k * bay) / 5, (gy0 + gy1) / 2, z - 1.3, "#244a69"));
    }
    this.open = open;
    const dam = new THREE.Mesh(mergeParts(P), vmat(0.85, 0.05));
    this.solid = dam;
    dam.castShadow = true;
    dam.receiveShadow = true;
    this.group.add(dam);
    this.lampMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    this.group.add(new THREE.Mesh(mergeParts(lamps), this.lampMat));

    // Water pouring down the spillway in each open bay.
    this.fallTex = streakTexture();
    this.fallTex.repeat.set(Math.round(bay / 1.5), 2);
    const fallMat = new THREE.MeshStandardMaterial({ map: this.fallTex, color: "#e9f6f5", emissive: "#bfe9ec", emissiveMap: this.fallTex, emissiveIntensity: 0.25, transparent: true, opacity: 0.92, roughness: 0.2, depthWrite: false, side: THREE.DoubleSide });
    const ribbon = (cx: number) => {
      const pos: number[] = [], uv: number[] = [], idx: number[] = [];
      const w = bay - 0.05;
      prof.forEach((p, k) => {
        const v = k / (prof.length - 1);
        // A little thicker over the lip so the sheet reads as falling water.
        const lift = 0.18 + 0.25 * Math.exp(-v * 10);
        for (const side of [0, 1]) {
          pos.push(cx - w / 2 + side * w, p.y + lift, p.x);
          uv.push(side, v);
        }
        if (k) {
          const a = (k - 1) * 2;
          idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, fallMat);
      m.renderOrder = 3;
      return m;
    };
    for (const cx of openBays) this.group.add(ribbon(cx));

    // Stilling basin: churning white water at the toe, fading into the sea.
    this.foamTex = foamTexture();
    this.foamTex.repeat.set(9, 2);
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(L + 8, 26),
      new THREE.MeshBasicMaterial({ map: this.foamTex, alphaMap: apronAlpha(), transparent: true, opacity: 0.95, depthWrite: false, color: "#f4fbfb" })
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.set((x0 + x1) / 2, W + 0.12, P3.x - 13);
    apron.renderOrder = 2;
    this.group.add(apron);
    this.jetTex = foamTexture(64);
    this.jetTex.repeat.set(2, 3);
    const jetMat = new THREE.MeshBasicMaterial({ map: this.jetTex, transparent: true, opacity: 0.95, depthWrite: false, color: "#ffffff" });
    for (const cx of openBays) {
      const j = new THREE.Mesh(new THREE.PlaneGeometry(bay + pierW, 7), jetMat);
      j.rotation.x = -Math.PI / 2;
      j.position.set(cx, W + 0.18, P3.x - 3.2);
      j.renderOrder = 3;
      this.group.add(j);
    }
    // Spray drifting up from the plunge.
    const puff = softTexture(64);
    for (let i = 0; i < 22; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: "#f3f8f8", transparent: true, opacity: 0, depthWrite: false }));
      s.renderOrder = 4;
      this.group.add(s);
      this.mist.push({ s, x: openBays[i % openBays.length] + rnd(-bay / 2, bay / 2), life: Math.random() });
    }
    // Calm, slightly raised water against the upstream face.
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(L, 4), new THREE.MeshBasicMaterial({ color: "#ffffff", map: this.foamTex, transparent: true, opacity: 0.18, depthWrite: false }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set((x0 + x1) / 2, W + 0.05, z + 5);
    this.group.add(pool);
  }

  update(dt: number, night: number) {
    this.foamTex.offset.y -= dt * 0.22;
    this.foamTex.offset.x += dt * 0.01;
    this.jetTex.offset.y -= dt * 1.1;
    this.fallTex.offset.y -= dt * 1.4;
    this.lampMat.color.setScalar(0.25 + night * 2.4);
    for (const m of this.mist) {
      m.life += dt * 0.12;
      if (m.life > 1) m.life -= 1;
      const L = m.life;
      m.s.position.set(m.x + Math.sin(L * 3 + m.x) * 1.5, -8.1 + 0.8 + L * 9, this.toeZ - 2 - L * 7);
      m.s.scale.setScalar(4 + L * 10);
      (m.s.material as THREE.SpriteMaterial).opacity = Math.sin(L * Math.PI) * (0.32 - night * 0.12);
    }
  }

  get status() {
    return `${this.open} of ${this.bays} spillway gates open · river level held`;
  }
}

/* ============================================================== hospital */

class Hospital {
  group = new THREE.Group();
  private glows: THREE.MeshStandardMaterial[] = [];
  private glass: THREE.MeshStandardMaterial;
  private padLights: THREE.MeshBasicMaterial;

  constructor(engine: CityEngine) {
    const { x0, x1, z0, z1 } = HOSPITAL;
    // Measure the three blocks before lifting them out of the city mesh.
    const any = () => true;
    const roofT = engine.surfaceY(-65, -142, any, 79) ?? 49.5;
    const roofM = engine.surfaceY(-52, -144, any, 79) ?? 40.5;
    const roofE = engine.surfaceY(-40, -142, any, 79) ?? 33;
    const gy = engine.surfaceY(-52, -159, ground, 10) ?? 0.2;
    const faceN = -165 + faceDistance(engine, new THREE.Vector3(-52, 8, -165), new THREE.Vector3(0, 0, 1), 30);
    const faceNT = -165 + faceDistance(engine, new THREE.Vector3(-65, 45, -165), new THREE.Vector3(0, 0, 1), 30);
    const faceST = -120 - faceDistance(engine, new THREE.Vector3(-65, 45, -120), new THREE.Vector3(0, 0, -1), 30);
    const faceWT = -90 + faceDistance(engine, new THREE.Vector3(-90, 45, -142), new THREE.Vector3(1, 0, 0), 40);
    const faceE = -20 - faceDistance(engine, new THREE.Vector3(-20, 20, -142), new THREE.Vector3(-1, 0, 0), 30);

    // Re-skin: white cladding, teal glass, grey trims.
    const parts = engine.extract([x0, 0.3, z0, x1, 70, z1], (m) => /facade|glass|white_trim/.test(m));
    const white = new THREE.MeshStandardMaterial({ color: "#f3f5f4", roughness: 0.55 });
    const panel = new THREE.MeshStandardMaterial({ color: "#dfe7ea", roughness: 0.6 });
    this.glass = new THREE.MeshStandardMaterial({ color: "#4fa7bd", roughness: 0.15, metalness: 0.35, emissive: "#d6f0ff", emissiveIntensity: 0 });
    const trim = new THREE.MeshStandardMaterial({ color: "#8fa6b0", roughness: 0.5 });
    for (const [name, geo] of parts) {
      const mat = /glass/.test(name) ? this.glass : /white_trim/.test(name) ? trim : /blue|lavender/.test(name) ? panel : white;
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
    }

    // Red crosses on the tower and the east wing, glowing at night.
    const cross = (x: number, y: number, z: number, ry: number, s: number) => {
      const g = new THREE.Group();
      const back = new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#ffffff", emissiveIntensity: 0.1 });
      const red = new THREE.MeshStandardMaterial({ color: "#d81e2a", emissive: "#ff2a2a", emissiveIntensity: 0.1 });
      this.glows.push(back, red);
      g.add(new THREE.Mesh(new THREE.BoxGeometry(s, s, 0.2), back));
      g.add(new THREE.Mesh(new THREE.BoxGeometry(s * 0.72, s * 0.24, 0.3), red));
      g.add(new THREE.Mesh(new THREE.BoxGeometry(s * 0.24, s * 0.72, 0.3), red));
      g.position.set(x, y, z);
      g.rotation.y = ry;
      this.group.add(g);
    };
    cross(-65, roofT - 4.5, faceNT - 0.25, Math.PI, 5);
    cross(-65, roofT - 4.5, faceST + 0.25, 0, 5);
    cross(faceWT - 0.25, roofT - 4.5, -142, -Math.PI / 2, 5);
    cross(faceE + 0.25, roofE - 4, -139, Math.PI / 2, 4);

    // Signs: "CIVIL HOSPITAL" on the main block and the east wing, "EMERGENCY" on the canopy.
    const signTex = canvasTexture(1024, 192, (c, w, h) => {
      c.fillStyle = "#ffffff";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#d81e2a";
      c.fillRect(40, 46, 100, 100);
      c.fillStyle = "#ffffff";
      c.fillRect(78, 60, 24, 72);
      c.fillRect(54, 84, 72, 24);
      c.fillStyle = "#0f3d63";
      c.font = "bold 104px Helvetica, Arial, sans-serif";
      c.textBaseline = "middle";
      c.fillText("CIVIL HOSPITAL", 170, 100);
    });
    const sign = (x: number, y: number, z: number, ry: number, w: number) => {
      const m = new THREE.MeshStandardMaterial({ map: signTex, color: signTex ? "#ffffff" : "#f2f2f2", emissive: "#ffffff", emissiveMap: signTex, emissiveIntensity: 0.2 });
      this.glows.push(m);
      const s = new THREE.Mesh(new THREE.BoxGeometry(w, w * 0.1875, 0.25), m);
      s.position.set(x, y, z);
      s.rotation.y = ry;
      this.group.add(s);
    };
    sign(-52, roofM - 3.2, faceN - 0.2, Math.PI, 15);
    sign(faceE + 0.2, roofE - 9, -142, Math.PI / 2, 10.5);

    // Emergency canopy on the forecourt with two ambulances standing by.
    const cy = gy + 4.4;
    const cz0 = faceN, cz1 = faceN - 6.5;
    const C: Part[] = [box(10, 0.35, cz0 - cz1, -52, cy, (cz0 + cz1) / 2, "#f3f5f4"), box(10.1, 0.6, 0.2, -52, cy - 0.1, cz1, "#d81e2a")];
    for (const sx of [-4.6, 4.6]) C.push(box(0.35, cy - gy, 0.35, -52 + sx, (cy + gy) / 2, cz1 + 0.3, "#c9d3d6"));
    // Bay markings on the forecourt.
    C.push(box(10, 0.03, 0.2, -52, gy + 0.03, cz1 - 3, "#f2c230"));
    for (const sx of [-5, 0, 5]) C.push(box(0.2, 0.03, 9, -52 + sx, gy + 0.03, cz1 + 1.5, "#ffffff"));
    this.group.add(new THREE.Mesh(mergeParts(C), vmat(0.5, 0.1)));
    const erTex = canvasTexture(512, 64, (c, w, h) => {
      c.fillStyle = "#d81e2a";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#ffffff";
      c.font = "bold 46px Helvetica, Arial, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("EMERGENCY  ·  24×7", w / 2, h / 2 + 2);
    });
    const erMat = new THREE.MeshStandardMaterial({ map: erTex, color: erTex ? "#ffffff" : "#d81e2a", emissive: "#ffffff", emissiveMap: erTex, emissiveIntensity: 0.2 });
    this.glows.push(erMat);
    const er = new THREE.Mesh(new THREE.PlaneGeometry(8, 1), erMat);
    er.position.set(-52, cy + 0.85, cz1 - 0.12);
    er.rotation.y = Math.PI;
    this.group.add(er);
    for (const sx of [-2.5, 2.5]) {
      const geo = buildVehicle("ambulance");
      const a = new THREE.Group();
      a.add(new THREE.Mesh(geo.body, new THREE.MeshStandardMaterial({ vertexColors: true, color: "#f4f4f0", roughness: 0.4, metalness: 0.25 })));
      a.add(new THREE.Mesh(geo.lights, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));
      a.position.set(-52 + sx, gy, cz1 + 1.8);
      a.rotation.y = Math.PI;
      this.group.add(a);
    }

    // Rooftop helipad on the tower.
    const H: Part[] = [
      cyl(4.6, 4.6, 0.3, 0, 0.15, 0, "#3b4046", 32),
      tint(new THREE.RingGeometry(3.3, 3.7, 32).rotateX(-Math.PI / 2).translate(0, 0.31, 0), "#ffffff"),
      box(0.5, 0.04, 2.8, -0.75, 0.32, 0, "#d81e2a"),
      box(0.5, 0.04, 2.8, 0.75, 0.32, 0, "#d81e2a"),
      box(1.5, 0.04, 0.5, 0, 0.32, 0, "#d81e2a"),
    ];
    const pad = new THREE.Mesh(mergeParts(H), vmat(0.8, 0));
    pad.position.set(-65.2, roofT, -142);
    this.group.add(pad);
    const L: Part[] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      L.push(box(0.22, 0.18, 0.22, Math.cos(a) * 4.75, 0.35, Math.sin(a) * 4.75, i % 3 ? "#5cff8a" : "#ffd45c"));
    }
    this.padLights = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    const lights = new THREE.Mesh(mergeParts(L), this.padLights);
    lights.position.copy(pad.position);
    this.group.add(lights);
  }

  update(t: number, night: number) {
    for (const m of this.glows) m.emissiveIntensity = 0.12 + night * 1.1;
    this.glass.emissiveIntensity = night * 0.5;
    this.padLights.color.setScalar(night > 0.3 ? (Math.sin(t * 3) > 0 ? 2.5 : 0.8) : 0.5);
  }
}

/* ================================================================= hotel */

/* --- Billboard artwork: original designs, drawn on canvas. --- */


const F_COND = "'Anton', 'Bebas Neue', Impact, 'Arial Narrow', sans-serif";
const F_BEBAS = "'Bebas Neue', 'Anton', Impact, sans-serif";
const F_SCRIPT = "'Great Vibes', 'Snell Roundhand', 'Brush Script MT', cursive";
const F_SERIF = "'Playfair Display', Georgia, serif";
const F_SANS = "Inter, Helvetica, Arial, sans-serif";

/** Paper strip with torn top and bottom edges, filled with fake newsprint and a headline. */
function tornPaper(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rot: number, headline: string, sub: string) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  const jag = (y0: number, dir: number) => {
    const pts: [number, number][] = [];
    for (let k = 0; k <= 40; k++) pts.push([(k / 40) * w, y0 + dir * Math.random() * 10]);
    return pts;
  };
  const top = jag(0, -1), bot = jag(h, 1).reverse();
  c.beginPath();
  [...top, ...bot].forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
  c.closePath();
  c.shadowColor = "rgba(0,0,0,0.55)";
  c.shadowBlur = 18;
  c.fillStyle = "#e8e3d6";
  c.fill();
  c.shadowBlur = 0;
  c.clip();
  c.fillStyle = "#b9b2a3";
  for (let r = 0; r < h / 9; r++) for (let k = 0; k < 3; k++) c.fillRect(10 + (k * w) / 3, 6 + r * 9, w / 3 - 18, 3);
  c.fillStyle = "#e8e3d6";
  c.fillRect(6, h * 0.18, w - 12, h * 0.62);
  c.fillStyle = "#151515";
  c.font = `${Math.round(h * 0.3)}px ${F_COND}`;
  c.fillText(headline, 14, h * 0.48);
  c.font = `600 ${Math.round(h * 0.13)}px ${F_SANS}`;
  c.fillText(sub, 16, h * 0.7);
  c.restore();
}

/** A batter in back view: kit, name and number on the shirt, bat held at the side. */
function batterBack(c: CanvasRenderingContext2D, cx: number, base: number, s: number, kit: string, name: string, num: string, mono = false) {
  const skin = mono ? "#8a8a8a" : "#a8714f";
  const dark = mono ? "#2a2a2a" : "#151a2c";
  c.save();
  // Legs.
  c.fillStyle = mono ? "#555" : "#1d3f9a";
  c.fillRect(cx - 62 * s, base - 300 * s, 54 * s, 300 * s);
  c.fillRect(cx + 8 * s, base - 300 * s, 54 * s, 300 * s);
  c.fillStyle = mono ? "#ddd" : "#f4f4f4";
  c.fillRect(cx - 66 * s, base - 30 * s, 60 * s, 30 * s);
  c.fillRect(cx + 6 * s, base - 30 * s, 60 * s, 30 * s);
  // Torso (jersey) with shading.
  const g = c.createLinearGradient(cx - 120 * s, 0, cx + 120 * s, 0);
  g.addColorStop(0, mono ? "#3a3a3a" : "#123a8a");
  g.addColorStop(0.45, kit);
  g.addColorStop(1, mono ? "#2b2b2b" : "#0f2f73");
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(cx - 118 * s, base - 590 * s);
  c.quadraticCurveTo(cx, base - 625 * s, cx + 118 * s, base - 590 * s);
  c.lineTo(cx + 92 * s, base - 300 * s);
  c.lineTo(cx - 92 * s, base - 300 * s);
  c.closePath();
  c.fill();
  // Arms.
  c.fillStyle = kit;
  c.fillRect(cx - 150 * s, base - 585 * s, 40 * s, 120 * s);
  c.fillRect(cx + 110 * s, base - 585 * s, 40 * s, 120 * s);
  c.fillStyle = skin;
  c.fillRect(cx - 146 * s, base - 470 * s, 32 * s, 150 * s);
  c.fillRect(cx + 114 * s, base - 470 * s, 32 * s, 150 * s);
  // Orange shoulder piping.
  if (!mono) {
    c.strokeStyle = "#f07a2a";
    c.lineWidth = 8 * s;
    c.beginPath();
    c.moveTo(cx - 116 * s, base - 586 * s);
    c.quadraticCurveTo(cx, base - 620 * s, cx + 116 * s, base - 586 * s);
    c.stroke();
  }
  // Head (back of the head) and helmet in one hand.
  c.fillStyle = skin;
  c.fillRect(cx - 24 * s, base - 650 * s, 48 * s, 40 * s);
  c.fillStyle = dark;
  c.beginPath();
  c.ellipse(cx, base - 690 * s, 50 * s, 58 * s, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = mono ? "#444" : "#1d3f9a";
  c.beginPath();
  c.arc(cx - 132 * s, base - 300 * s, 34 * s, 0, Math.PI * 2);
  c.fill();
  // Bat in the right hand.
  c.save();
  c.translate(cx + 132 * s, base - 320 * s);
  c.rotate(0.12);
  c.fillStyle = mono ? "#cfcfcf" : "#efe1bf";
  c.fillRect(-14 * s, 0, 28 * s, 250 * s);
  c.fillStyle = "#222";
  c.fillRect(-8 * s, -80 * s, 16 * s, 82 * s);
  c.restore();
  // Name and number.
  c.fillStyle = mono ? "#e6e6e6" : "#ffffff";
  c.textAlign = "center";
  c.font = `${Math.round(46 * s)}px ${F_COND}`;
  c.fillText(name, cx, base - 520 * s);
  c.font = `${Math.round(150 * s)}px ${F_COND}`;
  c.fillText(num, cx, base - 360 * s);
  c.restore();
}

function adSport(c: CanvasRenderingContext2D, w: number, h: number) {
  // Red-black backdrop with light rays from the top.
  const bg = c.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#c3141d");
  bg.addColorStop(0.55, "#5a080c");
  bg.addColorStop(1, "#12090a");
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);
  c.save();
  c.translate(w / 2, -80);
  for (let k = 0; k < 18; k++) {
    c.rotate(Math.PI / 18);
    c.fillStyle = k % 2 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.06)";
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(-60, h * 1.4);
    c.lineTo(60, h * 1.4);
    c.closePath();
    c.fill();
  }
  c.restore();
  // Grey team-mates in the background.
  c.globalAlpha = 0.55;
  batterBack(c, 130, 900, 0.62, "#555555", "", "", true);
  batterBack(c, w - 130, 1060, 0.62, "#555555", "", "", true);
  c.globalAlpha = 1;
  // Headlines on torn newsprint.
  tornPaper(c, -20, 640, 420, 150, -0.06, "VEER RULES", "ANOTHER RECORD · ANOTHER MILESTONE");
  tornPaper(c, w - 380, 860, 420, 150, 0.05, "MASTERCLASS", "A LEGEND IN THE MAKING");
  // Big title.
  c.textAlign = "center";
  c.fillStyle = "#f6f1e6";
  c.font = `600 54px ${F_SANS}`;
  c.fillText("A R J U N", w / 2, 150);
  c.font = `330px ${F_COND}`;
  c.fillText("VEER", w / 2, 470);
  c.save();
  c.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 1600; i++) {
    c.globalAlpha = Math.random() * 0.7;
    c.fillRect(Math.random() * w, 160 + Math.random() * 330, 1 + Math.random() * 6, 1 + Math.random() * 3);
  }
  c.restore();
  // Hero: the captain from behind, facing a floodlit stadium.
  const glow = c.createRadialGradient(w / 2, h - 360, 40, w / 2, h - 360, 620);
  glow.addColorStop(0, "rgba(255,120,90,0.75)");
  glow.addColorStop(0.4, "rgba(220,40,40,0.35)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = glow;
  c.fillRect(0, h - 1000, w, 1000);
  for (let k = 0; k < 9; k++) {
    const fx = 60 + k * 80, fy = h - 560 + Math.sin(k) * 30;
    const fl = c.createRadialGradient(fx, fy, 0, fx, fy, 50);
    fl.addColorStop(0, "rgba(255,240,220,0.9)");
    fl.addColorStop(1, "rgba(255,240,220,0)");
    c.fillStyle = fl;
    c.fillRect(fx - 50, fy - 50, 100, 100);
  }
  batterBack(c, w / 2, h - 230, 1.25, "#2a63d6", "VEER", "27");
  c.fillStyle = "#f6f1e6";
  c.textAlign = "left";
  c.font = `500 30px ${F_SANS}`;
  ["PASSION", "POWER", "PERFECTION"].forEach((t, i) => c.fillText(t, 40, h - 150 + i * 36));
  c.textAlign = "right";
  ["ONE CAPTAIN", "COUNTLESS NIGHTS", "MILLIONS OF HEARTS"].forEach((t, i) => c.fillText(t, w - 40, h - 150 + i * 36));
  c.textAlign = "center";
  c.font = `64px ${F_COND}`;
  c.fillText("STRYD", w / 2, h - 30);
}

export function adGym(c: CanvasRenderingContext2D, w: number, h: number) {
  // Moody black-and-white: a single lamp on a bare wall.
  c.fillStyle = "#151515";
  c.fillRect(0, 0, w, h);
  const lamp = c.createRadialGradient(w * 0.62, h * 0.3, 20, w * 0.62, h * 0.3, h * 0.6);
  lamp.addColorStop(0, "#8a8a8a");
  lamp.addColorStop(0.45, "#3d3d3d");
  lamp.addColorStop(1, "#101010");
  c.fillStyle = lamp;
  c.fillRect(0, 0, w, h);
  // Soft shadow cast on the wall.
  const sh = c.createRadialGradient(w * 0.18, h * 0.3, 10, w * 0.18, h * 0.3, 260);
  sh.addColorStop(0, "rgba(0,0,0,0.7)");
  sh.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = sh;
  c.fillRect(0, 0, w, h * 0.6);
  const cx = w * 0.58, top = h * 0.36;
  const sx = 1.05;
  // Back: broad shoulders tapering to the waist.
  const body = c.createLinearGradient(cx - 260, 0, cx + 260, 0);
  body.addColorStop(0, "#2b2b2b");
  body.addColorStop(0.35, "#9a9a9a");
  body.addColorStop(0.55, "#c9c9c9");
  body.addColorStop(1, "#3a3a3a");
  c.fillStyle = body;
  c.beginPath();
  c.moveTo(cx - 70 * sx, top - 40);
  c.bezierCurveTo(cx - 200 * sx, top - 10, cx - 250 * sx, top + 40, cx - 245 * sx, top + 120);
  c.bezierCurveTo(cx - 200 * sx, top + 330, cx - 150 * sx, top + 520, cx - 135 * sx, top + 640);
  c.lineTo(cx + 135 * sx, top + 640);
  c.bezierCurveTo(cx + 150 * sx, top + 520, cx + 200 * sx, top + 330, cx + 245 * sx, top + 120);
  c.bezierCurveTo(cx + 250 * sx, top + 40, cx + 200 * sx, top - 10, cx + 70 * sx, top - 40);
  c.closePath();
  c.fill();
  // Muscle shading: traps, spine, shoulder blades, lats.
  const shade = (path: () => void, a: number) => {
    c.fillStyle = `rgba(0,0,0,${a})`;
    c.beginPath();
    path();
    c.fill();
  };
  shade(() => c.ellipse(cx, top + 330, 9, 300, 0, 0, Math.PI * 2), 0.45);
  shade(() => c.ellipse(cx - 105, top + 170, 70, 110, 0.35, 0, Math.PI * 2), 0.18);
  shade(() => c.ellipse(cx + 105, top + 170, 70, 110, -0.35, 0, Math.PI * 2), 0.12);
  shade(() => c.ellipse(cx - 150, top + 360, 50, 190, 0.18, 0, Math.PI * 2), 0.22);
  shade(() => c.ellipse(cx + 150, top + 360, 50, 190, -0.18, 0, Math.PI * 2), 0.16);
  c.fillStyle = "rgba(255,255,255,0.18)";
  c.beginPath();
  c.ellipse(cx + 190, top + 60, 60, 45, -0.3, 0, Math.PI * 2);
  c.ellipse(cx - 190, top + 60, 60, 45, 0.3, 0, Math.PI * 2);
  c.fill();
  // Arms hanging, head with tousled hair.
  const arm = (dir: number) => {
    const g = c.createLinearGradient(cx + dir * 230, 0, cx + dir * 300, 0);
    g.addColorStop(0, dir > 0 ? "#b5b5b5" : "#4a4a4a");
    g.addColorStop(1, dir > 0 ? "#3d3d3d" : "#222");
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(cx + dir * 215, top + 40);
    c.bezierCurveTo(cx + dir * 320, top + 120, cx + dir * 300, top + 420, cx + dir * 290, top + 640);
    c.lineTo(cx + dir * 245, top + 650);
    c.bezierCurveTo(cx + dir * 245, top + 420, cx + dir * 225, top + 220, cx + dir * 185, top + 150);
    c.closePath();
    c.fill();
  };
  arm(-1);
  arm(1);
  c.fillStyle = "#7d7d7d";
  c.fillRect(cx - 45, top - 110, 90, 90);
  c.fillStyle = "#111";
  c.beginPath();
  c.ellipse(cx, top - 150, 86, 92, 0, 0, Math.PI * 2);
  c.fill();
  // Sweatpants.
  const pants = c.createLinearGradient(cx - 200, 0, cx + 200, 0);
  pants.addColorStop(0, "#3c3c3c");
  pants.addColorStop(0.5, "#9d9d9d");
  pants.addColorStop(1, "#444");
  c.fillStyle = pants;
  c.fillRect(cx - 150, top + 630, 300, h - top - 630);
  c.fillStyle = "#c2c2c2";
  c.fillRect(cx - 150, top + 630, 300, 34);
  c.strokeStyle = "rgba(0,0,0,0.35)";
  c.lineWidth = 3;
  for (let k = 0; k < 7; k++) {
    c.beginPath();
    c.moveTo(cx - 140 + k * 45, top + 680);
    c.quadraticCurveTo(cx - 120 + k * 45, top + 800, cx - 140 + k * 45 + (k % 2 ? 20 : -20), h);
    c.stroke();
  }
  // Type.
  c.fillStyle = "#f2f2f2";
  c.textAlign = "left";
  c.font = `250px ${F_BEBAS}`;
  c.fillText("EARN", 40, 300);
  c.fillText("IT.", 40, 520);
  c.font = `600 34px ${F_SANS}`;
  c.fillStyle = "#cfcfcf";
  c.fillText("no shortcuts. just reps.", 46, 590);
  c.fillStyle = "rgba(0,0,0,0.6)";
  c.fillRect(0, h - 230, w, 230);
  c.fillStyle = "#ffffff";
  c.textAlign = "center";
  c.font = `110px ${F_BEBAS}`;
  c.fillText("IRON HOUR", w / 2, h - 110);
  c.font = `500 30px ${F_SANS}`;
  c.fillText("STRENGTH CLUB  ·  5 AM – 11 PM  ·  HARBOUR GRAND L1", w / 2, h - 55);
}

export function adLatte(c: CanvasRenderingContext2D, w: number, h: number) {
  const bg = c.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#9b2b2c");
  bg.addColorStop(1, "#5e1416");
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);
  c.fillStyle = "#f6e6d7";
  c.fillRect(70, 0, 230, h);
  // Title.
  c.fillStyle = "#f8dfcf";
  c.textAlign = "center";
  c.font = `250px ${F_BEBAS}`;
  c.fillText("BLUEBERRY", w / 2 + 40, 300);
  c.font = `330px ${F_BEBAS}`;
  c.fillText("LATTE", w / 2 + 40, 600);
  c.font = `76px ${F_SCRIPT}`;
  c.fillText("Smooth. Fruity. Refreshing.", w / 2 + 40, 700);
  c.fillRect(w / 2 - 80, 730, 240, 3);
  // The cup.
  const cx = w * 0.44, top = 860, cw = 330, ch = 640;
  const cup = c.createLinearGradient(cx - cw / 2, 0, cx + cw / 2, 0);
  cup.addColorStop(0, "#b8606a");
  cup.addColorStop(0.35, "#e3a2a4");
  cup.addColorStop(0.7, "#c97d86");
  cup.addColorStop(1, "#8f4652");
  c.fillStyle = cup;
  c.beginPath();
  c.moveTo(cx - cw / 2, top);
  c.lineTo(cx + cw / 2, top);
  c.lineTo(cx + cw / 2 - 45, top + ch);
  c.quadraticCurveTo(cx, top + ch + 24, cx - cw / 2 + 45, top + ch);
  c.closePath();
  c.fill();
  // Marbled swirl inside.
  c.strokeStyle = "rgba(120,40,70,0.45)";
  c.lineWidth = 16;
  for (let k = 0; k < 6; k++) {
    c.beginPath();
    c.moveTo(cx - cw / 2 + 30, top + 120 + k * 80);
    c.bezierCurveTo(cx - 40, top + 60 + k * 90, cx + 40, top + 200 + k * 70, cx + cw / 2 - 40, top + 100 + k * 85);
    c.stroke();
  }
  c.fillStyle = "rgba(255,255,255,0.35)";
  c.fillRect(cx - cw / 2 + 24, top + 30, 22, ch - 80);
  // Rim and lid line.
  c.fillStyle = "rgba(255,255,255,0.75)";
  c.fillRect(cx - cw / 2 - 10, top - 14, cw + 20, 20);
  // Ice cubes and blueberries on top.
  const berry = (x: number, y: number, r: number) => {
    const g = c.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    g.addColorStop(0, "#7f8fc9");
    g.addColorStop(0.4, "#2f3a73");
    g.addColorStop(1, "#141a38");
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#0d1022";
    c.beginPath();
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      c.lineTo(x + Math.cos(a) * r * 0.25, y - r * 0.55 + Math.sin(a) * r * 0.25);
    }
    c.fill();
  };
  for (const [ix, iy, s] of [[cx - 90, top - 50, 80], [cx + 20, top - 80, 95], [cx + 110, top - 40, 75]] as [number, number, number][]) {
    c.fillStyle = "rgba(235,245,255,0.55)";
    c.beginPath();
    c.roundRect(ix - s / 2, iy - s / 2, s, s, 14);
    c.fill();
    c.strokeStyle = "rgba(255,255,255,0.9)";
    c.lineWidth = 3;
    c.stroke();
  }
  berry(cx - 40, top - 60, 34);
  berry(cx + 70, top - 95, 30);
  berry(cx + 20, top - 20, 28);
  berry(cx - cw / 2 - 40, top + 380, 48);
  berry(cx + cw / 2 + 50, top + 560, 52);
  berry(110, h - 330, 40);
  // Splash droplets.
  for (let k = 0; k < 26; k++) {
    const a = rnd(-Math.PI, 0), r = rnd(cw * 0.55, cw * 0.95);
    const x = cx + Math.cos(a) * r, y = top + 80 + Math.sin(a) * r * 0.5;
    const g = c.createRadialGradient(x - 3, y - 3, 1, x, y, 12);
    g.addColorStop(0, "#ffe1e3");
    g.addColorStop(1, "rgba(200,110,120,0.9)");
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(x, y, rnd(5, 12), rnd(7, 15), a, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = "#fff";
  c.font = `64px ${F_SCRIPT}`;
  c.fillText("VARWIX", cx, top + ch - 80);
  // Info block.
  c.fillStyle = "#ffffff";
  c.textAlign = "center";
  c.font = `700 58px ${F_SANS}`;
  c.fillText("OPENING HOURS", w * 0.62, h - 250);
  c.fillStyle = "#f6b9a8";
  c.font = `500 52px ${F_SANS}`;
  c.fillText("MON – SAT  ·  9AM – 9PM", w * 0.62, h - 185);
  c.strokeStyle = "#f6b9a8";
  c.lineWidth = 4;
  c.beginPath();
  c.roundRect(w * 0.62 - 170, h - 140, 340, 80, 40);
  c.stroke();
  c.font = `500 44px ${F_SANS}`;
  c.fillText("ORDER NOW", w * 0.62, h - 86);
}

export function adBeauty(c: CanvasRenderingContext2D, w: number, h: number) {
  const g = c.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, "#f9c7d2");
  g.addColorStop(1, "#f3a6b8");
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  c.fillStyle = "#1c1c1c";
  c.textAlign = "center";
  c.font = `italic 900 96px ${F_SERIF}`;
  c.fillText("BLUSH", w / 2, 170);
  c.font = "600 44px Georgia, serif";
  c.fillText("& CO.", w / 2, 230);
  c.font = "italic 54px Georgia, serif";
  c.fillStyle = "#b0124a";
  c.fillText("glow, darling", w / 2, 330);
  // Bottles, a jar and a lipstick.
  const bottle = (x: number, y: number, bw: number, bh: number, col: string, cap: string) => {
    c.fillStyle = col;
    c.beginPath();
    c.roundRect(x, y, bw, bh, 18);
    c.fill();
    c.fillStyle = cap;
    c.fillRect(x + bw * 0.3, y - 50, bw * 0.4, 52);
    c.fillStyle = "rgba(255,255,255,0.85)";
    c.fillRect(x + 14, y + bh * 0.35, bw - 28, bh * 0.3);
  };
  bottle(60, 620, 120, 300, "#e43b6b", "#f7f2f2");
  bottle(200, 560, 110, 360, "#fbdde4", "#c9c2c2");
  bottle(330, 650, 120, 270, "#f6a28b", "#ffffff");
  c.fillStyle = "#f7b6c4";
  c.beginPath();
  c.roundRect(90, 950, 180, 110, 26);
  c.fill();
  c.fillStyle = "#ffffff";
  c.fillRect(90, 930, 180, 40);
  c.fillStyle = "#151515";
  c.fillRect(330, 940, 50, 120);
  c.fillStyle = "#e43b6b";
  c.beginPath();
  c.roundRect(336, 880, 38, 70, 14);
  c.fill();
  // Baby's-breath sprays.
  for (let i = 0; i < 140; i++) {
    c.fillStyle = i % 4 ? "#ffffff" : "#fff3d6";
    c.beginPath();
    c.arc(400 + Math.random() * 100, 400 + Math.random() * 180, 3 + Math.random() * 4, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = "#1c1c1c";
  c.font = "600 30px Helvetica, Arial, sans-serif";
  c.fillText("THE NEW SKINCARE EDIT", w / 2, h - 90);
  c.font = "26px Helvetica, Arial, sans-serif";
  c.fillText("good skin · good mood · good day", w / 2, h - 46);
}

export function adFashion(c: CanvasRenderingContext2D, w: number, h: number) {
  c.fillStyle = "#efe6d8";
  c.fillRect(0, 0, w, h);
  c.fillStyle = "#e2d3bb";
  c.fillRect(0, 0, w * 0.36, h);
  // A model in a long camel coat.
  const cx = w * 0.18;
  c.fillStyle = "#1d1a18";
  c.fillRect(cx - 22, h - 70, 16, 70);
  c.fillRect(cx + 6, h - 70, 16, 70);
  c.fillStyle = "#b9895a";
  c.beginPath();
  c.moveTo(cx - 40, 92);
  c.lineTo(cx + 40, 92);
  c.lineTo(cx + 68, h - 62);
  c.lineTo(cx - 68, h - 62);
  c.closePath();
  c.fill();
  c.strokeStyle = "#8c6339";
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(cx, 100);
  c.lineTo(cx + 6, h - 64);
  c.stroke();
  c.fillStyle = "#d4a27d";
  c.beginPath();
  c.ellipse(cx, 62, 22, 28, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#1d1a18";
  c.beginPath();
  c.arc(cx, 52, 24, Math.PI, 0);
  c.fill();
  c.beginPath();
  c.arc(cx + 4, 30, 12, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#1d1a18";
  c.textAlign = "left";
  c.font = "500 96px 'Didot', 'Bodoni 72', Georgia, serif";
  c.fillText("ATELIER NOOR", w * 0.41, 150);
  c.fillStyle = "#a8834f";
  c.fillRect(w * 0.41, 180, 420, 3);
  c.fillStyle = "#3a332c";
  c.font = "600 34px Helvetica, Arial, sans-serif";
  c.fillText("T H E   W I N T E R   E D I T   ’ 2 6", w * 0.41, 240);
  c.font = "28px Helvetica, Arial, sans-serif";
  c.fillText("Harbour Grand Arcade · Level 2", w * 0.41, 290);
}

export function adCafe(c: CanvasRenderingContext2D, w: number, h: number) {
  c.fillStyle = "#26282b";
  c.fillRect(0, 0, w, h);
  // Rattan pendant lamps with glowing globes.
  for (const [x, r] of [[110, 120], [280, 90]] as [number, number][]) {
    c.fillStyle = "#b08a5a";
    c.beginPath();
    c.arc(x, 0, r, 0, Math.PI);
    c.fill();
    c.strokeStyle = "#7d5e38";
    c.lineWidth = 2;
    for (let a = 0.1; a < Math.PI; a += 0.12) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x + Math.cos(a) * r, Math.sin(a) * r);
      c.stroke();
    }
    const gl = c.createRadialGradient(x, r * 0.85, 4, x, r * 0.85, r * 0.7);
    gl.addColorStop(0, "#fffdf2");
    gl.addColorStop(0.4, "#fff2c8");
    gl.addColorStop(1, "rgba(255,230,160,0)");
    c.fillStyle = gl;
    c.beginPath();
    c.arc(x, r * 0.85, r * 0.7, 0, Math.PI * 2);
    c.fill();
  }
  c.save();
  c.shadowColor = "#ffcf6b";
  c.shadowBlur = 30;
  c.fillStyle = "#ffe2a0";
  c.font = "italic 700 132px Georgia, serif";
  c.textAlign = "center";
  c.fillText("VARWIX", w * 0.66, h * 0.55);
  c.font = "600 52px Helvetica, Arial, sans-serif";
  c.fillText("C O M M U N E", w * 0.66, h * 0.72);
  c.restore();
  c.fillStyle = "#ece6dc";
  c.fillRect(w * 0.42, h * 0.86, w * 0.5, 14);
  c.fillStyle = "#c9bca8";
  c.font = "26px Helvetica, Arial, sans-serif";
  c.textAlign = "center";
  c.fillText("coffee · small plates · late nights", w * 0.66, h * 0.96);
}

export function adFood(c: CanvasRenderingContext2D, w: number, h: number) {
  c.fillStyle = "#b9876a";
  c.fillRect(0, 0, w, h);
  const plate = (x: number, y: number, r: number) => {
    c.fillStyle = "#151515";
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  };
  plate(230, 270, 190);
  plate(560, 330, 160);
  // Momos: pleated dumplings.
  for (const [x, y] of [[170, 210], [270, 200], [220, 300], [320, 300], [150, 330], [260, 390]]) {
    c.fillStyle = "#f3e7cf";
    c.beginPath();
    c.ellipse(x, y, 52, 40, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "#d9c7a5";
    c.lineWidth = 3;
    for (let k = -2; k <= 2; k++) {
      c.beginPath();
      c.moveTo(x + k * 9, y - 34);
      c.quadraticCurveTo(x + k * 12, y - 8, x + k * 6, y + 4);
      c.stroke();
    }
  }
  c.fillStyle = "#d6311f";
  c.beginPath();
  c.arc(360, 160, 38, 0, Math.PI * 2);
  c.fill();
  // Noodles with peppers.
  for (let i = 0; i < 70; i++) {
    c.strokeStyle = i % 3 ? "#e7b24c" : "#d98b2f";
    c.lineWidth = 4;
    c.beginPath();
    const x = 470 + Math.random() * 180, y = 230 + Math.random() * 200;
    c.moveTo(x, y);
    c.bezierCurveTo(x + 40, y - 30, x - 30, y + 40, x + 30, y + 20);
    c.stroke();
  }
  for (let i = 0; i < 30; i++) {
    c.fillStyle = ["#e53b2c", "#f2c230", "#3d9b4a"][i % 3];
    c.fillRect(470 + Math.random() * 180, 230 + Math.random() * 200, 14, 8);
  }
  c.fillStyle = "#fff6ea";
  c.textAlign = "left";
  c.font = "900 92px Impact, 'Arial Black', sans-serif";
  c.fillText("MOMO", 730, 190);
  c.fillText("STATION", 730, 280);
  c.font = "600 32px Helvetica, Arial, sans-serif";
  c.fillText("steamed · fried · tandoori", 732, 340);
  c.fillStyle = "#ffd36b";
  c.fillText("open till 2 am", 732, 390);
}

function adHotel(c: CanvasRenderingContext2D, w: number, h: number) {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#0e1a2b");
  g.addColorStop(1, "#1f3550");
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  c.strokeStyle = "#c9a45c";
  c.lineWidth = 6;
  c.strokeRect(30, 30, w - 60, h - 60);
  c.fillStyle = "#e7c98a";
  c.textAlign = "center";
  c.font = "500 40px Georgia, serif";
  c.fillText("★ ★ ★ ★ ★", w / 2, 160);
  c.font = `600 74px ${F_SERIF}`;
  c.fillText("THE", w / 2, 300);
  c.fillText("HARBOUR", w / 2, 390);
  c.fillText("GRAND", w / 2, 480);
  c.fillRect(w / 2 - 120, 530, 240, 3);
  c.fillStyle = "#f1ece2";
  c.font = "34px Helvetica, Arial, sans-serif";
  ["Sky Bar · Level 9", "Spa & Pool", "Sea-view Suites", "Fine Dining"].forEach((s, i) => c.fillText(s, w / 2, 660 + i * 80));
  c.fillStyle = "#e7c98a";
  c.font = "italic 40px Georgia, serif";
  c.fillText("stay where the city meets the sea", w / 2, h - 120);
}

type AdDraw = (c: CanvasRenderingContext2D, w: number, h: number) => void;

class HotelAds {
  group = new THREE.Group();
  private screens: { mat: THREE.MeshStandardMaterial; ads: (THREE.Texture | null)[]; i: number; phase: number }[] = [];
  private lit: THREE.MeshStandardMaterial[] = [];
  private t = 0;

  constructor(engine: CityEngine) {
    const { x0, x1, z0, z1 } = HOTEL;
    const cz = (z0 + z1) / 2;
    const roof = engine.surfaceY((x0 + x1) / 2, cz, () => true, 79) ?? 25.5;
    const faceW = 20 + faceDistance(engine, new THREE.Vector3(20, 12, cz), new THREE.Vector3(1, 0, 0), 30);
    const gy = engine.surfaceY(31.5, cz, ground, 10) ?? 0.2;
    const tex = (w: number, h: number, d: AdDraw) => canvasTexture(w, h, d);
    const mat = (t: THREE.Texture | null, fallback: string) => {
      const m = new THREE.MeshStandardMaterial({ map: t, color: t ? "#ffffff" : fallback, emissive: "#ffffff", emissiveMap: t, emissiveIntensity: t ? 0.3 : 0, roughness: 0.5 });
      this.lit.push(m);
      return m;
    };
    const steel = vmat(0.5, 0.5);
    const fashion = tex(1024, 330, adFashion);
    const cafe = tex(1024, 480, adCafe);
    const cafeWide = tex(1024, 330, adCafe);
    const food = tex(1024, 480, adFood);
    const sport = tex(768, 1920, adSport);
    const gym = tex(768, 1920, adGym);
    const latte = tex(768, 1920, adLatte);
    const beauty = tex(512, 1280, adBeauty);
    const hotel = tex(512, 1280, adHotel);

    // Rooftop billboard: fashion facing the street, the café facing the sea.
    const bx = (x0 + x1) / 2, bw = 21, bh = bw * (330 / 1024), by = roof + 2.2 + bh / 2;
    const S: Part[] = [];
    for (let k = -2; k <= 2; k++) {
      S.push(box(0.35, by + bh / 2 - roof, 0.35, bx, (by + bh / 2 + roof) / 2, cz + (k * bw) / 4.4, "#3a3f45"));
      const brace = new THREE.BoxGeometry(0.2, 4, 0.2);
      brace.rotateZ(0.6);
      S.push(tint(at(brace, bx + 1.2, roof + 1.8, cz + (k * bw) / 4.4), "#3a3f45"));
    }
    S.push(box(0.5, bh + 0.6, bw + 0.6, bx, by, cz, "#22262b"), box(1.6, 0.12, bw, bx - 1.0, by - bh / 2 - 0.4, cz, "#3a3f45"));
    for (let k = 0; k < 7; k++) S.push(box(0.6, 0.25, 0.3, bx - 1.4, by - bh / 2 - 0.25, cz + (k - 3) * 3, "#ffe8b8"));
    this.group.add(new THREE.Mesh(mergeParts(S), steel));
    const front = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), mat(fashion, "#e2d3bb"));
    front.position.set(bx - 0.27, by, cz);
    front.rotation.y = -Math.PI / 2;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), mat(cafeWide, "#26282b"));
    back.position.set(bx + 0.27, by, cz);
    back.rotation.y = Math.PI / 2;
    this.group.add(front, back);

    // Two tall LED screens on the street facade, cycling through the campaigns.
    for (const [sz, offset] of [[z0 + 6.5, 0], [z1 - 6.5, 1]] as [number, number][]) {
      const ads = offset ? [gym, beauty, hotel] : [sport, latte, beauty];
      const m = mat(ads[offset], "#13285a");
      const sw = 5.2, sh = sw * 2.5;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.4, sh + 0.5, sw + 0.5), new THREE.MeshStandardMaterial({ color: "#1a1d21", roughness: 0.4, metalness: 0.5 }));
      frame.position.set(faceW - 0.25, 5.5 + sh / 2, sz);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), m);
      screen.position.set(faceW - 0.47, 5.5 + sh / 2, sz);
      screen.rotation.y = -Math.PI / 2;
      this.group.add(frame, screen);
      this.screens.push({ mat: m, ads, i: offset, phase: offset * 4.5 });
    }

    // "HOTEL" blade sign on the north-west corner.
    const blade = tex(128, 640, (c, w, h) => {
      c.fillStyle = "#121a26";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#ffd98a";
      c.textAlign = "center";
      c.font = "700 104px Georgia, serif";
      "HOTEL".split("").forEach((ch, i) => c.fillText(ch, w / 2, 112 + i * 118));
    });
    const bm = mat(blade, "#121a26");
    const bl = new THREE.Mesh(new THREE.BoxGeometry(1.6, 8, 0.35), [bm, bm, bm, bm, bm, bm]);
    bl.position.set(faceW - 0.9, roof - 6.5, z1 - 0.8);
    this.group.add(bl);

    // Entrance: canopy with the hotel's name, a red carpet, potted bay trees and flags.
    const ey = gy + 4.2;
    const E: Part[] = [box(3.6, 0.3, 8.5, faceW - 1.8, ey, cz, "#1a1d21"), box(0.12, 0.8, 8.5, faceW - 3.6, ey - 0.15, cz, "#c9a45c")];
    for (const sz of [-3.9, 3.9]) E.push(box(0.16, ey - gy, 0.16, faceW - 3.4, (ey + gy) / 2, cz + sz, "#c9a45c"));
    E.push(box(3.4, 0.03, 2.2, faceW - 1.7, gy + 0.03, cz, "#a3171f"));
    for (const sz of [-1.9, 1.9]) {
      E.push(cyl(0.35, 0.28, 0.7, faceW - 3.0, gy + 0.35, cz + sz, "#2e2e30"));
      E.push(tint(at(new THREE.SphereGeometry(0.55, 10, 8), faceW - 3.0, gy + 1.3, cz + sz), "#3d6e3a"));
    }
    const flags = ["#c9a45c", "#ffffff", "#0e1a2b"];
    flags.forEach((f, i) => {
      const fz = cz - 11 + i * 2.2;
      E.push(box(0.1, 7, 0.1, faceW - 2.8, gy + 3.5, fz, "#d9dde0"), box(0.05, 1.1, 1.6, faceW - 2.8, gy + 6.3, fz + 0.85, f));
    });
    this.group.add(new THREE.Mesh(mergeParts(E), vmat(0.5, 0.3)));
    const name = tex(1024, 128, (c, w, h) => {
      c.fillStyle = "#1a1d21";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#e7c98a";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = "600 70px Georgia, serif";
      c.fillText("THE HARBOUR GRAND", w / 2, h / 2 + 4);
    });
    const nm = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 1.05), mat(name, "#1a1d21"));
    nm.position.set(faceW - 3.68, ey + 0.05, cz);
    nm.rotation.y = -Math.PI / 2;
    this.group.add(nm);

    // A unipole billboard up the street: food one side, the café the other.
    const ux = 32.5, uz = z1 + 6;
    const uy = engine.surfaceY(ux, uz, ground, 10) ?? 0.2;
    const U: Part[] = [cyl(0.45, 0.6, 9.5, ux, uy + 4.75, uz, "#4a5058", 12), box(10.6, 5.2, 0.5, ux - 1, uy + 11.6, uz, "#22262b")];
    this.group.add(new THREE.Mesh(mergeParts(U), steel));
    const uw = 10, uh = uw * (480 / 1024);
    const ua = new THREE.Mesh(new THREE.PlaneGeometry(uw, uh), mat(food, "#b9876a"));
    ua.position.set(ux - 1, uy + 11.6, uz + 0.27);
    const ub = new THREE.Mesh(new THREE.PlaneGeometry(uw, uh), mat(cafe, "#26282b"));
    ub.position.set(ux - 1, uy + 11.6, uz - 0.27);
    ub.rotation.y = Math.PI;
    this.group.add(ua, ub);
  }

  update(dt: number, night: number) {
    this.t += dt;
    for (const m of this.lit) m.emissiveIntensity = m.emissiveMap ? 0.3 + night * 0.85 : 0;
    // LED screens change campaign every ~9 s, with a short dip to black between.
    for (const s of this.screens) {
      const k = Math.floor((this.t + s.phase) / 9) % s.ads.length;
      const f = ((this.t + s.phase) % 9) / 9;
      if (k !== s.i && s.ads[k]) {
        s.i = k;
        s.mat.map = s.ads[k];
        s.mat.emissiveMap = s.ads[k];
        s.mat.needsUpdate = true;
      }
      const fade = Math.min(1, f * 12, (1 - f) * 12);
      s.mat.color.setScalar(fade);
      s.mat.emissiveIntensity = s.mat.emissiveMap ? (0.35 + night * 0.9) * fade : 0;
    }
  }
}

/* ================================================================= scene */

export class Scenery {
  group = new THREE.Group();
  farm: Farm;
  camp: Campsite;
  barrage: Barrage;
  hospital: Hospital;
  hotel: HotelAds;

  constructor(engine: CityEngine) {
    this.farm = new Farm(engine);
    this.camp = new Campsite(engine);
    this.barrage = new Barrage(engine);
    this.hospital = new Hospital(engine);
    this.hotel = new HotelAds(engine);
    this.group.add(this.farm.group, this.camp.group, this.barrage.group, this.hospital.group, this.hotel.group);
  }

  update(dt: number, t: number, night: number) {
    this.farm.update(dt, t);
    this.camp.update(dt, t, night);
    this.barrage.update(dt, night);
    this.hospital.update(t, night);
    this.hotel.update(dt, night);
  }

  get status() {
    return { farm: this.farm.status, camp: this.camp.status, barrage: this.barrage.status };
  }
}
