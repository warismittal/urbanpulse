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
import { furShells, mergeAttrs, setFur, type FurOpts } from "./fur3d";
import { BIND_POSE, BODY_BONES, sculptHero, type JointDef, type Paint, type Part } from "./sculpt3d";
import { mergeParts } from "./vehicles";

export type AvatarState = "idle" | "walk" | "run" | "jump" | "wave" | "dance" | "sit" | "drive" | "bike" | "pockets" | "phone" | "shoot" | "swing" | "kick" | "golfaddr" | "golfhit" | "cook" | "eat" | "sleep" | "shower" | "read" | "sitphone" | "type";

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
  /** "bomber" (open jacket over a tee) or "hoodie". */
  /** "knit": a plain pullover (sweater, blouse); "shirt": his shirt worn open to the navel. */
  outfit?: "bomber" | "hoodie" | "gym" | "dress" | "knit" | "shirt";
  /** Her dress / frock: hem (m below the hips), flare (m), sleeves, and an optional polka-dot colour. jacket = dress colour, trim = sash. */
  dress?: { hem: number; flare: number; sleeve: "puff" | "short" | "strap" | "long"; dots?: string };
  /** Sneakers (default), ballet flats, or knee boots. */
  shoeStyle?: "sneaker" | "flats" | "boots";
  hairStyle?: "quiff" | "curly" | "long" | "ponytail" | "wavy";
  /** A pattern on the top in a second colour: stripes, eyelet embroidery, or flowers. */
  pattern?: { kind: "stripes" | "eyelet" | "floral"; color: string; accent?: string };
  /** Off-the-shoulder neckline. */
  offShoulder?: boolean;
  /** A cropped leather jacket over the top or dress, in this colour. */
  crop?: string;
  /** Wide-leg trousers (wide jeans, palazzo), in the `jeans` colour. */
  wide?: boolean;
  /** Her curtain bangs. */
  bangs?: boolean;
  /** Short stubble instead of a full beard. */
  stubble?: boolean;
  /** A chain necklace (silver or gold). */
  chain?: "silver" | "gold";
  /** His small silver hoop earring (left ear). */
  hoop?: boolean;
  /** Her claw clip holding the hair half-up (tortoiseshell). */
  clip?: boolean;
  /** Her bindi. */
  bindi?: boolean;
  /** Body: his (default) or hers. */
  body?: "male" | "female";
  /** Her earrings: small gold hoops (true / "hoops"), pearl jhumkas, or none. */
  earrings?: boolean | "hoops" | "jhumka";
  /** Aviators, round frames, or small rectangular sunglasses with gold rims. */
  eyewear?: "aviator" | "round" | "rect";
  /** Colour of the zip / placket line down a jacket (defaults to dark brown). */
  zip?: string;
}

/** Waris, from his photos. */
export const WARIS: AvatarLook = {
  skin: "#e2b694",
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
  outfit: "bomber",
  hairStyle: "quiff",
  eyewear: "aviator",
};

/** The second look: red fleece hoodie, round glasses, curly hair, full beard. */
export const WARIS_HOODIE: AvatarLook = {
  ...WARIS,
  jacket: "#c3262d",
  trim: "#efe7dc",
  tee: "#f4f1ea",
  hair: "#1b120d",
  outfit: "hoodie",
  hairStyle: "curly",
  eyewear: "round",
};

