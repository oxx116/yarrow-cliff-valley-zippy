import { useCallback, useEffect, useMemo, useRef, useState, type SyntheticEvent } from "react";
import {
  CandlestickSeries,
  ColorType,
  createChart,
  createSeriesMarkers,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  PriceScaleMode,
  TickMarkType,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type LogicalRange,
  type SeriesMarker,
  type Time,
} from "lightweight-charts";
import {
  analyzeDualMa,
  computeDeductionAt,
  computeProjection,
  DUAL_MA_COLORS,
  explainTocAt,
  type DualMaAnalysis,
  type DualMaBar,
  type DualMaTimeframe,
  type ProjectionScenario,
  type TocExplanation,
} from "@/lib/dual-ma-core";
import { DeductionPrimitive, type DeductionRayVisibility, type ZoneBand } from "@/lib/deduction-primitive";
import {
  clampReplayRange,
  closeReplayPosition,
  computeReplayStats,
  EMPTY_OPEN_POSITIONS,
  pickRandomWaveReplayRange,
  type ReplayClosedTrade,
  type ReplayOpenPositions,
  type ReplayPhase,
  type ReplayTradeSide,
} from "@/lib/replay-core";
import { ReplayOverlayPrimitive, type ReplayOverlayOpenLeg } from "@/lib/replay-primitive";
import {
  DualMaReplayBar,
  DualMaReplaySummaryModal,
  type ReplaySpeed,
} from "@/components/dual-ma-replay-bar";
import { DualMaReplayHistoryModal } from "@/components/dual-ma-replay-history-modal";
import {
  buildReplaySessionReview,
  captureIndicatorSnapshot,
  type ReplayActionEvent,
  type StoredReplaySession,
} from "@/lib/replay-review";
import {
  deleteReplaySession,
  listReplaySessions,
  loadLocalReplaySessions,
  mergeReplaySessions,
  saveLocalReplaySessions,
  saveReplaySession,
  upsertReplaySessionInList,
} from "@/lib/replay-history";
import {
  ChartDrawingsPrimitive,
  type ChartDrawing,
  type ChartDrawingShape,
  type ChartDrawingStrokeStyle,
  type ChartDrawingTool,
  type DrawingAnchor,
} from "@/lib/chart-drawings-primitive";
import { DEFAULT_VRVP_OPTIONS, type VrvpPlacement, type VrvpProfile } from "@/lib/vrvp-core";
import { VrvpPrimitive } from "@/lib/vrvp-primitive";
import { loadDualMaDrawings, saveDualMaDrawings } from "@/lib/dual-ma-data";

export const TIMEFRAME_LABELS: Record<DualMaTimeframe, string> = {
  "15m": "15 分钟",
  "60m": "60 分钟",
  "1d": "日 K",
  "1wk": "周 K",
};

const ET_TICK_DAY_FMT = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  month: "2-digit",
  day: "2-digit",
});

const ET_TICK_HM_FMT = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const ET_CROSSHAIR_FMT = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const WEEKDAY_ZH = ["日", "一", "二", "三", "四", "五", "六"] as const;

const ET_WEEKDAY_FMT = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  weekday: "short",
});

const SHORT_WD_MAP: Record<string, string> = {
  Sun: "日",
  Mon: "一",
  Tue: "二",
  Wed: "三",
  Thu: "四",
  Fri: "五",
  Sat: "六",
};

function weekdayCharForTime(time: Time, isIntraday: boolean): string {
  if (typeof time === "string") {
    const m = time.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) {
      const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
      return WEEKDAY_ZH[d.getUTCDay()] ?? "";
    }
    return "";
  }
  if (typeof time === "number") {
    const d = new Date(time * 1000);
    if (!isIntraday) {
      return WEEKDAY_ZH[d.getUTCDay()] ?? "";
    }
    return SHORT_WD_MAP[ET_WEEKDAY_FMT.format(d)] ?? "";
  }
  const d = new Date(Date.UTC(time.year, time.month - 1, time.day));
  return WEEKDAY_ZH[d.getUTCDay()] ?? "";
}

function formatEtTime(time: Time, isIntraday: boolean): string {
  const wd = weekdayCharForTime(time, isIntraday);
  const wdTag = wd ? ` 周${wd}` : "";
  if (typeof time === "string") return `${time}${wdTag}`;
  if (typeof time === "number") {
    const d = new Date(time * 1000);
    if (!isIntraday) {
      return `${d.toISOString().slice(0, 10)}${wdTag}`;
    }
    const parts = ET_CROSSHAIR_FMT.formatToParts(d);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    return `${get("year")}-${get("month")}-${get("day")}${wdTag} ${get("hour")}:${get("minute")} ET`;
  }
  return `${time.year}-${String(time.month).padStart(2, "0")}-${String(time.day).padStart(2, "0")}${wdTag}`;
}

function parseYearMonthDay(time: Time, isIntraday: boolean): { year: number; month: number; day: number } {
  if (typeof time === "string") {
    const m = time.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
    const d = new Date(time);
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
  }
  if (typeof time === "number") {
    const d = new Date(time * 1000);
    if (!isIntraday) {
      return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
    }
    const parts = ET_CROSSHAIR_FMT.formatToParts(d);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
    return { year: get("year"), month: get("month"), day: get("day") };
  }
  return { year: time.year, month: time.month, day: time.day };
}

function formatEtTick(time: Time, tickMarkType: TickMarkType, isIntraday: boolean): string {
  const { year, month, day } = parseYearMonthDay(time, isIntraday);
  if (!isIntraday) {
    if (tickMarkType === TickMarkType.Year) return `${year}`;
    if (tickMarkType === TickMarkType.Month) return `${month}月`;
    return "";
  }
  if (tickMarkType === TickMarkType.Year) return `${year}`;
  if (tickMarkType === TickMarkType.Month) return `${month}月`;
  if (tickMarkType === TickMarkType.DayOfMonth) return `${month}月${day}日`;
  if (typeof time === "number") {
    return ET_TICK_HM_FMT.format(new Date(time * 1000));
  }
  return `${month}月`;
}

function toneClass(tone: "good" | "bad" | "warn" | "info"): string {
  if (tone === "good") return "border-[#A7F3D0] bg-[#ECFDF5] text-[#15803D]";
  if (tone === "bad") return "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]";
  if (tone === "warn") return "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]";
  return "border-[#E6E1D6] bg-[#FAF9F5] text-[#6B665C]";
}

function fmtLegendPrice(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return v >= 1000 ? v.toFixed(1) : v.toFixed(2);
}

function fmtHoverMaPrice(v: number): string {
  if (v >= 1000) return `$${v.toFixed(1)}`;
  if (v >= 1) return `$${v.toFixed(2)}`;
  return `$${v.toFixed(4)}`;
}

type MaLineKey = "ema20" | "ema60" | "ema120" | "ma20" | "ma60" | "ma120";

interface MaLineMeta {
  key: MaLineKey;
  label: string;
  group: "ema" | "ma";
  strokeColor: string;
  textColor: string;
}

const MA_LINE_METAS: readonly MaLineMeta[] = [
  { key: "ema20", label: "EMA20", group: "ema", strokeColor: DUAL_MA_COLORS.ema20, textColor: "#333333" },
  { key: "ema60", label: "EMA60", group: "ema", strokeColor: DUAL_MA_COLORS.ema60, textColor: "#DC2626" },
  { key: "ema120", label: "EMA120", group: "ema", strokeColor: DUAL_MA_COLORS.ema120, textColor: "#0284C7" },
  { key: "ma20", label: "MA20", group: "ma", strokeColor: DUAL_MA_COLORS.ma20, textColor: "#78716C" },
  { key: "ma60", label: "MA60", group: "ma", strokeColor: DUAL_MA_COLORS.ma60, textColor: "#D9467A" },
  { key: "ma120", label: "MA120", group: "ma", strokeColor: DUAL_MA_COLORS.ma120, textColor: "#3B93B8" },
] as const;

interface HoveredMaItem {
  key: MaLineKey;
  label: string;
  price: number;
  strokeColor: string;
  textColor: string;
  distance: number;
}

interface HoveredMaTooltipState {
  x: number;
  y: number;
  chartWidth: number;
  chartHeight: number;
  items: HoveredMaItem[];
}

