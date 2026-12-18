/**
 * Pulse GP — a real-time 3D circuit racer for the Game Zone's racing cabinets.
 *
 *  - The Pulse GP circuit (see racetrack.ts): asphalt with painted edges, red-and-white kerbs in
 *    the corners, armco barriers, a start gantry with five red lights, a packed grandstand with a
 *    cheering crowd, trees, hills and a sunset sky the cars reflect.
 *  - Six track-day coupés: yours (in the paint you chose for your city car) and five rivals —
 *    Kabir, Meera, Arjun, Zoya and Rohan — who follow the racing line, brake for corners, defend,
 *    look for a gap and overtake. Three difficulty levels; they push harder when you're close.
 *  - Arcade handling with real weight: grip that runs out if you carry too much speed into a
 *    corner, a handbrake drift that slides the tail (and refills your nitro), grass that slows
 *    you, barriers you bounce off, rivals you can bump and be bumped by. Skid marks stay on the
 *    track.
 *  - Race (3 laps, standing start, lights out) or Time Trial (alone, chasing your best lap).
 *  - Chase, far and bonnet cameras; engine, rivals, tyre squeal, wind, nitro and crash sounds,
 *    all synthesised (no files to download).
 *
 * The game owns its own renderer on the canvas it's given; the city pauses while it runs.
 */
import * as THREE from "three";
import { supercar, type SupercarParts } from "@/lib/city3d/supercar";
import { HALF, KERB, RaceTrack, WALL, trackDef } from "./racetrack";
import { LAPS, RIVALS, formatTime, loadRecord, saveRecord } from "./pulsegp";

export { LAPS, RIVALS, formatTime, loadRecord };

export type RaceMode = "race" | "trial";
export type Difficulty = "easy" | "normal" | "hard";
export type CamMode = "chase" | "far" | "hood";

export interface Standing {
  name: string;
  color: string;
  me: boolean;
  /** Gap to the leader in seconds (estimated), or laps down. */
  gap: string;
}
export interface Result {
  pos: number;
  name: string;
  color: string;
  me: boolean;
  time: number | null;
  best: number;
}
export interface RaceHud {
  phase: "grid" | "race" | "done";
  paused: boolean;
  lights: number;
  goFlash: boolean;
  pos: number;
  of: number;
  lap: number;
  laps: number;
  lapTime: number;
  best: number;
  last: number;
  total: number;
  kmh: number;
  gear: string;
  nitro: number;
  wrong: boolean;
  banner: string;
  cam: CamMode;
  muted: boolean;
  standings: Standing[];
  results: Result[] | null;
  record: { best: number; wins: number; races: number };
}
export interface RaceOptions {
  mode: RaceMode;
  difficulty: Difficulty;
  paint: string;
  rim: string;
  onHud: (h: RaceHud) => void;
  mini?: HTMLCanvasElement | null;
  /** Which circuit (see TRACKS); Pulse GP by default. */
  track?: string;
}

interface CarView {
  root: THREE.Group;
  parts: SupercarParts;
  spin: number;
  brake: THREE.Mesh;
  flames: THREE.Mesh[];
}

interface Racer {
  name: string;
  color: string;
  me: boolean;
  view: CarView;
  s: number;
  lat: number;
  latV: number;
  v: number;
  /** Race distance (m), continuous across laps; negative on the grid behind the line. */
  dist: number;
  laps: number;
  lapStart: number;
  best: number;
  last: number;
  finish: number | null;
  skill: number;
  pref: number;
  passT: number;
  passOff: number;
  rubber: number;
}

interface Player {
  x: number;
  z: number;
  y: number;
  yaw: number;
  vx: number;
  vz: number;
  steer: number;
  yawRate: number;
  nitro: number;
  slip: number;
  hint: number;
  vF: number;
  braking: boolean;
  nitroOn: boolean;
  wrongT: number;
  impact: number;
  kerb: boolean;
  off: boolean;
}

const fmt = formatTime;

/* ================================================================== sound */

class RaceAudio {
  ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private eng: { a: OscillatorNode; b: OscillatorNode; f: BiquadFilterNode; g: GainNode } | null = null;
  private riv: { a: OscillatorNode; f: BiquadFilterNode; p: StereoPannerNode; g: GainNode } | null = null;
  private tyre: GainNode | null = null;
  private wind: GainNode | null = null;
  private boost: GainNode | null = null;
  muted = false;

  start() {
    if (this.ctx || typeof window === "undefined") return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    ctx.resume?.().catch(() => {});
    const comp = ctx.createDynamicsCompressor();
    comp.connect(ctx.destination);
    this.out = ctx.createGain();
    this.out.gain.value = 0.8;
    this.out.connect(comp);
    const n = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, n, n);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    // Your engine: a sawtooth and a square an octave down through a low-pass.
    {
      const a = ctx.createOscillator(), b = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      a.type = "sawtooth";
      b.type = "square";
      f.type = "lowpass";
      f.Q.value = 3;
      g.gain.value = 0;
      a.connect(f);
      b.connect(f);
      f.connect(g).connect(this.out);
      a.start();
      b.start();
      this.eng = { a, b, f, g };
    }
    // The nearest rival, panned to where they are.
    {
      const a = ctx.createOscillator(), f = ctx.createBiquadFilter(), p = ctx.createStereoPanner(), g = ctx.createGain();
      a.type = "sawtooth";
      f.type = "lowpass";
      f.frequency.value = 700;
      g.gain.value = 0;
      a.connect(f).connect(p).connect(g).connect(this.out);
      a.start();
      this.riv = { a, f, p, g };
    }
    const loop = (type: BiquadFilterType, freq: number, q: number) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(this.out!);
      src.start();
      return g;
    };
    this.tyre = loop("bandpass", 1900, 4);
    this.wind = loop("lowpass", 650, 0.7);
    this.boost = loop("highpass", 2200, 0.7);
  }

  stop() {
    const ctx = this.ctx;
    if (!ctx) return;
    this.ctx = null;
    this.eng = this.riv = null;
    ctx.close().catch(() => {});
  }

  set(o: { rpm: number; load: number; slip: number; speed: number; rival: number; pan: number; rivalRpm: number; nitro: boolean }) {
    const ctx = this.ctx;
    if (!ctx || !this.eng || !this.riv) return;
    const t = ctx.currentTime, m = this.muted ? 0 : 1;
    const f = 46 + o.rpm * 165;
    this.eng.a.frequency.setTargetAtTime(f, t, 0.03);
    this.eng.b.frequency.setTargetAtTime(f * 0.5, t, 0.03);
    this.eng.f.frequency.setTargetAtTime(500 + o.rpm * 2200 + o.load * 600, t, 0.05);
    this.eng.g.gain.setTargetAtTime(m * (0.05 + o.load * 0.07 + o.rpm * 0.03), t, 0.05);
    this.riv.a.frequency.setTargetAtTime(50 + o.rivalRpm * 160, t, 0.05);
    this.riv.p.pan.setTargetAtTime(Math.max(-1, Math.min(1, o.pan)), t, 0.05);
    this.riv.g.gain.setTargetAtTime(m * 0.07 * Math.max(0, 1 - o.rival / 45), t, 0.08);
    this.tyre?.gain.setTargetAtTime(m * Math.min(0.11, Math.max(0, o.slip - 2.5) * 0.02), t, 0.05);
    const w = Math.min(1, o.speed / 75);
    this.wind?.gain.setTargetAtTime(m * w * w * 0.12, t, 0.1);
    this.boost?.gain.setTargetAtTime(m * (o.nitro ? 0.06 : 0), t, 0.05);
  }

  beep(freq: number, dur = 0.18) {
    const ctx = this.ctx;
    if (!ctx || !this.out || this.muted) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
    o.type = "square";
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.08, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  crash(k: number) {
    const ctx = this.ctx;
    if (!ctx || !this.out || !this.noise || this.muted) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 900 + k * 120;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.min(0.5, 0.08 + k * 0.03), t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    src.connect(f).connect(g).connect(this.out);
    src.start(t, Math.random() * 0.5, 0.4);
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.2);
    og.gain.setValueAtTime(Math.min(0.4, 0.05 + k * 0.03), t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    o.connect(og).connect(this.out);
    o.start(t);
    o.stop(t + 0.3);
  }
}

