import type {
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  PrimitivePaneViewZOrder,
  SeriesAttachedParameter,
  Time,
} from "lightweight-charts";
import type { DailyVolumeProfile } from "@/lib/volume-profile";

export type VolumeProfileDisplayMode = "focus" | "multi";

function formatShortVolume(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0";
  if (value >= 1e8) return `${(value / 1e8).toFixed(2)}亿`;
  if (value >= 1e4) return `${(value / 1e4).toFixed(1)}万`;
  return Math.round(value).toLocaleString("en-US");
}

type RenderedBin = {
  yTop: number;
  yBottom: number;
  width: number;
  low: number;
  high: number;
  mid: number;
  volume: number;
  share: number;
  isPoc: boolean;
  isHovered: boolean;
  buyRatio: number;
};

type RenderedProfile = {
  date: string;
  xCenter: number;
  barSpacing: number;
  maxWidth: number;
  emphasized: boolean;
  pinned: boolean;
  showBinLabels: boolean;
  pocY: number | null;
  pocPrice: number;
  dayTopY: number;
  dayBottomY: number;
  sourceInterval: "5m" | "15m" | "1h";
  bins: RenderedBin[];
};

class VolumeProfilePaneRenderer implements IPrimitivePaneRenderer {
  private items: RenderedProfile[];

  constructor(items: RenderedProfile[]) {
    this.items = items;
  }

