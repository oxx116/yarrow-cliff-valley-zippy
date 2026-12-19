import type {
  IChartApi,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesApi,
  ISeriesPrimitive,
  PrimitivePaneViewZOrder,
  SeriesAttachedParameter,
  Time,
} from "lightweight-charts";
import type { DualMaBar, DualMaTimeframe } from "./dual-ma-core";
import {
  computeVisibleVrvp,
  DEFAULT_VRVP_OPTIONS,
  VRVP_COLORS,
  type VrvpLineStyle,
  type VrvpOptions,
  type VrvpProfile,
} from "./vrvp-core";

export type VrvpPrimitiveConfig = {
  bars: DualMaBar[];
  ltfBars?: DualMaBar[];
  timeframe: DualMaTimeframe;
  visible: boolean;
  options: VrvpOptions;
};

type DrawRow = {
  yTop: number;
  yBot: number;
  upFrac: number;
  totFrac: number;
  deltaSignedFrac: number;
  inVa: boolean;
};

type VrvpRenderState = {
  visible: boolean;
  options: VrvpOptions;
  rows: DrawRow[];
  pocY: number | null;
  pocPrice: number;
  vahY: number | null;
  vahPrice: number;
  valY: number | null;
  valPrice: number;
  xStart: number;
  xEnd: number;
};

function fmtPrice(v: number): string {
  return v >= 1000 ? v.toFixed(1) : v.toFixed(2);
}

function applyDash(ctx: CanvasRenderingContext2D, style: VrvpLineStyle, hpr: number) {
  if (style === "Solid") {
    ctx.setLineDash([]);
  } else if (style === "Dashed") {
    ctx.setLineDash([Math.round(5 * hpr), Math.round(4 * hpr)]);
  } else {
    ctx.setLineDash([Math.round(2 * hpr), Math.round(3 * hpr)]);
  }
}

class VrvpPaneRenderer implements IPrimitivePaneRenderer {
  constructor(private readonly state: VrvpRenderState) {}

