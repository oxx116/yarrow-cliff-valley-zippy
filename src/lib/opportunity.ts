import { createServerFn } from "@tanstack/react-start";
import { requireActive } from "@/lib/access";
import { authMiddleware } from "@/lib/auth/middleware";
import type { Sql } from "@/lib/db";
import { reviewPatterns } from "@/lib/patterns";
import { structurePriorityOf } from "@/lib/three-read";
import { scanStructures, type StructureHit } from "@/lib/structures";
import { currentZoneLabel, isRightBreak, layoutChain, parseBrief, type Zone } from "@/lib/brief";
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
  direction?: "止跌" | "见顶";
  resonance?: boolean;
  resonanceNames?: string[];
  conflict?: boolean;
  deduction?: string;
  matchedSignals?: {
    name: string;
    frame: string;
    on: string;
    score: number;
    candles: { o: number; h: number; l: number; c: number }[];
  }[];
};

export type OpportunityBoard = {
  strong: OpportunityItem[];
  watch: OpportunityItem[];
  bottomIsland: OpportunityItem[];
  structure: OpportunityItem[];
  topStrong: OpportunityItem[];
  topWatch: OpportunityItem[];
  topIsland: OpportunityItem[];
  topStructure: OpportunityItem[];
  strongPressure: OpportunityItem[];
  strongSupport: OpportunityItem[];
  anomalies: OpportunityItem[];
};

const OPP_CACHE_VERSION = "v5";
const FAST_MEMORY_TTL_MS = 45_000; // 45s zero-DB-query hot hit
const ET_DAY_FMT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

let oppTablesReady = false;
let foldsTableReady = false;
let memoryOppCache: { signature: string; board: OpportunityBoard; checkedAt: number } | null = null;
let inFlightOppBuild: Promise<OpportunityBoard> | null = null;

export function invalidateOpportunityCache() {
  memoryOppCache = null;
}

function normalizeOppZones(list: Zone[]): Zone[] {
  return list
    .map((z) => {
      const a = Number(z.low);
      const b = Number(z.high);
      if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
      return a > b ? { ...z, low: z.high, high: z.low } : z;
    })
    .filter((z): z is Zone => z !== null);
}

/**
 * Compute real progress percentage (0..100) for sorting & display using dynamic layoutChain:
 * - inside a zone -> 0..100% within that active zone
 * - between nearest support & nearest resistance -> 0..100% across that corridor
 * - above all zones -> 100, below all zones -> 0
 */
function computeCurrentZonePct(brief: string, closeText: string): number {
  const price = Number(closeText);
  if (!brief || !closeText.trim() || !Number.isFinite(price)) return 50;
  const parsed = parseBrief(brief);
  const support = normalizeOppZones(parsed.support);
  const resistance = normalizeOppZones(parsed.resistance);
  if (support.length === 0 && resistance.length === 0) return 50;
  const chain = layoutChain(support, resistance, String(price));
  if (chain.current) {
    const lo = Number(chain.current.low);
    const hi = Number(chain.current.high);
    const span = hi - lo || 1;
    return Math.round(Math.max(0, Math.min(100, ((price - lo) / span) * 100)));
  }
  const nearestSup = chain.below[0];
  const nearestRes = chain.above[chain.above.length - 1];
  if (nearestSup && nearestRes) {
    const supEdge = Number(nearestSup.high);
    const resEdge = Number(nearestRes.low);
    const span = resEdge - supEdge > 0 ? resEdge - supEdge : 1;
    return Math.round(Math.max(0, Math.min(100, ((price - supEdge) / span) * 100)));
  }
  if (nearestSup) return 100;
  return 0;
}

function toIsoText(raw: unknown): string {
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? "" : raw.toISOString();
  return typeof raw === "string" ? raw : "";
}

