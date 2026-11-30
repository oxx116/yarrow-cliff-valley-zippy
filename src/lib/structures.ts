import type { YahooCandle } from "@/lib/yahoo";

export type StructurePoint = {
  label: string;
  on: string;
  price: number;
  role: "pivot" | "neck";
};

export type StructureHit = {
  name: string;
  kind: "见顶" | "见底";
  frame: "日K" | "周K";
  status: string;
  on: string;
  points: StructurePoint[];
  missing: string[];
  broken: boolean;
  brokenOn: string;
  brokenNote: string;
  measure: string;
  nearNote: string;
};

function day(ms: number) {
  return new Date(ms).toISOString().slice(0, 10);
}

function localLows(bars: YahooCandle[], span = 5) {
  const lows: number[] = [];
  for (let i = span; i < bars.length - span; i += 1) {
    const low = bars[i].l;
    let pivot = true;
    for (let j = i - span; j <= i + span; j += 1) {
      if (j !== i && bars[j].l <= low) {
        pivot = false;
        break;
      }
    }
    if (pivot) lows.push(i);
  }
  return lows;
}

function localHighs(bars: YahooCandle[], span = 5) {
  const highs: number[] = [];
  for (let i = span; i < bars.length - span; i += 1) {
    const high = bars[i].h;
    let pivot = true;
    for (let j = i - span; j <= i + span; j += 1) {
      if (j !== i && bars[j].h >= high) {
        pivot = false;
        break;
      }
    }
    if (pivot) highs.push(i);
  }
  return highs;
}

function neckBetween(bars: YahooCandle[], from: number, to: number, mode: "high" | "low") {
  let index = from + 1;
  let value = mode === "high" ? -Infinity : Infinity;
  for (let k = from + 1; k < to; k += 1) {
    const price = mode === "high" ? bars[k].h : bars[k].l;
    if (mode === "high" ? price > value : price < value) {
      value = price;
      index = k;
    }
  }
  return { index, value };
}

function avgVolume(bars: YahooCandle[], index: number) {
  const slice = bars.slice(Math.max(0, index - 2), Math.min(bars.length, index + 3));
  if (slice.length === 0) return 0;
  return slice.reduce((sum, bar) => sum + bar.v, 0) / slice.length;
}

function fallingInto(bars: YahooCandle[], index: number) {
  const from = Math.max(0, index - 12);
  return bars[index].c < bars[from].c;
}

function risingInto(bars: YahooCandle[], index: number) {
  const from = Math.max(0, index - 12);
  return bars[index].c > bars[from].c;
}

function pct(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}

function laterBreak(bars: YahooCandle[], from: number, price: number, side: "above" | "below") {
  for (let i = from + 1; i < bars.length; i += 1) {
    if (side === "below" && bars[i].c < price) return bars[i];
    if (side === "above" && bars[i].c > price) return bars[i];
  }
  return null;
}

function neckLine(from: number, fromValue: number, to: number, toValue: number) {
  const span = to - from || 1;
  return (index: number) => fromValue + ((toValue - fromValue) * (index - from)) / span;
}

function firstConfirm(bars: YahooCandle[], from: number, price: number, side: "above" | "below") {
  for (let i = from + 1; i < bars.length; i += 1) {
    if (side === "above" && bars[i].c > price) return bars[i];
    if (side === "below" && bars[i].c < price) return bars[i];
  }
  return null;
}

