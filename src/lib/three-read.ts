import type { YahooCandle } from "@/lib/yahoo";

export type BreakHow = "strict" | "touch" | "color" | "close-below" | "close-above" | "close-below-eq" | "close-above-eq" | "invert";

export type TrendDirection = "上涨" | "下跌" | "横盘" | "背景不足";

export type VolumeGrade = "明显放大" | "持平" | "略缩量" | "明显缩量" | "无量能";

export const PATTERN_CONFIG = {
  trend: {
    lookbackDays: 15,
    maPeriod: 20,
    maSlopeShift: 5,
    atrPeriod: 14,
    minMovePct: 0.08,
    weeklyMinMovePct: 0.12,
    minMaSlopePct: 0.005,
    weeklyMinMaSlopePct: 0.01,
    minMoveAtrMult: 3,
  },
  postTrendConsolidation: {
    minDays: 3,
    maxDays: 10,
    maxRangePct: 0.06,
    weeklyMaxRangePct: 0.1,
    maxRangeAtrMult: 2.5,
  },
  extremeZone: {
    lookbackDays: 20,
    topMinQuantile: 0.7,
    bottomMaxQuantile: 0.3,
    postConsTopMinQuantile: 0.6,
    postConsBottomMaxQuantile: 0.4,
  },
  volume: {
    recentDays: 5,
    expandedRatio: 1.2,
    flatRatio: 1.0,
    contractedRatio: 0.8,
  },
  singleCandle: {
    minShadowToBody: 2.0,
    minRangeAtrMult: 0.8,
    minPrimaryShadowShare: 0.6,
    maxOppositeShadowShare: 0.2,
  },
  invertedHammer: {
    priorVolumeDays: 3,
    minVolumeRatio: 1.2,
    volumeWeight: 0.75,
    formWeight: 0.25,
    confirmWindowDays: 5,
    postConfirmFailDays: 5,
  },
  islandReversal: {
    minIslandDays: 1,
    maxIslandDays: 30,
    volumeLookbackDays: 3,
    minVolumeRatio: 1.0,
    minGapAtrRatio: 0.2,
    intradayFillPenalty: 10,
  },
  resonance: {
    perExtraMultiplier: 0,
    maxBonusPoints: 0,
  },
} as const;

export const INVERTED_HAMMER_CONFIG = PATTERN_CONFIG.invertedHammer;

export const ISLAND_REVERSAL_CONFIG = {
  trendLookbackDays: PATTERN_CONFIG.trend.lookbackDays,
  maPeriod: PATTERN_CONFIG.trend.maPeriod,
  maSlopeShift: PATTERN_CONFIG.trend.maSlopeShift,
  atrPeriod: PATTERN_CONFIG.trend.atrPeriod,
  minTrendMovePct: PATTERN_CONFIG.trend.minMovePct,
  weeklyMinTrendMovePct: PATTERN_CONFIG.trend.weeklyMinMovePct,
  minMaSlopePct: PATTERN_CONFIG.trend.minMaSlopePct,
  weeklyMinMaSlopePct: PATTERN_CONFIG.trend.weeklyMinMaSlopePct,
  minTrendAtrMult: PATTERN_CONFIG.trend.minMoveAtrMult,
  minIslandDays: PATTERN_CONFIG.islandReversal.minIslandDays,
  maxIslandDays: PATTERN_CONFIG.islandReversal.maxIslandDays,
  volumeLookbackDays: PATTERN_CONFIG.islandReversal.volumeLookbackDays,
  minVolumeRatio: PATTERN_CONFIG.islandReversal.minVolumeRatio,
  minGapAtrRatio: PATTERN_CONFIG.islandReversal.minGapAtrRatio,
  intradayFillPenalty: PATTERN_CONFIG.islandReversal.intradayFillPenalty,
} as const;

export function gradeOf(score: number) {
  return score > 90 ? "强烈" : score >= 75 ? "标准" : score >= 60 ? "及格" : score >= 55 ? "可观察" : "无效";
}

export type ReadHit = {
  name: string;
  kind: "止跌" | "见顶";
  rank: number;
  note: string;
  warn?: string;
  form: number;
  volume: number;
  score: number;
  pass: boolean;
  grade: string;
  explain: string;
  breakAbove: number | null;
  breakBelow: number | null;
  breakHow?: BreakHow;
  placeNote?: string;
  gapFillLevel?: number | null;
  islandSpan?: number;
  resonance?: boolean;
  resonanceNames?: string[];
  conflict?: boolean;
  deduction?: string;
};

function body(bar: YahooCandle) {
  return Math.abs(bar.c - bar.o);
}

function upper(bar: YahooCandle) {
  return bar.h - Math.max(bar.o, bar.c);
}

function lower(bar: YahooCandle) {
  return Math.min(bar.o, bar.c) - bar.l;
}

function bull(bar: YahooCandle) {
  return bar.c > bar.o;
}

function bear(bar: YahooCandle) {
  return bar.c < bar.o;
}

