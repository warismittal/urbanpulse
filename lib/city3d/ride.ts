/**
 * Ride mode: drive a car through the streets, fly a light aircraft off the
 * runway, run a speedboat round the coast, or sit in the steam train's cab.
 *
 * The visitor's vehicle collides with the city itself: a one-off spatial index
 * of the model's triangles gives the road height under each wheel (bridges and
 * slopes included) and tells walls from kerbs. Chase and cockpit cameras,
 * mouse/touch look-around, keyboard and on-screen controls, and a synthesised
 * engine note.
 */
import * as THREE from "three";
import { CENTER, RAIL, ROAD_LINKS, ROAD_NAMES, ROAD_NODES, RUNWAY } from "./config";
import type { CityEngine } from "./engine";
import { at, softTexture, tint } from "./parts";
import type { Traffic3D } from "./traffic3d";
import { buildVehicle, mergeParts } from "./vehicles";
import type { CityLife } from "./world3d";

export type RideMode = "car" | "plane" | "boat" | "train";
export type RideView = "chase" | "cockpit";

/* =========================================================== ground index */

enum Kind {
  Ground = 0,
  Solid = 1,
  Water = 2,
  Skip = 3,
}

function classify(name: string): Kind {
  if (/tree|forest/.test(name)) return Kind.Skip;
  if (/water|sea/.test(name)) return Kind.Water;
  if (/asphalt|road_paint|pavement|terrain|grass|earth|sand|apron|runway|taxiway|bridge|beach/.test(name)) return Kind.Ground;
  return Kind.Solid;
}

/** Surfaces under a point: the highest drivable ground, the top of anything solid, and water. */
export interface Probe {
  ground: number; // -Infinity if none
  solid: number; // -Infinity if none
  water: number; // -Infinity if none
}

/**
 * Uniform 2D grid over the city's triangles (world space). A vertical probe
 * only tests the triangles in its cell; walls (vertical faces) drop out.
 */
class GroundIndex {
  private tri: Float32Array;
  private kind: Uint8Array;
  private start: Int32Array;
  private items: Int32Array;
  private x0: number;
  private z0: number;
  private nx: number;
  private nz: number;
  private cell = 6;

  constructor(meshes: { mesh: THREE.Mesh; kind?: Kind }[]) {
    const tris: number[] = [];
    const kinds: number[] = [];
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (const { mesh, kind } of meshes) {
      const g = mesh.geometry;
      const P = g.getAttribute("position");
      if (!P) continue;
      mesh.updateWorldMatrix(true, false);
      const M = mesh.matrixWorld;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const idx = g.index;
      const count = idx ? idx.count : P.count;
      const groups = g.groups.length ? g.groups : [{ start: 0, count, materialIndex: 0 }];
      for (const gr of groups) {
        const k = kind ?? classify((mats[gr.materialIndex ?? 0] ?? mats[0]).name || "");
        if (k === Kind.Skip) continue;
        const end = Math.min(count, gr.start + gr.count);
        for (let t = gr.start; t + 2 < end; t += 3) {
          const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
          a.fromBufferAttribute(P, i0).applyMatrix4(M);
          b.fromBufferAttribute(P, i1).applyMatrix4(M);
          c.fromBufferAttribute(P, i2).applyMatrix4(M);
          // Skip walls: no footprint for a vertical probe.
          const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
          if (Math.abs(area) < 1e-4) continue;
          tris.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
          kinds.push(k);
        }
      }
    }
    this.tri = new Float32Array(tris);
    this.kind = new Uint8Array(kinds);
    const n = kinds.length;
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < n; i++) {
      for (let v = 0; v < 3; v++) {
        const x = this.tri[i * 9 + v * 3], z = this.tri[i * 9 + v * 3 + 2];
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }
    }
    if (!n) minX = minZ = maxX = maxZ = 0;
    this.x0 = minX;
    this.z0 = minZ;
    this.nx = Math.max(1, Math.ceil((maxX - minX) / this.cell) + 1);
    this.nz = Math.max(1, Math.ceil((maxZ - minZ) / this.cell) + 1);
    // Two passes: count per cell, then fill (CSR layout).
    const counts = new Int32Array(this.nx * this.nz + 1);
    const span = (i: number) => {
      const o = i * 9;
      const xs = [this.tri[o], this.tri[o + 3], this.tri[o + 6]], zs = [this.tri[o + 2], this.tri[o + 5], this.tri[o + 8]];
      return [
        Math.floor((Math.min(...xs) - this.x0) / this.cell),
        Math.floor((Math.max(...xs) - this.x0) / this.cell),
        Math.floor((Math.min(...zs) - this.z0) / this.cell),
        Math.floor((Math.max(...zs) - this.z0) / this.cell),
      ];
    };
    for (let i = 0; i < n; i++) {
      const [c0, c1, r0, r1] = span(i);
      for (let r = r0; r <= r1; r++) for (let cc = c0; cc <= c1; cc++) counts[r * this.nx + cc + 1]++;
    }
    for (let k = 1; k < counts.length; k++) counts[k] += counts[k - 1];
    this.start = counts;
    this.items = new Int32Array(counts[counts.length - 1]);
    const fill = new Int32Array(this.nx * this.nz);
    for (let i = 0; i < n; i++) {
      const [c0, c1, r0, r1] = span(i);
      for (let r = r0; r <= r1; r++) {
        for (let cc = c0; cc <= c1; cc++) {
          const cell = r * this.nx + cc;
          this.items[this.start[cell] + fill[cell]++] = i;
        }
      }
    }
  }

  /** Surfaces at (x, z), ignoring anything higher than maxY. */
  probe(x: number, z: number, maxY = Infinity, out: Probe = { ground: -Infinity, solid: -Infinity, water: -Infinity }) {
    out.ground = out.solid = out.water = -Infinity;
    const cc = Math.floor((x - this.x0) / this.cell), r = Math.floor((z - this.z0) / this.cell);
    if (cc < 0 || r < 0 || cc >= this.nx || r >= this.nz) return out;
    const cell = r * this.nx + cc;
    const T = this.tri;
    for (let k = this.start[cell]; k < this.start[cell + 1]; k++) {
      const i = this.items[k], o = i * 9;
      const ax = T[o], az = T[o + 2], bx = T[o + 3], bz = T[o + 5], cx = T[o + 6], cz = T[o + 8];
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
      if (l1 < -1e-4 || l1 > 1.0001) continue;
      const l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
      if (l2 < -1e-4 || l2 > 1.0001) continue;
      const l3 = 1 - l1 - l2;
      if (l3 < -1e-4) continue;
      const y = l1 * T[o + 1] + l2 * T[o + 4] + l3 * T[o + 7];
      const kind = this.kind[i];
      if (kind === Kind.Solid) {
        if (y > out.solid) out.solid = y;
      } else if (y <= maxY) {
        if (kind === Kind.Ground) {
          if (y > out.ground) out.ground = y;
        } else if (y > out.water) out.water = y;
      }
    }
    return out;
  }
}

