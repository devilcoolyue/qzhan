// 兑换页 (2026-12-29, server/src/modules/redeem.ts): #/redeem and #/redeem/<码>, and the home page when 「首页只做兑换」 is on.
// The buyer got a one-time code from a 发卡平台. One page, one thing at a time: the code → the ChatGPT session → the progress, always
// with the same code. The code stays in the address after # (the browser doesn't send that part), so a refresh or the seller's link
// opens the same place. The session is only in this page's memory until it is sent.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { siteName } from "./brand";
import { BuiltWith } from "./BuiltWith";
import { currentLang, detectLang, saveLang, setCurrentLang, tf, tz, type Lang } from "./i18n";
import { useConsentVersions } from "./Legal";

const SESSION_URL = "https://chatgpt.com/api/auth/session";
const LAST_CODE = "sa-redeem-code";
const TYPICAL_MIN = 5;
type Look = Awaited<ReturnType<typeof api.redeemLookup>>;

/** The code in the address: null = not this page, "" = the page without a code. */
export function redeemRoute(hash = window.location.hash): string | null {
  const m = /^#\/redeem(?:\/([^/?#]*))?/.exec(hash);
  if (!m) return null;
  try { return decodeURIComponent(m[1] ?? ""); } catch { return ""; }
}
export const redeemHome = (): boolean => !!document.querySelector('meta[name="redeem-home"]');

const plain = (reason: string) => { const i = reason.indexOf(": "); return tz(i > 0 ? reason.slice(i + 2) : reason || "请稍后再试"); };
const failure = (e: unknown) => (/rate_limited/.test(e instanceof Error ? e.message : "") ? tz("试得太频繁了，请过几分钟再试") : tz("网络错误，请稍后再试"));
const remember = (code: string) => { try { if (code) localStorage.setItem(LAST_CODE, code); else localStorage.removeItem(LAST_CODE); } catch { /* storage blocked */ } };
const remembered = () => { try { return localStorage.getItem(LAST_CODE) ?? ""; } catch { return ""; } };
function device(): string { try { return localStorage.getItem("sa-device-code") ?? ""; } catch { return ""; } }

/** What the pasted text is, before it is sent: the server checks it again. */
function readPaste(text: string): { ok: boolean; email: string; plan: string; problem: string } {
  const bad = (problem: string) => ({ ok: false, email: "", plan: "", problem });
  if (!text.trim()) return bad("");
  let v: unknown = null;
  try { v = JSON.parse(text.trim()); } catch { return bad(tz("内容不完整。请在 Session 页面全选、复制，再整段粘贴进来（火狐浏览器先点「原始数据」）")); }
  const o = (v && typeof v === "object" && !Array.isArray(v) ? v : {}) as Record<string, any>;
  if (typeof o.accessToken !== "string") return bad(tz("这里面没有登录信息。请先在同一个浏览器登录 chatgpt.com，再打开 Session 页面复制"));
  return { ok: true, email: String(o.user?.email ?? ""), plan: String(o.account?.planType ?? "").toLowerCase(), problem: "" };
}

