import { useEffect, useMemo, useRef, useState } from "react";
import {
  getShortInterest,
  type ShortInterestPayload,
  type ShortInterestPoint,
} from "@/lib/short-interest";

const FLOAT_COLOR = "#DC2626"; // Crimson red — Short % of Float (空头占流通股比例)
const OUT_COLOR = "#2563EB"; // Cobalt blue — Short % of Shares Out (空头头寸占总股本比例)

function fmtPct(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return `${v.toFixed(2)}%`;
}

function fmtDeltaPp(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v) || Math.abs(v) < 0.005) return "";
  return `${v > 0 ? "+" : ""}${v.toFixed(2)}`;
}

function fmtShares(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v) || v <= 0) return "—";
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2)}B`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return String(Math.round(v));
}

function fmtShortDate(date: string): string {
  if (!date) return "";
  return date.length >= 10 ? date.slice(5) : date;
}

function fmtYearMonth(date: string): string {
  if (!date || date.length < 7) return date;
  const [y, m] = date.split("-");
  return `${y}/${m}`;
}

function buildPolyline(
  points: ShortInterestPoint[],
  getter: (p: ShortInterestPoint) => number | null,
  toX: (i: number) => number,
  toY: (v: number) => number,
  baseY: number,
): { linePath: string; areaPath: string; firstIdx: number; lastIdx: number } {
  let linePath = "";
  let firstIdx = -1;
  let lastIdx = -1;
  let started = false;
  for (let i = 0; i < points.length; i += 1) {
    const v = getter(points[i]);
    if (v == null || !Number.isFinite(v)) {
      started = false;
      continue;
    }
    const x = toX(i).toFixed(1);
    const y = toY(v).toFixed(1);
    linePath += started ? ` L${x} ${y}` : `M${x} ${y}`;
    if (firstIdx < 0) firstIdx = i;
    lastIdx = i;
    started = true;
  }
  let areaPath = "";
  if (linePath && firstIdx >= 0 && lastIdx > firstIdx) {
    areaPath = `${linePath} L${toX(lastIdx).toFixed(1)} ${baseY.toFixed(1)} L${toX(firstIdx).toFixed(1)} ${baseY.toFixed(1)} Z`;
  }
  return { linePath, areaPath, firstIdx, lastIdx };
}

function computeRange(points: ShortInterestPoint[]): { min: number; max: number } {
  const vals: number[] = [];
  for (const p of points) {
    if (p.shortPctFloat != null && Number.isFinite(p.shortPctFloat)) vals.push(p.shortPctFloat);
    if (p.shortPctOut != null && Number.isFinite(p.shortPctOut)) vals.push(p.shortPctOut);
  }
  if (vals.length === 0) return { min: 0, max: 5 };
  const rawMin = Math.min(...vals);
  const rawMax = Math.max(...vals);
  const span = Math.max(0.25, rawMax - rawMin);
  const min = Math.max(0, rawMin - span * 0.18);
  const max = rawMax + span * 0.18;
  return { min, max };
}

/** Full-size interactive 3-year dual-line modal inspired by Bloomberg Short Interest chart */
function ExpandedShortInterestModal({
  data,
  onClose,
}: {
  data: ShortInterestPayload;
  onClose: () => void;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [spanMode, setSpanMode] = useState<"3y" | "1y">("3y");
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const pts = useMemo(() => {
    if (spanMode === "1y" && data.points.length > 25) {
      return data.points.slice(data.points.length - 25);
    }
    return data.points;
  }, [data.points, spanMode]);
  const W = 720;
  const H = 268;
  const padL = 14;
  const padR = 54;
  const padT = 24;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const { min, max } = useMemo(() => computeRange(pts), [pts]);
  const span = Math.max(0.01, max - min);
  const toX = (i: number) =>
    pts.length <= 1 ? padL + plotW / 2 : padL + (i / (pts.length - 1)) * plotW;
  const toY = (v: number) => padT + ((max - v) / span) * plotH;

  const floatGeom = useMemo(
    () => buildPolyline(pts, (p) => p.shortPctFloat, toX, toY, H - padB),
    [pts, min, max],
  );
  const outGeom = useMemo(
    () => buildPolyline(pts, (p) => p.shortPctOut, toX, toY, H - padB),
    [pts, min, max],
  );

  // High & low points on primary series (Short % of Float, falling back to Short % of Out)
  const { hiIdx, loIdx, hiVal, loVal } = useMemo(() => {
    let hiI = -1;
    let loI = -1;
    let hiV = -Infinity;
    let loV = Infinity;
    for (let i = 0; i < pts.length; i += 1) {
      const v = pts[i].shortPctFloat ?? pts[i].shortPctOut;
      if (v == null || !Number.isFinite(v)) continue;
      if (v > hiV) {
        hiV = v;
        hiI = i;
      }
      if (v < loV) {
        loV = v;
        loI = i;
      }
    }
    return {
      hiIdx: hiI,
      loIdx: loI,
      hiVal: Number.isFinite(hiV) ? hiV : null,
      loVal: Number.isFinite(loV) ? loV : null,
    };
  }, [pts]);

  const yTicks = useMemo(() => {
    const count = 4;
    const arr: number[] = [];
    for (let i = 0; i <= count; i += 1) {
      arr.push(min + (span * i) / count);
    }
    return arr;
  }, [min, span]);

  const xTickIndices = useMemo(() => {
    if (pts.length <= 1) return pts.length === 1 ? [0] : [];
    const target = Math.min(6, pts.length);
    const set = new Set<number>();
    for (let k = 0; k < target; k += 1) {
      set.add(Math.round((k * (pts.length - 1)) / (target - 1)));
    }
    return [...set];
  }, [pts]);

  const activePoint =
    hoverIdx != null && pts[hoverIdx] ? pts[hoverIdx] : pts[pts.length - 1] ?? null;

  const handleMove = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg || pts.length === 0) return;
    const rect = svg.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * W;
    const t = Math.max(0, Math.min(1, (relX - padL) / Math.max(1, plotW)));
    const idx = Math.round(t * Math.max(0, pts.length - 1));
    setHoverIdx(idx);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl overflow-hidden rounded-3xl border border-[#E6E1D6] bg-white shadow-[0_24px_64px_rgba(20,20,19,0.22)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F2EFE8] bg-[#FAF9F5] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="h-4 w-1 rounded-full bg-[#DC2626]" />
            <h3 className="text-base font-bold tracking-tight text-[#141413]">
              {data.ticker} · {spanMode === "3y" ? "近 3 年" : "近 1 年"}空头比例走势
            </h3>
            {data.asOfDate ? (
              <span className="rounded-full border border-[#E6E1D6] bg-white px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#6B665C]">
                截至 {data.asOfDate}
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            {data.points.length > 25 ? (
              <div className="inline-flex rounded-lg border border-[#E6E1D6] bg-white p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setSpanMode("3y");
                    setHoverIdx(null);
                  }}
                  className={`rounded-md px-2 py-0.5 font-semibold transition-colors ${
                    spanMode === "3y" ? "bg-[#141413] text-white" : "text-[#6B665C] hover:text-[#141413]"
                  }`}
                >
                  近 3 年
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSpanMode("1y");
                    setHoverIdx(null);
                  }}
                  className={`rounded-md px-2 py-0.5 font-semibold transition-colors ${
                    spanMode === "1y" ? "bg-[#141413] text-white" : "text-[#6B665C] hover:text-[#141413]"
                  }`}
                >
                  近 1 年
                </button>
              </div>
            ) : null}
            <a
              href={data.yahooUrl}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-[#E6E1D6] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#6B665C] transition-colors hover:border-[#C6613F]/50 hover:text-[#C6613F]"
            >
              Yahoo 关键统计 ↗
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭"
              className="grid size-7 place-items-center rounded-lg border border-[#E6E1D6] bg-white text-[#6B665C] transition-colors hover:text-[#141413]"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Bloomberg-style Legend / KPI Bar (updates live on hover) */}
        <div className="grid grid-cols-2 gap-2.5 border-b border-[#F2EFE8] px-5 py-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[#F2EFE8] bg-[#FAF9F5]/75 px-3 py-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#6B665C]">
              <span className="inline-block size-2 rounded-xs" style={{ backgroundColor: FLOAT_COLOR }} />
              <span>空头占流通股比例</span>
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-xl font-extrabold tabular-nums text-[#DC2626]">
                {fmtPct(activePoint?.shortPctFloat ?? data.shortPctFloat)}
              </span>
              {hoverIdx == null && data.shortPctFloatDelta != null && Math.abs(data.shortPctFloatDelta) >= 0.01 ? (
                <span
                  className={`text-[11px] font-semibold tabular-nums ${
                    data.shortPctFloatDelta > 0 ? "text-[#DC2626]" : "text-[#15803D]"
                  }`}
                >
                  {fmtDeltaPp(data.shortPctFloatDelta)}%
                </span>
              ) : null}
            </div>
            <div className="mt-0.5 text-[10px] text-[#8A8377]">Short % of Float</div>
          </div>

          <div className="rounded-xl border border-[#F2EFE8] bg-[#FAF9F5]/75 px-3 py-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#6B665C]">
              <span className="inline-block size-2 rounded-xs" style={{ backgroundColor: OUT_COLOR }} />
              <span>空头头寸占总股本</span>
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-xl font-extrabold tabular-nums text-[#2563EB]">
                {fmtPct(activePoint?.shortPctOut ?? data.shortPctOut)}
              </span>
              {hoverIdx == null && data.shortPctOutDelta != null && Math.abs(data.shortPctOutDelta) >= 0.01 ? (
                <span
                  className={`text-[11px] font-semibold tabular-nums ${
                    data.shortPctOutDelta > 0 ? "text-[#DC2626]" : "text-[#15803D]"
                  }`}
                >
                  {fmtDeltaPp(data.shortPctOutDelta)}%
                </span>
              ) : null}
            </div>
            <div className="mt-0.5 text-[10px] text-[#8A8377]">Short % of Shares Out</div>
          </div>

          <div className="rounded-xl border border-[#F2EFE8] bg-[#FAF9F5]/75 px-3 py-2">
            <div className="text-[11px] font-semibold text-[#6B665C]">
              做空股数{activePoint ? ` (${fmtShortDate(activePoint.date)})` : ""}
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-xl font-extrabold tabular-nums text-[#141413]">
                {fmtShares(activePoint?.shortShares ?? data.sharesShort)}
              </span>
              {activePoint?.changePct != null ? (
                <span
                  className={`text-[11px] font-semibold tabular-nums ${
                    activePoint.changePct > 0 ? "text-[#DC2626]" : "text-[#15803D]"
                  }`}
                >
                  {activePoint.changePct > 0 ? "+" : ""}
                  {activePoint.changePct.toFixed(1)}%
                </span>
              ) : null}
            </div>
            <div className="mt-0.5 text-[10px] tabular-nums text-[#8A8377]">
              流通股 {fmtShares(data.floatShares)} · 总股本 {fmtShares(data.sharesOutstanding)}
            </div>
          </div>

          <div className="rounded-xl border border-[#F2EFE8] bg-[#FAF9F5]/75 px-3 py-2">
            <div className="text-[11px] font-semibold text-[#6B665C]">
              回补天数 · {spanMode === "3y" ? "近3年" : "近1年"}区间
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-xl font-extrabold tabular-nums text-[#141413]">
                {activePoint?.daysToCover != null
                  ? `${activePoint.daysToCover.toFixed(2)} 天`
                  : data.daysToCover != null
                    ? `${data.daysToCover.toFixed(2)} 天`
                    : "—"}
              </span>
            </div>
            <div className="mt-0.5 text-[10px] tabular-nums text-[#8A8377]">
              高 {fmtPct(hiVal)} / 低 {fmtPct(loVal)}
            </div>
          </div>
        </div>

        {/* Full Dual-Line SVG Chart */}
        <div className="relative px-4 pt-3 pb-2">
          {pts.length >= 2 ? (
            <svg
              ref={svgRef}
              viewBox={`0 0 ${W} ${H}`}
              className="h-[260px] w-full cursor-crosshair select-none"
              onMouseMove={(e) => handleMove(e.clientX)}
              onMouseLeave={() => setHoverIdx(null)}
            >
              <defs>
                <linearGradient id="shortFloatAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={FLOAT_COLOR} stopOpacity="0.14" />
                  <stop offset="100%" stopColor={FLOAT_COLOR} stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Horizontal Gridlines & Right Y-Axis % Labels */}
              {yTicks.map((val, idx) => {
                const y = toY(val);
                return (
                  <g key={idx}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={W - padR}
                      y2={y}
                      stroke="#ECE8DF"
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                    <text
                      x={W - padR + 7}
                      y={y + 3.5}
                      fontSize="10.5"
                      fill="#8A8377"
                      fontFamily="ui-sans-serif, -apple-system, sans-serif"
                    >
                      {val.toFixed(2)}%
                    </text>
                  </g>
                );
              })}

              {/* X-Axis Month Labels */}
              {xTickIndices.map((idx) => {
                const x = toX(idx);
                return (
                  <g key={idx}>
                    <line
                      x1={x}
                      y1={padT}
                      x2={x}
                      y2={H - padB}
                      stroke="#F4F1EA"
                      strokeWidth="1"
                    />
                    <text
                      x={x}
                      y={H - 9}
                      textAnchor="middle"
                      fontSize="10.5"
                      fill="#8A8377"
                      fontFamily="ui-sans-serif, -apple-system, sans-serif"
                    >
                      {fmtYearMonth(pts[idx].date)}
                    </text>
                  </g>
                );
              })}

              {/* Area under primary Float % curve */}
              {floatGeom.areaPath ? (
                <path d={floatGeom.areaPath} fill="url(#shortFloatAreaGrad)" />
              ) : null}

              {/* Secondary Line: Short % of Shares Outstanding */}
              {outGeom.linePath ? (
                <path
                  d={outGeom.linePath}
                  fill="none"
                  stroke={OUT_COLOR}
                  strokeWidth="1.9"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ) : null}

              {/* Primary Line: Short % of Float */}
              {floatGeom.linePath ? (
                <path
                  d={floatGeom.linePath}
                  fill="none"
                  stroke={FLOAT_COLOR}
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ) : null}

              {/* Hi / Low Bloomberg-style callouts */}
              {hiIdx >= 0 && hiVal != null ? (() => {
                const hx = toX(hiIdx);
                const hy = toY(hiVal);
                const anchor = hx > W - padR - 75 ? "end" : hx < padL + 60 ? "start" : "middle";
                return (
                  <g>
                    <circle cx={hx} cy={hy} r="3.2" fill={FLOAT_COLOR} stroke="#FFFFFF" strokeWidth="1.2" />
                    <text
                      x={hx}
                      y={Math.max(13, hy - 7)}
                      textAnchor={anchor}
                      fontSize="10.5"
                      fontWeight="700"
                      fill="#B91C1C"
                    >
                      高 {hiVal.toFixed(2)}%
                    </text>
                  </g>
                );
              })() : null}

              {loIdx >= 0 && loVal != null && loIdx !== hiIdx ? (() => {
                const lx = toX(loIdx);
                const ly = toY(loVal);
                const anchor = lx > W - padR - 75 ? "end" : lx < padL + 60 ? "start" : "middle";
                return (
                  <g>
                    <circle cx={lx} cy={ly} r="3.2" fill="#0F766E" stroke="#FFFFFF" strokeWidth="1.2" />
                    <text
                      x={lx}
                      y={Math.min(H - padB - 4, ly + 14)}
                      textAnchor={anchor}
                      fontSize="10.5"
                      fontWeight="700"
                      fill="#0F766E"
                    >
                      低 {loVal.toFixed(2)}%
                    </text>
                  </g>
                );
              })() : null}

              {/* Interactive Crosshair & Active Dots */}
              {hoverIdx != null && pts[hoverIdx] ? (() => {
                const pt = pts[hoverIdx];
                const cx = toX(hoverIdx);
                const yF = pt.shortPctFloat != null ? toY(pt.shortPctFloat) : null;
                const yO = pt.shortPctOut != null ? toY(pt.shortPctOut) : null;
                return (
                  <g>
                    <line
                      x1={cx}
                      y1={padT}
                      x2={cx}
                      y2={H - padB}
                      stroke="#141413"
                      strokeOpacity="0.32"
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                    {yO != null ? (
                      <circle cx={cx} cy={yO} r="4" fill={OUT_COLOR} stroke="#FFFFFF" strokeWidth="1.5" />
                    ) : null}
                    {yF != null ? (
                      <circle cx={cx} cy={yF} r="4.3" fill={FLOAT_COLOR} stroke="#FFFFFF" strokeWidth="1.5" />
                    ) : null}
                    <rect
                      x={Math.max(padL, Math.min(W - padR - 76, cx - 38))}
                      y={H - padB + 4}
                      width="76"
                      height="18"
                      rx="4"
                      fill="#141413"
                    />
                    <text
                      x={Math.max(padL + 38, Math.min(W - padR - 38, cx))}
                      y={H - padB + 16}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="600"
                      fill="#FFFFFF"
                    >
                      {pt.date}
                    </text>
                  </g>
                );
              })() : null}
            </svg>
          ) : (
            <div className="grid h-44 place-items-center text-xs text-[#8A8377]">
              当前标的暂无足够的半月度历史空头记录
            </div>
          )}
        </div>

        {/* Footer attribution */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F2EFE8] bg-[#FAF9F5]/65 px-5 py-2.5 text-[11px] text-[#8A8377]">
          <span>
            数据来源：Yahoo Finance Key Statistics（最新占比与股本）+ FINRA 官方半月度空头持仓（共 {pts.length} 期，已做拆股还原）
          </span>
          <span>按 ESC 关闭</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Compact 1-year Dual-Line Short Interest Widget designed to sit cleanly inside
 * the stock detail header bar (between Ticker Identity and Price), with live hover
 * scrubbing and click-to-expand full Bloomberg-style chart modal.
 */
export function ShortInterestWidget({ ticker }: { ticker: string }) {
  const [data, setData] = useState<ShortInterestPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const miniSvgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setData(null);
    setHoverIdx(null);
    setModalOpen(false);
    getShortInterest({ data: { ticker } })
      .then((res) => {
        if (alive) setData(res);
      })
      .catch(() => {
        if (alive) setData(null);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [ticker]);

  const pts = data?.points ?? [];
  const { min, max } = useMemo(() => computeRange(pts), [pts]);
  const span = Math.max(0.01, max - min);

  const W = 220;
  const H = 56;
  const padX = 4;
  const padY = 6;
  const toX = (i: number) =>
    pts.length <= 1 ? W / 2 : padX + (i / (pts.length - 1)) * (W - padX * 2);
  const toY = (v: number) => padY + ((max - v) / span) * (H - padY * 2);

  const floatGeom = useMemo(
    () => buildPolyline(pts, (p) => p.shortPctFloat, toX, toY, H - padY),
    [pts, min, max],
  );
  const outGeom = useMemo(
    () => buildPolyline(pts, (p) => p.shortPctOut, toX, toY, H - padY),
    [pts, min, max],
  );

  if (loading) {
    return (
      <div className="flex h-[68px] min-w-[260px] flex-1 max-w-[440px] animate-pulse items-center gap-3 rounded-2xl border border-[#ECE8DF] bg-[#FAF9F5]/80 px-3.5 py-2">
        <div className="w-[126px] space-y-1.5">
          <div className="h-3 w-24 rounded bg-[#ECE8DF]" />
          <div className="h-3 w-20 rounded bg-[#ECE8DF]" />
          <div className="h-2.5 w-16 rounded bg-[#F2EFE8]" />
        </div>
        <div className="h-[46px] flex-1 rounded-lg bg-[#F2EFE8]" />
      </div>
    );
  }

  const hasAny =
    data != null &&
    (data.shortPctFloat != null || data.shortPctOut != null || data.points.length > 0);

  if (!hasAny || !data) {
    return null;
  }

  const activePoint = hoverIdx != null && pts[hoverIdx] ? pts[hoverIdx] : null;
  const displayFloat = activePoint ? activePoint.shortPctFloat : data.shortPctFloat;
  const displayOut = activePoint ? activePoint.shortPctOut : data.shortPctOut;
  const displayShares = activePoint ? activePoint.shortShares : data.sharesShort;
  const displayDate = activePoint ? activePoint.date : data.asOfDate;

  const handleMiniMove = (clientX: number) => {
    const svg = miniSvgRef.current;
    if (!svg || pts.length === 0) return;
    const rect = svg.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * W;
    const t = Math.max(0, Math.min(1, (relX - padX) / Math.max(1, W - padX * 2)));
    setHoverIdx(Math.round(t * Math.max(0, pts.length - 1)));
  };

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        onClick={() => setModalOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setModalOpen(true);
          }
        }}
        title="点击查看近 3 年完整做空/空头比例走势图（数据来源：Yahoo Key Statistics + FINRA）"
        className="group flex min-w-[300px] flex-1 max-w-[500px] cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[#E6E1D6]/90 bg-[#FAF9F5]/80 px-3.5 py-2 transition-all hover:border-[#C6613F]/45 hover:bg-[#FAF9F5] hover:shadow-[0_6px_18px_rgba(20,20,19,0.05)]"
      >
        {/* Left Compact Dual Readout */}
        <div className="flex min-w-[152px] shrink-0 flex-col gap-0.5 text-[11px] leading-tight">
          <div className="mb-0.5 flex items-center justify-between gap-2 text-[10px]">
            <span className="font-bold tracking-wide text-[#141413]">做空数据 · 近3年</span>
            <span className="font-semibold text-[#C6613F] opacity-0 transition-opacity group-hover:opacity-100">
              放大 ↗
            </span>
          </div>

          <div className="flex items-center justify-between gap-2.5">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#6B665C]">
              <span
                className="inline-block h-[2.5px] w-2.5 rounded-full"
                style={{ backgroundColor: FLOAT_COLOR }}
              />
              <span>空头占流通股</span>
            </span>
            <span className="font-extrabold tabular-nums text-[#DC2626]">
              {fmtPct(displayFloat)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2.5">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#6B665C]">
              <span
                className="inline-block h-[2.5px] w-2.5 rounded-full"
                style={{ backgroundColor: OUT_COLOR }}
              />
              <span>空头占总股本</span>
            </span>
            <span className="font-bold tabular-nums text-[#2563EB]">
              {fmtPct(displayOut)}
            </span>
          </div>

          <div className="mt-0.5 flex items-center justify-between gap-2 text-[10px] tabular-nums text-[#8A8377]">
            <span>做空 {fmtShares(displayShares)}</span>
            <span>{displayDate || ""}</span>
          </div>
        </div>

        {/* Right Compact Interactive 1-Year Dual-Line Chart */}
        {pts.length >= 2 ? (
          <div className="relative min-w-[120px] flex-1">
            <svg
              ref={miniSvgRef}
              viewBox={`0 0 ${W} ${H}`}
              className="h-[52px] w-full overflow-visible select-none"
              onMouseMove={(e) => handleMiniMove(e.clientX)}
              onMouseLeave={() => setHoverIdx(null)}
            >
              <defs>
                <linearGradient id={`miniShortGrad-${ticker}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={FLOAT_COLOR} stopOpacity="0.14" />
                  <stop offset="100%" stopColor={FLOAT_COLOR} stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Mid reference dashed line */}
              <line
                x1={padX}
                y1={H / 2}
                x2={W - padX}
                y2={H / 2}
                stroke="#E6E1D6"
                strokeDasharray="2.5 2.5"
                strokeWidth="0.9"
              />

              {/* Subtle area under Float % line */}
              {floatGeom.areaPath ? (
                <path d={floatGeom.areaPath} fill={`url(#miniShortGrad-${ticker})`} />
              ) : null}

              {/* Secondary Line: Short % of Shares Outstanding */}
              {outGeom.linePath ? (
                <path
                  d={outGeom.linePath}
                  fill="none"
                  stroke={OUT_COLOR}
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ) : null}

              {/* Primary Line: Short % of Float */}
              {floatGeom.linePath ? (
                <path
                  d={floatGeom.linePath}
                  fill="none"
                  stroke={FLOAT_COLOR}
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ) : null}

              {/* End dot or active hover crosshair + dots */}
              {hoverIdx != null && pts[hoverIdx] ? (() => {
                const pt = pts[hoverIdx];
                const cx = toX(hoverIdx);
                const yF = pt.shortPctFloat != null ? toY(pt.shortPctFloat) : null;
                const yO = pt.shortPctOut != null ? toY(pt.shortPctOut) : null;
                return (
                  <g>
                    <line
                      x1={cx}
                      y1={padY - 2}
                      x2={cx}
                      y2={H - padY + 2}
                      stroke="#141413"
                      strokeOpacity="0.35"
                      strokeDasharray="2 2"
                      strokeWidth="1"
                    />
                    {yO != null ? (
                      <circle cx={cx} cy={yO} r="2.8" fill={OUT_COLOR} stroke="#FFFFFF" strokeWidth="1" />
                    ) : null}
                    {yF != null ? (
                      <circle cx={cx} cy={yF} r="3.1" fill={FLOAT_COLOR} stroke="#FFFFFF" strokeWidth="1" />
                    ) : null}
                  </g>
                );
              })() : (() => {
                const lastIdx = pts.length - 1;
                const pt = pts[lastIdx];
                const cx = toX(lastIdx);
                const yF = pt.shortPctFloat != null ? toY(pt.shortPctFloat) : null;
                const yO = pt.shortPctOut != null ? toY(pt.shortPctOut) : null;
                return (
                  <g>
                    {yO != null ? <circle cx={cx} cy={yO} r="2.3" fill={OUT_COLOR} /> : null}
                    {yF != null ? <circle cx={cx} cy={yF} r="2.6" fill={FLOAT_COLOR} /> : null}
                  </g>
                );
              })()}
            </svg>
          </div>
        ) : null}
      </div>

      {modalOpen ? (
        <ExpandedShortInterestModal data={data} onClose={() => setModalOpen(false)} />
      ) : null}
    </>
  );
}
