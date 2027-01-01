import { createServerFn } from "@tanstack/react-start";
import { requireActive } from "@/lib/access";
import { authMiddleware } from "@/lib/auth/middleware";
import type { DualMaBar, DualMaTimeframe } from "@/lib/dual-ma-core";

export type DualMaMultiTimeframePayload = {
  ticker: string;
  name: string;
  regularMarketPrice: number | null;
  fetchedAt: string;
  brief: string;
  historyVersion?: number;
  frames: Record<DualMaTimeframe, DualMaBar[]>;
};

const HEADERS = { "user-agent": "Mozilla/5.0" };
const HISTORY_VERSION = 2;

// 2019-07-01 UTC for 1d (~126 trading days warmup before 2020-01-02 so MA120/EMA120 are full from 2020-01)
// 2017-08-28 UTC for 1wk (~122 weeks warmup before 2020-01 so weekly MA120/EMA120 are full from 2020-01)
const FRAME_PARAMS: Record<
  DualMaTimeframe,
  { interval: string; range?: string; period1?: number; includePrePost: boolean }
> = {
  "15m": { interval: "15m", range: "60d", includePrePost: true },
  "60m": { interval: "60m", range: "1y", includePrePost: true },
  "1d": { interval: "1d", period1: 1561939200, includePrePost: false },
  "1wk": { interval: "1wk", period1: 1503878400, includePrePost: false },
};

type CacheEntry = {
  payload: DualMaMultiTimeframePayload;
  expiresAt: number;
};

const MEMORY_CACHE = new Map<string, CacheEntry>();
const MEMORY_TTL_MS = 2 * 60 * 1000; // 2 minutes for intraday freshness
const DB_TTL_SECONDS = 120;

const ET_DAY_FMT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const ET_PARTS_FMT = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function etParts(ms: number) {
  const parts = ET_PARTS_FMT.formatToParts(new Date(ms));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: Number(get("hour")),
    minute: Number(get("minute")),
  };
}

function roundPrice(v: number) {
  return Math.round(v * 10000) / 10000;
}

async function fetchYahooFrame(
  ticker: string,
  timeframe: DualMaTimeframe,
): Promise<{ bars: DualMaBar[]; name: string; price: number | null }> {
  const cfg = FRAME_PARAMS[timeframe];
  const windowQs =
    cfg.period1 != null
      ? `period1=${cfg.period1}&period2=${Math.floor(Date.now() / 1000)}`
      : `range=${cfg.range ?? "1y"}`;
  const qs = `interval=${cfg.interval}&${windowQs}${cfg.includePrePost ? "&includePrePost=true" : "&includePrePost=false"}`;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?${qs}`;
  const response = await fetch(url, { headers: HEADERS });
  if (!response.ok) return { bars: [], name: "", price: null };

  const body = (await response.json()) as {
    chart?: {
      result?: Array<{
        meta?: {
          shortName?: string;
          longName?: string;
          regularMarketPrice?: number;
        };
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
  const name = (result?.meta?.shortName || result?.meta?.longName || "").trim();
  const price =
    result?.meta?.regularMarketPrice != null && Number.isFinite(result.meta.regularMarketPrice)
      ? result.meta.regularMarketPrice
      : null;

  if (!quote || times.length === 0) return { bars: [], name, price };

  const isIntraday = timeframe === "15m" || timeframe === "60m";
  const dedup = new Map<string | number, DualMaBar>();

  for (let i = 0; i < times.length; i += 1) {
    const sec = times[i];
    const o = quote.open?.[i];
    const h = quote.high?.[i];
    const l = quote.low?.[i];
    const c = quote.close?.[i];
    const v = quote.volume?.[i];
    if (sec == null || o == null || h == null || l == null || c == null) continue;
    if (![o, h, l, c].every(Number.isFinite) || h < l) continue;

    const ms = sec * 1000;

    if (isIntraday) {
      // Strictly include Pre-market + Regular + Post-market (ET 04:00 - 20:00), exclude overnight
      const p = etParts(ms);
      if (p.hour < 4 || p.hour >= 20) continue;
      const label = `${p.year}-${p.month}-${p.day} ${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")} ET`;
      dedup.set(sec, {
        t: ms,
        time: sec,
        label,
        o: roundPrice(o),
        h: roundPrice(h),
        l: roundPrice(l),
        c: roundPrice(c),
        v: v != null && Number.isFinite(v) && v >= 0 ? Math.round(v) : 0,
      });
    } else {
      const dayKey = ET_DAY_FMT.format(new Date(ms));
      dedup.set(dayKey, {
        t: ms,
        time: dayKey,
        label: dayKey,
        o: roundPrice(o),
        h: roundPrice(h),
        l: roundPrice(l),
        c: roundPrice(c),
        v: v != null && Number.isFinite(v) && v >= 0 ? Math.round(v) : 0,
      });
    }
  }

  const bars = [...dedup.values()].sort((a, b) => a.t - b.t);
  return { bars, name, price };
}

