import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TickerLogo } from "@/components/ticker-logo";
import {
  getShortInterestLeaderboard,
  type ShortLeaderboardItem,
  type ShortLeaderboardPayload,
} from "@/lib/short-interest";

const ROW_HEIGHT = 44;
const ROW_GAP = 6;
const ROW_STRIDE = ROW_HEIGHT + ROW_GAP;

function fmtShares(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v) || v <= 0) return "—";
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2)}B`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return String(Math.round(v));
}

function rankBadgeClass(rank: number): string {
  if (rank === 1) return "bg-[#DC2626] text-white";
  if (rank === 2) return "bg-[#EA580C] text-white";
  if (rank === 3) return "bg-[#D97706] text-white";
  return "bg-[#F2EFE8] text-[#6B665C]";
}

function floatPctTone(pct: number): string {
  if (pct >= 15) return "text-[#DC2626]";
  if (pct >= 7) return "text-[#C6613F]";
  if (pct >= 3) return "text-[#B45309]";
  return "text-[#141413]";
}

function ShortLeaderboardModal({
  payload,
  refreshing,
  onRefresh,
  onSelect,
  onClose,
}: {
  payload: ShortLeaderboardPayload;
  refreshing: boolean;
  onRefresh: () => void;
  onSelect: (ticker: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const items = payload.items;
  const maxPct = items[0]?.shortPctFloat || 1;

  const filtered = useMemo(() => {
    const q = query.trim().toUpperCase();
    if (!q) return items;
    return items.filter((item) => {
      const hay = `${item.ticker} ${item.name} #${item.rank}`.toUpperCase();
      return hay.includes(q);
    });
  }, [items, query]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[84vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#E6E1D6] bg-white shadow-[0_24px_64px_rgba(20,20,19,0.22)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F2EFE8] bg-[#FAF9F5] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="h-4 w-1 rounded-full bg-[#DC2626]" />
            <h3 className="text-base font-bold tracking-tight text-[#141413]">
              做空排行榜 · TOP {items.length}
            </h3>
            {payload.asOfDate ? (
              <span className="rounded-full border border-[#E6E1D6] bg-white px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#6B665C]">
                截至 {payload.asOfDate}
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={refreshing}
              onClick={onRefresh}
              className="rounded-lg border border-[#E6E1D6] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#6B665C] transition-colors hover:border-[#C6613F]/50 hover:text-[#C6613F] disabled:opacity-50"
            >
              {refreshing ? "刷新中…" : "刷新数据"}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭"
              className="grid size-7 place-items-center rounded-lg border border-[#E6E1D6] bg-white text-[#6B665C] transition-colors hover:text-[#141413]"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Sticky Search Bar */}
        <div className="border-b border-[#F2EFE8] bg-white px-5 py-3">
          <div className="flex items-center gap-3">
            <div className="relative flex-1">
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#8A8377]"
              >
                <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" />
                <path d="M16 16l5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="查找股票代码或名称，如 HIMS、RKLB、META…"
                autoComplete="off"
                spellCheck={false}
                className="h-9 w-full rounded-xl border border-[#E6E1D6] bg-[#FAF9F5] pr-8 pl-9 text-xs font-medium text-[#141413] outline-none transition-colors placeholder:text-[#8A8377] focus:border-[#C6613F] focus:bg-white"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="清空查找"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-[#8A8377] hover:text-[#141413]"
                >
                  ✕
                </button>
              ) : null}
            </div>
            <span className="shrink-0 text-[11px] font-medium tabular-nums text-[#8A8377]">
              {query.trim() ? `匹配 ${filtered.length} / ${items.length}` : `共 ${items.length} 只`}
            </span>
          </div>
        </div>

        {/* Column Headers */}
        <div className="grid grid-cols-[2.2rem_minmax(0,1.4fr)_minmax(5.5rem,0.9fr)_minmax(4.5rem,0.65fr)_minmax(5.5rem,0.8fr)] items-center gap-2 border-b border-[#F2EFE8] bg-[#FAF9F5]/70 px-5 py-2 text-[10.5px] font-semibold text-[#8A8377]">
          <span className="text-center">排名</span>
          <span>标的</span>
          <span className="text-right">空头占流通股</span>
          <span className="text-right">占总股本</span>
          <span className="text-right">做空股数 / 回补</span>
        </div>

        {/* Scrollable Full Top-40 List */}
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#8A8377]">
              前 {items.length} 名中未找到匹配「{query.trim()}」的标的
            </div>
          ) : (
            <div className="space-y-1">
              {filtered.map((item) => {
                const barWidth = Math.max(4, Math.min(100, (item.shortPctFloat / maxPct) * 100));
                return (
                  <button
                    key={item.ticker}
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelect(item.ticker);
                    }}
                    className="group relative grid w-full grid-cols-[2.2rem_minmax(0,1.4fr)_minmax(5.5rem,0.9fr)_minmax(4.5rem,0.65fr)_minmax(5.5rem,0.8fr)] items-center gap-2 overflow-hidden rounded-xl border border-transparent px-2 py-2 text-left transition-colors hover:border-[#E6E1D6] hover:bg-[#FAF9F5]"
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-0 bg-[#DC2626]/[0.04] transition-all group-hover:bg-[#DC2626]/[0.07]"
                      style={{ width: `${barWidth}%` }}
                    />
                    <span className="relative flex justify-center">
                      <span
                        className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded-md px-1 text-[10.5px] font-extrabold tabular-nums ${rankBadgeClass(item.rank)}`}
                      >
                        {item.rank}
                      </span>
                    </span>
                    <span className="relative flex min-w-0 items-center gap-2">
                      <TickerLogo ticker={item.ticker} size="compact" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-extrabold tracking-tight text-[#141413] group-hover:text-[#C6613F]">
                          {item.ticker}
                        </span>
                        <span className="block truncate text-[10.5px] text-[#8A8377]">
                          {item.name}
                        </span>
                      </span>
                    </span>
                    <span className={`relative text-right text-sm font-extrabold tabular-nums ${floatPctTone(item.shortPctFloat)}`}>
                      {item.shortPctFloat.toFixed(2)}%
                    </span>
                    <span className="relative text-right text-xs font-semibold tabular-nums text-[#2563EB]">
                      {item.shortPctOut != null ? `${item.shortPctOut.toFixed(2)}%` : "—"}
                    </span>
                    <span className="relative text-right text-[11px] tabular-nums text-[#6B665C]">
                      <span className="block font-semibold text-[#141413]">{fmtShares(item.sharesShort)}</span>
                      <span className="block text-[10px] text-[#8A8377]">
                        {item.daysToCover != null ? `${item.daysToCover.toFixed(1)} 天` : "—"}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F2EFE8] bg-[#FAF9F5]/70 px-5 py-2.5 text-[11px] text-[#8A8377]">
          <span>
            按 Yahoo Key Statistics 空头占流通股比例降序排名 · 点击任意标的查看近 3 年走势
          </span>
          <span>按 ESC 关闭</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Right-hand 1/3 Home panel: Top-50 Short Interest Leaderboard sorted by Short % of Float.
 * Dynamically locks its height to match the left-hand Holdings card on desktop (`lg+`) and
 * automatically adds/removes visible ranked rows whenever Holdings grows or shrinks.
 */
export function ShortInterestLeaderboard({
  targetHeight,
  onOpen,
}: {
  targetHeight: number | null;
  onOpen: (ticker: string) => void;
}) {
  const [payload, setPayload] = useState<ShortLeaderboardPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [isDesktop, setIsDesktop] = useState<boolean>(false);
  const [bodyHeight, setBodyHeight] = useState<number>(0);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  const loadLeaderboard = useCallback(async (force = false) => {
    if (force) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await getShortInterestLeaderboard({ data: { force } });
      setPayload(res);
    } catch {
      /* ignore transient fetch failure */
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadLeaderboard(false);
  }, [loadLeaderboard]);

  // Track lg breakpoint (>=1024px) so fixed height alignment applies only side-by-side
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Dynamically observe body container height so rows automatically fill extra height as Holdings grows
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const measure = () => {
      const h = el.clientHeight;
      if (h > 0) setBodyHeight(h);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isDesktop, targetHeight, loading]);

  const items: ShortLeaderboardItem[] = payload?.items ?? [];
  const maxPct = items[0]?.shortPctFloat || 1;

  // Calculate exact number of rows that cleanly fit inside the measured height
  const visibleCount = useMemo(() => {
    if (!isDesktop || !targetHeight || bodyHeight <= 0) {
      return Math.min(8, items.length);
    }
    const fit = Math.floor((bodyHeight + ROW_GAP) / ROW_STRIDE);
    return Math.max(1, Math.min(items.length, fit));
  }, [bodyHeight, isDesktop, items.length, targetHeight]);

  const visibleItems = useMemo(() => items.slice(0, visibleCount), [items, visibleCount]);
  const skeletonCount = useMemo(() => {
    if (!isDesktop || !targetHeight || bodyHeight <= 0) return 6;
    return Math.max(2, Math.min(12, Math.floor((bodyHeight + ROW_GAP) / ROW_STRIDE)));
  }, [bodyHeight, isDesktop, targetHeight]);

  return (
    <>
      <section
        style={isDesktop && targetHeight && targetHeight > 0 ? { height: targetHeight } : undefined}
        className="flex flex-col overflow-hidden rounded-3xl border border-black/[0.04] bg-white p-5 card-shadow-lg md:p-6"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="h-7 w-1 shrink-0 rounded-full bg-[#DC2626]" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-lg font-bold tracking-tight text-[#141413]">
                  做空排行榜
                </h2>
                <span className="shrink-0 rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[10.5px] font-bold tabular-nums text-[#DC2626]">
                  TOP {items.length || 50}
                </span>
              </div>
              <p className="text-[11px] text-[#8A8377]">
                按空头占流通股比例降序{payload?.asOfDate ? ` · ${payload.asOfDate.slice(5)}` : ""}
              </p>
            </div>
          </div>
        </div>

        {/* Dynamic Auto-Filling Body */}
        <div ref={bodyRef} className="mt-3.5 min-h-0 flex-1 overflow-hidden">
          {loading && !payload ? (
            <div className="flex flex-col gap-[6px]">
              {Array.from({ length: skeletonCount }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-[44px] animate-pulse rounded-xl border border-[#F2EFE8] bg-[#FAF9F5]/80 px-3"
                />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="grid h-full min-h-[180px] place-items-center text-center text-xs text-[#8A8377]">
              暂无做空排行数据
            </div>
          ) : (
            <div className="flex flex-col gap-[6px]">
              {visibleItems.map((item) => {
                const barWidth = Math.max(6, Math.min(100, (item.shortPctFloat / maxPct) * 100));
                return (
                  <button
                    key={item.ticker}
                    type="button"
                    onClick={() => onOpen(item.ticker)}
                    className="group relative flex h-[44px] w-full shrink-0 items-center justify-between gap-2 overflow-hidden rounded-xl border border-[#F0ECE2]/85 bg-[#FAF9F5]/55 px-2.5 text-left transition-all hover:border-[#C6613F]/45 hover:bg-[#FAF9F5]"
                  >
                    {/* Subtle relative proportion bar */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-0 bg-[#DC2626]/[0.055] transition-all group-hover:bg-[#DC2626]/[0.09]"
                      style={{ width: `${barWidth}%` }}
                    />

                    {/* Left: Rank + Logo + Ticker/Name */}
                    <span className="relative flex min-w-0 items-center gap-2">
                      <span
                        className={`inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-md px-1 text-[10.5px] font-extrabold tabular-nums ${rankBadgeClass(item.rank)}`}
                      >
                        {item.rank}
                      </span>
                      <TickerLogo ticker={item.ticker} size="sm" />
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-extrabold leading-tight tracking-tight text-[#141413] group-hover:text-[#C6613F]">
                          {item.ticker}
                        </span>
                        <span className="block truncate text-[10px] leading-tight text-[#8A8377]">
                          {item.name}
                        </span>
                      </span>
                    </span>

                    {/* Right: Short % of Float + Short % of Out */}
                    <span className="relative shrink-0 text-right leading-tight">
                      <span className={`block text-[13.5px] font-extrabold tabular-nums ${floatPctTone(item.shortPctFloat)}`}>
                        {item.shortPctFloat.toFixed(2)}%
                      </span>
                      <span className="block text-[10px] tabular-nums text-[#8A8377]">
                        总股本 {item.shortPctOut != null ? `${item.shortPctOut.toFixed(2)}%` : "—"}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer: Show count + View More (opens searchable Top-40 modal) */}
        <div className="mt-3 flex shrink-0 items-center justify-between gap-2 border-t border-[#F2EFE8] pt-3">
          <span className="text-[11px] tabular-nums text-[#8A8377]">
            {items.length > 0 ? `当前展示 ${visibleItems.length} / ${items.length}` : "准备排行数据…"}
          </span>
          <button
            type="button"
            disabled={!payload || items.length === 0}
            onClick={() => setModalOpen(true)}
            className="rounded-full bg-black/[0.04] px-3.5 py-1 text-xs font-semibold text-[#3d6f8f] transition-colors hover:bg-black/[0.08] disabled:opacity-45"
          >
            查看更多 ({items.length || 50}) →
          </button>
        </div>
      </section>

      {modalOpen && payload ? (
        <ShortLeaderboardModal
          payload={payload}
          refreshing={refreshing}
          onRefresh={() => void loadLeaderboard(true)}
          onSelect={onOpen}
          onClose={() => setModalOpen(false)}
        />
      ) : null}
    </>
  );
}
