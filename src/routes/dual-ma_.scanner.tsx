import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { RequireAccess } from "@/components/require-access";
import { TickerLogo } from "@/components/ticker-logo";
import { DualMaMiniChart, DualMaSubNav } from "@/components/dual-ma-mini-chart";
import {
  ALL_MA_LINE_KEYS,
  matchMaCrossRule,
  type CrossDirection,
  type MaCrossEvent,
  type MaCrossFilterRule,
  type MaLineKey,
} from "@/lib/dual-ma-core";
import {
  scanDualMaDatabase,
  type DualMaScannerItem,
  type DualMaScannerPayload,
  type ScannerTimeframe,
} from "@/lib/dual-ma-scanner";
import {
  readSearchParam,
  replaceUrlSearch,
  useScrollRestore,
} from "@/lib/scroll-restoration";

export const Route = createFileRoute("/dual-ma_/scanner")({
  component: DualMaScannerPage,
});

type FilterRuleWithId = MaCrossFilterRule & { id: string };
type MatchLogic = "and" | "or";
type SortMode = "recent" | "tight" | "ticker";
type TimeframeFilter = "all" | ScannerTimeframe;

const PRESET_RULES: Array<{ label: string; fast: MaLineKey; slow: MaLineKey; direction: CrossDirection; tone: "up" | "down" }> = [
  { label: "EMA20 上穿 EMA60", fast: "EMA20", slow: "EMA60", direction: "up", tone: "up" },
  { label: "MA20 上穿 MA60", fast: "MA20", slow: "MA60", direction: "up", tone: "up" },
  { label: "EMA60 上穿 EMA120", fast: "EMA60", slow: "EMA120", direction: "up", tone: "up" },
  { label: "MA60 上穿 MA120", fast: "MA60", slow: "MA120", direction: "up", tone: "up" },
  { label: "EMA20 下穿 EMA60", fast: "EMA20", slow: "EMA60", direction: "down", tone: "down" },
  { label: "MA20 下穿 MA60", fast: "MA20", slow: "MA60", direction: "down", tone: "down" },
  { label: "EMA60 下穿 EMA120", fast: "EMA60", slow: "EMA120", direction: "down", tone: "down" },
];

// Canonical fast->slow pairs split cleanly into Golden Cross vs Death Cross overview boards
const KEY_OTHER_GOLDEN_PAIRS: Array<{ fast: MaLineKey; slow: MaLineKey; direction: CrossDirection }> = [
  { fast: "EMA60", slow: "EMA120", direction: "up" },
  { fast: "MA60", slow: "MA120", direction: "up" },
  { fast: "EMA20", slow: "EMA120", direction: "up" },
  { fast: "MA20", slow: "MA120", direction: "up" },
];

const KEY_OTHER_DEATH_PAIRS: Array<{ fast: MaLineKey; slow: MaLineKey; direction: CrossDirection }> = [
  { fast: "EMA20", slow: "EMA60", direction: "down" },
  { fast: "MA20", slow: "MA60", direction: "down" },
  { fast: "EMA60", slow: "EMA120", direction: "down" },
  { fast: "MA60", slow: "MA120", direction: "down" },
  { fast: "EMA20", slow: "EMA120", direction: "down" },
  { fast: "MA20", slow: "MA120", direction: "down" },
];

const OTHER_GOLDEN_RULES: FilterRuleWithId[] = KEY_OTHER_GOLDEN_PAIRS.map((p) => ({
  id: ruleIdOf(p.fast, p.direction, p.slow),
  ...p,
}));

const OTHER_DEATH_RULES: FilterRuleWithId[] = KEY_OTHER_DEATH_PAIRS.map((p) => ({
  id: ruleIdOf(p.fast, p.direction, p.slow),
  ...p,
}));

const LINE_ORDER: Record<MaLineKey, number> = {
  EMA20: 1,
  MA20: 2,
  EMA60: 3,
  MA60: 4,
  EMA120: 5,
  MA120: 6,
};

function ruleIdOf(fast: MaLineKey, direction: CrossDirection | "both", slow: MaLineKey): string {
  return `${fast}:${direction}:${slow}`;
}

function directionLabel(dir: CrossDirection | "both"): string {
  if (dir === "up") return "上穿";
  if (dir === "down") return "下穿";
  return "上穿/下穿";
}

function formatBarsAgo(barsAgo: number, on: string, timeframe: ScannerTimeframe): string {
  const shortDate = on ? on.slice(5) : "";
  if (timeframe === "1wk") {
    if (barsAgo <= 0) return shortDate ? `本周 (${shortDate})` : "本周";
    return shortDate ? `${barsAgo}周前 (${shortDate})` : `${barsAgo}周前`;
  }
  if (barsAgo <= 0) return shortDate ? `最新 (${shortDate})` : "最新";
  return shortDate ? `${barsAgo}天前 (${shortDate})` : `${barsAgo}天前`;
}

function formatShortBarsAgo(barsAgo: number, timeframe: ScannerTimeframe): string {
  if (timeframe === "1wk") return barsAgo <= 0 ? "本周" : `${barsAgo}周前`;
  return barsAgo <= 0 ? "最新" : `${barsAgo}天前`;
}

