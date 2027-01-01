import type {
  IChartApi,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesApi,
  ISeriesPrimitive,
  SeriesAttachedParameter,
  SeriesType,
  Time,
} from "lightweight-charts";
import type { ReplayPhase, ReplayTradeSide } from "./replay-core";

export type ReplayOverlayOpenLeg = {
  side: ReplayTradeSide;
  entryPrice: number;
  returnPct: number | null;
};

export type ReplayOverlayState = {
  phase: ReplayPhase;
  hoverTime: Time | null;
  hoverLabel: string;
  startTime: Time | null;
  startLabel: string;
  openLegs: ReplayOverlayOpenLeg[];
};

class ReplayOverlayRenderer implements IPrimitivePaneRenderer {
  private readonly getChart: () => IChartApi | null;
  private readonly getSeries: () => ISeriesApi<SeriesType, Time> | null;
  private readonly getState: () => ReplayOverlayState;

  constructor(
    getChart: () => IChartApi | null,
    getSeries: () => ISeriesApi<SeriesType, Time> | null,
    getState: () => ReplayOverlayState,
  ) {
    this.getChart = getChart;
    this.getSeries = getSeries;
    this.getState = getState;
  }

  draw(target: Parameters<IPrimitivePaneRenderer["draw"]>[0]): void {
    const chart = this.getChart();
    const series = this.getSeries();
    const state = this.getState();
    if (!chart || !series || state.phase === "idle") return;

    target.useBitmapCoordinateSpace((scope) => {
      const ctx = scope.context;
      const hRatio = scope.horizontalPixelRatio;
      const vRatio = scope.verticalPixelRatio;
      const width = scope.mediaSize.width;
      const height = scope.mediaSize.height;
      if (width <= 0 || height <= 0) return;

      ctx.save();
      ctx.scale(hRatio, vRatio);

      // 1. Picking start / end visual scissor cut line + dimmed right veil (TradingView Bar Replay style)
      if (state.phase === "picking-start" || state.phase === "picking-end") {
        const timeScale = chart.timeScale();
        const startX = state.startTime != null ? timeScale.timeToCoordinate(state.startTime) : null;
        const hoverX = state.hoverTime != null ? timeScale.timeToCoordinate(state.hoverTime) : null;

        if (state.phase === "picking-start" && hoverX != null) {
          // Dim future bars to the right of hovered cut line
          if (hoverX < width) {
            ctx.fillStyle = "rgba(20, 20, 19, 0.10)";
            ctx.fillRect(hoverX, 0, width - hoverX, height);
          }

          // Vertical terracotta scissor line
          ctx.beginPath();
          ctx.strokeStyle = "#C6613F";
          ctx.lineWidth = 1.6;
          ctx.setLineDash([5, 4]);
          ctx.moveTo(hoverX, 0);
          ctx.lineTo(hoverX, height);
          ctx.stroke();
          ctx.setLineDash([]);

          // Floating top tag
          const label = `✂ 点击设为起点${state.hoverLabel ? ` · ${state.hoverLabel}` : ""}`;
          drawPill(ctx, hoverX, 12, label, "#C6613F", "#FFFFFF", width);
        } else if (state.phase === "picking-end") {
          if (startX != null) {
            ctx.beginPath();
            ctx.strokeStyle = "#C6613F";
            ctx.lineWidth = 1.6;
            ctx.setLineDash([4, 3]);
            ctx.moveTo(startX, 0);
            ctx.lineTo(startX, height);
            ctx.stroke();
            ctx.setLineDash([]);
            drawPill(
              ctx,
              startX,
              12,
              `起点${state.startLabel ? ` ${state.startLabel}` : ""}`,
              "#C6613F",
              "#FFFFFF",
              width,
            );
          }

          if (hoverX != null) {
            // Highlight chosen wave band [startX, hoverX]
            if (startX != null && hoverX > startX) {
              ctx.fillStyle = "rgba(37, 99, 235, 0.08)";
              ctx.fillRect(startX, 0, hoverX - startX, height);
            }
            if (hoverX < width) {
              ctx.fillStyle = "rgba(20, 20, 19, 0.10)";
              ctx.fillRect(hoverX, 0, width - hoverX, height);
            }
            ctx.beginPath();
            ctx.strokeStyle = "#2563EB";
            ctx.lineWidth = 1.6;
            ctx.setLineDash([5, 4]);
            ctx.moveTo(hoverX, 0);
            ctx.lineTo(hoverX, height);
            ctx.stroke();
            ctx.setLineDash([]);
            const label = `点击设为终点${state.hoverLabel ? ` · ${state.hoverLabel}` : ""}`;
            drawPill(ctx, hoverX, 38, label, "#2563EB", "#FFFFFF", width);
          }
        }
      }

      // 2. Active replay open position entry cost dashed horizontal lines only
      // (No floating right-side text pill so latest K-lines are never obstructed; exact cost & P&L stay in the top replay bar)
      if (state.phase === "playing" && state.openLegs.length > 0) {
        for (const leg of state.openLegs) {
          const y = series.priceToCoordinate(leg.entryPrice);
          if (y == null || y < 4 || y > height - 4) continue;
          const isLong = leg.side === "long";
          ctx.beginPath();
          ctx.strokeStyle = isLong ? "rgba(21, 128, 61, 0.78)" : "rgba(220, 38, 38, 0.78)";
          ctx.lineWidth = 1.25;
          ctx.setLineDash([5, 4]);
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      ctx.restore();
    });
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  anchorX: number,
  y: number,
  text: string,
  bg: string,
  fg: string,
  maxWidth: number,
) {
  ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
  const tw = ctx.measureText(text).width;
  const padX = 8;
  const boxW = tw + padX * 2;
  const boxH = 22;
  const bx = Math.max(8, Math.min(maxWidth - boxW - 8, anchorX - boxW / 2));
  ctx.fillStyle = bg;
  roundRect(ctx, bx, y, boxW, boxH, 6);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(text, bx + padX, y + boxH / 2 + 0.5);
}

class ReplayOverlayPaneView implements IPrimitivePaneView {
  private readonly rendererImpl: ReplayOverlayRenderer;

  constructor(rendererImpl: ReplayOverlayRenderer) {
    this.rendererImpl = rendererImpl;
  }

  zOrder(): "top" {
    return "top";
  }

  renderer(): IPrimitivePaneRenderer {
    return this.rendererImpl;
  }
}

export class ReplayOverlayPrimitive implements ISeriesPrimitive<Time> {
  private chart: IChartApi | null = null;
  private series: ISeriesApi<SeriesType, Time> | null = null;
  private requestUpdate: (() => void) | null = null;
  private state: ReplayOverlayState = {
    phase: "idle",
    hoverTime: null,
    hoverLabel: "",
    startTime: null,
    startLabel: "",
    openLegs: [],
  };
  private readonly paneViewsList: ReplayOverlayPaneView[];

  constructor() {
    const renderer = new ReplayOverlayRenderer(
      () => this.chart,
      () => this.series,
      () => this.state,
    );
    this.paneViewsList = [new ReplayOverlayPaneView(renderer)];
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this.chart = param.chart;
    this.series = param.series;
    this.requestUpdate = param.requestUpdate;
  }

  detached(): void {
    this.chart = null;
    this.series = null;
    this.requestUpdate = null;
  }

  setState(next: ReplayOverlayState): void {
    this.state = next;
    this.requestUpdate?.();
  }

  updateAllViews(): void {
    // Renderer reads live coordinates during draw()
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this.paneViewsList;
  }
}
