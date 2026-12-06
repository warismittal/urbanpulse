/**
 * Live games in New Town, played by animated figures in real time:
 * - 2-on-2 basketball in the sports park: dribbling, shots with real arcs,
 *   rebounds, steals of possession after scores, a lit scoreboard, game to 21;
 * - a tennis rally: ball over the net with a bounce, players moving to it and
 *   swinging, a rally counter;
 * - a kick-about on the school pitch: kids chase a rolling, bouncing ball and
 *   shoot at both goals.
 * The visitor joins in on foot: run into the football to kick it (score in
 * either goal) and press Q on the basketball court to take a shot.
 */
import * as THREE from "three";
import { Avatar, type AvatarState } from "./avatar3d";
import { canvasTexture } from "./parts";

export interface PlayerState {
  x: number;
  z: number;
  y: number;
  vx: number;
  vz: number;
}

interface Mover {
  av: Avatar;
  x: number;
  z: number;
  tx: number;
  tz: number;
  yaw: number;
  speed: number;
  v: number;
  team: number;
  act: number; // remaining time of a one-shot action
  actState: AvatarState;
}

const SKINS = ["#c08a62", "#8d5a3c", "#d9a77e", "#a8704a", "#6e4630"];
const HAIRS = ["#16100c", "#2b1d14", "#0e0e0e", "#3a2616"];

function player(jersey: string, shorts: string, i: number, scale = 1) {
  const av = new Avatar({
    look: { jacket: jersey, trim: jersey, tee: jersey, jeans: shorts, shoes: "#f2f2f2", laces: "#f2f2f2", sole: "#d0d0d0", skin: SKINS[i % SKINS.length], hair: HAIRS[i % HAIRS.length], beard: HAIRS[i % HAIRS.length], glasses: false, beardOn: i % 3 === 0 && scale > 0.9 },
    scale,
  });
  return av;
}

const lerp = THREE.MathUtils.lerp;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function moveMover(m: Mover, dt: number, faceX?: number, faceZ?: number) {
  const dx = m.tx - m.x, dz = m.tz - m.z;
  const d = Math.hypot(dx, dz);
  const want = d > 0.15 ? Math.min(m.speed, d * 3) : 0;
  m.v += (want - m.v) * Math.min(1, dt * 6);
  if (d > 0.01) {
    const st = Math.min(d, m.v * dt);
    m.x += (dx / d) * st;
    m.z += (dz / d) * st;
  }
  const yawTo = m.v > 0.4 ? Math.atan2(dx, dz) : faceX !== undefined ? Math.atan2(faceX - m.x, faceZ! - m.z) : m.yaw;
  m.yaw += wrap(yawTo - m.yaw) * Math.min(1, dt * 8);
}

function animate(m: Mover, dt: number, y: number) {
  m.act -= dt;
  const st: AvatarState = m.act > 0 ? m.actState : m.v > 2.3 ? "run" : m.v > 0.25 ? "walk" : "idle";
  m.av.update(dt, st, m.v);
  m.av.root.position.set(m.x, y, m.z);
  m.av.root.rotation.y = m.yaw;
}

function trigger(m: Mover, s: AvatarState, len: number) {
  m.actState = s;
  m.act = len;
  m.av.trigger(s);
}

/* ============================================================ basketball */

class Basketball {
  private ps: Mover[] = [];
  private ball: THREE.Mesh;
  private mode: "held" | "flight" | "loose" | "drop" = "held";
  private holder = 0;
  private holdT = 0;
  private spot = new THREE.Vector2();
  private flight = { from: new THREE.Vector3(), to: new THREE.Vector3(), t: 0, dur: 1, made: false, team: 0, pts: 2, peak: 2 };
  private pos = new THREE.Vector3();
  private vel = new THREE.Vector3();
  private wait = 0;
  score = [0, 0];
  note = "";
  /** A message about the visitor's own play (shown before anything else). */
  mineNote = "";
  private board: { tex: THREE.CanvasTexture | null; draw: () => void };
  // The visitor's own shots.
  private mine = { ball: null as THREE.Mesh | null, from: new THREE.Vector3(), to: new THREE.Vector3(), t: 0, dur: 1, made: false, active: false, pts: 2, drop: 0 };
  you = { made: 0, shots: 0, pts: 0 };

