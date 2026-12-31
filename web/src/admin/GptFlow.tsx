// 每单办理流水 (2026-12-31, server/src/modules/gpt_flow.ts)：一单六步连成一条，哪一步出问题一眼看得到；下面按时间列明细。
// 「GPT 自动代充」页的列表和订单详情共用。打开只读自己的库；「再查一次」是店主手动点的，只读地问一次卡台。
import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import { Badge, Button, EmptyState, Skeleton } from "./ui";

export type Flow = Awaited<ReturnType<typeof api.adminGptFlows>>["flows"][number];
type Node = Flow["nodes"][number];

const TONE = { ok: "ok", busy: "gold", warn: "warn", bad: "bad", off: "plain" } as const;
const SAY: Record<Node["state"], string> = { done: "已完成", now: "进行中", wait: "还没到", warn: "要看一下", bad: "出问题了", skip: "不用做" };
const plain = (reason: string) => { const i = reason.indexOf(": "); return i >= 0 ? reason.slice(i + 2) : reason || "没有成功，请稍后再试"; };
const clock = (t: number) => new Date(t).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false, month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
const second = (t: number) => new Date(t).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false, month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });

function Mark({ state, n }: { state: Node["state"]; n: number }) {
  if (state === "done") return <svg viewBox="0 0 20 20" aria-hidden><path d="M4.5 10.6 8.3 14.3 15.5 6" /></svg>;
  if (state === "bad") return <svg viewBox="0 0 20 20" aria-hidden><path d="M5.5 5.5 14.5 14.5M14.5 5.5 5.5 14.5" /></svg>;
  if (state === "warn") return <svg viewBox="0 0 20 20" aria-hidden><path d="M10 4.5v7M10 15.2v.3" /></svg>;
  if (state === "skip") return <svg viewBox="0 0 20 20" aria-hidden><path d="M5.5 10h9" /></svg>;
  return <b aria-hidden>{n}</b>;
}

