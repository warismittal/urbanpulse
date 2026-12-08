/**
 * The Police Station: the forecourt in front of Police Headquarters becomes a
 * working station yard. Marked parking bays with PCR patrol cars (one with
 * its light bar flashing), a boom barrier and sentry post at the yard gate,
 * a "POLICE STATION" monument sign, blue lamps, bollards, and officers in
 * khaki uniforms and peaked caps walking their beats round the yard and down
 * the street, or standing talking by the cars.
 */
import * as THREE from "three";
import { Avatar, type AvatarLook } from "./avatar3d";
import { at, tint, type Part } from "./parts";
import { buildVehicle, mergeParts } from "./vehicles";

/** Forecourt of the Police HQ (from the city model): pavement in front of the building. */
const YARD = { x0: -5.5, x1: 22.5, z0: -153.2, z1: -136, y: 0.19 };

const UNIFORM: Partial<AvatarLook> = {
  jacket: "#b49a63",
  trim: "#8a7445",
  tee: "#b49a63",
  jeans: "#a88f5c",
  shoes: "#151515",
  laces: "#151515",
  sole: "#0c0c0c",
  outfit: "bomber",
  glasses: false,
  hairStyle: "quiff",
};

interface Officer {
  name: string;
  rank: string;
  avatar: Avatar;
  path: [number, number][];
  /** Distance along the beat (m); speed in m/s; 0 = standing. */
  s: number;
  speed: number;
  pause: number;
  doing: string;
}

function peakedCap() {
  const p: Part[] = [];
  p.push(tint(at(new THREE.CylinderGeometry(0.112, 0.104, 0.05, 28), 0, 0.185, 0.0), "#9c8350")); // crown band
  p.push(tint(at(new THREE.CylinderGeometry(0.128, 0.112, 0.035, 28), 0, 0.223, -0.006), "#b49a63")); // top
  p.push(tint(at(new THREE.CylinderGeometry(0.1145, 0.1145, 0.018, 28), 0, 0.172, 0), "#2b2116")); // band
  const visor = new THREE.CylinderGeometry(0.1, 0.1, 0.008, 24, 1, false, -Math.PI / 2.6, (Math.PI * 2) / 2.6);
  visor.scale(1, 1, 0.75);
  p.push(tint(at(visor, 0, 0.163, 0.05), "#141414"));
  p.push(tint(at(new THREE.SphereGeometry(0.014, 12, 8), 0, 0.19, 0.11), "#d6b54a")); // badge
  return mergeParts(p);
}

