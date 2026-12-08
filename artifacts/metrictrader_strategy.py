"""MetricTrader 量化策略规则（可运行版）

把课程规则和网站现用口径写成代码，方便回测和检查。
K 线形态评分达到 60 分（含 60）即满足条件：
见底形态出现后，当天收盘或次日买入；
见顶形态出现后，当天收盘或次日卖出。
形态失效按各自失效条件离场。

用法：
    python metrictrader_strategy.py
    python metrictrader_strategy.py --ticker TSM
"""

from __future__ import annotations

import argparse
import json
import math
from dataclasses import asdict, dataclass
from typing import Iterable


@dataclass
class Bar:
    date: str
    o: float
    h: float
    l: float
    c: float
    v: float = 0.0


def body(bar: Bar) -> float:
    return abs(bar.c - bar.o)


def upper(bar: Bar) -> float:
    return bar.h - max(bar.o, bar.c)


def lower(bar: Bar) -> float:
    return min(bar.o, bar.c) - bar.l


def bull(bar: Bar) -> bool:
    return bar.c > bar.o


def bear(bar: Bar) -> bool:
    return bar.c < bar.o


def range_of(bar: Bar) -> float:
    return bar.h - bar.l


def avg(values: Iterable[float]) -> float:
    items = list(values)
    return sum(items) / len(items) if items else 0.0


def volume_read(current: float, baseline: float) -> dict:
    if baseline <= 0 or current <= 0:
        return {"label": "无量能", "ratio": 0.0, "score": 0}
    ratio = current / baseline
    if ratio < 0.9:
        return {"label": "缩量", "ratio": ratio, "score": 10}
    if ratio <= 1.1:
        return {"label": "平量", "ratio": ratio, "score": 35}
    if ratio < 1.5:
        return {"label": "未达放量", "ratio": ratio, "score": 50}
    if ratio < 1.8:
        return {"label": "最低放量", "ratio": ratio, "score": 75}
    if ratio < 2.5:
        return {"label": "明显放量", "ratio": ratio, "score": 90}
    return {"label": "强放量", "ratio": ratio, "score": 100}


def grade_of(score: float) -> str:
    if score > 90:
        return "强烈"
    if score >= 75:
        return "标准"
    if score >= 60:
        return "及格"
    if score >= 55:
        return "可观察"
    return "无效"


def score_pattern(soft: bool, volume_score: float) -> dict:
    form = 70 if soft else 100
    score = round(form * 0.68 + volume_score * 0.32)
    return {"form": form, "volume": volume_score, "score": score, "grade": grade_of(score), "pass": score >= 60}


def trend_of(window: list[Bar]) -> str:
    if len(window) < 3:
        return "背景不足"
    first, _, last = window[-3:]
    highs = [bar.h for bar in window[-3:]]
    lows = [bar.l for bar in window[-3:]]
    rising = all(highs[i] > highs[i - 1] for i in range(1, 3)) and all(lows[i] > lows[i - 1] for i in range(1, 3))
    falling = all(highs[i] < highs[i - 1] for i in range(1, 3)) and all(lows[i] < lows[i - 1] for i in range(1, 3))
    if rising or (last.l > first.l and last.h > first.h):
        return "上涨"
    if falling or (last.l < first.l and last.h < first.h):
        return "下跌"
    return "横盘"


def place_of(bars: list[Bar], close: float) -> dict:
    window = bars[-20:]
    if len(window) < 20:
        return {"percentile": None, "zone": "数据不足"}
    high = max(bar.h for bar in window)
    low = min(bar.l for bar in window)
    span = high - low or 1
    percentile = (close - low) / span
    if percentile <= 0.2:
        zone = "低位区"
    elif percentile >= 0.8:
        zone = "高位区"
    else:
        zone = "中位区"
    return {"percentile": round(percentile, 4), "zone": zone, "high": high, "low": low}