/* ================================================================ scenery */

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = false) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Smooth value noise for the hills. */
function hills(x: number, z: number) {
  return Math.sin(x * 0.011) * Math.cos(z * 0.013) * 6 + Math.sin(x * 0.027 + z * 0.019) * 3 + Math.sin(z * 0.041 - x * 0.007) * 1.5;
}

const SKY_TOP = new THREE.Color("#22306a"), SKY_MID = new THREE.Color("#e0708a"), SKY_LOW = new THREE.Color("#ffbe7d");
const SUN_DIR = new THREE.Vector3(-0.62, 0.2, -0.76).normalize();

function skyMesh() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uTop: { value: SKY_TOP }, uMid: { value: SKY_MID }, uLow: { value: SKY_LOW }, uSun: { value: SUN_DIR } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`,
    fragmentShader: `uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uLow; uniform vec3 uSun; varying vec3 vDir;
      void main(){
        float h = clamp(vDir.y, -0.1, 1.0);
        vec3 c = mix(uLow, uMid, smoothstep(0.0, 0.18, h));
        c = mix(c, uTop, smoothstep(0.15, 0.7, h));
        float s = max(dot(normalize(vDir), uSun), 0.0);
        c += vec3(1.0, 0.75, 0.45) * (pow(s, 600.0) * 4.0 + pow(s, 12.0) * 0.35);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), mat);
  m.frustumCulled = false;
  m.renderOrder = -1;
  return m;
}

interface World {
  lights: THREE.MeshBasicMaterial[];
  crowd: THREE.InstancedMesh;
  crowdBase: Float32Array;
  skids: THREE.InstancedMesh;
}

