import { taskMatches } from "./adminPages";
// 后台外壳（后台重整第 2 步，2026-11-02，交接清单「新外壳和菜单」；样图 admin-rework/后台重整方案.html）。
// 默认跟随系统的深浅色；店主也可以在「我的」里手动选「跟随系统 / 深色 / 浅色」（只存在这台设备上）。
// 2026-12-30 改成液态玻璃：没有左边菜单了。电脑（1024 以上）顶上浮一条玻璃菜单，右边一小块是搜索和「我的」；一组里的页是下面一排字。
// 手机：底部浮一条 首页 / 商品 / 收款 / 订单 / 我的，旁边一个圆是搜索。「我的」是底栏放不下的几组 + 店铺链接 + 外观 + 退出。
// 2026-12-09：托管店的菜单是短的：首页 · 商品 · 进货 · 收款 · 订单 · 店铺，
// 其余都在「更多功能」一页里（adminPages.ts shortGroups / moreSections）；一组里不常用的页收在标签最后的「更多」后面。
// aiqq.io 自己的后台照旧是全部各组（多「开卡充值」「高级」）。
// 样式在 glass-admin.css（版式）和 theme.css 的 `.adm-*` 段（颜色和零件）；菜单和页面的说明来自页面登记表 adminPages.ts。
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useGlassEdge } from "./glassEdge";
import { isHostedShop, isSelfHosted, LOOK_KEY, readLook, siteName, subscribeSiteName, type AdminLook } from "./brand";
import { guideUrl } from "./QzhanGuide"; // 店主手册 (2026-11-05)
// the pages and who sees them: adminPages.ts (后台重整第 1 步)
import { ADMIN_GROUPS, hiddenInGroup, isMorePage, shortGroups, subTabsOf, type AdminGroupKey, type AdminPage } from "./adminPages";
import { TipLayer } from "./AdminTips"; // 按钮和菜单的提示
import { DialogHost } from "./admin/dialogs"; // 后台自己的确认框（替掉浏览器弹窗）
export type { AdminGroupKey, AdminPage };

type PageMeta = { key: AdminPage; label: string; desc: string; soon?: boolean; navHidden?: boolean; parent?: string; subLabel?: string; group: (typeof ADMIN_GROUPS)[number] };

const PAGE_INDEX: Record<string, PageMeta> = {};
for (const group of ADMIN_GROUPS) for (const page of group.pages) PAGE_INDEX[page.key] = { ...page, group };

export function adminPageMeta(page: AdminPage): PageMeta {
  return PAGE_INDEX[page] ?? (PAGE_INDEX.dashboard as PageMeta);
}
export function isAdminPage(value: string | null | undefined): value is AdminPage {
  return !!value && value in PAGE_INDEX;
}

// 一套线性图标（样图里的 symbol），不用 emoji
const ICON_PATHS: Record<string, ReactNode> = {
  home: <path d="M3 9.5 10 4l7 5.5V16a1 1 0 0 1-1 1h-3.5v-4.5h-5V17H4a1 1 0 0 1-1-1z" />,
  order: <><rect x="4" y="3" width="12" height="14" rx="2" /><path d="M7 7.5h6M7 10.5h6M7 13.5h3.5" /></>,
  box: <path d="M3.5 6.5 10 3l6.5 3.5v7L10 17l-6.5-3.5z M3.5 6.5 10 10l6.5-3.5 M10 10v7" />,
  pay: <><rect x="2.5" y="5" width="15" height="11" rx="2" /><path d="M2.5 8.5h15" /></>,
  mega: <><path d="M4 8v4h2.5L13 15.5v-11L6.5 8z" /><path d="M15.5 8a3 3 0 0 1 0 4" /></>,
  people: <><circle cx="7.5" cy="7" r="2.6" /><circle cx="14" cy="8" r="2" /><path d="M2.8 16c.6-2.6 2.4-4 4.7-4s4.1 1.4 4.7 4M12.5 12.3c2.2-.4 3.9.8 4.6 3.2" /></>,
  shop: <path d="M3.5 8.5V16a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V8.5M2.5 8.5 4 3.5h12l1.5 5c0 1.2-1 2-2.2 2s-2.3-.8-2.3-2c0 1.2-1 2-2.4 2-1.3 0-2.4-.8-2.4-2 0 1.2-1 2-2.3 2s-2.4-.8-2.4-2z" />,
  shield: <><path d="M10 2.8 16 5v4.6c0 3.6-2.5 6.3-6 7.6-3.5-1.3-6-4-6-7.6V5z" /><path d="m7.4 10 1.8 1.8 3.4-3.6" /></>,
  user: <><circle cx="10" cy="7" r="3" /><path d="M4 17c.8-3 3-4.6 6-4.6s5.2 1.6 6 4.6" /></>,
  card: <><rect x="2.5" y="5" width="15" height="10" rx="2" /><path d="M2.5 8.5h15M5.5 12h3" /></>,
  bolt: <path d="M11 2.5 4.5 11H10l-1 6.5L15.5 9H10z" />,
  truck: <><path d="M2.5 5.5h9v8h-9zM11.5 8.5h3.2l2.8 2.8v2.2h-6" /><circle cx="5.8" cy="15" r="1.5" /><circle cx="14.2" cy="15" r="1.5" /></>,
  grid: <><rect x="3.5" y="3.5" width="5" height="5" rx="1.2" /><rect x="11.5" y="3.5" width="5" height="5" rx="1.2" /><rect x="3.5" y="11.5" width="5" height="5" rx="1.2" /><rect x="11.5" y="11.5" width="5" height="5" rx="1.2" /></>,
  search: <><circle cx="9" cy="9" r="5.5" /><path d="m13.5 13.5 3.5 3.5" /></>,
  back: <path d="m12 4.5-5.5 5.5 5.5 5.5" />,
  out: <path d="M11 4h4a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-4M8 13.5 4.5 10 8 6.5M4.5 10H13" />,
};
export function AdmIcon({ name, className }: { name: string; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className={className ?? "adm-ic"} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      {ICON_PATHS[name] ?? ICON_PATHS.box}
    </svg>
  );
}


