// 液态玻璃 (2026-12-29): the bend at the rim of a floating glass bar. Only Chromium runs an SVG filter inside backdrop-filter; there the
// bar gets a displacement map of its own size and sets --lg-refract, which .lg-pane (glass.css) puts in front of the blur. Everywhere
// else --lg-refract stays unset and the bar is the plain frosted one.
import { useCallback, useRef } from "react";

const BEZEL = 14; // px from the rim in which the picture bends
const PULL = 34; // how far, in px, the outermost pixel reaches inwards
const NS = "http://www.w3.org/2000/svg";
let seq = 0;

const chromium = (): boolean => {
  const brands = (navigator as { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands ?? [];
  return brands.some((b) => b.brand === "Chromium") && !window.matchMedia("(prefers-reduced-transparency: reduce)").matches;
};

const node = (tag: string, attrs: Record<string, string>, ...children: SVGElement[]): SVGElement => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children);
  return el;
};

/** red = sideways, green = up and down, 128 = no shift; strongest at the rim, none BEZEL px further in */
function mapOf(w: number, h: number, r: number): string {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const g = cv.getContext("2d"); if (!g) return "";
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // the nearest point of the rounded rectangle's inner skeleton gives the direction outwards
    const cx = Math.min(Math.max(x + 0.5, r), w - r), cy = Math.min(Math.max(y + 0.5, r), h - r);
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy);
    const edge = r - d; // distance to the rim along that direction
    const k = d > 0 && edge < BEZEL ? (1 - Math.max(0, edge) / BEZEL) ** 2 : 0;
    const i = (y * w + x) * 4;
    img.data[i] = 128 - (d ? dx / d : 0) * k * 127; img.data[i + 1] = 128 - (d ? dy / d : 0) * k * 127; img.data[i + 2] = 128; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return cv.toDataURL();
}

/** ref for a .lg-pane element */
export function useGlassEdge<T extends HTMLElement>(): (el: T | null) => void {
  const off = useRef<(() => void) | null>(null);
  return useCallback((el: T | null) => {
    off.current?.(); off.current = null;
    if (!el || !chromium()) return;
    const id = `lg-edge-${++seq}`;
    const svg = document.createElementNS(NS, "svg"); svg.setAttribute("aria-hidden", "true"); svg.style.cssText = "position:absolute;width:0;height:0;pointer-events:none";
    document.body.appendChild(svg);
    let size = "";
    const draw = () => {
      const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight); if (!w || !h || size === `${w}x${h}`) return; size = `${w}x${h}`;
      const map = mapOf(w, h, Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, h / 2, w / 2)); if (!map) return;
      const box = { x: "0", y: "0", width: String(w), height: String(h) };
      svg.replaceChildren(node("filter", { id, ...box, filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" },
        node("feImage", { ...box, href: map, result: "m" }),
        node("feDisplacementMap", { in: "SourceGraphic", in2: "m", scale: String(PULL * 2), xChannelSelector: "R", yChannelSelector: "G" })));
      el.style.setProperty("--lg-refract", `url(#${id})`);
    };
    const ro = new ResizeObserver(draw); ro.observe(el); draw();
    off.current = () => { ro.disconnect(); svg.remove(); el.style.removeProperty("--lg-refract"); };
  }, []);
}