  draw(target: Parameters<IPrimitivePaneRenderer["draw"]>[0]) {
    if (this.items.length === 0) return;

    target.useBitmapCoordinateSpace(({ context: ctx, horizontalPixelRatio, verticalPixelRatio, mediaSize }) => {
      const hpr = horizontalPixelRatio;
      const vpr = verticalPixelRatio;
      const paneWidth = mediaSize.width;
      const paneHeight = mediaSize.height;

      ctx.save();

      for (const item of this.items) {
        const halfCandle = Math.max(2, Math.min(item.barSpacing * 0.34, 8));
        const anchorOffset = item.emphasized ? halfCandle + 2 : Math.min(2, halfCandle * 0.4);
        const wouldOverflowRight =
          item.showBinLabels
            ? item.xCenter + anchorOffset + item.maxWidth > paneWidth - 90
            : item.xCenter + anchorOffset + item.maxWidth > paneWidth - 10;
        const direction = wouldOverflowRight && item.emphasized && !item.showBinLabels ? -1 : 1;
        const xOriginMedia =
          direction === 1
            ? item.emphasized
              ? item.xCenter + anchorOffset
              : item.xCenter - item.maxWidth * 0.1
            : item.xCenter - anchorOffset;

        const xOrigin = Math.round(xOriginMedia * hpr);
        const xCenterPx = Math.round(item.xCenter * hpr);
        const topPx = Math.round(item.dayTopY * vpr);
        const bottomPx = Math.round(item.dayBottomY * vpr);
        const maxWidthPx = Math.round(item.maxWidth * hpr);

        // Subtle focus highlight rail behind/around the active candle
        if (item.emphasized) {
          const railW = Math.max(Math.round(Math.max(item.barSpacing * 0.72, 10) * hpr), 8);
          ctx.fillStyle = item.pinned ? "rgba(198, 97, 63, 0.10)" : "rgba(61, 111, 143, 0.08)";
          ctx.fillRect(
            Math.round(xCenterPx - railW / 2),
            Math.max(0, topPx - Math.round(4 * vpr)),
            railW,
            Math.max(Math.round(8 * vpr), bottomPx - topPx + Math.round(8 * vpr)),
          );

          // Profile backdrop rail so horizontal volume bars read cleanly against gridlines
          const bgX = direction === 1 ? xOrigin : xOrigin - maxWidthPx;
          ctx.fillStyle = "rgba(250, 249, 245, 0.78)";
          ctx.fillRect(bgX, topPx, maxWidthPx, Math.max(2, bottomPx - topPx));

          // Vertical baseline separating candle from profile bars
          ctx.strokeStyle = item.pinned ? "rgba(198, 97, 63, 0.55)" : "rgba(61, 111, 143, 0.38)";
          ctx.lineWidth = Math.max(1, Math.round(1 * hpr));
          ctx.beginPath();
          ctx.moveTo(xOrigin + 0.5, topPx);
          ctx.lineTo(xOrigin + 0.5, bottomPx);
          ctx.stroke();
        }

        // Draw each horizontal price-bin volume bar
        for (const bin of item.bins) {
          if (bin.width <= 0) continue;
          const y1 = Math.round(Math.min(bin.yTop, bin.yBottom) * vpr);
          const y2 = Math.round(Math.max(bin.yTop, bin.yBottom) * vpr);
          const rawHeight = Math.max(Math.round(1.5 * vpr), y2 - y1);
          const gap = rawHeight > Math.round(4 * vpr) ? Math.max(1, Math.round(0.8 * vpr)) : 0;
          const barHeight = Math.max(1, rawHeight - gap);
          const barW = Math.max(Math.round(2 * hpr), Math.round(bin.width * hpr));
          const barX = direction === 1 ? xOrigin : xOrigin - barW;

          if (bin.isHovered) {
            ctx.fillStyle = bin.isPoc ? "rgba(198, 97, 63, 0.96)" : "rgba(45, 92, 126, 0.80)";
            ctx.fillRect(barX, y1, barW, barHeight);
            ctx.strokeStyle = "#141413";
            ctx.lineWidth = Math.max(1.25, Math.round(1.4 * hpr));
            ctx.strokeRect(barX + 0.5, y1 + 0.5, Math.max(1, barW - 1), Math.max(1, barHeight - 1));
          } else if (bin.isPoc) {
            ctx.fillStyle = item.emphasized ? "rgba(198, 97, 63, 0.86)" : "rgba(198, 97, 63, 0.64)";
            ctx.fillRect(barX, y1, barW, barHeight);
            ctx.strokeStyle = "rgba(166, 68, 37, 0.95)";
            ctx.lineWidth = Math.max(1, Math.round(1 * hpr));
            ctx.strokeRect(barX + 0.5, y1 + 0.5, Math.max(1, barW - 1), Math.max(1, barHeight - 1));
          } else {
            ctx.fillStyle = item.emphasized
              ? bin.buyRatio >= 0.5
                ? "rgba(45, 106, 79, 0.36)"
                : "rgba(61, 111, 143, 0.36)"
              : "rgba(61, 111, 143, 0.24)";
            ctx.fillRect(barX, y1, barW, barHeight);

            if (item.emphasized && barHeight >= Math.round(3 * vpr)) {
              ctx.strokeStyle =
                bin.buyRatio >= 0.5 ? "rgba(45, 106, 79, 0.52)" : "rgba(61, 111, 143, 0.50)";
              ctx.lineWidth = Math.max(0.75, 0.75 * hpr);
              ctx.strokeRect(barX + 0.5, y1 + 0.5, Math.max(1, barW - 1), Math.max(1, barHeight - 1));
            }
          }
        }

        // Draw POC dashed guide line
        if (item.pocY != null) {
          const pocYPx = Math.round(item.pocY * vpr) + 0.5;
          ctx.save();
          ctx.strokeStyle = item.emphasized ? "#C6613F" : "rgba(198, 97, 63, 0.75)";
          ctx.lineWidth = Math.max(1, Math.round((item.emphasized ? 1.4 : 1) * vpr));
          ctx.setLineDash([Math.round(3 * hpr), Math.round(2 * hpr)]);
          const lineStart =
            direction === 1
              ? Math.round((item.xCenter - halfCandle) * hpr)
              : Math.round((item.xCenter + halfCandle) * hpr);
          const lineEnd = direction === 1 ? xOrigin + maxWidthPx : xOrigin - maxWidthPx;
          ctx.beginPath();
          ctx.moveTo(lineStart, pocYPx);
          ctx.lineTo(lineEnd, pocYPx);
          ctx.stroke();
          ctx.restore();

          // Standalone POC pill only when full per-bin labels are disabled
          if (item.emphasized && !item.showBinLabels) {
            const label = `POC ${item.pocPrice.toFixed(2)}`;
            const fontSize = Math.round(10 * vpr);
            ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
            const textMetrics = ctx.measureText(label);
            const padX = Math.round(5 * hpr);
            const pillW = Math.round(textMetrics.width + padX * 2);
            const pillH = Math.round(15 * vpr);
            let pillX =
              direction === 1
                ? xOrigin + maxWidthPx + Math.round(4 * hpr)
                : xOrigin - maxWidthPx - pillW - Math.round(4 * hpr);
            const maxX = Math.round(paneWidth * hpr) - pillW - Math.round(4 * hpr);
            if (pillX > maxX) pillX = Math.max(Math.round(4 * hpr), xOrigin - pillW - Math.round(6 * hpr));
            if (pillX < Math.round(4 * hpr)) pillX = Math.round(4 * hpr);
            const pillY = Math.round(pocYPx - pillH / 2);

            ctx.fillStyle = "#C6613F";
            ctx.beginPath();
            ctx.roundRect(pillX, pillY, pillW, pillH, Math.round(3 * hpr));
            ctx.fill();

            ctx.fillStyle = "#FFFFFF";
            ctx.textBaseline = "middle";
            ctx.textAlign = "left";
            ctx.fillText(label, pillX + padX, pillY + pillH / 2 + Math.round(0.5 * vpr));
          }
        }

        // Direct text annotations for each Price Bin (when enabled in single-day detail view)
        if (item.emphasized && item.showBinLabels) {
          const nonZeroBins = item.bins.filter((b) => b.volume > 0);
          if (nonZeroBins.length > 0) {
            const avgBinHeightMedia =
              nonZeroBins.reduce((sum, b) => sum + Math.abs(b.yBottom - b.yTop), 0) /
              nonZeroBins.length;
            const showAll = avgBinHeightMedia > 14;

            // Choose candidate bins: all if tall enough (>14px), otherwise top 5 by volume + POC + hovered
            let candidates: RenderedBin[];
            if (showAll) {
              candidates = nonZeroBins;
            } else {
              const topFive = new Set(
                [...nonZeroBins]
                  .sort((a, b) => b.volume - a.volume)
                  .slice(0, 5),
              );
              candidates = nonZeroBins.filter((b) => topFive.has(b) || b.isPoc || b.isHovered);
            }

            // Priority order so hovered > POC > highest volume always win vertical spacing
            const prioritized = [...candidates].sort((a, b) => {
              if (a.isHovered !== b.isHovered) return a.isHovered ? -1 : 1;
              if (a.isPoc !== b.isPoc) return a.isPoc ? -1 : 1;
              return b.volume - a.volume;
            });

            const minVerticalGapMedia = 13.5;
            const placedCenters: number[] = [];
            const fontSizePx = Math.round(9.5 * vpr);
            const padXPx = Math.round(4 * hpr);
            const pillHPx = Math.round(13.5 * vpr);
            const maxRightPx = Math.round((paneWidth - 4) * hpr);

            for (const bin of prioritized) {
              const centerYMedia = (bin.yTop + bin.yBottom) / 2;
              if (centerYMedia < 8 || centerYMedia > paneHeight - 8) continue;
              if (placedCenters.some((y) => Math.abs(y - centerYMedia) < minVerticalGapMedia)) {
                continue;
              }
              placedCenters.push(centerYMedia);

              const priceStr = bin.mid.toFixed(2);
              const volStr = formatShortVolume(bin.volume);
              const pctStr = `${(bin.share * 100).toFixed(1)}%`;
              const text = bin.isPoc
                ? `POC ${priceStr} · ${volStr} (${pctStr})`
                : `${priceStr} · ${volStr} (${pctStr})`;

              ctx.font = `${bin.isPoc || bin.isHovered ? "600" : "500"} ${fontSizePx}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
              const textW = ctx.measureText(text).width;
              const pillW = Math.round(textW + padXPx * 2);
              const barW = Math.max(Math.round(2 * hpr), Math.round(bin.width * hpr));
              let pillX = xOrigin + barW + Math.round(4 * hpr);
              if (pillX + pillW > maxRightPx) {
                pillX = Math.max(Math.round(4 * hpr), maxRightPx - pillW);
              }
              const pillY = Math.round(centerYMedia * vpr - pillHPx / 2);

              if (bin.isHovered) {
                ctx.fillStyle = "#141413";
              } else if (bin.isPoc) {
                ctx.fillStyle = "rgba(253, 245, 241, 0.96)";
              } else {
                ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
              }

              ctx.beginPath();
              ctx.roundRect(pillX, pillY, pillW, pillHPx, Math.round(3 * hpr));
              ctx.fill();

              if (bin.isPoc && !bin.isHovered) {
                ctx.strokeStyle = "rgba(198, 97, 63, 0.55)";
                ctx.lineWidth = Math.max(0.75, 0.9 * hpr);
                ctx.stroke();
              } else if (!bin.isHovered) {
                ctx.strokeStyle = "rgba(230, 225, 214, 0.85)";
                ctx.lineWidth = Math.max(0.5, 0.75 * hpr);
                ctx.stroke();
              }

              ctx.fillStyle = bin.isHovered
                ? "#FFFFFF"
                : bin.isPoc
                  ? "#B54A28"
                  : "#4A463F";
              ctx.textBaseline = "middle";
              ctx.textAlign = "left";
              ctx.fillText(text, pillX + padXPx, pillY + pillHPx / 2 + Math.round(0.4 * vpr));
            }
          }
        }
      }

      ctx.restore();
    });
  }
}

class VolumeProfilePaneView implements IPrimitivePaneView {
  private primitive: DailyVolumeProfilePrimitive;
  private rendered: RenderedProfile[] = [];

  constructor(primitive: DailyVolumeProfilePrimitive) {
    this.primitive = primitive;
  }

  zOrder(): PrimitivePaneViewZOrder {
    return "top";
  }

  update() {
    this.rendered = this.primitive.computeRenderedProfiles();
  }

  renderer(): IPrimitivePaneRenderer | null {
    if (this.rendered.length === 0) return null;
    return new VolumeProfilePaneRenderer(this.rendered);
  }
}

export class DailyVolumeProfilePrimitive implements ISeriesPrimitive<Time> {
  private attachedParam: SeriesAttachedParameter<Time> | null = null;
  private view: VolumeProfilePaneView;
  private profiles: Record<string, DailyVolumeProfile> = {};
  private barDates: string[] = [];
  private mode: VolumeProfileDisplayMode = "focus";
  private hoveredDate: string | null = null;
  private pinnedDate: string | null = null;
  private hoveredPrice: number | null = null;
  private showBinLabels = false;
  private visibleMultiCount = 10;

  constructor() {
    this.view = new VolumeProfilePaneView(this);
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

  setData(barDates: string[], profiles: Record<string, DailyVolumeProfile>) {
    this.barDates = barDates;
    this.profiles = profiles;
    this.requestRedraw();
  }

  setMode(mode: VolumeProfileDisplayMode) {
    if (this.mode === mode) return;
    this.mode = mode;
    this.requestRedraw();
  }

  setHoveredDate(date: string | null) {
    if (this.hoveredDate === date) return;
    this.hoveredDate = date;
    this.requestRedraw();
  }

  setPinnedDate(date: string | null) {
    if (this.pinnedDate === date) return;
    this.pinnedDate = date;
    this.requestRedraw();
  }

  setHoveredPrice(price: number | null) {
    if (this.hoveredPrice === price) return;
    this.hoveredPrice = price;
    this.requestRedraw();
  }

  setShowBinLabels(show: boolean) {
    if (this.showBinLabels === show) return;
    this.showBinLabels = show;
    this.requestRedraw();
  }

  private requestRedraw() {
    this.updateAllViews();
    this.attachedParam?.requestUpdate();
  }

  computeRenderedProfiles(): RenderedProfile[] {
    if (!this.attachedParam || this.barDates.length === 0) return [];
    const { chart, series } = this.attachedParam;
    const timeScale = chart.timeScale();
    const visibleRange = timeScale.getVisibleLogicalRange();
    if (!visibleRange) return [];

    const fromIdx = Math.max(0, Math.floor(visibleRange.from));
    const toIdx = Math.min(this.barDates.length - 1, Math.ceil(visibleRange.to));
    if (toIdx < fromIdx) return [];

    const barSpacing = timeScale.options().barSpacing || 8;
    const targetDates = new Set<string>();
    const activeHoverDate = this.pinnedDate ? null : this.hoveredDate;

    if (this.mode === "multi") {
      let added = 0;
      for (let i = toIdx; i >= fromIdx && added < this.visibleMultiCount; i -= 1) {
        const d = this.barDates[i];
        if (this.profiles[d]) {
          targetDates.add(d);
          added += 1;
        }
      }
      if (this.pinnedDate && this.profiles[this.pinnedDate]) targetDates.add(this.pinnedDate);
      if (activeHoverDate && this.profiles[activeHoverDate]) targetDates.add(activeHoverDate);
    } else {
      // In focus mode:
      // - When locked (pinnedDate !== null), show ONLY the locked day's Volume Profile.
      // - When unlocked, show ONLY the currently hovered day's Volume Profile.
      // - When neither locked nor hovered (mouse left or blank area clicked), draw nothing.
      if (this.pinnedDate) {
        if (this.profiles[this.pinnedDate]) targetDates.add(this.pinnedDate);
      } else if (activeHoverDate && this.profiles[activeHoverDate]) {
        targetDates.add(activeHoverDate);
      }
    }

    const result: RenderedProfile[] = [];
    const orderedDates = [...targetDates].sort((a, b) => {
      const aEmph = a === activeHoverDate || a === this.pinnedDate ? 1 : 0;
      const bEmph = b === activeHoverDate || b === this.pinnedDate ? 1 : 0;
      return aEmph - bEmph;
    });

    for (const date of orderedDates) {
      const profile = this.profiles[date];
      if (!profile || profile.bins.length === 0 || profile.maxBinVolume <= 0) continue;

      const xCoord = timeScale.timeToCoordinate(date as Time);
      if (xCoord === null) continue;

      const isPinned = date === this.pinnedDate;
      const isHovered = date === activeHoverDate;
      const emphasized =
        this.mode === "focus"
          ? isHovered || isPinned
          : isHovered || isPinned;

      const maxWidth = emphasized
        ? this.showBinLabels
          ? Math.min(82, Math.max(46, barSpacing * 1.65))
          : this.mode === "focus"
            ? Math.min(92, Math.max(48, barSpacing * 2.5))
            : Math.min(76, Math.max(38, barSpacing * 1.45))
        : Math.max(8, Math.min(34, barSpacing * 0.78));

      const bins: RenderedBin[] = [];
      let dayTopY = Number.POSITIVE_INFINITY;
      let dayBottomY = Number.NEGATIVE_INFINITY;

      const totalVol = profile.totalVolume > 0 ? profile.totalVolume : 1;

      for (let idx = 0; idx < profile.bins.length; idx += 1) {
        const bin = profile.bins[idx];
        const yTop = series.priceToCoordinate(bin.high);
        const yBottom = series.priceToCoordinate(bin.low);
        if (yTop === null || yBottom === null) continue;
        dayTopY = Math.min(dayTopY, yTop, yBottom);
        dayBottomY = Math.max(dayBottomY, yTop, yBottom);
        const ratio = bin.volume / profile.maxBinVolume;
        const width = ratio > 0 ? Math.max(2, ratio * maxWidth) : 0;
        const buyRatio = bin.volume > 0 ? bin.buyVolume / bin.volume : 0.5;
        const isLast = idx === profile.bins.length - 1;
        const isHoveredBin =
          emphasized &&
          this.hoveredPrice != null &&
          this.hoveredPrice >= bin.low &&
          (isLast ? this.hoveredPrice <= bin.high : this.hoveredPrice < bin.high);

        bins.push({
          yTop,
          yBottom,
          width,
          low: bin.low,
          high: bin.high,
          mid: bin.mid,
          volume: bin.volume,
          share: bin.volume / totalVol,
          isPoc: bin.isPoc,
          isHovered: isHoveredBin,
          buyRatio,
        });
      }

      if (bins.length === 0 || !Number.isFinite(dayTopY) || !Number.isFinite(dayBottomY)) continue;

      const pocY = series.priceToCoordinate(profile.pocPrice);

      result.push({
        date,
        xCenter: xCoord,
        barSpacing,
        maxWidth,
        emphasized,
        pinned: isPinned,
        showBinLabels: this.showBinLabels,
        pocY,
        pocPrice: profile.pocPrice,
        dayTopY,
        dayBottomY,
        sourceInterval: profile.sourceInterval,
        bins,
      });
    }

    return result;
  }
}
