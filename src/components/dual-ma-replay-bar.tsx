import { useMemo, useState } from "react";
import type { DualMaBar, DualMaTimeframe } from "@/lib/dual-ma-core";
import { DualMaTradeChartModal } from "@/components/dual-ma-trade-chart-modal";
import type {
  ReplayClosedTrade,
  ReplayEquityPoint,
  ReplayOpenPositions,
  ReplayPhase,
  ReplayStats,
  ReplayTradeSide,
} from "@/lib/replay-core";
import type {
  ReplayActionEvent,
  ReplayActionIndicatorSnapshot,
  ReplaySessionReview,
  TradeVerdict,
} from "@/lib/replay-review";

export type ReplaySpeed = 0.5 | 1 | 2 | 3;

function fmtPct(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return `${v > 0 ? "+" : ""}${v.toFixed(2)}%`;
}

function fmtPrice(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  if (v >= 1000) return `$${v.toFixed(1)}`;
  if (v >= 1) return `$${v.toFixed(2)}`;
  return `$${v.toFixed(4)}`;
}

function pctTone(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v) || Math.abs(v) < 0.005) return "text-[#6B665C]";
  return v > 0 ? "text-[#15803D]" : "text-[#DC2626]";
}

export function DualMaReplayBar({
  bars,
  phase,
  startIdx,
  endIdx,
  currentIdx,
  isAutoPlaying,
  speed,
  openPositions,
  closedTrades,
  stats,
  onPickModeChange,
  onChangeStartIdx,
  onChangeEndIdx,
  onQuickRange,
  onRandomRange,
  onRandomReplayNow,
  onStartPlaying,
  onStepPrev,
  onStepNext,
  onToggleAutoPlay,
  onChangeSpeed,
  onOpenPosition,
  onClosePosition,
  onOpenSummary,
  onOpenHistory,
  historyCount = 0,
  onRequestExit,
}: {
  bars: DualMaBar[];
  phase: ReplayPhase;
  startIdx: number;
  endIdx: number;
  currentIdx: number;
  isAutoPlaying: boolean;
  speed: ReplaySpeed;
  openPositions: ReplayOpenPositions;
  closedTrades: ReplayClosedTrade[];
  stats: ReplayStats;
  onPickModeChange: (next: "picking-start" | "picking-end") => void;
  onChangeStartIdx: (idx: number) => void;
  onChangeEndIdx: (idx: number) => void;
  onQuickRange: (spanBars: number) => void;
  onRandomRange: () => void;
  onRandomReplayNow: () => void;
  onStartPlaying: () => void;
  onStepPrev: () => void;
  onStepNext: () => void;
  onToggleAutoPlay: () => void;
  onChangeSpeed: (speed: ReplaySpeed) => void;
  onOpenPosition: (side: ReplayTradeSide) => void;
  onClosePosition: (side: ReplayTradeSide) => void;
  onOpenSummary: () => void;
  onOpenHistory?: () => void;
  historyCount?: number;
  onRequestExit: () => void;
}) {
  // Build selectable date options (include every bar if <= 450 bars, otherwise evenly sampled + exact endpoints)
  const barOptions = useMemo(() => {
    const n = bars.length;
    if (n === 0) return [];
    if (n <= 450) {
      return bars.map((b, i) => ({ idx: i, label: b.label }));
    }
    const step = Math.ceil(n / 360);
    const idxs = new Set<number>();
    for (let i = 0; i < n; i += step) idxs.add(i);
    idxs.add(0);
    idxs.add(n - 1);
    if (startIdx >= 0 && startIdx < n) idxs.add(startIdx);
    if (endIdx >= 0 && endIdx < n) idxs.add(endIdx);
    return [...idxs]
      .sort((a, b) => a - b)
      .map((i) => ({ idx: i, label: bars[i].label }));
  }, [bars, endIdx, startIdx]);

  if (phase === "idle") return null;

  if (phase === "picking-start" || phase === "picking-end") {
    const waveBars = Math.max(0, endIdx - startIdx + 1);
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8D5CB] bg-[#FDF8F5] px-4 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C6613F] px-2.5 py-0.5 text-[11px] font-bold text-white">
            <span>✂ K线回放</span>
          </span>
          <span className="font-medium text-[#141413]">
            {phase === "picking-start"
              ? "在图表上直接点击任意 K 线设为起点，或在下方选择波段："
              : "在图表上点击选择波段终点（或直接点开始回放）："}
          </span>

          {/* Mode tabs for click-on-chart picking */}
          <div className="inline-flex rounded-lg border border-[#E6E1D6] bg-white p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => onPickModeChange("picking-start")}
              className={`rounded-md px-2 py-0.5 font-semibold transition-colors ${
                phase === "picking-start" ? "bg-[#C6613F] text-white" : "text-[#6B665C] hover:text-[#141413]"
              }`}
            >
              点选起点
            </button>
            <button
              type="button"
              onClick={() => onPickModeChange("picking-end")}
              className={`rounded-md px-2 py-0.5 font-semibold transition-colors ${
                phase === "picking-end" ? "bg-[#2563EB] text-white" : "text-[#6B665C] hover:text-[#141413]"
              }`}
            >
              点选终点
            </button>
          </div>

          {/* Exact Start / End Date Dropdowns */}
          <div className="flex flex-wrap items-center gap-1.5">
            <label className="inline-flex items-center gap-1 text-[11px] text-[#6B665C]">
              <span>起点</span>
              <select
                value={startIdx}
                onChange={(e) => onChangeStartIdx(Number(e.target.value))}
                className="h-7 rounded-lg border border-[#E6E1D6] bg-white px-2 text-[11px] font-semibold tabular-nums text-[#141413] outline-none focus:border-[#C6613F]"
              >
                {barOptions
                  .filter((opt) => opt.idx < bars.length - 1)
                  .map((opt) => (
                    <option key={opt.idx} value={opt.idx}>
                      {opt.label}
                    </option>
                  ))}
              </select>
            </label>
            <span className="text-[#8A8377]">→</span>
            <label className="inline-flex items-center gap-1 text-[11px] text-[#6B665C]">
              <span>终点</span>
              <select
                value={endIdx}
                onChange={(e) => onChangeEndIdx(Number(e.target.value))}
                className="h-7 rounded-lg border border-[#E6E1D6] bg-white px-2 text-[11px] font-semibold tabular-nums text-[#141413] outline-none focus:border-[#2563EB]"
              >
                {barOptions
                  .filter((opt) => opt.idx > startIdx)
                  .map((opt) => (
                    <option key={opt.idx} value={opt.idx}>
                      {opt.label}
                    </option>
                  ))}
              </select>
            </label>
            <span className="rounded bg-white px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums text-[#6B665C] ring-1 ring-[#E6E1D6]">
              共 {waveBars} 根
            </span>
          </div>

          {/* Quick Wave Presets */}
          <div className="flex items-center gap-1 text-[11px]">
            <button
              type="button"
              onClick={onQuickRange.bind(null, 180)}
              className="rounded-md border border-[#E6E1D6] bg-white px-2 py-0.5 font-medium text-[#6B665C] hover:border-[#C6613F]/50 hover:text-[#141413]"
            >
              近180根
            </button>
            <button
              type="button"
              onClick={onQuickRange.bind(null, 300)}
              className="rounded-md border border-[#E6E1D6] bg-white px-2 py-0.5 font-medium text-[#6B665C] hover:border-[#C6613F]/50 hover:text-[#141413]"
            >
              近300根
            </button>
            <button
              type="button"
              onClick={onRandomRange}
              title="随机抽取 150~500 根含完整涨跌波段的区间"
              className="rounded-md border border-[#C6613F]/45 bg-[#FDF4F0] px-2 py-0.5 font-semibold text-[#C6613F] hover:border-[#C6613F] hover:bg-[#C6613F] hover:text-white"
            >
              🎲 随机波段 (150-500根)
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onStartPlaying}
            className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#141413] px-3 text-[11.5px] font-bold text-white transition-opacity hover:opacity-90"
          >
            <span>开始回放 ▶</span>
          </button>
          <button
            type="button"
            onClick={onRequestExit}
            className="inline-flex h-7 items-center rounded-lg border border-[#E6E1D6] bg-white px-2.5 text-[11.5px] font-medium text-[#6B665C] hover:text-[#141413]"
          >
            取消
          </button>
        </div>
      </div>
    );
  }

  // Active Replay Control Bar (`phase === "playing"`)
  const totalSteps = Math.max(1, endIdx - startIdx + 1);
  const currentStep = Math.max(1, currentIdx - startIdx + 1);
  const progressPct = Math.min(100, Math.round((currentStep / totalSteps) * 100));
  const atStart = currentIdx <= startIdx;
  const atEnd = currentIdx >= endIdx;
  const currentBar = bars[currentIdx];

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E1D6] bg-[#FAF7F2] px-4 py-2 text-xs">
      {/* Left: Step Controls + Speed + Progress */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-md bg-[#C6613F]/12 px-2 py-0.5 text-[11px] font-bold text-[#C6613F]">
          <span className="inline-block size-1.5 animate-pulse rounded-full bg-[#C6613F]" />
          <span>复盘回放</span>
        </span>

        <button
          type="button"
          disabled={atStart}
          onClick={onStepPrev}
          title="退回上一根 K 线（快捷键 ←）"
          className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#E6E1D6] bg-white px-2 text-[11.5px] font-semibold text-[#141413] transition-colors hover:border-[#141413]/40 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span>⏮</span>
          <span className="hidden sm:inline">上一根</span>
        </button>

        <button
          type="button"
          disabled={atEnd}
          onClick={onStepNext}
          title="前进下一根 K 线（快捷键 → 或 空格）"
          className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#141413] px-3 text-[11.5px] font-bold text-white shadow-2xs transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span>下一根 ⏭</span>
        </button>

        <button
          type="button"
          disabled={atEnd}
          onClick={onToggleAutoPlay}
          title={isAutoPlaying ? "暂停自动回放" : "自动连续播放"}
          className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2.5 text-[11.5px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
            isAutoPlaying
              ? "border-[#C6613F] bg-[#C6613F] text-white"
              : "border-[#E6E1D6] bg-white text-[#141413] hover:border-[#C6613F]/50"
          }`}
        >
          <span>{isAutoPlaying ? "⏸ 暂停" : "▶ 自动"}</span>
        </button>

        <select
          value={speed}
          onChange={(e) => onChangeSpeed(Number(e.target.value) as ReplaySpeed)}
          aria-label="回放速度"
          title="自动播放速度"
          className="h-7 rounded-lg border border-[#E6E1D6] bg-white px-1.5 text-[11px] font-semibold tabular-nums text-[#6B665C] outline-none focus:border-[#C6613F]"
        >
          <option value={0.5}>0.5x</option>
          <option value={1}>1x</option>
          <option value={2}>2x</option>
          <option value={3}>3x</option>
        </select>

        {/* Progress & Current Bar Info */}
        <div className="flex items-center gap-2 rounded-lg border border-[#E6E1D6] bg-white px-2.5 py-1 text-[11px] tabular-nums">
          <span className="font-bold text-[#141413]">
            {currentStep}/{totalSteps}
          </span>
          <div className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-[#F0ECE2] md:block">
            <div
              className="h-full rounded-full bg-[#C6613F] transition-all duration-150"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          {currentBar ? (
            <span className="text-[#6B665C]">
              {currentBar.label} · <strong className="text-[#141413]">{fmtPrice(currentBar.c)}</strong>
            </span>
          ) : null}
        </div>
      </div>

      {/* Center / Right: Independent Long & Short Positions + Live Return Stats + Exit */}
      <div className="flex flex-wrap items-center gap-1.5">
        {/* Independent Long Slot (可与空单同时持仓，独立开平) */}
        {openPositions.long == null ? (
          <button
            type="button"
            onClick={() => onOpenPosition("long")}
            title="按当前 K 线收盘价模拟买入做多（可与做空同时持仓）"
            className="inline-flex h-7 items-center rounded-lg border border-[#15803D]/30 bg-[#ECFDF5] px-2.5 text-[11.5px] font-bold text-[#15803D] transition-colors hover:bg-[#15803D] hover:text-white"
          >
            买入做多
          </button>
        ) : (
          <div className="inline-flex h-7 items-center overflow-hidden rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[11px] font-semibold tabular-nums text-[#15803D]">
            <span className="inline-flex items-center gap-1 px-2">
              <span>持多</span>
              <span>@{fmtPrice(openPositions.long.entryPrice)}</span>
              <strong className={pctTone(stats.longOpenReturnPct)}>
                {fmtPct(stats.longOpenReturnPct)}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => onClosePosition("long")}
              title="按当前 K 线收盘价平掉多单"
              className="inline-flex h-full items-center bg-[#15803D] px-2 text-[11px] font-bold text-white transition-opacity hover:opacity-90"
            >
              平多
            </button>
          </div>
        )}

        {/* Independent Short Slot (可与多单同时持仓，独立开平) */}
        {openPositions.short == null ? (
          <button
            type="button"
            onClick={() => onOpenPosition("short")}
            title="按当前 K 线收盘价模拟卖出做空（可与做多同时持仓）"
            className="inline-flex h-7 items-center rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] px-2.5 text-[11.5px] font-bold text-[#DC2626] transition-colors hover:bg-[#DC2626] hover:text-white"
          >
            卖出做空
          </button>
        ) : (
          <div className="inline-flex h-7 items-center overflow-hidden rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[11px] font-semibold tabular-nums text-[#B91C1C]">
            <span className="inline-flex items-center gap-1 px-2">
              <span>持空</span>
              <span>@{fmtPrice(openPositions.short.entryPrice)}</span>
              <strong className={pctTone(stats.shortOpenReturnPct)}>
                {fmtPct(stats.shortOpenReturnPct)}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => onClosePosition("short")}
              title="按当前 K 线收盘价平掉空单"
              className="inline-flex h-full items-center bg-[#DC2626] px-2 text-[11px] font-bold text-white transition-opacity hover:opacity-90"
            >
              平空
            </button>
          </div>
        )}

        {/* Live Cumulative Return Stats vs Buy-and-Hold Benchmark */}
        <button
          type="button"
          onClick={onOpenSummary}
          title="点击查看策略 vs 持股不动收益曲线对比与逐笔交易明细"
          className="inline-flex h-7 items-center gap-2 rounded-lg border border-[#E6E1D6] bg-white px-2.5 text-[11px] tabular-nums transition-colors hover:border-[#C6613F]/50"
        >
          <span className="text-[#6B665C]">
            总收益{" "}
            <strong className={`text-[12px] font-extrabold ${pctTone(stats.totalReturnPct)}`}>
              {fmtPct(stats.totalReturnPct)}
            </strong>
          </span>
          <span className="hidden h-3 w-px bg-[#E6E1D6] sm:inline-block" />
          <span className="hidden text-[#8A8377] sm:inline">
            持股不动{" "}
            <strong className={`font-semibold ${pctTone(stats.buyAndHoldPct)}`}>
              {fmtPct(stats.buyAndHoldPct)}
            </strong>
          </span>
          {stats.excessReturnPct != null ? (
            <span
              className={`hidden rounded px-1.5 py-0.5 text-[10px] font-bold md:inline ${
                stats.excessReturnPct > 0.005
                  ? "bg-[#ECFDF5] text-[#15803D]"
                  : stats.excessReturnPct < -0.005
                    ? "bg-[#FEF2F2] text-[#DC2626]"
                    : "bg-[#FAF9F5] text-[#6B665C]"
              }`}
            >
              {stats.excessReturnPct >= 0 ? "跑赢" : "跑输"} {fmtPct(stats.excessReturnPct)}
            </span>
          ) : null}
          <span className="rounded bg-[#FAF9F5] px-1.5 py-0.5 text-[10px] font-semibold text-[#6B665C]">
            明细 ({closedTrades.length + (openPositions.long ? 1 : 0) + (openPositions.short ? 1 : 0)})
          </span>
        </button>

        {/* Quick Random Wave Re-roll + 90-Day History + Mid-way Exit Button */}
        <button
          type="button"
          onClick={onRandomReplayNow}
          title="重新随机抽取一段 150~500 根且包含涨跌波段的训练区间"
          className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#E6E1D6] bg-white px-2 text-[11px] font-semibold text-[#6B665C] transition-colors hover:border-[#C6613F]/50 hover:text-[#C6613F]"
        >
          <span>换一段</span>
        </button>

        {onOpenHistory ? (
          <button
            type="button"
            onClick={onOpenHistory}
            title="查看近 90 天训练记录、买卖流水与双均线+MACD复盘总结"
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#E6E1D6] bg-white px-2 text-[11px] font-semibold text-[#6B665C] transition-colors hover:border-[#C6613F]/50 hover:text-[#C6613F]"
          >
            <span>历史</span>
            {historyCount > 0 ? (
              <span className="rounded bg-[#FAF9F5] px-1 py-0.5 text-[9.5px] font-bold tabular-nums text-[#C6613F]">
                {historyCount}
              </span>
            ) : null}
          </button>
        ) : null}

        <button
          type="button"
          onClick={onRequestExit}
          title="中途退出回放，恢复完整实时 K 线（快捷键 ESC）"
          className="inline-flex h-7 items-center rounded-lg border border-[#FECACA] bg-white px-2.5 text-[11.5px] font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEF2F2]"
        >
          退出回放
        </button>
      </div>
    </div>
  );
}

export function ReplayEquityCurveChart({ curve }: { curve: ReplayEquityPoint[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (curve.length < 2) {
    return (
      <div className="border-b border-[#F2EFE8] px-5 py-3">
        <div className="rounded-2xl border border-[#F2EFE8] bg-[#FAF9F5]/65 px-4 py-3 text-center text-[11px] text-[#8A8377]">
          推进至少 2 根 K 线后，此处将自动绘制「我的操作 vs 持股不动」双曲线净值对比图。
        </div>
      </div>
    );
  }

  const width = 620;
  const height = 166;
  const padL = 48;
  const padR = 16;
  const padT = 16;
  const padB = 24;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  let minV = 0;
  let maxV = 0;
  for (const pt of curve) {
    if (pt.strategyPct < minV) minV = pt.strategyPct;
    if (pt.strategyPct > maxV) maxV = pt.strategyPct;
    if (pt.benchmarkPct < minV) minV = pt.benchmarkPct;
    if (pt.benchmarkPct > maxV) maxV = pt.benchmarkPct;
  }
  const rawSpan = maxV - minV;
  const padSpan = rawSpan < 2 ? 2 : rawSpan * 0.14;
  const yMin = minV - padSpan;
  const yMax = maxV + padSpan;
  const ySpan = Math.max(0.01, yMax - yMin);

  const toX = (i: number) => padL + (i / (curve.length - 1)) * plotW;
  const toY = (v: number) => padT + ((yMax - v) / ySpan) * plotH;

  const strategyPath = curve
    .map((pt, i) => `${i === 0 ? "M" : "L"}${toX(i).toFixed(1)},${toY(pt.strategyPct).toFixed(1)}`)
    .join(" ");
  const benchmarkPath = curve
    .map((pt, i) => `${i === 0 ? "M" : "L"}${toX(i).toFixed(1)},${toY(pt.benchmarkPct).toFixed(1)}`)
    .join(" ");

  const zeroY = toY(0);
  const strategyAreaPath = `${strategyPath} L${toX(curve.length - 1).toFixed(1)},${zeroY.toFixed(1)} L${toX(0).toFixed(1)},${zeroY.toFixed(1)} Z`;

  const yTicks = [yMax, (yMax + yMin) / 2, yMin];
  const activePos = hoverIdx != null ? Math.max(0, Math.min(curve.length - 1, hoverIdx)) : curve.length - 1;
  const activePt = curve[activePos];
  const midPt = curve[Math.floor((curve.length - 1) / 2)];
  const shortDate = (lbl: string) => lbl.replace(/ ET$/, "");

  return (
    <div className="border-b border-[#F2EFE8] px-5 py-3">
      <div className="rounded-2xl border border-[#EFECE4] bg-[#FAF9F5]/65 px-3.5 py-2.5">
        {/* Chart Header & Live Hover Readout */}
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-bold text-[#141413]">收益曲线对比</span>
            <span className="inline-flex items-center gap-1.5 text-[#6B665C]">
              <span className="inline-block h-0.5 w-3.5 rounded-full bg-[#C6613F]" />
              <span>我的操作</span>
              <strong className={pctTone(activePt.strategyPct)}>{fmtPct(activePt.strategyPct)}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#6B665C]">
              <span className="inline-block h-0 w-3.5 border-t-[1.8px] border-dashed border-[#64748B]" />
              <span>持股不动</span>
              <strong className={pctTone(activePt.benchmarkPct)}>{fmtPct(activePt.benchmarkPct)}</strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[10.5px] text-[#8A8377]">{shortDate(activePt.label)}</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                activePt.excessPct > 0.005
                  ? "bg-[#ECFDF5] text-[#15803D]"
                  : activePt.excessPct < -0.005
                    ? "bg-[#FEF2F2] text-[#DC2626]"
                    : "bg-white text-[#6B665C] ring-1 ring-[#E6E1D6]"
              }`}
            >
              {activePt.excessPct >= 0 ? "跑赢基准" : "跑输基准"} {fmtPct(activePt.excessPct)}
            </span>
          </div>
        </div>

        {/* Interactive Dual-Line SVG */}
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-[156px] w-full select-none overflow-visible"
          onMouseLeave={() => setHoverIdx(null)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * width;
            const ratio = Math.max(0, Math.min(1, (relX - padL) / plotW));
            setHoverIdx(Math.round(ratio * (curve.length - 1)));
          }}
        >
          {/* Horizontal gridlines + Y labels */}
          {yTicks.map((tv, idx) => {
            const y = toY(tv);
            return (
              <g key={idx}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="#EAE5DA"
                  strokeWidth="1"
                />
                <text
                  x={padL - 6}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="#8A8377"
                  fontSize="10"
                  fontFamily='-apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif'
                >
                  {`${tv >= 0 ? "+" : ""}${tv.toFixed(0)}%`}
                </text>
              </g>
            );
          })}

          {/* 0% dashed baseline */}
          <line
            x1={padL}
            y1={zeroY}
            x2={width - padR}
            y2={zeroY}
            stroke="#B6AFA2"
            strokeWidth="1"
            strokeDasharray="3 3"
          />

          {/* Subtle strategy area fill */}
          <path d={strategyAreaPath} fill="rgba(198, 97, 63, 0.08)" />

          {/* Buy & Hold Benchmark Curve (dashed slate) */}
          <path
            d={benchmarkPath}
            fill="none"
            stroke="#64748B"
            strokeWidth="1.7"
            strokeDasharray="4 3"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {/* Strategy Equity Curve (solid terracotta) */}
          <path
            d={strategyPath}
            fill="none"
            stroke="#C6613F"
            strokeWidth="2.2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {/* Hover vertical guide + active dots */}
          <line
            x1={toX(activePos)}
            y1={padT}
            x2={toX(activePos)}
            y2={height - padB}
            stroke="rgba(138, 131, 119, 0.35)"
            strokeWidth="1"
            strokeDasharray="2 2"
          />
          <circle
            cx={toX(activePos)}
            cy={toY(activePt.benchmarkPct)}
            r="3.2"
            fill="#FFFFFF"
            stroke="#64748B"
            strokeWidth="1.8"
          />
          <circle
            cx={toX(activePos)}
            cy={toY(activePt.strategyPct)}
            r="3.8"
            fill="#C6613F"
            stroke="#FFFFFF"
            strokeWidth="1.6"
          />

          {/* X-axis start / mid / end labels */}
          <text
            x={padL}
            y={height - 6}
            textAnchor="start"
            fill="#8A8377"
            fontSize="10"
            fontFamily='-apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif'
          >
            {shortDate(curve[0].label)}
          </text>
          <text
            x={padL + plotW / 2}
            y={height - 6}
            textAnchor="middle"
            fill="#8A8377"
            fontSize="10"
            fontFamily='-apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif'
          >
            {shortDate(midPt.label)}
          </text>
          <text
            x={width - padR}
            y={height - 6}
            textAnchor="end"
            fill="#8A8377"
            fontSize="10"
            fontFamily='-apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif'
          >
            {shortDate(curve[curve.length - 1].label)}
          </text>
        </svg>
      </div>
    </div>
  );
}

