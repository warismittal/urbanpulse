/**
 * New Town Police Station, on its own block: a two-storey station building in
 * white and police blue (sign, blue lamps, glass doors, flag), a walled yard
 * with marked bays of PCR patrol cars and a police jeep (one car with its
 * light bar flashing), a gate with a boom barrier and sentry post, and
 * officers in khaki uniforms and peaked caps walking their beats round the
 * yard and along the street, or standing talking by the cars.
 */
import * as THREE from "three";
import { Avatar, type AvatarLook } from "./avatar3d";
import { at, tint, type Part } from "./parts";
import { buildVehicle, mergeParts } from "./vehicles";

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
    bb(x0, x1, y0 + 0.35, top, z0, z1, "#f2f0ea"); // body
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
    bb(x0 - 0.08, x0 + 0.02, y0 + 0.35, y0 + 3.0, CZ - 1.6, CZ + 1.6, "#9cc4e0");
    for (const z of [CZ - 1.6, CZ, CZ + 1.6]) bb(x0 - 0.12, x0 + 0.02, y0 + 0.35, y0 + 3.0, z - 0.05, z + 0.05, "#2a2e35");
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

  private people(r: Rect, bays: number[], bayX: number, CZ: number, bx0: number) {
    const { x0, x1, z0, z1, y } = YARD;
    const cap = peakedCap();
    const capMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
    const skins = ["#c98e66", "#d9a77e", "#b77b56", "#e0b08a", "#a8704c", "#cf9b74", "#d3a07a"];
    const add = (name: string, rank: string, path: [number, number][], speed: number, doing: string, i: number, look: Partial<AvatarLook> = {}) => {
      const a = new Avatar({ look: { ...UNIFORM, skin: skins[i % skins.length], hair: "#18110c", beard: "#18110c", beardOn: i % 3 === 0, ...look } });
      a.joint("head")?.add(new THREE.Mesh(cap, capMat));
      a.root.position.set(path[0][0], y, path[0][1]);
      a.update(0.016, speed ? "walk" : "idle", 0, 0);
      this.group.add(a.root);
      this.officers.push({ name, rank, avatar: a, path, s: (i * 7.3) % 20, speed, pause: 0, doing });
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

