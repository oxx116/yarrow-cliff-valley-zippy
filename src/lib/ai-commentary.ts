import { createServerFn } from "@tanstack/react-start";
import { requireActive } from "@/lib/access";
import { authMiddleware } from "@/lib/auth/middleware";
import type { Sql } from "@/lib/db";
import {
  AI_COMMENTARY_SYSTEM_PROMPT,
  buildQuantitativeFallback,
  countCommentaryChars,
  fmtSignedUsdDisplay,
  fmtUnsignedUsdDisplay,
  type AiCommentaryInputPayload,
  type AiCommentaryResponse,
  type AiCommentarySections,
  type CompanyNewsItem,
} from "@/lib/ai-commentary-core";
import {
  computeClosingAuctionFlow,
  computeIntradaySessions,
  loadOrComputeDayIntradayDetail,
} from "@/lib/volume-profile";

export {
  buildAiCommentaryInput,
  buildLevelsSignature,
  type AiCommentaryInputPayload,
  type AiCommentaryResponse,
  type AiCommentarySections,
  type CompanyNewsItem,
  type StockFundamentalsInput,
} from "@/lib/ai-commentary-core";

export const AI_COMMENTARY_VERSION = 5;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_LLM_CALLS = 10;

export class RateLimitError extends Error {
  readonly status = 429;
  readonly retryAfterSeconds: number;
  constructor(retryAfterSeconds: number) {
    super(`请求过于频繁（单 IP 每分钟最多 ${RATE_LIMIT_MAX_LLM_CALLS} 次 AI 调用），请 ${retryAfterSeconds} 秒后再试`);
    this.name = "RateLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

const globalLimiter = globalThis as typeof globalThis & {
  __aiRateLimitBuckets__?: Map<string, number[]>;
  __aiInFlightJobs__?: Map<string, Promise<AiCommentaryResponse>>;
};

function getRateLimitBuckets() {
  if (!globalLimiter.__aiRateLimitBuckets__) {
    globalLimiter.__aiRateLimitBuckets__ = new Map();
  }
  return globalLimiter.__aiRateLimitBuckets__;
}

function getInFlightJobs() {
  if (!globalLimiter.__aiInFlightJobs__) {
    globalLimiter.__aiInFlightJobs__ = new Map();
  }
  return globalLimiter.__aiInFlightJobs__;
}

/**
 * Sliding-window per-IP rate limiter for REAL external LLM calls (cache hits bypass this).
 * Limits each client IP to 10 real LLM invocations per 60 seconds.
 */
export function consumeLlmRateLimit(clientKey: string, nowMs = Date.now()): void {
  const buckets = getRateLimitBuckets();
  const cutoff = nowMs - RATE_LIMIT_WINDOW_MS;
  const recent = (buckets.get(clientKey) ?? []).filter((ts) => ts > cutoff);

  if (recent.length >= RATE_LIMIT_MAX_LLM_CALLS) {
    const oldest = recent[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + RATE_LIMIT_WINDOW_MS - nowMs) / 1000));
    buckets.set(clientKey, recent);
    throw new RateLimitError(retryAfterSeconds);
  }

  recent.push(nowMs);
  buckets.set(clientKey, recent);

  // Opportunistic cleanup to keep memory bounded
  if (buckets.size > 500) {
    for (const [key, stamps] of buckets) {
      if (stamps.every((ts) => ts <= cutoff)) buckets.delete(key);
    }
  }
}

export function extractClientIp(request: Request, fallbackKey: string): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim() || request.headers.get("cf-connecting-ip")?.trim();
  if (realIp) return realIp;
  return fallbackKey;
}

const FINNHUB_KEY_FALLBACK = "dc27lr9r01qjj5fhin80dc27lr9r01qjj5fhin8g";
const NEWS_HEADERS = { "user-agent": "Mozilla/5.0" };

