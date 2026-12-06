import type { Zone } from "@/lib/brief";
import type {
  ClosingAuctionFlow,
  DailyVolumeProfile,
  DailyWatchBar,
  IntradaySessionSegment,
} from "@/lib/volume-profile-core";

export type KeyLevelSummary = {
  low: number;
  high: number;
  strength: string;
  note: string;
  priceDiff: number;
  distancePct: number; // positive: % distance from reference price to nearest edge
};

export type AnchorLevelContext = {
  refPrice: number;
  insideZone: { role: "支撑" | "压力"; low: number; high: number; strength: string } | null;
  nearestSupport: KeyLevelSummary | null;
  nearestResistance: KeyLevelSummary | null;
};

export type SupportResistanceContext = {
  supports: KeyLevelSummary[];
  resistances: KeyLevelSummary[];
  insideZone: { role: "支撑" | "压力"; low: number; high: number; strength: string } | null;
  nearestSupport: KeyLevelSummary | null;
  nearestResistance: KeyLevelSummary | null;
  aroundOpen: AnchorLevelContext;
  aroundClose: AnchorLevelContext;
  testedResistance: boolean;
  piercedResistance: boolean;
  brokeResistance: boolean;
  testedSupport: boolean;
  piercedSupport: boolean;
  brokeSupport: boolean;
};

export type MultiDayTrendSummary = {
  days: number;
  cumReturnPct: number;
  avgVolume: number;
  volumeRatioPct: number | null; // vs prior period
  upDays: number;
  downDays: number;
  pocShift: "上移" | "下移" | "走平" | "暂无";
  volumePriceRelation: string;
};

export type VolumeProfileDenseLevel = {
  low: number;
  high: number;
  mid: number;
  volume: number;
  sharePct: number;
  isPoc: boolean;
};

export type StockFundamentalsInput = {
  companyName?: string;
  pe?: string;
  value2026?: string;
  value2027?: string;
  siteComment?: string;
};

export type StockFundamentalsContext = {
  companyName: string;
  pe: number | null;
  value2026: string;
  value2026Status: string | null;
  value2027: string;
  value2027Status: string | null;
  siteComment: string;
};

export type CompanyNewsItem = {
  date: string;
  source: string;
  headline: string;
  headlineZh?: string;
  summary: string;
  url: string;
};

export type AiCommentaryInputPayload = {
  ticker: string;
  date: string;
  day: {
    o: number;
    h: number;
    l: number;
    c: number;
    prevClose: number | null;
    gapPct: number | null;
    changePct: number;
    amplitudePct: number;
    upperShadowPct: number;
    lowerShadowPct: number;
    bodyPct: number;
    closePositionPct: number; // 0% = low of day, 100% = high of day
    intradayPattern: string;
    volume: number;
    volumeDisplay: string;
    rvol5d: number | null; // day volume / prior 5d avg volume
    dollarTurnover: number;
    dollarTurnoverDisplay: string;
    pocPrice: number | null;
    pocLow: number | null;
    pocHigh: number | null;
    pocSharePct: number | null;
    closeVsPocPct: number | null;
    vwapClose: number | null;
    closeVsVwapPct: number | null;
    morningVol: number;
    middayVol: number;
    closingVol: number;
    morningPoc: number | null;
    middayPoc: number | null;
    afternoonPoc: number | null;
  };
  levels: SupportResistanceContext;
  fundamentals?: StockFundamentalsContext | null;
  news?: CompanyNewsItem[];
  volumeProfileTop5: VolumeProfileDenseLevel[];
  trend3d: MultiDayTrendSummary;
  trend5d: MultiDayTrendSummary;
  sessions?: Array<{
    name: string;
    timeRange: string;
    volume: number;
    sharePct: number;
    topPrices: number[];
  }>;
  auction?: {
    avgPrice: number;
    totalAmount: number;
    totalAmountDisplay: string;
    totalVolume: number;
    shareOfDayPct: number | null; // share of day dollar turnover
    shareOfDayVolumePct: number | null; // share of day total share volume
    netFlow: number;
    netFlowDisplay: string;
    netFlowRatioPct: number;
    direction: "inflow" | "outflow" | "balanced";
    barCount: number;
  } | null;
};

export type AiCommentarySections = {
  supportResistance: string;
  institutionalPoc: string;
  volumePriceTrend: string;
  nextDayWatch: string;
};

