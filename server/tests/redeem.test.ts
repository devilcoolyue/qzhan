// 兑换码 (2026-12-29, modules/redeem.ts): codes made by the owner, sold somewhere else, redeemed on this shop's page. A fake OrbitCard
// answers in the documented shapes; nothing here talks to the real one.
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { OWNER_KEY, startServer, type TestServer } from "./helpers";
import { levelOf } from "../../web/src/LiquidWord";
import { DEMO_CODE, demoCode, demoLook, demoRun, demoSession, isDemo } from "../../web/src/redeemDemo";

const calls: { path: string; body: any }[] = [];
const up = { available: "500.00", create: [] as ((body: any) => Response | Promise<Response>)[], results: new Map<string, any>(), cards: new Map<number, string>() };
const json = (data: unknown, status = 200) => Response.json(data, { status });
const ok = (data: unknown) => json({ code: 0, msg: "ok", data });
const upstream = Bun.serve({
  port: 0,
  async fetch(req) {
    const path = new URL(req.url).pathname.replace("/api/open/v1/", "");
    const body: any = await req.json().catch(() => ({}));
    calls.push({ path, body });
    switch (path) {
      case "getAccountBalance": return ok({ available_balance: up.available, frozen_balance: "0.00", total_balance: up.available, updated_at: new Date().toISOString() });
      case "getSubscriptionPlans": return ok({ enabled: true, tier_id: 1, tier_name: "VIP1", plans: [{ type: "gpt-plus", name: "ChatGPT Plus", service_fee: "0.15" }] });
      case "getSubscriptionPaymentRegions": return ok({ plan_type: body.plan_type, payment_regions: [{ code: "PH", default: true }] });
      case "getCardList": return ok({ list: [...up.cards].map(([id, balance]) => ({ card_id: id, status: "ACTIVE", balance, masked_card_number: `5123********${String(id).padStart(4, "0")}` })), page: 1, page_size: 100, total: up.cards.size });
      case "cardTransaction": return ok({ list: [], page: 1, page_size: 100, total: 0 });
      case "createSubscription": {
        const next = up.create.shift();
        if (next) return next(body);
        return json({ code: 0, msg: "ok", data: { task_no: `SUB-${body.client_order_no}`, client_order_no: body.client_order_no, status: "running" } }, 201);
      }
      case "getSubscription": {
        const key = body.task_no ?? body.client_order_no;
        return ok({ orderId: key, task_no: key, status: "processing", task_status: "running", subscription_succeeded: null, ...up.results.get(key) });
      }
    }
    return json({ code: 404 }, 404);
  },
});

let s: TestServer;
beforeAll(async () => {
  s = await startServer({ ORBITCARD_TIMEOUT_MS: "800" });
  s.db.query("INSERT INTO api_instances (key, name, type, mode, enabled, base_url, config_json) VALUES ('orbit-gpt', 'Orbitcard GPT', 'orbitcard', 'live', 1, ?, ?)").run(`http://127.0.0.1:${upstream.port}`, JSON.stringify({ api_key: "k", api_secret: "s" }));
  // off the shelf on purpose: the shop itself sells nothing, the codes still open it
  s.db.exec("UPDATE specs SET upstream_code = 'gpt-plus', inventory_mode = 'unlimited', is_sellable = 0, must_read = '请先看清楚', must_read_ack = 1 WHERE id = 2");
  const lib = await s.call("adminSaveFulfillmentMethod", { apiKey: OWNER_KEY, method: { name: "GPT 会员代充", boundInstanceKey: "orbit-gpt" } });
  s.db.query("INSERT INTO spec_fulfillment_methods (spec_id, fulfillment_method_id, sort_order) VALUES (2, ?, 0)").run(lib.id);
}, 60_000);
afterAll(async () => { await s?.stop(); upstream.stop(true); });

