import assert from "node:assert/strict";
import test from "node:test";
import {
  assessRecentVolume,
  detectIslandReversal,
  detectPostTrendConsolidation,
  detectTrendAt,
  readThree,
  reviewPatternsPure as reviewPatterns,
  scanPatterns,
  structurePriorityOf,
} from "./three-read.ts";
import type { YahooCandle } from "./yahoo.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const BASE_TS = Date.parse("2026-10-01T20:00:00Z");

function bar(dayIndex: number, o: number, h: number, l: number, c: number, v = 1000): YahooCandle {
  return { t: BASE_TS + dayIndex * DAY_MS, o, h, l, c, v };
}

function makeDowntrend(count = 32, startPrice = 160, step = 1.4, baseDay = 10, vol = 1000): YahooCandle[] {
  const out: YahooCandle[] = [];
  for (let i = 0; i < count; i += 1) {
    const p = startPrice - i * step;
    out.push(bar(baseDay + i, p + 0.5, p + 1.0, p - 1.0, p, vol));
  }
  return out;
}

function makeUptrend(count = 32, startPrice = 100, step = 1.4, baseDay = 10, vol = 1000): YahooCandle[] {
  const out: YahooCandle[] = [];
  for (let i = 0; i < count; i += 1) {
    const p = startPrice + i * step;
    out.push(bar(baseDay + i, p - 0.5, p + 1.0, p - 1.0, p, vol));
  }
  return out;
}

test("全局统一趋势与趋势后横盘整理函数", () => {
  const down = makeDowntrend(32);
  assert.equal(detectTrendAt(down, 31), "下跌");

  const up = makeUptrend(32);
  assert.equal(detectTrendAt(up, 31), "上涨");

  // 普通无前期趋势的横盘应判为横盘，且不满足趋势后横盘
  const flat: YahooCandle[] = [];
  for (let i = 0; i < 36; i += 1) {
    const p = 100 + (i % 2 === 0 ? 0.5 : -0.5);
    flat.push(bar(10 + i, p, p + 1, p - 1, p, 1000));
  }
  assert.equal(detectTrendAt(flat, 35), "横盘");
  assert.equal(detectPostTrendConsolidation(flat, 35, "下跌").ok, false);

  // 下跌趋势后连续 5 日窄幅横盘（振幅 <= 6%）应通过趋势后横盘
  const postDown = [...down];
  const anchor = down[down.length - 1].c;
  for (let i = 0; i < 5; i += 1) {
    const offset = i % 2 === 0 ? 0.6 : -0.6;
    postDown.push(bar(42 + i, anchor + offset, anchor + 1.5, anchor - 1.5, anchor - offset, 1000));
  }
  const cons = detectPostTrendConsolidation(postDown, postDown.length - 1, "下跌");
  assert.equal(cons.ok, true);
  assert.ok(cons.days >= 3 && cons.days <= 10);
});

test("全局统一量能评估：前5日均量及明显放大/持平/明显缩量分层", () => {
  const bars = [
    bar(1, 10, 11, 9, 10, 1000),
    bar(2, 10, 11, 9, 10, 1000),
    bar(3, 10, 11, 9, 10, 1000),
    bar(4, 10, 11, 9, 10, 1000),
    bar(5, 10, 11, 9, 10, 1000),
    bar(6, 10, 11, 9, 10, 1250),
  ];
  const expanded = assessRecentVolume(bars, 5);
  assert.equal(expanded.label, "明显放大");
  assert.equal(expanded.expanded, true);

  bars[5] = bar(6, 10, 11, 9, 10, 1050);
  const flat = assessRecentVolume(bars, 5);
  assert.equal(flat.label, "持平");
  assert.equal(flat.atLeastFlat, true);
  assert.equal(flat.expanded, false);

  bars[5] = bar(6, 10, 11, 9, 10, 750);
  const contracted = assessRecentVolume(bars, 5);
  assert.equal(contracted.label, "明显缩量");
  assert.equal(contracted.contracted, true);
});

