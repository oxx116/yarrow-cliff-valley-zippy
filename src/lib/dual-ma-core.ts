export type DualMaTimeframe = "15m" | "60m" | "1d" | "1wk";

export type DualMaBar = {
  /** Epoch milliseconds */
  t: number;
  /** Lightweight Charts time key: YYYY-MM-DD for 1d/1wk, epoch seconds for 15m/60m */
  time: string | number;
  /** Display label in America/New_York time */
  label: string;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
};

export type TocState = "bull" | "bear" | "neutral";

export type TocPoint = {
  bullScore: number;
  bearScore: number;
  state: TocState;
  color: string;
  flip: "转多" | "转空" | null;
};

export type TocFactorBreakdown = {
  label: string;
  weight: number;
  side: "bull" | "bear" | "neutral";
  statusText: string;
};

export type TocExplanation = {
  bullScore: number;
  bearScore: number;
  state: TocState;
  factors: TocFactorBreakdown[];
};

export type DivergenceLevel =
  | "高度走强"
  | "中度走强"
  | "初步走强"
  | "高度走弱"
  | "中度走弱"
  | "初步走弱"
  | null;

export type TurnEvent = {
  period: 20 | 60;
  direction: "up" | "down";
  index: number;
  label: string;
};

export type DeductionPoint = {
  period: 20 | 60 | 120;
  index: number;
  time: string | number;
  label: string;
  price: number;
  low: number;
};

export type ProjectionRay = {
  period: 20 | 60 | 120;
  windowStartIdx: number;
  windowEndIdx: number;
  startIdx: number;
  startTime: string | number;
  price: number;
};

export type DeductionSnapshot = {
  refIdx: number;
  refTime: string | number;
  refLabel: string;
  refClose: number;
  points: {
    p20: DeductionPoint | null;
    p60: DeductionPoint | null;
    p120: DeductionPoint | null;
  };
  rays: {
    r20: ProjectionRay | null;
    r60: ProjectionRay | null;
    r120: ProjectionRay | null;
  };
  /** Close[refIdx] > ray20High */
  aboveRay20: boolean;
  /** Close[refIdx] > ray20High && EMA20[refIdx] > MA20[refIdx] */
  firstTurningPoint: boolean;
};

export type TwoBStructure = {
  idxA: number;
  timeA: string | number;
  labelA: string;
  lowA: number;
  idxBreak: number;
  timeBreak: string | number;
  labelBreak: string;
  breakLow: number;
  idxRecover: number;
  timeRecover: string | number;
  labelRecover: string;
  idxPullback: number | null;
  timePullback: string | number | null;
  labelPullback: string | null;
  pullbackLow: number | null;
  idxConfirm: number | null;
  timeConfirm: string | number | null;
  labelConfirm: string | null;
  qualified: boolean;
};

export type SignalEventKind =
  | "buy1"
  | "buy2"
  | "buy3"
  | "stop-cross"
  | "false-breakout"
  | "post-false-2b"
  | "two-b"
  | "toc-bull"
  | "toc-bear";

export type SignalEvent = {
  kind: SignalEventKind;
  index: number;
  time: string | number;
  label: string;
  title: string;
  detail: string;
  tone: "good" | "bad" | "warn" | "info";
};

export type FalseBreakoutInfo = {
  peakIdx: number;
  peakTime: string | number;
  peakHigh: number;
  breakoutIdx: number;
  triggerIdx: number;
  triggerTime: string | number;
  triggerLabel: string;
  postTwoB: TwoBStructure | null;
};

export type DualMaSummary = {
  timeframe: DualMaTimeframe;
  refIdx: number;
  latestClose: number;
  latestLabel: string;
  tocState: TocState;
  tocBullScore: number;
  tocBearScore: number;
  tocFlip: "转多" | "转空" | null;
  maSpreadPct: number | null;
  isClustered: boolean;
  isWeeklyClusterSuper: boolean;
  firstTurningPoint: boolean;
  ma20Turn: "up" | "down" | null;
  ma60Turn: "up" | "down" | null;
  angle20: number | null;
  angle60: number | null;
  angle120: number | null;
  divergenceLevel: DivergenceLevel;
  twoB: TwoBStructure | null;
  falseBreakout: FalseBreakoutInfo | null;
  postFalseBreakoutTwoB: boolean;
  latestBuySignal: SignalEvent | null;
  latestRiskSignal: SignalEvent | null;
  diff120: number | null;
  diff120Oversold: boolean;
  diff120Overheated: boolean;
  alerts: Array<{ text: string; tone: "good" | "bad" | "warn" | "info" }>;
};

export type DualMaAnalysis = {
  timeframe: DualMaTimeframe;
  bars: DualMaBar[];
  ma20: Array<number | null>;
  ema20: Array<number | null>;
  ma60: Array<number | null>;
  ema60: Array<number | null>;
  ma120: Array<number | null>;
  ema120: Array<number | null>;
  macdLine: Array<number | null>;
  signalLine: Array<number | null>;
  diff120: Array<number | null>;
  atr14: Array<number | null>;
  toc: TocPoint[];
  maSpread: Array<number | null>;
  clustered: boolean[];
  turns: TurnEvent[];
  twoBStructures: TwoBStructure[];
  activeTwoB: TwoBStructure | null;
  falseBreakouts: FalseBreakoutInfo[];
  latestFalseBreakout: FalseBreakoutInfo | null;
  events: SignalEvent[];
  latestDeduction: DeductionSnapshot | null;
  summary: DualMaSummary;
};

export const DUAL_MA_COLORS = {
  ema20: "#555555",
  ma20: "#CCCCCC",
  ema60: "#FF0000",
  ma60: "#FFC0CB",
  ema120: "rgb(0, 160, 255)",
  ma120: "#ADD8E6",
  tocBull: "#29AB87",
  tocBear: "#453636",
  tocNeutral: "#B2B5BE",
  deductionDot: "#DC2626",
} as const;

