/**
 * Inside the New Town Museum: a tall marble hall you can walk into through the
 * front portico or the west gate, in three galleries.
 *
 *  - Ancient Worlds: a gilded Egyptian sarcophagus, glass cases of amphorae,
 *    coins, a bronze sword, a gold funerary mask and clay tablets, marble and
 *    bronze statues on plinths, busts, a carved stele.
 *  - Royal Treasury (the back of Ancient Worlds): "The Star of New Town", a
 *    great cut diamond turning under a spotlight, and cases of crown jewels —
 *    an imperial crown, a diamond tiara, a ruby-and-emerald necklace on a
 *    velvet bust, a sceptre and orb, and trays of rings and earrings.
 *  - Dinosaur Hall, under the great dome: a full Tyrannosaurus rex skeleton on
 *    its steel armature, a Stegosaurus and an Ankylosaurus, two Pteranodons
 *    flying overhead on cables, a Velociraptor, a Triceratops skull, a nest of
 *    fossil eggs, and fossil slabs (ammonite, fish, fern) on the walls.
 *  - Earth & Stones: an iron meteorite, a giant amethyst geode, a quartz
 *    cluster, basalt columns, boulders and cases of gemstones.
 *
 * Plus a checkered marble floor, red runners, a coffered ceiling with a glowing
 * oculus, zone banners, an information desk, benches, visitors and a guard.
 */
import * as THREE from "three";
import { Avatar, type AvatarLook, type AvatarState } from "./avatar3d";
import { at, canvasTexture, tint, type Part } from "./parts";
import { mergeParts } from "./vehicles";

export interface HallSpec {
  cx: number;
  W: number;
  H: number;
  /** Back (apse side) and front (portico side) z of the body. */
  bz: number;
  fz: number;
  /** West door z, great dome z. */
  GZ: number;
  dz: number;
}

const BONE = "#dccdae";
const BONE_D = "#b9a47e";
const IVORY = "#efe5cc";
const STEEL = "#2b2e33";

let seed = 4242;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/** A cylinder from a to b (radii r0 at a, r1 at b). */
function rod(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1 = r0, seg = 10) {
  const d = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(1e-3, d.length());
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1);
  g.translate(0, len / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  g.applyQuaternion(q);
  g.translate(a.x, a.y, a.z);
  return g;
}

/** A smooth tube through points: rods plus ball joints. */
function tube(out: Part[], pts: THREE.Vector3[], r0: number, r1: number, c: string, seg = 8) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const ra = r0 + ((r1 - r0) * i) / (pts.length - 1), rb = r0 + ((r1 - r0) * (i + 1)) / (pts.length - 1);
    out.push(tint(rod(pts[i], pts[i + 1], ra, rb, seg), c));
    if (i > 0) out.push(tint(at(new THREE.SphereGeometry(ra, seg, Math.max(4, seg - 2)), pts[i].x, pts[i].y, pts[i].z), c));
  }
}

function ell(out: Part[], c: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0, seg = 18) {
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7));
  g.scale(sx, sy, sz);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  out.push(tint(at(g, x, y, z), c));
}

function cone(out: Part[], c: string, a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 8) {
  out.push(tint(rod(a, b, r, 0.001, seg), c));
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const V2 = (x: number, y: number) => new THREE.Vector2(x, y);

/**
 * A theropod skeleton facing +z, feet on y = 0: T. rex at s = 1 (≈12 m),
 * a Velociraptor at s ≈ 0.18 with longer arms.
 */
function theropod(s: number, raptor = false): { bone: Part[]; steel: Part[] } {
  const bone: Part[] = [];
  const steel: Part[] = [];
  const P = (x: number, y: number, z: number) => V(x * s, y * s, z * s);
  // Spine, from the back of the skull to the tail tip.
  const spine = new THREE.CatmullRomCurve3([P(0, 4.2, 3.4), P(0, 4.0, 2.55), P(0, 3.85, 1.4), P(0, 3.8, 0.2), P(0, 3.74, -0.8), P(0, 3.55, -2.2), P(0, 3.2, -3.8), P(0, 2.75, -5.4), P(0, 2.3, -7.0)]);
  const N = 46;
  const pts = spine.getSpacedPoints(N);
  for (let i = 0; i < N; i++) {
    const a = pts[i], b = pts[i + 1];
    const f = i / N;
    const r = (f < 0.2 ? 0.13 : f < 0.45 ? 0.17 : 0.17 * (1 - (f - 0.45) / 0.6)) * s + 0.008;
    const mid = a.clone().lerp(b, 0.12), end = a.clone().lerp(b, 0.82);
    bone.push(tint(rod(mid, end, r, r * 0.92, 10), BONE));
    // Neural spines: tall over the back, short on the neck and tail.
    const h = (f < 0.15 ? 0.18 : f < 0.5 ? 0.42 : 0.42 * Math.max(0.08, 1 - (f - 0.5) / 0.45)) * s;
    const c = a.clone().lerp(b, 0.5);
    bone.push(tint(rod(c, c.clone().add(V(0, h, -0.06 * s)), r * 0.42, r * 0.22, 6), BONE_D));
    // Chevrons under the tail; transverse processes.
    if (f > 0.5 && f < 0.9) bone.push(tint(rod(c, c.clone().add(V(0, -h * 0.8, -0.05 * s)), r * 0.3, r * 0.15, 5), BONE_D));
    if (f > 0.2 && f < 0.75) for (const sd of [-1, 1]) bone.push(tint(rod(c, c.clone().add(V(sd * r * 2.2, 0.02 * s, 0)), r * 0.28, r * 0.12, 5), BONE_D));
  }
  // Ribs: curved hoops off the chest vertebrae, longest mid-chest.
  for (let i = 0; i < 11; i++) {
    const f = 0.16 + i * 0.024;
    const a = spine.getPointAt(f);
    const L = (0.75 + Math.sin((i / 10) * Math.PI) * 0.6) * s * (raptor ? 0.8 : 1);
    for (const sd of [-1, 1]) {
      const q: THREE.Vector3[] = [];
      for (let k = 0; k <= 7; k++) {
        const u = k / 7;
        const ang = u * 2.0;
        q.push(a.clone().add(V(sd * Math.sin(ang) * L * 0.62, -(1 - Math.cos(ang)) * L * 0.55 - u * 0.1 * s, -u * 0.32 * s)));
      }
      tube(bone, q, 0.045 * s + 0.004, 0.018 * s + 0.003, BONE, 6);
    }
    // Gastralia (belly ribs).
    if (i % 2 === 0) {
      const b = a.clone().add(V(0, -L * 1.05, -0.3 * s));
      bone.push(tint(rod(b.clone().add(V(-0.45 * s, 0.1 * s, 0)), b.clone().add(V(0.45 * s, 0.1 * s, 0)), 0.02 * s + 0.003, 0.02 * s + 0.003, 5), BONE_D));
    }
  }
  // Skull with a gaping jaw and teeth.
  const hb: Part[] = [];
  const hk = raptor ? 0.75 : 1;
  ell(hb, BONE, 0, 0.12 * s, 0.25 * s, 0.26 * s * hk, 0.34 * s, 0.42 * s); // braincase
  ell(hb, BONE, 0, 0.05 * s, 0.85 * s, 0.22 * s * hk, 0.27 * s, 0.62 * s, 0.06); // snout
  ell(hb, BONE, 0, -0.06 * s, 1.3 * s, 0.15 * s * hk, 0.17 * s, 0.32 * s, 0.1);
  for (const sd of [-1, 1]) {
    ell(hb, "#4a3d2c", sd * 0.205 * s * hk, 0.16 * s, 0.32 * s, 0.05 * s, 0.1 * s, 0.11 * s); // orbit
    ell(hb, "#5a4b37", sd * 0.19 * s * hk, 0.02 * s, 0.72 * s, 0.05 * s, 0.09 * s, 0.2 * s); // antorbital fenestra
    ell(hb, "#5a4b37", sd * 0.23 * s * hk, 0.0, 0.08 * s, 0.04 * s, 0.13 * s, 0.1 * s); // temporal fenestra
    for (let k = 0; k < 9; k++) {
      const z = (0.55 + k * 0.11) * s, y = -0.18 * s + k * 0.004 * s;
      cone(hb, IVORY, V(sd * 0.15 * s * hk * (1 - k * 0.04), y, z), V(sd * 0.15 * s * hk * (1 - k * 0.04), y - (0.12 - k * 0.006) * s, z + 0.02 * s), 0.022 * s, 6);
    }
  }
  const skull = mergeParts(hb);
  const jaw: Part[] = [];
  for (const sd of [-1, 1]) {
    tube(jaw, [V(sd * 0.2 * s * hk, 0, 0), V(sd * 0.17 * s * hk, -0.05 * s, 0.6 * s), V(sd * 0.1 * s * hk, -0.03 * s, 1.25 * s)], 0.07 * s, 0.045 * s, BONE, 8);
    for (let k = 0; k < 8; k++) {
      const z = (0.55 + k * 0.09) * s;
      cone(jaw, IVORY, V(sd * 0.14 * s * hk, 0.02 * s, z), V(sd * 0.14 * s * hk, 0.13 * s, z - 0.02 * s), 0.018 * s, 6);
    }
  }
  jaw.push(tint(rod(V(-0.1 * s * hk, -0.03 * s, 1.25 * s), V(0.1 * s * hk, -0.03 * s, 1.25 * s), 0.04 * s, 0.04 * s, 6), BONE));
  // Jaw hinged open, then the whole head tipped down a touch and set on the neck.
  const jg = mergeParts(jaw);
  jg.rotateX(0.32);
  jg.translate(0, -0.2 * s, 0.05 * s);
  const hp = P(0, 4.3, 3.45);
  for (const g of [skull, jg]) {
    g.rotateX(0.16);
    g.translate(hp.x, hp.y, hp.z);
    bone.push(g);
  }
  // Shoulder blades and (tiny, for T. rex) arms with two claws.
  const sh = spine.getPointAt(0.2);
  for (const sd of [-1, 1]) {
    bone.push(tint(rod(sh.clone().add(V(sd * 0.25 * s, 0.1 * s, 0.1 * s)), sh.clone().add(V(sd * 0.42 * s, -0.75 * s, 0.25 * s)), 0.07 * s, 0.04 * s, 6), BONE_D));
    const al = raptor ? 2.4 : 1;
    const e0 = sh.clone().add(V(sd * 0.42 * s, -0.75 * s, 0.25 * s));
    const e1 = e0.clone().add(V(sd * 0.04 * s, -0.32 * s * al, 0.12 * s));
    const e2 = e1.clone().add(V(0, -0.05 * s, 0.3 * s * al));
    tube(bone, [e0, e1, e2], 0.05 * s, 0.03 * s, BONE, 6);
    for (const o of [-0.03, 0.03]) cone(bone, IVORY, e2.clone().add(V(o * s, 0, 0)), e2.clone().add(V(o * s, -0.1 * s * al, 0.08 * s * al)), 0.018 * s, 5);
  }
  // Pelvis: ilium blades, the pubic "boot", the ischium.
  const hip = spine.getPointAt(0.4);
  for (const sd of [-1, 1]) {
    const il = new THREE.BoxGeometry(0.08 * s, 0.55 * s, 1.3 * s, 1, 2, 4);
    const pos = il.getAttribute("position");
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i) / (0.65 * s);
      if (pos.getY(i) > 0) pos.setY(i, pos.getY(i) * (1 - z * z * 0.6));
    }
    il.computeVertexNormals();
    bone.push(tint(at(il, sd * 0.3 * s, hip.y - 0.25 * s, hip.z), BONE));
  }
  const pb = hip.clone().add(V(0, -0.3 * s, 0.2 * s));
  tube(bone, [pb, pb.clone().add(V(0, -0.6 * s, 0.35 * s)), pb.clone().add(V(0, -1.15 * s, 0.5 * s))], 0.09 * s, 0.07 * s, BONE, 8);
  ell(bone, BONE, pb.x, pb.y - 1.2 * s, pb.z + 0.45 * s, 0.14 * s, 0.1 * s, 0.38 * s);
  tube(bone, [pb.clone().add(V(0, 0, -0.5 * s)), pb.clone().add(V(0, -0.7 * s, -0.75 * s))], 0.07 * s, 0.04 * s, BONE, 8);
  // Legs: femur, tibia (with fibula), metatarsals and three clawed toes; mid-stride.
  for (const sd of [-1, 1]) {
    const fw = sd < 0 ? 0.45 : -0.3;
    const h0 = hip.clone().add(V(sd * 0.42 * s, -0.25 * s, 0));
    const kn = V(sd * 0.55 * s, 2.15 * s, (0.55 + fw * 0.6) * s);
    const an = V(sd * 0.48 * s, 0.75 * s, (-0.15 + fw) * s);
    const ft = V(sd * 0.46 * s, 0.14 * s, (0.3 + fw) * s);
    ell(bone, BONE, h0.x, h0.y, h0.z, 0.19 * s, 0.19 * s, 0.19 * s);
    bone.push(tint(rod(h0, kn, 0.19 * s, 0.15 * s, 14), BONE));
    ell(bone, BONE, kn.x, kn.y, kn.z, 0.17 * s, 0.16 * s, 0.18 * s);
    bone.push(tint(rod(kn, an, 0.15 * s, 0.09 * s, 14), BONE));
    bone.push(tint(rod(kn.clone().add(V(sd * 0.07 * s, -0.05 * s, -0.05 * s)), an.clone().add(V(sd * 0.06 * s, 0.1 * s, -0.05 * s)), 0.035 * s, 0.025 * s, 6), BONE_D));
    ell(bone, BONE, an.x, an.y, an.z, 0.09 * s, 0.08 * s, 0.1 * s);
    for (const o of [-0.07, 0, 0.07]) bone.push(tint(rod(an.clone().add(V(o * s, 0, 0)), ft.clone().add(V(o * 1.4 * s, 0, 0)), 0.04 * s, 0.035 * s, 6), BONE));
    for (const [o, l] of [[-0.12, 0.42], [0, 0.55], [0.12, 0.42]] as [number, number][]) {
      const t0 = ft.clone().add(V(o * s, 0, 0));
      const t1 = t0.clone().add(V(o * 0.6 * s, -0.08 * s, l * 0.55 * s));
      const t2 = t1.clone().add(V(o * 0.3 * s, -0.04 * s, l * 0.45 * s));
      tube(bone, [t0, t1, t2], 0.035 * s, 0.028 * s, BONE, 6);
      cone(bone, IVORY, t2, t2.clone().add(V(0, -0.05 * s, 0.14 * s)), 0.03 * s, 6);
    }
    if (raptor) cone(bone, IVORY, an.clone().add(V(0, -0.4 * s, 0.3 * s)), an.clone().add(V(0, -0.15 * s, 0.75 * s)), 0.05 * s, 6); // sickle claw
    // Armature: a steel post from the floor up to the pelvis and the tail.
  }
  steel.push(tint(rod(V(0, 0, hip.z), V(0, hip.y - 0.35 * s, hip.z), 0.045 * s + 0.01, 0.045 * s + 0.01, 10), STEEL));
  const tl = spine.getPointAt(0.78);
  steel.push(tint(rod(V(0, 0, tl.z), V(0, tl.y - 0.1 * s, tl.z), 0.035 * s + 0.008, 0.035 * s + 0.008, 10), STEEL));
  const nk = spine.getPointAt(0.12);
  steel.push(tint(rod(V(0, 0, nk.z + 0.3 * s), V(0, nk.y - 0.2 * s, nk.z), 0.03 * s + 0.008, 0.03 * s + 0.008, 10), STEEL));
  return { bone, steel };
}

