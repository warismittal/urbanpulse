/**
 * The window seat on the heritage train, built in 3D around the viewer rather
 * than painted on the screen: varnished teak panelling with real grain, a
 * deep window reveal with a brass frame and sash bar, slightly smudged glass
 * that catches reflections, heavy velvet curtains in folds with cord
 * tie-backs, a valance, a table with a glass of water and the morning paper,
 * and a brass wall lamp that lights the compartment after dark.
 *
 * Built in eye space (viewer at the origin looking down −z) and moved with the
 * seat each frame.
 */
import * as THREE from "three";
import { canvasTexture } from "./parts";

const W = 1.08; // window opening
const H = 0.76;
const CY = 0.02; // window centre height relative to the eye
const DZ = -0.92; // inner face of the wall

function roundedRect(s: THREE.Shape | THREE.Path, cx: number, cy: number, w: number, h: number, r: number) {
  const x = cx - w / 2, y = cy - h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
}

/** Teak: warm base, long grain lines, darker streaks and pores. */
function teak() {
  const t = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = "#6b3a1f";
    g.fillRect(0, 0, w, h);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 220; i++) {
      const y0 = rnd() * h, amp = 2 + rnd() * 6, f = 0.005 + rnd() * 0.01, ph = rnd() * 6;
      g.strokeStyle = rnd() < 0.5 ? `rgba(40,18,6,${0.08 + rnd() * 0.2})` : `rgba(160,95,50,${0.05 + rnd() * 0.12})`;
      g.lineWidth = 0.6 + rnd() * 2.2;
      g.beginPath();
      for (let x = 0; x <= w; x += 8) {
        const y = y0 + Math.sin(x * f + ph) * amp + Math.sin(x * f * 3.1 + ph) * amp * 0.3;
        if (x === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
    }
    for (let i = 0; i < 2500; i++) {
      g.fillStyle = `rgba(30,12,4,${0.15 + rnd() * 0.25})`;
      g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 0.6);
    }
  });
  if (t) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
  }
  return t;
}