@dataclass
class Signal:
    name: str
    kind: str
    date: str
    note: str
    invalidation: str
    break_above: float | None = None
    break_below: float | None = None
    break_how: str = "close"
    place: str = ""
    score: int = 0
    grade: str = ""
    passed: bool = False
    action: str = "观望"
    timing: str = ""
    status: str = "有效"
    broken_on: str = ""


def star_shape(bar: Bar) -> bool:
    span = range_of(bar)
    if span <= 0:
        return False
    real = body(bar)
    if real / span > 0.2:
        return False
    if upper(bar) < real and lower(bar) < real:
        return False
    return True


def scored_fields(scored: dict, score: int | None = None, kind: str = "") -> dict:
    if score == 0:
        return {"score": 0, "grade": "不计分", "passed": False, "action": "观望", "timing": ""}
    value = scored["score"]
    passed = value >= 60
    action = "观望"
    timing = ""
    if passed and kind == "止跌":
        action = "买入"
        timing = "见底形态出现后，当天收盘或次日买入"
    elif passed and kind == "见顶":
        action = "卖出"
        timing = "见顶形态出现后，当天收盘或次日卖出"
    return {"score": value, "grade": scored["grade"], "passed": passed, "action": action, "timing": timing}


def scan_candle_patterns(bars: list[Bar]) -> list[Signal]:
    signals: list[Signal] = []
    for index in range(2, len(bars)):
        window = bars[: index + 1]
        a, b, c = window[-3:]
        trend = trend_of(window[-3:])
        baseline = avg(bar.v for bar in window[-6:-1])
        vol = volume_read(c.v, baseline)
        place = place_of(window, c.c)
        scored = score_pattern(trend in {"横盘", "背景不足"}, vol["score"])
        hammer = body(c) > 0 and lower(c) >= body(c) * 2 and upper(c) <= body(c) * 0.5
        inverted = body(c) > 0 and upper(c) >= body(c) * 2 and lower(c) <= body(c) * 0.5
        if trend == "下跌" and hammer:
            signals.append(Signal("锤子线", "止跌", c.date, f"下影至少实体两倍。量能{vol['label']}", "后续最低价跌破本根最低点即失效。", break_below=c.l, **scored_fields(scored, kind="止跌")))
        elif trend == "上涨" and hammer:
            signals.append(Signal("上吊线", "见顶", c.date, f"外形同锤子，位置在上涨。量能{vol['label']}", "后续价格突破本根最高点即失效。", break_above=c.h, **scored_fields(scored, kind="见顶")))
        if trend == "下跌" and inverted:
            signals.append(Signal("倒锤子线", "止跌", c.date, f"上影至少实体两倍。量能{vol['label']}", "先要收盘站上实体上沿；确认后 5 日内收盘跌破实体下沿即失效。", break_above=max(c.o, c.c), break_below=min(c.o, c.c), break_how="invert", **scored_fields(scored, kind="止跌")))
        elif trend == "上涨" and inverted:
            signals.append(Signal("流星线", "见顶", c.date, f"上影至少实体两倍。量能{vol['label']}", "后续突破本根最高点即失效。", break_above=c.h, **scored_fields(scored, kind="见顶")))

        at_bottom = place["zone"] == "低位区"
        at_top = place["zone"] == "高位区"
        volume_ok = vol["ratio"] >= 0.9
        if volume_ok and bear(b) and bull(c) and c.o < b.l and c.c > b.h:
            note = "" if at_bottom else "不满足相对底部，但两根形态与抱线相符。"
            signals.append(Signal("看涨抱线", "止跌", c.date, f"阳线实体包住前一根整根。{note}量能{vol['label']}", "后续跌破本根最低点即失效。", break_below=c.l, place=place["zone"], **scored_fields(scored, score=0 if not at_bottom else None, kind="止跌")))
        if volume_ok and bear(c) and c.o > b.h and c.c < b.l:
            note = "" if at_top else "不满足相对顶部，但两根形态与抱线相符。"
            signals.append(Signal("看跌抱线", "见顶", c.date, f"阴线实体包住前一根整根。{note}量能{vol['label']}", "后续突破本根最高点即失效。", break_above=c.h, place=place["zone"], **scored_fields(scored, score=0 if not at_top else None, kind="见顶")))
        if bear(b) and bull(c) and c.o > b.c and c.c < b.o:
            note = "" if at_bottom else "不满足相对底部，但两根形态与孕线相符。"
            signals.append(Signal("看涨孕线", "止跌", c.date, f"前一根阴线实体包住当日阳线。{note}", "后续最低价触及或低于前一根最低点即失效。", break_below=b.l, break_how="touch", place=place["zone"], **scored_fields(scored, score=0 if not at_bottom else None, kind="止跌")))
        if bull(b) and bear(c) and c.o < b.c and c.c > b.o:
            note = "" if at_top else "不满足相对顶部，但两根形态与孕线相符。"
            signals.append(Signal("看跌孕线", "见顶", c.date, f"前一根阳线实体包住当日阴线。{note}", "后续最高价触及或超过前一根最高点即失效。", break_above=b.h, break_how="touch", place=place["zone"], **scored_fields(scored, score=0 if not at_top else None, kind="见顶")))
        if star_shape(b) and bear(a) and bull(c) and c.c > a.o:
            note = "" if at_bottom else "启明星出现，但出现的位置不对。"
            signals.append(Signal("启明星", "止跌", c.date, f"中间星线，当天收盘高于趋势K开盘。{note}", "后续收盘严格低于三根最低点即失效。", break_below=min(a.l, b.l, c.l), break_how="close-below", place=place["zone"], **scored_fields(scored, kind="止跌")))
        if star_shape(b) and bull(a) and bear(c) and c.c < a.l:
            note = "" if at_top else "黄昏之星出现，但出现的位置不对。"
            signals.append(Signal("黄昏之星", "见顶", c.date, f"中间星线，当天收盘跌破趋势K最低。{note}", "后续突破三根最高点即失效。", break_above=max(a.h, b.h, c.h), place=place["zone"], **scored_fields(scored, kind="见顶")))
    return mark_breaks(bars, signals)


