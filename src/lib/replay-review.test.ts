import test from "node:test";
import assert from "node:assert/strict";
import { analyzeDualMa, type DualMaBar } from "./dual-ma-core.ts";
import { closeReplayPosition, computeReplayStats, EMPTY_OPEN_POSITIONS, type ReplayPosition } from "./replay-core.ts";
import { buildReplaySessionReview, captureIndicatorSnapshot } from "./replay-review.ts";

function makeTrendBars(closes: number[]): DualMaBar[] {
  return closes.map((c, idx) => ({
    t: 1_700_000_000_000 + idx * 86_400_000,
    time: `2025-${String(Math.floor(idx / 28) + 1).padStart(2, "0")}-${String((idx % 28) + 1).padStart(2, "0")}`,
    label: `2025-${String(Math.floor(idx / 28) + 1).padStart(2, "0")}-${String((idx % 28) + 1).padStart(2, "0")}`,
    o: c * 0.998,
    h: c * 1.012,
    l: c * 0.988,
    c,
    v: 1_000_000,
  }));
}

test("buildReplaySessionReview flags lucky-win when buying deep in bearish MA alignment even if profitable", () => {
  // 0..139: steady uptrend 100 -> 170
  // 140..199: steep bear downtrend 170 -> 100 (EMA20 < EMA60, TOC bear, MACD below)
  // 200..235: sharp V-shaped bounce 100 -> 135
  const closes: number[] = [];
  for (let i = 0; i < 140; i += 1) closes.push(100 + i * 0.5);
  for (let i = 0; i < 60; i += 1) closes.push(170 - i * 1.15);
  for (let i = 0; i < 36; i += 1) closes.push(101 + i * 0.95);

  const bars = makeTrendBars(closes);
  const analysis = analyzeDualMa(bars, "1d");

  // Buy right in the middle of the falling knife (idx 195, price ~$106) and exit on V-bounce (idx 230, price ~$130)
  const entryIdx = 195;
  const exitIdx = 230;
  const snap = captureIndicatorSnapshot(analysis, entryIdx);
  assert.equal(snap.maAlignment, "bear");
  assert.equal(snap.tocState, "bear");

  const pos: ReplayPosition = {
    side: "long",
    entryIndex: entryIdx,
    entryTime: bars[entryIdx].time,
    entryLabel: bars[entryIdx].label,
    entryPrice: bars[entryIdx].c,
  };
  const closed = closeReplayPosition(pos, bars[exitIdx], exitIdx, "lucky-1");
  assert.ok(closed.returnPct > 15);

  const stats = computeReplayStats(bars, 150, exitIdx, [closed], EMPTY_OPEN_POSITIONS);
  const review = buildReplaySessionReview(analysis, exitIdx, [closed], EMPTY_OPEN_POSITIONS, stats);

  assert.equal(review.luckyWinCount, 1);
  assert.equal(review.tradeDiagnoses[0].verdict, "lucky-win");
  assert.equal(review.tradeDiagnoses[0].verdictLabel, "虽赚钱但不应介入");
  assert.ok(review.problemSpots.some((p) => p.kind === "lucky-win"));
  assert.ok(review.recommendations.length >= 1);
});

test("buildReplaySessionReview rewards disciplined trend-following long and identifies mistake-loss root cause", () => {
  // 0..119: base around 100
  // 120..195: clean steady uptrend 100 -> 150
  // 196..235: sharp breakdown 150 -> 112
  const closes: number[] = [];
  for (let i = 0; i < 120; i += 1) closes.push(100 + Math.sin(i / 6) * 1.2);
  for (let i = 0; i < 76; i += 1) closes.push(101 + i * 0.65);
  for (let i = 0; i < 40; i += 1) closes.push(150 - i * 0.95);

  const bars = makeTrendBars(closes);
  const analysis = analyzeDualMa(bars, "1d");

  // Trade 1: Good trend long at idx 135 (early uptrend, EMA20 > EMA60, TOC bull), exit at idx 190
  const t1 = closeReplayPosition(
    {
      side: "long",
      entryIndex: 135,
      entryTime: bars[135].time,
      entryLabel: bars[135].label,
      entryPrice: bars[135].c,
    },
    bars[190],
    190,
    "good-1",
  );

  // Trade 2: Mistake loss — buy into breakdown at idx 210 and hold all the way down to idx 235
  const t2 = closeReplayPosition(
    {
      side: "long",
      entryIndex: 210,
      entryTime: bars[210].time,
      entryLabel: bars[210].label,
      entryPrice: bars[210].c,
    },
    bars[235],
    235,
    "loss-1",
  );

  assert.ok(t1.returnPct > 20);
  assert.ok(t2.returnPct < -12);

  const stats = computeReplayStats(bars, 125, 235, [t1, t2], EMPTY_OPEN_POSITIONS);
  const review = buildReplaySessionReview(analysis, 235, [t1, t2], EMPTY_OPEN_POSITIONS, stats);

  assert.equal(review.goodWinCount, 1);
  assert.equal(review.mistakeLossCount, 1);
  assert.equal(review.tradeDiagnoses[0].verdict, "good-win");
  assert.equal(review.tradeDiagnoses[1].verdict, "mistake-loss");
  assert.ok(review.problemSpots.some((p) => p.tradeNumber === 2 && (p.kind === "loss-entry" || p.kind === "loss-exit")));
  assert.ok(review.strengths.some((s) => s.includes("第 1 笔")));
});

