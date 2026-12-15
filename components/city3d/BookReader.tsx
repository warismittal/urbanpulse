"use client";
/**
 * Reading in the Grand Library: a shelf of books to choose from, then an open book — two pages
 * side by side on a wide screen, one on a phone — with page turns, a ribbon bookmark kept per
 * book on this device, text size and a sepia / night page.
 */
import { useEffect, useMemo, useState } from "react";
import { BOOKS, type Book } from "@/lib/city3d/books";

type Page = { chapter?: string; paras: string[] };

function paginate(book: Book, chars: number): Page[] {
  const pages: Page[] = [];
  for (const ch of book.chapters) {
    let cur: Page = { chapter: ch.title, paras: [] };
    let used = 160; // the chapter heading takes room
    const flush = () => {
      if (cur.paras.length || cur.chapter) pages.push(cur);
      cur = { paras: [] };
      used = 0;
    };
    for (const para of ch.text.split(/\n\s*\n/)) {
      let rest = para.trim();
      while (rest.length) {
        const room = chars - used;
        if (rest.length + 40 <= room) {
          cur.paras.push(rest);
          used += rest.length + 40;
          rest = "";
        } else if (room > 200) {
          // Break the paragraph at the last sentence (or word) that fits.
          let cut = rest.lastIndexOf(". ", room);
          if (cut < room * 0.5) cut = rest.lastIndexOf(" ", room);
          cut = Math.max(cut + 1, 1);
          cur.paras.push(rest.slice(0, cut).trim());
          rest = rest.slice(cut).trim();
          flush();
        } else flush();
      }
    }
    flush();
  }
  return pages;
}

function PageView({ p, n, paper, ink, size }: { p?: Page; n: number; paper: string; ink: string; size: number }) {
  return (
    <div className="relative h-full flex-1 overflow-hidden px-7 py-8" style={{ background: paper, color: ink, fontFamily: "Georgia, 'Times New Roman', serif", fontSize: size, lineHeight: 1.62 }}>
      {p?.chapter ? <h3 className="mb-4 text-center text-[1.15em] font-bold tracking-wide">{p.chapter}</h3> : null}
      {p?.paras.map((t, i) => (
        <p key={i} className="mb-3 whitespace-pre-line text-justify" style={{ textIndent: p.chapter && i === 0 ? 0 : "1.2em" }}>
          {t}
        </p>
      ))}
      <div className="absolute bottom-2 left-0 right-0 text-center text-[11px] opacity-50">{p ? n + 1 : ""}</div>
    </div>
  );
}

