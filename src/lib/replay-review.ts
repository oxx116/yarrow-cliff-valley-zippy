import {
  computeDeductionAt,
  type DualMaAnalysis,
  type DualMaBar,
  type DualMaTimeframe,
  type TocState,
} from "./dual-ma-core.ts";
import {
  computePositionReturnPct,
  type ReplayClosedTrade,
  type ReplayEquityPoint,
  type ReplayOpenPositions,
  type ReplayStats,
  type ReplayTradeSide,
} from "./replay-core.ts";

export type ReplayActionKind = "open-long" | "close-long" | "open-short" | "close-short";

export type ReplayActionIndicatorSnapshot = {
  tocState: TocState;
  tocBullScore: number;
  tocBearScore: number;
  ema20: number | null;
  ma20: number | null;
  ema60: number | null;
  ma60: number | null;
  macd: number | null;
  signal: number | null;
  hist: number | null;
  diff120: number | null;
  closeVsEma20Pct: number | null;
  maAlignment: "bull" | "bear" | "tangled";
  macdCross: "golden" | "death" | "above" | "below" | "neutral";
  /**
   * User's core MACD zero-axis regime (strictly based on BOTH DIF and DEA):
   * - "both-above-zero": DIF > 0 && DEA > 0 (多头趋势 · 强势市场 · 进攻思维)
   * - "both-below-zero": DIF < 0 && DEA < 0 (空头趋势 · 弱势市场 · 防御思维)
   * - "split-zero": one positive, one negative (趋势未定 · 不可作为大趋势参考)
   */
  macdZeroZone: "both-above-zero" | "both-below-zero" | "split-zero" | "neutral";
  macdDivergence: "bullish-div" | "bearish-div" | null;
  isClustered: boolean;
  aboveDeduction20: boolean | null;
  firstTurningPoint: boolean;
};

export type ReplayActionEvent = {
  id: string;
  atIso: string;
  action: ReplayActionKind;
  side: ReplayTradeSide;
  barIndex: number;
  barTime: string | number;
  barLabel: string;
  price: number;
  returnPct?: number | null;
  snapshot: ReplayActionIndicatorSnapshot;
};

export type TradeVerdict =
  | "good-win"
  | "lucky-win"
  | "disciplined-loss"
  | "mistake-loss";

export type TradeIssueTag =
  | "counter-trend-long"
  | "counter-trend-short"
  | "chase-overextended"
  | "short-oversold-bottom"
  | "macd-against-entry"
  | "macd-top-div-chase"
  | "macd-bottom-div-short"
  | "macd-above-zero-early-sell"
  | "macd-above-zero-death-short"
  | "deduction-pressure"
  | "missed-stop-loss"
  | "profit-giveback"
  | "early-exit";

export type ReplayTradeDiagnosis = {
  id: string;
  tradeNumber: number;
  side: ReplayTradeSide;
  isOpenAtEnd: boolean;
  /** Exact chart time keys of entry / exit bars (optional for older saved sessions) */
  entryTime?: string | number;
  exitTime?: string | number;
  entryIndex: number;
  entryLabel: string;
  entryPrice: number;
  exitIndex: number;
  exitLabel: string;
  exitPrice: number;
  barsHeld: number;
  returnPct: number;
  mfePct: number;
  mfeLabel: string;
  maePct: number;
  maeLabel: string;
  entryScore: number;
  exitScore: number;
  verdict: TradeVerdict;
  verdictLabel: string;
  entrySnapshot: ReplayActionIndicatorSnapshot;
  exitSnapshot: ReplayActionIndicatorSnapshot;
  positives: string[];
  mistakes: string[];
  exitNotes: string[];
  suggestion: string;
  issueTags: TradeIssueTag[];
};

export type ReplayProblemSpot = {
  tradeNumber: number;
  side: ReplayTradeSide;
  barLabel: string;
  price: number;
  returnPct: number;
  kind: "lucky-win" | "loss-entry" | "loss-exit" | "giveback";
  badge: string;
  title: string;
  reason: string;
  advice: string;
};

export type ReplaySessionReview = {
  overallScore: number;
  grade: "S" | "A" | "B" | "C" | "D";
  headline: string;
  summaryParagraph: string;
  entryDisciplineScore: number;
  riskControlScore: number;
  goodWinCount: number;
  luckyWinCount: number;
  disciplinedLossCount: number;
  mistakeLossCount: number;
  strengths: string[];
  problemSpots: ReplayProblemSpot[];
  recommendations: string[];
  tradeDiagnoses: ReplayTradeDiagnosis[];
  topIssueTags: TradeIssueTag[];
};

export type StoredReplaySession = {
  id: string;
  createdAt: string;
  updatedAt: string;
  ticker: string;
  timeframe: DualMaTimeframe;
  mode: "random" | "manual";
  startLabel: string;
  endLabel: string;
  currentLabel: string;
  totalWaveBars: number;
  completedBars: number;
  finished: boolean;
  stats: Omit<ReplayStats, "equityCurve"> & { equityCurve: ReplayEquityPoint[] };
  actions: ReplayActionEvent[];
  review: ReplaySessionReview;
  /** Compact K-line window around all trades so each order can be re-drawn on a chart later */
  chartBars?: DualMaBar[];
};

type ReviewTradeInput = {
  id: string;
  side: ReplayTradeSide;
  isOpenAtEnd: boolean;
  entryIndex: number;
  entryTime: string | number;
  entryLabel: string;
  entryPrice: number;
  exitIndex: number;
  exitTime: string | number;
  exitLabel: string;
  exitPrice: number;
  returnPct: number;
};

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function fmtPrice(v: number): string {
  if (!Number.isFinite(v)) return "—";
  if (v >= 1000) return `$${v.toFixed(1)}`;
  if (v >= 1) return `$${v.toFixed(2)}`;
  return `$${v.toFixed(4)}`;
}

function fmtPct(v: number): string {
  return `${v > 0 ? "+" : ""}${v.toFixed(2)}%`;
}

/**
 * Detect simple structural MACD bullish/bearish divergence looking back 8..38 bars from `idx`.
 */
