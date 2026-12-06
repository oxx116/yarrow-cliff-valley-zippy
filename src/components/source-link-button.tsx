import type { MouseEvent } from "react";

const URL_REGEX = /https?:\/\/[^\s<>"'）)》】\]，。,；;]+/g;

export function cleanNoteTitle(title: string) {
  return title.replace(/^\s*#+\s*/, "").trim();
}

export function extractPostLinks(raw: string): { cleanText: string; urls: string[] } {
  const withoutTags = raw
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, "$1 $2")
    .replace(/<[^>]+>/g, "");

  const seen = new Set<string>();
  const urls: string[] = [];
  const stripped = withoutTags.replace(URL_REGEX, (match) => {
    const clean = match.replace(/[.,;:!?]+$/, "");
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      urls.push(clean);
    }
    return "";
  });

  const cleanText = stripped
    .replace(/[#>*_`]/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { cleanText, urls };
}

export function stripUrlsFromHtml(html: string): { cleanHtml: string; urls: string[] } {
  const seen = new Set<string>();
  const urls: string[] = [];
  const addUrl = (raw: string) => {
    const clean = raw.replace(/[.,;:!?]+$/, "");
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      urls.push(clean);
    }
  };

  // Remove <a> tags whose href is an external http(s) URL and collect their URLs
  let next = html.replace(/<a\s+[^>]*href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, href: string, inner: string) => {
    addUrl(href);
    const trimmedInner = inner.replace(/<[^>]+>/g, "").trim();
    // If anchor text is just the URL itself, strip completely; otherwise keep non-URL text
    if (!trimmedInner || /^https?:\/\//i.test(trimmedInner)) return "";
    return trimmedInner;
  });

  // Remove any remaining bare http(s) URLs in text nodes
  next = next.replace(/(^|[^"'>=])(https?:\/\/[^\s<>"'）)》】\]，。,；;]+)/g, (_m, prefix: string, url: string) => {
    addUrl(url);
    return prefix;
  });

  // Clean up empty paragraphs left behind after stripping bare URL lines
  next = next.replace(/<p>\s*<\/p>/g, "");

  return { cleanHtml: next, urls };
}

function SiteLogo({ url }: { url: string }) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    if (host === "x.com" || host === "twitter.com" || host.endsWith(".x.com")) {
      return (
        <svg viewBox="0 0 24 24" className="size-3.5 shrink-0 text-[#141413]" aria-hidden="true">
          <path
            fill="currentColor"
            d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.727-8.835L1.254 2.25H8.08l4.253 5.622L18.244 2.25zm-1.161 17.52h1.833L7.084 4.126H5.117z"
          />
        </svg>
      );
    }
    return (
      <img
        src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`}
        alt=""
        className="size-4 shrink-0 rounded-[3px] object-contain"
        loading="lazy"
      />
    );
  } catch {
    return null;
  }
}

export function CompactSourceLinkPills({ urls }: { urls: string[] }) {
  if (urls.length === 0) return null;

  const stop = (event: MouseEvent) => {
    event.stopPropagation();
  };

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
      {urls.map((url) => (
        <a
          key={url}
          href={url}
          target="_blank"
          rel="noreferrer"
          onClick={stop}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E4DD] bg-[#F4F3EF] px-2.5 py-0.5 text-[11px] font-medium text-[#57534E] no-underline transition-colors hover:border-[#15803D]/50 hover:bg-[#ECFDF5]/60 hover:text-[#141413]"
        >
          <SiteLogo url={url} />
          <span>原文</span>
          <span className="text-[10px] opacity-70" aria-hidden="true">↗</span>
        </a>
      ))}
    </div>
  );
}

export function SourceLinkButtons({ urls, compact = false }: { urls: string[]; compact?: boolean }) {
  if (urls.length === 0) return null;

  const stop = (event: MouseEvent) => {
    event.stopPropagation();
  };

  return (
    <div className={`flex flex-wrap items-center gap-2 ${compact ? "mt-2.5" : "mt-3.5"}`}>
      {urls.map((url) => (
        <a
          key={url}
          href={url}
          target="_blank"
          rel="noreferrer"
          onClick={stop}
          className="inline-flex items-center gap-2 rounded-full border border-[#DFD9CC] bg-[#FAF9F5] px-3.5 py-1.5 text-xs font-medium text-[#141413] no-underline transition-all hover:border-[#D97757] hover:bg-[#FDF6F2] hover:text-[#C6613F]"
        >
          <SiteLogo url={url} />
          <span>前往原文阅读</span>
          <svg
            viewBox="0 0 16 16"
            className="size-3 shrink-0 opacity-65"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <path d="M5 11 11 5M6 5h5v5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </a>
      ))}
    </div>
  );
}
