/**
 * New Town's purpose-built blocks: Harbour Square Mall, the Azure Bay and
 * Seabreeze hotels, Mount Litera International School, Little Steps Playway, Greenleaf
 * plant nursery, a sports park and extras for Central Park — plus the
 * district's advertising: rooftop and roadside billboards, an LED wall,
 * lamp-post banners and bus shelters. All brands are fictional.
 */
import * as THREE from "three";
import { at, canvasTexture, person, seated, tint, type Part, vmat } from "./parts";
import { adBeauty, adCafe, adFood, adGym, adLatte } from "./scenery3d";
import { buildVehicle, mergeParts } from "./vehicles";
import { Avatar } from "./avatar3d";
import { SportsGames } from "./sports3d";
import { adArtWeek, adCleanAir, adLofi, adVarwix } from "./artads";

/** Parts batched per city material name (built into palette-driven meshes by the district). */
export class MatBatch {
  parts = new Map<string, Part[]>();
  add(mat: string, g: Part) {
    let list = this.parts.get(mat);
    if (!list) this.parts.set(mat, (list = []));
    list.push(g);
  }
  box(mat: string, w: number, h: number, d: number, x: number, y: number, z: number) {
    this.add(mat, tint(at(new THREE.BoxGeometry(w, h, d), x, y, z), "#ffffff"));
  }
}

export interface Rect { x0: number; x1: number; z0: number; z1: number }
export interface AmenityBlocks { mall: Rect; hotel: Rect; inn: Rect; school: Rect; playway: Rect; nursery: Rect; sports: Rect; park: Rect }
export interface AmenityCtx {
  B: MatBatch;
  rnd: () => number;
  tree: (x: number, z: number, s?: number) => void;
  building: (x: number, z: number, w: number, d: number, floors: number, style: string) => void;
}
/** A lamp post that can carry a banner: post position and the arm's direction. */
export interface LampSpot { x: number; z: number; ox: number; oz: number }

type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;

const F_COND = "'Anton', 'Bebas Neue', Impact, 'Arial Narrow', sans-serif";
const F_BEBAS = "'Bebas Neue', 'Anton', Impact, sans-serif";
const F_SCRIPT = "'Great Vibes', 'Snell Roundhand', 'Brush Script MT', cursive";
const F_SERIF = "'Playfair Display', Georgia, serif";
const F_SANS = "Inter, Helvetica, Arial, sans-serif";
const F_ROUND = "'Arial Rounded MT Bold', 'Nunito', Inter, Helvetica, sans-serif";

/** Draw in a fixed design space, stretched to the canvas. */
const fit = (draw: Draw, bw: number, bh: number): Draw => (c, w, h) => {
  c.save();
  c.scale(w / bw, h / bh);
  draw(c, bw, bh);
  c.restore();
};

/* ================================================================ ad art */

const adMallSale: Draw = fit((c) => {
  c.fillStyle = "#d7182a";
  c.fillRect(0, 0, 1024, 480);
  c.fillStyle = "#ffd23f";
  c.beginPath();
  c.moveTo(640, 0);
  c.lineTo(1024, 0);
  c.lineTo(1024, 480);
  c.lineTo(520, 480);
  c.closePath();
  c.fill();
  const bag = (x: number, y: number, w: number, h: number, col: string, ink: string, label: string) => {
    c.fillStyle = "rgba(0,0,0,0.18)";
    c.fillRect(x + 10, y + 10, w, h);
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
    c.strokeStyle = col;
    c.lineWidth = 9;
    c.beginPath();
    c.arc(x + w / 2, y, w * 0.26, Math.PI, 0);
    c.stroke();
    c.fillStyle = ink;
    c.font = `${Math.round(w * 0.3)}px ${F_COND}`;
    c.textAlign = "center";
    c.fillText(label, x + w / 2, y + h * 0.58);
  };
  bag(690, 210, 130, 200, "#111111", "#ffd23f", "HS");
  bag(800, 250, 110, 165, "#ffffff", "#d7182a", "50%");
  bag(880, 180, 120, 230, "#d7182a", "#ffffff", "SALE");
  c.textAlign = "left";
  c.fillStyle = "#ffffff";
  c.font = `52px ${F_COND}`;
  c.fillText("END OF SEASON", 52, 92);
  c.font = `200px ${F_COND}`;
  c.fillText("SALE", 44, 290);
  c.fillStyle = "#ffd23f";
  c.font = `64px ${F_COND}`;
  c.fillText("UP TO 60% OFF", 52, 368);
  c.fillStyle = "#ffffff";
  c.font = `600 30px ${F_SANS}`;
  c.fillText("HARBOUR SQUARE  ·  12 – 31 DEC", 54, 430);
}, 1024, 480);

const adMallInfo: Draw = fit((c) => {
  const g = c.createLinearGradient(0, 0, 1024, 480);
  g.addColorStop(0, "#14213d");
  g.addColorStop(1, "#283c6b");
  c.fillStyle = g;
  c.fillRect(0, 0, 1024, 480);
  c.strokeStyle = "#f4b942";
  c.lineWidth = 6;
  c.strokeRect(26, 26, 972, 428);
  c.fillStyle = "#f4b942";
  c.textAlign = "center";
  c.font = `700 74px ${F_SERIF}`;
  c.fillText("Harbour Square", 512, 130);
  c.fillStyle = "#ffffff";
  c.font = `600 26px ${F_SANS}`;
  c.fillText("S H O P   ·   D I N E   ·   P L A Y", 512, 178);
  const items: [string, string][] = [["120+", "BRANDS"], ["6", "SCREEN CINEMA"], ["40", "FOOD COURT OUTLETS"], ["1", "KIDS ZONE"]];
  items.forEach(([n, l], i) => {
    const x = 150 + i * 242;
    c.fillStyle = "#f4b942";
    c.font = `92px ${F_COND}`;
    c.fillText(n, x, 315);
    c.fillStyle = "#dfe6f5";
    c.font = `600 20px ${F_SANS}`;
    c.fillText(l, x, 352);
  });
  c.fillStyle = "#9fb0d3";
  c.font = `24px ${F_SANS}`;
  c.fillText("open daily 10 am – 11 pm  ·  free parking", 512, 420);
}, 1024, 480);

