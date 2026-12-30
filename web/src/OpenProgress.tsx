// 开通进度的几样零件 (2026-12-30)，兑换页 (Redeem.tsx) 和订单页 (GptOrderActions.tsx) 共用：三步横条、会滚动的秒数、轮换的一句话。
import { useEffect, useState } from "react";
import { tf, tz } from "./i18n";

/** Where the order is: a tube through three stops; light runs through the part being worked on. ask = the customer has to do something. */
export function OpenSteps({ at, ask = false, idle = false }: { at: 0 | 1 | 3; ask?: boolean; idle?: boolean }) {
  return (
    <ol className="op-steps" aria-label={tz("开通进度")} data-still={ask || idle || undefined}>
      {[tz("提交申请"), tz("开通会员"), tz("完成")].map((label, i) => (
        <li key={label} aria-current={i === at ? "step" : undefined} data-at={i < at ? "done" : i === at ? "now" : undefined}>
          <i aria-hidden>{i < at ? <svg viewBox="0 0 12 12"><path d="M2.5 6.4 5 8.8 9.6 3.6" pathLength={1} /></svg> : <b>{i + 1}</b>}</i>
          <span>{label}{i < at ? <span className="sr-only">{tz("（已完成）")}</span> : null}</span>
        </li>
      ))}
    </ol>
  );
}

function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000)), m = Math.floor(s / 60);
  if (s < 60) return tf("{0} 秒", s);
  return m < 60 ? tf("{0} 分 {1} 秒", m, s % 60) : tf("{0} 小时 {1} 分", Math.floor(m / 60), m % 60);
}
/** The time waited; a digit that changes rolls in from below. */
export function Waited({ ms }: { ms: number }) {
  const text = clock(ms);
  return <b className="op-time">{[...text].map((c, i) => (/\d/.test(c) ? <span key={`${text.length - i}${c}`}>{c}</span> : c))}</b>;
}

/** One line at a time, so the wait has something to read and the page stays short. */
export function WaitLines({ lines }: { lines: string[] }) {
  const [n, setN] = useState(0);
  useEffect(() => { const t = window.setInterval(() => setN((x) => x + 1), 5000); return () => window.clearInterval(t); }, []);
  return <p className="op-lines">{lines.map((l, i) => <span key={l} data-on={i === n % lines.length || undefined}>{l}</span>)}</p>;
}
