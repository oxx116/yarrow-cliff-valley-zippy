export type ShortInterestPoint = {
  date: string; // YYYY-MM-DD (FINRA bi-monthly settlement date)
  shortShares: number; // split-adjusted short shares
  shortPctFloat: number | null; // % e.g. 2.55 (Short % of Float / 空头占流通股比例)
  shortPctOut: number | null; // % e.g. 2.21 (Short % of Shares Out / 空头头寸占总股本比例)
  daysToCover: number | null;
  changePct: number | null; // period-over-period % change from FINRA
};

export type ShortInterestPayload = {
  ticker: string;
  rangeYears?: number;
  asOfDate: string;
  shortPctFloat: number | null;
  shortPctOut: number | null;
  shortPctFloatDelta: number | null; // percentage-point diff vs prior report
  shortPctOutDelta: number | null;
  sharesShort: number | null;
  floatShares: number | null;
  sharesOutstanding: number | null;
  daysToCover: number | null;
  points: ShortInterestPoint[];
  yahooUrl: string;
  fetchedAt: string;
};

export type YahooShortSnapshot = {
  shortPercentOfFloat: number | null; // decimal e.g. 0.0255
  sharesPercentSharesOut: number | null; // decimal e.g. 0.0221
  sharesShort: number | null;
  sharesShortPriorMonth: number | null;
  shortRatio: number | null;
  floatShares: number | null;
  sharesOutstanding: number | null;
  impliedSharesOutstanding: number | null;
  dateShortInterest: string | null; // YYYY-MM-DD
  priorMonthDate: string | null; // YYYY-MM-DD
};

export type FinraShortRow = {
  settlementDate: string;
  currentShortPositionQuantity: number;
  daysToCoverQuantity: number | null;
  changePercent: number | null;
  stockSplitFlag?: string | null;
};

export type SplitEvent = {
  date: string; // YYYY-MM-DD
  factor: number; // numerator / denominator (e.g. 5 for 5:1 split)
};

const ET_DAY_FMT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

export function toYahooSymbol(ticker: string): string {
  return ticker.trim().toUpperCase().replace(/\./g, "-");
}