async function fetchAllFrames(ticker: string): Promise<DualMaMultiTimeframePayload> {
  const symbol = ticker.trim().toUpperCase();
  const [f15, f60, f1d, f1w] = await Promise.all([
    fetchYahooFrame(symbol, "15m").catch(() => ({ bars: [], name: "", price: null })),
    fetchYahooFrame(symbol, "60m").catch(() => ({ bars: [], name: "", price: null })),
    fetchYahooFrame(symbol, "1d").catch(() => ({ bars: [], name: "", price: null })),
    fetchYahooFrame(symbol, "1wk").catch(() => ({ bars: [], name: "", price: null })),
  ]);

  const name = f1d.name || f60.name || f15.name || f1w.name || symbol;
  const regularMarketPrice = f15.price ?? f60.price ?? f1d.price ?? f1w.price;

  return {
    ticker: symbol,
    name,
    regularMarketPrice,
    fetchedAt: new Date().toISOString(),
    brief: "",
    historyVersion: HISTORY_VERSION,
    frames: {
      "15m": f15.bars,
      "60m": f60.bars,
      "1d": f1d.bars,
      "1wk": f1w.bars,
    },
  };
}

async function fetchTickerBrief(
  sql: Awaited<ReturnType<(typeof import("@/lib/db"))["getSql"]>>,
  ticker: string,
): Promise<string> {
  try {
    const rows = await sql<{ brief: string }>`
      select brief from levels where upper(ticker) = ${ticker} limit 1
    `;
    return rows[0]?.brief ?? "";
  } catch {
    return "";
  }
}

export const getDualMaMarketData = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = input as { ticker?: unknown; force?: unknown };
    const ticker = String(raw?.ticker ?? "SPCX")
      .trim()
      .toUpperCase();
    if (!/^[A-Z0-9.-]{1,16}$/.test(ticker)) {
      throw new Error("无效股票代码");
    }
    return { ticker, force: Boolean(raw?.force) };
  })
  .handler(async ({ data, context }): Promise<DualMaMultiTimeframePayload> => {
    await requireActive(context.userId);
    const { ticker, force } = data;
    const now = Date.now();

    // Check short-term DB cache so SSR / multi-instance shares fresh fetches
    try {
      const { getSql } = await import("@/lib/db");
      const sql = await getSql();
      const briefPromise = fetchTickerBrief(sql, ticker);

      if (!force) {
        const mem = MEMORY_CACHE.get(ticker);
        if (mem && mem.expiresAt > now) {
          const brief = await briefPromise;
          return { ...mem.payload, brief };
        }
      }

      await sql`
        create table if not exists dual_ma_cache (
          ticker text primary key,
          payload jsonb not null,
          updated_at timestamptz not null default now()
        )
      `;
      if (!force) {
        const rows = await sql<{ payload: DualMaMultiTimeframePayload | string; fresh: boolean }>`
          select payload,
                 updated_at > now() - (${DB_TTL_SECONDS} * interval '1 second') as fresh
          from dual_ma_cache
          where ticker = ${ticker}
        `;
        const row = rows[0];
        if (row?.fresh) {
          const parsed =
            typeof row.payload === "string"
              ? (JSON.parse(row.payload) as DualMaMultiTimeframePayload)
              : row.payload;
          if (parsed?.frames && parsed.frames["1d"]?.length > 0 && parsed.historyVersion === HISTORY_VERSION) {
            const brief = await briefPromise;
            const merged = { ...parsed, brief };
            MEMORY_CACHE.set(ticker, { payload: merged, expiresAt: now + MEMORY_TTL_MS });
            return merged;
          }
        }
      }

      const [fresh, brief] = await Promise.all([fetchAllFrames(ticker), briefPromise]);
      const withBrief = { ...fresh, brief };
      if (fresh.frames["1d"].length > 0 || fresh.frames["15m"].length > 0) {
        MEMORY_CACHE.set(ticker, { payload: withBrief, expiresAt: now + MEMORY_TTL_MS });
        await sql`
          insert into dual_ma_cache (ticker, payload, updated_at)
          values (${ticker}, ${JSON.stringify(withBrief)}::jsonb, now())
          on conflict (ticker) do update
          set payload = excluded.payload, updated_at = now()
        `;
      }
      return withBrief;
    } catch {
      const fresh = await fetchAllFrames(ticker);
      if (fresh.frames["1d"].length > 0 || fresh.frames["15m"].length > 0) {
        MEMORY_CACHE.set(ticker, { payload: fresh, expiresAt: now + MEMORY_TTL_MS });
      }
      return fresh;
    }
  });

let drawingsTableReady = false;

