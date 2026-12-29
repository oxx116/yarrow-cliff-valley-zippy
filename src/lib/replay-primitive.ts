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

export type ReplayOverlayState = {
  phase: ReplayPhase;
  hoverTime: Time | null;
  hoverLabel: string;
  startTime: Time | null;
  startLabel: string;
  openEntryPrice: number | null;
  openSide: ReplayTradeSide | null;
  openReturnPct: number | null;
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

      // 2. Active replay open position entry cost dashed horizontal line
      if (state.phase === "playing" && state.openEntryPrice != null && state.openSide != null) {
        const y = series.priceToCoordinate(state.openEntryPrice);
        if (y != null && y >= 4 && y <= height - 4) {
          const isLong = state.openSide === "long";
          const color = isLong ? "#15803D" : "#DC2626";
          ctx.beginPath();
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.3;
          ctx.setLineDash([5, 4]);
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
          ctx.stroke();
          ctx.setLineDash([]);

          const pctStr =
            state.openReturnPct != null
              ? ` (${state.openReturnPct >= 0 ? "+" : ""}${state.openReturnPct.toFixed(2)}%)`
              : "";
          const text = `${isLong ? "做多成本" : "做空成本"} $${state.openEntryPrice.toFixed(2)}${pctStr}`;
          ctx.font = '600 10.5px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
          const tw = ctx.measureText(text).width;
          const padX = 7;
          const boxW = tw + padX * 2;
          const boxH = 19;
          const bx = Math.max(8, width - boxW - 10);
          const by = Math.max(4, Math.min(height - boxH - 4, y - boxH / 2));

          ctx.fillStyle = isLong ? "rgba(236, 253, 245, 0.96)" : "rgba(254, 242, 242, 0.96)";
          ctx.strokeStyle = color;
          ctx.lineWidth = 1;
          roundRect(ctx, bx, by, boxW, boxH, 5);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = color;
          ctx.textBaseline = "middle";
          ctx.textAlign = "left";
          ctx.fillText(text, bx + padX, by + boxH / 2 + 0.5);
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
    openEntryPrice: null,
    openSide: null,
    openReturnPct: null,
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