const setting = (k: string, v: string) => s.db.query("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").run(k, v);
beforeEach(() => {
  calls.length = 0;
  Object.assign(up, { available: "500.00", create: [] });
  up.results.clear(); up.cards.clear(); up.cards.set(11, "100.00");
  for (const t of ["gpt_auto_orders", "gpt_card_pool", "gpt_card_declines", "gpt_region_results", "gpt_upstream_ledger", "alert_throttle", "anomalies", "gpt_redeem_codes"]) s.db.exec(`DELETE FROM ${t}`);
  s.db.exec("DELETE FROM job_state WHERE key LIKE 'gpt_%' OR key LIKE 'superwatchdog_%'");
  s.db.query("INSERT INTO job_state (key, value) VALUES ('gpt_pool_seeded', '{\"at\":1}')").run();
  s.db.query("INSERT INTO gpt_card_pool (provider_card_id, last4, status, consecutive_declines, created_at, updated_at) VALUES (11, '0011', 'active', 0, 0, 0)").run();
  s.db.exec("UPDATE fulfillment_steps SET status = 'failed' WHERE status IN ('处理中', '排队', '待人工', '结果未知')");
  s.db.exec("UPDATE orders SET voided = 1 WHERE voided = 0");
  setting("gpt_auto_enabled", "1"); setting("gpt_daily_cap", "0"); setting("gpt_pool_target", "0"); setting("gpt_region_allowlist", ""); setting("legal_consent_required", "0"); setting("delivery_floor_enabled", "0");
});

const session = (email = "buyer@gmail.com", extra: Record<string, unknown> = {}) => JSON.stringify({ accessToken: "aaa.bbb-secret.ccc", user: { email }, expires: new Date(Date.now() + 86_400_000).toISOString(), ...extra });
const make = async (count = 1): Promise<string[]> => (await s.call("adminRedeemGenerate", { apiKey: OWNER_KEY, specId: 2, count, note: "首批" })).codes;
const submit = (code: string, extra: Record<string, unknown> = {}) => s.call("redeemSubmit", { code, sessionJson: session(), mustReadAck: true, ...extra });
const look = (code: string) => s.call("redeemLookup", { code });
const codeRow = (code: string) => s.db.query("SELECT * FROM gpt_redeem_codes WHERE tail = ?").get(code.slice(-4)) as any;
const orderOf = (code: string) => s.db.query("SELECT * FROM orders WHERE id = ?").get(codeRow(code).order_id) as any;
const gpt = (code: string) => s.db.query("SELECT * FROM gpt_auto_orders WHERE order_id = ?").get(codeRow(code).order_id) as any;
const creates = () => calls.filter((c) => c.path === "createSubscription");
const succeed = async (code: string) => {
  up.results.set(gpt(code).task_no, { status: "succeeded", subscription_succeeded: true, subscriptionCancelled: true, payment: { amount: 15.35, currency: "USD" } });
  await s.call("adminPollFulfillment", { apiKey: OWNER_KEY });
};
const fail = async (code: string) => {
  up.results.set(gpt(code).task_no, { status: "failed", subscription_succeeded: false, error: { code: "account_not_eligible", message: "x" } });
  await s.call("adminPollFulfillment", { apiKey: OWNER_KEY });
};
const list = (extra: Record<string, unknown> = {}) => s.call("adminRedeemList", { apiKey: OWNER_KEY, ...extra });

describe("兑换码本身", () => {
  test("made with a good random source, kept sealed, never in clear in the database or the audit log", async () => {
    const codes = await make(30);
    expect(new Set(codes).size).toBe(30);
    for (const c of codes) expect(c).toMatch(/^GPT(-[2-9A-HJKMNP-TV-Z]{4}){4}$/);
    const dump = JSON.stringify(s.db.query("SELECT * FROM gpt_redeem_codes").all()) + JSON.stringify(s.db.query("SELECT * FROM audit_log").all());
    for (const c of codes) expect(dump).not.toContain(process.env.SA_ENCRYPTION_KEY ? c : `"${c}"`);
    const batch = codeRow(codes[0]!).batch;
    expect((await s.call("adminRedeemExport", { apiKey: OWNER_KEY, batch })).codes.sort()).toEqual([...codes].sort());
  });

  test("found however it was pasted", async () => {
    const [code] = await make();
    const bare = code!.replace(/-/g, "");
    for (const text of [code!, code!.toLowerCase(), bare, bare.slice(3), ` ${code!.replace(/-/g, " ")} `, code!.replace(/-/g, "－"), `卡密：${code}\n兑换网址 https://shop.example/#/redeem/${code}`]) expect((await look(text)).state, text).toBe("unused");
  });

  test("only the owner makes, lists and exports codes; only for a product on GPT 自动代充", async () => {
    for (const [a, args] of [["adminRedeemGenerate", { specId: 2, count: 1 }], ["adminRedeemList", {}], ["adminRedeemExport", { batch: "x" }], ["adminRedeemVoid", { batch: "x" }]] as const) expect((await s.call(a, { ...args, apiKey: "nope" })).ok, a).toBe(false);
    expect((await s.call("adminRedeemGenerate", { apiKey: OWNER_KEY, specId: 1, count: 1 })).reason).toStartWith("bad_spec");
  });
});

