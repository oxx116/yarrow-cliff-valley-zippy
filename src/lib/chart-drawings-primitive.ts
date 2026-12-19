import type {
  IChartApi,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesApi,
  ISeriesPrimitive,
  Logical,
  PrimitivePaneViewZOrder,
  SeriesAttachedParameter,
  Time,
} from "lightweight-charts";

export type ChartDrawingShape = "line" | "ray" | "hline" | "arrow";
export type ChartDrawingStrokeStyle = "solid" | "dashed";
export type ChartDrawingTool = "none" | ChartDrawingShape;

export type DrawingAnchor = {
  /** Logical bar index (supports blank space to the right of latest bar). */
  logical: number;
  /** Optional bar time when placed on an existing candle. */
  time?: string | number;
  price: number;
};

export type ChartDrawing = {
  id: string;
  shape: ChartDrawingShape;
  style: ChartDrawingStrokeStyle;
  color: string;
  lineWidth: number;
  p1: DrawingAnchor;
  p2: DrawingAnchor;
};

export type ChartDrawingsState = {
  drawings: ChartDrawing[];
  draft: ChartDrawing | null;
  selectedId: string | null;
};

type ResolvedDrawing = {
  id: string;
  shape: ChartDrawingShape;
  style: ChartDrawingStrokeStyle;
  color: string;
  lineWidth: number;
  price1: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  selected: boolean;
  isDraft: boolean;
};

function fmtPrice(v: number): string {
  return v >= 1000 ? v.toFixed(1) : v.toFixed(2);
}

/** Extend ray from (x1, y1) through (x2, y2) to the canvas edge [0..width] x [0..height]. */
function extendRayToBounds(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width: number,
  height: number,
): { ex: number; ey: number } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (Math.hypot(dx, dy) < 0.5) return { ex: x2, ey: y2 };

  let bestT = Infinity;
  const tryT = (t: number) => {
    if (t >= 1 && t < bestT) bestT = t;
  };
  const margin = 4;
  if (dx > 1e-6) tryT((width + margin - x1) / dx);
  else if (dx < -1e-6) tryT((-margin - x1) / dx);
  if (dy > 1e-6) tryT((height + margin - y1) / dy);
  else if (dy < -1e-6) tryT((-margin - y1) / dy);

  if (!Number.isFinite(bestT)) return { ex: x2, ey: y2 };
  return { ex: x1 + dx * bestT, ey: y1 + dy * bestT };
}

function drawArrowhead(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  hpr: number,
  vpr: number,
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 2) return;

  const angle = Math.atan2(dy, dx);
  const headLen = Math.min(dist * 0.65, 13 * ((hpr + vpr) * 0.5));
  const halfAngle = Math.PI / 6.8;

  const leftX = x2 - headLen * Math.cos(angle - halfAngle);
  const leftY = y2 - headLen * Math.sin(angle - halfAngle);
  const rightX = x2 - headLen * Math.cos(angle + halfAngle);
  const rightY = y2 - headLen * Math.sin(angle + halfAngle);

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(leftX, leftY);
  ctx.lineTo(rightX, rightY);
  ctx.closePath();
  ctx.fill();
}

function drawHandle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  dpr: number,
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, Math.round(4.5 * dpr), 0, Math.PI * 2);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, Math.round(1.8 * dpr));
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.restore();
}

class ChartDrawingsPaneRenderer implements IPrimitivePaneRenderer {
  constructor(private readonly items: ResolvedDrawing[]) {}

