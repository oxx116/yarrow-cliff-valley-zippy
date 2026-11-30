import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { loadBrief } from "@/lib/access";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { listNotes, listPosts, type Note, type Post } from "@/lib/notes";
import { cleanNoteTitle, extractPostLinks, SourceLinkButtons } from "@/components/source-link-button";

export const Route = createFileRoute("/notes")({ component: NotesPage });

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

function plain(text: string) {
  return text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/[#>*_`\-!\[\]]/g, "")
    .trim();
}

function NotesPage() {
  const { user, isPending } = useCurrentUserState();
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [tab, setTab] = useState<"notes" | "posts">("notes");
  const [notesPage, setNotesPage] = useState(1);
  const [postsPage, setPostsPage] = useState(1);
  const [notesJump, setNotesJump] = useState("");
  const [postsJump, setPostsJump] = useState("");
  const [seenNotes, setSeenNotes] = useState(0);
  const [seenPosts, setSeenPosts] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    let alive = true;
    loadBrief(user.id)
      .then(() => Promise.all([listNotes(), listPosts({ data: { limit: 100 } })]))
      .then(([noteRows, postRows]) => {
        if (!alive) return;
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

  if (isPending) {
    return (
      <main className="mx-auto max-w-4xl px-5 py-16">
        <div className="h-10 w-40 rounded-full bg-surface" />
      </main>
    );
  }
  if (!user) return <RedirectToSignIn />;

  const sortedNotes = notes ? [...notes].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)) : null;
  const sortedPosts = posts ? [...posts].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)) : null;

  return (
    <main className="min-h-[calc(100vh-8rem)] bg-[#FAF9F5]">
      <div className="mx-auto max-w-5xl px-5 py-12 md:py-16">
        <header className="mb-9 text-center">
          <h1 className="font-display text-4xl font-medium tracking-tight text-[#141413] md:text-5xl">Lei Notes</h1>
          <p className="mt-2.5 text-sm text-[#6B665C]">交易笔记 · 市场观察</p>
          <div className="mx-auto mt-4 h-px w-14 bg-gradient-to-r from-transparent via-[#D97757]/70 to-transparent" />
        </header>

        <div className="mb-8 flex justify-center">
          <div className="inline-flex items-center rounded-full border border-[#E6E1D6] bg-[#F2EFE8] p-1">
            <button
              type="button"
              onClick={() => openTab("notes")}
              className={`relative h-9 rounded-full px-6 text-sm font-medium transition-all ${
                tab === "notes"
                  ? "bg-white text-[#141413] shadow-[0_1px_3px_rgba(20,20,19,0.08)]"
                  : "text-[#6B665C] hover:text-[#141413]"
              }`}
            >
              笔记{notes ? <span className="ml-1.5 text-xs tabular-nums opacity-60">{notes.length}</span> : null}
              {notes?.[0] && notes[0].id > seenNotes ? (
                <span className="absolute top-1.5 right-2 size-2 rounded-full bg-[#D97757]" />
              ) : null}
            </button>
            <button
              type="button"
              onClick={() => openTab("posts")}
              className={`relative h-9 rounded-full px-6 text-sm font-medium transition-all ${
                tab === "posts"
                  ? "bg-white text-[#141413] shadow-[0_1px_3px_rgba(20,20,19,0.08)]"
                  : "text-[#6B665C] hover:text-[#141413]"
              }`}
            >
              动态{posts ? <span className="ml-1.5 text-xs tabular-nums opacity-60">{posts.length}</span> : null}
              {posts?.[0] && posts[0].id > seenPosts ? (
                <span className="absolute top-1.5 right-2 size-2 rounded-full bg-[#D97757]" />
              ) : null}
            </button>
          </div>
        </div>

        {error ? <p className="mt-6 text-center text-sm text-bad">{error}</p> : null}

        {tab === "notes" ? (
          <div className="mx-auto max-w-3xl space-y-5">
            {sortedNotes == null ? (
              [1, 2, 3].map((i) => (
                <div key={i} className="h-40 animate-pulse rounded-2xl border border-[#E6E1D6] bg-white/80" />
              ))
            ) : sortedNotes.length === 0 ? (
              <div className="rounded-2xl border border-[#E6E1D6] bg-white px-6 py-14 text-center">
                <p className="font-display text-2xl text-[#141413]">还没有笔记</p>
                <p className="mt-2 text-sm text-[#8A8377]">发布后的交易笔记会按时间顺序展示在这里。</p>
              </div>
            ) : (
              sortedNotes.slice((notesPage - 1) * 5, notesPage * 5).map((note, index) => (
                <Link key={note.id} to="/notes/$id" params={{ id: String(note.id) }} className="group block">
                  <article
                    className={`relative overflow-hidden rounded-2xl border border-[#E6E1D6] bg-white p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D97757]/55 hover:shadow-[0_12px_30px_rgba(20,20,19,0.06)] md:p-8 ${
                      index === 0 ? "shadow-[0_4px_20px_rgba(20,20,19,0.04)]" : ""
                    }`}
                  >
                    <div className="flex items-center gap-3 text-xs text-[#8A8377]">
                      <span className="rounded-full bg-[#F5F2EB] px-2.5 py-1 font-medium text-[#6B665C]">
                        {etDate(note.publishedAt)}
                      </span>
                      <span className="tabular-nums">{note.views} 次阅读</span>
                    </div>
                    <h2 className="mt-4 text-xl font-semibold tracking-tight text-[#141413] transition-colors group-hover:text-[#C6613F] md:text-2xl">
                      {cleanNoteTitle(note.title)}
                    </h2>
                    <p className="mt-3 line-clamp-2 text-[15px] leading-7 text-[#6B665C]">
                      {plain(note.body).slice(0, 180)}
                    </p>
                    <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-[#C6613F]">
                      阅读全文
                      <svg
                        viewBox="0 0 16 16"
                        className="size-4 transition-transform group-hover:translate-x-1"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                      >
                        <path d="M3 8h10M9 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </span>
                  </article>
                </Link>
              ))
            )}
            {sortedNotes != null && sortedNotes.length > 5 ? (
              <div className="flex items-center justify-center gap-2 pt-4">
                <button
                  type="button"
                  disabled={notesPage <= 1}
                  onClick={() => setNotesPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-[#E6E1D6] bg-white px-3 py-1.5 text-sm text-[#6B665C] disabled:opacity-40"
                >
                  上一页
                </button>
                <span className="text-sm tabular-nums text-[#6B665C]">
                  {notesPage} / {Math.ceil(sortedNotes.length / 5)}
                </span>
                <button
                  type="button"
                  disabled={notesPage >= Math.ceil(sortedNotes.length / 5)}
                  onClick={() => setNotesPage((p) => p + 1)}
                  className="rounded-lg border border-[#E6E1D6] bg-white px-3 py-1.5 text-sm text-[#6B665C] disabled:opacity-40"
                >
                  下一页
                </button>
                <input
                  type="number"
                  min={1}
                  max={Math.ceil(sortedNotes.length / 5)}
                  value={notesJump}
                  onChange={(e) => setNotesJump(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      const n = Number(notesJump);
                      const max = Math.ceil(sortedNotes.length / 5);
                      if (n >= 1 && n <= max) setNotesPage(n);
                      setNotesJump("");
                    }
                  }}
                  placeholder="跳转"
                  className="w-16 rounded-lg border border-[#E6E1D6] bg-white px-2 py-1.5 text-center text-sm text-[#6B665C] outline-none"
                />
              </div>
            ) : null}
          </div>
        ) : (
          <div className="mx-auto max-w-2xl space-y-3.5">
            {sortedPosts == null ? (
              [1, 2, 3].map((i) => (
                <div key={i} className="h-28 animate-pulse rounded-2xl border border-[#E6E1D6] bg-white/80" />
              ))
            ) : sortedPosts.length === 0 ? (
              <div className="rounded-2xl border border-[#E6E1D6] bg-white px-6 py-14 text-center">
                <p className="font-display text-2xl text-[#141413]">还没有动态</p>
                <p className="mt-2 text-sm text-[#8A8377]">市场短评与即时观点会显示在这里。</p>
              </div>
            ) : (
              sortedPosts.slice((postsPage - 1) * 5, postsPage * 5).map((post) => {
                const { cleanText, urls } = extractPostLinks(post.body);
                const quoteParsed = post.quote ? extractPostLinks(post.quote.body) : null;
                return (
                  <Link
                    key={post.id}
                    to="/notes/posts/$id"
                    params={{ id: String(post.id) }}
                    className="group block rounded-2xl border border-[#E6E1D6] bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D97757]/55 hover:shadow-[0_10px_26px_rgba(20,20,19,0.05)]"
                  >
                    <p className="text-xs font-medium text-[#8A8377]">{etDate(post.publishedAt)}</p>
                    {cleanText ? (
                      <p className="mt-2 line-clamp-3 whitespace-pre-line text-[15px] leading-7 text-[#141413]">
                        {cleanText}
                      </p>
                    ) : null}
                    <SourceLinkButtons urls={urls} compact />
                    {quoteParsed ? (
                      <div className="mt-3 rounded-xl border border-[#E6E1D6] bg-[#FAF9F5] px-3.5 py-2.5">
                        {quoteParsed.cleanText ? (
                          <p className="line-clamp-2 text-sm leading-6 text-[#6B665C]">{quoteParsed.cleanText}</p>
                        ) : null}
                        <SourceLinkButtons urls={quoteParsed.urls} compact />
                      </div>
                    ) : null}
                  </Link>
                );
              })
            )}
            {sortedPosts != null && sortedPosts.length > 5 ? (
              <div className="flex items-center justify-center gap-2 pt-4">
                <button
                  type="button"
                  disabled={postsPage <= 1}
                  onClick={() => setPostsPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-[#E6E1D6] bg-white px-3 py-1.5 text-sm text-[#6B665C] disabled:opacity-40"
                >
                  上一页
                </button>
                <span className="text-sm tabular-nums text-[#6B665C]">
                  {postsPage} / {Math.ceil(sortedPosts.length / 5)}
                </span>
                <button
                  type="button"
                  disabled={postsPage >= Math.ceil(sortedPosts.length / 5)}
                  onClick={() => setPostsPage((p) => p + 1)}
                  className="rounded-lg border border-[#E6E1D6] bg-white px-3 py-1.5 text-sm text-[#6B665C] disabled:opacity-40"
                >
                  下一页
                </button>
                <input
                  type="number"
                  min={1}
                  max={Math.ceil(sortedPosts.length / 5)}
                  value={postsJump}
                  onChange={(e) => setPostsJump(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      const n = Number(postsJump);
                      const max = Math.ceil(sortedPosts.length / 5);
                      if (n >= 1 && n <= max) setPostsPage(n);
                      setPostsJump("");
                    }
                  }}
                  placeholder="跳转"
                  className="w-16 rounded-lg border border-[#E6E1D6] bg-white px-2 py-1.5 text-center text-sm text-[#6B665C] outline-none"
                />
              </div>
            ) : null}
          </div>
        )}
      </div>
    </main>
  );
}