function gradeBadgeClass(grade: ReplaySessionReview["grade"]): string {
  switch (grade) {
    case "S":
      return "border-[#15803D]/35 bg-[#ECFDF5] text-[#15803D]";
    case "A":
      return "border-[#0F766E]/35 bg-[#F0FDFA] text-[#0F766E]";
    case "B":
      return "border-[#B45309]/35 bg-[#FFFBEB] text-[#B45309]";
    case "C":
      return "border-[#C6613F]/35 bg-[#FDF4F0] text-[#C6613F]";
    default:
      return "border-[#DC2626]/35 bg-[#FEF2F2] text-[#DC2626]";
  }
}

function verdictBadgeClass(verdict: TradeVerdict): string {
  switch (verdict) {
    case "good-win":
      return "border-[#A7F3D0] bg-[#ECFDF5] text-[#15803D]";
    case "lucky-win":
      return "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]";
    case "disciplined-loss":
      return "border-[#CBD5E1] bg-[#F8FAFC] text-[#475569]";
    default:
      return "border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]";
  }
}

function formatMacdBadge(snap: ReplayActionIndicatorSnapshot): string {
  const zone =
    snap.macdZeroZone === "both-above-zero"
      ? "双线零轴上(多头进攻)"
      : snap.macdZeroZone === "both-below-zero"
        ? "双线零轴下(空头防御)"
        : snap.macdZeroZone === "split-zero"
          ? "一正一负(趋势未定)"
          : "MACD中性";
  const cross =
    snap.macdCross === "golden"
      ? "·金叉"
      : snap.macdCross === "death"
        ? "·死叉"
        : snap.macdCross === "above"
          ? "·快>慢"
          : snap.macdCross === "below"
            ? "·快<慢"
            : "";
  const div =
    snap.macdDivergence === "bullish-div"
      ? "·底背离"
      : snap.macdDivergence === "bearish-div"
        ? "·顶背离"
        : "";
  return `MACD ${zone}${cross}${div}`;
}

