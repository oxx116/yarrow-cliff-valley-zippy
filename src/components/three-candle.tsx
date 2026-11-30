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

function RsiGauge({ value }: { value: number }) {
  const clamped = Math.min(100, Math.max(0, value));
  const angle = -180 + (clamped / 100) * 180;
  const rad = (angle * Math.PI) / 180;
  const x = 60 + Math.cos(rad) * 42;
  const y = 58 + Math.sin(rad) * 42;
  const tone = clamped >= 80 ? "#c41e16" : clamped <= 20 ? "#1d7a45" : "#1d1d1f";
  const label = clamped >= 80 ? "超买" : clamped <= 20 ? "超卖" : "正常";
  return (
    <div className="w-28">
      <svg viewBox="0 0 120 78" className="w-full">
        <path d="M14 58 A46 46 0 0 1 106 58" fill="none" stroke="#ececef" strokeWidth="10" strokeLinecap="round" />
        <path d="M14 58 A46 46 0 0 1 28 30" fill="none" stroke="#1d7a45" strokeWidth="10" strokeLinecap="round" />
        <path d="M92 30 A46 46 0 0 1 106 58" fill="none" stroke="#c41e16" strokeWidth="10" strokeLinecap="round" />
        <line x1="60" y1="58" x2={x} y2={y} stroke={tone} strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="60" cy="58" r="3" fill={tone} />
      </svg>
      <p className="text-center text-lg font-bold tabular-nums leading-none" style={{ color: tone }}>
        {clamped.toFixed(1)}
      </p>
      <p className="mt-1 text-center text-[11px] text-muted">{label}</p>
    </div>
  );
}

function DivergenceChart({
  bars,
  rsi,
  hit,
}: {
  bars: YahooCandle[];
  rsi: number[];
  hit: NonNullable<ReturnType<typeof findDivergence>>;
}) {
  const from = Math.max(0, hit.a - 2);
  const to = Math.min(bars.length - 1, hit.b + 2);
  const slice = bars.slice(from, to + 1);
  const rsiSlice = rsi.slice(from, to + 1);
  const priceLow = Math.min(...slice.map((bar) => bar.l));
  const priceHigh = Math.max(...slice.map((bar) => bar.h));
  const rsiValues = rsiSlice.filter((v) => v != null);
  const rsiLow = Math.min(...rsiValues);
  const rsiHigh = Math.max(...rsiValues);
  const width = 320;
  const height = 96;
  const x = (index: number) => 16 + ((index - from) / Math.max(to - from, 1)) * (width - 48);
  const yPrice = (price: number) => 18 + ((priceHigh - price) / (priceHigh - priceLow || 1)) * (height - 34);
  const yRsi = (value: number) => 18 + ((rsiHigh - value) / (rsiHigh - rsiLow || 1)) * (height - 34);
  const pricePath = slice.map((bar, index) => `${index === 0 ? "M" : "L"}${x(from + index).toFixed(1)} ${yPrice(bar.c).toFixed(1)}`).join(" ");
  const rsiPath = rsiSlice.map((value, index) => value == null ? "" : `${index === 0 || rsiSlice[index - 1] == null ? "M" : "L"}${x(from + index).toFixed(1)} ${yRsi(value).toFixed(1)}`).join(" ");
  const priceA = bars[hit.a].c;
  const priceB = bars[hit.b].c;
  const dateA = monthDay(dayOf(bars[hit.a].t));
  const dateB = monthDay(dayOf(bars[hit.b].t));
  const labelY = (y: number) => (y < 28 ? y + 14 : y - 10);
  return (
    <div className="mt-3 grid gap-3">
      <p className="text-xs font-semibold text-[#c41e16]">{hit.kind}</p>
      <div>
        <p className="text-[11px] text-muted">股价路径</p>
        <svg viewBox={`0 0 ${width} ${height}`} className="h-24 w-full">
          <path d={pricePath} fill="none" stroke="#1d1d1f" strokeWidth="1.6" />
          <line x1={x(hit.a)} y1={yPrice(priceA)} x2={x(hit.b)} y2={yPrice(priceB)} stroke="#c41e16" strokeWidth="1.6" strokeDasharray="4 3" />
          <circle cx={x(hit.a)} cy={yPrice(priceA)} r="3.5" fill="#c41e16" />
          <circle cx={x(hit.b)} cy={yPrice(priceB)} r="3.5" fill="#c41e16" />
          <text x={x(hit.a)} y={labelY(yPrice(priceA))} textAnchor="middle" fontSize="10" fill="#6e6e73">
            {dateA}
          </text>
          <text x={x(hit.b)} y={labelY(yPrice(priceB))} textAnchor="middle" fontSize="10" fill="#6e6e73">
            {dateB}
          </text>
        </svg>
      </div>
      <div>
        <p className="text-[11px] text-muted">RSI6 路径</p>
        <svg viewBox={`0 0 ${width} ${height}`} className="h-24 w-full">
          <path d={rsiPath} fill="none" stroke="#3d6f8f" strokeWidth="1.6" />
          <line x1={x(hit.a)} y1={yRsi(hit.rsiA)} x2={x(hit.b)} y2={yRsi(hit.rsiB)} stroke="#c41e16" strokeWidth="1.6" strokeDasharray="4 3" />
          <circle cx={x(hit.a)} cy={yRsi(hit.rsiA)} r="3.5" fill="#c41e16" />
          <circle cx={x(hit.b)} cy={yRsi(hit.rsiB)} r="3.5" fill="#c41e16" />
          <text x={x(hit.a)} y={labelY(yRsi(hit.rsiA))} textAnchor="middle" fontSize="10" fill="#6e6e73">
            {dateA}
          </text>
          <text x={x(hit.b)} y={labelY(yRsi(hit.rsiB))} textAnchor="middle" fontSize="10" fill="#6e6e73">
            {dateB}
          </text>
        </svg>
      </div>
    </div>
  );
}

