import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { marked } from "marked";
import { loadBrief } from "@/lib/access";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { deleteNote, deletePost, listNotes, listPosts, saveNote, savePost, type Note, type Post } from "@/lib/notes";

export const Route = createFileRoute("/manage_/notes")({ component: ManageNotesPage });

const empty = { title: "", content: "", publishedAt: "" };

function markdownToHtml(text: string) {
  if (!text.trim()) return "";
  if (/<[a-z][\s\S]*>/i.test(text) && !/^[#>*\-\d]|\*\*/.test(text)) return text;
  return marked.parse(text, { async: false }) as string;
}

function htmlToMarkdown(html: string) {
  const root = document.createElement("div");
  root.innerHTML = html;
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
    if (!(node instanceof HTMLElement)) return "";
    const inner = [...node.childNodes].map(walk).join("");
    const tag = node.tagName;
    if (tag === "B" || tag === "STRONG") return `**${inner}**`;
    if (tag === "I" || tag === "EM") return `*${inner}*`;
    if (tag === "U") return `<u>${inner}</u>`;
    if (tag === "FONT" || (tag === "SPAN" && (node.style.fontSize || node.getAttribute("size")))) {
      return `<span style="font-size:1.25em">${inner}</span>`;
    }
    if (tag === "IMG") return `![图片](${node.getAttribute("src") ?? ""})`;
    if (tag === "BR") return "\n";
    if (tag === "P" || tag === "DIV") return `${inner}\n`;
    if (tag === "H1") return `# ${inner}\n`;
    if (tag === "H2") return `## ${inner}\n`;
    if (tag === "H3") return `### ${inner}\n`;
    if (tag === "LI") return `- ${inner}\n`;
    if (tag === "A") return `[${inner}](${node.getAttribute("href") ?? ""})`;
    return inner;
  };
  return [...root.childNodes].map(walk).join("").replace(/\n{3,}/g, "\n\n").trim();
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

function ManageNotesPage() {
  const { user, isPending } = useCurrentUserState();
  const [access, setAccess] = useState<"loading" | "admin" | "locked">("loading");
  const [notes, setNotes] = useState<Note[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [tab, setTab] = useState<"notes" | "posts">("notes");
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
  const [query, setQuery] = useState("");
  const [postQuery, setPostQuery] = useState("");
  const [showForm, setShowForm] = useState(false);
  const editorRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function syncFromEditor() {
    if (!editorRef.current) return;
    setDraft((current) => ({ ...current, content: htmlToMarkdown(editorRef.current?.innerHTML ?? "") }));
  }

  function format(command: string, value?: string) {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    syncFromEditor();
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
      editorRef.current?.focus();
      document.execCommand("insertHTML", false, `<img src="${result.url}" style="max-width:100%;border-radius:8px;margin:8px 0" />`);
      syncFromEditor();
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
    setShowForm(true);
    setTimeout(() => {
      if (editorRef.current) editorRef.current.innerHTML = note.body;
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
                  if (editorRef.current) editorRef.current.innerHTML = "";
                }, 0);
              }}
              className="flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-sm font-medium text-white transition-opacity hover:opacity-90"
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
              }}
              className="flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-sm font-medium text-white transition-opacity hover:opacity-90"
            >
              新动态
            </button>
          )}
        </div>
        <div className="mt-6 flex gap-2">
          <button
            type="button"
            onClick={() => setTab("notes")}
            className={`h-10 rounded-full px-5 text-sm font-medium ${tab === "notes" ? "bg-ink text-white" : "bg-white text-ink"}`}
          >
            笔记
          </button>
          <button
            type="button"
            onClick={() => setTab("posts")}
            className={`h-10 rounded-full px-5 text-sm font-medium ${tab === "posts" ? "bg-ink text-white" : "bg-white text-ink"}`}
          >
            动态
          </button>
        </div>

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
            <div className="flex flex-wrap gap-1">
              <button type="button" onClick={() => format("bold")} className="rounded-lg border border-black/10 px-3 py-1.5 text-sm font-bold text-ink" title="加粗">
                B
              </button>
              <button type="button" onClick={() => format("fontSize", "5")} className="rounded-lg border border-black/10 px-3 py-1.5 text-base font-medium text-ink" title="加大字号">
                A+
              </button>
              <button type="button" onClick={() => format("underline")} className="rounded-lg border border-black/10 px-3 py-1.5 text-sm text-ink underline" title="下划线">
                U
              </button>
              <button type="button" onClick={() => format("foreColor", "#dc2626")} className="rounded-lg border border-black/10 px-3 py-1.5 text-sm font-medium text-red-600" title="红色">
                红
              </button>
              <button type="button" onClick={() => format("foreColor", "#16a34a")} className="rounded-lg border border-black/10 px-3 py-1.5 text-sm font-medium text-green-600" title="绿色">
                绿
              </button>
              <button type="button" onClick={() => format("foreColor", "#2563eb")} className="rounded-lg border border-black/10 px-3 py-1.5 text-sm font-medium text-blue-600" title="蓝色">
                蓝
              </button>
              <button type="button" onClick={insertImage} className="rounded-lg border border-black/10 px-3 py-1.5 text-sm text-ink" title="插入图片">
                图片
              </button>
              <input ref={fileRef} type="file" accept="image/*" onChange={onImageSelect} className="hidden" />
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
              className="note-md min-h-[240px] w-full rounded-xl border border-black/10 bg-[#fafaf9] px-4 py-3 text-base leading-7 text-ink outline-none focus:border-[#3d6f8f]"
            />
            <input
              type="datetime-local"
              value={draft.publishedAt}
              onChange={(event) => setDraft({ ...draft, publishedAt: event.target.value })}
              className="w-full rounded-xl border border-black/10 bg-[#fafaf9] px-4 py-3 text-base text-ink outline-none focus:border-[#3d6f8f]"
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
                <div className="flex flex-wrap gap-1">
                  <button type="button" onClick={() => { postEditorRef.current?.focus(); document.execCommand("bold"); setPostDraft((current) => ({ ...current, content: htmlToMarkdown(postEditorRef.current?.innerHTML ?? "") })); }} className="rounded-lg border border-black/10 px-3 py-1.5 text-sm font-bold text-ink">B</button>
                  <button type="button" onClick={() => { postEditorRef.current?.focus(); document.execCommand("fontSize", false, "5"); setPostDraft((current) => ({ ...current, content: htmlToMarkdown(postEditorRef.current?.innerHTML ?? "") })); }} className="rounded-lg border border-black/10 px-3 py-1.5 text-base text-ink">A+</button>
                  <button type="button" onClick={() => fileRef.current?.click()} className="rounded-lg border border-black/10 px-3 py-1.5 text-sm text-ink">图片</button>
                  <button type="button" onClick={() => setQuoteOpen(true)} className="rounded-lg border border-black/10 px-3 py-1.5 text-sm text-ink">引用</button>
                </div>
                <div
                  ref={(node) => {
                    postEditorRef.current = node;
                    if (node && node.dataset.ready !== "1") {
                      node.innerHTML = markdownToHtml(postDraft.content);
                      node.dataset.ready = "1";
                    }
                  }}
                  contentEditable
                  onInput={() => setPostDraft((current) => ({ ...current, content: htmlToMarkdown(postEditorRef.current?.innerHTML ?? "") }))}
                  className="note-md min-h-[140px] w-full rounded-xl border border-black/10 bg-[#fafaf9] px-4 py-3 text-base leading-7 text-ink outline-none focus:border-[#3d6f8f]"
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
                <input
                  type="datetime-local"
                  value={postDraft.publishedAt}
                  onChange={(event) => setPostDraft({ ...postDraft, publishedAt: event.target.value })}
                  className="w-full rounded-xl border border-black/10 bg-[#fafaf9] px-4 py-3 text-base text-ink outline-none focus:border-[#3d6f8f]"
                />
                {message ? <p className="text-sm text-red-600">{message}</p> : null}
                <div className="flex gap-3">
                  <button type="submit" disabled={busy} className="h-11 rounded-full bg-ink px-6 text-sm font-medium text-white disabled:opacity-50">
                    {postEditing == null ? "发布" : "保存"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowPostForm(false);
                      setPostEditing(null);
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
                    <p className="line-clamp-2 text-sm leading-6 text-ink">{post.body}</p>
                    <p className="mt-1 text-xs text-muted">ET {etDate(post.publishedAt)} · {post.views} 次阅读</p>
                  </div>
                  <div className="flex shrink-0 gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() => {
                        setPostEditing(post.id);
                        setPostDraft({ content: post.body, publishedAt: post.publishedAt.slice(0, 16), quoteId: post.quoteId ? String(post.quoteId) : "", quoteKind: post.quoteKind ?? "" });
                        setShowPostForm(true);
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
