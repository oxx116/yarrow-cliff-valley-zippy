import { createServerFn } from "@tanstack/react-start";
import type { Sql } from "@/lib/db";
import { requireActive } from "@/lib/access";
import { authMiddleware } from "@/lib/auth/middleware";

type EtParts = {
  year: number;
  month: number;
  day: number;
  weekday: string;
  hour: number;
  minute: number;
};

function etParts(date: Date): EtParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    weekday: get("weekday"),
    hour: Number(get("hour")),
    minute: Number(get("minute")),
  };
}

function previousDay(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day) - 24 * 60 * 60 * 1000);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

function beforeClock(parts: EtParts, hour: number, minute: number) {
  return parts.hour < hour || (parts.hour === hour && parts.minute < minute);
}

function atEt(year: number, month: number, day: number, hour: number, minute: number) {
  const daylight = new Date(Date.UTC(year, month - 1, day, hour + 4, minute, 0));
  const seen = etParts(daylight);
  if (seen.hour === hour && seen.minute === minute && seen.day === day) return daylight;
  return new Date(Date.UTC(year, month - 1, day, hour + 5, minute, 0));
}

/** Official close is taken once, at or after 16:30 ET. */
export function lastCloseInstant(now = new Date()) {
  const parts = etParts(now);
  let cursor = { year: parts.year, month: parts.month, day: parts.day };
  if (parts.weekday === "Sat" || parts.weekday === "Sun" || beforeClock(parts, 16, 5)) {
    cursor = previousDay(cursor.year, cursor.month, cursor.day);
  }
  for (let i = 0; i < 6; i += 1) {
    const instant = atEt(cursor.year, cursor.month, cursor.day, 16, 5);
    const weekday = etParts(instant).weekday;
    if (weekday !== "Sat" && weekday !== "Sun") return instant;
    cursor = previousDay(cursor.year, cursor.month, cursor.day);
  }
  return atEt(cursor.year, cursor.month, cursor.day, 16, 5);
}

export function openPullDue(now = new Date()) {
  const parts = etParts(now);
  if (parts.weekday === "Sat" || parts.weekday === "Sun") return false;
  return parts.hour === 9 && parts.minute >= 31 && parts.minute < 36;
}

export function openVerifyDue(now = new Date()) {
  const parts = etParts(now);
  if (parts.weekday === "Sat" || parts.weekday === "Sun") return false;
  return parts.hour === 9 && parts.minute >= 45 && parts.minute < 50;
}

export function closePullDue(now = new Date()) {
  const parts = etParts(now);
  if (parts.weekday === "Sat" || parts.weekday === "Sun") return false;
  return parts.hour === 16 && parts.minute >= 5;
}

export function closeVerifyDue(now = new Date()) {
  const parts = etParts(now);
  if (parts.weekday === "Sat" || parts.weekday === "Sun") return false;
  return parts.hour === 17 && parts.minute < 30;
}

export function lastOpenInstant(now = new Date()) {
  const parts = etParts(now);
  let cursor = { year: parts.year, month: parts.month, day: parts.day };
  if (parts.weekday === "Sat" || parts.weekday === "Sun" || beforeClock(parts, 9, 31)) {
    cursor = previousDay(cursor.year, cursor.month, cursor.day);
  }
  for (let i = 0; i < 6; i += 1) {
    const instant = atEt(cursor.year, cursor.month, cursor.day, 9, 31);
    const weekday = etParts(instant).weekday;
    if (weekday !== "Sat" && weekday !== "Sun") return instant;
    cursor = previousDay(cursor.year, cursor.month, cursor.day);
  }
  return atEt(cursor.year, cursor.month, cursor.day, 9, 31);
}

export function closeIsCurrent(storedIso: string | null, now = new Date()) {
  if (!storedIso) return false;
  const stored = new Date(storedIso).getTime();
  if (Number.isNaN(stored)) return false;
  return stored >= lastCloseInstant(now).getTime();
}

export function openIsCurrent(storedIso: string | null, now = new Date()) {
  if (!storedIso) return false;
  const stored = new Date(storedIso).getTime();
  if (Number.isNaN(stored)) return false;
  return stored >= lastOpenInstant(now).getTime();
}

function formatPrice(value: number) {
  return value.toFixed(4).replace(/\.?0+$/, "");
}

function formatFact(value: number) {
  return value.toFixed(2);
}

export type YahooFacts = {
  pe: string;
  dayHigh: string;
  dayLow: string;
  open: string;
  prevClose: string;
};