function RsiPane({ title, bars }: { title: string; bars: YahooCandle[] }) {
  const closes = bars.map((bar) => bar.c);
  const r6 = rsiSeries(closes, 6);
  const r24 = rsiSeries(closes, 24);
  const v6 = r6.at(-1);
  const v24 = r24.at(-1);
  return (
    <div className="rounded-2xl border border-[#e4e0d6] bg-white px-3 py-3">
      <p className="text-sm font-bold text-ink">{title}</p>
      <div className="mt-2 flex items-center gap-3">
        {v6 != null ? <RsiGauge value={v6} /> : null}
        <div>
          <p className="text-base font-bold tabular-nums text-ink">RSI6 {v6 != null ? v6.toFixed(1) : "—"}</p>
          <p className="mt-1 text-sm tabular-nums text-muted">RSI24 {v24 != null ? v24.toFixed(1) : "—"}</p>
        </div>
      </div>
    </div>
  );
}

function RsiCard({ daily, weekly }: { daily: YahooCandle[]; weekly: YahooCandle[] }) {
  const dailyHit = daily.length > 30 ? findDivergence(daily, rsiSeries(daily.map((bar) => bar.c), 6), rsiSeries(daily.map((bar) => bar.c), 24)) : null;
  const weeklyHit = weekly.length > 30 ? findDivergence(weekly, rsiSeries(weekly.map((bar) => bar.c), 6), rsiSeries(weekly.map((bar) => bar.c), 24)) : null;
  return (
    <article className="mt-4 rounded-2xl border border-[#e4e0d6] bg-[#f7f4ee] px-4 py-4">
      <h4 className="text-base font-bold text-ink">RSI 背离</h4>
      <p className="mt-1 text-xs text-faint">RSI6 / RSI24。超买 ≥ 80，超卖 ≤ 20。只作观察。</p>
      <div className="mt-3 grid items-start gap-3 md:grid-cols-2">
        <RsiPane title="日线" bars={daily} />
        <RsiPane title="周线" bars={weekly} />
      </div>
      {dailyHit ? (
        <div className="mt-3 rounded-2xl border border-[#e4e0d6] bg-white px-3 py-3">
          <p className="text-sm font-bold text-ink">日线背离</p>
          <DivergenceChart bars={daily} rsi={rsiSeries(daily.map((bar) => bar.c), 6)} hit={dailyHit} />
        </div>
      ) : null}
      {weeklyHit ? (
        <div className="mt-3 rounded-2xl border border-[#e4e0d6] bg-white px-3 py-3">
          <p className="text-sm font-bold text-ink">周线背离</p>
          <DivergenceChart bars={weekly} rsi={rsiSeries(weekly.map((bar) => bar.c), 6)} hit={weeklyHit} />
        </div>
      ) : null}
    </article>
  );
}
