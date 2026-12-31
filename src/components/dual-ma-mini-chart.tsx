import { Link } from "@tanstack/react-router";
import type { MiniMaSeries } from "@/lib/dual-ma-scanner";
import { markFreshNavigation } from "@/lib/scroll-restoration";

export function DualMaSubNav({ active }: { active: "chart" | "scanner" | "crosses" }) {
  return (
    <div className="inline-flex items-center rounded-xl border border-[#E6E1D6] bg-white p-0.5 text-xs shadow-2xs">
      <Link
        to="/dual-ma"
        onClick={() => markFreshNavigation()}
        className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
          active === "chart"
            ? "bg-[#141413] text-white"
            : "text-[#6B665C] hover:text-[#141413]"
        }`}
      >
        均线图表
      </Link>
      <Link
        to="/dual-ma/scanner"
        onClick={() => markFreshNavigation()}
        className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
          active === "scanner"
            ? "bg-[#141413] text-white"
            : "text-[#6B665C] hover:text-[#141413]"
        }`}
      >
        机会扫描
      </Link>
      <Link
        to="/dual-ma/crosses"
        onClick={() => markFreshNavigation()}
        className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
          active === "crosses"
            ? "bg-[#141413] text-white"
            : "text-[#6B665C] hover:text-[#141413]"
        }`}
      >
        推演交叉点
      </Link>
    </div>
  );
}

/**
 * Compact 35-bar mini SVG preview of Close + EMA20/EMA60 + MA20/MA60/MA120
 * so MA clustering and recent crossovers are immediately visible on every scanner card.
 */
export function DualMaMiniChart({
  series,
  highlightDaysAgo,
  highlightTone,
}: {
  series: MiniMaSeries;
  highlightDaysAgo?: number | null;
  highlightTone?: "up" | "down" | null;
}) {
  const width = 114;
  const height = 56;
  const padX = 4;
  const padY = 5;
  const n = series.c.length;
  if (n < 2) {
    return (
      <div className="grid h-[56px] w-[114px] shrink-0 place-items-center rounded-lg border border-[#F0ECE2] bg-[#FAF9F5] text-[10px] text-[#8A8377]">
        暂无走势
      </div>
    );
  }

  const allVals: number[] = [];
  const collect = (arr: Array<number | null>) => {
    for (const v of arr) {
      if (v != null && Number.isFinite(v)) allVals.push(v);
    }
  };
  collect(series.c);
  collect(series.ema20);
  collect(series.ema60);
  collect(series.ma20);
  collect(series.ma60);
  collect(series.ma120);

  if (allVals.length === 0) return null;
  let min = Math.min(...allVals);
  let max = Math.max(...allVals);
  if (max - min < 1e-6) {
    min -= 1;
    max += 1;
  }
  const span = max - min;
  const toX = (i: number) => padX + (i / (n - 1)) * (width - padX * 2);
  const toY = (v: number) => padY + ((max - v) / span) * (height - padY * 2);

  const buildPath = (arr: Array<number | null>) => {
    let d = "";
    let started = false;
    for (let i = 0; i < arr.length; i += 1) {
      const v = arr[i];
      if (v == null || !Number.isFinite(v)) {
        started = false;
        continue;
      }
      const x = toX(i).toFixed(1);
      const y = toY(v).toFixed(1);
      d += started ? ` L${x} ${y}` : `M${x} ${y}`;
      started = true;
    }
    return d;
  };

  const closePath = buildPath(series.c);
  const ma120Path = buildPath(series.ma120);
  const ma60Path = buildPath(series.ma60);
  const ma20Path = buildPath(series.ma20);
  const ema60Path = buildPath(series.ema60);
  const ema20Path = buildPath(series.ema20);

  let dotX: number | null = null;
  let dotY: number | null = null;
  if (highlightDaysAgo != null && highlightDaysAgo >= 0 && highlightDaysAgo < n) {
    const idx = n - 1 - highlightDaysAgo;
    const anchor = series.ema20[idx] ?? series.ma20[idx] ?? series.c[idx];
    if (anchor != null && Number.isFinite(anchor)) {
      dotX = toX(idx);
      dotY = toY(anchor);
    }
  }

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-[56px] w-[114px] shrink-0 rounded-lg border border-[#F0ECE2] bg-[#FAF9F5]"
      aria-hidden="true"
    >
      {/* Subtle close price path */}
      {closePath ? (
        <path
          d={closePath}
          fill="none"
          stroke="rgba(20, 20, 19, 0.22)"
          strokeWidth="1"
          strokeDasharray="2 2"
        />
      ) : null}
      {/* MA120 / MA60 / MA20 */}
      {ma120Path ? <path d={ma120Path} fill="none" stroke="#8BC9E3" strokeWidth="1.15" /> : null}
      {ma60Path ? <path d={ma60Path} fill="none" stroke="#F4A5B5" strokeWidth="1.15" /> : null}
      {ma20Path ? <path d={ma20Path} fill="none" stroke="#B8B8B8" strokeWidth="1.15" /> : null}
      {/* EMA60 / EMA20 */}
      {ema60Path ? <path d={ema60Path} fill="none" stroke="#EF4444" strokeWidth="1.4" /> : null}
      {ema20Path ? <path d={ema20Path} fill="none" stroke="#444444" strokeWidth="1.4" /> : null}
      {/* Crossover marker dot */}
      {dotX != null && dotY != null ? (
        <>
          <circle
            cx={dotX}
            cy={dotY}
            r="4.2"
            fill={highlightTone === "down" ? "rgba(220, 38, 38, 0.20)" : "rgba(41, 171, 135, 0.24)"}
          />
          <circle
            cx={dotX}
            cy={dotY}
            r="2.3"
            fill={highlightTone === "down" ? "#DC2626" : "#15803D"}
          />
        </>
      ) : null}
    </svg>
  );
}