function shiftIsoDate(dateStr: string, deltaDays: number): string {
  const ms = Date.parse(`${dateStr}T00:00:00Z`);
  if (!Number.isFinite(ms)) return dateStr;
  return new Date(ms + deltaDays * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function unixToEtDate(unixSeconds: number): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date(unixSeconds * 1000));
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    return `${get("year")}-${get("month")}-${get("day")}`;
  } catch {
    return new Date(unixSeconds * 1000).toISOString().slice(0, 10);
  }
}

function relevanceScore(item: CompanyNewsItem, ticker: string, companyName: string): number {
  const hay = `${item.headline} ${item.summary}`.toLowerCase();
  const titleLower = item.headline.toLowerCase();
  const baseTicker = ticker.replace(/\.[A-Z]+$/, "").toLowerCase();
  let score = 0;
  if (baseTicker.length >= 2 && new RegExp(`\\b${baseTicker}\\b`, "i").test(titleLower)) score += 6;
  else if (baseTicker.length >= 2 && new RegExp(`\\b${baseTicker}\\b`, "i").test(hay)) score += 3;

  const nameTokens = companyName
    .split(/[\s,.-]+/)
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length >= 3 && !["inc", "corp", "ltd", "llc", "plc", "holdings", "group", "company", "limited"].includes(t));
  for (const tok of nameTokens.slice(0, 3)) {
    if (titleLower.includes(tok)) {
      score += 5;
      break;
    }
    if (hay.includes(tok)) {
      score += 2;
      break;
    }
  }
  return score;
}