export type AiCommentaryResponse = {
  version: number;
  ticker: string;
  date: string;
  provider: "llm" | "quant";
  providerLabel: string;
  modelName: string;
  cached: boolean;
  fallbackReason?: string | null;
  generatedAt: string;
  charCount: number;
  sections: AiCommentarySections;
  referencedNews?: CompanyNewsItem[];
  snapshot: {
    nearestSupportLabel: string;
    nearestResistanceLabel: string;
    dayChangePct: number;
    return3dPct: number;
    return5dPct: number;
    rvol5d: number | null;
    pocPrice: number | null;
    vwapClose: number | null;
    pe: number | null;
    valuationLabel: string | null;
    newsCount: number;
    auctionDirection: "inflow" | "outflow" | "balanced" | null;
    auctionNetFlow: number | null;
    auctionSharePct: number | null;
  };
};

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function fmtPrice(v: number): string {
  return `$${v.toFixed(2)}`;
}

function fmtUsd(v: number): string {
  const abs = Math.abs(v);
  if (abs >= 1e8) return `$${(abs / 1e8).toFixed(2)}亿`;
  if (abs >= 1e4) return `$${(abs / 1e4).toFixed(1)}万`;
  return `$${Math.round(abs)}`;
}

export function fmtShareVol(v: number): string {
  const abs = Math.abs(v);
  if (abs >= 1e8) return `${(abs / 1e8).toFixed(2)}亿股`;
  if (abs >= 1e4) return `${(abs / 1e4).toFixed(1)}万股`;
  return `${Math.round(abs)}股`;
}

export function fmtSignedUsdDisplay(v: number): string {
  return `${v >= 0 ? "+" : "-"}${fmtUsd(v)}`;
}

export function fmtUnsignedUsdDisplay(v: number): string {
  return fmtUsd(v);
}

function fmtSignedPct(v: number): string {
  return `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`;
}

export function buildLevelsSignature(support: Zone[], resistance: Zone[]): string {
  const pack = (list: Zone[]) =>
    list.map((z) => `${z.low}-${z.high}:${z.strength}`).join(",");
  return `S[${pack(support)}]|R[${pack(resistance)}]`;
}

type NormalizedZone = {
  low: number;
  high: number;
  strength: string;
  note: string;
  declaredRole: "支撑" | "压力";
};

function computeAnchorLevels(allZones: NormalizedZone[], refPrice: number): AnchorLevelContext {
  let insideZone: AnchorLevelContext["insideZone"] = null;
  const supports: KeyLevelSummary[] = [];
  const resistances: KeyLevelSummary[] = [];

  for (const z of allZones) {
    if (refPrice >= z.low && refPrice <= z.high) {
      const span = z.high - z.low;
      if (!insideZone || span < insideZone.high - insideZone.low) {
        insideZone = { role: z.declaredRole, low: z.low, high: z.high, strength: z.strength };
      }
      const entry: KeyLevelSummary = {
        low: z.low,
        high: z.high,
        strength: z.strength,
        note: z.note,
        priceDiff: 0,
        distancePct: 0,
      };
      if (z.declaredRole === "支撑") supports.push(entry);
      else resistances.push(entry);
    } else if (refPrice > z.high) {
      const diff = round2(refPrice - z.high);
      supports.push({
        low: z.low,
        high: z.high,
        strength: z.strength,
        note: z.note,
        priceDiff: diff,
        distancePct: refPrice > 0 ? round2((diff / refPrice) * 100) : 0,
      });
    } else {
      const diff = round2(z.low - refPrice);
      resistances.push({
        low: z.low,
        high: z.high,
        strength: z.strength,
        note: z.note,
        priceDiff: diff,
        distancePct: refPrice > 0 ? round2((diff / refPrice) * 100) : 0,
      });
    }
  }

  supports.sort((a, b) => a.distancePct - b.distancePct || b.high - a.high);
  resistances.sort((a, b) => a.distancePct - b.distancePct || a.low - b.low);

  return {
    refPrice: round2(refPrice),
    insideZone,
    nearestSupport: supports[0] ?? null,
    nearestResistance: resistances[0] ?? null,
  };
}

