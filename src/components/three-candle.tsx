import { useEffect, useState } from "react";
import { DailyKlineWatchCard } from "@/components/daily-kline-watch";
import type { StockFundamentalsInput } from "@/lib/ai-commentary-core";
import type { Zone } from "@/lib/brief";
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
  const width = 124;
  const height = 104;
  const gap = 12;
  const body = 20;
  const group = bars.length * body + (bars.length - 1) * gap;
  const start = (width - group) / 2;
  const y = (price: number) => 7 + ((high - price) / span) * (height - 27);
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="mx-auto h-[104px] w-[124px] shrink-0" aria-hidden="true">
      {bars.map((bar, index) => {
        const x = start + index * (body + gap) + body / 2;
        const up = bar.c >= bar.o;
        const color = up ? "#10B981" : "#EF4444";
        const top = y(Math.max(bar.o, bar.c));
        const bottom = y(Math.min(bar.o, bar.c));
        return (
          <g key={bar.t}>
            <line x1={x} x2={x} y1={y(bar.h)} y2={y(bar.l)} stroke={color} strokeWidth="2" strokeLinecap="round" />
            <rect x={x - body / 2} y={top} width={body} height={Math.max(3, bottom - top)} rx="2" fill={color} />
            <text x={x} y={height - 4} textAnchor="middle" fontSize="10.5" fontWeight="500" fill="#64748B">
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
  if (marks.length === 0) {
    return (
      <p className="text-xs font-medium text-[#64748B]">未发现有可靠的形态</p>
    );
  }
  return (
    <ul className="space-y-2">
      {marks.map((mark) => {
        const broken = mark.status === "broken";
        const misplaced = Boolean(mark.placeNote);
        const quiet = misplaced && /抱线|孕线/.test(mark.name);
        const reason = shortfall(mark.explain);
        return (
          <li key={mark.id} className="space-y-1">
            {broken && !misplaced ? (
              <p className="rounded-lg border border-[#FECACA]/70 bg-[#FEF2F2] px-2.5 py-1 text-[11px] font-medium leading-4 text-[#B91C1C]">
                美东 {mark.signalOn} 出现的{mark.name}
                {mark.brokenOn === today ? "今日" : `于美东 ${mark.brokenOn}`}已击破，已经失效。
              </p>
            ) : null}
            <div className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-bold text-[#0F172A]">{mark.name}</span>
                  {mark.resonance && !misplaced ? (
                    <span className="inline-flex items-center rounded-full border border-[#C7D2FE] bg-[#EEF2FF] px-2 py-0.5 text-[11px] font-bold leading-none text-[#4338CA]">
                      形态共振
                    </span>
                  ) : null}
                  {mark.conflict && !misplaced ? (
                    <span className="inline-flex items-center rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-bold leading-none text-[#B45309]">
                      多空分歧
                    </span>
                  ) : null}
                  {misplaced ? (
                    <span className="inline-flex items-center rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-bold leading-none text-[#B45309]">
                      位置不对
                    </span>
                  ) : (
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold leading-none ${
                        mark.kind === "止跌"
                          ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]"
                          : "border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]"
                      }`}
                    >
                      {mark.kind === "止跌" ? "见底" : "见顶"}
                    </span>
                  )}
                  <span className="text-[11px] tabular-nums text-[#64748B]">ET {monthDay(mark.signalOn)}</span>
                </div>
                {quiet || broken ? null : (
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-bold leading-none tabular-nums ${
                      mark.grade === "无效"
                        ? "border-[#FECACA] bg-white text-[#DC2626]"
                        : mark.grade === "可观察"
                          ? "border-[#FDE68A] bg-white text-[#B45309]"
                          : "border-[#A7F3D0] bg-white text-[#047857]"
                    }`}
                  >
                    {mark.score}分 · {mark.grade}
                  </span>
                )}
              </div>
              {!misplaced ? (
                <p className={`text-[11px] font-medium leading-4 ${broken ? "text-[#DC2626]" : "text-[#047857]"}`}>
                  {broken ? `${mark.name}被击破，已失效` : `${mark.name}有效`}
                  {!quiet && reason ? <span className="ml-1.5 font-normal text-[#64748B]">· {reason}</span> : null}
                </p>
              ) : null}
              {mark.placeNote ? (
                <p className="text-[11px] font-medium leading-4 text-[#B45309]">{mark.placeNote}</p>
              ) : null}
              {misplaced && !quiet && reason ? (
                <p className="text-[11px] leading-4 text-[#64748B]">{reason}</p>
              ) : null}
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

export function ThreeCandleCard({
  ticker,
  support = [],
  resistance = [],
  fundamentals,
}: {
  ticker: string;
  support?: Zone[];
  resistance?: Zone[];
  fundamentals?: StockFundamentalsInput;
}) {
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
        <div className="mt-3.5 grid items-stretch gap-4 md:grid-cols-2">
          <article className="flex h-full flex-col rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold tracking-wide text-[#0F172A]">日K</h4>
              <span className="text-[11px] font-medium text-[#64748B]">近 3 日形态</span>
            </div>
            {three.length < 3 ? <p className="mt-3 text-sm text-muted">日K不够三根。</p> : null}
            {three.length === 3 ? (
              <div className="mt-2.5 flex flex-1 flex-col gap-3">
                <div className="grid items-stretch gap-3 sm:grid-cols-[8.75rem_minmax(0,1fr)]">
                  <div className="flex h-[116px] items-center justify-center rounded-xl border border-[#E2E8F0]/80 bg-[#F8FAFC] px-2 py-1.5">
                    <MiniCandles bars={three} labels={["前天", "昨日", "当天"]} />
                  </div>
                  <ul className="flex h-[116px] flex-col justify-between gap-2">
                    {three.map((bar, index) => {
                      const up = bar.c >= bar.o;
                      return (
                        <li
                          key={bar.t}
                          className="grid grid-cols-[2.75rem_2.75rem_minmax(0,1fr)] items-center gap-2 rounded-lg border border-[#F1F5F9] bg-[#F8FAFC]/70 px-2.5 py-1.5 text-xs tabular-nums"
                        >
                          <span className="font-semibold text-[#0F172A]">{["前天", "昨日", "当天"][index]}</span>
                          <span className="text-[11px] text-[#64748B]">{monthDay(dayOf(bar.t))}</span>
                          <span className="flex items-center justify-end gap-2.5 whitespace-nowrap">
                            <span className="text-[#475569]">
                              <span className="mr-0.5 text-[11px] text-[#94A3B8]">开</span>
                              <span className="font-semibold text-[#334155]">{bar.o.toFixed(2)}</span>
                            </span>
                            <span className={up ? "font-bold text-[#047857]" : "font-bold text-[#DC2626]"}>
                              <span className="mr-0.5 text-[11px] font-normal text-[#94A3B8]">收</span>
                              {bar.c.toFixed(2)}
                            </span>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
                <div className="flex min-h-[44px] flex-1 flex-col justify-center rounded-xl border border-[#E2E8F0]/80 bg-[#F8FAFC] px-3 py-2">
                  {marks === null ? (
                    <p className="text-xs font-medium text-[#64748B]">正在记录形态…</p>
                  ) : (
                    <PatternList marks={marks} />
                  )}
                </div>
              </div>
            ) : null}
          </article>

          <article className="flex h-full flex-col rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold tracking-wide text-[#0F172A]">周K</h4>
              <span className="text-[11px] font-medium text-[#64748B]">近 3 周形态</span>
            </div>
            {weekBars.length < 3 ? <p className="mt-3 text-sm text-muted">周K不够三根。</p> : null}
            {weekBars.length === 3 ? (
              <div className="mt-2.5 flex flex-1 flex-col gap-3">
                <div className="grid items-stretch gap-3 sm:grid-cols-[8.75rem_minmax(0,1fr)]">
                  <div className="flex h-[116px] items-center justify-center rounded-xl border border-[#E2E8F0]/80 bg-[#F8FAFC] px-2 py-1.5">
                    <MiniCandles bars={weekBars} labels={["前两周", "上一周", "当周"]} />
                  </div>
                  <ul className="flex h-[116px] flex-col justify-between gap-2">
                    {weekBars.map((bar, index) => {
                      const up = bar.c >= bar.o;
                      return (
                        <li
                          key={bar.t}
                          className="grid grid-cols-[3rem_2.75rem_minmax(0,1fr)] items-center gap-2 rounded-lg border border-[#F1F5F9] bg-[#F8FAFC]/70 px-2.5 py-1.5 text-xs tabular-nums"
                        >
                          <span className="font-semibold text-[#0F172A]">{["前两周", "上一周", "当周"][index]}</span>
                          <span className="text-[11px] text-[#64748B]">{monthDay(dayOf(bar.t))}</span>
                          <span className="flex items-center justify-end gap-2.5 whitespace-nowrap">
                            <span className="text-[#475569]">
                              <span className="mr-0.5 text-[11px] text-[#94A3B8]">开</span>
                              <span className="font-semibold text-[#334155]">{bar.o.toFixed(2)}</span>
                            </span>
                            <span className={up ? "font-bold text-[#047857]" : "font-bold text-[#DC2626]"}>
                              <span className="mr-0.5 text-[11px] font-normal text-[#94A3B8]">收</span>
                              {bar.c.toFixed(2)}
                            </span>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
                <div className="flex min-h-[44px] flex-1 flex-col justify-center rounded-xl border border-[#E2E8F0]/80 bg-[#F8FAFC] px-3 py-2">
                  <PatternList marks={weekly} />
                </div>
              </div>
            ) : null}
          </article>
        </div>
      ) : null}
      {bars ? <RsiCard daily={bars} weekly={weeks} /> : null}
      {bars ? (
        <DailyKlineWatchCard
          ticker={ticker}
          support={support}
          resistance={resistance}
          fundamentals={fundamentals}
        />
      ) : null}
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

const PRICE_LINE_COLOR = "#1E293B";
const RSI6_COLOR = "#EA580C";
const RSI24_COLOR = "#2563EB";
const TOP_DIV_COLOR = "#EF4444";
const BOT_DIV_COLOR = "#10B981";

function buildSmoothCurvePath(
  points: Array<{ x: number; y: number } | null>,
  minY: number,
  maxY: number,
) {
  const clampY = (val: number) => Math.max(minY, Math.min(maxY, val));
  const segments: Array<Array<{ x: number; y: number }>> = [];
  let current: Array<{ x: number; y: number }> = [];
  for (const pt of points) {
    if (pt) {
      current.push(pt);
    } else if (current.length > 0) {
      segments.push(current);
      current = [];
    }
  }
  if (current.length > 0) segments.push(current);

  const parts: string[] = [];
  for (const seg of segments) {
    if (seg.length === 0) continue;
    parts.push(`M${seg[0].x.toFixed(1)} ${seg[0].y.toFixed(1)}`);
    if (seg.length === 1) continue;
    for (let i = 0; i < seg.length - 1; i += 1) {
      const p0 = seg[i - 1] ?? seg[i];
      const p1 = seg[i];
      const p2 = seg[i + 1];
      const p3 = seg[i + 2] ?? p2;
      const tension = 0.2;
      const cp1x = p1.x + (p2.x - p0.x) * tension;
      const cp1y = clampY(p1.y + (p2.y - p0.y) * tension);
      const cp2x = p2.x - (p3.x - p1.x) * tension;
      const cp2y = clampY(p2.y - (p3.y - p1.y) * tension);
      parts.push(
        `C${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`,
      );
    }
  }
  return parts.join(" ");
}

function RsiDualTrackChart({
  bars,
  r6,
  r24,
  hit,
}: {
  bars: YahooCandle[];
  r6: number[];
  r24: number[];
  hit: ReturnType<typeof findDivergence>;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  // Read-only reuse of existing crosses() and findDivergence() output — zero algorithm changes
  const crossPoints = crosses(r6, r24);
  const lastCross = crossPoints.at(-1);
  const defaultStart = Math.max(0, bars.length - 25);

  let start = defaultStart;
  if (hit != null) {
    if (lastCross != null && lastCross <= hit.a && bars.length - lastCross <= 65) {
      start = lastCross;
    } else {
      start = Math.max(0, Math.min(defaultStart, hit.a - 2));
    }
  }

  const sBars = bars.slice(start);
  const s6 = r6.slice(start);
  const s24 = r24.slice(start);
  const len = sBars.length;

  const validPrices = sBars.map((b) => b.c).filter((v) => Number.isFinite(v));
  const validRsi6 = s6.filter((v) => v != null && Number.isFinite(v));
  if (validPrices.length < 2 || validRsi6.length < 2) return null;

  const width = 360;
  const trackH = 48;
  const trackGap = 10;
  const padX = 8;
  const topTrackTop = 4;
  const botTrackTop = topTrackTop + trackH + trackGap;
  const totalH = botTrackTop + trackH + 4;
  const plotW = width - padX * 2;
  const innerPadY = 7;
  const innerTrackH = trackH - innerPadY * 2;

  const pMinRaw = Math.min(...validPrices);
  const pMaxRaw = Math.max(...validPrices);
  const pSpan = Math.max(pMaxRaw - pMinRaw, pMaxRaw * 0.01 || 1);
  const pMin = pMinRaw - pSpan * 0.1;
  const pMax = pMaxRaw + pSpan * 0.1;
  const pDomainSpan = Math.max(pMax - pMin, 1e-6);

  const rMinRaw = Math.min(...validRsi6);
  const rMaxRaw = Math.max(...validRsi6);
  const rSpan = Math.max(rMaxRaw - rMinRaw, 12);
  const rMin = Math.max(0, rMinRaw - rSpan * 0.12);
  const rMax = Math.min(100, rMaxRaw + rSpan * 0.12);
  const rDomainSpan = Math.max(rMax - rMin, 1);

  const x = (i: number) => padX + (i / Math.max(len - 1, 1)) * plotW;
  const yPrice = (v: number) => topTrackTop + innerPadY + ((pMax - v) / pDomainSpan) * innerTrackH;
  const yRsi = (v: number) => botTrackTop + innerPadY + ((rMax - v) / rDomainSpan) * innerTrackH;

  const pricePts = sBars.map((b, i) => (Number.isFinite(b.c) ? { x: x(i), y: yPrice(b.c) } : null));
  const rsiPts = s6.map((v, i) => (v != null && Number.isFinite(v) ? { x: x(i), y: yRsi(v) } : null));

  const pricePath = buildSmoothCurvePath(pricePts, topTrackTop + 3, topTrackTop + trackH - 3);
  const rsiPath = buildSmoothCurvePath(rsiPts, botTrackTop + 3, botTrackTop + trackH - 3);

  let lastPriceIdx = -1;
  let lastRsiIdx = -1;
  for (let i = len - 1; i >= 0; i -= 1) {
    if (lastPriceIdx < 0 && pricePts[i]) lastPriceIdx = i;
    if (lastRsiIdx < 0 && rsiPts[i]) lastRsiIdx = i;
    if (lastPriceIdx >= 0 && lastRsiIdx >= 0) break;
  }
  const lastPricePt = lastPriceIdx >= 0 ? pricePts[lastPriceIdx] : null;
  const lastRsiPt = lastRsiIdx >= 0 ? rsiPts[lastRsiIdx] : null;

  // Divergence highlight coordinates (strictly driven by existing findDivergence hit)
  const divA = hit != null ? hit.a - start : -1;
  const divB = hit != null ? hit.b - start : -1;
  const showDiv = hit != null && divA >= 0 && divB >= 0 && divA < len && divB < len;
  const isTopDiv = hit?.kind === "顶背离";
  const divColor = isTopDiv ? TOP_DIV_COLOR : BOT_DIV_COLOR;

  const ax = showDiv ? x(divA) : 0;
  const bx = showDiv ? x(divB) : 0;
  const pAy = showDiv && hit ? yPrice(bars[hit.a].c) : 0;
  const pBy = showDiv && hit ? yPrice(bars[hit.b].c) : 0;
  const rAy = showDiv && hit ? yRsi(hit.rsiA) : 0;
  const rBy = showDiv && hit ? yRsi(hit.rsiB) : 0;

  const labelX = Math.max(26, Math.min(width - 26, (ax + bx) / 2));
  const labelY = Math.max(
    botTrackTop + 10,
    Math.min(botTrackTop + trackH - 6, (rAy + rBy) / 2 + (isTopDiv ? -11 : 13)),
  );

  const activeIdx = hoverIdx != null && hoverIdx >= 0 && hoverIdx < len ? hoverIdx : null;
  const activePricePt = activeIdx != null ? pricePts[activeIdx] : null;
  const activeRsiPt = activeIdx != null ? rsiPts[activeIdx] : null;
  const activeBar = activeIdx != null ? sBars[activeIdx] : null;
  const activeV6 = activeIdx != null ? s6[activeIdx] : null;
  const activeV24 = activeIdx != null ? s24[activeIdx] : null;
  const activeAnchorPct = activeIdx != null ? (x(activeIdx) / width) * 100 : 0;
  const flipLeft = activeAnchorPct > 56;
  const hoverDivTag =
    showDiv && activeIdx != null
      ? activeIdx === divA
        ? "背离起点"
        : activeIdx === divB
          ? "背离确认"
          : null
      : null;

  return (
    <div className="relative mt-3 select-none">
      <svg
        viewBox={`0 0 ${width} ${totalH}`}
        className="block h-[114px] w-full cursor-crosshair overflow-visible"
        role="img"
        aria-label={`近 ${len} 周期股价与 RSI6 上下双轨对照走势图`}
        onPointerMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          if (rect.width <= 0 || len <= 1) return;
          const svgX = ((event.clientX - rect.left) / rect.width) * width;
          const ratio = (svgX - padX) / Math.max(plotW, 1);
          const idx = Math.max(0, Math.min(len - 1, Math.round(ratio * (len - 1))));
          setHoverIdx(idx);
        }}
        onPointerLeave={() => setHoverIdx(null)}
      >
        {/* Minimal track identifiers (zero axes, zero ticks, zero gridlines) */}
        <text x={padX} y={topTrackTop + 9} fontSize="9" fontWeight="600" fill="#94A3B8">
          股价
        </text>
        <text x={padX} y={botTrackTop + 9} fontSize="9" fontWeight="600" fill="#94A3B8">
          RSI6
        </text>

        {/* Cross-track vertical hover guide hairline */}
        {activeIdx != null ? (
          <line
            x1={x(activeIdx)}
            y1={topTrackTop}
            x2={x(activeIdx)}
            y2={botTrackTop + trackH}
            stroke="#CBD5E1"
            strokeWidth="1"
          />
        ) : null}

        {/* Upper Track: Price Smooth Curve */}
        {pricePath ? (
          <path
            d={pricePath}
            fill="none"
            stroke={PRICE_LINE_COLOR}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}

        {/* Lower Track: RSI6 Smooth Curve */}
        {rsiPath ? (
          <path
            d={rsiPath}
            fill="none"
            stroke={RSI6_COLOR}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}

        {/* Synchronized Top & Bottom Divergence Highlight Solid Lines (ONLY when existing rule detects divergence) */}
        {showDiv && hit ? (
          <g>
            {/* Upper Price divergence line */}
            <line
              x1={ax}
              y1={pAy}
              x2={bx}
              y2={pBy}
              stroke={divColor}
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle cx={ax} cy={pAy} r="6" fill={divColor} fillOpacity="0.16" />
            <circle cx={ax} cy={pAy} r="3.6" fill={divColor} stroke="#FFFFFF" strokeWidth="1.4" />
            <circle cx={bx} cy={pBy} r="6" fill={divColor} fillOpacity="0.16" />
            <circle cx={bx} cy={pBy} r="3.6" fill={divColor} stroke="#FFFFFF" strokeWidth="1.4" />

            {/* Lower RSI6 divergence line */}
            <line
              x1={ax}
              y1={rAy}
              x2={bx}
              y2={rBy}
              stroke={divColor}
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle cx={ax} cy={rAy} r="6" fill={divColor} fillOpacity="0.16" />
            <circle cx={ax} cy={rAy} r="3.6" fill={divColor} stroke="#FFFFFF" strokeWidth="1.4" />
            <circle cx={bx} cy={rBy} r="6" fill={divColor} fillOpacity="0.16" />
            <circle cx={bx} cy={rBy} r="3.6" fill={divColor} stroke="#FFFFFF" strokeWidth="1.4" />

            <g transform={`translate(${labelX.toFixed(1)}, ${labelY.toFixed(1)})`}>
              <rect
                x="-20"
                y="-8"
                width="40"
                height="14.5"
                rx="7.25"
                fill="#FFFFFF"
                fillOpacity="0.95"
                stroke={divColor}
                strokeWidth="0.9"
              />
              <text
                x="0"
                y="2.5"
                textAnchor="middle"
                fontSize="9"
                fontWeight="700"
                fill={divColor}
              >
                {hit.kind}
              </text>
            </g>
          </g>
        ) : null}

        {/* Rightmost latest value solid dots */}
        {lastPricePt ? (
          <circle
            cx={lastPricePt.x}
            cy={lastPricePt.y}
            r="3"
            fill={PRICE_LINE_COLOR}
            stroke="#FFFFFF"
            strokeWidth="1.4"
          />
        ) : null}
        {lastRsiPt ? (
          <g>
            <circle
              cx={lastRsiPt.x}
              cy={lastRsiPt.y}
              r="5.2"
              fill={RSI6_COLOR}
              fillOpacity="0.16"
            />
            <circle
              cx={lastRsiPt.x}
              cy={lastRsiPt.y}
              r="3"
              fill={RSI6_COLOR}
              stroke="#FFFFFF"
              strokeWidth="1.4"
            />
          </g>
        ) : null}

        {/* Synchronized Hover Dots on Both Tracks */}
        {activePricePt ? (
          <circle
            cx={activePricePt.x}
            cy={activePricePt.y}
            r="3.5"
            fill={PRICE_LINE_COLOR}
            stroke="#FFFFFF"
            strokeWidth="1.5"
          />
        ) : null}
        {activeRsiPt ? (
          <circle
            cx={activeRsiPt.x}
            cy={activeRsiPt.y}
            r="3.6"
            fill={RSI6_COLOR}
            stroke="#FFFFFF"
            strokeWidth="1.5"
          />
        ) : null}
      </svg>

      {/* Synchronized Hover Tooltip */}
      {activeIdx != null && activeBar ? (
        <div
          className="pointer-events-none absolute top-1 z-20 min-w-[8.75rem] rounded-xl border border-[#E2E8F0] bg-white/95 px-2.5 py-2 text-[11px] shadow-[0_6px_20px_-4px_rgba(15,23,42,0.12)] backdrop-blur-xs"
          style={
            flipLeft
              ? { right: `${Math.min(82, Math.max(4, 100 - activeAnchorPct + 3))}%` }
              : { left: `${Math.min(82, Math.max(4, activeAnchorPct + 3))}%` }
          }
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#F1F5F9] pb-1">
            <span className="font-semibold tabular-nums text-[#0F172A]">{dayOf(activeBar.t)}</span>
            {hoverDivTag ? (
              <span
                className="rounded px-1 py-0.5 text-[9.5px] font-bold leading-none text-white"
                style={{ background: divColor }}
              >
                {hoverDivTag}
              </span>
            ) : null}
          </div>
          <div className="mt-1 space-y-0.5 tabular-nums">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1 text-[#475569]">
                <span className="size-1.5 rounded-full" style={{ background: PRICE_LINE_COLOR }} />
                股价
              </span>
              <span className="font-bold text-[#0F172A]">${activeBar.c.toFixed(2)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1 text-[#475569]">
                <span className="size-1.5 rounded-full" style={{ background: RSI6_COLOR }} />
                RSI6
              </span>
              <span className="font-bold text-[#0F172A]">
                {activeV6 != null && Number.isFinite(activeV6) ? activeV6.toFixed(1) : "—"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1 text-[#475569]">
                <span className="size-1.5 rounded-full" style={{ background: RSI24_COLOR }} />
                RSI24
              </span>
              <span className="font-semibold text-[#334155]">
                {activeV24 != null && Number.isFinite(activeV24) ? activeV24.toFixed(1) : "—"}
              </span>
            </div>
          </div>
        </div>
      ) : null}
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
    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold text-[#0F172A]">{title}</p>
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${status.tone}`}>
            {status.label}
          </span>
        </div>
        {hit ? (
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              hit.kind === "顶背离" ? "bg-[#FEF2F2] text-[#DC2626]" : "bg-[#ECFDF5] text-[#047857]"
            }`}
          >
            发现{hit.kind}
          </span>
        ) : (
          <span className="text-[11px] text-[#94A3B8]">暂无背离</span>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <span className={`text-3xl font-bold tabular-nums tracking-tight leading-none ${numColor}`}>
            {v6 != null ? v6.toFixed(1) : "—"}
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#475569]">
            <span className="size-2 rounded-full" style={{ background: RSI6_COLOR }} />
            RSI6
          </span>
        </div>

        <div className="flex items-center gap-3 text-xs tabular-nums">
          <span className="inline-flex items-center gap-1.5 text-[#475569]">
            <span className="size-2 rounded-full" style={{ background: RSI24_COLOR }} />
            RSI24 <strong className="font-semibold text-[#0F172A]">{v24 != null ? v24.toFixed(1) : "—"}</strong>
          </span>
          {spread != null ? (
            <span
              className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                spread > 0 ? "bg-[#ECFDF5] text-[#047857]" : spread < 0 ? "bg-[#FEF2F2] text-[#DC2626]" : "bg-[#F1F5F9] text-[#475569]"
              }`}
            >
              {spread > 0 ? "+" : ""}
              {spread.toFixed(1)}
            </span>
          ) : null}
        </div>
      </div>

      {v6 != null ? <RsiDualTrackChart bars={bars} r6={r6} r24={r24} hit={hit} /> : null}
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
          <p className="mt-0.5 text-xs text-[#64748B]">股价 / RSI6 上下双轨对照</p>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-medium text-[#475569]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-[2px] w-3.5 rounded-full" style={{ background: PRICE_LINE_COLOR }} />
            股价
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-[2px] w-3.5 rounded-full" style={{ background: RSI6_COLOR }} />
            RSI6
          </span>
        </div>
      </div>

      <div className="mt-3.5 grid items-start gap-3.5 md:grid-cols-2">
        <RsiPane title="日线" bars={daily} r6={dailyR6} r24={dailyR24} hit={dailyHit} />
        <RsiPane title="周线" bars={weekly} r6={weeklyR6} r24={weeklyR24} hit={weeklyHit} />
      </div>
    </article>
  );
}
