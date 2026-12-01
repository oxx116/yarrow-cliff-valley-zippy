import { n as createServerFn } from "./ssr.mjs";
import { t as createSsrRpc } from "./createSsrRpc-D75-wYbG.mjs";
import { t as authMiddleware } from "./middleware-BY4uWNcV.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/yahoo-HaUMtrx3.js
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
function openPullDue(now = /* @__PURE__ */ new Date()) {
	const parts = etParts(now);
	if (parts.weekday === "Sat" || parts.weekday === "Sun") return false;
	return parts.hour === 9 && parts.minute >= 31 && parts.minute < 36;
}
function openVerifyDue(now = /* @__PURE__ */ new Date()) {
	const parts = etParts(now);
	if (parts.weekday === "Sat" || parts.weekday === "Sun") return false;
	return parts.hour === 9 && parts.minute >= 45 && parts.minute < 50;
}
function closePullDue(now = /* @__PURE__ */ new Date()) {
	const parts = etParts(now);
	if (parts.weekday === "Sat" || parts.weekday === "Sun") return false;
	return parts.hour === 16 && parts.minute >= 5;
}
function closeVerifyDue(now = /* @__PURE__ */ new Date()) {
	const parts = etParts(now);
	if (parts.weekday === "Sat" || parts.weekday === "Sun") return false;
	return parts.hour === 17 && parts.minute < 30;
}
function lastOpenInstant(now = /* @__PURE__ */ new Date()) {
	const parts = etParts(now);
	let cursor = {
		year: parts.year,
		month: parts.month,
		day: parts.day
	};
	if (parts.weekday === "Sat" || parts.weekday === "Sun" || beforeClock(parts, 9, 31)) cursor = previousDay(cursor.year, cursor.month, cursor.day);
	for (let i = 0; i < 6; i += 1) {
		const instant = atEt(cursor.year, cursor.month, cursor.day, 9, 31);
		const weekday = etParts(instant).weekday;
		if (weekday !== "Sat" && weekday !== "Sun") return instant;
		cursor = previousDay(cursor.year, cursor.month, cursor.day);
	}
	return atEt(cursor.year, cursor.month, cursor.day, 9, 31);
}
function closeIsCurrent(storedIso, now = /* @__PURE__ */ new Date()) {
	if (!storedIso) return false;
	const stored = new Date(storedIso).getTime();
	if (Number.isNaN(stored)) return false;
	return stored >= lastCloseInstant(now).getTime();
}
function openIsCurrent(storedIso, now = /* @__PURE__ */ new Date()) {
	if (!storedIso) return false;
	const stored = new Date(storedIso).getTime();
	if (Number.isNaN(stored)) return false;
	return stored >= lastOpenInstant(now).getTime();
}
function formatPrice(value) {
	return value.toFixed(4).replace(/\.?0+$/, "");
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
var finnhubKey = process.env.FINNHUB_KEY || "dc27lr9r01qjj5fhin80dc27lr9r01qjj5fhin8g";
async function finnhubQuote(ticker) {
	const response = await fetch(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(ticker)}&token=${finnhubKey}`, { headers });
	if (!response.ok) return null;
	const body = await response.json();
	if (!body || body.c == null || !Number.isFinite(body.c)) return null;
	const now = etParts(/* @__PURE__ */ new Date());
	const beforeOpen = beforeClock(now, 9, 31);
	const marketClosed = !beforeClock(now, 16, 30);
	const closeDay = marketClosed && !beforeOpen ? now : etParts(lastCloseInstant());
	const closeAt = atEt(closeDay.year, closeDay.month, closeDay.day, 16, 5).toISOString();
	const openDay = beforeOpen ? etParts(lastOpenInstant()) : now;
	const openAt = atEt(openDay.year, openDay.month, openDay.day, 9, 31).toISOString();
	return {
		price: formatPrice(beforeOpen || marketClosed ? body.c : body.pc ?? body.c),
		at: closeAt,
		open: body.o != null && Number.isFinite(body.o) && body.o > 0 ? formatPrice(body.o) : "",
		openAt,
		name: ""
	};
}
async function yahooQuote(symbol) {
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
		at: session.closeAt ?? (/* @__PURE__ */ new Date(time * 1e3)).toISOString(),
		name: (session.meta.longName || session.meta.shortName || "").trim(),
		open: session.open != null && Number.isFinite(session.open) ? formatPrice(session.open) : "",
		openAt: session.openAt ?? ""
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
async function refreshCandleCache(sql, ticker) {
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
createServerFn({ method: "GET" }).middleware([authMiddleware]).validator((input) => {
	const ticker = String(input?.ticker ?? "").trim().toUpperCase();
	if (!/^[A-Z0-9.]{1,16}$/.test(ticker)) throw new Error("无效代码");
	return { ticker };
}).handler(createSsrRpc("d8fc3df6343924592c525f325c3ee4e9727fbb625031843a3598868e0af98c41"));
var getYahooFacts = createServerFn({ method: "GET" }).middleware([authMiddleware]).validator((input) => {
	const ticker = String(input?.ticker ?? "").trim().toUpperCase();
	if (!/^[A-Z0-9.]{1,16}$/.test(ticker)) throw new Error("无效代码");
	return { ticker };
}).handler(createSsrRpc("d2630ce0e286e8144d4427d195415b7f644accf1997e8ba4213dcbecf565a03a"));
var getBoardSparks = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const raw = input?.tickers;
	return { tickers: Array.isArray(raw) ? [...new Set(raw.map((item) => String(item).trim().toUpperCase()).filter((item) => /^[A-Z0-9.]{1,16}$/.test(item)))].slice(0, 40) : [] };
}).handler(createSsrRpc("fed67330d7f415c31e662196c8a890cb62b0382bd6b6431fc4ffaeeaefb07a7d"));
//#endregion
export { getYahooFacts as a, openIsCurrent as c, refreshCandleCache as d, yahooCandles as f, getBoardSparks as i, openPullDue as l, closePullDue as n, lastCloseInstant as o, yahooQuote as p, closeVerifyDue as r, lastOpenInstant as s, closeIsCurrent as t, openVerifyDue as u };
