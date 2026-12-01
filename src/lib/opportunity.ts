import { createServerFn } from "@tanstack/react-start";
import { requireActive } from "@/lib/access";
import { authMiddleware } from "@/lib/auth/middleware";
import { reviewPatterns } from "@/lib/patterns";
import { scanStructures, type StructureHit } from "@/lib/structures";
import { currentZoneLabel, isRightBreak, parseBrief } from "@/lib/brief";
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
  brief?: string;
  open?: string;
  pct?: number;
  enteredAt?: string;
};

export type OpportunityBoard = {
  strong: OpportunityItem[];
  watch: OpportunityItem[];
  structure: OpportunityItem[];
  strongPressure: OpportunityItem[];
  strongSupport: OpportunityItem[];
  anomalies: OpportunityItem[];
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
    const rows = await sql<{ ticker: string; name: string; last_close: string; last_open: string; brief: string }>`
      select ticker, name, last_close, last_open, brief from levels order by ticker
    `;
    const strong: OpportunityItem[] = [];
    const watch: OpportunityItem[] = [];
    const structure: OpportunityItem[] = [];
    const strongPressure: OpportunityItem[] = [];
    const strongSupport: OpportunityItem[] = [];
    const anomalies: OpportunityItem[] = [];
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    await sql`
      create table if not exists zone_breaks (
        ticker text not null,
        zone_key text not null,
        kind text not null,
        broken_at timestamptz not null default now(),
        primary key (ticker, zone_key)
      )
    `;
    await sql`
      create table if not exists zone_entries (
        ticker text not null,
        zone_key text not null,
        entered_at timestamptz not null default now(),
        primary key (ticker, zone_key)
      )
    `;
    const tasks = rows.map(async (row) => {
      const ticker = row.ticker.trim().toUpperCase();
      if (!ticker) return;
      try {
        const daily = await barsFor(sql, ticker);
        if (daily.length < 3) return;
        const weekly = toWeekly(daily);
        const dailyMarks = reviewPatterns(daily)
          .filter((mark) => mark.kind === "止跌" && mark.status === "live" && !mark.brokenOn && mark.score >= 60 && !mark.placeNote && !/失效|击破/.test(mark.explain) && mark.signalOn >= cutoff)
          .map((mark) => ({ ...mark, frame: "日K" as const }));
        const weeklyMarks = reviewPatterns(weekly)
          .filter((mark) => mark.kind === "止跌" && mark.status === "live" && !mark.brokenOn && mark.score >= 60 && !mark.placeNote && !/失效|击破/.test(mark.explain) && mark.signalOn >= cutoff)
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
        // strong zones and breaks
        const closePrice = Number(row.last_close);
        const openPrice = Number(row.last_open);
        const prices = [closePrice, openPrice].filter((p) => Number.isFinite(p));
        if (prices.length > 0) {
          const parsed = parseBrief(row.brief);
          const zones = [
            ...parsed.support.map((z) => ({ ...z, origin: "支撑" as const })),
            ...parsed.resistance.map((z) => ({ ...z, origin: "压力" as const })),
          ];
          for (const z of zones) {
            if (z.strength !== "强" && z.strength !== "超强") continue;
            const low = Number(z.low);
            const high = Number(z.high);
            if (!Number.isFinite(low) || !Number.isFinite(high)) continue;
            const key = `${z.low}|${z.high}|${z.origin}|${z.strength}`;
            const closeIn = Number.isFinite(closePrice) && closePrice >= low && closePrice <= high;
            const isRight = isRightBreak(z.note);
            const isEmpty = /走空|做头|做顶|见顶/.test(z.note);
            const isWeak = /走弱/.test(z.note);
            // normal: only close breaks the edge
            let broken = false;
            if (z.origin === "压力") {
              if (isRight) broken = prices.some((p) => p > high);
              else broken = Number.isFinite(closePrice) && closePrice > high;
            } else {
              if (isEmpty || isWeak) broken = prices.some((p) => p < low);
              else broken = Number.isFinite(closePrice) && closePrice < low;
            }
            if (!broken && closeIn) {
              await sql`
                insert into zone_entries (ticker, zone_key)
                values (${ticker}, ${key})
                on conflict (ticker, zone_key) do nothing
              `;
              const span = high - low || 1;
              const pct = Math.round(((closePrice - low) / span) * 100);
              const item = {
                ticker,
                name: row.name,
                close: row.last_close,
                frame: "",
                label: `${z.origin}${z.low}–${z.high}（${z.strength}）`,
                score: 0,
                on: "",
                notes: [],
                candles: [],
                zone: currentZoneLabel(row.brief, row.last_close),
                brief: row.brief,
                open: row.last_open,
                pct,
              };
              if (z.origin === "压力") strongPressure.push(item);
              else strongSupport.push(item);
            }
            if (broken) {
              const kind = z.origin === "支撑" ? "跌破" : "涨破";
              // find the actual day the break happened from daily bars
              let breakDay = new Date().toISOString();
              for (let i = daily.length - 1; i >= 0; i--) {
                const bar = daily[i];
                const barOpen = bar.o;
                const barClose = bar.c;
                const didBreak = z.origin === "支撑"
                  ? (barOpen < low || barClose < low)
                  : (barOpen > high || barClose > high);
                if (didBreak) {
                  breakDay = new Date(bar.t).toISOString();
                  break;
                }
              }
              const eightyHoursAgo = new Date(Date.now() - 80 * 60 * 60 * 1000).toISOString();
              if (breakDay > eightyHoursAgo) {
                await sql`
                  insert into zone_breaks (ticker, zone_key, kind, broken_at)
                  values (${ticker}, ${key}, ${kind}, ${breakDay})
                  on conflict (ticker, zone_key) do update
                  set broken_at = ${breakDay}, kind = ${kind}
                  where zone_breaks.broken_at < ${eightyHoursAgo}
                `;
              }
            }
          }
        }
      } catch {
        /* one ticker should not hide the board */
      }
    });
    await Promise.all(tasks);
    const newest = (item: OpportunityItem) => {
      const parts = item.on.split("→").map((part) => part.trim());
      return parts[parts.length - 1] || item.on;
    };
    const byDate = (a: OpportunityItem, b: OpportunityItem) => newest(b).localeCompare(newest(a)) || a.ticker.localeCompare(b.ticker);
    strong.sort(byDate);
    watch.sort(byDate);
    structure.sort(byDate);
    const eightyHoursAgo = new Date(Date.now() - 80 * 60 * 60 * 1000).toISOString();
    const breaks = await sql<{ ticker: string; zone_key: string; kind: string; broken_at: string }>`
      select ticker, zone_key, kind, broken_at from zone_breaks
      where broken_at > ${eightyHoursAgo}
      order by broken_at desc
    `;
    const rowMap = new Map(rows.map((r) => [r.ticker.trim().toUpperCase(), r]));
    for (const br of breaks) {
      const row = rowMap.get(br.ticker);
      if (!row) continue;
      const [low, high, origin, strength] = br.zone_key.split("|");
      const et = new Date(br.broken_at).toLocaleDateString("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });
      const closeP = Number(row.last_close);
      const lo = Number(low);
      const hi = Number(high);
      const span = hi - lo || 1;
      const pct = Number.isFinite(closeP) ? Math.round(((closeP - lo) / span) * 100) : 50;
      const strengthLabel = strength ? `（${strength}）` : "";
      anomalies.push({
        ticker: br.ticker,
        name: row.name,
        close: row.last_close,
        frame: "",
        label: `${br.kind}${strengthLabel}${origin} ${low}–${high}`,
        score: 0,
        on: `ET ${et}`,
        notes: [],
        candles: [],
        zone: currentZoneLabel(row.brief, row.last_close),
        brief: row.brief,
        open: row.last_open,
        pct,
        enteredAt: br.broken_at,
      });
    }
    const entries = await sql<{ ticker: string; zone_key: string; entered_at: string }>`
      select ticker, zone_key, entered_at from zone_entries
    `;
    const entryMap = new Map(entries.map((e) => [`${e.ticker}|${e.zone_key}`, e.entered_at]));
    for (const item of [...strongPressure, ...strongSupport]) {
      const match = item.label.match(/(\d+(?:\.\d+)?)–(\d+(?:\.\d+)?)/);
      if (match) {
        const key = `${match[1]}|${match[2]}|${item.label.startsWith("压力") ? "压力" : "支撑"}`;
        item.enteredAt = entryMap.get(`${item.ticker}|${key}`) ?? "";
      }
    }
    const byEntered = (a: OpportunityItem, b: OpportunityItem) => (b.enteredAt ?? "").localeCompare(a.enteredAt ?? "") || a.ticker.localeCompare(b.ticker);
    strongPressure.sort(byEntered);
    strongSupport.sort(byEntered);
    return { strong, watch, structure, strongPressure, strongSupport, anomalies };
  });

