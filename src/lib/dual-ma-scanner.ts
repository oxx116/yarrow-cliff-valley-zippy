import { createServerFn } from "@tanstack/react-start";
import { requireActive } from "@/lib/access";
import { authMiddleware } from "@/lib/auth/middleware";
import { layoutChain, parseBrief, type Zone } from "@/lib/brief";
import {
  analyzeDualMa,
  detectRecentMaCrosses,
  type DivergenceLevel,
  type DualMaBar,
  type MaCrossEvent,
  type TocState,
} from "@/lib/dual-ma-core";
import { closeIsCurrent, yahooCandles, type YahooCandle } from "@/lib/yahoo";

export type ScannerTimeframe = "1d" | "1wk";

export type MiniMaSeries = {
  c: number[];
  ema20: Array<number | null>;
  ema60: Array<number | null>;
  ma20: Array<number | null>;
  ma60: Array<number | null>;
  ma120: Array<number | null>;
};

export type ScannerZoneRef = {
  low: string;
  high: string;
  strength: string;
  current: boolean;
};

export type DualMaScannerItem = {
  ticker: string;
  name: string;
  timeframe: ScannerTimeframe;
  close: number;
  latestDate: string;
  maSpreadPct: number | null;
  isClustered: boolean;
  isWeeklyClusterSuper: boolean;
  clusteredWithin5d: boolean;
  tocState: TocState;
  tocBullScore: number;
  tocBearScore: number;
  ma20Turn: "up" | "down" | null;
  ma60Turn: "up" | "down" | null;
  divergenceLevel: DivergenceLevel;
  hasTwoB: boolean;
  diff120: number | null;
  recentCrosses: MaCrossEvent[];
  nearestRes: ScannerZoneRef | null;
  nearestSup: ScannerZoneRef | null;
  miniSeries: MiniMaSeries;
};

export type DualMaScannerPayload = {
  timeframe: ScannerTimeframe;
  totalDbTickers: number;
  scannedCount: number;
  fetchedAt: string;
  items: DualMaScannerItem[];
};

const ET_DAY_FMT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const SCANNER_MEMORY_TTL_MS = 3 * 60 * 1000;
const scannerCache: Partial<Record<ScannerTimeframe, { payload: DualMaScannerPayload; expiresAt: number }>> = {};

function round2(v: number | null): number | null {
  if (v == null || !Number.isFinite(v)) return null;
  return Math.round(v * 100) / 100;
}

