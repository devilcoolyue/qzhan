// 液态玻璃 (2026-12-29): the shop's home in this look, laid out the way Apple's store is: a two-tone headline, one product to a large
// white tile, a short button, the picture at the bottom of the tile. The other looks keep the page in App.tsx. Styles: glass.css .ah-*.
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { GlassCard, wordFor } from "./GlassCard";
import { ProductCover } from "./ProductCover";
import { RedeemStart, buyLink, tidy } from "./Redeem";
import { tf, tz } from "./i18n";

export interface HomeProduct {
  key: string; specId: number; name: string; line: string; specName: string; specCount: number;
  priceYuan: number; from: boolean; partnerPrice: string; cover: string; logo: string; isGpt: boolean;
  soldOut: boolean; low: boolean;
}
export interface HomeCategory { id: number; name: string; icon: string; specCount: number }

/** Black words, then grey ones, in one line: this look's headings. */
export function TwoTone({ as: Tag = "h2", className, id, head, rest }: { as?: "h1" | "h2" | "h3"; className?: string; id?: string; head: string; rest?: string }) {
  return <Tag id={id} className={className}>{head}{rest ? <> <span>{rest}</span></> : null}</Tag>;
}

function BigLogo({ src, name }: { src: string; name: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (src && !failed) return <img className="ah-logo" src={src} alt="" onError={() => setFailed(true)} />;
  return <span className="ah-logo ah-letter" aria-hidden>{[...name.trim()][0]}</span>;
}

/** A product's picture: the one the owner uploaded, else the glass card over its word (Plus, Pro, GPT…), else its logo, large. */
export function ProductArt({ name, label, note, cover, logo, isGpt, lazy = true }: { name: string; label: string; note: string; cover?: string; logo: string; isGpt: boolean; lazy?: boolean }) {
  const word = wordFor(name, isGpt);
  return (
    <ProductCover src={cover} className="ah-cover" lazy={lazy} fallback={word ? (
      <div className="ah-card" data-ink={word.toLowerCase()} aria-hidden>
        <GlassCard size="tile" word={word}>
          <span className="rc-kind">{name}</span>
          <div className="rc-face-row"><span className="rc-small">{label}</span><span className="rc-small">{note}</span></div>
        </GlassCard>
      </div>
    ) : <div className="ah-plain"><BigLogo src={logo} name={name} /></div>} />
  );
}

function Tile({ p, size, shop, index, onOpen }: { p: HomeProduct; size: "hero" | "half" | "small"; shop: string; index: number; onOpen: (specId: number) => void }) {
  return (
    <article className="ah-tile" data-size={size} data-out={p.soldOut || undefined} style={{ "--i": index } as CSSProperties}>
      <div className="ah-say">
        {p.low || (p.soldOut && size === "small") ? <p className="ah-flag">{p.soldOut ? tz("暂时没货") : tz("仅剩少量")}</p> : null}
        <h3 className="ah-name">{p.name}</h3>
        {p.line ? <p className="ah-line">{p.line}</p> : null}
        <p className="ah-price">{p.from ? tf("¥{0} 起", p.priceYuan) : `¥${p.priceYuan}`}{p.partnerPrice ? <span>{tz("黑金 ¥")}{p.partnerPrice}</span> : null}</p>
        <button type="button" className="rc-btn ah-buy" aria-label={p.soldOut ? `${p.name} · ${tz("暂时没货")}` : tf("购买 {0}", p.name)} onClick={() => onOpen(p.specId)} data-ic="bag">{p.soldOut ? tz("暂时没货") : tz("购买")}</button>
      </div>
      <div className="ah-art"><ProductArt name={p.name} label={p.specCount > 1 ? tf("{0} 个规格", p.specCount) : p.specName} note={size === "hero" ? shop : ""} cover={p.cover} logo={p.logo} isGpt={p.isGpt} lazy={size !== "hero"} /></div>
    </article>
  );
}

/** One line to type a code in: goes to the redeem page with it. */
function RedeemStrip({ buy }: { buy: string }) {
  const [code, setCode] = useState("");
  return (
    <section className="ah-redeem" aria-labelledby="ah-redeem-title">
      <div>
        <TwoTone id="ah-redeem-title" className="ah-h2" head={tz("已有兑换码？")} rest={tz("在这里兑换，几分钟自动开通。")} />
        {buy ? <a href={buy} target="_blank" rel="noopener noreferrer" className="rc-link">{tz("去购买兑换码")}&nbsp;↗</a> : null}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); window.location.hash = `#/redeem/${encodeURIComponent(code.trim())}`; }}>
        <input aria-label={tz("兑换码")} value={code} onChange={(e) => setCode(tidy(e.target.value))} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="GPT-XXXX-XXXX-XXXX-XXXX" />
        <button type="submit" className="rc-btn" data-ic="ticket">{tz("兑换")}</button>
      </form>
    </section>
  );
}

