// An optical station ID, drawn in the coordinate space of the supplied artwork.
const W = 2132,
  H = 410;
const plate = new Image();
plate.src = new URL("./art/station-id.png", import.meta.url).href;
const limit = (n) => Math.max(0, Math.min(1, n));
const ease = (n) => 1 - (1 - limit(n)) ** 3;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const TAU = 2 * Math.PI;

export function drawIdent(ctx, t) {
  if (!plate.complete || !plate.naturalWidth) return;
  if (t >= 3.65) {
    ctx.drawImage(plate, 0, 0, W, H);
    return;
  }
  ctx.save();
  // The camera pulls back from a fan of light into the transmission globe.
  const settle = ease((t - 0.18) / 1.45);
  const cx = 292 + (1 - settle) * 600,
    cy = 242 - (1 - settle) * 40;
  const scale = 1 + (1 - settle) * 1.5;
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  if (t < 1.75) {
    const spread = 1 - ease(t / 1.6);
    ctx.strokeStyle = "#ffeece";
    ctx.shadowColor = "#ff805a";
    ctx.shadowBlur = 6;
    ctx.globalAlpha = limit(1 - t / 1.75) * 0.85;
    for (let i = 0; i < 12; i++) {
      const angle = (i * TAU) / 12 - 0.55 + t * 0.23;
      const r = 22 + 950 * spread;
      ctx.beginPath();
      ctx.moveTo(
        Math.cos(angle) * (11 + 58 * (1 - spread)),
        Math.sin(angle) * 8,
      );
      ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r * 0.73);
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  }
  const wires = limit((t - 0.1) / 1.2);
  ctx.globalAlpha = limit(wires * 3) * limit((2.53 - t) / 0.67);
  ctx.strokeStyle = "#ff4a30";
  ctx.shadowColor = "#fd4f21";
  ctx.shadowBlur = 5;
  ctx.lineWidth = 8;
  ctx.setLineDash([1600, 1600]);
  ctx.lineDashOffset = 1600 * (1 - wires);
  for (let i = -2; i <= 2; i++) {
    const dx = i * 98 * Math.sin(wires * Math.PI * 0.5);
    ctx.beginPath();
    ctx.moveTo(0, -151);
    ctx.bezierCurveTo(dx * 1.34, -144, dx * 1.34, 139, 0, 151);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(0, 0, 198, 151, 0, -Math.PI * 0.5, Math.PI * 1.5);
  ctx.stroke();
  ctx.restore();
  // Restore the actual source, first in scan bands, then at full registration.
  const burn = limit((t - 1.05) / 1.2);
  if (burn) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 510, H);
    ctx.clip();
    for (let y = 0; y < H; y += 10) {
      const a = limit(burn * 2 - y / H);
      if (!a) continue;
      ctx.globalAlpha = a;
      ctx.drawImage(
        plate,
        0,
        (y / H) * plate.height,
        plate.width,
        (Math.min(10, H - y) / H) * plate.height,
        (1 - a) * Math.sin(y * 0.024 + t * 7) * 42,
        y,
        W,
        Math.min(10, H - y),
      );
    }
    ctx.restore();
  }
  const reveal = ease((t - 1.88) / 1.5);
  if (reveal) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W * reveal, H);
    ctx.clip();
    ctx.drawImage(plate, 0, 0, W, H);
    ctx.restore();
  }
  if (t > 1.33 && t < 2.35) {
    const q = limit((t - 1.33) / 1.02);
    const ax = 27 + 475 * q,
      ay = 287 - 171 * q + 35 * Math.sin(q * Math.PI);
    ctx.save();
    ctx.strokeStyle = "#ffce80";
    ctx.shadowColor = "#ff5538";
    ctx.shadowBlur = 12;
    ctx.globalAlpha = Math.sin(q * Math.PI);
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(ax - 52, ay + 15);
    ctx.quadraticCurveTo(ax - 16, ay + 8, ax, ay);
    ctx.stroke();
    ctx.restore();
  }
  if (t > 2.23 && t < 2.94) {
    const size = Math.sin(((t - 2.23) / 0.71) * Math.PI) * 69;
    ctx.save();
    ctx.translate(514, 87);
    ctx.fillStyle = "#fff4c9";
    ctx.shadowColor = "#ffbd7c";
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.quadraticCurveTo(4, -5, size * 1.5, 0);
    ctx.quadraticCurveTo(5, 5, 0, size);
    ctx.quadraticCurveTo(-4, 5, -size * 1.5, 0);
    ctx.quadraticCurveTo(-4, -5, 0, -size);
    ctx.fill();
    ctx.restore();
  }
}
function sizeCanvas(c) {
  const r = c.getBoundingClientRect(),
    d = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(r.width * d)),
    h = Math.max(1, Math.round(r.height * d));
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
}
export class StationScreen extends HTMLElement {
  static signal = () => null;
  connectedCallback() {
    if (this.mounted) return;
    this.mounted = true;
    this.innerHTML = `<div class="station-glass"><div class="station-top"><span><i></i><b class="carrier">TUNING</b></span><button type="button" class="ident-replay" aria-label="Replay logo animation" title="Replay logo animation">↻</button></div><div class="ident-picture"><img src="art/station-id.png" alt="Old Domain Online"><canvas aria-hidden="true"></canvas></div><div class="station-bottom"><div class="station-track"><span>LOAD PROGRAM</span><strong>The Last 1%</strong></div><div class="spectrum"><canvas aria-label="Receiver spectrum display"></canvas></div></div></div>`;
    this.ident = this.querySelector(".ident-picture canvas");
    this.eq = this.querySelector(".spectrum canvas");
    this.image = this.querySelector(".ident-picture img");
    this.status = this.querySelector(".carrier");
    this.replay = () => {
      this.elapsed = 0;
      this.previous = null;
      this.schedule();
    };
    this.resize = new ResizeObserver(() => {
      sizeCanvas(this.ident);
      sizeCanvas(this.eq);
      this.paint();
    });
    this.resize.observe(this.ident);
    this.resize.observe(this.eq);
    this.observe = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.schedule();
    });
    this.observe.observe(this);
    this.visible = false;
    this.elapsed = 0;
    this.raf = 0;
    this.previous = null;
    this.lastPaint = -1000;
    this.tick = (now) => {
      this.raf = 0;
      if (!this.visible || document.hidden) return;
      if (this.previous !== null)
        this.elapsed += Math.min(0.12, (now - this.previous) / 1000);
      this.previous = now;
      if (now - this.lastPaint >= 40 || reduced.matches) {
        this.paint();
        this.lastPaint = now;
      }
      if (!reduced.matches) this.raf = requestAnimationFrame(this.tick);
    };
    this.visibility = () => this.schedule();
    document.addEventListener("visibilitychange", this.visibility);
    reduced.addEventListener("change", this.visibility);
    this.querySelector("button").addEventListener("click", this.replay);
    plate.addEventListener("load", this.visibility);
  }
  schedule() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.previous = null;
    if (this.visible && !document.hidden)
      this.raf = requestAnimationFrame(this.tick);
  }
  paint() {
    if (!this.ident || !plate.complete || !plate.naturalWidth) return;
    const t = reduced.matches ? 4 : this.elapsed;
    const c = this.ident,
      ctx = c.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    const scale = Math.min(c.width / W, c.height / H);
    ctx.setTransform(
      scale,
      0,
      0,
      scale,
      (c.width - W * scale) / 2,
      (c.height - H * scale) / 2,
    );
    drawIdent(ctx, t);
    this.image.style.opacity = "0";
    const stage =
      t < 1.45
        ? "TUNING CARRIER"
        : t < 3.3
          ? "LOADING PROGRAM"
          : "CARRIER LOCKED";
    if (this.status.textContent !== stage) this.status.textContent = stage;
    const eq = this.eq,
      g = eq.getContext("2d");
    g.setTransform(eq.width / 300, 0, 0, eq.height / 55, 0, 0);
    g.clearRect(0, 0, 300, 55);
    const bins = reduced.matches ? null : StationScreen.signal();
    for (let i = 0; i < 30; i++) {
      const u = i / 29;
      const envelope =
        0.22 + 0.36 * (1 - u) + 0.29 * Math.sin(u * 7 - t * 1.2) ** 2;
      const signal = bins
        ? bins[Math.min(bins.length - 1, Math.floor(u * (bins.length - 1)))] /
          255
        : envelope * (0.65 + 0.35 * Math.sin(t * 4.8 + i * 0.63)) +
          0.17 * Math.sin(i * 1.41 - t * 2.1) ** 2;
      const lit = Math.min(11, Math.max(1, Math.round(signal * 11)));
      for (let j = 0; j < 11; j++) {
        const y = 51 - j * 4.8;
        g.fillStyle =
          j < lit
            ? j >= 9
              ? "#ff8755"
              : j >= 7
                ? "#eddf77"
                : j >= 4
                  ? "#b7e87a"
                  : "#78d9a0"
            : "#14332b";
        g.fillRect(i * 10, y, 7.6, 3.5);
      }
    }
  }
  disconnectedCallback() {
    if (!this.mounted) return;
    this.mounted = false;
    cancelAnimationFrame(this.raf);
    this.resize.disconnect();
    this.observe.disconnect();
    document.removeEventListener("visibilitychange", this.visibility);
    reduced.removeEventListener("change", this.visibility);
    plate.removeEventListener("load", this.visibility);
  }
}
customElements.define("station-screen", StationScreen);
