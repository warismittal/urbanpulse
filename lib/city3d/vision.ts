/**
 * Computer vision on the Waris Palace CCTV feeds, drawn YOLOv8-style
 * (class-coloured boxes, "label 0.91", track ids).
 *
 * Two engines:
 *  - Real YOLOv8 (ONNX): if `/models/yolov8n.onnx` is served (put the file in
 *    `public/models/`), onnxruntime-web is loaded from the jsDelivr CDN and the
 *    model runs on each feed's actual pixels (WebGPU when available, else WASM).
 *    Output [1, 84, N] is decoded (cx, cy, w, h + 80 COCO class scores) with
 *    confidence filtering and class-wise NMS.
 *  - Scene tracker (fallback, always available): every person / vehicle /
 *    animal the simulation knows about is projected through the CCTV camera
 *    into a 2D box, with a confidence that falls off with distance and size.
 *    These are ground-truth boxes from the 3D scene, not a neural network.
 *
 * Tracking (both engines): greedy IoU matching keeps the same id on an object
 * from frame to frame.
 */
import * as THREE from "three";

export interface VisionTarget {
  id: string;
  cls: "person" | "car" | "truck" | "bus" | "motorcycle" | "bicycle" | "dog" | "cat";
  /** Ground point and size (m). */
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d?: number;
}

export interface Detection {
  cls: string;
  conf: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  track: number;
}

const COLORS: Record<string, string> = {
  person: "#ff3b30",
  car: "#34c759",
  truck: "#ff9500",
  bus: "#ffcc00",
  motorcycle: "#5ac8fa",
  bicycle: "#af52de",
  dog: "#ff2d55",
  cat: "#ff2d55",
};

const COCO = ["person", "bicycle", "car", "motorcycle", "airplane", "bus", "train", "truck", "boat", "traffic light", "fire hydrant", "stop sign", "parking meter", "bench", "bird", "cat", "dog", "horse", "sheep", "cow", "elephant", "bear", "zebra", "giraffe", "backpack", "umbrella", "handbag", "tie", "suitcase", "frisbee", "skis", "snowboard", "sports ball", "kite", "baseball bat", "baseball glove", "skateboard", "surfboard", "tennis racket", "bottle", "wine glass", "cup", "fork", "knife", "spoon", "bowl", "banana", "apple", "sandwich", "orange", "broccoli", "carrot", "hot dog", "pizza", "donut", "cake", "chair", "couch", "potted plant", "bed", "dining table", "toilet", "tv", "laptop", "mouse", "remote", "keyboard", "cell phone", "microwave", "oven", "toaster", "sink", "refrigerator", "book", "clock", "vase", "scissors", "teddy bear", "hair drier", "toothbrush"];

/* ------------------------------------------------------------------ ONNX */

type Ort = {
  InferenceSession: { create: (url: string, o: object) => Promise<OrtSession> };
  Tensor: new (type: string, data: Float32Array, dims: number[]) => unknown;
  env: { wasm: { wasmPaths?: string; numThreads?: number } };
};
type OrtSession = { inputNames: string[]; outputNames: string[]; run: (feeds: Record<string, unknown>) => Promise<Record<string, { data: Float32Array; dims: number[] }>> };

const ORT_URL = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/";
const MODEL_URL = "/models/yolov8n.onnx";
const SIZE = 320; // network input (export the model with imgsz=320, or it is letterboxed to whatever the model expects)

let ortPromise: Promise<{ ort: Ort; session: OrtSession; size: number } | null> | null = null;

function loadOrt(): Promise<{ ort: Ort; session: OrtSession; size: number } | null> {
  if (ortPromise) return ortPromise;
  ortPromise = (async () => {
    if (typeof window === "undefined") return null;
    try {
      const head = await fetch(MODEL_URL, { method: "HEAD" });
      if (!head.ok) return null;
    } catch {
      return null;
    }
    const w = window as unknown as { ort?: Ort };
    if (!w.ort) {
      await new Promise<void>((res, rej) => {
        const s = document.createElement("script");
        s.src = ORT_URL + "ort.min.js";
        s.async = true;
        s.onload = () => res();
        s.onerror = () => rej(new Error("onnxruntime-web failed to load"));
        document.head.appendChild(s);
      });
    }
    const ort = w.ort!;
    ort.env.wasm.wasmPaths = ORT_URL;
    ort.env.wasm.numThreads = 1;
    let session: OrtSession;
    try {
      session = await ort.InferenceSession.create(MODEL_URL, { executionProviders: ["webgpu", "wasm"], graphOptimizationLevel: "all" });
    } catch {
      session = await ort.InferenceSession.create(MODEL_URL, { executionProviders: ["wasm"] });
    }
    // Warm-up and input size check (dynamic models accept SIZE; fixed ones tell us theirs).
    let size = SIZE;
    for (const s of [SIZE, 640]) {
      try {
        await session.run({ [session.inputNames[0]]: new ort.Tensor("float32", new Float32Array(3 * s * s), [1, 3, s, s]) });
        size = s;
        break;
      } catch {
        /* try the next size */
      }
    }
    return { ort, session, size };
  })().catch((e) => {
    console.warn("YOLOv8 (ONNX) unavailable, using the scene tracker:", e);
    return null;
  });
  return ortPromise;
}