test("单K线防误报下限：振幅>=0.8*ATR14、主影线>=60%、反向影线<=20%、锤子只比前一根量能", () => {
  const down = makeDowntrend(32, 160, 1.4, 10, 1000);
  // ATR14 约 2.4 -> 0.8*ATR14 约 1.92
  const last = down[down.length - 1];

  // 1) 微小振幅（range=1.0 < 0.8*ATR14）即使下影>=2*实体也不应触发锤子线
  const tinyRange = [...down, bar(42, last.c - 0.1, last.c, last.c - 1.0, last.c - 0.25, 1500)];
  assert.equal(readThree(tinyRange).hits.find((h) => h.name === "锤子线"), undefined);

  // 2) 长腿十字星（上下影各约45%，反向影线>20%）不应触发锤子线或倒锤子线
  const longLeggedDoji = [...down, bar(42, last.c - 0.1, last.c + 2.5, last.c - 2.5, last.c - 0.2, 2000)];
  assert.equal(readThree(longLeggedDoji).hits.find((h) => h.name === "锤子线" || h.name === "倒锤子线"), undefined);

  // 3) 合格锤子线：只比较前一根 K 线量能（若前一根量=2000，当前量=1500 < 2000 -> 无效）
  const highPrevVol = [...down.slice(0, -1), { ...last, v: 2000 }];
  const hammerFailAdj = [...highPrevVol, bar(42, last.c - 0.2, last.c, last.c - 4.0, last.c - 0.8, 1500)];
  assert.equal(readThree(hammerFailAdj).hits.find((h) => h.name === "锤子线"), undefined);

  // 当前量 >= 前一根量（2000）且满足防误报下限 -> 成立，且阳线跌破低点即失效
  const hammerPass = [...highPrevVol, bar(42, last.c - 0.2, last.c, last.c - 4.0, last.c - 0.8, 2100)];
  const hammerHit = readThree(hammerPass).hits.find((h) => h.name === "锤子线");
  assert.ok(hammerHit);
  assert.equal(hammerHit.breakHow, "strict");
  const brokenHammer = [...hammerPass, bar(43, last.c - 3.8, last.c, last.c - 4.2, last.c - 0.5, 1200)];
  assert.equal(reviewPatterns(brokenHammer).find((m) => m.name === "锤子线")?.status, "broken");

  // 4) 流星线使用全局量能：1.05x 为疑似流星线，1.3x 为合格流星线，0.9x 不触发
  const up = makeUptrend(32, 100, 1.4, 10, 1000);
  const upLast = up[up.length - 1];
  const starLow = [...up, bar(42, upLast.c + 0.2, upLast.c + 4.5, upLast.c, upLast.c + 0.8, 900)];
  assert.equal(readThree(starLow).hits.find((h) => h.name.includes("流星")), undefined);

  const starFlat = [...up, bar(42, upLast.c + 0.2, upLast.c + 4.5, upLast.c, upLast.c + 0.8, 1050)];
  assert.ok(readThree(starFlat).hits.find((h) => h.name === "疑似流星线"));

  const starExpanded = [...up, bar(42, upLast.c + 0.2, upLast.c + 4.5, upLast.c, upLast.c + 0.8, 1300)];
  assert.ok(readThree(starExpanded).hits.find((h) => h.name === "流星线"));
});

