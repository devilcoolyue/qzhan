// 暖彩会员卡样式的几样零件：店铺标志、粉彩色调、3D 会员卡、滚动数字、开场动画、深浅色开关。
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { siteName } from "./brand";
import { tz } from "./i18n";

export type HmvTone = "mint" | "lilac" | "peach" | "sky" | "leaf" | "butter" | "slate" | "coral";

const TONE_MATCHERS: [RegExp, HmvTone][] = [
  [/chatgpt|openai|\bgpt\b|spotify/i, "mint"],
  [/gemini|google|midjourney|discord/i, "lilac"],
  [/claude|anthropic|muse|suno|gmail/i, "peach"],
  [/\bx\b|twitter|telegram|outlook|codex|sms|github|cursor/i, "sky"],
  [/duolingo|green|leaf/i, "leaf"],
  [/netflix|youtube|disney|vip|pro|plus/i, "coral"],
  [/apple|notion|grok/i, "slate"],
];

const TONE_CYCLE: HmvTone[] = ["mint", "lilac", "peach", "sky", "leaf", "butter", "coral", "slate"];

/** The same product always gets the same pastel. */
export function toneForName(name: string, index = 0): HmvTone {
  const matched = TONE_MATCHERS.find(([re]) => re.test(name));
  if (matched) return matched[1];
  let hash = 7;
  for (const ch of name.trim()) hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return TONE_CYCLE[(hash + index) % TONE_CYCLE.length]!;
}

/** The shop's own mark: a coral voucher with a bite out of each side and a small star, the shop's first letter on it. */
export function HmvBrandMark({ className = "", name }: { className?: string; name?: string }) {
  const letter = ([...(name ?? siteName()).trim()][0] ?? "Q").toUpperCase();
  const ticket = "M11 7H37a5 5 0 0 1 5 5v6.2a5.6 5.6 0 0 0 0 11V35a5 5 0 0 1-5 5H11a5 5 0 0 1-5-5v-5.8a5.6 5.6 0 0 0 0-11V12a5 5 0 0 1 5-5Z";
  return (
    <svg className={`hmv-brand-mark ${className}`} viewBox="0 0 48 48" aria-hidden="true">
      <g transform="rotate(-6 24 24)" stroke="var(--hmv-edge, #201c30)" strokeWidth="2.6" strokeLinejoin="round">
        <path d={ticket} transform="translate(0 3.4)" fill="var(--hmv-edge-shadow, #201c30)" stroke="var(--hmv-edge-shadow, #201c30)" />
        <path d={ticket} fill="var(--hmv-coral, #ff5b3d)" />
        <text x="23.4" y="31.4" textAnchor="middle" fill="#fff" stroke="none" fontSize="21" fontWeight="900" fontFamily="var(--hmv-font-round)">{letter}</text>
      </g>
      <path className="hmv-mark-star" d="M39 1.5l2 4.6 4.6 2-4.6 2-2 4.6-2-4.6-4.6-2 4.6-2Z" fill="var(--hmv-sun, #ffc93e)" stroke="var(--hmv-edge, #201c30)" strokeWidth="1.9" strokeLinejoin="round" />
    </svg>
  );
}

