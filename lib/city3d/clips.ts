/**
 * Pulsegram clips: film a short vertical video of the 3D view (up to 15 s, with the music) and
 * keep it on this device to post, like and watch as Reels.
 *
 *  - Filming: each frame the engine draws is cropped to 9:16 (centre of the view — in selfie
 *    mode that's you) onto a small canvas, which a MediaRecorder turns into an MP4 (or WebM where
 *    MP4 recording isn't supported). The music joins as the soundtrack when it's playing.
 *  - Storage: IndexedDB (videos are too big for localStorage), newest first, the last 20 kept.
 */
import type { CityEngine } from "./engine";
import { getMusic } from "../music";

export interface Clip {
  id: string;
  t: number;
  blob: Blob;
  type: string;
  /** Seconds. */
  dur: number;
  thumb: string;
  caption: string;
  posted: boolean;
  likes: number;
  /** You liked it. */
  liked?: boolean;
}

/* ------------------------------------------------------------------ storage */

const DB = "urbanpulse-clips", STORE = "clips", KEEP = 20;

function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(STORE, mode);
    const q = f(t.objectStore(STORE));
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
    t.oncomplete = () => d.close();
  });
}

export const clipStore = {
  async list(): Promise<Clip[]> {
    try {
      const all = (await tx("readonly", (s) => s.getAll())) as Clip[];
      return all.sort((a, b) => b.t - a.t);
    } catch {
      return [];
    }
  },
  async put(c: Clip) {
    await tx("readwrite", (s) => s.put(c));
    const all = await clipStore.list();
    for (const old of all.slice(KEEP)) await tx("readwrite", (s) => s.delete(old.id));
  },
  async update(id: string, patch: Partial<Clip>) {
    const c = (await tx("readonly", (s) => s.get(id))) as Clip | undefined;
    if (c) await tx("readwrite", (s) => s.put({ ...c, ...patch }));
  },
  async remove(id: string) {
    await tx("readwrite", (s) => s.delete(id));
  },
};

/* ------------------------------------------------------------------ filming */

export const CLIP_MAX = 15;
const W = 540, H = 960;

function pickType() {
  if (typeof MediaRecorder === "undefined") return "";
  for (const t of ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]) if (MediaRecorder.isTypeSupported(t)) return t;
  return "";
}
export const canFilm = () => typeof window !== "undefined" && !!pickType() && typeof HTMLCanvasElement.prototype.captureStream === "function";

type Listener = (s: { recording: boolean; secs: number }) => void;

class ClipRecorder {
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private draw: ((c: HTMLCanvasElement) => void) | null = null;
  private engine: CityEngine | null = null;
  private started = 0;
  private timer = 0;
  private thumb = "";
  private listeners = new Set<Listener>();
  /** The last clip filmed (until it's posted or thrown away). */
  onSaved: ((c: Clip) => void) | null = null;

  get recording() {
    return !!this.rec;
  }
  get secs() {
    return this.rec ? (performance.now() - this.started) / 1000 : 0;
  }
  subscribe(f: Listener) {
    this.listeners.add(f);
    return () => {
      this.listeners.delete(f);
    };
  }
  private emit() {
    for (const f of this.listeners) f({ recording: this.recording, secs: this.secs });
  }

  start(engine: CityEngine) {
    if (this.rec) return;
    const type = pickType();
    if (!type) return;
    const cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    const g = cv.getContext("2d");
    if (!g) return;
    g.fillStyle = "#000";
    g.fillRect(0, 0, W, H);
    // Every frame the city draws: crop the middle 9:16 onto our canvas.
    let frames = 0;
    this.draw = (src) => {
      const r = Math.min(src.width / W, src.height / H);
      const sw = W * r, sh = H * r;
      g.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, W, H);
      if (++frames === 8) this.thumb = cv.toDataURL("image/jpeg", 0.7);
    };
    engine.afterRender.add(this.draw);
    this.engine = engine;
    const stream = cv.captureStream(30);
    const audio = getMusic()?.captureTrack();
    if (audio) stream.addTrack(audio);
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 3_000_000 });
    this.chunks = [];
    rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    rec.onstop = () => {
      const dur = (performance.now() - this.started) / 1000;
      const blob = new Blob(this.chunks, { type: type.split(";")[0] });
      this.chunks = [];
      const clip: Clip = { id: `c${Date.now()}`, t: Date.now(), blob, type: blob.type, dur, thumb: this.thumb, caption: "", posted: false, likes: 0 };
      clipStore
        .put(clip)
        .catch(() => {})
        .finally(() => this.onSaved?.(clip));
    };
    rec.start(500);
    this.rec = rec;
    this.started = performance.now();
    this.timer = window.setInterval(() => {
      this.emit();
      if (this.secs >= CLIP_MAX) this.stop();
    }, 250);
    this.emit();
  }

  stop() {
    const rec = this.rec;
    if (!rec) return;
    this.rec = null;
    window.clearInterval(this.timer);
    if (this.draw) this.engine?.afterRender.delete(this.draw);
    this.draw = null;
    try {
      rec.stop();
    } catch {
      /* already stopped */
    }
    // (the music track stays alive for the next clip; only the canvas stream ends)
    for (const t of rec.stream.getVideoTracks()) t.stop();
    this.emit();
  }
}

export const clipRecorder = new ClipRecorder();
