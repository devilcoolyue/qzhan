// Hello My VIP style product detail page (3D VIP card, staggered facts, animated +/× accordions,
// sliding jelly segmented pills, live rolling odometer price, and tactile neo-brutalist checkout).
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { RollingNumber, VipCard } from "./HelloSplash";
import { tf, tz, type Lang } from "./i18n";

export interface HmvSpecItem {
  id: number;
  name: string;
  description: string;
  intro: string;
  mustRead: string;
  mustReadAck?: number;
  logoUrl: string;
  priceYuan: number;
  inventoryMode: string;
  inventoryQty: number;
  lowStockThreshold: number;
  stockLevel?: string;
  soldCount?: number;
  saleNotice?: string;
  isGpt?: boolean;
  payments: { id: number; name: string; description: string; methodKey: string }[];
}

export interface HmvFulItem {
  id: number;
  name: string;
  description: string;
  priceDeltaYuan: number;
  requiredFields: { key: string; label: string; placeholder?: string; required?: boolean; secret?: boolean; multiline?: boolean; type?: string }[];
}

export interface HmvBrandItem {
  id: number;
  name: string;
  subtitle: string;
  coverUrl?: string;
  logoUrl?: string;
  specs: HmvSpecItem[];
}

/** Parse a spec name into a crisp segmented pill title + optional subtitle. */
function parseTierParts(spec: HmvSpecItem, brandName: string): { title: string; sub: string; ref: string } {
  const raw = spec.name.trim();
  // Extract parenthesized official reference like ($20/月) or (官网 $20/月)
  const parenMatch = raw.match(/[（(]([^（）()]+)[)）]/);
  const parenText = parenMatch?.[1]?.trim() ?? "";
  let ref = "";
  if (/\$|官网|官方|\/月|\/年/i.test(parenText)) {
    ref = /官网/.test(parenText) ? parenText : `官网 ${parenText}`;
  }
  const clean = raw.replace(/\s*[（(][^（）()]+[)）]\s*/g, " ").trim();

  // Split by middle dot "·" or " - " if explicitly authored that way
  const dotParts = clean.split(/\s*[·•|｜]\s*/).filter(Boolean);
  if (dotParts.length >= 2) {
    return { title: dotParts[0]!, sub: dotParts.slice(1).join(" · "), ref };
  }

  // Strip redundant brand prefix (e.g. "ChatGPT Plus 月卡" -> "Plus" / "月卡")
  const brandFirst = brandName.trim().split(/\s+/)[0] ?? "";
  let short = clean;
  if (brandFirst && short.toLowerCase().startsWith(brandFirst.toLowerCase()) && short.length > brandFirst.length + 1) {
    short = short.slice(brandFirst.length).trim();
  }
  // Common GPT tier patterns
  if (/^plus\b/i.test(short)) {
    const rest = short.replace(/^plus\s*/i, "").trim();
    return { title: "Plus", sub: rest || tz("原号代充"), ref: ref || (spec.isGpt ? tz("官网 $20/月") : "") };
  }
  if (/^pro\s*100\b/i.test(short) || /5[×x]/i.test(short)) {
    return { title: "Pro 100", sub: "Pro 5×", ref: ref || (spec.isGpt ? tz("官网 $100/月") : "") };
  }
  if (/^pro\s*200\b/i.test(short) || (/^pro\b/i.test(short) && /20[×x]|10[×x]/i.test(short))) {
    return { title: "Pro 200", sub: /20[×x]/i.test(short) ? "Pro 20×" : "Pro 10×", ref: ref || (spec.isGpt ? tz("官网 $200/月") : "") };
  }
  if (/^pro\s*500\b/i.test(short) || /25[×x]/i.test(short)) {
    return { title: "Pro 500", sub: "Pro 25×", ref: ref || (spec.isGpt ? tz("官网 $500/月") : "") };
  }
  const tokens = short.split(/\s+/);
  if (tokens.length >= 2 && tokens[0]!.length <= 10) {
    return { title: tokens[0]!, sub: tokens.slice(1).join(" "), ref };
  }
  return { title: short || raw, sub: `¥${spec.priceYuan}`, ref };
}

/** Rolling price display (¥ + rolling integer + rolling .00 cents + optional unit). */
function HmvRollingPrice({ amount, unit }: { amount: number; unit?: string }) {
  const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const fixed = safe.toFixed(2);
  const [intStr, centStr] = fixed.split(".");
  const intVal = Number(intStr || "0");
  const centVal = Number(centStr || "0");
  return (
    <span className="hmv-pdp-price-val" aria-label={`¥${fixed}`}>
      <span className="hmv-price-yen">¥</span>
      <RollingNumber value={intVal} delayMs={60} noCommas />
      <span className="hmv-price-cents">
        .<RollingNumber value={centVal} delayMs={110} pad={2} noCommas />
      </span>
      {unit ? <span className="hmv-price-unit">{unit}</span> : null}
    </span>
  );
}

