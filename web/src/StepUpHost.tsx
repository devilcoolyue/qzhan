// 「再输一次验证码」小框（后台改版 L2）。服务端对退款、确认付款、支付宝账号、结算打款、收款地址、密钥管理
// 回 `step_up_required: …` 时，api.ts 调这里注册的处理函数：弹框 → authStepUp → 成功就让原请求重试一次。
// 挂在 main.tsx 最外层，店主后台和合作中心共用。样式用后台的 .adm-* 零件。
import { useEffect, useRef, useState } from "react";
import { setStepUpHandler } from "./api";
import { authReasonText, authStepUp } from "./auth";
import { readLook } from "./brand";

type Pending = { reason: string; resolve: (ok: boolean) => void };

export function StepUpHost() {
  const [pending, setPending] = useState<Pending | null>(null);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const queue = useRef<Promise<boolean> | null>(null);

  useEffect(() => {
    setStepUpHandler((reason) => {
      // 同时有几个请求被要求验证时只弹一次框，大家等同一个结果
      if (queue.current) return queue.current;
      const p = new Promise<boolean>((resolve) => { setCode(""); setMsg(""); setPending({ reason, resolve }); });
      queue.current = p;
      void p.finally(() => { queue.current = null; });
      return p;
    });
    return () => setStepUpHandler(null);
  }, []);
  useEffect(() => { if (pending) window.setTimeout(() => inputRef.current?.focus(), 50); }, [pending]);

  if (!pending) return null;
  const close = (ok: boolean) => { pending.resolve(ok); setPending(null); };
  // 通用的那句（authStepUp）和下面的说明重复，不写；别的原因（比如今天第一次确认收款）才写出来
  const why = pending.reason.includes(":") ? pending.reason.slice(pending.reason.indexOf(":") + 1).trim() : "";
  const detail = why.startsWith("这个操作需要再输入一次") ? "" : `${why.replace(/（authStepUp）/, "")}。`.replace(/^。$/, "");
  const submit = async () => {
    if (busy) return;
    if (code.length < 6) { setMsg("输入验证器里的 6 位数字。"); return; }
    setBusy(true); setMsg("");
    try {
      const r = await authStepUp(code);
      if (r.ok) { close(true); return; }
      setMsg(authReasonText(r.reason === "forbidden" ? "bad_totp" : r.reason));
      setCode("");
    } finally { setBusy(false); }
  };

  return (
    <div data-look={readLook()} className="adm adm-over" onKeyDown={(e) => { if (e.key === "Escape") close(false); }}>
      <div className="adm-dialog-back">
      <form role="dialog" aria-modal="true" aria-labelledby="step-up-title" className="adm-dialog adm-stepup" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <h2 id="step-up-title">再输一次验证码</h2>
        <p className="adm-dialog-body">{detail || "这一步要确认是你本人。"}{"\n"}输入验证器里现在的 6 位数字，确认后自动继续。</p>
        <input ref={inputRef} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="000000" aria-label="验证器里的 6 位数字" className="adm-input adm-input-code" />
        {msg ? <p role="alert" className="adm-alert">{msg}</p> : null}
        <div className="adm-dialog-actions">
          <button type="button" onClick={() => close(false)} className="adm-btn-ghost jelly-press">先不做了</button>
          <button type="submit" disabled={busy} className="adm-btn-primary jelly-press" data-ic="check">{busy ? "正在确认…" : "确认并继续"}</button>
        </div>
      </form>
      </div>
    </div>
  );
}
