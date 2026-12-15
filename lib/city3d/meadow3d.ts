/**
 * Waris Riding Meadow: a grassy field on its own platform just south of the golf links,
 * reached through a south gate in the golf fence and over a short timber bridge.
 *
 *  - Long meadow grass (instanced blade clumps, drawn near the camera) that sways and ripples
 *    in the wind, sprinkled with daisies, buttercups and clover.
 *  - A dirt bridle path round the field, a sand arena with white rails and two show jumps.
 *  - A timber stable with four stalls, hay bales, a water trough, a saddle rack and lanterns.
 *  - White post-and-rail fencing all round, a few big shade trees.
 *  - Four horses — Toofan (bay), Rani (chestnut), Kaala (black) and Chandni (grey) — who
 *    graze, wander and swish their tails until someone rides them.
 */
import * as THREE from "three";
import { at, canvasTexture, tint } from "./parts";
import { mergeParts } from "./vehicles";
import { FOLIAGE_WIND, patchFoliage } from "./shaders";
import { Horse, type Coat } from "./horse3d";

export const MEADOW = { x0: -400, x1: -274, z0: -262, z1: -152, gate: { x: -330 }, arena: { x: -318, z: -196, w: 44, d: 26 }, stable: { x: -378, z: -176 } };
const Y = 0.06;

export class RidingMeadow {
  group = new THREE.Group();
  meshes: THREE.Mesh[] = [];
  horses: Horse[] = [];
  /** Where to arrive (Go to). */
  spots = { meadow: { x: MEADOW.gate.x, z: MEADOW.z1 - 6, yaw: Math.PI }, stable: { x: MEADOW.stable.x + 8, z: MEADOW.stable.z - 2, yaw: -Math.PI / 2 }, arena: { x: MEADOW.arena.x, z: MEADOW.arena.z + 16, yaw: Math.PI } };
  private grass: { mesh: THREE.InstancedMesh; cx: number; cz: number }[] = [];
  private grassMat: THREE.MeshStandardMaterial;
  private uT = { value: 0 };
  private ai: { h: Horse; tx: number; tz: number; mode: "graze" | "walk" | "rest"; timer: number; yaw: number }[] = [];
  private colliders: THREE.BufferGeometry[] = [];
  private lanterns: THREE.MeshBasicMaterial | null = null;

