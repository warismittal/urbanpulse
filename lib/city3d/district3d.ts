/**
 * New Town: a district on reclaimed land east of the harbour, joined to
 * Market Street by a causeway. A grid of avenues with sidewalks, crossings and
 * lamps (with festival banners); a seawall promenade; Central Park with its
 * fountain; and purpose-built blocks from amenities3d — Harbour Square Mall, the
 * Azure Bay and Seabreeze hotels, a school, a playway, a plant nursery and a
 * sports park — with billboards and bus shelters.
 */
import { patchFoliage } from "./shaders";
import { Home } from "./home3d";
import * as THREE from "three";
import type { CityEngine } from "./engine";
import { Amenities, type LampSpot, MatBatch } from "./amenities3d";
import { Heritage, lanternLamp } from "./heritage3d";
import { at, tint, type Part } from "./parts";
import { buildVehicle, mergeParts } from "./vehicles";
import { GolfLinks } from "./golf3d";
import { GrandLibrary, LIBRARY } from "./library3d";
import { GameZone, GAMEZONE } from "./arcade3d";
import { RidingMeadow } from "./meadow3d";

export const NEWTOWN = { x0: 78, x1: 330, z0: -212, z1: -8, causeway: { x0: 43, z: -27.5 } };
const EW = [-27.5, -75, -122, -169]; // east–west street centrelines (z)
const NS = [98, 145, 192, 239, 286]; // north–south street centrelines (x)
/** The museum spans the third column: avenues 2 and 3 stop at it. */
const GAP = { x0: NS[2] + 5, x1: NS[3] - 5, z: [-75, -122] };
const inGap = (x: number, z: number) => GAP.z.includes(z) && x > GAP.x0 - 0.5 && x < GAP.x1 + 0.5;
const ROAD = 10;
const WALK = 3;


type Batch = MatBatch;

export class NewTown {
  group = new THREE.Group();
  /** Meshes for ride-mode collisions (roads, walks, buildings, rails, cars). */
  meshes: THREE.Mesh[] = [];
  private lampMat = new THREE.MeshBasicMaterial({ color: "#ffe2a8", toneMapped: false });
  /** Basilica, Hall of Heroes, rotunda, town hall and clock tower, café streets, the park statue. */
  home!: Home;
  /** The block for the New Town Police Station. */
  homeRect!: { x0: number; x1: number; z0: number; z1: number };
  /** Waris Golf Links (off the west coast, beside the forest; built here so it shares New Town's collision and update loop). */
  golf!: GolfLinks;
  /** The Grand Library (library3d), south of New Town on its own square. */
  library!: GrandLibrary;
  meadow!: RidingMeadow;
  /** Waris Game Zone (arcade3d), on its pier off the south promenade. */
  arcade!: GameZone;
  /** The camera position, for things drawn only nearby (the meadow grass). */
  camPos: THREE.Vector3 | undefined;
  policeRect!: { x0: number; x1: number; z0: number; z1: number };
  heritage!: Heritage;
  /** Mall, hotels, school, playway, nursery, sports park, billboards. */
  amenities: Amenities;

