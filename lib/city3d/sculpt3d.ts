/**
 * Sculpted, seamless surfaces for the hero character.
 *
 * Instead of gluing spheres and cylinders together, the body is described as
 * a signed distance field: muscles, bones and clothes are soft volumes that
 * melt into one another (smooth union), cavities such as eye sockets and
 * nostrils are carved out (smooth subtraction), and fabric and hair get fine
 * noise for folds and curls. The field is turned into a single closed mesh
 * with surface nets on a sparse grid (only the cells near the surface are
 * sampled), each vertex snapped onto the surface along the field gradient,
 * which also gives smooth normals.
 *
 * The body is built in an A-pose and every vertex is skinned to the rig's
 * bones, weighted by how close it is to each muscle volume, so shoulders,
 * elbows, hips and knees bend as one continuous skin. The head and hands are
 * sculpted at a much finer grid (about 3 mm) and ride rigidly on their bones.
 *
 * Pure maths, no three.js: the avatar turns the arrays into geometry.
 */

export type V3 = [number, number, number];

/* ------------------------------------------------------------------ noise */

function hash3(i: number, j: number, k: number) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
/** Smooth value noise in [0, 1]. */
export function noise3(x: number, y: number, z: number) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const fx = x - i, fy = y - j, fz = z - k;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const a = hash3(i, j, k), b = hash3(i + 1, j, k), c = hash3(i, j + 1, k), d = hash3(i + 1, j + 1, k);
  const e = hash3(i, j, k + 1), f = hash3(i + 1, j, k + 1), g = hash3(i, j + 1, k + 1), h = hash3(i + 1, j + 1, k + 1);
  const x1 = a + (b - a) * u, x2 = c + (d - c) * u, x3 = e + (f - e) * u, x4 = g + (h - g) * u;
  const y1 = x1 + (x2 - x1) * v, y2 = x3 + (x4 - x3) * v;
  return y1 + (y2 - y1) * w;
}

/* ----------------------------------------------------------------- fields */

export interface Field {
  d(x: number, y: number, z: number): number;
  lo: V3;
  hi: V3;
}

