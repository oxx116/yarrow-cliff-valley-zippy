import { useCallback, useEffect, useMemo, useState } from "react";
import type { DualMaBar, DualMaTimeframe } from "@/lib/dual-ma-core";
import { getDualMaMarketData } from "@/lib/dual-ma-data";
import {
  getReplaySessionChartBars,
  REPLAY_HISTORY_RETENTION_DAYS,
  remainingRetentionDays,
} from "@/lib/replay-history";
import {
  ISSUE_TAG_LABELS,
  type StoredReplaySession,
  type TradeIssueTag,
} from "@/lib/replay-review";
import { ReplayReviewDetailBody } from "@/components/dual-ma-replay-bar";

const TF_LABEL: Record<DualMaTimeframe, string> = {
  "15m": "15分钟",
  "60m": "60分钟",
  "1d": "日K",
  "1wk": "周K",
};

function fmtPct(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return `${v > 0 ? "+" : ""}${v.toFixed(2)}%`;
}

function pctTone(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v) || Math.abs(v) < 0.005) return "text-[#6B665C]";
  return v > 0 ? "text-[#15803D]" : "text-[#DC2626]";
}

function fmtTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${mm}-${dd} ${hh}:${min}`;
}

export function DualMaReplayHistoryModal({
  currentTicker,
  currentTimeframe,
  currentBars,
  sessions,
  loading,
  onDeleteSession,
  onClose,
}: {
  currentTicker: string;
  currentTimeframe: DualMaTimeframe;
  currentBars: DualMaBar[];
  sessions: StoredReplaySession[];
  loading: boolean;
  onDeleteSession: (id: string) => void;
  onClose: () => void;
}) {
  const [tickerFilter, setTickerFilter] = useState<"all" | "current">("all");
  const [modeFilter, setModeFilter] = useState<"all" | "random" | "manual">("all");
  const [query, setQuery] = useState<string>("");
  const [selectedId, setSelectedId] = useState<string | null>(sessions[0]?.id ?? null);
  const [barsCache, setBarsCache] = useState<Record<string, DualMaBar[]>>({});
  const [loadingSessionId, setLoadingSessionId] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toUpperCase();
    return sessions.filter((s) => {
      if (tickerFilter === "current" && s.ticker !== currentTicker) return false;
      if (modeFilter !== "all" && s.mode !== modeFilter) return false;
      if (q && !s.ticker.toUpperCase().includes(q)) return false;
      return true;
    });
  }, [currentTicker, modeFilter, query, sessions, tickerFilter]);

  const selectedSession = useMemo(() => {
    if (filtered.length === 0) return null;
    return filtered.find((s) => s.id === selectedId) ?? filtered[0];
  }, [filtered, selectedId]);

  const resolvedSelectedBars = useMemo<DualMaBar[]>(() => {
    if (!selectedSession) return [];
    if (selectedSession.chartBars && selectedSession.chartBars.length > 0) {
      return selectedSession.chartBars;
    }
    if (barsCache[selectedSession.id]?.length) {
      return barsCache[selectedSession.id];
    }
    if (
      selectedSession.ticker === currentTicker &&
      selectedSession.timeframe === currentTimeframe &&
      currentBars.length > 0
    ) {
      return currentBars;
    }
    return [];
  }, [barsCache, currentBars, currentTicker, currentTimeframe, selectedSession]);

  const ensureBarsForSelected = useCallback(async () => {
    if (!selectedSession || resolvedSelectedBars.length > 0) return;
    const targetId = selectedSession.id;
    setLoadingSessionId(targetId);
    try {
      let fetched = await getReplaySessionChartBars({ data: { id: targetId } }).catch(() => []);
      if (fetched.length === 0) {
        // Fallback for older saved sessions that predate chartBars storage: fetch live historical K-lines
        const market = await getDualMaMarketData({
          data: { ticker: selectedSession.ticker, force: false },
        });
        fetched = market.frames[selectedSession.timeframe] ?? [];
      }
      if (fetched.length > 0) {
        setBarsCache((prev) => ({ ...prev, [targetId]: fetched }));
      }
    } catch {
      // ignore fetch errors; popup shows graceful empty message
    } finally {
      setLoadingSessionId((cur) => (cur === targetId ? null : cur));
    }
  }, [resolvedSelectedBars.length, selectedSession]);

  // Aggregate 90-day training profile across filtered sessions
  const aggregate = useMemo(() => {
    if (filtered.length === 0) {
      return {
        avgScore: null as number | null,
        avgExcess: null as number | null,
        totalTrades: 0,
        luckyWins: 0,
        mistakeLosses: 0,
        topWeaknesses: [] as Array<{ label: string; count: number }>,
      };
    }
    let scoreSum = 0;
    let excessSum = 0;
    let excessCount = 0;
    let totalTrades = 0;
    let luckyWins = 0;
    let mistakeLosses = 0;
    const tagCounts = new Map<TradeIssueTag, number>();

    for (const s of filtered) {
      scoreSum += s.review.overallScore;
      if (s.stats.excessReturnPct != null) {
        excessSum += s.stats.excessReturnPct;
        excessCount += 1;
      }
      totalTrades += s.review.tradeDiagnoses.length;
      luckyWins += s.review.luckyWinCount;
      mistakeLosses += s.review.mistakeLossCount;
      for (const diag of s.review.tradeDiagnoses) {
        for (const tag of diag.issueTags) {
          tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
        }
      }
    }

    const topWeaknesses = [...tagCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([tag, count]) => ({ label: ISSUE_TAG_LABELS[tag], count }));

    return {
      avgScore: Math.round(scoreSum / filtered.length),
      avgExcess: excessCount > 0 ? Math.round((excessSum / excessCount) * 100) / 100 : null,
      totalTrades,
      luckyWins,
      mistakeLosses,
      topWeaknesses,
    };
  }, [filtered]);

  return (
    <div
      className="fixed inset-0 z-60 flex items-center justify-center bg-black/40 p-3 backdrop-blur-[2px] sm:p-5"
      onClick={onClose}
    >
      <div
        className="flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-[#E6E1D6] bg-white shadow-[0_24px_72px_rgba(20,20,19,0.24)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2EFE8] bg-[#FAF9F5] px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="h-4 w-1 rounded-full bg-[#C6613F]" />
            <h3 className="text-base font-bold tracking-tight text-[#141413]">
              K 线复盘训练历史与系统复盘
            </h3>
            <span className="rounded-full border border-[#E6E1D6] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#6B665C]">
              自动保留近 {REPLAY_HISTORY_RETENTION_DAYS} 天 · 共 {sessions.length} 次
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#E6E1D6] bg-white px-3 py-1 text-xs font-semibold text-[#6B665C] transition-colors hover:border-[#141413]/40 hover:text-[#141413]"
          >
            关闭
          </button>
        </div>

        {/* 90-Day Aggregate Insight Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2EFE8] bg-white px-5 py-2.5 text-xs tabular-nums">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[#6B665C]">
              筛选场次 <strong className="text-[#141413]">{filtered.length}</strong>
            </span>
            <span className="text-[#6B665C]">
              累计交易 <strong className="text-[#141413]">{aggregate.totalTrades} 笔</strong>
            </span>
            <span className="text-[#6B665C]">
              平均评分{" "}
              <strong className="text-[#C6613F]">
                {aggregate.avgScore != null ? `${aggregate.avgScore} 分` : "—"}
              </strong>
            </span>
            <span className="text-[#6B665C]">
              平均超额{" "}
              <strong className={pctTone(aggregate.avgExcess)}>
                {fmtPct(aggregate.avgExcess)}
              </strong>
            </span>
            {aggregate.luckyWins > 0 ? (
              <span className="rounded-md bg-[#FFFBEB] px-1.5 py-0.5 text-[11px] font-semibold text-[#B45309]">
                虽赚不应买 {aggregate.luckyWins} 次
              </span>
            ) : null}
          </div>

          {aggregate.topWeaknesses.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-semibold text-[#8A8377]">高频待修正：</span>
              {aggregate.topWeaknesses.map((w) => (
                <span
                  key={w.label}
                  className="rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 font-semibold text-[#B91C1C]"
                >
                  {w.label} ×{w.count}
                </span>
              ))}
            </div>
          ) : null}
        </div>

        {/* Main 2-Pane Body */}
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* Left Pane: Filter + Session List */}
          <aside className="flex max-h-[34vh] w-full shrink-0 flex-col border-b border-[#F2EFE8] bg-[#FAF9F5]/55 lg:max-h-none lg:w-80 lg:border-r lg:border-b-0">
            <div className="space-y-2 border-b border-[#F2EFE8] p-3">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="筛选股票代码…"
                  className="h-7 min-w-0 flex-1 rounded-lg border border-[#E6E1D6] bg-white px-2.5 text-xs text-[#141413] outline-none focus:border-[#C6613F]"
                />
                <button
                  type="button"
                  onClick={() => setTickerFilter((v) => (v === "all" ? "current" : "all"))}
                  className={`h-7 shrink-0 rounded-lg border px-2 text-[11px] font-semibold transition-colors ${
                    tickerFilter === "current"
                      ? "border-[#C6613F] bg-[#FDF4F0] text-[#C6613F]"
                      : "border-[#E6E1D6] bg-white text-[#6B665C] hover:text-[#141413]"
                  }`}
                >
                  仅看 {currentTicker}
                </button>
              </div>
              <div className="inline-flex w-full rounded-lg border border-[#E6E1D6] bg-white p-0.5 text-[11px]">
                {(
                  [
                    { key: "all", label: "全部模式" },
                    { key: "random", label: "随机回放" },
                    { key: "manual", label: "手动波段" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setModeFilter(item.key)}
                    className={`flex-1 rounded-md py-1 font-semibold transition-colors ${
                      modeFilter === item.key
                        ? "bg-[#141413] text-white"
                        : "text-[#6B665C] hover:text-[#141413]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
              {loading && sessions.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#8A8377]">正在读取训练记录…</div>
              ) : filtered.length === 0 ? (
                <div className="py-10 text-center text-xs leading-relaxed text-[#8A8377]">
                  暂无匹配的训练记录。
                  <br />
                  在回放或随机测试中完成买卖操作后会自动保存 90 天。
                </div>
              ) : (
                <div className="space-y-2">
                  {filtered.map((s) => {
                    const active = selectedSession?.id === s.id;
                    const daysLeft = remainingRetentionDays(s.createdAt);
                    return (
                      <div
                        key={s.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedId(s.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedId(s.id);
                          }
                        }}
                        className={`group cursor-pointer rounded-2xl border p-3 transition-all ${
                          active
                            ? "border-[#C6613F] bg-white shadow-[0_4px_14px_rgba(198,97,63,0.10)]"
                            : "border-[#E6E1D6] bg-white/80 hover:border-[#C6613F]/45 hover:bg-white"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-extrabold text-[#141413]">{s.ticker}</span>
                            <span className="rounded bg-[#FAF9F5] px-1.5 py-0.5 text-[10px] font-semibold text-[#6B665C]">
                              {TF_LABEL[s.timeframe]}
                            </span>
                            <span className="rounded bg-[#FDF4F0] px-1.5 py-0.5 text-[10px] font-semibold text-[#C6613F]">
                              {s.mode === "random" ? "随机" : "手动"}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="rounded-md bg-[#FAF9F5] px-1.5 py-0.5 text-[10.5px] font-extrabold tabular-nums text-[#141413] ring-1 ring-[#E6E1D6]">
                              {s.review.grade} · {s.review.overallScore}
                            </span>
                            <button
                              type="button"
                              title="删除该条记录"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteSession(s.id);
                              }}
                              className="rounded px-1 text-[11px] text-[#8A8377] opacity-0 transition-opacity hover:bg-[#FEF2F2] hover:text-[#DC2626] group-hover:opacity-100"
                            >
                              ×
                            </button>
                          </div>
                        </div>

                        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] tabular-nums">
                          <span className={`font-extrabold ${pctTone(s.stats.totalReturnPct)}`}>
                            收益 {fmtPct(s.stats.totalReturnPct)}
                          </span>
                          <span className="text-[#8A8377]">
                            基准 {fmtPct(s.stats.buyAndHoldPct)}
                          </span>
                        </div>

                        <div className="mt-1 flex items-center justify-between text-[10px] tabular-nums text-[#8A8377]">
                          <span className="truncate">
                            {s.startLabel} → {s.currentLabel}
                          </span>
                          <span className="shrink-0">{fmtTimestamp(s.updatedAt)}</span>
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[10px]">
                          <div className="flex items-center gap-1">
                            <span className="rounded bg-[#FAF9F5] px-1.5 py-0.5 text-[#6B665C]">
                              {s.review.tradeDiagnoses.length} 笔
                            </span>
                            {s.review.luckyWinCount > 0 ? (
                              <span className="rounded bg-[#FFFBEB] px-1.5 py-0.5 font-semibold text-[#B45309]">
                                虽赚不应买 {s.review.luckyWinCount}
                              </span>
                            ) : null}
                            {s.review.mistakeLossCount > 0 ? (
                              <span className="rounded bg-[#FEF2F2] px-1.5 py-0.5 font-semibold text-[#DC2626]">
                                失误亏 {s.review.mistakeLossCount}
                              </span>
                            ) : null}
                          </div>
                          <span className="text-[#A8A095]">剩 {daysLeft} 天</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>

          {/* Right Pane: Full Selected Session Review + Equity Curve + Action Log */}
          <main className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white">
            {selectedSession ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2EFE8] bg-[#FAF9F5]/55 px-5 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-[#141413]">{selectedSession.ticker}</span>
                    <span className="rounded bg-white px-2 py-0.5 text-[11px] font-semibold text-[#6B665C] ring-1 ring-[#E6E1D6]">
                      {TF_LABEL[selectedSession.timeframe]} ·{" "}
                      {selectedSession.mode === "random" ? "随机波段训练" : "手动波段回放"}
                    </span>
                    <span className="tabular-nums text-[#6B665C]">
                      波段 {selectedSession.startLabel} → {selectedSession.currentLabel}（
                      {selectedSession.completedBars}/{selectedSession.totalWaveBars} 根）
                    </span>
                  </div>
                  <span className="text-[11px] tabular-nums text-[#8A8377]">
                    训练时间：{fmtTimestamp(selectedSession.updatedAt)}
                  </span>
                </div>
                <ReplayReviewDetailBody
                  key={selectedSession.id}
                  ticker={selectedSession.ticker}
                  timeframe={selectedSession.timeframe}
                  chartBars={resolvedSelectedBars}
                  loadingChartBars={loadingSessionId === selectedSession.id}
                  onRequestChartBars={() => void ensureBarsForSelected()}
                  stats={selectedSession.stats}
                  review={selectedSession.review}
                  actions={selectedSession.actions}
                  defaultTab="summary"
                />
              </>
            ) : (
              <div className="grid flex-1 place-items-center p-8 text-center text-xs text-[#8A8377]">
                <div>
                  <p className="text-sm font-semibold text-[#141413]">还没有训练记录</p>
                  <p className="mt-1.5">
                    点击「随机回放」或「K线回放」并执行买入/卖出操作后，系统会自动记录每一笔操作并生成双均线 + MACD 复盘报告，保存 90 天。
                  </p>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