function iou(a: Detection, b: Detection) {
  const ix = Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0));
  const iy = Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
  const i = ix * iy;
  const u = (a.x1 - a.x0) * (a.y1 - a.y0) + (b.x1 - b.x0) * (b.y1 - b.y0) - i;
  return u > 0 ? i / u : 0;
}

/** Decode YOLOv8 output [1, 4 + C, N] into boxes in the source image's pixels. */
export function decodeYolo(out: Float32Array, dims: number[], scale: number, padX: number, padY: number, confMin = 0.35, iouMax = 0.45): Detection[] {
  const C = dims[1] - 4, N = dims[2];
  const cand: Detection[] = [];
  for (let i = 0; i < N; i++) {
    let best = 0, k = -1;
    for (let c = 0; c < C; c++) {
      const v = out[(4 + c) * N + i];
      if (v > best) {
        best = v;
        k = c;
      }
    }
    if (best < confMin) continue;
    const cx = out[i], cy = out[N + i], w = out[2 * N + i], h = out[3 * N + i];
    cand.push({ cls: COCO[k] ?? `class ${k}`, conf: best, x0: (cx - w / 2 - padX) / scale, y0: (cy - h / 2 - padY) / scale, x1: (cx + w / 2 - padX) / scale, y1: (cy + h / 2 - padY) / scale, track: 0 });
  }
  cand.sort((a, b) => b.conf - a.conf);
  const keep: Detection[] = [];
  for (const d of cand) if (!keep.some((k) => k.cls === d.cls && iou(k, d) > iouMax)) keep.push(d);
  return keep;
}

/* --------------------------------------------------------------- detector */

export class Vision {
  /** "yolo" once the ONNX model is running, else "scene". */
  engine: "scene" | "yolo" = "scene";
  /** Latest inference time (ms) for the real model. */
  ms = 0;
  private tracks = new Map<string, Detection[]>();
  private keyIds = new Map<string, number>();
  private nextId = 1;
  private busy = false;
  private yoloOut = new Map<string, Detection[]>();
  private tmp: HTMLCanvasElement | null = null;
  private v = new THREE.Vector3();

  constructor(tryOnnx = true) {
    if (tryOnnx && typeof window !== "undefined")
      void loadOrt().then((r) => {
        if (r) this.engine = "yolo";
      });
  }

  /** Scene tracker: project each target's box through the camera into the image. */
  private project(cam: THREE.PerspectiveCamera, w: number, h: number, targets: VisionTarget[]): (Detection & { key: string })[] {
    cam.updateMatrixWorld();
    const out: (Detection & { key: string })[] = [];
    const v = this.v;
    for (const t of targets) {
      const dist = cam.position.distanceTo(v.set(t.x, t.y + t.h / 2, t.z));
      if (dist > 70) continue;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, front = 0;
      const hw = t.w / 2, hd = (t.d ?? t.w) / 2;
      for (const dx of [-hw, hw]) for (const dz of [-hd, hd]) for (const dy of [0, t.h]) {
        v.set(t.x + dx, t.y + dy, t.z + dz).project(cam);
        if (v.z > 1 || v.z < -1) continue;
        front++;
        const px = (v.x * 0.5 + 0.5) * w, py = (0.5 - v.y * 0.5) * h;
        x0 = Math.min(x0, px);
        y0 = Math.min(y0, py);
        x1 = Math.max(x1, px);
        y1 = Math.max(y1, py);
      }
      if (front < 4) continue;
      x0 = Math.max(0, x0);
      y0 = Math.max(0, y0);
      x1 = Math.min(w, x1);
      y1 = Math.min(h, y1);
      const area = (x1 - x0) * (y1 - y0);
      if (x1 - x0 < 4 || y1 - y0 < 6 || area < 40) continue;
      const conf = Math.min(0.97, 0.52 + Math.min(0.35, area / 6000) + Math.max(0, 0.12 - dist * 0.002) + (Math.sin(performance.now() * 0.003 + t.x) * 0.015));
      out.push({ key: t.id, cls: t.cls, conf, x0, y0, x1, y1, track: 0 });
    }
    return out;
  }