def mark_breaks(bars: list[Bar], signals: list[Signal]) -> list[Signal]:
    for signal in signals:
        for bar in bars:
            if bar.date <= signal.date:
                continue
            if signal.break_how == "touch":
                hit = (signal.break_below is not None and bar.l <= signal.break_below) or (signal.break_above is not None and bar.h >= signal.break_above)
            elif signal.break_how == "close-below":
                hit = signal.break_below is not None and bar.c < signal.break_below
            elif signal.break_how == "invert":
                hit = signal.break_below is not None and bar.c < signal.break_below
            else:
                hit = (signal.break_below is not None and bar.l < signal.break_below) or (signal.break_above is not None and bar.h > signal.break_above)
            if hit:
                signal.status = "已失效"
                signal.broken_on = bar.date
                break
    return signals


def pivots(bars: list[Bar], wing: int = 3, kind: str = "low") -> list[int]:
    found = []
    for index in range(wing, len(bars) - wing):
        window = bars[index - wing : index + wing + 1]
        if kind == "low" and bars[index].l == min(bar.l for bar in window):
            found.append(index)
        if kind == "high" and bars[index].h == max(bar.h for bar in window):
            found.append(index)
    return found


def scan_w_bottom(bars: list[Bar]) -> list[Signal]:
    window = bars[-80:]
    lows = pivots(window, 3, "low")
    highs = pivots(window, 3, "high")
    out = []
    for a_index in lows:
        for b_index in lows:
            if b_index - a_index < 10:
                continue
            between = [index for index in highs if a_index < index < b_index]
            if not between:
                continue
            h_index = max(between, key=lambda index: window[index].h)
            a, h, b = window[a_index], window[h_index], window[b_index]
            rebound = (h.h - a.l) / a.l if a.l else 0
            if rebound < 0.10 or b.l < a.l * 0.95:
                continue
            later = window[b_index + 1 :]
            confirmed = next((bar for bar in later if bar.c > h.h), None)
            out.append(Signal("W底", "止跌", b.date, f"A {a.date}，颈线 {h.date}，B {b.date}。A到H反弹 {rebound:.1%}。", "确认后收盘跌回颈线即结构被破坏。", break_below=h.h, status="已确认突破" if confirmed else "未确认", broken_on=confirmed.date if confirmed else ""))
    return out[-3:]