describe("演示兑换码", () => {
  const session = (email: string) => JSON.stringify({ user: { email }, account: { id: "demo", planType: "free" }, accessToken: "demo-token" });
  /** what the page shows after n seconds */
  const after = (kind: string, sec: number, passed?: number) => { const l = demoLook({ ...demoRun(session(`${kind}@demo.test`), 0)!, ...(passed ? { passed: passed * 1000 } : {}) }, sec * 1000); return l.state === "active" ? l.stage + (l.stage === "queued" ? `+${l.ahead}+${l.days}` : "") + (l.canResubmit ? "+again" : "") : l.state; };

  test("never a real code, and the server refuses a demo session on a real one", async () => {
    const first = "GPT-DEMO-DEMO-DEMO-DEMO"; // given out before DEMO_CODE: still works
    for (const c of [DEMO_CODE, first]) { expect((await s.call("redeemLookup", { code: c })).ok).toBe(false); expect(demoCode(` ${c.toLowerCase().replace(/-/g, " ")} `)).toBe(c); }
    const [code] = await make();
    const n = calls.length;
    expect((await submit(code!, { sessionJson: session("success@demo.test") })).reason).toStartWith("bad_session");
    expect((await s.call("redeemLookup", { code })).state).toBe("unused");
    expect(calls.slice(n).filter((c) => c.path === "createSubscription")).toEqual([]);
    expect(isDemo(code!)).toBe(false);
    for (const t of [DEMO_CODE, DEMO_CODE.toLowerCase(), DEMO_CODE.replace(/-/g, " ")]) expect(isDemo(t)).toBe(true);
  });

  test("each demo session leads to its own ending; anything else is turned away", () => {
    expect(demoLook(null, 0).state).toBe("unused");
    expect([1, 10, 30].map((t) => after("success", t))).toEqual(["submitting", "processing", "done"]);
    expect([1, 100].map((t) => after("captcha", t))).toEqual(["submitting", "captcha"]);
    expect([101, 113].map((t) => after("captcha", t, 100))).toEqual(["processing", "done"]);
    expect([1, 10, 15, 20, 30, 40, 50].map((t) => after("queue", t))).toEqual(["submitting", "queued+2+0", "queued+1+0", "queued+0+0", "submitting", "processing", "done"]);
    expect([after("tomorrow", 99), after("later", 99), after("expired", 99), after("failed", 99), after("manual", 99)]).toEqual(["queued+1+1", "queued+2+2", "session+again", "manual+again", "manual"]);
    expect(demoLook(demoRun(session("success@demo.test"), 0), 1000).account).toBe("su***@demo.test");
    for (const t of [session("someone@example.com"), session("other@demo.test"), session("constructor@demo.test"), "null", "not json", "{}"]) expect(demoRun(t, 0)).toBeNull();
  });

  test("一键模拟 walks the same steps, faster; the sample session it offers is one the demo takes", () => {
    const at = (kind: "success" | "queue" | "captcha", sec: number, passed?: number) => { const l = demoLook({ kind, email: `${kind}@demo.test`, at: 0, fast: true, ...(passed ? { passed: passed * 1000 } : {}) }, sec * 1000); return l.state === "active" ? l.stage : l.state; };
    expect([1, 5, 11].map((t) => at("success", t))).toEqual(["submitting", "processing", "done"]);
    expect([1, 4, 11, 15, 19].map((t) => at("queue", t))).toEqual(["submitting", "queued", "submitting", "processing", "done"]);
    expect([at("captcha", 60), at("captcha", 61, 60), at("captcha", 66, 60)]).toEqual(["captcha", "processing", "done"]);
    expect(demoRun(demoSession(), 0)?.kind).toBe("success");
  });

  test("the demo module asks the server nothing", async () => {
    const src = await Bun.file(new URL("../../web/src/redeemDemo.ts", import.meta.url)).text();
    expect(src).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|\bapi\.\w+\(/);
    expect(src.match(/^import .*$/gm)).toEqual(['import type { api } from "./api";']);
  });
});

