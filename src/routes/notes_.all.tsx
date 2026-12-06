import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { loadBrief } from "@/lib/access";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { listNotes, type Note } from "@/lib/notes";
import { useScrollRestore, useSmartBack } from "@/lib/scroll-restoration";
import { cleanNoteTitle } from "@/components/source-link-button";

export const Route = createFileRoute("/notes_/all")({ component: AllNotesPage });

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

function AllNotesPage() {
  const goBack = useSmartBack("/notes");
  const { user, isPending } = useCurrentUserState();
  const [notes, setNotes] = useState<Note[] | null>(null);

  useScrollRestore(notes !== null);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    loadBrief(user.id)
      .then(() => listNotes())
      .then((rows) => {
        if (alive) setNotes(rows);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [user]);

  if (isPending) return <main className="mx-auto max-w-3xl px-5 py-16" />;
  if (!user) return <RedirectToSignIn />;

  return (
    <main className="min-h-[calc(100vh-8rem)] bg-[#FAF9F5]">
      <div className="mx-auto max-w-3xl px-5 py-10 md:py-14">
        <button
          type="button"
          onClick={goBack}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E4DD] bg-[#FAF9F6] px-3.5 py-1.5 text-xs font-medium text-[#6B665C] outline-none transition-colors hover:border-[#15803D]/45 hover:text-[#141413] focus:outline-none"
        >
          ← 返回 Lei Notes
        </button>
        <h1 className="mt-5 font-display text-3xl font-medium text-[#141413] sm:text-4xl">全部笔记</h1>
        <div className="mt-6 space-y-3">
          {[...(notes ?? [])]
            .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
            .map((note) => (
              <Link
                key={note.id}
                to="/notes/$id"
                params={{ id: String(note.id) }}
                className="group block rounded-2xl border border-[#E6E1D6] bg-white p-4 transition-all hover:border-[#D97757]/55 hover:shadow-[0_8px_20px_rgba(20,20,19,0.05)]"
              >
                <p className="font-medium text-[#141413] transition-colors group-hover:text-[#C6613F]">
                  {cleanNoteTitle(note.title)}
                </p>
                <p className="mt-1.5 text-xs tabular-nums text-[#8A8377]">
                  {etDate(note.publishedAt)} · {note.views} 次阅读
                </p>
              </Link>
            ))}
        </div>
      </div>
    </main>
  );
}
