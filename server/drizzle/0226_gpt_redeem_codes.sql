-- 兑换码 (2026-12-29): one-time codes for a GPT 自动代充 product, sold somewhere else (a 发卡平台) and redeemed on this shop's page.
-- code_hash finds a code a customer typed; code_enc (sealed) lets the owner export the unused ones again.
CREATE TABLE IF NOT EXISTS gpt_redeem_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code_hash TEXT NOT NULL,
  code_enc TEXT NOT NULL,
  tail TEXT NOT NULL,
  batch TEXT NOT NULL,
  spec_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'unused',
  order_id TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  used_at INTEGER,
  voided_at INTEGER
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS gpt_redeem_codes_hash ON gpt_redeem_codes (code_hash);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS gpt_redeem_codes_order ON gpt_redeem_codes (order_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS gpt_redeem_codes_batch ON gpt_redeem_codes (batch);
