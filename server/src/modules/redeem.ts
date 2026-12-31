// 兑换码 (2026-12-29): one-time codes for a GPT 自动代充 product. The owner makes a batch here and sells the codes somewhere else (a
// 发卡平台 that hands one out after payment); the buyer opens #/redeem on this shop, enters the code and the ChatGPT session, and the
// order goes through the same line as a paid one (modules/gpt_auto.ts): open the plan, cancel the renewal, take our card out again.
// - the code is the whole credential: about 78 random bits, found by its SHA-256; the sealed copy is only for the owner's export.
//   Wrong codes are counted per address (server.ts GUESS_FAILED), so there is no human check and no lookup password on this page;
// - a code becomes one order, claimed in the same transaction. It is not lost when the account could not be opened: the buyer sends a new
//   session with the same code (redeemResubmit), never while the platform may have taken the last one;
// - a sold code cannot be turned away at the counter: over 每天最多卖几单, short of balance or paused, it waits in line (gpt_auto.ts);
// - no money moves here. A buyer who is paid back where the code was sold has the code voided here (adminRedeemVoid).
import { createHash } from "node:crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { audit, checkoutLegalRefusal, checkScope, decryptSecret, encryptSecret, enterPaid, getSetting, orderId, resolveSpecOptions, secretHash } from "../actions";
import { currentRequest } from "../auth";
import { changesOf, tx } from "../core/db";
import { newSubOrderSite, subOrderCreated } from "../core/site";
import { recordCheckoutConsent } from "../legal_store";
import * as schema from "../schema";
import { defineAction, z, type Ctx } from "../space-sdk";
import { mailLive } from "./brief";
import { cancelGptOrder, gptAutoEnabled, gptAutoSpecs, readSession, REDEEM_SOURCE, redeemCaptcha, redeemProgress, redeemResubmit, redeemRun } from "./gpt_auto";

const now = () => Date.now();
type DB = ReturnType<Ctx["db"]> & any;
type CodeRow = typeof schema.gptRedeemCodes.$inferSelect;
type Order = typeof schema.orders.$inferSelect;

// ------------------------------------------------------------------ the code itself

/** No 0/O, 1/I/L or U: a buyer may type it by hand. 30 characters, 16 of them = 78 bits. */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const C = "[2-9A-HJKMNP-TV-Z]";
const GAP = "[\\s-]*";
const WITH_PREFIX = new RegExp(`GPT${GAP}(${C}{4})${GAP}(${C}{4})${GAP}(${C}{4})${GAP}(${C}{4})(?![A-Z0-9])`);
const BARE = new RegExp(`^${GAP}(${C}{4})${GAP}(${C}{4})${GAP}(${C}{4})${GAP}(${C}{4})${GAP}$`);
export function makeCode(): string {
  let out = "";
  while (out.length < 16) for (const b of crypto.getRandomValues(new Uint8Array(32))) if (b < 240 && out.length < 16) out += ALPHABET[b % 30];
  return `GPT-${out.match(/.{4}/g)!.join("-")}`;
}
/** The code in what a buyer pasted (lower case, full-width, without dashes, or a whole line from the 发卡平台); "" when there is none. */
export function normalizeCode(text: string): string {
  const s = String(text ?? "").slice(0, 2000).normalize("NFKC").toUpperCase().replace(/[‐-―−_]/g, "-");
  const m = WITH_PREFIX.exec(s) ?? BARE.exec(s);
  return m ? `GPT-${m.slice(1, 5).join("-")}` : "";
}
const hashOf = (code: string) => createHash("sha256").update(code).digest("hex");
async function findCode(ctx: Ctx, text: string): Promise<{ row: CodeRow; code: string } | null> {
  const code = normalizeCode(text);
  if (!code) return null;
  const db = ctx.db<typeof schema>() as DB;
  const row = (await db.select().from(schema.gptRedeemCodes).where(eq(schema.gptRedeemCodes.codeHash, hashOf(code))))[0] as CodeRow | undefined;
  return row ? { row, code } : null;
}
async function orderOf(ctx: Ctx, row: CodeRow): Promise<Order | null> {
  if (!row.orderId) return null;
  const db = ctx.db<typeof schema>() as DB;
  return ((await db.select().from(schema.orders).where(eq(schema.orders.id, row.orderId)))[0] as Order | undefined) ?? null;
}

