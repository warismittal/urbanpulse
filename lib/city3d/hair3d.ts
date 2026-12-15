/**
 * Long, flowing hair as real strands: hundreds of tapered, wavy ribbons rooted on the back
 * and sides of the scalp, falling over the shoulder blades to the waist, lying on the back
 * as they go. Strands come in clumps that share a wave (as real waves do), are darker at the
 * roots and fade to lighter ends (balayage). They're skinned to the figure's skeleton — the
 * roots ride the head, the lengths follow the neck and back — and a vertex shader lets the
 * ends trail and swing as she walks, turns and the breeze picks up.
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
  /** The body surface (figure space, bind pose) — the hair lies on its back. */
  body: Float32Array;
  /** Indices of head, neck, chest, spine in the skeleton. */
  bones: { head: number; neck: number; chest: number; spine: number };
  color: string;
  tips?: string;
  count?: number;
}

/** The back of the body: for a grid of (x, y) cells, the furthest-back z of the skin. */
function backOf(body: Float32Array) {
  const C = 0.02;
  const grid = new Map<string, number>();
  for (let i = 0; i < body.length; i += 3) {
    const x = body[i], y = body[i + 1], z = body[i + 2];
    if (Math.abs(x) > 0.24) continue;
    const k = `${Math.round(x / C)},${Math.round(y / C)}`;
    const g = grid.get(k);
    if (g === undefined || z < g) grid.set(k, z);
  }
  return (x: number, y: number) => {
    let best = Infinity;
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        const g = grid.get(`${Math.round(x / C) + dx},${Math.round(y / C) + dy}`);
        if (g !== undefined && g < best) best = g;
      }
    return best;
  };
}

