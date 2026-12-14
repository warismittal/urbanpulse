/**
 * New Town Police Station, on its own block: a two-storey station building in
 * white and police blue (sign, blue lamps, glass doors, flag), a walled yard
 * with marked bays of PCR patrol cars and a police jeep (one car with its
 * light bar flashing), a gate with a boom barrier and sentry post, and
 * officers in khaki uniforms and peaked caps walking their beats round the
 * yard and along the street, or standing talking by the cars.
 *
 * Inside (walk in through the glass doors): the front desk with the duty
 * officer, waiting benches and a notice board; the control room with a live
 * CCTV video wall and operators at their consoles; the briefing room with the
 * city map; and the lock-up. On the roof: a helipad with the police helicopter,
 * which takes off every few minutes for an aerial patrol over New Town (its
 * searchlight sweeping the streets at night), and a rooftop searchlight. A dog
 * handler walks the yard with the K9 unit's German shepherd.
 */
import * as THREE from "three";
import { Avatar, type AvatarLook, type AvatarState } from "./avatar3d";
import { at, tint, type Part } from "./parts";
import { buildVehicle, mergeParts } from "./vehicles";
import { Pet } from "./pet3d";

import type { Rect } from "./amenities3d";

/** Yard: the west part of the block (the building stands on the east side). Set per station. */
let YARD = { x0: 0, x1: 0, z0: 0, z1: 0, y: 0.3 };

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
  /** Standing / seated pose for officers who don't walk. */
  state?: AvatarState;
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