function detectMacdDivergence(
  analysis: DualMaAnalysis,
  idx: number,
): "bullish-div" | "bearish-div" | null {
  const curMacd = analysis.macdLine[idx];
  const curSig = analysis.signalLine[idx];
  if (curMacd == null || curSig == null || idx < 20) return null;
  const curClose = analysis.bars[idx].c;

  const lookbackStart = Math.max(0, idx - 38);
  const lookbackEnd = idx - 7;
  if (lookbackEnd <= lookbackStart) return null;

  let prevMinClose = Infinity;
  let prevMinIdx = -1;
  let prevMaxClose = -Infinity;
  let prevMaxIdx = -1;

  for (let k = lookbackStart; k <= lookbackEnd; k += 1) {
    const c = analysis.bars[k].c;
    if (c < prevMinClose) {
      prevMinClose = c;
      prevMinIdx = k;
    }
    if (c > prevMaxClose) {
      prevMaxClose = c;
      prevMaxIdx = k;
    }
  }

  // Bullish divergence: price near/below prior swing low (<= +1.5%), but MACD DIF is clearly higher below zero
  if (prevMinIdx >= 0) {
    const prevMacd = analysis.macdLine[prevMinIdx];
    if (
      prevMacd != null &&
      prevMacd < 0 &&
      curClose <= prevMinClose * 1.015 &&
      curMacd > prevMacd * 0.72 &&
      curMacd - prevMacd > Math.abs(prevMacd) * 0.2
    ) {
      return "bullish-div";
    }
  }

  // Bearish divergence: price near/above prior swing high (>= -1.5%), but MACD DIF is clearly lower above zero
  if (prevMaxIdx >= 0) {
    const prevMacd = analysis.macdLine[prevMaxIdx];
    if (
      prevMacd != null &&
      prevMacd > 0 &&
      curClose >= prevMaxClose * 0.985 &&
      curMacd < prevMacd * 0.78 &&
      prevMacd - curMacd > Math.abs(prevMacd) * 0.2
    ) {
      return "bearish-div";
    }
  }

  return null;
}

/**
 * Capture a complete Dual-MA + MACD snapshot at bar `idx` for action logging and review diagnosis.
 */
export function captureIndicatorSnapshot(
  analysis: DualMaAnalysis,
  idxInput: number,
): ReplayActionIndicatorSnapshot {
  const n = analysis.bars.length;
  const idx = Math.max(0, Math.min(n - 1, idxInput));
  const bar = analysis.bars[idx];
  const toc = analysis.toc[idx];
  const ema20 = analysis.ema20[idx] ?? null;
  const ma20 = analysis.ma20[idx] ?? null;
  const ema60 = analysis.ema60[idx] ?? null;
  const ma60 = analysis.ma60[idx] ?? null;
  const macd = analysis.macdLine[idx] ?? null;
  const signal = analysis.signalLine[idx] ?? null;
  const hist = macd != null && signal != null ? round2(macd - signal) : null;
  const diff120 = analysis.diff120[idx] != null ? round2(analysis.diff120[idx]!) : null;
  const closeVsEma20Pct =
    bar && ema20 != null && ema20 > 0 ? round2(((bar.c - ema20) / ema20) * 100) : null;

  let maAlignment: "bull" | "bear" | "tangled" = "tangled";
  if (ema20 != null && ema60 != null && ma20 != null && ma60 != null) {
    if (ema20 > ema60 && ma20 > ma60) maAlignment = "bull";
    else if (ema20 < ema60 && ma20 < ma60) maAlignment = "bear";
  } else if (ema20 != null && ema60 != null) {
    if (ema20 > ema60) maAlignment = "bull";
    else if (ema20 < ema60) maAlignment = "bear";
  }

  let macdCross: "golden" | "death" | "above" | "below" | "neutral" = "neutral";
  if (macd != null && signal != null) {
    const curDiff = macd - signal;
    let recentGolden = false;
    let recentDeath = false;
    for (let k = Math.max(1, idx - 2); k <= idx; k += 1) {
      const m0 = analysis.macdLine[k - 1];
      const s0 = analysis.signalLine[k - 1];
      const m1 = analysis.macdLine[k];
      const s1 = analysis.signalLine[k];
      if (m0 != null && s0 != null && m1 != null && s1 != null) {
        if (m0 <= s0 && m1 > s1) recentGolden = true;
        if (m0 >= s0 && m1 < s1) recentDeath = true;
      }
    }
    if (recentGolden && curDiff >= 0) macdCross = "golden";
    else if (recentDeath && curDiff <= 0) macdCross = "death";
    else if (curDiff > 0) macdCross = "above";
    else if (curDiff < 0) macdCross = "below";
  }

  const macdZeroZone: ReplayActionIndicatorSnapshot["macdZeroZone"] =
    macd == null || signal == null
      ? "neutral"
      : macd > 0 && signal > 0
        ? "both-above-zero"
        : macd < 0 && signal < 0
          ? "both-below-zero"
          : "split-zero";

  const deduction = computeDeductionAt(analysis.bars, analysis.ma20, analysis.ema20, idx);
  const aboveDeduction20 =
    deduction?.points.p20 != null && bar ? bar.c >= deduction.points.p20.price : null;

  return {
    tocState: toc?.state ?? "neutral",
    tocBullScore: toc?.bullScore ?? 0,
    tocBearScore: toc?.bearScore ?? 0,
    ema20: ema20 != null ? round2(ema20) : null,
    ma20: ma20 != null ? round2(ma20) : null,
    ema60: ema60 != null ? round2(ema60) : null,
    ma60: ma60 != null ? round2(ma60) : null,
    macd: macd != null ? round2(macd) : null,
    signal: signal != null ? round2(signal) : null,
    hist,
    diff120,
    closeVsEma20Pct,
    maAlignment,
    macdCross,
    macdZeroZone,
    macdDivergence: detectMacdDivergence(analysis, idx),
    isClustered: Boolean(analysis.clustered[idx]),
    aboveDeduction20,
    firstTurningPoint: Boolean(deduction?.firstTurningPoint),
  };
}