/** Gym: bare chest and arms, grey joggers, no glasses. */
export const WARIS_GYM: AvatarLook = {
  ...WARIS_HOODIE,
  jeans: "#4a4e57",
  glasses: false,
  outfit: "gym",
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
const FLEECE: Surf = [0.96, 0, 0.8];
const KNIT: Surf = [0.97, 0, 0.85];
const EYEBALL: Surf = [0.08, 0, 0];
const FRAME: Surf = [0.3, 0.5, 0];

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

/* ----------------------------------------------------- sculpted hero cache */

const SCULPTS = new Map<string, ReturnType<typeof sculptHero>>();
function heroSculpt(L: AvatarLook, defs: Record<string, JointDef>) {
  const key = JSON.stringify(L);
  let H = SCULPTS.get(key);
  if (!H) {
    const P = (hex: string, s: Surf, k = 1): Paint => {
      const c = new THREE.Color(hex);
      return { c: [c.r * k, c.g * k, c.b * k], s: [s[0], s[1], s[2]] };
    };
    const hoodie = L.outfit === "hoodie";
    const female = L.body === "female";
    const dress = female && L.outfit === "dress" && L.dress ? L.dress : undefined;
    const SATIN: Surf = [0.42, 0, 0.35];
    H = sculptHero(defs, {
      hoodie,
      gym: L.outfit === "gym" && !female,
      dress: dress ? { hem: dress.hem, flare: dress.flare, sleeve: dress.sleeve, dots: !!dress.dots } : undefined,
      curly: L.hairStyle === "curly",
      wavy: L.hairStyle === "wavy" && !female,
      beard: L.beardOn && !female,
      stubble: !!L.stubble,
      female,
      long: L.hairStyle === "long" || L.hairStyle === "ponytail" ? L.hairStyle : undefined,
      bangs: female && !!L.bangs,
      pullover: L.outfit === "knit",
      openShirt: L.outfit === "shirt" && !female,
      pattern: L.pattern?.kind,
      offShoulder: !!L.offShoulder,
      crop: !!L.crop,
      wide: !!L.wide,
      boots: L.shoeStyle === "boots",
      pal: {
        skin: P(L.skin, SKIN),
        lips: P(female ? "#b2545f" : "#a5655a", [female ? 0.3 : 0.38, 0, -1]),
        hair: P(L.hair, HAIR),
        beard: P(L.beard, HAIR),
        top: P(L.jacket, dress ? SATIN : hoodie ? FLEECE : L.outfit === "knit" ? KNIT : L.outfit === "shirt" ? COTTON : NYLON),
        trim: P(hoodie ? L.jacket : L.pattern?.accent ?? L.trim, dress ? SATIN : RIB),
        dots: P(L.pattern?.color ?? dress?.dots ?? "#ffffff", dress ? SATIN : L.outfit === "knit" ? KNIT : COTTON),
        jacket: P(L.crop ?? "#1b1b1f", LEATHER),
        boot: P(L.shoes, LEATHER),
        tee: P(L.tee, COTTON),
        zip: P(L.zip ?? "#2a1810", L.zip ? COTTON : NYLON),
        jeans: P(L.jeans, L.outfit === "gym" ? COTTON : DENIM),
        belt: P("#141416", LEATHER),
        steel: P("#b9bcc0", STEEL),
        nail: P("#e3bba9", [0.28, 0, -0.3]),
      },
    });
    SCULPTS.set(key, H);
  }
  return H;
}
/** Sculpt a look ahead of time (it takes about a second), e.g. while the page is idle. */
export function prewarmHero(look: Partial<AvatarLook> = {}) {
  new Avatar({ detail: "hero", look });
}

/* ------------------------------------------------------------ golf swing */

const mixPose = (A: Pose, B: Pose, k: number): Pose => {
  const o: Pose = {};
  for (const n of new Set([...Object.keys(A), ...Object.keys(B)])) {
    const a = A[n] ?? [0, 0, 0], b = B[n] ?? [0, 0, 0];
    o[n] = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  }
  return o;
};
/** Key poses of a full golf swing (joint rotations, radians). */
const GOLF: Record<"address" | "top" | "impact" | "finish", Pose> = {
  address: {
    hips: [0.12, 0, 0], spine: [0.3, 0, 0], chest: [0.12, 0, 0], neck: [0.1, 0, 0], head: [0.35, 0, 0],
    shoulderL: [0, 0, 0], shoulderR: [0, 0, 0],
    armL: [-0.42, -0.24, 0.39], foreL: [-0.18, 0, 0], armR: [-0.42, 0.1, -0.35], foreR: [-0.3, 0, 0],
    thighL: [-0.28, 0, -0.1], shinL: [0.36, 0, 0], thighR: [-0.28, 0, 0.1], shinR: [0.36, 0, 0], footL: [-0.08, 0, 0], footR: [-0.08, 0, 0],
  },
  top: {
    hips: [0.1, -0.45, 0], spine: [0.26, -0.85, 0], chest: [0.1, -0.25, 0], neck: [0.1, 0.45, 0], head: [0.3, 0.5, 0],
    armL: [-1.39, 0.03, 0.02], foreL: [-1.78, 0, 0], armR: [-2.16, -0.56, -0.69], foreR: [-0.91, 0, 0],
    thighL: [-0.26, 0, -0.1], shinL: [0.34, 0, 0], thighR: [-0.22, 0, 0.08], shinR: [0.42, 0, 0], footL: [-0.08, 0, 0], footR: [-0.1, 0, 0],
  },
  impact: {
    hips: [0.12, 0.35, 0], spine: [0.3, 0.12, 0], chest: [0.12, 0.05, 0], neck: [0.1, -0.1, 0], head: [0.35, -0.15, 0],
    armL: [-0.69, 0.27, 0.3], foreL: [-0.27, 0, 0], armR: [-0.5, 0.38, -0.42], foreR: [-0.16, 0, 0],
    thighL: [-0.22, 0, -0.1], shinL: [0.42, 0, 0], thighR: [-0.3, 0, 0.1], shinR: [0.28, 0, 0], footL: [0.15, 0, 0], footR: [-0.08, 0, 0],
  },
  finish: {
    hips: [0, 0.75, 0], spine: [0.05, 0.95, 0], chest: [0, 0.25, 0], neck: [0, -0.3, 0], head: [0.05, -0.4, 0],
    armL: [-1.87, 0.16, 0.93], foreL: [-0.78, 0, 0], armR: [-1.37, 0.14, 0], foreR: [-1.94, 0, 0],
    thighL: [0.12, 0, -0.02], shinL: [0.5, 0, 0], thighR: [-0.08, 0, 0.1], shinR: [0.08, 0, 0], footL: [0.6, 0, 0], footR: [0, 0, 0],
  },
};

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
  /** Golf: how far into the backswing (0 at address, 1 at the top) — set while addressing the ball; at the hit, the downswing starts from here. */
  golfB = 0;
  private speed = 0;
  private turn = 0;
  private lean = 0;
  private seed = Math.random() * 100;
  private blinkT = 1 + Math.random() * 3;
  /** A hand joint, to hold things (a phone, a cup). */
  hand(side: "L" | "R") {
    return this.j["hand" + side] as THREE.Object3D | undefined;
  }
  /** Any joint by name (e.g. "head"), to attach props like caps. */
  joint(name: string) {
    return this.j[name] as THREE.Object3D | undefined;
  }
  /** Where the character wants to look, relative to its body (rad, + = left); the head leads turns. */
  lookYaw = 0;
  private look = 0;
  private blinkV = 0;

  constructor(opts: { look?: Partial<AvatarLook>; material?: THREE.Material; scale?: number; detail?: "hero" | "crowd" } = {}) {
    const L = { ...WARIS, ...opts.look };
    const hero = opts.detail === "hero";
    const q = (n: number) => Math.max(6, Math.round(n * (hero ? 1 : 0.6)));
    const mat = opts.material ?? figureMaterial();
    const parts: Record<string, THREE.BufferGeometry[]> = {};
    const jdefs: Record<string, JointDef> = {};
    const J = (name: string, parent: THREE.Object3D, x: number, y: number, z: number) => {
      const o = new THREE.Bone();
      o.name = name;
      jdefs[name] = { parent: parent === this.root ? null : parent.name, pos: [x, y, z] };
      o.position.set(x, y, z);
      parent.add(o);
      this.j[name] = o;
      parts[name] = [];
      return o;
    };
    /** Add a geometry to a joint: scaled, rotated (x, then z), then moved. */
    // Hair and beard also grow real strands (shell fur) on the hero figure.
    const shells = hero && !opts.material;
    // The hero is sculpted as one seamless, skinned body; parts below only add the details.
    const sculpt = shells;
    const furParts: Record<string, Record<string, THREE.BufferGeometry[]>> = {};
    let furNow: { len: number; key: string } | null = null;
    const add = (joint: string, g: THREE.BufferGeometry, c: string, s: Surf, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0, ry = 0) => {
      g.scale(sx, sy, sz);
      if (rx) g.rotateX(rx);
      if (rz) g.rotateZ(rz);
      if (ry) g.rotateY(ry);
      const p = paint(at(g, x, y, z), c, s);
      parts[joint].push(p);
      if (furNow && shells) {
        setFur(p, furNow.len);
        ((furParts[joint] ??= {})[furNow.key] ??= []).push(p);
      }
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
    if (!sculpt) add("hips", sph(0.18, 22, 14), L.jeans, DENIM, 0, -0.035, 0, 1.08, 0.68, 0.84);
    if (!sculpt) add("hips", lathe([[0.194, 0.075], [0.198, 0.03], [0.19, 0.0]], 24), "#141416", LEATHER, 0, 0, 0, 1, 1, 0.86); // belt
    if (!sculpt) add("hips", new THREE.BoxGeometry(0.06, 0.042, 0.012), "#b9bcc0", STEEL, 0, 0.052, 0.165); // buckle
    if (!sculpt) for (const x of [-0.12, -0.05, 0.05, 0.12]) add("hips", new THREE.BoxGeometry(0.012, 0.05, 0.008), L.jeans, DENIM, x, 0.05, x * 0.2 + 0.158 - Math.abs(x) * 0.25);
    const jeansOn = L.outfit !== "gym" && L.outfit !== "dress" && !L.wide;
    if (jeansOn) add("hips", new THREE.BoxGeometry(0.004, 0.11, 0.004), "#9b7a3a", COTTON, 0.018, -0.03, 0.155); // fly stitch
    if (jeansOn) for (const s of [-1, 1]) {
      add("hips", new THREE.TorusGeometry(0.06, 0.0035, 4, q(14), Math.PI / 2), "#9b7a3a", COTTON, s * 0.1, 0.02, 0.135, 1, 1, 1, 0, s > 0 ? Math.PI : -Math.PI / 2); // front pocket curve
      add("hips", new THREE.BoxGeometry(0.1, 0.11, 0.006), L.jeans, DENIM, s * 0.09, -0.04, -0.142, 1, 1, 1, 0.25); // back pocket
      add("hips", new THREE.BoxGeometry(0.1, 0.004, 0.008), "#9b7a3a", COTTON, s * 0.09, 0.012, -0.13, 1, 1, 1, 0.25);
    }
    for (const s of [-1, 1]) {
      const side = s < 0 ? "L" : "R";
      J("thigh" + side, hips, s * 0.1, -0.05, 0);
      if (!sculpt) limb("thigh" + side, [[0.104, 0], [0.112, 0.07], [0.104, 0.18], [0.088, 0.32], [0.074, 0.43]], L.jeans, DENIM, 1, 0.98);
      if (!sculpt) add("thigh" + side, new THREE.BoxGeometry(0.003, 0.4, 0.004), "#2a2a2e", COTTON, s * 0.1, -0.22, 0); // outseam
      J("shin" + side, this.j["thigh" + side], 0, -0.43, 0);
      if (!sculpt) add("shin" + side, sph(0.062, 12, 8), L.jeans, DENIM, 0, -0.01, 0.03, 1.1, 0.9, 0.9); // knee
      if (!sculpt) limb("shin" + side, [[0.072, 0], [0.076, 0.1], [0.07, 0.22], [0.068, 0.34], [0.07, 0.37]], L.jeans, DENIM);
      if (!sculpt) add("shin" + side, lathe([[0.074, -0.335], [0.076, -0.36], [0.074, -0.385]], 16), L.jeans, DENIM); // turned-up hem
      J("foot" + side, this.j["shin" + side], 0, -0.42, 0);
      const f = "foot" + side;
      if (L.shoeStyle === "boots") {
        // Knee boots: a slim almond toe, a block heel, a sleek leather foot (the shaft is painted on the leg).
        add(f, new THREE.BoxGeometry(0.094, 0.016, 0.25), L.sole, RUBBER, 0, -0.084, 0.06); // sole
        add(f, new THREE.BoxGeometry(0.07, 0.05, 0.065), L.sole, RUBBER, 0, -0.06, -0.06); // block heel
        add(f, sph(0.054, 16, 10), L.shoes, LEATHER, 0, -0.05, 0.13, 0.9, 0.6, 1.25); // toe
        add(f, sph(0.058, 16, 10), L.shoes, LEATHER, 0, -0.02, 0.02, 0.95, 1.05, 1.5); // instep and heel
        add(f, new THREE.CylinderGeometry(0.046, 0.05, 0.09, q(16)), L.shoes, LEATHER, 0, 0.03, -0.005); // ankle
        add(f, new THREE.BoxGeometry(0.003, 0.08, 0.003), "#b9bcc0", STEEL, s * 0.05, 0.02, -0.03); // zip pull
      } else if (L.shoeStyle === "flats") {
        // Ballet flats: a slim sole, a low-cut satin upper over the toes, a little bow; the top of the foot shows.
        add(f, new THREE.BoxGeometry(0.09, 0.012, 0.27), L.sole, RUBBER, 0, -0.08, 0.045);
        add(f, sph(0.05, 16, 10), L.skin, SKIN, 0, -0.045, 0.06, 0.9, 0.55, 2.2); // instep
        add(f, sph(0.052, 16, 10), L.shoes, LEATHER, 0, -0.055, 0.14, 0.95, 0.52, 1.15); // toe cap
        add(f, sph(0.05, 14, 10), L.shoes, LEATHER, 0, -0.05, -0.06, 0.95, 0.6, 0.9); // heel cup
        for (const d of [-1, 1]) add(f, new THREE.BoxGeometry(0.008, 0.035, 0.2), L.shoes, LEATHER, d * 0.046, -0.058, 0.04); // sides
        for (const d of [-1, 1]) add(f, sph(0.012, 8, 6), L.laces, COTTON, d * 0.012, -0.03, 0.105, 1.2, 0.6, 0.8); // bow
        add(f, sph(0.006, 6, 4), L.laces, COTTON, 0, -0.03, 0.106);
      } else {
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
    }

    // Gym and dresses: the sculpted body is the whole garment (no jacket extras, no cuffs).
    // Gym, dresses, knits and his open shirt: the sculpted body is the whole garment (no jacket extras, no ribbed cuffs).
    const gym = (L.outfit === "gym" || L.outfit === "dress" || L.outfit === "knit" || L.outfit === "shirt") && sculpt;
    const bomber = L.outfit !== "hoodie" && !gym;
    if (gym) {
      J("spine", hips, 0, 0.08, 0);
      J("chest", this.j.spine, 0, 0.24, 0);
    } else if (bomber) {
      /* Torso: bomber jacket open over a black tee; a solid, stocky build. */
      J("spine", hips, 0, 0.08, 0);
      if (!sculpt) add("spine", lathe([[0.2, -0.05], [0.205, 0.0], [0.212, 0.08], [0.22, 0.16], [0.226, 0.24]], 26), L.jacket, NYLON, 0, 0, 0.005, 1.1, 1, 0.88);
      if (!sculpt) add("spine", sph(0.19, 22, 14), L.tee, COTTON, 0, 0.1, 0.04, 1.02, 0.78, 0.8); // belly under the tee
      if (!sculpt) for (let k = 0; k < 4; k++) add("spine", lathe([[0.206, -0.06 + k * 0.016], [0.211, -0.052 + k * 0.016], [0.206, -0.045 + k * 0.016]], 26), L.trim, RIB, 0, 0, 0.005, 1.1, 1, 0.89); // ribbed hem
      J("chest", this.j.spine, 0, 0.24, 0);
      if (!sculpt) add("chest", lathe([[0.226, -0.02], [0.236, 0.06], [0.24, 0.13], [0.225, 0.2], [0.17, 0.27], [0.1, 0.3]], 28), L.jacket, NYLON, 0, 0, 0, 1.12, 1, 0.82);
      if (!sculpt) add("chest", sph(0.13, 16, 10), L.jacket, NYLON, 0, 0.12, 0.1, 1.45, 0.75, 0.55); // pecs fill out the front
      if (!sculpt) add("chest", new THREE.BoxGeometry(0.12, 0.33, 0.03), L.tee, COTTON, 0, 0.1, 0.17);
      if (!sculpt) add("chest", new THREE.TorusGeometry(0.056, 0.008, 6, q(18), Math.PI), L.tee, RIB, 0, 0.27, 0.11, 1, 0.7, 1, -1.2); // tee neckline
      if (!sculpt) for (const s of [-1, 1]) {
        add("chest", new THREE.BoxGeometry(0.016, 0.46, 0.012), "#2a1810", NYLON, s * 0.068, 0.04, 0.178); // zip tapes
        add("chest", new THREE.BoxGeometry(0.006, 0.46, 0.006), "#8a8d92", STEEL, s * 0.06, 0.04, 0.184); // teeth
        add("chest", new THREE.BoxGeometry(0.11, 0.012, 0.024), "#2a1810", NYLON, s * 0.135, -0.04, 0.162, 1, 1, 1, 0, s * 0.9); // welt pockets
        add("chest", new THREE.BoxGeometry(0.004, 0.2, 0.004), "#3c1f10", COTTON, s * 0.12, 0.1, 0.168); // panel seams
      }
      if (!sculpt) add("chest", new THREE.BoxGeometry(0.42, 0.004, 0.004), "#3c1f10", COTTON, 0, 0.19, -0.17); // back yoke seam
      for (let k = 0; k < 3; k++) add("chest", new THREE.CylinderGeometry(0.098 - k * 0.003, 0.108 - k * 0.003, 0.04, q(22), 1, true), k === 1 ? L.trim : L.jacket, RIB, 0, 0.3 + k * 0.035, -0.008); // rib collar
    } else {
      /* Torso: a heavyweight fleece hoodie with a kangaroo pocket, the hood down, drawstrings. */
      const hood = L.jacket, shade = new THREE.Color(hood).multiplyScalar(0.82).getStyle();
      J("spine", hips, 0, 0.08, 0);
      if (!sculpt) add("spine", lathe([[0.204, -0.05], [0.21, 0.0], [0.216, 0.08], [0.222, 0.16], [0.228, 0.24]], 26), hood, FLEECE, 0, 0, 0.005, 1.1, 1, 0.9);
      if (!sculpt) for (let k = 0; k < 4; k++) add("spine", lathe([[0.208, -0.07 + k * 0.016], [0.213, -0.062 + k * 0.016], [0.208, -0.055 + k * 0.016]], 26), shade, RIB, 0, 0, 0.005, 1.1, 1, 0.9);
      if (!sculpt) add("spine", sph(0.12, 20, 12), hood, FLEECE, 0, 0.07, 0.15, 1.35, 0.6, 0.32); // kangaroo pocket
      if (!sculpt) for (const s of [-1, 1]) add("spine", new THREE.BoxGeometry(0.005, 0.1, 0.01), shade, FLEECE, s * 0.15, 0.07, 0.183, 1, 1, 1, 0, s * 0.35); // pocket openings
      if (!sculpt) add("spine", new THREE.BoxGeometry(0.3, 0.004, 0.006), shade, COTTON, 0, 0.13, 0.188); // pocket top stitch
      J("chest", this.j.spine, 0, 0.24, 0);
      if (!sculpt) add("chest", lathe([[0.228, -0.02], [0.238, 0.06], [0.242, 0.13], [0.228, 0.2], [0.175, 0.27], [0.105, 0.3]], 28), hood, FLEECE, 0, 0, 0, 1.12, 1, 0.84);
      if (!sculpt) add("chest", sph(0.13, 16, 10), hood, FLEECE, 0, 0.12, 0.1, 1.45, 0.75, 0.55);
      add("chest", new THREE.TorusGeometry(0.068, 0.006, 6, q(22)), L.tee, RIB, 0, 0.3, 0.012, 1, 1, 1, Math.PI / 2 - 0.15); // white tee collar peeking out
      // The hood lies folded round the back of the neck; a soft collar of fleece at the front.
      add("chest", new THREE.TorusGeometry(0.11, 0.04, q(12), q(28)), hood, FLEECE, 0, 0.3, -0.02, 1.05, 1, 0.95, Math.PI / 2 - 0.25);
      add("chest", new THREE.SphereGeometry(0.13, q(22), q(14), 0, Math.PI * 2, 0, Math.PI * 0.55), hood, FLEECE, 0, 0.27, -0.13, 1.05, 0.75, 0.6, -1.25);
      add("chest", new THREE.TorusGeometry(0.11, 0.006, 6, q(28)), shade, COTTON, 0, 0.295, -0.02, 1.05, 1, 0.95, Math.PI / 2 - 0.25); // hood seam
      const fz = sculpt ? -0.03 : 0; // the sculpted chest sits a little further back
      for (const s of [-1, 1]) {
        add("chest", new THREE.CylinderGeometry(0.0038, 0.0038, 0.17, 6), L.trim, COTTON, s * 0.04, 0.2, 0.172 + fz, 1, 1, 1, 0.08 + (sculpt ? 0.12 : 0), s * 0.05); // drawstrings
        add("chest", new THREE.CylinderGeometry(0.0055, 0.0055, 0.025, 8), "#8a8d92", STEEL, s * 0.046, 0.105, 0.18 + fz + (sculpt ? 0.012 : 0)); // aglets
        add("chest", new THREE.TorusGeometry(0.007, 0.0022, 6, 12), "#8a8d92", STEEL, s * 0.04, 0.29, 0.16 + fz * 0.6); // eyelets
        if (!sculpt) add("chest", new THREE.BoxGeometry(0.004, 0.22, 0.004), shade, COTTON, s * 0.16, 0.08, 0.16, 1, 1, 1, 0, s * 0.08); // raglan seams
      }
    }
    J("neck", this.j.chest, 0, 0.3, 0);
    if (!sculpt) add("neck", lathe([[0.07, -0.02], [0.064, 0.05], [0.06, 0.1]], 16), L.skin, SKIN);
    if (!sculpt) add("neck", sph(0.045, 10, 8), L.skin, SKIN, 0, 0.03, 0.04, 0.8, 0.6, 0.5); // throat

    /* A chain necklace resting on the collarbones and chest (his heavier, hers fine with a little star). */
    if (L.chain && this.j.chest) {
      const fem = L.body === "female";
      const col = L.chain === "gold" ? "#d8b24a" : "#d3d6da";
      const n = fem ? 46 : 38, rx = fem ? 0.066 : 0.084, y0 = fem ? 0.292 : 0.296, drop = fem ? 0.06 : 0.078, zf = fem ? 0.086 : 0.124, zb = fem ? -0.058 : -0.084;
      for (let k = 0; k < n; k++) {
        const t = (k / n) * Math.PI * 2, c = Math.cos(t);
        const x = Math.sin(t) * rx, y = y0 - drop * Math.max(0, c) ** 1.6, z = c > 0 ? 0.012 + (zf - 0.012) * c : 0.012 + (0.012 - zb) * c;
        add("chest", new THREE.TorusGeometry(fem ? 0.0028 : 0.0042, fem ? 0.0008 : 0.0013, 4, q(8)), col, STEEL, x, y, z, 1, 1.4, 1, k % 2 ? Math.PI / 2 : 0, 0, t);
      }
      if (fem) add("chest", new THREE.OctahedronGeometry(0.007), col, STEEL, 0, y0 - drop - 0.01, zf + 0.002, 1, 1.2, 0.5);
    }

    /* Head: sculpted skull, full cheeks, beard and hair with real strands (hero), glasses. */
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
        if (ny > 0.1 && ny < 0.45 && z > 0.07 && Math.abs(x) > 0.015 && Math.abs(x) < 0.06) z -= 0.006; // eye sockets
        pos.setXYZ(i, x * 0.97, y * 1.1, z);
      }
      skull.computeVertexNormals();
    }
    if (!sculpt) add("head", skull, L.skin, SKIN, 0, 0.075, 0);
    if (!sculpt) add("head", sph(0.085, 24, 16), L.skin, SKIN, 0, 0.03, 0.022, 1.08, 0.8, 1.0); // cheeks and jaw mass
    const curly = L.hairStyle === "curly";
    if (L.beardOn && !sculpt) {
      furNow = { len: 0.009, key: "beard" };
      add("head", new THREE.SphereGeometry(0.09, q(28), q(18), 0, Math.PI * 2, Math.PI * 0.46, Math.PI * 0.54), L.beard, HAIR, 0, 0.028, 0.028, 1.07, 0.88, 1.05);
      add("head", sph(0.02, 10, 8), L.beard, HAIR, 0, -0.03, 0.104, 1.6, 0.9, 0.9); // chin tuft
      add("head", new THREE.TorusGeometry(0.026, 0.006, 6, q(14), Math.PI), L.beard, HAIR, 0, 0.044, 0.104, 1.1, 0.7, 1, 0, Math.PI); // moustache
      for (const s of [-1, 1]) add("head", new THREE.BoxGeometry(0.013, 0.055, 0.05), L.beard, HAIR, s * 0.094, 0.065, 0.018); // sideburns
      furNow = null;
    }
    furNow = { len: curly ? 0.016 : 0.013, key: "hair" };
    const longHair = L.hairStyle === "long" || L.hairStyle === "ponytail";
    if (sculpt) {
      /* hair is part of the sculpted head */
    } else if (longHair) {
      add("head", new THREE.SphereGeometry(0.114, q(30), q(16), 0, Math.PI * 2, 0, Math.PI * 0.52), L.hair, HAIR, 0, 0.1, -0.012, 0.98, 0.86, 1.05);
      if (L.hairStyle === "long") add("head", sph(0.09, 16, 12), L.hair, HAIR, 0, -0.01, -0.07, 1.0, 1.9, 0.55);
      else add("head", new THREE.CapsuleGeometry(0.024, 0.16, 4, 8), L.hair, HAIR, 0, 0.06, -0.15, 1, 1, 1, 0.25);
    } else if (!curly) {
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
    } else {
      // Curly top, shorter sides: a close cap and a crown of curls.
      add("head", new THREE.SphereGeometry(0.111, q(30), q(14), 0, Math.PI * 2, 0, Math.PI * 0.5), L.hair, HAIR, 0, 0.098, -0.01, 0.98, 0.84, 1.05);
      let seed = 5;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const n = hero ? 54 : 20;
      for (let i = 0; i < n; i++) {
        const th = Math.sqrt(rnd()) * Math.PI * 0.4, ph = rnd() * Math.PI * 2;
        const r = 0.112;
        const x = Math.sin(th) * Math.cos(ph) * r * 0.98, y = 0.105 + Math.cos(th) * r * 0.85, z = -0.005 + Math.sin(th) * Math.sin(ph) * r * 1.05;
        const g = new THREE.TorusGeometry(0.012 + rnd() * 0.006, 0.0065 + rnd() * 0.002, q(8), q(14));
        g.rotateX(rnd() * Math.PI);
        g.rotateY(rnd() * Math.PI);
        const c = new THREE.Color(L.hair).multiplyScalar(0.8 + rnd() * 0.5).getStyle();
        add("head", g, c, HAIR, x, y + 0.008, z + (z > 0.06 ? 0.006 : 0));
      }
    }
    furNow = null;
    // Nose: bridge, tip and nostrils; lips; brow ridge.
    if (!sculpt) add("head", new THREE.BoxGeometry(0.018, 0.04, 0.022), L.skin, SKIN, 0, 0.082, 0.1, 1, 1, 1, -0.25);
    if (!sculpt) add("head", sph(0.017, 12, 10), L.skin, SKIN, 0, 0.06, 0.113, 1.25, 0.85, 0.9);
    if (!sculpt) for (const s of [-1, 1]) add("head", sph(0.011, 8, 6), L.skin, SKIN, s * 0.014, 0.055, 0.106, 1, 0.8, 0.9);
    if (!sculpt) add("head", sph(0.016, 12, 8), "#7a4434", SKIN, 0, 0.034, 0.104, 1.9, 0.45, 0.6); // lower lip
    if (!sculpt) add("head", sph(0.015, 12, 8), "#6b3b2c", SKIN, 0, 0.041, 0.105, 1.8, 0.35, 0.55); // upper lip
    if (!sculpt) add("head", new THREE.BoxGeometry(0.1, 0.014, 0.02), L.skin, SKIN, 0, 0.118, 0.094); // brow ridge
    const eyewear = !L.glasses ? "none" : (L.eyewear ?? "aviator");
    for (const s of [-1, 1]) {
      const side = s < 0 ? "L" : "R";
      if (!sculpt) add("head", sph(0.026, 12, 10), L.skin, SKIN, s * 0.101, 0.07, -0.006, 0.4, 1.05, 0.78); // ears
      if (!sculpt) add("head", new THREE.TorusGeometry(0.018, 0.004, 4, q(12), Math.PI * 1.4), L.skin, SKIN, s * 0.108, 0.072, -0.004, 1, 1.2, 1, 0, 0, s * Math.PI / 2);
      furNow = { len: 0.004, key: "beard" };
      if (!sculpt) add("head", new THREE.BoxGeometry(0.042, 0.009, 0.012), L.hair, HAIR, s * 0.036, 0.128, 0.1, 1, 1, 1, 0, s * -0.14); // brows
      furNow = null;
      if (eyewear === "aviator") {
        // Teardrop aviator lenses with gradient tint, thin steel rims and arms.
        add("head", sph(0.028, 16, 12), "#2b2a2c", LENS, s * 0.037, 0.096, 0.108, 1.15, 0.95, 0.22, 0, s * 0.18);
        add("head", new THREE.TorusGeometry(0.03, 0.0022, 6, q(24)), "#cfd2d6", STEEL, s * 0.037, 0.096, 0.11, 1.12, 0.94, 1, 0, s * 0.18);
        add("head", new THREE.BoxGeometry(0.003, 0.003, 0.115), "#cfd2d6", STEEL, s * 0.09, 0.101, 0.05);
        add("head", sph(0.005, 6, 4), "#cfd2d6", STEEL, s * 0.016, 0.086, 0.118); // nose pads
      } else {
        // Real eyes: glossy whites, a brown iris, pupil and catchlight, and lids that blink.
        const her = L.body === "female";
        const ex = s * 0.036, ey = 0.098, ez = her && sculpt ? 0.088 : 0.094;
        add("head", sph(0.0128, 16, 12), "#efe9e1", EYEBALL, ex, ey, ez);
        // Hers: a slightly larger, warmer iris and pupil — a softer, sweeter gaze.
        add("head", sph(her ? 0.0078 : 0.0068, 14, 10), her ? "#5a3219" : "#4b2a15", EYEBALL, ex, ey, ez + (her ? 0.0092 : 0.0096), 1, 1, 0.5);
        add("head", sph(her ? 0.0037 : 0.0031, 10, 8), "#0b0705", EYEBALL, ex, ey, ez + (her ? 0.0116 : 0.0118), 1, 1, 0.5);
        add("head", sph(0.0013, 6, 4), "#ffffff", EYEBALL, ex - s * 0.002, ey + 0.0026, ez + 0.0128);
        J("lid" + side, head, ex, ey, ez);
        const lid = new THREE.SphereGeometry(0.0138, q(16), q(8), 0, Math.PI * 2, 0, Math.PI / 2);
        lid.rotateX(-1.45);
        add("lid" + side, lid, L.skin, SKIN);
        add("lid" + side, new THREE.TorusGeometry(0.0128, her ? 0.0016 : sculpt ? 0.0007 : 0.0012, 4, q(16), Math.PI), "#1a120d", HAIR, 0, 0.001, 0.003, 1, 0.5, 1, -0.4); // lashes
        if (her) {
          add("lid" + side, new THREE.ConeGeometry(0.0018, 0.008, 4), "#1a120d", HAIR, s * 0.0127, 0.0036, 0.0045, 1, 1, 1, 0, 0, -s * 1.0); // a little flick at the outer corner
          // Long upper lashes fanning up and out, and a fine lower lash line.
          for (let k = 0; k < 7; k++) {
            const a = -1.2 + (k / 6) * 2.4;
            add("lid" + side, new THREE.ConeGeometry(0.0006, 0.0042, 3), "#120c08", HAIR, Math.sin(a) * 0.0122, 0.0046 + Math.cos(a) * 0.0035, 0.0072, 1, 1, 1, -0.9, -a * 0.45);
          }
          add("head", new THREE.TorusGeometry(0.0124, 0.0006, 3, q(14), Math.PI * 0.8), "#2a1a12", HAIR, ex, ey - 0.0015, ez + 0.0036, 1, 0.42, 1, 0.5, Math.PI + 0.3); // lower lash line
        }
        if (eyewear === "rect") {
          // Small rectangular sunglasses: smoky lenses in thin gold rims.
          add("head", new THREE.BoxGeometry(0.032, 0.015, 0.002), "#16161a", LENS, ex + s * 0.002, ey - 0.001, 0.119);
          add("head", new THREE.BoxGeometry(0.035, 0.0016, 0.003), "#d4ab55", STEEL, ex + s * 0.002, ey + 0.0072, 0.119);
          add("head", new THREE.BoxGeometry(0.035, 0.0016, 0.003), "#d4ab55", STEEL, ex + s * 0.002, ey - 0.0092, 0.119);
          add("head", new THREE.BoxGeometry(0.0016, 0.0178, 0.003), "#d4ab55", STEEL, ex + s * 0.0193, ey - 0.001, 0.119);
          add("head", new THREE.BoxGeometry(0.0018, 0.0018, 0.115), "#d4ab55", STEEL, s * 0.082, ey + 0.004, 0.062);
        }
        if (eyewear === "round") {
          // Thin round black frames.
          add("head", new THREE.TorusGeometry(0.0245, 0.0015, 8, q(32)), "#1c1c1e", FRAME, ex, ey, 0.117, 1, 1, 1, 0, 0, s * 0.1);
          add("head", new THREE.BoxGeometry(0.0022, 0.0022, 0.118), "#1c1c1e", FRAME, s * 0.085, 0.1, 0.06);
        }
      }
    }
    if (eyewear === "aviator") {
      add("head", new THREE.BoxGeometry(0.026, 0.0028, 0.004), "#cfd2d6", STEEL, 0, 0.106, 0.116);
      add("head", new THREE.BoxGeometry(0.02, 0.0028, 0.004), "#cfd2d6", STEEL, 0, 0.118, 0.114);
    } else if (eyewear === "round") add("head", new THREE.TorusGeometry(0.0095, 0.0015, 6, q(12), Math.PI), "#1c1c1e", FRAME, 0, 0.1, 0.119);
    else if (eyewear === "rect") add("head", new THREE.BoxGeometry(0.011, 0.0018, 0.003), "#d4ab55", STEEL, 0, 0.1, 0.119);

    const GOLD = "#d8b24a";
    if (L.body === "female" && L.earrings === "jhumka")
      for (const s of [-1, 1]) {
        // Jhumkas: a flower stud, a short link, a gold bell with pink beads and a fringe of pearls.
        const ex = s * 0.08, ey = 0.05, ez = -0.004;
        add("head", sph(0.0055, 10, 8), GOLD, STEEL, ex, ey + 0.006, ez, 1, 1, 0.6);
        for (let k = 0; k < 6; k++) add("head", sph(0.0028, 6, 4), "#e8a6b8", EYEBALL, ex + s * 0.001, ey + 0.006 + Math.sin((k / 6) * Math.PI * 2) * 0.0056, ez + Math.cos((k / 6) * Math.PI * 2) * 0.0056);
        add("head", new THREE.CylinderGeometry(0.0012, 0.0012, 0.01, 5), GOLD, STEEL, ex, ey - 0.004, ez);
        const bell = new THREE.SphereGeometry(0.0125, q(14), q(8), 0, Math.PI * 2, 0, Math.PI * 0.55);
        add("head", bell, GOLD, STEEL, ex, ey - 0.022, ez, 1, 1.05, 1);
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2;
          add("head", sph(0.0021, 6, 4), "#e8a6b8", EYEBALL, ex + Math.cos(a) * 0.0105, ey - 0.0175, ez + Math.sin(a) * 0.0105); // pink beads round the bell
          add("head", sph(0.0028, 8, 6), "#f4efe6", EYEBALL, ex + Math.cos(a) * 0.0125, ey - 0.0285 - (k % 2) * 0.004, ez + Math.sin(a) * 0.0125); // pearl fringe
        }
      }
    else if (L.body === "female" && L.earrings !== false)
      for (const s of [-1, 1]) add("head", new THREE.TorusGeometry(0.011, 0.0018, 6, q(18)), GOLD, STEEL, s * 0.081, 0.054, -0.006, 1, 1, 1, 0, 0, Math.PI / 2); // small gold hoops
    if (L.hoop && L.body !== "female") add("head", new THREE.TorusGeometry(0.0068, 0.0013, 6, q(16)), "#d9dce0", STEEL, -0.081, 0.05, -0.004, 1, 1, 1, 0, 0, Math.PI / 2); // his silver hoop
    if (L.bindi && L.body === "female") add("head", sph(0.0028, 8, 6), "#b3122e", EYEBALL, 0, 0.122, 0.0915, 1, 1, 0.4);
    if (L.clip && L.body === "female") {
      // Tortoiseshell claw clip holding the hair half-up at the back.
      const tort = "#6b3a1c";
      add("head", new THREE.TorusGeometry(0.024, 0.008, 6, q(16), Math.PI), tort, LENS, 0, 0.16, -0.098, 1.2, 1, 0.7, 0.4);
      for (let k = 0; k < 5; k++) add("head", new THREE.BoxGeometry(0.006, 0.024, 0.006), k % 2 ? "#a0632e" : tort, LENS, -0.024 + k * 0.012, 0.15, -0.106, 1, 1, 1, 0.6);
      add("head", sph(0.009, 8, 6), "#a0632e", LENS, 0, 0.172, -0.09, 1.6, 0.7, 0.8);
    }

    if (L.hairStyle === "ponytail") add("head", new THREE.TorusGeometry(0.02, 0.0065, 8, q(20)), "#c3262d", COTTON, 0, 0.145, -0.104, 1, 1, 1, 0.5); // scrunchie

    /* Arms: puffed bomber sleeves with ribbed cuffs, a zip pocket on the left sleeve, steel watch. */
    for (const s of [-1, 1]) {
      const side = s < 0 ? "L" : "R";
      J("shoulder" + side, this.j.chest, s * (L.body === "female" ? 0.2 : 0.225), L.body === "female" ? 0.195 : 0.2, -0.01);
      if (!sculpt) add("shoulder" + side, sph(0.084, 16, 12), L.jacket, NYLON, 0, -0.005, 0, 1.05, 0.95, 1);
      J("arm" + side, this.j["shoulder" + side], 0, 0, 0);
      if (!sculpt) limb("arm" + side, [[0.074, 0], [0.078, 0.08], [0.072, 0.2], [0.064, 0.3]], L.jacket, NYLON);
      if (!sculpt) add("arm" + side, new THREE.TorusGeometry(0.066, 0.004, 4, q(16)), new THREE.Color(L.jacket).multiplyScalar(0.8).getStyle(), NYLON, 0, -0.29, 0, 1, 1, 1, Math.PI / 2); // elbow crease
      if (s < 0 && bomber && !sculpt) {
        add("armL", new THREE.BoxGeometry(0.004, 0.07, 0.04), "#2a1810", NYLON, -0.077, -0.1, 0.0); // sleeve pocket zip
        add("armL", new THREE.BoxGeometry(0.004, 0.012, 0.012), "#8a8d92", STEEL, -0.079, -0.065, 0.0);
      }
      J("fore" + side, this.j["arm" + side], 0, -0.31, 0);
      if (!sculpt) limb("fore" + side, [[0.064, 0], [0.066, 0.06], [0.058, 0.16], [0.052, 0.21]], L.jacket, NYLON);
      const cuff = bomber ? L.trim : new THREE.Color(L.jacket).multiplyScalar(0.82).getStyle();
      if (!gym) for (let k = 0; k < 3; k++) add("fore" + side, lathe([[0.053, -0.215 - k * 0.016], [0.056, -0.222 - k * 0.016], [0.053, -0.23 - k * 0.016]], 16), cuff, RIB);
      if (!sculpt) add("fore" + side, lathe([[0.034, -0.26], [0.032, -0.29]], 12), L.skin, SKIN); // wrist
      if (s < 0) {
        add("foreL", new THREE.CylinderGeometry(0.037, 0.037, 0.02, q(18)), "#b9bcc0", STEEL, 0, -0.27, 0);
        add("foreL", new THREE.CylinderGeometry(0.021, 0.021, 0.012, q(20)), "#c9ccd0", STEEL, -0.04, -0.27, 0, 1, 1, 1, 0, Math.PI / 2);
        add("foreL", new THREE.CylinderGeometry(0.017, 0.017, 0.002, q(20)), "#14202e", LENS, -0.047, -0.27, 0, 1, 1, 1, 0, Math.PI / 2);
      }
      // Hand: palm, four slightly curled fingers and a thumb.
      J("hand" + side, this.j["fore" + side], 0, -0.29, 0);
      const h = "hand" + side;
      if (!sculpt) add(h, sph(0.042, 14, 10), L.skin, SKIN, 0, -0.045, 0.004, 0.95, 1.2, 0.45);
      if (sculpt) {
        /* sculpted hand */
      } else if (hero) {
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
    const FUR_OPTS: Record<string, FurOpts> = {
      hair: { shells: 14, density: 1500, gravity: L.hairStyle === "long" || L.hairStyle === "ponytail" ? 0.3 : 0.12, thickness: 0.4, curl: L.hairStyle === "curly" ? 0.9 : 0.12 },
      beard: { shells: 10, density: 1900, gravity: 0.2, thickness: 0.38 },
    };
    for (const name in furParts)
      for (const key in furParts[name]) {
        const sh = furShells(mergeAttrs(furParts[name][key], { position: { size: 3, fill: 0 }, normal: { size: 3, fill: 0 }, color: { size: 3, fill: 1 }, fur: { size: 1, fill: 0 } }), FUR_OPTS[key]);
        (name === "head" ? (this.headMesh as THREE.Object3D) : this.j[name]).add(sh);
      }
    if (sculpt) this.sculpt(L, jdefs, mat);
    if (opts.scale) this.root.scale.setScalar(opts.scale);
  }

  /** The seamless body (skinned to the rig), the sculpted head with real hair and beard, and hands. */
  private sculpt(L: AvatarLook, defs: Record<string, JointDef>, mat: THREE.Material) {
    const H = heroSculpt(L, defs);
    const geo = (p: Part) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(p.pos, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(p.nrm, 3));
      g.setAttribute("color", new THREE.BufferAttribute(p.col, 3));
      g.setAttribute("surf", new THREE.BufferAttribute(p.surf, 3));
      if (p.skinIndex && p.skinWeight) {
        g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(p.skinIndex, 4));
        g.setAttribute("skinWeight", new THREE.BufferAttribute(p.skinWeight, 4));
      }
      g.setIndex(new THREE.BufferAttribute(p.idx, 1));
      g.computeBoundingSphere();
      return g;
    };
    // Body: bind in the A-pose it was sculpted in, then hand it back to the animation.
    for (const n in BIND_POSE) this.j[n].rotation.z = BIND_POSE[n];
    const body = new THREE.SkinnedMesh(geo(H.body), mat);
    body.castShadow = true;
    body.frustumCulled = false;
    this.root.add(body);
    this.root.updateMatrixWorld(true);
    body.bind(new THREE.Skeleton(BODY_BONES.map((n) => this.j[n] as THREE.Bone)));
    for (const n in BIND_POSE) this.j[n].rotation.z = 0;
    this.root.updateMatrixWorld(true);
    // Head and hands ride on their bones.
    const head = new THREE.Mesh(geo(H.head), mat);
    head.castShadow = true;
    this.j.head.add(head);
    this.headMesh = this.j.head;
    for (const side of ["L", "R"] as const) {
      const m = new THREE.Mesh(geo(H.hands[side]), mat);
      m.castShadow = true;
      this.j["hand" + side].add(m);
    }
    // Real strands on the hair, brows and beard.
    const h = H.head;
    for (const kind of [1, 2]) {
      const tris: number[] = [];
      for (let t = 0; t < h.idx.length; t += 3) {
        const a = h.idx[t], b = h.idx[t + 1], c = h.idx[t + 2];
        if (h.furKind![a] === kind || h.furKind![b] === kind || h.furKind![c] === kind) tris.push(a, b, c);
      }
      if (!tris.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(h.pos, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(h.nrm, 3));
      g.setAttribute("color", new THREE.BufferAttribute(h.col, 3));
      const fur = new Float32Array(h.fur!.length);
      for (let v = 0; v < fur.length; v++) fur[v] = h.furKind![v] === kind ? h.fur![v] : 0;
      g.setAttribute("fur", new THREE.BufferAttribute(fur, 1));
      g.setIndex(tris);
      const long = L.hairStyle === "long" || L.hairStyle === "ponytail";
      const o: FurOpts = kind === 1 ? { shells: 14, density: long ? 1900 : 1500, gravity: long ? 0.35 : 0.1, thickness: long ? 0.36 : 0.42, curl: L.hairStyle === "curly" ? 0.9 : long ? 0.04 : 0.1 } : { shells: 10, density: 2100, gravity: 0.25, thickness: 0.38, curl: 0.3 };
      this.j.head.add(furShells(g, o));
    }
  }

  /** Hide the head (first-person views). */
  set headVisible(v: boolean) {
    if (this.headMesh) this.headMesh.visible = v;
    for (const k of ["lidL", "lidR"]) if (this.j[k]) this.j[k].visible = v;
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
    // Blink every few seconds (sometimes twice).
    this.blinkT -= dt;
    if (this.blinkT < 0) {
      this.blinkV = 1;
      this.blinkT = Math.random() < 0.2 ? 0.25 : 2 + Math.random() * 4;
    }
    this.blinkV = Math.max(0, this.blinkV - dt * 6.5);
    this.look += (THREE.MathUtils.clamp(this.lookYaw, -1, 1) - this.look) * Math.min(1, dt * 8);
    this.apply(this.target(state), 1 - Math.exp(-dt * (state === "golfhit" ? 30 : state === "golfaddr" ? 16 : state === "walk" || state === "run" ? 14 : 9)));
  }

  private apply(p: Pose, k: number) {
    // Lean into corners from the feet up.
    this.root.rotation.z += (this.lean - this.root.rotation.z) * k;
    const lid = Math.sin(Math.min(1, this.blinkV) * Math.PI) * 2.3;
    for (const name in this.j) {
      const o = this.j[name];
      if (name === "lidL" || name === "lidR") {
        o.rotation.x = lid;
        continue;
      }
      let r = p[name] ?? [0, 0, 0];
      // A real neck: the turn is shared by chest, neck and head, and never beyond ~70° in all.
      if (name === "chest" || name === "neck" || name === "head") {
        const share = name === "chest" ? 0.2 : name === "neck" ? 0.35 : 0.45;
        const lim = name === "chest" ? 0.25 : name === "neck" ? 0.45 : 0.55;
        r = [THREE.MathUtils.clamp(r[0], -0.6, 0.5), THREE.MathUtils.clamp(r[1] + this.look * share, -lim, lim), THREE.MathUtils.clamp(r[2], -0.3, 0.3)];
      }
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
      armL: [0.04, 0, -0.07 + shift * 0.02],
      armR: [0.04, 0, 0.07 + shift * 0.02],
      foreL: [-0.28, 0.25, 0],
      foreR: [-0.28, -0.25, 0],
      handL: [0.1, 0, 0.12],
      handR: [0.1, 0, -0.12],
      thighL: [-0.03, 0.08, -0.035 - shift * 0.035],
      thighR: [-0.03, -0.08, 0.035 - shift * 0.035],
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
        const A = run ? 0.6 + 0.28 * k : 0.34 + 0.1 * k; // hip swing
        const s = Math.sin(φ), c = Math.cos(φ);
        const TAU = Math.PI * 2;
        // One leg: phase 0 = heel strike; stance for the first half, swing for the second.
        const leg = (ph: number) => {
          const u = (((ph % TAU) + TAU) % TAU) / TAU;
          // The hip flexes quickly early in swing, then the leg reaches forward for the next step.
          const uw = u < 0.5 ? u : 0.5 + 0.5 * ((u - 0.5) / 0.5) ** 0.7;
          const thigh = -A * Math.cos(uw * TAU) - (run ? 0.2 * k : 0.06); // forward at strike, back at toe-off
          let knee: number, foot: number; // knee flexion; world pitch of the foot (− toes up)
          if (u < 0.5) {
            const st = u / 0.5;
            knee = run ? 0.45 * Math.sin(Math.PI * Math.min(1, st * 1.6)) + 0.1 : 0.06 + 0.24 * Math.sin(Math.PI * Math.min(1, st * 2.6)) * (st < 0.38 ? 1 : 0) + 0.55 * Math.max(0, (st - 0.7) / 0.3) ** 2;
            const strike = run ? -0.05 : -0.28;
            foot = st < 0.15 ? strike * (1 - st / 0.15) : 0;
            foot += (run ? 0.75 : 0.5) * Math.max(0, (st - 0.6) / 0.4) ** 1.6; // heel lifts, push off
          } else {
            const sw = (u - 0.5) / 0.5;
            knee = (run ? 1.5 + 0.5 * k : 0.9) * Math.sin(Math.PI * Math.min(1, sw ** 0.8 * 1.05)) ** 1.2 + (run ? 0.1 : 0.05);
            foot = sw < 0.25 ? (run ? 0.6 : 0.45) * (1 - sw / 0.25) : -0.12 * Math.sin(Math.PI * (sw - 0.25) / 0.75) - (sw > 0.8 ? (run ? 0.05 : 0.25) * ((sw - 0.8) / 0.2) : 0);
          }
          return [thigh, knee, foot - thigh - knee] as const;
        };
        const [tL, kL, fL] = leg(φ - Math.PI / 2);
        const [tR, kR, fR] = leg(φ + Math.PI / 2);
        p.thighL = [tL, 0, -0.02];
        p.thighR = [tR, 0, 0.02];
        p.shinL = [kL, 0, 0];
        p.shinR = [kR, 0, 0];
        p.footL = [fL, 0, 0];
        p.footR = [fR, 0, 0];
        // Arms swing against the legs, elbows bending more as the arm comes forward.
        const arm = run ? 0.5 + 0.35 * k : 0.3 + 0.1 * k;
        p.shoulderL = [0, 0, 0];
        p.shoulderR = [0, 0, 0];
        p.armL = [arm * s + (run ? 0.05 : 0.02), 0, run ? -0.12 : -0.08];
        p.armR = [-arm * s + (run ? 0.05 : 0.02), 0, run ? 0.12 : 0.08];
        p.foreL = [run ? -1.35 - 0.3 * Math.max(0, -s) : -0.22 - 0.35 * Math.max(0, -s), run ? 0.25 : 0.12, 0];
        p.foreR = [run ? -1.35 - 0.3 * Math.max(0, s) : -0.22 - 0.35 * Math.max(0, s), run ? -0.25 : -0.12, 0];
        p.handL = run ? [0, 0, 0.3] : [0.12, 0, 0.08];
        p.handR = run ? [0, 0, -0.3] : [0.12, 0, -0.08];
        // Pelvis turns with the swinging leg and drops a touch; the chest counter-turns; the head stays level.
        const lean = run ? 0.12 + 0.12 * k : 0.035;
        const tw = run ? 0.1 : 0.08;
        p.hips = [0, tw * s, c * 0.035];
        p.spine = [lean * 0.6, -tw * 0.6 * s, -c * 0.02];
        p.chest = [lean * 0.4, -(run ? 0.16 : 0.1) * s, 0];
        p.neck = [0, 0.05 * s, 0];
        p.head = [-lean * 0.9 - 0.01, 0.05 * s, -c * 0.015];
        // Lowest as the feet change over, highest as one leg passes under the body.
        const bob = Math.abs(c) - 0.5;
        p.__hip = [0, this.hipY - (run ? 0.05 + 0.04 * k : 0.018) + bob * (run ? 0.07 : 0.03), 0];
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
      case "cook": {
        // At the stove: left hand on the pan handle, right hand stirring in small circles.
        const st = t * 3.2;
        p.spine = [0.12, 0, 0];
        p.chest = [0.1, 0, 0];
        p.head = [0.35, 0, 0];
        p.armL = [-0.75, 0, -0.15];
        p.foreL = [-0.9, 0.3, 0];
        p.armR = [-0.65 + Math.sin(st) * 0.12, 0, 0.12 + Math.cos(st) * 0.1];
        p.foreR = [-1.05 + Math.cos(st) * 0.15, -0.3, 0];
        p.handR = [0.3, 0, 0];
        break;
      }
      case "eat": {
        // Seated at the table: fork from plate to mouth every few seconds.
        const c = Math.max(0, Math.sin(t * 1.4)) ** 2;
        p.thighL = [-1.5, 0, -0.06];
        p.thighR = [-1.5, 0, 0.06];
        p.shinL = [1.55, 0, 0];
        p.shinR = [1.55, 0, 0];
        p.spine = [0.12, 0, 0];
        p.chest = [0.06, 0, 0];
        p.armL = [-0.55, 0, -0.1];
        p.foreL = [-0.85, 0.25, 0];
        p.armR = [-0.45 - c * 0.35, 0, 0.12];
        p.foreR = [-0.9 - c * 1.1, -0.35, 0];
        p.head = [0.25 - c * 0.2, 0, 0];
        p.__hip = [0, 0.17, -0.05];
        break;
      }
      case "sleep": {
        // Lying on the back (the caller lays the root flat), breathing slowly.
        const b = Math.sin(t * 1.1) * 0.03;
        p.thighL = [0, 0, -0.06];
        p.thighR = [0, 0, 0.06];
        p.shinL = [0.12, 0, 0];
        p.shinR = [0.05, 0, 0];
        p.footL = [0.5, 0, -0.2];
        p.footR = [0.5, 0, 0.2];
        p.armL = [0.05, 0, -0.18];
        p.armR = [-0.5, 0, 0.35];
        p.foreL = [-0.2, 0, 0];
        p.foreR = [-1.6, 0, 0];
        p.chest = [b, 0, 0];
        p.head = [-0.1, 0.35, 0];
        p.__hip = [0, this.hipY, 0];
        break;
      }
      case "shower": {
        // Hands in the hair, head tipped back into the water.
        const w = Math.sin(t * 4) * 0.15;
        p.armL = [-1.5, 0, -0.75];
        p.armR = [-1.5, 0, 0.75];
        p.foreL = [-1.6 + w, 0.4, 0];
        p.foreR = [-1.6 - w, -0.4, 0];
        p.head = [-0.3, Math.sin(t * 0.7) * 0.2, 0];
        p.chest = [-0.06, 0, 0];
        break;
      }
      case "read": {
        // In an armchair with the newspaper open in both hands; a page turn now and then.
        const turn = Math.max(0, Math.sin(t * 0.35) - 0.92) * 8;
        p.thighL = [-1.45, 0, 0.0];
        p.thighR = [-1.3, 0, 0.12];
        p.shinL = [1.45, 0, 0];
        p.shinR = [1.2, 0, 0];
        p.spine = [-0.12, 0, 0];
        p.armL = [-0.75, 0, -0.25];
        p.armR = [-0.75 - turn * 0.2, 0, 0.25 + turn * 0.3];
        p.foreL = [-1.05, 0.5, 0];
        p.foreR = [-1.05, -0.5 - turn * 0.4, 0];
        p.head = [0.32, Math.sin(t * 0.5) * 0.12, 0];
        p.__hip = [0, 0.17, -0.05];
        break;
      }
      case "sitphone": {
        // On the sofa scrolling: thumb flicks, head down.
        const f = Math.max(0, Math.sin(t * 2.3)) * 0.12;
        p.thighL = [-1.4, 0, -0.08];
        p.thighR = [-1.25, 0, 0.18];
        p.shinL = [1.3, 0, 0];
        p.shinR = [1.1, 0, 0];
        p.spine = [-0.2, 0, 0];
        p.chest = [0.05, 0, 0];
        p.armR = [-0.5, 0, 0.1];
        p.foreR = [-1.75, -0.2, 0];
        p.handR = [0.2 + f, 0, 0];
        p.armL = [-0.15, 0, -0.2];
        p.foreL = [-0.6, 0.3, 0];
        p.head = [0.45, 0, 0];
        p.__hip = [0, 0.17, -0.05];
        break;
      }
      case "type": {
        // At a desk: hands on the keyboard, eyes on the screens.
        const k = Math.sin(t * 9) * 0.05;
        p.thighL = [-1.5, 0, -0.06];
        p.thighR = [-1.5, 0, 0.06];
        p.shinL = [1.5, 0, 0];
        p.shinR = [1.5, 0, 0];
        p.armL = [-0.5, 0, -0.1];
        p.armR = [-0.5, 0, 0.1];
        p.foreL = [-1.0 + k, 0.2, 0];
        p.foreR = [-1.0 - k, -0.2, 0];
        p.head = [-0.05, Math.sin(t * 0.4) * 0.25, 0];
        p.__hip = [0, 0.17, -0.05];
        break;
      }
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
      case "golfaddr":
      case "golfhit": {
        // A golf swing, side-on to the target (which is on the figure's +x side):
        // address (bent knees, hinged at the hips, hands together low), turn back to the
        // top, then down through impact into a high, balanced finish facing the target.
        const ease = (x: number) => x * x * (3 - 2 * x);
        let q: Pose;
        if (state === "golfaddr") q = mixPose(GOLF.address, GOLF.top, ease(Math.min(1, this.golfB)));
        else {
          const from = mixPose(GOLF.address, GOLF.top, ease(Math.min(1, this.golfB)));
          q = a < 0.14 ? mixPose(from, GOLF.impact, a / 0.14) : mixPose(GOLF.impact, GOLF.finish, ease(Math.min(1, (a - 0.14) / 0.42)));
        }
        Object.assign(p, q);
        p.__hip = [0, this.hipY - 0.06, -0.02];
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
