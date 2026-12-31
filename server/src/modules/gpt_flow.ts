// 每单办理流水 (2026-12-31): one GPT 代充 order as six stops in a row, for the owner's page: 收到订单 → 选卡备款 → 提交卡台 → 开通会员 →
// 取消续费 → 删用户绑卡. The last two happen after the customer has their membership, so nothing else in the admin showed when they went wrong.
// Only reads what is already written down (the order's row, the results per attempt, the audit log); it never asks a platform. Pure functions:
// gpt_auto.ts loads the rows (adminGptFlows). 「删用户绑卡」 is our card saved in the customer's ChatGPT account, not the card at OrbitCard.

/** done = went well · now = being worked on · wait = its turn hasn't come · warn = look at it, or the customer has to do something · bad = went wrong · skip = not needed */
export type FlowState = "done" | "now" | "wait" | "warn" | "bad" | "skip";
export type FlowKey = "order" | "prepare" | "submit" | "open" | "renew" | "unbind";
export type FlowNode = { key: FlowKey; label: string; state: FlowState; text: string; at: number | null };
export type FlowLine = { at: number; text: string; tone: "" | "ok" | "warn" | "bad" };
export type FlowTone = "ok" | "busy" | "warn" | "bad" | "off";

export type FlowInput = {
  state: string; queueReason: string; attempt: number; idemKey: string; taskNo: string; region: string; submittedAt: number | null; queuedAt: number | null; updatedAt: number;
  subscriptionCancelled: string;
  /** cards already used and refused */ tried: number;
  /** last 4 of the card in use, "" = none yet */ card: string;
  /** what was topped up on the card for this order, "" = nothing */ fund: string;
  /** did this submission ask for the removal, and how that went ("" = no answer yet) */ asked: boolean; removal: string;
  /** the owner looked at it themselves (「我核对过了」, or closed the to-do) */ checked: { renew?: number; unbind?: number };
  /** why a person has to look, in the order's own words */ why: string;
  order: { redeem: boolean; createdAt: number; paidAt: number | null; deliveredAt: number | null };
  results: { attempt: number; outcome: string; settledUsd: string; card: string; at: number }[];
  audits: { action: string; detail: Record<string, unknown>; at: number }[];
};

const LABEL: Record<FlowKey, string> = { order: "收到订单", prepare: "选卡备款", submit: "提交卡台", open: "开通会员", renew: "取消续费", unbind: "删用户绑卡" };
const str = (v: unknown): string => (typeof v === "string" || typeof v === "number" ? String(v) : "");

