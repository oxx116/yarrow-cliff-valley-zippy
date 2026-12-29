import { execFile } from "node:child_process";
import { createServerFn } from "@tanstack/react-start";
import { requireActive } from "@/lib/access";
import { authMiddleware } from "@/lib/auth/middleware";
import {
  buildShortInterestLeaderboard,
  buildShortInterestPayload,
  parseYahooKeyStatsHtml,
  round2,
  toYahooSymbol,
  type FinraShortRow,
  type ShortInterestPayload,
  type ShortLeaderboardPayload,
  type ShortLeaderboardRowInput,
  type SplitEvent,
  type YahooShortSnapshot,
} from "@/lib/short-interest-core";

export type {
  ShortInterestPayload,
  ShortInterestPoint,
  ShortLeaderboardItem,
  ShortLeaderboardPayload,
} from "@/lib/short-interest-core";

const HEADERS = { "user-agent": "Mozilla/5.0" };
const MEMORY_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const DB_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const LEADERBOARD_DB_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours (FINRA publishes bi-monthly)
const MEMORY_CACHE = new Map<string, { payload: ShortInterestPayload; expiresAt: number }>();
let leaderboardMemCache: { payload: ShortLeaderboardPayload; expiresAt: number } | null = null;
let inflightLeaderboard: Promise<ShortLeaderboardPayload> | null = null;

const ET_DAY_FMT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

async function fetchYahooKeyStats(ticker: string): Promise<YahooShortSnapshot | null> {
  const sym = toYahooSymbol(ticker);
  const url = `https://finance.yahoo.com/quote/${encodeURIComponent(sym)}/key-statistics/`;
  try {
    const html = await new Promise<string>((resolve, reject) => {
      execFile(
        "curl",
        ["-fsSL", "--compressed", "-A", "Mozilla/5.0", "--max-time", "12", url],
        { maxBuffer: 5_000_000 },
        (error, stdout) => {
          if (error) reject(error);
          else resolve(stdout);
        },
      );
    });
    if (!html) return null;
    return parseYahooKeyStatsHtml(html);
  } catch {
    return null;
  }
}

