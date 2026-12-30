// 顾客查订单页上 GPT 自动代充订单的三种提示（2026-10-28，docs/plans/orbitcard）：
// - queued：排队中（2026-12-26 起由 GptProgress 显示，这里不再单独提示）；
// - captcha：订单页打开时向服务端现查链接，只放在内存里（不进浏览器存储、不打日志），点「完成人机验证」时
//   window.open(url, "_blank", "noopener,noreferrer") 打开（保留 # 后的票据）；不自动弹窗；过期或换了新一轮就重新查；
// - session：session 失效，重新粘贴（服务端用新的身份重新提交，不用重新付款）。
import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { tf, tz } from "./i18n";

const gptApi = api as unknown as {
  customerGptCaptcha: (args: { orderId: string; email: string; lookupPassword: string }) => Promise<{ ok: boolean; reason: string; url: string; captchaId: string; expiresAt: string }>;
  customerGptResubmitSession: (args: { orderId: string; email: string; lookupPassword: string; sessionJson: string }) => Promise<{ ok: boolean; reason: string }>;
};
const plain = (reason: string) => { const i = reason.indexOf(": "); return i > 0 ? reason.slice(i + 2) : reason || tz("请稍后再试"); };

export function GptOrderActions({ order, email, lookupPassword, onChanged }: { order: { id: string; gptAction?: string }; email: string; lookupPassword: string; onChanged: () => void }) {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [session, setSession] = useState("");
  const action = order.gptAction ?? "";
  // the link lives only in this ref (memory) for as long as the page is open
  const link = useRef<{ url: string; id: string; expiresAt: string } | null>(null);
  const fetchLink = async (again: boolean) => {
    setBusy(true);
    try {
      const r = await gptApi.customerGptCaptcha({ orderId: order.id, email, lookupPassword });
      if (r.ok && r.url.startsWith("https://")) {
        const isNew = link.current?.id !== r.captchaId;
        link.current = { url: r.url, id: r.captchaId, expiresAt: r.expiresAt };
        setMsg(again ? (isNew ? tz("验证入口已更新，请再点一次「完成人机验证」。") : tz("请再点一次「完成人机验证」。")) : "");
      } else { link.current = null; setMsg(plain(r.reason)); }
    } catch { setMsg(tz("网络错误，请稍后再试")); }
    finally { setBusy(false); }
  };
  useEffect(() => { if (action === "captcha") void fetchLink(false); }, [action, order.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!action) return null;

  // 2026-12-26: the queue is shown in GptProgress (no reason given: a pause or the shop's balance is not the customer's business)
  if (action === "queued") return null;
  if (action === "captcha") {
    const open = () => {
      const l = link.current;
      if (l && Date.parse(l.expiresAt || "") > Date.now() + 5000) {
        window.open(l.url, "_blank", "noopener,noreferrer");
        setMsg(tz("验证页面已打开。完成后我们会继续办理，这里不用刷新。"));
      } else { void fetchLink(true); }
    };
    return (
      <div className="mt-2 rounded-[18px] p-4" style={{ background: "var(--xp-tint-gold-bg)", color: "var(--xp-tint-gold-text)" }}>
        <p className="text-[12.5px] font-semibold leading-relaxed">{tz("办理需要一次人机验证，请点下面的按钮完成。不要重新下单。")}</p>
        <button type="button" disabled={busy} onClick={open} className="jelly-press mt-2 w-full rounded-full border-2 border-black bg-black py-2.5 text-[13px] font-black text-white disabled:opacity-50" data-ic="shield">{busy ? tz("正在准备验证入口…") : tz("完成人机验证")}</button>
        {msg ? <p role="status" className="mt-2 text-[12px] font-bold">{msg}</p> : null}
      </div>
    );
  }
  if (action === "session") {
    const submit = async () => {
      if (!session.trim()) { setMsg(tz("请先粘贴 session")); return; }
      setBusy(true); setMsg("");
      try {
        const r = await gptApi.customerGptResubmitSession({ orderId: order.id, email, lookupPassword, sessionJson: session.trim() });
        if (r.ok) { setSession(""); setMsg(tz("已重新提交，我们会继续办理。")); onChanged(); }
        else setMsg(plain(r.reason));
      } catch { setMsg(tz("网络错误，请稍后再试")); }
      finally { setBusy(false); }
    };
    return (
      <div className="mt-2 rounded-[18px] p-4" style={{ background: "var(--xp-tint-red-bg)", color: "var(--xp-danger-text)" }}>
        <p className="text-[12.5px] font-semibold leading-relaxed">{tz("你的 ChatGPT session 已经失效。请重新登录 chatgpt.com，打开 chatgpt.com/api/auth/session，把页面上的全部内容复制粘贴到下面。不用重新付款。")}</p>
        <textarea aria-label={tz("重新粘贴 session")} value={session} onChange={(e) => setSession(e.target.value)} rows={4} className="mt-2 w-full rounded-[12px] border-2 border-[#dde4ef] bg-white p-2 text-[12px]" placeholder="{&quot;accessToken&quot;: …}" />
        <button type="button" disabled={busy} onClick={() => void submit()} className="jelly-press mt-2 w-full rounded-full border-2 border-black bg-black py-2.5 text-[13px] font-black text-white disabled:opacity-50" data-ic="refresh">{busy ? tz("提交中…") : tz("重新贴 session")}</button>
        {msg ? <p role="status" className="mt-2 text-[12px] font-bold">{msg}</p> : null}
      </div>
    );
  }
  return null;
}

// 顾客查订单页的 GPT 代充进度（2026-12-26）：以前从付款到开通只显示「履约处理中」，顾客只能干等。
// 这里按服务端的 gptStage（gpt_auto.ts customerStage）分三步显示：提交 → 开通 → 完成，带已等时长和通常用时。
// 排队的原因（暂停、余额、熔断）不告诉顾客。上游不给百分比，所以不做假进度条。
export const GPT_ACTIVE_STAGES = ["submitting", "queued", "retrying", "processing", "captcha", "session"];
const TYPICAL_MIN = 5;
const stepOf: Record<string, number> = { submitting: 0, queued: 0, retrying: 0, session: 0, processing: 1, captcha: 1 };

function waited(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 60) return tf("{0} 秒", s);
  const m = Math.floor(s / 60);
  if (m < 60) return tf("{0} 分 {1} 秒", m, s % 60);
  return tf("{0} 小时 {1} 分", Math.floor(m / 60), m % 60);
}

