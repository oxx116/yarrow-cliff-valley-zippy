import { useEffect, useState } from "react";
import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { loadBrief } from "@/lib/access";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { renderNoteMarkdownHtml, renderNotePreviewHtml } from "@/lib/note-highlight";
import { getPost, type Post } from "@/lib/notes";
import { useSmartBack } from "@/lib/scroll-restoration";
import { extractPostLinks, SourceLinkButtons, stripUrlsFromHtml } from "@/components/source-link-button";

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

function PostPage() {
  const { id } = useParams({ from: "/notes_/posts/$id" });
  const goBack = useSmartBack("/notes?tab=posts");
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

  const parsedPost = post ? stripUrlsFromHtml(renderNoteMarkdownHtml(post.body)) : null;
  const parsedQuote = post?.quote ? extractPostLinks(post.quote.body) : null;
  const quoteHtml =
    post?.quote && parsedQuote?.cleanText
      ? renderNotePreviewHtml(post.quote.body, { maxChars: 240, stripUrls: true })
      : "";

  return (
    <main className="min-h-[calc(100vh-8rem)] bg-[#FAF9F5]">
      <div className="mx-auto max-w-3xl px-5 py-10 md:py-14">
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
        {post === undefined ? (
          <div className="mt-8 h-64 animate-pulse rounded-2xl border border-[#E6E1D6] bg-white/80" />
        ) : post == null ? (
          <p className="mt-16 text-center text-[#6B665C]">动态不存在</p>
        ) : (
          <>
            <article
              className="mt-6 rounded-2xl border border-[#E6E1D6] bg-white px-6 py-8 shadow-[0_4px_20px_rgba(20,20,19,0.03)] md:px-10"
              onClick={(event) => {
                const target = event.target as HTMLElement;
                if (target.tagName === "IMG") setZoom((target as HTMLImageElement).src);
              }}
            >
              <div className="flex items-center gap-3 text-xs text-[#8A8377]">
                <span className="rounded-full bg-[#F5F2EB] px-2.5 py-1 font-medium text-[#6B665C]">
                  {etDate(post.publishedAt)}
                </span>
                <span className="tabular-nums">{post.views} 次阅读</span>
              </div>
              {parsedPost?.cleanHtml ? (
                <div
                  className="note-md mt-5 text-[#2C2A27] [&_a]:text-[#C6613F] [&_a]:underline [&_img]:cursor-zoom-in"
                  dangerouslySetInnerHTML={{ __html: parsedPost.cleanHtml }}
                />
              ) : null}
              {parsedPost ? <SourceLinkButtons urls={parsedPost.urls} /> : null}
              {post.quote && parsedQuote ? (
                <Link
                  to="/notes/posts/$id"
                  params={{ id: String(post.quote.id) }}
                  className="mt-5 block rounded-xl border border-[#E6E1D6] bg-[#FAF9F5] px-4 py-3.5 transition-colors hover:border-[#D97757]/55"
                >
                  <p className="text-xs text-[#8A8377]">{etDate(post.quote.publishedAt)}</p>
                  {quoteHtml ? (
                    <div
                      className="mt-1.5 text-sm leading-6 text-[#141413] [&_strong]:font-semibold"
                      dangerouslySetInnerHTML={{ __html: quoteHtml }}
                    />
                  ) : null}
                  <SourceLinkButtons urls={parsedQuote.urls} compact />
                </Link>
              ) : null}
            </article>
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
