import { createContext, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { RequireAccess } from "@/components/require-access";
import { TickerLogo } from "@/components/ticker-logo";
import { listOpportunities, loadFolds, saveFold, type OpportunityBoard, type OpportunityItem } from "@/lib/opportunity";
import { layoutChain, parseBrief, type Zone } from "@/lib/brief";
import { readSearchParam, replaceUrlSearch, saveScrollPositionForKey, useScrollRestore } from "@/lib/scroll-restoration";

export const Route = createFileRoute("/opportunity")({ component: OpportunityPage });

function money(raw: string) {
  const value = Number(raw);
  if (!Number.isFinite(value)) return "—";
  return `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function MiniCandles({ candles }: { candles: { o: number; h: number; l: number; c: number }[] }) {
  if (candles.length === 0) return null;
  const highs = candles.map((bar) => bar.h);
  const lows = candles.map((bar) => bar.l);
  const top = Math.max(...highs);
  const bottom = Math.min(...lows);
  const span = top - bottom || 1;
  const width = candles.length * 16 + 8;
  const height = 48;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-12 w-auto shrink-0" aria-hidden="true">
      {candles.map((bar, index) => {
        const x = 8 + index * 16;
        const up = bar.c >= bar.o;
        const color = up ? "#1f7a3a" : "#c0392b";
        const yHigh = ((top - bar.h) / span) * (height - 8) + 4;
        const yLow = ((top - bar.l) / span) * (height - 8) + 4;
        const yOpen = ((top - bar.o) / span) * (height - 8) + 4;
        const yClose = ((top - bar.c) / span) * (height - 8) + 4;
        const bodyTop = Math.min(yOpen, yClose);
        const bodyHeight = Math.max(1, Math.abs(yClose - yOpen));
        return (
          <g key={index}>
            <line x1={x} y1={yHigh} x2={x} y2={yLow} stroke={color} strokeWidth="1" />
            <rect x={x - 3} y={bodyTop} width="6" height={bodyHeight} fill={color} />
          </g>
        );
      })}
    </svg>
  );
}

const BOARD_KEY = "mt-opp-board";
let memoryBoard: OpportunityBoard | null = null;

function readBoard(): OpportunityBoard | null {
  if (memoryBoard && Array.isArray(memoryBoard.topStrong) && Array.isArray(memoryBoard.bottomIsland)) return memoryBoard;
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(BOARD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OpportunityBoard>;
    if (!parsed || !Array.isArray(parsed.strong)) return null;
    const normalized: OpportunityBoard = {
      strong: parsed.strong ?? [],
      watch: parsed.watch ?? [],
      bottomIsland: Array.isArray(parsed.bottomIsland) ? parsed.bottomIsland : [],
      structure: parsed.structure ?? [],
      topStrong: Array.isArray(parsed.topStrong) ? parsed.topStrong : [],
      topWatch: Array.isArray(parsed.topWatch) ? parsed.topWatch : [],
      topIsland: Array.isArray(parsed.topIsland) ? parsed.topIsland : [],
      topStructure: Array.isArray(parsed.topStructure) ? parsed.topStructure : [],
      strongPressure: parsed.strongPressure ?? [],
      strongSupport: parsed.strongSupport ?? [],
      anomalies: parsed.anomalies ?? [],
    };
    memoryBoard = normalized;
    return normalized;
  } catch {
    return null;
  }
}

function writeBoard(board: OpportunityBoard) {
  memoryBoard = board;
  try {
    sessionStorage.setItem(BOARD_KEY, JSON.stringify(board));
  } catch {
    /* cache is optional */
  }
}

function StockLink({ ticker, className, children }: { ticker: string; className: string; children: ReactNode }) {
  const router = useRouter();
  const href = `/?q=${encodeURIComponent(ticker)}`;
  return (
    <a
      href={href}
      className={className}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault();
        saveScrollPositionForKey();
        sessionStorage.setItem("mt-open-ticker", ticker);
        router.history.push(href);
      }}
    >
      {children}
    </a>
  );
}

function MiniCard({ item }: { item: OpportunityItem }) {
  const hot = item.score >= 80;
  const isTop = item.direction === "见顶";
  const cardBg = hot
    ? isTop
      ? "border-[#fecaca] bg-[#fef2f2]"
      : "border-[#b7e0c2] bg-[#e8f6ec]"
    : "border-black/5 bg-white hover:border-black/10";
  const badgeStyle = hot
    ? isTop
      ? "bg-[#c41e16] text-white"
      : "bg-[#1f7a3a] text-white"
    : isTop
      ? "bg-[#fef2f2] text-[#c41e16]"
      : "bg-[#eef3f6] text-[#3d6f8f]";
  return (
    <StockLink
      ticker={item.ticker}
      className={`group flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3.5 transition-all hover:-translate-y-0.5 hover:shadow-md ${cardBg}`}
    >
      <span className="flex min-w-0 flex-col">
        <span className="flex items-center gap-1.5">
          <TickerLogo ticker={item.ticker} />
          <span className="truncate text-base font-bold text-ink">{item.ticker}</span>
          {item.score > 0 ? (
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${badgeStyle}`}>
              {item.score}
            </span>
          ) : null}
          {item.conflict ? (
            <span className="shrink-0 rounded bg-[#FFFBEB] px-1 py-0.5 text-[10px] font-semibold text-[#B45309]">
              分歧
            </span>
          ) : null}
        </span>
        <span className="mt-2 text-sm font-semibold tabular-nums text-ink">{money(item.close)}</span>
        <span className="mt-1 line-clamp-2 text-xs leading-5 text-[#5c6770]">
          {item.frame} · {item.label}
          {item.score > 0 && item.score < 85 && item.deduction ? (
            <span className="ml-1 text-[11px] text-[#B45309]" title={`最大扣分点：${item.deduction}`}>
              （扣:{item.deduction}）
            </span>
          ) : null}
        </span>
        {item.on ? <span className="mt-1 text-[11px] tabular-nums text-[#8b9198]">ET {item.on}</span> : null}
        {item.notes.length > 0 ? (
          <ul className="mt-2 space-y-0.5 border-t border-black/5 pt-2">
            {item.notes.map((note) => (
              <li key={note} className="text-[11px] leading-4 text-[#3d6f8f]">
                {note}
              </li>
            ))}
          </ul>
        ) : null}
      </span>
      <span className="flex shrink-0 flex-col items-end justify-between self-stretch">
        <MiniCandles candles={item.candles} />
        {item.zone ? <span className="text-[11px] font-medium text-[#3d6f8f]">{item.zone}</span> : null}
      </span>
    </StockLink>
  );
}