  constructor(group: THREE.Group, private c: { x0: number; x1: number; z0: number; z1: number; y: number; hoopY: number }) {
    const cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2;
    for (let i = 0; i < 4; i++) {
      const team = i % 2;
      const av = player(team ? "#2f62d6" : "#d62f2f", "#1b1b1f", i);
      group.add(av.root);
      this.ps.push({ av, x: cx + (i - 1.5) * 1.5, z: cz + (team ? 2 : -2), tx: cx, tz: cz, yaw: 0, speed: 3.6, v: 0, team, act: 0, actState: "idle" });
    }
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), new THREE.MeshStandardMaterial({ color: "#d9622b", roughness: 0.7 }));
    this.ball.castShadow = true;
    group.add(this.ball);
    this.pickSpot();
    // Scoreboard on posts beside the court, readable from both sides.
    const S = { w: 512, h: 256 };
    let tex: THREE.CanvasTexture | null = null;
    const draw = (g: CanvasRenderingContext2D) => {
      g.fillStyle = "#0d0f12";
      g.fillRect(0, 0, S.w, S.h);
      g.strokeStyle = "#f2b13a";
      g.lineWidth = 6;
      g.strokeRect(6, 6, S.w - 12, S.h - 12);
      g.textAlign = "center";
      g.fillStyle = "#ff4b4b";
      g.font = "700 44px Inter, Helvetica, Arial, sans-serif";
      g.fillText("RED", 110, 70);
      g.fillStyle = "#5b8cff";
      g.fillText("BLUE", 402, 70);
      g.fillStyle = "#ffcf4a";
      g.font = "700 120px 'Bebas Neue', Impact, sans-serif";
      g.fillText(String(this.score[0]), 110, 190);
      g.fillText(String(this.score[1]), 402, 190);
      g.fillStyle = "#e9e9e9";
      g.font = "600 30px Inter, Helvetica, Arial, sans-serif";
      g.fillText("GAME TO 21", 256, 120);
      if (this.you.shots) g.fillText(`YOU ${this.you.pts} PTS`, 256, 200);
    };
    tex = canvasTexture(S.w, S.h, draw) as THREE.CanvasTexture | null;
    const redraw = () => {
      const img = tex?.image as HTMLCanvasElement | undefined;
      const g = img?.getContext?.("2d");
      if (g && tex) {
        draw(g);
        tex.needsUpdate = true;
      }
    };
    this.board = { tex, draw: redraw };
    const m = new THREE.MeshStandardMaterial({ map: tex, color: tex ? "#fff" : "#111", emissive: "#fff", emissiveMap: tex, emissiveIntensity: tex ? 0.9 : 0 });
    const bx = c.x1 + 1.0, bz = c.z1 + 1.2;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.3, 1.75, 0.2), new THREE.MeshStandardMaterial({ color: "#1b1d21", roughness: 0.5 }));
    frame.position.set(bx, c.y + 3.4, bz);
    group.add(frame);
    for (const s of [1, -1]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 1.55), m);
      p.position.set(bx, c.y + 3.4, bz + s * 0.11);
      if (s < 0) p.rotation.y = Math.PI;
      group.add(p);
    }
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.6, 0.12), new THREE.MeshStandardMaterial({ color: "#4a5058" }));
      post.position.set(bx + s * 1.4, c.y + 1.3, bz);
      group.add(post);
    }
  }

  private hoopZ(team: number) {
    return team === 0 ? this.c.z1 - 0.75 : this.c.z0 + 0.75;
  }
  private get hx() {
    return (this.c.x0 + this.c.x1) / 2;
  }
  private pickSpot() {
    const team = this.ps[this.holder].team;
    const hz = this.hoopZ(team);
    const dir = team === 0 ? -1 : 1;
    const d = 1.8 + Math.random() * 5.2, a = (Math.random() - 0.5) * 2.4;
    this.spot.set(THREE.MathUtils.clamp(this.hx + Math.sin(a) * d, this.c.x0 + 0.6, this.c.x1 - 0.6), THREE.MathUtils.clamp(hz + dir * Math.cos(a) * d, this.c.z0 + 0.6, this.c.z1 - 0.6));
    this.holdT = 0;
  }

  private shoot() {
    const h = this.ps[this.holder];
    const hz = this.hoopZ(h.team);
    const dist = Math.hypot(h.x - this.hx, h.z - hz);
    this.flight.from.set(h.x, this.c.y + 2.25, h.z);
    this.flight.made = Math.random() < THREE.MathUtils.clamp(0.75 - dist * 0.06, 0.3, 0.7);
    const miss = this.flight.made ? 0 : 0.32;
    const a = Math.random() * Math.PI * 2;
    this.flight.to.set(this.hx + Math.cos(a) * miss, this.c.hoopY + 0.12, hz + Math.sin(a) * miss);
    this.flight.t = 0;
    this.flight.dur = 0.75 + dist * 0.07;
    this.flight.peak = 1.4 + dist * 0.18;
    this.flight.team = h.team;
    this.flight.pts = dist > 6.2 ? 3 : 2;
    this.mode = "flight";
    trigger(h, "shoot", 0.8);
  }

  /** The visitor shoots from (x, z) at the nearer hoop. */
  playerShot(x: number, z: number) {
    if (this.mine.active) return "Wait for the ball…";
    const hz = Math.abs(z - this.hoopZ(0)) < Math.abs(z - this.hoopZ(1)) ? this.hoopZ(0) : this.hoopZ(1);
    const dist = Math.hypot(x - this.hx, z - hz);
    if (!this.mine.ball) {
      this.mine.ball = this.ball.clone();
      this.mine.ball.material = new THREE.MeshStandardMaterial({ color: "#ff8a3d", roughness: 0.6 });
      this.ball.parent!.add(this.mine.ball);
    }
    const m = this.mine;
    m.made = Math.random() < THREE.MathUtils.clamp(0.92 - dist * 0.085, 0.12, 0.9);
    const miss = m.made ? 0 : 0.34;
    const a = Math.random() * Math.PI * 2;
    m.from.set(x, this.c.y + 2.3, z);
    m.to.set(this.hx + Math.cos(a) * miss, this.c.hoopY + 0.12, hz + Math.sin(a) * miss);
    m.t = 0;
    m.dur = 0.8 + dist * 0.07;
    m.pts = dist > 6.2 ? 3 : 2;
    m.active = true;
    m.drop = 0;
    m.ball!.visible = true;
    this.you.shots++;
    return `Shot from ${dist.toFixed(1)} m…`;
  }

  inside(x: number, z: number, m = 0.5) {
    return x > this.c.x0 - m && x < this.c.x1 + m && z > this.c.z0 - m && z < this.c.z1 + m;
  }

  update(dt: number) {
    const c = this.c;
    const hx = this.hx;
    this.wait = Math.max(0, this.wait - dt);
    const holder = this.ps[this.holder];
    if (this.mode === "held") {
      this.holdT += dt;
      holder.tx = this.spot.x;
      holder.tz = this.spot.y;
      holder.speed = 3.0;
      const hz = this.hoopZ(holder.team);
      for (const p of this.ps) {
        if (p === holder) continue;
        p.speed = 3.6;
        if (p.team === holder.team) {
          p.tx = THREE.MathUtils.clamp(hx - (this.spot.x - hx) * 0.8 + 1.5, c.x0 + 0.6, c.x1 - 0.6);
          p.tz = lerp(this.spot.y, hz, 0.35);
        } else {
          // Defenders: one on the ball, one on the other attacker.
          const mark = this.ps.find((q) => q.team === holder.team && q !== holder)!;
          const target = this.ps.indexOf(p) % 4 < 2 ? holder : mark;
          p.tx = lerp(target.x, hx, 0.25);
          p.tz = lerp(target.z, hz, 0.25);
        }
      }
      const fx = Math.sin(holder.yaw), fz = Math.cos(holder.yaw);
      const bounce = Math.abs(Math.sin(this.holdT * 7.5));
      this.pos.set(holder.x + fz * -0.32 + fx * 0.25, c.y + 0.13 + bounce * 0.75, holder.z - fx * -0.32 + fz * 0.25);
      if (Math.hypot(holder.x - this.spot.x, holder.z - this.spot.y) < 0.35 || this.holdT > 6) this.shoot();
    } else if (this.mode === "flight") {
      const f = this.flight;
      f.t += dt / f.dur;
      const s = Math.min(1, f.t);
      this.pos.lerpVectors(f.from, f.to, s);
      this.pos.y += 4 * f.peak * s * (1 - s) * 0.5;
      if (s >= 1) {
        if (f.made) {
          this.score[f.team] += f.pts;
          this.note = `${f.team ? "Blue" : "Red"} scores ${f.pts}!`;
          if (this.score[f.team] >= 21) {
            this.note = `${f.team ? "Blue" : "Red"} win ${this.score[0]}–${this.score[1]}! New game.`;
            this.score = [0, 0];
          }
          this.board.draw();
          this.mode = "drop";
          this.vel.set(0, -1, 0);
          this.wait = 0.7;
          this.holder = this.ps.findIndex((p) => p.team !== f.team);
        } else {
          this.note = "Off the rim — rebound!";
          this.mode = "loose";
          const away = new THREE.Vector3(this.pos.x - hx, 0, this.pos.z - this.hoopZ(f.team)).normalize();
          this.vel.set(away.x * 2.2 + (Math.random() - 0.5), 2.6, away.z * 2.2 + (Math.random() - 0.5));
        }
      }
      for (const p of this.ps) {
        p.tx = lerp(p.x, hx, 0.2);
        p.tz = lerp(p.z, this.hoopZ(f.team), 0.25);
      }
    } else {
      // Loose ball (rebound) or dropping through the net: physics, then the nearest player picks it up.
      this.vel.y -= 9.8 * dt;
      this.pos.addScaledVector(this.vel, dt);
      if (this.pos.y < c.y + 0.12) {
        this.pos.y = c.y + 0.12;
        this.vel.y = Math.abs(this.vel.y) * 0.6;
        this.vel.x *= 0.85;
        this.vel.z *= 0.85;
      }
      if (this.pos.x < c.x0 || this.pos.x > c.x1) this.vel.x *= -0.7;
      if (this.pos.z < c.z0 || this.pos.z > c.z1) this.vel.z *= -0.7;
      this.pos.x = THREE.MathUtils.clamp(this.pos.x, c.x0, c.x1);
      this.pos.z = THREE.MathUtils.clamp(this.pos.z, c.z0, c.z1);
      let best = 0, bd = Infinity;
      this.ps.forEach((p, i) => {
        const d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z) + (this.mode === "drop" && i !== this.holder ? 99 : 0);
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      for (const [i, p] of this.ps.entries()) {
        p.speed = 4.2;
        if (i === best) {
          p.tx = this.pos.x;
          p.tz = this.pos.z;
        }
      }
      if (bd < 0.6 && this.wait <= 0 && this.pos.y < c.y + 1.4) {
        this.holder = best;
        this.mode = "held";
        this.pickSpot();
      }
    }
    for (const p of this.ps) {
      moveMover(p, dt, this.pos.x, this.pos.z);
      p.x = THREE.MathUtils.clamp(p.x, c.x0 - 0.8, c.x1 + 0.8);
      p.z = THREE.MathUtils.clamp(p.z, c.z0 - 0.8, c.z1 + 0.8);
      animate(p, dt, c.y);
    }
    this.ball.position.copy(this.pos);
    this.ball.rotation.x += dt * 6;
    // The visitor's shot.
    const m = this.mine;
    if (m.active && m.ball) {
      if (m.drop <= 0) {
        m.t += dt / m.dur;
        const s = Math.min(1, m.t);
        m.ball.position.lerpVectors(m.from, m.to, s);
        m.ball.position.y += 4 * (1.5 + m.dur) * s * (1 - s) * 0.5;
        if (s >= 1) {
          m.drop = 1.2;
          if (m.made) {
            this.you.made++;
            this.you.pts += m.pts;
            this.mineNote = m.pts === 3 ? `THREE! Nothing but net. You: ${this.you.made}/${this.you.shots}` : `Swish! 2 points. You: ${this.you.made}/${this.you.shots}`;
          } else this.mineNote = `Clanked off the rim (${this.you.made}/${this.you.shots}) — Q to go again`;
          this.board.draw();
        }
      } else {
        m.drop -= dt;
        m.ball.position.y = Math.max(c.y + 0.12, m.ball.position.y - dt * 4);
        if (!m.made) m.ball.position.x += dt * 1.2;
        if (m.drop <= 0) {
          m.active = false;
          m.ball.visible = false;
        }
      }
    }
  }
}

