/**
 * The visitor's character, modelled on Waris: a stocky build about 1.76 m
 * tall, round face with a short dark beard, swept-up hair, aviator
 * sunglasses, a rust-brown bomber jacket over a black tee, black jeans, black
 * sneakers with red laces and a steel watch on the left wrist.
 *
 * Rig: hips → spine → chest → neck → head, two-segment arms and legs, feet.
 * Modelled with turned (lathe) profiles for muscle-shaped limbs, a sculpted
 * skull, fingers, a ribbed bomber with zips and seams, belted denim and
 * proper sneakers. One shared shader gives every vertex its own roughness and
 * metalness, fine fabric weave, denim twill and a warm skin rim light.
 * Each joint's parts are merged into one vertex-coloured mesh (about 18 draw
 * calls a figure), so a dozen figures can play in the sports park. Motion is
 * procedural: idle breathing, walk/run cycles, jump, wave, dance, sit, phone,
 * driving and riding poses, a basketball shot, a racket swing and a kick,
 * blended smoothly. The same rig in bronze is the statue in Central Park.
 */
import * as THREE from "three";
import { at, tint } from "./parts";
import { mergeParts } from "./vehicles";

export type AvatarState = "idle" | "walk" | "run" | "jump" | "wave" | "dance" | "sit" | "drive" | "bike" | "pockets" | "phone" | "shoot" | "swing" | "kick";

export interface AvatarLook {
  skin: string;
  hair: string;
  beard: string;
  jacket: string;
  trim: string;
  tee: string;
  jeans: string;
  shoes: string;
  laces: string;
  sole: string;
  glasses: boolean;
  beardOn: boolean;
}

/** Waris, from his photos. */
export const WARIS: AvatarLook = {
  skin: "#b47a52",
  hair: "#221610",
  beard: "#1a120d",
  jacket: "#8e4a26",
  trim: "#5e2e16",
  tee: "#121316",
  jeans: "#17181c",
  shoes: "#18191c",
  laces: "#d6252b",
  sole: "#3b3c40",
  glasses: true,
  beardOn: true,
};

type Pose = Record<string, [number, number, number]>;

/* ------------------------------------------------------------ surfaces */

/**
 * Each vertex carries a surface: roughness, metalness and a "cloth" value the
 * shader turns into fine weave (or denim twill, or skin warmth), so a whole
 * figure still draws as one mesh per joint.
 */
export type Surf = [rough: number, metal: number, cloth: number];
const SKIN: Surf = [0.5, 0, -1];
const HAIR: Surf = [0.62, 0, 0.55];
const NYLON: Surf = [0.4, 0, 0.45];
const RIB: Surf = [0.92, 0, 0.9];
const COTTON: Surf = [0.94, 0, 0.6];
const DENIM: Surf = [0.9, 0, 1];
const LEATHER: Surf = [0.42, 0, 0.15];
const RUBBER: Surf = [0.82, 0, 0.25];
const STEEL: Surf = [0.22, 1, 0];
const LENS: Surf = [0.06, 0.7, 0];

export function paint(g: THREE.BufferGeometry, c: string, s: Surf) {
  const geo = tint(g, c);
  const n = geo.getAttribute("position").count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set(s, i * 3);
  geo.setAttribute("surf", new THREE.BufferAttribute(a, 3));
  return geo;
}

export function mergeSurf(parts: THREE.BufferGeometry[]) {
  const out = mergeParts(parts);
  let n = 0;
  for (const p of parts) n += p.getAttribute("position").count;
  const a = new Float32Array(n * 3);
  let o = 0;
  for (const p of parts) {
    const s = p.getAttribute("surf");
    const k = p.getAttribute("position").count * 3;
    if (s) a.set(s.array as Float32Array, o);
    else a.fill(0.7, o, o + k);
    o += k;
  }
  out.setAttribute("surf", new THREE.BufferAttribute(a, 3));
  return out;
}

