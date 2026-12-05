/** Small geometry and material helpers shared by the procedural city-life layers. */
import * as THREE from "three";
import { mergeParts } from "./vehicles";

export type Part = THREE.BufferGeometry;

/** Paint a geometry with a flat vertex colour (non-indexed, uv dropped so parts merge). */
export function tint(g: Part, c: THREE.ColorRepresentation): Part {
  const geo = g.index ? g.toNonIndexed() : g;
  const col = new THREE.Color(c);
  const n = geo.getAttribute("position").count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3);
  geo.setAttribute("color", new THREE.BufferAttribute(a, 3));
  geo.deleteAttribute("uv");
  return geo;
}
export const at = (g: Part, x: number, y: number, z: number) => (g.translate(x, y, z), g);

/** Soft round sprite texture without a canvas (works everywhere). */
export function softTexture(size = 64, hard = 0) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size - 0.5;
      const dy = (y + 0.5) / size - 0.5;
      const r = Math.min(1, Math.hypot(dx, dy) * 2);
      const a = Math.max(0, 1 - r) ** (hard ? 0.6 : 1.8);
      const i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(a * 255);
    }
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.needsUpdate = true;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  return t;
}

const POSTER_FONTS = ["64px Anton", "64px 'Bebas Neue'", "64px 'Great Vibes'", "700 64px 'Playfair Display'", "600 64px Inter"];

/** Draw a texture on a 2D canvas (null where there is no DOM, e.g. tests). */
export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (!g) return null;
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  // Redraw once the poster web fonts have arrived.
  const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
  if (fonts) {
    Promise.all(POSTER_FONTS.map((f) => fonts.load(f).catch(() => [])))
      .then(() => {
        g.clearRect(0, 0, w, h);
        draw(g, w, h);
        t.needsUpdate = true;
      })
      .catch(() => {});
  }
  return t;
}

export const vmat = (rough = 0.7, metal = 0.1) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal });
export const glowMat = () => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

export const SKIN = ["#d9a77e", "#b9825b", "#8d5a3c", "#f0c9a5"];
export const GEAR = ["#e8261c", "#f2c230", "#2fa3a0", "#2f5f9e", "#ff7a2f", "#7d4fa3"];

/** A simple standing figure, about 1.1 m (scaled up where needed). */
export function person(shirt: string, helmet?: string): THREE.BufferGeometry {
  const parts: Part[] = [
    tint(at(new THREE.CylinderGeometry(0.2, 0.24, 0.75, 6), 0, 0.38, 0), shirt),
    tint(at(new THREE.SphereGeometry(0.17, 8, 6), 0, 0.92, 0), SKIN[Math.floor(Math.random() * SKIN.length)]),
  ];
  if (helmet) parts.push(tint(at(new THREE.SphereGeometry(0.2, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.97, 0), helmet));
  return mergeParts(parts);
}

/** A seated figure (on a log, bench or harness): torso, head, thighs forward, shins down. */
export function seated(shirt: string, trousers = "#3a3f4a"): THREE.BufferGeometry {
  const skin = SKIN[Math.floor(Math.random() * SKIN.length)];
  const thigh = (x: number) => tint(at(new THREE.BoxGeometry(0.17, 0.16, 0.5), x, 0.08, 0.22), trousers);
  const shin = (x: number) => tint(at(new THREE.BoxGeometry(0.15, 0.48, 0.15), x, -0.16, 0.44), trousers);
  return mergeParts([
    tint(at(new THREE.CylinderGeometry(0.19, 0.23, 0.62, 6), 0, 0.42, 0), shirt),
    tint(at(new THREE.SphereGeometry(0.16, 8, 6), 0, 0.88, 0), skin),
    thigh(-0.11), thigh(0.11), shin(-0.11), shin(0.11),
  ]);
}

/** Ground-height sampler over a rectangle (raycast once, then bilinear lookups). */
export class HeightGrid {
  private h: Float32Array;
  private nx: number;
  private nz: number;
  constructor(sample: (x: number, z: number) => number | null, private x0: number, private z0: number, x1: number, z1: number, private step = 1, fallback = 0) {
    this.nx = Math.max(2, Math.ceil((x1 - x0) / step) + 1);
    this.nz = Math.max(2, Math.ceil((z1 - z0) / step) + 1);
    this.h = new Float32Array(this.nx * this.nz);
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) this.h[j * this.nx + i] = sample(x0 + i * step, z0 + j * step) ?? fallback;
  }
  at(x: number, z: number) {
    const fx = THREE.MathUtils.clamp((x - this.x0) / this.step, 0, this.nx - 1.001);
    const fz = THREE.MathUtils.clamp((z - this.z0) / this.step, 0, this.nz - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const H = (a: number, b: number) => this.h[b * this.nx + a];
    return (H(i, j) * (1 - u) + H(i + 1, j) * u) * (1 - v) + (H(i, j + 1) * (1 - u) + H(i + 1, j + 1) * u) * v;
  }
}