function diagnoseSingleTrade(
  analysis: DualMaAnalysis,
  tradeNumber: number,
  trade: ReviewTradeInput,
): ReplayTradeDiagnosis {
  const entrySnap = captureIndicatorSnapshot(analysis, trade.entryIndex);
  const exitSnap = captureIndicatorSnapshot(analysis, trade.exitIndex);

  const positives: string[] = [];
  const mistakes: string[] = [];
  const exitNotes: string[] = [];
  const issueTags: TradeIssueTag[] = [];

  let entryScore = 62;
  let exitScore = 68;

  const isLong = trade.side === "long";
  const ema20AboveMa20 =
    entrySnap.ema20 != null && entrySnap.ma20 != null && entrySnap.ema20 > entrySnap.ma20;
  const ema20BelowMa20 =
    entrySnap.ema20 != null && entrySnap.ma20 != null && entrySnap.ema20 < entrySnap.ma20;

  // ==========================
  // 1. ENTRY DIAGNOSIS (Dual-MA + User's Exact MACD Fast/Slow Line + Zero-Axis Rules)
  // ==========================
  if (isLong) {
    // Trend & MA alignment
    if (entrySnap.maAlignment === "bull" && entrySnap.tocState === "bull") {
      entryScore += 14;
      positives.push(
        `顺应双均线多头趋势（EMA20 > EMA60，TOC 多 ${entrySnap.tocBullScore}:${entrySnap.tocBearScore}）`,
      );
    } else if (entrySnap.isClustered) {
      entryScore += 12;
      positives.push("抓住了均线密集粘合起爆区，风险收益比优秀");
    } else if (entrySnap.firstTurningPoint) {
      entryScore += 12;
      positives.push("满足第一转折点条件（站上 MA20 持续拐头线且 EMA20 > MA20）");
    } else if (
      entrySnap.maAlignment === "bear" &&
      entrySnap.tocState === "bear" &&
      (entrySnap.closeVsEma20Pct ?? 0) < -0.5
    ) {
      const hasBottomSignal =
        entrySnap.macdDivergence === "bullish-div" || entrySnap.macdCross === "golden";
      if (hasBottomSignal) {
        entryScore -= 12;
        issueTags.push("counter-trend-long");
        mistakes.push(
          `均线仍为空头排列且在 EMA20 下方（偏离 ${fmtPct(entrySnap.closeVsEma20Pct ?? 0)}），虽有 MACD 短期金叉/底背离，仍处于空头防御区左侧博反弹`,
        );
      } else {
        entryScore -= 28;
        issueTags.push("counter-trend-long");
        mistakes.push(
          `空头排列（EMA20 < EMA60）且 TOC 偏空（${entrySnap.tocBullScore}:${entrySnap.tocBearScore}），收盘仍在 EMA20 下方，属于逆势接飞刀`,
        );
      }
    }

    // Price vs EMA20 & DIFF(120) overextension
    if (entrySnap.closeVsEma20Pct != null) {
      if (entrySnap.closeVsEma20Pct >= -1.2 && entrySnap.closeVsEma20Pct <= 5.5 && entrySnap.tocState !== "bear") {
        entryScore += 8;
        positives.push(
          `入场贴近 EMA20（偏离 ${fmtPct(entrySnap.closeVsEma20Pct)}），止损空间紧凑`,
        );
      } else if (entrySnap.closeVsEma20Pct > 8.5 || (entrySnap.diff120 != null && entrySnap.diff120 >= 45)) {
        entryScore -= 22;
        issueTags.push("chase-overextended");
        mistakes.push(
          `严重追高：入场价偏离 EMA20 达 ${fmtPct(entrySnap.closeVsEma20Pct)}${
            entrySnap.diff120 != null ? `，DIFF(120) 为 ${fmtPct(entrySnap.diff120)}` : ""
          }，均值回归回撤风险极大`,
        );
      }
    }

    // Deduction20 pressure
    if (entrySnap.aboveDeduction20 === true && ema20AboveMa20) {
      entryScore += 6;
      positives.push("收盘站上 MA20 抵扣价且 EMA20 > MA20，均线拐头向上助推");
    } else if (entrySnap.aboveDeduction20 === false && ema20BelowMa20 && entrySnap.tocState !== "bull") {
      entryScore -= 10;
      issueTags.push("deduction-pressure");
      mistakes.push("价格仍低于 MA20 抵扣价且 EMA20 < MA20，MA20 持续向下压制，过早介入");
    }

    // User's MACD Rules: Primary = DIF & DEA vs Zero Axis (大趋势) + DIF vs DEA trajectory/cross (短期进攻/防御)
    if (entrySnap.macdZeroZone === "both-above-zero") {
      if (entrySnap.macdCross === "golden") {
        entryScore += 14;
        positives.push(
          `MACD 双线在零轴上方（DIF ${entrySnap.macd} / DEA ${entrySnap.signal}，多头强势进攻区）且 DIF 上穿 DEA 金叉，大小趋势共振`,
        );
      } else if (entrySnap.macdCross === "above") {
        entryScore += 10;
        positives.push(
          `MACD 双线稳居零轴上方（多头强势市场·进攻思维），且快线 DIF 高于慢线 DEA`,
        );
      } else if (entrySnap.macdCross === "death" || entrySnap.macdCross === "below") {
        // Above zero death cross = short-term defense/pullback inside a bullish trend (not a fatal error if near EMA20, just short-term defense!)
        if ((entrySnap.closeVsEma20Pct ?? 0) <= 2.5 && entrySnap.maAlignment === "bull") {
          entryScore += 2;
          positives.push(
            "MACD 双线仍在零轴上方（大趋势多头），短期虽处死叉防御回踩阶段，但借回踩低吸位置相对克制",
          );
        } else {
          entryScore -= 10;
          issueTags.push("macd-against-entry");
          mistakes.push(
            `MACD 双线虽在零轴上方（大趋势仍多），但此时快线 DIF 低于慢线 DEA（短期防御思维），可等重新金叉或回踩均线更稳妥`,
          );
        }
      }
    } else if (entrySnap.macdZeroZone === "both-below-zero") {
      if (entrySnap.macdCross === "golden" || entrySnap.macdCross === "above") {
        entryScore -= 4;
        mistakes.push(
          `MACD 双线仍在零轴下方（DIF ${entrySnap.macd} / DEA ${entrySnap.signal}，空头弱势防御市场），即便短期金叉也仅按反弹/轻仓试错对待`,
        );
      } else {
        entryScore -= 24;
        issueTags.push("macd-against-entry");
        mistakes.push(
          `MACD 双线都在零轴下方（空头弱势市场·防御思维）且快线 DIF 低于慢线 DEA（短期继续防御），大小周期均不支持做多`,
        );
      }
    } else if (entrySnap.macdZeroZone === "split-zero") {
      if (entrySnap.macdCross === "death" || entrySnap.macdCross === "below") {
        entryScore -= 10;
        mistakes.push(
          `MACD 此时 DIF(${entrySnap.macd}) 与 DEA(${entrySnap.signal}) 一正一负（大趋势未定，不可作为参考），且快线低于慢线偏防御，应以双均线站稳为先`,
        );
      } else {
        positives.push(
          `MACD 此时 DIF 与 DEA 一正一负（大趋势未定，仅作过渡），快线高于慢线偏短期进攻，重点看双均线确认`,
        );
      }
    }

    if (entrySnap.macdDivergence === "bearish-div") {
      entryScore -= 18;
      issueTags.push("macd-top-div-chase");
      mistakes.push("高位出现 MACD 顶背离（股价高位但快线 DIF 走低），追多盈亏比偏低");
    }
  } else {
    // SHORT entry rules (aligned with User's MACD zero-axis + fast/slow line rules!)
    if (entrySnap.maAlignment === "bear" && entrySnap.tocState === "bear") {
      entryScore += 14;
      positives.push(
        `顺应双均线空头趋势（EMA20 < EMA60，TOC 空 ${entrySnap.tocBullScore}:${entrySnap.tocBearScore}）`,
      );
    } else if (entrySnap.maAlignment === "bull" && entrySnap.tocState === "bull" && (entrySnap.closeVsEma20Pct ?? 0) > 0.5) {
      entryScore -= 28;
      issueTags.push("counter-trend-short");
      mistakes.push(
        `多头排列（EMA20 > EMA60）且股价稳居 EMA20 上方，TOC 偏多（${entrySnap.tocBullScore}:${entrySnap.tocBearScore}），属于逆势摸顶做空`,
      );
    }

    // Price vs EMA20 & oversold chase short
    if (entrySnap.closeVsEma20Pct != null) {
      if (entrySnap.closeVsEma20Pct <= 1.5 && entrySnap.closeVsEma20Pct >= -5.5 && entrySnap.tocState !== "bull") {
        entryScore += 8;
        positives.push(
          `在 EMA20 附近受阻/刚破位开空（偏离 ${fmtPct(entrySnap.closeVsEma20Pct)}），盈亏比良好`,
        );
      } else if (entrySnap.closeVsEma20Pct < -8.5 || (entrySnap.diff120 != null && entrySnap.diff120 <= -35)) {
        entryScore -= 22;
        issueTags.push("short-oversold-bottom");
        mistakes.push(
          `超跌位置追空：股价已低于 EMA20 达 ${fmtPct(entrySnap.closeVsEma20Pct)}${
            entrySnap.diff120 != null ? `，DIFF(120) 为 ${fmtPct(entrySnap.diff120)}` : ""
          }，极易遭遇暴力反抽`,
        );
      }
    }

    // User's MACD Rules for SHORT
    if (entrySnap.macdZeroZone === "both-below-zero") {
      if (entrySnap.macdCross === "death") {
        entryScore += 14;
        positives.push(
          `MACD 双线在零轴下方（DIF ${entrySnap.macd} / DEA ${entrySnap.signal}，空头弱势防御区）且 DIF 下穿 DEA 死叉，顺应空头大趋势`,
        );
      } else if (entrySnap.macdCross === "below") {
        entryScore += 10;
        positives.push("MACD 双线位于零轴下方（空头弱势市场），且快线 DIF 低于慢线 DEA，空头顺势");
      } else if (entrySnap.macdCross === "golden" || entrySnap.macdCross === "above") {
        entryScore -= 16;
        issueTags.push("macd-against-entry");
        mistakes.push(
          `MACD 双线虽在零轴下方，但短期快线 DIF 已上穿慢线 DEA（短期进攻/反弹期），此时硬做空易被反抽打损`,
        );
      }
    } else if (entrySnap.macdZeroZone === "both-above-zero") {
      if (entrySnap.macdCross === "death" || entrySnap.macdCross === "below") {
        entryScore -= 22;
        issueTags.push("macd-above-zero-death-short");
        mistakes.push(
          `MACD 双线仍在零轴上方（DIF ${entrySnap.macd} / DEA ${entrySnap.signal}，大趋势仍属多头强势市场）；零轴上方死叉仅属短期回调/防御，不宜据此逆大趋势做空`,
        );
      } else {
        entryScore -= 26;
        issueTags.push("macd-against-entry");
        mistakes.push(
          `MACD 双线均在零轴上方（强势进攻市场）且快线高于慢线，在多头最强阶段逆势做空风险极高`,
        );
      }
    } else if (entrySnap.macdZeroZone === "split-zero") {
      if (entrySnap.macdCross === "golden" || entrySnap.macdCross === "above") {
        entryScore -= 14;
        issueTags.push("macd-against-entry");
        mistakes.push(
          `MACD 此时 DIF 与 DEA 一正一负（大趋势未定），且短期快线高于慢线偏进攻，不宜逆势做空`,
        );
      } else {
        positives.push(
          "MACD 此时 DIF 与 DEA 一正一负（趋势未定，不作大趋势依据），结合双均线走弱与短期死叉可轻仓防守试空",
        );
      }
    }

    if (entrySnap.macdDivergence === "bullish-div") {
      entryScore -= 18;
      issueTags.push("macd-bottom-div-short");
      mistakes.push("低位出现 MACD 底背离（快线 DIF 抬高），空头动能衰减，不应继续追空");
    }
  }

  // ==========================
  // 2. HOLDING PATH (MFE / MAE & MISSED STOP-LOSS DETECTION)
  // ==========================
  let mfePct = 0;
  let mfeIdx = trade.entryIndex;
  let maePct = 0;
  let maeIdx = trade.entryIndex;
  let firstStopSignalBar: { idx: number; label: string; price: number; retPct: number; reason: string } | null = null;

  for (let i = trade.entryIndex + 1; i <= trade.exitIndex; i += 1) {
    const bar = analysis.bars[i];
    const r = computePositionReturnPct({ side: trade.side, entryPrice: trade.entryPrice }, bar.c);
    if (r > mfePct) {
      mfePct = r;
      mfeIdx = i;
    }
    if (r < maePct) {
      maePct = r;
      maeIdx = i;
    }

    if (!firstStopSignalBar && i < trade.exitIndex) {
      const e20 = analysis.ema20[i];
      const m20 = analysis.ma20[i];
      const m = analysis.macdLine[i];
      const s = analysis.signalLine[i];
      if (isLong) {
        const brokeEma20 = e20 != null && bar.c < e20 * 0.992;
        const ema20BelowMa = e20 != null && m20 != null && e20 < m20;
        const macdBothBelowZero = m != null && s != null && m < 0 && s < 0;
        // Respect user's rule: above-zero MACD death cross alone is NOT a sell trigger; require Dual-MA break (EMA20 < MA20 or dual-below-zero)
        if (brokeEma20 && (ema20BelowMa || macdBothBelowZero) && r < -2.5) {
          firstStopSignalBar = {
            idx: i,
            label: bar.label,
            price: bar.c,
            retPct: r,
            reason: macdBothBelowZero
              ? "跌破 EMA20 且 MACD 双线落入零轴下方空头区"
              : "跌破 EMA20 且 EMA20 下穿 MA20 走弱",
          };
        }
      } else {
        const reclaimedEma20 = e20 != null && bar.c > e20 * 1.008;
        const ema20AboveMa = e20 != null && m20 != null && e20 > m20;
        const macdBothAboveZero = m != null && s != null && m > 0 && s > 0;
        if (reclaimedEma20 && (ema20AboveMa || macdBothAboveZero) && r < -2.5) {
          firstStopSignalBar = {
            idx: i,
            label: bar.label,
            price: bar.c,
            retPct: r,
            reason: macdBothAboveZero
              ? "收复 EMA20 且 MACD 双线回到零轴上方多头区"
              : "收复 EMA20 且 EMA20 上穿 MA20 转强",
          };
        }
      }
    }
  }

  // ==========================
  // 3. EXIT & RISK CONTROL DIAGNOSIS (Strictly enforcing: 零轴上方不要轻易卖出!)
  // ==========================
  // Case A: Big loss / failure to cut loss
  if (trade.returnPct <= -7 || maePct <= -10) {
    exitScore -= 24;
    issueTags.push("missed-stop-loss");
    if (firstStopSignalBar) {
      exitNotes.push(
        `在 ${firstStopSignalBar.label}（${fmtPrice(firstStopSignalBar.price)}）已出现${firstStopSignalBar.reason}（当时仅亏 ${fmtPct(firstStopSignalBar.retPct)}），未及时止损导致最终扩大至 ${fmtPct(trade.returnPct)}`,
      );
    } else {
      exitNotes.push(
        `单笔回撤偏大（最大浮亏 ${fmtPct(maePct)}，最终 ${fmtPct(trade.returnPct)}），缺乏明确的 EMA20/前低止损纪律`,
      );
    }
  } else if (trade.returnPct < 0 && trade.returnPct > -5.5 && !trade.isOpenAtEnd) {
    exitScore += 14;
    exitNotes.push(`止损果断（控制在 ${fmtPct(trade.returnPct)}），有效保护了本金`);
  }

  // Case B: Profit giveback (rollercoaster)
  if (mfePct >= 10 && trade.returnPct <= mfePct * 0.3) {
    exitScore -= 18;
    issueTags.push("profit-giveback");
    exitNotes.push(
      `盈利大幅回吐：${analysis.bars[mfeIdx].label} 盘中浮盈曾达 ${fmtPct(mfePct)}，但最终仅收 ${fmtPct(trade.returnPct)}，在双均线结构破坏后未及时锁盈`,
    );
  }

  // Case C: Check exit alignment with Dual-MA & User's Core Rule ("零轴上方不要轻易卖出，即使出现死叉")
  if (!trade.isOpenAtEnd) {
    const futureEnd = Math.min(analysis.bars.length - 1, trade.exitIndex + 15);
    let postExitFavorablePct = 0;
    for (let k = trade.exitIndex + 1; k <= futureEnd; k += 1) {
      const move = isLong
        ? ((analysis.bars[k].c - trade.exitPrice) / trade.exitPrice) * 100
        : ((trade.exitPrice - analysis.bars[k].c) / trade.exitPrice) * 100;
      if (move > postExitFavorablePct) postExitFavorablePct = move;
    }

    if (isLong) {
      const macdBothAboveZeroAtExit = exitSnap.macdZeroZone === "both-above-zero";
      const macdDeathAtExit = exitSnap.macdCross === "death" || exitSnap.macdCross === "below";
      const maBullIntactAtExit = exitSnap.maAlignment === "bull";

      // User's #1 MACD rule: DO NOT sell lightly when DIF & DEA are both above zero, even on death cross!
      if (
        macdBothAboveZeroAtExit &&
        maBullIntactAtExit &&
        trade.returnPct >= -2 &&
        (postExitFavorablePct >= 8 || macdDeathAtExit)
      ) {
        exitScore -= 16;
        issueTags.push("macd-above-zero-early-sell");
        if (macdDeathAtExit) {
          exitNotes.push(
            `零轴上方被死叉洗出：离场时 DIF(${exitSnap.macd}) 与 DEA(${exitSnap.signal}) 均在零轴上方且均线多头排列，零轴上方死叉大概率只是上涨途中的短期调整，大趋势未坏不宜轻易卖出${
              postExitFavorablePct >= 5 ? `（卖后 15 根内继续走高 ${fmtPct(postExitFavorablePct)}）` : ""
            }`,
          );
        } else {
          exitNotes.push(
            `零轴上方过早卖出：离场时 DIF 与 DEA 均稳居零轴上方（强势进攻市场）且均线多头完好，卖后 15 根 K 线继续上涨 ${fmtPct(postExitFavorablePct)}`,
          );
        }
      } else if (
        trade.returnPct > 0 &&
        exitSnap.tocState === "bull" &&
        (exitSnap.closeVsEma20Pct ?? -1) > 0 &&
        postExitFavorablePct >= 12
      ) {
        exitScore -= 10;
        issueTags.push("early-exit");
        exitNotes.push(
          `偏早下车：离场时股价仍在 EMA20 上方且大趋势未破，随后 15 根 K 线继续上行 ${fmtPct(postExitFavorablePct)}`,
        );
      } else if (
        trade.returnPct >= 5 &&
        ((exitSnap.closeVsEma20Pct ?? 0) <= 0.5 || exitSnap.macdZeroZone !== "both-above-zero")
      ) {
        exitScore += 14;
        exitNotes.push("出场贴合双均线与零轴节奏，在趋势转弱时顺利落袋为安");
      }
    } else {
      const macdBothBelowZeroAtExit = exitSnap.macdZeroZone === "both-below-zero";
      const downTrendIntactAtExit =
        exitSnap.tocState === "bear" &&
        (exitSnap.closeVsEma20Pct ?? 1) < 0 &&
        macdBothBelowZeroAtExit;
      if (trade.returnPct > 0 && downTrendIntactAtExit && postExitFavorablePct >= 12) {
        exitScore -= 10;
        issueTags.push("early-exit");
        exitNotes.push(
          `空单偏早平仓：离场时仍受压于 EMA20 下方且 MACD 双线仍在零轴下方空头区，随后继续下探 ${fmtPct(postExitFavorablePct)}`,
        );
      } else if (
        trade.returnPct >= 5 &&
        ((exitSnap.closeVsEma20Pct ?? 0) >= -0.5 || exitSnap.macdCross === "golden" || exitSnap.macdCross === "above")
      ) {
        exitScore += 14;
        exitNotes.push("空单止盈果断（反抽收复 EMA20 或快线拐头上穿时及时回补）");
      }
    }
  } else {
    exitNotes.push("回放结束时仍处于持仓状态，按收盘市价结算");
  }

  entryScore = Math.max(15, Math.min(100, Math.round(entryScore)));
  exitScore = Math.max(15, Math.min(100, Math.round(exitScore)));

  // ==========================
  // 4. VERDICT CLASSIFICATION (Process × Outcome 2×2 Matrix!)
  // ==========================
  const hasSeriousEntryFlaw =
    entryScore < 55 ||
    issueTags.includes("counter-trend-long") ||
    issueTags.includes("counter-trend-short") ||
    issueTags.includes("chase-overextended") ||
    issueTags.includes("short-oversold-bottom") ||
    issueTags.includes("macd-top-div-chase") ||
    issueTags.includes("macd-bottom-div-short") ||
    issueTags.includes("macd-above-zero-death-short");

  let verdict: TradeVerdict;
  let verdictLabel: string;

  if (trade.returnPct >= 0) {
    if (hasSeriousEntryFlaw) {
      verdict = "lucky-win";
      verdictLabel = "虽赚钱但不应介入";
    } else {
      verdict = "good-win";
      verdictLabel = "标准好单";
    }
  } else {
    if (!hasSeriousEntryFlaw && trade.returnPct > -6 && !issueTags.includes("missed-stop-loss")) {
      verdict = "disciplined-loss";
      verdictLabel = "合规试错止损";
    } else {
      verdict = "mistake-loss";
      verdictLabel = "失误亏损";
    }
  }

  // Targeted 1-sentence actionable suggestion for this trade
  let suggestion: string;
  if (verdict === "lucky-win") {
    suggestion = isLong
      ? `虽然本笔盈利 ${fmtPct(trade.returnPct)}，但 ${trade.entryLabel} 并非合格买点（${mistakes[0] ?? "违背双均线与 MACD 零轴趋势规则"}）。下次请等股价站回 EMA20、且尽量配合 DIF/DEA 上行或金叉确认后再介入，避免把运气当能力。`
      : `虽然本笔空单盈利 ${fmtPct(trade.returnPct)}，但 ${trade.entryLabel} 并非理想空点（${mistakes[0] ?? "违背双均线与 MACD 零轴趋势规则"}）。牢记：零轴上方双线为正代表多头大趋势，切勿仅凭零轴上死叉就逆势做空。`;
  } else if (verdict === "mistake-loss") {
    if (hasSeriousEntryFlaw) {
      suggestion = `亏损根因在「入场点失误」：${mistakes[0] ?? "逆势介入"}。严格遵守「${
        isLong
          ? "双均线站稳 EMA20 + MACD 避免在双负死叉防御区接飞刀"
          : "双均线破位 EMA20 + MACD 双线零轴下顺势空（零轴上不逆势空）"
      }」可从源头避开此类亏损。`;
    } else {
      suggestion = `入场逻辑尚可，但亏损根因在「风控出场拖延」：${exitNotes[0] ?? "未及时止损"}。建议入场即预设双均线破位或固定 -5% 为止损底线。`;
    }
  } else if (verdict === "disciplined-loss") {
    suggestion = `这是一笔「做对了过程但行情未配合」的正常止损（${fmtPct(trade.returnPct)}），系统内可完全接受，保持同样纪律即可。`;
  } else {
    suggestion = issueTags.includes("macd-above-zero-early-sell")
      ? `入场质量优秀，但需牢记 MACD 铁律：DIF 与 DEA 双双在零轴上方时大趋势仍在上涨，哪怕出现死叉也多为短期调整，不要轻易卖出，耐心拿住主升段！`
      : exitNotes.length > 0 && issueTags.includes("early-exit")
        ? `入场质量优秀，大趋势未破坏前可适当多给一点耐心，避免在主升/主跌中途过早下车。`
        : `这笔交易兼顾了双均线结构、MACD 零轴与快慢线节奏，执行非常标准！`;
  }

  return {
    id: trade.id,
    tradeNumber,
    side: trade.side,
    isOpenAtEnd: trade.isOpenAtEnd,
    entryTime: trade.entryTime,
    exitTime: trade.exitTime,
    entryIndex: trade.entryIndex,
    entryLabel: trade.entryLabel,
    entryPrice: trade.entryPrice,
    exitIndex: trade.exitIndex,
    exitLabel: trade.exitLabel,
    exitPrice: trade.exitPrice,
    barsHeld: Math.max(0, trade.exitIndex - trade.entryIndex),
    returnPct: round2(trade.returnPct),
    mfePct: round2(mfePct),
    mfeLabel: analysis.bars[mfeIdx]?.label ?? trade.entryLabel,
    maePct: round2(maePct),
    maeLabel: analysis.bars[maeIdx]?.label ?? trade.entryLabel,
    entryScore,
    exitScore,
    verdict,
    verdictLabel,
    entrySnapshot: entrySnap,
    exitSnapshot: exitSnap,
    positives,
    mistakes,
    exitNotes,
    suggestion,
    issueTags,
  };
}

