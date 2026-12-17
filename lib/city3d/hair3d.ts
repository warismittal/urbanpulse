/**
 * Hair and cloth as real strands and drapes, skinned to a figure's skeleton.
 *
 *  - `buildWaves`: hundreds of tapered, wavy ribbon strands rooted on the scalp.
 *    · "waist": her long hair over the shoulder blades to the waist, lying on the back, plus
 *      face-framing lengths from the temples that fall beside the cheeks and over the front of
 *      the shoulders (as in the references).
 *    · "collar": his medium-length waves, to the nape and collar, over the tops of the ears.
 *    Strands come in clumps that share a wave (as real waves do), are darker at the roots and
 *    fade to lighter ends. The roots ride the head, the lengths follow the neck and back, and a
 *    vertex shader lets the ends trail and swing as you walk, turn and the breeze picks up.
 *  - `buildDupatta`: a sheer stole over both shoulders, falling down the front in soft pleats,
 *    with a lace border (her kurta's dupatta).
 */
import * as THREE from "three";

type V3 = [number, number, number];

export interface WavesOpts {
  /** Head joint position in figure space (bind pose). */
  head: V3;
  neckY: number;
  chestY: number;
  spineY: number;
  hipsY: number;
  /** The body surface (figure space, bind pose) — the hair lies on it. */
  body: Float32Array;
  /** Indices of head, neck, chest, spine in the skeleton. */
  bones: { head: number; neck: number; chest: number; spine: number };
  color: string;
  tips?: string;
  count?: number;
  /** "waist" (her long hair, the default) or "collar" (his medium-length waves). */
  length?: "waist" | "collar";
  /** Face-framing strands from the temples, falling in front of the shoulders. */
  front?: number;
}

/** The body's back (min z) or front (max z) for a grid of (x, y) cells. */
function surfaceOf(body: Float32Array, side: "back" | "front") {
  const C = 0.02;
  const grid = new Map<string, number>();
  for (let i = 0; i < body.length; i += 3) {
    const x = body[i], y = body[i + 1], z = body[i + 2];
    if (Math.abs(x) > 0.26) continue;
    const k = `${Math.round(x / C)},${Math.round(y / C)}`;
    const g = grid.get(k);
    if (g === undefined || (side === "back" ? z < g : z > g)) grid.set(k, z);
  }
  return (x: number, y: number) => {
    let best = side === "back" ? Infinity : -Infinity;
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        const g = grid.get(`${Math.round(x / C) + dx},${Math.round(y / C) + dy}`);
        if (g !== undefined && (side === "back" ? g < best : g > best)) best = g;
      }
    return best;
  };
}

/** Collects ribbon strands into one skinned geometry. */
class Ribbons {
  P: number[] = [];
  N: number[] = [];
  C: number[] = [];
  A: number[] = [];
  /** Across the ribbon, −1 → 1 (the shader splits each ribbon into separate fibres). */
  X: number[] = [];
  SI: number[] = [];
  SW: number[] = [];
  I: number[] = [];
  private base = 0;
  constructor(private weights: (y: number) => [number, number, number, number]) {}
  /** One strand: points root → tip, half-width at the root, colour along it (t → rgb), facing. */
  add(pts: V3[], w0: number, color: (t: number) => [number, number, number], facing: (p: V3) => V3, taper = 0.65) {
    const n = pts.length - 1;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const [px, py, pz] = pts[i];
      const nx = pts[Math.min(n, i + 1)], pv = pts[Math.max(0, i - 1)];
      const tx = nx[0] - pv[0], ty = nx[1] - pv[1], tz = nx[2] - pv[2];
      const f = facing(pts[i]);
      // Side vector: across the strand, perpendicular to the way it faces.
      let sx = ty * f[2] - tz * f[1], sy = tz * f[0] - tx * f[2], sz = tx * f[1] - ty * f[0];
      const sl = Math.hypot(sx, sy, sz) || 1;
      sx /= sl;
      sy /= sl;
      sz /= sl;
      const hw = w0 * (1 - t * taper);
      const [r, g, b] = color(t);
      const wt = this.weights(py);
      for (const s of [-1, 1]) {
        this.P.push(px + sx * hw * s, py + sy * hw * s, pz + sz * hw * s);
        this.N.push(f[0], f[1], f[2]);
        this.C.push(r, g, b);
        this.A.push(t);
        this.X.push(s);
        this.SI.push(wt[0], wt[2], 0, 0);
        this.SW.push(wt[1], wt[3], 0, 0);
      }
    }
    for (let i = 0; i < n; i++) {
      const a = this.base + i * 2;
      this.I.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
    this.base += (n + 1) * 2;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.C, 3));
    g.setAttribute("aStr", new THREE.Float32BufferAttribute(this.A, 1));
    g.setAttribute("aAcross", new THREE.Float32BufferAttribute(this.X, 1));
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(this.SI, 4));
    g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(this.SW, 4));
    g.setIndex(this.I);
    return g;
  }
}

