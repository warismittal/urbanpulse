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
  dress?: { hem: number; flare: number; sleeve: "puff" | "short" | "strap" | "long"; dots: boolean };
  /** A plain pullover top (sweater, blouse): no open jacket front. */
  pullover?: boolean;
  /** Pattern on the top fabric, in pal.dots: stripes, eyelet embroidery, or small flowers. */
  pattern?: "stripes" | "eyelet" | "floral";
  /** Off-the-shoulder neckline (collarbones and one shoulder bare). */
  offShoulder?: boolean;
  /** A cropped jacket (pal.jacket) over the top or dress, open at the front, ending under the bust. */
  crop?: boolean;
  /** Wide-leg trousers (wide jeans, palazzo) flaring to the floor; with a dress, worn under it. */
  wide?: boolean;
  /** Knee boots: everything below the knee in pal.boot. */
  boots?: boolean;
  /** His open shirt: buttons undone to the navel, the chest and abs showing. */
  openShirt?: boolean;
  /** His hair: natural, mid-length waves (falls over the forehead and ears). */
  wavy?: boolean;
  /** His beard: a short, even stubble instead of the full beard. */
  stubble?: boolean;
  /**
   * A painted portrait face (the art is projected onto the head by the figure shader): the face
   * is left smooth — no sculpted brows, beard, eye sockets or lids, no mole — for the art to sit on.
   */
  portrait?: boolean;
  /** Which face the portrait head is built to ("aira": a wider, softer, rounder face). */
  fit?: string;
  /** Her hair: curtain bangs parted in the middle, sweeping to the cheekbones. */
  bangs?: boolean;
  /** His hair: thick, swept back and to the side with soft waves, shorter at the sides. */
  swept?: boolean;
  /** His chest: hair over the pecs and a line down the stomach (shows when bare). */
  chestHair?: boolean;
  /** Veins on his forearms and biceps (shows when bare). */
  veins?: boolean;
  /** His build in clothes too: big shoulders, chest and arms filling a fitted shirt. */
  muscle?: boolean;
  /** Her legs under a dress in fitted trousers (churidar under a kurta), in pal.jeans. */
  leggings?: boolean;
  /** Linear colours + surfaces: skin, lips, hair, beard, top, trim, tee, jeans, belt, steel, nail. */
  pal: Record<string, Paint>;
}
export interface Part extends Surface {
  col: Float32Array;
  surf: Float32Array;
  /** Body detail masks: x chest hair, y veins, z moles, w face (morphs). */
  feat?: Float32Array;
  /** How freely a vertex swings (a skirt: 0 at the waist, 1 at the hem). */
  flow?: Float32Array;
  fur?: Float32Array;
  furKind?: Uint8Array; // 1 hair, 2 beard
  skinIndex?: Uint16Array;
  skinWeight?: Float32Array;
  /** Muscle groups for the gym pump: x arms, y chest, z shoulders/back, w legs. */
  musc?: Float32Array;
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
  /** Big arms and shoulders: bare at the gym, or his muscular build in any top. */
  const big = gym || (!!o.muscle && !o.female);
  const fem = !!o.female;
  const torso: Field[] = fem ? [
    // Hers: soft, narrow shoulders, a slim ribcage, a small waist, and full, rounded hips and seat.
    E("hips", [0, -0.012, 0], [0.172, 0.112, 0.136], "hips", "torso"),
    E("hips", [-0.075, -0.075, -0.055], [0.09, 0.096, 0.09], [["hips", 0.6], ["thighL", 0.4]], "torso"),
    E("hips", [0.075, -0.075, -0.055], [0.09, 0.096, 0.09], [["hips", 0.6], ["thighR", 0.4]], "torso"),
    // A full, round, lifted seat.
    E("hips", [-0.064, -0.052, -0.088], [0.084, 0.088, 0.082], [["hips", 0.7], ["thighL", 0.3]], "torso"),
    E("hips", [0.064, -0.052, -0.088], [0.084, 0.088, 0.082], [["hips", 0.7], ["thighR", 0.3]], "torso"),
    E("hips", [-0.058, -0.105, -0.07], [0.07, 0.05, 0.07], [["hips", 0.4], ["thighL", 0.6]], "torso"), // the curve under it
    E("hips", [0.058, -0.105, -0.07], [0.07, 0.05, 0.07], [["hips", 0.4], ["thighR", 0.6]], "torso"),
    E("spine", [0, 0.0, 0.004], [0.124, 0.098, 0.1], [["spine", 0.5], ["hips", 0.5]], "torso"),
    E("spine", [0, 0.11, 0.006], [0.094, 0.11, 0.082], "spine", "torso"),
    E("chest", [0, 0.07, 0.0], [0.116, 0.14, 0.092], [["chest", 0.7], ["spine", 0.3]], "torso"),
    E("chest", [0, 0.135, -0.03], [0.126, 0.115, 0.076], "chest", "torso"),
    E("chest", [0, 0.212, 0.0], [0.114, 0.052, 0.074], "chest", "torso"),
    K("chest", [-0.04, 0.275, -0.02], [-0.142, 0.228, -0.016], 0.036, 0.034, [["chest", 0.6], ["shoulderL", 0.4]], "torso"),
    K("chest", [0.04, 0.275, -0.02], [0.142, 0.228, -0.016], 0.036, 0.034, [["chest", 0.6], ["shoulderR", 0.4]], "torso"),
  ] : [
    E("hips", [0, -0.012, 0], [0.156, 0.105, 0.13], "hips", "torso"),
    E("hips", [-0.07, -0.07, -0.05], [0.08, 0.09, 0.08], [["hips", 0.6], ["thighL", 0.4]], "torso"),
    E("hips", [0.07, -0.07, -0.05], [0.08, 0.09, 0.08], [["hips", 0.6], ["thighR", 0.4]], "torso"),
    // His glutes: firm and rounded.
    E("hips", [-0.06, -0.058, -0.084], [0.072, 0.078, 0.066], [["hips", 0.7], ["thighL", 0.3]], "torso"),
    E("hips", [0.06, -0.058, -0.084], [0.072, 0.078, 0.066], [["hips", 0.7], ["thighR", 0.3]], "torso"),
    E("spine", [0, 0.0, 0.004], [0.146, 0.1, 0.116], [["spine", 0.5], ["hips", 0.5]], "torso"),
    E("spine", [0, 0.11, 0.008], [0.148, 0.13, 0.108], "spine", "torso"),
    E("chest", [0, 0.06, 0.0], [0.168, 0.16, 0.122], [["chest", 0.7], ["spine", 0.3]], "torso"),
    E("chest", [0, 0.13, -0.04], [0.198, 0.14, 0.098], "chest", "torso"),
    E("chest", [0, 0.215, 0.01], [0.172, 0.07, 0.1], "chest", "torso"),
    K("chest", [-0.05, 0.3, -0.025], [-0.19, 0.225, -0.02], 0.062, 0.054, [["chest", 0.6], ["shoulderL", 0.4]], "torso"),
    K("chest", [0.05, 0.3, -0.025], [0.19, 0.225, -0.02], 0.062, 0.054, [["chest", 0.6], ["shoulderR", 0.4]], "torso"),
  ];
  // Muscle definition: pecs with a clear lower edge, a six-pack (visible when bare); her bust.
  const bare = gym || !!o.openShirt;
  const defs: Field[] = [];
  if (fem) {
    // Her bust: full and rounded, a natural teardrop — a gentle upper slope, fuller below,
    // set a little apart and turned slightly outward.
    for (const s of [-1, 1]) {
      defs.push(E("chest", [s * 0.054, 0.13, 0.071], [0.06, 0.062, 0.057], "chest", "torso"));
      defs.push(E("chest", [s * 0.057, 0.114, 0.083], [0.053, 0.046, 0.05], "chest", "torso"));
      defs.push(E("chest", [s * 0.046, 0.168, 0.062], [0.05, 0.042, 0.04], "chest", "torso")); // upper slope
    }
    // Collarbones and a soft dip between them (they show with an open neckline).
    for (const s of [-1, 1]) defs.push(K("chest", [s * 0.022, 0.262, 0.052], [s * 0.11, 0.268, 0.022], 0.0075, 0.006, "chest", "torso"));
  } else {
    // His chest: broad pecs with a clear lower edge.
    // Bare, they're fuller and squarer, with a sharp lower edge (the references: heavy, rounded pecs).
    // (The references: heavy, rounded pecs with a hard lower line, full at the outer edge.)
    for (const s of [-1, 1]) defs.push(E("chest", [s * 0.063, 0.15, bare || o.muscle ? 0.065 : 0.058], bare || o.muscle ? [0.09, 0.068, 0.066] : [0.082, 0.062, 0.058], "chest", "torso"));
    if (bare || o.muscle) for (const s of [-1, 1]) defs.push(E("chest", [s * 0.075, 0.126, 0.078], [0.062, 0.038, 0.05], "chest", "torso")); // the full lower pec
    if (bare) {
      // A six-pack in three rows, the lowest a touch smaller; obliques and the V at the hips;
      // serratus along the ribs; traps sloping into the neck; collarbones.
      for (const [y, rx, ry] of [[0.219, 0.022, 0.028], [0.154, 0.023, 0.03], [0.089, 0.022, 0.03], [0.026, 0.02, 0.024]])
        for (const x of [-0.026, 0.026]) defs.push(E("spine", [x, y, 0.1 - (y < 0.03 ? 0.004 : 0)], [rx * 1.08, ry, 0.0125], y > 0.15 ? [["spine", 0.6], ["chest", 0.4]] : "spine", "torso"));
      for (const s of [-1, 1]) {
        defs.push(E("spine", [s * 0.1, 0.06, 0.06], [0.034, 0.09, 0.04], "spine", "torso")); // obliques
        defs.push(K("hips", [s * 0.1, 0.06, 0.1], [s * 0.035, -0.06, 0.125], 0.012, 0.006, "hips", "torso")); // the V (Adonis belt)
        for (let k = 0; k < 3; k++) defs.push(E("chest", [s * (0.132 - k * 0.004), 0.06 + k * 0.045, 0.05], [0.016, 0.014, 0.022], "chest", "torso")); // serratus
        defs.push(E("chest", [s * 0.075, 0.27, -0.03], [0.06, 0.035, 0.045], [["chest", 0.7], ["neck", 0.3]], "torso")); // traps
        defs.push(K("chest", [s * 0.025, 0.262, 0.07], [s * 0.13, 0.27, 0.035], 0.009, 0.007, "chest", "torso")); // collarbones
        defs.push(E("chest", [s * 0.115, 0.1, -0.07], [0.05, 0.11, 0.04], "chest", "torso")); // lats
      }
    }
    // An open shirt's collar: standing round the back of the neck, spread open at the front.
    if (o.openShirt)
      for (const s of [-1, 1]) {
        defs.push(K("chest", [s * 0.04, 0.282, 0.082], [s * 0.072, 0.306, -0.03], 0.0075, 0.0065, [["chest", 0.6], ["neck", 0.4]], "sleeve"));
        defs.push(E("chest", [s * 0.072, 0.252, 0.094], [0.028, 0.036, 0.005], "chest", "sleeve")); // the collar point lying open
      }
  }
  const dress = fem ? o.dress : undefined;
  const belt = dress ? E("spine", [0, 0.085, 0.007], [0.108, 0.018, 0.095], "spine", "sash") : E("hips", [0, 0.034, 0], [0.162, 0.022, 0.138], "hips", "belt");
  const buckle = gym || dress ? null : E("hips", [0, 0.034, 0.136], [0.028, 0.019, 0.012], "hips", "steel");
  const hem = gym || dress ? null : E("spine", [0, -0.018, 0.004], [0.158, 0.026, 0.126], [["spine", 0.6], ["hips", 0.4]], "trim");
  const pocket = o.hoodie && !fem ? E("spine", [0, 0.07, 0.1], [0.13, 0.07, 0.046], "spine", "pocket") : null;
  const neck = new Union(
    [
      // His neck: strong at the base (traps and the sternomastoids), slimming into the jaw — not a pillar.
      K("neck", [0, -0.07, fem ? -0.012 : -0.006], [0, 0.085, fem ? -0.006 : 0.006], fem ? 0.052 : 0.066, fem ? 0.039 : 0.05, [["neck", 0.8], ["chest", 0.2]], "skin"),
      E("neck", [0, 0.085, fem ? -0.006 : 0.004], fem ? [0.039, 0.03, 0.042] : [0.049, 0.032, 0.05], [["neck", 0.45], ["head", 0.55]], "skin"),
      ...(fem ? [] : [-1, 1].map((s) => K("neck", [s * 0.03, 0.07, 0.03], [s * 0.012, -0.045, 0.05], 0.011, 0.013, [["neck", 0.7], ["chest", 0.3]], "skin"))), // sternomastoids
    ],
    0.02,
  );
  let trunk: Field = new Union([new Union([...torso, ...(hem ? [hem] : []), ...(pocket ? [pocket] : [])], 0.05), ...defs], bare ? 0.012 : fem ? 0.022 : 0.03);
  if (bare && !fem) {
    trunk = new Sub(trunk, new Cone(pt("spine", [0, -0.02, 0.122]), pt("spine", [0, 0.25, 0.118]), 0.0028, 0.0028), 0.007); // linea alba
    // The tendinous lines between the rows of the six-pack (deep cut, like the references).
    for (const y of [0.187, 0.122, 0.058]) trunk = new Sub(trunk, new Cone(pt("spine", [-0.05, y - 0.004, 0.116]), pt("spine", [0.05, y + 0.004, 0.116]), 0.0026, 0.0026), 0.006);

    trunk = new Sub(trunk, new Cone(pt("chest", [-0.02, 0.106, 0.118]), pt("chest", [0.02, 0.106, 0.118]), 0.003, 0.003), 0.006); // the line under the pecs, mid-chest
  }
  if (fem && dress) trunk = new Sub(trunk, new Ell(pt("chest", [0, 0.118, 0.13]), [0.01, 0.028, 0.018], inv("chest")), 0.012); // the soft valley between
  // His open shirt is thin cotton, so the build shows through.
  const cloth = gym ? 0 : o.openShirt ? 0.004 : dress ? 0.004 : o.hoodie ? 0.012 : fem ? 0.006 : 0.009;
  const top = new Bumpy(trunk, cloth, gym || dress ? 0 : o.openShirt ? 0.0012 : 0.0016, [18, 30, 18], 3.1);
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
  const lk = fem ? 0.7 : 1, gk = fem ? 0.9 : 1;
  const longSleeve = !dress || dress.sleeve === "long";
  const armTag = longSleeve ? "sleeve" : "skin";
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
        dress && dress.sleeve !== "strap" && dress.sleeve !== "long"
          ? E("arm" + S, [0, -0.035, 0], dress.sleeve === "puff" ? [0.066, 0.062, 0.068] : [0.054, 0.06, 0.056], [["arm" + S, 0.6], ["shoulder" + S, 0.4]], "puff")
          : Ea("arm" + S, [0, -0.04, 0], fem ? [0.062, 0.078, 0.066] : big ? [0.078, 0.09, 0.08] : [0.068, 0.085, 0.072], [["arm" + S, 0.6], ["shoulder" + S, 0.4]], armTag), // shoulder (his deltoid)
        Ka("arm" + S, [0, -0.02, 0], [0, -0.29, 0], 0.05, 0.042, "arm" + S, armTag),
        Ea("arm" + S, [0, -0.15, 0.016], big ? [0.05, 0.09, 0.052] : [0.045, 0.085, 0.045], "arm" + S, armTag), // biceps
        Ea("arm" + S, [0, -0.13, -0.02], big ? [0.05, 0.105, 0.048] : [0.046, 0.1, 0.044], "arm" + S, armTag), // triceps
        Ea("fore" + S, [0, 0, -0.006], [0.043, 0.04, 0.043], [["arm" + S, 0.5], ["fore" + S, 0.5]], armTag),
        Ka("fore" + S, [0, 0, 0], [0, end, 0], fem ? 0.042 : 0.045, gym || dress ? (fem ? 0.028 : 0.031) : 0.036, "fore" + S, armTag),
        Ea("fore" + S, [0, -0.06, 0.005], big ? [0.054, 0.085, 0.047] : [0.05, 0.08, 0.044], "fore" + S, armTag),
        ...(big ? [E("arm" + S, [s * 0.012, -0.05, 0.0], [0.04, 0.06, 0.05], [["arm" + S, 0.7], ["shoulder" + S, 0.3]], armTag)] : []), // side delt
      ],
      0.022,
    );
    const wideLeg = o.wide
      ? new Union(
          [
            // Wide-leg trousers: easy through the thigh, falling straight and flaring to the floor.
            E("thigh" + S, [0, -0.02, 0], [0.1, 0.085, 0.1], [["thigh" + S, 0.6], ["hips", 0.4]], "wide"),
            K("thigh" + S, [0, 0, 0], [0, -0.42, 0], 0.096, 0.088, "thigh" + S, "wide"),
            E("shin" + S, [0, 0, 0.004], [0.09, 0.06, 0.09], [["thigh" + S, 0.5], ["shin" + S, 0.5]], "wide"),
            K("shin" + S, [0, -0.01, 0], [0, -0.43, 0.012], 0.09, 0.122, "shin" + S, "wide"),
          ],
          0.03,
        )
      : null;
    const leg = wideLeg
      ? wideLeg
      : dress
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
    // (A wider blend where the arm meets the shoulder and armpit: one smooth body, no seam.)
    body = new Union([body, new Bumpy(arm, dress ? 0.002 : cloth, gym || dress ? 0 : 0.002, [14, 60, 14], s * 7)], 0.036);
    body = new Union([body, new Bumpy(leg, wideLeg ? 0.004 : dress ? 0.001 : 0.008, wideLeg ? 0.0025 : dress ? 0 : 0.0012, wideLeg ? [40, 6, 40] : [14, 45, 14], s * 11, 1)], 0.045);
  }

  const bodySurf = polygonize(body, res.body);
  const bodyPart = paintBody(bodySurf, prims, o, W, body);

  /* Head (head-local) and hands (hand-local). */
  const headPart = sculptHead(o, res.head);
  const hands = { L: sculptHand(-1, o, res.hand), R: sculptHand(1, o, res.hand) };
  return { body: bodyPart, head: headPart, hands };
}