  draw(target: Parameters<IPrimitivePaneRenderer["draw"]>[0]): void {
    const s = this.state;
    if (!s.visible || s.rows.length === 0) return;

    target.useBitmapCoordinateSpace(({ context: ctx, bitmapSize, horizontalPixelRatio: hpr, verticalPixelRatio: vpr }) => {
      const widthPx = bitmapSize.width;
      const heightPx = bitmapSize.height;
      const opts = s.options;
      const maxWidthPx = Math.max(4 * hpr, widthPx * (opts.widthPct / 100));

      ctx.save();

      // 1. Draw histogram rows (exact Pine Script Up/Down, Total, Delta modes)
      for (const row of s.rows) {
        const yTopPx = Math.round(row.yTop * vpr);
        const yBotPx = Math.round(row.yBot * vpr);
        if (yBotPx < 0 || yTopPx > heightPx) continue;

        const rowH = Math.max(1, yBotPx - yTopPx);
        const cUp = row.inVa ? VRVP_COLORS.vaUp : VRVP_COLORS.outUp;
        const cDown = row.inVa ? VRVP_COLORS.vaDown : VRVP_COLORS.outDown;

        if (opts.volMode === "Up/Down") {
          const totW = Math.round(row.totFrac * maxWidthPx);
          const upW = Math.min(totW, Math.round(row.upFrac * maxWidthPx));
          const downW = Math.max(0, totW - upW);
          if (totW <= 0) continue;

          if (opts.placement === "Left") {
            if (upW > 0) {
              ctx.fillStyle = cUp;
              ctx.fillRect(0, yTopPx, upW, rowH);
            }
            if (downW > 0) {
              ctx.fillStyle = cDown;
              ctx.fillRect(upW, yTopPx, downW, rowH);
            }
          } else {
            if (upW > 0) {
              ctx.fillStyle = cUp;
              ctx.fillRect(widthPx - upW, yTopPx, upW, rowH);
            }
            if (downW > 0) {
              ctx.fillStyle = cDown;
              ctx.fillRect(widthPx - totW, yTopPx, downW, rowH);
            }
          }
        } else if (opts.volMode === "Total") {
          const totW = Math.round(row.totFrac * maxWidthPx);
          if (totW <= 0) continue;
          ctx.fillStyle = cUp;
          if (opts.placement === "Left") {
            ctx.fillRect(0, yTopPx, totW, rowH);
          } else {
            ctx.fillRect(widthPx - totW, yTopPx, totW, rowH);
          }
        } else {
          const dW = Math.round(Math.abs(row.deltaSignedFrac) * maxWidthPx);
          if (dW <= 0) continue;
          ctx.fillStyle = row.deltaSignedFrac >= 0 ? cUp : cDown;
          if (opts.placement === "Left") {
            ctx.fillRect(0, yTopPx, dW, rowH);
          } else {
            ctx.fillRect(widthPx - dW, yTopPx, dW, rowH);
          }
        }
      }

      // 2. Draw POC & optional VAH/VAL horizontal lines
      const lineStartX = Math.max(0, Math.round(s.xStart * hpr));
      const lineEndX = opts.extendRight ? widthPx : Math.min(widthPx, Math.round(s.xEnd * hpr));

      const drawHorizontalLine = (
        yCoord: number | null,
        color: string,
        style: VrvpLineStyle,
        width: number,
        labelText?: string,
      ) => {
        if (yCoord == null) return;
        const yPx = Math.round(yCoord * vpr) + 0.5;
        if (yPx < -4 || yPx > heightPx + 4) return;

        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1, Math.round(width * hpr));
        applyDash(ctx, style, hpr);
        ctx.beginPath();
        ctx.moveTo(lineStartX, yPx);
        ctx.lineTo(lineEndX, yPx);
        ctx.stroke();
        ctx.setLineDash([]);

        if (opts.showLabels && labelText) {
          const fontSize = Math.round(9.5 * vpr);
          ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
          const textW = ctx.measureText(labelText).width;
          const padX = Math.round(5 * hpr);
          const pillW = Math.round(textW + padX * 2);
          const pillH = Math.round(14 * vpr);
          const pillX = Math.max(Math.round(4 * hpr), lineEndX - pillW - Math.round(8 * hpr));
          const pillY = Math.min(heightPx - pillH - Math.round(2 * vpr), Math.max(Math.round(2 * vpr), Math.round(yPx - pillH / 2)));

          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.roundRect(pillX, pillY, pillW, pillH, Math.round(3 * hpr));
          ctx.fill();

          ctx.fillStyle = "#FFFFFF";
          ctx.textBaseline = "middle";
          ctx.textAlign = "left";
          ctx.fillText(labelText, pillX + padX, pillY + pillH / 2 + Math.round(0.3 * vpr));
        }
        ctx.restore();
      };

      if (opts.showPoc) {
        drawHorizontalLine(s.pocY, VRVP_COLORS.poc, opts.pocStyle, opts.pocWidth, `POC $${fmtPrice(s.pocPrice)}`);
      }
      if (opts.showVaLines) {
        drawHorizontalLine(s.vahY, VRVP_COLORS.vaLine, "Dotted", 1, `VAH $${fmtPrice(s.vahPrice)}`);
        drawHorizontalLine(s.valY, VRVP_COLORS.vaLine, "Dotted", 1, `VAL $${fmtPrice(s.valPrice)}`);
      }

      ctx.restore();
    });
  }
}

class VrvpPaneView implements IPrimitivePaneView {
  private state: VrvpRenderState;

  constructor(initial: VrvpRenderState) {
    this.state = initial;
  }

  update(next: VrvpRenderState): void {
    this.state = next;
  }

  zOrder(): PrimitivePaneViewZOrder {
    // Draw behind candlesticks and moving averages so K-lines stay 100% crisp
    return "bottom";
  }

  renderer(): IPrimitivePaneRenderer {
    return new VrvpPaneRenderer(this.state);
  }
}

export class VrvpPrimitive implements ISeriesPrimitive<Time> {
  private chart: IChartApi | null = null;
  private series: ISeriesApi<"Candlestick", Time> | null = null;
  private requestUpdate: (() => void) | null = null;
  private config: VrvpPrimitiveConfig;
  private cachedKey = "";
  private cachedProfile: VrvpProfile | null = null;
  private lastNotifiedKey = "";
  private onProfileChange?: (profile: VrvpProfile | null) => void;

  private readonly view = new VrvpPaneView({
    visible: false,
    options: DEFAULT_VRVP_OPTIONS,
    rows: [],
    pocY: null,
    pocPrice: 0,
    vahY: null,
    vahPrice: 0,
    valY: null,
    valPrice: 0,
    xStart: 0,
    xEnd: 0,
  });

  constructor(
    initial: VrvpPrimitiveConfig,
    onProfileChange?: (profile: VrvpProfile | null) => void,
  ) {
    this.config = initial;
    this.onProfileChange = onProfileChange;
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this.chart = param.chart;
    this.series = param.series as ISeriesApi<"Candlestick", Time>;
    this.requestUpdate = param.requestUpdate;
    this.updateAllViews();
  }