/* ============================================================== vehicles */

function box(w: number, h: number, d: number, x: number, y: number, z: number, c: THREE.ColorRepresentation) {
  return tint(at(new THREE.BoxGeometry(w, h, d), x, y, z), c);
}

/** Single-engine high-wing light aircraft, nose towards +z. */
function planeGeometry() {
  const fus = new THREE.CylinderGeometry(0.55, 0.32, 7.2, 12);
  fus.rotateX(Math.PI / 2);
  const nose = new THREE.SphereGeometry(0.56, 12, 8);
  nose.scale(1, 1, 1.2);
  const parts = [
    tint(at(fus, 0, 1.4, 0), "#f4f4f2"),
    tint(at(nose, 0, 1.4, 3.6), "#f4f4f2"),
    box(0.06, 0.12, 6.6, 0.52, 1.45, -0.1, "#c8312b"),
    box(0.06, 0.12, 6.6, -0.52, 1.45, -0.1, "#c8312b"),
    box(10.6, 0.14, 1.5, 0, 2.15, 0.6, "#f4f4f2"),
    box(1.2, 0.15, 1.5, 4.7, 2.16, 0.6, "#c8312b"),
    box(1.2, 0.15, 1.5, -4.7, 2.16, 0.6, "#c8312b"),
    box(1.05, 0.55, 1.6, 0, 1.92, 1.2, "#3b6f8f"), // cabin glazing
    box(3.6, 0.1, 0.9, 0, 1.55, -3.4, "#f4f4f2"),
    box(0.1, 1.4, 1.1, 0, 2.15, -3.5, "#f4f4f2"),
    box(0.11, 0.5, 0.9, 0, 2.6, -3.5, "#c8312b"),
    box(0.08, 0.95, 0.08, 0.9, 1.1, 1.0, "#444"),
    box(0.08, 0.95, 0.08, -0.9, 1.1, 1.0, "#444"),
    tint(at(new THREE.CylinderGeometry(0.28, 0.28, 0.16, 12).rotateZ(Math.PI / 2), 0.95, 0.55, 1.0), "#1d1d1d"),
    tint(at(new THREE.CylinderGeometry(0.28, 0.28, 0.16, 12).rotateZ(Math.PI / 2), -0.95, 0.55, 1.0), "#1d1d1d"),
    tint(at(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 10).rotateZ(Math.PI / 2), 0, 0.85, 3.0), "#1d1d1d"),
    box(0.06, 0.8, 0.06, 0, 1.0, 3.0, "#444"),
    // Wing struts.
    box(0.07, 1.2, 0.07, 1.6, 1.55, 0.8, "#cfcfcf"),
    box(0.07, 1.2, 0.07, -1.6, 1.55, 0.8, "#cfcfcf"),
  ];
  return mergeParts(parts);
}

/** Open speedboat, bow towards +z. */
function boatGeometry() {
  const hull = new THREE.BoxGeometry(2.3, 0.9, 4.6);
  const bow = new THREE.CylinderGeometry(1.15, 1.15, 0.9, 3, 1);
  bow.rotateY(Math.PI / 2).scale(1, 1, 1.4);
  return mergeParts([
    tint(at(hull, 0, 0.45, -0.4), "#f4f4f2"),
    tint(at(bow, 0, 0.45, 2.3), "#f4f4f2"),
    box(2.32, 0.18, 4.6, 0, 0.32, -0.4, "#1f5fae"),
    box(1.9, 0.1, 3.6, 0, 0.92, -0.6, "#b98a5a"), // teak deck
    box(1.9, 0.45, 0.06, 0, 1.15, 0.9, "#8fc7da"), // windscreen
    box(0.7, 0.5, 0.6, -0.45, 1.15, 0.2, "#d9d4c8"), // helm console
    box(1.6, 0.4, 0.7, 0, 1.1, -1.4, "#e7e2d6"), // bench
    box(0.5, 0.9, 0.5, 0, 0.9, -2.85, "#2b2e33"), // outboard
  ]);
}