function avg(values: number[]) {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function smaClose(bars: YahooCandle[], endIndex: number, period: number) {
  if (endIndex < period - 1 || endIndex >= bars.length) return null;
  let sum = 0;
  for (let i = endIndex - period + 1; i <= endIndex; i += 1) {
    sum += bars[i].c;
  }
  return sum / period;
}

export function atrAt(bars: YahooCandle[], endIndex: number, period: number) {
  if (endIndex < period || endIndex >= bars.length) return null;
  let sum = 0;
  for (let i = endIndex - period + 1; i <= endIndex; i += 1) {
    const cur = bars[i];
    const prevClose = bars[i - 1].c;
    const tr = Math.max(cur.h - cur.l, Math.abs(cur.h - prevClose), Math.abs(cur.l - prevClose));
    sum += tr;
  }
  return sum / period;
}

export function medianRangeAt(bars: YahooCandle[], endIndex: number, period: number) {
  if (endIndex < period - 1 || endIndex >= bars.length) return null;
  const ranges: number[] = [];
  for (let i = endIndex - period + 1; i <= endIndex; i += 1) {
    ranges.push(bars[i].h - bars[i].l);
  }
  ranges.sort((a, b) => a - b);
  const mid = Math.floor(ranges.length / 2);
  return ranges.length % 2 === 1 ? ranges[mid] : (ranges[mid - 1] + ranges[mid]) / 2;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function isWeeklySeries(bars: YahooCandle[]): boolean {
  if (bars.length < 4) return false;
  const deltas: number[] = [];
  const start = Math.max(1, bars.length - 10);
  for (let i = start; i < bars.length; i += 1) {
    const dt = bars[i].t - bars[i - 1].t;
    if (dt > 0) deltas.push(dt);
  }
  if (deltas.length === 0) return false;
  deltas.sort((a, b) => a - b);
  return deltas[Math.floor(deltas.length / 2)] >= 5 * DAY_MS;
}

/**
 * 原版 GitHub 趋势判断（看截至 endIdx 的连续 3 根 K 线高低点方向）：
 * - 上涨：高点与低点逐根抬升，或第 3 根的高点和低点同时高于第 1 根
 * - 下跌：高点与低点逐根降低，或第 3 根的高点和低点同时低于第 1 根
 * - 其余：横盘
 */
export function threeBarTrendAt(bars: YahooCandle[], endIdx: number): TrendDirection {
  if (endIdx < 2 || endIdx >= bars.length) return "背景不足";
  const a = bars[endIdx - 2];
  const b = bars[endIdx - 1];
  const c = bars[endIdx];
  const risingAll = b.h > a.h && c.h > b.h && b.l > a.l && c.l > b.l;
  const fallingAll = b.h < a.h && c.h < b.h && b.l < a.l && c.l < b.l;
  const upSkipMiddle = c.l > a.l && c.h > a.h;
  const downSkipMiddle = c.l < a.l && c.h < a.h;
  if (risingAll || upSkipMiddle) return "上涨";
  if (fallingAll || downSkipMiddle) return "下跌";
  return "横盘";
}

/**
 * 单 K 线原版近 3 根高低点方向（优先取信号日前 3 根 [c-3, c-2, c-1]，避免倒锤子长上影/流星线微低开反向破坏自身前期趋势）：
 */
export function singleCandleTrendOf(bars: YahooCandle[], cIdx: number): TrendDirection {
  if (cIdx < 2 || cIdx >= bars.length) return "背景不足";
  const end = cIdx >= 3 ? cIdx - 1 : cIdx;
  return threeBarTrendAt(bars, end);
}

/**
 * 近 N 根（默认 20 根，含信号当日）极值高低位分位：
 * - 见顶形态传形态最高点 patternHigh，要求分位 >= topMinQuantile (0.70)
 * - 见底形态传形态最低点 patternLow，要求分位 <= bottomMaxQuantile (0.30)
 */
export function extremeQuantileAt(
  bars: YahooCandle[],
  endIdx: number,
  value: number,
  lookback: number = PATTERN_CONFIG.extremeZone.lookbackDays,
): number | null {
  if (endIdx < 4 || endIdx >= bars.length) return null;
  const start = Math.max(0, endIdx - lookback + 1);
  let high = -Infinity;
  let low = Infinity;
  for (let i = start; i <= endIdx; i += 1) {
    if (bars[i].h > high) high = bars[i].h;
    if (bars[i].l < low) low = bars[i].l;
  }
  const span = high - low;
  if (!(span > 0)) return null;
  return (value - low) / span;
}

export function isAtTopExtreme(
  bars: YahooCandle[],
  endIdx: number,
  patternHigh: number,
  minQuantile: number = PATTERN_CONFIG.extremeZone.topMinQuantile,
): boolean {
  const q = extremeQuantileAt(bars, endIdx, patternHigh);
  return q != null && q >= minQuantile;
}

export function isAtBottomExtreme(
  bars: YahooCandle[],
  endIdx: number,
  patternLow: number,
  maxQuantile: number = PATTERN_CONFIG.extremeZone.bottomMaxQuantile,
): boolean {
  const q = extremeQuantileAt(bars, endIdx, patternLow);
  return q != null && q <= maxQuantile;
}

/**
 * 全局统一趋势判断（供多 K 线与岛形反转使用，以形态起始日前一根 endIdx 为截止点，默认回看近 15 根）：
 * - 上涨趋势：close[t] > MA20[t]、MA20 具真实向上斜率（日K >= 0.5% / 周K >= 1.0%）、窗口净方向向上（close[t] > close[winStart]），
 *   且回看窗口内最大涨幅 >= 8%（周K >= 12%）或 >= 3 × ATR14
 * - 下跌趋势：完全对称
 */
export function detectTrendAt(
  bars: YahooCandle[],
  endIdx: number,
  config = PATTERN_CONFIG.trend,
): TrendDirection {
  const minIdx = Math.max(config.maPeriod + config.maSlopeShift - 1, config.atrPeriod);
  if (endIdx < minIdx || endIdx >= bars.length) return "背景不足";

  const maNow = smaClose(bars, endIdx, config.maPeriod);
  const maPrev = smaClose(bars, endIdx - config.maSlopeShift, config.maPeriod);
  const atr14 = atrAt(bars, endIdx, config.atrPeriod);
  if (maNow == null || maPrev == null || atr14 == null || !(maPrev > 0)) return "背景不足";

  const weekly = isWeeklySeries(bars);
  const minMovePct = weekly ? config.weeklyMinMovePct : config.minMovePct;
  const minMaSlopePct = weekly ? config.weeklyMinMaSlopePct : config.minMaSlopePct;
  const maSlopePct = (maNow - maPrev) / maPrev;

  const endBar = bars[endIdx];
  const winStart = Math.max(0, endIdx - config.lookbackDays + 1);
  const startBar = bars[winStart];

  if (endBar.c > maNow && maSlopePct >= minMaSlopePct && endBar.c > startBar.c) {
    let minLow = Infinity;
    let maxRiseAbs = 0;
    let maxRisePct = 0;
    for (let k = winStart; k <= endIdx; k += 1) {
      if (bars[k].l < minLow) minLow = bars[k].l;
      const abs = bars[k].h - minLow;
      if (abs > maxRiseAbs) maxRiseAbs = abs;
      if (minLow > 0) {
        const pct = abs / minLow;
        if (pct > maxRisePct) maxRisePct = pct;
      }
    }
    if (maxRisePct >= minMovePct || (atr14 > 0 && maxRiseAbs >= config.minMoveAtrMult * atr14)) {
      return "上涨";
    }
  }

  if (endBar.c < maNow && -maSlopePct >= minMaSlopePct && endBar.c < startBar.c) {
    let maxHigh = -Infinity;
    let maxDropAbs = 0;
    let maxDropPct = 0;
    for (let k = winStart; k <= endIdx; k += 1) {
      if (bars[k].h > maxHigh) maxHigh = bars[k].h;
      const abs = maxHigh - bars[k].l;
      if (abs > maxDropAbs) maxDropAbs = abs;
      if (maxHigh > 0) {
        const pct = abs / maxHigh;
        if (pct > maxDropPct) maxDropPct = pct;
      }
    }
    if (maxDropPct >= minMovePct || (atr14 > 0 && maxDropAbs >= config.minMoveAtrMult * atr14)) {
      return "下跌";
    }
  }

  return "横盘";
}

/**
 * 趋势后横盘整理（专供看涨/看跌抱线使用）：
 * 在形态起始前先满足明确上涨/下跌趋势，随后连续 3~10 根处于窄幅震荡区间
 * （同时受区间百分比上限与 2.5 × ATR14 约束，且整理末段未反向跌破/站上 MA20）；普通无前期趋势的横盘判无效。
 */
export function detectPostTrendConsolidation(
  bars: YahooCandle[],
  patternStartIdx: number,
  expectedTrend: "上涨" | "下跌",
  consConfig = PATTERN_CONFIG.postTrendConsolidation,
  trendConfig = PATTERN_CONFIG.trend,
): { ok: boolean; days: number } {
  const weekly = isWeeklySeries(bars);
  const maxRangePct = weekly ? consConfig.weeklyMaxRangePct : consConfig.maxRangePct;
  const candidates = [patternStartIdx - 1, patternStartIdx];
  for (const consEndIdx of candidates) {
    if (consEndIdx < consConfig.minDays) continue;
    const atr14 = atrAt(bars, consEndIdx, trendConfig.atrPeriod);
    const endMa20 = smaClose(bars, consEndIdx, trendConfig.maPeriod);
    if (endMa20 != null) {
      if (expectedTrend === "上涨" && bars[consEndIdx].c < endMa20) continue;
      if (expectedTrend === "下跌" && bars[consEndIdx].c > endMa20) continue;
    }
    for (let days = consConfig.minDays; days <= consConfig.maxDays; days += 1) {
      const consStartIdx = consEndIdx - days + 1;
      const trendEndIdx = consStartIdx - 1;
      if (trendEndIdx < 0) break;
      if (detectTrendAt(bars, trendEndIdx, trendConfig) !== expectedTrend) continue;

      let consHigh = -Infinity;
      let consLow = Infinity;
      for (let k = consStartIdx; k <= consEndIdx; k += 1) {
        if (bars[k].h > consHigh) consHigh = bars[k].h;
        if (bars[k].l < consLow) consLow = bars[k].l;
      }
      const rangeAbs = consHigh - consLow;
      const rangePct = consLow > 0 ? rangeAbs / consLow : Infinity;
      const isNarrow =
        rangePct <= maxRangePct &&
        (atr14 == null || atr14 <= 0 || rangeAbs <= consConfig.maxRangeAtrMult * atr14);
      if (isNarrow) return { ok: true, days };
    }
  }
  return { ok: false, days: 0 };
}

/**
 * 全局统一量能评估（用于流星线、上吊线、看涨/看跌抱线等依赖“近期均量”的形态）：
 * - 近期均量：信号日前 N 个交易日（默认 5 日，可配置 3 或 5 日，不含当日）的平均成交量
 * - 明显放大：>= 1.2x
 * - 持平：>= 1.0x（可配置）
 * - 明显缩量：< 0.8x
 */
export function assessRecentVolume(
  bars: YahooCandle[],
  signalIdx: number,
  config = PATTERN_CONFIG.volume,
): {
  baseline: number;
  ratio: number;
  label: VolumeGrade;
  expanded: boolean;
  atLeastFlat: boolean;
  contracted: boolean;
  score: number;
} {
  if (signalIdx < config.recentDays || signalIdx >= bars.length) {
    return {
      baseline: 0,
      ratio: 0,
      label: "无量能",
      expanded: false,
      atLeastFlat: false,
      contracted: false,
      score: 0,
    };
  }
  const prior = bars.slice(signalIdx - config.recentDays, signalIdx);
  const baseline = avg(prior.map((bar) => bar.v));
  const current = bars[signalIdx].v;
  if (!(baseline > 0) || !(current > 0)) {
    return {
      baseline,
      ratio: 0,
      label: "无量能",
      expanded: false,
      atLeastFlat: false,
      contracted: false,
      score: 0,
    };
  }
  const ratio = current / baseline;
  const expanded = ratio >= config.expandedRatio;
  const atLeastFlat = ratio >= config.flatRatio;
  const contracted = ratio < config.contractedRatio;
  const label: VolumeGrade = expanded
    ? "明显放大"
    : atLeastFlat
      ? "持平"
      : contracted
        ? "明显缩量"
        : "略缩量";
  const score =
    ratio >= 2.5
      ? 96
      : ratio >= 1.8
        ? 85
        : ratio >= 1.5
          ? 74
          : expanded
            ? 64
            : atLeastFlat
              ? 50
              : contracted
                ? 10
                : 32;
  return { baseline, ratio, label, expanded, atLeastFlat, contracted, score };
}

function candleParts(bar: YahooCandle) {
  const range = bar.h - bar.l;
  const real = Math.abs(bar.o - bar.c);
  const upperWick = bar.h - Math.max(bar.o, bar.c);
  const lowerWick = Math.min(bar.o, bar.c) - bar.l;
  return { range, real, upperWick, lowerWick };
}

function starShape(bar: YahooCandle) {
  const part = candleParts(bar);
  if (!(part.range > 0)) return null;
  if (part.real / part.range > 0.2) return null;
  if (part.upperWick < part.real && part.lowerWick < part.real) return null;
  return part;
}

function bodyGap(trend: YahooCandle, star: YahooCandle) {
  const starTop = Math.max(star.o, star.c);
  const starBot = Math.min(star.o, star.c);
  const trendTop = Math.max(trend.o, trend.c);
  const trendBot = Math.min(trend.o, trend.c);
  return bear(trend) ? trendBot - starTop : starBot - trendTop;
}

function admittedStar(star: YahooCandle, trend: YahooCandle) {
  const part = starShape(star);
  const trendBody = body(trend);
  if (!part || !(trendBody > 0) || part.real > trendBody / 2) return null;
  const gap = bodyGap(trend, star);
  const strict = part.real / part.range <= 0.1 && part.real <= trendBody / 3 && gap >= trendBody * 0.1;
  const top = Math.max(star.o, star.c);
  const bot = Math.min(star.o, star.c);
  const balanced = Math.abs(part.upperWick - part.lowerWick) <= part.range * 0.2;
  const doji =
    part.real / part.range <= 0.03 &&
    part.upperWick >= part.range * 0.4 &&
    part.lowerWick >= part.range * 0.4 &&
    balanced;
  const hammer =
    bot >= star.l + part.range * (2 / 3) && part.lowerWick >= part.real * 2 && part.upperWick <= part.real * 0.5;
  const shooting =
    top <= star.l + part.range / 3 && part.upperWick >= part.real * 2 && part.lowerWick <= part.real * 0.5;
  const propeller =
    part.real / part.range <= 0.15 &&
    part.upperWick >= part.real * 2 &&
    part.lowerWick >= part.real * 2 &&
    Math.abs(part.upperWick - part.lowerWick) <= part.range * 0.3;
  const kind = doji ? "十字星" : hammer ? "锤子型" : shooting ? "射击之星型" : propeller ? "螺旋桨" : "星线";
  return { strict, kind };
}

function invertedVolumeScore(ratio: number) {
  if (ratio >= 2.5) return 96;
  if (ratio >= 2.0) return 86;
  if (ratio >= 1.6) return 75;
  if (ratio >= 1.35) return 65;
  return 55;
}

function hammerAdjacentVolumeScore(ratio: number) {
  if (ratio >= 2.5) return 96;
  if (ratio >= 1.8) return 85;
  if (ratio >= 1.5) return 74;
  if (ratio >= 1.2) return 64;
  return 50;
}

function islandVolumeScore(ratio: number) {
  if (ratio >= 2.5) return 96;
  if (ratio >= 1.8) return 85;
  if (ratio >= 1.5) return 74;
  if (ratio >= 1.2) return 64;
  return 50;
}

export function detectIslandReversal(
  bars: YahooCandle[],
  config = ISLAND_REVERSAL_CONFIG,
): ReadHit[] {
  const bIdx = bars.length - 1;
  const minPrevIdx = Math.max(config.maPeriod + config.maSlopeShift - 1, config.atrPeriod);
  if (bIdx < minPrevIdx + 2 || bIdx < config.volumeLookbackDays) return [];

  const b = bars[bIdx];
  const bPrev = bars[bIdx - 1];
  const bVolBase = avg(bars.slice(bIdx - config.volumeLookbackDays, bIdx).map((bar) => bar.v));
  if (!(bVolBase > 0) || !(b.v > 0)) return [];
  const bVolRatio = b.v / bVolBase;
  if (bVolRatio < config.minVolumeRatio) return [];

  const bAtr14 = atrAt(bars, bIdx - 1, config.atrPeriod);
  const minGapB = bAtr14 != null && bAtr14 > 0 ? bAtr14 * config.minGapAtrRatio : 0;
  const isTopGapB = b.h < bPrev.l && bPrev.l - b.h >= minGapB;
  const isBottomGapB = b.l > bPrev.h && b.l - bPrev.h >= minGapB;
  if (!isTopGapB && !isBottomGapB) return [];

  const trendConfig = {
    lookbackDays: config.trendLookbackDays,
    maPeriod: config.maPeriod,
    maSlopeShift: config.maSlopeShift,
    atrPeriod: config.atrPeriod,
    minMovePct: config.minTrendMovePct,
    weeklyMinMovePct: config.weeklyMinTrendMovePct,
    minMaSlopePct: config.minMaSlopePct,
    weeklyMinMaSlopePct: config.weeklyMinMaSlopePct,
    minMoveAtrMult: config.minTrendAtrMult,
  };
  const volScore = islandVolumeScore(bVolRatio);
  const volPctText = `B日量能为前${config.volumeLookbackDays}日均量${Math.round(bVolRatio * 100)}%`;
  const results: ReadHit[] = [];

  if (isTopGapB) {
    let best: { tier: number; form: number; islandDays: number; tierNote: string } | null = null;
    for (let islandDays = config.minIslandDays; islandDays <= config.maxIslandDays; islandDays += 1) {
      const aIdx = bIdx - islandDays;
      const aPrevIdx = aIdx - 1;
      if (aPrevIdx < minPrevIdx) break;
      const a = bars[aIdx];
      const aPrev = bars[aPrevIdx];
      const aAtr14 = atrAt(bars, aPrevIdx, config.atrPeriod);
      const minGapA = aAtr14 != null && aAtr14 > 0 ? aAtr14 * config.minGapAtrRatio : 0;
      if (!(a.l > aPrev.h && a.l - aPrev.h >= minGapA)) continue;

      let gapAIntact = true;
      for (let k = aIdx; k < bIdx; k += 1) {
        if (bars[k].l <= aPrev.h) {
          gapAIntact = false;
          break;
        }
      }
      if (!gapAIntact) continue;

      if (detectTrendAt(bars, aPrevIdx, trendConfig) !== "上涨") continue;

      const case1 = b.o < aPrev.h && b.h < aPrev.h;
      const partialOverlap = b.o < a.l && b.h < a.l;
      if (!case1 && !partialOverlap) continue;

      const strongClose = !case1 && b.c < aPrev.l;
      const tier = case1 ? 3 : strongClose ? 2 : 1;
      const form = case1 ? 92 : strongClose ? 84 : 64;
      const tierNote = case1
        ? "B缺口完全包裹A缺口（最强烈）"
        : strongClose
          ? "B开在A缺口中但强收盘跌破A前日低点（非常有效）"
          : "B开在A缺口中仅部分包裹A缺口（弱有效）";
      if (!best || tier > best.tier) {
        best = { tier, form, islandDays, tierNote };
      }
    }
    if (best) {
      const score = Math.round(best.form * 0.65 + volScore * 0.35);
      const formLoss = (100 - best.form) * 0.65;
      const volLoss = (100 - volScore) * 0.35;
      const deduction =
        score >= 85
          ? ""
          : best.tier === 1
            ? "仅部分包裹缺口"
            : volLoss >= formLoss
              ? bVolRatio < 1.2
                ? "B日量能偏平"
                : "B日放量不足"
              : "开在A缺口中";
      results.push({
        name: "顶部岛形反转",
        kind: "见顶",
        rank: 1,
        note: `岛屿持续${best.islandDays}日；${best.tierNote}。${volPctText}。`,
        form: best.form,
        volume: volScore,
        score,
        pass: score >= 60,
        grade: gradeOf(score),
        explain: `岛屿${best.islandDays}日，${best.tierNote}，${volPctText}。`,
        breakAbove: bPrev.l,
        breakBelow: null,
        breakHow: "close-above-eq",
        gapFillLevel: bPrev.l,
        islandSpan: best.islandDays,
        deduction,
      });
    }
  }

  if (isBottomGapB) {
    let best: { tier: number; form: number; islandDays: number; tierNote: string } | null = null;
    for (let islandDays = config.minIslandDays; islandDays <= config.maxIslandDays; islandDays += 1) {
      const aIdx = bIdx - islandDays;
      const aPrevIdx = aIdx - 1;
      if (aPrevIdx < minPrevIdx) break;
      const a = bars[aIdx];
      const aPrev = bars[aPrevIdx];
      const aAtr14 = atrAt(bars, aPrevIdx, config.atrPeriod);
      const minGapA = aAtr14 != null && aAtr14 > 0 ? aAtr14 * config.minGapAtrRatio : 0;
      if (!(a.h < aPrev.l && aPrev.l - a.h >= minGapA)) continue;

      let gapAIntact = true;
      for (let k = aIdx; k < bIdx; k += 1) {
        if (bars[k].h >= aPrev.l) {
          gapAIntact = false;
          break;
        }
      }
      if (!gapAIntact) continue;

      if (detectTrendAt(bars, aPrevIdx, trendConfig) !== "下跌") continue;

      const case1 = b.o > aPrev.l && b.l > aPrev.l;
      const partialOverlap = b.o > a.h && b.l > a.h;
      if (!case1 && !partialOverlap) continue;

      const strongClose = !case1 && b.c > aPrev.h;
      const tier = case1 ? 3 : strongClose ? 2 : 1;
      const form = case1 ? 92 : strongClose ? 84 : 64;
      const tierNote = case1
        ? "B缺口完全包裹A缺口（最强烈）"
        : strongClose
          ? "B开在A缺口中但强收盘站上A前日高点（非常有效）"
          : "B开在A缺口中仅部分包裹A缺口（弱有效）";
      if (!best || tier > best.tier) {
        best = { tier, form, islandDays, tierNote };
      }
    }
    if (best) {
      const score = Math.round(best.form * 0.65 + volScore * 0.35);
      const formLoss = (100 - best.form) * 0.65;
      const volLoss = (100 - volScore) * 0.35;
      const deduction =
        score >= 85
          ? ""
          : best.tier === 1
            ? "仅部分包裹缺口"
            : volLoss >= formLoss
              ? bVolRatio < 1.2
                ? "B日量能偏平"
                : "B日放量不足"
              : "开在A缺口中";
      results.push({
        name: "底部岛形反转",
        kind: "止跌",
        rank: 1,
        note: `岛屿持续${best.islandDays}日；${best.tierNote}。${volPctText}。`,
        form: best.form,
        volume: volScore,
        score,
        pass: score >= 60,
        grade: gradeOf(score),
        explain: `岛屿${best.islandDays}日，${best.tierNote}，${volPctText}。`,
        breakAbove: null,
        breakBelow: bPrev.h,
        breakHow: "close-below-eq",
        gapFillLevel: bPrev.h,
        islandSpan: best.islandDays,
        deduction,
      });
    }
  }

  return results;
}

/**
 * 同方向形态优先级（按第 124 期课程有效性排序，数值越小优先级越高）：
 * - 止跌/见底：岛形反转 > 锤子线 > 看涨抱线 > 启明星 > 倒锤子线 > 看涨孕线
 * - 见顶/滞涨：岛形反转 > 流星线 > 上吊线 > 看跌抱线 > 黄昏之星 > 看跌孕线
 */
export function structurePriorityOf(name: string) {
  if (name.includes("岛形")) return 1;
  if (name === "锤子线" || name.includes("流星线")) return 2;
  if (name.includes("看涨抱线") || name.includes("上吊线")) return 3;
  if (name.includes("启明星") || name.includes("看跌抱线")) return 4;
  if (name.includes("倒锤子") || name.includes("黄昏")) return 5;
  if (name.includes("孕线")) return 6;
  return 7;
}

function aggregateResonance(hits: ReadHit[]): ReadHit[] {
  const validBull = hits.filter((h) => h.kind === "止跌" && !h.placeNote && h.pass);
  const validBear = hits.filter((h) => h.kind === "见顶" && !h.placeNote && h.pass);
  const otherHits = hits.filter((h) => Boolean(h.placeNote) || !h.pass);
  const hasConflict = validBull.length > 0 && validBear.length > 0;

  const pickByPriority = (group: ReadHit[]): ReadHit[] => {
    if (group.length === 0) return [];
    const sorted = [...group].sort(
      (a, b) => structurePriorityOf(a.name) - structurePriorityOf(b.name) || b.score - a.score,
    );
    const primary = { ...sorted[0], resonance: false, resonanceNames: [] as string[] };
    if (hasConflict) {
      primary.conflict = true;
      const conflictText = "同日出现多空相反信号（多空分歧）。";
      primary.explain = [primary.explain, conflictText].filter(Boolean).join("");
    }
    return [primary];
  };

  const merged = [...pickByPriority(validBull), ...pickByPriority(validBear)];
  const activeKinds = new Set(merged.map((m) => m.kind));
  const keptOthers = otherHits.filter((h) => !activeKinds.has(h.kind));

  const finalHits = [...merged, ...keptOthers];
  finalHits.sort(
    (left, right) =>
      Number(Boolean(left.placeNote)) - Number(Boolean(right.placeNote)) ||
      structurePriorityOf(left.name) - structurePriorityOf(right.name) ||
      right.score - left.score,
  );
  return finalHits;
}

export function readThreeRaw(bars: YahooCandle[]): { trend: string; hits: ReadHit[] } {
  if (bars.length < 3) return { trend: "不足", hits: [] };
  const cIdx = bars.length - 1;
  const bIdx = cIdx - 1;
  const b = bars[bIdx];
  const c = bars[cIdx];

  const singleTrend = threeBarTrendAt(bars, cIdx);
  const priorSingleTrend = singleCandleTrendOf(bars, cIdx);
  const pairTrend = threeBarTrendAt(bars, bIdx);
  const ezCfg = PATTERN_CONFIG.extremeZone;
  const recentVol = assessRecentVolume(bars, cIdx);
  const recentVolText = `近${PATTERN_CONFIG.volume.recentDays}日量能${recentVol.label}（${Math.round(recentVol.ratio * 100)}%）`;
  const hits: ReadHit[] = [];

  // 1. 四种单 K 线形态（含防误报下限：振幅 >= 0.8*min(ATR14, 近14日中位日振幅)、主影线 >= 60% 振幅、反向影线 <= 20% 振幅）
  const scCfg = PATTERN_CONFIG.singleCandle;
  const range = c.h - c.l;
  const realBody = body(c);
  const lowerWick = lower(c);
  const upperWick = upper(c);
  const atr14 = atrAt(bars, cIdx, PATTERN_CONFIG.trend.atrPeriod);
  const medRange14 = medianRangeAt(bars, cIdx, PATTERN_CONFIG.trend.atrPeriod);
  const rangeBaseline =
    atr14 != null && medRange14 != null ? Math.min(atr14, medRange14) : (atr14 ?? medRange14);
  const singleRangeOk =
    rangeBaseline != null && rangeBaseline > 0 && range >= scCfg.minRangeAtrMult * rangeBaseline && realBody > 0;

  const lowerPrimaryShape =
    singleRangeOk &&
    lowerWick >= realBody * scCfg.minShadowToBody &&
    lowerWick >= range * scCfg.minPrimaryShadowShare &&
    upperWick <= range * scCfg.maxOppositeShadowShare;

  const upperPrimaryShape =
    singleRangeOk &&
    upperWick >= realBody * scCfg.minShadowToBody &&
    upperWick >= range * scCfg.minPrimaryShadowShare &&
    lowerWick <= range * scCfg.maxOppositeShadowShare;

  // 1a. 锤子线（GitHub 原版含当天近 3 根高低点下跌趋势；专属量能：只比较前一根 K 线 b.v）
  if (singleTrend === "下跌" && lowerPrimaryShape && b.v > 0 && c.v >= b.v) {
    const adjRatio = c.v / b.v;
    const volScore = hammerAdjacentVolumeScore(adjRatio);
    const isClassic = lowerWick >= range * 0.7 && upperWick <= range * 0.1;
    const form = isClassic ? 92 : 80;
    const score = Math.round(form * 0.65 + volScore * 0.35);
    const formLoss = (100 - form) * 0.65;
    const volLoss = (100 - volScore) * 0.35;
    const deduction =
      score >= 85
        ? ""
        : volLoss >= formLoss
          ? adjRatio < 1.2
            ? "量能偏平"
            : adjRatio < 1.5
              ? "放量不足"
              : "放量偏温和"
          : lowerWick < range * 0.7
            ? "下影偏短"
            : "上影略长";
    hits.push({
      name: "锤子线",
      kind: "止跌",
      rank: 1,
      note: `下影占振幅${Math.round((lowerWick / range) * 100)}%，成交量为前一日${Math.round(adjRatio * 100)}%。`,
      form,
      volume: volScore,
      score,
      pass: score >= 60,
      grade: gradeOf(score),
      explain: `成交量为前一根K线${Math.round(adjRatio * 100)}%。`,
      breakAbove: null,
      breakBelow: c.l,
      breakHow: "strict",
      deduction,
    });
  }

  // 1b. 上吊线（GitHub 原版含当天近 3 根高低点上涨趋势；全局近期均量）
  if (singleTrend === "上涨" && lowerPrimaryShape && recentVol.atLeastFlat) {
    const isStandard = recentVol.expanded;
    const isClassic = lowerWick >= range * 0.7 && upperWick <= range * 0.1;
    const form = isStandard ? (isClassic ? 88 : 80) : 66;
    const score = Math.round(form * 0.65 + recentVol.score * 0.35);
    const formLoss = (100 - form) * 0.65;
    const volLoss = (100 - recentVol.score) * 0.35;
    const deduction =
      score >= 85
        ? ""
        : !isStandard
          ? "量能仅持平"
          : volLoss >= formLoss
            ? recentVol.ratio < 1.5
              ? "放量不足"
              : "放量偏温和"
            : lowerWick < range * 0.7
              ? "下影偏短"
              : "上影略长";
    hits.push({
      name: isStandard ? "上吊线" : "疑似上吊线",
      kind: "见顶",
      rank: 2,
      note: `${isStandard ? "量能明显放大" : "量能仅持平，提高警惕"}。${recentVolText}。`,
      form,
      volume: recentVol.score,
      score,
      pass: score >= 60,
      grade: gradeOf(score),
      explain: isStandard ? `${recentVolText}。` : `量能仅持平，疑似上吊线，提高警惕。${recentVolText}。`,
      breakAbove: c.h,
      breakBelow: null,
      breakHow: "strict",
      deduction,
    });
  }

  // 1c. 倒锤子线（专属量能：前3日均量 >= 120% 才有效，权重75%；实体上下沿严格取倒锤子当日）
  const invCfg = PATTERN_CONFIG.invertedHammer;
  const invPriorBars = bars.slice(Math.max(0, cIdx - invCfg.priorVolumeDays), cIdx);
  const invBase = invPriorBars.length === invCfg.priorVolumeDays ? avg(invPriorBars.map((bar) => bar.v)) : 0;
  const invRatio = invBase > 0 && c.v > 0 ? c.v / invBase : 0;
  // 倒锤子线：含当天近3根下跌，或前3根下跌且当日未抬高低点（避免长上影本身超过前高破坏下跌判定）
  const invDownTrend = singleTrend === "下跌" || (priorSingleTrend === "下跌" && c.l <= b.l);
  if (invDownTrend && upperPrimaryShape && invRatio >= invCfg.minVolumeRatio) {
    const invForm = lowerWick <= range * 0.1 ? 85 : 75;
    const invVolScore = invertedVolumeScore(invRatio);
    const invScore = Math.round(invForm * invCfg.formWeight + invVolScore * invCfg.volumeWeight);
    const formLoss = (100 - invForm) * invCfg.formWeight;
    const volLoss = (100 - invVolScore) * invCfg.volumeWeight;
    const deduction =
      invScore >= 85
        ? ""
        : volLoss >= formLoss
          ? invRatio < 1.35
            ? "放量刚达标"
            : invRatio < 1.6
              ? "放量不足"
              : "放量未达2倍"
          : "下影略长";
    const pctText = `${Math.round(invRatio * 100)}%`;
    hits.push({
      name: "倒锤子线",
      kind: "止跌",
      rank: 4,
      note: `上影占振幅${Math.round((upperWick / range) * 100)}%，成交量为前3日均量${pctText}。`,
      form: invForm,
      volume: invVolScore,
      score: invScore,
      pass: invScore >= 60,
      grade: gradeOf(invScore),
      explain: `成交量为前3日均量${pctText}（量能权重75%）。`,
      breakAbove: Math.max(c.o, c.c),
      breakBelow: Math.min(c.o, c.c),
      breakHow: "invert",
      deduction,
    });
  }

  // 1d. 流星线：含当天近3根上涨，或前3根上涨且当日上影创出新高（避免低开2%+超长上影被误杀）
  const starUpTrend = singleTrend === "上涨" || (priorSingleTrend === "上涨" && c.h >= b.h);
  if (starUpTrend && upperPrimaryShape && recentVol.atLeastFlat) {
    const isStandard = recentVol.expanded;
    const isClassic = upperWick >= range * 0.7 && lowerWick <= range * 0.1;
    const form = isStandard ? (isClassic ? 92 : 82) : 66;
    const score = Math.round(form * 0.65 + recentVol.score * 0.35);
    const formLoss = (100 - form) * 0.65;
    const volLoss = (100 - recentVol.score) * 0.35;
    const deduction =
      score >= 85
        ? ""
        : !isStandard
          ? "量能仅持平"
          : volLoss >= formLoss
            ? recentVol.ratio < 1.5
              ? "放量不足"
              : "放量偏温和"
            : upperWick < range * 0.7
              ? "上影偏短"
              : "下影略长";
    hits.push({
      name: isStandard ? "流星线" : "疑似流星线",
      kind: "见顶",
      rank: 1,
      note: `${isStandard ? "量能明显放大" : "量能仅持平，提高警惕"}。${recentVolText}。`,
      form,
      volume: recentVol.score,
      score,
      pass: score >= 60,
      grade: gradeOf(score),
      explain: isStandard ? `${recentVolText}。` : `量能仅持平，疑似流星线，提高警惕。${recentVolText}。`,
      breakAbove: c.h,
      breakBelow: null,
      breakHow: "color",
      deduction,
    });
  }

  // 2. 两根 K 线形态：看涨抱线（标准+变形）、看跌抱线、看涨孕线、看跌孕线
  const bullEngulfStrict = recentVol.atLeastFlat && bear(b) && bull(c) && c.o < b.l && c.c > b.h;
  const bullEngulfVariant = !bullEngulfStrict && recentVol.atLeastFlat && bear(b) && bull(c) && c.o <= b.c && c.c > b.h;
  if (bullEngulfStrict || bullEngulfVariant) {
    const inDown = pairTrend === "下跌";
    const postDownCons = !inDown ? detectPostTrendConsolidation(bars, bIdx, "下跌") : { ok: false, days: 0 };
    const pairLow = Math.min(b.l, c.l);
    const extremeOk = inDown
      ? isAtBottomExtreme(bars, cIdx, pairLow, ezCfg.bottomMaxQuantile)
      : postDownCons.ok && isAtBottomExtreme(bars, cIdx, pairLow, ezCfg.postConsBottomMaxQuantile);
    const ctxOk = (inDown || postDownCons.ok) && extremeOk;
    const ctxText = !inDown && !postDownCons.ok
      ? "不在明确下行趋势或下行后横盘整理中"
      : !extremeOk
        ? "未处于近20根相对低位"
        : inDown
          ? "明确下行趋势中"
          : `下行后${postDownCons.days}日窄幅横盘整理中`;
    const placeNote = ctxOk ? "" : ctxText;
    const form = bullEngulfStrict ? 88 : 78;
    const score = Math.round(form * 0.65 + recentVol.score * 0.35);
    const formLoss = (100 - form) * 0.65;
    const volLoss = (100 - recentVol.score) * 0.35;
    const deduction =
      score >= 85
        ? ""
        : bullEngulfVariant && formLoss >= volLoss
          ? "变形未包下影"
          : recentVol.ratio < 1.2
            ? "量能偏平"
            : recentVol.ratio < 1.5
              ? "放量不足"
              : "放量偏温和";
    const variantExplain = bullEngulfVariant ? "变形看涨抱线（实体包住前阴实体及上影线）。" : "";
    hits.push({
      name: "看涨抱线",
      kind: "止跌",
      rank: 2,
      note: placeNote || `${bullEngulfStrict ? "阳线实体包住前阴整根" : "阳线实体包住前阴实体及上影线（变形）"}（${ctxText}）。${recentVolText}。`,
      form,
      volume: recentVol.score,
      score,
      pass: score >= 60,
      grade: gradeOf(score),
      explain: `${variantExplain}${recentVolText}。`,
      breakAbove: null,
      breakBelow: c.l,
      breakHow: "strict",
      placeNote,
      deduction,
    });
  }

  const bearEngulf = recentVol.atLeastFlat && bear(c) && c.o > b.h && c.c < b.l;
  if (bearEngulf) {
    const inUp = pairTrend === "上涨";
    const postUpCons = !inUp ? detectPostTrendConsolidation(bars, bIdx, "上涨") : { ok: false, days: 0 };
    const pairHigh = Math.max(b.h, c.h);
    const extremeOk = inUp
      ? isAtTopExtreme(bars, cIdx, pairHigh, ezCfg.topMinQuantile)
      : postUpCons.ok && isAtTopExtreme(bars, cIdx, pairHigh, ezCfg.postConsTopMinQuantile);
    const ctxOk = (inUp || postUpCons.ok) && extremeOk;
    const ctxText = !inUp && !postUpCons.ok
      ? "不在明确上行趋势或上行后横盘整理中"
      : !extremeOk
        ? "未处于近20根相对高位"
        : inUp
          ? "明确上行趋势中"
          : `上行后${postUpCons.days}日窄幅横盘整理中`;
    const placeNote = ctxOk ? "" : ctxText;
    const form = 88;
    const score = Math.round(form * 0.65 + recentVol.score * 0.35);
    const deduction =
      score >= 85
        ? ""
        : recentVol.ratio < 1.2
          ? "量能偏平"
          : recentVol.ratio < 1.5
            ? "放量不足"
            : "放量偏温和";
    hits.push({
      name: "看跌抱线",
      kind: "见顶",
      rank: 3,
      note: placeNote || `阴线实体完整包住前日整根（${ctxText}）。${recentVolText}。`,
      form,
      volume: recentVol.score,
      score,
      pass: score >= 60,
      grade: gradeOf(score),
      explain: `${recentVolText}。`,
      breakAbove: c.h,
      breakBelow: null,
      breakHow: "strict",
      placeNote,
      deduction,
    });
  }

  // 孕线（专属规则：无成交量要求，只适用于明确趋势，横盘无效）
  const bullHarami = bear(b) && bull(c) && c.o > b.c && c.c < b.o;
  if (bullHarami) {
    const atLow = isAtBottomExtreme(bars, cIdx, Math.min(b.l, c.l), ezCfg.bottomMaxQuantile);
    const placeNote =
      pairTrend !== "下跌"
        ? "前期不满足明确下行趋势"
        : !atLow
          ? "未处于近20根相对低位"
          : "";
    const isSmall = body(b) > 0 && body(c) / body(b) <= 0.25;
    const form = isSmall ? 74 : 66;
    const volScore = 60;
    const score = Math.round(form * 0.65 + volScore * 0.35);
    const deduction = isSmall ? "孕线级别偏弱" : "子K实体偏大";
    hits.push({
      name: "看涨孕线",
      kind: "止跌",
      rank: 5,
      note: placeNote || "前阴实体完整包裹当日阳线实体。",
      form,
      volume: volScore,
      score,
      pass: score >= 60,
      grade: gradeOf(score),
      explain: isSmall ? "小实体看涨孕线（无量能要求）。" : "看涨孕线（无量能要求）。",
      breakAbove: null,
      breakBelow: b.l,
      breakHow: "touch",
      placeNote,
      deduction,
    });
  }

  const bearHarami = bull(b) && bear(c) && c.o < b.c && c.c > b.o;
  if (bearHarami) {
    const atHigh = isAtTopExtreme(bars, cIdx, Math.max(b.h, c.h), ezCfg.topMinQuantile);
    const placeNote =
      pairTrend !== "上涨"
        ? "前期不满足明确上行趋势"
        : !atHigh
          ? "未处于近20根相对高位"
          : "";
    const isSmall = body(b) > 0 && body(c) / body(b) <= 0.25;
    const form = isSmall ? 74 : 66;
    const volScore = 60;
    const score = Math.round(form * 0.65 + volScore * 0.35);
    const deduction = isSmall ? "孕线级别偏弱" : "子K实体偏大";
    hits.push({
      name: "看跌孕线",
      kind: "见顶",
      rank: 5,
      note: placeNote || "前阳实体完整包裹当日阴线实体。",
      form,
      volume: volScore,
      score,
      pass: score >= 60,
      grade: gradeOf(score),
      explain: isSmall ? "小实体看跌孕线（无量能要求）。" : "看跌孕线（无量能要求）。",
      breakAbove: b.h,
      breakBelow: null,
      breakHow: "touch",
      placeNote,
      deduction,
    });
  }

  // 3. 三根 K 线形态：启明星、黄昏之星（专属量能逐根比较，使用全局趋势判断）
  const middles: YahooCandle[] = [];
  for (let index = bars.length - 2; index >= 0; index -= 1) {
    if (!starShape(bars[index])) break;
    middles.unshift(bars[index]);
    if (middles.length > 3) break;
  }
  const trendIdx = middles.length >= 1 && middles.length <= 3 ? bars.length - 2 - middles.length : -1;
  const trendBar = trendIdx >= 0 ? bars[trendIdx] : undefined;
  const starsOk =
    trendBar != null && middles.length >= 1 && middles.length <= 3 && middles.every((star) => admittedStar(star, trendBar));
  const lastStar = middles[middles.length - 1];
  const starVolOk =
    trendBar &&
    lastStar &&
    trendBar.v > 0 &&
    lastStar.v > 0 &&
    Math.max(c.v / trendBar.v, c.v / lastStar.v) > 2 / 3 &&
    Math.min(c.v / trendBar.v, c.v / lastStar.v) >= 0.5;
  const eveningVolOk = trendBar && lastStar && c.v > trendBar.v && c.v > lastStar.v;
  const starPriorTrend = trendIdx >= 2 ? threeBarTrendAt(bars, trendIdx) : "背景不足";

  if (starsOk && trendBar && bear(trendBar) && bull(c) && c.c > trendBar.o && starVolOk) {
    const lows = [trendBar, ...middles, c].map((bar) => bar.l);
    const atLow = isAtBottomExtreme(bars, cIdx, Math.min(...lows), ezCfg.bottomMaxQuantile);
    const placeNote =
      starPriorTrend !== "下跌"
        ? "启明星出现，但前期不满足明确下行趋势"
        : !atLow
          ? "启明星出现，但未处于近20根相对低位"
          : "";
    const hasGapStar = middles[0] && Math.max(middles[0].o, middles[0].c) < Math.min(trendBar.o, trendBar.c);
    const maxPriorV = Math.max(trendBar.v, lastStar.v);
    const volScore = c.v >= maxPriorV * 1.5 ? 88 : c.v > maxPriorV ? 72 : 55;
    const form = hasGapStar ? 86 : 78;
    const score = Math.round(form * 0.65 + volScore * 0.35);
    const formLoss = (100 - form) * 0.65;
    const volLoss = (100 - volScore) * 0.35;
    const deduction =
      score >= 85
        ? ""
        : volLoss >= formLoss
          ? c.v <= maxPriorV
            ? "C日未超前量"
            : "C日放量不足"
          : "星线无跳空";
    hits.push({
      name: "启明星",
      kind: "止跌",
      rank: 3,
      note: placeNote || "中间星线成立，当日阳线收盘严格高于趋势阴线开盘。",
      form,
      volume: volScore,
      score,
      pass: score >= 60,
      grade: gradeOf(score),
      explain: c.v > maxPriorV ? "C日量能同时高于A、B。" : "C日量能满足启明星逐根比例要求。",
      breakAbove: null,
      breakBelow: Math.min(...lows),
      breakHow: "close-below",
      placeNote,
      deduction,
    });
  }

  if (starsOk && trendBar && bull(trendBar) && bear(c) && c.c < trendBar.l && eveningVolOk) {
    const highs = [trendBar, ...middles, c].map((bar) => bar.h);
    const atHigh = isAtTopExtreme(bars, cIdx, Math.max(...highs), ezCfg.topMinQuantile);
    const placeNote =
      starPriorTrend !== "上涨"
        ? "黄昏之星出现，但前期不满足明确上行趋势"
        : !atHigh
          ? "黄昏之星出现，但未处于近20根相对高位"
          : "";
    const hasGapStar = middles[0] && Math.min(middles[0].o, middles[0].c) > Math.max(trendBar.o, trendBar.c);
    const maxPriorV = Math.max(trendBar.v, lastStar.v);
    const volScore = c.v >= maxPriorV * 1.5 ? 88 : 74;
    const form = hasGapStar ? 86 : 78;
    const score = Math.round(form * 0.65 + volScore * 0.35);
    const formLoss = (100 - form) * 0.65;
    const volLoss = (100 - volScore) * 0.35;
    const deduction =
      score >= 85
        ? ""
        : volLoss >= formLoss
          ? "C日放量不足"
          : "星线无跳空";
    hits.push({
      name: "黄昏之星",
      kind: "见顶",
      rank: 4,
      note: placeNote || "中间星线成立，当日阴线收盘严格跌破趋势阳线最低。",
      form,
      volume: volScore,
      score,
      pass: score >= 60,
      grade: gradeOf(score),
      explain: "C日量能分别严格高于A、B。",
      breakAbove: Math.max(...highs),
      breakBelow: null,
      breakHow: "strict",
      placeNote,
      deduction,
    });
  }

  // 4. 岛形反转（顶部岛形反转 & 底部岛形反转）
  hits.push(...detectIslandReversal(bars));

  return { trend: singleTrend, hits };
}

export function readThree(bars: YahooCandle[], _ticker = ""): { trend: string; hits: ReadHit[] } {
  const raw = readThreeRaw(bars);
  return { trend: raw.trend, hits: aggregateResonance(raw.hits) };
}

export type PatternSeed = {
  name: string;
  kind: "止跌" | "见顶";
  score: number;
  grade: string;
  explain: string;
  signalMs: number;
  breakAbove: number | null;
  breakBelow: number | null;
  breakHow: BreakHow;
  placeNote: string;
  gapFillLevel: number | null;
  islandSpan: number | null;
  resonance: boolean;
  resonanceNames: string[];
  conflict: boolean;
  deduction: string;
};

function etDay(ms: number) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(ms));
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export type PatternMark = {
  id: number;
  name: string;
  kind: "止跌" | "见顶";
  signalOn: string;
  score: number;
  grade: string;
  explain: string;
  placeNote: string;
  status: "live" | "broken";
  brokenOn: string;
  updatedAt: string;
  resonance?: boolean;
  resonanceNames?: string[];
  conflict?: boolean;
  deduction?: string;
};

function breaksBar(bar: YahooCandle, how: string, above: number | null, below: number | null) {
  if (how === "strict") {
    if (above != null && bar.h > above) return true;
    if (below != null && bar.l < below) return true;
    return false;
  }
  if (how === "touch") {
    if (above != null && bar.h >= above) return true;
    if (below != null && bar.l <= below) return true;
    return false;
  }
  if (how === "close-below") return below != null && bar.c < below;
  if (how === "close-above") return above != null && bar.c > above;
  if (how === "close-below-eq") return below != null && bar.c <= below;
  if (how === "close-above-eq") return above != null && bar.c >= above;
  if (above != null && bar.c >= bar.o && bar.h > above) return true;
  if (below != null && bar.c < bar.o && bar.l < below) return true;
  return false;
}

function invertedReview(later: YahooCandle[], above: number | null, below: number | null) {
  const confirmLimit = Math.min(later.length, INVERTED_HAMMER_CONFIG.confirmWindowDays);
  let confirmedAt = -1;
  for (let index = 0; index < confirmLimit; index += 1) {
    if (above != null && later[index].c > above) {
      confirmedAt = index;
      break;
    }
  }
  if (confirmedAt < 0) {
    return {
      hit: undefined as YahooCandle | undefined,
      unconfirmedExpired: later.length >= INVERTED_HAMMER_CONFIG.confirmWindowDays,
    };
  }
  const failLimit = Math.min(later.length - 1, confirmedAt + INVERTED_HAMMER_CONFIG.postConfirmFailDays);
  for (let index = confirmedAt + 1; index <= failLimit; index += 1) {
    if (below != null && later[index].c < below) {
      return { hit: later[index], unconfirmedExpired: false };
    }
  }
  return { hit: undefined as YahooCandle | undefined, unconfirmedExpired: false };
}

export function evaluatePatternSeed(seed: PatternSeed, bars: YahooCandle[]) {
  const later = bars.filter((bar) => bar.t > seed.signalMs);
  const how = String(seed.breakHow);
  let hit: YahooCandle | undefined;
  let unconfirmedExpired = false;
  if (how === "invert") {
    const res = invertedReview(later, seed.breakAbove, seed.breakBelow);
    hit = res.hit;
    unconfirmedExpired = res.unconfirmedExpired;
  } else {
    hit = later.find((bar) => breaksBar(bar, how, seed.breakAbove, seed.breakBelow));
  }

  let score = seed.score;
  let grade = seed.grade;
  let explain = seed.explain;
  let deduction = seed.deduction;

  if (!hit && unconfirmedExpired) {
    explain = [explain, "5日内未站上实体上沿，未确认。"].filter(Boolean).join("");
  }

  if (!hit && seed.gapFillLevel != null) {
    const intradayFilled =
      seed.kind === "止跌"
        ? later.some((bar) => bar.l <= seed.gapFillLevel!)
        : later.some((bar) => bar.h >= seed.gapFillLevel!);
    if (intradayFilled) {
      score = Math.max(0, score - ISLAND_REVERSAL_CONFIG.intradayFillPenalty);
      grade = gradeOf(score);
      explain = [explain, "B缺口已盘中完全回补，形态强度减弱。"].filter(Boolean).join("");
      deduction = "B缺口盘中回补";
    }
  }

  return {
    hit,
    score,
    grade,
    explain,
    deduction,
    status: (hit ? "broken" : "live") as "live" | "broken",
    brokenOn: hit ? etDay(hit.t) : "",
    updatedMs: (hit ?? { t: seed.signalMs }).t,
  };
}

export function reviewPatternsPure(bars: YahooCandle[]): PatternMark[] {
  const rawSeeds = scanRawPatterns(bars);
  const byDay = new Map<string, Array<{ seed: PatternSeed; result: ReturnType<typeof evaluatePatternSeed>; idx: number }>>();
  rawSeeds.forEach((seed, idx) => {
    const misplaced = /抱线|孕线/.test(seed.name) && Boolean(seed.placeNote);
    if (misplaced && Date.now() - seed.signalMs > 96 * 60 * 60 * 1000) return;
    const signalOn = etDay(seed.signalMs);
    const result = evaluatePatternSeed(seed, bars);
    const list = byDay.get(signalOn) ?? [];
    list.push({ seed, result, idx });
    byDay.set(signalOn, list);
  });

  const marks: PatternMark[] = [];
  for (const [signalOn, entries] of byDay.entries()) {
    const liveBull = entries.filter((e) => e.result.status === "live" && e.seed.kind === "止跌" && !e.seed.placeNote && e.result.score >= 60);
    const liveBear = entries.filter((e) => e.result.status === "live" && e.seed.kind === "见顶" && !e.seed.placeNote && e.result.score >= 60);
    const hasConflict = liveBull.length > 0 && liveBear.length > 0;
    const consumed = new Set<number>();

    const emitLiveGroup = (group: typeof entries) => {
      if (group.length === 0) return;
      const sorted = [...group].sort(
        (a, b) => structurePriorityOf(a.seed.name) - structurePriorityOf(b.seed.name) || b.result.score - a.result.score,
      );
      sorted.forEach((e) => consumed.add(e.idx));
      const lead = sorted[0];
      let explain = lead.result.explain;
      if (hasConflict) {
        explain = [explain, "同日出现多空相反信号（多空分歧）。"].filter(Boolean).join("");
      }
      marks.push({
        id: lead.seed.signalMs + lead.idx,
        name: lead.seed.name,
        kind: lead.seed.kind,
        signalOn,
        score: lead.result.score,
        grade: lead.result.grade,
        explain,
        placeNote: lead.seed.placeNote,
        status: "live",
        brokenOn: "",
        updatedAt: new Date(lead.result.updatedMs).toISOString(),
        resonance: false,
        resonanceNames: [],
        conflict: hasConflict,
        deduction: lead.result.deduction,
      });
    };

    emitLiveGroup(liveBull);
    emitLiveGroup(liveBear);

    // 保留同日已失效或位置不对的独立记录（不覆盖同方向已存活的形态）
    for (const e of entries) {
      if (consumed.has(e.idx)) continue;
      if (e.seed.placeNote && ((e.seed.kind === "止跌" && liveBull.length > 0) || (e.seed.kind === "见顶" && liveBear.length > 0))) {
        continue;
      }
      marks.push({
        id: e.seed.signalMs + e.idx,
        name: e.seed.name,
        kind: e.seed.kind,
        signalOn,
        score: e.result.score,
        grade: e.result.grade,
        explain: e.result.explain,
        placeNote: e.seed.placeNote,
        status: e.result.status,
        brokenOn: e.result.brokenOn,
        updatedAt: new Date(e.result.updatedMs).toISOString(),
        resonance: false,
        resonanceNames: [],
        conflict: false,
        deduction: e.result.deduction,
      });
    }
  }
  return marks.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt) || right.id - left.id);
}