async function ensureDrawingsTable(
  sql: Awaited<ReturnType<(typeof import("@/lib/db"))["getSql"]>>,
) {
  if (drawingsTableReady) return;
  await sql`
    create table if not exists dual_ma_drawings (
      user_id text not null,
      ticker text not null,
      timeframe text not null,
      drawings jsonb not null default '[]'::jsonb,
      updated_at timestamptz not null default now(),
      primary key (user_id, ticker, timeframe)
    )
  `;
  drawingsTableReady = true;
}

export type StoredChartDrawing = {
  id: string;
  shape: "line" | "ray" | "hline" | "arrow";
  style: "solid" | "dashed";
  color: string;
  lineWidth: number;
  p1: { logical: number; time?: string | number; price: number };
  p2: { logical: number; time?: string | number; price: number };
};

function sanitizeDrawings(raw: unknown): StoredChartDrawing[] {
  if (!Array.isArray(raw)) return [];
  const out: StoredChartDrawing[] = [];
  for (const item of raw.slice(0, 150)) {
    const d = item as Record<string, unknown> | null;
    if (!d || typeof d.id !== "string" || typeof d.color !== "string") continue;
    const shape = d.shape;
    if (shape !== "line" && shape !== "ray" && shape !== "hline" && shape !== "arrow") continue;
    const style = d.style === "dashed" ? "dashed" : "solid";
    const p1 = d.p1 as Record<string, unknown> | null;
    const p2 = d.p2 as Record<string, unknown> | null;
    if (
      !p1 ||
      !p2 ||
      typeof p1.price !== "number" ||
      !Number.isFinite(p1.price) ||
      typeof p2.price !== "number" ||
      !Number.isFinite(p2.price) ||
      typeof p1.logical !== "number" ||
      !Number.isFinite(p1.logical) ||
      typeof p2.logical !== "number" ||
      !Number.isFinite(p2.logical)
    ) {
      continue;
    }
    const cleanAnchor = (a: Record<string, unknown>) => ({
      logical: Number(a.logical),
      ...(typeof a.time === "string" || typeof a.time === "number" ? { time: a.time } : {}),
      price: Number(a.price),
    });
    out.push({
      id: d.id.slice(0, 64),
      shape,
      style,
      color: /^#[0-9a-fA-F]{6}$/.test(d.color) ? d.color.toUpperCase() : "#E11D48",
      lineWidth: typeof d.lineWidth === "number" && d.lineWidth >= 1 && d.lineWidth <= 6 ? d.lineWidth : 2,
      p1: cleanAnchor(p1),
      p2: cleanAnchor(p2),
    });
  }
  return out;
}

export const loadDualMaDrawings = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = input as { ticker?: unknown; timeframe?: unknown };
    const ticker = String(raw?.ticker ?? "").trim().toUpperCase();
    const timeframe = String(raw?.timeframe ?? "").trim();
    if (!/^[A-Z0-9.-]{1,16}$/.test(ticker)) throw new Error("无效股票代码");
    if (!["15m", "60m", "1d", "1wk"].includes(timeframe)) throw new Error("无效周期");
    return { ticker, timeframe };
  })
  .handler(async ({ data, context }): Promise<StoredChartDrawing[]> => {
    await requireActive(context.userId);
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    await ensureDrawingsTable(sql);
    const rows = await sql<{ drawings: StoredChartDrawing[] | string }>`
      select drawings from dual_ma_drawings
      where user_id = ${context.userId}
        and ticker = ${data.ticker}
        and timeframe = ${data.timeframe}
      limit 1
    `;
    const raw = rows[0]?.drawings;
    if (!raw) return [];
    const parsed = typeof raw === "string" ? (JSON.parse(raw) as unknown) : raw;
    return sanitizeDrawings(parsed);
  });

export const saveDualMaDrawings = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = input as { ticker?: unknown; timeframe?: unknown; drawings?: unknown };
    const ticker = String(raw?.ticker ?? "").trim().toUpperCase();
    const timeframe = String(raw?.timeframe ?? "").trim();
    if (!/^[A-Z0-9.-]{1,16}$/.test(ticker)) throw new Error("无效股票代码");
    if (!["15m", "60m", "1d", "1wk"].includes(timeframe)) throw new Error("无效周期");
    return { ticker, timeframe, drawings: sanitizeDrawings(raw?.drawings) };
  })
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    await requireActive(context.userId);
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    await ensureDrawingsTable(sql);
    await sql`
      insert into dual_ma_drawings (user_id, ticker, timeframe, drawings, updated_at)
      values (${context.userId}, ${data.ticker}, ${data.timeframe}, ${JSON.stringify(data.drawings)}::jsonb, now())
      on conflict (user_id, ticker, timeframe) do update
      set drawings = excluded.drawings, updated_at = now()
    `;
    return { ok: true };
  });