async function fetchCompanyNewsForDate(
  ticker: string,
  companyName: string,
  targetDate: string,
): Promise<CompanyNewsItem[]> {
  const fromDate = shiftIsoDate(targetDate, -7);
  const rawItems: CompanyNewsItem[] = [];

  // 1. Primary: Finnhub date-bounded company news (exact historical alignment, no future leakage)
  const finnhubKey = (await readServerEnv("FINNHUB_KEY")) || FINNHUB_KEY_FALLBACK;
  if (finnhubKey && !ticker.includes(".")) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const url = `https://finnhub.io/api/v1/company-news?symbol=${encodeURIComponent(ticker)}&from=${fromDate}&to=${targetDate}&token=${encodeURIComponent(finnhubKey)}`;
      const res = await fetch(url, { headers: NEWS_HEADERS, signal: controller.signal });
      if (res.ok) {
        const list = (await res.json()) as Array<{
          datetime?: number;
          source?: string;
          headline?: string;
          summary?: string;
          url?: string;
        }>;
        if (Array.isArray(list)) {
          for (const entry of list) {
            const headline = (entry.headline ?? "").trim();
            if (!headline || !entry.datetime) continue;
            const d = unixToEtDate(entry.datetime);
            if (d > targetDate || d < fromDate) continue;
            rawItems.push({
              date: d,
              source: (entry.source ?? "News").trim(),
              headline: headline.slice(0, 140),
              summary: (entry.summary ?? "").replace(/\s+/g, " ").trim().slice(0, 150),
              url: (entry.url ?? "").trim(),
            });
          }
        }
      }
    } catch {
      // Fall through to Yahoo Finance search news
    } finally {
      clearTimeout(timer);
    }
  }

  // 2. Fallback: Yahoo Finance search news (covers HK/non-US tickers or empty Finnhub results)
  if (rawItems.length === 0) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(ticker)}&newsCount=10&quotesCount=0`;
      const res = await fetch(url, { headers: NEWS_HEADERS, signal: controller.signal });
      if (res.ok) {
        const body = (await res.json()) as {
          news?: Array<{
            title?: string;
            publisher?: string;
            link?: string;
            providerPublishTime?: number;
          }>;
        };
        const earliestAllowed = shiftIsoDate(targetDate, -14);
        for (const entry of body.news ?? []) {
          const headline = (entry.title ?? "").trim();
          if (!headline || !entry.providerPublishTime) continue;
          const d = unixToEtDate(entry.providerPublishTime);
          if (d > targetDate || d < earliestAllowed) continue;
          rawItems.push({
            date: d,
            source: (entry.publisher ?? "Yahoo Finance").trim(),
            headline: headline.slice(0, 140),
            summary: "",
            url: (entry.link ?? "").trim(),
          });
        }
      }
    } catch {
      // Best-effort news enrichment
    } finally {
      clearTimeout(timer);
    }
  }

  if (rawItems.length === 0) return [];

  // Deduplicate by normalized headline prefix, rank by relevance then recency, keep top 6
  const seen = new Set<string>();
  const deduped: CompanyNewsItem[] = [];
  for (const item of rawItems) {
    const norm = item.headline.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]/g, "").slice(0, 40);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    deduped.push(item);
  }

  deduped.sort((a, b) => {
    const diffScore =
      relevanceScore(b, ticker, companyName) - relevanceScore(a, ticker, companyName);
    if (diffScore !== 0) return diffScore;
    return b.date.localeCompare(a.date);
  });

  return deduped.slice(0, 6);
}

export type CustomProviderRequest = {
  label: string;
  protocol: "openai-compat" | "anthropic" | "gemini";
  baseUrl: string;
  model: string;
  apiKey: string;
};

type CallOutcome =
  | {
      ok: true;
      sections: AiCommentarySections;
      translatedNews: string[];
      providerLabel: string;
      modelName: string;
    }
  | { ok: false; reason: string };

let dotEnvCache: Record<string, string> | null = null;

async function readLocalDotEnv(): Promise<Record<string, string>> {
  if (dotEnvCache) return dotEnvCache;
  const parsed: Record<string, string> = {};
  try {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const envPath = path.join(process.cwd(), ".env");
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, "utf8");
      for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith("#")) continue;
        const eq = line.indexOf("=");
        if (eq <= 0) continue;
        const k = line.slice(0, eq).trim();
        let v = line.slice(eq + 1).trim();
        if (
          (v.startsWith('"') && v.endsWith('"')) ||
          (v.startsWith("'") && v.endsWith("'"))
        ) {
          v = v.slice(1, -1);
        }
        if (k && v) parsed[k] = v;
      }
    }
  } catch {
    // Ignore fs errors in edge runtimes
  }
  dotEnvCache = parsed;
  return parsed;
}

async function readServerEnv(key: string): Promise<string | undefined> {
  const fromProc = process.env[key]?.trim();
  if (fromProc) return fromProc;
  const fromFile = (await readLocalDotEnv())[key]?.trim();
  return fromFile || undefined;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function assertSafeBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, "");
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("无效的自定义 API Base URL");
  }
  const host = parsed.hostname.toLowerCase();
  const isLoopback = host === "localhost" || host === "127.0.0.1";
  if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && isLoopback)) {
    throw new Error("自定义 API 地址必须使用 https://");
  }
  if (
    host === "169.254.169.254" ||
    host.startsWith("169.254.") ||
    host === "metadata.google.internal"
  ) {
    throw new Error("不允许访问内网元数据地址");
  }
  return trimmed;
}

function buildOpenAiChatUrl(baseUrl: string): string {
  const clean = assertSafeBaseUrl(baseUrl);
  if (/\/chat\/completions$/i.test(clean)) return clean;
  return `${clean}/chat/completions`;
}

function buildAnthropicMessagesUrl(baseUrl: string): string {
  const clean = assertSafeBaseUrl(baseUrl || "https://api.anthropic.com/v1/messages");
  if (/\/messages$/i.test(clean)) return clean;
  if (/\/v1$/i.test(clean)) return `${clean}/messages`;
  return `${clean}/v1/messages`;
}

function buildGeminiGenerateUrl(baseUrl: string, model: string, apiKey: string): string {
  const clean = assertSafeBaseUrl(baseUrl || "https://generativelanguage.googleapis.com/v1beta");
  const base = /\/v1(?:beta)?$/i.test(clean) ? clean : `${clean}/v1beta`;
  return `${base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
}

