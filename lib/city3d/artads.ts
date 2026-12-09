/**
 * Artistic billboard designs (1024 × 480 canvas art, all original): a
 * Bauhaus-style poster for New Town Art Week, VARWIX's market chart, a Lofi
 * Coffee dusk illustration and a clean-air campaign by the city.
 */
type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;

const SANS = "Inter, Helvetica, Arial, sans-serif";
const COND = "'Anton', 'Bebas Neue', Impact, 'Arial Narrow', sans-serif";
const SERIF = "'Playfair Display', Georgia, serif";

const fit = (draw: (c: CanvasRenderingContext2D) => void): Draw => (c, w, h) => {
  c.save();
  c.scale(w / 1024, h / 480);
  draw(c);
  c.restore();
};

/** New Town Art Week: bold primaries, circles, a triangle and stacked type. */
export const adArtWeek: Draw = fit((c) => {
  c.fillStyle = "#f2ead8";
  c.fillRect(0, 0, 1024, 480);
  c.fillStyle = "#e63b2e";
  c.beginPath();
  c.arc(250, 250, 190, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#1d3fbb";
  c.beginPath();
  c.moveTo(80, 470);
  c.lineTo(330, 60);
  c.lineTo(520, 470);
  c.closePath();
  c.fill();
  c.fillStyle = "#f4c21b";
  c.fillRect(380, 40, 120, 120);
  c.globalCompositeOperation = "multiply";
  c.fillStyle = "#f4c21b";
  c.beginPath();
  c.arc(400, 330, 110, 0, Math.PI * 2);
  c.fill();
  c.globalCompositeOperation = "source-over";
  c.strokeStyle = "#111";
  c.lineWidth = 10;
  c.beginPath();
  c.moveTo(40, 40);
  c.lineTo(980, 40);
  c.stroke();
  c.fillStyle = "#111";
  c.textAlign = "left";
  c.font = `110px ${COND}`;
  c.fillText("ART", 580, 170);
  c.fillText("WEEK", 580, 285);
  c.font = `700 34px ${SANS}`;
  c.fillText("NEW TOWN · 12—19 DEC", 584, 345);
  c.font = `500 24px ${SANS}`;
  c.fillText("murals · light installations · street music", 584, 390);
  c.fillStyle = "#e63b2e";
  c.fillRect(584, 415, 200, 12);
});

/** VARWIX: a dark trading screen with glowing candles and a rising line. */
export const adVarwix: Draw = fit((c) => {
  const g = c.createLinearGradient(0, 0, 1024, 480);
  g.addColorStop(0, "#0c1222");
  g.addColorStop(1, "#1b2a4a");
  c.fillStyle = g;
  c.fillRect(0, 0, 1024, 480);
  c.strokeStyle = "rgba(255,255,255,0.06)";
  c.lineWidth = 1;
  for (let x = 0; x < 1024; x += 40) {
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x, 480);
    c.stroke();
  }
  for (let y = 0; y < 480; y += 40) {
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(1024, y);
    c.stroke();
  }
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let v = 360;
  const pts: [number, number][] = [];
  for (let k = 0; k < 26; k++) {
    const x = 470 + k * 21;
    const o = v, cl = v - 4 - rnd() * 26 + (rnd() < 0.3 ? 30 : 0);
    const hi = Math.min(o, cl) - 6 - rnd() * 14, lo = Math.max(o, cl) + 6 + rnd() * 14;
    const up = cl < o;
    c.strokeStyle = c.fillStyle = up ? "#39d0a0" : "#ff5a6a";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(x, hi);
    c.lineTo(x, lo);
    c.stroke();
    c.fillRect(x - 6, Math.min(o, cl), 12, Math.max(3, Math.abs(cl - o)));
    pts.push([x, cl]);
    v = Math.max(90, cl);
  }
  c.shadowColor = "#39d0a0";
  c.shadowBlur = 18;
  c.strokeStyle = "#7ff5cf";
  c.lineWidth = 4;
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y - 18) : c.moveTo(x, y - 18)));
  c.stroke();
  c.shadowBlur = 0;
  // Logo: shield with a chart line.
  c.fillStyle = "#39d0a0";
  c.beginPath();
  c.moveTo(110, 90);
  c.lineTo(170, 120);
  c.lineTo(162, 190);
  c.quadraticCurveTo(110, 245, 58, 190);
  c.lineTo(50, 120);
  c.closePath();
  c.fill();
  c.strokeStyle = "#0c1222";
  c.lineWidth = 10;
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(78, 180);
  c.lineTo(102, 150);
  c.lineTo(118, 165);
  c.lineTo(145, 125);
  c.stroke();
  c.fillStyle = "#ffffff";
  c.textAlign = "left";
  c.font = `900 84px ${SANS}`;
  c.fillText("VARWIX", 200, 180);
  c.font = `500 30px ${SANS}`;
  c.fillStyle = "#b9c6e4";
  c.fillText("Read the market before it moves.", 56, 300);
  c.fillStyle = "#39d0a0";
  c.font = `700 26px ${SANS}`;
  c.fillText("ML signals · risk analytics · live data", 56, 350);
});

