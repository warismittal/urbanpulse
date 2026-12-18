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


/** A circuit you can race: its name, a line about it, and its control points (x, z, height). */
export interface TrackDef {
  id: string;
  name: string;
  blurb: string;
  ctrl: [number, number, number][];
}

/**
 * The circuits. Pulse GP first; the others are generated from a few harmonics round a centre (so
 * they can never cross themselves), checked for at least 60 m between any two parts of the track,
 * corners of at least 17 m radius and slopes under 14 %.
 */
export const TRACKS: TrackDef[] = [
  { id: "pulse", name: "Pulse GP", blurb: "The original: a long main straight, sweepers, climbing esses and two tight hairpins.", ctrl: CTRL },
  { id: "harbour", name: "Harbour Hairpins", blurb: "Waterfront switchbacks: three lobes of tightening corners and quick kinks by the docks.", ctrl: [[337,0,1.9],[341,40,3],[281,68,2.9],[227,88,2],[203,117,1.5],[169,141,1.7],[111,140,2.4],[56,124,2.4],[17,116,1.2],[-17,116,-1],[-53,118,-3.1],[-105,133,-4.2],[-193,161,-3.7],[-286,164,-2.2],[-316,123,-0.9],[-271,66,-0.4],[-218,26,-0.6],[-199,0,-0.7],[-192,-23,0.2],[-181,-44,2],[-181,-71,3.8],[-185,-106,4.5],[-161,-134,3.6],[-115,-146,1.6],[-75,-165,-0.3],[-30,-205,-1.3],[34,-228,-1.3],[89,-198,-1],[108,-137,-1.2],[108,-90,-2.3],[116,-67,-3.5],[138,-54,-3.8],[182,-44,-2.7],[262,-31,-0.4]] },
  { id: "serpent", name: "Serpent Ridge", blurb: "Mountain esses that climb and fall 24 m: five long fingers of corners, no rest.", ctrl: [[240,0,8.9],[241,44,9.2],[220,82,8.8],[221,130,8],[213,178,7.2],[164,188,6.8],[106,168,6.9],[68,152,7.7],[42,149,8.8],[24,177,10.2],[0,253,11.3],[-44,317,11.8],[-85,301,11.5],[-108,243,10.1],[-131,207,7.7],[-153,176,4.5],[-155,129,0.9],[-150,88,-2.5],[-154,57,-5.5],[-157,29,-7.7],[-180,0,-8.9],[-242,-44,-9.2],[-286,-107,-8.8],[-253,-148,-8],[-183,-153,-7.2],[-133,-153,-6.8],[-100,-158,-6.9],[-72,-163,-7.7],[-53,-188,-8.8],[-31,-222,-10.2],[0,-230,-11.3],[33,-238,-11.8],[79,-281,-11.5],[134,-302,-10.1],[157,-248,-7.7],[144,-166,-4.5],[129,-108,-0.9],[125,-73,2.5],[139,-52,5.5],[189,-34,7.7]] },
  { id: "downtown", name: "Neon Downtown", blurb: "A street circuit: square, walled-in corners and kinks between the blocks.", ctrl: [[238,0,0.4],[274,33,0.8],[247,61,1.1],[198,75,1.4],[162,87,1.5],[132,96,1.5],[110,106,1.4],[97,125,1.1],[76,139,0.8],[48,137,0.4],[26,152,0],[0,199,-0.4],[-39,228,-0.8],[-73,206,-1.1],[-90,165,-1.4],[-104,135,-1.5],[-115,110,-1.5],[-127,92,-1.4],[-151,81,-1.1],[-167,64,-0.8],[-164,40,-0.4],[-182,22,0],[-238,0,0.4],[-274,-33,0.8],[-247,-61,1.1],[-198,-75,1.4],[-162,-87,1.5],[-132,-96,1.5],[-110,-106,1.4],[-97,-125,1.1],[-76,-139,0.8],[-48,-137,0.4],[-26,-152,0],[0,-199,-0.4],[39,-228,-0.8],[73,-206,-1.1],[90,-165,-1.4],[104,-135,-1.5],[115,-110,-1.5],[127,-92,-1.4],[151,-81,-1.1],[167,-64,-0.8],[164,-40,-0.4],[182,-22,0]] },
  { id: "desert", name: "Desert Mirage", blurb: "Flat-out sweepers across the dunes — the fastest lap, the longest straights.", ctrl: [[479,0,3.1],[482,74,3.9],[439,141,3.9],[371,194,3.3],[290,232,2.1],[199,248,0.6],[109,242,-1.1],[33,226,-2.5],[-32,217,-3.6],[-100,221,-4],[-178,222,-3.7],[-248,198,-2.8],[-287,150,-1.4],[-294,94,0.2],[-298,46,1.9],[-326,0,3.1],[-372,-57,3.9],[-402,-129,3.9],[-387,-202,3.3],[-327,-262,2.1],[-240,-299,0.6],[-141,-313,-1.1],[-44,-299,-2.5],[37,-255,-3.6],[86,-190,-4],[106,-132,-3.7],[131,-105,-2.8],[196,-103,-1.4],[303,-97,0.2],[414,-63,1.9]] },
  { id: "cliff", name: "Cliffside Corkscrew", blurb: "A 33 m drop down the cliff and a climb back up, with a twisty section in the middle.", ctrl: [[329,0,16.6],[341,52,17.4],[308,96,17.5],[254,125,16.9],[190,134,15.5],[129,127,13.4],[93,129,10.6],[75,155,7.3],[50,179,3.6],[16,175,-0.1],[-15,167,-3.8],[-54,195,-7.2],[-117,243,-10.2],[-186,259,-12.6],[-231,228,-14.3],[-248,176,-15.3],[-241,119,-15.6],[-210,66,-15.4],[-177,27,-14.6],[-172,0,-13.4],[-192,-29,-12],[-192,-60,-10.5],[-165,-81,-9],[-151,-107,-7.6],[-165,-163,-6.3],[-171,-238,-5.1],[-139,-287,-4],[-82,-295,-2.9],[-25,-274,-1.7],[21,-234,-0.5],[50,-181,1],[69,-143,2.7],[98,-136,4.6],[136,-134,6.7],[157,-111,8.9],[162,-80,11.2],[193,-60,13.3],[264,-40,15.1]] },
  { id: "forest", name: "Forest Esses", blurb: "The tightest of them all: a flower of hairpins through the pines (17 m radius).", ctrl: [[242,0,2.2],[259,34,3.2],[227,61,3.6],[191,79,3.4],[174,100,2.9],[151,116,2.2],[116,116,1.6],[91,119,1.3],[82,142,1.3],[75,181,1.5],[61,227,1.7],[35,264,1.8],[0,254,1.5],[-26,201,0.7],[-43,161,-0.5],[-65,156,-2],[-87,151,-3.5],[-102,133,-4.7],[-123,123,-5.3],[-163,125,-5.3],[-206,119,-4.4],[-236,98,-2.9],[-241,65,-1.1],[-210,28,0.7],[-158,0,2.2],[-137,-18,3.2],[-160,-43,3.6],[-179,-74,3.4],[-172,-100,2.9],[-166,-128,2.2],[-167,-167,1.6],[-152,-198,1.3],[-118,-204,1.3],[-78,-189,1.5],[-43,-159,1.7],[-18,-133,1.8],[0,-146,1.5],[26,-195,0.7],[60,-225,-0.5],[89,-214,-2],[113,-195,-3.5],[142,-185,-4.7],[160,-160,-5.3],[154,-118,-5.3],[140,-81,-4.4],[134,-55,-2.9],[145,-39,-1.1],[186,-25,0.7]] },
  { id: "glacier", name: "Glacier Loop", blurb: "Long, fast curves over 24 m of rolling ice, with a tighter sting at the end.", ctrl: [[420,0,3.1],[406,47,5.5],[341,81,6.9],[264,98,7.5],[207,110,7.3],[167,122,6.6],[133,133,5.9],[100,144,5.4],[73,165,5.5],[45,210,6.2],[0,270,7.5],[-68,314,9.1],[-138,311,10.6],[-183,262,11.6],[-196,197,11.8],[-196,143,11],[-204,108,9.2],[-218,81,6.5],[-229,54,3.3],[-238,28,-0.1],[-263,0,-3.1],[-309,-36,-5.5],[-350,-83,-6.9],[-349,-130,-7.5],[-301,-160,-7.3],[-232,-169,-6.6],[-175,-176,-5.9],[-137,-196,-5.4],[-100,-224,-5.5],[-52,-239,-6.2],[0,-230,-7.5],[45,-209,-9.1],[86,-193,-10.6],[130,-186,-11.6],[173,-174,-11.8],[203,-148,-11],[220,-117,-9.2],[247,-92,-6.5],[303,-72,-3.3],[375,-43,0.1]] },
  { id: "monsoon", name: "Monsoon Marina", blurb: "Two big lobes and a wavy back section along the marina wall.", ctrl: [[315,0,3.4],[326,56,5.7],[320,113,6.9],[294,162,6.7],[240,187,5.2],[181,191,2.7],[147,211,-0.4],[129,254,-3.4],[96,279,-5.7],[51,254,-6.9],[14,209,-6.7],[-12,181,-5.2],[-33,167,-2.7],[-55,159,0.4],[-86,170,3.4],[-135,194,5.7],[-181,192,6.9],[-197,153,6.7],[-197,108,5.2],[-223,79,2.7],[-276,47,-0.4],[-315,0,-3.4],[-326,-56,-5.7],[-320,-113,-6.9],[-294,-162,-6.7],[-240,-187,-5.2],[-181,-191,-2.7],[-147,-211,0.4],[-129,-254,3.4],[-96,-279,5.7],[-51,-254,6.9],[-14,-209,6.7],[12,-181,5.2],[33,-167,2.7],[55,-159,-0.4],[86,-170,-3.4],[135,-194,-5.7],[181,-192,-6.9],[197,-153,-6.7],[197,-108,-5.2],[223,-79,-2.7],[276,-47,0.4]] },
  { id: "summit", name: "Summit Spiral", blurb: "A 40 m climb to the summit and back down, with tight kinks at the top.", ctrl: [[300,0,10.6],[282,39,12.8],[207,58,14.4],[137,60,15.5],[120,75,16.1],[133,113,16.2],[133,152,16],[113,178,15.5],[85,198,14.9],[54,214,14.2],[19,229,13.5],[-21,253,12.9],[-71,284,12.3],[-120,280,11.6],[-140,221,11],[-128,146,10.2],[-127,107,9.2],[-160,100,8],[-194,85,6.4],[-193,54,4.4],[-177,24,2.1],[-181,0,-0.7],[-206,-28,-3.7],[-238,-67,-7],[-267,-117,-10.3],[-271,-169,-13.7],[-230,-195,-16.7],[-162,-186,-19.4],[-111,-176,-21.6],[-85,-199,-23],[-56,-226,-23.7],[-17,-208,-23.5],[13,-157,-22.5],[32,-126,-20.6],[59,-137,-18],[103,-163,-14.8],[155,-178,-11.2],[206,-175,-7.2],[242,-151,-3.2],[249,-109,0.8],[246,-69,4.5],[268,-37,7.8]] },
];

export function trackDef(id?: string) {
  return TRACKS.find((t) => t.id === id) ?? TRACKS[0];
}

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

  /** n: samples (0 = one every ~1.13 m); ctrl: the circuit's control points (default Pulse GP). */
  constructor(n = 0, alat = 16, brake = 13, ctrl: [number, number, number][] = CTRL) {
    const curve = new THREE.CatmullRomCurve3(
      ctrl.map(([x, z, y]) => new THREE.Vector3(x, y, z)),
      true,
      "centripetal"
    );
    this.L = curve.getLength();
    if (!n) n = Math.max(400, Math.round(this.L / 1.13));
    const pts = curve.getSpacedPoints(n);
    pts.pop();
    this.n = n;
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
