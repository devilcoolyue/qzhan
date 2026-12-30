// 小票人：一张长了手脚的黄票。店里等充值时在字母上跳（LiquidWord），后台首页和登录页也有它。
// 颜色和动作在 warm.css（店里）和 glass-admin.css（后台）。
export type PalPose = "hop" | "nap" | "wave" | "party";

export function TicketPal({ pose, className }: { pose: PalPose; className?: string }) {
  return (
    <svg className={className} data-pose={pose} viewBox="0 0 64 64" focusable="false" aria-hidden="true">
      {pose === "nap" ? <g className="lq-zzz"><path d="M47 14h7l-7 8h7" /><path d="M56 3h5l-5 6h5" /></g> : null}
      {pose === "party" ? <path className="lq-crown" d="M32 0l2.4 5.6L40 8l-5.6 2.4L32 16l-2.4-5.6L24 8l5.6-2.4Z" /> : null}
      <g className="lq-legs"><path d="M25 50v9M39 50v9" /></g>
      <path className="lq-arm" d="M12 38l-7 5" /><path className="lq-arm lq-arm-r" d="M52 38l7 5" />
      <path className="lq-body" d="M16 18H48a4 4 0 0 1 4 4v7a5 5 0 0 0 0 10v7a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4v-7a5 5 0 0 0 0-10v-7a4 4 0 0 1 4-4Z" />
      <g className="lq-face">{pose === "nap" ? <path d="M22 33q3 3 6 0M36 33q3 3 6 0" /> : <><circle cx="25" cy="32" r="2.6" /><circle cx="39" cy="32" r="2.6" /></>}<path d={pose === "nap" ? "M30 40h4" : "M27.5 38.5q4.5 5 9 0"} /></g>
      <path className="lq-cheek" d="M19.5 38h1M43.5 38h1" />
    </svg>
  );
}

/** 一页还没有内容：小票人在打盹，下面一句话 */
export function EmptyPal({ text }: { text: string }) {
  return <div className="w-empty"><TicketPal pose="nap" className="w-pal" /><p>{text}</p></div>;
}
