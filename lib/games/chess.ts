/**
 * A small, complete chess engine for the Game Zone and the phone: full rules (castling,
 * en passant, promotion, check, checkmate, stalemate, the fifty-move rule, bare kings) and a
 * computer opponent (alpha-beta search with move ordering and piece-square tables).
 *
 * Board: 64 squares, index = rank * 8 + file, rank 0 = White's back rank ("a1" = 0, "h8" = 63).
 * Pieces: "PNBRQK" for White, "pnbrqk" for Black, "" for empty.
 */

export type Side = "w" | "b";
export interface Move {
  from: number;
  to: number;
  piece: string;
  captured: string;
  promo?: string;
  castle?: "K" | "Q";
  ep?: boolean;
}
export interface Position {
  board: string[];
  turn: Side;
  castling: string;
  ep: number;
  half: number;
  full: number;
}

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR";

export function newGame(): Position {
  const board: string[] = new Array(64).fill("");
  START.split("/").forEach((row, i) => {
    const rank = 7 - i;
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) f += Number(ch);
      else board[rank * 8 + f++] = ch;
    }
  });
  return { board, turn: "w", castling: "KQkq", ep: -1, half: 0, full: 1 };
}

export const sideOf = (p: string): Side | null => (p ? (p === p.toUpperCase() ? "w" : "b") : null);
export const squareName = (i: number) => "abcdefgh"[i % 8] + (Math.floor(i / 8) + 1);
const onBoard = (f: number, r: number) => f >= 0 && f < 8 && r >= 0 && r < 8;

const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const KING = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const ROOK = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const BISHOP = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

/** Is square `sq` attacked by side `by`? */
export function attacked(b: string[], sq: number, by: Side): boolean {
  const f = sq % 8, r = Math.floor(sq / 8);
  const own = (p: string, t: string) => p === (by === "w" ? t.toUpperCase() : t);
  // Pawns.
  const dir = by === "w" ? -1 : 1;
  for (const df of [-1, 1]) if (onBoard(f + df, r + dir) && own(b[(r + dir) * 8 + f + df], "p")) return true;
  for (const [df, dr] of KNIGHT) if (onBoard(f + df, r + dr) && own(b[(r + dr) * 8 + f + df], "n")) return true;
  for (const [df, dr] of KING) if (onBoard(f + df, r + dr) && own(b[(r + dr) * 8 + f + df], "k")) return true;
  for (const [dirs, pcs] of [[ROOK, ["r", "q"]], [BISHOP, ["b", "q"]]] as const)
    for (const [df, dr] of dirs) {
      let ff = f + df, rr = r + dr;
      while (onBoard(ff, rr)) {
        const p = b[rr * 8 + ff];
        if (p) {
          if (pcs.some((t) => own(p, t))) return true;
          break;
        }
        ff += df;
        rr += dr;
      }
    }
  return false;
}

export function inCheck(pos: Position, side: Side = pos.turn) {
  const k = pos.board.indexOf(side === "w" ? "K" : "k");
  return k >= 0 && attacked(pos.board, k, side === "w" ? "b" : "w");
}