export function flowNodes(x: FlowInput): FlowNode[] {
  const lastAt = (action: string): number | null => [...x.audits].reverse().find((a) => a.action === action)?.at ?? null;
  const result = [...x.results].reverse().find((r) => r.attempt === x.attempt) ?? null;
  const why = x.why.replace(/^上游拒绝：/, "卡台没办成：");
  const node = (key: FlowKey, state: FlowState, text = "", at: number | null = null): FlowNode => ({ key, label: LABEL[key], state, text, at });
  const success = x.state === "success";
  const stopped = x.state === "failed" || x.state === "manual";
  // refused by the platform: it failed there, or every card that was allowed has been refused
  const refused = x.state === "failed" || (x.state === "manual" && (x.tried > 0 || !!x.taskNo));
  const sent = success || refused || ["submitted", "captcha", "session", "unknown"].includes(x.state);

  const out: FlowNode[] = [node("order", "done", x.order.redeem ? "兑换码" : "网站下单", x.order.paidAt ?? x.order.createdAt)];

  const cardText = [x.card && `卡 ${x.card}`, x.fund && `补了 $${x.fund}`].filter(Boolean).join("，");
  if (x.state === "cancelled") out.push(node("prepare", "skip", "已取消"));
  else if (x.state === "queued") out.push(node("prepare", /暂停|余额|熔断|扣住|失败|没跑完/.test(x.queueReason) ? "warn" : "now", x.queueReason || "排队中", x.queuedAt));
  else if (stopped && !refused && !x.idemKey) out.push(node("prepare", "bad", why || "没有办成，请看流水", x.updatedAt));
  else if (sent || x.idemKey) out.push(node("prepare", "done", cardText));
  else out.push(node("prepare", "now", "正在选卡"));

  const nth = `第 ${x.attempt} 次${x.region ? `，${x.region}` : ""}`;
  if (x.state === "cancelled" || x.state === "queued") out.push(node("submit", x.state === "queued" ? "wait" : "skip"));
  else if (x.state === "unknown") out.push(node("submit", "bad", "结果不明，请先到卡台查这一单，不要重办", x.submittedAt));
  else if (x.state === "session") out.push(node("submit", "warn", "登录信息失效，等顾客重新提交", x.updatedAt));
  else if (sent) out.push(node("submit", "done", refused && !x.taskNo ? "" : nth, x.submittedAt));
  else if (stopped && x.idemKey) out.push(node("submit", "bad", why || "没有提交成功，请看流水", x.updatedAt));
  else out.push(node("submit", x.idemKey ? "now" : "wait", x.idemKey ? "正在提交" : ""));

  if (success) out.push(node("open", "done", result?.settledUsd ? `卡上扣了 $${result.settledUsd}` : "", result?.at ?? x.order.deliveredAt));
  else if (refused) out.push(node("open", "bad", why || "没有开通成功", result?.at ?? x.updatedAt));
  else if (x.state === "submitted") out.push(node("open", "now", "卡台正在办", x.submittedAt));
  else if (x.state === "captcha") out.push(node("open", "warn", "等顾客完成人机验证", lastAt("gpt_auto.captcha")));
  else out.push(node("open", x.state === "cancelled" ? "skip" : "wait"));

  if (!success) {
    const none = refused || x.state === "cancelled";
    out.push(node("renew", none ? "skip" : "wait", refused ? "没开通，不用取消" : ""), node("unbind", none ? "skip" : "wait", refused ? "没开通，卡台不做这一步" : ""));
    return out;
  }
  if (x.subscriptionCancelled === "true") out.push(node("renew", "done", "下个月不会再扣", result?.at ?? null));
  else if (x.checked.renew) out.push(node("renew", "done", "你核对过了", x.checked.renew));
  else if (x.subscriptionCancelled === "false") out.push(node("renew", "bad", "没取消，下个月可能再扣你的卡"));
  else out.push(node("renew", "warn", "卡台没说清楚，请核对"));

  if (x.removal === "removed") out.push(node("unbind", "done", "已从用户账号移除", lastAt("gpt_auto.card_removed")));
  else if (x.checked.unbind) out.push(node("unbind", "done", "你核对过了", x.checked.unbind));
  else if (!x.asked || x.removal === "not_requested") out.push(node("unbind", "warn", "这一单没有申请删卡，卡可能还在用户账号里"));
  else if (x.removal === "" || x.removal === "pending") out.push(node("unbind", "now", "等卡台的结果"));
  else if (x.removal === "failed") out.push(node("unbind", "bad", "没删掉，卡还在用户账号里"));
  else out.push(node("unbind", "warn", "卡台没给明确结果，请核对"));
  return out;
}

/** The one line on top: the first stop that went wrong, else the first to look at, else the one being worked on. */
export function flowSummary(nodes: FlowNode[]): { tone: FlowTone; text: string } {
  for (const [state, tone] of [["bad", "bad"], ["warn", "warn"], ["now", "busy"], ["wait", "busy"]] as const) {
    const n = nodes.find((v) => v.state === state);
    if (n) return { tone, text: state === "bad" ? `${n.label}出问题了` : state === "warn" ? `${n.label}要看一下` : n.key === "prepare" && n.at ? "在排队" : `正在${n.label}` }; // only a queued order has a time on this stop
  }
  return nodes.some((n) => n.state === "skip") ? { tone: "off", text: "已取消" } : { tone: "ok", text: "六步都办好了" };
}

