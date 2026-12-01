import { o as __toESM } from "../_runtime.mjs";
import { Z as require_react, w as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { l as loadBrief } from "./access-BQuRc2aQ.mjs";
import { t as RedirectToSignIn } from "./gates-e0zVTxsy.mjs";
import { a as listNotes, c as savePost, n as deletePost, o as listPosts, s as saveNote, t as deleteNote } from "./notes-9Vx0l7_R.mjs";
import { t as x } from "../_libs/marked.mjs";
import { i as useCurrentUserState } from "./router-C5VIFrTY.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/manage_.notes-BMjVZ4vz.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
var empty = {
	title: "",
	content: "",
	publishedAt: ""
};
function markdownToHtml(text) {
	if (!text.trim()) return "";
	if (/<[a-z][\s\S]*>/i.test(text) && !/^[#>*\-\d]|\*\*/.test(text)) return text;
	return x.parse(text, { async: false });
}
function htmlToMarkdown(html) {
	const root = document.createElement("div");
	root.innerHTML = html;
	const walk = (node) => {
		if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
		if (!(node instanceof HTMLElement)) return "";
		const inner = [...node.childNodes].map(walk).join("");
		const tag = node.tagName;
		if (tag === "B" || tag === "STRONG") return `**${inner}**`;
		if (tag === "I" || tag === "EM") return `*${inner}*`;
		if (tag === "U") return `<u>${inner}</u>`;
		if (tag === "FONT" || tag === "SPAN" && (node.style.fontSize || node.getAttribute("size"))) return `<span style="font-size:1.25em">${inner}</span>`;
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
function etDate(iso) {
	const instant = new Date(iso);
	if (Number.isNaN(instant.getTime())) return "";
	const parts = new Intl.DateTimeFormat("en-US", {
		timeZone: "America/New_York",
		year: "numeric",
		month: "2-digit",
		day: "2-digit"
	}).formatToParts(instant);
	const part = (type) => parts.find((item) => item.type === type)?.value ?? "";
	return `${part("year")}-${part("month")}-${part("day")}`;
}
function ManageNotesPage() {
	const { user, isPending } = useCurrentUserState();
	const [access, setAccess] = (0, import_react.useState)("loading");
	const [notes, setNotes] = (0, import_react.useState)([]);
	const [posts, setPosts] = (0, import_react.useState)([]);
	const [tab, setTab] = (0, import_react.useState)("notes");
	const [postDraft, setPostDraft] = (0, import_react.useState)({
		content: "",
		publishedAt: "",
		quoteId: "",
		quoteKind: ""
	});
	const [postEditing, setPostEditing] = (0, import_react.useState)(null);
	const [showPostForm, setShowPostForm] = (0, import_react.useState)(false);
	const [quoteOpen, setQuoteOpen] = (0, import_react.useState)(false);
	const [quoteQuery, setQuoteQuery] = (0, import_react.useState)("");
	const postEditorRef = (0, import_react.useRef)(null);
	const [draft, setDraft] = (0, import_react.useState)(empty);
	const [editing, setEditing] = (0, import_react.useState)(null);
	const [message, setMessage] = (0, import_react.useState)("");
	const [busy, setBusy] = (0, import_react.useState)(false);
	const [query, setQuery] = (0, import_react.useState)("");
	const [postQuery, setPostQuery] = (0, import_react.useState)("");
	const [showForm, setShowForm] = (0, import_react.useState)(false);
	const editorRef = (0, import_react.useRef)(null);
	const fileRef = (0, import_react.useRef)(null);
	function syncFromEditor() {
		if (!editorRef.current) return;
		setDraft((current) => ({
			...current,
			content: htmlToMarkdown(editorRef.current?.innerHTML ?? "")
		}));
	}
	function format(command, value) {
		editorRef.current?.focus();
		document.execCommand(command, false, value);
		syncFromEditor();
	}
	function insertImage() {
		fileRef.current?.click();
	}
	async function onImageSelect(event) {
		const file = event.target.files?.[0];
		if (!file) return;
		event.target.value = "";
		const compressed = await compressImage(file);
		const form = new FormData();
		form.append("file", compressed);
		try {
			const result = await (await fetch("/api/notes/image", {
				method: "POST",
				body: form
			})).json();
			if (!result.url) return;
			editorRef.current?.focus();
			document.execCommand("insertHTML", false, `<img src="${result.url}" style="max-width:100%;border-radius:8px;margin:8px 0" />`);
			syncFromEditor();
		} catch {
			setMessage("图片上传失败");
		}
	}
	function compressImage(file) {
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
						h = Math.round(h * max / w);
						w = max;
					} else {
						w = Math.round(w * max / h);
						h = max;
					}
				}
				const canvas = document.createElement("canvas");
				canvas.width = w;
				canvas.height = h;
				canvas.getContext("2d")?.drawImage(img, 0, 0, w, h);
				canvas.toBlob((blob) => resolve(blob ? new File([blob], file.name, { type: "image/jpeg" }) : file), "image/jpeg", .7);
			};
			img.src = url;
		});
	}
	(0, import_react.useEffect)(() => {
		if (!user) return;
		let alive = true;
		loadBrief(user.id).then(async (brief) => {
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
		}).catch(() => {
			if (alive) setAccess("locked");
		});
		return () => {
			alive = false;
		};
	}, [user]);
	if (isPending || user && access === "loading") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", {
		className: "mx-auto max-w-3xl px-5 py-16",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-10 w-40 rounded-full bg-surface" })
	});
	if (!user) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RedirectToSignIn, {});
	if (access === "locked") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", {
		className: "mx-auto max-w-3xl px-5 py-16",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "text-sm text-muted",
			children: "这个账户不是管理员。"
		})
	});
	async function save(event) {
		event.preventDefault();
		setBusy(true);
		setMessage("");
		try {
			await saveNote({ data: editing == null ? draft : {
				...draft,
				id: editing
			} });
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
	async function remove(id) {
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
	function startEdit(note) {
		setEditing(note.id);
		setDraft({
			title: note.title,
			content: note.body,
			publishedAt: note.publishedAt.slice(0, 16)
		});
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
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", {
		className: "min-h-screen bg-[#f4f3ef]",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mx-auto max-w-3xl px-5 py-10 md:py-14",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center justify-between",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
						className: "text-3xl font-semibold tracking-tight text-ink md:text-4xl",
						children: "Lei Notes"
					}), tab === "notes" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => {
							setEditing(null);
							setDraft(empty);
							setShowForm(true);
							setMessage("");
							setTimeout(() => {
								if (editorRef.current) editorRef.current.innerHTML = "";
							}, 0);
						},
						className: "flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-sm font-medium text-white transition-opacity hover:opacity-90",
						children: "新笔记"
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => {
							setPostEditing(null);
							setPostDraft({
								content: "",
								publishedAt: "",
								quoteId: "",
								quoteKind: ""
							});
							setShowPostForm(true);
							setMessage("");
						},
						className: "flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-sm font-medium text-white transition-opacity hover:opacity-90",
						children: "新动态"
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mt-6 flex gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => setTab("notes"),
						className: `h-10 rounded-full px-5 text-sm font-medium ${tab === "notes" ? "bg-ink text-white" : "bg-white text-ink"}`,
						children: "笔记"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => setTab("posts"),
						className: `h-10 rounded-full px-5 text-sm font-medium ${tab === "posts" ? "bg-ink text-white" : "bg-white text-ink"}`,
						children: "动态"
					})]
				}),
				tab === "notes" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
					showForm ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
						onSubmit: save,
						className: "mt-6 space-y-4 rounded-2xl border border-black/5 bg-white p-5 md:p-6",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-base font-semibold text-ink",
									children: editing == null ? "添加笔记" : "编辑笔记"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: cancelEdit,
									className: "text-sm text-muted hover:text-ink",
									children: "取消"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								value: draft.title,
								onChange: (event) => setDraft({
									...draft,
									title: event.target.value
								}),
								placeholder: "标题",
								className: "w-full rounded-xl border border-black/10 bg-[#fafaf9] px-4 py-3 text-base text-ink outline-none focus:border-[#3d6f8f]"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap gap-1",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => format("bold"),
										className: "rounded-lg border border-black/10 px-3 py-1.5 text-sm font-bold text-ink",
										title: "加粗",
										children: "B"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => format("fontSize", "5"),
										className: "rounded-lg border border-black/10 px-3 py-1.5 text-base font-medium text-ink",
										title: "加大字号",
										children: "A+"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => format("underline"),
										className: "rounded-lg border border-black/10 px-3 py-1.5 text-sm text-ink underline",
										title: "下划线",
										children: "U"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => format("foreColor", "#dc2626"),
										className: "rounded-lg border border-black/10 px-3 py-1.5 text-sm font-medium text-red-600",
										title: "红色",
										children: "红"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => format("foreColor", "#16a34a"),
										className: "rounded-lg border border-black/10 px-3 py-1.5 text-sm font-medium text-green-600",
										title: "绿色",
										children: "绿"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => format("foreColor", "#2563eb"),
										className: "rounded-lg border border-black/10 px-3 py-1.5 text-sm font-medium text-blue-600",
										title: "蓝色",
										children: "蓝"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: insertImage,
										className: "rounded-lg border border-black/10 px-3 py-1.5 text-sm text-ink",
										title: "插入图片",
										children: "图片"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										ref: fileRef,
										type: "file",
										accept: "image/*",
										onChange: onImageSelect,
										className: "hidden"
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								ref: (node) => {
									editorRef.current = node;
									if (node && node.dataset.ready !== "1") {
										node.innerHTML = markdownToHtml(draft.content);
										node.dataset.ready = "1";
									}
								},
								contentEditable: true,
								onInput: syncFromEditor,
								className: "note-md min-h-[240px] w-full rounded-xl border border-black/10 bg-[#fafaf9] px-4 py-3 text-base leading-7 text-ink outline-none focus:border-[#3d6f8f]"
							}, editing ?? "new"),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "datetime-local",
								value: draft.publishedAt,
								onChange: (event) => setDraft({
									...draft,
									publishedAt: event.target.value
								}),
								className: "w-full rounded-xl border border-black/10 bg-[#fafaf9] px-4 py-3 text-base text-ink outline-none focus:border-[#3d6f8f]"
							}),
							message ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-sm text-red-600",
								children: message
							}) : null,
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex gap-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "submit",
									disabled: busy,
									className: "h-11 rounded-full bg-ink px-6 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50",
									children: editing == null ? "发布" : "保存"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: cancelEdit,
									className: "h-11 rounded-full border border-black/10 px-6 text-sm font-medium text-ink transition-colors hover:bg-[#fafaf9]",
									children: "取消"
								})]
							})
						]
					}) : null,
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "mt-6",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: query,
							onChange: (event) => setQuery(event.target.value),
							placeholder: "搜索标题…",
							className: "w-full rounded-xl border border-black/10 bg-white px-4 py-3 text-base text-ink outline-none focus:border-[#3d6f8f]"
						})
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-4 space-y-2",
						children: [filtered.map((note) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "group flex items-center justify-between gap-4 rounded-xl border border-black/5 bg-white p-4 transition-shadow hover:shadow-sm",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "truncate font-medium text-ink",
									children: note.title
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "mt-1 text-xs text-muted",
									children: [
										"ET ",
										etDate(note.publishedAt),
										" · ",
										note.views,
										" 次阅读"
									]
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex shrink-0 gap-1 opacity-0 transition-opacity group-hover:opacity-100",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => startEdit(note),
									className: "rounded-lg px-3 py-1.5 text-sm font-medium text-[#3d6f8f] transition-colors hover:bg-[#3d6f8f]/10",
									children: "编辑"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									disabled: busy,
									onClick: () => void remove(note.id),
									className: "rounded-lg px-3 py-1.5 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50",
									children: "删除"
								})]
							})]
						}, note.id)), filtered.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "py-12 text-center text-muted",
							children: needle ? "没有匹配的笔记" : "还没有笔记，点击右上角添加"
						}) : null]
					})
				] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
					showPostForm ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
						onSubmit: async (event) => {
							event.preventDefault();
							setBusy(true);
							setMessage("");
							try {
								await savePost({ data: {
									content: postDraft.content,
									publishedAt: postDraft.publishedAt,
									quoteId: postDraft.quoteId ? Number(postDraft.quoteId) : null,
									quoteKind: postDraft.quoteKind || null,
									...postEditing == null ? {} : { id: postEditing }
								} });
								setPosts(await listPosts({ data: { limit: 100 } }));
								setPostDraft({
									content: "",
									publishedAt: "",
									quoteId: "",
									quoteKind: ""
								});
								setPostEditing(null);
								setShowPostForm(false);
							} catch (cause) {
								setMessage(cause instanceof Error ? cause.message : "没有保存");
							} finally {
								setBusy(false);
							}
						},
						className: "mt-6 space-y-4 rounded-2xl border border-black/5 bg-white p-5",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap gap-1",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => {
											postEditorRef.current?.focus();
											document.execCommand("bold");
											setPostDraft((current) => ({
												...current,
												content: htmlToMarkdown(postEditorRef.current?.innerHTML ?? "")
											}));
										},
										className: "rounded-lg border border-black/10 px-3 py-1.5 text-sm font-bold text-ink",
										children: "B"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => {
											postEditorRef.current?.focus();
											document.execCommand("fontSize", false, "5");
											setPostDraft((current) => ({
												...current,
												content: htmlToMarkdown(postEditorRef.current?.innerHTML ?? "")
											}));
										},
										className: "rounded-lg border border-black/10 px-3 py-1.5 text-base text-ink",
										children: "A+"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => fileRef.current?.click(),
										className: "rounded-lg border border-black/10 px-3 py-1.5 text-sm text-ink",
										children: "图片"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => setQuoteOpen(true),
										className: "rounded-lg border border-black/10 px-3 py-1.5 text-sm text-ink",
										children: "引用"
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								ref: (node) => {
									postEditorRef.current = node;
									if (node && node.dataset.ready !== "1") {
										node.innerHTML = markdownToHtml(postDraft.content);
										node.dataset.ready = "1";
									}
								},
								contentEditable: true,
								onInput: () => setPostDraft((current) => ({
									...current,
									content: htmlToMarkdown(postEditorRef.current?.innerHTML ?? "")
								})),
								className: "note-md min-h-[140px] w-full rounded-xl border border-black/10 bg-[#fafaf9] px-4 py-3 text-base leading-7 text-ink outline-none focus:border-[#3d6f8f]"
							}),
							postDraft.quoteId ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "text-xs text-[#3d6f8f]",
								children: [
									"已引用",
									postDraft.quoteKind === "note" ? "笔记" : "动态",
									" #",
									postDraft.quoteId
								]
							}) : null,
							quoteOpen ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-xl border border-black/10 bg-[#fafaf9] p-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									value: quoteQuery,
									onChange: (event) => setQuoteQuery(event.target.value),
									placeholder: "搜索历史动态或笔记",
									className: "w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-sm outline-none"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "mt-2 max-h-48 space-y-1 overflow-auto",
									children: [...posts.map((post) => ({
										kind: "post",
										id: post.id,
										text: post.body
									})), ...notes.map((note) => ({
										kind: "note",
										id: note.id,
										text: `${note.title} ${note.body}`
									}))].filter((item) => item.text.replace(/<[^>]+>/g, "").toLowerCase().includes(quoteQuery.trim().toLowerCase())).slice(0, 12).map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: () => {
											setPostDraft((current) => ({
												...current,
												quoteId: String(item.id),
												quoteKind: item.kind
											}));
											setQuoteOpen(false);
										},
										className: "block w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-white",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "mr-2 text-[11px] text-[#3d6f8f]",
											children: item.kind === "note" ? "笔记" : "动态"
										}), item.text.replace(/<[^>]+>/g, "").slice(0, 12)]
									}, `${item.kind}-${item.id}`))
								})]
							}) : null,
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "datetime-local",
								value: postDraft.publishedAt,
								onChange: (event) => setPostDraft({
									...postDraft,
									publishedAt: event.target.value
								}),
								className: "w-full rounded-xl border border-black/10 bg-[#fafaf9] px-4 py-3 text-base text-ink outline-none focus:border-[#3d6f8f]"
							}),
							message ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-sm text-red-600",
								children: message
							}) : null,
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex gap-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "submit",
									disabled: busy,
									className: "h-11 rounded-full bg-ink px-6 text-sm font-medium text-white disabled:opacity-50",
									children: postEditing == null ? "发布" : "保存"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => {
										setShowPostForm(false);
										setPostEditing(null);
									},
									className: "h-11 rounded-full border border-black/10 px-6 text-sm font-medium text-ink",
									children: "取消"
								})]
							})
						]
					}) : null,
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "mt-6",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: postQuery,
							onChange: (event) => setPostQuery(event.target.value),
							placeholder: "搜索动态内容…",
							className: "w-full rounded-xl border border-black/10 bg-white px-4 py-3 text-base text-ink outline-none focus:border-[#3d6f8f]"
						})
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-4 space-y-2",
						children: [posts.filter((post) => post.body.toLowerCase().includes(postQuery.trim().toLowerCase())).slice().sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).map((post) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "group flex items-start justify-between gap-4 rounded-xl border border-black/5 bg-white p-4",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "line-clamp-2 text-sm leading-6 text-ink",
									children: post.body
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "mt-1 text-xs text-muted",
									children: [
										"ET ",
										etDate(post.publishedAt),
										" · ",
										post.views,
										" 次阅读"
									]
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex shrink-0 gap-1 opacity-0 transition-opacity group-hover:opacity-100",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => {
										setPostEditing(post.id);
										setPostDraft({
											content: post.body,
											publishedAt: post.publishedAt.slice(0, 16),
											quoteId: post.quoteId ? String(post.quoteId) : "",
											quoteKind: post.quoteKind ?? ""
										});
										setShowPostForm(true);
									},
									className: "rounded-lg px-3 py-1.5 text-sm font-medium text-[#3d6f8f]",
									children: "编辑"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: async () => {
										if (!confirm("确定删除这条动态？")) return;
										await deletePost({ data: { id: post.id } });
										setPosts(await listPosts({ data: { limit: 100 } }));
									},
									className: "rounded-lg px-3 py-1.5 text-sm font-medium text-red-600",
									children: "删除"
								})]
							})]
						}, post.id)), posts.filter((post) => post.body.toLowerCase().includes(postQuery.trim().toLowerCase())).length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "py-12 text-center text-muted",
							children: postQuery.trim() ? "没有匹配的动态" : "还没有动态，点击右上角添加"
						}) : null]
					})
				] })
			]
		})
	});
}
//#endregion
export { ManageNotesPage as component };
