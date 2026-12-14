/**
 * Taking over vehicles: what every road vehicle in the city is like to drive.
 *
 * Each profile says how a vehicle handles (top speed, acceleration, steering lock, its size for
 * collisions), where the driver sits, where the first-person camera goes, where the steering
 * wheel is, how far back the chase camera sits, and whether it has beacons and a siren.
 *
 * Profiles are derived from the traffic fleet's sizes, with hand-tuned numbers for the vehicles
 * that need them (the bus, the school van, the scooter, the emergency units, the golf cart).
 * The ride controller and the friends link both read them, so a friend sees you in the same
 * bus you took, with you in the driver's seat.
 */
import * as THREE from "three";
import { VEHICLES, buildVehicle, type VehicleType } from "./vehicles";

export type TakeType = VehicleType | "ambulance" | "fire" | "police" | "cart";

export interface TakeSpec {
  vmax: number;
  boost: number;
  accel: number;
  lock: number;
  /** Half width (side collision probes). */
  half: number;
  /** Centre to front bumper. */
  nose: number;
  /** Radius other traffic keeps from you. */
  r: number;
  wheelbase: number;
  /** Base engine pitch (Hz). */
  sound: number;
}

export interface TakeProfile {
  type: TakeType;
  label: string;
  icon: string;
  spec: TakeSpec;
  /** Where the driver's avatar root sits, in the vehicle's frame. */
  seat: [number, number, number];
  /** First-person eye, in the vehicle's frame. */
  eye: [number, number, number];
  /** Steering wheel (null: handlebars, nothing to add). */
  wheel: { pos: [number, number, number]; rx: number; r: number } | null;
  /** Chase camera distance behind and height above. */
  chase: { back: number; high: number };
  pose: "drive" | "bike";
  /** Add the furnished car cabin (seats, dash) — only for car-sized bodies. */
  cabin: boolean;
  /** Roof beacons (height, z) for vehicles with a siren. */
  beacons?: { y: number; z: number; w: number };
  /** Step out this far to the side. */
  exit: number;
}

export const TAKE_LABEL: Record<string, string> = {
  hatch: "hatchback", sedan: "sedan", suv: "SUV", ev: "electric car", sports: "sports car", pickup: "pickup",
  van: "Grabito van", coffeevan: "Lofi Coffee van", cashvan: "VARWIX van", servicevan: "Ideociety van",
  coupe: "coupé", wagon: "estate", jeep: "jeep", taxi: "taxi", schoolvan: "school van", scooter: "delivery scooter", patrol: "patrol car",
  bus: "city bus", ambulance: "ambulance", fire: "fire engine", police: "police car", cart: "golf cart",
};
const ICON: Record<string, string> = {
  bus: "🚌", scooter: "🛵", schoolvan: "🚐", van: "🚚", coffeevan: "🚚", cashvan: "🚚", servicevan: "🚚", pickup: "🛻", taxi: "🚕",
  patrol: "🚓", police: "🚓", ambulance: "🚑", fire: "🚒", sports: "🏎️", coupe: "🏎️", jeep: "🚙", suv: "🚙", cart: "🛺",
};

/** Handling per type: [vmax, boost, accel, lock] (m/s, m/s, m/s², rad). */
const FEEL: Partial<Record<TakeType, [number, number, number, number]>> = {
  hatch: [24, 31, 5.0, 0.6], sedan: [26, 34, 4.8, 0.55], suv: [25, 32, 4.4, 0.5], ev: [28, 38, 7.5, 0.55],
  sports: [34, 45, 7.4, 0.58], coupe: [32, 43, 6.8, 0.56], wagon: [25, 32, 4.6, 0.54], jeep: [22, 28, 4.4, 0.6],
  taxi: [25, 33, 4.8, 0.56], pickup: [23, 30, 4.0, 0.5], van: [22, 28, 3.6, 0.5], coffeevan: [22, 28, 3.6, 0.5],
  cashvan: [22, 28, 3.6, 0.5], servicevan: [22, 28, 3.6, 0.5], schoolvan: [20, 25, 3.0, 0.48], patrol: [30, 41, 6.2, 0.56],
  police: [30, 41, 6.2, 0.56], ambulance: [24, 31, 3.8, 0.5], fire: [19, 24, 2.6, 0.45], bus: [16, 20, 2.1, 0.5],
  scooter: [17, 22, 4.2, 0.6], cart: [7, 9, 3.4, 0.75],
};