/** Ideociety — smart residential society platform (Waris's project). */
const adIdeociety: Draw = fit((c) => {
  const g = c.createLinearGradient(0, 0, 0, 480);
  g.addColorStop(0, "#0d1b3d");
  g.addColorStop(1, "#14476b");
  c.fillStyle = g;
  c.fillRect(0, 0, 1024, 480);
  // A ring of society towers with lit windows, and a garden in front.
  const towers: [number, number, number][] = [[60, 120, 250], [150, 95, 300], [235, 120, 230], [330, 100, 280]];
  for (const [x, w, h] of towers) {
    c.fillStyle = "#1f3d66";
    c.fillRect(x, 430 - h, w, h);
    c.fillStyle = "#2c5a8c";
    c.fillRect(x, 430 - h, 10, h);
    for (let y = 430 - h + 14; y < 420; y += 22) for (let xx = x + 16; xx < x + w - 12; xx += 20) {
      c.fillStyle = (xx * 7 + y * 3) % 5 < 3 ? "#ffd98a" : "#35567f";
      c.fillRect(xx, y, 11, 12);
    }
  }
  c.fillStyle = "#2f8a5a";
  c.fillRect(0, 430, 460, 50);
  for (let k = 0; k < 9; k++) {
    c.fillStyle = "#3fae6c";
    c.beginPath();
    c.arc(20 + k * 52, 432, 20, Math.PI, 0);
    c.fill();
  }
  // Wordmark and features.
  c.fillStyle = "#5fe3c6";
  c.beginPath();
  c.arc(520, 108, 26, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#0d1b3d";
  c.beginPath();
  c.moveTo(505, 116);
  c.lineTo(520, 96);
  c.lineTo(535, 116);
  c.closePath();
  c.fill();
  c.fillStyle = "#ffffff";
  c.textAlign = "left";
  c.font = `96px ${F_BEBAS}`;
  c.fillText("IDEOCIETY", 560, 140);
  c.fillStyle = "#5fe3c6";
  c.font = `italic 600 40px ${F_SANS}`;
  c.fillText("your society, smarter.", 502, 210);
  c.fillStyle = "#cfe0f2";
  c.font = `600 26px ${F_SANS}`;
  ["visitor passes  ·  maintenance  ·  notices", "amenity booking  ·  AI helpdesk", "one app for every resident"].forEach((t, i) => c.fillText(t, 504, 280 + i * 42));
  c.fillStyle = "#5fe3c6";
  c.font = `600 24px ${F_SANS}`;
  c.fillText("ideociety.vercel.app", 504, 430);
}, 1024, 480);

/** Grabito — food delivery (Waris's project): forest green, cream wordmark, orange leaf and fork, gold arc. */
const adGrabito: Draw = fit((c) => {
  c.fillStyle = "#123d2b";
  c.fillRect(0, 0, 1024, 480);
  c.strokeStyle = "#d8a93f";
  c.lineWidth = 6;
  c.beginPath();
  c.arc(700, 520, 430, Math.PI * 1.08, Math.PI * 1.92);
  c.stroke();
  // Delivery scooter with an insulated food box.
  const sx = 120, sy = 360;
  c.fillStyle = "#141414";
  for (const x of [sx, sx + 210]) {
    c.beginPath();
    c.arc(x, sy, 38, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#9aa3ab";
    c.beginPath();
    c.arc(x, sy, 15, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#141414";
  }
  c.fillStyle = "#f08a24";
  c.beginPath();
  c.moveTo(sx - 30, sy - 30);
  c.lineTo(sx + 150, sy - 30);
  c.quadraticCurveTo(sx + 200, sy - 30, sx + 230, sy - 70);
  c.lineTo(sx + 250, sy - 150);
  c.lineTo(sx + 225, sy - 150);
  c.lineTo(sx + 195, sy - 70);
  c.lineTo(sx + 40, sy - 70);
  c.closePath();
  c.fill();
  c.fillStyle = "#f3e9d2";
  c.fillRect(sx - 40, sy - 200, 130, 115);
  c.fillStyle = "#123d2b";
  c.font = `34px ${F_COND}`;
  c.textAlign = "center";
  c.fillText("G", sx + 25, sy - 128);
  // Rider.
  c.fillStyle = "#f08a24";
  c.beginPath();
  c.roundRect(sx + 95, sy - 190, 70, 110, 20);
  c.fill();
  c.fillStyle = "#1d1d1f";
  c.beginPath();
  c.arc(sx + 132, sy - 215, 32, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#2b2b2b";
  c.fillRect(sx + 110, sy - 85, 26, 60);
  // Wordmark: cream "Grabito", orange leaf on the i, orange fork underline.
  c.fillStyle = "#f3e9d2";
  c.textAlign = "left";
  c.font = `700 120px ${F_SERIF}`;
  c.fillText("Grabito", 450, 210);
  c.fillStyle = "#f08a24";
  c.beginPath();
  c.ellipse(757, 112, 9, 20, 0.6, 0, Math.PI * 2);
  c.fill();
  c.fillRect(455, 232, 330, 7);
  for (let k = 0; k < 4; k++) c.fillRect(785 + k * 11, 214, 5, 25);
  c.fillStyle = "#d8a93f";
  c.font = `italic 44px ${F_SCRIPT}`;
  c.fillText("Grab the goodness", 460, 300);
  c.fillStyle = "#f3e9d2";
  c.font = `600 26px ${F_SANS}`;
  c.fillText("biryani · momos · pizza · dosa — delivered hot", 460, 360);
  c.fillStyle = "#f08a24";
  c.font = `700 28px ${F_SANS}`;
  c.fillText("order on the Grabito app", 460, 420);
}, 1024, 480);

const adJuice: Draw = fit((c) => {
  c.fillStyle = "#ff8a1f";
  c.fillRect(0, 0, 1024, 480);
  const slice = (x: number, y: number, r: number) => {
    c.fillStyle = "#fff3d6";
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#ffb020";
    c.beginPath();
    c.arc(x, y, r * 0.88, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "#fff3d6";
    c.lineWidth = r * 0.06;
    for (let k = 0; k < 8; k++) {
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos((k * Math.PI) / 4) * r * 0.88, y + Math.sin((k * Math.PI) / 4) * r * 0.88);
      c.stroke();
    }
  };
  slice(820, 120, 110);
  slice(960, 360, 90);
  slice(700, 400, 70);
  // Bottle.
  c.fillStyle = "#ffffff";
  c.beginPath();
  c.roundRect(560, 120, 120, 300, 26);
  c.fill();
  c.fillRect(592, 84, 56, 44);
  c.fillStyle = "#ff8a1f";
  c.fillRect(560, 230, 120, 110);
  c.fillStyle = "#ffffff";
  c.font = `46px ${F_COND}`;
  c.textAlign = "center";
  c.fillText("SIP.", 620, 300);
  c.textAlign = "left";
  c.fillStyle = "#ffffff";
  c.font = `200px ${F_COND}`;
  c.fillText("SIP.", 50, 250);
  c.fillStyle = "#5a2400";
  c.font = `600 40px ${F_SANS}`;
  c.fillText("cold-pressed. no sugar.", 56, 320);
  c.font = `28px ${F_SANS}`;
  c.fillText("orange · mosambi · beet-carrot", 56, 372);
}, 1024, 480);

const adSchool: Draw = fit((c) => {
  const g = c.createLinearGradient(0, 0, 0, 480);
  g.addColorStop(0, "#8fd3ff");
  g.addColorStop(1, "#d9f1ff");
  c.fillStyle = g;
  c.fillRect(0, 0, 1024, 480);
  c.fillStyle = "#7cc06b";
  c.fillRect(0, 400, 1024, 80);
  // Three children with school bags.
  const kid = (x: number, s: number, shirt: string, bag: string) => {
    c.fillStyle = "#23306b";
    c.fillRect(x - 18 * s, 400 - 70 * s, 14 * s, 70 * s);
    c.fillRect(x + 4 * s, 400 - 70 * s, 14 * s, 70 * s);
    c.fillStyle = bag;
    c.beginPath();
    c.roundRect(x - 40 * s, 400 - 160 * s, 30 * s, 70 * s, 8 * s);
    c.fill();
    c.fillStyle = shirt;
    c.beginPath();
    c.roundRect(x - 26 * s, 400 - 170 * s, 52 * s, 104 * s, 14 * s);
    c.fill();
    c.fillStyle = "#c98d63";
    c.beginPath();
    c.arc(x, 400 - 196 * s, 26 * s, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#2b1d14";
    c.beginPath();
    c.arc(x, 400 - 204 * s, 26 * s, Math.PI, 0);
    c.fill();
  };
  kid(110, 1.1, "#ffffff", "#e24a3b");
  kid(210, 0.95, "#ffffff", "#2f7de1");
  kid(300, 1.2, "#ffffff", "#f2b84b");
  // Pencil.
  c.save();
  c.translate(860, 110);
  c.rotate(0.5);
  c.fillStyle = "#f6c02c";
  c.fillRect(-120, -16, 220, 32);
  c.fillStyle = "#f4d4b0";
  c.beginPath();
  c.moveTo(100, -16);
  c.lineTo(140, 0);
  c.lineTo(100, 16);
  c.fill();
  c.fillStyle = "#e88aa0";
  c.fillRect(-150, -16, 30, 32);
  c.restore();
  c.textAlign = "left";
  c.fillStyle = "#1c2a6b";
  c.font = `96px ${F_COND}`;
  c.fillText("ADMISSIONS", 410, 150);
  c.fillText("OPEN", 410, 250);
  c.fillStyle = "#e24a3b";
  c.font = `64px ${F_COND}`;
  c.fillText("2027–28", 640, 250);
  c.fillStyle = "#1c2a6b";
  c.font = `600 30px ${F_SANS}`;
  c.fillText("Nursery to Class XII  ·  CBSE", 414, 305);
  c.font = `26px ${F_SANS}`;
  c.fillText("Mount Litera International School", 414, 350);
}, 1024, 480);

const adNursery: Draw = fit((c) => {
  c.fillStyle = "#17402a";
  c.fillRect(0, 0, 1024, 480);
  const leaf = (x: number, y: number, r: number, rot: number, col: string) => {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(0, 0, r, r * 0.8, 0, 0, Math.PI * 2);
    c.fill();
    // Monstera slits.
    c.strokeStyle = "#17402a";
    c.lineWidth = r * 0.07;
    for (let k = -3; k <= 3; k++) {
      if (k === 0) continue;
      c.beginPath();
      c.moveTo(r * 0.15 * Math.sign(k), k * r * 0.18);
      c.lineTo(r * Math.sign(k), k * r * 0.25);
      c.stroke();
    }
    c.strokeStyle = "rgba(255,255,255,0.25)";
    c.lineWidth = r * 0.03;
    c.beginPath();
    c.moveTo(0, -r * 0.8);
    c.lineTo(0, r * 0.8);
    c.stroke();
    c.restore();
  };
  leaf(110, 380, 170, 0.6, "#2f8a4c");
  leaf(260, 90, 120, -0.9, "#3ea35c");
  leaf(940, 410, 150, -0.5, "#2f8a4c");
  leaf(900, 60, 90, 0.8, "#4cb86a");
  c.fillStyle = "#f4efe2";
  c.textAlign = "center";
  c.font = `700 104px ${F_SERIF}`;
  c.fillText("Greenleaf", 560, 210);
  c.fillStyle = "#b9e3a2";
  c.font = `italic 46px ${F_SCRIPT}`;
  c.fillText("bring nature home", 560, 280);
  c.fillStyle = "#f4efe2";
  c.font = `600 26px ${F_SANS}`;
  c.fillText("P L A N T S   ·   P O T S   ·   S E E D S   ·   L A N D S C A P I N G", 560, 360);
  c.font = `24px ${F_SANS}`;
  c.fillStyle = "#b9e3a2";
  c.fillText("Greenleaf Nursery, New Town seafront", 560, 410);
}, 1024, 480);

/** A name sign: background, text, optional accent. */
function signArt(text: string, bg: string, fg: string, font: string, sub?: string, accent?: string): Draw {
  return (c, w, h) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    if (accent) {
      c.fillStyle = accent;
      c.fillRect(0, h - h * 0.08, w, h * 0.08);
      c.fillRect(0, 0, w, h * 0.04);
    }
    c.fillStyle = fg;
    c.textAlign = "center";
    c.textBaseline = "middle";
    let size = h * (sub ? 0.5 : 0.62);
    c.font = font.replace("@", `${size}px`);
    while (c.measureText(text).width > w * 0.92 && size > 8) {
      size *= 0.94;
      c.font = font.replace("@", `${size}px`);
    }
    c.fillText(text, w / 2, sub ? h * 0.4 : h * 0.53);
    if (sub) {
      c.globalAlpha = 0.85;
      c.font = `600 ${h * 0.17}px ${F_SANS}`;
      c.fillText(sub, w / 2, h * 0.78);
      c.globalAlpha = 1;
    }
  };
}

const playwaySign: Draw = (c, w, h) => {
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, w, h);
  const cols = ["#e24a3b", "#f28c28", "#f2c230", "#5cb85c", "#2f8ee1", "#7d4fa3"];
  cols.forEach((col, i) => {
    c.strokeStyle = col;
    c.lineWidth = h * 0.045;
    c.beginPath();
    c.arc(h * 0.62, h * 0.86, h * (0.62 - i * 0.055), Math.PI, 0);
    c.stroke();
  });
  const word = "Little Steps";
  c.font = `900 ${h * 0.4}px ${F_ROUND}`;
  c.textBaseline = "alphabetic";
  let x = h * 1.36;
  for (let i = 0; i < word.length; i++) {
    c.fillStyle = word[i] === " " ? "#fff" : cols[i % cols.length];
    c.fillText(word[i], x, h * 0.56);
    x += c.measureText(word[i]).width;
  }
  c.fillStyle = "#4a3f6b";
  c.font = `700 ${h * 0.13}px ${F_SANS}`;
  c.fillText("PLAYWAY & DAYCARE  ·  play · learn · grow", h * 1.4, h * 0.82);
};

const banner = (top: string, big: string, bottom: string, bg: string, fg: string, accent: string): Draw => (c, w, h) => {
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);
  c.fillStyle = accent;
  c.beginPath();
  c.arc(w / 2, h * 0.36, w * 0.32, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = fg;
  c.textAlign = "center";
  c.font = `600 ${w * 0.11}px ${F_SANS}`;
  c.fillText(top, w / 2, h * 0.12);
  big.split(" ").forEach((wd, i) => {
    let size = w * 0.36;
    c.font = `${size}px ${F_COND}`;
    while (c.measureText(wd).width > w * 0.9 && size > 10) c.font = `${(size *= 0.93)}px ${F_COND}`;
    c.fillText(wd, w / 2, h * 0.62 + i * w * 0.36);
  });
  c.font = `600 ${w * 0.09}px ${F_SANS}`;
  c.fillText(bottom, w / 2, h * 0.94);
};

/* ============================================================ amenities */

const steelCol = "#3a3f45";

export class Amenities {
  group = new THREE.Group();
  /** Solid meshes for ride collisions. */
  meshes: THREE.Mesh[] = [];
  private C: Part[] = [];
  private lit: THREE.MeshStandardMaterial[] = [];
  private screens: { mat: THREE.MeshStandardMaterial; ads: (THREE.Texture | null)[]; i: number; phase: number }[] = [];
  private anims: ((t: number) => void)[] = [];
  /** Live basketball, tennis and the school kick-about. */
  games = new SportsGames();
  private tex = new Map<Draw, THREE.Texture | null>();
  private glass = new THREE.MeshStandardMaterial({ color: "#e4f6f2", transparent: true, opacity: 0.32, roughness: 0.08, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false });
  private waterMat = new THREE.MeshStandardMaterial({ color: "#39b7dc", roughness: 0.06, metalness: 0.15 });
  private clock = 0;
  private last = -1;

  constructor(private ctx: AmenityCtx, blocks: AmenityBlocks, lampSpots: LampSpot[]) {
    this.mall(blocks.mall);
    this.azureBay(blocks.hotel);
    this.seabreeze(blocks.inn);
    this.school(blocks.school);
    this.playway(blocks.playway);
    this.nursery(blocks.nursery);
    this.sports(blocks.sports);
    this.parkExtras(blocks.park);
    this.roadside(lampSpots);
    this.group.add(this.games.group);

    const solid = new THREE.Mesh(mergeParts(this.C), vmat(0.7, 0.08));
    solid.castShadow = true;
    solid.receiveShadow = true;
    this.group.add(solid);
    this.meshes.push(solid);
  }

  /* ---------------------------------------------------------- helpers */

  private box(w: number, h: number, d: number, x: number, y: number, z: number, c: THREE.ColorRepresentation) {
    this.C.push(tint(at(new THREE.BoxGeometry(w, h, d), x, y, z), c));
  }
  private cyl(rt: number, rb: number, h: number, x: number, y: number, z: number, c: THREE.ColorRepresentation, seg = 10) {
    this.C.push(tint(at(new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z), c));
  }
  /** Push a geometry built around the origin, rotated about y then moved. */
  private put(g: THREE.BufferGeometry, c: THREE.ColorRepresentation, x: number, y: number, z: number, ry = 0) {
    if (ry) g.rotateY(ry);
    this.C.push(tint(at(g, x, y, z), c));
  }
  private texture(draw: Draw, w: number, h: number) {
    if (!this.tex.has(draw)) this.tex.set(draw, canvasTexture(w, h, draw));
    return this.tex.get(draw)!;
  }
  private litMat(t: THREE.Texture | null, fallback: string, boost = 1) {
    const m = new THREE.MeshStandardMaterial({ map: t, color: t ? "#ffffff" : fallback, emissive: "#ffffff", emissiveMap: t, emissiveIntensity: t ? 0.3 : 0, roughness: 0.55 });
    m.userData.boost = boost;
    this.lit.push(m);
    return m;
  }
  /** A lit poster plane facing direction ry (0 = +z). */
  private poster(t: THREE.Texture | null, fallback: string, w: number, h: number, x: number, y: number, z: number, ry: number, boost = 1, mat?: THREE.MeshStandardMaterial) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat ?? this.litMat(t, fallback, boost));
    p.position.set(x, y, z);
    p.rotation.y = ry;
    this.group.add(p);
    return p;
  }
  private people(list: [number, number, number, string, number?][]) {
    for (const [x, y, z, shirt, s = 1.6] of list) {
      const g = person(shirt);
      g.scale(s, s, s);
      this.C.push(at(g, x, y, z));
    }
  }
  private car(type: "sedan" | "suv" | "hatch" | "ev" | "bus", paint: string, x: number, y: number, z: number, ry: number) {
    const geo = buildVehicle(type);
    const m = new THREE.Mesh(geo.body, new THREE.MeshStandardMaterial({ vertexColors: true, color: paint, roughness: 0.35, metalness: 0.4 }));
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.castShadow = true;
    this.group.add(m);
    this.meshes.push(m);
  }
  private bench(x: number, y: number, z: number, ry: number) {
    const parts = [
      tint(at(new THREE.BoxGeometry(1.8, 0.08, 0.45), 0, 0.45, 0), "#9a6b43"),
      tint(at(new THREE.BoxGeometry(1.8, 0.4, 0.06), 0, 0.72, -0.22), "#9a6b43"),
      tint(at(new THREE.BoxGeometry(0.08, 0.45, 0.45), -0.8, 0.22, 0), steelCol),
      tint(at(new THREE.BoxGeometry(0.08, 0.45, 0.45), 0.8, 0.22, 0), steelCol),
    ];
    this.put(mergeParts(parts), "#ffffff", x, y, z, ry);
  }
  private planter(x: number, y: number, z: number, s = 1) {
    this.box(1.2 * s, 0.6 * s, 1.2 * s, x, y + 0.3 * s, z, "#8b8f93");
    this.C.push(tint(at(new THREE.SphereGeometry(0.62 * s, 8, 6), x, y + 0.95 * s, z), "#3f7d3a"));
  }
  private umbrella(x: number, y: number, z: number, col: string) {
    this.cyl(0.04, 0.04, 2.3, x, y + 1.15, z, "#dddddd", 5);
    this.C.push(tint(at(new THREE.ConeGeometry(1.3, 0.5, 8), x, y + 2.35, z), col));
  }
  private lounger(x: number, y: number, z: number, ry: number) {
    const back = new THREE.BoxGeometry(0.65, 0.06, 0.7);
    back.rotateX(-0.7);
    const parts = [tint(at(new THREE.BoxGeometry(0.65, 0.08, 1.3), 0, 0.3, 0.2), "#ffffff"), tint(at(back, 0, 0.5, -0.65), "#ffffff"), tint(at(new THREE.BoxGeometry(0.6, 0.26, 0.06), 0, 0.13, 0.75), "#c8c8c8")];
    this.put(mergeParts(parts), "#ffffff", x, y, z, ry);
  }
  private palm(x: number, y: number, z: number, h = 7) {
    const a = this.ctx.rnd() * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
    const bend = (i: number) => 0.05 * i * i;
    for (let i = 0; i < 6; i++) this.cyl(0.2 - i * 0.015, 0.23 - i * 0.015, h / 6 + 0.1, x + dx * bend(i), y + (i + 0.5) * (h / 6), z + dz * bend(i), "#8a6a48", 7);
    const tx = x + dx * bend(6), tz = z + dz * bend(6), ty = y + h;
    for (let k = 0; k < 8; k++) {
      const f = new THREE.BoxGeometry(0.55, 0.05, 3.0);
      f.translate(0, 0, 1.5);
      f.rotateX(0.5 + (k % 2) * 0.2);
      f.rotateY((k * Math.PI * 2) / 8 + a);
      this.C.push(tint(at(f, tx, ty, tz), k % 2 ? "#3f8f3d" : "#4ea54a"));
    }
    for (let k = 0; k < 3; k++) this.C.push(tint(at(new THREE.SphereGeometry(0.17, 6, 5), tx + Math.cos(k * 2) * 0.25, ty - 0.25, tz + Math.sin(k * 2) * 0.25), "#6b4a2a"));
  }
  /** Shop front on a wall facing ry: glass, striped awning and a lit name plate. */
  private shop(x: number, z: number, ry: number, name: string, bg: string, fg: string, awnA: string, awnB: string, y0 = 0.25) {
    const nx = Math.sin(ry), nz = Math.cos(ry);
    const glass = new THREE.BoxGeometry(4.0, 3.2, 0.2);
    glass.translate(0, y0 + 1.75, 0.1);
    glass.rotateY(ry);
    this.ctx.B.add("m_glass", tint(at(glass, x, 0, z), "#fff"));
    const frame = new THREE.BoxGeometry(4.3, 0.25, 0.3);
    frame.translate(0, y0 + 3.45, 0.15);
    this.put(frame, "#2b2f34", x, 0, z, ry);
    for (let k = 0; k < 5; k++) {
      const s = new THREE.BoxGeometry(0.88, 0.08, 1.5);
      s.rotateX(0.35);
      s.translate(-1.76 + k * 0.88, y0 + 3.75, 0.75);
      this.put(s, k % 2 ? awnA : awnB, x, 0, z, ry);
    }
    const t = this.texture(signArt(name, bg, fg, `@ ${F_COND}`), 512, 96);
    this.poster(t, bg, 3.6, 0.68, x + nx * 0.2, y0 + 4.45, z + nz * 0.2, ry, 1.2);
  }
  /** Billboard on a single pole, double sided. */
  private unipole(x: number, z: number, ry: number, front: Draw, back: Draw, H = 11, w = 10) {
    const h = w * (480 / 1024);
    const nx = Math.sin(ry), nz = Math.cos(ry);
    this.cyl(0.42, 0.6, H - h / 2 + 0.3, x, (H - h / 2 + 0.3) / 2, z, "#4a5058", 12);
    const frame = new THREE.BoxGeometry(w + 0.5, h + 0.5, 0.45);
    this.put(frame, "#22262b", x, H, z, ry);
    const walk = new THREE.BoxGeometry(w, 0.1, 1.2);
    walk.translate(0, 0, 0.6);
    this.put(walk, steelCol, x, H - h / 2 - 0.35, z, ry);
    for (let k = 0; k < 4; k++) {
      const arm = new THREE.BoxGeometry(0.12, 0.12, 1.1);
      arm.translate(-w / 2 + 1.25 + k * ((w - 2.5) / 3), 0, 0.85);
      this.put(arm, "#ffe8b8", x, H - h / 2 - 0.15, z, ry);
    }
    this.poster(this.texture(front, 1024, 480), "#888", w, h, x + nx * 0.24, H, z + nz * 0.24, ry);
    this.poster(this.texture(back, 1024, 480), "#888", w, h, x - nx * 0.24, H, z - nz * 0.24, ry + Math.PI);
  }
  /** Name board standing on two posts (a gate or roof sign), facing ry. */
  private board(draw: Draw, tw: number, th: number, x: number, y: number, z: number, w: number, ry: number, posts: string | null = steelCol, back: string = "#1d2026", boost = 1.4) {
    const h = w * (th / tw);
    const nx = Math.sin(ry), nz = Math.cos(ry);
    this.put(new THREE.BoxGeometry(w + 0.3, h + 0.3, 0.25), back, x, y, z, ry);
    if (posts) {
      for (const s of [-1, 1]) {
        const p = new THREE.BoxGeometry(0.25, y - h / 2, 0.25);
        p.translate(s * (w / 2 - 0.4), (y - h / 2) / 2, 0);
        this.put(p, posts, x, 0, z, ry);
      }
    }
    return this.poster(this.texture(draw, tw, th), back, w, h, x + nx * 0.14, y, z + nz * 0.14, ry, boost);
  }

  /* --------------------------------------------------- Harbour Square */

  private mall(r: Rect) {
    const { B } = this.ctx;
    const cx = (r.x0 + r.x1) / 2, w = r.x1 - r.x0;
    B.box("m_pavement", w, 0.3, r.z1 - r.z0, cx, 0.1, (r.z0 + r.z1) / 2);
    const bx0 = r.x0 + 1, bx1 = r.x1 - 1, bz0 = r.z0 + 1, front = r.z1 - 8.5;
    const bw = bx1 - bx0, bd = front - bz0, bzc = (bz0 + front) / 2, H = 15;
    B.box("m_facade_beige", bw, H, bd, cx, H / 2 + 0.2, bzc);
    B.box("m_white_trim", bw + 0.6, 1.0, bd + 0.6, cx, H + 0.6, bzc);
    for (const y of [5.4, 10.3]) B.box("m_white_trim", bw + 0.3, 0.45, bd + 0.3, cx, y, bzc);
    // Glass atrium with mullions, rising above the roof line.
    B.box("m_glass", 10, 18, 3, cx, 9.2, front + 0.5);
    for (let k = -5; k <= 5; k += 2) B.box("m_white_trim", 0.18, 18, 0.2, cx + k, 9.2, front + 2.05);
    for (const y of [5.4, 10.3, 15.2]) B.box("m_white_trim", 10.2, 0.25, 0.2, cx, y, front + 2.05);
    B.box("m_white_trim", 10.8, 0.6, 3.6, cx, 18.5, front + 0.5);
    this.box(13.4, 2.9, 0.4, cx, 20.4, front + 1.6, "#16233a");
    this.poster(this.texture(signArt("HARBOUR SQUARE", "#16233a", "#f4b942", `@ ${F_SERIF}`.replace("@", "700 @"), undefined, "#f4b942"), 1024, 200), "#16233a", 13, 2.54, cx, 20.4, front + 1.82, 0, 1.6);
    // Entrance canopy and doors.
    B.box("m_white_trim", 13, 0.4, 4, cx, 4.6, front + 4);
    for (const s of [-1, 1]) this.box(0.25, 4.4, 0.25, cx + s * 6, 2.45, front + 5.7, "#d9dde0");
    this.box(4.2, 3.0, 0.12, cx, 1.75, front + 2.1, "#1d2a33");
    // Shops either side of the atrium, and along the west face.
    const shops: [string, string, string, string, string][] = [
      ["URBAN THREADS", "#111111", "#ffffff", "#111111", "#f2f2f2"],
      ["BYTE STORE", "#1f4fd1", "#ffffff", "#1f4fd1", "#dfe8ff"],
      ["GELATO LAB", "#f7c6d4", "#7a1f3d", "#e05a84", "#ffffff"],
      ["SOLE CITY", "#f25c05", "#ffffff", "#f25c05", "#fff1e6"],
      ["PAGE & PEN", "#2f5d50", "#f4efe2", "#2f5d50", "#e9e3cf"],
      ["SPICE ROUTE", "#7a1f1f", "#ffd36b", "#7a1f1f", "#ffd36b"],
      ["TOY TOWN", "#ffd23f", "#d7182a", "#2f8ee1", "#ffd23f"],
    ];
    const fx = [bx0 + 2.3, bx0 + 6.8, bx1 - 2.3, bx1 - 6.8];
    fx.forEach((x, i) => this.shop(x, front, 0, ...shops[i]));
    [front - 4, front - 9, front - 14].forEach((z, i) => this.shop(bx0, z, -Math.PI / 2, ...shops[4 + i]));
    // LED wall (cycling) and the mall's information banner.
    for (const [x, info] of [[bx0 + 4.6, false], [bx1 - 4.6, true]] as [number, boolean][]) {
      this.box(8.8, 4.5, 0.3, x, 9.0, front + 0.3, "#15181c");
      if (info) this.poster(this.texture(adMallInfo, 1024, 480), "#14213d", 8.2, 3.85, x, 9.0, front + 0.47, 0);
      else {
        const ads = [this.texture(adMallSale, 1024, 480), this.texture(adIdeociety, 1024, 480), this.texture(adJuice, 1024, 480)];
        const m = this.litMat(ads[0], "#d7182a", 1.2);
        this.poster(null, "", 8.2, 3.85, x, 9.0, front + 0.47, 0, 1, m);
        this.screens.push({ mat: m, ads, i: 0, phase: 0 });
      }
    }
    // Vertical "MALL" blade on the north-west corner.
    const blade = this.texture((c, tw, th) => {
      c.fillStyle = "#d7182a";
      c.fillRect(0, 0, tw, th);
      c.fillStyle = "#ffffff";
      c.textAlign = "center";
      c.font = `110px ${F_COND}`;
      "MALL".split("").forEach((ch, i) => c.fillText(ch, tw / 2, 120 + i * 122));
    }, 128, 512);
    const bm = this.litMat(blade, "#d7182a", 1.4);
    const bl = new THREE.Mesh(new THREE.BoxGeometry(1.6, 6.4, 0.35), bm);
    bl.position.set(bx0 - 0.8, 9.4, front - 1.2);
    this.group.add(bl);
    // Rooftop billboard, skylight and plant.
    const ry = H + 1.1;
    const bwid = 16, bh = bwid * (480 / 1024), by = ry + 2 + bh / 2, bz = bzc - 2;
    for (let k = -2; k <= 2; k++) this.box(0.35, by + bh / 2 - ry, 0.35, cx + (k * bwid) / 4.4, (by + bh / 2 + ry) / 2, bz, steelCol);
    this.box(bwid + 0.6, bh + 0.6, 0.45, cx, by, bz, "#22262b");
    this.poster(this.texture(adGrabito, 1024, 480), "#123d2b", bwid, bh, cx, by, bz + 0.24, 0);
    this.poster(this.texture(adFood, 1024, 480), "#b9876a", bwid, bh, cx, by, bz - 0.24, Math.PI);
    B.box("m_glass", 8, 0.9, 5, cx - 7, ry + 0.4, bzc + 4);
    for (let k = 0; k < 4; k++) this.box(2.2, 1.4, 1.8, bx1 - 3 - k * 2.8, ry + 0.7, bz0 + 3, "#c9ced3");
    // Forecourt: planters, benches, a gelato cart, bollards and shoppers.
    const y = 0.25;
    for (const x of [bx0 + 1.5, bx1 - 1.5]) this.planter(x, y, r.z1 - 2.2);
    this.bench(bx0 + 5, y, r.z1 - 2.2, Math.PI);
    this.bench(bx1 - 5, y, r.z1 - 2.2, Math.PI);
    this.box(1.6, 1.0, 0.9, bx0 + 6.5, y + 0.5, front + 4.4, "#ffffff");
    this.box(1.6, 0.1, 0.9, bx0 + 6.5, y + 1.05, front + 4.4, "#f7c6d4");
    this.umbrella(bx0 + 6.5, y, front + 4.4, "#e05a84");
    for (let x = bx0 + 0.5; x <= bx1 - 0.5; x += 2.2) if (Math.abs(x - cx) > 3.5) this.cyl(0.14, 0.16, 0.8, x, y + 0.4, r.z1 - 0.6, "#c9ced3", 8);
    this.people([
      [cx - 2, y, front + 6, "#e24a3b"], [cx + 1.5, y, front + 7.2, "#2f5f9e"], [cx + 3.2, y, front + 5.3, "#f2c230"],
      [bx0 + 3, y, front + 5.8, "#7d4fa3"], [bx1 - 4, y, front + 4.6, "#2fa3a0"], [bx1 - 2.5, y, front + 6.8, "#ffffff"],
      [bx0 - 1.5, y, front - 6, "#ff7a2f"], [cx + 6, y, front + 3.6, "#3a3f4a"],
    ]);
  }

  /* --------------------------------------------------- Azure Bay hotel */

  private azureBay(r: Rect) {
    const { B } = this.ctx;
    const cx = (r.x0 + r.x1) / 2, w = r.x1 - r.x0;
    B.box("m_pavement", w, 0.3, r.z1 - r.z0, cx, 0.1, (r.z0 + r.z1) / 2);
    const pz0 = r.z0 + 1, pz1 = r.z1 - 10.5, pzc = (pz0 + pz1) / 2, pw = w - 2, pd = pz1 - pz0;
    // Two-storey podium (lobby, ballroom) with a pool deck on top.
    B.box("m_white_trim", pw, 8, pd, cx, 4.2, pzc);
    B.box("m_glass", pw + 0.1, 2.7, pd + 0.1, cx, 1.95, pzc);
    B.box("m_glass", pw + 0.1, 2.0, pd + 0.1, cx, 6.0, pzc);
    B.box("m_white_trim", pw + 0.4, 0.8, pd + 0.4, cx, 8.6, pzc);
    // Tower: glass with white balcony slabs, corner fins, a spine and a crown.
    const tw = 17, td = 12, tz = pzc - 1, floors = 16, fh = 3.2, base = 9.0, top = base + floors * fh;
    B.box("m_glass", tw, floors * fh, td, cx, base + (floors * fh) / 2, tz);
    for (let f = 0; f <= floors; f++) B.box("m_white_trim", tw + 0.6, 0.28, td + 0.6, cx, base + f * fh, tz);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box("m_white_trim", 0.7, floors * fh, 0.7, cx + sx * (tw / 2), base + (floors * fh) / 2, tz + sz * (td / 2));
    B.box("m_white_trim", 2.2, floors * fh, 0.6, cx, base + (floors * fh) / 2, tz + td / 2 + 0.3);
    B.box("m_white_trim", tw + 0.8, 0.8, td + 0.8, cx, top + 0.4, tz);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box("m_white_trim", 0.5, 5.2, 0.5, cx + sx * (tw / 2), top + 3.2, tz + sz * (td / 2));
    B.box("m_white_trim", tw + 0.8, 0.5, td + 0.8, cx, top + 5.8, tz);
    const crown = this.texture(signArt("AZURE BAY", "#0f2b3d", "#7fe3ff", `@ ${F_SERIF}`.replace("@", "700 @"), undefined, "#7fe3ff"), 1024, 200);
    for (const s of [1, -1]) {
      this.box(14.4, 2.9, 0.3, cx, top + 2.8, tz + s * (td / 2 + 0.1), "#0f2b3d");
      this.poster(crown, "#0f2b3d", 14, 2.73, cx, top + 2.8, tz + s * (td / 2 + 0.27), s > 0 ? 0 : Math.PI, 1.8);
    }
    const vblade = this.texture((c, bw, bh) => {
      c.fillStyle = "#0f2b3d";
      c.fillRect(0, 0, bw, bh);
      c.fillStyle = "#ffffff";
      c.textAlign = "center";
      c.font = `110px ${F_SERIF}`;
      "AZURE BAY".split("").forEach((ch, i) => c.fillText(ch, bw / 2, 130 + i * 140));
    }, 128, 1300);
    this.poster(vblade, "#0f2b3d", 1.8, 18.3, cx, base + 24, tz + td / 2 + 0.62, 0, 1.6);
    // Pool deck on the podium roof.
    const deckY = 9.0, px = r.x1 - 3.5;
    this.box(4.6, 0.25, 15, px, deckY + 0.12, tz, "#f2efe8");
    const pool = new THREE.Mesh(new THREE.BoxGeometry(4, 0.1, 14.4), this.waterMat);
    pool.position.set(px, deckY + 0.27, tz);
    this.group.add(pool);
    for (let k = 0; k < 5; k++) this.lounger(r.x0 + 3.5, deckY, tz - 6 + k * 3, Math.PI / 2);
    ["#ff7a2f", "#2fa3a0", "#ffffff"].forEach((c, i) => this.umbrella(r.x0 + 5.5, deckY, tz - 4.5 + i * 4.5, c));
    // Porte-cochère with the hotel's name, taxis, flags and a doorman.
    const cz = pz1 + 3;
    this.box(12, 0.5, 6, cx, 5.0, cz, "#20262c");
    this.box(12, 1.3, 0.2, cx, 5.1, cz + 3, "#20262c");
    for (const s of [-1, 1]) this.cyl(0.18, 0.18, 4.9, cx + s * 5.5, 2.7, cz + 2.6, "#c9a45c", 10);
    this.poster(this.texture(signArt("AZURE BAY HOTEL", "#20262c", "#e7c98a", `@ ${F_SERIF}`.replace("@", "600 @")), 1024, 128), "#20262c", 8, 1.0, cx, 5.1, cz + 3.12, 0, 1.6);
    this.box(3.4, 0.03, 2.2, cx, 0.27, pz1 + 1.2, "#0f4c5c");
    this.car("sedan", "#f5c518", cx - 2.6, 0.25, cz + 0.2, Math.PI / 2);
    this.car("suv", "#1d1d1f", cx + 3.2, 0.25, cz - 0.2, -Math.PI / 2);
    ["#0f2b3d", "#7fe3ff", "#ffffff"].forEach((f, i) => {
      const fx = r.x0 + 2 + i * 2;
      this.box(0.1, 7, 0.1, fx, 3.75, r.z1 - 1.2, "#d9dde0");
      this.box(1.6, 1.0, 0.05, fx + 0.85, 6.6, r.z1 - 1.2, f);
    });
    for (const x of [cx - 7.5, cx + 7.5]) this.planter(x, 0.25, pz1 + 1.2);
    this.people([[cx - 1.2, 0.25, pz1 + 1.6, "#0f2b3d"], [cx + 0.4, 0.25, cz + 1.8, "#c9a45c"], [cx + 1.6, 0.25, cz + 2.1, "#e9e4da"]]);
  }

  /* ------------------------------------------------------ Seabreeze Inn */

  private seabreeze(r: Rect) {
    const { B, building } = this.ctx;
    const cx = (r.x0 + r.x1) / 2, w = r.x1 - r.x0;
    B.box("m_pavement", w, 0.3, 4, cx, 0.1, r.z1 - 2);
    const bz = r.z1 - 9, bd = 9, bw = w - 4, floors = 7, top = 1.4 + floors * 3.2;
    building(cx, bz, bw, bd, floors, "m_facade_pink");
    // Sea-facing balconies with glass rails.
    const sz = bz - bd / 2;
    for (let f = 1; f < floors; f++) {
      const y = 1.4 + f * 3.2;
      B.box("m_white_trim", bw, 0.22, 1.4, cx, y, sz - 0.7);
      B.box("m_glass", bw, 1.0, 0.08, cx, y + 0.6, sz - 1.36);
      for (let k = 0; k <= 6; k++) B.box("m_white_trim", 0.14, 1.1, 1.4, cx - bw / 2 + (k * bw) / 6, y + 0.6, sz - 0.7);
    }
    // Entrance canopy, name and a rooftop sign.
    const nz = bz + bd / 2;
    B.box("m_white_trim", 8, 0.35, 3, cx, 3.6, nz + 1.5);
    for (const s of [-1, 1]) this.box(0.2, 3.3, 0.2, cx + s * 3.7, 1.9, nz + 2.8, "#d9dde0");
    const name = signArt("Seabreeze Inn", "#0b4f5c", "#ffffff", `@ ${F_SCRIPT}`, "BOUTIQUE HOTEL · SEAFRONT");
    this.board(name, 1024, 300, cx, top + 3.2, bz, 13, 0, null, "#0b4f5c", 1.6);
    this.poster(this.texture(name, 1024, 300), "#0b4f5c", 13, 13 * (300 / 1024), cx, top + 3.2, bz - 0.14, Math.PI, 1.6);
    for (const s of [-1, 1]) this.box(0.3, 3.4, 0.3, cx + s * 5.5, top + 1.3, bz, steelCol);
    this.box(5.3, 1.1, 0.12, cx, 4.3, nz + 2.95, "#0b4f5c");
    this.poster(this.texture(signArt("SEABREEZE INN", "#ffffff", "#0b4f5c", `@ ${F_BEBAS}`), 512, 96), "#fff", 5, 0.94, cx, 4.3, nz + 3.02, 0, 1.2);
    // Garden, pool, deck and palms on the seaward side.
    B.box("m_grass", w, 0.2, sz - r.z0, cx, 0.12, (sz + r.z0) / 2);
    const pz = (sz + r.z0) / 2 - 0.5;
    this.box(16.6, 0.3, 5.6, cx, 0.3, pz, "#f2efe8");
    const pool = new THREE.Mesh(new THREE.BoxGeometry(16, 0.1, 5), this.waterMat);
    pool.position.set(cx, 0.42, pz);
    this.group.add(pool);
    this.box(bw, 0.12, 2.6, cx, 0.26, sz - 2.9, "#b98a5e");
    for (let k = 0; k < 6; k++) this.lounger(cx - 10 + k * 4, 0.3, sz - 2.9, Math.PI);
    ["#2fa3a0", "#ffffff", "#ff7a2f"].forEach((c, i) => this.umbrella(cx - 8 + i * 8, 0.3, sz - 2.6, c));
    for (const [x, z] of [[r.x0 + 1.8, r.z0 + 2], [r.x0 + 1.8, pz + 1], [r.x1 - 1.8, r.z0 + 2], [r.x1 - 1.8, pz + 1], [cx, r.z0 + 1.5]]) this.palm(x, 0.2, z, 6.5 + this.ctx.rnd() * 2);
    this.people([[cx - 6, 0.3, sz - 3.6, "#ff7a2f"], [cx + 5, 0.3, pz + 3.2, "#2f5f9e"], [cx, 0.25, nz + 2.2, "#0b4f5c"]]);
  }

  /* ------------------------------------------------------------ school */

  private school(r: Rect) {
    const { B, building } = this.ctx;
    const cx = (r.x0 + r.x1) / 2, w = r.x1 - r.x0, d = r.z1 - r.z0, y = 0.25;
    B.box("m_pavement", w, 0.3, d, cx, 0.1, (r.z0 + r.z1) / 2);
    // L-shaped teaching block: a long wing on the south and a short one on the west.
    building(cx, r.z0 + 5, w - 2, 8, 3, "m_facade_orange");
    building(r.x0 + 5, r.z0 + 17, 8, 15, 3, "m_facade_orange");
    const nameDraw = signArt("MOUNT LITERA INTERNATIONAL SCHOOL", "#7a1f2b", "#f6ecd2", `@ ${F_SERIF}`.replace("@", "700 @"), undefined, "#e0b64a");
    this.board(nameDraw, 1024, 110, cx + 4, 12.7, r.z0 + 9.15, 17, 0, null, "#7a1f2b", 1.4);
    // Clock on the west wing.
    const clockZ = r.z0 + 24.6;
    const face = new THREE.CylinderGeometry(1.1, 1.1, 0.12, 24);
    face.rotateX(Math.PI / 2);
    this.put(face, "#f6f1e4", r.x0 + 5, 9.2, clockZ);
    const rim = new THREE.TorusGeometry(1.12, 0.09, 6, 24);
    this.put(rim, "#7a1f2b", r.x0 + 5, 9.2, clockZ + 0.05);
    this.box(0.08, 0.75, 0.04, r.x0 + 5, 9.5, clockZ + 0.1, "#1d1d1f");
    const hand = new THREE.BoxGeometry(0.6, 0.08, 0.04);
    hand.translate(0.28, 0, 0);
    this.put(hand, "#1d1d1f", r.x0 + 5, 9.2, clockZ + 0.1);
    // Football pitch.
    const px0 = r.x0 + 13, px1 = r.x1 - 1.5, pz0 = r.z0 + 10.5, pz1 = r.z1 - 5;
    const pcx = (px0 + px1) / 2, pcz = (pz0 + pz1) / 2, pw = px1 - px0, pd = pz1 - pz0;
    this.box(pw, 0.06, pd, pcx, y + 0.03, pcz, "#4c9a45");
    for (let k = 0; k < 6; k++) this.box(pw / 6, 0.062, pd, px0 + (k + 0.5) * (pw / 6), y + 0.031, pcz, k % 2 ? "#4c9a45" : "#57a64f");
    const line = (lw: number, ld: number, x: number, z: number) => this.box(lw, 0.02, ld, x, y + 0.075, z, "#ffffff");
    line(pw, 0.12, pcx, pz0 + 0.4);
    line(pw, 0.12, pcx, pz1 - 0.4);
    line(0.12, pd, px0 + 0.4, pcz);
    line(0.12, pd, px1 - 0.4, pcz);
    line(0.12, pd, pcx, pcz);
    const ring = new THREE.RingGeometry(2.0, 2.14, 28);
    ring.rotateX(-Math.PI / 2);
    this.put(ring, "#ffffff", pcx, y + 0.08, pcz);
    for (const gx of [px0 + 0.5, px1 - 0.5]) {
      for (const s of [-1, 1]) this.box(0.1, 2.0, 0.1, gx, y + 1.0, pcz + s * 2.4, "#ffffff");
      this.box(0.1, 0.1, 4.9, gx, y + 2.0, pcz, "#ffffff");
      this.box(0.04, 1.9, 4.8, gx + (gx < pcx ? -0.6 : 0.6), y + 1.0, pcz, "#d8dde2");
    }
    // A live kick-about: kids chase the ball and shoot at both goals (the visitor can join in).
    this.games.addFootball({ x0: px0 + 0.4, x1: px1 - 0.4, z0: pz0 + 0.4, z1: pz1 - 0.4, y: y + 0.06, mouth: 2.3 });
    this.people([[r.x0 + 12, y, r.z0 + 12, "#f4f4f4", 1.05], [r.x0 + 12.8, y, r.z0 + 12.6, "#f4f4f4", 1.05], [r.x0 + 11.5, y, r.z0 + 13.5, "#7a1f2b", 1.6], [px1 + 0.6, y, pcz + 3, "#23306b", 1.05], [px1 + 0.6, y, pcz - 4, "#f4f4f4", 1.05]]);
    // Compound wall, gate arch, flagpole and the school bus.
    const gate0 = r.x0 + 4, gate1 = r.x0 + 10, wz = r.z1 - 0.35;
    const wall = (x0: number, x1: number, z0: number, z1: number) => {
      const len = Math.max(x1 - x0, z1 - z0);
      const alongX = x1 - x0 > z1 - z0;
      this.box(alongX ? len : 0.3, 1.5, alongX ? 0.3 : len, (x0 + x1) / 2, y + 0.75, (z0 + z1) / 2, "#efe3cc");
      this.box(alongX ? len : 0.4, 0.12, alongX ? 0.4 : len, (x0 + x1) / 2, y + 1.56, (z0 + z1) / 2, "#7a1f2b");
    };
    wall(r.x0 + 0.2, gate0, wz, wz);
    wall(gate1, r.x1 - 0.2, wz, wz);
    wall(r.x1 - 0.35, r.x1 - 0.35, r.z0 + 0.2, r.z1 - 0.2);
    for (const gx of [gate0, gate1]) this.box(0.8, 3.0, 0.8, gx, y + 1.5, wz, "#7a1f2b");
    this.box(gate1 - gate0 + 0.8, 1.0, 0.4, (gate0 + gate1) / 2, y + 3.5, wz, "#7a1f2b");
    this.poster(this.texture(signArt("MOUNT LITERA INTERNATIONAL SCHOOL", "#7a1f2b", "#f6ecd2", `@ ${F_SERIF}`.replace("@", "700 @"), "EST. 2026"), 768, 140), "#7a1f2b", 6.4, 0.95, (gate0 + gate1) / 2, y + 3.5, wz + 0.21, 0, 1.4);
    const fpx = gate1 + 2, fpz = r.z1 - 3.5;
    this.cyl(0.07, 0.09, 8.5, fpx, y + 4.25, fpz, "#f2f2f2", 8);
    ["#ff9933", "#ffffff", "#138808"].forEach((c, i) => this.box(1.8, 0.4, 0.04, fpx + 0.95, y + 8.1 - i * 0.4, fpz, c));
    const chakra = new THREE.TorusGeometry(0.13, 0.025, 4, 16);
    this.put(chakra, "#000080", fpx + 0.95, y + 7.7, fpz + 0.03);
    this.car("bus", "#f2b51d", (gate1 + r.x1) / 2 + 2, y, r.z1 - 2.1, Math.PI / 2);
  }

  /* ----------------------------------------------------------- playway */

  private playway(r: Rect) {
    const y = 0.06;
    const cx = (r.x0 + r.x1) / 2;
    // Soft rubber floor in candy colours.
    const cols = ["#e86a5a", "#f2b84b", "#4fa3d9", "#7cc06b", "#b388d9"];
    const fx0 = r.x0 + 2, fx1 = r.x1 - 1, fz0 = r.z0 + 15, fz1 = r.z1 - 1.5;
    for (let x = fx0; x < fx1 - 0.1; x += 2) for (let z = fz0; z < fz1 - 0.1; z += 2) this.box(Math.min(2, fx1 - x), 0.06, Math.min(2, fz1 - z), x + Math.min(2, fx1 - x) / 2, y, z + Math.min(2, fz1 - z) / 2, cols[(Math.round(x / 2) + Math.round(z / 2) * 2 + 50) % cols.length]);
    // The playschool: cream walls, a rainbow of pilasters, round windows and a red roof.
    const bx0 = r.x0 + 1, bx1 = r.x0 + 19, bz0 = r.z0 + 1, bz1 = r.z0 + 12;
    const bcx = (bx0 + bx1) / 2, bcz = (bz0 + bz1) / 2, bw = bx1 - bx0, bd = bz1 - bz0;
    this.box(bw, 4.2, bd, bcx, 2.2, bcz, "#fff6e0");
    this.box(bw + 0.1, 0.8, bd + 0.1, bcx, 0.5, bcz, "#4fa3d9");
    const rainbow = ["#e24a3b", "#f28c28", "#f2c230", "#5cb85c", "#2f8ee1", "#7d4fa3"];
    for (let k = 0; k < 6; k++) this.box(0.6, 4.2, 0.12, bx0 + 1 + k * ((bw - 2) / 5), 2.2, bz1 + 0.05, rainbow[k]);
    for (const wx of [bx0 + 3.2, bx0 + 6.6, bx1 - 6.6, bx1 - 3.2]) {
      const wnd = new THREE.CylinderGeometry(0.75, 0.75, 0.12, 18);
      wnd.rotateX(Math.PI / 2);
      this.put(wnd, "#9fd3ef", wx, 2.5, bz1 + 0.08);
      this.put(new THREE.TorusGeometry(0.8, 0.1, 6, 18), "#f2c230", wx, 2.5, bz1 + 0.12);
    }
    this.box(1.6, 2.6, 0.12, bcx, 1.5, bz1 + 0.08, "#f2b84b");
    this.box(2.0, 0.2, 0.3, bcx, 2.9, bz1 + 0.15, "#e24a3b");
    const shape = new THREE.Shape();
    shape.moveTo(-bd / 2 - 0.5, 0);
    shape.lineTo(bd / 2 + 0.5, 0);
    shape.lineTo(0, 3);
    shape.lineTo(-bd / 2 - 0.5, 0);
    const roof = new THREE.ExtrudeGeometry(shape, { depth: bw + 0.6, bevelEnabled: false });
    roof.rotateY(Math.PI / 2);
    this.C.push(tint(at(roof, bx0 - 0.3, 4.3, bcz), "#e0533d"));
    this.poster(this.texture(playwaySign, 1024, 320), "#fff", 4.4, 1.38, bcx, 3.6, bz1 + 0.22, 0, 1.2);
    // Fence with a balloon-tied gate arch.
    const gx0 = cx + 2, gx1 = cx + 6, fz = r.z1 - 0.4;
    let pc = 0;
    const pickets = (x0: number, x1: number, z0: number, z1: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      for (let k = 0; k <= len; k += 0.5) this.box(0.12, 1.0, 0.08, x0 + ((x1 - x0) * k) / len, 0.55, z0 + ((z1 - z0) * k) / len, rainbow[pc++ % 6]);
      const rail = new THREE.BoxGeometry(len, 0.08, 0.06);
      rail.rotateY(-Math.atan2(z1 - z0, x1 - x0));
      for (const ry of [0.35, 0.8]) this.C.push(tint(at(rail.clone(), (x0 + x1) / 2, ry, (z0 + z1) / 2), "#ffffff"));
    };
    pickets(r.x0 + 0.3, gx0, fz, fz);
    pickets(gx1, r.x1 - 0.3, fz, fz);
    pickets(r.x0 + 0.3, r.x0 + 0.3, bz1 + 1, fz);
    pickets(r.x1 - 0.3, r.x1 - 0.3, r.z0 + 0.5, fz);
    for (const gx of [gx0, gx1]) this.box(0.4, 3.2, 0.4, gx, 1.6, fz, gx === gx0 ? "#2f8ee1" : "#e24a3b");
    this.board(playwaySign, 1024, 320, (gx0 + gx1) / 2, 3.9, fz, 6.2, 0, null, "#ffffff", 1.2);
    const balloons: THREE.Mesh[] = [];
    rainbow.forEach((c, i) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), new THREE.MeshStandardMaterial({ color: c, roughness: 0.25 }));
      b.scale.y = 1.2;
      this.group.add(b);
      balloons.push(b);
      this.box(0.015, 1.5, 0.015, gx0 - 0.3 + (i % 3) * 0.25, 2.5 + (i % 2) * 0.4, fz + 0.3, "#dddddd");
    });
    // Slide.
    const sx = r.x0 + 5, sz = fz0 + 5;
    for (const [ox, oz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) this.box(0.12, 2.7, 0.12, sx + ox, 1.35, sz + oz, "#f2c230");
    this.box(1.8, 0.15, 1.8, sx, 1.8, sz, "#4fa3d9");
    const cone = new THREE.ConeGeometry(1.4, 1.0, 4);
    cone.rotateY(Math.PI / 4);
    this.put(cone, "#e24a3b", sx, 3.2, sz);
    for (let k = 0; k < 5; k++) this.box(0.9, 0.06, 0.06, sx, 0.35 + k * 0.33, sz - 1.0, "#7cc06b");
    for (const s of [-1, 1]) this.box(0.08, 1.9, 0.08, sx + s * 0.45, 0.95, sz - 1.0, "#7cc06b");
    const chute = new THREE.BoxGeometry(0.85, 0.08, 3.6);
    chute.rotateX(0.47);
    this.put(chute, "#f28c28", sx, 1.02, sz + 2.5);
    for (const s of [-1, 1]) {
      const rail = new THREE.BoxGeometry(0.06, 0.28, 3.6);
      rail.rotateX(0.47);
      this.put(rail, "#f28c28", sx + s * 0.45, 1.16, sz + 2.5);
    }
    // Swings (animated).
    const swx = cx + 5, swz = fz0 + 5;
    for (const lx of [swx - 2.6, swx + 2.6]) {
      for (const s of [-1, 1]) {
        const leg = new THREE.BoxGeometry(0.12, 2.95, 0.12);
        leg.rotateX(s * 0.28);
        this.put(leg, "#2f8ee1", lx, 1.4, swz);
      }
    }
    this.box(5.4, 0.14, 0.14, swx, 2.78, swz, "#e24a3b");
    [-1.5, 0, 1.5].forEach((ox, i) => {
      const parts: Part[] = [
        tint(at(new THREE.BoxGeometry(0.03, 2.05, 0.03), -0.25, -1.02, 0), "#aaaaaa"),
        tint(at(new THREE.BoxGeometry(0.03, 2.05, 0.03), 0.25, -1.02, 0), "#aaaaaa"),
        tint(at(new THREE.BoxGeometry(0.62, 0.06, 0.3), 0, -2.08, 0), rainbow[i * 2]),
      ];
      if (i !== 1) {
        const kid = seated(rainbow[i * 2 + 1], "#3a3f4a");
        kid.scale(0.8, 0.8, 0.8);
        parts.push(at(kid, 0, -2.0, -0.05));
      }
      const swing = new THREE.Mesh(mergeParts(parts), vmat());
      swing.position.set(swx + ox, 2.72, swz);
      swing.castShadow = true;
      this.group.add(swing);
      this.anims.push((t) => (swing.rotation.x = Math.sin(t * 2.1 + i * 1.4) * (i === 1 ? 0.12 : 0.55)));
    });
    // Merry-go-round (animated).
    const mgr: Part[] = [];
    for (let k = 0; k < 4; k++) mgr.push(tint(new THREE.CylinderGeometry(1.5, 1.5, 0.16, 8, 1, false, (k * Math.PI) / 2, Math.PI / 2), cols[k]));
    mgr.push(tint(at(new THREE.CylinderGeometry(0.07, 0.07, 1.0, 6), 0, 0.5, 0), "#dddddd"));
    const hand = new THREE.TorusGeometry(1.0, 0.04, 4, 20);
    hand.rotateX(Math.PI / 2);
    mgr.push(tint(at(hand, 0, 0.85, 0), "#e24a3b"));
    for (let k = 0; k < 4; k++) mgr.push(tint(at(new THREE.BoxGeometry(0.05, 0.75, 0.05), Math.cos((k * Math.PI) / 2), 0.45, Math.sin((k * Math.PI) / 2)), "#dddddd"));
    for (let k = 0; k < 2; k++) {
      const kid = seated(rainbow[k + 3], "#3a3f4a");
      kid.scale(0.8, 0.8, 0.8);
      kid.rotateY(k * Math.PI);
      mgr.push(at(kid, k ? -0.9 : 0.9, 0.42, 0));
    }
    const mg = new THREE.Mesh(mergeParts(mgr), vmat());
    mg.position.set(r.x0 + 12, y + 0.12, fz0 + 11);
    mg.castShadow = true;
    this.group.add(mg);
    this.anims.push((t) => (mg.rotation.y = t * 0.9));
    // Seesaw (animated).
    const ssx = r.x1 - 5, ssz = fz1 - 3.5;
    this.box(0.5, 0.55, 0.4, ssx, 0.32, ssz, "#4a5058");
    const ssParts: Part[] = [tint(new THREE.BoxGeometry(3.8, 0.08, 0.35), "#f2c230")];
    for (const s of [-1, 1]) {
      ssParts.push(tint(at(new THREE.BoxGeometry(0.05, 0.35, 0.3), s * 1.45, 0.2, 0), "#e24a3b"));
      const kid = seated(s > 0 ? "#2f8ee1" : "#e86a5a", "#3a3f4a");
      kid.scale(0.8, 0.8, 0.8);
      kid.rotateY(s > 0 ? -Math.PI / 2 : Math.PI / 2);
      ssParts.push(at(kid, s * 1.7, 0.1, 0));
    }
    const ss = new THREE.Mesh(mergeParts(ssParts), vmat());
    ss.position.set(ssx, 0.62, ssz);
    ss.castShadow = true;
    this.group.add(ss);
    this.anims.push((t) => (ss.rotation.z = Math.sin(t * 1.7) * 0.22));
    // Sandpit and spring riders.
    const spx = r.x1 - 5, spz = fz0 + 3;
    this.box(4, 0.25, 3.4, spx, 0.15, spz, "#9a6b43");
    this.box(3.6, 0.27, 3.0, spx, 0.16, spz, "#e8d29a");
    this.cyl(0.18, 0.14, 0.3, spx - 0.8, 0.45, spz + 0.4, "#e24a3b", 8);
    this.cyl(0.18, 0.14, 0.3, spx + 0.9, 0.45, spz - 0.5, "#2f8ee1", 8);
    const riders: [THREE.Mesh, number][] = [];
    [["#7cc06b", 0], ["#f28c28", 1]].forEach(([c, i]) => {
      const rx = cx - 3 + (i as number) * 2.4, rz = fz0 + 1.6;
      this.cyl(0.12, 0.12, 0.5, rx, 0.3, rz, "#888888", 6);
      const body = mergeParts([tint(at(new THREE.SphereGeometry(0.4, 10, 8), 0, 0, 0), c as string), tint(at(new THREE.SphereGeometry(0.25, 10, 8), 0, 0.25, 0.35), c as string), tint(at(new THREE.SphereGeometry(0.06, 6, 4), 0.1, 0.33, 0.58), "#111")]);
      body.scale(1, 0.8, 1.2);
      const m = new THREE.Mesh(body, vmat(0.4));
      m.position.set(rx, 0.8, rz);
      this.group.add(m);
      riders.push([m, i as number]);
    });
    this.anims.push((t) => {
      riders.forEach(([m, i]) => (m.rotation.x = Math.sin(t * 3 + i * 2) * 0.18));
      balloons.forEach((b, i) => b.position.set(gx0 - 0.3 + (i % 3) * 0.25 + Math.sin(t * 1.3 + i) * 0.06, 3.35 + (i % 2) * 0.4 + Math.sin(t * 1.7 + i) * 0.08, fz + 0.3));
    });
    this.people([
      [cx - 6, y, fz0 + 8, "#e86a5a", 1.0], [cx + 9, y, fz0 + 9, "#f2b84b", 1.0], [cx - 1, y, fz0 + 6, "#4fa3d9", 1.0],
      [r.x0 + 6.5, y, sz + 4.3, "#b388d9", 1.0], [spx + 0.3, 0.3, spz + 0.2, "#7cc06b", 0.95], [cx + 1, y, fz0 + 8.5, "#c24d7a", 1.55],
    ]);
  }

  /* ----------------------------------------------------------- nursery */

  private nursery(r: Rect) {
    const { tree } = this.ctx;
    const w = r.x1 - r.x0, d = r.z1 - r.z0, cx = (r.x0 + r.x1) / 2;
    this.box(w, 0.08, d, cx, 0.07, (r.z0 + r.z1) / 2, "#9a8461");
    const greens = ["#2f7d3a", "#3f8f43", "#56a24a", "#6db55a", "#2e6b45"];
    const flowers = ["#e24a7a", "#f2c230", "#ff7a2f", "#b388d9", "#ffffff", "#e24a3b"];
    const plant = (x: number, y: number, z: number, s = 1) => {
      const k = Math.floor(this.ctx.rnd() * 4);
      if (k === 0) this.C.push(tint(at(new THREE.ConeGeometry(0.28 * s, 0.9 * s, 6), x, y + 0.45 * s, z), greens[4]));
      else this.C.push(tint(at(new THREE.SphereGeometry(0.3 * s, 7, 5), x, y + 0.26 * s, z), greens[Math.floor(this.ctx.rnd() * 4)]));
      if (k === 3) for (let f = 0; f < 3; f++) this.C.push(tint(at(new THREE.SphereGeometry(0.08 * s, 5, 4), x + (this.ctx.rnd() - 0.5) * 0.4 * s, y + 0.45 * s, z + (this.ctx.rnd() - 0.5) * 0.4 * s), flowers[Math.floor(this.ctx.rnd() * flowers.length)]));
    };
    // Two glass hoop-houses.
    const gx0 = r.x0 + 2, gx1 = r.x0 + 17, gcx = (gx0 + gx1) / 2, R = 3.1;
    const ghs: Part[] = [];
    for (const gz of [r.z0 + 5, r.z0 + 12.5]) {
      const hoop = new THREE.CylinderGeometry(R, R, gx1 - gx0, 22, 1, true, 0, Math.PI);
      hoop.rotateZ(Math.PI / 2);
      ghs.push(at(hoop, gcx, 0.1, gz));
      for (const ex of [gx0, gx1]) {
        const end = new THREE.CircleGeometry(R, 22, 0, Math.PI);
        end.rotateY(Math.PI / 2);
        ghs.push(at(end, ex, 0.1, gz));
      }
      for (let x = gx0; x <= gx1 + 0.01; x += 2.5) this.put(new THREE.TorusGeometry(R + 0.02, 0.05, 4, 22, Math.PI).rotateY(Math.PI / 2), "#f2f2f2", x, 0.1, gz);
      this.box(gx1 - gx0, 0.08, 0.08, gcx, 0.1 + R, gz, "#f2f2f2");
      for (const s of [-1, 1]) this.box(gx1 - gx0, 0.3, 0.2, gcx, 0.2, gz + s * R, "#e6e6e6");
      this.box(0.1, 2.3, 1.4, gx1 + 0.02, 1.25, gz, "#ffffff");
      for (const s of [-1, 1]) {
        this.box(gx1 - gx0 - 1.5, 0.7, 1.0, gcx - 0.4, 0.4, gz + s * 1.3, "#7a5a3a");
        for (let x = gx0 + 0.8; x < gx1 - 1.5; x += 0.55) plant(x, 0.75, gz + s * 1.3 + (this.ctx.rnd() - 0.5) * 0.3, 0.75);
      }
    }
    const gh = new THREE.Mesh(mergeParts(ghs.map((g) => tint(g, "#ffffff"))), this.glass);
    gh.renderOrder = 2;
    this.group.add(gh);
    this.meshes.push(gh);
    // Shade-net house.
    const nx0 = r.x0 + 20, nx1 = r.x1 - 1, nz0 = r.z0 + 2, nz1 = r.z0 + 17.5;
    const ncx = (nx0 + nx1) / 2, ncz = (nz0 + nz1) / 2;
    for (let x = nx0; x <= nx1 + 0.01; x += (nx1 - nx0) / 2) for (let z = nz0; z <= nz1 + 0.01; z += (nz1 - nz0) / 3) this.box(0.1, 3.2, 0.1, x, 1.7, z, "#2c4a30");
    const net = new THREE.Mesh(new THREE.BoxGeometry(nx1 - nx0, 3.2, nz1 - nz0), new THREE.MeshStandardMaterial({ color: "#24502c", transparent: true, opacity: 0.5, roughness: 1, side: THREE.DoubleSide, depthWrite: false }));
    net.position.set(ncx, 1.7, ncz);
    net.renderOrder = 2;
    this.group.add(net);
    for (let x = nx0 + 1; x < nx1 - 0.5; x += 0.8) for (let z = nz0 + 1; z < nz1 - 0.5; z += 1.6) {
      this.cyl(0.2, 0.15, 0.32, x, 0.26, z, "#1d1d1f", 7);
      plant(x, 0.42, z, 0.9);
    }
    // Pot yard by the street, with a path to the gate.
    const yz0 = r.z0 + 19.5, yz1 = r.z1 - 1.2, yx0 = r.x0 + 1.5, yx1 = r.x0 + 21;
    const gateX = r.x0 + 10;
    for (let z = yz0; z <= yz1; z += 1.4) {
      for (let x = yx0; x <= yx1; x += 0.95) {
        if (Math.abs(x - gateX) < 1.4) continue;
        this.cyl(0.26, 0.19, 0.42, x, 0.32, z, this.ctx.rnd() > 0.3 ? "#b8663e" : "#d9cdbb", 8);
        plant(x, 0.52, z, 1);
      }
    }
    this.box(2.2, 0.04, yz1 - yz0 + 3, gateX, 0.12, (yz0 + yz1) / 2, "#c9b99a");
    // Garden shop.
    const hx = r.x1 - 5, hz = r.z1 - 3.6;
    this.box(7.5, 3.0, 5, hx, 1.6, hz, "#a9774d");
    this.box(4.2, 1.2, 0.1, hx, 1.6, hz + 2.52, "#2b2219");
    this.box(4.6, 0.12, 0.8, hx, 1.0, hz + 2.8, "#7a5a3a");
    const shape = new THREE.Shape();
    shape.moveTo(-3.0, 0);
    shape.lineTo(3.0, 0);
    shape.lineTo(0, 1.7);
    shape.lineTo(-3.0, 0);
    const roof = new THREE.ExtrudeGeometry(shape, { depth: 8.2, bevelEnabled: false });
    roof.rotateY(Math.PI / 2);
    this.C.push(tint(at(roof, hx - 4.1, 3.1, hz), "#3d7a46"));
    const shopSign = signArt("GREENLEAF NURSERY", "#17402a", "#f4efe2", `@ ${F_SERIF}`.replace("@", "700 @"), "plants · pots · seeds");
    this.poster(this.texture(shopSign, 1024, 220), "#17402a", 5.6, 1.2, hx, 2.95, hz + 2.6, 0, 1.3);
    // Gate arch on the street.
    for (const s of [-1, 1]) this.box(0.35, 3.8, 0.35, gateX + s * 3.6, 1.9, r.z1 - 0.3, "#7a5a3a");
    this.board(shopSign, 1024, 220, gateX, 3.9, r.z1 - 0.3, 7.2, 0, null, "#17402a", 1.4);
    // Saplings along the sea wall, a wheelbarrow and workers.
    for (let x = r.x0 + 2; x < r.x1 - 1; x += 1.2) {
      this.cyl(0.22, 0.22, 0.4, x, 0.3, r.z0 + 0.9, "#1d1d1f", 6);
      this.cyl(0.03, 0.03, 0.9, x, 0.9, r.z0 + 0.9, "#6b4a31", 4);
      this.C.push(tint(at(new THREE.SphereGeometry(0.35, 6, 5), x, 1.45, r.z0 + 0.9), greens[Math.floor(this.ctx.rnd() * 4)]));
    }
    const wbx = nx0 - 1.2, wbz = nz1 + 1.3;
    this.box(0.9, 0.4, 1.3, wbx, 0.55, wbz, "#2f7de1");
    this.cyl(0.25, 0.25, 0.1, wbx, 0.3, wbz + 0.75, "#1d1d1f", 10);
    this.C.push(tint(at(new THREE.SphereGeometry(0.4, 6, 5), wbx, 0.85, wbz), "#5a3e26"));
    tree(r.x1 - 1.5, r.z1 - 8, 1.1);
    this.people([[gateX + 3, 0.1, yz0 - 1, "#3d7a46"], [ncx, 0.1, ncz + 2, "#f2c230"], [gateX - 2.5, 0.1, yz1 - 2, "#e24a7a"], [hx - 1, 0.1, hz + 3.6, "#2f5f9e"]]);
  }

  /* ------------------------------------------------------ sports park */

  private sports(r: Rect) {
    const { B, tree } = this.ctx;
    const w = r.x1 - r.x0, d = r.z1 - r.z0, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, y = 0.22;
    B.box("m_grass", w, 0.2, d, cx, 0.12, cz);
    // Jogging loop.
    const tc = "#b5533c";
    this.box(w - 0.6, 0.06, 1.6, cx, y, r.z1 - 1.1, tc);
    this.box(w - 0.6, 0.06, 1.6, cx, y, r.z0 + 1.1, tc);
    this.box(1.6, 0.06, d - 0.6, r.x0 + 1.1, y, cz, tc);
    this.box(1.6, 0.06, d - 0.6, r.x1 - 1.1, y, cz, tc);
    // Basketball court.
    const bx0 = r.x0 + 3.5, bx1 = r.x0 + 16.5, bz0 = r.z0 + 3.5, bz1 = r.z0 + 18.5;
    const bcx = (bx0 + bx1) / 2, bcz = (bz0 + bz1) / 2;
    this.box(bx1 - bx0, 0.06, bz1 - bz0, bcx, y + 0.01, bcz, "#2f6fb0");
    const ln = (lw: number, ld: number, x: number, z: number, c = "#ffffff") => this.box(lw, 0.02, ld, x, y + 0.05, z, c);
    for (const s of [-1, 1]) ln(3.8, 4.6, bcx, bcz + s * ((bz1 - bz0) / 2 - 2.5), "#e07b39");
    ln(bx1 - bx0, 0.1, bcx, bz0 + 0.2);
    ln(bx1 - bx0, 0.1, bcx, bz1 - 0.2);
    ln(0.1, bz1 - bz0, bx0 + 0.2, bcz);
    ln(0.1, bz1 - bz0, bx1 - 0.2, bcz);
    ln(bx1 - bx0, 0.1, bcx, bcz);
    const cr = new THREE.RingGeometry(1.7, 1.82, 26);
    cr.rotateX(-Math.PI / 2);
    this.put(cr, "#ffffff", bcx, y + 0.07, bcz);
    for (const s of [-1, 1]) {
      const hz = s < 0 ? bz0 : bz1;
      this.box(0.18, 3.4, 0.18, bcx, y + 1.7, hz - s * -0.6, "#4a5058");
      this.box(0.12, 0.12, 1.05, bcx, y + 3.3, hz + s * 0.075, "#4a5058");
      this.box(1.8, 1.05, 0.06, bcx, y + 3.3, hz - s * 0.45, "#ffffff");
      this.box(0.6, 0.45, 0.065, bcx, y + 3.1, hz - s * 0.46, "#e24a3b");
      const ring = new THREE.TorusGeometry(0.24, 0.025, 4, 16);
      ring.rotateX(Math.PI / 2);
      this.put(ring, "#f28c28", bcx, y + 2.95, hz - s * 0.75);
    }
    // Tennis court.
    const tx0 = r.x0 + 18.5, tx1 = r.x1 - 3, tcx = (tx0 + tx1) / 2;
    this.box(tx1 - tx0, 0.06, bz1 - bz0, tcx, y + 0.01, bcz, "#3e8e5a");
    ln(tx1 - tx0, 0.1, tcx, bz0 + 0.3);
    ln(tx1 - tx0, 0.1, tcx, bz1 - 0.3);
    ln(0.1, bz1 - bz0, tx0 + 0.3, bcz);
    ln(0.1, bz1 - bz0, tx1 - 0.3, bcz);
    ln(0.1, (bz1 - bz0) * 0.55, tcx, bcz);
    for (const s of [-1, 1]) this.box(0.08, 1.1, 0.08, tcx + s * ((tx1 - tx0) / 2 + 0.2), y + 0.55, bcz, "#dddddd");
    this.box(tx1 - tx0, 0.9, 0.03, tcx, y + 0.5, bcz, "#e9ecef");
    // Outdoor gym.
    const gz = r.z1 - 5.5;
    for (const gx of [r.x0 + 5, r.x0 + 9]) {
      for (const s of [-1, 1]) this.box(0.12, 2.4, 0.12, gx + s * 0.8, y + 1.2, gz, "#f2c230");
      this.box(1.7, 0.08, 0.08, gx, y + 2.35, gz, "#7d8790");
    }
    for (const s of [-1, 1]) this.box(2.4, 0.07, 0.07, r.x0 + 13.5, y + 1.1, gz + s * 0.35, "#7d8790");
    for (const ox of [-1.1, 1.1]) for (const s of [-1, 1]) this.box(0.08, 1.1, 0.08, r.x0 + 13.5 + ox, y + 0.55, gz + s * 0.35, "#f2c230");
    // Trees, benches, the park sign.
    for (const [x, z] of [[r.x1 - 3, r.z1 - 3.5], [r.x1 - 7, r.z1 - 5.5], [r.x1 - 11, r.z1 - 3.5], [r.x0 + 3.5, r.z1 - 9]]) tree(x, z, 1.1);
    this.bench(r.x1 - 9, y, r.z1 - 8.5, 0);
    this.bench(r.x0 + 18, y, r.z1 - 8.5, 0);
    this.board(signArt("NEW TOWN SPORTS PARK", "#1f4f2f", "#ffffff", `@ ${F_COND}`, undefined, "#f2c230"), 1024, 140, cx, 3.0, r.z1 - 0.2, 7.5, 0, "#1f4f2f", "#1f4f2f", 1.2);
    // Live games: 2-on-2 basketball with a scoreboard (the visitor can shoot), a tennis rally; joggers on the loop.
    this.games.addBasketball({ x0: bx0 + 0.3, x1: bx1 - 0.3, z0: bz0 + 0.3, z1: bz1 - 0.3, y: y + 0.04, hoopY: y + 2.95 });
    this.games.addTennis({ x0: tx0 + 0.5, x1: tx1 - 0.5, z0: bz0 + 0.3, z1: bz1 - 0.3, y: y + 0.04 });
    this.people([[r.x0 + 9, y, gz + 0.8, "#3a3f4a"], [bcx - 7.2, y, bcz, "#ffffff"]]);
    const looks = [{ jacket: "#ff7a2f", trim: "#ff7a2f", tee: "#ff7a2f", jeans: "#202024" }, { jacket: "#7d4fa3", trim: "#7d4fa3", tee: "#7d4fa3", jeans: "#2b2b30", beardOn: false }, { jacket: "#2fa3a0", trim: "#2fa3a0", tee: "#2fa3a0", jeans: "#1d2330", skin: "#8d5a3c" }];
    const joggers = looks.map((look) => {
      const a = new Avatar({ look: { ...look, glasses: false, shoes: "#f2f2f2", laces: "#f2f2f2", sole: "#d0d0d0" } });
      this.group.add(a.root);
      return a;
    });
    let lastT = -1;
    const loop = 2 * (w - 2.2) + 2 * (d - 2.2);
    const onLoop = (s: number) => {
      s = ((s % loop) + loop) % loop;
      const a = w - 2.2, b = d - 2.2;
      if (s < a) return [r.x0 + 1.1 + s, r.z1 - 1.1, Math.PI / 2];
      if ((s -= a) < b) return [r.x1 - 1.1, r.z1 - 1.1 - s, Math.PI];
      if ((s -= b) < a) return [r.x1 - 1.1 - s, r.z0 + 1.1, -Math.PI / 2];
      s -= a;
      return [r.x0 + 1.1, r.z0 + 1.1 + s, 0];
    };
    this.anims.push((t) => {
      const dt = lastT < 0 ? 0 : Math.min(0.05, t - lastT);
      lastT = t;
      joggers.forEach((a, i) => {
        const sp = 2.6 + i * 0.4;
        const [x, z, ry] = onLoop(t * sp + i * 30);
        a.root.position.set(x, y + 0.03, z);
        a.root.rotation.y = ry;
        a.update(dt, "run", sp);
      });
    });
  }

  /* ----------------------------------------------- Central Park extras */

  private parkExtras(r: Rect) {
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, y = 0.22;
    for (const [dx, dz, ry] of [[-10, 0, Math.PI / 2], [10, 0, -Math.PI / 2], [0, -10, 0], [0, 10, Math.PI]] as [number, number, number][]) {
      const ox = dz === 0 ? 0 : 3.2, oz = dx === 0 ? 0 : 3.2;
      this.bench(cx + dx + ox, y, cz + dz + oz, ry);
      this.bench(cx + dx - ox, y, cz + dz - oz, ry);
    }
    const beds = ["#e24a7a", "#f2c230", "#ff7a2f", "#b388d9"];
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], i) => {
      const bx = cx + sx * 9, bz = cz + sz * 9;
      const ring = new THREE.CylinderGeometry(2.0, 2.0, 0.3, 18);
      this.put(ring, "#d9d2c3", bx, y + 0.12, bz);
      this.put(new THREE.CylinderGeometry(1.8, 1.8, 0.34, 18), "#5a3e26", bx, y + 0.14, bz);
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2, rr = 0.5 + (k % 3) * 0.45;
        this.C.push(tint(at(new THREE.SphereGeometry(0.22, 6, 4), bx + Math.cos(a) * rr, y + 0.42, bz + Math.sin(a) * rr), k % 2 ? beds[i] : "#4f8f43"));
      }
    });
    this.board(signArt("CENTRAL PARK", "#2d5a2f", "#f4efe2", `@ ${F_SERIF}`.replace("@", "700 @"), "open 5 am – 10 pm"), 1024, 200, cx + 7, 2.6, r.z1 - 0.3, 5, 0, "#5a3e26", "#2d5a2f", 1.2);
    this.people([[cx - 3, y, cz + 12, "#e24a3b"], [cx + 0.4, y, cz - 12.5, "#2f5f9e"], [cx + 12.5, y, cz + 1, "#f2c230"], [cx - 12, y, cz - 6, "#7d4fa3"], [cx - 11.4, y, cz - 6.6, "#ff7a2f", 1.0]]);
  }

  /* ------------------------------------------- banners, boards, shelters */

  private roadside(lamps: LampSpot[]) {
    // Lamp-post banners, alternating two festival designs (two quads per banner, back to back).
    const designs = [
      this.texture(banner("NEW TOWN", "WINTER FEST", "20–31 DEC", "#b0145a", "#ffffff", "#e0407f"), 256, 640),
      this.texture(banner("SHOP · DINE", "HARBOUR SQUARE", "AVENUE 1", "#14213d", "#f4b942", "#22386b"), 256, 640),
    ];
    const quads: number[][][] = [[], []];
    lamps.forEach((l, i) => {
      const ry = l.ox !== 0 ? 0 : Math.PI / 2; // plane faces along the street
      const bx = l.x + l.ox * 0.55, bz = l.z + l.oz * 0.55;
      quads[i % 2].push([bx, 4.0, bz, ry], [bx, 4.0, bz, ry + Math.PI]);
    });
    quads.forEach((list, k) => {
      if (!list.length) return;
      const pos: number[] = [], uv: number[] = [], nor: number[] = [];
      const w = 0.85, h = 2.1;
      for (const [x, y, z, ry] of list) {
        const tx = Math.cos(ry) * (w / 2), tz = -Math.sin(ry) * (w / 2), nx = Math.sin(ry), nz = Math.cos(ry);
        const off = 0.012;
        const p = (s: number, v: number) => [x + tx * s + nx * off, y + (v * h) / 2, z + tz * s + nz * off];
        const c = [p(-1, -1), p(1, -1), p(1, 1), p(-1, 1)];
        const u = [[0, 0], [1, 0], [1, 1], [0, 1]];
        for (const idx of [0, 1, 2, 0, 2, 3]) {
          pos.push(...c[idx]);
          uv.push(...u[idx]);
          nor.push(nx, 0, nz);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
      const m = new THREE.Mesh(g, this.litMat(designs[k], k ? "#14213d" : "#b0145a", 0.8));
      this.group.add(m);
    });
    for (const l of lamps) {
      const ry = l.ox !== 0 ? 0 : Math.PI / 2;
      for (const yy of [2.95, 5.05]) {
        const bar = new THREE.BoxGeometry(0.06, 0.06, 1.0);
        bar.rotateY(ry + Math.PI / 2);
        this.put(bar, "#d9dde0", l.x + l.ox * 0.55, yy, l.z + l.oz * 0.55);
      }
    }
  }

  /** Roadside billboards and bus shelters (positions chosen by the district). */
  billboards(spots: { x: number; z: number; ry: number; front: string; back: string }[], shelters: { x: number; z: number; ry: number; ad: string }[]) {
    const art: Record<string, Draw> = { sale: adMallSale, phone: adIdeociety, ev: adGrabito, ideociety: adIdeociety, grabito: adGrabito, juice: adJuice, school: adSchool, nursery: adNursery, food: adFood, cafe: adCafe, art: adArtWeek, varwix: adVarwix, lofi: adLofi, air: adCleanAir };
    for (const s of spots) this.unipole(s.x, s.z, s.ry, art[s.front], art[s.back]);
    const portrait: Record<string, [Draw, number, number]> = { gym: [adGym, 768, 1920], beauty: [adBeauty, 512, 1280], latte: [adLatte, 768, 1920] };
    const extra: Part[] = [];
    for (const s of shelters) {
      const cs = Math.cos(s.ry), sn = Math.sin(s.ry);
      const W = (lx: number, lz: number): [number, number] => [s.x + lx * cs + lz * sn, s.z - lx * sn + lz * cs];
      const part = (g: THREE.BufferGeometry, c: string, lx: number, ly: number, lz: number) => {
        g.rotateY(s.ry);
        const [x, z] = W(lx, lz);
        extra.push(tint(at(g, x, ly, z), c));
      };
      part(new THREE.BoxGeometry(4.2, 0.14, 1.7), "#2b2f34", 0, 2.65, 0);
      for (const lx of [-1.95, 1.95]) for (const lz of [-0.65, 0.55]) part(new THREE.BoxGeometry(0.1, 2.5, 0.1), "#c9ced3", lx, 1.4, lz);
      part(new THREE.BoxGeometry(3.2, 0.08, 0.45), "#9aa3ab", 0, 0.75, -0.4);
      const back = new THREE.BoxGeometry(4.0, 2.1, 0.06);
      back.rotateY(s.ry);
      const [bx, bz] = W(0, -0.72);
      this.ctx.B.add("m_glass", tint(at(back, bx, 1.45, bz), "#fff"));
      part(new THREE.BoxGeometry(0.22, 3.5, 1.5), "#1a1d21", 2.45, 1.9, -0.1);
      const [d, tw, th] = portrait[s.ad];
      const t = this.texture(d, tw, th);
      const [px, pz] = W(2.45, -0.1);
      const pm = this.litMat(t, "#333", 1.1);
      for (const side of [1, -1]) {
        const ry = s.ry + (side > 0 ? Math.PI / 2 : -Math.PI / 2);
        this.poster(null, "", 1.28, 3.2, px + Math.sin(ry) * 0.12, 1.95, pz + Math.cos(ry) * 0.12, ry, 1, pm);
      }
      const [sx, sz] = W(-1.2, 0.95);
      this.box(0.08, 3.0, 0.08, sx, 1.5, sz, "#c9ced3");
      this.box(0.6, 0.6, 0.05, sx, 3.0, sz, "#1f6fd1");
    }
    if (extra.length) {
      const m = new THREE.Mesh(mergeParts(extra), vmat(0.5, 0.3));
      m.castShadow = true;
      this.group.add(m);
      this.meshes.push(m);
    }
  }

  update(t: number, night: number) {
    const dt = this.last < 0 ? 0 : Math.min(0.1, Math.max(0, t - this.last));
    this.last = t;
    this.clock += dt;
    for (const m of this.lit) m.emissiveIntensity = m.emissiveMap ? (0.3 + night * 0.85) * (m.userData.boost ?? 1) : 0;
    for (const s of this.screens) {
      const k = Math.floor((this.clock + s.phase) / 8) % s.ads.length;
      const f = ((this.clock + s.phase) % 8) / 8;
      if (k !== s.i && s.ads[k]) {
        s.i = k;
        s.mat.map = s.ads[k];
        s.mat.emissiveMap = s.ads[k];
        s.mat.needsUpdate = true;
      }
      const fade = Math.min(1, f * 12, (1 - f) * 12);
      s.mat.color.setScalar(fade);
      if (s.mat.emissiveMap) s.mat.emissiveIntensity = (0.35 + night * 0.9) * 1.2 * fade;
    }
    for (const a of this.anims) a(t);
    this.games.update(dt);
  }
}