function boneWeights(o: { head: V3; neckY: number; chestY: number; spineY: number; bones: WavesOpts["bones"] }) {
  // Two bones per point, blended by height: head → neck → chest → spine.
  return (y: number): [number, number, number, number] => {
    const hy = o.head[1] + 0.02, ny = o.neckY, ch = o.chestY + 0.16, sp = o.spineY + 0.08;
    const B = o.bones;
    if (y >= hy) return [B.head, 1, B.neck, 0];
    if (y >= ny) {
      const k = (y - ny) / (hy - ny);
      return [B.head, 0.35 + 0.65 * k, B.neck, 0.65 - 0.65 * k];
    }
    if (y >= ch) {
      const k = (y - ch) / (ny - ch);
      return [B.neck, 0.6 * k, B.chest, 1 - 0.6 * k];
    }
    if (y >= sp) return [B.chest, 1, B.spine, 0];
    const k = Math.min(1, (sp - y) / 0.15);
    return [B.chest, 1 - 0.5 * k, B.spine, 0.5 * k];
  };
}

export function buildWaves(o: WavesOpts) {
  const collar = o.length === "collar";
  const N = o.count ?? (collar ? 700 : 1000), SEG = collar ? 9 : 16;
  const back = surfaceOf(o.body, "back"), front = surfaceOf(o.body, "front");
  const base = new THREE.Color(o.color), tip = new THREE.Color(o.tips ?? o.color);
  // The scalp the hair grows from (head space): a little outside the sculpted cap.
  const cy = 0.112, cz = -0.016, rx = 0.091, ry = 0.106, rz = 0.114;
  const headBack = (x: number, y: number) => {
    const u = 1 - ((y - (o.head[1] + cy)) / ry) ** 2 - (x / rx) ** 2;
    return u > 0 ? o.head[2] + cz - rz * Math.sqrt(u) : Infinity;
  };
  let seed = collar ? 29 : 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const R = new Ribbons(boneWeights(o));
  const colour = (shade: number, freq: number, cph: number) => (t: number): [number, number, number] => {
    // Deeper at the roots, a fade to the ends, glints along the waves.
    const fade = Math.min(1, Math.max(0, (t - 0.35) / 0.6)) ** 1.3;
    const glint = 1 + 0.18 * Math.max(0, Math.sin(t * freq * Math.PI * 2 + cph + 1.2)) - 0.12 * (1 - Math.min(1, t * 6));
    const k = shade * glint;
    return [(base.r + (tip.r - base.r) * fade) * k, (base.g + (tip.g - base.g) * fade) * k, (base.b + (tip.b - base.b) * fade) * k];
  };
  for (let n = 0; n < N; n++) {
    // Root: on the back and sides of the scalp, from the crown down to the nape.
    const th = (rnd() - 0.5) * Math.PI * (collar ? 1.7 : 1.45);
    const ph = 0.15 + rnd() * 1.25;
    const hx = Math.sin(th) * Math.sin(ph) * rx;
    const hy = cy + Math.cos(ph) * ry * 0.95;
    const hz = cz - Math.cos(th) * Math.sin(ph) * rz;
    if (hz > (collar ? 0.01 : -0.012) - (ph < 0.6 ? 0.03 : 0)) continue; // behind the ears only, never over the face
    const root: V3 = [hx + o.head[0], hy + o.head[1], hz + o.head[2]];
    const clump = Math.floor((th + 2.5) * 5) * 7 + Math.floor(ph * 3);
    const cph = ((clump * 2.399) % (Math.PI * 2)) + rnd() * 0.5;
    const freq = collar ? 1.6 + ((clump * 0.37) % 1) * 0.8 : 3.4 + ((clump * 0.37) % 1) * 1.2;
    // Length: to the waist in a soft V, layered; or to the collar, shorter at the sides.
    const endY = collar ? o.neckY - 0.02 + Math.abs(hx) * 0.5 + rnd() * 0.05 : o.hipsY + 0.07 + Math.abs(hx) * 0.55 + rnd() * 0.08 - (rnd() < 0.15 ? -0.12 : 0);
    const L = root[1] - endY;
    if (L < (collar ? 0.05 : 0.2)) continue;
    let z = root[2];
    const pts: V3[] = [];
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG;
      const yy = root[1] - L * t ** 1.25;
      const fan = 1 + (collar ? 0.04 : 0.35) * Math.min(1, t * 3);
      let xx = root[0] * fan * (1 - 0.2 * t);
      // Waves: an S growing towards the ends (his: looser, with a flick out at the ends).
      const A = collar ? 0.004 + 0.012 * t : 0.003 + 0.02 * Math.min(1, t * 1.4);
      xx += A * Math.sin(t * freq * Math.PI * 2 + cph);
      const lim = Math.min(headBack(xx, yy), back(xx, yy)) - (collar ? 0.006 : 0.012);
      if (i === 0) z = root[2] - 0.004;
      else if (!Number.isFinite(lim)) {
        /* nothing below to lie on: hang straight */
      } else if (yy > o.neckY - 0.03) z = Math.min(z, lim);
      else z = Math.min(z + (lim - z) * 0.3, lim);
      z += 0.004 * Math.cos(t * freq * Math.PI * 2 + cph) * t - (collar ? 0.006 * t * t : 0);
      pts.push([xx, yy, z]);
    }
    R.add(pts, (collar ? 0.007 : 0.006) + rnd() * 0.005, colour(0.82 + rnd() * 0.36, freq, cph), (p) => norm([p[0] * 0.5, 0.15, -1]));
  }
  // Face-framing lengths: from the temples, past the cheeks, over the front of the shoulders.
  const F = o.front ?? 0;

  const neckFront = (x: number, y: number) => front(x, y);
  for (let n = 0; n < F; n++) {
    const s = rnd() < 0.5 ? -1 : 1;
    // Rooted along the parting's sides and the temples, on the scalp itself.
    const hx = s * (0.07 + rnd() * 0.018), hy = 0.115 + rnd() * 0.055, hz = 0.0 + rnd() * 0.03;
    const root: V3 = [hx + o.head[0], hy + o.head[1], hz + o.head[2]];
    const cph = rnd() * Math.PI * 2, freq = 2.6 + rnd() * 1.2;
    const endY = o.chestY + 0.02 + rnd() * 0.14;
    const L = root[1] - endY;
    const pts: V3[] = [];
    const SEGF = 14;
    let z = root[2];
    for (let i = 0; i <= SEGF; i++) {
      const t = i / SEGF;
      const yy = root[1] - L * t ** 1.15;
      // Out round the cheek (never across the face), then onto the front of the shoulder.
      const faceY = yy > o.head[1] - 0.02;
      let ax = Math.abs(root[0]) + 0.02 * Math.min(1, t * 4) + (faceY ? 0 : 0.03 * Math.min(1, (o.head[1] - yy) / 0.12));
      if (faceY) ax = Math.max(ax, 0.088 + 0.006 * t);
      ax += (0.003 + 0.014 * t) * Math.sin(t * freq * Math.PI * 2 + cph);
      const xx = s * ax;
      if (faceY) z = Math.min(root[2], 0.03 + o.head[2]) - 0.012 * Math.min(1, t * 3);
      else {
        const f = neckFront(xx, yy);
        const want = Number.isFinite(f) ? f + 0.014 : z;
        z = z + (want - z) * (yy > o.neckY - 0.05 ? 0.35 : 0.6);
        if (Number.isFinite(f)) z = Math.max(z, f + 0.01);
      }
      pts.push([xx, yy, z]);
    }
    R.add(pts, 0.0035 + rnd() * 0.003, colour(0.85 + rnd() * 0.3, freq, cph), (p) => norm([p[0] * 8, 0.2, 1]));
  }
  return R.geometry();
}

