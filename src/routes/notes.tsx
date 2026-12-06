import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { loadBrief } from "@/lib/access";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { listNotes, listPosts, type Note, type Post } from "@/lib/notes";
import { renderNotePreviewHtml } from "@/lib/note-highlight";
import { readSearchParam, replaceUrlSearch, useScrollRestore } from "@/lib/scroll-restoration";
import {
  cleanNoteTitle,
  CompactSourceLinkPills,
  extractPostLinks,
} from "@/components/source-link-button";

export const Route = createFileRoute("/notes")({ component: NotesPage });

const NOTES_PER_PAGE = 6;
const POSTS_PER_PAGE = 10;

let cachedNotes: Note[] | null = null;
let cachedPosts: Post[] | null = null;

function initialTab(): "notes" | "posts" {
  return readSearchParam("tab") === "posts" ? "posts" : "notes";
}

function initialPage(): number {
  const n = Number(readSearchParam("page"));
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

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

/**
 * Separate a leading social-handle header line (such as `LEI (@TheMarketMemo)`)
 * from the actual post body so timeline cards never display empty gap lines.
 */
function splitPostAuthorAndBody(rawBody: string): { author: string; bodyWithoutAuthor: string } {
  // Normalize initial paragraph breaks to inspect line 1 cleanly
  const normalized = rawBody
    .replace(/^\s*<p>\s*/i, "")
    .replace(/<\/p>\s*/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .trimStart();

  const lines = normalized.split(/\r?\n/);
  const firstRaw = lines[0] ?? "";
  const firstPlain = firstRaw
    .replace(/<[^>]+>/g, "")
    .replace(/\*\*/g, "")
    .trim();

  // Match patterns like "LEI (@TheMarketMemo)", "LEI (@TheMarketMemo):", "@TheMarketMemo"
  const handleMatch = firstPlain.match(
    /^([A-Za-z0-9_\u4e00-\u9fa5.\- ]{1,32}\s*\(@[A-Za-z0-9_]{2,32}\)|@[A-Za-z0-9_]{2,32})\s*[:：—–-]?\s*$/,
  );

  if (handleMatch) {
    const author = handleMatch[1].replace(/\s+/g, " ").trim();
    const rest = lines.slice(1).join("\n").replace(/^\s+/, "");
    return { author, bodyWithoutAuthor: rest };
  }

  return { author: "LEI", bodyWithoutAuthor: rawBody };
}

function NotesPage() {
  const { user, isPending } = useCurrentUserState();
  const [notes, setNotes] = useState<Note[] | null>(() => cachedNotes);
  const [posts, setPosts] = useState<Post[] | null>(() => cachedPosts);
  const [tab, setTab] = useState<"notes" | "posts">(() => initialTab());
  const [searchQuery, setSearchQuery] = useState(() => readSearchParam("q"));
  const [notesPage, setNotesPage] = useState(() => (initialTab() === "notes" ? initialPage() : 1));
  const [postsPage, setPostsPage] = useState(() => (initialTab() === "posts" ? initialPage() : 1));
  const [notesJump, setNotesJump] = useState("");
  const [postsJump, setPostsJump] = useState("");
  const [seenNotes, setSeenNotes] = useState(0);
  const [seenPosts, setSeenPosts] = useState(0);
  const [error, setError] = useState("");

  useScrollRestore(!isPending && notes !== null && posts !== null);

  useEffect(() => {
    const activePage = tab === "posts" ? postsPage : notesPage;
    replaceUrlSearch({
      tab: tab === "posts" ? "posts" : null,
      q: searchQuery.trim() || null,
      page: activePage > 1 ? String(activePage) : null,
    });
  }, [tab, searchQuery, notesPage, postsPage]);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    loadBrief(user.id)
      .then(() => Promise.all([listNotes(), listPosts({ data: { limit: 100 } })]))
      .then(([noteRows, postRows]) => {
        if (!alive) return;
        cachedNotes = noteRows;
        cachedPosts = postRows;
        setNotes(noteRows);
        setPosts(postRows);
      })
      .catch((cause) => {
        if (alive) setError(cause instanceof Error ? cause.message : "没有读出来");
      });
    return () => {
      alive = false;
    };
  }, [user]);

  useEffect(() => {
    const noteSeen = localStorage.getItem("mt-seen-notes");
    const postSeen = localStorage.getItem("mt-seen-posts");
    if (noteSeen) setSeenNotes(Number(noteSeen));
    else if (notes?.[0]) {
      localStorage.setItem("mt-seen-notes", String(notes[0].id));
      setSeenNotes(notes[0].id);
    }
    if (postSeen) setSeenPosts(Number(postSeen));
    else if (posts?.[0]) {
      localStorage.setItem("mt-seen-posts", String(posts[0].id));
      setSeenPosts(posts[0].id);
    }
  }, [notes, posts]);

  function openTab(next: "notes" | "posts") {
    setTab(next);
    if (next === "notes" && notes?.[0]) {
      localStorage.setItem("mt-seen-notes", String(notes[0].id));
      setSeenNotes(notes[0].id);
    }
    if (next === "posts" && posts?.[0]) {
      localStorage.setItem("mt-seen-posts", String(posts[0].id));
      setSeenPosts(posts[0].id);
    }
  }

  function handleSearchChange(next: string) {
    setSearchQuery(next);
    setNotesPage(1);
    setPostsPage(1);
  }

  if (isPending) {
    return (
      <main className="min-h-[calc(100vh-8rem)] bg-[#F4F3EF]">
        <div className="mx-auto max-w-4xl px-5 py-16">
          <div className="h-10 w-40 rounded-full bg-[#FAF9F6]" />
        </div>
      </main>
    );
  }
  if (!user) return <RedirectToSignIn />;

  const needle = searchQuery.trim().toLowerCase();
  const sortedNotes = notes ? [...notes].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)) : null;
  const sortedPosts = posts ? [...posts].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)) : null;

  const filteredNotes = sortedNotes
    ? needle
      ? sortedNotes.filter((note) => stripForSearch(`${note.title} ${note.body}`).includes(needle))
      : sortedNotes
    : null;

  const filteredPosts = sortedPosts
    ? needle
      ? sortedPosts.filter((post) =>
          stripForSearch(`${post.body} ${post.quote?.body ?? ""}`).includes(needle),
        )
      : sortedPosts
    : null;

  const noteTotalPages = filteredNotes ? Math.max(1, Math.ceil(filteredNotes.length / NOTES_PER_PAGE)) : 1;
  const postTotalPages = filteredPosts ? Math.max(1, Math.ceil(filteredPosts.length / POSTS_PER_PAGE)) : 1;
  const pagedNotes = filteredNotes
    ? filteredNotes.slice((notesPage - 1) * NOTES_PER_PAGE, notesPage * NOTES_PER_PAGE)
    : [];
  const pagedPosts = filteredPosts
    ? filteredPosts.slice((postsPage - 1) * POSTS_PER_PAGE, postsPage * POSTS_PER_PAGE)
    : [];

  return (
    <main className="min-h-[calc(100vh-8rem)] bg-[#F4F3EF]">
      <div className="mx-auto max-w-5xl px-5 py-11 md:py-14">
        <header className="mb-7 text-center">
          <h1 className="font-display text-4xl font-medium tracking-tight text-[#141413] md:text-5xl">
            Lei Notes
          </h1>
          <p className="mt-2 text-sm text-[#6B665C]">交易笔记 · 市场观察</p>
          <div className="mx-auto mt-3.5 h-px w-14 bg-gradient-to-r from-transparent via-[#15803D]/55 to-transparent" />
        </header>

        {/* Segmented Switcher + Minimal Real-Time Search */}
        <div className="mb-8 flex flex-col items-center gap-3.5">
          <div className="inline-flex items-center rounded-full border border-[#E0DDD4] bg-[#EAE8E1] p-1">
            <button
              type="button"
              onClick={() => openTab("notes")}
              className={`relative h-9 rounded-full px-6 text-sm font-medium outline-none transition-all focus:outline-none ${
                tab === "notes"
                  ? "bg-[#FAF9F6] text-[#141413] shadow-[0_1px_3px_rgba(20,20,19,0.08)]"
                  : "text-[#6B665C] hover:text-[#141413]"
              }`}
            >
              笔记
              {notes ? (
                <span className="ml-1.5 text-xs tabular-nums opacity-60">{notes.length}</span>
              ) : null}
              {notes?.[0] && notes[0].id > seenNotes ? (
                <span className="absolute top-1.5 right-2 size-2 rounded-full bg-[#15803D]" />
              ) : null}
            </button>
            <button
              type="button"
              onClick={() => openTab("posts")}
              className={`relative h-9 rounded-full px-6 text-sm font-medium outline-none transition-all focus:outline-none ${
                tab === "posts"
                  ? "bg-[#FAF9F6] text-[#141413] shadow-[0_1px_3px_rgba(20,20,19,0.08)]"
                  : "text-[#6B665C] hover:text-[#141413]"
              }`}
            >
              动态
              {posts ? (
                <span className="ml-1.5 text-xs tabular-nums opacity-60">{posts.length}</span>
              ) : null}
              {posts?.[0] && posts[0].id > seenPosts ? (
                <span className="absolute top-1.5 right-2 size-2 rounded-full bg-[#15803D]" />
              ) : null}
            </button>
          </div>

          <div className="relative w-full max-w-[360px]">
            <svg
              viewBox="0 0 20 20"
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#9A9386]"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              aria-hidden="true"
            >
              <circle cx="9" cy="9" r="5.75" />
              <path d="M13.5 13.5L17 17" strokeLinecap="round" />
            </svg>
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => handleSearchChange(event.target.value)}
              placeholder="搜索笔记标题、动态关键词或标的代码..."
              aria-label="搜索笔记或动态"
              className="h-9 w-full rounded-full border border-[#E6E4DD] bg-[#FAF9F6] pr-8 pl-9 text-xs text-[#141413] shadow-[0_1px_2px_rgba(20,20,19,0.02)] outline-none transition-colors placeholder:text-[#9A9386] focus:border-[#15803D]/55"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => handleSearchChange("")}
                aria-label="清除搜索"
                className="absolute top-1/2 right-2.5 grid size-5 -translate-y-1/2 place-items-center rounded-full text-xs text-[#8C867A] hover:bg-black/[0.05] hover:text-[#141413]"
              >
                ×
              </button>
            ) : null}
          </div>
        </div>

        {error ? <p className="mt-6 text-center text-sm text-bad">{error}</p> : null}

        {tab === "notes" ? (
          <div className="mx-auto max-w-3xl space-y-4">
            {filteredNotes == null ? (
              [1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-36 animate-pulse rounded-2xl border border-[#E6E4DD] bg-[#FAF9F6]"
                />
              ))
            ) : filteredNotes.length === 0 ? (
              <div className="rounded-2xl border border-[#E6E4DD] bg-[#FAF9F6] px-6 py-14 text-center">
                <p className="font-display text-2xl text-[#141413]">
                  {needle ? "未找到匹配的笔记" : "还没有笔记"}
                </p>
                <p className="mt-2 text-sm text-[#8A8377]">
                  {needle
                    ? `没有包含「${searchQuery.trim()}」的笔记，试试其他关键词或标的代码。`
                    : "发布后的交易笔记会按时间顺序展示在这里。"}
                </p>
              </div>
            ) : (
              pagedNotes.map((note, index) => (
                <Link
                  key={note.id}
                  to="/notes/$id"
                  params={{ id: String(note.id) }}
                  className="group block"
                >
                  <article
                    className={`relative overflow-hidden rounded-2xl border border-[#E6E4DD] bg-[#FAF9F6] px-6 py-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#15803D]/45 hover:shadow-[0_10px_28px_rgba(20,20,19,0.05)] md:px-7 md:py-6 ${
                      index === 0 && !needle ? "shadow-[0_4px_18px_rgba(20,20,19,0.03)]" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 text-xs text-[#78716C]">
                      <div className="flex items-center gap-2.5">
                        <span className="font-medium tabular-nums text-[#57534E]">
                          {etDate(note.publishedAt)}
                        </span>
                        <span className="text-[#C8C4BA]" aria-hidden="true">·</span>
                        <span className="tabular-nums">{note.views} 次阅读</span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#15803D] opacity-85 transition-opacity group-hover:opacity-100">
                        阅读全文
                        <svg
                          viewBox="0 0 16 16"
                          className="size-3.5 transition-transform group-hover:translate-x-0.5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.6"
                        >
                          <path d="M3 8h10M9 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </span>
                    </div>

                    <h2 className="mt-3 text-lg font-semibold tracking-tight text-[#141413] transition-colors group-hover:text-[#15803D] md:text-xl">
                      {trimNoteListTitle(note.title)}
                    </h2>

                    <div
                      className="mt-2.5 line-clamp-2 text-[14.5px] leading-[1.75] tracking-[0.015em] text-[#57534E] [&_strong]:font-semibold [&_strong]:text-[#141413]"
                      dangerouslySetInnerHTML={{
                        __html: renderNotePreviewHtml(note.body, { maxChars: 190 }),
                      }}
                    />
                  </article>
                </Link>
              ))
            )}

            {filteredNotes != null && filteredNotes.length > NOTES_PER_PAGE ? (
              <div className="flex items-center justify-center gap-2 pt-4">
                <button
                  type="button"
                  disabled={notesPage <= 1}
                  onClick={() => setNotesPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-[#E6E4DD] bg-[#FAF9F6] px-3 py-1.5 text-sm text-[#57534E] transition-colors hover:border-[#15803D]/45 disabled:opacity-40"
                >
                  上一页
                </button>
                <span className="text-sm tabular-nums text-[#6B665C]">
                  {notesPage} / {noteTotalPages}
                </span>
                <button
                  type="button"
                  disabled={notesPage >= noteTotalPages}
                  onClick={() => setNotesPage((p) => p + 1)}
                  className="rounded-lg border border-[#E6E4DD] bg-[#FAF9F6] px-3 py-1.5 text-sm text-[#57534E] transition-colors hover:border-[#15803D]/45 disabled:opacity-40"
                >
                  下一页
                </button>
                <input
                  type="number"
                  min={1}
                  max={noteTotalPages}
                  value={notesJump}
                  onChange={(e) => setNotesJump(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      const n = Number(notesJump);
                      if (n >= 1 && n <= noteTotalPages) setNotesPage(n);
                      setNotesJump("");
                    }
                  }}
                  placeholder="跳转"
                  className="w-16 rounded-lg border border-[#E6E4DD] bg-[#FAF9F6] px-2 py-1.5 text-center text-sm text-[#57534E] outline-none focus:border-[#15803D]/45"
                />
              </div>
            ) : null}
          </div>
        ) : (
          /* Minimalist Compact Vertical Timeline Feed for Posts */
          <div className="mx-auto max-w-2xl">
            {filteredPosts == null ? (
              <div className="space-y-3 pl-6">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-20 animate-pulse rounded-xl border border-[#E6E4DD] bg-[#FAF9F6]"
                  />
                ))}
              </div>
            ) : filteredPosts.length === 0 ? (
              <div className="rounded-2xl border border-[#E6E4DD] bg-[#FAF9F6] px-6 py-14 text-center">
                <p className="font-display text-2xl text-[#141413]">
                  {needle ? "未找到匹配的动态" : "还没有动态"}
                </p>
                <p className="mt-2 text-sm text-[#8A8377]">
                  {needle
                    ? `没有包含「${searchQuery.trim()}」的动态，试试其他关键词或标的代码。`
                    : "市场短评与即时观点会显示在这里。"}
                </p>
              </div>
            ) : (
              <div className="relative pl-6">
                {/* Continuous 1px light-gray vertical timeline spine */}
                <span
                  className="absolute top-2 bottom-3 left-[6px] w-px bg-[#DDDAD1]"
                  aria-hidden="true"
                />

                <ul className="space-y-3.5">
                  {pagedPosts.map((post, idx) => {
                    const dateText = etDate(post.publishedAt);
                    const prevDateText = idx > 0 ? etDate(pagedPosts[idx - 1].publishedAt) : "";
                    const isNewDate = dateText !== prevDateText;

                    const { urls } = extractPostLinks(post.body);
                    const { author, bodyWithoutAuthor } = splitPostAuthorAndBody(post.body);
                    const postPreviewHtml = renderNotePreviewHtml(bodyWithoutAuthor, {
                      maxChars: 280,
                      stripUrls: true,
                    });

                    const quoteParsed = post.quote ? extractPostLinks(post.quote.body) : null;
                    const quoteSplit = post.quote ? splitPostAuthorAndBody(post.quote.body) : null;
                    const quotePreviewHtml =
                      quoteSplit
                        ? renderNotePreviewHtml(quoteSplit.bodyWithoutAuthor, {
                            maxChars: 150,
                            stripUrls: true,
                          })
                        : "";

                    return (
                      <li key={post.id} className="group relative">
                        {/* Timeline node dot */}
                        <span
                          className={`absolute rounded-full ring-4 ring-[#F4F3EF] transition-colors duration-200 ${
                            isNewDate
                              ? "top-[5px] left-[-22.5px] size-2.5 bg-[#15803D]"
                              : "top-[16px] left-[-21.5px] size-2 border border-[#B8B4AA] bg-[#F4F3EF] group-hover:border-[#15803D] group-hover:bg-[#15803D]"
                          }`}
                          aria-hidden="true"
                        />

                        {isNewDate ? (
                          <p className="mb-1.5 text-[11px] font-semibold tracking-wide tabular-nums text-[#78716C]">
                            {dateText}
                          </p>
                        ) : null}

                        <Link
                          to="/notes/posts/$id"
                          params={{ id: String(post.id) }}
                          className="block rounded-xl border border-[#E6E4DD] bg-[#FAF9F6] px-[18px] py-[14px] transition-all duration-200 hover:border-[#15803D]/45 hover:shadow-[0_6px_18px_rgba(20,20,19,0.04)]"
                        >
                          {/* Top Single Row: Source Account + Compact [X 原文 ↗] Pill */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold tracking-tight text-[#57534E] group-hover:text-[#141413]">
                              {author}
                            </span>
                            <CompactSourceLinkPills urls={urls} />
                          </div>

                          {/* Tight Natural Body Content (Supports <mark> highlights & bold) */}
                          {postPreviewHtml ? (
                            <div
                              className="mt-1.5 line-clamp-3 text-[14.5px] leading-[1.7] tracking-[0.015em] text-[#292524] [&_strong]:font-semibold [&_strong]:text-[#141413]"
                              dangerouslySetInnerHTML={{ __html: postPreviewHtml }}
                            />
                          ) : null}

                          {/* Compact Nested Quote (if any) */}
                          {quoteParsed && (quotePreviewHtml || quoteParsed.urls.length > 0) ? (
                            <div className="mt-2.5 rounded-lg border-l-2 border-[#15803D]/60 bg-[#F4F3EF]/85 px-3 py-2">
                              {quotePreviewHtml ? (
                                <div
                                  className="line-clamp-2 text-xs leading-5 text-[#57534E] [&_strong]:font-semibold [&_strong]:text-[#141413]"
                                  dangerouslySetInnerHTML={{ __html: quotePreviewHtml }}
                                />
                              ) : null}
                              {quoteParsed.urls.length > 0 ? (
                                <div className="mt-1.5">
                                  <CompactSourceLinkPills urls={quoteParsed.urls} />
                                </div>
                              ) : null}
                            </div>
                          ) : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {filteredPosts != null && filteredPosts.length > POSTS_PER_PAGE ? (
              <div className="flex items-center justify-center gap-2 pt-6">
                <button
                  type="button"
                  disabled={postsPage <= 1}
                  onClick={() => setPostsPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-[#E6E4DD] bg-[#FAF9F6] px-3 py-1.5 text-sm text-[#57534E] transition-colors hover:border-[#15803D]/45 disabled:opacity-40"
                >
                  上一页
                </button>
                <span className="text-sm tabular-nums text-[#6B665C]">
                  {postsPage} / {postTotalPages}
                </span>
                <button
                  type="button"
                  disabled={postsPage >= postTotalPages}
                  onClick={() => setPostsPage((p) => p + 1)}
                  className="rounded-lg border border-[#E6E4DD] bg-[#FAF9F6] px-3 py-1.5 text-sm text-[#57534E] transition-colors hover:border-[#15803D]/45 disabled:opacity-40"
                >
                  下一页
                </button>
                <input
                  type="number"
                  min={1}
                  max={postTotalPages}
                  value={postsJump}
                  onChange={(e) => setPostsJump(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      const n = Number(postsJump);
                      if (n >= 1 && n <= postTotalPages) setPostsPage(n);
                      setPostsJump("");
                    }
                  }}
                  placeholder="跳转"
                  className="w-16 rounded-lg border border-[#E6E4DD] bg-[#FAF9F6] px-2 py-1.5 text-center text-sm text-[#57534E] outline-none focus:border-[#15803D]/45"
                />
              </div>
            ) : null}
          </div>
        )}
      </div>
    </main>
  );
}
