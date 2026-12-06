import { createServerFn } from "@tanstack/react-start";
import { requireActive } from "@/lib/access";
import { authMiddleware } from "@/lib/auth/middleware";
import {
  buildDayVolumeProfile,
  buildIntradayPoints,
  closePlus30Instant,
  computeClosingAuctionFlow,
  computeIntradaySessions,
  etDayKey,
  isSettledDay,
  roundPrice,
  settlementSchedule,
  type ClosingAuctionDirection,
  type ClosingAuctionFlow,
  type DailyVolumeProfile,
  type DailyVolumeProfileResponse,
  type DailyWatchBar,
  type DayIntradayDetailResponse,
  type IntradayPoint,
  type IntradaySessionId,
  type IntradaySessionSegment,
  type RawCandle,
  type SessionTopPriceLevel,
  type SessionVolumeBreakdown,
  type VolumeProfileBin,
} from "@/lib/volume-profile-core";

export {
  buildDayVolumeProfile,
  buildIntradayPoints,
  closePlus30Instant,
  computeClosingAuctionFlow,
  computeIntradaySessions,
  settlementSchedule,
  type ClosingAuctionDirection,
  type ClosingAuctionFlow,
  type DailyVolumeProfile,
  type DailyVolumeProfileResponse,
  type DailyWatchBar,
  type DayIntradayDetailResponse,
  type IntradayPoint,
  type IntradaySessionId,
  type IntradaySessionSegment,
  type SessionTopPriceLevel,
  type SessionVolumeBreakdown,
  type VolumeProfileBin,
};

export const VOLUME_PROFILE_SCHEMA_VERSION = 3;
const CACHE_VERSION = VOLUME_PROFILE_SCHEMA_VERSION;
const HEADERS = { "user-agent": "Mozilla/5.0" };