async function fetchYahooWeeklyCandles(ticker: string): Promise<YahooCandle[]> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1wk&range=5y&includePrePost=false`;
  try {
    const response = await fetch(url, { headers: { "user-agent": "Mozilla/5.0" } });
    if (!response.ok) return [];
    const body = (await response.json()) as {
      chart?: {
        result?: Array<{
          timestamp?: number[];
          indicators?: {
            quote?: Array<{
              open?: Array<number | null>;
              high?: Array<number | null>;
              low?: Array<number | null>;
              close?: Array<number | null>;
              volume?: Array<number | null>;
            }>;
          };
        }>;
      };
    };
    const result = body.chart?.result?.[0];
    const times = result?.timestamp ?? [];
    const quote = result?.indicators?.quote?.[0];
    if (!quote || times.length === 0) return [];
    const out: YahooCandle[] = [];
    for (let i = 0; i < times.length; i += 1) {
      const sec = times[i];
      const o = quote.open?.[i];
      const h = quote.high?.[i];
      const l = quote.low?.[i];
      const c = quote.close?.[i];
      const v = quote.volume?.[i];
      if (sec == null || o == null || h == null || l == null || c == null) continue;
      if (![o, h, l, c].every(Number.isFinite) || h < l) continue;
      out.push({
        t: sec * 1000,
        o,
        h,
        l,
        c,
        v: v != null && Number.isFinite(v) && v >= 0 ? Math.round(v) : 0,
      });
    }
    return out;
  } catch {
    return [];
  }
}

function toDualMaBars(candles: YahooCandle[]): DualMaBar[] {
  const dedup = new Map<string, DualMaBar>();
  for (const bar of candles) {
    if (![bar.o, bar.h, bar.l, bar.c].every(Number.isFinite) || bar.h < bar.l) continue;
    const dayKey = ET_DAY_FMT.format(new Date(bar.t));
    dedup.set(dayKey, {
      t: bar.t,
      time: dayKey,
      label: dayKey,
      o: Math.round(bar.o * 10000) / 10000,
      h: Math.round(bar.h * 10000) / 10000,
      l: Math.round(bar.l * 10000) / 10000,
      c: Math.round(bar.c * 10000) / 10000,
      v: Number.isFinite(bar.v) && bar.v >= 0 ? Math.round(bar.v) : 0,
    });
  }
  return [...dedup.values()].sort((a, b) => a.t - b.t);
}

function normalizeZones(list: Zone[]): Zone[] {
  return list.map((z) => {
    const a = Number(z.low);
    const b = Number(z.high);
    if (Number.isFinite(a) && Number.isFinite(b) && a > b) {
      return { ...z, low: z.high, high: z.low };
    }
    return z;
  });
}

function buildScannerItem(
  ticker: string,
  name: string,
  brief: string,
  candles: YahooCandle[],
  timeframe: ScannerTimeframe,
): DualMaScannerItem | null {
  const bars = toDualMaBars(candles);
  if (bars.length < 65) return null;

  const analysis = analyzeDualMa(bars, timeframe);
  const s = analysis.summary;
  const n = bars.length;
  const lastIdx = n - 1;
  const recentCrosses = detectRecentMaCrosses(analysis, 5);

  let clusteredWithin5d = false;
  for (let i = Math.max(0, lastIdx - 5); i <= lastIdx; i += 1) {
    if (analysis.clustered[i]) {
      clusteredWithin5d = true;
      break;
    }
  }

  let nearestRes: ScannerZoneRef | null = null;
  let nearestSup: ScannerZoneRef | null = null;
  if (brief) {
    const parsed = parseBrief(brief);
    if (parsed.support.length > 0 || parsed.resistance.length > 0) {
      const chain = layoutChain(
        normalizeZones(parsed.support),
        normalizeZones(parsed.resistance),
        s.latestClose > 0 ? String(s.latestClose) : "",
      );
      const r = chain.above[chain.above.length - 1];
      const sup = chain.below[0];
      if (r) {
        nearestRes = { low: r.low, high: r.high, strength: r.strength, current: r.current };
      }
      if (sup) {
        nearestSup = { low: sup.low, high: sup.high, strength: sup.strength, current: sup.current };
      }
    }
  }

  const tailCount = 35;
  const start = Math.max(0, n - tailCount);
  const miniSeries: MiniMaSeries = {
    c: bars.slice(start).map((b) => Math.round(b.c * 100) / 100),
    ema20: analysis.ema20.slice(start).map(round2),
    ema60: analysis.ema60.slice(start).map(round2),
    ma20: analysis.ma20.slice(start).map(round2),
    ma60: analysis.ma60.slice(start).map(round2),
    ma120: analysis.ma120.slice(start).map(round2),
  };

  return {
    ticker,
    name: name || ticker,
    timeframe,
    close: Math.round(s.latestClose * 100) / 100,
    latestDate: s.latestLabel,
    maSpreadPct: s.maSpreadPct != null ? Math.round(s.maSpreadPct * 100) / 100 : null,
    isClustered: s.isClustered,
    isWeeklyClusterSuper: s.isWeeklyClusterSuper,
    clusteredWithin5d,
    tocState: s.tocState,
    tocBullScore: s.tocBullScore,
    tocBearScore: s.tocBearScore,
    ma20Turn: s.ma20Turn,
    ma60Turn: s.ma60Turn,
    divergenceLevel: s.divergenceLevel,
    hasTwoB: Boolean(s.twoB?.qualified),
    diff120: s.diff120 != null ? Math.round(s.diff120 * 10) / 10 : null,
    recentCrosses,
    nearestRes,
    nearestSup,
    miniSeries,
  };
}

export const scanDualMaDatabase = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = (input ?? {}) as { force?: unknown; timeframe?: unknown };
    const timeframe: ScannerTimeframe = raw.timeframe === "1wk" ? "1wk" : "1d";
    return { force: Boolean(raw.force), timeframe };
  })
  .handler(async ({ data, context }): Promise<DualMaScannerPayload> => {
    await requireActive(context.userId);
    const timeframe = data.timeframe;
    const now = Date.now();
    const memHit = scannerCache[timeframe];
    if (!data.force && memHit && memHit.expiresAt > now) {
      return memHit.payload;
    }

    const { getSql } = await import("@/lib/db");
    const sql = await getSql();

    if (timeframe === "1wk") {
      await sql`
        create table if not exists candle_cache_weekly (
          ticker text primary key,
          bars jsonb not null,
          updated_at timestamptz not null default now()
        )
      `;
    } else {
      await sql`
        create table if not exists candle_cache (
          ticker text primary key,
          bars jsonb not null,
          updated_at timestamptz not null default now()
        )
      `;
    }

    // Strictly scan ONLY stocks stored in the database (`levels` table)
    const rows = await sql<{ ticker: string; name: string; brief: string }>`
      select ticker, name, brief from levels order by ticker
    `;

    const cachedRows =
      timeframe === "1wk"
        ? await sql<{ ticker: string; bars: YahooCandle[] | string; updated_at: string }>`
            select ticker,
                   bars,
                   to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as updated_at
            from candle_cache_weekly
          `
        : await sql<{ ticker: string; bars: YahooCandle[] | string; updated_at: string }>`
            select ticker,
                   bars,
                   to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as updated_at
            from candle_cache
          `;

    const cacheMap = new Map<string, { bars: YahooCandle[]; fresh: boolean }>();
    for (const row of cachedRows) {
      const sym = row.ticker.trim().toUpperCase();
      const parsed = typeof row.bars === "string" ? (JSON.parse(row.bars) as YahooCandle[]) : row.bars;
      if (Array.isArray(parsed)) {
        cacheMap.set(sym, { bars: parsed, fresh: closeIsCurrent(row.updated_at) });
      }
    }

    const items: DualMaScannerItem[] = [];
    const needFetch: Array<{ ticker: string; name: string; brief: string }> = [];

    for (const row of rows) {
      const ticker = row.ticker.trim().toUpperCase();
      if (!ticker) continue;
      const hit = cacheMap.get(ticker);
      if (!data.force && hit && hit.fresh && (timeframe === "1wk" || hit.bars.length >= 120)) {
        if (hit.bars.length > 0) {
          const item = buildScannerItem(ticker, row.name, row.brief, hit.bars, timeframe);
          if (item) items.push(item);
        }
        continue;
      }
      needFetch.push({ ticker, name: row.name, brief: row.brief });
    }

    // Bounded concurrency pool (10 workers) for missing / stale DB tickers
    let cursor = 0;
    const worker = async () => {
      while (cursor < needFetch.length) {
        const current = needFetch[cursor];
        cursor += 1;
        try {
          let candles =
            timeframe === "1wk"
              ? await fetchYahooWeeklyCandles(current.ticker)
              : await yahooCandles(current.ticker);
          if (candles.length > 0) {
            if (timeframe === "1wk") {
              await sql`
                insert into candle_cache_weekly (ticker, bars, updated_at)
                values (${current.ticker}, ${JSON.stringify(candles)}::jsonb, now())
                on conflict (ticker) do update
                set bars = excluded.bars, updated_at = now()
              `;
            } else {
              await sql`
                insert into candle_cache (ticker, bars, updated_at)
                values (${current.ticker}, ${JSON.stringify(candles)}::jsonb, now())
                on conflict (ticker) do update
                set bars = excluded.bars, updated_at = now()
              `;
            }
          } else {
            // Fallback to existing cached candles if Yahoo temporarily failed
            candles = cacheMap.get(current.ticker)?.bars ?? [];
          }
          if (candles.length > 0) {
            const item = buildScannerItem(current.ticker, current.name, current.brief, candles, timeframe);
            if (item) items.push(item);
          }
        } catch {
          const fallback = cacheMap.get(current.ticker)?.bars ?? [];
          if (fallback.length > 0) {
            const item = buildScannerItem(current.ticker, current.name, current.brief, fallback, timeframe);
            if (item) items.push(item);
          }
        }
      }
    };

    const concurrency = Math.min(10, needFetch.length);
    if (concurrency > 0) {
      await Promise.all(Array.from({ length: concurrency }, () => worker()));
    }

    items.sort((a, b) => a.ticker.localeCompare(b.ticker));

    const payload: DualMaScannerPayload = {
      timeframe,
      totalDbTickers: rows.length,
      scannedCount: items.length,
      fetchedAt: new Date().toISOString(),
      items,
    };
    scannerCache[timeframe] = { payload, expiresAt: now + SCANNER_MEMORY_TTL_MS };
    return payload;
  });

export type ProjectedCrossItem = {
  ticker: string;
  name: string;
  timeframe: ScannerTimeframe;
  close: number;
  direction: "up" | "down";
  /** Positive = bars until projected cross. 0 or negative = already crossed that many bars ago. */
  inDays: number;
  /** Date the cross happened, set only after it actually crosses. */
  crossedOn: string | null;
  ma20Now: number;
  ma60Now: number;
};

export type ProjectedCrossPayload = {
  timeframe: ScannerTimeframe;
  scannedCount: number;
  fetchedAt: string;
  items: ProjectedCrossItem[];
};

function smaAt(values: number[], end: number, period: number): number | null {
  if (end < period - 1) return null;
  let sum = 0;
  for (let i = end - period + 1; i <= end; i += 1) sum += values[i];
  return sum / period;
}

function recentActualCross(
  closes: number[],
  dates: string[],
  keep: number,
): { direction: "up" | "down"; inDays: number; crossedOn: string; ma20Now: number; ma60Now: number } | null {
  const last = closes.length - 1;
  const ma20Now = smaAt(closes, last, 20);
  const ma60Now = smaAt(closes, last, 60);
  if (ma20Now == null || ma60Now == null) return null;
  for (let back = 1; back <= keep; back += 1) {
    const i = last - back;
    if (i < 60) continue;
    const prev20 = smaAt(closes, i - 1, 20);
    const prev60 = smaAt(closes, i - 1, 60);
    const cur20 = smaAt(closes, i, 20);
    const cur60 = smaAt(closes, i, 60);
    const before = smaAt(closes, i - 5, 20);
    if (prev20 == null || prev60 == null || cur20 == null || cur60 == null || before == null) continue;
    const slopeUp = before < prev20;
    if (!slopeUp && prev20 < prev60 && cur20 >= cur60) {
      return { direction: "up", inDays: -back, crossedOn: dates[i], ma20Now, ma60Now };
    }
    if (slopeUp && prev20 > prev60 && cur20 <= cur60) {
      return { direction: "down", inDays: -back, crossedOn: dates[i], ma20Now, ma60Now };
    }
  }
  return null;
}

function projectedMa20Cross(
  closes: number[],
  horizon: number,
): { direction: "up" | "down"; inDays: number; ma20Now: number; ma60Now: number } | null {
  const i = closes.length - 1;
  const ma20Now = smaAt(closes, i, 20);
  const ma60Now = smaAt(closes, i, 60);
  const ma20Prev = smaAt(closes, i - 5, 20);
  if (ma20Now == null || ma60Now == null || ma20Prev == null) return null;
  const slopeUp = ma20Now > ma20Prev;
  const future = closes.concat(Array.from({ length: horizon }, () => closes[i]));
  let prev20 = ma20Now;
  let prev60 = ma60Now;
  for (let k = 1; k <= horizon; k += 1) {
    const m20 = smaAt(future, i + k, 20);
    const m60 = smaAt(future, i + k, 60);
    if (m20 == null || m60 == null) continue;
    if (!slopeUp && prev20 < prev60 && m20 >= m60) {
      return { direction: "up", inDays: k, ma20Now, ma60Now };
    }
    if (slopeUp && prev20 > prev60 && m20 <= m60) {
      return { direction: "down", inDays: k, ma20Now, ma60Now };
    }
    prev20 = m20;
    prev60 = m60;
  }
  return null;
}

export const scanProjectedCrosses = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = (input ?? {}) as { timeframe?: unknown };
    const timeframe: ScannerTimeframe = raw.timeframe === "1wk" ? "1wk" : "1d";
    return { timeframe };
  })
  .handler(async ({ data, context }): Promise<ProjectedCrossPayload> => {
    await requireActive(context.userId);
    const timeframe = data.timeframe;
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    const rows = await sql<{ ticker: string; name: string }>`
      select ticker, name from levels order by ticker
    `;
    const cachedRows =
      timeframe === "1wk"
        ? await sql<{ ticker: string; bars: YahooCandle[] | string }>`
            select ticker, bars from candle_cache_weekly
          `
        : await sql<{ ticker: string; bars: YahooCandle[] | string }>`
            select ticker, bars from candle_cache
          `;
    const cacheMap = new Map<string, { closes: number[]; dates: string[] }>();
    for (const row of cachedRows) {
      const parsed = typeof row.bars === "string" ? (JSON.parse(row.bars) as YahooCandle[]) : row.bars;
      if (Array.isArray(parsed) && parsed.length >= 80) {
        cacheMap.set(row.ticker.trim().toUpperCase(), {
          closes: parsed.map((b) => b.c),
          dates: parsed.map((b) => new Date(b.t).toLocaleDateString("en-CA", { timeZone: "America/New_York" })),
        });
      }
    }
    const horizon = timeframe === "1wk" ? 10 : 20;
    const keep = timeframe === "1wk" ? 3 : 5;
    const items: ProjectedCrossItem[] = [];
    for (const row of rows) {
      const ticker = row.ticker.trim().toUpperCase();
      const cached = cacheMap.get(ticker);
      if (!cached) continue;
      const { closes, dates } = cached;
      const recent = recentActualCross(closes, dates, keep);
      if (recent) {
        items.push({ ticker, name: row.name, timeframe, close: closes[closes.length - 1], ...recent });
        continue;
      }
      const hit = projectedMa20Cross(closes, horizon);
      if (!hit) continue;
      items.push({ ticker, name: row.name, timeframe, close: closes[closes.length - 1], crossedOn: null, ...hit });
    }
    items.sort((a, b) => {
      const aDone = a.crossedOn != null;
      const bDone = b.crossedOn != null;
      if (aDone !== bDone) return aDone ? -1 : 1;
      const aDist = Math.abs(a.inDays);
      const bDist = Math.abs(b.inDays);
      return aDist - bDist || a.ticker.localeCompare(b.ticker);
    });
    return { timeframe, scannedCount: cacheMap.size, fetchedAt: new Date().toISOString(), items };
  });
