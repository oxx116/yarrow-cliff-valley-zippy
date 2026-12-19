import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { RequireAccess } from "@/components/require-access";
import { TickerLogo } from "@/components/ticker-logo";
import { DualMaChart, TIMEFRAME_LABELS, TocScoreBadge } from "@/components/dual-ma-chart";
import { DualMaSubNav } from "@/components/dual-ma-mini-chart";
import {
  analyzeDualMa,
  explainTocAt,
  type DualMaAnalysis,
  type DualMaTimeframe,
} from "@/lib/dual-ma-core";
import {
  getDualMaMarketData,
  type DualMaMultiTimeframePayload,
} from "@/lib/dual-ma-data";
import type { DeductionRayVisibility, ZoneBand } from "@/lib/deduction-primitive";
import type { VrvpPlacement } from "@/lib/vrvp-core";
import { layoutChain, parseBrief, type Zone } from "@/lib/brief";
import {
  readSearchParam,
  replaceUrlSearch,
  useScrollRestore,
} from "@/lib/scroll-restoration";

type DualMaRouteSearch = {
  ticker?: string;
  q?: string;
};

export const Route = createFileRoute("/dual-ma")({
  validateSearch: (search: Record<string, unknown>): DualMaRouteSearch => {
    const out: DualMaRouteSearch = {};
    if (typeof search.ticker === "string" && search.ticker.trim()) out.ticker = search.ticker;
    if (typeof search.q === "string" && search.q.trim()) out.q = search.q;
    return out;
  },
  component: DualMaPage,
});

const ALL_TIMEFRAMES: DualMaTimeframe[] = ["15m", "60m", "1d", "1wk"];
const QUICK_TICKERS = ["NVDA", "TSLA", "AAPL", "MSFT", "META", "AMZN", "AMD", "TSM", "QQQ", "SPY"] as const;

type ViewMode = "grid" | "single" | "custom";

function sanitizeTicker(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9.-]/g, "");
  return cleaned || "NVDA";
}