def scan_m_top(bars: list[Bar]) -> list[Signal]:
    window = bars[-80:]
    highs = pivots(window, 3, "high")
    lows = pivots(window, 3, "low")
    out = []
    for a_index in highs:
        for b_index in highs:
            if b_index - a_index < 10:
                continue
            between = [index for index in lows if a_index < index < b_index]
            if not between:
                continue
            l_index = min(between, key=lambda index: window[index].l)
            a, low, b = window[a_index], window[l_index], window[b_index]
            retrace = (a.c - low.c) / a.c if a.c else 0
            if retrace < 0.10 or abs(b.h - a.h) / a.h > 0.05:
                continue
            later = window[b_index + 1 :]
            confirmed = next((bar for bar in later if bar.c < low.l), None)
            out.append(Signal("M顶", "见顶", b.date, f"A {a.date}，颈线 {low.date}，B {b.date}。回撤 {retrace:.1%}。", "确认后收盘重新站上颈线，只记阶段性下行被破坏。", break_below=low.l, status="已确认跌破" if confirmed else "未确认", broken_on=confirmed.date if confirmed else ""))
    return out[-3:]


def scan_head_shoulders(bars: list[Bar]) -> list[Signal]:
    window = bars[-120:]
    highs = pivots(window, 4, "high")
    lows = pivots(window, 4, "low")
    out = []
    for left in highs:
        for head in highs:
            for right in highs:
                if not (left < head < right):
                    continue
                if window[head].h <= window[left].h or window[head].h <= window[right].h:
                    continue
                left_lows = [index for index in lows if left < index < head]
                right_lows = [index for index in lows if head < index < right]
                if not left_lows or not right_lows:
                    continue
                l1 = min(left_lows, key=lambda index: window[index].l)
                l2 = min(right_lows, key=lambda index: window[index].l)
                neck = min(window[l1].l, window[l2].l)
                later = window[right + 1 :]
                confirmed = next((bar for bar in later if bar.c < neck), None)
                out.append(Signal("头肩顶", "见顶", window[right].date, f"左肩 {window[left].date}，头 {window[head].date}，右肩 {window[right].date}。", "收盘严格低于当日对应颈线才确认；重新站上只记下行观察结束。", break_below=neck, status="已确认" if confirmed else "未确认", broken_on=confirmed.date if confirmed else ""))
    for left in lows:
        for head in lows:
            for right in lows:
                if not (left < head < right):
                    continue
                if window[head].l >= window[left].l or window[head].l >= window[right].l:
                    continue
                left_highs = [index for index in highs if left < index < head]
                right_highs = [index for index in highs if head < index < right]
                if not left_highs or not right_highs:
                    continue
                p1 = max(left_highs, key=lambda index: window[index].h)
                p2 = max(right_highs, key=lambda index: window[index].h)
                neck = max(window[p1].h, window[p2].h)
                later = window[right + 1 :]
                confirmed = next((bar for bar in later if bar.c > neck), None)
                out.append(Signal("头肩底", "止跌", window[right].date, f"左肩 {window[left].date}，头 {window[head].date}，右肩 {window[right].date}。", "收盘站上颈线才确认；上破后向下偏离超过 3% 记假突破。", break_above=neck, status="已确认" if confirmed else "未确认", broken_on=confirmed.date if confirmed else ""))
    return out[-4:]


