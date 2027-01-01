import type { DualMaBar } from "./dual-ma-core.ts";

export type ReplayPhase = "idle" | "picking-start" | "picking-end" | "playing";
export type ReplayTradeSide = "long" | "short";

export type ReplayPosition = {
  side: ReplayTradeSide;
  entryIndex: number;
  entryTime: string | number;
  entryLabel: string;
  entryPrice: number;
};

export type ReplayOpenPositions = {
  long: ReplayPosition | null;
  short: ReplayPosition | null;
};

export const EMPTY_OPEN_POSITIONS: ReplayOpenPositions = {
  long: null,
  short: null,
};

export type ReplayClosedTrade = {
  id: string;
  side: ReplayTradeSide;
  entryIndex: number;
  entryTime: string | number;
  entryLabel: string;
  entryPrice: number;
  exitIndex: number;
  exitTime: string | number;
  exitLabel: string;
  exitPrice: number;
  returnPct: number;
  barsHeld: number;
};

export type ReplayEquityPoint = {
  idx: number;
  label: string;
  strategyPct: number;
  benchmarkPct: number;
  excessPct: number;
};

export type ReplayStats = {
  openReturnPct: number | null;
  longOpenReturnPct: number | null;
  shortOpenReturnPct: number | null;
  realizedReturnPct: number;
  totalReturnPct: number;
  buyAndHoldPct: number | null;
  excessReturnPct: number | null;
  tradeCount: number;
  winCount: number;
  lossCount: number;
  winRatePct: number | null;
  maxDrawdownPct: number;
  equity: number;
  equityCurve: ReplayEquityPoint[];
};

