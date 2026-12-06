/**
 * A track-day coupé: a smooth extruded body with wheel arches, a carbon bonnet
 * stripe and roof, tinted glass you can see the driver through, bronze
 * five-spoke wheels with red callipers, LED light bars and a tall swan-neck
 * rear wing. Front towards +z, wheels on the ground at y = 0. Generic design
 * (no maker's badges or names).
 */
import * as THREE from "three";
import { at, tint, type Part } from "./parts";
import { mergeParts } from "./vehicles";

export interface SupercarParts {
  group: THREE.Group;
  body: THREE.Mesh;
  wheels: THREE.Object3D[];
  front: THREE.Object3D[];
}

const LEN = 4.55;

function profileBody() {
  const s = new THREE.Shape();
  // Side profile in (z, y): start at the rear bottom and go round clockwise over the top.
  s.moveTo(-2.22, 0.26);
  s.lineTo(-2.3, 0.5);
  s.quadraticCurveTo(-2.32, 0.8, -2.18, 0.9);
  s.lineTo(-1.6, 0.96);
  s.quadraticCurveTo(-1.2, 0.97, -1.05, 0.97);
  s.lineTo(0.55, 0.93);
  s.quadraticCurveTo(1.3, 0.86, 1.85, 0.72);
  s.quadraticCurveTo(2.28, 0.62, 2.3, 0.44);
  s.lineTo(2.26, 0.28);
  s.lineTo(1.8, 0.24);
  s.absarc(1.38, 0.26, 0.42, 0, Math.PI, false);
  s.lineTo(-0.88, 0.24);
  s.absarc(-1.32, 0.26, 0.44, 0, Math.PI, false);
  s.lineTo(-2.22, 0.26);
  return s;
}

function profileCabin() {
  const s = new THREE.Shape();
  s.moveTo(-1.25, 0.94);
  s.quadraticCurveTo(-0.75, 1.2, -0.35, 1.27);
  s.quadraticCurveTo(0.0, 1.3, 0.18, 1.26);
  s.quadraticCurveTo(0.45, 1.12, 0.72, 0.93);
  s.lineTo(-1.25, 0.94);
  return s;
}

/** Extrude a side profile across the car (width w), centred on x = 0. */
function extrude(shape: THREE.Shape, w: number, bevel: number) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: w - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.7, bevelSegments: 4, curveSegments: 18 });
  g.rotateY(-Math.PI / 2); // profile x → +z (forwards), extrusion → -x
  g.translate(w / 2 - bevel, 0, 0);
  g.computeVertexNormals();
  return g;
}

function wheel(rim: string): THREE.Group {
  const g = new THREE.Group();
  const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.345, 0.345, 0.28, 28).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#141416", roughness: 0.85 }));
  const rimMat = new THREE.MeshStandardMaterial({ color: rim, roughness: 0.3, metalness: 0.85 });
  const parts: Part[] = [tint(new THREE.CylinderGeometry(0.255, 0.255, 0.285, 24).rotateZ(Math.PI / 2), "#2a2420")];
  for (let k = 0; k < 5; k++) {
    const sp = new THREE.BoxGeometry(0.03, 0.22, 0.06);
    sp.translate(0, 0.12, 0);
    sp.rotateX((k * Math.PI * 2) / 5);
    parts.push(tint(at(sp, 0.145, 0, 0), "#ffffff"));
  }
  parts.push(tint(at(new THREE.TorusGeometry(0.245, 0.022, 6, 28).rotateY(Math.PI / 2), 0.14, 0, 0), "#ffffff"));
  parts.push(tint(at(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 10).rotateZ(Math.PI / 2), 0.15, 0, 0), "#ffffff"));
  const rimMesh = new THREE.Mesh(mergeParts(parts), new THREE.MeshStandardMaterial({ vertexColors: true, color: rim, roughness: 0.3, metalness: 0.85 }));
  void rimMat;
  tyre.castShadow = true;
  g.add(tyre, rimMesh);
  return g;
}