export function buildWaves(o: WavesOpts) {
  const N = o.count ?? 680, SEG = 16;
  const back = backOf(o.body);
  const base = new THREE.Color(o.color), tip = new THREE.Color(o.tips ?? o.color);
  // The scalp the hair grows from (head space): a little outside the sculpted cap.
  const cy = 0.112, cz = -0.016, rx = 0.091, ry = 0.106, rz = 0.114;
  const headBack = (x: number, y: number) => {
    const u = 1 - ((y - (o.head[1] + cy)) / ry) ** 2 - (x / rx) ** 2;
    return u > 0 ? o.head[2] + cz - rz * Math.sqrt(u) : Infinity;
  };
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const P: number[] = [], Nn: number[] = [], C: number[] = [], A: number[] = [], SI: number[] = [], SW: number[] = [], I: number[] = [];
  const weights = (y: number): [number, number, number, number] => {
    // Two bones per point, blended by height: head → neck → chest → spine.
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
  let base0 = 0;
  for (let n = 0; n < N; n++) {
    // Root: on the back and sides of the scalp, from the crown down to the nape.
    const th = (rnd() - 0.5) * Math.PI * 1.45; // round the back of the head
    const ph = 0.15 + rnd() * 1.25; // down from the crown
    const hx = Math.sin(th) * Math.sin(ph) * rx;
    const hy = cy + Math.cos(ph) * ry * 0.95;
    const hz = cz - Math.cos(th) * Math.sin(ph) * rz;
    if (hz > -0.012 - (ph < 0.6 ? 0.03 : 0)) continue; // behind the ears only, never over the face
    const root: V3 = [hx + o.head[0], hy + o.head[1], hz + o.head[2]];
    // Clumps share a wave; each strand varies a touch.
    const clump = Math.floor((th + 2.5) * 5) * 7 + Math.floor(ph * 3);
    const cph = ((clump * 2.399) % (Math.PI * 2)) + rnd() * 0.5;
    const freq = 3.4 + ((clump * 0.37) % 1) * 1.2;
    // Length: to the waist, a soft V (longest at the centre), layered.
    const endY = o.hipsY + 0.07 + Math.abs(hx) * 0.55 + rnd() * 0.08 - (rnd() < 0.15 ? -0.12 : 0);
    const L = root[1] - endY;
    if (L < 0.2) continue;
    const shade = 0.82 + rnd() * 0.36;
    const w0 = 0.006 + rnd() * 0.005;
    let x = root[0], y = root[1], z = root[2];
    const pts: V3[] = [];
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG;
      // Out from the scalp first, then falling.
      const yy = root[1] - L * t ** 1.25;
      const fan = 1 + 0.35 * Math.min(1, t * 3); // the sides fan out over the shoulder blades
      let xx = root[0] * fan * (1 - 0.2 * t);
      // Waves: an S growing towards the ends, mostly side to side.
      const A = 0.003 + 0.02 * Math.min(1, t * 1.4);
      xx += A * Math.sin(t * freq * Math.PI * 2 + cph);
      // Depth: behind the head's curve, then settling onto the back (never inside it).
      const lim = Math.min(headBack(xx, yy), back(xx, yy)) - 0.012;
      if (i === 0) z = root[2] - 0.004;
      else if (!Number.isFinite(lim)) {
        /* nothing below to lie on: hang straight */
      }
      else if (yy > o.neckY - 0.03) z = Math.min(z, lim);
      else z = Math.min(z + (lim - z) * 0.3, lim);
      z += 0.004 * Math.cos(t * freq * Math.PI * 2 + cph) * t;
      x = xx;
      y = yy;
      pts.push([x, y, z]);
    }
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG;
      const [px, py, pz] = pts[i];
      const nx = pts[Math.min(SEG, i + 1)], pv = pts[Math.max(0, i - 1)];
      // Ribbon across the strand, facing away from the body.
      const tx = nx[0] - pv[0], ty = nx[1] - pv[1], tz = nx[2] - pv[2];
      // Side vector: horizontal, made perpendicular to the strand.
      let sx = 1, sy = 0, sz = 0;
      const tl = Math.hypot(tx, ty, tz) || 1;
      const dot = (sx * tx + sy * ty + sz * tz) / tl;
      sx -= (dot * tx) / tl;
      sy -= (dot * ty) / tl;
      sz -= (dot * tz) / tl;
      const sl = Math.hypot(sx, sy, sz) || 1;
      const hw = w0 * (1 - t * 0.65);
      // Colour: deeper at the roots, a caramel fade to the ends, glints along the waves.
      const fade = Math.min(1, Math.max(0, (t - 0.35) / 0.6)) ** 1.3;
      const glint = 1 + 0.18 * Math.max(0, Math.sin(t * freq * Math.PI * 2 + cph + 1.2)) - 0.12 * (1 - Math.min(1, t * 6));
      const r = (base.r + (tip.r - base.r) * fade) * shade * glint, g = (base.g + (tip.g - base.g) * fade) * shade * glint, b = (base.b + (tip.b - base.b) * fade) * shade * glint;
      const wt = weights(py);
      for (const s of [-1, 1]) {
        P.push(px + (sx / sl) * hw * s, py + (sy / sl) * hw * s, pz + (sz / sl) * hw * s);
        const nl = Math.hypot(px * 0.5, 0.15, -1);
        Nn.push((px * 0.5) / nl, 0.15 / nl, -1 / nl);
        C.push(r, g, b);
        A.push(t);
        SI.push(wt[0], wt[2], 0, 0);
        SW.push(wt[1], wt[3], 0, 0);
      }
    }
    for (let i = 0; i < SEG; i++) {
      const a = base0 + i * 2;
      I.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
    base0 += (SEG + 1) * 2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(Nn, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute("aStr", new THREE.Float32BufferAttribute(A, 1));
  g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(SI, 4));
  g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(SW, 4));
  g.setIndex(I);
  return g;
}

/**
 * The strands' material, with its own motion: uHair = (time, trail back (m), swing sideways (m), breeze).
 * Offsets grow with the square of the way down a strand, so the roots stay put and the ends move most.
 */
export function wavesMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0, side: THREE.DoubleSide });
  const U = { value: new THREE.Vector4(0, 0, 0, 0) };
  m.userData.uHair = U;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHair = U;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aStr;\nuniform vec4 uHair;\nvarying float vStr;")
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
      .replace("#include <common>", "#include <common>\nvarying float vStr;")
      // A sheen band along the hair (anisotropic-looking highlight) and soft darkening at the roots.
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
diffuseColor.rgb *= 0.78 + 0.22 * smoothstep(0.0, 0.12, vStr);`,
      );
  };
  m.customProgramCacheKey = () => "urbanpulse-waves";
  return m;
}
