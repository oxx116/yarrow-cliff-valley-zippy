import { createContext, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { RequireAccess } from "@/components/require-access";
import { TickerLogo } from "@/components/ticker-logo";
import { listOpportunities, loadFolds, saveFold, type OpportunityBoard, type OpportunityItem } from "@/lib/opportunity";
import { parseBrief } from "@/lib/brief";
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
  if (memoryBoard) return memoryBoard;
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(BOARD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OpportunityBoard;
    if (!parsed || !Array.isArray(parsed.strong)) return null;
    memoryBoard = parsed;
    return parsed;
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
  const hot = item.score > 80;
  return (
    <StockLink
      ticker={item.ticker}
      className={`group flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3.5 transition-all hover:-translate-y-0.5 hover:shadow-md ${hot ? "border-[#b7e0c2] bg-[#e8f6ec]" : "border-black/5 bg-white hover:border-black/10"}`}
    >
      <span className="flex min-w-0 flex-col">
        <span className="flex items-center gap-2">
          <TickerLogo ticker={item.ticker} />
          <span className="truncate text-base font-bold text-ink">{item.ticker}</span>
          {item.score > 0 ? (
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${hot ? "bg-[#1f7a3a] text-white" : "bg-[#eef3f6] text-[#3d6f8f]"}`}>
              {item.score}
            </span>
          ) : null}
        </span>
        <span className="mt-2 text-sm font-semibold text-ink">{money(item.close)}</span>
        <span className="mt-1 line-clamp-2 text-xs leading-5 text-[#5c6770]">
          {item.frame} · {item.label}
        </span>
        {item.on ? <span className="mt-1 text-[11px] text-[#8b9198]">ET {item.on}</span> : null}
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


function ZonePosition({ brief, close, open }: { brief?: string; close: string; open?: string }) {
  if (!brief) return null;
  const price = Number(close);
  const openPrice = Number(open);
  const parsed = parseBrief(brief);
  const zones = [
    ...parsed.support.map((z) => ({ low: Number(z.low), high: Number(z.high), kind: "支撑" as const })),
    ...parsed.resistance.map((z) => ({ low: Number(z.low), high: Number(z.high), kind: "压力" as const })),
  ].filter((z) => Number.isFinite(z.low) && Number.isFinite(z.high) && z.high >= z.low);
  if (zones.length === 0) return null;
  let target = zones.find((z) => Number.isFinite(price) && price >= z.low && price <= z.high);
  if (!target) target = zones[0];
  const span = target.high - target.low || 1;
  const raw = Number.isFinite(price) ? ((price - target.low) / span) * 100 : 50;
  const pct = Math.max(4, Math.min(96, raw));
  const barColor = target.kind === "支撑" ? "#1d7a45" : "#c41e16";
  const up = Number.isFinite(price) && Number.isFinite(openPrice) ? price > openPrice : null;
  const priceColor = up === null ? "text-ink" : up ? "text-[#00a650]" : "text-[#c41e16]";
  const pctLabel = Number.isFinite(price) ? `${Math.round(raw)}%` : "—";
  return (
    <span className="mt-2 block w-full">
      <span className="relative block pt-4">
        {Number.isFinite(price) ? (
          <span className={`absolute -top-0.5 -translate-x-1/2 text-[9px] font-semibold ${priceColor}`} style={{ left: `${pct}%` }}>
            {pctLabel}
            <span className="block text-center text-[8px] leading-none">▼</span>
          </span>
        ) : null}
        <span className="relative block h-1.5 w-full rounded-full bg-black/10">
          <span className="absolute top-0 bottom-0 left-0 rounded-full" style={{ width: `${Math.max(0, Math.min(100, raw))}%`, background: barColor }} />
        </span>
      </span>
      <span className="mt-1 flex justify-between text-[10px] text-[#8b9198]">
        <span>{target.low}</span>
        <span>{target.high}</span>
      </span>
    </span>
  );
}

function ZoneCard({ item }: { item: OpportunityItem }) {
  const close = Number(item.close);
  const open = Number(item.open);
  const up = Number.isFinite(close) && Number.isFinite(open) ? close > open : null;
  const priceColor = up === null ? "text-ink" : up ? "text-[#00a650]" : "text-[#c41e16]";
  return (
    <StockLink
      ticker={item.ticker}
      className="flex flex-col rounded-xl border border-black/5 bg-white px-2.5 py-2 transition-all hover:-translate-y-0.5 hover:shadow-md"
    >
      <span className="flex items-center justify-between gap-1.5">
        <span className="flex items-center gap-1.5 min-w-0">
          <TickerLogo ticker={item.ticker} />
          <span className="truncate text-sm font-bold text-ink">{item.ticker}</span>
        </span>
        <span className={`shrink-0 text-base font-bold tabular-nums ${priceColor}`}>{money(item.close)}</span>
      </span>
      <span className="mt-1 text-sm font-medium text-[#3d6f8f]">{item.label}</span>
      {item.on ? <span className="mt-0.5 text-[10px] text-[#8b9198]">{item.on}</span> : null}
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
    <div className="mt-6">
      <button type="button" onClick={toggle} className="mb-3 flex items-center gap-2" aria-expanded={open}>
        <span className="h-1.5 w-1.5 rounded-full bg-[#3d6f8f]" />
        <p className="text-sm font-semibold text-[#3d6f8f]">{label}</p>
        <span className="text-xs text-[#8b9198]">{items.length}</span>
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
    <section className="rounded-3xl border border-black/5 bg-white p-5 shadow-sm md:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <button type="button" onClick={toggle} className="flex min-w-0 items-start gap-3 text-left" aria-expanded={open}>
          <span className={`mt-1.5 h-8 w-1 shrink-0 rounded-full ${accent}`} />
          <div>
            <span className="flex items-center gap-2">
              <h2 className="text-xl font-semibold text-ink">{title}</h2>
              <FoldChevron open={open} />
            </span>
            <p className="mt-1 text-sm text-[#5c7d90]">{note}</p>
          </div>
        </button>
        <span className="rounded-full bg-[#f4f8fb] px-3 py-1 text-sm font-semibold text-[#3d6f8f]">{live.length}</span>
      </div>
      {open ? (
        live.length === 0 ? (
          <p className="mt-6 text-sm text-muted">{empty}</p>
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
  const match = (item: OpportunityItem) =>
    !/失效|击破/.test(`${item.label} ${item.notes.join(" ")}`) &&
    (!needle || item.ticker.includes(needle)) &&
    (frame === "全部" || item.frame === frame) &&
    (pattern === "全部" || item.label.startsWith(pattern));
  const strong = board?.strong.filter(match) ?? [];
  const watch = board?.watch.filter(match) ?? [];
  const structure = board?.structure.filter(match) ?? [];
  const matched = strong.length + watch.length + structure.length;
  const patterns = Array.from(
    new Set(
      [...(board?.strong ?? []), ...(board?.watch ?? []), ...(board?.structure ?? [])].map((item) =>
        item.label.split(" · ")[0],
      ),
    ),
  ).sort();

  return (
    <FoldCtx.Provider value={{ folds, ready: foldsReady, toggle: toggleFold }}>
    <RequireAccess>
      <main className="min-h-screen bg-[#f4f3ef]">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-5 md:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-latin text-4xl font-medium tracking-[0.04em] text-ink">Opportunity</h1>
            <p className="mt-2 text-sm text-[#5c7d90]">止跌形态和结构见底只作观察，不构成交易意见。</p>
          </div>
          {board && foldsReady ? (
            <div className="flex gap-4 text-sm">
              <span className="text-[#5c7d90]">强烈 <strong className="text-ink">{strong.length}</strong></span>
              <span className="text-[#5c7d90]">观察 <strong className="text-ink">{watch.length}</strong></span>
              <span className="text-[#5c7d90]">结构 <strong className="text-ink">{structure.length}</strong></span>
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
          {patterns.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setPattern("全部")}
                className={`rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${pattern === "全部" ? "bg-[#1f7a3a] text-white" : "bg-white text-[#5c7d90] hover:text-ink"}`}
              >
                全部形态
              </button>
              {patterns.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => setPattern(name)}
                  className={`rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${pattern === name ? "bg-[#1f7a3a] text-white" : "bg-white text-[#5c7d90] hover:text-ink"}`}
                >
                  {name}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        {failed ? <p className="mt-8 text-sm text-bad">暂时读不到机会列表</p> : null}
        {!board && !failed ? <p className="mt-8 text-sm text-muted">正在汇总…</p> : null}
        {board && foldsReady ? (
          <div className="mt-8 flex flex-col gap-6">
            {needle && matched === 0 ? <p className="text-sm text-muted">无观察结果，敬请期待</p> : null}
            <Board
              title="强烈止跌"
              note="日K或周K出现止跌形态，评分 85 分及以上"
              items={strong}
              empty="目前没有 85 分以上的止跌形态"
              accent="bg-[#1f7a3a]"
            />
            <Board
              title="可观察止跌"
              note="日K或周K出现止跌形态，评分 60 分及以上、低于 85 分"
              items={watch}
              empty="目前没有这个区间的止跌形态"
              accent="bg-[#3d6f8f]"
            />
            <Board
              title="结构见底"
              note="近 250 根日K或周K出现 W底、杯柄形态或头肩底"
              items={structure}
              empty="目前没有识别到结构见底"
              accent="bg-[#8a6a3d]"
            />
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