const norm = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/**
 * The strands' material, with its own motion: uHair = (time, trail back (m), swing sideways (m), breeze).
 * Offsets grow with the square of the way down a strand, so the roots stay put and the ends move most.
 */
export function wavesMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, side: THREE.DoubleSide });
  const U = { value: new THREE.Vector4(0, 0, 0, 0) };
  m.userData.uHair = U;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHair = U;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aStr;\nattribute float aAcross;\nuniform vec4 uHair;\nvarying float vStr;\nvarying float vAcross;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvAcross = aAcross;")
      .replace(
        "#include <skinning_vertex>",
        `#include <skinning_vertex>
{
  float s2 = aStr * aStr;
  vStr = aStr;
  transformed.z += uHair.y * s2;
  transformed.x += uHair.z * s2 + sin(uHair.x * 1.7 + transformed.y * 6.0 + transformed.x * 9.0) * (0.003 + uHair.w * 0.008) * s2;
  transformed.y += abs(uHair.y) * 0.25 * s2;
}`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vStr;\nvarying float vAcross;\nfloat hh(float p) { return fract(sin(p * 127.1) * 43758.5453); }")
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
// Each ribbon is a lock of separate fibres: thin strands with gaps between them, thinning and
// fraying towards the tips (some strands end early), so it never reads as a flat card.
float fibres = 6.0;
float u = (vAcross * 0.5 + 0.5) * fibres;
float id = floor(u);
float seedS = hh(id + vColor.r * 311.0 + vColor.g * 97.0);
float ends = 0.75 + 0.25 * seedS;
float w = mix(0.9, 0.45, smoothstep(0.0, ends, vStr)); // locks that hold together, fraying only at the ends
if (vStr > ends || abs(fract(u) - 0.5) > w * 0.5) discard;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
diffuseColor.rgb *= (0.78 + 0.22 * smoothstep(0.0, 0.12, vStr)) * (0.8 + 0.4 * seedS);`,
      );
  };
  m.customProgramCacheKey = () => "urbanpulse-waves-2";
  return m;
}

export interface DupattaOpts {
  chestY: number;
  spineY: number;
  hipsY: number;
  neckY: number;
  /** Shoulder joints (figure space, bind pose). */
  shoulderL: V3;
  shoulderR: V3;
  body: Float32Array;
  bones: { neck: number; chest: number; spine: number; hips: number };
}

/**
 * A sheer dupatta over both shoulders: from the shoulder blades, over the shoulders, down the
 * front in soft pleats to the thighs. Two panels, each a strip of cloth across its width.
 */
export function buildDupatta(o: DupattaOpts) {
  const back = surfaceOf(o.body, "back"), front = surfaceOf(o.body, "front");
  const weights = (y: number): [number, number, number, number] => {
    const B = o.bones;
    if (y > o.chestY + 0.12) return [B.chest, 1, B.neck, 0];
    if (y > o.spineY) return [B.chest, 0.8, B.spine, 0.2];
    if (y > o.hipsY) return [B.spine, 0.7, B.hips, 0.3];
    return [B.hips, 1, B.spine, 0];
  };
  const P: number[] = [], N: number[] = [], U: number[] = [], A: number[] = [], SI: number[] = [], SW: number[] = [], I: number[] = [];
  let base = 0;
  const ALONG = 26, ACROSS = 10;
  for (const [side, sh] of [[-1, o.shoulderL], [1, o.shoulderR]] as const) {
    const topY = Math.max(sh[1], o.chestY + 0.2) + 0.06;
    const endY = o.hipsY - 0.32 - (side > 0 ? 0.06 : 0);
    // Path along the cloth: back (shoulder blade) → over the shoulder → down the front.
    for (let j = 0; j <= ACROSS; j++) {
      const u = j / ACROSS; // across the width: from the neck outwards
      const x0 = side * (0.065 + u * 0.1);
      for (let i = 0; i <= ALONG; i++) {
        const v = i / ALONG;
        let x = x0, y: number, z: number;
        if (v < 0.25) {
          // Behind: hanging a little down the back.
          const k = v / 0.25;
          y = topY - 0.12 * (1 - k);
          const b = back(x, y);
          z = (Number.isFinite(b) ? b : -0.12) - 0.012 + (1 - k) * 0;
          z = z * (1 - k) + (-0.02) * k;
        } else if (v < 0.35) {
          // Over the top of the shoulder.
          const k = (v - 0.25) / 0.1;
          y = topY + Math.sin(k * Math.PI) * 0.015;
          z = -0.02 + k * 0.1;
        } else {
          // Down the front, falling in pleats, swinging slightly in towards the body below the bust.
          const k = (v - 0.35) / 0.65;
          y = topY - (topY - endY) * k;
          x = x0 * (1 - 0.15 * k) + side * 0.01 * Math.sin(k * 3);
          const f = front(x, y);
          z = (Number.isFinite(f) ? f : 0.1) + 0.018 + 0.03 * k * k;
          // Pleats: folds across the width that deepen towards the hem.
          z += Math.sin(u * Math.PI * 4 + k * 1.5) * (0.006 + 0.016 * k);
        }
        P.push(x, y, z);
        N.push(0, 0, 1);
        U.push(u, v);
        A.push(v < 0.35 ? 0 : (v - 0.35) / 0.65);
        const w = weights(y);
        SI.push(w[0], w[2], 0, 0);
        SW.push(w[1], w[3], 0, 0);
      }
    }
    for (let j = 0; j < ACROSS; j++)
      for (let i = 0; i < ALONG; i++) {
        const a = base + j * (ALONG + 1) + i, b = a + ALONG + 1;
        I.push(a, b, a + 1, b, b + 1, a + 1);
      }
    base += (ACROSS + 1) * (ALONG + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute("aStr", new THREE.Float32BufferAttribute(A, 1));
  g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(SI, 4));
  g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(SW, 4));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

/** Sheer chiffon with a lace border and a scatter of embroidered flowers; it sways like the hair. */
export function dupattaMaterial(color: string, accent: string) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, side: THREE.DoubleSide, transparent: true, opacity: 0.62, depthWrite: false });
  const U = { value: new THREE.Vector4(0, 0, 0, 0) };
  const ac = { value: new THREE.Color(accent) };
  m.userData.uHair = U;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHair = U;
    sh.uniforms.uAccent = ac;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aStr;\nuniform vec4 uHair;\nvarying vec2 vDu;")
      .replace("#include <uv_vertex>", "#include <uv_vertex>\nvDu = uv;")
      .replace(
        "#include <skinning_vertex>",
        `#include <skinning_vertex>
{
  float s2 = aStr * aStr;
  transformed.z += uHair.y * 0.8 * s2;
  transformed.x += uHair.z * 0.8 * s2 + sin(uHair.x * 1.3 + transformed.y * 5.0) * (0.004 + uHair.w * 0.008) * s2;
}`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uAccent;\nvarying vec2 vDu;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
{
  // Lace border along the long edges, little embroidered flowers scattered over the chiffon.
  float edge = min(vDu.x, 1.0 - vDu.x);
  float lace = step(edge, 0.08) * (0.5 + 0.5 * step(0.5, fract(vDu.y * 90.0 + vDu.x * 30.0)));
  vec2 c = vec2(vDu.x * 6.0, vDu.y * 26.0);
  vec2 f = fract(c) - 0.5;
  float flower = smoothstep(0.16, 0.1, length(f)) * step(0.55, fract(sin(dot(floor(c), vec2(12.9898, 78.233))) * 43758.5453));
  diffuseColor.rgb = mix(diffuseColor.rgb, uAccent, clamp(lace * 0.75 + flower * 0.8, 0.0, 1.0));
  diffuseColor.a = clamp(diffuseColor.a + lace * 0.3 + flower * 0.35, 0.0, 1.0);
}`,
      );
  };
  m.customProgramCacheKey = () => "urbanpulse-dupatta";
  return m;
}