function formatMoney(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return "—";
  return `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function parseRulesFromUrl(raw: string): FilterRuleWithId[] {
  if (!raw.trim()) return [];
  const validLines = new Set<string>(ALL_MA_LINE_KEYS);
  const out: FilterRuleWithId[] = [];
  const seen = new Set<string>();
  for (const part of raw.split(",")) {
    const [fast, dir, slow] = part.trim().split(":");
    if (!fast || !slow || fast === slow) continue;
    if (!validLines.has(fast) || !validLines.has(slow)) continue;
    if (dir !== "up" && dir !== "down" && dir !== "both") continue;
    const id = ruleIdOf(fast as MaLineKey, dir, slow as MaLineKey);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, fast: fast as MaLineKey, slow: slow as MaLineKey, direction: dir });
  }
  return out;
}

function serializeRulesToUrl(rules: FilterRuleWithId[]): string {
  return rules.map((r) => ruleIdOf(r.fast, r.direction, r.slow)).join(",");
}

function canonicalCrossesOf(crosses: MaCrossEvent[], maxDays: number): MaCrossEvent[] {
  return crosses
    .filter((ev) => ev.daysAgo <= maxDays && LINE_ORDER[ev.fast] < LINE_ORDER[ev.slow])
    .sort((a, b) => a.daysAgo - b.daysAgo || LINE_ORDER[a.fast] - LINE_ORDER[b.fast]);
}

function CollapsibleBoard({
  title,
  subtitle,
  count,
  dailyCount,
  weeklyCount,
  weeklyLoading,
  tfFilter,
  accentColor,
  defaultOpen = true,
  rightSlot,
  emptyText,
  children,
}: {
  title: string;
  subtitle: string;
  count: number;
  dailyCount?: number;
  weeklyCount?: number;
  weeklyLoading?: boolean;
  tfFilter?: TimeframeFilter;
  accentColor: string;
  defaultOpen?: boolean;
  rightSlot?: ReactNode;
  emptyText: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const showSplitBadges = tfFilter === "all" && dailyCount != null && weeklyCount != null;
  const keepOpenForWeeklyLoad = Boolean(weeklyLoading && tfFilter !== "1d");
  return (
    <section className="rounded-2xl border border-[#E6E1D6] bg-white shadow-[0_6px_22px_rgba(20,20,19,0.025)]">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 items-center gap-2.5 text-left"
        >
          <span className="h-4 w-1 shrink-0 rounded-full" style={{ backgroundColor: accentColor }} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold tracking-tight text-[#141413]">{title}</h2>
              <svg
                viewBox="0 0 16 16"
                aria-hidden="true"
                className={`size-3.5 text-[#8A8377] transition-transform ${open ? "rotate-180" : ""}`}
              >
                <path
                  d="M4 6l4 4 4-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <p className="mt-0.5 text-xs text-[#8A8377]">{subtitle}</p>
          </div>
        </button>

        <div className="flex items-center gap-2">
          {rightSlot}
          {showSplitBadges ? (
            <div className="hidden items-center gap-1.5 text-[11px] font-semibold tabular-nums sm:inline-flex">
              <span className="rounded-full border border-[#E6E1D6] bg-[#FAF9F5] px-2 py-0.5 text-[#6B665C]">
                日K {dailyCount}
              </span>
              <span className="rounded-full border border-[#F5D0C3] bg-[#FDF2EE] px-2 py-0.5 text-[#C6613F]">
                周K {weeklyLoading && weeklyCount === 0 ? "…" : weeklyCount}
              </span>
            </div>
          ) : null}
          <span className="inline-flex min-w-[28px] items-center justify-center rounded-full border border-[#E6E1D6] bg-[#FAF9F5] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#141413]">
            {count}
          </span>
        </div>
      </div>

      {open ? (
        <div className="border-t border-[#F2EFE8] px-5 py-4">
          {count === 0 && !keepOpenForWeeklyLoad ? (
            <div className="rounded-xl border border-dashed border-[#E6E1D6] bg-[#FAF9F5]/60 px-4 py-7 text-center text-xs text-[#8A8377]">
              {emptyText}
            </div>
          ) : (
            children
          )}
        </div>
      ) : null}
    </section>
  );
}

function FrameSubGroup<T>({
  label,
  badgeTone,
  extraTag,
  entries,
  loading,
  emptyText,
  renderItem,
}: {
  label: string;
  badgeTone: "daily" | "weekly";
  extraTag?: string;
  entries: T[];
  loading?: boolean;
  emptyText: string;
  renderItem: (entry: T) => ReactNode;
}) {
  const [open, setOpen] = useState(true);
  const pillCls =
    badgeTone === "weekly"
      ? "border-[#F5D0C3] bg-[#FDF2EE] text-[#C6613F]"
      : "border-[#E6E1D6] bg-[#FAF9F5] text-[#6B665C]";
  const dotColor = badgeTone === "weekly" ? "#C6613F" : "#6B665C";

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold tabular-nums transition-colors hover:opacity-85 ${pillCls}`}
        >
          <span className="inline-block size-1.5 rounded-full" style={{ backgroundColor: dotColor }} />
          <span>{label}</span>
          <span>{loading && entries.length === 0 ? "…" : entries.length}</span>
          <svg
            viewBox="0 0 16 16"
            aria-hidden="true"
            className={`size-3 transition-transform ${open ? "rotate-180" : ""}`}
          >
            <path
              d="M4 6l4 4 4-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        {extraTag ? (
          <span className="rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-semibold text-[#B45309]">
            {extraTag}
          </span>
        ) : null}
        {loading ? (
          <span className="text-[11px] text-[#8A8377]">正在拉取周 K 历史数据…</span>
        ) : null}
      </div>

      {open ? (
        entries.length > 0 ? (
          <div className="mt-3 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {entries.map(renderItem)}
          </div>
        ) : loading ? (
          <div className="mt-3 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-36 animate-pulse rounded-2xl border border-[#E6E1D6] bg-[#FAF9F5]/70 p-4"
              />
            ))}
          </div>
        ) : (
          <p className="mt-2.5 text-xs text-[#8A8377]">{emptyText}</p>
        )
      ) : null}
    </div>
  );
}

function FrameSplitBoardBody<T>({
  tfFilter,
  dailyEntries,
  weeklyEntries,
  weeklyLoading,
  dailyEmptyText,
  weeklyEmptyText,
  weeklyExtraTag,
  renderItem,
}: {
  tfFilter: TimeframeFilter;
  dailyEntries: T[];
  weeklyEntries: T[];
  weeklyLoading: boolean;
  dailyEmptyText: string;
  weeklyEmptyText: string;
  weeklyExtraTag?: string;
  renderItem: (entry: T) => ReactNode;
}) {
  if (tfFilter === "1d") {
    return (
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {dailyEntries.map(renderItem)}
      </div>
    );
  }
  if (tfFilter === "1wk") {
    if (weeklyLoading && weeklyEntries.length === 0) {
      return (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-36 animate-pulse rounded-2xl border border-[#E6E1D6] bg-[#FAF9F5]/70 p-4"
            />
          ))}
        </div>
      );
    }
    return (
      <div className="space-y-2.5">
        {weeklyExtraTag && weeklyEntries.length > 0 ? (
          <div className="inline-flex rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 text-[11px] font-semibold text-[#B45309]">
            {weeklyExtraTag}
          </div>
        ) : null}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {weeklyEntries.map(renderItem)}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <FrameSubGroup
        label="日 K"
        badgeTone="daily"
        entries={dailyEntries}
        emptyText={dailyEmptyText}
        renderItem={renderItem}
      />
      <div className="border-t border-[#F2EFE8] pt-4">
        <FrameSubGroup
          label="周 K"
          badgeTone="weekly"
          extraTag={weeklyEntries.length > 0 ? weeklyExtraTag : undefined}
          entries={weeklyEntries}
          loading={weeklyLoading && weeklyEntries.length === 0}
          emptyText={weeklyEmptyText}
          renderItem={renderItem}
        />
      </div>
    </div>
  );
}

function ScannerCard({
  item,
  mode,
  highlightedCrosses,
  maxDays,
}: {
  item: DualMaScannerItem;
  mode: "cluster" | "cross";
  highlightedCrosses: MaCrossEvent[];
  maxDays: number;
}) {
  const leadCross = highlightedCrosses[0] ?? null;
  const canonical = useMemo(
    () => canonicalCrossesOf(item.recentCrosses, maxDays),
    [item.recentCrosses, maxDays],
  );

  // Secondary cross tags (excluding the primary lead cross already showcased)
  const extraCrosses = useMemo(() => {
    const seen = new Set<string>();
    if (leadCross) {
      seen.add(`${leadCross.fast}:${leadCross.direction}:${leadCross.slow}`);
      seen.add(`${leadCross.slow}:${leadCross.direction === "up" ? "down" : "up"}:${leadCross.fast}`);
    }
    const list: MaCrossEvent[] = [];
    for (const ev of [...highlightedCrosses.slice(1), ...canonical]) {
      const key = `${ev.fast}:${ev.direction}:${ev.slow}`;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(ev);
      if (list.length >= 2) break;
    }
    return list;
  }, [canonical, highlightedCrosses, leadCross]);

  const cardBg =
    mode === "cluster"
      ? "border-[#E6E1D6] bg-white hover:border-[#C6613F]/55"
      : leadCross?.direction === "down"
        ? "border-[#FECACA]/85 bg-[#FFFBFB] hover:border-[#DC2626]/55"
        : "border-[#A7F3D0]/85 bg-[#F8FDFB] hover:border-[#29AB87]/65";

  const activeZone =
    item.nearestSup?.current
      ? { role: "支撑" as const, z: item.nearestSup }
      : item.nearestRes?.current
        ? { role: "压力" as const, z: item.nearestRes }
        : item.nearestSup
          ? { role: "支撑" as const, z: item.nearestSup }
          : item.nearestRes
            ? { role: "压力" as const, z: item.nearestRes }
            : null;

  const isWeekly = item.timeframe === "1wk";

  return (
    <Link
      to="/dual-ma"
      search={{ ticker: item.ticker, tf: item.timeframe }}
      className={`group flex flex-col justify-between rounded-2xl border p-3.5 transition-all hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgba(20,20,19,0.06)] ${cardBg}`}
    >
      {/* Top Identity Row: Logo + Ticker + Close + TOC */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <TickerLogo ticker={item.ticker} size="compact" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[15px] font-extrabold tracking-tight text-[#141413] group-hover:text-[#C6613F]">
                {item.ticker}
              </span>
              <span
                className={`rounded px-1 py-0.5 text-[9.5px] font-bold ${
                  isWeekly
                    ? "border border-[#F5D0C3] bg-[#FDF2EE] text-[#C6613F]"
                    : "border border-[#E6E1D6] bg-[#FAF9F5] text-[#6B665C]"
                }`}
              >
                {isWeekly ? "周K" : "日K"}
              </span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                  item.tocState === "bull"
                    ? "bg-[#29AB87]/12 text-[#177E61]"
                    : item.tocState === "bear"
                      ? "bg-[#453636]/12 text-[#453636]"
                      : "bg-[#B2B5BE]/20 text-[#6B665C]"
                }`}
              >
                {item.tocState === "bull" ? "多" : item.tocState === "bear" ? "空" : "中"}{" "}
                {item.tocBullScore}:{item.tocBearScore}
              </span>
            </div>
            <div className="max-w-[9rem] truncate text-[11px] text-[#8A8377]">{item.name}</div>
          </div>
        </div>

        <span className="shrink-0 text-sm font-bold tabular-nums text-[#141413]">
          {formatMoney(item.close)}
        </span>
      </div>

      {/* Middle Hero Row: Primary Metric + Mini Dual-MA Chart */}
      <div className="mt-3 flex items-center justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          {mode === "cluster" ? (
            <>
              <div className="flex items-baseline gap-1">
                <span className="text-2xl font-extrabold tracking-tight tabular-nums text-[#B45309]">
                  {item.maSpreadPct != null ? `${item.maSpreadPct.toFixed(2)}%` : "—"}
                </span>
              </div>
              <div className="mt-0.5 text-[11px] font-medium text-[#6B665C]">
                {isWeekly ? "周线 MA20/60/120 离散度" : "MA20/60/120 离散度"}
              </div>
              <div className="mt-1 text-[10.5px] tabular-nums text-[#8A8377]">
                ET {item.latestDate}
              </div>
            </>
          ) : leadCross ? (
            <>
              <div
                className={`inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-lg border px-1.5 py-0.5 text-[11px] font-bold ${
                  leadCross.direction === "up"
                    ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#15803D]"
                    : "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
                }`}
              >
                <span>{leadCross.fast}</span>
                <span>{leadCross.direction === "up" ? "↗上穿" : "↘下穿"}</span>
                <span>{leadCross.slow}</span>
              </div>
              <div className="mt-1.5 text-[11.5px] font-semibold tabular-nums text-[#141413]">
                {formatBarsAgo(leadCross.daysAgo, leadCross.on, item.timeframe)}
              </div>
              <div className="mt-0.5 text-[10.5px] tabular-nums text-[#8A8377]">
                {item.isClustered
                  ? `均线密集 · 离散 ${item.maSpreadPct?.toFixed(2)}%`
                  : item.maSpreadPct != null
                    ? `三均线离散 ${item.maSpreadPct.toFixed(2)}%`
                    : `ET ${item.latestDate}`}
              </div>
            </>
          ) : (
            <>
              <div className="text-sm font-bold text-[#141413]">
                离散 {item.maSpreadPct != null ? `${item.maSpreadPct.toFixed(2)}%` : "—"}
              </div>
              <div className="mt-0.5 text-[10.5px] text-[#8A8377]">ET {item.latestDate}</div>
            </>
          )}
        </div>

        <DualMaMiniChart
          series={item.miniSeries}
          highlightDaysAgo={leadCross ? leadCross.daysAgo : null}
          highlightTone={leadCross ? leadCross.direction : null}
        />
      </div>

      {/* Extra Signals Row (Weekly Super / Clusters / Extra Crosses / Turns / 2B) */}
      {(item.isWeeklyClusterSuper || extraCrosses.length > 0 || (mode === "cross" && item.isClustered) || item.ma20Turn || item.hasTwoB) ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-1">
          {item.isWeeklyClusterSuper ? (
            <span className="rounded border border-[#F59E0B]/45 bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-bold text-[#B45309]">
              周线密集·翻倍前兆
            </span>
          ) : mode === "cross" && item.isClustered ? (
            <span className="rounded border border-[#FDE68A] bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-semibold text-[#B45309]">
              均线密集 {item.maSpreadPct?.toFixed(2)}%
            </span>
          ) : null}
          {extraCrosses.map((ev) => (
            <span
              key={`${ev.fast}:${ev.direction}:${ev.slow}`}
              className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                ev.direction === "up"
                  ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#15803D]"
                  : "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
              }`}
            >
              {ev.fast}
              {ev.direction === "up" ? "上穿" : "下穿"}
              {ev.slow} · {formatShortBarsAgo(ev.daysAgo, item.timeframe)}
            </span>
          ))}
          {item.ma20Turn === "up" ? (
            <span className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-semibold text-[#15803D]">
              MA20拐头↑
            </span>
          ) : null}
          {item.hasTwoB ? (
            <span className="rounded border border-[#99F6E4] bg-[#F0FDFA] px-1.5 py-0.5 text-[10px] font-semibold text-[#0F766E]">
              合格2B
            </span>
          ) : null}
        </div>
      ) : null}

      {/* Bottom Zone + CTA Footer */}
      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#F2EFE8] pt-2 text-[11px]">
        {activeZone ? (
          <span
            className={`truncate rounded px-1.5 py-0.5 font-semibold tabular-nums ${
              activeZone.role === "支撑"
                ? "bg-[#ECFDF5] text-[#047857]"
                : "bg-[#FFF1F2] text-[#BE123C]"
            }`}
          >
            {activeZone.z.current ? `当前${activeZone.role}` : `近${activeZone.role}`}
            {activeZone.z.low}–{activeZone.z.high}
            {activeZone.z.strength ? `(${activeZone.z.strength})` : ""}
          </span>
        ) : (
          <span className="text-[#8A8377]">{isWeekly ? "周K" : "日K"}</span>
        )}
        <span className="shrink-0 font-medium text-[#8A8377] transition-colors group-hover:text-[#C6613F]">
          看{isWeekly ? "周K" : "日K"} →
        </span>
      </div>
    </Link>
  );
}

const ALL_MAJOR_GOLDEN_PAIRS: Array<{ fast: MaLineKey; slow: MaLineKey; direction: CrossDirection }> = [
  { fast: "EMA20", slow: "EMA60", direction: "up" },
  { fast: "MA20", slow: "MA60", direction: "up" },
  ...KEY_OTHER_GOLDEN_PAIRS,
];

/**
 * Plan A: When a stock has BOTH golden and death crosses within the lookback window,
 * classify strictly by the most recent cross direction so it never appears in both boards.
 */
function dominantCrossDirection(
  item: DualMaScannerItem,
  maxBars: number,
): CrossDirection | null {
  const upHits: MaCrossEvent[] = [];
  for (const pair of ALL_MAJOR_GOLDEN_PAIRS) {
    const h = matchMaCrossRule(item.recentCrosses, pair, maxBars);
    if (h) upHits.push(h);
  }
  const downHits: MaCrossEvent[] = [];
  for (const pair of KEY_OTHER_DEATH_PAIRS) {
    const h = matchMaCrossRule(item.recentCrosses, pair, maxBars);
    if (h) downHits.push(h);
  }

  if (upHits.length === 0 && downHits.length === 0) return null;
  if (upHits.length > 0 && downHits.length === 0) return "up";
  if (downHits.length > 0 && upHits.length === 0) return "down";

  upHits.sort((a, b) => a.daysAgo - b.daysAgo || LINE_ORDER[a.fast] - LINE_ORDER[b.fast]);
  downHits.sort((a, b) => a.daysAgo - b.daysAgo || LINE_ORDER[a.fast] - LINE_ORDER[b.fast]);

  const newestUp = upHits[0];
  const newestDown = downHits[0];
  if (newestUp.daysAgo !== newestDown.daysAgo) {
    return newestUp.daysAgo < newestDown.daysAgo ? "up" : "down";
  }
  if (item.tocBullScore !== item.tocBearScore) {
    return item.tocBullScore > item.tocBearScore ? "up" : "down";
  }
  return LINE_ORDER[newestUp.fast] <= LINE_ORDER[newestDown.fast] ? "up" : "down";
}

function computeBoardsForItems(items: DualMaScannerItem[], maxBars: number) {
  const clustered = items
    .filter((it) => it.isClustered)
    .sort((a, b) => (a.maSpreadPct ?? 9999) - (b.maSpreadPct ?? 9999));

  const ema20Up60: Array<{ item: DualMaScannerItem; hit: MaCrossEvent }> = [];
  const ma20Up60: Array<{ item: DualMaScannerItem; hit: MaCrossEvent }> = [];
  const otherGolden: Array<{ item: DualMaScannerItem; hits: MaCrossEvent[] }> = [];
  const otherDeath: Array<{ item: DualMaScannerItem; hits: MaCrossEvent[] }> = [];

  for (const item of items) {
    const domDir = dominantCrossDirection(item, maxBars);

    if (domDir !== "down") {
      const eHit = matchMaCrossRule(item.recentCrosses, { fast: "EMA20", slow: "EMA60", direction: "up" }, maxBars);
      if (eHit) ema20Up60.push({ item, hit: eHit });

      const mHit = matchMaCrossRule(item.recentCrosses, { fast: "MA20", slow: "MA60", direction: "up" }, maxBars);
      if (mHit) ma20Up60.push({ item, hit: mHit });

      const gHits: MaCrossEvent[] = [];
      for (const pair of KEY_OTHER_GOLDEN_PAIRS) {
        const hit = matchMaCrossRule(item.recentCrosses, pair, maxBars);
        if (hit) gHits.push(hit);
      }
      if (gHits.length > 0) {
        gHits.sort((a, b) => a.daysAgo - b.daysAgo);
        otherGolden.push({ item, hits: gHits });
      }
    }

    if (domDir !== "up") {
      const dHits: MaCrossEvent[] = [];
      for (const pair of KEY_OTHER_DEATH_PAIRS) {
        const hit = matchMaCrossRule(item.recentCrosses, pair, maxBars);
        if (hit) dHits.push(hit);
      }
      if (dHits.length > 0) {
        dHits.sort((a, b) => a.daysAgo - b.daysAgo);
        otherDeath.push({ item, hits: dHits });
      }
    }
  }

  ema20Up60.sort(
    (a, b) => (a.item.maSpreadPct ?? 9999) - (b.item.maSpreadPct ?? 9999) || a.hit.daysAgo - b.hit.daysAgo,
  );
  ma20Up60.sort(
    (a, b) => (a.item.maSpreadPct ?? 9999) - (b.item.maSpreadPct ?? 9999) || a.hit.daysAgo - b.hit.daysAgo,
  );
  otherGolden.sort(
    (a, b) => (a.item.maSpreadPct ?? 9999) - (b.item.maSpreadPct ?? 9999) || a.hits[0].daysAgo - b.hits[0].daysAgo,
  );
  otherDeath.sort(
    (a, b) => (a.item.maSpreadPct ?? 9999) - (b.item.maSpreadPct ?? 9999) || a.hits[0].daysAgo - b.hits[0].daysAgo,
  );

  return { clustered, ema20Up60, ma20Up60, otherGolden, otherDeath };
}

function DualMaScannerPage() {
  // Restore filter state from URL query params so browser Back returns cleanly
  const [query, setQuery] = useState<string>(() => readSearchParam("q"));
  const [clusterOnly, setClusterOnly] = useState<boolean>(() => readSearchParam("cluster") === "1");
  const [tfFilter, setTfFilter] = useState<TimeframeFilter>(() => {
    const raw = readSearchParam("tf");
    return raw === "1d" || raw === "1wk" ? raw : "all";
  });
  const [maxDays, setMaxDays] = useState<number>(() => {
    const parsed = Number(readSearchParam("days"));
    return parsed >= 1 && parsed <= 5 ? Math.round(parsed) : 5;
  });
  const [matchLogic, setMatchLogic] = useState<MatchLogic>(() =>
    readSearchParam("logic") === "or" ? "or" : "and",
  );
  const [crossRules, setCrossRules] = useState<FilterRuleWithId[]>(() =>
    parseRulesFromUrl(readSearchParam("rules")),
  );
  const [sortMode, setSortMode] = useState<SortMode>("tight");

  // Custom crossover rule builder form state
  const [builderFast, setBuilderFast] = useState<MaLineKey>("EMA20");
  const [builderDir, setBuilderDir] = useState<CrossDirection | "both">("up");
  const [builderSlow, setBuilderSlow] = useState<MaLineKey>("EMA60");

  const [dailyPayload, setDailyPayload] = useState<DualMaScannerPayload | null>(null);
  const [weeklyPayload, setWeeklyPayload] = useState<DualMaScannerPayload | null>(null);
  const [dailyLoading, setDailyLoading] = useState<boolean>(true);
  const [weeklyLoading, setWeeklyLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");

  const loadScan = useCallback(async (force = false) => {
    setDailyLoading(true);
    setWeeklyLoading(true);
    setError("");

    const dailyTask = scanDualMaDatabase({ data: { timeframe: "1d", force } })
      .then((res) => {
        setDailyPayload(res);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "日 K 双均线扫描加载失败，请稍后重试");
      })
      .finally(() => {
        setDailyLoading(false);
      });

    const weeklyTask = scanDualMaDatabase({ data: { timeframe: "1wk", force } })
      .then((res) => {
        setWeeklyPayload(res);
      })
      .catch((err) => {
        setError((prev) =>
          prev || (err instanceof Error ? err.message : "周 K 双均线扫描加载失败，请稍后重试"),
        );
      })
      .finally(() => {
        setWeeklyLoading(false);
      });

    await Promise.all([dailyTask, weeklyTask]);
  }, []);

  useEffect(() => {
    void loadScan(false);
  }, [loadScan]);

  // Sync filters to URL
  useEffect(() => {
    replaceUrlSearch({
      q: query.trim() || null,
      cluster: clusterOnly ? "1" : null,
      tf: tfFilter !== "all" ? tfFilter : null,
      days: maxDays !== 5 ? String(maxDays) : null,
      logic: crossRules.length >= 2 ? matchLogic : null,
      rules: crossRules.length > 0 ? serializeRulesToUrl(crossRules) : null,
    });
  }, [clusterOnly, crossRules, matchLogic, maxDays, query, tfFilter]);

  const loading = dailyLoading || weeklyLoading;
  const hasAnyPayload = Boolean(dailyPayload || weeklyPayload);
  useScrollRestore(!dailyLoading && Boolean(dailyPayload));

  const dailyItems = dailyPayload?.items ?? [];
  const weeklyItems = weeklyPayload?.items ?? [];

  const togglePresetRule = (fast: MaLineKey, direction: CrossDirection, slow: MaLineKey) => {
    const id = ruleIdOf(fast, direction, slow);
    setCrossRules((prev) => {
      if (prev.some((r) => r.id === id)) {
        return prev.filter((r) => r.id !== id);
      }
      return [...prev, { id, fast, slow, direction }];
    });
  };

  const addBuilderRule = () => {
    if (builderFast === builderSlow) return;
    const id = ruleIdOf(builderFast, builderDir, builderSlow);
    setCrossRules((prev) => {
      if (prev.some((r) => r.id === id)) return prev;
      return [...prev, { id, fast: builderFast, slow: builderSlow, direction: builderDir }];
    });
  };

  const removeRule = (id: string) => {
    setCrossRules((prev) => prev.filter((r) => r.id !== id));
  };

  const resetFilters = () => {
    setQuery("");
    setClusterOnly(false);
    setCrossRules([]);
    setMaxDays(5);
    setMatchLogic("and");
  };

  const hasActiveFilter = query.trim().length > 0 || clusterOnly || crossRules.length > 0;

  // Overview boards for Daily (1d) & Weekly (1wk), smallest MA spread first
  const dailyBoards = useMemo(() => computeBoardsForItems(dailyItems, maxDays), [dailyItems, maxDays]);
  const weeklyBoards = useMemo(() => computeBoardsForItems(weeklyItems, maxDays), [weeklyItems, maxDays]);

  const countFor = (d: number, w: number) => (tfFilter === "1d" ? d : tfFilter === "1wk" ? w : d + w);

  const isEma20Up60Active =
    !clusterOnly && crossRules.length === 1 && crossRules[0].id === ruleIdOf("EMA20", "up", "EMA60");

  const isMa20Up60Active =
    !clusterOnly && crossRules.length === 1 && crossRules[0].id === ruleIdOf("MA20", "up", "MA60");

  const isOtherGoldenActive =
    !clusterOnly &&
    matchLogic === "or" &&
    crossRules.length === OTHER_GOLDEN_RULES.length &&
    OTHER_GOLDEN_RULES.every((r) => crossRules.some((cur) => cur.id === r.id));

  const isOtherDeathActive =
    !clusterOnly &&
    matchLogic === "or" &&
    crossRules.length === OTHER_DEATH_RULES.length &&
    OTHER_DEATH_RULES.every((r) => crossRules.some((cur) => cur.id === r.id));

  // Unified filtered results (split cleanly into Daily & Weekly) whenever ANY filter is active
  const filterItemsList = useCallback(
    (source: DualMaScannerItem[]) => {
      if (!hasActiveFilter) return [];
      const needle = query.trim().toUpperCase();
      const matched: Array<{ item: DualMaScannerItem; hits: MaCrossEvent[]; minDaysAgo: number }> = [];
      const enforceUpDom = isEma20Up60Active || isMa20Up60Active || isOtherGoldenActive;
      const enforceDownDom = isOtherDeathActive;

      for (const item of source) {
        if (needle) {
          const hay = `${item.ticker} ${item.name}`.toUpperCase();
          if (!hay.includes(needle)) continue;
        }
        if (clusterOnly && !item.isClustered) continue;

        if (enforceUpDom && dominantCrossDirection(item, maxDays) === "down") continue;
        if (enforceDownDom && dominantCrossDirection(item, maxDays) === "up") continue;

        let hits: MaCrossEvent[] = [];
        if (crossRules.length > 0) {
          const ruleHits = crossRules.map((r) => matchMaCrossRule(item.recentCrosses, r, maxDays));
          const ok = matchLogic === "and" ? ruleHits.every(Boolean) : ruleHits.some(Boolean);
          if (!ok) continue;
          hits = ruleHits.filter((h): h is MaCrossEvent => h != null).sort((a, b) => a.daysAgo - b.daysAgo);
        } else {
          hits = canonicalCrossesOf(item.recentCrosses, maxDays);
        }

        const minDaysAgo = hits.length > 0 ? hits[0].daysAgo : 999;
        matched.push({ item, hits, minDaysAgo });
      }

      if (sortMode === "tight") {
        matched.sort((a, b) => (a.item.maSpreadPct ?? 9999) - (b.item.maSpreadPct ?? 9999) || a.minDaysAgo - b.minDaysAgo);
      } else if (sortMode === "ticker") {
        matched.sort((a, b) => a.item.ticker.localeCompare(b.item.ticker));
      } else {
        matched.sort((a, b) => a.minDaysAgo - b.minDaysAgo || (a.item.maSpreadPct ?? 9999) - (b.item.maSpreadPct ?? 9999));
      }
      return matched;
    },
    [
      clusterOnly,
      crossRules,
      hasActiveFilter,
      isEma20Up60Active,
      isMa20Up60Active,
      isOtherDeathActive,
      isOtherGoldenActive,
      matchLogic,
      maxDays,
      query,
      sortMode,
    ],
  );

  const filteredDaily = useMemo(() => filterItemsList(dailyItems), [dailyItems, filterItemsList]);
  const filteredWeekly = useMemo(() => filterItemsList(weeklyItems), [filterItemsList, weeklyItems]);

  const windowUnitLabel = tfFilter === "1d" ? "天" : tfFilter === "1wk" ? "周" : "根K线";
  const windowDescLabel =
    tfFilter === "1d"
      ? `${maxDays} 个交易日`
      : tfFilter === "1wk"
        ? `${maxDays} 周`
        : `${maxDays} 根K线（日K ${maxDays}天 / 周K ${maxDays}周）`;

  const renderSplitMeta = (d: number, w: number, fallbackText: string) => {
    if (tfFilter !== "all") return fallbackText;
    return `日 ${d} · 周 ${weeklyLoading && !weeklyPayload ? "…" : w}`;
  };

  return (
    <RequireAccess>
      <main className="min-h-screen bg-[#FAF9F5] text-[#141413]">
        <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 md:py-8">
          {/* Page Header */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3.5">
              <h1 className="text-2xl font-bold tracking-tight text-[#141413] sm:text-3xl">
                双均线系统
              </h1>
              <DualMaSubNav active="scanner" />
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#8A8377]">
              {/* Daily / Weekly / All Timeframe Switcher */}
              <div className="inline-flex rounded-xl border border-[#E6E1D6] bg-white p-0.5 text-xs">
                {(
                  [
                    { key: "all", label: "全部 (日K+周K)" },
                    { key: "1d", label: "仅日 K" },
                    { key: "1wk", label: "仅周 K" },
                  ] as const
                ).map(({ key, label }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTfFilter(key)}
                    className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                      tfFilter === key
                        ? "bg-[#141413] text-white"
                        : "text-[#6B665C] hover:text-[#141413]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {dailyPayload ? (
                <span>
                  日K <strong className="text-[#141413]">{dailyPayload.scannedCount}</strong> 只 · 周K{" "}
                  {weeklyLoading && !weeklyPayload ? (
                    <span className="text-[#C6613F]">扫描中…</span>
                  ) : (
                    <strong className="text-[#141413]">{weeklyPayload?.scannedCount ?? 0}</strong>
                  )}{" "}
                  {weeklyPayload ? "只" : ""}
                </span>
              ) : (
                <span>仅扫描数据库标的（日K + 周K）</span>
              )}
              <button
                type="button"
                disabled={loading}
                onClick={() => void loadScan(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E6E1D6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#141413] transition-colors hover:border-[#C6613F]/50 hover:text-[#C6613F] disabled:opacity-50"
              >
                {loading ? "扫描中…" : "重新扫描"}
              </button>
            </div>
          </div>

          {/* Top 5 Quick Stat Summary Cards */}
          <section className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <button
              type="button"
              onClick={() => {
                setCrossRules([]);
                setClusterOnly((v) => !v);
              }}
              className={`flex items-center justify-between rounded-2xl border p-4 text-left transition-all hover:-translate-y-0.5 ${
                clusterOnly && crossRules.length === 0
                  ? "border-[#C6613F] bg-[#FDF8F5] ring-1 ring-[#C6613F]/25"
                  : "border-[#E6E1D6] bg-white hover:border-[#C6613F]/45"
              }`}
            >
              <div>
                <div className="text-xs font-semibold text-[#6B665C]">均线密集 (≤2.5%)</div>
                <div className="mt-0.5 text-[11px] tabular-nums text-[#8A8377]">
                  {renderSplitMeta(
                    dailyBoards.clustered.length,
                    weeklyBoards.clustered.length,
                    "MA20 / 60 / 120 粘合",
                  )}
                </div>
              </div>
              <span className="text-2xl font-extrabold tabular-nums text-[#B45309]">
                {!hasAnyPayload && loading
                  ? "—"
                  : countFor(dailyBoards.clustered.length, weeklyBoards.clustered.length)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                const isAlready =
                  !clusterOnly && crossRules.length === 1 && crossRules[0].id === ruleIdOf("EMA20", "up", "EMA60");
                if (isAlready) {
                  setCrossRules([]);
                  return;
                }
                setClusterOnly(false);
                setMatchLogic("and");
                setCrossRules([{ id: ruleIdOf("EMA20", "up", "EMA60"), fast: "EMA20", slow: "EMA60", direction: "up" }]);
              }}
              className={`flex items-center justify-between rounded-2xl border p-4 text-left transition-all hover:-translate-y-0.5 ${
                !clusterOnly && crossRules.length === 1 && crossRules[0].id === ruleIdOf("EMA20", "up", "EMA60")
                  ? "border-[#29AB87] bg-[#F2FBF7] ring-1 ring-[#29AB87]/25"
                  : "border-[#E6E1D6] bg-white hover:border-[#29AB87]/50"
              }`}
            >
              <div>
                <div className="text-xs font-semibold text-[#6B665C]">EMA20 上穿 EMA60</div>
                <div className="mt-0.5 text-[11px] tabular-nums text-[#8A8377]">
                  {renderSplitMeta(
                    dailyBoards.ema20Up60.length,
                    weeklyBoards.ema20Up60.length,
                    `近 ${maxDays} ${windowUnitLabel}内`,
                  )}
                </div>
              </div>
              <span className="text-2xl font-extrabold tabular-nums text-[#15803D]">
                {!hasAnyPayload && loading
                  ? "—"
                  : countFor(dailyBoards.ema20Up60.length, weeklyBoards.ema20Up60.length)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                const isAlready =
                  !clusterOnly && crossRules.length === 1 && crossRules[0].id === ruleIdOf("MA20", "up", "MA60");
                if (isAlready) {
                  setCrossRules([]);
                  return;
                }
                setClusterOnly(false);
                setMatchLogic("and");
                setCrossRules([{ id: ruleIdOf("MA20", "up", "MA60"), fast: "MA20", slow: "MA60", direction: "up" }]);
              }}
              className={`flex items-center justify-between rounded-2xl border p-4 text-left transition-all hover:-translate-y-0.5 ${
                !clusterOnly && crossRules.length === 1 && crossRules[0].id === ruleIdOf("MA20", "up", "MA60")
                  ? "border-[#29AB87] bg-[#F2FBF7] ring-1 ring-[#29AB87]/25"
                  : "border-[#E6E1D6] bg-white hover:border-[#29AB87]/50"
              }`}
            >
              <div>
                <div className="text-xs font-semibold text-[#6B665C]">MA20 上穿 MA60</div>
                <div className="mt-0.5 text-[11px] tabular-nums text-[#8A8377]">
                  {renderSplitMeta(
                    dailyBoards.ma20Up60.length,
                    weeklyBoards.ma20Up60.length,
                    `近 ${maxDays} ${windowUnitLabel}内`,
                  )}
                </div>
              </div>
              <span className="text-2xl font-extrabold tabular-nums text-[#047857]">
                {!hasAnyPayload && loading
                  ? "—"
                  : countFor(dailyBoards.ma20Up60.length, weeklyBoards.ma20Up60.length)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (isOtherGoldenActive) {
                  resetFilters();
                  return;
                }
                setClusterOnly(false);
                setMatchLogic("or");
                setCrossRules(OTHER_GOLDEN_RULES);
              }}
              className={`flex items-center justify-between rounded-2xl border p-4 text-left transition-all hover:-translate-y-0.5 ${
                isOtherGoldenActive
                  ? "border-[#0F766E] bg-[#F0FDFA] ring-1 ring-[#0F766E]/25"
                  : "border-[#E6E1D6] bg-white hover:border-[#0F766E]/45"
              }`}
            >
              <div>
                <div className="text-xs font-semibold text-[#6B665C]">其他均线金叉</div>
                <div className="mt-0.5 text-[11px] tabular-nums text-[#8A8377]">
                  {renderSplitMeta(
                    dailyBoards.otherGolden.length,
                    weeklyBoards.otherGolden.length,
                    `近 ${maxDays} ${windowUnitLabel}上穿 120`,
                  )}
                </div>
              </div>
              <span className="text-2xl font-extrabold tabular-nums text-[#0F766E]">
                {!hasAnyPayload && loading
                  ? "—"
                  : countFor(dailyBoards.otherGolden.length, weeklyBoards.otherGolden.length)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (isOtherDeathActive) {
                  resetFilters();
                  return;
                }
                setClusterOnly(false);
                setMatchLogic("or");
                setCrossRules(OTHER_DEATH_RULES);
              }}
              className={`flex items-center justify-between rounded-2xl border p-4 text-left transition-all hover:-translate-y-0.5 ${
                isOtherDeathActive
                  ? "border-[#DC2626] bg-[#FEF2F2] ring-1 ring-[#DC2626]/25"
                  : "border-[#E6E1D6] bg-white hover:border-[#DC2626]/45"
              }`}
            >
              <div>
                <div className="text-xs font-semibold text-[#6B665C]">其他均线死叉</div>
                <div className="mt-0.5 text-[11px] tabular-nums text-[#8A8377]">
                  {renderSplitMeta(
                    dailyBoards.otherDeath.length,
                    weeklyBoards.otherDeath.length,
                    `近 ${maxDays} ${windowUnitLabel}下穿 60/120`,
                  )}
                </div>
              </div>
              <span className="text-2xl font-extrabold tabular-nums text-[#B91C1C]">
                {!hasAnyPayload && loading
                  ? "—"
                  : countFor(dailyBoards.otherDeath.length, weeklyBoards.otherDeath.length)}
              </span>
            </button>
          </section>

          {/* Filter Panel: Search + Presets + Custom "XX 上穿/下穿 XX" Condition Builder */}
          <section className="mt-4 rounded-2xl border border-[#E6E1D6] bg-white p-4 shadow-[0_6px_22px_rgba(20,20,19,0.025)]">
            <div className="flex flex-col gap-3.5">
              {/* Row 1: Search + Quick Crossover Preset Chips + Cluster Only */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex items-center">
                  <svg
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 size-4 text-[#8A8377]"
                  >
                    <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" />
                    <path d="M16 16l5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="搜索库内代码/名称…"
                    autoComplete="off"
                    spellCheck={false}
                    className="h-9 w-48 rounded-xl border border-[#E6E1D6] bg-[#FAF9F5] pl-9 pr-3 text-xs font-medium text-[#141413] outline-none transition-colors placeholder:text-[#8A8377] focus:border-[#C6613F] focus:bg-white sm:w-56"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setClusterOnly((v) => !v)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    clusterOnly
                      ? "border-[#D97706] bg-[#FFFBEB] text-[#B45309]"
                      : "border-[#E6E1D6] bg-[#FAF9F5] text-[#6B665C] hover:border-[#D97706]/50 hover:text-[#141413]"
                  }`}
                >
                  仅看均线密集 (≤2.5%)
                </button>

                <span className="hidden h-4 w-px bg-[#E6E1D6] sm:inline-block" />

                {PRESET_RULES.map((preset) => {
                  const id = ruleIdOf(preset.fast, preset.direction, preset.slow);
                  const active = crossRules.some((r) => r.id === id);
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => togglePresetRule(preset.fast, preset.direction, preset.slow)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? preset.tone === "up"
                            ? "border-[#29AB87] bg-[#ECFDF5] text-[#15803D]"
                            : "border-[#DC2626] bg-[#FEF2F2] text-[#B91C1C]"
                          : "border-[#E6E1D6] bg-[#FAF9F5] text-[#6B665C] hover:border-[#C6613F]/45 hover:text-[#141413]"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {/* Row 2: Custom "XX 均线 上穿/下穿 XX 均线" Condition Builder (<= 5 trading days) */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#F2EFE8] pt-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-[#6B665C]">自定义均线交叉条件：</span>

                  <select
                    value={builderFast}
                    onChange={(e) => setBuilderFast(e.target.value as MaLineKey)}
                    aria-label="主均线"
                    className="h-8 rounded-lg border border-[#E6E1D6] bg-[#FAF9F5] px-2.5 font-semibold text-[#141413] outline-none focus:border-[#C6613F] focus:bg-white"
                  >
                    {ALL_MA_LINE_KEYS.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>

                  <select
                    value={builderDir}
                    onChange={(e) => setBuilderDir(e.target.value as CrossDirection | "both")}
                    aria-label="交叉方向"
                    className="h-8 rounded-lg border border-[#E6E1D6] bg-[#FAF9F5] px-2.5 font-semibold text-[#141413] outline-none focus:border-[#C6613F] focus:bg-white"
                  >
                    <option value="up">上穿</option>
                    <option value="down">下穿</option>
                    <option value="both">上穿或下穿</option>
                  </select>

                  <select
                    value={builderSlow}
                    onChange={(e) => setBuilderSlow(e.target.value as MaLineKey)}
                    aria-label="目标均线"
                    className="h-8 rounded-lg border border-[#E6E1D6] bg-[#FAF9F5] px-2.5 font-semibold text-[#141413] outline-none focus:border-[#C6613F] focus:bg-white"
                  >
                    {ALL_MA_LINE_KEYS.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={builderFast === builderSlow}
                    onClick={addBuilderRule}
                    className="h-8 rounded-lg bg-[#141413] px-3 font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    + 添加筛选条件
                  </button>
                </div>

                {/* Window selector (1..5 bars: days for 1d, weeks for 1wk) + AND/OR match logic */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <label className="inline-flex items-center gap-1.5 text-[#6B665C]">
                    <span>交叉时间不超过</span>
                    <select
                      value={maxDays}
                      onChange={(e) => setMaxDays(Number(e.target.value))}
                      className="h-8 rounded-lg border border-[#E6E1D6] bg-[#FAF9F5] px-2 font-semibold text-[#141413] outline-none focus:border-[#C6613F] focus:bg-white"
                    >
                      <option value={5}>5 {windowUnitLabel}</option>
                      <option value={3}>3 {windowUnitLabel}</option>
                      <option value={2}>2 {windowUnitLabel}</option>
                      <option value={1}>1 {windowUnitLabel}</option>
                    </select>
                  </label>

                  {crossRules.length >= 2 ? (
                    <div className="inline-flex rounded-lg border border-[#E6E1D6] bg-[#FAF9F5] p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setMatchLogic("and")}
                        className={`rounded-md px-2 py-1 font-semibold transition-colors ${
                          matchLogic === "and" ? "bg-[#141413] text-white" : "text-[#6B665C]"
                        }`}
                      >
                        同时满足 (AND)
                      </button>
                      <button
                        type="button"
                        onClick={() => setMatchLogic("or")}
                        className={`rounded-md px-2 py-1 font-semibold transition-colors ${
                          matchLogic === "or" ? "bg-[#141413] text-white" : "text-[#6B665C]"
                        }`}
                      >
                        满足任一 (OR)
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Active Filter Chips Bar */}
              {hasActiveFilter ? (
                <div className="flex flex-wrap items-center gap-1.5 border-t border-[#F2EFE8] pt-2.5 text-xs">
                  <span className="text-[11px] font-medium text-[#8A8377]">当前条件：</span>
                  {clusterOnly ? (
                    <button
                      type="button"
                      onClick={() => setClusterOnly(false)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 font-semibold text-[#B45309]"
                    >
                      <span>均线密集 ≤2.5%</span>
                      <span className="opacity-70">×</span>
                    </button>
                  ) : null}
                  {crossRules.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => removeRule(r.id)}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-semibold ${
                        r.direction === "down"
                          ? "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
                          : r.direction === "up"
                            ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#15803D]"
                            : "border-[#E6E1D6] bg-[#FAF9F5] text-[#141413]"
                      }`}
                    >
                      <span>
                        {r.fast} {directionLabel(r.direction)} {r.slow} (≤{maxDays}{windowUnitLabel})
                      </span>
                      <span className="opacity-70">×</span>
                    </button>
                  ))}
                  {query.trim() ? (
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      className="inline-flex items-center gap-1 rounded-full border border-[#E6E1D6] bg-[#FAF9F5] px-2.5 py-0.5 font-semibold text-[#141413]"
                    >
                      <span>搜索: {query.trim()}</span>
                      <span className="opacity-70">×</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="ml-auto rounded-lg px-2 py-0.5 text-[11px] font-semibold text-[#C6613F] hover:bg-[#FDF4F0]"
                  >
                    清空筛选
                  </button>
                </div>
              ) : null}
            </div>
          </section>

          {/* Error Banner */}
          {error ? (
            <div className="mt-4 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">
              {error}
            </div>
          ) : null}

          {/* Loading Skeleton */}
          {dailyLoading && !dailyPayload && tfFilter !== "1wk" ? (
            <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-44 animate-pulse rounded-2xl border border-[#E6E1D6] bg-white p-4"
                >
                  <div className="h-5 w-24 rounded bg-[#F2EFE8]" />
                  <div className="mt-5 h-12 w-full rounded bg-[#FAF9F5]" />
                  <div className="mt-4 h-4 w-32 rounded bg-[#F2EFE8]" />
                </div>
              ))}
            </div>
          ) : hasActiveFilter ? (
            /* Unified Filtered Results Board (Daily + Weekly) */
            <div className="mt-5">
              <CollapsibleBoard
                title="筛选结果"
                subtitle={`仅限数据库标的 · 交叉回看窗口 ≤ ${windowDescLabel}`}
                count={countFor(filteredDaily.length, filteredWeekly.length)}
                dailyCount={filteredDaily.length}
                weeklyCount={filteredWeekly.length}
                weeklyLoading={weeklyLoading && !weeklyPayload}
                tfFilter={tfFilter}
                accentColor="#C6613F"
                emptyText="当前数据库标的中暂无同时满足上述条件的股票，可放宽交叉周期或调整条件重试。"
                rightSlot={
                  <div className="inline-flex rounded-lg border border-[#E6E1D6] bg-[#FAF9F5] p-0.5 text-[11px]">
                    {(
                      [
                        { key: "tight", label: "离散度小" },
                        { key: "recent", label: "交叉最新" },
                        { key: "ticker", label: "代码" },
                      ] as const
                    ).map(({ key, label }) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSortMode(key)}
                        className={`rounded-md px-2 py-0.5 font-semibold transition-colors ${
                          sortMode === key ? "bg-[#141413] text-white" : "text-[#6B665C] hover:text-[#141413]"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                }
              >
                <FrameSplitBoardBody
                  tfFilter={tfFilter}
                  dailyEntries={filteredDaily}
                  weeklyEntries={filteredWeekly}
                  weeklyLoading={weeklyLoading && !weeklyPayload}
                  dailyEmptyText="日 K 中暂无符合上述条件的股票。"
                  weeklyEmptyText="周 K 中暂无符合上述条件的股票。"
                  renderItem={({ item, hits }) => (
                    <ScannerCard
                      key={`${item.timeframe}:${item.ticker}`}
                      item={item}
                      mode={crossRules.length > 0 ? "cross" : clusterOnly ? "cluster" : hits.length > 0 ? "cross" : "cluster"}
                      highlightedCrosses={hits}
                      maxDays={maxDays}
                    />
                  )}
                />
              </CollapsibleBoard>
            </div>
          ) : (
            /* Default 5-Board Opportunity-style Layout (Each board includes 日K + 周K, sorted by smallest spread first) */
            <div className="mt-5 space-y-5">
              {/* Board 1: MA Clustering (<= 2.5%) */}
              <CollapsibleBoard
                title="均线密集"
                subtitle="日 K / 周 K 的 MA20 / MA60 / MA120 三条均线离散度 ≤ 2.5%，按离散度从小到大排序"
                count={countFor(dailyBoards.clustered.length, weeklyBoards.clustered.length)}
                dailyCount={dailyBoards.clustered.length}
                weeklyCount={weeklyBoards.clustered.length}
                weeklyLoading={weeklyLoading && !weeklyPayload}
                tfFilter={tfFilter}
                accentColor="#D97706"
                emptyText="当前数据库标的中暂无三均线离散度 ≤ 2.5% 的股票。"
              >
                <FrameSplitBoardBody
                  tfFilter={tfFilter}
                  dailyEntries={dailyBoards.clustered}
                  weeklyEntries={weeklyBoards.clustered}
                  weeklyLoading={weeklyLoading && !weeklyPayload}
                  dailyEmptyText="当前日 K 暂无三均线离散度 ≤ 2.5% 的股票。"
                  weeklyEmptyText="当前周 K 暂无三均线离散度 ≤ 2.5% 的股票。"
                  weeklyExtraTag="周线均线密集 · 潜在翻倍大行情前兆"
                  renderItem={(item) => (
                    <ScannerCard
                      key={`${item.timeframe}:${item.ticker}`}
                      item={item}
                      mode="cluster"
                      highlightedCrosses={canonicalCrossesOf(item.recentCrosses, maxDays)}
                      maxDays={maxDays}
                    />
                  )}
                />
              </CollapsibleBoard>

              {/* Board 2: EMA20 crossed up EMA60 */}
              <CollapsibleBoard
                title="EMA20 上穿 EMA60"
                subtitle={`近 ${windowDescLabel}内出现 EMA20 向上穿越 EMA60 · 按离散度从小到大排序`}
                count={countFor(dailyBoards.ema20Up60.length, weeklyBoards.ema20Up60.length)}
                dailyCount={dailyBoards.ema20Up60.length}
                weeklyCount={weeklyBoards.ema20Up60.length}
                weeklyLoading={weeklyLoading && !weeklyPayload}
                tfFilter={tfFilter}
                accentColor="#29AB87"
                emptyText={`近 ${windowDescLabel}内暂无 EMA20 刚上穿 EMA60 的股票。`}
              >
                <FrameSplitBoardBody
                  tfFilter={tfFilter}
                  dailyEntries={dailyBoards.ema20Up60}
                  weeklyEntries={weeklyBoards.ema20Up60}
                  weeklyLoading={weeklyLoading && !weeklyPayload}
                  dailyEmptyText={`近 ${maxDays} 个交易日内，日 K 暂无 EMA20 上穿 EMA60 的股票。`}
                  weeklyEmptyText={`近 ${maxDays} 周内，周 K 暂无 EMA20 上穿 EMA60 的股票。`}
                  renderItem={({ item, hit }) => (
                    <ScannerCard
                      key={`${item.timeframe}:${item.ticker}`}
                      item={item}
                      mode="cross"
                      highlightedCrosses={[hit]}
                      maxDays={maxDays}
                    />
                  )}
                />
              </CollapsibleBoard>

              {/* Board 3: MA20 crossed up MA60 */}
              <CollapsibleBoard
                title="MA20 上穿 MA60"
                subtitle={`近 ${windowDescLabel}内出现 MA20 向上穿越 MA60 · 按离散度从小到大排序`}
                count={countFor(dailyBoards.ma20Up60.length, weeklyBoards.ma20Up60.length)}
                dailyCount={dailyBoards.ma20Up60.length}
                weeklyCount={weeklyBoards.ma20Up60.length}
                weeklyLoading={weeklyLoading && !weeklyPayload}
                tfFilter={tfFilter}
                accentColor="#047857"
                emptyText={`近 ${windowDescLabel}内暂无 MA20 刚上穿 MA60 的股票。`}
              >
                <FrameSplitBoardBody
                  tfFilter={tfFilter}
                  dailyEntries={dailyBoards.ma20Up60}
                  weeklyEntries={weeklyBoards.ma20Up60}
                  weeklyLoading={weeklyLoading && !weeklyPayload}
                  dailyEmptyText={`近 ${maxDays} 个交易日内，日 K 暂无 MA20 上穿 MA60 的股票。`}
                  weeklyEmptyText={`近 ${maxDays} 周内，周 K 暂无 MA20 上穿 MA60 的股票。`}
                  renderItem={({ item, hit }) => (
                    <ScannerCard
                      key={`${item.timeframe}:${item.ticker}`}
                      item={item}
                      mode="cross"
                      highlightedCrosses={[hit]}
                      maxDays={maxDays}
                    />
                  )}
                />
              </CollapsibleBoard>

              {/* Board 4: Other Golden Crosses (up) */}
              <CollapsibleBoard
                title="其他均线金叉"
                subtitle={`近 ${windowDescLabel}内的 EMA60/MA60 上穿 120、EMA20/MA20 上穿 120 · 按离散度从小到大排序`}
                count={countFor(dailyBoards.otherGolden.length, weeklyBoards.otherGolden.length)}
                dailyCount={dailyBoards.otherGolden.length}
                weeklyCount={weeklyBoards.otherGolden.length}
                weeklyLoading={weeklyLoading && !weeklyPayload}
                tfFilter={tfFilter}
                accentColor="#0F766E"
                emptyText={`近 ${windowDescLabel}内暂无其他主要均线金叉。`}
              >
                <FrameSplitBoardBody
                  tfFilter={tfFilter}
                  dailyEntries={dailyBoards.otherGolden}
                  weeklyEntries={weeklyBoards.otherGolden}
                  weeklyLoading={weeklyLoading && !weeklyPayload}
                  dailyEmptyText={`近 ${maxDays} 个交易日内，日 K 暂无其他主要均线金叉。`}
                  weeklyEmptyText={`近 ${maxDays} 周内，周 K 暂无其他主要均线金叉。`}
                  renderItem={({ item, hits }) => (
                    <ScannerCard
                      key={`${item.timeframe}:${item.ticker}`}
                      item={item}
                      mode="cross"
                      highlightedCrosses={hits}
                      maxDays={maxDays}
                    />
                  )}
                />
              </CollapsibleBoard>

              {/* Board 5: Other Death Crosses (down) */}
              <CollapsibleBoard
                title="其他均线死叉"
                subtitle={`近 ${windowDescLabel}内的 EMA20/MA20 下穿 60、EMA60/MA60 下穿 120、EMA20/MA20 下穿 120 · 按离散度从小到大排序`}
                count={countFor(dailyBoards.otherDeath.length, weeklyBoards.otherDeath.length)}
                dailyCount={dailyBoards.otherDeath.length}
                weeklyCount={weeklyBoards.otherDeath.length}
                weeklyLoading={weeklyLoading && !weeklyPayload}
                tfFilter={tfFilter}
                accentColor="#DC2626"
                emptyText={`近 ${windowDescLabel}内暂无其他主要均线死叉。`}
              >
                <FrameSplitBoardBody
                  tfFilter={tfFilter}
                  dailyEntries={dailyBoards.otherDeath}
                  weeklyEntries={weeklyBoards.otherDeath}
                  weeklyLoading={weeklyLoading && !weeklyPayload}
                  dailyEmptyText={`近 ${maxDays} 个交易日内，日 K 暂无其他主要均线死叉。`}
                  weeklyEmptyText={`近 ${maxDays} 周内，周 K 暂无其他主要均线死叉。`}
                  renderItem={({ item, hits }) => (
                    <ScannerCard
                      key={`${item.timeframe}:${item.ticker}`}
                      item={item}
                      mode="cross"
                      highlightedCrosses={hits}
                      maxDays={maxDays}
                    />
                  )}
                />
              </CollapsibleBoard>
            </div>
          )}
        </div>
      </main>
    </RequireAccess>
  );
}
