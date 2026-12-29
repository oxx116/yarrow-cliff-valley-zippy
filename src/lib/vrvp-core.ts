import type { DualMaBar, DualMaTimeframe } from "./dual-ma-core.ts";

export type VrvpRowsLayout = "Number of Rows" | "Ticks Per Row";
export type VrvpVolMode = "Up/Down" | "Total" | "Delta";
export type VrvpPlacement = "Left" | "Right";
export type VrvpLineStyle = "Solid" | "Dashed" | "Dotted";

export type VrvpOptions = {
  rowsLayout: VrvpRowsLayout;
  rowSizeInput: number;
  volMode: VrvpVolMode;
  vaPct: number;
  placement: VrvpPlacement;
  widthPct: number;
  rowPadPct: number;
  showPoc: boolean;
  pocStyle: VrvpLineStyle;
  pocWidth: number;
  showVaLines: boolean;
  extendRight: boolean;
  showLabels: boolean;
  /** Minimum price tick used only in "Ticks Per Row" mode (default 0.01 for US equities). */
  mintick: number;
};

/** Exact default parameters & colors from the user's Pine Script v6 minimalist VRVP (with Row Gap = 13%). */
export const DEFAULT_VRVP_OPTIONS: VrvpOptions = {
  rowsLayout: "Number of Rows",
  rowSizeInput: 160,
  volMode: "Total",
  vaPct: 70,
  placement: "Left",
  widthPct: 38,
  rowPadPct: 13.0,
  showPoc: false,
  pocStyle: "Dashed",
  pocWidth: 1,
  showVaLines: false,
  extendRight: true,
  showLabels: false,
  mintick: 0.01,
};

/** Exact Pine Script colors converted from color.new(#HEX, transparency) -> rgba(r,g,b,(100-T)/100). */
export const VRVP_COLORS = {
  vaUp: "rgba(38, 166, 154, 0.30)",    // color.new(#26A69A, 70)
  vaDown: "rgba(255, 183, 77, 0.35)",  // color.new(#FFB74D, 65)
  outUp: "rgba(135, 139, 148, 0.25)",  // color.new(#878B94, 75)
  outDown: "rgba(178, 181, 190, 0.20)",// color.new(#B2B5BE, 80)
  poc: "rgba(239, 83, 80, 0.85)",      // color.new(#EF5350, 15)
  vaLine: "rgba(41, 98, 255, 0.70)",   // color.new(#2962FF, 30)
} as const;

export type VrvpRow = {
  index: number;
  priceBottom: number;
  priceTop: number;
  upVol: number;
  downVol: number;
  totalVol: number;
  inVa: boolean;
};

export type VrvpProfile = {
  rows: VrvpRow[];
  numRows: number;
  rangeLow: number;
  rangeHigh: number;
  rowStep: number;
  totalVol: number;
  maxRowVol: number;
  maxDelta: number;
  pocIdx: number;
  vaLowIdx: number;
  vaHighIdx: number;
  pocPrice: number;
  vahPrice: number;
  valPrice: number;
  visibleStartIdx: number;
  visibleEndIdx: number;
  usedLtf: boolean;
};

const LTF_SEG_CAP = 18_000;
const HARD_SEG_CAP = 95_000;

const DAY_MS = 24 * 60 * 60 * 1000;

function barDurationMs(timeframe: DualMaTimeframe): number {
  if (timeframe === "15m") return 15 * 60 * 1000;
  if (timeframe === "60m") return 60 * 60 * 1000;
  if (timeframe === "1d") return DAY_MS;
  return 7 * DAY_MS;
}