function normalizeCardZones(list: Zone[]): Zone[] {
  return list
    .map((z) => {
      const a = Number(z.low);
      const b = Number(z.high);
      if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
      return a > b ? { ...z, low: z.high, high: z.low } : z;
    })
    .filter((z): z is Zone => z !== null);
}

function ZonePosition({ brief, close, open }: { brief?: string; close: string; open?: string }) {
  if (!brief) return null;
  const price = Number(close);
  const openPrice = Number(open);
  const hasPrice = close.trim() !== "" && Number.isFinite(price);
  const parsed = parseBrief(brief);
  const support = normalizeCardZones(parsed.support);
  const resistance = normalizeCardZones(parsed.resistance);
  if (support.length === 0 && resistance.length === 0) return null;

  const chain = layoutChain(support, resistance, hasPrice ? String(price) : "");
  const up = hasPrice && Number.isFinite(openPrice) ? price > openPrice : null;
  const priceColor = up === null ? "text-ink" : up ? "text-[#00a650]" : "text-[#c41e16]";

  // Case 1: Close is inside a zone -> show exact position (0..100%) in that active zone
  if (chain.current) {
    const z = chain.current;
    const low = Number(z.low);
    const high = Number(z.high);
    const span = high - low || 1;
    const raw = hasPrice ? ((price - low) / span) * 100 : 50;
    const clamped = Math.max(0, Math.min(100, raw));
    const arrowPct = Math.max(5, Math.min(95, clamped));
    const isSup = z.role === "支撑";
    const barColor = isSup ? "#1d7a45" : "#c41e16";
    const dotClass = isSup ? "bg-[#1d7a45]" : "bg-[#c41e16]";
    const pctLabel = hasPrice ? `${Math.round(clamped)}%` : "—";

    return (
      <span className="mt-2 block w-full">
        <span className="relative block pt-4">
          {hasPrice ? (
            <span className={`absolute -top-0.5 -translate-x-1/2 text-[9px] font-semibold tabular-nums ${priceColor}`} style={{ left: `${arrowPct}%` }}>
              {pctLabel}
              <span className="block text-center text-[8px] leading-none">▼</span>
            </span>
          ) : null}
          <span className="relative block h-1.5 w-full overflow-hidden rounded-full bg-black/10">
            <span className="absolute top-0 bottom-0 left-0 rounded-full" style={{ width: `${clamped}%`, background: barColor }} />
          </span>
        </span>
        <span className="mt-1 flex items-center justify-between text-[10px] leading-none tabular-nums text-[#8b9198]">
          <span className="inline-flex items-center gap-1">
            <span className={`size-1.5 rounded-full ${dotClass}`} />
            {z.role} {z.low}–{z.high}
          </span>
          <span>{z.strength ? `(${z.strength})` : ""}</span>
        </span>
      </span>
    );
  }

  // Case 2: Close is in the corridor between nearest support (below) and nearest resistance (above)
  const nearestSup = chain.below[0] ?? null;
  const nearestRes = chain.above[chain.above.length - 1] ?? null;

  if (hasPrice && nearestSup && nearestRes) {
    const supEdge = Number(nearestSup.high);
    const resEdge = Number(nearestRes.low);
    const span = resEdge - supEdge > 0 ? resEdge - supEdge : 1;
    const clamped = Math.max(0, Math.min(100, ((price - supEdge) / span) * 100));
    const arrowPct = Math.max(5, Math.min(95, clamped));

    return (
      <span className="mt-2 block w-full">
        <span className="relative block pt-4">
          <span className={`absolute -top-0.5 -translate-x-1/2 text-[9px] font-semibold tabular-nums ${priceColor}`} style={{ left: `${arrowPct}%` }}>
            {Math.round(clamped)}%
            <span className="block text-center text-[8px] leading-none">▼</span>
          </span>
          <span className="relative block h-1.5 w-full overflow-hidden rounded-full bg-gradient-to-r from-[#1d7a45]/30 via-[#e5e7eb] to-[#c41e16]/30">
            <span
              className="absolute top-0 bottom-0 left-0 rounded-full bg-gradient-to-r from-[#1d7a45] to-[#1d7a45]/55"
              style={{ width: `${clamped}%` }}
            />
          </span>
        </span>
        <span className="mt-1 flex items-center justify-between gap-1.5 text-[10px] leading-none tabular-nums text-[#8b9198]">
          <span className="inline-flex min-w-0 items-center gap-1 truncate">
            <span className="size-1.5 shrink-0 rounded-full bg-[#1d7a45]" />
            支撑 {nearestSup.low}–{nearestSup.high}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1">
            压力 {nearestRes.low}–{nearestRes.high}
            <span className="size-1.5 shrink-0 rounded-full bg-[#c41e16]" />
          </span>
        </span>
      </span>
    );
  }

  // Case 3: Above all zones (only support below) or below all zones (only resistance above)
  const fallback = nearestSup ?? nearestRes;
  if (!fallback) return null;
  const aboveAll = hasPrice && price > Number(fallback.high);
  const clamped = aboveAll ? 100 : 0;
  const arrowPct = aboveAll ? 95 : 5;
  const isSup = fallback.role === "支撑";
  const barColor = isSup ? "#1d7a45" : "#c41e16";
  const dotClass = isSup ? "bg-[#1d7a45]" : "bg-[#c41e16]";

  return (
    <span className="mt-2 block w-full">
      <span className="relative block pt-4">
        {hasPrice ? (
          <span className={`absolute -top-0.5 -translate-x-1/2 text-[9px] font-semibold ${priceColor}`} style={{ left: `${arrowPct}%` }}>
            {aboveAll ? "上方" : "下方"}
            <span className="block text-center text-[8px] leading-none">▼</span>
          </span>
        ) : null}
        <span className="relative block h-1.5 w-full overflow-hidden rounded-full bg-black/10">
          <span className="absolute top-0 bottom-0 left-0 rounded-full" style={{ width: `${clamped}%`, background: barColor }} />
        </span>
      </span>
      <span className="mt-1 flex items-center justify-between text-[10px] leading-none tabular-nums text-[#8b9198]">
        <span className="inline-flex items-center gap-1">
          <span className={`size-1.5 rounded-full ${dotClass}`} />
          {fallback.role} {fallback.low}–{fallback.high}
        </span>
        <span>{aboveAll ? "高于全部区间" : "低于全部区间"}</span>
      </span>
    </span>
  );
}

