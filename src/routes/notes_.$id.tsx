import { useEffect, useState } from "react";
import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { loadBrief } from "@/lib/access";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { renderNoteMarkdownHtml } from "@/lib/note-highlight";
import { getNote, listNotes, type Note } from "@/lib/notes";
import { useSmartBack } from "@/lib/scroll-restoration";
import { cleanNoteTitle } from "@/components/source-link-button";

export const Route = createFileRoute("/notes_/$id")({ component: NotePage });

const KNOWN_MARKET_TICKERS = new Set([
  "ES", "NQ", "YM", "RTY", "SPX", "NDX", "DJI", "VIX", "DXY",
  "QQQ", "SPY", "IWM", "DIA", "TLT", "GLD", "SLV", "USO", "SOXX", "SMH", "XLF", "XLE", "XLK",
  "BTC", "ETH", "SOL",
  "TSM", "NVDA", "AAPL", "MSFT", "GOOG", "GOOGL", "AMZN", "META", "TSLA",
  "AMD", "AVGO", "ASML", "PLTR", "NFLX", "ORCL", "SMCI", "MU", "ARM", "INTC",
  "QCOM", "CRM", "NOW", "PANW", "CRWD", "SNOW", "APP", "RDDT", "COIN", "MSTR", "HOOD",
  "BABA", "PDD", "JD", "BIDU", "TCEHY", "NIO", "XPEV", "LI",
  "BRK", "JPM", "GS", "MS", "BAC", "V", "MA", "UNH", "LLY", "NVO", "COST", "WMT", "DIS",
]);

