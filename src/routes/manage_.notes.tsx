import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { loadBrief } from "@/lib/access";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { renderNoteMarkdownHtml, type HighlighterTone } from "@/lib/note-highlight";
import { deleteNote, deletePost, listNotes, listPosts, saveNote, savePost, type Note, type Post } from "@/lib/notes";
import { readSearchParam, replaceUrlSearch, useScrollRestore } from "@/lib/scroll-restoration";

export const Route = createFileRoute("/manage_/notes")({ component: ManageNotesPage });

const empty = { title: "", content: "", publishedAt: "" };

const HIGHLIGHTER_OPTIONS: ReadonlyArray<{
  tone: HighlighterTone;
  label: string;
  swatch: string;
  ring: string;
}> = [
  { tone: "yellow", label: "暖黄（核心结论）", swatch: "#FEF08A", ring: "#CA8A04" },
  { tone: "green", label: "薄荷绿（看多条件）", swatch: "#DCFCE7", ring: "#16A34A" },
  { tone: "red", label: "浅珊瑚红（风险警告）", swatch: "#FEE2E2", ring: "#DC2626" },
];

function nowLocalDateTimeInput(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function markdownToHtml(text: string) {
  return renderNoteMarkdownHtml(text);
}

function htmlToMarkdown(html: string) {
  const root = document.createElement("div");
  root.innerHTML = html;
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
    if (!(node instanceof HTMLElement)) return "";
    const inner = [...node.childNodes].map(walk).join("");
    const tag = node.tagName;
    if (tag === "MARK") {
      const cls = node.classList.contains("highlighter-green")
        ? "highlighter-green"
        : node.classList.contains("highlighter-red")
          ? "highlighter-red"
          : "highlighter-yellow";
      return inner.trim() ? `<mark class="${cls}">${inner}</mark>` : inner;
    }
    if (tag === "B" || tag === "STRONG") {
      if (!inner) return "";
      return /^[^A-Za-z0-9\u4e00-\u9fa5]|[^A-Za-z0-9\u4e00-\u9fa5]$/.test(inner)
        ? `<strong>${inner}</strong>`
        : `**${inner}**`;
    }
    if (tag === "I" || tag === "EM") return inner ? `*${inner}*` : "";
    if (tag === "U") return inner ? `<u>${inner}</u>` : "";
    if (tag === "FONT" || (tag === "SPAN" && (node.style.fontSize || node.getAttribute("size")))) {
      return inner ? `<span style="font-size:1.25em">${inner}</span>` : "";
    }
    if (tag === "IMG") return `![图片](${node.getAttribute("src") ?? ""})`;
    if (tag === "BR") return "\n";
    if (tag === "P") return `${inner}\n\n`;
    if (tag === "DIV") return `${inner}\n`;
    if (tag === "H1") return `# ${inner.trim()}\n\n`;
    if (tag === "H2") return `## ${inner.trim()}\n\n`;
    if (tag === "H3") return `### ${inner.trim()}\n\n`;
    if (tag === "UL" || tag === "OL") return `${inner}\n`;
    if (tag === "LI") return `- ${inner.trim()}\n`;
    if (tag === "BLOCKQUOTE") return `> ${inner.trim()}\n\n`;
    if (tag === "A") return `[${inner}](${node.getAttribute("href") ?? ""})`;
    return inner;
  };
  return [...root.childNodes].map(walk).join("").replace(/\n{3,}/g, "\n\n").trim();
}

function unwrapNestedMarks(root: ParentNode) {
  const marks = root.querySelectorAll("mark");
  marks.forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    while (mark.firstChild) {
      parent.insertBefore(mark.firstChild, mark);
    }
    parent.removeChild(mark);
  });
}

