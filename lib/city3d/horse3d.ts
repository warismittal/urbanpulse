/**
 * Horses you can ride.
 *
 * The body is sculpted as one smooth signed-distance field (barrel, chest, withers, croup and
 * hindquarters, a crested neck, a refined head with cheeks, muzzle, nostrils, eyes and ears, and
 * four legs with forearm, knee, cannon, fetlock, pastern and hoof) and skinned to a rig: body,
 * two neck bones, head, three tail bones and three bones per leg.
 *
 * Mane, forelock and tail are hundreds of tapered hair strands, skinned to the neck, head and
 * tail bones, that sway in the wind and stream back with speed. The coat has a fine directional
 * sheen; bays and chestnuts get dark points, a white blaze and the odd sock, greys get dapples.
 *
 * Gaits are real footfall patterns: a four-beat walk, a two-beat trot (diagonal pairs), a three-
 * beat canter and a four-beat gallop, with the head nodding, the back rocking and the tail
 * lifting as the pace rises. Horses graze, swish their tails, shift their weight — and rear.
 *
 * Tack: a quilted saddle pad with a fleece edge, a leather saddle (seat, pommel, cantle, flaps,
 * knee rolls), girth, stirrup leathers and steel stirrups, a bridle (crownpiece, browband,
 * noseband, cheek pieces, bit rings) and reins that run to the rider's hands. Leather has a
 * pebbled grain.
 */
import * as THREE from "three";
import { Cone, Ell, Fn, Union, polygonize, noise3, type Field, type V3 } from "./sculpt3d";
import { FOLIAGE_WIND, patchLeather } from "./shaders";

export type Coat = "bay" | "chestnut" | "black" | "grey" | "paint";
export type Gait = "stand" | "walk" | "trot" | "canter" | "gallop";

/* ------------------------------------------------------------------ rig */

/** Bones, their parents and bind positions (absolute, metres; +z forward, ground at y = 0). */
const BONES: [string, string | null, V3][] = [
  ["body", null, [0, 1.25, 0]],
  ["neck1", "body", [0, 1.42, 0.64]],
  ["neck2", "neck1", [0, 1.72, 0.9]],
  ["head", "neck2", [0, 1.98, 1.1]],
  ["tail1", "body", [0, 1.45, -1.0]],
  ["tail2", "tail1", [0, 1.22, -1.1]],
  ["tail3", "tail2", [0, 0.92, -1.14]],
  ...(["L", "R"] as const).flatMap((S) => {
    const x = S === "L" ? 0.17 : -0.17;
    return [
      ["fu" + S, "body", [x, 1.06, 0.6]],
      ["fk" + S, "fu" + S, [x, 0.62, 0.625]],
      ["ff" + S, "fk" + S, [x, 0.22, 0.64]],
      ["hu" + S, "body", [x, 1.16, -0.72]],
      ["hk" + S, "hu" + S, [x, 0.6, -0.86]],
      ["hf" + S, "hk" + S, [x, 0.22, -0.8]],
    ] as [string, string, V3][];
  }),
];
const BONE_INDEX: Record<string, number> = Object.fromEntries(BONES.map((b, i) => [b[0], i]));

type W = Record<string, number>;
/** Head points are authored small and scaled up about the poll (a horse's head is long). */
const POLL: V3 = [0, 2.0, 1.1];
const HS = 1.22;
const hp = (x: number, y: number, z: number): V3 => [POLL[0] + (x - POLL[0]) * HS, POLL[1] + (y - POLL[1]) * HS, POLL[2] + (z - POLL[2]) * HS];
/** Rotation (world → local) for an ellipsoid whose long axis leans forward by `a` from vertical. */
const tilt = (a: number) => [1, 0, 0, 0, Math.cos(a), Math.sin(a), 0, -Math.sin(a), Math.cos(a)];
interface Prim {
  f: Field;
  w: W;
  /** Region for the coat: 0 body, 1 lower leg, 2 hoof, 3 head, 4 muzzle. */
  reg: number;
}

/* --------------------------------------------------------------- sculpt */

interface HorseGeo {
  pos: Float32Array;
  nrm: Float32Array;
  idx: Uint32Array;
  skinIndex: Uint16Array;
  skinWeight: Float32Array;
  reg: Uint8Array;
}
let GEO: HorseGeo | null = null;