const boxDist = (f: Field, x: number, y: number, z: number) => {
  const dx = Math.max(f.lo[0] - x, 0, x - f.hi[0]);
  const dy = Math.max(f.lo[1] - y, 0, y - f.hi[1]);
  const dz = Math.max(f.lo[2] - z, 0, z - f.hi[2]);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
};
const smin = (a: number, b: number, k: number) => {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

/** Ellipsoid; `rot` (row-major 3×3) takes world directions into its own frame. */
export class Ell implements Field {
  lo: V3;
  hi: V3;
  constructor(public c: V3, public r: V3, public rot: number[] | null = null) {
    const m = Math.max(r[0], r[1], r[2]);
    this.lo = [c[0] - m, c[1] - m, c[2] - m];
    this.hi = [c[0] + m, c[1] + m, c[2] + m];
  }
  d(x: number, y: number, z: number) {
    let px = x - this.c[0], py = y - this.c[1], pz = z - this.c[2];
    const R = this.rot;
    if (R) {
      const a = R[0] * px + R[1] * py + R[2] * pz, b = R[3] * px + R[4] * py + R[5] * pz, c = R[6] * px + R[7] * py + R[8] * pz;
      px = a;
      py = b;
      pz = c;
    }
    const [rx, ry, rz] = this.r;
    const ax = px / rx, ay = py / ry, az = pz / rz;
    const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
    const bx = ax / rx, by = ay / ry, bz = az / rz;
    const k1 = Math.sqrt(bx * bx + by * by + bz * bz);
    if (k1 < 1e-9) return -Math.min(rx, ry, rz);
    return (k0 * (k0 - 1)) / k1;
  }
}

/** Capsule whose radius tapers from r1 at a to r2 at b (exact distance). */
export class Cone implements Field {
  lo: V3;
  hi: V3;
  constructor(public a: V3, public b: V3, public r1: number, public r2: number) {
    const m = Math.max(r1, r2);
    this.lo = [Math.min(a[0], b[0]) - m, Math.min(a[1], b[1]) - m, Math.min(a[2], b[2]) - m];
    this.hi = [Math.max(a[0], b[0]) + m, Math.max(a[1], b[1]) + m, Math.max(a[2], b[2]) + m];
  }
  d(x: number, y: number, z: number) {
    const { a, b, r1, r2 } = this;
    const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
    const l2 = bax * bax + bay * bay + baz * baz;
    const rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
    const pax = x - a[0], pay = y - a[1], paz = z - a[2];
    const yy = pax * bax + pay * bay + paz * baz, zz = yy - l2;
    const xvx = pax * l2 - bax * yy, xvy = pay * l2 - bay * yy, xvz = paz * l2 - baz * yy;
    const x2 = xvx * xvx + xvy * xvy + xvz * xvz, y2 = yy * yy * l2, z2 = zz * zz * l2;
    const k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(zz) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
    if (Math.sign(yy) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
    return (Math.sqrt(x2 * a2 * il2) + yy * rr) * il2 - r1;
  }
}

/** Smooth union of several fields (blend radius k). */
export class Union implements Field {
  lo: V3 = [Infinity, Infinity, Infinity];
  hi: V3 = [-Infinity, -Infinity, -Infinity];
  constructor(public kids: Field[], public k: number) {
    for (const c of kids)
      for (let i = 0; i < 3; i++) {
        this.lo[i] = Math.min(this.lo[i], c.lo[i]);
        this.hi[i] = Math.max(this.hi[i], c.hi[i]);
      }
  }
  d(x: number, y: number, z: number) {
    let m = Infinity;
    const kids = this.kids, k = this.k;
    for (let i = 0, n = kids.length; i < n; i++) {
      const c = kids[i];
      if (m !== Infinity) {
        const lo = c.lo, hi = c.hi;
        const dx = lo[0] - x > 0 ? lo[0] - x : x - hi[0] > 0 ? x - hi[0] : 0;
        const dy = lo[1] - y > 0 ? lo[1] - y : y - hi[1] > 0 ? y - hi[1] : 0;
        const dz = lo[2] - z > 0 ? lo[2] - z : z - hi[2] > 0 ? z - hi[2] : 0;
        const lim = m + k;
        if (lim < 0 ? dx + dy + dz > 0 : dx * dx + dy * dy + dz * dz > lim * lim) continue;
      }
      const v = c.d(x, y, z);
      if (m === Infinity) m = v;
      else {
        const hh = k - Math.abs(m - v);
        m = hh <= 0 ? (m < v ? m : v) : (m < v ? m : v) - (hh * hh) / (4 * k);
      }
    }
    return m;
  }
}

/** a with b carved away (smooth by k). */
export class Sub implements Field {
  lo: V3;
  hi: V3;
  constructor(public a: Field, public b: Field, public k: number) {
    this.lo = a.lo;
    this.hi = a.hi;
  }
  d(x: number, y: number, z: number) {
    const a = this.a.d(x, y, z);
    if (boxDist(this.b, x, y, z) > this.k - a) return a;
    return -smin(-a, this.b.d(x, y, z), this.k);
  }
}

/** Intersection of a and b (smooth by k); the bounds are a's. */
export class Inter implements Field {
  lo: V3;
  hi: V3;
  constructor(public a: Field, public b: Field, public k: number) {
    this.lo = a.lo;
    this.hi = a.hi;
  }
  d(x: number, y: number, z: number) {
    // b is usually a cheap mask: far outside it, its value is a safe answer.
    const b = this.b.d(x, y, z);
    if (b > this.k + 0.01) return b;
    return -smin(-this.a.d(x, y, z), -b, this.k);
  }
}

/** A field from a plain function (unbounded unless told otherwise). */
export class Fn implements Field {
  constructor(public f: (x: number, y: number, z: number) => number, public lo: V3 = [-1e3, -1e3, -1e3], public hi: V3 = [1e3, 1e3, 1e3]) {}
  d(x: number, y: number, z: number) {
    return this.f(x, y, z);
  }
}

/** Grow a field by r and roughen it with noise (fabric folds, curls, stubble). */
export class Bumpy implements Field {
  lo: V3;
  hi: V3;
  constructor(public a: Field, public grow: number, public amp: number, public freq: V3, public off = 0, public octaves = 2) {
    const e = grow + amp;
    this.lo = [a.lo[0] - e, a.lo[1] - e, a.lo[2] - e];
    this.hi = [a.hi[0] + e, a.hi[1] + e, a.hi[2] + e];
  }
  d(x: number, y: number, z: number) {
    const v = this.a.d(x, y, z) - this.grow;
    if (v > this.amp * 2 || this.amp === 0) return v;
    const [fx, fy, fz] = this.freq;
    const n = this.octaves > 1 ? noise3(x * fx + this.off, y * fy, z * fz) * 0.65 + noise3(x * fx * 2.3, y * fy * 2.3 + this.off, z * fz * 2.3) * 0.35 : noise3(x * fx + this.off, y * fy, z * fz);
    return v + (n - 0.5) * 2 * this.amp;
  }
}

/* ---------------------------------------------------------------- mesher */

export interface Surface {
  pos: Float32Array;
  nrm: Float32Array;
  idx: Uint32Array;
}

/**
 * Surface nets over a sparse grid: coarse samples find the cells that can
 * hold the surface, only those are sampled finely. Vertices are snapped to
 * the surface; normals come from the field gradient.
 */
export function polygonize(f: Field, h: number, bounds?: { lo: V3; hi: V3 }): Surface {
  const lo = bounds?.lo ?? f.lo, hi = bounds?.hi ?? f.hi;
  const pad = 2 * h;
  const ox = lo[0] - pad, oy = lo[1] - pad, oz = lo[2] - pad;
  const C = 8;
  const nx = Math.ceil((hi[0] - lo[0] + 2 * pad) / h / C) * C + 1;
  const ny = Math.ceil((hi[1] - lo[1] + 2 * pad) / h / C) * C + 1;
  const nz = Math.ceil((hi[2] - lo[2] + 2 * pad) / h / C) * C + 1;
  const N = nx * ny * nz;
  const v = new Float32Array(N);
  const done = new Uint8Array(N);
  const node = (i: number, j: number, k: number) => {
    const n = i + nx * (j + ny * k);
    if (!done[n]) {
      done[n] = 1;
      v[n] = f.d(ox + i * h, oy + j * h, oz + k * h);
    }
    return v[n];
  };
  const fill = (i0: number, j0: number, k0: number, L: number, val: number) => {
    for (let k = k0; k <= k0 + L; k++)
      for (let j = j0; j <= j0 + L; j++)
        for (let i = i0; i <= i0 + L; i++) {
          const n = i + nx * (j + ny * k);
          if (!done[n]) v[n] = val;
        }
  };
  // Refine from 8-cell blocks down to single cells, only where the surface can be.
  const active: number[] = [];
  const stack: number[] = [];
  for (let k = 0; k < nz - 1; k += C) for (let j = 0; j < ny - 1; j += C) for (let i = 0; i < nx - 1; i += C) stack.push(i, j, k, C);
  while (stack.length) {
    const L = stack.pop()!, k = stack.pop()!, j = stack.pop()!, i = stack.pop()!;
    let m = Infinity, pos = false, neg = false;
    for (let c = 0; c < 8; c++) {
      const d = node(i + (c & 1) * L, j + ((c >> 1) & 1) * L, k + ((c >> 2) & 1) * L);
      m = Math.min(m, Math.abs(d));
      if (d < 0) neg = true;
      else pos = true;
    }
    const reach = L * h * 0.866 * 1.25 + 0.75 * h;
    if (m > reach && !(pos && neg)) {
      fill(i, j, k, L, neg ? -m : m);
      continue;
    }
    if (L === 1) {
      active.push(i, j, k);
      continue;
    }
    const H = L / 2;
    for (let c = 0; c < 8; c++) stack.push(i + (c & 1) * H, j + ((c >> 1) & 1) * H, k + ((c >> 2) & 1) * H, H);
  }
  // One vertex per fine cell that the surface crosses.
  const mx = nx - 1, my = ny - 1;
  const cell = new Int32Array(mx * my * (nz - 1)).fill(-1);
  const P: number[] = [];
  const cells: number[] = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cval = new Float64Array(8);
  for (let a = 0; a < active.length; a += 3) {
  const i = active[a], j = active[a + 1], k = active[a + 2];
  let mask = 0;
  for (let c = 0; c < 8; c++) {
    const d = v[i + (c & 1) + nx * (j + ((c >> 1) & 1) + ny * (k + ((c >> 2) & 1)))];
    cval[c] = d;
    if (d < 0) mask |= 1 << c;
  }
  if (mask === 0 || mask === 255) continue;
  let sx = 0, sy = 0, sz = 0, n = 0;
  for (const [p, q] of E) {
    const dp = cval[p], dq = cval[q];
    if (dp < 0 === dq < 0) continue;
    const t = dp / (dp - dq);
    sx += (p & 1) + ((q & 1) - (p & 1)) * t;
    sy += ((p >> 1) & 1) + (((q >> 1) & 1) - ((p >> 1) & 1)) * t;
    sz += ((p >> 2) & 1) + (((q >> 2) & 1) - ((p >> 2) & 1)) * t;
    n++;
  }
  const id = i + mx * (j + my * k);
  cell[id] = P.length / 3;
  cells.push(i, j, k);
    P.push(ox + (i + sx / n) * h, oy + (j + sy / n) * h, oz + (k + sz / n) * h);
  }
  // Snap to the surface and take normals from the gradient.
  const nv = P.length / 3;
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3);
  const e = h * 0.35;
  const grad = (x: number, y: number, z: number) => {
    const a = f.d(x + e, y - e, z - e), b = f.d(x - e, y - e, z + e), c = f.d(x - e, y + e, z - e), d = f.d(x + e, y + e, z + e);
    const gx = a - b - c + d, gy = -a - b + c + d, gz = -a + b - c + d;
    const l = Math.hypot(gx, gy, gz) || 1;
    return [gx / l, gy / l, gz / l, (a + b + c + d) / 4];
  };
  for (let n = 0; n < nv; n++) {
    let x = P[n * 3], y = P[n * 3 + 1], z = P[n * 3 + 2];
    const g = grad(x, y, z);
    const s = Math.max(-h * 0.6, Math.min(h * 0.6, g[3]));
    x -= g[0] * s;
    y -= g[1] * s;
    z -= g[2] * s;
    pos[n * 3] = x;
    pos[n * 3 + 1] = y;
    pos[n * 3 + 2] = z;
    nrm[n * 3] = g[0];
    nrm[n * 3 + 1] = g[1];
    nrm[n * 3 + 2] = g[2];
  }
  // Quads across every grid edge that the surface crosses.
  const I: number[] = [];
  const quad = (a: number, b: number, c: number, d: number) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    // Face the quad the way the field's normals point.
    const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
    const ux = pos[c * 3] - ax, uy = pos[c * 3 + 1] - ay, uz = pos[c * 3 + 2] - az;
    const wx = pos[b * 3] - pos[d * 3], wy = pos[b * 3 + 1] - pos[d * 3 + 1], wz = pos[b * 3 + 2] - pos[d * 3 + 2];
    const fx = uy * wz - uz * wy, fy = uz * wx - ux * wz, fz = ux * wy - uy * wx;
    const sx = nrm[a * 3] + nrm[b * 3] + nrm[c * 3] + nrm[d * 3];
    const sy = nrm[a * 3 + 1] + nrm[b * 3 + 1] + nrm[c * 3 + 1] + nrm[d * 3 + 1];
    const sz = nrm[a * 3 + 2] + nrm[b * 3 + 2] + nrm[c * 3 + 2] + nrm[d * 3 + 2];
    if (fx * sx + fy * sy + fz * sz < 0) [b, d] = [d, b]; // abcd clockwise, so the triangles below come out counter-clockwise (front-facing)
    // Split along the shorter diagonal.
    const d1 = (pos[a * 3] - pos[c * 3]) ** 2 + (pos[a * 3 + 1] - pos[c * 3 + 1]) ** 2 + (pos[a * 3 + 2] - pos[c * 3 + 2]) ** 2;
    const d2 = (pos[b * 3] - pos[d * 3]) ** 2 + (pos[b * 3 + 1] - pos[d * 3 + 1]) ** 2 + (pos[b * 3 + 2] - pos[d * 3 + 2]) ** 2;
    if (d1 <= d2) I.push(a, d, c, a, c, b);
    else I.push(a, d, b, b, d, c);
  };
  const at = (i: number, j: number, k: number) => (i < 0 || j < 0 || k < 0 || i >= mx || j >= my || k >= nz - 1 ? -1 : cell[i + mx * (j + my * k)]);
  for (let c = 0; c < cells.length; c += 3) {
    const i = cells[c], j = cells[c + 1], k = cells[c + 2];
    const d0 = v[i + nx * (j + ny * k)] < 0;
    const me = at(i, j, k);
    if ((v[i + 1 + nx * (j + ny * k)] < 0) !== d0) quad(me, at(i, j - 1, k), at(i, j - 1, k - 1), at(i, j, k - 1));
    if ((v[i + nx * (j + 1 + ny * k)] < 0) !== d0) quad(me, at(i - 1, j, k), at(i - 1, j, k - 1), at(i, j, k - 1));
    if ((v[i + nx * (j + ny * (k + 1))] < 0) !== d0) quad(me, at(i - 1, j, k), at(i - 1, j - 1, k), at(i, j - 1, k));
  }
  return { pos, nrm, idx: new Uint32Array(I) };
}

