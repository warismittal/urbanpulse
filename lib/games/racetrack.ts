/**
 * The Pulse GP circuit: a 1.36 km closed loop with a long main straight, sweepers, a
 * climbing esses section and two tight hairpins, gently rolling (up to 7 m of elevation).
 *
 * The centre line is sampled every ~1.1 m. Each sample has its position, unit tangent, left
 * normal, signed curvature (+ = turning left), the racing line (lateral offset that hugs the
 * inside of corners) and the speed a good driver can carry there (corner limits, with the
 * braking zones worked backwards from them). Pure maths, no rendering — the game zone's
 * screens and the 3D racer both use it.
 */
import * as THREE from "three";

/** Control points: x, z, height. */
const CTRL: [number, number, number][] = [
  [0, 0, 0], [90, 0, 0], [170, 0, 1], [225, -12, 2], [245, -55, 3], [225, -95, 4], [185, -110, 5], [155, -140, 6],
  [165, -190, 7], [205, -212, 7], [248, -235, 6], [258, -282, 4], [220, -315, 2], [140, -322, 0], [65, -305, -1], [18, -282, 0],
  [2, -240, 1], [16, -196, 2], [6, -162, 3], [-30, -145, 3], [-75, -162, 2], [-120, -150, 1], [-130, -95, 1], [-100, -50, 0], [-60, -10, 0],
];

/** Half the road width, kerb width, and where the barriers stand (from the centre line). */
export const HALF = 7;
export const KERB = 1.4;
export const WALL = 13;

export interface Near {
  i: number;
  /** Distance along the lap (m). */
  s: number;
  /** Offset to the left of the centre line (m). */
  lat: number;
  /** Track height here. */
  y: number;
}

export class RaceTrack {
  readonly n: number;
  readonly L: number;
  readonly ds: number;
  /** x, y, z per sample. */
  readonly P: Float32Array;
  /** Tangent (x, z) and left normal (x, z). */
  readonly T: Float32Array;
  readonly N: Float32Array;
  /** Signed curvature, smoothed (1/m, + left). */
  readonly K: Float32Array;
  /** Racing line: lateral offset (m). */
  readonly line: Float32Array;
  /** Speed limit for a driver with `alat` of grip (m/s), braking zones included. */
  readonly vmax: Float32Array;
  readonly bounds: { x0: number; x1: number; z0: number; z1: number };

