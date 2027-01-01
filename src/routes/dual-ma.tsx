import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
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
  tf?: DualMaTimeframe;
};

function sanitizeTimeframe(raw: unknown): DualMaTimeframe | undefined {
  if (raw === "15m" || raw === "60m" || raw === "1d" || raw === "1wk") return raw;
  return undefined;
}

export const Route = createFileRoute("/dual-ma")({
  validateSearch: (search: Record<string, unknown>): DualMaRouteSearch => {
    const out: DualMaRouteSearch = {};
    if (typeof search.ticker === "string" && search.ticker.trim()) out.ticker = search.ticker;
    if (typeof search.q === "string" && search.q.trim()) out.q = search.q;
    const tf = sanitizeTimeframe(search.tf);
    if (tf) out.tf = tf;
    return out;
  },
  component: DualMaPage,
});

const ALL_TIMEFRAMES: DualMaTimeframe[] = ["15m", "60m", "1d", "1wk"];
const SHORT_FRAME_LABELS: Record<DualMaTimeframe, string> = {
  "15m": "15m",
  "60m": "1h",
  "1d": "D",
  "1wk": "W",
};
const QUICK_TICKERS = ["SPCX", "ANT", "NVDA", "TSLA", "AAPL", "MSFT", "META", "AMZN", "AMD", "TSM", "QQQ", "SPY"] as const;

type ViewMode = "grid" | "single" | "custom";

function sanitizeTicker(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9.-]/g, "");
  return cleaned || "SPCX";
}