function pseudo(pos: Position): Move[] {
  const { board: b, turn } = pos;
  const out: Move[] = [];
  const them: Side = turn === "w" ? "b" : "w";
  const push = (from: number, to: number, promo?: string) => out.push({ from, to, piece: b[from], captured: b[to], promo });
  for (let sq = 0; sq < 64; sq++) {
    const p = b[sq];
    if (!p || sideOf(p) !== turn) continue;
    const f = sq % 8, r = Math.floor(sq / 8), t = p.toLowerCase();
    if (t === "p") {
      const dir = turn === "w" ? 1 : -1, start = turn === "w" ? 1 : 6, last = turn === "w" ? 7 : 0;
      const one = sq + dir * 8;
      const promoteTo = (to: number) => (Math.floor(to / 8) === last ? (["q", "r", "b", "n"] as const).forEach((q) => push(sq, to, turn === "w" ? q.toUpperCase() : q)) : push(sq, to));
      if (onBoard(f, r + dir) && !b[one]) {
        promoteTo(one);
        if (r === start && !b[one + dir * 8]) push(sq, one + dir * 8);
      }
      for (const df of [-1, 1]) {
        if (!onBoard(f + df, r + dir)) continue;
        const to = (r + dir) * 8 + f + df;
        if (b[to] && sideOf(b[to]) === them) promoteTo(to);
        else if (to === pos.ep) out.push({ from: sq, to, piece: p, captured: turn === "w" ? "p" : "P", ep: true });
      }
    } else if (t === "n" || t === "k") {
      for (const [df, dr] of t === "n" ? KNIGHT : KING) {
        if (!onBoard(f + df, r + dr)) continue;
        const to = (r + dr) * 8 + f + df;
        if (!b[to] || sideOf(b[to]) === them) push(sq, to);
      }
      if (t === "k") {
        // Castling: rights, empty squares between, and not through or out of check.
        const home = turn === "w" ? 4 : 60;
        if (sq === home && !attacked(b, home, them)) {
          const K = turn === "w" ? "K" : "k", Q = turn === "w" ? "Q" : "q";
          if (pos.castling.includes(K) && !b[home + 1] && !b[home + 2] && b[home + 3] === (turn === "w" ? "R" : "r") && !attacked(b, home + 1, them) && !attacked(b, home + 2, them))
            out.push({ from: home, to: home + 2, piece: p, captured: "", castle: "K" });
          if (pos.castling.includes(Q) && !b[home - 1] && !b[home - 2] && !b[home - 3] && b[home - 4] === (turn === "w" ? "R" : "r") && !attacked(b, home - 1, them) && !attacked(b, home - 2, them))
            out.push({ from: home, to: home - 2, piece: p, captured: "", castle: "Q" });
        }
      }
    } else {
      const dirs = t === "r" ? ROOK : t === "b" ? BISHOP : [...ROOK, ...BISHOP];
      for (const [df, dr] of dirs) {
        let ff = f + df, rr = r + dr;
        while (onBoard(ff, rr)) {
          const to = rr * 8 + ff;
          if (b[to]) {
            if (sideOf(b[to]) === them) push(sq, to);
            break;
          }
          push(sq, to);
          ff += df;
          rr += dr;
        }
      }
    }
  }
  return out;
}

export function makeMove(pos: Position, m: Move): Position {
  const b = pos.board.slice();
  b[m.to] = m.promo ?? m.piece;
  b[m.from] = "";
  if (m.ep) b[m.to + (pos.turn === "w" ? -8 : 8)] = "";
  if (m.castle) {
    const home = pos.turn === "w" ? 0 : 56;
    if (m.castle === "K") {
      b[home + 5] = b[home + 7];
      b[home + 7] = "";
    } else {
      b[home + 3] = b[home];
      b[home] = "";
    }
  }
  let castling = pos.castling;
  const strip = (s: string) => (castling = castling.replace(s, ""));
  if (m.piece === "K") {
    strip("K");
    strip("Q");
  }
  if (m.piece === "k") {
    strip("k");
    strip("q");
  }
  for (const [sq, c] of [[0, "Q"], [7, "K"], [56, "q"], [63, "k"]] as const) if (m.from === sq || m.to === sq) strip(c);
  const pawn = m.piece.toLowerCase() === "p";
  return {
    board: b,
    turn: pos.turn === "w" ? "b" : "w",
    castling,
    ep: pawn && Math.abs(m.to - m.from) === 16 ? (m.from + m.to) / 2 : -1,
    half: pawn || m.captured ? 0 : pos.half + 1,
    full: pos.full + (pos.turn === "b" ? 1 : 0),
  };
}

/** Legal moves for the side to move. */
export function legalMoves(pos: Position): Move[] {
  return pseudo(pos).filter((m) => !inCheck(makeMove(pos, m), pos.turn));
}

function insufficient(b: string[]) {
  const pcs = b.filter((p) => p && p.toLowerCase() !== "k");
  if (!pcs.length) return true;
  return pcs.length === 1 && "nbNB".includes(pcs[0]);
}

export type Status = { over: false; check: boolean } | { over: true; result: "1-0" | "0-1" | "½-½"; reason: string };
export function status(pos: Position): Status {
  const moves = legalMoves(pos);
  const check = inCheck(pos);
  if (!moves.length) return check ? { over: true, result: pos.turn === "w" ? "0-1" : "1-0", reason: "Checkmate" } : { over: true, result: "½-½", reason: "Stalemate" };
  if (pos.half >= 100) return { over: true, result: "½-½", reason: "Fifty-move rule" };
  if (insufficient(pos.board)) return { over: true, result: "½-½", reason: "Insufficient material" };
  return { over: false, check };
}

/* ------------------------------------------------------------------ the computer */

const VAL: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
// Piece-square tables from White's side (rank 7 first, as you'd draw the board).
const PST: Record<string, number[]> = {
  p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
};

