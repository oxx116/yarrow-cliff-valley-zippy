import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { RequireAccess } from "@/components/require-access";
import { TickerLogo } from "@/components/ticker-logo";
import { WatchMark } from "@/components/watch-mark";
import { WelcomeSplash } from "@/components/welcome-splash";
import { ZoneChain } from "@/components/zones";
import { useShortcutLabel } from "@/components/command-search";
import { firstArrival, noteStockClick } from "@/lib/access";
import { btcQuote, indexQuote, oilQuote, type BtcQuote } from "@/lib/btc";
import { currentZoneLabel, etDateLabel, listedBoard, parseBrief, parseValueBand, rightBreakZone, type WatchState } from "@/lib/brief";
import { ThreeCandleCard } from "@/components/three-candle";
import { getBoardSparks, getYahooFacts, type YahooFacts } from "@/lib/yahoo";
import { listHome, type BreakoutExit, type Level, type WatchMove } from "@/lib/levels";

export const Route = createFileRoute("/")({ component: Home });

const boards: { key: WatchState; title: string; tone: string }[] = [
  { key: "右侧突破", title: "Breakout", tone: "text-[#006747]" },
  { key: "破位走空", title: "Breakdown", tone: "text-[#9b1c1c]" },
  { key: "破位走弱", title: "Weakening", tone: "text-[#c2410c]" },
];

function money(value: number, digits = 2) {
  return value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function FearGreed() {
  const [data, setData] = useState<{ score: number; rating: string; prev: number } | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const response = await fetch("https://production.dataviz.cnn.io/index/fearandgreed/graphdata");
        const json = await response.json();
        const fg = json.fear_and_greed;
        if (alive && fg) {
          setData({ score: Math.round(fg.score), rating: fg.rating, prev: Math.round(fg.previous_close) });
        }
      } catch {
        /* ignore */
      }
    };
    load();
    const id = setInterval(load, 5 * 60 * 1000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  if (!data) {
    return <div className="h-[92px] animate-pulse rounded-2xl bg-[#cc0000]/80" />;
  }

  const labels: Record<string, string> = {
    "extreme fear": "极度恐惧",
    fear: "恐惧",
    neutral: "中性",
    greed: "贪婪",
    "extreme greed": "极度贪婪",
  };

  return (
    <div className="relative flex h-[92px] items-center gap-3 overflow-hidden rounded-2xl bg-[#cc0000] px-3 py-3 text-white shadow-sm">
      <div className="relative size-14 shrink-0">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90">
          <circle cx="50" cy="50" r="40" fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="10" />
          <circle
            cx="50"
            cy="50"
            r="40"
            fill="none"
            stroke="#fff"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={`${(data.score / 100) * 251} 251`}
          />
        </svg>
        <span className="absolute inset-0 grid place-items-center text-base font-bold tabular-nums">{data.score}</span>
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-bold">{labels[data.rating] ?? data.rating}</p>
        <p className="text-[11px] text-white/70">Fear & Greed</p>
        <p className="mt-1 text-[11px] text-white/60">昨日 {data.prev}</p>
      </div>
      <span className="absolute right-3 bottom-2 text-lg font-black leading-none tracking-tight">CNN</span>
    </div>
  );
}

function BtcCard() {
  return <LiveCard kind="btc" />;
}

function VixCard() {
  return <LiveCard kind="vix" />;
}

function WtiCard() {
  return <LiveCard kind="wti" />;
}

function DxyCard() {
  return <LiveCard kind="dxy" />;
}

const liveStyle = {
  btc: { title: "BTC/USDT", source: "BINANCE", accent: "text-[#F0B90B]", bg: "bg-[#0b0e11]", prefix: "$", every: 500 },
  vix: { title: "VIX", source: "CBOE", accent: "text-white", bg: "bg-[#141820]", prefix: "", every: 10000 },
  wti: { title: "WTI", source: "BINANCE", accent: "text-[#e8c37a]", bg: "bg-[#1a140c]", prefix: "$", every: 500 },
  dxy: { title: "DXY", source: "ICE", accent: "text-[#9ecbff]", bg: "bg-[#102033]", prefix: "", every: 10000 },
} as const;