/**
 * A four-legged dinosaur skeleton facing +z, feet on y = 0, standing on a steel
 * armature: a Stegosaurus (plates down the back, a spiked tail) or an
 * Ankylosaurus (low and wide, an armoured back, a club on the tail).
 */
function quadruped(kind: "stego" | "anky", s: number): { bone: Part[]; steel: Part[] } {
  const bone: Part[] = [];
  const steel: Part[] = [];
  const P = (x: number, y: number, z: number) => V(x * s, y * s, z * s);
  const steg = kind === "stego";
  const hip = steg ? 2.3 : 1.55, sh = steg ? 1.55 : 1.4;
  const spine = new THREE.CatmullRomCurve3(
    steg
      ? [P(0, 0.95, 3.55), P(0, 1.2, 2.9), P(0, sh, 2.0), P(0, 2.15, 0.9), P(0, hip, -0.2), P(0, 2.05, -1.5), P(0, 1.55, -2.7), P(0, 1.05, -3.6), P(0, 0.75, -4.3)]
      : [P(0, 0.95, 3.0), P(0, 1.15, 2.45), P(0, sh, 1.7), P(0, 1.6, 0.6), P(0, hip, -0.4), P(0, 1.42, -1.6), P(0, 1.15, -2.8), P(0, 0.95, -3.8)],
  );
  const N = 38;
  const pts = spine.getSpacedPoints(N);
  for (let i = 0; i < N; i++) {
    const a = pts[i], b = pts[i + 1], f = i / N;
    const r = (f < 0.15 ? 0.07 : f < 0.6 ? 0.11 : 0.11 * (1 - (f - 0.6) / 0.5)) * s + 0.008;
    bone.push(tint(rod(a.clone().lerp(b, 0.1), a.clone().lerp(b, 0.85), r, r * 0.92, 9), BONE));
    const c = a.clone().lerp(b, 0.5);
    if (f > 0.12 && f < 0.85) bone.push(tint(rod(c, c.clone().add(V(0, (steg ? 0.26 : 0.14) * s, 0)), r * 0.4, r * 0.2, 5), BONE_D));
  }
  // Ribs: a deep barrel for the Stegosaurus, wide and low for the Ankylosaurus.
  for (let i = 0; i < 10; i++) {
    const a = spine.getPointAt(0.22 + i * 0.03);
    const L = (0.55 + Math.sin((i / 9) * Math.PI) * 0.45) * s;
    for (const sd of [-1, 1]) {
      const q: THREE.Vector3[] = [];
      for (let k = 0; k <= 6; k++) {
        const u = k / 6, ang = u * (steg ? 2.1 : 1.7);
        q.push(a.clone().add(V(sd * Math.sin(ang) * L * (steg ? 0.55 : 0.95), -(1 - Math.cos(ang)) * L * (steg ? 0.6 : 0.38), -u * 0.12 * s)));
      }
      tube(bone, q, 0.035 * s + 0.004, 0.015 * s + 0.003, BONE, 6);
    }
  }
  // Skull: small and narrow (Stegosaurus) or broad with corner horns (Ankylosaurus).
  const head = pts[0];
  if (steg) {
    ell(bone, BONE, head.x, head.y, head.z + 0.18 * s, 0.13 * s, 0.13 * s, 0.32 * s);
    ell(bone, BONE_D, head.x, head.y - 0.1 * s, head.z + 0.2 * s, 0.1 * s, 0.05 * s, 0.28 * s);
  } else {
    ell(bone, BONE, head.x, head.y, head.z + 0.15 * s, 0.3 * s, 0.17 * s, 0.32 * s);
    for (const sd of [-1, 1]) for (const dz of [0, 0.28]) cone(bone, BONE_D, V(head.x + sd * 0.24 * s, head.y + 0.05 * s, head.z + dz * s), V(head.x + sd * 0.42 * s, head.y + 0.1 * s, head.z + (dz - 0.12) * s), 0.06 * s, 6);
  }
  // Legs: column-like; the Stegosaurus has short front legs and tall back legs.
  const legs: [number, number, boolean][] = [
    [steg ? 1.9 : 1.6, sh, true],
    [steg ? -0.2 : -0.4, hip, false],
  ];
  for (const [lz, ly, front] of legs)
    for (const sd of [-1, 1]) {
      const top = P(sd * (steg ? 0.42 : 0.62), ly - 0.15, lz);
      const knee = P(sd * (steg ? 0.48 : 0.7), ly * 0.52, lz + (front ? -0.05 : 0.18));
      const ankle = P(sd * (steg ? 0.48 : 0.7), 0.22, lz + (front ? 0.02 : -0.05));
      const foot = P(sd * (steg ? 0.5 : 0.72), 0.06, lz + 0.22);
      tube(bone, [top, knee, ankle, foot], (front ? 0.1 : 0.14) * s, 0.07 * s, BONE, 8);
      ell(bone, BONE_D, foot.x, 0.05 * s, foot.z + 0.06 * s, 0.14 * s, 0.05 * s, 0.18 * s);
      ell(bone, BONE, top.x, top.y, top.z, (front ? 0.2 : 0.32) * s, (front ? 0.24 : 0.3) * s, (front ? 0.18 : 0.42) * s); // scapula / ilium
    }
  if (steg) {
    // Two staggered rows of kite-shaped plates, tallest over the hips, and the four-spike thagomizer.
    for (let k = 0; k < 17; k++) {
      const f = 0.1 + k * 0.042;
      const a = spine.getPointAt(f);
      const hgt = (0.25 + Math.sin(Math.min(1, (f - 0.1) / 0.62) * Math.PI) * 0.62) * s;
      const sh2 = new THREE.Shape();
      sh2.moveTo(-hgt * 0.42, 0);
      sh2.quadraticCurveTo(-hgt * 0.45, hgt * 0.62, 0, hgt);
      sh2.quadraticCurveTo(hgt * 0.45, hgt * 0.62, hgt * 0.42, 0);
      sh2.lineTo(-hgt * 0.42, 0);
      const g = new THREE.ExtrudeGeometry(sh2, { depth: 0.035 * s, bevelEnabled: false, curveSegments: 6 });
      g.translate(0, 0, -0.0175 * s);
      g.rotateY(Math.PI / 2);
      g.rotateZ((k % 2 ? 1 : -1) * 0.12);
      bone.push(tint(at(g, a.x + (k % 2 ? 0.05 : -0.05) * s, a.y + 0.12 * s, a.z), k % 3 ? "#c4ae86" : BONE_D));
    }
    const tip = pts[N - 1];
    for (const sd of [-1, 1]) for (const dz of [0.15, 0.55]) cone(bone, IVORY, V(tip.x, tip.y + 0.05 * s, tip.z + dz * s), V(tip.x + sd * 0.55 * s, tip.y + 0.32 * s, tip.z + (dz - 0.25) * s), 0.06 * s, 7);
  } else {
    // Armour: rows of bony scutes over the back and hips, spikes on the flanks, the tail club.
    for (let k = 0; k < 14; k++) {
      const a = spine.getPointAt(0.18 + k * 0.042);
      for (const ox of [-0.45, -0.2, 0.2, 0.45]) {
        const yy = a.y + 0.22 * s - Math.abs(ox) * 0.25 * s;
        cone(bone, k % 2 ? BONE_D : "#c4ae86", V(a.x + ox * s, yy, a.z), V(a.x + ox * 1.1 * s, yy + 0.16 * s, a.z), 0.075 * s, 6);
      }
      if (k % 3 === 0) for (const sd of [-1, 1]) cone(bone, IVORY, V(a.x + sd * 0.8 * s, a.y - 0.15 * s, a.z), V(a.x + sd * 1.15 * s, a.y - 0.05 * s, a.z - 0.1 * s), 0.07 * s, 6);
    }
    const tip = pts[N - 1];
    ell(bone, BONE_D, tip.x, tip.y, tip.z - 0.15 * s, 0.38 * s, 0.18 * s, 0.32 * s);
    for (const sd of [-1, 1]) ell(bone, BONE, tip.x + sd * 0.22 * s, tip.y, tip.z - 0.12 * s, 0.2 * s, 0.15 * s, 0.24 * s);
  }
  // Steel armature: posts from the base to the spine.
  for (const f of [0.3, 0.55, 0.78]) {
    const a = spine.getPointAt(f);
    steel.push(tint(rod(V(a.x, 0, a.z), V(a.x, a.y - 0.1 * s, a.z), 0.035, 0.03, 8), STEEL));
    steel.push(tint(at(new THREE.CylinderGeometry(0.22, 0.25, 0.05, 16), a.x, 0.025, a.z), STEEL));
  }
  return { bone, steel };
}

