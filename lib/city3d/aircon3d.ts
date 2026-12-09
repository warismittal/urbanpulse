/**
 * Air-conditioning on the city's buildings, for a lived-in look: rooftop
 * condensers (with their fan grilles) on flat roofs, and wall-mounted outdoor
 * units on brackets dotted over the facades. Placed by scanning the building
 * meshes' own triangles (flat roofs face up, walls face sideways), then drawn
 * as two instanced meshes.
 */
import * as THREE from "three";
import { at, tint, type Part } from "./parts";
import { mergeParts } from "./vehicles";

const SKIP = /asphalt|road|pavement|terrain|grass|earth|sand|apron|runway|taxiway|bridge|beach|water|sea|tree|forest|glass/;

function rooftopUnit() {
  const p: Part[] = [tint(at(new THREE.BoxGeometry(0.95, 0.7, 0.95), 0, 0.35, 0), "#d9dcdd")];
  for (let k = 0; k < 6; k++) p.push(tint(at(new THREE.BoxGeometry(0.97, 0.015, 0.97), 0, 0.1 + k * 0.1, 0), "#a6aaad"));
  p.push(tint(at(new THREE.CylinderGeometry(0.38, 0.38, 0.03, 20), 0, 0.715, 0), "#5c6064"));
  for (let k = 0; k < 4; k++) {
    const b = new THREE.BoxGeometry(0.34, 0.02, 0.08);
    b.translate(0.17, 0, 0);
    b.rotateY((k * Math.PI) / 2 + 0.3);
    p.push(tint(at(b, 0, 0.73, 0), "#25282b"));
  }
  p.push(tint(at(new THREE.BoxGeometry(0.06, 0.06, 0.5), 0.5, 0.08, 0.1), "#8a8e92")); // pipe
  return mergeParts(p);
}

function wallUnit() {
  // Outdoor unit on a bracket: casing, round fan grille on the front, pipe run.
  const p: Part[] = [tint(at(new THREE.BoxGeometry(0.8, 0.58, 0.3), 0, 0, 0.17), "#eeeeec")];
  const ring = new THREE.TorusGeometry(0.2, 0.02, 6, 20);
  p.push(tint(at(ring, -0.1, 0, 0.325), "#55595d"));
  p.push(tint(at(new THREE.CircleGeometry(0.19, 20), -0.1, 0, 0.322), "#2a2d30"));
  for (let k = 0; k < 4; k++) p.push(tint(at(new THREE.BoxGeometry(0.38, 0.012, 0.01), -0.1, -0.15 + k * 0.1, 0.335), "#8d9195"));
  for (let k = 0; k < 5; k++) p.push(tint(at(new THREE.BoxGeometry(0.012, 0.4, 0.01), 0.2 + k * 0.035, 0, 0.325), "#c9cccf")); // side louvres
  for (const s of [-1, 1]) p.push(tint(at(new THREE.BoxGeometry(0.04, 0.04, 0.34), s * 0.3, -0.31, 0.17), "#6b6f73")); // bracket
  p.push(tint(at(new THREE.BoxGeometry(0.04, 0.5, 0.04), 0.43, 0.15, 0.05), "#b8bcc0")); // pipe up the wall
  return mergeParts(p);
}