export function scanRawPatterns(bars: YahooCandle[]): PatternSeed[] {
  const seeds: PatternSeed[] = [];
  for (let i = 2; i < bars.length; i += 1) {
    if (etDay(bars[i].t) < "2026-11-01") continue;
    const read = readThreeRaw(bars.slice(0, i + 1));
    for (const hit of read.hits) {
      seeds.push({
        name: hit.name,
        kind: hit.kind,
        score: hit.score,
        grade: hit.grade,
        explain: hit.explain,
        signalMs: bars[i].t,
        breakAbove: hit.breakAbove,
        breakBelow: hit.breakBelow,
        breakHow: hit.breakHow ?? "color",
        placeNote: hit.placeNote ?? "",
        gapFillLevel: hit.gapFillLevel ?? null,
        islandSpan: hit.islandSpan ?? null,
        resonance: false,
        resonanceNames: [],
        conflict: false,
        deduction: hit.deduction ?? "",
      });
    }
  }
  return seeds;
}

export function scanPatterns(bars: YahooCandle[]): PatternSeed[] {
  const seeds: PatternSeed[] = [];
  for (let i = 2; i < bars.length; i += 1) {
    if (etDay(bars[i].t) < "2026-11-01") continue;
    const read = readThree(bars.slice(0, i + 1));
    for (const hit of read.hits) {
      seeds.push({
        name: hit.name,
        kind: hit.kind,
        score: hit.score,
        grade: hit.grade,
        explain: hit.explain,
        signalMs: bars[i].t,
        breakAbove: hit.breakAbove,
        breakBelow: hit.breakBelow,
        breakHow: hit.breakHow ?? "color",
        placeNote: hit.placeNote ?? "",
        gapFillLevel: hit.gapFillLevel ?? null,
        islandSpan: hit.islandSpan ?? null,
        resonance: Boolean(hit.resonance),
        resonanceNames: hit.resonanceNames ?? [],
        conflict: Boolean(hit.conflict),
        deduction: hit.deduction ?? "",
      });
    }
  }
  return seeds;
}