export function analyzeSupportResistance(
  support: Zone[],
  resistance: Zone[],
  bar: DailyWatchBar,
): SupportResistanceContext {
  const allZones: NormalizedZone[] = [
    ...support.map((z) => ({ ...z, declaredRole: "支撑" as const })),
    ...resistance.map((z) => ({ ...z, declaredRole: "压力" as const })),
  ]
    .map((z) => ({
      low: Number(z.low),
      high: Number(z.high),
      strength: z.strength || "",
      note: z.note || "",
      declaredRole: z.declaredRole,
    }))
    .filter((z) => Number.isFinite(z.low) && Number.isFinite(z.high) && z.high >= z.low);

  const close = bar.c;
  const aroundOpen = computeAnchorLevels(allZones, bar.o);
  const aroundClose = computeAnchorLevels(allZones, close);

  const supports: KeyLevelSummary[] = [];
  const resistances: KeyLevelSummary[] = [];
  for (const z of allZones) {
    if (close >= z.low && close <= z.high) {
      const entry: KeyLevelSummary = {
        low: z.low,
        high: z.high,
        strength: z.strength,
        note: z.note,
        priceDiff: 0,
        distancePct: 0,
      };
      if (z.declaredRole === "支撑") supports.push(entry);
      else resistances.push(entry);
    } else if (close > z.high) {
      const diff = round2(close - z.high);
      supports.push({
        low: z.low,
        high: z.high,
        strength: z.strength,
        note: z.note,
        priceDiff: diff,
        distancePct: close > 0 ? round2((diff / close) * 100) : 0,
      });
    } else {
      const diff = round2(z.low - close);
      resistances.push({
        low: z.low,
        high: z.high,
        strength: z.strength,
        note: z.note,
        priceDiff: diff,
        distancePct: close > 0 ? round2((diff / close) * 100) : 0,
      });
    }
  }
  supports.sort((a, b) => a.distancePct - b.distancePct || b.high - a.high);
  resistances.sort((a, b) => a.distancePct - b.distancePct || a.low - b.low);

  const nearestSupport = aroundClose.nearestSupport;
  const nearestResistance = aroundClose.nearestResistance;

  const testedResistance = Boolean(nearestResistance && bar.h >= nearestResistance.low * 0.996);
  const piercedResistance = Boolean(nearestResistance && bar.h > nearestResistance.high);
  const brokeResistance = Boolean(nearestResistance && bar.c > nearestResistance.high);
  const testedSupport = Boolean(nearestSupport && bar.l <= nearestSupport.high * 1.004);
  const piercedSupport = Boolean(nearestSupport && bar.l < nearestSupport.low);
  const brokeSupport = Boolean(nearestSupport && bar.c < nearestSupport.low);

  return {
    supports: supports.slice(0, 5),
    resistances: resistances.slice(0, 5),
    insideZone: aroundClose.insideZone,
    nearestSupport,
    nearestResistance,
    aroundOpen,
    aroundClose,
    testedResistance,
    piercedResistance,
    brokeResistance,
    testedSupport,
    piercedSupport,
    brokeSupport,
  };
}

function classifyIntradayPattern(params: {
  gapPct: number | null;
  changePct: number;
  upperShadowPct: number;
  lowerShadowPct: number;
  bodyPct: number;
  closePositionPct: number;
  isUpBody: boolean;
}): string {
  const { gapPct, upperShadowPct, lowerShadowPct, bodyPct, closePositionPct, isUpBody } = params;
  if (bodyPct <= 14) {
    if (lowerShadowPct >= 48) return "长下影探底十字星";
    if (upperShadowPct >= 48) return "长上影遇阻十字星";
    return "十字星窄幅震荡";
  }
  if (gapPct != null && gapPct >= 0.8 && !isUpBody && closePositionPct <= 35) return "高开低走";
  if (gapPct != null && gapPct <= -0.8 && isUpBody && closePositionPct >= 65) return "低开高走";
  if (lowerShadowPct >= 38 && closePositionPct >= 62) return "探底回升";
  if (upperShadowPct >= 38 && closePositionPct <= 38) return "冲高回落";
  if (isUpBody && bodyPct >= 58 && closePositionPct >= 78) return "单边走强";
  if (!isUpBody && bodyPct >= 58 && closePositionPct <= 22) return "单边走弱";
  return isUpBody ? "震荡收涨" : "震荡收跌";
}