function sculptHorse(): HorseGeo {
  if (GEO) return GEO;
  const P: Prim[] = [];
  const E = (c: V3, r: V3, w: W, reg = 0, rot: number[] | null = null) => P.push({ f: new Ell(c, r, rot), w, reg });
  const K = (a: V3, b: V3, r1: number, r2: number, w: W, reg = 0) => P.push({ f: new Cone(a, b, r1, r2), w, reg });
  const B = { body: 1 };
  // Trunk.
  E([0, 1.26, 0.02], [0.28, 0.33, 0.68], B);
  E([0, 1.12, 0.12], [0.25, 0.2, 0.46], B); // belly, tucking up towards the stifles
  E([0, 1.2, 0.56], [0.27, 0.33, 0.28], B); // chest
  E([0, 1.07, 0.75], [0.19, 0.2, 0.14], { body: 0.7, fuL: 0.15, fuR: 0.15 }); // breast
  E([0, 1.53, 0.42], [0.12, 0.13, 0.32], B); // withers
  E([0, 1.47, -0.12], [0.2, 0.1, 0.5], B); // back
  E([0, 1.38, -0.6], [0.3, 0.28, 0.36], B); // croup
  E([0, 1.5, -0.72], [0.21, 0.12, 0.26], B);
  for (const s of [-1, 1]) {
    const S = s > 0 ? "L" : "R";
    E([s * 0.15, 1.27, -0.78], [0.16, 0.27, 0.24], { body: 0.6, ["hu" + S]: 0.4 }); // hindquarters
    E([s * 0.16, 1.24, 0.5], [0.13, 0.3, 0.2], { body: 0.55, ["fu" + S]: 0.45 }); // shoulder
    E([s * 0.2, 1.22, -0.25], [0.11, 0.24, 0.35], B); // flank
  }
  // Legs.
  for (const s of [-1, 1]) {
    const S = s > 0 ? "L" : "R", x = s * 0.17;
    E([x, 0.98, 0.58], [0.1, 0.15, 0.12], { ["fu" + S]: 0.7, body: 0.3 }); // elbow / forearm top
    K([x, 1.02, 0.6], [x, 0.64, 0.622], 0.085, 0.052, { ["fu" + S]: 1 });
    E([x, 0.62, 0.628], [0.052, 0.058, 0.058], { ["fu" + S]: 0.5, ["fk" + S]: 0.5 }, 1); // knee
    K([x, 0.6, 0.628], [x, 0.24, 0.635], 0.043, 0.04, { ["fk" + S]: 1 }, 1); // cannon
    K([x, 0.58, 0.6], [x, 0.26, 0.6], 0.022, 0.02, { ["fk" + S]: 1 }, 1); // tendon
    E([x, 0.215, 0.638], [0.05, 0.054, 0.058], { ["fk" + S]: 0.5, ["ff" + S]: 0.5 }, 1); // fetlock
    K([x, 0.2, 0.645], [x, 0.085, 0.69], 0.04, 0.046, { ["ff" + S]: 1 }, 1); // pastern
    K([x, 0.09, 0.69], [x, 0.0, 0.715], 0.056, 0.07, { ["ff" + S]: 1 }, 2); // hoof
    // Hind.
    E([x * 1.02, 1.12, -0.74], [0.15, 0.25, 0.2], { ["hu" + S]: 0.8, body: 0.2 }); // thigh
    K([x, 1.0, -0.73], [x, 0.62, -0.86], 0.1, 0.058, { ["hu" + S]: 1 }); // gaskin
    E([x, 0.6, -0.862], [0.052, 0.068, 0.072], { ["hu" + S]: 0.5, ["hk" + S]: 0.5 }, 1); // hock
    E([x, 0.64, -0.93], [0.03, 0.042, 0.04], { ["hk" + S]: 1 }, 1); // point of hock
    K([x, 0.58, -0.855], [x, 0.24, -0.81], 0.046, 0.041, { ["hk" + S]: 1 }, 1);
    E([x, 0.215, -0.8], [0.05, 0.054, 0.058], { ["hk" + S]: 0.5, ["hf" + S]: 0.5 }, 1);
    K([x, 0.2, -0.795], [x, 0.085, -0.755], 0.04, 0.046, { ["hf" + S]: 1 }, 1);
    K([x, 0.09, -0.755], [x, 0.0, -0.735], 0.055, 0.068, { ["hf" + S]: 1 }, 2);
  }
  // Neck: a muscular base, an arched crest, the throat.
  // Neck: deep and flat-sided (taller than it is wide), an arched crest on top.
  E([0, 1.46, 0.72], [0.15, 0.3, 0.25], { body: 0.35, neck1: 0.65 }, 0, tilt(0.7));
  E([0, 1.74, 0.94], [0.11, 0.23, 0.17], { neck1: 0.4, neck2: 0.6 }, 0, tilt(0.55));
  K([0, 1.56, 0.6], [0, 1.95, 0.99], 0.1, 0.06, { neck1: 0.5, neck2: 0.5 }); // crest
  K([0, 1.42, 0.92], [0, 1.78, 1.08], 0.085, 0.07, { neck2: 1 }); // throat
  E(hp(0, 1.88, 1.07), [0.1, 0.13, 0.12], { neck2: 0.4, head: 0.6 }, 3);
  // Head: broad forehead and cheeks, a straight face tapering to a soft muzzle.
  const k = HS;
  E(hp(0, 1.98, 1.16), [0.1 * k, 0.11 * k, 0.14 * k], { head: 1 }, 3);
  for (const s of [-1, 1]) {
    E(hp(s * 0.066, 1.86, 1.16), [0.058 * k, 0.105 * k, 0.115 * k], { head: 1 }, 3); // round cheeks (jowls)
    E(hp(s * 0.086, 1.96, 1.21), [0.028 * k, 0.024 * k, 0.034 * k], { head: 1 }, 3); // brow over the eye
    K(hp(s * 0.052, 2.06, 1.09), hp(s * 0.07, 2.22, 1.07), 0.03 * k, 0.006, { head: 1 }, 3); // ears
  }
  K(hp(0, 1.95, 1.23), hp(0, 1.66, 1.41), 0.082 * k, 0.066 * k, { head: 1 }, 3); // face
  E(hp(0, 1.62, 1.43), [0.074 * k, 0.08 * k, 0.084 * k], { head: 1 }, 4); // muzzle
  E(hp(0, 1.565, 1.42), [0.058 * k, 0.03 * k, 0.06 * k], { head: 1 }, 4); // lips
  E(hp(0, 1.575, 1.37), [0.04 * k, 0.03 * k, 0.04 * k], { head: 1 }, 4); // chin
  // Tail dock.
  K([0, 1.47, -0.94], [0, 1.32, -1.06], 0.07, 0.05, { body: 0.3, tail1: 0.7 });

  // Hollows: nostrils, the groove between the hindquarters' muscles.
  const nostrils = [new Ell(hp(0.036, 1.62, 1.5), [0.017, 0.026, 0.024]), new Ell(hp(-0.036, 1.62, 1.5), [0.017, 0.026, 0.024])];
  const legs = P.filter((p) => p.reg === 1 || p.reg === 2);
  const rest = P.filter((p) => p.reg !== 1 && p.reg !== 2);
  const body = new Union(rest.map((p) => p.f), 0.06);
  const legU = new Union(legs.map((p) => p.f), 0.025);
  const all = new Union([body, legU], 0.04);
  const field = new Fn(
    (x, y, z) => {
      let d = all.d(x, y, z);
      for (const n of nostrils) d = Math.max(d, -n.d(x, y, z) - 0.002);
      // Muscle definition: a soft ripple over the shoulder, forearm and hindquarter.
      d += (noise3(x * 6, y * 6, z * 6) - 0.5) * 0.004;
      return Math.max(d, -y); // flat-bottomed hooves
    },
    all.lo,
    all.hi,
  );
  const S = polygonize(field, 0.019, { lo: [-0.46, -0.02, -1.25], hi: [0.46, 2.4, 1.72] });
  const n = S.pos.length / 3;
  const skinIndex = new Uint16Array(n * 4), skinWeight = new Float32Array(n * 4), reg = new Uint8Array(n);
  const acc = new Float32Array(BONES.length);
  const ds = new Float32Array(P.length);
  for (let v = 0; v < n; v++) {
    const x = S.pos[v * 3], y = S.pos[v * 3 + 1], z = S.pos[v * 3 + 2];
    let dmin = Infinity, best = 0;
    for (let i = 0; i < P.length; i++) {
      const d = P[i].f.d(x, y, z);
      ds[i] = d;
      if (d < dmin) ((dmin = d), (best = i));
    }
    acc.fill(0);
    for (let i = 0; i < P.length; i++) {
      if (ds[i] > dmin + 0.07) continue;
      const k = Math.exp(-(ds[i] - dmin) / 0.022);
      for (const b in P[i].w) acc[BONE_INDEX[b]] += P[i].w[b] * k;
    }
    const top = Array.from(acc, (w, i) => [w, i]).sort((a, b) => b[0] - a[0]).slice(0, 4);
    const sum = top.reduce((s, t) => s + t[0], 0) || 1;
    for (let k = 0; k < 4; k++) {
      skinIndex[v * 4 + k] = top[k][1];
      skinWeight[v * 4 + k] = top[k][0] / sum;
    }
    reg[v] = P[best].reg;
    if (y < 0.1 && P[best].reg === 1) reg[v] = 2;
  }
  GEO = { pos: S.pos, nrm: S.nrm, idx: S.idx, skinIndex, skinWeight, reg };
  return GEO;
}

