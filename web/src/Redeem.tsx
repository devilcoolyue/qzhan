// 兑换页 (2026-12-29, server/src/modules/redeem.ts): #/redeem and #/redeem/<码>, and the home page when 「首页只做兑换」 is on.
// The buyer got a one-time code from a 发卡平台. One page, one thing at a time: the code → the ChatGPT session → the progress, always
// with the same code, written on one glass card (GlassCard.tsx, glass.css). The code stays in the address after # (the browser doesn't send that part), so a refresh or the seller's link
// opens the same place. The session is only in this page's memory until it is sent.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { pageTheme, siteName } from "./brand";
import { BuiltWith } from "./BuiltWith";
import { GlassCard, wordFor } from "./GlassCard";
import { useGlassEdge } from "./glassEdge";
import { HmvBrandMark, HmvDarkToggle, useHmvDarkMode } from "./HelloSplash";
import { currentLang, detectLang, saveLang, setCurrentLang, tf, tz, type Lang } from "./i18n";
import { useConsentVersions } from "./Legal";
import { LiquidWord, levelOf } from "./LiquidWord";
import { OpenSteps, Waited, WaitLines } from "./OpenProgress";
import { demoApi, demoCode, demoKind, demoPlay, demoSession, isDemo, resetDemo, type Kind } from "./redeemDemo"; // 演示码：不问服务器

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
/** A demo code typed again starts from the first step, not from where the last demo ended. */
const startOver = (code: string): void => { if (isDemo(code)) resetDemo(); };
/** From the shop's home to this page with a typed code. */
export const openRedeem = (code: string): void => { const c = code.trim(); if (!c) return; startOver(c); window.location.hash = `#/redeem/${encodeURIComponent(c)}`; };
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

const Primary = ({ children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" className="rc-btn" data-wide="" {...rest}>{children}</button>;
const Note = ({ tone, children, role = "status" }: { tone: "gold" | "red" | "green"; children: ReactNode; role?: "status" | "alert" }) => <p role={role} className="rc-note" data-tone={tone}>{children}</p>;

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
      const r = isDemo(code) ? await demoApi.redeemSubmit({ sessionJson: text }) : await api.redeemSubmit({ code, sessionJson: text.trim(), email: email.trim(), mustReadAck: agreed, lang: currentLang(), deviceCode: device(), legal: { agreed, versions } });
      if (r.ok) { setText(""); if (!isDemo(code)) remember(code); onDone(); }
      else { setMsg(plain(r.reason)); if (/^(changed|not_waiting|void|done)/.test(r.reason)) onDone(); }
    } catch (e) { setMsg(failure(e)); }
    finally { setBusy(false); }
  };
  const link = (href: string, label: string) => <a href={href} target="_blank" rel="noopener noreferrer" className="rc-link">{label}&nbsp;↗</a>;
  const steps = [
    <>{tz("在电脑或手机浏览器里登录要开通的账号：")}{link("https://chatgpt.com/", "chatgpt.com")}</>,
    <>{tz("在同一个浏览器打开：")}{link(SESSION_URL, tz("Session 页面"))}{tz("，会看到一整页文字")}</>,
    <>{tz("全选、复制，粘贴到下面")}</>,
  ];
  return (
    <>
      <ol className="rc-steps">{steps.map((s, i) => <li key={i}><span aria-hidden>{i + 1}</span><span>{s}</span></li>)}</ol>
      <textarea aria-label={tz("ChatGPT Session")} value={text} onChange={(e) => { setText(e.target.value); setMsg(""); }} rows={5} spellCheck={false} autoComplete="off" placeholder='{"user":{…},"accessToken":"…"}' className="rc-field" style={{ marginTop: 16 }} />
      {isDemo(code) && !text ? <button type="button" onClick={() => { setText(demoSession()); setMsg(""); }} className="rc-link rc-demo-fill" data-ic="edit">{tz("填入演示 Session")}</button> : null}
      {paste.ok ? <Note tone="green">{paste.email ? tf("已识别账号：{0}", paste.email) : tz("已识别登录信息")}</Note> : paste.problem ? <Note tone="red" role="alert">{paste.problem}</Note> : null}
      {paste.ok && paste.plan && paste.plan !== "free" ? <Note tone="gold">{tf("这个账号现在是 {0}，已有会员的账号可能开不了。要换账号，就登录另一个账号后重新复制。", paste.plan)}</Note> : null}
      <p className="rc-fine">{tz("Session 相当于临时登录凭证，请只在本页粘贴，不要发给别人。我们只用它开通会员，加密保存，办好后自动清除。")}</p>
      {!again && look.mail ? (
        <label className="rc-label">{tz("邮箱（选填，办好后通知你）")}
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className="rc-field" />
        </label>
      ) : null}
      {!again ? (
        <>
          {look.notice ? <div className="rc-must"><b>{tz("购买须知")}</b><p>{look.notice}</p></div> : null}
          <label className="rc-agree">
            <input type="checkbox" aria-label={tz("同意购买须知和条款")} checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <span>{look.notice ? tz("我已阅读并同意上面的购买须知，以及") : tz("我已阅读并同意")}
              <a href="#/legal/terms" target="_blank" rel="noreferrer">{tz("服务条款")}</a>{tz("、")}
              <a href="#/legal/refund" target="_blank" rel="noreferrer">{tz("退款政策")}</a>{tz("、")}
              <a href="#/legal/privacy" target="_blank" rel="noreferrer">{tz("隐私政策")}</a>
            </span>
          </label>
        </>
      ) : <div style={{ height: 20 }} />}
      {msg ? <div style={{ marginBottom: 14 }}><Note tone="red" role="alert">{msg}</Note></div> : null}
      <Primary disabled={busy} onClick={() => void submit()} data-ic="bolt">{busy ? tz("正在提交…") : again ? tz("用这张码再试一次") : tz("开始开通")}</Primary>
    </>
  );
}

