import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Zone } from "@/lib/brief";
import { AiProviderModal } from "@/components/ai-provider-modal";
import {
  buildAiCommentaryInput,
  buildLevelsSignature,
  type AiCommentaryResponse,
  type StockFundamentalsInput,
} from "@/lib/ai-commentary-core";
import {
  formatSlotDisplayName,
  useAiProviderStore,
  type CustomAiProviderSlot,
} from "@/lib/ai-providers";
import type { DailyVolumeProfile, DailyWatchBar } from "@/lib/volume-profile";

const LOCAL_CACHE_PREFIX = "ai_commentary_v4";
const EXPECTED_VERSION = 5;
const clientCommentaryCache = new Map<string, AiCommentaryResponse>();
// Module-level In-Flight lock: prevents duplicate concurrent LLM calls for the same ticker + date
const inFlightClientRequests = new Map<string, Promise<AiCommentaryResponse>>();
let legacyPurged = false;

function isExplicitStockDetailActive(ticker: string): boolean {
  if (typeof window === "undefined") return false;
  const q = new URLSearchParams(window.location.search).get("q")?.trim().toUpperCase();
  if (!q) return false;
  return q === ticker.trim().toUpperCase();
}

function purgeLegacyLocalCache() {
  if (legacyPurged || typeof window === "undefined") return;
  legacyPurged = true;
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (
        key &&
        (key.startsWith("metrictrader:ai-commentary:") ||
          key.startsWith("ai_commentary_v2:") ||
          key.startsWith("ai_commentary_v3:"))
      ) {
        toRemove.push(key);
      }
    }
    for (const k of toRemove) window.localStorage.removeItem(k);
  } catch {
    // Ignore storage access issues
  }
}

function providerScopeKey(slot: CustomAiProviderSlot | null): string {
  if (!slot) return "default:gemini-3.5-flash-lite";
  return `custom:${slot.id}:${slot.protocol}:${slot.model}`;
}

function storageKey(ticker: string, date: string, scope: string) {
  return `${LOCAL_CACHE_PREFIX}:${scope}:${ticker}:${date}`;
}

function readLocalCache(
  ticker: string,
  date: string,
  levelsSig: string,
  scope: string,
): AiCommentaryResponse | null {
  const memKey = `${scope}:${ticker}:${date}:${levelsSig}`;
  const mem = clientCommentaryCache.get(memKey);
  if (mem && mem.provider === "llm" && mem.version === EXPECTED_VERSION) return mem;
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(storageKey(ticker, date, scope));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { levelsSig?: string; data?: AiCommentaryResponse };
    if (
      parsed?.levelsSig === levelsSig &&
      parsed.data &&
      parsed.data.version === EXPECTED_VERSION &&
      parsed.data.provider === "llm"
    ) {
      clientCommentaryCache.set(memKey, parsed.data);
      return parsed.data;
    }
  } catch {
    return null;
  }
  return null;
}

function writeLocalCache(
  ticker: string,
  date: string,
  levelsSig: string,
  scope: string,
  data: AiCommentaryResponse,
) {
  if (data.provider !== "llm") return;
  const memKey = `${scope}:${ticker}:${date}:${levelsSig}`;
  clientCommentaryCache.set(memKey, data);
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      storageKey(ticker, date, scope),
      JSON.stringify({ levelsSig, data }),
    );
  } catch {
    // Ignore storage quota errors
  }
}

function clearLocalCache(ticker: string, date: string, levelsSig: string, scope: string) {
  clientCommentaryCache.delete(`${scope}:${ticker}:${date}:${levelsSig}`);
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(storageKey(ticker, date, scope));
  } catch {
    // Ignore storage errors
  }
}

function formatSignedPct(v: number) {
  return `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`;
}

function formatSignedUsd(v: number) {
  const sign = v >= 0 ? "+" : "-";
  const abs = Math.abs(v);
  if (abs >= 1e8) return `${sign}$${(abs / 1e8).toFixed(2)}亿`;
  if (abs >= 1e4) return `${sign}$${(abs / 1e4).toFixed(0)}万`;
  return `${sign}$${Math.round(abs)}`;
}

function ChevronIcon({ rotated }: { rotated: boolean }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
      className={`size-3.5 shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] ${
        rotated ? "rotate-180" : "rotate-0"
      }`}
    >
      <path
        fillRule="evenodd"
        d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
        clipRule="evenodd"
      />
    </svg>
  );
}