function ZoneCard({ item }: { item: OpportunityItem }) {
  const close = Number(item.close);
  const open = Number(item.open);
  const up = Number.isFinite(close) && Number.isFinite(open) ? close > open : null;
  const priceColor = up === null ? "text-ink" : up ? "text-[#00a650]" : "text-[#c41e16]";
  const isDrop = item.label.startsWith("跌破");
  const isRise = item.label.startsWith("涨破");
  const isAnomaly = isDrop || isRise;

  return (
    <StockLink
      ticker={item.ticker}
      className="flex flex-col rounded-xl border border-black/5 bg-white px-2.5 py-2.5 transition-all hover:-translate-y-0.5 hover:shadow-md"
    >
      <span className="flex items-center justify-between gap-1.5">
        <span className="flex min-w-0 items-center gap-1.5">
          <TickerLogo ticker={item.ticker} />
          <span className="truncate text-sm font-bold text-ink">{item.ticker}</span>
        </span>
        <span className={`shrink-0 text-base font-bold tabular-nums ${priceColor}`}>{money(item.close)}</span>
      </span>
      {isAnomaly ? (
        <span
          className={`mt-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold leading-snug ${
            isDrop
              ? "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
              : "border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]"
          }`}
        >
          {item.on ? <span className="mr-1 tabular-nums opacity-85">{item.on}</span> : null}
          <span>{item.label}</span>
        </span>
      ) : (
        <>
          <span className="mt-1 text-sm font-medium text-[#3d6f8f]">{item.label}</span>
          {item.on ? <span className="mt-0.5 text-[10px] text-[#8b9198]">{item.on}</span> : null}
        </>
      )}
      <ZonePosition brief={item.brief} close={item.close} open={item.open} />
    </StockLink>
  );
}

const FoldCtx = createContext<{
  folds: Record<string, boolean>;
  ready: boolean;
  toggle: (key: string, fallback: boolean) => void;
}>({
  folds: {},
  ready: false,
  toggle: () => undefined,
});

