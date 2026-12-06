export type VolumeProfileBin = {
  low: number;
  high: number;
  mid: number;
  volume: number;
  buyVolume: number;
  sellVolume: number;
  isPoc: boolean;
};

export type SessionVolumeBreakdown = {
  morning: number; // 早盘 09:30 - 11:30 ET
  midday: number; // 午盘 11:30 - 14:30 ET
  closing: number; // 尾盘 14:30 - 16:00 ET
  total: number;
  morningPoc: number | null; // 早盘最密集价格
  middayPoc: number | null; // 午盘最密集价格
  afternoonPoc: number | null; // 尾盘最密集价格
};

export type DailyVolumeProfile = {
  date: string;
  sourceInterval: "5m" | "15m" | "1h";
  barCount: number;
  totalVolume: number;
  maxBinVolume: number;
  pocPrice: number;
  pocLow: number;
  pocHigh: number;
  pocVolume: number;
  pocShare: number;
  bins: VolumeProfileBin[];
  sessions: SessionVolumeBreakdown;
};

export type DailyWatchBar = {
  date: string;
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
};

export type DailyVolumeProfileResponse = {
  version: number;
  ticker: string;
  bars: DailyWatchBar[];
  profiles: Record<string, DailyVolumeProfile>;
  settledThrough: string;
  updatedAt: string;
  nextUpdateEt: string;
  waitingClose30: boolean;
  stats: {
    totalDays: number;
    fiveMinDays: number;
    fifteenMinDays: number;
    hourlyDays: number;
    degradedDays: number;
  };
};

export type RawCandle = {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
};

export type IntradayPoint = {
  /** Unix timestamp in seconds */
  time: number;
  /** Exchange local HH:mm label */
  label: string;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
  vwap: number;
};

export type DayIntradayDetailResponse = {
  version: number;
  ticker: string;
  date: string;
  timezone: string;
  available: boolean;
  interval: "1m" | "5m" | "15m" | "1h" | null;
  reason: string | null;
  points: IntradayPoint[];
  totalVolume: number;
  high: number | null;
  low: number | null;
  vwapClose: number | null;
};

export type IntradaySessionId =
  | "pre"
  | "open1h"
  | "morning"
  | "midday"
  | "closing"
  | "auction"
  | "post";

export type ClosingAuctionDirection = "inflow" | "outflow" | "balanced";

export type ClosingAuctionFlow = {
  /** Net signed dollar flow (+ inflow, - outflow) */
  netAuctionFlow: number;
  /** Total dollar turnover across the closing auction window */
  totalAuctionAmount: number;
  /** Volume-weighted average auction price across 15:50..15:59 */
  avgPrice: number;
  /** Net flow percentage: (netAuctionFlow / totalAuctionAmount) * 100 */
  netFlowRatio: number;
  /** Total share volume across the closing auction window */
  totalAuctionVolume: number;
  /** Direction classification: >10% inflow, <-10% outflow, else balanced */
  direction: ClosingAuctionDirection;
  /** Number of intraday bars included (ideally 10 bars for 1m: 15:50..15:59) */
  barCount: number;
  /** Granularity of underlying data */
  interval: "1m" | "5m" | "15m" | "1h" | null;
  /** Start and end unix timestamps (seconds) for chart highlight linkage */
  startTime: number | null;
  endTime: number | null;
};

export type SessionTopPriceLevel = {
  price: number;
  volume: number;
  share: number;
};

export type IntradaySessionSegment = {
  id: IntradaySessionId;
  name: string;
  timeRange: string;
  color: string;
  volume: number;
  share: number;
  startTime: number | null;
  endTime: number | null;
  barCount: number;
  topPrices: SessionTopPriceLevel[];
};

type EtParts = {
  year: number;
  month: number;
  day: number;
  weekday: string;
  hour: number;
  minute: number;
};

export function etParts(date: Date): EtParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    weekday: get("weekday"),
    hour: Number(get("hour")),
    minute: Number(get("minute")),
  };
}