/* ============================================================ tennis */

class Tennis {
  private ps: Mover[] = [];
  private ball: THREE.Mesh;
  private hitter = 0;
  private seg = 0;
  private t = 0;
  private from = new THREE.Vector3();
  private mid = new THREE.Vector3();
  private to = new THREE.Vector3();
  private pause = 0;
  rally = 0;
  best = 0;

  constructor(group: THREE.Group, private c: { x0: number; x1: number; z0: number; z1: number; y: number }) {
    const cx = (c.x0 + c.x1) / 2;
    for (let i = 0; i < 2; i++) {
      const av = player(i ? "#f4f4f4" : "#ffd23f", i ? "#1f3b6e" : "#2b2b2b", i + 5);
      const racket = new THREE.Group();
      const head = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.012, 6, 18), new THREE.MeshStandardMaterial({ color: i ? "#e24a3b" : "#2f62d6", roughness: 0.4 }));
      head.scale.y = 1.3;
      head.position.y = -0.33;
      const string = new THREE.Mesh(new THREE.CircleGeometry(0.125, 14), new THREE.MeshStandardMaterial({ color: "#e9e9e9", transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
      string.scale.y = 1.3;
      string.position.y = -0.33;
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.2, 6), new THREE.MeshStandardMaterial({ color: "#1d1d1d" }));
      handle.position.y = -0.12;
      racket.add(head, string, handle);
      racket.position.set(0, -0.12, 0.02);
      av.attach("handR", racket);
      group.add(av.root);
      this.ps.push({ av, x: cx, z: i ? c.z1 - 0.8 : c.z0 + 0.8, tx: cx, tz: i ? c.z1 - 0.8 : c.z0 + 0.8, yaw: i ? Math.PI : 0, speed: 4.5, v: 0, team: i, act: 0, actState: "idle" });
    }
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshStandardMaterial({ color: "#d7f23a", roughness: 0.6, emissive: "#6b7a10", emissiveIntensity: 0.3 }));
    group.add(this.ball);
    this.serve();
  }

  private serve() {
    const h = this.ps[this.hitter], r = this.ps[1 - this.hitter];
    const c = this.c;
    const tx = THREE.MathUtils.clamp((c.x0 + c.x1) / 2 + (Math.random() - 0.5) * (c.x1 - c.x0 - 1.6), c.x0 + 0.8, c.x1 - 0.8);
    const rz = r.team ? c.z1 - 0.8 : c.z0 + 0.8;
    this.from.set(h.x + 0.3, c.y + 1.0, h.z);
    this.to.set(tx, c.y + 1.0, rz);
    this.mid.set(lerp(h.x, tx, 0.72), c.y + 0.05, lerp(h.z, rz, 0.78));
    r.tx = tx - 0.35 * (r.team ? -1 : 1);
    r.tz = rz;
    this.seg = 0;
    this.t = 0;
    trigger(h, "swing", 0.55);
  }

  update(dt: number) {
    const c = this.c;
    if (this.pause > 0) {
      this.pause -= dt;
      if (this.pause <= 0) {
        this.rally = 0;
        this.serve();
      }
    } else if (this.seg === 0) {
      this.t += dt / 0.95;
      const s = Math.min(1, this.t);
      this.ball.position.lerpVectors(this.from, this.mid, s);
      this.ball.position.y += 4 * 1.7 * s * (1 - s);
      if (s >= 1) {
        this.seg = 1;
        this.t = 0;
      }
    } else {
      this.t += dt / 0.45;
      const s = Math.min(1, this.t);
      this.ball.position.lerpVectors(this.mid, this.to, s);
      this.ball.position.y += 4 * 0.9 * s * (1 - s);
      if (s >= 1) {
        if (Math.random() < 0.1) {
          this.pause = 1.6;
          this.best = Math.max(this.best, this.rally);
        } else {
          this.rally++;
          this.best = Math.max(this.best, this.rally);
          this.hitter = 1 - this.hitter;
          this.serve();
        }
      }
    }
    for (const p of this.ps) {
      moveMover(p, dt, this.ball.position.x, this.ball.position.z);
      animate(p, dt, c.y);
    }
  }
}

