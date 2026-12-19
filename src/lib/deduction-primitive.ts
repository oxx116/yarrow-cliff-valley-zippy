import type {
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  Logical,
  PrimitivePaneViewZOrder,
  SeriesAttachedParameter,
  Time,
} from "lightweight-charts";
import type { DeductionSnapshot, TwoBStructure } from "@/lib/dual-ma-core";

export type DeductionRayVisibility = {
  r20: boolean;
  r60: boolean;
  r120: boolean;
};

export type ZoneBand = {
  low: number;
  high: number;
  lowText: string;
  highText: string;
  role: "支撑" | "压力";
  strength: string;
  current: boolean;
};

type RenderedDot = {
  period: 20 | 60 | 120;
  x: number;
  y: number;
  price: number;
};

type RenderedRay = {
  period: 20 | 60 | 120;
  xStart: number;
  y: number;
  price: number;
  stroke: string;
  labelBg: string;
  labelText: string;
};

type RenderedTwoBLine = {
  xStart: number;
  y: number;
  lowA: number;
};

type RenderedTwoBZone = {
  xLeft: number;
  xRight: number;
  label: string;
};

type RenderedZoneBand = {
  yTop: number;
  yBottom: number;
  role: "支撑" | "压力";
  rolePrefix: string;
  lowText: string;
  highText: string;
  rangeText: string;
  strength: string;
  current: boolean;
};

type RenderedState = {
  refX: number | null;
  latestBarX: number | null;
  pinned: boolean;
  dots: RenderedDot[];
  rays: RenderedRay[];
  twoBLine: RenderedTwoBLine | null;
  twoBZone: RenderedTwoBZone | null;
  zoneBands: RenderedZoneBand[];
};

function fmtPrice(v: number): string {
  if (!Number.isFinite(v)) return "";
  return v >= 1000 ? v.toFixed(1) : v.toFixed(2);
}

class DeductionPaneRenderer implements IPrimitivePaneRenderer {
  private state: RenderedState | null;

  constructor(state: RenderedState | null) {
    this.state = state;
  }

