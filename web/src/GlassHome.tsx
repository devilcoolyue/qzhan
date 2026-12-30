// Hello My VIP style storefront home (warm cream + plum-ink outlines + coral accents + 3D VIP membership cards + tactile animations).
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { HmvBrandMark, HmvProductGlyph, RollingNumber, VipCard, toneForName } from "./HelloSplash";
import { RedeemStart, buyLink, tidy } from "./Redeem";
import { tf, tz } from "./i18n";

export interface HomeProduct {
  key: string;
  specId: number;
  name: string;
  line: string;
  specName: string;
  specCount: number;
  priceYuan: number;
  from: boolean;
  partnerPrice: string;
  cover: string;
  logo: string;
  isGpt: boolean;
  soldOut: boolean;
  low: boolean;
  soldCount?: number;
}
export interface HomeCategory {
  id: number;
  name: string;
  icon: string;
  specCount: number;
}

/** Two-tone heading (kept exported for App.tsx compatibility). */
export function TwoTone({
  as: Tag = "h2",
  className,
  id,
  head,
  rest,
}: {
  as?: "h1" | "h2" | "h3";
  className?: string;
  id?: string;
  head: string;
  rest?: string;
}) {
  return (
    <Tag id={id} className={className}>
      {head}
      {rest ? (
        <>
          {" "}
          <span>{rest}</span>
        </>
      ) : null}
    </Tag>
  );
}

/** Product Detail stage artwork: renders an interactive 3D pastel VIP Membership Card. */
export function ProductArt({
  name,
  label,
  note,
  cover,
  logo,
}: {
  name: string;
  label: string;
  note: string;
  cover?: string;
  logo: string;
  isGpt: boolean;
  lazy?: boolean;
}) {
  return (
    <VipCard
      name={name}
      subtitle={label}
      logo={logo}
      cover={cover}
      shopLabel={note || "VIP"}
      statusText={tz("精选会员卡")}
    />
  );
}

function RedeemStrip({ buy }: { buy: string }) {
  const [code, setCode] = useState("");
  return (
    <section className="hmv-redeem-box" aria-labelledby="hmv-redeem-title">
      <div>
        <h2 id="hmv-redeem-title">{tz("已有兑换码？")}</h2>
        <p>{tz("输入兑换码，系统几分钟内自动完成开通。")}</p>
        {buy ? (
          <a href={buy} target="_blank" rel="noopener noreferrer" className="rc-link mt-2 inline-block text-[14px]">
            {tz("去购买兑换码")} ↗
          </a>
        ) : null}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (code.trim()) window.location.hash = `#/redeem/${encodeURIComponent(code.trim())}`;
        }}
      >
        <input
          aria-label={tz("兑换码")}
          value={code}
          onChange={(e) => setCode(tidy(e.target.value))}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="GPT-XXXX-XXXX-XXXX-XXXX"
        />
        <button type="submit" className="hmv-pill-btn is-coral">
          {tz("立即兑换")}
        </button>
      </form>
    </section>
  );
}

const HELLO_LETTERS = ["H", "e", "l", "l", "o", "!"];

const SparkIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 1.5 14.6 9.4 22.5 12l-7.9 2.6L12 22.5l-2.6-7.9L1.5 12l7.9-2.6L12 1.5Z" />
  </svg>
);

const ZapIcon = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z" />
  </svg>
);

const ArrowUpRightIcon = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M7 7h10v10" />
    <path d="M7 17 17 7" />
  </svg>
);

