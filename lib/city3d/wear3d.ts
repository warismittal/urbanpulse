/**
 * Wear and weather: the little things that make the city feel lived-in.
 *
 *  - Potholes: a few dozen worn patches on the roads (broken asphalt rim, a dark hollow, loose
 *    gravel, some holding rainwater). Driving over one gives your car a jolt.
 *  - Falling leaves: leaves let go of the trees near you and drift down on the wind, spinning,
 *    then settle on the ground for a while before they fade.
 *  - Metals: every metal in the world weathers — iron and steel pick up rust (heavier low down,
 *    in streaks), polished brass and gold keep a fine shimmer of glints.
 */
import * as THREE from "three";
import type { Traffic3D } from "./traffic3d";
import { FOLIAGE_WIND, patchMetal } from "./shaders";

/* ================================================================ potholes */

/** Where the potholes are (for the ride's jolt): centre and radius. */
export const POTHOLES: { x: number; z: number; r: number }[] = [];

function potholeTexture(seed: number, wet: boolean) {
  const S = 128;
  const cv = document.createElement("canvas");
  cv.width = cv.height = S;
  const g = cv.getContext("2d")!;
  let k = seed * 9301 + 49297;
  const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647);
  // An irregular outline: a wobbly circle.
  const pts: [number, number][] = [];
  const n = 22;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, r = S * (0.3 + rnd() * 0.12);
    pts.push([S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r * (0.75 + rnd() * 0.2)]);
  }
  const path = (grow: number) => {
    g.beginPath();
    pts.forEach(([x, y], i) => {
      const dx = x - S / 2, dy = y - S / 2;
      const X = S / 2 + dx * grow, Y = S / 2 + dy * grow;
      if (i === 0) g.moveTo(X, Y);
      else g.lineTo(X, Y);
    });
    g.closePath();
  };
  // Worn, lighter asphalt round the edge, cracks running out.
  path(1.35);
  g.fillStyle = "rgba(120,118,112,0.55)";
  g.fill();
  g.strokeStyle = "rgba(25,24,22,0.7)";
  g.lineWidth = 1.2;
  for (let c = 0; c < 7; c++) {
    let x = S / 2, y = S / 2;
    const a0 = rnd() * Math.PI * 2;
    g.beginPath();
    g.moveTo(x + Math.cos(a0) * S * 0.3, y + Math.sin(a0) * S * 0.3);
    for (let s = 0; s < 6; s++) {
      x += Math.cos(a0 + (rnd() - 0.5) * 1.2) * S * 0.05 + Math.cos(a0) * S * 0.03;
      y += Math.sin(a0 + (rnd() - 0.5) * 1.2) * S * 0.05 + Math.sin(a0) * S * 0.03;
      g.lineTo(x + Math.cos(a0) * S * 0.25, y + Math.sin(a0) * S * 0.25);
    }
    g.stroke();
  }
  // The hollow: dark, darker in the middle, gravel speckles.
  path(1);
  const grd = g.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S * 0.42);
  grd.addColorStop(0, wet ? "rgba(28,34,40,1)" : "rgba(30,28,26,1)");
  grd.addColorStop(0.75, wet ? "rgba(40,44,48,1)" : "rgba(48,45,42,1)");
  grd.addColorStop(1, "rgba(70,67,62,1)");
  g.fillStyle = grd;
  g.fill();
  g.save();
  path(1);
  g.clip();
  for (let i = 0; i < 260; i++) {
    const v = 60 + rnd() * 90;
    g.fillStyle = `rgba(${v},${v - 4},${v - 10},${0.5 + rnd() * 0.5})`;
    const s = 0.8 + rnd() * 2.2;
    g.fillRect(S * (0.18 + rnd() * 0.64), S * (0.18 + rnd() * 0.64), s, s);
  }
  if (wet) {
    // A puddle catching the sky.
    path(0.62);
    g.fillStyle = "rgba(150,170,185,0.55)";
    g.fill();
  }
  g.restore();
  // A darker shadow line inside the top edge sells the depth.
  path(0.96);
  g.strokeStyle = "rgba(10,10,10,0.6)";
  g.lineWidth = 3;
  g.stroke();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class Potholes {
  group = new THREE.Group();

  constructor(traffic: Traffic3D, count = 38) {
    this.group.name = "potholes";
    POTHOLES.length = 0;
    if (typeof document === "undefined") return;
    // A handful of looks, shared.
    const mats = [0, 1, 2, 3, 4, 5].map((i) => {
      const wet = i % 3 === 0;
      return new THREE.MeshStandardMaterial({
        map: potholeTexture(i + 1, wet),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        roughness: wet ? 0.25 : 0.95,
        metalness: 0,
      });
    });
    const chunkMat = new THREE.MeshStandardMaterial({ color: "#4a4844", roughness: 0.95 });
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const edges = traffic.edges.filter((e) => e.length > 34 && e.heights.length > 1);
    for (let i = 0; i < count && edges.length; i++) {
      const e = edges[Math.floor(rnd() * edges.length)];
      const a = traffic.nodes[e.from];
      const s = e.s0 + 6 + rnd() * Math.max(1, e.s1 - e.s0 - 12);
      const lat = (rnd() - 0.5) * 3.6;
      const x = a.x + e.dir.x * s - e.dir.y * lat, z = a.y + e.dir.y * s + e.dir.x * lat;
      if (POTHOLES.some((p) => Math.hypot(p.x - x, p.z - z) < 20)) continue;
      const y = traffic.heightAt(e.id, s);
      const r = 0.45 + rnd() * 0.55;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2.8, r * 2.8).rotateX(-Math.PI / 2), mats[i % mats.length]);
      m.position.set(x, y + 0.025, z);
      m.rotation.y = rnd() * Math.PI * 2;
      m.receiveShadow = true;
      this.group.add(m);
      // A few loose chunks of asphalt kicked out of the hole.
      for (let c = 0; c < 4; c++) {
        const b = new THREE.Mesh(new THREE.DodecahedronGeometry(0.035 + rnd() * 0.05, 0), chunkMat);
        const ca = rnd() * Math.PI * 2, cr = r * (1.05 + rnd() * 0.6);
        b.position.set(x + Math.cos(ca) * cr, y + 0.03, z + Math.sin(ca) * cr);
        b.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
        b.scale.y = 0.5;
        this.group.add(b);
      }
      POTHOLES.push({ x, z, r });
    }
  }
}

