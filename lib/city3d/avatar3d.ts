/**
 * The visitor's character: a jointed figure about 1.78 m tall, with a hips →
 * spine → chest → neck → head chain, arms and legs in two segments, and
 * procedural motion (idle breathing, walk and run cycles, jump, wave, dance,
 * sitting, driving and riding poses) blended smoothly between states.
 *
 * Style: dark hair and a short beard, sunglasses, a brown leather jacket over
 * a dark tee, jeans, white sneakers and a steel watch. The same rig cast in
 * bronze is the statue in Central Park.
 */
import * as THREE from "three";

export type AvatarState = "idle" | "walk" | "run" | "jump" | "wave" | "dance" | "sit" | "drive" | "bike" | "pockets" | "phone";

export interface AvatarLook {
  skin: string;
  hair: string;
  beard: string;
  jacket: string;
  tee: string;
  jeans: string;
  shoes: string;
  sole: string;
}

const DEFAULT_LOOK: AvatarLook = { skin: "#c38a63", hair: "#18120e", beard: "#231913", jacket: "#5b3b26", tee: "#1f2228", jeans: "#2e3f5c", shoes: "#ecebe6", sole: "#b9b4ab" };

type Joint = THREE.Object3D;
interface Pose {
  [joint: string]: [number, number, number];
}