test("等待动画: the letters only ever rise, and never look full before the order is done", () => {
  const minutes = [0, 0.1, 0.5, 1, 3, 5, 20, 600].map((m) => m * 60_000);
  for (const stage of ["submitting", "retrying", "queued", "processing", "captcha"]) {
    const l = minutes.map((ms) => levelOf(stage, ms, 5));
    expect(l).toEqual([...l].sort((a, b) => a - b));
    expect(Math.max(...l)).toBeLessThan(0.76);
  }
  expect(levelOf("processing", 0, 5)).toBeGreaterThan(levelOf("submitting", 600_000, 5));
});

describe("兑换", () => {
  test("code + session → the order runs like a paid one, is delivered, and the same code shows the progress", async () => {
    const [code] = await make();
    expect(await look(code!)).toMatchObject({ ok: true, state: "unused", open: true, notice: "请先看清楚", noticeAck: true });
    expect(await submit(code!)).toEqual({ ok: true, reason: "ok" });
    expect(creates().length).toBe(1);
    const o = orderOf(code!);
    expect(o).toMatchObject({ status: "已支付", payment_status: "已确认", paid_source: "redeem_code", payable_yuan: 0, payment_method: "redeem", hold_status: "" });
    expect(o.email).toBe(`${o.id.toLowerCase()}@redeem.invalid`);
    expect(await look(code!)).toMatchObject({ state: "active", stage: "processing", account: "bu***@gmail.com", canResubmit: false, orderId: o.id });
    await succeed(code!);
    expect(await look(code!)).toMatchObject({ state: "done", stage: "", canResubmit: false, renewalOff: true });
    expect(orderOf(code!).status).toBe("已交付");
    expect((await submit(code!)).reason).toStartWith("done");
    expect(creates().length).toBe(1);
    // the session was only in the order's sealed fields; the hourly wipe (jobs) clears those once it is delivered
    s.db.query("UPDATE orders SET secret_fields_enc = '' WHERE id = ?").run(o.id);
    for (const t of (s.db.query("SELECT name FROM sqlite_master WHERE type = 'table'").all() as any[]).map((x) => x.name)) expect(JSON.stringify(s.db.query(`SELECT * FROM "${t}"`).all()).includes("bbb-secret"), t).toBe(false);
  });

  test("two clicks at once make one order", async () => {
    const [code] = await make();
    const n = () => (s.db.query("SELECT COUNT(*) n FROM orders WHERE payment_method = 'redeem'").get() as any).n;
    const was = n();
    const r = await Promise.all([submit(code!), submit(code!), submit(code!)]);
    expect(r.filter((x) => x.ok).length).toBe(1);
    expect(n() - was).toBe(1);
    expect(creates().length).toBe(1);
  });

  test("the page is not kept waiting while the platform answers", async () => {
    const [code] = await make();
    up.create.push(async (body) => { await Bun.sleep(5000); return json({ code: 0, msg: "ok", data: { task_no: "SUB-SLOW", client_order_no: body.client_order_no, status: "running" } }, 201); });
    const t = Date.now();
    expect((await submit(code!)).ok).toBe(true);
    expect(Date.now() - t).toBeLessThan(4500);
    expect(await look(code!)).toMatchObject({ state: "active", stage: "submitting" });
    expect((await submit(code!)).ok).toBe(false);
    await Bun.sleep(3500);
    expect(await look(code!)).toMatchObject({ stage: "processing" });
    expect(creates().length).toBe(1);
  }, 20_000);

  test("refused without using the code up: bad or expired session, no consent, unread notice, the switch off", async () => {
    const [code] = await make();
    const legal = { agreed: false, versions: {} };
    expect((await submit(code!, { sessionJson: "{}" })).reason).toStartWith("bad_session");
    expect((await submit(code!, { sessionJson: "not json" })).reason).toStartWith("bad_session");
    expect((await submit(code!, { sessionJson: session("a@b.com", { expires: new Date(Date.now() + 60_000).toISOString() }) })).reason).toStartWith("expired");
    expect((await submit(code!, { email: "nope" })).reason).toStartWith("bad_email");
    expect((await submit(code!, { mustReadAck: false })).reason).toStartWith("must_read_ack_required");
    setting("legal_consent_required", "1");
    expect((await submit(code!, { legal })).reason).toStartWith("legal_required");
    setting("legal_consent_required", "0");
    setting("gpt_auto_enabled", "0");
    expect(await look(code!)).toMatchObject({ state: "unused", open: false });
    expect((await submit(code!)).reason).toStartWith("closed");
    expect(codeRow(code!)).toMatchObject({ status: "unused", order_id: "" });
    expect(creates().length).toBe(0);
  });

  test("not opened: the same code goes again with another account, as a new submission; never while the platform may have taken it", async () => {
    const [code] = await make();
    await submit(code!);
    expect((await submit(code!, { sessionJson: session("other@gmail.com") })).reason).toStartWith("not_waiting");
    await fail(code!);
    expect(await look(code!)).toMatchObject({ state: "active", stage: "manual", canResubmit: true });
    expect((await list({ state: "attention" })).items.map((x: any) => x.tail)).toEqual([code!.slice(-4)]);
    // the switch off is no reason to burn an attempt
    expect((await submit(code!, { sessionJson: "{}" })).reason).toStartWith("bad_session");
    expect((await submit(code!, { sessionJson: session("other@gmail.com") })).ok).toBe(true);
    expect(await look(code!)).toMatchObject({ stage: "processing", account: "ot***@gmail.com", canResubmit: false });
    const [a, b] = creates();
    expect(b!.body.client_order_no).not.toBe(a!.body.client_order_no);
    expect((s.db.query("SELECT COUNT(*) n FROM anomalies WHERE order_id = ? AND kind IN ('fulfillment_failed','gpt_refund_todo') AND resolved_at IS NULL").get(codeRow(code!).order_id) as any).n).toBe(0);
    await succeed(code!);
    expect((await look(code!)).state).toBe("done");
  });

  test("an unclear answer from the platform: nothing may be sent again with this code", async () => {
    const [code] = await make();
    up.create.push(() => json({ code: 59018, msg: "request failed", request_error: { code: "relay_timeout", submission_outcome: "unknown" }, data: null }, 502));
    await submit(code!);
    expect(gpt(code!).state).toBe("unknown");
    expect(await look(code!)).toMatchObject({ stage: "manual", canResubmit: false });
    expect((await submit(code!)).reason).toStartWith("not_waiting");
    expect((await s.call("adminRedeemVoid", { apiKey: OWNER_KEY, ids: [codeRow(code!).id] })).ok).toBe(false);
    expect(creates().length).toBe(1);
  });

  test("over the daily cap the code waits for tomorrow, in its place, and goes on by itself", async () => {
    setting("gpt_daily_cap", "1");
    const [a, b] = await make(2);
    await submit(a!);
    expect((await submit(b!)).ok).toBe(true);
    expect(await look(b!)).toMatchObject({ state: "active", stage: "queued", ahead: 1, days: 1, account: "bu***@gmail.com" });
    await s.call("adminGptAutoTick", { apiKey: OWNER_KEY });
    expect(creates().length).toBe(1);
    await succeed(a!);
    await s.call("adminGptAutoTick", { apiKey: OWNER_KEY });
    expect(creates().length).toBe(1); // done, but today's one is used
    s.db.query("UPDATE gpt_auto_orders SET submitted_at = submitted_at - 86400000 WHERE order_id = ?").run(codeRow(a!).order_id); // the next day
    await s.call("adminGptAutoTick", { apiKey: OWNER_KEY });
    expect(creates().length).toBe(2);
    expect(await look(b!)).toMatchObject({ stage: "processing", ahead: null, days: 0 });
  });

  test("the place in line and the day: every code counts the ones before it, and a new code can't take the day of an older one", async () => {
    setting("gpt_daily_cap", "1");
    const [a, b, c, d, late] = await make(5);
    const line = async (...codes: (string | undefined)[]) => { const out: string[] = []; for (const x of codes) { const l = await look(x!); out.push(l.state === "done" ? "done" : `${l.stage} ${l.ahead} ${l.days}`); } return out; };
    const nextDay = () => s.db.exec("UPDATE gpt_auto_orders SET submitted_at = submitted_at - 86400000 WHERE submitted_at IS NOT NULL");
    for (const x of [a, b, c, d]) { await submit(x!); await Bun.sleep(3); }
    expect(await line(a, b, c, d)).toEqual(["processing null 0", "queued 1 1", "queued 2 2", "queued 3 3"]);
    await succeed(a!);
    expect(await line(a, b, c, d)).toEqual(["done", "queued 0 1", "queued 1 2", "queued 2 3"]);
    // two a day: one of today's is left for b, c and d share tomorrow
    setting("gpt_daily_cap", "2");
    expect(await line(b, c, d)).toEqual(["queued 0 0", "queued 1 1", "queued 2 1"]);
    setting("gpt_daily_cap", "0");
    expect(await line(b, c, d)).toEqual(["queued 0 0", "queued 1 0", "queued 2 0"]);
    // a new day, and somebody new comes before the 5-minute round: the day is still b's
    setting("gpt_daily_cap", "1");
    nextDay();
    await submit(late!);
    expect(creates().length).toBe(1);
    expect(await line(b, late)).toEqual(["queued 0 0", "queued 3 3"]);
    await s.call("adminGptAutoTick", { apiKey: OWNER_KEY });
    expect(creates().length).toBe(2);
    expect(await line(b, c, d, late)).toEqual(["processing null 0", "queued 1 1", "queued 2 2", "queued 3 3"]);
    // one the shop holds back doesn't stop the others
    s.db.query("UPDATE gpt_auto_orders SET queue_reason = '订单被扣住（人工），放行后自动继续' WHERE order_id = ?").run(codeRow(c!).order_id);
    expect(await line(d, late)).toEqual(["queued 1 1", "queued 2 2"]);
  });

  test("no daily cap, one card: the next one waits for the card and is told who is in front", async () => {
    setting("gpt_pool_target", "1");
    const [a, b] = await make(2);
    await submit(a!); await submit(b!);
    expect(creates().length).toBe(1);
    expect(await look(b!)).toMatchObject({ stage: "queued", ahead: 1, days: 0 });
    await succeed(a!);
    expect(await look(b!)).toMatchObject({ stage: "queued", ahead: 0, days: 0 });
    await s.call("adminGptAutoTick", { apiKey: OWNER_KEY });
    expect(await look(b!)).toMatchObject({ stage: "processing", ahead: null });
  });

  test("the account is short of money: the code is taken, waits, and goes on when it is back", async () => {
    up.available = "0.50"; up.cards.set(11, "0.00");
    const [code] = await make();
    expect((await submit(code!)).ok).toBe(true);
    expect(await look(code!)).toMatchObject({ state: "active", stage: "queued" });
    up.available = "500.00"; up.cards.set(11, "100.00");
    await s.call("adminGptAutoTick", { apiKey: OWNER_KEY });
    expect((await look(code!)).stage).toBe("processing");
  });

  test("an order the server never started (it stopped in between) is picked up by the 5-minute task", async () => {
    const [code] = await make();
    await submit(code!);
    const id = codeRow(code!).order_id;
    for (const t of ["gpt_auto_orders", "fulfillment_steps", "fulfillment_tasks", "payments"]) if (s.db.query("SELECT 1 FROM sqlite_master WHERE name = ?").get(t)) s.db.query(`DELETE FROM ${t} WHERE ${t === "payments" ? "id IN (SELECT payment_id FROM payment_items WHERE ref_id = ?)" : "order_id = ?"}`).run(id);
    s.db.query("UPDATE orders SET status = '已提交', payment_status = '待核验', paid_at = NULL, paid_source = NULL, created_at = created_at - 120000 WHERE id = ?").run(id);
    expect(await look(code!)).toMatchObject({ state: "active", stage: "submitting" });
    calls.length = 0;
    await s.call("adminGptAutoTick", { apiKey: OWNER_KEY });
    expect(orderOf(code!).status).toBe("已支付");
    expect(creates().length).toBe(1);
  });
});