/** Popover `?` info tip matching hellomy.vip `.info-tip` + `.info-tip-popup`. */
function HmvInfoTip({
  ariaLabel,
  title,
  items,
}: {
  ariaLabel: string;
  title: string;
  items: { term: string; desc: string }[];
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <span ref={wrapRef} className="hmv-info-tip-wrap">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        data-popup-open={open ? "" : undefined}
        className="hmv-info-tip"
        onClick={() => setOpen((v) => !v)}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
          <path d="M12 17h.01" />
        </svg>
      </button>
      {open ? (
        <div role="dialog" aria-label={title} className="hmv-info-tip-popup">
          <p className="hmv-info-tip-title">{title}</p>
          <dl>
            {items.map((it) => (
              <div key={it.term}>
                <dt>{it.term}</dt>
                <dd>{it.desc}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
    </span>
  );
}

/** Sliding jelly-stretch segmented control replicated from hellomy.vip `.vip-seg`. */
function HmvSegControl<T extends string | number>({
  name,
  legend,
  tip,
  options,
  value,
  onChange,
  wrapGrid,
}: {
  name: string;
  legend: string;
  tip?: ReactNode;
  options: { value: T; label: string; sub?: string; disabled?: boolean; ariaLabel?: string }[];
  value: T | null;
  onChange: (val: T) => void;
  wrapGrid?: boolean;
}) {
  const [interacted, setInteracted] = useState(0);
  const activeIdx = Math.max(0, options.findIndex((o) => o.value === value));
  const useGrid = wrapGrid || options.length > 4;

  const handlePick = (v: T) => {
    if (v !== value) {
      setInteracted((n) => n + 1);
      onChange(v);
    }
  };

  return (
    <fieldset className="hmv-seg-field">
      <legend>
        {legend}
        {tip}
      </legend>
      <div
        className={`hmv-seg${useGrid ? " is-grid" : ""}`}
        data-interacted={interacted > 0 ? "" : undefined}
        style={{ "--count": Math.max(1, options.length), "--index": activeIdx } as CSSProperties}
      >
        {!useGrid ? (
          <span className="hmv-seg-pill" aria-hidden="true">
            <span key={interacted} />
          </span>
        ) : null}
        {options.map((opt) => {
          const checked = opt.value === value;
          return (
            <label
              key={String(opt.value)}
              className={opt.disabled ? "is-off" : undefined}
              data-checked={checked ? "true" : undefined}
            >
              <input
                type="radio"
                name={name}
                value={String(opt.value)}
                checked={checked}
                disabled={opt.disabled}
                aria-label={opt.ariaLabel || opt.label}
                onChange={() => handlePick(opt.value)}
              />
              {opt.sub ? (
                <span className="hmv-seg-description">
                  <span>{opt.label}</span>
                  <small>{opt.sub}</small>
                </span>
              ) : (
                <span>
                  <span>{opt.label}</span>
                </span>
              )}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Animated accordion fold (`+` -> `×` spring rotation + smooth `grid-template-rows` expansion). */
function HmvFold({
  id,
  title,
  open,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="hmv-pdp-fold" data-open={open ? "true" : undefined} id={id}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`${id}-body`}
        onClick={onToggle}
      >
        <span>{title}</span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12h14" />
          <path d="M12 5v14" />
        </svg>
      </button>
      <div className="hmv-pdp-fold-body" id={`${id}-body`} aria-hidden={!open}>
        <div>{children}</div>
      </div>
    </div>
  );
}

export function HmvProductDetail({
  brand,
  spec,
  validFulfillment,
  selFul,
  onSelectFul,
  selPay,
  onSelectPay,
  scChoice,
  usdtOnlyHere,
  email,
  onEmail,
  emailConfirm,
  onEmailConfirm,
  password,
  onPassword,
  fieldVals,
  onFieldVals,
  ful,
  couponInput,
  onCouponInput,
  couponApplied,
  couponMsg,
  onApplyCoupon,
  mustAck,
  onMustAck,
  legalAck,
  legalConsentRequired,
  qtyEff,
  maxQty,
  onQty,
  payable,
  subtotal,
  displayTotal,
  feeLine,
  soldOut,
  saleNotice,
  lowStock,
  stockLabel,
  preparing,
  onSelectSpec,
  onAddToCart,
  onGoToPay,
  onBack,
  onOpenHelp,
  onContact,
  shopName,
  shareButton,
  topBanner,
  richIntroNode,
  richMustReadNode,
  cardAddOnNode,
  paymentDetailsNode,
  selfCollectNode,
  legalConsentNode,
  notice,
  usdtOnlyNotice,
  blackGoldText,
  lite,
  lang,
  t,
}: {
  brand: HmvBrandItem;
  spec: HmvSpecItem;
  validFulfillment: HmvFulItem[];
  selFul: number | null;
  onSelectFul: (id: number) => void;
  selPay: number | null;
  onSelectPay: (id: number) => void;
  scChoice: string | null;
  usdtOnlyHere: boolean;
  email: string;
  onEmail: (v: string) => void;
  emailConfirm: string;
  onEmailConfirm: (v: string) => void;
  password: string;
  onPassword: (v: string) => void;
  fieldVals: Record<string, string>;
  onFieldVals: (next: Record<string, string>) => void;
  ful: HmvFulItem | null;
  couponInput: string;
  onCouponInput: (v: string) => void;
  couponApplied: { code: string; name: string; discount: number } | null;
  couponMsg: string;
  onApplyCoupon: () => void;
  mustAck: boolean;
  onMustAck: (v: boolean) => void;
  legalAck: boolean;
  legalConsentRequired: boolean;
  qtyEff: number;
  maxQty: number;
  onQty: (n: number) => void;
  payable: number;
  subtotal: number;
  displayTotal: number;
  feeLine?: string;
  soldOut: boolean;
  saleNotice?: string;
  lowStock: boolean;
  stockLabel: string;
  preparing: boolean;
  onSelectSpec: (id: number) => void;
  onAddToCart: () => void;
  onGoToPay: () => void;
  onBack: () => void;
  onOpenHelp: () => void;
  onContact: () => void;
  shopName: string;
  shareButton?: ReactNode;
  topBanner?: ReactNode;
  richIntroNode?: ReactNode;
  richMustReadNode?: ReactNode;
  cardAddOnNode?: ReactNode;
  paymentDetailsNode?: ReactNode;
  selfCollectNode?: ReactNode;
  legalConsentNode?: ReactNode;
  notice?: string;
  usdtOnlyNotice?: ReactNode;
  blackGoldText?: string;
  lite?: boolean;
  lang: Lang;
  t: (k: string, fallback: string) => string;
}) {
  const [openFolds, setOpenFolds] = useState<{ notes: boolean; steps: boolean; faq: boolean }>({
    notes: false,
    steps: false,
    faq: false,
  });
  const [couponOpen, setCouponOpen] = useState(!!couponApplied);
  const emailInputRef = useRef<HTMLInputElement>(null);

  const isGpt = Boolean(spec.isGpt || /chatgpt|openai|\bgpt\b/i.test(`${brand.name} ${spec.name}`));
  const tierInfo = useMemo(() => parseTierParts(spec, brand.name), [spec, brand.name]);

  // Extract clean bullet lines from spec.mustRead
  const mustReadBullets = useMemo(() => {
    const raw = (spec.mustRead || "").trim();
    if (!raw) {
      return isGpt
        ? [
            tz("仅限无有效订阅的账号：免费版，或订阅已到期。"),
            tz("付款后返回本订单，按指引核对充值账号并提交所需资料。"),
            tz("自助充值；下单邮箱仅用于联系和查单，不代表充值账号。"),
            tz("质保 30 天订阅，掉订阅按剩余天数处理；不质保账号封禁。"),
          ]
        : [
            tz("付款确认后系统自动发货至收货邮箱，请务必核对邮箱填写准确。"),
            tz("可随时使用下单邮箱与自设查单密码在「查订单」页面找回卡密与凭证。"),
          ];
    }
    return raw
      .split(/\n+/)
      .map((l) => l.replace(/^\s*(?:\d+[.、)）]|[-•·*])\s*/, "").trim())
      .filter(Boolean);
  }, [spec.mustRead, isGpt]);

  const toggleFold = (key: "notes" | "steps" | "faq") => {
    setOpenFolds((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const revealNotes = () => {
    setOpenFolds((prev) => ({ ...prev, notes: true }));
    window.setTimeout(() => {
      document.getElementById("hmv-fold-notes")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
  };

  const visiblePayments = spec.payments.filter((p) => !usdtOnlyHere || p.methodKey === "usdt");
  const selectedPayment = visiblePayments.find((p) => p.id === selPay) ?? visiblePayments[0] ?? null;

  const unitLabel = /年卡|\/年|year/i.test(spec.name)
    ? lang === "en" ? "/ yr" : "/ 年"
    : /月卡|\/月|month|plus|pro/i.test(spec.name)
      ? lang === "en" ? "/ mo" : "/ 月"
      : "";

  const cardSubtitle = useMemo(() => {
    if (ful) {
      const dur = /年/.test(spec.name) ? tz("1 年") : /月|plus|pro/i.test(spec.name) ? tz("1 个月") : "";
      return dur ? `${ful.name} · ${dur}` : ful.name;
    }
    return spec.description || brand.subtitle;
  }, [ful, spec.name, spec.description, brand.subtitle]);

  const payCaption = selectedPayment?.methodKey === "usdt"
    ? tz("链上收款 · 到账自动确认")
    : selectedPayment?.methodKey === "xunhu"
      ? tz("微信扫码收银台 · 自动确认")
      : tz("官方收银台 · 到账自动确认");

  const ctaLabel = soldOut
    ? (saleNotice ? tz(saleNotice) : t("shop.sold_out", "已售完"))
    : preparing
      ? tz("正在创建订单…")
      : `${t("detail.go_pay", "去支付")} ¥${displayTotal.toFixed(2)}`;

  const disabledCta = soldOut || preparing;

  return (
    <div className="hmv-pdp" data-product={isGpt ? "chatgpt" : "generic"}>
      <div className="hmv-pdp-topbar">
        <button type="button" onClick={onBack} className="hmv-pdp-back">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m12 19-7-7 7-7" />
            <path d="M19 12H5" />
          </svg>
          <span>{t("detail.back", "返回购物")}</span>
        </button>
        {shareButton}
      </div>

      {topBanner}

      <div className="hmv-pdp-grid">
        {/* LEFT TOP: Interactive 3D VIP Card with Shimmer Glint */}
        <div className="hmv-pdp-card">
          <VipCard
            name={brand.specs.length > 1 && !tierInfo.title.toLowerCase().includes(brand.name.split(/\s+/)[0]!.toLowerCase()) ? `${brand.name.split(/\s+/)[0]} ${tierInfo.title}` : brand.name}
            reference={tierInfo.ref || undefined}
            subtitle={cardSubtitle}
            statusText={stockLabel}
            soldOut={soldOut}
            lowStock={lowStock}
            logo={spec.logoUrl || brand.logoUrl}
            cover={brand.coverUrl}
            shopLabel={shopName || "VIP"}
            glintKey={`${spec.id}-${selFul ?? 0}`}
          />
        </div>

        {/* RIGHT COLUMN: Price, Segmented Controls, Form & CTA */}
        <section className="hmv-pdp-panel" aria-label={tz("下单")}>
          <div className="hmv-pdp-head">
            <p className="hmv-pdp-brand-eyebrow">
              <span>{brand.name}</span>
              {blackGoldText ? (
                <span className="hmv-partner-pill">{tz("黑金合作价 ¥")}{blackGoldText}</span>
              ) : null}
            </p>
            <div className="hmv-pdp-price">
              <HmvRollingPrice amount={displayTotal} unit={unitLabel} />
            </div>
            {feeLine ? <p className="hmv-pdp-fee-note">{feeLine}</p> : null}
            <div className="hmv-pdp-eta">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 6v6h4" />
              </svg>
              <span>
                {isGpt ? (
                  <>
                    {tz("自动充值开始后")}
                    <strong>{tz("最快 3–5 分钟到账")}</strong>
                  </>
                ) : (
                  <>
                    {tz("付款确认后")}
                    <strong>{tz("系统自动极速发货")}</strong>
                  </>
                )}
              </span>
            </div>
          </div>

          {/* 套餐 (Specs) Segmented Control */}
          {brand.specs.length > 0 ? (
            <HmvSegControl
              name="hmv-plan"
              legend={t("detail.choose_spec", "套餐")}
              value={spec.id}
              onChange={onSelectSpec}
              options={brand.specs.map((s) => {
                const parsed = parseTierParts(s, brand.name);
                const sOut = s.inventoryMode !== "unlimited" && s.inventoryQty <= 0;
                return {
                  value: s.id,
                  label: parsed.title,
                  sub: sOut ? tz("已售完") : parsed.sub,
                  disabled: sOut,
                  ariaLabel: s.name,
                };
              })}
            />
          ) : null}

          {/* 办理方式 / 充值渠道 Segmented Control */}
          {validFulfillment.length > 0 ? (
            <div className="hmv-ask">
              <HmvSegControl
                name="hmv-fulfillment"
                legend={isGpt && validFulfillment.length > 1 ? tz("充值渠道 / 办理方式") : t("detail.choose_way", "怎么办理")}
                tip={
                  validFulfillment.length > 1 ? (
                    <HmvInfoTip
                      ariaLabel={tz("几种办理方式怎么选？")}
                      title={tz("几种办理方式怎么选？")}
                      items={validFulfillment.map((f) => ({
                        term: `${f.name}${f.priceDeltaYuan > 0 ? ` (+¥${f.priceDeltaYuan})` : ""}`,
                        desc: f.description || tz("系统自动处理，进度在订单页实时可查。"),
                      }))}
                    />
                  ) : undefined
                }
                value={selFul}
                onChange={onSelectFul}
                options={validFulfillment.map((f) => ({
                  value: f.id,
                  label: f.name,
                  sub: f.priceDeltaYuan > 0
                    ? `+¥${f.priceDeltaYuan}`
                    : validFulfillment.length === 1
                      ? tz("提交资料后自动办理")
                      : undefined,
                }))}
              />
              {ful?.description ? (
                <p className="hmv-panel-note" role="status">
                  {ful.description}
                  {isGpt ? (
                    <HmvInfoTip
                      ariaLabel={tz("自动充值说明")}
                      title={tz("关于自动充值")}
                      items={[
                        { term: tz("需要密码吗？"), desc: tz("原号自动直充按页面指引提交账号/资料，全程自动化办理，无需提供银行卡。") },
                        { term: tz("会自动续费吗？"), desc: tz("不会。所有代充会员到期后自动停止，不会产生任何二次扣款。") },
                      ]}
                    />
                  ) : null}
                </p>
              ) : null}
            </div>
          ) : (
            <p className="hmv-panel-note">{tz("暂无可用办理方式，请联系客服后再下单。")}</p>
          )}

          {richIntroNode}
          {cardAddOnNode}

          {/* 付款方式 Segmented Control */}
          <div className="hmv-checkout-path">
            {usdtOnlyNotice}
            {visiblePayments.length > 0 ? (
              <HmvSegControl
                name="hmv-pay"
                legend={t("detail.pay_title", "付款方式")}
                value={scChoice ? -1 : selPay}
                onChange={onSelectPay}
                options={visiblePayments.map((p) => ({
                  value: p.id,
                  label: p.name,
                }))}
              />
            ) : null}

            {selfCollectNode}
            {paymentDetailsNode}

            {/* Checkout Fields */}
            <div className="hmv-checkout-fields">
              <div className="hmv-field">
                <label htmlFor="hmv-pdp-email">
                  {t("detail.email_label", "联系邮箱")}
                  <span>{tz("只用来查订单与收货")}</span>
                </label>
                <div className="hmv-email-box">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7" />
                    <rect x="2" y="4" width="20" height="16" rx="2" />
                  </svg>
                  <input
                    ref={emailInputRef}
                    id="hmv-pdp-email"
                    aria-label={t("detail.email_label", "收货邮箱")}
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => onEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </div>
              </div>

              <div className="hmv-field">
                <label htmlFor="hmv-pdp-email-confirm">
                  {t("email.confirm_label", "再次输入邮箱")}
                  <span>{tz("确保一致")}</span>
                </label>
                <div className="hmv-email-box">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M22 13V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v12c0 1.1.9 2 2 2h8" />
                    <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                    <path d="m16 19 2 2 4-4" />
                  </svg>
                  <input
                    id="hmv-pdp-email-confirm"
                    aria-label={t("email.confirm_label", "再次输入邮箱")}
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={emailConfirm}
                    onChange={(e) => onEmailConfirm(e.target.value)}
                    placeholder={t("email.confirm_placeholder", "再输一次邮箱，必须完全一致")}
                  />
                </div>
                {emailConfirm.length > 0 && email.trim() !== emailConfirm.trim() ? (
                  <p className="hmv-field-note">{t("email.mismatch", "两次输入的邮箱不一致，请仔细核对后再提交。")}</p>
                ) : null}
              </div>

              <div className="hmv-field">
                <label htmlFor="hmv-pdp-pass">
                  {t("detail.password_label", "查单密码")}
                  <span>{tz("自设，查订单时用")}</span>
                </label>
                <div className="hmv-email-box">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z" />
                    <circle cx="16.5" cy="7.5" r=".5" fill="currentColor" />
                  </svg>
                  <input
                    id="hmv-pdp-pass"
                    aria-label={t("detail.password_label", "查单密码")}
                    value={password}
                    onChange={(e) => onPassword(e.target.value)}
                    placeholder={t("detail.password_hint", "自设密码，查订单时要用，请记好")}
                  />
                </div>
              </div>

              {/* Dynamic fulfillment required fields */}
              {(ful?.requiredFields ?? []).map((f) => (
                <div key={f.key} className="hmv-field">
                  <label htmlFor={`hmv-field-${f.key}`}>
                    {f.label}
                    {f.required ? <span>{tz("必填")}</span> : <span>{tz("选填")}</span>}
                  </label>
                  {f.multiline ? (
                    <textarea
                      id={`hmv-field-${f.key}`}
                      aria-label={f.label}
                      rows={4}
                      value={fieldVals[f.key] ?? ""}
                      onChange={(e) => onFieldVals({ ...fieldVals, [f.key]: e.target.value })}
                      placeholder={f.placeholder || f.label}
                      spellCheck={false}
                      autoComplete="off"
                      className="hmv-textarea-box"
                    />
                  ) : (
                    <div className="hmv-email-box">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                        <circle cx="12" cy="7" r="4" />
                      </svg>
                      <input
                        id={`hmv-field-${f.key}`}
                        aria-label={f.label}
                        type={f.secret ? "password" : f.type === "link" ? "url" : "text"}
                        inputMode={f.type === "link" ? "url" : undefined}
                        autoComplete={f.type ? "off" : undefined}
                        value={fieldVals[f.key] ?? ""}
                        onChange={(e) => onFieldVals({ ...fieldVals, [f.key]: e.target.value })}
                        placeholder={f.placeholder || f.label}
                      />
                    </div>
                  )}
                </div>
              ))}

              {/* Quantity stepper when maxQty > 1 */}
              {maxQty > 1 ? (
                <div className="hmv-qty-row">
                  <div>
                    <b>{t("detail.quantity", "购买数量")}</b>
                    <span>{t("detail.quantity_max", "一笔最多")} {maxQty} {t("detail.quantity_unit", "件")}</span>
                  </div>
                  <div className="hmv-qty-ctrl">
                    <button
                      type="button"
                      aria-label={tz("减少数量")}
                      disabled={qtyEff <= 1}
                      onClick={() => onQty(Math.max(1, qtyEff - 1))}
                    >
                      −
                    </button>
                    <span aria-label={tz("购买数量")}>{qtyEff}</span>
                    <button
                      type="button"
                      aria-label={tz("增加数量")}
                      disabled={qtyEff >= maxQty}
                      onClick={() => onQty(Math.min(maxQty, qtyEff + 1))}
                    >
                      +
                    </button>
                  </div>
                </div>
              ) : null}

              {/* Coupon row (collapsible via "有优惠券？" link) */}
              {couponApplied ? (
                <div className="hmv-coupon-applied">
                  <span>🎟 {couponApplied.name}</span>
                  <b>-¥{couponApplied.discount} · {payable === 0 ? tz("本单 0 元") : tf("还需付 ¥{0}", payable)}</b>
                </div>
              ) : couponOpen ? (
                <div className="hmv-coupon-box">
                  <div className="hmv-email-box">
                    <input
                      aria-label={t("detail.coupon_title", "优惠券")}
                      value={couponInput}
                      onChange={(e) => onCouponInput(e.target.value)}
                      placeholder={t("detail.coupon_placeholder", "输入优惠券码")}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={onApplyCoupon}
                    className="hmv-pill-btn is-soft"
                  >
                    {t("detail.coupon_apply", "使用")}
                  </button>
                </div>
              ) : null}
              {couponMsg ? <p className="hmv-field-note">{couponMsg}</p> : null}

              {/* Must-read review link + optional ack checkbox + legal consent */}
              <p className="hmv-review-hint">
                {tz("付款前请确认已了解")}
                <button type="button" className="hmv-inline-link" onClick={revealNotes}>
                  {tz("购买须知")}
                </button>
                {couponApplied ? null : (
                  <>
                    <span>·</span>
                    <button type="button" className="hmv-inline-link is-muted" onClick={() => setCouponOpen((v) => !v)}>
                      {couponOpen ? tz("收起优惠券") : tz("有优惠券？")}
                    </button>
                  </>
                )}
              </p>

              {spec.mustReadAck === 1 ? (
                <label className="hmv-ack-check">
                  <input type="checkbox" checked={mustAck} onChange={(e) => onMustAck(e.target.checked)} />
                  <span>{t("detail.must_read_ack", "我已阅读并同意以上购买须知")}</span>
                </label>
              ) : null}

              {legalConsentNode}

              {notice ? <div className="hmv-pdp-notice" role="alert">{notice}</div> : null}

              {/* Primary Tactile Coral CTA */}
              <div className="hmv-pdp-buy">
                <div className="hmv-pdp-cta-row">
                  <button
                    type="button"
                    disabled={disabledCta}
                    aria-disabled={!legalAck && legalConsentRequired}
                    onClick={onGoToPay}
                    className="hmv-vip-cta"
                    data-ic="card"
                  >
                    {ctaLabel}
                  </button>
                  {maxQty > 1 && !lite ? (
                    <button
                      type="button"
                      disabled={soldOut}
                      onClick={onAddToCart}
                      className="hmv-vip-cart-btn"
                      aria-label={t("cart.add", "加入购物车")}
                      title={t("cart.add", "加入购物车")}
                    >
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M5 7h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8z" />
                        <path d="M9 7V6a3 3 0 0 1 6 0v1" />
                        <path d="M12 11v5M9.5 13.5h5" />
                      </svg>
                    </button>
                  ) : null}
                </div>
                <p>
                  {payCaption}
                  {couponApplied && payable > 0 ? `${tz(" · 原价 ¥")}${subtotal * qtyEff}` : ""}
                </p>
              </div>

              <button type="button" onClick={onContact} className="hmv-text-button">
                {isGpt ? tz("已有订阅想升级或有疑问？问客服") : tz("下单前有疑问？联系客服")}
              </button>
            </div>
          </div>
        </section>

        {/* LEFT MIDDLE: 3-Column Feature Facts with Staggered Entrance */}
        <ul className="hmv-pdp-facts" aria-label={tz("服务保障")}>
          <li className="hmv-m2-rise" style={{ "--m2-delay": "180ms", "--i": 0 } as CSSProperties}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <path d="M12 6v6h4" />
            </svg>
            <b>{isGpt ? tz("自动充值") : tz("自动发货")}</b>
            <span>{tz("进度在订单页")}</span>
          </li>
          <li className="hmv-m2-rise" style={{ "--m2-delay": "180ms", "--i": 1 } as CSSProperties}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
            <b>{isGpt ? tz("质保 30 天") : tz("全程质保")}</b>
            <span>{isGpt ? tz("封号不保") : tz("售后响应及时")}</span>
          </li>
          <li className="hmv-m2-rise" style={{ "--m2-delay": "180ms", "--i": 2 } as CSSProperties}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z" />
              <circle cx="16.5" cy="7.5" r=".5" fill="currentColor" />
            </svg>
            <b>{isGpt ? tz("付款后交 Session") : tz("邮箱自助查单")}</b>
            <span>{isGpt ? tz("在订单页提交") : tz("随时查看卡密")}</span>
          </li>
        </ul>

        {/* LEFT BOTTOM: Animated Accordions (购买须知 / 代充流程 / 常见问题) + Invoice Card */}
        <div className="hmv-pdp-folds">
          <HmvFold
            id="hmv-fold-notes"
            title={tz("购买须知")}
            open={openFolds.notes}
            onToggle={() => toggleFold("notes")}
          >
            <div className="hmv-fold-inner">
              {richMustReadNode ? (
                <div className="mb-3">{richMustReadNode}</div>
              ) : (
                <ul>
                  {mustReadBullets.map((line, i) => (
                    <li key={i} style={{ "--fi": i } as CSSProperties}>{line}</li>
                  ))}
                </ul>
              )}
              {isGpt ? (
                <>
                  <h3>{tz("售后 · 质保 30 天")}</h3>
                  <ul>
                    <li style={{ "--fi": 4 } as CSSProperties}>{tz("质保 30 天订阅：30 天内出现掉订阅，在原订单联系客服核对后，按剩余订阅天数处理。")}</li>
                    <li style={{ "--fi": 5 } as CSSProperties}>{tz("不质保账号封禁，封号风险由使用者自行承担。")}</li>
                    <li style={{ "--fi": 6 } as CSSProperties}>{tz("未交付的订单可在原订单申请全额退款，由工作人员核对处理。")}</li>
                  </ul>
                </>
              ) : null}
              <p className="hmv-fold-links">
                <button type="button" onClick={onOpenHelp}>{tz("图文教程")}</button>
                <a href="#/legal/refund">{tz("所有商品的售后规则")}</a>
              </p>
            </div>
          </HmvFold>

          <HmvFold
            id="hmv-fold-steps"
            title={isGpt ? tz("代充流程") : tz("办理流程")}
            open={openFolds.steps}
            onToggle={() => toggleFold("steps")}
          >
            <div className="hmv-fold-inner">
              <ol className="hmv-flow-ol">
                {isGpt ? (
                  <>
                    <li style={{ "--fi": 0 } as CSSProperties}>
                      <span className="hmv-flow-badge" aria-hidden="true">1</span>
                      <div className="hmv-flow-copy">
                        <b>{tz("付款并提交资料")}</b>
                        <p className="hmv-flow-desc">{tz("选择套餐与办理方式后完成付款，在订单页按指引核对充值账号并提交所需资料。")}</p>
                      </div>
                    </li>
                    <li style={{ "--fi": 1 } as CSSProperties}>
                      <span className="hmv-flow-badge" aria-hidden="true">2</span>
                      <div className="hmv-flow-copy">
                        <b>{tz("自动充值")}</b>
                        <p className="hmv-flow-desc">{tz("系统自动办理，最快 3–5 分钟到账，可在原订单实时查看进度；请勿重复充值。")}</p>
                      </div>
                    </li>
                    <li style={{ "--fi": 2 } as CSSProperties}>
                      <span className="hmv-flow-badge" aria-hidden="true">3</span>
                      <div className="hmv-flow-copy">
                        <b>{tz("核对会员状态")}</b>
                        <p className="hmv-flow-desc">{tz("收到充值成功提示后，登录账号查看会员状态；如有疑问可在订单页直接联系客服。")}</p>
                      </div>
                    </li>
                  </>
                ) : (
                  <>
                    <li style={{ "--fi": 0 } as CSSProperties}>
                      <span className="hmv-flow-badge" aria-hidden="true">1</span>
                      <div className="hmv-flow-copy">
                        <b>{tz("选择规格并填写邮箱")}</b>
                        <p className="hmv-flow-desc">{tz("挑好适合的套餐，填写常用收货邮箱并设置查单密码。")}</p>
                      </div>
                    </li>
                    <li style={{ "--fi": 1 } as CSSProperties}>
                      <span className="hmv-flow-badge" aria-hidden="true">2</span>
                      <div className="hmv-flow-copy">
                        <b>{tz("完成付款 · 自动确认")}</b>
                        <p className="hmv-flow-desc">{tz("通过页面收银台付款，系统自动核验到账并立即开始交付。")}</p>
                      </div>
                    </li>
                    <li style={{ "--fi": 2 } as CSSProperties}>
                      <span className="hmv-flow-badge" aria-hidden="true">3</span>
                      <div className="hmv-flow-copy">
                        <b>{tz("查收邮件或查单页领取")}</b>
                        <p className="hmv-flow-desc">{tz("交付内容会发送到您的邮箱，也可随时在「查订单」页面一键复制。")}</p>
                      </div>
                    </li>
                  </>
                )}
              </ol>
            </div>
          </HmvFold>

          <HmvFold
            id="hmv-fold-faq"
            title={tz("常见问题")}
            open={openFolds.faq}
            onToggle={() => toggleFold("faq")}
          >
            <div className="hmv-fold-inner">
              <dl>
                {isGpt ? (
                  <>
                    <div style={{ "--fi": 0 } as CSSProperties}>
                      <dt>{tz("自动充值需要多久？")}</dt>
                      <dd>{tz("从系统开始自动办理算起，最快 3–5 分钟到账。如遇网络拥堵或需二次核对时可能会稍久，请查看原订单进度，不要重复下单。")}</dd>
                    </div>
                    <div style={{ "--fi": 1 } as CSSProperties}>
                      <dt>{tz("如何完成自助充值？")}</dt>
                      <dd>{tz("先填写联系邮箱并完成付款，到账后按订单页指引确认充值账号与资料，系统随即自动办理。完成后登录 ChatGPT 即可看到会员生效。")}</dd>
                    </div>
                    <div style={{ "--fi": 2 } as CSSProperties}>
                      <dt>{tz("下单邮箱就是充值账号吗？")}</dt>
                      <dd>{tz("不一定。下单邮箱用于接收通知和找回订单；实际充值账号以您填写的办理账号/提交的资料为准，提交前请单独核对。")}</dd>
                    </div>
                    <div style={{ "--fi": 3 } as CSSProperties}>
                      <dt>{tz("售后与退款如何处理？")}</dt>
                      <dd>{tz("未交付的订单可在原订单申请全额退款，由工作人员核对处理。\n\n已交付的 ChatGPT 订阅质保 30 天：30 天内出现掉订阅，请在原订单联系客服核对，按剩余订阅天数进行售后处理。不质保账号封禁。")}</dd>
                    </div>
                  </>
                ) : (
                  <>
                    <div style={{ "--fi": 0 } as CSSProperties}>
                      <dt>{tz("付款后多久可以收到？")}</dt>
                      <dd>{tz("支付确认后系统自动发货，通常几秒到几分钟内即可在收货邮箱与查订单页查收。")}</dd>
                    </div>
                    <div style={{ "--fi": 1 } as CSSProperties}>
                      <dt>{tz("没收到邮件怎么找回订单？")}</dt>
                      <dd>{tz("点击顶部「查订单」，输入您下单时填写的收货邮箱和自设查单密码，即可随时查看完整发货记录。")}</dd>
                    </div>
                  </>
                )}
              </dl>
            </div>
          </HmvFold>

          <button type="button" className="hmv-invoice-notice" onClick={onContact}>
            <span className="hmv-invoice-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M13 16H8" />
                <path d="M14 8H8" />
                <path d="M16 12H8" />
                <path d="M4 3a1 1 0 0 1 1-1 1.3 1.3 0 0 1 .7.2l.933.6a1.3 1.3 0 0 0 1.4 0l.934-.6a1.3 1.3 0 0 1 1.4 0l.933.6a1.3 1.3 0 0 0 1.4 0l.933-.6a1.3 1.3 0 0 1 1.4 0l.934.6a1.3 1.3 0 0 0 1.4 0l.933-.6A1.3 1.3 0 0 1 19 2a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1 1.3 1.3 0 0 1-.7-.2l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.934.6a1.3 1.3 0 0 1-1.4 0l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-1.4 0l-.934-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-.7.2 1 1 0 0 1-1-1z" />
              </svg>
            </span>
            <span className="hmv-invoice-copy">
              <strong>{tz("可开发票")}</strong>
              <span>{tz("需要发票可联系客服确认开票信息，付款后凭订单号申请。")}</span>
            </span>
            <span className="hmv-invoice-action">
              {tz("咨询开票")}
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M7 7h10v10" />
                <path d="M7 17 17 7" />
              </svg>
            </span>
          </button>
        </div>
      </div>

      {/* Mobile Sticky Bottom Buy Bar (<= 760px) */}
      <div className="hmv-buy-bar">
        <strong>
          <HmvRollingPrice amount={displayTotal} />
        </strong>
        <button
          type="button"
          disabled={disabledCta}
          onClick={() => {
            if (!email.trim()) {
              emailInputRef.current?.focus();
              emailInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
              return;
            }
            onGoToPay();
          }}
          className="hmv-vip-cta"
        >
          {!email.trim() && !soldOut ? tz("填写下单邮箱") : ctaLabel}
        </button>
      </div>
    </div>
  );
}