function formatDateKey(year: number, month: number, day: number) {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function etDayKey(ms: number) {
  const p = etParts(new Date(ms));
  return formatDateKey(p.year, p.month, p.day);
}

export function dayKeyInTimezone(ms: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(ms));
  const get = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function clockLabelInTimezone(ms: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ms));
  const get = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${get("hour")}:${get("minute")}`;
}

export function buildIntradayPoints(
  rawBars: RawCandle[],
  targetDate: string,
  timeZone: string,
): IntradayPoint[] {
  // Filter to the target trading date in the exchange's local timezone and deduplicate by timestamp
  const bySec = new Map<number, RawCandle>();
  for (const bar of rawBars) {
    if (dayKeyInTimezone(bar.t, timeZone) !== targetDate) continue;
    const sec = Math.floor(bar.t / 1000);
    bySec.set(sec, bar);
  }
  const sorted = [...bySec.entries()].sort((a, b) => a[0] - b[0]);
  if (sorted.length === 0) return [];

  let cumPV = 0;
  let cumVol = 0;
  const points: IntradayPoint[] = [];

  for (const [sec, bar] of sorted) {
    const typical = (bar.h + bar.l + bar.c) / 3;
    if (bar.v > 0) {
      cumPV += typical * bar.v;
      cumVol += bar.v;
    }
    const vwap = cumVol > 0 ? cumPV / cumVol : bar.c;
    points.push({
      time: sec,
      label: clockLabelInTimezone(sec * 1000, timeZone),
      o: roundPrice(bar.o),
      h: roundPrice(bar.h),
      l: roundPrice(bar.l),
      c: roundPrice(bar.c),
      v: Math.round(bar.v),
      vwap: roundPrice(vwap),
    });
  }

  return points;
}

function clockToMinutes(label: string): number {
  const [h, m] = label.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

function extractTopPriceLevels(points: IntradayPoint[], limit = 3): SessionTopPriceLevel[] {
  const active = points.filter((pt) => pt.v > 0);
  if (active.length === 0) return [];

  let totalVol = 0;
  let minP = Number.POSITIVE_INFINITY;
  let maxP = Number.NEGATIVE_INFINITY;
  for (const pt of active) {
    totalVol += pt.v;
    if (pt.l < minP) minP = pt.l;
    if (pt.h > maxP) maxP = pt.h;
  }
  if (totalVol <= 0 || !Number.isFinite(minP) || !Number.isFinite(maxP)) return [];

  // Few bars (e.g. 1h degraded mode): aggregate by rounded typical price per bar
  if (active.length <= 4 || maxP - minP <= 1e-6) {
    const byPrice = new Map<number, number>();
    for (const pt of active) {
      const typical = Math.round(((pt.h + pt.l + pt.c) / 3) * 100) / 100;
      byPrice.set(typical, (byPrice.get(typical) ?? 0) + pt.v);
    }
    return [...byPrice.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([price, volume]) => ({
        price: roundPrice(price),
        volume: Math.round(volume),
        share: volume / totalVol,
      }));
  }

  // Fine intraday bars (1m / 5m / 15m): overlap-weighted aggregation into 12 price bins
  const binCount = 12;
  const step = (maxP - minP) / binCount;
  const binVols = new Array<number>(binCount).fill(0);

  for (const pt of active) {
    const span = pt.h - pt.l;
    if (span <= 1e-9) {
      const idx = Math.min(binCount - 1, Math.max(0, Math.floor((pt.c - minP) / step)));
      binVols[idx] += pt.v;
      continue;
    }
    const startIdx = Math.min(binCount - 1, Math.max(0, Math.floor((pt.l - minP) / step)));
    const endIdx = Math.min(binCount - 1, Math.max(0, Math.floor((pt.h - minP) / step)));
    let allocated = 0;
    for (let i = startIdx; i <= endIdx; i += 1) {
      const bLow = minP + i * step;
      const bHigh = i === binCount - 1 ? maxP : bLow + step;
      const overlap = Math.max(0, Math.min(pt.h, bHigh) - Math.max(pt.l, bLow));
      if (overlap <= 0) continue;
      const part = pt.v * (overlap / span);
      binVols[i] += part;
      allocated += part;
    }
    if (allocated <= 0) {
      const idx = Math.min(binCount - 1, Math.max(0, Math.floor((pt.c - minP) / step)));
      binVols[idx] += pt.v;
    }
  }

  return binVols
    .map((volume, idx) => {
      const low = minP + idx * step;
      const high = idx === binCount - 1 ? maxP : low + step;
      return {
        price: roundPrice((low + high) / 2),
        volume,
      };
    })
    .filter((entry) => entry.volume > 0)
    .sort((a, b) => b.volume - a.volume)
    .slice(0, limit)
    .map((entry) => ({
      price: entry.price,
      volume: Math.round(entry.volume),
      share: entry.volume / totalVol,
    }));
}

export function computeClosingAuctionFlow(
  points: IntradayPoint[],
  interval: "1m" | "5m" | "15m" | "1h" | null = "1m",
): ClosingAuctionFlow | null {
  if (points.length === 0 || interval === "1h") return null;

  const auctionStartMins = 15 * 60 + 50; // 15:50
  const auctionEndMins = 16 * 60; // 16:00 (exclusive -> 15:50..15:59)

  let netAuctionFlow = 0;
  let totalAuctionAmount = 0;
  let totalAuctionVolume = 0;
  let barCount = 0;
  let startTime: number | null = null;
  let endTime: number | null = null;

  for (let i = 0; i < points.length; i += 1) {
    const pt = points[i];
    const mins = clockToMinutes(pt.label);
    if (mins < auctionStartMins || mins >= auctionEndMins) continue;

    // 15:50 compares against 15:49 close (preceding bar's close); fallback to current bar's open if first bar
    const prevClose = i > 0 ? points[i - 1].c : pt.o;
    const typical = (pt.h + pt.l + pt.c) / 3;
    const amount = typical * pt.v;

    let signedFlow = 0;
    if (pt.c > prevClose) {
      signedFlow = amount;
    } else if (pt.c < prevClose) {
      signedFlow = -amount;
    } else if (pt.h > pt.l) {
      const clv = (pt.c - pt.l - (pt.h - pt.c)) / (pt.h - pt.l);
      signedFlow = amount * clv;
    }

    netAuctionFlow += signedFlow;
    totalAuctionAmount += amount;
    totalAuctionVolume += pt.v;
    barCount += 1;
    if (startTime === null || pt.time < startTime) startTime = pt.time;
    if (endTime === null || pt.time > endTime) endTime = pt.time;
  }

  if (barCount === 0 || totalAuctionAmount <= 0) return null;

  const netFlowRatio = (netAuctionFlow / totalAuctionAmount) * 100;
  const avgPrice = totalAuctionVolume > 0 ? roundPrice(totalAuctionAmount / totalAuctionVolume) : 0;
  const direction: ClosingAuctionDirection =
    netFlowRatio > 10 ? "inflow" : netFlowRatio < -10 ? "outflow" : "balanced";

  return {
    netAuctionFlow,
    totalAuctionAmount,
    avgPrice,
    netFlowRatio,
    totalAuctionVolume: Math.round(totalAuctionVolume),
    direction,
    barCount,
    interval,
    startTime,
    endTime,
  };
}

export function computeIntradaySessions(
  points: IntradayPoint[],
  timezone = "America/New_York",
): IntradaySessionSegment[] {
  const isHk = timezone === "Asia/Hong_Kong";
  const hasAuctionBars = points.some((pt) => {
    const m = clockToMinutes(pt.label);
    return m >= 15 * 60 + 50 && m < 16 * 60;
  });

  const defs: Array<{
    id: IntradaySessionId;
    name: string;
    timeRange: string;
    color: string;
    optional?: boolean;
  }> = isHk
    ? [
        { id: "pre", name: "盘前", timeRange: "<09:30", color: "#7C6A96", optional: true },
        { id: "open1h", name: "开盘首小时", timeRange: "09:30-10:30", color: "#C6613F" },
        { id: "morning", name: "上午盘", timeRange: "10:30-12:00", color: "#2D6A4F" },
        { id: "midday", name: "午盘", timeRange: "13:00-15:00", color: "#3D6F8F" },
        {
          id: "closing",
          name: "尾盘冲刺",
          timeRange: hasAuctionBars ? "15:00-15:50" : "15:00-16:00",
          color: "#B83B2E",
        },
        {
          id: "auction",
          name: "收盘竞价",
          timeRange: "15:50-16:00",
          color: "#9A3412",
          optional: true,
        },
        { id: "post", name: "盘后", timeRange: ">=16:00", color: "#6B7280", optional: true },
      ]
    : [
        { id: "pre", name: "盘前", timeRange: "<09:30", color: "#7C6A96", optional: true },
        { id: "open1h", name: "开盘首小时", timeRange: "09:30-10:30", color: "#C6613F" },
        { id: "morning", name: "上午盘", timeRange: "10:30-12:00", color: "#2D6A4F" },
        { id: "midday", name: "午盘", timeRange: "12:00-14:30", color: "#3D6F8F" },
        {
          id: "closing",
          name: "尾盘冲刺",
          timeRange: hasAuctionBars ? "14:30-15:50" : "14:30-16:00",
          color: "#B83B2E",
        },
        {
          id: "auction",
          name: "收盘竞价",
          timeRange: "15:50-16:00",
          color: "#9A3412",
          optional: true,
        },
        { id: "post", name: "盘后", timeRange: ">=16:00", color: "#6B7280", optional: true },
      ];

  const buckets = new Map<
    IntradaySessionId,
    {
      volume: number;
      startTime: number | null;
      endTime: number | null;
      barCount: number;
      points: IntradayPoint[];
    }
  >();
  for (const def of defs) {
    buckets.set(def.id, { volume: 0, startTime: null, endTime: null, barCount: 0, points: [] });
  }

  let totalVolume = 0;
  for (const pt of points) {
    const mins = clockToMinutes(pt.label);
    let id: IntradaySessionId;
    if (mins < 9 * 60 + 30) {
      id = "pre";
    } else if (mins < 10 * 60 + 30) {
      id = "open1h";
    } else if (mins < 12 * 60) {
      id = "morning";
    } else if (isHk ? mins < 15 * 60 : mins < 14 * 60 + 30) {
      id = "midday";
    } else if (hasAuctionBars && mins >= 15 * 60 + 50 && mins < 16 * 60) {
      id = "auction";
    } else if (mins < 16 * 60) {
      id = "closing";
    } else {
      id = "post";
    }

    const bucket = buckets.get(id)!;
    bucket.volume += pt.v;
    bucket.barCount += 1;
    bucket.points.push(pt);
    if (bucket.startTime === null || pt.time < bucket.startTime) bucket.startTime = pt.time;
    if (bucket.endTime === null || pt.time > bucket.endTime) bucket.endTime = pt.time;
    totalVolume += pt.v;
  }

  const result: IntradaySessionSegment[] = [];
  for (const def of defs) {
    const b = buckets.get(def.id)!;
    if (def.optional && b.volume <= 0 && b.barCount === 0) continue;
    result.push({
      id: def.id,
      name: def.name,
      timeRange: def.timeRange,
      color: def.color,
      volume: Math.round(b.volume),
      share: totalVolume > 0 ? b.volume / totalVolume : 0,
      startTime: b.startTime,
      endTime: b.endTime,
      barCount: b.barCount,
      topPrices: extractTopPriceLevels(b.points, 3),
    });
  }

  return result;
}

function shiftCalendarDay(year: number, month: number, day: number, delta: number) {
  const date = new Date(Date.UTC(year, month - 1, day + delta));
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };
}

function beforeClock(parts: EtParts, hour: number, minute: number) {
  return parts.hour < hour || (parts.hour === hour && parts.minute < minute);
}

function atEt(year: number, month: number, day: number, hour: number, minute: number) {
  const daylight = new Date(Date.UTC(year, month - 1, day, hour + 4, minute, 0));
  const seen = etParts(daylight);
  if (seen.hour === hour && seen.minute === minute && seen.day === day) return daylight;
  return new Date(Date.UTC(year, month - 1, day, hour + 5, minute, 0));
}

/**
 * Latest weekday 16:30 ET (30 minutes after regular US market close at 16:00 ET).
 */
export function closePlus30Instant(now = new Date()): Date {
  const parts = etParts(now);
  let cursor = { year: parts.year, month: parts.month, day: parts.day };
  if (parts.weekday === "Sat" || parts.weekday === "Sun" || beforeClock(parts, 16, 30)) {
    cursor = shiftCalendarDay(cursor.year, cursor.month, cursor.day, -1);
  }
  for (let i = 0; i < 6; i += 1) {
    const instant = atEt(cursor.year, cursor.month, cursor.day, 16, 30);
    const weekday = etParts(instant).weekday;
    if (weekday !== "Sat" && weekday !== "Sun") return instant;
    cursor = shiftCalendarDay(cursor.year, cursor.month, cursor.day, -1);
  }
  return atEt(cursor.year, cursor.month, cursor.day, 16, 30);
}

export function settlementSchedule(now = new Date()) {
  const parts = etParts(now);
  const todayKey = formatDateKey(parts.year, parts.month, parts.day);
  const isWeekday = parts.weekday !== "Sat" && parts.weekday !== "Sun";
  const waitingClose30 = isWeekday && beforeClock(parts, 16, 30);

  let nextCursor = { year: parts.year, month: parts.month, day: parts.day };
  if (!waitingClose30) {
    nextCursor = shiftCalendarDay(nextCursor.year, nextCursor.month, nextCursor.day, 1);
    for (let i = 0; i < 6; i += 1) {
      const candidate = atEt(nextCursor.year, nextCursor.month, nextCursor.day, 16, 30);
      const wd = etParts(candidate).weekday;
      if (wd !== "Sat" && wd !== "Sun") break;
      nextCursor = shiftCalendarDay(nextCursor.year, nextCursor.month, nextCursor.day, 1);
    }
  }

  return {
    todayKey,
    waitingClose30,
    lastClose30: closePlus30Instant(now),
    nextUpdateEt: `${formatDateKey(nextCursor.year, nextCursor.month, nextCursor.day)} 16:30 ET`,
  };
}

export function isSettledDay(dateKey: string, now = new Date()) {
  const { todayKey, waitingClose30 } = settlementSchedule(now);
  if (waitingClose30) return dateKey < todayKey;
  return dateKey <= todayKey;
}

export function roundPrice(value: number) {
  return Math.round(value * 10000) / 10000;
}

export function buildDayVolumeProfile(
  dailyBar: DailyWatchBar,
  intradayBars: RawCandle[],
  sourceInterval: "5m" | "15m" | "1h",
): DailyVolumeProfile | null {
  if (intradayBars.length === 0) return null;

  let minPrice = dailyBar.l;
  let maxPrice = dailyBar.h;
  for (const bar of intradayBars) {
    if (bar.l < minPrice) minPrice = bar.l;
    if (bar.h > maxPrice) maxPrice = bar.h;
  }

  const binCount =
    maxPrice - minPrice <= 1e-6
      ? 1
      : sourceInterval === "5m"
        ? 16
        : sourceInterval === "15m"
          ? 14
          : 12;

  const step = binCount === 1 ? 0 : (maxPrice - minPrice) / binCount;
  const bins: VolumeProfileBin[] = Array.from({ length: binCount }, (_, idx) => {
    const low = binCount === 1 ? minPrice : minPrice + idx * step;
    const high = binCount === 1 ? maxPrice : idx === binCount - 1 ? maxPrice : minPrice + (idx + 1) * step;
    return {
      low: roundPrice(low),
      high: roundPrice(high),
      mid: roundPrice((low + high) / 2),
      volume: 0,
      buyVolume: 0,
      sellVolume: 0,
      isPoc: false,
    };
  });

  const sessions: SessionVolumeBreakdown = {
    morning: 0,
    midday: 0,
    closing: 0,
    total: 0,
    morningPoc: null,
    middayPoc: null,
    afternoonPoc: null,
  };

  const sessionBins = {
    morning: new Array<number>(binCount).fill(0),
    midday: new Array<number>(binCount).fill(0),
    closing: new Array<number>(binCount).fill(0),
  };

  // Also track the single highest-volume intraday bar per session (typical price = (h+l+c)/3)
  // as a guaranteed numeric fallback whenever a session has volume > 0.
  const sessionPeakBar: Record<
    "morning" | "midday" | "closing",
    { volume: number; typicalPrice: number | null }
  > = {
    morning: { volume: 0, typicalPrice: null },
    midday: { volume: 0, typicalPrice: null },
    closing: { volume: 0, typicalPrice: null },
  };

  let totalVolume = 0;

  for (const bar of intradayBars) {
    const vol = bar.v;
    if (!(vol > 0)) continue;
    totalVolume += vol;

    const p = etParts(new Date(bar.t));
    const mins = p.hour * 60 + p.minute;
    const sessionKey: "morning" | "midday" | "closing" =
      mins < 11 * 60 + 30 ? "morning" : mins < 14 * 60 + 30 ? "midday" : "closing";
    sessions[sessionKey] += vol;
    sessions.total += vol;

    if (vol > sessionPeakBar[sessionKey].volume) {
      sessionPeakBar[sessionKey] = {
        volume: vol,
        typicalPrice: roundPrice((bar.h + bar.l + bar.c) / 3),
      };
    }

    const isUp = bar.c >= bar.o;

    if (binCount === 1 || step <= 0) {
      bins[0].volume += vol;
      sessionBins[sessionKey][0] += vol;
      if (isUp) bins[0].buyVolume += vol;
      else bins[0].sellVolume += vol;
      continue;
    }

    const span = bar.h - bar.l;
    if (span <= 1e-9) {
      const idx = Math.min(binCount - 1, Math.max(0, Math.floor((bar.c - minPrice) / step)));
      bins[idx].volume += vol;
      sessionBins[sessionKey][idx] += vol;
      if (isUp) bins[idx].buyVolume += vol;
      else bins[idx].sellVolume += vol;
      continue;
    }

    const startIdx = Math.min(binCount - 1, Math.max(0, Math.floor((bar.l - minPrice) / step)));
    const endIdx = Math.min(binCount - 1, Math.max(0, Math.floor((bar.h - minPrice) / step)));

    let allocated = 0;
    for (let i = startIdx; i <= endIdx; i += 1) {
      const bLow = minPrice + i * step;
      const bHigh = i === binCount - 1 ? maxPrice : bLow + step;
      const overlap = Math.max(0, Math.min(bar.h, bHigh) - Math.max(bar.l, bLow));
      if (overlap <= 0) continue;
      const part = vol * (overlap / span);
      bins[i].volume += part;
      sessionBins[sessionKey][i] += part;
      if (isUp) bins[i].buyVolume += part;
      else bins[i].sellVolume += part;
      allocated += part;
    }

    if (allocated <= 0) {
      const idx = Math.min(binCount - 1, Math.max(0, Math.floor((bar.c - minPrice) / step)));
      bins[idx].volume += vol;
      sessionBins[sessionKey][idx] += vol;
      if (isUp) bins[idx].buyVolume += vol;
      else bins[idx].sellVolume += vol;
    }
  }

  if (totalVolume <= 0) return null;

  const findSessionPoc = (key: "morning" | "midday" | "closing"): number | null => {
    const volArr = sessionBins[key];
    let bestIdx = -1;
    let bestVol = 0;
    for (let i = 0; i < volArr.length; i += 1) {
      if (volArr[i] > bestVol) {
        bestVol = volArr[i];
        bestIdx = i;
      }
    }
    if (bestIdx >= 0 && bestVol > 0) {
      return roundPrice(bins[bestIdx].mid);
    }
    return sessionPeakBar[key].typicalPrice;
  };

  let pocIndex = 0;
  let maxBinVolume = -1;
  for (let i = 0; i < bins.length; i += 1) {
    bins[i].volume = Math.round(bins[i].volume);
    bins[i].buyVolume = Math.round(bins[i].buyVolume);
    bins[i].sellVolume = Math.round(bins[i].sellVolume);
    if (bins[i].volume > maxBinVolume) {
      maxBinVolume = bins[i].volume;
      pocIndex = i;
    }
  }

  if (maxBinVolume <= 0) return null;
  bins[pocIndex].isPoc = true;
  const poc = bins[pocIndex];

  return {
    date: dailyBar.date,
    sourceInterval,
    barCount: intradayBars.length,
    totalVolume: Math.round(totalVolume),
    maxBinVolume: poc.volume,
    pocPrice: poc.mid,
    pocLow: poc.low,
    pocHigh: poc.high,
    pocVolume: poc.volume,
    pocShare: totalVolume > 0 ? poc.volume / totalVolume : 0,
    bins,
    sessions: {
      morning: Math.round(sessions.morning),
      midday: Math.round(sessions.midday),
      closing: Math.round(sessions.closing),
      total: Math.round(sessions.total),
      morningPoc: findSessionPoc("morning"),
      middayPoc: findSessionPoc("midday"),
      afternoonPoc: findSessionPoc("closing"),
    },
  };
}
