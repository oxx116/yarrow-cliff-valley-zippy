import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { listWatch, removeWatch, type WatchItem } from "@/lib/access";
import { RequireAccess } from "@/components/require-access";
import { TickerLogo } from "@/components/ticker-logo";
import { refreshWatch } from "@/components/watch-mark";
import { getYahooCandles } from "@/lib/yahoo";

export const Route = createFileRoute("/watch")({ component: WatchPage });

function money(raw: string) {
  const value = Number(raw);
  if (!Number.isFinite(value)) return "—";
  return `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function moveOf(item: WatchItem) {
  const close = Number(item.close);
  const open = Number(item.open);
  if (!Number.isFinite(close) || !Number.isFinite(open) || open <= 0) return { up: true, pct: "", mark: "" };
  const pct = ((close - open) / open) * 100;
  const up = close >= open;
  return { up, pct: `${up ? "+" : ""}${pct.toFixed(2)}%`, mark: close === open ? "—" : up ? "▲" : "▼" };
}

function Spark({ ticker, up }: { ticker: string; up: boolean }) {
  const [points, setPoints] = useState<number[]>([]);
  useEffect(() => {
    let alive = true;
    void getYahooCandles({ data: { ticker } })
      .then((bars) => {
        if (!alive) return;
        setPoints(bars.slice(-22).map((bar) => bar.c));
      })
      .catch(() => {
        if (alive) setPoints([]);
      });
    return () => {
      alive = false;
    };
  }, [ticker]);
  if (points.length < 2) return <span className="block h-10" />;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const line = points
    .map((price, index) => {
      const x = (index / (points.length - 1)) * 120;
      const y = 36 - ((price - min) / span) * 30;
      return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
  const color = up ? "#1d7a45" : "#d64545";
  return (
    <svg viewBox="0 0 120 40" className="h-10 w-full" aria-hidden="true">
      <path d={line} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function WatchHeart({ ticker, onGone }: { ticker: string; onGone: () => void }) {
  const [white, setWhite] = useState(false);
  return (
    <button
      type="button"
      aria-label={`移出 ${ticker}`}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (white) return;
        setWhite(true);
        void removeWatch({ data: { ticker } }).then(() => onGone());
      }}
      className="grid size-8 place-items-center"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5">
        <path
          d="M12 20.4 4.4 13.1a4.8 4.8 0 0 1 6.8-6.8L12 7.1l.8-.8a4.8 4.8 0 0 1 6.8 6.8L12 20.4z"
          fill={white ? "#ffffff" : "#e7a0a0"}
          stroke={white ? "#ffffff" : "#e7a0a0"}
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

function WatchGlass({ color = false }: { color?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={color ? "search-glass-color absolute inset-0 size-6" : "size-6"}>
      <circle cx="10.5" cy="10.5" r="6.25" fill="none" stroke={color ? "url(#watch-glass)" : "currentColor"} strokeWidth="2.6" />
      <path d="M15.2 15.2 20 20" fill="none" stroke={color ? "url(#watch-glass)" : "currentColor"} strokeWidth="2.6" strokeLinecap="round" />
      {color ? (
        <defs>
          <linearGradient id="watch-glass" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4285F4" />
            <stop offset="38%" stopColor="#9B72CB" />
            <stop offset="68%" stopColor="#D96570" />
            <stop offset="100%" stopColor="#F4B400" />
          </linearGradient>
        </defs>
      ) : null}
    </svg>
  );
}

function WatchPage() {
  const [rows, setRows] = useState<WatchItem[] | null>(null);
  const [query, setQuery] = useState("");
  const [spark, setSpark] = useState(0);
  const glassWave = useRef(0);

  function load() {
    return listWatch()
      .then((next) => {
        setRows(next);
        refreshWatch();
      })
      .catch(() => setRows([]));
  }

  useEffect(() => {
    void load();
  }, []);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = rows ?? [];
    if (!needle) return list;
    return list.filter((item) => item.ticker.toLowerCase().includes(needle));
  }, [rows, query]);

  function find(event: FormEvent) {
    event.preventDefault();
    const wave = glassWave.current + 1;
    glassWave.current = wave;
    setSpark(wave);
    window.setTimeout(() => {
      if (glassWave.current === wave) setSpark(0);
    }, 1600);
  }

  return (
    <RequireAccess>
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-5xl font-medium tracking-tight text-ink">我的自选</h1>
            <p className="mt-2 text-sm text-muted">
              {rows ? `${rows.length} 只` : "读取中"} · 最新加入的排在最前
            </p>
          </div>
          <form onSubmit={find} className="flex w-full items-center gap-1 sm:w-64" autoComplete="off">
            <label className="min-w-0 flex-1">
              <span className="sr-only">查找自选代码</span>
              <input
                value={query}
                placeholder="查找代码"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                onChange={(event) => setQuery(event.target.value)}
                className="h-11 w-full rounded-full border border-black/10 bg-white px-4 text-sm text-ink outline-none placeholder:text-faint"
              />
            </label>
            <button type="submit" aria-label="查找" className="grid size-10 shrink-0 place-items-center text-ink">
              <span className="relative grid size-6 place-items-center">
                {spark > 0 ? <WatchGlass key={spark} color /> : <WatchGlass />}
              </span>
            </button>
          </form>
        </div>
        {rows === null ? <p className="mt-10 text-sm text-muted">正在读取</p> : null}
        {rows && shown.length === 0 ? (
          <p className="mt-10 text-sm text-muted">{query.trim() ? "自选里没有这只" : "暂无自选"}</p>
        ) : null}
        <ul className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(15.5rem,1fr))] gap-3">
          {shown.map((item) => {
            const move = moveOf(item);
            const tone = move.up ? "text-[#1d7a45]" : "text-[#d64545]";
            return (
              <li key={item.ticker}>
                <a
                  href={`/?q=${encodeURIComponent(item.ticker)}&from=watch`}
                  className="group block rounded-3xl bg-[#f4f3ef] px-4 py-4 shadow-sm transition-colors hover:bg-[#e8e5dc]"
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <TickerLogo ticker={item.ticker} />
                      <span className="truncate text-xl font-bold tracking-tight text-ink">{item.ticker}</span>
                    </span>
                    <WatchHeart ticker={item.ticker} onGone={() => void load()} />
                  </span>
                  <span className="mt-3 block">
                    <Spark ticker={item.ticker} up={move.up} />
                  </span>
                  <span className="mt-2 flex items-end justify-between gap-2">
                    <span className={`text-lg font-semibold tabular-nums ${tone}`}>
                      {move.mark} {money(item.close)}
                    </span>
                    {move.pct ? <span className={`text-sm font-semibold tabular-nums ${tone}`}>{move.pct}</span> : null}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      </main>
    </RequireAccess>
  );
}