export function GlassHome({ desktop, shopName, intro, contactLine, products, total, categories, category, onCategory, search, onSearch, onOpen, settings, help, onHelp, onHelpAll, onOrders, onContact, notice, banners, langToggle, partner }: {
  desktop: boolean; shopName: string; intro: string; contactLine: string;
  products: HomeProduct[]; total: number; categories: HomeCategory[]; category: number; onCategory: (id: number) => void;
  search: string; onSearch: (q: string) => void; onOpen: (specId: number) => void; settings: Record<string, string>;
  help: { id: number; title: string; category: string; readMinutes: number }[]; onHelp: (id: number) => void; onHelpAll: () => void;
  onOrders: () => void; onContact: () => void; notice?: ReactNode; banners?: ReactNode; langToggle?: ReactNode; partner?: { text: string; onClick: () => void } | null;
}) {
  const [code, setCode] = useState("");
  const narrowed = category > 0 || !!search.trim();
  const gptAuto = settings.gpt_auto_on === "1";
  const redeemOn = settings.redeem_on === "1";
  const auto = gptAuto && (narrowed || products.some((p) => p.isGpt));
  // nothing on sale and codes in use: the card to type one on is the home
  const redeemHero = !narrowed && products.length === 0 && (redeemOn || gptAuto);
  const hero = narrowed ? null : products[0] ?? null;
  const rest = hero ? products.slice(1) : products;
  const big = rest.length <= 6 ? rest : rest.slice(0, 2);
  const small = rest.slice(big.length);

  return (
    <div className="ah">
      {notice}
      {redeemHero ? (
        <>
          {langToggle ? <div className="ah-lang">{langToggle}</div> : null}
          <RedeemStart name={shopName} buy={buyLink(settings)} typed={code} onType={setCode} onGo={() => { window.location.hash = `#/redeem/${encodeURIComponent(code.trim())}`; }} />
        </>
      ) : (
        <header className="ah-head">
          <div>
            {langToggle ? <div className="ah-lang">{langToggle}</div> : null}
            <TwoTone as="h1" head={tf("{0}。", shopName)} rest={intro || (auto ? tz("选好就付款，几分钟自动开通。") : tz("选好就付款，订单随时可查。"))} />
            {contactLine ? <p className="ah-contact">{contactLine}</p> : null}
          </div>
          <nav aria-label={tz("常用")}>
            <button type="button" className="rc-link" onClick={onOrders}>{tz("查订单")}&nbsp;›</button>
            <button type="button" className="rc-link" onClick={onContact}>{tz("联系客服")}&nbsp;›</button>
            {partner ? <button type="button" className="rc-link" onClick={partner.onClick}>{partner.text}&nbsp;›</button> : null}
          </nav>
        </header>
      )}
      {banners}

      {categories.length > 1 || (!desktop && (total > 8 || search)) ? (
        <div className="ah-tools">
          {!desktop && (total > 8 || search) ? (
            <label className="ah-search"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden><circle cx="7" cy="7" r="4.6" /><path d="m10.6 10.6 3 3" /></svg>
              <input type="search" aria-label={tz("搜索商品")} value={search} onChange={(e) => onSearch(e.target.value)} placeholder={tz("搜索商品")} /></label>
          ) : null}
          {categories.length > 1 ? (
            <div className="ah-cats no-scrollbar" role="group" aria-label={tz("商品分类")}>
              <button type="button" aria-pressed={category === 0} onClick={() => onCategory(0)}>{tz("全部")}</button>
              {categories.map((c) => <button key={c.id} type="button" aria-pressed={category === c.id} onClick={() => onCategory(c.id)}>{c.name}</button>)}
            </div>
          ) : null}
        </div>
      ) : null}

      {hero ? <Tile p={hero} size="hero" shop={shopName} index={0} onOpen={onOpen} /> : null}
      {!redeemHero && redeemOn && !narrowed ? <RedeemStrip buy={buyLink(settings)} /> : null}
      {big.length ? <div className="ah-grid" data-n={big.length}>{big.map((p, i) => <Tile key={p.key} p={p} size="half" shop={shopName} index={i + 1} onOpen={onOpen} />)}</div> : null}
      {small.length ? (
        <>
          <TwoTone className="ah-h2 ah-gap" head={tz("更多商品。")} rest={tz("慢慢挑。")} />
          <div className="ah-small">{small.map((p, i) => <Tile key={p.key} p={p} size="small" shop={shopName} index={i} onOpen={onOpen} />)}</div>
        </>
      ) : null}
      {products.length === 0 && !redeemHero ? (
        <div className="ah-none">
          <p>{search.trim() ? tz("没有找到这个商品，换个词试试。") : category > 0 ? tz("这个分类下暂时没有商品。") : tz("商品还没上架，过些时候再来看看。")}</p>
          {narrowed ? <button type="button" className="rc-btn" onClick={() => { onSearch(""); onCategory(0); }} data-ic="eye">{tz("看全部商品")}</button> : <button type="button" className="rc-link" onClick={onContact}>{tz("联系客服")}&nbsp;›</button>}
        </div>
      ) : null}

      {narrowed || redeemHero ? null : (
        <section aria-labelledby="ah-after">
          <TwoTone id="ah-after" className="ah-h2 ah-gap" head={tz("付款之后。")} rest={tz("不用干等，也不用催。")} />
          <ul className="ah-after">
            {(auto ? [
              [tz("自动开通。"), tz("收到就开始办，通常 5 分钟左右。")],
              [tz("进度看得见。"), tz("办到哪一步，页面上实时写着。")],
              [tz("不会自动续费。"), tz("开好以后，替你把自动续费关掉。")],
            ] : [
              [tz("自动发货。"), tz("付款确认后，内容会发到你的邮箱。")],
              [tz("随时可查。"), tz("用邮箱和查单密码就能看到订单。")],
              [tz("有人帮忙。"), tz("遇到问题，直接联系客服。")],
            ]).map(([b, p]) => <li key={b}><b>{b}</b> <span>{p}</span></li>)}
          </ul>
        </section>
      )}

      {help.length && !narrowed ? (
        <section aria-labelledby="ah-help">
          <div className="ah-row ah-gap"><TwoTone id="ah-help" className="ah-h2" head={tz("帮助。")} rest={tz("第一次来，先看这几篇。")} /><button type="button" className="rc-link" onClick={onHelpAll}>{tz("全部教程")}&nbsp;›</button></div>
          <ul className="ag-list">
            {help.map((a) => <li key={a.id}><button type="button" onClick={() => onHelp(a.id)}><span><b>{a.title}</b><small>{tz(a.category)} · {tf("约 {0} 分钟", a.readMinutes)}</small></span><i aria-hidden /></button></li>)}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