function etDate(iso: string) {
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "short",
    day: "numeric",
  }).formatToParts(instant);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("month")} ${part("day")}, ${part("year")}`;
}

/**
 * Strip redundant trailing suffixes like `| 交易筆記 2026-12-02` or `｜交易笔记 2026-xx-xx`
 * for the minimalist right-hand timeline list while keeping the core headline intact.
 */
function trimSidebarTitle(rawTitle: string): string {
  const cleaned = cleanNoteTitle(rawTitle);
  const stripped = cleaned
    .replace(/\s*[|｜\-—–]\s*交易[筆笔][記记](?:\s*\d{4}[-/.]\d{1,2}[-/.]\d{1,2})?\s*$/u, "")
    .replace(/\s*[|｜]\s*\d{4}[-/.]\d{1,2}[-/.]\d{1,2}\s*$/u, "")
    .trim();
  return stripped || cleaned;
}

/**
 * Extract restrained key market tickers / futures symbols mentioned in the note
 * (e.g. ES, NQ, $TSM) without matching HTML tag names, URLs, or general English abbreviations.
 */
function extractNoteTickers(title: string, body: string): string[] {
  const plain = `${title}\n${body}`
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/<[^>]+>/g, " ");

  const found: string[] = [];
  const seen = new Set<string>();
  const add = (display: string, normKey: string) => {
    if (seen.has(normKey)) return;
    seen.add(normKey);
    found.push(display);
  };

  // 1. Explicit $TICKER mentions first (preserve leading `$`, e.g. $TSM)
  for (const match of plain.matchAll(/(?<![A-Za-z0-9])\$([A-Z]{1,5})(?![A-Za-z0-9])/g)) {
    const sym = match[1];
    if (sym) add(`$${sym}`, sym);
  }

  // 2. Known uppercase index/futures/equity tickers
  for (const match of plain.matchAll(/(?<![A-Za-z0-9$])([A-Z]{2,5})(?![A-Za-z0-9])/g)) {
    const sym = match[1];
    if (sym && KNOWN_MARKET_TICKERS.has(sym)) {
      add(sym, sym);
    }
  }

  return found.slice(0, 6);
}

function NotePage() {
  const { id } = useParams({ from: "/notes_/$id" });
  const goBack = useSmartBack("/notes");
  const { user, isPending } = useCurrentUserState();
  const [note, setNote] = useState<Note | null | undefined>(undefined);
  const [timelineNotes, setTimelineNotes] = useState<Note[]>([]);
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState("");

  useEffect(() => {
    if (!user) return;
    let alive = true;
    loadBrief(user.id)
      .then(async () => {
        const [current, all] = await Promise.all([getNote({ data: { id: Number(id) } }), listNotes()]);
        return { current, all };
      })
      .then(({ current, all }) => {
        if (!alive) return;
        setNote(current);
        const sorted = [...all].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
        const top = sorted.slice(0, 10);
        if (current && !top.some((item) => item.id === current.id)) {
          top.push(current);
        }
        setTimelineNotes(top);
      })
      .catch((cause) => {
        if (alive) setError(cause instanceof Error ? cause.message : "没有读出来");
      });
    return () => {
      alive = false;
    };
  }, [user, id]);

  if (isPending) {
    return (
      <main className="min-h-[calc(100vh-8rem)] bg-[#F4F3EF]">
        <div className="mx-auto max-w-5xl px-5 py-16">
          <div className="h-10 w-40 rounded-full bg-[#FAF9F6]" />
        </div>
      </main>
    );
  }
  if (!user) return <RedirectToSignIn />;

  const tickers = note ? extractNoteTickers(note.title, note.body) : [];

  return (
    <main className="min-h-[calc(100vh-8rem)] bg-[#F4F3EF]">
      <div className="mx-auto max-w-5xl px-5 py-10 md:py-14">
        <button
          type="button"
          onClick={goBack}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E4DD] bg-[#FAF9F6] px-3.5 py-1.5 text-xs font-medium text-[#6B665C] outline-none transition-colors hover:border-[#15803D]/45 hover:text-[#141413] focus:outline-none"
        >
          <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M13 8H3M7 4l-4 4 4 4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          返回 Lei Notes
        </button>

        {error ? <p className="mt-6 text-sm text-bad">{error}</p> : null}

        {note === undefined ? (
          <div className="mt-6 grid gap-7 lg:grid-cols-[minmax(0,68fr)_minmax(240px,30fr)]">
            <div className="h-96 animate-pulse rounded-2xl border border-[#E6E4DD] bg-[#FAF9F6]" />
            <div className="h-64 animate-pulse rounded-2xl bg-[#EAE8E1]/60" />
          </div>
        ) : note == null ? (
          <p className="mt-16 text-center text-[#6B665C]">笔记不存在</p>
        ) : (
          <>
            <div className="mt-6 grid items-start gap-7 lg:grid-cols-[minmax(0,68fr)_minmax(240px,30fr)]">
              {/* Left Column (~68%): Warm Ivory Paper Trading Journal */}
              <article
                className="overflow-hidden rounded-2xl border border-[#E6E4DD] bg-[#FAF9F6] shadow-[0_6px_28px_rgba(20,20,19,0.04)]"
                onClick={(event) => {
                  const target = event.target as HTMLElement;
                  if (target.tagName === "IMG") setZoom((target as HTMLImageElement).src);
                }}
              >
                <div className="px-7 py-9 md:px-12 md:py-11">
                  {/* Top Meta Row: Date + Views + Subtle MT Watermark */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs text-[#78716C]">
                    <div className="flex items-center gap-2.5">
                      <span className="font-medium tabular-nums text-[#57534E]">
                        {etDate(note.publishedAt)}
                      </span>
                      <span className="text-[#C8C4BA]" aria-hidden="true">·</span>
                      <span className="tabular-nums">{note.views} 次阅读</span>
                    </div>
                    <span className="rounded-full border border-[#E6E4DD] bg-[#F4F3EF]/90 px-2.5 py-0.5 text-[11px] font-medium tracking-wider text-[#6B665C]">
                      MT · 交易手记
                    </span>
                  </div>

                  {/* Extracted Key Tickers Pills */}
                  {tickers.length > 0 ? (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      {tickers.map((symbol) => (
                        <span
                          key={symbol}
                          className="rounded-md border border-[#E6E4DD] bg-[#F2F0EA] px-2 py-0.5 text-[11px] font-semibold tracking-wide tabular-nums text-[#44403C]"
                        >
                          {symbol}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  <h1 className="mt-5 text-2xl font-semibold tracking-tight text-[#141413] md:text-3xl lg:text-[2rem] lg:leading-[1.3]">
                    {cleanNoteTitle(note.title)}
                  </h1>

                  <div className="mt-6 h-px bg-gradient-to-r from-[#E6E4DD] via-[#E6E4DD] to-transparent" />

                  <div
                    className="note-md mt-8 max-w-none text-[#292524] [&_a]:text-[#15803D] [&_a]:underline [&_img]:cursor-zoom-in"
                    dangerouslySetInnerHTML={{ __html: renderNoteMarkdownHtml(note.body) }}
                  />

                  {/* Minimalist Closing Ornament */}
                  <footer
                    className="mt-12 flex items-center justify-center gap-3.5 pt-2 text-[11px] font-medium tracking-[0.28em] text-[#9A9386] select-none"
                    aria-hidden="true"
                  >
                    <span className="h-px w-10 bg-gradient-to-r from-transparent to-[#D8D5CC]" />
                    <span>— MT —</span>
                    <span className="h-px w-10 bg-gradient-to-l from-transparent to-[#D8D5CC]" />
                  </footer>
                </div>
              </article>

              {/* Right Column (~30%): Sticky Minimalist Vertical Timeline */}
              <aside className="lg:sticky lg:top-6 lg:pt-2">
                <div className="mb-4 flex items-center justify-between px-1">
                  <p className="text-xs font-semibold tracking-widest text-[#78716C]">更多笔记</p>
                  <span className="text-[11px] tabular-nums text-[#9A9386]">
                    {timelineNotes.length} 篇
                  </span>
                </div>

                <nav aria-label="更多笔记时间轴" className="relative pl-5">
                  {/* Continuous 1px light-gray vertical timeline spine */}
                  <span
                    className="absolute top-2 bottom-2 left-[5px] w-px bg-[#DDDAD1]"
                    aria-hidden="true"
                  />

                  <ul className="space-y-4">
                    {timelineNotes.map((item) => {
                      const isCurrent = item.id === note.id;
                      const shortTitle = trimSidebarTitle(item.title);
                      return (
                        <li key={item.id} className="group relative">
                          <span
                            className={`absolute top-[7px] rounded-full ring-4 ring-[#F4F3EF] transition-colors duration-200 ${
                              isCurrent
                                ? "left-[-19.5px] size-2.5 bg-[#15803D]"
                                : "left-[-18.5px] size-2 bg-[#C8C4BA] group-hover:bg-[#15803D]"
                            }`}
                            aria-hidden="true"
                          />
                          {isCurrent ? (
                            <div className="py-0.5">
                              <p className="text-sm font-bold leading-snug text-[#141413]">
                                {shortTitle}
                              </p>
                              <div className="mt-1 flex items-center gap-2 text-[11px] tabular-nums">
                                <span className="font-medium text-[#15803D]">
                                  {etDate(item.publishedAt)}
                                </span>
                                <span className="rounded bg-[#15803D]/10 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[#15803D]">
                                  当前阅读
                                </span>
                              </div>
                            </div>
                          ) : (
                            <Link
                              to="/notes/$id"
                              params={{ id: String(item.id) }}
                              className="block py-0.5"
                            >
                              <p className="text-sm font-medium leading-snug text-[#57534E] transition-all duration-200 group-hover:translate-x-[3px] group-hover:text-[#141413] motion-reduce:transform-none">
                                {shortTitle}
                              </p>
                              <p className="mt-1 text-[11px] tabular-nums text-[#8C867A] transition-colors group-hover:text-[#57534E]">
                                {etDate(item.publishedAt)}
                              </p>
                            </Link>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </nav>
              </aside>
            </div>

            {zoom ? (
              <button
                type="button"
                onClick={() => setZoom("")}
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6"
              >
                <img src={zoom} alt="" className="max-h-full max-w-full rounded-xl" />
              </button>
            ) : null}
          </>
        )}
      </div>
    </main>
  );
}