  draw(target: Parameters<IPrimitivePaneRenderer["draw"]>[0]): void {
    if (this.items.length === 0) return;

    target.useBitmapCoordinateSpace(({ context: ctx, bitmapSize, horizontalPixelRatio: hpr, verticalPixelRatio: vpr }) => {
      const widthPx = bitmapSize.width;
      const heightPx = bitmapSize.height;
      const dpr = (hpr + vpr) * 0.5;
      ctx.save();

      for (const item of this.items) {
        const x1 = item.x1 * hpr;
        const y1 = item.y1 * vpr;
        const x2 = item.x2 * hpr;
        const y2 = item.y2 * vpr;

        ctx.save();
        if (item.isDraft) {
          ctx.globalAlpha = 0.85;
        }

        // 1. Horizontal Line (水平线): spans full chart width at y1 with crisp price pill
        if (item.shape === "hline") {
          const yLine = Math.round(y1) + 0.5;
          if (yLine >= -6 && yLine <= heightPx + 6) {
            if (item.selected) {
              ctx.save();
              ctx.strokeStyle = item.color;
              ctx.globalAlpha = 0.22;
              ctx.lineWidth = Math.max(5, Math.round((item.lineWidth + 5) * dpr));
              ctx.beginPath();
              ctx.moveTo(0, yLine);
              ctx.lineTo(widthPx, yLine);
              ctx.stroke();
              ctx.restore();
            }

            ctx.strokeStyle = item.color;
            ctx.lineWidth = Math.max(1.5, Math.round(item.lineWidth * dpr));
            if (item.style === "dashed") {
              ctx.setLineDash([Math.round(7 * hpr), Math.round(5 * hpr)]);
            } else {
              ctx.setLineDash([]);
            }
            ctx.beginPath();
            ctx.moveTo(0, yLine);
            ctx.lineTo(widthPx, yLine);
            ctx.stroke();
            ctx.setLineDash([]);

            // Compact price tag on the left-inside edge so it doesn't collide with right-side MA pills
            const tag = `$${fmtPrice(item.price1)}`;
            const fontSize = Math.round(9.5 * vpr);
            ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
            const textW = ctx.measureText(tag).width;
            const padX = Math.round(5 * hpr);
            const pillW = Math.round(textW + padX * 2);
            const pillH = Math.round(14 * vpr);
            const pillX = Math.round(8 * hpr);
            const pillY = Math.min(heightPx - pillH - Math.round(2 * vpr), Math.max(Math.round(2 * vpr), Math.round(yLine - pillH / 2)));

            ctx.fillStyle = item.color;
            ctx.beginPath();
            ctx.roundRect(pillX, pillY, pillW, pillH, Math.round(3 * hpr));
            ctx.fill();

            ctx.fillStyle = "#FFFFFF";
            ctx.textBaseline = "middle";
            ctx.textAlign = "left";
            ctx.fillText(tag, pillX + padX, pillY + pillH / 2 + Math.round(0.3 * vpr));

            if (item.selected) {
              drawHandle(ctx, Math.max(pillX + pillW + Math.round(18 * hpr), Math.min(widthPx - Math.round(16 * hpr), x1)), yLine, item.color, dpr);
            }
          }
          ctx.restore();
          continue;
        }

        // 2. Ray (射线), Line (直线), or Arrow (箭头)
        let endX = x2;
        let endY = y2;
        if (item.shape === "ray") {
          const ext = extendRayToBounds(x1, y1, x2, y2, widthPx, heightPx);
          endX = ext.ex;
          endY = ext.ey;
        }

        const dx = endX - x1;
        const dy = endY - y1;
        const dist = Math.hypot(dx, dy);

        if (item.selected && dist > 0.5) {
          ctx.save();
          ctx.strokeStyle = item.color;
          ctx.globalAlpha = 0.22;
          ctx.lineWidth = Math.max(5, Math.round((item.lineWidth + 5) * dpr));
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(endX, endY);
          ctx.stroke();
          ctx.restore();
        }

        let shaftEndX = endX;
        let shaftEndY = endY;
        if (item.shape === "arrow" && dist > 4) {
          const pullBack = Math.min(dist * 0.45, 9 * dpr);
          shaftEndX = endX - (dx / dist) * pullBack;
          shaftEndY = endY - (dy / dist) * pullBack;
        }

        ctx.strokeStyle = item.color;
        ctx.lineWidth = Math.max(1.5, Math.round(item.lineWidth * dpr));
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        if (item.style === "dashed" && item.shape !== "arrow") {
          ctx.setLineDash([Math.round(7 * hpr), Math.round(5 * hpr)]);
        } else {
          ctx.setLineDash([]);
        }

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(shaftEndX, shaftEndY);
        ctx.stroke();
        ctx.setLineDash([]);

        if (item.shape === "arrow") {
          drawArrowhead(ctx, x1, y1, endX, endY, item.color, hpr, vpr);
        }

        if (item.selected) {
          drawHandle(ctx, x1, y1, item.color, dpr);
          drawHandle(ctx, x2, y2, item.color, dpr);
        } else if (item.isDraft) {
          drawHandle(ctx, x1, y1, item.color, dpr * 0.85);
          if (item.shape === "ray") {
            drawHandle(ctx, x2, y2, item.color, dpr * 0.75);
          }
        }

        ctx.restore();
      }

      ctx.restore();
    });
  }
}

class ChartDrawingsPaneView implements IPrimitivePaneView {
  private items: ResolvedDrawing[] = [];

  update(next: ResolvedDrawing[]): void {
    this.items = next;
  }

  zOrder(): PrimitivePaneViewZOrder {
    return "top";
  }

  renderer(): IPrimitivePaneRenderer {
    return new ChartDrawingsPaneRenderer(this.items);
  }
}

function pointToSegmentDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-6) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function pointToRayDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-6) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, ((px - x1) * dx + (py - y1) * dy) / lenSq);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export class ChartDrawingsPrimitive implements ISeriesPrimitive<Time> {
  private chart: IChartApi | null = null;
  private series: ISeriesApi<"Candlestick", Time> | null = null;
  private requestUpdate: (() => void) | null = null;
  private state: ChartDrawingsState = { drawings: [], draft: null, selectedId: null };
  private resolved: ResolvedDrawing[] = [];
  private readonly view = new ChartDrawingsPaneView();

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

  setState(next: ChartDrawingsState): void {
    this.state = next;
    this.updateAllViews();
    this.requestUpdate?.();
  }

  /** Convert CSS pixel coordinates inside Pane 0 into a chart-anchored DrawingAnchor. */
  pointToAnchor(x: number, y: number): DrawingAnchor | null {
    if (!this.chart || !this.series) return null;
    const price = this.series.coordinateToPrice(y);
    const logical = this.chart.timeScale().coordinateToLogical(x);
    if (price == null || !Number.isFinite(price) || logical == null || !Number.isFinite(logical)) {
      return null;
    }
    const rawTime = this.chart.timeScale().coordinateToTime(x);
    let time: string | number | undefined;
    if (typeof rawTime === "string" || typeof rawTime === "number") {
      time = rawTime;
    } else if (rawTime && typeof rawTime === "object" && "year" in rawTime) {
      time = `${rawTime.year}-${String(rawTime.month).padStart(2, "0")}-${String(rawTime.day).padStart(2, "0")}`;
    }
    return { logical, time, price };
  }

  /** Hit-test existing completed drawings in CSS pixel coordinates (returns topmost matching id). */
  findHitDrawingId(x: number, y: number, tolerancePx = 8): string | null {
    return this.findHitTarget(x, y, null, tolerancePx)?.id ?? null;
  }

  /**
   * Hit-test handles ("p1" | "p2") of the currently selected drawing first, then line bodies.
   * Enables Futu-style endpoint & body drag editing!
   */
  findHitTarget(
    x: number,
    y: number,
    selectedId: string | null,
    tolerancePx = 8,
  ): { id: string; part: "p1" | "p2" | "body" } | null {
    if (selectedId) {
      const sel = this.resolved.find((item) => !item.isDraft && item.id === selectedId);
      if (sel) {
        if (sel.shape !== "hline") {
          if (Math.hypot(x - sel.x1, y - sel.y1) <= tolerancePx + 3) {
            return { id: sel.id, part: "p1" };
          }
          if (Math.hypot(x - sel.x2, y - sel.y2) <= tolerancePx + 3) {
            return { id: sel.id, part: "p2" };
          }
        }
      }
    }

    for (let i = this.resolved.length - 1; i >= 0; i -= 1) {
      const item = this.resolved[i];
      if (item.isDraft) continue;
      if (item.shape === "hline") {
        if (Math.abs(y - item.y1) <= tolerancePx) return { id: item.id, part: "body" };
      } else if (item.shape === "ray") {
        if (pointToRayDist(x, y, item.x1, item.y1, item.x2, item.y2) <= tolerancePx) {
          return { id: item.id, part: "body" };
        }
      } else if (pointToSegmentDist(x, y, item.x1, item.y1, item.x2, item.y2) <= tolerancePx) {
        return { id: item.id, part: "body" };
      }
    }
    return null;
  }

  /** Resolve a pixel delta on an anchor for smooth body translation dragging. */
  shiftAnchorByPixels(anchor: DrawingAnchor, dxPx: number, dyPx: number): DrawingAnchor | null {
    const resolved = this.resolveAnchor(anchor);
    if (!resolved) return null;
    return this.pointToAnchor(resolved.x + dxPx, resolved.y + dyPx);
  }

  private resolveAnchor(anchor: DrawingAnchor): { x: number; y: number } | null {
    if (!this.chart || !this.series) return null;
    const ts = this.chart.timeScale();
    let x: number | null = null;
    if (anchor.time !== undefined) {
      x = ts.timeToCoordinate(anchor.time as Time);
    }
    if (x == null) {
      x = ts.logicalToCoordinate(anchor.logical as Logical);
    }
    const y = this.series.priceToCoordinate(anchor.price);
    if (x == null || y == null || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { x, y };
  }

  updateAllViews(): void {
    const out: ResolvedDrawing[] = [];
    const list: Array<{ item: ChartDrawing; isDraft: boolean }> = this.state.drawings.map((d) => ({
      item: d,
      isDraft: false,
    }));
    if (this.state.draft) {
      list.push({ item: this.state.draft, isDraft: true });
    }

    for (const { item, isDraft } of list) {
      const a = this.resolveAnchor(item.p1);
      const b = item.shape === "hline" ? a : this.resolveAnchor(item.p2);
      if (!a || !b) continue;
      out.push({
        id: item.id,
        shape: item.shape,
        style: item.style,
        color: item.color,
        lineWidth: item.lineWidth,
        price1: item.p1.price,
        x1: a.x,
        y1: a.y,
        x2: b.x,
        y2: b.y,
        selected: !isDraft && item.id === this.state.selectedId,
        isDraft,
      });
    }

    this.resolved = out;
    this.view.update(out);
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return [this.view];
  }
}
