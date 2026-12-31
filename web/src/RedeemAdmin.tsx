// 后台「兑换码」页（2026-12-29，server/src/modules/redeem.ts）：批量生成一次性兑换码，贴到发卡平台当卡密卖；顾客拿码到本店的兑换页
// 自己开通。这里看每张码到哪一步、导出未使用的、作废，还有「首页只做兑换」和买码网址两个设置。
// 码只在生成和导出时显示一次，列表里只有后 4 位。
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { Badge, Button, ConfirmDialog, EmptyState, Field, goAdmin, Panel, PanelHead, SetGroup, SetRow, Skeleton, Stat, Toggle } from "./admin/ui";

type Data = Awaited<ReturnType<typeof api.adminRedeemList>>;
type StateKey = "" | "unused" | "active" | "attention" | "done" | "void";
const STATE: Record<string, [string, "ok" | "warn" | "bad" | "plain" | "gold"]> = {
  unused: ["未使用", "plain"], active: ["处理中", "gold"], attention: ["要处理", "warn"], done: ["已完成", "ok"], void: ["已作废", "bad"],
};
const FILTERS: [StateKey, string][] = [["", "全部"], ["attention", "要处理"], ["active", "处理中"], ["unused", "未使用"], ["done", "已完成"], ["void", "已作废"]];
const STAGE: Record<string, string> = {
  new: "刚提交", submitting: "正在提交", queued: "排队", submitted: "平台在办", captcha: "等顾客做人机验证", session: "Session 失效，等顾客重贴", failed: "没开通成功，等顾客再试", manual: "没开通成功，等顾客再试或你处理", unknown: "结果不明，要先查原单", cancelled: "已停止",
};
const stageText = (s: string) => { const [k = "", ...why] = s.split("："); return `${STAGE[k] ?? k}${why.length ? `：${why.join("：")}` : ""}`; };
const when = (t: number | null) => (t ? new Date(t).toLocaleString("zh-CN", { hour12: false, month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
const plain = (reason: string) => { const i = reason.indexOf(": "); return i > 0 ? reason.slice(i + 2) : reason || "没有成功，服务端没有说原因"; };
const PAGE = 50;

/** The new or exported codes, once: choose what goes on each line, copy or download. */
function CodesBox({ title, codes, batch, onClose }: { title: string; codes: string[]; batch: string; onClose: () => void }) {
  const [withLink, setWithLink] = useState(true);
  const [msg, setMsg] = useState("");
  const site = window.location.origin;
  const text = codes.map((c) => (withLink ? `${c} 兑换网址 ${site}/#/redeem/${c}` : c)).join("\n");
  const copy = async () => { try { await navigator.clipboard.writeText(text); setMsg(`已复制 ${codes.length} 行`); } catch { setMsg("浏览器不让复制，请点一下文本框，全选后自己复制"); } };
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    a.download = `兑换码-${batch}.txt`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  };
  return (
    <Panel aria-label={title}>
      <PanelHead title={title} aside={`${codes.length} 张`} />
      <p className="adm-field-hint">一行一张，整段贴进发卡平台的卡密库存。带网址的顾客点开就能兑换。</p>
      <label className="mt-3 flex items-center gap-2 text-[14px]"><input type="checkbox" checked={withLink} onChange={(e) => setWithLink(e.target.checked)} />每行带上兑换网址</label>
      <textarea aria-label="兑换码，一行一张" readOnly rows={Math.min(10, codes.length + 1)} value={text} onFocus={(e) => e.currentTarget.select()} className="adm-input mt-3 w-full" style={{ fontFamily: "ui-monospace, monospace", fontSize: 13, lineHeight: 1.6 }} />
      <div className="adm-pay-actions mt-3">
        <Button kind="primary" onClick={() => void copy()} data-ic="copy">复制全部</Button>
        <Button onClick={download} data-ic="down">下载文本文件</Button>
        <Button kind="text" onClick={onClose} data-ic="power">关掉</Button>
        {msg ? <span role="status" className="adm-field-hint">{msg}</span> : null}
      </div>
    </Panel>
  );
}

export function RedeemAdmin() {
  const qc = useQueryClient();
  const [state, setState] = useState<StateKey>("");
  const [batch, setBatch] = useState("");
  const [q, setQ] = useState("");
  const [asked, setAsked] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const list = useQuery({ queryKey: ["admin-redeem", state, batch, asked, limit], queryFn: () => api.adminRedeemList({ state, batch, q: asked, limit }), placeholderData: (p: Data | undefined) => p, refetchInterval: 15_000 });
  const balance = useQuery({ queryKey: ["admin-gpt-balance"], queryFn: () => api.adminGptAutoBalance({}), staleTime: 60_000, retry: false });
  const [making, setMaking] = useState(false);
  const [form, setForm] = useState({ specId: 0, count: "10", note: "" });
  const [shown, setShown] = useState<{ title: string; codes: string[]; batch: string } | null>(null);
  const [voiding, setVoiding] = useState<{ ids?: number[]; batch?: string; title: string; text: string } | null>(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [msgLow, setMsgLow] = useState(false); // the settings are at the foot of a long page: their answer is shown there
  const [buyUrl, setBuyUrl] = useState<string | null>(null);
  const [buyText, setBuyText] = useState<string | null>(null);

  const d = list.data;
  const reload = () => qc.invalidateQueries({ queryKey: ["admin-redeem"] });
  const run = async (key: string, fn: () => Promise<{ ok: boolean; reason: string }>, okText: string) => {
    setBusy(key); setMsg(null); setMsgLow(key.startsWith("set:"));
    try {
      const r = await fn();
      setMsg(r.ok ? (okText ? { ok: true, text: okText } : null) : { ok: false, text: plain(r.reason) });
      await reload();
      return r.ok;
    } catch (e) { setMsg({ ok: false, text: `没有成功：${e instanceof Error ? e.message : "网络错误"}，请再试一次` }); return false; }
    finally { setBusy(""); }
  };

  if (list.isPending) return <div className="adm-orders"><div className="adm-prod-head"><h1>兑换码</h1></div><Skeleton lines={4} tall /></div>;
  if (!d?.ok) return <div className="adm-orders"><div className="adm-prod-head"><h1>兑换码</h1></div><p role="alert" className="adm-prod-msg">{d ? plain(d.reason) : "没加载出来，请刷新再试"}</p></div>;
  const specId = form.specId || d.products[0]?.specId || 0;
  const count = Number(form.count);
  const make = () => run("make", async () => {
    const r = await api.adminRedeemGenerate({ specId, count, note: form.note.trim() });
    if (r.ok) { setShown({ title: "新做的兑换码", codes: r.codes, batch: r.batch }); setMaking(false); setForm({ ...form, note: "" }); }
    return r;
  }, "");
  const exportBatch = (b: string) => run(`export:${b}`, async () => {
    const r = await api.adminRedeemExport({ batch: b });
    if (r.ok && r.codes.length) setShown({ title: `批次 ${b} 未使用的兑换码`, codes: r.codes, batch: b });
    return r.ok && !r.codes.length ? { ok: false, reason: "这一批没有未使用的码了" } : r;
  }, "");
  const save = (key: string, value: string, okText: string) => run(`set:${key}`, () => api.adminUpdateSetting({ key, value } as { apiKey: string; key: string; value: string }), okText);
  const said = msg ? <p role={msg.ok ? "status" : "alert"} className="adm-prod-msg" data-ok={msg.ok ? "true" : "false"}>{msg.text}</p> : null;
  const total = Object.values(d.counts).reduce((a, b) => a + b, 0);
  const bal = balance.data?.ok ? balance.data.availableUsd : "";

  return (
    <div className="adm-orders">
      <div className="adm-prod-head"><h1>兑换码</h1>{making || !total ? null : <Button kind="primary" onClick={() => { setMaking(true); setMsg(null); }} data-ic="ticket">生成兑换码</Button>}</div>
      <p className="adm-orders-hint">贴到发卡平台当卡密卖，顾客拿到码，来本店兑换页自己开通。</p>

      {!d.products.length ? <p role="alert" className="adm-prod-msg">还没有接上「GPT 自动代充」的商品，先去 <button type="button" className="underline" onClick={() => goAdmin("gptauto")}>GPT 自动代充</button> 选好商品和套餐。</p>
        : !d.gptOn ? <p role="alert" className="adm-prod-msg">「GPT 自动代充」总开关没开，顾客现在兑换不了（码不会用掉）。<button type="button" className="underline" onClick={() => goAdmin("gptauto")} data-ic="open">去打开</button></p> : null}

      {total ? (
        <Panel aria-label="总数">
          <div className="adm-stats">
            <Stat label="未使用" value={d.counts.unused} />
            <Stat label="处理中" value={d.counts.active} />
            <Stat label="要处理" value={d.counts.attention} />
            <Stat label="已完成" value={d.counts.done} />
            <Stat label="已作废" value={d.counts.void} />
          </div>
          <p className="adm-field-hint adm-stats-note">
            {bal ? `OrbitCard 余额 $${bal}。` : balance.isPending ? "正在查 OrbitCard 余额…" : "OrbitCard 余额没查到。"}
            {d.dailyCap > 0 ? `每天最多办 ${d.dailyCap} 单，多出来的自动排到第二天。` : "每天办多少单不限。"}
            {" "}<button type="button" className="underline" onClick={() => goAdmin("gptauto")} data-ic="gear">改每天的单数</button>
          </p>
        </Panel>
      ) : null}

      {making || (!total && d.products.length) ? (
        <Panel aria-label="生成兑换码">
          <PanelHead title="生成兑换码" />
          <div className="adm-inst-form">
            <Field label="兑换哪个商品">{(id) => <select id={id} className="adm-input" value={specId} onChange={(e) => setForm({ ...form, specId: Number(e.target.value) })}>{d.products.map((p) => <option key={p.specId} value={p.specId}>{p.name}</option>)}</select>}</Field>
            <Field label="几张（1–500）">{(id) => <input id={id} className="adm-input" inputMode="numeric" value={form.count} onChange={(e) => setForm({ ...form, count: e.target.value.replace(/\D/g, "").slice(0, 3) })} />}</Field>
            <Field label="备注（自己看，选填）">{(id) => <input id={id} className="adm-input" maxLength={60} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="如 链动 1 月第一批" />}</Field>
          </div>
          <div className="adm-pay-actions mt-3">
            <Button kind="primary" disabled={!!busy || !specId || !(count >= 1 && count <= 500)} onClick={() => void make()} data-ic="plus">{busy === "make" ? "正在生成…" : `生成 ${count >= 1 ? count : ""} 张`}</Button>
            {total ? <Button kind="text" onClick={() => setMaking(false)}>先不做</Button> : null}
          </div>
        </Panel>
      ) : null}

      {shown ? <CodesBox key={shown.codes[0]} {...shown} onClose={() => setShown(null)} /> : null}
      {msgLow ? null : said}

      {d.batches.length ? (
        <Panel aria-label="批次">
          <PanelHead title="批次" aside={`${d.batches.length} 批`} />
          <ul className="adm-audit-list">{d.batches.map((b) => (
            <li key={b.batch} className="adm-audit-row flex-wrap">
              <div className="adm-audit-main" style={{ flex: "1 1 220px" }}><b>{b.note || b.product}</b><span>{b.note ? `${b.product} · ` : ""}{when(b.createdAt)} · 共 {b.total} 张，未使用 {b.unused}，已完成 {b.done}{b.void ? `，已作废 ${b.void}` : ""}</span></div>
              <div className="adm-pay-actions">
                <Button size="sm" onClick={() => { setBatch(batch === b.batch ? "" : b.batch); setLimit(PAGE); }} data-ic={batch === b.batch ? "list" : "filter"}>{batch === b.batch ? "看全部" : "只看这批"}</Button>
                <Button size="sm" disabled={!b.unused || !!busy} onClick={() => void exportBatch(b.batch)} data-ic="down">导出未使用的</Button>
                <Button size="sm" kind="danger" disabled={!b.unused || !!busy} onClick={() => setVoiding({ batch: b.batch, title: `作废这一批未使用的 ${b.unused} 张`, text: "作废后这些码都不能再兑换。已经在发卡平台上架的，请先在那边下架。" })} data-ic="ban">作废未使用的</Button>
              </div>
            </li>
          ))}</ul>
        </Panel>
      ) : null}

      {total ? (
        <Panel aria-label="每张兑换码">
          <PanelHead title={batch ? "这一批的兑换码" : "每张兑换码"} aside={`${d.total} 张`} />
          <form className="adm-pay-actions" onSubmit={(e) => { e.preventDefault(); setAsked(q.trim()); setLimit(PAGE); }}>
            <select aria-label="状态" className="adm-input" value={state} onChange={(e) => { setState(e.target.value as StateKey); setLimit(PAGE); }}>{FILTERS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
            <input aria-label="搜索兑换码" className="adm-input min-w-0 flex-1" value={q} onChange={(e) => { setQ(e.target.value); if (!e.target.value) setAsked(""); }} placeholder="整张码、后 4 位、订单号" />
            <Button type="submit" data-ic="search">搜索</Button>
          </form>
          {d.items.length ? <ul className="adm-audit-list mt-2">{d.items.map((c) => {
            const [label, tone] = STATE[c.state] ?? STATE.unused!;
            const stoppable = c.state === "unused" || (c.state === "attention" && !c.stage.startsWith("unknown")) || (c.state === "active" && c.stage.startsWith("queued"));
            return (
              <li key={c.id} className="adm-audit-row flex-wrap">
                <div className="adm-audit-main">
                  <b><Badge tone={tone}>{label}</Badge><span className="adm-fig">···{c.tail}</span>{c.account ? ` ${c.account}` : ""}</b>
                  <span>{[c.stage ? stageText(c.stage) : "", c.doneAt ? `${when(c.doneAt)} 开通` : c.usedAt ? `${when(c.usedAt)} 提交` : `${when(c.createdAt)} 生成`, c.orderId ? `订单 ${c.orderId}` : ""].filter(Boolean).join(" · ")}</span>
                </div>
                <div className="adm-pay-actions">
                  {c.state === "attention" ? <Button size="sm" onClick={() => goAdmin("gptauto")} data-ic-end="right">去处理</Button> : null}
                  {stoppable ? <Button size="sm" kind="danger" disabled={!!busy} onClick={() => setVoiding({ ids: [c.id], title: `作废兑换码 ···${c.tail}`, text: c.state === "unused" ? "作废后这张码不能再兑换。" : "这一单会停止办理，顾客提交的 Session 会清除，这张码不能再用。钱请在发卡平台退给顾客。" })} data-ic="ban">作废</Button> : null}
                </div>
              </li>
            );
          })}</ul> : <p className="adm-field-hint mt-3">没有符合的兑换码。</p>}
          {d.total > d.items.length && limit < 200 ? <div className="adm-pay-actions mt-3"><Button onClick={() => setLimit(200)} data-ic="more">多看一些</Button></div> : d.total > d.items.length ? <p className="adm-field-hint mt-3">只显示最近 {d.items.length} 张，其余请用搜索。</p> : null}
        </Panel>
      ) : d.products.length ? null : <EmptyState text="接好 GPT 自动代充以后，在这里生成兑换码。" />}

      <SetGroup title="首页和购买入口" rows foot={<>兑换页的地址一直是 {window.location.host}/#/redeem，首页换不换都能打开。</>}>
        <SetRow label="首页只做兑换" hint="打开后，顾客进本店首页看到的就是兑换页，不再直接卖东西">
          <Toggle checked={d.home} label="首页只做兑换" disabled={!!busy} onChange={(on) => void save("redeem_home", on ? "1" : "0", on ? "首页已换成兑换页" : "首页已换回商店")} />
        </SetRow>
        <Field label="购买链接：网址" hint={d.buyUrl ? "兑换码输入框旁边已经有这个链接，顾客点了会在新页面打开。清空再保存，链接就不显示" : "填链动小铺的商品链接，兑换码输入框旁边就会出现「还没有兑换码？去链动小铺购买」。不填就不显示"}>{(id) => (
            <div className="adm-row-side">
              <input id={id} className="adm-input min-w-0 flex-1" inputMode="url" placeholder="https://" value={buyUrl ?? d.buyUrl} onChange={(e) => setBuyUrl(e.target.value)} />
              <Button size="sm" disabled={!!busy || buyUrl === null || buyUrl.trim() === d.buyUrl} onClick={() => void save("redeem_buy_url", (buyUrl ?? "").trim(), "购买网址已保存").then((ok) => { if (ok) setBuyUrl(null); })} data-ic="check">保存</Button>
            </div>
          )}</Field>
        <Field label="购买链接：上面的字（选填）" hint="最多 12 个字，不填就写「去链动小铺购买」">{(id) => (
            <div className="adm-row-side">
              <input id={id} className="adm-input min-w-0 flex-1" maxLength={12} placeholder="去链动小铺购买" value={buyText ?? d.buyText} onChange={(e) => setBuyText(e.target.value)} />
              <Button size="sm" disabled={!!busy || buyText === null || buyText.trim() === d.buyText} onClick={() => void save("redeem_buy_text", (buyText ?? "").trim(), "链接上的字已保存").then((ok) => { if (ok) setBuyText(null); })} data-ic="check">保存</Button>
            </div>
          )}</Field>
      </SetGroup>
      {msgLow ? said : null}

      <ConfirmDialog open={!!voiding} title={voiding?.title ?? ""} consequence={voiding?.text ?? ""} reversible={false} confirmLabel="作废" danger busy={busy === "void"} onCancel={() => setVoiding(null)}
        onConfirm={() => { const v = voiding!; void run("void", () => api.adminRedeemVoid({ ids: v.ids ?? [], batch: v.batch ?? "" }), "已作废").then(() => setVoiding(null)); }} />
    </div>
  );
}