function buildWorld(scene: THREE.Scene, tr: RaceTrack): World {
  const n = tr.n, P = tr.P, N = tr.N, ds = tr.ds;
  const cx = (tr.bounds.x0 + tr.bounds.x1) / 2, cz = (tr.bounds.z0 + tr.bounds.z1) / 2;

  // Ground: hills that come down to meet the track.
  const G = 180, size = 1300;
  const gg = new THREE.PlaneGeometry(size, size, G, G);
  gg.rotateX(-Math.PI / 2);
  gg.translate(cx, 0, cz);
  const pos = gg.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  const near = new THREE.Color("#4f8a3a"), far = new THREE.Color("#3c6a34");
  for (let v = 0; v < pos.count; v++) {
    const x = pos.getX(v), z = pos.getZ(v);
    let bd = Infinity, by = 0;
    for (let i = 0; i < n; i += 3) {
      const dx = x - P[i * 3], dz = z - P[i * 3 + 2], d = dx * dx + dz * dz;
      if (d < bd) {
        bd = d;
        by = P[i * 3 + 1];
      }
    }
    const d = Math.sqrt(bd);
    const b = THREE.MathUtils.smoothstep(d, WALL + 4, 90);
    const y = (by - 0.12) * (1 - b) + (hills(x, z) + 2 + THREE.MathUtils.smoothstep(d, 120, 600) * 28) * b;
    pos.setY(v, y);
    const c = near.clone().lerp(far, THREE.MathUtils.smoothstep(d, 30, 300));
    col.set([c.r, c.g, c.b], v * 3);
  }
  gg.setAttribute("color", new THREE.BufferAttribute(col, 3));
  gg.computeVertexNormals();
  const grassTex = canvasTex(256, 256, (g) => {
    g.fillStyle = "#b8b8b8";
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5000; i++) {
      const l = 150 + Math.random() * 105;
      g.fillStyle = `rgb(${l},${l},${l})`;
      g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 3);
    }
  }, true);
  grassTex.repeat.set(160, 160);
  const ground = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ map: grassTex, vertexColors: true, roughness: 1 }));
  ground.receiveShadow = true;
  scene.add(ground);

  // Road: a ribbon with painted edges; v runs along the lap.
  const roadTex = canvasTex(256, 512, (g) => {
    g.fillStyle = "#4b4d52";
    g.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 9000; i++) {
      const l = 55 + Math.random() * 45;
      g.fillStyle = `rgb(${l},${l},${l + 4})`;
      g.fillRect(Math.random() * 256, Math.random() * 512, 1.5, 1.5);
    }
    // Rubbered-in racing line (a darker band, wandering).
    g.fillStyle = "rgba(20,20,24,0.18)";
    g.fillRect(70, 0, 116, 512);
    g.fillStyle = "#f3f3ee";
    g.fillRect(6, 0, 6, 512);
    g.fillRect(244, 0, 6, 512);
  }, true);
  const rv: number[] = [], ruv: number[] = [], ri: number[] = [];
  for (let i = 0; i <= n; i++) {
    const k = i % n;
    const x = P[k * 3], y = P[k * 3 + 1] + 0.02, z = P[k * 3 + 2], nx = N[k * 2], nz = N[k * 2 + 1];
    rv.push(x + nx * HALF, y, z + nz * HALF, x - nx * HALF, y, z - nz * HALF);
    ruv.push(0, (i * ds) / 14, 1, (i * ds) / 14);
    if (i < n) ri.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); // facing up
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute("position", new THREE.Float32BufferAttribute(rv, 3));
  rg.setAttribute("uv", new THREE.Float32BufferAttribute(ruv, 2));
  rg.setIndex(ri);
  rg.computeVertexNormals();
  const road = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.82, metalness: 0.0 }));
  road.receiveShadow = true;
  scene.add(road);

  // Kerbs: red and white, raised a little, where the track bends.
  const kv: number[] = [], kc: number[] = [], ki: number[] = [];
  const red = new THREE.Color("#d22b2b"), white = new THREE.Color("#f4f4f0");
  for (const side of [1, -1]) {
    let run = false;
    for (let i = 0; i <= n; i++) {
      const k = i % n;
      const on = Math.abs(tr.K[k]) > 1 / 110;
      if (on) {
        const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2], nx = N[k * 2] * side, nz = N[k * 2 + 1] * side;
        const c = Math.floor((i * ds) / 2.6) % 2 ? red : white;
        const b = kv.length / 3;
        kv.push(x + nx * (HALF - 0.05), y + 0.035, z + nz * (HALF - 0.05), x + nx * (HALF + KERB), y + 0.09, z + nz * (HALF + KERB));
        kc.push(c.r, c.g, c.b, c.r, c.g, c.b);
        if (run) ki.push(b - 2, b, b - 1, b - 1, b, b + 1);
        run = true;
      } else run = false;
    }
  }
  const kg = new THREE.BufferGeometry();
  kg.setAttribute("position", new THREE.Float32BufferAttribute(kv, 3));
  kg.setAttribute("color", new THREE.Float32BufferAttribute(kc, 3));
  kg.setIndex(ki);
  kg.computeVertexNormals();
  const kerbs = new THREE.Mesh(kg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }));
  kerbs.receiveShadow = true;
  scene.add(kerbs);

  // Barriers: armco both sides (a steel band on posts) with a tyre-red stripe.
  const wv: number[] = [], wuv: number[] = [], wi: number[] = [];
  for (const side of [1, -1]) {
    const base = wv.length / 3;
    for (let i = 0; i <= n; i++) {
      const k = i % n;
      const x = P[k * 3] + N[k * 2] * WALL * side, z = P[k * 3 + 2] + N[k * 2 + 1] * WALL * side, y = P[k * 3 + 1];
      wv.push(x, y + 0.05, z, x, y + 0.95, z);
      wuv.push((i * ds) / 4, 0, (i * ds) / 4, 1);
      if (i < n) {
        const b = base + i * 2;
        wi.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }
  }
  const wallTex = canvasTex(64, 64, (g) => {
    g.fillStyle = "#b9bec6";
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = "#8d939c";
    g.fillRect(0, 18, 64, 4);
    g.fillRect(0, 40, 64, 4);
    g.fillStyle = "#c8302e";
    g.fillRect(0, 0, 64, 9);
    g.fillStyle = "#5a5f66";
    g.fillRect(0, 9, 4, 55);
  }, true);
  const wg = new THREE.BufferGeometry();
  wg.setAttribute("position", new THREE.Float32BufferAttribute(wv, 3));
  wg.setAttribute("uv", new THREE.Float32BufferAttribute(wuv, 2));
  wg.setIndex(wi);
  wg.computeVertexNormals();
  scene.add(new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.4, metalness: 0.5, side: THREE.DoubleSide })));

  // Start / finish: a chequered band across the road, the grid boxes and the light gantry.
  const chk = canvasTex(256, 32, (g) => {
    for (let x = 0; x < 16; x++)
      for (let y = 0; y < 2; y++) {
        g.fillStyle = (x + y) % 2 ? "#111" : "#f4f4f4";
        g.fillRect(x * 16, y * 16, 16, 16);
      }
  });
  const line = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 1.8), new THREE.MeshStandardMaterial({ map: chk, roughness: 0.7 }));
  const s0 = new THREE.Vector3();
  tr.at(0, 0, s0);
  line.rotation.set(-Math.PI / 2, tr.heading(0), 0, "YXZ");
  line.position.set(s0.x, s0.y + 0.03, s0.z);
  scene.add(line);
  const gridMat = new THREE.MeshBasicMaterial({ color: "#f4f4ee" });
  for (let j = 0; j < 6; j++) {
    const s = tr.L - 12 - j * 7.5, lat = j % 2 ? -3.2 : 3.2;
    const p = tr.at(s + 2.6, lat);
    const box = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.18), gridMat);
    box.rotation.set(-Math.PI / 2, tr.heading(s), 0, "YXZ");
    box.position.set(p.x, p.y + 0.03, p.z);
    scene.add(box);
  }
  const lights: THREE.MeshBasicMaterial[] = [];
  {
    const h = tr.heading(0), g = new THREE.Group();
    g.position.copy(s0);
    g.rotation.y = h;
    const steel = new THREE.MeshStandardMaterial({ color: "#2b2e35", roughness: 0.4, metalness: 0.7 });
    for (const sd of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7.5, 0.5), steel);
      post.position.set(sd * (HALF + 1.6), 3.75, 0);
      post.castShadow = true;
      g.add(post);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2 + 4, 1.4, 0.6), steel);
    beam.position.set(0, 7.2, 0);
    g.add(beam);
    const ban = canvasTex(1024, 128, (c) => {
      const gr = c.createLinearGradient(0, 0, 1024, 0);
      gr.addColorStop(0, "#ff3ea5");
      gr.addColorStop(1, "#2be4ff");
      c.fillStyle = gr;
      c.fillRect(0, 0, 1024, 128);
      c.fillStyle = "#0b0b12";
      c.font = "bold 84px 'Arial Black', system-ui, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("URBANPULSE  GP", 512, 68);
    });
    for (const face of [1, -1]) {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2 + 3.6, 1.15), new THREE.MeshBasicMaterial({ map: ban, toneMapped: false }));
      b.position.set(0, 7.2, face * 0.31);
      if (face < 0) b.rotation.y = Math.PI;
      g.add(b);
    }
    // Five pairs of lights facing the grid (which is behind the line, at -z in this frame).
    for (let k = 0; k < 5; k++) {
      const m = new THREE.MeshBasicMaterial({ color: "#2a0a0a", toneMapped: false });
      lights.push(m);
      for (const y of [6.0, 5.55]) {
        const l = new THREE.Mesh(new THREE.CircleGeometry(0.18, 16), m);
        l.position.set(-2.4 + k * 1.2, y, -0.32);
        l.rotation.y = Math.PI;
        g.add(l);
      }
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.1, 0.3), steel);
      pod.position.set(-2.4 + k * 1.2, 5.78, -0.2);
      g.add(pod);
    }
    scene.add(g);
  }

  // Grandstand along the main straight (outside, on the right as you start), with a crowd.
  let crowd: THREE.InstancedMesh;
  let crowdBase: Float32Array;
  {
    const g = new THREE.Group();
    const h = tr.heading(30);
    const c = tr.at(30, -(WALL + 4));
    g.position.copy(c);
    g.rotation.y = h;
    const conc = new THREE.MeshStandardMaterial({ color: "#9a9ca3", roughness: 0.9 });
    const seatMat = new THREE.MeshStandardMaterial({ color: "#2b5fb0", roughness: 0.6 });
    const W = 90, rows = 9;
    for (let r = 0; r < rows; r++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(W, 0.6 + r * 0.75, 1.6), r % 2 ? conc : seatMat);
      step.position.set(0, (0.6 + r * 0.75) / 2, -(r * 1.6 + 0.8));
      step.receiveShadow = true;
      g.add(step);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(W + 2, 0.3, rows * 1.6 + 3), new THREE.MeshStandardMaterial({ color: "#e9ecf2", roughness: 0.5, metalness: 0.3 }));
    roof.position.set(0, 0.6 + rows * 0.75 + 4.2, -(rows * 1.6) / 2 + 0.5);
    roof.rotation.x = -0.06;
    roof.castShadow = true;
    g.add(roof);
    for (let k = -4; k <= 4; k++) {
      const col2 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.6 + rows * 0.75 + 4.2, 0.4), conc);
      col2.position.set(k * 11, (0.6 + rows * 0.75 + 4.2) / 2, -rows * 1.6 - 0.2);
      g.add(col2);
    }
    // Spectators: little figures in bright colours (one instanced mesh); they bounce and cheer.
    const fig = new THREE.BoxGeometry(0.45, 0.9, 0.35);
    fig.translate(0, 0.45, 0);
    const COUNT = 640;
    crowd = new THREE.InstancedMesh(fig, new THREE.MeshStandardMaterial({ roughness: 0.8 }), COUNT);
    crowdBase = new Float32Array(COUNT * 4);
    const m = new THREE.Matrix4(), colr = new THREE.Color();
    const palette = ["#e84a4a", "#f2c230", "#2fa3a0", "#f4f4f4", "#3b7be0", "#ff7a2f", "#a052d6", "#36b37e", "#111111", "#e85d9a"];
    for (let k = 0; k < COUNT; k++) {
      const r = k % rows, x = -W / 2 + 1 + Math.random() * (W - 2);
      const y = 0.6 + r * 0.75, z = -(r * 1.6 + 0.9);
      crowdBase.set([x, y, z, Math.random() * 10], k * 4);
      m.makeTranslation(x, y, z);
      crowd.setMatrixAt(k, m);
      crowd.setColorAt(k, colr.set(palette[k % palette.length]));
    }
    g.add(crowd);
    // Big screen and flags.
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(14, 6), new THREE.MeshBasicMaterial({ color: "#0f1424" }));
    scr.position.set(-W / 2 - 9, 9, -4);
    scr.rotation.y = 0.5;
    g.add(scr);
    scene.add(g);
  }

  // Billboards along the straights.
  const ads = ["WARIS GAME ZONE", "VARWIX", "LOFI COFFEE", "GRABITO", "PULSE TYRES", "KIDDA-G"];
  ads.forEach((txt, k) => {
    const s = (k + 0.5) * (tr.L / ads.length);
    const i = tr.idx(s);
    if (Math.abs(tr.K[i]) > 1 / 120) return;
    const side = k % 2 ? 1 : -1;
    const p = tr.at(s, side * (WALL + 2.5));
    const tex = canvasTex(512, 128, (c) => {
      c.fillStyle = ["#0a0a10", "#f4f4ee", "#1d1f22"][k % 3];
      c.fillRect(0, 0, 512, 128);
      c.fillStyle = ["#ff3ea5", "#c8102e", "#2be4ff"][k % 3];
      c.font = "bold 64px 'Arial Black', system-ui, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(txt, 256, 68, 490);
    });
    const b = new THREE.Mesh(new THREE.PlaneGeometry(12, 3), new THREE.MeshBasicMaterial({ map: tex }));
    b.position.set(p.x, p.y + 2.6, p.z);
    b.rotation.y = tr.heading(s) + (side > 0 ? Math.PI / 2 : -Math.PI / 2);
    scene.add(b);
  });

  // Trees: instanced trunks and canopies, kept clear of the track.
  {
    const trunk = new THREE.CylinderGeometry(0.18, 0.28, 2.4, 6);
    trunk.translate(0, 1.2, 0);
    const crown = new THREE.ConeGeometry(2.2, 5.5, 8);
    crown.translate(0, 4.6, 0);
    const COUNT = 340;
    const tI = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ color: "#5a3d27", roughness: 1 }), COUNT);
    const cI = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.9 }), COUNT);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
    let k = 0, tries = 0;
    while (k < COUNT && tries++ < 20000) {
      const x = cx + (Math.random() - 0.5) * 760, z = cz + (Math.random() - 0.5) * 760;
      const nr = tr.nearest(x, z);
      const d = Math.hypot(x - tr.P[nr.i * 3], z - tr.P[nr.i * 3 + 2]);
      if (d < WALL + 7) continue;
      // Not in front of the grandstand.
      const g0 = tr.at(30, -(WALL + 18));
      if (Math.hypot(x - g0.x, z - g0.z) < 55) continue;
      const near = d < 90;
      const b = THREE.MathUtils.smoothstep(d, WALL + 4, 90);
      const y = (nr.y - 0.12) * (1 - b) + (hills(x, z) + 2 + THREE.MathUtils.smoothstep(d, 120, 600) * 28) * b;
      const s = 0.7 + Math.random() * 0.8;
      p.set(x, y - 0.1, z);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.28);
      sc.set(s, s * (0.85 + Math.random() * 0.4), s);
      m.compose(p, q, sc);
      tI.setMatrixAt(k, m);
      cI.setMatrixAt(k, m);
      cI.setColorAt(k, c.set(near ? "#2f6b34" : "#2a5a32").offsetHSL((Math.random() - 0.5) * 0.04, 0, (Math.random() - 0.5) * 0.08));
      k++;
    }
    tI.count = cI.count = k;
    tI.castShadow = cI.castShadow = true;
    scene.add(tI, cI);
  }

  // Distant mountains.
  {
    const seg = 96, R = 900;
    const v: number[] = [], idx: number[] = [];
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const h = 70 + Math.sin(a * 3) * 35 + Math.sin(a * 7 + 1) * 22 + Math.sin(a * 13) * 10;
      v.push(cx + Math.cos(a) * R, -10, cz + Math.sin(a) * R, cx + Math.cos(a) * R, h, cz + Math.sin(a) * R);
      if (i < seg) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    mg.setIndex(idx);
    scene.add(new THREE.Mesh(mg, new THREE.MeshBasicMaterial({ color: "#6a4a72", side: THREE.DoubleSide, fog: true })));
  }

  // Skid marks: a ring of dark quads laid where the tyres slide.
  const sk = new THREE.PlaneGeometry(0.26, 0.9);
  sk.rotateX(-Math.PI / 2);
  const skids = new THREE.InstancedMesh(sk, new THREE.MeshBasicMaterial({ color: "#121214", transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 900);
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let k = 0; k < 900; k++) skids.setMatrixAt(k, zero);
  skids.frustumCulled = false;
  scene.add(skids);

  return { lights, crowd, crowdBase, skids };
}