/* ------------------------------------------------------------------ coat */

const COATS: Record<Coat, { body: string; dark: string; points: string; muzzle: string; hoof: string; mane: string; blaze: boolean; socks: boolean; dapple: boolean; long?: boolean; mane2?: string; paint?: boolean }> = {
  bay: { body: "#7a3d1c", dark: "#4a230f", points: "#16100d", muzzle: "#2a1a14", hoof: "#2b2622", mane: "#120c09", blaze: true, socks: false, dapple: false },
  // A deep red chestnut with a star, and a long, thick, wavy mane and tail (an Andalusian look).
  chestnut: { body: "#8a3417", dark: "#5c2010", points: "#6a2a14", muzzle: "#3f2015", hoof: "#4a3a30", mane: "#7a3318", blaze: true, socks: false, dapple: false, long: true },
  black: { body: "#17130f", dark: "#0b0908", points: "#0e0b09", muzzle: "#1c1714", hoof: "#262220", mane: "#0a0807", blaze: false, socks: false, dapple: false },
  grey: { body: "#d8d2c8", dark: "#9c968c", points: "#3a3836", muzzle: "#4a4744", hoof: "#3a3532", mane: "#141210", blaze: false, socks: false, dapple: true, long: true },
  // Tobiano paint: chestnut-brown and white patches, a white face, two-tone mane (black and flaxen).
  paint: { body: "#8e4a20", dark: "#6a3416", points: "#f0ece4", muzzle: "#3a2a22", hoof: "#7a6a5a", mane: "#141010", mane2: "#e6dcc0", blaze: true, socks: true, dapple: false, paint: true },
};

function coatColors(g: HorseGeo, coat: Coat) {
  const C = COATS[coat];
  const col = new Float32Array(g.pos.length);
  const c = new THREE.Color(), body = new THREE.Color(C.body), dark = new THREE.Color(C.dark), pts = new THREE.Color(C.points);
  const muz = new THREE.Color(C.muzzle), hoof = new THREE.Color(C.hoof), white = new THREE.Color("#f2efe8");
  for (let v = 0; v < g.reg.length; v++) {
    const x = g.pos[v * 3], y = g.pos[v * 3 + 1], z = g.pos[v * 3 + 2];
    const r = g.reg[v];
    // Darker along the top line, lighter on the belly; soft mottling.
    const top = THREE.MathUtils.clamp((y - 1.1) / 0.5, 0, 1);
    c.copy(body).lerp(dark, top * 0.45);
    c.multiplyScalar(0.92 + noise3(x * 6, y * 6, z * 6) * 0.16);
    if (C.dapple) {
      const d = noise3(x * 14 + 3, y * 14, z * 14);
      if (d > 0.62 && y > 0.8) c.lerp(white, 0.55);
      if (y < 0.8) c.lerp(pts, THREE.MathUtils.clamp((0.8 - y) / 0.4, 0, 1) * 0.8);
    }
    if (C.paint) {
      // Big, soft-edged white patches over the shoulders, belly and legs; the topline stays coloured.
      // Tobiano: white rising from the legs and belly, a band over the back behind the withers,
      // a white splash on the neck; the head (bar the face) and flanks stay coloured.
      const band = Math.exp(-(((z + 0.15) / 0.22) ** 2)) * 0.45 + Math.exp(-(((z - 0.62) / 0.12) ** 2) - (((y - 1.55) / 0.18) ** 2)) * 0.4;
      const n = noise3(x * 2.2 + 11, y * 2.0, z * 2.4) * 0.8 + (0.95 - y) * 0.55 + band - (z > 1.0 ? 1 : 0);
      if (n > 0.5) c.lerp(white, THREE.MathUtils.clamp((n - 0.5) / 0.05, 0, 1));
    }
    if (r === 1) {
      // Points: dark legs below the knee and hock, fading in.
      c.lerp(pts, THREE.MathUtils.clamp((0.68 - y) / 0.12, 0, 1));
      if (C.socks && z < 0 && y < 0.3) c.copy(white);
    }
    if (r === 2) c.copy(hoof).multiplyScalar(0.85 + noise3(x * 40, y * 40, z * 40) * 0.3);
    // Head features are authored before scaling: map back.
    const hy = POLL[1] + (y - POLL[1]) / HS, hz = POLL[2] + (z - POLL[2]) / HS, hx = x / HS;
    if (r === 4 || (r === 3 && hz > 1.36)) c.lerp(muz, r === 4 ? 0.85 : 0.4);
    if ((r === 3 || r === 4) && C.blaze) {
      // A white blaze from the forehead down the face.
      const t = THREE.MathUtils.clamp((2.02 - hy) / 0.42, 0, 1);
      const w = C.paint ? 0.045 + 0.03 * Math.sin(t * Math.PI) : C.long ? (t < 0.25 ? 0.022 : 0) : 0.018 + 0.012 * Math.sin(t * Math.PI);
      if (Math.abs(hx) < w && hz > 1.18 && t < 0.95) c.copy(white);
    }
    col[v * 3] = c.r;
    col[v * 3 + 1] = c.g;
    col[v * 3 + 2] = c.b;
  }
  return col;
}

/* ----------------------------------------------------------- hair strands */

/** Tapered ribbons hanging from root points, skinned to `bones` (by root), with a 0→1 strand coordinate. */
function strands(
  roots: { p: V3; dir: V3; len: number; w: W; c?: THREE.Color }[],
  color: THREE.Color,
  width = 0.012,
  wave = 0.008,
) {
  const P: number[] = [], N: number[] = [], C: number[] = [], A: number[] = [], SI: number[] = [], SW: number[] = [], I: number[] = [];
  const SEG = wave > 0.01 ? 10 : 6;
  let base = 0;
  let k = 1;
  const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647);
  for (const r of roots) {
    const shade = 0.75 + rnd() * 0.5;
    const top = Object.entries(r.w).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = top.reduce((s, t) => s + t[1], 0);
    // Side vector for the ribbon's width.
    const side: V3 = [r.dir[2] || 0.3, 0, -(r.dir[0] || 0)];
    const sl = Math.hypot(side[0], side[1], side[2]) || 1;
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG;
      // Hair falls: the direction bends towards gravity along the strand.
      const g = t * t * 0.9;
      const dx = r.dir[0] * (1 - g * 0.6), dy = r.dir[1] - g, dz = r.dir[2] * (1 - g * 0.4) - t * 0.08;
      const L = r.len * t;
      // Waves: an S along the strand, with its own phase, growing towards the tip.
      const ph = r.p[2] * 20 + r.p[1] * 13;
      const cx = r.p[0] + dx * L + Math.sin(t * 9 + ph) * wave * t, cy = r.p[1] + dy * L, cz = r.p[2] + dz * L + Math.cos(t * 7 + ph) * wave * 0.6 * t;
      const hw = width * (1 - t * 0.8);
      for (const s of [-1, 1]) {
        P.push(cx + (side[0] / sl) * hw * s, cy, cz + (side[2] / sl) * hw * s);
        N.push(r.dir[0], 0.3, r.dir[2]);
        const cc = r.c ?? color, lift = 1 - t * 0.15 + (wave > 0.01 ? Math.max(0, Math.sin(t * 9 + ph)) * 0.25 : 0);
        C.push(cc.r * shade * lift, cc.g * shade * lift, cc.b * shade * lift);
        A.push(t);
        for (let q = 0; q < 4; q++) {
          SI.push(top[q] ? BONE_INDEX[top[q][0]] : 0);
          SW.push(top[q] ? top[q][1] / sum : 0);
        }
      }
    }
    for (let i = 0; i < SEG; i++) {
      const a = base + i * 2;
      I.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
    base += (SEG + 1) * 2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute("aStr", new THREE.Float32BufferAttribute(A, 1));
  g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(SI, 4));
  g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(SW, 4));
  g.setIndex(I);
  return g;
}

