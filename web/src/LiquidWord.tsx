// 等待动画 (2026-12-30)：会员的名字（PLUS、PRO…）是一组空心字母，办理时珊瑚色的液体一滴滴落进去、慢慢涨起来，办好时灌满。
// 暖彩样式里字母是描边的，顶上还有一个小票人：办理时在字母上一个个蹦，落脚时水面会晃；排队时打瞌睡；要顾客动手时招手；办好了原地庆祝。
// 店主要「让别人等待期间不要干看」，所以它能玩：鼠标划过会起浪，点一下会冒泡。
// 水位跟着步骤和时间走，不是卡台给的进度（卡台不给）：所以不写百分比，没办好之前也永远不满。
// 液体用 canvas 画（几十个水面点 + 气泡 + 水滴），玻璃管和高光是 SVG；系统设了「减少动态效果」就只画一张静止的。
import { useEffect, useId, useRef, useState } from "react";
import { STROKE, lettersOf, widthOf } from "./GlassCard";
import { TicketPal, type PalPose } from "./TicketPal";

const H = 360, TOP = 120, SIDE = 40; // the canvas is a little larger than the word: room for drops above it
const WALL = 9; // thickness of the wall
/** upright tubes a drop can fall into, by letter (x inside the letter) */
const SHAFTS: Record<string, number[]> = { P: [0], L: [0], U: [0, 212], T: [105], R: [0], E: [0], M: [0, 260] };

/** where somebody can stand on a letter (x inside the letter) */
const PERCH: Record<string, number[]> = { P: [44], L: [0], U: [0, 212], S: [92], T: [105], G: [132], R: [44], O: [132], E: [80], A: [118], M: [0, 260] };

export type Mood = "calm" | "busy" | "full";
type Dot = { x: number; y: number; vx: number; vy: number; r: number };

/** 0…1: how full the letters stand while an order is at work. Never 1 before it is done. */
export function levelOf(stage: string, elapsedMs: number, typicalMin: number): number {
  const eased = 1 - Math.exp(-Math.max(0, elapsedMs) / (typicalMin * 15_000));
  if (stage === "processing" || stage === "captcha") return 0.36 + 0.38 * eased;
  if (stage === "submitting" || stage === "retrying") return 0.2 + 0.12 * eased;
  return 0.2;
}

/** 小票人：站在字母上。hop = 第几次落脚（换一次就跳一次）。 */
function Hopper({ x, hop, pose }: { x: number; hop: number; pose: PalPose }) {
  return (
    <div className="lq-hopper" data-pose={pose} style={{ left: `${x}%` }}>
      <TicketPal key={hop} pose={pose} />
    </div>
  );
}