let SHARED: THREE.MeshStandardMaterial | null = null;
/** One material for every figure: per-vertex roughness/metal, procedural weave, denim twill and skin warmth. */
export function figureMaterial() {
  if (SHARED) return SHARED;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 surf;\nvarying vec3 vSurf;\nvarying vec3 vLoc;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSurf = surf;\nvLoc = position;");
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vSurf;
varying vec3 vLoc;
float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z);
}`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
{
  float cloth = vSurf.z;
  if (cloth > 0.0) {
    // Fabric: soft mottling plus a fine weave; denim gets a diagonal twill.
    float mott = n3(vLoc * 38.0) * 0.6 + n3(vLoc * 110.0) * 0.4;
    float weave = sin(vLoc.x * 1500.0) * sin(vLoc.y * 1500.0);
    float twill = cloth > 0.95 ? sin((vLoc.x + vLoc.y + vLoc.z) * 900.0) : 0.0;
    diffuseColor.rgb *= 1.0 + cloth * ((mott - 0.5) * 0.22 + weave * 0.035 + twill * 0.07);
  } else if (cloth < 0.0) {
    // Skin: gentle tone variation (cheeks, knuckles).
    float v = n3(vLoc * 60.0);
    diffuseColor.rgb *= vec3(1.0 + (v - 0.5) * 0.08, 1.0 + (v - 0.5) * 0.05, 1.0 + (v - 0.5) * 0.05);
  }
}`,
      )
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = vSurf.x;")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = vSurf.y;")
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
if (vSurf.z < 0.0) {
  // Light bleeding through skin at grazing angles (cheap subsurface look).
  float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.0);
  totalEmissiveRadiance += diffuseColor.rgb * vec3(0.55, 0.22, 0.14) * rim * 0.35;
}`,
      );
  };
  SHARED = m;
  return m;
}

/* ----------------------------------------------------------- the figure */

export class Avatar {
  root = new THREE.Group();
  state: AvatarState = "idle";
  private j: Record<string, THREE.Object3D> = {};
  private headMesh: THREE.Object3D | null = null;
  private phase = 0;
  private t = 0;
  private act = 0;
  private hipY = 0.97;
  private speed = 0;
  private turn = 0;
  private lean = 0;
  private seed = Math.random() * 100;

  constructor(opts: { look?: Partial<AvatarLook>; material?: THREE.Material; scale?: number; detail?: "hero" | "crowd" } = {}) {
    const L = { ...WARIS, ...opts.look };
    const hero = opts.detail === "hero";
    const q = (n: number) => Math.max(6, Math.round(n * (hero ? 1 : 0.6)));
    const mat = opts.material ?? figureMaterial();
    const parts: Record<string, THREE.BufferGeometry[]> = {};
    const J = (name: string, parent: THREE.Object3D, x: number, y: number, z: number) => {
      const o = new THREE.Group();
      o.name = name;
      o.position.set(x, y, z);
      parent.add(o);
      this.j[name] = o;
      parts[name] = [];
      return o;
    };
    /** Add a geometry to a joint: scaled, rotated (x, then z), then moved. */
    const add = (joint: string, g: THREE.BufferGeometry, c: string, s: Surf, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0, ry = 0) => {
      g.scale(sx, sy, sz);
      if (rx) g.rotateX(rx);
      if (rz) g.rotateZ(rz);
      if (ry) g.rotateY(ry);
      parts[joint].push(paint(at(g, x, y, z), c, s));
    };
    const sph = (r: number, w = 18, h = 12) => new THREE.SphereGeometry(r, q(w), q(h));
    /** A turned shape around y from [radius, y] points (top to bottom works too). */
    const lathe = (pts: [number, number][], seg = 20) => {
      // Lathe faces point outward only when the profile runs bottom to top.
      const p = pts[0][1] > pts[pts.length - 1][1] ? [...pts].reverse() : pts;
      return new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), q(seg));
    };
    /** Organic limb hanging down from its joint: [radius, depth] profile, capped. */
    const limb = (joint: string, prof: [number, number][], c: string, s: Surf, sx = 1, sz = 1) => {
      add(joint, lathe(prof.map(([r, d]) => [r, -d] as [number, number]), 16), c, s, 0, 0, 0, sx, 1, sz);
      const top = prof[0], end = prof[prof.length - 1];
      add(joint, sph(top[0], 16, 8), c, s, 0, -top[1], 0, sx, 0.8, sz);
      add(joint, sph(end[0], 14, 8), c, s, 0, -end[1], 0, sx, 0.7, sz);
    };

    /* Pelvis, belt and jeans (black denim, gold stitching). */
    const hips = J("hips", this.root, 0, this.hipY, 0);
    add("hips", sph(0.18, 22, 14), L.jeans, DENIM, 0, -0.035, 0, 1.08, 0.68, 0.84);
    add("hips", lathe([[0.194, 0.075], [0.198, 0.03], [0.19, 0.0]], 24), "#141416", LEATHER, 0, 0, 0, 1, 1, 0.86); // belt
    add("hips", new THREE.BoxGeometry(0.06, 0.042, 0.012), "#b9bcc0", STEEL, 0, 0.052, 0.165); // buckle
    for (const x of [-0.12, -0.05, 0.05, 0.12]) add("hips", new THREE.BoxGeometry(0.012, 0.05, 0.008), L.jeans, DENIM, x, 0.05, x * 0.2 + 0.158 - Math.abs(x) * 0.25);
    add("hips", new THREE.BoxGeometry(0.004, 0.11, 0.004), "#9b7a3a", COTTON, 0.018, -0.03, 0.155); // fly stitch
    for (const s of [-1, 1]) {
      add("hips", new THREE.TorusGeometry(0.06, 0.0035, 4, q(14), Math.PI / 2), "#9b7a3a", COTTON, s * 0.1, 0.02, 0.135, 1, 1, 1, 0, s > 0 ? Math.PI : -Math.PI / 2); // front pocket curve
      add("hips", new THREE.BoxGeometry(0.1, 0.11, 0.006), L.jeans, DENIM, s * 0.09, -0.04, -0.142, 1, 1, 1, 0.25); // back pocket
      add("hips", new THREE.BoxGeometry(0.1, 0.004, 0.008), "#9b7a3a", COTTON, s * 0.09, 0.012, -0.13, 1, 1, 1, 0.25);
    }
    for (const s of [-1, 1]) {
      const side = s < 0 ? "L" : "R";
      J("thigh" + side, hips, s * 0.1, -0.05, 0);
      limb("thigh" + side, [[0.104, 0], [0.112, 0.07], [0.104, 0.18], [0.088, 0.32], [0.074, 0.43]], L.jeans, DENIM, 1, 0.98);
      add("thigh" + side, new THREE.BoxGeometry(0.003, 0.4, 0.004), "#2a2a2e", COTTON, s * 0.1, -0.22, 0); // outseam
      J("shin" + side, this.j["thigh" + side], 0, -0.43, 0);
      add("shin" + side, sph(0.062, 12, 8), L.jeans, DENIM, 0, -0.01, 0.03, 1.1, 0.9, 0.9); // knee
      limb("shin" + side, [[0.072, 0], [0.076, 0.1], [0.07, 0.22], [0.068, 0.34], [0.07, 0.37]], L.jeans, DENIM);
      add("shin" + side, lathe([[0.074, -0.335], [0.076, -0.36], [0.074, -0.385]], 16), L.jeans, DENIM); // turned-up hem
      J("foot" + side, this.j["shin" + side], 0, -0.42, 0);
      const f = "foot" + side;
      // Sneaker: shaped two-tone sole with toe spring, padded upper, tongue, criss-cross laces, heel tab.
      const sole = new THREE.Shape();
      sole.moveTo(-0.1, 0);
      sole.lineTo(0.17, 0);
      sole.quadraticCurveTo(0.215, 0.005, 0.205, 0.035);
      sole.lineTo(-0.105, 0.035);
      sole.quadraticCurveTo(-0.125, 0.018, -0.1, 0);
      const sg = new THREE.ExtrudeGeometry(sole, { depth: 0.112, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: q(10) });
      sg.translate(0, 0, -0.056);
      sg.rotateY(-Math.PI / 2);
      add(f, sg, L.sole, RUBBER, 0, -0.085, 0.04);
      add(f, new THREE.BoxGeometry(0.118, 0.012, 0.3), "#e8e8e8", RUBBER, 0, -0.052, 0.045); // midsole stripe
      add(f, sph(0.06, 16, 10), L.shoes, LEATHER, 0, -0.03, 0.15, 0.98, 0.62, 1.15); // toe box
      add(f, new THREE.BoxGeometry(0.114, 0.075, 0.2), L.shoes, LEATHER, 0, -0.012, 0.01);
      add(f, sph(0.058, 14, 10), L.shoes, LEATHER, 0, -0.005, -0.07, 1.0, 1.05, 0.85); // heel counter
      add(f, new THREE.BoxGeometry(0.03, 0.05, 0.014), L.shoes, LEATHER, 0, 0.04, -0.12, 1, 1, 1, -0.2); // heel tab
      add(f, new THREE.BoxGeometry(0.07, 0.016, 0.12), L.shoes, NYLON, 0, 0.03, 0.06, 1, 1, 1, -0.35); // tongue
      for (let k = 0; k < 4; k++) {
        const z = 0.1 - k * 0.028, y = 0.012 + k * 0.01;
        for (const d of [-1, 1]) add(f, new THREE.BoxGeometry(0.062, 0.006, 0.006), L.laces, COTTON, 0, y, z, 1, 1, 1, -0.35, 0, d * 0.45);
      }
      add(f, new THREE.BoxGeometry(0.004, 0.03, 0.09), "#c9c9c9", LEATHER, s * 0.058, -0.02, 0.05, 1, 1, 1, 0.3); // side stripe
    }

    /* Torso: bomber jacket open over a black tee; a solid, stocky build. */
    J("spine", hips, 0, 0.08, 0);
    add("spine", lathe([[0.2, -0.05], [0.205, 0.0], [0.212, 0.08], [0.22, 0.16], [0.226, 0.24]], 26), L.jacket, NYLON, 0, 0, 0.005, 1.1, 1, 0.88);
    add("spine", sph(0.19, 22, 14), L.tee, COTTON, 0, 0.1, 0.04, 1.02, 0.78, 0.8); // belly under the tee
    for (let k = 0; k < 4; k++) add("spine", lathe([[0.206, -0.06 + k * 0.016], [0.211, -0.052 + k * 0.016], [0.206, -0.045 + k * 0.016]], 26), L.trim, RIB, 0, 0, 0.005, 1.1, 1, 0.89); // ribbed hem
    J("chest", this.j.spine, 0, 0.24, 0);
    add("chest", lathe([[0.226, -0.02], [0.236, 0.06], [0.24, 0.13], [0.225, 0.2], [0.17, 0.27], [0.1, 0.3]], 28), L.jacket, NYLON, 0, 0, 0, 1.12, 1, 0.82);
    add("chest", sph(0.13, 16, 10), L.jacket, NYLON, 0, 0.12, 0.1, 1.45, 0.75, 0.55); // pecs fill out the front
    add("chest", new THREE.BoxGeometry(0.12, 0.33, 0.03), L.tee, COTTON, 0, 0.1, 0.17);
    add("chest", new THREE.TorusGeometry(0.056, 0.008, 6, q(18), Math.PI), L.tee, RIB, 0, 0.27, 0.11, 1, 0.7, 1, -1.2); // tee neckline
    for (const s of [-1, 1]) {
      add("chest", new THREE.BoxGeometry(0.016, 0.46, 0.012), "#2a1810", NYLON, s * 0.068, 0.04, 0.178); // zip tapes
      add("chest", new THREE.BoxGeometry(0.006, 0.46, 0.006), "#8a8d92", STEEL, s * 0.06, 0.04, 0.184); // teeth
      add("chest", new THREE.BoxGeometry(0.11, 0.012, 0.024), "#2a1810", NYLON, s * 0.135, -0.04, 0.162, 1, 1, 1, 0, s * 0.9); // welt pockets
      add("chest", new THREE.BoxGeometry(0.004, 0.2, 0.004), "#3c1f10", COTTON, s * 0.12, 0.1, 0.168); // panel seams
    }
    add("chest", new THREE.BoxGeometry(0.42, 0.004, 0.004), "#3c1f10", COTTON, 0, 0.19, -0.17); // back yoke seam
    for (let k = 0; k < 3; k++) add("chest", new THREE.CylinderGeometry(0.098 - k * 0.003, 0.108 - k * 0.003, 0.04, q(22), 1, true), k === 1 ? L.trim : L.jacket, RIB, 0, 0.3 + k * 0.035, -0.008); // rib collar
    J("neck", this.j.chest, 0, 0.3, 0);
    add("neck", lathe([[0.07, -0.02], [0.064, 0.05], [0.06, 0.1]], 16), L.skin, SKIN);
    add("neck", sph(0.045, 10, 8), L.skin, SKIN, 0, 0.03, 0.04, 0.8, 0.6, 0.5); // throat

    /* Head: sculpted skull, full cheeks, short beard, swept-up hair, aviators. */
    const head = J("head", this.j.neck, 0, 0.1, 0.008);
    this.headMesh = head;
    const skull = sph(0.105, 36, 28);
    {
      const pos = skull.getAttribute("position");
      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const ny = y / 0.105;
        if (ny < 0) x *= 1 - 0.12 * -ny; // narrower jaw
        if (ny < -0.55 && z > 0) z += 0.012 * (-ny - 0.55) * 2.2; // chin forward
        if (z < 0) z *= 0.9; // flatter back
        if (ny > -0.1 && ny < 0.35 && z > 0.04) x *= 1.04; // cheekbones
        pos.setXYZ(i, x * 0.97, y * 1.1, z);
      }
      skull.computeVertexNormals();
    }
    add("head", skull, L.skin, SKIN, 0, 0.075, 0);
    add("head", sph(0.085, 24, 16), L.skin, SKIN, 0, 0.03, 0.022, 1.08, 0.8, 1.0); // cheeks and jaw mass
    if (L.beardOn) {
      add("head", new THREE.SphereGeometry(0.09, q(28), q(18), 0, Math.PI * 2, Math.PI * 0.46, Math.PI * 0.54), L.beard, HAIR, 0, 0.028, 0.028, 1.07, 0.88, 1.05);
      add("head", sph(0.02, 10, 8), L.beard, HAIR, 0, -0.03, 0.104, 1.6, 0.9, 0.9); // chin tuft
      add("head", new THREE.TorusGeometry(0.026, 0.006, 6, q(14), Math.PI), L.beard, HAIR, 0, 0.044, 0.104, 1.1, 0.7, 1, 0, Math.PI); // moustache
      for (const s of [-1, 1]) add("head", new THREE.BoxGeometry(0.013, 0.055, 0.05), L.beard, HAIR, s * 0.094, 0.065, 0.018); // sideburns
    }
    // Hair: a cap plus clumps swept up and back.
    add("head", new THREE.SphereGeometry(0.112, q(30), q(14), 0, Math.PI * 2, 0, Math.PI * 0.48), L.hair, HAIR, 0, 0.1, -0.01, 0.97, 0.82, 1.05);
    const clumps: [number, number, number, number, number][] = [
      [0, 0.18, 0.055, 1.3, 0.3], [-0.035, 0.178, 0.045, 1.0, 0.45], [0.035, 0.178, 0.045, 1.0, 0.2],
      [-0.06, 0.168, 0.02, 0.9, 0.6], [0.06, 0.168, 0.02, 0.9, 0.1], [0, 0.188, 0.015, 1.2, 0.4],
      [-0.025, 0.185, -0.02, 1.0, 0.5], [0.025, 0.183, -0.025, 1.0, 0.3], [0, 0.17, -0.06, 1.1, 0.35],
    ];
    for (const [x, y, z, s, sh] of clumps) {
      const g = sph(0.036 * s, 12, 8);
      g.scale(1.1, 0.55, 1.5);
      g.rotateX(-0.5 - sh * 0.3);
      const c = new THREE.Color(L.hair).multiplyScalar(0.85 + sh * 0.4).getStyle();
      add("head", g, c, HAIR, x, y, z);
    }
    // Nose: bridge, tip and nostrils; lips; brow ridge.
    add("head", new THREE.BoxGeometry(0.018, 0.04, 0.022), L.skin, SKIN, 0, 0.082, 0.1, 1, 1, 1, -0.25);
    add("head", sph(0.017, 12, 10), L.skin, SKIN, 0, 0.06, 0.113, 1.25, 0.85, 0.9);
    for (const s of [-1, 1]) add("head", sph(0.011, 8, 6), L.skin, SKIN, s * 0.014, 0.055, 0.106, 1, 0.8, 0.9);
    add("head", sph(0.016, 12, 8), "#7a4434", SKIN, 0, 0.034, 0.104, 1.9, 0.45, 0.6); // lower lip
    add("head", sph(0.015, 12, 8), "#6b3b2c", SKIN, 0, 0.041, 0.105, 1.8, 0.35, 0.55); // upper lip
    add("head", new THREE.BoxGeometry(0.1, 0.014, 0.02), L.skin, SKIN, 0, 0.118, 0.094); // brow ridge
    for (const s of [-1, 1]) {
      add("head", sph(0.026, 12, 10), L.skin, SKIN, s * 0.101, 0.07, -0.006, 0.4, 1.05, 0.78); // ears
      add("head", new THREE.TorusGeometry(0.018, 0.004, 4, q(12), Math.PI * 1.4), L.skin, SKIN, s * 0.108, 0.072, -0.004, 1, 1.2, 1, 0, 0, s * Math.PI / 2);
      add("head", new THREE.BoxGeometry(0.042, 0.009, 0.012), L.hair, HAIR, s * 0.036, 0.128, 0.1, 1, 1, 1, 0, s * -0.14); // brows
      if (L.glasses) {
        // Teardrop aviator lenses with gradient tint, thin steel rims and arms.
        add("head", sph(0.028, 16, 12), "#2b2a2c", LENS, s * 0.037, 0.096, 0.108, 1.15, 0.95, 0.22, 0, s * 0.18);
        add("head", new THREE.TorusGeometry(0.03, 0.0022, 6, q(24)), "#cfd2d6", STEEL, s * 0.037, 0.096, 0.11, 1.12, 0.94, 1, 0, s * 0.18);
        add("head", new THREE.BoxGeometry(0.003, 0.003, 0.115), "#cfd2d6", STEEL, s * 0.09, 0.101, 0.05);
        add("head", sph(0.005, 6, 4), "#cfd2d6", STEEL, s * 0.016, 0.086, 0.118); // nose pads
      } else {
        add("head", sph(0.012, 10, 8), "#f2efe8", SKIN, s * 0.036, 0.098, 0.098, 1.3, 0.8, 0.5); // eyes
        add("head", sph(0.0065, 8, 6), "#2a1a10", LENS, s * 0.036, 0.098, 0.104);
      }
    }
    if (L.glasses) {
      add("head", new THREE.BoxGeometry(0.026, 0.0028, 0.004), "#cfd2d6", STEEL, 0, 0.106, 0.116);
      add("head", new THREE.BoxGeometry(0.02, 0.0028, 0.004), "#cfd2d6", STEEL, 0, 0.118, 0.114);
    }

    /* Arms: puffed bomber sleeves with ribbed cuffs, a zip pocket on the left sleeve, steel watch. */
    for (const s of [-1, 1]) {
      const side = s < 0 ? "L" : "R";
      J("shoulder" + side, this.j.chest, s * 0.225, 0.2, -0.01);
      add("shoulder" + side, sph(0.084, 16, 12), L.jacket, NYLON, 0, -0.005, 0, 1.05, 0.95, 1);
      J("arm" + side, this.j["shoulder" + side], 0, 0, 0);
      limb("arm" + side, [[0.074, 0], [0.078, 0.08], [0.072, 0.2], [0.064, 0.3]], L.jacket, NYLON);
      add("arm" + side, new THREE.TorusGeometry(0.066, 0.004, 4, q(16)), new THREE.Color(L.jacket).multiplyScalar(0.8).getStyle(), NYLON, 0, -0.29, 0, 1, 1, 1, Math.PI / 2); // elbow crease
      if (s < 0) {
        add("armL", new THREE.BoxGeometry(0.004, 0.07, 0.04), "#2a1810", NYLON, -0.077, -0.1, 0.0); // sleeve pocket zip
        add("armL", new THREE.BoxGeometry(0.004, 0.012, 0.012), "#8a8d92", STEEL, -0.079, -0.065, 0.0);
      }
      J("fore" + side, this.j["arm" + side], 0, -0.31, 0);
      limb("fore" + side, [[0.064, 0], [0.066, 0.06], [0.058, 0.16], [0.052, 0.21]], L.jacket, NYLON);
      for (let k = 0; k < 3; k++) add("fore" + side, lathe([[0.053, -0.215 - k * 0.016], [0.056, -0.222 - k * 0.016], [0.053, -0.23 - k * 0.016]], 16), L.trim, RIB);
      add("fore" + side, lathe([[0.034, -0.26], [0.032, -0.29]], 12), L.skin, SKIN); // wrist
      if (s < 0) {
        add("foreL", new THREE.CylinderGeometry(0.037, 0.037, 0.02, q(18)), "#b9bcc0", STEEL, 0, -0.27, 0);
        add("foreL", new THREE.CylinderGeometry(0.021, 0.021, 0.012, q(20)), "#c9ccd0", STEEL, -0.04, -0.27, 0, 1, 1, 1, 0, Math.PI / 2);
        add("foreL", new THREE.CylinderGeometry(0.017, 0.017, 0.002, q(20)), "#14202e", LENS, -0.047, -0.27, 0, 1, 1, 1, 0, Math.PI / 2);
      }
      // Hand: palm, four slightly curled fingers and a thumb.
      J("hand" + side, this.j["fore" + side], 0, -0.29, 0);
      const h = "hand" + side;
      add(h, sph(0.042, 14, 10), L.skin, SKIN, 0, -0.045, 0.004, 0.95, 1.2, 0.45);
      if (hero) {
        [-0.024, -0.008, 0.008, 0.024].forEach((x, i) => {
          const len = [0.04, 0.046, 0.044, 0.036][i];
          add(h, new THREE.CapsuleGeometry(0.0085, len, 3, 8), L.skin, SKIN, x * s * -1, -0.1 - len / 2, 0.006, 1, 1, 1, 0.18);
          add(h, new THREE.CapsuleGeometry(0.008, len * 0.7, 3, 8), L.skin, SKIN, x * s * -1, -0.13 - len, 0.02, 1, 1, 1, 0.55);
        });
        add(h, new THREE.CapsuleGeometry(0.01, 0.035, 3, 8), L.skin, SKIN, s * 0.04, -0.06, 0.025, 1, 1, 1, 0.5, s * 0.6);
      } else {
        add(h, sph(0.038, 10, 8), L.skin, SKIN, 0, -0.11, 0.012, 0.95, 1.0, 0.5); // mitten fingers
        add(h, new THREE.CylinderGeometry(0.012, 0.012, 0.05, 8), L.skin, SKIN, s * 0.04, -0.06, 0.022, 1, 1, 1, 0, s * 0.5);
      }
    }

    for (const name in parts) {
      if (!parts[name].length) continue;
      const m = new THREE.Mesh(mergeSurf(parts[name]), mat);
      m.castShadow = true;
      this.j[name].add(m);
      if (name === "head") this.headMesh = m;
    }
    if (opts.scale) this.root.scale.setScalar(opts.scale);
  }

  /** Hide the head (first-person views). */
  set headVisible(v: boolean) {
    if (this.headMesh) this.headMesh.visible = v;
  }

  /** Attach something (a racket, a ball) to a joint, e.g. "handR". */
  attach(joint: string, o: THREE.Object3D) {
    this.j[joint]?.add(o);
  }

  /** Jump straight to a state (no blend), e.g. for the statue. */
  hold(state: AvatarState) {
    this.state = state;
    this.apply(this.target(state), 1);
  }

  /** Restart one-shot actions (shot, swing, kick). */
  trigger(state: AvatarState) {
    this.state = state;
    this.act = 0;
  }

  /**
   * Advance the animation. speed: ground speed (m/s); turn: yaw rate (rad/s),
   * used to lean into corners and look where you're turning.
   */
  update(dt: number, state: AvatarState, speed = 0, turn = 0) {
    this.t += dt;
    this.act += dt;
    this.state = state;
    this.speed += (speed - this.speed) * Math.min(1, dt * 6);
    this.turn += (turn - this.turn) * Math.min(1, dt * 5);
    // Stride lengthens with speed, so cadence rises more slowly than speed (like people).
    const stride = state === "run" ? 1.7 + this.speed * 0.16 : 1.25 + this.speed * 0.12;
    if (state === "walk" || state === "run") this.phase += ((this.speed * dt) / stride) * Math.PI * 2;
    const lean = state === "run" || state === "walk" ? THREE.MathUtils.clamp(-this.turn * this.speed * 0.025, -0.25, 0.25) : 0;
    this.lean += (lean - this.lean) * Math.min(1, dt * 6);
    this.apply(this.target(state), 1 - Math.exp(-dt * (state === "walk" || state === "run" ? 14 : 9)));
  }

  private apply(p: Pose, k: number) {
    // Lean into corners from the feet up.
    this.root.rotation.z += (this.lean - this.root.rotation.z) * k;
    for (const name in this.j) {
      const o = this.j[name];
      const r = p[name] ?? [0, 0, 0];
      o.rotation.x += (r[0] - o.rotation.x) * k;
      o.rotation.y += (r[1] - o.rotation.y) * k;
      o.rotation.z += (r[2] - o.rotation.z) * k;
    }
    const h = p.__hip ?? [0, this.hipY, 0];
    const hips = this.j.hips;
    hips.position.y += (h[1] - hips.position.y) * k;
    hips.position.z += (h[2] - hips.position.z) * k;
  }

  private target(state: AvatarState): Pose {
    const t = this.t + this.seed, φ = this.phase, a = this.act;
    const breathe = Math.sin(t * 1.6) * 0.025;
    // Idle: weight shifts from leg to leg every few seconds; glances around now and then.
    const shift = Math.sin(t * 0.35) * 0.5 + Math.sin(t * 0.13) * 0.5;
    const glance = Math.sin(t * 0.23) * Math.max(0, Math.sin(t * 0.11)) * 0.45;
    const p: Pose = {
      hips: [0, Math.sin(t * 0.4) * 0.04, shift * 0.045],
      spine: [breathe * 0.5, 0, -shift * 0.02],
      chest: [breathe - 0.02, glance * 0.25, -shift * 0.025],
      neck: [0, glance * 0.3, 0],
      head: [Math.sin(t * 0.3) * 0.05 - 0.03, glance * 0.5, shift * 0.03],
      shoulderL: [0, 0, breathe * 0.4],
      shoulderR: [0, 0, -breathe * 0.4],
      armL: [0.04, 0, 0.13 + shift * 0.02],
      armR: [0.04, 0, -0.13 + shift * 0.02],
      foreL: [-0.28, 0.25, 0],
      foreR: [-0.28, -0.25, 0],
      handL: [0.1, 0, 0.12],
      handR: [0.1, 0, -0.12],
      thighL: [-0.03, 0.08, 0.06 - shift * 0.05],
      thighR: [-0.03, -0.08, -0.06 - shift * 0.05],
      shinL: [0.06 + Math.max(0, -shift) * 0.12, 0, 0],
      shinR: [0.06 + Math.max(0, shift) * 0.12, 0, 0],
      footL: [-0.03, -0.12, -0.02],
      footR: [-0.03, 0.12, 0.02],
      __hip: [0, this.hipY - 0.008 - Math.abs(shift) * 0.012, 0],
    };
    switch (state) {
      case "walk":
      case "run": {
        // Gait: leg swing with knee flexion in swing, heel strike → toe off,
        // pelvis twist and drop, counter-rotating chest, arms swinging from the
        // shoulder with elbow bend, a steady head, and two bobs per stride.
        const run = state === "run";
        const v = this.speed;
        const k = run ? THREE.MathUtils.clamp((v - 3) / 4.5, 0, 1) : THREE.MathUtils.clamp(v / 1.8, 0.4, 1); // effort
        const A = run ? 0.62 + 0.3 * k : 0.38 + 0.1 * k;
        const s = Math.sin(φ), c = Math.cos(φ);
        // Knee: flexes in swing (leg moving forward), nearly straight at contact.
        const swingL = Math.max(0, c), swingR = Math.max(0, -c);
        const knee = run ? 1.25 + 0.55 * k : 0.9;
        p.thighL = [-A * s - (run ? 0.18 * k : 0), 0, 0.035];
        p.thighR = [A * s - (run ? 0.18 * k : 0), 0, -0.035];
        p.shinL = [0.06 + knee * swingL ** 1.3 + (run ? 0.25 : 0.05) * Math.max(0, -s) * (1 - swingL), 0, 0];
        p.shinR = [0.06 + knee * swingR ** 1.3 + (run ? 0.25 : 0.05) * Math.max(0, s) * (1 - swingR), 0, 0];
        // Ankle: toes up at heel strike, push-off at the back, toes clear in swing.
        p.footL = [0.25 * s - 0.15 * swingL - 0.05, 0, 0];
        p.footR = [-0.25 * s - 0.15 * swingR - 0.05, 0, 0];
        const arm = run ? 0.55 + 0.35 * k : 0.32 + 0.08 * k;
        p.shoulderL = [0, 0, 0];
        p.shoulderR = [0, 0, 0];
        p.armL = [arm * s, 0, run ? 0.2 : 0.11];
        p.armR = [-arm * s, 0, run ? -0.2 : -0.11];
        p.foreL = [run ? -1.4 - 0.25 * Math.max(0, s) : -0.32 - 0.3 * Math.max(0, s), run ? 0.25 : 0.15, 0];
        p.foreR = [run ? -1.4 - 0.25 * Math.max(0, -s) : -0.32 - 0.3 * Math.max(0, -s), run ? -0.25 : -0.15, 0];
        p.handL = run ? [0, 0, 0.3] : [0.15, 0, 0.1];
        p.handR = run ? [0, 0, -0.3] : [0.15, 0, -0.1];
        const lean = run ? 0.12 + 0.12 * k : 0.04;
        p.hips = [0, -s * (run ? 0.16 : 0.12), c * 0.04];
        p.spine = [lean * 0.6, s * 0.05, -c * 0.02];
        p.chest = [lean * 0.5, s * (run ? 0.2 : 0.14), 0];
        p.neck = [0, -s * 0.1, 0];
        p.head = [-lean * 0.9 - 0.02, -s * 0.06, c * 0.02];
        const bob = Math.abs(Math.cos(φ)) - 0.5;
        p.__hip = [0, this.hipY - (run ? 0.05 + 0.04 * k : 0.022) + bob * (run ? 0.07 : 0.035), 0];
        break;
      }
      case "jump":
        p.thighL = [-0.9, 0, 0.05];
        p.thighR = [-0.4, 0, -0.05];
        p.shinL = [1.4, 0, 0];
        p.shinR = [1.0, 0, 0];
        p.armL = [-0.6, 0, 0.5];
        p.armR = [-0.6, 0, -0.5];
        p.foreL = [-0.9, 0, 0];
        p.foreR = [-0.9, 0, 0];
        p.chest = [0.15, 0, 0];
        break;
      case "wave":
        p.armR = [0, 0, -2.75];
        p.foreR = [0, 0, -0.35 + Math.sin(t * 9) * 0.45];
        p.handR = [0, 0, Math.sin(t * 9) * 0.2];
        p.head = [0.05, -0.15, 0];
        p.chest = [0, -0.1, 0.04];
        break;
      case "dance": {
        const b = Math.sin(t * 7.5), b2 = Math.sin(t * 3.75);
        p.hips = [0, b2 * 0.3, b * 0.12];
        p.chest = [0.05, -b2 * 0.35, -b * 0.1];
        p.armL = [-1.2 - b * 0.5, 0, 0.9 + b2 * 0.4];
        p.armR = [-1.2 + b * 0.5, 0, -0.9 + b2 * 0.4];
        p.foreL = [-1.3, 0, 0];
        p.foreR = [-1.3, 0, 0];
        p.thighL = [-0.25 - Math.max(0, b) * 0.6, 0, 0.12];
        p.thighR = [-0.25 - Math.max(0, -b) * 0.6, 0, -0.12];
        p.shinL = [0.5 + Math.max(0, b) * 0.8, 0, 0];
        p.shinR = [0.5 + Math.max(0, -b) * 0.8, 0, 0];
        p.head = [Math.abs(b) * 0.15, b2 * 0.2, 0];
        p.__hip = [0, this.hipY - 0.1 + Math.abs(b) * 0.05, 0];
        break;
      }
      case "sit":
        p.thighL = [-1.5, 0, 0.12];
        p.thighR = [-1.5, 0, -0.12];
        p.shinL = [1.9, 0, 0];
        p.shinR = [1.6, 0, 0];
        p.armL = [-0.35, 0, 0.25];
        p.armR = [-0.35, 0, -0.25];
        p.foreL = [-0.9, 0, 0];
        p.foreR = [-0.9, 0, 0];
        p.chest = [0.1, 0, 0];
        p.__hip = [0, 0.17, -0.05];
        break;
      case "drive":
        p.thighL = [-1.4, 0, 0.1];
        p.thighR = [-1.4, 0, -0.1];
        p.shinL = [1.05, 0, 0];
        p.shinR = [1.05, 0, 0];
        p.footL = [-0.4, 0, 0];
        p.footR = [-0.4, 0, 0];
        p.spine = [-0.18, 0, 0];
        p.chest = [-0.05, 0, 0];
        p.armL = [-1.05, 0, 0.2];
        p.armR = [-1.05, 0, -0.2];
        p.foreL = [-0.55, 0, 0];
        p.foreR = [-0.55, 0, 0];
        p.head = [0.12, Math.sin(t * 0.35) * 0.12, 0];
        p.hips = [0, 0, 0];
        break;
      case "bike":
        p.thighL = [-1.1, 0, 0.2];
        p.thighR = [-1.1, 0, -0.2];
        p.shinL = [1.75, 0, 0];
        p.shinR = [1.75, 0, 0];
        p.footL = [-0.5, 0, 0];
        p.footR = [-0.5, 0, 0];
        p.spine = [0.45, 0, 0];
        p.chest = [0.35, 0, 0];
        p.armL = [-1.25, 0, 0.24];
        p.armR = [-1.25, 0, -0.24];
        p.foreL = [-0.35, 0, 0];
        p.foreR = [-0.35, 0, 0];
        p.head = [-0.55, 0, 0];
        p.hips = [0, 0, 0];
        break;
      case "pockets":
        // The statue: feet planted wide, hands pushed into the front pockets, chin up.
        p.thighL = [0, 0, 0.17];
        p.thighR = [0, 0, -0.17];
        p.shinL = [0.02, 0, -0.06];
        p.shinR = [0.02, 0, 0.06];
        p.footL = [0, -0.25, -0.1];
        p.footR = [0, 0.25, 0.1];
        p.armL = [0.12, 0, 0.36];
        p.armR = [0.12, 0, -0.36];
        p.foreL = [-0.85, 0.2, -0.42];
        p.foreR = [-0.85, -0.2, 0.42];
        p.handL = [0, 0, 0.3];
        p.handR = [0, 0, -0.3];
        p.chest = [-0.04, 0, 0];
        p.head = [-0.08, 0, 0];
        p.hips = [0, 0, 0];
        break;
      case "phone":
        p.armR = [-0.35, 0, -0.12];
        p.foreR = [-2.1, 0.3, 0];
        p.head = [0.28, -0.05, 0];
        break;
      case "shoot": {
        // Set (knees bend) → rise → release, over ~0.8 s.
        const k = Math.min(1, a / 0.8);
        const set = Math.max(0, 1 - k * 2.5), rise = Math.min(1, k * 1.6);
        p.thighL = [-0.35 * set, 0, 0.05];
        p.thighR = [-0.35 * set, 0, -0.05];
        p.shinL = [0.7 * set, 0, 0];
        p.shinR = [0.7 * set, 0, 0];
        p.armR = [-1.6 - rise * 1.3, 0, -0.1];
        p.armL = [-1.5 - rise * 1.1, 0, 0.25];
        p.foreR = [-1.4 + rise * 1.2, 0, 0];
        p.foreL = [-1.2 + rise * 0.6, 0, 0];
        p.handR = [-0.6 + rise * 1.2, 0, 0];
        p.head = [-0.25, 0, 0];
        p.__hip = [0, this.hipY - 0.12 * set + 0.12 * Math.sin(Math.min(1, k * 1.5) * Math.PI), 0];
        break;
      }
      case "swing": {
        // Forehand: racket back, then across the body.
        const k = Math.min(1, a / 0.55);
        const sw = Math.sin(k * Math.PI);
        p.chest = [0.1, 1.0 - k * 2.0, 0];
        p.hips = [0, 0.4 - k * 0.8, 0];
        p.armR = [-0.9, 0, -0.6 - sw * 0.6];
        p.foreR = [-0.6, 0, 0];
        p.armL = [-0.6, 0, 0.6];
        p.thighL = [-0.4, 0, 0.1];
        p.thighR = [0.2, 0, -0.1];
        p.shinL = [0.4, 0, 0];
        p.shinR = [0.3, 0, 0];
        break;
      }
      case "kick": {
        const k = Math.min(1, a / 0.45);
        const back = Math.sin(Math.min(1, k * 2) * Math.PI * 0.5), fwd = Math.max(0, k * 2 - 1);
        p.thighR = [0.6 * back * (1 - fwd) - 1.3 * fwd, 0, -0.05];
        p.shinR = [1.2 * back * (1 - fwd) + 0.2 * fwd, 0, 0];
        p.armL = [-0.8, 0, 0.6];
        p.armR = [0.6, 0, -0.5];
        p.chest = [-0.15 * fwd, 0, 0];
        break;
      }
    }
    return p;
  }
}