/** The link is asked for live and kept in memory only (it carries a ticket); opened by the buyer's own click. */
function Captcha({ code }: { code: string }) {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const link = useRef<{ url: string; expiresAt: string } | null>(null);
  const load = async (again: boolean) => {
    if (isDemo(code)) return;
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
    if (isDemo(code)) { demoApi.passCaptcha(); setMsg(tz("演示：真的办理时，这里会打开验证页面。已当作验证通过，几秒后继续。")); return; }
    const l = link.current;
    if (l && Date.parse(l.expiresAt || "") > Date.now() + 5000) { window.open(l.url, "_blank", "noopener,noreferrer"); setMsg(tz("验证页面已打开。完成后我们会继续办理，这里不用刷新。")); }
    else void load(true);
  };
  return <div style={{ marginTop: 20 }}><Primary disabled={busy} onClick={open} data-ic="shield">{busy ? tz("正在准备验证入口…") : tz("完成人机验证")}</Primary>{msg ? <Note tone="gold">{msg}</Note> : null}</div>;
}

/** The day an order's turn comes, in the shop's time zone: 明天, 后天, else the date. */
function turnDay(days: number): string {
  if (days <= 2) return days === 1 ? tz("明天") : tz("后天");
  const en = currentLang() === "en";
  const day = new Date(Date.now() + days * 86_400_000).toLocaleDateString(en ? "en-US" : "zh-CN", { timeZone: "Asia/Shanghai", month: "long", day: "numeric" });
  return en ? `on ${day}` : ` ${day} `;
}
function queueHead({ ahead, days }: Look): string {
  if (days > 0) return tf("今天的名额满了，预计{0}自动开通", turnDay(days));
  if (ahead === null) return tz("正在排队，轮到后会自动办理");
  return ahead > 0 ? tf("正在排队，前面还有 {0} 单", ahead) : tz("正在排队，下一个就是你");
}

