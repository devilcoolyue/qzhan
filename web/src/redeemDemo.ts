// 演示兑换码 (2026-12-30)：店主想看顾客兑换时每一步长什么样，又不真的开通。
// 填演示码后，这一页不再问服务器：下面这些回答都是浏览器自己编的，不建订单、不碰卡台、不占每天的单数。
// 真兑换码的字母表里没有 O（server/src/modules/redeem.ts ALPHABET），所以演示码不会和真的撞上；
// 演示 Session 的 accessToken 不是三段，配真兑换码会被服务器当场拒绝。
// 两种走法：页面上的按钮一键模拟某种情况（demoPlay，走得快）；或者像顾客一样贴一份演示 Session（按正常快慢走）。
// 只认 @demo.test 的演示 Session：顾客误用演示码贴了自己的 Session，会被提醒，不会看到假的「已开通」。
import type { api } from "./api";

type Look = Awaited<ReturnType<typeof api.redeemLookup>>;
export const DEMO_CODE = "GPT-SHOW-SHOW-SHOW-SHOW";
const DEMO_CODES = [DEMO_CODE, "GPT-DEMO-DEMO-DEMO-DEMO"]; // 第二张是先给出去的，一样能用
/** 填的是演示码就返回它的标准写法，不是就返回 "" */
export const demoCode = (text: string): string => { const t = text.toUpperCase().replace(/[^A-Z0-9]/g, ""); return DEMO_CODES.find((c) => c.replace(/-/g, "") === t) ?? ""; };
export const isDemo = (code: string): boolean => demoCode(code) !== "";

export type Kind = "success" | "captcha" | "queue" | "tomorrow" | "later" | "expired" | "failed" | "manual";
type Step = { until: number; stage: string; /** 前面还有几单 */ ahead?: number; /** 几天后轮到，0 = 今天 */ days?: number };
type Run = { kind: Kind; email: string; at: number; /** 点过人机验证的时间 */ passed?: number; /** 按钮一键模拟的，走得快 */ fast?: boolean };
/** 每种结果依次显示什么：到第几秒为止（Infinity = 停在这一步） */
const STEPS: Record<Kind, Step[]> = {
  success: [{ until: 6, stage: "submitting" }, { until: 25, stage: "processing" }],
  captcha: [{ until: 6, stage: "submitting" }, { until: Infinity, stage: "captcha" }],
  queue: [{ until: 4, stage: "submitting" }, { until: 11, stage: "queued", ahead: 2 }, { until: 18, stage: "queued", ahead: 1 }, { until: 25, stage: "queued", ahead: 0 }, { until: 31, stage: "submitting" }, { until: 46, stage: "processing" }],
  tomorrow: [{ until: 4, stage: "submitting" }, { until: Infinity, stage: "queued", ahead: 1, days: 1 }],
  later: [{ until: 4, stage: "submitting" }, { until: Infinity, stage: "queued", ahead: 2, days: 2 }],
  expired: [{ until: 6, stage: "submitting" }, { until: Infinity, stage: "session" }],
  failed: [{ until: 6, stage: "submitting" }, { until: 16, stage: "processing" }, { until: Infinity, stage: "manual" }],
  manual: [{ until: 6, stage: "submitting" }, { until: 16, stage: "processing" }, { until: Infinity, stage: "manual" }],
};
const RETRY: ReadonlySet<Kind> = new Set(["expired", "failed"]);
const AFTER_CAPTCHA = 12;
const FAST = 2.5; // 一键模拟时快这么多倍：顺利开通 10 秒走完

const KEY = "qz-redeem-demo"; // 这个标签页里有效，刷新还在，关掉就没了
const load = (): Run | null => { try { const r = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Run | null; return r && r.kind in STEPS ? r : null; } catch { return null; } };
const save = (r: Run) => { try { sessionStorage.setItem(KEY, JSON.stringify(r)); } catch { /* storage blocked */ } };
export const resetDemo = () => { try { sessionStorage.removeItem(KEY); } catch { /* storage blocked */ } };

/** 某一刻页面该显示什么。纯函数，server/tests/redeem.test.ts 直接测。 */
export function demoLook(run: Run | null, now: number): Look {
  const base: Look = {
    ok: true, reason: "ok", state: "unused", open: true, product: "ChatGPT Plus · 1 个月", notice: "", noticeAck: false, mail: false,
    stage: "", ahead: null, days: 0, account: "", canResubmit: false, since: null, doneAt: null, renewalOff: false, orderId: "",
  };
  if (!run) return base;
  const seen: Look = { ...base, account: run.email.replace(/^(..)[^@]*/, "$1***"), since: run.at };
  const done: Look = { ...seen, state: "done", doneAt: now, renewalOff: true };
  const sec = (from: number) => ((now - from) / 1000) * (run.fast ? FAST : 1);
  if (run.kind === "captcha" && run.passed) return sec(run.passed) < AFTER_CAPTCHA ? { ...seen, state: "active", stage: "processing" } : done;
  const step = STEPS[run.kind].find((s) => sec(run.at) < s.until);
  return step ? { ...seen, state: "active", stage: step.stage, ahead: step.ahead ?? null, days: step.days ?? 0, canResubmit: step.until === Infinity && RETRY.has(run.kind) } : done;
}
/** 演示 Session 走哪一种结果；不是演示的返回 null */
export function demoRun(sessionJson: string, now: number): Run | null {
  let email = "";
  try { email = String((JSON.parse(sessionJson) as { user?: { email?: unknown } } | null)?.user?.email ?? "").trim().toLowerCase(); } catch { /* not JSON */ }
  const kind = /^([a-z]+)@demo\.test$/.exec(email)?.[1];
  return kind && Object.hasOwn(STEPS, kind) ? { kind: kind as Kind, email, at: now } : null;
}

/** 一份能贴的演示 Session */
export const demoSession = (kind: Kind = "success"): string => JSON.stringify({ user: { email: `${kind}@demo.test` }, account: { planType: "free" }, accessToken: "demo" });
/** 正在演示哪一种；还没开始是 null */
export const demoKind = (): Kind | null => load()?.kind ?? null;
/** 一键模拟：从第一秒重新走一遍 */
export const demoPlay = (kind: Kind): void => save({ kind, email: `${kind}@demo.test`, at: Date.now(), fast: true });

export const demoApi = {
  redeemLookup: async (_: { code: string }): Promise<Look> => demoLook(load(), Date.now()),
  redeemSubmit: async (a: { sessionJson: string }): Promise<{ ok: boolean; reason: string }> => {
    const run = demoRun(a.sessionJson, Date.now());
    if (!run) return { ok: false, reason: "demo: 这是演示码，只能配演示用的 Session，不会真的开通。要开通请换成买到的兑换码" };
    save(run);
    return { ok: true, reason: "ok" };
  },
  /** 真的会打开一个验证页面；演示里点一下就算通过 */
  passCaptcha: () => { const r = load(); if (r?.kind === "captcha" && !r.passed) save({ ...r, passed: Date.now() }); },
};
