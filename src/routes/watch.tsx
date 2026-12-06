import { useEffect, useMemo, useState, type FormEvent } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { listWatch, removeWatch, type WatchItem } from "@/lib/access";
import { readSearchParam, replaceUrlSearch, saveScrollPositionForKey, useScrollRestore } from "@/lib/scroll-restoration";
import { RequireAccess } from "@/components/require-access";
import { TickerLogo } from "@/components/ticker-logo";
import { refreshWatch } from "@/components/watch-mark";

export const Route = createFileRoute("/watch")({ component: WatchPage });

type SortKey = "recent" | "change" | "ticker";

let cachedWatch: WatchItem[] | null = null;

function money(raw: string) {
  const value = Number(raw);
  if (!Number.isFinite(value)) return "—";
  return `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function moveOf(item: WatchItem) {
  const close = Number(item.close);
  const open = Number(item.open);
  if (!Number.isFinite(close) || !Number.isFinite(open) || open <= 0) {
    return { up: null as boolean | null, pctValue: 0, pct: "", mark: "" };
  }
  const delta = close - open;
  const pctValue = (delta / open) * 100;
  const up = close === open ? null : close > open;
  return {
    up,
    pctValue,
    pct: `${pctValue > 0 ? "+" : ""}${pctValue.toFixed(2)}%`,
    mark: close === open ? "—" : close > open ? "▲" : "▼",
  };
}

function WatchRemoveButton({ ticker, onGone }: { ticker: string; onGone: () => void }) {
  const [removing, setRemoving] = useState(false);
  return (
    <button
      type="button"
      title={`移出 ${ticker}`}
      aria-label={`移出 ${ticker}`}
      disabled={removing}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (removing) return;
        setRemoving(true);
        void removeWatch({ data: { ticker } }).then(() => onGone());
      }}
      className="grid size-7 shrink-0 place-items-center rounded-full border border-transparent text-[#D97757] transition-all hover:border-[#E8DCD4] hover:bg-[#FDF5F1] active:scale-95 disabled:opacity-40"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-3.5">
        <path
          d="M12 20.4 4.4 13.1a4.8 4.8 0 0 1 6.8-6.8L12 7.1l.8-.8a4.8 4.8 0 0 1 6.8 6.8L12 20.4z"
          fill={removing ? "none" : "currentColor"}
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

function WatchPage() {
  const router = useRouter();
  const [rows, setRows] = useState<WatchItem[] | null>(() => cachedWatch);
  const [query, setQuery] = useState(() => readSearchParam("q"));
  const [sortBy, setSortBy] = useState<SortKey>(() => {
    const raw = readSearchParam("sort");
    return raw === "change" || raw === "ticker" ? raw : "recent";
  });

  useScrollRestore(rows !== null);

  useEffect(() => {
    replaceUrlSearch({
      q: query.trim() || null,
      sort: sortBy !== "recent" ? sortBy : null,
    });
  }, [query, sortBy]);

  function load() {
    return listWatch()
      .then((next) => {
        cachedWatch = next;
        setRows(next);
        refreshWatch();
      })
      .catch(() => setRows([]));
  }

  useEffect(() => {
    void load();
  }, []);

  const stats = useMemo(() => {
    const list = rows ?? [];
    let upCount = 0;
    let downCount = 0;
    for (const item of list) {
      const m = moveOf(item);
      if (m.up === true) upCount += 1;
      else if (m.up === false) downCount += 1;
    }
    return { total: list.length, upCount, downCount };
  }, [rows]);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = (rows ?? []).filter((item) => {
      if (!needle) return true;
      return item.ticker.toLowerCase().includes(needle) || item.name.toLowerCase().includes(needle);
    });
    if (sortBy === "change") {
      return [...list].sort((a, b) => moveOf(b).pctValue - moveOf(a).pctValue);
    }
    if (sortBy === "ticker") {
      return [...list].sort((a, b) => a.ticker.localeCompare(b.ticker));
    }
    return list;
  }, [rows, query, sortBy]);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
  }

  return (
    <RequireAccess>
      <div className="min-h-[calc(100vh-8rem)] bg-[#FAF9F5]">
        <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8 md:py-14">
          {/* Editorial Header */}
          <header className="border-b border-[#E6E1D6] pb-7">
            <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div>
                <h1 className="font-display text-4xl font-medium tracking-tight text-[#141413] sm:text-5xl">
                  我的自选
                </h1>
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#6B665C]">
                  <span>{rows ? `共 ${stats.total} 只标的` : "读取中…"}</span>
                  {rows && stats.total > 0 ? (
                    <>
                      <span className="text-[#D4CEC2]">·</span>
                      <span className="tabular-nums text-[#2D6A4F]">{stats.upCount} 上涨</span>
                      <span className="text-[#D4CEC2]">·</span>
                      <span className="tabular-nums text-[#B83B2E]">{stats.downCount} 下跌</span>
                    </>
                  ) : null}
                </div>
              </div>

              {/* Controls: Search + Sort */}
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <form onSubmit={onSubmit} className="relative w-full sm:w-60" autoComplete="off">
                  <label className="block">
                    <span className="sr-only">查找自选代码或名称</span>
                    <svg
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#8A8377]"
                    >
                      <circle cx="10.5" cy="10.5" r="6.25" fill="none" stroke="currentColor" strokeWidth="2" />
                      <path d="M15.2 15.2 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                    <input
                      value={query}
                      placeholder="筛选代码或名称…"
                      autoComplete="off"
                      autoCorrect="off"
                      spellCheck={false}
                      onChange={(event) => setQuery(event.target.value)}
                      className="h-10 w-full rounded-xl border border-[#DFD9CC] bg-white pr-8 pl-9 text-sm text-[#141413] outline-none transition-all placeholder:text-[#9A9386] focus:border-[#D97757] focus:ring-2 focus:ring-[#D97757]/15"
                    />
                  </label>
                  {query ? (
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      aria-label="清空筛选"
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1 text-xs text-[#8A8377] hover:text-[#141413]"
                    >
                      ✕
                    </button>
                  ) : null}
                </form>

                <div
                  className="inline-flex items-center rounded-xl border border-[#E6E1D6] bg-[#F2EFE8] p-1 text-xs font-medium"
                  role="tablist"
                  aria-label="排序方式"
                >
                  {(
                    [
                      { key: "recent", label: "最新" },
                      { key: "change", label: "涨幅" },
                      { key: "ticker", label: "代码" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={sortBy === tab.key}
                      onClick={() => setSortBy(tab.key)}
                      className={`rounded-lg px-3 py-1.5 transition-all ${
                        sortBy === tab.key
                          ? "bg-white text-[#141413] shadow-[0_1px_2px_rgba(20,20,19,0.06)]"
                          : "text-[#6B665C] hover:text-[#141413]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </header>

          {/* Loading Skeleton */}
          {rows === null ? (
            <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {[0, 1, 2, 3, 4].map((idx) => (
                <div
                  key={idx}
                  className="h-[124px] animate-pulse rounded-2xl border border-[#E8E3D9] bg-white/80 p-3.5"
                />
              ))}
            </div>
          ) : null}

          {/* Empty State */}
          {rows && shown.length === 0 ? (
            <div className="mt-10 rounded-2xl border border-[#E6E1D6] bg-white px-6 py-14 text-center">
              <p className="font-display text-2xl text-[#141413]">
                {query.trim() ? "没有匹配的自选标的" : "还没有加入自选的股票"}
              </p>
              <p className="mt-2 text-sm text-[#6B665C]">
                {query.trim()
                  ? `未找到包含「${query.trim()}」的标的，可以清空筛选条件再看看。`
                  : "在首页搜索股票后，点击代码旁的红心即可加入个人观察列表。"}
              </p>
              {query.trim() ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="mt-5 inline-flex h-10 items-center rounded-xl bg-[#141413] px-5 text-sm font-medium text-[#FAF9F5] transition-opacity hover:opacity-90"
                >
                  清空筛选
                </button>
              ) : (
                <a
                  href="/"
                  className="mt-5 inline-flex h-10 items-center rounded-xl bg-[#141413] px-5 text-sm font-medium text-[#FAF9F5] transition-opacity hover:opacity-90"
                >
                  前往首页搜索 →
                </a>
              )}
            </div>
          ) : null}

          {/* Watchlist Grid */}
          {shown.length > 0 ? (
            <ul className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {shown.map((item) => {
                const move = moveOf(item);
                const priceColor =
                  move.up === null ? "text-[#141413]" : move.up ? "text-[#2D6A4F]" : "text-[#B83B2E]";
                const badgeStyle =
                  move.up === null
                    ? "bg-[#F2EFE8] text-[#6B665C]"
                    : move.up
                      ? "bg-[#EAF4EE] text-[#2D6A4F]"
                      : "bg-[#FBECEB] text-[#B83B2E]";

                return (
                  <li key={item.ticker}>
                    <a
                      href={`/?q=${encodeURIComponent(item.ticker)}&from=watch`}
                      onClick={(event) => {
                        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
                        event.preventDefault();
                        saveScrollPositionForKey();
                        sessionStorage.setItem("mt-open-ticker", item.ticker);
                        router.history.push(`/?q=${encodeURIComponent(item.ticker)}&from=watch`);
                      }}
                      className="group flex h-full flex-col justify-between rounded-2xl border border-[#E6E1D6] bg-white px-4 py-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D97757]/55 hover:shadow-[0_10px_24px_rgba(20,20,19,0.06)]"
                    >
                      {/* Top: Identity + Remove */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <TickerLogo ticker={item.ticker} />
                          <div className="min-w-0">
                            <p className="truncate text-[15px] font-semibold leading-tight tracking-tight text-[#141413]">
                              {item.ticker}
                            </p>
                            {item.name && item.name !== item.ticker ? (
                              <p className="mt-0.5 truncate text-[11px] leading-tight text-[#8A8377]">{item.name}</p>
                            ) : null}
                          </div>
                        </div>
                        <WatchRemoveButton ticker={item.ticker} onGone={() => void load()} />
                      </div>

                      {/* Middle: Price + Change Pill */}
                      <div className="mt-4 flex items-center justify-between gap-2">
                        <p className={`text-xl font-semibold tabular-nums tracking-tight leading-none ${priceColor}`}>
                          {money(item.close)}
                        </p>
                        {move.pct ? (
                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-bold tabular-nums ${badgeStyle}`}
                          >
                            <span className="text-[10px]">{move.mark}</span>
                            {move.pct}
                          </span>
                        ) : null}
                      </div>

                      {/* Bottom: Open Quote & Action */}
                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#EFECE4] pt-2.5 text-[11px]">
                        <span className="truncate tabular-nums text-[#8A8377]">
                          开盘 <span className="font-medium text-[#544F46]">{money(item.open)}</span>
                        </span>
                        <span className="shrink-0 font-medium text-[#9A9386] transition-all group-hover:translate-x-0.5 group-hover:text-[#C6613F]">
                          →
                        </span>
                      </div>
                    </a>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </main>
      </div>
    </RequireAccess>
  );
}
