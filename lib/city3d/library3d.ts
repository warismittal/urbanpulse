/**
 * The Grand Library: a neoclassical library on its own reclaimed square at the
 * south end of Museum Avenue (New Town's fourth avenue), reached by a drop-off
 * loop round a fountain.
 *
 * Outside: a raised podium with broad steps, an eight-column portico under a
 * pediment carrying "GRAND LIBRARY", tall arched windows, and a copper dome on
 * a colonnaded drum with a lantern.
 *
 * Inside (walk in through the great doors):
 *  - Entrance hall: marble floor, circulation desks, card-catalogue cabinets,
 *    a globe and a rare-manuscripts case.
 *  - The Rotunda Reading Room under the dome: three tiers of bookshelves round
 *    the walls with two gallery balconies, radial reading desks with green
 *    banker's lamps, a central enquiry desk, and the oculus of light above.
 *  - East and West stacks: rows of tall bookshelves with rolling ladders,
 *    reading carrels at the windows.
 *
 * Readers sit at the desks, a librarian works the enquiry desk and visitors
 * browse the stacks.
 */
import * as THREE from "three";
import { Avatar, type AvatarState } from "./avatar3d";
import { at, canvasTexture, tint, type Part } from "./parts";
import { mergeParts } from "./vehicles";

/** The library square: joins New Town's south edge, centred on the fourth avenue (x = 239). */
export const LIBRARY = { x0: 194, x1: 284, z0: -300, z1: -212, cx: 239, avenueX: 239 };

const STONE = "#e6d9bf";
const STONE2 = "#d4c4a4";
const COPPER = "#5f8f82";
const WOOD = "#5a3a24";
const WOOD2 = "#7a5233";
const GOLD = "#d4a548";
const FL = 1.2; // interior floor height (top of the podium)

const BOOK_COLS = ["#7a1f22", "#1f3b6e", "#2f5e3e", "#8a5a1f", "#3b2a1c", "#5b3f8c", "#a3772c", "#264a4a", "#6b2e3a", "#c2a878", "#2b2e33", "#9b3a22"];

function bookTexture() {
  return canvasTexture(512, 512, (c, w, h) => {
    let s = 17;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    c.fillStyle = "#3a2516";
    c.fillRect(0, 0, w, h);
    const rows = 4, rh = h / rows;
    for (let row = 0; row < rows; row++) {
      let x = 2;
      const y1 = (row + 1) * rh - 10;
      while (x < w - 4) {
        const bw = 7 + r() * 13, bh = rh * (0.62 + r() * 0.3);
        const col = BOOK_COLS[Math.floor(r() * BOOK_COLS.length)];
        c.fillStyle = col;
        if (r() < 0.06 && x < w - 40) {
          // A leaning book.
          c.save();
          c.translate(x + bw, y1);
          c.rotate(-0.25);
          c.fillRect(-bw, -bh, bw, bh);
          c.restore();
          x += bw + 8;
          continue;
        }
        c.fillRect(x, y1 - bh, bw, bh);
        c.fillStyle = "rgba(255,255,255,0.12)";
        c.fillRect(x + 1, y1 - bh, 2, bh);
        c.fillStyle = r() < 0.5 ? "#d4a548" : "rgba(240,230,200,0.7)";
        c.fillRect(x + 1, y1 - bh * 0.82, bw - 2, 2);
        c.fillRect(x + 1, y1 - bh * 0.25, bw - 2, 2);
        x += bw + 0.6;
      }
      c.fillStyle = "#5a3a24"; // the shelf board
      c.fillRect(0, y1, w, 10);
      c.fillStyle = "#2a1a10";
      c.fillRect(0, y1 + 8, w, 2);
    }
  });
}

export class GrandLibrary {
  group = new THREE.Group();
  meshes: THREE.Mesh[] = [];
  private readers: { a: Avatar; state: AvatarState; path?: [number, number][]; s: number; sp: number }[] = [];
  private lampMat: THREE.MeshBasicMaterial;
  private winMat: THREE.MeshBasicMaterial;
  private oculus: THREE.MeshBasicMaterial;
  private water: THREE.MeshStandardMaterial | null = null;
  private t = 0;

  /** Reading chairs at the radial desks you can sit in (E) to read; NPC readers take a few. */
  readonly seats: { x: number; z: number; yaw: number; y: number; taken?: boolean }[] = [];
  /** Where the stacks are (E there to browse the shelves). */
  readonly shelves: { x: number; z: number }[] = [];
  /** Where to stand (for "Go to"). */
  readonly spots = {
    steps: { x: LIBRARY.cx, z: -238, yaw: Math.PI },
    hall: { x: LIBRARY.cx, z: -252, yaw: Math.PI },
    rotunda: { x: LIBRARY.cx, z: -259, yaw: Math.PI },
    stacks: { x: 216, z: -273.7, yaw: -Math.PI / 2 },
    desks: { x: LIBRARY.cx + 4.4, z: -270, yaw: Math.PI / 2 },
  };