/** Faint fingerprints and dried rain spots on the glass (alpha). */
function smudges() {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = "#0a0a0a";
    g.fillRect(0, 0, w, h);
    let seed = 3;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 90; i++) {
      const x = rnd() * w, y = rnd() * h, r = 2 + rnd() * 10;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(255,255,255,${0.06 + rnd() * 0.1})`);
      gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // A soft diagonal reflection band.
    const band = g.createLinearGradient(0, 0, w, h);
    band.addColorStop(0.3, "rgba(255,255,255,0)");
    band.addColorStop(0.42, "rgba(255,255,255,0.09)");
    band.addColorStop(0.5, "rgba(255,255,255,0)");
    g.fillStyle = band;
    g.fillRect(0, 0, w, h);
  });
}

function newspaper() {
  return canvasTexture(512, 640, (g, w, h) => {
    g.fillStyle = "#e9e4d6";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#1d1d1d";
    g.font = "bold 46px 'Playfair Display', Georgia, serif";
    g.textAlign = "center";
    g.fillText("The UrbanPulse Times", w / 2, 62);
    g.fillRect(24, 78, w - 48, 3);
    g.font = "13px Georgia, serif";
    g.fillText("TUESDAY · NEW TOWN EDITION · ₹5", w / 2, 98);
    g.fillRect(24, 106, w - 48, 1);
    g.textAlign = "left";
    g.font = "bold 30px Georgia, serif";
    g.fillText("Museum gate opens to", 24, 150);
    g.fillText("record crowds", 24, 184);
    g.fillStyle = "#8b8b86";
    g.fillRect(24, 200, 280, 170); // photo
    g.fillStyle = "#6f6f6a";
    g.fillRect(24, 300, 280, 70);
    let seed = 11;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const col = (x: number, y0: number, y1: number, cw: number) => {
      for (let y = y0; y < y1; y += 9) {
        g.fillStyle = `rgba(30,30,30,${0.5 + rnd() * 0.3})`;
        g.fillRect(x, y, cw * (y % 63 === 0 ? 0.6 : 0.85 + rnd() * 0.15), 3);
      }
    };
    col(318, 200, 620, 170);
    col(24, 384, 620, 130);
    col(166, 384, 620, 130);
  });
}

export class Carriage {
  group = new THREE.Group();
  private lamp: THREE.PointLight;
  private shade: THREE.MeshStandardMaterial;

  constructor() {
    const g = this.group;
    g.visible = false;
    const grain = teak();
    const wood = new THREE.MeshStandardMaterial({ color: "#c08a64", map: grain, roughness: 0.38, metalness: 0 });
    if (grain) grain.repeat.set(1.6, 1.6);
    const woodDark = new THREE.MeshStandardMaterial({ color: "#7a5236", map: grain, roughness: 0.45 });
    const brass = new THREE.MeshStandardMaterial({ color: "#b8955c", metalness: 1, roughness: 0.3 });
    const seal = new THREE.MeshStandardMaterial({ color: "#121212", roughness: 0.7 });

    // Wall with the window cut out, deep enough to show a reveal.
    const wall = new THREE.Shape();
    wall.moveTo(-2.4, -1.6);
    wall.lineTo(2.4, -1.6);
    wall.lineTo(2.4, 1.6);
    wall.lineTo(-2.4, 1.6);
    wall.lineTo(-2.4, -1.6);
    const hole = new THREE.Path();
    roundedRect(hole, 0, CY, W, H, 0.1);
    wall.holes.push(hole);
    const wg = new THREE.ExtrudeGeometry(wall, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 10 });
    wg.translate(0, 0, DZ - 0.16);
    g.add(new THREE.Mesh(wg, wood));

    // Raised panel mouldings and a dado rail.
    const strip = (w: number, h: number, x: number, y: number, m = woodDark, d = 0.025) => {
      const s = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      s.position.set(x, y, DZ + d / 2 + 0.002);
      g.add(s);
    };
    strip(4.6, 0.05, 0, -0.52, brass, 0.02);
    for (const sx of [-1, 1]) {
      strip(0.035, 0.95, sx * 0.9, CY, woodDark);
      strip(0.035, 0.95, sx * 1.55, CY, woodDark);
      strip(0.65, 0.035, sx * 1.225, CY + 0.46, woodDark);
      strip(0.65, 0.035, sx * 1.225, CY - 0.46, woodDark);
    }

    // Brass window frame (a rounded ring), black seal in the reveal, and the sash bar.
    const ring = new THREE.Shape();
    roundedRect(ring, 0, CY, W + 0.07, H + 0.07, 0.13);
    const inner = new THREE.Path();
    roundedRect(inner, 0, CY, W - 0.02, H - 0.02, 0.09);
    ring.holes.push(inner);
    const rg = new THREE.ExtrudeGeometry(ring, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 12 });
    rg.translate(0, 0, DZ + 0.004);
    g.add(new THREE.Mesh(rg, brass));
    const sealRing = new THREE.Shape();
    roundedRect(sealRing, 0, CY, W - 0.01, H - 0.01, 0.095);
    const sealHole = new THREE.Path();
    roundedRect(sealHole, 0, CY, W - 0.05, H - 0.05, 0.08);
    sealRing.holes.push(sealHole);
    const sg = new THREE.ExtrudeGeometry(sealRing, { depth: 0.02, bevelEnabled: false, curveSegments: 12 });
    sg.translate(0, 0, DZ - 0.1);
    g.add(new THREE.Mesh(sg, seal));
    const sash = new THREE.Mesh(new THREE.BoxGeometry(W - 0.04, 0.032, 0.03), brass);
    sash.position.set(0, CY + H / 2 - 0.2, DZ - 0.085);
    g.add(sash);
    const catchM = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.03), brass);
    catchM.position.set(0, CY + H / 2 - 0.2, DZ - 0.065);
    g.add(catchM);

    // Glass: nearly clear, slightly green at grazing angles, with smudges.
    const smudge = smudges();
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(W - 0.04, H - 0.04),
      new THREE.MeshStandardMaterial({ color: "#d9ece4", transparent: true, opacity: smudge ? 1 : 0.08, alphaMap: smudge ?? null, roughness: 0.05, metalness: 0.0, depthWrite: false }),
    );
    glass.position.set(0, CY, DZ - 0.1);
    g.add(glass);

    // Table under the window, brass nosing; a glass of water and the paper.
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.038, 0.46), wood);
    table.position.set(0, -0.37, DZ + 0.23);
    g.add(table);
    const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.3, 10), brass);
    nose.rotation.z = Math.PI / 2;
    nose.position.set(0, -0.352, DZ + 0.46);
    g.add(nose);
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.3), woodDark);
    bracket.position.set(0, -0.5, DZ + 0.15);
    g.add(bracket);
    const cup = new THREE.Mesh(
      new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(0.03, 0), new THREE.Vector2(0.034, 0.005), new THREE.Vector2(0.04, 0.11), new THREE.Vector2(0.038, 0.11), new THREE.Vector2(0.032, 0.008), new THREE.Vector2(0, 0.008)], 28),
      new THREE.MeshPhysicalMaterial({ color: "#ffffff", transparent: true, opacity: 0.22, roughness: 0.03, metalness: 0, clearcoat: 1, depthWrite: false }),
    );
    cup.position.set(0.34, -0.351, DZ + 0.24);
    g.add(cup);
    const water = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.031, 0.07, 24), new THREE.MeshPhysicalMaterial({ color: "#bcd8e0", transparent: true, opacity: 0.35, roughness: 0.02, depthWrite: false }));
    water.position.set(0.34, -0.31, DZ + 0.24);
    g.add(water);
    const ptex = newspaper();
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.33), new THREE.MeshStandardMaterial({ color: "#ffffff", map: ptex ?? null, roughness: 0.92 }));
    paper.rotation.set(-Math.PI / 2, 0, 0.35);
    paper.position.set(-0.28, -0.3495, DZ + 0.25);
    g.add(paper);

    // Velvet curtains: real folds, gathered to the tie-back.
    const velvet = new THREE.MeshPhysicalMaterial({ color: "#5c1418", roughness: 0.9, sheen: 1, sheenColor: new THREE.Color("#c2566a"), sheenRoughness: 0.45, side: THREE.DoubleSide });
    for (const sx of [-1, 1]) {
      const cw = 0.46, ch = 1.15, geo = new THREE.PlaneGeometry(cw, ch, 48, 30);
      const p = geo.getAttribute("position");
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i);
        const u = x / cw + 0.5; // 0 at the window edge … 1 at the wall side (mirrored below)
        const v = y / ch + 0.5;
        // Gathered at the tie-back (v≈0.38): pull the cloth toward the wall side.
        const gather = Math.exp(-((v - 0.38) ** 2) / 0.02) * 0.45;
        const nx = x - gather * (u - 1) * cw * 0.55;
        const fold = Math.sin(u * Math.PI * 9 + v * 0.6) * 0.022 * (1 - gather * 0.6) + Math.sin(u * Math.PI * 21) * 0.004;
        p.setXYZ(i, nx, y, fold);
      }
      geo.computeVertexNormals();
      const c = new THREE.Mesh(geo, velvet);
      c.scale.x = sx;
      c.position.set(sx * (W / 2 + 0.16), CY - 0.04, DZ + 0.06);
      g.add(c);
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.011, 8, 24), new THREE.MeshStandardMaterial({ color: "#c9a24f", metalness: 0.6, roughness: 0.45 }));
      tie.position.set(sx * (W / 2 + 0.3), CY - 0.18, DZ + 0.09);
      tie.scale.set(1.4, 0.7, 1);
      g.add(tie);
      const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.08, 10), tie.material);
      tassel.position.set(sx * (W / 2 + 0.39), CY - 0.26, DZ + 0.1);
      g.add(tassel);
    }
    // Valance and curtain rail.
    const val = new THREE.Mesh(new THREE.BoxGeometry(W + 1.1, 0.13, 0.08), woodDark);
    val.position.set(0, CY + H / 2 + 0.14, DZ + 0.06);
    g.add(val);
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, W + 1.1, 10), brass);
    rail.rotation.z = Math.PI / 2;
    rail.position.set(0, CY + H / 2 + 0.07, DZ + 0.11);
    g.add(rail);

    // Brass wall lamp with a frosted tulip shade (lights the compartment at night).
    this.shade = new THREE.MeshStandardMaterial({ color: "#f6e6c4", roughness: 0.6, emissive: "#ffcf8a", emissiveIntensity: 0.2, transparent: true, opacity: 0.92 });
    const lampX = -(W / 2 + 0.2);
    // Mounted on a short brass post that stands proud of the curtain.
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 8), brass);
    arm.rotation.x = Math.PI / 2;
    arm.position.set(lampX, CY + 0.3, DZ + 0.15);
    g.add(arm);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.012, 16), brass);
    plate.rotation.x = Math.PI / 2;
    plate.position.set(lampX, CY + 0.3, DZ + 0.075);
    g.add(plate);
    const shade = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0.012, 0), new THREE.Vector2(0.05, 0.02), new THREE.Vector2(0.06, 0.07), new THREE.Vector2(0.05, 0.1)], 24), this.shade);
    shade.position.set(lampX, CY + 0.25, DZ + 0.23);
    g.add(shade);
    this.lamp = new THREE.PointLight("#ffc37a", 0, 3.2, 2);
    this.lamp.position.set(lampX, CY + 0.3, DZ + 0.26);
    g.add(this.lamp);
  }

  /** Night (0–1) turns the wall lamp up. */
  setNight(night: number) {
    this.lamp.intensity = 0.15 + night * 1.6;
    this.shade.emissiveIntensity = 0.2 + night * 2.2;
  }
}
