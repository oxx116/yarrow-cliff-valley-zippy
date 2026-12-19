import assert from "node:assert/strict";
import test from "node:test";
import {
  analyzeDualMa,
  computeDeductionAt,
  detectRecentMaCrosses,
  DUAL_MA_COLORS,
  matchMaCrossRule,
  type DualMaBar,
} from "./dual-ma-core.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const BASE_TS = Date.parse("2025-01-02T21:00:00Z");

function makeBar(index: number, o: number, h: number, l: number, c: number, v = 1000000): DualMaBar {
  const t = BASE_TS + index * DAY_MS;
  const day = new Date(t).toISOString().slice(0, 10);
  return { t, time: day, label: day, o, h, l, c, v };
}

test("Rule 1 & 8: 6均线、TOC 5因子评分染色、趋势切换提示与 DIFF(120) 乖离率", () => {
  // 130 bars trending steadily up, then steep drop for oversold DIFF(120) <= -50%
  const bars: DualMaBar[] = [];
  for (let i = 0; i < 160; i += 1) {
    const p = 100 + i * 0.8;
    bars.push(makeBar(i, p - 0.3, p + 0.6, p - 0.6, p));
  }
  const upAnalysis = analyzeDualMa(bars, "1d");
  const lastUp = upAnalysis.bars.length - 1;
  assert.ok(upAnalysis.ma20[lastUp] != null && upAnalysis.ema120[lastUp] != null);
  assert.equal(upAnalysis.toc[lastUp].state, "bull");
  assert.equal(upAnalysis.toc[lastUp].bullScore, 7);
  assert.equal(upAnalysis.toc[lastUp].bearScore, 0);
  assert.equal(upAnalysis.toc[lastUp].color, DUAL_MA_COLORS.tocBull);
  assert.ok((upAnalysis.diff120[lastUp] ?? 0) > 0);

  // Sharp crash below 50% of EMA120 -> DIFF(120) <= -50% & TOC bear
  const crashBars = [...bars];
  const ema120Before = upAnalysis.ema120[lastUp]!;
  for (let k = 0; k < 25; k += 1) {
    const p = Math.max(ema120Before * 0.42, 220 - k * 6.5);
    crashBars.push(makeBar(160 + k, p + 1, p + 1.5, p - 1.5, p));
  }
  const crashAnalysis = analyzeDualMa(crashBars, "1d");
  const lastCrash = crashAnalysis.bars.length - 1;
  assert.equal(crashAnalysis.toc[lastCrash].state, "bear");
  assert.equal(crashAnalysis.toc[lastCrash].color, DUAL_MA_COLORS.tocBear);
  assert.ok((crashAnalysis.diff120[lastCrash] ?? 0) <= -50);
  assert.equal(crashAnalysis.summary.diff120Oversold, true);
  assert.ok(crashAnalysis.toc.some((pt) => pt.flip === "转空"));
});

test("Rule 2: 抵扣价 20/60/120、动态预演射线与第一转折点判定", () => {
  // 140 bars: flat/downward then strong bounce above ray20High with EMA20 > MA20
  const bars: DualMaBar[] = [];
  for (let i = 0; i < 120; i += 1) {
    const p = 150 - i * 0.25;
    bars.push(makeBar(i, p + 0.2, p + 0.5, p - 0.5, p));
  }
  // Bars 120..129: gentle decline so window [ref-19..ref-10] has known high
  for (let i = 120; i < 130; i += 1) {
    const p = 120 - (i - 120) * 0.5;
    bars.push(makeBar(i, p + 0.2, p + 0.5, p - 0.5, p));
  }
  // Bars 130..139: strong rebound above window [120..129] max close (120) -> EMA20 > MA20
  for (let i = 130; i < 140; i += 1) {
    const p = 116 + (i - 130) * 1.4; // ends at 128.6 > 120
    bars.push(makeBar(i, p - 0.3, p + 0.6, p - 0.5, p));
  }
  const analysis = analyzeDualMa(bars, "1d");
  const refIdx = bars.length - 1; // 139
  const ded = computeDeductionAt(bars, analysis.ma20, analysis.ema20, refIdx);
  assert.ok(ded);
  assert.equal(ded.points.p20?.index, refIdx - 19);
  assert.equal(ded.points.p60?.index, refIdx - 59);
  assert.equal(ded.points.p120?.index, refIdx - 119);
  assert.equal(ded.rays.r20?.windowStartIdx, refIdx - 19);
  assert.equal(ded.rays.r20?.windowEndIdx, refIdx - 10);
  assert.equal(ded.rays.r20?.price, 120);
  assert.equal(ded.aboveRay20, true);
  assert.equal(ded.firstTurningPoint, true);
});