/** Score from the side to move's point of view (centipawns). */
function evaluate(pos: Position) {
  let s = 0;
  for (let sq = 0; sq < 64; sq++) {
    const p = pos.board[sq];
    if (!p) continue;
    const t = p.toLowerCase(), white = p !== t;
    const r = Math.floor(sq / 8), f = sq % 8;
    const idx = white ? (7 - r) * 8 + f : r * 8 + f;
    const v = VAL[t] + PST[t][idx];
    s += white ? v : -v;
  }
  return pos.turn === "w" ? s : -s;
}

function order(moves: Move[]) {
  // Captures first, the most valuable victim by the least valuable attacker; promotions too.
  return moves.sort((a, b) => (b.captured ? VAL[b.captured.toLowerCase()] * 10 - VAL[b.piece.toLowerCase()] : 0) + (b.promo ? 800 : 0) - ((a.captured ? VAL[a.captured.toLowerCase()] * 10 - VAL[a.piece.toLowerCase()] : 0) + (a.promo ? 800 : 0)));
}

function search(pos: Position, depth: number, alpha: number, beta: number, ply: number, stats: { nodes: number }): number {
  stats.nodes++;
  const moves = legalMoves(pos);
  if (!moves.length) return inCheck(pos) ? -100000 + ply : 0;
  if (depth === 0) return quiesce(pos, alpha, beta, 4, stats);
  for (const m of order(moves)) {
    const v = -search(makeMove(pos, m), depth - 1, -beta, -alpha, ply + 1, stats);
    if (v >= beta) return beta;
    if (v > alpha) alpha = v;
  }
  return alpha;
}

function quiesce(pos: Position, alpha: number, beta: number, left: number, stats: { nodes: number }): number {
  stats.nodes++;
  const stand = evaluate(pos);
  if (stand >= beta) return beta;
  if (stand > alpha) alpha = stand;
  if (left === 0) return alpha;
  for (const m of order(legalMoves(pos).filter((m) => m.captured || m.promo))) {
    const v = -quiesce(makeMove(pos, m), -beta, -alpha, left - 1, stats);
    if (v >= beta) return beta;
    if (v > alpha) alpha = v;
  }
  return alpha;
}

/** The computer's move: level 1 (casual) to 3 (strong). */
export function bestMove(pos: Position, level: 1 | 2 | 3 = 2): Move | null {
  const moves = legalMoves(pos);
  if (!moves.length) return null;
  const stats = { nodes: 0 };
  if (level === 1) {
    // Casual: a shallow look with a pinch of randomness (it still takes a free piece or a mate).
    let best: Move | null = null, bestV = -Infinity;
    for (const m of order(moves)) {
      const raw = -search(makeMove(pos, m), 0, -Infinity, Infinity, 1, stats);
      const v = raw > 50000 ? raw : raw + (Math.random() - 0.5) * 120;
      if (v > bestV) {
        bestV = v;
        best = m;
      }
    }
    return best;
  }
  // Exact ties are kept and one picked at random, so games vary.
  let best: Move[] = [], bestV = -Infinity;
  for (const m of order(moves)) {
    const v = -search(makeMove(pos, m), level - 1, -Infinity, bestV === -Infinity ? Infinity : -bestV + 1, 1, stats);
    if (v > bestV) {
      bestV = v;
      best = [m];
    } else if (v === bestV) best.push(m);
  }
  return best[Math.floor(Math.random() * best.length)];
}

/** Short algebraic notation for the move list. */
export function san(pos: Position, m: Move): string {
  if (m.castle) return m.castle === "K" ? "O-O" : "O-O-O";
  const t = m.piece.toUpperCase();
  const after = makeMove(pos, m);
  const st = status(after);
  const suffix = st.over && st.reason === "Checkmate" ? "#" : !st.over && st.check ? "+" : "";
  const cap = m.captured ? "x" : "";
  if (t === "P") return (cap ? "abcdefgh"[m.from % 8] : "") + cap + squareName(m.to) + (m.promo ? "=" + m.promo.toUpperCase() : "") + suffix;
  // Disambiguate when two of the same piece could go there.
  const twins = legalMoves(pos).filter((o) => o.piece === m.piece && o.to === m.to && o.from !== m.from);
  const dis = twins.length ? (twins.some((o) => o.from % 8 === m.from % 8) ? squareName(m.from)[1] : squareName(m.from)[0]) : "";
  return t + dis + cap + squareName(m.to) + suffix;
}