function fmtMoney(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function DualMaPage() {
  const routeSearch = Route.useSearch();
  const initialTicker = useMemo(() => {
    const fromUrl = routeSearch.ticker || routeSearch.q || readSearchParam("ticker") || readSearchParam("q");
    return sanitizeTicker(fromUrl || "NVDA");
  }, [routeSearch.q, routeSearch.ticker]);

  const [ticker, setTicker] = useState<string>(initialTicker);
  const [inputValue, setInputValue] = useState<string>(initialTicker);

  useEffect(() => {
    const fromRoute = routeSearch.ticker || routeSearch.q;
    if (!fromRoute) return;
    const next = sanitizeTicker(fromRoute);
    setTicker((prev) => (prev === next ? prev : next));
    setInputValue(next);
  }, [routeSearch.q, routeSearch.ticker]);
  const [payload, setPayload] = useState<DualMaMultiTimeframePayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");

  // Layout controls: default to Daily (1d) single view; user can switch to 2x2 grid or check any 1..4 timeframes
  const [viewMode, setViewMode] = useState<ViewMode>("single");
  const [focusedFrame, setFocusedFrame] = useState<DualMaTimeframe>("1d");
  const [selectedFrames, setSelectedFrames] = useState<DualMaTimeframe[]>(["1d"]);

  // Global indicator toggles
  const [tocEnabled, setTocEnabled] = useState<boolean>(true);
  const [showEma, setShowEma] = useState<boolean>(true);
  const [showMa, setShowMa] = useState<boolean>(true);
  const [showTwoBHighlight, setShowTwoBHighlight] = useState<boolean>(true);
  const [showZones, setShowZones] = useState<boolean>(true);
  const [showVolume, setShowVolume] = useState<boolean>(true);
  const [showVrvp, setShowVrvp] = useState<boolean>(true);
  const [vrvpPlacement, setVrvpPlacement] = useState<VrvpPlacement>("Left");
  const [vrvpShowVaLines, setVrvpShowVaLines] = useState<boolean>(false);
  const [rayVisibility, setRayVisibility] = useState<DeductionRayVisibility>({
    r20: true,
    r60: true,
    r120: true,
  });
  const [showDiff120, setShowDiff120] = useState<boolean>(true);

  // Cross-chart synchronized hover & double-click pin timestamps (4-chart deduction linkage)
  const [syncedHoverMs, setSyncedHoverMs] = useState<number | null>(null);
  const [syncedPinnedMs, setSyncedPinnedMs] = useState<number | null>(null);

  // Global ESC key unlocks all 4 charts together
  useEffect(() => {
    if (syncedPinnedMs === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSyncedPinnedMs(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [syncedPinnedMs]);

  const loadData = useCallback(async (targetTicker: string, force = false) => {
    setLoading(true);
    setError("");
    try {
      const data = await getDualMaMarketData({ data: { ticker: targetTicker, force } });
      setPayload(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "行情数据加载失败，请稍后重试");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setSyncedHoverMs(null);
    setSyncedPinnedMs(null);
    replaceUrlSearch({ ticker });
    void loadData(ticker, false);
  }, [loadData, ticker]);

  useScrollRestore(!loading && Boolean(payload));

  const analyses = useMemo<Record<DualMaTimeframe, DualMaAnalysis> | null>(() => {
    if (!payload) return null;
    return {
      "15m": analyzeDualMa(payload.frames["15m"] ?? [], "15m"),
      "60m": analyzeDualMa(payload.frames["60m"] ?? [], "60m"),
      "1d": analyzeDualMa(payload.frames["1d"] ?? [], "1d"),
      "1wk": analyzeDualMa(payload.frames["1wk"] ?? [], "1wk"),
    };
  }, [payload]);

  const visibleFrames = useMemo<DualMaTimeframe[]>(() => {
    if (viewMode === "single") return [focusedFrame];
    if (viewMode === "grid") return ALL_TIMEFRAMES;
    return selectedFrames.length > 0 ? selectedFrames : ["1d"];
  }, [focusedFrame, selectedFrames, viewMode]);

  const handleSubmitTicker = (event: FormEvent) => {
    event.preventDefault();
    const next = sanitizeTicker(inputValue);
    setInputValue(next);
    if (next === ticker) {
      void loadData(next, true);
    } else {
      setTicker(next);
    }
  };

  const handleSelectQuickTicker = (sym: string) => {
    setInputValue(sym);
    if (sym === ticker) {
      void loadData(sym, true);
    } else {
      setTicker(sym);
    }
  };

  const handleFocusFrame = (tf: DualMaTimeframe) => {
    if (viewMode === "single" && focusedFrame === tf) {
      setViewMode("grid");
      setSelectedFrames(ALL_TIMEFRAMES);
    } else {
      setFocusedFrame(tf);
      setSelectedFrames([tf]);
      setViewMode("single");
    }
  };

  const handleToggleFrameCheck = (tf: DualMaTimeframe) => {
    setSelectedFrames((prev) => {
      const exists = prev.includes(tf);
      let next: DualMaTimeframe[];
      if (exists) {
        if (prev.length <= 1) return prev; // keep at least 1 timeframe visible
        next = prev.filter((item) => item !== tf);
      } else {
        next = ALL_TIMEFRAMES.filter((item) => item === tf || prev.includes(item));
      }
      if (next.length === 4) {
        setViewMode("grid");
      } else if (next.length === 1) {
        setFocusedFrame(next[0]);
        setViewMode("single");
      } else {
        setViewMode("custom");
      }
      return next;
    });
  };

  const toggleRay = useCallback((key: keyof DeductionRayVisibility) => {
    setRayVisibility((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const toggleAllRays = useCallback(() => {
    setRayVisibility((prev) => {
      const anyOn = prev.r20 || prev.r60 || prev.r120;
      return anyOn ? { r20: false, r60: false, r120: false } : { r20: true, r60: true, r120: true };
    });
  }, []);

  const anyIndicatorHidden =
    !tocEnabled ||
    !showEma ||
    !showMa ||
    !rayVisibility.r20 ||
    !rayVisibility.r60 ||
    !rayVisibility.r120 ||
    !showZones ||
    !showTwoBHighlight ||
    !showVolume ||
    !showDiff120;

  const resetAllIndicators = useCallback(() => {
    setTocEnabled(true);
    setShowEma(true);
    setShowMa(true);
    setRayVisibility({ r20: true, r60: true, r120: true });
    setShowZones(true);
    setShowTwoBHighlight(true);
    setShowVolume(true);
    setShowDiff120(true);
  }, []);

  const latestPrice =
    payload?.regularMarketPrice ??
    analyses?.["15m"].summary.latestClose ??
    analyses?.["1d"].summary.latestClose ??
    null;

  // Compute nearest support & resistance bands from the site's levels brief.
  // Normalizes any inverted low/high typos and uses daily close (or latest close) with layoutChain
  // so when close breaks below a support band, it automatically flips into resistance and reveals
  // the next support band below (and vice versa).
  const nearestZones = useMemo<ZoneBand[]>(() => {
    if (!payload?.brief) return [];
    const parsed = parseBrief(payload.brief);
    if (parsed.support.length === 0 && parsed.resistance.length === 0) return [];
    const normalizeZones = (list: Zone[]): Zone[] =>
      list.map((z) => {
        const a = Number(z.low);
        const b = Number(z.high);
        if (Number.isFinite(a) && Number.isFinite(b) && a > b) {
          return { ...z, low: z.high, high: z.low };
        }
        return z;
      });
    const dailyClose = analyses?.["1d"].summary.latestClose;
    const refClose = dailyClose && dailyClose > 0 ? dailyClose : latestPrice;
    const chain = layoutChain(
      normalizeZones(parsed.support),
      normalizeZones(parsed.resistance),
      refClose != null ? String(refClose) : "",
    );
    const picked: ZoneBand[] = [];
    const pushPlaced = (z: (typeof chain.above)[number] | undefined) => {
      if (!z) return;
      const low = Number(z.low);
      const high = Number(z.high);
      if (!Number.isFinite(low) || !Number.isFinite(high)) return;
      picked.push({
        low: Math.min(low, high),
        high: Math.max(low, high),
        lowText: z.low,
        highText: z.high,
        role: z.role,
        strength: z.strength,
        current: z.current,
      });
    };
    // Nearest resistance band right above/at close (last in high->low sorted `above`)
    pushPlaced(chain.above[chain.above.length - 1]);
    // Nearest support band right below/at close (first in high->low sorted `below`)
    pushPlaced(chain.below[0]);
    return picked;
  }, [analyses, latestPrice, payload?.brief]);

  const nearestResZone = nearestZones.find((z) => z.role === "压力") ?? null;
  const nearestSupZone = nearestZones.find((z) => z.role === "支撑") ?? null;

  return (
    <RequireAccess>
      <main className="min-h-screen bg-[#FAF9F5] text-[#141413]">
        <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 md:py-8">
          {/* Page Header & Ticker Identity */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3.5">
              <h1 className="text-2xl font-bold tracking-tight text-[#141413] sm:text-3xl">
                双均线系统
              </h1>
              <DualMaSubNav active="chart" />
              <span className="hidden h-5 w-px bg-[#E6E1D6] sm:inline-block" />
              <div className="flex items-center gap-2">
                <TickerLogo ticker={ticker} size="compact" />
                <span className="text-lg font-extrabold tracking-tight text-[#141413]">
                  {ticker}
                </span>
                {payload?.name && payload.name !== ticker ? (
                  <span className="hidden max-w-[14rem] truncate text-sm text-[#6B665C] md:inline">
                    {payload.name}
                  </span>
                ) : null}
                {latestPrice != null && latestPrice > 0 ? (
                  <span className="rounded-lg border border-[#E6E1D6] bg-white px-2.5 py-0.5 text-sm font-bold tabular-nums text-[#141413]">
                    {fmtMoney(latestPrice)}
                  </span>
                ) : null}
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-[#8A8377]">
              <span>盘前 + 盘中 + 盘后 (ET 04:00–20:00)</span>
              <button
                type="button"
                disabled={loading}
                onClick={() => void loadData(ticker, true)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E6E1D6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#141413] transition-colors hover:border-[#C6613F]/50 hover:text-[#C6613F] disabled:opacity-50"
              >
                {loading ? "加载中…" : "刷新行情"}
              </button>
            </div>
          </div>

          {/* Control Bar: Search + Quick Tickers + View Mode + Global Display Toggles */}
          <section className="mt-5 rounded-2xl border border-[#E6E1D6] bg-white p-4 shadow-[0_6px_22px_rgba(20,20,19,0.025)]">
            <div className="flex flex-col gap-3.5">
              {/* Row 1: Search Box + Quick Tickers */}
              <div className="flex flex-wrap items-center gap-2.5">
                <form onSubmit={handleSubmitTicker} className="flex items-center gap-2">
                  <div className="relative flex items-center">
                    <svg
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 size-4 text-[#8A8377]"
                    >
                      <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" />
                      <path d="M16 16l5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                    <input
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value.toUpperCase())}
                      placeholder="输入美股代码，如 NVDA"
                      autoComplete="off"
                      spellCheck={false}
                      className="h-9 w-44 rounded-xl border border-[#E6E1D6] bg-[#FAF9F5] pl-9 pr-3 text-sm font-semibold text-[#141413] outline-none transition-colors placeholder:font-normal placeholder:text-[#8A8377] focus:border-[#C6613F] focus:bg-white sm:w-52"
                    />
                  </div>
                  <button
                    type="submit"
                    className="h-9 rounded-xl bg-[#C6613F] px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
                  >
                    切换标的
                  </button>
                </form>

                <div className="flex flex-wrap items-center gap-1.5">
                  {QUICK_TICKERS.map((sym) => {
                    const active = ticker === sym;
                    return (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => handleSelectQuickTicker(sym)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                          active
                            ? "border-[#C6613F] bg-[#FDF4F0] text-[#C6613F]"
                            : "border-[#E6E1D6] bg-[#FAF9F5] text-[#6B665C] hover:border-[#C6613F]/40 hover:text-[#141413]"
                        }`}
                      >
                        {sym}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Row 2: View Mode + Custom Frame Checkboxes + Global Switches */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F2EFE8] pt-3">
                {/* Left: Layout Mode & Timeframe Selector */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-xl border border-[#E6E1D6] bg-[#FAF9F5] p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode("grid");
                        setSelectedFrames(ALL_TIMEFRAMES);
                      }}
                      className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                        viewMode === "grid"
                          ? "bg-[#141413] text-white"
                          : "text-[#6B665C] hover:text-[#141413]"
                      }`}
                    >
                      并列模式 2×2
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode("single");
                        setSelectedFrames([focusedFrame]);
                      }}
                      className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                        viewMode === "single"
                          ? "bg-[#141413] text-white"
                          : "text-[#6B665C] hover:text-[#141413]"
                      }`}
                    >
                      单图模式
                    </button>
                  </div>

                  {/* Single-chart quick picker OR custom multi-select checkboxes */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ALL_TIMEFRAMES.map((tf) => {
                      const isShown = visibleFrames.includes(tf);
                      const isSingleFocused = viewMode === "single" && focusedFrame === tf;
                      return (
                        <div key={tf} className="inline-flex items-center overflow-hidden rounded-lg border border-[#E6E1D6] bg-[#FAF9F5]">
                          <label className="flex cursor-pointer items-center gap-1 px-2 py-1 text-xs font-medium text-[#6B665C] hover:text-[#141413]">
                            <input
                              type="checkbox"
                              checked={isShown}
                              onChange={() => handleToggleFrameCheck(tf)}
                              className="size-3.5 rounded accent-[#C6613F]"
                            />
                            <span className={isShown ? "font-semibold text-[#141413]" : ""}>
                              {TIMEFRAME_LABELS[tf]}
                            </span>
                          </label>
                          <button
                            type="button"
                            onClick={() => handleFocusFrame(tf)}
                            title={isSingleFocused ? "返回并列 2×2" : `单图全宽聚焦 ${TIMEFRAME_LABELS[tf]}`}
                            className={`border-l border-[#E6E1D6] px-1.5 py-1 text-[10.5px] font-semibold transition-colors ${
                              isSingleFocused
                                ? "bg-[#C6613F] text-white"
                                : "bg-white text-[#8A8377] hover:text-[#C6613F]"
                            }`}
                          >
                            {isSingleFocused ? "已聚焦" : "聚焦"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Right: Nearest Support & Resistance Glance Pills + Indicator Legend Hint */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {nearestZones.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {nearestResZone ? (
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#FECDD3] bg-[#FFF1F2]/75 px-2.5 py-1 text-xs tabular-nums">
                          <span className="h-2.5 w-1 rounded-full bg-[#E11D48]" />
                          <span className="font-semibold text-[#BE123C]">
                            {nearestResZone.current ? "当前压力" : "最近压力"}
                          </span>
                          <span className="font-bold text-[#141413]">
                            {nearestResZone.lowText}–{nearestResZone.highText}
                          </span>
                          {nearestResZone.strength ? (
                            <span className="rounded bg-[#FFE4E6] px-1 py-0.5 text-[10px] font-bold leading-none text-[#BE123C]">
                              {nearestResZone.strength}
                            </span>
                          ) : null}
                        </span>
                      ) : null}
                      {nearestSupZone ? (
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5]/80 px-2.5 py-1 text-xs tabular-nums">
                          <span className="h-2.5 w-1 rounded-full bg-[#10B981]" />
                          <span className="font-semibold text-[#047857]">
                            {nearestSupZone.current ? "当前支撑" : "最近支撑"}
                          </span>
                          <span className="font-bold text-[#141413]">
                            {nearestSupZone.lowText}–{nearestSupZone.highText}
                          </span>
                          {nearestSupZone.strength ? (
                            <span className="rounded bg-[#D1FAE5] px-1 py-0.5 text-[10px] font-bold leading-none text-[#047857]">
                              {nearestSupZone.strength}
                            </span>
                          ) : null}
                        </span>
                      ) : null}
                    </div>
                  ) : null}

                  <span className="hidden text-[11px] text-[#8A8377] lg:inline">
                    指标显隐已移至图表左上角
                  </span>

                  {anyIndicatorHidden ? (
                    <button
                      type="button"
                      onClick={resetAllIndicators}
                      className="rounded-lg border border-[#E6E1D6] bg-[#FAF9F5] px-2.5 py-1 text-xs font-semibold text-[#6B665C] transition-colors hover:border-[#C6613F]/50 hover:text-[#C6613F]"
                    >
                      恢复全部指标
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          </section>

          {/* Multi-Timeframe Signal Overview Strip (Click any card to focus that timeframe) */}
          <section className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {ALL_TIMEFRAMES.map((tf) => {
              const item = analyses?.[tf];
              const s = item?.summary;
              const isFocusedCard = viewMode === "single" && focusedFrame === tf;
              return (
                <button
                  key={tf}
                  type="button"
                  onClick={() => handleFocusFrame(tf)}
                  className={`group flex flex-col justify-between rounded-2xl border p-3.5 text-left transition-all hover:-translate-y-0.5 hover:shadow-sm ${
                    isFocusedCard
                      ? "border-[#C6613F] bg-[#FDF8F5] ring-1 ring-[#C6613F]/30"
                      : "border-[#E6E1D6] bg-white hover:border-[#C6613F]/45"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-[#141413]">{TIMEFRAME_LABELS[tf]}</span>
                      {s?.isWeeklyClusterSuper ? (
                        <span className="rounded-full bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-bold text-[#92400E]">
                          周线密集·翻倍前兆
                        </span>
                      ) : s?.isClustered ? (
                        <span className="rounded-full bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-semibold text-[#B45309]">
                          均线密集
                        </span>
                      ) : null}
                    </span>
                    {s && item ? (
                      <TocScoreBadge
                        explanation={explainTocAt(item, s.refIdx)}
                        prefix="full"
                        align="right"
                      />
                    ) : (
                      <span className="text-xs text-[#8A8377]">加载中…</span>
                    )}
                  </div>

                  {s ? (
                    <div className="mt-2.5 space-y-1.5 text-[11.5px]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {tf !== "15m" ? (
                          s.twoB ? (
                            <span className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-1.5 py-0.5 font-semibold text-[#15803D]">
                              {s.postFalseBreakoutTwoB ? "假信号后 2B" : "合格 2B"}
                            </span>
                          ) : (
                            <span className="rounded border border-[#E6E1D6] bg-[#FAF9F5] px-1.5 py-0.5 text-[#8A8377]">
                              无 2B
                            </span>
                          )
                        ) : null}

                        {s.ma20Turn ? (
                          <span
                            className={`rounded border px-1.5 py-0.5 font-semibold ${
                              s.ma20Turn === "up"
                                ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#15803D]"
                                : "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
                            }`}
                          >
                            MA20 {s.ma20Turn === "up" ? "向上拐头" : "向下拐头"}
                          </span>
                        ) : null}

                        {s.ma60Turn ? (
                          <span
                            className={`rounded border px-1.5 py-0.5 font-semibold ${
                              s.ma60Turn === "up"
                                ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#15803D]"
                                : "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
                            }`}
                          >
                            MA60 {s.ma60Turn === "up" ? "向上拐头" : "向下拐头"}
                          </span>
                        ) : null}

                        {s.divergenceLevel ? (
                          <span
                            className={`rounded border px-1.5 py-0.5 font-semibold ${
                              s.divergenceLevel.includes("走强")
                                ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#15803D]"
                                : "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
                            }`}
                          >
                            {s.divergenceLevel}
                          </span>
                        ) : null}
                      </div>

                      {/* Status & DIFF(120) line */}
                      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5 text-[11px]">
                        <span className="truncate font-medium text-[#6B665C]">
                          {s.latestRiskSignal && s.latestRiskSignal.kind === "false-breakout" ? (
                            <span className="font-semibold text-[#B91C1C]">
                              {s.latestRiskSignal.title}
                            </span>
                          ) : s.firstTurningPoint ? (
                            <span className="font-semibold text-[#15803D]">第一转折点</span>
                          ) : (
                            <span>离散 {s.maSpreadPct != null ? `${s.maSpreadPct.toFixed(2)}%` : "—"}</span>
                          )}
                        </span>
                        {tf === "1d" || tf === "1wk" ? (
                          <span
                            className={`shrink-0 font-semibold tabular-nums ${
                              s.diff120Oversold
                                ? "text-[#C6613F]"
                                : s.diff120Overheated
                                  ? "text-[#B45309]"
                                  : "text-[#6B665C]"
                            }`}
                          >
                            DIFF {s.diff120 != null ? `${s.diff120 >= 0 ? "+" : ""}${s.diff120.toFixed(1)}%` : "—"}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 h-9 animate-pulse rounded-lg bg-[#FAF9F5]" />
                  )}
                </button>
              );
            })}
          </section>

          {/* Error Banner */}
          {error ? (
            <div className="mt-4 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">
              {error}
            </div>
          ) : null}

          {/* Main Chart Grid (1-col when 1 chart visible, 2-col for 2..4 charts) */}
          <section
            className={`mt-4 grid gap-4 ${
              visibleFrames.length === 1 ? "grid-cols-1" : "grid-cols-1 xl:grid-cols-2"
            }`}
          >
            {loading && !analyses
              ? visibleFrames.map((tf) => (
                  <div
                    key={tf}
                    className="flex h-[390px] flex-col items-center justify-center rounded-2xl border border-[#E6E1D6] bg-white text-sm text-[#8A8377]"
                  >
                    正在拉取 {ticker} · {TIMEFRAME_LABELS[tf]} 数据…
                  </div>
                ))
              : analyses
                ? visibleFrames.map((tf) => {
                    const ltfBars =
                      tf === "1wk"
                        ? payload?.frames["1d"]
                        : tf === "1d"
                          ? payload?.frames["60m"]
                          : tf === "60m"
                            ? payload?.frames["15m"]
                            : undefined;
                    return (
                    <DualMaChart
                      key={`${ticker}-${tf}`}
                      ticker={ticker}
                      analysis={analyses[tf]}
                      ltfBars={ltfBars}
                      tocEnabled={tocEnabled}
                      showEma={showEma}
                      showMa={showMa}
                      showTwoBHighlight={showTwoBHighlight}
                      zones={nearestZones}
                      showZones={showZones}
                      showVolume={showVolume}
                      showVrvp={showVrvp}
                      vrvpPlacement={vrvpPlacement}
                      vrvpShowVaLines={vrvpShowVaLines}
                      rayVisibility={rayVisibility}
                      showDiff120={showDiff120}
                      isFocused={visibleFrames.length === 1}
                      onToggleFocus={() => handleFocusFrame(tf)}
                      onToggleToc={() => setTocEnabled((v) => !v)}
                      onToggleEma={() => setShowEma((v) => !v)}
                      onToggleMa={() => setShowMa((v) => !v)}
                      onToggleRay={toggleRay}
                      onToggleAllRays={toggleAllRays}
                      onToggleZones={() => setShowZones((v) => !v)}
                      onToggleTwoBHighlight={() => setShowTwoBHighlight((v) => !v)}
                      onToggleVolume={() => setShowVolume((v) => !v)}
                      onToggleVrvp={() => setShowVrvp((v) => !v)}
                      onToggleVrvpPlacement={() => setVrvpPlacement((p) => (p === "Left" ? "Right" : "Left"))}
                      onToggleVrvpVaLines={() => setVrvpShowVaLines((v) => !v)}
                      onToggleDiff120={() => setShowDiff120((v) => !v)}
                      syncedHoverMs={syncedHoverMs}
                      syncedPinnedMs={syncedPinnedMs}
                      onSyncHoverMs={setSyncedHoverMs}
                      onSyncPinMs={setSyncedPinnedMs}
                    />
                    );
                  })
                : null}
          </section>
        </div>
      </main>
    </RequireAccess>
  );
}