/** The masked ChatGPT account: of the submission at work, else (not started yet) the one the code was redeemed with. */
function accountOf(note: string | null | undefined, snapshotJson: string | null | undefined): string {
  for (const j of [note, snapshotJson]) {
    try { const a = (JSON.parse(j || "{}") as { account?: unknown }).account; if (typeof a === "string" && a) return a; } catch { /* the next one */ }
  }
  return "";
}

// ------------------------------------------------------------------ the buyer's page

const NOT_FOUND = "not_found: 没有这张兑换码，请核对后再输入一次";
const CLOSED = "closed: 兑换暂时停了，这张码没有用掉，请稍后再来或联系卖家";
type CodeState = "unused" | "active" | "done" | "void" | "closed";
function stateOf(row: CodeRow, order: Pick<Order, "status" | "voided"> | null): CodeState {
  if (row.status === "void") return "void";
  if (row.status === "unused") return "unused";
  if (!order || (order.voided ?? 0) === 1 || order.status === "已退款") return "closed";
  return order.status === "已交付" ? "done" : "active";
}
/** The product a code opens, when it can be opened now: the main switch is on and the product still goes through a GPT 代充平台. */
async function productOf(ctx: Ctx, specId: number) {
  const db = ctx.db<typeof schema>() as DB;
  const spec = (await db.select().from(schema.specs).where(eq(schema.specs.id, specId)))[0] as typeof schema.specs.$inferSelect | undefined;
  const brand = spec ? ((await db.select().from(schema.brands).where(eq(schema.brands.id, spec.brandId)))[0] as typeof schema.brands.$inferSelect | undefined) : undefined;
  const bound = spec ? (await gptAutoSpecs(ctx)).get(spec.id) : undefined;
  return { spec, brand, bound, open: !!bound && (await gptAutoEnabled(ctx)), name: [brand?.name, spec?.name].filter(Boolean).join(" · ") };
}

const lookupOut = z.object({
  ok: z.boolean(), reason: z.string(),
  state: z.enum(["", "unused", "active", "done", "void", "closed"]).default(""),
  /** an unused code can be redeemed now */
  open: z.boolean().default(false),
  product: z.string().default(""), notice: z.string().default(""), noticeAck: z.boolean().default(false),
  /** a mail can be sent when it is done: the page asks for an address */
  mail: z.boolean().default(false),
  stage: z.string().default(""), /** in the queue: how many are in front, and in how many days its turn comes (0 = today) */ ahead: z.number().nullable().default(null), days: z.number().default(0), account: z.string().default(""), canResubmit: z.boolean().default(false),
  since: z.number().nullable().default(null), doneAt: z.number().nullable().default(null), renewalOff: z.boolean().default(false), orderId: z.string().default(""),
});