function classifyVolumePrice(cumReturnPct: number, volumeRatioPct: number | null): string {
  const volUp = volumeRatioPct != null && volumeRatioPct > 12;
  const volDown = volumeRatioPct != null && volumeRatioPct < -12;
  if (cumReturnPct > 1.2) {
    if (volUp) return "价涨量增";
    if (volDown) return "缩量上行";
    return "温和走强";
  }
  if (cumReturnPct < -1.2) {
    if (volUp) return "放量承压";
    if (volDown) return "缩量回调";
    return "震荡回落";
  }
  if (volUp) return "放量滞涨";
  if (volDown) return "缩量企稳";
  return "窄幅震荡";
}

function computeWindowTrend(
  bars: DailyWatchBar[],
  profiles: Record<string, DailyVolumeProfile>,
  endIdx: number,
  windowDays: number,
): MultiDayTrendSummary {
  const startIdx = Math.max(0, endIdx - windowDays + 1);
  const slice = bars.slice(startIdx, endIdx + 1);
  const priorEnd = startIdx - 1;
  const priorStart = Math.max(0, priorEnd - windowDays + 1);
  const priorSlice = priorEnd >= 0 ? bars.slice(priorStart, priorEnd + 1) : [];

  const basePrice = startIdx > 0 ? bars[startIdx - 1].c : slice[0]?.o ?? 0;
  const endPrice = slice.at(-1)?.c ?? basePrice;
  const cumReturnPct = basePrice > 0 ? round2(((endPrice - basePrice) / basePrice) * 100) : 0;

  const avgVolume =
    slice.length > 0 ? slice.reduce((acc, b) => acc + b.v, 0) / slice.length : 0;
  const priorAvgVolume =
    priorSlice.length > 0 ? priorSlice.reduce((acc, b) => acc + b.v, 0) / priorSlice.length : 0;
  const volumeRatioPct =
    priorAvgVolume > 0 ? round2(((avgVolume - priorAvgVolume) / priorAvgVolume) * 100) : null;

  let upDays = 0;
  let downDays = 0;
  const pocs: number[] = [];
  for (const b of slice) {
    if (b.c >= b.o) upDays += 1;
    else downDays += 1;
    const prof = profiles[b.date];
    if (prof && Number.isFinite(prof.pocPrice)) pocs.push(prof.pocPrice);
  }

  let pocShift: MultiDayTrendSummary["pocShift"] = "暂无";
  if (pocs.length >= 2) {
    const firstPoc = pocs[0];
    const lastPoc = pocs[pocs.length - 1];
    const diffPct = firstPoc > 0 ? ((lastPoc - firstPoc) / firstPoc) * 100 : 0;
    if (diffPct > 0.35) pocShift = "上移";
    else if (diffPct < -0.35) pocShift = "下移";
    else pocShift = "走平";
  }

  return {
    days: slice.length,
    cumReturnPct,
    avgVolume: Math.round(avgVolume),
    volumeRatioPct,
    upDays,
    downDays,
    pocShift,
    volumePriceRelation: classifyVolumePrice(cumReturnPct, volumeRatioPct),
  };
}

function evaluateValueBand(raw: string | undefined, close: number): string | null {
  if (!raw?.trim() || !Number.isFinite(close) || close <= 0) return null;
  const match = raw
    .replace(/[,，]/g, "")
    .match(/(\d+(?:\.\d+)?)\s*[-–—~到至]\s*(\d+(?:\.\d+)?)/);
  if (!match) return null;
  let low = Number(match[1]);
  let high = Number(match[2]);
  if (!Number.isFinite(low) || !Number.isFinite(high) || low === high) return null;
  if (low > high) [low, high] = [high, low];
  if (close < low) {
    const pct = (((low - close) / close) * 100).toFixed(1);
    return `低于价值区间下沿（距下沿+${pct}%，偏低估）`;
  }
  if (close > high) {
    const pct = (((close - high) / high) * 100).toFixed(1);
    return `高于价值区间上沿（溢价+${pct}%，偏高估）`;
  }
  const pos = (((close - low) / (high - low)) * 100).toFixed(0);
  return `位于价值区间内（${pos}%分位，估值合理）`;
}

export function buildFundamentalsContext(
  input: StockFundamentalsInput | undefined,
  close: number,
): StockFundamentalsContext | null {
  if (!input) return null;
  const companyName = (input.companyName ?? "").trim();
  const peNum = input.pe ? Number(input.pe) : NaN;
  const pe = Number.isFinite(peNum) && peNum > 0 ? round2(peNum) : null;
  const value2026 = (input.value2026 ?? "").trim();
  const value2027 = (input.value2027 ?? "").trim();
  const siteComment = (input.siteComment ?? "").trim().slice(0, 260);
  if (!companyName && pe == null && !value2026 && !value2027 && !siteComment) return null;
  return {
    companyName,
    pe,
    value2026,
    value2026Status: evaluateValueBand(value2026, close),
    value2027,
    value2027Status: evaluateValueBand(value2027, close),
    siteComment,
  };
}