function fmtLegendVol(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v) || v <= 0) return "—";
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2)}B`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return String(Math.round(v));
}

export function TocScoreBadge({
  explanation,
  prefix = "TOC",
  align = "left",
}: {
  explanation: TocExplanation | null;
  prefix?: "TOC" | "full";
  align?: "left" | "right";
}) {
  if (!explanation) return null;
  const { state, bullScore, bearScore, factors } = explanation;
  const pillColor =
    state === "bull"
      ? "bg-[#29AB87]/12 text-[#177E61]"
      : state === "bear"
        ? "bg-[#453636]/12 text-[#453636]"
        : "bg-[#B2B5BE]/20 text-[#6B665C]";
  const dotColor =
    state === "bull"
      ? DUAL_MA_COLORS.tocBull
      : state === "bear"
        ? DUAL_MA_COLORS.tocBear
        : DUAL_MA_COLORS.tocNeutral;
  const stateLabel =
    prefix === "TOC"
      ? state === "bull"
        ? "TOC 多"
        : state === "bear"
          ? "TOC 空"
          : "TOC 中"
      : state === "bull"
        ? "多头"
        : state === "bear"
          ? "空头"
          : "中性";

  return (
    <span className="group/toc relative inline-flex shrink-0">
      <span
        className={`inline-flex cursor-help items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${pillColor}`}
      >
        <span className="inline-block size-1.5 rounded-full" style={{ backgroundColor: dotColor }} />
        <span>{stateLabel}</span>
        <span className="opacity-80">
          {bullScore}:{bearScore}
        </span>
      </span>

      {/* Instant hover explanation card */}
      <span
        role="tooltip"
        className={`pointer-events-none invisible absolute top-full z-40 mt-1.5 w-64 rounded-xl border border-[#E6E1D6] bg-white p-3 text-left text-[11px] font-normal text-[#141413] opacity-0 shadow-[0_12px_32px_rgba(20,20,19,0.12)] transition-opacity duration-150 group-hover/toc:visible group-hover/toc:opacity-100 ${
          align === "right" ? "right-0" : "left-0"
        }`}
      >
        <span className="flex items-center justify-between gap-2 border-b border-[#F2EFE8] pb-1.5">
          <span className="font-bold text-[#141413]">TOC 趋势评分（多 : 空）</span>
          <span className="font-bold tabular-nums text-[#6B665C]">
            多 {bullScore} : 空 {bearScore} / 7分
          </span>
        </span>
        <span className="mt-1.5 block text-[10.5px] leading-relaxed text-[#6B665C]">
          按 5 个因子加权打分（满分 7 分；未得分项为中性）。多分高染绿，空分高染褐，相等为灰。
        </span>
        <span className="mt-2 flex flex-col gap-1">
          {factors.map((f) => (
            <span key={f.label} className="flex items-center justify-between gap-2 text-[10.5px]">
              <span className="text-[#6B665C]">{f.label}</span>
              <span
                className={`shrink-0 font-semibold tabular-nums ${
                  f.side === "bull"
                    ? "text-[#177E61]"
                    : f.side === "bear"
                      ? "text-[#B91C1C]"
                      : "text-[#8A8377]"
                }`}
              >
                {f.statusText}
              </span>
            </span>
          ))}
        </span>
      </span>
    </span>
  );
}

const QUICK_DRAW_COLORS = [
  { hex: "#141413", name: "墨黑" },
  { hex: "#E11D48", name: "玫红" },
  { hex: "#15803D", name: "深绿" },
  { hex: "#2563EB", name: "钴蓝" },
  { hex: "#7E22CE", name: "紫罗兰" },
  { hex: "#EA580C", name: "橙红" },
  { hex: "#CA8A04", name: "琥珀" },
  { hex: "#0D9488", name: "青绿" },
] as const;

function clampByte(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(255, Math.round(n)));
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace("#", "").trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
    };
  }
  return { r: 20, g: 20, b: 19 };
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) => clampByte(v).toString(16).padStart(2, "0").toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function loadSavedDrawings(storageKey: string): ChartDrawing[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Array<Record<string, unknown>>;
    if (!Array.isArray(parsed)) return [];
    const out: ChartDrawing[] = [];
    for (const d of parsed) {
      if (!d || typeof d.id !== "string" || typeof d.color !== "string") continue;
      const p1 = d.p1 as DrawingAnchor | undefined;
      const p2 = d.p2 as DrawingAnchor | undefined;
      if (!p1 || !p2 || !Number.isFinite(p1.price) || !Number.isFinite(p2.price)) continue;
      let shape: ChartDrawingShape | null = null;
      let style: ChartDrawingStrokeStyle = "solid";
      if (d.shape === "line" || d.shape === "ray" || d.shape === "hline" || d.shape === "arrow") {
        shape = d.shape;
        style = d.style === "dashed" ? "dashed" : "solid";
      } else if (d.kind === "solid" || d.kind === "dashed" || d.kind === "arrow") {
        // Migrate legacy saved drawings
        shape = d.kind === "arrow" ? "arrow" : "line";
        style = d.kind === "dashed" ? "dashed" : "solid";
      }
      if (!shape) continue;
      out.push({
        id: d.id,
        shape,
        style,
        color: d.color,
        lineWidth: typeof d.lineWidth === "number" && d.lineWidth > 0 ? d.lineWidth : 2,
        p1,
        p2,
      });
    }
    return out;
  } catch {
    return [];
  }
}

function saveDrawingsToStorage(storageKey: string, drawings: ChartDrawing[]) {
  if (typeof window === "undefined") return;
  try {
    if (drawings.length === 0) {
      window.localStorage.removeItem(storageKey);
    } else {
      window.localStorage.setItem(storageKey, JSON.stringify(drawings));
    }
  } catch {
    /* ignore storage quota errors */
  }
}

function VrvpHelpButton() {
  const [pinned, setPinned] = useState(false);

  return (
    <span className="group/vrvphelp pointer-events-auto relative inline-flex shrink-0">
      <button
        type="button"
        onClick={() => setPinned((v) => !v)}
        onBlur={() => setPinned(false)}
        aria-label="筹码峰色块说明"
        title="筹码峰色块说明"
        className={`inline-flex size-[20px] items-center justify-center rounded-full border text-[10.5px] font-bold leading-none shadow-2xs backdrop-blur-xs transition-colors ${
          pinned
            ? "border-[#141413] bg-[#141413] text-white"
            : "border-[#E6E1D6] bg-white/92 text-[#6B665C] hover:border-[#C6613F]/55 hover:text-[#C6613F]"
        }`}
      >
        ?
      </button>

      <div
        role="tooltip"
        className={`absolute top-full left-0 z-40 mt-1.5 w-[272px] rounded-xl border border-[#E6E1D6] bg-white p-3 text-left text-[11px] font-normal text-[#141413] shadow-[0_12px_32px_rgba(20,20,19,0.14)] transition-opacity duration-150 ${
          pinned
            ? "pointer-events-auto visible opacity-100"
            : "pointer-events-none invisible opacity-0 group-hover/vrvphelp:visible group-hover/vrvphelp:opacity-100"
        }`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-[#F2EFE8] pb-1.5">
          <span className="font-semibold text-[#141413]">筹码峰（VRVP）色块说明</span>
          <span className="text-[10px] text-[#8A8377]">70% 价值区</span>
        </div>

        <div className="mt-2 space-y-1.5 text-[10.5px] leading-snug">
          <div className="flex items-start gap-2">
            <span
              className="mt-0.5 inline-block h-2.5 w-3.5 shrink-0 rounded-[2px] border border-[#26A69A]/30"
              style={{ backgroundColor: "rgba(38, 166, 154, 0.30)" }}
            />
            <div>
              <span className="font-semibold text-[#141413]">浅青绿 · 70% 核心价值区</span>
              <p className="text-[#6B665C]">当前可视区间内成交最集中的 70% 核心筹码区</p>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <span
              className="mt-0.5 inline-block h-2.5 w-3.5 shrink-0 rounded-[2px] border border-[#878B94]/30"
              style={{ backgroundColor: "rgba(135, 139, 148, 0.25)" }}
            />
            <div>
              <span className="font-semibold text-[#141413]">浅灰 · 价值区外筹码</span>
              <p className="text-[#6B665C]">70% 核心价值区之外的次要筹码分布区</p>
            </div>
          </div>

          <div className="flex items-start gap-2 border-t border-[#F2EFE8] pt-1.5">
            <span className="mt-1.5 inline-block w-3.5 shrink-0 border-t-[1.5px] border-dotted border-[#2962FF]" />
            <div>
              <span className="font-semibold text-[#2563EB]">蓝点线 · VAH / VAL</span>
              <p className="text-[#6B665C]">70% 价值区上/下沿（可在「指标 → 筹码峰」点 VA线 开关）</p>
            </div>
          </div>
        </div>

        <p className="mt-2 border-t border-[#F2EFE8] pt-1.5 text-[10px] leading-relaxed text-[#8A8377]">
          柱体越长代表该价位筹码越密集；缩放或拖动图表时自动按可视范围重算。
        </p>
      </div>
    </span>
  );
}

function EyeIcon({ visible }: { visible: boolean }) {
  if (visible) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-3.5 shrink-0">
        <path
          d="M2.25 12s3.75-6.75 9.75-6.75S21.75 12 21.75 12s-3.75 6.75-9.75 6.75S2.25 12 2.25 12Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="12" r="2.75" fill="none" stroke="currentColor" strokeWidth="1.8" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-3.5 shrink-0">
      <path
        d="M3 3l18 18M10.58 10.58a2.75 2.75 0 0 0 3.84 3.84M9.88 5.47A9.85 9.85 0 0 1 12 5.25c6 0 9.75 6.75 9.75 6.75a18.2 18.2 0 0 1-3.16 4.12M6.23 6.23A18.1 18.1 0 0 0 2.25 12s3.75 6.75 9.75 6.75a9.7 9.7 0 0 0 3.92-.82"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Convert a bar into a sync target epoch ms so hovering a higher timeframe (e.g. 1d or 1wk)
 * maps cleanly to the corresponding end-of-day / end-of-week bar on lower timeframes.
 */
function barToSyncMs(bar: DualMaBar, timeframe: DualMaTimeframe): number {
  if (timeframe === "1d") return bar.t + 16 * 60 * 60 * 1000;
  if (timeframe === "1wk") return bar.t + 5 * 24 * 60 * 60 * 1000;
  return bar.t;
}

/**
 * Resolve the bar index in `bars` that corresponds to a synced timestamp from any chart.
 * Returns the latest bar with `bar.t <= targetMs` (binary search), or `null` if `targetMs`
 * predates this timeframe's entire available history.
 */
function findBarIndexForSyncMs(bars: DualMaBar[], targetMs: number): number | null {
  if (bars.length === 0) return null;
  if (targetMs < bars[0].t) return null;
  let lo = 0;
  let hi = bars.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (bars[mid].t <= targetMs) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}


function fmtPx(n: number | null): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return n >= 1000 ? n.toFixed(1) : n.toFixed(2);
}

function ProjectionPanel({
  analysis,
  showFlat,
  showMildUp,
  showMildDown,
  onToggleFlat,
  onToggleMildUp,
  onToggleMildDown,
}: {
  analysis: DualMaAnalysis;
  showFlat: boolean;
  showMildUp: boolean;
  showMildDown: boolean;
  onToggleFlat: () => void;
  onToggleMildUp: () => void;
  onToggleMildDown: () => void;
}) {
  const result = computeProjection(
    analysis.bars,
    analysis.ma20,
    analysis.ma60,
    analysis.ma120,
    analysis.timeframe,
  );
  if (!result) return null;
  const tone =
    result.probable === "up"
      ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#15803D]"
      : result.probable === "down"
        ? "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
        : "border-[#E6E1D6] bg-[#FAF9F5] text-[#6B665C]";
  return (
    <div className="border-b border-[#EFECE4] bg-[#FAF9F5] px-4 py-2 text-[11px] text-[#141413]">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full border border-[#E6E1D6] bg-white px-2 py-0.5 font-semibold text-[#141413]">{result.volLabel}</span>
        <span className={`rounded-full border px-2 py-0.5 font-semibold ${tone}`}>{result.probableLabel}</span>
        {(
          [
            { on: showFlat, label: "横盘", toggle: onToggleFlat, color: "#8A8377" },
            { on: showMildUp, label: "温和上", toggle: onToggleMildUp, color: "#2D6A4F" },
            { on: showMildDown, label: "温和下", toggle: onToggleMildDown, color: "#B83B2E" },
          ] as const
        ).map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={item.toggle}
            className={`rounded-full border px-2 py-0.5 font-semibold ${
              item.on ? "border-current" : "border-[#E6E1D6] text-[#8A8377] line-through"
            }`}
            style={item.on ? { color: item.color, borderColor: item.color } : undefined}
          >
            {item.label}
          </button>
        ))}
      </div>
      {result.crosses.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-2">
          {result.crosses.map((c) => (
            <span
              key={`${c.pair}-${c.direction}`}
              className={`rounded-full border px-2 py-0.5 font-semibold ${
                c.label.includes("逆势")
                  ? "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]"
                  : c.direction === "up"
                    ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#15803D]"
                    : "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
              }`}
            >
              {c.label}
            </span>
          ))}
        </div>
      )}
      {result.turns.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-2">
          {result.turns.map((t) => (
            <span
              key={t.period}
              className="rounded-full border border-[#E6E1D6] bg-white px-2 py-0.5 text-[#6B665C]"
            >
              {t.label}
            </span>
          ))}
        </div>
      )}
      <p className="mt-1 text-[#6B665C]">{result.notes[0]} {result.notes[1]}</p>
    </div>
  );
}

export type DualMaChartProps = {
  ticker: string;
  analysis: DualMaAnalysis;
  ltfBars?: DualMaBar[];
  tocEnabled: boolean;
  showEma: boolean;
  showMa: boolean;
  showTwoBHighlight: boolean;
  zones: ZoneBand[];
  showZones: boolean;
  showVolume: boolean;
  showVrvp: boolean;
  vrvpPlacement: VrvpPlacement;
  vrvpShowVaLines: boolean;
  rayVisibility: DeductionRayVisibility;
  showDiff120: boolean;
  showMacd: boolean;
  subChartOrder: "diff-first" | "macd-first";
  isFocused: boolean;
  onToggleFocus: () => void;
  onToggleToc: () => void;
  onToggleEma: () => void;
  onToggleMa: () => void;
  onToggleRay: (key: keyof DeductionRayVisibility) => void;
  onToggleAllRays: () => void;
  onToggleZones: () => void;
  onToggleTwoBHighlight: () => void;
  onToggleVolume: () => void;
  onToggleVrvp: () => void;
  onToggleVrvpPlacement: () => void;
  onToggleVrvpVaLines: () => void;
  onToggleDiff120: () => void;
  onToggleMacd: () => void;
  onSwapSubCharts: () => void;
  syncedHoverMs: number | null;
  syncedPinnedMs: number | null;
  onSyncHoverMs: (ms: number | null) => void;
  onSyncPinMs: (ms: number | null) => void;
};

export function DualMaChart({
  ticker,
  analysis,
  ltfBars,
  tocEnabled,
  showEma,
  showMa,
  showTwoBHighlight,
  zones,
  showZones,
  showVolume,
  showVrvp,
  vrvpPlacement,
  vrvpShowVaLines,
  rayVisibility,
  showDiff120,
  showMacd,
  subChartOrder,
  isFocused,
  onToggleFocus,
  onToggleToc,
  onToggleEma,
  onToggleMa,
  onToggleRay,
  onToggleAllRays,
  onToggleZones,
  onToggleTwoBHighlight,
  onToggleVolume,
  onToggleVrvp,
  onToggleVrvpPlacement,
  onToggleVrvpVaLines,
  onToggleDiff120,
  onToggleMacd,
  onSwapSubCharts,
  syncedHoverMs,
  syncedPinnedMs,
  onSyncHoverMs,
  onSyncPinMs,
}: DualMaChartProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const diffContainerRef = useRef<HTMLDivElement | null>(null);
  const macdContainerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const diffChartRef = useRef<IChartApi | null>(null);
  const macdChartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick", Time> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram", Time> | null>(null);
  const diffSeriesRef = useRef<ISeriesApi<"Histogram", Time> | null>(null);
  const macdHistSeriesRef = useRef<ISeriesApi<"Histogram", Time> | null>(null);
  const macdLineSeriesRef = useRef<ISeriesApi<"Line", Time> | null>(null);
  const macdSignalSeriesRef = useRef<ISeriesApi<"Line", Time> | null>(null);
  const emaSeriesRefs = useRef<Array<ISeriesApi<"Line", Time>>>([]);
  const maSeriesRefs = useRef<Array<ISeriesApi<"Line", Time>>>([]);
  const maLineMapRef = useRef<Record<MaLineKey, ISeriesApi<"Line", Time>> | null>(null);
  const markersApiRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const primitiveRef = useRef<DeductionPrimitive | null>(null);
  const vrvpPrimitiveRef = useRef<VrvpPrimitive | null>(null);
  const drawingsPrimitiveRef = useRef<ChartDrawingsPrimitive | null>(null);
  const replayPrimitiveRef = useRef<ReplayOverlayPrimitive | null>(null);
  const savedRangeRef = useRef<LogicalRange | null>(null);
  const lastBuiltAnalysisRef = useRef<DualMaAnalysis | null>(null);
  const prevReplayPhaseRef = useRef<ReplayPhase>("idle");
  const prevReplayIdxRef = useRef<number>(-1);

  // TradingView-style Bar Replay state (for review & drill practice)
  const [projectionMode, setProjectionMode] = useState(false);
  const [showFlat, setShowFlat] = useState(true);
  const [showMildUp, setShowMildUp] = useState(true);
  const [showMildDown, setShowMildDown] = useState(true);
  const projSeriesRef = useRef<Partial<Record<string, ISeriesApi<"Line", Time>>>>({});
  const sniperLinesRef = useRef<Array<{ series: ISeriesApi<"Candlestick", Time>; line: IPriceLine }>>([]);
  // price lines expose remove()

  const [replayPhase, setReplayPhase] = useState<ReplayPhase>("idle");
  const [replayStartIdx, setReplayStartIdx] = useState<number>(0);
  const [replayEndIdx, setReplayEndIdx] = useState<number>(0);
  const [replayIdx, setReplayIdx] = useState<number>(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState<boolean>(false);
  const [replaySpeed, setReplaySpeed] = useState<ReplaySpeed>(1);
  const [openPositions, setOpenPositions] = useState<ReplayOpenPositions>(EMPTY_OPEN_POSITIONS);
  const [closedTrades, setClosedTrades] = useState<ReplayClosedTrade[]>([]);
  const [replayActions, setReplayActions] = useState<ReplayActionEvent[]>([]);
  const [replayMode, setReplayMode] = useState<"random" | "manual">("manual");
  const [replaySessionId, setReplaySessionId] = useState<string>("");
  const [replayCreatedAt, setReplayCreatedAt] = useState<string>("");
  const [sessionSaved, setSessionSaved] = useState<boolean>(false);
  const [summaryModalOpen, setSummaryModalOpen] = useState<boolean>(false);
  const [historyModalOpen, setHistoryModalOpen] = useState<boolean>(false);
  const [historySessions, setHistorySessions] = useState<StoredReplaySession[]>(() =>
    loadLocalReplaySessions(),
  );
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);

  const replayPhaseRef = useRef<ReplayPhase>(replayPhase);
  replayPhaseRef.current = replayPhase;
  const replayStartIdxRef = useRef<number>(replayStartIdx);
  replayStartIdxRef.current = replayStartIdx;
  const replayEndIdxRef = useRef<number>(replayEndIdx);
  replayEndIdxRef.current = replayEndIdx;
  const replayFullBarsRef = useRef<DualMaBar[]>(analysis.bars);
  replayFullBarsRef.current = analysis.bars;

  // Hydrate 90-day replay training history from Postgres + local cache
  useEffect(() => {
    let alive = true;
    const local = loadLocalReplaySessions();
    if (local.length > 0) setHistorySessions(local);
    setHistoryLoading(true);
    listReplaySessions()
      .then((remote) => {
        if (!alive) return;
        const merged = mergeReplaySessions(remote, loadLocalReplaySessions());
        setHistorySessions(merged);
        saveLocalReplaySessions(merged);
      })
      .catch(() => {
        // Offline / unauthenticated fallback keeps local 90-day cache working smoothly
      })
      .finally(() => {
        if (alive) setHistoryLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const [legendOpen, setLegendOpen] = useState<boolean>(false);
  const [vrvpProfile, setVrvpProfile] = useState<VrvpProfile | null>(null);
  const [hoveredMaTip, setHoveredMaTip] = useState<HoveredMaTooltipState | null>(null);
  const hasHoveredMaTipRef = useRef<boolean>(false);
  const highlightedMaKeyRef = useRef<MaLineKey | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Sync native browser Fullscreen API state (covers ESC / F11 / browser exit)
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(document.fullscreenElement === sectionRef.current);
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    const target = sectionRef.current;
    if (!target) return;
    try {
      if (document.fullscreenElement === target) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      } else if (!document.fullscreenElement && typeof target.requestFullscreen === "function") {
        await target.requestFullscreen();
        setIsFullscreen(true);
      } else {
        setIsFullscreen((v) => !v);
      }
    } catch {
      // Fallback to full-viewport overlay if Fullscreen API is restricted
      setIsFullscreen((v) => !v);
    }
  }, []);

  // Interactive drawing state (solid/dashed × hline/ray/line + arrow + single/continuous + RGB palette)
  const drawingsStorageKey = `mt-dual-ma-drawings:${ticker}:${analysis.timeframe}`;
  const [drawings, setDrawings] = useState<ChartDrawing[]>(() => loadSavedDrawings(drawingsStorageKey));
  const [draftDrawing, setDraftDrawing] = useState<ChartDrawing | null>(null);
  const [activeTool, setActiveTool] = useState<ChartDrawingTool>("none");
  const [strokeStyle, setStrokeStyle] = useState<ChartDrawingStrokeStyle>("solid");
  const [continuousDraw, setContinuousDraw] = useState<boolean>(false);
  const [drawColor, setDrawColor] = useState<string>("#E11D48");
  const [colorPickerOpen, setColorPickerOpen] = useState<boolean>(false);
  const [selectedDrawingId, setSelectedDrawingId] = useState<string | null>(null);

  const activeToolRef = useRef<ChartDrawingTool>(activeTool);
  activeToolRef.current = activeTool;
  const strokeStyleRef = useRef<ChartDrawingStrokeStyle>(strokeStyle);
  strokeStyleRef.current = strokeStyle;
  const continuousDrawRef = useRef<boolean>(continuousDraw);
  continuousDrawRef.current = continuousDraw;
  const drawColorRef = useRef<string>(drawColor);
  drawColorRef.current = drawColor;
  const drawingsRef = useRef<ChartDrawing[]>(drawings);
  drawingsRef.current = drawings;
  const selectedDrawingIdRef = useRef<string | null>(selectedDrawingId);
  selectedDrawingIdRef.current = selectedDrawingId;
  const draftStartRef = useRef<DrawingAnchor | null>(null);
  const dbDrawingsHydratedRef = useRef<boolean>(false);
  const dbSaveTimerRef = useRef<number | null>(null);

  // Hydrate drawings: instant localStorage cache + authoritative per-user Postgres sync
  useEffect(() => {
    let alive = true;
    dbDrawingsHydratedRef.current = false;
    const local = loadSavedDrawings(drawingsStorageKey);
    setDrawings(local);
    setDraftDrawing(null);
    draftStartRef.current = null;
    setSelectedDrawingId(null);

    loadDualMaDrawings({ data: { ticker, timeframe: analysis.timeframe } })
      .then((remote) => {
        if (!alive) return;
        if (remote.length > 0) {
          setDrawings(remote);
          saveDrawingsToStorage(drawingsStorageKey, remote);
        } else if (local.length > 0) {
          // One-time migration of pre-existing local drawings to user's DB record
          void saveDualMaDrawings({
            data: { ticker, timeframe: analysis.timeframe, drawings: local },
          }).catch(() => undefined);
        }
        dbDrawingsHydratedRef.current = true;
      })
      .catch(() => {
        if (alive) dbDrawingsHydratedRef.current = true;
      });

    return () => {
      alive = false;
    };
  }, [analysis.timeframe, drawingsStorageKey, ticker]);

  // Persist every change immediately to localStorage + debounced to Postgres DB
  useEffect(() => {
    saveDrawingsToStorage(drawingsStorageKey, drawings);
    if (!dbDrawingsHydratedRef.current) return;
    if (dbSaveTimerRef.current != null) window.clearTimeout(dbSaveTimerRef.current);
    dbSaveTimerRef.current = window.setTimeout(() => {
      void saveDualMaDrawings({
        data: { ticker, timeframe: analysis.timeframe, drawings },
      }).catch(() => undefined);
    }, 350);
    return () => {
      if (dbSaveTimerRef.current != null) window.clearTimeout(dbSaveTimerRef.current);
    };
  }, [analysis.timeframe, drawings, drawingsStorageKey, ticker]);

  const handleSelectDrawColor = useCallback((nextHex: string) => {
    setDrawColor(nextHex);
    setDraftDrawing((prev) => (prev ? { ...prev, color: nextHex } : null));
    if (selectedDrawingId) {
      setDrawings((prev) =>
        prev.map((d) => (d.id === selectedDrawingId ? { ...d, color: nextHex } : d)),
      );
    }
  }, [selectedDrawingId]);

  const handleSelectStrokeStyle = useCallback((nextStyle: ChartDrawingStrokeStyle) => {
    setStrokeStyle(nextStyle);
    setDraftDrawing((prev) => (prev ? { ...prev, style: nextStyle } : null));
    if (selectedDrawingId) {
      setDrawings((prev) =>
        prev.map((d) =>
          d.id === selectedDrawingId && d.shape !== "arrow" ? { ...d, style: nextStyle } : d,
        ),
      );
    }
  }, [selectedDrawingId]);

  const handleSelectTool = useCallback((tool: ChartDrawingShape) => {
    setDraftDrawing(null);
    draftStartRef.current = null;
    setSelectedDrawingId(null);
    setActiveTool((prev) => (prev === tool ? "none" : tool));
  }, []);

  // Keyboard shortcuts for drawings: ESC cancels draft / exits tool, Delete/Backspace deletes selected drawing
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }
      if (event.key === "Escape") {
        if (draftStartRef.current) {
          draftStartRef.current = null;
          setDraftDrawing(null);
          return;
        }
        if (activeToolRef.current !== "none") {
          setActiveTool("none");
          return;
        }
        if (colorPickerOpen) {
          setColorPickerOpen(false);
          return;
        }
        if (selectedDrawingId) {
          setSelectedDrawingId(null);
          return;
        }
        if (isFullscreen && !document.fullscreenElement) {
          setIsFullscreen(false);
        }
      } else if ((event.key === "Delete" || event.key === "Backspace") && selectedDrawingId) {
        event.preventDefault();
        setDrawings((prev) => prev.filter((d) => d.id !== selectedDrawingId));
        setSelectedDrawingId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [colorPickerOpen, isFullscreen, selectedDrawingId]);

  const isIntraday = analysis.timeframe === "15m" || analysis.timeframe === "60m";
  // DIFF(120) sub-chart only displays on Daily (1d) and Weekly (1wk)
  const effectiveShowDiff120 = showDiff120 && !isIntraday;

  const syncedPinnedMsRef = useRef<number | null>(syncedPinnedMs);
  syncedPinnedMsRef.current = syncedPinnedMs;

  const lastCrosshairIdxRef = useRef<number | null>(null);
  const rayVisibilityRef = useRef(rayVisibility);
  rayVisibilityRef.current = rayVisibility;

  const showEmaRef = useRef(showEma);
  showEmaRef.current = showEma;
  const showMaRef = useRef(showMa);
  showMaRef.current = showMa;
  const showTwoBHighlightRef = useRef(showTwoBHighlight);
  showTwoBHighlightRef.current = showTwoBHighlight;
  const zonesRef = useRef(zones);
  zonesRef.current = zones;
  const showZonesRef = useRef(showZones);
  showZonesRef.current = showZones;
  const showVolumeRef = useRef(showVolume);
  showVolumeRef.current = showVolume;
  const ltfBarsRef = useRef(ltfBars);
  ltfBarsRef.current = ltfBars;
  const showVrvpRef = useRef(showVrvp);
  showVrvpRef.current = showVrvp;
  const vrvpPlacementRef = useRef(vrvpPlacement);
  vrvpPlacementRef.current = vrvpPlacement;
  const vrvpShowVaLinesRef = useRef(vrvpShowVaLines);
  vrvpShowVaLinesRef.current = vrvpShowVaLines;

  const onSyncHoverMsRef = useRef(onSyncHoverMs);
  onSyncHoverMsRef.current = onSyncHoverMs;
  const onSyncPinMsRef = useRef(onSyncPinMs);
  onSyncPinMsRef.current = onSyncPinMs;

  // Reset saved zoom range & replay session when ticker or timeframe changes
  useEffect(() => {
    lastCrosshairIdxRef.current = null;
    savedRangeRef.current = null;
    setReplayPhase("idle");
    setIsAutoPlaying(false);
    setOpenPositions(EMPTY_OPEN_POSITIONS);
    setClosedTrades([]);
    setReplayActions([]);
    setSessionSaved(false);
    setSummaryModalOpen(false);
    prevReplayPhaseRef.current = "idle";
    prevReplayIdxRef.current = -1;
  }, [ticker, analysis.timeframe]);

  // Zero-spoiler replay analysis: during active replay, compute ALL indicators strictly on bars[0..replayIdx]
  const displayAnalysis = useMemo<DualMaAnalysis>(() => {
    if (replayPhase !== "playing" || analysis.bars.length === 0) return analysis;
    const endSlice = Math.max(1, Math.min(analysis.bars.length, replayIdx + 1));
    return analyzeDualMa(analysis.bars.slice(0, endSlice), analysis.timeframe);
  }, [analysis, replayIdx, replayPhase]);

  const displayLtfBars = useMemo<DualMaBar[] | undefined>(() => {
    if (!ltfBars) return undefined;
    if (replayPhase !== "playing" || displayAnalysis.bars.length === 0) return ltfBars;
    const cutoffMs = displayAnalysis.bars[displayAnalysis.bars.length - 1].t;
    return ltfBars.filter((b) => b.t <= cutoffMs);
  }, [displayAnalysis.bars, ltfBars, replayPhase]);

  const displayLtfBarsRef = useRef(displayLtfBars);
  displayLtfBarsRef.current = displayLtfBars;

  const replayStats = useMemo(
    () =>
      computeReplayStats(
        analysis.bars,
        replayStartIdx,
        replayPhase === "playing" ? replayIdx : Math.max(0, analysis.bars.length - 1),
        closedTrades,
        openPositions,
      ),
    [analysis.bars, closedTrades, openPositions, replayIdx, replayPhase, replayStartIdx],
  );

  const replayReview = useMemo(() => {
    if (replayPhase !== "playing" || !summaryModalOpen) return null;
    return buildReplaySessionReview(
      analysis,
      replayIdx,
      closedTrades,
      openPositions,
      replayStats,
    );
  }, [analysis, closedTrades, openPositions, replayIdx, replayPhase, replayStats, summaryModalOpen]);

  const persistCurrentReplaySession = useCallback(
    (overrideIdx?: number) => {
      if (replayPhaseRef.current !== "playing") return;
      const hasActivity =
        replayActions.length > 0 ||
        closedTrades.length > 0 ||
        openPositions.long != null ||
        openPositions.short != null;
      if (!hasActivity || analysis.bars.length === 0) return;

      const curIdx = overrideIdx ?? replayIdx;
      const sessionStats =
        overrideIdx != null
          ? computeReplayStats(analysis.bars, replayStartIdx, curIdx, closedTrades, openPositions)
          : replayStats;
      const review = buildReplaySessionReview(
        analysis,
        curIdx,
        closedTrades,
        openPositions,
        sessionStats,
      );
      const nowIso = new Date().toISOString();
      const id =
        replaySessionId ||
        `${ticker}-${analysis.timeframe}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const createdAt = replayCreatedAt || nowIso;

      const sliceEnd = Math.min(analysis.bars.length, Math.max(curIdx, replayEndIdx) + 30);
      const sliceStart = Math.max(0, Math.max(replayStartIdx - 140, sliceEnd - 900));

      const session: StoredReplaySession = {
        id,
        createdAt,
        updatedAt: nowIso,
        ticker,
        timeframe: analysis.timeframe,
        mode: replayMode,
        startLabel: analysis.bars[replayStartIdx]?.label ?? "",
        endLabel: analysis.bars[replayEndIdx]?.label ?? "",
        currentLabel: analysis.bars[curIdx]?.label ?? "",
        totalWaveBars: Math.max(1, replayEndIdx - replayStartIdx + 1),
        completedBars: Math.max(1, curIdx - replayStartIdx + 1),
        finished: curIdx >= replayEndIdx,
        stats: sessionStats,
        actions: replayActions,
        review,
        chartBars: analysis.bars.slice(sliceStart, sliceEnd),
      };

      setSessionSaved(true);
      setHistorySessions((prev) => {
        const next = upsertReplaySessionInList(prev, session);
        saveLocalReplaySessions(next);
        return next;
      });
      void saveReplaySession({ data: { session } }).catch(() => undefined);
    },
    [
      analysis,
      closedTrades,
      openPositions,
      replayActions,
      replayCreatedAt,
      replayEndIdx,
      replayIdx,
      replayMode,
      replaySessionId,
      replayStartIdx,
      replayStats,
      ticker,
    ],
  );

  // Auto-save training report whenever a session finishes or summary modal is opened with trades
  useEffect(() => {
    if (replayPhase !== "playing") return;
    if (summaryModalOpen || replayIdx >= replayEndIdx) {
      persistCurrentReplaySession();
    }
  }, [persistCurrentReplaySession, replayEndIdx, replayIdx, replayPhase, summaryModalOpen]);

  const handleDeleteHistorySession = useCallback((id: string) => {
    setHistorySessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      saveLocalReplaySessions(next);
      return next;
    });
    void deleteReplaySession({ data: { id } }).catch(() => undefined);
  }, []);

  const handleEnterPicking = useCallback(() => {
    const n = analysis.bars.length;
    if (n < 5) return;
    persistCurrentReplaySession();
    setActiveTool("none");
    setDraftDrawing(null);
    draftStartRef.current = null;
    setSelectedDrawingId(null);
    setIsAutoPlaying(false);
    setOpenPositions(EMPTY_OPEN_POSITIONS);
    setClosedTrades([]);
    setReplayActions([]);
    setSessionSaved(false);
    setSummaryModalOpen(false);
    const defaultSpan = Math.min(60, Math.max(10, Math.floor(n * 0.35)));
    const { startIdx, endIdx } = clampReplayRange(n, Math.max(0, n - 1 - defaultSpan), n - 1);
    setReplayStartIdx(startIdx);
    setReplayEndIdx(endIdx);
    setReplayIdx(startIdx);
    setReplayMode("manual");
    setReplayPhase("picking-start");
  }, [analysis.bars.length, persistCurrentReplaySession]);

  const handleStartReplay = useCallback(
    (customStart?: number, customEnd?: number, mode: "random" | "manual" = "manual") => {
      const n = analysis.bars.length;
      if (n < 3) return;
      persistCurrentReplaySession();
      const { startIdx, endIdx } = clampReplayRange(
        n,
        customStart ?? replayStartIdxRef.current,
        customEnd ?? replayEndIdxRef.current,
      );
      setReplayStartIdx(startIdx);
      setReplayEndIdx(endIdx);
      setReplayIdx(startIdx);
      setReplayMode(mode);
      setReplaySessionId(
        `${ticker}-${analysis.timeframe}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      );
      setReplayCreatedAt(new Date().toISOString());
      setOpenPositions(EMPTY_OPEN_POSITIONS);
      setClosedTrades([]);
      setReplayActions([]);
      setSessionSaved(false);
      setSummaryModalOpen(false);
      setIsAutoPlaying(false);
      onSyncPinMsRef.current(null);
      setReplayPhase("playing");
    },
    [analysis.bars.length, analysis.timeframe, persistCurrentReplaySession, ticker],
  );

  const handleConfirmExitReplay = useCallback(() => {
    persistCurrentReplaySession();
    setIsAutoPlaying(false);
    setSummaryModalOpen(false);
    setOpenPositions(EMPTY_OPEN_POSITIONS);
    setClosedTrades([]);
    setReplayActions([]);
    setSessionSaved(false);
    setReplayPhase("idle");
  }, [persistCurrentReplaySession]);

  const handleRequestExitReplay = useCallback(() => {
    setIsAutoPlaying(false);
    if (
      replayPhaseRef.current === "playing" &&
      (replayActions.length > 0 ||
        closedTrades.length > 0 ||
        openPositions.long != null ||
        openPositions.short != null)
    ) {
      persistCurrentReplaySession();
      setSummaryModalOpen(true);
      return;
    }
    handleConfirmExitReplay();
  }, [
    closedTrades.length,
    handleConfirmExitReplay,
    openPositions.long,
    openPositions.short,
    persistCurrentReplaySession,
    replayActions.length,
  ]);

  const handleToggleReplayButton = useCallback(() => {
    if (replayPhaseRef.current === "idle") {
      handleEnterPicking();
    } else if (replayPhaseRef.current === "playing") {
      handleRequestExitReplay();
    } else {
      handleConfirmExitReplay();
    }
  }, [handleConfirmExitReplay, handleEnterPicking, handleRequestExitReplay]);

  const handleStepNext = useCallback(() => {
    setReplayIdx((prev) => {
      const end = replayEndIdxRef.current;
      if (prev >= end) {
        setIsAutoPlaying(false);
        return prev;
      }
      const next = prev + 1;
      if (next >= end) {
        setIsAutoPlaying(false);
        setSummaryModalOpen(true);
      }
      return next;
    });
  }, []);

  const handleStepPrev = useCallback(() => {
    setIsAutoPlaying(false);
    setReplayIdx((prev) => {
      const start = replayStartIdxRef.current;
      if (prev <= start) return prev;
      const next = prev - 1;
      setOpenPositions((cur) => ({
        long: cur.long && cur.long.entryIndex <= next ? cur.long : null,
        short: cur.short && cur.short.entryIndex <= next ? cur.short : null,
      }));
      setClosedTrades((list) => list.filter((t) => t.exitIndex <= next));
      setReplayActions((list) => list.filter((a) => a.barIndex <= next));
      return next;
    });
  }, []);

  const handleOpenReplayPosition = useCallback(
    (side: ReplayTradeSide) => {
      if (replayPhaseRef.current !== "playing" || openPositions[side] != null) return;
      const bar = analysis.bars[replayIdx];
      if (!bar) return;
      const snapshot = captureIndicatorSnapshot(analysis, replayIdx);
      setOpenPositions((prev) =>
        prev[side] != null
          ? prev
          : {
              ...prev,
              [side]: {
                side,
                entryIndex: replayIdx,
                entryTime: bar.time,
                entryLabel: bar.label,
                entryPrice: bar.c,
              },
            },
      );
      setReplayActions((prev) => [
        ...prev,
        {
          id: `${Date.now()}-open-${side}-${Math.random().toString(36).slice(2, 6)}`,
          atIso: new Date().toISOString(),
          action: side === "long" ? "open-long" : "open-short",
          side,
          barIndex: replayIdx,
          barTime: bar.time,
          barLabel: bar.label,
          price: bar.c,
          returnPct: null,
          snapshot,
        },
      ]);
    },
    [analysis, openPositions, replayIdx],
  );

  const handleCloseReplayPosition = useCallback(
    (side: ReplayTradeSide) => {
      if (replayPhaseRef.current !== "playing") return;
      const pos = openPositions[side];
      if (!pos) return;
      const bar = analysis.bars[replayIdx];
      if (!bar) return;
      const snapshot = captureIndicatorSnapshot(analysis, replayIdx);
      const closed = closeReplayPosition(
        pos,
        bar,
        replayIdx,
        `${Date.now()}-${side}-${Math.random().toString(36).slice(2, 6)}`,
      );
      setClosedTrades((prev) => [...prev, closed]);
      setOpenPositions((prev) => ({ ...prev, [side]: null }));
      setReplayActions((prev) => [
        ...prev,
        {
          id: `${Date.now()}-close-${side}-${Math.random().toString(36).slice(2, 6)}`,
          atIso: new Date().toISOString(),
          action: side === "long" ? "close-long" : "close-short",
          side,
          barIndex: replayIdx,
          barTime: bar.time,
          barLabel: bar.label,
          price: bar.c,
          returnPct: closed.returnPct,
          snapshot,
        },
      ]);
    },
    [analysis, openPositions, replayIdx],
  );

  const handleQuickRange = useCallback(
    (spanBars: number) => {
      const n = analysis.bars.length;
      if (n < 3) return;
      const { startIdx, endIdx } = clampReplayRange(n, Math.max(0, n - 1 - spanBars), n - 1);
      setReplayStartIdx(startIdx);
      setReplayEndIdx(endIdx);
    },
    [analysis.bars.length],
  );

  const handleRandomRange = useCallback(() => {
    const picked = pickRandomWaveReplayRange(analysis.bars, {
      minBars: 150,
      maxBars: 500,
      minHistory: 120,
      avoidStartIdx: replayStartIdxRef.current,
    });
    if (!picked) return;
    setReplayStartIdx(picked.startIdx);
    setReplayEndIdx(picked.endIdx);
    setReplayIdx(picked.startIdx);
    setReplayMode("random");
  }, [analysis.bars]);

  const handleRandomReplayNow = useCallback(() => {
    if (analysis.bars.length < 10) return;
    setActiveTool("none");
    setDraftDrawing(null);
    draftStartRef.current = null;
    setSelectedDrawingId(null);
    const picked = pickRandomWaveReplayRange(analysis.bars, {
      minBars: 150,
      maxBars: 500,
      minHistory: 120,
      avoidStartIdx: replayPhaseRef.current === "playing" ? replayStartIdxRef.current : null,
    });
    if (!picked) return;
    handleStartReplay(picked.startIdx, picked.endIdx, "random");
  }, [analysis.bars, handleStartReplay]);

  const handleStartReplayRef = useRef(handleStartReplay);
  handleStartReplayRef.current = handleStartReplay;

  // Auto-play interval during active replay
  useEffect(() => {
    if (replayPhase !== "playing" || !isAutoPlaying) return;
    const ms =
      replaySpeed === 0.5 ? 1200 : replaySpeed === 1 ? 700 : replaySpeed === 2 ? 380 : 200;
    const id = window.setInterval(() => {
      handleStepNext();
    }, ms);
    return () => window.clearInterval(id);
  }, [handleStepNext, isAutoPlaying, replayPhase, replaySpeed]);

  // Keyboard shortcuts during Bar Replay: Right/Space = Next Bar, Left = Prev Bar, ESC = Exit/Close
  useEffect(() => {
    if (replayPhase === "idle") return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        if (summaryModalOpen) {
          setSummaryModalOpen(false);
        } else if (syncedPinnedMsRef.current !== null) {
          onSyncPinMsRef.current(null);
        } else if (replayPhase === "playing") {
          handleRequestExitReplay();
        } else {
          handleConfirmExitReplay();
        }
        return;
      }
      if (replayPhase !== "playing" || summaryModalOpen) return;
      if (event.key === "ArrowRight" || event.key === " ") {
        event.preventDefault();
        handleStepNext();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        handleStepPrev();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    handleConfirmExitReplay,
    handleRequestExitReplay,
    handleStepNext,
    handleStepPrev,
    replayPhase,
    summaryModalOpen,
  ]);

  const timeIndexMap = useMemo(() => {
    const map = new Map<string | number, number>();
    displayAnalysis.bars.forEach((bar, idx) => {
      map.set(bar.time, idx);
    });
    return map;
  }, [displayAnalysis.bars]);

  const timeIndexMapRef = useRef(timeIndexMap);
  timeIndexMapRef.current = timeIndexMap;

  const analysisRef = useRef(displayAnalysis);
  analysisRef.current = displayAnalysis;

  // Compute synchronized reference bar index for this chart
  const activeIdx = useMemo(() => {
    const maxIdx = displayAnalysis.bars.length - 1;
    if (maxIdx < 0) return -1;
    const syncMs = syncedPinnedMs ?? syncedHoverMs;
    if (syncMs != null) {
      const matched = findBarIndexForSyncMs(displayAnalysis.bars, syncMs);
      return matched ?? maxIdx;
    }
    return maxIdx;
  }, [displayAnalysis.bars, syncedHoverMs, syncedPinnedMs]);

  const isPinned = syncedPinnedMs !== null;

  const activeDeduction = useMemo(() => {
    if (activeIdx < 0) return null;
    return computeDeductionAt(displayAnalysis.bars, displayAnalysis.ma20, displayAnalysis.ema20, activeIdx);
  }, [activeIdx, displayAnalysis.bars, displayAnalysis.ema20, displayAnalysis.ma20]);

  const buildCandleData = useCallback(
    (useToc: boolean) =>
      displayAnalysis.bars.map((bar, i) => {
        if (useToc) {
          const c = displayAnalysis.toc[i]?.color ?? DUAL_MA_COLORS.tocNeutral;
          return {
            time: bar.time as Time,
            open: bar.o,
            high: bar.h,
            low: bar.l,
            close: bar.c,
            color: c,
            wickColor: c,
            borderColor: c,
          };
        }
        const up = bar.c >= bar.o;
        const c = up ? "#1d7a45" : "#c41e16";
        return {
          time: bar.time as Time,
          open: bar.o,
          high: bar.h,
          low: bar.l,
          close: bar.c,
          color: c,
          wickColor: c,
          borderColor: c,
        };
      }),
    [displayAnalysis.bars, displayAnalysis.toc],
  );

  const buildVolumeData = useCallback(
    () =>
      displayAnalysis.bars.map((bar, i) => {
        const isUp =
          bar.c > bar.o
            ? true
            : bar.c < bar.o
              ? false
              : i > 0
                ? bar.c >= displayAnalysis.bars[i - 1].c
                : true;
        return {
          time: bar.time as Time,
          value: bar.v,
          color: isUp ? "rgba(38, 166, 154, 0.45)" : "rgba(239, 83, 80, 0.45)",
        };
      }),
    [displayAnalysis.bars],
  );

  const buildDiffData = useCallback(
    () =>
      displayAnalysis.bars.map((bar, i) => {
        const v = displayAnalysis.diff120[i];
        if (v == null || !Number.isFinite(v)) {
          return { time: bar.time as Time };
        }
        const color =
          v <= -50
            ? "#C6613F"
            : v >= 50
              ? "#D97706"
              : v >= 0
                ? "rgba(41, 171, 135, 0.72)"
                : "rgba(91, 155, 213, 0.78)";
        return { time: bar.time as Time, value: v, color };
      }),
    [displayAnalysis.bars, displayAnalysis.diff120],
  );

  const buildMacdData = useCallback(() => {
    const bars = displayAnalysis.bars;
    const histData: Array<{ time: Time; value?: number; color?: string }> = [];
    const macdData: Array<{ time: Time; value?: number }> = [];
    const signalData: Array<{ time: Time; value?: number }> = [];
    let prevHist: number | null = null;

    for (let i = 0; i < bars.length; i += 1) {
      const t = bars[i].time as Time;
      const m = displayAnalysis.macdLine[i];
      const s = displayAnalysis.signalLine[i];
      if (m != null && Number.isFinite(m)) {
        macdData.push({ time: t, value: m });
      } else {
        macdData.push({ time: t });
      }
      if (s != null && Number.isFinite(s)) {
        signalData.push({ time: t, value: s });
      } else {
        signalData.push({ time: t });
      }
      if (m != null && s != null && Number.isFinite(m) && Number.isFinite(s)) {
        const h = m - s;
        const color =
          h >= 0
            ? prevHist != null && h < prevHist
              ? "rgba(38, 166, 154, 0.45)"
              : "#26A69A"
            : prevHist != null && h > prevHist
              ? "rgba(239, 83, 80, 0.45)"
              : "#EF5350";
        histData.push({ time: t, value: h, color });
        prevHist = h;
      } else {
        histData.push({ time: t });
      }
    }
    return { histData, macdData, signalData };
  }, [displayAnalysis.bars, displayAnalysis.macdLine, displayAnalysis.signalLine]);

  // Build deduplicated series markers (+ simulated replay buy/sell/exit markers)
  const seriesMarkers = useMemo<SeriesMarker<Time>[]>(() => {
    const raw: Array<{ idx: number; marker: SeriesMarker<Time> }> = [];
    const bars = displayAnalysis.bars;

    const activeTwoBConfirmIdx =
      showTwoBHighlight && displayAnalysis.activeTwoB && displayAnalysis.activeTwoB.qualified
        ? (displayAnalysis.activeTwoB.idxConfirm ?? displayAnalysis.activeTwoB.idxRecover)
        : -1;

    if (showTwoBHighlight && displayAnalysis.activeTwoB && displayAnalysis.activeTwoB.qualified) {
      const s = displayAnalysis.activeTwoB;
      raw.push({
        idx: s.idxA,
        marker: {
          time: s.timeA as Time,
          position: "belowBar",
          color: "#0F766E",
          shape: "circle",
          text: "A",
        },
      });
      raw.push({
        idx: s.idxBreak,
        marker: {
          time: s.timeBreak as Time,
          position: "belowBar",
          color: "#C6613F",
          shape: "arrowUp",
          text: "假破位",
        },
      });
      raw.push({
        idx: activeTwoBConfirmIdx,
        marker: {
          time: bars[activeTwoBConfirmIdx].time as Time,
          position: "belowBar",
          color: "#15803D",
          shape: "arrowUp",
          text: "2B成立",
        },
      });
    }

    const minIdx = Math.max(0, bars.length - 180);
    const seenKeys = new Set<string>(
      raw.map((r) => `${r.idx}:${r.marker.position}:${r.marker.text ?? ""}`),
    );
    const pushUnique = (idx: number, marker: SeriesMarker<Time>) => {
      const key = `${idx}:${marker.position}:${marker.text ?? ""}`;
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      raw.push({ idx, marker });
    };

    for (const ev of displayAnalysis.events) {
      if (ev.index < minIdx) continue;
      if (ev.kind === "two-b") continue;
      if (ev.kind === "post-false-2b" && ev.index === activeTwoBConfirmIdx) continue;
      if (ev.kind === "false-breakout") {
        pushUnique(ev.index, {
          time: ev.time as Time,
          position: "aboveBar",
          color: "#B91C1C",
          shape: "arrowDown",
          text: "假突破",
        });
      } else if (showTwoBHighlight && ev.kind === "post-false-2b") {
        pushUnique(ev.index, {
          time: ev.time as Time,
          position: "belowBar",
          color: "#0D9488",
          shape: "arrowUp",
          text: "二次2B",
        });
      }
    }

    // Add simulated trade entry/exit markers during active replay
    if (replayPhase === "playing") {
      for (const tr of closedTrades) {
        if (tr.entryIndex < bars.length) {
          raw.push({
            idx: tr.entryIndex,
            marker: {
              time: tr.entryTime as Time,
              position: tr.side === "long" ? "belowBar" : "aboveBar",
              color: tr.side === "long" ? "#15803D" : "#DC2626",
              shape: tr.side === "long" ? "arrowUp" : "arrowDown",
              text: `${tr.side === "long" ? "多" : "空"} $${tr.entryPrice.toFixed(2)}`,
            },
          });
        }
        if (tr.exitIndex < bars.length) {
          raw.push({
            idx: tr.exitIndex,
            marker: {
              time: tr.exitTime as Time,
              position: tr.side === "long" ? "aboveBar" : "belowBar",
              color: tr.returnPct >= 0 ? "#15803D" : "#DC2626",
              shape: "circle",
              text: `${tr.side === "long" ? "平多" : "平空"} ${tr.returnPct >= 0 ? "+" : ""}${tr.returnPct.toFixed(1)}%`,
            },
          });
        }
      }
      for (const pos of [openPositions.long, openPositions.short]) {
        if (pos && pos.entryIndex < bars.length) {
          raw.push({
            idx: pos.entryIndex,
            marker: {
              time: pos.entryTime as Time,
              position: pos.side === "long" ? "belowBar" : "aboveBar",
              color: pos.side === "long" ? "#15803D" : "#DC2626",
              shape: pos.side === "long" ? "arrowUp" : "arrowDown",
              text: `${pos.side === "long" ? "多" : "空"} $${pos.entryPrice.toFixed(2)}`,
            },
          });
        }
      }
    }

    raw.sort((a, b) => a.idx - b.idx);
    return raw.map((r) => r.marker);
  }, [closedTrades, displayAnalysis.activeTwoB, displayAnalysis.bars, displayAnalysis.events, openPositions, replayPhase, showTwoBHighlight]);

  const activeSubCount = (effectiveShowDiff120 ? 1 : 0) + (showMacd ? 1 : 0);
  const chartHeight = isFocused
    ? activeSubCount === 2
      ? 455
      : activeSubCount === 1
        ? 520
        : 590
    : activeSubCount === 2
      ? 315
      : activeSubCount === 1
        ? 350
        : 390;
  const diffChartHeight = isFocused ? (showMacd ? 104 : 116) : 92;
  const macdChartHeight = isFocused ? (effectiveShowDiff120 ? 104 : 116) : 92;

  // Create / rebuild Lightweight Charts instance (+ synced DIFF(120) sub-chart below the fixed date axis!)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || analysis.bars.length === 0) return;

    const chart = createChart(el, {
      width: Math.max(200, el.clientWidth),
      height: el.clientHeight > 100 ? el.clientHeight : chartHeight,
      layout: {
        background: { type: ColorType.Solid, color: "#FFFFFF" },
        textColor: "#6B665C",
        fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif',
        fontSize: 11,
        attributionLogo: false,
      },
      localization: {
        timeFormatter: (t: Time) => formatEtTime(t, isIntraday),
      },
      grid: {
        vertLines: { color: "rgba(230, 225, 214, 0.50)" },
        horzLines: { color: "rgba(230, 225, 214, 0.50)" },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: "rgba(138, 131, 119, 0.42)",
          width: 1,
          labelBackgroundColor: "#3A3832",
        },
        horzLine: {
          color: "rgba(138, 131, 119, 0.42)",
          width: 1,
          labelBackgroundColor: "#3A3832",
        },
      },
      rightPriceScale: {
        mode: PriceScaleMode.Logarithmic,
        borderColor: "#E6E1D6",
        minimumWidth: 74,
        scaleMargins: { top: 0.05, bottom: showVolumeRef.current ? 0.14 : 0.07 },
      },
      timeScale: {
        borderColor: "#E6E1D6",
        rightOffset: 8,
        barSpacing: isFocused ? 10.5 : 8.5,
        minBarSpacing: 2,
        timeVisible: isIntraday,
        secondsVisible: false,
        tickMarkFormatter: (t: Time, tickMarkType: TickMarkType) =>
          formatEtTick(t, tickMarkType, isIntraday),
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: activeToolRef.current === "none",
        horzTouchDrag: activeToolRef.current === "none",
        vertTouchDrag: false,
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true,
      },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#29AB87",
      downColor: "#453636",
      borderVisible: false,
      wickUpColor: "#29AB87",
      wickDownColor: "#453636",
      priceLineVisible: true,
      priceLineColor: "#141413",
      priceLineWidth: 2,
      priceLineStyle: LineStyle.Dashed,
    });

    candleSeries.setData(buildCandleData(tocEnabled));

    // Volume Histogram overlay at the bottom of main chart (sleek 16% height like TradingView)
    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "dual-ma-vol",
      visible: showVolumeRef.current,
      lastValueVisible: false,
      priceLineVisible: false,
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.84, bottom: 0 },
    });
    volumeSeries.setData(buildVolumeData());
    volumeSeriesRef.current = volumeSeries;

    const curInit = analysisRef.current;

    const addMaLine = (values: Array<number | null>, color: string, visible: boolean) => {
      const line = chart.addSeries(LineSeries, {
        color,
        lineWidth: 1,
        visible,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      const data: Array<{ time: Time; value: number }> = [];
      for (let i = 0; i < curInit.bars.length; i += 1) {
        const v = values[i];
        if (v != null && Number.isFinite(v)) {
          data.push({ time: curInit.bars[i].time as Time, value: v });
        }
      }
      line.setData(data);
      return line;
    };

    // Exact colors & 1px widths from Rule 1, grouped into MA & EMA refs for instant toggle
    const maLineByKey: Record<MaLineKey, ISeriesApi<"Line", Time>> = {
      ma120: addMaLine(curInit.ma120, DUAL_MA_COLORS.ma120, showMaRef.current),
      ma60: addMaLine(curInit.ma60, DUAL_MA_COLORS.ma60, showMaRef.current),
      ma20: addMaLine(curInit.ma20, DUAL_MA_COLORS.ma20, showMaRef.current),
      ema120: addMaLine(curInit.ema120, DUAL_MA_COLORS.ema120, showEmaRef.current),
      ema60: addMaLine(curInit.ema60, DUAL_MA_COLORS.ema60, showEmaRef.current),
      ema20: addMaLine(curInit.ema20, DUAL_MA_COLORS.ema20, showEmaRef.current),
    };
    maSeriesRefs.current = [maLineByKey.ma120, maLineByKey.ma60, maLineByKey.ma20];
    emaSeriesRefs.current = [maLineByKey.ema120, maLineByKey.ema60, maLineByKey.ema20];
    maLineMapRef.current = maLineByKey;

    const addProjLine = (color: string, title: string) =>
      chart.addSeries(LineSeries, {
        color,
        lineWidth: 2,
        lineStyle: LineStyle.Dashed,
        visible: false,
        priceLineVisible: false,
        lastValueVisible: true,
        crosshairMarkerVisible: false,
        title,
      });
    // Colors lightened ~30% toward white so dashed paths stay readable.
    projSeriesRef.current = {
      "flat-20": addProjLine("#DBDBDB", "MA20 横盘"),
      "flat-60": addProjLine("#FFD3DB", "MA60 横盘"),
      "flat-120": addProjLine("#C6E4EE", "MA120 横盘"),
      "mildUp-20": addProjLine("#6C9784", "MA20 温和上"),
      "mildUp-60": addProjLine("#8FBEA8", "MA60 温和上"),
      "mildUp-120": addProjLine("#A9D4C4", "MA120 温和上"),
      "mildDown-20": addProjLine("#CD766D", "MA20 温和下"),
      "mildDown-60": addProjLine("#DDA39C", "MA60 温和下"),
      "mildDown-120": addProjLine("#E8C4C0", "MA120 温和下"),
    };

    highlightedMaKeyRef.current = null;
    let applyingHighlight = false;
    const setHighlightedMa = (nextKey: MaLineKey | null) => {
      if (highlightedMaKeyRef.current === nextKey) return;
      const prevKey = highlightedMaKeyRef.current;
      highlightedMaKeyRef.current = nextKey;
      applyingHighlight = true;
      try {
        if (prevKey) {
          maLineByKey[prevKey].applyOptions({ lineWidth: 1 });
        }
        if (nextKey) {
          maLineByKey[nextKey].applyOptions({ lineWidth: 2 });
        }
      } finally {
        applyingHighlight = false;
      }
    };

    const clearHoveredMa = () => {
      setHighlightedMa(null);
      if (hasHoveredMaTipRef.current) {
        hasHoveredMaTipRef.current = false;
        setHoveredMaTip(null);
      }
    };

    const markersApi = createSeriesMarkers(candleSeries, seriesMarkers);
    markersApiRef.current = markersApi;

    const vrvpPrimitive = new VrvpPrimitive(
      {
        bars: curInit.bars,
        ltfBars: displayLtfBarsRef.current,
        timeframe: curInit.timeframe,
        visible: showVrvpRef.current,
        options: {
          ...DEFAULT_VRVP_OPTIONS,
          placement: vrvpPlacementRef.current,
          showVaLines: vrvpShowVaLinesRef.current,
        },
      },
      (nextProfile) => {
        setVrvpProfile(nextProfile);
      },
    );
    candleSeries.attachPrimitive(vrvpPrimitive);

    const primitive = new DeductionPrimitive();
    const initialRefIdx = (() => {
      const maxIdx = curInit.bars.length - 1;
      const syncMs = syncedPinnedMsRef.current;
      if (syncMs != null) {
        return findBarIndexForSyncMs(curInit.bars, syncMs) ?? maxIdx;
      }
      return maxIdx;
    })();
    primitive.setState({
      snapshot: computeDeductionAt(curInit.bars, curInit.ma20, curInit.ema20, initialRefIdx),
      pinned: syncedPinnedMsRef.current !== null,
      rayVisibility: rayVisibilityRef.current,
      twoB: curInit.activeTwoB,
      showTwoBHighlight: showTwoBHighlightRef.current,
      zones: zonesRef.current,
      showZones: showZonesRef.current,
    });
    candleSeries.attachPrimitive(primitive);

    const drawingsPrimitive = new ChartDrawingsPrimitive();
    candleSeries.attachPrimitive(drawingsPrimitive);
    drawingsPrimitiveRef.current = drawingsPrimitive;

    const replayPrimitive = new ReplayOverlayPrimitive();
    candleSeries.attachPrimitive(replayPrimitive);
    replayPrimitiveRef.current = replayPrimitive;

    // Dedicated synchronized DIFF(120) sub-chart placed BELOW the fixed date+weekday axis!
    let diffChart: IChartApi | null = null;
    let diffSeries: ISeriesApi<"Histogram", Time> | null = null;
    const diffEl = diffContainerRef.current;
    if (effectiveShowDiff120 && diffEl) {
      diffChart = createChart(diffEl, {
        width: Math.max(200, diffEl.clientWidth),
        height: diffChartHeight,
        layout: {
          background: { type: ColorType.Solid, color: "#FFFFFF" },
          textColor: "#6B665C",
          fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif',
          fontSize: 10.5,
          attributionLogo: false,
        },
        grid: {
          vertLines: { color: "rgba(230, 225, 214, 0.50)" },
          horzLines: { color: "rgba(230, 225, 214, 0.45)" },
        },
        crosshair: {
          mode: CrosshairMode.Normal,
          vertLine: {
            color: "rgba(138, 131, 119, 0.42)",
            width: 1,
            labelVisible: false,
          },
          horzLine: {
            color: "rgba(138, 131, 119, 0.35)",
            width: 1,
            labelBackgroundColor: "#3A3832",
          },
        },
        rightPriceScale: {
          borderColor: "#E6E1D6",
          minimumWidth: 74,
          scaleMargins: { top: 0.24, bottom: 0.12 },
        },
        timeScale: {
          visible: false,
          rightOffset: 8,
          barSpacing: isFocused ? 10.5 : 8.5,
          minBarSpacing: 2,
        },
        handleScroll: {
          mouseWheel: true,
          pressedMouseMove: true,
          horzTouchDrag: true,
          vertTouchDrag: false,
        },
        handleScale: {
          axisPressedMouseMove: true,
          mouseWheel: true,
          pinch: true,
        },
      });

      diffSeries = diffChart.addSeries(HistogramSeries, {
        priceFormat: {
          type: "custom",
          formatter: (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`,
        },
        base: 0,
        lastValueVisible: true,
        priceLineVisible: false,
      });

      // Keep 1:1 logical index alignment with main chart using whitespace points where diff120 is null
      const diffData = curInit.bars.map((bar, i) => {
        const v = curInit.diff120[i];
        if (v == null || !Number.isFinite(v)) {
          return { time: bar.time as Time };
        }
        const color =
          v <= -50
            ? "#C6613F"
            : v >= 50
              ? "#D97706"
              : v >= 0
                ? "rgba(41, 171, 135, 0.72)"
                : "rgba(91, 155, 213, 0.78)";
        return { time: bar.time as Time, value: v, color };
      });

      diffSeries.setData(diffData);

      diffSeries.createPriceLine({
        price: 0,
        color: "rgba(107, 102, 92, 0.45)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "0%",
      });
      diffSeries.createPriceLine({
        price: 50,
        color: "rgba(217, 119, 6, 0.50)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "+50%",
      });
      diffSeries.createPriceLine({
        price: -50,
        color: "rgba(198, 97, 63, 0.65)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "-50%",
      });
    }

    // Dedicated synchronized MACD(12, 26, 9) sub-chart (swappable position with DIFF(120)!)
    let macdChart: IChartApi | null = null;
    let macdHistSeries: ISeriesApi<"Histogram", Time> | null = null;
    let macdLineSeries: ISeriesApi<"Line", Time> | null = null;
    let macdSignalSeries: ISeriesApi<"Line", Time> | null = null;
    const macdEl = macdContainerRef.current;
    if (showMacd && macdEl) {
      macdChart = createChart(macdEl, {
        width: Math.max(200, macdEl.clientWidth),
        height: macdChartHeight,
        layout: {
          background: { type: ColorType.Solid, color: "#FFFFFF" },
          textColor: "#6B665C",
          fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif',
          fontSize: 10.5,
          attributionLogo: false,
        },
        grid: {
          vertLines: { color: "rgba(230, 225, 214, 0.50)" },
          horzLines: { color: "rgba(230, 225, 214, 0.45)" },
        },
        crosshair: {
          mode: CrosshairMode.Normal,
          vertLine: {
            color: "rgba(138, 131, 119, 0.42)",
            width: 1,
            labelVisible: false,
          },
          horzLine: {
            color: "rgba(138, 131, 119, 0.35)",
            width: 1,
            labelBackgroundColor: "#3A3832",
          },
        },
        rightPriceScale: {
          borderColor: "#E6E1D6",
          minimumWidth: 74,
          scaleMargins: { top: 0.24, bottom: 0.10 },
        },
        timeScale: {
          visible: false,
          rightOffset: 8,
          barSpacing: isFocused ? 10.5 : 8.5,
          minBarSpacing: 2,
        },
        handleScroll: {
          mouseWheel: true,
          pressedMouseMove: true,
          horzTouchDrag: true,
          vertTouchDrag: false,
        },
        handleScale: {
          axisPressedMouseMove: true,
          mouseWheel: true,
          pinch: true,
        },
      });

      macdHistSeries = macdChart.addSeries(HistogramSeries, {
        base: 0,
        lastValueVisible: false,
        priceLineVisible: false,
      });
      macdLineSeries = macdChart.addSeries(LineSeries, {
        color: "#2962FF",
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: true,
        crosshairMarkerVisible: false,
      });
      macdSignalSeries = macdChart.addSeries(LineSeries, {
        color: "#FF6D00",
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });

      const initMacd = buildMacdData();
      macdHistSeries.setData(initMacd.histData);
      macdLineSeries.setData(initMacd.macdData);
      macdSignalSeries.setData(initMacd.signalData);

      macdHistSeries.createPriceLine({
        price: 0,
        color: "rgba(107, 102, 92, 0.45)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "0",
      });
    }

    chartRef.current = chart;
    diffChartRef.current = diffChart;
    macdChartRef.current = macdChart;
    candleSeriesRef.current = candleSeries;
    diffSeriesRef.current = diffSeries;
    macdHistSeriesRef.current = macdHistSeries;
    macdLineSeriesRef.current = macdLineSeries;
    macdSignalSeriesRef.current = macdSignalSeries;
    primitiveRef.current = primitive;
    vrvpPrimitiveRef.current = vrvpPrimitive;

    // Only preserve saved zoom/scroll range when rebuilding the SAME dataset (e.g. toggling DIFF/MACD or focus mode).
    // Whenever a newly searched stock or refreshed dataset arrives, always snap cleanly to the latest K-lines!
    const isSameAnalysis = lastBuiltAnalysisRef.current === analysis;
    lastBuiltAnalysisRef.current = analysis;
    if (!isSameAnalysis) {
      savedRangeRef.current = null;
    }

    const initBarsLen = curInit.bars.length;
    const initialRange = (savedRangeRef.current ?? {
      from: Math.max(0, initBarsLen - (isFocused ? 105 : 82)),
      to: initBarsLen + 6,
    }) as LogicalRange;
    chart.timeScale().setVisibleLogicalRange(initialRange);
    diffChart?.timeScale().setVisibleLogicalRange(initialRange);
    macdChart?.timeScale().setVisibleLogicalRange(initialRange);
    vrvpPrimitive.updateAllViews();

    let syncingRange = false;
    const handleVisibleRangeChange = (range: LogicalRange | null) => {
      if (!range) return;
      savedRangeRef.current = range;
      vrvpPrimitive.updateAllViews();
      if (!syncingRange) {
        syncingRange = true;
        diffChart?.timeScale().setVisibleLogicalRange(range);
        macdChart?.timeScale().setVisibleLogicalRange(range);
        syncingRange = false;
      }
    };
    chart.timeScale().subscribeVisibleLogicalRangeChange(handleVisibleRangeChange);

    const handleDiffVisibleRangeChange = (range: LogicalRange | null) => {
      if (!range || syncingRange) return;
      syncingRange = true;
      savedRangeRef.current = range;
      chart.timeScale().setVisibleLogicalRange(range);
      macdChart?.timeScale().setVisibleLogicalRange(range);
      vrvpPrimitive.updateAllViews();
      syncingRange = false;
    };
    diffChart?.timeScale().subscribeVisibleLogicalRangeChange(handleDiffVisibleRangeChange);

    const handleMacdVisibleRangeChange = (range: LogicalRange | null) => {
      if (!range || syncingRange) return;
      syncingRange = true;
      savedRangeRef.current = range;
      chart.timeScale().setVisibleLogicalRange(range);
      diffChart?.timeScale().setVisibleLogicalRange(range);
      vrvpPrimitive.updateAllViews();
      syncingRange = false;
    };
    macdChart?.timeScale().subscribeVisibleLogicalRangeChange(handleMacdVisibleRangeChange);

    // Drag guard so panning never triggers double-click pin/unpin
    let pointerDown: { x: number; y: number } | null = null;
    let draftDownPx: { x: number; y: number } | null = null;
    let editingDrag: {
      id: string;
      part: "p1" | "p2" | "body";
      startClientX: number;
      startClientY: number;
      origP1: DrawingAnchor;
      origP2: DrawingAnchor;
    } | null = null;
    let wasDrag = false;

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const rect = el.getBoundingClientRect();
      const localX = event.clientX - rect.left;
      const localY = event.clientY - rect.top;
      const maxPane0Y = Math.max(0, rect.height - 28);

      // Drawing tools interaction (Futu-style):
      // - hline: hover preview follows cursor -> 1 click fixes it in place
      // - ray / line: click 1 fixes start -> move cursor freely with live preview -> click 2 fixes end
      // - arrow: press-drag-release (hold mouse down, drag, release to finish)
      const tool = activeToolRef.current;
      if (tool !== "none" && localY >= 0 && localY <= maxPane0Y) {
        const anchor = drawingsPrimitive.pointToAnchor(localX, localY);
        if (!anchor) return;
        event.preventDefault();

        if (tool === "hline") {
          const created: ChartDrawing = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            shape: "hline",
            style: strokeStyleRef.current,
            color: drawColorRef.current,
            lineWidth: 2,
            p1: anchor,
            p2: anchor,
          };
          setDrawings((prev) => [...prev, created]);
          setDraftDrawing(null);
          draftStartRef.current = null;
          if (!continuousDrawRef.current) {
            setActiveTool("none");
          }
          return;
        }

        if (tool === "line" || tool === "ray") {
          if (!draftStartRef.current) {
            draftStartRef.current = anchor;
            setDraftDrawing({
              id: "draft",
              shape: tool,
              style: strokeStyleRef.current,
              color: drawColorRef.current,
              lineWidth: 2,
              p1: anchor,
              p2: anchor,
            });
          } else {
            const p1 = draftStartRef.current;
            draftStartRef.current = null;
            setDraftDrawing(null);
            const created: ChartDrawing = {
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              shape: tool,
              style: strokeStyleRef.current,
              color: drawColorRef.current,
              lineWidth: 2,
              p1,
              p2: anchor,
            };
            setDrawings((prev) => [...prev, created]);
            if (!continuousDrawRef.current) {
              setActiveTool("none");
            }
          }
          return;
        }

        // tool === "arrow": press-drag-release
        draftStartRef.current = anchor;
        draftDownPx = { x: event.clientX, y: event.clientY };
        return;
      }

      // Futu-style direct handle / body drag editing on already-selected drawing in normal mode
      if (tool === "none" && localY >= 0 && localY <= maxPane0Y && selectedDrawingIdRef.current) {
        const hit = drawingsPrimitive.findHitTarget(localX, localY, selectedDrawingIdRef.current, 9);
        if (hit && hit.id === selectedDrawingIdRef.current) {
          const orig = drawingsRef.current.find((d) => d.id === hit.id);
          if (orig) {
            event.preventDefault();
            editingDrag = {
              id: hit.id,
              part: hit.part,
              startClientX: event.clientX,
              startClientY: event.clientY,
              origP1: orig.p1,
              origP2: orig.p2,
            };
            chart.applyOptions({
              handleScroll: {
                mouseWheel: true,
                pressedMouseMove: false,
                horzTouchDrag: false,
                vertTouchDrag: false,
              },
            });
            return;
          }
        }
      }

      pointerDown = { x: event.clientX, y: event.clientY };
      wasDrag = false;
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (editingDrag) {
        const drag = editingDrag;
        const rect = el.getBoundingClientRect();
        const localX = Math.max(0, Math.min(rect.width, event.clientX - rect.left));
        const localY = Math.max(0, Math.min(Math.max(0, rect.height - 28), event.clientY - rect.top));
        if (drag.part === "p1" || drag.part === "p2") {
          const nextAnchor = drawingsPrimitive.pointToAnchor(localX, localY);
          if (nextAnchor) {
            setDrawings((prev) =>
              prev.map((d) =>
                d.id === drag.id
                  ? drag.part === "p1"
                    ? { ...d, p1: nextAnchor }
                    : { ...d, p2: nextAnchor }
                  : d,
              ),
            );
          }
        } else {
          const dx = event.clientX - drag.startClientX;
          const dy = event.clientY - drag.startClientY;
          const nextP1 = drawingsPrimitive.shiftAnchorByPixels(drag.origP1, dx, dy);
          const nextP2 = drawingsPrimitive.shiftAnchorByPixels(drag.origP2, dx, dy);
          if (nextP1 && nextP2) {
            setDrawings((prev) =>
              prev.map((d) =>
                d.id === drag.id
                  ? d.shape === "hline"
                    ? { ...d, p1: nextP1, p2: nextP1 }
                    : { ...d, p1: nextP1, p2: nextP2 }
                  : d,
              ),
            );
          }
        }
        return;
      }

      const tool = activeToolRef.current;
      if (tool !== "none") {
        const rect = el.getBoundingClientRect();
        const inX = event.clientX >= rect.left && event.clientX <= rect.right;
        const maxPane0Y = Math.max(0, rect.height - 28);
        const rawY = event.clientY - rect.top;
        const inPane0 = inX && rawY >= 0 && rawY <= maxPane0Y;

        if (tool === "hline") {
          if (inPane0) {
            const anchor = drawingsPrimitive.pointToAnchor(event.clientX - rect.left, rawY);
            if (anchor) {
              setDraftDrawing({
                id: "draft",
                shape: "hline",
                style: strokeStyleRef.current,
                color: drawColorRef.current,
                lineWidth: 2,
                p1: anchor,
                p2: anchor,
              });
            }
          } else {
            setDraftDrawing(null);
          }
        } else if ((tool === "line" || tool === "ray") && draftStartRef.current) {
          const localX = Math.max(0, Math.min(rect.width, event.clientX - rect.left));
          const localY = Math.max(0, Math.min(maxPane0Y, rawY));
          const anchor = drawingsPrimitive.pointToAnchor(localX, localY);
          if (anchor) {
            setDraftDrawing({
              id: "draft",
              shape: tool,
              style: strokeStyleRef.current,
              color: drawColorRef.current,
              lineWidth: 2,
              p1: draftStartRef.current,
              p2: anchor,
            });
          }
        } else if (tool === "arrow" && draftStartRef.current) {
          const dragDist = draftDownPx
            ? Math.hypot(event.clientX - draftDownPx.x, event.clientY - draftDownPx.y)
            : 0;
          if (dragDist >= 6) {
            const localX = Math.max(0, Math.min(rect.width, event.clientX - rect.left));
            const localY = Math.max(0, Math.min(maxPane0Y, rawY));
            const anchor = drawingsPrimitive.pointToAnchor(localX, localY);
            if (anchor) {
              setDraftDrawing({
                id: "draft",
                shape: "arrow",
                style: "solid",
                color: drawColorRef.current,
                lineWidth: 2,
                p1: draftStartRef.current,
                p2: anchor,
              });
            }
          }
        }
      }
      if (!pointerDown) return;
      if (Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) > 5) {
        wasDrag = true;
      }
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (editingDrag) {
        editingDrag = null;
        chart.applyOptions({
          handleScroll: {
            mouseWheel: true,
            pressedMouseMove: activeToolRef.current === "none",
            horzTouchDrag: activeToolRef.current === "none",
            vertTouchDrag: false,
          },
        });
        return;
      }

      // Commit arrow on mouse release (press-drag-release, requires >= 6px drag)
      if (draftStartRef.current && activeToolRef.current === "arrow") {
        const p1 = draftStartRef.current;
        const downPx = draftDownPx;
        draftStartRef.current = null;
        draftDownPx = null;
        setDraftDrawing(null);

        const dragDist = downPx ? Math.hypot(event.clientX - downPx.x, event.clientY - downPx.y) : 0;
        if (dragDist >= 6) {
          const rect = el.getBoundingClientRect();
          const localX = Math.max(0, Math.min(rect.width, event.clientX - rect.left));
          const localY = Math.max(0, Math.min(Math.max(0, rect.height - 28), event.clientY - rect.top));
          const p2 = drawingsPrimitive.pointToAnchor(localX, localY) ?? p1;
          const created: ChartDrawing = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            shape: "arrow",
            style: "solid",
            color: drawColorRef.current,
            lineWidth: 2,
            p1,
            p2,
          };
          setDrawings((prev) => [...prev, created]);
          if (!continuousDrawRef.current) {
            setActiveTool("none");
          }
        }
        return;
      }

      const clickedWithoutDrag = pointerDown !== null && !wasDrag;
      pointerDown = null;
      if (clickedWithoutDrag && activeToolRef.current === "none") {
        const rect = el.getBoundingClientRect();
        const localX = event.clientX - rect.left;
        const localY = event.clientY - rect.top;
        const maxPane0Y = Math.max(0, rect.height - 28);
        if (localX >= 0 && localX <= rect.width && localY >= 0 && localY <= maxPane0Y) {
          // TradingView-style click-on-chart picking for Bar Replay start/end wave
          const rPhase = replayPhaseRef.current;
          if (rPhase === "picking-start" || rPhase === "picking-end") {
            const fullBars = replayFullBarsRef.current;
            let clickedIdx = lastCrosshairIdxRef.current;
            if (clickedIdx == null) {
              const logical = chart.timeScale().coordinateToLogical(localX);
              if (logical != null) {
                clickedIdx = Math.max(0, Math.min(fullBars.length - 1, Math.round(logical)));
              }
            }
            if (clickedIdx != null && fullBars.length >= 3) {
              if (rPhase === "picking-start") {
                const clampedStart = Math.max(0, Math.min(fullBars.length - 2, clickedIdx));
                const nextEnd =
                  replayEndIdxRef.current > clampedStart
                    ? replayEndIdxRef.current
                    : fullBars.length - 1;
                setReplayStartIdx(clampedStart);
                setReplayEndIdx(nextEnd);
                setReplayIdx(clampedStart);
                setReplayPhase("picking-end");
              } else {
                const curStart = replayStartIdxRef.current;
                if (clickedIdx <= curStart) {
                  // Clicking to the left of start updates start cleanly
                  const clampedStart = Math.max(0, Math.min(fullBars.length - 2, clickedIdx));
                  setReplayStartIdx(clampedStart);
                  setReplayIdx(clampedStart);
                } else {
                  const clampedEnd = Math.min(fullBars.length - 1, clickedIdx);
                  setReplayEndIdx(clampedEnd);
                  handleStartReplayRef.current(curStart, clampedEnd);
                }
              }
            }
            return;
          }

          const hitId = drawingsPrimitive.findHitDrawingId(localX, localY, 8);
          setSelectedDrawingId(hitId);
        }
      }
    };

    const handleContextMenu = (event: MouseEvent) => {
      if (draftStartRef.current || activeToolRef.current !== "none") {
        event.preventDefault();
        if (draftStartRef.current) {
          draftStartRef.current = null;
          setDraftDrawing(null);
        } else {
          setActiveTool("none");
        }
      }
    };

    const resolveIdxFromTime = (t: Time | undefined): number | null => {
      if (t == null) return null;
      if (typeof t === "string" || typeof t === "number") {
        const hit = timeIndexMapRef.current.get(t);
        if (hit != null) return hit;
      } else if (typeof t === "object" && "year" in t) {
        const key = `${t.year}-${String(t.month).padStart(2, "0")}-${String(t.day).padStart(2, "0")}`;
        const hit = timeIndexMapRef.current.get(key);
        if (hit != null) return hit;
      }
      return null;
    };

    const handleMouseLeave = () => {
      lastCrosshairIdxRef.current = null;
      clearHoveredMa();
      const rPhase = replayPhaseRef.current;
      if (rPhase === "picking-start" || rPhase === "picking-end") {
        const startBar = replayFullBarsRef.current[replayStartIdxRef.current] ?? null;
        replayPrimitive.setState({
          phase: rPhase,
          hoverTime: null,
          hoverLabel: "",
          startTime: rPhase === "picking-end" && startBar ? (startBar.time as Time) : null,
          startLabel: rPhase === "picking-end" && startBar ? startBar.label : "",
          openLegs: [],
        });
      }
      if (syncedPinnedMsRef.current !== null) return;
      onSyncHoverMsRef.current(null);
    };

    let syncingCrosshair = false;
    chart.subscribeCrosshairMove((param) => {
      if (applyingHighlight) return;
      if (!param.point || param.point.x < 0 || param.point.y < 0) {
        lastCrosshairIdxRef.current = null;
        clearHoveredMa();
        if (!syncingCrosshair) {
          syncingCrosshair = true;
          diffChart?.clearCrosshairPosition();
          macdChart?.clearCrosshairPosition();
          syncingCrosshair = false;
        }
        if (syncedPinnedMsRef.current === null) {
          onSyncHoverMsRef.current(null);
        }
        return;
      }

      let idx = resolveIdxFromTime(param.time);
      if (idx == null && param.logical != null) {
        const rounded = Math.round(param.logical);
        if (rounded >= 0 && rounded < analysisRef.current.bars.length) {
          idx = rounded;
        }
      }
      lastCrosshairIdxRef.current = idx;

      // Live 60fps TradingView scissor preview during Bar Replay range picking
      const rPhase = replayPhaseRef.current;
      if (rPhase === "picking-start" || rPhase === "picking-end") {
        const fullBars = replayFullBarsRef.current;
        const hoverBar = idx != null ? fullBars[idx] : null;
        const startBar = fullBars[replayStartIdxRef.current] ?? null;
        replayPrimitive.setState({
          phase: rPhase,
          hoverTime: hoverBar ? (hoverBar.time as Time) : null,
          hoverLabel: hoverBar?.label ?? "",
          startTime: rPhase === "picking-end" && startBar ? (startBar.time as Time) : null,
          startLabel: rPhase === "picking-end" && startBar ? startBar.label : "",
          openLegs: [],
        });
      }

      // Detect mouse hovering over any visible EMA / MA line (interpolated pixel hit-test)
      const curAnalysis = analysisRef.current;
      const paneHeight = el.clientHeight;
      const paneWidth = el.clientWidth;
      if (
        idx != null &&
        activeToolRef.current === "none" &&
        editingDrag === null &&
        pointerDown === null &&
        param.point.y >= 0 &&
        param.point.y <= Math.max(0, paneHeight - 28)
      ) {
        const fracLogical = chart.timeScale().coordinateToLogical(param.point.x);
        if (
          fracLogical != null &&
          fracLogical >= -0.4 &&
          fracLogical <= curAnalysis.bars.length - 1 + 0.4
        ) {
          const i0 = Math.floor(fracLogical);
          const i1 = Math.ceil(fracLogical);
          const t = fracLogical - i0;
          const hits: HoveredMaItem[] = [];
          const HIT_PX = 8;

          for (const meta of MA_LINE_METAS) {
            if (meta.group === "ema" && !showEmaRef.current) continue;
            if (meta.group === "ma" && !showMaRef.current) continue;

            const seriesVals = curAnalysis[meta.key];
            const valAtIdx = seriesVals[idx];
            if (valAtIdx == null || !Number.isFinite(valAtIdx)) continue;

            let lineY: number | null = null;
            if (
              i0 >= 0 &&
              i1 < curAnalysis.bars.length &&
              seriesVals[i0] != null &&
              Number.isFinite(seriesVals[i0]) &&
              seriesVals[i1] != null &&
              Number.isFinite(seriesVals[i1])
            ) {
              const y0 = candleSeries.priceToCoordinate(seriesVals[i0]!);
              const y1 = candleSeries.priceToCoordinate(seriesVals[i1]!);
              if (y0 != null && y1 != null) {
                lineY = y0 + (y1 - y0) * t;
              }
            }
            if (lineY == null) {
              const directY = candleSeries.priceToCoordinate(valAtIdx);
              if (directY != null) lineY = directY;
            }
            if (lineY == null || !Number.isFinite(lineY)) continue;

            const dist = Math.abs(param.point.y - lineY);
            if (dist <= HIT_PX) {
              hits.push({
                key: meta.key,
                label: meta.label,
                price: valAtIdx,
                strokeColor: meta.strokeColor,
                textColor: meta.textColor,
                distance: dist,
              });
            }
          }

          if (hits.length > 0) {
            hits.sort((a, b) => a.distance - b.distance);
            setHighlightedMa(hits[0].key);
            hasHoveredMaTipRef.current = true;
            setHoveredMaTip({
              x: param.point.x,
              y: param.point.y,
              chartWidth: paneWidth,
              chartHeight: paneHeight,
              items: hits,
            });
          } else {
            clearHoveredMa();
          }
        } else {
          clearHoveredMa();
        }
      } else {
        clearHoveredMa();
      }

      if (!syncingCrosshair && (diffChart || macdChart)) {
        syncingCrosshair = true;
        const cur = analysisRef.current;
        if (diffChart && diffSeries) {
          if (idx != null && cur.bars[idx]) {
            const dv = cur.diff120[idx];
            if (dv != null && Number.isFinite(dv)) {
              diffChart.setCrosshairPosition(dv, cur.bars[idx].time as Time, diffSeries);
            } else {
              diffChart.clearCrosshairPosition();
            }
          } else {
            diffChart.clearCrosshairPosition();
          }
        }
        if (macdChart && macdLineSeries) {
          if (idx != null && cur.bars[idx]) {
            const mv = cur.macdLine[idx];
            if (mv != null && Number.isFinite(mv)) {
              macdChart.setCrosshairPosition(mv, cur.bars[idx].time as Time, macdLineSeries);
            } else {
              macdChart.clearCrosshairPosition();
            }
          } else {
            macdChart.clearCrosshairPosition();
          }
        }
        syncingCrosshair = false;
      }

      if (syncedPinnedMsRef.current !== null) return;

      const cur = analysisRef.current;
      if (idx != null && cur.bars[idx]) {
        onSyncHoverMsRef.current(barToSyncMs(cur.bars[idx], cur.timeframe));
      } else {
        onSyncHoverMsRef.current(null);
      }
    });

    const syncFromSubChartCrosshair = (
      source: "diff" | "macd",
      param: Parameters<Parameters<IChartApi["subscribeCrosshairMove"]>[0]>[0],
    ) => {
      if (syncingCrosshair) return;
      if (!param.point || param.point.x < 0 || param.point.y < 0) {
        syncingCrosshair = true;
        chart.clearCrosshairPosition();
        if (source !== "diff") diffChart?.clearCrosshairPosition();
        if (source !== "macd") macdChart?.clearCrosshairPosition();
        syncingCrosshair = false;
        if (syncedPinnedMsRef.current === null) onSyncHoverMsRef.current(null);
        return;
      }
      let idx = resolveIdxFromTime(param.time);
      if (idx == null && param.logical != null) {
        const rounded = Math.round(param.logical);
        if (rounded >= 0 && rounded < analysisRef.current.bars.length) idx = rounded;
      }
      const cur = analysisRef.current;
      if (idx != null && cur.bars[idx]) {
        syncingCrosshair = true;
        chart.setCrosshairPosition(cur.bars[idx].c, cur.bars[idx].time as Time, candleSeries);
        if (source !== "diff" && diffChart && diffSeries) {
          const dv = cur.diff120[idx];
          if (dv != null && Number.isFinite(dv)) {
            diffChart.setCrosshairPosition(dv, cur.bars[idx].time as Time, diffSeries);
          } else {
            diffChart.clearCrosshairPosition();
          }
        }
        if (source !== "macd" && macdChart && macdLineSeries) {
          const mv = cur.macdLine[idx];
          if (mv != null && Number.isFinite(mv)) {
            macdChart.setCrosshairPosition(mv, cur.bars[idx].time as Time, macdLineSeries);
          } else {
            macdChart.clearCrosshairPosition();
          }
        }
        syncingCrosshair = false;
        if (syncedPinnedMsRef.current === null) {
          onSyncHoverMsRef.current(barToSyncMs(cur.bars[idx], cur.timeframe));
        }
      }
    };

    diffChart?.subscribeCrosshairMove((param) => syncFromSubChartCrosshair("diff", param));
    macdChart?.subscribeCrosshairMove((param) => syncFromSubChartCrosshair("macd", param));

    const handleDblClick = (event: MouseEvent) => {
      if (
        activeToolRef.current !== "none" ||
        replayPhaseRef.current === "picking-start" ||
        replayPhaseRef.current === "picking-end"
      ) {
        return;
      }
      if (wasDrag) {
        wasDrag = false;
        return;
      }
      const cur = analysisRef.current;
      const rect = el.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const logical = chart.timeScale().coordinateToLogical(x);
      let targetIdx: number | null = lastCrosshairIdxRef.current;
      if (targetIdx == null && logical != null) {
        const rounded = Math.round(logical);
        if (rounded >= 0 && rounded < cur.bars.length) {
          targetIdx = rounded;
        }
      }
      const clickedBlank =
        targetIdx == null ||
        (logical != null && (logical < -0.5 || logical > cur.bars.length - 0.5));

      if (syncedPinnedMsRef.current !== null) {
        const currentPinnedIdx = findBarIndexForSyncMs(cur.bars, syncedPinnedMsRef.current);
        if (clickedBlank || targetIdx === currentPinnedIdx) {
          onSyncPinMsRef.current(null);
          onSyncHoverMsRef.current(clickedBlank || targetIdx == null ? null : barToSyncMs(cur.bars[targetIdx], cur.timeframe));
          return;
        }
      }

      if (clickedBlank || targetIdx == null || !cur.bars[targetIdx]) return;
      onSyncPinMsRef.current(barToSyncMs(cur.bars[targetIdx], cur.timeframe));
    };

    el.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    el.addEventListener("mouseleave", handleMouseLeave);
    el.addEventListener("dblclick", handleDblClick);
    el.addEventListener("contextmenu", handleContextMenu);

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const width = Math.floor(entry.contentRect.width);
        const height = Math.floor(entry.contentRect.height);
        if (width > 0 && height > 0) {
          chart.applyOptions({ width, height });
          diffChart?.applyOptions({ width, height: diffChartHeight });
          macdChart?.applyOptions({ width, height: macdChartHeight });
        }
      }
    });
    observer.observe(el);

    return () => {
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(handleVisibleRangeChange);
      diffChart?.timeScale().unsubscribeVisibleLogicalRangeChange(handleDiffVisibleRangeChange);
      macdChart?.timeScale().unsubscribeVisibleLogicalRangeChange(handleMacdVisibleRangeChange);
      el.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      el.removeEventListener("mouseleave", handleMouseLeave);
      el.removeEventListener("dblclick", handleDblClick);
      el.removeEventListener("contextmenu", handleContextMenu);
      observer.disconnect();
      diffChart?.remove();
      macdChart?.remove();
      chart.remove();
      chartRef.current = null;
      diffChartRef.current = null;
      macdChartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      diffSeriesRef.current = null;
      macdHistSeriesRef.current = null;
      macdLineSeriesRef.current = null;
      macdSignalSeriesRef.current = null;
      maSeriesRefs.current = [];
      emaSeriesRefs.current = [];
      maLineMapRef.current = null;
      markersApiRef.current = null;
      primitiveRef.current = null;
      vrvpPrimitiveRef.current = null;
      drawingsPrimitiveRef.current = null;
      replayPrimitiveRef.current = null;
      projSeriesRef.current = {};
      sniperLinesRef.current = [];
      hasHoveredMaTipRef.current = false;
      setHoveredMaTip(null);
    };
    // Intentionally omit displayAnalysis, tocEnabled, showEma, showMa, rayVisibility, seriesMarkers, subChartOrder
    // so replay stepping, indicator toggles & sub-chart position swap update strictly in-place with zero flicker.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [analysis, chartHeight, diffChartHeight, effectiveShowDiff120, isFocused, isIntraday, macdChartHeight, showMacd]);

  // Zero-flicker in-place sync for Candles, Volume, 6 MA/EMA lines, DIFF(120), Markers & Replay Viewport!
  useEffect(() => {
    const candleSeries = candleSeriesRef.current;
    const chart = chartRef.current;
    if (!candleSeries || !chart || displayAnalysis.bars.length === 0) return;

    candleSeries.setData(buildCandleData(tocEnabled));
    volumeSeriesRef.current?.setData(buildVolumeData());

    const lineMap = maLineMapRef.current;
    if (lineMap) {
      const syncLine = (key: MaLineKey, values: Array<number | null>) => {
        const data: Array<{ time: Time; value: number }> = [];
        for (let i = 0; i < displayAnalysis.bars.length; i += 1) {
          const v = values[i];
          if (v != null && Number.isFinite(v)) {
            data.push({ time: displayAnalysis.bars[i].time as Time, value: v });
          }
        }
        lineMap[key].setData(data);
      };
      syncLine("ma120", displayAnalysis.ma120);
      syncLine("ma60", displayAnalysis.ma60);
      syncLine("ma20", displayAnalysis.ma20);
      syncLine("ema120", displayAnalysis.ema120);
      syncLine("ema60", displayAnalysis.ema60);
      syncLine("ema20", displayAnalysis.ema20);
    }

    diffSeriesRef.current?.setData(buildDiffData());
    if (macdHistSeriesRef.current && macdLineSeriesRef.current && macdSignalSeriesRef.current) {
      const m = buildMacdData();
      macdHistSeriesRef.current.setData(m.histData);
      macdLineSeriesRef.current.setData(m.macdData);
      macdSignalSeriesRef.current.setData(m.signalData);
    }
    markersApiRef.current?.setMarkers(seriesMarkers);

    // Smart viewport positioning on Replay start / wave switch / step / exit (never resets user's custom zoom mid-replay!)
    const prevPhase = prevReplayPhaseRef.current;
    const prevIdx = prevReplayIdxRef.current;
    const jumpedToNewWave = prevIdx >= 0 && Math.abs(replayIdx - prevIdx) > 5;

    if (replayPhase === "playing" && (prevPhase !== "playing" || jumpedToNewWave)) {
      const lookback = isFocused ? 72 : 54;
      const targetRange = {
        from: Math.max(0, replayIdx - lookback),
        to: replayIdx + 12,
      } as LogicalRange;
      chart.timeScale().setVisibleLogicalRange(targetRange);
      diffChartRef.current?.timeScale().setVisibleLogicalRange(targetRange);
      macdChartRef.current?.timeScale().setVisibleLogicalRange(targetRange);
    } else if (replayPhase === "playing" && prevIdx >= 0 && replayIdx !== prevIdx) {
      const curRange = chart.timeScale().getVisibleLogicalRange();
      if (curRange) {
        const delta = replayIdx - prevIdx;
        if (delta > 0 && curRange.to < replayIdx + 5) {
          const nextRange = {
            from: curRange.from + delta,
            to: Math.max(curRange.to + delta, replayIdx + 6),
          } as LogicalRange;
          chart.timeScale().setVisibleLogicalRange(nextRange);
          diffChartRef.current?.timeScale().setVisibleLogicalRange(nextRange);
          macdChartRef.current?.timeScale().setVisibleLogicalRange(nextRange);
        }
      }
    } else if (replayPhase === "idle" && prevPhase === "playing") {
      const fullLen = analysis.bars.length;
      const restoreRange = {
        from: Math.max(0, fullLen - (isFocused ? 105 : 82)),
        to: fullLen + 6,
      } as LogicalRange;
      chart.timeScale().setVisibleLogicalRange(restoreRange);
      diffChartRef.current?.timeScale().setVisibleLogicalRange(restoreRange);
      macdChartRef.current?.timeScale().setVisibleLogicalRange(restoreRange);
    }

    prevReplayPhaseRef.current = replayPhase;
    prevReplayIdxRef.current = replayPhase === "playing" ? replayIdx : -1;
    vrvpPrimitiveRef.current?.updateAllViews();
  }, [
    analysis.bars.length,
    buildCandleData,
    buildDiffData,
    buildMacdData,
    buildVolumeData,
    displayAnalysis,
    isFocused,
    replayIdx,
    replayPhase,
    seriesMarkers,
    tocEnabled,
  ]);

  // Sync ReplayOverlayPrimitive (picking scissor markers + simultaneous long/short open cost lines)
  useEffect(() => {
    const rp = replayPrimitiveRef.current;
    if (!rp) return;
    const startBar = analysis.bars[replayStartIdx] ?? null;
    const openLegs: ReplayOverlayOpenLeg[] = [];
    if (replayPhase === "playing") {
      if (openPositions.long) {
        openLegs.push({
          side: "long",
          entryPrice: openPositions.long.entryPrice,
          returnPct: replayStats.longOpenReturnPct,
        });
      }
      if (openPositions.short) {
        openLegs.push({
          side: "short",
          entryPrice: openPositions.short.entryPrice,
          returnPct: replayStats.shortOpenReturnPct,
        });
      }
    }
    rp.setState({
      phase: replayPhase,
      hoverTime: null,
      hoverLabel: "",
      startTime: replayPhase === "picking-end" && startBar ? (startBar.time as Time) : null,
      startLabel: replayPhase === "picking-end" && startBar ? startBar.label : "",
      openLegs,
    });
  }, [
    analysis.bars,
    openPositions.long,
    openPositions.short,
    replayPhase,
    replayStartIdx,
    replayStats.longOpenReturnPct,
    replayStats.shortOpenReturnPct,
  ]);

  // Toggle Volume overlay visibility & bottom headroom in-place without recreating chart
  useEffect(() => {
    volumeSeriesRef.current?.applyOptions({ visible: showVolume });
    chartRef.current?.priceScale("right").applyOptions({
      scaleMargins: { top: 0.05, bottom: showVolume ? 0.14 : 0.07 },
    });
  }, [showVolume]);

  // Toggle EMA / MA lines in-place without recreating chart
  useEffect(() => {
    for (const line of emaSeriesRefs.current) {
      line.applyOptions({ visible: showEma, lineWidth: 1 });
    }
    if (!showEma) {
      if (highlightedMaKeyRef.current?.startsWith("ema")) {
        highlightedMaKeyRef.current = null;
      }
      if (hasHoveredMaTipRef.current) {
        hasHoveredMaTipRef.current = false;
        setHoveredMaTip(null);
      }
    }
  }, [showEma]);

  useEffect(() => {
    for (const line of maSeriesRefs.current) {
      line.applyOptions({ visible: showMa, lineWidth: 1 });
    }
    if (!showMa) {
      if (highlightedMaKeyRef.current?.startsWith("ma")) {
        highlightedMaKeyRef.current = null;
      }
      if (hasHoveredMaTipRef.current) {
        hasHoveredMaTipRef.current = false;
        setHoveredMaTip(null);
      }
    }
  }, [showMa]);

  // Update VRVP 筹码峰 in-place without recreating chart
  useEffect(() => {
    vrvpPrimitiveRef.current?.setConfig({
      bars: displayAnalysis.bars,
      ltfBars: displayLtfBars,
      timeframe: displayAnalysis.timeframe,
      visible: showVrvp,
      options: {
        ...DEFAULT_VRVP_OPTIONS,
        placement: vrvpPlacement,
        showVaLines: vrvpShowVaLines,
      },
    });
  }, [displayAnalysis.bars, displayAnalysis.timeframe, displayLtfBars, showVrvp, vrvpPlacement, vrvpShowVaLines]);

  // Sync drawings primitive state and disable drag-pan while drawing
  useEffect(() => {
    drawingsPrimitiveRef.current?.setState({
      drawings,
      draft: draftDrawing,
      selectedId: selectedDrawingId,
    });
  }, [drawings, draftDrawing, selectedDrawingId]);

  useEffect(() => {
    chartRef.current?.applyOptions({
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: activeTool === "none",
        horzTouchDrag: activeTool === "none",
        vertTouchDrag: false,
      },
    });
  }, [activeTool]);

  // Update synchronized DeductionPrimitive in-place across all 4 charts!
  useEffect(() => {
    if (!primitiveRef.current || activeIdx < 0) return;
    primitiveRef.current.setState({
      snapshot: computeDeductionAt(displayAnalysis.bars, displayAnalysis.ma20, displayAnalysis.ema20, activeIdx),
      pinned: isPinned,
      rayVisibility,
      twoB: displayAnalysis.activeTwoB,
      showTwoBHighlight,
      zones,
      showZones,
    });
  }, [activeIdx, displayAnalysis.activeTwoB, displayAnalysis.bars, displayAnalysis.ema20, displayAnalysis.ma20, isPinned, rayVisibility, showTwoBHighlight, showZones, zones]);

  // Projection mode: dashed future MA20 paths + sniper/stop price lines
  useEffect(() => {
    const series = projSeriesRef.current;
    const bars = displayAnalysis.bars;
    const clear = () => {
      for (const s of Object.values(series)) s?.setData([]);
      for (const s of Object.values(series)) s?.applyOptions({ visible: false });
    };
    if (!projectionMode || bars.length < 20) {
      clear();
      sniperLinesRef.current.forEach(({ series, line }) => series.removePriceLine(line));
      sniperLinesRef.current = [];
      markersApiRef.current?.setMarkers(seriesMarkers);
      return;
    }
    const result = computeProjection(
      bars,
      displayAnalysis.ma20,
      displayAnalysis.ma60,
      displayAnalysis.ma120,
      displayAnalysis.timeframe,
    );
    if (!result) {
      clear();
      return;
    }
    const last = bars[bars.length - 1];
    const futureTime = (offset: number): Time => {
      if (typeof last.time === "string") {
        const d = new Date(`${last.time}T00:00:00Z`);
        const days = displayAnalysis.timeframe === "1wk" ? offset * 7 : offset;
        d.setUTCDate(d.getUTCDate() + days);
        return d.toISOString().slice(0, 10);
      }
      const step = displayAnalysis.timeframe === "60m" ? 3600 : displayAnalysis.timeframe === "15m" ? 900 : 86400;
      return ((last.time as number) + offset * step) as Time;
    };
    const flags: Record<ProjectionScenario, boolean> = {
      flat: showFlat,
      mildUp: showMildUp,
      mildDown: showMildDown,
    };
    (["flat", "mildUp", "mildDown"] as const).forEach((key) => {
      const path = result.paths[key];
      const on = flags[key];
      (
        [
          ["20", path.ma20],
          ["60", path.ma60],
          ["120", path.ma120],
        ] as const
      ).forEach(([period, values]) => {
        const s = series[`${key}-${period}`];
        if (!s) return;
        const limit = period === "20" ? result.ma20Reliable : values.length;
        const data = values.slice(0, limit + 1).map((value, i) => ({ time: i === 0 ? (last.time as Time) : futureTime(i), value }));
        s.setData(data);
        s.applyOptions({ visible: on });
      });
    });
    const candle = candleSeriesRef.current;
    sniperLinesRef.current.forEach(({ series, line }) => series.removePriceLine(line));
    sniperLinesRef.current = [];
    if (candle) {
      for (const c of result.crosses) {
        const fast = c.pair === "20/60" ? result.paths.flat.ma20 : result.paths.flat.ma60;
        const price = fast[c.inDays];
        if (price == null) continue;
        sniperLinesRef.current.push({
          series: candle,
          line: candle.createPriceLine({
            price,
            color: c.direction === "up" ? "#15803D" : "#B91C1C",
            lineWidth: 2,
            lineStyle: LineStyle.Solid,
            axisLabelVisible: true,
            title: `${c.pair} ${c.direction === "up" ? "上穿" : "下穿"} ${c.inDays}根`,
          }),
        });
      }
      markersApiRef.current?.setMarkers(seriesMarkers);
    }
  }, [projectionMode, showFlat, showMildUp, showMildDown, displayAnalysis, seriesMarkers]);


  const refBar = activeIdx >= 0 ? displayAnalysis.bars[activeIdx] : null;
  const refToc = activeIdx >= 0 ? displayAnalysis.toc[activeIdx] : null;
  const latestTocExplanation = useMemo(
    () => explainTocAt(displayAnalysis, displayAnalysis.summary.refIdx),
    [displayAnalysis],
  );
  const activeTocExplanation = useMemo(
    () => (activeIdx >= 0 ? explainTocAt(displayAnalysis, activeIdx) : latestTocExplanation),
    [activeIdx, displayAnalysis, latestTocExplanation],
  );
  const refEma20 = activeIdx >= 0 ? displayAnalysis.ema20[activeIdx] : null;
  const refEma60 = activeIdx >= 0 ? displayAnalysis.ema60[activeIdx] : null;
  const refEma120 = activeIdx >= 0 ? displayAnalysis.ema120[activeIdx] : null;
  const refMa20 = activeIdx >= 0 ? displayAnalysis.ma20[activeIdx] : null;
  const refMa60 = activeIdx >= 0 ? displayAnalysis.ma60[activeIdx] : null;
  const refMa120 = activeIdx >= 0 ? displayAnalysis.ma120[activeIdx] : null;
  const refDiff120 = activeIdx >= 0 ? displayAnalysis.diff120[activeIdx] : null;
  const refMacd = activeIdx >= 0 ? displayAnalysis.macdLine[activeIdx] : null;
  const refSignal = activeIdx >= 0 ? displayAnalysis.signalLine[activeIdx] : null;
  const refMacdHist =
    refMacd != null && refSignal != null && Number.isFinite(refMacd) && Number.isFinite(refSignal)
      ? refMacd - refSignal
      : null;
  const summary = displayAnalysis.summary;

  const anyRayVisible = rayVisibility.r20 || rayVisibility.r60 || rayVisibility.r120;
  const supportsTwoB = analysis.timeframe !== "15m";
  const supportsDiff120 = !isIntraday;
  const resZone = zones.find((z) => z.role === "压力") ?? null;
  const supZone = zones.find((z) => z.role === "支撑") ?? null;

  const activeIndicatorCount = [
    tocEnabled,
    showEma,
    showMa,
    anyRayVisible,
    showZones && zones.length > 0,
    ...(supportsTwoB ? [showTwoBHighlight] : []),
    showVrvp,
    showVolume,
    ...(supportsDiff120 ? [showDiff120] : []),
    showMacd,
  ].filter(Boolean).length;
  const totalIndicatorCount = 8 + (supportsTwoB ? 1 : 0) + (supportsDiff120 ? 1 : 0);

  const stopChartPointer = (e: SyntheticEvent) => {
    e.stopPropagation();
  };

  return (
    <section
      ref={sectionRef}
      className={
        isFullscreen
          ? "fixed inset-0 z-50 flex h-screen w-screen flex-col bg-white"
          : "flex flex-col rounded-2xl border border-[#E6E1D6] bg-white shadow-[0_6px_22px_rgba(20,20,19,0.03)]"
      }
    >
      {/* Fixed-height Card Header (never reflows on hover -> zero vertical jitter) */}
      <div
        className={`flex h-11 items-center justify-between gap-2 border-b border-[#EFECE4] bg-[#FAF9F5]/80 px-4 ${
          isFullscreen ? "" : "rounded-t-2xl"
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          {isFullscreen ? (
            <span className="shrink-0 rounded-md bg-[#141413] px-2 py-0.5 text-xs font-bold tracking-wide text-white">
              {ticker}
            </span>
          ) : null}
          <span className="shrink-0 text-sm font-bold text-[#141413]">
            {TIMEFRAME_LABELS[analysis.timeframe]}
          </span>
          <TocScoreBadge explanation={latestTocExplanation} prefix="TOC" align="left" />
          {summary.isWeeklyClusterSuper ? (
            <span className="truncate rounded-full border border-[#F59E0B] bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-bold text-[#92400E]">
              周线均线密集 · 翻倍前兆
            </span>
          ) : summary.isClustered ? (
            <span className="shrink-0 rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-semibold text-[#B45309]">
              均线密集
            </span>
          ) : null}
          {summary.divergenceLevel ? (
            <span
              className={`hidden shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold sm:inline-flex ${
                summary.divergenceLevel.includes("走强")
                  ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#15803D]"
                  : "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
              }`}
            >
              {summary.divergenceLevel}
            </span>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {isPinned && activeDeduction ? (
            <div className="flex items-center gap-1.5 rounded-full border border-[#C6613F]/35 bg-[#FDF4F0] px-2 py-0.5 text-[11px] font-semibold text-[#C6613F]">
              <span className="max-w-[11rem] truncate tabular-nums">已锁定 · {activeDeduction.refLabel}</span>
              <button
                type="button"
                onClick={() => onSyncPinMs(null)}
                title="点击或按 ESC 取消锁定"
                className="rounded-full bg-[#C6613F] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white transition-opacity hover:opacity-90"
              >
                取消锁定
              </button>
            </div>
          ) : (
            <span className="hidden text-[11px] text-[#8A8377] md:inline">
              双击锁定 · 4图联动
            </span>
          )}
          <button
            type="button"
            onClick={() => setProjectionMode((v) => !v)}
            title="切换到推演模式：三条虚线情景、交叉点、拐头预警"
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
              projectionMode
                ? "border-[#7E22CE] bg-[#7E22CE] text-white hover:opacity-90"
                : "border-[#E6E1D6] bg-white text-[#141413] hover:border-[#7E22CE]/50 hover:text-[#7E22CE]"
            }`}
          >
            {projectionMode ? "推演中" : "推演模式"}
          </button>
          <button
            type="button"
            disabled={analysis.bars.length < 10}
            onClick={handleRandomReplayNow}
            title="随机抽取该股 150~500 根且至少包含一个上涨与一个下跌波段的 K 线立即回放"
            className="inline-flex items-center gap-1 rounded-lg border border-[#E6E1D6] bg-white px-2.5 py-1 text-xs font-semibold text-[#141413] transition-colors hover:border-[#C6613F]/50 hover:text-[#C6613F] disabled:opacity-40"
          >
            <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
              <path
                d="M2.5 5h2.2l5.6 6h3.2M11.8 9.2L13.5 11l-1.7 1.8M2.5 11h2.2l1.8-2M9.5 6.8l.8-.8h3.2M11.8 4.2L13.5 6l-1.7 1.8"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>随机回放</span>
          </button>
          <button
            type="button"
            disabled={analysis.bars.length < 5}
            onClick={handleToggleReplayButton}
            title="TradingView 风格 K 线回放复盘训练（自由选择波段 + 逐根回放 + 模拟交易收益率统计）"
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-40 ${
              replayPhase !== "idle"
                ? "border-[#C6613F] bg-[#C6613F] text-white hover:opacity-90"
                : "border-[#E6E1D6] bg-white text-[#141413] hover:border-[#C6613F]/50 hover:text-[#C6613F]"
            }`}
          >
            <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
              <path
                d="M7.5 3.5L3 8l4.5 4.5M12.5 3.5L8 8l4.5 4.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>{replayPhase !== "idle" ? "回放中" : "K线回放"}</span>
          </button>
          <button
            type="button"
            onClick={() => setHistoryModalOpen(true)}
            title="查看近 90 天训练记录、买卖流水与双均线+MACD系统复盘总结"
            className="inline-flex items-center gap-1 rounded-lg border border-[#E6E1D6] bg-white px-2.5 py-1 text-xs font-semibold text-[#141413] transition-colors hover:border-[#C6613F]/50 hover:text-[#C6613F]"
          >
            <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
              <circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
              <path
                d="M8 5v3.2l2.1 1.4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>历史</span>
            {historySessions.length > 0 ? (
              <span className="rounded bg-[#FAF9F5] px-1 py-0.5 text-[10px] font-bold tabular-nums text-[#C6613F]">
                {historySessions.length}
              </span>
            ) : null}
          </button>
          {!isFullscreen ? (
            <button
              type="button"
              onClick={onToggleFocus}
              className="inline-flex items-center rounded-lg border border-[#E6E1D6] bg-white px-2.5 py-1 text-xs font-medium text-[#141413] transition-colors hover:border-[#C6613F]/50 hover:text-[#C6613F]"
            >
              {isFocused ? "返回并列" : "单图放大"}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            title={isFullscreen ? "退出全屏（ESC）" : "铺满整个电脑屏幕查看 K 线图"}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
              isFullscreen
                ? "border-[#141413] bg-[#141413] text-white hover:opacity-90"
                : "border-[#E6E1D6] bg-white text-[#141413] hover:border-[#C6613F]/50 hover:text-[#C6613F]"
            }`}
          >
            {isFullscreen ? (
              <>
                <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
                  <path
                    d="M6 2.5V6H2.5M13.5 6H10V2.5M10 13.5V10h3.5M2.5 10H6v3.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>退出全屏</span>
              </>
            ) : (
              <>
                <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
                  <path
                    d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>全屏</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* TradingView-style Bar Replay Setup / Playback & Return Tracking Bar */}
      <DualMaReplayBar
        bars={analysis.bars}
        phase={replayPhase}
        startIdx={replayStartIdx}
        endIdx={replayEndIdx}
        currentIdx={replayIdx}
        isAutoPlaying={isAutoPlaying}
        speed={replaySpeed}
        openPositions={openPositions}
        closedTrades={closedTrades}
        stats={replayStats}
        onPickModeChange={(next) => setReplayPhase(next)}
        onChangeStartIdx={(idx) => {
          const { startIdx, endIdx } = clampReplayRange(analysis.bars.length, idx, replayEndIdx);
          setReplayStartIdx(startIdx);
          setReplayEndIdx(endIdx);
          setReplayIdx(startIdx);
        }}
        onChangeEndIdx={(idx) => {
          const { startIdx, endIdx } = clampReplayRange(analysis.bars.length, replayStartIdx, idx);
          setReplayStartIdx(startIdx);
          setReplayEndIdx(endIdx);
        }}
        onQuickRange={handleQuickRange}
        onRandomRange={handleRandomRange}
        onRandomReplayNow={handleRandomReplayNow}
        onStartPlaying={() => handleStartReplay(undefined, undefined, replayMode)}
        onStepPrev={handleStepPrev}
        onStepNext={handleStepNext}
        onToggleAutoPlay={() => setIsAutoPlaying((v) => !v)}
        onChangeSpeed={setReplaySpeed}
        onOpenPosition={handleOpenReplayPosition}
        onClosePosition={handleCloseReplayPosition}
        onOpenSummary={() => {
          persistCurrentReplaySession();
          setSummaryModalOpen(true);
        }}
        onOpenHistory={() => setHistoryModalOpen(true)}
        historyCount={historySessions.length}
        onRequestExit={handleRequestExitReplay}
      />

      {projectionMode ? (
        <ProjectionPanel
          analysis={displayAnalysis}
          showFlat={showFlat}
          showMildUp={showMildUp}
          showMildDown={showMildDown}
          onToggleFlat={() => setShowFlat((v) => !v)}
          onToggleMildUp={() => setShowMildUp((v) => !v)}
          onToggleMildDown={() => setShowMildDown((v) => !v)}
        />
      ) : null}

      {/* Structured Dual-MA / MACD / DIFF(120) Status Strip + Interactive Drawing Toolbar */}
      {(() => {
        const statusIdx = activeIdx >= 0 ? activeIdx : summary.refIdx;
        const rawSpread = statusIdx >= 0 ? (displayAnalysis.maSpread[statusIdx] ?? null) : null;
        const spreadPct = rawSpread != null ? rawSpread * 100 : null;
        const isClusterNow = statusIdx >= 0 ? Boolean(displayAnalysis.clustered[statusIdx]) : false;

        // 1. 均线排列 (多头排列 / 空头排列 / 偏多缠绕 / 偏空缠绕 / 均线缠绕)
        let alignmentBadge: { text: string; cls: string; title: string } | null = null;
        if (refEma20 != null && refEma60 != null) {
          if (refEma120 != null && refEma20 > refEma60 && refEma60 > refEma120) {
            const full6 = refMa20 != null && refMa60 != null && refMa120 != null && refMa20 > refMa60 && refMa60 > refMa120;
            alignmentBadge = {
              text: full6 ? "均线多头排列" : "多头排列(EMA)",
              cls: "border-[#A7F3D0] bg-[#ECFDF5] text-[#15803D]",
              title: "EMA20 > EMA60 > EMA120，均线呈多头排列",
            };
          } else if (refEma120 != null && refEma20 < refEma60 && refEma60 < refEma120) {
            const full6 = refMa20 != null && refMa60 != null && refMa120 != null && refMa20 < refMa60 && refMa60 < refMa120;
            alignmentBadge = {
              text: full6 ? "均线空头排列" : "空头排列(EMA)",
              cls: "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]",
              title: "EMA20 < EMA60 < EMA120，均线呈空头排列",
            };
          } else if (refEma20 > refEma60) {
            alignmentBadge = {
              text: "均线偏多缠绕",
              cls: "border-[#D1FAE5] bg-[#F0FDF4] text-[#166534]",
              title: "EMA20 > EMA60，但尚未形成完整三线多头排列",
            };
          } else if (refEma20 < refEma60) {
            alignmentBadge = {
              text: "均线偏空缠绕",
              cls: "border-[#FECDD3] bg-[#FFF1F2] text-[#9F1239]",
              title: "EMA20 < EMA60，但尚未形成完整三线空头排列",
            };
          } else {
            alignmentBadge = {
              text: "均线缠绕",
              cls: "border-[#E6E1D6] bg-white text-[#6B665C]",
              title: "短期与中期均线粘合缠绕，方向未明",
            };
          }
        }

        // 2. MACD 状态（严格按用户规则：双线零轴上多头进攻、双线零轴下空头防御、一正一负趋势未定、零轴上死叉勿轻卖）
        let macdBadge: { text: string; cls: string; title: string } | null = null;
        if (refMacd != null && refSignal != null) {
          let recentGolden = false;
          let recentDeath = false;
          for (let k = Math.max(1, statusIdx - 2); k <= statusIdx; k += 1) {
            const m0 = displayAnalysis.macdLine[k - 1];
            const s0 = displayAnalysis.signalLine[k - 1];
            const m1 = displayAnalysis.macdLine[k];
            const s1 = displayAnalysis.signalLine[k];
            if (m0 != null && s0 != null && m1 != null && s1 != null) {
              if (m0 <= s0 && m1 > s1) recentGolden = true;
              if (m0 >= s0 && m1 < s1) recentDeath = true;
            }
          }
          const fastAbove = refMacd > refSignal;
          if (refMacd > 0 && refSignal > 0) {
            macdBadge = fastAbove
              ? {
                  text: recentGolden ? "MACD 零轴上金叉·进攻" : "MACD 零轴上多头·进攻",
                  cls: "border-[#A7F3D0] bg-[#ECFDF5] text-[#15803D]",
                  title: `DIF(${refMacd.toFixed(2)}) 与 DEA(${refSignal.toFixed(2)}) 均为正，强势多头进攻思维`,
                }
              : {
                  text: "MACD 零轴上死叉·勿轻卖",
                  cls: "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]",
                  title: `DIF(${refMacd.toFixed(2)}) 与 DEA(${refSignal.toFixed(2)}) 均在零轴上方，大趋势仍上涨，死叉多为短期防御回调`,
                };
          } else if (refMacd < 0 && refSignal < 0) {
            macdBadge = !fastAbove
              ? {
                  text: recentDeath ? "MACD 零轴下死叉·防御" : "MACD 零轴下空头·防御",
                  cls: "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]",
                  title: `DIF(${refMacd.toFixed(2)}) 与 DEA(${refSignal.toFixed(2)}) 均为负，弱势空头防御思维`,
                }
              : {
                  text: "MACD 零轴下金叉·防御反弹",
                  cls: "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]",
                  title: `DIF(${refMacd.toFixed(2)}) 与 DEA(${refSignal.toFixed(2)}) 均在零轴下方，大趋势偏弱，短期金叉按反弹防御对待`,
                };
          } else {
            macdBadge = {
              text: "MACD 一正一负·趋势未定",
              cls: "border-[#E6E1D6] bg-white text-[#6B665C]",
              title: `DIF(${refMacd.toFixed(2)}) 与 DEA(${refSignal.toFixed(2)}) 一正一负，趋势未定，不可作为大趋势参考`,
            };
          }
        }

        // 3. DIFF(120) 状态（日K / 周K）
        let diffBadge: { text: string; cls: string; title: string } | null = null;
        if (supportsDiff120 && refDiff120 != null) {
          const valStr = `${refDiff120 >= 0 ? "+" : ""}${refDiff120.toFixed(1)}%`;
          if (refDiff120 <= -50) {
            diffBadge = {
              text: `DIFF120 ${valStr} 严重超跌`,
              cls: "border-[#F5C2B0] bg-[#FDF4F0] text-[#C6613F]",
              title: "收盘价大幅低于 MA120（<=-50%），处于极端超跌区间",
            };
          } else if (refDiff120 <= -25) {
            diffBadge = {
              text: `DIFF120 ${valStr} 偏低`,
              cls: "border-[#BAE6FD] bg-[#F0F9FF] text-[#0369A1]",
              title: "收盘价明显低于 MA120，偏离度偏低",
            };
          } else if (refDiff120 >= 50) {
            diffBadge = {
              text: `DIFF120 ${valStr} 严重超买`,
              cls: "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]",
              title: "收盘价大幅高于 MA120（>=+50%），注意高位均值回归风险",
            };
          } else if (refDiff120 >= 25) {
            diffBadge = {
              text: `DIFF120 ${valStr} 偏高`,
              cls: "border-[#FDE68A] bg-[#FFFDF2] text-[#B45309]",
              title: "收盘价明显高于 MA120，短期乖离偏高",
            };
          } else {
            diffBadge = {
              text: `DIFF120 ${valStr} 正常`,
              cls: "border-[#E6E1D6] bg-white text-[#524E46]",
              title: "收盘价相对 MA120 处于正常波动区间",
            };
          }
        }

        const rgb = hexToRgb(drawColor);
        return (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2EFE8] bg-[#FAF9F5]/45 px-4 py-1.5">
            <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
              {isClusterNow ? (
                <span
                  title={
                    spreadPct != null
                      ? `三均线(MA20/60/120)离散度 ${spreadPct.toFixed(2)}% <= 2.5%，处于均线密集区间`
                      : "三均线(MA20/60/120)处于均线密集区间"
                  }
                  className="rounded-md border border-[#F59E0B] bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-semibold leading-tight text-[#92400E]"
                >
                  {analysis.timeframe === "1wk" ? "周线均线密集" : "均线密集"}
                  {spreadPct != null ? ` ${spreadPct.toFixed(1)}%` : ""}
                </span>
              ) : null}
              {alignmentBadge ? (
                <span
                  title={alignmentBadge.title}
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold leading-tight ${alignmentBadge.cls}`}
                >
                  {alignmentBadge.text}
                </span>
              ) : null}
              {macdBadge ? (
                <span
                  title={macdBadge.title}
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold leading-tight ${macdBadge.cls}`}
                >
                  {macdBadge.text}
                </span>
              ) : null}
              {diffBadge ? (
                <span
                  title={diffBadge.title}
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold leading-tight ${diffBadge.cls}`}
                >
                  {diffBadge.text}
                </span>
              ) : null}
              {showZones && resZone ? (
                <span className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-semibold leading-tight tabular-nums text-[#BE123C]">
                  压力 {resZone.lowText}–{resZone.highText}
                  {resZone.strength ? `（${resZone.strength}）` : ""}
                </span>
              ) : null}
              {showZones && supZone ? (
                <span className="rounded-md border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-semibold leading-tight tabular-nums text-[#047857]">
                  支撑 {supZone.lowText}–{supZone.highText}
                  {supZone.strength ? `（${supZone.strength}）` : ""}
                </span>
              ) : null}
            </div>

            {/* Compact Drawing Toolbar: Solid/Dashed × (水平线 / 射线 / 直线) + Arrow (单次/连续) + RGB Palette */}
            <div className="relative flex flex-wrap items-center gap-1 text-[11px]">
              {/* Stroke style switch: 实线 / 虚线 */}
              <div
                className="inline-flex items-center overflow-hidden rounded-md border border-[#E6E1D6] bg-white"
                title={selectedDrawingId ? "切换选中线条的实线/虚线样式" : "选择画线样式：实线或虚线"}
              >
                <button
                  type="button"
                  onClick={() => handleSelectStrokeStyle("solid")}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 font-medium transition-colors ${
                    strokeStyle === "solid"
                      ? "bg-[#141413] text-white"
                      : "text-[#6B665C] hover:text-[#141413]"
                  }`}
                >
                  <svg viewBox="0 0 14 14" className="size-2.5" aria-hidden="true">
                    <line x1="1.5" y1="7" x2="12.5" y2="7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                  <span>实线</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectStrokeStyle("dashed")}
                  className={`inline-flex items-center gap-1 border-l border-[#E6E1D6] px-1.5 py-0.5 font-medium transition-colors ${
                    strokeStyle === "dashed"
                      ? "bg-[#141413] text-white"
                      : "text-[#6B665C] hover:text-[#141413]"
                  }`}
                >
                  <svg viewBox="0 0 14 14" className="size-2.5" aria-hidden="true">
                    <line
                      x1="1.5"
                      y1="7"
                      x2="12.5"
                      y2="7"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeDasharray="3 2.2"
                      strokeLinecap="round"
                    />
                  </svg>
                  <span>虚线</span>
                </button>
              </div>

              {/* 水平线 */}
              <button
                type="button"
                onClick={() => handleSelectTool("hline")}
                title={`画${strokeStyle === "dashed" ? "虚线" : "实线"}水平线：鼠标移动实时预览价位，点击左键固定位置`}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium transition-colors ${
                  activeTool === "hline"
                    ? "border-[#141413] bg-[#141413] text-white"
                    : "border-[#E6E1D6] bg-white text-[#524E46] hover:border-[#141413]/40 hover:text-[#141413]"
                }`}
              >
                <svg viewBox="0 0 16 16" className="size-3" aria-hidden="true">
                  <line
                    x1="1.5"
                    y1="8"
                    x2="14.5"
                    y2="8"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeDasharray={strokeStyle === "dashed" ? "3 2" : undefined}
                    strokeLinecap="round"
                  />
                  <circle cx="8" cy="8" r="1.8" fill="currentColor" />
                </svg>
                <span>水平线</span>
              </button>

              {/* 射线 */}
              <button
                type="button"
                onClick={() => handleSelectTool("ray")}
                title={`画${strokeStyle === "dashed" ? "虚线" : "实线"}射线：点击定起点，移动鼠标实时预览方向，再点击固定`}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium transition-colors ${
                  activeTool === "ray"
                    ? "border-[#141413] bg-[#141413] text-white"
                    : "border-[#E6E1D6] bg-white text-[#524E46] hover:border-[#141413]/40 hover:text-[#141413]"
                }`}
              >
                <svg viewBox="0 0 16 16" className="size-3" aria-hidden="true">
                  <circle cx="3" cy="13" r="1.7" fill="currentColor" />
                  <line
                    x1="3"
                    y1="13"
                    x2="14.5"
                    y2="2"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeDasharray={strokeStyle === "dashed" ? "3 2" : undefined}
                    strokeLinecap="round"
                  />
                </svg>
                <span>射线</span>
              </button>

              {/* 直线 */}
              <button
                type="button"
                onClick={() => handleSelectTool("line")}
                title={`画${strokeStyle === "dashed" ? "虚线" : "实线"}直线：点击定起点，移动鼠标实时预览，再点击固定终点`}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium transition-colors ${
                  activeTool === "line"
                    ? "border-[#141413] bg-[#141413] text-white"
                    : "border-[#E6E1D6] bg-white text-[#524E46] hover:border-[#141413]/40 hover:text-[#141413]"
                }`}
              >
                <svg viewBox="0 0 16 16" className="size-3" aria-hidden="true">
                  <line
                    x1="2.5"
                    y1="13.5"
                    x2="13.5"
                    y2="2.5"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeDasharray={strokeStyle === "dashed" ? "3 2" : undefined}
                    strokeLinecap="round"
                  />
                  <circle cx="2.5" cy="13.5" r="1.4" fill="currentColor" />
                  <circle cx="13.5" cy="2.5" r="1.4" fill="currentColor" />
                </svg>
                <span>直线</span>
              </button>

              <div className="inline-flex items-center overflow-hidden rounded-md border border-[#E6E1D6] bg-white">
                <button
                  type="button"
                  onClick={() => handleSelectTool("arrow")}
                  title="画箭头：按住鼠标左键拖动、松手即完成"
                  className={`inline-flex items-center gap-1 px-2 py-0.5 font-medium transition-colors ${
                    activeTool === "arrow"
                      ? "bg-[#141413] text-white"
                      : "text-[#524E46] hover:text-[#141413]"
                  }`}
                >
                  <svg viewBox="0 0 16 16" className="size-3" aria-hidden="true">
                    <path
                      d="M2.5 13.5L13 3M7.5 3H13v5.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>箭头</span>
                </button>
                <button
                  type="button"
                  onClick={() => setContinuousDraw((v) => !v)}
                  title={
                    continuousDraw
                      ? "当前：连续画模式（松手后可继续画下一根，点「完成」或按 ESC 停止）"
                      : "当前：单次画模式（松手画完一根自动退出）"
                  }
                  className={`border-l border-[#E6E1D6] px-1.5 py-0.5 text-[10.5px] font-semibold transition-colors ${
                    continuousDraw
                      ? "bg-[#FDF4F0] text-[#C6613F]"
                      : "bg-[#FAF9F5] text-[#6B665C] hover:text-[#141413]"
                  }`}
                >
                  {continuousDraw ? "连续" : "单次"}
                </button>
              </div>

              {activeTool !== "none" ? (
                <button
                  type="button"
                  onClick={() => {
                    draftStartRef.current = null;
                    setDraftDrawing(null);
                    setActiveTool("none");
                  }}
                  title="确认停止画图并恢复鼠标拖动（或按 ESC / 右键）"
                  className="inline-flex items-center gap-1 rounded-md border border-[#C6613F] bg-[#C6613F] px-2 py-0.5 font-semibold text-white transition-opacity hover:opacity-90"
                >
                  <svg viewBox="0 0 16 16" className="size-3" aria-hidden="true">
                    <path
                      d="M3.5 8.5l3 3 6-7"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>完成</span>
                </button>
              ) : null}

              {/* RGB Color Picker Trigger */}
              <button
                type="button"
                onClick={() => setColorPickerOpen((v) => !v)}
                title={selectedDrawingId ? "RGB 调色盘（修改选中线条颜色）" : "RGB 调色盘（选择画笔颜色）"}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium transition-colors ${
                  colorPickerOpen
                    ? "border-[#141413] bg-white text-[#141413]"
                    : "border-[#E6E1D6] bg-white text-[#524E46] hover:border-[#141413]/40"
                }`}
              >
                <span
                  className="inline-block size-3 rounded-full border border-black/15"
                  style={{ backgroundColor: drawColor }}
                />
                <span className="tabular-nums">RGB</span>
              </button>

              {selectedDrawingId ? (
                <button
                  type="button"
                  onClick={() => {
                    setDrawings((prev) => prev.filter((d) => d.id !== selectedDrawingId));
                    setSelectedDrawingId(null);
                  }}
                  title="删除选中线条（或按 Delete 键）"
                  className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-1.5 py-0.5 font-medium text-[#B91C1C] transition-colors hover:bg-[#FEE2E2]"
                >
                  删除
                </button>
              ) : null}

              {drawings.length > 0 ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setDrawings((prev) => prev.slice(0, -1));
                      setSelectedDrawingId(null);
                    }}
                    title="撤销上一笔"
                    className="rounded-md border border-[#E6E1D6] bg-white px-1.5 py-0.5 font-medium text-[#6B665C] transition-colors hover:text-[#141413]"
                  >
                    撤销
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDrawings([]);
                      setDraftDrawing(null);
                      draftStartRef.current = null;
                      setSelectedDrawingId(null);
                    }}
                    title="清空当前图表全部画线"
                    className="rounded-md border border-[#E6E1D6] bg-white px-1.5 py-0.5 font-medium text-[#6B665C] transition-colors hover:border-[#FECACA] hover:text-[#B91C1C]"
                  >
                    清空
                  </button>
                </>
              ) : null}

              {/* Floating RGB Color Palette Popover */}
              {colorPickerOpen ? (
                <div className="absolute top-full right-0 z-30 mt-1.5 w-60 rounded-xl border border-[#E6E1D6] bg-white p-3 shadow-[0_12px_32px_rgba(20,20,19,0.14)]">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[#141413]">
                      RGB 调色盘{selectedDrawingId ? " · 改选中色" : ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => setColorPickerOpen(false)}
                      className="text-xs text-[#8A8377] hover:text-[#141413]"
                      aria-label="关闭调色盘"
                    >
                      ✕
                    </button>
                  </div>

                  {/* Spectrum + Hex */}
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      type="color"
                      value={drawColor}
                      onChange={(e) => handleSelectDrawColor(e.target.value.toUpperCase())}
                      aria-label="拾色器"
                      className="h-7 w-10 cursor-pointer rounded border border-[#E6E1D6] bg-transparent p-0.5"
                    />
                    <span className="font-mono text-[11px] font-semibold text-[#141413]">{drawColor}</span>
                    <span className="ml-auto font-mono text-[10px] text-[#8A8377]">
                      rgb({rgb.r},{rgb.g},{rgb.b})
                    </span>
                  </div>

                  {/* R / G / B Sliders */}
                  <div className="mt-2.5 space-y-1.5">
                    {(
                      [
                        { ch: "R", val: rgb.r, accent: "#E11D48", onVal: (v: number) => handleSelectDrawColor(rgbToHex(v, rgb.g, rgb.b)) },
                        { ch: "G", val: rgb.g, accent: "#15803D", onVal: (v: number) => handleSelectDrawColor(rgbToHex(rgb.r, v, rgb.b)) },
                        { ch: "B", val: rgb.b, accent: "#2563EB", onVal: (v: number) => handleSelectDrawColor(rgbToHex(rgb.r, rgb.g, v)) },
                      ] as const
                    ).map(({ ch, val, accent, onVal }) => (
                      <div key={ch} className="flex items-center gap-2">
                        <span className="w-3 text-[10.5px] font-bold" style={{ color: accent }}>
                          {ch}
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={255}
                          value={val}
                          onChange={(e) => onVal(Number(e.target.value))}
                          style={{ accentColor: accent }}
                          className="h-1.5 flex-1 cursor-pointer"
                        />
                        <input
                          type="number"
                          min={0}
                          max={255}
                          value={val}
                          onChange={(e) => onVal(clampByte(Number(e.target.value)))}
                          className="w-11 rounded border border-[#E6E1D6] bg-[#FAF9F5] px-1 py-0.5 text-right font-mono text-[10.5px] text-[#141413] outline-none focus:border-[#141413]"
                        />
                      </div>
                    ))}
                  </div>

                  {/* Quick Swatches */}
                  <div className="mt-2.5 flex items-center justify-between gap-1 border-t border-[#F2EFE8] pt-2">
                    {QUICK_DRAW_COLORS.map((preset) => (
                      <button
                        key={preset.hex}
                        type="button"
                        title={preset.name}
                        onClick={() => handleSelectDrawColor(preset.hex)}
                        className={`size-5 rounded-full border transition-transform hover:scale-110 ${
                          drawColor.toUpperCase() === preset.hex
                            ? "ring-2 ring-[#141413] ring-offset-1"
                            : "border-black/15"
                        }`}
                        style={{ backgroundColor: preset.hex }}
                      />
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        );
      })()}

      {/* Lightweight Charts Container */}
      <div className={isFullscreen ? "relative min-h-0 w-full flex-1 bg-white" : "relative w-full bg-white"}>
        {analysis.bars.length === 0 ? (
          <div className="grid h-64 place-items-center text-sm text-[#8A8377]">
            暂无 {TIMEFRAME_LABELS[analysis.timeframe]} 行情数据
          </div>
        ) : (
          <>
            <div
              ref={containerRef}
              className={`w-full select-none ${isFullscreen ? "h-full" : ""} ${
                activeTool !== "none" || replayPhase === "picking-start" || replayPhase === "picking-end"
                  ? "cursor-crosshair"
                  : ""
              }`}
              style={isFullscreen ? undefined : { height: chartHeight }}
            />

            {/* TradingView-style Top-Left Pine / Indicator Legend Stack (Show/Hide per indicator + Collapse) */}
            <div
              className="pointer-events-none absolute top-2 left-2 z-15 flex max-w-[calc(100%-86px)] flex-col items-start gap-0.5 select-none"
              onPointerDown={stopChartPointer}
              onDoubleClick={stopChartPointer}
            >
              {legendOpen ? (
                <>
                  {/* Row 1: TOC 趋势染色 */}
                  <div
                    className={`pointer-events-auto inline-flex h-[19px] items-center gap-1.5 rounded border border-transparent bg-white/82 px-1.5 text-[10.5px] leading-none backdrop-blur-[2px] transition-colors hover:border-[#E6E1D6] hover:bg-white/95 ${
                      tocEnabled ? "text-[#141413]" : "text-[#8A8377] opacity-65"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={onToggleToc}
                      title={tocEnabled ? "隐藏 TOC 趋势K线染色" : "显示 TOC 趋势K线染色"}
                      className="inline-flex items-center text-[#6B665C] transition-colors hover:text-[#141413]"
                    >
                      <EyeIcon visible={tocEnabled} />
                    </button>
                    <button
                      type="button"
                      onClick={onToggleToc}
                      className={`font-semibold ${tocEnabled ? "" : "line-through"}`}
                    >
                      TOC 染色
                    </button>
                    {tocEnabled && refToc ? (
                      <span
                        title={
                          activeTocExplanation
                            ? `TOC 趋势评分（多头 ${activeTocExplanation.bullScore} : 空头 ${activeTocExplanation.bearScore}，满分 7 分）\n${activeTocExplanation.factors.map((f) => `${f.label}: ${f.statusText}`).join("\n")}`
                            : undefined
                        }
                        className="cursor-help font-semibold tabular-nums"
                        style={{
                          color:
                            refToc.state === "bull"
                              ? "#177E61"
                              : refToc.state === "bear"
                                ? "#453636"
                                : "#6B665C",
                        }}
                      >
                        {refToc.state === "bull"
                          ? `多 ${refToc.bullScore}:${refToc.bearScore}`
                          : refToc.state === "bear"
                            ? `空 ${refToc.bullScore}:${refToc.bearScore}`
                            : `中 ${refToc.bullScore}:${refToc.bearScore}`}
                      </span>
                    ) : null}
                  </div>

                  {/* Row 2: EMA (20 / 60 / 120) */}
                  <div
                    className={`pointer-events-auto inline-flex h-[19px] items-center gap-1.5 rounded border border-transparent bg-white/82 px-1.5 text-[10.5px] leading-none backdrop-blur-[2px] transition-colors hover:border-[#E6E1D6] hover:bg-white/95 ${
                      showEma ? "text-[#141413]" : "text-[#8A8377] opacity-65"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={onToggleEma}
                      title={showEma ? "隐藏 EMA 20/60/120" : "显示 EMA 20/60/120"}
                      className="inline-flex items-center text-[#6B665C] transition-colors hover:text-[#141413]"
                    >
                      <EyeIcon visible={showEma} />
                    </button>
                    <button
                      type="button"
                      onClick={onToggleEma}
                      className={`font-semibold ${showEma ? "" : "line-through"}`}
                    >
                      EMA
                    </button>
                    {showEma ? (
                      <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums">
                        <span style={{ color: "#555555" }}>{fmtLegendPrice(refEma20)}</span>
                        <span style={{ color: "#E11D48" }}>{fmtLegendPrice(refEma60)}</span>
                        <span style={{ color: "#0090E7" }}>{fmtLegendPrice(refEma120)}</span>
                      </span>
                    ) : null}
                  </div>

                  {/* Row 3: MA (20 / 60 / 120) */}
                  <div
                    className={`pointer-events-auto inline-flex h-[19px] items-center gap-1.5 rounded border border-transparent bg-white/82 px-1.5 text-[10.5px] leading-none backdrop-blur-[2px] transition-colors hover:border-[#E6E1D6] hover:bg-white/95 ${
                      showMa ? "text-[#141413]" : "text-[#8A8377] opacity-65"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={onToggleMa}
                      title={showMa ? "隐藏 MA 20/60/120" : "显示 MA 20/60/120"}
                      className="inline-flex items-center text-[#6B665C] transition-colors hover:text-[#141413]"
                    >
                      <EyeIcon visible={showMa} />
                    </button>
                    <button
                      type="button"
                      onClick={onToggleMa}
                      className={`font-semibold ${showMa ? "" : "line-through"}`}
                    >
                      MA
                    </button>
                    {showMa ? (
                      <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums">
                        <span style={{ color: "#8E8E93" }}>{fmtLegendPrice(refMa20)}</span>
                        <span style={{ color: "#DF7A92" }}>{fmtLegendPrice(refMa60)}</span>
                        <span style={{ color: "#4FA3C7" }}>{fmtLegendPrice(refMa120)}</span>
                      </span>
                    ) : null}
                  </div>

                  {/* Row 4: 持续拐头线 (20 / 60 / 120 Purple Rays, individually clickable) */}
                  <div
                    className={`pointer-events-auto inline-flex h-[19px] items-center gap-1.5 rounded border border-transparent bg-white/82 px-1.5 text-[10.5px] leading-none backdrop-blur-[2px] transition-colors hover:border-[#E6E1D6] hover:bg-white/95 ${
                      anyRayVisible ? "text-[#141413]" : "text-[#8A8377] opacity-65"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={onToggleAllRays}
                      title={anyRayVisible ? "隐藏全部 MA 持续拐头线" : "显示全部 MA 持续拐头线"}
                      className="inline-flex items-center text-[#6B665C] transition-colors hover:text-[#141413]"
                    >
                      <EyeIcon visible={anyRayVisible} />
                    </button>
                    <button
                      type="button"
                      onClick={onToggleAllRays}
                      className={`font-semibold ${anyRayVisible ? "" : "line-through"}`}
                    >
                      持续拐头线
                    </button>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      {(
                        [
                          { key: "r20", label: "20", price: activeDeduction?.rays.r20?.price },
                          { key: "r60", label: "60", price: activeDeduction?.rays.r60?.price },
                          { key: "r120", label: "120", price: activeDeduction?.rays.r120?.price },
                        ] as const
                      ).map(({ key, label, price }) => {
                        const on = rayVisibility[key];
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => onToggleRay(key)}
                            title={on ? `隐藏 MA${label}持续拐头线` : `显示 MA${label}持续拐头线`}
                            className={`rounded px-1 py-0.5 text-[10px] font-semibold transition-colors ${
                              on
                                ? "bg-[#F3E8FF]/90 text-[#7E22CE] hover:bg-[#E9D5FF]"
                                : "bg-[#FAF9F5] text-[#8A8377] line-through opacity-70 hover:opacity-100"
                            }`}
                          >
                            {label}
                            {on && price != null ? ` ${fmtLegendPrice(price)}` : ""}
                          </button>
                        );
                      })}
                    </span>
                  </div>

                  {/* Row 5: 支撑压力带 (shows BOTH nearest resistance & support inline!) */}
                  <div
                    className={`pointer-events-auto inline-flex h-[19px] items-center gap-1.5 rounded border border-transparent bg-white/82 px-1.5 text-[10.5px] leading-none backdrop-blur-[2px] transition-colors hover:border-[#E6E1D6] hover:bg-white/95 ${
                      showZones && zones.length > 0 ? "text-[#141413]" : "text-[#8A8377] opacity-65"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={onToggleZones}
                      title={
                        zones.length === 0
                          ? "当前标的未在点位库中录入支撑/压力位"
                          : showZones
                            ? "隐藏支撑压力带"
                            : "显示支撑压力带"
                      }
                      className="inline-flex items-center text-[#6B665C] transition-colors hover:text-[#141413]"
                    >
                      <EyeIcon visible={showZones && zones.length > 0} />
                    </button>
                    <button
                      type="button"
                      onClick={onToggleZones}
                      className={`font-semibold ${showZones && zones.length > 0 ? "" : "line-through"}`}
                    >
                      支撑压力
                    </button>
                    {zones.length === 0 ? (
                      <span className="text-[#8A8377]">无点位数据</span>
                    ) : showZones ? (
                      <span className="inline-flex items-center gap-2 font-semibold tabular-nums">
                        {resZone ? (
                          <span className="text-[#BE123C]">
                            压 {resZone.lowText}–{resZone.highText}
                            {resZone.strength ? `(${resZone.strength})` : ""}
                          </span>
                        ) : (
                          <span className="text-[#8A8377]">压 无</span>
                        )}
                        {supZone ? (
                          <span className="text-[#047857]">
                            支 {supZone.lowText}–{supZone.highText}
                            {supZone.strength ? `(${supZone.strength})` : ""}
                          </span>
                        ) : (
                          <span className="text-[#8A8377]">支 无</span>
                        )}
                      </span>
                    ) : null}
                  </div>

                  {/* Row 6: 2B 区间 (60m / 1d / 1wk only) */}
                  {supportsTwoB ? (
                    <div
                      className={`pointer-events-auto inline-flex h-[19px] items-center gap-1.5 rounded border border-transparent bg-white/82 px-1.5 text-[10.5px] leading-none backdrop-blur-[2px] transition-colors hover:border-[#E6E1D6] hover:bg-white/95 ${
                        showTwoBHighlight ? "text-[#141413]" : "text-[#8A8377] opacity-65"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={onToggleTwoBHighlight}
                        title={showTwoBHighlight ? "隐藏 2B 区间背景显色" : "显示 2B 区间背景显色"}
                        className="inline-flex items-center text-[#6B665C] transition-colors hover:text-[#141413]"
                      >
                        <EyeIcon visible={showTwoBHighlight} />
                      </button>
                      <button
                        type="button"
                        onClick={onToggleTwoBHighlight}
                        className={`font-semibold ${showTwoBHighlight ? "" : "line-through"}`}
                      >
                        2B 区间
                      </button>
                      {showTwoBHighlight ? (
                        <span
                          className={`font-semibold ${
                            analysis.activeTwoB?.qualified ? "text-[#15803D]" : "text-[#8A8377]"
                          }`}
                        >
                          {analysis.activeTwoB?.qualified ? "已成立" : "无"}
                        </span>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Row 7: 筹码峰 (Visible Range Volume Profile / VRVP) */}
                  <div
                    className={`pointer-events-auto inline-flex h-[19px] items-center gap-1.5 rounded border border-transparent bg-white/82 px-1.5 text-[10.5px] leading-none backdrop-blur-[2px] transition-colors hover:border-[#E6E1D6] hover:bg-white/95 ${
                      showVrvp ? "text-[#141413]" : "text-[#8A8377] opacity-65"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={onToggleVrvp}
                      title={showVrvp ? "隐藏筹码峰 (VRVP)" : "显示筹码峰 (VRVP)"}
                      className="inline-flex items-center text-[#6B665C] transition-colors hover:text-[#141413]"
                    >
                      <EyeIcon visible={showVrvp} />
                    </button>
                    <button
                      type="button"
                      onClick={onToggleVrvp}
                      className={`font-semibold ${showVrvp ? "" : "line-through"}`}
                    >
                      筹码峰
                    </button>
                    {showVrvp && vrvpProfile ? (
                      <span
                        title={`可视区筹码峰 VRVP（70% 价值区${vrvpProfile.usedLtf ? " · 已启用低周期细分" : ""}）\nPOC: $${fmtLegendPrice(vrvpProfile.pocPrice)}\nVAH: $${fmtLegendPrice(vrvpProfile.vahPrice)}\nVAL: $${fmtLegendPrice(vrvpProfile.valPrice)}`}
                        className="cursor-help font-semibold tabular-nums text-[#DC2626]"
                      >
                        POC {fmtLegendPrice(vrvpProfile.pocPrice)}
                      </span>
                    ) : null}
                    {showVrvp ? (
                      <span className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={onToggleVrvpPlacement}
                          title={`当前靠${vrvpPlacement === "Left" ? "左" : "右"}显示，点击切换`}
                          className="rounded bg-[#FAF9F5] px-1 py-0.5 text-[9.5px] font-semibold text-[#6B665C] transition-colors hover:bg-[#EFECE4] hover:text-[#141413]"
                        >
                          {vrvpPlacement === "Left" ? "靠左" : "靠右"}
                        </button>
                        <button
                          type="button"
                          onClick={onToggleVrvpVaLines}
                          title={vrvpShowVaLines ? "隐藏 VAH / VAL 价值区上下沿线" : "显示 VAH / VAL 价值区上下沿线"}
                          className={`rounded px-1 py-0.5 text-[9.5px] font-semibold transition-colors ${
                            vrvpShowVaLines
                              ? "bg-[#EFF6FF] text-[#2563EB] hover:bg-[#DBEAFE]"
                              : "bg-[#FAF9F5] text-[#8A8377] hover:text-[#141413]"
                          }`}
                        >
                          VA线
                        </button>
                      </span>
                    ) : null}
                  </div>

                  {/* Row 8: Vol (+ restore DIFF(120) inline when Pane 1 is hidden on 1d/1wk) */}
                  <div className="pointer-events-auto inline-flex items-center gap-1">
                    <div
                      className={`inline-flex h-[19px] items-center gap-1.5 rounded border border-transparent bg-white/82 px-1.5 text-[10.5px] leading-none backdrop-blur-[2px] transition-colors hover:border-[#E6E1D6] hover:bg-white/95 ${
                        showVolume ? "text-[#141413]" : "text-[#8A8377] opacity-65"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={onToggleVolume}
                        title={showVolume ? "隐藏成交量" : "显示成交量"}
                        className="inline-flex items-center text-[#6B665C] transition-colors hover:text-[#141413]"
                      >
                        <EyeIcon visible={showVolume} />
                      </button>
                      <button
                        type="button"
                        onClick={onToggleVolume}
                        className={`font-semibold ${showVolume ? "" : "line-through"}`}
                      >
                        Vol
                      </button>
                      {showVolume ? (
                        <span
                          className="font-semibold tabular-nums"
                          style={{
                            color: refBar && refBar.c >= refBar.o ? "#177E61" : "#C41E16",
                          }}
                        >
                          {fmtLegendVol(refBar?.v)}
                        </span>
                      ) : null}
                    </div>

                    {supportsDiff120 && !showDiff120 ? (
                      <div className="inline-flex h-[19px] items-center gap-1 rounded border border-transparent bg-white/82 px-1.5 text-[10.5px] leading-none text-[#8A8377] opacity-65 backdrop-blur-[2px] transition-colors hover:border-[#E6E1D6] hover:bg-white/95 hover:opacity-100">
                        <button
                          type="button"
                          onClick={onToggleDiff120}
                          title="显示 DIFF(120) 乖离率副图"
                          className="inline-flex items-center text-[#6B665C] transition-colors hover:text-[#141413]"
                        >
                          <EyeIcon visible={false} />
                        </button>
                        <button type="button" onClick={onToggleDiff120} className="font-semibold line-through">
                          DIFF(120)
                        </button>
                      </div>
                    ) : null}

                    {!showMacd ? (
                      <div className="inline-flex h-[19px] items-center gap-1 rounded border border-transparent bg-white/82 px-1.5 text-[10.5px] leading-none text-[#8A8377] opacity-65 backdrop-blur-[2px] transition-colors hover:border-[#E6E1D6] hover:bg-white/95 hover:opacity-100">
                        <button
                          type="button"
                          onClick={onToggleMacd}
                          title="显示 MACD(12,26,9) 副图"
                          className="inline-flex items-center text-[#6B665C] transition-colors hover:text-[#141413]"
                        >
                          <EyeIcon visible={false} />
                        </button>
                        <button type="button" onClick={onToggleMacd} className="font-semibold line-through">
                          MACD
                        </button>
                      </div>
                    ) : null}
                  </div>

                  {/* TradingView-style Collapse Button (^) + VRVP Legend Help (?) */}
                  <div className="mt-0.5 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setLegendOpen(false)}
                      title="收起左上角指标栏"
                      className="pointer-events-auto inline-flex h-[18px] w-6 items-center justify-center rounded border border-[#E6E1D6] bg-white/90 text-[#6B665C] shadow-2xs transition-colors hover:border-[#C6613F]/50 hover:text-[#141413]"
                    >
                      <svg viewBox="0 0 16 16" aria-hidden="true" className="size-3">
                        <path
                          d="M4 10l4-4 4 4"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </button>
                    <VrvpHelpButton />
                  </div>
                </>
              ) : (
                /* Collapsed Compact Pill (v) + VRVP Legend Help (?) */
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setLegendOpen(true)}
                    title="展开左上角指标栏"
                    className="pointer-events-auto inline-flex h-[22px] items-center gap-1 rounded-md border border-[#E6E1D6]/60 bg-white/50 px-2 text-[10.5px] font-semibold text-[#141413] transition-colors hover:border-[#C6613F]/50 hover:bg-white/90 hover:text-[#C6613F]"
                  >
                    <span>指标</span>
                    <span className="rounded bg-[#FAF9F5]/70 px-1 py-0.5 text-[9.5px] tabular-nums text-[#6B665C]">
                      {activeIndicatorCount}/{totalIndicatorCount}
                    </span>
                    <svg viewBox="0 0 16 16" aria-hidden="true" className="size-3 text-[#6B665C]">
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
                  <VrvpHelpButton />
                </div>
              )}
            </div>

            {/* Floating Hover Tooltip when cursor moves onto any visible EMA / MA line */}
            {hoveredMaTip && hoveredMaTip.items.length > 0 ? (() => {
              const flipLeft = hoveredMaTip.x > hoveredMaTip.chartWidth - 230;
              const estHeight = 14 + hoveredMaTip.items.length * 22;
              const top = Math.max(
                8,
                Math.min(
                  Math.max(8, hoveredMaTip.chartHeight - 34 - estHeight),
                  Math.round(hoveredMaTip.y - estHeight / 2),
                ),
              );
              return (
                <div
                  className="pointer-events-none absolute z-20 rounded-lg border border-[#E6E1D6] bg-white/95 px-2.5 py-1.5 shadow-[0_8px_24px_rgba(20,20,19,0.12)] backdrop-blur-xs select-none"
                  style={
                    flipLeft
                      ? { top, right: Math.max(8, Math.round(hoveredMaTip.chartWidth - hoveredMaTip.x + 14)) }
                      : { top, left: Math.round(hoveredMaTip.x + 14) }
                  }
                >
                  <div className="flex flex-col gap-1">
                    {hoveredMaTip.items.map((item) => (
                      <div key={item.key} className="flex items-center justify-between gap-3 text-[11.5px] leading-tight">
                        <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: item.textColor }}>
                          <span
                            className="inline-block h-[2.5px] w-3 rounded-full ring-1 ring-black/8"
                            style={{ backgroundColor: item.strokeColor }}
                          />
                          <span>{item.label}</span>
                        </span>
                        <span className="font-bold tabular-nums text-[#141413]">
                          {fmtHoverMaPrice(item.price)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })() : null}
          </>
        )}
      </div>

      {/* Synchronized Sub-Charts Stack (DIFF(120) + MACD) strictly BELOW the fixed Date Axis; 0ms CSS order swap! */}
      {analysis.bars.length > 0 ? (
        <div className="flex w-full shrink-0 flex-col">
          {/* Sub-Chart A: DIFF(120) (Daily / Weekly only; collapse/expand in-place via original eye button + swap) */}
          {supportsDiff120 ? (
            <div
              className={`relative w-full shrink-0 border-t border-[#E6E1D6] bg-white ${
                subChartOrder === "diff-first" ? "order-1" : "order-2"
              }`}
            >
              {effectiveShowDiff120 ? (
                <>
                  <div
                    ref={diffContainerRef}
                    className="w-full select-none"
                    style={{ height: diffChartHeight }}
                  />
                  <div
                    onPointerDown={stopChartPointer}
                    onDoubleClick={stopChartPointer}
                    className="pointer-events-auto absolute top-1 left-2 z-15 inline-flex h-[20px] items-center gap-1.5 rounded border border-[#E6E1D6]/35 bg-white/25 px-1.5 text-[10.5px] font-semibold tabular-nums transition-colors hover:border-[#C6613F]/45 hover:bg-white/85"
                  >
                    <button
                      type="button"
                      onClick={onToggleDiff120}
                      title="隐藏 DIFF(120) 乖离率副图"
                      className="inline-flex items-center text-[#6B665C] transition-colors hover:text-[#141413]"
                    >
                      <EyeIcon visible={true} />
                    </button>
                    <span className="text-[#6B665C]">
                      DIFF(120){refBar ? ` · ${formatEtTime(refBar.time as Time, isIntraday)}` : ""}
                    </span>
                    <span
                      className={
                        refDiff120 == null
                          ? "text-[#8A8377]"
                          : refDiff120 <= -50
                            ? "text-[#C6613F]"
                            : refDiff120 >= 50
                              ? "text-[#B45309]"
                              : refDiff120 >= 0
                                ? "text-[#177E61]"
                                : "text-[#0369A1]"
                      }
                    >
                      {refDiff120 != null ? `${refDiff120 >= 0 ? "+" : ""}${refDiff120.toFixed(2)}%` : "—"}
                    </span>
                    {refDiff120 != null && refDiff120 <= -50 ? (
                      <span className="text-[10px] font-bold text-[#C6613F]">严重超跌</span>
                    ) : null}
                    <button
                      type="button"
                      onClick={onSwapSubCharts}
                      title="与 MACD 图表交换上下位置"
                      className="ml-0.5 inline-flex items-center gap-0.5 rounded border border-[#E6E1D6]/45 bg-white/30 px-1 py-0.5 text-[9.5px] font-semibold text-[#6B665C] transition-colors hover:border-[#C6613F]/50 hover:bg-white/90 hover:text-[#C6613F]"
                    >
                      <span>⇅</span>
                      <span className="hidden sm:inline">换位</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex h-7 items-center justify-between gap-2 bg-[#FAF9F5]/75 px-3 text-[10.5px] tabular-nums">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onToggleDiff120}
                      title="展开 DIFF(120) 乖离率副图"
                      className="inline-flex items-center gap-1 rounded border border-[#E6E1D6] bg-white px-1.5 py-0.5 font-semibold text-[#6B665C] transition-colors hover:border-[#C6613F]/50 hover:text-[#141413]"
                    >
                      <EyeIcon visible={false} />
                      <span>DIFF(120)</span>
                      <span className="text-[9.5px] text-[#C6613F]">展开</span>
                    </button>
                    <span className="font-semibold text-[#8A8377]">
                      {refDiff120 != null ? `${refDiff120 >= 0 ? "+" : ""}${refDiff120.toFixed(2)}%` : "—"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onSwapSubCharts}
                    title="与 MACD 图表交换上下位置"
                    className="inline-flex items-center gap-0.5 rounded border border-[#E6E1D6] bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#6B665C] transition-colors hover:border-[#C6613F]/50 hover:text-[#C6613F]"
                  >
                    ⇅ 交换位置
                  </button>
                </div>
              )}
            </div>
          ) : null}

          {/* Sub-Chart B: MACD(12, 26, 9) (Default below DIFF(120); collapse/expand + swap with DIFF(120)) */}
          <div
            className={`relative w-full shrink-0 border-t border-[#E6E1D6] bg-white ${
              subChartOrder === "diff-first" ? "order-2" : "order-1"
            }`}
          >
            {showMacd ? (
              <>
                <div
                  ref={macdContainerRef}
                  className="w-full select-none"
                  style={{ height: macdChartHeight }}
                />
                <div
                  onPointerDown={stopChartPointer}
                  onDoubleClick={stopChartPointer}
                  className="pointer-events-auto absolute top-1 left-2 z-15 inline-flex h-[20px] items-center gap-1.5 rounded border border-[#E6E1D6]/35 bg-white/25 px-1.5 text-[10.5px] font-semibold tabular-nums transition-colors hover:border-[#C6613F]/45 hover:bg-white/85"
                >
                  <button
                    type="button"
                    onClick={onToggleMacd}
                    title="隐藏 MACD(12, 26, 9) 副图"
                    className="inline-flex items-center text-[#6B665C] transition-colors hover:text-[#141413]"
                  >
                    <EyeIcon visible={true} />
                  </button>
                  <span className="text-[#6B665C]">MACD(12,26,9)</span>
                  <span className="text-[#2962FF]">
                    DIF {refMacd != null ? refMacd.toFixed(2) : "—"}
                  </span>
                  <span className="text-[#FF6D00]">
                    DEA {refSignal != null ? refSignal.toFixed(2) : "—"}
                  </span>
                  <span
                    className={
                      refMacdHist == null
                        ? "text-[#8A8377]"
                        : refMacdHist >= 0
                          ? "text-[#177E61]"
                          : "text-[#DC2626]"
                    }
                  >
                    柱 {refMacdHist != null ? `${refMacdHist >= 0 ? "+" : ""}${refMacdHist.toFixed(2)}` : "—"}
                  </span>
                  {supportsDiff120 ? (
                    <button
                      type="button"
                      onClick={onSwapSubCharts}
                      title="与 DIFF(120) 图表交换上下位置"
                      className="ml-0.5 inline-flex items-center gap-0.5 rounded border border-[#E6E1D6]/45 bg-white/30 px-1 py-0.5 text-[9.5px] font-semibold text-[#6B665C] transition-colors hover:border-[#C6613F]/50 hover:bg-white/90 hover:text-[#C6613F]"
                    >
                      <span>⇅</span>
                      <span className="hidden sm:inline">换位</span>
                    </button>
                  ) : null}
                </div>
              </>
            ) : (
              <div className="flex h-7 items-center justify-between gap-2 bg-[#FAF9F5]/75 px-3 text-[10.5px] tabular-nums">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleMacd}
                    title="展开 MACD(12, 26, 9) 副图"
                    className="inline-flex items-center gap-1 rounded border border-[#E6E1D6] bg-white px-1.5 py-0.5 font-semibold text-[#6B665C] transition-colors hover:border-[#C6613F]/50 hover:text-[#141413]"
                  >
                    <EyeIcon visible={false} />
                    <span>MACD(12,26,9)</span>
                    <span className="text-[9.5px] text-[#C6613F]">展开</span>
                  </button>
                  <span className="text-[#2962FF]">DIF {refMacd != null ? refMacd.toFixed(2) : "—"}</span>
                  <span className="text-[#FF6D00]">DEA {refSignal != null ? refSignal.toFixed(2) : "—"}</span>
                </div>
                {supportsDiff120 ? (
                  <button
                    type="button"
                    onClick={onSwapSubCharts}
                    title="与 DIFF(120) 图表交换上下位置"
                    className="inline-flex items-center gap-0.5 rounded border border-[#E6E1D6] bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#6B665C] transition-colors hover:border-[#C6613F]/50 hover:text-[#C6613F]"
                  >
                    ⇅ 交换位置
                  </button>
                ) : null}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* Compact Legend Footer */}
      <div className={`flex flex-wrap items-center justify-between gap-2 border-t border-[#F2EFE8] bg-[#FAF9F5]/60 px-4 py-1.5 text-[10.5px] text-[#8A8377] ${isFullscreen ? "" : "rounded-b-2xl"}`}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {showEma ? (
            <>
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-0.5 w-3 bg-[#555555]" /> EMA20
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-0.5 w-3 bg-[#FF0000]" /> EMA60
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-0.5 w-3 bg-[rgb(0,160,255)]" /> EMA120
              </span>
            </>
          ) : null}
          {showMa ? (
            <>
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-0.5 w-3 bg-[#CCCCCC]" /> MA20
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-0.5 w-3 bg-[#FFC0CB]" /> MA60
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-0.5 w-3 bg-[#ADD8E6]" /> MA120
              </span>
            </>
          ) : null}
          {!showEma && !showMa ? <span>已隐藏 EMA 与 MA 均线</span> : null}
        </div>
        <div className="flex items-center gap-2">
          {effectiveShowDiff120 || showMacd ? (
            <span className="hidden sm:inline">
              副图：
              {(subChartOrder === "diff-first"
                ? [effectiveShowDiff120 ? "DIFF(120)" : null, showMacd ? "MACD" : null]
                : [showMacd ? "MACD" : null, effectiveShowDiff120 ? "DIFF(120)" : null]
              )
                .filter(Boolean)
                .join(" + ")}
            </span>
          ) : null}
          <span>对数坐标</span>
        </div>
      </div>
      {summaryModalOpen && replayPhase === "playing" && replayReview ? (
        <DualMaReplaySummaryModal
          ticker={ticker}
          timeframe={analysis.timeframe}
          timeframeLabel={TIMEFRAME_LABELS[analysis.timeframe]}
          chartBars={analysis.bars}
          startLabel={analysis.bars[replayStartIdx]?.label ?? ""}
          currentLabel={analysis.bars[replayIdx]?.label ?? ""}
          finished={replayIdx >= replayEndIdx}
          savedToHistory={sessionSaved}
          stats={replayStats}
          review={replayReview}
          actions={replayActions}
          onContinue={() => setSummaryModalOpen(false)}
          onRestartPick={() => handleEnterPicking()}
          onRandomReplayNow={handleRandomReplayNow}
          onOpenHistory={() => {
            setSummaryModalOpen(false);
            setHistoryModalOpen(true);
          }}
          onConfirmExit={handleConfirmExitReplay}
        />
      ) : null}
      {historyModalOpen ? (
        <DualMaReplayHistoryModal
          currentTicker={ticker}
          currentTimeframe={analysis.timeframe}
          currentBars={analysis.bars}
          sessions={historySessions}
          loading={historyLoading}
          onDeleteSession={handleDeleteHistorySession}
          onClose={() => setHistoryModalOpen(false)}
        />
      ) : null}
    </section>
  );
}
