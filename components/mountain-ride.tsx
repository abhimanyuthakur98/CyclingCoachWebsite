"use client";
import { useEffect, useRef, useState } from "react";

const tau = Math.PI * 2;
function draw(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  travel: number,
  boost: number,
) {
  const sin = Math.sin,
    cos = Math.cos;
  const light = (1 - cos(tau * time)) / 2,
    dusk = sin(tau * time) ** 8;
  function tint(n: number[], d: number[], s: number[]) {
    return (
      "rgb(" +
      n
        .map((v, i) =>
          Math.round((v + (d[i] - v) * light) * (1 - dusk) + s[i] * dusk),
        )
        .join(",") +
      ")"
    );
  }
  function line(color: string, width: number, ...p: number[]) {
    c.beginPath();
    for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  function poly(color: string, ...p: number[]) {
    c.beginPath();
    for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
  function dot(x: number, y: number, r: number, color: string) {
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.fillStyle = color;
    c.fill();
  }
  const sky = c.createLinearGradient(0, 0, 0, h * 0.78);
  sky.addColorStop(0, tint([6, 12, 45], [26, 120, 192], [71, 50, 113]));
  sky.addColorStop(0.65, tint([32, 58, 108], [140, 213, 234], [251, 127, 91]));
  sky.addColorStop(1, tint([92, 107, 147], [255, 244, 204], [255, 210, 131]));
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  c.globalAlpha = (1 - light) ** 3;
  for (let i = 1; i < 105; i++)
    dot(
      (((i * 137.51) % 100) / 100) * w,
      (((i * i * 7.31) % 55) / 100) * h,
      (i % 3) * 0.48 + 0.45,
      "#fff",
    );
  c.globalAlpha = 1;
  for (const moon of [false, true]) {
    const phase = tau * time + (moon ? Math.PI : 0);
    const x = w * (0.75 + 0.19 * sin(phase)),
      y = h * (0.62 + 0.39 * cos(phase)),
      r = Math.min(w * 0.077, h * 0.072);
    const glow = c.createRadialGradient(x, y, r, x, y, r * 4);
    glow.addColorStop(0, moon ? "#c8eaff50" : "#fff3a6a0");
    glow.addColorStop(1, "transparent");
    c.fillStyle = glow;
    c.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
    dot(x, y, r, moon ? "#dcf5ff" : "#fff7cb");
  }
  const mountains = tint([31, 46, 89], [75, 141, 172], [167, 88, 110]);
  const shade = tint([17, 29, 68], [38, 95, 137], [102, 65, 104]);
  const snow = tint([108, 142, 185], [232, 249, 248], [255, 206, 175]);
  const spacing = Math.max(138, w * 0.21),
    offset = travel * 0.075;
  for (
    let i = Math.floor(offset / spacing) - 2;
    i <= Math.ceil((offset + w) / spacing) + 2;
    i++
  ) {
    const x = i * spacing - offset,
      y = h * (0.42 + 0.085 * sin(i * 5) + 0.026 * cos(i * 13)),
      b = spacing * 1.22;
    poly(
      mountains,
      x - b,
      h * 0.77,
      x - b * 0.42,
      y + h * 0.115,
      x - b * 0.31,
      y + h * 0.124,
      x,
      y,
      x + b,
      h * 0.76,
    );
    poly(
      shade,
      x,
      y,
      x + b * 0.36,
      y + h * 0.117,
      x + b * 0.47,
      y + h * 0.102,
      x + b,
      h * 0.76,
      x + b * 0.15,
      h * 0.76,
      x - b * 0.09,
      y + h * 0.125,
    );
    poly(
      snow,
      x,
      y,
      x - b * 0.28,
      y + h * 0.112,
      x - b * 0.11,
      y + h * 0.076,
      x - b * 0.14,
      y + h * 0.114,
      x,
      y + h * 0.061,
      x + b * 0.15,
      y + h * 0.092,
    );
  }
  const base = h - 66,
    rise = Math.min(76, w * 0.08);
  const road = (x: number) =>
    base -
    (rise * x) / w +
    9 * sin((x + travel) / 105) +
    4 * sin((x + travel) / 58);
  for (let layer = 0; layer < 3; layer++) {
    const color = [
      tint([19, 36, 69], [44, 117, 135], [93, 67, 97]),
      tint([11, 26, 55], [24, 85, 102], [63, 52, 83]),
      "#09253a",
    ][layer];
    const scroll = travel * [0.18, 0.38, 0.68][layer];
    const ridge = (x: number) =>
      base -
      (rise * x) / w -
      (2 - layer) * h * 0.083 -
      18 +
      sin((x + scroll) / 135 + layer * 3) * 18;
    const points = [-40, h];
    for (let i = Math.floor(scroll / 9) - 4; i <= (scroll + w + 40) / 9; i++) {
      const x = i * 9 - scroll,
        y = ridge(x);
      points.push(x, y);
      const size = (9 + 18 * (1 + sin(i * 17))) * (layer + 1) * 0.49;
      poly(color, x - size * 0.24, y + 5, x, y - size, x + size * 0.24, y + 5);
    }
    poly(color, ...points, w, h);
  }
  const path: number[] = [];
  for (let x = 0; x <= w + 3; x += 3) path.push(x, road(x));
  poly("#081a2b", ...path, w, h, 0, h);
  line(tint([78, 94, 118], [195, 164, 121], [199, 120, 88]), 13, ...path);
  line("#ffe3ac88", 2, ...path);
  for (let i = Math.floor(travel / 42); i < (travel + w + 42) / 42; i++) {
    const px = i * 42 - travel;
    line("#ffe5b4aa", 2, px, road(px) + 3, px + 10, road(px + 10) + 3);
    dot(px, road(px) + 22 + 8 * sin(i * 33), 2, "#345066");
  }
  const scale = Math.min(1.52, w / 335, h / 470),
    x = w * (w < 760 ? 0.54 : 0.72) + boost * scale * 18;
  c.save();
  c.translate(x, road(x));
  c.rotate(Math.atan((road(x + 1) - road(x - 1)) / 2));
  c.scale(scale, scale);
  c.translate(0, -24);
  c.lineCap = "round";
  c.lineJoin = "round";
  const spin = travel / (24 * scale),
    a = spin * 0.85,
    ink = "#061421";
  if (boost > 0.01) {
    c.globalAlpha = boost * 0.78;
    for (let i = 0; i < 9; i++) {
      const d = (travel * 0.8 + i * 21) % 105;
      const y = -12 - i * 6;
      line("#effbff", 1.5, -48 - d, y, -48 - d - 18 * boost, y);
    }
    c.globalAlpha = 1;
  }
  for (const hub of [-35, 35]) {
    dot(hub, 0, 24, "#10243c33");
    for (let j = 0; j < 12; j++) {
      const t = spin + (j * tau) / 12;
      line("#d2efff8c", 0.85, hub, 0, hub + 23 * cos(t), 23 * sin(t));
    }
    c.beginPath();
    c.arc(hub, 0, 23, 0, tau);
    c.strokeStyle = ink;
    c.lineWidth = 4;
    c.stroke();
    c.beginPath();
    c.arc(hub, 0, 20.5, 0, tau);
    c.strokeStyle = "#bde7ed";
    c.lineWidth = 1;
    c.stroke();
  }
  const bob = 2 * sin(2 * a);
  function leg(t: number, color: string) {
    const px = -4 + 11 * cos(t),
      py = -5 + 11 * sin(t),
      hip = -17,
      hy = -43 + bob;
    const dx = px - hip,
      dy = py - hy,
      len = Math.hypot(dx, dy),
      bend = Math.sqrt(Math.max(0, 27 ** 2 - len ** 2 / 4));
    const kx = hip + dx / 2 + (dy * bend) / len,
      ky = hy + dy / 2 - (dx * bend) / len;
    line(color, 8, kx, ky, px, py);
    line(ink, 12, hip, hy, kx, ky);
    line("#f5f8ef", 5, px - 3, py, px + 8, py);
    line(ink, 3, -4, -5, px, py);
  }
  leg(a + Math.PI, "#a56249");
  line("#ffcb49", 4, -35, 0, -4, -5, 22, -31, -12, -31, -35, 0);
  line("#ffcb49", 4, -4, -5, -16, -40);
  line("#ffcb49", 4, 35, 0, 19, -39);
  line(ink, 4, -24, -40, -10, -40);
  line(ink, 4, 19, -39, 32, -39, 35, -34, 31, -30);
  leg(a, "#f5a574");
  line("#ff521b", 19, -16, -45 + bob, 10, -63 + bob);
  line("#ffbd37", 4, -12, -52 + bob, 5, -64 + bob);
  line("#f5a574", 7, 10, -61 + bob, 20, -46, 32, -38);
  line("#ff521b", 11, 9, -62 + bob, 15, -54 + bob);
  dot(20, -72 + bob, 9, "#ef9967");
  line(ink, 4, 22, -74 + bob, 30, -74 + bob);
  c.beginPath();
  c.ellipse(18, -77 + bob, 13, 7, 0.15, 0, tau);
  c.fillStyle = "#f8fbeb";
  c.fill();
  line(ink, 2, 13, -80 + bob, 18, -77 + bob);
  dot(35, -35, 3, "white");
  c.globalAlpha = (1 - light) * 0.45;
  poly("#fff6b6", 35, -35, 124, -28, 120, 17);
  c.restore();
}

export function MountainRide() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [paused, setPaused] = useState(false);
  const state = useRef({ time: 0.39, travel: 0, boost: 0 });
  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const reduce = () => setPaused(motion.matches);
    if (motion.matches) reduce();
    motion.addEventListener("change", reduce);
    return () => motion.removeEventListener("change", reduce);
  }, []);
  useEffect(() => {
    const el = canvas.current!,
      ctx = el.getContext("2d")!,
      s = state.current;
    let frame = 0,
      last = 0,
      visible = false;
    function paint() {
      const w = el.clientWidth,
        h = el.clientHeight;
      if (!w || !h) return;
      const ratio = Math.min(devicePixelRatio, 2);
      if (
        el.width !== Math.round(w * ratio) ||
        el.height !== Math.round(h * ratio)
      ) {
        el.width = Math.round(w * ratio);
        el.height = Math.round(h * ratio);
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw(ctx, w, h, s.time, s.travel, s.boost);
    }
    const hero = el.parentElement!;
    let hover = false,
      boostUntil = 0;
    function enter(e: PointerEvent) {
      hover = e.pointerType === "mouse";
    }
    function leave() {
      hover = false;
    }
    function tap(e: PointerEvent) {
      if (
        e.pointerType !== "mouse" &&
        !(e.target as Element).closest("a,button")
      )
        boostUntil = performance.now() + 2400;
    }
    hero.addEventListener("pointerenter", enter);
    hero.addEventListener("pointerleave", leave);
    hero.addEventListener("pointerup", tap);
    function tick(now: number) {
      if (now - last >= 32) {
        const dt = Math.min(60, now - last);
        last = now;
        s.time = (s.time + dt / 32000) % 1;
        s.boost +=
          ((hover || now < boostUntil ? 1 : 0) - s.boost) *
          (1 - Math.exp(-dt / 280));
        s.travel += dt * 0.14 * (1 + s.boost * 1.35);
        paint();
      }
      frame = requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(frame);
      if (visible && !paused && !document.hidden)
        frame = requestAnimationFrame(tick);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(el);
    const resize = new ResizeObserver(paint);
    resize.observe(el);
    document.addEventListener("visibilitychange", sync);
    paint();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      resize.disconnect();
      hero.removeEventListener("pointerenter", enter);
      hero.removeEventListener("pointerleave", leave);
      hero.removeEventListener("pointerup", tap);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [paused]);
  return (
    <>
      <canvas
        ref={canvas}
        className="mountain-ride"
        role="img"
        aria-label="A cyclist climbs a mountain trail as daylight fades into a starry night."
      />
      <div className="ride-controls">
        <button
          type="button"
          onClick={() => setPaused(!paused)}
          aria-label={paused ? "Play mountain ride" : "Pause mountain ride"}
        >
          {paused ? "▶" : "Ⅱ"}
        </button>
      </div>
    </>
  );
}