/* ------------------------------------------------------------- the hero */

export interface JointDef {
  parent: string | null;
  pos: V3;
}
export interface Paint {
  c: V3; // linear RGB
  s: V3; // roughness, metalness, cloth
}
export interface HeroOpts {
  hoodie: boolean;
  /** Bare chest and arms (abs on show), joggers. */
  gym?: boolean;
  curly: boolean;
  beard: boolean;
  /** Her: narrower shoulders, a defined waist, fuller hips and bust, a softer face. */
  female?: boolean;
  /** Long hairstyles (hers): hair down past the shoulders, or a high ponytail. */
  long?: "long" | "ponytail";
  /**
   * A dress or frock (hers): fitted bodice, a waist sash, and a flared skirt to `hem`
   * (metres below the hip joint); puff, cap or no sleeves (straps); optional polka dots.
   * Colours: pal.top (the dress), pal.trim (sash and piping), pal.dots.
   */
  dress?: { hem: number; flare: number; sleeve: "puff" | "short" | "strap"; dots: boolean };
  /** Linear colours + surfaces: skin, lips, hair, beard, top, trim, tee, jeans, belt, steel, nail. */
  pal: Record<string, Paint>;
}
export interface Part extends Surface {
  col: Float32Array;
  surf: Float32Array;
  fur?: Float32Array;
  furKind?: Uint8Array; // 1 hair, 2 beard
  skinIndex?: Uint16Array;
  skinWeight?: Float32Array;
}

/** Bones the body skin is weighted to, in this order. */
export const BODY_BONES = ["hips", "spine", "chest", "neck", "head", "shoulderL", "armL", "foreL", "shoulderR", "armR", "foreR", "thighL", "shinL", "thighR", "shinR"];
/** The bind pose: arms out 30°, legs a little apart, so nothing touches. */
export const BIND_POSE: Record<string, number> = { armL: -0.52, armR: 0.52, thighL: -0.07, thighR: 0.07 };

type Mat = { R: number[]; t: V3 };
const mul = (A: Mat, B: Mat): Mat => {
  const a = A.R, b = B.R;
  const R = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) R[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
  const t: V3 = [0, 0, 0];
  for (let r = 0; r < 3; r++) t[r] = a[r * 3] * B.t[0] + a[r * 3 + 1] * B.t[1] + a[r * 3 + 2] * B.t[2] + A.t[r];
  return { R, t };
};
const rotZ = (q: number) => [Math.cos(q), -Math.sin(q), 0, Math.sin(q), Math.cos(q), 0, 0, 0, 1];

/** World (root-space) transforms of every joint in the bind pose. */
export function bindTransforms(joints: Record<string, JointDef>) {
  const out: Record<string, Mat> = {};
  const get = (n: string): Mat => {
    if (out[n]) return out[n];
    const j = joints[n];
    const local: Mat = { R: rotZ(BIND_POSE[n] ?? 0), t: j.pos };
    out[n] = j.parent ? mul(get(j.parent), local) : local;
    return out[n];
  };
  for (const n in joints) get(n);
  return out;
}

interface Prim {
  f: Field;
  bones: [string, number][];
  tag: string;
}

