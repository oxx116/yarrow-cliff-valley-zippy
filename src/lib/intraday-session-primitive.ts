import type {
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  PrimitivePaneViewZOrder,
  SeriesAttachedParameter,
  Time,
  UTCTimestamp,
} from "lightweight-charts";
import type { IntradaySessionSegment } from "@/lib/volume-profile";

function formatShortVolume(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0";
  if (value >= 1e8) return `${(value / 1e8).toFixed(2)}亿`;
  if (value >= 1e4) return `${(value / 1e4).toFixed(1)}万`;
  return Math.round(value).toLocaleString("en-US");
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return `rgba(61, 111, 143, ${alpha})`;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

type RenderedBand = {
  xLeft: number;
  xRight: number;
  color: string;
  label: string;
};

class SessionHighlightRenderer implements IPrimitivePaneRenderer {
  private band: RenderedBand | null;

  constructor(band: RenderedBand | null) {
    this.band = band;
  }

  draw(target: Parameters<IPrimitivePaneRenderer["draw"]>[0]) {
    if (!this.band) return;
    const { xLeft, xRight, color, label } = this.band;

    target.useBitmapCoordinateSpace(({ context: ctx, horizontalPixelRatio, verticalPixelRatio, bitmapSize, mediaSize }) => {
      const hpr = horizontalPixelRatio;
      const vpr = verticalPixelRatio;

      const leftPx = Math.round(Math.min(xLeft, xRight) * hpr);
      const rightPx = Math.round(Math.max(xLeft, xRight) * hpr);
      const bandW = Math.max(Math.round(8 * hpr), rightPx - leftPx);

      ctx.save();

      // Translucent vertical highlight band
      ctx.fillStyle = hexToRgba(color, 0.12);
      ctx.fillRect(leftPx, 0, bandW, bitmapSize.height);

      // Left & right dashed boundary lines
      ctx.strokeStyle = hexToRgba(color, 0.58);
      ctx.lineWidth = Math.max(1, Math.round(1.1 * hpr));
      ctx.setLineDash([Math.round(4 * vpr), Math.round(3 * vpr)]);
      ctx.beginPath();
      ctx.moveTo(leftPx + 0.5, 0);
      ctx.lineTo(leftPx + 0.5, bitmapSize.height);
      ctx.moveTo(leftPx + bandW - 0.5, 0);
      ctx.lineTo(leftPx + bandW - 0.5, bitmapSize.height);
      ctx.stroke();
      ctx.setLineDash([]);

      // Top indicator pill
      const fontSize = Math.round(10.5 * vpr);
      ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
      const textW = ctx.measureText(label).width;
      const padX = Math.round(7 * hpr);
      const pillW = Math.round(textW + padX * 2);
      const pillH = Math.round(18 * vpr);
      const centerPx = leftPx + bandW / 2;
      const maxX = Math.round((mediaSize.width - 8) * hpr) - pillW;
      const minX = Math.round(8 * hpr);
      const pillX = Math.min(maxX, Math.max(minX, Math.round(centerPx - pillW / 2)));
      const pillY = Math.round(8 * vpr);

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, Math.round(4 * hpr));
      ctx.fill();

      ctx.fillStyle = "#FFFFFF";
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.fillText(label, pillX + padX, pillY + pillH / 2 + Math.round(0.4 * vpr));

      ctx.restore();
    });
  }
}

class SessionHighlightPaneView implements IPrimitivePaneView {
  private primitive: IntradaySessionHighlightPrimitive;
  private rendered: RenderedBand | null = null;

  constructor(primitive: IntradaySessionHighlightPrimitive) {
    this.primitive = primitive;
  }

  zOrder(): PrimitivePaneViewZOrder {
    return "bottom";
  }

  update() {
    this.rendered = this.primitive.computeBand();
  }

  renderer(): IPrimitivePaneRenderer | null {
    if (!this.rendered) return null;
    return new SessionHighlightRenderer(this.rendered);
  }
}

export class IntradaySessionHighlightPrimitive implements ISeriesPrimitive<Time> {
  private attachedParam: SeriesAttachedParameter<Time> | null = null;
  private view: SessionHighlightPaneView;
  private segment: IntradaySessionSegment | null = null;

  constructor() {
    this.view = new SessionHighlightPaneView(this);
  }

  attached(param: SeriesAttachedParameter<Time>) {
    this.attachedParam = param;
    this.updateAllViews();
  }

  detached() {
    this.attachedParam = null;
  }

  updateAllViews() {
    this.view.update();
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return [this.view];
  }

  setSegment(segment: IntradaySessionSegment | null) {
    if (this.segment?.id === segment?.id && this.segment?.startTime === segment?.startTime) {
      return;
    }
    this.segment = segment;
    this.updateAllViews();
    this.attachedParam?.requestUpdate();
  }

  computeBand(): RenderedBand | null {
    if (!this.attachedParam || !this.segment) return null;
    const { startTime, endTime, color, name, timeRange, volume, share } = this.segment;
    if (startTime == null || endTime == null) return null;

    const timeScale = this.attachedParam.chart.timeScale();
    const x1 = timeScale.timeToCoordinate(startTime as UTCTimestamp);
    const x2 = timeScale.timeToCoordinate(endTime as UTCTimestamp);
    if (x1 === null && x2 === null) return null;

    const barSpacing = timeScale.options().barSpacing || 4;
    const pad = Math.max(3, barSpacing * 0.45);
    const xLeft = x1 != null ? x1 - pad : (x2 ?? 0) - pad;
    const xRight = x2 != null ? x2 + pad : (x1 ?? 0) + pad;

    const pct = `${(share * 100).toFixed(1)}%`;
    const label = `${name} ${timeRange} · ${formatShortVolume(volume)} (${pct})`;

    return {
      xLeft,
      xRight,
      color,
      label,
    };
  }
}
