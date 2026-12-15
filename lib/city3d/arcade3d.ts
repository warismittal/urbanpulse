/**
 * Waris Game Zone: a neon arcade on its own pier off New Town's south promenade.
 *
 *  - A dark hall with a glowing grid floor, neon strips and a big LED wall that plays a light show.
 *  - Six racing cabinets with bucket seats, wheels and animated screens: sit in one (E) to play
 *    Pulse Racer.
 *  - Four digital chess tables (the board is the table top): sit (E) to play chess.
 *  - A snack bar, a claw machine, an air-hockey table, and regulars playing.
 *
 * `stations` lists where you can sit and play; the ride opens the matching game.
 */
import * as THREE from "three";
import { at, canvasTexture, tint } from "./parts";
import { mergeParts } from "./vehicles";
import { Avatar, type AvatarLook } from "./avatar3d";

export const GAMEZONE = { x0: 292, x1: 336, z0: -264, z1: -220, bridge: { x: 314, z0: -212 } };
const Y = 0.12;
const B = { cx: 314, cz: -244, w: 34, d: 26, h: 7 };

export interface Station {
  kind: "racing" | "chess";
  x: number;
  z: number;
  /** The way you face when seated. */
  yaw: number;
  y: number;
  label: string;
}

export class GameZone {
  group = new THREE.Group();
  meshes: THREE.Mesh[] = [];
  stations: Station[] = [];
  spots = { door: { x: B.cx, z: B.cz + B.d / 2 + 4, yaw: Math.PI }, hall: { x: B.cx, z: B.cz + 4, yaw: Math.PI } };
  private screens: { tex: THREE.CanvasTexture; draw: (g: CanvasRenderingContext2D, t: number) => void }[] = [];
  private neon: THREE.MeshBasicMaterial[] = [];
  private t = 0;
  private drawT = 0;
  private players: { a: Avatar; state: "racing" | "chess" | "walk"; path?: [number, number][]; s?: number }[] = [];