function applyHighlighterToEditor(editor: HTMLDivElement | null, tone: HighlighterTone): boolean {
  if (!editor) return false;
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return false;

  const range = selection.getRangeAt(0);
  if (!editor.contains(range.commonAncestorContainer)) return false;

  const targetClass = `highlighter-${tone}`;

  // Check if caret or selection is already inside a <mark>
  const ancestorEl =
    range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
      ? (range.commonAncestorContainer as HTMLElement)
      : range.commonAncestorContainer.parentElement;
  const existingMark = ancestorEl?.closest("mark");

  if (existingMark && editor.contains(existingMark)) {
    if (existingMark.classList.contains(targetClass)) {
      // Toggle off same-color highlight
      const parent = existingMark.parentNode;
      if (parent) {
        const frag = document.createDocumentFragment();
        while (existingMark.firstChild) {
          frag.appendChild(existingMark.firstChild);
        }
        parent.replaceChild(frag, existingMark);
      }
      return true;
    }
    // Switch highlight color
    existingMark.className = targetClass;
    return true;
  }

  if (range.collapsed) return false;

  const fragment = range.extractContents();
  unwrapNestedMarks(fragment);

  // If selection spans multiple block elements (p/div/li), wrap inline content inside each block
  const blockChildren = [...fragment.childNodes].filter(
    (n) => n instanceof HTMLElement && /^(P|DIV|LI|H[1-6]|BLOCKQUOTE)$/.test(n.tagName),
  );
  if (blockChildren.length > 0) {
    blockChildren.forEach((block) => {
      if (!(block instanceof HTMLElement)) return;
      if (!block.textContent?.trim()) return;
      const mark = document.createElement("mark");
      mark.className = targetClass;
      while (block.firstChild) {
        mark.appendChild(block.firstChild);
      }
      block.appendChild(mark);
    });
    range.insertNode(fragment);
  } else {
    const mark = document.createElement("mark");
    mark.className = targetClass;
    mark.appendChild(fragment);
    range.insertNode(mark);
    selection.removeAllRanges();
    const after = document.createRange();
    after.selectNodeContents(mark);
    selection.addRange(after);
  }
  return true;
}

function etDate(iso: string) {
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function HighlighterControl({
  tone,
  onSelectTone,
  onApply,
}: {
  tone: HighlighterTone;
  onSelectTone: (next: HighlighterTone) => void;
  onApply: (applyTone: HighlighterTone) => void;
}) {
  const activeOption = HIGHLIGHTER_OPTIONS.find((item) => item.tone === tone) ?? HIGHLIGHTER_OPTIONS[0];
  return (
    <div className="inline-flex items-center rounded-lg border border-black/10 bg-white p-0.5">
      <button
        type="button"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => onApply(tone)}
        className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-medium text-ink transition-colors hover:bg-black/[0.04]"
        title={`荧光笔高亮（当前：${activeOption.label}；选中已高亮文字再次点击可取消）`}
      >
        <span aria-hidden="true">🖍️</span>
        <span>荧光笔</span>
        <span
          className="inline-block size-2.5 rounded-full border"
          style={{ background: activeOption.swatch, borderColor: activeOption.ring }}
        />
      </button>
      <span className="mx-0.5 h-4 w-px bg-black/10" aria-hidden="true" />
      <div className="flex items-center gap-1 px-1">
        {HIGHLIGHTER_OPTIONS.map((opt) => (
          <button
            key={opt.tone}
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              onSelectTone(opt.tone);
              onApply(opt.tone);
            }}
            aria-label={opt.label}
            title={opt.label}
            className={`size-4 rounded-full border transition-transform hover:scale-110 ${
              tone === opt.tone ? "ring-2 ring-offset-1" : "opacity-80 hover:opacity-100"
            }`}
            style={{
              background: opt.swatch,
              borderColor: opt.ring,
              boxShadow: tone === opt.tone ? `0 0 0 1.5px ${opt.ring}` : undefined,
            }}
          />
        ))}
      </div>
    </div>
  );
}

function DateTimeWithNowInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <div className="relative flex items-center">
      <input
        type="datetime-local"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-xl border border-black/10 bg-[#fafaf9] py-3 pr-24 pl-4 text-base text-ink outline-none focus:border-[#3d6f8f]"
      />
      <button
        type="button"
        onClick={() => onChange(nowLocalDateTimeInput())}
        className="absolute right-2 rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-xs font-medium text-[#334155] shadow-2xs transition-colors hover:border-[#3d6f8f]/50 hover:bg-[#f8fafc] hover:text-[#0f172a]"
      >
        设为当前
      </button>
    </div>
  );
}

