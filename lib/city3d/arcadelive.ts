/**
 * Live play in the Waris Game Zone — what's on the screens is really happening:
 *
 *  - LiveChess: the regulars at chess table 4 play real games with the chess engine's rules (a
 *    quick player that develops its pieces, takes material and never misses a mate in one — no
 *    deep search, so the city never stutters), a move every few seconds.
 *    Their board is drawn from the actual position, the last move highlighted.
 *  - LiveRace: a Pulse GP race on the real circuit, six cars on the racing line with their own
 *    pace, lap after lap. The cabinets the regulars sit at show the onboard view of their car
 *    (the road bends with the circuit's real curvature at that point) with a live map and
 *    standings; the LED wall shows the leaderboard and your own record.
 */
import { RaceTrack } from "../games/racetrack";
import { LAPS, RIVALS, formatTime, loadRecord } from "../games/pulsegp";
import { legalMoves, makeMove, newGame, status, type Move, type Position } from "../games/chess";

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
/** Solid glyphs for both sides; white pieces are filled white with a dark outline. */
const GLYPH: Record<string, string> = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };

export class LiveChess {
  pos: Position = newGame();
  last: Move | null = null;
  moves = 0;
  result = "";
  private timer = 3;
  private rest = 0;
  /** Names of the two players (white, black). */
  constructor(public white = "Dev", public black = "Ira") {}

  /** A quick move: mate in one if there is one, else the biggest capture, else a sensible developing move. */
  private choose(): Move | null {
    const ms = legalMoves(this.pos);
    if (!ms.length) return null;
    let best: Move | null = null, bs = -Infinity;
    for (const m of ms) {
      const after = makeMove(this.pos, m);
      const st = status(after);
      let sc = Math.random() * 0.8;
      if (st.over && st.result !== "½-½") return m;
      if (m.captured) sc += VALUE[m.captured.toLowerCase()] * 2 - VALUE[m.piece.toLowerCase()] * 0.3;
      if (m.promo) sc += 8;
      if (!st.over && st.check) sc += 0.6;
      if (m.castle) sc += 1.5;
      // Opening sense: centre pawns forward, knights and bishops off the back rank.
      if (this.moves < 14) {
        const p = m.piece.toLowerCase(), toF = m.to % 8, toR = Math.floor(m.to / 8), fromR = Math.floor(m.from / 8);
        if (p === "p" && (toF === 3 || toF === 4) && (toR === 3 || toR === 4)) sc += 1.4;
        if ((p === "n" || p === "b") && (fromR === 0 || fromR === 7)) sc += 1.0;
        if (p === "q" || p === "k") sc -= 0.8;
      }
      if (st.over) sc -= 5; // don't settle for a draw
      if (sc > bs) {
        bs = sc;
        best = m;
      }
    }
    return best;
  }

  update(dt: number) {
    if (this.result) {
      this.rest -= dt;
      if (this.rest <= 0) {
        this.pos = newGame();
        this.last = null;
        this.moves = 0;
        this.result = "";
        this.timer = 3;
      }
      return false;
    }
    this.timer -= dt;
    if (this.timer > 0) return false;
    this.timer = 2.2 + Math.random() * 2.6;
    const m = this.choose();
    if (!m) return false;
    this.pos = makeMove(this.pos, m);
    this.last = m;
    this.moves++;
    const st = status(this.pos);
    if (st.over || this.moves > 160) {
      this.result = st.over ? (st.result === "1-0" ? `${this.white} wins · ${st.reason}` : st.result === "0-1" ? `${this.black} wins · ${st.reason}` : `Draw · ${st.reason}`) : "Draw agreed";
      this.rest = 7;
    }
    return true;
  }

  /** The board, as seen from the side of the table (white at the bottom). */
  draw(g: CanvasRenderingContext2D, W: number) {
    const s = W / 8;
    for (let r = 0; r < 8; r++)
      for (let f = 0; f < 8; f++) {
        const sq = (7 - r) * 8 + f;
        const hl = this.last && (this.last.from === sq || this.last.to === sq);
        g.fillStyle = hl ? ((r + f) % 2 ? "#7fa83a" : "#c7e07a") : (r + f) % 2 ? "#3a5b8c" : "#cfe2ff";
        g.fillRect(f * s, r * s, s, s);
        const p = this.pos.board[sq];
        if (p) {
          g.font = `${s * 0.82}px serif`;
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.fillStyle = p === p.toUpperCase() ? "#ffffff" : "#111111";
          g.strokeStyle = p === p.toUpperCase() ? "#111" : "#fff";
          g.lineWidth = 1.5;
          const ch = GLYPH[p.toLowerCase()];
          g.strokeText(ch, f * s + s / 2, r * s + s / 2 + s * 0.04);
          g.fillText(ch, f * s + s / 2, r * s + s / 2 + s * 0.04);
        }
      }
    if (this.result) {
      g.fillStyle = "rgba(0,0,0,0.6)";
      g.fillRect(0, W * 0.4, W, W * 0.2);
      g.fillStyle = "#fff";
      g.font = `bold ${W * 0.055}px system-ui, sans-serif`;
      g.textAlign = "center";
      g.fillText(this.result, W / 2, W / 2);
    }
  }
}