function extractRawNumber(html: string, key: string): number | null {
  const re = new RegExp(`\\\\?"${key}\\\\?":\\{([^}]{0,180})\\}`);
  const m = html.match(re);
  if (!m) return null;
  const rawMatch = m[1].match(/\\?"raw\\?":(-?[0-9]+(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?)/);
  if (!rawMatch) return null;
  const num = Number(rawMatch[1]);
  return Number.isFinite(num) ? num : null;
}

function extractDateField(html: string, key: string): string | null {
  const re = new RegExp(`\\\\?"${key}\\\\?":\\{([^}]{0,180})\\}`);
  const m = html.match(re);
  if (!m) return null;
  const fmtMatch = m[1].match(/\\?"fmt\\?":\\?"(\d{4}-\d{2}-\d{2})\\?"/);
  if (fmtMatch) return fmtMatch[1];
  const rawMatch = m[1].match(/\\?"raw\\?":([0-9]+)/);
  if (rawMatch) {
    const sec = Number(rawMatch[1]);
    if (Number.isFinite(sec) && sec > 0) {
      return ET_DAY_FMT.format(new Date(sec * 1000));
    }
  }
  return null;
}

export function parseYahooKeyStatsHtml(html: string): YahooShortSnapshot {
  return {
    shortPercentOfFloat: extractRawNumber(html, "shortPercentOfFloat"),
    sharesPercentSharesOut: extractRawNumber(html, "sharesPercentSharesOut"),
    sharesShort: extractRawNumber(html, "sharesShort"),
    sharesShortPriorMonth: extractRawNumber(html, "sharesShortPriorMonth"),
    shortRatio: extractRawNumber(html, "shortRatio"),
    floatShares: extractRawNumber(html, "floatShares"),
    sharesOutstanding: extractRawNumber(html, "sharesOutstanding"),
    impliedSharesOutstanding: extractRawNumber(html, "impliedSharesOutstanding"),
    dateShortInterest: extractDateField(html, "dateShortInterest"),
    priorMonthDate: extractDateField(html, "sharesShortPreviousMonthDate"),
  };
}

/**
 * Pure builder combining Yahoo Key Statistics denominators with 1-year FINRA bi-monthly
 * short interest series (with stock-split adjustment and exact latest-point calibration).
 */
export function buildShortInterestPayload(
  ticker: string,
  yahoo: YahooShortSnapshot | null,
  finraRows: FinraShortRow[],
  splits: SplitEvent[],
): ShortInterestPayload {
  const sym = ticker.trim().toUpperCase();
  const yahooUrl = `https://finance.yahoo.com/quote/${encodeURIComponent(toYahooSymbol(sym))}/key-statistics/`;

  // Calibrate denominators so historical FINRA ratios land exactly on Yahoo Key Statistics values
  const effectiveFloat =
    yahoo?.sharesShort && yahoo.shortPercentOfFloat && yahoo.shortPercentOfFloat > 0
      ? yahoo.sharesShort / yahoo.shortPercentOfFloat
      : yahoo?.floatShares && yahoo.floatShares > 0
        ? yahoo.floatShares
        : null;

  const effectiveOut =
    yahoo?.sharesShort && yahoo.sharesPercentSharesOut && yahoo.sharesPercentSharesOut > 0
      ? yahoo.sharesShort / yahoo.sharesPercentSharesOut
      : yahoo?.impliedSharesOutstanding && yahoo.impliedSharesOutstanding > 0
        ? yahoo.impliedSharesOutstanding
        : yahoo?.sharesOutstanding && yahoo.sharesOutstanding > 0
          ? yahoo.sharesOutstanding
          : null;

  // Deduplicate and sort FINRA rows chronologically
  const byDate = new Map<string, FinraShortRow>();
  for (const row of finraRows) {
    byDate.set(row.settlementDate, row);
  }
  const sortedRows = [...byDate.values()].sort((a, b) =>
    a.settlementDate.localeCompare(b.settlementDate),
  );

  // Adjust pre-split FINRA share quantities to post-split basis
  const adjustForSplits = (date: string, shares: number): number => {
    let factor = 1;
    for (const sp of splits) {
      if (date < sp.date && Number.isFinite(sp.factor) && sp.factor > 0) {
        factor *= sp.factor;
      }
    }
    return Math.round(shares * factor);
  };

  const points: ShortInterestPoint[] = sortedRows.map((row) => {
    const adjShares = adjustForSplits(row.settlementDate, row.currentShortPositionQuantity);
    return {
      date: row.settlementDate,
      shortShares: adjShares,
      shortPctFloat:
        effectiveFloat && effectiveFloat > 0 ? round2((adjShares / effectiveFloat) * 100) : null,
      shortPctOut:
        effectiveOut && effectiveOut > 0 ? round2((adjShares / effectiveOut) * 100) : null,
      daysToCover: row.daysToCoverQuantity,
      changePct: row.changePercent,
    };
  });

  // Fallback or newest-point sync if Yahoo has data FINRA didn't return yet
  if (yahoo && yahoo.sharesShort != null && yahoo.dateShortInterest) {
    const yFloatPct =
      yahoo.shortPercentOfFloat != null ? round2(yahoo.shortPercentOfFloat * 100) : null;
    const yOutPct =
      yahoo.sharesPercentSharesOut != null ? round2(yahoo.sharesPercentSharesOut * 100) : null;

    if (points.length === 0) {
      if (yahoo.sharesShortPriorMonth != null && yahoo.priorMonthDate) {
        points.push({
          date: yahoo.priorMonthDate,
          shortShares: Math.round(yahoo.sharesShortPriorMonth),
          shortPctFloat:
            effectiveFloat && effectiveFloat > 0
              ? round2((yahoo.sharesShortPriorMonth / effectiveFloat) * 100)
              : null,
          shortPctOut:
            effectiveOut && effectiveOut > 0
              ? round2((yahoo.sharesShortPriorMonth / effectiveOut) * 100)
              : null,
          daysToCover: null,
          changePct: null,
        });
      }
      points.push({
        date: yahoo.dateShortInterest,
        shortShares: Math.round(yahoo.sharesShort),
        shortPctFloat: yFloatPct,
        shortPctOut: yOutPct,
        daysToCover: yahoo.shortRatio != null ? round2(yahoo.shortRatio) : null,
        changePct:
          yahoo.sharesShortPriorMonth && yahoo.sharesShortPriorMonth > 0
            ? round2(
                ((yahoo.sharesShort - yahoo.sharesShortPriorMonth) / yahoo.sharesShortPriorMonth) *
                  100,
              )
            : null,
      });
    } else {
      const last = points[points.length - 1];
      if (last.date === yahoo.dateShortInterest) {
        if (yFloatPct != null) last.shortPctFloat = yFloatPct;
        if (yOutPct != null) last.shortPctOut = yOutPct;
      } else if (yahoo.dateShortInterest > last.date) {
        points.push({
          date: yahoo.dateShortInterest,
          shortShares: Math.round(yahoo.sharesShort),
          shortPctFloat: yFloatPct,
          shortPctOut: yOutPct,
          daysToCover: yahoo.shortRatio != null ? round2(yahoo.shortRatio) : null,
          changePct:
            last.shortShares > 0
              ? round2(((yahoo.sharesShort - last.shortShares) / last.shortShares) * 100)
              : null,
        });
      }
    }
  }

  // Keep up to the latest 75 bi-monthly settlement points (~3 full years)
  const trimmed = points.length > 75 ? points.slice(points.length - 75) : points;
  const latest = trimmed[trimmed.length - 1] ?? null;
  const prev = trimmed.length >= 2 ? trimmed[trimmed.length - 2] : null;

  const shortPctFloat =
    latest?.shortPctFloat ??
    (yahoo?.shortPercentOfFloat != null ? round2(yahoo.shortPercentOfFloat * 100) : null);
  const shortPctOut =
    latest?.shortPctOut ??
    (yahoo?.sharesPercentSharesOut != null ? round2(yahoo.sharesPercentSharesOut * 100) : null);

  const shortPctFloatDelta =
    shortPctFloat != null && prev?.shortPctFloat != null
      ? round2(shortPctFloat - prev.shortPctFloat)
      : null;
  const shortPctOutDelta =
    shortPctOut != null && prev?.shortPctOut != null
      ? round2(shortPctOut - prev.shortPctOut)
      : null;

  return {
    ticker: sym,
    rangeYears: 3,
    asOfDate: latest?.date ?? yahoo?.dateShortInterest ?? "",
    shortPctFloat,
    shortPctOut,
    shortPctFloatDelta,
    shortPctOutDelta,
    sharesShort:
      latest?.shortShares ?? (yahoo?.sharesShort != null ? Math.round(yahoo.sharesShort) : null),
    floatShares: yahoo?.floatShares != null ? Math.round(yahoo.floatShares) : null,
    sharesOutstanding:
      yahoo?.impliedSharesOutstanding != null
        ? Math.round(yahoo.impliedSharesOutstanding)
        : yahoo?.sharesOutstanding != null
          ? Math.round(yahoo.sharesOutstanding)
          : null,
    daysToCover:
      yahoo?.shortRatio != null ? round2(yahoo.shortRatio) : latest?.daysToCover ?? null,
    points: trimmed,
    yahooUrl,
    fetchedAt: new Date().toISOString(),
  };
}

export type ShortLeaderboardRowInput = {
  ticker: string;
  name: string;
  shortPctFloat: number | null;
  shortPctOut: number | null;
  sharesShort: number | null;
  daysToCover: number | null;
  asOfDate: string;
};

export type ShortLeaderboardItem = {
  rank: number;
  ticker: string;
  name: string;
  shortPctFloat: number; // % e.g. 29.05
  shortPctOut: number | null; // % e.g. 24.19
  sharesShort: number | null;
  daysToCover: number | null;
  asOfDate: string;
};

export type ShortLeaderboardPayload = {
  totalScanned: number;
  asOfDate: string;
  fetchedAt: string;
  items: ShortLeaderboardItem[]; // Top 50 sorted by shortPctFloat descending
};

export function buildShortInterestLeaderboard(
  rows: ShortLeaderboardRowInput[],
  limit = 50,
): ShortLeaderboardPayload {
  const valid = rows
    .filter(
      (r): r is ShortLeaderboardRowInput & { shortPctFloat: number } =>
        r.shortPctFloat != null && Number.isFinite(r.shortPctFloat) && r.shortPctFloat > 0,
    )
    .sort(
      (a, b) =>
        b.shortPctFloat - a.shortPctFloat ||
        (b.shortPctOut ?? -1) - (a.shortPctOut ?? -1) ||
        a.ticker.localeCompare(b.ticker),
    );

  const items: ShortLeaderboardItem[] = valid.slice(0, limit).map((row, idx) => ({
    rank: idx + 1,
    ticker: row.ticker.trim().toUpperCase(),
    name: row.name || row.ticker,
    shortPctFloat: round2(row.shortPctFloat),
    shortPctOut: row.shortPctOut != null && Number.isFinite(row.shortPctOut) ? round2(row.shortPctOut) : null,
    sharesShort: row.sharesShort != null && Number.isFinite(row.sharesShort) ? Math.round(row.sharesShort) : null,
    daysToCover: row.daysToCover != null && Number.isFinite(row.daysToCover) ? round2(row.daysToCover) : null,
    asOfDate: row.asOfDate || "",
  }));

  const latestDate = items.reduce(
    (best, it) => (it.asOfDate && it.asOfDate > best ? it.asOfDate : best),
    "",
  );

  return {
    totalScanned: rows.length,
    asOfDate: latestDate,
    fetchedAt: new Date().toISOString(),
    items,
  };
}