function wBottom(bars: YahooCandle[], frame: "日K" | "周K"): StructureHit | null {
  const lows = localLows(bars);
  for (let i = lows.length - 1; i >= 1; i -= 1) {
    const b = lows[i];
    for (let j = i - 1; j >= 0; j -= 1) {
      const a = lows[j];
      if (b - a < 8 || b - a > 120) continue;
      const left = bars[a].l;
      const right = bars[b].l;
      const base = Math.max(left, right);
      if (Math.abs(left - right) / base > 0.08) continue;
      const neck = neckBetween(bars, a, b, "high");
      if (neck.value <= base) continue;
      const missing: string[] = [];
      const rebound = (neck.value - left) / left;
      const gap = (left - right) / left;
      const span = b - a;
      const volA = avgVolume(bars, a);
      const volB = avgVolume(bars, b);
      if (!fallingInto(bars, a)) missing.push(`缺明显下跌趋势。目前 A 前 12 根收盘从 ${bars[Math.max(0, a - 12)].c.toFixed(2)} 到 ${bars[a].c.toFixed(2)}`);
      if (rebound < 0.1) missing.push(`缺 A 到颈线反弹至少 10%。目前反弹 ${pct(rebound)}`);
      const minBars = frame === "周K" ? 2 : 10;
      if (span < minBars) missing.push(`缺 A 到 B 至少半个月。目前间隔 ${span} 根${frame}`);
      if (right < left && gap > 0.05) missing.push(`缺 B 不低于 A 的 5% 极限。目前低了 ${pct(gap)}`);
      if (volA < volB) missing.push(`缺 A 附近 5 日量能不低于 B。目前 A ${Math.round(volA)}，B ${Math.round(volB)}`);
      const confirmed = firstConfirm(bars, b, neck.value, "above");
      const close = bars[bars.length - 1].c;
      let nearNote = "";
      if (!confirmed) {
        const neckGap = neck.value - close;
        if (neckGap > 0 && neck.value > 0 && neckGap / neck.value <= 0.06) {
          nearNote = `疑似W底：目前还差 ${neckGap.toFixed(2)}（约 ${((neckGap / neck.value) * 100).toFixed(2)}%）就要突破颈线`;
        } else {
          missing.push(`缺收盘突破颈线。目前收盘 ${close.toFixed(2)}，颈线 ${neck.value.toFixed(2)}`);
        }
      }
      const brokenBar = confirmed ? laterBreak(bars, bars.indexOf(confirmed), neck.value, "below") : null;
      return {
        name: "W底",
        kind: "见底",
        frame,
        status: brokenBar ? "已失效" : nearNote ? "疑似W底" : missing.length === 0 ? "收盘突破颈线已确认" : "疑似W底",
        on: day(bars[b].t),
        missing,
        broken: Boolean(brokenBar),
        brokenOn: brokenBar ? day(brokenBar.t) : "",
        brokenNote: brokenBar ? `收盘跌回颈线下方，${neck.value.toFixed(2)}` : "",
        measure: right < left && gap > 0.03 && gap <= 0.05 ? `B 低于 A ${pct(gap)}，处于 3%～5% 极限区间` : "",
        nearNote,
        points: [
          { label: "起始低点 A", on: day(bars[a].t), price: left, role: "pivot" },
          { label: "颈线高点 H", on: day(bars[neck.index].t), price: neck.value, role: "neck" },
          { label: "回踩低点 B", on: day(bars[b].t), price: right, role: "pivot" },
        ],
      };
    }
  }
  return null;
}

function mTop(bars: YahooCandle[], frame: "日K" | "周K"): StructureHit | null {
  const highs = localHighs(bars);
  for (let i = highs.length - 1; i >= 1; i -= 1) {
    const b = highs[i];
    for (let j = i - 1; j >= 0; j -= 1) {
      const a = highs[j];
      if (b - a < 8 || b - a > 120) continue;
      const left = bars[a].h;
      const right = bars[b].h;
      const peak = Math.max(left, right);
      if (Math.abs(left - right) / peak > 0.08) continue;
      const neck = neckBetween(bars, a, b, "low");
      if (neck.value >= peak) continue;
      const missing: string[] = [];
      const pullback = (bars[a].c - bars[neck.index].c) / bars[a].c;
      const span = b - a;
      if (!risingInto(bars, a)) missing.push(`缺明显上升趋势。目前 A 前 12 根收盘从 ${bars[Math.max(0, a - 12)].c.toFixed(2)} 到 ${bars[a].c.toFixed(2)}`);
      if (pullback < 0.1) missing.push(`缺 A 到颈线收盘回撤至少 10%。目前回撤 ${pct(pullback)}`);
      const minBars = frame === "周K" ? 4 : 20;
      if (span < minBars) missing.push(`缺 A 到 B 至少约一个月。目前间隔 ${span} 根${frame}`);
      if (right < left && (left - right) / left > 0.05) missing.push(`缺 B 不低于 A 超过约 5%。目前 B 低于 A ${pct((left - right) / left)}`);
      if (right > left && (right - left) / left > 0.03) missing.push(`缺 B 不高于 A 超过约 3%。目前 B 高于 A ${pct((right - left) / left)}`);
      const confirmed = firstConfirm(bars, b, neck.value, "below");
      if (!confirmed) missing.push(`缺收盘跌破颈线。目前收盘 ${bars[bars.length - 1].c.toFixed(2)}，颈线 ${neck.value.toFixed(2)}`);
      const brokenBar = confirmed ? laterBreak(bars, bars.indexOf(confirmed), neck.value, "above") : null;
      return {
        name: "M顶",
        kind: "见顶",
        frame,
        status: brokenBar ? "已失效" : missing.length === 0 ? "收盘跌破颈线已确认" : "疑似M顶",
        on: day(bars[b].t),
        missing,
        broken: Boolean(brokenBar),
        brokenOn: brokenBar ? day(brokenBar.t) : "",
        brokenNote: brokenBar ? `收盘重新站上颈线，${neck.value.toFixed(2)}` : "",
        measure: "",
        nearNote: "",
        points: [
          { label: "起始高点 A", on: day(bars[a].t), price: left, role: "pivot" },
          { label: "颈线低点", on: day(bars[neck.index].t), price: neck.value, role: "neck" },
          { label: "第二高点 B", on: day(bars[b].t), price: right, role: "pivot" },
        ],
      };
    }
  }
  return null;
}

