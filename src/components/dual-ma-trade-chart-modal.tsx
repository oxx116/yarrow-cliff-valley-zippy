import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CandlestickSeries,
  ColorType,
  createChart,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  PriceScaleMode,
  type IChartApi,
  type IPrimitivePaneRenderer,
  type IPrimitivePaneView,
  type ISeriesApi,
  type ISeriesPrimitive,
  type Logical,
  type LogicalRange,
  type PrimitivePaneViewZOrder,
  type SeriesAttachedParameter,
  type Time,
} from "lightweight-charts";
import {
  analyzeDualMa,
  DUAL_MA_COLORS,
  type DualMaBar,
  type DualMaTimeframe,
} from "@/lib/dual-ma-core";
import type { ReplayTradeDiagnosis, TradeVerdict } from "@/lib/replay-review";

const TF_LABEL: Record<DualMaTimeframe, string> = {
  "15m": "15分钟",
  "60m": "60分钟",
  "1d": "日K",
  "1wk": "周K",
};

const ET_DATE_TIME_FMT = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "America/New_York",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function formatTradeTime(t: Time, isIntraday: boolean): string {
  if (typeof t === "string") return t;
  if (typeof t === "number") {
    return isIntraday
      ? ET_DATE_TIME_FMT.format(new Date(t * 1000)).replace(/\//g, "-")
      : new Date(t * 1000).toISOString().slice(0, 10);
  }
  if (typeof t === "object" && "year" in t) {
    return `${t.year}-${String(t.month).padStart(2, "0")}-${String(t.day).padStart(2, "0")}`;
  }
  return String(t);
}

function fmtPrice(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  if (v >= 1000) return `$${v.toFixed(1)}`;
  if (v >= 1) return `$${v.toFixed(2)}`;
  return `$${v.toFixed(4)}`;
}

function fmtPct(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return `${v > 0 ? "+" : ""}${v.toFixed(2)}%`;
}

function pctTone(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v) || Math.abs(v) < 0.005) return "text-[#6B665C]";
  return v > 0 ? "text-[#15803D]" : "text-[#DC2626]";
}

function verdictBadgeClass(verdict: TradeVerdict): string {
  switch (verdict) {
    case "good-win":
      return "border-[#A7F3D0] bg-[#ECFDF5] text-[#15803D]";
    case "lucky-win":
      return "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]";
    case "disciplined-loss":
      return "border-[#CBD5E1] bg-[#F8FAFC] text-[#475569]";
    default:
      return "border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]";
  }
}

type BandPalette = {
  bandFill: string;
  bandBorder: string;
  corridorFill: string;
  pathStroke: string;
  bannerBg: string;
  bannerBorder: string;
  bannerText: string;
};

function getBandPalette(verdict: TradeVerdict, returnPct: number): BandPalette {
  if (verdict === "lucky-win") {
    return {
      bandFill: "rgba(245, 158, 11, 0.13)",
      bandBorder: "rgba(217, 119, 6, 0.62)",
      corridorFill: "rgba(245, 158, 11, 0.09)",
      pathStroke: "rgba(180, 83, 9, 0.85)",
      bannerBg: "rgba(255, 251, 235, 0.95)",
      bannerBorder: "rgba(245, 158, 11, 0.65)",
      bannerText: "#92400E",
    };
  }
  if (returnPct >= 0) {
    return {
      bandFill: "rgba(21, 128, 61, 0.115)",
      bandBorder: "rgba(21, 128, 61, 0.56)",
      corridorFill: "rgba(21, 128, 61, 0.08)",
      pathStroke: "rgba(21, 128, 61, 0.85)",
      bannerBg: "rgba(236, 253, 245, 0.95)",
      bannerBorder: "rgba(16, 185, 129, 0.55)",
      bannerText: "#15803D",
    };
  }
  return {
    bandFill: "rgba(220, 38, 38, 0.11)",
    bandBorder: "rgba(220, 38, 38, 0.55)",
    corridorFill: "rgba(220, 38, 38, 0.075)",
    pathStroke: "rgba(220, 38, 38, 0.85)",
    bannerBg: "rgba(254, 242, 242, 0.95)",
    bannerBorder: "rgba(239, 68, 68, 0.55)",
    bannerText: "#B91C1C",
  };
}

type TradeHighlightConfig = {
  entryIdx: number;
  exitIdx: number;
  entryTime: Time;
  exitTime: Time;
  entryPrice: number;
  exitPrice: number;
  entryCandleHigh: number;
  entryCandleLow: number;
  exitCandleHigh: number;
  exitCandleLow: number;
  side: "long" | "short";
  isOpenAtEnd: boolean;
  returnPct: number;
  barsHeld: number;
  verdict: TradeVerdict;
  verdictLabel: string;
  entryShortDate: string;
  exitShortDate: string;
  subChartOnly?: boolean;
};

type ComputedCoords = {
  xEntry: number;
  xExit: number;
  xLeft: number;
  xRight: number;
  yEntry: number | null;
  yExit: number | null;
  yEntryHigh: number | null;
  yEntryLow: number | null;
  yExitHigh: number | null;
  yExitLow: number | null;
};

class TradeBandBackdropRenderer implements IPrimitivePaneRenderer {
  private readonly cfg: TradeHighlightConfig;
  private readonly coords: ComputedCoords;

  constructor(cfg: TradeHighlightConfig, coords: ComputedCoords) {
    this.cfg = cfg;
    this.coords = coords;
  }