/* =================================================================== cars */

function buildCar(paint: string, rim: string, stripe: string, helmet: string): CarView {
  const parts = supercar(paint, rim, stripe, { wing: true });
  const root = new THREE.Group();
  root.add(parts.group);
  // A driver in a helmet, seen through the glass.
  const suit = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.4), new THREE.MeshStandardMaterial({ color: "#1c1d22", roughness: 0.7 }));
  suit.position.set(0.3, 0.78, -0.3);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), new THREE.MeshPhysicalMaterial({ color: helmet, roughness: 0.25, clearcoat: 1 }));
  head.position.set(0.3, 1.1, -0.28);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.06), new THREE.MeshStandardMaterial({ color: "#0b0d12", roughness: 0.1, metalness: 0.8 }));
  visor.position.set(0.3, 1.11, -0.14);
  parts.group.add(suit, head, visor);
  // Brake lights (bright when braking) and nitro flames.
  const brake = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 0.07), new THREE.MeshBasicMaterial({ color: "#ff2a2a", toneMapped: false }));
  brake.position.set(0, 0.83, -2.33);
  brake.rotation.y = Math.PI;
  brake.visible = false;
  parts.group.add(brake);
  const flames: THREE.Mesh[] = [];
  const fm = new THREE.MeshBasicMaterial({ color: "#7fd0ff", transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  for (const x of [-0.12, 0.12]) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.6, 10), fm);
    f.rotation.x = -Math.PI / 2;
    f.position.set(x, 0.3, -2.7);
    f.visible = false;
    parts.group.add(f);
    flames.push(f);
  }
  parts.group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true;
  });
  return { root, parts, spin: 0, brake, flames };
}

function nameTag(name: string, color: string) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = "rgba(10,10,16,0.72)";
  g.beginPath();
  if (g.roundRect) g.roundRect(4, 8, 248, 48, 14);
  else g.rect(4, 8, 248, 48);
  g.fill();
  g.fillStyle = color;
  g.fillRect(16, 20, 8, 24);
  g.fillStyle = "#fff";
  g.font = "bold 30px system-ui, sans-serif";
  g.textBaseline = "middle";
  g.fillText(name, 36, 33);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, transparent: true }));
  s.scale.set(2.6, 0.65, 1);
  s.position.set(0, 2.2, 0);
  return s;
}

/* =================================================================== game */

const GEARS = [15, 27, 39, 51, 63, 90];

export class PulseGP {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(62, 1, 0.2, 3000);
  private sun: THREE.DirectionalLight;
  private track: RaceTrack;
  private world: World;
  private racers: Racer[] = [];
  private me!: Racer;
  private p!: Player;
  private audio = new RaceAudio();
  private raf = 0;
  private last = 0;
  private t = 0;
  private goAt = 0;
  private goTime = 0;
  private phase: "grid" | "race" | "done" = "grid";
  private paused = false;
  private lightsOn = 0;
  private cam: CamMode = "chase";
  private camYaw = 0;
  private camPos = new THREE.Vector3();
  private shake = 0;
  private banner = "";
  private bannerT = 0;
  private hudT = 0;
  private skidI = 0;
  private skidT = 0;
  private lastPos = 0;
  private finishOrder: Racer[] = [];
  private doneT = 0;
  private record: ReturnType<typeof loadRecord>;
  private results: Result[] | null = null;
  private miniPath: Path2D | null = null;
  private miniScale = { k: 1, ox: 0, oz: 0 };
  private disposed = false;
  private ro: ResizeObserver | null = null;
  keys = { left: false, right: false, up: false, down: false, nitro: false, drift: false };

  constructor(canvas: HTMLCanvasElement, private opts: RaceOptions) {
    this.track = new RaceTrack(0, 16, 13, trackDef(opts.track).ctrl);
    this.record = loadRecord(opts.track);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    const sc = this.scene;
    sc.fog = new THREE.Fog(SKY_LOW.clone().lerp(SKY_MID, 0.25), 220, 1100);
    const sky = skyMesh();
    sc.add(sky);
    // Reflections: the sunset sky baked into an environment map for the paint and glass.
    const pm = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.add(skyMesh());
    const groundDisc = new THREE.Mesh(new THREE.CircleGeometry(1400, 32), new THREE.MeshBasicMaterial({ color: "#3d5a33" }));
    groundDisc.rotation.x = -Math.PI / 2;
    groundDisc.position.y = -2;
    envScene.add(groundDisc);
    sc.environment = pm.fromScene(envScene, 0.02, 0.1, 4000).texture;
    sc.environmentIntensity = 0.8;
    pm.dispose();
    sc.add(new THREE.HemisphereLight("#c7d6ff", "#4b5a3a", 1.1));
    this.sun = new THREE.DirectionalLight("#ffd6a8", 2.4);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const S = this.sun.shadow.camera;
    S.left = S.bottom = -45;
    S.right = S.top = 45;
    S.near = 1;
    S.far = 300;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    sc.add(this.sun, this.sun.target);
    this.world = buildWorld(sc, this.track);
    this.buildMini();
    this.setup();
    const resize = () => {
      const w = canvas.clientWidth || 800, h = canvas.clientHeight || 450;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    };
    resize();
    if (typeof ResizeObserver !== "undefined") {
      this.ro = new ResizeObserver(resize);
      this.ro.observe(canvas);
    }
    this.raf = requestAnimationFrame(this.loop);
  }