function balcony() {
  // A cantilevered balcony: slab, glass-and-rail balustrade, a couple of pots
  // and, on some, a little table. Local +z points away from the wall.
  const p: Part[] = [tint(at(new THREE.BoxGeometry(2.6, 0.14, 1.15), 0, 0, 0.58), "#f1eee8")];
  p.push(tint(at(new THREE.BoxGeometry(2.62, 0.05, 1.17), 0, -0.09, 0.58), "#b9b3a8")); // drip edge
  p.push(tint(at(new THREE.BoxGeometry(2.6, 0.05, 0.05), 0, 1.02, 1.13), "#3b3f44")); // hand rail
  for (const x of [-1.28, 1.28]) p.push(tint(at(new THREE.BoxGeometry(0.05, 0.05, 1.12), x, 1.02, 0.58), "#3b3f44"));
  for (let k = 0; k <= 12; k++) p.push(tint(at(new THREE.BoxGeometry(0.03, 0.95, 0.03), -1.28 + k * 0.2133, 0.52, 1.13), "#4a4f55")); // balusters
  for (const x of [-1.28, 1.28]) for (let k = 0; k <= 5; k++) p.push(tint(at(new THREE.BoxGeometry(0.03, 0.95, 0.03), x, 0.52, 0.06 + k * 0.21), "#4a4f55"));
  p.push(tint(at(new THREE.CylinderGeometry(0.16, 0.12, 0.28, 10), -0.95, 0.21, 0.9), "#b0562f")); // terracotta pot
  p.push(tint(at(new THREE.IcosahedronGeometry(0.26, 1), -0.95, 0.52, 0.9), "#3f8a3a")); // plant
  p.push(tint(at(new THREE.CylinderGeometry(0.12, 0.1, 0.22, 10), 0.98, 0.18, 0.85), "#d8d2c4"));
  p.push(tint(at(new THREE.IcosahedronGeometry(0.2, 1), 0.98, 0.42, 0.85), "#5aa047"));
  p.push(tint(at(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 14), 0.2, 0.62, 0.55), "#eae6dc")); // café table
  p.push(tint(at(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 6), 0.2, 0.33, 0.55), "#3b3f44"));
  return mergeParts(p);
}