/** First index in sorted `bars` with `bar.t >= targetMs`. */
function lowerBound(bars: DualMaBar[], targetMs: number): number {
  let lo = 0;
  let hi = bars.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (bars[mid].t < targetMs) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Compute Visible Range Volume Profile (VRVP) for `bars[startIdx..endIdx]`.
 * Mirrors the exact Pine Script v6 logic:
 * 1. Subdivide each visible bar using lower-timeframe `ltfBars` when available (capped at LTF_SEG_CAP),
 *    falling back cleanly to the current-timeframe bar when outside LTF coverage.
 * 2. Distribute each segment's volume across overlapping price rows proportionally (`overlap / segSpan`).
 * 3. Compute POC (max volume row, tie-break closest to `midRow`).
 * 4. Expand Value Area `[vaLowIdx, vaHighIdx]` from POC until reaching `vaPct%` of total volume.
 */
export function computeVisibleVrvp(
  bars: DualMaBar[],
  timeframe: DualMaTimeframe,
  visibleStartIdx: number,
  visibleEndIdx: number,
  options: Partial<VrvpOptions> = {},
  ltfBars?: DualMaBar[],
): VrvpProfile | null {
  if (bars.length < 2) return null;
  const startIdx = Math.max(0, Math.min(bars.length - 1, Math.floor(visibleStartIdx)));
  const endIdx = Math.max(0, Math.min(bars.length - 1, Math.ceil(visibleEndIdx)));
  if (endIdx - startIdx < 1) return null;

  const opts: VrvpOptions = { ...DEFAULT_VRVP_OPTIONS, ...options };
  const durMs = barDurationMs(timeframe);
  const hasLtfSeries = Array.isArray(ltfBars) && ltfBars.length > 0;
  const ltfMinT = hasLtfSeries ? ltfBars[0].t : Infinity;
  const ltfMaxT = hasLtfSeries ? ltfBars[ltfBars.length - 1].t : -Infinity;

  const segHigh: number[] = [];
  const segLow: number[] = [];
  const segVol: number[] = [];
  const segUp: boolean[] = [];
  let usedLtf = false;

  for (let i = startIdx; i <= endIdx; i += 1) {
    const bar = bars[i];
    const nextBarT = i + 1 < bars.length ? bars[i + 1].t : bar.t + durMs;
    const winStart = bar.t;
    const winEnd = Math.min(nextBarT, bar.t + durMs);

    let subdivided = false;
    if (hasLtfSeries && ltfBars && winEnd > ltfMinT && winStart <= ltfMaxT) {
      const lo = lowerBound(ltfBars, winStart);
      const hi = lowerBound(ltfBars, winEnd);
      const cnt = hi - lo;
      if (cnt > 0 && segHigh.length + cnt <= LTF_SEG_CAP) {
        for (let k = lo; k < hi; k += 1) {
          const lb = ltfBars[k];
          if (lb.v > 0 && Number.isFinite(lb.h) && Number.isFinite(lb.l)) {
            segHigh.push(lb.h);
            segLow.push(lb.l);
            segVol.push(lb.v);
            segUp.push(lb.c >= lb.o);
          }
        }
        subdivided = true;
        usedLtf = true;
      }
    }

    if (!subdivided && segHigh.length < HARD_SEG_CAP) {
      if (bar.v > 0 && Number.isFinite(bar.h) && Number.isFinite(bar.l)) {
        segHigh.push(bar.h);
        segLow.push(bar.l);
        segVol.push(bar.v);
        segUp.push(bar.c >= bar.o);
      }
    }
  }

  const segCount = segHigh.length;
  if (segCount === 0) return null;

  let rangeHigh = -Infinity;
  let rangeLow = Infinity;
  for (let i = 0; i < segCount; i += 1) {
    if (segHigh[i] > rangeHigh) rangeHigh = segHigh[i];
    if (segLow[i] < rangeLow) rangeLow = segLow[i];
  }
  const priceSpan = rangeHigh - rangeLow;
  if (!(priceSpan > 0)) return null;

  const maxSafeRows = opts.volMode === "Up/Down" ? 240 : 400;
  let numRows = 160;
  let rowStep = 0;
  if (opts.rowsLayout === "Number of Rows") {
    numRows = Math.max(5, Math.min(Math.round(opts.rowSizeInput), maxSafeRows));
    rowStep = priceSpan / numRows;
  } else {
    const tickStep = Math.max(1, opts.rowSizeInput) * Math.max(1e-6, opts.mintick);
    const rawRows = Math.ceil(priceSpan / tickStep);
    if (rawRows > maxSafeRows) {
      numRows = maxSafeRows;
      rowStep = priceSpan / numRows;
    } else {
      numRows = Math.max(1, rawRows);
      rowStep = tickStep;
    }
  }
  if (!(rowStep > 0)) return null;

  // 1. Proportional overlap volume accumulation
  const upVols = new Float64Array(numRows);
  const downVols = new Float64Array(numRows);
  const totVols = new Float64Array(numRows);

  for (let i = 0; i < segCount; i += 1) {
    const sH = segHigh[i];
    const sL = segLow[i];
    const sV = segVol[i];
    const isUp = segUp[i];

    const rStart = Math.max(0, Math.min(numRows - 1, Math.floor((sL - rangeLow) / rowStep)));
    const rEnd = Math.max(0, Math.min(numRows - 1, Math.floor((sH - rangeLow) / rowStep)));
    const segSpan = sH - sL;

    if (segSpan <= 0 || rStart === rEnd) {
      totVols[rStart] += sV;
      if (isUp) upVols[rStart] += sV;
      else downVols[rStart] += sV;
    } else {
      for (let r = rStart; r <= rEnd; r += 1) {
        const rBot = rangeLow + r * rowStep;
        const rTop = rBot + rowStep;
        const overlap = Math.max(0, Math.min(sH, rTop) - Math.max(sL, rBot));
        if (overlap > 0) {
          const share = sV * (overlap / segSpan);
          totVols[r] += share;
          if (isUp) upVols[r] += share;
          else downVols[r] += share;
        }
      }
    }
  }

  // 2. POC (max volume row; tie-break closest to midRow)
  let maxRowVol = 0;
  let totalVol = 0;
  let pocIdx = 0;
  const midRow = (numRows - 1) / 2;

  for (let r = 0; r < numRows; r += 1) {
    const v = totVols[r];
    totalVol += v;
    if (v > maxRowVol) {
      maxRowVol = v;
      pocIdx = r;
    } else if (v === maxRowVol && v > 0) {
      if (Math.abs(r - midRow) < Math.abs(pocIdx - midRow)) {
        pocIdx = r;
      }
    }
  }
  if (!(maxRowVol > 0)) return null;

  // 3. Value Area expansion from POC (exact Pine Script official rule)
  const clampedVaPct = Math.max(1, Math.min(100, opts.vaPct));
  const vaTarget = totalVol * (clampedVaPct / 100);
  let vaLowIdx = pocIdx;
  let vaHighIdx = pocIdx;
  let vaVol = totVols[pocIdx];

  while (vaVol < vaTarget && (vaLowIdx > 0 || vaHighIdx < numRows - 1)) {
    const canGoUp = vaHighIdx < numRows - 1;
    const canGoDown = vaLowIdx > 0;
    const volUp = canGoUp ? totVols[vaHighIdx + 1] : -1;
    const volDown = canGoDown ? totVols[vaLowIdx - 1] : -1;

    let takeUp = false;
    if (canGoUp && !canGoDown) {
      takeUp = true;
    } else if (!canGoUp && canGoDown) {
      takeUp = false;
    } else if (volUp > volDown) {
      takeUp = true;
    } else if (volDown > volUp) {
      takeUp = false;
    } else {
      const distUp = vaHighIdx + 1 - pocIdx;
      const distDown = pocIdx - (vaLowIdx - 1);
      takeUp = distUp <= distDown;
    }

    if (takeUp) {
      vaHighIdx += 1;
      vaVol += volUp;
    } else {
      vaLowIdx -= 1;
      vaVol += volDown;
    }
  }

  let maxDelta = 0;
  const rows: VrvpRow[] = new Array(numRows);
  for (let r = 0; r < numRows; r += 1) {
    const up = upVols[r];
    const down = downVols[r];
    const absDelta = Math.abs(up - down);
    if (absDelta > maxDelta) maxDelta = absDelta;
    rows[r] = {
      index: r,
      priceBottom: rangeLow + r * rowStep,
      priceTop: rangeLow + (r + 1) * rowStep,
      upVol: up,
      downVol: down,
      totalVol: totVols[r],
      inVa: r >= vaLowIdx && r <= vaHighIdx,
    };
  }

  const pocPrice = rangeLow + (pocIdx + 0.5) * rowStep;
  const vahPrice = rangeLow + (vaHighIdx + 1) * rowStep;
  const valPrice = rangeLow + vaLowIdx * rowStep;

  return {
    rows,
    numRows,
    rangeLow,
    rangeHigh,
    rowStep,
    totalVol,
    maxRowVol,
    maxDelta,
    pocIdx,
    vaLowIdx,
    vaHighIdx,
    pocPrice,
    vahPrice,
    valPrice,
    visibleStartIdx: startIdx,
    visibleEndIdx: endIdx,
    usedLtf,
  };
}