  constructor() {
    const { x0, x1, z0, z1, cx } = LIBRARY;
    const S: Part[] = []; // stone / wood / cloth (solid)
    const Sd: Part[] = []; // decorative, not collidable (overhead, thin)
    const M: Part[] = []; // brass, gold, copper (solid)
    const Gr: Part[] = []; // ground: grass
    const Pv: Part[] = []; // ground: paving
    const As: Part[] = []; // ground: asphalt
    const Fl: Part[] = []; // interior floor (marble, collidable)
    const Bk: Part[] = []; // book faces (texture)
    const Lm: Part[] = []; // green lamp glow
    const Wn: Part[] = []; // window glow
    const box = (a: Part[], w: number, h: number, d: number, x: number, y: number, z: number, c: string, ry = 0) => {
      const g = new THREE.BoxGeometry(w, h, d);
      if (ry) g.rotateY(ry);
      a.push(tint(at(g, x, y, z), c));
    };
    const bb = (a: Part[], xa: number, xb: number, ya: number, yb: number, za: number, zb: number, c: string) => box(a, xb - xa, yb - ya, zb - za, (xa + xb) / 2, (ya + yb) / 2, (za + zb) / 2, c);
    const cyl = (a: Part[], rt: number, rb: number, h: number, x: number, y: number, z: number, c: string, seg = 20) => a.push(tint(at(new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z), c));
    /** A book face: a plane of shelved books, UVs scaled so the spines stay the right size. */
    const books = (w: number, h: number, x: number, y: number, z: number, ry: number) => {
      const g = new THREE.PlaneGeometry(w, h);
      const uv = g.getAttribute("uv") as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / 1.6) + x * 0.37, uv.getY(i) * (h / 2.0));
      g.rotateY(ry);
      Bk.push(tint(at(g, x, y, z), "#ffffff"));
    };

    /* ------------------------------------------------- the square */
    const wall = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 12, z1 - z0), new THREE.MeshStandardMaterial({ name: "m_seawall", color: "#b3ada1", roughness: 0.95 }));
    wall.position.set((x0 + x1) / 2, -6.05, (z0 + z1) / 2);
    wall.receiveShadow = true;
    this.group.add(wall);
    bb(Gr, x0 + 0.2, x1 - 0.2, -0.05, 0.05, z0 + 0.2, z1, "#5f8a45");
    // Promenade round the edge, and railings (open on the New Town side).
    for (const [xa, xb, za, zb] of [
      [x0, x1, z0, z0 + 5],
      [x0, x0 + 5, z0, z1],
      [x1 - 5, x1, z0, z1],
    ])
      bb(Pv, xa, xb, 0.02, 0.12, za, zb, "#cfc8b8");
    const rail = (ax: number, az: number, bx: number, bz: number) => {
      const len = Math.hypot(bx - ax, bz - az), ry = -Math.atan2(bz - az, bx - ax);
      box(S, len, 0.08, 0.08, (ax + bx) / 2, 1.15, (az + bz) / 2, "#ffffff", ry);
      for (let k = 0; k <= len; k += 2.5) box(S, 0.08, 1.1, 0.08, ax + ((bx - ax) * k) / len, 0.6, az + ((bz - az) * k) / len, "#ffffff");
    };
    rail(x0 + 0.3, z0 + 0.3, x1 - 0.3, z0 + 0.3);
    rail(x0 + 0.3, z0 + 0.3, x0 + 0.3, z1 - 0.3);
    rail(x1 - 0.3, z0 + 0.3, x1 - 0.3, z1 - 0.3);
    // The avenue continues south into a drop-off loop round a fountain.
    const loopZ = -228;
    bb(As, cx - 5, cx + 5, 0.0, 0.14, loopZ, z1 - 1, "#3b3d42");
    bb(As, cx - 5, cx + 5, 0.0, 0.2, z1 - 1, z1 + 6.2, "#3b3d42"); // across New Town's promenade
    bb(As, cx - 13, cx + 13, 0.0, 0.14, loopZ - 8, loopZ + 6, "#3b3d42");
    for (const s of [-1, 1]) {
      bb(Pv, cx + s * 5, cx + s * 8, 0.02, 0.24, loopZ + 6, z1 + 6.2, "#cfc8b8");
      bb(Pv, cx + s * 13, cx + s * 30, 0.02, 0.24, loopZ - 8, loopZ + 6, "#cfc8b8");
    }
    // Fountain island: a stone basin, a three-tier fountain, and its water.
    cyl(S, 5.2, 5.4, 0.6, cx, 0.3, loopZ - 1, STONE2, 40);
    cyl(Gr, 4.6, 4.6, 0.66, cx, 0.3, loopZ - 1, "#5f8a45", 40);
    cyl(S, 3.2, 3.3, 0.8, cx, 0.4, loopZ - 1, STONE, 36);
    cyl(S, 0.5, 0.7, 2.6, cx, 1.3, loopZ - 1, STONE, 20);
    cyl(S, 1.6, 1.0, 0.3, cx, 2.7, loopZ - 1, STONE, 28);
    cyl(S, 0.3, 0.4, 1.4, cx, 3.5, loopZ - 1, STONE, 16);
    cyl(S, 0.8, 0.5, 0.2, cx, 4.2, loopZ - 1, STONE, 20);
    this.water = new THREE.MeshStandardMaterial({ color: "#5aa6c8", roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.85 });
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(3.05, 3.05, 0.05, 36), this.water);
    pool.position.set(cx, 0.75, loopZ - 1);
    this.group.add(pool);
    const jets = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 1.4, 1.6, 16, 1, true), new THREE.MeshBasicMaterial({ color: "#cfeaf5", transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
    jets.position.set(cx, 3.6, loopZ - 1);
    this.group.add(jets);
    // Forecourt paving, planters and lamps.
    bb(Pv, x0 + 5, x1 - 5, 0.02, 0.2, -244, loopZ - 8, "#d9d1c0");
    for (const s of [-1, 1]) {
      for (const k of [0, 1, 2]) {
        const px = cx + s * (17 + k * 8), pz = -240;
        bb(S, px - 1.3, px + 1.3, 0.2, 0.9, pz - 1.3, pz + 1.3, STONE2);
        for (let q = 0; q < 5; q++) S.push(tint(at(new THREE.SphereGeometry(0.5, 10, 8), px + Math.cos(q * 1.3) * 0.6, 1.2 + (q % 2) * 0.3, pz + Math.sin(q * 1.3) * 0.6), q % 2 ? "#3a5a26" : "#2e4d22"));
      }
    }

    /* ------------------------------------------------- the building */
    const bx0 = cx - 30, bx1 = cx + 30, bzF = -248, bzB = -292; // walls (front at bzF)
    const TOP = 15.2;
    // Podium and the broad steps up to the portico.
    bb(S, bx0 - 1, bx1 + 1, 0, FL, bzB - 1, bzF + 4.2, STONE2);
    for (let k = 0; k < 4; k++) bb(S, cx - 17, cx + 17, 0, 0.3 * (k + 1), bzF + 4.2 + (3 - k) * 0.6, bzF + 4.2 + (4 - k) * 0.6, STONE);
    // Interior floor (marble).
    bb(Fl, bx0 + 0.5, bx1 - 0.5, FL - 0.02, FL + 0.02, bzB + 0.5, bzF - 0.5, "#e9e3d6");
    // Outer walls with the three great doorways in front; windows painted on.
    const W = 0.9;
    const wallRun = (xa: number, xb: number, za: number, zb: number, h = TOP) => bb(S, xa, xb, FL, h, za, zb, STONE);
    wallRun(bx0, bx1, bzB, bzB + W); // back
    wallRun(bx0, bx0 + W, bzB, bzF); // west
    wallRun(bx1 - W, bx1, bzB, bzF); // east
    const doors: [number, number][] = [[cx - 8, 3], [cx, 4.4], [cx + 8, 3]];
    let fx = bx0;
    for (const [dx, dw] of doors) {
      wallRun(fx, dx - dw / 2, bzF - W, bzF);
      bb(S, dx - dw / 2, dx + dw / 2, FL + 6.4, TOP, bzF - W, bzF, STONE); // over the door
      // Door leaves standing open, bronze.
      for (const s of [-1, 1]) box(M, 0.12, 6.2, dw / 2, dx + s * (dw / 2 + 0.06), FL + 3.1, bzF - W - dw / 4 - 0.1, "#6b4a2a");
      // Fanlight and keystone.
      const fan = new THREE.CircleGeometry(dw / 2, 24, 0, Math.PI);
      Wn.push(tint(at(fan, dx, FL + 6.4, bzF + 0.02), "#ffffff"));
      box(Sd, 0.6, 0.9, 0.3, dx, FL + 6.4 + dw / 2 + 0.2, bzF + 0.12, STONE2);
      fx = dx + dw / 2;
    }
    wallRun(fx, bx1, bzF - W, bzF);
    // Cornice round the roofline, and the roof deck (open over the rotunda, where the dome rises).
    const rq0 = cx - 16.2, rq1 = cx + 16.2, rz0 = -286.2, rz1 = -253.8; // square round the rotunda
    for (const [xa, xb, za, zb] of [
      [bx0 - 0.4, bx1 + 0.4, bzF - 1.2, bzF + 0.4],
      [bx0 - 0.4, bx1 + 0.4, bzB - 0.4, bzB + 1.2],
      [bx0 - 0.4, bx0 + 1.2, bzB, bzF],
      [bx1 - 1.2, bx1 + 0.4, bzB, bzF],
    ])
      bb(S, xa, xb, TOP, TOP + 0.6, za, zb, STONE2);
    for (const [xa, xb, za, zb] of [
      [bx0, bx1, rz1, bzF],
      [bx0, bx1, bzB, rz0],
      [bx0, rq0, rz0, rz1],
      [rq1, bx1, rz0, rz1],
    ])
      bb(S, xa, xb, TOP + 0.6, TOP + 1.0, za, zb, "#bdb3a0");
    for (let x = bx0 + 1; x < bx1; x += 0.9) for (const z of [bzF + 0.1, bzB - 0.1]) cyl(Sd, 0.12, 0.16, 0.8, x, TOP + 1.0, z, STONE, 8);
    // Tall arched windows along the sides and back (glowing at night).
    const win = (x: number, z: number, ry: number) => {
      const g = new THREE.PlaneGeometry(2.2, 6.5);
      g.rotateY(ry);
      Wn.push(tint(at(g, x, FL + 6.2, z), "#ffffff"));
      const arch = new THREE.CircleGeometry(1.1, 16, 0, Math.PI);
      arch.rotateY(ry);
      Wn.push(tint(at(arch, x, FL + 9.45, z), "#ffffff"));
      const surround = new THREE.BoxGeometry(2.8, 0.4, 0.3);
      surround.rotateY(ry);
      Sd.push(tint(at(surround, x - Math.sin(ry) * 0.05, FL + 2.85, z - Math.cos(ry) * 0.05), STONE2));
    };
    for (let z = bzF - 5; z > bzB + 3; z -= 7) {
      win(bx0 - 0.02, z, -Math.PI / 2);
      win(bx1 + 0.02, z, Math.PI / 2);
    }
    for (let x = bx0 + 5; x < bx1 - 3; x += 7) if (Math.abs(x - cx) > 14) win(x, bzB - 0.02, Math.PI);
    // Portico: eight columns, entablature and the pediment with the name.
    const pz = bzF + 2.6;
    for (let k = 0; k < 8; k++) {
      const x = cx - 14 + k * 4;
      cyl(S, 0.75, 0.85, 0.5, x, FL + 0.25, pz, STONE2, 24);
      cyl(S, 0.62, 0.7, TOP - FL - 1.6, x, FL + 0.5 + (TOP - FL - 1.6) / 2, pz, STONE, 24);
      for (let f = 0; f < 12; f++) {
        const a = (f / 12) * Math.PI * 2;
        box(Sd, 0.06, TOP - FL - 2.2, 0.06, x + Math.cos(a) * 0.64, FL + 0.8 + (TOP - FL - 2.2) / 2, pz + Math.sin(a) * 0.64, STONE2); // fluting
      }
      cyl(S, 0.95, 0.68, 0.7, x, TOP - 0.75, pz, STONE2, 24); // capital
      bb(S, x - 1.0, x + 1.0, TOP - 0.4, TOP - 0.1, pz - 1.0, pz + 1.0, STONE2); // abacus
    }
    bb(S, cx - 16, cx + 16, TOP - 0.1, TOP + 1.4, bzF - 0.2, pz + 1.3, STONE);
    const ped = new THREE.Shape();
    ped.moveTo(-16.5, 0);
    ped.lineTo(16.5, 0);
    ped.lineTo(0, 4.6);
    ped.lineTo(-16.5, 0);
    const pg = new THREE.ExtrudeGeometry(ped, { depth: 3.6, bevelEnabled: false });
    pg.translate(0, 0, -3.6);
    S.push(tint(at(pg, cx, TOP + 1.4, pz + 1.4), STONE2));
    const tymp = new THREE.Shape();
    tymp.moveTo(-14.5, 0.4);
    tymp.lineTo(14.5, 0.4);
    tymp.lineTo(0, 3.9);
    const tg = new THREE.ShapeGeometry(tymp);
    Sd.push(tint(at(tg, cx, TOP + 1.4, pz + 1.43), "#cbbd9c"));
    const frieze = canvasTexture(2048, 160, (c, w, h) => {
      c.fillStyle = "#e6d9bf";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#3b2a1c";
      c.font = `700 ${h * 0.58}px 'Cinzel', 'Trajan Pro', Georgia, serif`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("G R A N D   L I B R A R Y", w / 2, h * 0.54);
      c.font = `${h * 0.2}px Georgia, serif`;
      c.fillText("· KNOWLEDGE IS FREEDOM ·", w / 2, h * 0.9);
    });
    const fm = new THREE.Mesh(new THREE.PlaneGeometry(30, 1.4), new THREE.MeshStandardMaterial({ map: frieze, color: frieze ? "#ffffff" : STONE, roughness: 0.7 }));
    fm.position.set(cx, TOP + 0.65, pz + 1.32);
    this.group.add(fm);
    // Banners between the columns.
    const banner = (t1: string, t2: string, col: string) =>
      canvasTexture(256, 768, (c, w, h) => {
        c.fillStyle = col;
        c.fillRect(0, 0, w, h);
        c.fillStyle = "#f3e6c4";
        c.textAlign = "center";
        c.font = `700 ${w * 0.17}px Georgia, serif`;
        t1.split(" ").forEach((wd, i) => c.fillText(wd, w / 2, h * 0.2 + i * w * 0.22));
        c.font = `${w * 0.09}px Georgia, serif`;
        c.fillText(t2, w / 2, h * 0.86);
        c.strokeStyle = GOLD;
        c.lineWidth = 6;
        c.strokeRect(10, 10, w - 20, h - 20);
      });
    const bans = [banner("READ THE WORLD", "open 8 am – 10 pm", "#7a1f22"), banner("RARE BOOKS EXHIBITION", "east stacks", "#1f3b6e")];
    for (const [k, s] of [[0, -1], [1, 1]] as [number, number][]) {
      const t = bans[k];
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 5.4), new THREE.MeshStandardMaterial({ map: t, color: t ? "#ffffff" : "#7a1f22", side: THREE.DoubleSide, roughness: 0.8 }));
      m.position.set(cx + s * 10, TOP - 4, pz);
      this.group.add(m);
    }

    /* ------------------------------------------------- the dome */
    const rcz = -270, R = 15; // rotunda centre and inner radius
    const DY = TOP + 1; // drum base
    // Drum base: a ring (open in the middle so the inner dome shows from below), filling the
    // corners of the roof square too.
    Sd.push(tint(at(new THREE.CylinderGeometry(R + 2.2, R + 2.2, 1.0, 56, 1, true), cx, DY + 0.5, rcz), STONE2));
    {
      const ring = new THREE.RingGeometry(R + 0.4, R + 2.2, 56);
      ring.rotateX(-Math.PI / 2);
      Sd.push(tint(at(ring, cx, DY + 1.0, rcz), STONE2));
      const sq = new THREE.Shape();
      sq.moveTo(rq0, -rz0);
      sq.lineTo(rq1, -rz0);
      sq.lineTo(rq1, -rz1);
      sq.lineTo(rq0, -rz1);
      sq.lineTo(rq0, -rz0);
      const hole = new THREE.Path();
      hole.absarc(cx, -rcz, R + 0.4, 0, Math.PI * 2, false);
      sq.holes.push(hole);
      const g = new THREE.ShapeGeometry(sq, 48);
      g.rotateX(-Math.PI / 2);
      Sd.push(tint(at(g, 0, TOP + 0.98, 0), "#bdb3a0"));
    }
    // Drum: a colonnade round a glazed wall, then the copper dome and lantern.
    const drumH = 6.5;
    const drum = new THREE.CylinderGeometry(R + 1, R + 1, drumH, 56, 1, true);
    Sd.push(tint(at(drum, cx, DY + 1 + drumH / 2, rcz), STONE));
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2;
      cyl(Sd, 0.38, 0.42, drumH, cx + Math.cos(a) * (R + 1.9), DY + 1 + drumH / 2, rcz + Math.sin(a) * (R + 1.9), STONE, 12);
      const g = new THREE.PlaneGeometry(1.8, 4.2);
      g.rotateY(-a + Math.PI / 2);
      Wn.push(tint(at(g, cx + Math.cos(a + Math.PI / 28) * (R + 1.02), DY + 1 + drumH / 2, rcz + Math.sin(a + Math.PI / 28) * (R + 1.02)), "#ffffff"));
    }
    Sd.push(tint(at(new THREE.CylinderGeometry(R + 2.4, R + 2.4, 0.8, 56, 1, true), cx, DY + 1 + drumH + 0.4, rcz), STONE2));
    const dome = new THREE.SphereGeometry(R + 1.6, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2);
    dome.scale(1, 0.9, 1);
    Sd.push(tint(at(dome, cx, DY + 1 + drumH + 0.8, rcz), COPPER));
    for (let k = 0; k < 16; k++) {
      // Gilded ribs down the dome.
      const a = (k / 16) * Math.PI * 2;
      const pts: THREE.Vector3[] = [];
      for (let q = 0; q <= 10; q++) {
        const u = (q / 10) * (Math.PI / 2);
        pts.push(new THREE.Vector3(cx + Math.cos(a) * Math.cos(u) * (R + 1.65), DY + 1 + drumH + 0.8 + Math.sin(u) * (R + 1.65) * 0.9, rcz + Math.sin(a) * Math.cos(u) * (R + 1.65)));
      }
      for (let q = 0; q < 10; q++) {
        const d = new THREE.Vector3().subVectors(pts[q + 1], pts[q]);
        const g = new THREE.CylinderGeometry(0.12, 0.12, d.length(), 5);
        g.translate(0, d.length() / 2, 0);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
        Sd.push(tint(at(g, pts[q].x, pts[q].y, pts[q].z), GOLD));
      }
    }
    const lantY = DY + 1 + drumH + 0.8 + (R + 1.6) * 0.9;
    cyl(Sd, 2.2, 2.4, 0.5, cx, lantY, rcz, STONE2, 24);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      cyl(Sd, 0.18, 0.18, 2.6, cx + Math.cos(a) * 1.8, lantY + 1.5, rcz + Math.sin(a) * 1.8, STONE, 8);
    }
    cyl(Wn, 1.6, 1.6, 2.4, cx, lantY + 1.5, rcz, "#ffffff", 16);
    const cap = new THREE.SphereGeometry(2.3, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    Sd.push(tint(at(cap, cx, lantY + 2.8, rcz), COPPER));
    cyl(Sd, 0.08, 0.15, 2.4, cx, lantY + 5.1, rcz, GOLD, 8);
    Sd.push(tint(at(new THREE.SphereGeometry(0.35, 12, 8), cx, lantY + 4.2, rcz), GOLD));

    /* ------------------------------------------------- inside */
    // Entrance hall: circulation desks either side, catalogue cabinets, a globe, the manuscripts case.
    const hallZ = -252;
    for (const s of [-1, 1]) {
      const dx = cx + s * 9;
      bb(S, dx - 3, dx + 3, FL, FL + 1.05, hallZ - 0.6, hallZ + 0.6, WOOD);
      bb(M, dx - 3.05, dx + 3.05, FL + 1.05, FL + 1.1, hallZ - 0.65, hallZ + 0.65, GOLD);
      for (let k = 0; k < 3; k++) {
        bb(S, dx - 2 + k * 2 - 0.25, dx - 2 + k * 2 + 0.25, FL + 1.1, FL + 1.45, hallZ - 0.2, hallZ - 0.15, "#1a1d21"); // monitors
        Wn.push(tint(at(new THREE.PlaneGeometry(0.42, 0.28), dx - 2 + k * 2, FL + 1.3, hallZ - 0.14), "#ffffff"));
      }
      // Card catalogue cabinets along the side walls.
      for (let k = 0; k < 3; k++) {
        const cx2 = cx + s * (20 + k * 2.2);
        bb(S, cx2 - 1, cx2 + 1, FL, FL + 1.6, bzF - W - 1.5, bzF - W - 0.6, WOOD2);
        for (let r = 0; r < 6; r++) for (let q = 0; q < 4; q++) box(M, 0.12, 0.05, 0.03, cx2 - 0.75 + q * 0.5, FL + 0.25 + r * 0.24, bzF - W - 0.6 + 0.01, GOLD);
      }
    }
    // A great globe on a brass stand.
    cyl(M, 0.5, 0.7, 0.1, cx - 5, FL + 0.05, -257, GOLD, 24);
    cyl(M, 0.06, 0.06, 1.1, cx - 5, FL + 0.6, -257, GOLD, 8);
    {
      const gt = canvasTexture(512, 256, (c, w, h) => {
        c.fillStyle = "#c9b98a";
        c.fillRect(0, 0, w, h);
        c.fillStyle = "#8a6a3a";
        let s = 5;
        const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
        for (let k = 0; k < 14; k++) {
          c.beginPath();
          const x = r() * w, y = h * 0.2 + r() * h * 0.6;
          c.ellipse(x, y, 20 + r() * 60, 12 + r() * 40, r() * 3, 0, Math.PI * 2);
          c.fill();
        }
        c.strokeStyle = "rgba(60,40,20,0.4)";
        for (let k = 1; k < 12; k++) {
          c.beginPath();
          c.moveTo((k * w) / 12, 0);
          c.lineTo((k * w) / 12, h);
          c.stroke();
        }
      });
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.75, 32, 20), new THREE.MeshStandardMaterial({ map: gt, color: gt ? "#ffffff" : "#c9b98a", roughness: 0.5 }));
      globe.position.set(cx - 5, FL + 1.9, -257);
      globe.rotation.z = 0.41;
      this.group.add(globe);
      const ring = new THREE.TorusGeometry(0.85, 0.03, 6, 40);
      ring.rotateY(Math.PI / 2);
      M.push(tint(at(ring, cx - 5, FL + 1.9, -257), GOLD));
    }
    // Rare manuscripts case.
    bb(S, cx + 3.8, cx + 6.2, FL, FL + 0.9, -258, -256.6, WOOD);
    bb(S, cx + 3.85, cx + 6.15, FL + 0.9, FL + 0.93, -257.95, -256.65, "#3d0f2e");
    for (let k = 0; k < 2; k++) {
      const g = new THREE.BoxGeometry(0.9, 0.03, 0.6);
      g.rotateX(-0.15);
      Sd.push(tint(at(g, cx + 4.4 + k * 1.2, FL + 0.97, -257.3), "#e8dcc0"));
    }
    const caseGlass: Part[] = [];
    box(caseGlass, 2.35, 0.6, 1.35, cx + 5, FL + 1.25, -257.3, "#ffffff");

    // The Rotunda: wall ring with openings north (to the hall) and east / west (to the stacks).
    const opens = [Math.PI / 2, 0, Math.PI]; // north (+z), east (+x), west (-x)
    const isOpen = (a: number) => opens.some((o) => Math.abs(Math.atan2(Math.sin(a - o), Math.cos(a - o))) < 0.14);
    const SEG = 64;
    for (let k = 0; k < SEG; k++) {
      const a = ((k + 0.5) / SEG) * Math.PI * 2;
      const wx = cx + Math.cos(a) * (R + 0.5), wz = rcz + Math.sin(a) * (R + 0.5);
      const segW = (2 * Math.PI * (R + 0.5)) / SEG + 0.05;
      if (isOpen(a)) {
        box(S, segW, TOP - FL - 6.5, 1.0, wx, FL + 6.5 + (TOP - FL - 6.5) / 2, wz, STONE, -a + Math.PI / 2);
        continue;
      }
      box(S, segW, TOP - FL, 1.0, wx, FL + (TOP - FL) / 2, wz, STONE, -a + Math.PI / 2);
      // Three tiers of shelves round the wall (books facing in).
      for (const [y0, hh] of [[FL + 0.1, 4.2], [FL + 5.4, 3.6], [FL + 9.6, 3.4]]) {
        const bx = cx + Math.cos(a) * (R - 0.05), bz = rcz + Math.sin(a) * (R - 0.05);
        books(segW, hh, bx, y0 + hh / 2, bz, -a - Math.PI / 2);
        box(y0 < FL + 1 ? S : Sd, segW, 0.12, 0.5, cx + Math.cos(a) * (R - 0.2), y0 + hh + 0.06, rcz + Math.sin(a) * (R - 0.2), WOOD, -a + Math.PI / 2);
      }
    }
    // The rotunda wall continues up the drum inside; its glowing windows are on the drum.
    // Two gallery balconies with brass railings (overhead: not collidable).
    for (const y of [FL + 5.2, FL + 9.4]) {
      const ring = new THREE.RingGeometry(R - 1.6, R, 64);
      ring.rotateX(-Math.PI / 2);
      Sd.push(tint(at(ring, cx, y, rcz), WOOD2));
      const under = new THREE.RingGeometry(R - 1.6, R, 64);
      under.rotateX(Math.PI / 2);
      Sd.push(tint(at(under, cx, y - 0.25, rcz), "#4a2f1d"));
      const edge = new THREE.CylinderGeometry(R - 1.6, R - 1.6, 0.25, 64, 1, true);
      Sd.push(tint(at(edge, cx, y - 0.125, rcz), GOLD));
      const railT = new THREE.TorusGeometry(R - 1.6, 0.04, 6, 96);
      railT.rotateX(Math.PI / 2);
      Sd.push(tint(at(railT, cx, y + 1.0, rcz), GOLD));
      for (let k = 0; k < 96; k++) {
        const a = (k / 96) * Math.PI * 2;
        box(Sd, 0.04, 1.0, 0.04, cx + Math.cos(a) * (R - 1.6), y + 0.5, rcz + Math.sin(a) * (R - 1.6), GOLD);
      }
    }
    // Spiral stair to the galleries (decorative).
    for (let k = 0; k < 28; k++) {
      const a = Math.PI * 1.25 + k * 0.22, rr = R - 2.4;
      const g = new THREE.BoxGeometry(1.4, 0.08, 0.5);
      g.rotateY(-a);
      Sd.push(tint(at(g, cx + Math.cos(a) * rr, FL + 0.2 + k * 0.33, rcz + Math.sin(a) * rr), WOOD2));
    }
    cyl(Sd, 0.12, 0.12, 9.6, cx + Math.cos(Math.PI * 1.25 + 3) * (R - 2.4), FL + 4.8, rcz + Math.sin(Math.PI * 1.25 + 3) * (R - 2.4), GOLD, 8);
    // Inner dome (coffered) with the glowing oculus.
    const coffer = canvasTexture(256, 256, (c, w, h) => {
      c.fillStyle = "#efe6d0";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#d6c6a0";
      c.fillRect(w * 0.12, h * 0.12, w * 0.76, h * 0.76);
      c.fillStyle = "#c2ad80";
      c.fillRect(w * 0.24, h * 0.24, w * 0.52, h * 0.52);
      c.fillStyle = GOLD;
      c.beginPath();
      c.arc(w / 2, h / 2, w * 0.07, 0, Math.PI * 2);
      c.fill();
    });
    if (coffer) {
      coffer.wrapS = coffer.wrapT = THREE.RepeatWrapping;
      coffer.repeat.set(28, 8);
    }
    const inner = new THREE.Mesh(new THREE.SphereGeometry(R + 0.4, 48, 18, 0, Math.PI * 2, 0.16, Math.PI / 2 - 0.16), new THREE.MeshStandardMaterial({ map: coffer, color: coffer ? "#ffffff" : "#efe6d0", side: THREE.BackSide, roughness: 0.8 }));
    inner.scale.set(1, 0.85, 1);
    inner.position.set(cx, TOP + 0.5, rcz);
    this.group.add(inner);
    const drumIn = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.4, R + 0.4, 0.6, 48, 1, true), new THREE.MeshStandardMaterial({ color: STONE, side: THREE.BackSide }));
    drumIn.position.set(cx, TOP + 0.2, rcz);
    this.group.add(drumIn);
    this.oculus = new THREE.MeshBasicMaterial({ color: "#fff3d6", toneMapped: false });
    const ocu = new THREE.Mesh(new THREE.CircleGeometry(2.4, 32), this.oculus);
    ocu.rotation.x = Math.PI / 2;
    ocu.position.set(cx, TOP + 0.5 + (R + 0.4) * 0.85 * Math.cos(0.16) + 0.02, rcz);
    this.group.add(ocu);
    // Enquiry desk in the middle: a ring of dark wood with a gap facing the doors.
    for (let k = 0; k < 20; k++) {
      const a = (k / 20) * Math.PI * 2;
      if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.4) continue;
      box(S, 1.0, 1.05, 0.6, cx + Math.cos(a) * 3, FL + 0.52, rcz + Math.sin(a) * 3, WOOD, -a + Math.PI / 2);
      box(M, 1.02, 0.05, 0.64, cx + Math.cos(a) * 3, FL + 1.07, rcz + Math.sin(a) * 3, GOLD, -a + Math.PI / 2);
    }
    cyl(S, 0.6, 0.6, 0.9, cx, FL + 0.45, rcz, WOOD2, 20);
    // Radial reading desks with green lamps and chairs (aisles to the openings left clear).
    const deskAngles: number[] = [];
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2 + Math.PI / 16;
      if (opens.some((o) => Math.abs(Math.atan2(Math.sin(a - o), Math.cos(a - o))) < 0.3)) continue;
      deskAngles.push(a);
      const r0 = 5.6, r1 = 11.4, rm = (r0 + r1) / 2, L = r1 - r0;
      const dx = cx + Math.cos(a) * rm, dz = rcz + Math.sin(a) * rm;
      box(S, L, 0.08, 1.2, dx, FL + 0.76, dz, WOOD2, -a);
      box(S, L - 0.4, 0.7, 0.12, dx, FL + 0.38, dz, WOOD, -a);
      box(Sd, L - 0.2, 0.3, 0.06, dx, FL + 0.95, dz, WOOD, -a); // centre divider
      for (let q = 0; q < 3; q++) {
        const rr = r0 + 1 + q * 2;
        const lx = cx + Math.cos(a) * rr, lz = rcz + Math.sin(a) * rr;
        cyl(M, 0.012, 0.012, 0.38, lx, FL + 0.99, lz, GOLD, 6);
        const shade = new THREE.CylinderGeometry(0.06, 0.13, 0.12, 12, 1, true);
        Lm.push(tint(at(shade, lx, FL + 1.2, lz), "#ffffff"));
        for (const sd of [-1, 1]) {
          const px = lx - Math.sin(a) * sd * 0.95, pz = lz + Math.cos(a) * sd * 0.95;
          this.seats.push({ x: px, z: pz, yaw: Math.atan2(lx - px, lz - pz), y: FL });
          box(S, 0.45, 0.06, 0.45, px, FL + 0.46, pz, "#6b2e3a", -a);
          box(Sd, 0.45, 0.5, 0.06, px - Math.sin(a) * sd * 0.22, FL + 0.75, pz + Math.cos(a) * sd * 0.22, WOOD, -a);
          for (const o of [-0.18, 0.18]) box(Sd, 0.04, 0.44, 0.04, px + Math.cos(a) * o, FL + 0.22, pz + Math.sin(a) * o, WOOD, -a);
          // A few open books on the desk.
          if ((k + q + sd) % 3 === 0) box(Sd, 0.34, 0.02, 0.24, lx - Math.sin(a) * sd * 0.3, FL + 0.81, lz + Math.cos(a) * sd * 0.3, "#f0e6cc", -a);
        }
      }
    }

    // East and West stacks: rows of tall shelves, rolling ladders, carrels at the windows.
    for (const s of [-1, 1]) {
      const wx0 = s < 0 ? bx0 + W : cx + R + 1.5, wx1 = s < 0 ? cx - R - 1.5 : bx1 - W;
      for (const [za, zb] of [
        [-262, -272],
        [-275.5, -285.5],
      ]) {
        for (let x = wx0 + 2.2; x < wx1 - 2.4; x += 2.6) {
          this.shelves.push({ x, z: (za + zb) / 2 });
          bb(S, x - 0.35, x + 0.35, FL, FL + 4.6, za > zb ? zb : za, za > zb ? za : zb, WOOD);
          for (const sd of [-1, 1]) books(Math.abs(zb - za) - 0.2, 4.3, x + sd * 0.36, FL + 2.3, (za + zb) / 2, (sd * Math.PI) / 2);
          bb(Sd, x - 0.4, x + 0.4, FL + 4.6, FL + 4.75, Math.min(za, zb) - 0.05, Math.max(za, zb) + 0.05, WOOD2);
        }
        // A rolling ladder against one stack.
        const lx = wx0 + 2.2 + 2.6 + 0.6;
        for (const o of [-0.25, 0.25]) {
          const g = new THREE.BoxGeometry(0.05, 4.5, 0.05);
          g.rotateZ(-0.2 * s);
          Sd.push(tint(at(g, lx, FL + 2.25, (za + zb) / 2 + o), WOOD2));
        }
        for (let r = 0; r < 10; r++) box(Sd, 0.05, 0.04, 0.5, lx + s * 0.2 * (r / 10 - 0.5), FL + 0.3 + r * 0.42, (za + zb) / 2, WOOD2);
      }
      // Reading carrels under the windows.
      for (let z = -262; z > -288; z -= 7) {
        const x = s < 0 ? bx0 + W + 0.6 : bx1 - W - 0.6;
        bb(S, x - 0.5, x + 0.5, FL + 0.72, FL + 0.78, z - 0.9, z + 0.9, WOOD2);
        bb(S, x - 0.5, x + 0.5, FL, FL + 0.72, z - 0.85, z - 0.8, WOOD);
        bb(S, x - 0.5, x + 0.5, FL, FL + 0.72, z + 0.8, z + 0.85, WOOD);
        cyl(M, 0.012, 0.012, 0.36, x, FL + 0.96, z - 0.6, GOLD, 6);
        Lm.push(tint(at(new THREE.CylinderGeometry(0.06, 0.13, 0.12, 12, 1, true), x, FL + 1.16, z - 0.6), "#ffffff"));
      }
      // Wing ceiling (not collidable).
      const ceil = new THREE.Mesh(new THREE.PlaneGeometry(wx1 - wx0, 34), new THREE.MeshStandardMaterial({ color: "#efe6d0", roughness: 0.9, side: THREE.DoubleSide }));
      ceil.rotation.x = Math.PI / 2;
      ceil.position.set((wx0 + wx1) / 2, TOP - 0.05, -274);
      this.group.add(ceil);
      // Signs over the openings.
      const sign = canvasTexture(512, 128, (c, w, h) => {
        c.fillStyle = "#3b2a1c";
        c.fillRect(0, 0, w, h);
        c.strokeStyle = GOLD;
        c.lineWidth = 5;
        c.strokeRect(8, 8, w - 16, h - 16);
        c.fillStyle = "#f3e6c4";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.font = `700 ${h * 0.4}px Georgia, serif`;
        c.fillText(s < 0 ? "WEST STACKS" : "EAST STACKS", w / 2, h * 0.42);
        c.font = `${h * 0.18}px Georgia, serif`;
        c.fillText(s < 0 ? "history · literature · the arts" : "science · law · rare books", w / 2, h * 0.76);
      });
      const sm = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), new THREE.MeshStandardMaterial({ map: sign, color: sign ? "#ffffff" : "#3b2a1c", side: THREE.DoubleSide }));
      sm.position.set(cx + s * (R + 1.05), FL + 7.2, rcz);
      sm.rotation.y = Math.PI / 2;
      this.group.add(sm);
    }
    // Entrance-hall ceiling (not collidable) and chandeliers.
    {
      const ceil = new THREE.Mesh(new THREE.PlaneGeometry(bx1 - bx0 - 2, 8), new THREE.MeshStandardMaterial({ map: coffer, color: coffer ? "#ffffff" : "#efe6d0", roughness: 0.85, side: THREE.DoubleSide }));
      ceil.rotation.x = Math.PI / 2;
      ceil.position.set(cx, TOP - 0.05, bzF - 4.5);
      this.group.add(ceil);
      for (const x of [cx - 12, cx, cx + 12]) {
        cyl(Sd, 0.02, 0.02, 3, x, TOP - 1.5, bzF - 4.5, GOLD, 4);
        const ring = new THREE.TorusGeometry(0.9, 0.05, 6, 24);
        ring.rotateX(Math.PI / 2);
        Sd.push(tint(at(ring, x, TOP - 3, bzF - 4.5), GOLD));
        for (let k = 0; k < 8; k++) Lm.push(tint(at(new THREE.SphereGeometry(0.12, 8, 6), x + Math.cos(k * 0.785) * 0.9, TOP - 2.85, bzF - 4.5 + Math.sin(k * 0.785) * 0.9), "#ffffff"));
      }
    }
    // Lamps on the forecourt.
    for (const s of [-1, 1])
      for (const z of [-236, -222]) {
        cyl(S, 0.12, 0.16, 4.2, cx + s * 8.5, 2.1, z, "#2b2d31", 10);
        Lm.push(tint(at(new THREE.SphereGeometry(0.32, 12, 8), cx + s * 8.5, 4.4, z), "#ffffff"));
      }

    /* ------------------------------------------------- build */
    const mk = (parts: Part[], mat: THREE.Material, name: string, solid: boolean, shadow = true) => {
      if (!parts.length) return;
      const m = new THREE.Mesh(mergeParts(parts), mat);
      m.name = name;
      m.castShadow = shadow;
      m.receiveShadow = true;
      this.group.add(m);
      if (solid) this.meshes.push(m);
    };
    const std = (name: string, rough: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ name, vertexColors: true, roughness: rough, ...extra });
    mk(Gr, std("lib_grass", 0.95), "lib_grass", true, false);
    mk(Pv, std("lib_pavement", 0.85), "lib_pavement", true, false);
    mk(As, std("lib_asphalt", 0.85), "lib_asphalt", true, false);
    mk(Fl, std("lib_marble", 0.2), "lib_marble", true, false);
    mk(S, std("lib_stone", 0.75), "lib_stone", true);
    mk(Sd, std("lib_trim", 0.7, { side: THREE.DoubleSide }), "lib_trim", false);
    mk(M, std("lib_brass", 0.3, { metalness: 0.85 }), "lib_brass", true);
    const bt = bookTexture();
    if (bt) bt.wrapS = bt.wrapT = THREE.RepeatWrapping;
    mk(Bk, new THREE.MeshStandardMaterial({ name: "lib_books", map: bt, color: bt ? "#ffffff" : "#7a1f22", roughness: 0.85 }), "lib_books", false, false);
    this.lampMat = new THREE.MeshBasicMaterial({ color: "#7dffa0", toneMapped: false, side: THREE.DoubleSide });
    mk(Lm, this.lampMat, "lib_lamps", false, false);
    this.winMat = new THREE.MeshBasicMaterial({ color: "#ffe2a8", toneMapped: false, side: THREE.DoubleSide });
    mk(Wn, this.winMat, "lib_windows", false, false);
    mk(caseGlass, new THREE.MeshPhysicalMaterial({ color: "#e6f3f7", roughness: 0.04, transparent: true, opacity: 0.18, depthWrite: false }), "lib_glass", true, false);

    /* ------------------------------------------------- people */
    const skins = ["#e0b08a", "#c98e66", "#f0c8a8", "#a8704c", "#d9a77e", "#8d5a3c"];
    const tops = ["#2f5e7a", "#c8102e", "#e9e6df", "#3e7a35", "#f2c230", "#5b3f8c", "#1d1d22"];
    let i = 0;
    const person = (x: number, z: number, ry: number, state: AvatarState, path?: [number, number][], female = false) => {
      const a = new Avatar({
        look: female
          ? { body: "female", outfit: "dress", dress: { hem: 0.42, flare: 0.14, sleeve: i % 2 ? "short" : "puff" }, jacket: tops[i % tops.length], trim: "#f4f1ea", skin: skins[i % skins.length], hairStyle: i % 2 ? "long" : "ponytail", glasses: i % 3 === 0, beardOn: false }
          : { outfit: i % 2 ? "bomber" : "hoodie", glasses: i % 3 === 0, beardOn: i % 4 === 1, skin: skins[i % skins.length], jacket: tops[i % tops.length], tee: tops[(i + 2) % tops.length], jeans: i % 2 ? "#2a3140" : "#5a4636", hairStyle: i % 2 ? "curly" : "quiff" },
      });
      a.root.position.set(x, FL, z);
      a.root.rotation.y = ry;
      a.update(0.016, state, 0, 0);
      this.group.add(a.root);
      this.readers.push({ a, state, path, s: i * 4.1, sp: 0.9 + (i % 3) * 0.15 });
      i++;
    };
    // Readers at the radial desks (seated, reading).
    deskAngles.forEach((a, k) => {
      if (k % 2) return;
      const rr = 5.6 + 1 + (k % 3) * 2, sd = k % 4 ? 1 : -1;
      const lx = cx + Math.cos(a) * rr, lz = rcz + Math.sin(a) * rr;
      const px = lx - Math.sin(a) * sd * 0.95, pz = lz + Math.cos(a) * sd * 0.95;
      person(px, pz, Math.atan2(lx - px, lz - pz), "read", undefined, k % 3 === 0);
      for (const st of this.seats) if (Math.hypot(st.x - px, st.z - pz) < 0.1) st.taken = true;
    });
    person(cx, rcz - 3.6, 0, "type"); // librarian at the enquiry desk
    person(cx + 9, hallZ - 1.1, 0, "type", undefined, true); // at the circulation desk
    // Browsers walking the stacks and the hall.
    person(217.6, -273.7, 0, "walk", [[217.6, -273.7], [208.2 + 4, -273.7]]);
    person(cx + R + 4, -274, 0, "walk", [[cx + R + 4, -274], [bx1 - 3, -274]], true);
    person(cx - 14, -250, 0, "walk", [[cx - 14, -250], [cx + 14, -250]]);
  }

  /** The night level makes the windows and lamps glow; readers breathe, browsers wander. */
  update(dt: number, night: number) {
    this.t += dt;
    this.lampMat.color.setRGB(0.35, 1, 0.55).multiplyScalar(0.55 + night * 0.9);
    this.winMat.color.setRGB(1, 0.86, 0.6).multiplyScalar(0.12 + night * 1.25);
    this.oculus.color.setRGB(1, 0.95, 0.84).multiplyScalar(1.15 - night * 0.6);
    if (this.water) this.water.color.setHSL(0.55, 0.45, 0.48 + Math.sin(this.t * 1.7) * 0.02);
    for (const r of this.readers) {
      if (!r.path) {
        r.a.update(dt, r.state, 0, 0);
        continue;
      }
      const [[x0, z0], [x1, z1]] = r.path;
      const L = Math.hypot(x1 - x0, z1 - z0);
      r.s = (r.s + dt * r.sp) % (2 * L);
      const back = r.s > L;
      const f = back ? 2 - r.s / L : r.s / L;
      r.a.root.position.set(x0 + (x1 - x0) * f, FL, z0 + (z1 - z0) * f);
      const want = Math.atan2((x1 - x0) * (back ? -1 : 1), (z1 - z0) * (back ? -1 : 1));
      let d = want - r.a.root.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      r.a.root.rotation.y += THREE.MathUtils.clamp(d, -dt * 3, dt * 3);
      r.a.update(dt, "walk", r.sp, 0);
    }
  }
}
