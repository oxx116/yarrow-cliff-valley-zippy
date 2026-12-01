import { n as createServerFn } from "./ssr.mjs";
import { t as authMiddleware } from "./middleware-BY4uWNcV.mjs";
import { f as requireActive } from "./access-BQuRc2aQ.mjs";
import { t as createServerRpc } from "./createServerRpc-CN-evIEF.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/yahoo-CnK_10Yf.js
function etParts(date) {
	const parts = new Intl.DateTimeFormat("en-US", {
		timeZone: "America/New_York",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		weekday: "short",
		hour: "2-digit",
		minute: "2-digit",
		hourCycle: "h23"
	}).formatToParts(date);
	const get = (type) => parts.find((item) => item.type === type)?.value ?? "";
	return {
		year: Number(get("year")),
		month: Number(get("month")),
		day: Number(get("day")),
		weekday: get("weekday"),
		hour: Number(get("hour")),
		minute: Number(get("minute"))
	};
}
function previousDay(year, month, day) {
	const date = /* @__PURE__ */ new Date(Date.UTC(year, month - 1, day) - 864e5);
	return {
		year: date.getUTCFullYear(),
		month: date.getUTCMonth() + 1,
		day: date.getUTCDate()
	};
}
function beforeClock(parts, hour, minute) {
	return parts.hour < hour || parts.hour === hour && parts.minute < minute;
}
function atEt(year, month, day, hour, minute) {
	const daylight = new Date(Date.UTC(year, month - 1, day, hour + 4, minute, 0));
	const seen = etParts(daylight);
	if (seen.hour === hour && seen.minute === minute && seen.day === day) return daylight;
	return new Date(Date.UTC(year, month - 1, day, hour + 5, minute, 0));
}
/** Official close is taken once, at or after 16:30 ET. */
function lastCloseInstant(now = /* @__PURE__ */ new Date()) {
	const parts = etParts(now);
	let cursor = {
		year: parts.year,
		month: parts.month,
		day: parts.day
	};
	if (parts.weekday === "Sat" || parts.weekday === "Sun" || beforeClock(parts, 16, 5)) cursor = previousDay(cursor.year, cursor.month, cursor.day);
	for (let i = 0; i < 6; i += 1) {
		const instant = atEt(cursor.year, cursor.month, cursor.day, 16, 5);
		const weekday = etParts(instant).weekday;
		if (weekday !== "Sat" && weekday !== "Sun") return instant;
		cursor = previousDay(cursor.year, cursor.month, cursor.day);
	}
	return atEt(cursor.year, cursor.month, cursor.day, 16, 5);
}
function closeIsCurrent(storedIso, now = /* @__PURE__ */ new Date()) {
	if (!storedIso) return false;
	const stored = new Date(storedIso).getTime();
	if (Number.isNaN(stored)) return false;
	return stored >= lastCloseInstant(now).getTime();
}
function formatFact(value) {
	return value.toFixed(2);
}
var headers = { "user-agent": "Mozilla/5.0" };
async function chartSession(ticker) {
	const response = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=10d`, { headers });
	if (!response.ok) return null;
	const result = (await response.json()).chart?.result?.[0];
	if (!result?.meta) return null;
	const opens = result.indicators?.quote?.[0]?.open ?? [];
	const closes = result.indicators?.quote?.[0]?.close ?? [];
	const stamps = result.timestamp ?? [];
	const filled = [];
	for (let i = 0; i < closes.length; i += 1) if (opens[i] != null && closes[i] != null) filled.push(i);
	if (filled.length === 0) return {
		meta: result.meta,
		open: null,
		openAt: null,
		close: null,
		closeAt: null,
		prevClose: null
	};
	const last = filled[filled.length - 1];
	const lastStamp = stamps[last];
	const now = etParts(/* @__PURE__ */ new Date());
	const lastBar = lastStamp ? etParts(/* @__PURE__ */ new Date(lastStamp * 1e3)) : null;
	const todayBar = Boolean(lastBar && lastBar.year === now.year && lastBar.month === now.month && lastBar.day === now.day);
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
		openAt: openStamp ? (/* @__PURE__ */ new Date(openStamp * 1e3)).toISOString() : null,
		close: closeIndex != null ? closes[closeIndex] : null,
		closeAt: closeStamp ? (/* @__PURE__ */ new Date(closeStamp * 1e3)).toISOString() : null,
		prevClose: previous != null ? closes[previous] : null
	};
}
async function trailingPe(ticker) {
	const { execFile } = await import("node:child_process");
	const html = await new Promise((resolve, reject) => {
		execFile("curl", [
			"-fsSL",
			"-A",
			"Mozilla/5.0",
			"--max-time",
			"15",
			`https://finance.yahoo.com/quote/${ticker}`
		], { maxBuffer: 3e6 }, (error, stdout) => {
			if (error) reject(error);
			else resolve(stdout);
		});
	});
	const match = html.match(/trailingPE\\":\{\\"raw\\":([0-9.]+)/) ?? html.match(/trailingPE":\{"raw":([0-9.]+)/);
	if (!match) return "";
	const value = Number(match[1]);
	return Number.isFinite(value) ? formatFact(value) : "";
}
async function yahooFacts(symbol) {
	const ticker = symbol.trim().toUpperCase();
	const empty = {
		pe: "",
		dayHigh: "",
		dayLow: "",
		open: "",
		prevClose: ""
	};
	if (!ticker) return empty;
	const session = await chartSession(ticker).catch(() => null);
	const meta = session?.meta;
	return {
		pe: await trailingPe(ticker).catch(() => ""),
		dayHigh: meta?.regularMarketDayHigh != null ? formatFact(meta.regularMarketDayHigh) : "",
		dayLow: meta?.regularMarketDayLow != null ? formatFact(meta.regularMarketDayLow) : "",
		open: session?.open != null ? formatFact(session.open) : "",
		prevClose: session?.prevClose != null ? formatFact(session.prevClose) : ""
	};
}
async function yahooCandles(symbol) {
	const ticker = symbol.trim().toUpperCase();
	if (!ticker) return [];
	const response = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=2y`, { headers });
	if (!response.ok) return [];
	const result = (await response.json()).chart?.result?.[0];
	const times = result?.timestamp ?? [];
	const quote = result?.indicators?.quote?.[0];
	if (!quote) return [];
	const bars = [];
	for (let i = 0; i < times.length; i += 1) {
		const o = quote.open?.[i];
		const h = quote.high?.[i];
		const l = quote.low?.[i];
		const c = quote.close?.[i];
		const v = quote.volume?.[i];
		if (o == null || h == null || l == null || c == null) continue;
		if (![
			o,
			h,
			l,
			c
		].every(Number.isFinite)) continue;
		bars.push({
			t: times[i] * 1e3,
			o,
			h,
			l,
			c,
			v: v != null && Number.isFinite(v) ? v : 0
		});
	}
	return bars;
}
var getYahooCandles_createServerFn_handler = createServerRpc({
	id: "d8fc3df6343924592c525f325c3ee4e9727fbb625031843a3598868e0af98c41",
	name: "getYahooCandles",
	filename: "src/lib/yahoo.ts"
}, (opts) => getYahooCandles.__executeServer(opts));
var getYahooCandles = createServerFn({ method: "GET" }).middleware([authMiddleware]).validator((input) => {
	const ticker = String(input?.ticker ?? "").trim().toUpperCase();
	if (!/^[A-Z0-9.]{1,16}$/.test(ticker)) throw new Error("无效代码");
	return { ticker };
}).handler(getYahooCandles_createServerFn_handler, async ({ data, context }) => {
	await requireActive(context.userId);
	const { getSql } = await import("./db-BU0MJ7Z3.mjs").then((n) => n.t).then((n) => n.t);
	const sql = await getSql();
	await sql`
      create table if not exists candle_cache (
        ticker text primary key,
        bars jsonb not null,
        updated_at timestamptz not null default now()
      )
    `;
	const stored = (await sql`
      select bars,
             to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as updated_at
      from candle_cache
      where ticker = ${data.ticker}
    `)[0];
	if (stored && closeIsCurrent(stored.updated_at)) {
		const bars = typeof stored.bars === "string" ? JSON.parse(stored.bars) : stored.bars;
		if (Array.isArray(bars) && bars.length > 0) return bars;
	}
	const bars = await yahooCandles(data.ticker);
	if (bars.length > 0) await sql`
        insert into candle_cache (ticker, bars, updated_at)
        values (${data.ticker}, ${JSON.stringify(bars)}::jsonb, now())
        on conflict (ticker) do update
        set bars = excluded.bars, updated_at = now()
      `;
	return bars;
});
var getYahooFacts_createServerFn_handler = createServerRpc({
	id: "d2630ce0e286e8144d4427d195415b7f644accf1997e8ba4213dcbecf565a03a",
	name: "getYahooFacts",
	filename: "src/lib/yahoo.ts"
}, (opts) => getYahooFacts.__executeServer(opts));
var getYahooFacts = createServerFn({ method: "GET" }).middleware([authMiddleware]).validator((input) => {
	const ticker = String(input?.ticker ?? "").trim().toUpperCase();
	if (!/^[A-Z0-9.]{1,16}$/.test(ticker)) throw new Error("无效代码");
	return { ticker };
}).handler(getYahooFacts_createServerFn_handler, async ({ data, context }) => {
	await requireActive(context.userId);
	return yahooFacts(data.ticker);
});
async function yahooSessionCloses(symbol) {
	const response = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=5m&range=1d&includePrePost=false`, { headers });
	if (!response.ok) return [];
	const result = (await response.json()).chart?.result?.[0];
	const times = result?.timestamp ?? [];
	const closes = result?.indicators?.quote?.[0]?.close ?? [];
	const points = [];
	for (let i = 0; i < times.length; i += 1) {
		const close = closes[i];
		if (close == null || !Number.isFinite(close)) continue;
		const day = new Intl.DateTimeFormat("en-CA", {
			timeZone: "America/New_York",
			year: "numeric",
			month: "2-digit",
			day: "2-digit"
		}).format(/* @__PURE__ */ new Date(times[i] * 1e3));
		points.push({
			day,
			close
		});
	}
	if (points.length < 2) return [];
	const session = points[points.length - 1].day;
	return points.filter((point) => point.day === session).map((point) => point.close);
}
var getBoardSparks_createServerFn_handler = createServerRpc({
	id: "fed67330d7f415c31e662196c8a890cb62b0382bd6b6431fc4ffaeeaefb07a7d",
	name: "getBoardSparks",
	filename: "src/lib/yahoo.ts"
}, (opts) => getBoardSparks.__executeServer(opts));
var getBoardSparks = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const raw = input?.tickers;
	return { tickers: Array.isArray(raw) ? [...new Set(raw.map((item) => String(item).trim().toUpperCase()).filter((item) => /^[A-Z0-9.]{1,16}$/.test(item)))].slice(0, 40) : [] };
}).handler(getBoardSparks_createServerFn_handler, async ({ data, context }) => {
	await requireActive(context.userId);
	const sparks = {};
	if (data.tickers.length === 0) return sparks;
	const { getSql } = await import("./db-BU0MJ7Z3.mjs").then((n) => n.t).then((n) => n.t);
	const sql = await getSql();
	await sql`
      create table if not exists spark_cache (
        ticker text primary key,
        closes jsonb not null,
        updated_at timestamptz not null default now()
      )
    `;
	const cached = await sql.query(`select ticker, closes, updated_at > now() - interval '5 minutes' as fresh
       from spark_cache where ticker = any($1::text[])`, [data.tickers]);
	const stale = new Set(data.tickers);
	for (const row of cached) {
		const closes = typeof row.closes === "string" ? JSON.parse(row.closes) : row.closes;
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
	await Promise.all([
		pull(),
		pull(),
		pull(),
		pull(),
		pull(),
		pull()
	]);
	return sparks;
});
//#endregion
export { getBoardSparks_createServerFn_handler, getYahooCandles_createServerFn_handler, getYahooFacts_createServerFn_handler };