function formatActionLabel(action: ReplayActionEvent["action"]): { text: string; cls: string } {
  switch (action) {
    case "open-long":
      return { text: "买入做多", cls: "bg-[#ECFDF5] text-[#15803D]" };
    case "close-long":
      return { text: "平多结算", cls: "bg-[#F0FDF4] text-[#166534] ring-1 ring-[#BBF7D0]" };
    case "open-short":
      return { text: "卖出做空", cls: "bg-[#FEF2F2] text-[#DC2626]" };
    case "close-short":
      return { text: "平空结算", cls: "bg-[#FFF1F2] text-[#9F1239] ring-1 ring-[#FECDD3]" };
  }
}

export function ReplayReviewDetailBody({
  ticker,
  timeframe,
  chartBars = [],
  loadingChartBars = false,
  onRequestChartBars,
  stats,
  review,
  actions,
  defaultTab = "summary",
}: {
  ticker: string;
  timeframe: DualMaTimeframe;
  chartBars?: DualMaBar[];
  loadingChartBars?: boolean;
  onRequestChartBars?: () => void;
  stats: ReplayStats;
  review: ReplaySessionReview;
  actions: ReplayActionEvent[];
  defaultTab?: "summary" | "trades" | "actions";
}) {
  const [activeTab, setActiveTab] = useState<"summary" | "trades" | "actions">(defaultTab);
  const [inspectedTradeNum, setInspectedTradeNum] = useState<number | null>(null);

  const handleOpenTradeChart = (tradeNumber: number) => {
    if (chartBars.length === 0 && onRequestChartBars) {
      onRequestChartBars();
    }
    setInspectedTradeNum(tradeNumber);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* KPI Cards (5 compact metrics including Dual-MA+MACD Discipline Grade) */}
      <div className="grid shrink-0 grid-cols-2 gap-2 border-b border-[#F2EFE8] px-5 py-3 sm:grid-cols-5">
        <div className="rounded-2xl border border-[#F2EFE8] bg-[#FAF9F5]/80 px-3 py-2">
          <div className="text-[10.5px] font-medium text-[#6B665C]">复盘总收益率</div>
          <div className={`mt-0.5 text-lg font-extrabold tabular-nums ${pctTone(stats.totalReturnPct)}`}>
            {fmtPct(stats.totalReturnPct)}
          </div>
          <div className="text-[10px] text-[#8A8377]">已平仓 {fmtPct(stats.realizedReturnPct)}</div>
        </div>

        <div className="rounded-2xl border border-[#F2EFE8] bg-[#FAF9F5]/80 px-3 py-2">
          <div className="text-[10.5px] font-medium text-[#6B665C]">持股不动基准</div>
          <div className={`mt-0.5 text-lg font-extrabold tabular-nums ${pctTone(stats.buyAndHoldPct)}`}>
            {fmtPct(stats.buyAndHoldPct)}
          </div>
          <div className={`text-[10px] font-semibold tabular-nums ${pctTone(stats.excessReturnPct)}`}>
            {stats.excessReturnPct != null
              ? `${stats.excessReturnPct >= 0 ? "跑赢" : "跑输"} ${fmtPct(stats.excessReturnPct)}`
              : "超额 —"}
          </div>
        </div>

        <div className="rounded-2xl border border-[#F2EFE8] bg-[#FAF9F5]/80 px-3 py-2">
          <div className="text-[10.5px] font-medium text-[#6B665C]">胜率 / 笔数</div>
          <div className="mt-0.5 text-lg font-extrabold tabular-nums text-[#141413]">
            {stats.winRatePct != null ? `${stats.winRatePct.toFixed(0)}%` : "—"}
          </div>
          <div className="text-[10px] tabular-nums text-[#8A8377]">
            {stats.winCount} 盈 / {stats.lossCount} 亏（共 {review.tradeDiagnoses.length} 笔）
          </div>
        </div>

        <div className="rounded-2xl border border-[#F2EFE8] bg-[#FAF9F5]/80 px-3 py-2">
          <div className="text-[10.5px] font-medium text-[#6B665C]">最大回撤</div>
          <div className="mt-0.5 text-lg font-extrabold tabular-nums text-[#B45309]">
            -{stats.maxDrawdownPct.toFixed(2)}%
          </div>
          <div className="text-[10px] text-[#8A8377]">按逐根净值计算</div>
        </div>

        <div className="col-span-2 rounded-2xl border border-[#EFECE4] bg-[#FAF9F5]/90 px-3 py-2 sm:col-span-1">
          <div className="text-[10.5px] font-medium text-[#6B665C]">双均线+MACD 评分</div>
          <div className="mt-0.5 flex items-baseline gap-1.5 tabular-nums">
            <span
              className={`inline-flex rounded-md border px-1.5 py-0.5 text-xs font-black leading-none ${gradeBadgeClass(review.grade)}`}
            >
              {review.grade}
            </span>
            <span className="text-lg font-extrabold text-[#141413]">{review.overallScore}</span>
            <span className="text-[10px] text-[#8A8377]">/100</span>
          </div>
          <div className="text-[10px] tabular-nums text-[#8A8377]">
            入场 {review.entryDisciplineScore} · 风控 {review.riskControlScore}
          </div>
        </div>
      </div>

      {/* Scrollable Body: Equity Curve + Tabbed Systematic Coaching */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <ReplayEquityCurveChart curve={stats.equityCurve} />

        {/* Tab Strip */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-[#F2EFE8] bg-white/95 px-5 py-2 backdrop-blur-xs">
          <div className="inline-flex rounded-xl border border-[#E6E1D6] bg-[#FAF9F5] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab("summary")}
              className={`rounded-lg px-3 py-1 font-semibold transition-colors ${
                activeTab === "summary"
                  ? "bg-[#141413] text-white"
                  : "text-[#6B665C] hover:text-[#141413]"
              }`}
            >
              系统复盘总结
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("trades")}
              className={`rounded-lg px-3 py-1 font-semibold transition-colors ${
                activeTab === "trades"
                  ? "bg-[#141413] text-white"
                  : "text-[#6B665C] hover:text-[#141413]"
              }`}
            >
              逐笔诊断 ({review.tradeDiagnoses.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("actions")}
              className={`rounded-lg px-3 py-1 font-semibold transition-colors ${
                activeTab === "actions"
                  ? "bg-[#141413] text-white"
                  : "text-[#6B665C] hover:text-[#141413]"
              }`}
            >
              买卖流水 ({actions.length})
            </button>
          </div>

          <div className="hidden flex-wrap items-center gap-1.5 text-[10.5px] tabular-nums sm:flex">
            <span className="rounded-md bg-[#ECFDF5] px-1.5 py-0.5 font-semibold text-[#15803D]">
              标准好单 {review.goodWinCount}
            </span>
            {review.luckyWinCount > 0 ? (
              <span className="rounded-md bg-[#FFFBEB] px-1.5 py-0.5 font-semibold text-[#B45309]">
                虽赚不应买 {review.luckyWinCount}
              </span>
            ) : null}
            {review.disciplinedLossCount > 0 ? (
              <span className="rounded-md bg-[#F8FAFC] px-1.5 py-0.5 font-semibold text-[#475569]">
                合规止损 {review.disciplinedLossCount}
              </span>
            ) : null}
            {review.mistakeLossCount > 0 ? (
              <span className="rounded-md bg-[#FEF2F2] px-1.5 py-0.5 font-semibold text-[#DC2626]">
                失误亏损 {review.mistakeLossCount}
              </span>
            ) : null}
          </div>
        </div>

        {/* Tab 1: Systematic Coaching Summary */}
        {activeTab === "summary" ? (
          <div className="space-y-3.5 px-5 py-4 text-xs">
            {/* Core Verdict Card */}
            <div className="rounded-2xl border border-[#E8D5CB] bg-[#FDF8F5] px-4 py-3">
              <div className="text-[13px] font-bold text-[#141413]">{review.headline}</div>
              <p className="mt-1.5 leading-relaxed text-[#524E46]">{review.summaryParagraph}</p>
            </div>

            {/* Problem Spots: Lucky-Win Warnings & Loss Root Causes (Click any order to pop open K-line wave!) */}
            {review.problemSpots.length > 0 ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-bold text-[#141413]">
                    <span className="h-3.5 w-1 rounded-full bg-[#DC2626]" />
                    <span>问题位置诊断（含「虽赚钱但不应介入」与「亏损原因」）</span>
                  </div>
                  <span className="text-[11px] font-medium text-[#8A8377]">
                    点击任意一笔订单可弹出对应波段 K 线图
                  </span>
                </div>
                <div className="space-y-2">
                  {review.problemSpots.map((spot, idx) => {
                    const isLucky = spot.kind === "lucky-win";
                    return (
                      <div
                        key={`${spot.tradeNumber}-${spot.kind}-${idx}`}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleOpenTradeChart(spot.tradeNumber)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleOpenTradeChart(spot.tradeNumber);
                          }
                        }}
                        className={`group cursor-pointer rounded-2xl border px-3.5 py-2.5 transition-all ${
                          isLucky
                            ? "border-[#FDE68A] bg-[#FFFDF2] hover:border-[#F59E0B] hover:shadow-[0_6px_18px_rgba(245,158,11,0.12)]"
                            : "border-[#FECACA] bg-[#FFF8F8] hover:border-[#EF4444] hover:shadow-[0_6px_18px_rgba(220,38,38,0.10)]"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="font-bold text-[#141413] group-hover:text-[#C6613F]">
                            {spot.title}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                isLucky
                                  ? "bg-[#FEF3C7] text-[#92400E]"
                                  : "bg-[#FEE2E2] text-[#B91C1C]"
                              }`}
                            >
                              {spot.badge}
                            </span>
                            <span className="inline-flex items-center gap-0.5 rounded-full border border-[#E6E1D6] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#6B665C] transition-colors group-hover:border-[#C6613F] group-hover:bg-[#C6613F] group-hover:text-white">
                              <span>看波段K线</span>
                              <span>→</span>
                            </span>
                          </div>
                        </div>
                        <p className="mt-1.5 leading-relaxed text-[#524E46]">
                          <strong className="text-[#141413]">原因：</strong>
                          {spot.reason}
                        </p>
                        <p className="mt-1 leading-relaxed text-[#6B665C]">
                          <strong className="text-[#C6613F]">建议：</strong>
                          {spot.advice}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* What You Did Right */}
            <div className="rounded-2xl border border-[#D1FAE5] bg-[#F7FEF9] px-4 py-3">
              <div className="flex items-center gap-2 font-bold text-[#15803D]">
                <span>做对的地方</span>
              </div>
              <ul className="mt-2 space-y-1.5 text-[#374151]">
                {review.strengths.map((s, idx) => {
                  const match = /^第\s*(\d+)\s*笔/.exec(s);
                  const matchedTradeNum = match ? Number(match[1]) : null;
                  return (
                    <li
                      key={idx}
                      onClick={
                        matchedTradeNum != null
                          ? () => handleOpenTradeChart(matchedTradeNum)
                          : undefined
                      }
                      className={`flex items-start justify-between gap-2 leading-relaxed ${
                        matchedTradeNum != null
                          ? "cursor-pointer rounded-lg px-1.5 py-0.5 -mx-1.5 transition-colors hover:bg-[#ECFDF5]"
                          : ""
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <span className="mt-1.5 inline-block size-1.5 shrink-0 rounded-full bg-[#15803D]" />
                        <span>{s}</span>
                      </div>
                      {matchedTradeNum != null ? (
                        <span className="shrink-0 rounded-full border border-[#A7F3D0] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#15803D]">
                          看K线 →
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Systematic Recommendations */}
            <div className="rounded-2xl border border-[#E6E1D6] bg-[#FAF9F5] px-4 py-3">
              <div className="font-bold text-[#141413]">系统性改进建议（双均线 + MACD）</div>
              <ul className="mt-2 space-y-1.5 text-[#524E46]">
                {review.recommendations.map((rec, idx) => (
                  <li key={idx} className="flex items-start gap-2 leading-relaxed">
                    <span className="inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-[#141413] text-[10px] font-bold text-white">
                      {idx + 1}
                    </span>
                    <span>{rec}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}

        {/* Tab 2: Detailed Per-Trade Dual-MA + MACD Diagnosis */}
        {activeTab === "trades" ? (
          <div className="space-y-2.5 px-5 py-4 text-xs">
            {review.tradeDiagnoses.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#8A8377]">
                本次回放尚无模拟买卖记录。
              </div>
            ) : (
              review.tradeDiagnoses.map((d) => (
                <div
                  key={d.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleOpenTradeChart(d.tradeNumber)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleOpenTradeChart(d.tradeNumber);
                    }
                  }}
                  className="group cursor-pointer rounded-2xl border border-[#E6E1D6] bg-white p-3.5 shadow-[0_2px_10px_rgba(20,20,19,0.03)] transition-all hover:border-[#C6613F]/65 hover:shadow-[0_6px_18px_rgba(198,97,63,0.10)]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-[#8A8377] group-hover:text-[#C6613F]">
                        #{d.tradeNumber}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10.5px] font-bold ${
                          d.side === "long"
                            ? "bg-[#ECFDF5] text-[#15803D]"
                            : "bg-[#FEF2F2] text-[#DC2626]"
                        }`}
                      >
                        {d.side === "long" ? "做多" : "做空"}
                        {d.isOpenAtEnd ? "（未平）" : ""}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${verdictBadgeClass(d.verdict)}`}
                      >
                        {d.verdictLabel}
                      </span>
                      <span className="tabular-nums text-[#6B665C]">
                        {d.entryLabel} ({fmtPrice(d.entryPrice)}) → {d.exitLabel} ({fmtPrice(d.exitPrice)}) · {d.barsHeld} 根
                      </span>
                    </div>
                    <div className="flex items-center gap-2 tabular-nums">
                      <span className="text-[10.5px] text-[#8A8377]">
                        最高 {fmtPct(d.mfePct)} / 最低 {fmtPct(d.maePct)}
                      </span>
                      <span className={`text-sm font-extrabold ${pctTone(d.returnPct)}`}>
                        {fmtPct(d.returnPct)}
                      </span>
                      <span className="inline-flex items-center gap-0.5 rounded-full border border-[#E6E1D6] bg-[#FAF9F5] px-2 py-0.5 text-[10px] font-semibold text-[#6B665C] transition-colors group-hover:border-[#C6613F] group-hover:bg-[#C6613F] group-hover:text-white">
                        看波段K线 →
                      </span>
                    </div>
                  </div>

                  {/* Entry Indicator Context Pills */}
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10.5px] tabular-nums">
                    <span className="rounded bg-[#FAF9F5] px-1.5 py-0.5 font-medium text-[#6B665C] ring-1 ring-[#EAE5DA]">
                      入场 TOC {d.entrySnapshot.tocState === "bull" ? "多" : d.entrySnapshot.tocState === "bear" ? "空" : "中"}{" "}
                      {d.entrySnapshot.tocBullScore}:{d.entrySnapshot.tocBearScore}
                    </span>
                    <span className="rounded bg-[#FAF9F5] px-1.5 py-0.5 font-medium text-[#6B665C] ring-1 ring-[#EAE5DA]">
                      均线{" "}
                      {d.entrySnapshot.maAlignment === "bull"
                        ? "多头排列"
                        : d.entrySnapshot.maAlignment === "bear"
                          ? "空头排列"
                          : "缠绕过渡"}
                    </span>
                    {d.entrySnapshot.closeVsEma20Pct != null ? (
                      <span className="rounded bg-[#FAF9F5] px-1.5 py-0.5 font-medium text-[#6B665C] ring-1 ring-[#EAE5DA]">
                        偏离 EMA20 {fmtPct(d.entrySnapshot.closeVsEma20Pct)}
                      </span>
                    ) : null}
                    <span className="rounded bg-[#FAF9F5] px-1.5 py-0.5 font-medium text-[#6B665C] ring-1 ring-[#EAE5DA]">
                      {formatMacdBadge(d.entrySnapshot)}
                    </span>
                    {d.entrySnapshot.diff120 != null ? (
                      <span className="rounded bg-[#FAF9F5] px-1.5 py-0.5 font-medium text-[#6B665C] ring-1 ring-[#EAE5DA]">
                        DIFF(120) {fmtPct(d.entrySnapshot.diff120)}
                      </span>
                    ) : null}
                  </div>

                  {/* Diagnostics Bullet Lists */}
                  <div className="mt-2.5 space-y-1 text-[11.5px] leading-relaxed">
                    {d.positives.map((p, idx) => (
                      <div key={`p-${idx}`} className="text-[#15803D]">
                        ✓ {p}
                      </div>
                    ))}
                    {d.mistakes.map((m, idx) => (
                      <div key={`m-${idx}`} className="text-[#B91C1C]">
                        ✕ {m}
                      </div>
                    ))}
                    {d.exitNotes.map((n, idx) => (
                      <div key={`e-${idx}`} className="text-[#524E46]">
                        • 出场：{n}
                      </div>
                    ))}
                  </div>

                  <div className="mt-2 rounded-xl bg-[#FAF9F5] px-3 py-2 text-[11.5px] leading-relaxed text-[#524E46]">
                    <strong className="text-[#C6613F]">复盘点评：</strong>
                    {d.suggestion}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : null}

        {/* Tab 3: Complete Buy/Sell Action Log */}
        {activeTab === "actions" ? (
          <div className="px-5 py-4 text-xs">
            {actions.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#8A8377]">
                本次训练尚未记录任何买卖操作。
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#F2EFE8] text-[10.5px] font-semibold text-[#8A8377]">
                      <th className="py-1.5 pr-2">#</th>
                      <th className="py-1.5 pr-2">操作</th>
                      <th className="py-1.5 pr-2">K线日期</th>
                      <th className="py-1.5 pr-2">价格</th>
                      <th className="py-1.5 pr-2">当时双均线 & MACD</th>
                      <th className="py-1.5 text-right">平仓收益</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F6F3EC] tabular-nums">
                    {actions.map((act, i) => {
                      const meta = formatActionLabel(act.action);
                      return (
                        <tr key={act.id}>
                          <td className="py-2 pr-2 font-semibold text-[#8A8377]">{i + 1}</td>
                          <td className="py-2 pr-2">
                            <span className={`rounded px-1.5 py-0.5 text-[10.5px] font-bold ${meta.cls}`}>
                              {meta.text}
                            </span>
                          </td>
                          <td className="py-2 pr-2 font-medium text-[#141413]">{act.barLabel}</td>
                          <td className="py-2 pr-2 font-bold text-[#141413]">{fmtPrice(act.price)}</td>
                          <td className="py-2 pr-2 text-[11px] text-[#6B665C]">
                            TOC {act.snapshot.tocBullScore}:{act.snapshot.tocBearScore} ·{" "}
                            {act.snapshot.maAlignment === "bull"
                              ? "多头"
                              : act.snapshot.maAlignment === "bear"
                                ? "空头"
                                : "缠绕"}{" "}
                            · {formatMacdBadge(act.snapshot)}
                            {act.snapshot.diff120 != null ? ` · DIFF ${fmtPct(act.snapshot.diff120)}` : ""}
                          </td>
                          <td className={`py-2 text-right font-extrabold ${pctTone(act.returnPct)}`}>
                            {act.returnPct != null ? fmtPct(act.returnPct) : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}
      </div>

      {inspectedTradeNum != null ? (
        <DualMaTradeChartModal
          ticker={ticker}
          timeframe={timeframe}
          bars={chartBars}
          loadingBars={loadingChartBars}
          diagnoses={review.tradeDiagnoses}
          initialTradeNumber={inspectedTradeNum}
          onClose={() => setInspectedTradeNum(null)}
        />
      ) : null}
    </div>
  );
}

export function DualMaReplaySummaryModal({
  ticker,
  timeframe,
  timeframeLabel,
  chartBars,
  startLabel,
  currentLabel,
  finished,
  savedToHistory,
  stats,
  review,
  actions,
  onContinue,
  onRestartPick,
  onRandomReplayNow,
  onOpenHistory,
  onConfirmExit,
}: {
  ticker: string;
  timeframe: DualMaTimeframe;
  timeframeLabel: string;
  chartBars: DualMaBar[];
  startLabel: string;
  currentLabel: string;
  finished: boolean;
  savedToHistory?: boolean;
  stats: ReplayStats;
  review: ReplaySessionReview;
  actions: ReplayActionEvent[];
  onContinue: () => void;
  onRestartPick: () => void;
  onRandomReplayNow: () => void;
  onOpenHistory?: () => void;
  onConfirmExit: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-60 flex items-center justify-center bg-black/35 p-3 backdrop-blur-[2px] sm:p-4"
      onClick={onContinue}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-[#E6E1D6] bg-white shadow-[0_24px_64px_rgba(20,20,19,0.22)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2EFE8] bg-[#FAF9F5] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="h-4 w-1 rounded-full bg-[#C6613F]" />
            <h3 className="text-base font-bold tracking-tight text-[#141413]">
              {ticker} ({timeframeLabel}) · {finished ? "波段训练总结报告" : "实时复盘诊断与统计"}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            {savedToHistory ? (
              <span className="rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#15803D]">
                已自动保存 · 保留 90 天
              </span>
            ) : null}
            <span className="rounded-full border border-[#E6E1D6] bg-white px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-[#6B665C]">
              {startLabel} → {currentLabel}
            </span>
          </div>
        </div>

        <ReplayReviewDetailBody
          ticker={ticker}
          timeframe={timeframe}
          chartBars={chartBars}
          stats={stats}
          review={review}
          actions={actions}
          defaultTab="summary"
        />

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F2EFE8] bg-[#FAF9F5]/70 px-5 py-3">
          <div>
            {onOpenHistory ? (
              <button
                type="button"
                onClick={onOpenHistory}
                className="rounded-xl border border-[#E6E1D6] bg-white px-3 py-1.5 text-xs font-semibold text-[#6B665C] transition-colors hover:border-[#C6613F]/50 hover:text-[#C6613F]"
              >
                查看 90 天训练历史
              </button>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!finished ? (
              <button
                type="button"
                onClick={onContinue}
                className="rounded-xl border border-[#E6E1D6] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#141413] transition-colors hover:border-[#141413]/40"
              >
                继续当前回放
              </button>
            ) : null}
            <button
              type="button"
              onClick={onRandomReplayNow}
              className="rounded-xl border border-[#C6613F]/40 bg-[#FDF4F0] px-3.5 py-1.5 text-xs font-semibold text-[#C6613F] transition-colors hover:bg-[#C6613F] hover:text-white"
            >
              随机再练一段
            </button>
            <button
              type="button"
              onClick={onRestartPick}
              className="rounded-xl border border-[#E6E1D6] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#141413] transition-colors hover:border-[#141413]/40"
            >
              手动选波段
            </button>
            <button
              type="button"
              onClick={onConfirmExit}
              className="rounded-xl bg-[#141413] px-4 py-1.5 text-xs font-bold text-white transition-opacity hover:opacity-90"
            >
              退出回放
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
