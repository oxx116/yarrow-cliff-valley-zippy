import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  createChart,
  type IChartApi,
  type LogicalRange,
  type Time,
} from "lightweight-charts";
import { AiCommentaryPanel } from "@/components/ai-commentary-panel";
import { DailyKlineSplitView } from "@/components/daily-kline-split-view";
import type { StockFundamentalsInput } from "@/lib/ai-commentary-core";
import type { Zone } from "@/lib/brief";
import {
  VOLUME_PROFILE_SCHEMA_VERSION,
  getDailyVolumeProfile,
  type DailyVolumeProfile,
  type DailyVolumeProfileResponse,
  type DailyWatchBar,
} from "@/lib/volume-profile";
import {
  DailyVolumeProfilePrimitive,
  type VolumeProfileDisplayMode,
} from "@/lib/volume-profile-primitive";

type RangePreset = "1M" | "3M" | "6M" | "1Y" | "ALL";

const RANGE_BARS: Record<RangePreset, number | null> = {
  "1M": 22,
  "3M": 55,
  "6M": 126,
  "1Y": 252,
  ALL: null,
};

function formatVolume(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "0";
  if (value >= 1e8) return `${(value / 1e8).toFixed(2)} 亿`;
  if (value >= 1e4) return `${(value / 1e4).toFixed(1)} 万`;
  return value.toLocaleString("en-US");
}

function formatPct(ratio: number) {
  if (!Number.isFinite(ratio) || ratio <= 0) return "0.0%";
  return `${(ratio * 100).toFixed(1)}%`;
}

function timeToDateKey(time: Time | undefined): string | null {
  if (!time) return null;
  if (typeof time === "string") return time;
  if (typeof time === "object" && "year" in time && "month" in time && "day" in time) {
    return `${String(time.year).padStart(4, "0")}-${String(time.month).padStart(2, "0")}-${String(time.day).padStart(2, "0")}`;
  }
  return null;
}

function precisionBadge(profile: DailyVolumeProfile | undefined) {
  if (!profile) {
    return {
      label: "暂无分时数据",
      tone: "bg-[#F2EFE8] text-[#8A8377]",
    };
  }
  if (profile.sourceInterval === "5m") {
    return {
      label: "5m 分时分布",
      tone: "bg-[#EAF4EE] text-[#2D6A4F]",
    };
  }
  if (profile.sourceInterval === "15m") {
    return {
      label: "15m 分时分布",
      tone: "bg-[#EAF4EE] text-[#2D6A4F]",
    };
  }
  return {
    label: "1h 小时聚合",
    tone: "bg-[#EBF2F7] text-[#3D6F8F]",
  };
}

function applyVisiblePreset(chart: IChartApi, totalBars: number, preset: RangePreset) {
  if (totalBars === 0) return;
  const count = RANGE_BARS[preset];
  if (count == null || totalBars <= count) {
    chart.timeScale().fitContent();
    return;
  }
  chart.timeScale().setVisibleLogicalRange({
    from: Math.max(0, totalBars - count),
    to: totalBars + 3.5,
  });
}

