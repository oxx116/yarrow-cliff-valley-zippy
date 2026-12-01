import { t as __exportAll } from "./rolldown-runtime-D7D4PA-g.mjs";
import { n as createServerFn } from "./ssr.mjs";
import { t as createSsrRpc } from "./createSsrRpc-D75-wYbG.mjs";
import { t as authMiddleware } from "./middleware-BY4uWNcV.mjs";
import { d as refreshCandleCache } from "./yahoo-HaUMtrx3.mjs";
import { t as scanPatterns } from "./three-read-CbNUMv08.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/patterns-Dg4GPkxR.js
var patterns_exports = /* @__PURE__ */ __exportAll({
	getTechCandles: () => getTechCandles,
	refreshTechIfDue: () => refreshTechIfDue,
	reviewPatterns: () => reviewPatterns,
	settledBars: () => settledBars,
	syncPatternMarks: () => syncPatternMarks,
	techInstant: () => techInstant
});
function etDay(ms) {
	const parts = new Intl.DateTimeFormat("en-US", {
		timeZone: "America/New_York",
		year: "numeric",
		month: "2-digit",
		day: "2-digit"
	}).formatToParts(new Date(ms));
	const part = (type) => parts.find((item) => item.type === type)?.value ?? "";
	return `${part("year")}-${part("month")}-${part("day")}`;
}
function etClock(now = /* @__PURE__ */ new Date()) {
	const parts = new Intl.DateTimeFormat("en-US", {
		timeZone: "America/New_York",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		weekday: "short",
		hour: "2-digit",
		minute: "2-digit",
		hourCycle: "h23"
	}).formatToParts(now);
	const part = (type) => parts.find((item) => item.type === type)?.value ?? "";
	return {
		day: `${part("year")}-${part("month")}-${part("day")}`,
		weekday: part("weekday"),
		hour: Number(part("hour")),
		minute: Number(part("minute"))
	};
}
function atEt(year, month, day) {
	const daylight = new Date(Date.UTC(year, month - 1, day, 21, 0, 0));
	const seen = etClock(daylight);
	if (seen.hour === 17 && seen.day.endsWith(String(day).padStart(2, "0"))) return daylight;
	return new Date(Date.UTC(year, month - 1, day, 22, 0, 0));
}
function previousDay(year, month, day) {
	const date = /* @__PURE__ */ new Date(Date.UTC(year, month - 1, day) - 864e5);
	return {
		year: date.getUTCFullYear(),
		month: date.getUTCMonth() + 1,
		day: date.getUTCDate()
	};
}
/** The 17:00 ET print this module should already be using. */
function techInstant(now = /* @__PURE__ */ new Date()) {
	const clock = etClock(now);
	const [year, month, day] = clock.day.split("-").map(Number);
	let cursor = {
		year,
		month,
		day
	};
	if (clock.hour < 17 || clock.weekday === "Sat" || clock.weekday === "Sun") cursor = previousDay(year, month, day);
	for (let i = 0; i < 4; i += 1) {
		const instant = atEt(cursor.year, cursor.month, cursor.day);
		const weekday = etClock(instant).weekday;
		if (weekday !== "Sat" && weekday !== "Sun") return instant;
		cursor = previousDay(cursor.year, cursor.month, cursor.day);
	}
	return atEt(cursor.year, cursor.month, cursor.day);
}
function settledBars(bars, now = /* @__PURE__ */ new Date()) {
	const clock = etClock(now);
	if (!(clock.weekday !== "Sat" && clock.weekday !== "Sun" && clock.hour < 17)) return bars;
	return bars.filter((bar) => etDay(bar.t) < clock.day);
}
function num(value) {
	if (value == null || value === "") return null;
	const next = Number(value);
	return Number.isFinite(next) ? next : null;
}
var syncPatternMarks = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const raw = input;
	const ticker = String(raw.ticker ?? "").trim().toUpperCase();
	if (!/^[A-Z0-9.]{1,16}$/.test(ticker)) throw new Error("无效代码");
	return {
		ticker,
		bars: (Array.isArray(raw.bars) ? raw.bars : []).map((bar) => ({
			t: Number(bar.t),
			o: Number(bar.o),
			h: Number(bar.h),
			l: Number(bar.l),
			c: Number(bar.c),
			v: Number(bar.v) || 0
		})).filter((bar) => [
			bar.t,
			bar.o,
			bar.h,
			bar.l,
			bar.c
		].every(Number.isFinite))
	};
}).handler(createSsrRpc("42d4fe40094a67343716d95c93397b6ddeff4faeb36dd7be5e0ba67ad4f29ad6"));
function dataBars(bars, signalMs) {
	return bars.filter((bar) => bar.t > signalMs);
}
function breaks(bar, how, above, below) {
	if (how === "strict") {
		if (above != null && bar.h > above) return true;
		if (below != null && bar.l < below) return true;
		return false;
	}
	if (how === "touch") {
		if (above != null && bar.h >= above) return true;
		if (below != null && bar.l <= below) return true;
		return false;
	}
	if (how === "close-below") return below != null && bar.c < below;
	if (above != null && bar.c >= bar.o && bar.h > above) return true;
	if (below != null && bar.c < bar.o && bar.l < below) return true;
	return false;
}
function invertedBreak(later, above, below) {
	let confirmedAt = -1;
	for (let index = 0; index < later.length; index += 1) {
		const bar = later[index];
		if (confirmedAt < 0) {
			if (above != null && bar.c > above) confirmedAt = index;
			continue;
		}
		if (index - confirmedAt > 5) return void 0;
		if (below != null && bar.c < below) return bar;
	}
}
function reviewPatterns(bars) {
	const seeds = scanPatterns(bars);
	const marks = [];
	seeds.forEach((seed, index) => {
		if (/抱线|孕线/.test(seed.name) && Boolean(seed.placeNote) && Date.now() - seed.signalMs > 3456e5) return;
		const later = dataBars(bars, seed.signalMs);
		const how = String(seed.breakHow);
		const hit = how === "invert" ? invertedBreak(later, seed.breakAbove, seed.breakBelow) : later.find((bar) => breaks(bar, how, seed.breakAbove, seed.breakBelow));
		marks.push({
			id: seed.signalMs + index,
			name: seed.name,
			kind: seed.kind,
			signalOn: etDay(seed.signalMs),
			score: seed.score,
			grade: seed.grade,
			explain: seed.explain,
			placeNote: seed.placeNote,
			status: hit ? "broken" : "live",
			brokenOn: hit ? etDay(hit.t) : "",
			updatedAt: new Date((hit ?? { t: seed.signalMs }).t).toISOString()
		});
	});
	return marks.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt) || right.id - left.id);
}
async function persistMarks(sql, ticker, bars) {
	await sql`
      create table if not exists pattern_marks (
        id bigserial primary key,
        ticker text not null,
        name text not null,
        kind text not null,
        signal_on text not null,
        signal_ms double precision not null,
        score int not null,
        grade text not null,
        explain text not null,
        break_above double precision,
        break_below double precision,
        break_how text not null default 'color',
        place_note text not null default '',
        status text not null default 'live',
        broken_on text not null default '',
        updated_at timestamptz not null default now(),
        unique (ticker, name, signal_on)
      )
    `;
	await sql`alter table pattern_marks add column if not exists break_how text not null default 'color'`;
	await sql`alter table pattern_marks add column if not exists place_note text not null default ''`;
	await sql`delete from pattern_marks where signal_on < '2026-11-01' or name like '%抱线%' or name like '%孕线%' or name like '%启明星%' or name like '%黄昏%' or name like '%倒锤子%'`;
	const seeds = scanPatterns(bars);
	for (const seed of seeds) {
		if (/抱线|孕线/.test(seed.name) && Boolean(seed.placeNote) && Date.now() - seed.signalMs > 3456e5) continue;
		const signalOn = etDay(seed.signalMs);
		await sql`
        insert into pattern_marks (
          ticker, name, kind, signal_on, signal_ms, score, grade, explain, break_above, break_below, break_how, place_note, updated_at
        )
        values (
          ${ticker},
          ${seed.name},
          ${seed.kind},
          ${signalOn},
          ${seed.signalMs},
          ${seed.score},
          ${seed.grade},
          ${seed.explain},
          ${seed.breakAbove},
          ${seed.breakBelow},
          ${seed.breakHow},
          ${seed.placeNote},
          to_timestamp(${seed.signalMs / 1e3})
        )
        on conflict (ticker, name, signal_on) do nothing
      `;
	}
	await sql`
      update pattern_marks
      set status = 'live', broken_on = '', updated_at = to_timestamp(signal_ms / 1000)
      where ticker = ${ticker} and status = 'broken'
    `;
	const open = await sql`
      select id, signal_ms, break_above, break_below, break_how, status
      from pattern_marks
      where ticker = ${ticker} and status = 'live'
    `;
	for (const row of open) {
		const above = num(row.break_above);
		const below = num(row.break_below);
		const how = row.break_how || "color";
		const later = dataBars(bars, Number(row.signal_ms));
		const hit = how === "invert" ? invertedBreak(later, above, below) : later.find((bar) => breaks(bar, how, above, below));
		if (!hit) continue;
		await sql`
        update pattern_marks
        set status = 'broken',
            broken_on = ${etDay(hit.t)},
            updated_at = to_timestamp(${hit.t / 1e3})
        where id = ${row.id} and status = 'live'
      `;
	}
	await sql`
      delete from pattern_marks
      where (name like '%抱线%' or name like '%孕线%')
        and place_note <> ''
        and signal_ms < ${Date.now() - 3456e5}
    `;
	return (await sql`
      select id, name, kind, signal_on, score, grade, explain, place_note, status, broken_on,
             to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as updated_at
      from pattern_marks
      where ticker = ${ticker}
      order by updated_at desc, signal_ms desc
    `).map((row) => ({
		id: Number(row.id),
		name: row.name,
		kind: row.kind === "见顶" ? "见顶" : "止跌",
		signalOn: row.signal_on,
		score: Number(row.score),
		grade: row.grade,
		explain: row.explain,
		placeNote: row.place_note ?? "",
		status: row.status === "broken" ? "broken" : "live",
		brokenOn: row.broken_on ?? "",
		updatedAt: row.updated_at
	}));
}
async function cachedBars(sql, ticker) {
	await sql`
    create table if not exists candle_cache (
      ticker text primary key,
      bars jsonb not null,
      updated_at timestamptz not null default now()
    )
  `;
	const due = techInstant();
	const stored = await sql`
    select bars,
           to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as updated_at
    from candle_cache
    where ticker = ${ticker}
  `;
	const row = stored[0];
	const fresh = row ? new Date(row.updated_at).getTime() >= due.getTime() : false;
	if (!fresh) await refreshCandleCache(sql, ticker);
	const raw = (fresh ? stored : await sql`
        select bars from candle_cache where ticker = ${ticker}
      `)[0]?.bars;
	const bars = typeof raw === "string" ? JSON.parse(raw) : raw;
	return settledBars(Array.isArray(bars) ? bars : []);
}
var getTechCandles = createServerFn({ method: "GET" }).middleware([authMiddleware]).validator((input) => {
	const ticker = String(input?.ticker ?? "").trim().toUpperCase();
	if (!/^[A-Z0-9.]{1,16}$/.test(ticker)) throw new Error("无效代码");
	return { ticker };
}).handler(createSsrRpc("002ab1fa8612d8fffe044c54d9eecf6584cf8a67374087fc880eb65dda466153"));
async function refreshTechIfDue(sql) {
	const dueDay = etDay(techInstant().getTime());
	await sql`
    create table if not exists app_meta (
      key text primary key,
      value text not null
    )
  `;
	if ((await sql`select value from app_meta where key = 'tech_day'`)[0]?.value === dueDay) return;
	const tickers = await sql`select ticker from levels`;
	for (const row of tickers) try {
		const bars = await cachedBars(sql, row.ticker.trim().toUpperCase());
		if (bars.length >= 3) await persistMarks(sql, row.ticker.trim().toUpperCase(), bars);
	} catch {}
	await sql`
    insert into app_meta (key, value)
    values ('tech_day', ${dueDay})
    on conflict (key) do update set value = ${dueDay}
  `;
}
//#endregion
export { syncPatternMarks as i, patterns_exports as n, reviewPatterns as r, getTechCandles as t };