/** Crisp brand SVG glyph when no custom logo image is uploaded, falling back to stylized initials. */
export function HmvProductGlyph({ name, logo }: { name: string; logo?: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [logo]);
  if (logo && !failed) {
    return <img src={logo} alt="" className="hmv-logo-img" onError={() => setFailed(true)} />;
  }
  const lower = name.toLowerCase();
  if (/chatgpt|openai|\bgpt\b/.test(lower)) {
    return (
      <svg className="hmv-logo-svg" viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" aria-hidden="true">
        <path d="M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z" />
      </svg>
    );
  }
  if (/claude|anthropic/.test(lower)) {
    return (
      <svg className="hmv-logo-svg" viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" aria-hidden="true">
        <path d="M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z" />
      </svg>
    );
  }
  if (/gemini|google/.test(lower)) {
    return (
      <svg className="hmv-logo-svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 1.5c.6 5.2 4.3 8.9 9.5 9.5-5.2.6-8.9 4.3-9.5 9.5-.6-5.2-4.3-8.9-9.5-9.5 5.2-.6 8.9-4.3 9.5-9.5Z" />
      </svg>
    );
  }
  if (/codex/.test(lower)) {
    return (
      <svg className="hmv-logo-svg" viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" aria-hidden="true">
        <path clipRule="evenodd" d="M8.086.457a6.105 6.105 0 013.046-.415c1.333.153 2.521.72 3.564 1.7a.117.117 0 00.107.029c1.408-.346 2.762-.224 4.061.366l.063.03.154.076c1.357.703 2.33 1.77 2.918 3.198.278.679.418 1.388.421 2.126a5.655 5.655 0 01-.18 1.631.167.167 0 00.04.155 5.982 5.982 0 011.578 2.891c.385 1.901-.01 3.615-1.183 5.14l-.182.22a6.063 6.063 0 01-2.934 1.851.162.162 0 00-.108.102c-.255.736-.511 1.364-.987 1.992-1.199 1.582-2.962 2.462-4.948 2.451-1.583-.008-2.986-.587-4.21-1.736a.145.145 0 00-.14-.032c-.518.167-1.04.191-1.604.185a5.924 5.924 0 01-2.595-.622 6.058 6.058 0 01-2.146-1.781c-.203-.269-.404-.522-.551-.821a7.74 7.74 0 01-.495-1.283 6.11 6.11 0 01-.017-3.064.166.166 0 00.008-.074.115.115 0 00-.037-.064 5.958 5.958 0 01-1.38-2.202 5.196 5.196 0 01-.333-1.589 6.915 6.915 0 01.188-2.132c.45-1.484 1.309-2.648 2.577-3.493.282-.188.55-.334.802-.438.286-.12.573-.22.861-.304a.129.129 0 00.087-.087A6.016 6.016 0 015.635 2.31C6.315 1.464 7.132.846 8.086.457zm-.804 7.85a.848.848 0 00-1.473.842l1.694 2.965-1.688 2.848a.849.849 0 001.46.864l1.94-3.272a.849.849 0 00.007-.854l-1.94-3.393zm5.446 6.24a.849.849 0 000 1.695h4.848a.849.849 0 000-1.696h-4.848z" />
      </svg>
    );
  }
  if (/\bx\b|twitter/.test(lower)) {
    return (
      <svg className="hmv-logo-svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    );
  }
  const letters = (() => {
    const acronym = name.match(/[A-Z]{2,3}(?![a-z])/)?.[0];
    if (acronym) return acronym;
    const word = name.match(/[A-Za-z][A-Za-z0-9]*/)?.[0];
    if (word) return word.slice(0, 2).toUpperCase();
    return [...name.trim()][0] ?? "V";
  })();
  return <span className="hmv-logo-glyph" aria-hidden="true">{letters}</span>;
}

/**
 * A membership card that tilts in 3D under the mouse.
 * Tracks cursor for perspective tilt, parallax logo/watermark shift, moving specular glint,
 * and press-origin radial ripple.
 */
export function VipCard({
  name,
  reference,
  subtitle,
  priceText,
  statusText,
  soldOut,
  lowStock,
  logo,
  cover,
  shopLabel,
  tone,
  actionHint,
  compact,
  onClick,
  glintKey,
  className = "",
  badge,
  children,
}: {
  name: string;
  reference?: string;
  subtitle?: string;
  priceText?: string;
  statusText?: string;
  soldOut?: boolean;
  lowStock?: boolean;
  logo?: string;
  cover?: string;
  shopLabel: string;
  tone?: HmvTone;
  actionHint?: string;
  compact?: boolean;
  onClick?: () => void;
  glintKey?: string | number;
  className?: string;
  badge?: ReactNode;
  children?: ReactNode;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const t = tone ?? toneForName(name);

  const onPointerMove = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    const el = cardRef.current;
    if (!el || e.pointerType !== "mouse") return;
    const rect = el.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const y = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    el.style.setProperty("--tilt-x", x.toFixed(3));
    el.style.setProperty("--tilt-y", y.toFixed(3));
  }, []);

  const onPointerLeave = useCallback(() => {
    const el = cardRef.current;
    if (!el) return;
    el.style.setProperty("--tilt-x", "0");
    el.style.setProperty("--tilt-y", "0");
  }, []);

  const onPointerDown = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * 100;
    const py = ((e.clientY - rect.top) / rect.height) * 100;
    el.style.setProperty("--press-x", `${px.toFixed(1)}%`);
    el.style.setProperty("--press-y", `${py.toFixed(1)}%`);
  }, []);

  const cardInner = (
    <div
      ref={cardRef}
      className={`hmv-vip-card hmv-tone-${t}${soldOut ? " is-off" : ""}${compact ? " is-compact" : ""} ${className}`}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onPointerDown={onPointerDown}
    >
      {cover ? (
        <span className="hmv-vip-cover" aria-hidden="true">
          <img src={cover} alt="" loading="lazy" />
        </span>
      ) : null}
      <span className="hmv-vip-watermark" aria-hidden="true">
        <HmvProductGlyph name={name} logo={logo} />
      </span>
      <span className="hmv-vip-top">
        <span className="hmv-vip-logo" aria-hidden="true">
          <HmvProductGlyph name={name} logo={logo} />
        </span>
        <span className="hmv-vip-name" data-tier={reference ? "" : undefined}>
          <b>{name}</b>
          {reference ? <small className="hmv-tier-reference">{reference}</small> : null}
          {subtitle ? <span>{subtitle}</span> : null}
        </span>
        {priceText ? (
          <span className={`hmv-vip-price${soldOut ? " is-status" : ""}`}>
            {priceText}
          </span>
        ) : null}
      </span>
      {badge}
      {statusText ? (
        <span className={`hmv-vip-stock${soldOut ? " is-out" : lowStock ? " is-low" : ""}`}>
          <i aria-hidden="true" />
          {statusText}
          {actionHint && !soldOut ? <span className="hmv-vip-stock-action"> · {actionHint}</span> : null}
        </span>
      ) : null}
      <span className="hmv-vip-foot" aria-hidden="true">
        <span>{shopLabel.toUpperCase()}</span>
        <HmvBrandMark name={shopLabel} />
      </span>
      {glintKey !== undefined ? <span key={glintKey} className="hmv-card-glint" aria-hidden="true" /> : null}
      {children}
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="hmv-wallet-link"
        aria-label={`${name}${priceText ? `，${priceText}` : ""}`}
      >
        {cardInner}
      </button>
    );
  }
  return <div className="hmv-wallet-link is-static">{cardInner}</div>;
}