test("buildReplaySessionReview enforces user's MACD zero-axis rules (both > 0, split = undecided, don't sell on above-zero death cross)", () => {
  // 0..119: base around 100
  // 120..175: strong rally 100 -> 155 (DIF & DEA both well above zero)
  // 176..184: brief shallow pullback 155 -> 147 (triggers above-zero MACD death cross while BOTH DIF & DEA stay > 0!)
  // 185..215: resumes strong uptrend 147 -> 182
  const closes: number[] = [];
  for (let i = 0; i < 120; i += 1) closes.push(100 + Math.sin(i / 8) * 0.8);
  for (let i = 0; i < 56; i += 1) closes.push(101 + i * 0.96);
  for (let i = 0; i < 9; i += 1) closes.push(155 - i * 0.9);
  for (let i = 0; i < 31; i += 1) closes.push(148 + i * 1.15);

  const bars = makeTrendBars(closes);
  const analysis = analyzeDualMa(bars, "1d");

  // Find the bar during pullback where both DIF > 0 && DEA > 0 AND DIF < DEA (above-zero death cross)
  let deathAboveZeroIdx = -1;
  for (let i = 176; i <= 190; i += 1) {
    const snap = captureIndicatorSnapshot(analysis, i);
    if (snap.macdZeroZone === "both-above-zero" && (snap.macdCross === "death" || snap.macdCross === "below")) {
      deathAboveZeroIdx = i;
      break;
    }
  }
  assert.ok(deathAboveZeroIdx > 0, "expected an above-zero death cross bar during pullback");

  // User buys at idx 135 and panic-sells on the above-zero death cross!
  const earlySellLong = closeReplayPosition(
    {
      side: "long",
      entryIndex: 135,
      entryTime: bars[135].time,
      entryLabel: bars[135].label,
      entryPrice: bars[135].c,
    },
    bars[deathAboveZeroIdx],
    deathAboveZeroIdx,
    "early-sell-1",
  );

  // User ALSO shorts right on that above-zero death cross (violating "零轴上方大趋势上涨"!)
  const badShort = closeReplayPosition(
    {
      side: "short",
      entryIndex: deathAboveZeroIdx,
      entryTime: bars[deathAboveZeroIdx].time,
      entryLabel: bars[deathAboveZeroIdx].label,
      entryPrice: bars[deathAboveZeroIdx].c,
    },
    bars[205],
    205,
    "bad-short-1",
  );

  const stats = computeReplayStats(bars, 125, 210, [earlySellLong, badShort], EMPTY_OPEN_POSITIONS);
  const review = buildReplaySessionReview(analysis, 210, [earlySellLong, badShort], EMPTY_OPEN_POSITIONS, stats);

  assert.ok(
    review.tradeDiagnoses[0].issueTags.includes("macd-above-zero-early-sell"),
    `expected macd-above-zero-early-sell tag, got ${review.tradeDiagnoses[0].issueTags}`,
  );
  assert.ok(
    review.tradeDiagnoses[1].issueTags.includes("macd-above-zero-death-short"),
    `expected macd-above-zero-death-short tag, got ${review.tradeDiagnoses[1].issueTags}`,
  );
  assert.ok(review.problemSpots.some((p) => p.badge === "零轴上方过早卖出"));
});