export function LiquidWord({ word, level, mood, ask = false }: { word: string; level: number; mood: Mood; /** the customer has to do something */ ask?: boolean }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const canvas = useRef<HTMLCanvasElement>(null);
  const want = useRef({ level, mood }); want.current = { level, mood };
  const redraw = useRef<() => void>(() => {});
  const stomp = useRef<(x: number) => void>(() => {});
  const W = widthOf(word), letters = lettersOf(word);
  const spots = letters.flatMap((x) => (PERCH[x.c] ?? [x.w / 2]).map((p) => x.at + p));
  const [hop, setHop] = useState(0);
  // there and back again, one letter at a time
  const lap = Math.max(1, 2 * (spots.length - 1)), turn = hop % lap, spot = spots[turn < spots.length ? turn : lap - turn] ?? W / 2;
  useEffect(() => {
    if (mood !== "busy" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setInterval(() => { if (!document.hidden) setHop((n) => n + 1); }, 1500);
    return () => window.clearInterval(t);
  }, [mood, word]);
  useEffect(() => { if (!hop) return; const t = window.setTimeout(() => stomp.current(spot), 520); return () => window.clearTimeout(t); }, [hop]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = canvas.current, box = el?.parentElement, g = el?.getContext("2d");
    if (!el || !box || !g) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const css = getComputedStyle(el), ink = [css.color, css.borderTopColor, css.borderBottomColor]; // light, middle, dark (glass.css .lq canvas)
    const path = new Path2D(); for (const l of lettersOf(word)) path.addPath(new Path2D(l.d), new DOMMatrix([1, 0, 0, 1, l.at, 0]));
    const shafts = lettersOf(word).flatMap((l) => (SHAFTS[l.c] ?? []).map((x) => l.at + x));
    const N = Math.round(W / 14), h = new Float32Array(N + 1), v = new Float32Array(N + 1);
    const party = css.getPropertyValue("--lq-party").split(",").map((x) => x.trim()).filter(Boolean); // colours of the confetti; none = drops of the liquid
    let scale = 1, now = still ? want.current.level : 0, rise = 0, t = Math.random() * 20, last = 0, raf = 0, seen = true, nextDrop = 0.5, nextBubble = 0.4, fullAt = 0;
    let drops: Dot[] = [], bubbles: Dot[] = [], spray: Dot[] = [];

    const grad = g.createLinearGradient(0, 0, 0, H);
    try { grad.addColorStop(0.02, ink[0]!); grad.addColorStop(0.52, ink[1]!); grad.addColorStop(0.98, ink[2]!); } catch { grad.addColorStop(0, "#ffa552"); grad.addColorStop(1, "#d23f0c"); }

    const base = () => H - WALL - now * (H + 26);
    const wave = (x: number, back: number) => { const a = want.current.mood === "calm" ? 5 : 12; return a * Math.sin(x / 88 + t * 2.1 + back * 2.4) + a * 0.6 * Math.sin(x / 41 - t * 3.1 + back); };
    const surface = (x: number, back = 0) => { const i = Math.min(N, Math.max(0, x / W * N)), a = Math.floor(i), b = Math.min(N, a + 1); return base() + (still ? 0 : wave(x, back)) + (h[a]! + (h[b]! - h[a]!) * (i - a)) * (back ? 0.5 : 1); };
    const push = (x: number, f: number, wide = 2) => { const c = x / W * N; for (let i = 0; i <= N; i++) { const d = (i - c) / wide; v[i]! += f * Math.exp(-d * d); } };
    const body = (back: number) => { g.beginPath(); g.moveTo(-SIDE, H + 10); for (let x = -SIDE; x <= W + SIDE; x += 10) g.lineTo(x, surface(x, back)); g.lineTo(W + SIDE, H + 10); g.closePath(); };
    const dot = (d: Dot) => { g.beginPath(); g.arc(d.x, d.y, d.r, 0, 7); g.fill(); };

    const draw = () => {
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, el.width, el.height); g.setTransform(scale, 0, 0, scale, SIDE * scale, TOP * scale);
      g.globalAlpha = 0.4; g.fillStyle = grad; body(1); g.fill();
      g.globalAlpha = 1; body(0); g.fill();
      // the light under the surface, and the edge of the water
      g.globalAlpha = 0.5; g.strokeStyle = "#fff"; g.lineWidth = 5; g.beginPath(); for (let x = -SIDE; x <= W + SIDE; x += 10) g.lineTo(x, surface(x) + 3); g.stroke();
      g.fillStyle = "#fff"; g.globalAlpha = 0.42; for (const b of bubbles) dot(b);
      g.globalAlpha = 1; g.globalCompositeOperation = "destination-in"; g.lineWidth = STROKE - 2 * WALL; g.lineCap = g.lineJoin = "round"; g.strokeStyle = "#000"; g.stroke(path);
      g.globalCompositeOperation = "source-over"; g.fillStyle = ink[1]!; for (const d of drops) { g.beginPath(); g.ellipse(d.x, d.y, d.r * 0.86, d.r * 1.2, 0, 0, 7); g.fill(); } for (const [i, d] of spray.entries()) {
        if (!party.length || d.r <= 6) { g.fillStyle = ink[1]!; dot(d); continue; }
        g.save(); g.fillStyle = party[(i + Math.round(d.r * 7)) % party.length]!; g.translate(d.x, d.y); g.rotate(t * 4 + d.r * 9); g.fillRect(-d.r, -d.r * 0.55, d.r * 2, d.r * 1.1); g.restore();
      }
    };

    const step = (dt: number) => {
      const { level: to, mood: m } = want.current; t += dt;
      rise += ((to - now) * 7 - rise * 4.6) * dt; now += rise * dt; // a soft spring: it swings a little past and settles
      for (let i = 0; i <= N; i++) { const l = h[Math.max(0, i - 1)]!, r = h[Math.min(N, i + 1)]!; v[i]! += ((l + r - 2 * h[i]!) * 190 - h[i]! * 9 - v[i]! * 2.2) * dt; }
      for (let i = 0; i <= N; i++) h[i] = Math.max(-60, Math.min(60, h[i]! + v[i]! * dt));
      nextDrop -= dt; nextBubble -= dt;
      if (m === "busy" && nextDrop < 0 && shafts.length) { nextDrop = 0.45 + Math.random() * 0.8; drops.push({ x: shafts[Math.floor(Math.random() * shafts.length)]!, y: -TOP + 12, vx: 0, vy: 40, r: 13 + Math.random() * 6 }); }
      if (m !== "calm" && nextBubble < 0 && now > 0.15 && bubbles.length < 40) { nextBubble = 0.1 + Math.random() * 0.25; bubbles.push({ x: Math.random() * W, y: H, vx: 0, vy: -46 - Math.random() * 50, r: 4 + Math.random() * 8 }); }
      drops = drops.filter((d) => { d.vy += 900 * dt; d.y += d.vy * dt; if (d.y < surface(d.x) && d.y < H - WALL) return true; push(d.x, 190, 1.6); for (let i = 0; i < 3; i++) spray.push({ x: d.x, y: surface(d.x) - 4, vx: (Math.random() - 0.5) * 120, vy: -150 - Math.random() * 90, r: 3 + Math.random() * 2.5 }); return false; });
      bubbles = bubbles.filter((b) => { b.y += b.vy * dt; b.x += Math.sin(t * 5 + b.r * 9) * 14 * dt; if (b.y - b.r > surface(b.x) && b.y > 0) return true; push(b.x, -b.r * 3, 1); return false; });
      spray = spray.filter((d) => { d.vy += 760 * dt; d.x += d.vx * dt; d.y += d.vy * dt; return d.vy < 0 || (d.r > 6 ? d.y < H + TOP : d.y < surface(d.x)); });
      if (m === "full" && !fullAt && now > 0.97) { // done: the word is full and brims over once
        fullAt = t; for (let i = 0; i < (party.length ? 64 : 34); i++) { const l = letters[i % letters.length]!; spray.push({ x: l.at + Math.random() * l.w, y: -6, vx: (Math.random() - 0.5) * 420, vy: -230 - Math.random() * (party.length ? 330 : 210), r: 6.1 + Math.random() * 8 }); }
      }
      if (m !== "full") fullAt = 0;
    };

    const frame = (ms: number) => {
      raf = 0; const dt = Math.min(0.033, last ? (ms - last) / 1000 : 0.016); last = ms;
      step(dt); draw();
      if (seen && !(fullAt && t > fullAt + 5 && !spray.length)) raf = requestAnimationFrame(frame); else last = 0; // full and quiet: stop
    };
    const go = () => { if (still) { now = want.current.level; draw(); } else if (!raf && seen) raf = requestAnimationFrame(frame); };
    redraw.current = go;
    stomp.current = (x) => { if (still) return; push(x, 260, 2.2); go(); };
    const size = () => { const w = box.clientWidth; if (!w) return; scale = w / W * Math.min(2, window.devicePixelRatio || 1); el.width = Math.round((W + 2 * SIDE) * scale); el.height = Math.round((H + TOP + SIDE) * scale); draw(); };
    const at = (e: PointerEvent) => { const r = box.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; };
    const move = (e: PointerEvent) => { const p = at(e); push(p.x, Math.max(-60, Math.min(60, e.movementY * 5 + Math.abs(e.movementX) * 3)), 2.2); go(); };
    const tap = (e: PointerEvent) => {
      const p = at(e); push(p.x, 420, 2.4); fullAt = fullAt ? t : 0;
      for (let i = 0; i < 12; i++) bubbles.push({ x: p.x + (Math.random() - 0.5) * 90, y: Math.max(p.y, surface(p.x) + 30) + Math.random() * 50, vx: 0, vy: -70 - Math.random() * 90, r: 4 + Math.random() * 8 });
      for (let i = 0; i < 7; i++) spray.push({ x: p.x, y: Math.min(surface(p.x), H) - 6, vx: (Math.random() - 0.5) * 260, vy: -230 - Math.random() * 170, r: 4 + Math.random() * 2 });
      go();
    };
    const ro = new ResizeObserver(size); ro.observe(box); size();
    const io = new IntersectionObserver(([e]) => { seen = !!e?.isIntersecting; if (seen) go(); }); io.observe(box);
    if (!still) { box.addEventListener("pointermove", move, { passive: true }); box.addEventListener("pointerdown", tap, { passive: true }); }
    go();
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); box.removeEventListener("pointermove", move); box.removeEventListener("pointerdown", tap); };
  }, [word]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { redraw.current(); }, [level, mood]);

  const paths = (d: "d" | "s") => letters.map((l) => <path key={l.key} d={l[d]} transform={l.move} />);
  return (
    <div className="lq" aria-hidden data-mood={mood} style={{ aspectRatio: `${W} / ${H}` }}>
      <svg viewBox={`0 0 ${W} ${H}`} focusable="false"><g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <g className="lq-drop" strokeWidth={STROKE} transform="translate(0 13)">{paths("d")}</g>
        <g className="lq-wall" strokeWidth={STROKE}>{paths("d")}</g><g className="lq-void" strokeWidth={STROKE - 2 * WALL}>{paths("d")}</g>
      </g></svg>
      <canvas ref={canvas} style={{ left: `${-SIDE / W * 100}%`, top: `${-TOP / H * 100}%`, width: `${(W + 2 * SIDE) / W * 100}%`, height: `${(H + TOP + SIDE) / H * 100}%` }} />
      <svg viewBox={`0 0 ${W} ${H}`} focusable="false">
        <defs><filter id={`${id}b`} x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation="9" /></filter><filter id={`${id}f`} x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation="2.5" /></filter></defs>
        <g fill="none" stroke="#fff" strokeLinecap="round" strokeLinejoin="round">
          <g className="lq-soft" filter={`url(#${id}b)`} strokeWidth="20" opacity=".34" transform="translate(-10 -14)">{paths("d")}</g>
          <g className="lq-soft" filter={`url(#${id}f)`} strokeWidth="8" opacity=".9" transform="translate(-6 -27)">{paths("s")}</g>
          <g className="lq-shine" strokeWidth="9" transform="translate(-5 -21)">{paths("s")}</g>
        </g>
      </svg>
      <Hopper x={spot / W * 100} hop={hop} pose={mood === "full" ? "party" : ask ? "wave" : mood === "calm" ? "nap" : "hop"} />
    </div>
  );
}