  constructor(n = 1200, alat = 16, brake = 13) {
    const curve = new THREE.CatmullRomCurve3(
      CTRL.map(([x, z, y]) => new THREE.Vector3(x, y, z)),
      true,
      "centripetal"
    );
    const pts = curve.getSpacedPoints(n);
    pts.pop();
    this.n = n;
    this.L = curve.getLength();
    this.ds = this.L / n;
    this.P = new Float32Array(n * 3);
    this.T = new Float32Array(n * 2);
    this.N = new Float32Array(n * 2);
    this.K = new Float32Array(n);
    this.line = new Float32Array(n);
    this.vmax = new Float32Array(n);
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    pts.forEach((p, i) => {
      this.P[i * 3] = p.x;
      this.P[i * 3 + 1] = p.y;
      this.P[i * 3 + 2] = p.z;
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
      z0 = Math.min(z0, p.z);
      z1 = Math.max(z1, p.z);
    });
    this.bounds = { x0, x1, z0, z1 };
    const yaw = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
      const tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1;
      this.T[i * 2] = tx / l;
      this.T[i * 2 + 1] = tz / l;
      // Facing +z, left is +x: left = (tz, -tx).
      this.N[i * 2] = tz / l;
      this.N[i * 2 + 1] = -tx / l;
      yaw[i] = Math.atan2(tx, tz);
    }
    // Curvature from the change of heading over ±5 samples, then smoothed.
    const raw = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let d = yaw[(i + 5) % n] - yaw[(i - 5 + n) % n];
      d = Math.atan2(Math.sin(d), Math.cos(d));
      raw[i] = d / (10 * this.ds);
    }
    const W = 14;
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let k = -W; k <= W; k++) s += raw[(i + k + n) % n];
      this.K[i] = s / (2 * W + 1);
    }
    // Racing line: in towards the apex, wider on the way in and out.
    for (let i = 0; i < n; i++) this.line[i] = THREE.MathUtils.clamp(this.K[i] * 140, -HALF + 2, HALF - 2);
    // Corner speeds, then brake backwards from each corner (twice round to wrap).
    for (let i = 0; i < n; i++) this.vmax[i] = Math.min(80, Math.sqrt(alat / Math.max(1e-4, Math.abs(raw[i]) * 0.6 + Math.abs(this.K[i]) * 0.4)));
    for (let r = 0; r < 2; r++)
      for (let i = n - 1; i >= 0; i--) {
        const nx = this.vmax[(i + 1) % n];
        this.vmax[i] = Math.min(this.vmax[i], Math.sqrt(nx * nx + 2 * brake * this.ds));
      }
  }

  /** Wrap a distance difference into (-L/2, L/2]. */
  wrap(d: number) {
    const L = this.L;
    d = ((d % L) + L) % L;
    return d > L / 2 ? d - L : d;
  }

  idx(s: number) {
    const n = this.n;
    return ((Math.floor(s / this.ds) % n) + n) % n;
  }

  /** Point on the track at distance s and lateral offset lat (y = track height). */
  at(s: number, lat: number, out = new THREE.Vector3()) {
    const n = this.n, f = s / this.ds, i0 = ((Math.floor(f) % n) + n) % n, i1 = (i0 + 1) % n, t = f - Math.floor(f);
    const P = this.P, N = this.N;
    const x = P[i0 * 3] + (P[i1 * 3] - P[i0 * 3]) * t, y = P[i0 * 3 + 1] + (P[i1 * 3 + 1] - P[i0 * 3 + 1]) * t, z = P[i0 * 3 + 2] + (P[i1 * 3 + 2] - P[i0 * 3 + 2]) * t;
    const nx = N[i0 * 2] + (N[i1 * 2] - N[i0 * 2]) * t, nz = N[i0 * 2 + 1] + (N[i1 * 2 + 1] - N[i0 * 2 + 1]) * t;
    return out.set(x + nx * lat, y, z + nz * lat);
  }

  /** Heading (yaw) of the track at distance s. */
  heading(s: number) {
    const i = this.idx(s);
    return Math.atan2(this.T[i * 2], this.T[i * 2 + 1]);
  }

  /** Slope (rise over run) at distance s. */
  slope(s: number) {
    const i = this.idx(s), j = (i + 2) % this.n, h = (i - 2 + this.n) % this.n;
    return (this.P[j * 3 + 1] - this.P[h * 3 + 1]) / (4 * this.ds);
  }

  /** Nearest point on the centre line to (x, z), searching round `hint` (or everywhere). */
  nearest(x: number, z: number, hint = -1): Near {
    const n = this.n, P = this.P;
    let best = 0, bd = Infinity;
    const scan = (a: number, b: number, step: number) => {
      for (let k = a; k <= b; k += step) {
        const i = ((k % n) + n) % n;
        const dx = x - P[i * 3], dz = z - P[i * 3 + 2], d = dx * dx + dz * dz;
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
    };
    if (hint < 0) {
      scan(0, n - 1, 4);
      const c = best;
      scan(c - 4, c + 4, 1);
    } else scan(hint - 30, hint + 30, 1);
    const i = best, T = this.T, N = this.N;
    const dx = x - P[i * 3], dz = z - P[i * 3 + 2];
    const along = dx * T[i * 2] + dz * T[i * 2 + 1];
    const lat = dx * N[i * 2] + dz * N[i * 2 + 1];
    let s = i * this.ds + along;
    s = ((s % this.L) + this.L) % this.L;
    const j = along >= 0 ? (i + 1) % n : (i - 1 + n) % n, t = Math.min(1, Math.abs(along) / this.ds);
    const y = P[i * 3 + 1] + (P[j * 3 + 1] - P[i * 3 + 1]) * t;
    return { i, s, lat, y };
  }
}