const headers = { "user-agent": "Mozilla/5.0" };

async function chartSession(ticker: string) {
  const response = await fetch(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=10d`,
    { headers },
  );
  if (!response.ok) return null;
  const body = (await response.json()) as {
    chart?: {
      result?: Array<{
        timestamp?: Array<number>;
        meta?: {
          regularMarketPrice?: number;
          regularMarketTime?: number;
          regularMarketDayHigh?: number;
          regularMarketDayLow?: number;
          shortName?: string;
          longName?: string;
        };
        indicators?: { quote?: Array<{ open?: Array<number | null>; close?: Array<number | null> }> };
      }>;
    };
  };
  const result = body.chart?.result?.[0];
  if (!result?.meta) return null;
  const opens = result.indicators?.quote?.[0]?.open ?? [];
  const closes = result.indicators?.quote?.[0]?.close ?? [];
  const stamps = result.timestamp ?? [];
  const filled: number[] = [];
  for (let i = 0; i < closes.length; i += 1) {
    if (opens[i] != null && closes[i] != null) filled.push(i);
  }
  if (filled.length === 0) return { meta: result.meta, open: null, openAt: null, close: null, closeAt: null, prevClose: null };
  const last = filled[filled.length - 1];
  const lastStamp = stamps[last];
  const now = etParts(new Date());
  const lastBar = lastStamp ? etParts(new Date(lastStamp * 1000)) : null;
  const todayBar = Boolean(
    lastBar && lastBar.year === now.year && lastBar.month === now.month && lastBar.day === now.day,
  );
  const previous = filled.length > 1 ? filled[filled.length - 2] : null;
  const marketOpen = !beforeClock(now, 9, 31);
  const marketClosed = !beforeClock(now, 16, 30);
  const openIndex = todayBar && marketOpen ? last : previous;
  const closeIndex = todayBar && !marketClosed ? previous : last;
  const openStamp = openIndex != null ? stamps[openIndex] : null;
  const closeStamp = closeIndex != null ? stamps[closeIndex] : null;
  return {
    meta: result.meta,
    open: openIndex != null ? opens[openIndex] : null,
    openAt: openStamp ? new Date(openStamp * 1000).toISOString() : null,
    close: closeIndex != null ? closes[closeIndex] : null,
    closeAt: closeStamp ? new Date(closeStamp * 1000).toISOString() : null,
    prevClose: previous != null ? closes[previous] : null,
  };
}

async function trailingPe(ticker: string) {
  const { execFile } = await import("node:child_process");
  const html = await new Promise<string>((resolve, reject) => {
    execFile(
      "curl",
      ["-fsSL", "-A", "Mozilla/5.0", "--max-time", "15", `https://finance.yahoo.com/quote/${ticker}`],
      { maxBuffer: 3_000_000 },
      (error, stdout) => {
        if (error) reject(error);
        else resolve(stdout);
      },
    );
  });
  const match =
    html.match(/trailingPE\\":\{\\"raw\\":([0-9.]+)/) ?? html.match(/trailingPE":\{"raw":([0-9.]+)/);
  if (!match) return "";
  const value = Number(match[1]);
  return Number.isFinite(value) ? formatFact(value) : "";
}