const REFUSED: Record<string, string> = { busy: "卡台处理中已满，稍后再提", rate: "卡台请求太多，稍后再提", auth: "钥匙认证失败", paused: "卡台暂停接单", session: "登录信息失效，等顾客重新提交", card: "这张卡不能用，换一张", rejected: "卡台没有受理，换一张卡" };
/** Everything that happened, oldest first, in plain words. cardName: a card's id → its last 4. */
export function flowLines(x: FlowInput, cardName: (id: number) => string): FlowLine[] {
  const out: FlowLine[] = [];
  const add = (at: number | null, text: string, tone: FlowLine["tone"] = "") => { if (at) out.push({ at, text, tone }); };
  add(x.order.createdAt, x.order.redeem ? "顾客用兑换码提交了登录信息" : "顾客在网站下单");
  if (!x.order.redeem) add(x.order.paidAt, "确认收到付款", "ok");
  const told = new Set<number>();
  for (const { action, detail: d, at } of x.audits) {
    const why = [str(d.code), str(d.message)].filter(Boolean).join(" ");
    switch (action.replace("gpt_auto.", "")) {
      case "queued": add(at, `排队：${str(d.reason)}`); break;
      case "card_funded": add(at, `给卡 ${cardName(Number(d.cardId))} 补了 $${str(d.amount)}`, "ok"); break;
      case "submit": {
        const ok = d.result === "ok", kind = str(d.result);
        add(at, `第 ${str(d.attempt)} 次提交卡台：卡 ${cardName(Number(d.cardId))}，地区 ${str(d.region)}${ok ? "，已受理" : `。${REFUSED[kind] ?? "没有明确结果"}${str(d.error) ? `（${str(d.error)}）` : ""}`}`, ok ? "ok" : ["busy", "rate"].includes(kind) ? "warn" : "bad");
        break;
      }
      case "captcha": add(at, "卡台要求人机验证，等顾客完成", "warn"); break;
      case "result": {
        told.add(Number(d.attempt));
        if (d.outcome === "succeeded") {
          const usd = x.results.find((r) => r.attempt === Number(d.attempt))?.settledUsd;
          add(at, `会员开通成功${usd ? `，卡上扣了 $${usd}` : ""}`, "ok");
          add(at, d.renewal === "true" ? "自动续费已取消" : d.renewal === "false" ? "自动续费没有取消" : "卡台没说自动续费取消了没有", d.renewal === "true" ? "ok" : d.renewal === "false" ? "bad" : "warn");
        } else add(at, d.outcome === "declined" ? "这张卡被拒付" : `没有开通成功${why ? `：${why}` : ""}`, "bad");
        break;
      }
      case "stopped": add(at, `停下来等人处理：${str(d.reason)}`, "bad"); break;
      case "card_removed": add(at, "支付卡已从用户的 ChatGPT 账号移除", "ok"); break;
      case "card_removal_problem": add(at, d.status === "failed" ? "支付卡没有从用户账号移除" : `不确定支付卡有没有从用户账号移除（卡台返回 ${str(d.status)}）`, "bad"); break;
      case "step_checked": add(at, `你核对过「${LABEL[str(d.step) as FlowKey] ?? ""}」`, "ok"); break;
      case "session_resubmitted": add(at, "顾客重新提交了登录信息"); break;
      case "session_replaced": add(at, "你换了登录信息，重新排队"); break;
      case "requeued": add(at, "你点了重新办理"); break;
      case "cancelled": add(at, "你取消了这一单的自动办理"); break;
    }
  }
  // orders from before the results were written to the log
  for (const r of x.results) {
    if (told.has(r.attempt)) continue;
    if (r.outcome !== "succeeded") { add(r.at, `第 ${r.attempt} 次${r.outcome === "declined" ? "的卡被拒付" : "没有开通成功"}${r.card ? `（卡 ${r.card}）` : ""}`, "bad"); continue; }
    add(r.at, `会员开通成功${r.settledUsd ? `，卡上扣了 $${r.settledUsd}` : ""}`, "ok");
    add(r.at, x.subscriptionCancelled === "true" ? "自动续费已取消" : "自动续费没有确认取消", x.subscriptionCancelled === "true" ? "ok" : "warn");
  }
  add(x.order.deliveredAt, "已交付，顾客能看到结果", "ok");
  return out.map((l, i) => ({ l, i })).sort((a, b) => a.l.at - b.l.at || a.i - b.i).map((v) => v.l);
}