test("Rule 3 & 4: 均线密集 (<=2.5%)、周线特级提示、均线拐头与 >=15° 发散分级", () => {
  // Flat consolidation -> MA20/MA60/MA120 spread <= 2.5%
  const flatBars: DualMaBar[] = [];
  for (let i = 0; i < 150; i += 1) {
    const p = 100 + Math.sin(i / 4) * 0.8;
    flatBars.push(makeBar(i, p - 0.2, p + 0.5, p - 0.5, p));
  }
  const wkCluster = analyzeDualMa(flatBars, "1wk");
  assert.equal(wkCluster.summary.isClustered, true);
  assert.equal(wkCluster.summary.isWeeklyClusterSuper, true);
  assert.ok(wkCluster.summary.alerts.some((a) => a.text.includes("周线均线密集")));

  // Strong upward breakout after consolidation -> MA20 turns up & >= 15 deg divergence
  const breakoutBars = [...flatBars];
  for (let k = 0; k < 25; k += 1) {
    const p = 101 + k * 2.2;
    breakoutBars.push(makeBar(150 + k, p - 0.5, p + 1.0, p - 0.8, p));
  }
  const bullDiv = analyzeDualMa(breakoutBars, "1d");
  assert.ok(bullDiv.turns.some((t) => t.period === 20 && t.direction === "up"));
  assert.ok((bullDiv.summary.angle20 ?? 0) >= 15);
  assert.ok(
    bullDiv.summary.divergenceLevel === "初步走强" ||
      bullDiv.summary.divergenceLevel === "中度走强" ||
      bullDiv.summary.divergenceLevel === "高度走强",
  );
});

test("Rule 5: 底部 2B 结构 4 步状态机（无固定 K 线根数限制）", () => {
  const bars: DualMaBar[] = [];
  // Downtrend into local low A at index 70 (lowA = 80.0)
  for (let i = 0; i < 70; i += 1) {
    const p = 130 - i * 0.65;
    bars.push(makeBar(i, p + 0.5, p + 1.0, p - 0.8, p));
  }
  // Index 70: Low A (low = 80.0)
  bars.push(makeBar(70, 84, 84.5, 80.0, 82.0));
  // Bounce away for 8 bars
  const bounce = [83, 85, 87, 88, 86, 85, 83.5, 82];
  bounce.forEach((p, idx) => bars.push(makeBar(71 + idx, p - 0.5, p + 1.0, p - 0.8, p)));
  // Step 2: Fake breakdown below 80.0 (indices 79..80, breakLow = 77.5)
  bars.push(makeBar(79, 81, 81.5, 78.2, 79.0));
  bars.push(makeBar(80, 79, 79.5, 77.5, 78.5));
  // Step 3: Strong rally closing strictly above lowA (80.0) after 3 bars
  bars.push(makeBar(81, 78.8, 80.2, 78.4, 79.6));
  bars.push(makeBar(82, 79.8, 83.5, 79.5, 83.0)); // close 83 > 80.0
  bars.push(makeBar(83, 83.0, 86.0, 82.5, 85.2));
  // Step 4: Pullback holding low >= 80.0, then bounce confirm
  bars.push(makeBar(84, 85.0, 85.2, 82.0, 82.5));
  bars.push(makeBar(85, 82.5, 83.0, 80.4, 81.0)); // pullbackLow 80.4 >= 80.0
  bars.push(makeBar(86, 81.2, 84.8, 80.9, 84.5)); // confirm bounce

  const analysis = analyzeDualMa(bars, "1d");
  assert.ok(analysis.activeTwoB, "应识别出合格底部 2B 结构");
  assert.equal(analysis.activeTwoB.qualified, true);
  assert.equal(analysis.activeTwoB.lowA, 80.0);
  assert.ok(analysis.activeTwoB.breakLow < 80.0);
  assert.ok((analysis.activeTwoB.pullbackLow ?? 0) >= 80.0);
});