function Progress({ code, look, onChanged }: { code: string; look: Look; onChanged: () => void }) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const stuck = look.state === "active" && ["manual", "session", "cancelled"].includes(look.stage);
  const ticking = look.state === "active" && !stuck;
  useEffect(() => {
    if (!ticking) return;
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [ticking]);
  if (stuck && look.canResubmit) {
    return (
      <section aria-label={tz("重新提交")} className="rc-panel">
        <h2>{look.stage === "session" ? tz("Session 失效了，请重新复制一份") : tz("这次没有开通成功")}</h2>
        <p className="rc-lead">{look.stage === "session"
          ? tz("兑换码没有用掉。重新登录 ChatGPT 后再复制一份 Session，用这张码继续。")
          : tz("兑换码没有用掉。常见原因是账号已有会员，或账号不符合开通条件。可以换一个 ChatGPT 账号，用这张码再试；还是不行就联系卖家。")}</p>
        {look.account ? <p className="rc-fine">{tf("上次提交的账号：{0}", look.account)}</p> : null}
        <SessionForm code={code} look={look} again onDone={onChanged} />
      </section>
    );
  }
  if (stuck) {
    return (
      <section aria-label={tz("人工处理中")} className="rc-panel">
        <h2>{tz("正在人工核对")}</h2>
        <p className="rc-lead">{tz("这一单需要店主核对，已经通知店主。请不要重复购买，办好后会显示在这里；等太久可以联系卖家，并报上兑换码后 4 位。")}</p>
        <p className="rc-label">{tf("兑换码后 4 位：{0}", code.slice(-4))}</p>
      </section>
    );
  }
  const done = look.state === "done", ask = look.stage === "captcha", queued = look.stage === "queued";
  const elapsed = look.since ? nowMs - look.since : 0;
  const head: Record<string, string> = {
    submitting: tz("正在提交开通申请"), queued: queueHead(look),
    retrying: tz("第一次没成功，正在自动换一种方式重试"), processing: tz("正在为你的 ChatGPT 账号开通会员"), captcha: tz("需要你完成一次人机验证"),
  };
  // one section from the first second to the end, so the letters fill up in front of the customer instead of the page being swapped
  return (
    <section aria-label={done ? tz("已完成") : tz("开通进度")} className="rc-panel rc-run" data-done={done || undefined}>
      <h2 key={done ? "done" : look.stage} role="status" aria-live="polite" className="op-in">{done ? tz("会员已开通") : head[look.stage] ?? tz("正在办理")}</h2>
      {done && look.account ? <p className="rc-lead">{tf("账号 {0}", look.account)}</p> : null}
      {ask ? <Captcha code={code} /> : null}
      {done ? null : queued && look.days > 0 ? (
        <p className="op-wait">{look.ahead ? tf("前面还有 {0} 单，按先后顺序办理", look.ahead) : tz("下一个就是你")}</p>
      ) : (
        <p className="op-wait">{tz("已等")} <Waited ms={elapsed} />{ask ? null : <span>{queued ? tf("轮到后通常 {0} 分钟内完成", TYPICAL_MIN) : elapsed > 2 * TYPICAL_MIN * 60_000 ? tz("比平时慢一些，系统还在处理") : tf("通常 {0} 分钟内完成", TYPICAL_MIN)}</span>}</p>
      )}
      <LiquidWord word={wordFor(look.product, true)} level={done ? 1 : levelOf(look.stage, elapsed, TYPICAL_MIN)} mood={done ? "full" : ask || queued ? "calm" : "busy"} ask={ask} />
      <OpenSteps at={done ? 3 : ask || look.stage === "processing" ? 1 : 0} ask={ask} idle={queued} />
      {done ? (
        <>
          <Note tone="gold">{tz("最后一步：在所有设备上退出 ChatGPT，再重新登录，会员状态才会显示。")}</Note>
          <p className="rc-fine">{look.renewalOff ? tz("自动续费已取消，到期后不会再扣款。") : ""}{tz("这张兑换码已用完。")}</p>
        </>
      ) : <WaitLines lines={[tz("页面会自动更新，关掉也不影响办理。"), tz("等的时候，可以点一点上面的字母。"), tz("之后用同一张兑换码打开本页，就能看到结果。")]} />}
    </section>
  );
}

