// 兑换卡。暖彩样式（id glass）里：字母是一张张描边贴纸，卡是一张粉彩硬卡，颜色跟着进度走（warm.css）；别的配色还是下面写的玻璃。
// 液态玻璃 (2026-12-29): the redeem page's membership card. A pane of glass over the big orange letters "GPT" (what every code starts
// with); the code is typed on the card, and later the account and the state are written on it. The bend at the rim is the same letters
// drawn again inside the card, a little larger: that works in every browser, which backdrop-filter with an SVG filter does not.
import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from "react";

/** Each letter is one thick rounded line, so the words look the same on every system and need no font.
 *  w = how far the line runs across; d = the line (48…312 from top to bottom); s = where the light from above catches it. */
const LETTERS: Record<string, { w: number; d: string; s: string }> = {
  G: { w: 264, d: "M 237 100 A 132 132 0 1 0 264 180 H 166", s: "M 204 70 A 132 132 0 0 0 30 104" },
  P: { w: 174, d: "M 0 312 V 48 H 90 A 84 84 0 0 1 90 216 H 0", s: "M 16 48 H 90 A 84 84 0 0 1 142 66" },
  T: { w: 210, d: "M 0 48 H 210 M 105 48 V 312", s: "M 4 48 H 190" },
  L: { w: 150, d: "M 0 48 V 312 H 150", s: "M -8 48 H 8" },
  U: { w: 212, d: "M 0 48 V 206 A 106 106 0 0 0 212 206 V 48", s: "M -8 48 H 8 M 204 48 H 220" },
  S: { w: 178, d: "M 172 94 C 156 64 126 48 90 48 C 42 48 8 74 8 112 C 8 154 48 168 92 178 C 138 188 178 202 178 246 C 178 288 142 312 92 312 C 50 312 18 296 0 264", s: "M 148 66 C 132 54 112 48 90 48 C 62 48 38 57 24 72" },
  R: { w: 180, d: "M 0 312 V 48 H 92 A 80 80 0 0 1 92 208 H 0 M 104 208 L 180 312", s: "M 16 48 H 92 A 80 80 0 0 1 142 66" },
  O: { w: 264, d: "M 132 48 A 132 132 0 1 1 131.9 48 Z", s: "M 225 87 A 132 132 0 0 0 39 87" },
  E: { w: 156, d: "M 156 48 H 0 V 312 H 156 M 0 180 H 136", s: "M 140 48 H 14" },
  A: { w: 236, d: "M 0 312 L 118 48 L 236 312 M 46 224 H 190", s: "M 110 48 H 126" },
  M: { w: 260, d: "M 0 312 V 48 L 130 226 L 260 48 V 312", s: "M -6 48 H 6 M 254 48 H 266" },
};
const GAP = 148;
export const STROKE = 96;
export const widthOf = (word: string) => [...word].reduce((x, c) => x + (LETTERS[c]?.w ?? 0) + GAP, STROKE - GAP);
/** width ÷ height of a drawn word */
export const wordRatio = (word: string): number => widthOf(word) / 360;

/** The word to draw for a product, from its name; "" = no word fits, show the product's own picture. */
export function wordFor(name: string, isGpt = false): string {
  for (const w of ["PLUS", "PRO", "TEAM", "GO"]) if (new RegExp(`(^|[^a-z])${w}([^a-z]|$)`, "i").test(name)) return w;
  return isGpt || /gpt/i.test(name) ? "GPT" : "";
}

/** The letters of a word, each with the place it starts at. */
export function lettersOf(text: string) {
  let x = STROKE / 2;
  return [...text].filter((c) => LETTERS[c]).map((c, i) => { const at = x; x += LETTERS[c]!.w + GAP; return { key: `${c}${i}`, c, at, move: `translate(${at} 0)`, ...LETTERS[c]! }; });
}

export function Word({ text = "GPT" }: { text?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const letters = lettersOf(text);
  return (
    <svg className="rc-word" viewBox={`0 0 ${widthOf(text)} 360`} aria-hidden focusable="false">
      <defs>
        <linearGradient id={`${id}w`} x1="0" y1="0" x2="0" y2="360" gradientUnits="userSpaceOnUse">
          <stop offset=".02" style={{ stopColor: "var(--rc-w1)" }} /><stop offset=".52" style={{ stopColor: "var(--rc-w2)" }} /><stop offset=".98" style={{ stopColor: "var(--rc-w3)" }} />
        </linearGradient>
        <filter id={`${id}s`} x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation="13" /></filter>
        <filter id={`${id}f`} x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation="3" /></filter>
      </defs>
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        {/* a letter = shadow, outline, fill, shine; shadow and outline are drawn in the sticker look only (warm.css) */}
        {letters.map((l, i) => (
          <g key={l.key} transform={l.move}><g className="rw-letter" style={{ "--i": i } as CSSProperties}>
            <path className="rw-drop" d={l.d} strokeWidth={STROKE + 20} transform="translate(0 22)" />
            <path className="rw-line" d={l.d} strokeWidth={STROKE + 20} />
            <path className="rw-fill" d={l.d} stroke={`url(#${id}w)`} strokeWidth={STROKE} />
            <path className="rw-shine" d={l.s} strokeWidth="13" transform="translate(-6 -22)" />
          </g></g>
        ))}
        <g className="rw-glass" filter={`url(#${id}s)`} style={{ stroke: "var(--rc-w0)" }} strokeWidth="30" opacity=".8" transform="translate(-8 -14)">{letters.map((l) => <path key={l.key} d={l.d} transform={l.move} />)}</g>
        <g className="rw-glass" filter={`url(#${id}f)`} stroke="#fff" strokeWidth="7" opacity=".8" transform="translate(-6 -27)">{letters.map((l) => <path key={l.key} d={l.s} transform={l.move} />)}</g>
      </g>
    </svg>
  );
}

/** size: "hero" = the first step, large in the middle; "side" = next to the form; "tile" = a product's picture (GlassHome.tsx), sized by
 *  the tile around it. busy: light runs over the card. tone: the state the card is in, for its colour. */
export function GlassCard({ size, busy = false, word = "GPT", tone, children }: { size: "hero" | "side" | "tile"; busy?: boolean; word?: string; tone?: string; children: ReactNode }) {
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
    <div ref={stage} className="rc-stage" data-size={size} style={{ "--wr": wordRatio(word).toFixed(3) } as CSSProperties}>
      <Word text={word} />
      <div className="rc-card" data-busy={busy || undefined} data-tone={tone}>
        <div className="rc-lens" aria-hidden><Word text={word} /></div>
        <div className="rc-frost" aria-hidden><Word text={word} /></div>
        <div className="rc-tint" aria-hidden />
        <div className="rc-face">{children}</div>
      </div>
    </div>
  );
}