const SIZE: Partial<Record<TakeType, [number, number]>> = { ambulance: [5.6, 2.1], fire: [7.6, 2.4], police: [4.6, 1.85], cart: [2.5, 1.24] };

const cache = new Map<string, TakeProfile>();

/** The profile for any vehicle you can take over. */
export function takeProfile(type: TakeType): TakeProfile {
  const hit = cache.get(type);
  if (hit) return hit;
  const vs = VEHICLES.find((v) => v.type === type);
  const [l, w] = SIZE[type] ?? (vs ? [vs.length, vs.width] : [4.4, 1.85]);
  const f = FEEL[type] ?? [24, 31, 4.6, 0.55];
  const spec: TakeSpec = { vmax: f[0], boost: f[1], accel: f[2], lock: f[3], half: w / 2 - 0.12, nose: l / 2, r: Math.max(2.2, l / 2), wheelbase: l * 0.6, sound: 55 };
  // Ordinary car: the seat and wheel your own car uses, moved over for wider bodies.
  const sx = -Math.min(0.48, w / 2 - 0.5);
  // A touch higher than your own low supercar, so feet stay inside the floor of everyday cars.
  let seat: [number, number, number] = [sx, -0.44, -0.42];
  let wheel: TakeProfile["wheel"] = { pos: [sx, 0.96, 0.2], rx: -0.45, r: 0.17 };
  let chase = { back: 6.2, high: 2.1 };
  let pose: TakeProfile["pose"] = "drive";
  let cabin = true;
  let beacons: TakeProfile["beacons"];
  const tall = (y: number, z: number, back: number, high: number) => {
    seat = [sx, y, z];
    wheel = { pos: [sx, y + 1.4, z + 0.62], rx: -0.75, r: 0.2 };
    chase = { back, high };
    cabin = false;
  };
  switch (type) {
    case "bus":
      seat = [-0.75, 0.28, l / 2 - 1.45];
      wheel = { pos: [-0.75, 1.62, l / 2 - 0.88], rx: -1.0, r: 0.25 };
      chase = { back: 12.5, high: 4.4 };
      cabin = false;
      Object.assign(spec, { sound: 28, r: 5.6 });
      break;
    case "schoolvan":
      tall(-0.15, l / 2 - 1.9, 8, 3);
      spec.sound = 38;
      break;
    case "van":
    case "coffeevan":
    case "cashvan":
    case "servicevan":
      tall(-0.2, 0.85, 7.6, 2.9);
      spec.sound = 40;
      break;
    case "pickup":
      tall(-0.3, 0.2, 7, 2.5);
      spec.sound = 42;
      break;
    case "ambulance":
      tall(-0.12, l / 2 - 1.35, 8.2, 3.1);
      beacons = { y: 2.55, z: 0.9, w: 0.6 };
      spec.sound = 40;
      break;
    case "fire":
      tall(0.05, l / 2 - 1.2, 10.5, 3.8);
      beacons = { y: 2.75, z: 2.6, w: 0.6 };
      spec.sound = 30;
      break;
    case "patrol":
    case "police":
      beacons = { y: type === "patrol" ? 1.7 : 1.55, z: type === "patrol" ? -0.15 : -0.1, w: 0.55 };
      spec.sound = 60;
      break;
    case "suv":
    case "jeep":
      seat = [sx, -0.32, -0.35];
      wheel = { pos: [sx, 1.08, 0.27], rx: -0.5, r: 0.18 };
      chase = { back: 6.6, high: 2.4 };
      break;
    case "sports":
    case "coupe":
      spec.sound = 70;
      break;
    case "ev":
      spec.sound = 90;
      break;
    case "scooter":
      seat = [0, -0.08, -0.22];
      wheel = null;
      chase = { back: 4.4, high: 1.9 };
      pose = "bike";
      cabin = false;
      Object.assign(spec, { half: 0.32, nose: 0.95, r: 1.2, wheelbase: 1.3, sound: 95 });
      break;
    case "cart":
      seat = [-0.25, -0.06, -0.1];
      wheel = { pos: [-0.25, 1.22, 0.42], rx: -0.9, r: 0.17 };
      chase = { back: 5.2, high: 2 };
      cabin = false;
      Object.assign(spec, { half: 0.62, nose: 1.25, r: 1.4, wheelbase: 1.6, sound: 30 });
      break;
  }
  // The eye sits 1.68 m above the seat root, a hand's width forward (bikes: up on the bars).
  const eye: [number, number, number] = pose === "bike" ? [0, seat[1] + 1.64, seat[2] + 0.5] : [seat[0], seat[1] + 1.68, seat[2] + 0.12];
  const p: TakeProfile = {
    type,
    label: TAKE_LABEL[type] ?? type,
    icon: ICON[type] ?? "🚗",
    spec,
    seat,
    eye,
    wheel,
    chase,
    pose,
    cabin,
    beacons,
    exit: w / 2 + 0.8,
  };
  cache.set(type, p);
  return p;
}

