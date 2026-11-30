import { createServerFn } from "@tanstack/react-start";
import { requireActive } from "@/lib/access";
import { authMiddleware } from "@/lib/auth/middleware";
import { reviewPatterns } from "@/lib/patterns";
import { scanStructures, type StructureHit } from "@/lib/structures";
import { currentZoneLabel } from "@/lib/brief";
import { yahooCandles, type YahooCandle } from "@/lib/yahoo";

export type OpportunityItem = {
  ticker: string;
  name: string;
  close: string;
  frame: string;
  label: string;
  score: number;
  on: string;
  notes: string[];
  candles: { o: number; h: number; l: number; c: number }[];
  zone: string;
};

export type OpportunityBoard = {
  strong: OpportunityItem[];
  watch: OpportunityItem[];
  structure: OpportunityItem[];
};

function day(ms: number) {
  return new Date(ms).toISOString().slice(0, 10);
}

function weekKey(ms: number) {
  const date = new Date(ms);
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() - day + 1);
  return date.toISOString().slice(0, 10);
}

function toWeekly(bars: YahooCandle[]): YahooCandle[] {
  const weeks: YahooCandle[] = [];
  let key = "";
  for (const bar of bars) {
    const week = weekKey(bar.t);
    const last = weeks[weeks.length - 1];
    if (!last || week !== key) {
      weeks.push({ ...bar });
      key = week;
    } else {
      last.h = Math.max(last.h, bar.h);
      last.l = Math.min(last.l, bar.l);
      last.c = bar.c;
      last.v += bar.v;
      last.t = bar.t;
    }
  }
  return weeks;
}

async function barsFor(sql: Awaited<ReturnType<(typeof import("@/lib/db"))["getSql"]>>, ticker: string) {
  const cached = await sql<{ bars: YahooCandle[] | string }>`
    select bars from candle_cache where ticker = ${ticker}
  `;
  const raw = cached[0]?.bars;
  const stored = typeof raw === "string" ? (JSON.parse(raw) as YahooCandle[]) : raw;
  if (Array.isArray(stored) && stored.length > 0) return stored;
  return yahooCandles(ticker);
}

export const listOpportunities = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<OpportunityBoard> => {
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
    const rows = await sql<{ ticker: string; name: string; last_close: string; brief: string }>`
      select ticker, name, last_close, brief from levels order by ticker
    `;
    const strong: OpportunityItem[] = [];
    const watch: OpportunityItem[] = [];
    const structure: OpportunityItem[] = [];
    for (const row of rows) {
      const ticker = row.ticker.trim().toUpperCase();
      if (!ticker) continue;
      try {
        const daily = await barsFor(sql, ticker);
        if (daily.length < 3) continue;
        const weekly = toWeekly(daily);
        const dailyMarks = reviewPatterns(daily)
          .filter((mark) => mark.kind === "止跌" && mark.status === "live" && !mark.brokenOn && mark.score >= 60 && !mark.placeNote && !/失效|击破/.test(mark.explain))
          .map((mark) => ({ ...mark, frame: "日K" as const }));
        const weeklyMarks = reviewPatterns(weekly)
          .filter((mark) => mark.kind === "止跌" && mark.status === "live" && !mark.brokenOn && mark.score >= 60 && !mark.placeNote && !/失效|击破/.test(mark.explain))
          .map((mark) => ({ ...mark, frame: "周K" as const }));
        const best = [...dailyMarks, ...weeklyMarks].sort(
          (a, b) => b.score - a.score || b.signalOn.localeCompare(a.signalOn),
        )[0];
        if (best) {
          const bars = best.frame === "周K" ? weekly : daily;
          const idx = bars.findIndex((bar) => day(bar.t) === best.signalOn);
          const count = /启明|黄昏/.test(best.name) ? 3 : /抱线|孕线/.test(best.name) ? 2 : 1;
          const slice = idx >= 0 ? bars.slice(Math.max(0, idx - count + 1), idx + 1) : [];
          const item = {
            ticker,
            name: row.name,
            close: row.last_close,
            frame: best.frame,
            label: best.name,
            score: best.score,
            on: best.signalOn,
            notes: [] as string[],
            candles: slice.map((bar) => ({ o: bar.o, h: bar.h, l: bar.l, c: bar.c })),
            zone: currentZoneLabel(row.brief, row.last_close),
          };
          (best.score >= 85 ? strong : watch).push(item);
        }
        const hits: StructureHit[] = [...scanStructures(daily, "日K"), ...scanStructures(weekly, "周K")].filter(
          (hit) => hit.kind === "见底" && hit.missing.length === 0 && !hit.broken && !hit.brokenOn && !/失效|击破/.test(hit.status + hit.brokenNote),
        );
        if (hits.length > 0) {
          const lead = hits[0];
          const from = lead.points[0]?.on ?? "";
          const to = lead.points[lead.points.length - 1]?.on ?? lead.on;
          structure.push({
            ticker,
            name: row.name,
            close: row.last_close,
            frame: lead.frame,
            label: `${lead.name} · ${lead.status}`,
            score: 0,
            on: from && to ? `${from} → ${to}` : lead.on,
            notes: [...lead.points.map((point) => `${point.label} ${point.on}`), lead.measure, lead.nearNote].filter(Boolean),
            candles: [],
            zone: currentZoneLabel(row.brief, row.last_close),
          });
        }
      } catch {
        /* one ticker should not hide the board */
      }
    }
    const newest = (item: OpportunityItem) => {
      const parts = item.on.split("→").map((part) => part.trim());
      return parts[parts.length - 1] || item.on;
    };
    const byDate = (a: OpportunityItem, b: OpportunityItem) => newest(b).localeCompare(newest(a)) || a.ticker.localeCompare(b.ticker);
    strong.sort(byDate);
    watch.sort(byDate);
    structure.sort(byDate);
    return { strong, watch, structure };
  });