interface LiveCar {
  name: string;
  color: string;
  s: number;
  v: number;
  dist: number;
  skill: number;
  best: number;
  lapStart: number;
}

export class LiveRace {
  readonly track = new RaceTrack(600);
  cars: LiveCar[];
  t = 0;
  race = 1;
  private pause = 0;
  private mapK = 1;
  private mapO = [0, 0];

  constructor() {
    const roster = [...RIVALS, { name: "Tara", color: "#e04848" }];
    this.cars = roster.slice(0, 6).map((r, j) => ({ name: r.name, color: r.color, s: (this.track.L - 10 - j * 7) % this.track.L, v: 0, dist: -10 - j * 7, skill: 0.9 + Math.random() * 0.1, best: 0, lapStart: 0 }));
    const b = this.track.bounds;
    this.mapK = 1 / Math.max(b.x1 - b.x0, b.z1 - b.z0);
    this.mapO = [b.x0, b.z0];
  }

  update(dt: number) {
    const tr = this.track;
    if (this.pause > 0) {
      this.pause -= dt;
      if (this.pause <= 0) {
        this.race++;
        this.t = 0;
        this.cars.forEach((c, j) => {
          c.s = (tr.L - 10 - j * 7) % tr.L;
          c.dist = -10 - j * 7;
          c.v = 0;
          c.lapStart = 0;
          c.skill = 0.9 + Math.random() * 0.1;
        });
      }
      return;
    }
    this.t += dt;
    for (const c of this.cars) {
      const lapsBefore = Math.floor(c.dist / tr.L);
      let target = Math.min(tr.vmax[tr.idx(c.s + 4)], 70) * c.skill * (0.97 + Math.sin(this.t * 0.3 + c.skill * 40) * 0.03);
      // Don't drive through the car in front.
      for (const o of this.cars) {
        const d = tr.wrap(o.s - c.s);
        if (o !== c && d > 0 && d < 6) target = Math.min(target, o.v + (Math.random() < 0.004 ? 6 : -0.3));
      }
      const acc = c.v < target ? 10 * Math.max(0.15, 1 - c.v / 85) : -15;
      c.v = c.v < target ? Math.min(target, c.v + acc * dt) : Math.max(target, c.v + acc * dt);
      c.s = (c.s + c.v * dt) % tr.L;
      c.dist += c.v * dt;
      const lapsAfter = Math.floor(c.dist / tr.L);
      if (lapsAfter > lapsBefore) {
        if (lapsBefore >= 0) {
          const lt = this.t - c.lapStart;
          if (!c.best || lt < c.best) c.best = lt;
        }
        c.lapStart = this.t;
      }
    }
    if (this.cars.some((c) => c.dist >= LAPS * tr.L)) this.pause = 8;
  }

  order() {
    return [...this.cars].sort((a, b) => b.dist - a.dist);
  }