function formatEtIsoDay(raw: unknown): string {
  const d = raw instanceof Date ? raw : new Date(toIsoText(raw));
  if (Number.isNaN(d.getTime())) return "";
  return ET_DAY_FMT.format(d);
}

function day(ms: number) {
  return new Date(ms).toISOString().slice(0, 10);
}

function weekKey(ms: number) {
  const date = new Date(ms);
  const d = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() - d + 1);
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

async function ensureOpportunityTables(sql: Sql) {
  if (oppTablesReady) return;
  await sql`
    create table if not exists candle_cache (
      ticker text primary key,
      bars jsonb not null,
      updated_at timestamptz not null default now()
    )
  `;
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
  await sql`
    create table if not exists opportunity_cache (
      id text primary key,
      signature text not null,
      payload jsonb not null,
      updated_at timestamptz not null default now()
    )
  `;
  oppTablesReady = true;
}

async function readSignatureAndSnapshot(sql: Sql): Promise<{
  signature: string;
  cachedSignature: string;
  cachedBoard: OpportunityBoard | null;
}> {
  const etToday = ET_DAY_FMT.format(new Date());
  const rows = await sql<{
    sig: string;
    cached_sig: string | null;
    payload: OpportunityBoard | string | null;
  }>`
    select
      coalesce((
        select count(*)::text || '|' ||
               coalesce(to_char(max(updated_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), '') || '|' ||
               coalesce(to_char(max(close_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), '') || '|' ||
               coalesce(to_char(max(open_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), '')
        from levels
      ), '')
      || '::' ||
      coalesce((
        select count(*)::text || '|' ||
               coalesce(to_char(max(updated_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), '')
        from candle_cache
      ), '') as sig,
      (select signature from opportunity_cache where id = 'main' limit 1) as cached_sig,
      (select payload from opportunity_cache where id = 'main' limit 1) as payload
  `;
  const row = rows[0];
  const signature = `${OPP_CACHE_VERSION}|${etToday}|${row?.sig ?? ""}`;
  let cachedBoard: OpportunityBoard | null = null;
  if (row?.payload) {
    const parsed = typeof row.payload === "string" ? (JSON.parse(row.payload) as OpportunityBoard) : row.payload;
    if (parsed && Array.isArray(parsed.strong) && Array.isArray(parsed.topStrong) && Array.isArray(parsed.bottomIsland)) {
      cachedBoard = parsed;
    }
  }
  return {
    signature,
    cachedSignature: row?.cached_sig ?? "",
    cachedBoard,
  };
}