  constructor(engine: CityEngine) {
    let seed = 2207;
    const rnd = () => ((seed = (16807 * seed) % 0x7fffffff) - 1) / 0x7ffffffe;
    const B = new MatBatch();
    const { x0, x1, z0, z1 } = NEWTOWN;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;

    // Reclaimed platform: seawall, lawn top and a promenade round the edge.
    const wall = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 12, z1 - z0), new THREE.MeshStandardMaterial({ name: "m_seawall", color: "#b3ada1", roughness: 0.95 }));
    wall.position.set(cx, -6.05, cz);
    wall.receiveShadow = true;
    this.group.add(wall);
    B.box("m_grass", x1 - x0 - 0.4, 0.1, z1 - z0 - 0.4, cx, 0.0, cz);
    for (const [w, d, x, z] of [
      [x1 - x0, 6, cx, z0 + 3],
      [x1 - x0, 6, cx, z1 - 3],
      [6, z1 - z0, x0 + 3, cz],
      [6, z1 - z0, x1 - 3, cz],
    ] as [number, number, number, number][]) {
      B.box("m_pavement", w, 0.2, d, x, 0.08, z);
    }
    // Promenade railing.
    const rail = (ax: number, az: number, bx: number, bz: number) => {
      const len = Math.hypot(bx - ax, bz - az);
      const g = new THREE.BoxGeometry(len, 0.08, 0.08);
      g.rotateY(-Math.atan2(bz - az, bx - ax));
      B.add("m_white_trim", tint(at(g, (ax + bx) / 2, 1.15, (az + bz) / 2), "#fff"));
      for (let k = 0; k <= len; k += 2.5) B.box("m_white_trim", 0.08, 1.1, 0.08, ax + ((bx - ax) * k) / len, 0.6, az + ((bz - az) * k) / len);
    };
    // South promenade: open where the fourth avenue runs on to the Grand Library.
    rail(x0 + 0.3, z0 + 0.3, LIBRARY.avenueX - 8.5, z0 + 0.3);
    rail(LIBRARY.avenueX + 8.5, z0 + 0.3, GAMEZONE.bridge.x - 2.8, z0 + 0.3);
    rail(GAMEZONE.bridge.x + 2.8, z0 + 0.3, x1 - 0.3, z0 + 0.3); // a gap for the Game Zone bridge
    rail(x1 - 0.3, z0 + 0.3, x1 - 0.3, z1 - 0.3);
    rail(x1 - 0.3, z1 - 0.3, x0 + 0.3, z1 - 0.3);
    rail(x0 + 0.3, z1 - 0.3, x0 + 0.3, NEWTOWN.causeway.z + 8);
    rail(x0 + 0.3, NEWTOWN.causeway.z - 8, x0 + 0.3, z0 + 0.3);

    // Streets with sidewalks, centre dashes and zebra crossings.
    const ex0 = x0 + 6, ex1 = x1 - 6, nz0 = z0 + 6, nz1 = z1 - 6;
    for (const z of EW) {
      const xa = z === NEWTOWN.causeway.z ? x0 - 0.2 : ex0;
      const segs: [number, number][] = GAP.z.includes(z) ? [[xa, GAP.x0], [GAP.x1, ex1]] : [[xa, ex1]];
      for (const [a, b] of segs) {
        B.box("m_asphalt", b - a, 0.12, ROAD, (a + b) / 2, 0.02, z);
        for (const s of [-1, 1]) B.box("m_pavement", b - a, 0.3, WALK, (a + b) / 2, 0.1, z + s * (ROAD / 2 + WALK / 2));
      }
      for (let x = xa + 2; x < ex1 - 2; x += 6) if (!NS.some((nx) => Math.abs(nx - x) < ROAD / 2 + 3) && !inGap(x + 1.5, z)) B.box("m_road_paint", 3, 0.02, 0.18, x + 1.5, 0.09, z);
    }
    for (const x of NS) {
      B.box("m_asphalt", ROAD, 0.12, nz1 - nz0, x, 0.021, (nz0 + nz1) / 2);
      for (const s of [-1, 1]) {
        // Sidewalks between the cross streets only.
        const facesGap = (x === NS[2] && s > 0) || (x === NS[3] && s < 0);
        const cuts = [nz0, ...EW.filter((z) => !(facesGap && GAP.z.includes(z))).flatMap((z) => [z - ROAD / 2 - WALK, z + ROAD / 2 + WALK]), nz1].sort((a, b) => a - b);
        for (let k = 0; k + 1 < cuts.length; k += 2) {
          const a = cuts[k], b = cuts[k + 1];
          if (b - a > 1) B.box("m_pavement", WALK, 0.3, b - a, x + s * (ROAD / 2 + WALK / 2), 0.1, (a + b) / 2);
        }
      }
      for (let z = nz0 + 2; z < nz1 - 2; z += 6) if (!EW.some((ez) => Math.abs(ez - z) < ROAD / 2 + 3)) B.box("m_road_paint", 0.18, 0.02, 3, x, 0.09, z + 1.5);
      // Zebra crossings on each side of every junction.
      for (const z of EW) {
        for (const side of [-1, 1]) {
          for (let k = -4; k <= 4; k++) B.box("m_road_paint", 0.55, 0.02, 2.2, x + k * 1.05, 0.09, z + side * (ROAD / 2 + 1.6));
          if (!inGap(x + side * (ROAD / 2 + 1.6), z)) for (let k = -4; k <= 4; k++) B.box("m_road_paint", 2.2, 0.02, 0.55, x + side * (ROAD / 2 + 1.6), 0.09, z + k * 1.05);

        }
      }
    }

    // Causeway from Market Street.
    const { x0: cw0, z: cwz } = NEWTOWN.causeway;
    const cwLen = x0 - cw0;
    B.box("m_bridge", cwLen, 0.9, ROAD + 2 * WALK + 1, cw0 + cwLen / 2, -0.43, cwz);
    B.box("m_asphalt", cwLen, 0.1, ROAD, cw0 + cwLen / 2, 0.03, cwz);
    for (const s of [-1, 1]) B.box("m_pavement", cwLen, 0.3, WALK, cw0 + cwLen / 2, 0.12, cwz + s * (ROAD / 2 + WALK / 2));
    for (let x = cw0 + 3; x < x0 - 1; x += 6) B.box("m_road_paint", 3, 0.02, 0.18, x, 0.1, cwz);
    rail(cw0, cwz - ROAD / 2 - WALK, x0, cwz - ROAD / 2 - WALK);
    rail(cw0, cwz + ROAD / 2 + WALK, x0, cwz + ROAD / 2 + WALK);
    for (let x = cw0 + 6; x < x0; x += 10) B.box("m_seawall", 2.4, 10, 2.4, x, -5.4, cwz);

    // Street lamps every ~18 m on alternate sides.
    const lamps: Part[] = [];
    const iron: Part[] = [];
    const spots: LampSpot[] = [];
    // Cast-iron lantern lamps; festival banners hang on the pavement side of the post.
    const lamp = (x: number, z: number, ox: number, oz: number, banner = false) => {
      if (banner) spots.push({ x, z, ox: -ox, oz: -oz });
      lanternLamp(x, z, ox, oz, iron, lamps);
    };
    for (const z of [...EW]) for (let x = ex0 + 6, k = 0; x < ex1 - 4; x += 18, k++) if (!NS.some((n) => Math.abs(n - x) < 8) && !inGap(x, z)) lamp(x, z + (k % 2 ? 1 : -1) * (ROAD / 2 + 0.6), 0, k % 2 ? -1 : 1, true);
    for (const x of NS) for (let z = nz0 + 6, k = 0; z < nz1 - 4; z += 18, k++) if (!EW.some((e) => Math.abs(e - z) < 8)) lamp(x + (k % 2 ? 1 : -1) * (ROAD / 2 + 0.6), z, k % 2 ? -1 : 1, 0, x === NS[1]);

    // City blocks between the streets.
    const xs = [NS[0] + 8, NS[1] - 8, NS[1] + 8, NS[2] - 8, NS[2] + 8, NS[3] - 8, NS[3] + 8, NS[4] - 8, NS[4] + 8, x1 - 8];
    const zs = [EW[3] - 8, z0 + 8, EW[2] - 8, EW[3] + 8, EW[1] - 8, EW[2] + 8, EW[0] - 8, EW[1] + 8];
    const blocks: [number, number, number, number][] = [];
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) blocks.push([xs[i * 2], xs[i * 2 + 1], zs[j * 2 + 1], zs[j * 2]]);
    const trees: Part[] = [];
    const tree = (x: number, z: number, s = 1) => {
      // Two tiers of foliage (the shader gives each tree its own green), a brown trunk.
      trees.push(tint(at(new THREE.ConeGeometry(1.6 * s, 3.2 * s, 12), x, 2.2 * s + 0.2, z), "#3f7d3a"));
      trees.push(tint(at(new THREE.ConeGeometry(1.15 * s, 2.6 * s, 12), x, 3.6 * s + 0.2, z), "#4f8f43"));
      trees.push(tint(at(new THREE.CylinderGeometry(0.15, 0.2, 1.0 * s, 8), x, 0.6 * s, z), "#6b4a31"));
    };
    blocks.forEach(([bx0, bx1, bz0, bz1], bi) => {
      const w = bx1 - bx0, d = bz1 - bz0;
      if (bi === 2) {
        // Central park: lawns, crossing paths and trees round the statue plaza (built by the heritage layer).
        B.box("m_grass", w, 0.2, d, (bx0 + bx1) / 2, 0.12, (bz0 + bz1) / 2);
        B.box("m_pavement", w, 0.22, 3, (bx0 + bx1) / 2, 0.13, (bz0 + bz1) / 2);
        B.box("m_pavement", 3, 0.22, d, (bx0 + bx1) / 2, 0.13, (bz0 + bz1) / 2);
        const fx = (bx0 + bx1) / 2, fz = (bz0 + bz1) / 2;
        for (let k = 0; k < 16; k++) {
          const tx = bx0 + 2 + rnd() * (w - 4), tz = bz0 + 2 + rnd() * (d - 4);
          if (Math.hypot(tx - fx, tz - fz) < 10.5) continue;
          if (Math.abs(tx - fx) < 2.5 || Math.abs(tz - fz) < 2.5) continue;
          tree(tx, tz, 0.9 + rnd() * 0.6);
        }
        return;
      }
    });
    // Trees along the avenues' sidewalks.
    for (const z of EW) for (let x = ex0 + 15; x < ex1 - 6; x += 15) if (!NS.some((n) => Math.abs(n - x) < 9) && !inGap(x, z)) for (const s of [-1, 1]) tree(x, z + s * (ROAD / 2 + WALK - 0.8), 0.75);
    // Parking strip on the west edge, parked cars along it.
    B.box("m_asphalt", 6, 0.12, NS.length ? EW[0] - 8 - (z0 + 8) : 10, x0 + 9, 0.02, (EW[0] - 8 + z0 + 8) / 2);
    const cars: THREE.Object3D[] = [];
    const paints = ["#c8102e", "#f2f2f2", "#1d1d1f", "#2a5fb0", "#9aa3ab", "#f2c230", "#2f7d4f"];
    for (let z = z0 + 14; z < EW[0] - 10; z += 5.5) {
      if (EW.some((e) => Math.abs(e - z) < 9) || rnd() < 0.3) continue;
      const types = ["hatch", "sedan", "suv", "ev"] as const;
      const geo = buildVehicle(types[Math.floor(rnd() * types.length)]);
      const car = new THREE.Mesh(geo.body, new THREE.MeshStandardMaterial({ vertexColors: true, color: paints[Math.floor(rnd() * paints.length)], roughness: 0.35, metalness: 0.4 }));
      car.position.set(x0 + 9, 0.08, z);
      car.rotation.y = Math.PI / 2 + (rnd() - 0.5) * 0.1;
      car.castShadow = true;
      cars.push(car);
    }

    // Purpose-built blocks (west column south→north: inn, school, park, mall; east: nursery, playway, sports, hotel).
    const R = (i: number) => ({ x0: blocks[i][0], x1: blocks[i][1], z0: blocks[i][2], z1: blocks[i][3] });
    this.amenities = new Amenities(
      { B, rnd, tree, building: (x, z, w, d, floors, style) => this.building(B, x, z, w, d, floors, style, rnd) },
      { inn: R(0), school: R(1), park: R(2), mall: R(3), nursery: R(4), playway: R(5), sports: R(6), hotel: R(7) },
      spots,
    );
    this.amenities.billboards(
      [
        { x: x0 + 6.5, z: EW[0] - 14.5, ry: -Math.PI / 2 + 0.35, front: "art", back: "food" },
        { x: 120, z: z1 - 8, ry: Math.PI + 0.35, front: "lofi", back: "cafe" },
        { x: x1 - 3.5, z: -55, ry: -Math.PI / 2 - 0.35, front: "varwix", back: "phone" },
        { x: x1 - 3.5, z: -146, ry: -Math.PI / 2 - 0.35, front: "air", back: "ev" },
      ],
      [
        { x: 120, z: EW[0] - 6.8, ry: 0, ad: "gym" },
        { x: 167, z: EW[2] + 6.7, ry: Math.PI, ad: "beauty" },
        { x: 120, z: EW[1] - 6.9, ry: 0, ad: "latte" },
      ],
    );
    this.group.add(this.amenities.group);
    this.meshes.push(...this.amenities.meshes);
    // Heritage quarter (third column of blocks and the eastern street) and the park statue.
    const museum = { x0: blocks[9][0], x1: blocks[9][1], z0: blocks[9][2], z1: blocks[11][3] };
    this.heritage = new Heritage(B, { museum, swiss: R(8), cafes: R(15), square: R(14), shops: R(13), showroom: R(12), park: R(2), ideoClub: R(16), ideoTowers: R(17), grabito: R(18), varwix: R(19) });
    this.group.add(this.heritage.group);
    this.meshes.push(...this.heritage.meshes);
    // Waris Palace on the old Swiss-quarter block (south of the museum); the police
    // station on the old lantern-square block (see police3d, built by the city).
    this.homeRect = R(8);
    this.home = new Home(engine, this.homeRect);
    this.policeRect = R(14);
    this.group.add(this.home.group);
    this.meshes.push(...this.home.meshes);
    // Waris Golf Links: its own platform off the west coast, beside the forest.
    this.golf = new GolfLinks();
    this.group.add(this.golf.group);
    this.meshes.push(...this.golf.meshes);
    // The Grand Library on its square at the south end of the fourth avenue.
    this.library = new GrandLibrary();
    this.group.add(this.library.group);
    this.meshes.push(...this.library.meshes);
    // The riding meadow beside the golf links.
    this.meadow = new RidingMeadow();
    this.group.add(this.meadow.group);
    this.meshes.push(...this.meadow.meshes);
    this.arcade = new GameZone();
    this.group.add(this.arcade.group);
    this.meshes.push(...this.arcade.meshes);

    // Build one mesh per material, using the city's own (palette-driven) materials.
    for (const [name, parts] of B.parts) {
      const mat = engine.material(name) ?? new THREE.MeshStandardMaterial({ name, color: name === "m_seawall" ? "#a8a196" : "#cccccc", roughness: 0.9 });
      const mesh = new THREE.Mesh(mergeParts(parts), mat);
      mesh.castShadow = !/asphalt|road_paint|pavement|grass/.test(name);
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.meshes.push(mesh);
    }
    const treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
    patchFoliage(treeMat, { base: 0.4 });
    const treeMesh = new THREE.Mesh(mergeParts(trees), treeMat);
    treeMesh.castShadow = true;
    this.group.add(treeMesh);
    this.group.add(new THREE.Mesh(mergeParts(lamps), this.lampMat));
    const posts = new THREE.Mesh(mergeParts(iron), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.6 }));
    posts.castShadow = true;
    this.group.add(posts);
    this.meshes.push(posts);
    for (const c of cars) {
      this.group.add(c);
      this.meshes.push(c as THREE.Mesh);
    }
  }

  /** A building in the city's style: plinth, floors with window bands, cornice and roof kit. */
  private building(B: Batch, x: number, z: number, w: number, d: number, floors: number, style: string, rnd: () => number) {
    const fh = 3.2;
    const H = 1.4 + floors * fh;
    const glass = style === "glass";
    const body = glass ? "m_glass" : style;
    // Upper floors may step back on taller buildings.
    const step = floors > 12 && rnd() > 0.4 ? Math.floor(floors * 0.65) : floors;
    const bodyH = 1.4 + step * fh;
    B.box("m_white_trim", w + 0.4, 1.4, d + 0.4, x, 0.7, z);
    B.box(body, w, bodyH - 1.4, d, x, 1.4 + (bodyH - 1.4) / 2, z);
    const bands = (W: number, D: number, from: number, to: number) => {
      for (let f = from; f < to; f++) {
        const y = 1.4 + f * fh;
        if (glass) B.box("m_white_trim", W + 0.12, 0.35, D + 0.12, x, y + fh - 0.2, z);
        else B.box("m_glass", W + 0.1, f === 0 ? 2.2 : 1.5, D + 0.1, x, y + (f === 0 ? 1.1 : 1.35), z);
      }
    };
    bands(w, d, 0, step);
    let top = bodyH;
    if (step < floors) {
      const w2 = w * 0.7, d2 = d * 0.7;
      B.box("m_white_trim", w + 0.5, 0.5, d + 0.5, x, bodyH + 0.25, z);
      B.box(body, w2, (floors - step) * fh, d2, x, bodyH + ((floors - step) * fh) / 2, z);
      for (let f = step; f < floors; f++) {
        const y = 1.4 + f * fh;
        if (glass) B.box("m_white_trim", w2 + 0.12, 0.35, d2 + 0.12, x, y + fh - 0.2, z);
        else B.box("m_glass", w2 + 0.1, 1.5, d2 + 0.1, x, y + 1.35, z);
      }
      top = H;
      w = w2;
      d = d2;
    }
    // Cornice and rooftop kit.
    B.box("m_white_trim", w + 0.6, 0.6, d + 0.6, x, top + 0.3, z);
    const kit = 1 + Math.floor(rnd() * 3);
    for (let k = 0; k < kit; k++) B.box("m_white_trim", 1.6 + rnd() * 2, 1.2 + rnd(), 1.6 + rnd() * 2, x + (rnd() - 0.5) * (w - 3), top + 1.1, z + (rnd() - 0.5) * (d - 3));
    if (floors > 15) B.box("m_road_paint", 0.15, 6, 0.15, x, top + 3.6, z);
  }

  /** Power cut (live-ops substation trip): street lamps, windows and screens go dark. */
  blackout = false;

  update(t: number, night: number, hour = 12) {
    if (this.blackout) night = 0;
    this.lampMat.color.setScalar(0.25 + night * 2.4);
    this.amenities.update(t, night);
    this.heritage.update(t, night, hour);
    this.home.update(t, night);
    const dt = this.lastT < 0 ? 0 : Math.min(0.25, Math.max(0, t - this.lastT));
    this.lastT = t;
    this.golf.update(dt, t, night);
    this.library.update(dt, night);
    this.meadow.update(dt, night, this.camPos);
    this.arcade.update(dt, night, this.camPos);
  }
  private lastT = -1;
}