test("Rule 6 & 7: 三阶买点、MA20/MA60 死叉止损与假突破警报", () => {
  // Build base -> >=20% prior peak within 3 months -> genuine MA clustering (<=2.5%) -> breakout -> false breakout
  const bars: DualMaBar[] = [];
  for (let i = 0; i < 125; i += 1) {
    const p = 100 + Math.sin(i / 8) * 0.5;
    bars.push(makeBar(i, p - 0.2, p + 0.4, p - 0.4, p));
  }
  // Sharp spike peak (+25% wave) around bar 135
  const spikeUp = [104, 109, 114, 119, 124, 127, 123, 118, 112, 107];
  spikeUp.forEach((p, idx) => bars.push(makeBar(125 + idx, p - 0.5, p + 1.0, p - 0.8, p)));
  // Tight horizontal consolidation around 104 for 35 bars -> MA20/60/120 converge <= 2.5%
  for (let k = 0; k < 35; k += 1) {
    const p = 104 + Math.sin(k / 3) * 0.35;
    bars.push(makeBar(135 + k, p - 0.2, p + 0.4, p - 0.4, p));
  }
  // Rally & break above 128.0 peak (bars 170..174)
  const rally = [108, 114, 120, 126, 130];
  rally.forEach((p, idx) => bars.push(makeBar(170 + idx, p - 1, p + 1.5, p - 1.5, p)));
  // Rapid drop back below 128 AND below min(MA20, EMA20) with both MA20 & EMA20 curving downward
  const drop = [122, 114, 106, 98, 92, 86];
  drop.forEach((p, idx) => bars.push(makeBar(175 + idx, p + 2, p + 2.5, p - 1.5, p)));

  const analysis = analyzeDualMa(bars, "1d");
  const buy1Events = analysis.events.filter((e) => e.kind === "buy1");
  assert.ok(buy1Events.length > 0, "应识别 EMA20×EMA60 或 MA20×MA60 向上金叉且均线 >= -3° 的风险买1");
  assert.ok(buy1Events.every((e) => e.title === "风险买 1"));
  assert.ok(analysis.events.some((e) => e.kind === "stop-cross"), "应识别 MA20/MA60 死叉止损");
  assert.ok(analysis.falseBreakouts.length > 0, "应识别均线密集后假突破警报");

  // Downtrend followed by strong reversal -> both EMA20×EMA60 & MA20×MA60 upward crosses (风险买1) and EMA60×EMA120 (买点 3)
  const reversal: DualMaBar[] = [];
  for (let i = 0; i < 140; i += 1) {
    const p = 180 - i * 0.5;
    reversal.push(makeBar(i, p + 0.3, p + 0.6, p - 0.6, p));
  }
  for (let k = 0; k < 70; k += 1) {
    const p = 110 + k * 1.6;
    reversal.push(makeBar(140 + k, p - 0.4, p + 0.8, p - 0.6, p));
  }
  const revAnalysis = analyzeDualMa(reversal, "1d");
  const revRiskBuy1 = revAnalysis.events.filter((e) => e.kind === "buy1");
  assert.ok(
    revRiskBuy1.some((e) => /EMA20.*EMA60/.test(e.detail)),
    "应识别 EMA20 上穿 EMA60 的风险买1",
  );
  assert.ok(
    revRiskBuy1.some((e) => /MA20.*MA60/.test(e.detail)),
    "应识别 MA20 上穿 MA60 的风险买1",
  );
  assert.ok(revAnalysis.events.some((e) => e.kind === "buy3"), "应识别买点 3（EMA60 上穿 EMA120）");
});

test("Scanner: 近 5 个交易日内任意均线上穿/下穿识别与规则匹配", () => {
  // Construct a downtrend then sharp rebound so EMA20 crosses above EMA60 cleanly
  const bars: DualMaBar[] = [];
  for (let i = 0; i < 140; i += 1) {
    const p = 180 - i * 0.45;
    bars.push(makeBar(i, p + 0.3, p + 0.6, p - 0.6, p));
  }
  for (let k = 0; k < 40; k += 1) {
    const p = 117 + k * 1.5;
    bars.push(makeBar(140 + k, p - 0.4, p + 0.8, p - 0.6, p));
  }
  const full = analyzeDualMa(bars, "1d");
  // Find exact bar where EMA20 crossed up EMA60
  let emaCrossIdx = -1;
  for (let i = 60; i < full.bars.length; i += 1) {
    const curE20 = full.ema20[i];
    const curE60 = full.ema60[i];
    const prevE20 = full.ema20[i - 1];
    const prevE60 = full.ema60[i - 1];
    if (curE20 != null && curE60 != null && prevE20 != null && prevE60 != null && curE20 > curE60 && prevE20 <= prevE60) {
      emaCrossIdx = i;
      break;
    }
  }
  assert.ok(emaCrossIdx > 0, "测试序列应产生 EMA20 上穿 EMA60");

  // Slice 3 trading days after the cross -> daysAgo should be 3 (<= 5, matched!)
  const within5 = analyzeDualMa(bars.slice(0, emaCrossIdx + 4), "1d");
  const crossesWithin5 = detectRecentMaCrosses(within5, 5);
  const hitEmaUp = matchMaCrossRule(crossesWithin5, { fast: "EMA20", slow: "EMA60", direction: "up" }, 5);
  assert.ok(hitEmaUp != null, "3天前的 EMA20 上穿 EMA60 应在 5 天窗口内命中");
  assert.equal(hitEmaUp.daysAgo, 3);
  // Symmetric check: EMA60 crossed down EMA20 at the exact same bar
  const hitSymDown = matchMaCrossRule(crossesWithin5, { fast: "EMA60", slow: "EMA20", direction: "down" }, 5);
  assert.ok(hitSymDown != null && hitSymDown.daysAgo === 3);
  // Stricter 2-day rule should NOT match a 3-day-old cross
  const miss2Days = matchMaCrossRule(crossesWithin5, { fast: "EMA20", slow: "EMA60", direction: "up", maxDays: 2 }, 5);
  assert.equal(miss2Days, null);

  // Slice 7 trading days after the cross -> daysAgo = 7 (> 5, NOT matched!)
  const outside5 = analyzeDualMa(bars.slice(0, emaCrossIdx + 8), "1d");
  const crossesOutside5 = detectRecentMaCrosses(outside5, 5);
  const missOutside = matchMaCrossRule(crossesOutside5, { fast: "EMA20", slow: "EMA60", direction: "up" }, 5);
  assert.equal(missOutside, null, "超过 5 个交易日的交叉不应被 5 天窗口命中");
});