async function fetchWith429Retry(
  url: string,
  init: Omit<RequestInit, "signal">,
  timeoutMs = 24000,
): Promise<Response> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      if ((res.status === 429 || res.status === 503) && attempt === 0) {
        clearTimeout(timer);
        await sleep(1500);
        continue;
      }
      return res;
    } catch (err) {
      clearTimeout(timer);
      if (attempt === 0) {
        await sleep(1500);
        continue;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error("请求超时");
}

function stripEchoedHeading(text: string): string {
  return text
    .trim()
    .replace(
      /^(?:[\u{1F300}-\u{1FAFF}\u2600-\u27BF]\s*)*(?:支撑与压力位博弈复盘|支撑与压力位博弈|机构尾盘与筹码（?POC）?结构|机构尾盘与筹码（?POC）?动向|多日量价与筹码重心演变|1日\s*\/\s*3日\s*\/\s*5日量价定性|未来动向预判与交易推演|下一交易日关键观察点)\s*[:：]?\s*/u,
      "",
    )
    .trim();
}

function parseStructuredOutput(
  rawText: string,
): { sections: AiCommentarySections; translatedNews: string[] } | null {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1)) as Partial<AiCommentarySections> & {
      translatedNews?: unknown;
    };
    const sr = stripEchoedHeading(String(parsed.supportResistance ?? ""));
    const ip = stripEchoedHeading(String(parsed.institutionalPoc ?? ""));
    const vp = stripEchoedHeading(String(parsed.volumePriceTrend ?? ""));
    const nw = stripEchoedHeading(String(parsed.nextDayWatch ?? ""));
    if (!sr || !ip || !vp || !nw) return null;
    const translatedNews = Array.isArray(parsed.translatedNews)
      ? parsed.translatedNews.map((item) => String(item ?? "").trim())
      : [];
    return {
      sections: {
        supportResistance: sr,
        institutionalPoc: ip,
        volumePriceTrend: vp,
        nextDayWatch: nw,
      },
      translatedNews,
    };
  } catch {
    return null;
  }
}

async function callGeminiProvider(params: {
  apiKey: string;
  baseUrl: string;
  models: string[];
  label: string;
  userMessage: string;
}): Promise<CallOutcome> {
  let lastReason = "Gemini API 请求失败";
  for (const model of params.models) {
    try {
      const url = buildGeminiGenerateUrl(params.baseUrl, model, params.apiKey);
      // Strictly NO Google Search Grounding tools — pure quantitative analysis only
      const generationConfig: Record<string, unknown> = {
        temperature: 0.25,
        responseMimeType: "application/json",
      };
      if (model.includes("3.8")) {
        generationConfig.thinkingConfig = { thinkingLevel: "LOW" };
      }
      const res = await fetchWith429Retry(
        url,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: AI_COMMENTARY_SYSTEM_PROMPT }] },
            contents: [{ role: "user", parts: [{ text: params.userMessage }] }],
            generationConfig,
          }),
        },
        22000,
      );
      if (!res.ok) {
        lastReason = `Gemini ${model} 返回 HTTP ${res.status}`;
        continue;
      }
      const body = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = body.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      const parsedOut = parseStructuredOutput(text);
      if (parsedOut) {
        return {
          ok: true,
          sections: parsedOut.sections,
          translatedNews: parsedOut.translatedNews,
          providerLabel: params.label,
          modelName: model,
        };
      }
      lastReason = `Gemini ${model} 返回内容非合法结构化 JSON`;
    } catch (err) {
      lastReason = err instanceof Error ? err.message : "Gemini 请求异常";
    }
  }
  return { ok: false, reason: lastReason };
}