export async function yahooTodayOpen(symbol: string) {
  const ticker = symbol.trim().toUpperCase();
  if (!ticker) return null;
  const response = await fetch(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=5d`,
    { headers },
  );
  if (!response.ok) return null;
  const body = (await response.json()) as {
    chart?: {
      result?: Array<{
        timestamp?: Array<number>;
        meta?: { shortName?: string; longName?: string };
        indicators?: { quote?: Array<{ open?: Array<number | null> }> };
      }>;
    };
  };
  const result = body.chart?.result?.[0];
  const opens = result?.indicators?.quote?.[0]?.open ?? [];
  const stamps = result?.timestamp ?? [];
  for (let i = stamps.length - 1; i >= 0; i -= 1) {
    const open = opens[i];
    const stamp = stamps[i];
    if (open == null || !Number.isFinite(open) || !stamp) continue;
    const bar = etParts(new Date(stamp * 1000));
    const now = etParts(new Date());
    if (bar.year !== now.year || bar.month !== now.month || bar.day !== now.day) return null;
    return {
      open: formatPrice(open),
      name: (result?.meta?.longName || result?.meta?.shortName || "").trim(),
    };
  }
  return null;
}

const finnhubKey = process.env.FINNHUB_KEY || "dc27lr9r01qjj5fhin80dc27lr9r01qjj5fhin8g";

async function finnhubQuote(ticker: string) {
  const response = await fetch(
    `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(ticker)}&token=${finnhubKey}`,
    { headers },
  );
  if (!response.ok) return null;
  const body = (await response.json()) as { c?: number; o?: number; pc?: number; t?: number };
  if (!body || body.c == null || !Number.isFinite(body.c)) return null;
  const now = etParts(new Date());
  const beforeOpen = beforeClock(now, 9, 31);
  const marketClosed = !beforeClock(now, 16, 30);
  const closeDay = marketClosed && !beforeOpen ? now : etParts(lastCloseInstant());
  const closeAt = atEt(closeDay.year, closeDay.month, closeDay.day, 16, 5).toISOString();
  const openDay = beforeOpen ? etParts(lastOpenInstant()) : now;
  const openAt = atEt(openDay.year, openDay.month, openDay.day, 9, 31).toISOString();
  const price = beforeOpen || marketClosed ? body.c : body.pc ?? body.c;
  return {
    price: formatPrice(price),
    at: closeAt,
    open: body.o != null && Number.isFinite(body.o) && body.o > 0 ? formatPrice(body.o) : "",
    openAt,
    name: "",
  };
}

export async function yahooQuote(symbol: string) {
  const ticker = symbol.trim().toUpperCase();
  if (!ticker) return null;
  const finnhub = await finnhubQuote(ticker).catch(() => null);
  if (finnhub?.price) return finnhub;
  const session = await chartSession(ticker);
  const price = session?.close ?? session?.meta.regularMarketPrice;
  const time = session?.meta.regularMarketTime;
  if (price == null || !Number.isFinite(price) || !time) return null;
  return {
    price: formatPrice(price),
    at: session.closeAt ?? new Date(time * 1000).toISOString(),
    name: (session.meta.longName || session.meta.shortName || "").trim(),
    open: session.open != null && Number.isFinite(session.open) ? formatPrice(session.open) : "",
    openAt: session.openAt ?? "",
  };
}

export async function yahooFacts(symbol: string): Promise<YahooFacts> {
  const ticker = symbol.trim().toUpperCase();
  const empty = { pe: "", dayHigh: "", dayLow: "", open: "", prevClose: "" };
  if (!ticker) return empty;
  const session = await chartSession(ticker).catch(() => null);
  const meta = session?.meta;
  const pe = await trailingPe(ticker).catch(() => "");
  return {
    pe,
    dayHigh: meta?.regularMarketDayHigh != null ? formatFact(meta.regularMarketDayHigh) : "",
    dayLow: meta?.regularMarketDayLow != null ? formatFact(meta.regularMarketDayLow) : "",
    open: session?.open != null ? formatFact(session.open) : "",
    prevClose: session?.prevClose != null ? formatFact(session.prevClose) : "",
  };
}

export type YahooCandle = {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
};

export async function yahooCandles(symbol: string): Promise<YahooCandle[]> {
  const ticker = symbol.trim().toUpperCase();
  if (!ticker) return [];
  const response = await fetch(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=2y`,
    { headers },
  );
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
  const bars: YahooCandle[] = [];
  for (let i = 0; i < times.length; i += 1) {
    const o = quote.open?.[i];
    const h = quote.high?.[i];
    const l = quote.low?.[i];
    const c = quote.close?.[i];
    const v = quote.volume?.[i];
    if (o == null || h == null || l == null || c == null) continue;
    if (![o, h, l, c].every(Number.isFinite)) continue;
    bars.push({ t: times[i] * 1000, o, h, l, c, v: v != null && Number.isFinite(v) ? v : 0 });
  }
  return bars;
}

export async function refreshCandleCache(sql: Sql, ticker: string) {
  const symbol = ticker.trim().toUpperCase();
  if (!symbol) return;
  const bars = await yahooCandles(symbol);
  if (bars.length === 0) return;
  await sql`
    create table if not exists candle_cache (
      ticker text primary key,
      bars jsonb not null,
      updated_at timestamptz not null default now()
    )
  `;
  await sql`
    insert into candle_cache (ticker, bars, updated_at)
    values (${symbol}, ${JSON.stringify(bars)}::jsonb, now())
    on conflict (ticker) do update
    set bars = excluded.bars, updated_at = now()
  `;
}