/** A Pteranodon in flight, wings spread: centred on the torso, nose to +z. */
function pteranodon(s: number): { bone: Part[]; skin: Part[] } {
  const bone: Part[] = [];
  const skin: Part[] = [];
  const P = (x: number, y: number, z: number) => V(x * s, y * s, z * s);
  ell(bone, BONE, 0, 0, 0, 0.16 * s, 0.14 * s, 0.38 * s); // torso
  tube(bone, [P(0, 0.05, 0.3), P(0, 0.2, 0.62), P(0, 0.25, 0.9)], 0.06 * s, 0.045 * s, BONE, 8); // neck
  // Long toothless beak, and the swept-back crest.
  const skull = P(0, 0.27, 0.95);
  ell(bone, BONE, skull.x, skull.y, skull.z + 0.12 * s, 0.07 * s, 0.09 * s, 0.2 * s);
  cone(bone, BONE, V(skull.x, skull.y - 0.02 * s, skull.z + 0.25 * s), V(skull.x, skull.y - 0.08 * s, skull.z + 1.3 * s), 0.06 * s, 8);
  cone(bone, BONE_D, V(skull.x, skull.y + 0.06 * s, skull.z), V(skull.x, skull.y + 0.3 * s, skull.z - 0.85 * s), 0.07 * s, 8);
  for (const sd of [-1, 1]) {
    // Arm: humerus, forearm, then the enormous wing finger, swept and slightly drooped.
    const sh = P(sd * 0.12, 0.05, 0.22);
    const el = P(sd * 0.75, 0.12, 0.35);
    const wr = P(sd * 1.65, 0.05, 0.2);
    const tip = P(sd * 3.55, -0.25, -0.45);
    const kn = P(sd * 2.6, -0.05, -0.05);
    tube(bone, [sh, el, wr], 0.055 * s, 0.035 * s, BONE, 8);
    tube(bone, [wr, kn, tip], 0.035 * s, 0.012 * s, BONE, 6);
    for (let k = 0; k < 3; k++) cone(bone, BONE_D, wr, wr.clone().add(P(sd * 0.12, 0.02, 0.18 + k * 0.03)), 0.012 * s, 4);
    // Legs trailing behind.
    const hip = P(sd * 0.1, -0.05, -0.32);
    tube(bone, [hip, P(sd * 0.32, -0.12, -0.8), P(sd * 0.38, -0.16, -1.15)], 0.04 * s, 0.025 * s, BONE, 6);
    // The wing membrane (cast), from the wing finger back to the ankle.
    const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute([a, b, c, a, c, d].flatMap((v) => [v.x, v.y, v.z]), 3));
      g.computeVertexNormals();
      skin.push(tint(g, "#b5946a"));
    };
    quad(sh, wr, kn, P(sd * 0.95, -0.12, -0.75));
    quad(P(sd * 0.95, -0.12, -0.75), kn, tip, P(sd * 0.38, -0.16, -1.15));
  }
  return { bone, skin };
}

function triceratopsSkull(out: Part[]) {
  // Facing +z, resting on y = 0, about 2 m long.
  ell(out, BONE, 0, 0.45, 0, 0.5, 0.45, 0.6);
  // Frill: a half-disc shield tilted back.
  const fr = new THREE.CylinderGeometry(1.15, 1.15, 0.12, 32, 1, false, -Math.PI / 2, Math.PI);
  fr.rotateX(Math.PI / 2);
  fr.rotateZ(Math.PI / 2);
  fr.rotateX(-0.5);
  fr.rotateY(Math.PI / 2);
  out.push(tint(at(fr, 0, 0.75, -0.35), BONE));
  for (let k = 0; k < 13; k++) {
    const a = -Math.PI / 2 + (k / 12) * Math.PI;
    ell(out, BONE_D, Math.sin(a) * 1.15, 0.75 + Math.cos(a) * 1.0, -0.35 - Math.cos(a) * 0.55, 0.09, 0.09, 0.09);
  }
  for (const sd of [-1, 1]) cone(out, IVORY, V(sd * 0.28, 0.85, 0.25), V(sd * 0.42, 1.6, 1.25), 0.13, 12); // brow horns
  cone(out, IVORY, V(0, 0.55, 0.85), V(0, 0.95, 1.2), 0.1, 10); // nose horn
  ell(out, BONE, 0, 0.3, 0.75, 0.3, 0.3, 0.5, 0.2);
  cone(out, BONE_D, V(0, 0.2, 1.1), V(0, 0.05, 1.45), 0.16, 10); // beak
  for (const sd of [-1, 1]) ell(out, "#4a3d2c", sd * 0.4, 0.6, 0.25, 0.08, 0.1, 0.12);
}

/** A carved stone slab with a fossil drawn on it. */
function fossilDraw(kind: "ammonite" | "fish" | "fern") {
  return (c: CanvasRenderingContext2D, w: number, h: number) => {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, "#cbb894");
    g.addColorStop(1, "#a8926c");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) {
      c.fillStyle = `rgba(${80 + rnd() * 60},${60 + rnd() * 40},${40 + rnd() * 30},0.15)`;
      c.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 5, 2 + rnd() * 5);
    }
    c.strokeStyle = "#5e4a30";
    c.fillStyle = "rgba(70,52,30,0.35)";
    c.lineWidth = 3;
    const cx = w / 2, cy = h / 2;
    if (kind === "ammonite") {
      c.beginPath();
      for (let a = 0; a < Math.PI * 8; a += 0.05) {
        const r = 4 * Math.exp(0.16 * a);
        c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      c.stroke();
      for (let a = 2; a < Math.PI * 8; a += 0.32) {
        const r = 4 * Math.exp(0.16 * a), r2 = 4 * Math.exp(0.16 * (a - Math.PI * 2));
        c.beginPath();
        c.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        c.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
        c.stroke();
      }
    } else if (kind === "fish") {
      c.beginPath();
      c.ellipse(cx, cy, w * 0.3, h * 0.13, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      for (let k = -8; k <= 8; k++) {
        c.beginPath();
        c.moveTo(cx + k * w * 0.03, cy - h * 0.12);
        c.quadraticCurveTo(cx + k * w * 0.03 + 6, cy, cx + k * w * 0.03, cy + h * 0.12);
        c.stroke();
      }
      c.beginPath();
      c.moveTo(cx + w * 0.3, cy);
      c.lineTo(cx + w * 0.42, cy - h * 0.14);
      c.lineTo(cx + w * 0.42, cy + h * 0.14);
      c.closePath();
      c.fill();
      c.stroke();
      c.beginPath();
      c.arc(cx - w * 0.22, cy - h * 0.02, 6, 0, Math.PI * 2);
      c.stroke();
    } else {
      c.beginPath();
      c.moveTo(cx, h * 0.9);
      c.quadraticCurveTo(cx + w * 0.05, cy, cx - w * 0.05, h * 0.1);
      c.stroke();
      for (let k = 0; k < 18; k++) {
        const y = h * 0.85 - k * h * 0.042, len = w * 0.22 * (1 - k / 22);
        for (const sd of [-1, 1]) {
          c.beginPath();
          c.moveTo(cx, y);
          c.quadraticCurveTo(cx + sd * len * 0.6, y - 10, cx + sd * len, y - 22);
          c.stroke();
        }
      }
    }
  };
}

