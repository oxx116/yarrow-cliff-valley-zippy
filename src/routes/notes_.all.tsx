import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { loadBrief } from "@/lib/access";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { listNotes, type Note } from "@/lib/notes";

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
  const { user, isPending } = useCurrentUserState();
  const [notes, setNotes] = useState<Note[] | null>(null);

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
    <main className="min-h-screen bg-gradient-to-b from-[#f8f7f4] to-[#efece6]">
      <div className="mx-auto max-w-3xl px-5 py-10">
        <Link to="/notes" className="text-sm text-[#6b7280]">
          返回 Lei Notes
        </Link>
        <h1 className="mt-4 text-3xl font-semibold text-ink">全部笔记</h1>
        <div className="mt-6 space-y-3">
          {[...notes].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).map((note) => (
            <Link key={note.id} to="/notes/$id" params={{ id: String(note.id) }} className="block rounded-2xl bg-white p-4 shadow-sm">
              <p className="font-medium text-ink">{note.title}</p>
              <p className="mt-1 text-xs text-[#9ca3af]">{etDate(note.publishedAt)} · {note.views} 次阅读</p>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
