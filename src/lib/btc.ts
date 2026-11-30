import { createServerFn } from "@tanstack/react-start";

export type BtcQuote = {
  price: number;
  change: number;
  percent: number;
};

const freshFor = 500;
const cached = new Map<string, { at: number; value: BtcQuote | null }>();
const pending = new Map<string, Promise<BtcQuote | null>>();

async function binanceTicker(url: string): Promise<BtcQuote | null> {
  const hit = cached.get(url);
  if (hit && Date.now() - hit.at < freshFor) return hit.value;
  const inflight = pending.get(url);
  if (inflight) return inflight;
  const job = (async () => {
    const response = await fetch(url, { headers: { "user-agent": "Mozilla/5.0" } });
    if (!response.ok) return null;
    const body = (await response.json()) as {
      lastPrice?: string;
      priceChange?: string;
      priceChangePercent?: string;
    };
    const price = Number(body.lastPrice);
    const change = Number(body.priceChange);
    const percent = Number(body.priceChangePercent);
    if (!Number.isFinite(price)) return null;
    return { price, change, percent };
  })();
  pending.set(url, job);
  try {
    const value = await job;
    cached.set(url, { at: Date.now(), value });
    return value;
  } finally {
    pending.delete(url);
  }
}

export const btcQuote = createServerFn({ method: "GET" }).handler(async () => {
  return binanceTicker("https://data-api.binance.vision/api/v3/ticker/24hr?symbol=BTCUSDT");
});

export const oilQuote = createServerFn({ method: "GET" }).handler(async () => {
  return binanceTicker("https://www.binance.com/fapi/v1/ticker/24hr?symbol=CLUSDT");
});

export const indexQuote = createServerFn({ method: "GET" })
  .validator((input: unknown) => {
    const symbol = String((input as { symbol?: unknown })?.symbol ?? "");
    if (symbol !== "^VIX" && symbol !== "DX-Y.NYB") throw new Error("无效代码");
    return { symbol };
  })
  .handler(async ({ data }): Promise<BtcQuote | null> => {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(data.symbol)}?interval=1d&range=10d`;
    const response = await fetch(url, { headers: { "user-agent": "Mozilla/5.0" } });
    if (!response.ok) return null;
    const body = (await response.json()) as {
      chart?: {
        result?: Array<{
          meta?: { regularMarketPrice?: number };
          indicators?: { quote?: Array<{ close?: Array<number | null> }> };
        }>;
      };
    };
    const result = body.chart?.result?.[0];
    const closes = (result?.indicators?.quote?.[0]?.close ?? []).filter((value): value is number => Number.isFinite(value));
    const live = Number(result?.meta?.regularMarketPrice);
    const price = Number.isFinite(live) ? live : closes.at(-1);
    const last = closes.at(-1);
    const prev = price != null && last != null && Math.abs(last - price) < 1e-6 ? closes.at(-2) : last;
    if (price == null || !Number.isFinite(price) || prev == null || prev === 0) return null;
    const change = price - prev;
    return { price, change, percent: (change / prev) * 100 };
  });