/* ================================================================== audio */

class EngineSound {
  private ctx: AudioContext | null = null;
  private osc: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private gain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  muted = false;

  start() {
    if (this.ctx || typeof window === "undefined") return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.osc = this.ctx.createOscillator();
    this.osc2 = this.ctx.createOscillator();
    this.osc.type = "sawtooth";
    this.osc2.type = "square";
    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = "lowpass";
    this.filter.frequency.value = 600;
    this.gain = this.ctx.createGain();
    this.gain.gain.value = 0;
    this.osc.connect(this.filter);
    this.osc2.connect(this.filter);
    this.filter.connect(this.gain).connect(this.ctx.destination);
    this.osc.start();
    this.osc2.start();
  }

  /** rpm 0..1 sets pitch, load 0..1 sets loudness. */
  set(base: number, rpm: number, load: number) {
    if (!this.ctx || !this.osc || !this.osc2 || !this.gain || !this.filter) return;
    const t = this.ctx.currentTime;
    const f = base * (1 + rpm * 2.2);
    this.osc.frequency.setTargetAtTime(f, t, 0.08);
    this.osc2.frequency.setTargetAtTime(f * 0.5, t, 0.08);
    this.filter.frequency.setTargetAtTime(400 + rpm * 1600, t, 0.1);
    this.gain.gain.setTargetAtTime(this.muted ? 0 : 0.025 + load * 0.05, t, 0.1);
  }

  stop() {
    if (!this.ctx) return;
    this.gain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    const ctx = this.ctx;
    window.setTimeout(() => ctx.close().catch(() => {}), 300);
    this.ctx = null;
    this.osc = this.osc2 = null;
    this.gain = null;
    this.filter = null;
  }
}

/* =================================================================== ride */

const UP = new THREE.Vector3(0, 1, 0);

export class Ride {
  mode: RideMode | null = null;
  view: RideView = "chase";
  /** Live figures for the HUD. */
  hud = { speed: 0, alt: 0, throttle: 0, status: "", crashed: false, gear: "D" };
  /** On-screen controls write here (-1..1); merged with the keyboard. */
  touch = { steer: 0, throttle: 0, pitch: 0 };
  sound = new EngineSound();

  private index: GroundIndex | null = null;
  private keys = new Set<string>();
  private obj: THREE.Group | null = null;
  private wheel: THREE.Object3D | null = null;
  private prop: THREE.Object3D | null = null;
  private pos = new THREE.Vector3();
  private vel = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0;
  private roll = 0;
  private v = 0; // forward speed (m/s)
  private steer = 0;
  private vy = 0;
  private throttle = 0;
  private onGround = true;
  private crashT = 0;
  private bumpT = 0;
  private look = { yaw: 0, pitch: 0, dragging: false, x: 0, y: 0 };
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private saved: { fov: number; near: number } | null = null;
  private wake: { m: THREE.Mesh; life: number }[] = [];
  private wakeClock = 0;
  private probeA: Probe = { ground: 0, solid: 0, water: 0 };
  private listeners: (() => void)[] = [];
  onChange?: () => void;

  constructor(private engine: CityEngine, private life: CityLife, private traffic: Traffic3D) {}