function fmtMoney(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function DualMaPage() {
  const routeSearch = Route.useSearch();
  const initialTicker = useMemo(() => {
    const fromUrl = routeSearch.ticker || routeSearch.q || readSearchParam("ticker") || readSearchParam("q");
    return sanitizeTicker(fromUrl || "SPCX");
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

  // Layout controls: default to URL ?tf or Daily (1d) single view; TradingView-style collapsible period menu
  const initialFrame = useMemo<DualMaTimeframe>(() => {
    return routeSearch.tf ?? sanitizeTimeframe(readSearchParam("tf")) ?? "1d";
  }, [routeSearch.tf]);

  const [viewMode, setViewMode] = useState<ViewMode>("single");
  const [focusedFrame, setFocusedFrame] = useState<DualMaTimeframe>(initialFrame);
  const [selectedFrames, setSelectedFrames] = useState<DualMaTimeframe[]>([initialFrame]);

  useEffect(() => {
    if (!routeSearch.tf) return;
    setViewMode("single");
    setFocusedFrame(routeSearch.tf);
    setSelectedFrames([routeSearch.tf]);
  }, [routeSearch.tf]);
  const [periodMenuOpen, setPeriodMenuOpen] = useState<boolean>(false);
  const periodMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!periodMenuOpen) return;
    const onDown = (event: MouseEvent) => {
      if (periodMenuRef.current && !periodMenuRef.current.contains(event.target as Node)) {
        setPeriodMenuOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPeriodMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [periodMenuOpen]);

  // Global indicator toggles (持续拐头线、支撑压力线、2B区间默认关闭，保持盘面清爽)
  const [tocEnabled, setTocEnabled] = useState<boolean>(true);
  const [showEma, setShowEma] = useState<boolean>(true);
  const [showMa, setShowMa] = useState<boolean>(true);
  const [showTwoBHighlight, setShowTwoBHighlight] = useState<boolean>(false);
  const [showZones, setShowZones] = useState<boolean>(false);
  const [showVolume, setShowVolume] = useState<boolean>(true);
  const [showVrvp, setShowVrvp] = useState<boolean>(true);
  const [vrvpPlacement, setVrvpPlacement] = useState<VrvpPlacement>("Left");
  const [vrvpShowVaLines, setVrvpShowVaLines] = useState<boolean>(false);
  const [rayVisibility, setRayVisibility] = useState<DeductionRayVisibility>({
    r20: false,
    r60: false,
    r120: false,
  });
  const [showDiff120, setShowDiff120] = useState<boolean>(true);
  const [showMacd, setShowMacd] = useState<boolean>(true);
  const [subChartOrder, setSubChartOrder] = useState<"diff-first" | "macd-first">("diff-first");
  const loadSeqRef = useRef<number>(0);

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
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setError("");
    try {
      const data = await getDualMaMarketData({ data: { ticker: targetTicker, force } });
      if (seq !== loadSeqRef.current) return;
      setPayload(data);
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      setError(err instanceof Error ? err.message : "行情数据加载失败，请稍后重试");
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    setSyncedHoverMs(null);
    setSyncedPinnedMs(null);
    void loadData(ticker, false);
  }, [loadData, ticker]);

  useEffect(() => {
    replaceUrlSearch({
      ticker,
      tf: viewMode === "single" && focusedFrame !== "1d" ? focusedFrame : null,
    });
  }, [focusedFrame, ticker, viewMode]);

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
    !showVrvp ||
    !showVolume ||
    !showDiff120 ||
    !showMacd;

  const resetAllIndicators = useCallback(() => {
    setTocEnabled(true);
    setShowEma(true);
    setShowMa(true);
    setShowVrvp(true);
    setShowVolume(true);
    setShowDiff120(true);
    setShowMacd(true);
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
        <div className="mx-auto max-w-[1440px] px-3 py-3 sm:px-5 md:py-4">
          {/* Compact TradingView-Style Top Toolbar (Ticker + 15m/1h/D/W Dropdown + View Mode) */}
          <section className="rounded-2xl border border-[#E6E1D6] bg-white px-3.5 py-2.5 shadow-[0_4px_16px_rgba(20,20,19,0.025)]">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              {/* Left cluster: SubNav + Ticker Input + Live Price + TradingView Period Switcher */}
              <div className="flex flex-wrap items-center gap-2">
                <DualMaSubNav active="chart" />
                <span className="hidden h-4 w-px bg-[#E6E1D6] sm:inline-block" />

                <form onSubmit={handleSubmitTicker} className="flex items-center gap-1.5">
                  <TickerLogo ticker={ticker} size="compact" />
                  <div className="relative flex items-center">
                    <input
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value.toUpperCase())}
                      placeholder="代码"
                      autoComplete="off"
                      spellCheck={false}
                      className="h-8 w-24 rounded-lg border border-[#E6E1D6] bg-[#FAF9F5] px-2.5 text-sm font-bold tracking-tight text-[#141413] outline-none transition-colors placeholder:font-normal placeholder:text-[#8A8377] focus:border-[#C6613F] focus:bg-white sm:w-28"
                    />
                  </div>
                  <button
                    type="submit"
                    className="h-8 rounded-lg bg-[#141413] px-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
                  >
                    切换
                  </button>
                </form>

                {latestPrice != null && latestPrice > 0 ? (
                  <span className="rounded-lg border border-[#E6E1D6] bg-[#FAF9F5] px-2 py-1 text-xs font-bold tabular-nums text-[#141413]">
                    {fmtMoney(latestPrice)}
                  </span>
                ) : null}

                <span className="hidden h-4 w-px bg-[#E6E1D6] sm:inline-block" />

                {/* TradingView-style Compact Period Bar: 15m | 1h | D | W + Collapsible Overview Dropdown (v) */}
                <div ref={periodMenuRef} className="relative inline-flex items-center">
                  <div className="inline-flex items-center rounded-lg border border-[#E6E1D6] bg-[#FAF9F5] p-0.5 text-xs">
                    {ALL_TIMEFRAMES.map((tf) => {
                      const isActive =
                        viewMode === "single" ? focusedFrame === tf : visibleFrames.includes(tf);
                      const tocState = analyses?.[tf]?.summary.tocState;
                      const dotColor =
                        tocState === "bull"
                          ? "bg-[#29AB87]"
                          : tocState === "bear"
                            ? "bg-[#453636]"
                            : "bg-[#B2B5BE]";
                      return (
                        <button
                          key={tf}
                          type="button"
                          onClick={() => {
                            setViewMode("single");
                            setFocusedFrame(tf);
                            setSelectedFrames([tf]);
                            setPeriodMenuOpen(false);
                          }}
                          title={`切换到 ${TIMEFRAME_LABELS[tf]}`}
                          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition-colors ${
                            isActive
                              ? "bg-white text-[#141413] shadow-2xs ring-1 ring-[#E6E1D6]"
                              : "text-[#6B665C] hover:text-[#141413]"
                          }`}
                        >
                          <span className={`size-1.5 rounded-full ${dotColor}`} />
                          <span>{SHORT_FRAME_LABELS[tf]}</span>
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => setPeriodMenuOpen((v) => !v)}
                      aria-expanded={periodMenuOpen}
                      title="展开周期收纳面板（查看多周期信号概览 / 自定义多图并列）"
                      className={`ml-0.5 inline-flex items-center gap-1 rounded-md border-l border-[#E6E1D6] px-2 py-1 font-medium transition-colors ${
                        periodMenuOpen
                          ? "bg-[#141413] text-white"
                          : "text-[#6B665C] hover:bg-white hover:text-[#141413]"
                      }`}
                    >
                      <span className="hidden text-[11px] sm:inline">多周期</span>
                      <svg
                        viewBox="0 0 16 16"
                        aria-hidden="true"
                        className={`size-3 transition-transform ${periodMenuOpen ? "rotate-180" : ""}`}
                      >
                        <path
                          d="M4 6l4 4 4-4"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </button>
                  </div>

                  {/* TradingView-style Floating Period & Multi-Timeframe Overview Popover */}
                  {periodMenuOpen ? (
                    <div className="absolute top-full left-0 z-40 mt-1.5 w-[356px] max-w-[calc(100vw-2rem)] rounded-2xl border border-[#E6E1D6] bg-white p-3 shadow-[0_14px_38px_rgba(20,20,19,0.14)]">
                      <div className="flex items-center justify-between gap-2 border-b border-[#F2EFE8] pb-2">
                        <span className="text-xs font-semibold text-[#141413]">周期与多周期概览</span>
                        <div className="inline-flex rounded-lg border border-[#E6E1D6] bg-[#FAF9F5] p-0.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => {
                              setViewMode("single");
                              setSelectedFrames([focusedFrame]);
                            }}
                            className={`rounded-md px-2 py-0.5 font-semibold transition-colors ${
                              viewMode === "single"
                                ? "bg-[#141413] text-white"
                                : "text-[#6B665C] hover:text-[#141413]"
                            }`}
                          >
                            单图
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setViewMode("grid");
                              setSelectedFrames(ALL_TIMEFRAMES);
                            }}
                            className={`rounded-md px-2 py-0.5 font-semibold transition-colors ${
                              viewMode === "grid"
                                ? "bg-[#141413] text-white"
                                : "text-[#6B665C] hover:text-[#141413]"
                            }`}
                          >
                            2×2 并列
                          </button>
                        </div>
                      </div>

                      <div className="mt-2 divide-y divide-[#F2EFE8]">
                        {ALL_TIMEFRAMES.map((tf) => {
                          const item = analyses?.[tf];
                          const s = item?.summary;
                          const isShown = visibleFrames.includes(tf);
                          const isSingleFocused = viewMode === "single" && focusedFrame === tf;
                          return (
                            <div
                              key={tf}
                              className={`flex items-start gap-2 rounded-xl px-2 py-2 transition-colors ${
                                isSingleFocused ? "bg-[#FDF8F5]" : "hover:bg-[#FAF9F5]"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isShown}
                                onChange={() => handleToggleFrameCheck(tf)}
                                title={`勾选同时显示 ${TIMEFRAME_LABELS[tf]}`}
                                className="mt-1 size-3.5 shrink-0 cursor-pointer rounded accent-[#C6613F]"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setViewMode("single");
                                  setFocusedFrame(tf);
                                  setSelectedFrames([tf]);
                                  setPeriodMenuOpen(false);
                                }}
                                className="flex min-w-0 flex-1 flex-col gap-1 text-left"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="flex items-center gap-1.5">
                                    <span className="text-xs font-bold text-[#141413]">
                                      {TIMEFRAME_LABELS[tf]}
                                    </span>
                                    <span className="rounded bg-[#FAF9F5] px-1 py-0.5 font-mono text-[10px] text-[#8A8377]">
                                      {SHORT_FRAME_LABELS[tf]}
                                    </span>
                                    {s?.isWeeklyClusterSuper ? (
                                      <span className="rounded bg-[#FEF3C7] px-1 py-0.5 text-[10px] font-bold text-[#92400E]">
                                        周线密集
                                      </span>
                                    ) : s?.isClustered ? (
                                      <span className="rounded bg-[#FFFBEB] px-1 py-0.5 text-[10px] font-semibold text-[#B45309]">
                                        密集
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
                                    <span className="text-[10.5px] text-[#8A8377]">—</span>
                                  )}
                                </div>

                                {s ? (
                                  <div className="flex flex-wrap items-center gap-1 text-[10.5px]">
                                    {tf !== "15m" && s.twoB ? (
                                      <span className="rounded bg-[#ECFDF5] px-1.5 py-0.5 font-semibold text-[#15803D]">
                                        {s.postFalseBreakoutTwoB ? "假信号后 2B" : "合格 2B"}
                                      </span>
                                    ) : null}
                                    {s.ma20Turn ? (
                                      <span
                                        className={`rounded px-1.5 py-0.5 font-semibold ${
                                          s.ma20Turn === "up"
                                            ? "bg-[#ECFDF5] text-[#15803D]"
                                            : "bg-[#FEF2F2] text-[#B91C1C]"
                                        }`}
                                      >
                                        MA20{s.ma20Turn === "up" ? "↑" : "↓"}
                                      </span>
                                    ) : null}
                                    {s.ma60Turn ? (
                                      <span
                                        className={`rounded px-1.5 py-0.5 font-semibold ${
                                          s.ma60Turn === "up"
                                            ? "bg-[#ECFDF5] text-[#15803D]"
                                            : "bg-[#FEF2F2] text-[#B91C1C]"
                                        }`}
                                      >
                                        MA60{s.ma60Turn === "up" ? "↑" : "↓"}
                                      </span>
                                    ) : null}
                                    {s.divergenceLevel ? (
                                      <span
                                        className={`rounded px-1.5 py-0.5 font-semibold ${
                                          s.divergenceLevel.includes("走强")
                                            ? "bg-[#ECFDF5] text-[#15803D]"
                                            : "bg-[#FEF2F2] text-[#B91C1C]"
                                        }`}
                                      >
                                        {s.divergenceLevel}
                                      </span>
                                    ) : null}
                                    <span className="ml-auto tabular-nums text-[#8A8377]">
                                      离散 {s.maSpreadPct != null ? `${s.maSpreadPct.toFixed(1)}%` : "—"}
                                      {(tf === "1d" || tf === "1wk") && s.diff120 != null
                                        ? ` · DIFF ${s.diff120 >= 0 ? "+" : ""}${s.diff120.toFixed(1)}%`
                                        : ""}
                                    </span>
                                  </div>
                                ) : null}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Right cluster: Quick 2x2 toggle + Reset Indicators + Refresh */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    if (viewMode === "grid") {
                      setViewMode("single");
                      setSelectedFrames([focusedFrame]);
                    } else {
                      setViewMode("grid");
                      setSelectedFrames(ALL_TIMEFRAMES);
                    }
                  }}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    viewMode === "grid"
                      ? "border-[#141413] bg-[#141413] text-white"
                      : "border-[#E6E1D6] bg-[#FAF9F5] text-[#6B665C] hover:border-[#C6613F]/50 hover:text-[#141413]"
                  }`}
                >
                  {viewMode === "grid" ? "单图" : "2×2 并列"}
                </button>

                {anyIndicatorHidden ? (
                  <button
                    type="button"
                    onClick={resetAllIndicators}
                    className="rounded-lg border border-[#E6E1D6] bg-[#FAF9F5] px-2.5 py-1.5 text-xs font-semibold text-[#6B665C] transition-colors hover:border-[#C6613F]/50 hover:text-[#C6613F]"
                  >
                    恢复指标
                  </button>
                ) : null}

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void loadData(ticker, true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E6E1D6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#141413] transition-colors hover:border-[#C6613F]/50 hover:text-[#C6613F] disabled:opacity-50"
                >
                  {loading ? "加载中…" : "刷新"}
                </button>
              </div>
            </div>

            {/* Compact Row 2: Quick Tickers + Nearest Pressure/Support Glance */}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#F2EFE8] pt-2">
              <div className="flex flex-wrap items-center gap-1">
                {QUICK_TICKERS.map((sym) => {
                  const active = ticker === sym;
                  return (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => handleSelectQuickTicker(sym)}
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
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

              {nearestZones.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  {nearestResZone ? (
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#FECDD3] bg-[#FFF1F2]/75 px-2 py-0.5 tabular-nums">
                      <span className="font-semibold text-[#BE123C]">
                        {nearestResZone.current ? "当前压力" : "最近压力"}
                      </span>
                      <span className="font-bold text-[#141413]">
                        {nearestResZone.lowText}–{nearestResZone.highText}
                      </span>
                      {nearestResZone.strength ? (
                        <span className="text-[10px] font-bold text-[#BE123C]">
                          {nearestResZone.strength}
                        </span>
                      ) : null}
                    </span>
                  ) : null}
                  {nearestSupZone ? (
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#A7F3D0] bg-[#ECFDF5]/80 px-2 py-0.5 tabular-nums">
                      <span className="font-semibold text-[#047857]">
                        {nearestSupZone.current ? "当前支撑" : "最近支撑"}
                      </span>
                      <span className="font-bold text-[#141413]">
                        {nearestSupZone.lowText}–{nearestSupZone.highText}
                      </span>
                      {nearestSupZone.strength ? (
                        <span className="text-[10px] font-bold text-[#047857]">
                          {nearestSupZone.strength}
                        </span>
                      ) : null}
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
          </section>

          {/* Error Banner */}
          {error ? (
            <div className="mt-3 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">
              {error}
            </div>
          ) : null}

          {/* Main Chart Grid (1-col when 1 chart visible, 2-col for 2..4 charts) */}
          <section
            className={`mt-3 grid gap-3 ${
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
                    const activeTicker = payload?.ticker ?? ticker;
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
                      key={`${activeTicker}-${tf}`}
                      ticker={activeTicker}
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
                      showMacd={showMacd}
                      subChartOrder={subChartOrder}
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
                      onToggleMacd={() => setShowMacd((v) => !v)}
                      onSwapSubCharts={() =>
                        setSubChartOrder((prev) => (prev === "diff-first" ? "macd-first" : "diff-first"))
                      }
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