describe("¥0 is no fault here", () => {
  test("the patrol, the price floor and the big-order hold let codes through, also many of one buyer", async () => {
    setting("delivery_floor_enabled", "1");
    const codes = await make(4);
    for (const c of codes) { expect((await submit(c, { email: "one-buyer@gmail.com" })).ok).toBe(true); expect(orderOf(c).hold_status).toBe(""); }
    for (let i = 0; i < 3; i++) await s.call("adminRunWatchdog", { apiKey: OWNER_KEY });
    expect((s.db.query("SELECT COUNT(*) n FROM anomalies WHERE kind = 'patrol_suspicious'").get() as any).n).toBe(0);
    expect((s.db.query("SELECT value v FROM job_state WHERE key = 'superwatchdog_breaker_tripped'").get() as any)?.v ?? "0").not.toBe("1");
  });
});

describe("后台", () => {
  test("the product's own stock is for this shop's counter: sold out there, a sold code still opens and takes nothing off", async () => {
    const [code] = await make();
    s.db.exec("UPDATE specs SET inventory_mode = 'manual', inventory_qty = 0 WHERE id = 2");
    try {
      expect((await submit(code!)).ok).toBe(true);
      expect(creates().length).toBe(1);
      await succeed(code!);
      expect(orderOf(code!).status).toBe("已交付");
      expect((s.db.query("SELECT inventory_qty q FROM specs WHERE id = 2").get() as any).q).toBe(0);
      expect((s.db.query("SELECT COUNT(*) n FROM inventory_ledger WHERE order_id = ?").get(orderOf(code!).id) as any).n).toBe(0);
    } finally { s.db.exec("UPDATE specs SET inventory_mode = 'unlimited' WHERE id = 2"); }
  });

  test("a code whose order has not started yet is not voided behind its back, and the reason says so", async () => {
    const [code] = await make();
    await submit(code!);
    s.db.query("DELETE FROM gpt_auto_orders WHERE order_id = ?").run(codeRow(code!).order_id);
    const r = await s.call("adminRedeemVoid", { apiKey: OWNER_KEY, ids: [codeRow(code!).id] });
    expect(r).toMatchObject({ ok: false, voided: 0 });
    expect(r.refused[0].reason).toBe("这一单还没开始办理，稍后再试");
    expect(codeRow(code!).status).toBe("used");
  });

  test("counts, batches, search; voiding an unused code, one that failed, and never one that is done or at work", async () => {
    const [unused, done, failed, working] = await make(4);
    await submit(done!); await succeed(done!);
    await submit(failed!); await fail(failed!);
    await submit(working!);
    const l = await list();
    expect(l.counts).toEqual({ unused: 1, active: 1, attention: 1, done: 1, void: 0 });
    expect(l.batches).toHaveLength(1);
    expect(l.batches[0]).toMatchObject({ total: 4, unused: 1, done: 1, note: "首批" });
    expect(l.products.map((p: any) => p.specId)).toEqual([2]);
    expect((await list({ q: done! })).items.map((x: any) => x.state)).toEqual(["done"]);
    expect((await list({ q: orderOf(failed!).id })).total).toBe(1);
    const ids = [unused, done, failed, working].map((c) => codeRow(c!).id);
    const r = await s.call("adminRedeemVoid", { apiKey: OWNER_KEY, ids });
    expect(r.voided).toBe(2);
    expect(r.refused.map((x: any) => x.tail).sort()).toEqual([done!.slice(-4), working!.slice(-4)].sort());
    expect((await submit(unused!)).reason).toStartWith("void");
    expect((await submit(failed!)).reason).toStartWith("void");
    expect(orderOf(failed!)).toMatchObject({ voided: 1, secret_fields_enc: "" });
    expect((s.db.query("SELECT COUNT(*) n FROM refund_records WHERE order_id = ?").get(orderOf(failed!).id) as any).n).toBe(0);
    expect((await list()).counts).toEqual({ unused: 0, active: 1, attention: 0, done: 1, void: 2 });
  });

  test("取消 on the GPT page ends the code too", async () => {
    const [code] = await make();
    await submit(code!); await fail(code!);
    expect(await s.call("adminGptAutoCancel", { apiKey: OWNER_KEY, orderId: codeRow(code!).order_id })).toMatchObject({ ok: true, refundId: "" });
    expect(codeRow(code!).status).toBe("void");
    expect((await look(code!)).state).toBe("void");
  });

  test("the two settings: checked, public, and the home page is marked", async () => {
    const set = (key: string, value: string) => s.call("adminUpdateSetting", { apiKey: OWNER_KEY, key, value });
    expect((await set("redeem_buy_url", "javascript:alert(1)")).ok).toBe(false);
    expect((await set("redeem_buy_url", "https://pay.example.com/item/abc")).ok).toBe(true);
    // the words on the link: one short line, or nothing for the page's own words
    expect((await set("redeem_buy_text", "一二三四五六七八九十一二三")).ok).toBe(false);
    expect((await set("redeem_buy_text", "去小店\n购买")).ok).toBe(false);
    expect((await set("redeem_buy_text", " 去小店购买 ")).ok).toBe(true);
    expect((await s.call("getStorefront", {})).settings.redeem_buy_text.trim()).toBe("去小店购买");
    expect(await s.call("adminRedeemList", { apiKey: OWNER_KEY })).toMatchObject({ buyUrl: "https://pay.example.com/item/abc", buyText: "去小店购买" });
    expect((await set("redeem_buy_text", "")).ok).toBe(true);
    expect((await set("redeem_home", "1")).ok).toBe(true);
    await Bun.write(`${s.dir}/index.html`, "<html><head><title>x</title></head></html>");
    expect(await (await fetch(`${s.url}/`)).text()).toContain('name="redeem-home"');
    await set("redeem_home", "0");
    expect(await (await fetch(`${s.url}/`)).text()).not.toContain('name="redeem-home"');
  });

  test("the shop's home is told when codes are in use and when GPT is opened by itself; never a code or how many", async () => {
    const home = async () => { const r = (await s.call("getStorefront", {})).settings; return [r.redeem_on, r.gpt_auto_on]; };
    setting("redeem_buy_url", "");
    expect(await home()).toEqual([undefined, "1"]);
    setting("redeem_buy_url", "https://pay.example.com/item/abc");
    expect(await home()).toEqual(["1", "1"]);
    setting("redeem_buy_url", "");
    const [code] = await make();
    expect(await home()).toEqual(["1", "1"]);
    expect(JSON.stringify(await s.call("getStorefront", {}))).not.toContain(code!.slice(-4));
    setting("gpt_auto_enabled", "0");
    expect(await home()).toEqual(["1", undefined]);
  });
});

// last: it uses up this address's tries
test("a wrong code is refused and counted per address", async () => {
  const [code] = await make();
  expect(await look("GPT-2222-3333-4444-5555")).toMatchObject({ ok: false, state: "" });
  let last = 200;
  for (let i = 0; i < 60 && last === 200; i++) last = (await s.raw("redeemLookup", { code: `GPT-2222-3333-4444-${String(2222 + i).replace(/[01]/g, "9")}` })).status;
  expect(last).toBe(429);
  // submitting has a count of its own, so a buyer behind the same address can still redeem
  expect((await submit(code!)).ok).toBe(true);
}, 30_000);