function signDraw(title: string, sub: string, bg: string) {
  return (c: CanvasRenderingContext2D, w: number, h: number) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = "#d4a548";
    c.lineWidth = 8;
    c.strokeRect(14, 14, w - 28, h - 28);
    c.fillStyle = "#f6efdc";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = `700 ${Math.round(h * 0.36)}px Georgia, serif`;
    c.fillText(title, w / 2, h * 0.42);
    c.font = `${Math.round(h * 0.14)}px system-ui, sans-serif`;
    c.fillText(sub, w / 2, h * 0.76);
  };
}

export class MuseumHall {
  group = new THREE.Group();
  meshes: THREE.Mesh[] = [];
  private visitors: { a: Avatar; state: AvatarState; path?: [number, number][]; s: number }[] = [];
  private oculus: THREE.MeshBasicMaterial;
  /** The great diamond turns slowly under its spotlight; the Pteranodons sway on their cables. */
  private diamond: THREE.Mesh | null = null;
  private flyers: { g: THREE.Group; ph: number; y: number }[] = [];
  private sparkle: THREE.MeshBasicMaterial | null = null;
  private tt = 0;
  private glow: THREE.MeshBasicMaterial;

  constructor(h: HallSpec) {
    const { cx, W, H, bz, fz, GZ, dz } = h;
    const FY = 1.05; // floor (top of the plinth)
    const xi0 = cx - W / 2 + 0.6, xi1 = cx + W / 2 - 0.6, zi0 = bz + 9.6, zi1 = fz - 0.6;
    const S: Part[] = []; // stone, wood, cloth (matte)
    const M: Part[] = []; // metal: gold, bronze, steel
    const Bn: Part[] = []; // bone
    const G: Part[] = []; // display glass
    const Gl: Part[] = []; // glowing panels
    const D: Part[] = []; // metal trim overhead (not collidable)
    const box = (a: Part[], w: number, hh: number, d: number, x: number, y: number, z: number, c: string, ry = 0) => {
      const g = new THREE.BoxGeometry(w, hh, d);
      if (ry) g.rotateY(ry);
      a.push(tint(at(g, x, y, z), c));
    };
    const cyl = (a: Part[], rt: number, rb: number, hh: number, x: number, y: number, z: number, c: string, seg = 24) => a.push(tint(at(new THREE.CylinderGeometry(rt, rb, hh, seg), x, y, z), c));
    const lathe = (a: Part[], p: [number, number][], x: number, y: number, z: number, c: string, seg = 32) => a.push(tint(at(new THREE.LatheGeometry(p.map(([r, yy]) => new THREE.Vector2(r, yy)), seg), x, y, z), c));
    const plinth = (x: number, z: number, w: number, d: number, hh: number, c = "#e9e3d6") => {
      box(S, w + 0.16, 0.12, d + 0.16, x, FY + 0.06, z, "#bdb3a0");
      box(S, w, hh, d, x, FY + hh / 2, z, c);
      box(S, w + 0.12, 0.08, d + 0.12, x, FY + hh - 0.04, z, "#bdb3a0");
      return FY + hh;
    };
    const planes: { draw: (c: CanvasRenderingContext2D, w: number, h: number) => void; tw: number; th: number; w: number; h: number; x: number; y: number; z: number; ry: number; fb: string }[] = [];
    const panel = (draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, tw: number, th: number, w: number, hh: number, x: number, y: number, z: number, ry: number, fb = "#8e1c22") => planes.push({ draw, tw, th, w, h: hh, x, y, z, ry, fb });

    /* --------------------------------------------- floor, ceiling, walls */
    const floorTex = canvasTexture(512, 512, (c, w, hh) => {
      const n = 4;
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          c.fillStyle = (i + j) % 2 ? "#2b2a2a" : "#efebe3";
          c.fillRect((i * w) / n, (j * hh) / n, w / n, hh / n);
          for (let k = 0; k < 6; k++) {
            c.strokeStyle = (i + j) % 2 ? "rgba(255,255,255,0.07)" : "rgba(120,110,100,0.12)";
            c.beginPath();
            c.moveTo((i * w) / n + rnd() * (w / n), (j * hh) / n);
            c.bezierCurveTo((i * w) / n + rnd() * (w / n), (j * hh) / n + rnd() * (hh / n), (i * w) / n + rnd() * (w / n), (j * hh) / n + rnd() * (hh / n), (i * w) / n + rnd() * (w / n), ((j + 1) * hh) / n);
            c.stroke();
          }
        }
      c.strokeStyle = "rgba(0,0,0,0.25)";
      for (let i = 0; i <= n; i++) {
        c.beginPath();
        c.moveTo((i * w) / n, 0);
        c.lineTo((i * w) / n, hh);
        c.moveTo(0, (i * hh) / n);
        c.lineTo(w, (i * hh) / n);
        c.stroke();
      }
    });
    if (floorTex) {
      floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
      floorTex.repeat.set((xi1 - xi0) / 4.8, (zi1 - zi0) / 4.8);
    }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(xi1 - xi0, zi1 - zi0), new THREE.MeshStandardMaterial({ map: floorTex, color: floorTex ? "#ffffff" : "#d9d4ca", roughness: 0.18, metalness: 0.05 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set((xi0 + xi1) / 2, FY + 0.012, (zi0 + zi1) / 2);
    floor.receiveShadow = true;
    this.group.add(floor);
    // Red runners: from the portico doors down the nave, and in from the west gate.
    box(S, 2.6, 0.02, zi1 - (dz + 8.5), cx, FY + 0.025, (zi1 + dz + 8.5) / 2, "#8e1c22");
    box(S, 2.9, 0.022, zi1 - (dz + 8.5), cx, FY + 0.02, (zi1 + dz + 8.5) / 2, "#d4a548");
    box(S, cx - 3.6 - xi0, 0.02, 2.4, (xi0 + cx - 3.6) / 2, FY + 0.025, GZ, "#8e1c22");
    // Wainscot and a gilded dado rail round the walls, and pilasters inside.
    // (with gaps at the front doors and the west doors)
    for (const [x0, x1, z0, z1] of [
      [xi0, xi0 + 0.15, zi0, GZ - 1.45],
      [xi0, xi0 + 0.15, GZ + 1.45, zi1],
      [xi1 - 0.15, xi1, zi0, zi1],
      [xi0, xi1, zi0, zi0 + 0.15],
      [xi0, cx - 1.45, zi1 - 0.15, zi1],
      [cx + 1.45, xi1, zi1 - 0.15, zi1],
    ]) {
      const w = x1 - x0, d = z1 - z0;
      box(S, w, 1.3, d, (x0 + x1) / 2, FY + 0.65, (z0 + z1) / 2, "#6b4a33");
      box(M, w + 0.04, 0.07, d + 0.04, (x0 + x1) / 2, FY + 1.33, (z0 + z1) / 2, "#d4a548");
    }
    for (const [x0, x1, z0, z1] of [
      [xi0, xi0 + 0.15, zi0, zi1],
      [xi1 - 0.15, xi1, zi0, zi1],
      [xi0, xi1, zi0, zi0 + 0.15],
      [xi0, xi1, zi1 - 0.15, zi1],
    ])
      box(S, x1 - x0 + 0.06, 0.5, z1 - z0 + 0.06, (x0 + x1) / 2, H - 0.3, (z0 + z1) / 2, "#d8ccb4"); // cornice
    for (let z = zi0 + 4.5; z < zi1 - 2; z += 9) for (const x of [xi0 + 0.25, xi1 - 0.25]) if (Math.abs(z - GZ) > 3 || x > cx) box(S, 0.5, H - FY - 0.6, 0.9, x, (H + FY) / 2 - 0.3, z, "#ddd2bd");
    // Coffered ceiling with a glowing oculus under each dome, and light panels.
    const ceilTex = canvasTexture(256, 256, (c, w, hh) => {
      c.fillStyle = "#e6dcc6";
      c.fillRect(0, 0, w, hh);
      c.fillStyle = "#cbbd9f";
      c.fillRect(w * 0.12, hh * 0.12, w * 0.76, hh * 0.76);
      c.fillStyle = "#d9ccb0";
      c.fillRect(w * 0.22, hh * 0.22, w * 0.56, hh * 0.56);
      c.fillStyle = "#d4a548";
      c.beginPath();
      c.arc(w / 2, hh / 2, w * 0.06, 0, Math.PI * 2);
      c.fill();
    });
    if (ceilTex) {
      ceilTex.wrapS = ceilTex.wrapT = THREE.RepeatWrapping;
      ceilTex.repeat.set((xi1 - xi0) / 3, (zi1 - zi0) / 3);
    }
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(xi1 - xi0, zi1 - zi0), new THREE.MeshStandardMaterial({ map: ceilTex, color: ceilTex ? "#ffffff" : "#e0d6c0", roughness: 0.8 }));
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set((xi0 + xi1) / 2, H - 0.36, (zi0 + zi1) / 2);
    this.group.add(ceil);
    this.oculus = new THREE.MeshBasicMaterial({ color: "#fff1d0", toneMapped: false });
    for (const [oz, r] of [
      [dz, 5.2],
      [fz - 14, 3],
      [bz + 12, 3],
    ] as [number, number][]) {
      if (oz < zi0 + r) continue;
      const ring = new THREE.RingGeometry(r, r + 0.5, 48);
      ring.rotateX(Math.PI / 2);
      D.push(tint(at(ring, cx, H - 0.38, oz), "#d4a548"));
      const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 48), this.oculus);
      disc.rotation.x = Math.PI / 2;
      disc.position.set(cx, H - 0.39, oz);
      this.group.add(disc);
    }
    for (let z = zi0 + 6; z < zi1 - 3; z += 6) for (const x of [cx - 7, cx + 7]) box(Gl, 2.4, 0.05, 0.6, x, H - 0.4, z, "#ffffff");
    this.glow = new THREE.MeshBasicMaterial({ color: "#fff4dc", toneMapped: false });

    /* --------------------------------------------------- zone banners */
    const zones: [number, string, string, string][] = [
      [fz - 9, "ANCIENT WORLDS", "Egypt · Greece · the Indus · Rome", "#1c3e6e"],
      [dz + 13, "DINOSAUR HALL", "Late Cretaceous · 68 million years ago", "#8e1c22"],
      [GZ - 3.5, "EARTH & STONES", "meteorites · crystals · rocks of the world", "#2f5e3e"],
    ];
    for (const [z, t, sub, col] of zones) {
      for (const ry of [0, Math.PI]) panel(signDraw(t, sub, col), 1024, 256, 9, 2.25, cx, 10.5, z + (ry ? -0.03 : 0.03), ry, col);
      for (const sd of [-1, 1]) box(M, 0.02, H - 11.9, 0.02, cx + sd * 4.2, (H + 11.6) / 2, z, "#888888");
    }
    // Welcome desk and a donation pillar in the lobby; benches down the nave.
    const dkx = cx + 6.5, dkz = zi1 - 9;
    box(S, 4.2, 1.1, 1.0, dkx, FY + 0.55, dkz, "#6b4a33");
    box(S, 4.4, 0.06, 1.2, dkx, FY + 1.13, dkz, "#efe9dd");
    box(M, 4.21, 0.06, 1.01, dkx, FY + 0.3, dkz, "#d4a548");
    panel(signDraw("INFORMATION", "tickets · audio guides · maps", "#3b2a1c"), 512, 128, 2.4, 0.6, dkx, FY + 0.6, dkz + 0.52, 0, "#3b2a1c");
    box(S, 0.08, 0.45, 0.06, dkx - 1.2, FY + 1.38, dkz, "#222"); // monitor
    box(S, 0.6, 0.4, 0.03, dkx - 1.2, FY + 1.6, dkz + 0.02, "#1a1d21");
    cyl(S, 0.25, 0.28, 1.0, cx - 5.5, FY + 0.5, zi1 - 8, "#8e1c22");
    box(G, 0.5, 0.5, 0.5, cx - 5.5, FY + 1.25, zi1 - 8, "#ffffff");
    for (let z = zi0 + 6; z < zi1 - 12; z += 14)
      for (const sd of [-1, 1]) {
        const x = cx + sd * 2.8;
        if (Math.abs(z - dz) < 9) continue;
        box(S, 0.55, 0.08, 2.2, x, FY + 0.46, z, "#6b4a33");
        for (const o of [-0.9, 0.9]) box(M, 0.45, 0.42, 0.06, x, FY + 0.21, z + o, "#2b2e33");
      }

    /* ------------------------------------------------- Ancient Worlds */
    const aw0 = zi1 - 12, aw1 = dz + 14; // gallery z range (front → back)
    // Sarcophagus in a long case at the centre of the gallery.
    const sz = (aw0 + aw1) / 2;
    const top = plinth(cx, sz, 3.0, 1.4, 0.6, "#3b2a1c");
    box(G, 2.8, 1.3, 1.2, cx, top + 0.65, sz, "#ffffff");
    {
      // Gilded coffin, lying along x: body, head, painted bands, crossed arms.
      const L = 2.3;
      const shape = new THREE.CylinderGeometry(0.34, 0.26, L, 24, 4);
      shape.rotateZ(Math.PI / 2);
      shape.scale(1, 0.55, 1);
      M.push(tint(at(shape, cx + 0.1, top + 0.25, sz), "#d4a548"));
      ell(M, "#d4a548", cx - L / 2 + 0.05, top + 0.28, sz, 0.3, 0.22, 0.3);
      for (let k = 0; k < 6; k++) cyl(S, 0.3 - k * 0.01, 0.3 - k * 0.01, 0.05, cx - 0.5 + k * 0.28, top + 0.25, sz, k % 2 ? "#1f4e8c" : "#c8a040", 24);
      ell(S, "#1f4e8c", cx - L / 2 - 0.05, top + 0.32, sz, 0.22, 0.26, 0.34); // headdress
      ell(M, "#e0b45a", cx - L / 2 - 0.02, top + 0.39, sz, 0.16, 0.12, 0.2); // face
      for (const sd of [-1, 1]) box(M, 0.6, 0.06, 0.08, cx - 0.55, top + 0.44, sz + sd * 0.08, "#b88a2e", sd * 0.5);
    }
    // Display cases down both sides of the gallery.
    const cases: [number, number, (x: number, y: number, z: number) => void][] = [];
    const out = (a: Part[], g: THREE.BufferGeometry, c: string) => a.push(tint(g, c));
    const amphora = (x: number, y: number, z: number) => {
      lathe(S, [[0.001, 0], [0.09, 0.02], [0.16, 0.15], [0.19, 0.32], [0.15, 0.5], [0.07, 0.6], [0.06, 0.72], [0.09, 0.75], [0.001, 0.76]], x, y, z, "#b4643a", 24);
      for (const sd of [-1, 1]) out(S, rod(V(x + sd * 0.06, y + 0.7, z), V(x + sd * 0.16, y + 0.5, z), 0.015, 0.015, 6), "#9a522c");
    };
    const coins = (x: number, y: number, z: number) => {
      box(S, 0.9, 0.04, 0.5, x, y + 0.02, z, "#6d1a1f");
      for (let k = 0; k < 14; k++) cyl(M, 0.04, 0.04, 0.012, x - 0.36 + (k % 7) * 0.12, y + 0.05, z - 0.12 + Math.floor(k / 7) * 0.2, k % 3 ? "#d4a548" : "#b8b8b8", 16);
    };
    const sword = (x: number, y: number, z: number) => {
      box(S, 1.0, 0.04, 0.35, x, y + 0.02, z, "#2b2e33");
      box(M, 0.75, 0.02, 0.06, x + 0.1, y + 0.06, z, "#8c7a5a");
      box(M, 0.05, 0.03, 0.22, x - 0.29, y + 0.06, z, "#b88a2e");
      box(M, 0.16, 0.035, 0.04, x - 0.39, y + 0.06, z, "#6b4a33");
    };
    const mask = (x: number, y: number, z: number) => {
      box(S, 0.12, 0.35, 0.12, x, y + 0.17, z, "#2b2e33");
      ell(M, "#e0b04a", x, y + 0.55, z + 0.02, 0.17, 0.22, 0.1);
      for (const sd of [-1, 1]) ell(S, "#14243e", x + sd * 0.065, y + 0.6, z + 0.1, 0.035, 0.018, 0.02);
      box(S, 0.3, 0.38, 0.05, x, y + 0.5, z - 0.05, "#1f4e8c");
    };
    const tablets = (x: number, y: number, z: number) => {
      for (let k = 0; k < 3; k++) {
        const g = new THREE.BoxGeometry(0.22, 0.3, 0.05);
        g.rotateX(-0.25);
        S.push(tint(at(g, x - 0.3 + k * 0.3, y + 0.15, z), "#a68a63"));
      }
    };
    cases.push([cx - 6.5, aw0 - 3, amphora], [cx + 6.5, aw0 - 3, coins], [cx - 6.5, aw0 - 9, mask], [cx + 6.5, aw0 - 9, sword], [cx - 6.5, aw0 - 15, tablets], [cx + 6.5, aw0 - 15, amphora]);
    for (const [x, z, fill] of cases) {
      box(S, 1.3, 0.95, 0.9, x, FY + 0.475, z, "#3b2a1c");
      box(M, 1.32, 0.04, 0.92, x, FY + 0.97, z, "#d4a548");
      fill(x, FY + 0.99, z);
      box(G, 1.24, 0.95, 0.84, x, FY + 1.46, z, "#ffffff");
    }
    // Statues on plinths along the walls (marble and one bronze), and busts.
    const marble = new THREE.MeshStandardMaterial({ color: "#f1ece2", roughness: 0.32 });
    const bronze = new THREE.MeshStandardMaterial({ color: "#7a5230", roughness: 0.35, metalness: 0.8 });
    const statue = (x: number, z: number, ry: number, state: AvatarState, mat: THREE.Material, look: Partial<AvatarLook> = {}) => {
      const y = plinth(x, z, 1.3, 1.3, 1.2);
      const a = new Avatar({ material: mat, scale: 1.2, look: { outfit: "bomber", glasses: false, beardOn: true, hairStyle: "curly", ...look } });
      a.update(0.016, state, 0, 0);
      for (let k = 0; k < 40; k++) a.update(0.05, state, 0, 0);
      a.root.position.set(x, y, z);
      a.root.rotation.y = ry;
      this.group.add(a.root);
    };
    statue(xi0 + 1.6, aw0 - 6, Math.PI / 2, "idle", marble);
    statue(xi1 - 1.6, aw0 - 6, -Math.PI / 2, "wave", marble, { beardOn: false, hairStyle: "quiff" });
    statue(xi0 + 1.6, aw0 - 18, Math.PI / 2, "read", bronze);
    statue(xi1 - 1.6, aw0 - 18, -Math.PI / 2, "pockets", marble, { beardOn: false });
    const bust = (x: number, z: number, ry: number) => {
      cyl(S, 0.22, 0.26, 1.4, x, FY + 0.7, z, "#cfc1a7", 24);
      cyl(S, 0.3, 0.3, 0.08, x, FY + 1.44, z, "#bdb3a0", 24);
      const b: Part[] = [];
      ell(b, "#f1ece2", 0, 0.2, 0, 0.34, 0.2, 0.2);
      b.push(tint(at(new THREE.CylinderGeometry(0.07, 0.08, 0.16, 16), 0, 0.42, 0), "#f1ece2"));
      ell(b, "#f1ece2", 0, 0.63, 0.01, 0.12, 0.15, 0.13);
      ell(b, "#e8e2d6", 0, 0.66, -0.02, 0.13, 0.12, 0.13); // hair
      ell(b, "#e8e2d6", 0, 0.54, 0.06, 0.1, 0.07, 0.08); // beard
      const g = mergeParts(b);
      g.rotateY(ry);
      const m = new THREE.Mesh(g, marble);
      m.position.set(x, FY + 1.48, z);
      m.castShadow = true;
      this.group.add(m);
    };
    bust(xi0 + 1.4, aw0 - 12, Math.PI / 2);
    bust(xi1 - 1.4, aw0 - 12, -Math.PI / 2);
    // A carved stele with an inscription.
    box(S, 1.3, 2.6, 0.35, cx, FY + 1.3, aw1 + 1.2, "#6f6a60");
    panel(
      (c, w, hh) => {
        c.fillStyle = "#6f6a60";
        c.fillRect(0, 0, w, hh);
        c.fillStyle = "#3d3a34";
        for (let r = 0; r < 18; r++) for (let k = 0; k < 9; k++) if (rnd() > 0.15) c.fillRect(20 + k * 26 + rnd() * 4, 30 + r * 26, 12 + rnd() * 8, 10 + rnd() * 6);
      },
      256,
      512,
      1.15,
      2.3,
      cx,
      FY + 1.35,
      aw1 + 1.38,
      0,
      "#6f6a60",
    );

    /* ------------------------------------------------- Royal Treasury */
    // The back of Ancient Worlds: crown jewels in lit cases, the great diamond in the middle.
    const J: Part[] = []; // cut stones (glassy, sparkling)
    const gem = (x: number, y: number, z: number, r: number, c: string, rot = 0) => {
      const g = new THREE.OctahedronGeometry(r, 0);
      g.scale(1, 0.75, 1);
      if (rot) g.rotateY(rot);
      J.push(tint(at(g, x, y, z), c));
    };
    const RUBY = "#d1102c", SAPPHIRE = "#1c4fd6", EMERALD = "#109a54", DIAMOND = "#eef6ff", PEARL = "#f4efe6", GOLD = "#d9b24c";
    const velvet = (x: number, y: number, z: number, w: number, d: number, c = "#3d0f2e") => box(S, w, 0.05, d, x, y + 0.025, z, c);
    const crown = (x: number, y: number, z: number) => {
      velvet(x, y, z, 0.9, 0.6);
      ell(S, "#4b1060", x, y + 0.1, z, 0.26, 0.07, 0.26, 0, 0, 0, 20); // cushion
      for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) ell(M, "#d4a548", x + ox * 0.2, y + 0.08, z + oz * 0.2, 0.02, 0.03, 0.02, 0, 0, 0, 8); // tassels
      const by = y + 0.17;
      ell(S, "#5a1470", x, by + 0.07, z, 0.14, 0.13, 0.14, 0, 0, 0, 20); // velvet cap, under the arches
      const band = new THREE.CylinderGeometry(0.155, 0.155, 0.07, 32, 1, true);
      M.push(tint(at(band, x, by + 0.04, z), GOLD));
      lathe(S, [[0.001, 0], [0.16, 0], [0.16, 0.025], [0.001, 0.025]], x, by - 0.01, z, "#f4f1ea", 32); // ermine
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2, ex = Math.cos(a) * 0.157, ez = Math.sin(a) * 0.157;
        gem(x + ex, by + 0.04, z + ez, 0.022, [RUBY, SAPPHIRE, EMERALD, DIAMOND][k % 4], a);
        if (k % 2 === 0) {
          // Arches rising to the monde, studded with pearls.
          const q: THREE.Vector3[] = [];
          for (let t = 0; t <= 6; t++) {
            const u = t / 6;
            q.push(V(x + ex * (1 - u * 0.95), by + 0.07 + Math.sin(u * Math.PI * 0.5) * 0.2, z + ez * (1 - u * 0.95)));
          }
          tube(M, q, 0.009, 0.009, GOLD, 6);
          for (const t of [1, 3, 5]) ell(S, PEARL, q[t].x, q[t].y + 0.012, q[t].z, 0.011, 0.011, 0.011, 0, 0, 0, 8);
        } else {
          // Fleurs-de-lis / crosses on the rim.
          cone(M, GOLD, V(x + ex, by + 0.07, z + ez), V(x + ex, by + 0.14, z + ez), 0.02, 4);
        }
      }
      ell(M, GOLD, x, by + 0.29, z, 0.035, 0.035, 0.035); // monde
      box(M, 0.012, 0.09, 0.012, x, by + 0.36, z, GOLD);
      box(M, 0.05, 0.012, 0.012, x, by + 0.37, z, GOLD);
      gem(x, by + 0.12, z + 0.16, 0.04, SAPPHIRE); // the great sapphire at the front
    };
    const tiara = (x: number, y: number, z: number) => {
      velvet(x, y, z, 0.9, 0.6, "#0f2a4d");
      lathe(S, [[0.001, 0], [0.1, 0], [0.12, 0.18], [0.09, 0.32], [0.001, 0.34]], x, y + 0.05, z, "#2a3e5c", 24); // stand
      const ty = y + 0.33;
      for (let k = 0; k <= 12; k++) {
        const a = Math.PI * 0.1 + (k / 12) * Math.PI * 0.8, r = 0.13;
        const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r * 0.9;
        const hgt = 0.04 + Math.sin((k / 12) * Math.PI) * 0.09;
        box(M, 0.008, hgt, 0.008, px, ty + hgt / 2, pz, "#e6e9ee");
        gem(px, ty + hgt + 0.012, pz, 0.014 + (k === 6 ? 0.02 : 0), k === 6 ? SAPPHIRE : DIAMOND, a);
        if (k < 12) ell(S, PEARL, px, ty + 0.01, pz, 0.01, 0.01, 0.01, 0, 0, 0, 8);
      }
    };
    const necklace = (x: number, y: number, z: number) => {
      velvet(x, y, z, 0.9, 0.6, "#1a1a1a");
      // A velvet bust form with the necklace draped round the neck.
      ell(S, "#141414", x, y + 0.25, z, 0.2, 0.18, 0.12);
      cyl(S, 0.06, 0.07, 0.22, x, y + 0.48, z, "#141414", 16);
      for (let k = 0; k <= 18; k++) {
        const a = Math.PI * 0.15 + (k / 18) * Math.PI * 0.7;
        const px = x + Math.cos(a) * 0.12, pz = z + Math.sin(a) * 0.1, py = y + 0.42 - Math.sin((k / 18) * Math.PI) * 0.08;
        gem(px, py, pz + 0.02, 0.012, k % 3 === 0 ? EMERALD : DIAMOND, a);
      }
      gem(x, y + 0.29, z + 0.13, 0.045, RUBY); // pendant
      for (const sd of [-1, 1]) gem(x + sd * 0.05, y + 0.34, z + 0.12, 0.018, EMERALD);
    };
    const regalia = (x: number, y: number, z: number) => {
      velvet(x, y, z, 1.1, 0.7, "#3d0f2e");
      // Sceptre lying on the velvet; the orb on a little stand; a tray of rings and earrings.
      const sc = new THREE.CylinderGeometry(0.012, 0.014, 0.75, 10);
      sc.rotateZ(Math.PI / 2);
      M.push(tint(at(sc, x - 0.08, y + 0.07, z - 0.12), GOLD));
      gem(x + 0.32, y + 0.07, z - 0.12, 0.035, DIAMOND);
      ell(M, GOLD, x - 0.45, y + 0.07, z - 0.12, 0.025, 0.025, 0.025);
      cyl(S, 0.05, 0.06, 0.05, x + 0.3, y + 0.075, z + 0.12, "#4b1060", 16);
      ell(M, GOLD, x + 0.3, y + 0.17, z + 0.12, 0.07, 0.07, 0.07);
      box(M, 0.14, 0.008, 0.008, x + 0.3, y + 0.17, z + 0.12, "#e6e9ee");
      box(M, 0.008, 0.06, 0.008, x + 0.3, y + 0.25, z + 0.12, GOLD);
      gem(x + 0.3, y + 0.17, z + 0.19, 0.016, EMERALD);
      box(S, 0.36, 0.03, 0.22, x - 0.15, y + 0.065, z + 0.15, "#14243e");
      for (let k = 0; k < 6; k++) {
        const rx = x - 0.29 + (k % 3) * 0.14, rz = z + 0.1 + Math.floor(k / 3) * 0.1;
        const ring = new THREE.TorusGeometry(0.022, 0.005, 6, 18);
        ring.rotateX(Math.PI / 2 - 0.5);
        M.push(tint(at(ring, rx, y + 0.1, rz), k % 2 ? GOLD : "#e6e9ee"));
        gem(rx, y + 0.125, rz - 0.005, 0.012, [RUBY, SAPPHIRE, DIAMOND, EMERALD, DIAMOND, RUBY][k], k);
      }
    };
    const tz0 = aw1 + 11.5, tz1 = aw1 + 5.5;
    for (const [x, z, fill] of [
      [cx - 6.5, tz0, crown],
      [cx + 6.5, tz0, tiara],
      [cx - 6.5, tz1, necklace],
      [cx + 6.5, tz1, regalia],
    ] as [number, number, (x: number, y: number, z: number) => void][]) {
      box(S, 1.3, 0.95, 0.9, x, FY + 0.475, z, "#20140c");
      box(M, 1.32, 0.04, 0.92, x, FY + 0.97, z, "#d4a548");
      fill(x, FY + 0.99, z);
      box(G, 1.24, 0.95, 0.84, x, FY + 1.46, z, "#ffffff");
      box(Gl, 1.0, 0.03, 0.12, x, FY + 1.92, z, "#ffffff"); // case light
    }
    panel(signDraw("ROYAL TREASURY", "crown jewels · tiaras · regalia of the old kingdoms", "#3d0f2e"), 1024, 256, 4.2, 1.05, cx - 6.5, FY + 2.75, tz0 - 0.05, 0, "#3d0f2e");
    panel(signDraw("ROYAL TREASURY", "the necklace of the Nizam · the coronation sceptre", "#3d0f2e"), 1024, 256, 4.2, 1.05, cx + 6.5, FY + 2.75, tz0 - 0.05, 0, "#3d0f2e");
    // "The Star of New Town": a brilliant-cut diamond turning under a spotlight in a glass bell.
    {
      const dzs = (tz0 + tz1) / 2 - 0.3;
      const ty = plinth(cx, dzs, 1.1, 1.1, 1.0, "#1a1a2a");
      box(M, 1.14, 0.04, 1.14, cx, ty + 0.02, dzs, "#d4a548");
      cyl(S, 0.32, 0.36, 0.08, cx, ty + 0.08, dzs, "#3d0f2e", 32);
      cyl(G, 0.48, 0.48, 1.1, cx, ty + 0.6, dzs, "#ffffff", 32);
      const prof: THREE.Vector2[] = [V2(0.001, -0.28), V2(0.3, 0), V2(0.3, 0.03), V2(0.18, 0.12), V2(0.001, 0.12)];
      const dg = new THREE.LatheGeometry(prof, 16);
      dg.computeVertexNormals();
      const dm = new THREE.Mesh(
        dg.toNonIndexed(),
        new THREE.MeshPhysicalMaterial({ color: "#f4fbff", roughness: 0.02, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0, iridescence: 1, iridescenceIOR: 1.8, emissive: "#9fd8ff", emissiveIntensity: 0.25, flatShading: true }),
      );
      dm.geometry.computeVertexNormals();
      dm.position.set(cx, ty + 0.62, dzs);
      dm.scale.setScalar(0.55);
      this.group.add(dm);
      this.diamond = dm;
      // Spotlight from the ceiling: a soft beam.
      this.sparkle = new THREE.MeshBasicMaterial({ color: "#fff6dc", transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.65, H - ty - 1.2, 24, 1, true), this.sparkle);
      beam.position.set(cx, (H - 0.4 + ty + 0.6) / 2, dzs);
      this.group.add(beam);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        cyl(M, 0.03, 0.03, 0.9, cx + Math.cos(a) * 1.25, FY + 0.45, dzs + Math.sin(a) * 1.25, "#d4a548", 10);
      }
      for (let k = 0; k < 8; k++) {
        const a0 = (k / 8) * Math.PI * 2, a1 = ((k + 1) / 8) * Math.PI * 2;
        const q: THREE.Vector3[] = [];
        for (let t = 0; t <= 4; t++) {
          const a = a0 + ((a1 - a0) * t) / 4;
          q.push(V(cx + Math.cos(a) * 1.25, FY + 0.84 - Math.sin((t / 4) * Math.PI) * 0.12, dzs + Math.sin(a) * 1.25));
        }
        tube(S, q, 0.018, 0.018, "#3d0f2e", 6);
      }
      panel(signDraw("The Star of New Town", "D-flawless · 105.6 carats · cut 1852", "#1a1a2a"), 512, 128, 1.05, 0.26, cx, FY + 0.55, dzs + 0.57, 0, "#1a1a2a");
    }

    /* --------------------------------------------------- Dinosaur Hall */
    const ptop = plinth(cx, dz, 6.4, 15.5, 0.75, "#3a3631");
    box(S, 6.2, 0.04, 15.3, cx, ptop + 0.02, dz, "#b8a383"); // sand
    for (let k = 0; k < 30; k++) ell(S, ["#a8977a", "#9a8a70", "#c2b296"][k % 3], cx + (rnd() - 0.5) * 5.6, ptop + 0.04, dz + (rnd() - 0.5) * 14.6, 0.12 + rnd() * 0.2, 0.05, 0.1 + rnd() * 0.2);
    const rex = theropod(1);
    for (const g of rex.bone) g.translate(cx, ptop, dz + 0.5);
    for (const g of rex.steel) g.translate(cx, ptop, dz + 0.5);
    Bn.push(...rex.bone);
    M.push(...rex.steel);
    // Rope stanchions round the platform.
    const posts: [number, number][] = [];
    for (let z = dz - 8.4; z <= dz + 8.4; z += 2.8) posts.push([cx - 3.9, z], [cx + 3.9, z]);
    for (const [x, z] of posts) {
      cyl(M, 0.035, 0.035, 0.95, x, FY + 0.475, z, "#d4a548", 12);
      cyl(M, 0.16, 0.18, 0.05, x, FY + 0.03, z, "#d4a548", 16);
      ell(M, "#d4a548", x, FY + 0.97, z, 0.06, 0.06, 0.06);
    }
    for (const x of [cx - 3.9, cx + 3.9])
      for (let z = dz - 8.4; z < dz + 8.4 - 0.1; z += 2.8) {
        const q: THREE.Vector3[] = [];
        for (let k = 0; k <= 6; k++) q.push(V(x, FY + 0.9 - Math.sin((k / 6) * Math.PI) * 0.18, z + (k / 6) * 2.8));
        tube(S, q, 0.022, 0.022, "#8e1c22", 6);
      }
    panel(signDraw("Tyrannosaurus rex", "'tyrant lizard king' · 12.3 m · 8.4 t · Hell Creek, Montana", "#3b2a1c"), 1024, 256, 2.6, 0.65, cx, FY + 0.75, dz + 8.75, 0, "#3b2a1c");
    box(S, 2.7, 0.9, 0.1, cx, FY + 0.65, dz + 8.68, "#2b2e33");
    // Velociraptor on its own plinth, and a Triceratops skull.
    const vx = cx + 7.2, vz = dz - 9.5;
    const vt = plinth(vx, vz, 1.6, 2.6, 0.9, "#3a3631");
    const vr = theropod(0.2, true);
    for (const g of [...vr.bone, ...vr.steel]) g.translate(vx, vt, vz);
    Bn.push(...vr.bone);
    M.push(...vr.steel);
    panel(signDraw("Velociraptor", "swift seizer · 2 m · Mongolia", "#3b2a1c"), 512, 128, 1.4, 0.35, vx, FY + 0.6, vz + 1.33, 0, "#3b2a1c");
    const tx = cx - 7.2, tz = dz - 9.5;
    const tt = plinth(tx, tz, 2.6, 2.6, 0.9, "#3a3631");
    const tri: Part[] = [];
    triceratopsSkull(tri);
    for (const g of tri) {
      g.rotateY(0.5);
      g.translate(tx, tt, tz);
    }
    Bn.push(...tri);
    panel(signDraw("Triceratops", "three-horned face · skull 2.1 m", "#3b2a1c"), 512, 128, 1.4, 0.35, tx, FY + 0.6, tz + 1.33, 0, "#3b2a1c");
    // Fossil slabs on the walls.
    const slabs: [number, number, "ammonite" | "fish" | "fern"][] = [
      [xi1 - 0.2, dz + 6, "ammonite"],
      [xi1 - 0.2, dz - 2, "fish"],
      [xi1 - 0.2, dz - 10, "fern"],
      [xi0 + 0.2, dz + 6, "fish"],
      [xi0 + 0.2, dz - 4, "ammonite"],
    ];
    for (const [x, z, k] of slabs) {
      const sd = x < cx ? 1 : -1;
      box(S, 0.2, 2.6, 2.6, x, FY + 2.9, z, "#8f7c5c");
      panel(fossilDraw(k), 512, 512, 2.3, 2.3, x + sd * 0.11, FY + 2.9, z, (sd * Math.PI) / 2, "#b9a47e");
    }

    // Stegosaurus (west side) and Ankylosaurus (east side), each on its own platform.
    for (const [kind, x, label, sub] of [
      ["stego", cx - 7.6, "Stegosaurus", "roof lizard · 9 m · 17 plates · Morrison Formation, Colorado"],
      ["anky", cx + 7.6, "Ankylosaurus", "fused lizard · 8 m · armoured back, club tail · Montana"],
    ] as ["stego" | "anky", number, string, string][]) {
      const z = dz + 2.7;
      const yb = plinth(x, z, 2.7, 8.2, 0.55, "#3a3631");
      box(S, 2.6, 0.03, 8.1, x, yb + 0.015, z, "#b8a383");
      const q = quadruped(kind, kind === "stego" ? 0.88 : 0.82);
      for (const g of [...q.bone, ...q.steel]) g.translate(x, yb, z);
      Bn.push(...q.bone);
      M.push(...q.steel);
      panel(signDraw(label, sub, "#3b2a1c"), 1024, 256, 2.2, 0.55, x, FY + 0.32, z + 4.18, 0, "#3b2a1c");
    }
    // A nest of fossil eggs, half buried in sand, by the Velociraptor.
    {
      const nx = cx + 7.2, nz = dz - 5.3;
      const ny = plinth(nx, nz, 1.8, 1.8, 0.5, "#3a3631");
      cyl(S, 0.75, 0.8, 0.12, nx, ny + 0.06, nz, "#b8a383", 24);
      lathe(S, [[0.55, 0], [0.75, 0.02], [0.78, 0.14], [0.6, 0.12], [0.5, 0.05]], nx, ny + 0.08, nz, "#a8977a", 32);
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2, r = k === 8 ? 0 : 0.36;
        const eg = new THREE.SphereGeometry(0.12, 14, 10);
        eg.scale(0.85, 1.3, 0.85);
        eg.rotateZ(Math.cos(a) * 0.35);
        eg.rotateX(Math.sin(a) * 0.35);
        S.push(tint(at(eg, nx + Math.cos(a) * r, ny + 0.24, nz + Math.sin(a) * r), k % 2 ? "#cdbb98" : "#bda886"));
      }
      panel(signDraw("Dinosaur eggs", "Maiasaura nest · 'good mother lizard' · 76 Ma", "#3b2a1c"), 512, 128, 1.4, 0.35, nx, FY + 0.35, nz + 0.93, 0, "#3b2a1c");
    }
    // Two Pteranodons flying overhead, hung from the dome on fine cables.
    {
      const memb = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false });
      const boneMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
      for (const [x, y, z, ry, sc, ph] of [
        [cx - 4.5, 11.2, dz + 4.5, 0.5, 1.0, 0],
        [cx + 5.0, 9.6, dz - 4.0, -2.4, 0.85, 1.7],
      ] as [number, number, number, number, number, number][]) {
        const ptr = pteranodon(sc);
        const grp = new THREE.Group();
        grp.add(new THREE.Mesh(mergeParts(ptr.bone), boneMat));
        grp.add(new THREE.Mesh(mergeParts(ptr.skin), memb));
        grp.position.set(x, y, z);
        grp.rotation.set(0, ry, 0.12);
        this.group.add(grp);
        this.flyers.push({ g: grp, ph, y });
        for (const sd of [-1, 1]) D.push(tint(rod(V(x + sd * 2.2 * Math.cos(ry), y - 0.1, z - sd * 2.2 * Math.sin(ry)), V(x + sd * 2.2 * Math.cos(ry), H - 0.4, z - sd * 2.2 * Math.sin(ry)), 0.006, 0.006, 4), "#9aa0a6"));
      }
    }

    /* ------------------------------------------------- Earth & Stones */
    const ez = (zi0 + GZ - 4) / 2;
    // Iron meteorite: a pitted, metallic lump.
    {
      const x = cx - 4.2, z = ez + 2;
      const y = plinth(x, z, 1.6, 1.6, 0.8, "#2f2f30");
      const g = new THREE.IcosahedronGeometry(0.62, 4);
      const pos = g.getAttribute("position");
      for (let i = 0; i < pos.count; i++) {
        const v = V(pos.getX(i), pos.getY(i), pos.getZ(i));
        const n = 1 + 0.16 * Math.sin(v.x * 7.1 + v.y * 3.3) * Math.cos(v.z * 6.2 - v.y * 2.1) - 0.07 * Math.abs(Math.sin(v.x * 17 + v.z * 13));
        v.multiplyScalar(n);
        pos.setXYZ(i, v.x * 1.25, v.y * 0.85, v.z);
      }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: "#4a4540", roughness: 0.45, metalness: 0.75 }));
      m.position.set(x, y + 0.5, z);
      m.castShadow = true;
      this.group.add(m);
      panel(signDraw("Iron meteorite", "fell 1927 · 4.5 billion years old", "#2f2f30"), 512, 128, 1.4, 0.35, x, FY + 0.5, z + 0.82, 0, "#2f2f30");
    }
    // Giant amethyst geode: a split rock shell lined with purple crystals.
    {
      const x = cx + 4.2, z = ez + 2;
      const y = plinth(x, z, 1.8, 1.4, 0.6, "#2f2f30");
      const shell = new THREE.SphereGeometry(1.0, 32, 20, Math.PI / 2, Math.PI, 0, Math.PI);
      shell.scale(0.85, 1.25, 0.7);
      S.push(tint(at(shell, x, y + 1.2, z), "#6d655c"));
      const back = new THREE.SphereGeometry(0.96, 28, 18, Math.PI / 2, Math.PI, 0, Math.PI);
      back.scale(0.82, 1.2, 0.66);
      back.rotateY(Math.PI);
      const crystals: Part[] = [];
      for (let k = 0; k < 140; k++) {
        const u = rnd() * Math.PI, v = rnd() * Math.PI;
        const px = Math.cos(u) * Math.sin(v) * 0.75, py = Math.cos(v) * 1.1, pz = -Math.abs(Math.sin(u) * Math.sin(v)) * 0.58;
        const a = V(x + px, y + 1.2 + py, z + pz);
        const b = a.clone().lerp(V(x, y + 1.2, z + 0.1), 0.18 + rnd() * 0.12);
        cone(crystals, rnd() > 0.3 ? "#7b3fa8" : "#b07ad8", a, b, 0.05 + rnd() * 0.04, 6);
      }
      const cm = new THREE.Mesh(mergeParts(crystals), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.1, emissive: "#3a1555", emissiveIntensity: 0.25 }));
      this.group.add(cm);
      panel(signDraw("Amethyst geode", "Artigas, Uruguay · 2.4 m · 1.1 t", "#2f2f30"), 512, 128, 1.4, 0.35, x, FY + 0.38, z + 0.72, 0, "#2f2f30");
    }
    // Basalt columns and a quartz cluster at the back, boulders between.
    {
      const x = cx - 6.8, z = zi0 + 3.5;
      for (let k = 0; k < 9; k++) {
        const r = 0.32, hh = 1.0 + rnd() * 1.6;
        const px = x + ((k % 3) - 1) * 0.6 + (Math.floor(k / 3) % 2) * 0.3, pz = z + (Math.floor(k / 3) - 1) * 0.55;
        cyl(S, r, r, hh, px, FY + hh / 2, pz, k % 2 ? "#3a3a3c" : "#444446", 6);
      }
      const qx = cx + 6.8, qz = zi0 + 3.5;
      const qy = plinth(qx, qz, 1.6, 1.6, 0.7, "#2f2f30");
      const qm: Part[] = [];
      for (let k = 0; k < 26; k++) {
        const a = V(qx + (rnd() - 0.5) * 0.7, qy, qz + (rnd() - 0.5) * 0.7);
        const dir = V((rnd() - 0.5) * 0.9, 1, (rnd() - 0.5) * 0.9).normalize();
        const len = 0.4 + rnd() * 0.9;
        const r = 0.06 + rnd() * 0.07;
        const mid = a.clone().addScaledVector(dir, len * 0.8);
        qm.push(tint(rod(a, mid, r, r, 6), "#f0f4f8"));
        cone(qm, "#ffffff", mid, a.clone().addScaledVector(dir, len), r, 6);
      }
      const qmesh = new THREE.Mesh(mergeParts(qm), new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.8 }));
      this.group.add(qmesh);
      for (let k = 0; k < 5; k++) {
        const g = new THREE.DodecahedronGeometry(0.35 + rnd() * 0.35, 1);
        g.scale(1.3, 0.8, 1);
        S.push(tint(at(g, cx + (rnd() - 0.5) * 6, FY + 0.3, zi0 + 6 + rnd() * 3), ["#8a8178", "#a39a8f", "#6e6b66", "#b39f8a"][k % 4]));
      }
    }
    // Gem cases along the walls.
    for (const [x, z] of [
      [xi0 + 1.2, ez - 2],
      [xi0 + 1.2, ez + 4],
      [xi1 - 1.2, ez - 2],
      [xi1 - 1.2, ez + 4],
    ] as [number, number][]) {
      box(S, 0.9, 0.95, 1.6, x, FY + 0.475, z, "#2b2e33");
      box(S, 0.86, 0.03, 1.56, x, FY + 0.965, z, "#1a1a2a");
      const gemCols = ["#d61f3a", "#1f6ed6", "#1fbf6a", "#f2c230", "#a33fd6", "#f5f5f5"];
      for (let k = 0; k < 6; k++) {
        const g = new THREE.OctahedronGeometry(0.07 + (k % 2) * 0.03, 0);
        g.scale(1, 1.3, 1);
        M.push(tint(at(g, x - 0.2 + (k % 2) * 0.4, FY + 1.06, z - 0.55 + Math.floor(k / 2) * 0.55), gemCols[k]));
      }
      box(G, 0.86, 0.6, 1.56, x, FY + 1.28, z, "#ffffff");
    }

    /* ------------------------------------------------------- build */
    const mk = (parts: Part[], mat: THREE.Material, solid: boolean, shadow = true) => {
      if (!parts.length) return;
      const m = new THREE.Mesh(mergeParts(parts), mat);
      m.castShadow = shadow;
      m.receiveShadow = true;
      this.group.add(m);
      if (solid) this.meshes.push(m);
    };
    mk(S, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65 }), true);
    const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.85 });
    mk(M, metal, true);
    mk(D, metal, false, false);
    mk(Bn, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), false);
    mk(G, new THREE.MeshPhysicalMaterial({ color: "#e6f3f7", roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false }), true, false);
    mk(Gl, this.glow, false, false);
    mk(J, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.04, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 0.6, emissive: "#ffffff", emissiveIntensity: 0.06, flatShading: true }), false, false);
    for (const p of planes) {
      const t = canvasTexture(p.tw, p.th, p.draw);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.h), new THREE.MeshStandardMaterial({ map: t, color: t ? "#ffffff" : p.fb, roughness: 0.6 }));
      m.position.set(p.x, p.y, p.z);
      m.rotation.y = p.ry;
      this.group.add(m);
    }

    /* ------------------------------------------------------- people */
    const skins = ["#e0b08a", "#c98e66", "#f0c8a8", "#a8704c", "#d9a77e"];
    const tops = ["#2f5e7a", "#c8102e", "#e9e6df", "#3e7a35", "#f2c230", "#5b3f8c"];
    const person = (x: number, z: number, ry: number, state: AvatarState, i: number, path?: [number, number][]) => {
      const a = new Avatar({ look: { outfit: "bomber", glasses: i % 3 === 0, beardOn: i % 4 === 1, skin: skins[i % skins.length], jacket: tops[i % tops.length], tee: tops[(i + 2) % tops.length], jeans: i % 2 ? "#2a3140" : "#5a4636", hairStyle: i % 2 ? "curly" : "quiff" } });
      a.root.position.set(x, FY, z);
      a.root.rotation.y = ry;
      a.update(0.016, state, 0, 0);
      this.group.add(a.root);
      this.visitors.push({ a, state, path, s: i * 5 });
    };
    person(cx + 3.0, dz + 9.6, Math.PI, "idle", 0); // looking up at the rex
    person(cx + 1.6, dz + 9.9, Math.PI + 0.3, "phone", 1); // taking a photo
    person(cx - 6.5, aw0 - 4.4, Math.PI, "pockets", 2);
    person(cx + 1.8, sz + 1.6, Math.PI, "idle", 3);
    person(cx + 4.2, ez + 3.6, Math.PI, "idle", 4);
    person(dkx, dkz - 0.9, 0, "type", 5); // at the desk
    // A guard walking the nave.
    person(cx - 4.6, zi1 - 6, Math.PI, "walk", 6, [
      [cx - 4.6, zi1 - 6],
      [cx - 4.6, GZ],
    ]);
  }

  /** Interior materials that get the warm gallery lighting at night. */
  private lit: THREE.MeshStandardMaterial[] | null = null;
  private litNight = -1;

  update(dt: number, night: number) {
    // Night: the galleries are lit from inside (a warm lift on every interior
    // surface, strongest on the floor and walls), so the museum glows when the
    // city is dark. Recomputed only when the night level changes.
    if (!this.lit) {
      const set = new Set<THREE.MeshStandardMaterial>();
      this.group.traverse((o) => {
        const mm = (o as THREE.Mesh).material;
        for (const m of (Array.isArray(mm) ? mm : mm ? [mm] : []) as THREE.MeshStandardMaterial[]) if (m.isMeshStandardMaterial && m.emissive && m.emissive.getHex() === 0) set.add(m);
      });
      this.lit = [...set];
      for (const m of this.lit) {
        m.emissive.set("#ffdcae");
        if (m.map) m.emissiveMap = m.map;
        m.needsUpdate = true;
      }
    }
    if (Math.abs(night - this.litNight) > 0.02) {
      this.litNight = night;
      for (const m of this.lit) m.emissiveIntensity = night * (m.metalness > 0.5 ? 0.1 : 0.28);
    }
    this.tt += dt;
    if (this.diamond) this.diamond.rotation.y += dt * 0.6;
    if (this.sparkle) this.sparkle.opacity = 0.1 + 0.04 * Math.sin(this.tt * 2.3) + night * 0.06;
    for (const f of this.flyers) {
      f.g.position.y = f.y + Math.sin(this.tt * 0.5 + f.ph) * 0.08;
      f.g.rotation.z = 0.12 + Math.sin(this.tt * 0.35 + f.ph) * 0.05;
    }
    this.oculus.color.setRGB(1, 0.95, 0.82).multiplyScalar(1.1 - night * 0.45);
    this.glow.color.setRGB(1, 0.96, 0.86).multiplyScalar(0.8 + night * 0.6);
    for (const v of this.visitors) {
      if (!v.path) {
        v.a.update(dt, v.state, 0, 0);
        continue;
      }
      const [[x0, z0], [x1, z1]] = v.path;
      const L = Math.hypot(x1 - x0, z1 - z0);
      v.s = (v.s + dt * 1.0) % (2 * L);
      const back = v.s > L;
      const f = back ? 2 - v.s / L : v.s / L;
      v.a.root.position.set(x0 + (x1 - x0) * f, v.a.root.position.y, z0 + (z1 - z0) * f);
      const want = Math.atan2((x1 - x0) * (back ? -1 : 1), (z1 - z0) * (back ? -1 : 1));
      let d = want - v.a.root.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      v.a.root.rotation.y += THREE.MathUtils.clamp(d, -dt * 3, dt * 3);
      v.a.update(dt, "walk", 1.0, 0);
    }
  }
}