function ventUnit() {
  // Rooftop ventilator: a spinning-turbine style cowl on a short duct, plus a
  // small exhaust pipe with a rain cap.
  const p: Part[] = [tint(at(new THREE.CylinderGeometry(0.22, 0.22, 0.6, 14), 0, 0.3, 0), "#b9bdc1")];
  p.push(tint(at(new THREE.SphereGeometry(0.34, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.62, 0), "#d3d6d9"));
  for (let k = 0; k < 10; k++) {
    const b = new THREE.BoxGeometry(0.02, 0.3, 0.12);
    b.translate(0.33, 0, 0);
    b.rotateY((k / 10) * Math.PI * 2);
    p.push(tint(at(b, 0, 0.72, 0), "#9ea3a8"));
  }
  p.push(tint(at(new THREE.CylinderGeometry(0.08, 0.08, 0.9, 8), 0.7, 0.45, 0.3), "#8c9094"));
  p.push(tint(at(new THREE.ConeGeometry(0.18, 0.12, 10), 0.7, 0.98, 0.3), "#6f7378"));
  return mergeParts(p);
}

/** Scan the meshes and place AC units, vents and balconies. Returns a group of instanced meshes. */
export function airCon(meshes: THREE.Mesh[], avoid: { x0: number; x1: number; z0: number; z1: number }[] = [], max = { roof: 900, wall: 1300, vent: 500, balcony: 700 }) {
  const clear = (v: THREE.Vector3) => !avoid.some((r) => v.x > r.x0 - 3 && v.x < r.x1 + 3 && v.z > r.z0 - 3 && v.z < r.z1 + 3);
  let seed = 1337;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const roof: THREE.Matrix4[] = [];
  const wall: THREE.Matrix4[] = [];
  const vents: THREE.Matrix4[] = [];
  const balc: THREE.Matrix4[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3();
  const q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  for (const mesh of meshes) {
    const g = mesh.geometry;
    const P = g?.getAttribute?.("position");
    if (!P) continue;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mesh.updateWorldMatrix(true, false);
    const M = mesh.matrixWorld;
    const idx = g.index;
    const count = idx ? idx.count : P.count;
    const groups = g.groups.length ? g.groups : [{ start: 0, count, materialIndex: 0 }];
    for (const gr of groups) {
      const name = (mats[gr.materialIndex ?? 0] ?? mats[0])?.name ?? "";
      if (!name || SKIP.test(name)) continue;
      const end = Math.min(count, gr.start + gr.count);
      for (let t = gr.start; t + 2 < end; t += 3) {
        const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
        a.fromBufferAttribute(P, i0).applyMatrix4(M);
        b.fromBufferAttribute(P, i1).applyMatrix4(M);
        c.fromBufferAttribute(P, i2).applyMatrix4(M);
        e1.subVectors(b, a);
        e2.subVectors(c, a);
        n.crossVectors(e1, e2);
        const area = n.length() / 2;
        if (area < 5) continue;
        n.normalize();
        // A random point well inside the triangle.
        const pick = () => {
          let u = rnd(), v = rnd();
          if (u + v > 1) {
            u = 1 - u;
            v = 1 - v;
          }
          p.copy(a).addScaledVector(e1, u).addScaledVector(e2, v);
          const cx = (a.x + b.x + c.x) / 3, cy = (a.y + b.y + c.y) / 3, cz = (a.z + b.z + c.z) / 3;
          p.set(cx + (p.x - cx) * 0.7, cy + (p.y - cy) * 0.7, cz + (p.z - cz) * 0.7);
          return p;
        };
        if (n.y > 0.97 && Math.min(a.y, b.y, c.y) > 4.5 && roof.length < max.roof) {
          const k = Math.min(3, Math.floor(area / 80 + rnd() * 0.9));
          for (let j = 0; j < k; j++) {
            pick();
            q.setFromAxisAngle(up, Math.floor(rnd() * 4) * (Math.PI / 2));
            roof.push(new THREE.Matrix4().compose(p.clone(), q.clone(), s));
          }
          if (vents.length < max.vent && rnd() < Math.min(0.9, area / 90)) {
            pick();
            q.setFromAxisAngle(up, rnd() * Math.PI * 2);
            vents.push(new THREE.Matrix4().compose(p.clone(), q.clone(), s));
          }
        } else if (Math.abs(n.y) < 0.08 && wall.length < max.wall) {
          const y0 = Math.min(a.y, b.y, c.y), y1 = Math.max(a.y, b.y, c.y);
          if (y1 - y0 < 5) continue;
          if (!clear(a) || !clear(b)) continue;
          const k = rnd() < area / 120 ? 1 + (rnd() < 0.3 ? 1 : 0) : 0;
          for (let j = 0; j < k; j++) {
            pick();
            // On a floor line, clear of the ground and the roof edge.
            const floor = Math.round((p.y - y0) / 3.2) * 3.2 + y0 + 1.0;
            if (floor < y0 + 2.6 || floor > y1 - 1.2) continue;
            const h = new THREE.Vector3(n.x, 0, n.z).normalize();
            q.setFromAxisAngle(up, Math.atan2(h.x, h.z));
            wall.push(new THREE.Matrix4().compose(new THREE.Vector3(p.x, floor, p.z), q.clone(), s));
          }
          // Balconies on some residential walls: a stack, one per storey,
          // between the first floor and the top floor.
          if (balc.length < max.balcony && y1 - y0 > 9 && area > 40 && rnd() < 0.28) {
            pick();
            const h = new THREE.Vector3(n.x, 0, n.z).normalize();
            q.setFromAxisAngle(up, Math.atan2(h.x, h.z));
            const along = new THREE.Vector3(h.z, 0, -h.x);
            for (const off of rnd() < 0.5 ? [0] : [-1.7, 1.7]) {
              for (let f = y0 + 3.2; f < y1 - 2.4 && balc.length < max.balcony; f += 3.2) {
                if (rnd() < 0.15) continue;
                balc.push(new THREE.Matrix4().compose(new THREE.Vector3(p.x + along.x * off + h.x * 0.02, f, p.z + along.z * off + h.z * 0.02), q.clone(), s));
              }
            }
          }
        }
      }
    }
  }
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 });
  const make = (geo: THREE.BufferGeometry, list: THREE.Matrix4[]) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((m, i) => im.setMatrixAt(i, m));
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = true;
    im.receiveShadow = true;
    im.computeBoundingSphere?.();
    group.add(im);
  };
  make(rooftopUnit(), roof);
  make(wallUnit(), wall);
  make(ventUnit(), vents);
  if (balc.length) {
    // Balconies get their own tints (white, cream, sand, sage, terracotta).
    const tints = ["#ffffff", "#f5ecd8", "#e8d9bf", "#d9e6d2", "#f0cdb8", "#dfe7ef"].map((c) => new THREE.Color(c));
    const im = new THREE.InstancedMesh(balcony(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15 }), balc.length);
    balc.forEach((m, i) => {
      im.setMatrixAt(i, m);
      im.setColorAt(i, tints[Math.floor((m.elements[12] * 7.1 + m.elements[14] * 3.3) % tints.length + tints.length) % tints.length]);
    });
    im.castShadow = true;
    im.receiveShadow = true;
    im.computeBoundingSphere?.();
    group.add(im);
  }
  group.userData.counts = { roof: roof.length, wall: wall.length, vents: vents.length, balconies: balc.length };
  return group;
}