function LiveCard({ kind }: { kind: keyof typeof liveStyle }) {
  const style = liveStyle[kind];
  const [quote, setQuote] = useState<BtcQuote | null>(null);

  useEffect(() => {
    let alive = true;
    const pull = () => {
      const symbol = kind === "dxy" ? "DX-Y.NYB" : "^VIX";
      const job = kind === "btc" ? btcQuote() : kind === "wti" ? oilQuote() : indexQuote({ data: { symbol } });
      void job
        .then((next) => {
          if (alive && next) setQuote(next);
        })
        .catch(() => undefined);
    };
    pull();
    const id = setInterval(pull, style.every);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [kind, style.every]);

  const up = (quote?.change ?? 0) > 0;
  const down = (quote?.change ?? 0) < 0;
  const tone = up ? "text-[#0ecb81]" : down ? "text-[#f6465d]" : "text-white";

  return (
    <div className={`relative flex h-[92px] flex-col justify-center overflow-hidden rounded-2xl px-3 py-3 text-white shadow-sm ${style.bg}`}>
      <div className="flex items-center justify-between gap-2">
        <p className={`text-xs font-semibold tracking-wide ${style.accent}`}>{style.title}</p>
        <span className="text-[10px] font-bold text-white/50">{style.source}</span>
      </div>
      <p className={`mt-1 text-xl font-bold tabular-nums leading-none ${tone}`}>
        {quote ? `${style.prefix}${money(quote.price)}` : "—"}
      </p>
      <p className={`mt-1.5 text-xs tabular-nums ${tone}`}>
        {quote
          ? `${quote.change > 0 ? "+" : ""}${money(quote.change)}  ${quote.percent > 0 ? "+" : ""}${quote.percent.toFixed(2)}%`
          : "连接中"}
      </p>
    </div>
  );
}

function SearchGlass({ color = false }: { color?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={color ? "search-glass-color absolute inset-0 size-9" : "size-9"}>
      <circle cx="10.5" cy="10.5" r="6.25" fill="none" stroke={color ? "url(#gemini-glass)" : "currentColor"} strokeWidth="2.6" />
      <path d="M15.2 15.2 20 20" fill="none" stroke={color ? "url(#gemini-glass)" : "currentColor"} strokeWidth="2.6" strokeLinecap="round" />
      {color ? (
        <defs>
          <linearGradient id="gemini-glass" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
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

function initialQuery() {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("q")?.trim() ?? "";
}

function Home() {
  const [rows, setRows] = useState<Level[] | null>(null);
  const [moves, setMoves] = useState<WatchMove[]>([]);
  const [exits, setExits] = useState<BreakoutExit[]>([]);
  const [entered, setEntered] = useState<Record<string, string>>({});
  const [sparks, setSparks] = useState<Record<string, number[]>>({});
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState(initialQuery);
  const [submitted, setSubmitted] = useState(initialQuery);
  const [focus, setFocus] = useState<WatchState | "变动" | "持仓" | null>(null);
  const [spark, setSpark] = useState(0);
  const [hello, setHello] = useState<"" | "new" | "back">("");
  const glassWave = useRef(0);
  const keys = useShortcutLabel();

  useEffect(() => {
    const oauth = sessionStorage.getItem("mt-oauth-hello") === "1";
    const back = sessionStorage.getItem("mt-welcome-back") === "1";
    if (!oauth && !back) return;
    sessionStorage.removeItem("mt-oauth-hello");
    sessionStorage.removeItem("mt-welcome-back");
    void firstArrival()
      .then((row) => {
        const key = row?.id ? `mt-welcomed:${row.id}` : "";
        const seen = key ? localStorage.getItem(key) === "1" : false;
        if (row?.fresh && row.id && !seen) {
          localStorage.setItem(key, "1");
          setHello("new");
          return;
        }
        setHello("back");
      })
      .catch(() => setHello("back"));
  }, []);

  useEffect(() => {
    let alive = true;
    listHome()
      .then((next) => {
        if (!alive) return;
        setRows(next.levels);
        setMoves(next.moves);
        setExits(next.exits ?? []);
        setEntered(next.boardEntered ?? {});
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const reset = () => {
      setQuery("");
      setSubmitted("");
      setFocus(null);
    };
    const find = (event: Event) => {
      const ticker = String((event as CustomEvent<string>).detail ?? "").trim();
      if (!ticker) return;
      setFocus(null);
      setQuery(ticker);
      setSubmitted(ticker);
    };
    window.addEventListener("app-home", reset);
    window.addEventListener("app-find", find);
    return () => {
      window.removeEventListener("app-home", reset);
      window.removeEventListener("app-find", find);
    };
  }, []);

  const needle = submitted.trim().toLowerCase();
  const shown = useMemo(() => {
    if (!needle || !rows) return null;
    return (
      rows.find((level) => level.ticker.toLowerCase() === needle || level.name.toLowerCase() === needle) ??
      rows.find((level) => level.ticker.toLowerCase().includes(needle) || level.name.toLowerCase().includes(needle)) ??
      null
    );
  }, [needle, rows]);

  useEffect(() => {
    if (!shown?.ticker) return;
    void noteStockClick({ data: { ticker: shown.ticker } }).catch(() => undefined);
    window.dispatchEvent(new CustomEvent("app-stock", { detail: shown.ticker }));
    return () => {
      window.dispatchEvent(new CustomEvent("app-stock", { detail: "" }));
    };
  }, [shown?.ticker]);

  function search(event: FormEvent) {
    event.preventDefault();
    const wave = glassWave.current + 1;
    glassWave.current = wave;
    setSpark(wave);
    window.setTimeout(() => {
      if (glassWave.current === wave) setSpark(0);
    }, 1600);
    setFocus(null);
    setSubmitted(query.trim());
  }

  const grouped = useMemo(() => {
    const map: Record<WatchState, Level[]> = { 右侧突破: [], 破位走空: [], 破位走弱: [] };
    for (const level of rows ?? []) {
      const board = listedBoard(level.brief, level.lastClose, level.lastOpen, level.rightPhase === "in" || level.rightPhase === "watch");
      if (board) map[board].push(level);
    }
    const rank = (level: Level) => entered[level.ticker.toUpperCase()] || "";
    for (const key of Object.keys(map) as WatchState[]) {
      map[key].sort((a, b) => rank(b).localeCompare(rank(a)));
    }
    return map;
  }, [rows, entered]);

  const holdings = useMemo(() => (rows ?? []).filter((level) => level.rightPhase === "in"), [rows]);

  const sparkKey = useMemo(() => {
    const tickers = [
      ...holdings.map((level) => level.ticker),
      ...grouped["右侧突破"].slice(0, 8).map((level) => level.ticker),
      ...grouped["破位走空"].slice(0, 8).map((level) => level.ticker),
      ...grouped["破位走弱"].slice(0, 8).map((level) => level.ticker),
    ];
    return [...new Set(tickers.map((ticker) => ticker.toUpperCase()))].slice(0, 40).join(",");
  }, [holdings, grouped]);

  useEffect(() => {
    const unique = sparkKey.split(",").filter(Boolean);
    if (!unique.length) return;
    let alive = true;
    void getBoardSparks({ data: { tickers: unique } })
      .then((next) => {
        if (alive) setSparks(next);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [sparkKey]);

  return (
    <RequireAccess>
      {hello ? <WelcomeSplash line={hello === "back" ? "歡迎回來" : "歡迎"} onDone={() => setHello("")} /> : null}
      <main className="mx-auto max-w-7xl px-4 pb-12 sm:px-5 md:pb-16">
        <div className={shown || needle ? "hidden" : undefined}>
          <section className="mx-auto w-full max-w-xl pb-1 pt-8 text-center md:pt-12">
            <h1 className="font-latin text-4xl font-medium tracking-[0.04em] text-[#006747] md:text-5xl">
              <span className="text-ink">F</span>ind <span className="text-ink">a</span> <span className="text-ink">S</span>tock
            </h1>
            <form onSubmit={search} className="mx-auto mt-5 flex items-center gap-2 text-left">
              <label className="relative min-w-0 flex-1">
                <span className="sr-only">Search ticker or name</span>
                <input
                  id="stock-search"
                  value={query}
                  placeholder="Search ticker or name, e.g. TSM"
                  autoComplete="off"
                  onChange={(event) => setQuery(event.target.value)}
                  className="h-14 w-full rounded-full border border-black/10 bg-white px-6 pr-20 text-lg text-ink shadow-sm outline-none placeholder:text-faint"
                />
                <kbd className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 rounded-md border border-black/10 bg-white/90 px-1.5 py-0.5 text-[11px] tracking-wide text-faint">
                  {keys}
                </kbd>
              </label>
              <button type="submit" aria-label="Search" className="grid h-14 w-14 shrink-0 place-items-center text-ink">
                <span className="relative grid size-9 place-items-center">
                  {spark > 0 ? <SearchGlass key={spark} color /> : <SearchGlass />}
                </span>
              </button>
            </form>
            {failed ? <p className="mt-6 text-sm text-bad">位置暂时读不出来，刷新再试。</p> : null}
            {needle && rows && !shown ? <p className="mt-6 text-sm text-ink">无观察结果，敬请期待</p> : null}
          </section>
          {needle || (focus && focus !== "持仓") ? null : (
            <div className="mx-auto mt-6 grid max-w-6xl grid-cols-2 gap-3 lg:grid-cols-5">
              <FearGreed />
              <BtcCard />
              <VixCard />
              <WtiCard />
              <DxyCard />
            </div>
          )}
        </div>

        {needle && !shown ? <p className="pt-16 text-center text-sm text-muted">{rows ? "无观察结果，敬请期待" : "正在打开"}</p> : null}
        {needle && shown ? (
          <StockView
            level={shown}
            onBack={() => {
              setQuery("");
              setSubmitted("");
              if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
            }}
          />
        ) : null}

        {needle || !rows ? null : focus === "变动" ? (
          <Changes
            moves={moves}
            open
            onToggle={() => setFocus(null)}
            onOpen={(ticker) => {
              setQuery(ticker);
              setSubmitted(ticker);
            }}
          />
        ) : focus && focus !== "持仓" ? (
          <Board
            title={boards.find((board) => board.key === focus)?.title ?? ""}
            tone={boards.find((board) => board.key === focus)?.tone ?? ""}
            rows={grouped[focus]}
            sparks={sparks}
            open
            onToggle={() => setFocus(null)}
            onOpen={(level) => {
              setQuery(level.ticker);
              setSubmitted(level.ticker);
            }}
          />
        ) : (
          <>
            <section className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {boards.map((board) => (
                <Board
                  key={board.key}
                  title={board.title}
                  tone={board.tone}
                  rows={grouped[board.key]}
                  sparks={sparks}
                  open={false}
                  onToggle={() => {
                    setFocus(board.key);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  onOpen={(level) => {
                    setQuery(level.ticker);
                    setSubmitted(level.ticker);
                  }}
                />
              ))}
              <Changes
                moves={moves}
                open={false}
                onToggle={() => {
                  setFocus("变动");
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                onOpen={(ticker) => {
                  setQuery(ticker);
                  setSubmitted(ticker);
                }}
              />
            </section>
            <Holdings
              rows={holdings}
              exits={exits}
              sparks={sparks}
              open={focus === "持仓"}
              onToggle={() => setFocus(focus === "持仓" ? null : "持仓")}
              onOpen={(level) => {
                setQuery(level.ticker);
                setSubmitted(level.ticker);
              }}
            />
          </>
        )}
      </main>
    </RequireAccess>
  );
}

function priceTone(level: Level) {
  const close = Number(level.lastClose);
  const open = Number(level.lastOpen);
  if (!Number.isFinite(close) || !Number.isFinite(open) || close === open) return "text-ink";
  return close > open ? "text-[#00a650]" : "text-bad";
}

function MiniSpark({ points, up }: { points?: number[]; up: boolean | null }) {
  if (!points || points.length < 2) return <span className="block h-9" />;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const line = points
    .map((price, index) => {
      const x = (index / (points.length - 1)) * 140;
      const y = 32 - ((price - min) / span) * 26;
      return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
  const color = up === null ? "#8b9096" : up ? "#1d7a45" : "#d64545";
  return (
    <svg viewBox="0 0 140 36" className="h-9 w-full" aria-hidden="true">
      <path d={line} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function moveOf(level: Level) {
  const close = Number(level.lastClose);
  const open = Number(level.lastOpen);
  if (!Number.isFinite(close) || !Number.isFinite(open)) return { up: null as boolean | null, arrow: "" };
  if (close === open) return { up: null, arrow: "—" };
  return close > open ? { up: true, arrow: "▲" } : { up: false, arrow: "▼" };
}

function zoneLine(level: Level) {
  return currentZoneLabel(level.brief, level.lastClose) || "";
}

function Board({
  title,
  tone,
  rows,
  sparks,
  open,
  onToggle,
  onOpen,
}: {
  title: string;
  tone: string;
  rows: Level[];
  sparks: Record<string, number[]>;
  open: boolean;
  onToggle: () => void;
  onOpen: (level: Level) => void;
}) {
  const [filter, setFilter] = useState("");
  const shown = open
    ? rows.filter((level) => level.ticker.toLowerCase().includes(filter.trim().toLowerCase()))
    : rows.slice(0, 5);
  return (
    <section className={open ? "mt-8" : "rounded-3xl bg-surface p-4 card-shadow"}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className={`font-latin text-xl font-semibold tracking-wide ${tone}`}>
          {title} <span className="text-sm">+ {rows.length}</span>
        </h2>
        {open ? (
          <button type="button" onClick={onToggle} className="text-sm text-[#3d6f8f]">
            返回
          </button>
        ) : null}
      </div>
      {open ? (
        <input
          value={filter}
          placeholder="Search this list"
          onChange={(event) => setFilter(event.target.value)}
          className="mt-4 h-11 w-full max-w-sm rounded-full border border-black/10 bg-white px-4 text-sm outline-none"
        />
      ) : null}
      <div className={open ? "mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" : "mt-3 space-y-2"}>
        {shown.map((level) => {
          const move = moveOf(level);
          const tonePrice = move.up === null ? "text-ink" : move.up ? "text-[#00a650]" : "text-bad";
          const zone = zoneLine(level);
          const right = rightBreakZone(level.brief);
          const when = etDateLabel(level.closeAt);
          return (
            <button
              key={level.id}
              type="button"
              onClick={() => onOpen(level)}
              className="w-full rounded-2xl bg-white px-3 py-3 text-left transition-colors hover:bg-[#e7f6ee]"
            >
              <span className="flex items-center gap-2">
                <TickerLogo ticker={level.ticker} />
                <span className="text-lg font-bold tracking-tight text-ink">{level.ticker}</span>
              </span>
              <MiniSpark points={sparks[level.ticker.toUpperCase()]} up={move.up} />
              <span className="flex items-end justify-between gap-3 whitespace-nowrap">
                <span className="min-w-0 truncate text-sm font-semibold text-[#3c4348]">{zone || (right ? `右侧 ${right.low}–${right.high}` : "")}</span>
                <span className={`shrink-0 text-sm font-bold tabular-nums ${tonePrice}`}>
                  {move.arrow} {level.lastClose || "—"}
                </span>
              </span>
              <span className="mt-1 block whitespace-nowrap text-[11px] text-faint">{when ? `ET ${when}` : ""}</span>
            </button>
          );
        })}
        {rows.length === 0 ? <p className="py-6 text-center text-sm text-muted">暂无</p> : null}
      </div>
      {!open && rows.length > 5 ? (
        <div className="mt-3 text-right">
          <button type="button" onClick={onToggle} className="text-sm text-[#3d6f8f]">
            查看全部
          </button>
        </div>
      ) : null}
    </section>
  );
}

function Changes({
  moves,
  open,
  onToggle,
  onOpen,
}: {
  moves: WatchMove[];
  open: boolean;
  onToggle: () => void;
  onOpen: (ticker: string) => void;
}) {
  const sorted = [...moves].sort((a, b) => b.movedAt.localeCompare(a.movedAt));
  const preview = sorted.slice(0, 8);
  const groups: { day: string; items: WatchMove[] }[] = [];
  for (const move of sorted) {
    const day = etDateLabel(move.movedAt) || "—";
    const last = groups.at(-1);
    if (last?.day === day) last.items.push(move);
    else groups.push({ day, items: [move] });
  }
  return (
    <section className={open ? "mt-8" : "rounded-3xl bg-surface p-4 card-shadow"}>
      <div className="flex items-baseline justify-between">
        <h2 className="font-latin text-xl font-semibold tracking-wide text-[#006747]">Changes</h2>
        {open ? (
          <button type="button" onClick={onToggle} className="text-sm text-[#3d6f8f]">
            返回
          </button>
        ) : null}
      </div>
      {open ? (
        <div className="mt-6 space-y-8">
          {groups.map((group) => (
            <div key={group.day}>
              <p className="text-sm font-semibold tracking-wide text-[#1e3a8a]">ET {group.day}</p>
              <div className="mt-3 grid grid-cols-4 gap-2 sm:gap-3 md:grid-cols-4 xl:grid-cols-6">
                {group.items.map((move) => (
                  <ChangeCard key={move.id} move={move} onOpen={onOpen} />
                ))}
              </div>
            </div>
          ))}
          {groups.length === 0 ? <p className="py-6 text-center text-sm text-muted">暂无</p> : null}
        </div>
      ) : (
        <div className="relative mt-3">
          <span className="absolute top-2 bottom-2 left-[7px] w-px bg-[#c5d0dc]" />
          <span className="absolute top-0 left-[3px] text-[10px] leading-none text-[#1e3a8a]">▲</span>
          <div className="space-y-1">
            {preview.map((move) => (
              <button
                key={move.id}
                type="button"
                onClick={() => onOpen(move.ticker)}
                className="relative w-full py-2 pl-6 text-left transition-colors hover:bg-[#e7f6ee]"
              >
                <span className="absolute top-4 left-[4px] size-[7px] rounded-full bg-[#1e3a8a]" />
                <span className="flex items-center gap-2">
                  <TickerLogo ticker={move.ticker} />
                  <span className="font-bold text-ink">{move.ticker}</span>
                </span>
                <span className="mt-1 block text-sm text-muted">
                  {move.action === "加入" ? "增加到" : "从"}
                  <span className="font-bold text-[#1e3a8a]">{move.board}</span>
                  {move.action === "加入" ? "" : "移除"}
                </span>
                <span className="mt-0.5 block whitespace-nowrap text-[11px] text-faint">
                  {etDateLabel(move.movedAt) ? `ET ${etDateLabel(move.movedAt)}` : ""}
                </span>
              </button>
            ))}
          </div>
          {preview.length === 0 ? <p className="py-6 text-center text-sm text-muted">暂无</p> : null}
          {sorted.length > 8 ? (
            <div className="mt-2 text-right">
              <button type="button" onClick={onToggle} className="text-sm text-[#3d6f8f]">
                查看全部
              </button>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

function ChangeCard({ move, onOpen }: { move: WatchMove; onOpen: (ticker: string) => void }) {
  const added = move.action === "加入";
  return (
    <button
      type="button"
      onClick={() => onOpen(move.ticker)}
      className="group flex flex-col gap-2 rounded-2xl border border-black/5 bg-white px-3 py-3 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#b7e0c2] hover:shadow-md"
    >
      <span className="flex items-center gap-2">
        <TickerLogo ticker={move.ticker} />
        <span className="truncate text-base font-bold text-ink">{move.ticker}</span>
      </span>
      <span className="text-xs leading-5 text-muted">
        {added ? "增加到" : "从"}
        <span className="mx-0.5 font-bold text-[#1e3a8a]">{move.board}</span>
        {added ? "" : "移除"}
      </span>
    </button>
  );
}

function Holdings({
  rows,
  exits,
  sparks,
  open,
  onToggle,
  onOpen,
}: {
  rows: Level[];
  exits: BreakoutExit[];
  sparks: Record<string, number[]>;
  open: boolean;
  onToggle: () => void;
  onOpen: (level: Level) => void;
}) {
  const cost = rows.reduce((sum, level) => sum + (Number(level.rightCost) || 0), 0);
  const now = rows.reduce((sum, level) => sum + (Number(level.lastClose) || 0), 0);
  const realized = exits.reduce((sum, exit) => sum + ((Number(exit.exitPrice) || 0) - (Number(exit.cost) || 0)), 0);
  const openPnl = now - cost;
  const total = openPnl + realized;
  const base = cost + exits.reduce((sum, exit) => sum + (Number(exit.cost) || 0), 0);
  const pnl = base > 0 ? (total / base) * 100 : 0;
  const tone = pnl > 0 ? "text-[#00a650]" : pnl < 0 ? "text-bad" : "text-muted";
  const shown = open ? rows : rows.slice(0, 6);
  const [panel, setPanel] = useState<"持仓" | "止盈" | "止损">("持仓");
  const wins = exits.filter((exit) => exit.kind === "止盈");
  const losses = exits.filter((exit) => exit.kind === "止损");
  return (
    <section className="mt-6 rounded-3xl bg-surface p-4 card-shadow">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-latin text-xl font-semibold tracking-wide text-[#006747]">
          {panel === "持仓" ? "Holdings" : panel === "止盈" ? "历史止盈" : "历史止损"}
        </h2>
        {panel === "持仓" ? (
          <p className={`text-lg font-bold tabular-nums ${tone}`}>{rows.length || exits.length ? `${pnl > 0 ? "+" : ""}${pnl.toFixed(2)}%` : ""}</p>
        ) : (
          <button type="button" onClick={() => setPanel("持仓")} className="text-sm text-[#3d6f8f]">
            返回
          </button>
        )}
      </div>
      {panel === "持仓" ? (
        <>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((level) => {
              const entry = Number(level.rightCost);
              const close = Number(level.lastClose);
              const ret = entry > 0 && Number.isFinite(close) ? ((close - entry) / entry) * 100 : 0;
              const color = ret > 0 ? "text-[#00a650]" : ret < 0 ? "text-bad" : "text-muted";
              const wash = ret > 0 ? "bg-[#e7f6ee]" : ret < 0 ? "bg-[#fdecec]" : "bg-white";
              const move = moveOf(level);
              const when = etDateLabel(level.closeAt);
              return (
                <button key={level.id} type="button" onClick={() => onOpen(level)} className={`rounded-2xl px-3 py-3 text-left ${wash}`}>
                  <span className="flex items-center gap-2">
                    <TickerLogo ticker={level.ticker} />
                    <span className="text-lg font-bold text-ink">{level.ticker}</span>
                  </span>
                  <MiniSpark points={sparks[level.ticker.toUpperCase()]} up={move.up} />
                  <span className="flex items-end justify-between gap-2 whitespace-nowrap text-xs text-muted">
                    <span>
                      Cost ${level.rightCost || "—"}
                      <span className="mt-0.5 block">{when ? `ET ${when}` : ""}</span>
                    </span>
                    <span className="text-right">
                      <span className={`block text-sm font-semibold tabular-nums ${move.up === false ? "text-bad" : move.up ? "text-[#00a650]" : "text-ink"}`}>
                        ${Number.isFinite(close) ? money(close) : "—"}
                      </span>
                      <span className={`text-lg font-bold ${color}`}>{entry ? `${ret > 0 ? "+" : ""}${ret.toFixed(2)}%` : "—"}</span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          {rows.length === 0 ? <p className="py-6 text-center text-sm text-muted">暂无持仓</p> : null}
          {rows.length > 6 ? (
            <div className="mt-3 text-right">
              <button type="button" onClick={onToggle} className="text-sm text-[#3d6f8f]">
                {open ? "收起" : "查看全部"}
              </button>
            </div>
          ) : null}
          <div className="mt-4 flex gap-3">
            <button type="button" onClick={() => setPanel("止盈")} className="rounded-full border border-black/10 px-4 py-1.5 text-sm text-[#006747]">
              查看止盈
            </button>
            <button type="button" onClick={() => setPanel("止损")} className="rounded-full border border-black/10 px-4 py-1.5 text-sm text-bad">
              查看止损
            </button>
          </div>
        </>
      ) : (
        <ExitList rows={panel === "止盈" ? wins : losses} onOpen={onOpen} />
      )}
    </section>
  );
}

function ExitList({ rows, onOpen }: { rows: BreakoutExit[]; onOpen: (level: Level) => void }) {
  if (rows.length === 0) return <p className="py-6 text-center text-sm text-muted">暂无</p>;
  return (
    <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map((exit) => {
        const cost = Number(exit.cost);
        const price = Number(exit.exitPrice);
        const ret = cost > 0 && Number.isFinite(price) ? ((price - cost) / cost) * 100 : 0;
        const win = exit.kind === "止盈";
        return (
          <button
            key={exit.id}
            type="button"
            onClick={() => onOpen({ ticker: exit.ticker } as Level)}
            className={`relative overflow-hidden rounded-2xl px-3 py-3 text-left ${win ? "bg-[#e7f6ee]" : "bg-[#f5f5f7]"}`}
          >
            <span className="flex items-center gap-2">
              <TickerLogo ticker={exit.ticker} />
              <span className="text-lg font-bold text-ink">{exit.ticker}</span>
            </span>
            <span className="mt-2 block text-xs text-muted">
              Cost ${exit.cost || "—"} · Exit ${exit.exitPrice || "—"}
            </span>
            <span className="mt-1 block text-xs text-faint">ET {etDateLabel(exit.exitedOn) || exit.exitedOn}</span>
            <span className={`mt-1 block text-lg font-bold ${win ? "text-[#00a650]" : "text-bad"}`}>
              {ret > 0 ? "+" : ""}
              {ret.toFixed(2)}%
            </span>
            <span className={`absolute right-3 bottom-3 text-xl font-black tracking-widest ${win ? "text-[#00a650]/40" : "text-[#8b9096]/50"}`}>
              {win ? "WIN" : "LOSS"}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function StockView({ level, onBack }: { level: Level; onBack: () => void }) {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [level.ticker]);
  const parsed = parseBrief(level.brief);
  const y26 = parseValueBand(level.value2026);
  const y27 = parseValueBand(level.value2027);
  const zone = currentZoneLabel(level.brief, level.lastClose);
  const [facts, setFacts] = useState<YahooFacts | null>(null);
  useEffect(() => {
    let alive = true;
    void getYahooFacts({ data: { ticker: level.ticker } })
      .then((next) => {
        if (alive) setFacts(next);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [level.ticker]);
  return (
    <section className="mx-auto max-w-6xl pt-8">
      <button type="button" onClick={onBack} className="text-sm text-[#3d6f8f]">
        ← 返回
      </button>
      <div className="mt-4 flex items-center gap-3">
        <TickerLogo ticker={level.ticker} />
        <h1 className="text-3xl font-bold text-ink">{level.ticker}</h1>
        <WatchMark ticker={level.ticker} />
        <span className={`ml-auto text-2xl font-bold tabular-nums ${priceTone(level)}`}>{level.lastClose || "—"}</span>
      </div>
      {zone ? <p className="mt-2 text-sm text-muted">{zone}</p> : null}
      {level.comment ? (
        <article className="mt-4 rounded-3xl bg-[#f4f3ef] p-6 card-shadow">
          <p className="text-base font-semibold text-ink">快评</p>
          <p className="mt-3 whitespace-pre-wrap text-base font-semibold leading-8 text-[#2c3136]">{level.comment}</p>
        </article>
      ) : null}
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(18rem,1fr)]">
        <div className="rounded-3xl bg-[#f5f5f7] p-5 card-shadow">
          <ZoneChain
            support={parsed.support}
            resistance={parsed.resistance}
            close={level.lastClose}
            open={level.lastOpen}
            closeAt={level.closeAt}
            openAt={level.openAt}
            supportAt={level.supportAt}
            resistanceAt={level.resistanceAt}
          />
        </div>
        <div className="grid gap-3">
          <FactsCard facts={facts} />
          <ValueCard year="2026价值交易区间" band={y26} close={level.lastClose} raw={level.value2026} />
          <ValueCard year="2027价值交易区间" band={y27} close={level.lastClose} raw={level.value2027} />
        </div>
      </div>
      <ThreeCandleCard ticker={level.ticker} />
    </section>
  );
}

function FactsCard({ facts }: { facts: YahooFacts | null }) {
  const pe = Number(facts?.pe);
  const hasPe = Number.isFinite(pe) && pe > 0;
  const pct = hasPe ? Math.min(100, (Math.min(pe, 50) / 50) * 100) : 0;
  const tone = !hasPe ? "#1d1d1f" : pe < 15 ? "#1d7a45" : pe <= 30 ? "#8a7a55" : "#c41e16";
  const label = !hasPe ? "" : pe < 15 ? "偏低" : pe <= 30 ? "中等" : "偏高";
  return (
    <div className="rounded-3xl bg-[#f3f7fb] p-4 card-shadow">
      <div className="flex items-baseline justify-between">
        <p className="text-xs font-medium tracking-wide text-muted">市盈率</p>
        {label ? (
          <span className="text-xs font-semibold" style={{ color: tone }}>
            {label}
          </span>
        ) : null}
      </div>
      <p className="mt-1 text-2xl font-bold tabular-nums" style={{ color: tone }}>
        {facts?.pe || "—"}
      </p>
      <div className="relative mt-3 h-2">
        <div className="absolute inset-x-0 top-0.5 h-1.5 rounded-full bg-[#e7e4de]" />
        <div className="absolute top-0.5 left-0 h-1.5 rounded-full" style={{ width: `${pct}%`, background: tone }} />
        {hasPe ? (
          <span
            className="absolute top-0 size-2.5 -translate-x-1/2 rounded-full border-2 border-white"
            style={{ left: `${pct}%`, background: tone }}
          />
        ) : null}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-faint">
        <span>0</span>
        <span>15</span>
        <span>30</span>
        <span>50+</span>
      </div>
      <div className="mt-2 flex gap-4 text-xs text-muted">
        <span>最高 {facts?.dayHigh || "—"}</span>
        <span>最低 {facts?.dayLow || "—"}</span>
      </div>
    </div>
  );
}

function ValueCard({
  year,
  band,
  close,
  raw,
}: {
  year: string;
  band: { low: number; high: number } | null;
  close: string;
  raw: string;
}) {
  if (!band) {
    return (
      <div className="rounded-3xl bg-[#f3f7fb] p-4 card-shadow">
        <p className="text-lg font-bold text-ink">{year}</p>
        <p className="mt-2 text-sm text-muted">{raw.trim() ? raw : "暂无数据"}</p>
      </div>
    );
  }
  const low = Math.round(band.low);
  const high = Math.round(band.high);
  const mid = Math.round((band.low + band.high) / 2);
  const price = Number(close);
  const hasPrice = Number.isFinite(price);
  const span = high - low || 1;
  const pct = hasPrice ? Math.min(108, Math.max(-8, ((price - low) / span) * 100)) : 50;
  const midPct = ((mid - low) / span) * 100;
  const vs = hasPrice && mid ? ((price - mid) / mid) * 100 : null;
  const outside = hasPrice && (price < low || price > high);
  return (
    <div className="rounded-3xl bg-[#f3f7fb] p-4 card-shadow">
      <div className="flex items-baseline justify-between">
        <p className="text-lg font-bold text-ink">{year}</p>
        <p className="text-xs text-muted">
          {low}–{high}
        </p>
      </div>
      <div className="relative mt-5 h-8">
        <div className="absolute top-3 right-0 left-0 h-1.5 rounded-full bg-[#e7e4de]" />
        <div className="absolute top-3 left-0 h-1.5 rounded-full bg-[#d7efe3]" style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
        <span className="absolute top-2 h-3.5 w-px bg-[#8a7a55]" style={{ left: `${midPct}%` }} />
        {hasPrice ? (
          <span
            className="absolute top-1.5 size-4 -translate-x-1/2 rounded-full border-2 border-white shadow"
            style={{ left: `${Math.min(100, Math.max(0, pct))}%`, background: outside ? "#c41e16" : "#1d1d1f" }}
          />
        ) : null}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-faint">
        <span>{low}</span>
        <span>中位 {mid}</span>
        <span>{high}</span>
      </div>
      {hasPrice ? (
        <p className="mt-2 text-sm text-ink">
          现价 <span className="font-semibold tabular-nums">{price.toFixed(2)}</span>
          {vs != null ? (
            <span className={`ml-2 font-semibold ${vs > 0 ? "text-[#00a650]" : vs < 0 ? "text-bad" : "text-muted"}`}>
              {vs > 0 ? "+" : ""}
              {vs.toFixed(1)}% vs 中位
            </span>
          ) : null}
          {outside ? <span className="ml-2 text-xs text-bad">{price < low ? "低于区间" : "高于区间"}</span> : null}
        </p>
      ) : null}
    </div>
  );
}
