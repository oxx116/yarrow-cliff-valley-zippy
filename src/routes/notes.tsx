import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { loadBrief } from "@/lib/access";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { listNotes, type Note } from "@/lib/notes";
import { renderNotePreviewHtml } from "@/lib/note-highlight";
import { readSearchParam, replaceUrlSearch, useScrollRestore } from "@/lib/scroll-restoration";
import { cleanNoteTitle } from "@/components/source-link-button";

export const Route = createFileRoute("/notes")({ component: NotesPage });

let cachedNotes: Note[] | null = null;

function etMonthParts(iso: string): { key: string; year: string; monthLabel: string; shortDay: string } {
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) {
    return { key: "other", year: "", monthLabel: "其他", shortDay: "—" };
  }
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const year = get("year");
  const month = get("month");
  const day = get("day");
  return {
    key: `${year}-${month}`,
    year,
    monthLabel: `${Number(month)} 月`,
    shortDay: `${month}-${day}`,
  };
}

function trimNoteListTitle(rawTitle: string): string {
  const cleaned = cleanNoteTitle(rawTitle);
  const stripped = cleaned
    .replace(/\s*[|｜\-—–]\s*交易[筆笔][記记](?:\s*\d{4}[-/.]\d{1,2}[-/.]\d{1,2})?\s*$/u, "")
    .replace(/\s*[|｜]\s*\d{4}[-/.]\d{1,2}[-/.]\d{1,2}\s*$/u, "")
    .trim();
  return stripped || cleaned;
}

function stripForSearch(raw: string): string {
  return raw
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/[#>*_`]/g, " ")
    .toLowerCase();
}

function countNoteImages(body: string): number {
  const pattern = /!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)|<img[^>]+src=["']([^"']+)["']/gi;
  let count = 0;
  for (const _ of body.matchAll(pattern)) count += 1;
  return count;
}

function estimateReadMinutes(body: string): number {
  const plain = body
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, "");
  return Math.max(1, Math.round(plain.length / 360));
}

type EnrichedNote = {
  note: Note;
  title: string;
  monthKey: string;
  year: string;
  monthLabel: string;
  shortDay: string;
  imageCount: number;
  readMin: number;
};