export function AiCommentaryPanel({
  ticker,
  targetDate,
  isLockedDate,
  bars,
  profiles,
  support,
  resistance,
  fundamentals,
  onOpenSplitView,
}: {
  ticker: string;
  targetDate: string | null;
  isLockedDate: boolean;
  bars: DailyWatchBar[];
  profiles: Record<string, DailyVolumeProfile>;
  support: Zone[];
  resistance: Zone[];
  fundamentals?: StockFundamentalsInput;
  onOpenSplitView?: (date: string) => void;
}) {
  const { store, activeSlot, selectProvider, saveSlot, deleteSlot } = useAiProviderStore();
  const [modalOpen, setModalOpen] = useState(false);

  // Track browser tab visibility: pause automatic API calls while tab is in background
  const [isTabVisible, setIsTabVisible] = useState<boolean>(() =>
    typeof document === "undefined" ? false : document.visibilityState === "visible",
  );

  // Mutually exclusive accordion state: default expands commentary & collapses news
  const [activeTab, setActiveTab] = useState<"commentary" | "news">("commentary");

  const [data, setData] = useState<AiCommentaryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    purgeLegacyLocalCache();
    const syncVisibility = () => {
      setIsTabVisible(document.visibilityState === "visible");
    };
    syncVisibility();
    document.addEventListener("visibilitychange", syncVisibility);
    return () => document.removeEventListener("visibilitychange", syncVisibility);
  }, []);

  // Return to commentary view whenever stock or target date switches
  useEffect(() => {
    setActiveTab("commentary");
  }, [ticker, targetDate]);

  const levelsSig = useMemo(() => buildLevelsSignature(support, resistance), [support, resistance]);
  const scope = useMemo(() => providerScopeKey(activeSlot), [activeSlot]);
  const activeDisplayName = useMemo(() => formatSlotDisplayName(activeSlot), [activeSlot]);

  const companyName = fundamentals?.companyName ?? "";
  const peRaw = fundamentals?.pe ?? "";
  const value2026 = fundamentals?.value2026 ?? "";
  const value2027 = fundamentals?.value2027 ?? "";
  const siteComment = fundamentals?.siteComment ?? "";

  const inputPayload = useMemo(() => {
    if (!ticker || !targetDate || bars.length === 0) return null;
    return buildAiCommentaryInput({
      ticker,
      date: targetDate,
      bars,
      profiles,
      support,
      resistance,
      fundamentals: {
        companyName,
        pe: peRaw,
        value2026,
        value2027,
        siteComment,
      },
    });
  }, [
    bars,
    companyName,
    peRaw,
    profiles,
    resistance,
    siteComment,
    support,
    targetDate,
    ticker,
    value2026,
    value2027,
  ]);

  const inputPayloadRef = useRef(inputPayload);
  inputPayloadRef.current = inputPayload;

  const requestSeqRef = useRef(0);

  const runFetch = useCallback(
    async (forceRefresh: boolean) => {
      const currentPayload = inputPayloadRef.current;
      if (!currentPayload) return;
      const { ticker: sym, date } = currentPayload;

      // Guard 1: Never auto-trigger while tab is in background (manual forceRefresh click is always foreground)
      if (!forceRefresh && typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }

      // Guard 2: Only allow loading when actively viewing this exact single-stock detail page (?q=TICKER)
      if (!forceRefresh && !isExplicitStockDetailActive(sym)) {
        return;
      }

      // Guard 3: Local cache hit -> 0ms instant return, zero API calls
      if (forceRefresh) {
        clearLocalCache(sym, date, levelsSig, scope);
      } else {
        const hit = readLocalCache(sym, date, levelsSig, scope);
        if (hit) {
          setData({ ...hit, cached: true });
          setError(null);
          setLoading(false);
          return;
        }
      }

      const seq = ++requestSeqRef.current;
      const flightKey = `${scope}:${sym}:${date}`;

      setLoading(true);
      setError(null);

      try {
        // Guard 4: In-Flight deduplication lock — intercept duplicate concurrent requests for the same ticker + date
        let promise = !forceRefresh ? inFlightClientRequests.get(flightKey) : undefined;
        if (!promise) {
          const requestPromise = (async (): Promise<AiCommentaryResponse> => {
            const res = await fetch("/api/ai-commentary", {
              method: "POST",
              headers: { "content-type": "application/json" },
              credentials: "same-origin",
              body: JSON.stringify({
                payload: currentPayload,
                levelsSig,
                forceRefresh,
                customProvider: activeSlot
                  ? {
                      label: activeSlot.label,
                      protocol: activeSlot.protocol,
                      baseUrl: activeSlot.baseUrl,
                      model: activeSlot.model,
                      apiKey: activeSlot.apiKey,
                    }
                  : null,
              }),
            });
            const body = (await res.json()) as AiCommentaryResponse & { error?: string };
            if (!res.ok) {
              throw new Error(body?.error || `生成盘面快评失败 (${res.status})`);
            }
            writeLocalCache(sym, date, levelsSig, scope, body);
            return body;
          })();
          inFlightClientRequests.set(flightKey, requestPromise);
          requestPromise.finally(() => {
            if (inFlightClientRequests.get(flightKey) === requestPromise) {
              inFlightClientRequests.delete(flightKey);
            }
          });
          promise = requestPromise;
        }

        const body = await promise;
        if (seq !== requestSeqRef.current) return;
        setData(body);
        setLoading(false);
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        setError(err instanceof Error ? err.message : "生成盘面快评失败");
        setLoading(false);
      }
    },
    [activeSlot, levelsSig, scope],
  );

  const hasBars = bars.length > 0;

  // Strictly on-demand trigger:
  // - Only fires when user explicitly views this stock (?q=TICKER), tab is visible, and targetDate is set
  // - Instant 0ms render on cache hit; 450ms debounce on uncached requests (gives PE time to settle & avoids rapid-click bursts)
  // - Historical K-lines ONLY fire when user actively clicks & locks a candle (never prefetched)
  useEffect(() => {
    if (!ticker || !targetDate || !hasBars) {
      setData(null);
      setError(null);
      setLoading(false);
      return;
    }

    const hit = readLocalCache(ticker, targetDate, levelsSig, scope);
    if (hit) {
      setData({ ...hit, cached: true });
      setError(null);
      setLoading(false);
      return;
    }

    // Pause automatic API call while tab is hidden in the background
    if (!isTabVisible) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const timer = window.setTimeout(() => {
      void runFetch(false);
    }, 450);

    return () => {
      window.clearTimeout(timer);
    };
  }, [hasBars, isTabVisible, levelsSig, runFetch, scope, targetDate, ticker]);

  const newsList = data?.referencedNews ?? [];
  const hasNews = newsList.length > 0;
  const effectiveTab: "commentary" | "news" =
    activeTab === "news" && hasNews ? "news" : "commentary";

  const modules = data
    ? [
        {
          key: "sr",
          icon: "📍",
          title: "支撑与压力位博弈复盘",
          body: data.sections.supportResistance,
          highlight: false,
        },
        {
          key: "poc",
          icon: "🏦",
          title: "机构尾盘与筹码（POC）结构",
          body: data.sections.institutionalPoc,
          highlight: false,
        },
        {
          key: "vp",
          icon: "📊",
          title: "多日量价与筹码重心演变",
          body: data.sections.volumePriceTrend,
          highlight: false,
        },
        {
          key: "watch",
          icon: "🔮",
          title: "未来动向预判与交易推演",
          body: data.sections.nextDayWatch,
          highlight: true,
        },
      ]
    : [];

  return (
    <>
      <div className="flex h-full min-w-0 flex-col rounded-2xl border border-[#E6E1D6] bg-white p-4 shadow-[0_2px_10px_rgba(20,20,19,0.03)]">
        {/* Top Header (Clicking title bar restores AI commentary when collapsed) */}
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#EFECE4] pb-2.5">
          <div
            role={effectiveTab === "news" ? "button" : undefined}
            tabIndex={effectiveTab === "news" ? 0 : undefined}
            onClick={() => {
              if (effectiveTab === "news") setActiveTab("commentary");
            }}
            onKeyDown={(e) => {
              if (effectiveTab === "news" && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                setActiveTab("commentary");
              }
            }}
            className={`min-w-0 flex-1 ${
              effectiveTab === "news"
                ? "cursor-pointer rounded-lg -m-1 p-1 transition-colors hover:bg-[#FAF9F5]"
                : ""
            }`}
            title={effectiveTab === "news" ? "点击展开 AI 盘面快评正文" : undefined}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <h5 className="text-sm font-bold text-[#141413]">AI 盘面结构与量价快评</h5>
              {targetDate ? (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                    isLockedDate
                      ? "bg-[#FDF5F1] text-[#C6613F] ring-1 ring-[#C6613F]/30"
                      : "bg-[#F2EFE8] text-[#544F46]"
                  }`}
                >
                  ET {targetDate} · {isLockedDate ? "锁定日" : "最新"}
                </span>
              ) : null}
              {effectiveTab === "news" ? (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-[#EFECE4] px-2 py-0.5 text-[10px] font-semibold text-[#544F46]">
                  展开快评
                  <ChevronIcon rotated={false} />
                </span>
              ) : null}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-[#7A7469]">
              <span
                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold ${
                  activeSlot
                    ? "bg-[#FDF5F1] text-[#B54A28] ring-1 ring-[#C6613F]/25"
                    : "bg-[#EBF2F7] text-[#3D6F8F]"
                }`}
              >
                <span
                  className={`size-1.5 rounded-full ${activeSlot ? "bg-[#C6613F]" : "bg-[#3D6F8F]"}`}
                />
                {activeDisplayName}
              </span>
              {store.slots.length > 0 ? (
                <span className="text-[#9A9386]">（已存 {store.slots.length} 个自定义 API）</span>
              ) : null}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E6E1D6] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#544F46] transition-colors hover:border-[#141413] hover:text-[#141413]"
              title="配置或切换 DeepSeek / 豆包 / Kimi / Claude / OpenAI 等最多 3 个 API"
            >
              使用其他 AI
            </button>

            <button
              type="button"
              disabled={loading || !inputPayload}
              onClick={() => void runFetch(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E6E1D6] bg-[#FAF9F5] px-2.5 py-1 text-[11px] font-semibold text-[#141413] transition-colors hover:border-[#141413] hover:bg-[#141413] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
              title="忽略缓存重新生成当前交易日深度推演"
            >
              <svg
                viewBox="0 0 24 24"
                className={`size-3.5 ${loading ? "animate-spin" : ""}`}
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                <path d="M21 3v6h-6" />
              </svg>
              重新生成
            </button>
          </div>
        </div>

        {/* Bound Key Anchors Strip */}
        {data ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[10px] tabular-nums">
            <span className="rounded-md bg-[#EAF4EE] px-2 py-0.5 font-semibold text-[#1d7a45]">
              支撑 {data.snapshot.nearestSupportLabel}
            </span>
            <span className="rounded-md bg-[#FBECEB] px-2 py-0.5 font-semibold text-[#c41e16]">
              压力 {data.snapshot.nearestResistanceLabel}
            </span>
            {data.snapshot.rvol5d != null ? (
              <span className="rounded-md bg-[#FAF9F5] px-2 py-0.5 font-semibold text-[#3A3832] ring-1 ring-[#EFECE4]">
                RVOL {data.snapshot.rvol5d.toFixed(2)}x
              </span>
            ) : null}
            <span className="rounded-md bg-[#FAF9F5] px-2 py-0.5 font-medium text-[#544F46] ring-1 ring-[#EFECE4]">
              3日 {formatSignedPct(data.snapshot.return3dPct)} · 5日{" "}
              {formatSignedPct(data.snapshot.return5dPct)}
            </span>
            {data.snapshot.pe != null ? (
              <span className="rounded-md bg-[#FAF9F5] px-2 py-0.5 font-medium text-[#544F46] ring-1 ring-[#EFECE4]">
                PE {data.snapshot.pe.toFixed(1)}
              </span>
            ) : null}
            {data.snapshot.valuationLabel ? (
              <span className="rounded-md bg-[#FAF9F5] px-2 py-0.5 font-medium text-[#544F46] ring-1 ring-[#EFECE4]">
                {data.snapshot.valuationLabel}
              </span>
            ) : null}
            {data.snapshot.auctionDirection && data.snapshot.auctionNetFlow != null ? (
              <span
                className={`rounded-md px-2 py-0.5 font-semibold ${
                  data.snapshot.auctionDirection === "inflow"
                    ? "bg-[#EAF4EE] text-[#1d7a45]"
                    : data.snapshot.auctionDirection === "outflow"
                      ? "bg-[#FBECEB] text-[#c41e16]"
                      : "bg-[#F2EFE8] text-[#5C5850]"
                }`}
              >
                竞价
                {data.snapshot.auctionDirection === "inflow"
                  ? "净流入"
                  : data.snapshot.auctionDirection === "outflow"
                    ? "净流出"
                    : "均衡"}{" "}
                {formatSignedUsd(data.snapshot.auctionNetFlow)}
              </span>
            ) : null}
          </div>
        ) : null}

        {/* Degraded fallback alert (only if active LLM failed after retry) */}
        {data && data.provider === "quant" && data.fallbackReason ? (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-[#E9C992] bg-[#FDF6E8] px-2.5 py-1.5 text-[10.5px] text-[#8A6200]">
            <span className="truncate">
              当前 API 调用异常（{data.fallbackReason}），已临时降级为内置量价推演
            </span>
            <button
              type="button"
              onClick={() => void runFetch(true)}
              className="shrink-0 font-semibold underline hover:text-[#141413]"
            >
              重试
            </button>
          </div>
        ) : null}

        {/* Mutually Exclusive Accordion Body: Pane 1 (AI Commentary) <-> Pane 2 (Translated News) */}
        <div className="mt-2.5 flex min-h-0 flex-1 flex-col gap-2">
          {/* PANE 1: AI Commentary Content (smooth grid-rows + opacity + translateY transition) */}
          <div
            aria-hidden={effectiveTab !== "commentary"}
            className={`grid transition-[grid-template-rows,opacity,transform] duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] ${
              effectiveTab === "commentary"
                ? "flex-1 translate-y-0 grid-rows-[1fr] opacity-100"
                : "pointer-events-none flex-none -translate-y-1 grid-rows-[0fr] opacity-0"
            }`}
          >
            <div className="flex min-h-0 flex-col overflow-hidden">
              {!targetDate ? (
                <div className="flex flex-1 items-center justify-center rounded-xl bg-[#FAF9F5] px-4 py-8 text-xs text-[#8A8377]">
                  等待日K数据加载完成后自动生成盘面推演…
                </div>
              ) : loading && !data ? (
                <div className="flex flex-1 flex-col justify-center gap-2">
                  {[0, 1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="animate-pulse rounded-xl border border-[#EFECE4] bg-[#FAF9F5] p-3"
                    >
                      <div className="h-3 w-32 rounded bg-[#E6E1D6]" />
                      <div className="mt-2 h-2.5 w-full rounded bg-[#EFECE4]" />
                      <div className="mt-1.5 h-2.5 w-5/6 rounded bg-[#EFECE4]" />
                    </div>
                  ))}
                </div>
              ) : error ? (
                <div className="flex flex-1 flex-col items-center justify-center rounded-xl bg-[#FBECEB]/50 px-4 py-6 text-center">
                  <p className="text-xs font-semibold text-[#B83B2E]">{error}</p>
                  <button
                    type="button"
                    onClick={() => void runFetch(true)}
                    className="mt-2.5 rounded-lg bg-[#141413] px-3 py-1 text-xs font-semibold text-white hover:bg-[#2C2A26]"
                  >
                    重试生成
                  </button>
                </div>
              ) : data ? (
                <div
                  className={`flex flex-1 flex-col justify-between gap-2 ${
                    loading ? "opacity-60 transition-opacity" : ""
                  }`}
                >
                  {modules.map((mod) => (
                    <div
                      key={mod.key}
                      className={`rounded-xl border px-3 py-2 ${
                        mod.highlight
                          ? "border-[#C6613F]/35 bg-[#FDF5F1]"
                          : "border-[#EFECE4] bg-[#FAF9F5]"
                      }`}
                    >
                      <p
                        className={`flex items-center gap-1.5 text-[11.5px] font-bold ${
                          mod.highlight ? "text-[#B54A28]" : "text-[#141413]"
                        }`}
                      >
                        <span aria-hidden="true">{mod.icon}</span>
                        {mod.title}
                      </p>
                      <p className="mt-1 text-[12px] leading-[1.58] text-[#2F2D28]">{mod.body}</p>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          {/* PANE 2: Referenced Recent News (Mutually exclusive smooth accordion) */}
          {hasNews ? (
            <div
              className={`flex flex-col rounded-xl border transition-[border-color,background-color] duration-300 ${
                effectiveTab === "news"
                  ? "min-h-0 flex-1 border-[#D8D1C2] bg-[#FAF9F5] px-3 py-2.5"
                  : "flex-none border-[#EFECE4] bg-[#FAF9F5] px-3 py-2 hover:border-[#D8D1C2]"
              }`}
            >
              <button
                type="button"
                onClick={() =>
                  setActiveTab((prev) => (prev === "news" ? "commentary" : "news"))
                }
                aria-expanded={effectiveTab === "news"}
                className="flex w-full items-center justify-between gap-2 text-left"
              >
                <span className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-[#141413]">
                  <span>📰 本次结合近 7 日新闻（{newsList.length} 条）</span>
                  {effectiveTab === "news" ? (
                    <span className="rounded bg-white px-1.5 py-0.25 text-[9.5px] font-medium text-[#7A7469] ring-1 ring-[#E6E1D6]">
                      悬停标题可对照英文原文
                    </span>
                  ) : null}
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 text-[10.5px] font-medium text-[#6B665C]">
                  {effectiveTab === "news" ? "收起" : "展开查看"}
                  <ChevronIcon rotated={effectiveTab === "news"} />
                </span>
              </button>

              <div
                className={`grid transition-[grid-template-rows,opacity,transform] duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] ${
                  effectiveTab === "news"
                    ? "min-h-0 flex-1 translate-y-0 grid-rows-[1fr] opacity-100"
                    : "pointer-events-none translate-y-1 grid-rows-[0fr] opacity-0"
                }`}
              >
                <div className="min-h-0 overflow-hidden">
                  <ul className="mt-2.5 max-h-[380px] space-y-2 overflow-y-auto border-t border-[#EAE5DA] pt-2.5 pr-1">
                    {newsList.map((item, idx) => {
                      const displayTitle = item.headlineZh?.trim() || item.headline;
                      const tooltipText =
                        item.headlineZh && item.headlineZh !== item.headline
                          ? `英文原标题：${item.headline}`
                          : item.headline;
                      return (
                        <li
                          key={`${item.date}-${idx}`}
                          className="rounded-lg border border-[#EFECE4] bg-white px-3 py-2 transition-colors hover:border-[#CFC7B7]"
                        >
                          <div className="flex items-start justify-between gap-2">
                            {item.url ? (
                              <a
                                href={item.url}
                                target="_blank"
                                rel="noreferrer"
                                title={tooltipText}
                                className="text-[12px] font-medium leading-[1.45] text-[#141413] hover:text-[#3D6F8F] hover:underline"
                              >
                                {displayTitle}
                              </a>
                            ) : (
                              <span
                                title={tooltipText}
                                className="text-[12px] font-medium leading-[1.45] text-[#141413]"
                              >
                                {displayTitle}
                              </span>
                            )}
                            {item.url ? (
                              <span
                                className="mt-0.5 shrink-0 text-[10px] text-[#9A9386]"
                                aria-hidden="true"
                              >
                                ↗
                              </span>
                            ) : null}
                          </div>
                          <div className="mt-1 flex items-center justify-between gap-2 text-[10px] tabular-nums text-[#8A8377]">
                            <span className="truncate">{item.source}</span>
                            <span className="shrink-0">{item.date.slice(5)}</span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            </div>
          ) : null}

          {/* Footer */}
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[#EFECE4] pt-2 text-[10px] text-[#8A8377]">
            <div className="flex flex-wrap items-center gap-2">
              {data ? (
                <>
                  <span className="rounded bg-[#F2EFE8] px-1.5 py-0.5 font-medium text-[#544F46]">
                    {data.provider === "llm"
                      ? `${data.providerLabel} · ${data.modelName}`
                      : data.modelName}
                  </span>
                  <span className="tabular-nums">
                    {data.cached ? "缓存秒开" : "刚生成"} · {data.charCount} 字
                  </span>
                </>
              ) : (
                <span>点击左侧任意 K 线可切换分析对应历史交易日</span>
              )}
            </div>

            {targetDate && onOpenSplitView ? (
              <button
                type="button"
                onClick={() => onOpenSplitView(targetDate)}
                className="font-semibold text-[#3D6F8F] hover:text-[#141413]"
              >
                进入 {targetDate} 分时详情 →
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Multi-API Configuration Modal */}
      <AiProviderModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        store={store}
        onSelect={(id) => {
          selectProvider(id);
          setModalOpen(false);
        }}
        onSaveSlot={(slot, activate) => {
          saveSlot(slot, activate);
          setModalOpen(false);
        }}
        onDeleteSlot={deleteSlot}
      />
    </>
  );
}