test("看涨抱线（标准+变形+趋势/趋势后横盘）与倒锤子线（1.2x前3日均量+75%权重+5日确认）", () => {
  const down = makeDowntrend(32, 160, 1.4, 10, 1000);
  const last = down[down.length - 1];

  // 1) 变形看涨抱线：A阴线带长下影，B阳线实体包住A实体和上影线（未包下影线）
  const aBar = bar(42, last.c, last.c + 0.5, last.c - 5.0, last.c - 1.5, 1000);
  const bBar = bar(43, last.c - 1.6, last.c + 1.5, last.c - 2.0, last.c + 1.0, 1400);
  const resVariant = readThree([...down, aBar, bBar]);
  const engulfHit = resVariant.hits.find((h) => h.name === "看涨抱线");
  assert.ok(engulfHit, "变形看涨抱线应成立");
  assert.equal(engulfHit.placeNote, "");
  assert.equal(engulfHit.breakHow, "strict");

  // 2) 倒锤子线：前3日均量=1000，1150(<1.2x)无效，2200(2.2x)有效且占75%权重
  const invFail = [...down, bar(42, last.c - 0.8, last.c + 3.5, last.c - 1.0, last.c - 0.2, 1150)];
  assert.equal(readThree(invFail).hits.find((h) => h.name === "倒锤子线"), undefined);

  const invPass = [...down, bar(42, last.c - 0.8, last.c + 3.5, last.c - 1.0, last.c - 0.2, 2200)];
  const invHit = readThree(invPass).hits.find((h) => h.name === "倒锤子线");
  assert.ok(invHit);
  assert.equal(invHit.breakAbove, last.c - 0.2);
  assert.equal(invHit.breakBelow, last.c - 0.8);
  assert.equal(invHit.score, 86); // 85*0.25 + 86*0.75 = 86

  // 5日内未站上实体上沿 => 标记未确认
  const noConfirm = [
    ...invPass,
    bar(43, last.c - 0.7, last.c - 0.3, last.c - 1.2, last.c - 0.5, 1000),
    bar(44, last.c - 0.6, last.c - 0.3, last.c - 1.1, last.c - 0.4, 1000),
    bar(45, last.c - 0.5, last.c - 0.25, last.c - 1.0, last.c - 0.3, 1000),
    bar(46, last.c - 0.4, last.c - 0.25, last.c - 0.9, last.c - 0.3, 1000),
    bar(47, last.c - 0.4, last.c - 0.25, last.c - 0.9, last.c - 0.3, 1000),
  ];
  assert.match(reviewPatterns(noConfirm).find((m) => m.name === "倒锤子线")?.explain ?? "", /未确认/);
});

test("同日多形态按课程有效性优先级取主形态，不叠加分数爆高", () => {
  // 验证第124期课程有效性优先级：岛形反转 > 锤子线 > 看涨抱线 > 启明星 > 倒锤子线 > 看涨孕线
  assert.ok(structurePriorityOf("底部岛形反转") < structurePriorityOf("锤子线"));
  assert.ok(structurePriorityOf("锤子线") < structurePriorityOf("看涨抱线"));
  assert.ok(structurePriorityOf("看涨抱线") < structurePriorityOf("启明星"));
  assert.ok(structurePriorityOf("启明星") < structurePriorityOf("倒锤子线"));
  assert.ok(structurePriorityOf("倒锤子线") < structurePriorityOf("看涨孕线"));

  // 同日同时满足「锤子线」与「看涨抱线」：按优先级仅保留 1 条「锤子线」，不加分叠加
  const down = makeDowntrend(32, 160, 1.4, 10, 1000);
  const last = down[down.length - 1];
  const aBar = bar(42, last.c, last.c + 0.2, last.c - 0.8, last.c - 0.6, 1000);
  const bBar = bar(43, last.c - 1.0, last.c + 0.7, last.c - 5.0, last.c + 0.5, 1300);
  const res = readThree([...down, aBar, bBar]);

  const bullHits = res.hits.filter((h) => h.kind === "止跌" && !h.placeNote);
  assert.equal(bullHits.length, 1, "同日同方向应按优先级只保留1条主形态");
  const primary = bullHits[0];
  assert.equal(primary.name, "锤子线", "锤子线优先级高于看涨抱线，应为主展示项");
  assert.equal(primary.resonance, false);
  assert.ok(primary.score < 85, "温和放量(1.3x)锤子线应落在可观察区间(<85)，不虚高");
});