function NotesPage() {
  const { user, isPending } = useCurrentUserState();
  const [notes, setNotes] = useState<Note[] | null>(() => cachedNotes);
  const [searchQuery, setSearchQuery] = useState(() => readSearchParam("q"));
  const [openMonths, setOpenMonths] = useState<string[]>(() => {
    const raw = readSearchParam("months");
    return raw ? raw.split(",").filter(Boolean) : [];
  });
  const [hasInteracted, setHasInteracted] = useState<boolean>(() => Boolean(readSearchParam("months")));
  const [error, setError] = useState("");

  useScrollRestore(!isPending && notes !== null);

  useEffect(() => {
    replaceUrlSearch({
      tab: null,
      style: null,
      ticker: null,
      page: null,
      month: null,
      q: searchQuery.trim() || null,
      months: hasInteracted && openMonths.length > 0 ? openMonths.join(",") : null,
    });
  }, [searchQuery, openMonths, hasInteracted]);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    loadBrief(user.id)
      .then(() => listNotes())
      .then((noteRows) => {
        if (!alive) return;
        cachedNotes = noteRows;
        setNotes(noteRows);
      })
      .catch((cause) => {
        if (alive) setError(cause instanceof Error ? cause.message : "没有读出来");
      });
    return () => {
      alive = false;
    };
  }, [user]);

  useEffect(() => {
    if (notes?.[0]) {
      localStorage.setItem("mt-seen-notes", String(notes[0].id));
    }
  }, [notes]);

  const enrichedNotes = useMemo<EnrichedNote[] | null>(() => {
    if (!notes) return null;
    return [...notes]
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      .map((note) => {
        const mp = etMonthParts(note.publishedAt);
        return {
          note,
          title: trimNoteListTitle(note.title),
          monthKey: mp.key,
          year: mp.year,
          monthLabel: mp.monthLabel,
          shortDay: mp.shortDay,
          imageCount: countNoteImages(note.body),
          readMin: estimateReadMinutes(note.body),
        };
      });
  }, [notes]);

  const needle = searchQuery.trim().toLowerCase();

  const filteredNotes = useMemo(() => {
    if (!enrichedNotes) return null;
    if (!needle) return enrichedNotes;
    return enrichedNotes.filter((item) => stripForSearch(`${item.note.title} ${item.note.body}`).includes(needle));
  }, [enrichedNotes, needle]);

  const monthGroups = useMemo(() => {
    if (!filteredNotes) return [];
    const groups: Array<{ key: string; year: string; monthLabel: string; items: EnrichedNote[] }> = [];
    for (const item of filteredNotes) {
      const last = groups[groups.length - 1];
      if (last && last.key === item.monthKey) {
        last.items.push(item);
      } else {
        groups.push({
          key: item.monthKey,
          year: item.year,
          monthLabel: item.monthLabel,
          items: [item],
        });
      }
    }
    return groups;
  }, [filteredNotes]);

  // Default to expanding the newest month once data loads (unless user already interacted)
  useEffect(() => {
    if (!hasInteracted && monthGroups.length > 0 && openMonths.length === 0) {
      setOpenMonths([monthGroups[0].key]);
    }
  }, [hasInteracted, monthGroups, openMonths.length]);

  function toggleMonth(key: string) {
    setHasInteracted(true);
    setOpenMonths((prev) => (prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]));
  }

  if (isPending) {
    return (
      <main className="min-h-[calc(100vh-8rem)] bg-[#FAF9F5]">
        <div className="mx-auto max-w-5xl px-5 py-16">
          <div className="h-10 w-44 animate-pulse rounded-full bg-[#EFECE4]" />
        </div>
      </main>
    );
  }
  if (!user) return <RedirectToSignIn />;

  return (
    <main className="min-h-[calc(100vh-8rem)] bg-[#FAF9F5] text-[#141413]">
      <div className="mx-auto max-w-5xl px-5 py-10 md:py-14">
        {/* Swiss Minimalist Header */}
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#141413]/15 pb-6">
          <h1 className="font-display text-4xl font-medium tracking-tight text-[#141413] md:text-[44px] md:leading-none">
            Lei Notes
          </h1>

          <div className="relative w-full max-w-[280px]">
            <svg
              viewBox="0 0 20 20"
              className="pointer-events-none absolute top-1/2 left-3.5 size-3.5 -translate-y-1/2 text-[#9A9386]"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden="true"
            >
              <circle cx="9" cy="9" r="5.75" />
              <path d="M13.5 13.5L17 17" strokeLinecap="round" />
            </svg>
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="搜索笔记标题或正文..."
              aria-label="搜索笔记"
              className="h-9 w-full rounded-full border border-[#DFDBD0] bg-white pr-8 pl-9 text-xs text-[#141413] outline-none transition-colors placeholder:text-[#9A9386] focus:border-[#141413]/55"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="清除搜索"
                className="absolute top-1/2 right-2.5 grid size-5 -translate-y-1/2 place-items-center rounded-full text-xs text-[#8C867A] hover:bg-black/[0.05] hover:text-[#141413]"
              >
                ×
              </button>
            ) : null}
          </div>
        </header>

        {error ? <p className="mt-6 text-center text-sm text-bad">{error}</p> : null}

        {filteredNotes == null ? (
          <div className="mt-8 space-y-5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-16 animate-pulse border-b border-[#E6E2D8]" />
            ))}
          </div>
        ) : filteredNotes.length === 0 ? (
          <div className="py-20 text-center">
            <p className="font-display text-2xl text-[#141413]">
              {needle ? "未找到匹配的笔记" : "还没有笔记"}
            </p>
            <p className="mt-2 text-sm text-[#8A8377]">
              {needle
                ? `没有包含「${searchQuery.trim()}」的笔记，试试其他关键词。`
                : "发布后的交易笔记会按月份展示在这里。"}
            </p>
            {needle ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="mt-4 rounded-full border border-[#DFDBD0] bg-white px-4 py-1.5 text-xs font-semibold text-[#141413] hover:border-[#141413]/40"
              >
                清除搜索
              </button>
            ) : null}
          </div>
        ) : (
          <div className="divide-y divide-[#DFDBD0]">
            {monthGroups.map((group, groupIdx) => {
              const isOpen = Boolean(needle) || openMonths.includes(group.key);
              return (
                <section
                  key={group.key}
                  className={`transition-[padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                    isOpen ? "py-7" : "py-4"
                  }`}
                >
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-[172px_minmax(0,1fr)] md:gap-8">
                    {/* Left Enlarged Month Accordion Trigger */}
                    <div className={isOpen ? "md:sticky md:top-6 md:self-start" : ""}>
                      <button
                        type="button"
                        onClick={() => toggleMonth(group.key)}
                        aria-expanded={isOpen}
                        className={`group flex w-full items-center justify-between gap-3 text-left transition-colors duration-200 md:border-t-2 md:pt-3 ${
                          isOpen
                            ? "md:border-[#141413]"
                            : "md:border-[#D6D1C5] hover:md:border-[#141413]/55"
                        }`}
                      >
                        <div className="flex items-baseline gap-2.5 md:block">
                          <span className="block text-xs font-semibold tracking-[0.16em] tabular-nums text-[#8A8377]">
                            {group.year}
                          </span>
                          <span
                            className={`font-sans text-3xl font-bold tracking-[-0.03em] transition-colors duration-200 [font-variant-numeric:lining-nums_tabular-nums] md:mt-1 md:block md:text-[36px] md:leading-none ${
                              isOpen ? "text-[#111110]" : "text-[#57534E] group-hover:text-[#111110]"
                            }`}
                          >
                            {group.monthLabel}
                          </span>
                        </div>

                        <span
                          className={`grid size-8 shrink-0 place-items-center rounded-full border transition-all duration-200 ${
                            isOpen
                              ? "border-[#141413]/20 bg-white text-[#141413]"
                              : "border-transparent bg-transparent text-[#8A8377] group-hover:border-[#DFDBD0] group-hover:bg-white group-hover:text-[#141413]"
                          }`}
                          aria-hidden="true"
                        >
                          <svg
                            viewBox="0 0 16 16"
                            className={`size-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                              isOpen ? "rotate-180" : ""
                            }`}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                          >
                            <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </span>
                      </button>
                    </div>

                    {/* Right Smooth Accordion Panel (grid-rows 1fr <-> 0fr + gentle fade/slide) */}
                    <div className="min-w-0">
                      {/* Collapsed 1-line preview */}
                      <div
                        aria-hidden={isOpen}
                        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                          isOpen ? "pointer-events-none grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100"
                        }`}
                      >
                        <div className="overflow-hidden">
                          <button
                            type="button"
                            tabIndex={isOpen ? -1 : 0}
                            onClick={() => toggleMonth(group.key)}
                            className="group -mx-3 flex w-[calc(100%+1.5rem)] items-center justify-between gap-4 rounded-xl px-3 py-3 text-left text-sm text-[#8A8377] transition-colors hover:bg-white/75 hover:text-[#141413]"
                          >
                            <span className="truncate">
                              {group.items
                                .slice(0, 3)
                                .map((i) => i.title)
                                .join("  ·  ")}
                            </span>
                            <span className="shrink-0 text-xs font-medium text-[#9A9386] transition-colors group-hover:text-[#15803D]">
                              展开 →
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* Expanded note list */}
                      <div
                        aria-hidden={!isOpen}
                        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                          isOpen ? "grid-rows-[1fr] opacity-100" : "pointer-events-none grid-rows-[0fr] opacity-0"
                        }`}
                      >
                        <div className="overflow-hidden">
                          <ul
                            className={`divide-y divide-[#EAE6DC] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                              isOpen ? "translate-y-0" : "-translate-y-1.5"
                            }`}
                          >
                            {group.items.map(({ note, title, shortDay, readMin, imageCount }, itemIdx) => {
                              const isLatest = groupIdx === 0 && itemIdx === 0 && !needle;
                              return (
                                <li key={note.id}>
                                  <Link
                                    to="/notes/$id"
                                    params={{ id: String(note.id) }}
                                    tabIndex={isOpen ? 0 : -1}
                                    className="group relative grid grid-cols-1 gap-y-1.5 rounded-xl px-3.5 py-5 transition-colors duration-150 hover:bg-white sm:grid-cols-[70px_minmax(0,1fr)_auto] sm:items-baseline sm:gap-x-5"
                                  >
                                    {/* Left hover accent bar (Swiss Bold indicator) */}
                                    <span
                                      aria-hidden="true"
                                      className="pointer-events-none absolute top-4 bottom-4 left-0.5 w-[2.5px] origin-center scale-y-0 rounded-full bg-[#15803D] opacity-0 transition-all duration-200 group-hover:scale-y-100 group-hover:opacity-100"
                                    />

                                    {/* Short Date */}
                                    <div className="flex items-center gap-2 text-xs font-semibold tabular-nums text-[#8A8377]">
                                      {isLatest ? (
                                        <span
                                          className="size-1.5 shrink-0 rounded-full bg-[#15803D]"
                                          title="最新一期"
                                        />
                                      ) : null}
                                      <span className={isLatest ? "text-[#15803D]" : ""}>{shortDay}</span>
                                    </div>

                                    {/* Swiss Bold Headline + Clean Restrained Summary */}
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2.5">
                                        <h3 className="truncate font-sans text-[19px] font-bold leading-[1.3] tracking-[-0.02em] text-[#111110] transition-colors group-hover:text-[#15803D] sm:text-[21px]">
                                          {title}
                                        </h3>
                                        {isLatest ? (
                                          <span className="shrink-0 rounded bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-bold leading-none tracking-wide text-[#15803D]">
                                            NEW
                                          </span>
                                        ) : null}
                                      </div>
                                      <div
                                        className="mt-1.5 line-clamp-1 text-[13.5px] leading-relaxed text-[#78716C] [&_mark]:bg-transparent [&_mark]:p-0 [&_mark]:font-medium [&_mark]:text-[#44403C] [&_strong]:font-semibold [&_strong]:text-[#44403C]"
                                        dangerouslySetInnerHTML={{
                                          __html: renderNotePreviewHtml(note.body, { maxChars: 130 }),
                                        }}
                                      />
                                    </div>

                                    {/* Right Restrained Meta + Arrow */}
                                    <div className="flex items-center gap-2.5 text-[11.5px] tabular-nums text-[#9A9386] sm:justify-end">
                                      {imageCount > 0 ? (
                                        <span className="hidden text-[11px] sm:inline">{imageCount}图</span>
                                      ) : null}
                                      <span>{readMin}分</span>
                                      <span className="hidden sm:inline">·</span>
                                      <span className="hidden sm:inline">{note.views} 读</span>
                                      <svg
                                        viewBox="0 0 16 16"
                                        className="size-3.5 text-[#B5AFA2] transition-all group-hover:translate-x-0.5 group-hover:text-[#15803D]"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="1.7"
                                        aria-hidden="true"
                                      >
                                        <path d="M3 8h10M9 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
                                      </svg>
                                    </div>
                                  </Link>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