const UNIT_PAINT: Record<string, string> = { fire: "#c8261e", police: "#1d3f8f", ambulance: "#f4f4f0" };

/**
 * Build a drivable copy of a vehicle: body (with your paint), lamps, livery decal and, for
 * vehicles with a siren, a pair of beacons named "beacon-a"/"beacon-b".
 * The scooter is built without its baked-in delivery rider — you're the rider now.
 */
export function buildDrivable(type: Exclude<TakeType, "cart">, color?: THREE.ColorRepresentation) {
  const geo = buildVehicle(type, { rider: false });
  const obj = new THREE.Group();
  const paint = color ?? UNIT_PAINT[type] ?? "#ffffff";
  const body = new THREE.Mesh(geo.body, new THREE.MeshPhysicalMaterial({ vertexColors: true, color: paint, roughness: 0.32, metalness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.15 }));
  body.castShadow = true;
  const lamps = new THREE.Mesh(geo.lights, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  lamps.name = "lamps";
  obj.add(body, lamps);
  if (geo.decal && typeof document !== "undefined") {
    const cv = document.createElement("canvas");
    cv.width = geo.decal.w;
    cv.height = geo.decal.h;
    const ctx = cv.getContext("2d");
    if (ctx) geo.decal.draw(ctx, cv.width, cv.height);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    obj.add(new THREE.Mesh(geo.decal.geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 })));
  }
  const b = takeProfile(type).beacons;
  if (b) {
    const mk = (name: string, c: THREE.Color, x: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.2, 0.3), new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
      m.position.set(x, b.y, b.z);
      m.name = name;
      m.visible = false;
      return m;
    };
    // Bright (HDR) colours so bloom makes them glow. No point light: adding a light to the scene
    // would make every material recompile, a visible hitch.
    const ba = mk("beacon-a", new THREE.Color(4, 0.3, 0.3), -0.33), bb = mk("beacon-b", new THREE.Color(0.3, 0.8, 4), 0.33);
    obj.add(ba, bb);
    obj.userData.beacons = { a: ba, b: bb };
  }
  return obj;
}

/** Flash a vehicle's beacons (or switch them off). */
export function flashBeacons(obj: THREE.Object3D, on: boolean, t: number) {
  const B = obj.userData.beacons as { a: THREE.Object3D; b: THREE.Object3D } | undefined;
  if (!B) return;
  const ph = Math.floor(t * 6) % 2 === 0;
  B.a.visible = on && ph;
  B.b.visible = on && !ph;
}

/**
 * The marker over the vehicle you'd take over: a ring on the road and a bobbing chevron.
 * Sky blue for "walk up and jump in", amber for "swap from your car on the move".
 */
export function takeMarker() {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: "#5ad1ff", transparent: true, opacity: 0.85, toneMapped: false, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1, 1.18, 40).rotateX(-Math.PI / 2), mat);
  ring.position.y = 0.08;
  ring.name = "ring";
  const chev = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.55, 4).rotateX(Math.PI), mat);
  chev.name = "chev";
  g.add(ring, chev);
  g.visible = false;
  g.renderOrder = 5;
  return { group: g, mat, ring, chev };
}