const S = {
  card: { background: "var(--xp-surface)", border: "1px solid var(--xp-border)", borderRadius: "var(--xp-card-radius)", boxShadow: "var(--xp-card-shadow)" } as CSSProperties,
  input: { background: "var(--xp-inset)", border: "1px solid var(--xp-border-strong)", color: "var(--xp-text)" } as CSSProperties,
  primary: { background: "var(--xp-btn-bg)", color: "var(--xp-btn-text)", border: "1px solid var(--xp-btn-border)" } as CSSProperties,
  ghost: { background: "var(--xp-surface-2)", border: "1px solid var(--xp-border-strong)", color: "var(--xp-text)" } as CSSProperties,
  dim: { color: "var(--xp-dim)" } as CSSProperties,
  gold: { background: "var(--xp-tint-gold-bg)", color: "var(--xp-tint-gold-text)" } as CSSProperties,
  red: { background: "var(--xp-tint-red-bg)", color: "var(--xp-danger-text)" } as CSSProperties,
  green: { background: "var(--xp-tint-green-bg)", color: "var(--xp-success-text)" } as CSSProperties,
};
const Card = ({ children, label }: { children: ReactNode; label?: string }) => <section aria-label={label} className="mt-4 p-5" style={S.card}>{children}</section>;
const Primary = ({ children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" className="mt-4 w-full rounded-full px-6 py-3.5 text-[15px] font-black disabled:opacity-50" style={S.primary} {...rest}>{children}</button>;
const Note = ({ tone, children, role = "status" }: { tone: "gold" | "red" | "green"; children: ReactNode; role?: "status" | "alert" }) => <p role={role} className="mt-3 rounded-[12px] px-3.5 py-2.5 text-[13px] font-semibold leading-relaxed" style={S[tone]}>{children}</p>;

/** Step 2 (and again when the last try did not work): the session. */
function SessionForm({ code, look, again, onDone }: { code: string; look: Look; again: boolean; onDone: () => void }) {
  const [text, setText] = useState("");
  const [email, setEmail] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const versions = useConsentVersions();
  const paste = useMemo(() => readPaste(text), [text]);
  const submit = async () => {
    if (!paste.ok) { setMsg(paste.problem || tz("请先粘贴 Session")); return; }
    if (!again && !agreed) { setMsg(tz("请先勾选同意")); return; }
    setBusy(true); setMsg("");
    try {
      const r = await api.redeemSubmit({ code, sessionJson: text.trim(), email: email.trim(), mustReadAck: agreed, lang: currentLang(), deviceCode: device(), legal: { agreed, versions } });
      if (r.ok) { setText(""); remember(code); onDone(); }
      else { setMsg(plain(r.reason)); if (/^(changed|not_waiting|void|done)/.test(r.reason)) onDone(); }
    } catch (e) { setMsg(failure(e)); }
    finally { setBusy(false); }
  };
  const link = (href: string, label: string) => <a href={href} target="_blank" rel="noopener noreferrer" className="font-black underline underline-offset-2">{label}</a>;
  const steps = [
    <>{tz("在电脑或手机浏览器里登录要开通的账号：")}{link("https://chatgpt.com/", "chatgpt.com")}</>,
    <>{tz("在同一个浏览器打开：")}{link(SESSION_URL, tz("Session 页面"))}{tz("，会看到一整页文字")}</>,
    <>{tz("全选、复制，粘贴到下面")}</>,
  ];
  return (
    <>
      <ol className="mt-3 space-y-2.5 text-[13.5px] leading-relaxed">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-2.5">
            <span aria-hidden className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full text-[11px] font-black" style={S.gold}>{i + 1}</span>
            <span className="min-w-0">{s}</span>
          </li>
        ))}
      </ol>
      <textarea aria-label={tz("ChatGPT Session")} value={text} onChange={(e) => { setText(e.target.value); setMsg(""); }} rows={5} spellCheck={false} autoComplete="off" placeholder='{"user":{…},"accessToken":"…"}'
        className="mt-3 w-full rounded-[14px] p-3 font-mono text-[12px] leading-relaxed" style={S.input} />
      {paste.ok ? <Note tone="green">{paste.email ? tf("已识别账号：{0}", paste.email) : tz("已识别登录信息")}</Note> : paste.problem ? <Note tone="red" role="alert">{paste.problem}</Note> : null}
      {paste.ok && paste.plan && paste.plan !== "free" ? <Note tone="gold">{tf("这个账号现在是 {0}，已有会员的账号可能开不了。要换账号，就登录另一个账号后重新复制。", paste.plan)}</Note> : null}
      <p className="mt-2.5 text-[12px] leading-relaxed" style={S.dim}>{tz("Session 相当于临时登录凭证，请只在本页粘贴，不要发给别人。我们只用它开通会员，加密保存，办好后自动清除。")}</p>
      {!again && look.mail ? (
        <label className="mt-4 block text-[13px] font-bold">{tz("邮箱（选填，办好后通知你）")}
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className="mt-1.5 w-full rounded-[14px] px-3.5 py-3 text-[14px] font-normal" style={S.input} />
        </label>
      ) : null}
      {!again ? (
        <>
          {look.notice ? (
            <div className="mt-4 rounded-[14px] p-3.5 text-[12.5px] leading-relaxed" style={{ background: "var(--xp-surface-2)" }}>
              <p className="font-black">{tz("购买须知")}</p>
              <p className="mt-1 whitespace-pre-line" style={S.dim}>{look.notice}</p>
            </div>
          ) : null}
          <label className="mt-4 flex items-start gap-2.5 text-[12.5px] leading-relaxed">
            <input type="checkbox" aria-label={tz("同意购买须知和条款")} checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-4 w-4 flex-none" style={{ accentColor: "var(--xp-accent-active)" }} />
            <span>{look.notice ? tz("我已阅读并同意上面的购买须知，以及") : tz("我已阅读并同意")}
              <a href="#/legal/terms" target="_blank" rel="noreferrer" className="underline">{tz("服务条款")}</a>{tz("、")}
              <a href="#/legal/refund" target="_blank" rel="noreferrer" className="underline">{tz("退款政策")}</a>{tz("、")}
              <a href="#/legal/privacy" target="_blank" rel="noreferrer" className="underline">{tz("隐私政策")}</a>
            </span>
          </label>
        </>
      ) : null}
      {msg ? <Note tone="red" role="alert">{msg}</Note> : null}
      <Primary disabled={busy} onClick={() => void submit()}>{busy ? tz("正在提交…") : again ? tz("用这张码再试一次") : tz("开始开通")}</Primary>
    </>
  );
}

