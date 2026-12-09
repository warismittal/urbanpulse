/**
 * Light-aircraft cockpit, seen from the pilot's seat: glareshield and
 * instrument panel with six live gauges (airspeed, attitude, altimeter,
 * heading, vertical speed, RPM), a yoke that turns and pushes with your
 * inputs, window frames and the wing root overhead. Built in the plane's own
 * frame (nose towards +z) and shown only in the cockpit view.
 */
import * as THREE from "three";

const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: string, mat?: THREE.Material) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat ?? new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }));
  m.position.set(x, y, z);
  return m;
};

export class Cockpit {
  group = new THREE.Group();
  private canvas: HTMLCanvasElement | null = null;
  private tex: THREE.CanvasTexture | null = null;
  private yoke = new THREE.Group();
  private clock = 0;

  constructor() {
    const g = this.group;
    const dark = new THREE.MeshStandardMaterial({ color: "#1c1e22", roughness: 0.8 });
    const trim = new THREE.MeshStandardMaterial({ color: "#d9d6cf", roughness: 0.7 });
    // Glareshield and panel (the panel face carries the gauge texture).
    g.add(box(1.04, 0.05, 0.32, 0, 1.9, 1.74, "", dark));
    g.add(box(1.04, 0.26, 0.06, 0, 1.75, 1.72, "", dark));
    if (typeof document !== "undefined") {
      this.canvas = document.createElement("canvas");
      this.canvas.width = 1024;
      this.canvas.height = 256;
      this.tex = new THREE.CanvasTexture(this.canvas);
      this.tex.colorSpace = THREE.SRGBColorSpace;
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.24), new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false }));
      face.position.set(0, 1.75, 1.688);
      face.rotation.y = Math.PI;
      g.add(face);
      this.draw(0, 0, 0, 0, 0, 0.3);
    }
    // Window frame: posts from the glareshield up to the wing root, a centre strip, door frames.
    for (const x of [-0.5, 0.5]) {
      const post = box(0.05, 0.42, 0.05, x, 2.1, 1.82, "", trim);
      post.rotation.x = -0.35;
      g.add(post);
      g.add(box(0.05, 0.5, 0.05, x, 2.0, 0.55, "", trim)); // door rear frame
      g.add(box(0.04, 0.05, 1.25, x, 2.27, 1.18, "", trim)); // door top
    }
    g.add(box(0.03, 0.4, 0.03, 0, 2.1, 1.84, "", trim)); // centre strip
    g.add(box(1.06, 0.04, 1.4, 0, 2.3, 1.15, "", new THREE.MeshStandardMaterial({ color: "#e9e6df", roughness: 0.9, side: THREE.DoubleSide }))); // headliner
    // Floor, seats and a side console.
    g.add(box(1.0, 0.04, 1.6, 0, 1.12, 1.0, "", dark));
    for (const x of [-0.26, 0.26]) {
      g.add(box(0.4, 0.1, 0.45, x, 1.38, 0.6, "#5b3d2a"));
      g.add(box(0.4, 0.55, 0.08, x, 1.68, 0.36, "#5b3d2a"));
    }
    g.add(box(0.12, 0.08, 0.5, 0, 1.5, 1.3, "", dark)); // throttle quadrant
    const knob = box(0.04, 0.04, 0.06, 0, 1.56, 1.42, "#e2231a");
    g.add(knob);
    // Yoke in front of the left seat.
    const col = box(0.04, 0.04, 0.3, 0, 0, 0.15, "", dark);
    const bar = box(0.3, 0.035, 0.035, 0, 0, 0, "", dark);
    for (const s of [-1, 1]) {
      const h = box(0.035, 0.12, 0.035, s * 0.15, 0.05, 0, "", dark);
      this.yoke.add(h);
    }
    this.yoke.add(col, bar);
    this.yoke.position.set(-0.26, 1.7, 1.45);
    g.add(this.yoke);
    g.visible = false;
  }

  /** Update the gauges (a few times a second) and the yoke. */
  update(dt: number, s: { kmh: number; alt: number; heading: number; pitch: number; roll: number; climb: number; throttle: number; steer: number; pull: number }) {
    this.yoke.rotation.z = -s.steer * 0.6;
    this.yoke.position.z = 1.45 - s.pull * 0.06;
    this.clock -= dt;
    if (this.clock > 0 || !this.canvas) return;
    this.clock = 0.15;
    this.draw(s.kmh, s.alt, s.heading, s.pitch, s.roll, s.throttle, s.climb);
  }

  private draw(kmh: number, alt: number, heading: number, pitch: number, roll: number, throttle: number, climb = 0) {
    const c = this.canvas!.getContext("2d");
    if (!c) return;
    const W = 1024, H = 256;
    c.fillStyle = "#24272c";
    c.fillRect(0, 0, W, H);
    const r = 70;
    const dial = (i: number, label: string, val: number, max: number, text: string) => {
      const x = 90 + i * 168, y = 128;
      c.fillStyle = "#0b0c0e";
      c.beginPath();
      c.arc(x, y, r + 8, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = "#9aa0a6";
      c.lineWidth = 3;
      c.stroke();
      c.strokeStyle = "#e8e8e8";
      c.lineWidth = 2;
      for (let k = 0; k <= 10; k++) {
        const a = -Math.PI * 1.25 + (k / 10) * Math.PI * 1.5;
        c.beginPath();
        c.moveTo(x + Math.cos(a) * (r - 4), y + Math.sin(a) * (r - 4));
        c.lineTo(x + Math.cos(a) * (r - 14), y + Math.sin(a) * (r - 14));
        c.stroke();
      }
      const a = -Math.PI * 1.25 + Math.max(0, Math.min(1, val / max)) * Math.PI * 1.5;
      c.strokeStyle = "#ffffff";
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a) * (r - 12), y + Math.sin(a) * (r - 12));
      c.stroke();
      c.fillStyle = "#cfd3d6";
      c.font = "600 15px Inter, Arial, sans-serif";
      c.textAlign = "center";
      c.fillText(label, x, y + 34);
      c.fillStyle = "#7ff5cf";
      c.font = "700 18px Inter, Arial, sans-serif";
      c.fillText(text, x, y + 56);
    };
    dial(0, "AIRSPEED", kmh, 300, `${Math.round(kmh)} km/h`);
    // Attitude: sky over ground, rolled and pitched.
    {
      const x = 90 + 168, y = 128;
      c.save();
      c.beginPath();
      c.arc(x, y, r + 4, 0, Math.PI * 2);
      c.clip();
      c.translate(x, y);
      c.rotate(-roll);
      const off = Math.max(-60, Math.min(60, pitch * 120));
      c.fillStyle = "#3a7bd5";
      c.fillRect(-120, -160 + off, 240, 160);
      c.fillStyle = "#8a5a2b";
      c.fillRect(-120, off, 240, 160);
      c.strokeStyle = "#fff";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(-120, off);
      c.lineTo(120, off);
      c.stroke();
      c.restore();
      c.strokeStyle = "#f2c230";
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(x - 40, y);
      c.lineTo(x - 12, y);
      c.lineTo(x, y + 8);
      c.lineTo(x + 12, y);
      c.lineTo(x + 40, y);
      c.stroke();
    }
    dial(2, "ALTITUDE", alt % 1000, 1000, `${Math.round(alt)} m`);
    dial(3, "HEADING", ((heading % 360) + 360) % 360, 360, `${String(Math.round(((heading % 360) + 360) % 360)).padStart(3, "0")}°`);
    dial(4, "CLIMB", climb + 10, 20, `${climb >= 0 ? "+" : ""}${climb.toFixed(1)} m/s`);
    dial(5, "RPM", throttle, 1, `${Math.round(700 + throttle * 1900)}`);
    this.tex!.needsUpdate = true;
  }
}
