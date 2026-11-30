import { useEffect, useState } from "react";
import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { marked } from "marked";
import { loadBrief } from "@/lib/access";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { getNote, listNotes, type Note } from "@/lib/notes";
import { cleanNoteTitle } from "@/components/source-link-button";

export const Route = createFileRoute("/notes_/$id")({ component: NotePage });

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

function NotePage() {
  const { id } = useParams({ from: "/notes_/$id" });
  const { user, isPending } = useCurrentUserState();
  const [note, setNote] = useState<Note | null | undefined>(undefined);
  const [others, setOthers] = useState<Note[]>([]);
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
        setOthers(all.filter((item) => item.id !== Number(id)).slice(0, 4));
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
      <main className="mx-auto max-w-3xl px-5 py-16">
        <div className="h-10 w-40 rounded-full bg-surface" />
      </main>
    );
  }
  if (!user) return <RedirectToSignIn />;

  return (
    <main className="min-h-[calc(100vh-8rem)] bg-[#FAF9F5]">
      <div className="mx-auto max-w-5xl px-5 py-10 md:py-14">
        <Link
          to="/notes"
          className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E1D6] bg-white px-3.5 py-1.5 text-xs font-medium text-[#6B665C] transition-colors hover:border-[#D97757]/55 hover:text-[#C6613F]"
        >
          <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M13 8H3M7 4l-4 4 4 4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          返回 Lei Notes
        </Link>

        {error ? <p className="mt-6 text-sm text-bad">{error}</p> : null}

        {note === undefined ? (
          <div className="mt-8 h-96 animate-pulse rounded-2xl border border-[#E6E1D6] bg-white/80" />
        ) : note == null ? (
          <p className="mt-16 text-center text-[#6B665C]">笔记不存在</p>
        ) : (
          <>
            <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_280px]">
              <article
                className="relative overflow-hidden rounded-2xl border border-[#E6E1D6] bg-white shadow-[0_4px_20px_rgba(20,20,19,0.03)]"
                onClick={(event) => {
                  const target = event.target as HTMLElement;
                  if (target.tagName === "IMG") setZoom((target as HTMLImageElement).src);
                }}
              >
                <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#D97757] via-[#E5A087] to-[#D97757]" />
                <div className="px-6 py-8 md:px-10 md:py-10">
                  <div className="flex items-center gap-3 text-xs text-[#8A8377]">
                    <span className="rounded-full bg-[#F5F2EB] px-3 py-1 font-medium text-[#6B665C]">
                      {etDate(note.publishedAt)}
                    </span>
                    <span className="tabular-nums">{note.views} 次阅读</span>
                  </div>
                  <h1 className="mt-5 text-2xl font-semibold tracking-tight text-[#141413] md:text-3xl lg:text-4xl">
                    {cleanNoteTitle(note.title)}
                  </h1>
                  <div className="mt-6 h-px bg-gradient-to-r from-[#E6E1D6] via-[#E6E1D6] to-transparent" />
                  <div
                    className="note-md mt-8 max-w-none text-base text-[#2C2A27] [&_a]:text-[#C6613F] [&_a]:underline [&_img]:cursor-zoom-in"
                    style={{ lineHeight: 1.85 }}
                    dangerouslySetInnerHTML={{ __html: marked.parse(note.body, { async: false }) as string }}
                  />
                </div>
              </article>

              {others.length > 0 ? (
                <aside className="lg:sticky lg:top-24 lg:self-start">
                  <p className="mb-3.5 text-xs font-semibold tracking-wide text-[#8A8377]">更多笔记</p>
                  <div className="space-y-3">
                    {others.map((item) => (
                      <Link
                        key={item.id}
                        to="/notes/$id"
                        params={{ id: String(item.id) }}
                        className="group block rounded-2xl border border-[#E6E1D6] bg-white p-4 transition-all hover:border-[#D97757]/55 hover:shadow-[0_8px_20px_rgba(20,20,19,0.05)]"
                      >
                        <p className="text-sm font-medium text-[#141413] transition-colors group-hover:text-[#C6613F]">
                          {cleanNoteTitle(item.title)}
                        </p>
                        <p className="mt-1.5 text-xs text-[#8A8377]">{etDate(item.publishedAt)}</p>
                      </Link>
                    ))}
                  </div>
                </aside>
              ) : null}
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