export const RedeemActions = {
  redeemLookup: defineAction({
    request: z.object({ code: z.string().min(1).max(2000) }),
    response: lookupOut,
    async handler(ctx, args) {
      const hit = await findCode(ctx, args.code);
      if (!hit) return lookupOut.parse({ ok: false, reason: NOT_FOUND });
      const { row } = hit;
      const order = await orderOf(ctx, row);
      const state = stateOf(row, order);
      const p = await productOf(ctx, row.specId);
      const base = { ok: true, reason: "ok", state, product: order ? [order.brandName, order.specName].filter(Boolean).join(" · ") : p.name };
      if (state === "unused") return lookupOut.parse({ ...base, open: p.open, notice: p.spec?.mustRead ?? "", noticeAck: (p.spec?.mustReadAck ?? 0) === 1, mail: mailLive(ctx) });
      if (!order || state === "void" || state === "closed") return lookupOut.parse(base);
      const g = await redeemProgress(ctx, order);
      return lookupOut.parse({
        ...base, orderId: order.id, account: g.account || accountOf("", order.snapshotJson), since: row.usedAt, doneAt: state === "done" ? order.deliveredAt : null, renewalOff: state === "done" && g.renewalOff,
        ...(state === "active" ? { stage: g.stage, ahead: g.ahead, days: g.days, canResubmit: g.canResubmit } : {}),
      });
    },
  }),

  // The first time: the code becomes an order. Again with the same code (nothing was charged last time): a new session on that order.
  redeemSubmit: defineAction({
    request: z.object({
      code: z.string().min(1).max(2000), sessionJson: z.string().min(2).max(20000), email: z.string().trim().max(200).default(""),
      mustReadAck: z.boolean().default(false), lang: z.enum(["zh", "en"]).optional(), deviceCode: z.string().max(200).optional(),
      legal: z.object({ agreed: z.boolean(), versions: z.record(z.string(), z.string()).default({}) }).optional(),
      clientIp: z.string().optional(), requestHost: z.string().optional(),
    }),
    response: z.object({ ok: z.boolean(), reason: z.string() }),
    async handler(ctx, args) {
      const no = (reason: string) => ({ ok: false, reason });
      const db = ctx.db<typeof schema>() as DB;
      const hit = await findCode(ctx, args.code);
      if (!hit) return no(NOT_FOUND);
      const { row, code } = hit;
      const before = await orderOf(ctx, row);
      const state = stateOf(row, before);
      if (state === "void" || state === "closed") return no("void: 这张兑换码已经作废，请联系卖家");
      if (state === "done") return no("done: 这张兑换码已经用过，会员已经开通了");
      const s = readSession(args.sessionJson);
      if (!s.ok) return no(s.reason);
      const p = await productOf(ctx, row.specId);
      if (!p.open || !p.spec) return no(CLOSED);

      if (before) {
        const r = await redeemResubmit(ctx, before, s.session, s.account);
        if (!r.ok) return no(r.reason);
        await soon(redeemRun(ctx, before.id), before.id);
        return { ok: true, reason: "ok" };
      }

      const email = args.email.toLowerCase();
      if (email && !z.string().email().safeParse(email).success) return no("bad_email: 邮箱格式不对，可以不填");
      if ((p.spec.mustReadAck ?? 0) === 1 && !args.mustReadAck) return no("must_read_ack_required: 请先阅读并勾选同意购买须知");
      const legalNo = await checkoutLegalRefusal(ctx, args.legal);
      if (legalNo) return no(legalNo);
      const ful = (await resolveSpecOptions(ctx, p.spec)).fulfillment.find((f) => f.boundInstanceKey === p.bound!.instanceKey);
      if (!ful) return no(CLOSED);

      const id = orderId();
      const at = now();
      const ip = (args.clientIp ?? "").trim();
      const price = p.spec.priceYuan;
      const order: typeof schema.orders.$inferInsert = {
        // the code is this order's 查单密码 too; without an address the order gets one of its own that no mail goes to
        id, email: email || `${id.toLowerCase()}@redeem.invalid`, lookupSecretHash: await secretHash(code), specId: p.spec.id,
        brandName: p.brand?.name ?? "", specName: p.spec.name, fulfillmentName: ful.name, fulfillmentOptionId: ful.id, paymentName: "兑换码", paymentMethod: "redeem",
        baseYuan: price, deltaYuan: 0, discountYuan: price, payableYuan: 0, status: "已提交", paymentStatus: "待核验", fulfillmentStatus: "排队", emailStatus: "待发",
        fieldsJson: JSON.stringify({ session_json: "[已加密]" }), secretFieldsEnc: await encryptSecret(JSON.stringify({ session_json: JSON.stringify(s.session) })),
        fulfillmentFlowId: ful.flowId ?? null, fulfillmentInstanceKey: ful.boundInstanceKey,
        snapshotJson: JSON.stringify({ specId: p.spec.id, specName: p.spec.name, fulfillment: ful.name, payment: "兑换码", subtotal: price, discount: price, payable: 0, at, account: s.account, redeemCodeId: row.id, redeemBatch: row.batch }),
        deviceCode: (args.deviceCode ?? "").trim(), ip, lang: args.lang ?? "zh", createdAt: at, updatedAt: at, ...newSubOrderSite(null),
        legalAgreedAt: args.legal?.agreed ? at : null, legalVersions: args.legal?.agreed ? JSON.stringify(args.legal.versions ?? {}) : "", legalIp: args.legal?.agreed ? ip : "",
      };
      // the code and its order in one step: two clicks make one order, and a code is never used up without one
      const claimed = tx(ctx, () => {
        if (changesOf(db.update(schema.gptRedeemCodes).set({ status: "used", orderId: id, usedAt: at }).where(and(eq(schema.gptRedeemCodes.id, row.id), eq(schema.gptRedeemCodes.status, "unused"))).run()) !== 1) return false;
        db.insert(schema.orders).values(order).run();
        return true;
      });
      if (!claimed) return no("changed: 这张兑换码刚刚已经提交过了，请刷新页面看进度");
      if (args.legal?.agreed) await recordCheckoutConsent(db, "order", id, { ip, siteId: args.requestHost, userAgent: currentRequest()?.ua });
      await subOrderCreated(ctx, { kind: "order", id });
      await audit(ctx, "customer", "redeem.used", id, { codeId: row.id, tail: row.tail, batch: row.batch, account: s.account }, { operatorType: "customer" });
      const fresh = (await db.select().from(schema.orders).where(eq(schema.orders.id, id)))[0] as Order;
      await soon(enterPaid(ctx, fresh, REDEEM_SOURCE), id);
      return { ok: true, reason: "ok" };
    },
  }),

  redeemCaptcha: defineAction({
    request: z.object({ code: z.string().min(1).max(2000) }),
    response: z.object({ ok: z.boolean(), reason: z.string(), url: z.string(), captchaId: z.string(), expiresAt: z.string() }),
    async handler(ctx, args) {
      const none = { url: "", captchaId: "", expiresAt: "" };
      const hit = await findCode(ctx, args.code);
      if (!hit) return { ok: false, reason: NOT_FOUND, ...none };
      const order = await orderOf(ctx, hit.row);
      if (!order || stateOf(hit.row, order) !== "active") return { ok: false, reason: "not_waiting: 现在不需要验证", ...none };
      return redeemCaptcha(ctx, order.id);
    },
  }),

  // ------------------------------------------------------------------ the owner's page

  adminRedeemList: defineAction({
    request: z.object({ apiKey: z.string().optional(), state: z.enum(["", "unused", "active", "attention", "done", "void"]).default(""), batch: z.string().max(40).default(""), q: z.string().max(200).default(""), offset: z.number().int().min(0).default(0), limit: z.number().int().min(1).max(200).default(50) }),
    response: z.object({
      ok: z.boolean(), reason: z.string(), total: z.number().default(0),
      counts: z.object({ unused: z.number(), active: z.number(), attention: z.number(), done: z.number(), void: z.number() }).default({ unused: 0, active: 0, attention: 0, done: 0, void: 0 }),
      batches: z.array(z.object({ batch: z.string(), specId: z.number(), product: z.string(), note: z.string(), createdAt: z.number(), total: z.number(), unused: z.number(), done: z.number(), void: z.number() })).default([]),
      items: z.array(z.object({ id: z.number(), tail: z.string(), batch: z.string(), product: z.string(), state: z.string(), stage: z.string(), account: z.string(), orderId: z.string(), createdAt: z.number(), usedAt: z.number().nullable(), doneAt: z.number().nullable() })).default([]),
      products: z.array(z.object({ specId: z.number(), name: z.string(), priceYuan: z.number() })).default([]),
      gptOn: z.boolean().default(false), dailyCap: z.number().default(0), home: z.boolean().default(false), buyUrl: z.string().default(""), buyText: z.string().default(""),
    }),
    async handler(ctx, args) {
      const auth = await checkScope(ctx, args.apiKey, ["dashboard:read", "settings:write"], "adminRedeemList");
      const empty = { total: 0, counts: { unused: 0, active: 0, attention: 0, done: 0, void: 0 }, batches: [], items: [], products: [], gptOn: false, dailyCap: 0, home: false, buyUrl: "", buyText: "" };
      if (!auth.ok) return { ok: false, reason: auth.reason, ...empty };
      const db = ctx.db<typeof schema>() as DB;
      const specs = new Map(((await db.select({ id: schema.specs.id, name: schema.specs.name, brandId: schema.specs.brandId, priceYuan: schema.specs.priceYuan }).from(schema.specs)) as { id: number; name: string; brandId: number; priceYuan: number }[]).map((x) => [x.id, x] as const));
      const brands = new Map(((await db.select({ id: schema.brands.id, name: schema.brands.name }).from(schema.brands)) as { id: number; name: string }[]).map((b) => [b.id, b.name] as const));
      const nameOf = (id: number) => { const x = specs.get(id); return x ? [brands.get(x.brandId), x.name].filter(Boolean).join(" · ") : `商品 ${id}（已删除）`; };
      // each code with where its order is, in one query; state in the words of the page
      const O = schema.orders, R = schema.gptRedeemCodes, G = schema.gptAutoOrders;
      const stateSql = sql<string>`CASE WHEN ${R.status} = 'unused' THEN 'unused' WHEN ${R.status} = 'void' OR ${O.id} IS NULL OR ${O.voided} = 1 OR ${O.status} = '已退款' THEN 'void'
        WHEN ${O.status} = '已交付' THEN 'done' WHEN ${G.state} IN ('session','failed','manual','unknown','cancelled') THEN 'attention' ELSE 'active' END`;
      const from = (fields: Record<string, unknown>) => db.select(fields).from(R).leftJoin(O, eq(O.id, R.orderId)).leftJoin(G, eq(G.orderId, R.orderId));
      const groups = (await from({ batch: R.batch, state: stateSql, n: sql<number>`count(*)`, specId: sql<number>`min(${R.specId})`, note: sql<string>`max(${R.note})`, at: sql<number>`min(${R.createdAt})` }).groupBy(R.batch, stateSql)) as { batch: string; state: keyof typeof empty.counts; n: number; specId: number; note: string; at: number }[];
      const counts = { ...empty.counts };
      const batches = new Map<string, { batch: string; specId: number; product: string; note: string; createdAt: number; total: number; unused: number; done: number; void: number }>();
      for (const g of groups) {
        const n = Number(g.n);
        counts[g.state] += n;
        const b = batches.get(g.batch) ?? { batch: g.batch, specId: g.specId, product: nameOf(g.specId), note: g.note, createdAt: g.at, total: 0, unused: 0, done: 0, void: 0 };
        b.total += n; b.createdAt = Math.min(b.createdAt, g.at);
        if (g.state === "unused" || g.state === "done" || g.state === "void") b[g.state] += n;
        batches.set(g.batch, b);
      }
      const q = args.q.trim();
      const full = normalizeCode(q);
      const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      const where = and(
        args.state ? sql`${stateSql} = ${args.state}` : undefined,
        args.batch ? eq(R.batch, args.batch) : undefined,
        full ? eq(R.codeHash, hashOf(full)) : q ? sql`(${R.tail} = ${q.toUpperCase().slice(-4)} OR ${R.orderId} LIKE ${like} ESCAPE '\\' OR ${G.note} LIKE ${like} ESCAPE '\\')` : undefined,
      );
      const total = Number(((await from({ n: sql<number>`count(*)` }).where(where)) as { n: number }[])[0]?.n ?? 0);
      const rows = (await from({ id: R.id, tail: R.tail, batch: R.batch, specId: R.specId, orderId: R.orderId, createdAt: R.createdAt, usedAt: R.usedAt, state: stateSql, gState: G.state, gReason: G.queueReason, note: G.note, snap: O.snapshotJson, doneAt: O.deliveredAt })
        .where(where).orderBy(desc(sql`coalesce(${R.usedAt}, ${R.createdAt})`), desc(R.id)).limit(args.limit).offset(args.offset)) as { id: number; tail: string; batch: string; specId: number; orderId: string; createdAt: number; usedAt: number | null; state: string; gState: string | null; gReason: string | null; note: string | null; snap: string | null; doneAt: number | null }[];
      const sellable = await gptAutoSpecs(ctx);
      return {
        ok: true, reason: "ok", total, counts, batches: [...batches.values()].sort((a, b) => b.createdAt - a.createdAt),
        items: rows.map((r) => ({ id: r.id, tail: r.tail, batch: r.batch, product: nameOf(r.specId), state: r.state, stage: r.state === "active" || r.state === "attention" ? `${r.gState ?? "new"}${r.gReason ? `：${r.gReason}` : ""}` : "", account: accountOf(r.note, r.snap), orderId: r.orderId, createdAt: r.createdAt, usedAt: r.usedAt, doneAt: r.state === "done" ? r.doneAt : null })),
        products: [...sellable.keys()].map((id) => ({ specId: id, name: nameOf(id), priceYuan: specs.get(id)?.priceYuan ?? 0 })),
        gptOn: await gptAutoEnabled(ctx), dailyCap: Math.floor(Number(await getSetting(ctx, "gpt_daily_cap", "20")) || 0),
        home: (await getSetting(ctx, "redeem_home", "0")).trim() === "1", buyUrl: (await getSetting(ctx, "redeem_buy_url", "")).trim(), buyText: (await getSetting(ctx, "redeem_buy_text", "")).trim(),
      };
    },
  }),

  adminRedeemGenerate: defineAction({
    request: z.object({ apiKey: z.string().optional(), specId: z.number().int(), count: z.number().int().min(1).max(500), note: z.string().trim().max(60).default("") }),
    response: z.object({ ok: z.boolean(), reason: z.string(), batch: z.string().default(""), codes: z.array(z.string()).default([]) }),
    async handler(ctx, args) {
      const auth = await checkScope(ctx, args.apiKey, "orders:confirm_paid", "adminRedeemGenerate");
      if (!auth.ok) return { ok: false, reason: auth.reason, batch: "", codes: [] };
      if (!(await gptAutoSpecs(ctx)).has(args.specId)) return { ok: false, reason: "bad_spec: 这个商品还没接上 GPT 自动代充（后台「GPT 自动代充」第 2 步），不能做兑换码", batch: "", codes: [] };
      const db = ctx.db<typeof schema>() as DB;
      const at = now();
      const codes = Array.from({ length: args.count }, makeCode);
      const batch = `${new Date(at + 8 * 3600_000).toISOString().slice(2, 16).replace(/[-:]/g, "").replace("T", "-")}-${makeCode().slice(-3)}`;
      const rows = await Promise.all(codes.map(async (c) => ({ codeHash: hashOf(c), codeEnc: await encryptSecret(c), tail: c.slice(-4), batch, specId: args.specId, note: args.note, createdAt: at })));
      tx(ctx, () => { for (const r of rows) db.insert(schema.gptRedeemCodes).values(r).run(); });
      await audit(ctx, auth.caller.operatorType, "redeem.generated", batch, { count: codes.length, specId: args.specId, note: args.note }, { operatorType: auth.caller.operatorType, operatorId: auth.caller.operatorId });
      return { ok: true, reason: "ok", batch, codes };
    },
  }),

  // the unused codes of a batch again, in clear (to restock the 发卡平台)
  adminRedeemExport: defineAction({
    request: z.object({ apiKey: z.string().optional(), batch: z.string().min(1).max(40) }),
    response: z.object({ ok: z.boolean(), reason: z.string(), codes: z.array(z.string()).default([]) }),
    async handler(ctx, args) {
      const auth = await checkScope(ctx, args.apiKey, "orders:confirm_paid", "adminRedeemExport");
      if (!auth.ok) return { ok: false, reason: auth.reason, codes: [] };
      const db = ctx.db<typeof schema>() as DB;
      const rows = (await db.select().from(schema.gptRedeemCodes).where(and(eq(schema.gptRedeemCodes.batch, args.batch), eq(schema.gptRedeemCodes.status, "unused"))).orderBy(schema.gptRedeemCodes.id)) as CodeRow[];
      const codes = (await Promise.all(rows.map((r) => decryptSecret(r.codeEnc)))).filter((c): c is string => !!c);
      if (codes.length < rows.length) return { ok: false, reason: `decrypt_failed: 有 ${rows.length - codes.length} 张码解不开（SA_ENCRYPTION_KEY 换过？），请作废这一批再重新生成`, codes: [] };
      await audit(ctx, auth.caller.operatorType, "redeem.exported", args.batch, { count: codes.length }, { operatorType: auth.caller.operatorType, operatorId: auth.caller.operatorId });
      return { ok: true, reason: "ok", codes };
    },
  }),

  // 作废: chosen codes, or every unused one of a batch. A code at work stops only while nothing can have been charged.
  adminRedeemVoid: defineAction({
    request: z.object({ apiKey: z.string().optional(), ids: z.array(z.number().int()).max(500).default([]), batch: z.string().max(40).default("") }),
    response: z.object({ ok: z.boolean(), reason: z.string(), voided: z.number().default(0), refused: z.array(z.object({ id: z.number(), tail: z.string(), reason: z.string() })).default([]) }),
    async handler(ctx, args) {
      const auth = await checkScope(ctx, args.apiKey, "orders:confirm_paid", "adminRedeemVoid");
      if (!auth.ok) return { ok: false, reason: auth.reason, voided: 0, refused: [] };
      if (args.ids.length === 0 && !args.batch) return { ok: false, reason: "nothing: 先选要作废的兑换码", voided: 0, refused: [] };
      const db = ctx.db<typeof schema>() as DB;
      const R = schema.gptRedeemCodes;
      const rows = (await db.select().from(R).where(args.ids.length > 0 ? inArray(R.id, args.ids) : and(eq(R.batch, args.batch), eq(R.status, "unused")))) as CodeRow[];
      let voided = 0;
      const refused: { id: number; tail: string; reason: string }[] = [];
      for (const r of rows) {
        const why = await voidCode(ctx, r);
        if (why) refused.push({ id: r.id, tail: r.tail, reason: why }); else voided++;
      }
      if (voided > 0) await audit(ctx, auth.caller.operatorType, "redeem.voided", args.batch || rows.map((r) => r.tail).join(",").slice(0, 200), { voided, refused: refused.length }, { operatorType: auth.caller.operatorType, operatorId: auth.caller.operatorId });
      return { ok: refused.length === 0, reason: refused.length === 0 ? "ok" : `partly: 作废了 ${voided} 张，${refused.length} 张没有作废：${refused[0]!.tail} ${refused[0]!.reason}`, voided, refused };
    },
  }),
};