/** Sculpt the body (skinned), the head and both hands. */
export function sculptHero(joints: Record<string, JointDef>, o: HeroOpts, res = { body: 0.009, head: 0.0031, hand: 0.0029 }) {
  const W = bindTransforms(joints);
  const pt = (j: string, p: V3): V3 => {
    const m = W[j];
    return [m.R[0] * p[0] + m.R[1] * p[1] + m.R[2] * p[2] + m.t[0], m.R[3] * p[0] + m.R[4] * p[1] + m.R[5] * p[2] + m.t[1], m.R[6] * p[0] + m.R[7] * p[1] + m.R[8] * p[2] + m.t[2]];
  };
  const inv = (j: string) => {
    const R = W[j].R;
    return [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]];
  };
  const prims: Prim[] = [];
  const E = (j: string, c: V3, r: V3, bones: [string, number][] | string, tag: string) => {
    const p: Prim = { f: new Ell(pt(j, c), r, inv(j)), bones: typeof bones === "string" ? [[bones, 1]] : bones, tag };
    prims.push(p);
    return p.f;
  };
  const K = (j: string, a: V3, b: V3, r1: number, r2: number, bones: [string, number][] | string, tag: string) => {
    const p: Prim = { f: new Cone(pt(j, a), pt(j, b), r1, r2), bones: typeof bones === "string" ? [[bones, 1]] : bones, tag };
    prims.push(p);
    return p.f;
  };

  /* An athletic build: broad chest and shoulders, a narrow waist, a flat stomach (his),
     or narrower shoulders, a defined waist and fuller hips and bust (hers). */
  const gym = !!o.gym;
  const fem = !!o.female;
  const torso: Field[] = fem ? [
    E("hips", [0, -0.012, 0], [0.168, 0.11, 0.134], "hips", "torso"),
    E("hips", [-0.075, -0.075, -0.055], [0.088, 0.095, 0.088], [["hips", 0.6], ["thighL", 0.4]], "torso"),
    E("hips", [0.075, -0.075, -0.055], [0.088, 0.095, 0.088], [["hips", 0.6], ["thighR", 0.4]], "torso"),
    E("spine", [0, 0.0, 0.004], [0.128, 0.098, 0.102], [["spine", 0.5], ["hips", 0.5]], "torso"),
    E("spine", [0, 0.11, 0.008], [0.102, 0.11, 0.09], "spine", "torso"),
    E("chest", [0, 0.07, 0.0], [0.126, 0.14, 0.098], [["chest", 0.7], ["spine", 0.3]], "torso"),
    E("chest", [0, 0.13, -0.03], [0.138, 0.12, 0.08], "chest", "torso"),
    E("chest", [0, 0.212, 0.0], [0.124, 0.055, 0.08], "chest", "torso"),
    K("chest", [-0.04, 0.28, -0.02], [-0.152, 0.226, -0.016], 0.04, 0.038, [["chest", 0.6], ["shoulderL", 0.4]], "torso"),
    K("chest", [0.04, 0.28, -0.02], [0.152, 0.226, -0.016], 0.04, 0.038, [["chest", 0.6], ["shoulderR", 0.4]], "torso"),
  ] : [
    E("hips", [0, -0.012, 0], [0.156, 0.105, 0.13], "hips", "torso"),
    E("hips", [-0.07, -0.07, -0.05], [0.08, 0.09, 0.08], [["hips", 0.6], ["thighL", 0.4]], "torso"),
    E("hips", [0.07, -0.07, -0.05], [0.08, 0.09, 0.08], [["hips", 0.6], ["thighR", 0.4]], "torso"),
    E("spine", [0, 0.0, 0.004], [0.146, 0.1, 0.116], [["spine", 0.5], ["hips", 0.5]], "torso"),
    E("spine", [0, 0.11, 0.008], [0.148, 0.13, 0.108], "spine", "torso"),
    E("chest", [0, 0.06, 0.0], [0.168, 0.16, 0.122], [["chest", 0.7], ["spine", 0.3]], "torso"),
    E("chest", [0, 0.13, -0.04], [0.198, 0.14, 0.098], "chest", "torso"),
    E("chest", [0, 0.215, 0.01], [0.172, 0.07, 0.1], "chest", "torso"),
    K("chest", [-0.05, 0.3, -0.025], [-0.19, 0.225, -0.02], 0.062, 0.054, [["chest", 0.6], ["shoulderL", 0.4]], "torso"),
    K("chest", [0.05, 0.3, -0.025], [0.19, 0.225, -0.02], 0.062, 0.054, [["chest", 0.6], ["shoulderR", 0.4]], "torso"),
  ];
  // Muscle definition: pecs with a clear lower edge, a six-pack (visible when bare); her bust.
  const defs: Field[] = fem
    ? [E("chest", [-0.048, 0.14, 0.07], [0.056, 0.058, 0.054], "chest", "torso"), E("chest", [0.048, 0.14, 0.07], [0.056, 0.058, 0.054], "chest", "torso")]
    : [E("chest", [-0.058, 0.165, 0.058], [0.078, 0.06, 0.055], "chest", "torso"), E("chest", [0.058, 0.165, 0.058], [0.078, 0.06, 0.055], "chest", "torso")];
  if (gym && !fem)
    for (const y of [0.2, 0.135, 0.07])
      for (const x of [-0.024, 0.024]) defs.push(E("spine", [x, y, 0.104], [0.021, 0.028, 0.015], y > 0.15 ? [["spine", 0.6], ["chest", 0.4]] : "spine", "torso"));
  const dress = fem ? o.dress : undefined;
  const belt = dress ? E("spine", [0, 0.085, 0.007], [0.108, 0.018, 0.095], "spine", "sash") : E("hips", [0, 0.034, 0], [0.162, 0.022, 0.138], "hips", "belt");
  const buckle = gym || dress ? null : E("hips", [0, 0.034, 0.136], [0.028, 0.019, 0.012], "hips", "steel");
  const hem = gym || dress ? null : E("spine", [0, -0.018, 0.004], [0.158, 0.026, 0.126], [["spine", 0.6], ["hips", 0.4]], "trim");
  const pocket = o.hoodie && !fem ? E("spine", [0, 0.07, 0.1], [0.13, 0.07, 0.046], "spine", "pocket") : null;
  const neck = new Union(
    [
      K("neck", [0, -0.07, fem ? -0.012 : -0.006], [0, 0.085, fem ? -0.008 : 0.012], fem ? 0.046 : 0.072, fem ? 0.03 : 0.062, [["neck", 0.8], ["chest", 0.2]], "skin"),
      E("neck", [0, 0.085, fem ? -0.008 : 0.012], fem ? [0.03, 0.026, 0.034] : [0.058, 0.035, 0.058], [["neck", 0.45], ["head", 0.55]], "skin"),
    ],
    0.02,
  );
  let trunk: Field = new Union([new Union([...torso, ...(hem ? [hem] : []), ...(pocket ? [pocket] : [])], 0.05), ...defs], gym ? 0.012 : 0.03);
  if (gym) trunk = new Sub(trunk, new Cone(pt("spine", [0, 0.02, 0.122]), pt("spine", [0, 0.25, 0.118]), 0.0028, 0.0028), 0.007); // linea alba
  const cloth = gym ? 0 : dress ? 0.004 : o.hoodie ? 0.012 : 0.009;
  const top = new Bumpy(trunk, cloth, gym || dress ? 0 : 0.0016, [18, 30, 18], 3.1);
  let body: Field = new Union([top, belt, ...(buckle ? [buckle] : []), neck], 0.012);
  // The skirt: a flared, softly pleated cone from the waist to the hem.
  if (dress) {
    const H = W.hips.t;
    // From a fitted waist (0.165 above the hip joint) over the hips, then flaring to the hem.
    const top0 = 0.165, bot = -dress.hem, rW = 0.11, rH = 0.176, r1 = rH + dress.flare;
    const skirt = new Fn(
      (x, y, z) => {
        const hy = y - H[1], dx = x - H[0], dz = (z - H[2]) / 0.86;
        const u = Math.min(1, Math.max(0, (top0 - hy) / top0)); // waist → hips
        const t = Math.min(1, Math.max(0, -hy / -bot)); // hips → hem
        const a = Math.atan2(dx, dz);
        const r = rW + (rH - rW) * Math.sin((u * Math.PI) / 2) + (r1 - rH) * Math.pow(t, 1.15) + (0.006 * Math.sin(a * 14) + 0.003 * Math.sin(a * 5 + 1)) * t;
        return Math.max(Math.hypot(dx, dz) - r, hy - top0, bot - hy);
      },
      [H[0] - r1 - 0.03, H[1] + bot - 0.03, H[2] - r1 - 0.03],
      [H[0] + r1 + 0.03, H[1] + top0 + 0.03, H[2] + r1 + 0.03],
    );
    prims.push({ f: skirt, bones: [["hips", 1]], tag: "skirt" });
    body = new Union([body, skirt], 0.02);
  }

  /* Arms (bare, or in sleeves to the wrist) and legs (jeans or joggers to the ankle). */
  // Her limbs are a little slimmer.
  const lk = fem ? 0.74 : 1, gk = fem ? 0.9 : 1;
  for (const s of [-1, 1]) {
    const S = s < 0 ? "L" : "R";
    const end = gym ? -0.245 : -0.212;
    const Ea = (j: string, c: V3, r: V3, b: [string, number][] | string, t: string) => E(j, c, [r[0] * lk, r[1], r[2] * lk], b, t);
    const Ka = (j: string, a: V3, b: V3, r1: number, r2: number, bn: [string, number][] | string, t: string) => K(j, a, b, r1 * lk, r2 * lk, bn, t);
    const El = (j: string, c: V3, r: V3, b: [string, number][] | string, t: string) => E(j, c, [r[0] * gk, r[1], r[2] * gk], b, t);
    const Kl = (j: string, a: V3, b: V3, r1: number, r2: number, bn: [string, number][] | string, t: string) => K(j, a, b, r1 * gk, r2 * gk, bn, t);
    const arm = new Union(
      [
        // A dress: puff / cap sleeve at the shoulder (or straps), bare arms below.
        dress && dress.sleeve !== "strap"
          ? E("arm" + S, [0, -0.035, 0], dress.sleeve === "puff" ? [0.066, 0.062, 0.068] : [0.054, 0.06, 0.056], [["arm" + S, 0.6], ["shoulder" + S, 0.4]], "puff")
          : Ea("arm" + S, [0, -0.04, 0], [0.068, 0.085, 0.072], [["arm" + S, 0.6], ["shoulder" + S, 0.4]], dress ? "skin" : "sleeve"),
        Ka("arm" + S, [0, -0.02, 0], [0, -0.29, 0], 0.05, 0.042, "arm" + S, dress ? "skin" : "sleeve"),
        Ea("arm" + S, [0, -0.15, 0.016], [0.045, 0.085, 0.045], "arm" + S, dress ? "skin" : "sleeve"),
        Ea("arm" + S, [0, -0.13, -0.02], [0.046, 0.1, 0.044], "arm" + S, dress ? "skin" : "sleeve"),
        Ea("fore" + S, [0, 0, -0.006], [0.043, 0.04, 0.043], [["arm" + S, 0.5], ["fore" + S, 0.5]], dress ? "skin" : "sleeve"),
        Ka("fore" + S, [0, 0, 0], [0, end, 0], 0.045, gym || dress ? 0.031 : 0.036, "fore" + S, dress ? "skin" : "sleeve"),
        Ea("fore" + S, [0, -0.06, 0.005], [0.05, 0.08, 0.044], "fore" + S, dress ? "skin" : "sleeve"),
      ],
      0.022,
    );
    const leg = dress
      ? new Union(
          [
            // Her bare legs: a smooth tapering thigh, a slim knee, a soft calf and a fine ankle.
            E("thigh" + S, [0, -0.02, 0], [0.086, 0.075, 0.086], [["thigh" + S, 0.6], ["hips", 0.4]], "jeans"),
            K("thigh" + S, [0, 0, 0], [0, -0.41, 0], 0.08, 0.048, "thigh" + S, "jeans"),
            E("thigh" + S, [0, -0.15, 0.012], [0.072, 0.15, 0.07], "thigh" + S, "jeans"),
            E("shin" + S, [0, 0, 0.006], [0.046, 0.045, 0.048], [["thigh" + S, 0.5], ["shin" + S, 0.5]], "jeans"),
            K("shin" + S, [0, -0.02, 0], [0, -0.38, 0], 0.042, 0.028, "shin" + S, "jeans"),
            E("shin" + S, [0, -0.11, -0.016], [0.048, 0.1, 0.05], "shin" + S, "jeans"),
            E("shin" + S, [0, -0.375, 0], [0.031, 0.03, 0.033], "shin" + S, "jeans"),
          ],
          0.024,
        )
      : new Union(
      [
        El("thigh" + S, [0, -0.02, 0], [0.094, 0.08, 0.094], [["thigh" + S, 0.6], ["hips", 0.4]], "jeans"),
        Kl("thigh" + S, [0, 0, 0], [0, -0.41, 0], 0.09, 0.06, "thigh" + S, "jeans"),
        El("thigh" + S, [0, -0.17, 0.022], [0.084, 0.17, 0.08], "thigh" + S, "jeans"),
        El("thigh" + S, [0, -0.19, -0.025], [0.075, 0.16, 0.07], "thigh" + S, "jeans"),
        El("shin" + S, [0, 0, 0.01], [0.058, 0.055, 0.058], [["thigh" + S, 0.5], ["shin" + S, 0.5]], "jeans"),
        Kl("shin" + S, [0, -0.02, 0], [0, -0.385, 0], 0.056, 0.044, "shin" + S, "jeans"),
        El("shin" + S, [0, -0.11, -0.02], [0.056, 0.095, 0.056], "shin" + S, "jeans"),
        El("shin" + S, [0, -0.36, 0], [0.058, 0.022, 0.058], "shin" + S, "hem"),
      ],
      0.026,
    );
    body = new Union([body, new Bumpy(arm, dress ? 0.002 : cloth, gym || dress ? 0 : 0.002, [14, 60, 14], s * 7)], 0.026);
    body = new Union([body, new Bumpy(leg, dress ? 0.001 : 0.008, dress ? 0 : 0.0012, [14, 45, 14], s * 11, 1)], 0.045);
  }

  const bodySurf = polygonize(body, res.body);
  const bodyPart = paintBody(bodySurf, prims, o, W);

  /* Head (head-local) and hands (hand-local). */
  const headPart = sculptHead(o, res.head);
  const hands = { L: sculptHand(-1, o, res.hand), R: sculptHand(1, o, res.hand) };
  return { body: bodyPart, head: headPart, hands };
}

