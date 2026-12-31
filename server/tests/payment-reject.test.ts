// 驳回一笔付款 (2026-12-31): 「驳回」 on an order paid with a 收款码 answered proof_not_found, because only a USDT transfer has a payment_proofs row;
// with a row it asked for the four transfer fields, and even then the order stayed in 「要处理」. It now goes by order, whatever the payment.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { orderBadges } from "../../web/src/admin/orderWords";
import { OWNER_KEY, startServer, uniqueEmail, type TestServer } from "./helpers";

let s: TestServer;
beforeAll(async () => { s = await startServer(); }, 60_000);
afterAll(async () => { await s?.stop(); });

const PASSWORD = "lookup-1234";
let n = 0;
const row = (id: string) => s.db.query("SELECT * FROM orders WHERE id = ?").get(id) as any;
const place = async (paymentOptionId = 3, proof: string | null = `2026123122001${String(++n).padStart(6, "0")}`) => {
  const email = uniqueEmail();
  const r = await s.call("createOrder", { specId: 1, fulfillmentOptionId: 1, paymentOptionId, email, lookupPassword: PASSWORD, ...(proof ? { paymentProof: proof } : {}) });
  expect(r.ok).toBe(true);
  return { id: r.order.id as string, email };
};
const reject = (orderId: string, more: Record<string, unknown> = {}) =>
  s.call("adminVerifyProof", { apiKey: OWNER_KEY, kind: "order", orderId, proofId: 0, disposition: "reject", note: "没收到这笔钱", secondConfirm: true, ...more });
const waiting = async () => (await s.call("adminListOrders", { apiKey: OWNER_KEY, todoOnly: true })).orders.map((o: { id: string }) => o.id) as string[];
const audits = (id: string) => s.db.query("SELECT * FROM audit_log WHERE action = 'payment.verify_rejected' AND target = ?").all(id) as any[];

describe("驳回一笔付款", () => {
  test("a 支付宝收款码 order: rejected, out of 「要处理」, nothing handled, the reason on record", async () => {
    const o = await place();
    expect(await waiting()).toContain(o.id);
    expect(await reject(o.id)).toMatchObject({ ok: true, reason: "rejected" });
    expect(row(o.id)).toMatchObject({ status: "已提交", payment_status: "已拒绝", voided: 0, paid_at: null });
    expect(await waiting()).not.toContain(o.id);
    expect(audits(o.id)).toHaveLength(1);
    expect(JSON.stringify(audits(o.id)[0])).toContain("没收到这笔钱");
    expect(orderBadges({ kind: "order", status: "已提交", paymentStatus: "已拒绝", fulfillmentStatus: "排队", emailStatus: "待发", emailAnomaly: false, partialBadge: "", customerNudged: false, todo: "" })).toEqual([{ text: "付款被驳回", tone: "bad" }]);
  });

  test("the customer sees it, sends a new proof, and the order waits for the owner again", async () => {
    const o = await place();
    await reject(o.id);
    const seen = (await s.call("lookupOrders", { email: o.email, lookupPassword: PASSWORD })).orders.find((x: { id: string }) => x.id === o.id);
    expect(seen).toMatchObject({ status: "已提交", paymentStatus: "已拒绝" });
    expect(JSON.stringify(seen)).not.toContain("没收到这笔钱"); // the reason is the owner's note
    expect((await s.call("submitPaymentProof", { orderId: o.id, email: o.email, lookupPassword: PASSWORD, paymentProof: "2026123122009999990001" })).ok).toBe(true);
    expect(row(o.id).payment_status).toBe("待核验");
    expect(await waiting()).toContain(o.id);
  });

  test("an order without any proof, one marked 核验异常, and a USDT one with its transfer on record", async () => {
    const bare = await place(3, null);
    expect((await reject(bare.id)).ok).toBe(true);
    const odd = await place();
    s.db.query("UPDATE orders SET payment_status = '核验异常' WHERE id = ?").run(odd.id);
    expect((await reject(odd.id)).ok).toBe(true);
    const usdt = await place(1, null);
    const proofId = Number(s.db.query("INSERT INTO payment_proofs (order_id, network, txid, address, amount_usdt, confirmations, status, claimed_at, created_at) VALUES (?, 'Plasma', ?, 'x', '1', 9, '待核验', ?, ?)").run(usdt.id, "0x" + "ef".repeat(32), Date.now(), Date.now()).lastInsertRowid);
    expect((await reject(usdt.id, { proofId })).ok).toBe(true); // no transfer fields asked for
    for (const id of [bare.id, odd.id, usdt.id]) expect(row(id).payment_status).toBe("已拒绝");
    expect((s.db.query("SELECT status FROM payment_proofs WHERE id = ?").get(proofId) as any).status).toBe("已拒绝"); // the USDT jobs leave it alone
    expect(await reject(odd.id, { proofId })).toMatchObject({ ok: false, reason: expect.stringContaining("proof_not_of_order") });
  });

  test("what can't be rejected says why in Chinese and changes nothing", async () => {
    const o = await place();
    expect((await reject(o.id, { note: " " })).reason).toBe("reason_required: 驳回要写原因");
    expect((await reject(o.id, { secondConfirm: false })).ok).toBe(false);
    expect((await reject(o.id, { apiKey: "wrong" })).ok).toBe(false);
    expect((await reject("SA-NOT-THERE")).reason).toBe("not_found: 没有找到这笔订单");
    expect(row(o.id).payment_status).toBe("待核验");
    await reject(o.id);
    expect((await reject(o.id)).reason).toBe("not_waiting: 这单已经驳回过了");
    const paid = await place();
    expect((await s.call("confirmPaid", { orderId: paid.id, source: "admin", apiKey: OWNER_KEY })).ok).toBe(true);
    const before = row(paid.id);
    expect((await reject(paid.id)).reason).toMatch(/^not_waiting: 这单现在是「已(支付|交付)」，不能驳回$/);
    expect(row(paid.id)).toEqual(before);
  });

  test("after a wrong click the owner can still confirm the money, or cancel the order", async () => {
    const a = await place();
    await reject(a.id);
    expect((await s.call("confirmPaid", { orderId: a.id, source: "admin", apiKey: OWNER_KEY })).ok).toBe(true);
    expect(row(a.id).payment_status).toBe("已确认");
    const b = await place();
    await reject(b.id);
    expect((await s.call("adminCancelOrder", { apiKey: OWNER_KEY, orderId: b.id, reason: "不要了", secondConfirm: true })).ok).toBe(true);
    expect(row(b.id)).toMatchObject({ voided: 1, payment_status: "已取消" });
  });

  test("a rejected order nobody paid still times out like any other unpaid one", async () => {
    const o = await place(3, null);
    await reject(o.id);
    s.db.query("UPDATE orders SET created_at = ? WHERE id = ?").run(Date.now() - 30 * 3600_000, o.id);
    expect(await s.call("cancelStaleUnpaidOrder", { apiKey: OWNER_KEY, orderId: o.id, hours: 24, checked: "test" })).toEqual({ ok: true, reason: "cancelled" });
  });
});