/* ========================================================== falling leaves */

/**
 * Leaves let go of the trees round the camera, drift down on the wind (spinning and
 * fluttering), rest on the ground a while, then fade. Spawn points are sampled from the
 * foliage meshes in the scene, so wherever there are trees, leaves fall.
 */
export class FallingLeaves {
  group = new THREE.Group();
  private mesh: THREE.InstancedMesh;
  private pts: Float32Array = new Float32Array(0); // x, y, z, ground
  private grid = new Map<number, number[]>();
  private L: { x: number; y: number; z: number; vx: number; vz: number; ground: number; rx: number; ry: number; rz: number; sp: number; ph: number; rest: number; live: boolean; s: number }[] = [];
  private tmp = new THREE.Object3D();
  private spawnT = 0;
  /** Ground height under a point (a raycast, cached per 8 m cell); without it, the canopy's base. */
  groundAt: ((x: number, z: number) => number | null | undefined) | null = null;
  private groundCache = new Map<number, number>();
  private ground(x: number, z: number, fallback: number) {
    if (!this.groundAt) return Math.min(fallback, 0.1);
    const key = Math.floor(x / 8) * 100003 + Math.floor(z / 8);
    let g = this.groundCache.get(key);
    if (g === undefined) {
      const h = this.groundAt(x, z);
      g = typeof h === "number" && Number.isFinite(h) ? h : Math.min(fallback, 0.1);
      this.groundCache.set(key, g);
    }
    return g;
  }