function useFold(key: string, fallback: boolean) {
  const ctx = useContext(FoldCtx);
  const open = ctx.ready && Object.prototype.hasOwnProperty.call(ctx.folds, key) ? ctx.folds[key] : fallback;
  const toggle = () => ctx.toggle(key, fallback);
  return [open, toggle] as const;
}

function FoldChevron({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={`h-4 w-4 shrink-0 text-[#5c7d90] transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true">
      <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ZoneBoard({
  title,
  items,
  accent,
}: {
  title: string;
  items: OpportunityItem[];
  accent: string;
}) {
  const [q, setQ] = useState("");
  const [byPct, setByPct] = useState(false);
  const [open, toggle] = useFold(title, false);
  const filtered = items.filter((item) => !q || item.ticker.toUpperCase().includes(q.toUpperCase()));
  const sorted = [...filtered].sort((a, b) => {
    if (byPct) return (b.pct ?? 0) - (a.pct ?? 0) || a.ticker.localeCompare(b.ticker);
    return String(b.enteredAt ?? "").localeCompare(String(a.enteredAt ?? "")) || a.ticker.localeCompare(b.ticker);
  });
  return (
    <section className="rounded-3xl border border-black/5 bg-white p-5 shadow-sm md:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <button type="button" onClick={toggle} className="flex min-w-0 items-start gap-3 text-left" aria-expanded={open}>
          <span className={`mt-1.5 h-8 w-1 shrink-0 rounded-full ${accent}`} />
          <h2 className="text-xl font-semibold text-ink">{title}</h2>
          <span className="mt-1.5"><FoldChevron open={open} /></span>
        </button>
        <div className="flex items-center gap-2">
          {open ? (
            <button
              type="button"
              onClick={() => setByPct((v) => !v)}
              className={`rounded-full px-3 py-1 text-sm font-medium transition-colors ${byPct ? "bg-[#3d6f8f] text-white" : "bg-black/[0.04] text-[#3d6f8f] hover:bg-black/[0.08]"}`}
            >
              {byPct ? "按进度 ↓" : "按进度"}
            </button>
          ) : null}
          <span className="rounded-full bg-[#f4f8fb] px-3 py-1 text-sm font-semibold text-[#3d6f8f]">{filtered.length}</span>
        </div>
      </div>
      {open ? (
        <>
      <label className="mt-4 flex max-w-xs items-center gap-2 rounded-full border border-black/10 bg-[#fafafa] px-3 py-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="搜索代码"
          className="w-full bg-transparent text-sm outline-none placeholder:text-[#8b9198]"
        />
      </label>
      {sorted.length === 0 ? (
        <p className="mt-6 text-sm text-muted">暂无</p>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {sorted.map((item) => (
            <ZoneCard key={`${item.ticker}-${item.label}`} item={item} />
          ))}
        </div>
      )}
      </>
      ) : null}
    </section>
  );
}

function FrameGroup({ foldKey, label, items }: { foldKey: string; label: string; items: OpportunityItem[] }) {
  const [open, toggle] = useFold(foldKey, true);
  if (items.length === 0) return null;
  return (
    <div className="mt-4">
      <button type="button" onClick={toggle} className="mb-2 flex items-center gap-2" aria-expanded={open}>
        <span className="h-1.5 w-1.5 rounded-full bg-[#3d6f8f]" />
        <p className="text-xs font-semibold text-[#3d6f8f]">{label}</p>
        <span className="text-xs tabular-nums text-[#8b9198]">{items.length}</span>
        <FoldChevron open={open} />
      </button>
      {open ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {items.map((item) => (
            <MiniCard key={`${item.ticker}-${item.label}-${item.on}`} item={item} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function IslandBoard({
  bottomItems,
  topItems,
  showBottom,
  showTop,
}: {
  bottomItems: OpportunityItem[];
  topItems: OpportunityItem[];
  showBottom: boolean;
  showTop: boolean;
}) {
  const filterLive = (items: OpportunityItem[]) =>
    items.filter((item) => !/失效|击破/.test(`${item.label} ${item.notes.join(" ")}`));
  const bottomLive = showBottom ? filterLive(bottomItems) : [];
  const topLive = showTop ? filterLive(topItems) : [];
  const total = bottomLive.length + topLive.length;
  const bottomDaily = bottomLive.filter((item) => item.frame === "日K");
  const bottomWeekly = bottomLive.filter((item) => item.frame === "周K");
  const topDaily = topLive.filter((item) => item.frame === "日K");
  const topWeekly = topLive.filter((item) => item.frame === "周K");
  const [open, toggle] = useFold("岛形反转", false);

  return (
    <section className="rounded-2xl border border-black/5 bg-white p-4 shadow-sm md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <button type="button" onClick={toggle} className="flex min-w-0 items-start gap-2.5 text-left" aria-expanded={open}>
          <span className="mt-1 h-7 w-1 shrink-0 rounded-full bg-[#0d9488]" />
          <div>
            <span className="flex items-center gap-2">
              <h2 className="text-lg font-semibold text-ink">岛形反转</h2>
              <FoldChevron open={open} />
            </span>
            <p className="mt-0.5 text-xs text-[#5c7d90]">日K或周K出现跳空隔离岛屿（缺口 ≥ 0.2×ATR14），尚未收盘回补 B 缺口</p>
          </div>
        </button>
        <div className="flex items-center gap-2">
          {showBottom ? (
            <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#047857]">
              底 {bottomLive.length}
            </span>
          ) : null}
          {showTop ? (
            <span className="rounded-full bg-[#FEF2F2] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#DC2626]">
              顶 {topLive.length}
            </span>
          ) : null}
          <span className="rounded-full bg-[#f4f8fb] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#3d6f8f]">{total}</span>
        </div>
      </div>
      {open ? (
        total === 0 ? (
          <p className="mt-4 text-xs text-muted">目前没有有效的岛形反转</p>
        ) : (
          <div className="mt-4 space-y-5">
            {showBottom ? (
              <div>
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#0d9488]" />
                  <h3 className="text-sm font-semibold text-[#047857]">底部岛形反转</h3>
                  <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#047857]">
                    {bottomLive.length}
                  </span>
                </div>
                {bottomLive.length === 0 ? (
                  <p className="mt-2 text-xs text-muted">目前没有有效的底部岛形反转</p>
                ) : (
                  <>
                    <FrameGroup foldKey="岛形反转-底部-日K" label="日K" items={bottomDaily} />
                    <FrameGroup foldKey="岛形反转-底部-周K" label="周K" items={bottomWeekly} />
                  </>
                )}
              </div>
            ) : null}
            {showTop ? (
              <div className={showBottom ? "border-t border-black/5 pt-4" : ""}>
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#e11d48]" />
                  <h3 className="text-sm font-semibold text-[#be123c]">顶部岛形反转</h3>
                  <span className="rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#be123c]">
                    {topLive.length}
                  </span>
                </div>
                {topLive.length === 0 ? (
                  <p className="mt-2 text-xs text-muted">目前没有有效的顶部岛形反转</p>
                ) : (
                  <>
                    <FrameGroup foldKey="岛形反转-顶部-日K" label="日K" items={topDaily} />
                    <FrameGroup foldKey="岛形反转-顶部-周K" label="周K" items={topWeekly} />
                  </>
                )}
              </div>
            ) : null}
          </div>
        )
      ) : null}
    </section>
  );
}

function Board({
  title,
  note,
  items,
  empty,
  accent,
}: {
  title: string;
  note: string;
  items: OpportunityItem[];
  empty: string;
  accent: string;
}) {
  const live = items.filter((item) => !/失效|击破/.test(`${item.label} ${item.notes.join(" ")}`));
  const daily = live.filter((item) => item.frame === "日K");
  const weekly = live.filter((item) => item.frame === "周K");
  const [open, toggle] = useFold(title, false);
  return (
    <section className="rounded-2xl border border-black/5 bg-white p-4 shadow-sm md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <button type="button" onClick={toggle} className="flex min-w-0 items-start gap-2.5 text-left" aria-expanded={open}>
          <span className={`mt-1 h-7 w-1 shrink-0 rounded-full ${accent}`} />
          <div>
            <span className="flex items-center gap-2">
              <h2 className="text-lg font-semibold text-ink">{title}</h2>
              <FoldChevron open={open} />
            </span>
            <p className="mt-0.5 text-xs text-[#5c7d90]">{note}</p>
          </div>
        </button>
        <span className="rounded-full bg-[#f4f8fb] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#3d6f8f]">{live.length}</span>
      </div>
      {open ? (
        live.length === 0 ? (
          <p className="mt-4 text-xs text-muted">{empty}</p>
        ) : (
          <>
            <FrameGroup foldKey={`${title}-日K`} label="日K" items={daily} />
            <FrameGroup foldKey={`${title}-周K`} label="周K" items={weekly} />
          </>
        )
      ) : null}
    </section>
  );
}

const KLINE_BOTTOM_PATTERNS = [
  "底部岛形反转",
  "锤子线",
  "看涨抱线",
  "启明星",
  "倒锤子线",
  "看涨孕线",
] as const;

const STRUCTURE_BOTTOM_PATTERNS = ["W底", "头肩底", "杯柄形态"] as const;

const KLINE_TOP_PATTERNS = [
  "顶部岛形反转",
  "流星线",
  "上吊线",
  "看跌抱线",
  "黄昏之星",
  "看跌孕线",
] as const;

const STRUCTURE_TOP_PATTERNS = ["头肩顶", "M顶"] as const;

function matchesLabel(label: string, selected: string) {
  const parts = label
    .split(" · ")[0]
    .split(" + ")
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.some((part) => part.startsWith(selected) || part.startsWith(`疑似${selected}`));
}

function itemMatchesPattern(item: OpportunityItem, selected: string) {
  if (selected === "全部") return true;
  if (selected === "止跌/见底") return item.direction !== "见顶";
  if (selected === "见顶/滞涨") return item.direction === "见顶";
  if (selected === "形态共振") return Boolean(item.resonance);
  if (matchesLabel(item.label, selected)) return true;
  return Boolean(item.resonanceNames?.some((name) => matchesLabel(name, selected)));
}

function OpportunityPage() {
  const [board, setBoard] = useState<OpportunityBoard | null>(() => memoryBoard);
  const [failed, setFailed] = useState(false);
  const [folds, setFolds] = useState<Record<string, boolean>>({});
  const [foldsReady, setFoldsReady] = useState(false);
  const [query, setQuery] = useState(() => readSearchParam("q"));
  const [frame, setFrame] = useState<"全部" | "日K" | "周K">(() => {
    const raw = readSearchParam("frame");
    return raw === "日K" || raw === "周K" ? raw : "全部";
  });
  const [pattern, setPattern] = useState(() => readSearchParam("pattern") || "全部");
  const [patternPanelOpen, setPatternPanelOpen] = useState(false);

  useScrollRestore(Boolean(board && foldsReady));

  useEffect(() => {
    replaceUrlSearch({
      q: query.trim() || null,
      frame: frame !== "全部" ? frame : null,
      pattern: pattern !== "全部" ? pattern : null,
    });
  }, [query, frame, pattern]);

  useLayoutEffect(() => {
    const cached = readBoard();
    if (cached) setBoard(cached);
  }, []);

  useEffect(() => {
    let alive = true;
    loadFolds()
      .then((saved) => {
        if (!alive) return;
        setFolds((prev) => ({ ...saved, ...prev }));
        setFoldsReady(true);
      })
      .catch(() => {
        if (alive) setFoldsReady(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const toggleFold = (key: string, fallback: boolean) => {
    setFolds((prev) => {
      const current = Object.prototype.hasOwnProperty.call(prev, key) ? prev[key] : fallback;
      const next = !current;
      void saveFold({ data: { key, open: next } }).catch(() => undefined);
      return { ...prev, [key]: next };
    });
  };

  useEffect(() => {
    let alive = true;
    listOpportunities()
      .then((next) => {
        if (!alive) return;
        writeBoard(next);
        setBoard(next);
      })
      .catch(() => {
        if (alive && !memoryBoard) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const needle = query.trim().toUpperCase();
  const baseMatch = (item: OpportunityItem) =>
    !/失效|击破/.test(`${item.label} ${item.notes.join(" ")}`) &&
    (!needle || item.ticker.includes(needle)) &&
    (frame === "全部" || item.frame === frame);
  const match = (item: OpportunityItem) => baseMatch(item) && itemMatchesPattern(item, pattern);
  const strong = (board?.strong ?? []).filter(match);
  const watch = (board?.watch ?? []).filter(match);
  const bottomIsland = (board?.bottomIsland ?? []).filter(match);
  const structure = (board?.structure ?? []).filter(match);
  const topStrong = (board?.topStrong ?? []).filter(match);
  const topWatch = (board?.topWatch ?? []).filter(match);
  const topIsland = (board?.topIsland ?? []).filter(match);
  const topStructure = (board?.topStructure ?? []).filter(match);
  const bottomTotal = strong.length + watch.length + bottomIsland.length + structure.length;
  const topTotal = topStrong.length + topWatch.length + topIsland.length + topStructure.length;
  const matched = bottomTotal + topTotal;
  const allBaseItems = [
    ...(board?.strong ?? []),
    ...(board?.watch ?? []),
    ...(board?.bottomIsland ?? []),
    ...(board?.structure ?? []),
    ...(board?.topStrong ?? []),
    ...(board?.topWatch ?? []),
    ...(board?.topIsland ?? []),
    ...(board?.topStructure ?? []),
  ].filter(baseMatch);
  const countFor = (name: string) => allBaseItems.filter((item) => itemMatchesPattern(item, name)).length;
  const resonanceCount = countFor("形态共振");
  const bottomFilterCount = countFor("止跌/见底");
  const topFilterCount = countFor("见顶/滞涨");
  const topOnlySelected =
    pattern === "见顶/滞涨" ||
    (KLINE_TOP_PATTERNS as readonly string[]).includes(pattern) ||
    (STRUCTURE_TOP_PATTERNS as readonly string[]).includes(pattern);
  const bottomOnlySelected =
    pattern === "止跌/见底" ||
    (KLINE_BOTTOM_PATTERNS as readonly string[]).includes(pattern) ||
    (STRUCTURE_BOTTOM_PATTERNS as readonly string[]).includes(pattern);

  return (
    <FoldCtx.Provider value={{ folds, ready: foldsReady, toggle: toggleFold }}>
    <RequireAccess>
      <main className="min-h-screen bg-[#f4f3ef]">
        <div className="mx-auto max-w-[1380px] px-4 py-8 sm:px-5 md:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-latin text-4xl font-medium tracking-[0.04em] text-ink">Opportunity</h1>
            <p className="mt-2 text-sm text-[#5c7d90]">止跌见底与见顶滞涨信号只作技术观察，不构成交易意见。</p>
          </div>
          {board && foldsReady ? (
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <span className="text-[#1f7a3a]">止跌 <strong className="tabular-nums">{bottomTotal}</strong></span>
              <span className="text-[#c41e16]">见顶预警 <strong className="tabular-nums">{topTotal}</strong></span>
            </div>
          ) : null}
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <label className="flex max-w-sm flex-1 items-center gap-2 rounded-full border border-black/10 bg-white px-4 py-2.5 shadow-sm">
            <svg viewBox="0 0 24 24" className="h-4 w-4 text-[#5c7d90]" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="M16 16l5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search ticker"
              className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-[#8b9198]"
            />
          </label>
          <div className="flex rounded-full border border-black/10 bg-white p-1 text-sm shadow-sm">
            {(["全部", "日K", "周K"] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setFrame(option)}
                className={`rounded-full px-4 py-1.5 font-medium transition-colors ${frame === option ? "bg-[#3d6f8f] text-white" : "text-[#5c7d90] hover:text-ink"}`}
              >
                {option}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setPatternPanelOpen((v) => !v)}
            aria-expanded={patternPanelOpen}
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium shadow-sm transition-colors ${
              pattern !== "全部"
                ? topOnlySelected
                  ? "border-[#c41e16] bg-[#c41e16] text-white"
                  : "border-[#1f7a3a] bg-[#1f7a3a] text-white"
                : patternPanelOpen
                  ? "border-[#3d6f8f]/30 bg-[#f4f8fb] text-[#3d6f8f]"
                  : "border-black/10 bg-white text-[#5c7d90] hover:text-ink"
            }`}
          >
            <span>{pattern === "全部" ? "形态筛选" : `形态：${pattern}`}</span>
            <svg
              viewBox="0 0 24 24"
              className={`h-3.5 w-3.5 shrink-0 transition-transform ${patternPanelOpen ? "rotate-180" : ""}`}
              aria-hidden="true"
            >
              <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {pattern !== "全部" ? (
            <button
              type="button"
              onClick={() => setPattern("全部")}
              className="rounded-full border border-black/10 bg-white px-3 py-2 text-xs font-medium text-[#5c7d90] transition-colors hover:text-ink"
            >
              清除筛选
            </button>
          ) : null}
        </div>
        {patternPanelOpen ? (
          <div className="mt-3 rounded-2xl border border-black/8 bg-white p-4 shadow-sm">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 w-16 shrink-0 text-xs font-semibold text-[#8b9198]">快捷</span>
                <button
                  type="button"
                  onClick={() => setPattern("全部")}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    pattern === "全部"
                      ? "bg-[#3d6f8f] text-white"
                      : "bg-[#f4f8fb] text-[#3d6f8f] hover:bg-[#e6f0f6]"
                  }`}
                >
                  全部形态 <span className="ml-0.5 opacity-80 tabular-nums">{allBaseItems.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPattern("止跌/见底")}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    pattern === "止跌/见底"
                      ? "bg-[#1f7a3a] text-white"
                      : bottomFilterCount > 0
                        ? "bg-[#e8f6ec] text-[#1f7a3a] hover:bg-[#d7efde]"
                        : "bg-black/[0.03] text-[#94a3b8] hover:text-[#5c7d90]"
                  }`}
                >
                  仅看止跌/见底 <span className="ml-0.5 opacity-80 tabular-nums">{bottomFilterCount}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPattern("见顶/滞涨")}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    pattern === "见顶/滞涨"
                      ? "bg-[#c41e16] text-white"
                      : topFilterCount > 0
                        ? "bg-[#fef2f2] text-[#c41e16] hover:bg-[#fee2e2]"
                        : "bg-black/[0.03] text-[#94a3b8] hover:text-[#5c7d90]"
                  }`}
                >
                  仅看见顶/滞涨 <span className="ml-0.5 opacity-80 tabular-nums">{topFilterCount}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPattern("形态共振")}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    pattern === "形态共振"
                      ? "bg-[#4338CA] text-white"
                      : resonanceCount > 0
                        ? "bg-[#EEF2FF] text-[#4338CA] hover:bg-[#E0E7FF]"
                        : "bg-black/[0.03] text-[#94a3b8] hover:text-[#5c7d90]"
                  }`}
                >
                  形态共振 <span className="ml-0.5 opacity-80 tabular-nums">{resonanceCount}</span>
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 w-16 shrink-0 text-xs font-semibold text-[#1f7a3a]">止跌 K 线</span>
                {KLINE_BOTTOM_PATTERNS.map((name) => {
                  const count = countFor(name);
                  const active = pattern === name;
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setPattern(name)}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? "bg-[#1f7a3a] text-white"
                          : count > 0
                            ? "bg-[#f4f8fb] text-ink hover:bg-[#e6f0f6]"
                            : "bg-black/[0.03] text-[#94a3b8] hover:text-[#5c7d90]"
                      }`}
                    >
                      {name} <span className="ml-0.5 opacity-75 tabular-nums">{count}</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 w-16 shrink-0 text-xs font-semibold text-[#1f7a3a]">见底结构</span>
                {STRUCTURE_BOTTOM_PATTERNS.map((name) => {
                  const count = countFor(name);
                  const active = pattern === name;
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setPattern(name)}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? "bg-[#1f7a3a] text-white"
                          : count > 0
                            ? "bg-[#f4f8fb] text-ink hover:bg-[#e6f0f6]"
                            : "bg-black/[0.03] text-[#94a3b8] hover:text-[#5c7d90]"
                      }`}
                    >
                      {name} <span className="ml-0.5 opacity-75 tabular-nums">{count}</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 border-t border-black/5 pt-2.5">
                <span className="mr-1 w-16 shrink-0 text-xs font-semibold text-[#c41e16]">见顶 K 线</span>
                {KLINE_TOP_PATTERNS.map((name) => {
                  const count = countFor(name);
                  const active = pattern === name;
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setPattern(name)}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? "bg-[#c41e16] text-white"
                          : count > 0
                            ? "bg-[#fef2f2] text-[#991b1b] hover:bg-[#fee2e2]"
                            : "bg-black/[0.03] text-[#94a3b8] hover:text-[#5c7d90]"
                      }`}
                    >
                      {name} <span className="ml-0.5 opacity-75 tabular-nums">{count}</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 w-16 shrink-0 text-xs font-semibold text-[#c41e16]">见顶结构</span>
                {STRUCTURE_TOP_PATTERNS.map((name) => {
                  const count = countFor(name);
                  const active = pattern === name;
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setPattern(name)}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? "bg-[#c41e16] text-white"
                          : count > 0
                            ? "bg-[#fef2f2] text-[#991b1b] hover:bg-[#fee2e2]"
                            : "bg-black/[0.03] text-[#94a3b8] hover:text-[#5c7d90]"
                      }`}
                    >
                      {name} <span className="ml-0.5 opacity-75 tabular-nums">{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : null}
        {failed ? <p className="mt-8 text-sm text-bad">暂时读不到机会列表</p> : null}
        {!board && !failed ? <p className="mt-8 text-sm text-muted">正在汇总…</p> : null}
        {board && foldsReady ? (
          <div className="mt-8 flex flex-col gap-6">
            {needle && matched === 0 ? <p className="text-sm text-muted">无观察结果，敬请期待</p> : null}
            {!topOnlySelected ? (
              <>
                <Board
                  title="强烈止跌"
                  note="日K或周K出现止跌 K 线形态（不含岛形反转），评分 85 分及以上"
                  items={strong}
                  empty="目前没有 85 分以上的止跌形态"
                  accent="bg-[#1f7a3a]"
                />
                <Board
                  title="可观察止跌"
                  note="日K或周K出现止跌 K 线形态（不含岛形反转），评分 60 分及以上、低于 85 分"
                  items={watch}
                  empty="目前没有这个区间的止跌形态"
                  accent="bg-[#3d6f8f]"
                />
              </>
            ) : null}
            <IslandBoard
              bottomItems={bottomIsland}
              topItems={topIsland}
              showBottom={!topOnlySelected}
              showTop={!bottomOnlySelected}
            />
            {!topOnlySelected ? (
              <Board
                title="结构见底"
                note="近 250 根日K或周K出现 W底、杯柄形态或头肩底"
                items={structure}
                empty="目前没有识别到结构见底"
                accent="bg-[#8a6a3d]"
              />
            ) : null}
            {!bottomOnlySelected ? (
              <>
                <Board
                  title="强烈见顶 / 滞涨预警"
                  note="日K或周K出现见顶/滞涨 K 线形态（不含岛形反转），评分 85 分及以上"
                  items={topStrong}
                  empty="目前没有 85 分以上的见顶/滞涨形态"
                  accent="bg-[#c41e16]"
                />
                <Board
                  title="可观察见顶 / 滞涨"
                  note="日K或周K出现见顶/滞涨 K 线形态（不含岛形反转），评分 60 分及以上、低于 85 分"
                  items={topWatch}
                  empty="目前没有这个区间的见顶/滞涨形态"
                  accent="bg-[#d97706]"
                />
                <Board
                  title="结构见顶预警"
                  note="近 250 根日K或周K出现头肩顶或 M顶"
                  items={topStructure}
                  empty="目前没有识别到结构见顶"
                  accent="bg-[#9f1239]"
                />
              </>
            ) : null}
          </div>
        ) : null}
        </div>
        {board && foldsReady ? (
          <div className="mt-8 space-y-8">
            <ZoneBoard title="强压力区中的票" items={board.strongPressure} accent="bg-[#c41e16]" />
            <ZoneBoard title="强支撑区中的票" items={board.strongSupport} accent="bg-[#1d7a45]" />
            <ZoneBoard title="股票异动" items={board.anomalies} accent="bg-[#d97706]" />
          </div>
        ) : null}
      </main>
    </RequireAccess>
    </FoldCtx.Provider>
  );
}