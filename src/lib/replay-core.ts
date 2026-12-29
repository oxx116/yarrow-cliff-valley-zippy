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

export type ReplayStats = {
  openReturnPct: number | null;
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
};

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

/**
 * Compute compounded simulated trading performance, buy-and-hold benchmark,
 * win rate, and bar-by-bar mark-to-market max drawdown from startIdx..currentIdx.
 */
export function computeReplayStats(
  bars: DualMaBar[],
  startIdx: number,
  currentIdx: number,
  closedTrades: ReplayClosedTrade[],
  openPosition: ReplayPosition | null,
): ReplayStats {
  const safeCurrent = Math.max(0, Math.min(bars.length - 1, currentIdx));
  const safeStart = Math.max(0, Math.min(safeCurrent, startIdx));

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

  const openReturnPct =
    openPosition && currentBar && openPosition.entryIndex <= safeCurrent
      ? computePositionReturnPct(openPosition, currentBar.c)
      : null;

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

  // Bar-by-bar mark-to-market equity curve for accurate Max Drawdown
  let peakEquity = 1;
  let maxDrawdownPct = 0;
  if (bars.length > 0 && (activeClosed.length > 0 || openPosition != null)) {
    const sortedClosed = [...activeClosed].sort((a, b) => a.entryIndex - b.entryIndex);
    let closedPtr = 0;
    let runningRealized = 1;

    for (let i = safeStart; i <= safeCurrent; i += 1) {
      while (closedPtr < sortedClosed.length && sortedClosed[closedPtr].exitIndex < i) {
        runningRealized *= Math.max(0, 1 + sortedClosed[closedPtr].returnPct / 100);
        closedPtr += 1;
      }

      let markEquity = runningRealized;
      const bar = bars[i];

      // Check if an archived closed trade was open on bar i
      let matchedClosed: ReplayClosedTrade | null = null;
      for (let k = closedPtr; k < sortedClosed.length; k += 1) {
        const tr = sortedClosed[k];
        if (i >= tr.entryIndex && i <= tr.exitIndex) {
          matchedClosed = tr;
          break;
        }
      }

      if (matchedClosed) {
        const r =
          i === matchedClosed.exitIndex
            ? matchedClosed.returnPct
            : computePositionReturnPct(matchedClosed, bar.c);
        markEquity = runningRealized * Math.max(0, 1 + r / 100);
      } else if (openPosition && i >= openPosition.entryIndex) {
        const r = computePositionReturnPct(openPosition, bar.c);
        markEquity = runningRealized * Math.max(0, 1 + r / 100);
      }

      if (markEquity > peakEquity) peakEquity = markEquity;
      if (peakEquity > 0) {
        const dd = ((peakEquity - markEquity) / peakEquity) * 100;
        if (dd > maxDrawdownPct) maxDrawdownPct = dd;
      }
    }
  }

  const tradeCount = activeClosed.length;
  const winRatePct = tradeCount > 0 ? round2((winCount / tradeCount) * 100) : null;

  return {
    openReturnPct,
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
  };
}
