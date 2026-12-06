import { useEffect, useMemo, useRef, useState } from "react";
import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import {
  buildDayVolumeProfile,
  computeClosingAuctionFlow,
  computeIntradaySessions,
  getDayIntradayDetail,
  type ClosingAuctionFlow,
  type DailyVolumeProfile,
  type DailyWatchBar,
  type DayIntradayDetailResponse,
  type IntradayPoint,
  type IntradaySessionId,
  type IntradaySessionSegment,
  type VolumeProfileBin,
} from "@/lib/volume-profile";
import { IntradaySessionHighlightPrimitive } from "@/lib/intraday-session-primitive";
import { DailyVolumeProfilePrimitive } from "@/lib/volume-profile-primitive";

const COLOR_UP = "#c41e16"; // 红涨
const COLOR_DOWN = "#1d7a45"; // 绿跌
const COLOR_VWAP = "#D48806"; // 均价线

function formatVolume(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "0";
  if (value >= 1e8) return `${(value / 1e8).toFixed(2)} 亿`;
  if (value >= 1e4) return `${(value / 1e4).toFixed(1)} 万`;
  return value.toLocaleString("en-US");
}

function formatCompactVolume(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "0";
  if (value >= 1e8) return `${(value / 1e8).toFixed(2)}亿`;
  if (value >= 1e4) return `${(value / 1e4).toFixed(1)}万`;
  return value.toLocaleString("en-US");
}

function formatSignedUsd(value: number) {
  if (!Number.isFinite(value)) return "$0";
  const sign = value >= 0 ? "+" : "-";
  const abs = Math.abs(value);
  if (abs >= 1e8) return `${sign}$${(abs / 1e8).toFixed(2)}亿`;
  if (abs >= 1e4) return `${sign}$${(abs / 1e4).toFixed(1)}万`;
  return `${sign}$${Math.round(abs).toLocaleString("en-US")}`;
}

function formatUnsignedUsd(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "$0";
  if (value >= 1e8) return `$${(value / 1e8).toFixed(2)}亿`;
  if (value >= 1e4) return `$${(value / 1e4).toFixed(1)}万`;
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

function auctionFlowMeta(flow: ClosingAuctionFlow) {
  // Strictly aligned with split-view color convention: 红涨绿跌 (#c41e16 up / #1d7a45 down)
  if (flow.direction === "inflow") {
    return {
      text: `净流入 ${formatSignedUsd(flow.netAuctionFlow)} (+${flow.netFlowRatio.toFixed(1)}%)`,
      shortText: `净流入 ${formatSignedUsd(flow.netAuctionFlow)} (+${flow.netFlowRatio.toFixed(1)}%)`,
      pillClass: "border-[#c41e16]/25 bg-[#FBECEB] text-[#c41e16]",
    };
  }
  if (flow.direction === "outflow") {
    return {
      text: `净流出 ${formatSignedUsd(flow.netAuctionFlow)} (${flow.netFlowRatio.toFixed(1)}%)`,
      shortText: `净流出 ${formatSignedUsd(flow.netAuctionFlow)} (${flow.netFlowRatio.toFixed(1)}%)`,
      pillClass: "border-[#1d7a45]/25 bg-[#EAF4EE] text-[#1d7a45]",
    };
  }
  return {
    text: `多空平衡 (${formatSignedUsd(flow.netAuctionFlow)})`,
    shortText: `多空平衡 (${formatSignedUsd(flow.netAuctionFlow)})`,
    pillClass: "border-[#DDD7CA] bg-[#F2EFE8] text-[#5C5850]",
  };
}

function AuctionFlowBadge({
  flow,
  compact = false,
  alignRight = false,
}: {
  flow: ClosingAuctionFlow;
  compact?: boolean;
  alignRight?: boolean;
}) {
  const meta = auctionFlowMeta(flow);
  const tip = "基于 1m 分时价量动量估算（非逐笔 Level-2 数据）";
  return (
    <span className="group relative inline-flex max-w-full items-center" title={tip}>
      <span
        className={`inline-flex max-w-full items-center truncate rounded-full border font-semibold tabular-nums ${
          compact ? "px-1.5 py-0.25 text-[9px] leading-tight" : "px-2 py-0.5 text-[10px] leading-tight"
        } ${meta.pillClass}`}
      >
        {compact ? meta.shortText : meta.text}
      </span>
      <span
        role="tooltip"
        className={`pointer-events-none absolute top-full z-40 mt-1.5 w-[236px] rounded-lg border border-[#E6E1D6] bg-[#141413]/95 px-2.5 py-2 text-left text-[10px] font-normal leading-4 text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 ${
          alignRight ? "right-0" : "left-0"
        }`}
      >
        <span className="block font-medium text-white">{tip}</span>
        <span className="mt-1 block text-[9.5px] tabular-nums text-white/75">
          竞价总额 {formatUnsignedUsd(flow.totalAuctionAmount)} · 净占比{" "}
          {flow.netFlowRatio >= 0 ? "+" : ""}
          {flow.netFlowRatio.toFixed(1)}% · {flow.barCount} 根 {flow.interval ?? "1m"}
        </span>
      </span>
    </span>
  );
}

function formatClock(unixSeconds: number, timeZone: string) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(unixSeconds * 1000));
    const get = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
    return `${get("hour")}:${get("minute")}`;
  } catch {
    return new Date(unixSeconds * 1000).toISOString().slice(11, 16);
  }
}

