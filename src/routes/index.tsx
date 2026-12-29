import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { RequireAccess } from "@/components/require-access";
import { TickerLogo } from "@/components/ticker-logo";
import { WatchMark } from "@/components/watch-mark";
import { WelcomeSplash } from "@/components/welcome-splash";
import { ZoneChain } from "@/components/zones";
import { markBackNavigation } from "@/lib/scroll-restoration";
import { useShortcutLabel } from "@/components/command-search";
import { firstArrival, noteStockClick } from "@/lib/access";
import { btcQuote, indexQuote, oilQuote, indicesQuote, cnnFearGreed, type BtcQuote } from "@/lib/btc";
import { currentZoneLabel, etDateLabel, isRightBreak, layoutChain, listedBoard, parseBrief, parseValueBand, rightBreakZone, usEasternStamp, type WatchState, type Zone } from "@/lib/brief";
import { ThreeCandleCard } from "@/components/three-candle";
import { ShortInterestWidget } from "@/components/short-interest-widget";
import { ShortInterestLeaderboard } from "@/components/short-interest-leaderboard";
import { getBoardSparks, getYahooFacts, type YahooFacts } from "@/lib/yahoo";
import { getLevel, listHome, type BreakoutExit, type Level, type WatchMove } from "@/lib/levels";

export const Route = createFileRoute("/")({ component: Home });

