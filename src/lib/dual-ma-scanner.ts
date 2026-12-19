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
  close: number;
  latestDate: string;
  maSpreadPct: number | null;
  isClustered: boolean;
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
let scannerCache: { payload: DualMaScannerPayload; expiresAt: number } | null = null;

function round2(v: number | null): number | null {
  if (v == null || !Number.isFinite(v)) return null;
  return Math.round(v * 100) / 100;
}

function toDailyDualMaBars(candles: YahooCandle[]): DualMaBar[] {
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
): DualMaScannerItem | null {
  const bars = toDailyDualMaBars(candles);
  if (bars.length < 65) return null;

  const analysis = analyzeDualMa(bars, "1d");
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
    close: Math.round(s.latestClose * 100) / 100,
    latestDate: s.latestLabel,
    maSpreadPct: s.maSpreadPct != null ? Math.round(s.maSpreadPct * 100) / 100 : null,
    isClustered: s.isClustered,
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
    const raw = (input ?? {}) as { force?: unknown };
    return { force: Boolean(raw.force) };
  })
  .handler(async ({ data, context }): Promise<DualMaScannerPayload> => {
    await requireActive(context.userId);
    const now = Date.now();
    if (!data.force && scannerCache && scannerCache.expiresAt > now) {
      return scannerCache.payload;
    }

    const { getSql } = await import("@/lib/db");
    const sql = await getSql();

    await sql`
      create table if not exists candle_cache (
        ticker text primary key,
        bars jsonb not null,
        updated_at timestamptz not null default now()
      )
    `;

    // Strictly scan ONLY stocks stored in the database (`levels` table)
    const rows = await sql<{ ticker: string; name: string; brief: string }>`
      select ticker, name, brief from levels order by ticker
    `;

    const cachedRows = await sql<{ ticker: string; bars: YahooCandle[] | string; updated_at: string }>`
      select ticker,
             bars,
             to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as updated_at
      from candle_cache
    `;

    const cacheMap = new Map<string, { bars: YahooCandle[]; fresh: boolean }>();
    for (const row of cachedRows) {
      const sym = row.ticker.trim().toUpperCase();
      const parsed = typeof row.bars === "string" ? (JSON.parse(row.bars) as YahooCandle[]) : row.bars;
      if (Array.isArray(parsed) && parsed.length > 0) {
        cacheMap.set(sym, { bars: parsed, fresh: closeIsCurrent(row.updated_at) });
      }
    }

    const items: DualMaScannerItem[] = [];
    const needFetch: Array<{ ticker: string; name: string; brief: string }> = [];

    for (const row of rows) {
      const ticker = row.ticker.trim().toUpperCase();
      if (!ticker) continue;
      const hit = cacheMap.get(ticker);
      if (!data.force && hit && hit.fresh && hit.bars.length >= 120) {
        const item = buildScannerItem(ticker, row.name, row.brief, hit.bars);
        if (item) items.push(item);
        continue;
      }
      needFetch.push({ ticker, name: row.name, brief: row.brief });
    }

    // Bounded concurrency pool (8 workers) for missing / stale DB tickers
    let cursor = 0;
    const worker = async () => {
      while (cursor < needFetch.length) {
        const current = needFetch[cursor];
        cursor += 1;
        try {
          let candles = await yahooCandles(current.ticker);
          if (candles.length > 0) {
            await sql`
              insert into candle_cache (ticker, bars, updated_at)
              values (${current.ticker}, ${JSON.stringify(candles)}::jsonb, now())
              on conflict (ticker) do update
              set bars = excluded.bars, updated_at = now()
            `;
          } else {
            // Fallback to existing cached candles if Yahoo temporarily failed
            candles = cacheMap.get(current.ticker)?.bars ?? [];
          }
          if (candles.length > 0) {
            const item = buildScannerItem(current.ticker, current.name, current.brief, candles);
            if (item) items.push(item);
          }
        } catch {
          const fallback = cacheMap.get(current.ticker)?.bars ?? [];
          if (fallback.length > 0) {
            const item = buildScannerItem(current.ticker, current.name, current.brief, fallback);
            if (item) items.push(item);
          }
        }
      }
    };

    const concurrency = Math.min(8, needFetch.length);
    if (concurrency > 0) {
      await Promise.all(Array.from({ length: concurrency }, () => worker()));
    }

    items.sort((a, b) => a.ticker.localeCompare(b.ticker));

    const payload: DualMaScannerPayload = {
      totalDbTickers: rows.length,
      scannedCount: items.length,
      fetchedAt: new Date().toISOString(),
      items,
    };
    scannerCache = { payload, expiresAt: now + SCANNER_MEMORY_TTL_MS };
    return payload;
  });