  /** Keep ids stable: match by key (scene) or by IoU with last frame's boxes. */
  private track(feed: string, dets: (Detection & { key?: string })[]) {
    const prev = this.tracks.get(feed) ?? [];
    const keyIds = this.keyIds;
    for (const d of dets) {
      if (d.key) {
        let id = keyIds.get(d.key);
        if (!id) keyIds.set(d.key, (id = this.nextId++));
        d.track = id;
        continue;
      }
      let best = 0.3, match: Detection | null = null;
      for (const p of prev) {
        if (p.cls !== d.cls) continue;
        const o = iou(p, d);
        if (o > best) {
          best = o;
          match = p;
        }
      }
      d.track = match ? match.track : this.nextId++;
    }
    this.tracks.set(feed, dets);
    return dets;
  }

  /** Run the detector for one feed and draw the overlay on its canvas. */
  detect(feed: { name: string; cam: THREE.PerspectiveCamera; canvas: HTMLCanvasElement }, targets: VisionTarget[]) {
    const c = feed.canvas, ctx = c.getContext("2d");
    if (!ctx) return [];
    const w = c.width, h = c.height;
    let dets: Detection[];
    if (this.engine === "yolo") {
      dets = this.yoloOut.get(feed.name) ?? [];
      this.runYolo(feed.name, c);
    } else dets = this.project(feed.cam, w, h, targets);
    dets = this.track(feed.name, dets);
    // Draw: class-coloured box, filled label tab ("person 0.91 #12").
    ctx.save();
    ctx.lineWidth = 2;
    ctx.font = "600 10px Inter, Arial, sans-serif";
    ctx.textBaseline = "top";
    const counts: Record<string, number> = {};
    for (const d of dets) {
      const col = COLORS[d.cls] ?? "#00e5ff";
      counts[d.cls] = (counts[d.cls] ?? 0) + 1;
      ctx.strokeStyle = col;
      ctx.strokeRect(d.x0 + 0.5, d.y0 + 0.5, d.x1 - d.x0, d.y1 - d.y0);
      const label = `${d.cls} ${d.conf.toFixed(2)} #${d.track}`;
      const tw = ctx.measureText(label).width + 6;
      const ty = d.y0 > 14 ? d.y0 - 13 : d.y0;
      ctx.fillStyle = col;
      ctx.fillRect(d.x0, ty, tw, 13);
      ctx.fillStyle = "#000";
      ctx.fillText(label, d.x0 + 3, ty + 1.5);
    }
    // Footer: engine and counts.
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(0, h - 16, w, 16);
    ctx.fillStyle = "#7ff5cf";
    ctx.textBaseline = "middle";
    const summary = Object.entries(counts).map(([k, n]) => `${n} ${k}${n > 1 ? "s" : ""}`).join(" · ") || "no objects";
    ctx.fillText(`${this.engine === "yolo" ? `YOLOv8n · ${this.ms.toFixed(0)} ms` : "Scene tracker (YOLO-style)"} — ${summary}`, 5, h - 8);
    ctx.restore();
    return dets;
  }

  /** Real model: letterbox the feed into the network input, run, decode (async; the result shows next frame). */
  private runYolo(name: string, src: HTMLCanvasElement) {
    if (this.busy) return;
    this.busy = true;
    void loadOrt()
      .then(async (r) => {
        if (!r) return;
        const S = r.size;
        if (!this.tmp) this.tmp = document.createElement("canvas");
        const t = this.tmp;
        t.width = t.height = S;
        const g = t.getContext("2d", { willReadFrequently: true })!;
        const scale = Math.min(S / src.width, S / src.height);
        const nw = Math.round(src.width * scale), nh = Math.round(src.height * scale);
        const padX = (S - nw) / 2, padY = (S - nh) / 2;
        g.fillStyle = "rgb(114,114,114)";
        g.fillRect(0, 0, S, S);
        g.drawImage(src, padX, padY, nw, nh);
        const px = g.getImageData(0, 0, S, S).data;
        const input = new Float32Array(3 * S * S);
        for (let i = 0; i < S * S; i++) {
          input[i] = px[i * 4] / 255;
          input[S * S + i] = px[i * 4 + 1] / 255;
          input[2 * S * S + i] = px[i * 4 + 2] / 255;
        }
        const t0 = performance.now();
        const res = await r.session.run({ [r.session.inputNames[0]]: new r.ort.Tensor("float32", input, [1, 3, S, S]) });
        this.ms = performance.now() - t0;
        const o = res[r.session.outputNames[0]];
        this.yoloOut.set(name, decodeYolo(o.data, o.dims, scale, padX, padY));
      })
      .catch(() => undefined)
      .finally(() => {
        this.busy = false;
      });
  }
}