function signTexture(lines: string[], bg: string, fg: string, w = 512, h = 256) {
  if (typeof document === "undefined") return null;
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const c = cv.getContext("2d");
  if (!c) return null;
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);
  c.strokeStyle = "#ffffff";
  c.lineWidth = 6;
  c.strokeRect(10, 10, w - 20, h - 20);
  c.fillStyle = fg;
  c.textAlign = "center";
  c.textBaseline = "middle";
  lines.forEach((t, i) => {
    const size = i === 0 ? h * 0.26 : h * 0.12;
    c.font = `bold ${Math.round(size)}px system-ui, sans-serif`;
    c.fillText(t, w / 2, h * (i === 0 ? 0.36 : 0.66 + (i - 1) * 0.15));
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class PoliceStation {
  group = new THREE.Group();
  meshes: THREE.Mesh[] = [];
  officers: Officer[] = [];
  private barLights: THREE.MeshBasicMaterial[] = [];
  private boom = new THREE.Group();
  private boomUp = 0;
  private blue: THREE.MeshBasicMaterial;
  private t = 0;

  constructor() {
    const { x0, x1, z0, z1, y } = YARD;
    const solid: Part[] = [];
    const paint: Part[] = [];
    const box = (list: Part[], w: number, h: number, d: number, x: number, yy: number, z: number, c: string) => list.push(tint(at(new THREE.BoxGeometry(w, h, d), x, yy, z), c));

    // Parking bays against the building: white lines, "POLICE" lettering strip, wheel stops.
    const bayZ = z0 + 3;
    const bays: number[] = [];
    for (let x = x0 + 2.2; x + 2 < x1 - 1; x += 3.2) bays.push(x + 1.6);
    for (let k = 0; k <= bays.length; k++) box(paint, 0.1, 0.012, 5.2, x0 + 2.2 + k * 3.2, y + 0.006, bayZ + 0.2, "#f4f4f0");
    box(paint, bays.length * 3.2, 0.012, 0.1, x0 + 2.2 + (bays.length * 3.2) / 2, y + 0.006, bayZ + 2.8, "#f4f4f0");
    for (const bx of bays) box(solid, 1.6, 0.12, 0.2, bx, y + 0.06, z0 + 0.95, "#e2b62a");
    // Yellow hatched no-parking box in front of the doors.
    for (let k = 0; k < 7; k++) {
      const g = new THREE.BoxGeometry(0.12, 0.012, 3.6);
      g.rotateY(0.7);
      paint.push(tint(at(g, x1 - 3.6 + k * 0.45 - 1.4, y + 0.007, bayZ + 0.3), "#e9c12b"));
    }

    // Parked PCR cars; the first has its lights on.
    const pg = buildVehicle("patrol");
    const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.35 });
    const decalTex =
      pg.decal && typeof document !== "undefined"
        ? (() => {
            const cv = document.createElement("canvas");
            cv.width = pg.decal!.w;
            cv.height = pg.decal!.h;
            const ctx = cv.getContext("2d");
            if (ctx) pg.decal!.draw(ctx, cv.width, cv.height);
            const tx = new THREE.CanvasTexture(cv);
            tx.colorSpace = THREE.SRGBColorSpace;
            return tx;
          })()
        : null;
    const decalMat = decalTex ? new THREE.MeshStandardMaterial({ map: decalTex, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 }) : null;
    bays.forEach((bx, i) => {
      if (i === 3) return; // one empty bay (that car is out on patrol)
      const car = new THREE.Group();
      const body = new THREE.Mesh(pg.body, bodyMat);
      body.castShadow = true;
      car.add(body);
      const lm = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
      if (i === 0) this.barLights.push(lm);
      else lm.color.setScalar(0.35);
      car.add(new THREE.Mesh(pg.lights, lm));
      if (decalMat && pg.decal) car.add(new THREE.Mesh(pg.decal.geo, decalMat));
      car.position.set(bx, y, bayZ);
      car.rotation.y = Math.PI; // nose to the building
      this.group.add(car);
      this.meshes.push(body);
    });

    // Yard gate onto the west street: sentry post and a red-and-white boom barrier.
    const gx = x0 + 0.6, gz = (z0 + z1) / 2 + 3;
    box(solid, 1.8, 2.5, 1.8, gx + 2.6, y + 1.25, gz - 3.2, "#e7e1d3"); // sentry box
    box(solid, 2.1, 0.14, 2.1, gx + 2.6, y + 2.57, gz - 3.2, "#1e3f86");
    box(solid, 1.3, 0.8, 0.04, gx + 2.6, y + 1.6, gz - 2.29, "#9cc4e0"); // window
    box(solid, 0.35, 1.0, 0.35, gx, y + 0.5, gz - 2.2, "#3a3d42"); // barrier post
    const arm: Part[] = [];
    for (let k = 0; k < 8; k++) arm.push(tint(at(new THREE.BoxGeometry(0.1, 0.1, 0.62), 0, 0, 0.31 + k * 0.62), k % 2 ? "#f2f2f2" : "#d22b2b"));
    arm.push(tint(at(new THREE.BoxGeometry(0.2, 0.2, 0.5), 0, 0, -0.2), "#3a3d42")); // counterweight
    const armMesh = new THREE.Mesh(mergeParts(arm), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }));
    armMesh.castShadow = true;
    this.boom.add(armMesh);
    this.boom.position.set(gx, y + 0.95, gz - 2.2);
    this.group.add(this.boom);

    // Bollards along the street edge (with a gap for the gate) and blue police lamps.
    for (let z = z0 + 0.6; z < z1; z += 1.6) if (Math.abs(z - gz) > 3.4) box(solid, 0.18, 0.75, 0.18, x0 + 0.25, y + 0.38, z, "#30343a");
    this.blue = new THREE.MeshBasicMaterial({ color: "#3d7bff", toneMapped: false });
    const glow: Part[] = [];
    for (const [lx, lz] of [
      [x0 + 3, z1 - 1],
      [x1 - 2, z1 - 1],
      [x1 - 1.2, bayZ + 3.6],
    ] as [number, number][]) {
      box(solid, 0.14, 3.4, 0.14, lx, y + 1.7, lz, "#24272b");
      glow.push(tint(at(new THREE.BoxGeometry(0.42, 0.42, 0.42), lx, y + 3.6, lz), "#ffffff"));
      box(solid, 0.5, 0.06, 0.5, lx, y + 3.85, lz, "#24272b");
    }
    this.group.add(new THREE.Mesh(mergeParts(glow), this.blue));

    // Monument sign at the yard corner.
    const sx = x0 + 4.5, sz = z1 - 1.3;
    box(solid, 4.6, 0.5, 1.0, sx, y + 0.25, sz, "#c9c2b2");
    box(solid, 4.2, 1.5, 0.6, sx, y + 1.25, sz, "#1e3f86");
    const tex = signTexture(["POLICE STATION", "NEW TOWN · URBANPULSE", "DIAL 112 · OPEN 24×7"], "#1e3f86", "#ffffff");
    if (tex) {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 1.35), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
      face.position.set(sx, y + 1.25, sz + 0.305);
      this.group.add(face);
      const back = face.clone();
      back.position.z = sz - 0.305;
      back.rotation.y = Math.PI;
      this.group.add(back);
    }
    // Planters with clipped shrubs, benches for visitors.
    for (const px of [x0 + 9, x0 + 13.5, x0 + 18]) {
      box(solid, 1.6, 0.55, 1.0, px, y + 0.28, z1 - 1.2, "#8f877a");
      solid.push(tint(at(new THREE.SphereGeometry(0.62, 16, 12), px, y + 0.85, z1 - 1.2), "#3e7a35"));
    }
    for (const bx of [x0 + 11.2, x0 + 15.7]) {
      box(solid, 1.6, 0.08, 0.5, bx, y + 0.45, z1 - 1.3, "#7a5233");
      box(solid, 1.6, 0.45, 0.06, bx, y + 0.7, z1 - 1.05, "#7a5233");
      for (const s of [-0.7, 0.7]) box(solid, 0.08, 0.42, 0.45, bx + s, y + 0.21, z1 - 1.3, "#2a2a2a");
    }

    const solidMesh = new THREE.Mesh(mergeParts(solid), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
    solidMesh.castShadow = true;
    solidMesh.receiveShadow = true;
    this.group.add(solidMesh);
    this.meshes.push(solidMesh);
    const paintMesh = new THREE.Mesh(mergeParts(paint), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1 }));
    paintMesh.receiveShadow = true;
    this.group.add(paintMesh);

    this.people(bays, bayZ, gx, gz);
  }

  private people(bays: number[], bayZ: number, gx: number, gz: number) {
    const { x0, x1, z0, z1, y } = YARD;
    const cap = peakedCap();
    const capMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
    const skins = ["#c98e66", "#d9a77e", "#b77b56", "#e0b08a", "#a8704c", "#cf9b74"];
    const add = (name: string, rank: string, path: [number, number][], speed: number, doing: string, i: number, look: Partial<AvatarLook> = {}) => {
      const a = new Avatar({ look: { ...UNIFORM, skin: skins[i % skins.length], hair: "#18110c", beard: "#18110c", beardOn: i % 3 === 0, ...look } });
      a.joint("head")?.add(new THREE.Mesh(cap, capMat));
      a.root.position.set(path[0][0], y, path[0][1]);
      a.update(0.016, speed ? "walk" : "idle", 0, 0);
      this.group.add(a.root);
      this.officers.push({ name, rank, avatar: a, path, s: (i * 7.3) % 20, speed, pause: 0, doing });
    };
    // Beats: round the yard, along the street front, and past the cars.
    add("Insp. Rathore", "Inspector", [[x0 + 3, z1 - 3], [x1 - 2, z1 - 3], [x1 - 2, bayZ + 4], [x0 + 3, bayZ + 4]], 1.25, "Yard round", 0);
    add("SI Kaur", "Sub-Inspector", [[x0 + 1.3, z0 + 4], [x0 + 1.3, z1 + 11]], 1.15, "Foot patrol · west street", 1, { jeans: "#a88f5c" });
    add("HC Yadav", "Head Constable", [[x1 - 3, bayZ + 3.4], [x0 + 3, bayZ + 3.4]], 1.0, "Checking the PCR cars", 2);
    add("Ct. Mehta", "Constable", [[x0 + 2.5, z1 + 1.2], [x1 + 8, z1 + 1.2]], 1.3, "Foot patrol · north pavement", 3);
    add("Ct. Thomas", "Constable", [[gx + 2.6, gz - 1.7]], 0, "Sentry at the yard gate", 4);
    add("ASI Khan", "Asst. Sub-Inspector", [[bays[1] + 0.6, bayZ + 3.1]], 0, "Briefing the night shift", 5);
    add("Ct. Pillai", "Constable", [[bays[2] - 0.4, bayZ + 3.3]], 0, "Briefing the night shift", 6);
    // Standing officers face each other / the street.
    const fx = (o: Officer, tx: number, tz: number) => (o.avatar.root.rotation.y = Math.atan2(tx - o.avatar.root.position.x, tz - o.avatar.root.position.z));
    const [, , , , sentry, khan, pillai] = this.officers;
    fx(sentry, gx - 5, gz);
    fx(khan, pillai.avatar.root.position.x, pillai.avatar.root.position.z);
    fx(pillai, khan.avatar.root.position.x, khan.avatar.root.position.z);
  }

  update(dt: number, night: number) {
    this.t += dt;
    // Light bar: alternating red/blue double flash.
    const ph = (this.t * 2.2) % 1;
    const on = ph < 0.12 || (ph > 0.22 && ph < 0.34) ? 2.2 : ph > 0.5 && (ph < 0.62 || (ph > 0.72 && ph < 0.84)) ? 1.4 : 0.25;
    for (const m of this.barLights) m.color.setScalar(on);
    this.blue.color.setRGB(0.24, 0.48, 1).multiplyScalar(0.6 + night * 1.6);

    let nearGate = false;
    for (const o of this.officers) {
      const a = o.avatar;
      if (!o.speed || o.path.length < 2) {
        a.update(dt, "idle", 0, 0);
        continue;
      }
      if (o.pause > 0) {
        o.pause -= dt;
        a.update(dt, "idle", 0, 0);
        continue;
      }
      // Ping-pong along two-point beats, loop round longer ones.
      const pts = o.path.length === 2 ? [o.path[0], o.path[1], o.path[0]] : [...o.path, o.path[0]];
      let total = 0;
      const seg: number[] = [];
      for (let k = 0; k + 1 < pts.length; k++) seg.push(Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1])), (total += seg[k]);
      const prevLeg = this.leg(seg, o.s % total);
      o.s += o.speed * dt;
      const d = o.s % total;
      const k = this.leg(seg, d);
      if (k !== prevLeg && Math.random() < 0.6) o.pause = 1.5 + Math.random() * 3; // stop, look around
      let dd = d;
      for (let q = 0; q < k; q++) dd -= seg[q];
      const [ax, az] = pts[k], [bx, bz] = pts[k + 1];
      const f = seg[k] ? dd / seg[k] : 0;
      const x = ax + (bx - ax) * f, z = az + (bz - az) * f;
      const want = Math.atan2(bx - ax, bz - az);
      let dy = want - a.root.rotation.y;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      const turn = THREE.MathUtils.clamp(dy, -dt * 3, dt * 3);
      a.root.rotation.y += turn;
      a.lookYaw = THREE.MathUtils.clamp(dy, -0.8, 0.8);
      a.root.position.set(x, YARD.y, z);
      a.update(dt, "walk", o.speed, turn / Math.max(dt, 1e-3));
      if (Math.hypot(x - this.boom.position.x, z - this.boom.position.z) < 3) nearGate = true;
    }
    // The sentry lifts the boom for the foot patrol (and every couple of minutes for a car).
    const carTime = this.t % 120 < 8;
    const want = nearGate || carTime ? 1 : 0;
    this.boomUp += THREE.MathUtils.clamp(want - this.boomUp, -dt * 0.8, dt * 0.8);
    this.boom.rotation.x = -this.boomUp * 1.35;
  }

  private leg(seg: number[], d: number) {
    let k = 0;
    while (k < seg.length - 1 && d > seg[k]) d -= seg[k++];
    return k;
  }

  tracked() {
    const p = new THREE.Vector3();
    return this.officers.map((o, i) => {
      o.avatar.root.getWorldPosition(p);
      return {
        id: `police-${i}`,
        label: `${o.name} · ${o.rank}`,
        icon: "👮",
        group: "Patrol" as const,
        x: p.x,
        y: p.y,
        z: p.z,
        speedKmh: o.speed && o.pause <= 0 ? o.speed * 3.6 : 0,
        info: o.pause > 0 ? `${o.doing} · stopped` : o.doing,
      };
    });
  }
}

