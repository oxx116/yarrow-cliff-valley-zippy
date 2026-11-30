import { useEffect, useState } from "react";
import { getTechCandles, reviewPatterns, syncPatternMarks, type PatternMark } from "@/lib/patterns";
import { scanStructures, type StructureHit, type StructurePoint } from "@/lib/structures";
import type { YahooCandle } from "@/lib/yahoo";

function dayOf(ms: number) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(ms));
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function monthDay(value: string) {
  const parts = value.split("-");
  return parts.length >= 3 ? `${parts[1]}-${parts[2]}` : value;
}

function MiniCandles({ bars, labels }: { bars: YahooCandle[]; labels: string[] }) {
  const low = Math.min(...bars.map((bar) => bar.l));
  const high = Math.max(...bars.map((bar) => bar.h));
  const span = high - low || 1;
  const width = 168;
  const height = 188;
  const gap = 14;
  const body = 28;
  const group = bars.length * body + (bars.length - 1) * gap;
  const start = (width - group) / 2;
  const y = (price: number) => 8 + ((high - price) / span) * (height - 32);
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="mx-auto h-48 w-40" aria-hidden="true">
      {bars.map((bar, index) => {
        const x = start + index * (body + gap) + body / 2;
        const up = bar.c >= bar.o;
        const color = up ? "#1d7a45" : "#c41e16";
        const top = y(Math.max(bar.o, bar.c));
        const bottom = y(Math.min(bar.o, bar.c));
        return (
          <g key={bar.t}>
            <line x1={x} x2={x} y1={y(bar.h)} y2={y(bar.l)} stroke={color} strokeWidth="2.2" />
            <rect x={x - body / 2} y={top} width={body} height={Math.max(3, bottom - top)} rx="1.5" fill={color} />
            <text x={x} y={height - 6} textAnchor="middle" fontSize="12" fill="#6e6e73">
              {labels[index] ?? ""}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function StructureSketch({ hit }: { hit: StructureHit }) {
  const points = hit.points;
  const low = Math.min(...points.map((point) => point.price));
  const high = Math.max(...points.map((point) => point.price));
  const span = high - low || 1;
  const width = 560;
  const height = 220;
  const pad = 28;
  const x = (index: number) => pad + (index / Math.max(points.length - 1, 1)) * (width - pad * 2);
  const y = (price: number) => 24 + ((high - price) / span) * (height - 72);
  const neck = points.filter((point) => point.role === "neck");
  const path = points.map((point, index) => `${index === 0 ? "M" : "L"} ${x(index)} ${y(point.price)}`).join(" ");
  const neckLine =
    neck.length >= 2
      ? {
          x1: x(points.indexOf(neck[0])),
          y1: y(neck[0].price),
          x2: x(points.indexOf(neck[neck.length - 1])),
          y2: y(neck[neck.length - 1].price),
        }
      : null;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="mt-3 h-52 w-full" role="img" aria-label={hit.name}>
      {neckLine ? (
        <line
          x1={neckLine.x1}
          y1={neckLine.y1}
          x2={neckLine.x2}
          y2={neckLine.y2}
          stroke="#8a6200"
          strokeDasharray="4 4"
          strokeWidth="1.5"
        />
      ) : null}
      <path d={path} fill="none" stroke={hit.kind === "见顶" ? "#c41e16" : "#1d7a45"} strokeWidth="2.2" />
      {points.map((point, index) => (
        <g key={`${point.label}-${point.on}`}>
          <circle cx={x(index)} cy={y(point.price)} r="4" fill={point.role === "neck" ? "#8a6200" : "#123a6b"} />
          <text x={x(index)} y={index % 2 === 0 ? y(point.price) - 12 : y(point.price) + 18} textAnchor="middle" fontSize="11" fill="#1d1d1f">
            {point.label} {point.price.toFixed(2)}
          </text>
          <text x={x(index)} y={height - 10} textAnchor="middle" fontSize="10" fill="#6e6e73">
            ET {monthDay(point.on)}
          </text>
        </g>
      ))}
    </svg>
  );
}

function StructureCard({ daily, weekly }: { daily: YahooCandle[]; weekly: YahooCandle[] }) {
  const hits = [...scanStructures(daily, "日K"), ...scanStructures(weekly, "周K")];
  return (
    <article className="mt-4 rounded-2xl border border-[#e4e0d6] bg-[#f7f4ee] px-4 py-4">
      <h4 className="text-base font-bold text-ink">结构判断</h4>
      <p className="mt-1 text-xs text-faint">看近 250 根日K或周K。关键点标注美东日期，只作结构观察。</p>
      {hits.length === 0 ? <p className="mt-3 text-sm text-muted">未发现顶或底结构</p> : null}
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        {hits.map((hit) => (
          <div key={`${hit.frame}-${hit.name}-${hit.on}`} className="rounded-2xl bg-white px-3 py-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-ink">
                {hit.frame} · {hit.name}
              </p>
              <span className={`rounded-sm border px-2 py-0.5 text-xs font-bold ${hit.kind === "见顶" ? "border-[#c41e16] text-[#c41e16]" : "border-[#1d7a45] text-[#1d7a45]"}`}>
                {hit.kind}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#5c6770]">{hit.status}</p>
            {hit.measure ? <p className="mt-1 text-xs font-semibold text-ink">{hit.measure}</p> : null}
            {hit.nearNote ? <p className="mt-1 text-xs font-semibold text-[#8a6200]">{hit.nearNote}</p> : null}
            {hit.broken ? (
              <p className="mt-2 rounded-lg bg-bad-soft px-2.5 py-1.5 text-xs font-medium leading-5 text-bad">
                美东 {hit.on} 出现的{hit.name}于美东 {hit.brokenOn}已失效。{hit.brokenNote}
              </p>
            ) : null}
            {hit.missing.length > 0 && !hit.broken ? (
              <div className="mt-2 rounded-xl bg-[#f7f4ee] px-3 py-2">
                <p className="text-xs font-semibold text-[#8a6200]">为什么是疑似</p>
                <ul className="mt-1 space-y-1">
                  {hit.missing.map((item) => (
                    <li key={item} className="text-xs leading-5 text-[#8a6200]">
                      缺：{item}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <StructureSketch hit={hit} />
            <ul className="mt-2 space-y-1">
              {hit.points.map((point: StructurePoint) => (
                <li key={`${point.label}-${point.on}`} className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-ink">{point.label}</span>
                  <span className="text-faint">ET {monthDay(point.on)}</span>
                  <span className="tabular-nums text-ink">{point.price.toFixed(2)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </article>
  );
}

function shortfall(explain: string) {
  return explain
    .replace(/合计\s*\d+，.*?形态(强烈|标准|及格|可观察|无效)。?/g, "")
    .replace(/量能(强放量|明显放量|最低放量|平量)。?/g, "")
    .trim();
}

function PatternList({ marks }: { marks: PatternMark[] }) {
  const today = dayOf(Date.now());
  if (marks.length === 0) return <p className="mt-2 text-sm text-muted">未发现有可靠的形态</p>;
  return (
    <ul className="mt-2 space-y-2">
      {marks.map((mark) => {
        const broken = mark.status === "broken";
        const misplaced = Boolean(mark.placeNote);
        const quiet = misplaced && /抱线|孕线/.test(mark.name);
        const reason = shortfall(mark.explain);
        return (
          <li key={mark.id} className="space-y-1.5">
            {broken && !misplaced ? (
              <p className="rounded-lg bg-bg px-2.5 py-1.5 text-xs font-medium leading-5 text-bad">
                美东 {mark.signalOn} 出现的{mark.name}
                {mark.brokenOn === today ? "今日" : `于美东 ${mark.brokenOn}`}已击破，已经失效。
              </p>
            ) : null}
            <div className="rounded-lg bg-bg px-2.5 py-1.5">
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <p className="text-sm font-semibold text-ink">
                  {mark.name}
                  <span className="ml-1.5 text-[11px] font-normal text-faint">美东 {mark.signalOn}</span>
                </p>
                {misplaced ? (
                  <span className="inline-flex items-center justify-center rounded-sm border border-[#8a6200] px-2 py-0.5 text-sm font-bold leading-none text-[#8a6200]">
                    位置不对
                  </span>
                ) : (
                  <span
                    className={`inline-flex items-center justify-center rounded-sm border px-2 py-0.5 text-sm font-bold leading-none ${
                      mark.kind === "止跌" ? "border-[#1d7a45] text-[#1d7a45]" : "border-[#c41e16] text-[#c41e16]"
                    }`}
                  >
                    {mark.kind === "止跌" ? "见底" : "见顶"}
                  </span>
                )}
                <p className={`text-right text-xs font-semibold ${mark.grade === "无效" ? "text-bad" : mark.grade === "可观察" ? "text-[#8a6200]" : "text-[#1d7a45]"}`}>
                  {quiet || broken ? "" : `${mark.score}分 ${mark.name}形态${mark.grade}`}
                </p>
              </div>
              {misplaced ? null : (
                <p className={`mt-0.5 text-[11px] font-medium leading-4 ${broken ? "text-bad" : "text-[#1d7a45]"}`}>
                  {broken ? `${mark.name}被击破，已失效` : `${mark.name}有效`}
                </p>
              )}
              {mark.placeNote ? <p className="text-[11px] font-medium leading-4 text-[#8a6200]">{mark.placeNote}</p> : null}
              {!quiet && reason ? <p className="text-[11px] leading-4 text-muted">{reason}</p> : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function weekStart(ms: number) {
  const [year, month, day] = dayOf(ms).split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const weekday = date.getUTCDay();
  date.setUTCDate(date.getUTCDate() + (weekday === 0 ? -6 : 1 - weekday));
  return date.toISOString().slice(0, 10);
}

function closedWeeks(days: YahooCandle[]) {
  const groups = new Map<string, YahooCandle>();
  for (const bar of days) {
    const key = weekStart(bar.t);
    const existing = groups.get(key);
    if (!existing) {
      groups.set(key, { ...bar });
      continue;
    }
    existing.h = Math.max(existing.h, bar.h);
    existing.l = Math.min(existing.l, bar.l);
    existing.c = bar.c;
    existing.v += bar.v;
    existing.t = bar.t;
  }
  const weeks = [...groups.values()];
  const current = weekStart(Date.now());
  return weeks.filter((bar) => {
    const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short" }).format(new Date(bar.t));
    return weekStart(bar.t) < current || weekday === "Fri";
  });
}

export function ThreeCandleCard({ ticker }: { ticker: string }) {
  const [bars, setBars] = useState<YahooCandle[] | null>(null);
  const [marks, setMarks] = useState<PatternMark[] | null>(null);
  useEffect(() => {
    if (!ticker) return;
    let alive = true;
    setBars(null);
    setMarks(null);
    void getTechCandles({ data: { ticker } })
      .then(async (next) => {
        if (!alive) return;
        setBars(next);
        try {
          const saved = await syncPatternMarks({ data: { ticker, bars: next } });
          if (alive) setMarks(saved);
        } catch {
          if (alive) setMarks([]);
        }
      })
      .catch(() => {
        if (!alive) return;
        setBars([]);
        setMarks([]);
      });
    return () => {
      alive = false;
    };
  }, [ticker]);

  const three = bars?.slice(-3) ?? [];
  const weeks = bars ? closedWeeks(bars) : [];
  const weekly = weeks.length >= 3 ? reviewPatterns(weeks) : [];
  const weekBars = weeks.slice(-3);
  return (
    <section className="card-shadow mt-4 rounded-3xl bg-surface px-5 py-5 md:px-6">
      <h3 className="flex items-center gap-2 text-base font-bold text-ink">
        有限技术参考
        <span className="rounded-md bg-[#ececee] px-1.5 py-0.5 text-[10px] font-semibold leading-none tracking-wide text-[#3a3a3c]">
          Beta
        </span>
      </h3>
      <p className="mt-1 text-xs text-faint">该板块仅作分析，不代表任何交易意见，非投资参考！</p>
      {bars === null ? <p className="mt-4 text-sm text-muted">正在读取</p> : null}
      {bars ? (
        <div className="mt-4 grid items-stretch gap-4 md:grid-cols-2">
          <article className="h-full rounded-2xl border border-[#e4e0d6] bg-[#f7f4ee] px-4 py-4">
            <h4 className="text-base font-bold text-ink">日K</h4>
            {three.length < 3 ? <p className="mt-3 text-sm text-muted">日K不够三根。</p> : null}
            {three.length === 3 ? (
              <>
                <div className="mt-3 grid gap-4 md:grid-cols-[16rem_minmax(0,1fr)]">
                  <div className="flex justify-center rounded-2xl bg-white px-2 py-2">
                    <MiniCandles bars={three} labels={["前天", "昨日", "当天"]} />
                  </div>
                  <ul className="grid gap-2">
                    {three.map((bar, index) => (
                      <li key={bar.t} className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                        <span className="font-medium text-ink">{["前天", "昨日", "当天"][index]}</span>
                        <span className="text-xs text-faint">ET {monthDay(dayOf(bar.t))}</span>
                        <span className={`tabular-nums ${bar.c >= bar.o ? "text-[#1d7a45]" : "text-bad"}`}>
                          开 {bar.o.toFixed(2)} 收 {bar.c.toFixed(2)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-4 border-t border-black/5 pt-4">
                  {marks === null ? <p className="text-sm text-muted">正在记录形态</p> : <PatternList marks={marks} />}
                </div>
              </>
            ) : null}
          </article>
          <article className="h-full rounded-2xl border border-[#d5e0ea] bg-[#f3f7fb] px-4 py-4">
            <h4 className="text-base font-bold text-ink">周K</h4>
            {weekBars.length < 3 ? <p className="mt-3 text-sm text-muted">周K不够三根。</p> : null}
            {weekBars.length === 3 ? (
              <>
                <div className="mt-3 grid gap-4 md:grid-cols-[16rem_minmax(0,1fr)]">
                  <div className="flex justify-center rounded-2xl bg-white px-2 py-2">
                    <MiniCandles bars={weekBars} labels={["前两周", "上一周", "当周"]} />
                  </div>
                  <ul className="grid gap-2">
                    {weekBars.map((bar, index) => (
                      <li key={bar.t} className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                        <span className="font-medium text-ink">{["前两周", "上一周", "当周"][index]}</span>
                        <span className="text-xs text-faint">ET {monthDay(dayOf(bar.t))}</span>
                        <span className={`tabular-nums ${bar.c >= bar.o ? "text-[#1d7a45]" : "text-bad"}`}>
                          开 {bar.o.toFixed(2)} 收 {bar.c.toFixed(2)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-4 border-t border-black/5 pt-4">
                  <PatternList marks={weekly} />
                </div>
              </>
            ) : null}
          </article>
        </div>
      ) : null}
      {bars ? <RsiCard daily={bars} weekly={weeks} /> : null}
      {bars ? <StructureCard daily={bars} weekly={weeks} /> : null}
    </section>
  );
}
function rsiSeries(closes: number[], period: number) {
  if (closes.length <= period) return [];
  const out: number[] = new Array(period).fill(null);
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i += 1) {
    const delta = closes[i] - closes[i - 1];
    if (delta >= 0) gain += delta;
    else loss -= delta;
  }
  let avgGain = gain / period;
  let avgLoss = loss / period;
  out.push(avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss));
  for (let i = period + 1; i < closes.length; i += 1) {
    const delta = closes[i] - closes[i - 1];
    avgGain = (avgGain * (period - 1) + Math.max(delta, 0)) / period;
    avgLoss = (avgLoss * (period - 1) + Math.max(-delta, 0)) / period;
    out.push(avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss));
  }
  return out;
}

function pivots(values: number[], look: "high" | "low", span = 3) {
  const found: number[] = [];
  for (let i = span; i < values.length - span; i += 1) {
    const v = values[i];
    let ok = true;
    for (let j = i - span; j <= i + span; j += 1) {
      if (j === i) continue;
      if (look === "high" ? values[j] > v : values[j] < v) {
        ok = false;
        break;
      }
    }
    if (ok) found.push(i);
  }
  return found;
}

function crosses(rsi6: number[], rsi24: number[]) {
  const found: number[] = [];
  const length = Math.min(rsi6.length, rsi24.length);
  for (let i = 1; i < length; i += 1) {
    if (rsi6[i] == null || rsi24[i] == null || rsi6[i - 1] == null || rsi24[i - 1] == null) continue;
    const prev = rsi6[i - 1] - rsi24[i - 1];
    const now = rsi6[i] - rsi24[i];
    if (prev === 0 || now === 0 || prev * now < 0) found.push(i);
  }
  return found;
}

function findDivergence(bars: YahooCandle[], rsi6: number[], rsi24: number[]) {
  const crossPoints = crosses(rsi6, rsi24);
  const cut = crossPoints.at(-1);
  const segmentStart = cut != null ? cut + 1 : Math.max(0, bars.length - 80);
  const highs = pivots(bars.map((bar) => bar.c), "high").filter((index) => index >= segmentStart);
  const lows = pivots(bars.map((bar) => bar.c), "low").filter((index) => index >= segmentStart);
  const repairedAfter = (pivotIndex: number, kind: "顶背离" | "底背离") => {
    if (crossPoints.some((point) => point > pivotIndex)) return true;
    const rsiB = rsi6[pivotIndex];
    if (rsiB == null) return false;
    for (let i = pivotIndex + 1; i < rsi6.length; i += 1) {
      if (rsi6[i] == null) continue;
      if (kind === "底背离" && rsi6[i] < rsiB) return true;
      if (kind === "顶背离" && rsi6[i] > rsiB) return true;
    }
    return false;
  };
  if (highs.length >= 2) {
    const b = highs[highs.length - 1];
    const a = highs[highs.length - 2];
    const rsiA = rsi6[a];
    const rsiB = rsi6[b];
    if (rsiA != null && rsiB != null && bars[b].c > bars[a].c && rsiB < rsiA && !repairedAfter(b, "顶背离")) {
      return { kind: "顶背离" as const, a, b, rsiA, rsiB };
    }
  }
  if (lows.length >= 2) {
    const b = lows[lows.length - 1];
    const a = lows[lows.length - 2];
    const rsiA = rsi6[a];
    const rsiB = rsi6[b];
    if (rsiA != null && rsiB != null && bars[b].c < bars[a].c && rsiB > rsiA && !repairedAfter(b, "底背离")) {
      return { kind: "底背离" as const, a, b, rsiA, rsiB };
    }
  }
  return null;
}

function RsiRangeBar({ v6, v24 }: { v6: number; v24: number | undefined }) {
  const c6 = Math.min(100, Math.max(0, v6));
  const c24 = v24 != null ? Math.min(100, Math.max(0, v24)) : null;
  const tone = c6 >= 80 ? "#B83B2E" : c6 <= 20 ? "#2D6A4F" : "#C6613F";

  return (
    <div className="mt-3">
      <div className="relative h-5">
        <div className="absolute inset-x-0 top-1.5 flex h-2 overflow-hidden rounded-full bg-[#EFECE4]">
          <span className="h-full w-[20%] bg-[#D4ECDF]" />
          <span className="h-full w-[60%] bg-[#EFECE4]" />
          <span className="h-full w-[20%] bg-[#F7D9D6]" />
        </div>
        <span className="absolute top-1 left-[20%] h-3 w-px bg-[#2D6A4F]/35" />
        <span className="absolute top-1 left-[50%] h-3 w-px bg-[#B5AFA2]/70" />
        <span className="absolute top-1 left-[80%] h-3 w-px bg-[#B83B2E]/35" />

        {c24 != null ? (
          <span
            title={`RSI24: ${c24.toFixed(1)}`}
            className="absolute top-0.5 size-4 -translate-x-1/2 rounded-full border-2 border-[#3D6F8F] bg-white shadow-xs transition-all"
            style={{ left: `${c24}%` }}
          />
        ) : null}

        <span
          title={`RSI6: ${c6.toFixed(1)}`}
          className="absolute top-0.5 size-4 -translate-x-1/2 rounded-full border-2 border-white shadow-sm transition-all"
          style={{ left: `${c6}%`, background: tone }}
        />
      </div>
      <div className="mt-0.5 flex justify-between text-[10px] tabular-nums text-[#9A9386]">
        <span>0</span>
        <span className="text-[#2D6A4F]">20 超卖</span>
        <span>50</span>
        <span className="text-[#B83B2E]">80 超买</span>
        <span>100</span>
      </div>
    </div>
  );
}

function RsiMiniOscillator({
  bars,
  r6,
  r24,
  idPrefix,
}: {
  bars: YahooCandle[];
  r6: number[];
  r24: number[];
  idPrefix: string;
}) {
  const count = 32;
  const start = Math.max(0, bars.length - count);
  const s6 = r6.slice(start);
  const s24 = r24.slice(start);
  const sBars = bars.slice(start);
  const validCount = s6.filter((v) => v != null).length;
  if (validCount < 2) return null;

  const width = 340;
  const height = 104;
  const padLeft = 6;
  const padRight = 28;
  const padTop = 8;
  const padBottom = 16;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const x = (i: number) => padLeft + (i / Math.max(s6.length - 1, 1)) * plotW;
  const y = (v: number) => padTop + ((100 - Math.min(100, Math.max(0, v))) / 100) * plotH;

  const buildPath = (series: number[]) =>
    series
      .map((v, i) => (v == null ? "" : `${i === 0 || series[i - 1] == null ? "M" : "L"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`))
      .filter(Boolean)
      .join(" ");

  const path6 = buildPath(s6);
  const path24 = buildPath(s24);
  const lastIdx = s6.length - 1;
  const lastV6 = s6[lastIdx];
  const firstIdx = s6.findIndex((v) => v != null);
  const area6 =
    firstIdx >= 0 && lastV6 != null
      ? `${path6} L${x(lastIdx).toFixed(1)} ${(padTop + plotH).toFixed(1)} L${x(firstIdx).toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : "";

  const latestColor = lastV6 != null ? (lastV6 >= 80 ? "#B83B2E" : lastV6 <= 20 ? "#2D6A4F" : "#C6613F") : "#C6613F";
  const startDate = sBars[0] ? monthDay(dayOf(sBars[0].t)) : "";
  const endDate = sBars[sBars.length - 1] ? monthDay(dayOf(sBars[sBars.length - 1].t)) : "";

  return (
    <div className="mt-3 rounded-xl border border-[#EFECE4] bg-[#FAF9F5] px-2.5 pt-2 pb-1.5">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-[104px] w-full overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id={`${idPrefix}-rsi6-fill`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={latestColor} stopOpacity="0.16" />
            <stop offset="100%" stopColor={latestColor} stopOpacity="0" />
          </linearGradient>
        </defs>

        {area6 ? <path d={area6} fill={`url(#${idPrefix}-rsi6-fill)`} /> : null}

        {path24 ? (
          <path d={path24} fill="none" stroke="#3D6F8F" strokeWidth="1.4" strokeOpacity="0.75" strokeLinejoin="round" strokeLinecap="round" />
        ) : null}

        {path6 ? (
          <path d={path6} fill="none" stroke={latestColor} strokeWidth="1.9" strokeLinejoin="round" strokeLinecap="round" />
        ) : null}

        {lastV6 != null ? (
          <g>
            <circle cx={x(lastIdx)} cy={y(lastV6)} r="4.5" fill={latestColor} fillOpacity="0.18" />
            <circle cx={x(lastIdx)} cy={y(lastV6)} r="2.6" fill={latestColor} stroke="#FFFFFF" strokeWidth="1.2" />
          </g>
        ) : null}

        <text x={padLeft} y={height - 2} fontSize="9" fill="#9A9386" className="tabular-nums">
          {startDate ? `ET ${startDate}` : ""}
        </text>
        <text x={padLeft + plotW} y={height - 2} textAnchor="end" fontSize="9" fill="#9A9386" className="tabular-nums">
          {endDate ? `ET ${endDate}` : ""}
        </text>
      </svg>
    </div>
  );
}

function DivergenceChart({
  title,
  bars,
  rsi6,
  rsi24,
  hit,
}: {
  title: string;
  bars: YahooCandle[];
  rsi6: number[];
  rsi24: number[];
  hit: NonNullable<ReturnType<typeof findDivergence>>;
}) {
  const from = Math.max(0, hit.a - 5);
  const to = Math.min(bars.length - 1, hit.b + 3);
  const slice = bars.slice(from, to + 1);
  const s6 = rsi6.slice(from, to + 1);
  const s24 = rsi24.slice(from, to + 1);

  const priceLow = Math.min(...slice.map((b) => b.l));
  const priceHigh = Math.max(...slice.map((b) => b.h));
  const valid6 = s6.filter((v) => v != null);
  const valid24 = s24.filter((v) => v != null);
  const rsiMin = Math.min(...valid6, ...valid24) - 3;
  const rsiMax = Math.max(...valid6, ...valid24) + 3;

  const width = 480;
  const h1 = 80;
  const h2 = 80;
  const padL = 8;
  const padR = 8;
  const gap = 8;
  const totalH = h1 + gap + h2 + 16;

  const x = (i: number) => padL + ((i - from) / Math.max(to - from, 1)) * (width - padL - padR);
  const yPrice = (p: number) => 8 + ((priceHigh - p) / (priceHigh - priceLow || 1)) * (h1 - 16);
  const yRsi = (v: number) => 8 + ((rsiMax - v) / (rsiMax - rsiMin || 1)) * (h2 - 16);

  const pricePath = slice.map((b, i) => `${i === 0 ? "M" : "L"}${x(from + i).toFixed(1)} ${yPrice(b.c).toFixed(1)}`).join(" ");
  const path6 = s6.map((v, i) => v == null ? "" : `${i === 0 || s6[i - 1] == null ? "M" : "L"}${x(from + i).toFixed(1)} ${yRsi(v).toFixed(1)}`).filter(Boolean).join(" ");
  const path24 = s24.map((v, i) => v == null ? "" : `${i === 0 || s24[i - 1] == null ? "M" : "L"}${x(from + i).toFixed(1)} ${yRsi(v).toFixed(1)}`).filter(Boolean).join(" ");

  const isTop = hit.kind === "顶背离";
  const accent = isTop ? "#B83B2E" : "#2D6A4F";
  const dateA = monthDay(dayOf(bars[hit.a].t));
  const dateB = monthDay(dayOf(bars[hit.b].t));
  const priceA = bars[hit.a].c;
  const priceB = bars[hit.b].c;

  return (
    <div className="mt-3 rounded-2xl border border-[#E6E1D6] bg-white p-4">
      <div className="flex items-center justify-between border-b border-[#EFECE4] pb-2">
        <span className="text-sm font-semibold text-[#141413]">{title}</span>
        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${isTop ? "bg-[#FBECEB] text-[#B83B2E]" : "bg-[#EAF4EE] text-[#2D6A4F]"}`}>{hit.kind}</span>
      </div>
      <div className="mt-2 flex items-center gap-4 text-xs tabular-nums text-[#6B665C]">
        <span className="flex items-center gap-1"><span className="inline-block h-0.5 w-4 rounded bg-[#141413]" />股价</span>
        <span className="flex items-center gap-1"><span className="inline-block h-0.5 w-4 rounded" style={{background: accent}} />RSI6</span>
        <span className="flex items-center gap-1"><span className="inline-block h-0.5 w-4 rounded border-b border-dashed border-[#3D6F8F]" />RSI24</span>
        <span>ET {dateA} → {dateB}</span>
      </div>
      <svg viewBox={`0 0 ${width} ${totalH}`} className="mt-2 w-full">
        <path d={pricePath} fill="none" stroke="#141413" strokeWidth="1.5" />
        <circle cx={x(hit.a)} cy={yPrice(priceA)} r="4" fill={accent} />
        <circle cx={x(hit.b)} cy={yPrice(priceB)} r="4" fill={accent} />
        <line x1={x(hit.a)} y1={yPrice(priceA)} x2={x(hit.b)} y2={yPrice(priceB)} stroke="#B83B2E" strokeWidth="1.5" />
        <text x={width / 2} y={h1 - 2} textAnchor="middle" className="fill-[#8A8377] text-[10px]">股价</text>
        <g transform={`translate(0, ${h1 + gap})`}>
          <path d={path24} fill="none" stroke="#3D6F8F" strokeWidth="1.2" strokeDasharray="4 2" />
          <path d={path6} fill="none" stroke={accent} strokeWidth="1.8" />
          <circle cx={x(hit.a)} cy={yRsi(hit.rsiA)} r="4" fill={accent} />
          <circle cx={x(hit.b)} cy={yRsi(hit.rsiB)} r="4" fill={accent} />
          <line x1={x(hit.a)} y1={yRsi(hit.rsiA)} x2={x(hit.b)} y2={yRsi(hit.rsiB)} stroke="#B83B2E" strokeWidth="1.5" />
          <text x={width / 2} y={h2 - 2} textAnchor="middle" className="fill-[#8A8377] text-[10px]">RSI6 / RSI24</text>
        </g>
        <text x={x(hit.a)} y={totalH - 2} textAnchor="middle" className="fill-[#6B665C] text-[9px]">{dateA}</text>
        <text x={x(hit.b)} y={totalH - 2} textAnchor="middle" className="fill-[#6B665C] text-[9px]">{dateB}</text>
      </svg>
    </div>
  );
}






function RsiPane({
  title,
  bars,
  r6,
  r24,
  hit,
}: {
  title: string;
  bars: YahooCandle[];
  r6: number[];
  r24: number[];
  hit: ReturnType<typeof findDivergence>;
}) {
  const v6 = r6.at(-1);
  const v24 = r24.at(-1);
  const spread = v6 != null && v24 != null ? v6 - v24 : null;
  const status =
    v6 == null
      ? { label: "数据不足", tone: "bg-[#F2EFE8] text-[#8A8377]" }
      : v6 >= 80
        ? { label: "超买", tone: "bg-[#FBECEB] text-[#B83B2E]" }
        : v6 <= 20
          ? { label: "超卖", tone: "bg-[#EAF4EE] text-[#2D6A4F]" }
          : { label: "正常", tone: "bg-[#F2EFE8] text-[#6B665C]" };

  const numColor =
    v6 == null ? "text-[#141413]" : v6 >= 80 ? "text-[#B83B2E]" : v6 <= 20 ? "text-[#2D6A4F]" : "text-[#141413]";

  return (
    <div className="rounded-2xl border border-[#E6E1D6] bg-white p-4 shadow-[0_2px_10px_rgba(20,20,19,0.03)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold text-[#141413]">{title}</p>
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${status.tone}`}>
            {status.label}
          </span>
        </div>
        {hit ? (
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              hit.kind === "顶背离" ? "bg-[#FBECEB] text-[#B83B2E]" : "bg-[#EAF4EE] text-[#2D6A4F]"
            }`}
          >
            发现{hit.kind}
          </span>
        ) : (
          <span className="text-[11px] text-[#9A9386]">暂无背离</span>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <span className={`text-3xl font-semibold tabular-nums tracking-tight leading-none ${numColor}`}>
            {v6 != null ? v6.toFixed(1) : "—"}
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#6B665C]">
            <span className="size-2 rounded-full bg-[#C6613F]" />
            RSI6
          </span>
        </div>

        <div className="flex items-center gap-3 text-xs tabular-nums">
          <span className="inline-flex items-center gap-1.5 text-[#544F46]">
            <span className="size-2 rounded-full border-[1.5px] border-[#3D6F8F] bg-white" />
            RSI24 <strong className="font-semibold text-[#141413]">{v24 != null ? v24.toFixed(1) : "—"}</strong>
          </span>
          {spread != null ? (
            <span
              className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                spread > 0 ? "bg-[#EAF4EE] text-[#2D6A4F]" : spread < 0 ? "bg-[#FBECEB] text-[#B83B2E]" : "bg-[#F2EFE8] text-[#6B665C]"
              }`}
            >
              {spread > 0 ? "+" : ""}
              {spread.toFixed(1)}
            </span>
          ) : null}
        </div>
      </div>

      {v6 != null ? <RsiRangeBar v6={v6} v24={v24} /> : null}

    </div>
  );
}

function RsiCard({ daily, weekly }: { daily: YahooCandle[]; weekly: YahooCandle[] }) {
  const dailyCloses = daily.map((bar) => bar.c);
  const weeklyCloses = weekly.map((bar) => bar.c);
  const dailyR6 = rsiSeries(dailyCloses, 6);
  const dailyR24 = rsiSeries(dailyCloses, 24);
  const weeklyR6 = rsiSeries(weeklyCloses, 6);
  const weeklyR24 = rsiSeries(weeklyCloses, 24);
  const dailyHit = daily.length > 30 ? findDivergence(daily, dailyR6, dailyR24) : null;
  const weeklyHit = weekly.length > 30 ? findDivergence(weekly, weeklyR6, weeklyR24) : null;

  return (
    <article className="mt-4 rounded-2xl border border-[#E6E1D6] bg-[#FAF9F5] px-4 py-4 sm:px-5 sm:py-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h4 className="text-base font-bold text-[#141413]">RSI 背离</h4>
          <p className="mt-0.5 text-xs text-[#8A8377]">RSI6 / RSI24</p>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-[#7A7469]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3 rounded-full bg-[#C6613F]" />
            RSI6
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3 rounded-full bg-[#3D6F8F]" />
            RSI24
          </span>
        </div>
      </div>

      <div className="mt-3.5 grid items-start gap-3.5 md:grid-cols-2">
        <RsiPane title="日线" bars={daily} r6={dailyR6} r24={dailyR24} hit={dailyHit} />
        <RsiPane title="周线" bars={weekly} r6={weeklyR6} r24={weeklyR24} hit={weeklyHit} />
      </div>

      {dailyHit ? (
        <DivergenceChart title="日线" bars={daily} rsi6={dailyR6} rsi24={dailyR24} hit={dailyHit} />
      ) : null}
      {weeklyHit ? (
        <DivergenceChart title="周线" bars={weekly} rsi6={weeklyR6} rsi24={weeklyR24} hit={weeklyHit} />
      ) : null}

    </article>
  );
}