/** Lofi Coffee: a window at dusk, a crescent moon, the skyline and a cup. */
export const adLofi: Draw = fit((c) => {
  const sky = c.createLinearGradient(0, 0, 0, 480);
  sky.addColorStop(0, "#2b2350");
  sky.addColorStop(0.55, "#a2507a");
  sky.addColorStop(1, "#f3a66b");
  c.fillStyle = sky;
  c.fillRect(0, 0, 1024, 480);
  // Stars and the moon.
  c.fillStyle = "rgba(255,255,255,0.8)";
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 40; k++) c.fillRect(rnd() * 1024, rnd() * 200, 2, 2);
  c.fillStyle = "#fff4d6";
  c.beginPath();
  c.arc(820, 110, 55, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#3a2b5e";
  c.beginPath();
  c.arc(845, 95, 50, 0, Math.PI * 2);
  c.fill();
  // Skyline silhouette with a few lit windows.
  c.fillStyle = "#2a1d3a";
  let x = 0;
  while (x < 1024) {
    const w = 40 + rnd() * 70, h = 80 + rnd() * 170;
    c.fillRect(x, 480 - h, w, h);
    c.fillStyle = "#ffd48a";
    for (let k = 0; k < 6; k++) if (rnd() < 0.5) c.fillRect(x + 8 + rnd() * (w - 20), 480 - h + 12 + rnd() * (h - 30), 6, 8);
    c.fillStyle = "#2a1d3a";
    x += w + 4;
  }
  // Window frame.
  c.strokeStyle = "#1a1226";
  c.lineWidth = 26;
  c.strokeRect(13, 13, 998, 454);
  c.lineWidth = 12;
  c.beginPath();
  c.moveTo(512, 0);
  c.lineTo(512, 480);
  c.stroke();
  // Sill with the cup.
  c.fillStyle = "#1a1226";
  c.fillRect(0, 400, 1024, 80);
  c.fillStyle = "#f3e9d8";
  c.beginPath();
  c.moveTo(150, 330);
  c.lineTo(250, 330);
  c.lineTo(238, 405);
  c.lineTo(162, 405);
  c.closePath();
  c.fill();
  c.strokeStyle = "#f3e9d8";
  c.lineWidth = 10;
  c.beginPath();
  c.arc(256, 360, 20, -Math.PI / 2, Math.PI / 2);
  c.stroke();
  c.strokeStyle = "rgba(255,255,255,0.7)";
  c.lineWidth = 6;
  for (const k of [-1, 0, 1]) {
    c.beginPath();
    c.moveTo(200 + k * 26, 320);
    c.bezierCurveTo(215 + k * 26, 295, 185 + k * 26, 280, 200 + k * 26, 250);
    c.stroke();
  }
  c.fillStyle = "#fff4d6";
  c.textAlign = "left";
  c.font = `italic 700 70px ${SERIF}`;
  c.fillText("Lofi Coffee", 560, 300);
  c.font = `500 28px ${SANS}`;
  c.fillText("slow brews for late nights ♪", 566, 350);
});

/** City campaign: breathe easy — a leaf, an AQI dial and plain advice. */
export const adCleanAir: Draw = fit((c) => {
  c.fillStyle = "#e9f6ef";
  c.fillRect(0, 0, 1024, 480);
  c.fillStyle = "#bfe6cf";
  c.beginPath();
  c.arc(880, 420, 320, 0, Math.PI * 2);
  c.fill();
  // Leaf.
  c.fillStyle = "#2f9a5a";
  c.beginPath();
  c.moveTo(170, 400);
  c.bezierCurveTo(40, 300, 80, 110, 300, 70);
  c.bezierCurveTo(330, 260, 280, 380, 170, 400);
  c.fill();
  c.strokeStyle = "#e9f6ef";
  c.lineWidth = 8;
  c.beginPath();
  c.moveTo(170, 400);
  c.quadraticCurveTo(220, 250, 295, 80);
  c.stroke();
  // AQI dial.
  const cx = 820, cy = 300, r = 110;
  const bands = ["#3fbf6a", "#c7d633", "#f2c230", "#f28a2b", "#e2413b"];
  bands.forEach((col, i) => {
    c.strokeStyle = col;
    c.lineWidth = 26;
    c.beginPath();
    c.arc(cx, cy, r, Math.PI + (i * Math.PI) / 5, Math.PI + ((i + 1) * Math.PI) / 5);
    c.stroke();
  });
  c.strokeStyle = "#1f2a24";
  c.lineWidth = 8;
  c.beginPath();
  c.moveTo(cx, cy);
  c.lineTo(cx - Math.cos(0.5) * (r - 20), cy - Math.sin(0.5) * (r - 20));
  c.stroke();
  c.fillStyle = "#1f2a24";
  c.textAlign = "center";
  c.font = `800 34px ${SANS}`;
  c.fillText("AQI 42 · GOOD", cx, cy + 50);
  c.textAlign = "left";
  c.font = `90px ${COND}`;
  c.fillText("BREATHE EASY", 340, 190);
  c.font = `600 30px ${SANS}`;
  c.fillStyle = "#2f6b47";
  c.fillText("Walk, cycle, take the metro.", 344, 250);
  c.font = `500 24px ${SANS}`;
  c.fillText("Live air quality on the UrbanPulse app", 344, 300);
});