function timezoneTag(tz: string) {
  if (tz === "America/New_York") return "美东 ET";
  if (tz === "Asia/Hong_Kong") return "香港 HKT";
  if (tz === "Asia/Shanghai") return "北京 CST";
  return tz;
}

function intervalLabel(interval: DayIntradayDetailResponse["interval"]) {
  if (interval === "1m") return "1 分钟分时";
  if (interval === "5m") return "5 分钟分时";
  if (interval === "15m") return "15 分钟分时";
  if (interval === "1h") return "1 小时降级分时";
  return "暂无分时明细";
}

function timeToDateKey(time: Time | undefined): string | null {
  if (!time) return null;
  if (typeof time === "string") return time;
  if (typeof time === "object" && "year" in time && "month" in time && "day" in time) {
    return `${String(time.year).padStart(4, "0")}-${String(time.month).padStart(2, "0")}-${String(time.day).padStart(2, "0")}`;
  }
  return null;
}

function findBinAtPrice(
  profile: DailyVolumeProfile | undefined,
  price: number | null,
): { bin: VolumeProfileBin; share: number } | null {
  if (!profile || price == null || !Number.isFinite(price) || profile.bins.length === 0) return null;
  const total = profile.totalVolume > 0 ? profile.totalVolume : 1;
  for (let i = 0; i < profile.bins.length; i += 1) {
    const bin = profile.bins[i];
    const isLast = i === profile.bins.length - 1;
    if (price >= bin.low && (isLast ? price <= bin.high : price < bin.high)) {
      return { bin, share: bin.volume / total };
    }
  }
  return null;
}