export function DailyKlineWatchCard({
  ticker,
  support = [],
  resistance = [],
  fundamentals,
}: {
  ticker: string;
  support?: Zone[];
  resistance?: Zone[];
  fundamentals?: StockFundamentalsInput;
}) {
  const [payload, setPayload] = useState<DailyVolumeProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [mode, setMode] = useState<VolumeProfileDisplayMode>("focus");
  const [range, setRange] = useState<RangePreset>("3M");

  // Strict 2-state interaction model:
  // - Hovered preview (lockedDate === null, driven by hoverState)
  // - Locked inspection (lockedDate !== null, ignores crosshair hover, card draggable & copyable)
  const [lockedDate, setLockedDate] = useState<string | null>(null);
  const [hoverState, setHoverState] = useState<{
    date: string;
    x: number;
    y: number;
    width: number;
  } | null>(null);
  const [cardPos, setCardPos] = useState<{ x: number; y: number } | null>(null);
  const [isDraggingCard, setIsDraggingCard] = useState(false);

  const [detailDate, setDetailDate] = useState<string | null>(null);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const floatingCardRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const primitiveRef = useRef<DailyVolumeProfilePrimitive | null>(null);

  const modeRef = useRef<VolumeProfileDisplayMode>(mode);
  const lockedDateRef = useRef<string | null>(lockedDate);
  const rangeRef = useRef<RangePreset>(range);
  const lastCrosshairDateRef = useRef<string | null>(null);
  const savedRangeRef = useRef<LogicalRange | null>(null);

  modeRef.current = mode;
  lockedDateRef.current = lockedDate;
  rangeRef.current = range;

  const isSplitView = detailDate !== null;
  const isLocked = lockedDate !== null;

  const unlockCard = useCallback(() => {
    lockedDateRef.current = null;
    setLockedDate(null);
    setHoverState(null);
    setCardPos(null);
    primitiveRef.current?.setPinnedDate(null);
    primitiveRef.current?.setHoveredDate(null);
  }, []);

  const enterSplitView = useCallback((dateKey: string) => {
    const currentRange = chartRef.current?.timeScale().getVisibleLogicalRange();
    if (currentRange) savedRangeRef.current = currentRange;
    setHoverState(null);
    setDetailDate(dateKey);
  }, []);

  const exitSplitView = useCallback(() => {
    setDetailDate(null);
  }, []);

  // Fetch data (includes schema version so HMR or backend updates always fetch fresh segmented POC data)
  useEffect(() => {
    if (!ticker) return;
    let alive = true;
    setLoading(true);
    setError(null);
    setPayload(null);
    lockedDateRef.current = null;
    setLockedDate(null);
    setDetailDate(null);
    setHoverState(null);
    setCardPos(null);
    savedRangeRef.current = null;
    lastCrosshairDateRef.current = null;

    void getDailyVolumeProfile({ data: { ticker, v: VOLUME_PROFILE_SCHEMA_VERSION } })
      .then((res) => {
        if (!alive) return;
        setPayload(res);
        setLoading(false);
      })
      .catch((err) => {
        if (!alive) return;
        setError(err instanceof Error ? err.message : "加载日K观察数据失败");
        setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [ticker]);

  // Defensive HMR guard: if an older in-memory payload survived Fast Refresh, refetch immediately
  useEffect(() => {
    if (!ticker || !payload || payload.version === VOLUME_PROFILE_SCHEMA_VERSION) return;
    let alive = true;
    void getDailyVolumeProfile({ data: { ticker, v: VOLUME_PROFILE_SCHEMA_VERSION } }).then((res) => {
      if (alive) setPayload(res);
    });
    return () => {
      alive = false;
    };
  }, [payload, ticker]);

  const barMap = useMemo(() => {
    const map = new Map<string, { bar: DailyWatchBar; prevClose: number | null }>();
    if (!payload) return map;
    for (let i = 0; i < payload.bars.length; i += 1) {
      map.set(payload.bars[i].date, {
        bar: payload.bars[i],
        prevClose: i > 0 ? payload.bars[i - 1].c : null,
      });
    }
    return map;
  }, [payload]);

  const barMapRef = useRef(barMap);
  barMapRef.current = barMap;

  // Build / rebuild main multi-day chart whenever payload changes or returning from split view
  useEffect(() => {
    const el = containerRef.current;
    if (isSplitView || !el || !payload || payload.bars.length === 0) return;

    const chart = createChart(el, {
      width: Math.max(100, el.clientWidth),
      height: Math.max(300, el.clientHeight || 400),
      layout: {
        background: { type: ColorType.Solid, color: "#FFFFFF" },
        textColor: "#6B665C",
        fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif',
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: "rgba(230, 225, 214, 0.55)" },
        horzLines: { color: "rgba(230, 225, 214, 0.55)" },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: "rgba(138, 131, 119, 0.45)",
          width: 1,
          labelBackgroundColor: "#3A3832",
        },
        horzLine: {
          color: "rgba(138, 131, 119, 0.45)",
          width: 1,
          labelBackgroundColor: "#3A3832",
        },
      },
      rightPriceScale: {
        borderColor: "#E6E1D6",
        scaleMargins: { top: 0.08, bottom: 0.24 },
      },
      timeScale: {
        borderColor: "#E6E1D6",
        rightOffset: 4,
        barSpacing: 12,
        minBarSpacing: 3,
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: false,
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true,
      },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#1d7a45",
      downColor: "#c41e16",
      borderVisible: false,
      wickUpColor: "#1d7a45",
      wickDownColor: "#c41e16",
      priceLineVisible: true,
      priceLineColor: "rgba(138, 131, 119, 0.45)",
    });

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "daily-vol",
      lastValueVisible: false,
      priceLineVisible: false,
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });

    candleSeries.setData(
      payload.bars.map((b) => ({
        time: b.date as Time,
        open: b.o,
        high: b.h,
        low: b.l,
        close: b.c,
      })),
    );

    volumeSeries.setData(
      payload.bars.map((b) => ({
        time: b.date as Time,
        value: b.v,
        color: b.c >= b.o ? "rgba(29, 122, 69, 0.24)" : "rgba(196, 30, 22, 0.24)",
      })),
    );

    const primitive = new DailyVolumeProfilePrimitive();
    primitive.setData(
      payload.bars.map((b) => b.date),
      payload.profiles,
    );
    primitive.setMode(modeRef.current);
    primitive.setPinnedDate(lockedDateRef.current);
    candleSeries.attachPrimitive(primitive);

    chartRef.current = chart;
    primitiveRef.current = primitive;

    if (savedRangeRef.current) {
      chart.timeScale().setVisibleLogicalRange(savedRangeRef.current);
    } else {
      applyVisiblePreset(chart, payload.bars.length, rangeRef.current);
    }

    // Track pointer drag distance so panning/dragging the chart never triggers click-unlock
    let pointerDown: { x: number; y: number } | null = null;
    let wasDrag = false;

    const handlePointerDown = (event: PointerEvent) => {
      if (floatingCardRef.current?.contains(event.target as Node)) return;
      pointerDown = { x: event.clientX, y: event.clientY };
      wasDrag = false;
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!pointerDown) return;
      if (Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) > 5) {
        wasDrag = true;
      }
    };

    const handlePointerUp = () => {
      pointerDown = null;
    };

    const handleMouseLeave = () => {
      if (lockedDateRef.current !== null) return;
      primitive.setHoveredDate(null);
      setHoverState(null);
    };

    el.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    el.addEventListener("mouseleave", handleMouseLeave);

    // Crosshair hover preview (STRICTLY ignored for card/profile when lockedDate !== null)
    chart.subscribeCrosshairMove((param) => {
      if (!param.point || !param.time || param.point.x < 0 || param.point.y < 0) {
        lastCrosshairDateRef.current = null;
        if (lockedDateRef.current === null) {
          primitive.setHoveredDate(null);
          setHoverState(null);
        }
        return;
      }
      const dateKey = timeToDateKey(param.time);
      lastCrosshairDateRef.current = dateKey;

      // When locked, keep card content & Volume Profile completely frozen
      if (lockedDateRef.current !== null) return;

      if (!dateKey) {
        primitive.setHoveredDate(null);
        setHoverState(null);
        return;
      }
      primitive.setHoveredDate(dateKey);
      setHoverState({
        date: dateKey,
        x: param.point.x,
        y: param.point.y,
        width: el.clientWidth,
      });
    });

    // Click state transitions:
    // - Hit a valid K-line body/wick -> lock (or switch lock to the new K-line)
    // - Click empty chart background (excluding drag release) -> unlock & hide card + profile
    chart.subscribeClick((param) => {
      if (wasDrag) {
        wasDrag = false;
        return;
      }

      const hitDate = (() => {
        if (!param.point || !param.time) return null;
        const dateKey = timeToDateKey(param.time);
        if (!dateKey) return null;
        const entry = barMapRef.current.get(dateKey);
        if (!entry) return null;

        const candleX = chart.timeScale().timeToCoordinate(dateKey as Time);
        if (candleX === null) return null;
        const barSpacing = chart.timeScale().options().barSpacing || 10;
        const hitHalfX = Math.max(8, Math.min(barSpacing * 0.55, 22));
        if (Math.abs(param.point.x - candleX) > hitHalfX) return null;

        const yHigh = candleSeries.priceToCoordinate(entry.bar.h);
        const yLow = candleSeries.priceToCoordinate(entry.bar.l);
        if (yHigh === null || yLow === null) return null;
        const minY = Math.min(yHigh, yLow) - 12;
        const maxY = Math.max(yHigh, yLow) + 12;
        if (param.point.y < minY || param.point.y > maxY) return null;

        return dateKey;
      })();

      if (hitDate) {
        lastCrosshairDateRef.current = hitDate;
        lockedDateRef.current = hitDate;
        setLockedDate(hitDate);
        setHoverState(null);
        primitive.setHoveredDate(null);
        primitive.setPinnedDate(hitDate);
        setCardPos((prev) => prev ?? { x: 12, y: 12 });
        return;
      }

      // Clicked blank background outside candle body/wick
      if (lockedDateRef.current !== null) {
        unlockCard();
      }
    });

    // Double-click detection on chart container using crosshair date + coordinateToLogical fallback
    const handleDblClick = (event: MouseEvent) => {
      if (floatingCardRef.current?.contains(event.target as Node)) return;
      let targetDate = lastCrosshairDateRef.current;
      if (!targetDate) {
        const rect = el.getBoundingClientRect();
        const logical = chart.timeScale().coordinateToLogical(event.clientX - rect.left);
        if (logical != null) {
          const idx = Math.min(payload.bars.length - 1, Math.max(0, Math.round(logical)));
          targetDate = payload.bars[idx]?.date ?? null;
        }
      }
      if (!targetDate) return;
      enterSplitView(targetDate);
    };
    el.addEventListener("dblclick", handleDblClick);

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const width = Math.floor(entry.contentRect.width);
        const height = Math.floor(entry.contentRect.height);
        if (width > 0 && height > 0) chart.applyOptions({ width, height });
      }
    });
    observer.observe(el);

    return () => {
      el.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      el.removeEventListener("mouseleave", handleMouseLeave);
      el.removeEventListener("dblclick", handleDblClick);
      observer.disconnect();
      chart.remove();
      chartRef.current = null;
      primitiveRef.current = null;
    };
  }, [enterSplitView, isSplitView, payload, unlockCard]);

  // Sync display mode without recreating chart
  useEffect(() => {
    primitiveRef.current?.setMode(mode);
  }, [mode]);

  // Sync locked date without recreating chart
  useEffect(() => {
    primitiveRef.current?.setPinnedDate(lockedDate);
    if (lockedDate !== null) {
      primitiveRef.current?.setHoveredDate(null);
    }
  }, [lockedDate]);

  // Title-bar drag handler for the locked floating card
  const handleCardTitlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!isLocked) return;
      // Do not initiate drag if clicking the close button
      if ((event.target as HTMLElement).closest("button")) return;
      event.preventDefault();
      event.stopPropagation();

      const viewport = viewportRef.current;
      const card = floatingCardRef.current;
      if (!viewport || !card) return;

      const startClientX = event.clientX;
      const startClientY = event.clientY;
      const startPos = cardPos ?? { x: 12, y: 12 };
      const maxX = Math.max(8, viewport.clientWidth - card.offsetWidth - 8);
      const maxY = Math.max(8, viewport.clientHeight - card.offsetHeight - 8);

      setIsDraggingCard(true);

      const onMove = (moveEvent: PointerEvent) => {
        const nextX = Math.min(maxX, Math.max(8, startPos.x + (moveEvent.clientX - startClientX)));
        const nextY = Math.min(maxY, Math.max(8, startPos.y + (moveEvent.clientY - startClientY)));
        setCardPos({ x: Math.round(nextX), y: Math.round(nextY) });
      };

      const onUp = () => {
        setIsDraggingCard(false);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [cardPos, isLocked],
  );

  // Sync range preset without recreating chart
  const handleSelectRange = (nextRange: RangePreset) => {
    setRange(nextRange);
    savedRangeRef.current = null;
    if (chartRef.current && payload) {
      applyVisiblePreset(chartRef.current, payload.bars.length, nextRange);
    }
  };

  // Floating card shows locked date exclusively when locked, else hovered preview date
  const floatingDate = lockedDate ?? hoverState?.date ?? null;
  const floatingEntry = floatingDate ? barMap.get(floatingDate) : undefined;
  const floatingProfile = floatingDate ? payload?.profiles[floatingDate] : undefined;

  // Bottom inspector bar shows locked -> hovered -> latest settled trading day
  const activeDate = lockedDate ?? hoverState?.date ?? payload?.settledThrough ?? null;
  const activeEntry = activeDate ? barMap.get(activeDate) : undefined;
  const activeProfile = activeDate ? payload?.profiles[activeDate] : undefined;

  // Right-side AI Commentary defaults to latest settled day, and auto-syncs when user clicks & locks a historical K-line
  const aiTargetDate = lockedDate ?? payload?.settledThrough ?? null;

  const hoverTooltipOnLeft = hoverState ? hoverState.x > hoverState.width * 0.52 : true;

  return (
    <article className="mt-4 rounded-2xl border border-[#E6E1D6] bg-[#FAF9F5] px-4 py-4 sm:px-5 sm:py-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-base font-bold text-[#141413]">日K观察</h4>
            <span className="rounded-full bg-[#EFECE4] px-2 py-0.5 text-[11px] font-semibold text-[#544F46]">
              日内成交量分布 · AI 盘面快评
            </span>
            {payload?.waitingClose30 ? (
              <span className="rounded-full bg-[#FDF3E3] px-2 py-0.5 text-[11px] font-semibold text-[#8A6200]">
                待今日收盘30分钟后（ET 16:30）更新
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-xs text-[#8A8377]">
            每个交易日收盘 30 分钟后（美东 16:30）更新。
            {payload?.settledThrough ? `当前已结算至 ET ${payload.settledThrough}` : ""}
            {payload ? ` · 近 60 日 5m / 730 日内 1h / 超 730 日自动降级` : ""}
          </p>
        </div>

        {!isSplitView ? (
          <span className="text-[11px] font-medium text-[#7A7469]">
            单击 K 线锁定并同步右侧 AI 分析 · 双击进入当日分时
          </span>
        ) : null}
      </div>

      {isSplitView && payload && detailDate ? (
        <DailyKlineSplitView
          ticker={ticker}
          bars={payload.bars}
          profiles={payload.profiles}
          selectedDate={detailDate}
          onSelectDate={setDetailDate}
          onBack={exitSplitView}
        />
      ) : (
        /* 50% / 50% Strictly Equal-Height Two-Column Split Layout (gap: 16px) */
        <div className="mt-3.5 grid items-stretch gap-4 lg:grid-cols-2">
          {/* LEFT COLUMN (50%): Daily K-line + Volume Profile Chart Card */}
          <div className="flex h-full min-w-0 flex-col rounded-2xl border border-[#E6E1D6] bg-white p-3.5 shadow-[0_2px_10px_rgba(20,20,19,0.03)]">
            {/* Left Toolbar: Mode Switcher + Range Presets */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE4] pb-2.5">
              <div className="inline-flex rounded-xl border border-[#E6E1D6] bg-[#FAF9F5] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setMode("focus")}
                  className={`rounded-lg px-2 py-1 font-medium transition-colors ${
                    mode === "focus"
                      ? "bg-[#141413] text-white"
                      : "text-[#6B665C] hover:text-[#141413]"
                  }`}
                >
                  悬停/点击聚焦
                </button>
                <button
                  type="button"
                  onClick={() => setMode("multi")}
                  className={`rounded-lg px-2 py-1 font-medium transition-colors ${
                    mode === "multi"
                      ? "bg-[#141413] text-white"
                      : "text-[#6B665C] hover:text-[#141413]"
                  }`}
                >
                  近 10 日叠加
                </button>
              </div>

              <div className="inline-flex rounded-xl border border-[#E6E1D6] bg-[#FAF9F5] p-0.5 text-[11px] tabular-nums">
                {(["1M", "3M", "6M", "1Y", "ALL"] as RangePreset[]).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleSelectRange(preset)}
                    className={`rounded-lg px-2 py-1 font-medium transition-colors ${
                      range === preset
                        ? "bg-white text-[#141413] shadow-2xs"
                        : "text-[#8A8377] hover:text-[#141413]"
                    }`}
                  >
                    {preset === "ALL" ? "3Y" : preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Compact Legend */}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 text-[10.5px] text-[#7A7469]">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-2 w-3 rounded-[2px] border border-[#3D6F8F]/60 bg-[#3D6F8F]/35" />
                  价格量能
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-2 w-3 rounded-[2px] border border-[#A64425] bg-[#C6613F]/85" />
                  POC 密集区
                </span>
              </div>
              <span className="text-[10px] text-[#9A9386]">点空白取消锁定 · 双击看分时</span>
            </div>

            {/* Chart Viewport */}
            <div
              ref={viewportRef}
              className="relative mt-2 min-h-[380px] flex-1 overflow-hidden rounded-xl border border-[#EFECE4] bg-white"
            >
              {loading ? (
                <div className="flex h-[380px] items-center justify-center text-sm text-[#8A8377]">
                  正在拉取日K与分时成交量分布…
                </div>
              ) : error ? (
                <div className="flex h-[380px] items-center justify-center px-4 text-center text-sm text-[#B83B2E]">
                  {error}
                </div>
              ) : !payload || payload.bars.length === 0 ? (
                <div className="flex h-[380px] items-center justify-center text-sm text-[#8A8377]">
                  暂无已结算的日K数据
                </div>
              ) : (
                <>
                  <div ref={containerRef} className="h-full min-h-[380px] w-full" />

                  {/* Floating Info Card: Hover Preview vs Locked Draggable Card */}
                  {floatingEntry ? (
                    <div
                      ref={floatingCardRef}
                      onClick={(e) => e.stopPropagation()}
                      onDoubleClick={(e) => e.stopPropagation()}
                      className={`absolute w-[238px] rounded-xl border bg-white/96 p-2.5 backdrop-blur-xs transition-shadow ${
                        isLocked
                          ? "pointer-events-auto z-30 select-text border-[#C6613F]/45 shadow-[0_12px_30px_rgba(20,20,19,0.14)]"
                          : "pointer-events-none z-20 border-[#E6E1D6] shadow-[0_8px_24px_rgba(20,20,19,0.10)]"
                      }`}
                      style={
                        isLocked
                          ? {
                              left: cardPos?.x ?? 10,
                              top: cardPos?.y ?? 10,
                            }
                          : {
                              top: 10,
                              left: hoverTooltipOnLeft ? 10 : undefined,
                              right: hoverTooltipOnLeft ? undefined : 56,
                            }
                      }
                    >
                      {/* Card Header / Drag Handle */}
                      <div
                        onPointerDown={handleCardTitlePointerDown}
                        className={`flex items-center justify-between gap-1 border-b border-[#EFECE4] pb-1.5 ${
                          isLocked
                            ? isDraggingCard
                              ? "cursor-grabbing select-none"
                              : "cursor-grab select-none"
                            : ""
                        }`}
                        title={isLocked ? "按住标题栏可自由拖动卡片位置" : undefined}
                      >
                        <div className="flex items-center gap-1">
                          {isLocked ? (
                            <span
                              className="inline-flex flex-col gap-[2px] text-[#B5AEA1]"
                              aria-hidden="true"
                            >
                              <span className="flex gap-[2px]">
                                <span className="size-[2.5px] rounded-full bg-current" />
                                <span className="size-[2.5px] rounded-full bg-current" />
                              </span>
                              <span className="flex gap-[2px]">
                                <span className="size-[2.5px] rounded-full bg-current" />
                                <span className="size-[2.5px] rounded-full bg-current" />
                              </span>
                              <span className="flex gap-[2px]">
                                <span className="size-[2.5px] rounded-full bg-current" />
                                <span className="size-[2.5px] rounded-full bg-current" />
                              </span>
                            </span>
                          ) : null}
                          <span className="text-[11px] font-bold tabular-nums text-[#141413]">
                            ET {floatingEntry.bar.date}
                          </span>
                          {isLocked ? (
                            <span className="rounded bg-[#FDF5F1] px-1 py-0.25 text-[9px] font-semibold text-[#C6613F]">
                              已锁
                            </span>
                          ) : null}
                        </div>

                        <div className="flex items-center gap-1">
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold ${precisionBadge(floatingProfile).tone}`}
                          >
                            {precisionBadge(floatingProfile).label}
                          </span>
                          {isLocked ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                unlockCard();
                              }}
                              aria-label="关闭锁定卡片"
                              title="关闭并取消锁定"
                              className="inline-flex size-5 items-center justify-center rounded-md text-xs font-bold text-[#8A8377] transition-colors hover:bg-[#F2EFE8] hover:text-[#141413]"
                            >
                              ×
                            </button>
                          ) : null}
                        </div>
                      </div>

                      <div className="mt-1.5 grid grid-cols-2 gap-x-2.5 gap-y-0.5 text-[10.5px] tabular-nums">
                        <div className="flex justify-between">
                          <span className="text-[#8A8377]">开</span>
                          <span className="font-medium text-[#141413]">
                            {floatingEntry.bar.o.toFixed(2)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#8A8377]">收</span>
                          <span
                            className={`font-semibold ${
                              floatingEntry.bar.c >= floatingEntry.bar.o
                                ? "text-[#1d7a45]"
                                : "text-[#c41e16]"
                            }`}
                          >
                            {floatingEntry.bar.c.toFixed(2)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#8A8377]">高</span>
                          <span className="font-medium text-[#141413]">
                            {floatingEntry.bar.h.toFixed(2)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#8A8377]">低</span>
                          <span className="font-medium text-[#141413]">
                            {floatingEntry.bar.l.toFixed(2)}
                          </span>
                        </div>
                      </div>

                      <div className="mt-1.5 flex items-center justify-between border-t border-[#EFECE4] pt-1.5 text-[10.5px] tabular-nums">
                        <span className="text-[#6B665C]">当日总成交量</span>
                        <span className="font-semibold text-[#141413]">
                          {formatVolume(floatingEntry.bar.v || floatingProfile?.totalVolume || 0)}
                        </span>
                      </div>

                      {floatingProfile ? (
                        <>
                          <div className="mt-1.5 rounded-lg bg-[#FDF5F1] px-2 py-1 text-[10.5px] tabular-nums">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-[#C6613F]">POC 密集价</span>
                              <span className="font-bold text-[#141413]">
                                ${floatingProfile.pocPrice.toFixed(2)}
                              </span>
                            </div>
                            <div className="mt-0.5 flex items-center justify-between text-[9.5px] text-[#7A7469]">
                              <span>
                                {floatingProfile.pocLow.toFixed(2)}–{floatingProfile.pocHigh.toFixed(2)}
                              </span>
                              <span>占 {formatPct(floatingProfile.pocShare)}</span>
                            </div>
                          </div>

                          <div className="mt-1.5 space-y-1.5 border-t border-[#EFECE4] pt-1.5 text-[9.5px] tabular-nums">
                            <p className="font-semibold text-[#6B665C]">分时段成交量分布 (ET)</p>
                            {(
                              [
                                {
                                  label: "早盘 09:30-11:30",
                                  value: floatingProfile.sessions.morning,
                                  poc: floatingProfile.sessions.morningPoc,
                                  color: "bg-[#2D6A4F]",
                                  pocTone: "text-[#2D6A4F]",
                                },
                                {
                                  label: "午盘 11:30-14:30",
                                  value: floatingProfile.sessions.midday,
                                  poc: floatingProfile.sessions.middayPoc,
                                  color: "bg-[#3D6F8F]",
                                  pocTone: "text-[#3D6F8F]",
                                },
                                {
                                  label: "尾盘 14:30-16:00",
                                  value: floatingProfile.sessions.closing,
                                  poc: floatingProfile.sessions.afternoonPoc,
                                  color: "bg-[#C6613F]",
                                  pocTone: "text-[#C6613F]",
                                },
                              ] as const
                            ).map((seg) => {
                              const share =
                                floatingProfile.sessions.total > 0
                                  ? seg.value / floatingProfile.sessions.total
                                  : 0;
                              const hasPoc = seg.poc != null && Number.isFinite(seg.poc);
                              return (
                                <div key={seg.label}>
                                  <div className="flex items-center justify-between text-[#544F46]">
                                    <span>{seg.label}</span>
                                    <span>
                                      {formatVolume(seg.value)} ({formatPct(share)})
                                    </span>
                                  </div>
                                  <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-[#EFECE4]">
                                    <div
                                      className={`h-full rounded-full ${seg.color}`}
                                      style={{
                                        width: `${Math.min(100, Math.max(0, share * 100))}%`,
                                      }}
                                    />
                                  </div>
                                  <div className="mt-0.5 flex items-center justify-between text-[9px] leading-tight">
                                    <span className="text-[#9A9386]">成交最多价格</span>
                                    <span
                                      className={`font-semibold ${
                                        hasPoc ? seg.pocTone : "text-[#9A9386]"
                                      }`}
                                    >
                                      {hasPoc ? `POC $${seg.poc!.toFixed(2)}` : "--"}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </>
                      ) : (
                        <p className="mt-1.5 rounded-lg bg-[#F7F4EE] px-2 py-1 text-[9.5px] leading-4 text-[#8A8377]">
                          超出 Yahoo Finance 730 天分时回溯上限或暂无分时明细。
                        </p>
                      )}

                      {isLocked ? (
                        <p className="mt-1.5 border-t border-[#EFECE4] pt-1 text-[9px] text-[#9A9386]">
                          可拖标题栏 · 点空白关闭 · 点他日切换
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </>
              )}
            </div>

            {/* Compact Bottom Inspector Strip inside Left Column */}
            {!loading && !error && activeEntry ? (
              <div className="mt-2.5 rounded-xl border border-[#EFECE4] bg-[#FAF9F5] px-3 py-2">
                <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold tabular-nums text-[#141413]">
                      ET {activeEntry.bar.date}
                    </span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold ${precisionBadge(activeProfile).tone}`}
                    >
                      {precisionBadge(activeProfile).label}
                    </span>
                    {lockedDate && lockedDate === activeEntry.bar.date ? (
                      <button
                        type="button"
                        onClick={unlockCard}
                        className="rounded-full border border-[#C6613F]/40 bg-[#FDF5F1] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#C6613F] hover:bg-[#FCE9DF]"
                      >
                        已锁定 ×
                      </button>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => enterSplitView(activeEntry.bar.date)}
                    className="rounded-full border border-[#E6E1D6] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#141413] transition-colors hover:border-[#141413] hover:bg-[#141413] hover:text-white"
                  >
                    查看当日分时 →
                  </button>
                </div>

                <div className="mt-2 grid grid-cols-3 gap-2 text-[11px] tabular-nums">
                  <div>
                    <span className="block text-[9.5px] text-[#8A8377]">收盘 / 涨跌</span>
                    <span className="font-semibold text-[#141413]">
                      {activeEntry.bar.c.toFixed(2)}
                      {activeEntry.prevClose && activeEntry.prevClose > 0 ? (
                        <span
                          className={`ml-1 text-[10px] ${
                            activeEntry.bar.c >= activeEntry.prevClose
                              ? "text-[#1d7a45]"
                              : "text-[#c41e16]"
                          }`}
                        >
                          {activeEntry.bar.c >= activeEntry.prevClose ? "+" : ""}
                          {(
                            ((activeEntry.bar.c - activeEntry.prevClose) / activeEntry.prevClose) *
                            100
                          ).toFixed(2)}
                          %
                        </span>
                      ) : null}
                    </span>
                  </div>

                  <div>
                    <span className="block text-[9.5px] text-[#8A8377]">当日总成交量</span>
                    <span className="font-semibold text-[#141413]">
                      {formatVolume(activeEntry.bar.v || activeProfile?.totalVolume || 0)}
                    </span>
                  </div>

                  <div>
                    <span className="block text-[9.5px] text-[#8A8377]">POC 密集价位</span>
                    {activeProfile ? (
                      <span className="font-semibold text-[#C6613F]">
                        ${activeProfile.pocPrice.toFixed(2)}{" "}
                        <span className="text-[9.5px] font-normal text-[#7A7469]">
                          ({formatPct(activeProfile.pocShare)})
                        </span>
                      </span>
                    ) : (
                      <span className="text-[10px] text-[#9A9386]">暂无分时</span>
                    )}
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          {/* RIGHT COLUMN (50%): AI Market Structure & Volume-Price Commentary Panel */}
          <AiCommentaryPanel
            ticker={ticker}
            targetDate={aiTargetDate}
            isLockedDate={isLocked}
            bars={payload?.bars ?? []}
            profiles={payload?.profiles ?? {}}
            support={support}
            resistance={resistance}
            fundamentals={fundamentals}
            onOpenSplitView={enterSplitView}
          />
        </div>
      )}
    </article>
  );
}