async function fetchYahooChart(ticker: string, interval: string, range: string): Promise<RawCandle[]> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=${interval}&range=${range}&includePrePost=false`;
  const response = await fetch(url, { headers: HEADERS });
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
  if (!quote) return [];
  const bars: RawCandle[] = [];
  for (let i = 0; i < times.length; i += 1) {
    const o = quote.open?.[i];
    const h = quote.high?.[i];
    const l = quote.low?.[i];
    const c = quote.close?.[i];
    const v = quote.volume?.[i];
    if (o == null || h == null || l == null || c == null) continue;
    if (![o, h, l, c].every(Number.isFinite)) continue;
    bars.push({
      t: times[i] * 1000,
      o,
      h,
      l,
      c,
      v: v != null && Number.isFinite(v) && v >= 0 ? v : 0,
    });
  }
  return bars;
}

function groupByEtDay(bars: RawCandle[]): Map<string, RawCandle[]> {
  const map = new Map<string, RawCandle[]>();
  for (const bar of bars) {
    const day = etDayKey(bar.t);
    const list = map.get(day);
    if (list) list.push(bar);
    else map.set(day, [bar]);
  }
  return map;
}

async function computeDailyVolumeProfile(ticker: string, now = new Date()): Promise<DailyVolumeProfileResponse> {
  const symbol = ticker.trim().toUpperCase();
  const schedule = settlementSchedule(now);

  // Parallel fetch respecting Yahoo Finance intraday retention limits:
  // - 1d: 3y (~750 trading days, covers >730d graceful degradation)
  // - 5m: 60d (fallback to 15m if 5m is empty)
  // - 1h: 730d (covers 60d..730d)
  const [dailyRes, fiveMinRes, hourlyRes] = await Promise.allSettled([
    fetchYahooChart(symbol, "1d", "3y"),
    fetchYahooChart(symbol, "5m", "60d"),
    fetchYahooChart(symbol, "1h", "730d"),
  ]);

  const rawDaily = dailyRes.status === "fulfilled" ? dailyRes.value : [];
  let rawFine = fiveMinRes.status === "fulfilled" ? fiveMinRes.value : [];
  let fineInterval: "5m" | "15m" = "5m";

  if (rawFine.length === 0 && rawDaily.length > 0) {
    try {
      rawFine = await fetchYahooChart(symbol, "15m", "60d");
      fineInterval = "15m";
    } catch {
      rawFine = [];
    }
  }

  const rawHourly = hourlyRes.status === "fulfilled" ? hourlyRes.value : [];

  const dailyByDate = new Map<string, DailyWatchBar>();
  for (const bar of rawDaily) {
    const date = etDayKey(bar.t);
    if (!isSettledDay(date, now)) continue;
    dailyByDate.set(date, {
      date,
      t: bar.t,
      o: roundPrice(bar.o),
      h: roundPrice(bar.h),
      l: roundPrice(bar.l),
      c: roundPrice(bar.c),
      v: Math.round(bar.v),
    });
  }

  const bars = [...dailyByDate.values()].sort((a, b) => a.date.localeCompare(b.date));

  const fineByDay = groupByEtDay(rawFine);
  const hourlyByDay = groupByEtDay(rawHourly);

  const profiles: Record<string, DailyVolumeProfile> = {};
  let fiveMinDays = 0;
  let fifteenMinDays = 0;
  let hourlyDays = 0;
  let degradedDays = 0;

  for (const bar of bars) {
    const fineBars = fineByDay.get(bar.date);
    if (fineBars && fineBars.length > 0) {
      const profile = buildDayVolumeProfile(bar, fineBars, fineInterval);
      if (profile) {
        profiles[bar.date] = profile;
        if (fineInterval === "5m") fiveMinDays += 1;
        else fifteenMinDays += 1;
        continue;
      }
    }

    const hourBars = hourlyByDay.get(bar.date);
    if (hourBars && hourBars.length > 0) {
      const profile = buildDayVolumeProfile(bar, hourBars, "1h");
      if (profile) {
        profiles[bar.date] = profile;
        hourlyDays += 1;
        continue;
      }
    }

    degradedDays += 1;
  }

  return {
    version: CACHE_VERSION,
    ticker: symbol,
    bars,
    profiles,
    settledThrough: bars.at(-1)?.date ?? "",
    updatedAt: now.toISOString(),
    nextUpdateEt: schedule.nextUpdateEt,
    waitingClose30: schedule.waitingClose30,
    stats: {
      totalDays: bars.length,
      fiveMinDays,
      fifteenMinDays,
      hourlyDays,
      degradedDays,
    },
  };
}

export const getDailyVolumeProfile = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = input as { ticker?: unknown; v?: unknown };
    const ticker = String(raw?.ticker ?? "")
      .trim()
      .toUpperCase();
    if (!/^[A-Z0-9.-]{1,16}$/.test(ticker)) throw new Error("无效代码");
    const v = Number(raw?.v ?? CACHE_VERSION);
    return { ticker, v: Number.isFinite(v) ? v : CACHE_VERSION };
  })
  .handler(async ({ data, context }): Promise<DailyVolumeProfileResponse> => {
    await requireActive(context.userId);
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    await sql`
      create table if not exists daily_vp_cache (
        ticker text primary key,
        payload jsonb not null,
        updated_at timestamptz not null default now()
      )
    `;

    const now = new Date();
    const schedule = settlementSchedule(now);

    const cached = await sql<{ payload: DailyVolumeProfileResponse | string; updated_at: string }>`
      select payload,
             to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as updated_at
      from daily_vp_cache
      where ticker = ${data.ticker}
    `;

    const row = cached[0];
    if (row) {
      const updatedMs = new Date(row.updated_at).getTime();
      if (Number.isFinite(updatedMs) && updatedMs >= schedule.lastClose30.getTime()) {
        const parsed =
          typeof row.payload === "string"
            ? (JSON.parse(row.payload) as DailyVolumeProfileResponse)
            : row.payload;
        if (
          parsed &&
          parsed.version === CACHE_VERSION &&
          Array.isArray(parsed.bars) &&
          parsed.bars.length > 0
        ) {
          // Verify cached profiles actually contain segmented POC fields (defensive against stale rows)
          const sampleProfile = Object.values(parsed.profiles ?? {})[0];
          const hasSessionPoc =
            !sampleProfile ||
            ("morningPoc" in sampleProfile.sessions &&
              "middayPoc" in sampleProfile.sessions &&
              "afternoonPoc" in sampleProfile.sessions);
          if (hasSessionPoc) {
            return {
              ...parsed,
              waitingClose30: schedule.waitingClose30,
              nextUpdateEt: schedule.nextUpdateEt,
            };
          }
        }
      }
    }

    const fresh = await computeDailyVolumeProfile(data.ticker, now);
    if (fresh.bars.length > 0) {
      await sql`
        insert into daily_vp_cache (ticker, payload, updated_at)
        values (${data.ticker}, ${JSON.stringify(fresh)}::jsonb, now())
        on conflict (ticker) do update
        set payload = excluded.payload, updated_at = now()
      `;
    }
    return fresh;
  });

const INTRADAY_DETAIL_VERSION = 1;

function defaultTimezoneForTicker(ticker: string) {
  if (ticker.endsWith(".HK")) return "Asia/Hong_Kong";
  if (ticker.endsWith(".SS") || ticker.endsWith(".SZ")) return "Asia/Shanghai";
  return "America/New_York";
}

async function fetchYahooWindow(
  ticker: string,
  interval: "1m" | "5m" | "15m" | "1h",
  period1: number,
  period2: number,
): Promise<{ bars: RawCandle[]; timezone: string }> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=${interval}&period1=${period1}&period2=${period2}&includePrePost=false`;
  const response = await fetch(url, { headers: HEADERS });
  if (!response.ok) return { bars: [], timezone: defaultTimezoneForTicker(ticker) };
  const body = (await response.json()) as {
    chart?: {
      result?: Array<{
        meta?: { exchangeTimezoneName?: string };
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
  const timezone = result?.meta?.exchangeTimezoneName || defaultTimezoneForTicker(ticker);
  const times = result?.timestamp ?? [];
  const quote = result?.indicators?.quote?.[0];
  if (!quote) return { bars: [], timezone };
  const bars: RawCandle[] = [];
  for (let i = 0; i < times.length; i += 1) {
    const o = quote.open?.[i];
    const h = quote.high?.[i];
    const l = quote.low?.[i];
    const c = quote.close?.[i];
    const v = quote.volume?.[i];
    if (o == null || h == null || l == null || c == null) continue;
    if (![o, h, l, c].every(Number.isFinite)) continue;
    bars.push({
      t: times[i] * 1000,
      o,
      h,
      l,
      c,
      v: v != null && Number.isFinite(v) && v >= 0 ? v : 0,
    });
  }
  return { bars, timezone };
}

async function computeDayIntradayDetail(
  ticker: string,
  date: string,
  now = new Date(),
): Promise<DayIntradayDetailResponse> {
  const symbol = ticker.trim().toUpperCase();
  const fallbackTz = defaultTimezoneForTicker(symbol);
  const targetMidnightUtc = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(targetMidnightUtc)) {
    return {
      version: INTRADAY_DETAIL_VERSION,
      ticker: symbol,
      date,
      timezone: fallbackTz,
      available: false,
      interval: null,
      reason: "无效交易日期",
      points: [],
      totalVolume: 0,
      high: null,
      low: null,
      vwapClose: null,
    };
  }

  const daysAgo = Math.floor((now.getTime() - targetMidnightUtc) / (24 * 60 * 60 * 1000));
  if (daysAgo > 730) {
    return {
      version: INTRADAY_DETAIL_VERSION,
      ticker: symbol,
      date,
      timezone: fallbackTz,
      available: false,
      interval: null,
      reason: "该历史日期暂无分时明细数据（超过 Yahoo Finance 730 天分时回溯上限）",
      points: [],
      totalVolume: 0,
      high: null,
      low: null,
      vwapClose: null,
    };
  }

  // Pad ±14 hours around UTC day boundaries so both US (UTC-5/-4) and HK (UTC+8) sessions are fully covered
  const period1 = Math.floor(targetMidnightUtc / 1000) - 14 * 3600;
  const period2 = Math.floor(targetMidnightUtc / 1000) + 38 * 3600;

  const intervalsToTry: Array<"1m" | "5m" | "15m" | "1h"> =
    daysAgo <= 30
      ? ["1m", "5m", "15m", "1h"]
      : daysAgo <= 60
        ? ["5m", "15m", "1h"]
        : ["1h"];

  for (const interval of intervalsToTry) {
    try {
      const { bars, timezone } = await fetchYahooWindow(symbol, interval, period1, period2);
      const points = buildIntradayPoints(bars, date, timezone);
      if (points.length > 0) {
        let totalVolume = 0;
        let high = Number.NEGATIVE_INFINITY;
        let low = Number.POSITIVE_INFINITY;
        for (const pt of points) {
          totalVolume += pt.v;
          if (pt.h > high) high = pt.h;
          if (pt.l < low) low = pt.l;
        }
        return {
          version: INTRADAY_DETAIL_VERSION,
          ticker: symbol,
          date,
          timezone,
          available: true,
          interval,
          reason: null,
          points,
          totalVolume: Math.round(totalVolume),
          high: Number.isFinite(high) ? roundPrice(high) : null,
          low: Number.isFinite(low) ? roundPrice(low) : null,
          vwapClose: points.at(-1)?.vwap ?? null,
        };
      }
    } catch {
      continue;
    }
  }

  return {
    version: INTRADAY_DETAIL_VERSION,
    ticker: symbol,
    date,
    timezone: fallbackTz,
    available: false,
    interval: null,
    reason: "该历史日期暂无分时明细数据",
    points: [],
    totalVolume: 0,
    high: null,
    low: null,
    vwapClose: null,
  };
}

export async function loadOrComputeDayIntradayDetail(
  sql: Awaited<ReturnType<(typeof import("@/lib/db"))["getSql"]>>,
  ticker: string,
  date: string,
): Promise<DayIntradayDetailResponse> {
  await sql`
    create table if not exists intraday_detail_cache (
      ticker text not null,
      trade_date text not null,
      payload jsonb not null,
      updated_at timestamptz not null default now(),
      primary key (ticker, trade_date)
    )
  `;

  const cached = await sql<{ payload: DayIntradayDetailResponse | string }>`
    select payload
    from intraday_detail_cache
    where ticker = ${ticker} and trade_date = ${date}
  `;
  const row = cached[0];
  if (row) {
    const parsed =
      typeof row.payload === "string"
        ? (JSON.parse(row.payload) as DayIntradayDetailResponse)
        : row.payload;
    if (parsed && parsed.version === INTRADAY_DETAIL_VERSION && parsed.available && parsed.points.length > 0) {
      return parsed;
    }
  }

  const fresh = await computeDayIntradayDetail(ticker, date);
  if (fresh.available && fresh.points.length > 0) {
    await sql`
      insert into intraday_detail_cache (ticker, trade_date, payload, updated_at)
      values (${ticker}, ${date}, ${JSON.stringify(fresh)}::jsonb, now())
      on conflict (ticker, trade_date) do update
      set payload = excluded.payload, updated_at = now()
    `;
  }
  return fresh;
}

export const getDayIntradayDetail = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = input as { ticker?: unknown; date?: unknown };
    const ticker = String(raw?.ticker ?? "")
      .trim()
      .toUpperCase();
    const date = String(raw?.date ?? "").trim();
    if (!/^[A-Z0-9.-]{1,16}$/.test(ticker)) throw new Error("无效代码");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("无效日期");
    return { ticker, date };
  })
  .handler(async ({ data, context }): Promise<DayIntradayDetailResponse> => {
    await requireActive(context.userId);
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    return loadOrComputeDayIntradayDetail(sql, data.ticker, data.date);
  });