function canvasTex(draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, w: number, h: number) {
  if (typeof document === "undefined") return null;
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const c = cv.getContext("2d");
  if (!c) return null;
  draw(c, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class PoliceStation {
  group = new THREE.Group();
  meshes: THREE.Mesh[] = [];
  officers: Officer[] = [];
  private barLights: THREE.MeshBasicMaterial[] = [];
  private boom = new THREE.Group();
  /** Helipad centre and the rooftop searchlight's turret. */
  private pad = new THREE.Vector3();
  private lightAt = new THREE.Vector3();
  private heli = new THREE.Group();
  private rotor = new THREE.Group();
  private tailRotor = new THREE.Group();
  private heliBeam: THREE.Mesh | null = null;
  private beamMat: THREE.MeshBasicMaterial;
  private heliBeamMat: THREE.MeshBasicMaterial | null = null;
  private roofBeam = new THREE.Group();
  private heliState = { phase: "parked", t: 40, spin: 0, ang: 0, x: 0, y: 0, z: 0, speed: 0 };
  private screens: THREE.MeshBasicMaterial | null = null;
  private k9: { dog: Pet; o: Officer } | null = null;
  private boomUp = 0;
  private blue: THREE.MeshBasicMaterial;
  private t = 0;

  constructor(r: Rect) {
    // Yard on the west (street) side, the station building behind it on the east.
    const bx0 = r.x1 - 15.5, bx1 = r.x1 - 1.5, bz0 = r.z0 + 3, bz1 = r.z1 - 3;
    const CZ = (r.z0 + r.z1) / 2;
    YARD = { x0: r.x0 + 1.2, x1: bx0 - 0.6, z0: r.z0 + 1.5, z1: r.z1 - 1.5, y: 0.3 };
    const { x0, x1, z0, z1, y } = YARD;
    const solid: Part[] = [];
    const paint: Part[] = [];
    const glow: Part[] = [];
    const box = (list: Part[], w: number, h: number, d: number, x: number, yy: number, z: number, c: string) => list.push(tint(at(new THREE.BoxGeometry(w, h, d), x, yy, z), c));
    const bb = (list: Part[], xa: number, xb: number, ya: number, yb: number, za: number, zb: number, c: string) => box(list, xb - xa, yb - ya, zb - za, (xa + xb) / 2, (ya + yb) / 2, (za + zb) / 2, c);

    /* Yard surface, compound wall with railings, gate. */
    bb(solid, r.x0, r.x1, 0.05, y, r.z0, r.z1, "#9a9690"); // paved yard
    const gap = 3.4;
    const wallRun = (xa: number, xb: number, za: number, zb: number) => {
      bb(solid, xa, xb, y, y + 0.9, za, zb, "#e9e5dc");
      bb(solid, xa - 0.04, xb + 0.04, y + 0.9, y + 1.0, za - 0.04, zb + 0.04, "#1e3f86");
      const L = Math.max(xb - xa, zb - za), alongX = xb - xa > zb - za;
      for (let k = 0.2; k < L; k += 0.22) {
        const px = alongX ? xa + k : (xa + xb) / 2, pz = alongX ? (za + zb) / 2 : za + k;
        box(solid, 0.035, 0.75, 0.035, px, y + 1.38, pz, "#2a2e35");
      }
      bb(solid, alongX ? xa : (xa + xb) / 2 - 0.03, alongX ? xb : (xa + xb) / 2 + 0.03, y + 1.73, y + 1.79, alongX ? (za + zb) / 2 - 0.03 : za, alongX ? (za + zb) / 2 + 0.03 : zb, "#2a2e35");
    };
    const W = 0.3;
    wallRun(r.x0, r.x0 + W, r.z0, CZ - gap);
    wallRun(r.x0, r.x0 + W, CZ + gap, r.z1);
    wallRun(r.x0, r.x1, r.z0, r.z0 + W);
    wallRun(r.x0, r.x1, r.z1 - W, r.z1);
    wallRun(r.x1 - W, r.x1, r.z0, r.z1);
    // Gate piers with blue lamps.
    this.blue = new THREE.MeshBasicMaterial({ color: "#3d7bff", toneMapped: false });
    for (const s of [-1, 1]) {
      const pz = CZ + s * (gap + 0.25);
      bb(solid, r.x0 - 0.15, r.x0 + 0.55, y, y + 2.4, pz - 0.35, pz + 0.35, "#e9e5dc");
      bb(solid, r.x0 - 0.2, r.x0 + 0.6, y + 2.4, y + 2.55, pz - 0.4, pz + 0.4, "#1e3f86");
      glow.push(tint(at(new THREE.SphereGeometry(0.2, 16, 12), r.x0 + 0.2, y + 2.8, pz), "#ffffff"));
    }
    // Walkway from the gate to the doors (paint), bays for the cars.
    bb(paint, r.x0 + 0.3, bx0, y + 0.004, y + 0.016, CZ - 1.6, CZ + 1.6, "#c9c4b8");
    for (const s of [-1, 1]) bb(paint, r.x0 + 0.3, bx0, y + 0.006, y + 0.018, CZ + s * 1.65 - 0.06, CZ + s * 1.65 + 0.06, "#e9c12b");
    const bays: number[] = [];
    for (let z = z0 + 2.2; z < CZ - 3.6; z += 3.0) bays.push(z);
    for (let z = CZ + 4.6; z < z1 - 1.4; z += 3.0) bays.push(z);
    const bayX = x1 - 2.7;
    for (const z of bays) for (const s of [-1, 1]) bb(paint, x1 - 5.4, x1, y + 0.005, y + 0.017, z + s * 1.5 - 0.05, z + s * 1.5 + 0.05, "#f4f4f0");
    for (const z of bays) bb(solid, x1 - 0.5, x1 - 0.3, y, y + 0.12, z - 0.8, z + 0.8, "#e2b62a"); // wheel stops

    /* Parked PCR cars (nose to the building); the first has its light bar on. */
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
    bays.forEach((bz, i) => {
      if (i === 2) return; // one empty bay (that car is out on patrol)
      const car = new THREE.Group();
      const body = new THREE.Mesh(pg.body, bodyMat);
      body.castShadow = true;
      car.add(body);
      const lm = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
      if (i === 0) this.barLights.push(lm);
      else lm.color.setScalar(0.35);
      car.add(new THREE.Mesh(pg.lights, lm));
      if (decalMat && pg.decal) car.add(new THREE.Mesh(pg.decal.geo, decalMat));
      car.position.set(bayX, y, bz);
      car.rotation.y = Math.PI / 2; // nose (+z local) to the east, the building
      this.group.add(car);
      this.meshes.push(body);
    });
    // A police jeep and two patrol motorbikes by the west wall.
    const jeep = buildVehicle("jeep");
    const jm = new THREE.Mesh(jeep.body, new THREE.MeshStandardMaterial({ vertexColors: true, color: "#f2f2f2", roughness: 0.35, metalness: 0.3 }));
    jm.position.set(x0 + 2.6, y, z0 + 3.2);
    jm.castShadow = true;
    this.group.add(jm);
    this.meshes.push(jm);
    const bike = buildVehicle("scooter");
    for (const k of [0, 1]) {
      const bm = new THREE.Mesh(bike.body, new THREE.MeshStandardMaterial({ vertexColors: true, color: "#e8ecf4", roughness: 0.4, metalness: 0.3 }));
      bm.position.set(x0 + 1.4 + k * 1.1, y, z1 - 2.5);
      bm.castShadow = true;
      this.group.add(bm);
    }

    /* Gate: sentry post and a red-and-white boom barrier across the opening. */
    const gx = r.x0 + 0.6, gz = CZ;
    box(solid, 1.8, 2.5, 1.8, gx + 1.6, y + 1.25, gz + gap + 1.5, "#e7e1d3");
    box(solid, 2.1, 0.14, 2.1, gx + 1.6, y + 2.57, gz + gap + 1.5, "#1e3f86");
    box(solid, 1.3, 0.8, 0.04, gx + 1.6, y + 1.6, gz + gap + 0.58, "#9cc4e0");
    box(solid, 0.35, 1.0, 0.35, gx, y + 0.5, gz - gap + 0.2, "#3a3d42");
    const arm: Part[] = [];
    for (let k = 0; k < 11; k++) arm.push(tint(at(new THREE.BoxGeometry(0.1, 0.1, 0.62), 0, 0, 0.31 + k * 0.62), k % 2 ? "#f2f2f2" : "#d22b2b"));
    arm.push(tint(at(new THREE.BoxGeometry(0.2, 0.2, 0.5), 0, 0, -0.2), "#3a3d42"));
    const armMesh = new THREE.Mesh(mergeParts(arm), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }));
    armMesh.castShadow = true;
    this.boom.add(armMesh);
    this.boom.position.set(gx, y + 0.95, gz - gap + 0.2);
    this.group.add(this.boom);

    /* Sign by the gate, flagpole with the Indian flag. */
    const sx = r.x0 + 3.4, sz = CZ - gap - 2.4;
    box(solid, 4.4, 0.5, 0.9, sx, y + 0.25, sz, "#c9c2b2");
    box(solid, 4.0, 1.5, 0.5, sx, y + 1.25, sz, "#1e3f86");
    const tex = signTexture(["POLICE STATION", "NEW TOWN · पुलिस थाना", "DIAL 112 · OPEN 24×7"], "#1e3f86", "#ffffff");
    if (tex)
      for (const s of [-1, 1]) {
        const face = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.3), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
        face.position.set(sx, y + 1.25, sz + s * 0.256);
        face.rotation.y = s > 0 ? 0 : Math.PI;
        this.group.add(face);
      }
    box(solid, 0.1, 9, 0.1, r.x0 + 6, y + 4.5, CZ + gap + 3.5, "#d9dde2");
    const flag = (c: CanvasRenderingContext2D, w: number, h: number) => {
      c.fillStyle = "#ff9933";
      c.fillRect(0, 0, w, h / 3);
      c.fillStyle = "#ffffff";
      c.fillRect(0, h / 3, w, h / 3);
      c.fillStyle = "#138808";
      c.fillRect(0, (2 * h) / 3, w, h / 3);
      c.strokeStyle = "#000080";
      c.lineWidth = 2;
      c.beginPath();
      c.arc(w / 2, h / 2, h / 7, 0, Math.PI * 2);
      c.stroke();
    };
    const ft = canvasTex(flag, 192, 128);
    const fm = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.0), new THREE.MeshStandardMaterial({ map: ft, color: ft ? "#ffffff" : "#ff9933", side: THREE.DoubleSide, roughness: 0.8 }));
    fm.position.set(r.x0 + 6, y + 8.4, CZ + gap + 3.5 + 0.78);
    fm.rotation.y = Math.PI / 2;
    this.group.add(fm);

    this.building(r, bx0, bx1, bz0, bz1, CZ, solid, glow);
    this.beamMat = new THREE.MeshBasicMaterial({ color: "#fff2c8", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide });
    this.buildHeli();
    // Rooftop searchlight: a long soft beam that sweeps round at night.
    {
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 6, 90, 20, 1, true).translate(0, 45, 0).rotateX(Math.PI / 2 - 0.12), this.beamMat);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.3, 0.6, 16).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#2b2e33", metalness: 0.6, roughness: 0.4 }));
      this.roofBeam.add(beam, lamp);
      this.roofBeam.position.copy(this.lightAt);
      this.group.add(this.roofBeam);
    }

    const solidMesh = new THREE.Mesh(mergeParts(solid), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
    solidMesh.castShadow = true;
    solidMesh.receiveShadow = true;
    this.group.add(solidMesh);
    this.meshes.push(solidMesh);
    const paintMesh = new THREE.Mesh(mergeParts(paint), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1 }));
    paintMesh.receiveShadow = true;
    this.group.add(paintMesh);
    this.group.add(new THREE.Mesh(mergeParts(glow), this.blue));

    this.people(r, bays, bayX, CZ, bx0);
  }

  /** The station: two storeys in white and police blue, glazed entrance under a canopy. */
  private building(r: Rect, x0: number, x1: number, z0: number, z1: number, CZ: number, S: Part[], G: Part[]) {
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: string) => S.push(tint(at(new THREE.BoxGeometry(w, h, d), x, y, z), c));
    const bb = (xa: number, xb: number, ya: number, yb: number, za: number, zb: number, c: string) => box(xb - xa, yb - ya, zb - za, (xa + xb) / 2, (ya + yb) / 2, (za + zb) / 2, c);
    const y0 = 0.3, F = 3.7, top = y0 + 2 * F;
    bb(x0 - 0.3, x1 + 0.3, 0.05, y0 + 0.35, z0 - 0.3, z1 + 0.3, "#b9b4aa"); // plinth
    // Ground floor: walls round a hollow interior (door gap on the west), the upper floor solid above.
    const T = 0.3, gf = y0 + F;
    bb(x0, x1, gf, top, z0, z1, "#f2f0ea"); // first floor and roof
    bb(x0, x1, y0 + 0.35, gf, z0, z0 + T, "#f2f0ea");
    bb(x0, x1, y0 + 0.35, gf, z1 - T, z1, "#f2f0ea");
    bb(x1 - T, x1, y0 + 0.35, gf, z0, z1, "#f2f0ea");
    bb(x0, x0 + T, y0 + 0.35, gf, z0, CZ - 1.6, "#f2f0ea");
    bb(x0, x0 + T, y0 + 0.35, gf, CZ + 1.6, z1, "#f2f0ea");
    bb(x0, x0 + T, y0 + 3.0, gf, CZ - 1.6, CZ + 1.6, "#f2f0ea"); // over the doors
    this.interior(x0 + T, x1 - T, z0 + T, z1 - T, y0 + 0.35, gf, CZ, S, G);
    for (const yy of [y0 + F, top - 0.05]) bb(x0 - 0.06, x1 + 0.06, yy - 0.18, yy + 0.18, z0 - 0.06, z1 + 0.06, "#1e3f86"); // blue bands
    bb(x0 - 0.15, x1 + 0.15, top, top + 0.9, z0 - 0.15, z1 + 0.15, "#e9e5dc"); // parapet
    bb(x0 + 0.15, x1 - 0.15, top + 0.5, top + 0.95, z0 + 0.15, z1 - 0.15, "#bdb8ae"); // roof deck
    // Windows: both floors, all round (west face skips the entrance bay).
    const win = (x: number, y: number, z: number, nx: number, nz: number) => {
      const w = 1.4, h = 1.6;
      const along = nx === 0;
      box(along ? w + 0.24 : 0.12, h + 0.24, along ? 0.12 : w + 0.24, x + nx * 0.04, y, z + nz * 0.04, "#d9d6cf");
      box(along ? w : 0.1, h, along ? 0.1 : w, x + nx * 0.08, y, z + nz * 0.08, "#2c4a66");
      box(along ? 0.06 : 0.12, h, along ? 0.12 : 0.06, x + nx * 0.12, y, z + nz * 0.12, "#e9e5dc");
      box(along ? w + 0.3 : 0.25, 0.08, along ? 0.25 : w + 0.3, x + nx * 0.12, y - h / 2 - 0.08, z + nz * 0.12, "#cfcac0");
    };
    for (const fl of [0, 1]) {
      const wy = y0 + 0.35 + fl * F + 1.75;
      for (let z = z0 + 1.6; z < z1 - 1; z += 2.6) {
        if (!(fl === 0 && Math.abs(z - CZ) < 3.2)) win(x0, wy, z, -1, 0);
        win(x1, wy, z, 1, 0);
      }
      for (let x = x0 + 1.6; x < x1 - 1; x += 2.6) {
        win(x, wy, z0, 0, -1);
        win(x, wy, z1, 0, 1);
      }
    }
    // Entrance: steps, glass doors, canopy with the blue fascia and sign, lamps.
    for (let k = 0; k < 2; k++) bb(x0 - 1.6 + k * 0.5, x0, 0.05, y0 + 0.12 + k * 0.12, CZ - 2.6, CZ + 2.6, "#cfcac0");
    // Sliding glass doors, standing open.
    for (const sd of [-1, 1]) {
      bb(x0 - 0.2, x0 - 0.12, y0 + 0.35, y0 + 3.0, CZ + sd * 1.6 - (sd > 0 ? 0 : 1.5), CZ + sd * 1.6 + (sd > 0 ? 1.5 : 0), "#9cc4e0");
      bb(x0 - 0.24, x0 - 0.1, y0 + 0.35, y0 + 3.0, CZ + sd * 1.6 - 0.05, CZ + sd * 1.6 + 0.05, "#2a2e35");
    }
    bb(x0 - 0.24, x0 + 0.02, y0 + 2.95, y0 + 3.08, CZ - 1.65, CZ + 1.65, "#2a2e35");
    bb(x0 - 2.4, x0, y0 + 3.25, y0 + 3.45, CZ - 3.0, CZ + 3.0, "#f2f0ea"); // canopy slab
    bb(x0 - 2.45, x0 - 2.3, y0 + 3.05, y0 + 3.6, CZ - 3.05, CZ + 3.05, "#1e3f86"); // fascia
    for (const s of [-1, 1]) bb(x0 - 2.3, x0 - 2.05, 0.05, y0 + 3.25, CZ + s * 2.8 - 0.12, CZ + s * 2.8 + 0.12, "#e9e5dc"); // canopy posts
    for (const s of [-1, 1]) G.push(tint(at(new THREE.BoxGeometry(0.3, 0.45, 0.3), x0 - 0.3, y0 + 3.0, CZ + s * 2.2), "#ffffff")); // blue lamps
    const sign = signTexture(["POLICE STATION", "NEW TOWN · पुलिस थाना · SERVE · PROTECT"], "#1e3f86", "#ffffff", 1024, 192);
    if (sign) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 1.35), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.5, emissive: "#ffffff", emissiveMap: sign, emissiveIntensity: 0.25 }));
      m.position.set(x0 - 0.1, y0 + F + 1.25, CZ);
      m.rotation.y = -Math.PI / 2;
      this.group.add(m);
    }
    // Emblem roundel above the sign.
    const em = canvasTex((c, w, h) => {
      c.fillStyle = "#1e3f86";
      c.beginPath();
      c.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = "#d4a548";
      c.lineWidth = 8;
      c.stroke();
      c.fillStyle = "#d4a548";
      c.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? w * 0.13 : w * 0.3;
        c.lineTo(w / 2 + Math.cos(a) * rr, h / 2 + Math.sin(a) * rr);
      }
      c.fill();
    }, 256, 256);
    if (em) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.75, 40), new THREE.MeshStandardMaterial({ map: em, roughness: 0.4, metalness: 0.2 }));
      m.position.set(x0 - 0.1, top - 1.0, CZ);
      m.rotation.y = -Math.PI / 2;
      this.group.add(m);
    }
    // Roof helipad: dark pad, yellow ring and H, edge lights; the helicopter is built separately.
    {
      const hx = x0 + 6.5, hz = CZ - 2.5, ry = top + 0.96;
      S.push(tint(at(new THREE.CylinderGeometry(4.2, 4.2, 0.06, 48), hx, ry, hz), "#2f3236"));
      const ring = new THREE.RingGeometry(3.6, 3.85, 48);
      ring.rotateX(-Math.PI / 2);
      S.push(tint(at(ring, hx, ry + 0.04, hz), "#f2c230"));
      for (const [w, d, ox, oz] of [[0.45, 2.6, -0.7, 0], [0.45, 2.6, 0.7, 0], [1.4, 0.45, 0, 0]] as [number, number, number, number][]) box(w, 0.02, d, hx + ox, ry + 0.045, hz + oz, "#ffffff");
      for (let k = 0; k < 12; k++) G.push(tint(at(new THREE.SphereGeometry(0.08, 8, 6), hx + Math.cos((k / 12) * Math.PI * 2) * 4.0, ry + 0.1, hz + Math.sin((k / 12) * Math.PI * 2) * 4.0), "#ffffff"));
      this.pad = new THREE.Vector3(hx, ry + 0.04, hz);
      // The searchlight on its turret at the north-west corner.
      S.push(tint(at(new THREE.CylinderGeometry(0.35, 0.45, 0.9, 16), x0 + 1.2, top + 1.4, z1 - 1.2), "#2b2e33"));
      this.lightAt = new THREE.Vector3(x0 + 1.2, top + 2.1, z1 - 1.2);
    }
    // Roof: radio mast, water tank, AC condensers, the station's own CCTV.
    box(0.12, 6, 0.12, x1 - 2, top + 3.9, z0 + 2, "#9aa0a6");
    for (let k = 1; k < 5; k++) box(0.9 - k * 0.12, 0.04, 0.04, x1 - 2, top + 1 + k * 1.2, z0 + 2, "#9aa0a6");
    S.push(tint(at(new THREE.CylinderGeometry(0.9, 0.9, 1.6, 24), x1 - 3, top + 1.75, z1 - 3), "#2b2e33"));
    for (let k = 0; k < 4; k++) {
      box(1.0, 0.75, 1.0, x0 + 3 + k * 1.6, top + 1.32, z1 - 2, "#d9dcdd");
      S.push(tint(at(new THREE.CylinderGeometry(0.36, 0.36, 0.03, 20), x0 + 3 + k * 1.6, top + 1.71, z1 - 2), "#3c4044"));
    }
    void r;
  }

  /**
   * The ground floor inside: front desk facing the doors, waiting benches, a notice
   * board; the control room (south) with the CCTV video wall and consoles; the
   * briefing room and the lock-up (north). (x0..x1, z0..z1: inside faces of the walls.)
   */
  private interior(x0: number, x1: number, z0: number, z1: number, fy: number, cy: number, CZ: number, S: Part[], G: Part[]) {
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: string) => S.push(tint(at(new THREE.BoxGeometry(w, h, d), x, y, z), c));
    const bb = (xa: number, xb: number, ya: number, yb: number, za: number, zb: number, c: string) => box(xb - xa, yb - ya, zb - za, (xa + xb) / 2, (ya + yb) / 2, (za + zb) / 2, c);
    const glow = (w: number, h: number, d: number, x: number, y: number, z: number) => G.push(tint(at(new THREE.BoxGeometry(w, h, d), x, y, z), "#ffffff"));
    const BLUE = "#1e3f86", GREY = "#d7dadf", DESK = "#5a6470";
    bb(x0, x1, fy, fy + 0.02, z0, z1, "#c9ccd1"); // polished floor
    bb(x0 + 0.4, x0 + 3.6, fy + 0.02, fy + 0.025, CZ - 1.2, CZ + 1.2, BLUE); // entrance mat
    // Ceiling light panels.
    for (let x = x0 + 2; x < x1 - 1; x += 3.2) for (const z of [z0 + 3, CZ, z1 - 3]) glow(1.2, 0.04, 0.6, x, cy - 0.03, z);
    // Partitions: control room (south) and briefing room / lock-up (north), with doorways.
    const sZ = CZ - 4.2, nZ = CZ + 4.2;
    bb(x0, x0 + 2, fy, cy, sZ - 0.1, sZ + 0.1, GREY);
    bb(x0 + 3.4, x1, fy, cy, sZ - 0.1, sZ + 0.1, GREY);
    bb(x0, x0 + 2, fy, cy, nZ - 0.1, nZ + 0.1, GREY);
    bb(x0 + 3.4, x0 + 8.6, fy, cy, nZ - 0.1, nZ + 0.1, GREY);
    bb(x0 + 10, x1, fy, cy, nZ - 0.1, nZ + 0.1, GREY);
    bb(x0 + 7.9, x0 + 8.1, fy, cy, nZ, z1, GREY); // briefing | lock-up
    for (const [xa, xb, z] of [[x0, x0 + 2, sZ], [x0 + 3.4, x1, sZ], [x0, x0 + 2, nZ], [x0 + 3.4, x0 + 8.6, nZ], [x0 + 10, x1, nZ]] as [number, number, number][]) bb(xa, xb, fy + 1.0, fy + 1.12, z - 0.11, z + 0.11, BLUE); // blue band
    // Front desk with the duty officer's monitors; a "May I help you?" sign.
    bb(x0 + 5.0, x0 + 5.7, fy, fy + 1.1, CZ - 2.4, CZ + 1.0, "#e9e5dc");
    bb(x0 + 4.95, x0 + 5.75, fy + 1.1, fy + 1.16, CZ - 2.45, CZ + 1.05, BLUE);
    for (const z of [CZ - 1.6, CZ + 0.2]) {
      bb(x0 + 5.6, x0 + 5.65, fy + 1.16, fy + 1.5, z - 0.25, z + 0.25, "#1a1d21");
      glow(0.01, 0.28, 0.44, x0 + 5.58, fy + 1.33, z);
    }
    bb(x0 + 4.9, x0 + 4.95, fy + 1.2, fy + 1.6, CZ - 1.0, CZ - 0.2, BLUE);
    // Waiting benches along the west wall, the notice board above.
    for (const z of [CZ + 2.4, CZ - 3.0]) {
      bb(x0 + 0.2, x0 + 0.7, fy + 0.42, fy + 0.48, z - 0.9, z + 0.9, "#8a96a6");
      for (const o of [-0.7, 0.7]) bb(x0 + 0.25, x0 + 0.65, fy, fy + 0.42, z + o - 0.04, z + o + 0.04, "#3a3d42");
    }
    const board = canvasTex((c, w, h) => {
      c.fillStyle = "#c79a5a";
      c.fillRect(0, 0, w, h);
      const notes: [string, string][] = [
        ["MISSING", "#ffffff"],
        ["WANTED", "#ffe9a8"],
        ["DIAL 112", "#d8ecff"],
        ["CYBER CRIME\n1930", "#e9ffd8"],
        ["LOST & FOUND", "#ffffff"],
        ["SAFE CITY", "#ffd8e0"],
      ];
      notes.forEach(([t, col], i) => {
        const x = 14 + (i % 3) * 164, y = 14 + Math.floor(i / 3) * 118;
        c.fillStyle = col;
        c.fillRect(x, y, 150, 104);
        c.fillStyle = "#c3262d";
        c.beginPath();
        c.arc(x + 75, y + 6, 5, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = "#1a1a1a";
        c.font = "bold 18px system-ui, sans-serif";
        c.textAlign = "center";
        t.split("\n").forEach((ln, k) => c.fillText(ln, x + 75, y + 34 + k * 22));
        if (i < 2) {
          c.fillStyle = "#9aa3ad";
          c.fillRect(x + 50, y + 54, 50, 42);
        }
      });
    }, 512, 256);
    if (board) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.0), new THREE.MeshStandardMaterial({ map: board, roughness: 0.8 }));
      m.position.set(x0 + 0.02, fy + 1.7, CZ - 0.3 + 3.0);
      m.rotation.y = Math.PI / 2;
      this.group.add(m);
    }
    // Control room: the CCTV video wall (3 × 5 screens) and a curved row of consoles.
    const vw = canvasTex((c, w, h) => {
      const cols = 5, rows = 3, cw = w / cols, ch = h / rows;
      let s = 7;
      const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < cols; i++)
        for (let j = 0; j < rows; j++) {
          const x = i * cw, y = j * ch;
          const g = c.createLinearGradient(x, y, x, y + ch);
          g.addColorStop(0, j === 1 && i === 2 ? "#3a1a1a" : "#1d2a33");
          g.addColorStop(1, "#46525a");
          c.fillStyle = g;
          c.fillRect(x + 2, y + 2, cw - 4, ch - 4);
          // A street in perspective, cars as blocks.
          c.strokeStyle = "rgba(220,230,240,0.5)";
          c.beginPath();
          c.moveTo(x + cw * 0.15, y + ch);
          c.lineTo(x + cw * 0.45, y + ch * 0.35);
          c.moveTo(x + cw * 0.85, y + ch);
          c.lineTo(x + cw * 0.55, y + ch * 0.35);
          c.stroke();
          for (let k = 0; k < 3; k++) {
            c.fillStyle = ["#c3262d", "#f2f2f2", "#f2c230", "#2f5e7a"][Math.floor(r() * 4)];
            c.fillRect(x + cw * (0.3 + r() * 0.4), y + ch * (0.5 + r() * 0.4), 10 + r() * 8, 7);
          }
          c.fillStyle = "#7dff9a";
          c.font = "11px monospace";
          c.fillText(`CAM ${String(i + j * cols + 1).padStart(2, "0")} · NT-${100 + Math.floor(r() * 90)}`, x + 6, y + 14);
          if (j === 1 && i === 2) {
            c.strokeStyle = "#ff3b3b";
            c.lineWidth = 3;
            c.strokeRect(x + 4, y + 4, cw - 8, ch - 8);
            c.fillStyle = "#ff3b3b";
            c.fillText("● ALERT", x + cw - 62, y + 14);
          }
        }
    }, 1024, 432);
    this.screens = new THREE.MeshBasicMaterial({ map: vw ?? null, color: vw ? "#ffffff" : "#2a4a66", toneMapped: false });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 3.1 * (432 / 1024) * (7.4 / 3.1)), this.screens);
    wall.position.set((x0 + x1) / 2 + 1, fy + 1.85, z0 + 0.03);
    this.group.add(wall);
    bb((x0 + x1) / 2 + 1 - 3.8, (x0 + x1) / 2 + 1 + 3.8, fy + 0.15, fy + 3.3, z0, z0 + 0.02, "#111317");
    for (let k = 0; k < 4; k++) {
      const x = x0 + 4.2 + k * 2.2, z = z0 + 3.3 + Math.abs(k - 1.5) * 0.35;
      bb(x - 1.0, x + 1.0, fy, fy + 0.75, z - 0.4, z + 0.4, DESK);
      bb(x - 1.05, x + 1.05, fy + 0.75, fy + 0.8, z - 0.45, z + 0.45, "#2b2e33");
      for (const o of [-0.45, 0.45]) {
        bb(x + o - 0.3, x + o + 0.3, fy + 0.85, fy + 1.25, z - 0.32, z - 0.28, "#1a1d21");
        glow(0.54, 0.34, 0.01, x + o, fy + 1.05, z - 0.27);
      }
      bb(x - 0.25, x + 0.25, fy + 0.45, fy + 0.5, z + 0.55, z + 1.05, "#2b2e33"); // chairs
      bb(x - 0.25, x + 0.25, fy + 0.5, fy + 1.1, z + 1.0, z + 1.06, "#2b2e33");
    }
    // Briefing room: the city map on the north wall, rows of chairs facing it, a lectern.
    const map = canvasTex((c, w, h) => {
      c.fillStyle = "#e8eef2";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#9fc8e8";
      c.fillRect(0, h * 0.72, w, h * 0.28);
      c.strokeStyle = "#ffffff";
      c.lineWidth = 10;
      for (let k = 1; k < 6; k++) {
        c.beginPath();
        c.moveTo((k * w) / 6, 0);
        c.lineTo((k * w) / 6, h * 0.72);
        c.stroke();
      }
      for (let k = 1; k < 4; k++) {
        c.beginPath();
        c.moveTo(0, (k * h * 0.72) / 4);
        c.lineTo(w, (k * h * 0.72) / 4);
        c.stroke();
      }
      for (const [x, y, col] of [[0.3, 0.3, "#c3262d"], [0.62, 0.5, "#1e3f86"], [0.8, 0.2, "#c3262d"], [0.45, 0.6, "#2f8f3a"]] as [number, number, string][]) {
        c.fillStyle = col;
        c.beginPath();
        c.arc(x * w, y * h, 12, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = "#1e3f86";
      c.font = "bold 30px system-ui, sans-serif";
      c.fillText("NEW TOWN · BEAT MAP", 20, 40);
    }, 512, 320);
    if (map) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.1), new THREE.MeshStandardMaterial({ map, roughness: 0.7 }));
      m.position.set(x0 + 3.9, fy + 1.75, z1 - 0.03);
      m.rotation.y = Math.PI;
      this.group.add(m);
    }
    for (let row = 0; row < 3; row++)
      for (let k = 0; k < 4; k++) {
        const x = x0 + 1.6 + k * 1.15, z = z1 - 2.8 - row * 1.1;
        bb(x - 0.22, x + 0.22, fy + 0.42, fy + 0.47, z - 0.22, z + 0.22, BLUE);
        bb(x - 0.22, x + 0.22, fy + 0.47, fy + 0.95, z - 0.25, z - 0.21, BLUE);
        bb(x - 0.03, x + 0.03, fy, fy + 0.42, z - 0.03, z + 0.03, "#3a3d42");
      }
    bb(x0 + 6.6, x0 + 7.2, fy, fy + 1.15, z1 - 1.6, z1 - 1.1, "#6b4a33"); // lectern
    // Lock-up: two cells along the north wall behind steel bars, a bench in each.
    const cz = z1 - 2.6;
    for (let x = x0 + 8.3; x < x1 - 0.1; x += 0.14) S.push(tint(at(new THREE.CylinderGeometry(0.022, 0.022, cy - fy, 6), x, (fy + cy) / 2, cz), "#4a4f57"));
    bb(x0 + 8.1, x1, fy + 0.05, fy + 0.11, cz - 0.05, cz + 0.05, "#4a4f57");
    bb(x0 + 8.1, x1, cy - 0.12, cy - 0.06, cz - 0.05, cz + 0.05, "#4a4f57");
    const mid = (x0 + 8.1 + x1) / 2;
    bb(mid - 0.08, mid + 0.08, fy, cy, cz, z1, GREY);
    for (const cx of [(x0 + 8.1 + mid) / 2, (mid + x1) / 2]) bb(cx - 1.0, cx + 1.0, fy + 0.4, fy + 0.46, z1 - 0.6, z1 - 0.1, "#8a96a6");
    this.cellAt = new THREE.Vector3((x0 + 8.1 + mid) / 2, fy, z1 - 0.45);
    this.deskAt = new THREE.Vector3(x0 + 6.2, fy, CZ - 0.7);
    this.consoleAt = [new THREE.Vector3(x0 + 4.2 + 0 * 2.2, fy, z0 + 3.3 + 1.5 * 0.35 + 0.75), new THREE.Vector3(x0 + 4.2 + 2 * 2.2, fy, z0 + 3.3 + 0.5 * 0.35 + 0.75)];
  }
  private cellAt = new THREE.Vector3();
  private deskAt = new THREE.Vector3();
  private consoleAt: THREE.Vector3[] = [];

  /** The police helicopter: white and blue, POLICE on the tail boom, skids, rotors. */
  private buildHeli() {
    const P: Part[] = [];
    const ell = (c: string, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
      const g = new THREE.SphereGeometry(1, 20, 14);
      g.scale(sx, sy, sz);
      P.push(tint(at(g, x, y, z), c));
    };
    ell("#f4f6f8", 0, 1.25, 0.2, 0.95, 0.95, 2.0); // cabin
    ell("#1e3f86", 0, 0.95, 0.2, 0.97, 0.55, 2.02); // blue lower half
    const boom = new THREE.CylinderGeometry(0.18, 0.32, 4.4, 12);
    boom.rotateX(Math.PI / 2);
    P.push(tint(at(boom, 0, 1.45, -3.4), "#f4f6f8"));
    P.push(tint(at(new THREE.BoxGeometry(0.08, 1.2, 0.7), 0, 2.0, -5.4), "#1e3f86")); // fin
    P.push(tint(at(new THREE.BoxGeometry(1.6, 0.06, 0.45), 0, 1.5, -5.0), "#1e3f86")); // stabiliser
    for (const s of [-1, 1]) {
      P.push(tint(at(new THREE.BoxGeometry(0.08, 0.08, 3.2), s * 0.9, 0.08, 0.2), "#2b2e33")); // skids
      for (const z of [-0.6, 1.0]) P.push(tint(at(new THREE.BoxGeometry(0.06, 0.75, 0.06), s * 0.75, 0.45, z), "#2b2e33"));
    }
    P.push(tint(at(new THREE.CylinderGeometry(0.22, 0.3, 0.45, 12), 0, 2.3, 0.1), "#2b2e33")); // mast
    const body = new THREE.Mesh(mergeParts(P), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.3 }));
    body.castShadow = true;
    this.heli.add(body);
    const glass = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.86, 0.75, 1.1), new THREE.MeshPhysicalMaterial({ color: "#1a2a3a", roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.85 }));
    glass.rotation.x = Math.PI / 2.4;
    glass.position.set(0, 1.35, 1.1);
    this.heli.add(glass);
    const tex = canvasTex((c, w, h) => {
      c.fillStyle = "#f4f6f8";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#1e3f86";
      c.font = "bold 70px system-ui, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("POLICE", w / 2, h / 2);
    }, 512, 128);
    if (tex)
      for (const s of [-1, 1]) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.45), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }));
        m.position.set(s * 0.3, 1.45, -3.0);
        m.rotation.y = (s * Math.PI) / 2;
        this.heli.add(m);
      }
    // Main rotor (4 blades) and tail rotor.
    const bladeMat = new THREE.MeshStandardMaterial({ color: "#2b2e33", roughness: 0.6 });
    for (let k = 0; k < 4; k++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.04, 0.28).translate(2.6, 0, 0), bladeMat);
      b.rotation.y = (k * Math.PI) / 2;
      this.rotor.add(b);
    }
    this.rotor.position.set(0, 2.58, 0.1);
    this.heli.add(this.rotor);
    for (let k = 0; k < 2; k++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.2, 0.12), bladeMat);
      b.rotation.x = (k * Math.PI) / 2;
      this.tailRotor.add(b);
    }
    this.tailRotor.position.set(0.12, 2.0, -5.4);
    this.heli.add(this.tailRotor);
    // Searchlight under the nose (on during night patrols).
    this.heliBeamMat = this.beamMat.clone();
    this.heliBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 7, 60, 20, 1, true).translate(0, -30, 0).rotateX(0.35), this.heliBeamMat);
    this.heliBeam.position.set(0, 0.5, 1.6);
    this.heli.add(this.heliBeam);
    this.heli.position.copy(this.pad);
    this.heli.rotation.y = Math.PI / 2;
    this.group.add(this.heli);
    Object.assign(this.heliState, { x: this.pad.x, y: this.pad.y, z: this.pad.z });
  }

  private people(r: Rect, bays: number[], bayX: number, CZ: number, bx0: number) {
    const { x0, x1, z0, z1, y } = YARD;
    const cap = peakedCap();
    const capMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
    const skins = ["#c98e66", "#d9a77e", "#b77b56", "#e0b08a", "#a8704c", "#cf9b74", "#d3a07a"];
    const add = (name: string, rank: string, path: [number, number][], speed: number, doing: string, i: number, look: Partial<AvatarLook> = {}, o: { y?: number; state?: AvatarState; cap?: boolean; ry?: number } = {}) => {
      const a = new Avatar({ look: { ...UNIFORM, skin: skins[i % skins.length], hair: "#18110c", beard: "#18110c", beardOn: i % 3 === 0, ...look } });
      if (o.cap !== false) a.joint("head")?.add(new THREE.Mesh(cap, capMat));
      a.root.position.set(path[0][0], o.y ?? y, path[0][1]);
      if (o.ry !== undefined) a.root.rotation.y = o.ry;
      a.update(0.016, speed ? "walk" : o.state ?? "idle", 0, 0);
      this.group.add(a.root);
      this.officers.push({ name, rank, avatar: a, path, s: (i * 7.3) % 20, speed, pause: 0, doing, state: o.state });
    };
    const street = r.x0 - 2.2;
    add("Insp. Rathore", "Inspector", [[x0 + 1.5, z0 + 6], [x0 + 1.5, z1 - 4], [bayX - 3.2, z1 - 4], [bayX - 3.2, z0 + 6]], 1.25, "Yard round", 0);
    add("SI Kaur", "Sub-Inspector", [[street, r.z0 - 12], [street, r.z1 + 12]], 1.15, "Foot patrol · west street", 1);
    add("HC Yadav", "Head Constable", [[bayX - 3.0, bays[0]], [bayX - 3.0, bays[bays.length - 1]]], 1.0, "Checking the PCR cars", 2);
    add("Ct. Mehta", "Constable", [[r.x0 - 1.4, r.z1 + 1.6], [r.x1 + 4, r.z1 + 1.6]], 1.3, "Foot patrol · north pavement", 3);
    add("Ct. Thomas", "Constable", [[r.x0 + 2.4, CZ + 2.2]], 0, "Sentry at the gate", 4);
    add("ASI Khan", "Asst. Sub-Inspector", [[bayX - 3.4, bays[1] + 0.4]], 0, "Briefing the night shift", 5);
    add("Ct. Pillai", "Constable", [[bayX - 4.3, bays[1] - 0.3]], 0, "Briefing the night shift", 6);
    add("Ct. Rao", "Constable", [[bx0 - 3.2, CZ + 2.4]], 0, "On duty at the doors", 7);
    add("SI Verma", "Sub-Inspector", [[r.x0 - 1.4, r.z0 - 1.6], [r.x1 + 4, r.z0 - 1.6]], 1.2, "Foot patrol · south pavement", 8);
    // Inside: the duty officer at the front desk, two operators in the control room, a detainee in the lock-up.
    const fy = this.deskAt.y;
    add("HC Banerjee", "Head Constable", [[this.deskAt.x, this.deskAt.z]], 0, "Duty officer · front desk", 9, {}, { y: fy, ry: -Math.PI / 2 });
    add("Ct. D'Souza", "Constable", [[this.consoleAt[0].x, this.consoleAt[0].z]], 0, "Control room · CCTV", 10, { glasses: true }, { y: fy, state: "type", ry: Math.PI, cap: false });
    add("SI Nair", "Sub-Inspector", [[this.consoleAt[1].x, this.consoleAt[1].z]], 0, "Control room · radio dispatch", 11, { body: "female", hairStyle: "ponytail", beardOn: false }, { y: fy, state: "type", ry: Math.PI, cap: false });
    add("Detainee", "In custody", [[this.cellAt.x, this.cellAt.z]], 0, "Lock-up · cell 1", 12, { outfit: "hoodie", jacket: "#5a5f66", tee: "#e9e6df", jeans: "#2a3140", shoes: "#e8e8e8", hairStyle: "curly" }, { y: fy, state: "sit", ry: Math.PI, cap: false });
    // The K9 handler and his German shepherd walk the yard.
    add("Ct. Gill", "Constable · K9 unit", [[x0 + 3.5, CZ + 3.2], [bx0 - 2.5, CZ + 3.2]], 0.95, "K9 patrol · yard", 13);
    const dog = new Pet("dog", { outfit: true });
    this.group.add(dog.root);
    const handler = this.officers[this.officers.length - 1];
    dog.place(handler.avatar.root.position.x + 0.8, y, handler.avatar.root.position.z, 0);
    this.k9 = { dog, o: handler };
    const fx = (o: Officer, tx: number, tz: number) => (o.avatar.root.rotation.y = Math.atan2(tx - o.avatar.root.position.x, tz - o.avatar.root.position.z));
    const [, , , , sentry, khan, pillai, door] = this.officers;
    fx(sentry, r.x0 - 6, CZ);
    fx(khan, pillai.avatar.root.position.x, pillai.avatar.root.position.z);
    fx(pillai, khan.avatar.root.position.x, khan.avatar.root.position.z);
    fx(door, r.x0, CZ);
    void x1;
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
        a.update(dt, o.state ?? "idle", 0, 0);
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
    // The K9 dog trots at the handler's side.
    if (this.k9) {
      const h = this.k9.o.avatar.root;
      this.k9.dog.update(dt, { x: h.position.x, y: YARD.y, z: h.position.z, yaw: h.rotation.y, v: this.k9.o.pause > 0 ? 0 : this.k9.o.speed, state: this.k9.o.pause > 0 ? "idle" : "walk" });
    }
    this.heliStep(dt, night);
    // Rooftop searchlight sweeps at night; the video wall flickers.
    this.roofBeam.rotation.y += dt * 0.35;
    this.beamMat.opacity = Math.max(0, night - 0.25) * 0.16;
    if (this.screens) this.screens.color.setScalar(0.85 + Math.sin(this.t * 7.3) * 0.04 + Math.sin(this.t * 1.1) * 0.05);
    // The sentry lifts the boom for the foot patrol (and every couple of minutes for a car).
    const carTime = this.t % 120 < 8;
    const want = nearGate || carTime ? 1 : 0;
    this.boomUp += THREE.MathUtils.clamp(want - this.boomUp, -dt * 0.8, dt * 0.8);
    this.boom.rotation.x = -this.boomUp * 1.35;
  }

  /**
   * The helicopter's patrol: parked on the pad, spool up, lift off, circle New Town at
   * 45 m (searchlight on after dark), come back, land, wait, repeat.
   */
  private heliStep(dt: number, night: number) {
    const H = this.heliState, pad = this.pad, C = { x: 204, z: -110 }, ALT = 45;
    H.t += dt;
    const go = (phase: string) => ((H.phase = phase), (H.t = 0));
    const ease = (u: number) => u * u * (3 - 2 * u);
    let wantYaw = this.heli.rotation.y;
    if (H.phase === "parked") {
      H.spin = Math.max(0, H.spin - dt * 6);
      if (H.t > 150) go("spool");
    } else if (H.phase === "spool") {
      H.spin += (42 - H.spin) * Math.min(1, dt * 0.7);
      if (H.t > 6) go("takeoff");
    } else if (H.phase === "takeoff") {
      H.y = pad.y + ALT * ease(Math.min(1, H.t / 9));
      if (H.t > 9) ((H.ang = Math.atan2(H.z - C.z, H.x - C.x)), go("cruise"));
    } else if (H.phase === "cruise" || H.phase === "return") {
      const ret = H.phase === "return";
      if (!ret) H.ang += dt * 0.16;
      const tx = ret ? pad.x : C.x + Math.cos(H.ang) * 110, tz = ret ? pad.z : C.z + Math.sin(H.ang) * 110;
      const dx = tx - H.x, dz = tz - H.z, d = Math.hypot(dx, dz);
      const sp = Math.min(ret ? 16 : 24, d * 0.9 + 2);
      if (d > 0.2) {
        H.x += (dx / d) * sp * dt;
        H.z += (dz / d) * sp * dt;
        wantYaw = Math.atan2(dx, dz);
      }
      H.speed = sp;
      H.y += (pad.y + ALT - H.y) * Math.min(1, dt);
      if (!ret && H.t > 70) go("return");
      if (ret && d < 1.5) go("land");
    } else if (H.phase === "land") {
      H.y = pad.y + ALT * (1 - ease(Math.min(1, H.t / 10)));
      H.x += (pad.x - H.x) * Math.min(1, dt * 2);
      H.z += (pad.z - H.z) * Math.min(1, dt * 2);
      wantYaw = Math.PI / 2;
      if (H.t > 10) ((H.y = pad.y), (H.speed = 0), go("parked"));
    }
    let dy = wantYaw - this.heli.rotation.y;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.heli.rotation.y += THREE.MathUtils.clamp(dy, -dt * 0.8, dt * 0.8);
    const flying = H.phase === "cruise" || H.phase === "return";
    this.heli.rotation.x = THREE.MathUtils.lerp(this.heli.rotation.x, flying ? 0.12 : 0, Math.min(1, dt * 2));
    this.heli.rotation.z = THREE.MathUtils.lerp(this.heli.rotation.z, flying ? -THREE.MathUtils.clamp(dy, -0.5, 0.5) * 0.4 : 0, Math.min(1, dt * 2));
    this.heli.position.set(H.x, H.y, H.z);
    this.rotor.rotation.y += H.spin * dt;
    this.tailRotor.rotation.x += H.spin * 1.7 * dt;
    if (this.heliBeamMat) this.heliBeamMat.opacity = flying ? Math.max(0, night - 0.25) * 0.22 : 0;
  }

  private leg(seg: number[], d: number) {
    let k = 0;
    while (k < seg.length - 1 && d > seg[k]) d -= seg[k++];
    return k;
  }

  tracked() {
    const p = new THREE.Vector3();
    const H = this.heliState;
    const heli = {
      id: "police-heli",
      label: "Police helicopter · VT-NTP",
      icon: "🚁",
      group: "Patrol" as const,
      x: H.x,
      y: H.y,
      z: H.z,
      speedKmh: H.speed * 3.6,
      info: H.phase === "parked" ? "On the station helipad" : H.phase === "cruise" ? "Aerial patrol over New Town" : H.phase === "return" ? "Returning to base" : H.phase === "land" ? "Landing" : "Spooling up",
    };
    return [heli, ...this.officers.map((o, i) => {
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
    })];
  }
}