/* ------------------------------------------------------------------- tack */

function curvedPlate(R: number, th0: number, th1: number, z0: number, z1: number, cy: number, thick: number, color: string, segU = 18, segV = 10) {
  // A plate bent round the barrel (axis along z at height cy), with thickness.
  const g = new THREE.BufferGeometry();
  const P: number[] = [], I: number[] = [], UV: number[] = [];
  for (const layer of [0, 1]) {
    const r = R + layer * thick;
    for (let j = 0; j <= segV; j++)
      for (let i = 0; i <= segU; i++) {
        const th = th0 + ((th1 - th0) * i) / segU, z = z0 + ((z1 - z0) * j) / segV;
        P.push(Math.sin(th) * r, cy + Math.cos(th) * r, z);
        UV.push(i / segU, j / segV);
      }
  }
  const row = segU + 1, layerN = row * (segV + 1);
  for (let j = 0; j < segV; j++)
    for (let i = 0; i < segU; i++) {
      const a = j * row + i;
      I.push(a, a + row, a + 1, a + 1, a + row, a + row + 1); // inner
      const b = a + layerN;
      I.push(b, b + 1, b + row, b + 1, b + row + 1, b + row); // outer
    }
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  const c = new THREE.Color(color);
  const col = new Float32Array(P.length);
  for (let i = 0; i < P.length / 3; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

function quiltTexture(base: string, line: string) {
  if (typeof document === "undefined") return null;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  const g = cv.getContext("2d")!;
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = line;
  g.lineWidth = 3;
  for (let i = -256; i < 512; i += 48) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + 256, 256);
    g.stroke();
    g.beginPath();
    g.moveTo(i + 256, 0);
    g.lineTo(i, 256);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ------------------------------------------------------------------ horse */

const TACK_MATS: { leather?: THREE.MeshStandardMaterial; steel?: THREE.MeshStandardMaterial } = {};

export class Horse {
  root = new THREE.Group();
  bones: Record<string, THREE.Bone> = {};
  /** Where a rider's hips sit (child of the body bone). */
  seat = new THREE.Object3D();
  gait: Gait = "stand";
  speed = 0;
  name: string;
  coat: Coat;
  /** Ridden horses are driven by the rider; others look after themselves. */
  ridden = false;
  private phase = 0;
  private t = Math.random() * 100;
  private turn = 0;
  private graze = 0;
  private rearT = -1;
  /** Jumping: time into the jump (-1 when not), how long it takes, and how high it goes. */
  private jumpT = -1;
  private jumpDur = 1;
  private jumpH = 1;
  /** Footfalls for sound: called as each hoof lands (front or hind, and how hard). */
  onStep: ((front: boolean, hard: number) => void) | null = null;
  /** Once per stride at the canter and gallop (when a horse breathes out). */
  onStride: (() => void) | null = null;
  /** Called as the horse lands after a jump. */
  onLand: (() => void) | null = null;
  private lastU: Record<string, number> = { LF: 0, RF: 0, LH: 0, RH: 0 };
  private lastPhase = 0;
  private hairU = { value: new THREE.Vector4() };
  private reins: THREE.InstancedMesh | null = null;
  private bit: THREE.Object3D[] = [];
  /** World-space points the reins run to (the rider's hands); null when riderless. */
  hands: THREE.Vector3 | null = null;

  constructor(coat: Coat = "bay", name = "Toofan", tack = true) {
    this.coat = coat;
    this.name = name;
    this.root.name = "horse";
    const g = sculptHorse();
    // Rig.
    const list: THREE.Bone[] = [];
    for (const [n, parent, p] of BONES) {
      const b = new THREE.Bone();
      b.name = n;
      const pp = parent ? BONES[BONE_INDEX[parent]][2] : [0, 0, 0];
      b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]);
      (parent ? this.bones[parent] : this.root).add(b);
      this.bones[n] = b;
      list.push(b);
    }
    this.root.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(list);
    // Body.
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(g.pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(g.nrm, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(coatColors(g, coat), 3));
    geo.setAttribute("skinIndex", new THREE.BufferAttribute(g.skinIndex, 4));
    geo.setAttribute("skinWeight", new THREE.BufferAttribute(g.skinWeight, 4));
    geo.setIndex(new THREE.BufferAttribute(g.idx, 1));
    geo.computeBoundingSphere();
    const coatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0 });
    coatMat.onBeforeCompile = (sh) => {
      // A short, glossy coat: fine streaks along the hair direction (front to back) break up
      // the highlight, so it shimmers like a groomed horse.
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vHz;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvHz = position;");
      sh.fragmentShader = sh.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
varying vec3 vHz;
float hzH(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }`,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>
  float streak = hzH(floor(vec3(vHz.x * 900.0, vHz.y * 900.0, vHz.z * 60.0)));
  roughnessFactor = clamp(roughnessFactor + (streak - 0.5) * 0.35, 0.2, 0.9);
  diffuseColor.rgb *= 0.96 + streak * 0.08;`,
        );
    };
    coatMat.customProgramCacheKey = () => "urbanpulse-horse-coat";
    const body = new THREE.SkinnedMesh(geo, coatMat);
    body.castShadow = true;
    body.receiveShadow = true;
    body.frustumCulled = false;
    body.bind(skeleton);
    this.root.add(body);
    // Eyes: dark, glossy, with a highlight.
    const eyeMat = new THREE.MeshStandardMaterial({ color: "#140c08", roughness: 0.05, metalness: 0.1 });
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.024, 14, 10), eyeMat);
      e.scale.set(0.7, 0.85, 1.1);
      const ep = hp(s * 0.093, 1.935, 1.235);
      e.position.set(ep[0], ep[1] - 1.98, ep[2] - 1.1);
      e.rotation.y = s * 0.6;
      this.bones.head.add(e);
    }
    // Hair: mane along the crest, forelock, tail.
    const hairCol = new THREE.Color(COATS[coat].mane);
    const C = COATS[coat];
    const long = !!C.long;
    const flax = C.mane2 ? new THREE.Color(C.mane2) : null;
    const roots: { p: V3; dir: V3; len: number; w: W; c?: THREE.Color }[] = [];
    let k = 7;
    const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < (long ? 460 : 230); i++) {
      const t = rnd();
      // Crest line from the withers to the poll. A long mane falls both sides, mostly the off side.
      const p: V3 = [(rnd() - 0.5) * 0.05, 1.6 + t * 0.42 + 0.06, 0.5 + t * 0.58];
      const w: W = t < 0.4 ? { neck1: 1 - t, body: t * 0.3 + 0.1 } : t < 0.85 ? { neck1: 1 - t, neck2: t } : { neck2: 0.5, head: 0.5 };
      const side = long && rnd() < 0.3 ? -1 : 1;
      roots.push({
        p,
        dir: [side * (long ? 0.42 : 0.55), long ? -0.5 : -0.35, -0.15],
        len: long ? 0.45 + rnd() * 0.32 + (1 - t) * 0.12 : 0.2 + rnd() * 0.18 + (1 - t) * 0.06,
        w,
        c: flax && t < 0.55 && rnd() < 0.85 ? flax : undefined,
      });
    }
    for (let i = 0; i < (long ? 70 : 40); i++) roots.push({ p: hp((rnd() - 0.5) * 0.06, 2.08, 1.12 + rnd() * 0.03), dir: [(rnd() - 0.5) * 0.3, -0.5, 0.6], len: long ? 0.22 + rnd() * 0.14 : 0.14 + rnd() * 0.08, w: { head: 1 } });
    const mane = new THREE.SkinnedMesh(strands(roots, hairCol, long ? 0.012 : 0.011, long ? 0.03 : 0.008), this.hairMaterial(false));
    mane.frustumCulled = false;
    mane.castShadow = true;
    mane.bind(skeleton);
    this.root.add(mane);
    const tr: { p: V3; dir: V3; len: number; w: W; c?: THREE.Color }[] = [];
    for (let i = 0; i < (long ? 380 : 260); i++) {
      const a = rnd() * Math.PI * 2, r = rnd() * 0.045;
      const t = rnd();
      tr.push({ p: [Math.cos(a) * r, 1.42 - t * 0.12, -1.0 - t * 0.06 + Math.sin(a) * r * 0.5], dir: [Math.cos(a) * 0.14, -0.55, -0.35], len: long ? 0.85 + rnd() * 0.35 : 0.55 + rnd() * 0.3, w: { tail1: 0.5 - t * 0.3, tail2: 0.4, tail3: 0.1 + t * 0.3 }, c: flax && rnd() < 0.2 ? flax : undefined });
    }
    const tail = new THREE.SkinnedMesh(strands(tr, hairCol, 0.014, long ? 0.035 : 0.008), this.hairMaterial(true));
    tail.frustumCulled = false;
    tail.castShadow = true;
    tail.bind(skeleton);
    this.root.add(tail);
    // Rider's seat on the saddle.
    this.seat.position.set(0, 0.43, -0.02);
    this.bones.body.add(this.seat);
    if (tack) this.addTack();
  }

  private hairMaterial(tail: boolean) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: THREE.DoubleSide });
    const U = this.hairU;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uHair = U;
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float aStr;\nuniform vec4 uHair;")
        .replace(
          "#include <skinning_vertex>",
          `#include <skinning_vertex>
  {
    // uHair: x time, y speed (m/s), z wind gust.
    float s2 = aStr * aStr;
    float wv = sin(uHair.x * 2.1 + transformed.y * 7.0 + transformed.z * 5.0) * (0.012 + uHair.z * 0.02);
    transformed.x += wv * s2 * ${tail ? "1.6" : "1.0"};
    transformed.z -= min(uHair.y, 14.0) * ${tail ? "0.02" : "0.012"} * s2;
    transformed.y += min(uHair.y, 14.0) * ${tail ? "0.006" : "0.004"} * s2 + sin(uHair.x * 9.0 + transformed.z * 12.0) * min(uHair.y, 14.0) * 0.0018 * s2;
  }`,
        );
    };
    m.customProgramCacheKey = () => `urbanpulse-horsehair-${tail ? "t" : "m"}`;
    return m;
  }

  private addTack() {
    if (!TACK_MATS.leather) {
      TACK_MATS.leather = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0 });
      patchLeather(TACK_MATS.leather);
      TACK_MATS.steel = new THREE.MeshStandardMaterial({ color: "#d9dce0", roughness: 0.18, metalness: 1 });
      TACK_MATS.steel.userData.noWeather = true;
    }
    const L = TACK_MATS.leather, S = TACK_MATS.steel!;
    const body = this.bones.body; // at (0, 1.25, 0)
    const cy = 1.24 - 1.25;
    // Saddle pad: navy, quilted, with a cream fleece edge.
    const padMat = new THREE.MeshStandardMaterial({ color: "#ffffff", map: quiltTexture("#1d2a4a", "#141d36"), roughness: 0.85 });
    const pad = new THREE.Mesh(curvedPlate(0.355, -1.05, 1.05, -0.32, 0.36, cy, 0.012, "#ffffff"), padMat);
    pad.castShadow = true;
    body.add(pad);
    const fleece = new THREE.Mesh(curvedPlate(0.362, -0.55, 0.55, 0.32, 0.4, cy, 0.03, "#efe3c2"), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    body.add(fleece);
    // Saddle: seat, flaps, knee rolls, pommel, cantle.
    const parts: THREE.BufferGeometry[] = [];
    parts.push(curvedPlate(0.37, -0.42, 0.42, -0.22, 0.26, cy, 0.03, "#1b1512"));
    for (const s of [-1, 1]) {
      parts.push(curvedPlate(0.375, s > 0 ? 0.42 : -1.0, s > 0 ? 1.0 : -0.42, -0.06, 0.3, cy, 0.012, "#16110e")); // flaps
      const roll = new THREE.CapsuleGeometry(0.035, 0.22, 4, 8);
      roll.rotateX(0.35);
      roll.translate(s * 0.31, cy + 0.2, 0.26);
      const c = new THREE.Color("#120d0b");
      roll.setAttribute("color", new THREE.BufferAttribute(new Float32Array(roll.getAttribute("position").count * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3));
      parts.push(roll);
    }
    const cant = new THREE.TorusGeometry(0.15, 0.03, 8, 16, Math.PI);
    cant.rotateX(-0.2);
    cant.translate(0, cy + 0.38, -0.22);
    const pom = new THREE.TorusGeometry(0.12, 0.028, 8, 16, Math.PI);
    pom.rotateX(0.3);
    pom.translate(0, cy + 0.4, 0.27);
    for (const gg of [cant, pom]) {
      const c = new THREE.Color("#1b1512");
      gg.setAttribute("color", new THREE.BufferAttribute(new Float32Array(gg.getAttribute("position").count * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3));
      gg.deleteAttribute("uv");
      parts.push(gg);
    }
    for (const p of parts) if (p.getAttribute("uv")) p.deleteAttribute("uv");
    const saddle = new THREE.Mesh(mergeGeoms(parts), L);
    saddle.castShadow = true;
    body.add(saddle);
    // Girth round the barrel, stirrup leathers and stirrups.
    const girthPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const a = -1.15 + (i / 24) * 2.3 + Math.PI;
      girthPts.push(new THREE.Vector3(Math.sin(a) * 0.31, cy + Math.cos(a) * 0.36, 0.3));
    }
    const girth = new THREE.Mesh(colored(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(girthPts), 24, 0.025, 6), "#1a1411"), L);
    body.add(girth);
    for (const s of [-1, 1]) {
      const strap = new THREE.Mesh(colored(new THREE.BoxGeometry(0.03, 0.55, 0.008), "#1a1411"), L);
      strap.position.set(s * 0.395, cy + 0.05, 0.12);
      strap.rotation.z = s * 0.1;
      body.add(strap);
      const st = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.009, 6, 16), S);
      st.position.set(s * 0.42, cy - 0.27, 0.12);
      st.rotation.y = Math.PI / 2;
      body.add(st);
      const tread = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.012, 0.11), S);
      tread.position.set(s * 0.42, cy - 0.32, 0.12);
      body.add(tread);
    }
    // Bridle on the head bone (head bone at (0, 1.98, 1.1)).
    const head = this.bones.head;
    const H = (x: number, y: number, z: number) => {
      const q = hp(x, y, z);
      return new THREE.Vector3(q[0], q[1] - 1.98, q[2] - 1.1);
    };
    const ring = (pts: THREE.Vector3[], r = 0.012, closed = false) => {
      const m = new THREE.Mesh(colored(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), pts.length * 4, r, 5, closed), "#2a1810"), L);
      head.add(m);
    };
    const loop = (cx: number, cyy: number, cz: number, rx: number, ry: number, tilt: number) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const x = Math.cos(a) * rx, y = Math.sin(a) * ry;
        pts.push(H(cx + x, cyy + y * Math.cos(tilt), cz + y * Math.sin(tilt)));
      }
      return pts;
    };
    ring(loop(0, 1.72, 1.36, 0.09, 0.075, 1.1), 0.013, true); // noseband
    ring([H(-0.1, 2.0, 1.14), H(-0.05, 2.05, 1.2), H(0, 2.06, 1.22), H(0.05, 2.05, 1.2), H(0.1, 2.0, 1.14)]); // browband
    ring([H(-0.09, 1.97, 1.07), H(-0.06, 2.1, 1.04), H(0, 2.13, 1.03), H(0.06, 2.1, 1.04), H(0.09, 1.97, 1.07)]); // crownpiece
    for (const s of [-1, 1]) {
      ring([H(s * 0.095, 1.98, 1.1), H(s * 0.1, 1.82, 1.2), H(s * 0.085, 1.66, 1.34)]); // cheek piece
      const bit = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 6, 16), S);
      bit.position.copy(H(s * 0.075, 1.6, 1.38));
      bit.rotation.y = Math.PI / 2;
      head.add(bit);
      this.bit.push(bit);
    }
    ring([H(-0.09, 1.95, 1.06), H(0, 1.82, 1.03), H(0.09, 1.95, 1.06)], 0.009); // throatlatch
    // Reins: a chain of short leather links, laid out each frame.
    this.reins = new THREE.InstancedMesh(colored(new THREE.BoxGeometry(0.018, 0.006, 1), "#2a1810"), L, 28);
    this.reins.frustumCulled = false;
    this.reins.castShadow = true;
    this.root.add(this.reins);
  }

  /** Command the horse: target speed (m/s), turn rate; rear on request. */
  update(dt: number, cmd: { speed: number; turn?: number; rear?: boolean; graze?: boolean; jump?: boolean }) {
    dt = Math.min(dt, 0.05);
    this.t += dt;
    this.speed += (cmd.speed - this.speed) * Math.min(1, dt * (cmd.speed > this.speed ? 1.6 : 2.4));
    this.turn += ((cmd.turn ?? 0) - this.turn) * Math.min(1, dt * 4);
    const v = Math.abs(this.speed);
    this.gait = v < 0.15 ? "stand" : v < 2.6 ? "walk" : v < 5.2 ? "trot" : v < 9.5 ? "canter" : "gallop";
    if (cmd.rear && this.rearT < 0 && this.jumpT < 0 && v < 3) this.rearT = 0;
    if (cmd.jump && this.jumpT < 0 && this.rearT < 0 && v > 2.2) {
      // Faster horses jump longer and a little higher; a trot pops over, a gallop flies.
      this.jumpT = 0;
      this.jumpDur = THREE.MathUtils.clamp(1.15 - v * 0.02, 0.85, 1.1);
      this.jumpH = THREE.MathUtils.clamp(0.55 + v * 0.065, 0.7, 1.4);
    }
    this.graze += ((cmd.graze && v < 0.2 && this.rearT < 0 ? 1 : 0) - this.graze) * Math.min(1, dt * 1.2);
    // Strides per second for the pace.
    const freq = this.gait === "walk" ? 0.55 + v * 0.18 : this.gait === "trot" ? 1.25 + v * 0.06 : this.gait === "canter" ? 1.45 + v * 0.04 : this.gait === "gallop" ? 1.9 + v * 0.025 : 0;
    this.phase = (this.phase + freq * dt * Math.sign(this.speed || 1)) % 1;
    if (this.phase < this.lastPhase - 0.5 && (this.gait === "canter" || this.gait === "gallop") && this.jumpT < 0) this.onStride?.();
    this.lastPhase = this.phase;
    if (this.jumpT >= 0) {
      const was = this.jumpT / this.jumpDur;
      this.jumpT += dt;
      const now = this.jumpT / this.jumpDur;
      if (was < 0.78 && now >= 0.78) this.onLand?.();
      if (this.jumpT >= this.jumpDur) this.jumpT = -1;
    }
    this.pose(dt);
    this.hairU.value.set(this.t, v, FOLIAGE_WIND.uGust.value, 0);
    this.layReins();
  }

  private pose(dt: number) {
    const B = this.bones, v = Math.abs(this.speed), g = this.gait, φ = this.phase, t = this.t;
    const k = 1 - Math.exp(-dt * 12);
    const set = (n: string, x: number, y = 0, z = 0) => {
      const r = B[n].rotation;
      r.x += (x - r.x) * k;
      r.y += (y - r.y) * k;
      r.z += (z - r.z) * k;
    };
    // Footfall offsets (fraction of a stride) and stance share per gait.
    const pat: Record<Gait, { off: Record<string, number>; duty: number; A: number; lift: number }> = {
      stand: { off: { LH: 0, LF: 0, RH: 0, RF: 0 }, duty: 1, A: 0, lift: 0 },
      walk: { off: { LH: 0, LF: 0.25, RH: 0.5, RF: 0.75 }, duty: 0.62, A: 0.34, lift: 0.7 },
      trot: { off: { LF: 0, RH: 0, RF: 0.5, LH: 0.5 }, duty: 0.44, A: 0.42, lift: 1.1 },
      canter: { off: { LH: 0, RH: 0.3, LF: 0.3, RF: 0.55 }, duty: 0.38, A: 0.55, lift: 1.25 },
      gallop: { off: { LH: 0, RH: 0.1, LF: 0.4, RF: 0.5 }, duty: 0.3, A: 0.72, lift: 1.5 },
    };
    const P = pat[g];
    const rear = this.rearT >= 0;
    let pitch = 0, bob = 0;
    for (const [leg, front] of [["LF", 1], ["RF", 1], ["LH", 0], ["RH", 0]] as const) {
      const S = leg[0];
      const u = (((φ + P.off[leg]) % 1) + 1) % 1;
      // A hoof lands as its stance begins (u wraps round to 0).
      if (g !== "stand" && this.jumpT < 0 && this.speed > 0 && u < this.lastU[leg] - 0.5) this.onStep?.(front === 1, g === "walk" ? 0.45 : g === "trot" ? 0.7 : g === "canter" ? 0.85 : 1);
      this.lastU[leg] = u;
      let up = 0, mid = 0, low = 0;
      if (g !== "stand") {
        if (u < P.duty) {
          const s = u / P.duty;
          up = -P.A + P.A * 1.8 * s; // forward at landing, back at push-off
          low = front ? -0.25 * Math.sin(Math.PI * s) : -0.2 * Math.sin(Math.PI * s); // fetlock sinks under load
          mid = front ? 0 : 0.12 * Math.sin(Math.PI * s);
        } else {
          const s = (u - P.duty) / (1 - P.duty);
          up = 0.8 * P.A - 1.8 * P.A * (0.5 - 0.5 * Math.cos(Math.PI * s));
          const f = Math.sin(Math.PI * Math.min(1, s * 1.15));
          mid = front ? P.lift * 1.15 * f : -P.lift * 0.85 * f; // knee folds back; hock lifts the cannon forward
          low = front ? 0.7 * f : 0.6 * f;
        }
        if (Math.sign(this.speed) < 0) up = -up * 0.6;
      } else {
        // Standing: square, with a hind leg rested now and then.
        const rest = S === "L" ? Math.max(0, Math.sin(t * 0.07)) : Math.max(0, -Math.sin(t * 0.07));
        if (!front) {
          up = -0.05 * rest;
          mid = -0.18 * rest;
          low = 0.35 * rest;
        }
      }
      if (rear) {
        const r = this.rearAmt();
        if (front) {
          up = up * (1 - r) - 1.0 * r;
          mid = mid * (1 - r) + 1.7 * r * (0.8 + 0.2 * Math.sin(t * 9 + (S === "L" ? 0 : 1.5)));
          low = low * (1 - r) + 0.6 * r;
        } else {
          up = up * (1 - r) + 0.95 * r; // keep the hind legs planted as the body tips up
          mid = mid * (1 - r) - 0.35 * r;
          low = low * (1 - r) + 0.15 * r;
        }
      }
      if (this.jumpT >= 0) {
        // Jump: gather, take off (forelegs folded tight), bascule over the top, land on the forelegs.
        const J = this.jumpPose(), w = J.w;
        const side = S === "L" ? 0 : 0.04; // a touch of asymmetry, like a real horse
        if (front) {
          up = up * (1 - w) + (J.fu + side) * w;
          mid = mid * (1 - w) + J.fk * w;
          low = low * (1 - w) + J.ff * w;
        } else {
          up = up * (1 - w) + (J.hu + side) * w;
          mid = mid * (1 - w) + J.hk * w;
          low = low * (1 - w) + J.hf * w;
        }
      }
      const F = front ? "f" : "h";
      set(F + "u" + S, up);
      set(F + "k" + S, mid);
      set(F + "f" + S, low);
    }
    // Body: bob and pitch with the gait, bank into turns.
    if (g === "walk") ((bob = 0.012 * Math.cos(φ * Math.PI * 4)), (pitch = 0.012 * Math.sin(φ * Math.PI * 4)));
    if (g === "trot") bob = 0.035 * Math.abs(Math.sin(φ * Math.PI * 2)) - 0.015;
    if (g === "canter") ((pitch = 0.07 * Math.sin(φ * Math.PI * 2)), (bob = 0.04 * Math.sin(φ * Math.PI * 2 + 1)));
    if (g === "gallop") ((pitch = 0.08 * Math.sin(φ * Math.PI * 2)), (bob = 0.05 * Math.sin(φ * Math.PI * 2 + 1.3)));
    const bank = THREE.MathUtils.clamp(-this.turn * v * 0.012, -0.2, 0.2);
    const body = B.body;
    if (rear) {
      const r = this.rearAmt();
      const th = -0.85 * r;
      // Pivot about the hips: the hind legs stay under them, planted, while the forehand rises.
      const piv = new THREE.Vector3(0, 1.08, -0.72);
      const off = new THREE.Vector3(0, 1.25, 0).sub(piv).applyAxisAngle(new THREE.Vector3(1, 0, 0), th).add(piv);
      body.position.lerp(off, 0.5);
      set("body", th, 0, bank);
      this.rearT += dt;
      if (this.rearT > 2.6) this.rearT = -1;
    } else if (this.jumpT >= 0) {
      const J = this.jumpPose();
      body.position.lerp(new THREE.Vector3(0, 1.25 + bob * (1 - J.w), 0), k);
      // Snappier than the gait smoothing, so the bascule reads.
      const r = body.rotation, kk = 1 - Math.exp(-dt * 20);
      r.x += (pitch * (1 - J.w) + J.pitch * J.w - r.x) * kk;
      r.z += (bank - r.z) * kk;
    } else {
      body.position.lerp(new THREE.Vector3(0, 1.25 + bob, 0), k);
      set("body", pitch, 0, bank);
    }
    // Neck and head: nodding at the walk and canter, steady at the trot, down to graze.
    const nod = g === "walk" ? 0.07 * Math.sin(φ * Math.PI * 4) : g === "canter" || g === "gallop" ? 0.1 * Math.sin(φ * Math.PI * 2 - 0.8) : 0;
    const gz = this.graze;
    const idleLook = g === "stand" ? Math.sin(t * 0.21) * 0.25 : 0;
    const stretch = g === "gallop" ? -0.18 : 0; // the neck reaches forward at speed
    const jneck = this.jumpT >= 0 ? (() => { const J = this.jumpPose(); return J.neck * J.w; })() : 0;
    set("neck1", nod + gz * 1.45 + stretch + jneck, idleLook * 0.4 - this.turn * 0.15, 0);
    set("neck2", nod * 0.5 + gz * 0.15 + stretch * 0.5, idleLook * 0.4 - this.turn * 0.1, 0);
    const jn = this.jumpT >= 0 ? this.jumpPose() : null;
    set("head", -nod * 0.6 + gz * 0.1 + (rear ? -0.3 : 0) + Math.sin(t * 2.7) * 0.02 * gz + (jn ? jn.neck * 0.5 * jn.w : 0), idleLook * 0.3, 0);
    // Tail: a lazy swish standing, carried higher and streaming with pace.
    const lift = Math.min(1, v / 10);
    const swish = (1 - lift) * (Math.sin(t * 1.3) * 0.25 + Math.sin(t * 3.1) * 0.08 * Math.max(0, Math.sin(t * 0.4)));
    set("tail1", -0.25 * lift - (rear ? 0.4 : 0), 0, swish);
    set("tail2", -0.35 * lift + Math.sin(t * 6) * 0.05 * lift, 0, swish * 0.8);
    set("tail3", -0.3 * lift, 0, swish * 0.6);
  }

  /**
   * The jump as key poses over its length (0..1): leg angles (upper, knee/hock, fetlock), body
   * pitch (+ is nose down) and the neck; `w` blends it in and out of the gait.
   */
  private jumpPose() {
    const u = THREE.MathUtils.clamp(this.jumpT / this.jumpDur, 0, 1);
    // fu fk ff hu hk hf pitch neck
    const K: [number, number[]][] = [
      [0.0, [-0.2, 0.3, 0.2, -0.1, 0, 0.1, 0.0, 0.0]],
      [0.16, [0.25, 0.2, 0.1, -0.55, -0.25, 0.35, 0.1, 0.15]], // gather: hocks under, head down
      [0.3, [-0.75, 1.9, 1.0, 0.45, -0.1, -0.2, -0.38, -0.2]], // take-off: forehand up, knees tucked
      [0.5, [-0.85, 2.05, 1.1, 0.85, -0.2, 0.1, -0.02, 0.35]], // over the top: bascule, neck stretched down
      [0.66, [-0.55, 0.9, 0.5, 0.95, -0.9, 0.7, 0.28, 0.25]], // descending: forelegs reach for the ground
      [0.8, [-0.3, 0.05, -0.15, -0.2, -0.7, 0.55, 0.22, -0.1]], // landing on the forelegs, hinds tucked
      [1.0, [0.0, 0.2, 0.15, -0.2, 0.1, 0.1, 0.0, 0.0]],
    ];
    let a = K[0], b = K[K.length - 1];
    for (let i = 0; i < K.length - 1; i++)
      if (u >= K[i][0] && u <= K[i + 1][0]) {
        a = K[i];
        b = K[i + 1];
        break;
      }
    const f = THREE.MathUtils.smoothstep(u, a[0], b[0] + 1e-6);
    const v = a[1].map((x, i) => x + (b[1][i] - x) * f);
    const w = THREE.MathUtils.smoothstep(u, 0, 0.12) * (1 - THREE.MathUtils.smoothstep(u, 0.86, 1));
    return { fu: v[0], fk: v[1], ff: v[2], hu: v[3], hk: v[4], hf: v[5], pitch: v[6], neck: v[7], w };
  }

  /** True while jumping. */
  get jumping() {
    return this.jumpT >= 0;
  }
  /** Height of the jump right now (metres): the root is raised by this while airborne. */
  get jumpLift() {
    if (this.jumpT < 0) return 0;
    const u = this.jumpT / this.jumpDur;
    // Airborne from take-off (0.26) to landing (0.78): a parabola.
    if (u < 0.26 || u > 0.78) return 0;
    const q = (u - 0.26) / 0.52;
    return this.jumpH * 4 * q * (1 - q);
  }
  /** 0..1 through the jump, or -1. */
  get jumpPhase() {
    return this.jumpT < 0 ? -1 : this.jumpT / this.jumpDur;
  }

  private rearAmt() {
    const T = this.rearT;
    return T < 0 ? 0 : T < 0.6 ? THREE.MathUtils.smoothstep(T, 0, 0.6) : T < 1.9 ? 1 : 1 - THREE.MathUtils.smoothstep(T, 1.9, 2.6);
  }

  /** True while rearing. */
  get rearing() {
    return this.rearT >= 0;
  }

  private layReins() {
    if (!this.reins || this.bit.length < 2) return;
    this.root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(this.root.matrixWorld).invert();
    const m = new THREE.Object3D();
    // Without a rider the reins rest on the neck just in front of the saddle.
    const rest = new THREE.Vector3(0, 1.62, 0.36);
    for (let side = 0; side < 2; side++) {
      const a = this.bit[side].getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
      const b = this.hands ? this.hands.clone().applyMatrix4(inv).add(new THREE.Vector3(side ? 0.04 : -0.04, 0, 0)) : rest.clone().add(new THREE.Vector3(side ? 0.06 : -0.06, 0, 0));
      const sag = this.hands ? 0.06 : 0.14;
      const N = 14;
      let prev = a.clone();
      for (let i = 1; i <= N; i++) {
        const u = i / N;
        const p = a.clone().lerp(b, u);
        p.y -= Math.sin(u * Math.PI) * sag;
        const mid = prev.clone().add(p).multiplyScalar(0.5);
        m.position.copy(mid);
        m.lookAt(m.position.clone().add(p.clone().sub(prev)));
        m.scale.set(1, 1, prev.distanceTo(p));
        m.updateMatrix();
        this.reins.setMatrixAt(side * N + i - 1, m.matrix);
        prev = p;
      }
    }
    this.reins.instanceMatrix.needsUpdate = true;
  }
}

