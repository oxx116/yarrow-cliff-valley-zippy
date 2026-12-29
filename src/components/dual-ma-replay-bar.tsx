import { useMemo } from "react";
import type { DualMaBar } from "@/lib/dual-ma-core";
import type {
  ReplayClosedTrade,
  ReplayPhase,
  ReplayPosition,
  ReplayStats,
  ReplayTradeSide,
} from "@/lib/replay-core";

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
  openPosition,
  closedTrades,
  stats,
  onPickModeChange,
  onChangeStartIdx,
  onChangeEndIdx,
  onQuickRange,
  onRandomRange,
  onStartPlaying,
  onStepPrev,
  onStepNext,
  onToggleAutoPlay,
  onChangeSpeed,
  onOpenPosition,
  onClosePosition,
  onOpenSummary,
  onRequestExit,
}: {
  bars: DualMaBar[];
  phase: ReplayPhase;
  startIdx: number;
  endIdx: number;
  currentIdx: number;
  isAutoPlaying: boolean;
  speed: ReplaySpeed;
  openPosition: ReplayPosition | null;
  closedTrades: ReplayClosedTrade[];
  stats: ReplayStats;
  onPickModeChange: (next: "picking-start" | "picking-end") => void;
  onChangeStartIdx: (idx: number) => void;
  onChangeEndIdx: (idx: number) => void;
  onQuickRange: (spanBars: number) => void;
  onRandomRange: () => void;
  onStartPlaying: () => void;
  onStepPrev: () => void;
  onStepNext: () => void;
  onToggleAutoPlay: () => void;
  onChangeSpeed: (speed: ReplaySpeed) => void;
  onOpenPosition: (side: ReplayTradeSide) => void;
  onClosePosition: () => void;
  onOpenSummary: () => void;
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
              onClick={() => onQuickRange(60)}
              className="rounded-md border border-[#E6E1D6] bg-white px-2 py-0.5 font-medium text-[#6B665C] hover:border-[#C6613F]/50 hover:text-[#141413]"
            >
              近60根
            </button>
            <button
              type="button"
              onClick={() => onQuickRange(120)}
              className="rounded-md border border-[#E6E1D6] bg-white px-2 py-0.5 font-medium text-[#6B665C] hover:border-[#C6613F]/50 hover:text-[#141413]"
            >
              近120根
            </button>
            <button
              type="button"
              onClick={onRandomRange}
              className="rounded-md border border-[#E6E1D6] bg-white px-2 py-0.5 font-medium text-[#C6613F] hover:border-[#C6613F] hover:bg-[#FDF4F0]"
            >
              随机波段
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

      {/* Center / Right: Simulated Trading Actions + Live Return Stats + Exit */}
      <div className="flex flex-wrap items-center gap-1.5">
        {openPosition == null ? (
          <>
            <button
              type="button"
              onClick={() => onOpenPosition("long")}
              title="按当前 K 线收盘价模拟开多"
              className="inline-flex h-7 items-center rounded-lg border border-[#15803D]/30 bg-[#ECFDF5] px-2.5 text-[11.5px] font-bold text-[#15803D] transition-colors hover:bg-[#15803D] hover:text-white"
            >
              买入做多
            </button>
            <button
              type="button"
              onClick={() => onOpenPosition("short")}
              title="按当前 K 线收盘价模拟开空"
              className="inline-flex h-7 items-center rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] px-2.5 text-[11.5px] font-bold text-[#DC2626] transition-colors hover:bg-[#DC2626] hover:text-white"
            >
              卖出做空
            </button>
          </>
        ) : (
          <div className="flex items-center gap-1.5">
            <span
              className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2 text-[11px] font-semibold tabular-nums ${
                openPosition.side === "long"
                  ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#15803D]"
                  : "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
              }`}
            >
              <span>{openPosition.side === "long" ? "持多" : "持空"}</span>
              <span>@{fmtPrice(openPosition.entryPrice)}</span>
              <strong className={pctTone(stats.openReturnPct)}>
                {fmtPct(stats.openReturnPct)}
              </strong>
            </span>
            <button
              type="button"
              onClick={onClosePosition}
              title="按当前 K 线收盘价平仓结算"
              className="inline-flex h-7 items-center rounded-lg bg-[#C6613F] px-2.5 text-[11.5px] font-bold text-white transition-opacity hover:opacity-90"
            >
              平仓结算
            </button>
          </div>
        )}

        {/* Live Cumulative Return Stats */}
        <button
          type="button"
          onClick={onOpenSummary}
          title="点击查看完整收益率统计与逐笔交易明细"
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
            波段{" "}
            <strong className={`font-semibold ${pctTone(stats.buyAndHoldPct)}`}>
              {fmtPct(stats.buyAndHoldPct)}
            </strong>
          </span>
          <span className="rounded bg-[#FAF9F5] px-1.5 py-0.5 text-[10px] font-semibold text-[#6B665C]">
            明细 ({closedTrades.length + (openPosition ? 1 : 0)})
          </span>
        </button>

        {/* Mid-way Exit Button */}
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

export function DualMaReplaySummaryModal({
  ticker,
  timeframeLabel,
  startLabel,
  currentLabel,
  finished,
  stats,
  closedTrades,
  openPosition,
  currentPrice,
  onContinue,
  onRestartPick,
  onConfirmExit,
}: {
  ticker: string;
  timeframeLabel: string;
  startLabel: string;
  currentLabel: string;
  finished: boolean;
  stats: ReplayStats;
  closedTrades: ReplayClosedTrade[];
  openPosition: ReplayPosition | null;
  currentPrice: number;
  onContinue: () => void;
  onRestartPick: () => void;
  onConfirmExit: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-60 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
      onClick={onContinue}
    >
      <div
        className="flex max-h-[84vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#E6E1D6] bg-white shadow-[0_24px_64px_rgba(20,20,19,0.22)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2EFE8] bg-[#FAF9F5] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="h-4 w-1 rounded-full bg-[#C6613F]" />
            <h3 className="text-base font-bold tracking-tight text-[#141413]">
              {ticker} ({timeframeLabel}) · {finished ? "波段复盘成绩单" : "复盘收益率统计"}
            </h3>
          </div>
          <span className="rounded-full border border-[#E6E1D6] bg-white px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-[#6B665C]">
            {startLabel} → {currentLabel}
          </span>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 gap-2.5 border-b border-[#F2EFE8] px-5 py-3.5 sm:grid-cols-4">
          <div className="rounded-2xl border border-[#F2EFE8] bg-[#FAF9F5]/80 px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-[#6B665C]">复盘总收益率</div>
            <div className={`mt-1 text-xl font-extrabold tabular-nums ${pctTone(stats.totalReturnPct)}`}>
              {fmtPct(stats.totalReturnPct)}
            </div>
            <div className="mt-0.5 text-[10px] text-[#8A8377]">
              已平仓 {fmtPct(stats.realizedReturnPct)}
            </div>
          </div>

          <div className="rounded-2xl border border-[#F2EFE8] bg-[#FAF9F5]/80 px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-[#6B665C]">波段买持基准</div>
            <div className={`mt-1 text-xl font-extrabold tabular-nums ${pctTone(stats.buyAndHoldPct)}`}>
              {fmtPct(stats.buyAndHoldPct)}
            </div>
            <div className="mt-0.5 text-[10px] tabular-nums text-[#8A8377]">
              超额 {fmtPct(stats.excessReturnPct)}
            </div>
          </div>

          <div className="rounded-2xl border border-[#F2EFE8] bg-[#FAF9F5]/80 px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-[#6B665C]">胜率 / 笔数</div>
            <div className="mt-1 text-xl font-extrabold tabular-nums text-[#141413]">
              {stats.winRatePct != null ? `${stats.winRatePct.toFixed(0)}%` : "—"}
            </div>
            <div className="mt-0.5 text-[10px] tabular-nums text-[#8A8377]">
              {stats.winCount} 盈 / {stats.lossCount} 亏（共 {stats.tradeCount} 笔）
            </div>
          </div>

          <div className="rounded-2xl border border-[#F2EFE8] bg-[#FAF9F5]/80 px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-[#6B665C]">最大回撤</div>
            <div className="mt-1 text-xl font-extrabold tabular-nums text-[#B45309]">
              -{stats.maxDrawdownPct.toFixed(2)}%
            </div>
            <div className="mt-0.5 text-[10px] text-[#8A8377]">按逐根收盘净值计算</div>
          </div>
        </div>

        {/* Trade History Table */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
          {closedTrades.length === 0 && !openPosition ? (
            <div className="py-10 text-center text-xs text-[#8A8377]">
              本次回放尚未执行模拟买卖，可在回放栏点击「买入做多」或「卖出做空」记录训练操作。
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#F2EFE8] text-[10.5px] font-semibold text-[#8A8377]">
                    <th className="py-1.5 pr-2">#</th>
                    <th className="py-1.5 pr-2">方向</th>
                    <th className="py-1.5 pr-2">入场</th>
                    <th className="py-1.5 pr-2">出场</th>
                    <th className="py-1.5 pr-2 text-right">持有</th>
                    <th className="py-1.5 text-right">收益率</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F6F3EC] tabular-nums">
                  {closedTrades.map((tr, i) => (
                    <tr key={tr.id}>
                      <td className="py-2 pr-2 font-semibold text-[#8A8377]">{i + 1}</td>
                      <td className="py-2 pr-2">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10.5px] font-bold ${
                            tr.side === "long"
                              ? "bg-[#ECFDF5] text-[#15803D]"
                              : "bg-[#FEF2F2] text-[#DC2626]"
                          }`}
                        >
                          {tr.side === "long" ? "做多" : "做空"}
                        </span>
                      </td>
                      <td className="py-2 pr-2 text-[#141413]">
                        <span className="font-semibold">{fmtPrice(tr.entryPrice)}</span>
                        <span className="ml-1.5 text-[10.5px] text-[#8A8377]">{tr.entryLabel}</span>
                      </td>
                      <td className="py-2 pr-2 text-[#141413]">
                        <span className="font-semibold">{fmtPrice(tr.exitPrice)}</span>
                        <span className="ml-1.5 text-[10.5px] text-[#8A8377]">{tr.exitLabel}</span>
                      </td>
                      <td className="py-2 pr-2 text-right text-[#6B665C]">{tr.barsHeld} 根</td>
                      <td className={`py-2 text-right font-extrabold ${pctTone(tr.returnPct)}`}>
                        {fmtPct(tr.returnPct)}
                      </td>
                    </tr>
                  ))}
                  {openPosition ? (
                    <tr className="bg-[#FAF9F5]/80">
                      <td className="py-2 pr-2 font-semibold text-[#C6613F]">
                        {closedTrades.length + 1}
                      </td>
                      <td className="py-2 pr-2">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10.5px] font-bold ${
                            openPosition.side === "long"
                              ? "bg-[#ECFDF5] text-[#15803D]"
                              : "bg-[#FEF2F2] text-[#DC2626]"
                          }`}
                        >
                          {openPosition.side === "long" ? "持多" : "持空"}
                        </span>
                      </td>
                      <td className="py-2 pr-2 text-[#141413]">
                        <span className="font-semibold">{fmtPrice(openPosition.entryPrice)}</span>
                        <span className="ml-1.5 text-[10.5px] text-[#8A8377]">
                          {openPosition.entryLabel}
                        </span>
                      </td>
                      <td className="py-2 pr-2 text-[#6B665C]">
                        <span className="font-semibold">{fmtPrice(currentPrice)}</span>
                        <span className="ml-1.5 text-[10.5px] text-[#C6613F]">
                          {finished ? "波段结束市价" : "未平仓浮盈"}
                        </span>
                      </td>
                      <td className="py-2 pr-2 text-right text-[#6B665C]">持仓中</td>
                      <td className={`py-2 text-right font-extrabold ${pctTone(stats.openReturnPct)}`}>
                        {fmtPct(stats.openReturnPct)}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#F2EFE8] bg-[#FAF9F5]/70 px-5 py-3">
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
            onClick={onRestartPick}
            className="rounded-xl border border-[#C6613F]/40 bg-[#FDF4F0] px-3.5 py-1.5 text-xs font-semibold text-[#C6613F] transition-colors hover:bg-[#C6613F] hover:text-white"
          >
            重选波段再练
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
  );
}