function waited(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000)), m = Math.floor(s / 60);
  if (s < 60) return tf("{0} 秒", s);
  return m < 60 ? tf("{0} 分 {1} 秒", m, s % 60) : tf("{0} 小时 {1} 分", Math.floor(m / 60), m % 60);
}

/** The link is asked for live and kept in memory only (it carries a ticket); opened by the buyer's own click. */
function Captcha({ code }: { code: string }) {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const link = useRef<{ url: string; expiresAt: string } | null>(null);
  const load = async (again: boolean) => {
    setBusy(true);
    try {
      const r = await api.redeemCaptcha({ code });
      if (r.ok && r.url.startsWith("https://")) { link.current = r; setMsg(again ? tz("请再点一次「完成人机验证」。") : ""); }
      else { link.current = null; setMsg(plain(r.reason)); }
    } catch (e) { setMsg(failure(e)); }
    finally { setBusy(false); }
  };
  useEffect(() => { void load(false); }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  const open = () => {
    const l = link.current;
    if (l && Date.parse(l.expiresAt || "") > Date.now() + 5000) { window.open(l.url, "_blank", "noopener,noreferrer"); setMsg(tz("验证页面已打开。完成后我们会继续办理，这里不用刷新。")); }
    else void load(true);
  };
  return <><Primary disabled={busy} onClick={open}>{busy ? tz("正在准备验证入口…") : tz("完成人机验证")}</Primary>{msg ? <Note tone="gold">{msg}</Note> : null}</>;
}

function Progress({ code, look, onChanged }: { code: string; look: Look; onChanged: () => void }) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const stuck = look.stage === "manual" || look.stage === "session" || look.stage === "cancelled";
  useEffect(() => {
    if (stuck) return;
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [stuck]);
  if (stuck && look.canResubmit) {
    return (
      <Card label={tz("重新提交")}>
        <h2 className="text-[18px] font-black">{look.stage === "session" ? tz("Session 失效了，请重新复制一份") : tz("这次没有开通成功")}</h2>
        <p className="mt-2 text-[13.5px] leading-relaxed" style={S.dim}>{look.stage === "session"
          ? tz("兑换码没有用掉。重新登录 ChatGPT 后再复制一份 Session，用这张码继续。")
          : tz("兑换码没有用掉。常见原因是账号已有会员，或账号不符合开通条件。可以换一个 ChatGPT 账号，用这张码再试；还是不行就联系卖家。")}</p>
        {look.account ? <p className="mt-2 text-[12.5px] font-bold">{tf("上次提交的账号：{0}", look.account)}</p> : null}
        <SessionForm code={code} look={look} again onDone={onChanged} />
      </Card>
    );
  }
  if (stuck) {
    return (
      <Card label={tz("人工处理中")}>
        <h2 className="text-[18px] font-black">{tz("正在人工核对")}</h2>
        <p className="mt-2 text-[13.5px] leading-relaxed" style={S.dim}>{tz("这一单需要店主核对，已经通知店主。请不要重复购买，办好后会显示在这里；等太久可以联系卖家，并报上兑换码后 4 位。")}</p>
        <p className="mt-3 text-[12.5px] font-bold tabular-nums">{tf("兑换码后 4 位：{0}", code.slice(-4))}</p>
      </Card>
    );
  }
  const elapsed = look.since ? nowMs - look.since : 0;
  const at = ["processing", "captcha"].includes(look.stage) ? 1 : 0;
  const head: Record<string, string> = {
    submitting: tz("正在提交开通申请"), queued: look.tomorrow ? tz("今天的名额满了，明天会自动开通") : tz("正在排队，轮到后会自动办理"),
    retrying: tz("第一次没成功，正在自动换一种方式重试"), processing: tz("正在为你的 ChatGPT 账号开通会员"), captcha: tz("需要你完成一次人机验证"),
  };
  return (
    <Card label={tz("开通进度")}>
      <h2 role="status" aria-live="polite" className="flex items-center gap-2.5 text-[18px] font-black">
        {look.stage === "captcha" ? null : (
          <span aria-hidden className="relative flex h-2.5 w-2.5 flex-none">
            <span className="absolute inline-flex h-full w-full rounded-full opacity-75 motion-safe:animate-ping" style={{ background: "var(--xp-accent-active)" }} />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full" style={{ background: "var(--xp-accent-active)" }} />
          </span>
        )}
        <span>{head[look.stage] ?? tz("正在办理")}</span>
      </h2>
      <ol className="mt-4 grid grid-cols-3 gap-2" aria-label={tz("开通进度")}>
        {[tz("提交申请"), tz("开通会员"), tz("完成")].map((label, i) => (
          <li key={label} aria-current={i === at ? "step" : undefined} className="rounded-[12px] px-2 py-2 text-center text-[12px] font-black" style={i < at ? S.primary : i === at ? { ...S.gold, border: "1px solid var(--xp-accent-active)" } : { background: "var(--xp-surface-2)", color: "var(--xp-faint)", border: "1px solid transparent" }}>{i < at ? "✓ " : ""}{label}</li>
        ))}
      </ol>
      {look.stage === "captcha" ? <Captcha code={code} /> : null}
      <p className="mt-3.5 text-[12.5px] font-semibold tabular-nums" style={S.dim}>
        {look.account ? `${tf("账号 {0}", look.account)} · ` : ""}{tf("已等 {0}", waited(elapsed))}
        {look.tomorrow || look.stage === "captcha" ? "" : ` · ${elapsed > 2 * TYPICAL_MIN * 60_000 ? tz("比平时慢一些，系统还在处理") : tf("通常 {0} 分钟内完成", TYPICAL_MIN)}`}
      </p>
      <p className="mt-1.5 text-[12.5px] leading-relaxed" style={S.dim}>{tz("页面会自动更新，关掉也不影响办理。之后用同一张兑换码打开本页，就能看到结果。")}</p>
    </Card>
  );
}

export function RedeemPage() {
  const [lang, setLang] = useState<Lang>(detectLang);
  setCurrentLang(lang);
  const store = useQuery({ queryKey: ["redeem-store"], queryFn: () => api.getStorefront({ requestHost: window.location.host }), staleTime: 5 * 60_000 });
  const contacts = useQuery({ queryKey: ["contact-methods"], queryFn: () => api.getContactMethods({}) });
  const settings: Record<string, string> = store.data?.settings ?? {};
  const [typed, setTyped] = useState(() => redeemRoute() ?? "");
  const [code, setCode] = useState("");
  const [look, setLook] = useState<Look | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const name = siteName();
  const active = look?.state === "active";

  // answers can come back out of order: only the code on screen may change it
  const current = useRef("");
  const show = (c: string, r: Look) => { current.current = c; setCode(c); setLook(r); setMsg(""); window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/redeem/${c}`); };
  const check = async (text: string, quiet = false) => {
    const c = text.trim();
    if (!c) { setMsg(tz("请先填兑换码")); return; }
    setBusy(true); if (!quiet) setMsg("");
    try {
      const r = await api.redeemLookup({ code: c });
      // remembered from last time: only an order still at work opens by itself
      if (quiet && !(r.ok && r.state === "active")) { remember(""); return; }
      if (r.ok) show(tidy(c), r); else setMsg(plain(r.reason));
    } catch (e) { if (!quiet) setMsg(failure(e)); }
    finally { setBusy(false); }
  };
  const refresh = async () => { try { const r = await api.redeemLookup({ code }); if (r.ok && current.current === code) setLook(r); } catch { /* the next round asks again */ } };
  const reset = (forget: boolean) => { current.current = ""; setCode(""); setLook(null); setTyped(""); setMsg(""); if (forget) remember(""); window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/redeem`); };

  useEffect(() => { document.title = `${tz("兑换会员")} · ${name}`; }, [lang]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const fromLink = redeemRoute() ?? "";
    if (fromLink) void check(fromLink); else if (remembered()) void check(remembered(), true);
    const onHash = () => { const c = redeemRoute(); if (c) { setTyped(c); void check(c); } else if (["", "#", "#/", "#/redeem"].includes(window.location.hash)) reset(false); };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!active) return;
    const t = window.setInterval(() => { if (!document.hidden) void refresh(); }, 5000);
    const back = () => { if (!document.hidden) void refresh(); };
    document.addEventListener("visibilitychange", back);
    return () => { window.clearInterval(t); document.removeEventListener("visibilitychange", back); };
  }, [active, code]); // eslint-disable-line react-hooks/exhaustive-deps

  const theme = (settings.site_theme ?? "").trim() || "blackgold";
  const buy = /^https:\/\//.test(settings.redeem_buy_url ?? "") ? settings.redeem_buy_url! : "";
  const methods = (contacts.data?.methods ?? []).filter((m) => m.content || m.link);
  if (store.isPending) return <div className="ui-shell flex min-h-screen items-center justify-center text-sm" data-theme="blackgold" style={{ color: "var(--xp-dim)" }}>{tz("正在打开…")}</div>;
  const step = !look ? 1 : look.state === "unused" ? 2 : 3;

  return (
    <div className="ui-shell min-h-screen" data-theme={theme} lang={lang === "en" ? "en" : "zh-CN"}>
      <div className="mx-auto w-full max-w-[560px] px-4 pb-12">
        <header className="flex items-center justify-between gap-3 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <img src={(settings.site_logo_url ?? "").trim() || "./assets/logo.webp"} alt="" className="h-9 w-9 flex-none rounded-full object-cover" />
            <p className="truncate text-[16px] font-black">{name}</p>
          </div>
          <button type="button" onClick={() => { const l: Lang = lang === "en" ? "zh" : "en"; saveLang(l); setLang(l); }} className="flex-none rounded-full px-3 py-1.5 text-[12.5px] font-bold" style={S.ghost}>{lang === "en" ? "中文" : "English"}</button>
        </header>

        <h1 className="mt-3 text-[26px] font-black leading-tight">{tz("兑换会员")}</h1>
        <p className="mt-1.5 text-[13.5px] leading-relaxed" style={S.dim}>{tz("填兑换码，提交 ChatGPT Session，几分钟内自动开通。")}</p>

        {step === 1 ? (
          <Card label={tz("填兑换码")}>
            <form onSubmit={(e) => { e.preventDefault(); void check(typed); }}>
              <label className="block text-[14px] font-black">{tz("兑换码")}
                <input value={typed} onChange={(e) => { setTyped(e.target.value); setMsg(""); }} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="GPT-XXXX-XXXX-XXXX-XXXX"
                  className="mt-2 w-full rounded-[14px] px-3.5 py-3.5 font-mono text-[15px] font-bold tracking-wide" style={S.input} />
              </label>
              {msg ? <Note tone="red" role="alert">{msg}</Note> : null}
              <Primary type="submit" disabled={busy}>{busy ? tz("正在核对…") : tz("下一步")}</Primary>
            </form>
            <p className="mt-3 text-center text-[12.5px] leading-relaxed" style={S.dim}>{tz("已经提交过？填同一张码就能看进度。")}</p>
            {buy ? <p className="mt-1 text-center text-[12.5px] leading-relaxed" style={S.dim}>{tz("还没有兑换码？")} <a href={buy} target="_blank" rel="noopener noreferrer" className="font-bold underline underline-offset-2">{tz("去购买")}</a></p> : null}
          </Card>
        ) : null}

        {look && step > 1 ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-1 text-[12.5px]">
            <span className="min-w-0"><b>{look.product}</b> <span className="font-mono" style={S.dim}>···{code.slice(-4)}</span></span>
            <button type="button" onClick={() => reset(true)} className="font-bold underline underline-offset-2">{tz("换一张兑换码")}</button>
          </div>
        ) : null}

        {look?.state === "unused" ? (
          <Card label={tz("提交 Session")}>
            {look.open ? (
              <><h2 className="text-[18px] font-black">{tz("提交要开通的 ChatGPT 账号")}</h2><SessionForm code={code} look={look} again={false} onDone={() => void refresh()} /></>
            ) : (
              <><h2 className="text-[18px] font-black">{tz("现在暂停兑换")}</h2><p className="mt-2 text-[13.5px] leading-relaxed" style={S.dim}>{tz("兑换码有效，没有用掉。请稍后再来，或联系卖家。")}</p></>
            )}
          </Card>
        ) : null}
        {look?.state === "active" ? <Progress key={look.canResubmit ? "again" : "run"} code={code} look={look} onChanged={() => void refresh()} /> : null}
        {look?.state === "done" ? (
          <Card label={tz("已完成")}>
            <h2 role="status" className="text-[20px] font-black">{tz("会员已开通")} ✓</h2>
            {look.account ? <p className="mt-2 text-[13.5px] font-bold">{tf("账号 {0}", look.account)}</p> : null}
            <Note tone="gold">{tz("最后一步：在所有设备上退出 ChatGPT，再重新登录，会员状态才会显示。")}</Note>
            <p className="mt-3 text-[12.5px] leading-relaxed" style={S.dim}>{look.renewalOff ? tz("自动续费已取消，到期后不会再扣款。") : ""}{tz("这张兑换码已用完。")}</p>
          </Card>
        ) : null}
        {look && (look.state === "void" || look.state === "closed") ? (
          <Card label={tz("兑换码不能用")}>
            <h2 className="text-[18px] font-black">{tz("这张兑换码不能用了")}</h2>
            <p className="mt-2 text-[13.5px] leading-relaxed" style={S.dim}>{tz("它已经作废或退款。有疑问请联系卖家，并报上兑换码后 4 位。")}</p>
          </Card>
        ) : null}

        {methods.length ? (
          <section aria-label={tz("联系卖家")} className="mt-6 px-1 text-[12.5px] leading-relaxed">
            <p className="font-black">{tz("联系卖家")}</p>
            <ul className="mt-1.5 space-y-1" style={S.dim}>
              {methods.map((m) => <li key={m.id}>{m.name}：{/^(https?:|mailto:|tg:)/i.test(m.link) ? <a href={m.link} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{m.content || m.link}</a> : <span className="select-all">{m.content}</span>}</li>)}
            </ul>
          </section>
        ) : null}

        <footer className="mt-10 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11.5px]" style={S.dim}>
          <a href="#/legal/terms" className="underline">{tz("服务条款")}</a>
          <a href="#/legal/privacy" className="underline">{tz("隐私政策")}</a>
          <a href="#/legal/refund" className="underline">{tz("退款政策")}</a>
          <BuiltWith lang={lang} className="w-full text-center underline" />
        </footer>
      </div>
    </div>
  );
}

/** The code as the seller's page prints it, for the address bar; anything odd stays as typed. */
function tidy(text: string): string {
  const s = text.normalize("NFKC").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const m = /GPT([2-9A-HJKMNP-TV-Z]{16})/.exec(s) ?? /^([2-9A-HJKMNP-TV-Z]{16})$/.exec(s);
  return m ? `GPT-${m[1]!.match(/.{4}/g)!.join("-")}` : text;
}