export function supercar(paint = "#b9bcc0", rim = "#b08a52", stripe = "#141518", opts: { wing?: boolean } = {}): SupercarParts {
  const wing = opts.wing ?? true;
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: paint, roughness: 0.28, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.08 });
  const body = new THREE.Mesh(extrude(profileBody(), 1.96, 0.16), bodyMat);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);
  // Tinted glasshouse (you can see the driver), with a carbon roof.
  const glass = new THREE.Mesh(extrude(profileCabin(), 1.56, 0.1), new THREE.MeshPhysicalMaterial({ color: "#1b2530", roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.5, depthWrite: false }));
  glass.renderOrder = 2;
  group.add(glass);
  const T: Part[] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: string, rx = 0, ry = 0, rz = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.rotateX(rx);
    g.rotateY(ry);
    g.rotateZ(rz);
    T.push(tint(at(g, x, y, z), c));
  };
  box(1.2, 0.025, 0.85, 0, 1.3, -0.12, stripe, 0.04); // roof
  box(0.9, 0.025, 1.4, 0, 0.92, 1.2, stripe, 0.12); // bonnet stripe
  box(0.62, 0.03, 0.35, 0, 0.97, 0.62, "#0c0d0f", 0.05); // bonnet vents
  // Front: splitter, intakes, LED light bars; rear: diffuser, light bar, exhausts.
  box(1.9, 0.05, 0.35, 0, 0.2, 2.18, stripe);
  box(1.2, 0.18, 0.05, 0, 0.36, 2.29, "#0b0c0e");
  for (const s of [-1, 1]) {
    box(0.32, 0.16, 0.05, s * 0.72, 0.36, 2.25, "#0b0c0e");
    box(0.4, 0.04, 0.05, s * 0.62, 0.62, 2.22, "#0b0c0e", 0, 0, s * -0.12);
    box(0.22, 0.24, 0.5, s * 0.97, 0.62, -0.78, "#0b0c0e"); // side intakes
    box(0.05, 0.05, 2.6, s * 0.99, 0.3, 0.05, stripe); // side skirts
    box(0.16, 0.1, 0.22, s * 0.99, 1.02, 0.5, stripe); // mirrors
    box(0.04, 0.2, 0.05, s * 0.9, 0.97, 0.52, stripe);
  }
  box(1.7, 0.16, 0.3, 0, 0.32, -2.22, "#0b0c0e");
  for (let k = -2; k <= 2; k++) box(0.03, 0.14, 0.32, k * 0.28, 0.28, -2.28, "#0b0c0e");
  // Swan-neck wing.
  if (wing) {
    for (const s of [-1, 1]) box(0.05, 0.44, 0.16, s * 0.42, 1.16, -1.98, stripe, -0.25);
    box(1.95, 0.05, 0.34, 0, 1.4, -2.1, stripe, -0.08);
    for (const s of [-1, 1]) box(0.03, 0.22, 0.42, s * 0.98, 1.38, -2.12, stripe);
  } else box(1.7, 0.04, 0.22, 0, 1.06, -2.12, stripe, 0.12); // ducktail lip
  const trim = new THREE.Mesh(mergeParts(T), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 }));
  trim.castShadow = true;
  group.add(trim);
  const L: Part[] = [];
  const lbox = (w: number, h: number, d: number, x: number, y: number, z: number, c: string) => L.push(tint(at(new THREE.BoxGeometry(w, h, d), x, y, z), c));
  for (const s of [-1, 1]) lbox(0.36, 0.05, 0.04, s * 0.62, 0.66, 2.21, "#f4fbff");
  lbox(1.7, 0.04, 0.04, 0, 0.83, -2.3, "#ff1d25");
  for (const s of [-1, 1]) lbox(0.08, 0.08, 0.04, s * 0.85, 0.48, 2.27, "#ffb347");
  const lights = new THREE.Mesh(mergeParts(L), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  group.add(lights);
  const ex = new THREE.Mesh(
    mergeParts([-0.12, 0.12].map((x) => tint(at(new THREE.CylinderGeometry(0.055, 0.055, 0.14, 12).rotateX(Math.PI / 2), x, 0.3, -2.34), "#9a9ea3"))),
    new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.9, roughness: 0.3 })
  );
  group.add(ex);
  // Wheels (+ callipers on the front).
  const wheels: THREE.Object3D[] = [];
  const front: THREE.Object3D[] = [];
  for (const [x, z] of [[-0.86, 1.38], [0.86, 1.38], [-0.86, -1.32], [0.86, -1.32]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.345, z);
    const w = wheel(rim);
    if (x < 0) w.rotation.y = Math.PI;
    const cal = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.2), new THREE.MeshStandardMaterial({ color: "#c81e1e", roughness: 0.4 }));
    cal.position.set((x < 0 ? 1 : -1) * 0.02, 0.12, -0.08);
    pivot.add(w, cal);
    group.add(pivot);
    wheels.push(w);
    if (z > 0) front.push(pivot);
  }
  void LEN;
  return { group, body, wheels, front };
}