export function buildAiCommentaryInput(params: {
  ticker: string;
  date: string;
  bars: DailyWatchBar[];
  profiles: Record<string, DailyVolumeProfile>;
  support: Zone[];
  resistance: Zone[];
  fundamentals?: StockFundamentalsInput;
  sessions?: IntradaySessionSegment[];
  auctionFlow?: ClosingAuctionFlow | null;
  vwapClose?: number | null;
}): AiCommentaryInputPayload | null {
  const {
    ticker,
    date,
    bars,
    profiles,
    support,
    resistance,
    fundamentals,
    sessions,
    auctionFlow,
    vwapClose,
  } = params;
  const idx = bars.findIndex((b) => b.date === date);
  if (idx < 0) return null;

  const bar = bars[idx];
  const prevClose = idx > 0 ? bars[idx - 1].c : null;
  const gapPct = prevClose && prevClose > 0 ? round2(((bar.o - prevClose) / prevClose) * 100) : null;
  const changePct =
    prevClose && prevClose > 0
      ? round2(((bar.c - prevClose) / prevClose) * 100)
      : bar.o > 0
        ? round2(((bar.c - bar.o) / bar.o) * 100)
        : 0;
  const amplitudePct =
    prevClose && prevClose > 0
      ? round2(((bar.h - bar.l) / prevClose) * 100)
      : bar.l > 0
        ? round2(((bar.h - bar.l) / bar.l) * 100)
        : 0;

  const rangeSpan = bar.h - bar.l;
  const upperShadowPct =
    rangeSpan > 1e-6 ? round2(((bar.h - Math.max(bar.o, bar.c)) / rangeSpan) * 100) : 0;
  const lowerShadowPct =
    rangeSpan > 1e-6 ? round2(((Math.min(bar.o, bar.c) - bar.l) / rangeSpan) * 100) : 0;
  const bodyPct = rangeSpan > 1e-6 ? round2((Math.abs(bar.c - bar.o) / rangeSpan) * 100) : 0;
  const closePositionPct = rangeSpan > 1e-6 ? round2(((bar.c - bar.l) / rangeSpan) * 100) : 50;

  // Relative volume vs prior 5 trading days average volume (RVOL)
  const prior5 = bars.slice(Math.max(0, idx - 5), idx);
  const prior5AvgVol =
    prior5.length > 0 ? prior5.reduce((sum, b) => sum + b.v, 0) / prior5.length : 0;
  const rvol5d = prior5AvgVol > 0 ? round2(bar.v / prior5AvgVol) : null;

  const intradayPattern = classifyIntradayPattern({
    gapPct,
    changePct,
    upperShadowPct,
    lowerShadowPct,
    bodyPct,
    closePositionPct,
    isUpBody: bar.c >= bar.o,
  });

  const prof = profiles[date];
  const typicalDay = (bar.h + bar.l + bar.c) / 3;
  const dollarTurnover = typicalDay * bar.v;

  const pocPrice = prof?.pocPrice ?? null;
  const closeVsPocPct =
    pocPrice != null && pocPrice > 0 ? round2(((bar.c - pocPrice) / pocPrice) * 100) : null;
  const vwapVal = vwapClose ?? null;
  const closeVsVwapPct =
    vwapVal != null && vwapVal > 0 ? round2(((bar.c - vwapVal) / vwapVal) * 100) : null;

  const totalBinVol = prof && prof.totalVolume > 0 ? prof.totalVolume : 1;
  const volumeProfileTop5: VolumeProfileDenseLevel[] = prof
    ? [...prof.bins]
        .filter((b) => b.volume > 0)
        .sort((a, b) => b.volume - a.volume)
        .slice(0, 5)
        .map((b) => ({
          low: b.low,
          high: b.high,
          mid: b.mid,
          volume: b.volume,
          sharePct: round2((b.volume / totalBinVol) * 100),
          isPoc: b.isPoc,
        }))
    : [];

  const levels = analyzeSupportResistance(support, resistance, bar);
  const fundamentalsCtx = buildFundamentalsContext(fundamentals, bar.c);
  const trend3d = computeWindowTrend(bars, profiles, idx, 3);
  const trend5d = computeWindowTrend(bars, profiles, idx, 5);

  return {
    ticker,
    date,
    day: {
      o: bar.o,
      h: bar.h,
      l: bar.l,
      c: bar.c,
      prevClose,
      gapPct,
      changePct,
      amplitudePct,
      upperShadowPct,
      lowerShadowPct,
      bodyPct,
      closePositionPct,
      intradayPattern,
      volume: bar.v,
      volumeDisplay: fmtShareVol(bar.v),
      rvol5d,
      dollarTurnover,
      dollarTurnoverDisplay: fmtUsd(dollarTurnover),
      pocPrice,
      pocLow: prof?.pocLow ?? null,
      pocHigh: prof?.pocHigh ?? null,
      pocSharePct: prof ? round2(prof.pocShare * 100) : null,
      closeVsPocPct,
      vwapClose: vwapVal,
      closeVsVwapPct,
      morningVol: prof?.sessions.morning ?? 0,
      middayVol: prof?.sessions.midday ?? 0,
      closingVol: prof?.sessions.closing ?? 0,
      morningPoc: prof?.sessions.morningPoc ?? null,
      middayPoc: prof?.sessions.middayPoc ?? null,
      afternoonPoc: prof?.sessions.afternoonPoc ?? null,
    },
    levels,
    fundamentals: fundamentalsCtx,
    volumeProfileTop5,
    trend3d,
    trend5d,
    sessions: sessions?.map((s) => ({
      name: s.name,
      timeRange: s.timeRange,
      volume: s.volume,
      sharePct: round2(s.share * 100),
      topPrices: s.topPrices.map((p) => p.price),
    })),
    auction: auctionFlow
      ? {
          avgPrice: auctionFlow.avgPrice,
          totalAmount: auctionFlow.totalAuctionAmount,
          totalAmountDisplay: fmtUsd(auctionFlow.totalAuctionAmount),
          totalVolume: auctionFlow.totalAuctionVolume,
          shareOfDayPct:
            dollarTurnover > 0
              ? round2((auctionFlow.totalAuctionAmount / dollarTurnover) * 100)
              : null,
          shareOfDayVolumePct:
            bar.v > 0 ? round2((auctionFlow.totalAuctionVolume / bar.v) * 100) : null,
          netFlow: auctionFlow.netAuctionFlow,
          netFlowDisplay: fmtSignedUsdDisplay(auctionFlow.netAuctionFlow),
          netFlowRatioPct: round2(auctionFlow.netFlowRatio),
          direction: auctionFlow.direction,
          barCount: auctionFlow.barCount,
        }
      : null,
  };
}

