import { useEffect, useState } from "react";
import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { marked } from "marked";
import { loadBrief } from "@/lib/access";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { getPost, type Post } from "@/lib/notes";

export const Route = createFileRoute("/notes_/posts/$id")({ component: PostPage });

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

function decorateLinks(html: string) {
  const linked = html.replace(/(^|[^"'>])(https?:\/\/[^\s<]+)/g, (_match, prefix, url) => {
    return `${prefix}<a href="${url}">${url}</a>`;
  });
  return linked.replace(/<a\s+href="(https?:\/\/[^"]+)"[^>]*>([^<]*)<\/a>/g, (_match, href) => {
    try {
      const host = new URL(href).hostname.replace(/^www\./, "");
      const name = (host.split(".")[0] || host).slice(0, 10);
      const logo = host === "x.com" || host === "twitter.com"
        ? `<svg viewBox="0 0 24 24" style="display:inline;width:14px;height:14px;vertical-align:-2px;margin-right:3px"><path fill="currentColor" d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.727-8.835L1.254 2.25H8.08l4.253 5.622L18.244 2.25zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>`
        : `<img src="https://www.google.com/s2/favicons?domain=${host}&sz=32" style="display:inline;width:14px;height:14px;border-radius:2px;vertical-align:-2px;margin-right:3px" alt="" />`;
      return `<a href="${href}" target="_blank" rel="noreferrer" style="color:#2563eb;text-decoration:underline">${logo}${name}</a>`;
    } catch {
      return _match;
    }
  });
}

function PostPage() {
  const { id } = useParams({ from: "/notes_/posts/$id" });
  const { user, isPending } = useCurrentUserState();
  const [post, setPost] = useState<Post | null | undefined>(undefined);
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState("");

  useEffect(() => {
    if (!user) return;
    let alive = true;
    loadBrief(user.id)
      .then(() => getPost({ data: { id: Number(id) } }))
      .then((row) => {
        if (alive) setPost(row);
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
    <main className="min-h-screen bg-gradient-to-b from-[#f8f7f4] via-[#f4f3ef] to-[#efece6]">
      <div className="mx-auto max-w-3xl px-5 py-10 md:py-14">
        <Link to="/notes" className="inline-flex items-center gap-1 text-sm text-[#6b7280] transition-colors hover:text-[#3d6f8f]">
          <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M13 8H3M7 4l-4 4 4 4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          返回 Lei Notes
        </Link>
        {error ? <p className="mt-6 text-sm text-bad">{error}</p> : null}
        {post === undefined ? (
          <div className="mt-8 h-64 animate-pulse rounded-3xl bg-white/60" />
        ) : post == null ? (
          <p className="mt-16 text-center text-[#6b7280]">动态不存在</p>
        ) : (
          <>
            <article
              className="mt-6 rounded-3xl border border-black/[0.04] bg-white px-6 py-8 shadow-sm md:px-10"
              onClick={(event) => {
                const target = event.target as HTMLElement;
                if (target.tagName === "IMG") setZoom((target as HTMLImageElement).src);
              }}
            >
              <p className="text-xs text-[#9ca3af]">{etDate(post.publishedAt)} · {post.views} 次阅读</p>
              <div
                className="note-md mt-4 text-base text-[#374151] [&_a]:text-[#2563eb] [&_a]:underline [&_img]:cursor-zoom-in"
                style={{ lineHeight: 1.8 }}
                dangerouslySetInnerHTML={{ __html: decorateLinks(marked.parse(post.body, { async: false }) as string) }}
              />
              {post.quote ? (
                <Link
                  to="/notes/posts/$id"
                  params={{ id: String(post.quote.id) }}
                  className="mt-4 block rounded-2xl border border-black/10 px-4 py-3"
                >
                  <p className="text-xs text-[#9ca3af]">{etDate(post.quote.publishedAt)}</p>
                  <p className="mt-1 text-sm leading-6 text-ink">{post.quote.body}</p>
                </Link>
              ) : null}
            </article>
            {zoom ? (
              <button type="button" onClick={() => setZoom("")} className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6">
                <img src={zoom} alt="" className="max-h-full max-w-full rounded-xl" />
              </button>
            ) : null}
          </>
        )}
      </div>
    </main>
  );
}