const ISSUE_TAG_ADVICE: Record<TradeIssueTag, string> = {
  "counter-trend-long":
    "杜绝空头防御区硬抄底：当 EMA20 < EMA60 且 MACD 双线在零轴下方（弱势防御市场）时，宁可错过反弹也要等重新站稳 EMA20 + 快线上穿确认再做多。",
  "counter-trend-short":
    "不做逆势摸顶空单：多头排列且股价稳居 EMA20 上方时不要猜顶，等双均线破位且 MACD 转弱后再顺势做空。",
  "chase-overextended":
    "拒绝高乖离追涨：股价偏离 EMA20 超过 8% 或 DIFF(120) 高于 +45% 时，耐心等回踩 EMA20/MA20 附近再寻找二次买点。",
  "short-oversold-bottom":
    "避免地板追空：股价大幅偏离 EMA20 下方（<-8%）或 DIFF(120) 低于 -35% 时，等反抽 EMA20 受阻再空，防暴力反弹打损。",
  "macd-against-entry":
    "遵守 MACD 零轴与快慢线原则：双线零轴上为多头进攻思维、双线零轴下为空头防御思维、一正一负趋势未定不作参考，顺大趋势并配合快慢线方向出手。",
  "macd-top-div-chase":
    "警惕 MACD 高位顶背离：股价创新高而快线 DIF 走低提示上涨滞涨，此时避免追高，优先防守。",
  "macd-bottom-div-short":
    "警惕 MACD 低位底背离：股价新低而快线 DIF 抬高说明下跌动能衰竭，应逐步锁定空单利润而非继续追空。",
  "macd-above-zero-early-sell":
    "牢记核心铁律——零轴上方不要轻易卖出！只要 DIF 和 DEA 两个数值均为正（零轴上方），哪怕出现死叉也多为多头大趋势内的短期调整，别被轻易洗下车。",
  "macd-above-zero-death-short":
    "零轴上方死叉≠做空信号：DIF 与 DEA 双双在零轴上方代表大趋势仍处强势多头，零轴上死叉仅提示短期防御/震荡，不要轻易逆大趋势做空。",
  "deduction-pressure":
    "善用抵扣价判断均线方向：价格仍在 MA20 抵扣价下方且 EMA20 < MA20 时，均线短期仍向下压制，等站上抵扣价再出手胜率更高。",
  "missed-stop-loss":
    "严守硬止损底线：多单跌破 EMA20 且均线结构走弱（EMA20 < MA20 或双线跌落零轴下方，或浮亏触及 -5%）立即止损，坚决杜绝把小亏扛成大亏。",
  "profit-giveback":
    "建立移动锁盈机制：单笔浮盈超过 +10% 后，当双均线结构破坏或 DIF/DEA 跌穿零轴时及时锁定利润，防止利润大幅坐过山车。",
  "early-exit":
    "学会让趋势利润奔跑：双线稳居零轴同侧且均线多头/空头结构未破坏时，不必因单根小波动过早离场。",
};