export function computeSMA(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = new Array(values.length).fill(null);
  if (period <= 0 || values.length < period) return out;
  let sum = 0;
  for (let i = 0; i < values.length; i += 1) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

export function computeEMA(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = new Array(values.length).fill(null);
  if (period <= 0 || values.length < period) return out;
  let seed = 0;
  for (let i = 0; i < period; i += 1) seed += values[i];
  let prev = seed / period;
  out[period - 1] = prev;
  const k = 2 / (period + 1);
  for (let i = period; i < values.length; i += 1) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

function computeEMAOnNullable(values: Array<number | null>, period: number): Array<number | null> {
  const out: Array<number | null> = new Array(values.length).fill(null);
  if (period <= 0) return out;
  const k = 2 / (period + 1);
  let count = 0;
  let sum = 0;
  let prev: number | null = null;
  for (let i = 0; i < values.length; i += 1) {
    const v = values[i];
    if (v == null || !Number.isFinite(v)) continue;
    if (prev == null) {
      sum += v;
      count += 1;
      if (count === period) {
        prev = sum / period;
        out[i] = prev;
      }
    } else {
      prev = v * k + prev * (1 - k);
      out[i] = prev;
    }
  }
  return out;
}

export function computeMACD(
  closes: number[],
  fast = 12,
  slow = 26,
  signal = 9,
): { macdLine: Array<number | null>; signalLine: Array<number | null> } {
  const emaFast = computeEMA(closes, fast);
  const emaSlow = computeEMA(closes, slow);
  const macdLine: Array<number | null> = closes.map((_, i) => {
    const f = emaFast[i];
    const s = emaSlow[i];
    return f != null && s != null ? f - s : null;
  });
  const signalLine = computeEMAOnNullable(macdLine, signal);
  return { macdLine, signalLine };
}

export function computeATR(bars: DualMaBar[], period = 14): Array<number | null> {
  const out: Array<number | null> = new Array(bars.length).fill(null);
  if (bars.length < period + 1) return out;
  const trs: number[] = new Array(bars.length).fill(0);
  for (let i = 0; i < bars.length; i += 1) {
    const cur = bars[i];
    if (i === 0) {
      trs[i] = cur.h - cur.l;
    } else {
      const prevClose = bars[i - 1].c;
      trs[i] = Math.max(cur.h - cur.l, Math.abs(cur.h - prevClose), Math.abs(cur.l - prevClose));
    }
  }
  let sum = 0;
  for (let i = 1; i <= period; i += 1) sum += trs[i];
  let prev = sum / period;
  out[period] = prev;
  for (let i = period + 1; i < bars.length; i += 1) {
    prev = (prev * (period - 1) + trs[i]) / period;
    out[i] = prev;
  }
  return out;
}

/**
 * Return the exact 5-factor TOC score breakdown (total 7 pts) for bar `idx`,
 * matching Rule 1 so UI tooltips can explain e.g. "TOC 空 1:4" transparently.
 */
export function explainTocAt(analysis: DualMaAnalysis, idxInput?: number): TocExplanation | null {
  if (analysis.bars.length === 0) return null;
  const i = Math.max(0, Math.min(analysis.bars.length - 1, idxInput ?? analysis.bars.length - 1));
  const bar = analysis.bars[i];
  const pt = analysis.toc[i];
  if (!bar || !pt) return null;

  const e20 = analysis.ema20[i];
  const e60 = analysis.ema60[i];
  const macd = analysis.macdLine[i];
  const sig = analysis.signalLine[i];
  const factors: TocFactorBreakdown[] = [];

  // 1. close vs ema20 (+/- 2)
  if (e20 == null) {
    factors.push({ label: "收盘 vs EMA20", weight: 2, side: "neutral", statusText: "数据不足 (0)" });
  } else if (bar.c > e20) {
    factors.push({ label: "收盘 vs EMA20", weight: 2, side: "bull", statusText: "站上 EMA20 (+2多)" });
  } else if (bar.c < e20) {
    factors.push({ label: "收盘 vs EMA20", weight: 2, side: "bear", statusText: "跌破 EMA20 (+2空)" });
  } else {
    factors.push({ label: "收盘 vs EMA20", weight: 2, side: "neutral", statusText: "持平 EMA20 (0)" });
  }

  // 2. low > ema60 / high < ema60 (+/- 1)
  if (e60 == null) {
    factors.push({ label: "K线位置 vs EMA60", weight: 1, side: "neutral", statusText: "数据不足 (0)" });
  } else if (bar.l > e60) {
    factors.push({ label: "K线位置 vs EMA60", weight: 1, side: "bull", statusText: "整根在上方 (+1多)" });
  } else if (bar.h < e60) {
    factors.push({ label: "K线位置 vs EMA60", weight: 1, side: "bear", statusText: "整根在下方 (+1空)" });
  } else {
    factors.push({ label: "K线位置 vs EMA60", weight: 1, side: "neutral", statusText: "横跨 EMA60 (0)" });
  }

  // 3. close vs close[i-20] && close[i-60] (+/- 2)
  if (i < 60) {
    factors.push({ label: "20/60 周期动量", weight: 2, side: "neutral", statusText: "数据不足 (0)" });
  } else {
    const c20 = analysis.bars[i - 20].c;
    const c60 = analysis.bars[i - 60].c;
    if (bar.c > c20 && bar.c > c60) {
      factors.push({ label: "20/60 周期动量", weight: 2, side: "bull", statusText: "同时高于前20/60 (+2多)" });
    } else if (bar.c < c20 && bar.c < c60) {
      factors.push({ label: "20/60 周期动量", weight: 2, side: "bear", statusText: "同时低于前20/60 (+2空)" });
    } else {
      factors.push({ label: "20/60 周期动量", weight: 2, side: "neutral", statusText: "一高一低中性 (0)" });
    }
  }

  // 4. ema20 vs ema60 (+/- 1)
  if (e20 == null || e60 == null) {
    factors.push({ label: "EMA20 vs EMA60", weight: 1, side: "neutral", statusText: "数据不足 (0)" });
  } else if (e20 > e60) {
    factors.push({ label: "EMA20 vs EMA60", weight: 1, side: "bull", statusText: "多头排列 (+1多)" });
  } else if (e20 < e60) {
    factors.push({ label: "EMA20 vs EMA60", weight: 1, side: "bear", statusText: "空头排列 (+1空)" });
  } else {
    factors.push({ label: "EMA20 vs EMA60", weight: 1, side: "neutral", statusText: "重合 (0)" });
  }

  // 5. macdLine vs signalLine (+/- 1)
  if (macd == null || sig == null) {
    factors.push({ label: "MACD(12,26,9)", weight: 1, side: "neutral", statusText: "数据不足 (0)" });
  } else if (macd > sig) {
    factors.push({ label: "MACD(12,26,9)", weight: 1, side: "bull", statusText: "金叉/红柱 (+1多)" });
  } else if (macd < sig) {
    factors.push({ label: "MACD(12,26,9)", weight: 1, side: "bear", statusText: "死叉/绿柱 (+1空)" });
  } else {
    factors.push({ label: "MACD(12,26,9)", weight: 1, side: "neutral", statusText: "粘合 (0)" });
  }

  return {
    bullScore: pt.bullScore,
    bearScore: pt.bearScore,
    state: pt.state,
    factors,
  };
}

/**
 * Rule 2: Compute deduction points (20/60/120) and dynamic projection rays at `refIdx`.
 */
export function computeDeductionAt(
  bars: DualMaBar[],
  ma20: Array<number | null>,
  ema20: Array<number | null>,
  refIdxInput?: number,
): DeductionSnapshot | null {
  if (bars.length === 0) return null;
  const refIdx = Math.max(0, Math.min(bars.length - 1, refIdxInput ?? bars.length - 1));
  const refBar = bars[refIdx];

  const makePoint = (period: 20 | 60 | 120): DeductionPoint | null => {
    const idx = refIdx - (period - 1);
    if (idx < 0 || idx >= bars.length) return null;
    const bar = bars[idx];
    return {
      period,
      index: idx,
      time: bar.time,
      label: bar.label,
      price: bar.c,
      low: bar.l,
    };
  };

  const makeRay = (period: 20 | 60 | 120, startOffset: number, endOffset: number): ProjectionRay | null => {
    const wStart = refIdx - startOffset;
    const wEnd = refIdx - endOffset;
    if (wStart < 0 || wEnd < wStart || wEnd >= bars.length) return null;
    let bestIdx = wStart;
    let bestClose = bars[wStart].c;
    for (let k = wStart + 1; k <= wEnd; k += 1) {
      if (bars[k].c >= bestClose) {
        bestClose = bars[k].c;
        bestIdx = k;
      }
    }
    return {
      period,
      windowStartIdx: wStart,
      windowEndIdx: wEnd,
      startIdx: bestIdx,
      startTime: bars[bestIdx].time,
      price: bestClose,
    };
  };

  const r20 = makeRay(20, 19, 10);
  const r60 = makeRay(60, 59, 30);
  const r120 = makeRay(120, 119, 60);

  const aboveRay20 = r20 != null && refBar.c > r20.price;
  const curEma20 = ema20[refIdx];
  const curMa20 = ma20[refIdx];
  const firstTurningPoint = aboveRay20 && curEma20 != null && curMa20 != null && curEma20 > curMa20;

  return {
    refIdx,
    refTime: refBar.time,
    refLabel: refBar.label,
    refClose: refBar.c,
    points: {
      p20: makePoint(20),
      p60: makePoint(60),
      p120: makePoint(120),
    },
    rays: {
      r20,
      r60,
      r120,
    },
    aboveRay20,
    firstTurningPoint,
  };
}

/**
 * Rule 4: Normalized visual chart angle (degrees) over a short slope window (default 4 bars).
 * Normalized against ATR(14) * 0.25 (or 0.4% of price) so 15 degrees corresponds cleanly to
 * visual chart divergence across all tickers and timeframes.
 */
export function computeMaAngleDeg(
  ma: Array<number | null>,
  atr14: Array<number | null>,
  index: number,
  lookback = 4,
): number | null {
  if (index < lookback || index >= ma.length) return null;
  const now = ma[index];
  const prev = ma[index - lookback];
  if (now == null || prev == null || !(now > 0)) return null;
  const slopePerBar = (now - prev) / lookback;
  const atr = atr14[index];
  const unitY = atr != null && atr > 0 ? Math.max(atr * 0.25, now * 0.002) : now * 0.004;
  if (!(unitY > 0)) return null;
  return (Math.atan2(slopePerBar, unitY) * 180) / Math.PI;
}

/**
 * Rule 5: Bottom 2B structure 4-step state machine (NO fixed bar count limit between steps):
 * 1. Sharp decline forms local swing low A (lowA)
 * 2. Subsequent selloff breaks below lowA intraday (low < lowA)
 * 3. Strong rally closes back strictly above lowA (close > lowA)
 * 4. Pullback confirmation holds low >= lowA (pullbackLow >= lowA)
 */
export function detectTwoBStructures(
  bars: DualMaBar[],
  ema20: Array<number | null>,
  ema60: Array<number | null>,
): TwoBStructure[] {
  const n = bars.length;
  if (n < 12) return [];

  // Identify local swing lows A that occur during a decline context
  const swingRadius = 3;
  const swingLows: number[] = [];
  for (let i = swingRadius; i < n - 3; i += 1) {
    const low = bars[i].l;
    let isLocalMin = true;
    for (let k = i - swingRadius; k <= i + swingRadius; k += 1) {
      if (k === i) continue;
      if (bars[k].l < low) {
        isLocalMin = false;
        break;
      }
    }
    if (!isLocalMin) continue;

    // Require decline context entering A: prior peak meaningfully above A or bearish EMA context
    const lookStart = Math.max(0, i - 25);
    let priorHigh = bars[lookStart].h;
    for (let k = lookStart; k < i; k += 1) {
      if (bars[k].h > priorHigh) priorHigh = bars[k].h;
    }
    const dropPct = priorHigh > 0 ? (priorHigh - low) / priorHigh : 0;
    const bearishEma =
      (ema60[i] != null && bars[i].c < ema60[i]!) ||
      (ema20[i] != null && ema60[i] != null && ema20[i]! < ema60[i]!);
    if (dropPct >= 0.03 || bearishEma) {
      swingLows.push(i);
    }
  }

  const found: TwoBStructure[] = [];

  for (const idxA of swingLows) {
    const lowA = bars[idxA].l;

    // Require at least a small bounce after A before the fake breakdown
    let bounceSeen = false;
    let idxBreak = -1;
    let breakLow = Infinity;
    let idxRecover = -1;

    for (let j = idxA + 1; j < n; j += 1) {
      const bar = bars[j];
      if (!bounceSeen) {
        if (bar.l < lowA) {
          // Immediately broke lower without bouncing — A wasn't a completed swing low
          break;
        }
        if (bar.c > lowA && bar.h > bars[idxA].h) {
          bounceSeen = true;
        }
        continue;
      }

      if (idxRecover < 0) {
        if (bar.l < lowA) {
          if (idxBreak < 0 || bar.l < breakLow) {
            idxBreak = j;
            breakLow = bar.l;
          }
          // Same-bar undercut & reclaim (close strictly above lowA)
          if (bar.c > lowA) {
            idxRecover = j;
            break;
          }
        } else if (idxBreak >= 0 && bar.c > lowA) {
          idxRecover = j;
          break;
        }
      }
    }

    if (idxBreak < 0 || idxRecover < 0) continue;

    // Step 4: Pullback after recovery (no fixed bar limit), lowest point >= lowA
    let postHigh = bars[idxRecover].h;
    let postHighIdx = idxRecover;
    let pullbackSeen = false;
    let idxPullback: number | null = null;
    let pullbackLow: number | null = null;
    let idxConfirm: number | null = null;
    let invalidated = false;

    for (let k = idxRecover + 1; k < n; k += 1) {
      const bar = bars[k];
      if (bar.l < lowA) {
        // Pullback broke below A's low -> fails step 4
        if (!pullbackSeen) {
          invalidated = true;
        }
        break;
      }
      if (!pullbackSeen) {
        if (bar.h > postHigh) {
          postHigh = bar.h;
          postHighIdx = k;
        }
        // Pullback starts once a bar retraces below post-recovery high (lower low or lower close)
        const prev = bars[k - 1];
        if (k > postHighIdx && (bar.l < prev.l || bar.c < prev.c)) {
          pullbackSeen = true;
          pullbackLow = bar.l;
          idxPullback = k;
        }
      } else {
        if (pullbackLow == null || bar.l < pullbackLow) {
          pullbackLow = bar.l;
          idxPullback = k;
        }
        // Confirm pullback held once a bar closes up or above prior high while holding >= lowA
        if (idxConfirm == null && (bar.c > bar.o || bar.c > bars[k - 1].c)) {
          idxConfirm = k;
          break;
        }
      }
    }

    if (invalidated) continue;

    // Even if we're currently on the pullback bar itself holding >= lowA at the right edge,
    // require at least idxPullback != null with pullbackLow >= lowA and confirmation (or holding at end)
    const qualified =
      pullbackSeen &&
      idxPullback != null &&
      pullbackLow != null &&
      pullbackLow >= lowA &&
      (idxConfirm != null || idxPullback >= n - 2);

    const confirmIdx = idxConfirm ?? (qualified ? idxPullback : null);
    if (!qualified) continue;

    // Deduplicate overlapping 2B detections with the same recovery/breakout wave
    const prev = found[found.length - 1];
    if (prev && Math.abs(prev.idxRecover - idxRecover) <= 3) {
      // Keep the cleaner / lower A or later confirmed one
      if (lowA <= prev.lowA) {
        found[found.length - 1] = {
          idxA,
          timeA: bars[idxA].time,
          labelA: bars[idxA].label,
          lowA,
          idxBreak,
          timeBreak: bars[idxBreak].time,
          labelBreak: bars[idxBreak].label,
          breakLow,
          idxRecover,
          timeRecover: bars[idxRecover].time,
          labelRecover: bars[idxRecover].label,
          idxPullback,
          timePullback: idxPullback != null ? bars[idxPullback].time : null,
          labelPullback: idxPullback != null ? bars[idxPullback].label : null,
          pullbackLow,
          idxConfirm: confirmIdx,
          timeConfirm: confirmIdx != null ? bars[confirmIdx].time : null,
          labelConfirm: confirmIdx != null ? bars[confirmIdx].label : null,
          qualified: true,
        };
      }
      continue;
    }

    found.push({
      idxA,
      timeA: bars[idxA].time,
      labelA: bars[idxA].label,
      lowA,
      idxBreak,
      timeBreak: bars[idxBreak].time,
      labelBreak: bars[idxBreak].label,
      breakLow,
      idxRecover,
      timeRecover: bars[idxRecover].time,
      labelRecover: bars[idxRecover].label,
      idxPullback,
      timePullback: idxPullback != null ? bars[idxPullback].time : null,
      labelPullback: idxPullback != null ? bars[idxPullback].label : null,
      pullbackLow,
      idxConfirm: confirmIdx,
      timeConfirm: confirmIdx != null ? bars[confirmIdx].time : null,
      labelConfirm: confirmIdx != null ? bars[confirmIdx].label : null,
      qualified: true,
    });
  }

  return found;
}

/**
 * Rule 7: False breakout (假突破 / 假信号) after MA clustering + upward break of prior 3-month swing peak,
 * then rapid drop back below peakHigh AND below min(MA20, EMA20) while BOTH MA20 & EMA20 slope downward.
 */
export function detectFalseBreakouts(
  bars: DualMaBar[],
  ma20: Array<number | null>,
  ema20: Array<number | null>,
  clustered: boolean[],
  twoBStructures: TwoBStructure[],
): FalseBreakoutInfo[] {
  const n = bars.length;
  if (n < 30) return [];
  const THREE_MONTHS_MS = 95 * 24 * 60 * 60 * 1000;
  const results: FalseBreakoutInfo[] = [];

  for (let i = 15; i < n; i += 1) {
    const curMa20 = ma20[i];
    const prevMa20 = ma20[i - 1];
    const curEma20 = ema20[i];
    const prevEma20 = ema20[i - 1];
    if (curMa20 == null || prevMa20 == null || curEma20 == null || prevEma20 == null) continue;

    // Condition 2: Close breaks below min(MA20, EMA20) AND both MA20 & EMA20 curve downward
    const min20 = Math.min(curMa20, curEma20);
    const brokeMin20 = bars[i].c < min20;
    const bothDown = curMa20 < prevMa20 && curEma20 < prevEma20;
    if (!brokeMin20 || !bothDown) continue;

    // Must have been preceded by MA clustering within the last 45 bars
    let recentClusterIdx = -1;
    for (let c = i - 1; c >= Math.max(0, i - 45); c -= 1) {
      if (clustered[c]) {
        recentClusterIdx = c;
        break;
      }
    }
    if (recentClusterIdx < 0) continue;

    // Search prior swing peaks within 3 months before the recent breakout attempt (rapid drop <= 10 bars after breakout)
    const latestPossibleBreakout = i - 1;
    const earliestBreakout = Math.max(recentClusterIdx, i - 10);
    let bestPeakIdx = -1;
    let bestPeakHigh = -Infinity;
    let bestBreakoutIdx = -1;

    for (let p = earliestBreakout - 1; p >= 4; p -= 1) {
      if (bars[i].t - bars[p].t > THREE_MONTHS_MS) break;
      const h = bars[p].h;
      // Require genuine swing peak (local high over +/- 4 bars)
      let isPeak = true;
      for (let d = 1; d <= 4; d += 1) {
        if (bars[p - d].h > h || (p + d < i && bars[p + d].h > h)) {
          isPeak = false;
          break;
        }
      }
      if (!isPeak) continue;

      // Did price break upward ABOVE this peak in [earliestBreakout .. latestPossibleBreakout] and then fall back below it at `i`?
      if (!(bars[i].c < h)) continue;
      let bIdx = -1;
      for (let b = Math.max(p + 3, earliestBreakout); b <= latestPossibleBreakout; b += 1) {
        if (bars[b].h > h && bars[b - 1].c <= h) {
          bIdx = b;
          break;
        }
      }
      if (bIdx < 0) continue;

      let troughLow = Infinity;
      for (let t = p; t <= bIdx; t += 1) {
        if (bars[t].l < troughLow) troughLow = bars[t].l;
      }
      const waveAmp = troughLow > 0 ? (h - troughLow) / troughLow : 0;

      // Strictly require >= 20% wave peak within 3 months (per Rule 7)
      if (waveAmp >= 0.2) {
        bestPeakIdx = p;
        bestPeakHigh = h;
        bestBreakoutIdx = bIdx;
        break;
      }
    }

    const peakIdx = bestPeakIdx;
    const peakHigh = bestPeakHigh;
    const breakoutIdx = bestBreakoutIdx;
    if (peakIdx < 0 || breakoutIdx < 0 || !Number.isFinite(peakHigh)) continue;

    // Never label a bar that is simultaneously a 2B downward fake-breakdown washout as an upward false-breakout
    if (twoBStructures.some((s) => s.qualified && s.idxBreak === i)) {
      continue;
    }

    // Avoid firing duplicate alerts on consecutive bars of the same false breakout wave
    const prevAlert = results[results.length - 1];
    if (prevAlert && (prevAlert.peakIdx === peakIdx || i - prevAlert.triggerIdx <= 15)) {
      continue;
    }

    // Link only if a qualified 2B completes within 45 bars after this false breakout
    const postTwoB =
      twoBStructures.find((s) => {
        const cIdx = s.idxConfirm ?? s.idxRecover;
        return s.qualified && cIdx > i && cIdx - i <= 45;
      }) ?? null;

    results.push({
      peakIdx,
      peakTime: bars[peakIdx].time,
      peakHigh,
      breakoutIdx,
      triggerIdx: i,
      triggerTime: bars[i].time,
      triggerLabel: bars[i].label,
      postTwoB,
    });
  }

  return results;
}

/**
 * Full pure-function Dual-MA system analysis for a single timeframe.
 */
export function analyzeDualMa(bars: DualMaBar[], timeframe: DualMaTimeframe): DualMaAnalysis {
  const n = bars.length;
  const closes = bars.map((b) => b.c);

  // Rule 1: 6 Moving Averages + MACD(12, 26, 9)
  const ma20 = computeSMA(closes, 20);
  const ema20 = computeEMA(closes, 20);
  const ma60 = computeSMA(closes, 60);
  const ema60 = computeEMA(closes, 60);
  const ma120 = computeSMA(closes, 120);
  const ema120 = computeEMA(closes, 120);
  const { macdLine, signalLine } = computeMACD(closes, 12, 26, 9);
  const atr14 = computeATR(bars, 14);

  // Rule 8: DIFF(120) = ((close - ema120) / ema120) * 100
  const diff120: Array<number | null> = closes.map((c, i) => {
    const e120 = ema120[i];
    return e120 != null && e120 > 0 ? ((c - e120) / e120) * 100 : null;
  });

  // Rule 1: TOC 5-factor weighted score per bar
  const toc: TocPoint[] = new Array(n);
  let prevState: TocState | null = null;
  for (let i = 0; i < n; i += 1) {
    const bar = bars[i];
    let bullScore = 0;
    let bearScore = 0;

    const e20 = ema20[i];
    const e60 = ema60[i];
    const macd = macdLine[i];
    const sig = signalLine[i];

    // 1. close vs ema20 (+/- 2)
    if (e20 != null) {
      if (bar.c > e20) bullScore += 2;
      else if (bar.c < e20) bearScore += 2;
    }
    // 2. low > ema60 / high < ema60 (+/- 1)
    if (e60 != null) {
      if (bar.l > e60) bullScore += 1;
      else if (bar.h < e60) bearScore += 1;
    }
    // 3. close vs close[i-20] && close[i-60] (+/- 2)
    if (i >= 60) {
      const c20 = bars[i - 20].c;
      const c60 = bars[i - 60].c;
      if (bar.c > c20 && bar.c > c60) bullScore += 2;
      else if (bar.c < c20 && bar.c < c60) bearScore += 2;
    }
    // 4. ema20 vs ema60 (+/- 1)
    if (e20 != null && e60 != null) {
      if (e20 > e60) bullScore += 1;
      else if (e20 < e60) bearScore += 1;
    }
    // 5. macdLine vs signalLine (+/- 1)
    if (macd != null && sig != null) {
      if (macd > sig) bullScore += 1;
      else if (macd < sig) bearScore += 1;
    }

    const isBull = bullScore > bearScore;
    const isBear = bearScore > bullScore;
    const state: TocState = isBull ? "bull" : isBear ? "bear" : "neutral";
    const color =
      state === "bull"
        ? DUAL_MA_COLORS.tocBull
        : state === "bear"
          ? DUAL_MA_COLORS.tocBear
          : DUAL_MA_COLORS.tocNeutral;

    let flip: "转多" | "转空" | null = null;
    if (prevState !== null) {
      if (isBull && prevState !== "bull") flip = "转多";
      else if (isBear && prevState !== "bear") flip = "转空";
    }
    prevState = state;
    toc[i] = { bullScore, bearScore, state, color, flip };
  }

  // Rule 3: MA Clustering (MA20 / MA60 / MA120 spread <= 2.5%)
  const maSpread: Array<number | null> = new Array(n).fill(null);
  const clustered: boolean[] = new Array(n).fill(false);
  for (let i = 0; i < n; i += 1) {
    const m20 = ma20[i];
    const m60 = ma60[i];
    const m120 = ma120[i];
    if (m20 != null && m60 != null && m120 != null) {
      const hi = Math.max(m20, m60, m120);
      const lo = Math.min(m20, m60, m120);
      if (lo > 0) {
        const sp = (hi - lo) / lo;
        maSpread[i] = sp;
        clustered[i] = sp <= 0.025;
      }
    }
  }

  // Rule 4: MA20 / MA60 turning points
  const turns: TurnEvent[] = [];
  for (let i = 2; i < n; i += 1) {
    const m20 = ma20[i];
    const m20p1 = ma20[i - 1];
    const m20p2 = ma20[i - 2];
    if (m20 != null && m20p1 != null && m20p2 != null) {
      if (m20 > m20p1 && m20p1 <= m20p2) {
        turns.push({ period: 20, direction: "up", index: i, label: bars[i].label });
      } else if (m20 < m20p1 && m20p1 >= m20p2) {
        turns.push({ period: 20, direction: "down", index: i, label: bars[i].label });
      }
    }
    const m60 = ma60[i];
    const m60p1 = ma60[i - 1];
    const m60p2 = ma60[i - 2];
    if (m60 != null && m60p1 != null && m60p2 != null) {
      if (m60 > m60p1 && m60p1 <= m60p2) {
        turns.push({ period: 60, direction: "up", index: i, label: bars[i].label });
      } else if (m60 < m60p1 && m60p1 >= m60p2) {
        turns.push({ period: 60, direction: "down", index: i, label: bars[i].label });
      }
    }
  }

  const is15m = timeframe === "15m";
  const isIntraday = timeframe === "15m" || timeframe === "60m";

  // Rule 5: Bottom 2B Structures (not shown on 15m timeframe)
  const twoBStructures = is15m ? [] : detectTwoBStructures(bars, ema20, ema60);
  // Keep the most recent qualified 2B that happened within a relevant recent horizon (<= 90 bars)
  // and has NOT been invalidated by a subsequent close below lowA
  let activeTwoB: TwoBStructure | null = null;
  for (let k = twoBStructures.length - 1; k >= 0; k -= 1) {
    const candidate = twoBStructures[k];
    const confirmIdx = candidate.idxConfirm ?? candidate.idxRecover;
    if (n - 1 - confirmIdx > 90) break;
    let broken = false;
    for (let m = confirmIdx + 1; m < n; m += 1) {
      if (bars[m].c < candidate.lowA) {
        broken = true;
        break;
      }
    }
    if (!broken) {
      activeTwoB = candidate;
      break;
    }
  }

  // Rule 7: False breakouts (only on Daily & Weekly — minute charts do not show buy/sell points)
  const falseBreakouts = isIntraday
    ? []
    : detectFalseBreakouts(bars, ma20, ema20, clustered, twoBStructures);
  const latestFalseBreakout = falseBreakouts.length > 0 ? falseBreakouts[falseBreakouts.length - 1] : null;

  // Rule 6 + Rule 1 + Rule 5 + Rule 7: Consolidated Signal Events
  const events: SignalEvent[] = [];

  for (const s of twoBStructures) {
    const idx = s.idxConfirm ?? s.idxRecover;
    events.push({
      kind: "two-b",
      index: idx,
      time: bars[idx].time,
      label: bars[idx].label,
      title: "合格底部 2B 结构",
      detail: `A低点 $${s.lowA.toFixed(2)}，诱空假破位后收盘站回且回踩不破`,
      tone: "good",
    });
  }

  const emittedPostFalse2BIdx = new Set<number>();
  for (const fb of falseBreakouts) {
    events.push({
      kind: "false-breakout",
      index: fb.triggerIdx,
      time: fb.triggerTime,
      label: fb.triggerLabel,
      title: "假突破警报（止损 / 警惕转空）",
      detail: `跌回前高波峰 $${fb.peakHigh.toFixed(2)} 下方且跌破 20 均线组并双线弯头向下`,
      tone: "bad",
    });
    if (fb.postTwoB) {
      const idx = fb.postTwoB.idxConfirm ?? fb.postTwoB.idxRecover;
      if (!emittedPostFalse2BIdx.has(idx)) {
        emittedPostFalse2BIdx.add(idx);
        events.push({
          kind: "post-false-2b",
          index: idx,
          time: bars[idx].time,
          label: bars[idx].label,
          title: "假信号后 2B · 潜在二次买点",
          detail: `假突破后重新走出合格底部 2B（A低点 $${fb.postTwoB.lowA.toFixed(2)}）`,
          tone: "good",
        });
      }
    }
  }

  // Buy 1 / Buy 3 / MA20-MA60 Death Cross stop-loss only on Daily (1d) & Weekly (1wk)
  if (!isIntraday) {
    for (let i = 1; i < n; i += 1) {
      const e20 = ema20[i];
      const prevE20 = ema20[i - 1];
      const e60 = ema60[i];
      const prevE60 = ema60[i - 1];
      const e120 = ema120[i];
      const prevE120 = ema120[i - 1];
      const m20 = ma20[i];
      const prevM20 = ma20[i - 1];
      const m60 = ma60[i];
      const prevM60 = ma60[i - 1];

      // 风险买1（均指向上金叉，不是向下死叉）：
      // 1) EMA20 向上交叉 EMA60，同时满足 MA20 向上拐头或走平（角度 >= -3°）
      // 2) MA20 向上交叉 MA60，同时满足 EMA20 向上拐头或走平（角度 >= -3°）
      const emaCrossUp =
        e20 != null && prevE20 != null && e60 != null && prevE60 != null && e20 > e60 && prevE20 <= prevE60;
      const maCrossUp =
        m20 != null && prevM20 != null && m60 != null && prevM60 != null && m20 > m60 && prevM20 <= prevM60;

      const ma20Angle = computeMaAngleDeg(ma20, atr14, i, 4);
      const ema20Angle = computeMaAngleDeg(ema20, atr14, i, 4);
      const ma20UpOrFlat =
        (m20 != null && prevM20 != null && m20 > prevM20) || (ma20Angle != null && ma20Angle >= -3);
      const ema20UpOrFlat =
        (e20 != null && prevE20 != null && e20 > prevE20) || (ema20Angle != null && ema20Angle >= -3);

      const riskBuy1ByEma = emaCrossUp && ma20UpOrFlat;
      const riskBuy1ByMa = maCrossUp && ema20UpOrFlat;

      if (riskBuy1ByEma || riskBuy1ByMa) {
        const detail =
          riskBuy1ByEma && riskBuy1ByMa
            ? "EMA20/EMA60 与 MA20/MA60 同步向上金叉，均线拐头向上/走平（≥ -3°）"
            : riskBuy1ByEma
              ? `EMA20 向上交叉 EMA60，MA20 向上拐头/走平（${ma20Angle != null ? `${ma20Angle.toFixed(1)}°` : "向上"} ≥ -3°）`
              : `MA20 向上交叉 MA60，EMA20 向上拐头/走平（${ema20Angle != null ? `${ema20Angle.toFixed(1)}°` : "向上"} ≥ -3°）`;
        events.push({
          kind: "buy1",
          index: i,
          time: bars[i].time,
          label: bars[i].label,
          title: "风险买 1",
          detail,
          tone: "good",
        });
      }

      // Buy 3: EMA60 crosses above EMA120 (最确定买点)
      if (e60 != null && prevE60 != null && e120 != null && prevE120 != null && e60 > e120 && prevE60 <= prevE120) {
        events.push({
          kind: "buy3",
          index: i,
          time: bars[i].time,
          label: bars[i].label,
          title: "买点 3（最确定买点）",
          detail: "EMA60 上穿站上 EMA120",
          tone: "good",
        });
      }

      // Stop Loss Exit: MA20 crosses below MA60 (death cross: MA20 below MA60)
      if (m20 != null && prevM20 != null && m60 != null && prevM60 != null && m20 < m60 && prevM20 >= prevM60) {
        events.push({
          kind: "stop-cross",
          index: i,
          time: bars[i].time,
          label: bars[i].label,
          title: "MA20/MA60 死叉 · 止损离场",
          detail: "MA20 下穿 MA60（MA20 在下、MA60 在上）",
          tone: "bad",
        });
      }
    }
  }

  events.sort((a, b) => a.index - b.index);

  // Build latest summary at last bar
  const lastIdx = n - 1;
  const latestDeduction = computeDeductionAt(bars, ma20, ema20, lastIdx);
  const lastToc = lastIdx >= 0 ? toc[lastIdx] : { bullScore: 0, bearScore: 0, state: "neutral" as TocState, color: DUAL_MA_COLORS.tocNeutral, flip: null };
  const lastSpread = lastIdx >= 0 ? maSpread[lastIdx] : null;
  const isClusteredNow = lastIdx >= 0 ? clustered[lastIdx] : false;
  const isWeeklyClusterSuper = timeframe === "1wk" && isClusteredNow;

  // Check MA20 / MA60 turn within latest 2 bars
  const findRecentTurn = (period: 20 | 60): "up" | "down" | null => {
    for (let k = turns.length - 1; k >= 0; k -= 1) {
      const t = turns[k];
      if (t.period !== period) continue;
      if (lastIdx - t.index <= 2) return t.direction;
      break;
    }
    return null;
  };
  const ma20Turn = findRecentTurn(20);
  const ma60Turn = findRecentTurn(60);

  // Rule 4: Angles & Divergence Grade
  const angle20 = lastIdx >= 4 ? computeMaAngleDeg(ma20, atr14, lastIdx, 4) : null;
  const angle60 = lastIdx >= 4 ? computeMaAngleDeg(ma60, atr14, lastIdx, 4) : null;
  const angle120 = lastIdx >= 4 ? computeMaAngleDeg(ma120, atr14, lastIdx, 4) : null;

  let divergenceLevel: DivergenceLevel = null;
  if (lastIdx >= 0) {
    const m20 = ma20[lastIdx];
    const m60 = ma60[lastIdx];
    const m120 = ma120[lastIdx];
    const bullAligned = m20 != null && m60 != null && m20 > m60 && (m120 == null || m60 > m120);
    const bearAligned = m20 != null && m60 != null && m20 < m60 && (m120 == null || m60 < m120);
    if (bullAligned) {
      if (angle120 != null && angle120 >= 15) divergenceLevel = "高度走强";
      else if (angle60 != null && angle60 >= 15) divergenceLevel = "中度走强";
      else if (angle20 != null && angle20 >= 15) divergenceLevel = "初步走强";
    } else if (bearAligned) {
      if (angle120 != null && angle120 <= -15) divergenceLevel = "高度走弱";
      else if (angle60 != null && angle60 <= -15) divergenceLevel = "中度走弱";
      else if (angle20 != null && angle20 <= -15) divergenceLevel = "初步走弱";
    }
  }

  // Recent buy & risk signals (look back within recent 25 bars for summary display)
  const recentWindow = 25;
  const buyKinds = new Set<SignalEventKind>(["buy1", "buy2", "buy3", "post-false-2b"]);
  const riskKinds = new Set<SignalEventKind>(["stop-cross", "false-breakout"]);

  let latestBuySignal: SignalEvent | null = null;
  let latestRiskSignal: SignalEvent | null = null;
  for (let k = events.length - 1; k >= 0; k -= 1) {
    const ev = events[k];
    if (lastIdx - ev.index > recentWindow) break;
    if (!latestBuySignal && buyKinds.has(ev.kind)) latestBuySignal = ev;
    if (!latestRiskSignal && riskKinds.has(ev.kind)) latestRiskSignal = ev;
    if (latestBuySignal && latestRiskSignal) break;
  }

  const lastDiff120 = lastIdx >= 0 ? diff120[lastIdx] : null;
  const diff120Oversold = lastDiff120 != null && lastDiff120 <= -50;
  const diff120Overheated = lastDiff120 != null && lastDiff120 >= 50;

  const postFalseBreakoutTwoB = Boolean(
    latestFalseBreakout?.postTwoB &&
      lastIdx - (latestFalseBreakout.postTwoB.idxConfirm ?? latestFalseBreakout.postTwoB.idxRecover) <= 30,
  );

  // Build ordered concise deduplicated alerts for UI badges
  const rawAlerts: Array<{ text: string; tone: "good" | "bad" | "warn" | "info" }> = [];
  if (lastToc.flip === "转多") rawAlerts.push({ text: "TOC 转多", tone: "good" });
  if (lastToc.flip === "转空") rawAlerts.push({ text: "TOC 转空", tone: "bad" });
  if (isWeeklyClusterSuper) {
    rawAlerts.push({ text: "周线均线密集 · 潜在翻倍大行情前兆", tone: "warn" });
  } else if (isClusteredNow) {
    rawAlerts.push({ text: `均线密集 (${((lastSpread ?? 0) * 100).toFixed(2)}%)`, tone: "warn" });
  }
  if (latestDeduction?.firstTurningPoint) {
    rawAlerts.push({ text: "第一转折点（MA20 预演走平/转强）", tone: "good" });
  }
  if (ma20Turn === "up") rawAlerts.push({ text: "MA20 向上拐头", tone: "good" });
  if (ma20Turn === "down") rawAlerts.push({ text: "MA20 向下拐头", tone: "bad" });
  if (ma60Turn === "up") rawAlerts.push({ text: "MA60 向上拐头", tone: "good" });
  if (ma60Turn === "down") rawAlerts.push({ text: "MA60 向下拐头", tone: "bad" });
  if (divergenceLevel) {
    rawAlerts.push({
      text: divergenceLevel,
      tone: divergenceLevel.includes("走强") ? "good" : "bad",
    });
  }
  if (activeTwoB) {
    rawAlerts.push({
      text: postFalseBreakoutTwoB ? "假信号后 2B · 潜在二次买点" : "合格底部 2B 结构",
      tone: "good",
    });
  }
  if (latestBuySignal) {
    rawAlerts.push({ text: latestBuySignal.title, tone: "good" });
  }
  if (latestRiskSignal) {
    rawAlerts.push({ text: latestRiskSignal.title, tone: "bad" });
  }
  if (!isIntraday && diff120Oversold) {
    rawAlerts.push({ text: "DIFF(120) ≤ -50% · 严重超跌，大概率反弹", tone: "warn" });
  } else if (!isIntraday && diff120Overheated) {
    rawAlerts.push({ text: "DIFF(120) ≥ +50% · 乖离偏大，留意回调至 EMA20", tone: "warn" });
  }
  const seenAlertTexts = new Set<string>();
  const alerts = rawAlerts.filter((item) => {
    if (seenAlertTexts.has(item.text)) return false;
    seenAlertTexts.add(item.text);
    return true;
  });

  return {
    timeframe,
    bars,
    ma20,
    ema20,
    ma60,
    ema60,
    ma120,
    ema120,
    macdLine,
    signalLine,
    diff120,
    atr14,
    toc,
    maSpread,
    clustered,
    turns,
    twoBStructures,
    activeTwoB,
    falseBreakouts,
    latestFalseBreakout,
    events,
    latestDeduction,
    summary: {
      timeframe,
      refIdx: lastIdx,
      latestClose: lastIdx >= 0 ? bars[lastIdx].c : 0,
      latestLabel: lastIdx >= 0 ? bars[lastIdx].label : "",
      tocState: lastToc.state,
      tocBullScore: lastToc.bullScore,
      tocBearScore: lastToc.bearScore,
      tocFlip: lastToc.flip,
      maSpreadPct: lastSpread != null ? lastSpread * 100 : null,
      isClustered: isClusteredNow,
      isWeeklyClusterSuper,
      firstTurningPoint: Boolean(latestDeduction?.firstTurningPoint),
      ma20Turn,
      ma60Turn,
      angle20,
      angle60,
      angle120,
      divergenceLevel,
      twoB: activeTwoB,
      falseBreakout:
        latestFalseBreakout && lastIdx - latestFalseBreakout.triggerIdx <= 25 ? latestFalseBreakout : null,
      postFalseBreakoutTwoB,
      latestBuySignal,
      latestRiskSignal,
      diff120: lastDiff120,
      diff120Oversold,
      diff120Overheated,
      alerts,
    },
  };
}

export const ALL_MA_LINE_KEYS = ["EMA20", "MA20", "EMA60", "MA60", "EMA120", "MA120"] as const;
export type MaLineKey = (typeof ALL_MA_LINE_KEYS)[number];
export type CrossDirection = "up" | "down";

export type MaCrossEvent = {
  fast: MaLineKey;
  slow: MaLineKey;
  direction: CrossDirection;
  /** Trading days ago from latest bar: 0 = latest bar, 1 = 1 trading day ago, ... */
  daysAgo: number;
  /** Date label (YYYY-MM-DD) of the crossover bar */
  on: string;
  index: number;
};

export type MaCrossFilterRule = {
  fast: MaLineKey;
  slow: MaLineKey;
  direction: CrossDirection | "both";
  maxDays?: number;
};

function getMaSeriesByKey(analysis: DualMaAnalysis, key: MaLineKey): Array<number | null> {
  switch (key) {
    case "EMA20":
      return analysis.ema20;
    case "MA20":
      return analysis.ma20;
    case "EMA60":
      return analysis.ema60;
    case "MA60":
      return analysis.ma60;
    case "EMA120":
      return analysis.ema120;
    case "MA120":
      return analysis.ma120;
  }
}

/**
 * Detect the most recent crossover (upward or downward) within `maxDays` trading bars
 * for every ordered pair `(fast, slow)` among the 6 Dual-MA lines (EMA20/MA20/EMA60/MA60/EMA120/MA120).
 * Scanning backwards from the latest bar guarantees that whipsawed crosses that reversed back
 * only report their latest true crossing direction.
 */
export function detectRecentMaCrosses(analysis: DualMaAnalysis, maxDays = 5): MaCrossEvent[] {
  const n = analysis.bars.length;
  if (n < 2) return [];
  const lastIdx = n - 1;
  const minIdx = Math.max(1, lastIdx - Math.max(0, maxDays));
  const events: MaCrossEvent[] = [];

  for (const fast of ALL_MA_LINE_KEYS) {
    const seriesA = getMaSeriesByKey(analysis, fast);
    for (const slow of ALL_MA_LINE_KEYS) {
      if (fast === slow) continue;
      const seriesB = getMaSeriesByKey(analysis, slow);

      for (let i = lastIdx; i >= minIdx; i -= 1) {
        const curA = seriesA[i];
        const curB = seriesB[i];
        const prevA = seriesA[i - 1];
        const prevB = seriesB[i - 1];
        if (curA == null || curB == null || prevA == null || prevB == null) continue;
        if (curA === curB) continue;

        let priorDiff = prevA - prevB;
        if (priorDiff === 0) {
          for (let k = i - 2; k >= Math.max(0, i - 5); k -= 1) {
            const a = seriesA[k];
            const b = seriesB[k];
            if (a != null && b != null && a !== b) {
              priorDiff = a - b;
              break;
            }
          }
        }

        const curDiff = curA - curB;
        if (curDiff > 0 && priorDiff < 0) {
          events.push({
            fast,
            slow,
            direction: "up",
            daysAgo: lastIdx - i,
            on: analysis.bars[i].label,
            index: i,
          });
          break;
        }
        if (curDiff < 0 && priorDiff > 0) {
          events.push({
            fast,
            slow,
            direction: "down",
            daysAgo: lastIdx - i,
            on: analysis.bars[i].label,
            index: i,
          });
          break;
        }
      }
    }
  }

  return events;
}

/**
 * Evaluate whether a stock's recent MA cross events satisfy a given cross filter rule.
 */
export function matchMaCrossRule(
  crosses: MaCrossEvent[],
  rule: MaCrossFilterRule,
  defaultMaxDays = 5,
): MaCrossEvent | null {
  const limit = rule.maxDays ?? defaultMaxDays;
  return (
    crosses.find(
      (ev) =>
        ev.fast === rule.fast &&
        ev.slow === rule.slow &&
        ev.daysAgo <= limit &&
        (rule.direction === "both" || ev.direction === rule.direction),
    ) ?? null
  );
}