function normalizeOpenPositions(
  input: ReplayOpenPositions | ReplayPosition | null | undefined,
): ReplayOpenPositions {
  if (!input) return EMPTY_OPEN_POSITIONS;
  if ("side" in input) {
    return input.side === "long" ? { long: input, short: null } : { long: null, short: input };
  }
  return {
    long: input.long ?? null,
    short: input.short ?? null,
  };
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

export function computePositionReturnPct(
  position: Pick<ReplayPosition, "side" | "entryPrice">,
  markPrice: number,
): number {
  if (!Number.isFinite(position.entryPrice) || position.entryPrice <= 0 || !Number.isFinite(markPrice)) {
    return 0;
  }
  const raw =
    position.side === "long"
      ? ((markPrice - position.entryPrice) / position.entryPrice) * 100
      : ((position.entryPrice - markPrice) / position.entryPrice) * 100;
  return round2(raw);
}

export function closeReplayPosition(
  position: ReplayPosition,
  exitBar: DualMaBar,
  exitIndex: number,
  id: string,
): ReplayClosedTrade {
  const returnPct = computePositionReturnPct(position, exitBar.c);
  return {
    id,
    side: position.side,
    entryIndex: position.entryIndex,
    entryTime: position.entryTime,
    entryLabel: position.entryLabel,
    entryPrice: position.entryPrice,
    exitIndex,
    exitTime: exitBar.time,
    exitLabel: exitBar.label,
    exitPrice: exitBar.c,
    returnPct,
    barsHeld: Math.max(0, exitIndex - position.entryIndex),
  };
}

/**
 * Clamp user-selected replay range [startIdx, endIdx] to valid indices.
 * Guarantees at least 1 bar of history before startIdx when possible so MAs render cleanly.
 */
export function clampReplayRange(
  totalBars: number,
  startIdx: number,
  endIdx: number,
): { startIdx: number; endIdx: number } {
  if (totalBars <= 1) return { startIdx: 0, endIdx: 0 };
  const maxStart = Math.max(0, totalBars - 2);
  const clampedStart = Math.max(0, Math.min(maxStart, Math.round(startIdx)));
  const clampedEnd = Math.max(clampedStart + 1, Math.min(totalBars - 1, Math.round(endIdx)));
  return { startIdx: clampedStart, endIdx: clampedEnd };
}

/**
 * Pick a random replay wave [startIdx, endIdx] for blind drill training,
 * ensuring sufficient left-side history for MAs (default >= 60 bars when available).
 */
export function pickRandomReplayRange(
  totalBars: number,
  minHistory = 60,
  minSpan = 35,
  maxSpan = 90,
  rng: () => number = Math.random,
): { startIdx: number; endIdx: number } | null {
  if (totalBars < 10) return null;
  const effMinHistory = Math.min(minHistory, Math.floor(totalBars * 0.35));
  const effMinSpan = Math.min(minSpan, Math.max(5, totalBars - effMinHistory - 1));
  const maxStart = totalBars - 1 - effMinSpan;
  if (maxStart <= effMinHistory) {
    return clampReplayRange(totalBars, Math.max(1, totalBars - effMinSpan - 1), totalBars - 1);
  }
  const startIdx = effMinHistory + Math.floor(rng() * (maxStart - effMinHistory + 1));
  const availSpan = totalBars - 1 - startIdx;
  const targetMaxSpan = Math.min(maxSpan, availSpan);
  const targetMinSpan = Math.min(effMinSpan, targetMaxSpan);
  const span = targetMinSpan + Math.floor(rng() * (targetMaxSpan - targetMinSpan + 1));
  return clampReplayRange(totalBars, startIdx, startIdx + span);
}

export type ReplayWaveOrder = "up-then-down" | "down-then-up" | "mixed";

export type WaveSwingCheck = {
  hasUpWave: boolean;
  hasDownWave: boolean;
  hasUpThenDown: boolean;
  hasDownThenUp: boolean;
  waveOrder: ReplayWaveOrder;
  maxUpPct: number;
  maxDownPct: number;
};

/**
 * Evaluate whether bars[startIdx..endIdx] contains meaningful rising & falling waves,
 * AND specifically classify whether it opens with a genuine:
 * - "down-then-up" (先跌再涨: falls meaningfully from start first, then bottoms and rallies)
 * - "up-then-down" (先涨再跌: rallies meaningfully from start first, then tops and falls)
 */
export function evaluateSegmentWaves(
  bars: DualMaBar[],
  startIdx: number,
  endIdx: number,
  minUpPct = 12,
  minDownPct = 10,
  minSwingBars = 8,
): WaveSwingCheck {
  if (bars.length === 0 || endIdx <= startIdx) {
    return {
      hasUpWave: false,
      hasDownWave: false,
      hasUpThenDown: false,
      hasDownThenUp: false,
      waveOrder: "mixed",
      maxUpPct: 0,
      maxDownPct: 0,
    };
  }
  const lo = Math.max(0, startIdx);
  const hi = Math.min(bars.length - 1, endIdx);
  const len = hi - lo + 1;

  // 1. Track best sustained up-move and down-move anywhere in [lo..hi] (separated by >= minSwingBars)
  let maxUpPct = 0;
  let maxDownPct = 0;
  let minCloseSoFar = bars[lo].c;
  let maxCloseSoFar = bars[lo].c;

  for (let i = lo + minSwingBars; i <= hi; i += 1) {
    const laggedClose = bars[i - minSwingBars].c;
    if (laggedClose < minCloseSoFar) minCloseSoFar = laggedClose;
    if (laggedClose > maxCloseSoFar) maxCloseSoFar = laggedClose;

    const cur = bars[i].c;
    if (minCloseSoFar > 0) {
      const upPct = ((cur - minCloseSoFar) / minCloseSoFar) * 100;
      if (upPct > maxUpPct) maxUpPct = upPct;
    }
    if (maxCloseSoFar > 0) {
      const downPct = ((maxCloseSoFar - cur) / maxCloseSoFar) * 100;
      if (downPct > maxDownPct) maxDownPct = downPct;
    }
  }

  // 2. Detect true opening wave order via O(len) suffix extremes
  let hasDownThenUp = false;
  let hasUpThenDown = false;
  const startC = bars[lo].c;

  if (startC > 0 && len > minSwingBars * 2) {
    const suffixMax = new Float64Array(len);
    const suffixMin = new Float64Array(len);
    suffixMax[len - 1] = bars[hi].c;
    suffixMin[len - 1] = bars[hi].c;
    for (let k = len - 2; k >= 0; k -= 1) {
      const c = bars[lo + k].c;
      suffixMax[k] = c > suffixMax[k + 1] ? c : suffixMax[k + 1];
      suffixMin[k] = c < suffixMin[k + 1] ? c : suffixMin[k + 1];
    }

    // Determine which direction breaks meaningfully first from startC
    const earlyUpGate = Math.max(6, minUpPct * 0.55);
    const earlyDownGate = Math.max(6, minDownPct * 0.55);
    let firstMajorDir: "up" | "down" | null = null;
    for (let k = 1; k < len; k += 1) {
      const chg = ((bars[lo + k].c - startC) / startC) * 100;
      if (chg >= earlyUpGate) {
        firstMajorDir = "up";
        break;
      }
      if (chg <= -earlyDownGate) {
        firstMajorDir = "down";
        break;
      }
    }

    // True "down-then-up" (先跌再涨): opens downward first -> reaches a trough >= minDownPct below start -> rallies >= minUpPct after trough
    if (firstMajorDir === "down") {
      for (let k = minSwingBars; k <= len - 1 - minSwingBars; k += 1) {
        const troughC = bars[lo + k].c;
        if (troughC <= 0) continue;
        const dropFromStart = ((startC - troughC) / startC) * 100;
        if (dropFromStart < minDownPct) continue;
        const laterPeak = suffixMax[k + minSwingBars];
        const rallyAfter = ((laterPeak - troughC) / troughC) * 100;
        if (rallyAfter >= minUpPct) {
          hasDownThenUp = true;
          break;
        }
      }
    }

    // True "up-then-down" (先涨再跌): opens upward first -> reaches a peak >= minUpPct above start -> drops >= minDownPct after peak
    if (firstMajorDir === "up") {
      for (let k = minSwingBars; k <= len - 1 - minSwingBars; k += 1) {
        const peakC = bars[lo + k].c;
        if (peakC <= 0) continue;
        const rallyFromStart = ((peakC - startC) / startC) * 100;
        if (rallyFromStart < minUpPct) continue;
        const laterTrough = suffixMin[k + minSwingBars];
        const dropAfter = ((peakC - laterTrough) / peakC) * 100;
        if (dropAfter >= minDownPct) {
          hasUpThenDown = true;
          break;
        }
      }
    }
  }

  const waveOrder: ReplayWaveOrder = hasDownThenUp
    ? "down-then-up"
    : hasUpThenDown
      ? "up-then-down"
      : "mixed";

  return {
    hasUpWave: maxUpPct >= minUpPct,
    hasDownWave: maxDownPct >= minDownPct,
    hasUpThenDown,
    hasDownThenUp,
    waveOrder,
    maxUpPct: round2(maxUpPct),
    maxDownPct: round2(maxDownPct),
  };
}

export type RandomWaveReplayResult = {
  startIdx: number;
  endIdx: number;
  barCount: number;
  maxUpPct: number;
  maxDownPct: number;
  hasBothWaves: boolean;
  waveOrder: ReplayWaveOrder;
};

/**
 * Pick a random replay range for stock drill training:
 * - Strictly 150..500 bars inclusive (`barCount = endIdx - startIdx + 1`) whenever data allows
 * - Preserves left-side MA warmup history (`>= 120` bars when totalBars >= 280)
 * - Strictly requires at least one rising wave AND one falling wave
 * - Actively balances 50/50 between "down-then-up" (先跌再涨) and "up-then-down" (先涨再跌)
 *   so secular bull-market stocks don't overwhelmingly bias drills toward "up-then-down"!
 */
export function pickRandomWaveReplayRange(
  bars: DualMaBar[],
  options?: {
    minBars?: number;
    maxBars?: number;
    minHistory?: number;
    avoidStartIdx?: number | null;
    preferredOrder?: "balanced" | "up-then-down" | "down-then-up";
    rng?: () => number;
  },
): RandomWaveReplayResult | null {
  const totalBars = bars.length;
  if (totalBars < 10) return null;

  const rng = options?.rng ?? Math.random;
  const targetMinBars = options?.minBars ?? 150;
  const targetMaxBars = options?.maxBars ?? 500;
  const desiredHistory = options?.minHistory ?? 120;
  const avoidStartIdx = options?.avoidStartIdx ?? null;
  const preferredOrder = options?.preferredOrder ?? "balanced";
  const targetOrder: "up-then-down" | "down-then-up" =
    preferredOrder === "balanced"
      ? rng() < 0.5
        ? "down-then-up"
        : "up-then-down"
      : preferredOrder;

  // Determine feasible minHistory and [minBars, maxBars] for the available bar count
  let effMinHistory: number;
  let effMinBars: number;
  let effMaxBars: number;

  if (totalBars >= targetMinBars + desiredHistory) {
    effMinHistory = desiredHistory;
    effMinBars = targetMinBars;
    effMaxBars = Math.min(targetMaxBars, totalBars - effMinHistory);
  } else if (totalBars >= targetMinBars + 1) {
    // Still honor >= 150 bars strictly, trimming warmup history only as much as necessary
    effMinHistory = Math.max(1, Math.min(desiredHistory, totalBars - targetMinBars));
    effMinBars = targetMinBars;
    effMaxBars = Math.min(targetMaxBars, totalBars - effMinHistory);
  } else {
    // Very young IPO with < 150 total bars: gracefully replay the largest available segment
    effMinHistory = Math.min(20, Math.floor(totalBars * 0.2));
    effMinBars = Math.max(5, totalBars - effMinHistory);
    effMaxBars = effMinBars;
  }

  const maxStart = totalBars - effMinBars;
  if (maxStart < effMinHistory) {
    const clamped = clampReplayRange(totalBars, Math.max(0, totalBars - effMinBars), totalBars - 1);
    const check = evaluateSegmentWaves(bars, clamped.startIdx, clamped.endIdx, 3, 3, 5);
    return {
      startIdx: clamped.startIdx,
      endIdx: clamped.endIdx,
      barCount: clamped.endIdx - clamped.startIdx + 1,
      maxUpPct: check.maxUpPct,
      maxDownPct: check.maxDownPct,
      hasBothWaves: check.hasUpWave && check.hasDownWave,
      waveOrder: check.waveOrder,
    };
  }

  const tiers: Array<{ minUp: number; minDown: number; minSwingBars: number; attempts: number }> = [
    { minUp: 15, minDown: 12, minSwingBars: 10, attempts: 240 },
    { minUp: 10, minDown: 8, minSwingBars: 8, attempts: 200 },
    { minUp: 5, minDown: 5, minSwingBars: 6, attempts: 160 },
  ];

  const sampleCandidate = () => {
    const startIdx = effMinHistory + Math.floor(rng() * (maxStart - effMinHistory + 1));
    const maxLenHere = Math.min(effMaxBars, totalBars - startIdx);
    const minLenHere = Math.min(effMinBars, maxLenHere);
    const barCount = minLenHere + Math.floor(rng() * (maxLenHere - minLenHere + 1));
    const endIdx = Math.min(totalBars - 1, startIdx + barCount - 1);
    return { startIdx, endIdx, barCount: endIdx - startIdx + 1 };
  };

  let bestAnyOrderMatch: RandomWaveReplayResult | null = null;
  let bestFallback: {
    startIdx: number;
    endIdx: number;
    barCount: number;
    check: WaveSwingCheck;
    score: number;
  } | null = null;

  // Phase 1: Seek a segment matching BOTH strong dual waves AND the balanced targetOrder (50% down-then-up / 50% up-then-down)
  for (const tier of tiers) {
    let nearTargetMatch: RandomWaveReplayResult | null = null;
    for (let attempt = 0; attempt < tier.attempts; attempt += 1) {
      const cand = sampleCandidate();
      const check = evaluateSegmentWaves(
        bars,
        cand.startIdx,
        cand.endIdx,
        tier.minUp,
        tier.minDown,
        tier.minSwingBars,
      );
      const score = Math.min(check.maxUpPct, check.maxDownPct);
      if (!bestFallback || score > bestFallback.score) {
        bestFallback = { ...cand, check, score };
      }

      const matchesOrder =
        targetOrder === "down-then-up" ? check.hasDownThenUp : check.hasUpThenDown;
      const farEnough = avoidStartIdx == null || Math.abs(cand.startIdx - avoidStartIdx) >= 20;

      if (matchesOrder) {
        const res: RandomWaveReplayResult = {
          startIdx: cand.startIdx,
          endIdx: cand.endIdx,
          barCount: cand.barCount,
          maxUpPct: check.maxUpPct,
          maxDownPct: check.maxDownPct,
          hasBothWaves: true,
          waveOrder: targetOrder,
        };
        if (farEnough) return res;
        if (!nearTargetMatch) nearTargetMatch = res;
      } else if (check.hasUpWave && check.hasDownWave && !bestAnyOrderMatch && farEnough) {
        bestAnyOrderMatch = {
          startIdx: cand.startIdx,
          endIdx: cand.endIdx,
          barCount: cand.barCount,
          maxUpPct: check.maxUpPct,
          maxDownPct: check.maxDownPct,
          hasBothWaves: true,
          waveOrder: check.waveOrder,
        };
      }
    }
    if (nearTargetMatch) return nearTargetMatch;
  }

  // Phase 2: If the symbol genuinely lacked any segment in targetOrder even at 5%/5%, fall back to best dual-wave segment
  if (bestAnyOrderMatch) return bestAnyOrderMatch;

  const fb = bestFallback ?? {
    ...sampleCandidate(),
    check: {
      hasUpWave: false,
      hasDownWave: false,
      hasUpThenDown: false,
      hasDownThenUp: false,
      waveOrder: "mixed" as ReplayWaveOrder,
      maxUpPct: 0,
      maxDownPct: 0,
    },
  };
  return {
    startIdx: fb.startIdx,
    endIdx: fb.endIdx,
    barCount: fb.barCount,
    maxUpPct: fb.check.maxUpPct,
    maxDownPct: fb.check.maxDownPct,
    hasBothWaves: fb.check.hasUpWave && fb.check.hasDownWave,
    waveOrder: fb.check.waveOrder,
  };
}

/**
 * Compute compounded simulated trading performance, buy-and-hold benchmark,
 * win rate, and bar-by-bar mark-to-market max drawdown from startIdx..currentIdx.
 * Supports independent simultaneous long + short legs without forced mutual exclusion.
 */
export function computeReplayStats(
  bars: DualMaBar[],
  startIdx: number,
  currentIdx: number,
  closedTrades: ReplayClosedTrade[],
  openInput: ReplayOpenPositions | ReplayPosition | null,
): ReplayStats {
  const safeCurrent = Math.max(0, Math.min(bars.length - 1, currentIdx));
  const safeStart = Math.max(0, Math.min(safeCurrent, startIdx));
  const openPositions = normalizeOpenPositions(openInput);
  const activeOpenList = [openPositions.long, openPositions.short].filter(
    (p): p is ReplayPosition => p != null && p.entryIndex <= safeCurrent,
  );

  // Realized compounded return from closed trades (only trades closed at or before currentIdx)
  const activeClosed = closedTrades.filter((t) => t.exitIndex <= safeCurrent);
  let realizedEquity = 1;
  let winCount = 0;
  let lossCount = 0;

  for (const trade of activeClosed) {
    realizedEquity *= Math.max(0, 1 + trade.returnPct / 100);
    if (trade.returnPct > 0) winCount += 1;
    else if (trade.returnPct < 0) lossCount += 1;
  }

  const currentBar = bars[safeCurrent];
  const startBar = bars[safeStart];

  const longOpenReturnPct =
    openPositions.long && currentBar && openPositions.long.entryIndex <= safeCurrent
      ? computePositionReturnPct(openPositions.long, currentBar.c)
      : null;

  const shortOpenReturnPct =
    openPositions.short && currentBar && openPositions.short.entryIndex <= safeCurrent
      ? computePositionReturnPct(openPositions.short, currentBar.c)
      : null;

  const openReturnPct =
    longOpenReturnPct != null && shortOpenReturnPct != null
      ? round2(longOpenReturnPct + shortOpenReturnPct)
      : (longOpenReturnPct ?? shortOpenReturnPct);

  const totalEquity =
    openReturnPct != null
      ? realizedEquity * Math.max(0, 1 + openReturnPct / 100)
      : realizedEquity;

  const realizedReturnPct = round2((realizedEquity - 1) * 100);
  const totalReturnPct = round2((totalEquity - 1) * 100);

  const buyAndHoldPct =
    startBar && currentBar && startBar.c > 0
      ? round2(((currentBar.c - startBar.c) / startBar.c) * 100)
      : null;

  const excessReturnPct =
    buyAndHoldPct != null ? round2(totalReturnPct - buyAndHoldPct) : null;

  // Bar-by-bar mark-to-market equity curve for Max Drawdown AND strategy vs buy-and-hold chart
  let peakEquity = 1;
  let maxDrawdownPct = 0;
  const equityCurve: ReplayEquityPoint[] = [];
  if (bars.length > 0 && startBar && startBar.c > 0) {
    const sortedByExit = [...activeClosed].sort((a, b) => a.exitIndex - b.exitIndex);
    let settledPtr = 0;
    let runningRealized = 1;

    for (let i = safeStart; i <= safeCurrent; i += 1) {
      while (settledPtr < sortedByExit.length && sortedByExit[settledPtr].exitIndex < i) {
        runningRealized *= Math.max(0, 1 + sortedByExit[settledPtr].returnPct / 100);
        settledPtr += 1;
      }

      const bar = bars[i];
      let activeLegReturnSum = 0;
      let hasActiveLeg = false;

      // Sum mark-to-market return of all closed trades that were open on bar i (including simultaneous long+short)
      for (let k = settledPtr; k < sortedByExit.length; k += 1) {
        const tr = sortedByExit[k];
        if (i >= tr.entryIndex && i <= tr.exitIndex) {
          const r = i === tr.exitIndex ? tr.returnPct : computePositionReturnPct(tr, bar.c);
          activeLegReturnSum += r;
          hasActiveLeg = true;
        }
      }

      // Plus any currently open long / short legs active on bar i
      for (const pos of activeOpenList) {
        if (i >= pos.entryIndex) {
          activeLegReturnSum += computePositionReturnPct(pos, bar.c);
          hasActiveLeg = true;
        }
      }

      const markEquity = hasActiveLeg
        ? runningRealized * Math.max(0, 1 + activeLegReturnSum / 100)
        : runningRealized;

      if (markEquity > peakEquity) peakEquity = markEquity;
      if (peakEquity > 0) {
        const dd = ((peakEquity - markEquity) / peakEquity) * 100;
        if (dd > maxDrawdownPct) maxDrawdownPct = dd;
      }

      const strategyPct = round2((markEquity - 1) * 100);
      const benchmarkPct = round2(((bar.c - startBar.c) / startBar.c) * 100);
      equityCurve.push({
        idx: i,
        label: bar.label,
        strategyPct,
        benchmarkPct,
        excessPct: round2(strategyPct - benchmarkPct),
      });
    }
  }

  const tradeCount = activeClosed.length;
  const winRatePct = tradeCount > 0 ? round2((winCount / tradeCount) * 100) : null;

  return {
    openReturnPct,
    longOpenReturnPct,
    shortOpenReturnPct,
    realizedReturnPct,
    totalReturnPct,
    buyAndHoldPct,
    excessReturnPct,
    tradeCount,
    winCount,
    lossCount,
    winRatePct,
    maxDrawdownPct: round2(maxDrawdownPct),
    equity: round2(totalEquity * 100) / 100,
    equityCurve,
  };
}