def scan_cup_handle(bars: list[Bar]) -> list[Signal]:
    if len(bars) < 40:
        return []
    window = bars[-120:]
    highs = pivots(window, 4, "high")
    lows = pivots(window, 4, "low")
    out = []
    for a_index in highs:
        later_lows = [index for index in lows if index > a_index]
        if not later_lows:
            continue
        l_index = min(later_lows, key=lambda index: window[index].l)
        prior = window[: a_index + 1]
        start = min(prior, key=lambda bar: bar.l)
        rise = window[a_index].h - start.l
        if rise <= 0:
            continue
        retrace = (window[a_index].h - window[l_index].l) / rise
        if retrace > 0.618:
            continue
        later_highs = [index for index in highs if index > l_index]
        if not later_highs:
            continue
        h_index = max(later_highs, key=lambda index: window[index].h)
        if window[h_index].h > window[a_index].h or window[h_index].h < window[a_index].h * 0.97:
            continue
        handle = window[h_index:]
        if len(handle) < 2:
            continue
        handle_low = min(bar.l for bar in handle)
        span = window[h_index].h - window[l_index].l or 1
        if (window[h_index].h - handle_low) / span > 0.618:
            continue
        later = window[h_index + 1 :]
        confirmed = next((bar for bar in later if bar.c > window[h_index].h), None)
        out.append(Signal("杯柄形态", "止跌", window[h_index].date, f"左沿 {window[a_index].date}，杯底 {window[l_index].date}，右沿 {window[h_index].date}。杯底回撤 {retrace:.1%}。", "收盘突破右沿和杯沿区才记结构完成。", break_above=window[h_index].h, status="已确认突破" if confirmed else "杯柄形成中", broken_on=confirmed.date if confirmed else ""))
    return out[-2:]


def scan_large_patterns(bars: list[Bar]) -> list[Signal]:
    return scan_w_bottom(bars) + scan_m_top(bars) + scan_head_shoulders(bars) + scan_cup_handle(bars)


def wilder_rsi(closes: list[float], period: int) -> list[float | None]:
    values: list[float | None] = [None] * len(closes)
    if len(closes) <= period:
        return values
    gains = []
    losses = []
    for index in range(1, period + 1):
        change = closes[index] - closes[index - 1]
        gains.append(max(change, 0))
        losses.append(max(-change, 0))
    avg_gain = avg(gains)
    avg_loss = avg(losses)
    values[period] = 100 if avg_loss == 0 else 100 - 100 / (1 + avg_gain / avg_loss)
    for index in range(period + 1, len(closes)):
        change = closes[index] - closes[index - 1]
        avg_gain = (avg_gain * (period - 1) + max(change, 0)) / period
        avg_loss = (avg_loss * (period - 1) + max(-change, 0)) / period
        values[index] = 100 if avg_loss == 0 else 100 - 100 / (1 + avg_gain / avg_loss)
    return values


def rsi_band(value: float | None) -> str:
    if value is None:
        return "数据不足"
    if value > 80:
        return "超买"
    if value < 20:
        return "超卖"
    return "正常区间"