  /** Onboard view of car `k`: the road bends as the real circuit does under it. */
  drawOnboard(g: CanvasRenderingContext2D, k: number, W: number, H: number) {
    const c = this.cars[k % this.cars.length], tr = this.track;
    const sky = g.createLinearGradient(0, 0, 0, H / 2);
    sky.addColorStop(0, "#22306a");
    sky.addColorStop(0.6, "#e0708a");
    sky.addColorStop(1, "#ffbe7d");
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H / 2);
    g.fillStyle = "#4f8a3a";
    g.fillRect(0, H / 2, W, H / 2);
    // Upcoming curvature, accumulated into the road's sideways shift with distance.
    let shift = 0, dshift = 0;
    const rows = 40;
    const xs: number[] = [];
    for (let r = rows; r >= 0; r--) {
      const z = 2 + (rows - r) * 3;
      const K = tr.K[tr.idx(c.s + z)];
      dshift += K * 2.4;
      shift += dshift;
      xs[r] = -shift;
    }
    for (let r = 0; r < rows; r++) {
      const k0 = r / rows, k1 = (r + 1) / rows;
      const y0 = H / 2 + (k0 * k0) * (H / 2), y1 = H / 2 + (k1 * k1) * (H / 2);
      const w0 = 6 + k0 * k0 * W * 0.9, w1 = 6 + k1 * k1 * W * 0.9;
      const c0 = W / 2 + xs[r] * (1 - k0), c1 = W / 2 + xs[r + 1] * (1 - k1);
      const band = Math.floor((c.s * 0.6) / 4 + (1 / (k0 + 0.05)) * 2) % 2;
      g.fillStyle = band ? "#d22b2b" : "#f4f4f0";
      g.beginPath();
      g.moveTo(c0 - w0 * 0.58, y0);
      g.lineTo(c0 + w0 * 0.58, y0);
      g.lineTo(c1 + w1 * 0.58, y1);
      g.lineTo(c1 - w1 * 0.58, y1);
      g.fill();
      g.fillStyle = band ? "#4b4d52" : "#53555a";
      g.beginPath();
      g.moveTo(c0 - w0 / 2, y0);
      g.lineTo(c0 + w0 / 2, y0);
      g.lineTo(c1 + w1 / 2, y1);
      g.lineTo(c1 - w1 / 2, y1);
      g.fill();
    }
    // The bonnet.
    g.fillStyle = c.color;
    g.beginPath();
    g.ellipse(W / 2, H + H * 0.06, W * 0.42, H * 0.2, 0, Math.PI, 0);
    g.fill();
    // Overlay: LIVE, the driver, speed, position, lap; a little map.
    const ord = this.order(), pos = ord.indexOf(c) + 1, lap = Math.min(LAPS, Math.max(1, Math.floor(c.dist / tr.L) + 1));
    g.fillStyle = "rgba(0,0,0,0.55)";
    g.fillRect(4, 4, 96, 34);
    g.fillStyle = "#ff3b3b";
    g.beginPath();
    g.arc(13, 13, 4, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#fff";
    g.font = "bold 10px monospace";
    g.textAlign = "left";
    g.fillText("LIVE", 21, 16);
    g.font = "bold 11px system-ui, sans-serif";
    g.fillText(`P${pos} ${c.name}`, 8, 32);
    g.textAlign = "right";
    g.font = "bold 16px monospace";
    g.fillText(`${Math.round(c.v * 3.6)}`, W - 8, H - 10);
    g.font = "9px monospace";
    g.fillText(`LAP ${lap}/${LAPS}`, W - 8, 16);
    this.drawMap(g, W - 58, 22, 50, c);
    if (this.pause > 0) {
      g.fillStyle = "rgba(0,0,0,0.6)";
      g.fillRect(0, H / 2 - 16, W, 30);
      g.fillStyle = "#fff";
      g.textAlign = "center";
      g.font = "bold 14px system-ui, sans-serif";
      g.fillText(`🏁 ${ord[0].name} wins race ${this.race}`, W / 2, H / 2 + 4);
    }
  }

  drawMap(g: CanvasRenderingContext2D, x: number, y: number, size: number, me?: LiveCar) {
    const tr = this.track, k = this.mapK * size;
    g.strokeStyle = "rgba(255,255,255,0.85)";
    g.lineWidth = 2;
    g.beginPath();
    for (let i = 0; i <= tr.n; i += 6) {
      const j = i % tr.n, px = x + (tr.P[j * 3] - this.mapO[0]) * k, py = y + (tr.P[j * 3 + 2] - this.mapO[1]) * k;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.stroke();
    for (const c of this.cars) {
      const i = tr.idx(c.s);
      g.fillStyle = c.color;
      g.beginPath();
      g.arc(x + (tr.P[i * 3] - this.mapO[0]) * k, y + (tr.P[i * 3 + 2] - this.mapO[1]) * k, c === me ? 3.2 : 2.2, 0, Math.PI * 2);
      g.fill();
    }
  }

  /** The LED wall's leaderboard: the live race, the lap records, and yours. */
  drawBoard(g: CanvasRenderingContext2D, W: number, H: number) {
    g.fillStyle = "#07070d";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#ff3ea5";
    g.font = "bold 22px 'Arial Black', system-ui, sans-serif";
    g.textAlign = "left";
    g.fillText(`PULSE GP · LIVE · RACE ${this.race}`, 14, 28);
    const ord = this.order(), tr = this.track;
    g.font = "bold 15px system-ui, sans-serif";
    ord.forEach((c, i) => {
      const y = 52 + i * 21;
      g.fillStyle = c.color;
      g.fillRect(14, y - 12, 5, 15);
      g.fillStyle = "#fff";
      g.fillText(`${i + 1}  ${c.name}`, 26, y);
      g.fillStyle = "#9fe9ff";
      const gap = i === 0 ? `LAP ${Math.min(LAPS, Math.max(1, Math.floor(c.dist / tr.L) + 1))}/${LAPS}` : `+${((ord[0].dist - c.dist) / Math.max(20, c.v || 20)).toFixed(1)}s`;
      g.fillText(gap, 150, y);
      g.fillStyle = "rgba(255,255,255,0.55)";
      g.fillText(c.best ? formatTime(c.best) : "", 230, y);
    });
    this.drawMap(g, W - 170, 34, 150);
    const rec = loadRecord();
    g.fillStyle = "#2be4ff";
    g.font = "bold 14px system-ui, sans-serif";
    g.fillText(rec.best ? `YOUR BEST LAP ${formatTime(rec.best)} · WINS ${rec.wins}` : "SIT AT A CABINET (E) AND RACE THEM", 14, H - 10);
  }
}