function colored(g: THREE.BufferGeometry, hex: string) {
  const c = new THREE.Color(hex);
  const n = g.getAttribute("position").count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
}

/** Merge geometries with position, normal and colour (indexed or not). */
function mergeGeoms(gs: THREE.BufferGeometry[]) {
  const P: number[] = [], N: number[] = [], C: number[] = [];
  for (const g0 of gs) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    const p = g.getAttribute("position"), n = g.getAttribute("normal"), c = g.getAttribute("color");
    for (let i = 0; i < p.count; i++) {
      P.push(p.getX(i), p.getY(i), p.getZ(i));
      N.push(n.getX(i), n.getY(i), n.getZ(i));
      C.push(c ? c.getX(i) : 1, c ? c.getY(i) : 1, c ? c.getZ(i) : 1);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
  out.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
  return out;
}

/** Sculpt the shared horse body ahead of time (≈1–2 s), e.g. when the browser is idle. */
export function prewarmHorse() {
  sculptHorse();
}

/** The sculpted body in its bind pose with a coat's colours (for previews and tests). */
export function horseGeometry(coat: Coat = "bay") {
  const g = sculptHorse();
  return { pos: g.pos, nrm: g.nrm, idx: g.idx, col: coatColors(g, coat), skinIndex: g.skinIndex, skinWeight: g.skinWeight, bones: BONES };
}