export const ISSUE_TAG_LABELS: Record<TradeIssueTag, string> = {
  "counter-trend-long": "空头逆势抄底",
  "counter-trend-short": "多头逆势摸顶",
  "chase-overextended": "高乖离追涨",
  "short-oversold-bottom": "超跌地板追空",
  "macd-against-entry": "违背 MACD 零轴/快慢线",
  "macd-top-div-chase": "顶背离追多",
  "macd-bottom-div-short": "底背离追空",
  "macd-above-zero-early-sell": "零轴上方过早卖出",
  "macd-above-zero-death-short": "零轴上死叉逆势做空",
  "deduction-pressure": "抵扣价压制过早介入",
  "missed-stop-loss": "破位未止损扛单",
  "profit-giveback": "大幅浮盈回吐",
  "early-exit": "趋势未破过早下车",
};

/**
 * Generate a comprehensive Dual-MA + MACD coaching review for an entire replay session.
 */
export function buildReplaySessionReview(
  analysis: DualMaAnalysis,
  currentIdx: number,
  closedTrades: ReplayClosedTrade[],
  openPositions: ReplayOpenPositions,
  stats: ReplayStats,
): ReplaySessionReview {
  const safeIdx = Math.max(0, Math.min(analysis.bars.length - 1, currentIdx));
  const currentBar = analysis.bars[safeIdx];

  const allTrades: ReviewTradeInput[] = closedTrades.map((t) => ({
    id: t.id,
    side: t.side,
    isOpenAtEnd: false,
    entryIndex: t.entryIndex,
    entryTime: t.entryTime,
    exitTime: t.exitTime,
    entryLabel: t.entryLabel,
    entryPrice: t.entryPrice,
    exitIndex: t.exitIndex,
    exitLabel: t.exitLabel,
    exitPrice: t.exitPrice,
    returnPct: t.returnPct,
  }));

  if (currentBar) {
    for (const pos of [openPositions.long, openPositions.short]) {
      if (!pos) continue;
      allTrades.push({
        id: `open-${pos.side}-${pos.entryIndex}`,
        side: pos.side,
        isOpenAtEnd: true,
        entryIndex: pos.entryIndex,
        entryTime: pos.entryTime,
        exitTime: currentBar.time,
        entryLabel: pos.entryLabel,
        entryPrice: pos.entryPrice,
        exitIndex: safeIdx,
        exitLabel: currentBar.label,
        exitPrice: currentBar.c,
        returnPct: computePositionReturnPct(pos, currentBar.c),
      });
    }
  }

  allTrades.sort((a, b) => a.entryIndex - b.entryIndex);

  if (allTrades.length === 0) {
    return {
      overallScore: 60,
      grade: "C",
      headline: "本次回放全程观望，未触发模拟买卖记录",
      summaryParagraph: `该波段持股不动收益为 ${fmtPct(stats.buyAndHoldPct ?? 0)}。观望虽然避免了回撤，但复盘训练的核心是验证你的双均线与 MACD 进出场判断，建议下次遇到均线密集、站上 EMA20 或 MACD 金叉/死叉共振时果断试仓。`,
      entryDisciplineScore: 60,
      riskControlScore: 70,
      goodWinCount: 0,
      luckyWinCount: 0,
      disciplinedLossCount: 0,
      mistakeLossCount: 0,
      strengths: ["保持了耐心观望，没有盲目频繁出手。"],
      problemSpots: [],
      recommendations: [
        "多单关注：收盘站上 EMA20 + EMA20 > MA20 + MACD 零轴上金叉或底背离企稳。",
        "空单关注：收盘跌破 EMA20 + EMA20 < MA20 + MACD 死叉或高位顶背离破位。",
        "每次出手前先扫一眼 DIFF(120) 与均线排列，确保顺势且不追极端乖离。",
      ],
      tradeDiagnoses: [],
      topIssueTags: [],
    };
  }

  const diagnoses = allTrades.map((t, i) => diagnoseSingleTrade(analysis, i + 1, t));

  const goodWinCount = diagnoses.filter((d) => d.verdict === "good-win").length;
  const luckyWinCount = diagnoses.filter((d) => d.verdict === "lucky-win").length;
  const disciplinedLossCount = diagnoses.filter((d) => d.verdict === "disciplined-loss").length;
  const mistakeLossCount = diagnoses.filter((d) => d.verdict === "mistake-loss").length;

  const entryDisciplineScore = Math.round(
    diagnoses.reduce((acc, d) => acc + d.entryScore, 0) / diagnoses.length,
  );
  const riskControlScore = Math.round(
    diagnoses.reduce((acc, d) => acc + d.exitScore, 0) / diagnoses.length,
  );

  // Relative performance component (25% weight): reward beating buy-and-hold & low drawdown
  const excess = stats.excessReturnPct ?? stats.totalReturnPct;
  const perfScore = Math.max(
    20,
    Math.min(100, Math.round(62 + excess * 0.9 - Math.max(0, stats.maxDrawdownPct - 10) * 0.8)),
  );
  // Penalize lucky-wins explicitly so discipline always matters more than random luck
  const luckyPenalty = Math.min(15, luckyWinCount * 5);
  const overallScore = Math.max(
    15,
    Math.min(
      100,
      Math.round(entryDisciplineScore * 0.42 + riskControlScore * 0.33 + perfScore * 0.25 - luckyPenalty),
    ),
  );

  const grade: ReplaySessionReview["grade"] =
    overallScore >= 88
      ? "S"
      : overallScore >= 78
        ? "A"
        : overallScore >= 66
          ? "B"
          : overallScore >= 52
            ? "C"
            : "D";

  // Build strengths list
  const strengths: string[] = [];
  for (const d of diagnoses) {
    if (d.verdict === "good-win") {
      strengths.push(
        `第 ${d.tradeNumber} 笔（${d.entryLabel} ${d.side === "long" ? "做多" : "做空"}，${fmtPct(d.returnPct)}）：${
          d.positives[0] ?? "趋势与 MACD 共振良好，执行标准"
        }。`,
      );
    } else if (d.verdict === "disciplined-loss") {
      strengths.push(
        `第 ${d.tradeNumber} 笔（${d.entryLabel} ${d.side === "long" ? "做多" : "做空"}，${fmtPct(d.returnPct)}）：入场符合系统原则且止损果断，是高质量的风控执行。`,
      );
    }
  }
  if ((stats.excessReturnPct ?? 0) > 2) {
    strengths.push(
      `本次操作跑赢持股不动基准 ${fmtPct(stats.excessReturnPct!)}，且最大回撤控制在 -${stats.maxDrawdownPct.toFixed(2)}%。`,
    );
  }
  if (strengths.length === 0) {
    strengths.push("完成了完整波段实战并留下逐笔操作记录，为后续针对性纠偏提供了明确样本。");
  }

  // Build concrete Problem Spots (explicitly calling out lucky-wins + loss root causes + givebacks!)
  const problemSpots: ReplayProblemSpot[] = [];
  for (const d of diagnoses) {
    if (d.verdict === "lucky-win") {
      problemSpots.push({
        tradeNumber: d.tradeNumber,
        side: d.side,
        barLabel: d.entryLabel,
        price: d.entryPrice,
        returnPct: d.returnPct,
        kind: "lucky-win",
        badge: "虽赚钱但不应介入",
        title: `第 ${d.tradeNumber} 笔 · ${d.entryLabel} ${d.side === "long" ? "买入做多" : "卖出做空"}（${fmtPrice(d.entryPrice)}，最终 ${fmtPct(d.returnPct)}）`,
        reason: d.mistakes.join("；") || "入场位置违背双均线与 MACD 共振规则，属于侥幸获利。",
        advice: d.suggestion,
      });
    } else if (d.verdict === "mistake-loss") {
      const entryDriven = d.mistakes.length > 0 && d.entryScore < 60;
      problemSpots.push({
        tradeNumber: d.tradeNumber,
        side: d.side,
        barLabel: entryDriven ? d.entryLabel : d.exitLabel,
        price: entryDriven ? d.entryPrice : d.exitPrice,
        returnPct: d.returnPct,
        kind: entryDriven ? "loss-entry" : "loss-exit",
        badge: entryDriven ? "亏损根因：入场失误" : "亏损根因：止损拖延",
        title: `第 ${d.tradeNumber} 笔 · ${d.entryLabel} → ${d.exitLabel}（${d.side === "long" ? "做多" : "做空"}，亏 ${fmtPct(d.returnPct)}）`,
        reason: [
          ...d.mistakes,
          ...d.exitNotes.filter((n) => n.includes("止损") || n.includes("回撤") || n.includes("回吐")),
        ].join("；") || "趋势与动能均不支持该笔持仓，未及时纠偏。",
        advice: d.suggestion,
      });
    } else if (d.issueTags.includes("macd-above-zero-early-sell")) {
      problemSpots.push({
        tradeNumber: d.tradeNumber,
        side: d.side,
        barLabel: d.exitLabel,
        price: d.exitPrice,
        returnPct: d.returnPct,
        kind: "giveback",
        badge: "零轴上方过早卖出",
        title: `第 ${d.tradeNumber} 笔 · ${d.exitLabel} 在 MACD 双线零轴上方卖出（${fmtPrice(d.exitPrice)}，收益 ${fmtPct(d.returnPct)}）`,
        reason:
          d.exitNotes.find((n) => n.includes("零轴上方")) ??
          "DIF 与 DEA 双双位于零轴上方（多头大趋势进攻区），即便短期死叉也不宜轻易交出筹码。",
        advice: "在零轴上方不要轻易卖出，即使出现死叉也多为多头大趋势中的短期调整，耐心等待大趋势真正破坏再离场。",
      });
    } else if (d.issueTags.includes("profit-giveback")) {
      problemSpots.push({
        tradeNumber: d.tradeNumber,
        side: d.side,
        barLabel: d.mfeLabel,
        price: d.exitPrice,
        returnPct: d.returnPct,
        kind: "giveback",
        badge: "大幅浮盈回吐",
        title: `第 ${d.tradeNumber} 笔 · 浮盈曾达 ${fmtPct(d.mfePct)}（${d.mfeLabel}）回吐至 ${fmtPct(d.returnPct)}`,
        reason: d.exitNotes.find((n) => n.includes("回吐")) ?? "趋势走弱后未及时锁定利润。",
        advice: "单笔浮盈超过 +10% 后，可将收盘跌破 EMA20 或 MACD 死叉设为移动止盈线。",
      });
    }
  }

  // Aggregate recurring issue tags -> systematic recommendations
  const tagCounts = new Map<TradeIssueTag, number>();
  for (const d of diagnoses) {
    for (const tag of d.issueTags) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }
  const topIssueTags = [...tagCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([tag]) => tag);

  const recommendations: string[] = [];
  for (const tag of topIssueTags.slice(0, 4)) {
    recommendations.push(ISSUE_TAG_ADVICE[tag]);
  }
  if (recommendations.length < 2) {
    if (goodWinCount > 0) {
      recommendations.push(
        "继续坚持「EMA20/EMA60 顺势 + MACD 动能共振」的核心买点，并固定用 EMA20 破位或 MACD 反向交叉作为防守线。",
      );
    }
    recommendations.push(
      "每次开仓前快速核对三要素：① 均线排列与收盘是否在 EMA20 同侧；② MACD 处于金叉/死叉还是背离区；③ DIFF(120) 是否已经极端偏离。",
    );
  }

  // Craft sharp headline & systematic summary paragraph
  let headline: string;
  if (luckyWinCount > 0 && mistakeLossCount === 0 && stats.totalReturnPct >= 0) {
    headline = `虽然总收益 ${fmtPct(stats.totalReturnPct)}，但有 ${luckyWinCount} 笔属于「不该买的侥幸盈利」`;
  } else if (goodWinCount >= 1 && luckyWinCount === 0 && mistakeLossCount === 0) {
    headline = `执行非常扎实！${goodWinCount} 笔标准好单，总收益 ${fmtPct(stats.totalReturnPct)}（${
      (stats.excessReturnPct ?? 0) >= 0 ? `跑赢基准 ${fmtPct(stats.excessReturnPct!)}` : `跑输基准 ${fmtPct(stats.excessReturnPct!)}`
    }）`;
  } else if (mistakeLossCount > 0) {
    headline = `发现 ${mistakeLossCount} 笔系统性失误亏损${
      luckyWinCount > 0 ? `与 ${luckyWinCount} 笔侥幸盈利` : ""
    }，重点修正「${ISSUE_TAG_LABELS[topIssueTags[0]] ?? "进出场纪律"}」`;
  } else {
    headline = `完成 ${diagnoses.length} 笔训练，总收益 ${fmtPct(stats.totalReturnPct)}，系统纪律评分 ${overallScore} 分`;
  }

  const parts: string[] = [
    `本次共完成 ${diagnoses.length} 笔模拟操作（标准好单 ${goodWinCount} 笔、侥幸盈利 ${luckyWinCount} 笔、合规止损 ${disciplinedLossCount} 笔、失误亏损 ${mistakeLossCount} 笔），总收益 ${fmtPct(stats.totalReturnPct)}，同期持股不动基准为 ${fmtPct(stats.buyAndHoldPct ?? 0)}（${
      (stats.excessReturnPct ?? 0) >= 0 ? "跑赢" : "跑输"
    } ${fmtPct(stats.excessReturnPct ?? 0)}），最大回撤 -${stats.maxDrawdownPct.toFixed(2)}%。`,
  ];
  if (luckyWinCount > 0) {
    parts.push(
      `需要特别警惕：有 ${luckyWinCount} 笔虽然最终盈利，但入场时违背了双均线或 MACD 原则，长期重复这类位置大概率会回吐利润。`,
    );
  }
  if (mistakeLossCount > 0 && topIssueTags.length > 0) {
    parts.push(
      `亏损主要集中在「${topIssueTags
        .slice(0, 2)
        .map((t) => ISSUE_TAG_LABELS[t])
        .join("、")}」，建议结合下方逐笔复盘重点对照当时 K 线与 MACD 状态。`,
    );
  }

  return {
    overallScore,
    grade,
    headline,
    summaryParagraph: parts.join(" "),
    entryDisciplineScore,
    riskControlScore,
    goodWinCount,
    luckyWinCount,
    disciplinedLossCount,
    mistakeLossCount,
    strengths,
    problemSpots,
    recommendations,
    tradeDiagnoses: diagnoses,
    topIssueTags,
  };
}