const boards: { key: WatchState; title: string; subtitle: string; tone: string; topBar: string; bar: string }[] = [
  { key: "右侧突破", title: "Breakout", subtitle: "放量站上右侧突破区", tone: "text-[#006747]", topBar: "bg-[#1d7a45]", bar: "bg-[#1d7a45]" },
  { key: "破位走空", title: "Breakdown", subtitle: "跌破核心支撑走空", tone: "text-[#9b1c1c]", topBar: "bg-[#c41e16]", bar: "bg-[#c41e16]" },
  { key: "破位走弱", title: "Weakening", subtitle: "跌破趋势支撑转弱", tone: "text-[#c2410c]", topBar: "bg-[#ea580c]", bar: "bg-[#ea580c]" },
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
        const result = await cnnFearGreed();
        if (alive && result) setData(result);
      } catch {
        /* ignore */
      }
    };
    const isTradingDay = () => {
      const now = new Date();
      const et = new Date(now.toLocaleString("en-US", { timeZone: "America/New_York" }));
      const day = et.getDay();
      return day >= 1 && day <= 5;
    };
    load();
    const id = setInterval(() => {
      if (isTradingDay()) load();
    }, 5 * 60 * 1000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  if (!data) {
    return <div className="h-[116px] animate-pulse rounded-3xl bg-gradient-to-br from-[#cc0000] to-[#990000]" />;
  }

  const labels: Record<string, string> = {
    "extreme fear": "极度恐惧",
    fear: "恐惧",
    neutral: "中性",
    greed: "贪婪",
    "extreme greed": "极度贪婪",
  };

  const score = Math.max(0, Math.min(100, data.score));
  const needleDeg = -90 + (score / 100) * 180;
  const activeSeg = score <= 25 ? 0 : score <= 45 ? 1 : score <= 55 ? 2 : score <= 75 ? 3 : 4;
  // 5-segment CNN-style semicircle gauge (center 60,60, r=44)
  const segments = [
    { d: "M 16 60 A 44 44 0 0 1 24.4 34.1", color: "rgba(255,255,255,0.38)" },
    { d: "M 27.6 30.3 A 44 44 0 0 1 46.4 18.2", color: "rgba(255,255,255,0.52)" },
    { d: "M 51.2 16.9 A 44 44 0 0 1 68.8 16.9", color: "rgba(255,255,255,0.68)" },
    { d: "M 73.6 18.2 A 44 44 0 0 1 92.4 30.3", color: "rgba(255,255,255,0.84)" },
    { d: "M 95.6 34.1 A 44 44 0 0 1 104 60", color: "#ffffff" },
  ];

  return (
    <div className="relative flex h-[116px] items-center gap-3 overflow-hidden rounded-3xl bg-gradient-to-br from-[#cc0000] via-[#b80000] to-[#8f0000] px-3.5 py-3 text-white card-shadow board-lift">
      <div className="pointer-events-none absolute -top-8 -right-8 size-28 rounded-full bg-white/[0.06]" />
      <span className="pointer-events-none absolute -right-1 -bottom-2.5 text-[42px] font-black leading-none tracking-tighter text-white/[0.14] select-none">
        CNN
      </span>
      <div className="relative flex w-[92px] shrink-0 flex-col items-center justify-center">
        <svg viewBox="0 0 120 72" className="w-[92px] overflow-visible" aria-hidden="true">
          {segments.map((seg, idx) => (
            <path
              key={idx}
              d={seg.d}
              fill="none"
              stroke={idx === activeSeg ? "#ffffff" : seg.color}
              strokeWidth={idx === activeSeg ? "9.5" : "7"}
              strokeLinecap="round"
              opacity={idx === activeSeg ? 1 : 0.48}
            />
          ))}
          <g
            style={{
              transform: `rotate(${needleDeg}deg)`,
              transformOrigin: "60px 60px",
              transition: "transform 0.7s cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          >
            <polygon points="58,60 62,60 60.6,23 59.4,23" fill="#ffffff" />
          </g>
          <circle cx="60" cy="60" r="5" fill="#ffffff" />
          <circle cx="60" cy="60" r="2.2" fill="#b80000" />
        </svg>
        <span className="-mt-0.5 text-lg font-extrabold leading-none tabular-nums text-white">{score}</span>
      </div>
      <div className="relative min-w-0 flex-1">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-white/75">Fear & Greed</p>
        <p className="mt-0.5 text-sm font-bold text-white">{labels[data.rating] ?? data.rating}</p>
        <p className="mt-1 text-xs tabular-nums text-white/80">
          昨日 {data.prev}
          <span className="ml-1.5 font-semibold text-white">
            {score > data.prev ? "↑" : score < data.prev ? "↓" : "→"}
          </span>
        </p>
      </div>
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

function IndicesCard() {
  const [data, setData] = useState<{ name: string; price: number; change: number; session: string }[] | null>(null);
  const [pair, setPair] = useState(0);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const results = await indicesQuote();
        if (alive && results.length > 0) setData(results);
      } catch {
        // keep last good data
      }
    };
    load();
    const id = setInterval(load, 2000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    if (!data || data.length < 4) return;
    const id = setInterval(() => setPair((p) => (p + 1) % 2), 5000);
    return () => clearInterval(id);
  }, [data]);

  if (!data || data.length === 0) {
    return <div className="h-[116px] animate-pulse rounded-3xl bg-gradient-to-br from-[#f0fdf4] to-[#dcfce7]" />;
  }

  const shown = data.slice(pair * 2, pair * 2 + 2);

  const anyDown = shown.some((item) => item.change < 0);
  const bg = anyDown
    ? "border-[#ef4444]/20 bg-gradient-to-br from-[#fef2f2] via-white to-[#fee2e2]"
    : "border-[#22c55e]/20 bg-gradient-to-br from-[#f0fdf4] via-white to-[#dcfce7]";
  const accent = anyDown ? "text-[#991b1b]" : "text-[#166534]";
  const badgeBg = anyDown ? "bg-[#ef4444]/15 text-[#991b1b]" : "bg-[#22c55e]/15 text-[#166534]";
  const iconColor = anyDown ? "text-[#ef4444]/15" : "text-[#22c55e]/15";

  return (
    <div className={`relative flex h-[116px] flex-col justify-between overflow-hidden rounded-3xl border px-4 py-3 card-shadow board-lift ${bg}`}>
      <svg className={`absolute right-2 top-2 size-12 ${iconColor}`} viewBox="0 0 24 24" fill="currentColor">
        <path d="M3 13h2v8H3zm4-6h2v14H7zm4-4h2v18h-2zm4 8h2v10h-2zm4-6h2v16h-2z" />
      </svg>
      <div className="relative flex items-center justify-between">
        <span className={`text-sm font-bold tracking-wide ${accent}`}>指数</span>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${badgeBg}`}>YAHOO</span>
      </div>
      <div className="relative flex flex-col gap-1">
        {shown.map((item) => {
          const up = item.change > 0;
          const tone = up ? "text-[#008f4c]" : "text-bad";
          const changeBg = up ? "bg-[#e7f6ee] text-[#008f4c]" : "bg-[#fdecec] text-bad";
          return (
            <div key={item.name} className="flex items-center justify-between">
              <span className={`flex items-center gap-1 text-xs font-medium ${accent}`}>
                {item.name}
                <span className="rounded bg-black/5 px-1 py-0.5 text-[9px] opacity-70">{item.session}</span>
              </span>
              <div className="flex items-center gap-2">
                <span className={`text-lg font-bold tabular-nums ${tone}`}>{item.price.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${changeBg}`}>
                  {up ? "+" : ""}{item.change.toFixed(2)}%
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function AssetWatermark({ kind }: { kind: keyof typeof liveStyle }) {
  if (kind === "wti") {
    return (
      <svg
        viewBox="0 0 64 64"
        aria-hidden="true"
        className="pointer-events-none absolute -right-2 -bottom-2 size-20 text-[#926115]/[0.11]"
      >
        <path
          fill="currentColor"
          d="M32 6C32 6 16 24.4 16 37a16 16 0 0 0 32 0C48 24.4 32 6 32 6zm-5.5 35.5a6.5 6.5 0 0 1-3.8-5.9c0-2.1.8-4.5 2-6.8-.1 3.7 1.3 7.5 4.2 10.2.8.7.2 2.9-2.4 2.5z"
        />
      </svg>
    );
  }
  if (kind === "btc") {
    return (
      <svg
        viewBox="0 0 64 64"
        aria-hidden="true"
        className="pointer-events-none absolute -right-2 -bottom-2 size-20 text-[#d48806]/[0.11]"
      >
        <circle cx="32" cy="32" r="24" fill="none" stroke="currentColor" strokeWidth="3.5" />
        <path
          fill="currentColor"
          d="M35.5 28.8c1.9-.9 3-2.5 2.7-4.8-.4-2.8-2.6-4-6.2-4.2V16h-2.6v3.7h-2.1V16h-2.6v3.7h-4.7v2.7h2.1c1 0 1.3.5 1.3 1.2v16.7c0 .7-.3 1.2-1.2 1.2h-2.2V44h4.7v4h2.6v-4h2.1v4h2.6v-4c4.7-.3 7.6-2.2 8-5.8.3-2.9-1-4.8-3.7-5.4zm-6.1-6.3c2.2 0 4 .5 4 2.6s-1.8 2.6-4 2.6h-2.1v-5.2h2.1zm.5 18.8h-2.6v-6h2.6c2.6 0 4.6.6 4.6 3s-2 3-4.6 3z"
        />
      </svg>
    );
  }
  if (kind === "vix") {
    return (
      <svg
        viewBox="0 0 64 64"
        aria-hidden="true"
        className="pointer-events-none absolute -right-1 -bottom-2 size-20 text-[#4f46e5]/[0.11]"
      >
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth="3.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M6 36h10l6-16 8 28 8-34 7 22h13"
        />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      className="pointer-events-none absolute -right-2 -bottom-2 size-20 text-[#1d4ed8]/[0.1]"
    >
      <circle cx="32" cy="32" r="22" fill="none" stroke="currentColor" strokeWidth="3" />
      <ellipse cx="32" cy="32" rx="10" ry="22" fill="none" stroke="currentColor" strokeWidth="2.4" />
      <path d="M10 32h44M14 21h36M14 43h36" fill="none" stroke="currentColor" strokeWidth="2.2" />
    </svg>
  );
}

const liveStyle = {
  btc: {
    title: "BTC/USDT",
    source: "BINANCE",
    accent: "text-[#b7791f]",
    badge: "bg-[#f0b90b]/15 text-[#9c6709]",
    bg: "border-[#f0b90b]/20 bg-gradient-to-br from-[#fffcf2] via-white to-[#fff5d6]",
    prefix: "$",
    every: 500,
  },
  vix: {
    title: "VIX",
    source: "CBOE",
    accent: "text-[#4338ca]",
    badge: "bg-[#4f46e5]/10 text-[#4338ca]",
    bg: "border-[#4f46e5]/15 bg-gradient-to-br from-[#f6f7ff] via-white to-[#eceeff]",
    prefix: "",
    every: 10000,
  },
  wti: {
    title: "WTI 原油",
    source: "BINANCE",
    accent: "text-[#8a5a14]",
    badge: "bg-[#b47b2b]/15 text-[#7c4d0e]",
    bg: "border-[#b47b2b]/20 bg-gradient-to-br from-[#fdf9f2] via-white to-[#f7ecd8]",
    prefix: "$",
    every: 500,
  },
  dxy: {
    title: "DXY",
    source: "ICE",
    accent: "text-[#1e40af]",
    badge: "bg-[#2563eb]/10 text-[#1e40af]",
    bg: "border-[#2563eb]/15 bg-gradient-to-br from-[#f3f8ff] via-white to-[#e6f0ff]",
    prefix: "",
    every: 10000,
  },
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
  const tone = up ? "text-[#008f4c]" : down ? "text-bad" : "text-ink";
  const changeBg = up ? "bg-[#e7f6ee] text-[#008f4c]" : down ? "bg-[#fdecec] text-bad" : "bg-black/[0.05] text-muted";

  return (
    <div className={`relative flex h-[116px] flex-col justify-between overflow-hidden rounded-3xl border px-4 py-3.5 card-shadow board-lift ${style.bg}`}>
      <AssetWatermark kind={kind} />
      <div className="relative flex items-center justify-between gap-2">
        <span className={`text-sm font-bold tracking-wide ${style.accent}`}>{style.title}</span>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide ${style.badge}`}>{style.source}</span>
      </div>
      <p className={`relative text-2xl font-bold tabular-nums leading-none tracking-tight ${tone}`}>
        {quote ? `${style.prefix}${money(quote.price)}` : "—"}
      </p>
      <div className="relative flex items-center">
        {quote ? (
          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${changeBg}`}>
            {quote.change > 0 ? "+" : ""}{money(quote.change)}  {quote.percent > 0 ? "+" : ""}{quote.percent.toFixed(2)}%
          </span>
        ) : (
          <span className="text-xs text-faint">连接中…</span>
        )}
      </div>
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
  try {
    const staged = sessionStorage.getItem("mt-open-ticker");
    if (staged) {
      sessionStorage.removeItem("mt-open-ticker");
      return staged.trim();
    }
  } catch {
    /* ignore */
  }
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
    const q = initialQuery();
    if (q) {
      getLevel({ data: { ticker: q } })
        .then((level) => {
          if (!alive || !level) return;
          setRows([level]);
        })
        .catch(() => undefined);
    }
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
    const url = `/?q=${encodeURIComponent(shown.ticker)}`;
    if (window.location.search !== `?q=${encodeURIComponent(shown.ticker)}`) {
      if (!sessionStorage.getItem("mt-home-scroll")) {
        sessionStorage.setItem("mt-home-scroll", String(window.scrollY));
      }
      window.history.pushState({ q: shown.ticker }, "", url);
    }
    return () => {
      window.dispatchEvent(new CustomEvent("app-stock", { detail: "" }));
    };
  }, [shown?.ticker]);

  useEffect(() => {
    const onPop = () => {
      const q = new URLSearchParams(window.location.search).get("q") ?? "";
      setQuery(q);
      setSubmitted(q);
      if (!q) {
        const saved = sessionStorage.getItem("mt-home-scroll");
        if (saved) {
          const y = Number(saved);
          if (Number.isFinite(y) && y > 0) {
            requestAnimationFrame(() => window.scrollTo({ top: y, behavior: "instant" }));
          }
          sessionStorage.removeItem("mt-home-scroll");
        }
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (shown) return;
    const saved = sessionStorage.getItem("mt-home-scroll");
    if (!saved) return;
    const y = Number(saved);
    if (!Number.isFinite(y) || y <= 0) return;
    sessionStorage.removeItem("mt-home-scroll");
    requestAnimationFrame(() => window.scrollTo({ top: y, behavior: "instant" }));
  }, [shown]);

  function openStock(ticker: string) {
    sessionStorage.setItem("mt-home-scroll", String(window.scrollY));
    setQuery(ticker);
    setSubmitted(ticker);
  }

  function search(event: FormEvent) {
    event.preventDefault();
    sessionStorage.setItem("mt-home-scroll", String(window.scrollY));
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
            <div className="mx-auto mt-8 grid max-w-7xl grid-cols-2 gap-3 lg:grid-cols-6 lg:gap-4">
              <FearGreed />
              <BtcCard />
              <VixCard />
              <WtiCard />
              <DxyCard />
              <IndicesCard />
            </div>
          )}
        </div>

        {needle && !shown ? <p className="pt-16 text-center text-sm text-muted">{rows ? "无观察结果，敬请期待" : "正在打开"}</p> : null}
        {needle && shown ? (
          <StockView
            level={shown}
            onBack={() => {
              if (window.history.length > 1) {
                markBackNavigation();
                window.history.back();
              } else {
                setQuery("");
                setSubmitted("");
                if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
              }
            }}
          />
        ) : null}

        {needle || !rows ? null : focus === "变动" ? (
          <Changes
            moves={moves}
            open
            onToggle={() => setFocus(null)}
            onOpen={(ticker) => openStock(ticker)}
          />
        ) : focus && focus !== "持仓" ? (
          <Board
            title={boards.find((board) => board.key === focus)?.title ?? ""}
            tone={boards.find((board) => board.key === focus)?.tone ?? ""}
            rows={grouped[focus]}
            entered={entered}
            sparks={sparks}
            open
            onToggle={() => setFocus(null)}
            onOpen={(level) => openStock(level.ticker)}
          />
        ) : (
          <>
            <section className="mt-8 grid items-stretch gap-4 md:grid-cols-2 xl:grid-cols-4">
              {boards.map((board) => (
                <Board
                  key={board.key}
                  title={board.title}
                  tone={board.tone}
                  rows={grouped[board.key]}
                  entered={entered}
                  sparks={sparks}
                  open={false}
                  onToggle={() => {
                    setFocus(board.key);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  onOpen={(level) => openStock(level.ticker)}
                />
              ))}
              <Changes
                moves={moves}
                open={false}
                onToggle={() => {
                  setFocus("变动");
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                onOpen={(ticker) => openStock(ticker)}
              />
            </section>
            <HoldingsAndShortSection
              rows={holdings}
              exits={exits}
              sparks={sparks}
              open={focus === "持仓"}
              onToggle={() => setFocus(focus === "持仓" ? null : "持仓")}
              onOpen={(level) => openStock(level.ticker)}
              onOpenTicker={(ticker) => openStock(ticker)}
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

function MiniSpark({ points, up, compact = false }: { points?: number[]; up: boolean | null; compact?: boolean }) {
  const gradId = useId();
  const hClass = compact ? "h-7" : "h-9";
  if (!points || points.length < 2) return <span className={`block ${hClass}`} />;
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
  const color = up === null ? "#b0b5bb" : up ? "#1d7a45" : "#d64545";
  const areaPath = `${line} L140 34 L0 34 Z`;
  const areaColor = up === null ? "rgba(176,181,187,0.08)" : up ? "rgba(29,122,69,0.12)" : "rgba(214,69,69,0.12)";
  return (
    <svg viewBox="0 0 140 36" className={`${hClass} w-full`} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={areaColor} />
          <stop offset="100%" stopColor="transparent" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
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

function formatEtDay(raw: string): string {
  const text = raw.trim();
  if (!text) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return text === "2000-01-01" ? "" : text;
  }
  const day = etDateLabel(text);
  return day === "2000-01-01" ? "" : day;
}

function normalizeBriefZones(list: Zone[]): Zone[] {
  return list
    .map((z) => {
      const a = Number(z.low);
      const b = Number(z.high);
      if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
      return a > b ? { ...z, low: z.high, high: z.low } : z;
    })
    .filter((z): z is Zone => z !== null);
}

function PositionBar({ brief, close }: { brief: string; close: string }) {
  const parsed = parseBrief(brief);
  const support = normalizeBriefZones(parsed.support);
  const resistance = normalizeBriefZones(parsed.resistance);
  if (support.length === 0 && resistance.length === 0) return null;

  const price = Number(close);
  const hasPrice = close.trim() !== "" && Number.isFinite(price);
  const chain = layoutChain(support, resistance, hasPrice ? String(price) : "");

  // Case 1: Close is inside a zone -> show exact position within that active zone (dynamic role from layoutChain)
  if (chain.current) {
    const z = chain.current;
    const low = Number(z.low);
    const high = Number(z.high);
    const kind = isRightBreak(z.note) ? ("右侧" as const) : z.role;
    const span = high - low || 1;
    const rawPct = hasPrice ? ((price - low) / span) * 100 : 50;
    const arrowPct = Math.max(2, Math.min(98, rawPct));

    const barBg =
      kind === "支撑"
        ? "bg-[#1d7a45]/25"
        : kind === "右侧"
          ? "bg-[#d97706]/25"
          : "bg-[#c41e16]/25";
    const dotBg =
      kind === "支撑"
        ? "bg-[#1d7a45]"
        : kind === "右侧"
          ? "bg-[#d97706]"
          : "bg-[#c41e16]";
    const fillBg =
      kind === "支撑"
        ? "bg-[#1d7a45]"
        : kind === "右侧"
          ? "bg-[#d97706]"
          : "bg-[#c41e16]";

    return (
      <span className="mt-2.5 block">
        <span className="relative block pt-2.5">
          {hasPrice ? (
            <span
              className="absolute top-0 -translate-x-1/2 text-[9px] leading-none text-ink"
              style={{ left: `${arrowPct}%` }}
              aria-hidden="true"
            >
              ▼
            </span>
          ) : null}
          <span className={`relative block h-1.5 w-full overflow-hidden rounded-full ${barBg}`}>
            {hasPrice ? (
              <span
                className={`absolute top-0 bottom-0 left-0 rounded-full ${fillBg}`}
                style={{ width: `${Math.max(0, Math.min(100, rawPct))}%` }}
              />
            ) : null}
          </span>
        </span>
        <span className="mt-1 flex items-center justify-between text-[10px] leading-none text-faint">
          <span className="inline-flex items-center gap-1">
            <span className={`size-1.5 rounded-full ${dotBg}`} />
            {kind} {z.low}–{z.high}
          </span>
          <span className="tabular-nums">{Math.round(Math.max(0, Math.min(100, rawPct)))}%</span>
        </span>
      </span>
    );
  }

  // Case 2: Close is in the corridor between nearest support (below) and nearest resistance (above)
  const nearestSup = chain.below[0] ?? null;
  const nearestRes = chain.above[chain.above.length - 1] ?? null;

  if (hasPrice && nearestSup && nearestRes) {
    const supEdge = Number(nearestSup.high);
    const resEdge = Number(nearestRes.low);
    const span = resEdge - supEdge > 0 ? resEdge - supEdge : 1;
    const rawPct = ((price - supEdge) / span) * 100;
    const clampedPct = Math.max(0, Math.min(100, rawPct));
    const arrowPct = Math.max(4, Math.min(96, clampedPct));

    return (
      <span className="mt-2.5 block">
        <span className="relative block pt-2.5">
          <span
            className="absolute top-0 -translate-x-1/2 text-[9px] leading-none text-ink"
            style={{ left: `${arrowPct}%` }}
            aria-hidden="true"
          >
            ▼
          </span>
          <span className="relative block h-1.5 w-full overflow-hidden rounded-full bg-gradient-to-r from-[#1d7a45]/35 via-[#e5e7eb] to-[#c41e16]/35">
            <span
              className="absolute top-0 bottom-0 left-0 rounded-full bg-gradient-to-r from-[#1d7a45] to-[#1d7a45]/55"
              style={{ width: `${clampedPct}%` }}
            />
          </span>
        </span>
        <span className="mt-1 flex items-center justify-between gap-2 text-[10px] leading-none tabular-nums text-faint">
          <span className="inline-flex min-w-0 items-center gap-1 truncate">
            <span className="size-1.5 shrink-0 rounded-full bg-[#1d7a45]" />
            支撑 {nearestSup.low}–{nearestSup.high}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1">
            压力 {nearestRes.low}–{nearestRes.high}
            <span className="size-1.5 shrink-0 rounded-full bg-[#c41e16]" />
          </span>
        </span>
      </span>
    );
  }

  // Case 3: Above all zones (only support below) or below all zones (only resistance above)
  const fallback = nearestSup ?? nearestRes;
  if (!fallback) return null;
  const low = Number(fallback.low);
  const high = Number(fallback.high);
  const kind = isRightBreak(fallback.note) ? ("右侧" as const) : fallback.role;
  const aboveAll = hasPrice && price > high;
  const rawPct = aboveAll ? 100 : 0;
  const arrowPct = aboveAll ? 98 : 2;
  const barBg = kind === "支撑" ? "bg-[#1d7a45]/25" : kind === "右侧" ? "bg-[#d97706]/25" : "bg-[#c41e16]/25";
  const dotBg = kind === "支撑" ? "bg-[#1d7a45]" : kind === "右侧" ? "bg-[#d97706]" : "bg-[#c41e16]";
  const fillBg = kind === "支撑" ? "bg-[#1d7a45]" : kind === "右侧" ? "bg-[#d97706]" : "bg-[#c41e16]";

  return (
    <span className="mt-2.5 block">
      <span className="relative block pt-2.5">
        {hasPrice ? (
          <span
            className="absolute top-0 -translate-x-1/2 text-[9px] leading-none text-ink"
            style={{ left: `${arrowPct}%` }}
            aria-hidden="true"
          >
            ▼
          </span>
        ) : null}
        <span className={`relative block h-1.5 w-full overflow-hidden rounded-full ${barBg}`}>
          {hasPrice ? (
            <span
              className={`absolute top-0 bottom-0 left-0 rounded-full ${fillBg}`}
              style={{ width: `${rawPct}%` }}
            />
          ) : null}
        </span>
      </span>
      <span className="mt-1 flex items-center justify-between text-[10px] leading-none text-faint">
        <span className="inline-flex items-center gap-1">
          <span className={`size-1.5 rounded-full ${dotBg}`} />
          {kind} {fallback.low}–{fallback.high}
        </span>
        {hasPrice ? <span>{aboveAll ? "高于区间" : "低于区间"}</span> : null}
      </span>
    </span>
  );
}

function zoneLine(level: Level) {
  return currentZoneLabel(level.brief, level.lastClose) || "";
}

function Board({
  title,
  tone,
  rows,
  entered,
  sparks,
  open,
  onToggle,
  onOpen,
}: {
  title: string;
  tone: string;
  rows: Level[];
  entered: Record<string, string>;
  sparks: Record<string, number[]>;
  open: boolean;
  onToggle: () => void;
  onOpen: (level: Level) => void;
}) {
  const [filter, setFilter] = useState("");
  const shown = open
    ? rows.filter((level) => level.ticker.toLowerCase().includes(filter.trim().toLowerCase()))
    : rows.slice(0, 5);
  const boardInfo = boards.find((board) => board.title === title);
  const isBreakoutBoard = boardInfo?.key === "右侧突破";
  const topBar = boardInfo?.topBar ?? "bg-[#1d7a45]";
  const barColor = boardInfo?.bar ?? "bg-[#1d7a45]";
  return (
    <section className={open ? "mt-8" : "relative flex h-full flex-col overflow-hidden rounded-3xl border border-black/[0.05] bg-white p-5 card-shadow-lg board-lift"}>
      {!open ? <span className={`absolute top-0 right-6 left-6 h-[3px] rounded-b-full ${topBar}`} /> : null}
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className={`font-latin text-xl font-semibold tracking-wide ${tone}`}>
              {title}
            </h2>
            <span className="rounded-full bg-[#f4f5f7] px-2 py-0.5 text-xs font-bold text-muted">{rows.length}</span>
          </div>
          {!open && boardInfo?.subtitle ? (
            <p className="mt-0.5 text-[11px] text-faint">{boardInfo.subtitle}</p>
          ) : null}
        </div>
        {open ? (
          <button type="button" onClick={onToggle} className="rounded-full bg-black/[0.04] px-3 py-1 text-sm font-medium text-[#3d6f8f] transition-colors hover:bg-black/[0.08]">
            返回
          </button>
        ) : null}
      </div>
      {open ? (
        <input
          value={filter}
          placeholder="Search this list"
          onChange={(event) => setFilter(event.target.value)}
          className="mt-5 h-11 w-full max-w-sm rounded-full border border-black/8 bg-white/80 px-4 text-sm outline-none backdrop-blur-sm placeholder:text-faint"
        />
      ) : null}
      <div className={open ? "mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" : "mt-4 flex-1 space-y-2"}>
        {shown.map((level) => {
          const move = moveOf(level);
          const tonePrice = move.up === null ? "text-ink" : move.up ? "text-[#00a650]" : "text-bad";
          const zone = zoneLine(level);
          const right = rightBreakZone(level.brief);
          const breakoutDay =
            formatEtDay(level.rightBreakoutOn) ||
            formatEtDay(entered[level.ticker.toUpperCase()] ?? "") ||
            etDateLabel(level.closeAt);
          const when = etDateLabel(level.closeAt);
          const close = Number(level.lastClose);
          const openPrice = Number(level.lastOpen);
          const priceBar = !Number.isFinite(close) || !Number.isFinite(openPrice) || close === openPrice
            ? "bg-gray-400"
            : close > openPrice
              ? "bg-[#00a650]"
              : "bg-bad";
          return (
            <button
              key={level.id}
              type="button"
              onClick={() => onOpen(level)}
              className={`relative w-full overflow-hidden rounded-2xl border border-black/[0.04] py-2.5 pr-3.5 pl-4 text-left transition-all hover:bg-white hover:shadow-md ${open ? "bg-white" : "bg-[#f8f9fa]"}`}
            >
              <span className={`absolute top-2.5 bottom-2.5 left-1.5 w-[3px] rounded-full ${priceBar}`} />
              <span className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2">
                  <TickerLogo ticker={level.ticker} />
                  <span className="truncate text-lg font-bold tracking-tight text-ink">{level.ticker}</span>
                </span>
                <span className={`shrink-0 text-sm font-bold tabular-nums ${tonePrice}`}>
                  {move.arrow} {level.lastClose || "—"}
                </span>
              </span>
              {isBreakoutBoard ? (
                <span className="mt-1.5 flex items-baseline justify-between gap-2 whitespace-nowrap">
                  <span className="min-w-0 truncate text-xs font-semibold text-[#006747]">
                    {right ? `右侧 ${right.low}–${right.high}` : zone || "—"}
                  </span>
                  <span className="shrink-0 text-[11px] tabular-nums text-faint">
                    {breakoutDay ? `ET ${breakoutDay} 突破` : ""}
                  </span>
                </span>
              ) : (
                <span className="mt-1.5 flex items-baseline justify-between gap-2 whitespace-nowrap">
                  <span className="min-w-0 truncate text-xs font-semibold text-[#4b5563]">
                    {zone || (right ? `右侧 ${right.low}–${right.high}` : "—")}
                  </span>
                  <span className="shrink-0 text-[11px] tabular-nums text-faint">{when ? `ET ${when}` : ""}</span>
                </span>
              )}
              <PositionBar brief={level.brief} close={level.lastClose} />
            </button>
          );
        })}
        {rows.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-black/[0.08] bg-[#fafafa] py-7 text-center">
            <p className="text-xs font-medium text-faint">暂无触发信号</p>
          </div>
        ) : null}
      </div>
      {!open && rows.length > 5 ? (
        <div className="mt-auto pt-4 text-right">
          <button type="button" onClick={onToggle} className="rounded-full bg-black/[0.04] px-3 py-1 text-sm font-medium text-[#3d6f8f] transition-colors hover:bg-black/[0.08]">
            查看全部 →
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
  const preview = sorted.slice(0, 7);
  const groups: { day: string; items: WatchMove[] }[] = [];
  for (const move of sorted) {
    const day = etDateLabel(move.movedAt) || "—";
    const last = groups.at(-1);
    if (last?.day === day) last.items.push(move);
    else groups.push({ day, items: [move] });
  }
  return (
    <section className={open ? "mt-8" : "relative flex h-full flex-col overflow-hidden rounded-3xl border border-black/[0.05] bg-white p-5 card-shadow-lg board-lift"}>
      {!open ? <span className="absolute top-0 right-6 left-6 h-[3px] rounded-b-full bg-[#1e3a8a]" /> : null}
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="font-latin text-xl font-semibold tracking-wide text-[#1e3a8a]">Changes</h2>
            <span className="rounded-full bg-[#f4f5f7] px-2 py-0.5 text-xs font-bold text-muted">{sorted.length}</span>
          </div>
          {!open ? <p className="mt-0.5 text-[11px] text-faint">近期点位与状态变动</p> : null}
        </div>
        {open ? (
          <button type="button" onClick={onToggle} className="rounded-full bg-black/[0.04] px-3 py-1 text-sm font-medium text-[#3d6f8f] transition-colors hover:bg-black/[0.08]">
            返回
          </button>
        ) : null}
      </div>
      {open ? (
        <div className="mt-6 space-y-8">
          {groups.map((group) => (
            <div key={group.day}>
              <p className="text-sm font-semibold tracking-wide text-[#1e3a8a]">ET {group.day}</p>
              <div className="mt-3 grid grid-cols-3 gap-2 sm:gap-3 md:grid-cols-4 xl:grid-cols-6">
                {group.items.map((move) => (
                  <ChangeCard key={move.id} move={move} onOpen={onOpen} />
                ))}
              </div>
            </div>
          ))}
          {groups.length === 0 ? <p className="py-8 text-center text-sm text-muted">暂无</p> : null}
        </div>
      ) : (
        <div className="relative mt-4 flex flex-1 flex-col">
          <div className="relative">
            <span className="absolute top-2 bottom-2 left-[7px] w-px bg-[#d6dee6]" />
            <span className="absolute top-0 left-[3px] text-[10px] leading-none text-[#1e3a8a]">▲</span>
            <div className="space-y-1">
              {preview.map((move) => (
                <button
                  key={move.id}
                  type="button"
                  onClick={() => onOpen(move.ticker)}
                  className="relative w-full rounded-xl py-2 pr-2 pl-6 text-left transition-all hover:bg-[#f6f8fb]"
                >
                  <span className="absolute top-4 left-[4px] size-[7px] rounded-full bg-[#1e3a8a] ring-2 ring-white" />
                  <span className="flex items-center gap-2">
                    <TickerLogo ticker={move.ticker} />
                    <span className="font-bold text-ink">{move.ticker}</span>
                  </span>
                  <span className="mt-1 block text-xs leading-5 text-muted">
                    {move.action === "加入" ? "增加到" : "从"}
                    <span className="mx-0.5 font-bold text-[#1e3a8a]">{move.board}</span>
                    {move.action === "加入" ? "" : "移除"}
                  </span>
                  <span className="mt-0.5 block whitespace-nowrap text-[11px] text-faint">
                    {etDateLabel(move.movedAt) ? `ET ${etDateLabel(move.movedAt)}` : ""}
                  </span>
                </button>
              ))}
            </div>
            {preview.length === 0 ? <p className="py-8 text-center text-sm text-muted">暂无</p> : null}
          </div>
          {sorted.length > preview.length ? (
            <div className="mt-auto pt-4 text-right">
              <button type="button" onClick={onToggle} className="rounded-full bg-black/[0.04] px-3 py-1 text-sm font-medium text-[#3d6f8f] transition-colors hover:bg-black/[0.08]">
                查看全部 →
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
      className="group flex flex-col gap-1.5 rounded-2xl border border-black/5 bg-white px-2.5 py-2.5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#b7e0c2] hover:shadow-md sm:gap-2 sm:px-3 sm:py-3"
    >
      <span className="flex items-center gap-1.5 sm:gap-2">
        <TickerLogo ticker={move.ticker} />
        <span className="truncate text-sm font-bold text-ink sm:text-base">{move.ticker}</span>
      </span>
      <span className="truncate text-[11px] leading-4 text-muted sm:text-xs sm:leading-5">
        {added ? "增加到" : "从"}
        <span className="mx-0.5 font-bold text-[#1e3a8a]">{move.board}</span>
        {added ? "" : "移除"}
      </span>
    </button>
  );
}

function HoldingsAndShortSection({
  rows,
  exits,
  sparks,
  open,
  onToggle,
  onOpen,
  onOpenTicker,
}: {
  rows: Level[];
  exits: BreakoutExit[];
  sparks: Record<string, number[]>;
  open: boolean;
  onToggle: () => void;
  onOpen: (level: Level) => void;
  onOpenTicker: (ticker: string) => void;
}) {
  const holdingsWrapRef = useRef<HTMLDivElement | null>(null);
  const [holdingsHeight, setHoldingsHeight] = useState<number | null>(null);

  useEffect(() => {
    const el = holdingsWrapRef.current;
    if (!el) return;
    const sync = () => {
      const h = Math.round(el.getBoundingClientRect().height);
      if (h > 0) setHoldingsHeight((prev) => (prev === h ? prev : h));
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
      <div ref={holdingsWrapRef} className="min-w-0">
        <Holdings
          rows={rows}
          exits={exits}
          sparks={sparks}
          open={open}
          onToggle={onToggle}
          onOpen={onOpen}
        />
      </div>
      <ShortInterestLeaderboard targetHeight={holdingsHeight} onOpen={onOpenTicker} />
    </div>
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
  const pnlBadge =
    pnl > 0
      ? "bg-[#e7f6ee] text-[#00a650]"
      : pnl < 0
        ? "bg-[#fdecec] text-bad"
        : "bg-black/[0.05] text-muted";
  const shown = open ? rows : rows.slice(0, 8);
  const [panel, setPanel] = useState<"持仓" | "止盈" | "止损">("持仓");
  const wins = exits.filter((exit) => exit.kind === "止盈");
  const losses = exits.filter((exit) => exit.kind === "止损");

  return (
    <section className="overflow-hidden rounded-3xl border border-black/[0.04] bg-white p-5 card-shadow-lg md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="h-7 w-1 shrink-0 rounded-full bg-[#006747]" />
          <h2 className="font-latin text-xl font-semibold tracking-wide text-[#006747]">
            {panel === "持仓" ? "Holdings" : panel === "止盈" ? "历史止盈" : "历史止损"}
          </h2>
          {rows.length || exits.length ? (
            <span className={`rounded-full px-3 py-0.5 text-sm font-bold tabular-nums ${pnlBadge}`}>
              {pnl > 0 ? "+" : ""}
              {pnl.toFixed(2)}%
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-1.5 rounded-full bg-[#f4f5f7] p-1">
          <button
            type="button"
            onClick={() => setPanel("持仓")}
            className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-all ${panel === "持仓" ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"}`}
          >
            持仓 ({rows.length})
          </button>
          <button
            type="button"
            onClick={() => setPanel("止盈")}
            className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-all ${panel === "止盈" ? "bg-[#e7f6ee] text-[#006747] shadow-sm" : "text-muted hover:text-[#006747]"}`}
          >
            止盈 ({wins.length})
          </button>
          <button
            type="button"
            onClick={() => setPanel("止损")}
            className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-all ${panel === "止损" ? "bg-[#fdecec] text-bad shadow-sm" : "text-muted hover:text-bad"}`}
          >
            止损 ({losses.length})
          </button>
        </div>
      </div>

      {panel === "持仓" ? (
        <>
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {shown.map((level) => {
              const entry = Number(level.rightCost);
              const close = Number(level.lastClose);
              const ret = entry > 0 && Number.isFinite(close) ? ((close - entry) / entry) * 100 : 0;
              const retTone = ret > 0 ? "bg-[#00a650]/10 text-[#00a650]" : ret < 0 ? "bg-[#c41e16]/10 text-bad" : "bg-black/[0.05] text-muted";
              const wash = ret > 0 ? "border-[#b7e0c2]/65 bg-gradient-to-br from-[#eefaf3] to-[#f7fcf9]" : ret < 0 ? "border-[#f5c2c2]/65 bg-gradient-to-br from-[#fef1f1] to-[#fff8f8]" : "border-black/[0.06] bg-[#f8f9fa]";
              const leftBar = ret > 0 ? "bg-[#1d7a45]" : ret < 0 ? "bg-[#c41e16]" : "bg-[#8b9096]";
              const move = moveOf(level);
              const enteredDay = formatEtDay(level.rightEnteredOn);
              return (
                <button
                  key={level.id}
                  type="button"
                  onClick={() => onOpen(level)}
                  className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border py-2.5 pr-3 pl-3.5 text-left transition-all hover:-translate-y-0.5 hover:shadow-md ${wash}`}
                >
                  <span className={`absolute top-2.5 bottom-2.5 left-1 w-[3px] rounded-full ${leftBar}`} />
                  <span className="flex items-center justify-between gap-1.5">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <TickerLogo ticker={level.ticker} size="compact" />
                      <span className="truncate text-[15px] font-extrabold tracking-tight text-ink">
                        {level.ticker}
                      </span>
                    </span>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${retTone}`}>
                      {entry ? `${ret > 0 ? "+" : ""}${ret.toFixed(2)}%` : "—"}
                    </span>
                  </span>
                  <div className="my-1.5">
                    <MiniSpark points={sparks[level.ticker.toUpperCase()]} up={move.up} compact />
                  </div>
                  <span className="flex items-end justify-between gap-1.5 border-t border-black/[0.05] pt-2 text-[11px] leading-tight text-muted">
                    <span className="min-w-0">
                      <span className="block truncate whitespace-nowrap">
                        成本 <strong className="font-semibold text-ink tabular-nums">${level.rightCost || "—"}</strong>
                      </span>
                      {enteredDay ? (
                        <span className="mt-0.5 block truncate whitespace-nowrap text-[10px] tabular-nums text-faint">
                          建仓 {enteredDay}
                        </span>
                      ) : null}
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-[10px] text-faint">现价</span>
                      <span className={`text-sm font-extrabold tabular-nums ${move.up === false ? "text-bad" : move.up ? "text-[#00a650]" : "text-ink"}`}>
                        ${Number.isFinite(close) ? money(close) : "—"}
                      </span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          {rows.length === 0 ? <p className="py-10 text-center text-sm text-muted">暂无持仓</p> : null}
          {rows.length > 8 ? (
            <div className="mt-4 text-right">
              <button type="button" onClick={onToggle} className="rounded-full bg-black/[0.04] px-3.5 py-1 text-sm font-medium text-[#3d6f8f] transition-colors hover:bg-black/[0.08]">
                {open ? "收起" : `查看全部 (${rows.length}) →`}
              </button>
            </div>
          ) : null}
        </>
      ) : (
        <ExitList rows={panel === "止盈" ? wins : losses} onOpen={onOpen} />
      )}
    </section>
  );
}

function ExitList({ rows, onOpen }: { rows: BreakoutExit[]; onOpen: (level: Level) => void }) {
  if (rows.length === 0) return <p className="py-10 text-center text-sm text-muted">暂无记录</p>;
  return (
    <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
            className={`relative overflow-hidden rounded-2xl border py-2.5 pr-3 pl-3.5 text-left transition-all hover:-translate-y-0.5 hover:shadow-md ${
              win
                ? "border-[#b7e0c2]/65 bg-gradient-to-br from-[#eefaf3] to-[#f7fcf9]"
                : "border-black/[0.06] bg-gradient-to-br from-[#f5f5f7] to-[#fafafa]"
            }`}
          >
            <span className={`absolute top-2.5 bottom-2.5 left-1 w-[3px] rounded-full ${win ? "bg-[#1d7a45]" : "bg-[#8b9096]"}`} />
            <span className="flex items-center justify-between gap-1.5">
              <span className="flex min-w-0 items-center gap-1.5">
                <TickerLogo ticker={exit.ticker} size="compact" />
                <span className="truncate text-[15px] font-extrabold tracking-tight text-ink">{exit.ticker}</span>
              </span>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${win ? "bg-[#00a650]/10 text-[#00a650]" : "bg-[#c41e16]/10 text-bad"}`}>
                {ret > 0 ? "+" : ""}
                {ret.toFixed(2)}%
              </span>
            </span>
            <span className="mt-2.5 flex items-center justify-between gap-1 border-t border-black/[0.05] pt-2 text-[11px] text-muted tabular-nums">
              <span>
                成本 <strong className="font-semibold text-ink">${exit.cost || "—"}</strong>
              </span>
              <span>
                离场 <strong className="font-semibold text-ink">${exit.exitPrice || "—"}</strong>
              </span>
            </span>
            <span className="mt-1 block text-[10px] tabular-nums text-faint">ET {etDateLabel(exit.exitedOn) || exit.exitedOn}</span>
            <span className={`pointer-events-none absolute right-2.5 bottom-1.5 text-lg font-black tracking-widest select-none ${win ? "text-[#00a650]/18" : "text-[#8b9096]/22"}`}>
              {win ? "WIN" : "LOSS"}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function StockView({ level, onBack }: { level: Level; onBack: () => void }) {
  const [pos, setPos] = useState({ x: 12, y: 0 });
  const [faded, setFaded] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const pageRef = useRef<HTMLElement>(null);
  const drag = useRef<{ startX: number; startY: number; origX: number; origY: number; action: "top" | "back" | "" } | null>(null);
  const moved = useRef(false);
  const timer = useRef<number | null>(null);
  const backRef = useRef(onBack);
  backRef.current = onBack;
  const resetFade = () => {
    setFaded(false);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setFaded(true), 3000);
  };
  const leavingRef = useRef(false);
  const leave = () => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    const el = pageRef.current;
    if (el) {
      el.style.transition = "transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 280ms ease";
      requestAnimationFrame(() => {
        el.style.transform = "translate3d(22%, 0, 0)";
        el.style.opacity = "0";
      });
    }
    window.setTimeout(() => backRef.current(), 280);
  };
  useEffect(() => {
    resetFade();
    const onScroll = () => resetFade();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [level.ticker]);
  useEffect(() => {
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    if (!coarse) return;
    let tracking = false;
    let startX = 0;
    let startY = 0;
    let dx = 0;
    const onStart = (event: TouchEvent) => {
      if (leaving || event.touches.length !== 1) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-float]")) return;
      const touch = event.touches[0];
      if (touch.clientX > 64) return;
      tracking = true;
      startX = touch.clientX;
      startY = touch.clientY;
      dx = 0;
    };
    const onMove = (event: TouchEvent) => {
      if (!tracking) return;
      const touch = event.touches[0];
      const nextX = touch.clientX - startX;
      const nextY = touch.clientY - startY;
      if (Math.abs(nextY) > Math.abs(nextX) && Math.abs(nextY) > 14) {
        tracking = false;
        const el = pageRef.current;
        if (el) {
          el.style.transition = "transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 280ms ease";
          el.style.transform = "";
          el.style.opacity = "";
        }
        return;
      }
      if (nextX > 0) {
        event.preventDefault();
        dx = nextX;
        const el = pageRef.current;
        if (el) {
          el.style.transition = "none";
          el.style.transform = `translate3d(${Math.min(nextX, 280)}px, 0, 0)`;
          el.style.opacity = String(Math.max(0.55, 1 - nextX / 480));
        }
      }
    };
    const onEnd = () => {
      if (!tracking) return;
      tracking = false;
      const el = pageRef.current;
      if (dx > 72) {
        leave();
        return;
      }
      if (el) {
        el.style.transition = "transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 280ms ease";
        requestAnimationFrame(() => {
          el.style.transform = "";
          el.style.opacity = "";
        });
      }
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: false });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, [leaving]);
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const action = (e.target as HTMLElement).closest("button")?.getAttribute("aria-label");
    moved.current = false;
    drag.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      action: action === "回到顶部" ? "top" : action === "返回上一层" ? "back" : "",
    };
    resetFade();
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.startX;
    const dy = e.clientY - drag.current.startY;
    if (Math.abs(dx) + Math.abs(dy) <= 8) return;
    moved.current = true;
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId);
    setPos({ x: drag.current.origX + dx, y: drag.current.origY + dy });
  };
  const onPointerUp = () => {
    const action = drag.current?.action;
    const wasDrag = moved.current;
    drag.current = null;
    if (wasDrag || !action) return;
    if (action === "top") window.scrollTo({ top: 0, behavior: "smooth" });
    else leave();
  };
  const parsed = parseBrief(level.brief);
  const y26 = parseValueBand(level.value2026);
  const y27 = parseValueBand(level.value2027);
  const zone = currentZoneLabel(level.brief, level.lastClose);
  const move = moveOf(level);
  const closeNum = Number(level.lastClose);
  const openNum = Number(level.lastOpen);
  const pctMove =
    Number.isFinite(closeNum) && Number.isFinite(openNum) && openNum > 0
      ? ((closeNum - openNum) / openNum) * 100
      : null;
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
    <section ref={pageRef} className={`mx-auto max-w-6xl pt-6 ${leaving ? "pointer-events-none" : ""}`}>
      <div
        data-float
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        className={`fixed z-50 transition-opacity hover:opacity-100 ${
          faded ? "opacity-10 duration-700" : "opacity-100 duration-200"
        }`}
        style={{ left: pos.x, top: `calc(50% + ${pos.y}px)`, transform: "translateY(-50%)" }}
      >
        <button
          type="button"
          aria-label="回到顶部"
          className="absolute bottom-[calc(100%+10px)] grid size-10 place-items-center rounded-full border border-black/10 bg-white/90 text-[#3d6f8f] shadow-md backdrop-blur active:scale-95"
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 14l6-6 6 6" />
          </svg>
        </button>
        <button
          type="button"
          aria-label="返回上一层"
          className="grid size-10 place-items-center rounded-full border border-black/10 bg-white/90 text-[#3d6f8f] shadow-md backdrop-blur active:scale-95"
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>
      </div>

      <header className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-black/[0.06] bg-white px-5 py-4 card-shadow-lg sm:px-6">
        <div className="flex min-w-0 items-center gap-3.5">
          <TickerLogo ticker={level.ticker} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">{level.ticker}</h1>
              <WatchMark ticker={level.ticker} />
              {zone ? (
                <span className="rounded-full border border-black/[0.06] bg-[#f4f6f9] px-2.5 py-0.5 text-xs font-semibold text-[#334155]">
                  {zone}
                </span>
              ) : null}
            </div>
            {level.name && level.name !== level.ticker ? (
              <p className="mt-0.5 truncate text-xs text-muted">{level.name}</p>
            ) : null}
          </div>
        </div>
        <ShortInterestWidget ticker={level.ticker} />
        <div className="flex items-baseline gap-2.5">
          <span className={`text-3xl font-extrabold tabular-nums tracking-tight ${priceTone(level)}`}>
            {level.lastClose ? `$${level.lastClose}` : "—"}
          </span>
          {pctMove != null ? (
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${
                move.up ? "bg-[#e7f6ee] text-[#008f4c]" : move.up === false ? "bg-[#fdecec] text-bad" : "bg-black/[0.05] text-muted"
              }`}
            >
              {move.up ? "▲" : move.up === false ? "▼" : ""} {pctMove > 0 ? "+" : ""}
              {pctMove.toFixed(2)}%
            </span>
          ) : null}
        </div>
      </header>

      {level.comment ? (
        <article className="relative mt-4 overflow-hidden rounded-3xl border border-[#e7e2d7] bg-gradient-to-br from-[#faf8f3] to-[#f4f1ea] px-6 py-5 card-shadow">
          <span className="absolute top-4 bottom-4 left-0 w-1 rounded-r-full bg-[#006747]" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold tracking-wide text-[#006747]">快评</p>
            {level.commentAt ? (
              <span className="rounded-full border border-black/[0.05] bg-white/80 px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-faint">
                最后修改 {usEasternStamp(level.commentAt)}
              </span>
            ) : null}
          </div>
          <p className="mt-2.5 whitespace-pre-wrap text-[15px] font-semibold leading-7 text-[#2c3136]">{level.comment}</p>
        </article>
      ) : null}

      <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(19rem,1fr)] lg:items-stretch">
        <div className="flex h-full flex-col rounded-3xl border border-black/[0.06] bg-white p-4 card-shadow-lg sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2.5">
            <div className="flex items-center gap-2">
              <span className="h-4 w-1 rounded-full bg-[#0F172A]" />
              <h2 className="text-sm font-bold tracking-wide text-[#0F172A]">关键点位与行情结构</h2>
            </div>
            <span className="text-[11px] font-medium text-[#64748B]">按最近两档展示</span>
          </div>
          <ZoneChain
            support={parsed.support}
            resistance={parsed.resistance}
            close={level.lastClose}
            open={level.lastOpen}
            prevClose={facts?.prevClose}
            closeAt={level.closeAt}
            openAt={level.openAt}
            supportAt={level.supportAt}
            resistanceAt={level.resistanceAt}
          />
        </div>
        <div className="flex h-full flex-col gap-4">
          <FactsCard facts={facts} />
          <CombinedValueCard
            close={level.lastClose}
            items={[
              { year: "2026", band: y26, raw: level.value2026 },
              { year: "2027", band: y27, raw: level.value2027 },
            ]}
          />
        </div>
      </div>
      <ThreeCandleCard
        ticker={level.ticker}
        support={parsed.support}
        resistance={parsed.resistance}
        fundamentals={{
          companyName: level.name,
          pe: facts?.pe,
          value2026: level.value2026,
          value2027: level.value2027,
          siteComment: level.comment,
        }}
      />
    </section>
  );
}

function FactsCard({ facts }: { facts: YahooFacts | null }) {
  const pe = Number(facts?.pe);
  const hasPe = Number.isFinite(pe) && pe > 0;
  const pct = hasPe ? Math.min(100, (Math.min(pe, 50) / 50) * 100) : 0;
  const tone = !hasPe ? "#1d1d1f" : pe < 15 ? "#1d7a45" : pe <= 30 ? "#9a6b16" : "#c41e16";
  const badgeTone = !hasPe
    ? "bg-black/[0.05] text-muted"
    : pe < 15
      ? "bg-[#e7f6ee] text-[#1d7a45]"
      : pe <= 30
        ? "bg-[#fef3c7] text-[#92400e]"
        : "bg-[#fdecec] text-[#c41e16]";
  const label = !hasPe ? "" : pe < 15 ? "估值偏低" : pe <= 30 ? "估值中等" : "估值偏高";

  return (
    <div className="relative overflow-hidden rounded-3xl border border-black/[0.06] bg-white px-5 py-4 card-shadow-lg">
      <span className="absolute top-0 right-6 left-6 h-[3px] rounded-b-full" style={{ background: tone }} />
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold tracking-wide text-muted">市盈率 (P/E)</p>
        {label ? (
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badgeTone}`}>
            {label}
          </span>
        ) : null}
      </div>
      <p className="mt-1.5 text-3xl font-extrabold tabular-nums tracking-tight leading-none" style={{ color: tone }}>
        {facts?.pe || "—"}
      </p>

      <div className="relative mt-3 h-3">
        <div className="absolute inset-x-0 top-1 flex h-1.5 overflow-hidden rounded-full">
          <span className="h-full w-[30%] bg-[#bbf7d0]" />
          <span className="h-full w-[30%] bg-[#fde68a]" />
          <span className="h-full w-[40%] bg-[#fecaca]" />
        </div>
        {hasPe ? (
          <span
            className="absolute top-0 size-3.5 -translate-x-1/2 rounded-full border-2 border-white shadow-sm"
            style={{ left: `${pct}%`, background: tone }}
          />
        ) : null}
      </div>
      <div className="mt-0.5 flex justify-between text-[10px] tabular-nums text-faint">
        <span>0</span>
        <span>15</span>
        <span>30</span>
        <span>50+</span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2.5 border-t border-black/[0.05] pt-3">
        <div className="rounded-xl bg-[#f7f9fc] px-3 py-1.5">
          <p className="text-[11px] text-faint">日内最高</p>
          <p className="mt-0.5 text-sm font-bold tabular-nums text-ink">{facts?.dayHigh || "—"}</p>
        </div>
        <div className="rounded-xl bg-[#f7f9fc] px-3 py-1.5">
          <p className="text-[11px] text-faint">日内最低</p>
          <p className="mt-0.5 text-sm font-bold tabular-nums text-ink">{facts?.dayLow || "—"}</p>
        </div>
      </div>
    </div>
  );
}

function CombinedValueCard({
  close,
  items,
}: {
  close: string;
  items: Array<{ year: string; band: { low: number; high: number } | null; raw: string }>;
}) {
  const price = Number(close);
  const hasPrice = Boolean(close.trim()) && Number.isFinite(price);

  return (
    <div className="flex flex-1 flex-col rounded-3xl border border-black/[0.06] bg-white px-5 py-4 card-shadow-lg">
      <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2.5">
        <div className="flex items-center gap-2">
          <span className="h-3.5 w-1 rounded-full bg-[#0F172A]" />
          <p className="text-sm font-bold tracking-wide text-[#0F172A]">价值交易区间</p>
        </div>
        {hasPrice ? (
          <span className="inline-flex items-baseline gap-1 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 text-[11px] tabular-nums text-[#64748B]">
            现价
            <strong className="font-bold text-[#0F172A]">${price.toFixed(2)}</strong>
          </span>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col justify-evenly divide-y divide-[#F1F5F9]">
        {items.map((item) => (
          <ValueBandRow
            key={item.year}
            year={item.year}
            band={item.band}
            raw={item.raw}
            price={price}
            hasPrice={hasPrice}
          />
        ))}
      </div>
    </div>
  );
}

function ValueBandRow({
  year,
  band,
  raw,
  price,
  hasPrice,
}: {
  year: string;
  band: { low: number; high: number } | null;
  raw: string;
  price: number;
  hasPrice: boolean;
}) {
  if (!band) {
    return (
      <div className="flex items-center justify-between gap-2 py-3 first:pt-2.5 last:pb-0.5">
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-[#F1F5F9] px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-[#0F172A]">
            {year}
          </span>
          <span className="text-xs font-medium text-[#64748B]">价值区间</span>
        </div>
        <span className="text-xs text-[#94A3B8]">{raw.trim() ? raw : "暂无数据"}</span>
      </div>
    );
  }

  const low = Math.round(band.low);
  const high = Math.round(band.high);
  const mid = Math.round((band.low + band.high) / 2);
  const span = high - low || 1;
  const pct = hasPrice ? Math.min(108, Math.max(-8, ((price - low) / span) * 100)) : 50;
  const clampPct = Math.min(100, Math.max(0, pct));
  const midPct = ((mid - low) / span) * 100;
  const vs = hasPrice && mid ? ((price - mid) / mid) * 100 : null;
  const outside = hasPrice && (price < low || price > high);
  const vsTone =
    vs == null
      ? "bg-[#F1F5F9] text-[#475569]"
      : vs > 0
        ? "bg-[#ECFDF5] text-[#047857]"
        : vs < 0
          ? "bg-[#FEF2F2] text-[#DC2626]"
          : "bg-[#F1F5F9] text-[#475569]";

  return (
    <div className="py-3 first:pt-2.5 last:pb-0.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-[#0F172A] px-1.5 py-0.5 text-[11px] font-bold leading-none tabular-nums text-white">
            {year}
          </span>
          <span className="text-xs font-semibold tabular-nums text-[#334155]">
            {low} – {high}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {hasPrice ? (
            outside ? (
              <span className="rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[10.5px] font-semibold leading-none text-[#DC2626]">
                {price < low ? "低于区间" : "高于区间"}
              </span>
            ) : (
              <span className="text-[10.5px] font-medium tabular-nums text-[#64748B]">
                分位 {Math.round(clampPct)}%
              </span>
            )
          ) : null}
          {vs != null ? (
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold leading-none tabular-nums ${vsTone}`}>
              {vs > 0 ? "+" : ""}
              {vs.toFixed(1)}% vs 中位
            </span>
          ) : null}
        </div>
      </div>

      <div className="relative mt-2.5 h-5">
        <div className="absolute top-1.5 right-0 left-0 h-1.5 overflow-hidden rounded-full bg-[#eef1f5]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#bbf7d0] via-[#86efac] to-[#d1fae5]"
            style={{ width: `${clampPct}%` }}
          />
        </div>
        <span
          className="absolute top-0.5 h-3.5 w-[2px] -translate-x-1/2 rounded-full bg-[#8a7a55]"
          style={{ left: `${midPct}%` }}
        />
        {hasPrice ? (
          <span
            className="absolute top-0.5 size-3.5 -translate-x-1/2 rounded-full border-2 border-white shadow-sm"
            style={{ left: `${clampPct}%`, background: outside ? "#DC2626" : "#0F172A" }}
          />
        ) : null}
      </div>

      <div className="mt-1 flex justify-between text-[10.5px] tabular-nums text-[#64748B]">
        <span>低估 {low}</span>
        <span className="font-semibold text-[#6b5d3e]">中位 {mid}</span>
        <span>高估 {high}</span>
      </div>
    </div>
  );
}