/** Digits that roll to their number like an odometer. */
export function RollingNumber({
  value,
  delayMs = 260,
  pad,
  noCommas,
}: {
  value: number;
  delayMs?: number;
  pad?: number;
  noCommas?: boolean;
}) {
  const n = Math.max(0, Math.round(value));
  const formatted = pad
    ? String(n).padStart(pad, "0")
    : noCommas
      ? String(n)
      : n.toLocaleString("en-US");
  const chars = [...formatted];
  const len = chars.length;
  return (
    <span className="hmv-roll" style={{ "--m2-delay": `${delayMs}ms` } as CSSProperties}>
      <span className="sr-only">{formatted}</span>
      <span aria-hidden="true">
        {chars.map((ch, idx) =>
          /\d/.test(ch) ? (
            <span key={`d-${len - idx}`} className="hmv-roll-digit" style={{ "--d": Number(ch), "--i": idx } as CSSProperties}>
              <span>
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </span>
            </span>
          ) : (
            <span key={`c-${len - idx}-${ch}`}>{ch}</span>
          ),
        )}
      </span>
    </span>
  );
}

const SPLASH_ORBS: { tone: HmvTone; label: string }[] = [
  { tone: "mint", label: "AI" },
  { tone: "peach", label: "CL" },
  { tone: "lilac", label: "GM" },
  { tone: "sky", label: "XP" },
  { tone: "leaf", label: "DL" },
  { tone: "butter", label: "VP" },
  { tone: "coral", label: "PR" },
  { tone: "slate", label: "GK" },
];

/**
 * Opening splash: pastel tiles circle in, the shop's mark lands, its name follows, the page opens (once per visit).
 */