async function computeOpportunityBoard(sql: Sql): Promise<OpportunityBoard> {
  await ensureOpportunityTables(sql);

  // 1. Bulk-load levels, cached candles, and existing zone_entries in parallel (3 queries total instead of 200+!)
  const [rows, cachedCandleRows, existingEntryRows] = await Promise.all([
    sql<{ ticker: string; name: string; last_close: string; last_open: string; brief: string }>`
      select ticker, name, last_close, last_open, brief from levels order by ticker
    `,
    sql<{ ticker: string; bars: YahooCandle[] | string }>`
      select ticker, bars from candle_cache
    `,
    sql<{ ticker: string; zone_key: string; entered_at: string | Date }>`
      select ticker, zone_key, entered_at from zone_entries
    `,
  ]);

  const candleMap = new Map<string, YahooCandle[]>();
  for (const row of cachedCandleRows) {
    const sym = row.ticker.trim().toUpperCase();
    const bars = typeof row.bars === "string" ? (JSON.parse(row.bars) as YahooCandle[]) : row.bars;
    if (Array.isArray(bars) && bars.length > 0) {
      candleMap.set(sym, bars);
    }
  }

  // 2. Fetch ONLY missing tickers with bounded concurrency (8 workers) and persist them into candle_cache!
  const missingTickers: string[] = [];
  for (const row of rows) {
    const sym = row.ticker.trim().toUpperCase();
    if (sym && !candleMap.has(sym)) {
      missingTickers.push(sym);
    }
  }
  if (missingTickers.length > 0) {
    let cursor = 0;
    const worker = async () => {
      while (cursor < missingTickers.length) {
        const ticker = missingTickers[cursor];
        cursor += 1;
        try {
          const fetched = await yahooCandles(ticker);
          if (fetched.length > 0) {
            candleMap.set(ticker, fetched);
            await sql`
              insert into candle_cache (ticker, bars, updated_at)
              values (${ticker}, ${JSON.stringify(fetched)}::jsonb, now())
              on conflict (ticker) do update
              set bars = excluded.bars, updated_at = now()
            `;
          }
        } catch {
          /* one ticker failing should not block the board */
        }
      }
    };
    const concurrency = Math.min(8, missingTickers.length);
    await Promise.all(Array.from({ length: concurrency }, () => worker()));
  }

  const strong: OpportunityItem[] = [];
  const watch: OpportunityItem[] = [];
  const bottomIsland: OpportunityItem[] = [];
  const structure: OpportunityItem[] = [];
  const topStrong: OpportunityItem[] = [];
  const topWatch: OpportunityItem[] = [];
  const topIsland: OpportunityItem[] = [];
  const topStructure: OpportunityItem[] = [];
  const strongPressure: OpportunityItem[] = [];
  const strongSupport: OpportunityItem[] = [];
  const anomalies: OpportunityItem[] = [];

  const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const eightyHoursAgo = new Date(Date.now() - 80 * 60 * 60 * 1000).toISOString();

  const existingEntryKeys = new Set(existingEntryRows.map((e) => `${e.ticker}|${e.zone_key}`));
  const pendingEntries: Array<{ ticker: string; key: string }> = [];
  const pendingBreakMap = new Map<string, { ticker: string; key: string; kind: string; breakDay: string }>();

  // 3. Pure in-memory analysis across all DB stocks (zero DB round-trips inside loop!)
  for (const row of rows) {
    const ticker = row.ticker.trim().toUpperCase();
    if (!ticker) continue;
    try {
      const daily = candleMap.get(ticker);
      if (!daily || daily.length < 3) continue;
      const weekly = toWeekly(daily);
      const dailyAll = reviewPatterns(daily).map((mark) => ({ ...mark, frame: "日K" as const }));
      const weeklyAll = reviewPatterns(weekly).map((mark) => ({ ...mark, frame: "周K" as const }));
      const allMarks: Array<(typeof dailyAll)[number] | (typeof weeklyAll)[number]> = [...dailyAll, ...weeklyAll];
      const isLiveValid = (mark: (typeof allMarks)[number], kind: "止跌" | "见顶") =>
        mark.kind === kind &&
        mark.status === "live" &&
        !mark.brokenOn &&
        mark.score >= 60 &&
        !mark.placeNote &&
        !/失效|击破|未确认/.test(mark.explain) &&
        mark.signalOn >= cutoff;

      const candlesForSignal = (frame: "日K" | "周K", signalOn: string, name: string) => {
        const bars = frame === "周K" ? weekly : daily;
        const idx = bars.findIndex((bar) => day(bar.t) === signalOn);
        const count = /岛形/.test(name) ? 5 : /启明|黄昏/.test(name) ? 3 : /抱线|孕线/.test(name) ? 2 : 1;
        const slice = idx >= 0 ? bars.slice(Math.max(0, idx - count + 1), idx + 1) : [];
        return slice.map((bar) => ({ o: bar.o, h: bar.h, l: bar.l, c: bar.c }));
      };

      const pickBestItem = (kind: "止跌" | "见顶", islandOnly: boolean): OpportunityItem | null => {
        const validList = allMarks
          .filter((mark) => {
            if (!isLiveValid(mark, kind)) return false;
            const isIsland = mark.name.includes("岛形");
            return islandOnly ? isIsland : !isIsland;
          })
          .sort(
            (a, b) =>
              structurePriorityOf(a.name) - structurePriorityOf(b.name) ||
              b.score - a.score ||
              b.signalOn.localeCompare(a.signalOn),
          );
        const best = validList[0];
        if (!best) return null;
        const bestCandles = candlesForSignal(best.frame, best.signalOn, best.name);

        const notes: string[] = [];
        if (islandOnly && best.explain) {
          notes.push(best.explain);
        }
        if (best.conflict) {
          notes.push(kind === "止跌" ? "多空分歧：同日伴随见顶信号" : "多空分歧：同日伴随止跌信号");
        }
        return {
          ticker,
          name: row.name,
          close: row.last_close,
          frame: best.frame,
          label: best.name,
          score: best.score,
          on: best.signalOn,
          notes,
          candles: bestCandles,
          zone: currentZoneLabel(row.brief, row.last_close),
          direction: kind,
          resonance: false,
          resonanceNames: [],
          conflict: Boolean(best.conflict),
          deduction: best.deduction ?? "",
        };
      };

      const bestBottom = pickBestItem("止跌", false);
      if (bestBottom) {
        (bestBottom.score >= 85 ? strong : watch).push(bestBottom);
      }
      const bestBottomIsland = pickBestItem("止跌", true);
      if (bestBottomIsland) {
        bottomIsland.push(bestBottomIsland);
      }
      const bestTop = pickBestItem("见顶", false);
      if (bestTop) {
        (bestTop.score >= 85 ? topStrong : topWatch).push(bestTop);
      }
      const bestTopIsland = pickBestItem("见顶", true);
      if (bestTopIsland) {
        topIsland.push(bestTopIsland);
      }

      const allStructures: StructureHit[] = [...scanStructures(daily, "日K"), ...scanStructures(weekly, "周K")].filter(
        (hit) => hit.missing.length === 0 && !hit.broken && !hit.brokenOn && !/失效|击破/.test(hit.status + hit.brokenNote),
      );
      const pushLeadStructure = (kind: "见底" | "见顶", target: OpportunityItem[]) => {
        const lead = allStructures.find((hit) => hit.kind === kind);
        if (!lead) return;
        const from = lead.points[0]?.on ?? "";
        const to = lead.points[lead.points.length - 1]?.on ?? lead.on;
        target.push({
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
          direction: kind === "见顶" ? "见顶" : "止跌",
        });
      };
      pushLeadStructure("见底", structure);
      pushLeadStructure("见顶", topStructure);

      // Strong zones and breaks (collected for batch DB upsert)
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

          let broken = false;
          if (z.origin === "压力") {
            if (isRight) broken = prices.some((p) => p > high);
            else broken = Number.isFinite(closePrice) && closePrice > high;
          } else {
            if (isEmpty || isWeak) broken = prices.some((p) => p < low);
            else broken = Number.isFinite(closePrice) && closePrice < low;
          }
          if (!broken && closeIn) {
            const composite = `${ticker}|${key}`;
            if (!existingEntryKeys.has(composite)) {
              existingEntryKeys.add(composite);
              pendingEntries.push({ ticker, key });
            }
            const span = high - low || 1;
            const pct = Math.round(((closePrice - low) / span) * 100);
            const item: OpportunityItem = {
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
            // Walk backward through the current unbroken run to find the TRUE first day price crossed the edge
            let firstBreakIdx = -1;
            for (let i = daily.length - 1; i >= 0; i -= 1) {
              const bar = daily[i];
              const didBreak =
                z.origin === "支撑"
                  ? bar.o < low || bar.c < low
                  : bar.o > high || bar.c > high;
              if (didBreak) {
                firstBreakIdx = i;
              } else {
                break;
              }
            }
            // Only treat as a genuine recent break if it actually crossed from unbroken -> broken (firstBreakIdx > 0)
            if (firstBreakIdx > 0) {
              const breakDay = new Date(daily[firstBreakIdx].t).toISOString();
              if (breakDay > eightyHoursAgo) {
                const composite = `${ticker}|${key}`;
                const prev = pendingBreakMap.get(composite);
                if (!prev || breakDay > prev.breakDay) {
                  pendingBreakMap.set(composite, { ticker, key, kind, breakDay });
                }
              }
            }
          }
        }
      }
    } catch {
      /* one ticker should not hide the board */
    }
  }

  // 4. Batch-persist ONLY new zone entries & refresh recent breaks cleanly (clearing stale false breaks)
  const pendingBreaks = [...pendingBreakMap.values()];
  await sql`delete from zone_breaks`;
  await Promise.all([
    pendingEntries.length > 0
      ? sql.query(
          `insert into zone_entries (ticker, zone_key)
           select * from unnest($1::text[], $2::text[])
           on conflict (ticker, zone_key) do nothing`,
          [pendingEntries.map((e) => e.ticker), pendingEntries.map((e) => e.key)],
        )
      : Promise.resolve(),
    pendingBreaks.length > 0
      ? sql.query(
          `insert into zone_breaks (ticker, zone_key, kind, broken_at)
           select t, k, kd, b::timestamptz
           from unnest($1::text[], $2::text[], $3::text[], $4::text[]) as u(t, k, kd, b)
           on conflict (ticker, zone_key) do update
           set broken_at = excluded.broken_at, kind = excluded.kind`,
          [
            pendingBreaks.map((b) => b.ticker),
            pendingBreaks.map((b) => b.key),
            pendingBreaks.map((b) => b.kind),
            pendingBreaks.map((b) => b.breakDay),
          ],
        )
      : Promise.resolve(),
  ]);

  const newest = (item: OpportunityItem) => {
    const parts = item.on.split("→").map((part) => part.trim());
    return parts[parts.length - 1] || item.on;
  };
  const byDate = (a: OpportunityItem, b: OpportunityItem) =>
    newest(b).localeCompare(newest(a)) || a.ticker.localeCompare(b.ticker);
  strong.sort(byDate);
  watch.sort(byDate);
  bottomIsland.sort(byDate);
  structure.sort(byDate);
  topStrong.sort(byDate);
  topWatch.sort(byDate);
  topIsland.sort(byDate);
  topStructure.sort(byDate);

  const [breaks, entries] = await Promise.all([
    sql<{ ticker: string; zone_key: string; kind: string; broken_at: string | Date }>`
      select ticker, zone_key, kind, broken_at from zone_breaks
      where broken_at > ${eightyHoursAgo}
      order by broken_at desc
    `,
    pendingEntries.length > 0
      ? sql<{ ticker: string; zone_key: string; entered_at: string | Date }>`
          select ticker, zone_key, entered_at from zone_entries
        `
      : Promise.resolve(existingEntryRows),
  ]);

  const rowMap = new Map(rows.map((r) => [r.ticker.trim().toUpperCase(), r]));
  for (const br of breaks) {
    const row = rowMap.get(br.ticker);
    if (!row) continue;
    const [low, high, origin, strength] = br.zone_key.split("|");
    const brokenIso = toIsoText(br.broken_at);
    const etDay = formatEtIsoDay(brokenIso);
    const pct = computeCurrentZonePct(row.brief, row.last_close);
    const strengthLabel = strength ? `${strength}` : "";
    anomalies.push({
      ticker: br.ticker,
      name: row.name,
      close: row.last_close,
      frame: "",
      label: `${br.kind}${strengthLabel}${origin} ${low}–${high}`,
      score: 0,
      on: etDay ? `ET ${etDay}` : "",
      notes: [],
      candles: [],
      zone: currentZoneLabel(row.brief, row.last_close),
      brief: row.brief,
      open: row.last_open,
      pct,
      enteredAt: brokenIso,
    });
  }

  const entryMap = new Map(entries.map((e) => [`${e.ticker}|${e.zone_key}`, toIsoText(e.entered_at)]));
  for (const item of [...strongPressure, ...strongSupport]) {
    const match = item.label.match(/(\d+(?:\.\d+)?)–(\d+(?:\.\d+)?)/);
    if (match) {
      const side = item.label.startsWith("压力") ? "压力" : "支撑";
      const strengthMatch = item.label.match(/（(超强|强|中|小)）/);
      const fullKey = strengthMatch ? `${match[1]}|${match[2]}|${side}|${strengthMatch[1]}` : "";
      const shortKey = `${match[1]}|${match[2]}|${side}`;
      item.enteredAt = (fullKey ? entryMap.get(`${item.ticker}|${fullKey}`) : undefined) ?? entryMap.get(`${item.ticker}|${shortKey}`) ?? "";
    }
  }
  const byEntered = (a: OpportunityItem, b: OpportunityItem) =>
    String(b.enteredAt ?? "").localeCompare(String(a.enteredAt ?? "")) || a.ticker.localeCompare(b.ticker);
  strongPressure.sort(byEntered);
  strongSupport.sort(byEntered);

  return {
    strong,
    watch,
    bottomIsland,
    structure,
    topStrong,
    topWatch,
    topIsland,
    topStructure,
    strongPressure,
    strongSupport,
    anomalies,
  };
}

