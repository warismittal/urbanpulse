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
import { BIND_POSE, BODY_BONES, bindTransforms, faceMorphs, sculptHero, type JointDef, type Paint, type Part } from "./sculpt3d";
import { buildDupatta, buildWaves, dupattaMaterial, wavesMaterial } from "./hair3d";
import { mergeParts } from "./vehicles";

export type AvatarState = "idle" | "walk" | "run" | "jump" | "wave" | "dance" | "bhangra" | "salsa" | "moonwalk" | "kiss" | "sip" | "pillion" | "sit" | "drive" | "bike" | "pockets" | "phone" | "shoot" | "swing" | "kick" | "golfaddr" | "golfhit" | "cook" | "eat" | "sleep" | "shower" | "read" | "sitphone" | "type" | "ride" | "flex" | "call" | "selfie" | "racing" | "chess" | "readbook" | "readstand" | "carry" | Workout;

/** Gym exercises: each one a repeating movement (see Avatar.rep). */
export type Workout = "pushup" | "bench" | "muscleup" | "squat" | "curl" | "deadlift" | "press";
/** Seconds per rep. */
export const WORKOUT_PERIOD: Record<Workout, number> = { pushup: 1.9, bench: 2.5, muscleup: 3.8, squat: 2.8, curl: 2.4, deadlift: 3.2, press: 2.6 };
export const isWorkout = (s: string): s is Workout => s in WORKOUT_PERIOD;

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
  /** "swept": his thick hair swept back and to the side; "waves": her waist-length waves. */
  hairStyle?: "quiff" | "curly" | "long" | "ponytail" | "wavy" | "swept" | "waves" | "flow";
  /** Her face-framing lengths in front of the shoulders (with "waves"). */
  framing?: boolean;
  /** A sheer dupatta over both shoulders: chiffon colour and its lace / embroidery colour. */
  dupatta?: { color: string; accent: string };
  /** Her nose pin (a small gold stud). */
  nosePin?: boolean;
  /** Her legs in fitted trousers under a dress (churidar under a kurta). */
  leggings?: boolean;
  /** His muscular build filling his clothes (default on). */
  muscle?: boolean;
  /** Iris colour (his references: light grey-green). */
  eyes?: string;
  /** Lighter colour the long waves fade to at the ends (balayage). */
  tips?: string;
  /** Her hair bow at the back of the head, in this colour. */
  bow?: string;
  /** His chest hair (shows with an open shirt or bare chest). */
  chestHair?: boolean;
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
  /**
   * A painted portrait for the face (URL of an aligned face texture, see public/faces/README):
   * projected onto the head with its own eyes, brows and stubble, blinking and taking expressions.
   */
  portrait?: string;
  /** The head shape the portrait is built for (see HeroOpts.fit). */
  portraitFit?: string;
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
// (Fabrics are matte, like real cloth — no plastic sheen.)
const NYLON: Surf = [0.62, 0, 0.5];
const RIB: Surf = [0.92, 0, 0.9];
const COTTON: Surf = [0.94, 0, 0.6];
const DENIM: Surf = [0.9, 0, 1];
const LEATHER: Surf = [0.52, 0, 0.15];
const RUBBER: Surf = [0.82, 0, 0.25];
const STEEL: Surf = [0.22, 1, 0];
const LENS: Surf = [0.06, 0.7, 0];
const FLEECE: Surf = [0.96, 0, 0.8];
const KNIT: Surf = [0.97, 0, 0.85];
const EYEBALL: Surf = [0.08, 0, 0];
const FRAME: Surf = [0.3, 0.5, 0];
const SATIN_S: Surf = [0.48, 0, 0.35];
/** Facial expressions (morph shapes plus the eyelids and a little head language). */
export type Expression = "neutral" | "soft" | "smile" | "grin" | "smoulder" | "wink" | "smirk" | "pout" | "surprised";
const EXPR_SHAPES = ["smile", "grin", "browUp", "browDown", "smirk", "pout"] as const;
const EXPRESSIONS: Record<Expression, { m: Partial<Record<(typeof EXPR_SHAPES)[number], number>>; lidL: number; lidR: number; head: [number, number, number] }> = {
  // Lid values: the lid's rest angle tucks it behind the eye; ~1.5 brings its edge just over the
  // top of the iris (a relaxed, slightly hooded look), ~1.8 is half-closed, 2.3 shut.
  neutral: { m: { browDown: 0.25 }, lidL: 1.42, lidR: 1.42, head: [0, 0, 0] },
  /** Her resting face: the hint of a smile. */
  soft: { m: { smile: 0.3, browUp: 0.15 }, lidL: 1.12, lidR: 1.12, head: [0, 0, 0.03] },
  smile: { m: { smile: 1 }, lidL: 1.45, lidR: 1.45, head: [0.02, 0, 0.04] },
  grin: { m: { grin: 1, browUp: 0.3 }, lidL: 1.75, lidR: 1.75, head: [-0.06, 0, 0.06] },
  smoulder: { m: { browDown: 0.8, smirk: 0.35 }, lidL: 1.8, lidR: 1.8, head: [0.1, 0.12, -0.05] },
  wink: { m: { smirk: 1, smile: 0.3 }, lidL: 2.3, lidR: 1.45, head: [0.03, -0.08, 0.1] },
  smirk: { m: { smirk: 1, browDown: 0.25 }, lidL: 1.6, lidR: 1.6, head: [0.05, 0.1, -0.04] },
  pout: { m: { pout: 1, browUp: 0.4 }, lidL: 1.38, lidR: 1.38, head: [0.03, 0, 0.12] },
  surprised: { m: { browUp: 1, pout: 0.3 }, lidL: 0.95, lidR: 0.95, head: [-0.08, 0, 0] },
};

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

/** Chain links (his curb link, her fine link): one shape shared by every link. */
const LINKS = [new THREE.TorusGeometry(0.0031, 0.0011, 5, 10), new THREE.TorusGeometry(0.0021, 0.0006, 4, 8)];
/** Portrait face textures, loaded once per URL. */
const FACES = new Map<string, THREE.Texture>();
const BLANK = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
BLANK.needsUpdate = true;
let SHARED: THREE.MeshStandardMaterial | null = null;
/** One material for every figure: per-vertex roughness/metal, procedural weave, denim twill and skin warmth. */
export function figureMaterial() {
  if (SHARED) return SHARED;
  SHARED = makeFigureMaterial();
  return SHARED;
}
/**
 * A hero figure's own copy of the figure material (same shader program), so its dress can
 * swing to its own movement: uFlow = (sway x, sway z, time, speed), in the figure's space.
 */