test("顶部与底部岛形反转：最小缺口(>=0.2*ATR14)、盘中回补减弱与收盘回补B缺口硬失效", () => {
  // 底部岛形反转
  const down = makeDowntrend(32, 150, 1.2, 20, 1000);
  // A-1 = index 31: p=112.8, high=113.8, low=111.8, ATR14≈2.0 -> 0.2*ATR14≈0.4
  const bottomIsland = [
    ...down,
    bar(52, 108, 109, 105, 106, 1100), // A: high=109 < 111.8 (gap=2.8 >= 0.4)
    bar(53, 106, 108, 104, 105.5, 1000),
    bar(54, 105.5, 108.5, 104.5, 107, 1000), // B-1: high=108.5, low=104.5
    bar(55, 113, 116, 112.2, 115.5, 1400), // B: open>111.8, low>111.8 -> 情况1最强烈
  ];
  const botHit = detectIslandReversal(bottomIsland).find((h) => h.name === "底部岛形反转");
  assert.ok(botHit);
  assert.equal(botHit.form, 92);

  // 仅盘中影线刺穿 B 缺口（low=108.0 <= 108.5）但收盘仍在缺口上方（close=111.0 > 108.5）：扣分减弱、不失效
  const botFill = [...bottomIsland, bar(56, 114, 115, 108.0, 111.0, 1000)];
  const botFillMark = reviewPatterns(botFill).find((m) => m.name === "底部岛形反转");
  assert.equal(botFillMark?.status, "live");
  assert.equal(botFillMark?.deduction, "B缺口盘中回补");
  assert.match(botFillMark?.explain ?? "", /强度减弱/);

  // 收盘完全回补 B 缺口（close=108.4 <= B-1.high=108.5，即使尚未跌破 B-1.low=104.5）：直接判失效
  const botCloseFillBroken = [...bottomIsland, bar(56, 111, 112, 107.8, 108.4, 1200)];
  assert.equal(reviewPatterns(botCloseFillBroken).find((m) => m.name === "底部岛形反转")?.status, "broken");

  // 顶部岛形反转 + 低开高走补充校验 + 微缝假缺口过滤
  const up = makeUptrend(32, 100, 1.2, 20, 1000);
  // A-1 = index 31: p=137.2, high=138.2, low=136.2, ATR14≈2.0 -> 0.2*ATR14≈0.4
  const topBase = [
    ...up,
    bar(52, 141, 144, 140.5, 143, 1100),
    bar(53, 143, 145, 141, 142, 1000), // B-1: high=145, low=141
  ];
  const topStrong = [...topBase, bar(54, 137.5, 138.0, 134, 135, 1400)];
  assert.equal(detectIslandReversal(topStrong).find((h) => h.name === "顶部岛形反转")?.form, 92);

  const topLowOpenHighWick = [...topBase, bar(54, 137.5, 139.5, 136.5, 137.0, 1400)];
  assert.equal(detectIslandReversal(topLowOpenHighWick).find((h) => h.name === "顶部岛形反转")?.form, 64);

  // 仅盘中刺穿 B 缺口（high=141.5 >= 141）但收盘未回补（close=139.5 < 141）：扣分减弱、不失效
  const topIntradayFill = [...topStrong, bar(55, 136, 141.5, 135.5, 139.5, 1100)];
  const topFillMark = reviewPatterns(topIntradayFill).find((m) => m.name === "顶部岛形反转");
  assert.equal(topFillMark?.status, "live");
  assert.equal(topFillMark?.deduction, "B缺口盘中回补");

  // 类似 KO：收盘完全回补 B 缺口（close=141.5 >= B-1.low=141，即使未高于 B-1.high=145）直接判失效
  const topCloseFillBroken = [...topStrong, bar(55, 136, 144.8, 135.5, 141.5, 1300)];
  assert.equal(reviewPatterns(topCloseFillBroken).find((m) => m.name === "顶部岛形反转")?.status, "broken");

  // 微缝假缺口（A 缺口仅 0.1 < 0.2*ATR14≈0.4）应被过滤
  const tinyGapTop = [
    ...up,
    bar(52, 138.5, 140.0, 138.3, 139.0, 1100), // A.low=138.3 vs A-1.high=138.2 -> 仅 0.1
    bar(53, 136.5, 137.5, 135.0, 135.5, 1400),
  ];
  assert.equal(detectIslandReversal(tinyGapTop).length, 0, "小于 0.2*ATR14 的微缝假缺口应过滤");
  assert.ok(scanPatterns(topStrong).some((s) => s.name === "顶部岛形反转"));
});