/** 六个节点。电脑上横着排，手机上竖着排。 */
export function FlowSteps({ nodes }: { nodes: Node[] }) {
  return (
    <ol className="adm-trail" aria-label="办理进度">
      {nodes.map((n, i) => (
        <li key={n.key} data-state={n.state}>
          <i><Mark state={n.state} n={i + 1} /></i>
          <div>
            <b>{n.label}</b><span className="sr-only">（{SAY[n.state]}）</span>
            {n.text ? <span>{n.text}</span> : null}
            {n.at && n.state !== "wait" && n.state !== "skip" ? <time>{clock(n.at)}</time> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** 一单：抬头、六个节点、要处理时的按钮、明细。children = 这一单别的操作（重新办理、取消…）。 */
export function FlowCard({ flow, bare = false, children }: { flow: Flow; bare?: boolean; children?: ReactNode }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  // only the two steps after the success can be asked about again or ticked off by hand
  const open = flow.nodes.filter((n) => (n.key === "renew" || n.key === "unbind") && (n.state === "bad" || n.state === "warn"));
  const waiting = flow.nodes.some((n) => n.key === "unbind" && n.state === "now");
  const act = async (fn: () => Promise<{ ok: boolean; reason: string; text?: string }>, done: string) => {
    setBusy(true); setMsg(null);
    try {
      const r = await fn();
      setMsg({ ok: r.ok, text: r.ok ? r.text || done : plain(r.reason) });
      if (r.ok) await qc.invalidateQueries({ queryKey: ["admin-gpt-flows"] });
    } catch { setMsg({ ok: false, text: "网络错误，请稍后再试" }); }
    finally { setBusy(false); }
  };
  return (
    <article className="adm-trail-card" data-tone={flow.tone} data-bare={bare || undefined}>
      {bare ? null : (
        <header>
          <div><h3>{flow.product || "GPT 代充"}</h3><p><span className="adm-fig">{flow.orderId}</span>{flow.account ? ` · 账号 ${flow.account}` : ""} · {clock(flow.createdAt)}</p></div>
          <Badge tone={TONE[flow.tone]}>{flow.text}</Badge>
        </header>
      )}
      <FlowSteps nodes={flow.nodes} />
      {open.length || waiting ? (
        <div className="adm-trail-acts">
          <Button size="sm" disabled={busy} onClick={() => void act(() => api.adminGptFlowRecheck({ orderId: flow.orderId }), "已经再查了一次")} data-ic="refresh">再查一次</Button>
          {open.map((n) => <Button key={n.key} size="sm" disabled={busy} onClick={() => void act(() => api.adminGptFlowChecked({ orderId: flow.orderId, step: n.key as "renew" | "unbind" }), `已记下：${n.label}你核对过了`)} data-ic="check">{n.label}我核对过了</Button>)}
        </div>
      ) : null}
      {msg ? <p role={msg.ok ? "status" : "alert"} className="adm-prod-msg" data-ok={msg.ok}>{msg.text}</p> : null}
      {children}
      <details className="adm-trail-log">
        <summary>流水明细（{flow.lines.length} 条）</summary>
        <ol>{flow.lines.map((l, i) => <li key={i} data-tone={l.tone || undefined}><time>{second(l.at)}</time><span>{l.text}</span></li>)}</ol>
      </details>
    </article>
  );
}

const live = (flows: Flow[] | undefined) => (flows?.some((f) => f.tone === "busy") ? 8000 : 60_000);
const VIEWS: ["all" | "look" | "busy" | "ok", string][] = [["all", "全部"], ["look", "要处理"], ["busy", "进行中"], ["ok", "办好了"]];
const inView = (f: Flow, v: (typeof VIEWS)[number][0]) => v === "all" || (v === "look" ? f.tone === "bad" || f.tone === "warn" : f.tone === v);

/** 「GPT 自动代充」页最上面的列表。actions = 这一单别的操作。 */
export function GptFlows({ actions }: { actions?: (flow: Flow) => ReactNode }) {
  const [view, setView] = useState<(typeof VIEWS)[number][0]>("all");
  const [all, setAll] = useState(false);
  const q = useQuery({ queryKey: ["admin-gpt-flows"], queryFn: () => api.adminGptFlows({}), refetchInterval: (s) => live(s.state.data?.flows) });
  const flows = q.data?.flows ?? [];
  const shown = flows.filter((f) => inView(f, view));
  const list = all ? shown : shown.slice(0, 8);
  return (
    <section className="adm-trails" aria-label="每单办理流水">
      <header><h2>每单办理流水</h2><p>六步都打勾才算办完。红色是出了问题，黄色要你看一下。</p></header>
      {q.isError || (q.data && !q.data.ok) ? <p role="alert" className="adm-prod-msg" data-ok="false">{q.data ? plain(q.data.reason) : "没加载出来，请刷新页面"}</p> : null}
      {q.isPending ? <Skeleton lines={3} tall /> : null}
      {flows.length ? (
        <div className="adm-trail-views" role="group" aria-label="筛选">
          {VIEWS.map(([k, name]) => <button key={k} type="button" aria-pressed={view === k} onClick={() => { setView(k); setAll(false); }}>{name}<b>{flows.filter((f) => inView(f, k)).length}</b></button>)}
        </div>
      ) : null}
      {q.data?.ok && !shown.length ? <EmptyState text={flows.length ? "这一类现在没有单。" : "还没有单。有人兑换或付款后，每一步会显示在这里。"} /> : null}
      {list.map((f) => <FlowCard key={f.orderId} flow={f}>{actions?.(f)}</FlowCard>)}
      {shown.length > list.length ? <Button onClick={() => setAll(true)} data-ic="more">再看 {shown.length - list.length} 单</Button> : null}
    </section>
  );
}

/** 订单详情里的同一条；不是 GPT 自动代充的单什么都不显示。 */
export function OrderGptFlow({ orderId }: { orderId: string }) {
  const q = useQuery({ queryKey: ["admin-gpt-flows", orderId], queryFn: () => api.adminGptFlows({ orderId }), refetchInterval: (s) => (s.state.data?.flows.length ? live(s.state.data.flows) : false) });
  const f = q.data?.flows[0];
  if (!f) return null;
  return <section aria-label="办理流水" className="adm-trail-in"><div className="adm-trail-in-head"><h3>办理流水</h3><Badge tone={TONE[f.tone]}>{f.text}</Badge></div><FlowCard flow={f} bare /></section>;
}
