import { n as createServerFn } from "./ssr.mjs";
import { t as authMiddleware } from "./middleware-BY4uWNcV.mjs";
import { f as requireActive } from "./access-BQuRc2aQ.mjs";
import { t as createServerRpc } from "./createServerRpc-CN-evIEF.mjs";
import { i as isRightBreak, s as parseBrief, t as currentZoneLabel } from "./brief-BecoVJF8.mjs";
import { f as yahooCandles } from "./yahoo-HaUMtrx3.mjs";
import { r as reviewPatterns } from "./patterns-Dg4GPkxR.mjs";
import { t as scanStructures } from "./structures-B8BpzGpq.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/opportunity-DYmV9P_J.js
function day(ms) {
	return new Date(ms).toISOString().slice(0, 10);
}
function weekKey(ms) {
	const date = new Date(ms);
	const day = date.getUTCDay() || 7;
	date.setUTCDate(date.getUTCDate() - day + 1);
	return date.toISOString().slice(0, 10);
}
function toWeekly(bars) {
	const weeks = [];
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
async function barsFor(sql, ticker) {
	const raw = (await sql`
    select bars from candle_cache where ticker = ${ticker}
  `)[0]?.bars;
	const stored = typeof raw === "string" ? JSON.parse(raw) : raw;
	if (Array.isArray(stored) && stored.length > 0) return stored;
	return yahooCandles(ticker);
}
var listOpportunities_createServerFn_handler = createServerRpc({
	id: "c96d43c8cd04153a2d68fd0067bf567f882ebe99166bad221bb47e77390cfb01",
	name: "listOpportunities",
	filename: "src/lib/opportunity.ts"
}, (opts) => listOpportunities.__executeServer(opts));
var listOpportunities = createServerFn({ method: "GET" }).middleware([authMiddleware]).handler(listOpportunities_createServerFn_handler, async ({ context }) => {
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
	const rows = await sql`
      select ticker, name, last_close, last_open, brief from levels order by ticker
    `;
	const strong = [];
	const watch = [];
	const structure = [];
	const strongPressure = [];
	const strongSupport = [];
	const anomalies = [];
	const cutoff = (/* @__PURE__ */ new Date(Date.now() - 2592e6)).toISOString().slice(0, 10);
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
			const dailyMarks = reviewPatterns(daily).filter((mark) => mark.kind === "止跌" && mark.status === "live" && !mark.brokenOn && mark.score >= 60 && !mark.placeNote && !/失效|击破/.test(mark.explain) && mark.signalOn >= cutoff).map((mark) => ({
				...mark,
				frame: "日K"
			}));
			const weeklyMarks = reviewPatterns(weekly).filter((mark) => mark.kind === "止跌" && mark.status === "live" && !mark.brokenOn && mark.score >= 60 && !mark.placeNote && !/失效|击破/.test(mark.explain) && mark.signalOn >= cutoff).map((mark) => ({
				...mark,
				frame: "周K"
			}));
			const best = [...dailyMarks, ...weeklyMarks].sort((a, b) => b.score - a.score || b.signalOn.localeCompare(a.signalOn))[0];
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
					notes: [],
					candles: slice.map((bar) => ({
						o: bar.o,
						h: bar.h,
						l: bar.l,
						c: bar.c
					})),
					zone: currentZoneLabel(row.brief, row.last_close)
				};
				(best.score >= 85 ? strong : watch).push(item);
			}
			const hits = [...scanStructures(daily, "日K"), ...scanStructures(weekly, "周K")].filter((hit) => hit.kind === "见底" && hit.missing.length === 0 && !hit.broken && !hit.brokenOn && !/失效|击破/.test(hit.status + hit.brokenNote));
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
					notes: [
						...lead.points.map((point) => `${point.label} ${point.on}`),
						lead.measure,
						lead.nearNote
					].filter(Boolean),
					candles: [],
					zone: currentZoneLabel(row.brief, row.last_close)
				});
			}
			const closePrice = Number(row.last_close);
			const prices = [closePrice, Number(row.last_open)].filter((p) => Number.isFinite(p));
			if (prices.length > 0) {
				const parsed = parseBrief(row.brief);
				const zones = [...parsed.support.map((z) => ({
					...z,
					origin: "支撑"
				})), ...parsed.resistance.map((z) => ({
					...z,
					origin: "压力"
				}))];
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
					} else if (isEmpty || isWeak) broken = prices.some((p) => p < low);
					else broken = Number.isFinite(closePrice) && closePrice < low;
					if (!broken && closeIn) {
						await sql`
                insert into zone_entries (ticker, zone_key)
                values (${ticker}, ${key})
                on conflict (ticker, zone_key) do nothing
              `;
						const span = high - low || 1;
						const pct = Math.round((closePrice - low) / span * 100);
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
							pct
						};
						if (z.origin === "压力") strongPressure.push(item);
						else strongSupport.push(item);
					}
					if (broken) {
						const kind = z.origin === "支撑" ? "跌破" : "涨破";
						let breakDay = (/* @__PURE__ */ new Date()).toISOString();
						for (let i = daily.length - 1; i >= 0; i--) {
							const bar = daily[i];
							const barOpen = bar.o;
							const barClose = bar.c;
							if (z.origin === "支撑" ? barOpen < low || barClose < low : barOpen > high || barClose > high) {
								breakDay = new Date(bar.t).toISOString();
								break;
							}
						}
						const eightyHoursAgo = (/* @__PURE__ */ new Date(Date.now() - 288e6)).toISOString();
						if (breakDay > eightyHoursAgo) await sql`
                  insert into zone_breaks (ticker, zone_key, kind, broken_at)
                  values (${ticker}, ${key}, ${kind}, ${breakDay})
                  on conflict (ticker, zone_key) do update
                  set broken_at = ${breakDay}, kind = ${kind}
                  where zone_breaks.broken_at < ${eightyHoursAgo}
                `;
					}
				}
			}
		} catch {}
	});
	await Promise.all(tasks);
	const newest = (item) => {
		const parts = item.on.split("→").map((part) => part.trim());
		return parts[parts.length - 1] || item.on;
	};
	const byDate = (a, b) => newest(b).localeCompare(newest(a)) || a.ticker.localeCompare(b.ticker);
	strong.sort(byDate);
	watch.sort(byDate);
	structure.sort(byDate);
	const breaks = await sql`
      select ticker, zone_key, kind, broken_at from zone_breaks
      where broken_at > ${(/* @__PURE__ */ new Date(Date.now() - 288e6)).toISOString()}
      order by broken_at desc
    `;
	const rowMap = new Map(rows.map((r) => [r.ticker.trim().toUpperCase(), r]));
	for (const br of breaks) {
		const row = rowMap.get(br.ticker);
		if (!row) continue;
		const [low, high, origin, strength] = br.zone_key.split("|");
		const et = new Date(br.broken_at).toLocaleDateString("en-US", {
			timeZone: "America/New_York",
			year: "numeric",
			month: "2-digit",
			day: "2-digit"
		});
		const closeP = Number(row.last_close);
		const lo = Number(low);
		const span = Number(high) - lo || 1;
		const pct = Number.isFinite(closeP) ? Math.round((closeP - lo) / span * 100) : 50;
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
			enteredAt: br.broken_at
		});
	}
	const entries = await sql`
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
	const byEntered = (a, b) => (b.enteredAt ?? "").localeCompare(a.enteredAt ?? "") || a.ticker.localeCompare(b.ticker);
	strongPressure.sort(byEntered);
	strongSupport.sort(byEntered);
	return {
		strong,
		watch,
		structure,
		strongPressure,
		strongSupport,
		anomalies
	};
});
//#endregion
export { listOpportunities_createServerFn_handler };