const FlameIcon = ({ size = 12 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4" />
  </svg>
);

export function GlassHome({
  desktop,
  shopName,
  intro,
  contactLine,
  products,
  total,
  categories,
  category,
  onCategory,
  search,
  onSearch,
  onOpen,
  settings,
  help,
  onHelp,
  onHelpAll,
  onOrders,
  onContact,
  notice,
  banners,
  langToggle,
  darkToggle,
  partner,
}: {
  desktop: boolean;
  shopName: string;
  intro: string;
  contactLine: string;
  products: HomeProduct[];
  total: number;
  categories: HomeCategory[];
  category: number;
  onCategory: (id: number) => void;
  search: string;
  onSearch: (q: string) => void;
  onOpen: (specId: number) => void;
  settings: Record<string, string>;
  help: { id: number; title: string; category: string; readMinutes: number }[];
  onHelp: (id: number) => void;
  onHelpAll: () => void;
  onOrders: () => void;
  onContact: () => void;
  notice?: ReactNode;
  banners?: ReactNode;
  langToggle?: ReactNode;
  darkToggle?: ReactNode;
  partner?: { text: string; onClick: () => void } | null;
}) {
  const [code, setCode] = useState("");
  const [qaOpen, setQaOpen] = useState(false);
  const [helloIntro, setHelloIntro] = useState(true);
  const walletRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const id = window.setTimeout(() => setHelloIntro(false), 960);
    return () => window.clearTimeout(id);
  }, []);

  const narrowed = category > 0 || !!search.trim();
  const gptAuto = settings.gpt_auto_on === "1";
  const redeemOn = settings.redeem_on === "1";
  const auto = gptAuto && (narrowed || products.some((p) => p.isGpt));
  const redeemHero = !narrowed && products.length === 0 && (redeemOn || gptAuto);

  const totalSold = useMemo(
    () => products.reduce((sum, p) => sum + (p.soldCount ?? 0), 0),
    [products],
  );

  // Hot chips: pick up to 5 available products
  const hotProducts = useMemo(
    () => products.filter((p) => !p.soldOut).slice(0, 5),
    [products],
  );

  // Featured / Auto-recharge spotlight cards (GPT or top 4 products when not filtered)
  const spotlightProducts = useMemo(() => {
    if (narrowed || products.length < 2) return [];
    const gpts = products.filter((p) => p.isGpt);
    if (gpts.length > 0) return gpts.slice(0, 4);
    return products.slice(0, Math.min(4, products.length));
  }, [narrowed, products]);

  // Q&A showcase pairs dynamically backed by real shop products
  const chatPairs = useMemo(() => {
    const p0 = products[0];
    const p1 = products[1] ?? products[0];
    const p2 = products[2] ?? products[0];
    const pairs: { ask: string; reply: string; product?: HomeProduct; fallbackAction?: () => void }[] = [];
    if (p0) {
      pairs.push({
        ask: tf("{0} 多久能开通发货？", p0.name),
        reply: p0.isGpt ? tz("付款后自动办理，最快 3–5 分钟到账。") : tz("付款确认后自动发货，邮箱立即可查。"),
        product: p0,
      });
    }
    if (p1 && p1 !== p0) {
      pairs.push({
        ask: tf("{0} 有哪些规格可选？", p1.name),
        reply: p1.specCount > 1 ? tf("共 {0} 个规格可选，按需挑选即买即用。", p1.specCount) : (p1.line || tz("下单即享自动交付，进度全程可查。")),
        product: p1,
      });
    }
    if (p2 && p2 !== p0 && p2 !== p1) {
      pairs.push({
        ask: tf("{0} 售后怎么联系？", p2.name),
        reply: tz("订单页随时查进度，遇到问题直接找客服。"),
        product: p2,
      });
    }
    if (pairs.length < 2) {
      pairs.push({
        ask: tz("付款之后怎么查订单和卡密？"),
        reply: tz("发到收货邮箱，也能用查单密码随时查看。"),
        fallbackAction: onOrders,
      });
    }
    return pairs.slice(0, 3);
  }, [products, onOrders]);

  const scrollToWallet = () => {
    walletRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  if (redeemHero) {
    return (
      <div className="hmv-home">
        {notice}
        {!desktop ? (
          <div className="hmv-mobile-topbar">
            <span className="hmv-brand">
              <HmvBrandMark />
              <span>{shopName}</span>
            </span>
            <span className="flex items-center gap-2">
              {darkToggle}
              {langToggle}
            </span>
          </div>
        ) : null}
        <RedeemStart
          name={shopName}
          buy={buyLink(settings)}
          typed={code}
          onType={setCode}
          onGo={() => {
            window.location.hash = `#/redeem/${encodeURIComponent(code.trim())}`;
          }}
        />
      </div>
    );
  }

  return (
    <div className="hmv-home">
      {notice}

      {/* Mobile brand header row */}
      {!desktop ? (
        <div className="hmv-mobile-topbar">
          <span className="hmv-brand">
            <HmvBrandMark />
            <span className="truncate">{shopName}</span>
          </span>
          <span className="flex items-center gap-2">
            {darkToggle}
            {langToggle}
          </span>
        </div>
      ) : null}

      {/* HERO SECTION (Hello My VIP signature layout & animations) */}
      <section className="hmv-hero" aria-label={shopName}>
        <div className="hmv-hero-copy hmv-cascade">
          <h1 aria-label={`Hello! ${tz("今天想开哪个会员？")}`}>
            <span
              className="hmv-latin hmv-hello"
              data-intro={helloIntro ? "1" : undefined}
              onMouseEnter={() => { if (helloIntro) setHelloIntro(false); }}
            >
              {HELLO_LETTERS.map((ch, idx) => (
                <span key={idx} style={{ "--i": idx } as CSSProperties}>
                  {ch}
                </span>
              ))}
              <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" strokeLinecap="round" strokeWidth="5">
                <path d="M6 16 10 5M22 34l12 1" stroke="var(--hmv-sun)" />
                <path d="m16 23 16-12" stroke="var(--hmv-coral)" />
              </svg>
            </span>
            <br />
            {tz("今天想开")}
            <span className="hmv-hero-mark">
              {tz("哪个会员")}
              <svg viewBox="0 0 200 20" preserveAspectRatio="none" aria-hidden="true">
                <path
                  d="M3 14C40 6 80 4 120 8s58 6 77 2"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7"
                  strokeLinecap="round"
                  pathLength={1}
                />
              </svg>
            </span>
            {tz("？")}
          </h1>

          <button type="button" onClick={scrollToWallet} className="hmv-hero-topup">
            <span>
              <ZapIcon size={17} />
              {intro ? tz(intro) : (auto ? tz("自动充值专区 · 极速办理") : tf("{0} · 自动发货小店", shopName))}
            </span>
            <strong>
              {auto ? tz("最快 3–5 分钟到账") : tz("选好付款即交付")}
              <ArrowUpRightIcon size={17} />
            </strong>
          </button>

          <p className="hmv-hero-stats">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 22V12" />
              <path d="m16 17 2 2 4-4" />
              <path d="M21 11.127V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.729l7 4a2 2 0 0 0 2 .001l1.32-.753" />
              <path d="M3.29 7 12 12l8.71-5" />
            </svg>
            {totalSold > 0 ? (
              <span>
                {tz("累计发货")} <b><RollingNumber value={totalSold} /></b> {tz("单")} ·
              </span>
            ) : (
              <span>
                {tz("在售商品")} <b><RollingNumber value={total || products.length} /></b> {tz("款")} ·
              </span>
            )}
            <span>{contactLine || tz("按订单指引办理，进度随时可查")}</span>
          </p>

          {/* Pill Search Box */}
          <form
            className="hmv-hero-search"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              scrollToWallet();
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m21 21-4.34-4.34" />
              <circle cx="11" cy="11" r="8" />
            </svg>
            <input
              type="search"
              aria-label={tz("搜索商品")}
              value={search}
              onChange={(e) => onSearch(e.target.value)}
              placeholder={tz("搜一搜：ChatGPT、Claude、会员卡…")}
              autoComplete="off"
              spellCheck={false}
            />
            {search ? (
              <button
                type="button"
                aria-label={tz("清空搜索")}
                onClick={() => onSearch("")}
                className="mr-1 rounded-full px-2 py-1 text-[12px] font-bold"
                style={{ color: "var(--hmv-muted-fg)" }}
              >
                ✕
              </button>
            ) : null}
            <button type="submit" aria-label={tz("查看搜索结果")}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12h14" />
                <path d="m12 5 7 7-7 7" />
              </svg>
            </button>
          </form>

          {/* Hot Product Chips */}
          {hotProducts.length > 0 ? (
            <nav className="hmv-hot-links" aria-label={tz("热门套餐")}>
              {hotProducts.map((p, idx) => (
                <button
                  key={p.key}
                  type="button"
                  style={{ "--i": idx } as CSSProperties}
                  className={`hmv-hot-link hmv-tone-${toneForName(p.name, idx)}`}
                  onClick={() => onOpen(p.specId)}
                >
                  <span className="hmv-hot-link-badge" aria-hidden="true">
                    <FlameIcon size={12} />
                  </span>
                  {p.name}
                </button>
              ))}
            </nav>
          ) : null}
        </div>

        {/* Mobile collapsible toggle for Q&A showcase */}
        {chatPairs.length > 0 ? (
          <button
            type="button"
            className="hmv-questions-toggle"
            aria-expanded={qaOpen}
            onClick={() => setQaOpen((v) => !v)}
          >
            <FlameIcon size={14} />
            {tz("大家都在问")}
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
        ) : null}

        {/* Right Hero Interactive Chat Art */}
        {chatPairs.length > 0 ? (
          <div className="hmv-hero-art" data-expanded={qaOpen ? "true" : "false"}>
            <span className="hmv-hero-blob" aria-hidden="true" />
            <span className="hmv-hero-blob is-sun" aria-hidden="true" />
            <span className="hmv-hero-spark is-a" style={{ "--i": 0 } as CSSProperties} aria-hidden="true">
              <SparkIcon />
            </span>
            <span className="hmv-hero-spark is-b" style={{ "--i": 1 } as CSSProperties} aria-hidden="true">
              <SparkIcon />
            </span>
            <span className="hmv-hero-spark is-c" style={{ "--i": 2 } as CSSProperties} aria-hidden="true">
              <SparkIcon />
            </span>

            <div className="hmv-hero-chat">
              <p className="hmv-chat-head">
                <FlameIcon size={14} />
                {tz("大家都在问")}
              </p>
              <ol className="hmv-chat-log">
                {chatPairs.map((pair, idx) => {
                  const tone = pair.product ? toneForName(pair.product.name, idx) : "mint";
                  return (
                    <li key={idx} className="hmv-chat-pair" style={{ "--i": idx } as CSSProperties}>
                      <p className="hmv-chat-ask">{pair.ask}</p>
                      <button
                        type="button"
                        className={`hmv-chat-answer hmv-tone-${tone}`}
                        onClick={() => (pair.product ? onOpen(pair.product.specId) : pair.fallbackAction?.())}
                      >
                        <span className="hmv-chat-logo" aria-hidden="true">
                          {pair.product ? (
                            <HmvProductGlyph name={pair.product.name} logo={pair.product.logo} />
                          ) : (
                            <span className="hmv-logo-glyph">?</span>
                          )}
                        </span>
                        <span className="hmv-chat-reply">{pair.reply}</span>
                        <span className="hmv-chat-price">
                          {pair.product ? (pair.product.from ? tf("¥{0} 起", pair.product.priceYuan) : `¥${pair.product.priceYuan}`) : tz("去查单")}
                          <ArrowUpRightIcon size={14} />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>
        ) : null}
      </section>

      {banners}

      {/* Redeem Strip (when enabled) */}
      {redeemOn && !narrowed ? <RedeemStrip buy={buyLink(settings)} /> : null}

      {/* SPOTLIGHT / AUTOMATED RECHARGE ZONE */}
      {spotlightProducts.length > 0 ? (
        <section className="hmv-auto" aria-labelledby="hmv-auto-title">
          <header className="hmv-auto-head">
            <div>
              <span className="hmv-auto-kicker">
                <ZapIcon size={15} />
                {auto ? tz("告别手动折腾，全自动极速办理！") : tz("人气精选，下单即刻自动发货！")}
              </span>
              <h2 id="hmv-auto-title">
                {auto ? tz("自动化充值专区") : tz("热门推荐专区")}
                <span aria-hidden="true">✦</span>
              </h2>
              <p>{auto ? tz("支持自动开通与进度实时追踪，选好规格直接下单。") : tz("精选热门会员与数字商品，付款后自动发送至你的邮箱。")}</p>
            </div>
            <button type="button" onClick={onOrders} className="hmv-order-link">
              {tz("查看我的订单进度")}
              <ArrowUpRightIcon size={16} />
            </button>
          </header>

          <ul className="hmv-auto-grid">
            {spotlightProducts.map((p, idx) => {
              const tags = [tz("日常之选"), tz("进阶之选"), tz("人气推荐"), tz("限时精选")];
              return (
                <li key={p.key} className="hmv-auto-plan">
                  <span className="hmv-auto-tag">
                    <ZapIcon size={12} />
                    {p.low ? tz("仅剩少量") : tags[idx % tags.length]}
                  </span>
                  <VipCard
                    name={p.name}
                    subtitle={p.specCount > 1 ? tf("{0} 个规格可选", p.specCount) : p.specName}
                    logo={p.logo}
                    cover={p.cover}
                    soldOut={p.soldOut}
                    shopLabel={shopName}
                    tone={toneForName(p.name, idx)}
                    compact
                    onClick={() => onOpen(p.specId)}
                  />
                  <div className="hmv-auto-body">
                    <p className="hmv-auto-detail">{p.line || tz("选好规格付款，系统自动为你交付。")}</p>
                    <span className="hmv-auto-status">
                      <ZapIcon size={13} />
                      {p.isGpt ? (
                        <>
                          {tz("自动充值")} <strong>{tz("最快 3–5 分钟到账")}</strong>
                        </>
                      ) : (
                        <>
                          {tz("自动发货")} <strong>{tz("付款后即时送达")}</strong>
                        </>
                      )}
                    </span>
                    <div className="hmv-auto-bottom">
                      <p>
                        <span>{tz("本站售价")}</span>
                        <b>
                          ¥{p.priceYuan}
                          {p.from ? <small className="ml-0.5 text-[13px] font-bold opacity-60">{tz("起")}</small> : null}
                        </b>
                      </p>
                      <button type="button" className="hmv-auto-buy" onClick={() => onOpen(p.specId)}>
                        {p.soldOut ? tz("暂时缺货") : tz("立即选购")}
                        <ArrowUpRightIcon size={15} />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* VIP CARD WALLET GRID */}
      <section ref={walletRef} id="vip-wallet" className="hmv-wallet" aria-labelledby="hmv-wallet-title">
        <div className="hmv-wallet-head">
          <div>
            <h2 id="hmv-wallet-title">{tz("挑一张会员卡")}</h2>
            <p>{tz("会员服务与售后进度，都在订单页一目了然")}</p>
          </div>
          {narrowed ? (
            <button
              type="button"
              className="hmv-pill-btn is-soft"
              style={{ height: 38, paddingInline: 16, fontSize: 13 }}
              onClick={() => {
                onSearch("");
                onCategory(0);
              }}
            >
              {tz("查看全部商品")} ✕
            </button>
          ) : null}
        </div>

        {/* Category Filter Pills */}
        {categories.length > 1 ? (
          <div className="hmv-cats" role="group" aria-label={tz("商品分类")}>
            <button type="button" aria-pressed={category === 0} onClick={() => onCategory(0)}>
              {tz("全部")}
              <span className="opacity-65 text-[12px]">{total}</span>
            </button>
            {categories.map((c) => (
              <button key={c.id} type="button" aria-pressed={category === c.id} onClick={() => onCategory(c.id)}>
                {c.icon ? <span aria-hidden="true">{c.icon}</span> : null}
                {c.name}
                <span className="opacity-65 text-[12px]">{c.specCount}</span>
              </button>
            ))}
          </div>
        ) : null}

        {products.length > 0 ? (
          <ul className="hmv-wallet-grid">
            {products.map((p, idx) => (
              <li key={p.key} style={{ "--i": idx } as CSSProperties}>
                <VipCard
                  name={p.name}
                  subtitle={p.line || (p.specCount > 1 ? tf("{0} 个规格可选", p.specCount) : p.specName)}
                  priceText={p.soldOut ? tz("暂时没货") : p.from ? tf("¥{0} 起", p.priceYuan) : `¥${p.priceYuan}`}
                  statusText={p.soldOut ? tz("补货中") : p.low ? tz("仅剩少量") : tz("有货")}
                  actionHint={p.partnerPrice ? `${tz("黑金")} ¥${p.partnerPrice}` : tz("立即选购")}
                  soldOut={p.soldOut}
                  lowStock={p.low}
                  logo={p.logo}
                  cover={p.cover}
                  shopLabel={shopName}
                  tone={toneForName(p.name, idx)}
                  onClick={() => onOpen(p.specId)}
                />
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-8 rounded-[28px] border-2 border-dashed p-12 text-center" style={{ borderColor: "var(--hmv-dash)", background: "var(--hmv-card)" }}>
            <p className="text-[17px] font-bold" style={{ color: "var(--hmv-muted-fg)" }}>
              {search.trim()
                ? tz("没有找到这个商品，换个关键词试试。")
                : category > 0
                  ? tz("这个分类下暂时没有商品。")
                  : tz("商品还没上架，过些时候再来看看。")}
            </p>
            <div className="mt-5 flex justify-center gap-3">
              {narrowed ? (
                <button
                  type="button"
                  className="hmv-pill-btn is-coral"
                  onClick={() => {
                    onSearch("");
                    onCategory(0);
                  }}
                >
                  {tz("看全部商品")}
                </button>
              ) : (
                <button type="button" className="hmv-pill-btn is-soft" onClick={onContact}>
                  {tz("联系客服")}
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* HOW IT WORKS (Playful Tilted Number Blocks) */}
      {!narrowed ? (
        <section className="hmv-steps-section" aria-labelledby="hmv-steps-title">
          <div className="hmv-section-head">
            <div>
              <h2 id="hmv-steps-title">
                {tz("付款之后，")}
                <span>{tz("每一步都清清楚楚")}</span>
              </h2>
              <p>{tz("不用干等，也不用反复催单")}</p>
            </div>
          </div>
          <ol className="hmv-steps-list">
            {(auto
              ? [
                  [tz("自动开通"), tz("付款确认后立刻开始自动办理，通常 3–5 分钟左右完成。")],
                  [tz("进度看得见"), tz("每一步实时更新在订单页，凭邮箱和查单密码随时查看。")],
                  [tz("贴心售后"), tz("不会自动续费，遇到任何问题随时联系客服协助处理。")],
                ]
              : [
                  [tz("自动发货"), tz("付款确认后系统自动发货，卡密与指引直接发往收货邮箱。")],
                  [tz("随时可查"), tz("忘记保存也不怕，用邮箱和查单密码随时找回历史订单。")],
                  [tz("有人帮忙"), tz("提供详细使用教程，遇到问题直接联系在线客服。")],
                ]
            ).map(([title, desc], idx) => (
              <li key={title}>
                <span className="hmv-step-num" aria-hidden="true">
                  {idx + 1}
                </span>
                <h3>{title}</h3>
                <p>{desc}</p>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {/* HELP GUIDES */}
      {help.length > 0 && !narrowed ? (
        <section className="mt-10" aria-labelledby="hmv-help-title">
          <div className="hmv-section-head">
            <div>
              <h2 id="hmv-help-title">
                {tz("教程中心，")}
                <span>{tz("第一次来先看这几篇")}</span>
              </h2>
            </div>
            <button type="button" className="hmv-order-link" onClick={onHelpAll}>
              {tz("查看全部教程")}
              <ArrowUpRightIcon size={16} />
            </button>
          </div>
          <ul className="ag-list">
            {help.map((a) => (
              <li key={a.id}>
                <button type="button" onClick={() => onHelp(a.id)}>
                  <span>
                    <b>{a.title}</b>
                    <small>
                      {tz(a.category)} · {tf("约 {0} 分钟", a.readMinutes)}
                    </small>
                  </span>
                  <i aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* CORAL SUPPORT BANNER (Signature Hello My VIP footer CTA block) */}
      {!narrowed ? (
        <section className="hmv-support" aria-label={tz("联系与快捷服务")}>
          <div>
            <h2>{tz("有疑问？随时找我们")}</h2>
            <p>{tz("好用的会员服务，清楚的每一步。下单前或使用中遇到问题，都可以点右侧入口。")}</p>
          </div>
          <ul className="hmv-support-cards">
            <li>
              <button type="button" className="hmv-support-card" onClick={onOrders}>
                <span className="hmv-support-icon" style={{ background: "#dcefff", color: "#1668d8" }}>
                  单
                </span>
                <span className="min-w-0 flex-1">
                  <b>{tz("查询我的订单")}</b>
                  <small>{tz("凭收货邮箱与查单密码查看卡密和办理进度")}</small>
                </span>
                <ArrowUpRightIcon size={18} />
              </button>
            </li>
            <li>
              <button type="button" className="hmv-support-card" onClick={onContact}>
                <span className="hmv-support-icon" style={{ background: "#d8f3e5", color: "#13804f" }}>
                  客
                </span>
                <span className="min-w-0 flex-1">
                  <b>{tz("联系在线客服")}</b>
                  <small>{contactLine || tz("售前咨询、售后协助与问题排查")}</small>
                </span>
                <ArrowUpRightIcon size={18} />
              </button>
            </li>
            {partner ? (
              <li>
                <button type="button" className="hmv-support-card" onClick={partner.onClick}>
                  <span className="hmv-support-icon" style={{ background: "#fff0c2", color: "#a86f00" }}>
                    合
                  </span>
                  <span className="min-w-0 flex-1">
                    <b>{partner.text}</b>
                    <small>{tz("合作伙伴、分站搭建与批发合作入口")}</small>
                  </span>
                  <ArrowUpRightIcon size={18} />
                </button>
              </li>
            ) : null}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
