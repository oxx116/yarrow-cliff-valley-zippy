import { marked } from "marked";

export type HighlighterTone = "yellow" | "green" | "red";

const ALLOWED_MARK_CLASSES = new Set([
  "highlighter-yellow",
  "highlighter-green",
  "highlighter-red",
]);

function normalizeMarkClass(raw: string | undefined): string {
  const tokens = (raw ?? "").split(/\s+/).filter(Boolean);
  for (const token of tokens) {
    if (ALLOWED_MARK_CLASSES.has(token)) return token;
  }
  return "highlighter-yellow";
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Strip dangerous tags/attributes while preserving safe formatting tags,
 * including `<mark class="highlighter-yellow|green|red">`, bold, headings, lists,
 * links, images, and inline font-size/color spans used by the notes editor.
 */
export function sanitizeNoteHtml(html: string): string {
  if (!html) return "";
  return html
    .replace(/<(script|style|iframe|object|embed|form)[\s\S]*?<\/\1>/gi, "")
    .replace(/<(script|style|iframe|object|embed|meta|link)\b[^>]*\/?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\s(href|src)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, "")
    .replace(/<mark\b([^>]*)>/gi, (_match, attrs: string) => {
      const classMatch = attrs.match(/\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      const cls = normalizeMarkClass(classMatch?.[1] ?? classMatch?.[2]);
      return `<mark class="${cls}">`;
    });
}

/**
 * Convert Markdown `**bold**` to `<strong>bold</strong>` before `marked.parse`,
 * avoiding CommonMark's strict CJK + punctuation flanking-delimiter bug where
 * strings like `一個 **>1%**的實體陽線` fail to parse and leak literal `**`.
 * Skips fenced code blocks and inline code spans.
 */
export function normalizeMarkdownBoldForCjk(raw: string): string {
  if (!raw || !raw.includes("**")) return raw;
  const codeSegments = raw.split(/(```[\s\S]*?```|`[^`\n]+`)/g);
  return codeSegments
    .map((segment, index) => {
      if (index % 2 === 1) return segment;
      return segment.replace(/\*\*([^\n*](?:[^\n]*?[^\n*])?)\*\*/g, "<strong>$1</strong>");
    })
    .join("");
}

/**
 * Render full note/post Markdown (with inline `<mark class="highlighter-*">`) into
 * clean sanitized HTML for `/notes/$id`, `/notes/posts/$id`, and the admin editor.
 */
export function renderNoteMarkdownHtml(raw: string): string {
  if (!raw.trim()) return "";
  const normalized = normalizeMarkdownBoldForCjk(raw);
  const parsed = marked.parse(normalized, { async: false, breaks: true }) as string;
  return sanitizeNoteHtml(parsed);
}

const URL_REGEX = /https?:\/\/[^\s<>"'）)》】\]，。,；;]+/g;

/**
 * Render a compact, XSS-safe preview HTML snippet for Lei Notes list cards (`/notes`),
 * preserving `<mark class="highlighter-*">` highlights, `**bold**`, and line breaks
 * while stripping images, headings syntax, and raw URLs.
 */
export function renderNotePreviewHtml(
  raw: string,
  options: { maxChars?: number; stripUrls?: boolean } = {},
): string {
  const maxChars = options.maxChars ?? 220;
  let text = raw
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, options.stripUrls ? "$1" : "$1");

  if (options.stripUrls) {
    text = text.replace(/<a\s+[^>]*href="https?:\/\/[^"]+"[^>]*>([\s\S]*?)<\/a>/gi, (_m, inner: string) => {
      const clean = inner.replace(/<[^>]+>/g, "").trim();
      return /^https?:\/\//i.test(clean) ? "" : clean;
    });
  }

  // Convert block boundaries into clean line breaks before stripping other tags
  text = text
    .replace(/<\/(p|div|li|h[1-6]|blockquote)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n");

  // Tokenize allowed <mark> and <strong>/<b> tags, escape everything else
  const tokens: Array<{ type: "tag"; html: string } | { type: "text"; text: string }> = [];
  const tagRegex = /<\/?(mark|strong|b)\b[^>]*>|<[^>]+>/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  const pushText = (chunk: string) => {
    let cleaned = chunk
      .replace(/^[\t ]{0,3}#{1,6}\s+/gm, "")
      .replace(/^[\t ]{0,3}[-*+]\s+/gm, "• ")
      .replace(/^[\t ]{0,3}>\s?/gm, "")
      .replace(/`([^`]+)`/g, "$1");
    if (options.stripUrls) {
      cleaned = cleaned.replace(URL_REGEX, "");
    }
    if (cleaned) tokens.push({ type: "text", text: cleaned });
  };

  while ((match = tagRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      pushText(text.slice(lastIndex, match.index));
    }
    const rawTag = match[0];
    if (/^<mark\b/i.test(rawTag)) {
      const classMatch = rawTag.match(/\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      const cls = normalizeMarkClass(classMatch?.[1] ?? classMatch?.[2]);
      tokens.push({ type: "tag", html: `<mark class="${cls}">` });
    } else if (/^<\/mark>/i.test(rawTag)) {
      tokens.push({ type: "tag", html: "</mark>" });
    } else if (/^<(strong|b)\b/i.test(rawTag)) {
      tokens.push({ type: "tag", html: "<strong>" });
    } else if (/^<\/(strong|b)>/i.test(rawTag)) {
      tokens.push({ type: "tag", html: "</strong>" });
    }
    lastIndex = tagRegex.lastIndex;
  }
  if (lastIndex < text.length) {
    pushText(text.slice(lastIndex));
  }

  // Convert markdown **bold** inside text tokens, truncate cleanly by visible chars, and close open tags
  let visibleCount = 0;
  const openStack: string[] = [];
  const out: string[] = [];
  let truncated = false;

  for (const tok of tokens) {
    if (truncated) break;
    if (tok.type === "tag") {
      if (tok.html.startsWith("</")) {
        const tagName = tok.html.slice(2, -1);
        const idx = openStack.lastIndexOf(tagName);
        if (idx >= 0) {
          openStack.splice(idx, 1);
          out.push(tok.html);
        }
      } else {
        const tagName = tok.html.startsWith("<mark") ? "mark" : "strong";
        openStack.push(tagName);
        out.push(tok.html);
      }
      continue;
    }

    // Parse **bold** inside plain text token
    const segments = tok.text.split(/(\*\*[^*\n]+\*\*)/g);
    for (const seg of segments) {
      if (!seg || truncated) continue;
      const isBold = seg.startsWith("**") && seg.endsWith("**") && seg.length > 4;
      const inner = (isBold ? seg.slice(2, -2) : seg)
        .replace(/[ \t]{2,}/g, " ")
        .replace(/\n{3,}/g, "\n\n");
      const remaining = maxChars - visibleCount;
      if (remaining <= 0) {
        truncated = true;
        break;
      }
      let slice = inner;
      if (inner.length > remaining) {
        slice = inner.slice(0, remaining).trimEnd();
        truncated = true;
      }
      visibleCount += slice.length;
      const safe = escapeHtml(slice).replace(/\n/g, "<br />");
      out.push(isBold ? `<strong>${safe}</strong>` : safe);
    }
  }

  if (truncated) out.push("…");
  while (openStack.length > 0) {
    const tag = openStack.pop();
    if (tag) out.push(`</${tag}>`);
  }

  return out
    .join("")
    .replace(/^(?:<br \/>|\s)+/, "")
    .replace(/(?:<br \/>|\s)+$/, "")
    .trim();
}