async function fetchYahooSplits(ticker: string): Promise<SplitEvent[]> {
  const sym = toYahooSymbol(ticker);
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=1mo&range=5y&events=split`;
  try {
    const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(8000) });
    if (!response.ok) return [];
    const body = (await response.json()) as {
      chart?: {
        result?: Array<{
          events?: {
            splits?: Record<string, { date?: number; numerator?: number; denominator?: number }>;
          };
        }>;
      };
    };
    const splitsObj = body.chart?.result?.[0]?.events?.splits;
    if (!splitsObj) return [];
    const out: SplitEvent[] = [];
    for (const ev of Object.values(splitsObj)) {
      if (
        ev.date != null &&
        ev.numerator != null &&
        ev.denominator != null &&
        ev.numerator > 0 &&
        ev.denominator > 0
      ) {
        out.push({
          date: ET_DAY_FMT.format(new Date(ev.date * 1000)),
          factor: ev.numerator / ev.denominator,
        });
      }
    }
    return out.sort((a, b) => a.date.localeCompare(b.date));
  } catch {
    return [];
  }
}

async function queryFinraSymbol(symbolCode: string, startDate: string): Promise<FinraShortRow[]> {
  try {
    const res = await fetch(
      "https://api.finra.org/data/group/otcMarket/name/consolidatedShortInterest",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "user-agent": "Mozilla/5.0",
        },
        body: JSON.stringify({
          fields: [
            "settlementDate",
            "symbolCode",
            "currentShortPositionQuantity",
            "daysToCoverQuantity",
            "changePercent",
            "stockSplitFlag",
          ],
          compareFilters: [{ fieldName: "symbolCode", fieldValue: symbolCode, compareType: "EQUAL" }],
          dateRangeFilters: [{ fieldName: "settlementDate", startDate, endDate: "2099-12-31" }],
          limit: 100,
        }),
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!res.ok) return [];
    const text = await res.text();
    if (!text.trim()) return [];
    const parsed = JSON.parse(text) as Array<Record<string, unknown>>;
    if (!Array.isArray(parsed)) return [];
    const rows: FinraShortRow[] = [];
    for (const r of parsed) {
      const date = typeof r.settlementDate === "string" ? r.settlementDate : "";
      const qty = Number(r.currentShortPositionQuantity);
      if (!date || !Number.isFinite(qty) || qty < 0) continue;
      const dtc = r.daysToCoverQuantity != null ? Number(r.daysToCoverQuantity) : null;
      const chg = r.changePercent != null ? Number(r.changePercent) : null;
      rows.push({
        settlementDate: date,
        currentShortPositionQuantity: qty,
        daysToCoverQuantity: dtc != null && Number.isFinite(dtc) ? round2(dtc) : null,
        changePercent: chg != null && Number.isFinite(chg) ? round2(chg) : null,
        stockSplitFlag: typeof r.stockSplitFlag === "string" ? r.stockSplitFlag : null,
      });
    }
    return rows;
  } catch {
    return [];
  }
}

async function fetchFinraShortHistory(ticker: string): Promise<FinraShortRow[]> {
  const startDate = new Date(Date.now() - 1115 * 86400 * 1000).toISOString().slice(0, 10);
  const clean = ticker.trim().toUpperCase();
  const compact = clean.replace(/[.-]/g, "");
  const rows = await queryFinraSymbol(compact, startDate);
  if (rows.length > 0) return rows;
  if (clean !== compact) {
    return queryFinraSymbol(clean, startDate);
  }
  return [];
}

export const getShortInterest = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = (input ?? {}) as { ticker?: unknown; force?: unknown };
    const ticker = String(raw.ticker ?? "")
      .trim()
      .toUpperCase();
    if (!/^[A-Z0-9.-]{1,16}$/.test(ticker)) throw new Error("无效股票代码");
    return { ticker, force: Boolean(raw.force) };
  })
  .handler(async ({ data, context }): Promise<ShortInterestPayload> => {
    await requireActive(context.userId);
    const { ticker, force } = data;
    const now = Date.now();

    if (!force) {
      const mem = MEMORY_CACHE.get(ticker);
      if (mem && mem.expiresAt > now) return mem.payload;
    }

    const { getSql } = await import("@/lib/db");
    const sql = await getSql();

    await sql`
      create table if not exists short_interest_cache (
        ticker text primary key,
        payload jsonb not null,
        updated_at timestamptz not null default now()
      )
    `;

    if (!force) {
      const cached = await sql<{ payload: ShortInterestPayload | string; updated_at: string }>`
        select payload,
               to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as updated_at
        from short_interest_cache
        where ticker = ${ticker}
      `;
      const row = cached[0];
      if (row) {
        const updatedMs = new Date(row.updated_at).getTime();
        if (Number.isFinite(updatedMs) && now - updatedMs < DB_TTL_MS) {
          const parsed =
            typeof row.payload === "string"
              ? (JSON.parse(row.payload) as ShortInterestPayload)
              : row.payload;
          if (parsed && Array.isArray(parsed.points) && parsed.rangeYears === 3) {
            MEMORY_CACHE.set(ticker, { payload: parsed, expiresAt: now + MEMORY_TTL_MS });
            return parsed;
          }
        }
      }
    }

    const [yahoo, finraRows, splits] = await Promise.all([
      fetchYahooKeyStats(ticker),
      fetchFinraShortHistory(ticker),
      fetchYahooSplits(ticker),
    ]);

    const payload = buildShortInterestPayload(ticker, yahoo, finraRows, splits);

    if (payload.points.length > 0 || payload.shortPctFloat != null || payload.shortPctOut != null) {
      await sql`
        insert into short_interest_cache (ticker, payload, updated_at)
        values (${ticker}, ${JSON.stringify(payload)}::jsonb, now())
        on conflict (ticker) do update
        set payload = excluded.payload, updated_at = now()
      `;
      MEMORY_CACHE.set(ticker, { payload, expiresAt: now + MEMORY_TTL_MS });
    }

    return payload;
  });

async function computeLeaderboard(force: boolean): Promise<ShortLeaderboardPayload> {
  const now = Date.now();
  const { getSql } = await import("@/lib/db");
  const sql = await getSql();

  await sql`
    create table if not exists short_interest_summary_cache (
      ticker text primary key,
      short_pct_float double precision,
      short_pct_out double precision,
      shares_short bigint,
      days_to_cover double precision,
      as_of_date text not null default '',
      updated_at timestamptz not null default now()
    )
  `;

  await sql`
    create table if not exists short_interest_leaderboard_cache (
      id text primary key,
      payload jsonb not null,
      updated_at timestamptz not null default now()
    )
  `;

  if (!force) {
    const snapRows = await sql<{ payload: ShortLeaderboardPayload | string; updated_at: string }>`
      select payload,
             to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as updated_at
      from short_interest_leaderboard_cache
      where id = 'top50'
    `;
    const snap = snapRows[0];
    if (snap) {
      const updatedMs = new Date(snap.updated_at).getTime();
      if (Number.isFinite(updatedMs) && now - updatedMs < LEADERBOARD_DB_TTL_MS) {
        const parsed =
          typeof snap.payload === "string"
            ? (JSON.parse(snap.payload) as ShortLeaderboardPayload)
            : snap.payload;
        if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
          leaderboardMemCache = { payload: parsed, expiresAt: now + MEMORY_TTL_MS };
          return parsed;
        }
      }
    }
  }

  const levelRows = await sql<{ ticker: string; name: string }>`
    select ticker, name from levels order by ticker
  `;

  const cachedSummaries = await sql<{
    ticker: string;
    short_pct_float: number | null;
    short_pct_out: number | null;
    shares_short: string | number | null;
    days_to_cover: number | null;
    as_of_date: string;
    updated_at: string;
  }>`
    select ticker,
           short_pct_float,
           short_pct_out,
           shares_short,
           days_to_cover,
           as_of_date,
           to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as updated_at
    from short_interest_summary_cache
  `;

  const summaryMap = new Map<
    string,
    {
      shortPctFloat: number | null;
      shortPctOut: number | null;
      sharesShort: number | null;
      daysToCover: number | null;
      asOfDate: string;
      fresh: boolean;
    }
  >();

  for (const row of cachedSummaries) {
    const sym = row.ticker.trim().toUpperCase();
    const updatedMs = new Date(row.updated_at).getTime();
    summaryMap.set(sym, {
      shortPctFloat: row.short_pct_float != null ? Number(row.short_pct_float) : null,
      shortPctOut: row.short_pct_out != null ? Number(row.short_pct_out) : null,
      sharesShort: row.shares_short != null ? Number(row.shares_short) : null,
      daysToCover: row.days_to_cover != null ? Number(row.days_to_cover) : null,
      asOfDate: row.as_of_date || "",
      fresh: Number.isFinite(updatedMs) && now - updatedMs < LEADERBOARD_DB_TTL_MS,
    });
  }

  const collected: ShortLeaderboardRowInput[] = [];
  const needFetch: Array<{ ticker: string; name: string }> = [];

  for (const row of levelRows) {
    const sym = row.ticker.trim().toUpperCase();
    if (!sym) continue;
    const hit = summaryMap.get(sym);
    if (!force && hit && hit.fresh) {
      collected.push({
        ticker: sym,
        name: row.name || sym,
        shortPctFloat: hit.shortPctFloat,
        shortPctOut: hit.shortPctOut,
        sharesShort: hit.sharesShort,
        daysToCover: hit.daysToCover,
        asOfDate: hit.asOfDate,
      });
      continue;
    }
    needFetch.push({ ticker: sym, name: row.name || sym });
  }

  // Bounded parallel Yahoo key-statistics fetch (14 workers, incrementally persisted to DB)
  let cursor = 0;
  const worker = async () => {
    while (cursor < needFetch.length) {
      const current = needFetch[cursor];
      cursor += 1;
      try {
        const snap = await fetchYahooKeyStats(current.ticker);
        const pctFloat =
          snap?.shortPercentOfFloat != null ? round2(snap.shortPercentOfFloat * 100) : null;
        const pctOut =
          snap?.sharesPercentSharesOut != null ? round2(snap.sharesPercentSharesOut * 100) : null;
        const shares = snap?.sharesShort != null ? Math.round(snap.sharesShort) : null;
        const dtc = snap?.shortRatio != null ? round2(snap.shortRatio) : null;
        const asOf = snap?.dateShortInterest ?? "";

        await sql`
          insert into short_interest_summary_cache (
            ticker, short_pct_float, short_pct_out, shares_short, days_to_cover, as_of_date, updated_at
          )
          values (${current.ticker}, ${pctFloat}, ${pctOut}, ${shares}, ${dtc}, ${asOf}, now())
          on conflict (ticker) do update set
            short_pct_float = excluded.short_pct_float,
            short_pct_out = excluded.short_pct_out,
            shares_short = excluded.shares_short,
            days_to_cover = excluded.days_to_cover,
            as_of_date = excluded.as_of_date,
            updated_at = now()
        `;

        collected.push({
          ticker: current.ticker,
          name: current.name,
          shortPctFloat: pctFloat,
          shortPctOut: pctOut,
          sharesShort: shares,
          daysToCover: dtc,
          asOfDate: asOf,
        });
      } catch {
        const fallback = summaryMap.get(current.ticker);
        if (fallback) {
          collected.push({
            ticker: current.ticker,
            name: current.name,
            shortPctFloat: fallback.shortPctFloat,
            shortPctOut: fallback.shortPctOut,
            sharesShort: fallback.sharesShort,
            daysToCover: fallback.daysToCover,
            asOfDate: fallback.asOfDate,
          });
        }
      }
    }
  };

  const concurrency = Math.min(14, needFetch.length);
  if (concurrency > 0) {
    await Promise.all(Array.from({ length: concurrency }, () => worker()));
  }

  const payload = buildShortInterestLeaderboard(collected, 50);

  if (payload.items.length > 0) {
    await sql`
      insert into short_interest_leaderboard_cache (id, payload, updated_at)
      values ('top50', ${JSON.stringify(payload)}::jsonb, now())
      on conflict (id) do update
      set payload = excluded.payload, updated_at = now()
    `;
    leaderboardMemCache = { payload, expiresAt: now + MEMORY_TTL_MS };
  }

  return payload;
}

export const getShortInterestLeaderboard = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const raw = (input ?? {}) as { force?: unknown };
    return { force: Boolean(raw.force) };
  })
  .handler(async ({ data, context }): Promise<ShortLeaderboardPayload> => {
    await requireActive(context.userId);
    const now = Date.now();
    if (!data.force && leaderboardMemCache && leaderboardMemCache.expiresAt > now) {
      return leaderboardMemCache.payload;
    }
    if (!data.force && inflightLeaderboard) {
      return inflightLeaderboard;
    }
    const task = computeLeaderboard(data.force).finally(() => {
      if (inflightLeaderboard === task) inflightLeaderboard = null;
    });
    inflightLeaderboard = task;
    return task;
  });