  draw(target: Parameters<IPrimitivePaneRenderer["draw"]>[0]): void {
    const { cfg, coords } = this;
    const palette = getBandPalette(cfg.verdict, cfg.returnPct);

    target.useBitmapCoordinateSpace(({ context: ctx, horizontalPixelRatio: hpr, verticalPixelRatio: vpr, bitmapSize, mediaSize }) => {
      const leftPx = Math.max(0, Math.round(coords.xLeft * hpr));
      const rightPx = Math.min(bitmapSize.width, Math.round(coords.xRight * hpr));
      const bandW = rightPx - leftPx;
      if (bandW <= 1) return;

      ctx.save();

      // 1. Full-height colored background band across the trade wave [entry..exit]
      ctx.fillStyle = palette.bandFill;
      ctx.fillRect(leftPx, 0, bandW, bitmapSize.height);

      // 2. Price-range inner tint between entryPrice and exitPrice on main K-line pane
      if (!cfg.subChartOnly && coords.yEntry != null && coords.yExit != null) {
        const yTop = Math.max(0, Math.round(Math.min(coords.yEntry, coords.yExit) * vpr));
        const yBot = Math.min(bitmapSize.height, Math.round(Math.max(coords.yEntry, coords.yExit) * vpr));
        if (yBot - yTop >= 2) {
          ctx.fillStyle = palette.corridorFill;
          ctx.fillRect(leftPx, yTop, bandW, yBot - yTop);
        }
      }

      // 3. Crisp dashed vertical boundary lines at entry & exit
      ctx.strokeStyle = palette.bandBorder;
      ctx.lineWidth = Math.max(1, Math.round(1.2 * hpr));
      ctx.setLineDash([Math.round(5 * vpr), Math.round(3.5 * vpr)]);
      ctx.beginPath();
      if (coords.xLeft >= 0) {
        ctx.moveTo(leftPx + 0.5, 0);
        ctx.lineTo(leftPx + 0.5, bitmapSize.height);
      }
      if (coords.xRight <= mediaSize.width) {
        ctx.moveTo(rightPx - 0.5, 0);
        ctx.lineTo(rightPx - 0.5, bitmapSize.height);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // 4. Top wave summary ribbon inside the colored band (main pane only)
      if (!cfg.subChartOnly) {
        const dirText = cfg.side === "long" ? "做多波段" : "做空波段";
        const retText = `${cfg.returnPct >= 0 ? "+" : ""}${cfg.returnPct.toFixed(2)}%`;
        const bannerLabel = `${dirText} · ${cfg.barsHeld}根K线 · ${retText} · ${cfg.verdictLabel}`;
        const fontSize = Math.round(10.5 * vpr);
        ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
        const tw = ctx.measureText(bannerLabel).width;
        const padX = Math.round(8 * hpr);
        const pillW = Math.round(tw + padX * 2);
        const pillH = Math.round(19 * vpr);
        const centerX = leftPx + bandW / 2;
        const pillX = Math.min(
          bitmapSize.width - pillW - Math.round(8 * hpr),
          Math.max(Math.round(8 * hpr), Math.round(centerX - pillW / 2)),
        );
        const pillY = Math.round(7 * vpr);

        ctx.fillStyle = palette.bannerBg;
        ctx.strokeStyle = palette.bannerBorder;
        ctx.lineWidth = Math.max(1, Math.round(1 * hpr));
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, pillW, pillH, Math.round(6 * hpr));
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = palette.bannerText;
        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        ctx.fillText(bannerLabel, pillX + padX, pillY + pillH / 2 + Math.round(0.4 * vpr));
      }

      ctx.restore();
    });
  }
}

class TradeMarkersForegroundRenderer implements IPrimitivePaneRenderer {
  private readonly cfg: TradeHighlightConfig;
  private readonly coords: ComputedCoords;

  constructor(cfg: TradeHighlightConfig, coords: ComputedCoords) {
    this.cfg = cfg;
    this.coords = coords;
  }