function paintBody(S: Surface, prims: Prim[], o: HeroOpts, W: Record<string, Mat>): Part {
  const n = S.pos.length / 3;
  const col = new Float32Array(n * 3), surf = new Float32Array(n * 3);
  const skinIndex = new Uint16Array(n * 4), skinWeight = new Float32Array(n * 4);
  const hipsY = W.hips.t[1], chestY = W.chest.t[1];
  const w = new Map<string, number>();
  for (let v = 0; v < n; v++) {
    const x = S.pos[v * 3], y = S.pos[v * 3 + 1], z = S.pos[v * 3 + 2];
    let best = Infinity, tag = "torso";
    const ds = prims.map((p) => p.f.d(x, y, z));
    ds.forEach((d, i) => {
      if (d < best) {
        best = d;
        tag = prims[i].tag;
      }
    });
    // Skin weights: each volume pulls on its bones, the nearest ones hardest.
    w.clear();
    ds.forEach((d, i) => {
      const k = Math.exp(-(d - best) / 0.014);
      if (k < 0.01) return;
      for (const [b, bw] of prims[i].bones) w.set(b, (w.get(b) ?? 0) + k * bw);
    });
    if (tag === "skirt") {
      // The lower skirt follows the legs a little, so a stride swings the hem instead of poking through.
      const t = Math.min(1, Math.max(0, (hipsY + 0.07 - y) / 0.55));
      const a = 0.6 * t * t;
      const wl = a * Math.min(1, Math.max(0, 0.5 - x * 5)), wr = a * Math.min(1, Math.max(0, 0.5 + x * 5));
      w.clear();
      w.set("hips", 1 - wl - wr);
      if (wl > 0) w.set("thighL", wl);
      if (wr > 0) w.set("thighR", wr);
    }
    const top4 = [...w.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = top4.reduce((s, e) => s + e[1], 0) || 1;
    top4.forEach(([b, bw], i) => {
      skinIndex[v * 4 + i] = Math.max(0, BODY_BONES.indexOf(b));
      skinWeight[v * 4 + i] = bw / sum;
    });
    // Materials.
    let key = tag;
    const bare = !!o.gym;
    if (tag === "torso") key = y < hipsY + 0.045 ? "jeans" : bare ? "skin" : "top";
    if (tag === "pocket") key = "top";
    if (tag === "sleeve") key = bare ? "skin" : "top";
    if (tag === "belt" && bare) key = "jeans";
    if (tag === "hem") key = "jeans";
    const dr = o.female ? o.dress : undefined;
    if (dr) {
      // Dress: one fabric from bodice to hem, bare legs and arms, a neckline (scoop, or straps).
      if (tag === "torso" || tag === "skirt" || tag === "puff") key = "top";
      if (tag === "jeans" || tag === "hem") key = "skin";
      if (tag === "sash") key = "trim";
      if (tag === "torso") {
        const yc = y - chestY;
        if (dr.sleeve === "strap") {
          const strap = Math.abs(Math.abs(x) - 0.07) < 0.014;
          if (yc > 0.175 + (z > 0 ? 0 : 0.03) && !strap) key = "skin";
        } else if (z > -0.01 && yc > 0.3 - 0.1 * Math.exp(-((x / 0.085) ** 2))) key = "skin";
        else if (z <= -0.01 && yc > 0.29 - 0.05 * Math.exp(-((x / 0.08) ** 2))) key = "skin";
      }
      if (key === "top" && dr.dots && o.pal.dots) {
        const ang = Math.atan2(x - W.hips.t[0], z - W.hips.t[2]) * 0.2;
        const cell = 0.05, row = Math.floor(y / cell);
        const u = ang / cell + (row % 2 ? 0.5 : 0), v = y / cell;
        if (tag !== "skirt" || y > hipsY - dr.hem + 0.012) if (Math.hypot(u - Math.floor(u) - 0.5, v - Math.floor(v) - 0.5) < 0.23) key = "dots";
      }
    } else if (key === "top" && !o.hoodie && z > 0.04 && Math.abs(x) < 0.07 && y < chestY + 0.27 && y > hipsY + 0.06) key = Math.abs(x) > 0.058 ? "zip" : "tee";
    const p = o.pal[key] ?? o.pal.top;
    let shade = 1;
    if (tag === "hem" || (tag === "pocket" && o.hoodie)) shade = 0.88;
    if (tag === "trim" && o.hoodie) shade = 0.85;
    if (tag === "belt" && bare) shade = 0.8;
    if (key === "skin" && bare) {
      // A little darker in the areolae and where muscles meet.
      for (const q of [-1, 1]) if (Math.hypot(x - q * 0.07, y - (chestY + 0.155), z > 0.05 ? 0 : 1) < 0.011) shade = 0.72;
    }
    col[v * 3] = p.c[0] * shade;
    col[v * 3 + 1] = p.c[1] * shade;
    col[v * 3 + 2] = p.c[2] * shade;
    surf.set(p.s, v * 3);
  }
  return { ...S, col, surf, skinIndex, skinWeight };
}

/* ------------------------------------------------------------------ head */

/** The head in head-joint space: eyes at (±0.036, 0.098), front of face z ≈ 0.1. */
export function sculptHead(o: HeroOpts, h: number): Part {
  const e = (c: V3, r: V3) => new Ell(c, r);
  const k = (a: V3, b: V3, r1: number, r2: number) => new Cone(a, b, r1, r2);
  const mirror = (f: (s: number) => Field) => [f(-1), f(1)];
  // Skull and face: a round face, full cheeks, a strong jaw (his) or a softer, tapered jaw and small chin (hers).
  const fem = !!o.female;
  const skull = new Union(
    [
      // Hers: a smooth oval — soft brow, high rounded cheeks, a gently tapered jaw and a small rounded chin.
      ...(fem
        ? [
            // Hers: a soft heart-shaped face — rounded forehead, full apple cheeks set high under
            // the eyes, a short lower face tapering to a small rounded chin. Eyes sit in the face.
            e([0, 0.11, -0.012], [0.073, 0.094, 0.096]),
            e([0, 0.124, 0.032], [0.064, 0.05, 0.06]),
            e([0, 0.098, 0.04], [0.058, 0.034, 0.048]),
            e([0, 0.068, 0.04], [0.051, 0.05, 0.056]),
            e([0, 0.04, 0.036], [0.041, 0.04, 0.053]),
            e([0, 0.013, 0.056], [0.017, 0.016, 0.018]),
            ...mirror((s) => e([s * 0.04, 0.076, 0.07], [0.023, 0.02, 0.023])), // apple cheeks
            ...mirror((s) => e([s * 0.033, 0.05, 0.058], [0.025, 0.026, 0.026])), // soft, full lower cheeks
            ...mirror((s) => e([s * 0.052, 0.09, 0.052], [0.02, 0.018, 0.026])), // cheekbones
            ...mirror((s) => k([s * 0.048, 0.117, 0.072], [s * 0.012, 0.121, 0.088], 0.0085, 0.0085)), // soft brow
            k([0, -0.075, -0.026], [0, 0.03, -0.02], 0.026, 0.028), // neck stub
            ...mirror((s) => e([s * 0.036, 0.098, 0.084], [0.017, 0.015, 0.012])), // eye beds (the eyes sit in them)
          ]
        : [
            e([0, 0.108, -0.014], [0.077, 0.094, 0.1]),
            e([0, 0.128, 0.03], [0.068, 0.052, 0.062]),
            e([0, 0.062, 0.042], [0.065, 0.072, 0.064]),
            e([0, 0.014, 0.028], [0.061, 0.054, 0.07]),
            e([0, -0.021, 0.066], [0.028, 0.025, 0.027]),
            ...mirror((s) => e([s * 0.042, 0.049, 0.066], [0.027, 0.027, 0.027])),
            ...mirror((s) => e([s * 0.052, 0.079, 0.058], [0.026, 0.018, 0.028])),
            ...mirror((s) => k([s * 0.052, 0.114, 0.073], [s * 0.012, 0.119, 0.092], 0.011, 0.0105)),
            k([0, -0.075, -0.012], [0, 0.03, -0.004], 0.05, 0.054), // neck stub
          ]),
    ],
    fem ? 0.017 : 0.022,
  );
  const nose = fem
    ? new Union(
        [
          k([0, 0.104, 0.09], [0, 0.074, 0.105], 0.0042, 0.0056),
          e([0, 0.07, 0.1035], [0.0088, 0.0082, 0.0086]),
          ...mirror((s) => e([s * 0.0092, 0.065, 0.097], [0.0072, 0.0062, 0.007])),
        ],
        0.007,
      )
    : new Union(
        [
          k([0, 0.108, 0.09], [0, 0.07, 0.116], 0.0068, 0.0092),
          e([0, 0.063, 0.116], [0.0135, 0.0125, 0.0125]),
          ...mirror((s) => e([s * 0.0135, 0.057, 0.105], [0.0112, 0.0092, 0.0102])),
        ],
        0.008,
      );
  const lips = fem
    ? new Union([...mirror((s) => e([s * 0.0062, 0.0458, 0.0885], [0.0088, 0.0046, 0.0066])), e([0, 0.0372, 0.0878], [0.0128, 0.0054, 0.007])], 0.004)
    : new Union([e([0, 0.0385, 0.1012], [0.0205, 0.0068, 0.0105]), e([0, 0.0265, 0.1002], [0.019, 0.0078, 0.0105])], 0.004);
  const ears = mirror((s) => new Sub(e([s * 0.077, 0.087, -0.01], [0.013, 0.031, 0.021]), e([s * 0.087, 0.084, -0.006], [0.0065, 0.017, 0.012]), 0.004));
  let face: Field = new Union([skull, nose, lips, ...ears], 0.006);
  // Carve eye sockets, nostrils and the line of the mouth.
  for (const s of [-1, 1]) {
    face = new Sub(face, fem ? e([s * 0.036, 0.099, 0.097], [0.0145, 0.0105, 0.01]) : e([s * 0.036, 0.1, 0.1], [0.0165, 0.012, 0.012]), fem ? 0.006 : 0.007);
    if (!fem) face = new Sub(face, e([s * 0.0085, 0.0505, 0.111], [0.0042, 0.003, 0.0055]), 0.002);
  }
  face = fem ? new Sub(face, new Union(mirror((s) => k([0, 0.0416, 0.0955], [s * 0.0136, 0.0436, 0.0935], 0.0007, 0.0007)), 0.001), 0.0018) /* a soft, slight smile */ : new Sub(face, k([-0.0215, 0.0305, 0.108], [0.0215, 0.0305, 0.108], 0.0011, 0.0011), 0.0025);
  // Eyelids: a thin skin shell round each eyeball with an almond-shaped opening.
  const lids = mirror((s) => {
    const c: V3 = [s * 0.036, 0.098, fem ? 0.088 : 0.094];
    // Solid lids just bigger than the eyeball; the opening is carved down into the eyeball,
    // so only the lid margins show round the eye.
    return new Sub(e([c[0], c[1] + 0.0004, c[2] - 0.001], [0.0152, 0.0146, 0.0142]), e([c[0] + s * 0.001, c[1] - 0.0006, c[2] + 0.0145], [0.0118, 0.0049, 0.0125]), 0.002);
  });
  face = new Union([face, ...lids], 0.01);
  const skin = face;

  // Hair: a shell above the hairline, swept up (quiff) or a mop of tight curls; or hers —
  // a centre-parted fall past the shoulders with face-framing strands, or a high ponytail.
  const sm = (a: number, b: number, t: number) => {
    const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
    return u * u * (3 - 2 * u);
  };
  const hairline = o.long
    ? new Fn((x, y, z) => {
        // Only the face is kept clear; at the back and sides the hair falls freely.
        const front = sm(-0.005, 0.045, z) * (1 - sm(0.058, 0.082, Math.abs(x)));
        const line = -0.4 + (0.4 + 0.142 - 0.5 * Math.min(Math.abs(x), 0.055) + 0.45 * Math.max(z, 0)) * front;
        return line - y;
      })
    : new Fn((x, y, z) => {
        const line = z > 0 ? 0.122 + 0.48 * z : 0.122 + 0.92 * z;
        const sides = Math.abs(x) > 0.06 && z > -0.02 && z < 0.04 ? -0.02 : 0;
        return line + sides - y;
      });
  let capBase: Field;
  if (o.long === "long")
    capBase = new Union(
      [
        e([0, 0.112, -0.016], [0.087, 0.104, 0.11]),
        e([0, 0.0, -0.068], [0.088, 0.19, 0.05]), // the fall down the back
        ...mirror((s) => k([s * 0.078, 0.11, 0.012], [s * 0.074, -0.11, -0.03], 0.02, 0.014)), // strands framing the face
        ...mirror((s) => e([s * 0.06, -0.12, -0.04], [0.04, 0.07, 0.03])),
      ],
      0.035,
    );
  else if (o.long === "ponytail")
    capBase = new Union(
      [
        e([0, 0.11, -0.016], [0.083, 0.101, 0.106]),
        e([0, 0.145, -0.098], [0.022, 0.022, 0.022]), // where it's tied
        k([0, 0.145, -0.108], [0, 0.07, -0.15], 0.024, 0.026),
        k([0, 0.07, -0.15], [0, -0.06, -0.14], 0.026, 0.009),
      ],
      0.02,
    );
  else
    capBase = o.curly
      ? new Union([e([0, 0.11, -0.014], [0.088, 0.107, 0.112]), e([0, 0.175, 0.005], [0.076, 0.05, 0.095])], 0.03)
      : new Union([e([0, 0.11, -0.016], [0.083, 0.1, 0.106]), e([0, 0.178, 0.035], [0.062, 0.036, 0.066])], 0.035);
  let hairF: Field = new Inter(capBase, hairline, 0.012);
  if (o.long) hairF = new Sub(hairF, e([0, 0.0, 0.035], [0.058, 0.11, 0.06]), 0.01); // keep the face and neck clear
  const hair = new Bumpy(hairF, 0, o.curly ? 0.0065 : o.long ? 0.0018 : 0.0022, o.curly ? [95, 95, 95] : o.long ? [170, 16, 170] : [60, 22, 150], 1.7);
  // Beard: a short, full beard following the jaw, a moustache, sideburns.
  const beardMask = new Fn((x, y, z) => {
    const line = 0.094 - 0.46 * Math.max(z, 0);
    const bottom = -0.046 + 0.42 * Math.max(0, 0.06 - z);
    return Math.max(y - line, -0.006 - z, bottom - y);
  });
  let beard: Field | null = null;
  if (o.beard) {
    beard = new Inter(new Bumpy(skull, 0.0046, 0.001, [220, 220, 220], 5.3, 1), beardMask, 0.008);
    beard = new Sub(beard, e([0, 0.031, 0.1], [0.025, 0.0145, 0.02]), 0.004);
    beard = new Union([beard, ...mirror((s) => k([s * 0.072, 0.11, 0.008], [s * 0.07, 0.07, 0.022], 0.0075, 0.009))], 0.006);
  }
  const brows = fem
    ? new Bumpy(new Union(mirror((s) => new Union([k([s * 0.015, 0.1222, 0.0955], [s * 0.037, 0.1268, 0.093], 0.0019, 0.0018), k([s * 0.037, 0.1268, 0.093], [s * 0.055, 0.1215, 0.082], 0.0018, 0.001)], 0.002)), 0.002), 0, 0.0005, [400, 400, 400], 0, 1)
    : new Bumpy(new Union(mirror((s) => k([s * 0.017, 0.1215, 0.1005], [s * 0.054, 0.1195, 0.087], 0.0042, 0.003)), 0.002), 0, 0.0008, [400, 400, 400], 0, 1);
  const parts: [Field, string][] = [[skin, "skin"], [hair, "hair"], [brows, "brow"], ...(beard ? [[beard, "beard"] as [Field, string]] : [])];
  const all = new Union(parts.map((p) => p[0]), 0.003);
  const S = polygonize(all, h, o.long ? { lo: [-0.11, -0.25, -0.2], hi: [0.11, 0.23, 0.14] } : { lo: [-0.1, -0.09, -0.13], hi: [0.1, 0.23, 0.14] });
  const n = S.pos.length / 3;
  const col = new Float32Array(n * 3), surf = new Float32Array(n * 3), fur = new Float32Array(n), furKind = new Uint8Array(n);
  const P = o.pal;
  const cheekR = mirror((s) => (fem ? e([s * 0.042, 0.076, 0.075], [0.024, 0.018, 0.03]) : e([s * 0.05, 0.058, 0.075], [0.03, 0.025, 0.03])));
  for (let v = 0; v < n; v++) {
    const x = S.pos[v * 3], y = S.pos[v * 3 + 1], z = S.pos[v * 3 + 2];
    let best = Infinity, kind = "skin";
    for (const [f, t] of parts) {
      const d = f.d(x, y, z) + (t === "skin" ? 0.0006 : 0);
      if (d < best) {
        best = d;
        kind = t;
      }
    }
    let c: V3, s: V3;
    if (kind === "hair" || kind === "brow") {
      c = P.hair.c;
      s = P.hair.s;
      fur[v] = kind === "brow" ? 0.004 : o.curly ? 0.017 : o.long ? 0.011 : 0.013;
      furKind[v] = 1;
    } else if (kind === "beard") {
      c = P.beard.c;
      s = P.beard.s;
      fur[v] = 0.008;
      furKind[v] = 2;
    } else {
      const sk = P.skin.c;
      // Living skin: warmer cheeks, nose and ears, lips, a touch darker round the eyes and in creases.
      const lip = Math.max(0, 1 - Math.max(0, lips.d(x, y, z)) / 0.0025);
      const blush = Math.max(...cheekR.map((f) => Math.max(0, 1 - Math.max(0, f.d(x, y, z)) / 0.02))) * 0.6 + Math.max(0, 1 - Math.max(0, nose.d(x, y, z) - 0.0) / 0.006) * 0.35 + (Math.abs(x) > 0.07 && y > 0.05 && y < 0.125 && z < 0.015 ? 0.35 : 0);
      const ao = Math.max(0, Math.min(1, (skull.d(x, y, z) + 0.004) / -0.006)) * 0.25;
      const eye = Math.max(...[-1, 1].map((q) => Math.max(0, 1 - Math.hypot(x - q * 0.036, (y - 0.1) * 1.3, z - 0.095) / 0.03))) * 0.06;
      c = fem ? [sk[0] * (1 + blush * 0.14), sk[1] * (1 - blush * 0.07), sk[2] * (1 - blush * 0.02)] : [sk[0] * (1 + blush * 0.1), sk[1] * (1 - blush * 0.04), sk[2] * (1 - blush * 0.03)];
      const dk = 1 - ao - eye;
      c = [c[0] * dk, c[1] * dk, c[2] * dk];
      c = [c[0] + (P.lips.c[0] - c[0]) * lip, c[1] + (P.lips.c[1] - c[1]) * lip, c[2] + (P.lips.c[2] - c[2]) * lip];
      s = lip > 0.5 ? P.lips.s : P.skin.s;
    }
    col.set(c, v * 3);
    surf.set(s, v * 3);
  }
  return { ...S, col, surf, fur, furKind };
}

/* ------------------------------------------------------------------ hands */

/** A relaxed hand hanging from its wrist (hand-local), palm towards the body, thumb forward. */
export function sculptHand(s: number, o: HeroOpts, h: number): Part {
  const pal = -s; // palm faces this x direction
  const fields: Field[] = [];
  const tips: { p: V3; back: V3 }[] = [];
  fields.push(new Ell([0, 0.02, 0], [0.025, 0.045, 0.031]));
  fields.push(new Ell([0, -0.048, 0.001], [0.0165, 0.048, 0.042]));
  fields.push(new Ell([pal * 0.006, -0.034, 0.024], [0.0165, 0.026, 0.017]));
  fields.push(new Ell([pal * 0.004, -0.06, -0.026], [0.0125, 0.03, 0.013]));
  const palm = new Union(fields.splice(0), 0.014);
  const fingers: Field[] = [];
  const defs = [
    { z: 0.0275, y: -0.088, sc: 0.95, splay: 0.12 },
    { z: 0.0092, y: -0.091, sc: 1.0, splay: 0.03 },
    { z: -0.0095, y: -0.089, sc: 0.96, splay: -0.05 },
    { z: -0.0275, y: -0.083, sc: 0.79, splay: -0.14 },
  ];
  defs.forEach((d, i) => {
    let p: V3 = [pal * 0.001, d.y, d.z];
    let th = 0;
    const lens = [0.043, 0.027, 0.022].map((l) => l * d.sc);
    const rad = [0.0093, 0.0085, 0.0077].map((r) => r * (i === 3 ? 0.9 : 1));
    const curl = [0.2 + i * 0.04, 0.38 + i * 0.05, 0.28];
    const segs: Field[] = [new Ell(p, [rad[0] * 1.05, rad[0] * 1.1, rad[0] * 1.15])];
    for (let k = 0; k < 3; k++) {
      th += curl[k];
      const dir: V3 = [pal * Math.sin(th), -Math.cos(th), Math.sin(d.splay) * 0.6];
      const l = Math.hypot(dir[0], dir[1], dir[2]);
      const q: V3 = [p[0] + (dir[0] / l) * lens[k], p[1] + (dir[1] / l) * lens[k], p[2] + (dir[2] / l) * lens[k]];
      segs.push(new Cone(p, q, rad[k], k < 2 ? rad[k + 1] : rad[k] * 0.92));
      if (k === 2) tips.push({ p: q, back: [-pal * Math.cos(th), -Math.sin(th), 0] });
      p = q;
    }
    fingers.push(new Union(segs, 0.004));
  });
  // Thumb.
  {
    const a: V3 = [pal * 0.008, -0.03, 0.034];
    const b: V3 = [pal * 0.014, -0.058, 0.058];
    const c: V3 = [pal * 0.024, -0.083, 0.069];
    fingers.push(new Union([new Cone(a, b, 0.0115, 0.0102), new Cone(b, c, 0.0102, 0.0088)], 0.004));
    tips.push({ p: c, back: [-pal * 0.5, 0, 0.85] });
  }
  const hand = new Union([palm, ...fingers], 0.007);
  const S = polygonize(hand, h);
  const n = S.pos.length / 3;
  const col = new Float32Array(n * 3), surf = new Float32Array(n * 3);
  const sk = o.pal.skin.c, nail = o.pal.nail.c;
  for (let v = 0; v < n; v++) {
    const x = S.pos[v * 3], y = S.pos[v * 3 + 1], z = S.pos[v * 3 + 2];
    const nx = S.nrm[v * 3], ny = S.nrm[v * 3 + 1], nz = S.nrm[v * 3 + 2];
    let isNail = false;
    for (const t of tips) {
      if (Math.hypot(x - t.p[0], y - t.p[1], z - t.p[2]) < 0.013 && nx * t.back[0] + ny * t.back[1] + nz * t.back[2] > 0.55) isNail = true;
    }
    // Knuckles and palm creases a touch redder/darker.
    const palmSide = nx * pal > 0.5 ? 0.94 : 1;
    const c: V3 = isNail ? nail : [sk[0] * palmSide * 1.02, sk[1] * palmSide, sk[2] * palmSide];
    col.set(c, v * 3);
    surf.set(isNail ? [0.25, 0, -0.2] : o.pal.skin.s, v * 3);
  }
  return { ...S, col, surf };
}
