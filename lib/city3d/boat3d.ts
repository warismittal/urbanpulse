/**
 * The speedboat you drive: a lofted deep-V hull (white topsides, a navy boot stripe, dark
 * antifouling below the waterline, a chrome rub rail), a teak-planked cockpit with bucket seats
 * and a rear bench, a helm console with wheel and gauges, a curved windscreen in a chrome frame,
 * stainless bow rails and cleats, fenders, navigation lights, a stern light pole, a swim ladder
 * and a twin-stripe outboard whose propeller spins. Bow towards +z; the keel sits just under y = 0
 * (the waterline is about y = 0.05).
 */
import * as THREE from "three";
import { at, tint } from "./parts";
import { mergeParts } from "./vehicles";

const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: THREE.ColorRepresentation) => tint(at(new THREE.BoxGeometry(w, h, d), x, y, z), c);
const cyl = (r1: number, r2: number, h: number, seg: number, x: number, y: number, z: number, c: THREE.ColorRepresentation, rx = 0, rz = 0) => {
  const g = new THREE.CylinderGeometry(r1, r2, h, seg);
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  return tint(at(g, x, y, z), c);
};
/** A tube along a list of points (for rails). */
const tube = (pts: [number, number, number][], r: number, c: THREE.ColorRepresentation) =>
  tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), pts.length * 6, r, 6, false), c);

/** Half-beam, keel depth and sheer height along the hull (z from stern -2.7 to bow 2.75). */
function section(z: number) {
  const L0 = -2.7, L1 = 2.75;
  const u = (z - L0) / (L1 - L0); // 0 stern → 1 bow
  const fine = Math.max(0, (u - 0.55) / 0.45);
  const half = 1.18 * (1 - Math.pow(fine, 1.7)) + 0.02;
  const keel = -0.28 + 0.36 * Math.pow(fine, 2.2); // the forefoot rises to the stem
  const sheer = 0.82 + 0.22 * Math.pow(u, 2.4); // the deck line sweeps up to the bow
  return { half, keel, sheer };
}

