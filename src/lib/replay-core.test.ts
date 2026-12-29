import test from "node:test";
import assert from "node:assert/strict";
import type { DualMaBar } from "./dual-ma-core.ts";
import {
  clampReplayRange,
  closeReplayPosition,
  computePositionReturnPct,
  computeReplayStats,
  pickRandomReplayRange,
  type ReplayPosition,
} from "./replay-core.ts";

function makeBars(closes: number[]): DualMaBar[] {
  return closes.map((c, idx) => ({
    t: 1_700_000_000_000 + idx * 86_400_000,
    time: `2026-01-${String(idx + 1).padStart(2, "0")}`,
    label: `2026-01-${String(idx + 1).padStart(2, "0")}`,
    o: c,
    h: c * 1.01,
    l: c * 0.99,
    c,
    v: 1_000_000,
  }));
}

test("computePositionReturnPct computes accurate long and short returns", () => {
  assert.equal(computePositionReturnPct({ side: "long", entryPrice: 100 }, 112.5), 12.5);
  assert.equal(computePositionReturnPct({ side: "long", entryPrice: 100 }, 92), -8);
  assert.equal(computePositionReturnPct({ side: "short", entryPrice: 100 }, 85), 15);
  assert.equal(computePositionReturnPct({ side: "short", entryPrice: 100 }, 110), -10);
});

test("computeReplayStats compounds closed trades, marks open P&L, compares buy-and-hold, and tracks max drawdown", () => {
  // Prices: 100 -> 110 -> 120 -> 108 -> 96 -> 105
  const bars = makeBars([100, 110, 120, 108, 96, 105]);

  // Trade 1: Long at idx 0 ($100), close at idx 2 ($120) => +20%
  const pos1: ReplayPosition = {
    side: "long",
    entryIndex: 0,
    entryTime: bars[0].time,
    entryLabel: bars[0].label,
    entryPrice: bars[0].c,
  };
  const closed1 = closeReplayPosition(pos1, bars[2], 2, "t1");
  assert.equal(closed1.returnPct, 20);
  assert.equal(closed1.barsHeld, 2);

  // Trade 2: Long at idx 3 ($108), still open at idx 5 ($105) => -2.78%; dipped to $96 (-11.11%) at idx 4!
  const openPos: ReplayPosition = {
    side: "long",
    entryIndex: 3,
    entryTime: bars[3].time,
    entryLabel: bars[3].label,
    entryPrice: bars[3].c,
  };

  const stats = computeReplayStats(bars, 0, 5, [closed1], openPos);
  assert.equal(stats.realizedReturnPct, 20);
  assert.equal(stats.openReturnPct, -2.78);
  // Compounded: 1.20 * (1 - 0.0278) = 1.16664 => +16.66%
  assert.equal(stats.totalReturnPct, 16.66);
  // Buy & hold from $100 to $105 => +5.00%
  assert.equal(stats.buyAndHoldPct, 5);
  assert.equal(stats.excessReturnPct, 11.66);
  assert.equal(stats.tradeCount, 1);
  assert.equal(stats.winRatePct, 100);
  // Peak equity was 1.20 at idx 2, dipped to 1.20 * (96/108) = 1.0667 at idx 4 => 11.11% drawdown
  assert.equal(stats.maxDrawdownPct, 11.11);
});

test("clampReplayRange and pickRandomReplayRange produce valid bounded waves", () => {
  assert.deepEqual(clampReplayRange(100, -5, 150), { startIdx: 0, endIdx: 99 });
  assert.deepEqual(clampReplayRange(100, 99, 99), { startIdx: 98, endIdx: 99 });

  const picked = pickRandomReplayRange(200, 60, 35, 80, () => 0.5);
  assert.ok(picked != null);
  assert.ok(picked.startIdx >= 60);
  assert.ok(picked.endIdx > picked.startIdx);
  assert.ok(picked.endIdx < 200);
});