export const getYahooCandles = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const ticker = String((input as { ticker?: unknown })?.ticker ?? "")
      .trim()
      .toUpperCase();
    if (!/^[A-Z0-9.]{1,16}$/.test(ticker)) throw new Error("无效代码");
    return { ticker };
  })
  .handler(async ({ data, context }) => {
    await requireActive(context.userId);
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    await sql`
      create table if not exists candle_cache (
        ticker text primary key,
        bars jsonb not null,
        updated_at timestamptz not null default now()
      )
    `;
    const cached = await sql<{ bars: YahooCandle[] | string; updated_at: string }>`
      select bars,
             to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as updated_at
      from candle_cache
      where ticker = ${data.ticker}
    `;
    const stored = cached[0];
    if (stored && closeIsCurrent(stored.updated_at)) {
      const bars = typeof stored.bars === "string" ? (JSON.parse(stored.bars) as YahooCandle[]) : stored.bars;
      if (Array.isArray(bars) && bars.length > 0) return bars;
    }
    const bars = await yahooCandles(data.ticker);
    if (bars.length > 0) {
      await sql`
        insert into candle_cache (ticker, bars, updated_at)
        values (${data.ticker}, ${JSON.stringify(bars)}::jsonb, now())
        on conflict (ticker) do update
        set bars = excluded.bars, updated_at = now()
      `;
    }
    return bars;
  });

export const getYahooFacts = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const ticker = String((input as { ticker?: unknown })?.ticker ?? "")
      .trim()
      .toUpperCase();
    if (!/^[A-Z0-9.]{1,16}$/.test(ticker)) throw new Error("无效代码");
    return { ticker };
  })
  .handler(async ({ data, context }) => {
    await requireActive(context.userId);
    return yahooFacts(data.ticker);
  });

async function yahooSessionCloses(symbol: string): Promise<number[]> {
  const response = await fetch(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=5m&range=1d&includePrePost=false`,
    { headers },
  );
  if (!response.ok) return [];
  const body = (await response.json()) as {
    chart?: {
      result?: Array<{
        timestamp?: number[];
        indicators?: { quote?: Array<{ close?: Array<number | null> }> };
      }>;
    };
  };
  const result = body.chart?.result?.[0];
  const times = result?.timestamp ?? [];
  const closes = result?.indicators?.quote?.[0]?.close ?? [];
  const points: { day: string; close: number }[] = [];
  for (let i = 0; i < times.length; i += 1) {
    const close = closes[i];
    if (close == null || !Number.isFinite(close)) continue;
    const day = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(times[i] * 1000));
    points.push({ day, close });
  }
  if (points.length < 2) return [];
  const session = points[points.length - 1].day;
  return points.filter((point) => point.day === session).map((point) => point.close);
}

export const getBoardSparks = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = (input as { tickers?: unknown })?.tickers;
    const tickers = Array.isArray(raw)
      ? [...new Set(raw.map((item) => String(item).trim().toUpperCase()).filter((item) => /^[A-Z0-9.]{1,16}$/.test(item)))].slice(0, 40)
      : [];
    return { tickers };
  })
  .handler(async ({ data, context }) => {
    await requireActive(context.userId);
    const sparks: Record<string, number[]> = {};
    if (data.tickers.length === 0) return sparks;
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    await sql`
      create table if not exists spark_cache (
        ticker text primary key,
        closes jsonb not null,
        updated_at timestamptz not null default now()
      )
    `;
    const cached = await sql.query<{ ticker: string; closes: number[] | string; fresh: boolean }>(
      `select ticker, closes, updated_at > now() - interval '5 minutes' as fresh
       from spark_cache where ticker = any($1::text[])`,
      [data.tickers],
    );
    const stale = new Set(data.tickers);
    for (const row of cached) {
      const closes = typeof row.closes === "string" ? (JSON.parse(row.closes) as number[]) : row.closes;
      if (!Array.isArray(closes) || closes.length < 2) continue;
      if (row.fresh) {
        sparks[row.ticker.toUpperCase()] = closes;
        stale.delete(row.ticker.toUpperCase());
      }
    }
    const missing = [...stale];
    let cursor = 0;
    async function pull() {
      while (cursor < missing.length) {
        const ticker = missing[cursor];
        cursor += 1;
        try {
          const closes = await yahooSessionCloses(ticker);
          if (closes.length < 2) continue;
          sparks[ticker] = closes;
          await sql`
            insert into spark_cache (ticker, closes, updated_at)
            values (${ticker}, ${JSON.stringify(closes)}::jsonb, now())
            on conflict (ticker) do update
            set closes = excluded.closes, updated_at = now()
          `;
        } catch {
          continue;
        }
      }
    }
    await Promise.all([pull(), pull(), pull(), pull(), pull(), pull()]);
    return sparks;
  });