function paintBody(S: Surface, prims: Prim[], o: HeroOpts, W: Record<string, Mat>, field: Field): Part {
  const n = S.pos.length / 3;
  const musc = new Float32Array(n * 4);
  const col = new Float32Array(n * 3), surf = new Float32Array(n * 3);
  const feat = new Float32Array(n * 4), flow = new Float32Array(n);
  const skinIndex = new Uint16Array(n * 4), skinWeight = new Float32Array(n * 4);
  const hipsY = W.hips.t[1], chestY = W.chest.t[1];
  const hx = W.hips.t[0], hz = W.hips.t[2];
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
    {
      // Which muscles this vertex belongs to, for the gym pump: x arms, y chest, z shoulders/back, w legs.
      let tw = 0;
      for (const [, bw] of w) tw += bw;
      const g = (b: string) => (w.get(b) ?? 0) / (tw || 1);
      const nx = S.nrm[v * 3 + 2];
      const front = Math.min(1, Math.max(0, (z - hz - 0.02) / 0.04));
      musc[v * 4] = Math.min(1, g("armL") + g("armR") + (g("foreL") + g("foreR")) * 0.7);
      musc[v * 4 + 1] = Math.min(1, g("chest") * front * Math.max(0, nx) * Math.exp(-(((y - chestY - 0.155) / 0.07) ** 2)) * 1.4);
      musc[v * 4 + 2] = Math.min(1, g("shoulderL") + g("shoulderR") + g("chest") * (1 - front) * 0.7);
      // (Legs are stored as 1 − amount: a mesh without this attribute reads (0, 0, 0, 1) = no pump.)
      musc[v * 4 + 3] = 1 - Math.min(1, g("thighL") + g("thighR") + (g("shinL") + g("shinR")) * 0.6);
    }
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
    if (tag === "wide") key = "jeans";
    const dr = o.female ? o.dress : undefined;
    let shade = 1;
    if (dr) {
      // Dress: one fabric from bodice to hem, bare legs and arms, a neckline (scoop, or straps).
      if (tag === "torso" || tag === "skirt" || tag === "puff") key = "top";
      if (tag === "jeans" || tag === "hem") key = o.leggings ? "jeans" : "skin";
      if (tag === "sash") key = "trim";
      if (tag === "torso") {
        const yc = y - chestY;
        if (dr.sleeve === "strap") {
          const strap = Math.abs(Math.abs(x) - 0.07) < 0.014;
          if (yc > 0.175 + (z > 0 ? 0 : 0.03) && !strap) key = "skin";
        } else if (z > -0.01 && yc > 0.3 - (dr.sleeve === "long" ? 0.05 : 0.1) * Math.exp(-((x / 0.085) ** 2))) key = "skin";
        else if (z <= -0.01 && yc > 0.29 - 0.05 * Math.exp(-((x / 0.08) ** 2))) key = "skin";
      }
      if (key === "top" && dr.dots && o.pal.dots && !o.pattern) {
        const ang = Math.atan2(x - W.hips.t[0], z - W.hips.t[2]) * 0.2;
        const cell = 0.05, row = Math.floor(y / cell);
        const u = ang / cell + (row % 2 ? 0.5 : 0), v = y / cell;
        if (tag !== "skirt" || y > hipsY - dr.hem + 0.012) if (Math.hypot(u - Math.floor(u) - 0.5, v - Math.floor(v) - 0.5) < 0.23) key = "dots";
      }
    } else if (key === "top" && o.openShirt) {
      // Open shirt: a deep V from the collar to the navel, the placket edges a shade darker.
      const y0 = W.spine.t[1] + 0.02, y1 = chestY + 0.3;
      const hw = 0.016 + 0.1 * Math.min(1, Math.max(0, (y - y0) / (y1 - y0))) ** 0.8;
      if ((tag === "torso" || tag === "hem") && z > 0.02 && Math.abs(x) < hw) key = "skin";
      else if ((tag === "torso" || tag === "hem") && z > 0.02 && Math.abs(x) < hw + 0.012) shade = 0.86;
    } else if (key === "top" && !o.hoodie && !o.pullover && z > 0.04 && Math.abs(x) < 0.07 && y < chestY + 0.27 && y > hipsY + 0.06) key = Math.abs(x) > 0.058 ? "zip" : "tee";
    // A pullover's neckline: a soft scoop at the front.
    if (o.pullover && !o.offShoulder && tag === "torso" && key === "top" && z > -0.01 && y - chestY > 0.285 - 0.055 * Math.exp(-((x / 0.075) ** 2))) key = "skin";
    // Off the shoulder: the neckline runs low across the shoulders (lower on the left).
    if (o.offShoulder && (tag === "torso" || tag === "sleeve") && key === "top") {
      const line = chestY + 0.2 + x * 0.16 - (z < 0 ? 0.0 : 0.01);
      if (y > line) key = "skin";
      else if (y > line - 0.016) shade = 0.84; // the folded-over edge
    }
    // A cropped leather jacket: over the shoulders and arms, open at the front, ending under the bust.
    if (o.crop && (tag === "sleeve" || tag === "torso" || tag === "puff") && key !== "skin") {
      const yc = y - chestY;
      const open = z > 0.03 && Math.abs(x) < 0.052 + Math.max(0, yc - 0.2) * 0.25;
      if (tag === "sleeve" || tag === "puff" || (yc > 0.05 && !open)) {
        key = "jacket";
        if (tag === "torso" && yc < 0.064) shade = 0.78; // hem band
        else if (tag === "torso" && z > 0.03 && Math.abs(x) < 0.066 + Math.max(0, yc - 0.2) * 0.25) shade = 0.8; // lapel edge
      }
    }
    // Knee boots.
    if (o.boots && !o.wide && (tag === "jeans" || tag === "hem") && y < W.shinL.t[1] - 0.012 + Math.max(0, z) * 0.15) key = "boot";
    // Patterns on the top fabric.
    if (key === "top" && o.pattern && o.pal.dots) {
      let u: number, v: number;
      const side = x < W.hips.t[0] ? "L" : "R";
      if (tag === "sleeve" || tag === "puff") {
        // Along the arm from the shoulder, so stripes ring the sleeve.
        const A = W["arm" + side], ax = -A.R[1], ay = -A.R[4], az = -A.R[7];
        v = (x - A.t[0]) * ax + (y - A.t[1]) * ay + (z - A.t[2]) * az;
        u = Math.atan2(z - A.t[2], (x - A.t[0]) * Math.sign(x)) * 0.05;
      } else {
        v = W.hips.t[1] + 0.6 - y;
        u = Math.atan2(x - W.hips.t[0], z - W.hips.t[2]) * 0.16;
      }
      if (o.pattern === "stripes") {
        if (Math.floor(v / 0.042) % 2 === 0) key = "dots";
      } else {
        const cell = o.pattern === "eyelet" ? 0.034 : 0.064, row = Math.floor(v / cell);
        const cu = u / cell + (row % 2 ? 0.5 : 0), cv = v / cell;
        const fx = cu - Math.floor(cu) - 0.5, fy = cv - Math.floor(cv) - 0.5;
        const h = Math.sin(Math.floor(cu) * 12.9898 + row * 78.233) * 43758.5453;
        const rnd = h - Math.floor(h);
        const rr = Math.hypot(fx, fy), a = Math.atan2(fy, fx) + rnd * 6.28;
        const petal = (o.pattern === "eyelet" ? 0.2 : 0.24 + rnd * 0.12) * (0.55 + 0.45 * Math.cos(5 * a));
        if (o.pattern === "eyelet") {
          // Cut-work flowers: small dark holes for petals round a stitched centre.
          if (rr < petal && rr > 0.05) shade = 0.62;
          else if (rr < petal + 0.04 && rr > 0.05) key = "dots";
        } else if (rnd > 0.2 && rr < petal) key = rr < 0.05 ? "trim" : "dots";
        else if (rnd > 0.2 && Math.abs(fy + 0.32) < 0.035 && Math.abs(fx - 0.18) < 0.16) key = "dots"; // a little leaf
      }
    }
    const p = o.pal[key] ?? o.pal.top;
    if (tag === "hem" || (tag === "pocket" && o.hoodie)) shade = 0.88;
    if (tag === "trim" && o.hoodie) shade = 0.85;
    if (tag === "belt" && bare) shade = 0.8;
    if (key === "skin" && bare) {
      // A little darker in the areolae and where muscles meet.
      for (const q of [-1, 1]) if (Math.hypot(x - q * 0.07, y - (chestY + 0.143), z > 0.05 ? 0 : 1) < 0.011) shade = 0.72;
    }
    // Baked occlusion: creases, armpits, under the pecs, where cloth meets skin get a soft,
    // warm shadow (skin darkens towards a deeper, redder brown rather than grey).
    const nx0 = S.nrm[v * 3], ny0 = S.nrm[v * 3 + 1], nz0 = S.nrm[v * 3 + 2];
    let ao = 0;
    for (const r of [0.012, 0.03]) ao += Math.min(1, Math.max(0, field.d(x + nx0 * r, y + ny0 * r, z + nz0 * r) / r));
    ao = ao / 2;
    const occ = 0.7 + 0.3 * ao;
    const warm = key === "skin" ? 1 - occ : 0;
    col[v * 3] = p.c[0] * shade * occ * (1 + warm * 0.25);
    col[v * 3 + 1] = p.c[1] * shade * occ * (1 - warm * 0.05);
    col[v * 3 + 2] = p.c[2] * shade * occ * (1 - warm * 0.1);
    surf.set(p.s, v * 3);
    // Detail masks for the shader: chest hair, veins, moles (skin only).
    if (key === "skin") {
      const dx = x - hx, yc = y - chestY;
      if (!o.female && o.chestHair && z - hz > 0.02 && tag !== "sleeve") {
        // Over the pecs and sternum, thinning out to the sides; a line down the stomach to the navel and below.
        const chest = Math.exp(-((dx / 0.085) ** 2) - (((yc - 0.148) / 0.075) ** 2)) * 1.1 + Math.exp(-((dx / 0.035) ** 2) - (((yc - 0.13) / 0.12) ** 2)) * 0.7;
        const trail = y < chestY + 0.06 && y > hipsY - 0.02 ? Math.exp(-((dx / (0.014 + Math.max(0, hipsY + 0.12 - y) * 0.06)) ** 2)) * 0.85 : 0;
        feat[v * 4] = Math.min(1, Math.max(chest, trail));
      }
      // Veins: arms below the shoulder (the forearms most), when he's bare-armed.
      if (!o.female && o.veins && Math.abs(dx) > 0.2) feat[v * 4 + 1] = Math.min(1, (Math.abs(dx) - 0.2) / 0.08) * (y < chestY + 0.15 ? 1 : 0.4);
      feat[v * 4 + 2] = o.female ? 0.35 : 1;
    }
    if (tag === "skirt" && o.dress) flow[v] = Math.min(1, Math.max(0, (hipsY + 0.04 - y) / Math.max(0.2, o.dress.hem + 0.04)));
  }
  return { ...S, col, surf, skinIndex, skinWeight, feat, flow, musc };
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
      ...(o.portrait && fem && o.fit === "aira"
        ? [
            // Aira's head, built to her portrait at true scale: a soft, full, rounded face, wide at
            // the cheeks (soft cheekbones), tapering smoothly to a small rounded chin; the nose and
            // mouth low, as in the art.
            e([0, 0.11, -0.012], [0.077, 0.094, 0.097]),
            e([0, 0.128, 0.032], [0.067, 0.05, 0.062]),
            e([0, 0.082, 0.04], [0.068, 0.042, 0.055]),
            ...mirror((s) => e([s * 0.041, 0.06, 0.055], [0.026, 0.026, 0.031])), // soft, full cheeks
            e([0, 0.024, 0.044], [0.051, 0.034, 0.05]),
            e([0, -0.004, 0.042], [0.038, 0.023, 0.043]), // jaw
            e([0, -0.016, 0.058], [0.021, 0.014, 0.02]), // small round chin
            ...mirror((s) => k([s * 0.05, 0.118, 0.072], [s * 0.013, 0.122, 0.088], 0.009, 0.009)), // soft brow
            k([0, -0.095, -0.02], [0, 0.0, -0.015], 0.039, 0.039), // neck stub
          ]
        : o.portrait && fem
        ? [
            // Her portrait head, built to the art's own proportions (measured from it): a soft,
            // round oval — full cheeks, a smooth jaw into a small round chin — so the painted face
            // sits on matching 3D form (nose, lips, cheeks, chin where the art has them).
            e([0, 0.11, -0.012], [0.07, 0.094, 0.095]),
            e([0, 0.128, 0.03], [0.062, 0.05, 0.062]),
            e([0, 0.082, 0.04], [0.064, 0.042, 0.054]),
            ...mirror((s) => e([s * 0.036, 0.064, 0.057], [0.02, 0.021, 0.027])), // soft round cheeks
            e([0, 0.028, 0.044], [0.042, 0.032, 0.048]),
            e([0, 0.002, 0.041], [0.031, 0.022, 0.043]), // a slim jaw
            e([0, -0.008, 0.06], [0.02, 0.014, 0.022]), // small round chin
            ...mirror((s) => k([s * 0.047, 0.116, 0.07], [s * 0.012, 0.12, 0.086], 0.0085, 0.0085)), // soft brow
            k([0, -0.09, -0.02], [0, 0.02, -0.015], 0.036, 0.036), // neck stub
          ]
        : o.portrait && !fem
        ? [
            // His portrait head, built to the art's own proportions (measured from it at true
            // scale): a long, lean face, a long straight nose, the mouth and a strong chin low,
            // and a defined, angular jawline — the ramus down from the ear to a clear jaw angle,
            // then the jaw's edge running forward to the chin.
            e([0, 0.108, -0.014], [0.076, 0.094, 0.1]),
            e([0, 0.126, 0.03], [0.065, 0.052, 0.062]),
            e([0, 0.07, 0.044], [0.056, 0.05, 0.058]),
            e([0, 0.024, 0.043], [0.039, 0.04, 0.053]),
            e([0, -0.013, 0.061], [0.022, 0.017, 0.023]), // a strong chin
            ...mirror((s) => k([s * 0.056, 0.055, -0.012], [s * 0.05, 0.016, 0.004], 0.008, 0.009)), // ramus
            ...mirror((s) => k([s * 0.05, 0.016, 0.004], [s * 0.016, -0.022, 0.055], 0.009, 0.0085)), // jaw edge: lean and defined
            ...mirror((s) => e([s * 0.05, 0.08, 0.058], [0.02, 0.014, 0.022])), // cheekbones
            ...mirror((s) => k([s * 0.05, 0.114, 0.072], [s * 0.012, 0.119, 0.09], 0.01, 0.0095)), // brow
            k([0, -0.085, -0.014], [0, 0.0, -0.01], 0.045, 0.045), // neck stub
          ]
        : fem
        ? [
            // Hers: a model's face — a slim oval with high, defined cheekbones and no puffiness
            // under the eyes, a clean V-line jaw into a small, softly rounded chin.
            e([0, 0.11, -0.012], [0.069, 0.094, 0.095]),
            e([0, 0.124, 0.031], [0.058, 0.05, 0.059]),
            e([0, 0.092, 0.047], [0.047, 0.033, 0.05]), // under the eyes: smooth, narrow
            e([0, 0.066, 0.042], [0.039, 0.038, 0.052]),
            e([0, 0.036, 0.043], [0.03, 0.03, 0.049]), // the lower face tapers
            e([0, 0.013, 0.058], [0.0165, 0.0145, 0.0175]), // a small, softly rounded chin
            ...mirror((s) => e([s * 0.046, 0.086, 0.056], [0.016, 0.011, 0.02])), // high cheekbones
            ...mirror((s) => k([s * 0.047, 0.07, 0.0], [s * 0.011, 0.012, 0.054], 0.0085, 0.007)), // V-line jaw
            ...mirror((s) => k([s * 0.047, 0.113, 0.072], [s * 0.012, 0.117, 0.088], 0.0085, 0.0085)), // soft brow
            k([0, -0.075, -0.022], [0, 0.03, -0.016], 0.035, 0.035), // neck stub (a natural neck, not a stalk)
            ...mirror((s) => e([s * 0.036, 0.098, 0.082], [0.016, 0.012, 0.01])), // eye beds
          ]
        : [
            e([0, 0.108, -0.014], [0.077, 0.094, 0.1]),
            e([0, 0.128, 0.03], [0.068, 0.052, 0.062]),
            // His: a lean, angular face — high cheekbones, hollows under them, a square jaw
            // with defined angles and a strong chin.
            e([0, 0.062, 0.04], [0.056, 0.068, 0.06]),
            e([0, 0.014, 0.03], [0.051, 0.052, 0.064]),
            e([0, -0.02, 0.066], [0.027, 0.023, 0.026]), // chin
            ...mirror((s) => e([s * 0.014, -0.022, 0.064], [0.014, 0.02, 0.022])), // square corners of the chin
            ...mirror((s) => e([s * 0.054, 0.024, 0.004], [0.017, 0.026, 0.03])), // jaw angles
            ...mirror((s) => k([s * 0.056, 0.02, 0.0], [s * 0.022, -0.016, 0.056], 0.012, 0.011)), // jawline
            ...mirror((s) => e([s * 0.04, 0.05, 0.06], [0.021, 0.023, 0.022])),
            ...mirror((s) => e([s * 0.053, 0.084, 0.058], [0.025, 0.017, 0.028])), // cheekbones
            ...mirror((s) => k([s * 0.052, 0.114, 0.073], [s * 0.012, 0.119, 0.092], 0.011, 0.0105)),
            k([0, -0.075, -0.012], [0, 0.03, -0.004], 0.05, 0.054), // neck stub
          ]),
    ],
    o.portrait ? 0.026 : fem ? 0.021 : 0.022,
  );
  const nose = fem && o.portrait && o.fit === "aira"
    ? new Union(
        [
          k([0, 0.104, 0.088], [0, 0.056, 0.104], 0.0045, 0.0066), // a straight bridge
          e([0, 0.051, 0.104], [0.0105, 0.009, 0.009]), // a soft, rounded tip
          ...mirror((s) => e([s * 0.0135, 0.047, 0.094], [0.0075, 0.0062, 0.007])), // the wings
        ],
        0.007,
      )
    : fem && o.portrait
    ? new Union(
        [
          k([0, 0.104, 0.086], [0, 0.068, 0.1], 0.0045, 0.0062), // a straight bridge
          e([0, 0.062, 0.101], [0.0085, 0.0075, 0.0075]), // a soft, rounded tip
          ...mirror((s) => e([s * 0.0115, 0.058, 0.093], [0.0068, 0.0058, 0.0065])), // the wings
        ],
        0.006,
      )
    : o.portrait
    ? new Union(
        [
          // His (from the art): a long, straight nose with a firm tip, low on the face.
          k([0, 0.105, 0.09], [0, 0.052, 0.111], 0.0038, 0.006),
          e([0, 0.047, 0.11], [0.0085, 0.0085, 0.009]),
          ...mirror((s) => e([s * 0.0105, 0.041, 0.1], [0.0068, 0.006, 0.0072])),
        ],
        0.008,
      )
    : fem
    ? new Union(
        [
          k([0, 0.108, 0.091], [0, 0.076, 0.104], 0.0031, 0.0044), // a slim, straight bridge
          e([0, 0.0718, 0.1032], [0.0068, 0.0066, 0.0074]), // a small, neat tip
          e([0, 0.0745, 0.1048], [0.0042, 0.0042, 0.004]), // tip highlight point, a touch upturned
          ...mirror((s) => e([s * 0.0072, 0.0672, 0.0975], [0.005, 0.0046, 0.0054])), // narrow wings
        ],
        0.006,
      )
    : new Union(
        [
          // A straight, defined nose: a narrow bridge, a firm tip, neat nostrils.
          k([0, 0.11, 0.09], [0, 0.07, 0.117], 0.0056, 0.0074),
          e([0, 0.064, 0.1155], [0.0098, 0.0098, 0.0104]),
          ...mirror((s) => e([s * 0.0112, 0.0578, 0.1055], [0.0084, 0.007, 0.0084])),
        ],
        0.008,
      );
  const lips = fem && o.portrait && o.fit === "aira"
    ? new Union([e([0, 0.0235, 0.0905], [0.027, 0.0062, 0.0062]), e([0, 0.0125, 0.0895], [0.0235, 0.0078, 0.0068])], 0.007) // (one soft mouth, the art draws the line)
    : fem && o.portrait
    ? // (Under a portrait: soft, low lips — the art brings their shape and colour.)
      new Union([e([0, 0.0325, 0.091], [0.025, 0.0055, 0.0065]), e([0, 0.0215, 0.0885], [0.021, 0.007, 0.0072])], 0.004)
    : fem
    ? new Union(
        [
          // Full lips: a defined cupid's bow over two soft upper lobes, a fuller lower lip.
          ...mirror((s) => e([s * 0.0066, 0.0464, 0.0884], [0.0098, 0.0049, 0.0061])),
          e([0, 0.0366, 0.0877], [0.0135, 0.0062, 0.0067]),
          ...mirror((s) => e([s * 0.0132, 0.0412, 0.084], [0.0042, 0.0027, 0.0034])), // corners
        ],
        0.004,
      )
    : o.portrait
      ? new Union([e([0, 0.024, 0.097], [0.021, 0.0055, 0.0075]), e([0, 0.012, 0.095], [0.018, 0.0065, 0.0078])], 0.004)
      : new Union([e([0, 0.0385, 0.0985], [0.0195, 0.0058, 0.0088]), e([0, 0.027, 0.0975], [0.0178, 0.0068, 0.009])], 0.004);
  // Ears: rim, a hollow bowl and a lobe (hers smaller and finer).
  const ears = mirror((s) => {
    const k0 = fem ? 0.86 : 1;
    // (Her wider portrait head carries its ears a little further out.)
    const ex = o.fit === "aira" ? 0.008 : 0;
    const outer = new Union([e([s * (0.077 + ex), 0.087, -0.01], [0.013 * k0, 0.031 * k0, 0.021 * k0]), e([s * (0.078 + ex), 0.062 * (fem ? 1.04 : 1), -0.004], [0.008 * k0, 0.009 * k0, 0.008 * k0])], 0.006);
    return new Sub(outer, e([s * (0.087 + ex), 0.086, -0.006], [0.0065 * k0, 0.016 * k0, 0.011 * k0]), 0.004);
  });
  let face: Field = new Union([skull, nose, lips, ...ears], 0.006);
  // Carve eye sockets, nostrils and the line of the mouth (a portrait keeps the eyes smooth).
  for (const s of [-1, 1]) {
    if (o.portrait) {
      // Just the soft hollow the eyes sit in, so the painted eyes catch a little shadow.
      face = new Sub(face, e([s * 0.036, 0.099, o.fit === "aira" ? 0.098 : fem ? 0.094 : 0.108], o.fit === "aira" ? [0.016, 0.008, 0.005] : [0.016, 0.009, 0.006]), 0.008);
      continue;
    }
    face = new Sub(face, fem ? e([s * 0.036, 0.0985, 0.094], [0.0138, 0.0078, 0.0085]) : e([s * 0.036, 0.1, 0.1], [0.0165, 0.012, 0.012]), fem ? 0.006 : 0.007);
    if (!fem) face = new Sub(face, e([s * 0.0085, 0.0505, 0.111], [0.0042, 0.003, 0.0055]), 0.002);
  }
  face = o.portrait ? face : fem ? new Sub(face, new Union(mirror((s) => k([0, 0.0416, 0.0962], [s * 0.0138, 0.0436, 0.094], 0.0007, 0.0007)), 0.001), 0.0018) /* a soft, slight smile */ : new Sub(face, k([-0.0215, 0.0305, 0.108], [0.0215, 0.0305, 0.108], 0.0011, 0.0011), 0.0025);
  // Philtrum (the groove above the lip) and, for her, the notch of the cupid's bow.
  face = new Sub(face, k([0, fem ? 0.062 : 0.054, fem ? 0.0975 : 0.11], [0, fem ? 0.0505 : 0.044, fem ? 0.0965 : 0.108], 0.0022, 0.0026), 0.003);
  // Eyelids: a thin skin shell round each eyeball with an almond-shaped opening.
  const lids = mirror((s) => {
    const c: V3 = [s * 0.036, 0.098, fem ? 0.085 : 0.094];
    // Solid lids just bigger than the eyeball; the opening is carved down into the eyeball,
    // so only the lid margins show round the eye.
    return new Sub(e([c[0], c[1] + 0.0004, c[2] - 0.001], [0.0152, 0.0146, 0.0142]), e([c[0] + s * 0.001, c[1] - 0.0006, c[2] + 0.0145], [0.0118, 0.0049, 0.0125]), 0.002);
  });
  if (!o.portrait) face = new Union([face, ...lids], fem ? 0.005 : 0.01);
  const skin = face;

  // Hair: a shell above the hairline, swept up (quiff) or a mop of tight curls; or hers —
  // a centre-parted fall past the shoulders with face-framing strands, or a high ponytail.
  const sm = (a: number, b: number, t: number) => {
    const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
    return u * u * (3 - 2 * u);
  };
  const hairline = o.long || o.wavy
    ? new Fn((x, y, z) => {
        // Only the face is kept clear; at the back and sides the hair falls freely.
        // (Hers comes a little lower and closer round the face, framing it.)
        const front = sm(-0.005, 0.045, z) * (1 - sm(fem ? 0.052 : 0.058, 0.082, Math.abs(x)));
        const line = -0.4 + (0.4 + (o.fit === "aira" ? 0.121 : o.portrait ? 0.134 : fem ? 0.131 : 0.142) - 0.5 * Math.min(Math.abs(x), 0.055) + 0.45 * Math.max(z, 0)) * front;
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
  else if (o.wavy)
    // His natural waves: full on top, falling over the forehead, over the ears and to the nape.
    capBase = new Union(
      [
        e([0, 0.114, -0.016], [0.088, 0.106, 0.11]),
        e([0, 0.172, 0.03], [0.074, 0.048, 0.08]), // volume on top
        e([0, 0.04, -0.072], [0.078, 0.11, 0.05]), // down to the nape
        ...mirror((s) => e([s * 0.074, 0.075, -0.018], [0.024, 0.05, 0.045])), // over the ears
        ...mirror((s) => k([s * 0.012, 0.2, 0.07], [s * 0.05, 0.135, 0.1], 0.014, 0.008)), // locks falling forward
        k([0.02, 0.19, 0.085], [0.034, 0.128, 0.104], 0.012, 0.006), // a forelock over the brow
      ],
      0.03,
    );
  else if (o.swept)
    // Swept back and to the side, full and soft on top (the references: thick dark hair pushed
    // back off the face with a lift at the front), tapering short over the ears and at the nape.
    capBase = new Union(
      [
        e([0, 0.112, -0.018], [0.085, 0.102, 0.108]),
        e([-0.004, 0.178, 0.012], [0.072, 0.052, 0.09]), // volume on top
        e([0.012, 0.188, 0.058], [0.06, 0.03, 0.044]), // the lift at the front
        k([0.03, 0.2, 0.075], [0.066, 0.17, 0.0], 0.016, 0.011), // sweeping to the side
        k([-0.03, 0.197, 0.07], [-0.05, 0.18, -0.02], 0.013, 0.01),
        e([0, 0.075, -0.086], [0.07, 0.07, 0.034]), // down to the nape
      ],
      0.03,
    );
  else
    capBase = o.curly
      ? new Union([e([0, 0.11, -0.014], [0.088, 0.107, 0.112]), e([0, 0.175, 0.005], [0.076, 0.05, 0.095])], 0.03)
      : new Union([e([0, 0.11, -0.016], [0.083, 0.1, 0.106]), e([0, 0.178, 0.035], [0.062, 0.036, 0.066])], 0.035);
  if (o.swept) capBase = new Sub(capBase, k([-0.033, 0.222, 0.095], [-0.03, 0.214, -0.03], 0.0035, 0.0035), 0.004); // a side parting
  let hairF: Field = new Inter(capBase, hairline, 0.012);
  if (o.long || o.wavy) hairF = new Sub(hairF, e([0, 0.0, 0.035], [0.058, 0.11, 0.06]), 0.01); // keep the face and neck clear
  // Her curtain bangs: a layer of hair lying on the forehead, parted in the middle in a soft
  // inverted V, sweeping out past the eyes to the cheekbones.
  if (o.bangs && o.long) {
    const fringe = new Inter(
      new Bumpy(skull, 0.0085, 0.0018, [170, 30, 170], 2.2, 1),
      new Fn((x, y, z) => {
        const ax = Math.abs(x);
        const top = 0.168 - 0.9 * ax - 3 * Math.max(0, ax - 0.04) ** 2 * 10; // the V opening
        const bottom = 0.05 + 0.6 * Math.max(0, 0.075 - ax); // ends at the cheekbones
        return Math.max(top - y, -(z - 0.015), ax < 0.012 ? 0.01 : -1, bottom - y > 0 && ax < 0.05 ? bottom - y : -1, y - 0.2);
      }),
      0.004,
    );
    hairF = new Union([hairF, fringe], 0.008);
  }
  // His swept hair: soft waves running front to back.
  if (o.swept) {
    const base = hairF, A = 0.0036;
    hairF = new Fn((x, y, z) => base.d(x, y, z) - A * Math.sin(x * 95 + z * 22 + Math.sin(z * 30) * 1.3), [base.lo[0] - A, base.lo[1] - A, base.lo[2] - A], [base.hi[0] + A, base.hi[1] + A, base.hi[2] + A]);
  }
  // Soft waves running down long hair (and his natural waves).
  if (o.long === "long" || o.wavy) {
    const base = hairF, A = o.wavy ? 0.004 : 0.0032, F = o.wavy ? 85 : 62;
    hairF = new Fn((x, y, z) => base.d(x, y, z) - A * Math.sin(y * F + Math.atan2(x, z) * 3), [base.lo[0] - A, base.lo[1] - A, base.lo[2] - A], [base.hi[0] + A, base.hi[1] + A, base.hi[2] + A]);
  }
  const hair = new Bumpy(hairF, 0, o.curly ? 0.0065 : o.wavy ? 0.0045 : o.swept ? 0.003 : o.long ? 0.0018 : 0.0022, o.curly ? [95, 95, 95] : o.wavy ? [70, 40, 70] : o.swept ? [120, 40, 35] : o.long ? [170, 16, 170] : [60, 22, 150], 1.7);
  // Beard: a short, full beard following the jaw, a moustache, sideburns.
  const beardMask = new Fn((x, y, z) => {
    // (Under a portrait the stubble keeps to the jaw and chin, where the art has it — no dark cheeks.)
    const line = o.portrait ? 0.05 - 0.38 * Math.max(z, 0) : o.stubble ? 0.094 - 0.46 * Math.max(z, 0) : 0.09 - 0.5 * Math.max(z, 0); // a clean, low cheek line
    const bottom = -0.046 + 0.42 * Math.max(0, 0.06 - z);
    return Math.max(y - line, -0.006 - z, bottom - y);
  });
  let beard: Field | null = null;
  if (o.beard) {
    // Full beard, or a close, even stubble that follows the jaw.
    // The full beard is thick and groomed: dense on the chin and jaw, a clean cheek line.
    beard = new Inter(new Bumpy(skull, o.stubble ? 0.0017 : 0.0036, o.stubble ? 0.0005 : 0.0009, [220, 220, 220], 5.3, 1), beardMask, 0.008);
    beard = new Sub(beard, e([0, o.portrait ? 0.018 : 0.031, 0.1], [0.025, 0.0145, 0.02]), 0.004);
    beard = new Union([beard, ...mirror((s) => k([s * 0.072, 0.11, 0.008], [s * 0.07, 0.07, 0.022], 0.0075, 0.009))], 0.006);
  }
  const brows = fem
    ? new Bumpy(new Union(mirror((s) => new Union([k([s * 0.014, 0.1165, 0.0985], [s * 0.037, 0.121, 0.0965], 0.0031, 0.0028), k([s * 0.037, 0.121, 0.0965], [s * 0.054, 0.1165, 0.0855], 0.0028, 0.0012)], 0.002)), 0.002), 0, 0.0005, [400, 400, 400], 0, 1)
    : // His: thick, straight, low over the eyes, with a slight lift at the arch.
      new Bumpy(new Union(mirror((s) => new Union([k([s * 0.016, 0.1205, 0.1005], [s * 0.038, 0.1225, 0.0975], 0.0054, 0.0048), k([s * 0.038, 0.1225, 0.0975], [s * 0.056, 0.1185, 0.086], 0.0048, 0.003)], 0.002)), 0.002), 0, 0.0009, [400, 400, 400], 0, 1);
  const parts: [Field, string][] = o.portrait ? [[skin, "skin"], [hair, "hair"], ...(beard ? [[beard, "beard"] as [Field, string]] : [])] : [[skin, "skin"], [hair, "hair"], [brows, "brow"], ...(beard ? [[beard, "beard"] as [Field, string]] : [])];
  const all = new Union(parts.map((p) => p[0]), 0.003);
  const S = polygonize(all, h, o.long || o.wavy ? { lo: [-0.11, -0.25, -0.2], hi: [0.11, 0.23, 0.14] } : { lo: [-0.1, -0.09, -0.13], hi: [0.1, 0.23, 0.14] });
  const n = S.pos.length / 3;
  const col = new Float32Array(n * 3), surf = new Float32Array(n * 3), fur = new Float32Array(n), furKind = new Uint8Array(n);
  const P = o.pal;
  const cheekR = mirror((s) => (fem ? e([s * 0.045, 0.082, 0.07], [0.012, 0.008, 0.01]) : e([s * 0.05, 0.058, 0.075], [0.03, 0.025, 0.03])));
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
      fur[v] = kind === "brow" ? (fem ? 0.004 : 0.0055) : o.curly ? 0.017 : o.wavy ? 0.015 : o.swept ? 0.016 : o.long ? 0.011 : 0.013;
      furKind[v] = 1;
      if (kind === "hair") {
        // A soft, natural hairline: short fine hairs at the edge growing into the full length,
        // and the scalp showing through a little there (no hard cut, no speckled halo).
        const t = sm(0, 0.016, -hairline.d(x, y, z));
        // (At the edge the strands are very short, so none hang over the skin as specks.)
        fur[v] *= 0.08 + 0.92 * t * t;
        const k = 0.45 + 0.55 * t, sk = P.skin.c;
        c = [sk[0] * 0.75 + (c[0] - sk[0] * 0.75) * k, sk[1] * 0.75 + (c[1] - sk[1] * 0.75) * k, sk[2] * 0.75 + (c[2] - sk[2] * 0.75) * k];
      }
    } else if (kind === "beard") {
      // Stubble: dark hair over skin, so it reads as a shadow along the jaw.
      // (Under a portrait: mostly skin with a light shadow, fading out towards its edge, so the
      // stubble beyond the art is a soft, even shade — not a dark, dirty band.)
      const bw = o.portrait ? 0.22 * sm(0, 0.006, -beardMask.d(x, y, z)) : o.stubble ? 0.58 : 1;
      c = [P.skin.c[0] * (1 - bw) + P.beard.c[0] * bw, P.skin.c[1] * (1 - bw) + P.beard.c[1] * bw, P.skin.c[2] * (1 - bw) + P.beard.c[2] * bw];
      s = P.beard.s;
      fur[v] = o.portrait ? 0.0025 * (0.3 + 0.7 * sm(0, 0.006, -beardMask.d(x, y, z))) : o.stubble ? 0.0035 : 0.0068;
      furKind[v] = 2;
    } else {
      const sk = P.skin.c;
      // Living skin: warmer cheeks, nose and ears, lips, a touch darker round the eyes and in creases.
      const lip = o.portrait ? 0 : Math.max(0, 1 - Math.max(0, lips.d(x, y, z)) / (fem ? 0.0034 : 0.0025));
      const blush = Math.max(...cheekR.map((f) => Math.max(0, 1 - Math.max(0, f.d(x, y, z)) / 0.02))) * 0.6 + Math.max(0, 1 - Math.max(0, nose.d(x, y, z) - 0.0) / 0.006) * 0.35 + (Math.abs(x) > 0.07 && y > 0.05 && y < 0.125 && z < 0.015 ? 0.35 : 0);
      const ao = Math.max(0, Math.min(1, (skull.d(x, y, z) + 0.004) / -0.006)) * 0.25;
      const eye = Math.max(...[-1, 1].map((q) => Math.max(0, 1 - Math.hypot(x - q * 0.036, (y - 0.1) * 1.3, z - 0.095) / 0.03))) * 0.06;
      c = fem ? [sk[0] * (1 + blush * 0.08), sk[1] * (1 - blush * 0.035), sk[2] * (1 - blush * 0.015)] : [sk[0] * (1 + blush * 0.1), sk[1] * (1 - blush * 0.04), sk[2] * (1 - blush * 0.03)];
      const dk = 1 - ao - eye;
      c = [c[0] * dk, c[1] * dk, c[2] * dk];
      c = [c[0] + (P.lips.c[0] - c[0]) * lip, c[1] + (P.lips.c[1] - c[1]) * lip, c[2] + (P.lips.c[2] - c[2]) * lip];
      s = lip > 0.5 ? P.lips.s : P.skin.s;
      // A beauty mark (hers, above the lip) or a small mole on his cheek.
      const mole = fem ? Math.hypot(x + 0.021, y - 0.061) : Math.hypot(x + 0.047, y - 0.066);
      if (z > 0.05 && mole < 0.0022 && !o.portrait && !fem) c = [0.12, 0.065, 0.045];
    }
    col.set(c, v * 3);
    surf.set(s, v * 3);
  }
  return { ...S, col, surf, fur, furKind };
}

