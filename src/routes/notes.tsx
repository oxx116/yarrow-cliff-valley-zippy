import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { loadBrief } from "@/lib/access";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { listNotes, listPosts, type Note, type Post } from "@/lib/notes";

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
  return text.replace(/<[^>]+>/g, "").replace(/[#>*_`\-!\[\]]/g, "").replace(/!\[[^\]]*\]\([^)]*\)/g, "").trim();
}

function shortUrl(url: string) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    const name = host.split(".")[0] || host;
    return name.slice(0, 10);
  } catch {
    return url.slice(0, 10);
  }
}

function sourceLogo(url: string) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    if (host === "x.com" || host === "twitter.com") {
      return (
        <svg viewBox="0 0 24 24" className="inline size-3.5 align-[-2px]" aria-hidden="true">
          <path fill="currentColor" d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.727-8.835L1.254 2.25H8.08l4.253 5.622L18.244 2.25zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    }
    return <img src={`https://www.google.com/s2/favicons?domain=${host}&sz=32`} alt="" className="inline size-3.5 rounded-sm align-[-2px]" />;
  } catch {
    return null;
  }
}

function RichText({ text, limit }: { text: string; limit?: number }) {
  const cleaned = plain(text);
  const shown = limit ? cleaned.slice(0, limit) : cleaned;
  const parts = shown.split(/(https?:\/\/[^\s]+)/g);
  return (
    <>
      {parts.map((part, index) =>
        /^https?:\/\//.test(part) ? (
          <a key={index} href={part} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()} className="inline-flex items-center gap-1 text-[#2563eb] underline">
            {sourceLogo(part)}
            {shortUrl(part)}
          </a>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
      {limit && cleaned.length > limit ? "…" : null}
    </>
  );
}

function NotesPage() {
  const { user, isPending } = useCurrentUserState();
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [tab, setTab] = useState<"notes" | "posts">("notes");
  const [seenNotes, setSeenNotes] = useState(0);
  const [seenPosts, setSeenPosts] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    let alive = true;
    loadBrief(user.id)
      .then(() => Promise.all([listNotes(), listPosts({ data: { limit: 10 } })]))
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

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#f8f7f4] to-[#efece6]">
      <div className="mx-auto max-w-6xl px-5 py-12 md:py-16">
        <header className="mb-10 text-center">
          <h1 className="font-display text-4xl tracking-tight text-ink md:text-5xl">Lei Notes</h1>
          <p className="mt-3 text-base text-[#6b7280]">交易笔记 · 市场观察</p>
          <div className="mx-auto mt-4 h-px w-16 bg-gradient-to-r from-transparent via-[#3d6f8f] to-transparent" />
        </header>
        <div className="mb-8 flex justify-center gap-2">
          <button
            type="button"
            onClick={() => openTab("notes")}
            className={`relative h-10 rounded-full px-6 text-sm font-medium ${tab === "notes" ? "bg-ink text-white" : "bg-white text-ink"}`}
          >
            笔记
            {notes?.[0] && notes[0].id > seenNotes ? <span className="absolute -right-1 -top-1 size-2.5 rounded-full bg-[#f6465d]" /> : null}
          </button>
          <button
            type="button"
            onClick={() => openTab("posts")}
            className={`relative h-10 rounded-full px-6 text-sm font-medium ${tab === "posts" ? "bg-ink text-white" : "bg-white text-ink"}`}
          >
            动态
            {posts?.[0] && posts[0].id > seenPosts ? <span className="absolute -right-1 -top-1 size-2.5 rounded-full bg-[#f6465d]" /> : null}
          </button>
        </div>

        {error ? <p className="mt-6 text-center text-sm text-bad">{error}</p> : null}

        {tab === "notes" ? (
          <div className="mx-auto max-w-3xl space-y-6">
            {notes == null ? (
              [1, 2, 3].map((i) => <div key={i} className="h-40 animate-pulse rounded-3xl bg-white/60" />)
            ) : notes.length === 0 ? (
              <p className="mt-16 text-center text-[#6b7280]">还没有笔记</p>
            ) : (
              [...notes].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, 10).map((note, index) => (
                <Link key={note.id} to="/notes/$id" params={{ id: String(note.id) }} className="group block">
                  <article className={`relative overflow-hidden rounded-3xl border border-black/[0.04] bg-white p-6 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg md:p-8 ${index === 0 ? "bg-gradient-to-br from-white to-[#f8fafb]" : ""}`}>
                    <div className="relative">
                      <div className="flex items-center gap-3 text-xs text-[#9ca3af]">
                        <span className="rounded-full bg-[#f3f4f6] px-2.5 py-1 font-medium">{etDate(note.publishedAt)}</span>
                        <span>{note.views} 次阅读</span>
                      </div>
                      <h2 className="mt-4 text-xl font-semibold tracking-tight text-ink transition-colors group-hover:text-[#3d6f8f] md:text-2xl">{note.title}</h2>
                      <p className="mt-3 line-clamp-2 text-[15px] leading-7 text-[#6b7280]">{plain(note.body).slice(0, 180)}</p>
                      <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-[#3d6f8f]">
                        阅读全文
                        <svg viewBox="0 0 16 16" className="size-4 transition-transform group-hover:translate-x-1" fill="none" stroke="currentColor" strokeWidth="1.5">
                          <path d="M3 8h10M9 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </span>
                    </div>
                  </article>
                </Link>
              ))
            )}
            {notes != null && notes.length > 10 ? (
              <Link to="/notes/all" className="block py-3 text-center text-sm font-medium text-[#3d6f8f]">查看更多</Link>
            ) : null}
          </div>
        ) : (
          <div className="mx-auto max-w-2xl space-y-3">
            {posts == null ? (
              [1, 2, 3].map((i) => <div key={i} className="h-24 animate-pulse rounded-3xl bg-white/60" />)
            ) : posts.length === 0 ? (
              <p className="mt-16 text-center text-[#6b7280]">还没有动态</p>
            ) : (
              [...posts].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).map((post) => (
                <Link key={post.id} to="/notes/posts/$id" params={{ id: String(post.id) }} className="block rounded-3xl border border-black/[0.04] bg-white p-5 shadow-sm transition-colors hover:bg-[#f8fafb]">
                  <p className="text-xs text-[#9ca3af]">{etDate(post.publishedAt)}</p>
                  <p className="mt-2 text-[15px] leading-7 text-ink">
                    <RichText text={post.body} limit={40} />
                  </p>
                  {post.quote ? (
                    <div className="mt-3 rounded-2xl border border-black/10 px-3 py-2 text-sm leading-6 text-[#6b7280]">
                      <RichText text={post.quote.body} />
                    </div>
                  ) : null}
                </Link>
              ))
            )}
          </div>
        )}
      </div>
    </main>
  );
}