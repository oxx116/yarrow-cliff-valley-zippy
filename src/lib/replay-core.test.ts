import test from "node:test";
import assert from "node:assert/strict";
import type { DualMaBar } from "./dual-ma-core.ts";
import {
  clampReplayRange,
  closeReplayPosition,
  computePositionReturnPct,
  computeReplayStats,
  evaluateSegmentWaves,
  pickRandomReplayRange,
  pickRandomWaveReplayRange,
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

test("evaluateSegmentWaves rejects monotonic uptrend and accepts up+down waves", () => {
  // Pure monotonic uptrend: 100 -> 250 with zero pullback
  const monoUp = makeBars(Array.from({ length: 180 }, (_, i) => 100 + i * 0.8));
  const monoRes = evaluateSegmentWaves(monoUp, 0, 179, 15, 12, 12);
  assert.equal(monoRes.hasUpWave, true);
  assert.equal(monoRes.hasDownWave, false);

  // Up wave (100 -> 160) followed by down wave (160 -> 115) => up-then-down
  const waveCloses = Array.from({ length: 200 }, (_, i) => {
    if (i < 100) return 100 + i * 0.6;
    return 160 - (i - 100) * 0.45;
  });
  const waveBars = makeBars(waveCloses);
  const waveRes = evaluateSegmentWaves(waveBars, 0, 199, 15, 12, 12);
  assert.equal(waveRes.hasUpWave, true);
  assert.equal(waveRes.hasDownWave, true);
  assert.equal(waveRes.hasUpThenDown, true);
  assert.equal(waveRes.hasDownThenUp, false);
  assert.equal(waveRes.waveOrder, "up-then-down");

  // Down wave (160 -> 110) followed by up wave (110 -> 170) => down-then-up
  const downUpCloses = Array.from({ length: 200 }, (_, i) => {
    if (i < 90) return 160 - (i / 90) * 50;
    return 110 + ((i - 90) / 110) * 60;
  });
  const downUpBars = makeBars(downUpCloses);
  const downUpRes = evaluateSegmentWaves(downUpBars, 0, 199, 15, 12, 12);
  assert.equal(downUpRes.hasDownThenUp, true);
  assert.equal(downUpRes.hasUpThenDown, false);
  assert.equal(downUpRes.waveOrder, "down-then-up");
});

test("pickRandomWaveReplayRange balances 50/50 between down-then-up and up-then-down within 150..500 bars", () => {
  // Build 1400 bars: heavily bull-biased secular uptrend punctuated by periodic pullbacks
  const closes: number[] = [];
  for (let i = 0; i < 1400; i += 1) {
    if (i < 450) {
      closes.push(100 + i * 0.25); // monotonic uptrend only
    } else {
      const phase = ((i - 450) % 180) / 180;
      const base = 180 + (i - 450) * 0.08;
      // 70% rally, 30% sharp drop (mimics real US stocks!)
      const mult = phase < 0.7 ? 0.82 + (phase / 0.7) * 0.45 : 1.27 - ((phase - 0.7) / 0.3) * 0.45;
      closes.push(base * mult);
    }
  }
  const bars = makeBars(closes);

  let seed = 42;
  const detRng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  let upDownCnt = 0;
  let downUpCnt = 0;
  for (let k = 0; k < 40; k += 1) {
    const picked = pickRandomWaveReplayRange(bars, { rng: detRng });
    assert.ok(picked != null);
    assert.ok(picked.barCount >= 150, `barCount ${picked.barCount} < 150`);
    assert.ok(picked.barCount <= 500, `barCount ${picked.barCount} > 500`);
    assert.equal(picked.hasBothWaves, true);
    if (picked.waveOrder === "up-then-down") upDownCnt += 1;
    if (picked.waveOrder === "down-then-up") downUpCnt += 1;
  }
  // Both wave orders must appear substantially (~50/50) even on a bull-biased ticker
  assert.ok(downUpCnt >= 12, `expected balanced down-then-up count, got ${downUpCnt}/40`);
  assert.ok(upDownCnt >= 12, `expected balanced up-then-down count, got ${upDownCnt}/40`);
});

test("computeReplayStats supports simultaneous long and short positions accurately", () => {
  // Prices: 100 -> 120 -> 90 -> 105
  const bars = makeBars([100, 120, 90, 105]);

  // Open Long at idx 0 ($100) AND open Short at idx 1 ($120) simultaneously
  const longPos: ReplayPosition = {
    side: "long",
    entryIndex: 0,
    entryTime: bars[0].time,
    entryLabel: bars[0].label,
    entryPrice: 100,
  };
  const shortPos: ReplayPosition = {
    side: "short",
    entryIndex: 1,
    entryTime: bars[1].time,
    entryLabel: bars[1].label,
    entryPrice: 120,
  };

  // At idx 2 ($90): Long = -10%, Short = +25% => combined open = +15%
  const statsDual = computeReplayStats(bars, 0, 2, [], { long: longPos, short: shortPos });
  assert.equal(statsDual.longOpenReturnPct, -10);
  assert.equal(statsDual.shortOpenReturnPct, 25);
  assert.equal(statsDual.openReturnPct, 15);
  assert.equal(statsDual.totalReturnPct, 15);
  // Peak was +20% at idx 1 ($120), dropped to +15% at idx 2 => dd = (1.20 - 1.15) / 1.20 = 4.17%
  assert.equal(statsDual.maxDrawdownPct, 4.17);

  // Now close Short at idx 2 ($90 => +25%) while keeping Long open through idx 3 ($105 => +5%)
  const closedShort = closeReplayPosition(shortPos, bars[2], 2, "s1");
  assert.equal(closedShort.returnPct, 25);
  const statsAfterShortClose = computeReplayStats(bars, 0, 3, [closedShort], {
    long: longPos,
    short: null,
  });
  assert.equal(statsAfterShortClose.realizedReturnPct, 25);
  assert.equal(statsAfterShortClose.longOpenReturnPct, 5);
  assert.equal(statsAfterShortClose.shortOpenReturnPct, null);
  // 1.25 * 1.05 = 1.3125 => +31.25%
  assert.equal(statsAfterShortClose.totalReturnPct, 31.25);
  assert.equal(statsAfterShortClose.equityCurve.length, 4);
  assert.equal(statsAfterShortClose.equityCurve[0].strategyPct, 0);
  assert.equal(statsAfterShortClose.equityCurve[0].benchmarkPct, 0);
  assert.equal(statsAfterShortClose.equityCurve[3].strategyPct, 31.25);
  assert.equal(statsAfterShortClose.equityCurve[3].benchmarkPct, 5);
  assert.equal(statsAfterShortClose.equityCurve[3].excessPct, 26.25);
});