export async function getOrBuildOpportunityBoard(sql: Sql, force = false): Promise<OpportunityBoard> {
  const now = Date.now();
  if (!force && memoryOppCache && now - memoryOppCache.checkedAt < FAST_MEMORY_TTL_MS) {
    return memoryOppCache.board;
  }

  await ensureOpportunityTables(sql);
  const { signature, cachedSignature, cachedBoard } = await readSignatureAndSnapshot(sql);

  if (!force) {
    if (memoryOppCache && memoryOppCache.signature === signature) {
      memoryOppCache.checkedAt = now;
      return memoryOppCache.board;
    }
    if (cachedBoard && cachedSignature === signature) {
      memoryOppCache = { signature, board: cachedBoard, checkedAt: now };
      return cachedBoard;
    }
  }

  // Coalesce concurrent cold builds onto a single in-flight promise (singleflight)
  if (inFlightOppBuild) {
    return inFlightOppBuild;
  }

  inFlightOppBuild = (async () => {
    const board = await computeOpportunityBoard(sql);
    const { signature: freshSig } = await readSignatureAndSnapshot(sql);
    memoryOppCache = { signature: freshSig, board, checkedAt: Date.now() };
    await sql`
      insert into opportunity_cache (id, signature, payload, updated_at)
      values ('main', ${freshSig}, ${JSON.stringify(board)}::jsonb, now())
      on conflict (id) do update
      set signature = excluded.signature, payload = excluded.payload, updated_at = now()
    `.catch(() => undefined);
    return board;
  })().finally(() => {
    inFlightOppBuild = null;
  });

  return inFlightOppBuild;
}

/** Background pre-warm called after daily closes finish refreshing so first visitor gets an instant cache hit. */
export async function prewarmOpportunityBoard(sql: Sql): Promise<void> {
  try {
    await getOrBuildOpportunityBoard(sql, true);
  } catch {
    /* background prewarm should never crash quote clock */
  }
}

export const listOpportunities = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<OpportunityBoard> => {
    await requireActive(context.userId);
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    try {
      return await getOrBuildOpportunityBoard(sql, false);
    } catch (err) {
      console.error("[opportunity] listOpportunities failed:", err);
      throw err;
    }
  });

async function ensureFolds(sql: Sql) {
  if (foldsTableReady) return;
  await sql`
    create table if not exists user_folds (
      user_id text primary key,
      folds jsonb not null default '{}'::jsonb
    )
  `;
  foldsTableReady = true;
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