  constructor() {
    this.group.name = "riding-meadow";
    const { x0, x1, z0, z1 } = MEADOW;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const P: Record<string, THREE.BufferGeometry[]> = { ground: [], path: [], sand: [], wood: [], white: [], roof: [], dark: [], hay: [], water: [], trees: [], trunk: [] };
    const box = (k: string, w: number, h: number, d: number, x: number, y: number, z: number, c: string, ry = 0) => {
      const g = new THREE.BoxGeometry(w, h, d);
      if (ry) g.rotateY(ry);
      P[k].push(tint(at(g, x, y, z), c));
    };
    // Platform.
    const wall = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 12, z1 - z0), new THREE.MeshStandardMaterial({ color: "#b3ada1", roughness: 0.95 }));
    wall.position.set(cx, -6.05, cz);
    this.group.add(wall);
    box("ground", x1 - x0 - 0.4, 0.1, z1 - z0, cx, Y - 0.05, cz, "#5f8f3c");
    // Bridge from the golf links' south gate.
    box("path", 5, 0.3, 8, MEADOW.gate.x, Y - 0.15, z1 + 3, "#a9875f");
    for (const s of [-1, 1]) {
      box("wood", 0.08, 1, 8, MEADOW.gate.x + s * 2.4, Y + 0.5, z1 + 3, "#7a5a3a");
      for (let k = 0; k <= 3; k++) box("wood", 0.12, 1, 0.12, MEADOW.gate.x + s * 2.4, Y + 0.5, z1 - 1 + k * 2.6, "#7a5a3a");
    }
    // Bridle path: a dirt loop inside the fence.
    const inset = 7, pw = 3.2;
    box("path", x1 - x0 - inset * 2, 0.02, pw, cx, Y + 0.01, z1 - inset, "#9b7b52");
    box("path", x1 - x0 - inset * 2, 0.02, pw, cx, Y + 0.01, z0 + inset, "#9b7b52");
    box("path", pw, 0.02, z1 - z0 - inset * 2, x0 + inset, Y + 0.01, cz, "#9b7b52");
    box("path", pw, 0.02, z1 - z0 - inset * 2, x1 - inset, Y + 0.01, cz, "#9b7b52");
    box("path", pw, 0.02, inset, MEADOW.gate.x, Y + 0.01, z1 - inset / 2, "#9b7b52");
    // Arena: sand, white rails, two jumps.
    const A = MEADOW.arena;
    box("sand", A.w, 0.04, A.d, A.x, Y + 0.02, A.z, "#d8c49a");
    const rail = (ax: number, az: number, bx: number, bz: number, col: string, h = 1.3, k: string = "white") => {
      const len = Math.hypot(bx - ax, bz - az), ry = -Math.atan2(bz - az, bx - ax);
      for (const y of [h, h * 0.62, h * 0.25]) box(k, len, 0.08, 0.06, (ax + bx) / 2, Y + y, (az + bz) / 2, col, ry);
      const n = Math.max(1, Math.round(len / 2.6));
      for (let i = 0; i <= n; i++) box(k, 0.13, h + 0.15, 0.13, ax + ((bx - ax) * i) / n, Y + (h + 0.15) / 2, az + ((bz - az) * i) / n, col);
      const c = new THREE.BoxGeometry(len + 0.3, 1.8, 0.5);
      c.rotateY(ry);
      this.colliders.push(at(c, (ax + bx) / 2, 0.9, (az + bz) / 2));
    };
    const ax0 = A.x - A.w / 2, ax1 = A.x + A.w / 2, az0 = A.z - A.d / 2, az1 = A.z + A.d / 2;
    rail(ax0, az0, ax1, az0, "#f6f5f0");
    rail(ax0, az0, ax0, az1, "#f6f5f0");
    rail(ax1, az0, ax1, az1, "#f6f5f0");
    rail(ax0, az1, A.x - 3, az1, "#f6f5f0"); // entrance gap on the north side
    rail(A.x + 3, az1, ax1, az1, "#f6f5f0");
    for (const [jx, cols] of [[A.x - 9, ["#d23a2f", "#f6f5f0"]], [A.x + 9, ["#2f5fb3", "#f6f5f0"]]] as const) {
      for (const s of [-1, 1]) box("white", 0.25, 1.4, 0.25, jx, Y + 0.7, A.z + s * 1.8, "#f6f5f0");
      for (let k = 0; k < 3; k++) {
        const pole = new THREE.CylinderGeometry(0.05, 0.05, 3.6, 8);
        pole.rotateX(Math.PI / 2);
        // Striped poles: alternate colour blocks.
        for (let q = 0; q < 6; q++) {
          const seg = new THREE.CylinderGeometry(0.05, 0.05, 0.6, 8);
          seg.rotateX(Math.PI / 2);
          P.white.push(tint(at(seg, jx, Y + 0.45 + k * 0.38, A.z - 1.5 + q * 0.6), cols[q % 2]));
        }
      }
    }
    // Perimeter fence: white post-and-rail, opening at the north gate.
    const e = 0.5;
    rail(x0 + e, z0 + e, x1 - e, z0 + e, "#f2f1ec", 1.35);
    rail(x0 + e, z0 + e, x0 + e, z1 - e, "#f2f1ec", 1.35);
    rail(x1 - e, z0 + e, x1 - e, z1 - e, "#f2f1ec", 1.35);
    rail(x0 + e, z1 - e, MEADOW.gate.x - 2.6, z1 - e, "#f2f1ec", 1.35);
    rail(MEADOW.gate.x + 2.6, z1 - e, x1 - e, z1 - e, "#f2f1ec", 1.35);
    // Stable: timber walls, open front with four stalls, a gabled shingle roof.
    const S = MEADOW.stable;
    const sw = 16, sd = 10, sh = 3.4;
    box("wood", sw, sh, 0.3, S.x, Y + sh / 2, S.z - sd / 2, "#7b3f24"); // back wall
    for (const s of [-1, 1]) box("wood", 0.3, sh, sd, S.x + s * sw / 2, Y + sh / 2, S.z, "#7b3f24");
    for (let k = 1; k < 4; k++) box("wood", 0.15, 1.6, sd - 3, S.x - sw / 2 + k * 4, Y + 0.8, S.z - 1.5, "#5e2f1b"); // stall dividers
    for (let k = 0; k < 4; k++) {
      box("wood", 3.6, 1.2, 0.12, S.x - sw / 2 + 2 + k * 4, Y + 0.6, S.z + sd / 2 - 3, "#6b3820"); // half doors
      box("dark", 0.6, 0.6, 0.6, S.x - sw / 2 + 3 + k * 4, Y + 0.3, S.z - sd / 2 + 0.6, "#3a3a3a"); // feeders
    }
    for (let k = 0; k < 7; k++) box("white", 0.12, 0.12, sd + 0.4, S.x - sw / 2 + k * (sw / 6), Y + sh, S.z, "#e8e0d0"); // trim / beams
    for (const s of [-1, 1]) {
      const roof = new THREE.BoxGeometry(sw + 1.2, 0.2, sd / 2 / Math.cos(0.5) + 0.8);
      roof.rotateX(s * 0.5);
      P.roof.push(tint(at(roof, S.x, Y + sh + 1.25, S.z + s * (sd / 4 + 0.15)), "#3b3330"));
    }
    for (const s of [-1, 1]) {
      // Gable ends.
      const tri = new THREE.BufferGeometry();
      const xx = S.x + s * sw / 2, yb = Y + sh, yt = Y + sh + 2.6;
      tri.setAttribute("position", new THREE.Float32BufferAttribute([xx, yb, S.z - sd / 2, xx, yb, S.z + sd / 2, xx, yt, S.z], 3));
      tri.computeVertexNormals();
      P.wood.push(tint(tri, "#7b3f24"));
    }
    const sign = canvasTexture(512, 96, (c, w, h) => {
      c.fillStyle = "#f4efe2";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#3b2414";
      c.font = "bold 46px Georgia, serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("WARIS RIDING CLUB", w / 2, h / 2);
    });
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 1.03), new THREE.MeshStandardMaterial({ map: sign ?? null, color: sign ? "#ffffff" : "#f4efe2", roughness: 0.7 }));
    sg.position.set(S.x, Y + sh + 0.9, S.z + sd / 2 + 0.6);
    this.group.add(sg);
    // Hay bales, trough, saddle rack, tie rail.
    for (let k = 0; k < 6; k++) box("hay", 1.2, 0.5, 0.6, S.x + sw / 2 + 2 + (k % 3) * 1.25, Y + 0.25 + Math.floor(k / 3) * 0.5, S.z - 2, "#d9b862");
    box("water", 2.2, 0.55, 0.7, S.x + sw / 2 + 3, Y + 0.28, S.z + 3, "#7a7d82");
    box("dark", 2.0, 0.05, 0.5, S.x + sw / 2 + 3, Y + 0.54, S.z + 3, "#2a4a5a");
    box("wood", 6, 0.1, 0.1, S.x, Y + 1.1, S.z + sd / 2 + 4, "#6b4a2a"); // tie rail
    for (const s of [-1, 1]) box("wood", 0.14, 1.15, 0.14, S.x + s * 3, Y + 0.57, S.z + sd / 2 + 4, "#6b4a2a");
    // Shade trees round the edge.
    const trees: [number, number][] = [[x0 + 14, z0 + 16], [x0 + 30, z1 - 14], [x1 - 16, z0 + 14], [x1 - 22, z1 - 20], [cx + 10, z0 + 12], [x0 + 12, cz + 6]];
    for (const [tx, tz] of trees) {
      box("trunk", 0.6, 5, 0.6, tx, Y + 2.5, tz, "#5a4430");
      for (let k = 0; k < 6; k++) {
        const s = new THREE.IcosahedronGeometry(2.2 + (k % 3) * 0.5, 1);
        P.trees.push(tint(at(s, tx + Math.cos(k * 1.7) * 1.8, Y + 6 + (k % 3) * 0.9, tz + Math.sin(k * 1.7) * 1.8), k % 2 ? "#3f6e2c" : "#4e7d33"));
      }
    }
    const mats: Record<string, THREE.Material> = {
      ground: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }),
      path: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
      sand: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
      wood: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
      white: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }),
      roof: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
      dark: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
      hay: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
      water: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }),
      trunk: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
      trees: (() => {
        const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
        patchFoliage(m, { base: 5 });
        return m;
      })(),
    };
    // Ride names: grass, path and sand are ground; the rest is solid; trees are skipped.
    const names: Record<string, string> = { ground: "meadow_grass", path: "meadow_earth", sand: "meadow_sand", trees: "meadow_tree" };
    for (const k in P) {
      if (!P[k].length) continue;
      const m = new THREE.Mesh(mergeParts(P[k]), mats[k]);
      m.name = names[k] ?? "meadow_" + k;
      (mats[k] as THREE.MeshStandardMaterial).name = m.name;
      m.receiveShadow = true;
      m.castShadow = !["ground", "path", "sand"].includes(k);
      this.group.add(m);
      if (k !== "trees") this.meshes.push(m);
    }
    if (this.colliders.length) {
      const c = new THREE.Mesh(mergeParts(this.colliders.map((q) => tint(q, "#000000"))), new THREE.MeshBasicMaterial({ name: "meadow_fence" }));
      c.name = "meadow_fence";
      c.visible = false;
      this.group.add(c);
      this.meshes.push(c);
    }
    // Lanterns on the stable front.
    this.lanterns = new THREE.MeshBasicMaterial({ color: "#ffd9a0", toneMapped: false });
    for (const s of [-1, 1]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.22), this.lanterns);
      l.position.set(S.x + s * 5, Y + 2.7, S.z + sd / 2 + 0.25);
      this.group.add(l);
    }
    // Grass.
    this.grassMat = this.makeGrassMaterial();
    this.plantGrass();
    // Horses (sculpted lazily, so the city loads first).
    const plan: [Coat, string, number, number, number][] = [
      ["bay", "Toofan", S.x, S.z + sd / 2 + 5.2, Math.PI / 2],
      ["chestnut", "Rani", S.x - 4, S.z + sd / 2 + 5.2, Math.PI / 2],
      ["black", "Kaala", cx + 20, cz + 18, 0.6],
      ["grey", "Chandni", cx - 6, cz - 30, 2.1],
      ["paint", "Badal", cx - 26, cz + 8, -1.2],
    ];
    const spawn = () => {
      for (const [coat, name, x, z, yaw] of plan) {
        const h = new Horse(coat, name);
        h.root.position.set(x, Y, z);
        h.root.rotation.y = yaw;
        this.group.add(h.root);
        this.horses.push(h);
        this.ai.push({ h, tx: x, tz: z, mode: name === "Toofan" || name === "Rani" ? "rest" : "graze", timer: 3 + Math.random() * 6, yaw });
      }
    };
    if (typeof window === "undefined") spawn();
    else if (typeof requestIdleCallback === "function") requestIdleCallback(spawn, { timeout: 3000 });
    else setTimeout(spawn, 1200);
  }

  /* --------------------------------------------------------------- grass */

  private makeGrassMaterial() {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 });
    const uT = this.uT;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uGT = uT;
      sh.uniforms.uGust = FOLIAGE_WIND.uGust;
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uGT;\nuniform float uGust;")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
  {
    // Blades bend with the wind (more at the tip), in rolling gusts that travel across the field.
    vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
    float tip = clamp(position.y / 0.7, 0.0, 1.0);
    float wave = sin(uGT * 1.7 + ip.x * 0.18 + ip.z * 0.11) * 0.5 + 0.5;
    float bend = (0.08 + 0.22 * wave * uGust) * tip * tip;
    transformed.x += bend + sin(uGT * 5.0 + ip.z * 1.3 + position.x * 9.0) * 0.02 * tip;
    transformed.z += bend * 0.4;
    transformed.y -= bend * bend * 0.6;
  }`,
        );
    };
    m.customProgramCacheKey = () => "urbanpulse-meadow-grass";
    return m;
  }

  private plantGrass() {
    // A clump: five curved, tapered blades fanned out, dark at the root, sunlit at the tip.
    const P: number[] = [], C: number[] = [];
    const dark = new THREE.Color("#2f5a1f"), light = new THREE.Color("#a9c25a");
    let k = 3;
    const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647);
    for (let b = 0; b < 5; b++) {
      const a = (b / 5) * Math.PI * 2 + rnd(), r = 0.05 + rnd() * 0.08;
      const bx = Math.cos(a) * r, bz = Math.sin(a) * r, h = 0.45 + rnd() * 0.4, w = 0.018 + rnd() * 0.01;
      const lean = 0.15 + rnd() * 0.25;
      const SEG = 2;
      for (let i = 0; i < SEG; i++) {
        const t0 = i / SEG, t1 = (i + 1) / SEG;
        const p = (t: number, s: number) => [bx + Math.cos(a) * lean * t * t + -Math.sin(a) * w * (1 - t) * s, h * t, bz + Math.sin(a) * lean * t * t + Math.cos(a) * w * (1 - t) * s];
        const q = [p(t0, -1), p(t0, 1), p(t1, 1), p(t1, -1)];
        for (const idx of [0, 1, 2, 0, 2, 3]) {
          P.push(...q[idx]);
          const t = idx < 2 ? t0 : t1;
          const c = dark.clone().lerp(light, t * (0.8 + rnd() * 0.2));
          C.push(c.r, c.g, c.b);
        }
      }
    }
    const blade = new THREE.BufferGeometry();
    blade.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
    blade.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
    blade.computeVertexNormals();
    // Up-facing normals light grass like a field rather than individual cards.
    const N = blade.getAttribute("normal") as THREE.BufferAttribute;
    for (let i = 0; i < N.count; i++) N.setXYZ(i, N.getX(i) * 0.3, 1, N.getZ(i) * 0.3);
    // Flowers: a tiny stem with a coloured head.
    const flowerGeo = (col: string) => {
      const g = new THREE.BufferGeometry();
      const head = new THREE.Color(col), stem = new THREE.Color("#3d6a26");
      const p: number[] = [], c: number[] = [];
      const h = 0.38;
      p.push(-0.006, 0, 0, 0.006, 0, 0, 0, h, 0);
      c.push(stem.r, stem.g, stem.b, stem.r, stem.g, stem.b, stem.r, stem.g, stem.b);
      for (let i = 0; i < 6; i++) {
        const a0 = (i / 6) * Math.PI * 2, a1 = ((i + 1) / 6) * Math.PI * 2;
        p.push(0, h, 0, Math.cos(a0) * 0.035, h + 0.004, Math.sin(a0) * 0.035, Math.cos(a1) * 0.035, h + 0.004, Math.sin(a1) * 0.035);
        for (let q = 0; q < 3; q++) c.push(head.r, head.g, head.b);
      }
      g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
      g.computeVertexNormals();
      return g;
    };
    const flowers = [flowerGeo("#f7f5ec"), flowerGeo("#f2cf2a"), flowerGeo("#b07ad0")];
    const { x0, x1, z0, z1 } = MEADOW;
    const A = MEADOW.arena, S = MEADOW.stable;
    const clear = (x: number, z: number) => {
      if (Math.abs(x - A.x) < A.w / 2 + 1 && Math.abs(z - A.z) < A.d / 2 + 1) return false;
      if (Math.abs(x - S.x) < 11 && Math.abs(z - S.z) < 11) return false;
      // Bridle path loop.
      const inset = 7, pw = 2.2;
      if (Math.abs(z - (z1 - inset)) < pw || Math.abs(z - (z0 + inset)) < pw || Math.abs(x - (x0 + inset)) < pw || Math.abs(x - (x1 - inset)) < pw) return false;
      return true;
    };
    const CH = 12, per = 560;
    const m = new THREE.Object3D();
    const col = new THREE.Color();
    for (let gx = x0 + 1; gx < x1 - 1; gx += CH)
      for (let gz = z0 + 1; gz < z1 - 1; gz += CH) {
        const mats: THREE.Matrix4[] = [];
        const tints: THREE.Color[] = [];
        const fl: [number, THREE.Matrix4][] = [];
        for (let i = 0; i < per; i++) {
          const x = gx + rnd() * CH, z = gz + rnd() * CH;
          if (x > x1 - 1 || z > z1 - 1 || !clear(x, z)) continue;
          // Patches of taller and shorter grass.
          const tall = 0.6 + Math.sin(x * 0.13) * Math.cos(z * 0.11) * 0.3 + rnd() * 0.3;
          m.position.set(x, Y, z);
          m.rotation.set(0, rnd() * Math.PI * 2, 0);
          m.scale.set(1, tall, 1);
          m.updateMatrix();
          if (rnd() < 0.035) fl.push([Math.floor(rnd() * 3), m.matrix.clone()]);
          else {
            mats.push(m.matrix.clone());
            tints.push(col.setHSL(0.24 + rnd() * 0.05, 0.4 + rnd() * 0.2, 0.42 + rnd() * 0.14).clone().multiplyScalar(1.6));
          }
        }
        if (!mats.length) continue;
        const inst = new THREE.InstancedMesh(blade, this.grassMat, mats.length);
        mats.forEach((M, i) => {
          inst.setMatrixAt(i, M);
          inst.setColorAt(i, tints[i]);
        });
        inst.frustumCulled = false;
        inst.receiveShadow = true;
        inst.name = "meadow_grass_blades";
        this.group.add(inst);
        this.grass.push({ mesh: inst, cx: gx + CH / 2, cz: gz + CH / 2 });
        for (let f = 0; f < 3; f++) {
          const list = fl.filter((q) => q[0] === f);
          if (!list.length) continue;
          const fi = new THREE.InstancedMesh(flowers[f], this.grassMat, list.length);
          list.forEach(([, M], i) => fi.setMatrixAt(i, M));
          fi.frustumCulled = false;
          this.group.add(fi);
          this.grass.push({ mesh: fi, cx: gx + CH / 2, cz: gz + CH / 2 });
        }
      }
  }

  /* -------------------------------------------------------------- update */

  /** Is (x, z) on the meadow platform (or its bridge)? */
  on(x: number, z: number) {
    return x > MEADOW.x0 && x < MEADOW.x1 && z > MEADOW.z0 && z < MEADOW.z1 + 7;
  }

  update(dt: number, night: number, cam?: THREE.Vector3) {
    this.uT.value += dt;
    // Only the grass near the camera is drawn.
    if (cam)
      for (const g of this.grass) {
        const d = Math.hypot(g.cx - cam.x, g.cz - cam.z);
        g.mesh.visible = d < 56 + Math.max(0, cam.y - 20) * 0.4 && cam.y < 140;
      }
    if (this.lanterns) this.lanterns.color.setRGB(1, 0.85, 0.6).multiplyScalar(0.4 + night * 2.5);
    // Far from the meadow the horses aren't drawn or animated (each is a detailed skinned model).
    const far = cam ? Math.hypot(cam.x - (MEADOW.x0 + MEADOW.x1) / 2, cam.z - (MEADOW.z0 + MEADOW.z1) / 2) > 240 + Math.max(0, cam.y - 30) : false;
    for (const a of this.ai) if (!a.h.ridden) a.h.root.visible = !far;
    if (far) return;
    // Riderless horses look after themselves: graze, rest, wander to a new patch.
    for (const a of this.ai) {
      const h = a.h;
      if (h.ridden) continue;
      a.timer -= dt;
      const p = h.root.position;
      if (a.timer <= 0) {
        const r = Math.random();
        if (a.mode === "walk" || r < 0.45) {
          a.mode = Math.random() < 0.7 ? "graze" : "rest";
          a.timer = 6 + Math.random() * 12;
        } else {
          a.mode = "walk";
          a.timer = 20;
          const { x0, x1, z0, z1 } = MEADOW;
          for (let k = 0; k < 10; k++) {
            a.tx = x0 + 10 + Math.random() * (x1 - x0 - 20);
            a.tz = z0 + 10 + Math.random() * (z1 - z0 - 20);
            const A = MEADOW.arena;
            if (!(Math.abs(a.tx - A.x) < A.w / 2 + 3 && Math.abs(a.tz - A.z) < A.d / 2 + 3) && Math.hypot(a.tx - MEADOW.stable.x, a.tz - MEADOW.stable.z) > 14) break;
          }
        }
      }
      let speed = 0, turn = 0;
      if (a.mode === "walk") {
        const dx = a.tx - p.x, dz = a.tz - p.z, d = Math.hypot(dx, dz);
        if (d < 1.5) a.timer = 0;
        else {
          const want = Math.atan2(dx, dz);
          let err = want - h.root.rotation.y;
          err = Math.atan2(Math.sin(err), Math.cos(err));
          turn = THREE.MathUtils.clamp(err * 1.5, -0.6, 0.6);
          h.root.rotation.y += turn * dt;
          speed = Math.abs(err) > 1 ? 0.6 : 1.5;
          p.x += Math.sin(h.root.rotation.y) * h.speed * dt;
          p.z += Math.cos(h.root.rotation.y) * h.speed * dt;
        }
      }
      // A horse well away from the camera only moves, it isn't re-posed every frame.
      if (!cam || Math.hypot(p.x - cam.x, p.z - cam.z) < 110) h.update(dt, { speed, turn, graze: a.mode === "graze" });
      else h.speed = speed;
    }
  }
}