function cupHandle(bars: YahooCandle[], frame: "日K" | "周K"): StructureHit | null {
  const highs = localHighs(bars);
  const lows = localLows(bars);
  for (let i = highs.length - 1; i >= 0; i -= 1) {
    const right = highs[i];
    for (let j = i - 1; j >= 0; j -= 1) {
      const left = highs[j];
      if (right - left < 20 || right - left > 180) continue;
      const a = bars[left].h;
      const h = bars[right].h;
      if (Math.abs(h - a) / a > 0.08) continue;
      const floor = lows.filter((index) => index > left && index < right);
      if (floor.length === 0) continue;
      const lowIndex = floor.reduce((best, index) => (bars[index].l < bars[best].l ? index : best), floor[0]);
      const l = bars[lowIndex].l;
      if (l > a * 0.92) continue;
      const missing: string[] = [];
      if (!risingInto(bars, left)) missing.push(`缺左杯沿前较柔和上升。目前 A 前 12 根收盘从 ${bars[Math.max(0, left - 12)].c.toFixed(2)} 到 ${bars[left].c.toFixed(2)}`);
      const baseDays = floor.filter((index) => Math.abs(bars[index].l - l) / l < 0.02).length;
      if (baseDays < 2) missing.push(`缺杯底附近横盘约 5 个交易日。目前接近杯底的试探有 ${baseDays} 次`);
      if (h > a) missing.push(`缺右杯沿不高于 A。目前 H ${h.toFixed(2)}，A ${a.toFixed(2)}，高了 ${pct((h - a) / a)}`);
      if (h < a && (a - h) / a > 0.03) missing.push(`缺右杯沿低于 A 不超过 3%。目前低了 ${pct((a - h) / a)}`);
      const priorLow = Math.min(...bars.slice(Math.max(0, left - 20), left).map((bar) => bar.l), a);
      const fib = priorLow < a ? (a - l) / (a - priorLow) : 0;
      if (fib > 0.618) missing.push(`缺杯底回撤不超过 61.8%。目前回撤 ${pct(fib)}`);
      let handleIndex = right;
      let handleLow = h;
      if (right + 1 < bars.length) {
        handleIndex = right + 1;
        for (let k = right + 1; k < bars.length; k += 1) {
          if (bars[k].l < bars[handleIndex].l) handleIndex = k;
        }
        handleLow = bars[handleIndex].l;
        const handleDeep = h - handleLow;
        const rise = h - l;
        if (handleDeep <= 0) missing.push(`缺杯柄回撤。目前 H 之后最低 ${handleLow.toFixed(2)}，还没有低于右杯沿`);
        if (rise > 0 && handleDeep > rise * 0.618) missing.push(`缺杯柄回撤不超过 H 至 L 的 61.8%。目前回撤 ${pct(handleDeep / rise)}`);
      } else {
        missing.push("H 之后还没有形成杯柄");
      }
      const rim = Math.min(a, h);
      const brokenBar = missing.length === 0 ? laterBreak(bars, handleIndex, rim, "below") : null;
      return {
        name: "杯柄形态",
        kind: "见底",
        frame,
        status: brokenBar ? "已失效" : missing.length === 0 ? "合格杯柄候选" : "疑似杯柄",
        on: day(bars[right].t),
        missing,
        broken: Boolean(brokenBar),
        brokenOn: brokenBar ? day(brokenBar.t) : "",
        brokenNote: brokenBar ? `收盘跌回杯沿下方，${rim.toFixed(2)}` : "",
        measure: "",
        nearNote: "",
        points: [
          { label: "左杯沿 A", on: day(bars[left].t), price: a, role: "pivot" },
          { label: "杯底 L", on: day(bars[lowIndex].t), price: l, role: "pivot" },
          { label: "右杯沿 H", on: day(bars[right].t), price: h, role: "neck" },
          { label: "杯柄低点", on: day(bars[handleIndex].t), price: handleLow, role: "pivot" },
        ],
      };
    }
  }
  return null;
}