/* ------------------------------------------------------------- expressions */

/**
 * Expression shapes for a sculpted head (head-local positions): per-vertex offsets for a
 * smile, a big grin (cheeks up, eyes narrowing), brows up, brows drawn down (a smoulder),
 * a one-sided smirk and a pout. Used as morph targets on the head and its hair/brow/beard shells.
 */
export function faceMorphs(pos: Float32Array, fem: boolean, portrait = false, fit?: string): Record<string, Float32Array> {
  const n = pos.length / 3;
  const shapes = ["smile", "grin", "browUp", "browDown", "smirk", "pout"] as const;
  const out: Record<string, Float32Array> = {};
  for (const k of shapes) out[k] = new Float32Array(n * 3);
  // (Her portrait face has the art's wider, lower mouth.)
  const corner = fem && fit === "aira" ? [0.03, 0.018, 0.088] : fem && portrait ? [0.027, 0.0277, 0.088] : fem ? [0.0136, 0.0415, 0.092] : portrait ? [0.023, 0.018, 0.096] : [0.0205, 0.0305, 0.104];
  const lipC = fem && fit === "aira" ? [0, 0.018, 0.095] : fem && portrait ? [0, 0.028, 0.094] : fem ? [0, 0.041, 0.09] : portrait ? [0, 0.018, 0.1] : [0, 0.033, 0.102];
  const g = (x: number, y: number, z: number, c: number[], s: number) => Math.exp(-((x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2) / (s * s));
  for (let v = 0; v < n; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    if (z < 0.02 || y < -0.04) continue;
    const sx = Math.sign(x) || 1, ax = Math.abs(x);
    const c = g(ax, y, z, corner, 0.013);
    const cheek = g(ax, y, z, [0.043, 0.072, 0.08], 0.02);
    const under = g(ax, y, z, [0.036, 0.086, 0.096], 0.008);
    const brow = g(ax, y, z, [0.035, 0.122, 0.097], 0.019);
    const inner = g(ax, y, z, [0.015, 0.119, 0.1], 0.012);
    const lips = g(x, y, z, lipC, 0.013);
    const set = (k: string, dx: number, dy: number, dz: number) => {
      const a = out[k];
      a[v * 3] += dx;
      a[v * 3 + 1] += dy;
      a[v * 3 + 2] += dz;
    };
    // Smile: corners up and back, the cheeks lift a little.
    set("smile", sx * c * 0.0016, c * 0.0036 + cheek * 0.0018, -c * 0.0014 + cheek * 0.0008);
    // Grin: a wide smile, full cheeks, the lower lids pushed up (the eyes smile too).
    set("grin", sx * c * 0.0028, c * 0.0055 + cheek * 0.0032 + under * 0.0018, -c * 0.002 + cheek * 0.0014);
    set("browUp", 0, brow * 0.0028 + inner * 0.001, 0);
    // Brows drawn down and together, a little heavier over the eyes.
    set("browDown", -sx * inner * 0.0012, -inner * 0.0026 - brow * 0.0008, inner * 0.0008);
    // Smirk: one corner (his left, our right) up.
    if (x > 0) set("smirk", c * 0.0014, c * 0.0042 + cheek * 0.0012, -c * 0.0012);
    // Pout: lips pushed forward and gathered in.
    set("pout", -x * lips * 0.18, 0, lips * 0.0032);
  }
  return out;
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