/** Capsule along -y from the joint (a limb hanging down), radius r, length l. */
function limb(r: number, l: number, mat: THREE.Material, rTop = r) {
  const g = new THREE.CylinderGeometry(rTop, r, l, 14, 1);
  g.translate(0, -l / 2, 0);
  const capT = new THREE.SphereGeometry(rTop, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const capB = new THREE.SphereGeometry(r, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  capB.translate(0, -l, 0);
  const grp = new THREE.Group();
  for (const geo of [g, capT, capB]) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    grp.add(m);
  }
  return grp;
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  return m;
}

export class Avatar {
  root = new THREE.Group();
  state: AvatarState = "idle";
  private j: Record<string, Joint> = {};
  private head!: THREE.Group;
  private phase = 0;
  private t = 0;
  private hipY = 0.98;

  constructor(opts: { look?: Partial<AvatarLook>; material?: THREE.Material } = {}) {
    const look = { ...DEFAULT_LOOK, ...opts.look };
    const one = opts.material;
    const M = (color: string, rough: number, metal = 0) => one ?? new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    const skin = M(look.skin, 0.55);
    const hair = M(look.hair, 0.9);
    const beard = M(look.beard, 0.95);
    const leather = M(look.jacket, 0.42, 0.12);
    const leatherDark = M("#3e2818", 0.5, 0.1);
    const tee = M(look.tee, 0.9);
    const denim = M(look.jeans, 0.85);
    const shoe = M(look.shoes, 0.6);
    const sole = M(look.sole, 0.8);
    const lens = M("#0b0d10", 0.08, 0.7);
    const frame = M("#c9a25a", 0.3, 0.9);
    const steel = M("#c8ccd0", 0.25, 0.95);
    const zip = M("#b8a57a", 0.35, 0.8);

    const J = (name: string, parent: THREE.Object3D, x: number, y: number, z: number) => {
      const o = new THREE.Group();
      o.name = name;
      o.position.set(x, y, z);
      parent.add(o);
      this.j[name] = o;
      return o;
    };

    // Pelvis and legs.
    const hips = J("hips", this.root, 0, this.hipY, 0);
    hips.add(mesh(new THREE.SphereGeometry(0.17, 18, 12), denim, 0, -0.02, 0, 1.0, 0.62, 0.74));
    hips.add(mesh(new THREE.CylinderGeometry(0.168, 0.17, 0.05, 18), leatherDark, 0, 0.06, 0, 1, 1, 0.75)); // belt
    for (const s of [-1, 1]) {
      const side = s < 0 ? "L" : "R";
      const thigh = J("thigh" + side, hips, s * 0.095, -0.04, 0);
      thigh.add(limb(0.064, 0.4, denim, 0.082));
      const shin = J("shin" + side, thigh, 0, -0.44, 0);
      shin.add(limb(0.05, 0.39, denim, 0.06));
      const foot = J("foot" + side, shin, 0, -0.43, 0);
      foot.add(mesh(new THREE.BoxGeometry(0.105, 0.075, 0.27), shoe, 0, -0.035, 0.055));
      foot.add(mesh(new THREE.SphereGeometry(0.055, 12, 8), shoe, 0, -0.03, 0.17, 0.95, 0.65, 0.9));
      foot.add(mesh(new THREE.BoxGeometry(0.11, 0.03, 0.3), sole, 0, -0.072, 0.06));
      foot.add(mesh(new THREE.BoxGeometry(0.108, 0.02, 0.1), leatherDark, 0, -0.03, 0.06)); // laces strip
    }

    // Spine, chest (leather jacket over a tee), neck, head.
    const spine = J("spine", hips, 0, 0.08, 0);
    spine.add(mesh(new THREE.CylinderGeometry(0.155, 0.165, 0.26, 20), leather, 0, 0.1, 0, 1.12, 1, 0.78));
    spine.add(mesh(new THREE.CylinderGeometry(0.168, 0.17, 0.05, 20), leatherDark, 0, -0.03, 0, 1.12, 1, 0.8)); // jacket hem band
    const chest = J("chest", spine, 0, 0.24, 0);
    chest.add(mesh(new THREE.SphereGeometry(0.2, 22, 16), leather, 0, 0.1, 0, 1.08, 0.95, 0.68));
    chest.add(mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.2, 22), leather, 0, 0.02, 0, 1.08, 1, 0.7));
    chest.add(mesh(new THREE.BoxGeometry(0.11, 0.3, 0.02), tee, 0, 0.12, 0.128)); // open front shows the tee
    chest.add(mesh(new THREE.BoxGeometry(0.012, 0.42, 0.012), zip, 0.06, 0.02, 0.13));
    chest.add(mesh(new THREE.BoxGeometry(0.012, 0.42, 0.012), zip, -0.06, 0.02, 0.13));
    for (const s of [-1, 1]) chest.add(mesh(new THREE.BoxGeometry(0.008, 0.11, 0.01), zip, s * 0.11, -0.04, 0.125, 1, 1, 1)); // pocket zips
    const collar = mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.09, 18, 1, true), leather, 0, 0.3, -0.005);
    (collar.material as THREE.Material).side = THREE.DoubleSide;
    chest.add(collar);
    const neck = J("neck", chest, 0, 0.29, 0);
    neck.add(mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.1, 14), skin, 0, 0.04, 0));
    const head = J("head", neck, 0, 0.1, 0.005) as THREE.Group;
    this.head = new THREE.Group();
    head.add(this.head);
    const H = this.head;
    H.add(mesh(new THREE.SphereGeometry(0.1, 26, 20), skin, 0, 0.07, 0, 0.9, 1.12, 1.0)); // skull/face
    H.add(mesh(new THREE.SphereGeometry(0.075, 18, 12), skin, 0, 0.02, 0.025, 0.95, 0.8, 1.0)); // jaw
    H.add(mesh(new THREE.SphereGeometry(0.078, 18, 12, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58), beard, 0, 0.022, 0.03, 0.97, 0.86, 1.04)); // short beard
    H.add(mesh(new THREE.BoxGeometry(0.05, 0.008, 0.012), beard, 0, 0.052, 0.098)); // moustache
    H.add(mesh(new THREE.SphereGeometry(0.104, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), hair, 0, 0.095, -0.006, 0.93, 0.85, 1.04)); // hair
    H.add(mesh(new THREE.SphereGeometry(0.06, 14, 10), hair, 0, 0.17, 0.035, 1.25, 0.55, 1.0)); // quiff
    H.add(mesh(new THREE.ConeGeometry(0.014, 0.04, 8), skin, 0, 0.075, 0.103, 1, 1, 1).rotateX(Math.PI / 2 + 0.3)); // nose
    for (const s of [-1, 1]) {
      H.add(mesh(new THREE.SphereGeometry(0.022, 10, 8), skin, s * 0.089, 0.07, -0.005, 0.5, 1, 0.8)); // ears
      H.add(mesh(new THREE.BoxGeometry(0.038, 0.006, 0.01), hair, s * 0.032, 0.122, 0.092)); // brows
      H.add(mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.006, 16).rotateX(Math.PI / 2), lens, s * 0.034, 0.098, 0.1, 1.15, 1, 0.85)); // lenses
      H.add(mesh(new THREE.TorusGeometry(0.022, 0.0025, 4, 18), frame, s * 0.034, 0.098, 0.102, 1.15, 0.85, 1));
      H.add(mesh(new THREE.BoxGeometry(0.003, 0.003, 0.1), frame, s * 0.083, 0.1, 0.05)); // temples
    }
    H.add(mesh(new THREE.BoxGeometry(0.02, 0.003, 0.003), frame, 0, 0.104, 0.104));

    // Arms.
    for (const s of [-1, 1]) {
      const side = s < 0 ? "L" : "R";
      const sh = J("shoulder" + side, chest, s * 0.2, 0.2, -0.01);
      sh.add(mesh(new THREE.SphereGeometry(0.07, 14, 10), leather, 0, 0, 0));
      const up = J("arm" + side, sh, 0, 0, 0);
      up.add(limb(0.052, 0.27, leather, 0.06));
      const fore = J("fore" + side, up, 0, -0.3, 0);
      fore.add(limb(0.044, 0.23, leather, 0.05));
      fore.add(mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.04, 14), leatherDark, 0, -0.24, 0)); // cuff
      if (s < 0) {
        fore.add(mesh(new THREE.CylinderGeometry(0.041, 0.041, 0.024, 16), steel, 0, -0.27, 0)); // watch strap
        fore.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.012, 16).rotateZ(Math.PI / 2), steel, -0.04, -0.27, 0));
      }
      const hand = J("hand" + side, fore, 0, -0.27, 0);
      hand.add(mesh(new THREE.BoxGeometry(0.075, 0.085, 0.032), skin, 0, -0.05, 0.004));
      hand.add(mesh(new THREE.BoxGeometry(0.07, 0.06, 0.028), skin, 0, -0.11, 0.008));
      hand.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.055, 8), skin, s * 0.04, -0.06, 0.02).rotateZ(s * 0.5)); // thumb
    }
    this.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).receiveShadow = false;
    });
  }

  /** Hide the head (for first-person views). */
  set headVisible(v: boolean) {
    this.head.visible = v;
  }

  /** Jump straight to a state (no blend), e.g. for the statue. */
  hold(state: AvatarState) {
    this.state = state;
    this.apply(this.target(state, 0), 1);
  }

  /**
   * Advance the animation. speed is ground speed (m/s); air is true while
   * jumping or falling.
   */
  update(dt: number, state: AvatarState, speed = 0) {
    this.t += dt;
    this.state = state;
    const stride = state === "run" ? 2.6 : 1.45;
    if (state === "walk" || state === "run") this.phase += ((speed * dt) / stride) * Math.PI * 2;
    this.apply(this.target(state, speed), 1 - Math.exp(-dt * 12));
  }

  private apply(p: Pose, k: number) {
    for (const name in this.j) {
      const o = this.j[name];
      const r = p[name] ?? [0, 0, 0];
      o.rotation.x += (r[0] - o.rotation.x) * k;
      o.rotation.y += (r[1] - o.rotation.y) * k;
      o.rotation.z += (r[2] - o.rotation.z) * k;
    }
    const hy = p.__hipY?.[1] ?? this.hipY;
    const hips = this.j.hips;
    hips.position.y += (hy - hips.position.y) * k;
    hips.position.z += ((p.__hipY?.[2] ?? 0) - hips.position.z) * k;
  }

  /** Joint rotations for a state (radians, x/y/z per joint). */
  private target(state: AvatarState, speed: number): Pose {
    const t = this.t, φ = this.phase;
    const breathe = Math.sin(t * 1.6) * 0.025;
    const p: Pose = {
      hips: [0, Math.sin(t * 0.4) * 0.03, Math.sin(t * 0.5) * 0.015],
      spine: [breathe * 0.5, 0, 0],
      chest: [breathe, 0, 0],
      neck: [0, 0, 0],
      head: [Math.sin(t * 0.3) * 0.04, Math.sin(t * 0.23) * 0.35 * Math.max(0, Math.sin(t * 0.11)), 0],
      armL: [0.02, 0, 0.09],
      armR: [0.02, 0, -0.09],
      foreL: [-0.18, 0, 0],
      foreR: [-0.18, 0, 0],
      handL: [0, 0, 0],
      handR: [0, 0, 0],
      thighL: [0, 0, 0.02],
      thighR: [0, 0, -0.02],
      shinL: [0.04, 0, 0],
      shinR: [0.04, 0, 0],
      footL: [-0.04, 0, 0],
      footR: [-0.04, 0, 0],
      __hipY: [0, this.hipY, 0],
    };
    switch (state) {
      case "walk":
      case "run": {
        const run = state === "run";
        const A = run ? 0.78 : 0.48;
        const s = Math.sin(φ), c = Math.cos(φ);
        p.thighL = [-A * s, 0, 0.02];
        p.thighR = [A * s, 0, -0.02];
        p.shinL = [0.08 + (run ? 1.5 : 0.95) * Math.max(0, c) ** 1.4, 0, 0];
        p.shinR = [0.08 + (run ? 1.5 : 0.95) * Math.max(0, -c) ** 1.4, 0, 0];
        p.footL = [-0.25 * s - 0.1, 0, 0];
        p.footR = [0.25 * s - 0.1, 0, 0];
        p.armL = [A * 0.85 * s, 0, 0.1];
        p.armR = [-A * 0.85 * s, 0, -0.1];
        p.foreL = [run ? -1.35 : -0.3 - 0.25 * Math.max(0, -s), 0, 0];
        p.foreR = [run ? -1.35 : -0.3 - 0.25 * Math.max(0, s), 0, 0];
        p.hips = [0, -s * 0.1, 0];
        p.chest = [run ? 0.18 : 0.04, s * 0.14, 0];
        p.spine = [run ? 0.12 : 0.02, 0, 0];
        p.head = [run ? -0.2 : -0.04, -s * 0.06, 0];
        p.__hipY = [0, this.hipY - (run ? 0.06 : 0.015) + Math.abs(Math.cos(φ)) * (run ? 0.06 : 0.025) - (run ? 0 : 0.01), 0];
        void speed;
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
      case "wave": {
        p.armR = [0, 0, -2.75];
        p.foreR = [0, 0, -0.35 + Math.sin(t * 9) * 0.45];
        p.handR = [0, 0, Math.sin(t * 9) * 0.2];
        p.head = [0.05, -0.15, 0];
        p.chest = [0, -0.1, 0.04];
        break;
      }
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
        p.__hipY = [0, this.hipY - 0.1 + Math.abs(b) * 0.05, 0];
        break;
      }
      case "sit":
        p.thighL = [-1.5, 0, 0.12];
        p.thighR = [-1.5, 0, -0.12];
        p.shinL = [1.9, 0, 0];
        p.shinR = [1.6, 0, 0];
        p.footL = [-0.3, 0, 0];
        p.footR = [-0.1, 0, 0];
        p.armL = [-0.35, 0, 0.25];
        p.armR = [-0.35, 0, -0.25];
        p.foreL = [-0.9, 0, 0];
        p.foreR = [-0.9, 0, 0];
        p.chest = [0.1, 0, 0];
        p.__hipY = [0, 0.16, -0.05];
        break;
      case "drive":
        p.thighL = [-1.4, 0, 0.08];
        p.thighR = [-1.4, 0, -0.08];
        p.shinL = [1.05, 0, 0];
        p.shinR = [1.05, 0, 0];
        p.footL = [-0.4, 0, 0];
        p.footR = [-0.4, 0, 0];
        p.spine = [-0.18, 0, 0];
        p.chest = [-0.05, 0, 0];
        p.armL = [-1.05, 0, 0.18];
        p.armR = [-1.05, 0, -0.18];
        p.foreL = [-0.55, 0, 0];
        p.foreR = [-0.55, 0, 0];
        p.head = [0.12, Math.sin(t * 0.35) * 0.12, 0];
        p.hips = [0, 0, 0];
        break;
      case "bike":
        p.thighL = [-1.1, 0, 0.18];
        p.thighR = [-1.1, 0, -0.18];
        p.shinL = [1.75, 0, 0];
        p.shinR = [1.75, 0, 0];
        p.footL = [-0.5, 0, 0];
        p.footR = [-0.5, 0, 0];
        p.spine = [0.45, 0, 0];
        p.chest = [0.35, 0, 0];
        p.armL = [-1.25, 0, 0.22];
        p.armR = [-1.25, 0, -0.22];
        p.foreL = [-0.35, 0, 0];
        p.foreR = [-0.35, 0, 0];
        p.head = [-0.55, 0, 0];
        p.hips = [0, 0, 0];
        break;
      case "pockets":
        p.thighL = [0, 0, 0.13];
        p.thighR = [0, 0, -0.13];
        p.footL = [0, -0.2, -0.13];
        p.footR = [0, 0.2, 0.13];
        p.shinL = [0.02, 0, 0];
        p.shinR = [0.02, 0, 0];
        p.armL = [0.12, 0, 0.32];
        p.armR = [0.12, 0, -0.32];
        p.foreL = [-0.75, 0, -0.32];
        p.foreR = [-0.75, 0, 0.32];
        p.chest = [-0.03, 0, 0];
        p.head = [-0.06, 0, 0];
        p.hips = [0, 0, 0];
        break;
      case "phone":
        p.armR = [-0.35, 0, -0.12];
        p.foreR = [-2.1, 0.3, 0];
        p.head = [0.28, -0.05, 0];
        break;
    }
    return p;
  }
}