/* ============================================================ football */

class Football {
  private kids: Mover[] = [];
  private ball: THREE.Mesh;
  private pos = new THREE.Vector3();
  private vel = new THREE.Vector3();
  private cool: number[] = [];
  private reset = 0;
  goals = [0, 0];
  you = 0;
  note = "";
  /** A message about the visitor's own play (shown before anything else). */
  mineNote = "";
  kicked = false;

  constructor(group: THREE.Group, private c: { x0: number; x1: number; z0: number; z1: number; y: number; mouth: number }) {
    const cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2;
    for (let i = 0; i < 4; i++) {
      const team = i % 2;
      const av = player(team ? "#23306b" : "#f4f4f4", team ? "#f4f4f4" : "#23306b", i + 2, 0.7);
      group.add(av.root);
      this.kids.push({ av, x: cx + (team ? 3 : -3), z: cz + (i < 2 ? -2 : 2), tx: cx, tz: cz, yaw: 0, speed: 3.2, v: 0, team, act: 0, actState: "idle" });
      this.cool.push(0);
    }
    this.ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 1), new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.5, flatShading: true }));
    this.ball.castShadow = true;
    group.add(this.ball);
    this.pos.set(cx, c.y + 0.13, cz);
  }

  inside(x: number, z: number, m = 1) {
    return x > this.c.x0 - m && x < this.c.x1 + m && z > this.c.z0 - m && z < this.c.z1 + m;
  }

  private kick(dirX: number, dirZ: number, speed: number, lift: number) {
    const d = Math.hypot(dirX, dirZ) || 1;
    this.vel.set((dirX / d) * speed, lift, (dirZ / d) * speed);
  }

  update(dt: number, player: PlayerState | null) {
    const c = this.c;
    const cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2;
    this.kicked = false;
    if (this.reset > 0) {
      this.reset -= dt;
      if (this.reset <= 0) {
        this.pos.set(cx, c.y + 0.13, cz);
        this.vel.set(0, 0, 0);
      }
    }
    // Ball physics: gravity, bounce, rolling friction, rebound off the touchlines; goals at the x ends.
    this.vel.y -= 9.8 * dt;
    this.pos.addScaledVector(this.vel, dt);
    if (this.pos.y < c.y + 0.13) {
      this.pos.y = c.y + 0.13;
      this.vel.y = Math.abs(this.vel.y) > 1 ? Math.abs(this.vel.y) * 0.5 : 0;
      const f = Math.exp(-dt * 0.9);
      this.vel.x *= f;
      this.vel.z *= f;
    }
    if (this.pos.z < c.z0 + 0.2 || this.pos.z > c.z1 - 0.2) {
      this.vel.z *= -0.6;
      this.pos.z = THREE.MathUtils.clamp(this.pos.z, c.z0 + 0.2, c.z1 - 0.2);
    }
    const inMouth = Math.abs(this.pos.z - cz) < c.mouth && this.pos.y < c.y + 2;
    if (this.reset <= 0 && (this.pos.x < c.x0 + 0.5 || this.pos.x > c.x1 - 0.5)) {
      if (inMouth) {
        const scorer = this.pos.x > cx ? 0 : 1;
        this.goals[scorer]++;
        if (this.lastTouch === "you") {
          this.you++;
          this.mineNote = `GOAL! What a strike. Your goals: ${this.you}`;
        } else this.note = `Goal for ${scorer ? "Blue" : "White"}! ${this.goals[0]}–${this.goals[1]}`;
        this.reset = 1.8;
        this.vel.multiplyScalar(0.2);
      } else {
        this.vel.x *= -0.6;
      }
      this.pos.x = THREE.MathUtils.clamp(this.pos.x, c.x0 + 0.1, c.x1 - 0.1);
    }
    // Kids: the nearest of each side chases, the other holds a supporting position; kick at the other goal.
    for (const team of [0, 1]) {
      const mine = this.kids.filter((k) => k.team === team);
      mine.sort((a, b) => Math.hypot(a.x - this.pos.x, a.z - this.pos.z) - Math.hypot(b.x - this.pos.x, b.z - this.pos.z));
      mine[0].tx = this.pos.x - (team ? -0.35 : 0.35);
      mine[0].tz = this.pos.z;
      mine[0].speed = 3.4;
      mine[1].tx = lerp(this.pos.x, team ? c.x1 - 3 : c.x0 + 3, 0.5);
      mine[1].tz = lerp(cz, this.pos.z, 0.6);
      mine[1].speed = 2.4;
    }
    this.kids.forEach((k, i) => {
      this.cool[i] -= dt;
      if (this.reset <= 0 && this.cool[i] <= 0 && Math.hypot(k.x - this.pos.x, k.z - this.pos.z) < 0.5 && this.pos.y < c.y + 0.5) {
        const gx = k.team ? c.x0 : c.x1;
        if (Math.abs(gx - this.pos.x) > 6) {
          // Dribble or pass: a short ball forward, a little to either side.
          this.kick((gx > this.pos.x ? 1 : -1) * 3, (Math.random() - 0.5) * 3 + (cz - this.pos.z) * 0.15, 2.4 + Math.random() * 1.6, 0.25);
        } else {
          // Shot: about half of them go wide of the posts.
          this.kick(gx - this.pos.x, cz + (Math.random() - 0.5) * 10 - this.pos.z, 5 + Math.random() * 3, Math.random() < 0.3 ? 2.0 : 0.5);
        }
        this.cool[i] = 0.9;
        this.lastTouch = "kid";
        trigger(k, "kick", 0.45);
      }
      moveMover(k, dt, this.pos.x, this.pos.z);
      animate(k, dt, c.y);
    });
    // The visitor: run into the ball to kick it.
    if (player && this.reset <= 0) {
      const d = Math.hypot(player.x - this.pos.x, player.z - this.pos.z);
      const sp = Math.hypot(player.vx, player.vz);
      if (d < 0.6 && sp > 0.5 && this.pos.y < c.y + 0.6) {
        this.kick(player.vx, player.vz, Math.max(4.5, sp * 2.1), sp > 3 ? 2.2 : 0.8);
        this.lastTouch = "you";
        this.kicked = true;
        this.mineNote = sp > 3 ? "Big kick!" : "Nice touch.";
      }
    }
    this.ball.position.copy(this.pos);
    const sp = Math.hypot(this.vel.x, this.vel.z);
    if (sp > 0.05) this.ball.rotateOnWorldAxis(new THREE.Vector3(this.vel.z, 0, -this.vel.x).normalize(), (sp * dt) / 0.13);
  }
  private lastTouch: "you" | "kid" = "kid";
}