test("可观察形态（<85分）精准输出最大扣分点，强烈形态（>=85分）不显示扣分点", () => {
  const down = makeDowntrend(32);
  const prev = down[down.length - 1];
  // 量能仅持平的锤子线 -> < 85 分，最大扣分点为量能偏平
  const flatVolHammer = [...down, bar(42, prev.c - 0.5, prev.c, prev.c - 5.2, prev.c - 0.1, prev.v * 1.02)];
  const flatHit = reviewPatterns(flatVolHammer).find((m) => m.name === "锤子线");
  assert.ok(flatHit && flatHit.score > 0 && flatHit.score < 85, `Expected watch-tier hammer, got ${flatHit?.score}`);
  assert.equal(flatHit?.deduction, "量能偏平");

  // 强形态 + 强放量锤子线 -> >= 85 分，无扣分点
  const strongHammer = [...down, bar(42, prev.c - 0.4, prev.c - 0.05, prev.c - 6.0, prev.c - 0.1, prev.v * 2.0)];
  const strongHit = reviewPatterns(strongHammer).find((m) => m.name === "锤子线");
  assert.ok(strongHit && strongHit.score >= 85, `Expected strong hammer, got ${strongHit?.score}`);
  assert.equal(strongHit?.deduction ?? "", "");
});

test("高低位极值分位与均线斜率校验：拦截TSLA式跳空假上吊线与UNH式走平反弹，放行低开2%长上影流星线", () => {
  // 1) 模拟 TSLA 12-07：前期上涨后当天大幅向下跳空砸到近20日低位（分位<70%）收长下影 -> 不得报上吊线
  const up = makeUptrend(32, 100, 1.4, 10, 1000);
  const lastUp = up[up.length - 1];
  const tslaLike = [...up, bar(42, lastUp.c - 15, lastUp.c - 14.7, lastUp.c - 20.5, lastUp.c - 15.8, 2200)];
  assert.equal(readThree(tslaLike).hits.find((h) => h.name.includes("上吊线")), undefined);

  // 2) 模拟低开 2% + 超级长上影流星线：前期上涨，当日低开约2%但上影冲回高位（分位>=70%）-> 必须放行
  const lowOpenShootingStar = [
    ...up,
    bar(42, lastUp.c * 0.98, lastUp.h + 4.0, lastUp.c * 0.976, lastUp.c * 0.978, 1800),
  ];
  assert.ok(
    readThree(lowOpenShootingStar).hits.find((h) => h.name === "流星线"),
    "低开2%但拉出超长上影冲回高位的流星线应放行",
  );

  // 3) 模拟走平 MA20（斜率 < 0.5%）+ 大跌后次高点反弹 -> detectTrendAt 不得判为明确上涨趋势
  const flatBounce: YahooCandle[] = [];
  for (let i = 0; i < 20; i += 1) {
    const p = 150 - i * 1.2;
    flatBounce.push(bar(10 + i, p + 0.5, p + 1.0, p - 1.0, p, 1000));
  }
  for (let i = 0; i < 10; i += 1) {
    const p = 126 + i * 1.0;
    flatBounce.push(bar(30 + i, p - 0.5, p + 1.0, p - 1.0, p, 1000));
  }
  assert.notEqual(detectTrendAt(flatBounce, flatBounce.length - 1), "上涨");
});