  constructor() {
    this.group.name = "game-zone";
    const { x0, x1, z0, z1 } = GAMEZONE;
    const P: Record<string, THREE.BufferGeometry[]> = { deck: [], wall: [], dark: [], metal: [], seat: [], wood: [], glass: [], red: [] };
    const box = (k: string, w: number, h: number, d: number, x: number, y: number, z: number, c: string, ry = 0) => {
      const g = new THREE.BoxGeometry(w, h, d);
      if (ry) g.rotateY(ry);
      P[k].push(tint(at(g, x, y, z), c));
    };
    // Pier and bridge.
    const pier = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 12, z1 - z0), new THREE.MeshStandardMaterial({ color: "#8e8a84", roughness: 0.95 }));
    pier.position.set((x0 + x1) / 2, -6 + Y - 0.1, (z0 + z1) / 2);
    this.group.add(pier);
    box("deck", x1 - x0, 0.1, z1 - z0, (x0 + x1) / 2, Y - 0.05, (z0 + z1) / 2, "#3a3d44");
    const bz0 = GAMEZONE.bridge.z0, bx = GAMEZONE.bridge.x;
    box("deck", 5, 0.25, z1 - bz0 + 0.6, bx, Y - 0.12, (bz0 + z1) / 2 - 0.3, "#55585f");
    for (const s of [-1, 1]) {
      box("metal", 0.08, 1.05, z1 - bz0, bx + s * 2.45, Y + 0.5, (bz0 + z1) / 2, "#c9ced6");
      box("metal", 0.06, 0.06, z1 - bz0, bx + s * 2.45, Y + 1.05, (bz0 + z1) / 2, "#e8ecf2");
    }
    // The hall: walls with a glass front and a door in the middle.
    const { cx, cz, w, d, h } = B;
    const fz = cz + d / 2, bzw = cz - d / 2, lx = cx - w / 2, rx = cx + w / 2;
    box("wall", w, h, 0.4, cx, Y + h / 2, bzw, "#1e1f26");
    box("wall", 0.4, h, d, lx, Y + h / 2, cz, "#1e1f26");
    box("wall", 0.4, h, d, rx, Y + h / 2, cz, "#1e1f26");
    for (const s of [-1, 1]) {
      const segW = w / 2 - 2.2;
      box("wall", segW, 1.0, 0.4, cx + s * (2.2 + segW / 2), Y + 0.5, fz, "#1e1f26"); // plinth
      box("glass", segW, h - 1.6, 0.08, cx + s * (2.2 + segW / 2), Y + 1 + (h - 1.6) / 2, fz, "#2a4058");
      box("wall", segW, 0.6, 0.4, cx + s * (2.2 + segW / 2), Y + h - 0.3, fz, "#1e1f26");
    }
    box("wall", 4.4, 2.2, 0.4, cx, Y + h - 1.1, fz, "#1e1f26"); // over the door
    box("dark", w - 0.4, 0.3, d - 0.4, cx, Y + h + 0.15, cz, "#15161b"); // roof
    // Interior floor: a dark, glossy floor with a glowing grid (its own material).
    const floorTex = canvasTexture(512, 512, (g, W, H) => {
      g.fillStyle = "#0c0d13";
      g.fillRect(0, 0, W, H);
      g.strokeStyle = "#2be4ff";
      g.globalAlpha = 0.5;
      g.lineWidth = 3;
      for (let i = 0; i <= 8; i++) {
        g.beginPath();
        g.moveTo((i * W) / 8, 0);
        g.lineTo((i * W) / 8, H);
        g.moveTo(0, (i * H) / 8);
        g.lineTo(W, (i * H) / 8);
        g.stroke();
      }
    });
    if (floorTex) {
      floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
      floorTex.repeat.set(w / 4, d / 4);
    }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.4, d - 0.4), new THREE.MeshStandardMaterial({ map: floorTex ?? null, color: floorTex ? "#ffffff" : "#101218", roughness: 0.25, metalness: 0.2, emissive: "#ffffff", emissiveMap: floorTex ?? null, emissiveIntensity: 0.35 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, Y + 0.012, cz);
    floor.name = "gz_pavement_floor";
    floor.receiveShadow = true;
    this.group.add(floor);
    this.meshes.push(floor);
    // Neon strips round the walls (two colours), and over the entrance outside.
    const neonA = new THREE.MeshBasicMaterial({ color: "#ff3ea5", toneMapped: false });
    const neonB = new THREE.MeshBasicMaterial({ color: "#2be4ff", toneMapped: false });
    this.neon.push(neonA, neonB);
    const strip = (m: THREE.Material, wx: number, hy: number, dz: number, x: number, y: number, z: number) => {
      const s = new THREE.Mesh(new THREE.BoxGeometry(wx, hy, dz), m);
      s.position.set(x, y, z);
      this.group.add(s);
    };
    for (const [y, m] of [[Y + 2.6, neonA], [Y + 5.6, neonB]] as const) {
      strip(m, w - 1, 0.06, 0.06, cx, y, bzw + 0.25);
      strip(m, 0.06, 0.06, d - 1, lx + 0.25, y, cz);
      strip(m, 0.06, 0.06, d - 1, rx - 0.25, y, cz);
    }
    strip(neonB, w, 0.08, 0.08, cx, Y + h + 0.05, fz + 0.25);
    strip(neonA, 4.4, 0.08, 0.08, cx, Y + h - 2.2, fz + 0.25);
    // Sign on the front.
    const sign = canvasTexture(1024, 160, (g, W, H) => {
      g.fillStyle = "#0a0a10";
      g.fillRect(0, 0, W, H);
      g.font = "bold 92px 'Arial Black', system-ui, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.shadowColor = "#ff3ea5";
      g.shadowBlur = 30;
      g.fillStyle = "#ffd1ec";
      g.fillText("WARIS GAME ZONE", W / 2, H / 2 + 4);
    });
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.2), new THREE.MeshBasicMaterial({ map: sign ?? null, color: sign ? "#ffffff" : "#ff3ea5", toneMapped: false }));
    sg.position.set(cx, Y + h + 1.4, fz + 0.3);
    this.group.add(sg);
    box("dark", 14.4, 2.5, 0.2, cx, Y + h + 1.4, fz + 0.15, "#0a0a10");

    // Animated screens (canvas textures, redrawn a few times a second while you're near).
    const screen = (cw: number, ch: number, ww: number, hh: number, draw: (g: CanvasRenderingContext2D, t: number) => void) => {
      const tex = canvasTexture(cw, ch, (g) => draw(g, 0));
      const m = new THREE.Mesh(new THREE.PlaneGeometry(ww, hh), new THREE.MeshBasicMaterial({ map: tex ?? null, color: tex ? "#ffffff" : "#203050", toneMapped: false }));
      if (tex) this.screens.push({ tex, draw });
      this.group.add(m);
      return m;
    };
    // LED wall on the back wall: a sweeping light show.
    const led = screen(512, 192, 16, 6, (g, t) => {
      const W = 512, H = 192;
      g.fillStyle = "#05050a";
      g.fillRect(0, 0, W, H);
      for (let x = 0; x < W; x += 8)
        for (let y = 0; y < H; y += 8) {
          const v = Math.sin(x * 0.03 + t * 2) + Math.sin(y * 0.05 - t * 1.4) + Math.sin((x + y) * 0.02 + t);
          const hue = (v * 50 + t * 40 + x * 0.2) % 360;
          g.fillStyle = `hsl(${hue},90%,${40 + v * 10}%)`;
          g.fillRect(x + 1, y + 1, 6, 6);
        }
      g.font = "bold 46px 'Arial Black', sans-serif";
      g.textAlign = "center";
      g.fillStyle = "rgba(255,255,255,0.92)";
      g.fillText(["PLAY", "RACE", "CHECKMATE", "LEVEL UP"][Math.floor(t / 3) % 4], W / 2, H / 2 + 16);
    });
    led.position.set(cx, Y + 3.8, bzw + 0.22);

    // Racing cabinets along the west wall, facing the wall.
    const RED = "#e2324a", CAB = "#1a1b22";
    const racerScreen = (g: CanvasRenderingContext2D, t: number) => {
      const W = 256, H = 160;
      const sky = g.createLinearGradient(0, 0, 0, H / 2);
      sky.addColorStop(0, "#1b2a55");
      sky.addColorStop(1, "#ff9d6b");
      g.fillStyle = sky;
      g.fillRect(0, 0, W, H / 2);
      g.fillStyle = "#3f7a3b";
      g.fillRect(0, H / 2, W, H / 2);
      const curve = Math.sin(t * 0.7) * 40;
      for (let y = H / 2; y < H; y += 2) {
        const k = (y - H / 2) / (H / 2);
        const half = 8 + k * 110, cxp = W / 2 + curve * (1 - k) * (1 - k);
        g.fillStyle = Math.floor((1 / (k + 0.05)) * 3 + t * 20) % 2 ? "#5a5c62" : "#62646a";
        g.fillRect(cxp - half, y, half * 2, 2);
        g.fillStyle = Math.floor((1 / (k + 0.05)) * 3 + t * 20) % 2 ? "#d33" : "#eee";
        g.fillRect(cxp - half - 6 * k - 2, y, 6 * k + 2, 2);
        g.fillRect(cxp + half, y, 6 * k + 2, 2);
      }
      g.fillStyle = "#e8452c";
      g.fillRect(W / 2 - 22, H - 26, 44, 18);
      g.fillStyle = "#fff";
      g.font = "bold 12px monospace";
      g.fillText(`${Math.floor(160 + Math.sin(t) * 60)} KM/H`, 8, 16);
    };
    for (let k = 0; k < 6; k++) {
      const z = cz - d / 2 + 3.2 + k * 3.4, x = lx + 2.0;
      box("dark", 1.2, 1.9, 1.5, x - 0.6, Y + 0.95, z, CAB); // cabinet
      box("red", 1.22, 0.08, 1.52, x - 0.6, Y + 1.92, z, RED);
      const sc = screen(256, 160, 1.05, 0.66, racerScreen);
      sc.position.set(x + 0.16, Y + 1.38, z);
      sc.rotation.y = Math.PI / 2;
      box("dark", 0.4, 0.5, 0.9, x + 0.35, Y + 0.85, z, "#24252c"); // dash
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.03, 8, 20), new THREE.MeshStandardMaterial({ color: "#111", roughness: 0.6 }));
      wheel.position.set(x + 0.62, Y + 1.05, z);
      wheel.rotation.y = Math.PI / 2;
      wheel.rotation.x = 0.35;
      this.group.add(wheel);
      // Bucket seat: base, back, side bolsters.
      box("seat", 0.62, 0.18, 0.6, x + 1.55, Y + 0.48, z, RED);
      box("seat", 0.18, 0.85, 0.6, x + 1.9, Y + 0.95, z, RED, 0);
      box("seat", 0.5, 0.18, 0.1, x + 1.55, Y + 0.62, z - 0.3, "#1a1b22");
      box("seat", 0.5, 0.18, 0.1, x + 1.55, Y + 0.62, z + 0.3, "#1a1b22");
      box("metal", 0.9, 0.08, 0.7, x + 1.4, Y + 0.2, z, "#555a63");
      this.stations.push({ kind: "racing", x: x + 1.5, z, yaw: -Math.PI / 2, y: Y, label: `Racing cabinet ${k + 1}` });
    }
    // Digital chess tables in the middle.
    const boardTex = canvasTexture(256, 256, (g, W) => {
      const s = W / 8;
      for (let r = 0; r < 8; r++)
        for (let f = 0; f < 8; f++) {
          g.fillStyle = (r + f) % 2 ? "#3a5b8c" : "#cfe2ff";
          g.fillRect(f * s, r * s, s, s);
        }
      g.font = `${s * 0.8}px serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      const row = "♜♞♝♛♚♝♞♜";
      for (let f = 0; f < 8; f++) {
        g.fillStyle = "#111";
        g.fillText(row[f], f * s + s / 2, s / 2);
        g.fillText("♟", f * s + s / 2, s * 1.5);
        g.fillStyle = "#fff";
        g.fillText("♟", f * s + s / 2, s * 6.5);
        g.fillText(row[f], f * s + s / 2, s * 7.5);
      }
    });
    const boardMat = new THREE.MeshBasicMaterial({ map: boardTex ?? null, color: boardTex ? "#ffffff" : "#3a5b8c", toneMapped: false });
    for (let k = 0; k < 4; k++) {
      const x = cx - 3 + (k % 2) * 6, z = cz - 3 + Math.floor(k / 2) * 6;
      box("dark", 1.0, 0.72, 1.0, x, Y + 0.36, z, "#1d1e25");
      const top = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.92), boardMat);
      top.rotation.x = -Math.PI / 2;
      top.position.set(x, Y + 0.725, z);
      this.group.add(top);
      for (const s of [-1, 1]) {
        box("seat", 0.42, 0.45, 0.42, x, Y + 0.225, z + s * 0.95, "#2be4ff");
      }
      this.stations.push({ kind: "chess", x, z: z + 0.95, yaw: Math.PI, y: Y, label: `Chess table ${k + 1}` });
    }
    // Snack bar on the east wall.
    box("wood", 1.0, 1.1, 8, rx - 2.2, Y + 0.55, cz + 2, "#2a2c34");
    box("red", 1.1, 0.06, 8.1, rx - 2.2, Y + 1.12, cz + 2, "#ff3ea5");
    for (let k = 0; k < 4; k++) box("seat", 0.36, 0.7, 0.36, rx - 3.2, Y + 0.35, cz - 1 + k * 2, "#2be4ff");
    const snack = canvasTexture(512, 128, (g, W, H) => {
      g.fillStyle = "#0a0a10";
      g.fillRect(0, 0, W, H);
      g.font = "bold 64px 'Arial Black', sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.shadowColor = "#2be4ff";
      g.shadowBlur = 24;
      g.fillStyle = "#c9f6ff";
      g.fillText("SNACKS · SHAKES", W / 2, H / 2);
    });
    const sn = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.5), new THREE.MeshBasicMaterial({ map: snack ?? null, color: snack ? "#fff" : "#2be4ff", toneMapped: false }));
    sn.position.set(rx - 0.25, Y + 3.6, cz + 2);
    sn.rotation.y = -Math.PI / 2;
    this.group.add(sn);
    // Claw machine and air hockey (decor).
    box("red", 1.0, 1.0, 1.0, rx - 2, Y + 0.5, bzw + 2, "#ff3ea5");
    box("glass", 0.96, 1.0, 0.96, rx - 2, Y + 1.5, bzw + 2, "#a9e9ff");
    box("dark", 1.0, 0.1, 1.0, rx - 2, Y + 2.05, bzw + 2, "#1a1b22");
    box("dark", 1.2, 0.8, 2.2, cx + 6, Y + 0.4, bzw + 3, "#1d1e25");
    box("metal", 1.1, 0.04, 2.1, cx + 6, Y + 0.82, bzw + 3, "#e9f3ff");

    // Build: walls and furniture collide; the deck is walkable ground.
    const mats: Record<string, THREE.Material> = {
      deck: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
      wall: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2 }),
      dark: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.3 }),
      metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.8 }),
      seat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }),
      wood: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }),
      glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.45 }),
      red: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, emissive: "#3a0010" }),
    };
    const names: Record<string, string> = { deck: "gz_bridge_deck" };
    for (const k in P) {
      if (!P[k].length) continue;
      const m = new THREE.Mesh(mergeParts(P[k]), mats[k]);
      m.name = names[k] ?? "gz_" + k;
      m.castShadow = k !== "deck" && k !== "glass";
      m.receiveShadow = true;
      this.group.add(m);
      this.meshes.push(m);
    }
    // Regulars: two racers, a chess pair, someone at the snack bar (built when the city is idle).
    const spawn = () => {
      const look = (o: Partial<AvatarLook>) => o;
      const seat = (s: Station, state: "racing" | "chess", l: Partial<AvatarLook>) => {
        const a = new Avatar({ look: l });
        a.root.position.set(s.x, Y, s.z);
        a.root.rotation.y = s.yaw;
        this.group.add(a.root);
        this.players.push({ a, state });
        s.label += " (taken)";
        (s as Station & { taken?: boolean }).taken = true;
      };
      const r = this.stations.filter((s) => s.kind === "racing");
      seat(r[1], "racing", look({ jacket: "#3b7be0", hair: "#1b120d" }));
      seat(r[4], "racing", look({ jacket: "#f2c230", hair: "#3a2516", body: "female", outfit: "knit" }));
      const c = this.stations.filter((s) => s.kind === "chess");
      seat(c[3], "chess", look({ jacket: "#36b37e" }));
      const opp = new Avatar({ look: { jacket: "#a052d6", body: "female", outfit: "knit" } });
      opp.root.position.set(c[3].x, Y, c[3].z - 1.9);
      opp.root.rotation.y = 0;
      this.group.add(opp.root);
      this.players.push({ a: opp, state: "chess" });
      const w = new Avatar({ look: { jacket: "#e04848" } });
      w.root.position.set(cx, Y, cz + 6);
      this.group.add(w.root);
      this.players.push({ a: w, state: "walk", path: [[cx - 8, cz + 8], [cx + 8, cz + 8], [cx + 8, cz - 6], [cx - 8, cz - 6]], s: 0 });
    };
    if (typeof window === "undefined") spawn();
    else if (typeof requestIdleCallback === "function") requestIdleCallback(spawn, { timeout: 4000 });
    else setTimeout(spawn, 1500);
  }

  /** A free seat to play at, near (x, z). */
  stationNear(x: number, z: number, r = 1.5) {
    let best: Station | null = null, bd = r;
    for (const s of this.stations) {
      if ((s as Station & { taken?: boolean }).taken) continue;
      const d = Math.hypot(s.x - x, s.z - z);
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    return best;
  }

  on(x: number, z: number) {
    return x > GAMEZONE.x0 && x < GAMEZONE.x1 && z > GAMEZONE.z0 && z < GAMEZONE.z1;
  }

  update(dt: number, night: number, cam?: THREE.Vector3) {
    this.t += dt;
    // Neon breathes a little; brighter at night.
    const k = 1.2 + night * 1.6 + Math.sin(this.t * 2.1) * 0.15;
    this.neon[0]?.color.setRGB(1 * k, 0.24 * k, 0.65 * k);
    this.neon[1]?.color.setRGB(0.17 * k, 0.89 * k, 1 * k);
    const near = !cam || Math.hypot(cam.x - B.cx, cam.z - B.cz) < 70;
    if (!near) return;
    this.drawT -= dt;
    if (this.drawT <= 0) {
      this.drawT = 1 / 10;
      for (const s of this.screens) {
        const g = (s.tex.image as HTMLCanvasElement).getContext("2d");
        if (!g) continue;
        s.draw(g, this.t);
        s.tex.needsUpdate = true;
      }
    }
    for (const p of this.players) {
      if (p.state === "walk" && p.path) {
        const n = p.path.length;
        p.s = ((p.s ?? 0) + dt * 0.9) % n;
        const i = Math.floor(p.s), f = p.s - i;
        const [ax, az] = p.path[i], [bx, bz] = p.path[(i + 1) % n];
        p.a.root.position.set(ax + (bx - ax) * f, Y, az + (bz - az) * f);
        p.a.root.rotation.y = Math.atan2(bx - ax, bz - az);
        p.a.update(dt, "walk", 1.1, 0);
      } else p.a.update(dt, p.state, 0, 0);
    }
  }
}
