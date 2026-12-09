/**
 * Walk-through interior of the heritage train's saloon coach, built in the
 * coach's own frame (front of the coach at x = 0, rear at x = −L, floor at
 * y = 1.15, centre line z = 0 — the same frame as the coach in world3d).
 *
 * A central aisle with a patterned runner, pairs of facing velvet seats by
 * every window, brass luggage racks, teak panelling, open windows looking out
 * over the city, end doors with glazed panels, ceiling lamps that come on at
 * dusk, and a few passengers (reading, on the phone, looking out).
 */
import * as THREE from "three";
import { Avatar, type AvatarState } from "./avatar3d";
import { canvasTexture } from "./parts";

export const COACH = { L: 10.5, floor: 1.15, halfW: 1.24, aisle: 0.36 };

const WIN_X = [0, 1, 2, 3, 4, 5].map((k) => -1.2 - k * 1.6);
const WIN = { w: 1.05, y0: 2.445, y1: 2.995 };

export class CoachInterior {
  group = new THREE.Group();
  private lamps: THREE.MeshBasicMaterial;
  private lit: THREE.MeshStandardMaterial[] = [];
  private people: { a: Avatar; state: AvatarState }[] = [];

  constructor() {
    const { L, floor: F, halfW } = COACH;
    const g = this.group;
    const std = (c: string, rough = 0.6, metal = 0, back = false) => {
      const m = new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
      if (back) m.side = THREE.BackSide;
      return m;
    };
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, ry = 0) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      mesh.rotation.y = ry;
      g.add(mesh);
      return mesh;
    };
    const teak = std("#6b3a1f", 0.45);
    const teakDark = std("#4a2614", 0.5);
    const brass = std("#c9a24a", 0.3, 0.9);
    const velvet = std("#2f5a3f", 0.95);
    const velvetDark = std("#24452f", 0.95);
    const cream = std("#efe6d2", 0.85, 0, true);

    // Floor and the patterned aisle runner.
    add(new THREE.BoxGeometry(L - 0.6, 0.04, halfW * 2), std("#3a2a20", 0.9), -L / 2, F + 0.02, 0);
    const runner = canvasTexture(256, 64, (c, w, h) => {
      c.fillStyle = "#7a1f24";
      c.fillRect(0, 0, w, h);
      c.strokeStyle = "#d9b56a";
      c.lineWidth = 3;
      c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = "#d9b56a";
      for (let x = 20; x < w; x += 32) {
        c.beginPath();
        c.moveTo(x, h / 2 - 10);
        c.lineTo(x + 10, h / 2);
        c.lineTo(x, h / 2 + 10);
        c.lineTo(x - 10, h / 2);
        c.closePath();
        c.fill();
      }
    });
    if (runner) {
      runner.wrapS = THREE.RepeatWrapping;
      runner.repeat.set(5, 1);
    }
    const rm = new THREE.Mesh(new THREE.PlaneGeometry(L - 1.0, 0.7), new THREE.MeshStandardMaterial({ map: runner ?? null, color: runner ? "#ffffff" : "#7a1f24", roughness: 0.95 }));
    rm.rotation.x = -Math.PI / 2;
    rm.position.set(-L / 2, F + 0.045, 0);
    g.add(rm);

    // Side walls (facing in): teak wainscot, window openings, piers, cream upper panel.
    for (const s of [-1, 1]) {
      const ry = s > 0 ? Math.PI : 0; // plane faces +z by default; flip for the far wall
      const z = s * halfW;
      const wall = (w: number, h: number, x: number, y: number, m: THREE.Material) => {
        const p = add(new THREE.PlaneGeometry(w, h), m, x, y, z, ry);
        return p;
      };
      const front = new THREE.MeshStandardMaterial({ color: "#6b3a1f", roughness: 0.45 });
      wall(L - 0.6, WIN.y0 - F, -L / 2, (F + WIN.y0) / 2, front);
      wall(L - 0.6, 3.3 - WIN.y1, -L / 2, (WIN.y1 + 3.3) / 2, new THREE.MeshStandardMaterial({ color: "#efe6d2", roughness: 0.85 }));
      // Piers between the windows.
      const edges = [-0.3, ...WIN_X.flatMap((x) => [x + WIN.w / 2, x - WIN.w / 2]), -L + 0.3];
      for (let k = 0; k < edges.length; k += 2) {
        const a = edges[k], b = edges[k + 1];
        if (a - b > 0.02) wall(a - b, WIN.y1 - WIN.y0, (a + b) / 2, (WIN.y0 + WIN.y1) / 2, front);
      }
      // Window frames (brass) and a faint pane, a sill, and a dado rail.
      for (const x of WIN_X) {
        for (const y of [WIN.y0, WIN.y1]) add(new THREE.BoxGeometry(WIN.w + 0.06, 0.04, 0.05), brass, x, y, z - s * 0.03);
        for (const dx of [-WIN.w / 2, WIN.w / 2]) add(new THREE.BoxGeometry(0.04, WIN.y1 - WIN.y0, 0.05), brass, x + dx, (WIN.y0 + WIN.y1) / 2, z - s * 0.03);
        add(new THREE.BoxGeometry(WIN.w + 0.1, 0.05, 0.14), teakDark, x, WIN.y0 - 0.03, z - s * 0.07);
        const pane = add(new THREE.PlaneGeometry(WIN.w, WIN.y1 - WIN.y0), new THREE.MeshStandardMaterial({ color: "#cfe3ee", roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }), x, (WIN.y0 + WIN.y1) / 2, z + s * 0.01, ry);
        pane.renderOrder = 2;
      }
      add(new THREE.BoxGeometry(L - 0.6, 0.05, 0.04), brass, -L / 2, 2.1, z - s * 0.02);
      // Luggage rack: two brass rails on brackets over the seats.
      for (const dz of [0.0, 0.22]) add(new THREE.BoxGeometry(L - 1.2, 0.025, 0.025), brass, -L / 2, 3.08, z - s * (0.25 + dz));
      for (let x = -0.9; x > -L + 0.8; x -= 1.6) add(new THREE.BoxGeometry(0.025, 0.12, 0.5), brass, x, 3.12, z - s * 0.28);
    }
    // Curved ceiling (inside of the roof) and a centre lamp line.
    const roof = new THREE.CylinderGeometry(1.42, 1.42, L - 0.6, 20, 1, true, 0.6, Math.PI - 1.2).rotateZ(Math.PI / 2);
    add(roof, cream, -L / 2, 2.3, 0);
    this.lamps = new THREE.MeshBasicMaterial({ color: "#fff1cf", toneMapped: false });
    for (let x = -1.3; x > -L + 1; x -= 2.6) {
      add(new THREE.SphereGeometry(0.12, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI), this.lamps, x, 3.66, 0);
      add(new THREE.CylinderGeometry(0.14, 0.14, 0.03, 12), brass, x, 3.68, 0);
    }
    // End bulkheads with a glazed door each.
    for (const [x, ry] of [[-0.3, -Math.PI / 2], [-L + 0.3, Math.PI / 2]] as [number, number][]) {
      for (const dz of [-0.85, 0.85]) add(new THREE.PlaneGeometry(0.8, 2.6), teak, x, F + 1.3, dz, ry);
      add(new THREE.PlaneGeometry(0.9, 0.55), teak, x, F + 2.35, 0, ry);
      const door = add(new THREE.PlaneGeometry(0.9, 2.05), teakDark, x + (ry < 0 ? -0.01 : 0.01), F + 1.02, 0, ry);
      door.renderOrder = 1;
      add(new THREE.PlaneGeometry(0.55, 0.6), new THREE.MeshStandardMaterial({ color: "#9fc3d6", roughness: 0.1, metalness: 0.2, emissive: "#3a5566", emissiveIntensity: 0.3 }), x + (ry < 0 ? -0.02 : 0.02), F + 1.55, 0, ry);
      add(new THREE.SphereGeometry(0.04, 8, 6), brass, x + (ry < 0 ? -0.04 : 0.04), F + 1.0, 0.33);
    }
    // Facing pairs of seats by each window, on both sides of the aisle.
    const seatW = halfW - COACH.aisle - 0.05;
    for (const s of [-1, 1]) {
      const zc = s * (COACH.aisle + seatW / 2 + 0.02);
      for (const x of WIN_X) {
        for (const face of [-1, 1]) {
          const sx = x + face * 0.55; // seat centre; face=+1 seat faces −x (back towards the window's +x side)
          add(new THREE.BoxGeometry(0.5, 0.14, seatW), velvet, sx, F + 0.42, zc);
          add(new THREE.BoxGeometry(0.46, 0.3, seatW - 0.06), teakDark, sx, F + 0.2, zc);
          add(new THREE.BoxGeometry(0.12, 0.62, seatW), velvetDark, sx + face * 0.27, F + 0.8, zc);
          add(new THREE.BoxGeometry(0.06, 0.08, seatW + 0.02), teak, sx + face * 0.27, F + 1.13, zc); // top rail
        }
        // A small table under the window.
        add(new THREE.BoxGeometry(0.42, 0.04, seatW * 0.7), teak, x, F + 0.72, s * (halfW - seatW * 0.35 - 0.02));
      }
    }
    // Passengers.
    const looks = [
      { skin: "#c68a5e", jacket: "#2b4f7a", tee: "#f2f2f2", jeans: "#2a3140", hairStyle: "quiff" as const },
      { skin: "#8d5a3b", jacket: "#7a2f2f", tee: "#e9dcc0", jeans: "#3a3a3a", hairStyle: "curly" as const },
      { skin: "#e0b08a", jacket: "#3e5b3a", tee: "#ffffff", jeans: "#4a3a2a", hairStyle: "quiff" as const },
      { skin: "#a86f4c", jacket: "#5a4a7a", tee: "#f2c230", jeans: "#2a3140", hairStyle: "curly" as const },
    ];
    const seats: [number, number, number, AvatarState][] = [
      [WIN_X[1] + 0.55, -1, 1, "read"],
      [WIN_X[1] - 0.55, -1, -1, "sit"],
      [WIN_X[3] + 0.55, 1, 1, "sitphone"],
      [WIN_X[4] - 0.55, -1, -1, "sit"],
    ];
    seats.forEach(([x, s, face, state], i) => {
      try {
        const a = new Avatar({ look: { outfit: "bomber", glasses: i % 2 === 0, beardOn: i === 1, ...looks[i] } });
        a.root.position.set(x - face * 0.02, F + 0.05, s * (COACH.aisle + seatW / 2 + 0.02));
        a.root.rotation.y = face > 0 ? -Math.PI / 2 : Math.PI / 2;
        a.update(0.016, state, 0, 0);
        g.add(a.root);
        this.people.push({ a, state });
      } catch {
        /* passengers are decoration */
      }
    });
    // Lamp-light at night: a warm lift on every interior finish (no extra scene
    // lights, so stepping in and out never recompiles the city's shaders).
    const set = new Set<THREE.MeshStandardMaterial>();
    g.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m && m.isMeshStandardMaterial && m.emissive && m.emissive.getHex() === 0 && !(o.parent && o.parent !== g)) set.add(m);
    });
    this.lit = [...set];
    for (const m of this.lit) m.emissive.set("#ffd9a0");
    g.visible = false;
  }

  /** Is (x, z) in coach-local space somewhere you can stand? (the aisle and the vestibule ends) */
  static clamp(x: number, z: number): [number, number] {
    const { L, aisle } = COACH;
    return [THREE.MathUtils.clamp(x, -L + 0.75, -0.75), THREE.MathUtils.clamp(z, -aisle + 0.12, aisle - 0.12)];
  }

  update(dt: number, night: number) {
    this.lamps.color.setRGB(1, 0.94, 0.8).multiplyScalar(0.6 + night * 1.6);
    for (const m of this.lit) m.emissiveIntensity = 0.05 + night * 0.3;
    for (const p of this.people) p.a.update(dt, p.state, 0, 0);
  }
}