/** "" when the code is void now, else why it isn't. */
async function voidCode(ctx: Ctx, row: CodeRow): Promise<string> {
  const db = ctx.db<typeof schema>() as DB;
  const R = schema.gptRedeemCodes;
  if (row.status === "void") return "已经作废过了";
  if (changesOf(await db.update(R).set({ status: "void", voidedAt: now() }).where(and(eq(R.id, row.id), eq(R.status, "unused"))).run()) === 1) return "";
  const now2 = (await db.select().from(R).where(eq(R.id, row.id)))[0] as CodeRow;
  const order = await orderOf(ctx, now2);
  if (order?.status === "已交付") return "会员已经开通，不能作废";
  if (!order) return "正在办理，稍后再试";
  const r = await cancelGptOrder(ctx, order.id); // voids the code with its order
  if (r.ok) return "";
  return r.reason.startsWith("not_found") ? "这一单还没开始办理，稍后再试" : r.reason.replace(/^\w+: /, "");
}

/** Submitting takes up to a minute and a half: the page gets its answer after a moment and follows the progress. */
async function soon(work: Promise<unknown>, id: string): Promise<void> {
  const done = work.catch((e) => { console.error(`[redeem] ${id}:`, e instanceof Error ? e.message : e); });
  await Promise.race([done, new Promise((r) => setTimeout(r, 2500))]);
}
