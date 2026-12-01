import { n as createServerFn } from "./ssr.mjs";
import { t as createSsrRpc } from "./createSsrRpc-D75-wYbG.mjs";
import { t as authMiddleware } from "./middleware-BY4uWNcV.mjs";
import { d as watchState, l as rightBreakZone, o as listedBoard, s as parseBrief } from "./brief-BecoVJF8.mjs";
import { c as openIsCurrent, d as refreshCandleCache, l as openPullDue, n as closePullDue, o as lastCloseInstant, p as yahooQuote, r as closeVerifyDue, s as lastOpenInstant, t as closeIsCurrent, u as openVerifyDue } from "./yahoo-HaUMtrx3.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/levels-YfXnoSUx.js
var pricePattern = /^[0-9]+(\.[0-9]{1,4})?$/;
function cleanPrice(value) {
	const text = String(value ?? "").trim().replace(/[¥$,\s]/g, "");
	if (!text) return "";
	if (!pricePattern.test(text)) throw new Error("价位只填数字");
	return text;
}
function parseLevel(input) {
	if (!input || typeof input !== "object") throw new Error("无效内容");
	const raw = input;
	const brief = String(raw.brief ?? "").trim();
	if (brief.length > 8e3) throw new Error("正文太长了");
	const parsed = parseBrief(brief);
	const ticker = (String(raw.ticker ?? "").trim() || parsed.ticker).slice(0, 20);
	const name = String(raw.name ?? "").trim().slice(0, 40);
	if (!ticker) throw new Error("请填写代码，或把代码写在正文第一行");
	if (parsed.support.length + parsed.resistance.length === 0) throw new Error("没有切出支撑或压力。一行一个区间，例如 320-350（强）长线");
	const idValue = raw.id;
	const id = idValue == null || idValue === "" ? null : Number(idValue);
	if (id != null && (!Number.isInteger(id) || id <= 0)) throw new Error("无效编号");
	return {
		id,
		name,
		ticker,
		brief,
		lastClose: cleanPrice(raw.lastClose),
		rightSide: cleanPrice(raw.rightSide),
		breakoutClose: cleanPrice(raw.breakoutClose),
		value2026: String(raw.value2026 ?? "").trim().slice(0, 4e3),
		value2027: String(raw.value2027 ?? "").trim().slice(0, 4e3),
		comment: String(raw.comment ?? "").trim().slice(0, 4e3)
	};
}
function toLevel(row) {
	return {
		id: Number(row.id),
		name: row.name,
		ticker: row.ticker,
		brief: row.brief,
		lastClose: row.last_close,
		rightSide: row.right_side,
		breakoutClose: row.breakout_close,
		value2026: row.value_2026 ?? "",
		value2027: row.value_2027 ?? "",
		comment: row.comment ?? "",
		commentAt: row.comment_at ?? "",
		supportAt: row.support_at ?? "",
		resistanceAt: row.resistance_at ?? "",
		updatedOn: String(row.updated_on).slice(0, 10),
		updatedAt: row.updated_at,
		closeAt: row.close_at ?? "",
		openAt: row.open_at ?? "",
		lastOpen: row.last_open ?? "",
		rightPhase: "",
		rightCost: "",
		rightEnteredOn: ""
	};
}
var levelSchemaReady = false;
async function ensureLevelColumns(sql) {
	if (levelSchemaReady) return;
	await sql`alter table levels add column if not exists comment text not null default ''`;
	await sql`alter table levels add column if not exists comment_at timestamptz`;
	await sql`alter table levels add column if not exists support_at timestamptz`;
	await sql`alter table levels add column if not exists resistance_at timestamptz`;
	await sql`update levels set comment_at = updated_at where comment <> '' and comment_at is null`;
	await sql`update levels set support_at = updated_at where brief <> '' and support_at is null`;
	await sql`update levels set resistance_at = updated_at where brief <> '' and resistance_at is null`;
	await sql`alter table levels add column if not exists last_open text not null default ''`;
	await sql`alter table levels add column if not exists open_at timestamptz`;
	await sql`
    create table if not exists app_meta (
      key text primary key,
      value text not null
    )
  `;
	await sql`
    create table if not exists candle_cache (
      ticker text primary key,
      bars jsonb not null,
      updated_at timestamptz not null default now()
    )
  `;
	levelSchemaReady = true;
}
async function ensureWatchMoves(sql) {
	await sql`
    create table if not exists watch_seen (
      ticker text primary key,
      board text not null default '',
      entered_at timestamptz not null default now()
    )
  `;
	await sql`alter table watch_seen add column if not exists entered_at timestamptz not null default now()`;
	await sql`
    create table if not exists watch_moves (
      id bigserial primary key,
      ticker text not null,
      name text not null default '',
      action text not null,
      board text not null,
      moved_at timestamptz not null default now()
    )
  `;
}
function sessionDay(iso) {
	const instant = iso ? new Date(iso) : /* @__PURE__ */ new Date();
	const date = Number.isNaN(instant.getTime()) ? /* @__PURE__ */ new Date() : instant;
	const parts = new Intl.DateTimeFormat("en-US", {
		timeZone: "America/New_York",
		year: "numeric",
		month: "2-digit",
		day: "2-digit"
	}).formatToParts(date);
	const part = (type) => parts.find((item) => item.type === type)?.value ?? "";
	return `${part("year")}-${part("month")}-${part("day")}`;
}
var RETURN_BOARD = "右侧突破后的累计投资收益";
async function ensureExits(sql) {
	await sql`
    create table if not exists breakout_exits (
      id bigserial primary key,
      ticker text not null,
      name text not null default '',
      cost text not null,
      exit_price text not null,
      entered_on text not null default '',
      exited_on text not null default '',
      kind text not null
    )
  `;
}
function leavingQuote(row, openPrice, close, lastOpen, lastClose) {
	const stop = Number(row.stop_loss);
	const goal = Number(row.take_profit);
	const kind = bookExit(row, openPrice, close);
	if (kind === "止盈") return Number.isFinite(close) && close >= goal ? lastClose : lastOpen;
	if (kind === "止损") return Number.isFinite(close) && close <= stop ? lastClose : lastOpen;
	if (Number.isFinite(close) && close > 0) return lastClose;
	if (Number.isFinite(openPrice) && openPrice > 0) return lastOpen;
	return "";
}
async function archiveExit(sql, row, name, exitPrice, exitedOn, forcedKind) {
	if (row.phase !== "in") return;
	const cost = Number(row.cost);
	const exit = Number(exitPrice);
	if (!Number.isFinite(cost) || cost <= 0 || !Number.isFinite(exit) || exit <= 0 || exit === cost) return;
	await ensureExits(sql);
	await sql`
    insert into breakout_exits (ticker, name, cost, exit_price, entered_on, exited_on, kind)
    values (
      ${row.ticker},
      ${name},
      ${row.cost},
      ${exitPrice},
      ${row.entered_on},
      ${exitedOn},
      ${forcedKind ?? (exit > cost ? "止盈" : "止损")}
    )
  `;
}
async function logBoardMove(sql, ticker, name, action, board) {
	await ensureWatchMoves(sql);
	await sql`
    insert into watch_moves (ticker, name, action, board)
    values (${ticker}, ${name}, ${action}, ${board})
  `;
}
async function ensureBreakoutBook(sql) {
	await sql`
    create table if not exists breakout_book (
      ticker text primary key,
      phase text not null,
      breakout_on text not null,
      cost text not null default '',
      entered_on text not null default ''
    )
  `;
	await sql`alter table breakout_book add column if not exists entered_on text not null default ''`;
	await sql`alter table breakout_book add column if not exists take_profit text not null default ''`;
	await sql`alter table breakout_book add column if not exists stop_loss text not null default ''`;
	await sql`alter table breakout_book add column if not exists managed boolean not null default false`;
}
function bookExit(row, openPrice, close) {
	const marks = [openPrice, close].filter((price) => Number.isFinite(price) && price > 0);
	if (marks.length === 0) return null;
	const stop = Number(row.stop_loss);
	const goal = Number(row.take_profit);
	if (row.stop_loss.trim() && Number.isFinite(stop) && stop > 0 && marks.some((price) => price <= stop)) return "止损";
	if (row.take_profit.trim() && Number.isFinite(goal) && goal > 0 && marks.some((price) => price >= goal)) return "止盈";
	return null;
}
async function syncBreakoutBook(sql, levels) {
	await ensureBreakoutBook(sql);
	const stored = await sql`
    select ticker, phase, breakout_on, cost, entered_on, take_profit, stop_loss, managed from breakout_book
  `;
	const book = new Map(stored.map((row) => [row.ticker.toUpperCase(), row]));
	const live = /* @__PURE__ */ new Set();
	for (const level of levels) {
		const ticker = level.ticker.trim().toUpperCase();
		if (!ticker) continue;
		live.add(ticker);
		const zone = rightBreakZone(level.brief);
		const close = Number(level.lastClose);
		const openPrice = Number(level.lastOpen);
		const raw = watchState(level.brief, level.lastClose, level.lastOpen);
		const row = book.get(ticker);
		const floor = zone ? Number(zone.low) : NaN;
		const pierced = Number.isFinite(floor) && (Number.isFinite(close) && close < floor || Number.isFinite(openPrice) && openPrice < floor);
		const lost = !zone || pierced || raw === "破位走空" || raw === "破位走弱";
		const exit = row ? bookExit(row, openPrice, close) : null;
		if (pierced || exit || lost && !row?.managed) {
			if (row?.phase === "in") {
				const price = pierced && level.lastClose.trim() ? level.lastClose : leavingQuote(row, openPrice, close, level.lastOpen, level.lastClose);
				await archiveExit(sql, row, level.name, price, sessionDay(level.closeAt), pierced ? "止损" : void 0);
				await logBoardMove(sql, ticker, level.name, "移出", RETURN_BOARD);
			}
			if (row) await sql`delete from breakout_book where ticker = ${ticker}`;
			continue;
		}
		if (lost && row?.managed) {
			level.rightPhase = row.phase === "in" ? "in" : "watch";
			level.rightCost = row.cost ?? "";
			level.rightEnteredOn = row.entered_on ?? "";
			continue;
		}
		const day = sessionDay(level.closeAt);
		if (!row) {
			if (raw === "右侧突破") {
				await sql`
          insert into breakout_book (ticker, phase, breakout_on, cost)
          values (${ticker}, 'watch', ${day}, '')
        `;
				level.rightPhase = "watch";
			}
			continue;
		}
		const pullback = day > row.breakout_on && close > Number(zone.low) && close <= Number(zone.high);
		if (row.phase !== "in" && pullback) {
			await sql`
        update breakout_book
        set phase = 'in', cost = ${level.lastClose}, entered_on = ${day}
        where ticker = ${ticker}
      `;
			level.rightPhase = "in";
			level.rightCost = level.lastClose;
			level.rightEnteredOn = day;
			await logBoardMove(sql, ticker, level.name, "加入", RETURN_BOARD);
			continue;
		}
		level.rightPhase = row.phase === "in" ? "in" : "watch";
		level.rightCost = row.cost ?? "";
		level.rightEnteredOn = row.entered_on ?? "";
	}
	for (const [ticker, row] of book) {
		if (live.has(ticker)) continue;
		if (row.phase === "in") await logBoardMove(sql, ticker, "", "移出", RETURN_BOARD);
		await sql`delete from breakout_book where ticker = ${ticker}`;
	}
}
async function syncWatchMoves(sql, levels) {
	await ensureWatchMoves(sql);
	await backfillBoardEntered(sql);
	await sql`
    delete from watch_moves
    where moved_at < now() - interval '15 days'
  `;
	const seenRows = await sql`select ticker, board from watch_seen`;
	const seen = new Map(seenRows.map((row) => [row.ticker === "__epoch__" ? row.ticker : row.ticker.toUpperCase(), row.board]));
	const current = /* @__PURE__ */ new Map();
	for (const level of levels) {
		const ticker = level.ticker.trim().toUpperCase();
		if (!ticker) continue;
		current.set(ticker, {
			board: listedBoard(level.brief, level.lastClose, level.lastOpen, level.rightPhase === "watch" || level.rightPhase === "in") ?? "",
			name: level.name
		});
	}
	if (seen.get("__epoch__") !== "1") {
		await sql`delete from watch_moves`;
		await sql`delete from watch_seen`;
		for (const [ticker, info] of current) await sql`
        insert into watch_seen (ticker, board)
        values (${ticker}, ${info.board})
        on conflict (ticker) do update set board = excluded.board
      `;
		await sql`
      insert into watch_seen (ticker, board)
      values ('__epoch__', '1')
      on conflict (ticker) do update set board = '1'
    `;
	} else {
		for (const [ticker, info] of current) {
			const previous = seen.get(ticker);
			if (previous === void 0) {
				if (info.board) await sql`
            insert into watch_moves (ticker, name, action, board)
            values (${ticker}, ${info.name}, '加入', ${info.board})
          `;
			} else if (previous !== info.board) {
				if (previous) await sql`
            insert into watch_moves (ticker, name, action, board)
            values (${ticker}, ${info.name}, '移出', ${previous})
          `;
				if (info.board) await sql`
            insert into watch_moves (ticker, name, action, board)
            values (${ticker}, ${info.name}, '加入', ${info.board})
          `;
			} else continue;
			await sql`
        insert into watch_seen (ticker, board, entered_at)
        values (${ticker}, ${info.board}, now())
        on conflict (ticker) do update set board = excluded.board, entered_at = now()
      `;
		}
		for (const [ticker, previous] of seen) {
			if (ticker === "__epoch__" || current.has(ticker)) continue;
			if (previous) await sql`
          insert into watch_moves (ticker, name, action, board)
          values (${ticker}, '', '移出', ${previous})
        `;
			await sql`delete from watch_seen where ticker = ${ticker}`;
		}
	}
	return (await sql`
    select id, ticker, name, action, board,
           to_char(moved_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as moved_at
    from watch_moves
    order by moved_at desc, id desc
  `).map((row) => ({
		id: Number(row.id),
		ticker: row.ticker,
		name: row.name,
		action: row.action,
		board: row.board,
		movedAt: row.moved_at
	}));
}
async function refreshOpens(sql, force = false) {
	const rows = await sql`
    select id, ticker, last_open,
           to_char(open_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as open_at
    from levels
  `;
	const due = openPullDue() || openVerifyDue();
	const stale = rows.some((row) => !openIsCurrent(row.open_at));
	if (!due && !force && !stale) return 0;
	let pulled = 0;
	for (const row of rows) try {
		if (!force && openIsCurrent(row.open_at)) continue;
		const quote = await yahooQuote(row.ticker);
		if (row.id) await new Promise((resolve) => setTimeout(resolve, 250));
		if (!quote?.open || !quote.openAt) continue;
		const expected = lastOpenInstant();
		const got = new Date(quote.openAt);
		if (Math.abs(got.getTime() - expected.getTime()) > 1296e5) continue;
		await sql`
        update levels
        set last_open = ${quote.open},
            open_at = ${expected.toISOString()},
            name = case when ${quote.name} <> '' then ${quote.name} else name end
        where id = ${row.id}
      `;
		pulled += 1;
	} catch {}
	return pulled;
}
async function refreshCloses(sql, force = false) {
	const rows = await sql`
    select id, ticker,
           to_char(close_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as close_at
    from levels
  `;
	const due = closePullDue() || closeVerifyDue();
	const stale = rows.some((row) => !closeIsCurrent(row.close_at));
	if (!due && !force && !stale) return 0;
	let pulled = 0;
	for (const row of rows) try {
		if (!force && closeIsCurrent(row.close_at)) continue;
		const quote = await yahooQuote(row.ticker);
		if (row.id) await new Promise((resolve) => setTimeout(resolve, 250));
		if (!quote?.price || !quote.at) continue;
		const expected = lastCloseInstant();
		const got = new Date(quote.at);
		if (Math.abs(got.getTime() - expected.getTime()) > 1296e5) continue;
		await sql`
        update levels
        set last_close = ${quote.price},
            close_at = ${expected.toISOString()},
            name = case when ${quote.name} <> '' then ${quote.name} else name end
        where id = ${row.id}
      `;
		await refreshCandleCache(sql, row.ticker).catch(() => void 0);
		pulled += 1;
	} catch {}
	return pulled;
}
var quoteRefresh = null;
var lastOpenPull = 0;
var lastOpenVerify = 0;
var lastClosePull = 0;
var lastCloseVerify = 0;
async function runDueQuotes(sql) {
	await ensureLevelColumns(sql);
	const now = Date.now();
	let opens = 0;
	let closes = 0;
	if (openPullDue() && now - lastOpenPull >= 6e4) {
		opens = await refreshOpens(sql, true);
		lastOpenPull = now;
		console.log("[quote-clock] open pull", opens);
	} else if (openVerifyDue() && now - lastOpenVerify >= 6e4) {
		opens = await refreshOpens(sql, true);
		lastOpenVerify = now;
		console.log("[quote-clock] open verify", opens);
	} else opens = await refreshOpens(sql);
	if (closePullDue() && now - lastClosePull >= 6e4) {
		closes = await refreshCloses(sql, true);
		lastClosePull = now;
		console.log("[quote-clock] close pull", closes);
	} else if (closeVerifyDue() && now - lastCloseVerify >= 6e4) {
		closes = await refreshCloses(sql, true);
		lastCloseVerify = now;
		console.log("[quote-clock] close verify", closes);
	} else closes = await refreshCloses(sql);
	if (opens > 0 || closes > 0) {
		const levels = (await sql`
      select id, name, ticker, brief, last_close, right_side, breakout_close,
             value_2026, value_2027, comment,
             to_char(comment_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as comment_at,
             to_char(support_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as support_at,
             to_char(resistance_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as resistance_at,
             to_char(updated_at at time zone 'Asia/Shanghai', 'YYYY-MM-DD') as updated_on,
             to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as updated_at,
             to_char(close_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as close_at,
             to_char(open_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as open_at,
             last_open
      from levels
      order by id desc
    `).map((row) => toLevel(row));
		await syncBreakoutBook(sql, levels);
		await syncWatchMoves(sql, levels);
	}
	if (closes > 0) {
		const { refreshTechIfDue } = await import("./patterns-Dg4GPkxR.mjs").then((n) => n.n);
		await refreshTechIfDue(sql);
	}
	return {
		opens,
		closes
	};
}
async function runCronQuotes() {
	const { getSql } = await import("./db-BU0MJ7Z3.mjs").then((n) => n.t).then((n) => n.t);
	await runDueQuotes(await getSql());
}
function startQuoteClock() {
	const flag = globalThis;
	if (flag.__metricQuoteClock) return;
	flag.__metricQuoteClock = true;
	console.log("[quote-clock] started");
	const tick = () => {
		if (quoteRefresh) return;
		import("./db-BU0MJ7Z3.mjs").then((n) => n.t).then((n) => n.t).then(({ getSql }) => getSql()).then((sql) => {
			if (quoteRefresh) return;
			quoteRefresh = runDueQuotes(sql).then((result) => {
				if (result && (result.opens > 0 || result.closes > 0)) console.log(`[quote-clock] updated opens=${result.opens} closes=${result.closes}`);
			}).catch((err) => console.error("[quote-clock] error", err)).finally(() => {
				quoteRefresh = null;
			});
		}).catch((err) => console.error("[quote-clock] db error", err));
	};
	setInterval(tick, 6e4);
	tick();
}
if (typeof window === "undefined") startQuoteClock();
var refreshOpensOnly = createServerFn({ method: "POST" }).middleware([authMiddleware]).handler(createSsrRpc("b25c68bfaae9e8fcc463bad1aff53707044a4c82f604a97c4fc73058a5ee6c0d"));
var refreshClosesOnly = createServerFn({ method: "POST" }).middleware([authMiddleware]).handler(createSsrRpc("8ea9659ed717b728cddb474b8360d91121fa69837ce18ae41dfb070ffe66f983"));
var listBreakoutBook = createServerFn({ method: "GET" }).middleware([authMiddleware]).handler(createSsrRpc("111889565a2d4f6ef92ecd7171214c7cf26de167b8e00f6d2710230e7037465e"));
var deleteBreakoutEntry = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const ticker = String(input?.ticker ?? "").trim().toUpperCase();
	if (!/^[A-Z0-9.]{1,16}$/.test(ticker)) throw new Error("请填写股票代码");
	return { ticker };
}).handler(createSsrRpc("6191ccf3b8fd94b917941bf616ee3fed3a90753ea6df58767a0e09c0ed2e840f"));
var saveBreakoutEntry = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const body = input;
	const ticker = String(body?.ticker ?? "").trim().toUpperCase();
	const cost = String(body?.cost ?? "").trim();
	const takeProfit = String(body?.takeProfit ?? "").trim();
	const stopLoss = String(body?.stopLoss ?? "").trim();
	if (!/^[A-Z0-9.]{1,16}$/.test(ticker)) throw new Error("请填写股票代码");
	const price = Number(cost);
	if (!Number.isFinite(price) || price <= 0) throw new Error("请填写建仓价格");
	if (takeProfit && !(Number(takeProfit) > 0)) throw new Error("止盈价格不对");
	if (stopLoss && !(Number(stopLoss) > 0)) throw new Error("止损价格不对");
	if (takeProfit && stopLoss && Number(stopLoss) >= Number(takeProfit)) throw new Error("止损要低于止盈");
	return {
		ticker,
		cost,
		takeProfit,
		stopLoss
	};
}).handler(createSsrRpc("766f4687a25d1da55d5da5ce3ea722bbd468fbc63bd92178f74e417252247dcf"));
var listBreakoutExits = createServerFn({ method: "GET" }).middleware([authMiddleware]).handler(createSsrRpc("cb631175b6c479f5a785cf9b2a710d0e081dd8e707de94dece2e4b72c22e299b"));
var saveBreakoutExit = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const body = input;
	const id = body?.id == null || body.id === "" ? null : Number(body.id);
	const ticker = String(body?.ticker ?? "").trim().toUpperCase();
	const cost = String(body?.cost ?? "").trim();
	const exitPrice = String(body?.exitPrice ?? "").trim();
	const enteredOn = String(body?.enteredOn ?? "").trim();
	const exitedOn = String(body?.exitedOn ?? "").trim();
	if (id != null && !Number.isInteger(id)) throw new Error("记录不对");
	if (!/^[A-Z0-9.]{1,16}$/.test(ticker)) throw new Error("请填写股票代码");
	const costPrice = Number(cost);
	const leave = Number(exitPrice);
	if (!Number.isFinite(costPrice) || costPrice <= 0) throw new Error("请填写建仓价格");
	if (!Number.isFinite(leave) || leave <= 0) throw new Error("请填写离场价格");
	if (leave === costPrice) throw new Error("离场价和建仓价一样，不算止盈或止损");
	const day = /^\d{4}-\d{2}-\d{2}$/;
	if (enteredOn && !day.test(enteredOn)) throw new Error("建仓日期写成 2026-11-10");
	if (exitedOn && !day.test(exitedOn)) throw new Error("离场日期写成 2026-11-10");
	return {
		id,
		ticker,
		cost,
		exitPrice,
		enteredOn,
		exitedOn,
		kind: leave > costPrice ? "止盈" : "止损"
	};
}).handler(createSsrRpc("18a20bddac08b8df6e38b159e22bdf4246e8ae6a8872ed0a91453a018422721c"));
var deleteBreakoutExit = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const id = Number(input?.id);
	if (!Number.isInteger(id)) throw new Error("记录不对");
	return { id };
}).handler(createSsrRpc("937eeab6eb369f662ade79b4bda979bff1c7d7c6768b86c4e98563e84d3013b4"));
var listLevels = createServerFn({ method: "GET" }).middleware([authMiddleware]).handler(createSsrRpc("85bcc11f67204b1d3b88ae0700e3234265ba173026e5aec8038948158a0d6818"));
var getLevel = createServerFn({ method: "GET" }).middleware([authMiddleware]).inputValidator((data) => data).handler(createSsrRpc("883cbb95765a7ae7286edb6073113fe09be60508fad200fc02c9590872de1d43"));
var listHome = createServerFn({ method: "GET" }).middleware([authMiddleware]).handler(createSsrRpc("a2379a67e813b63a8f77f91eb55bb271f0e96d8b69f0f68e264d7689b9eb6852"));
async function backfillBoardEntered(sql) {
	if ((await sql`select value from app_meta where key = 'board_entered_v1'`)[0]?.value === "1") return;
	await sql`update watch_seen set entered_at = '2000-01-01T00:00:00Z' where ticker <> '__epoch__'`;
	await sql`
    update watch_seen s
    set entered_at = m.moved_at
    from (
      select ticker, board, max(moved_at) as moved_at
      from watch_moves
      where action = '加入'
      group by ticker, board
    ) m
    where s.ticker = m.ticker and s.board = m.board
  `;
	await sql`
    insert into app_meta (key, value)
    values ('board_entered_v1', '1')
    on conflict (key) do update set value = '1'
  `;
}
var getAdminStatus = createServerFn({ method: "GET" }).middleware([authMiddleware]).handler(createSsrRpc("4fb42c3a2cdc2b98578311b2fb5d95c60f5335e02a2b038b52665c101f66da27"));
createServerFn({ method: "GET" }).handler(createSsrRpc("6612f0bb0bbb800dd78dedcaa45c5fbbd64d27961cf36bffa3070d42b8309ba2"));
var claimAdmin = createServerFn({ method: "POST" }).middleware([authMiddleware]).handler(createSsrRpc("ab885fbb84af5fbc63d1e7380b6435634b141468de7169bd958cccacc9276f0f"));
var saveLevel = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator(parseLevel).handler(createSsrRpc("003bdb2cbb583b60ed14cad15ee9c761e8e29360c25b122bc7a5e94f8fe9dbfc"));
var deleteLevel = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const id = Number(input?.id);
	if (!Number.isInteger(id) || id <= 0) throw new Error("无效编号");
	return { id };
}).handler(createSsrRpc("1b993b2b26fe3bd6bab8646e2ec85fbf8ad254fef3c7eedd12ad65e6d852425a"));
//#endregion
export { getAdminStatus as a, listBreakoutExits as c, refreshClosesOnly as d, refreshOpensOnly as f, saveLevel as g, saveBreakoutExit as h, deleteLevel as i, listHome as l, saveBreakoutEntry as m, deleteBreakoutEntry as n, getLevel as o, runCronQuotes as p, deleteBreakoutExit as r, listBreakoutBook as s, claimAdmin as t, listLevels as u };