export function HelloSplash({ shopName, enabled }: { shopName: string; enabled: boolean }) {
  const [phase, setPhase] = useState<"off" | "on" | "end">("off");

  useEffect(() => {
    if (!enabled) return;
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const isAdmin = window.location.hash.startsWith("#/admin") || window.location.pathname.startsWith("/admin");
    if (isAdmin) return;
    const params = new URLSearchParams(window.location.search);
    const force = params.get("splash") === "1";
    try {
      if (!force && sessionStorage.getItem("hmv-splash")) {
        document.documentElement.setAttribute("data-home-intro", "1");
        return;
      }
      sessionStorage.setItem("hmv-splash", "1");
    } catch { /* ignore storage errors */ }

    setPhase("on");
    document.documentElement.setAttribute("data-hmv-splash", "on");

    let closed = false;
    const finish = () => {
      if (closed) return;
      closed = true;
      setPhase("end");
      document.documentElement.removeAttribute("data-hmv-splash");
      document.documentElement.setAttribute("data-hmv-splash-end", "1");
      document.documentElement.setAttribute("data-home-intro", "1");
      window.setTimeout(() => {
        document.documentElement.removeAttribute("data-hmv-splash-end");
        setPhase("off");
      }, 420);
    };

    const t1 = window.setTimeout(finish, 1520);
    const onSkip = () => finish();
    window.addEventListener("keydown", onSkip, { once: true });
    window.addEventListener("wheel", onSkip, { once: true, passive: true });
    return () => {
      window.clearTimeout(t1);
      window.removeEventListener("keydown", onSkip);
      window.removeEventListener("wheel", onSkip);
      document.documentElement.removeAttribute("data-hmv-splash");
      document.documentElement.removeAttribute("data-hmv-splash-end");
    };
  }, [enabled]);

  if (phase === "off") return null;

  // the name in two colours: at the space, or in the middle ("Q" + "站")
  const whole = shopName.trim(), at = /^\S+\s/.exec(whole)?.[0].length ?? Math.ceil([...whole].length / 2);
  const displayParts = [[...whole].slice(0, at).join(""), [...whole].slice(at).join("")].filter(Boolean);

  return (
    <div
      className={`hmv-splash${phase === "end" ? " is-ending" : ""}`}
      aria-hidden="true"
      onClick={() => {
        document.documentElement.removeAttribute("data-hmv-splash");
        document.documentElement.setAttribute("data-home-intro", "1");
        setPhase("off");
      }}
    >
      <div className="hmv-opening">
        <div className="hmv-splash-stage">
          <span className="hmv-splash-halo" />
          <div className="hmv-splash-orbit">
            {SPLASH_ORBS.map((orb, i) => (
              <span
                key={orb.label}
                className="hmv-splash-orb"
                style={{ "--a": `${i * 45}deg`, "--i": i } as CSSProperties}
              >
                <span className={`hmv-splash-tile hmv-tone-${orb.tone}`}>
                  <span className="hmv-splash-glyph">{orb.label}</span>
                </span>
              </span>
            ))}
          </div>
        </div>
        <div className="hmv-hello-lockup">
          <span className="hmv-hello-emblem">
            <HmvBrandMark name={shopName} />
          </span>
          <span className="hmv-hello-type">
            {displayParts.map((part, idx) => (
              <b key={idx} style={{ "--w": idx } as CSSProperties}>
                {part}
              </b>
            ))}
          </span>
        </div>
      </div>
    </div>
  );
}

const DARK_KEY = "hmv-dark";
const savedDark = () => { try { return localStorage.getItem(DARK_KEY) === "1"; } catch { return false; } };
/** Before the first paint (main.tsx): the shop's pages that have no switch of their own follow the choice too. */
export function applyShopDark() { document.documentElement.classList.toggle("hmv-dark", savedDark()); }

/** The shop's light / dark choice, kept on this device. */
export function useHmvDarkMode() {
  const [dark, setDark] = useState<boolean>(savedDark);

  useEffect(() => {
    document.documentElement.classList.toggle("hmv-dark", dark);
    try { localStorage.setItem(DARK_KEY, dark ? "1" : "0"); } catch { /* ignore */ }
  }, [dark]);

  const toggle = useCallback(() => {
    document.documentElement.classList.add("hmv-theme-transition");
    setDark((v) => !v);
    window.setTimeout(() => document.documentElement.classList.remove("hmv-theme-transition"), 340);
  }, []);

  return { dark, toggle, label: dark ? tz("切换到浅色模式") : tz("切换到深色模式") };
}

export function HmvDarkToggle({ dark, onToggle, label }: { dark: boolean; onToggle: () => void; label: string }) {
  return (
    <button type="button" onClick={onToggle} aria-label={label} title={label} className="hmv-theme-btn">
      {dark ? (
        <svg key="sun" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2m-7.07-17.07 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2m-17.07 7.07 1.41-1.41M17.66 6.34l1.41-1.41" />
        </svg>
      ) : (
        <svg key="moon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401" />
        </svg>
      )}
    </button>
  );
}