  draw(target: Parameters<IPrimitivePaneRenderer["draw"]>[0]) {
    if (!this.state) return;
    const { refX, latestBarX, pinned, dots, rays, twoBLine, zoneBands } = this.state;

    target.useBitmapCoordinateSpace(({ context: ctx, horizontalPixelRatio, verticalPixelRatio, bitmapSize, mediaSize }) => {
      const hpr = horizontalPixelRatio;
      const vpr = verticalPixelRatio;
      const widthPx = bitmapSize.width;
      const heightPx = bitmapSize.height;

      ctx.save();

      // 1. Subtle vertical dashed reference line at refIdx (default latest bar, hovered bar, or pinned bar)
      if (refX != null && refX >= -2 && refX <= mediaSize.width + 2) {
        const xPx = Math.round(refX * hpr) + 0.5;
        ctx.strokeStyle = pinned ? "rgba(198, 97, 63, 0.52)" : "rgba(138, 131, 119, 0.36)";
        ctx.lineWidth = Math.max(1, Math.round((pinned ? 1.25 : 1) * hpr));
        ctx.setLineDash([Math.round(4 * vpr), Math.round(4 * vpr)]);
        ctx.beginPath();
        ctx.moveTo(xPx, 0);
        ctx.lineTo(xPx, heightPx);
        ctx.stroke();
        ctx.setLineDash([]);

        if (pinned) {
          // Small top terracotta pin indicator
          ctx.fillStyle = "#C6613F";
          ctx.beginPath();
          ctx.arc(xPx, Math.round(6 * vpr), Math.round(3 * hpr), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 2. Qualified 2B lowA horizontal dashed reference line
      if (twoBLine && twoBLine.y >= 4 && twoBLine.y <= mediaSize.height - 4) {
        const yPx = Math.round(twoBLine.y * vpr) + 0.5;
        const xStartPx = Math.max(0, Math.round(twoBLine.xStart * hpr));
        ctx.strokeStyle = "rgba(41, 171, 135, 0.72)";
        ctx.lineWidth = Math.max(1, Math.round(1.15 * hpr));
        ctx.setLineDash([Math.round(5 * hpr), Math.round(4 * hpr)]);
        ctx.beginPath();
        ctx.moveTo(xStartPx, yPx);
        ctx.lineTo(widthPx, yPx);
        ctx.stroke();
        ctx.setLineDash([]);

        const text = `2B A低点 $${fmtPrice(twoBLine.lowA)}`;
        const fontSize = Math.round(9.5 * vpr);
        ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
        const textW = ctx.measureText(text).width;
        const padX = Math.round(5 * hpr);
        const pillW = Math.round(textW + padX * 2);
        const pillH = Math.round(15 * vpr);
        const pillX = Math.min(widthPx - pillW - Math.round(6 * hpr), Math.max(Math.round(6 * hpr), xStartPx + Math.round(4 * hpr)));
        const pillY = Math.min(heightPx - pillH - Math.round(4 * vpr), Math.max(Math.round(4 * vpr), Math.round(yPx + 4 * vpr)));

        ctx.fillStyle = "rgba(232, 246, 238, 0.94)";
        ctx.strokeStyle = "rgba(41, 171, 135, 0.55)";
        ctx.lineWidth = Math.max(1, Math.round(0.8 * hpr));
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, pillW, pillH, Math.round(4 * hpr));
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#166534";
        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        ctx.fillText(text, pillX + padX, pillY + pillH / 2 + Math.round(0.3 * vpr));
      }

      // 3. Dynamic projection rays (20 / 60 / 120) extending right with non-overlapping right-side price badges
      const visibleRays = rays.filter((r) => r.y >= 2 && r.y <= mediaSize.height - 2);
      const labelPositions: Array<{ ray: RenderedRay; labelY: number }> = visibleRays
        .map((ray) => ({ ray, labelY: ray.y }))
        .sort((a, b) => a.labelY - b.labelY);

      const minGap = 16;
      for (let i = 1; i < labelPositions.length; i += 1) {
        if (labelPositions[i].labelY - labelPositions[i - 1].labelY < minGap) {
          labelPositions[i].labelY = labelPositions[i - 1].labelY + minGap;
        }
      }
      for (let i = labelPositions.length - 1; i >= 0; i -= 1) {
        const maxBottom = mediaSize.height - 10;
        if (labelPositions[i].labelY > maxBottom) {
          labelPositions[i].labelY = maxBottom - (labelPositions.length - 1 - i) * minGap;
        }
      }

      const labelYByPeriod = new Map<number, number>();
      for (const item of labelPositions) {
        labelYByPeriod.set(item.ray.period, item.labelY);
      }

      for (const ray of visibleRays) {
        const yPx = Math.round(ray.y * vpr) + 0.5;
        const xStartPx = Math.max(0, Math.round(ray.xStart * hpr));

        ctx.strokeStyle = ray.stroke;
        ctx.lineWidth = Math.max(1, Math.round(1.15 * hpr));
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(xStartPx, yPx);
        ctx.lineTo(widthPx, yPx);
        ctx.stroke();

        // Origin anchor tiny square on the max-close bar
        if (ray.xStart >= 0 && ray.xStart <= mediaSize.width) {
          ctx.fillStyle = ray.labelText;
          ctx.globalAlpha = 0.65;
          ctx.fillRect(Math.round(ray.xStart * hpr) - Math.round(2 * hpr), Math.round(yPx) - Math.round(2 * vpr), Math.round(4 * hpr), Math.round(4 * vpr));
          ctx.globalAlpha = 1;
        }

        // Right-aligned price pill
        const tag = `MA${ray.period}持续拐头线 $${fmtPrice(ray.price)}`;
        const fontSize = Math.round(9.5 * vpr);
        ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
        const textW = ctx.measureText(tag).width;
        const padX = Math.round(5 * hpr);
        const pillW = Math.round(textW + padX * 2);
        const pillH = Math.round(14.5 * vpr);
        const pillX = widthPx - pillW - Math.round(8 * hpr);
        const resolvedY = labelYByPeriod.get(ray.period) ?? ray.y;
        const pillY = Math.min(heightPx - pillH - Math.round(2 * vpr), Math.max(Math.round(2 * vpr), Math.round(resolvedY * vpr - pillH / 2)));

        ctx.fillStyle = ray.labelBg;
        ctx.strokeStyle = ray.stroke;
        ctx.lineWidth = Math.max(1, Math.round(0.8 * hpr));
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, pillW, pillH, Math.round(3.5 * hpr));
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = ray.labelText;
        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        ctx.fillText(tag, pillX + padX, pillY + pillH / 2 + Math.round(0.3 * vpr));
      }

      // 4. Three red deduction dots (#DC2626) 9px below each deduction candle's low + price label ("20 $xxx.xx")
      const placedBoxes: Array<{ x1: number; x2: number; y1: number; y2: number }> = [];
      for (const dot of dots) {
        if (dot.x < -10 || dot.x > mediaSize.width + 10) continue;
        const xPx = Math.round(dot.x * hpr);
        // Leave 9px gap below lower wick, clamp within bottom padding so price pill stays legible
        const yMedia = Math.min(mediaSize.height - 22, Math.max(8, dot.y + 9));
        const yPx = Math.round(yMedia * vpr);
        const radius = Math.max(3, Math.round(3.8 * hpr));

        // Subtle red outer halo for crisp contrast on white canvas
        ctx.fillStyle = "rgba(220, 38, 38, 0.20)";
        ctx.beginPath();
        ctx.arc(xPx, yPx, radius + Math.round(2.2 * hpr), 0, Math.PI * 2);
        ctx.fill();

        // Main red dot
        ctx.fillStyle = "#DC2626";
        ctx.strokeStyle = "#991B1B";
        ctx.lineWidth = Math.max(1, Math.round(1 * hpr));
        ctx.beginPath();
        ctx.arc(xPx, yPx, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Deduction price label ("20 $xxx.xx" / "60 $xxx.xx" / "120 $xxx.xx") underneath the red dot
        const label = `${dot.period} $${fmtPrice(dot.price)}`;
        const fontSize = Math.round(9.5 * vpr);
        ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
        const textW = ctx.measureText(label).width;
        const padX = Math.round(4.5 * hpr);
        const boxW = Math.round(textW + padX * 2);
        const boxH = Math.round(14 * vpr);
        const boxX = Math.min(
          widthPx - boxW - Math.round(4 * hpr),
          Math.max(Math.round(4 * hpr), Math.round(xPx - boxW / 2)),
        );
        let boxY = Math.round(yPx + radius + 3 * vpr);

        // Simple vertical stagger if two dot price pills overlap horizontally
        for (const prev of placedBoxes) {
          const overlapX = boxX < prev.x2 + Math.round(3 * hpr) && boxX + boxW > prev.x1 - Math.round(3 * hpr);
          const overlapY = boxY < prev.y2 + Math.round(2 * vpr) && boxY + boxH > prev.y1 - Math.round(2 * vpr);
          if (overlapX && overlapY) {
            boxY = prev.y2 + Math.round(3 * vpr);
          }
        }
        boxY = Math.min(heightPx - boxH - Math.round(2 * vpr), Math.max(Math.round(2 * vpr), boxY));
        placedBoxes.push({ x1: boxX, x2: boxX + boxW, y1: boxY, y2: boxY + boxH });

        ctx.fillStyle = "rgba(254, 242, 242, 0.96)";
        ctx.strokeStyle = "rgba(220, 38, 38, 0.48)";
        ctx.lineWidth = Math.max(1, Math.round(0.8 * hpr));
        ctx.beginPath();
        ctx.roundRect(boxX, boxY, boxW, boxH, Math.round(3.5 * hpr));
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#B91C1C";
        ctx.textBaseline = "middle";
        ctx.textAlign = "center";
        ctx.fillText(label, boxX + boxW / 2, boxY + boxH / 2 + Math.round(0.3 * vpr));
      }

      // 5. Support & Resistance Solid Upper/Lower Lines with Embedded Center Text ("─── 压力 700 ───", no background box)
      //    - The solid line breaks cleanly around the text so the text sits inlaid directly inside the line.
      //    - If two lines (e.g. 压力 690 & 支撑 680) are vertically close, stagger their horizontal inlay positions so they never collide.
      //    - Off-screen bands (above/below current Y viewport) render an inlaid edge line ("─── ↑ 压力 132–150 ───" / "─── ↓ 支撑 392–435 ───").
      const sortedBands = [...zoneBands].sort((a, b) => a.yTop - b.yTop);
      const placedInlays: Array<{ x1: number; x2: number; y: number }> = [];

      const drawInlaidSolidLine = (
        yPx: number,
        text: string,
        lineStroke: string,
        textColor: string,
        dashed = false,
      ) => {
        const fontSize = Math.round(10.5 * vpr);
        ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
        const textW = ctx.measureText(text).width;
        const gap = Math.round(6 * hpr);
        const halfSpan = textW / 2 + gap;

        // Keep inlaid text strictly to the RIGHT of the latest visible candle whenever open space exists,
        // and cleanly to the LEFT of the right-side purple "MA持续拐头线" badges — never jumping left onto K-lines!
        const rightReserve = Math.round(168 * hpr);
        const maxCenterX = Math.max(halfSpan + Math.round(16 * hpr), widthPx - halfSpan - rightReserve);
        const candleClearX =
          latestBarX != null && latestBarX > 0 && latestBarX * hpr < maxCenterX - halfSpan - Math.round(28 * hpr)
            ? Math.round(latestBarX * hpr + halfSpan + 24 * hpr)
            : Math.round(widthPx * 0.56);
        const minCenterX = Math.min(maxCenterX, Math.max(halfSpan + Math.round(16 * hpr), candleClearX));

        const span = Math.max(0, maxCenterX - minCenterX);
        const step = Math.round(textW + 26 * hpr);
        const candidates = [
          minCenterX + Math.round(span * 0.18),
          minCenterX + Math.round(span * 0.18) + step,
          minCenterX + Math.round(span * 0.18) + step * 2,
          minCenterX + Math.round(span * 0.55),
          maxCenterX,
        ].map((cx) => Math.min(maxCenterX, Math.max(minCenterX, Math.round(cx))));

        let centerX = candidates[0];
        const minVertClearance = Math.round(15 * vpr);
        for (const cx of candidates) {
          const x1 = cx - halfSpan;
          const x2 = cx + halfSpan;
          const collides = placedInlays.some(
            (prev) =>
              Math.abs(prev.y - yPx) < minVertClearance &&
              x1 < prev.x2 + Math.round(10 * hpr) &&
              x2 > prev.x1 - Math.round(10 * hpr),
          );
          if (!collides) {
            centerX = cx;
            break;
          }
        }

        const textLeft = centerX - halfSpan;
        const textRight = centerX + halfSpan;
        placedInlays.push({ x1: textLeft, x2: textRight, y: yPx });

        // Draw solid line split cleanly into left & right segments around the embedded text
        const lineY = Math.round(yPx) + 0.5;
        ctx.strokeStyle = lineStroke;
        ctx.lineWidth = Math.max(1, Math.round(1 * vpr));
        ctx.setLineDash(dashed ? [Math.round(4 * hpr), Math.round(3 * hpr)] : []);
        ctx.beginPath();
        if (textLeft > 0) {
          ctx.moveTo(0, lineY);
          ctx.lineTo(textLeft, lineY);
        }
        if (textRight < widthPx) {
          ctx.moveTo(textRight, lineY);
          ctx.lineTo(widthPx, lineY);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        // Draw crisp embedded text directly inside the line gap (no background box)
        ctx.fillStyle = textColor;
        ctx.textBaseline = "middle";
        ctx.textAlign = "center";
        ctx.fillText(text, centerX, lineY);
      };

      for (const band of sortedBands) {
        const isOffAbove = band.yBottom < 0;
        const isOffBelow = band.yTop > mediaSize.height;
        const isRes = band.role === "压力";

        const lineStroke = isRes ? "rgba(225, 29, 72, 0.58)" : "rgba(16, 185, 129, 0.62)";
        const textColor = isRes ? "#BE123C" : "#047857";

        if (isOffAbove) {
          drawInlaidSolidLine(Math.round(9 * vpr), `↑ ${band.role} ${band.lowText}–${band.highText}`, lineStroke, textColor, true);
          continue;
        }
        if (isOffBelow) {
          drawInlaidSolidLine(heightPx - Math.round(9 * vpr), `↓ ${band.role} ${band.lowText}–${band.highText}`, lineStroke, textColor, true);
          continue;
        }

        const rawTopPx = Math.round(band.yTop * vpr);
        const rawBottomPx = Math.round(band.yBottom * vpr);
        const topInView = rawTopPx >= Math.round(6 * vpr) && rawTopPx <= heightPx - Math.round(6 * vpr);
        const bottomInView = rawBottomPx >= Math.round(6 * vpr) && rawBottomPx <= heightPx - Math.round(6 * vpr);

        if (topInView) {
          drawInlaidSolidLine(rawTopPx, `${band.role} ${band.highText}`, lineStroke, textColor, false);
        }
        if (bottomInView && band.lowText !== band.highText) {
          drawInlaidSolidLine(rawBottomPx, `${band.role} ${band.lowText}`, lineStroke, textColor, false);
        }
      }

      ctx.restore();
    });
  }
}

class TwoBBackdropRenderer implements IPrimitivePaneRenderer {
  private zone: RenderedTwoBZone | null;
  private zoneBands: RenderedZoneBand[];

  constructor(zone: RenderedTwoBZone | null, zoneBands: RenderedZoneBand[]) {
    this.zone = zone;
    this.zoneBands = zoneBands;
  }

  draw(target: Parameters<IPrimitivePaneRenderer["draw"]>[0]) {
    if (!this.zone && this.zoneBands.length === 0) return;

    target.useBitmapCoordinateSpace(({ context: ctx, horizontalPixelRatio, verticalPixelRatio, bitmapSize, mediaSize }) => {
      const hpr = horizontalPixelRatio;
      const vpr = verticalPixelRatio;

      ctx.save();

      // A. Horizontal Support & Resistance Gradient Bands (airy left-to-right gradient, minimum 3px visible ribbon for narrow zones)
      for (const band of this.zoneBands) {
        if (band.yBottom < 0 || band.yTop > mediaSize.height) continue;
        const rawTopPx = Math.round(band.yTop * vpr);
        const rawBottomPx = Math.round(band.yBottom * vpr);
        let topPx = Math.max(0, rawTopPx);
        let bottomPx = Math.min(bitmapSize.height, rawBottomPx);
        const minRibbon = Math.round(3 * vpr);
        if (bottomPx - topPx < minRibbon) {
          const mid = Math.round((topPx + bottomPx) / 2);
          topPx = Math.max(0, mid - Math.round(minRibbon / 2));
          bottomPx = Math.min(bitmapSize.height, topPx + minRibbon);
        }
        const bandH = bottomPx - topPx;
        if (bandH <= 0) continue;

        const isRes = band.role === "压力";
        // Delicate horizontal gradient tint between the upper & lower dashed lines
        const grad = ctx.createLinearGradient(0, topPx, bitmapSize.width, topPx);
        if (isRes) {
          grad.addColorStop(0, "rgba(225, 29, 72, 0.02)");
          grad.addColorStop(0.55, "rgba(225, 29, 72, 0.05)");
          grad.addColorStop(1, "rgba(225, 29, 72, 0.095)");
        } else {
          grad.addColorStop(0, "rgba(16, 185, 129, 0.02)");
          grad.addColorStop(0.55, "rgba(16, 185, 129, 0.05)");
          grad.addColorStop(1, "rgba(16, 185, 129, 0.095)");
        }
        ctx.fillStyle = grad;
        ctx.fillRect(0, topPx, bitmapSize.width, bandH);
      }

      // B. Vertical 2B Structure Highlight Band (A -> 2B confirm)
      if (this.zone) {
        const { xLeft, xRight, label } = this.zone;
        if (xRight >= 0 && xLeft <= mediaSize.width) {
          const leftPx = Math.max(0, Math.round(xLeft * hpr));
          const rightPx = Math.min(bitmapSize.width, Math.round(xRight * hpr));
          const bandW = rightPx - leftPx;
          if (bandW > 1) {
            ctx.fillStyle = "rgba(41, 171, 135, 0.095)";
            ctx.fillRect(leftPx, 0, bandW, bitmapSize.height);

            ctx.strokeStyle = "rgba(41, 171, 135, 0.42)";
            ctx.lineWidth = Math.max(1, Math.round(1 * hpr));
            ctx.setLineDash([Math.round(4 * vpr), Math.round(3 * vpr)]);
            ctx.beginPath();
            if (xLeft >= 0) {
              ctx.moveTo(leftPx + 0.5, 0);
              ctx.lineTo(leftPx + 0.5, bitmapSize.height);
            }
            if (xRight <= mediaSize.width) {
              ctx.moveTo(rightPx - 0.5, 0);
              ctx.lineTo(rightPx - 0.5, bitmapSize.height);
            }
            ctx.stroke();
            ctx.setLineDash([]);

            const fontSize = Math.round(9.5 * vpr);
            ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
            const textW = ctx.measureText(label).width;
            const padX = Math.round(5.5 * hpr);
            const pillW = Math.round(textW + padX * 2);
            const pillH = Math.round(15.5 * vpr);
            if (bandW >= Math.round(28 * hpr)) {
              const centerX = leftPx + bandW / 2;
              const pillX = Math.min(
                bitmapSize.width - pillW - Math.round(6 * hpr),
                Math.max(Math.round(6 * hpr), Math.round(centerX - pillW / 2)),
              );
              const pillY = Math.round(6 * vpr);

              ctx.fillStyle = "rgba(236, 253, 245, 0.92)";
              ctx.strokeStyle = "rgba(41, 171, 135, 0.45)";
              ctx.lineWidth = Math.max(1, Math.round(0.8 * hpr));
              ctx.beginPath();
              ctx.roundRect(pillX, pillY, pillW, pillH, Math.round(4 * hpr));
              ctx.fill();
              ctx.stroke();

              ctx.fillStyle = "#15803D";
              ctx.textBaseline = "middle";
              ctx.textAlign = "left";
              ctx.fillText(label, pillX + padX, pillY + pillH / 2 + Math.round(0.3 * vpr));
            }
          }
        }
      }

      ctx.restore();
    });
  }
}

class TwoBBackdropPaneView implements IPrimitivePaneView {
  private primitive: DeductionPrimitive;
  private zone: RenderedTwoBZone | null = null;
  private zoneBands: RenderedZoneBand[] = [];

  constructor(primitive: DeductionPrimitive) {
    this.primitive = primitive;
  }

  zOrder(): PrimitivePaneViewZOrder {
    return "bottom";
  }

  update() {
    const state = this.primitive.computeRenderState();
    this.zone = state?.twoBZone ?? null;
    this.zoneBands = state?.zoneBands ?? [];
  }

  renderer(): IPrimitivePaneRenderer | null {
    if (!this.zone && this.zoneBands.length === 0) return null;
    return new TwoBBackdropRenderer(this.zone, this.zoneBands);
  }
}

class DeductionPaneView implements IPrimitivePaneView {
  private primitive: DeductionPrimitive;
  private rendered: RenderedState | null = null;

  constructor(primitive: DeductionPrimitive) {
    this.primitive = primitive;
  }

  zOrder(): PrimitivePaneViewZOrder {
    return "top";
  }

  update() {
    this.rendered = this.primitive.computeRenderState();
  }

  renderer(): IPrimitivePaneRenderer | null {
    if (!this.rendered) return null;
    return new DeductionPaneRenderer(this.rendered);
  }
}

export class DeductionPrimitive implements ISeriesPrimitive<Time> {
  private attachedParam: SeriesAttachedParameter<Time> | null = null;
  private backdropView: TwoBBackdropPaneView;
  private view: DeductionPaneView;
  private snapshot: DeductionSnapshot | null = null;
  private pinned = false;
  private rayVisibility: DeductionRayVisibility = { r20: true, r60: true, r120: true };
  private twoB: TwoBStructure | null = null;
  private showTwoBHighlight = true;
  private zones: ZoneBand[] = [];
  private showZones = true;

  constructor() {
    this.backdropView = new TwoBBackdropPaneView(this);
    this.view = new DeductionPaneView(this);
  }

  attached(param: SeriesAttachedParameter<Time>) {
    this.attachedParam = param;
    this.updateAllViews();
  }

  detached() {
    this.attachedParam = null;
  }

  updateAllViews() {
    this.backdropView.update();
    this.view.update();
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return [this.backdropView, this.view];
  }

  setState(options: {
    snapshot: DeductionSnapshot | null;
    pinned: boolean;
    rayVisibility: DeductionRayVisibility;
    twoB: TwoBStructure | null;
    showTwoBHighlight?: boolean;
    zones?: ZoneBand[];
    showZones?: boolean;
  }) {
    this.snapshot = options.snapshot;
    this.pinned = options.pinned;
    this.rayVisibility = options.rayVisibility;
    this.twoB = options.twoB;
    if (options.showTwoBHighlight !== undefined) {
      this.showTwoBHighlight = options.showTwoBHighlight;
    }
    if (options.zones !== undefined) {
      this.zones = options.zones;
    }
    if (options.showZones !== undefined) {
      this.showZones = options.showZones;
    }
    this.updateAllViews();
    this.attachedParam?.requestUpdate();
  }

  private resolveX(time: string | number, index: number): number | null {
    if (!this.attachedParam) return null;
    const ts = this.attachedParam.chart.timeScale();
    const byTime = ts.timeToCoordinate(time as Time);
    if (byTime != null) return byTime;
    const byLogical = ts.logicalToCoordinate(index as Logical);
    return byLogical ?? null;
  }

  computeRenderState(): RenderedState | null {
    if (!this.attachedParam) return null;
    const series = this.attachedParam.series;

    const dots: RenderedDot[] = [];
    const rays: RenderedRay[] = [];
    let refX: number | null = null;

    if (this.snapshot) {
      refX = this.resolveX(this.snapshot.refTime, this.snapshot.refIdx);

      const pointList = [
        this.snapshot.points.p20,
        this.snapshot.points.p60,
        this.snapshot.points.p120,
      ];
      for (const pt of pointList) {
        if (!pt) continue;
        const x = this.resolveX(pt.time, pt.index);
        const y = series.priceToCoordinate(pt.low);
        if (x != null && y != null) {
          dots.push({ period: pt.period, x, y, price: pt.price });
        }
      }

      const raySpecs = [
        {
          enabled: this.rayVisibility.r20,
          ray: this.snapshot.rays.r20,
          stroke: "rgba(147, 51, 234, 0.72)",
          labelBg: "rgba(250, 245, 255, 0.95)",
          labelText: "#7E22CE",
        },
        {
          enabled: this.rayVisibility.r60,
          ray: this.snapshot.rays.r60,
          stroke: "rgba(126, 34, 206, 0.62)",
          labelBg: "rgba(250, 245, 255, 0.95)",
          labelText: "#6B21A8",
        },
        {
          enabled: this.rayVisibility.r120,
          ray: this.snapshot.rays.r120,
          stroke: "rgba(107, 33, 168, 0.52)",
          labelBg: "rgba(250, 245, 255, 0.95)",
          labelText: "#581C87",
        },
      ];

      for (const spec of raySpecs) {
        if (!spec.enabled || !spec.ray) continue;
        const y = series.priceToCoordinate(spec.ray.price);
        if (y == null) continue;
        const rawX = this.resolveX(spec.ray.startTime, spec.ray.startIdx);
        const xStart = rawX != null ? rawX : 0;
        rays.push({
          period: spec.ray.period,
          xStart,
          y,
          price: spec.ray.price,
          stroke: spec.stroke,
          labelBg: spec.labelBg,
          labelText: spec.labelText,
        });
      }
    }

    let twoBLine: RenderedTwoBLine | null = null;
    let twoBZone: RenderedTwoBZone | null = null;
    if (this.twoB && this.twoB.qualified) {
      const y = series.priceToCoordinate(this.twoB.lowA);
      const rawStartX = this.resolveX(this.twoB.timeA, this.twoB.idxA);
      if (y != null) {
        twoBLine = {
          xStart: rawStartX != null ? rawStartX : 0,
          y,
          lowA: this.twoB.lowA,
        };
      }
      if (this.showTwoBHighlight) {
        const endIdx = this.twoB.idxConfirm ?? this.twoB.idxRecover;
        const endTime = this.twoB.timeConfirm ?? this.twoB.timeRecover;
        const rawEndX = this.resolveX(endTime, endIdx);
        if (rawStartX != null || rawEndX != null) {
          const barSpacing = this.attachedParam.chart.timeScale().options().barSpacing || 6;
          const pad = Math.max(4, barSpacing * 0.55);
          const xLeft = (rawStartX ?? -1000) - pad;
          const xRight = (rawEndX ?? 10000) + pad;
          const startShort = this.twoB.labelA.replace(/^\d{4}-/, "").replace(/ ET$/, "");
          const endShort = (this.twoB.labelConfirm ?? this.twoB.labelRecover).replace(/^\d{4}-/, "").replace(/ ET$/, "");
          twoBZone = {
            xLeft: Math.min(xLeft, xRight),
            xRight: Math.max(xLeft, xRight),
            label: `2B 区间 ${startShort} → ${endShort}`,
          };
        }
      }
    }

    const zoneBands: RenderedZoneBand[] = [];
    if (this.showZones && this.zones.length > 0) {
      for (const z of this.zones) {
        const yHigh = series.priceToCoordinate(z.high);
        const yLow = series.priceToCoordinate(z.low);
        if (yHigh == null || yLow == null) continue;
        zoneBands.push({
          yTop: Math.min(yHigh, yLow),
          yBottom: Math.max(yHigh, yLow),
          role: z.role,
          rolePrefix: z.current ? `当前${z.role}` : z.role,
          lowText: z.lowText,
          highText: z.highText,
          rangeText: `${z.lowText} – ${z.highText}`,
          strength: z.strength,
          current: z.current,
        });
      }
    }

    const seriesData = series.data();
    const lastDatum = seriesData.length > 0 ? seriesData[seriesData.length - 1] : null;
    const latestBarX =
      lastDatum && (typeof lastDatum.time === "string" || typeof lastDatum.time === "number")
        ? this.resolveX(lastDatum.time, seriesData.length - 1)
        : null;

    return {
      refX,
      latestBarX,
      pinned: this.pinned,
      dots,
      rays,
      twoBLine,
      twoBZone,
      zoneBands,
    };
  }
}