async function callOpenAiCompatProvider(params: {
  apiKey: string;
  baseUrl: string;
  model: string;
  label: string;
  userMessage: string;
}): Promise<CallOutcome> {
  const url = buildOpenAiChatUrl(params.baseUrl);
  // OpenAI GPT-5/GPT-6, o-series, and DeepSeek reasoner only allow default temperature
  const isReasoner = /reasoner|\bo[1-9]\b|^o[1-9]-/i.test(params.model);
  const omitTemperature = isReasoner || /gpt-[5-9]/i.test(params.model);

  const attemptCall = async (opts: { useTemp: boolean; useJsonFormat: boolean }) => {
    const reqBody: Record<string, unknown> = {
      model: params.model,
      messages: [
        { role: "system", content: AI_COMMENTARY_SYSTEM_PROMPT },
        { role: "user", content: params.userMessage },
      ],
    };
    if (opts.useTemp) reqBody.temperature = 0.25;
    if (opts.useJsonFormat) reqBody.response_format = { type: "json_object" };
    return fetchWith429Retry(
      url,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${params.apiKey}`,
        },
        body: JSON.stringify(reqBody),
      },
      45000,
    );
  };

  try {
    let res = await attemptCall({
      useTemp: !omitTemperature,
      useJsonFormat: !isReasoner,
    });
    // If any model rejects temperature or response_format with HTTP 400, retry once with minimal payload
    if (res.status === 400) {
      res = await attemptCall({ useTemp: false, useJsonFormat: false });
    }
    if (!res.ok) {
      let detail = "";
      try {
        const errJson = (await res.json()) as { error?: { message?: string } };
        if (errJson?.error?.message) detail = `：${errJson.error.message.slice(0, 80)}`;
      } catch {
        // Ignore non-JSON error body
      }
      return { ok: false, reason: `${params.label} 返回 HTTP ${res.status}${detail}` };
    }
    const body = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = body.choices?.[0]?.message?.content ?? "";
    const parsedOut = parseStructuredOutput(text);
    if (!parsedOut) {
      return { ok: false, reason: `${params.label} 未返回有效的 4 模块 JSON` };
    }
    return {
      ok: true,
      sections: parsedOut.sections,
      translatedNews: parsedOut.translatedNews,
      providerLabel: params.label,
      modelName: params.model,
    };
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : `${params.label} 请求异常`,
    };
  }
}

async function callAnthropicProvider(params: {
  apiKey: string;
  baseUrl: string;
  model: string;
  label: string;
  userMessage: string;
}): Promise<CallOutcome> {
  const url = buildAnthropicMessagesUrl(params.baseUrl);
  try {
    const res = await fetchWith429Retry(
      url,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": params.apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: params.model,
          max_tokens: 1400,
          temperature: 0.25,
          system: AI_COMMENTARY_SYSTEM_PROMPT,
          messages: [{ role: "user", content: params.userMessage }],
        }),
      },
      26000,
    );
    if (!res.ok) {
      return { ok: false, reason: `${params.label} 返回 HTTP ${res.status}` };
    }
    const body = (await res.json()) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const text = (body.content ?? [])
      .filter((part) => part.type === "text" && typeof part.text === "string")
      .map((part) => part.text)
      .join("\n");
    const parsedOut = parseStructuredOutput(text);
    if (!parsedOut) {
      return { ok: false, reason: `${params.label} 未返回有效的 4 模块 JSON` };
    }
    return {
      ok: true,
      sections: parsedOut.sections,
      translatedNews: parsedOut.translatedNews,
      providerLabel: params.label,
      modelName: params.model,
    };
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : `${params.label} 请求异常`,
    };
  }
}

function buildSnapshot(input: AiCommentaryInputPayload): AiCommentaryResponse["snapshot"] {
  const sup = input.levels.nearestSupport;
  const res = input.levels.nearestResistance;
  const valLabel = input.fundamentals?.value2026
    ? `2026价值 ${input.fundamentals.value2026}`
    : input.fundamentals?.value2027
      ? `2027价值 ${input.fundamentals.value2027}`
      : null;
  return {
    nearestSupportLabel: sup
      ? `$${sup.low.toFixed(0)}–${sup.high.toFixed(0)} (-${sup.distancePct.toFixed(1)}%)`
      : "暂无支撑",
    nearestResistanceLabel: res
      ? `$${res.low.toFixed(0)}–${res.high.toFixed(0)} (+${res.distancePct.toFixed(1)}%)`
      : "暂无压力",
    dayChangePct: Number(input.day.changePct.toFixed(2)),
    return3dPct: Number(input.trend3d.cumReturnPct.toFixed(2)),
    return5dPct: Number(input.trend5d.cumReturnPct.toFixed(2)),
    rvol5d: input.day.rvol5d,
    pocPrice: input.day.pocPrice,
    vwapClose: input.day.vwapClose,
    pe: input.fundamentals?.pe ?? null,
    valuationLabel: valLabel,
    newsCount: input.news?.length ?? 0,
    auctionDirection: input.auction?.direction ?? null,
    auctionNetFlow: input.auction?.netFlow ?? null,
    auctionSharePct: input.auction?.shareOfDayPct ?? null,
  };
}

export function validateCommentaryRequest(input: unknown) {
  const raw = input as {
    payload?: AiCommentaryInputPayload;
    levelsSig?: unknown;
    forceRefresh?: unknown;
    customProvider?: Partial<CustomProviderRequest> | null;
  };
  const payload = raw?.payload;
  if (!payload || typeof payload !== "object") throw new Error("缺少盘面数据");
  const ticker = String(payload.ticker ?? "")
    .trim()
    .toUpperCase();
  const date = String(payload.date ?? "").trim();
  if (!/^[A-Z0-9.-]{1,16}$/.test(ticker)) throw new Error("无效代码");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("无效日期");
  const levelsSig = String(raw?.levelsSig ?? "").slice(0, 400);
  const forceRefresh = Boolean(raw?.forceRefresh);

  let customProvider: CustomProviderRequest | null = null;
  if (raw?.customProvider && typeof raw.customProvider === "object") {
    const cp = raw.customProvider;
    const protocol =
      cp.protocol === "anthropic" || cp.protocol === "gemini" || cp.protocol === "openai-compat"
        ? cp.protocol
        : null;
    const model = String(cp.model ?? "").trim();
    const apiKey = String(cp.apiKey ?? "").trim();
    const baseUrl = String(cp.baseUrl ?? "").trim();
    const label = String(cp.label ?? "自定义 AI").trim().slice(0, 32) || "自定义 AI";
    if (protocol && model && apiKey) {
      customProvider = { label, protocol, baseUrl, model, apiKey };
    }
  }

  return {
    payload: { ...payload, ticker, date },
    levelsSig,
    forceRefresh,
    customProvider,
  };
}

export async function generateAiCommentaryServer(
  sql: Sql,
  data: ReturnType<typeof validateCommentaryRequest>,
  clientKey = "anonymous",
): Promise<AiCommentaryResponse> {
  await sql`
    create table if not exists ai_commentary_cache (
      ticker text not null,
      trade_date text not null,
      levels_sig text not null,
      provider_key text not null default 'default:gemini',
      payload jsonb not null,
      updated_at timestamptz not null default now(),
      primary key (ticker, trade_date)
    )
  `;
  await sql`
    alter table ai_commentary_cache
    add column if not exists provider_key text not null default 'default:gemini'
  `;

  const { ticker, date, customProvider } = {
    ticker: data.payload.ticker,
    date: data.payload.date,
    customProvider: data.customProvider,
  };

  // Never store API keys in DB — providerKey only identifies engine/model for cache matching
  const providerKey = customProvider
    ? `custom:${customProvider.protocol}:${customProvider.label}:${customProvider.model}`
    : "default:gemini-3.5-flash-lite";

  // 1. Check DB cache first (zero LLM quota consumed & bypasses rate limit)
  if (!data.forceRefresh) {
    const cached = await sql<{
      payload: AiCommentaryResponse | string;
      levels_sig: string;
      provider_key: string;
    }>`
      select payload, levels_sig, provider_key
      from ai_commentary_cache
      where ticker = ${ticker} and trade_date = ${date}
    `;
    const row = cached[0];
    if (row && row.levels_sig === data.levelsSig && row.provider_key === providerKey) {
      const parsed =
        typeof row.payload === "string"
          ? (JSON.parse(row.payload) as AiCommentaryResponse)
          : row.payload;
      if (parsed && parsed.version === AI_COMMENTARY_VERSION && parsed.provider === "llm") {
        return { ...parsed, cached: true };
      }
    }
  }

  // 2. Server-side In-Flight deduplication: collapse concurrent identical requests into 1 LLM call
  const inFlightKey = `${ticker}:${date}:${providerKey}`;
  const inFlightMap = getInFlightJobs();
  if (!data.forceRefresh) {
    const existingJob = inFlightMap.get(inFlightKey);
    if (existingJob) {
      return existingJob;
    }
  }

  // 3. Enforce per-IP rate limit ONLY before making a real LLM call (10 calls / minute)
  consumeLlmRateLimit(clientKey);

  const jobPromise = (async (): Promise<AiCommentaryResponse> => {
    // Enrich payload in parallel with:
    // 1) Server-cached 1m/5m intraday sessions (Top 3 prices), VWAP, and 15:50-16:00 closing auction
    // 2) Date-aligned company news (last 7 days up to targetDate) for fundamental catalyst context
    const enriched: AiCommentaryInputPayload = {
      ...data.payload,
      day: { ...data.payload.day },
    };
    const companyName = enriched.fundamentals?.companyName || "";
    const [intradayRes, newsRes] = await Promise.allSettled([
      loadOrComputeDayIntradayDetail(sql, ticker, date),
      fetchCompanyNewsForDate(ticker, companyName, date),
    ]);

    if (intradayRes.status === "fulfilled") {
      const intraday = intradayRes.value;
      if (intraday.available && intraday.points.length > 0) {
        if (intraday.vwapClose != null && intraday.vwapClose > 0) {
          enriched.day.vwapClose = intraday.vwapClose;
          enriched.day.closeVsVwapPct =
            Math.round(((enriched.day.c - intraday.vwapClose) / intraday.vwapClose) * 10000) / 100;
        }
        const sessions = computeIntradaySessions(intraday.points, intraday.timezone);
        enriched.sessions = sessions.map((s) => ({
          name: s.name,
          timeRange: s.timeRange,
          volume: s.volume,
          sharePct: Number((s.share * 100).toFixed(1)),
          topPrices: s.topPrices.map((p) => p.price),
        }));
        const auctionFlow = computeClosingAuctionFlow(intraday.points, intraday.interval);
        if (auctionFlow) {
          enriched.auction = {
            avgPrice: auctionFlow.avgPrice,
            totalAmount: auctionFlow.totalAuctionAmount,
            totalAmountDisplay: fmtUnsignedUsdDisplay(auctionFlow.totalAuctionAmount),
            totalVolume: auctionFlow.totalAuctionVolume,
            shareOfDayPct:
              enriched.day.dollarTurnover > 0
                ? Number(
                    ((auctionFlow.totalAuctionAmount / enriched.day.dollarTurnover) * 100).toFixed(1),
                  )
                : null,
            shareOfDayVolumePct:
              enriched.day.volume > 0
                ? Number(((auctionFlow.totalAuctionVolume / enriched.day.volume) * 100).toFixed(1))
                : null,
            netFlow: auctionFlow.netAuctionFlow,
            netFlowDisplay: fmtSignedUsdDisplay(auctionFlow.netAuctionFlow),
            netFlowRatioPct: Number(auctionFlow.netFlowRatio.toFixed(1)),
            direction: auctionFlow.direction,
            barCount: auctionFlow.barCount,
          };
        }
      }
    }

    if (newsRes.status === "fulfilled" && newsRes.value.length > 0) {
      enriched.news = newsRes.value;
    } else {
      enriched.news = [];
    }

    const userMessage = `请严格基于以下 ${enriched.ticker}${companyName ? `（${companyName}）` : ""} 于 ${enriched.date} 的完整量化订单流、基本面估值（fundamentals）与截止当日近7天真实新闻（news）数据，输出 4 段深度盘面推演 JSON（总字数控制在 260～480 字，第4段务必结合消息面/基本面与关键点位共同推演）：\n${JSON.stringify(enriched)}`;

    // Strict Engine Priority:
    // 1) User-configured custom API (100% honored, never silently substituted)
    // 2) Backend default Gemini (100% prioritize gemini-3.5-flash-lite with 429 auto-retry)
    // 3) Built-in quant fallback ONLY when API completely fails or no key is configured
    let outcome: CallOutcome | null = null;

    if (customProvider) {
      if (customProvider.protocol === "gemini") {
        outcome = await callGeminiProvider({
          apiKey: customProvider.apiKey,
          baseUrl: customProvider.baseUrl || "https://generativelanguage.googleapis.com/v1beta",
          models: [customProvider.model],
          label: customProvider.label,
          userMessage,
        });
      } else if (customProvider.protocol === "anthropic") {
        outcome = await callAnthropicProvider({
          apiKey: customProvider.apiKey,
          baseUrl: customProvider.baseUrl || "https://api.anthropic.com/v1/messages",
          model: customProvider.model,
          label: customProvider.label,
          userMessage,
        });
      } else {
        outcome = await callOpenAiCompatProvider({
          apiKey: customProvider.apiKey,
          baseUrl: customProvider.baseUrl,
          model: customProvider.model,
          label: customProvider.label,
          userMessage,
        });
      }
    } else {
      const geminiKey = await readServerEnv("GEMINI_API_KEY");
      if (geminiKey) {
        const explicitModel = await readServerEnv("GEMINI_MODEL");
        const models = explicitModel
          ? [explicitModel, "gemini-3.5-flash-lite", "gemini-3-flash-preview"].filter(
              (m, i, arr) => arr.indexOf(m) === i,
            )
          : ["gemini-3.5-flash-lite", "gemini-3-flash-preview"];
        outcome = await callGeminiProvider({
          apiKey: geminiKey,
          baseUrl: "https://generativelanguage.googleapis.com/v1beta",
          models,
          label: "Gemini",
          userMessage,
        });
      } else {
        outcome = { ok: false, reason: "服务端未配置 GEMINI_API_KEY" };
      }
    }

    let provider: "llm" | "quant" = "quant";
    let providerLabel = "内置引擎";
    let modelName = "内置量价结构引擎";
    let fallbackReason: string | null = null;
    let sections: AiCommentarySections;
    let translatedTitles: string[] = [];

    if (outcome && outcome.ok) {
      provider = "llm";
      providerLabel = outcome.providerLabel;
      modelName = outcome.modelName;
      sections = outcome.sections;
      translatedTitles = outcome.translatedNews;
    } else {
      fallbackReason = outcome && !outcome.ok ? outcome.reason : "AI 接口请求失败";
      sections = buildQuantitativeFallback(enriched);
    }

    const referencedNews = (enriched.news ?? []).map((item, idx) => {
      const zh = translatedTitles[idx]?.trim();
      return zh ? { ...item, headlineZh: zh } : item;
    });

    const result: AiCommentaryResponse = {
      version: AI_COMMENTARY_VERSION,
      ticker,
      date,
      provider,
      providerLabel,
      modelName,
      cached: false,
      fallbackReason,
      generatedAt: new Date().toISOString(),
      charCount: countCommentaryChars(sections),
      sections,
      referencedNews,
      snapshot: buildSnapshot(enriched),
    };

    // Never pollute DB cache with degraded fallback results
    if (result.provider === "llm") {
      await sql`
        insert into ai_commentary_cache (ticker, trade_date, levels_sig, provider_key, payload, updated_at)
        values (${ticker}, ${date}, ${data.levelsSig}, ${providerKey}, ${JSON.stringify(result)}::jsonb, now())
        on conflict (ticker, trade_date) do update
        set levels_sig = excluded.levels_sig,
            provider_key = excluded.provider_key,
            payload = excluded.payload,
            updated_at = now()
      `;
    }

    return result;
  })();

  inFlightMap.set(inFlightKey, jobPromise);
  try {
    return await jobPromise;
  } finally {
    if (inFlightMap.get(inFlightKey) === jobPromise) {
      inFlightMap.delete(inFlightKey);
    }
  }
}

export const getAiMarketCommentary = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(validateCommentaryRequest)
  .handler(async ({ data, context }): Promise<AiCommentaryResponse> => {
    await requireActive(context.userId);
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    return generateAiCommentaryServer(sql, data, `user:${context.userId}`);
  });