def scan_rsi(bars: list[Bar]) -> dict:
    closes = [bar.c for bar in bars]
    rsi6 = wilder_rsi(closes, 6)
    rsi24 = wilder_rsi(closes, 24)
    latest6 = next((value for value in reversed(rsi6) if value is not None), None)
    latest24 = next((value for value in reversed(rsi24) if value is not None), None)
    divergences = []
    start = 0
    for index in range(1, len(bars)):
        if None in (rsi6[index], rsi24[index], rsi6[index - 1], rsi24[index - 1]):
            continue
        crossed = (rsi6[index - 1] - rsi24[index - 1]) * (rsi6[index] - rsi24[index]) <= 0
        if crossed or index == len(bars) - 1:
            points = [item for item in range(start, index + 1) if rsi6[item] is not None]
            for earlier in points:
                for later in points:
                    if later <= earlier:
                        continue
                    if bars[later].c > bars[earlier].c and rsi6[later] < rsi6[earlier]:
                        divergences.append(Signal("顶背离", "见顶", bars[later].date, f"{bars[earlier].date} 收盘 {bars[earlier].c:.2f} / RSI6 {rsi6[earlier]:.2f}；{bars[later].date} 收盘 {bars[later].c:.2f} / RSI6 {rsi6[later]:.2f}。", "RSI6 反向并交叉 RSI24，或价格和 RSI6 重新同向创新高，即修复。"))
                    if bars[later].c < bars[earlier].c and rsi6[later] > rsi6[earlier]:
                        divergences.append(Signal("底背离", "止跌", bars[later].date, f"{bars[earlier].date} 收盘 {bars[earlier].c:.2f} / RSI6 {rsi6[earlier]:.2f}；{bars[later].date} 收盘 {bars[later].c:.2f} / RSI6 {rsi6[later]:.2f}。", "RSI6 反向并交叉 RSI24，或价格和 RSI6 重新同向创新低，即修复。"))
            start = index
    return {
        "rsi6": None if latest6 is None else round(latest6, 2),
        "rsi24": None if latest24 is None else round(latest24, 2),
        "band": rsi_band(latest6),
        "divergences": [asdict(item) for item in divergences[-8:]],
    }


def analyze(bars: list[Bar]) -> dict:
    candles = scan_candle_patterns(bars)
    trades = [
        {
            "date": item.date,
            "name": item.name,
            "kind": item.kind,
            "score": item.score,
            "grade": item.grade,
            "action": item.action,
            "timing": item.timing,
            "status": item.status,
            "broken_on": item.broken_on,
            "invalidation": item.invalidation,
        }
        for item in candles
        if item.action in {"买入", "卖出"}
    ]
    return {
        "rule": "K线形态达到60分（含60）即满足条件：见底当天收盘或次日买入，见顶当天收盘或次日卖出。失效即离场。",
        "bars": len(bars),
        "from": bars[0].date if bars else "",
        "to": bars[-1].date if bars else "",
        "trades": trades,
        "candle_patterns": [asdict(item) for item in candles[-12:]],
        "large_patterns": [asdict(item) for item in scan_large_patterns(bars)],
        "rsi": scan_rsi(bars),
    }


def load_yahoo(ticker: str) -> list[Bar]:
    import urllib.request

    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{ticker}?range=2y&interval=1d"
    request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(request, timeout=20) as response:
        payload = json.loads(response.read().decode())
    result = payload["chart"]["result"][0]
    stamps = result["timestamp"]
    quote = result["indicators"]["quote"][0]
    bars = []
    for index, stamp in enumerate(stamps):
        values = [quote[key][index] for key in ("open", "high", "low", "close", "volume")]
        if any(value is None or (isinstance(value, float) and math.isnan(value)) for value in values):
            continue
        bars.append(Bar(date=stamp_to_day(stamp), o=values[0], h=values[1], l=values[2], c=values[3], v=values[4] or 0))
    return bars


def stamp_to_day(stamp: int) -> str:
    import datetime

    return datetime.datetime.utcfromtimestamp(stamp).strftime("%Y-%m-%d")


def demo() -> list[Bar]:
    bars = []
    price = 100.0
    for index in range(80):
        drift = -0.4 if index < 30 else 0.5
        price = max(20, price + drift)
        bars.append(Bar(f"2026-01-{(index % 28) + 1:02d}", price - 1, price + 2, price - 2, price, 1_000_000 + index * 1000))
    return bars


def main() -> None:
    parser = argparse.ArgumentParser(description="MetricTrader 量化策略规则检查")
    parser.add_argument("--ticker", default="", help="用 Yahoo 拉近 2 年日K，例如 TSM")
    args = parser.parse_args()
    bars = load_yahoo(args.ticker) if args.ticker else demo()
    print(json.dumps(analyze(bars), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