  /** Put everyone on the grid. */
  private setup() {
    for (const r of this.racers) this.scene.remove(r.view.root);
    this.racers = [];
    const tr = this.track, o = this.opts;
    const skill = o.difficulty === "easy" ? [0.84, 0.9] : o.difficulty === "hard" ? [0.97, 1.03] : [0.91, 0.97];
    const meSlot = o.mode === "trial" ? 0 : o.difficulty === "easy" ? 2 : o.difficulty === "hard" ? 5 : 3;
    const field = o.mode === "trial" ? [] : RIVALS;
    let ai = 0;
    for (let j = 0; j < field.length + 1; j++) {
      const me = j === meSlot;
      const spec = me ? { name: "You", color: o.paint, rim: o.rim, stripe: "#141518" } : field[ai++];
      const view = buildCar(spec.color, spec.rim, spec.stripe, me ? "#f6f6f2" : spec.color);
      if (!me) view.root.add(nameTag(spec.name, spec.color));
      this.scene.add(view.root);
      const s = tr.L - 12 - j * 7.5, lat = j % 2 ? -3.2 : 3.2;
      const r: Racer = {
        name: spec.name, color: spec.color, me, view, s, lat, latV: 0, v: 0, dist: s - tr.L, laps: -1, lapStart: 0, best: 0, last: 0, finish: null,
        skill: skill[0] + Math.random() * (skill[1] - skill[0]), pref: (Math.random() - 0.5) * 1.6, passT: 0, passOff: 0, rubber: 1,
      };
      this.racers.push(r);
      if (me) this.me = r;
    }
    const m = this.me, pp = tr.at(m.s, m.lat);
    this.p = { x: pp.x, z: pp.z, y: pp.y, yaw: tr.heading(m.s), vx: 0, vz: 0, steer: 0, yawRate: 0, nitro: 1, slip: 0, hint: tr.idx(m.s), vF: 0, braking: false, nitroOn: false, wrongT: 0, impact: 0, kerb: false, off: false };
    this.camYaw = this.p.yaw;
    this.camPos.set(pp.x, pp.y + 6, pp.z);
    this.t = 0;
    this.phase = "grid";
    this.goAt = 4.4 + Math.random() * 0.9;
    this.goTime = 0;
    this.lightsOn = 0;
    this.finishOrder = [];
    this.results = null;
    this.banner = "";
    this.lastPos = this.position(m);
    for (const l of this.world.lights) l.color.set("#2a0a0a");
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let k = 0; k < 900; k++) this.world.skids.setMatrixAt(k, zero);
    this.world.skids.instanceMatrix.needsUpdate = true;
    for (const r of this.racers) this.placeAI(r, 0);
    this.placePlayer(0);
  }

  restart(o?: Partial<RaceOptions>) {
    if (o) this.opts = { ...this.opts, ...o };
    this.setup();
    this.paused = false;
  }

  key(name: keyof PulseGP["keys"], on: boolean) {
    this.keys[name] = on;
    if (on) this.audio.start();
  }
  toggleCam() {
    this.cam = this.cam === "chase" ? "far" : this.cam === "far" ? "hood" : "chase";
    this.pushHud();
  }
  togglePause() {
    if (this.phase === "done") return;
    this.paused = !this.paused;
    this.pushHud();
  }
  toggleMute() {
    this.audio.muted = !this.audio.muted;
    this.audio.start();
    this.pushHud();
  }
  /** Back onto the track, pointing the right way. */
  resetCar() {
    if (this.phase !== "race") return;
    const tr = this.track, p = this.p, n = tr.nearest(p.x, p.z, p.hint);
    const lat = THREE.MathUtils.clamp(n.lat, -HALF + 2, HALF - 2);
    const q = tr.at(n.s, lat);
    p.x = q.x;
    p.z = q.z;
    p.yaw = tr.heading(n.s);
    p.vx = p.vz = 0;
    p.steer = 0;
    this.flash("Back on track");
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro?.disconnect();
    this.audio.stop();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      for (const mt of mats) {
        for (const v of Object.values(mt)) if (v && (v as THREE.Texture).isTexture) (v as THREE.Texture).dispose();
        mt.dispose();
      }
    });
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }

  private flash(s: string, t = 1.6) {
    this.banner = s;
    this.bannerT = t;
  }

  /** 1-based race position. */
  private position(r: Racer) {
    let pos = 1;
    for (const o of this.racers) {
      if (o === r) continue;
      if (o.finish != null && (r.finish == null || o.finish < r.finish)) pos++;
      else if (o.finish == null && r.finish == null && o.dist > r.dist) pos++;
    }
    return pos;
  }

  private loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0.016;
    this.last = now;
    if (!this.paused) {
      const steps = dt > 1 / 50 ? 2 : 1;
      for (let i = 0; i < steps; i++) this.update(dt / steps);
    }
    this.render(dt);
    this.hudT -= dt;
    if (this.hudT <= 0) {
      this.hudT = 0.1;
      this.pushHud();
    }
    this.drawMini();
  };

  private update(dt: number) {
    this.t += dt;
    const tr = this.track;
    if (this.phase === "grid") {
      // Five red lights, one a second; then all out — go!
      const on = Math.min(5, Math.max(0, Math.floor(this.t - 0.6)));
      if (on > this.lightsOn) {
        this.lightsOn = on;
        for (let k = 0; k < 5; k++) this.world.lights[k].color.set(k < on ? "#ff1a1a" : "#2a0a0a");
        this.audio.beep(440);
      }
      if (this.t >= this.goAt) {
        this.phase = "race";
        this.goTime = this.t;
        for (const l of this.world.lights) l.color.set("#2a0a0a");
        this.audio.beep(880, 0.45);
        this.flash("GO!", 1.2);
      }
      this.engineSound();
      return;
    }
    const raceT = this.t - this.goTime;
    this.drivePlayer(dt);
    for (const r of this.racers) if (!r.me) this.driveAI(r, dt);
    this.separateAI();
    // Laps and the finish.
    for (const r of this.racers) {
      const done = Math.floor(r.dist / tr.L);
      if (done > r.laps) {
        if (r.laps >= 0) {
          r.last = raceT - r.lapStart;
          if (!r.best || r.last < r.best) r.best = r.last;
          if (r.me) {
            const pb = !this.record.best || r.last < this.record.best;
            if (pb) {
              this.record.best = r.last;
              saveRecord(this.record, this.opts.track);
            }
            if (done < LAPS) this.flash(pb ? `Lap ${done} · ${fmt(r.last)} · personal best!` : `Lap ${done} · ${fmt(r.last)}`, 2.2);
          }
        }
        r.laps = done;
        r.lapStart = raceT;
        if (r.laps >= LAPS && r.finish == null) {
          r.finish = raceT;
          this.finishOrder.push(r);
          if (r.me) this.finishRace();
        }
      }
    }
    if (this.opts.mode === "race" && this.phase === "race") {
      const pos = this.position(this.me);
      if (pos < this.lastPos && raceT > 3) {
        this.flash(`Overtake! P${pos}`, 1.2);
        this.p.nitro = Math.min(1, this.p.nitro + 0.15);
      }
      this.lastPos = pos;
    }
    this.engineSound();
    // The crowd jumps up and down.
    const { crowd, crowdBase } = this.world;
    if (Math.floor(this.t * 30) % 2 === 0) {
      const m = new THREE.Matrix4();
      for (let k = 0; k < crowd.count; k++) {
        const ph = crowdBase[k * 4 + 3];
        const hop = Math.max(0, Math.sin(this.t * (5 + (k % 5)) + ph)) * (k % 3 === 0 ? 0.25 : 0.08);
        m.makeTranslation(crowdBase[k * 4], crowdBase[k * 4 + 1] + hop, crowdBase[k * 4 + 2]);
        crowd.setMatrixAt(k, m);
      }
      crowd.instanceMatrix.needsUpdate = true;
    }
    if (this.phase === "done") this.doneT += dt;
  }

  private finishRace() {
    this.phase = "done";
    this.doneT = 0;
    const pos = this.position(this.me);
    this.record.races++;
    if (this.opts.mode === "race" && pos === 1) this.record.wins++;
    saveRecord(this.record, this.opts.track);
    this.flash(this.opts.mode === "trial" ? "Finished!" : pos === 1 ? "🏆 You win!" : `Finished P${pos}`, 4);
    this.buildResults();
  }

  private buildResults() {
    const L = this.track.L, raceT = this.t - this.goTime;
    const rows = [...this.racers].sort((a, b) => (a.finish ?? 1e9 + -a.dist) - (b.finish ?? 1e9 + -b.dist));
    const leader = rows[0];
    this.results = rows.map((r, i) => {
      // Not finished yet: estimate from the distance left at their current pace.
      let time = r.finish;
      if (time == null) {
        const left = LAPS * L - r.dist;
        time = leader.finish != null ? raceT + left / Math.max(20, r.v) : null;
      }
      return { pos: i + 1, name: r.name, color: r.color, me: r.me, time, best: r.best };
    });
  }

  /* --------------------------------------------------------------- driving */

  private drivePlayer(dt: number) {
    const tr = this.track, p = this.p, k = this.keys, m = this.me;
    const done = this.phase === "done";
    const steerIn = done ? 0 : (k.left ? 1 : 0) - (k.right ? 1 : 0);
    p.steer += (steerIn - p.steer) * Math.min(1, dt * (steerIn === 0 ? 9 : 5.5));
    const nr = tr.nearest(p.x, p.z, p.hint);
    p.hint = nr.i;
    p.off = Math.abs(nr.lat) > HALF + KERB - 0.4;
    p.kerb = !p.off && Math.abs(nr.lat) > HALF - 0.5;
    let fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    let vF = p.vx * fx + p.vz * fz;
    const hb = !done && k.drift && Math.abs(vF) > 8;
    // Steering: a bicycle model, capped by how much grip the tyres have.
    const maxAng = 0.6 / (1 + Math.abs(vF) / 22);
    let yr = (vF * Math.tan(p.steer * maxAng)) / 2.6;
    const grip = p.off ? 8 : hb ? 30 : 20;
    const cap = grip / Math.max(4, Math.abs(vF));
    yr = THREE.MathUtils.clamp(yr, -cap, cap);
    if (hb) yr += p.steer * 0.35 * Math.sign(vF); // the tail steps out
    p.yawRate = yr;
    p.yaw += yr * dt;
    fx = Math.sin(p.yaw);
    fz = Math.cos(p.yaw);
    const lx = fz, lz = -fx;
    vF = p.vx * fx + p.vz * fz;
    let vL = p.vx * lx + p.vz * lz;
    // Throttle, brakes, nitro, drag.
    const up = !done && k.up, down = !done && k.down;
    p.nitroOn = !done && k.nitro && p.nitro > 0.02 && vF > 5 && !p.off;
    const vmax = p.off ? 30 : p.nitroOn ? 88 : 72;
    let a: number;
    if (up && vF > -0.5) a = (p.nitroOn ? 17 : 11.5) * Math.max(0, 1 - Math.pow(Math.max(0, vF) / vmax, 1.8));
    else if (up) a = 22;
    else if (down) a = vF > 0.5 ? -25 : vF > -11 ? -7 : 0;
    else a = -Math.sign(vF) * (1.8 + 0.0008 * vF * vF);
    if (done) a = -Math.sign(vF) * 6;
    if (hb) a -= Math.sign(vF) * 5;
    if (p.off) a -= Math.sign(vF) * (3 + Math.max(0, Math.abs(vF) - 22) * 1.2);
    if (vF > vmax) a = Math.min(a, -(vF - vmax) * 1.5);
    const nv = vF + a * dt;
    vF = !up && !down && Math.sign(nv) !== Math.sign(vF) ? 0 : nv;
    p.braking = down && vF > 0.5;
    // Sideways grip: strong on tarmac, little on grass, less again with the handbrake on.
    vL *= Math.exp(-(p.off ? 3.2 : hb ? 1.5 : 9) * dt);
    p.slip = Math.abs(vL) + (hb ? 3 : 0);
    p.vx = fx * vF + lx * vL;
    p.vz = fz * vF + lz * vL;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.vF = vF;
    // Barriers: bounce off.
    const n2 = tr.nearest(p.x, p.z, p.hint);
    p.hint = n2.i;
    const lim = WALL - 1.15;
    if (Math.abs(n2.lat) > lim) {
      const sg = Math.sign(n2.lat), pen = Math.abs(n2.lat) - lim, Nx = tr.N[n2.i * 2], Nz = tr.N[n2.i * 2 + 1];
      p.x -= Nx * sg * pen;
      p.z -= Nz * sg * pen;
      const vn = (p.vx * Nx + p.vz * Nz) * sg;
      if (vn > 0) {
        p.vx -= Nx * sg * vn * 1.35;
        p.vz -= Nz * sg * vn * 1.35;
        p.vx *= 0.88;
        p.vz *= 0.88;
        this.hit(vn);
      }
      // Scrape along it: turn towards the track a little.
      const want = tr.heading(n2.s);
      p.yaw += Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)) * Math.min(1, dt * 2) * (vF > 0 ? 1 : 0);
    }
    // Rivals: side-by-side rubbing, nose-to-tail bumps.
    const Tx = tr.T[n2.i * 2], Tz = tr.T[n2.i * 2 + 1], Nx = tr.N[n2.i * 2], Nz = tr.N[n2.i * 2 + 1];
    const lat = n2.lat;
    for (const r of this.racers) {
      if (r.me) continue;
      const d = tr.wrap(r.s - n2.s), dl = r.lat - lat;
      if (Math.abs(d) > 4.5 || Math.abs(dl) > 2.05) continue;
      const penS = 4.5 - Math.abs(d), penL = 2.05 - Math.abs(dl);
      const vt = p.vx * Tx + p.vz * Tz;
      if (penL < penS) {
        const sg = Math.sign(dl) || 1;
        p.x -= Nx * sg * penL * 0.6;
        p.z -= Nz * sg * penL * 0.6;
        r.lat += sg * penL * 0.4;
        r.latV = sg * 2.2;
        const vn = (p.vx * Nx + p.vz * Nz) * sg;
        if (vn > 0) {
          p.vx -= Nx * sg * vn;
          p.vz -= Nz * sg * vn;
        }
        this.hit(Math.abs(vn) + 1.2);
      } else if (d > 0) {
        if (vt > r.v) {
          const dv = vt - r.v;
          p.vx -= Tx * dv * 0.65;
          p.vz -= Tz * dv * 0.65;
          r.v += dv * 0.45;
          this.hit(dv);
        }
        p.x -= Tx * penS * 0.5;
        p.z -= Tz * penS * 0.5;
      } else {
        if (r.v > vt) {
          const dv = r.v - vt;
          r.v = Math.max(0, vt - 0.5);
          p.vx += Tx * dv * 0.45;
          p.vz += Tz * dv * 0.45;
          this.hit(dv);
        }
        r.s = (r.s - penS * 0.6 + tr.L) % tr.L;
        r.dist -= penS * 0.6;
      }
    }
    // Where we are on the lap.
    const n3 = tr.nearest(p.x, p.z, p.hint);
    p.hint = n3.i;
    m.dist += tr.wrap(n3.s - m.s);
    m.s = n3.s;
    m.lat = n3.lat;
    m.v = Math.max(0, vF);
    p.y += (n3.y - p.y) * Math.min(1, dt * 12);
    // Nitro drains while used; refills slowly, faster while you drift.
    if (p.nitroOn) p.nitro = Math.max(0, p.nitro - dt * 0.3);
    else p.nitro = Math.min(1, p.nitro + dt * (0.04 + (p.slip > 3.5 && !p.off ? 0.12 : 0)));
    // Wrong way?
    const along = p.vx * Tx + p.vz * Tz;
    p.wrongT = along < -4 ? p.wrongT + dt : 0;
    // Skid marks and kerb rumble.
    this.skidT -= dt;
    if ((p.slip > 3.5 || (p.braking && vF > 25)) && !p.off && this.skidT <= 0) {
      this.skidT = 0.035;
      this.dropSkid(p, 0.86);
      this.dropSkid(p, -0.86);
    }
    if (p.kerb && Math.abs(vF) > 10) this.shake = Math.max(this.shake, 0.05);
    if (p.off && Math.abs(vF) > 10) this.shake = Math.max(this.shake, 0.08);
    this.placePlayer(dt);
  }

  private hit(k: number) {
    if (k < 1.5) return;
    this.shake = Math.max(this.shake, Math.min(0.5, k * 0.04));
    this.audio.crash(k);
  }

  private dropSkid(p: Player, side: number) {
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    const x = p.x + fz * side - fx * 1.3, z = p.z - fx * side - fz * 1.3;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, p.y + 0.035, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw), new THREE.Vector3(1, 1, 1));
    this.world.skids.setMatrixAt(this.skidI, m);
    this.skidI = (this.skidI + 1) % 900;
    this.world.skids.instanceMatrix.needsUpdate = true;
  }

  private placePlayer(dt: number) {
    const p = this.p, v = this.me.view, tr = this.track;
    const slope = tr.slope(this.me.s);
    const roll = THREE.MathUtils.clamp(p.yawRate * Math.abs(p.vF) * 0.004, -0.07, 0.07);
    v.root.position.set(p.x, p.y, p.z);
    v.root.rotation.set(-Math.atan(slope) * Math.cos(p.yaw - tr.heading(this.me.s)), p.yaw, roll, "YXZ");
    this.spinWheels(v, p.vF, dt, p.steer * (0.6 / (1 + Math.abs(p.vF) / 22)));
    v.brake.visible = p.braking;
    for (const f of v.flames) {
      f.visible = p.nitroOn;
      if (p.nitroOn) f.scale.set(1, 0.7 + Math.random() * 0.8, 1);
    }
  }

  private spinWheels(v: CarView, speed: number, dt: number, steer: number) {
    v.spin += (speed * dt) / 0.345;
    for (const w of v.parts.wheels) w.rotation.x = v.spin;
    for (const f of v.parts.front) f.rotation.y = steer;
  }

  private driveAI(r: Racer, dt: number) {
    const tr = this.track, me = this.me;
    if (r.finish != null && this.phase === "done" && this.doneT > 20) return;
    const look = tr.idx(r.s + Math.max(5, r.v * 0.55));
    // Rubber band: a little faster when you're right on their tail, a little slower when they've
    // run away with it — so there's always a race.
    let rb = 1;
    if (this.opts.mode === "race" && me.finish == null) {
      const gap = me.dist - r.dist; // + you're ahead
      rb = gap > 40 ? 1 + Math.min(0.07, (gap - 40) / 1200) : gap < -150 ? 1 - Math.min(0.08, (-gap - 150) / 1500) : 1;
    }
    r.rubber += (rb - r.rubber) * Math.min(1, dt * 0.5);
    let target = Math.min(tr.vmax[tr.idx(r.s + 4)], 70) * r.skill * r.rubber;
    if (r.finish != null) target = Math.min(target, 22); // cool-down lap
    let latTarget = tr.line[look] * 0.85 + r.pref;
    // Traffic: follow, then look for a gap and go for it.
    for (const o of this.racers) {
      if (o === r) continue;
      const d = tr.wrap(o.s - r.s), dl = o.lat - r.lat;
      if (d > 0 && d < 18 && Math.abs(dl) < 2.6 && o.v < r.v + 1.5) {
        if (r.passT <= 0) {
          const left = o.lat + 3.3, right = o.lat - 3.3;
          const okL = left < HALF - 1.3, okR = right > -HALF + 1.3;
          const wantL = Math.abs(left - tr.line[look]) < Math.abs(right - tr.line[look]);
          r.passOff = okL && (wantL || !okR) ? left : okR ? right : r.lat;
          r.passT = 2.2 + Math.random();
        }
        if (d < 7.5 && Math.abs(dl) < 2.1) target = Math.min(target, o.v - 0.4);
      }
    }
    if (r.passT > 0) {
      r.passT -= dt;
      latTarget = r.passOff;
    }
    latTarget = THREE.MathUtils.clamp(latTarget, -HALF + 1.3, HALF - 1.3);
    const want = THREE.MathUtils.clamp((latTarget - r.lat) * 1.5, -4.5, 4.5);
    r.latV += (want - r.latV) * Math.min(1, dt * 3.5);
    r.lat = THREE.MathUtils.clamp(r.lat + r.latV * dt, -HALF + 0.9, HALF - 0.9);
    const acc = r.v < target ? 10 * Math.max(0.15, 1 - r.v / 85) : -15;
    r.v = r.v < target ? Math.min(target, r.v + acc * dt) : Math.max(target, r.v + acc * dt);
    r.s = (r.s + r.v * dt) % tr.L;
    r.dist += r.v * dt;
    this.placeAI(r, dt);
  }

  private separateAI() {
    const tr = this.track;
    const ai = this.racers.filter((r) => !r.me);
    for (let a = 0; a < ai.length; a++)
      for (let b = a + 1; b < ai.length; b++) {
        const A = ai[a], B = ai[b], d = tr.wrap(B.s - A.s), dl = B.lat - A.lat;
        if (Math.abs(d) > 4.4 || Math.abs(dl) > 1.95) continue;
        const behind = d > 0 ? A : B, ahead = d > 0 ? B : A;
        behind.v = Math.min(behind.v, ahead.v - 0.3);
        const push = (1.95 - Math.abs(dl)) / 2, sg = Math.sign(dl) || 1;
        A.lat -= sg * push;
        B.lat += sg * push;
      }
  }

  private placeAI(r: Racer, dt: number) {
    if (r.me) return;
    const tr = this.track, q = tr.at(r.s, r.lat);
    const h = tr.heading(r.s) + Math.atan2(r.latV, Math.max(6, r.v));
    const i = tr.idx(r.s);
    const roll = THREE.MathUtils.clamp(tr.K[i] * r.v * r.v * 0.0035, -0.06, 0.06);
    r.view.root.position.copy(q);
    r.view.root.rotation.set(-Math.atan(tr.slope(r.s)), h, roll, "YXZ");
    const target = Math.min(tr.vmax[tr.idx(r.s + 4)], 70) * r.skill;
    r.view.brake.visible = r.v > target + 1;
    this.spinWheels(r.view, r.v, dt, THREE.MathUtils.clamp(tr.K[i] * 2.6 + r.latV * 0.02, -0.4, 0.4));
  }

  /* --------------------------------------------------------------- sound */

  private engineSound() {
    const p = this.p, v = Math.abs(p.vF);
    let rpm: number, gear: number;
    if (this.phase === "grid") {
      rpm = this.keys.up ? 0.75 + Math.sin(this.t * 30) * 0.05 : 0.15;
      gear = 0;
    } else {
      gear = GEARS.findIndex((g) => v < g);
      if (gear < 0) gear = GEARS.length - 1;
      const lo = gear ? GEARS[gear - 1] * 0.82 : 0;
      rpm = THREE.MathUtils.clamp((v - lo) / (GEARS[gear] - lo), 0, 1) * 0.8 + 0.18;
    }
    this.gear = this.phase === "grid" ? "N" : p.vF < -0.5 ? "R" : String(gear + 1);
    // Nearest rival for the second engine.
    let rd = 1e9, pan = 0, rrpm = 0.5;
    const cam = this.camera;
    for (const r of this.racers) {
      if (r.me) continue;
      const d = r.view.root.position.distanceTo(this.me.view.root.position);
      if (d < rd) {
        rd = d;
        const rel = r.view.root.position.clone().applyMatrix4(cam.matrixWorldInverse);
        pan = rel.x / Math.max(4, Math.abs(rel.z));
        const g = GEARS.findIndex((gg) => r.v < gg);
        const lo = g > 0 ? GEARS[g - 1] * 0.82 : 0;
        rrpm = g < 0 ? 0.9 : (r.v - lo) / (GEARS[g] - lo);
      }
    }
    this.audio.set({ rpm, load: this.keys.up ? 1 : 0.2, slip: this.p.slip, speed: v, rival: rd, pan, rivalRpm: rrpm, nitro: p.nitroOn });
  }
  private gear = "N";

  /* --------------------------------------------------------------- camera & render */

  private render(dt: number) {
    const p = this.p, cam = this.camera, car = this.me.view.root;
    const fwd = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    const sp = Math.abs(p.vF);
    let d = this.camYaw - p.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.camYaw = p.yaw + d * Math.exp(-dt * 6);
    const back = new THREE.Vector3(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
    let want: THREE.Vector3, look: THREE.Vector3;
    if (this.phase === "grid" && this.t < 3.2) {
      // Grid: swing round from the front of the car to behind it.
      const a = p.yaw + Math.PI * (1 - THREE.MathUtils.smoothstep(this.t, 0.2, 3.2)) * 0.9;
      const r = 8 - this.t * 0.4;
      want = car.position.clone().add(new THREE.Vector3(-Math.sin(a) * r, 2.2 + (3.2 - this.t) * 0.5, -Math.cos(a) * r));
      look = car.position.clone().add(new THREE.Vector3(0, 0.9, 0));
      this.camPos.lerp(want, 1 - Math.exp(-dt * 5));
    } else if (this.cam === "hood") {
      want = car.position.clone().addScaledVector(fwd, 0.35).add(new THREE.Vector3(0, 1.22, 0));
      look = want.clone().addScaledVector(fwd, 20).add(new THREE.Vector3(0, -0.3, 0));
      this.camPos.copy(want);
    } else {
      const far = this.cam === "far";
      const dist = (far ? 10.5 : 6.6) + Math.min(1.5, sp * 0.02);
      want = car.position.clone().addScaledVector(back, -dist).add(new THREE.Vector3(0, far ? 3.6 : 2.25, 0));
      look = car.position.clone().addScaledVector(fwd, far ? 6 : 4.5).add(new THREE.Vector3(0, 1.0, 0));
      // Locked to the car (the swing comes from the lagging yaw above); only the height eases.
      const y = this.camPos.y + (want.y - this.camPos.y) * Math.min(1, dt * 10);
      this.camPos.copy(want);
      if (Math.abs(want.y - y) < 3) this.camPos.y = y;
    }
    cam.position.copy(this.camPos);
    if (this.shake > 0) {
      cam.position.add(new THREE.Vector3((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake));
      this.shake = Math.max(0, this.shake - dt * 1.2);
    }
    cam.lookAt(look);
    const fov = (this.cam === "hood" ? 70 : 60) + Math.min(14, sp * 0.16) + (p.nitroOn ? 6 : 0);
    cam.fov += (fov - cam.fov) * Math.min(1, dt * 3);
    cam.updateProjectionMatrix();
    // The shadow box follows your car.
    this.sun.position.copy(car.position).addScaledVector(SUN_DIR, 120);
    this.sun.target.position.copy(car.position);
    // Your car's body hidden from the bonnet cam (so it doesn't fill the view).
    this.me.view.parts.group.visible = this.cam !== "hood" || (this.phase === "grid" && this.t < 3.2);
    this.renderer.render(this.scene, cam);
  }

  /* --------------------------------------------------------------- hud & map */

  private standings(): Standing[] {
    const rows = [...this.racers].sort((a, b) => this.position(a) - this.position(b));
    const lead = rows[0];
    return rows.map((r, i) => {
      let gap = "";
      if (i === 0) gap = r.finish != null ? "FIN" : "Leader";
      else if (r.finish != null && lead.finish != null) gap = `+${(r.finish - lead.finish).toFixed(1)}s`;
      else {
        const dd = lead.dist - r.dist;
        gap = dd > this.track.L ? `+${Math.floor(dd / this.track.L)} lap` : `+${(dd / Math.max(25, r.v || 25)).toFixed(1)}s`;
      }
      return { name: r.name, color: r.color, me: r.me, gap };
    });
  }

  private pushHud() {
    const m = this.me, p = this.p;
    const raceT = this.phase === "grid" ? 0 : this.t - this.goTime;
    if (this.bannerT > 0) this.bannerT -= 0.1;
    if (this.phase === "done" && this.results) this.buildResults();
    this.opts.onHud({
      phase: this.phase,
      paused: this.paused,
      lights: this.phase === "grid" ? this.lightsOn : 0,
      goFlash: this.phase === "race" && raceT < 1,
      pos: this.position(m),
      of: this.racers.length,
      lap: THREE.MathUtils.clamp(m.laps + 1, 1, LAPS),
      laps: LAPS,
      lapTime: this.phase === "grid" ? 0 : m.laps < 0 ? raceT : m.finish != null ? m.last : raceT - m.lapStart,
      best: m.best,
      last: m.last,
      total: m.finish ?? raceT,
      kmh: Math.round(Math.abs(p.vF) * 3.6),
      gear: this.gear,
      nitro: p.nitro,
      wrong: p.wrongT > 1.2,
      banner: this.bannerT > 0 ? this.banner : "",
      cam: this.cam,
      muted: this.audio.muted,
      standings: this.standings(),
      results: this.phase === "done" && this.doneT > 2.5 ? this.results : null,
      record: { ...this.record },
    });
  }

  private buildMini() {
    const tr = this.track, b = tr.bounds;
    const W = 160, H = 160, pad = 10;
    const k = Math.min((W - pad * 2) / (b.x1 - b.x0), (H - pad * 2) / (b.z1 - b.z0));
    this.miniScale = { k, ox: pad + ((W - pad * 2) - (b.x1 - b.x0) * k) / 2 - b.x0 * k, oz: pad + ((H - pad * 2) - (b.z1 - b.z0) * k) / 2 - b.z0 * k };
    if (typeof Path2D === "undefined") return;
    const path = new Path2D();
    for (let i = 0; i <= tr.n; i += 4) {
      const j = i % tr.n, x = tr.P[j * 3] * k + this.miniScale.ox, y = tr.P[j * 3 + 2] * k + this.miniScale.oz;
      if (i === 0) path.moveTo(x, y);
      else path.lineTo(x, y);
    }
    path.closePath();
    this.miniPath = path;
  }

  private drawMini() {
    const c = this.opts.mini;
    if (!c || !this.miniPath) return;
    const g = c.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, c.width, c.height);
    g.lineJoin = "round";
    g.strokeStyle = "rgba(0,0,0,0.55)";
    g.lineWidth = 7;
    g.stroke(this.miniPath);
    g.strokeStyle = "rgba(255,255,255,0.85)";
    g.lineWidth = 3;
    g.stroke(this.miniPath);
    const { k, ox, oz } = this.miniScale;
    const s0 = this.track.at(0, 0);
    g.fillStyle = "#fff";
    g.fillRect(s0.x * k + ox - 1, s0.z * k + oz - 5, 3, 10);
    for (const r of this.racers) {
      const q = r.view.root.position;
      g.beginPath();
      g.arc(q.x * k + ox, q.z * k + oz, r.me ? 5 : 3.5, 0, Math.PI * 2);
      g.fillStyle = r.color;
      g.fill();
      g.lineWidth = r.me ? 2 : 1;
      g.strokeStyle = r.me ? "#fff" : "rgba(0,0,0,0.6)";
      g.stroke();
    }
  }
}