export function DailyKlineSplitView({
  ticker,
  bars,
  profiles,
  selectedDate,
  onSelectDate,
  onBack,
}: {
  ticker: string;
  bars: DailyWatchBar[];
  profiles: Record<string, DailyVolumeProfile>;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  onBack: () => void;
}) {
  const [contextMode, setContextMode] = useState<"context5" | "single">("context5");
  const [detail, setDetail] = useState<DayIntradayDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [hoveredPoint, setHoveredPoint] = useState<IntradayPoint | null>(null);
  const [hoveredBinInfo, setHoveredBinInfo] = useState<{
    bin: VolumeProfileBin;
    share: number;
  } | null>(null);
  const [hoveredSessionId, setHoveredSessionId] = useState<IntradaySessionId | null>(null);
  const [pinnedSessionId, setPinnedSessionId] = useState<IntradaySessionId | null>(null);

  const leftContainerRef = useRef<HTMLDivElement | null>(null);
  const rightContainerRef = useRef<HTMLDivElement | null>(null);
  const sessionPrimitiveRef = useRef<IntradaySessionHighlightPrimitive | null>(null);

  const selectedIndex = useMemo(
    () => bars.findIndex((b) => b.date === selectedDate),
    [bars, selectedDate],
  );
  const selectedBar = selectedIndex >= 0 ? bars[selectedIndex] : null;
  const prevBar = selectedIndex > 0 ? bars[selectedIndex - 1] : null;
  const nextBar = selectedIndex >= 0 && selectedIndex < bars.length - 1 ? bars[selectedIndex + 1] : null;
  const prevClose = prevBar?.c ?? null;

  // Prefer higher-precision Volume Profile built directly from 1m intraday detail once loaded
  const activeProfile = useMemo<DailyVolumeProfile | undefined>(() => {
    const base = profiles[selectedDate];
    if (selectedBar && detail?.available && detail.points.length > 0 && detail.interval === "1m") {
      const rebuilt = buildDayVolumeProfile(
        selectedBar,
        detail.points.map((pt) => ({
          t: pt.time * 1000,
          o: pt.o,
          h: pt.h,
          l: pt.l,
          c: pt.c,
          v: pt.v,
        })),
        "5m",
      );
      if (rebuilt) return rebuilt;
    }
    return base;
  }, [detail, profiles, selectedBar, selectedDate]);

  // Compute intraday session volume breakdown (盘前 / 开盘首小时 / 上午盘 / 午盘 / 尾盘冲刺 / 收盘竞价 / 盘后)
  const sessions = useMemo<IntradaySessionSegment[]>(() => {
    if (!detail?.available || detail.points.length === 0) return [];
    return computeIntradaySessions(detail.points, detail.timezone);
  }, [detail]);

  // Estimate closing auction (15:50 - 16:00) institutional net flow from 1m OHLCV + CLV
  const closingAuctionFlow = useMemo<ClosingAuctionFlow | null>(() => {
    if (!detail?.available || detail.points.length === 0) return null;
    return computeClosingAuctionFlow(detail.points, detail.interval);
  }, [detail]);

  const activeSessionId = hoveredSessionId ?? pinnedSessionId;
  const activeSession = useMemo(
    () => (activeSessionId ? sessions.find((s) => s.id === activeSessionId) ?? null : null),
    [activeSessionId, sessions],
  );
  const activeSessionRef = useRef<IntradaySessionSegment | null>(activeSession);
  activeSessionRef.current = activeSession;

  // ESC key exits split view back to full daily chart
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onBack();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onBack]);

  // Fetch intraday detail from Yahoo Finance for selectedDate
  useEffect(() => {
    if (!ticker || !selectedDate) return;
    let alive = true;
    setLoading(true);
    setDetail(null);
    setHoveredPoint(null);
    setHoveredBinInfo(null);
    setHoveredSessionId(null);
    setPinnedSessionId(null);

    void getDayIntradayDetail({ data: { ticker, date: selectedDate } })
      .then((res) => {
        if (!alive) return;
        setDetail(res);
        setLoading(false);
      })
      .catch(() => {
        if (!alive) return;
        setDetail({
          version: 1,
          ticker,
          date: selectedDate,
          timezone: "America/New_York",
          available: false,
          interval: null,
          reason: "该历史日期暂无分时明细数据（请求失败或已超出可回溯时间范围）",
          points: [],
          totalVolume: 0,
          high: null,
          low: null,
          vwapClose: null,
        });
        setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [ticker, selectedDate]);

  // Left panel chart: focused single-day candle (+ optional ±2 reference bars), labeled Volume Profile & daily volume
  useEffect(() => {
    const el = leftContainerRef.current;
    if (!el || !selectedBar || selectedIndex < 0) return;

    const slice =
      contextMode === "single"
        ? [selectedBar]
        : bars.slice(Math.max(0, selectedIndex - 2), Math.min(bars.length, selectedIndex + 3));

    const chart = createChart(el, {
      width: Math.max(100, el.clientWidth),
      height: Math.max(240, el.clientHeight || 350),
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
        vertLine: { color: "rgba(138, 131, 119, 0.4)", width: 1, labelBackgroundColor: "#3A3832" },
        horzLine: { color: "rgba(138, 131, 119, 0.4)", width: 1, labelBackgroundColor: "#3A3832" },
      },
      rightPriceScale: {
        borderColor: "#E6E1D6",
        scaleMargins: { top: 0.08, bottom: 0.08 },
      },
      timeScale: {
        borderColor: "#E6E1D6",
        rightOffset: contextMode === "single" ? 4.2 : 3.2,
        barSpacing: contextMode === "single" ? 46 : 36,
        minBarSpacing: 12,
      },
      handleScroll: {
        mouseWheel: false,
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
      upColor: COLOR_UP,
      downColor: COLOR_DOWN,
      borderVisible: false,
      wickUpColor: COLOR_UP,
      wickDownColor: COLOR_DOWN,
      priceLineVisible: false,
    });

    candleSeries.setData(
      slice.map((b) => {
        const isTarget = b.date === selectedDate;
        const isUp = b.c >= b.o;
        const color = isTarget
          ? isUp
            ? COLOR_UP
            : COLOR_DOWN
          : isUp
            ? "rgba(196, 30, 22, 0.24)"
            : "rgba(29, 122, 69, 0.24)";
        return {
          time: b.date as Time,
          open: b.o,
          high: b.h,
          low: b.l,
          close: b.c,
          color,
          wickColor: color,
          borderColor: color,
        };
      }),
    );

    if (prevClose != null) {
      candleSeries.createPriceLine({
        price: prevClose,
        color: "#8A8377",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "昨收",
      });
    }

    let primitive: DailyVolumeProfilePrimitive | null = null;
    if (activeProfile) {
      primitive = new DailyVolumeProfilePrimitive();
      primitive.setData(
        slice.map((b) => b.date),
        { [selectedDate]: activeProfile },
      );
      primitive.setMode("focus");
      primitive.setPinnedDate(selectedDate);
      primitive.setShowBinLabels(true);
      candleSeries.attachPrimitive(primitive);
    }

    // Position the target day comfortably toward the left-center so right-side Volume Profile + labels have generous room
    if (contextMode === "single") {
      chart.timeScale().setVisibleLogicalRange({ from: -0.9, to: 4.2 });
    } else {
      const targetPos = slice.findIndex((b) => b.date === selectedDate);
      const from = Math.max(-0.8, targetPos - 2.4);
      const to = targetPos + 4.4;
      chart.timeScale().setVisibleLogicalRange({ from, to });
    }

    // Crosshair vertical movement highlights the matching Volume Profile price bin & updates HUD
    chart.subscribeCrosshairMove((param) => {
      if (!param.point || param.point.y < 0 || !activeProfile) {
        primitive?.setHoveredPrice(null);
        setHoveredBinInfo(null);
        return;
      }
      const price = candleSeries.coordinateToPrice(param.point.y);
      if (price == null || !Number.isFinite(price)) {
        primitive?.setHoveredPrice(null);
        setHoveredBinInfo(null);
        return;
      }
      primitive?.setHoveredPrice(price);
      setHoveredBinInfo(findBinAtPrice(activeProfile, price));
    });

    chart.subscribeClick((param) => {
      const clicked = timeToDateKey(param.time);
      if (clicked && clicked !== selectedDate) {
        onSelectDate(clicked);
      }
    });

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const width = Math.floor(entry.contentRect.width);
        const height = Math.floor(entry.contentRect.height);
        if (width > 0 && height > 0) {
          chart.applyOptions({ width, height });
        }
      }
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      chart.remove();
    };
  }, [activeProfile, bars, contextMode, onSelectDate, prevClose, selectedBar, selectedDate, selectedIndex]);

  // Right panel chart: intraday price line (AreaSeries) + VWAP + prevClose + intraday volume + synced session highlight band
  useEffect(() => {
    const el = rightContainerRef.current;
    if (!el || !detail || !detail.available || detail.points.length === 0) {
      sessionPrimitiveRef.current = null;
      return;
    }

    const tz = detail.timezone;
    const points = detail.points;
    const lastClose = points[points.length - 1].c;
    const refBase = prevClose ?? points[0].o;
    const dayIsUp = lastClose >= refBase;
    const lineColor = dayIsUp ? COLOR_UP : COLOR_DOWN;

    const chart = createChart(el, {
      width: Math.max(100, el.clientWidth),
      height: Math.max(240, el.clientHeight || 350),
      layout: {
        background: { type: ColorType.Solid, color: "#FFFFFF" },
        textColor: "#6B665C",
        fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif',
        fontSize: 11,
        attributionLogo: false,
      },
      localization: {
        timeFormatter: (time: Time) => {
          if (typeof time === "number") return formatClock(time, tz);
          return String(time);
        },
      },
      grid: {
        vertLines: { color: "rgba(230, 225, 214, 0.55)" },
        horzLines: { color: "rgba(230, 225, 214, 0.55)" },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: "rgba(138, 131, 119, 0.45)", width: 1, labelBackgroundColor: "#3A3832" },
        horzLine: { color: "rgba(138, 131, 119, 0.45)", width: 1, labelBackgroundColor: "#3A3832" },
      },
      rightPriceScale: {
        borderColor: "#E6E1D6",
        // 2:1 vertical split -> top ~2/3 for intraday price + VWAP, bottom ~1/3 for intraday volume
        scaleMargins: { top: 0.07, bottom: 0.35 },
      },
      timeScale: {
        borderColor: "#E6E1D6",
        timeVisible: true,
        secondsVisible: false,
        tickMarkFormatter: (time: Time) => {
          if (typeof time === "number") return formatClock(time, tz);
          return "";
        },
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

    const priceSeries = chart.addSeries(AreaSeries, {
      lineColor,
      lineWidth: 2,
      topColor: dayIsUp ? "rgba(196, 30, 22, 0.16)" : "rgba(29, 122, 69, 0.16)",
      bottomColor: dayIsUp ? "rgba(196, 30, 22, 0.01)" : "rgba(29, 122, 69, 0.01)",
      crosshairMarkerRadius: 4,
      crosshairMarkerBorderColor: "#FFFFFF",
      crosshairMarkerBackgroundColor: lineColor,
      priceLineVisible: false,
    });

    const vwapSeries = chart.addSeries(LineSeries, {
      color: COLOR_VWAP,
      lineWidth: 2,
      lineStyle: LineStyle.Solid,
      priceLineVisible: false,
      lastValueVisible: true,
      crosshairMarkerRadius: 3,
      title: "VWAP",
    });

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "intraday-vol",
      lastValueVisible: false,
      priceLineVisible: false,
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.67, bottom: 0 },
    });

    priceSeries.setData(
      points.map((pt) => ({
        time: pt.time as UTCTimestamp,
        value: pt.c,
      })),
    );

    vwapSeries.setData(
      points.map((pt) => ({
        time: pt.time as UTCTimestamp,
        value: pt.vwap,
      })),
    );

    volumeSeries.setData(
      points.map((pt, idx) => {
        const isUp =
          pt.c > pt.o
            ? true
            : pt.c < pt.o
              ? false
              : idx > 0
                ? pt.c >= points[idx - 1].c
                : pt.c >= refBase;
        return {
          time: pt.time as UTCTimestamp,
          value: pt.v,
          color: isUp ? "rgba(196, 30, 22, 0.72)" : "rgba(29, 122, 69, 0.72)",
        };
      }),
    );

    if (prevClose != null) {
      priceSeries.createPriceLine({
        price: prevClose,
        color: "#8A8377",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `昨收 ${prevClose.toFixed(2)}`,
      });
    }

    const sessionPrimitive = new IntradaySessionHighlightPrimitive();
    sessionPrimitive.setSegment(activeSessionRef.current);
    priceSeries.attachPrimitive(sessionPrimitive);
    sessionPrimitiveRef.current = sessionPrimitive;

    chart.timeScale().fitContent();

    const pointByTime = new Map<number, IntradayPoint>();
    for (const pt of points) pointByTime.set(pt.time, pt);

    chart.subscribeCrosshairMove((param) => {
      if (!param.point || typeof param.time !== "number") {
        setHoveredPoint(null);
        return;
      }
      setHoveredPoint(pointByTime.get(param.time) ?? null);
    });

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const width = Math.floor(entry.contentRect.width);
        const height = Math.floor(entry.contentRect.height);
        if (width > 0 && height > 0) {
          chart.applyOptions({ width, height });
        }
      }
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      sessionPrimitiveRef.current = null;
      chart.remove();
    };
  }, [detail, prevClose]);

  // Sync highlighted session band to right chart immediately on hover/click without recreating chart
  useEffect(() => {
    sessionPrimitiveRef.current?.setSegment(activeSession);
  }, [activeSession]);

  if (!selectedBar) return null;

  const dayChange = prevClose != null ? selectedBar.c - prevClose : selectedBar.c - selectedBar.o;
  const dayChangePct =
    prevClose != null && prevClose > 0
      ? (dayChange / prevClose) * 100
      : selectedBar.o > 0
        ? ((selectedBar.c - selectedBar.o) / selectedBar.o) * 100
        : 0;
  const dayAmpPct =
    prevClose != null && prevClose > 0
      ? ((selectedBar.h - selectedBar.l) / prevClose) * 100
      : selectedBar.l > 0
        ? ((selectedBar.h - selectedBar.l) / selectedBar.l) * 100
        : 0;
  const dayUp = dayChange >= 0;

  const activePoint = hoveredPoint ?? detail?.points.at(-1) ?? null;
  const activePointBase = prevClose ?? detail?.points[0]?.o ?? null;
  const activePointPct =
    activePoint && activePointBase && activePointBase > 0
      ? ((activePoint.c - activePointBase) / activePointBase) * 100
      : null;

  return (
    <div className="mt-3 space-y-3">
      {/* Split-view Navigation Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E6E1D6] bg-white px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#141413] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#2C2A26]"
          >
            <span aria-hidden="true">←</span>
            返回日线全图
            <kbd className="ml-1 rounded bg-white/15 px-1 py-0.5 font-mono text-[10px] font-medium text-white/85">
              ESC
            </kbd>
          </button>

          <div className="inline-flex items-center rounded-lg border border-[#E6E1D6] bg-[#FAF9F5] p-0.5 text-xs">
            <button
              type="button"
              disabled={!prevBar}
              onClick={() => prevBar && onSelectDate(prevBar.date)}
              className="rounded-md px-2 py-1 font-medium text-[#544F46] hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
              title="上一交易日"
            >
              ‹
            </button>
            <span className="px-2.5 font-semibold tabular-nums text-[#141413]">
              ET {selectedDate}
            </span>
            <button
              type="button"
              disabled={!nextBar}
              onClick={() => nextBar && onSelectDate(nextBar.date)}
              className="rounded-md px-2 py-1 font-medium text-[#544F46] hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
              title="下一交易日"
            >
              ›
            </button>
          </div>

          <span
            className={`rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
              dayUp ? "bg-[#FBECEB] text-[#c41e16]" : "bg-[#EAF4EE] text-[#1d7a45]"
            }`}
          >
            {dayUp ? "+" : ""}
            {dayChange.toFixed(2)} ({dayUp ? "+" : ""}
            {dayChangePct.toFixed(2)}%)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[#F2EFE8] px-2 py-0.5 text-[10px] font-semibold text-[#6B665C]">
            红涨绿跌
          </span>
          <div className="inline-flex rounded-lg border border-[#E6E1D6] bg-[#FAF9F5] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setContextMode("context5")}
              className={`rounded-md px-2 py-1 font-medium transition-colors ${
                contextMode === "context5"
                  ? "bg-white text-[#141413] shadow-2xs"
                  : "text-[#7A7469] hover:text-[#141413]"
              }`}
            >
              前后对照
            </button>
            <button
              type="button"
              onClick={() => setContextMode("single")}
              className={`rounded-md px-2 py-1 font-medium transition-colors ${
                contextMode === "single"
                  ? "bg-white text-[#141413] shadow-2xs"
                  : "text-[#7A7469] hover:text-[#141413]"
              }`}
            >
              仅看当日
            </button>
          </div>
        </div>
      </div>

      {/* Compact Full-Width Session Volume + Top 3 Price Levels Strip (Above aligned dual-pane charts) */}
      <div className="rounded-2xl border border-[#E6E1D6] bg-white px-3.5 py-2.5 shadow-[0_2px_10px_rgba(20,20,19,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[#141413]">
              分时段成交量与前 3 密集价位
            </span>
            {detail?.available ? (
              <span className="text-[10px] text-[#8A8377]">{timezoneTag(detail.timezone)}</span>
            ) : null}
            {activeSession ? (
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                style={{ backgroundColor: activeSession.color }}
              >
                联动高亮：{activeSession.name} ({activeSession.timeRange})
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Top-Right Closing Auction Capsule Card (15:50 - 16:00) */}
            {closingAuctionFlow ? (
              <div
                onMouseEnter={() => setHoveredSessionId("auction")}
                onMouseLeave={() => setHoveredSessionId((cur) => (cur === "auction" ? null : cur))}
                onClick={() =>
                  setPinnedSessionId((cur) => (cur === "auction" ? null : "auction"))
                }
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setPinnedSessionId((cur) => (cur === "auction" ? null : "auction"));
                  }
                }}
                className={`inline-flex cursor-pointer flex-wrap items-center gap-1.5 rounded-full border px-2.5 py-1 transition-all ${
                  activeSessionId === "auction"
                    ? "border-[#9A3412] bg-[#FFF8F5] shadow-2xs"
                    : "border-[#E6E1D6] bg-[#FAF9F5] hover:border-[#C6613F]/50 hover:bg-white"
                }`}
              >
                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#141413]">
                  <span className="size-1.5 rounded-full bg-[#9A3412]" />
                  收盘竞价 15:50-16:00{" "}
                  {detail?.timezone === "Asia/Hong_Kong" ? "HKT" : "ET"}
                </span>
                <AuctionFlowBadge flow={closingAuctionFlow} alignRight />
              </div>
            ) : null}

            {pinnedSessionId ? (
              <button
                type="button"
                onClick={() => setPinnedSessionId(null)}
                className="rounded-full bg-[#FDF5F1] px-2.5 py-0.5 text-[10px] font-semibold text-[#C6613F] ring-1 ring-[#C6613F]/35 hover:bg-[#FCE9DF]"
              >
                已锁定 · 取消联动
              </button>
            ) : (
              <span className="text-[10px] text-[#9A9386]">悬停/点击联动右侧区间</span>
            )}
          </div>
        </div>

        {loading ? (
          <p className="mt-1.5 text-[11px] text-[#9A9386]">正在统计各时段成交量与前 3 密集价位…</p>
        ) : sessions.length > 0 ? (
          <>
            {/* Proportional stacked bar */}
            <div className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-[#EAE5DA]">
              {sessions.map((seg) => {
                const isActive = activeSessionId === seg.id;
                const dimmed = activeSessionId != null && !isActive;
                return (
                  <button
                    key={seg.id}
                    type="button"
                    onMouseEnter={() => setHoveredSessionId(seg.id)}
                    onMouseLeave={() => setHoveredSessionId((cur) => (cur === seg.id ? null : cur))}
                    onClick={() =>
                      setPinnedSessionId((cur) => (cur === seg.id ? null : seg.id))
                    }
                    title={`${seg.name} (${seg.timeRange}): ${formatCompactVolume(seg.volume)} (${(seg.share * 100).toFixed(1)}%)`}
                    className="h-full transition-opacity"
                    style={{
                      width: `${Math.max(seg.share * 100, seg.volume > 0 ? 2 : 0)}%`,
                      backgroundColor: seg.color,
                      opacity: dimmed ? 0.35 : 1,
                    }}
                  />
                );
              })}
            </div>

            {/* Compact horizontal session cards (4 / 5 / 6 columns automatically) */}
            <div
              className={`mt-2 grid gap-2 sm:grid-cols-2 ${
                sessions.length >= 6
                  ? "xl:grid-cols-6"
                  : sessions.length === 5
                    ? "xl:grid-cols-5"
                    : "xl:grid-cols-4"
              }`}
            >
              {sessions.map((seg) => {
                const isActive = activeSessionId === seg.id;
                const isPinned = pinnedSessionId === seg.id;
                const isAuction = seg.id === "auction";
                return (
                  <div
                    key={seg.id}
                    role="button"
                    tabIndex={0}
                    onMouseEnter={() => setHoveredSessionId(seg.id)}
                    onMouseLeave={() => setHoveredSessionId((cur) => (cur === seg.id ? null : cur))}
                    onClick={() =>
                      setPinnedSessionId((cur) => (cur === seg.id ? null : seg.id))
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setPinnedSessionId((cur) => (cur === seg.id ? null : seg.id));
                      }
                    }}
                    className={`flex cursor-pointer flex-col justify-between rounded-xl border px-2.5 py-1.5 text-left transition-all ${
                      isActive
                        ? "bg-white shadow-2xs"
                        : "border-[#EFECE4] bg-[#FAF9F5] hover:border-[#D9D2C3] hover:bg-white"
                    }`}
                    style={{
                      borderColor: isActive ? seg.color : undefined,
                    }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#141413]">
                        <span
                          className="size-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: seg.color }}
                        />
                        {seg.name}
                        {isPinned ? (
                          <span className="rounded bg-[#FDF5F1] px-1 text-[8.5px] font-semibold text-[#C6613F]">
                            锁
                          </span>
                        ) : null}
                      </span>
                      <span className="text-[9.5px] tabular-nums text-[#8A8377]">{seg.timeRange}</span>
                    </div>

                    <div className="mt-1 flex items-baseline justify-between gap-1 text-[10.5px] tabular-nums">
                      <span className="font-semibold text-[#3A3832]">
                        {formatCompactVolume(seg.volume)}
                      </span>
                      <span className="font-bold" style={{ color: seg.color }}>
                        {(seg.share * 100).toFixed(1)}%
                      </span>
                    </div>

                    {/* Closing Auction Net Flow Direction Badge inside the 收盘竞价 session card */}
                    {isAuction && closingAuctionFlow ? (
                      <div className="mt-1">
                        <AuctionFlowBadge flow={closingAuctionFlow} compact alignRight />
                      </div>
                    ) : null}

                    {/* Top 3 price levels */}
                    <div className="mt-1.5 grid grid-cols-3 gap-1 tabular-nums">
                      {[0, 1, 2].map((rank) => {
                        const lvl = seg.topPrices[rank];
                        if (!lvl) {
                          return (
                            <div
                              key={rank}
                              className="rounded-md bg-white/80 px-1 py-0.5 text-center text-[9px] text-[#B5AEA1]"
                            >
                              --
                            </div>
                          );
                        }
                        const isTop1 = rank === 0;
                        return (
                          <div
                            key={rank}
                            className={`rounded-md px-1 py-0.5 ${
                              isTop1
                                ? "bg-[#FDF5F1] ring-1 ring-[#C6613F]/25"
                                : "bg-white/90 ring-1 ring-[#EFECE4]"
                            }`}
                            title={`Top${rank + 1} 成交量 ${formatCompactVolume(lvl.volume)} (占本时段 ${(lvl.share * 100).toFixed(1)}%)`}
                          >
                            <div className="flex items-center justify-between text-[8px] leading-tight">
                              <span
                                className="font-semibold"
                                style={{ color: isTop1 ? seg.color : "#9A9386" }}
                              >
                                T{rank + 1}
                              </span>
                              <span className="text-[#9A9386]">
                                {(lvl.share * 100).toFixed(0)}%
                              </span>
                            </div>
                            <div
                              className={`truncate text-[9.5px] leading-tight ${
                                isTop1
                                  ? "font-bold text-[#141413]"
                                  : "font-medium text-[#4A463F]"
                              }`}
                            >
                              ${lvl.price.toFixed(2)}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <p className="mt-1.5 text-[11px] text-[#9A9386]">
            该日暂无分时数据，无法拆解各交易时段成交量与密集价位。
          </p>
        )}
      </div>

      {/* Strictly Aligned Dual-Pane Grid (42% / 58%): Headers, 350px Charts, and Bottom Summary Bars all horizontally aligned */}
      <div className="grid items-stretch gap-3 lg:grid-cols-[42%_minmax(0,1fr)]">
        {/* LEFT PANE */}
        <div className="flex min-w-0 flex-col rounded-2xl border border-[#E6E1D6] bg-white p-3.5 shadow-[0_2px_10px_rgba(20,20,19,0.03)]">
          {/* Header Row (fixed min-h for exact horizontal alignment with Right header) */}
          <div className="flex min-h-[38px] items-center justify-between gap-2 border-b border-[#EFECE4] pb-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-[#141413]">单日 K 线与成交量分布</p>
              <p className="truncate text-[10px] text-[#8A8377]">
                {contextMode === "context5"
                  ? "上下移动高亮价位柱 · 点击相邻 K 线可切换"
                  : "单日聚焦 · 上下移动查看各价位成交明细"}
              </p>
            </div>
            {activeProfile ? (
              <span className="shrink-0 rounded-full bg-[#FDF5F1] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[#C6613F]">
                POC ${activeProfile.pocPrice.toFixed(2)}
              </span>
            ) : null}
          </div>

          {/* Core Chart Area (Exact 350px height matching Right chart) */}
          <div className="relative mt-2.5 h-[350px] w-full min-w-0 overflow-hidden rounded-xl border border-[#EFECE4]">
            <div ref={leftContainerRef} className="h-full w-full" />

            {hoveredBinInfo ? (
              <div className="pointer-events-none absolute top-2.5 left-2.5 z-20 rounded-lg border border-[#E6E1D6] bg-white/95 px-2.5 py-1.5 text-[10px] tabular-nums shadow-[0_4px_14px_rgba(20,20,19,0.09)] backdrop-blur-xs">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-[#141413]">
                    价位 ${hoveredBinInfo.bin.low.toFixed(2)} – ${hoveredBinInfo.bin.high.toFixed(2)}
                  </span>
                  {hoveredBinInfo.bin.isPoc ? (
                    <span className="rounded bg-[#C6613F] px-1 py-0.25 text-[9px] font-bold text-white">
                      POC
                    </span>
                  ) : null}
                </div>
                <div className="mt-0.5 flex items-center gap-2.5 text-[#544F46]">
                  <span>
                    成交量{" "}
                    <strong className="font-semibold text-[#141413]">
                      {formatVolume(hoveredBinInfo.bin.volume)}
                    </strong>
                  </span>
                  <span>
                    占全天{" "}
                    <strong className="font-semibold text-[#C6613F]">
                      {(hoveredBinInfo.share * 100).toFixed(1)}%
                    </strong>
                  </span>
                </div>
              </div>
            ) : null}
          </div>

          {/* Bottom Summary Strip (Exact min-h-[54px] matching Right bottom strip) */}
          <div className="mt-2.5 grid min-h-[54px] grid-cols-3 items-center gap-2 rounded-xl border border-[#EFECE4] bg-[#FAF9F5] px-3 py-2 text-[11px] tabular-nums sm:grid-cols-6">
            <div>
              <span className="block text-[10px] text-[#8A8377]">开盘</span>
              <span className="font-semibold text-[#141413]">{selectedBar.o.toFixed(2)}</span>
            </div>
            <div>
              <span className="block text-[10px] text-[#8A8377]">最高</span>
              <span className="font-semibold text-[#c41e16]">{selectedBar.h.toFixed(2)}</span>
            </div>
            <div>
              <span className="block text-[10px] text-[#8A8377]">最低</span>
              <span className="font-semibold text-[#1d7a45]">{selectedBar.l.toFixed(2)}</span>
            </div>
            <div>
              <span className="block text-[10px] text-[#8A8377]">收盘</span>
              <span className={`font-bold ${dayUp ? "text-[#c41e16]" : "text-[#1d7a45]"}`}>
                {selectedBar.c.toFixed(2)}
              </span>
            </div>
            <div>
              <span className="block text-[10px] text-[#8A8377]">振幅</span>
              <span className="font-semibold text-[#141413]">{dayAmpPct.toFixed(2)}%</span>
            </div>
            <div>
              <span className="block text-[10px] text-[#8A8377]">总成交量</span>
              <span className="font-semibold text-[#141413]">{formatCompactVolume(selectedBar.v)}</span>
            </div>
          </div>
        </div>

        {/* RIGHT PANE */}
        <div className="flex min-w-0 flex-col rounded-2xl border border-[#E6E1D6] bg-white p-3.5 shadow-[0_2px_10px_rgba(20,20,19,0.03)]">
          {/* Header Row (Exact same min-h-[38px] as Left header) */}
          <div className="flex min-h-[38px] flex-wrap items-center justify-between gap-2 border-b border-[#EFECE4] pb-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="text-xs font-bold text-[#141413]">当日分时走势与分时成交量</p>
                {!loading && detail ? (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      detail.available
                        ? detail.interval === "1h"
                          ? "bg-[#EBF2F7] text-[#3D6F8F]"
                          : "bg-[#EAF4EE] text-[#2D6A4F]"
                        : "bg-[#F2EFE8] text-[#8A8377]"
                    }`}
                  >
                    {intervalLabel(detail.interval)}
                  </span>
                ) : null}
              </div>
              <p className="text-[10px] text-[#8A8377]">
                {!loading && detail?.available
                  ? `${timezoneTag(detail.timezone)} · 共 ${detail.points.length} 笔 · 价格与量能 2:1 比例`
                  : "价格曲线 + 均价 VWAP + 红涨绿跌分时量"}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[10px] text-[#7A7469]">
              <span className="inline-flex items-center gap-1">
                <span
                  className="inline-block h-0.5 w-3 rounded-full"
                  style={{ background: dayUp ? COLOR_UP : COLOR_DOWN }}
                />
                分时价
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-0.5 w-3 rounded-full bg-[#D48806]" />
                VWAP
              </span>
              {prevClose != null ? (
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-0.5 w-3 border-b border-dashed border-[#8A8377]" />
                  昨收 {prevClose.toFixed(2)}
                </span>
              ) : null}
            </div>
          </div>

          {/* Core Chart Area (Exact 350px height matching Left chart!) */}
          <div className="mt-2.5 h-[350px] w-full min-w-0 overflow-hidden rounded-xl border border-[#EFECE4]">
            {loading ? (
              <div className="flex h-full items-center justify-center text-sm text-[#8A8377]">
                正在拉取 {selectedDate} 当日分时走势与成交量…
              </div>
            ) : detail && detail.available && detail.points.length > 0 ? (
              <div ref={rightContainerRef} className="h-full w-full" />
            ) : (
              <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                <p className="text-sm font-semibold text-[#544F46]">该历史日期暂无分时明细数据</p>
                <p className="mt-1.5 max-w-md text-xs leading-5 text-[#8A8377]">
                  {detail?.reason ??
                    "Yahoo Finance 分时接口仅支持近 730 天内的历史数据（近 60 天内 1m/5m，60~730 天内 1h）。"}
                </p>
                <p className="mt-2 text-[11px] text-[#9A9386]">
                  左侧仍完整保留该交易日的日 K 线与 OHLCV 成交汇总。
                </p>
              </div>
            )}
          </div>

          {/* Bottom Intraday Summary Strip (Exact min-h-[54px] matching Left OHLCV card!) */}
          <div className="mt-2.5 grid min-h-[54px] grid-cols-3 items-center gap-2 rounded-xl border border-[#EFECE4] bg-[#FAF9F5] px-3 py-2 text-[11px] tabular-nums sm:grid-cols-6">
            {!loading && detail?.available && activePoint ? (
              <>
                <div>
                  <span className="block text-[10px] text-[#8A8377]">
                    {hoveredPoint ? "悬停时刻" : "收盘时刻"}
                  </span>
                  <span className="font-semibold text-[#141413]">{activePoint.label}</span>
                </div>
                <div>
                  <span className="block text-[10px] text-[#8A8377]">分时价格</span>
                  <span
                    className={`font-bold ${
                      activePointPct == null || activePointPct >= 0
                        ? "text-[#c41e16]"
                        : "text-[#1d7a45]"
                    }`}
                  >
                    {activePoint.c.toFixed(2)}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-[#8A8377]">较昨收</span>
                  <span
                    className={`font-semibold ${
                      activePointPct == null || activePointPct >= 0
                        ? "text-[#c41e16]"
                        : "text-[#1d7a45]"
                    }`}
                  >
                    {activePointPct != null
                      ? `${activePointPct >= 0 ? "+" : ""}${activePointPct.toFixed(2)}%`
                      : "--"}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-[#8A8377]">均价 VWAP</span>
                  <span className="font-semibold text-[#B47000]">{activePoint.vwap.toFixed(2)}</span>
                </div>
                <div>
                  <span className="block text-[10px] text-[#8A8377]">当前分时量</span>
                  <span className="font-semibold text-[#141413]">
                    {formatCompactVolume(activePoint.v)}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-[#8A8377]">盘中高低</span>
                  <span className="font-semibold text-[#141413]">
                    {detail.low != null && detail.high != null
                      ? `${detail.low.toFixed(1)}–${detail.high.toFixed(1)}`
                      : "--"}
                  </span>
                </div>
              </>
            ) : (
              <div className="col-span-3 text-[11px] text-[#8A8377] sm:col-span-6">
                {loading
                  ? "正在同步当日分时关键节点…"
                  : "该历史日期暂无分时明细，右侧分时摘要已降级为空。"}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