function headShoulders(
  bars: YahooCandle[],
  frame: "日K" | "周K",
  mode: "top" | "bottom",
): StructureHit | null {
  const pivots = mode === "top" ? localHighs(bars) : localLows(bars);
  for (let i = pivots.length - 1; i >= 2; i -= 1) {
    const right = pivots[i];
    const head = pivots[i - 1];
    const left = pivots[i - 2];
    if (right - left < 12) continue;
    const ls = mode === "top" ? bars[left].h : bars[left].l;
    const hd = mode === "top" ? bars[head].h : bars[head].l;
    const rs = mode === "top" ? bars[right].h : bars[right].l;
    const headExtreme = mode === "top" ? hd > ls && hd > rs : hd < ls && hd < rs;
    if (!headExtreme && (mode === "top" ? hd < Math.max(ls, rs) : hd > Math.min(ls, rs))) continue;
    const leftNeck = neckBetween(bars, left, head, mode === "top" ? "low" : "high");
    const rightNeck = neckBetween(bars, head, right, mode === "top" ? "low" : "high");
    const line = neckLine(leftNeck.index, leftNeck.value, rightNeck.index, rightNeck.value);
    const missing: string[] = [];
    const span = right - left;
    if (mode === "top" && !risingInto(bars, left)) missing.push(`缺左肩前明显上升。目前前 12 根收盘从 ${bars[Math.max(0, left - 12)].c.toFixed(2)} 到 ${bars[left].c.toFixed(2)}`);
    if (mode === "bottom" && !fallingInto(bars, left)) missing.push(`缺左肩前明显下跌。目前前 12 根收盘从 ${bars[Math.max(0, left - 12)].c.toFixed(2)} 到 ${bars[left].c.toFixed(2)}`);
    if (mode === "top" && !(hd > ls && hd > rs)) missing.push(`缺头部严格高于两肩。目前头 ${hd.toFixed(2)}，左肩 ${ls.toFixed(2)}，右肩 ${rs.toFixed(2)}`);
    if (mode === "top") {
      const shoulderGap = Math.abs(ls - rs) / Math.max(ls, rs);
      if (shoulderGap > 0.05) missing.push(`两肩高度差超过 5%。目前相差 ${(shoulderGap * 100).toFixed(1)}%`);
    }
    if (mode === "bottom" && !(hd < ls && hd < rs)) missing.push(`缺头部严格低于两肩。目前头 ${hd.toFixed(2)}，左肩 ${ls.toFixed(2)}，右肩 ${rs.toFixed(2)}`);
    const minBars = frame === "周K" ? 4 : 20;
    if (span < minBars) missing.push(`缺完整结构约一个月。目前跨度 ${span} 根${frame}`);
    if (mode === "top") {
      const slope = (rightNeck.value - leftNeck.value) / leftNeck.value;
      if (slope < -0.05) {
        missing.push(`颈线向下倾斜过大。L2 低于 L1 ${(Math.abs(slope) * 100).toFixed(1)}%，超过 5%，实盘参考价值低`);
      }
    }
    const close = bars[bars.length - 1].c;
    const neckNow = line(bars.length - 1);
    let confirmed = null as YahooCandle | null;
    for (let i = right + 1; i < bars.length; i += 1) {
      const neck = line(i);
      if (mode === "top" && bars[i].c < neck) {
        confirmed = bars[i];
        break;
      }
      if (mode === "bottom" && bars[i].c > neck) {
        confirmed = bars[i];
        break;
      }
    }
    if (mode === "bottom" && !confirmed) missing.push(`缺收盘站上颈线。目前收盘 ${close.toFixed(2)}，颈线 ${neckNow.toFixed(2)}`);
    let nearNote = "";
    if (mode === "top" && !confirmed) {
      const gap = close - neckNow;
      if (gap > 0 && close > 0 && gap / close <= 0.05) {
        nearNote = `疑似头肩顶：目前还差 ${gap.toFixed(2)}（约 ${((gap / close) * 100).toFixed(2)}%）就要跌破颈线`;
      } else {
        missing.push(`缺 B 肩回撤收盘严格低于颈线。目前收盘 ${close.toFixed(2)}，颈线 ${neckNow.toFixed(2)}`);
      }
    }
    let brokenBar = null as YahooCandle | null;
    if (confirmed) {
      const start = bars.indexOf(confirmed);
      for (let i = start + 1; i < bars.length; i += 1) {
        const neck = line(i);
        if (mode === "top" && bars[i].c > neck) {
          brokenBar = bars[i];
          break;
        }
        if (mode === "bottom" && bars[i].c < neck * 0.97) {
          brokenBar = bars[i];
          break;
        }
      }
    }
    const aPull = mode === "top" ? ls - leftNeck.value : leftNeck.value - ls;
    const hPull = mode === "top" ? hd - rightNeck.value : rightNeck.value - hd;
    const minDrop = Math.max(aPull, hPull);
    return {
      name: mode === "top" ? "头肩顶" : "头肩底",
      kind: mode === "top" ? "见顶" : "见底",
      frame,
      status: brokenBar
        ? "已失效"
        : nearNote
          ? "疑似头肩顶"
          : missing.length === 0
            ? mode === "top"
              ? "B肩回撤收盘跌破颈线已确认"
              : "颈线上方"
            : mode === "top"
              ? "疑似头肩顶"
              : "疑似头肩底",
      on: day(bars[right].t),
      missing,
      broken: Boolean(brokenBar),
      brokenOn: brokenBar ? day(brokenBar.t) : "",
      brokenNote: brokenBar
        ? mode === "top"
          ? `头肩顶失效：收盘重新站上颈线，${line(bars.indexOf(brokenBar)).toFixed(2)}`
          : `收盘跌回颈线下方超过 3%，${line(bars.indexOf(brokenBar)).toFixed(2)}`
        : "",
      measure:
        mode === "top"
          ? `最小跌幅 ${minDrop.toFixed(2)}（A回撤 ${(ls - leftNeck.value).toFixed(2)}，H回撤 ${(hd - rightNeck.value).toFixed(2)}）；颈线${rightNeck.value >= leftNeck.value ? "上倾或近水平" : "下倾"}`
          : "",
      nearNote,
      points: [
        { label: mode === "top" ? "左肩最高点 A" : "左肩最低点 A", on: day(bars[left].t), price: ls, role: "pivot" },
        { label: mode === "top" ? "颈线低点 L1" : "颈线高点 P1", on: day(bars[leftNeck.index].t), price: leftNeck.value, role: "neck" },
        { label: mode === "top" ? "头最高点 H" : "头最低点 H", on: day(bars[head].t), price: hd, role: "pivot" },
        { label: mode === "top" ? "颈线低点 L2" : "颈线高点 P2", on: day(bars[rightNeck.index].t), price: rightNeck.value, role: "neck" },
        { label: mode === "top" ? "右肩最高点 B" : "右肩最低点 B", on: day(bars[right].t), price: rs, role: "pivot" },
      ],
    };
  }
  return null;
}

export function scanStructures(bars: YahooCandle[], frame: "日K" | "周K"): StructureHit[] {
  const windowed = bars.slice(-250);
  if (windowed.length < 40) return [];
  return [
    wBottom(windowed, frame),
    mTop(windowed, frame),
    cupHandle(windowed, frame),
    headShoulders(windowed, frame, "top"),
    headShoulders(windowed, frame, "bottom"),
  ].filter((hit): hit is StructureHit => hit != null && (hit.missing.length === 0 || Boolean(hit.nearNote)) && !hit.broken);
}
