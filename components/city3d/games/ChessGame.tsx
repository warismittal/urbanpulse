"use client";
/**
 * Chess against the computer (or a friend on the same screen): tap a piece, tap where it goes.
 * Legal moves are dotted, the last move and a king in check are highlighted, pawns promote
 * (queen, rook, bishop or knight), and the move list, captured pieces and result are shown.
 */
import { useEffect, useMemo, useState } from "react";
import { bestMove, legalMoves, makeMove, newGame, san, sideOf, status, type Move, type Position } from "@/lib/games/chess";

const GLYPH: Record<string, string> = { K: "♔", Q: "♕", R: "♖", B: "♗", N: "♘", P: "♙", k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };

export default function ChessGame({ compact = false }: { compact?: boolean }) {
  const [hist, setHist] = useState<{ pos: Position; move?: Move; san?: string }[]>(() => [{ pos: newGame() }]);
  const [sel, setSel] = useState<number | null>(null);
  const [vsAI, setVsAI] = useState(true);
  const [level, setLevel] = useState<1 | 2 | 3>(2);
  const [youPlay, setYouPlay] = useState<"w" | "b">("w");
  const [promo, setPromo] = useState<Move[] | null>(null);
  const pos = hist[hist.length - 1].pos;
  const last = hist[hist.length - 1].move;
  const st = useMemo(() => status(pos), [pos]);
  const moves = useMemo(() => legalMoves(pos), [pos]);
  const targets = sel === null ? [] : moves.filter((m) => m.from === sel);
  const kingSq = !st.over && st.check ? pos.board.indexOf(pos.turn === "w" ? "K" : "k") : -1;

  const play = (m: Move) => {
    setHist((h) => [...h, { pos: makeMove(h[h.length - 1].pos, m), move: m, san: san(h[h.length - 1].pos, m) }]);
    setSel(null);
    setPromo(null);
  };
  // The computer replies (after a breath, so you see your move land).
  const thinking = vsAI && !st.over && pos.turn !== youPlay;
  useEffect(() => {
    if (!vsAI || st.over || pos.turn === youPlay) return;
    const id = setTimeout(() => {
      const m = bestMove(pos, level);
      if (m) play(m.promo ? { ...m, promo: pos.turn === "w" ? "Q" : "q" } : m);
    }, 350);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos, vsAI, youPlay, level]);

  const click = (sq: number) => {
    if (st.over || thinking || (vsAI && pos.turn !== youPlay)) return;
    const choices = targets.filter((m) => m.to === sq);
    if (choices.length > 1) return setPromo(choices); // a promotion: choose the piece
    if (choices.length === 1) return play(choices[0]);
    setSel(pos.board[sq] && sideOf(pos.board[sq]) === pos.turn ? sq : null);
  };
  const undo = () => {
    setSel(null);
    setHist((h) => (h.length <= 1 ? h : h.slice(0, Math.max(1, h.length - (vsAI ? 2 : 1)))));
  };
  const reset = (side = youPlay) => {
    setHist([{ pos: newGame() }]);
    setSel(null);
    setYouPlay(side);
  };
  const flip = youPlay === "b";
  const order = Array.from({ length: 64 }, (_, i) => {
    const r = 7 - Math.floor(i / 8), f = i % 8;
    return flip ? (7 - r) * 8 + (7 - f) : r * 8 + f;
  });
  const captured = (side: "w" | "b") => {
    const start = "PPPPPPPPNNBBRRQ";
    const have = pos.board.filter((p) => p && sideOf(p) === side).join("");
    let out = "";
    for (const t of "QRBNP") {
      const c = side === "w" ? t : t.toLowerCase();
      const n = [...start].filter((x) => x === t).length - [...have].filter((x) => x === c).length;
      out += (GLYPH[c.toLowerCase()] + "\uFE0E").repeat(Math.max(0, n));
    }
    return out;
  };
  const turnText = st.over ? `${st.reason} · ${st.result}` : thinking ? "Thinking…" : `${pos.turn === "w" ? "White" : "Black"} to move${st.check ? " — check!" : ""}`;

  return (
    <div className={"flex h-full w-full flex-col gap-2 bg-[#1b1d22] p-2 text-white " + (compact ? "" : "sm:flex-row sm:p-3")}>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center">
        <div className="mb-1 h-5 text-[13px] text-white/70">{captured(flip ? "b" : "w")}</div>
        <div className="grid aspect-square w-full max-w-[min(70vh,520px)] grid-cols-8 overflow-hidden rounded-md shadow-2xl ring-1 ring-white/10">
          {order.map((sq) => {
            const r = Math.floor(sq / 8), f = sq % 8;
            const light = (r + f) % 2 === 1;
            const p = pos.board[sq];
            const isT = targets.some((m) => m.to === sq);
            const hl = sel === sq || (last && (last.from === sq || last.to === sq));
            return (
              <button
                key={sq}
                onClick={() => click(sq)}
                className="relative grid aspect-square place-items-center text-[clamp(18px,5.4vmin,44px)] leading-none"
                style={{ background: sq === kingSq ? "#d9534f" : hl ? (light ? "#f2e28a" : "#c9b44a") : light ? "#ecdab9" : "#ae8a68" }}
              >
                {p ? <span style={{ color: sideOf(p) === "w" ? "#fffdf8" : "#16120e", textShadow: sideOf(p) === "w" ? "0 0 2px #000, 0 1px 1px #000" : "0 0 1px #fff8" }}>{GLYPH[p.toLowerCase()] + "\uFE0E"}</span> : null}
                {isT ? <span className={"absolute rounded-full " + (p ? "inset-1 border-4 border-black/30" : "h-1/4 w-1/4 bg-black/30")} /> : null}
                {f === (flip ? 7 : 0) ? <span className="absolute left-0.5 top-0 text-[9px] text-black/50">{r + 1}</span> : null}
                {r === (flip ? 7 : 0) ? <span className="absolute bottom-0 right-1 text-[9px] text-black/50">{"abcdefgh"[f]}</span> : null}
              </button>
            );
          })}
        </div>
        <div className="mt-1 h-5 text-[13px] text-white/70">{captured(flip ? "w" : "b")}</div>
      </div>
      <div className={"flex shrink-0 flex-col gap-2 text-[13px] " + (compact ? "" : "sm:w-56")}>
        <div className="rounded-lg bg-white/10 px-3 py-2 font-semibold">{turnText}</div>
        <div className="flex flex-wrap gap-1.5">
          <button className="rounded-md bg-white/10 px-2.5 py-1.5" onClick={() => setVsAI((v) => !v)}>
            {vsAI ? "🤖 vs computer" : "👥 two players"}
          </button>
          {vsAI ? (
            <button className="rounded-md bg-white/10 px-2.5 py-1.5" onClick={() => setLevel((l) => ((l % 3) + 1) as 1 | 2 | 3)}>
              Level: {["", "casual", "club", "strong"][level]}
            </button>
          ) : null}
          <button className="rounded-md bg-white/10 px-2.5 py-1.5" onClick={undo}>
            ↶ Undo
          </button>
          <button className="rounded-md bg-white/10 px-2.5 py-1.5" onClick={() => reset(youPlay)}>
            New game
          </button>
          <button className="rounded-md bg-white/10 px-2.5 py-1.5" onClick={() => reset(youPlay === "w" ? "b" : "w")}>
            Play {youPlay === "w" ? "Black" : "White"}
          </button>
        </div>
        <div className="max-h-40 overflow-auto rounded-lg bg-black/30 p-2 font-mono text-[12px] leading-5 sm:max-h-none sm:flex-1">
          {hist.slice(1).reduce<string[]>((acc, h, i) => {
            if (i % 2 === 0) acc.push(`${i / 2 + 1}. ${h.san}`);
            else acc[acc.length - 1] += `  ${h.san}`;
            return acc;
          }, []).map((l, i) => (
            <div key={i}>{l}</div>
          ))}
        </div>
      </div>
      {promo ? (
        <div className="absolute inset-0 grid place-items-center bg-black/60">
          <div className="flex gap-2 rounded-xl bg-white p-3">
            {promo.map((m) => (
              <button key={m.promo} className="grid h-14 w-14 place-items-center rounded-lg bg-[#ecdab9] text-[36px] text-black" onClick={() => play(m)}>
                {GLYPH[m.promo!.toLowerCase()] + "\uFE0E"}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