export const AI_COMMENTARY_SYSTEM_PROMPT = `你是一位资深美股量化订单流与基本面复合型交易员，擅长将「关键支撑/压力位 + Volume Profile（POC）/ VWAP + 尾盘机构竞价 + 个股基本面估值与近期真实新闻催化」融会贯通，输出精准盘面推演。
请严格基于用户提供的 JSON 数据（包含 ticker 股票代码、fundamentals 基本面/PE/价值区间、news 截止当日近7天真实新闻、levels 支撑压力位、量价与竞价明细；切勿编造未给出的新闻或数字）。

输出格式与硬性规范：
1. 必须仅返回合法 JSON 对象，且严格包含以下 5 个字段：
   {
     "supportResistance": "...",
     "institutionalPoc": "...",
     "volumePriceTrend": "...",
     "nextDayWatch": "...",
     "translatedNews": ["中文财经标题1", "中文财经标题2"]
   }
2. 前 4 个正文分析字段加起来总字数严格控制在 260～500 个汉字之间（每段约 65～130 字），字段值只写纯正文，切勿重复模块标题或 emoji，短句有力、客观犀利，杜绝空话套话与免责声明。
3. translatedNews 必须为字符串数组，与输入 news 数组按原顺序一一对应，将每条英文新闻标题准确、简洁地翻译为自然流畅的中文财经标题（保留关键公司名与数字；若输入 news 为空则返回 []）。
4. 美股价格统一用美元符号 $ 保留两位小数（如 $346.20），严禁使用“元”；涉及成交量/成交额/净流向金额时，直接采用 JSON 中预格式化好的 *Display 字段（如 totalAmountDisplay、netFlowDisplay、volumeDisplay），确保单位（万/亿）零误差。
5. 4 段正文具体要求：
   - supportResistance（📍 支撑与压力位博弈复盘）：结合该股开盘价与收盘价附近的支撑/压力位、上下影线占比、收盘分位及日内形态（如探底回升/冲高回落/高开低走）与分时段成交量，解析今日多空在关键点位的真实博弈（有效突破、假突破诱多还是回踩承接）。
   - institutionalPoc（🏦 机构尾盘与筹码（POC）结构）：重点剖析 15:50-16:00 ET 收盘竞价均价、成交额、成交量占比及资金净流向，并结合收盘价相对全天 POC 及 VWAP 的强弱偏离，判断机构尾盘是抢筹建仓、逢高派发还是分歧均衡。
   - volumePriceTrend（📊 多日量价与筹码重心演变）：结合当日相对 5 日均量倍数（RVOL）、近 3 日与近 5 日累计涨跌幅、量能变化与 POC 重心移动方向，定性当前阶段（如主升放量、缩量洗盘、底部吸筹、高位派发或区间蓄势）。
   - nextDayWatch（🔮 未来动向预判与交易推演）：必须先用 1～2 句凝练总结传入的 news 近期核心新闻催化与 fundamentals 估值定位（如 PE 与 2026/2027 价值区间所处位置；若 news 为空则明确说明近期无重大消息催化、由纯技术面主导），再结合关键点位给出未来 1～3 个交易日的明确方向预判（多头占优/震荡蓄势/空头承压），并列出「向上放量突破某压力位」与「向下跌破某支撑位/POC」两种情景下的具体应对观察点。`;