// 外观：跟随系统（默认）/ 深色 / 浅色，存在这台设备上
const LOOK_ICON: Record<string, string> = { system: "display", obsidian: "moon", porcelain: "sun" };
const LOOKS: { key: AdminLook; label: string; tip: string }[] = [
  { key: "system", label: "跟随系统", tip: "跟着电脑或手机的深浅色走" },
  { key: "obsidian", label: "深色", tip: "一直用深色" },
  { key: "porcelain", label: "浅色", tip: "一直用浅色" },
];
// 手机底栏：首页 / 商品 / 收款 / 订单 + 我的（和左边菜单一个顺序）
const PHONE_BAR: { group: AdminGroupKey; label: string }[] = [
  { group: "home", label: "首页" },
  { group: "products", label: "商品" },
  { group: "pay", label: "收款" },
  { group: "orders", label: "订单" },
];

// 填资料、改设置的页窄一些，一行一项读起来不用扫很远；列表、报表用宽的
const NARROW: ReadonlySet<string> = new Set(["dashboard", "profile", "contacts", "legal", "telegram", "email", "tggroup", "terms", "aisupport", "aihosting", "usdt", "redeem", "upgrade", "more", "system", "audit", "export", "blacklist"]);

// 「更多」: the groups whose extra tabs the owner opened, kept on this device
const TABS_KEY = "sa-admin-more-tabs";
function readExpanded(): ReadonlySet<string> {
  try {
    const v: unknown = JSON.parse(window.localStorage.getItem(TABS_KEY) ?? "[]");
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export type AdminBadges = Partial<Record<AdminPage, number>>;
type ShellPage = { key: AdminPage; label: string; desc: string; soon?: boolean; navHidden?: boolean; parent?: string; subLabel?: string; more?: boolean };
type ShellGroup = { key: AdminGroupKey; title: string; icon: string; more?: boolean; pages: readonly ShellPage[] };

export function AdminShell({ page, onNavigate, badges, user, onLogout, allowedPages, upgradeTo, planLine, feeCard, children }: {
  page: AdminPage;
  onNavigate: (page: AdminPage) => void;
  badges: AdminBadges;
  user: { name: string; role: string; scopeCount: number };
  onLogout: () => void;
  // the pages this viewer may open (adminPages.ts visiblePages: hosted or not, plan, AI operator key); empty groups are hidden
  allowedPages: ReadonlySet<AdminPage>;
  /** 「升级到 X 版」 at the foot of the menu (a hosted shop below 旗舰版) */
  upgradeTo?: string;
  /** under the shop's name: 「专业版 · 到期 12-02」 (a hosted shop) */
  planLine?: string;
  /** 预存 + 按单手续费 (2026-11-29): the balance, on a card that opens the 升级套餐 page with the book (a 旗舰版 shop has no upgrade card) */
  feeCard?: string;
  children: ReactNode;
}) {
  // every group with the pages this viewer may open: the search, the numbers and aiqq.io's own menu
  const allGroups = useMemo<readonly ShellGroup[]>(
    () => (ADMIN_GROUPS as unknown as readonly ShellGroup[]).map((g) => ({ ...g, pages: g.pages.filter((p) => !p.navHidden && allowedPages.has(p.key)) })).filter((g) => g.pages.length > 0),
    [allowedPages],
  );
  // 更多功能 (2026-12-09): a hosted shop's menu is the short one; the rest opens from the 「更多功能」 page
  const short = isHostedShop() && allowedPages.has("more");
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(readExpanded);
  const groups = useMemo<readonly ShellGroup[]>(
    () => (short ? (shortGroups(allowedPages, page, expanded) as unknown as readonly ShellGroup[]) : allGroups),
    [short, allGroups, allowedPages, page, expanded],
  );
  const phoneBar = PHONE_BAR.filter((b) => groups.some((g) => g.key === b.group));
  const metaRaw = adminPageMeta(page);
  const meta = { ...metaRaw, group: groups.find((g) => g.key === metaRaw.group.key) ?? allGroups.find((g) => g.key === metaRaw.group.key) ?? (metaRaw.group as unknown as ShellGroup) };
  // the 「更多功能」 page itself, or a page of a group that is not in the short menu (营销 › 优惠券): the menu lights 「更多功能」
  const inMore = short && (page === "more" || !groups.some((g) => g.key === metaRaw.group.key));
  // 「更多」 at the end of a short-menu group's tabs: its extra pages (店铺 › 邮件、网站文字…)
  const moreTabs = short && !inMore ? hiddenInGroup(allowedPages, metaRaw.group.key) : 0;
  const tabsOpen = moreTabs > 0 && meta.group.pages.some((p) => p.more);
  const toggleTabs = () => {
    const next = new Set(expanded);
    if (tabsOpen) next.delete(metaRaw.group.key); else next.add(metaRaw.group.key);
    setExpanded(next);
    try { window.localStorage.setItem(TABS_KEY, JSON.stringify([...next])); } catch { /* private window: this visit only */ }
    // closing while an extra page is open: back to the group's first page, or the tabs would open again at once
    if (tabsOpen && isMorePage(page)) { const first = meta.group.pages.find((p) => !p.more); if (first) onNavigate(first.key); }
  };
  const allowedRows = useMemo(() => (ADMIN_GROUPS as unknown as readonly ShellGroup[]).flatMap((g) => g.pages.filter((p) => allowedPages.has(p.key)).map((p) => ({ ...p, group: g }))), [allowedPages]);
  // 一组里的页和它们的子页排成一排（2026-12-30）：「货源平台」后面直接就是「GPT 自动代充」，不再分两层
  const tabs = meta.group.pages.flatMap((p) => {
    const subs = subTabsOf(allowedPages, p.key, page, short, expanded) as unknown as readonly ShellPage[];
    return subs.length > 1 ? subs.map((x) => (x.key === p.key ? { ...x, label: x.subLabel ?? x.label } : x)) : [p];
  });
  const tabBadge = (key: AdminPage): number => (badges[key] ?? 0) + allowedRows.filter((p) => p.parent === key).reduce((sum, p) => sum + (badges[p.key] ?? 0), 0);
  const hasTabs = (!metaRaw.navHidden || !!metaRaw.parent) && (tabs.length > 1 || moreTabs > 0);
  const [navSearch, setNavSearch] = useState("");
  const [meOpen, setMeOpen] = useState(false); // 「我的」：电脑是头像下面的小菜单，手机是底下弹上来的一块
  const [searchOpen, setSearchOpen] = useState(false);
  const [look, setLook] = useState<AdminLook>(readLook);
  const chooseLook = (next: AdminLook) => {
    setLook(next);
    try { window.localStorage.setItem(LOOK_KEY, next); } catch { /* private window: this visit only */ }
  };
  const shopName = useSyncExternalStore(subscribeSiteName, siteName);

  // a group's number counts every page of it, the ones behind 「更多」 too
  const groupBadge = (groupKey: AdminGroupKey): number => {
    const group = allGroups.find((g) => g.key === groupKey);
    return group ? group.pages.reduce((sum, p) => sum + tabBadge(p.key), 0) : 0;
  };
  // what 「更多功能」 holds for this viewer: the groups outside the short menu, and their numbers (a 结算单 waiting must still show)
  const moreGroups = short ? allGroups.filter((g) => !groups.some((x) => x.key === g.key)) : [];
  const moreBadge = moreGroups.reduce((sum, g) => sum + groupBadge(g.key), 0);
  const query = navSearch.trim().toLowerCase();
  const matches = useMemo(() => {
    if (!query) return [];
    const list: (ShellPage & { group: ShellGroup })[] = [];
    for (const group of allGroups) for (const p of [...group.pages, ...allowedRows.filter((r) => r.group.key === group.key && r.parent)]) {
      if ((short && taskMatches(p.key, query)) || p.label.toLowerCase().includes(query) || p.desc.toLowerCase().includes(query) || group.title.includes(query)) list.push({ ...p, group });
    }
    return list;
  }, [query, allGroups, allowedRows, short]);

  // Ctrl K（Mac 上 ⌘K）打开搜索，Esc 关掉
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setMeOpen(false); setSearchOpen(true); }
      if (e.key === "Escape") { setMeOpen(false); setSearchOpen(false); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const closeAll = () => { setMeOpen(false); setSearchOpen(false); setNavSearch(""); };
  useEffect(() => {
    closeAll(); window.scrollTo({ top: 0 });
    // 手机上这一排字比屏幕宽：把选中的那个露出来
    const on = document.querySelector<HTMLElement>('.adm-tab[data-on="true"]'), row = on?.parentElement;
    if (on && row) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
  }, [page]);

  const go = (next: AdminPage) => { onNavigate(next); closeAll(); };
  const goGroup = (groupKey: AdminGroupKey) => {
    const group = groups.find((g) => g.key === groupKey) ?? allGroups.find((g) => g.key === groupKey);
    if (!group) return;
    const first = group.pages.find((p) => !p.soon) ?? group.pages[0];
    if (first) go(first.key);
  };

  const searchResults = query ? (
    <div className="adm-search-list">
      {matches.map((m) => (
        <button key={m.key} type="button" onClick={() => go(m.key)} data-tip={m.desc} className="adm-search-item" disabled={!!m.soon}>
          <span className="adm-search-crumb">{short && m.group.more ? "更多功能 › " : ""}{m.group.title} ›</span> <span>{m.label}</span>
          {m.soon ? <span className="adm-soon-pill">即将推出</span> : null}
          {badges[m.key] ? <span className="adm-badge" aria-label={`${badges[m.key]} 项要处理`}>{badges[m.key]}</span> : null}
        </button>
      ))}
      {matches.length === 0 ? <p className="adm-search-empty">没找到，试试「补货」「改价」「没发货」</p> : null}
    </div>
  ) : null;

  const lookSwitch = (
    <div className="adm-look" role="group" aria-label="后台外观">
      {LOOKS.map((l) => (
        <button key={l.key} type="button" data-on={look === l.key ? "true" : "false"} aria-pressed={look === l.key} onClick={() => chooseLook(l.key)} className="adm-look-btn" data-ic={LOOK_ICON[l.key]}>{l.label}</button>
      ))}
    </div>
  );
  const feeRow = feeCard && allowedPages.has("upgrade") ? <button type="button" onClick={() => go("upgrade")} className="adm-me-row" data-ic="card"><span>按单付费</span><small>{feeCard}</small></button> : null;
  const upgradeRow = upgradeTo && allowedPages.has("upgrade") ? <button type="button" onClick={() => go("upgrade")} className="adm-me-row" data-ic="bolt"><span>升级到{upgradeTo}</span><small>›</small></button> : null;
  // 店主手册: on the 官网 for a hosted shop's owner, in the source repository for 单店版 (aiqq.io's own admin has no use for it)
  const guideRow = isHostedShop() ? <a href={guideUrl()} target="_blank" rel="noreferrer" className="adm-me-row" data-ic="book"><span>店主手册</span><small>↗</small></a> : null;
  const shopRow = <a href="#/" className="adm-me-row" data-ic="eye"><span>看我的店</span><small>↗</small></a>;
  // 单店版: 「由 Q站 搭建」 in the admin too, leading to 关于 (version, copyright, licence: GPL-3.0's Appropriate Legal Notices)
  const aboutRow = isSelfHosted() && allowedPages.has("upgrade") ? <button type="button" onClick={() => go("upgrade")} className="adm-me-row" data-ic="info"><span>关于</span><small>由 Q站 搭建</small></button> : null;
  const initial = (user.name.trim()[0] ?? shopName.trim()[0] ?? "Q").toUpperCase();
  const me = (
    <>
      <div className="adm-me-head">
        <span className="adm-avatar" aria-hidden="true">{initial}</span>
        <div className="min-w-0"><b className="truncate">{shopName}</b><small className="truncate">{[user.name, planLine ?? user.role].filter(Boolean).join(" · ")}</small></div>
      </div>
      <div className="adm-me-rows">{feeRow}{upgradeRow}{shopRow}{guideRow}{aboutRow}</div>
      {lookSwitch}
      <button type="button" onClick={onLogout} className="adm-me-row adm-me-out" data-ic="out"><span>退出登录</span></button>
    </>
  );

  // 选中的那一格是一小块更亮的玻璃，换组时滑过去
  const activeKey = inMore ? "more" : meta.group.key;
  const dockRef = useRef<HTMLElement | null>(null);
  const dockGlass = useGlassEdge<HTMLElement>(), sideGlass = useGlassEdge<HTMLDivElement>(), backGlass = useGlassEdge<HTMLButtonElement>(), barGlass = useGlassEdge<HTMLElement>(), findGlass = useGlassEdge<HTMLButtonElement>();
  const dockIn = useCallback((el: HTMLElement | null) => { dockRef.current = el; dockGlass(el); }, [dockGlass]);
  useLayoutEffect(() => {
    const dock = dockRef.current; if (!dock) return;
    const place = () => {
      const on = dock.querySelector<HTMLElement>('[data-on="true"]'); if (!on || !on.offsetWidth) return;
      dock.style.setProperty("--x", `${on.offsetLeft}px`); dock.style.setProperty("--w", `${on.offsetWidth}px`);
    };
    place();
    const ro = new ResizeObserver(place); ro.observe(dock);
    return () => ro.disconnect();
  }, [activeKey, groups, look]);
  // 「更多功能」里的页：左上角一颗玻璃的返回
  const back = inMore && page !== "more";
  const dot = (n: number) => (n ? <span className="adm-badge" aria-label={`${n} 项要处理`}>{n}</span> : null);

  return (
    <div className="adm min-h-screen" data-look={look}>
      <div className="adm-wall" aria-hidden="true" />
      <TipLayer />
      {/* key={look}: Chrome does not repaint what sits on a frosted bar when the look changes; a fresh bar does */}
      <header key={`hud-${look}`} className="adm-hud" data-back={back ? "true" : "false"}>
        {back ? <button ref={backGlass} type="button" onClick={() => go("more")} className="adm-glass adm-back" data-tip="回到「更多功能」"><AdmIcon name="back" />更多功能</button> : null}
        <nav ref={dockIn} className="adm-glass adm-dock" aria-label="后台导航">
          <span className="adm-lens" aria-hidden="true" />
          {groups.map((g) => {
            const active = !inMore && g.key === meta.group.key;
            return <button key={g.key} type="button" onClick={() => goGroup(g.key)} data-on={active ? "true" : "false"} aria-current={active ? "page" : undefined} className="adm-dock-item"><AdmIcon name={g.icon} />{g.title}{g.key === "home" ? null : dot(groupBadge(g.key))}</button>;
          })}
          {/* 更多功能：短菜单以外的都在这一页 */}
          {short ? <button type="button" onClick={() => go("more")} data-on={inMore ? "true" : "false"} aria-current={inMore ? "page" : undefined} className="adm-dock-item" aria-label="更多功能"><AdmIcon name="grid" />更多{dot(moreBadge)}</button> : null}
        </nav>
        <div ref={sideGlass} className="adm-glass adm-dock-side">
          <button type="button" onClick={() => { setMeOpen(false); setSearchOpen(true); }} aria-label="搜索功能" data-tip="搜索功能  ⌘K"><AdmIcon name="search" /></button>
          <button type="button" onClick={() => setMeOpen((v) => !v)} aria-label="我的" aria-expanded={meOpen} aria-controls="adm-me"><span className="adm-avatar" aria-hidden="true">{initial}</span></button>
        </div>
      </header>

      <DialogHost />
      <main className="adm-main xp-page" data-w={NARROW.has(page) ? "narrow" : "wide"} data-back={back ? "true" : "false"} key={page}>
        {hasTabs ? (
          <div role="tablist" aria-label={`${meta.group.title}的页面`} className="adm-tabs no-scrollbar">
            {tabs.map((p) => (
              <button key={p.key} type="button" role="tab" aria-selected={p.key === page} onClick={() => go(p.key)} data-on={p.key === page ? "true" : "false"} data-tip={p.desc} className="adm-tab" disabled={!!p.soon}>
                {p.label}
                {p.soon ? <span className="adm-soon-dot" aria-label="即将推出" /> : null}
                {dot(badges[p.key] ?? 0)}
              </button>
            ))}
            {/* 这一组里不常用的页：点「更多」排在后面，再点收起（这台设备记住） */}
            {moreTabs > 0 ? (
              <button type="button" onClick={toggleTabs} aria-expanded={tabsOpen} data-tip={tabsOpen ? "把不常用的几页收起来" : `「${meta.group.title}」里还有 ${moreTabs} 页不常用的`} className="adm-tab adm-tab-more">
                {tabsOpen ? "收起" : "更多…"}
              </button>
            ) : null}
          </div>
        ) : null}
        {metaRaw.soon ? <SoonPage meta={metaRaw} /> : children}
      </main>

      {/* 手机：底部 首页 / 商品 / 收款 / 订单 / 我的，旁边一个圆是搜索 */}
      <div key={`phone-${look}`} className="adm-phone">
        <nav ref={barGlass} className="adm-glass adm-bottom" aria-label="后台底部导航">
          {phoneBar.map((item) => {
            const g = groups.find((x) => x.key === item.group)!;
            const active = !meOpen && !inMore && meta.group.key === item.group;
            return (
              <button key={item.group} type="button" onClick={() => goGroup(item.group)} data-on={active ? "true" : "false"} className="adm-bottom-item" aria-current={active ? "page" : undefined}>
                <AdmIcon name={g.icon} />
                <span>{item.label}</span>
                {item.group === "home" ? null : dot(groupBadge(item.group))}
              </button>
            );
          })}
          <button type="button" onClick={() => setMeOpen((v) => !v)} data-on={meOpen || inMore || !phoneBar.some((b) => b.group === meta.group.key) ? "true" : "false"} className="adm-bottom-item" aria-expanded={meOpen} aria-controls="adm-me">
            <AdmIcon name="user" />
            <span>我的</span>
            {dot(moreBadge)}
          </button>
        </nav>
        <button ref={findGlass} type="button" onClick={() => { setMeOpen(false); setSearchOpen(true); }} className="adm-glass adm-bottom-find" aria-label="搜索功能"><AdmIcon name="search" /></button>
      </div>

      {meOpen ? (
        <div className="adm-me-back" onClick={() => setMeOpen(false)}>
          <div id="adm-me" role="dialog" aria-label="我的" className="adm-pop adm-me" onClick={(e) => e.stopPropagation()}>
            {/* 手机底栏放不下的几组 */}
            <div className="adm-me-rows adm-me-groups">
              {groups.filter((g) => !phoneBar.some((b) => b.group === g.key)).map((g) => (
                <button key={g.key} type="button" onClick={() => goGroup(g.key)} className="adm-me-row"><AdmIcon name={g.icon} /><span>{g.title}</span>{dot(groupBadge(g.key))}<small>›</small></button>
              ))}
              {short ? <button type="button" onClick={() => go("more")} className="adm-me-row"><AdmIcon name="grid" /><span>更多功能</span>{dot(moreBadge)}<small>›</small></button> : null}
            </div>
            {me}
          </div>
        </div>
      ) : null}

      {searchOpen ? (
        <div className="adm-find-back" onClick={closeAll}>
          <div role="dialog" aria-label="搜索功能" className="adm-pop adm-find" onClick={(e) => e.stopPropagation()}>
            <label>
              <span className="sr-only">搜索功能</span>
              <AdmIcon name="search" />
              <input autoFocus aria-label="搜索功能" value={navSearch} onChange={(e) => setNavSearch(e.target.value)} onKeyDown={(e) => { const first = matches[0]; if (e.key === "Enter" && !e.nativeEvent.isComposing && first && !first.soon) go(first.key); }} placeholder="改价、补货、退款…" />
            </label>
            {searchResults}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function SoonPage({ meta }: { meta: PageMeta }) {
  return (
    <div className="adm-card p-5">
      <p className="adm-eyebrow">{meta.group.title} › {meta.label}</p>
      <h1 className="font-display mt-1 text-[24px] font-black">{meta.label}（即将推出）</h1>
      <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-[#aeaeb2]">{meta.desc}。这一页按上线规划在第二段（10-25 之后）做好，位置先留在这里，到时直接出现在这个标签下，不用再找。</p>
    </div>
  );
}