  draw(target: Parameters<IPrimitivePaneRenderer["draw"]>[0]): void {
    const { cfg, coords } = this;
    if (cfg.subChartOnly || coords.yEntry == null || coords.yExit == null) return;
    const palette = getBandPalette(cfg.verdict, cfg.returnPct);

    target.useBitmapCoordinateSpace(({ context: ctx, horizontalPixelRatio: hpr, verticalPixelRatio: vpr, bitmapSize }) => {
      const x1 = Math.round(coords.xEntry * hpr);
      const y1 = Math.round(coords.yEntry! * vpr);
      const x2 = Math.round(coords.xExit * hpr);
      const y2 = Math.round(coords.yExit! * vpr);

      ctx.save();

      // 1. Connecting dashed trajectory line from exact entry price to exact exit price
      ctx.strokeStyle = palette.pathStroke;
      ctx.lineWidth = Math.max(1.5, Math.round(1.8 * hpr));
      ctx.setLineDash([Math.round(5 * hpr), Math.round(4 * hpr)]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Horizontal price level ticks across the holding band
      const leftPx = Math.max(0, Math.round(coords.xLeft * hpr));
      const rightPx = Math.min(bitmapSize.width, Math.round(coords.xRight * hpr));
      if (rightPx > leftPx) {
        ctx.lineWidth = Math.max(1, Math.round(1 * hpr));
        ctx.setLineDash([Math.round(2.5 * hpr), Math.round(2.5 * hpr)]);
        ctx.strokeStyle = cfg.side === "long" ? "rgba(21, 128, 61, 0.45)" : "rgba(220, 38, 38, 0.45)";
        ctx.beginPath();
        ctx.moveTo(leftPx, y1);
        ctx.lineTo(rightPx, y1);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 2. Anchor circles right at the exact entry & exit prices on the candles
      const drawAnchorDot = (x: number, y: number, fill: string) => {
        ctx.beginPath();
        ctx.arc(x, y, Math.round(5.5 * hpr), 0, Math.PI * 2);
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
        ctx.lineWidth = Math.max(1.5, Math.round(2 * hpr));
        ctx.strokeStyle = fill;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(x, y, Math.round(2.8 * hpr), 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();
      };

      const entryColor = cfg.side === "long" ? "#15803D" : "#DC2626";
      const exitColor = cfg.returnPct >= 0 ? "#0F766E" : "#B91C1C";
      drawAnchorDot(x1, y1, entryColor);
      drawAnchorDot(x2, y2, exitColor);

      // 3. Callout Tag Helper with stem line pointing directly to the candle's execution point
      const drawCallout = (opts: {
        anchorX: number;
        anchorY: number;
        candleTopY: number;
        candleBotY: number;
        preferBelow: boolean;
        title: string;
        sub: string;
        bg: string;
        fg: string;
        borderColor: string;
        avoidRect?: { x: number; y: number; w: number; h: number } | null;
      }) => {
        const fontTitle = Math.round(11 * vpr);
        const fontSub = Math.round(9.5 * vpr);
        ctx.font = `700 ${fontTitle}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
        const w1 = ctx.measureText(opts.title).width;
        ctx.font = `600 ${fontSub}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
        const w2 = ctx.measureText(opts.sub).width;

        const padX = Math.round(8 * hpr);
        const boxW = Math.round(Math.max(w1, w2) + padX * 2);
        const boxH = Math.round(33 * vpr);
        const gap = Math.round(14 * vpr);
        const topSafe = Math.round(32 * vpr);
        const botSafe = bitmapSize.height - Math.round(8 * vpr);

        let boxX = Math.round(opts.anchorX - boxW / 2);
        boxX = Math.max(Math.round(8 * hpr), Math.min(bitmapSize.width - boxW - Math.round(8 * hpr), boxX));

        const belowY = Math.max(opts.anchorY, opts.candleBotY) + gap;
        const aboveY = Math.min(opts.anchorY, opts.candleTopY) - gap - boxH;

        let boxY: number;
        if (opts.preferBelow) {
          boxY = belowY + boxH <= botSafe ? belowY : Math.max(topSafe, aboveY);
        } else {
          boxY = aboveY >= topSafe ? aboveY : Math.min(botSafe - boxH, belowY);
        }

        // Nudge vertically if overlapping the entry callout
        if (opts.avoidRect) {
          const r = opts.avoidRect;
          const overlapX = boxX < r.x + r.w + Math.round(6 * hpr) && boxX + boxW + Math.round(6 * hpr) > r.x;
          const overlapY = boxY < r.y + r.h + Math.round(4 * vpr) && boxY + boxH + Math.round(4 * vpr) > r.y;
          if (overlapX && overlapY) {
            const tryOpposite = opts.preferBelow ? aboveY : belowY;
            if (tryOpposite >= topSafe && tryOpposite + boxH <= botSafe) {
              boxY = tryOpposite;
            } else if (r.y + r.h + Math.round(6 * vpr) + boxH <= botSafe) {
              boxY = r.y + r.h + Math.round(6 * vpr);
            } else {
              boxY = Math.max(topSafe, r.y - boxH - Math.round(6 * vpr));
            }
          }
        }

        // Stem line from callout edge to exact execution dot
        const stemStartY = boxY > opts.anchorY ? boxY : boxY + boxH;
        ctx.strokeStyle = opts.bg;
        ctx.lineWidth = Math.max(1.2, Math.round(1.5 * hpr));
        ctx.beginPath();
        ctx.moveTo(opts.anchorX, opts.anchorY);
        ctx.lineTo(Math.max(boxX + 8, Math.min(boxX + boxW - 8, opts.anchorX)), stemStartY);
        ctx.stroke();

        // Shadowed callout card
        ctx.save();
        ctx.shadowColor = "rgba(20, 20, 19, 0.16)";
        ctx.shadowBlur = Math.round(8 * hpr);
        ctx.shadowOffsetY = Math.round(2 * vpr);
        ctx.fillStyle = opts.bg;
        ctx.strokeStyle = opts.borderColor;
        ctx.lineWidth = Math.max(1, Math.round(1 * hpr));
        ctx.beginPath();
        ctx.roundRect(boxX, boxY, boxW, boxH, Math.round(6 * hpr));
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = opts.borderColor;
        ctx.lineWidth = Math.max(1, Math.round(1 * hpr));
        ctx.beginPath();
        ctx.roundRect(boxX, boxY, boxW, boxH, Math.round(6 * hpr));
        ctx.stroke();

        ctx.fillStyle = opts.fg;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.font = `700 ${fontTitle}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
        ctx.fillText(opts.title, boxX + padX, boxY + Math.round(4.5 * vpr));

        ctx.globalAlpha = 0.92;
        ctx.font = `600 ${fontSub}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
        ctx.fillText(opts.sub, boxX + padX, boxY + Math.round(18.5 * vpr));
        ctx.globalAlpha = 1;

        return { x: boxX, y: boxY, w: boxW, h: boxH };
      };

      const entryActionText = cfg.side === "long" ? "买入做多" : "卖出做空";
      const exitActionText = cfg.isOpenAtEnd
        ? "未平结算"
        : cfg.side === "long"
          ? "卖出平多"
          : "买入平空";
      const retStr = `${cfg.returnPct >= 0 ? "+" : ""}${cfg.returnPct.toFixed(2)}%`;

      const entryRect = drawCallout({
        anchorX: x1,
        anchorY: y1,
        candleTopY: Math.round((coords.yEntryHigh ?? coords.yEntry!) * vpr),
        candleBotY: Math.round((coords.yEntryLow ?? coords.yEntry!) * vpr),
        preferBelow: cfg.side === "long",
        title: `${entryActionText} ${fmtPrice(cfg.entryPrice)}`,
        sub: `入场 · ${cfg.entryShortDate}`,
        bg: cfg.side === "long" ? "#15803D" : "#DC2626",
        fg: "#FFFFFF",
        borderColor: cfg.side === "long" ? "#166534" : "#991B1B",
        avoidRect: null,
      });

      drawCallout({
        anchorX: x2,
        anchorY: y2,
        candleTopY: Math.round((coords.yExitHigh ?? coords.yExit!) * vpr),
        candleBotY: Math.round((coords.yExitLow ?? coords.yExit!) * vpr),
        preferBelow: cfg.side !== "long",
        title: `${exitActionText} ${fmtPrice(cfg.exitPrice)} (${retStr})`,
        sub: `${cfg.isOpenAtEnd ? "期末" : "出场"} · ${cfg.exitShortDate}`,
        bg: cfg.returnPct >= 0 ? "#0F766E" : "#991B1B",
        fg: "#FFFFFF",
        borderColor: cfg.returnPct >= 0 ? "#115E59" : "#7F1D1D",
        avoidRect: entryRect,
      });

      ctx.restore();
    });
  }
}

class TradeBandPaneView implements IPrimitivePaneView {
  private readonly primitive: TradeHighlightPrimitive;
  private readonly order: PrimitivePaneViewZOrder;

  constructor(primitive: TradeHighlightPrimitive, order: PrimitivePaneViewZOrder) {
    this.primitive = primitive;
    this.order = order;
  }

  zOrder(): PrimitivePaneViewZOrder {
    return this.order;
  }

  renderer(): IPrimitivePaneRenderer | null {
    const data = this.primitive.computeCoords();
    if (!data) return null;
    return this.order === "bottom"
      ? new TradeBandBackdropRenderer(data.cfg, data.coords)
      : new TradeMarkersForegroundRenderer(data.cfg, data.coords);
  }
}

class TradeHighlightPrimitive implements ISeriesPrimitive<Time> {
  private attachedParam: SeriesAttachedParameter<Time> | null = null;
  private cfg: TradeHighlightConfig;
  private readonly bottomView: TradeBandPaneView;
  private readonly topView: TradeBandPaneView;

  constructor(cfg: TradeHighlightConfig) {
    this.cfg = cfg;
    this.bottomView = new TradeBandPaneView(this, "bottom");
    this.topView = new TradeBandPaneView(this, "top");
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this.attachedParam = param;
    param.requestUpdate();
  }

  detached(): void {
    this.attachedParam = null;
  }

  setConfig(next: TradeHighlightConfig): void {
    this.cfg = next;
    this.attachedParam?.requestUpdate();
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this.cfg.subChartOnly ? [this.bottomView] : [this.bottomView, this.topView];
  }

  private resolveX(time: Time, idx: number): number | null {
    if (!this.attachedParam) return null;
    const ts = this.attachedParam.chart.timeScale();
    const byTime = ts.timeToCoordinate(time);
    if (byTime != null) return byTime;
    return ts.logicalToCoordinate(idx as Logical) ?? null;
  }

  computeCoords(): { cfg: TradeHighlightConfig; coords: ComputedCoords } | null {
    if (!this.attachedParam) return null;
    const { chart, series } = this.attachedParam;
    const xEntry = this.resolveX(this.cfg.entryTime, this.cfg.entryIdx);
    const xExit = this.resolveX(this.cfg.exitTime, this.cfg.exitIdx);
    if (xEntry == null && xExit == null) return null;

    const barSpacing = chart.timeScale().options().barSpacing || 9;
    const halfBar = Math.max(4, barSpacing * 0.52);
    const effEntry = xEntry ?? -500;
    const effExit = xExit ?? 5000;
    const xLeft = Math.min(effEntry, effExit) - halfBar;
    const xRight = Math.max(effEntry, effExit) + halfBar;

    return {
      cfg: this.cfg,
      coords: {
        xEntry: effEntry,
        xExit: effExit,
        xLeft,
        xRight,
        yEntry: this.cfg.subChartOnly ? null : series.priceToCoordinate(this.cfg.entryPrice),
        yExit: this.cfg.subChartOnly ? null : series.priceToCoordinate(this.cfg.exitPrice),
        yEntryHigh: this.cfg.subChartOnly ? null : series.priceToCoordinate(this.cfg.entryCandleHigh),
        yEntryLow: this.cfg.subChartOnly ? null : series.priceToCoordinate(this.cfg.entryCandleLow),
        yExitHigh: this.cfg.subChartOnly ? null : series.priceToCoordinate(this.cfg.exitCandleHigh),
        yExitLow: this.cfg.subChartOnly ? null : series.priceToCoordinate(this.cfg.exitCandleLow),
      },
    };
  }
}

function resolveTradeBarIndex(
  bars: DualMaBar[],
  targetTime: string | number | undefined,
  targetLabel: string,
  fallbackIndex: number,
): number {
  if (bars.length === 0) return 0;
  if (targetTime != null) {
    const byTime = bars.findIndex((b) => b.time === targetTime);
    if (byTime >= 0) return byTime;
  }
  const byLabel = bars.findIndex((b) => b.label === targetLabel);
  if (byLabel >= 0) return byLabel;
  return Math.max(0, Math.min(bars.length - 1, fallbackIndex));
}

export function DualMaTradeChartModal({
  ticker,
  timeframe,
  bars,
  loadingBars = false,
  diagnoses,
  initialTradeNumber,
  onClose,
}: {
  ticker: string;
  timeframe: DualMaTimeframe;
  bars: DualMaBar[];
  loadingBars?: boolean;
  diagnoses: ReplayTradeDiagnosis[];
  initialTradeNumber: number;
  onClose: () => void;
}) {
  const [activeTradeNum, setActiveTradeNum] = useState<number>(initialTradeNumber);
  const [tocEnabled, setTocEnabled] = useState<boolean>(true);
  const mainContainerRef = useRef<HTMLDivElement | null>(null);
  const macdContainerRef = useRef<HTMLDivElement | null>(null);
  const mainChartRef = useRef<IChartApi | null>(null);
  const macdChartRef = useRef<IChartApi | null>(null);
  const isIntraday = timeframe === "15m" || timeframe === "60m";

  useEffect(() => {
    setActiveTradeNum(initialTradeNumber);
  }, [initialTradeNumber]);

  const tradeIdxInList = useMemo(() => {
    const idx = diagnoses.findIndex((d) => d.tradeNumber === activeTradeNum);
    return idx >= 0 ? idx : 0;
  }, [activeTradeNum, diagnoses]);

  const trade = diagnoses[tradeIdxInList] ?? null;

  // Intercept ESC in capture phase so closing this K-line popup doesn't close the underlying summary/history modal!
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      } else if (e.key === "ArrowLeft" && diagnoses.length > 1 && tradeIdxInList > 0) {
        e.preventDefault();
        setActiveTradeNum(diagnoses[tradeIdxInList - 1].tradeNumber);
      } else if (e.key === "ArrowRight" && diagnoses.length > 1 && tradeIdxInList < diagnoses.length - 1) {
        e.preventDefault();
        setActiveTradeNum(diagnoses[tradeIdxInList + 1].tradeNumber);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [diagnoses, onClose, tradeIdxInList]);

  const analysis = useMemo(() => {
    if (bars.length === 0) return null;
    return analyzeDualMa(bars, timeframe);
  }, [bars, timeframe]);

  const resolvedIndices = useMemo(() => {
    if (!analysis || !trade || analysis.bars.length === 0) return null;
    const rawEntry = resolveTradeBarIndex(
      analysis.bars,
      trade.entryTime,
      trade.entryLabel,
      trade.entryIndex,
    );
    const rawExit = resolveTradeBarIndex(
      analysis.bars,
      trade.exitTime,
      trade.exitLabel,
      trade.exitIndex,
    );
    return {
      entryIdx: Math.min(rawEntry, rawExit),
      exitIdx: Math.max(rawEntry, rawExit),
    };
  }, [analysis, trade]);

  const focusOnTradeRange = useCallback(() => {
    if (!analysis || !resolvedIndices || !mainChartRef.current) return;
    const { entryIdx, exitIdx } = resolvedIndices;
    const span = Math.max(1, exitIdx - entryIdx);
    const padLeft = Math.max(24, Math.min(48, Math.round(span * 0.7)));
    const padRight = Math.max(20, Math.min(38, Math.round(span * 0.6)));
    const range: LogicalRange = {
      from: Math.max(0, entryIdx - padLeft) as Logical,
      to: Math.min(analysis.bars.length + 5, exitIdx + padRight) as Logical,
    };
    mainChartRef.current.timeScale().setVisibleLogicalRange(range);
    macdChartRef.current?.timeScale().setVisibleLogicalRange(range);
  }, [analysis, resolvedIndices]);

  // Build & sync Main K-line chart + MACD(12,26,9) sub-chart + colored Trade Band & Buy/Sell Callouts
  useEffect(() => {
    const mainEl = mainContainerRef.current;
    const macdEl = macdContainerRef.current;
    if (!mainEl || !macdEl || !analysis || !trade || !resolvedIndices || analysis.bars.length === 0) {
      return;
    }

    const chart = createChart(mainEl, {
      width: Math.max(260, mainEl.clientWidth),
      height: 360,
      layout: {
        background: { type: ColorType.Solid, color: "#FFFFFF" },
        textColor: "#6B665C",
        fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif',
        fontSize: 11,
        attributionLogo: false,
      },
      localization: {
        timeFormatter: (t: Time) => formatTradeTime(t, isIntraday),
      },
      grid: {
        vertLines: { color: "rgba(230, 225, 214, 0.50)" },
        horzLines: { color: "rgba(230, 225, 214, 0.50)" },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: "rgba(138, 131, 119, 0.42)", width: 1, labelBackgroundColor: "#3A3832" },
        horzLine: { color: "rgba(138, 131, 119, 0.42)", width: 1, labelBackgroundColor: "#3A3832" },
      },
      rightPriceScale: {
        mode: PriceScaleMode.Logarithmic,
        borderColor: "#E6E1D6",
        minimumWidth: 72,
        scaleMargins: { top: 0.12, bottom: 0.16 },
      },
      timeScale: {
        borderColor: "#E6E1D6",
        rightOffset: 6,
        barSpacing: 9.5,
        minBarSpacing: 2,
        timeVisible: isIntraday,
        secondsVisible: false,
      },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#29AB87",
      downColor: "#453636",
      borderVisible: false,
      wickUpColor: "#29AB87",
      wickDownColor: "#453636",
      priceLineVisible: false,
      lastValueVisible: true,
    });

    candleSeries.setData(
      analysis.bars.map((bar, i) => {
        if (tocEnabled) {
          const c = analysis.toc[i]?.color ?? DUAL_MA_COLORS.tocNeutral;
          return {
            time: bar.time as Time,
            open: bar.o,
            high: bar.h,
            low: bar.l,
            close: bar.c,
            color: c,
            wickColor: c,
            borderColor: c,
          };
        }
        const up = bar.c >= bar.o;
        const c = up ? "#1d7a45" : "#c41e16";
        return {
          time: bar.time as Time,
          open: bar.o,
          high: bar.h,
          low: bar.l,
          close: bar.c,
          color: c,
          wickColor: c,
          borderColor: c,
        };
      }),
    );

    // Volume overlay
    const volSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "trade-popup-vol",
      lastValueVisible: false,
      priceLineVisible: false,
    });
    volSeries.priceScale().applyOptions({ scaleMargins: { top: 0.85, bottom: 0 } });
    volSeries.setData(
      analysis.bars.map((bar, i) => {
        const up = bar.c > bar.o ? true : bar.c < bar.o ? false : i > 0 ? bar.c >= analysis.bars[i - 1].c : true;
        return {
          time: bar.time as Time,
          value: bar.v,
          color: up ? "rgba(38, 166, 154, 0.38)" : "rgba(239, 83, 80, 0.38)",
        };
      }),
    );

    // 6 Dual-MA lines (EMA20/60/120 + MA20/60/120)
    const addMa = (vals: Array<number | null>, color: string, width: 1 | 2 = 1) => {
      const s = chart.addSeries(LineSeries, {
        color,
        lineWidth: width,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      const data: Array<{ time: Time; value: number }> = [];
      for (let i = 0; i < analysis.bars.length; i += 1) {
        const v = vals[i];
        if (v != null && Number.isFinite(v)) {
          data.push({ time: analysis.bars[i].time as Time, value: v });
        }
      }
      s.setData(data);
    };
    addMa(analysis.ma120, DUAL_MA_COLORS.ma120);
    addMa(analysis.ma60, DUAL_MA_COLORS.ma60);
    addMa(analysis.ma20, DUAL_MA_COLORS.ma20);
    addMa(analysis.ema120, DUAL_MA_COLORS.ema120);
    addMa(analysis.ema60, DUAL_MA_COLORS.ema60);
    addMa(analysis.ema20, DUAL_MA_COLORS.ema20);

    // Synchronized MACD(12, 26, 9) sub-chart
    const macdChart = createChart(macdEl, {
      width: Math.max(260, macdEl.clientWidth),
      height: 112,
      layout: {
        background: { type: ColorType.Solid, color: "#FFFFFF" },
        textColor: "#6B665C",
        fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif',
        fontSize: 10.5,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: "rgba(230, 225, 214, 0.50)" },
        horzLines: { color: "rgba(230, 225, 214, 0.45)" },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: "rgba(138, 131, 119, 0.42)", width: 1, labelVisible: false },
        horzLine: { color: "rgba(138, 131, 119, 0.35)", width: 1, labelBackgroundColor: "#3A3832" },
      },
      rightPriceScale: {
        borderColor: "#E6E1D6",
        minimumWidth: 72,
        scaleMargins: { top: 0.22, bottom: 0.12 },
      },
      timeScale: {
        visible: false,
        rightOffset: 6,
        barSpacing: 9.5,
        minBarSpacing: 2,
      },
    });

    const macdHist = macdChart.addSeries(HistogramSeries, {
      base: 0,
      lastValueVisible: false,
      priceLineVisible: false,
    });
    const macdLine = macdChart.addSeries(LineSeries, {
      color: "#2962FF",
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: true,
      crosshairMarkerVisible: false,
    });
    const macdSig = macdChart.addSeries(LineSeries, {
      color: "#FF6D00",
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });

    const histData: Array<{ time: Time; value?: number; color?: string }> = [];
    const difData: Array<{ time: Time; value?: number }> = [];
    const deaData: Array<{ time: Time; value?: number }> = [];
    let prevH: number | null = null;
    for (let i = 0; i < analysis.bars.length; i += 1) {
      const t = analysis.bars[i].time as Time;
      const m = analysis.macdLine[i];
      const s = analysis.signalLine[i];
      difData.push(m != null && Number.isFinite(m) ? { time: t, value: m } : { time: t });
      deaData.push(s != null && Number.isFinite(s) ? { time: t, value: s } : { time: t });
      if (m != null && s != null && Number.isFinite(m) && Number.isFinite(s)) {
        const h = m - s;
        const color =
          h >= 0
            ? prevH != null && h < prevH
              ? "rgba(38, 166, 154, 0.45)"
              : "#26A69A"
            : prevH != null && h > prevH
              ? "rgba(239, 83, 80, 0.45)"
              : "#EF5350";
        histData.push({ time: t, value: h, color });
        prevH = h;
      } else {
        histData.push({ time: t });
      }
    }
    macdHist.setData(histData);
    macdLine.setData(difData);
    macdSig.setData(deaData);
    macdHist.createPriceLine({
      price: 0,
      color: "rgba(107, 102, 92, 0.50)",
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: "0",
    });

    // Attach Colored Wave Band + Pinned Buy/Sell Callout Primitive to Main Chart & MACD Sub-Chart
    const { entryIdx, exitIdx } = resolvedIndices;
    const entryBar = analysis.bars[entryIdx];
    const exitBar = analysis.bars[exitIdx];
    const baseCfg: TradeHighlightConfig = {
      entryIdx,
      exitIdx,
      entryTime: entryBar.time as Time,
      exitTime: exitBar.time as Time,
      entryPrice: trade.entryPrice,
      exitPrice: trade.exitPrice,
      entryCandleHigh: entryBar.h,
      entryCandleLow: entryBar.l,
      exitCandleHigh: exitBar.h,
      exitCandleLow: exitBar.l,
      side: trade.side,
      isOpenAtEnd: trade.isOpenAtEnd,
      returnPct: trade.returnPct,
      barsHeld: Math.max(0, exitIdx - entryIdx),
      verdict: trade.verdict,
      verdictLabel: trade.verdictLabel,
      entryShortDate: trade.entryLabel.replace(/^\d{4}-/, "").replace(/ ET$/, ""),
      exitShortDate: trade.exitLabel.replace(/^\d{4}-/, "").replace(/ ET$/, ""),
    };
    candleSeries.attachPrimitive(new TradeHighlightPrimitive(baseCfg));
    macdLine.attachPrimitive(new TradeHighlightPrimitive({ ...baseCfg, subChartOnly: true }));

    mainChartRef.current = chart;
    macdChartRef.current = macdChart;

    // Auto-position directly onto the user's executed trade wave!
    const span = Math.max(1, exitIdx - entryIdx);
    const padLeft = Math.max(24, Math.min(48, Math.round(span * 0.7)));
    const padRight = Math.max(20, Math.min(38, Math.round(span * 0.6)));
    const initRange: LogicalRange = {
      from: Math.max(0, entryIdx - padLeft) as Logical,
      to: Math.min(analysis.bars.length + 5, exitIdx + padRight) as Logical,
    };
    chart.timeScale().setVisibleLogicalRange(initRange);
    macdChart.timeScale().setVisibleLogicalRange(initRange);

    // Bidirectional range & crosshair sync
    let syncingRange = false;
    const syncMainToMacd = (r: LogicalRange | null) => {
      if (!r || syncingRange) return;
      syncingRange = true;
      macdChart.timeScale().setVisibleLogicalRange(r);
      syncingRange = false;
    };
    const syncMacdToMain = (r: LogicalRange | null) => {
      if (!r || syncingRange) return;
      syncingRange = true;
      chart.timeScale().setVisibleLogicalRange(r);
      syncingRange = false;
    };
    chart.timeScale().subscribeVisibleLogicalRangeChange(syncMainToMacd);
    macdChart.timeScale().subscribeVisibleLogicalRangeChange(syncMacdToMain);

    let syncingCross = false;
    chart.subscribeCrosshairMove((param) => {
      if (syncingCross) return;
      syncingCross = true;
      if (!param.point || param.logical == null) {
        macdChart.clearCrosshairPosition();
      } else {
        const idx = Math.round(param.logical);
        const mv = idx >= 0 && idx < analysis.bars.length ? analysis.macdLine[idx] : null;
        if (mv != null && Number.isFinite(mv)) {
          macdChart.setCrosshairPosition(mv, analysis.bars[idx].time as Time, macdLine as ISeriesApi<"Line", Time>);
        } else {
          macdChart.clearCrosshairPosition();
        }
      }
      syncingCross = false;
    });

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.floor(entry.contentRect.width);
        if (w > 100) {
          chart.applyOptions({ width: w });
          macdChart.applyOptions({ width: w });
        }
      }
    });
    observer.observe(mainEl);

    return () => {
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(syncMainToMacd);
      macdChart.timeScale().unsubscribeVisibleLogicalRangeChange(syncMacdToMain);
      observer.disconnect();
      macdChart.remove();
      chart.remove();
      mainChartRef.current = null;
      macdChartRef.current = null;
    };
  }, [analysis, isIntraday, resolvedIndices, tocEnabled, trade]);

  if (!trade) return null;

  return (
    <div
      className="fixed inset-0 z-70 flex items-center justify-center bg-black/45 p-3 backdrop-blur-[2px] sm:p-5"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-[#E6E1D6] bg-white shadow-[0_28px_80px_rgba(20,20,19,0.28)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Popup Header with Order Switcher & Quick Re-center */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2EFE8] bg-[#FAF9F5] px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="h-4 w-1 rounded-full bg-[#C6613F]" />
            <span className="text-sm font-extrabold text-[#141413]">
              {ticker} ({TF_LABEL[timeframe]}) · 第 {trade.tradeNumber} 笔订单波段复盘
            </span>
            <span
              className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${
                trade.side === "long"
                  ? "bg-[#ECFDF5] text-[#15803D]"
                  : "bg-[#FEF2F2] text-[#DC2626]"
              }`}
            >
              {trade.side === "long" ? "买入做多" : "卖出做空"}
              {trade.isOpenAtEnd ? "（未平）" : ""}
            </span>
            <span
              className={`rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${verdictBadgeClass(trade.verdict)}`}
            >
              {trade.verdictLabel}
            </span>
            <span className={`text-sm font-extrabold tabular-nums ${pctTone(trade.returnPct)}`}>
              {fmtPct(trade.returnPct)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {diagnoses.length > 1 ? (
              <div className="inline-flex items-center rounded-xl border border-[#E6E1D6] bg-white p-0.5 text-xs">
                <button
                  type="button"
                  disabled={tradeIdxInList <= 0}
                  onClick={() => setActiveTradeNum(diagnoses[tradeIdxInList - 1].tradeNumber)}
                  title="查看上一笔订单（快捷键 ←）"
                  className="rounded-lg px-2 py-1 font-semibold text-[#6B665C] transition-colors hover:text-[#141413] disabled:opacity-35"
                >
                  ← 上一笔
                </button>
                <span className="px-1.5 text-[11px] font-bold tabular-nums text-[#8A8377]">
                  {tradeIdxInList + 1}/{diagnoses.length}
                </span>
                <button
                  type="button"
                  disabled={tradeIdxInList >= diagnoses.length - 1}
                  onClick={() => setActiveTradeNum(diagnoses[tradeIdxInList + 1].tradeNumber)}
                  title="查看下一笔订单（快捷键 →）"
                  className="rounded-lg px-2 py-1 font-semibold text-[#6B665C] transition-colors hover:text-[#141413] disabled:opacity-35"
                >
                  下一笔 →
                </button>
              </div>
            ) : null}

            <button
              type="button"
              onClick={() => setTocEnabled((v) => !v)}
              className={`rounded-xl border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                tocEnabled
                  ? "border-[#E6E1D6] bg-white text-[#141413]"
                  : "border-[#E6E1D6] bg-[#FAF9F5] text-[#8A8377]"
              }`}
            >
              {tocEnabled ? "TOC染色" : "传统红绿"}
            </button>

            <button
              type="button"
              onClick={focusOnTradeRange}
              className="rounded-xl border border-[#E6E1D6] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#6B665C] transition-colors hover:border-[#C6613F]/50 hover:text-[#C6613F]"
            >
              定位订单
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-[#141413] px-3 py-1 text-xs font-bold text-white transition-opacity hover:opacity-90"
            >
              关闭
            </button>
          </div>
        </div>

        {/* Scrollable Chart + Order Explanation Body */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {/* Trade Execution Summary Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2EFE8] bg-white px-5 py-2 text-xs tabular-nums">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-[#6B665C]">
                入场：<strong className="text-[#141413]">{trade.entryLabel}</strong>{" "}
                <strong className={trade.side === "long" ? "text-[#15803D]" : "text-[#DC2626]"}>
                  {fmtPrice(trade.entryPrice)}
                </strong>
              </span>
              <span className="text-[#8A8377]">→</span>
              <span className="text-[#6B665C]">
                {trade.isOpenAtEnd ? "期末结算：" : "出场："}
                <strong className="text-[#141413]">{trade.exitLabel}</strong>{" "}
                <strong className="text-[#141413]">{fmtPrice(trade.exitPrice)}</strong>
              </span>
              <span className="rounded bg-[#FAF9F5] px-2 py-0.5 text-[11px] font-semibold text-[#6B665C]">
                持有 {trade.barsHeld} 根 K 线
              </span>
            </div>
            <div className="flex items-center gap-3 text-[11px]">
              <span className="text-[#15803D]">盘中最高浮盈 {fmtPct(trade.mfePct)}</span>
              <span className="text-[#DC2626]">盘中最大浮亏 {fmtPct(trade.maePct)}</span>
            </div>
          </div>

          {/* K-Line + Colored Wave Band + Synced MACD */}
          {loadingBars && bars.length === 0 ? (
            <div className="grid h-[472px] place-items-center text-xs text-[#8A8377]">
              正在加载该笔订单对应的历史 K 线波段…
            </div>
          ) : bars.length === 0 ? (
            <div className="grid h-[320px] place-items-center text-xs text-[#8A8377]">
              暂无该笔订单对应的 K 线数据
            </div>
          ) : (
            <div className="border-b border-[#E6E1D6] bg-white">
              <div ref={mainContainerRef} className="h-[360px] w-full select-none" />
              <div className="relative border-t border-[#E6E1D6]">
                <div ref={macdContainerRef} className="h-[112px] w-full select-none" />
                <div className="pointer-events-none absolute top-1 left-2.5 z-10 inline-flex items-center gap-2 rounded border border-[#E6E1D6]/40 bg-white/30 px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums text-[#6B665C]">
                  <span>MACD(12,26,9)</span>
                  <span className="text-[#2962FF]">
                    入场 DIF {trade.entrySnapshot.macd ?? "—"} / DEA {trade.entrySnapshot.signal ?? "—"}
                  </span>
                  <span className="text-[#8A8377]">→</span>
                  <span className="text-[#FF6D00]">
                    出场 DIF {trade.exitSnapshot.macd ?? "—"} / DEA {trade.exitSnapshot.signal ?? "—"}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Diagnosis Details Right Below the Chart */}
          <div className="space-y-2 bg-[#FAF9F5]/65 px-5 py-3.5 text-xs">
            <div className="space-y-1 leading-relaxed">
              {trade.positives.map((p, idx) => (
                <div key={`p-${idx}`} className="text-[#15803D]">
                  ✓ {p}
                </div>
              ))}
              {trade.mistakes.map((m, idx) => (
                <div key={`m-${idx}`} className="font-medium text-[#B91C1C]">
                  ✕ {m}
                </div>
              ))}
              {trade.exitNotes.map((n, idx) => (
                <div key={`e-${idx}`} className="text-[#524E46]">
                  • 出场：{n}
                </div>
              ))}
            </div>
            <div className="rounded-2xl border border-[#E8D5CB] bg-white px-3.5 py-2.5 leading-relaxed text-[#524E46]">
              <strong className="text-[#C6613F]">系统建议：</strong>
              {trade.suggestion}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