export default function BookReader({ onClose, onBook }: { onClose: () => void; onBook?: (b: Book | null) => void }) {
  const [book, setBook] = useState<Book | null>(null);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(17);
  const [night, setNight] = useState(false);
  const [wide, setWide] = useState(true);
  const [turn, setTurn] = useState<0 | 1 | -1>(0);
  useEffect(() => {
    const f = () => setWide(window.innerWidth >= 820);
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  const pages = useMemo(() => (book ? paginate(book, Math.round(1050 * (17 / size) ** 2)) : []), [book, size]);
  const step = wide ? 2 : 1;
  const open = (b: Book) => {
    setBook(b);
    onBook?.(b);
    let p = 0;
    try {
      p = Number(localStorage.getItem("urbanpulse:bookmark:" + b.id) || 0);
    } catch {
      /* no storage */
    }
    setPage(p);
  };
  useEffect(() => {
    if (!book) return;
    try {
      localStorage.setItem("urbanpulse:bookmark:" + book.id, String(page));
    } catch {
      /* no storage */
    }
  }, [book, page]);
  const go = (d: 1 | -1) => {
    const n = Math.max(0, Math.min(pages.length - 1, page + d * step));
    if (n === page) return;
    setTurn(d);
    setTimeout(() => {
      setPage(wide ? n - (n % 2) : n);
      setTurn(0);
    }, 260);
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!book) return;
      if (e.key === "ArrowRight" || e.key === "d") {
        go(1);
        e.stopPropagation();
      }
      if (e.key === "ArrowLeft" || e.key === "a") {
        go(-1);
        e.stopPropagation();
      }
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  });
  const paper = night ? "#1e1b17" : "#f6ecd6", ink = night ? "#d9ceb8" : "#2b2117";

  if (!book)
    return (
      <div className="flex h-full w-full flex-col bg-[#2a1f17] p-4 text-[#f3e6cc]">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <div className="text-[18px] font-semibold" style={{ fontFamily: "Georgia, serif" }}>
              📚 The Reading Shelf
            </div>
            <div className="text-[12px] opacity-70">Choose a book — your place is kept with a ribbon.</div>
          </div>
          <button className="rounded-md bg-white/10 px-3 py-1.5 text-[13px]" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="grid min-h-0 flex-1 grid-cols-2 gap-3 overflow-auto sm:grid-cols-3">
          {BOOKS.map((b) => (
            <button key={b.id} onClick={() => open(b)} className="group flex flex-col overflow-hidden rounded-md text-left shadow-lg ring-1 ring-black/40 transition-transform hover:-translate-y-1" style={{ background: b.cover.bg, color: b.cover.fg }}>
              <div className="flex aspect-[3/4] flex-col justify-between p-3" style={{ backgroundImage: "linear-gradient(90deg, rgba(0,0,0,0.35) 0 6%, transparent 9%)" }}>
                <div className="text-[30px]">{b.cover.motif}</div>
                <div>
                  <div className="text-[14px] font-bold leading-tight" style={{ fontFamily: "Georgia, serif" }}>
                    {b.title}
                  </div>
                  <div className="mt-1 text-[11px] opacity-80">
                    {b.author} · {b.year}
                  </div>
                </div>
              </div>
              <div className="bg-black/25 p-2 text-[11px] leading-4 opacity-90">{b.blurb}</div>
            </button>
          ))}
        </div>
      </div>
    );

  const left = pages[page], right = wide ? pages[page + 1] : undefined;
  return (
    <div className="flex h-full w-full flex-col bg-[#2a1f17] p-2 text-[#f3e6cc] sm:p-4">
      <div className="mb-2 flex flex-wrap items-center gap-2 text-[12px]">
        <button className="rounded-md bg-white/10 px-2.5 py-1.5" onClick={() => (setBook(null), onBook?.(null))}>
          ← Shelf
        </button>
        <div className="min-w-0 flex-1 truncate font-semibold" style={{ fontFamily: "Georgia, serif" }}>
          {book.title} <span className="opacity-60">· {book.author}</span>
        </div>
        <button className="rounded-md bg-white/10 px-2.5 py-1.5" onClick={() => setSize((s) => Math.max(13, s - 1))}>
          A−
        </button>
        <button className="rounded-md bg-white/10 px-2.5 py-1.5" onClick={() => setSize((s) => Math.min(24, s + 1))}>
          A+
        </button>
        <button className="rounded-md bg-white/10 px-2.5 py-1.5" onClick={() => setNight((v) => !v)}>
          {night ? "☀ Day" : "☾ Night"}
        </button>
        <button className="rounded-md bg-white/10 px-2.5 py-1.5" onClick={onClose}>
          Close
        </button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-stretch justify-center" style={{ perspective: 1600 }}>
        <div
          className="flex h-full w-full max-w-[1000px] overflow-hidden rounded-md shadow-2xl transition-transform duration-[260ms]"
          style={{ transform: turn ? `rotateY(${turn * -8}deg) translateX(${turn * -14}px)` : "none", opacity: turn ? 0.75 : 1 }}
        >
          <PageView p={left} n={page} paper={paper} ink={ink} size={size} />
          {wide ? (
            <>
              <div className="w-[3px]" style={{ background: "linear-gradient(90deg, rgba(0,0,0,0.25), rgba(0,0,0,0.05))" }} />
              <PageView p={right} n={page + 1} paper={paper} ink={ink} size={size} />
            </>
          ) : null}
        </div>
        <button aria-label="Previous page" className="absolute left-0 top-0 h-full w-1/5" onClick={() => go(-1)} />
        <button aria-label="Next page" className="absolute right-0 top-0 h-full w-1/5" onClick={() => go(1)} />
      </div>
      <div className="mt-2 flex items-center justify-center gap-3 text-[12px]">
        <button className="rounded-md bg-white/10 px-3 py-1.5" onClick={() => go(-1)}>
          ‹ Turn back
        </button>
        <span className="opacity-70">
          Page {page + 1}
          {wide && pages[page + 1] ? `–${page + 2}` : ""} of {pages.length}
        </span>
        <button className="rounded-md bg-white/10 px-3 py-1.5" onClick={() => go(1)}>
          Turn ›
        </button>
      </div>
    </div>
  );
}