function ManageNotesPage() {
  const { user, isPending } = useCurrentUserState();
  const [access, setAccess] = useState<"loading" | "admin" | "locked">("loading");
  const [notes, setNotes] = useState<Note[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [tab, setTab] = useState<"notes" | "posts">(() =>
    readSearchParam("tab") === "posts" ? "posts" : "notes",
  );
  const [postDraft, setPostDraft] = useState({ content: "", publishedAt: "", quoteId: "", quoteKind: "" as "" | "post" | "note" });
  const [postEditing, setPostEditing] = useState<number | null>(null);
  const [showPostForm, setShowPostForm] = useState(false);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [quoteQuery, setQuoteQuery] = useState("");
  const postEditorRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState(empty);
  const [editing, setEditing] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState(() => (readSearchParam("tab") === "posts" ? "" : readSearchParam("q")));
  const [postQuery, setPostQuery] = useState(() => (readSearchParam("tab") === "posts" ? readSearchParam("q") : ""));
  const [showForm, setShowForm] = useState(false);
  const editorRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useScrollRestore(access === "admin");

  useEffect(() => {
    const activeQ = tab === "posts" ? postQuery : query;
    replaceUrlSearch({
      tab: tab === "posts" ? "posts" : null,
      q: activeQ.trim() || null,
    });
  }, [tab, query, postQuery]);

  // Highlighter state
  const [highlighterTone, setHighlighterTone] = useState<HighlighterTone>("yellow");

  function syncFromEditor() {
    if (!editorRef.current) return;
    setDraft((current) => ({ ...current, content: htmlToMarkdown(editorRef.current?.innerHTML ?? "") }));
  }

  function syncFromPostEditor() {
    if (!postEditorRef.current) return;
    setPostDraft((current) => ({ ...current, content: htmlToMarkdown(postEditorRef.current?.innerHTML ?? "") }));
  }

  function format(command: string, value?: string) {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    syncFromEditor();
  }

  function applyNoteHighlight(tone: HighlighterTone) {
    if (applyHighlighterToEditor(editorRef.current, tone)) {
      syncFromEditor();
    }
  }

  function applyPostHighlight(tone: HighlighterTone) {
    if (applyHighlighterToEditor(postEditorRef.current, tone)) {
      syncFromPostEditor();
    }
  }

  function insertImage() {
    fileRef.current?.click();
  }

  async function onImageSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = "";
    const compressed = await compressImage(file);
    const form = new FormData();
    form.append("file", compressed);
    try {
      const response = await fetch("/api/notes/image", { method: "POST", body: form });
      const result = (await response.json()) as { url?: string; error?: string };
      if (!result.url) {
        setMessage(result.error || "图片上传失败");
        return;
      }
      const targetEditor = tab === "posts" ? postEditorRef.current : editorRef.current;
      targetEditor?.focus();
      document.execCommand("insertHTML", false, `<img src="${result.url}" style="max-width:100%;border-radius:8px;margin:8px 0" />`);
      if (tab === "posts") syncFromPostEditor();
      else syncFromEditor();
    } catch {
      setMessage("图片上传失败");
    }
  }

  function compressImage(file: File): Promise<File> {
    return new Promise((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const max = 1200;
        let w = img.width;
        let h = img.height;
        if (w > max || h > max) {
          if (w > h) {
            h = Math.round((h * max) / w);
            w = max;
          } else {
            w = Math.round((w * max) / h);
            h = max;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (blob) => resolve(blob ? new File([blob], file.name, { type: "image/jpeg" }) : file),
          "image/jpeg",
          0.7,
        );
      };
      img.src = url;
    });
  }

  useEffect(() => {
    if (!user) return;
    let alive = true;
    loadBrief(user.id)
      .then(async (brief) => {
        if (!alive) return;
        if (!brief.isAdmin) {
          setAccess("locked");
          return;
        }
        setAccess("admin");
        try {
          const [noteRows, postRows] = await Promise.all([listNotes(), listPosts({ data: { limit: 100 } })]);
          setNotes(noteRows);
          setPosts(postRows);
        } catch (cause) {
          if (alive) setMessage(cause instanceof Error ? cause.message : "列表没有读出来");
        }
      })
      .catch(() => {
        if (alive) setAccess("locked");
      });
    return () => {
      alive = false;
    };
  }, [user]);

  if (isPending || (user && access === "loading")) {
    return (
      <main className="mx-auto max-w-3xl px-5 py-16">
        <div className="h-10 w-40 rounded-full bg-surface" />
      </main>
    );
  }
  if (!user) return <RedirectToSignIn />;
  if (access === "locked") {
    return (
      <main className="mx-auto max-w-3xl px-5 py-16">
        <p className="text-sm text-muted">这个账户不是管理员。</p>
      </main>
    );
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await saveNote({ data: editing == null ? draft : { ...draft, id: editing } });
      setNotes(await listNotes());
      setDraft(empty);
      setEditing(null);
      setShowForm(false);
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "没有保存");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: number) {
    if (!confirm("确定删除这篇笔记？")) return;
    setBusy(true);
    setMessage("");
    try {
      await deleteNote({ data: { id } });
      setNotes(await listNotes());
      if (editing === id) {
        setEditing(null);
        setDraft(empty);
        setShowForm(false);
      }
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "没有删除");
    } finally {
      setBusy(false);
    }
  }

  function startEdit(note: Note) {
    setEditing(note.id);
    setDraft({ title: note.title, content: note.body, publishedAt: note.publishedAt.slice(0, 16) });
    setMessage("");
    setShowForm(true);
    setTimeout(() => {
      if (editorRef.current) {
        editorRef.current.innerHTML = markdownToHtml(note.body);
        editorRef.current.dataset.ready = "1";
      }
    }, 0);
  }

  function cancelEdit() {
    setEditing(null);
    setDraft(empty);
    setShowForm(false);
    setMessage("");
  }

  const needle = query.trim().toLowerCase();
  const filtered = (needle ? notes.filter((note) => note.title.toLowerCase().includes(needle)) : notes).slice().sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

  return (
    <main className="min-h-screen bg-[#f4f3ef]">
      <div className="mx-auto max-w-3xl px-5 py-10 md:py-14">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-semibold tracking-tight text-ink md:text-4xl">Lei Notes</h1>
          {tab === "notes" ? (
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setDraft(empty);
                setShowForm(true);
                setMessage("");
                setTimeout(() => {
                  if (editorRef.current) {
                    editorRef.current.innerHTML = "";
                    editorRef.current.dataset.ready = "1";
                  }
                }, 0);
              }}
              className="flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-sm font-medium text-white outline-none transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-black/15"
            >
              新笔记
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setPostEditing(null);
                setPostDraft({ content: "", publishedAt: "", quoteId: "", quoteKind: "" });
                setShowPostForm(true);
                setMessage("");
                setTimeout(() => {
                  if (postEditorRef.current) {
                    postEditorRef.current.innerHTML = "";
                    postEditorRef.current.dataset.ready = "1";
                  }
                }, 0);
              }}
              className="flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-sm font-medium text-white outline-none transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-black/15"
            >
              新动态
            </button>
          )}
        </div>
        <div className="mt-6 flex gap-2">
          <button
            type="button"
            onClick={() => {
              setTab("notes");
              setMessage("");
            }}
            className={`h-10 rounded-full px-5 text-sm font-medium outline-none focus:outline-none ${tab === "notes" ? "bg-ink text-white" : "bg-white text-ink"}`}
          >
            笔记
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("posts");
              setMessage("");
            }}
            className={`h-10 rounded-full px-5 text-sm font-medium outline-none focus:outline-none ${tab === "posts" ? "bg-ink text-white" : "bg-white text-ink"}`}
          >
            动态
          </button>
        </div>

        <input ref={fileRef} type="file" accept="image/*" onChange={onImageSelect} className="hidden" />

        {tab === "notes" ? (
          <>
            {showForm ? (
              <form onSubmit={save} className="mt-6 space-y-4 rounded-2xl border border-black/5 bg-white p-5 md:p-6">
                <div className="flex items-center justify-between">
                  <p className="text-base font-semibold text-ink">{editing == null ? "添加笔记" : "编辑笔记"}</p>
                  <button type="button" onClick={cancelEdit} className="text-sm text-muted hover:text-ink">
                    取消
                  </button>
                </div>
                <input
                  value={draft.title}
                  onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                  placeholder="标题"
                  className="w-full rounded-xl border border-black/10 bg-[#fafaf9] px-4 py-3 text-base text-ink outline-none focus:border-[#3d6f8f]"
                />

                {/* Note Editor Toolbar: Formatting + Highlighter + Right-Aligned AI Smart Format */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => format("bold")}
                    className="rounded-lg border border-black/10 bg-white px-3 py-1.5 text-sm font-bold text-ink hover:bg-black/[0.03]"
                    title="加粗"
                  >
                    B
                  </button>
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => format("fontSize", "5")}
                    className="rounded-lg border border-black/10 bg-white px-3 py-1.5 text-sm font-medium text-ink hover:bg-black/[0.03]"
                    title="加大字号"
                  >
                    A+
                  </button>
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => format("underline")}
                    className="rounded-lg border border-black/10 bg-white px-3 py-1.5 text-sm text-ink underline hover:bg-black/[0.03]"
                    title="下划线"
                  >
                    U
                  </button>
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => format("foreColor", "#dc2626")}
                    className="rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-sm font-medium text-red-600 hover:bg-black/[0.03]"
                    title="红色"
                  >
                    红
                  </button>
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => format("foreColor", "#16a34a")}
                    className="rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-sm font-medium text-green-600 hover:bg-black/[0.03]"
                    title="绿色"
                  >
                    绿
                  </button>
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => format("foreColor", "#2563eb")}
                    className="rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-sm font-medium text-blue-600 hover:bg-black/[0.03]"
                    title="蓝色"
                  >
                    蓝
                  </button>
                  <button
                    type="button"
                    onClick={insertImage}
                    className="rounded-lg border border-black/10 bg-white px-3 py-1.5 text-sm text-ink hover:bg-black/[0.03]"
                    title="插入图片"
                  >
                    图片
                  </button>

                  <HighlighterControl
                    tone={highlighterTone}
                    onSelectTone={setHighlighterTone}
                    onApply={applyNoteHighlight}
                  />
                </div>

                <div
                  key={editing ?? "new"}
                  ref={(node) => {
                    editorRef.current = node;
                    if (node && node.dataset.ready !== "1") {
                      node.innerHTML = markdownToHtml(draft.content);
                      node.dataset.ready = "1";
                    }
                  }}
                  contentEditable
                  onInput={syncFromEditor}
                  className="note-md min-h-[240px] w-full rounded-xl border border-black/10 bg-[#fafaf9] px-5 py-4 text-ink outline-none focus:border-[#3d6f8f]"
                />
                <DateTimeWithNowInput
                  value={draft.publishedAt}
                  onChange={(publishedAt) => setDraft({ ...draft, publishedAt })}
                />
                {message ? <p className="text-sm text-red-600">{message}</p> : null}
                <div className="flex gap-3">
                  <button
                    type="submit"
                    disabled={busy}
                    className="h-11 rounded-full bg-ink px-6 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    {editing == null ? "发布" : "保存"}
                  </button>
                  <button
                    type="button"
                    onClick={cancelEdit}
                    className="h-11 rounded-full border border-black/10 px-6 text-sm font-medium text-ink transition-colors hover:bg-[#fafaf9]"
                  >
                    取消
                  </button>
                </div>
              </form>
            ) : null}

            <div className="mt-6">
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索标题…"
                className="w-full rounded-xl border border-black/10 bg-white px-4 py-3 text-base text-ink outline-none focus:border-[#3d6f8f]"
              />
            </div>

            <div className="mt-4 space-y-2">
              {filtered.map((note) => (
                <div
                  key={note.id}
                  className="group flex items-center justify-between gap-4 rounded-xl border border-black/5 bg-white p-4 transition-shadow hover:shadow-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">{note.title}</p>
                    <p className="mt-1 text-xs text-muted">ET {etDate(note.publishedAt)} · {note.views} 次阅读</p>
                  </div>
                  <div className="flex shrink-0 gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() => startEdit(note)}
                      className="rounded-lg px-3 py-1.5 text-sm font-medium text-[#3d6f8f] transition-colors hover:bg-[#3d6f8f]/10"
                    >
                      编辑
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void remove(note.id)}
                      className="rounded-lg px-3 py-1.5 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50"
                    >
                      删除
                    </button>
                  </div>
                </div>
              ))}
              {filtered.length === 0 ? (
                <p className="py-12 text-center text-muted">{needle ? "没有匹配的笔记" : "还没有笔记，点击右上角添加"}</p>
              ) : null}
            </div>
          </>
        ) : (
          <>
            {showPostForm ? (
              <form
                onSubmit={async (event) => {
                  event.preventDefault();
                  setBusy(true);
                  setMessage("");
                  try {
                    await savePost({
                      data: {
                        content: postDraft.content,
                        publishedAt: postDraft.publishedAt,
                        quoteId: postDraft.quoteId ? Number(postDraft.quoteId) : null,
                        quoteKind: postDraft.quoteKind || null,
                        ...(postEditing == null ? {} : { id: postEditing }),
                      },
                    });
                    setPosts(await listPosts({ data: { limit: 100 } }));
                    setPostDraft({ content: "", publishedAt: "", quoteId: "", quoteKind: "" });
                    setPostEditing(null);
                    setShowPostForm(false);
                  } catch (cause) {
                    setMessage(cause instanceof Error ? cause.message : "没有保存");
                  } finally {
                    setBusy(false);
                  }
                }}
                className="mt-6 space-y-4 rounded-2xl border border-black/5 bg-white p-5"
              >
                {/* Post Editor Toolbar: B, A+, 图片, 引用 + Highlighter + Right-Aligned AI Smart Format */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      postEditorRef.current?.focus();
                      document.execCommand("bold");
                      syncFromPostEditor();
                    }}
                    className="rounded-lg border border-black/10 bg-white px-3 py-1.5 text-sm font-bold text-ink hover:bg-black/[0.03]"
                    title="加粗"
                  >
                    B
                  </button>
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      postEditorRef.current?.focus();
                      document.execCommand("fontSize", false, "5");
                      syncFromPostEditor();
                    }}
                    className="rounded-lg border border-black/10 bg-white px-3 py-1.5 text-sm font-medium text-ink hover:bg-black/[0.03]"
                    title="加大字号"
                  >
                    A+
                  </button>
                  <button
                    type="button"
                    onClick={insertImage}
                    className="rounded-lg border border-black/10 bg-white px-3 py-1.5 text-sm text-ink hover:bg-black/[0.03]"
                    title="插入图片"
                  >
                    图片
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuoteOpen((open) => !open)}
                    className="rounded-lg border border-black/10 bg-white px-3 py-1.5 text-sm text-ink hover:bg-black/[0.03]"
                    title="引用历史动态或笔记"
                  >
                    引用
                  </button>

                  <HighlighterControl
                    tone={highlighterTone}
                    onSelectTone={setHighlighterTone}
                    onApply={applyPostHighlight}
                  />
                </div>

                <div
                  key={postEditing ?? "new-post"}
                  ref={(node) => {
                    postEditorRef.current = node;
                    if (node && node.dataset.ready !== "1") {
                      node.innerHTML = markdownToHtml(postDraft.content);
                      node.dataset.ready = "1";
                    }
                  }}
                  contentEditable
                  onInput={syncFromPostEditor}
                  className="note-md min-h-[140px] w-full rounded-xl border border-black/10 bg-[#fafaf9] px-5 py-4 text-ink outline-none focus:border-[#3d6f8f]"
                />
                {postDraft.quoteId ? (
                  <p className="text-xs text-[#3d6f8f]">已引用{postDraft.quoteKind === "note" ? "笔记" : "动态"} #{postDraft.quoteId}</p>
                ) : null}
                {quoteOpen ? (
                  <div className="rounded-xl border border-black/10 bg-[#fafaf9] p-3">
                    <input
                      value={quoteQuery}
                      onChange={(event) => setQuoteQuery(event.target.value)}
                      placeholder="搜索历史动态或笔记"
                      className="w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-sm outline-none"
                    />
                    <div className="mt-2 max-h-48 space-y-1 overflow-auto">
                      {[
                        ...posts.map((post) => ({ kind: "post" as const, id: post.id, text: post.body })),
                        ...notes.map((note) => ({ kind: "note" as const, id: note.id, text: `${note.title} ${note.body}` })),
                      ]
                        .filter((item) => item.text.replace(/<[^>]+>/g, "").toLowerCase().includes(quoteQuery.trim().toLowerCase()))
                        .slice(0, 12)
                        .map((item) => (
                          <button
                            key={`${item.kind}-${item.id}`}
                            type="button"
                            onClick={() => {
                              setPostDraft((current) => ({ ...current, quoteId: String(item.id), quoteKind: item.kind }));
                              setQuoteOpen(false);
                            }}
                            className="block w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-white"
                          >
                            <span className="mr-2 text-[11px] text-[#3d6f8f]">{item.kind === "note" ? "笔记" : "动态"}</span>
                            {item.text.replace(/<[^>]+>/g, "").slice(0, 12)}
                          </button>
                        ))}
                    </div>
                  </div>
                ) : null}
                <DateTimeWithNowInput
                  value={postDraft.publishedAt}
                  onChange={(publishedAt) => setPostDraft({ ...postDraft, publishedAt })}
                />
                {message ? <p className="text-sm text-red-600">{message}</p> : null}
                <div className="flex gap-3">
                  <button
                    type="submit"
                    disabled={busy}
                    className="h-11 rounded-full bg-ink px-6 text-sm font-medium text-white disabled:opacity-50"
                  >
                    {postEditing == null ? "发布" : "保存"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowPostForm(false);
                      setPostEditing(null);
                      setMessage("");
                    }}
                    className="h-11 rounded-full border border-black/10 px-6 text-sm font-medium text-ink"
                  >
                    取消
                  </button>
                </div>
              </form>
            ) : null}
            <div className="mt-6">
              <input
                value={postQuery}
                onChange={(event) => setPostQuery(event.target.value)}
                placeholder="搜索动态内容…"
                className="w-full rounded-xl border border-black/10 bg-white px-4 py-3 text-base text-ink outline-none focus:border-[#3d6f8f]"
              />
            </div>
            <div className="mt-4 space-y-2">
              {posts
                .filter((post) => post.body.toLowerCase().includes(postQuery.trim().toLowerCase()))
                .slice()
                .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
                .map((post) => (
                  <div key={post.id} className="group flex items-start justify-between gap-4 rounded-xl border border-black/5 bg-white p-4">
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-sm leading-6 text-ink">
                        {post.body.replace(/<[^>]+>/g, "").replace(/\*\*/g, "")}
                      </p>
                      <p className="mt-1 text-xs text-muted">ET {etDate(post.publishedAt)} · {post.views} 次阅读</p>
                    </div>
                    <div className="flex shrink-0 gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => {
                          setPostEditing(post.id);
                          setPostDraft({
                            content: post.body,
                            publishedAt: post.publishedAt.slice(0, 16),
                            quoteId: post.quoteId ? String(post.quoteId) : "",
                            quoteKind: post.quoteKind ?? "",
                          });
                          setMessage("");
                          setShowPostForm(true);
                          setTimeout(() => {
                            if (postEditorRef.current) {
                              postEditorRef.current.innerHTML = markdownToHtml(post.body);
                              postEditorRef.current.dataset.ready = "1";
                            }
                          }, 0);
                        }}
                        className="rounded-lg px-3 py-1.5 text-sm font-medium text-[#3d6f8f]"
                      >
                        编辑
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!confirm("确定删除这条动态？")) return;
                          await deletePost({ data: { id: post.id } });
                          setPosts(await listPosts({ data: { limit: 100 } }));
                        }}
                        className="rounded-lg px-3 py-1.5 text-sm font-medium text-red-600"
                      >
                        删除
                      </button>
                    </div>
                  </div>
                ))}
              {posts.filter((post) => post.body.toLowerCase().includes(postQuery.trim().toLowerCase())).length === 0 ? (
                <p className="py-12 text-center text-muted">{postQuery.trim() ? "没有匹配的动态" : "还没有动态，点击右上角添加"}</p>
              ) : null}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
