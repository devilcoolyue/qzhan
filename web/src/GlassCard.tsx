// 液态玻璃 (2026-12-29): the redeem page's membership card. A pane of glass over the big orange letters "GPT" (what every code starts
// with); the code is typed on the card, and later the account and the state are written on it. The bend at the rim is the same letters
// drawn again inside the card, a little larger: that works in every browser, which backdrop-filter with an SVG filter does not.
import { useEffect, useRef, type ReactNode } from "react";

const G = "M 285 100 A 132 132 0 1 0 312 180 H 214";
const P = "M 470 312 V 48 H 560 A 84 84 0 0 1 560 216 H 470";
const T = "M 782 48 H 992 M 887 48 V 312";
/** where the light from above catches them */
const SHINE = ["M 252 70 A 132 132 0 0 0 78 104", "M 486 48 H 560 A 84 84 0 0 1 612 66", "M 786 48 H 972"];

/** The letters, drawn as one thick rounded line each, so they look the same on every system. */
function Word() {
  const paths = [G, P, T];
  return (
    <svg className="rc-word" viewBox="0 0 1040 360" aria-hidden focusable="false">
      <defs>
        <linearGradient id="rc-w" x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox">
          <stop offset="0" style={{ stopColor: "var(--rc-w1)" }} /><stop offset=".52" style={{ stopColor: "var(--rc-w2)" }} /><stop offset="1" style={{ stopColor: "var(--rc-w3)" }} />
        </linearGradient>
        <filter id="rc-soft" x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation="13" /></filter>
        <filter id="rc-fine" x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation="3" /></filter>
      </defs>
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        {paths.map((d) => <path key={d} d={d} stroke="url(#rc-w)" strokeWidth="96" />)}
        <g filter="url(#rc-soft)" style={{ stroke: "var(--rc-w0)" }} strokeWidth="30" opacity=".8" transform="translate(-8 -14)">{paths.map((d) => <path key={d} d={d} />)}</g>
        <g filter="url(#rc-fine)" stroke="#fff" strokeWidth="7" opacity=".8" transform="translate(-6 -27)">{SHINE.map((d) => <path key={d} d={d} />)}</g>
      </g>
    </svg>
  );
}

/** size: "hero" = the first step, large in the middle; "side" = next to the form. busy: light runs over the glass. */
export function GlassCard({ size, busy = false, children }: { size: "hero" | "side"; busy?: boolean; children: ReactNode }) {
  const stage = useRef<HTMLDivElement>(null);
  // with a mouse the letters shift a little behind the glass: that is what makes it read as glass
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return;
    let raf = 0;
    const move = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const s = stage.current?.style; if (!s) return;
        s.setProperty("--mx", (e.clientX / window.innerWidth * 2 - 1).toFixed(3)); s.setProperty("--my", (e.clientY / window.innerHeight * 2 - 1).toFixed(3));
      });
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => { cancelAnimationFrame(raf); window.removeEventListener("pointermove", move); };
  }, []);
  return (
    <div ref={stage} className="rc-stage" data-size={size}>
      <Word />
      <div className="rc-card" data-busy={busy || undefined}>
        <div className="rc-lens" aria-hidden><Word /></div>
        <div className="rc-frost" aria-hidden><Word /></div>
        <div className="rc-tint" aria-hidden />
        <div className="rc-face">{children}</div>
      </div>
    </div>
  );
}