/* ============================================================ hub */

export class SportsGames {
  group = new THREE.Group();
  player: PlayerState | null = null;
  private basket: Basketball | null = null;
  private tennis: Tennis | null = null;
  private football: Football | null = null;
  private noteT = 0;
  private lastNote = "";
  private noteAt: "basket" | "football" | "" = "";
  private lastMine = false;
  /** True for one frame when the visitor kicked the football. */
  kicked = false;

  addBasketball(c: { x0: number; x1: number; z0: number; z1: number; y: number; hoopY: number }) {
    this.basket = new Basketball(this.group, c);
  }
  addTennis(c: { x0: number; x1: number; z0: number; z1: number; y: number }) {
    this.tennis = new Tennis(this.group, c);
  }
  addFootball(c: { x0: number; x1: number; z0: number; z1: number; y: number; mouth: number }) {
    this.football = new Football(this.group, c);
  }

  /** Can the visitor take a basketball shot here? */
  canShoot(x: number, z: number) {
    return !!this.basket?.inside(x, z);
  }
  /** Q on the court: take a shot. */
  shoot(x: number, z: number) {
    if (!this.basket || !this.basket.inside(x, z)) return null;
    return this.basket.playerShot(x, z);
  }

  /** HUD line for someone standing at (x, z), or null when not near a game. */
  status(x: number, z: number) {
    const near = this.noteAt === "basket" ? this.basket?.inside(x, z, 4) : this.noteAt === "football" ? this.football?.inside(x, z, 4) : false;
    if (this.noteT > 0 && near) return this.lastNote;
    if (this.basket?.inside(x, z)) {
      const b = this.basket;
      return `Basketball · Red ${b.score[0]} – ${b.score[1]} Blue · you ${b.you.made}/${b.you.shots} (${b.you.pts} pts) · Q to shoot`;
    }
    if (this.football?.inside(x, z)) {
      const f = this.football;
      return `School pitch · White ${f.goals[0]} – ${f.goals[1]} Blue · your goals ${f.you} · run into the ball to kick`;
    }
    return null;
  }

  update(dt: number) {
    dt = Math.min(dt, 0.05);
    this.basket?.update(dt);
    this.tennis?.update(dt);
    this.football?.update(dt, this.player);
    this.kicked = !!this.football?.kicked;
    // The visitor's own results win over the kids' commentary and stay up a little longer.
    const cands: [string, "basket" | "football", number][] = [
      [this.basket?.mineNote ?? "", "basket", 3.2],
      [this.football?.mineNote ?? "", "football", 2.6],
      [this.football?.note ?? "", "football", 2.2],
      [this.basket?.note ?? "", "basket", 2.2],
    ];
    const mineUp = this.noteT > 0.8 && this.lastMine;
    for (const [note, at, life] of cands) {
      if (!note) continue;
      const mine = life > 2.2;
      if (mineUp && !mine) break;
      this.lastNote = note;
      this.noteAt = at;
      this.noteT = life;
      this.lastMine = mine;
      break;
    }
    for (const g of [this.football, this.basket]) if (g) g.note = g.mineNote = "";
    this.noteT -= dt;
    if (this.noteT <= 0) this.lastNote = "";
  }
}