  /** Build the collision index the first time someone gets in. */
  private ensureIndex() {
    if (this.index) return this.index;
    const list: { mesh: THREE.Mesh; kind?: Kind }[] = this.engine.cityMeshes.map((mesh) => ({ mesh }));
    this.life.scenery.hospital.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) list.push({ mesh: o as THREE.Mesh, kind: Kind.Solid });
    });
    list.push({ mesh: this.life.scenery.barrage.solid, kind: Kind.Ground });
    for (const g of [this.life.clock.group, this.life.fair.group]) {
      g.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && !(o instanceof THREE.InstancedMesh)) list.push({ mesh: o as THREE.Mesh, kind: Kind.Solid });
      });
    }
    this.index = new GroundIndex(list);
    return this.index;
  }

  start(mode: RideMode) {
    if (this.mode) this.stop(false);
    this.ensureIndex();
    this.mode = mode;
    this.view = mode === "train" ? "cockpit" : "chase";
    this.hud.crashed = false;
    this.crashT = 0;
    const cam = this.engine.camera;
    this.saved = { fov: cam.fov, near: cam.near };
    cam.near = 0.1;
    cam.fov = 62;
    cam.updateProjectionMatrix();
    this.engine.rig.enabled = false;
    this.engine.cameraDriver = this.frame;
    this.bindInput();
    this.spawn();
    this.camPos.copy(this.pos).addScaledVector(this.forward(), -14).addScaledVector(UP, 6);
    this.sound.start();
    this.onChange?.();
  }

  stop(notify = true) {
    if (!this.mode) return;
    if (this.mode === "train") this.life.train.riding = false;
    this.traffic.player = null;
    if (this.obj) {
      this.engine.scene.remove(this.obj);
      this.obj.traverse((o) => (o as THREE.Mesh).geometry?.dispose?.());
    }
    for (const w of this.wake) this.engine.scene.remove(w.m);
    this.wake = [];
    this.obj = null;
    this.mode = null;
    this.engine.cameraDriver = null;
    this.engine.rig.enabled = true;
    const cam = this.engine.camera;
    if (this.saved) {
      cam.fov = this.saved.fov;
      cam.near = this.saved.near;
      cam.updateProjectionMatrix();
    }
    this.unbindInput();
    this.sound.stop();
    this.engine.rig.flyTo(this.pos.x, this.pos.z, 160, 0.95, undefined, 1.2);
    if (notify) this.onChange?.();
  }

  toggleView() {
    this.view = this.view === "chase" ? "cockpit" : "chase";
    if (this.obj) this.obj.visible = !(this.view === "cockpit" && this.mode === "train");
    this.onChange?.();
  }

  dispose() {
    this.stop(false);
  }

  /* ------------------------------------------------------------- input */

  private bindInput() {
    const down = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
      if (k === "escape") return this.stop();
      if (k === "c" || k === "v") return this.toggleView();
      if (k === "m") {
        this.sound.muted = !this.sound.muted;
        this.onChange?.();
        return;
      }
      this.keys.add(k);
    };
    const up = (e: KeyboardEvent) => this.keys.delete(e.key.toLowerCase());
    const blur = () => this.keys.clear();
    const dom = this.engine.renderer.domElement;
    const pd = (e: PointerEvent) => {
      this.look.dragging = true;
      this.look.x = e.clientX;
      this.look.y = e.clientY;
    };
    const pm = (e: PointerEvent) => {
      if (!this.look.dragging) return;
      this.look.yaw -= (e.clientX - this.look.x) * 0.005;
      this.look.pitch = THREE.MathUtils.clamp(this.look.pitch - (e.clientY - this.look.y) * 0.004, -0.8, 0.6);
      this.look.x = e.clientX;
      this.look.y = e.clientY;
    };
    const pu = () => (this.look.dragging = false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    dom.addEventListener("pointerdown", pd);
    window.addEventListener("pointermove", pm);
    window.addEventListener("pointerup", pu);
    this.listeners = [
      () => window.removeEventListener("keydown", down),
      () => window.removeEventListener("keyup", up),
      () => window.removeEventListener("blur", blur),
      () => dom.removeEventListener("pointerdown", pd),
      () => window.removeEventListener("pointermove", pm),
      () => window.removeEventListener("pointerup", pu),
    ];
  }

  private unbindInput() {
    for (const f of this.listeners) f();
    this.listeners = [];
    this.keys.clear();
  }

  private key(...k: string[]) {
    return k.some((x) => this.keys.has(x)) ? 1 : 0;
  }

  /* ------------------------------------------------------------- spawn */

  private forward(out = new THREE.Vector3()) {
    return out.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
  }

  private spawn() {
    this.v = 0;
    this.vy = 0;
    this.pitch = 0;
    this.roll = 0;
    this.steer = 0;
    this.throttle = 0;
    this.vel.set(0, 0, 0);
    this.look.yaw = this.look.pitch = 0;
    this.onGround = true;
    if (this.obj) this.engine.scene.remove(this.obj);
    this.obj = new THREE.Group();
    this.wheel = null;
    this.prop = null;
    const idx = this.index!;
    if (this.mode === "car") {
      const geo = buildVehicle("sports");
      const body = new THREE.Mesh(geo.body, new THREE.MeshStandardMaterial({ vertexColors: true, color: "#c8102e", roughness: 0.3, metalness: 0.5 }));
      body.castShadow = true;
      const lights = new THREE.Mesh(geo.lights, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
      // Cabin seen from the driver's seat: dashboard, pillars, roof edge and a steering wheel.
      const cabin = new THREE.Mesh(
        mergeParts([
          box(1.7, 0.22, 0.5, 0, 0.82, 0.55, "#1b1c1f"),
          box(0.07, 0.5, 0.07, 0.78, 1.05, 0.55, "#1b1c1f"),
          box(0.07, 0.5, 0.07, -0.78, 1.05, 0.55, "#1b1c1f"),
          box(1.6, 0.06, 0.12, 0, 1.3, 0.5, "#1b1c1f"),
          box(0.32, 0.08, 0.04, -0.4, 0.95, 0.3, "#5ee0ff"),
        ]),
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })
      );
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.025, 6, 20), new THREE.MeshStandardMaterial({ color: "#222" }));
      wheel.position.set(-0.4, 0.98, 0.32);
      wheel.rotation.x = -0.35;
      this.wheel = wheel;
      this.obj.add(body, lights, cabin, wheel);
      // Harbour Drive, heading north into the city.
      this.pos.set(28.5, 0, -108);
      this.yaw = 0;
      // Don't drop onto another car.
      for (let k = 0; k < 12 && this.traffic.cars.some((c) => Math.hypot(c.x - this.pos.x, c.z - this.pos.z) < 7); k++) this.pos.z -= 6;
      const p = idx.probe(this.pos.x, this.pos.z, 6);
      this.pos.y = Number.isFinite(p.ground) ? p.ground : 0.2;
      this.traffic.player = { x: this.pos.x, z: this.pos.z, r: 2.2, v: 0, yaw: this.yaw };
      this.hud.status = "Harbour Drive";
    } else if (this.mode === "plane") {
      const plane = new THREE.Mesh(planeGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.2 }));
      plane.castShadow = true;
      const prop = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 0.05), new THREE.MeshStandardMaterial({ color: "#2b2b2b" }));
      prop.position.set(0, 1.4, 4.35);
      this.prop = prop;
      const panel = new THREE.Mesh(box(1.0, 0.3, 0.3, 0, 1.75, 1.9, "#1b1c1f"), new THREE.MeshStandardMaterial({ vertexColors: true }));
      this.obj.add(plane, prop, panel);
      this.pos.set(RUNWAY.x0 + 8, RUNWAY.y, RUNWAY.z);
      this.yaw = Math.PI / 2; // east along the runway
      const p = idx.probe(this.pos.x, this.pos.z, 6);
      this.pos.y = Number.isFinite(p.ground) ? p.ground : RUNWAY.y;
      this.hud.status = "Runway 09 · full throttle (W), then pull up (↑)";
    } else if (this.mode === "boat") {
      const boat = new THREE.Mesh(boatGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.1 }));
      boat.castShadow = true;
      this.obj.add(boat);
      // Out of the harbour, east of the hotel: first open water.
      let x = 45, z = -120;
      for (let k = 0; k < 120; k++) {
        if (this.navigable(x, z) && this.navigable(x + 6, z) && this.navigable(x + 12, z)) break;
        x += 3;
      }
      this.pos.set(x + 8, -8.2, z);
      this.yaw = Math.PI / 2;
      this.hud.status = "Harbour mouth";
    } else {
      this.life.train.riding = true;
      this.hud.status = "Waiting at the tunnel portal";
    }
    if (this.mode !== "train") this.engine.scene.add(this.obj);
  }

  /** Open water deep enough for the boat at (x, z). */
  private navigable(x: number, z: number) {
    const p = this.index!.probe(x, z, 50, this.probeA);
    if (p.ground > -7.6 || p.solid > -7.6) return false;
    if (Number.isFinite(p.water)) return true;
    return this.engine.beachHeight(x, z) < -8.05;
  }

  /* ------------------------------------------------------------ physics */

  private t = 0;
  private frame = (dt: number) => {
    if (!this.mode) return;
    dt = Math.min(dt, 0.05);
    this.t += dt;
    if (this.mode === "car") this.drive(dt);
    else if (this.mode === "plane") this.fly(dt);
    else if (this.mode === "boat") this.sail(dt);
    this.camera(dt);
    // Look-around eases back when released.
    if (!this.look.dragging) {
      this.look.yaw *= Math.exp(-dt * 1.5);
      this.look.pitch *= Math.exp(-dt * 1.5);
    }
  };

  private nameClock = 0;

  private drive(dt: number) {
    const idx = this.index!;
    const thr = THREE.MathUtils.clamp(this.key("w", "arrowup") - this.key("s", "arrowdown") + this.touch.throttle, -1, 1);
    const st = THREE.MathUtils.clamp(this.key("d", "arrowright") - this.key("a", "arrowleft") + this.touch.steer, -1, 1);
    const boost = this.keys.has("shift");
    const handbrake = this.keys.has(" ");
    const vmax = boost ? 44 : 33;
    // Engine, brakes and drag.
    if (thr > 0) this.v += (this.v < 0 ? 14 : 6.5 * (1 - (this.v / vmax) ** 2)) * thr * dt;
    else if (thr < 0) this.v += (this.v > 0.5 ? -14 : -4 * (1 + this.v / 9)) * -thr * dt;
    this.v -= this.v * 0.12 * dt + Math.sign(this.v) * 0.6 * dt;
    if (handbrake) this.v *= Math.exp(-dt * 2.5);
    if (Math.abs(this.v) < 0.05 && thr === 0) this.v = 0;
    // Steering: quicker lock at low speed, gentler at speed.
    const lock = 0.55 / (1 + Math.abs(this.v) * 0.05);
    this.steer += (st * lock - this.steer) * Math.min(1, dt * 6);
    this.yaw -= (this.v / 2.6) * Math.tan(this.steer) * dt;
    // Move, checking the bumper for walls and the road height under the car.
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const next = this.pos.clone().addScaledVector(fwd, this.v * dt);
    const nose = next.clone().addScaledVector(fwd, Math.sign(this.v || 1) * 2.2);
    // Probe both corners of the bumper.
    let wall = false;
    for (const off of [-0.8, 0.8]) {
      const pn = idx.probe(nose.x + fwd.z * off, nose.z - fwd.x * off, this.pos.y + 1.0);
      if ((pn.solid > this.pos.y + 1.6 && pn.solid - Math.max(pn.ground, -50) > 1.2) || !Number.isFinite(pn.ground) || pn.ground < this.pos.y - 4) wall = true;
    }
    // Other cars.
    let hitCar = false;
    for (const c of this.traffic.cars) {
      const d = Math.hypot(c.x - nose.x, c.z - nose.z);
      if (d < c.len * 0.45 + 1.0) {
        hitCar = true;
        break;
      }
    }
    if (wall || hitCar) {
      if (Math.abs(this.v) > 4) this.bumpT = 0.35;
      this.v = -this.v * 0.25;
    } else {
      this.pos.x = next.x;
      this.pos.z = next.z;
    }
    const pc = idx.probe(this.pos.x, this.pos.z, this.pos.y + 1.0);
    const g = Number.isFinite(pc.ground) ? pc.ground : this.pos.y;
    if (g < this.pos.y - 0.25) {
      this.vy -= 9.8 * dt;
      this.pos.y = Math.max(g, this.pos.y + this.vy * dt);
    } else {
      this.vy = 0;
      this.pos.y += (g - this.pos.y) * Math.min(1, dt * 18);
    }
    // Body pitch and roll from the ground under the axles and sides.
    const f = idx.probe(this.pos.x + fwd.x * 1.4, this.pos.z + fwd.z * 1.4, this.pos.y + 1).ground;
    const b = idx.probe(this.pos.x - fwd.x * 1.4, this.pos.z - fwd.z * 1.4, this.pos.y + 1).ground;
    const tp = Number.isFinite(f) && Number.isFinite(b) ? Math.atan2(f - b, 2.8) : 0;
    this.pitch += (tp - this.pitch) * Math.min(1, dt * 8);
    const lean = THREE.MathUtils.clamp(-this.steer * this.v * 0.012, -0.06, 0.06);
    this.roll += (lean - this.roll) * Math.min(1, dt * 5);
    this.obj!.position.copy(this.pos);
    this.obj!.rotation.set(-this.pitch, this.yaw, this.roll, "YXZ");
    if (this.wheel) this.wheel.rotation.z = this.steer * 4;
    this.traffic.player = { x: this.pos.x, z: this.pos.z, r: 2.2, v: Math.max(0, this.v), yaw: this.yaw };
    this.hud.speed = Math.abs(this.v) * 3.6;
    this.hud.gear = this.v < -0.3 ? "R" : this.v < 0.3 && thr === 0 ? "N" : "D";
    this.nameClock -= dt;
    if (this.nameClock <= 0) {
      this.nameClock = 0.4;
      this.hud.status = this.roadName();
    }
    this.sound.set(55, Math.min(1, Math.abs(this.v) / vmax + (thr > 0 ? 0.08 : 0)), Math.abs(thr));
  }

  /** Name of the road under the car (nearest link within a few metres). */
  private roadName() {
    const { x, z } = this.pos;
    let best = 9;
    let name = "";
    for (const [a, b] of ROAD_LINKS) {
      const [ax, az] = ROAD_NODES[a], [bx, bz] = ROAD_NODES[b];
      const dx = bx - ax, dz = bz - az;
      const t = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      const d = Math.hypot(ax + dx * t - x, az + dz * t - z);
      if (d < best) {
        best = d;
        name = ROAD_NAMES[`${a}-${b}`] ?? ROAD_NAMES[`${b}-${a}`] ?? "";
      }
    }
    return name || "Off the main roads";
  }

  private fly(dt: number) {
    const idx = this.index!;
    if (this.crashT > 0) {
      this.crashT -= dt;
      this.hud.crashed = true;
      if (this.crashT <= 0) {
        this.hud.crashed = false;
        this.spawn();
        this.engine.scene.add(this.obj!);
        this.camPos.copy(this.pos).addScaledVector(this.forward(), -20).addScaledVector(UP, 6);
      }
      return;
    }
    const dThr = this.key("w") - this.key("s");
    this.throttle = THREE.MathUtils.clamp(this.throttle + (dThr + (this.touch.throttle || 0)) * dt * 0.6, 0, 1);
    const pitchIn = THREE.MathUtils.clamp(this.key("arrowup") - this.key("arrowdown") + this.touch.pitch, -1, 1);
    const bankIn = THREE.MathUtils.clamp(this.key("d", "arrowright") - this.key("a", "arrowleft") + this.touch.steer, -1, 1);
    const boost = this.keys.has("shift") ? 1.25 : 1;
    // Speed: thrust against drag, slowed by climbing.
    const target = (18 + this.throttle * 62) * boost;
    this.v += (target - this.v) * 0.35 * dt - Math.sin(this.pitch) * 9.8 * 0.55 * dt;
    if (this.onGround) {
      this.v = Math.max(0, this.v - (this.throttle < 0.05 ? 6 : 0) * dt);
      this.roll += (0 - this.roll) * Math.min(1, dt * 5);
      this.yaw -= bankIn * 0.45 * Math.min(1, this.v / 8) * dt;
      // Rotate at about 110 km/h.
      const want = this.v > 30 ? Math.max(0, pitchIn) * 0.22 : 0;
      this.pitch += (want - this.pitch) * Math.min(1, dt * 2);
      if (this.v > 31 && this.pitch > 0.08) {
        this.onGround = false;
        this.vy = 2;
      }
      const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      const next = this.pos.clone().addScaledVector(fwd, this.v * dt);
      const p = idx.probe(next.x, next.z, this.pos.y + 1);
      if (p.solid > this.pos.y + 1.5 || !Number.isFinite(p.ground)) {
        this.v = 0;
      } else {
        this.pos.set(next.x, p.ground, next.z);
      }
    } else {
      // Bank to turn; pitch to climb or dive; stall below ~85 km/h.
      this.roll += (bankIn * 0.8 - this.roll) * Math.min(1, dt * 1.8);
      this.pitch = THREE.MathUtils.clamp(this.pitch + pitchIn * 0.55 * dt, -0.7, 0.6);
      if (!pitchIn) this.pitch *= Math.exp(-dt * 0.25);
      this.yaw -= (9.8 * Math.tan(this.roll)) / Math.max(this.v, 18) * dt;
      const stall = this.v < 24 ? (24 - this.v) / 24 : 0;
      if (stall > 0) this.pitch -= stall * 0.6 * dt;
      const fwd = this.forward();
      this.pos.addScaledVector(fwd, this.v * dt);
      this.pos.y -= stall * 6 * dt;
      this.vy = fwd.y * this.v - stall * 6;
      // Keep within the valley.
      const dx = this.pos.x - CENTER[0], dz = this.pos.z - CENTER[2];
      const R = Math.hypot(dx, dz);
      if (R > 880) {
        const out = Math.atan2(dx, dz);
        let d = out + Math.PI - this.yaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        this.yaw += Math.sign(d) * 0.5 * dt;
        this.hud.status = "Turning back — mountains ahead";
      } else this.hud.status = this.pos.y < 40 ? "Low level" : "Cruising";
      this.pos.y = Math.min(this.pos.y, 420);
      const p = idx.probe(this.pos.x, this.pos.z);
      const g = Number.isFinite(p.ground) ? p.ground : -Infinity;
      if (Number.isFinite(p.solid) && this.pos.y < p.solid && this.pos.y > g) {
        // Flew into a building.
        this.crash();
      } else if (Number.isFinite(g) && this.pos.y <= g + 0.6) {
        const gentle = this.pitch > -0.22 && Math.abs(this.roll) < 0.35 && this.vy > -7;
        if (gentle) {
          this.onGround = true;
          this.pos.y = g;
          this.pitch = 0;
          this.hud.status = "Touchdown";
        } else this.crash();
      } else if (this.pos.y < -8) this.crash();
    }
    this.obj!.position.copy(this.pos);
    this.obj!.rotation.set(-this.pitch, this.yaw, this.roll, "YXZ");
    if (this.prop) this.prop.rotation.z += (8 + this.throttle * 60) * dt;
    this.hud.speed = this.v * 3.6;
    this.hud.alt = Math.max(0, this.pos.y);
    this.hud.throttle = this.throttle;
    this.sound.set(70, this.throttle, 0.4 + this.throttle * 0.6);
  }

  private crash() {
    this.crashT = 2.5;
    this.bumpT = 0.6;
    this.hud.crashed = true;
    this.hud.status = "Crashed — back to the runway";
    this.v = 0;
  }

  private sail(dt: number) {
    const thr = THREE.MathUtils.clamp(this.key("w", "arrowup") - this.key("s", "arrowdown") + this.touch.throttle, -1, 1);
    const st = THREE.MathUtils.clamp(this.key("d", "arrowright") - this.key("a", "arrowleft") + this.touch.steer, -1, 1);
    const boost = this.keys.has("shift") ? 1.35 : 1;
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const side = new THREE.Vector3(fwd.z, 0, -fwd.x);
    let vf = this.vel.dot(fwd);
    let vs = this.vel.dot(side);
    vf += (thr > 0 ? 7 * boost : thr < 0 ? 4 : 0) * thr * dt;
    vf *= Math.exp(-dt * (0.18 + Math.abs(vf) * 0.006));
    vs *= Math.exp(-dt * 1.6); // the hull grips, but drifts in fast turns
    const steerRate = st * 0.75 * THREE.MathUtils.clamp(Math.abs(vf) / 5, 0.15, 1) * Math.sign(vf || 1);
    this.yaw -= steerRate * dt;
    this.vel.copy(fwd).multiplyScalar(vf).addScaledVector(side, vs);
    const next = this.pos.clone().addScaledVector(this.vel, dt);
    const bow = next.clone().addScaledVector(fwd, 2.6 * Math.sign(vf || 1));
    if (this.navigable(bow.x, bow.z) && this.navigable(next.x, next.z)) {
      this.pos.x = next.x;
      this.pos.z = next.z;
    } else {
      if (this.vel.length() > 4) this.bumpT = 0.3;
      this.vel.multiplyScalar(-0.3);
    }
    const t = this.t;
    const speed = this.vel.length();
    const p = this.index!.probe(this.pos.x, this.pos.z, 50, this.probeA);
    const level = Number.isFinite(p.water) ? p.water : -8.2;
    this.pos.y = level + 0.05 + Math.sin(t * 2.1) * 0.08 + Math.sin(t * 1.3 + this.pos.x * 0.1) * 0.06;
    this.pitch += (Math.min(0.12, vf * 0.006) + Math.sin(t * 1.7) * 0.02 - this.pitch) * Math.min(1, dt * 3);
    this.roll += (-steerRate * 0.25 + Math.sin(t * 1.1) * 0.025 - this.roll) * Math.min(1, dt * 3);
    this.obj!.position.copy(this.pos);
    this.obj!.rotation.set(-this.pitch, this.yaw, this.roll, "YXZ");
    // Foam wake.
    this.wakeClock -= dt;
    if (speed > 2 && this.wakeClock <= 0) {
      this.wakeClock = 0.06;
      let w = this.wake.find((x) => x.life <= 0);
      if (!w && this.wake.length < 70) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: wakeTex(), color: "#ffffff", transparent: true, depthWrite: false }));
        m.rotation.x = -Math.PI / 2;
        m.renderOrder = 3;
        this.engine.scene.add(m);
        w = { m, life: 0 };
        this.wake.push(w);
      }
      if (w) {
        w.life = 1;
        w.m.position.set(this.pos.x - fwd.x * 2.8, level + 0.07, this.pos.z - fwd.z * 2.8);
        w.m.scale.setScalar(1.5);
      }
    }
    for (const w of this.wake) {
      if (w.life <= 0) continue;
      w.life -= dt / 2.5;
      w.m.scale.setScalar(1.5 + (1 - w.life) * 5);
      (w.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, w.life) * 0.7;
      w.m.visible = w.life > 0;
    }
    this.hud.speed = speed * 3.6;
    this.hud.status = Number.isFinite(p.water) ? "On the river" : "Open sea";
    this.sound.set(60, Math.min(1, speed / 28), Math.abs(thr));
  }

  /* ------------------------------------------------------------ cameras */

  private camera(dt: number) {
    const cam = this.engine.camera;
    if (this.mode === "train") return this.trainCamera(dt);
    const obj = this.obj!;
    const shake = this.bumpT > 0 ? this.bumpT * 0.6 : 0;
    this.bumpT = Math.max(0, this.bumpT - dt);
    const speed = this.hud.speed / 3.6;
    cam.fov += (62 + Math.min(14, speed * 0.25) - cam.fov) * Math.min(1, dt * 2);
    cam.updateProjectionMatrix();
    if (this.view === "cockpit") {
      const seat = this.mode === "car" ? new THREE.Vector3(-0.4, 1.02, 0.0) : this.mode === "plane" ? new THREE.Vector3(0, 2.0, 1.1) : new THREE.Vector3(-0.45, 1.75, -0.2);
      obj.updateMatrixWorld();
      cam.position.copy(seat).applyMatrix4(obj.matrixWorld);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.look.pitch - 0.04, Math.PI + this.look.yaw, 0, "YXZ"));
      cam.quaternion.copy(obj.quaternion).multiply(q);
    } else {
      const back = this.mode === "plane" ? 22 : this.mode === "boat" ? 11 : 8.5;
      const high = this.mode === "plane" ? 6 : this.mode === "boat" ? 4.2 : 3.2;
      const dir = new THREE.Vector3(Math.sin(this.yaw + this.look.yaw), 0, Math.cos(this.yaw + this.look.yaw));
      const want = this.pos.clone().addScaledVector(dir, -back).addScaledVector(UP, high + this.look.pitch * -8);
      if (this.mode === "plane") want.addScaledVector(UP, -Math.sin(this.pitch) * back * 0.6);
      // Keep the camera above ground and out of buildings.
      const p = this.index!.probe(want.x, want.z, want.y + 3);
      const floor = Math.max(p.ground, Number.isFinite(p.water) ? p.water : -Infinity) + 1.2;
      if (want.y < floor) want.y = floor;
      if (p.solid > want.y - 1 && p.solid < want.y + 40 && this.mode === "car") want.lerp(this.pos.clone().addScaledVector(UP, high + 1.5), 0.6);
      this.camPos.lerp(want, 1 - Math.exp(-dt * (this.mode === "plane" ? 3.5 : 5)));
      cam.position.copy(this.camPos);
      this.camLook.copy(this.pos).addScaledVector(UP, this.mode === "plane" ? 2 : 1.2).addScaledVector(this.forward(), 6);
      cam.up.copy(UP);
      cam.lookAt(this.camLook);
      if (this.mode === "plane") cam.rotateZ(this.roll * 0.35);
    }
    if (shake) cam.position.add(new THREE.Vector3((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake));
  }

  private trainCamera(dt: number) {
    const cam = this.engine.camera;
    const s = this.life.train.rideState;
    this.pos.set(s.x, RAIL.y, RAIL.z);
    this.hud.speed = s.v * 3.6;
    this.hud.status = this.life.train.status;
    this.sound.set(38, Math.min(1, s.v / 13), s.v > 0.5 ? 0.6 : 0.2);
    const yaw = s.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    let pos: THREE.Vector3;
    let look: THREE.Vector3;
    if (!s.visible) {
      // Waiting at the tunnel mouth for the next run.
      const x = s.dir > 0 ? RAIL.x0 + 14 : RAIL.x1 - 14;
      pos = new THREE.Vector3(x, RAIL.y + 3.4, RAIL.z + 6);
      look = new THREE.Vector3(s.dir > 0 ? RAIL.x0 : RAIL.x1, RAIL.y + 2, RAIL.z);
      this.hud.status = "Waiting at the tunnel portal · train due";
    } else if (this.view === "cockpit") {
      // Footplate of the locomotive, looking down the line past the boiler.
      const cab = s.x - s.dir * (s.loco - 1.6);
      pos = new THREE.Vector3(cab, RAIL.y + 3.35, RAIL.z - 0.55 * s.dir);
      look = new THREE.Vector3(cab + fx * 30, RAIL.y + 2.4, RAIL.z + fz * 30 - 0.4 * s.dir);
    } else {
      pos = new THREE.Vector3(s.x - fx * 18, RAIL.y + 7, RAIL.z + 9);
      look = new THREE.Vector3(s.x, RAIL.y + 2, RAIL.z);
    }
    const k = 1 - Math.exp(-dt * 6);
    this.camPos.lerp(pos, this.camPos.distanceTo(pos) > 40 ? 1 : k);
    cam.position.copy(this.camPos);
    cam.up.copy(UP);
    cam.lookAt(look);
    cam.rotateY(this.look.yaw);
    cam.rotateX(this.look.pitch);
    // A gentle sway of the footplate.
    if (s.visible && this.view === "cockpit") cam.rotateZ(Math.sin(this.t * 3.1) * 0.006 * Math.min(1, s.v / 6));
  }
}

let WAKE: THREE.Texture | null = null;
function wakeTex() {
  return (WAKE ??= softTexture(64));
}