  constructor(count = 360) {
    // A small curved leaf: a pointed oval in two halves either side of a midrib.
    const g = new THREE.BufferGeometry();
    const P: number[] = [], C: number[] = [];
    const seg = 6;
    for (let i = 0; i < seg; i++) {
      const t0 = i / seg, t1 = (i + 1) / seg;
      const w = (t: number) => Math.sin(t * Math.PI) * 0.045;
      const y = (t: number) => (t - 0.5) * 0.12;
      const bend = (t: number) => Math.sin(t * Math.PI) * 0.01;
      for (const s of [-1, 1]) {
        P.push(0, y(t0), 0, s * w(t0), y(t0), bend(t0), s * w(t1), y(t1), bend(t1));
        P.push(0, y(t0), 0, s * w(t1), y(t1), bend(t1), 0, y(t1), 0);
      }
    }
    for (let i = 0; i < P.length / 3; i++) C.push(1, 1, 1);
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
    g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.75 });
    this.mesh = new THREE.InstancedMesh(g, mat, count);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    // Greens turning gold and russet.
    const pal = ["#5d7a2c", "#7c8f2a", "#a89b2c", "#c9a237", "#c7792b", "#9a4f24", "#6e8a3a"].map((c) => new THREE.Color(c));
    for (let i = 0; i < count; i++) {
      this.mesh.setColorAt(i, pal[i % pal.length].clone().multiplyScalar(0.85 + Math.random() * 0.3));
      this.L.push({ x: 0, y: -999, z: 0, vx: 0, vz: 0, ground: 0, rx: 0, ry: 0, rz: 0, sp: 0, ph: 0, rest: 0, live: false, s: 0 });
      this.tmp.scale.setScalar(0);
      this.tmp.updateMatrix();
      this.mesh.setMatrixAt(i, this.tmp.matrix);
    }
    this.group.add(this.mesh);
  }

  /** Find the trees: sample the canopy of every foliage mesh in the scene. */
  collect(scene: THREE.Object3D) {
    this.groundCache.clear();
    const pts: number[] = [];
    const v = new THREE.Vector3();
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.geometry) return;
      const mats = (Array.isArray(m.material) ? m.material : [m.material]) as THREE.Material[];
      const leafy = /tree|forest|leaf|foliage|canopy/i.test(m.name) || mats.some((x) => /tree|forest|leaf|foliage|canopy/i.test(x?.name ?? ""));
      if (!leafy || (m as THREE.InstancedMesh).isInstancedMesh) return;
      const pos = m.geometry.getAttribute("position");
      if (!pos) return;
      let lo = Infinity;
      for (let i = 0; i < pos.count; i += 23) lo = Math.min(lo, v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).y);
      const step = Math.max(1, Math.floor(pos.count / 1500));
      for (let i = 0; i < pos.count; i += step) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        if (v.y > lo + 2) pts.push(v.x, v.y, v.z, lo);
      }
    });
    this.pts = new Float32Array(pts);
    this.grid.clear();
    for (let i = 0; i < this.pts.length / 4; i++) {
      const key = this.cell(this.pts[i * 4], this.pts[i * 4 + 2]);
      let a = this.grid.get(key);
      if (!a) this.grid.set(key, (a = []));
      a.push(i);
    }
  }
  private cell(x: number, z: number) {
    return Math.floor(x / 40) * 10007 + Math.floor(z / 40);
  }

  /** Spawn near `cam`, step every leaf. `wind` is the foliage wind clock. */
  update(dt: number, cam: THREE.Vector3, night: number) {
    if (!this.pts.length) return;
    dt = Math.min(dt, 0.05);
    const gust = FOLIAGE_WIND.uGust.value;
    const wx = 1.1 * gust, wz = 0.45 * gust; // the breeze blows roughly east
    // Let go of a few leaves a second from trees within ~70 m.
    this.spawnT += dt * (night > 0.6 ? 4 : 9) * (0.6 + gust * 0.6);
    while (this.spawnT > 1) {
      this.spawnT -= 1;
      const i = this.L.findIndex((l) => !l.live);
      if (i < 0) break;
      const cx = Math.floor(cam.x / 40) + Math.floor(Math.random() * 5) - 2, cz = Math.floor(cam.z / 40) + Math.floor(Math.random() * 5) - 2;
      const list = this.grid.get(cx * 10007 + cz);
      if (!list || !list.length) continue;
      const p = list[Math.floor(Math.random() * list.length)] * 4;
      const l = this.L[i];
      Object.assign(l, {
        x: this.pts[p], y: this.pts[p + 1], z: this.pts[p + 2], ground: this.ground(this.pts[p], this.pts[p + 2], this.pts[p + 3]) + 0.03,
        vx: wx * (0.5 + Math.random()), vz: wz * (0.5 + Math.random()),
        rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6, sp: 2 + Math.random() * 5, ph: Math.random() * 6,
        rest: 0, live: true, s: 0.8 + Math.random() * 0.5,
      });
    }
    const t = performance.now() / 1000;
    for (let i = 0; i < this.L.length; i++) {
      const l = this.L[i];
      if (!l.live) continue;
      const m = this.tmp;
      if (l.y > l.ground) {
        // Falling: a slow sink with a side-to-side flutter, carried on the wind.
        const flutter = Math.sin(t * 2.4 + l.ph);
        l.x += (l.vx + flutter * 0.6) * dt;
        l.z += (l.vz + Math.cos(t * 1.9 + l.ph) * 0.5) * dt;
        l.y -= (0.85 + Math.abs(flutter) * 0.5) * dt;
        l.rx += l.sp * dt;
        l.rz += l.sp * 0.7 * dt;
        l.ry += dt;
        if (l.y <= l.ground) {
          l.y = l.ground;
          l.rx = -Math.PI / 2 + (Math.random() - 0.5) * 0.3; // lying flat
          l.rz = 0;
        }
        m.scale.setScalar(l.s);
      } else {
        // Resting on the ground, then shrinking away.
        l.rest += dt;
        const k = l.rest < 10 ? 1 : Math.max(0, 1 - (l.rest - 10) / 3);
        m.scale.setScalar(l.s * k);
        if (k <= 0 || Math.hypot(l.x - cam.x, l.z - cam.z) > 140) l.live = false;
      }
      m.position.set(l.x, l.y, l.z);
      m.rotation.set(l.rx, l.ry, l.rz);
      if (!l.live) m.scale.setScalar(0);
      m.updateMatrix();
      this.mesh.setMatrixAt(i, m.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/* ================================================================== metals */

/**
 * Weather every metal in the scene once: iron and steel rust, brass and gold shimmer.
 * Materials can opt out with `userData.noWeather = true`.
 */
export function weatherMetals(root: THREE.Object3D) {
  const seen = new Set<THREE.Material>();
  const hsl = { h: 0, s: 0, l: 0 };
  let n = 0;
  root.traverse((o) => {
    const m0 = (o as THREE.Mesh).material;
    if (!m0 || (o as THREE.SkinnedMesh).isSkinnedMesh) return;
    for (const m of (Array.isArray(m0) ? m0 : [m0]) as THREE.MeshStandardMaterial[]) {
      if (seen.has(m) || !m.isMeshStandardMaterial || m.userData.noWeather || m.metalness < 0.45 || m.transparent) continue;
      seen.add(m);
      m.color.getHSL(hsl);
      // Warm, saturated metals (gold, brass, bronze) are kept polished; the rest weather.
      const precious = hsl.h > 0.05 && hsl.h < 0.17 && hsl.s > 0.3;
      patchMetal(m, precious ? 0 : m.vertexColors ? 0.22 : hsl.l > 0.6 ? 0.3 : 0.6);
      n++;
    }
  });
  return n;
}