export function heroMaterial() {
  return makeFigureMaterial();
}
function makeFigureMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0 });
  const uFlow = { value: new THREE.Vector4(0, 0, 0, 0) };
  m.userData.uFlow = uFlow;
  // Portrait face: the art, where it sits on the head (x0, y0, w, h in head space), its lids
  // (0 open → 1 shut, per eye); and sweat (0 dry → 1 dripping).
  const U = {
    uFace: { value: BLANK as THREE.Texture },
    uFaceOn: { value: 0 },
    uFaceRect: { value: new THREE.Vector4(-0.09, -0.05, 0.18, 0.24) },
    uLids: { value: new THREE.Vector2(0, 0) },
    uSweat: { value: 0 },
    uPump: { value: new THREE.Vector4(0, 0, 0, 0) },
  };
  m.userData.face = U;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFlow = uFlow;
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 surf;\nattribute vec4 feat;\nattribute float flow;\nattribute float photo;\nattribute vec4 musc;\nuniform vec4 uPump;\nvarying float vPump;\nuniform vec4 uFlow;\nvarying vec3 vSurf;\nvarying vec3 vLoc;\nvarying vec4 vFeat;\nvarying float vPhoto;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSurf = surf;\nvLoc = position;\nvFeat = feat;\nvPhoto = photo;\nvPump = dot(musc.xyz, uPump.xyz) + (1.0 - musc.w) * uPump.w;\ntransformed += objectNormal * vPump * 0.0055; // the pump: worked muscles swell")
      .replace(
        "#include <skinning_vertex>",
        `#include <skinning_vertex>
if (flow > 0.0) {
  // A skirt that moves: it trails the walk, swings out on turns and ripples at the hem.
  float f2 = flow * flow;
  float a = atan(transformed.x, transformed.z);
  transformed.x += uFlow.x * f2;
  transformed.z += uFlow.y * f2;
  float rip = sin(uFlow.z * (2.2 + uFlow.w * 0.9) + a * 5.0) * 0.5 + sin(uFlow.z * 1.3 + a * 3.0 + 1.7) * 0.5;
  vec2 out2 = normalize(vec2(transformed.x, transformed.z) + 1e-4);
  transformed.xz += out2 * rip * f2 * (0.006 + min(uFlow.w, 3.0) * 0.006);
  transformed.y += rip * f2 * 0.004 * min(uFlow.w, 3.0);
}`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vSurf;
varying vec3 vLoc;
varying vec4 vFeat;
varying float vPhoto;
varying float vPump;
uniform sampler2D uFace;
uniform float uFaceOn;
uniform vec4 uFaceRect;
uniform vec2 uLids;
uniform float uSweat;
float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
// Sweat: beads on the skin, more of them the more you sweat (a dome height 0..1).
float sweatBead(vec3 p) {
  vec3 q = p * 190.0, c = floor(q);
  float h = h3(c + 11.7);
  if (h > uSweat * 0.5) return 0.0;
  vec3 o = vec3(h3(c + 1.3), h3(c + 2.9), h3(c + 4.1)) * 0.6 + 0.2;
  float r = 0.16 + 0.22 * h3(c + 8.8);
  float d = length((q - c - o) * vec3(1.0, 0.8, 1.0)); // a little elongated as they run
  return smoothstep(r, 0.0, d);
}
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
    // Veins: raised blue-green lines running along the forearms and biceps.
    if (vFeat.y > 0.01) {
      vec3 q = vLoc * vec3(22.0, 7.0, 22.0);
      float r1 = abs(n3(q) - 0.5), r2 = abs(n3(q * 1.7 + 9.1) - 0.5);
      float line = smoothstep(0.03, 0.0, r1) * 0.8 + smoothstep(0.022, 0.0, r2) * 0.5;
      line *= vFeat.y * smoothstep(0.35 - vPump * 0.12, 0.6, n3(vLoc * 9.0 + 3.0)) * (1.0 + vPump * 0.8); // pumped: more, fuller veins
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.8, 0.86), clamp(line, 0.0, 0.7));
    }
    // Moles: a few small dark-brown dots scattered over the skin.
    if (vFeat.z > 0.01) {
      vec3 cell = floor(vLoc * 26.0);
      float h = h3(cell + 7.3);
      if (h > 1.0 - 0.07 * vFeat.z) {
        vec3 c = cell + 0.5 + (vec3(h3(cell + 1.1), h3(cell + 2.2), h3(cell + 3.3)) - 0.5) * 0.6;
        float d = length(vLoc * 26.0 - c);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.09, 0.06), smoothstep(0.1, 0.05, d) * 0.9);
      }
    }
    if (uSweat > 0.0) diffuseColor.rgb *= 1.0 - 0.07 * uSweat; // wet skin reads a touch darker
    // Chest hair: fine dark strands, densest at the sternum, a line down the stomach.
    if (vFeat.x > 0.01) {
      vec3 hq = vLoc * vec3(700.0, 260.0, 700.0);
      float s1 = n3(hq), s2 = n3(hq * 1.9 + 5.0), clump = n3(vLoc * 70.0);
      float hair = smoothstep(0.62, 0.8, max(s1, s2 * 0.95)) * smoothstep(1.0 - vFeat.x * 1.1, 1.0, clump * 0.6 + vFeat.x * 0.7);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035, 0.024, 0.018), clamp(hair, 0.0, 1.0) * 0.92);
      diffuseColor.rgb *= 1.0 - vFeat.x * 0.12; // a soft shadow under it
    }
  }
  // Portrait: the art on the face, with the upper lids drawn down over the painted eyes for
  // blinks, winks and a smoulder (the skin just above each eye stands in for the lid).
  if (uFaceOn > 0.5 && vPhoto > 0.0) {
    vec2 uv = (vLoc.xy - uFaceRect.xy) / uFaceRect.zw;
    vec4 t = texture2D(uFace, uv);
    for (int i = 0; i < 2; i++) {
      float side = i == 0 ? -1.0 : 1.0;
      float cl = i == 0 ? uLids.x : uLids.y;
      if (cl < 0.01) continue;
      vec2 d = vec2(vLoc.x - side * 0.036, vLoc.y - 0.0992);
      float e = (d.x * d.x) / (0.0168 * 0.0168) + (d.y * d.y) / (0.0066 * 0.0066);
      if (e > 1.0) continue;
      // The lid's edge comes down from the top of the eye (curved, lowest in the middle).
      float edge = 0.0066 - cl * 0.0134 + d.x * d.x * 14.0;
      float cover = smoothstep(edge - 0.0006, edge + 0.0006, d.y) * smoothstep(1.0, 0.75, e);
      // Lid skin: the art has almost no visible lid (the brow sits low), so borrow the skin
      // just under the eye, a touch darker towards the crease.
      vec4 lid = texture2D(uFace, (vec2(vLoc.x, 0.0992 - 0.0115 - d.y * 0.3) - uFaceRect.xy) / uFaceRect.zw);
      lid.rgb *= 0.97 - 0.12 * smoothstep(0.0, 0.0066, d.y);
      // Lashes along the closing edge.
      lid.rgb *= 1.0 - 0.75 * smoothstep(0.0012, 0.0, abs(d.y - edge)) * smoothstep(0.1, 0.4, cl);
      t.rgb = mix(t.rgb, lid.rgb, cover);
    }
    vec3 art = pow(t.rgb, vec3(2.2));
    float wA = t.a * vPhoto;
    diffuseColor.rgb = mix(diffuseColor.rgb, art, wA);
  }
}`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
roughnessFactor = vSurf.x;
// Sweat: skin goes glossy, the beads glossier still.
if (vSurf.z < 0.0 && uSweat > 0.0) roughnessFactor = mix(roughnessFactor, 0.32, uSweat * 0.75) * (1.0 - sweatBead(vLoc) * 0.6);`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
if (vSurf.z > 0.05) {
  // Cloth: a fine woven relief (threads catch the light), so fabric reads as fabric.
  float wv = (sin(vLoc.x * 1500.0) * sin(vLoc.y * 1500.0) * 0.5 + n3(vLoc * 260.0) * 0.5) * 0.00012 * vSurf.z;
  vec3 cx = dFdx(-vViewPosition), cy = dFdy(-vViewPosition);
  vec2 cd = vec2(dFdx(wv), dFdy(wv));
  vec3 c1 = cross(cy, normal), c2 = cross(normal, cx);
  float cdet = dot(cx, c1) * faceDirection;
  normal = normalize(abs(cdet) * normal - sign(cdet) * (cd.x * c1 + cd.y * c2));
}
if (vSurf.z < 0.0 && uSweat > 0.02) {
  // Beads stand up off the skin: bump the normal with their height.
  float hgt = sweatBead(vLoc) * 0.00045;
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec2 dh = vec2(dFdx(hgt), dFdy(hgt));
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
}`,
      )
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
  m.customProgramCacheKey = () => "urbanpulse-figure-3";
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
    const SATIN: Surf = [0.5, 0, 0.35];
    H = sculptHero(defs, {
      hoodie,
      gym: L.outfit === "gym" && !female,
      dress: dress ? { hem: dress.hem, flare: dress.flare, sleeve: dress.sleeve, dots: !!dress.dots } : undefined,
      curly: L.hairStyle === "curly",
      wavy: (L.hairStyle === "wavy" || L.hairStyle === "flow") && !female,
      muscle: !female && L.muscle !== false,
      leggings: female && !!L.leggings,
      swept: L.hairStyle === "swept" && !female,
      chestHair: !female && L.chestHair !== false,
      veins: !female,
      beard: L.beardOn && !female,
      stubble: !!L.stubble,
      portrait: !!L.portrait,
      fit: L.portraitFit,
      female,
      long: L.hairStyle === "long" || L.hairStyle === "ponytail" ? L.hairStyle : L.hairStyle === "waves" ? "long" : undefined,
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
  private fem = false;
  /** The face: set an expression and it eases in (morphs, lids, a tilt of the head). */
  expression: Expression = "neutral";
  private exprW = EXPR_SHAPES.map(() => 0);
  private lidBase = [1.4, 1.4];
  private headTilt: [number, number, number] = [0, 0, 0];
  private morphMeshes: THREE.Mesh[] = [];
  private morphShells: THREE.InstancedMesh[] = [];
  private flowU: { value: THREE.Vector4 } | null = null;
  private hairU: { value: THREE.Vector4 }[] = [];
  /** Spring state for the skirt and hair (figure space, metres) and its velocity. */
  private sw = { x: 0, z: 0, vx: 0, vz: 0, hx: 0, hz: 0, hvx: 0, hvz: 0 };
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
    const mat = opts.material ?? (hero ? heroMaterial() : figureMaterial());
    this.fem = L.body === "female";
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
    if (L.chain && this.j.chest && !sculpt) {
      const fem = L.body === "female";
      const col = L.chain === "gold" ? "#d8b24a" : "#d3d6da";
      // His: a curb chain of interlocking links lying on the chest (closer links read as a chain, not beads).
      const n = fem ? 76 : 124, rx = fem ? 0.066 : 0.086, y0 = fem ? 0.292 : 0.298, drop = fem ? 0.06 : 0.088, zf = fem ? 0.086 : 0.13, zb = fem ? -0.058 : -0.084;
      for (let k = 0; k < n; k++) {
        const t = (k / n) * Math.PI * 2, c = Math.cos(t);
        const x = Math.sin(t) * rx, y = y0 - drop * Math.max(0, c) ** 1.6, z = c > 0 ? 0.012 + (zf - 0.012) * c : 0.012 + (0.012 - zb) * c;
        add("chest", LINKS[fem ? 1 : 0].clone(), col, STEEL, x, y, z, 1, 1.5, 1, k % 2 ? Math.PI / 2 : 0.25, 0, t);
      }
      if (fem) add("chest", new THREE.OctahedronGeometry(0.007), col, STEEL, 0, y0 - drop - 0.01, zf + 0.002, 1, 1.2, 0.5);
    }

    /* Head: sculpted skull, full cheeks, beard and hair with real strands (hero), glasses. */
    // (Her head sits a little lower on the neck: a natural neck, not a long stalk.)
    const head = J("head", this.j.neck, 0, this.fem && sculpt ? 0.055 : 0.1, this.fem && sculpt ? 0.014 : 0.008);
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
      } else if (!(sculpt && L.portrait)) {
        // Real eyes: glossy whites, a brown iris, pupil and catchlight, and lids that blink.
        // (A portrait face paints its own eyes.)
        const her = L.body === "female";
        const ex = s * 0.036, ey = 0.098, ez = her && sculpt ? 0.085 : 0.094;
        add("head", sph(0.0128, 16, 12), "#efe9e1", EYEBALL, ex, ey, ez);
        // Hers: a slightly larger, warmer iris and pupil — a softer, sweeter gaze.
        add("head", sph(her ? 0.0074 : 0.0068, 14, 10), L.eyes ?? (her ? "#5a3219" : "#4b2a15"), EYEBALL, ex, ey, ez + (her ? 0.0092 : 0.0096), 1, 1, 0.5);
        if (L.eyes) add("head", new THREE.TorusGeometry(her ? 0.0067 : 0.0065, 0.0009, 4, q(18)), new THREE.Color(L.eyes).multiplyScalar(0.45).getStyle(), EYEBALL, ex, ey, ez + (her ? 0.0103 : 0.0106)); // the darker limbal ring
        add("head", sph(her ? 0.0037 : 0.0031, 10, 8), "#0b0705", EYEBALL, ex, ey, ez + (her ? 0.0116 : 0.0118), 1, 1, 0.5);
        add("head", sph(0.0013, 6, 4), "#ffffff", EYEBALL, ex - s * 0.002, ey + 0.0026, ez + 0.0128);
        J("lid" + side, head, ex, ey, ez);
        const lid = new THREE.SphereGeometry(0.0138, q(16), q(8), 0, Math.PI * 2, 0, Math.PI / 2);
        lid.rotateX(-1.45);
        add("lid" + side, lid, L.skin, SKIN);
        add("lid" + side, new THREE.TorusGeometry(0.0128, her ? 0.0016 : sculpt ? 0.0007 : 0.0012, 4, q(16), Math.PI), "#1a120d", HAIR, 0, 0.001, 0.003, 1, 0.5, 1, -0.4); // lashes
        if (her && sculpt) {
          // Her lower lid: a soft skin rim over the bottom of the eyeball, so the eye is almond-shaped.
          const low = new THREE.SphereGeometry(0.0137, q(16), q(6), 0, Math.PI * 2, Math.PI * 0.66, Math.PI * 0.34);
          low.rotateX(0.32);
          add("head", low, L.skin, SKIN, ex, ey, ez);
        }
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
    if (L.nosePin && L.body === "female") {
      add("head", sph(0.0017, 8, 6), GOLD, STEEL, -0.0104, 0.0675, 0.0985); // a tiny gold stud on the left nostril
      add("head", sph(0.0008, 6, 4), "#ffffff", EYEBALL, -0.0104, 0.0682, 0.1003);
    }
    if (L.bindi && L.body === "female") add("head", sph(0.0028, 8, 6), "#b3122e", EYEBALL, 0, 0.122, 0.0915, 1, 1, 0.4);
    if (L.clip && L.body === "female") {
      // Tortoiseshell claw clip holding the hair half-up at the back.
      const tort = "#6b3a1c";
      add("head", new THREE.TorusGeometry(0.024, 0.008, 6, q(16), Math.PI), tort, LENS, 0, 0.16, -0.098, 1.2, 1, 0.7, 0.4);
      for (let k = 0; k < 5; k++) add("head", new THREE.BoxGeometry(0.006, 0.024, 0.006), k % 2 ? "#a0632e" : tort, LENS, -0.024 + k * 0.012, 0.15, -0.106, 1, 1, 1, 0.6);
      add("head", sph(0.009, 8, 6), "#a0632e", LENS, 0, 0.172, -0.09, 1.6, 0.7, 0.8);
    }

    if (L.hairStyle === "ponytail") add("head", new THREE.TorusGeometry(0.02, 0.0065, 8, q(20)), "#c3262d", COTTON, 0, 0.145, -0.104, 1, 1, 1, 0.5); // scrunchie
    if (L.bow && L.body === "female") {
      // A satin bow at the back of the head: two soft loops, a knot, and two tails.
      for (const s of [-1, 1]) {
        add("head", sph(0.026, 14, 10), L.bow, SATIN_S, s * 0.03, 0.118, -0.112, 1.25, 0.72, 0.42, 0.25, 0, s * -0.32);
        add("head", new THREE.BoxGeometry(0.014, 0.05, 0.003), L.bow, SATIN_S, s * 0.012, 0.085, -0.116, 1, 1, 1, 0.2, 0, s * 0.35);
      }
      add("head", sph(0.0105, 10, 8), new THREE.Color(L.bow).multiplyScalar(0.88).getStyle(), SATIN_S, 0, 0.117, -0.12, 1, 1.15, 0.8);
    }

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
    this.heroMat = mat;
    const H = heroSculpt(L, defs);
    const geo = (p: Part) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(p.pos, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(p.nrm, 3));
      g.setAttribute("color", new THREE.BufferAttribute(p.col, 3));
      g.setAttribute("surf", new THREE.BufferAttribute(p.surf, 3));
      if (p.feat) g.setAttribute("feat", new THREE.BufferAttribute(p.feat, 4));
      if (p.flow) g.setAttribute("flow", new THREE.BufferAttribute(p.flow, 1));
      if (p.musc) g.setAttribute("musc", new THREE.BufferAttribute(p.musc, 4));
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
    const skeleton = new THREE.Skeleton(BODY_BONES.map((n) => this.j[n] as THREE.Bone));
    body.bind(skeleton);
    this.flowU = (mat as THREE.MeshStandardMaterial).userData?.uFlow ?? null;
    // Strand hair: her long waves to the waist (with face-framing lengths), his medium-length
    // waves to the collar — real strands, skinned to the same skeleton.
    const W = bindTransforms(defs);
    if (L.chain) this.chain(L, H.body.pos, W.chest.t, mat);
    if (L.hairStyle === "waves" || (L.hairStyle === "flow" && L.body !== "female")) {
      const hg = buildWaves({
        length: L.hairStyle === "flow" ? "collar" : "waist",
        front: L.hairStyle === "waves" && L.framing !== false ? 70 : 0,
        head: W.head.t,
        neckY: W.neck.t[1],
        chestY: W.chest.t[1],
        spineY: W.spine.t[1],
        hipsY: W.hips.t[1],
        body: H.body.pos,
        bones: { head: BODY_BONES.indexOf("head"), neck: BODY_BONES.indexOf("neck"), chest: BODY_BONES.indexOf("chest"), spine: BODY_BONES.indexOf("spine") },
        color: L.hair,
        tips: L.tips,
      });
      const hm = wavesMaterial();
      this.hairU.push(hm.userData.uHair);
      const waves = new THREE.SkinnedMesh(hg, hm);
      waves.castShadow = true;
      waves.frustumCulled = false;
      this.root.add(waves);
      waves.bind(skeleton);
    }
    // Her dupatta: sheer chiffon over both shoulders.
    if (L.dupatta && L.body === "female") {
      const dg = buildDupatta({
        chestY: W.chest.t[1],
        spineY: W.spine.t[1],
        hipsY: W.hips.t[1],
        neckY: W.neck.t[1],
        shoulderL: W.shoulderL.t,
        shoulderR: W.shoulderR.t,
        body: H.body.pos,
        bones: { neck: BODY_BONES.indexOf("neck"), chest: BODY_BONES.indexOf("chest"), spine: BODY_BONES.indexOf("spine"), hips: BODY_BONES.indexOf("hips") },
      });
      const dm = dupattaMaterial(L.dupatta.color, L.dupatta.accent);
      this.hairU.push(dm.userData.uHair);
      const d = new THREE.SkinnedMesh(dg, dm);
      d.frustumCulled = false;
      d.renderOrder = 2;
      this.root.add(d);
      d.bind(skeleton);
    }
    for (const n in BIND_POSE) this.j[n].rotation.z = 0;
    this.root.updateMatrixWorld(true);
    // Head and hands ride on their bones.
    const hg = geo(H.head);
    if (L.portrait) this.portrait(L.portrait, hg, H.head, mat);
    // Expression shapes, shared with the hair, brow and beard shells (same vertices).
    const morphs = faceMorphs(H.head.pos, L.body === "female", !!L.portrait, L.portraitFit);
    const morphAttrs = EXPR_SHAPES.map((k) => new THREE.BufferAttribute(morphs[k], 3));
    hg.morphAttributes.position = morphAttrs;
    hg.morphTargetsRelative = true;
    const head = new THREE.Mesh(hg, mat);
    head.castShadow = true;
    head.updateMorphTargets?.();
    this.morphMeshes.push(head);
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
      // Expression morphs ride on the beard shells only (smile and pout move it); the hair and
      // brow shells skip them, which keeps their vertex shader light.
      if (kind === 2) {
        g.morphAttributes.position = morphAttrs;
        g.morphTargetsRelative = true;
      }
      const long = L.hairStyle === "long" || L.hairStyle === "ponytail" || L.hairStyle === "waves";
      const o: FurOpts = kind === 1 ? L.hairStyle === "curly" ? { shells: 14, density: 1500, gravity: 0.1, thickness: 0.42, curl: 0.9 } : { shells: 18, density: long ? 1100 : 950, gravity: long ? 0.35 : 0.1, thickness: 0.3, curl: long ? 0.04 : 0.08, streak: 0.07 } : L.portrait
            ? { shells: 4, density: 2600, gravity: 0.05, thickness: 0.11, curl: 0.25 } // fine, sparse stubble over the art's skin
            : { shells: 10, density: 2100, gravity: 0.25, thickness: 0.38, curl: 0.3 };
      const shells = furShells(g, o);
      // The shells share the face's expression shapes: give every instance its weights now
      // (an instanced mesh with morph targets needs its morph texture before the first draw).
      if (kind === 2) shells.updateMorphTargets?.();
      if (kind === 2 && shells.setMorphAt) {
        const zero = { morphTargetInfluences: EXPR_SHAPES.map(() => 0) } as unknown as THREE.Mesh;
        for (let i = 0; i < shells.count; i++) shells.setMorphAt(i, zero);
        this.morphShells.push(shells);
      }
      this.j.head.add(shells);
    }
  }

  /**
   * The chain: separate interlocking links running right round the neck — over the traps at the
   * back, along the sides of the neck, down onto the chest at the front — each one laid on the
   * body's surface (found from the sculpted body), so it neither floats nor sinks in.
   */
  private chain(L: AvatarLook, body: Float32Array, chest: readonly number[], mat: THREE.Material) {
    const fem = L.body === "female";
    const N = fem ? 110 : 150, link = fem ? 0.0021 : 0.003, tube = fem ? 0.0006 : 0.00105;
    const yb = fem ? 0.312 : 0.322, yf = fem ? 0.235 : 0.222;
    // Body points near the neck ring, in the chest's space.
    const pts: number[] = [];
    for (let i = 0; i < body.length; i += 3) {
      const x = body[i] - chest[0], y = body[i + 1] - chest[1], z = body[i + 2] - chest[2];
      if (y > yf - 0.03 && y < yb + 0.03 && Math.hypot(x, z) < 0.16) pts.push(x, y, z);
    }
    const zc = -0.004;
    const ring: THREE.Vector3[] = [];
    for (let k = 0; k < N; k++) {
      const t = (k / N) * Math.PI * 2, c = Math.cos(t);
      const y = yb - (yb - yf) * Math.max(0, c) ** 1.7;
      const dx = Math.sin(t), dz = c;
      // The outermost surface along this direction at this height (a thin slice), plus the link.
      let r = 0.05;
      for (let i = 0; i < pts.length; i += 3) {
        if (Math.abs(pts[i + 1] - y) > 0.006) continue;
        const px = pts[i], pz = pts[i + 2] - zc, pr = Math.hypot(px, pz);
        if (pr < 1e-4 || (px * dx + pz * dz) / pr < 0.9986) continue; // within ~3°
        if (pr > r && pr < 0.15) r = pr;
      }
      ring.push(new THREE.Vector3(dx * (r + tube * 2.2), y, zc + dz * (r + tube * 2.2)));
    }
    // Smooth the path so the chain drapes in an even curve.
    for (let it = 0; it < 3; it++) {
      const sm = ring.map((p, k) => p.clone().add(ring[(k + 1) % N]).add(ring[(k + N - 1) % N]).multiplyScalar(1 / 3));
      ring.forEach((p, k) => p.lerp(sm[k], 0.6));
    }
    const col = L.chain === "gold" ? "#d8b24a" : "#d3d6da";
    const links: THREE.BufferGeometry[] = [];
    const m = new THREE.Matrix4(), T = new THREE.Vector3(), Nn = new THREE.Vector3(), B = new THREE.Vector3();
    for (let k = 0; k < N; k++) {
      const p = ring[k];
      T.subVectors(ring[(k + 1) % N], ring[(k + N - 1) % N]).normalize();
      Nn.set(p.x, 0, p.z - zc).normalize();
      B.crossVectors(T, Nn).normalize();
      Nn.crossVectors(B, T);
      // Alternate links lie flat and on edge, so each one threads through the next.
      const g = new THREE.TorusGeometry(link, tube, 6, 12);
      g.scale(1.55, 1, 1);
      if (k % 2) m.makeBasis(T, Nn, B);
      else m.makeBasis(T, B, Nn);
      m.setPosition(p);
      g.applyMatrix4(m);
      links.push(paint(g, col, STEEL));
    }
    if (fem) {
      const g = new THREE.OctahedronGeometry(0.007);
      g.scale(1, 1.2, 0.5);
      g.translate(ring[0].x, ring[0].y - 0.011, ring[0].z + 0.002);
      links.push(paint(g, col, STEEL));
    }
    const mesh = new THREE.Mesh(mergeSurf(links), mat);
    mesh.castShadow = true;
    this.j.chest.add(mesh);
  }
  /** Portrait face: where the art goes on the head (skin facing forward), and the art itself. */
  private faceU: { uFaceOn: { value: number }; uLids: { value: THREE.Vector2 }; uSweat: { value: number }; uFace: { value: THREE.Texture } } | null = null;
  private portrait(url: string, g: THREE.BufferGeometry, h: Part, mat: THREE.Material) {
    const n = h.pos.length / 3, w = new Float32Array(n);
    for (let v = 0; v < n; v++) {
      if (h.furKind && h.furKind[v] === 1) continue; // (the stubble's base shows the art; strands grow over it)
      const nz = h.nrm[v * 3 + 2], z = h.pos[v * 3 + 2];
      w[v] = THREE.MathUtils.smoothstep(nz, 0.05, 0.45) * THREE.MathUtils.smoothstep(z, 0.0, 0.03);
    }
    g.setAttribute("photo", new THREE.BufferAttribute(w, 1));
    const U = (mat as THREE.MeshStandardMaterial).userData?.face;
    if (!U) return;
    this.faceU = U;
    if (typeof window === "undefined") return;
    let tex = FACES.get(url);
    if (!tex) {
      tex = new THREE.TextureLoader().load(url, (t) => {
        t.userData.ready = true;
        for (const f of t.userData.waiting ?? []) f();
      });
      tex.anisotropy = 4;
      tex.userData.waiting = [];
      FACES.set(url, tex);
    }
    const on = () => {
      U.uFace.value = tex!;
      U.uFaceOn.value = 1;
    };
    if (tex.userData.ready) on();
    else tex.userData.waiting.push(on);
  }
  /** The gym pump per muscle group (arms, chest, shoulders/back, legs), 0 → 1 (hero figures). */
  pump(arms: number, chest: number, back: number, legs: number) {
    const U = this.faceU ?? (this.heroMat?.userData?.face as typeof this.faceU & { uPump: { value: THREE.Vector4 } });
    (U as unknown as { uPump?: { value: THREE.Vector4 } })?.uPump?.value.set(arms, chest, back, legs);
  }
  /** Sweat on the skin, 0 (dry) → 1 (dripping): glossy skin and beads (hero figures). */
  set sweat(v: number) {
    const U = this.faceU ?? (this.heroMat?.userData?.face as typeof this.faceU);
    if (U) U.uSweat.value = THREE.MathUtils.clamp(v, 0, 1);
  }
  private heroMat: THREE.Material | null = null;

  /** Ease the face towards the current expression (morph weights, lids, head tilt). */
  private faceStep(dt: number) {
    const E = EXPRESSIONS[this.expression === "neutral" && this.fem ? "soft" : this.expression] ?? EXPRESSIONS.neutral;
    const k = 1 - Math.exp(-dt * 7);
    let moved = false;
    EXPR_SHAPES.forEach((s, i) => {
      const w = this.exprW[i] + ((E.m[s] ?? 0) - this.exprW[i]) * k;
      if (Math.abs(w - this.exprW[i]) > 1e-4) moved = true;
      this.exprW[i] = w;
    });
    // Her eyes rest a touch lower-lidded than wide open: the upper lid meets the top of the iris
    // (a relaxed, model's gaze — no white showing above it).
    const off = (v: number) => (this.fem && v < 2.2 ? v + 0.06 : v);
    this.lidBase[0] += (off(E.lidL) - this.lidBase[0]) * k;
    this.lidBase[1] += (off(E.lidR) - this.lidBase[1]) * k;
    for (let i = 0; i < 3; i++) this.headTilt[i] += (E.head[i] - this.headTilt[i]) * k;
    if (!moved) return;
    for (const m of this.morphMeshes) if (m.morphTargetInfluences) for (let i = 0; i < EXPR_SHAPES.length; i++) m.morphTargetInfluences[i] = this.exprW[i];
    const dummy = { morphTargetInfluences: this.exprW } as unknown as THREE.Mesh;
    for (const sh of this.morphShells) {
      if (!sh.setMorphAt) continue;
      for (let i = 0; i < sh.count; i++) sh.setMorphAt(i, dummy);
      if (sh.morphTexture) sh.morphTexture.needsUpdate = true;
    }
  }

  /** Skirt and hair swing: damped springs driven by speed and turning, fed to the shaders. */
  private flowStep(dt: number) {
    if (!this.flowU && !this.hairU.length) return;
    const moving = this.state === "walk" || this.state === "run";
    const v = moving ? this.speed : 0;
    const S = this.sw;
    // Targets: the skirt trails back with speed and swings out on turns; the hip sway rocks it.
    const sway = moving ? Math.sin(this.phase) * 0.012 * Math.min(1, v) : 0;
    const tx = -this.turn * v * 0.018 + sway, tz = -Math.min(v, 7) * 0.016;
    const h = Math.min(dt, 0.05);
    const step = (p: "x" | "hx", q: "vx" | "hvx", target: number, kS: number, dmp: number) => {
      const a = (target - S[p]) * kS - S[q] * dmp;
      S[q] += a * h;
      S[p] += S[q] * h;
    };
    step("x", "vx", THREE.MathUtils.clamp(tx, -0.12, 0.12), 60, 7);
    step("hx", "hvx", THREE.MathUtils.clamp(tx * 0.8, -0.1, 0.1), 70, 16.7);
    {
      const a = (tz - S.z) * 60 - S.vz * 7;
      S.vz += a * h;
      S.z += S.vz * h;
      // (The hair moves with the head as one mass: stiff and critically damped, a small trail.)
      const b = (tz * 0.9 - S.hz) * 70 - S.hvz * 16.7;
      S.hvz += b * h;
      S.hz += S.hvz * h;
    }
    if (this.flowU) this.flowU.value.set(S.x, S.z, this.t, v);
    for (const u of this.hairU) u.value.set(this.t, S.hz - 0.005, S.hx, 0.25 + Math.sin(this.t * 0.31) * 0.15);
  }

  /** Hide the head (first-person views). */
  set headVisible(v: boolean) {
    if (this.headMesh) this.headMesh.visible = v;
    for (const k of ["lidL", "lidR"]) if (this.j[k]) this.j[k].visible = v;
  }

  /* ------------------------------------------------------------------ props */

  /** What the arms are doing over a walk or idle: "carry", "call" or "phone" (null = free). */
  arms: AvatarState | null = null;

  private props: Partial<Record<"phone" | "book" | "box" | "bottle" | "earbuds", THREE.Object3D>> = {};
  private torch: THREE.SpotLight | null = null;
  /** The phone's screen (its colour follows the app you have open). */
  phoneScreen: THREE.MeshBasicMaterial | null = null;
  /**
   * Hold a prop: your phone (right hand), an open book (both hands, in front), a delivery box
   * (both hands). Pass null to put it away. Several can be shown at once (a phone and a box).
   */
  prop(kind: "phone" | "book" | "box" | "bottle" | "earbuds", on: boolean) {
    let o = this.props[kind];
    if (!on) {
      if (o) o.visible = false;
      if (kind === "phone" && this.torch) this.torch.visible = false;
      return;
    }
    if (!o) {
      o = new THREE.Group();
      if (kind === "phone") {
        // A slim phone: dark body, rounded look, a bright screen and a camera bump.
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.152, 0.008), new THREE.MeshStandardMaterial({ color: "#1a1b1f", roughness: 0.35, metalness: 0.6 }));
        this.phoneScreen = new THREE.MeshBasicMaterial({ color: "#7fb6ff", toneMapped: false });
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.144), this.phoneScreen);
        scr.position.z = 0.0042;
        const cam = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.026, 0.003), new THREE.MeshStandardMaterial({ color: "#2a2b30", roughness: 0.3, metalness: 0.7 }));
        cam.position.set(-0.018, 0.055, -0.005);
        o.add(body, scr, cam);
        // In the right hand, screen towards the palm side / face.
        o.position.set(0.0, -0.075, 0.025);
        o.rotation.set(-0.2, 0, 0);
        this.j.handR?.add(o);
      } else if (kind === "book") {
        // An open hardback: two covers and two page blocks, slightly V-shaped.
        const cover = new THREE.MeshStandardMaterial({ color: "#6b2433", roughness: 0.7 });
        const pages = new THREE.MeshStandardMaterial({ color: "#f3ead6", roughness: 0.9 });
        for (const s of [-1, 1]) {
          const half = new THREE.Group();
          const c = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.22, 0.004), cover);
          c.position.set(s * 0.075, 0, -0.004);
          const pg = new THREE.Mesh(new THREE.BoxGeometry(0.142, 0.21, 0.012), pages);
          pg.position.set(s * 0.073, 0, 0.004);
          half.add(c, pg);
          half.rotation.y = -s * 0.22;
          o.add(half);
        }
        o.position.set(0, 0.06, 0.26);
        o.rotation.set(-0.85, 0, 0);
        this.j.chest?.add(o);
      } else if (kind === "bottle") {
        // A gym shaker: frosted body with measuring lines, a black screw lid and flip cap.
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.034, 0.17, 20), new THREE.MeshStandardMaterial({ color: "#dfe6ea", roughness: 0.35, metalness: 0, transparent: true, opacity: 0.82 }));
        const drink = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.031, 0.1, 16), new THREE.MeshStandardMaterial({ color: "#7a4a2a", roughness: 0.6 }));
        drink.position.y = -0.03;
        const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 20), new THREE.MeshStandardMaterial({ color: "#16171b", roughness: 0.5 }));
        lid.position.y = 0.1;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.012, 0.026), new THREE.MeshStandardMaterial({ color: "#c3262d", roughness: 0.5 }));
        cap.position.set(0, 0.12, 0.008);
        o.add(body, drink, lid, cap);
        // Held loosely in the left hand, hanging by the side.
        o.position.set(0, -0.08, 0.02);
        this.j.handL?.add(o);
      } else if (kind === "earbuds") {
        // White earbuds, one in each ear (stem pointing down).
        const m = new THREE.MeshStandardMaterial({ color: "#f4f4f2", roughness: 0.25 });
        for (const sd of [-1, 1]) {
          const bud = new THREE.Group();
          const head = new THREE.Mesh(new THREE.SphereGeometry(0.009, 12, 8), m);
          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.003, 0.026, 8), m);
          stem.position.set(0, -0.015, 0.006);
          stem.rotation.x = 0.35;
          bud.add(head, stem);
          // In the ear itself: the bud in the bowl, the stem down by the lobe; a little smaller.
          bud.position.set(sd * 0.081, 0.079, 0.006);
          bud.scale.setScalar(0.8);
          o.add(bud);
        }
        this.headMesh?.add(o);
      } else {
        // A delivery box (a pizza box on top of a paper bag).
        const bx = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.34), new THREE.MeshStandardMaterial({ color: "#d9b27a", roughness: 0.9 }));
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.14), new THREE.MeshStandardMaterial({ color: "#b9895a", roughness: 0.95 }));
        bag.position.set(0.04, 0.115, 0.02);
        o.add(bx, bag);
        o.position.set(0, -0.06, 0.3);
        this.j.chest?.add(o);
      }
      this.props[kind] = o;
    }
    o.visible = true;
  }
  /** The phone's flashlight (a spot light from the back of the phone). */
  setTorch(on: boolean) {
    if (on && !this.torch && this.props.phone) {
      const l = new THREE.SpotLight("#fff6e8", 6, 22, 0.5, 0.6, 1.5);
      l.position.set(-0.018, 0.055, -0.01);
      const tgt = new THREE.Object3D();
      tgt.position.set(0, 0.6, -2);
      this.props.phone.add(l, tgt);
      l.target = tgt;
      this.torch = l;
    }
    if (this.torch) this.torch.visible = on && !!this.props.phone?.visible;
  }

  /** Attach something (a racket, a ball) to a joint, e.g. "handR". */
  /**
   * Where a workout is: `u` 0..1 through the current rep, `depth` 0 at the top (arms straight,
   * standing tall) → 1 at the bottom, and completed `reps` since the exercise began (trigger()).
   */
  get rep() {
    const per = isWorkout(this.state) ? WORKOUT_PERIOD[this.state] : 1;
    const x = this.act / per;
    const u = x - Math.floor(x);
    return { u, depth: 0.5 - 0.5 * Math.cos(u * Math.PI * 2), reps: Math.floor(x) };
  }
  /** Muscle-up: how far the body has risen above the dead hang (m), at phase u. */
  static muscleLift(u: number) {
    const k = (a: number, b: number) => THREE.MathUtils.smoothstep(u, a, b);
    return 0.55 * k(0.12, 0.38) + 0.42 * k(0.38, 0.5) + 0.3 * k(0.5, 0.66) - 1.27 * k(0.8, 0.98);
  }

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
    this.faceStep(dt);
    if (this.faceU) {
      // The painted face's lids: blinks, and the expression's lids (a smoulder half-closes, a wink shuts one).
      const b = Math.sin(Math.min(1, this.blinkV) * Math.PI);
      const cl = (x: number) => THREE.MathUtils.clamp((x - 1.45) / 0.85, 0, 1);
      this.faceU.uLids.value.set(Math.max(b, cl(this.lidBase[0])), Math.max(b, cl(this.lidBase[1])));
    }
    this.flowStep(dt);
    this.look += (THREE.MathUtils.clamp(this.lookYaw, -1, 1) - this.look) * Math.min(1, dt * 8);
    this.apply(this.target(state), 1 - Math.exp(-dt * (state === "golfhit" ? 30 : state === "moonwalk" ? 22 : state === "golfaddr" || state === "bhangra" || state === "salsa" ? 16 : state === "walk" || state === "run" ? 11 : 7)));
  }

  private apply(p: Pose, k: number) {
    // Lean into corners from the feet up.
    this.root.rotation.z += (this.lean - this.root.rotation.z) * k;
    const blink = Math.sin(Math.min(1, this.blinkV) * Math.PI) * 2.3;
    for (const name in this.j) {
      const o = this.j[name];
      if (name === "lidL" || name === "lidR") {
        const base = this.lidBase[name === "lidL" ? 0 : 1];
        o.rotation.x = Math.min(2.3, base + blink * (1 - Math.max(0, base) / 2.3));
        continue;
      }
      let r = p[name] ?? [0, 0, 0];
      // A real neck: the turn is shared by chest, neck and head, and never beyond ~70° in all.
      if (name === "chest" || name === "neck" || name === "head") {
        const share = name === "chest" ? 0.2 : name === "neck" ? 0.35 : 0.45;
        const lim = name === "chest" ? 0.25 : name === "neck" ? 0.45 : 0.55;
        r = [THREE.MathUtils.clamp(r[0], -0.6, 0.5), THREE.MathUtils.clamp(r[1] + this.look * share, -lim, lim), THREE.MathUtils.clamp(r[2], -0.3, 0.3)];
      }
      if (name === "head") r = [r[0] + this.headTilt[0], r[1] + this.headTilt[1], r[2] + this.headTilt[2]];
      o.rotation.x += (r[0] - o.rotation.x) * k;
      o.rotation.y += (r[1] - o.rotation.y) * k;
      o.rotation.z += (r[2] - o.rotation.z) * k;
    }
    const h = p.__hip ?? [0, this.hipY, 0];
    const hips = this.j.hips;
    hips.position.x += (h[0] - hips.position.x) * k;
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
    if (this.fem) {
      // Her stance: weight on one leg, the hip out over it, the other knee soft — and the
      // shoulders tilting the other way (contrapposto); the arms rest lightly.
      p.hips = [0, Math.sin(t * 0.4) * 0.04, shift * 0.1];
      p.spine = [breathe * 0.5 - 0.02, 0, -shift * 0.05];
      p.chest = [breathe - 0.05, glance * 0.25, -shift * 0.05];
      p.head = [Math.sin(t * 0.3) * 0.05 - 0.05, glance * 0.5, shift * 0.06];
      p.shinL = [0.05 + Math.max(0, -shift) * 0.22, 0, 0];
      p.shinR = [0.05 + Math.max(0, shift) * 0.22, 0, 0];
      p.thighL = [-0.04 - Math.max(0, -shift) * 0.1, 0.1, -0.02 - shift * 0.06];
      p.thighR = [-0.04 - Math.max(0, shift) * 0.1, -0.1, 0.02 - shift * 0.06];
      p.foreL = [-0.4, 0.4, 0];
      p.foreR = [-0.4, -0.4, 0];
      p.handL = [0.25, 0, 0.3];
      p.handR = [0.25, 0, -0.3];
      p.__hip = [shift * 0.03, this.hipY - 0.01 - Math.abs(shift) * 0.016, 0];
    }
    switch (state) {
      case "walk":
      case "run": {
        // Gait: leg swing with knee flexion in swing, heel strike → toe off,
        // pelvis twist and drop, counter-rotating chest, arms swinging from the
        // shoulder with elbow bend, a steady head, and two bobs per stride.
        const run = state === "run";
        const v = this.speed;
        // Her walk is a glide: shorter, lighter steps placed on one line, the hips swaying,
        // shoulders back, arms soft and close, the head high (a princess walk, not a march).
        const g = this.fem && !run ? 1 : 0;
        const k = run ? THREE.MathUtils.clamp((v - 3) / 4.5, 0, 1) : THREE.MathUtils.clamp(v / 1.8, 0.4, 1); // effort
        const A = run ? 0.6 + 0.28 * k : (0.34 + 0.1 * k) * (1 - 0.14 * g); // hip swing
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
            const strike = run ? -0.05 : -0.28 + 0.1 * g;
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
        // Feet land on one line (her): the thighs come in under the body.
        p.thighL = [tL, 0.06 * g, -0.02 + 0.06 * g];
        p.thighR = [tR, -0.06 * g, 0.02 - 0.06 * g];
        p.shinL = [kL, 0, 0];
        p.shinR = [kR, 0, 0];
        p.footL = [fL, 0, 0];
        p.footR = [fR, 0, 0];
        // Arms swing against the legs, elbows bending more as the arm comes forward.
        const arm = run ? 0.5 + 0.35 * k : 0.3 + 0.1 * k;
        p.shoulderL = [0, 0, 0];
        p.shoulderR = [0, 0, 0];
        // Her arms swing less, a little out from the body, wrists soft (the arm lags the shoulder).
        const lag = Math.sin(φ - 0.35);
        const armS = g ? lag * 0.75 : s;
        p.armL = [arm * armS + (run ? 0.05 : 0.02), 0, run ? -0.12 : -0.08 - 0.05 * g];
        p.armR = [-arm * armS + (run ? 0.05 : 0.02), 0, run ? 0.12 : 0.08 + 0.05 * g];
        p.foreL = [run ? -1.35 - 0.3 * Math.max(0, -s) : -0.22 - 0.35 * Math.max(0, -armS) - 0.08 * g, run ? 0.25 : 0.12 + 0.2 * g, 0];
        p.foreR = [run ? -1.35 - 0.3 * Math.max(0, s) : -0.22 - 0.35 * Math.max(0, armS) - 0.08 * g, run ? -0.25 : -0.12 - 0.2 * g, 0];
        p.handL = run ? [0, 0, 0.3] : [0.12 + 0.18 * g, 0, 0.08 + 0.2 * g];
        p.handR = run ? [0, 0, -0.3] : [0.12 + 0.18 * g, 0, -0.08 - 0.2 * g];
        // Pelvis turns with the swinging leg and drops a touch; the chest counter-turns; the head stays level.
        const lean = run ? 0.12 + 0.12 * k : 0.035;
        const tw = run ? 0.1 : 0.08;
        // Her hips roll and sway over the standing leg; the shoulders answer softly.
        p.hips = [0, tw * s * (1 + 0.4 * g), c * (0.035 + 0.05 * g)];
        p.spine = [lean * 0.6 - 0.03 * g, -tw * 0.6 * s, -c * (0.02 + 0.035 * g)];
        p.chest = [lean * 0.4 - 0.04 * g, -(run ? 0.16 : 0.1) * s * (1 - 0.3 * g), c * 0.012 * g];
        p.neck = [-0.02 * g, 0.05 * s, 0];
        p.head = [-lean * 0.9 - 0.01 - 0.03 * g, 0.05 * s * (1 - 0.5 * g), -c * 0.015];
        // Lowest as the feet change over, highest as one leg passes under the body.
        const bob = Math.abs(c) - 0.5;
        p.__hip = [c * 0.022 * g, this.hipY - (run ? 0.05 + 0.04 * k : 0.018) + bob * (run ? 0.07 : 0.03 * (1 - 0.4 * g)), 0];
        break;
      }
      case "ride": {
        // In the saddle: a long, deep seat — thighs angled forward and round the barrel, knees
        // bent so the lower leg hangs under the hip, heels down; tall through the back; hands
        // low and together over the withers. Leans forward as the pace rises and moves with
        // the horse (a soft follow of the hips, a little give in the shoulders).
        const v = this.speed, fast = THREE.MathUtils.clamp((v - 5) / 6, 0, 1);
        const sway = Math.sin(t * (v > 5 ? 10 : v > 2.5 ? 8.4 : 5)) * Math.min(1, v / 3);
        p.hips = [-0.05 + sway * 0.03, 0, 0];
        p.spine = [0.04 + fast * 0.28 - sway * 0.02, 0, 0];
        p.chest = [0.02 + fast * 0.18, 0, 0];
        p.neck = [-0.02 - fast * 0.2, 0, 0];
        p.head = [-0.04 - fast * 0.2, 0, 0];
        p.thighL = [-0.72 - fast * 0.3, 0.1, -0.5];
        p.thighR = [-0.72 - fast * 0.3, -0.1, 0.5];
        p.shinL = [0.85 + fast * 0.5, 0, 0.32];
        p.shinR = [0.85 + fast * 0.5, 0, -0.32];
        p.footL = [-0.3, -0.1, 0];
        p.footR = [-0.3, 0.1, 0];
        p.shoulderL = [0, 0, 0];
        p.shoulderR = [0, 0, 0];
        p.armL = [-0.22 - fast * 0.3 + sway * 0.04, 0.05, -0.1];
        p.armR = [-0.22 - fast * 0.3 + sway * 0.04, -0.05, 0.1];
        p.foreL = [-1.15 + fast * 0.15, 0.4, 0];
        p.foreR = [-1.15 + fast * 0.15, -0.4, 0];
        p.handL = [0.25, 0, 0.5];
        p.handR = [0.25, 0, -0.5];
        p.__hip = [0, this.hipY, 0];
        break;
      }
      case "flex": {
        // Double-biceps: arms up and out, fists by the ears, chest up, abs braced.
        const pump = Math.sin(a * 3) * 0.04;
        p.armL = [-0.15, 0, -1.55 - pump];
        p.armR = [-0.15, 0, 1.55 + pump];
        p.foreL = [-1.9 - pump, 0.2, 0];
        p.foreR = [-1.9 - pump, -0.2, 0];
        p.handL = [0.3, 0, 0.4];
        p.handR = [0.3, 0, -0.4];
        p.shoulderL = [0, 0, 0.12];
        p.shoulderR = [0, 0, -0.12];
        p.chest = [-0.12, 0, 0];
        p.spine = [-0.04, 0, 0];
        p.head = [0.04, 0.25 * Math.sin(a * 0.8), 0];
        p.thighL = [-0.02, 0.15, -0.1];
        p.thighR = [-0.02, -0.15, 0.1];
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
      case "bhangra": {
        // Bhangra: arms thrown up in a V with the shoulders shimmying, hopping on one foot while the
        // other knee kicks up high — left, right — the chest bouncing to the dhol.
        const beat = t * Math.PI * 2 * 1.1;
        const side = Math.sin(beat), up = Math.max(0, side), dn = Math.max(0, -side);
        const hop = Math.abs(Math.sin(beat * 2));
        const shim = Math.sin(t * 26) * 0.12;
        const bigArms = Math.floor(t / 4) % 2 === 0; // every few bars: one arm up, one out ("light bulb")
        p.armL = bigArms ? [0, 0, -2.45 - shim] : [-1.4, 0, -1.2 - shim];
        p.armR = bigArms ? [0, 0, 2.45 - shim] : [0, 0, 2.7 + shim];
        p.foreL = [-0.35, 0, 0];
        p.foreR = [-0.35, 0, 0];
        p.handL = [0, Math.sin(t * 13) * 0.5, 0];
        p.handR = [0, -Math.sin(t * 13) * 0.5, 0];
        p.thighL = [-1.35 * up, 0, 0.12];
        p.thighR = [-1.35 * dn, 0, -0.12];
        p.shinL = [1.6 * up, 0, 0];
        p.shinR = [1.6 * dn, 0, 0];
        p.footL = [0.4 * up, 0, 0];
        p.footR = [0.4 * dn, 0, 0];
        p.chest = [-0.08 + hop * 0.06, side * 0.18, 0];
        p.spine = [0, side * 0.08, 0];
        p.head = [-0.12, side * 0.22, side * 0.08];
        p.__hip = [0, this.hipY + hop * 0.045 - 0.02, 0];
        break;
      }
      case "salsa": {
        // Salsa: the basic — forward on the left, back on the right — with Cuban hip motion,
        // arms in a loose frame, and every few bars an arm sweeping up and round for styling.
        const beat = t * Math.PI * 2 * 0.8;
        const f = Math.sin(beat), fw = Math.max(0, f), bk = Math.max(0, -f);
        const style = Math.floor(t / 5) % 2 === 1;
        p.thighL = [-0.42 * fw + 0.12 * bk, 0, 0.1];
        p.thighR = [0.3 * bk - 0.1 * fw, 0, -0.1];
        p.shinL = [0.3 * fw + 0.15, 0, 0];
        p.shinR = [0.35 * bk + 0.15, 0, 0];
        p.footL = [-0.1 * fw, 0, 0];
        p.footR = [0.35 * bk, 0, 0];
        p.hips = [0, f * 0.28, -f * 0.13];
        p.chest = [0.02, -f * 0.22, f * 0.07];
        p.armL = [-0.6, 0.1, -0.55];
        p.foreL = [-1.45 + f * 0.15, 0, 0];
        p.armR = style ? [-0.4 + Math.sin(t * 2.6) * 0.3, 0, 2.6 + Math.cos(t * 2.6) * 0.25] : [-0.6, -0.1, 0.55];
        p.foreR = style ? [-0.5, 0, 0] : [-1.45 - f * 0.15, 0, 0];
        p.handL = [0, 0, f * 0.3];
        p.handR = [0, 0, -f * 0.3];
        p.head = [0, -f * 0.15, 0];
        p.__hip = [0, this.hipY - 0.03 + Math.abs(f) * 0.01, f * 0.04];
        break;
      }
      case "moonwalk": {
        // The pop routine (an 8-second loop): the moonwalk — one heel up, the other foot flat and
        // sliding back, swapping — then a freeze up on the toes, then robot-style pops: each move
        // snapping into place on the beat.
        const k = t % 8;
        if (k < 4.5) {
          const w = Math.sin(t * Math.PI * 2 * 0.9), l = Math.max(0, w), r = Math.max(0, -w);
          p.thighL = [-0.15 - 0.18 * l, 0, 0.08];
          p.thighR = [-0.15 - 0.18 * r, 0, -0.08];
          p.shinL = [0.5 * l + 0.05, 0, 0];
          p.shinR = [0.5 * r + 0.05, 0, 0];
          p.footL = [0.75 * l, 0, 0]; // heel up on the bent leg
          p.footR = [0.75 * r, 0, 0];
          p.chest = [0.12, 0, 0];
          p.head = [0.12, 0, 0];
          p.armL = [0.15 * w, 0, -0.18];
          p.armR = [-0.15 * w, 0, 0.18];
          p.foreL = [-0.5, 0, 0];
          p.foreR = [-0.5, 0, 0];
          p.__hip = [0, this.hipY - 0.03, 0];
        } else if (k < 6) {
          // Up on the toes, knees together, arms down and slightly back: a freeze.
          p.footL = [0.95, 0, 0];
          p.footR = [0.95, 0, 0];
          p.thighL = [0.05, 0, -0.04];
          p.thighR = [0.05, 0, 0.04];
          p.chest = [-0.06, 0, 0];
          p.head = [-0.18, 0.25, 0];
          p.armL = [0.25, 0, -0.25];
          p.armR = [0.25, 0, 0.25];
          p.handL = [0.4, 0, 0];
          p.handR = [0.4, 0, 0];
          p.__hip = [0, this.hipY + 0.065, 0];
        } else {
          // Robot pops: a new pose snaps in on every half beat.
          const n = Math.floor(t * 2.4) % 4;
          const P4: [number, number, number, number][] = [[-1.55, -1.55, -1.55, 0], [-1.55, 0, 0, -1.55], [0, -1.55, -1.55, 0], [-1.2, -1.9, 0.4, -0.3]];
          const [aL, fL, aR, fR] = P4[n];
          p.armL = [aL, 0, -0.25];
          p.foreL = [fL, 0, 0];
          p.armR = [aR, 0, 0.25];
          p.foreR = [fR, 0, 0];
          p.head = [0, [0.5, -0.5, 0, 0.3][n], 0];
          p.chest = [0, [0.2, -0.2, 0, 0.1][n], 0];
          p.thighL = [-0.1, 0, 0.1];
          p.thighR = [-0.1, 0, -0.1];
          p.shinL = [0.15, 0, 0];
          p.shinR = [0.15, 0, 0];
          p.__hip = [0, this.hipY - 0.02, 0];
        }
        break;
      }
      case "kiss": {
        // A kiss: close in, faces tilted opposite ways. He leans down with his arms round her
        // waist; she rises onto her toes with her arms round his neck.
        const ease = Math.min(1, this.act / 0.6);
        if (this.fem) {
          p.footL = [0.7 * ease, 0, 0];
          p.footR = [0.7 * ease, 0, 0];
          p.__hip = [0, this.hipY + 0.06 * ease, 0];
          p.spine = [-0.06, 0, 0];
          p.chest = [-0.05, 0, 0];
          p.neck = [-0.25 * ease, 0, 0];
          p.head = [-0.38 * ease, -0.22 * ease, -0.1 * ease];
          // Arms up over his shoulders, hands meeting behind his neck.
          p.armL = [-1.5 * ease, 1.25 * ease, -0.2 * ease];
          p.armR = [-1.5 * ease, -1.25 * ease, 0.2 * ease];
          p.foreL = [-1.25 * ease, 0, 0];
          p.foreR = [-1.25 * ease, 0, 0];
        } else {
          p.spine = [0.1 * ease, 0, 0];
          p.chest = [0.08 * ease, 0, 0];
          p.neck = [0.14 * ease, 0, 0];
          p.head = [0.16 * ease, 0.2 * ease, 0.1 * ease];
          p.armL = [-0.75 * ease, 0, 0.42];
          p.armR = [-0.75 * ease, 0, -0.42];
          p.foreL = [-1.35 * ease, 0.4, 0];
          p.foreR = [-1.35 * ease, -0.4, 0];
        }
        break;
      }
      case "sip": {
        // At the café table: sitting back, one forearm on the table, the cup in the other hand,
        // lifted to the lips every few seconds.
        const u = (t % 6.5) / 6.5;
        const s = THREE.MathUtils.smoothstep(u, 0.55, 0.65) * (1 - THREE.MathUtils.smoothstep(u, 0.82, 0.92));
        p.thighL = [-1.55, 0, 0.1];
        p.thighR = [-1.5, 0, -0.1];
        p.shinL = [1.5, 0, 0];
        p.shinR = [1.6, 0, 0];
        p.__hip = [0, 0.52, -0.04];
        p.spine = [0.06, 0, 0];
        p.armL = [-0.75, 0, 0.18];
        p.foreL = [-0.9, 0.3, 0];
        p.armR = [-0.55 - 0.55 * s, 0, -0.22];
        p.foreR = [-1.05 - 1.2 * s, 0, 0];
        p.handR = [0.2 + 0.4 * s, 0, 0];
        p.head = [0.05 - 0.15 * s, Math.sin(t * 0.7) * 0.15, 0];
        break;
      }
      case "pillion":
        // Riding pillion: sitting behind the rider, upright, arms round his waist, looking past
        // his shoulder.
        p.thighL = [-1.15, 0, 0.32];
        p.thighR = [-1.15, 0, -0.32];
        p.shinL = [1.7, 0, 0];
        p.shinR = [1.7, 0, 0];
        p.footL = [-0.4, 0, 0];
        p.footR = [-0.4, 0, 0];
        p.spine = [0.28, 0, 0];
        p.chest = [0.18, 0, 0];
        p.armL = [-1.05, 0, 0.05];
        p.armR = [-1.05, 0, -0.05];
        p.foreL = [-0.85, 0.75, 0];
        p.foreR = [-0.85, -0.75, 0];
        p.head = [-0.25, 0.35, 0.05];
        break;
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
      case "racing": {
        // In a racing-cabinet bucket seat: hands at ten-to-two on the wheel, leaning into the bends.
        const steer = Math.sin(t * 1.3) * 0.25 + Math.sin(t * 3.1) * 0.08;
        p.thighL = [-1.35, 0, 0.12];
        p.thighR = [-1.35, 0, -0.12];
        p.shinL = [1.15, 0, 0];
        p.shinR = [1.15, 0, 0];
        p.spine = [-0.22, 0, steer * 0.15];
        p.chest = [-0.06, 0, steer * 0.1];
        p.armL = [-1.15, 0, 0.18 - steer * 0.3];
        p.armR = [-1.15, 0, -0.18 - steer * 0.3];
        p.foreL = [-0.7, 0.2, 0];
        p.foreR = [-0.7, -0.2, 0];
        p.head = [0.1, 0, -steer * 0.2];
        p.__hip = [0, 0.58, -0.04];
        break;
      }
      case "chess": {
        // On a stool at the chess table, leaning in, chin on one hand; now and then a move.
        const reach = Math.max(0, Math.sin(t * 0.55) - 0.85) * 6;
        p.thighL = [-1.45, 0, 0.12];
        p.thighR = [-1.45, 0, -0.12];
        p.shinL = [1.5, 0, 0];
        p.shinR = [1.5, 0, 0];
        p.spine = [0.25, 0, 0];
        p.chest = [0.12, 0, 0];
        p.armL = [-0.9, 0, 0.35];
        p.foreL = [-2.2, 0.5, 0];
        p.handL = [0.3, 0, 0.4];
        p.armR = [-0.6 - reach * 0.4, 0, -0.15];
        p.foreR = [-0.9 + reach * 0.5, -0.3, 0];
        p.head = [0.45, Math.sin(t * 0.3) * 0.1, 0.08];
        p.__hip = [0, 0.48, 0];
        break;
      }
      case "readbook": {
        // At a reading desk: the open book held in both hands, head bowed, a page turned now and then.
        const turn = Math.max(0, Math.sin(t * 0.4) - 0.93) * 10;
        p.thighL = [-1.5, 0, 0.1];
        p.thighR = [-1.5, 0, -0.1];
        p.shinL = [1.55, 0, 0];
        p.shinR = [1.5, 0, 0];
        p.spine = [0.08, 0, 0];
        p.chest = [0.06, 0, 0];
        p.armL = [-0.55, 0, 0.32];
        p.armR = [-0.55 - turn * 0.1, 0, -0.32 + turn * 0.15];
        p.foreL = [-1.45, 0.5, 0];
        p.foreR = [-1.45 - turn * 0.2, -0.5 - turn * 0.3, 0];
        p.handL = [0.2, 0, 0.3];
        p.handR = [0.2, 0, -0.3];
        p.head = [0.42, Math.sin(t * 0.25) * 0.05, 0];
        p.__hip = [0, 0.5, 0];
        break;
      }
      case "readstand":
        // Standing with an open book in both hands.
        p.armL = [-0.55, 0, 0.3];
        p.armR = [-0.55, 0, -0.3];
        p.foreL = [-1.45, 0.5, 0];
        p.foreR = [-1.45, -0.5, 0];
        p.handL = [0.2, 0, 0.3];
        p.handR = [0.2, 0, -0.3];
        p.head = [0.4, 0, 0];
        p.chest = [0.04, 0, 0];
        break;
      case "call": {
        // Phone to the right ear, the other hand talking.
        const talk = Math.sin(t * 1.7) * 0.5 + Math.sin(t * 0.7) * 0.3;
        p.armR = [-0.45, 0, 0.95];
        p.foreR = [-2.45, -0.35, 0];
        p.handR = [0.2, 0.3, 0.3];
        p.armL = [-0.35 + Math.max(0, talk) * 0.4, 0, 0.18];
        p.foreL = [-0.9 - Math.max(0, talk) * 0.6, 0.3, 0];
        p.head = [0.06, Math.sin(t * 0.5) * 0.2, -0.12];
        p.hips = [0, Math.sin(t * 0.3) * 0.08, 0];
        break;
      }
      case "selfie":
        // Arm out and up, phone facing you; a little head tilt for the camera.
        p.armR = [-1.3, 0.3, 0.35];
        p.foreR = [-0.5, 0, 0];
        p.handR = [-0.3, Math.PI * 0.85, 0];
        p.armL = [-0.15, 0, 0.25];
        p.foreL = [-0.4, 0.2, 0];
        p.head = [-0.06, -0.25, 0.12];
        p.chest = [-0.04, -0.15, 0];
        break;
      case "carry":
        // A box held in front in both hands.
        p.armL = [-0.6, 0, 0.18];
        p.armR = [-0.6, 0, -0.18];
        p.foreL = [-1.2, 0.3, 0];
        p.foreR = [-1.2, -0.3, 0];
        p.handL = [0, 0, 0.6];
        p.handR = [0, 0, -0.6];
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
      case "pushup": {
        // Face down (the caller tips the root over and pitches it with the rep): a straight plank
        // from heels to head, hands under the shoulders; elbows bend back at ~45° to the chest.
        const d = this.rep.depth;
        p.spine = [0, 0, 0];
        p.chest = [0, 0, 0];
        p.neck = [-0.1, 0, 0];
        p.head = [-0.25, 0, 0];
        p.armL = [-1.22 + d * 0.95, 0, -0.22 - d * 0.35];
        p.armR = [-1.22 + d * 0.95, 0, 0.22 + d * 0.35];
        p.foreL = [-d * 1.55, 0, 0];
        p.foreR = [-d * 1.55, 0, 0];
        p.handL = [1.2 - d * 0.2, 0, 0];
        p.handR = [1.2 - d * 0.2, 0, 0];
        p.thighL = [0, 0, -0.03];
        p.thighR = [0, 0, 0.03];
        p.shinL = [0, 0, 0];
        p.shinR = [0, 0, 0];
        p.footL = [-0.9, 0, 0];
        p.footR = [-0.9, 0, 0];
        p.__hip = [0, this.hipY, 0];
        break;
      }
      case "bench": {
        // On your back on the bench (the caller lays the root flat), feet planted either side,
        // pressing a barbell from the chest to straight arms.
        const d = this.rep.depth;
        p.spine = [-0.06, 0, 0];
        p.chest = [-0.1, 0, 0];
        p.head = [0.12, 0, 0];
        p.armL = [-1.57 + d * 0.95, 0, -0.2 - d * 0.75];
        p.armR = [-1.57 + d * 0.95, 0, 0.2 + d * 0.75];
        p.foreL = [-d * 1.25, 0, 0];
        p.foreR = [-d * 1.25, 0, 0];
        p.handL = [0.35, 0, 0];
        p.handR = [0.35, 0, 0];
        p.thighL = [0.55, 0.2, -0.32];
        p.thighR = [0.55, -0.2, 0.32];
        p.shinL = [1.45, 0, 0];
        p.shinR = [1.45, 0, 0];
        p.footL = [-0.45, 0, 0];
        p.footR = [-0.45, 0, 0];
        p.__hip = [0, this.hipY, 0];
        break;
      }
      case "muscleup": {
        // On the bar: dead hang → explosive pull (a little kip) → the chest rolls over the bar →
        // press out to straight-arm support → controlled lower. The caller lifts the root.
        const u = this.rep.u;
        const k = (x: number, y: number) => THREE.MathUtils.smoothstep(u, x, y);
        const pull = k(0.12, 0.38) * (1 - k(0.8, 0.98)), over = k(0.38, 0.5) * (1 - k(0.8, 0.98)), press = k(0.5, 0.66) * (1 - k(0.8, 0.98));
        // Upper arms: overhead → elbows down → elbows behind (hands at the chest) → by the sides.
        const ax = -2.95 + pull * 1.55 + over * 2.0 - press * 0.5;
        const az = 0.22 + pull * 0.4 - over * 0.3 - press * 0.2;
        p.armL = [ax, 0, -az];
        p.armR = [ax, 0, az];
        const fx = -pull * 1.9 + press * 1.85;
        p.foreL = [fx, 0, 0];
        p.foreR = [fx, 0, 0];
        p.handL = [-0.3, 0, 0];
        p.handR = [-0.3, 0, 0];
        p.spine = [over * 0.32 - press * 0.22, 0, 0];
        p.chest = [over * 0.2 - pull * 0.12, 0, 0];
        p.head = [-0.25 + over * 0.3, 0, 0];
        const kip = Math.sin(Math.min(1, pull + over * 0.5) * Math.PI) * 0.7;
        p.thighL = [-0.15 - kip * 0.6 - press * 0.15, 0, -0.03];
        p.thighR = [-0.15 - kip * 0.6 - press * 0.15, 0, 0.03];
        p.shinL = [0.25 + kip * 0.9, 0, 0];
        p.shinR = [0.25 + kip * 0.9, 0, 0];
        p.footL = [0.5, 0, 0];
        p.footR = [0.5, 0, 0];
        p.__hip = [0, this.hipY, 0];
        break;
      }
      case "squat": {
        // Back squat: the bar across the upper back, hands just outside the shoulders; sit down
        // between the heels to just below parallel, chest up, then drive up.
        const d = this.rep.depth;
        // (found by search: hands just outside the shoulders, at the base of the neck)
        p.armL = [0.15, -1.6, -1.4];
        p.armR = [0.15, 1.6, 1.4];
        p.foreL = [-2.55, -0.9, 0];
        p.foreR = [-2.55, 0.9, 0];
        p.handL = [0.2, 0, 0];
        p.handR = [0.2, 0, 0];
        p.spine = [d * 0.42, 0, 0];
        p.chest = [d * 0.05 - 0.08, 0, 0];
        p.head = [-d * 0.35, 0, 0];
        p.thighL = [-d * 1.7, 0.25 * d, -0.16 - d * 0.12];
        p.thighR = [-d * 1.7, -0.25 * d, 0.16 + d * 0.12];
        p.shinL = [d * 1.95, 0, 0];
        p.shinR = [d * 1.95, 0, 0];
        p.footL = [-d * 0.4, -0.15, 0];
        p.footR = [-d * 0.4, 0.15, 0];
        p.__hip = [0, this.hipY - d * 0.5, -d * 0.2];
        break;
      }
      case "deadlift": {
        // Deadlift: bar from the floor to the hips — hinge at the hips with a flat back, arms
        // hanging straight, knees bent over the bar; then stand tall, squeeze, and lower it.
        const d = this.rep.depth;
        p.spine = [d * 0.95, 0, 0];
        p.chest = [d * 0.12, 0, 0];
        p.neck = [-d * 0.35, 0, 0];
        p.head = [-d * 0.45, 0, 0];
        // Arms straight down from the shoulders whatever the torso does (hands just outside the knees).
        p.armL = [-d * 1.05, 0, -0.1];
        p.armR = [-d * 1.05, 0, 0.1];
        p.foreL = [-0.05, 0.5, 0];
        p.foreR = [-0.05, -0.5, 0];
        p.handL = [0.1, 0, 0];
        p.handR = [0.1, 0, 0];
        p.thighL = [-d * 1.0, 0.1, -0.1];
        p.thighR = [-d * 1.0, -0.1, 0.1];
        p.shinL = [d * 1.05, 0, 0];
        p.shinR = [d * 1.05, 0, 0];
        p.footL = [-d * 0.15, -0.1, 0];
        p.footR = [-d * 0.15, 0.1, 0];
        p.__hip = [0, this.hipY - d * 0.3, -d * 0.2];
        break;
      }
      case "press": {
        // Standing overhead press: the bar from the shoulders to arms locked out overhead and back,
        // braced core, a slight lean back as it passes the face.
        const up = 1 - this.rep.depth;
        const L = (a: number, b: number) => a + (b - a) * up;
        p.armL = [L(0.15, 0), L(-1.6, -0.25), L(-1.4, -2.85)];
        p.armR = [L(0.15, 0), L(1.6, 0.25), L(1.4, 2.85)];
        p.foreL = [L(-2.55, -0.08), L(-0.9, 0), 0];
        p.foreR = [L(-2.55, -0.08), L(0.9, 0), 0];
        p.handL = [0.2, 0, 0];
        p.handR = [0.2, 0, 0];
        p.spine = [-0.06 * Math.sin(up * Math.PI), 0, 0];
        p.chest = [-0.04, 0, 0];
        p.head = [0.08 * Math.sin(up * Math.PI), 0, 0];
        p.thighL = [-0.02, 0.1, -0.12];
        p.thighR = [-0.02, -0.1, 0.12];
        break;
      }
      case "curl": {
        // Alternating dumbbell curls: elbows pinned at the sides, palms up, squeeze at the top.
        const u = this.rep.u;
        const L = u < 0.5 ? 0.5 - 0.5 * Math.cos(u * 4 * Math.PI) : 0, R = u >= 0.5 ? 0.5 - 0.5 * Math.cos((u - 0.5) * 4 * Math.PI) : 0;
        p.armL = [-0.08 - L * 0.12, 0, -0.1];
        p.armR = [-0.08 - R * 0.12, 0, 0.1];
        p.foreL = [-0.15 - L * 2.15, 0.9, 0];
        p.foreR = [-0.15 - R * 2.15, -0.9, 0];
        p.handL = [-L * 0.3, 0, 0];
        p.handR = [-R * 0.3, 0, 0];
        p.chest = [-0.05, 0, 0];
        p.head = [0.05, 0, 0];
        p.thighL = [-0.02, 0.12, -0.08];
        p.thighR = [-0.02, -0.12, 0.08];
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
    // Arms busy while walking or standing: carrying a box, on a call, or looking at your phone.
    if (this.arms && this.arms !== state && (state === "walk" || state === "run" || state === "idle")) {
      const o = this.target(this.arms);
      for (const k of ["armL", "armR", "foreL", "foreR", "handL", "handR"] as const) if (o[k]) p[k] = o[k];
      if (this.arms !== "carry" && o.head) p.head = [o.head[0] * 0.7, o.head[1], o.head[2]];
    }
    return p;
  }
}