  detached(): void {
    this.chart = null;
    this.series = null;
    this.requestUpdate = null;
  }

  setConfig(next: Partial<VrvpPrimitiveConfig>): void {
    this.config = {
      ...this.config,
      ...next,
      options: next.options ? { ...this.config.options, ...next.options } : this.config.options,
    };
    this.cachedKey = "";
    this.updateAllViews();
    this.requestUpdate?.();
  }

  updateAllViews(): void {
    const cfg = this.config;
    if (!cfg.visible || !this.chart || !this.series || cfg.bars.length < 2) {
      this.view.update({
        visible: false,
        options: cfg.options,
        rows: [],
        pocY: null,
        pocPrice: 0,
        vahY: null,
        vahPrice: 0,
        valY: null,
        valPrice: 0,
        xStart: 0,
        xEnd: 0,
      });
      if (this.lastNotifiedKey !== "hidden") {
        this.lastNotifiedKey = "hidden";
        this.onProfileChange?.(null);
      }
      return;
    }

    const logical = this.chart.timeScale().getVisibleLogicalRange();
    if (!logical) return;

    const total = cfg.bars.length;
    const startIdx = Math.max(0, Math.min(total - 1, Math.floor(logical.from)));
    const endIdx = Math.max(0, Math.min(total - 1, Math.ceil(logical.to)));
    if (endIdx - startIdx < 1) return;

    const opts = cfg.options;
    const cacheKey = `${cfg.timeframe}|${total}|${cfg.ltfBars?.length ?? 0}|${startIdx}|${endIdx}|${opts.rowsLayout}|${opts.rowSizeInput}|${opts.vaPct}|${opts.volMode}`;
    if (cacheKey !== this.cachedKey) {
      this.cachedKey = cacheKey;
      this.cachedProfile = computeVisibleVrvp(cfg.bars, cfg.timeframe, startIdx, endIdx, opts, cfg.ltfBars);
      if (this.lastNotifiedKey !== cacheKey) {
        this.lastNotifiedKey = cacheKey;
        this.onProfileChange?.(this.cachedProfile);
      }
    }

    const profile = this.cachedProfile;
    if (!profile) {
      this.view.update({
        visible: false,
        options: opts,
        rows: [],
        pocY: null,
        pocPrice: 0,
        vahY: null,
        vahPrice: 0,
        valY: null,
        valPrice: 0,
        xStart: 0,
        xEnd: 0,
      });
      return;
    }

    const pad = profile.rowStep * (opts.rowPadPct / 100);
    const drawRows: DrawRow[] = [];

    for (const r of profile.rows) {
      if (r.totalVol <= 0) continue;
      let rBot = r.priceBottom + pad;
      let rTop = r.priceTop - pad;
      if (rTop <= rBot) {
        rBot = r.priceBottom;
        rTop = r.priceTop;
      }
      const yTop = this.series.priceToCoordinate(rTop);
      const yBot = this.series.priceToCoordinate(rBot);
      if (yTop == null || yBot == null) continue;

      const delta = r.upVol - r.downVol;
      drawRows.push({
        yTop: Math.min(yTop, yBot),
        yBot: Math.max(yTop, yBot),
        upFrac: r.upVol / profile.maxRowVol,
        totFrac: r.totalVol / profile.maxRowVol,
        deltaSignedFrac: profile.maxDelta > 0 ? delta / profile.maxDelta : 0,
        inVa: r.inVa,
      });
    }

    const pocY = this.series.priceToCoordinate(profile.pocPrice);
    const vahY = this.series.priceToCoordinate(profile.vahPrice);
    const valY = this.series.priceToCoordinate(profile.valPrice);

    const timeScale = this.chart.timeScale();
    const xStartRaw = timeScale.timeToCoordinate(cfg.bars[startIdx].time as Time);
    const xEndRaw = timeScale.timeToCoordinate(cfg.bars[endIdx].time as Time);

    this.view.update({
      visible: true,
      options: opts,
      rows: drawRows,
      pocY,
      pocPrice: profile.pocPrice,
      vahY,
      vahPrice: profile.vahPrice,
      valY,
      valPrice: profile.valPrice,
      xStart: xStartRaw != null ? Math.max(0, xStartRaw) : 0,
      xEnd: xEndRaw != null ? Math.max(0, xEndRaw) : 0,
    });
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return [this.view];
  }
}