/**
 * Deterministic high-precision quantitative synthesis used ONLY when no LLM key is configured
 * or when all upstream API retries fail. Outputs ~280-360 chars matching the 4-module spec.
 */
export function buildQuantitativeFallback(input: AiCommentaryInputPayload): AiCommentarySections {
  const { day, levels, trend3d, trend5d, auction } = input;
  const sup = levels.nearestSupport;
  const res = levels.nearestResistance;
  const fmtZone = (z: { low: number; high: number }) =>
    z.low === z.high ? fmtPrice(z.low) : `${fmtPrice(z.low)}-${z.high.toFixed(2)}`;

  // 1. 支撑与压力位博弈复盘
  const supText = sup
    ? `${sup.strength}支撑${fmtZone(sup)}（距-${sup.distancePct.toFixed(1)}%）`
    : "无明确下方支撑";
  const resText = res
    ? `${res.strength}压力${fmtZone(res)}（距+${res.distancePct.toFixed(1)}%）`
    : "上方暂无明确压力";
  const shadowNote =
    day.lowerShadowPct >= 35
      ? `下影线占${day.lowerShadowPct.toFixed(0)}%，低位买盘承接明显`
      : day.upperShadowPct >= 35
        ? `上影线占${day.upperShadowPct.toFixed(0)}%，高位抛压较重`
        : `收盘位于日内振幅${day.closePositionPct.toFixed(0)}%分位`;
  const battleVerdict = levels.brokeResistance
    ? "收盘站稳压力上沿形成有效突破"
    : levels.piercedResistance
      ? `盘中最高${fmtPrice(day.h)}一度刺破压力后回落，需防假突破`
      : levels.testedResistance
        ? `最高${fmtPrice(day.h)}测试压力区遇阻`
        : levels.brokeSupport
          ? "收盘失守支撑下沿，短线结构走弱"
          : levels.testedSupport
            ? `最低${fmtPrice(day.l)}回踩支撑验证承接`
            : "全天在支撑与压力通道内充分换手";
  const supportResistance = `日内呈「${day.intradayPattern}」，开盘${fmtPrice(day.o)}、收盘${fmtPrice(day.c)}处于${supText}与${resText}之间。${shadowNote}，${battleVerdict}。`;

  // 2. 机构尾盘与筹码（POC）结构
  const pocPart =
    day.pocPrice != null
      ? `全天POC位于${fmtPrice(day.pocPrice)}（占${(day.pocSharePct ?? 0).toFixed(1)}%），收盘${day.closeVsPocPct != null && day.closeVsPocPct >= 0 ? `高于POC ${fmtSignedPct(day.closeVsPocPct)}` : `低于POC ${fmtSignedPct(day.closeVsPocPct ?? 0)}`}`
      : "超730天暂无分时POC";
  const vwapPart =
    day.vwapClose != null && day.closeVsVwapPct != null
      ? `，较VWAP ${fmtPrice(day.vwapClose)}偏离${fmtSignedPct(day.closeVsVwapPct)}`
      : "";
  let auctionPart = "，暂无1m竞价明细";
  if (auction) {
    const volShare =
      auction.shareOfDayVolumePct != null ? `（占全天量${auction.shareOfDayVolumePct}%）` : "";
    const flowTxt =
      auction.direction === "inflow"
        ? `净流入${fmtUsd(auction.netFlow)}（+${auction.netFlowRatioPct.toFixed(0)}%），尾盘机构主动承接建仓`
        : auction.direction === "outflow"
          ? `净流出${fmtUsd(auction.netFlow)}（${auction.netFlowRatioPct.toFixed(0)}%），尾盘存在机构逢高派发`
          : `多空净流均衡（${auction.netFlow >= 0 ? "+" : "-"}${fmtUsd(auction.netFlow)}），尾盘筹码分歧有限`;
    auctionPart = `；15:50-16:00竞价均价${fmtPrice(auction.avgPrice)}、成交${fmtUsd(auction.totalAmount)}${volShare}，${flowTxt}`;
  }
  const institutionalPoc = `${pocPart}${vwapPart}${auctionPart}。`;

  // 3. 多日量价与筹码重心演变
  const rvolTxt = day.rvol5d != null ? `当日量能为5日均量的${day.rvol5d.toFixed(2)}倍（RVOL）` : "量能平稳";
  const pocShiftTxt = trend3d.pocShift !== "暂无" ? `，POC筹码重心${trend3d.pocShift}` : "";
  const stage =
    trend5d.volumePriceRelation === "价涨量增"
      ? "主升放量阶段"
      : trend5d.volumePriceRelation === "缩量回调"
        ? "缩量洗盘阶段"
        : trend5d.volumePriceRelation === "缩量企稳"
          ? "底部缩量蓄势阶段"
          : trend5d.volumePriceRelation === "放量滞涨"
            ? "高位放量分歧阶段"
            : `${trend5d.volumePriceRelation}阶段`;
  const volumePriceTrend = `${rvolTxt}；近3日累计${fmtSignedPct(trend3d.cumReturnPct)}${pocShiftTxt}；近5日${trend5d.upDays}阳${trend5d.downDays}阴累计${fmtSignedPct(trend5d.cumReturnPct)}，量价结构定性为「${stage}」。`;

  // 4. 未来动向预判与交易推演（结合新闻与基本面估值）
  const bias =
    trend3d.cumReturnPct > 0.8 && (auction?.direction === "inflow" || day.closePositionPct >= 60)
      ? "多头占优"
      : trend3d.cumReturnPct < -0.8 && (auction?.direction === "outflow" || day.closePositionPct <= 40)
        ? "空头承压"
        : "震荡蓄势";
  const upTrigger = res ? `放量站稳压力${fmtZone(res)}` : `放量突破当日高点${fmtPrice(day.h)}`;
  const downTrigger = sup
    ? `跌破支撑${fmtZone(sup)}${day.pocPrice ? `及POC ${fmtPrice(day.pocPrice)}` : ""}`
    : day.pocPrice
      ? `失守POC ${fmtPrice(day.pocPrice)}与日低${fmtPrice(day.l)}`
      : `失守当日低点${fmtPrice(day.l)}`;
  const fundPart = input.fundamentals?.pe
    ? `当前PE ${input.fundamentals.pe.toFixed(1)}倍${input.fundamentals.value2026Status ? `且${input.fundamentals.value2026Status.replace(/（.*?）/g, "")}` : ""}，`
    : "";
  const newsPart =
    input.news && input.news.length > 0
      ? `近7日录得${input.news.length}条相关资讯（聚焦${input.news[0].source}等报道），`
      : "近期无重大个股新闻催化、以技术博弈主导，";
  const nextDayWatch = `${fundPart}${newsPart}未来1-3日预判偏「${bias}」：向上关注能否${upTrigger}打开空间；向下若${downTrigger}且放量，需防回调延续。`;

  return {
    supportResistance,
    institutionalPoc,
    volumePriceTrend,
    nextDayWatch,
  };
}

export function countCommentaryChars(sections: AiCommentarySections): number {
  return (
    sections.supportResistance.length +
    sections.institutionalPoc.length +
    sections.volumePriceTrend.length +
    sections.nextDayWatch.length
  );
}