/** 演示码的操作台：点哪种情况，右边（手机上是下面）就从头走一遍那种情况。 */
const DEMOS: [Kind | null, string, string][] = [
  [null, "填 Session", "edit"], ["success", "顺利开通", "check"], ["captcha", "人机验证", "shield"], ["queue", "排队", "clock"],
  ["tomorrow", "明天再办", "moon"], ["later", "后天再办", "calendar"], ["expired", "Session 失效", "unlink"], ["failed", "开通失败", "x"], ["manual", "转人工", "user"],
];
function DemoDesk({ onChanged }: { onChanged: () => void }) {
  const at = demoKind(), box = useRef<HTMLElement>(null);
  const go = (kind: Kind | null) => {
    if (kind) demoPlay(kind); else resetDemo();
    onChanged();
    // on a phone the progress is under these buttons: bring both into view
    if (window.innerWidth < 900) box.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  return (
    <section ref={box} className="rc-demo" aria-label={tz("演示")}>
      <p>{tz("演示：不会真的开通，也不会扣款。")}</p>
      <div className="rc-demo-pick" role="group" aria-label={tz("一键模拟")}>
        {DEMOS.map(([kind, label, icon]) => <button key={label} type="button" aria-pressed={at === kind} onClick={() => go(kind)} data-ic={icon}>{tz(label)}</button>)}
      </div>
      {at ? <button type="button" className="rc-demo-again" onClick={() => go(at)} data-ic="play">{tz("再演示一次")}</button> : null}
    </section>
  );
}

/** The state written on the card, in two to four words: [word, tone]. */
function cardState(look: Look): [string, "idle" | "busy" | "ask" | "done" | "stop"] {
  if (look.state === "done") return [tz("已开通"), "done"];
  if (look.state === "void" || look.state === "closed") return [tz("已失效"), "stop"];
  if (look.state === "unused") return look.open ? [tz("可以兑换"), "idle"] : [tz("暂停兑换"), "stop"];
  if (look.stage === "captcha") return [tz("等你验证"), "ask"];
  if (look.stage === "manual" || look.stage === "session" || look.stage === "cancelled") return look.canResubmit ? [tz("要重新提交"), "ask"] : [tz("人工核对中"), "busy"];
  return look.stage === "queued" ? [tz("排队中"), "busy"] : [tz("开通中"), "busy"];
}

/** Where the codes are sold and the words on that link (设置 redeem_buy_url / redeem_buy_text); null = no address set, no link. */
export type Buy = { url: string; text: string } | null;
export const buyLink = (settings: Record<string, string>): Buy => (/^https:\/\//.test(settings.redeem_buy_url ?? "") ? { url: settings.redeem_buy_url!, text: (settings.redeem_buy_text ?? "").trim() || tz("去链动小铺购买") } : null);

/** Beside every box a code is typed in: no code yet → the shop that sells them, in a new tab. */
export function BuyCode({ buy }: { buy: NonNullable<Buy> }) {
  return <span className="rc-buy"><span className="rc-small">{tz("还没有兑换码？")}</span><a href={buy.url} target="_blank" rel="noopener noreferrer" data-ic="bag">{buy.text}</a></span>;
}

/** The three steps, for the redeem page and the home of a shop that only takes codes: [name, line]. */
export const redeemSteps = (): [string, string][] => [
  [tz("填兑换码"), tz("GPT 开头的一串字符，整段粘贴也能认出来。")],
  [tz("提交 ChatGPT Session"), tz("登录要开通的账号，照着提示复制一段文字。不用给密码。")],
  [tz("自动开通"), tz("通常 5 分钟内办好，并替你取消自动续费。")],
];

/** The card a code is typed on. Also in the shop's home when only codes are for sale (GlassHome.tsx). */
export function RedeemCard({ name, buy, typed, onType, busy = false, msg = "", onGo }: { name: string; buy: Buy; typed: string; onType: (v: string) => void; busy?: boolean; msg?: string; onGo: () => void }) {
  return (
    <div className="rc-try">
      <form onSubmit={(e) => { e.preventDefault(); onGo(); }}>
        <GlassCard size="hero" busy={busy}>
          <div className="rc-face-row"><span className="rc-kind">{tz("会员兑换卡")}</span><span className="rc-small">{name}</span></div>
          <input aria-label={tz("兑换码")} className="rc-code" value={typed} onChange={(e) => onType(tidy(e.target.value))} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="GPT-XXXX-XXXX-XXXX-XXXX" />
          <div className="rc-face-row">{buy ? <BuyCode buy={buy} /> : <span className="rc-small">{tz("付款后拿到的兑换码")}</span>}<button type="submit" className="rc-btn" disabled={busy} data-ic-end="right">{busy ? tz("正在核对…") : tz("下一步")}</button></div>
        </GlassCard>
      </form>
      <div className="rc-under">
        {msg ? <div className="mx-auto max-w-[500px] pb-4"><Note tone="red" role="alert">{msg}</Note></div> : null}
        <p>{tz("已经提交过？填同一张码就能看进度。")}</p>
      </div>
    </div>
  );
}

function RedeemStart(card: Parameters<typeof RedeemCard>[0]) {
  return (
    <>
      <div className="rc-intro"><h1><span className="rc-title">{tz("兑换会员")}<svg viewBox="0 0 200 20" preserveAspectRatio="none" aria-hidden="true"><path d="M3 14C40 6 80 4 120 8s58 6 77 2" pathLength={1} /></svg></span></h1><p>{tz("填兑换码，提交 ChatGPT Session，几分钟内自动开通。")}</p></div>
      <RedeemCard {...card} />
      <ol className="rc-how" aria-label={tz("怎么兑换")}>
        {redeemSteps().map(([b, p], i) => <li key={b}><span aria-hidden>{i + 1}</span><div><b>{b}</b><p>{p}</p></div></li>)}
      </ol>
    </>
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
      const r = await (isDemo(c) ? demoApi : api).redeemLookup({ code: c });
      // remembered from last time: only an order still at work opens by itself
      if (quiet && !(r.ok && r.state === "active")) { remember(""); return; }
      if (r.ok) show(tidy(c), r); else setMsg(plain(r.reason));
    } catch (e) { if (!quiet) setMsg(failure(e)); }
    finally { setBusy(false); }
  };
  const refresh = async () => { try { const r = await (isDemo(code) ? demoApi : api).redeemLookup({ code }); if (r.ok && current.current === code) setLook(r); } catch { /* the next round asks again */ } };
  const reset = (forget: boolean) => { if (forget && isDemo(code)) resetDemo(); current.current = ""; setCode(""); setLook(null); setTyped(""); setMsg(""); if (forget) remember(""); window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/redeem`); };

  useEffect(() => { document.title = `${tz("兑换会员")} · ${name}`; }, [lang]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const fromLink = redeemRoute() ?? "";
    if (fromLink) void check(fromLink); else if (remembered()) void check(remembered(), true);
    const onHash = () => { const c = redeemRoute(); if (c) { setTyped(c); void check(c); } else if (window.location.hash === "#/redeem" || (redeemHome() && ["", "#", "#/"].includes(window.location.hash))) reset(false); };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!active) return;
    const t = window.setInterval(() => { if (!document.hidden) void refresh(); }, isDemo(code) ? 1000 : 5000);
    const back = () => { if (!document.hidden) void refresh(); };
    document.addEventListener("visibilitychange", back);
    return () => { window.clearInterval(t); document.removeEventListener("visibilitychange", back); };
  }, [active, code]); // eslint-disable-line react-hooks/exhaustive-deps

  const theme = (settings.site_theme ?? "").trim() || pageTheme();
  const buy = buyLink(settings);
  const methods = (contacts.data?.methods ?? []).filter((m) => m.content || m.link);
  const logo = (settings.site_logo_url ?? "").trim();
  const bar = useGlassEdge<HTMLDivElement>();
  const shade = useHmvDarkMode();
  if (store.isPending) return <div className="ui-shell flex min-h-screen items-center justify-center text-sm" data-theme={pageTheme()} style={{ color: "var(--xp-dim)" }}>{tz("正在打开…")}</div>;
  const state = look ? cardState(look) : null;

  return (
    <div className="ui-shell rc min-h-screen" data-theme={theme} lang={lang === "en" ? "en" : "zh-CN"}>
      {theme === "glass" ? (
        <header className="xp-topnav hmv-header">
          <div className="mx-auto flex h-full w-full items-center">
            <a className="hmv-brand min-w-0" href="#/">{logo ? <img src={logo} alt="" className="hmv-brand-logo" /> : <HmvBrandMark name={name} />}<span className="truncate">{name}</span></a>
            <span className="flex-1" />
            <span className="xp-lang-toggle inline-flex flex-none items-center rounded-full p-0.5 text-[12px]" role="group" aria-label="语言 / Language">
              {(["zh", "en"] as const).map((l) => <button key={l} type="button" aria-pressed={lang === l} data-on={lang === l} onClick={() => { saveLang(l); setLang(l); }} className="rounded-full px-2.5 py-1 font-black">{l === "zh" ? "中" : "EN"}</button>)}
            </span>
            <HmvDarkToggle dark={shade.dark} onToggle={shade.toggle} label={shade.label} />
          </div>
        </header>
      ) : (
        <header className="rc-top">
          <div ref={bar} className="rc-bar lg-pane">
            <a className="rc-shop" href="#/">{logo ? <img src={logo} alt="" /> : <span className="lg-mark" aria-hidden>{[...name][0]}</span>}<span>{name}</span></a>
            <button type="button" className="rc-lang" onClick={() => { const l: Lang = lang === "en" ? "zh" : "en"; saveLang(l); setLang(l); }}>{lang === "en" ? "中文" : "English"}</button>
          </div>
        </header>
      )}

      {!look || !state ? (
        <main className="rc-main">
          <RedeemStart name={name} buy={buy} typed={typed} onType={(v) => { setTyped(v); setMsg(""); }} busy={busy} msg={msg} onGo={() => { startOver(typed); void check(typed); }} />
        </main>
      ) : (
        <main className="rc-main rc-two">
          <h1 className="sr-only">{tz("兑换会员")}</h1>
          <div className="rc-side">
            <GlassCard size="side" busy={state[1] === "busy"} tone={state[1]}>
              <div className="rc-face-row"><span className="rc-kind">{look.product || tz("会员兑换卡")}</span></div>
              <span className="rc-shown">GPT-••••-••••-••••-{code.slice(-4)}</span>
              <div className="rc-face-row">
                <span className="rc-small truncate">{look.account || (look.state === "unused" ? tz("还没填账号") : name)}</span>
                <span className="rc-state" data-on={state[1]}><i aria-hidden />{state[0]}</span>
              </div>
            </GlassCard>
            <button type="button" onClick={() => reset(true)} className="rc-swap rc-link" data-ic="refresh">{tz("换一张兑换码")}</button>
            {isDemo(code) ? <DemoDesk onChanged={() => void refresh()} /> : null}
          </div>
          <div>
            {look.state === "unused" ? (
              <section aria-label={tz("提交 Session")} className="rc-panel">
                {look.open ? <><h2>{tz("提交要开通的 ChatGPT 账号")}</h2><SessionForm code={code} look={look} again={false} onDone={() => void refresh()} /></>
                  : <><h2>{tz("现在暂停兑换")}</h2><p className="rc-lead">{tz("兑换码有效，没有用掉。请稍后再来，或联系卖家。")}</p></>}
              </section>
            ) : null}
            {look.state === "active" || look.state === "done" ? <Progress key={`${look.canResubmit ? "again" : "run"}${isDemo(code) ? look.since : ""}`} code={code} look={look} onChanged={() => void refresh()} /> : null}
            {look.state === "void" || look.state === "closed" ? (
              <section aria-label={tz("兑换码不能用")} className="rc-panel">
                <h2>{tz("这张兑换码不能用了")}</h2>
                <p className="rc-lead">{tz("它已经作废或退款。有疑问请联系卖家，并报上兑换码后 4 位。")}</p>
              </section>
            ) : null}
          </div>
        </main>
      )}

      <footer className="rc-end">
        {methods.length ? (
          <section aria-label={tz("联系卖家")}>
            <b>{tz("联系卖家")}</b>
            <ul>{methods.map((m) => <li key={m.id}>{m.name}：{/^(https?:|mailto:|tg:)/i.test(m.link) ? <a href={m.link} target="_blank" rel="noopener noreferrer">{m.content || m.link}</a> : <span className="select-all">{m.content}</span>}</li>)}</ul>
          </section>
        ) : null}
        <nav aria-label={tz("条款")}>
          <a href="#/legal/terms">{tz("服务条款")}</a>
          <a href="#/legal/privacy">{tz("隐私政策")}</a>
          <a href="#/legal/refund">{tz("退款政策")}</a>
          <BuiltWith lang={lang} />
        </nav>
      </footer>
    </div>
  );
}

/** The code as the seller's page prints it, for the address bar; anything odd stays as typed. */
export function tidy(text: string): string {
  const demo = demoCode(text);
  if (demo) return demo;
  const s = text.normalize("NFKC").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const m = /GPT([2-9A-HJKMNP-TV-Z]{16})/.exec(s) ?? /^(?!GPT)([2-9A-HJKMNP-TV-Z]{16})$/.exec(s); // "GPT-" and 13 more characters is a code still being typed
  return m ? `GPT-${m[1]!.match(/.{4}/g)!.join("-")}` : text;
}
