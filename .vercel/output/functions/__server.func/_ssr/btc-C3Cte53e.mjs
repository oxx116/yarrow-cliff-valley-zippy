import { n as createServerFn } from "./ssr.mjs";
import { t as createServerRpc } from "./createServerRpc-CN-evIEF.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/btc-C3Cte53e.js
var freshFor = 500;
var cached = /* @__PURE__ */ new Map();
var pending = /* @__PURE__ */ new Map();
async function binanceTicker(url) {
	const hit = cached.get(url);
	if (hit && Date.now() - hit.at < freshFor) return hit.value;
	const inflight = pending.get(url);
	if (inflight) return inflight;
	const job = (async () => {
		const response = await fetch(url, { headers: { "user-agent": "Mozilla/5.0" } });
		if (!response.ok) return null;
		const body = await response.json();
		const price = Number(body.lastPrice);
		const change = Number(body.priceChange);
		const percent = Number(body.priceChangePercent);
		if (!Number.isFinite(price)) return null;
		return {
			price,
			change,
			percent
		};
	})();
	pending.set(url, job);
	try {
		const value = await job;
		cached.set(url, {
			at: Date.now(),
			value
		});
		return value;
	} finally {
		pending.delete(url);
	}
}
var btcQuote_createServerFn_handler = createServerRpc({
	id: "56544295865268f52687671ac347c1bbf4c46a737cdf203c9f74a821007d9be7",
	name: "btcQuote",
	filename: "src/lib/btc.ts"
}, (opts) => btcQuote.__executeServer(opts));
var btcQuote = createServerFn({ method: "GET" }).handler(btcQuote_createServerFn_handler, async () => {
	return binanceTicker("https://data-api.binance.vision/api/v3/ticker/24hr?symbol=BTCUSDT");
});
var oilQuote_createServerFn_handler = createServerRpc({
	id: "b17ad88b5f2e274eb1db8a9401e8ad7d07d26286bdae211f293d4b9f9e7f3995",
	name: "oilQuote",
	filename: "src/lib/btc.ts"
}, (opts) => oilQuote.__executeServer(opts));
var oilQuote = createServerFn({ method: "GET" }).handler(oilQuote_createServerFn_handler, async () => {
	return binanceTicker("https://www.binance.com/fapi/v1/ticker/24hr?symbol=CLUSDT");
});
var cnnFearGreed_createServerFn_handler = createServerRpc({
	id: "e4188124784275ca6811a1cc2aab70e542938cadd8bc1da1646c23197c969364",
	name: "cnnFearGreed",
	filename: "src/lib/btc.ts"
}, (opts) => cnnFearGreed.__executeServer(opts));
var cnnFearGreed = createServerFn({ method: "GET" }).handler(cnnFearGreed_createServerFn_handler, async () => {
	try {
		const fg = (await (await fetch("https://production.dataviz.cnn.io/index/fearandgreed/graphdata", { headers: {
			"user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
			referer: "https://edition.cnn.com/",
			accept: "application/json"
		} })).json()).fear_and_greed;
		if (!fg?.score) return null;
		return {
			score: Math.round(fg.score),
			rating: fg.rating ?? "neutral",
			prev: Math.round(fg.previous_close ?? fg.score)
		};
	} catch {
		return null;
	}
});
var indicesQuote_createServerFn_handler = createServerRpc({
	id: "8ecacff27521623dc93b8b24034c1bdd903b2f1f30fcca8fcc84cd51d920d530",
	name: "indicesQuote",
	filename: "src/lib/btc.ts"
}, (opts) => indicesQuote.__executeServer(opts));
var indicesQuote = createServerFn({ method: "GET" }).handler(indicesQuote_createServerFn_handler, async () => {
	const symbols = [
		{
			s: "SPY",
			name: "SPY"
		},
		{
			s: "QQQ",
			name: "QQQ"
		},
		{
			s: "DIA",
			name: "DIA"
		},
		{
			s: "IWM",
			name: "IWM"
		}
	];
	const now = Math.floor(Date.now() / 1e3);
	return (await Promise.all(symbols.map(async ({ s, name }) => {
		try {
			const meta = (await (await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${s}?interval=1m&range=1d&includePrePost=true`, { headers: { "user-agent": "Mozilla/5.0" } })).json()).chart?.result?.[0]?.meta;
			if (!meta) return null;
			const price = meta.regularMarketPrice ?? meta.previousClose;
			const prev = meta.previousClose ?? meta.chartPreviousClose;
			if (!price || !prev) return null;
			const change = (price - prev) / prev * 100;
			const periods = meta.currentTradingPeriod ?? {};
			let session = "盘中";
			if (periods.pre && now >= periods.pre.start && now < periods.pre.end) session = "盘前";
			else if (periods.post && now >= periods.post.start && now < periods.post.end) session = "盘后";
			else if (periods.regular && now >= periods.regular.start && now < periods.regular.end) session = "盘中";
			else session = "夜盘";
			return {
				name,
				price,
				change,
				session
			};
		} catch {
			return null;
		}
	}))).filter((r) => r != null);
});
var indexQuote_createServerFn_handler = createServerRpc({
	id: "4b07d22a5b158043c5b89cae07f8d336afde0d21cc030d64e860fe7f27f32e34",
	name: "indexQuote",
	filename: "src/lib/btc.ts"
}, (opts) => indexQuote.__executeServer(opts));
var indexQuote = createServerFn({ method: "GET" }).validator((input) => {
	const symbol = String(input?.symbol ?? "");
	if (symbol !== "^VIX" && symbol !== "DX-Y.NYB") throw new Error("无效代码");
	return { symbol };
}).handler(indexQuote_createServerFn_handler, async ({ data }) => {
	const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(data.symbol)}?interval=1d&range=10d`;
	const response = await fetch(url, { headers: { "user-agent": "Mozilla/5.0" } });
	if (!response.ok) return null;
	const result = (await response.json()).chart?.result?.[0];
	const closes = (result?.indicators?.quote?.[0]?.close ?? []).filter((value) => Number.isFinite(value));
	const live = Number(result?.meta?.regularMarketPrice);
	const price = Number.isFinite(live) ? live : closes.at(-1);
	const last = closes.at(-1);
	const prev = price != null && last != null && Math.abs(last - price) < 1e-6 ? closes.at(-2) : last;
	if (price == null || !Number.isFinite(price) || prev == null || prev === 0) return null;
	const change = price - prev;
	return {
		price,
		change,
		percent: change / prev * 100
	};
});
//#endregion
export { btcQuote_createServerFn_handler, cnnFearGreed_createServerFn_handler, indexQuote_createServerFn_handler, indicesQuote_createServerFn_handler, oilQuote_createServerFn_handler };