export function GptProgress({ order }: { order: { id: string; status: string; gptStage?: string; paidAt?: number | null; fulfillmentStartedAt?: number | null } }) {
  const stage = order.gptStage ?? "";
  const active = GPT_ACTIVE_STAGES.includes(stage);
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [active]);
  // only while paid and not yet delivered (a delivered order shows its result, a refunded one its refund)
  if (order.status !== "已支付" || !stage) return null;

  if (stage === "manual" || stage === "cancelled") {
    const [title, body] = stage === "manual"
      ? [tz("已转人工办理"), tz("自动开通这次没有完成，已经通知店主处理。不用重新付款，也不用重新下单，办好后会显示在这里。")]
      : [tz("这一单已停止办理"), tz("店主会为你办理退款。不用重新下单。")];
    return (
      <div role="status" className="mt-2 rounded-[18px] p-4" style={{ background: "var(--xp-tint-gold-bg)", color: "var(--xp-tint-gold-text)" }}>
        <p className="text-[13px] font-black">{title}</p>
        <p className="mt-1 text-[12.5px] font-semibold leading-relaxed">{body}</p>
      </div>
    );
  }
  if (!active) return null;

  const start = order.paidAt ?? order.fulfillmentStartedAt ?? null;
  const elapsed = start ? nowMs - start : 0;
  const slow = elapsed > 2 * TYPICAL_MIN * 60_000;
  const current = stepOf[stage] ?? 0;
  const head: Record<string, string> = {
    submitting: tz("正在提交开通申请"),
    queued: tz("正在排队，轮到后会自动办理"),
    retrying: tz("第一次没成功，正在自动换一种方式重试"),
    session: tz("需要你重新提交 session"),
    processing: tz("正在为你的 ChatGPT 账号开通会员"),
    captcha: tz("需要你完成一次人机验证"),
  };
  const waitingForYou = stage === "captcha" || stage === "session";
  const steps = [tz("提交申请"), tz("开通会员"), tz("完成")];
  return (
    <div role="status" aria-live="polite" className="xp-progress mt-2 rounded-[18px] p-4" style={{ background: "var(--xp-inset)", color: "var(--xp-text)" }}>
      <p className="flex items-center gap-2 text-[13px] font-black">
        {waitingForYou ? null : (
          <span aria-hidden className="relative flex h-2.5 w-2.5 flex-none">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ background: "var(--xp-accent-active)" }} />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full" style={{ background: "var(--xp-accent-active)" }} />
          </span>
        )}
        <span>{head[stage]}</span>
      </p>
      <ol className="mt-3 grid grid-cols-3 gap-1.5" aria-label={tz("开通进度")}>
        {steps.map((label, i) => {
          const state = i < current ? "done" : i === current ? "current" : "pending";
          return (
            <li key={label} aria-current={state === "current" ? "step" : undefined} className="border-t-[3px] pt-2 text-[12px] font-bold" style={{ borderColor: state === "pending" ? "var(--xp-border-strong)" : "var(--xp-accent-active)", color: state === "pending" ? "var(--xp-dim)" : "var(--xp-text)" }}>
              {label}{state === "done" ? <span className="sr-only">{tz("（已完成）")}</span> : null}
            </li>
          );
        })}
      </ol>
      {start ? (
        <p className="mt-3 text-[12px] font-semibold tabular-nums" style={{ color: "var(--xp-dim)" }}>
          {tf("付款后已等 {0}", waited(elapsed))}{" · "}{slow ? tz("比平时慢一些，系统还在处理") : tf("通常 {0} 分钟内完成", TYPICAL_MIN)}
        </p>
      ) : null}
      {waitingForYou ? null : <p className="mt-1 text-[12px] font-semibold leading-relaxed" style={{ color: "var(--xp-dim)" }}>{tz("这个页面会自动刷新，不用重新下单，也不用一直守着。")}</p>}
    </div>
  );
}