async function ensureFolds(sql: Awaited<ReturnType<(typeof import("@/lib/db"))["getSql"]>>) {
  await sql`
    create table if not exists user_folds (
      user_id text primary key,
      folds jsonb not null default '{}'::jsonb
    )
  `;
}

export const loadFolds = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<Record<string, boolean>> => {
    await requireActive(context.userId);
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    await ensureFolds(sql);
    const rows = await sql<{ folds: Record<string, boolean> | string }>`
      select folds from user_folds where user_id = ${context.userId}
    `;
    const raw = rows[0]?.folds;
    if (!raw) return {};
    const parsed = typeof raw === "string" ? (JSON.parse(raw) as Record<string, boolean>) : raw;
    return parsed && typeof parsed === "object" ? parsed : {};
  });

export const saveFold = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const data = input as { key?: unknown; open?: unknown };
    const key = String(data.key ?? "").trim().slice(0, 80);
    if (!key) throw new Error("缺少板块");
    return { key, open: Boolean(data.open) };
  })
  .handler(async ({ data, context }) => {
    await requireActive(context.userId);
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    await ensureFolds(sql);
    const patch = JSON.stringify({ [data.key]: data.open });
    await sql`
      insert into user_folds (user_id, folds)
      values (${context.userId}, ${patch}::jsonb)
      on conflict (user_id) do update
      set folds = user_folds.folds || ${patch}::jsonb
    `;
    return { ok: true };
  });