export function buildSpeedboat() {
  const g = new THREE.Group();
  g.name = "speedboat";
  /* Hull: lofted sections, keel → chine → gunwale. */
  const P: number[] = [], C: number[] = [];
  const white = new THREE.Color("#f5f4f0"), navy = new THREE.Color("#1d3f73"), bottom = new THREE.Color("#2a2f3a"), stripe = new THREE.Color("#c8312b");
  const colAt = (y: number, sheer: number) => (y < 0.06 ? bottom : y < 0.2 ? navy : sheer - y < 0.12 && sheer - y > 0.06 ? stripe : white);
  const N = 28;
  const ring = (z: number) => {
    const { half, keel, sheer } = section(z);
    // Port to starboard: gunwale, chine, keel, chine, gunwale (deep V with a soft chine).
    const pts: [number, number][] = [];
    const M = 6;
    for (let k = 0; k <= M; k++) {
      const t = k / M; // 0 keel → 1 gunwale
      // Flared topsides: the chine sits well in, the sides lean out to the gunwale.
      const x = half * (t < 0.55 ? (t / 0.55) * 0.8 : 0.8 + Math.sin(((t - 0.55) / 0.45) * Math.PI * 0.5) * 0.2);
      const y = t < 0.55 ? keel + (0.2 - keel) * Math.pow(t / 0.55, 1.15) * 0.75 : keel + (0.2 - keel) * 0.75 + (sheer - (keel + (0.2 - keel) * 0.75)) * ((t - 0.55) / 0.45);
      pts.push([x, y]);
    }
    return { z, pts, sheer };
  };
  const rings = Array.from({ length: N + 1 }, (_, i) => ring(-2.7 + (i / N) * 5.45));
  const push = (a: number[], b: number[], c: number[], col: THREE.Color) => {
    P.push(...a, ...b, ...c);
    for (let k = 0; k < 3; k++) C.push(col.r, col.g, col.b);
  };
  for (let i = 0; i < N; i++) {
    const A = rings[i], B = rings[i + 1];
    for (let k = 0; k < A.pts.length - 1; k++)
      for (const s of [-1, 1]) {
        const a = [s * A.pts[k][0], A.pts[k][1], A.z], b = [s * A.pts[k + 1][0], A.pts[k + 1][1], A.z];
        const c = [s * B.pts[k + 1][0], B.pts[k + 1][1], B.z], d = [s * B.pts[k][0], B.pts[k][1], B.z];
        const col = colAt((a[1] + c[1]) / 2, (A.sheer + B.sheer) / 2);
        if (s > 0) {
          push(a, c, b, col);
          push(a, d, c, col);
        } else {
          push(a, b, c, col);
          push(a, c, d, col);
        }
      }
  }
  // Transom.
  {
    const A = rings[0];
    for (let k = 0; k < A.pts.length - 1; k++)
      for (const s of [-1, 1]) {
        const a = [0, A.pts[0][1], A.z], b = [s * A.pts[k][0], A.pts[k][1], A.z], c = [s * A.pts[k + 1][0], A.pts[k + 1][1], A.z];
        push(a, s > 0 ? b : c, s > 0 ? c : b, colAt((b[1] + c[1]) / 2, A.sheer));
      }
    const top = A.pts[A.pts.length - 1];
    for (const s of [-1, 1]) push([0, A.pts[0][1], A.z], s > 0 ? [s * top[0], top[1], A.z] : [0, top[1], A.z], s > 0 ? [0, top[1], A.z] : [s * top[0], top[1], A.z], white);
  }
  const hull = new THREE.BufferGeometry();
  hull.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  hull.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
  hull.computeVertexNormals();

  /* Decks, cockpit and fittings (vertex-coloured, one mesh). */
  const parts: THREE.BufferGeometry[] = [hull];
  const deckY = (z: number) => section(z).sheer;
  // Foredeck: a gently cambered white deck from the windscreen to the bow.
  for (let i = 0; i < 10; i++) {
    const z0 = 0.75 + i * 0.2, z1 = z0 + 0.2, h0 = section(z0).half - 0.04, h1 = section(z1).half - 0.04;
    const geo = new THREE.BufferGeometry();
    const y0 = deckY(z0), y1 = deckY(z1);
    geo.setAttribute("position", new THREE.Float32BufferAttribute([-h0, y0, z0, h0, y0, z0, h1, y1, z1, -h0, y0, z0, h1, y1, z1, -h1, y1, z1, 0, y0 + 0.04, z0, 0, y1 + 0.04, z1, 0, y0 + 0.04, z0], 3));
    geo.computeVertexNormals();
    parts.push(tint(geo, "#f2f0ea"));
  }
  // Cockpit sole: teak planks with dark caulking.
  for (let k = 0; k < 11; k++) parts.push(box(0.16, 0.03, 3.1, -0.9 + k * 0.18, 0.34, -1.0, k % 2 ? "#a8774a" : "#b98a5a"));
  for (let k = 0; k < 12; k++) parts.push(box(0.012, 0.032, 3.1, -0.99 + k * 0.18, 0.345, -1.0, "#2a1f17"));
  // Side decks / coamings round the cockpit.
  for (const s of [-1, 1]) {
    parts.push(box(0.2, 0.06, 3.3, s * 1.06, 0.86, -1.0, "#f2f0ea"));
    parts.push(box(0.04, 0.5, 3.3, s * 0.97, 0.6, -1.0, "#e9e6de")); // inner side
    parts.push(box(0.04, 0.12, 3.0, s * 0.95, 0.74, -1.0, "#ccc7bb")); // padded bolster
  }
  parts.push(box(2.0, 0.06, 0.25, 0, 0.88, -2.55, "#f2f0ea")); // aft deck
  // Helm console (starboard) and passenger console with glovebox.
  parts.push(box(0.62, 0.62, 0.5, 0.45, 0.66, 0.38, "#ece9e1"));
  parts.push(box(0.62, 0.05, 0.5, 0.45, 0.99, 0.38, "#1f2328")); // dash top
  parts.push(box(0.62, 0.52, 0.5, -0.45, 0.61, 0.38, "#ece9e1"));
  parts.push(box(0.36, 0.2, 0.02, -0.45, 0.68, 0.13, "#d9d5cb")); // glovebox
  for (const [x, c] of [[0.33, "#0e1116"], [0.5, "#0e1116"], [0.6, "#0e1116"]] as const) parts.push(cyl(0.045, 0.045, 0.02, 16, x, 0.99, 0.29, c, Math.PI / 2 - 0.5)); // gauges
  parts.push(box(0.18, 0.1, 0.012, 0.45, 0.97, 0.18, "#1b6db0")); // chart plotter screen
  parts.push(cyl(0.025, 0.025, 0.18, 8, 0.65, 0.92, 0.16, "#1d1e21", Math.PI / 2 - 0.4)); // throttle lever
  parts.push(tint(at(new THREE.SphereGeometry(0.035, 10, 8), 0.65, 0.98, 0.07), "#c8312b"));
  // Bucket seats and the rear bench with cushions.
  for (const x of [0.45, -0.45]) {
    parts.push(box(0.5, 0.12, 0.5, x, 0.6, -0.45, "#efe8da"));
    parts.push(box(0.5, 0.55, 0.12, x, 0.85, -0.72, "#efe8da"));
    parts.push(box(0.46, 0.03, 0.46, x, 0.67, -0.45, "#1d3f73")); // piping
    parts.push(cyl(0.06, 0.08, 0.25, 10, x, 0.43, -0.45, "#c9ccd0"));
  }
  parts.push(box(1.9, 0.38, 0.6, 0, 0.55, -2.1, "#ece9e1")); // bench base
  parts.push(box(1.86, 0.12, 0.56, 0, 0.8, -2.1, "#efe8da")); // cushion
  parts.push(box(1.86, 0.4, 0.12, 0, 1.0, -2.42, "#efe8da")); // backrest
  for (let k = 0; k < 3; k++) parts.push(box(0.015, 0.1, 0.5, -0.31 + k * 0.62, 0.84, -2.1, "#d8cfbd")); // cushion seams
  // Windscreen frame (chrome) is in the metal mesh; the glass is its own mesh.
  // Fenders hanging over the sides, a coiled bow line.
  for (const [s, z] of [[1, -0.6], [1, -1.8], [-1, -1.2]]) {
    parts.push(cyl(0.08, 0.08, 0.42, 12, s * 1.22, 0.45, z, "#1d3f73"));
    parts.push(cyl(0.006, 0.006, 0.42, 4, s * 1.2, 0.82, z, "#e8e2d2"));
  }
  parts.push(tint(at(new THREE.TorusGeometry(0.12, 0.022, 6, 18).rotateX(Math.PI / 2), 0, deckY(2.0) + 0.06, 2.0), "#e8e2d2"));
  parts.push(tint(at(new THREE.TorusGeometry(0.08, 0.02, 6, 16).rotateX(Math.PI / 2), 0, deckY(2.0) + 0.09, 2.0), "#e8e2d2"));
  // Registration number on both bows.
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) parts.push(box(0.01, 0.12, 0.07, s * (section(1.2 + k * 0.1).half + 0.005), 0.62, 1.2 + k * 0.1, "#1d2430"));
  const body = new THREE.Mesh(mergeParts(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.05, side: THREE.DoubleSide }));
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  /* Stainless: rub rail, bow rails, windscreen frame, cleats, ladder, grab rails, light pole. */
  const steel: THREE.BufferGeometry[] = [];
  const rub: [number, number, number][] = [];
  for (let i = 0; i <= 20; i++) {
    const z = -2.7 + (i / 20) * 5.4, sct = section(z);
    rub.push([sct.half + 0.012, sct.sheer - 0.03, z]);
  }
  for (const s of [-1, 1]) steel.push(tube(rub.map(([x, y, z]) => [s * x, y, z]), 0.022, "#d9dce0"));
  for (const s of [-1, 1]) {
    const rail: [number, number, number][] = [];
    for (let i = 0; i <= 8; i++) {
      const z = 1.0 + i * 0.2, sct = section(Math.min(2.6, z));
      rail.push([s * Math.max(0.05, sct.half - 0.12), sct.sheer + 0.3, Math.min(2.62, z)]);
    }
    steel.push(tube(rail, 0.014, "#e2e5e9"));
    for (const z of [1.1, 1.6, 2.1]) steel.push(cyl(0.012, 0.012, 0.3, 6, s * Math.max(0.05, section(z).half - 0.12), section(z).sheer + 0.15, z, "#e2e5e9"));
    // Cleats.
    for (const z of [2.2, -2.45]) steel.push(box(0.04, 0.04, 0.18, s * (section(z).half - 0.12), section(z).sheer + 0.04, z, "#e2e5e9"));
    // Grab rails on the coamings.
    steel.push(tube([[s * 1.06, 0.9, -0.2], [s * 1.06, 0.98, -0.5], [s * 1.06, 0.98, -1.4], [s * 1.06, 0.9, -1.7]], 0.012, "#e2e5e9"));
  }
  // Windscreen frame: a curved top bar and posts.
  const ws: [number, number, number][] = [[-1.0, 1.32, 0.42], [-0.6, 1.42, 0.68], [0, 1.45, 0.76], [0.6, 1.42, 0.68], [1.0, 1.32, 0.42]];
  steel.push(tube(ws, 0.016, "#d9dce0"));
  for (const [x, , z] of [ws[0], ws[2], ws[4]]) steel.push(cyl(0.014, 0.014, 0.5, 6, x, 1.1, z - 0.05, "#d9dce0"));
  // Steering wheel on the helm.
  steel.push(tint(at(new THREE.TorusGeometry(0.17, 0.016, 8, 28).rotateX(-0.55), 0.45, 1.12, 0.12), "#d9dce0"));
  steel.push(cyl(0.022, 0.022, 0.18, 8, 0.45, 1.08, 0.2, "#2a2c30", Math.PI / 2 - 0.55));
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    const sp = new THREE.CylinderGeometry(0.008, 0.008, 0.17, 5);
    sp.rotateZ(a);
    sp.rotateX(-0.55);
    steel.push(tint(at(sp, 0.45 + Math.cos(a + Math.PI / 2) * 0.08, 1.12 + Math.sin(a + Math.PI / 2) * 0.08 * 0.85, 0.12), "#d9dce0"));
  }
  // Swim ladder at the stern, the stern light pole.
  for (const s of [-1, 1]) steel.push(cyl(0.012, 0.012, 0.6, 6, s * 0.18 - 0.5, 0.45, -2.76, "#e2e5e9"));
  for (let k = 0; k < 3; k++) steel.push(cyl(0.01, 0.01, 0.36, 6, -0.5, 0.25 + k * 0.17, -2.76, "#e2e5e9", 0, Math.PI / 2));
  steel.push(cyl(0.018, 0.018, 1.1, 8, 0.75, 1.35, -2.55, "#e2e5e9"));
  const metal = new THREE.Mesh(mergeParts(steel), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 1 }));
  metal.castShadow = true;
  metal.material.userData.noWeather = true;
  g.add(metal);

  /* The windscreen glass. */
  {
    const pos: number[] = [];
    for (let i = 0; i < ws.length - 1; i++) {
      const a = ws[i], b = ws[i + 1];
      const a0 = [a[0] * 0.98, 0.9, a[2] - 0.22], b0 = [b[0] * 0.98, 0.9, b[2] - 0.22];
      pos.push(...a0, ...b0, ...b, ...a0, ...b, ...a);
    }
    const glass = new THREE.BufferGeometry();
    glass.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    glass.computeVertexNormals();
    const gm = new THREE.Mesh(glass, new THREE.MeshPhysicalMaterial({ color: "#9ec9da", roughness: 0.05, metalness: 0, transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
    g.add(gm);
  }

  /* Outboard: cowling with stripes, mid-section, lower unit, and a spinning propeller. */
  {
    const ob: THREE.BufferGeometry[] = [];
    const cowl = new THREE.SphereGeometry(0.3, 18, 12);
    cowl.scale(0.85, 1.05, 1.25);
    ob.push(tint(at(cowl, 0, 1.2, -2.98), "#1a1c20"));
    ob.push(box(0.52, 0.05, 0.7, 0, 1.0, -2.98, "#c8312b"));
    ob.push(box(0.53, 0.03, 0.72, 0, 1.08, -2.98, "#f2f2f2"));
    ob.push(box(0.3, 0.7, 0.35, 0, 0.62, -2.98, "#25282d"));
    ob.push(box(0.12, 0.42, 0.22, 0, 0.12, -2.98, "#25282d"));
    ob.push(cyl(0.07, 0.05, 0.3, 10, 0, -0.08, -2.98, "#25282d", Math.PI / 2));
    ob.push(box(0.02, 0.18, 0.3, 0, -0.18, -3.0, "#25282d")); // skeg
    ob.push(box(0.14, 0.1, 0.14, 0, 0.95, -2.78, "#9aa0a6")); // clamp bracket
    const out = new THREE.Mesh(mergeParts(ob), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.25 }));
    out.castShadow = true;
    g.add(out);
    const prop = new THREE.Group();
    prop.name = "prop";
    prop.position.set(0, -0.08, -3.16);
    const blades: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 3; k++) {
      const b = new THREE.BoxGeometry(0.06, 0.16, 0.012);
      b.translate(0, 0.09, 0);
      b.rotateY(0.5);
      b.rotateZ((k / 3) * Math.PI * 2);
      blades.push(tint(b, "#b9bcc0"));
    }
    blades.push(cyl(0.03, 0.03, 0.08, 10, 0, 0, 0, "#b9bcc0", Math.PI / 2));
    const pm = new THREE.Mesh(mergeParts(blades), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 1 }));
    pm.material.userData.noWeather = true;
    prop.add(pm);
    g.add(prop);
  }

  /* Navigation lights: red (port) and green (starboard) at the bow, white on the stern pole. */
  const lamp = (c: string, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.5), toneMapped: false }));
    m.position.set(x, y, z);
    m.name = "navlight";
    g.add(m);
  };
  lamp("#ff2a2a", -0.14, deckY(2.5) + 0.05, 2.5);
  lamp("#2aff6a", 0.14, deckY(2.5) + 0.05, 2.5);
  lamp("#fff6dd", 0.75, 1.92, -2.55);
  return g;
}
