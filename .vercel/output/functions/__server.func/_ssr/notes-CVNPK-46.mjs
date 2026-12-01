import { o as __toESM } from "../_runtime.mjs";
import { Z as require_react, b as Link, w as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { l as loadBrief } from "./access-BQuRc2aQ.mjs";
import { t as RedirectToSignIn } from "./gates-e0zVTxsy.mjs";
import { a as listNotes, o as listPosts } from "./notes-9Vx0l7_R.mjs";
import { n as cleanNoteTitle, r as extractPostLinks, t as SourceLinkButtons } from "./source-link-button-Dlq1169f.mjs";
import { i as useCurrentUserState } from "./router-C5VIFrTY.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/notes-CVNPK-46.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function etDate(iso) {
	const instant = new Date(iso);
	if (Number.isNaN(instant.getTime())) return "";
	const parts = new Intl.DateTimeFormat("en-US", {
		timeZone: "America/New_York",
		year: "numeric",
		month: "short",
		day: "numeric"
	}).formatToParts(instant);
	const part = (type) => parts.find((item) => item.type === type)?.value ?? "";
	return `${part("month")} ${part("day")}, ${part("year")}`;
}
function plain(text) {
	return text.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/<[^>]+>/g, "").replace(/[#>*_`\-!\[\]]/g, "").trim();
}
function NotesPage() {
	const { user, isPending } = useCurrentUserState();
	const [notes, setNotes] = (0, import_react.useState)(null);
	const [posts, setPosts] = (0, import_react.useState)(null);
	const [tab, setTab] = (0, import_react.useState)("notes");
	const [notesPage, setNotesPage] = (0, import_react.useState)(1);
	const [postsPage, setPostsPage] = (0, import_react.useState)(1);
	const [notesJump, setNotesJump] = (0, import_react.useState)("");
	const [postsJump, setPostsJump] = (0, import_react.useState)("");
	const [seenNotes, setSeenNotes] = (0, import_react.useState)(0);
	const [seenPosts, setSeenPosts] = (0, import_react.useState)(0);
	const [error, setError] = (0, import_react.useState)("");
	(0, import_react.useEffect)(() => {
		if (!user) return;
		let alive = true;
		loadBrief(user.id).then(() => Promise.all([listNotes(), listPosts({ data: { limit: 100 } })])).then(([noteRows, postRows]) => {
			if (!alive) return;
			setNotes(noteRows);
			setPosts(postRows);
		}).catch((cause) => {
			if (alive) setError(cause instanceof Error ? cause.message : "没有读出来");
		});
		return () => {
			alive = false;
		};
	}, [user]);
	(0, import_react.useEffect)(() => {
		const noteSeen = localStorage.getItem("mt-seen-notes");
		const postSeen = localStorage.getItem("mt-seen-posts");
		if (noteSeen) setSeenNotes(Number(noteSeen));
		else if (notes?.[0]) {
			localStorage.setItem("mt-seen-notes", String(notes[0].id));
			setSeenNotes(notes[0].id);
		}
		if (postSeen) setSeenPosts(Number(postSeen));
		else if (posts?.[0]) {
			localStorage.setItem("mt-seen-posts", String(posts[0].id));
			setSeenPosts(posts[0].id);
		}
	}, [notes, posts]);
	function openTab(next) {
		setTab(next);
		if (next === "notes" && notes?.[0]) {
			localStorage.setItem("mt-seen-notes", String(notes[0].id));
			setSeenNotes(notes[0].id);
		}
		if (next === "posts" && posts?.[0]) {
			localStorage.setItem("mt-seen-posts", String(posts[0].id));
			setSeenPosts(posts[0].id);
		}
	}
	if (isPending) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", {
		className: "mx-auto max-w-4xl px-5 py-16",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-10 w-40 rounded-full bg-surface" })
	});
	if (!user) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RedirectToSignIn, {});
	const sortedNotes = notes ? [...notes].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)) : null;
	const sortedPosts = posts ? [...posts].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)) : null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", {
		className: "min-h-[calc(100vh-8rem)] bg-[#FAF9F5]",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mx-auto max-w-5xl px-5 py-12 md:py-16",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
					className: "mb-9 text-center",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
							className: "font-display text-4xl font-medium tracking-tight text-[#141413] md:text-5xl",
							children: "Lei Notes"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-2.5 text-sm text-[#6B665C]",
							children: "交易笔记 · 市场观察"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "mx-auto mt-4 h-px w-14 bg-gradient-to-r from-transparent via-[#D97757]/70 to-transparent" })
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "mb-8 flex justify-center",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "inline-flex items-center rounded-full border border-[#E6E1D6] bg-[#F2EFE8] p-1",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => openTab("notes"),
							className: `relative h-9 rounded-full px-6 text-sm font-medium transition-all ${tab === "notes" ? "bg-white text-[#141413] shadow-[0_1px_3px_rgba(20,20,19,0.08)]" : "text-[#6B665C] hover:text-[#141413]"}`,
							children: [
								"笔记",
								notes ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "ml-1.5 text-xs tabular-nums opacity-60",
									children: notes.length
								}) : null,
								notes?.[0] && notes[0].id > seenNotes ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "absolute top-1.5 right-2 size-2 rounded-full bg-[#D97757]" }) : null
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => openTab("posts"),
							className: `relative h-9 rounded-full px-6 text-sm font-medium transition-all ${tab === "posts" ? "bg-white text-[#141413] shadow-[0_1px_3px_rgba(20,20,19,0.08)]" : "text-[#6B665C] hover:text-[#141413]"}`,
							children: [
								"动态",
								posts ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "ml-1.5 text-xs tabular-nums opacity-60",
									children: posts.length
								}) : null,
								posts?.[0] && posts[0].id > seenPosts ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "absolute top-1.5 right-2 size-2 rounded-full bg-[#D97757]" }) : null
							]
						})]
					})
				}),
				error ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-6 text-center text-sm text-bad",
					children: error
				}) : null,
				tab === "notes" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mx-auto max-w-3xl space-y-5",
					children: [sortedNotes == null ? [
						1,
						2,
						3
					].map((i) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-40 animate-pulse rounded-2xl border border-[#E6E1D6] bg-white/80" }, i)) : sortedNotes.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-2xl border border-[#E6E1D6] bg-white px-6 py-14 text-center",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "font-display text-2xl text-[#141413]",
							children: "还没有笔记"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-2 text-sm text-[#8A8377]",
							children: "发布后的交易笔记会按时间顺序展示在这里。"
						})]
					}) : sortedNotes.slice((notesPage - 1) * 5, notesPage * 5).map((note, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
						to: "/notes/$id",
						params: { id: String(note.id) },
						className: "group block",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
							className: `relative overflow-hidden rounded-2xl border border-[#E6E1D6] bg-white p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D97757]/55 hover:shadow-[0_12px_30px_rgba(20,20,19,0.06)] md:p-8 ${index === 0 ? "shadow-[0_4px_20px_rgba(20,20,19,0.04)]" : ""}`,
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-3 text-xs text-[#8A8377]",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "rounded-full bg-[#F5F2EB] px-2.5 py-1 font-medium text-[#6B665C]",
										children: etDate(note.publishedAt)
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "tabular-nums",
										children: [note.views, " 次阅读"]
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
									className: "mt-4 text-xl font-semibold tracking-tight text-[#141413] transition-colors group-hover:text-[#C6613F] md:text-2xl",
									children: cleanNoteTitle(note.title)
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mt-3 line-clamp-2 text-[15px] leading-7 text-[#6B665C]",
									children: plain(note.body).slice(0, 180)
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "mt-4 inline-flex items-center gap-1 text-sm font-medium text-[#C6613F]",
									children: ["阅读全文", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", {
										viewBox: "0 0 16 16",
										className: "size-4 transition-transform group-hover:translate-x-1",
										fill: "none",
										stroke: "currentColor",
										strokeWidth: "1.5",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
											d: "M3 8h10M9 4l4 4-4 4",
											strokeLinecap: "round",
											strokeLinejoin: "round"
										})
									})]
								})
							]
						})
					}, note.id)), sortedNotes != null && sortedNotes.length > 5 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-center gap-2 pt-4",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: notesPage <= 1,
								onClick: () => setNotesPage((p) => Math.max(1, p - 1)),
								className: "rounded-lg border border-[#E6E1D6] bg-white px-3 py-1.5 text-sm text-[#6B665C] disabled:opacity-40",
								children: "上一页"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "text-sm tabular-nums text-[#6B665C]",
								children: [
									notesPage,
									" / ",
									Math.ceil(sortedNotes.length / 5)
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: notesPage >= Math.ceil(sortedNotes.length / 5),
								onClick: () => setNotesPage((p) => p + 1),
								className: "rounded-lg border border-[#E6E1D6] bg-white px-3 py-1.5 text-sm text-[#6B665C] disabled:opacity-40",
								children: "下一页"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "number",
								min: 1,
								max: Math.ceil(sortedNotes.length / 5),
								value: notesJump,
								onChange: (e) => setNotesJump(e.target.value),
								onKeyDown: (e) => {
									if (e.key === "Enter") {
										const n = Number(notesJump);
										const max = Math.ceil(sortedNotes.length / 5);
										if (n >= 1 && n <= max) setNotesPage(n);
										setNotesJump("");
									}
								},
								placeholder: "跳转",
								className: "w-16 rounded-lg border border-[#E6E1D6] bg-white px-2 py-1.5 text-center text-sm text-[#6B665C] outline-none"
							})
						]
					}) : null]
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mx-auto max-w-2xl space-y-3.5",
					children: [sortedPosts == null ? [
						1,
						2,
						3
					].map((i) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-28 animate-pulse rounded-2xl border border-[#E6E1D6] bg-white/80" }, i)) : sortedPosts.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-2xl border border-[#E6E1D6] bg-white px-6 py-14 text-center",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "font-display text-2xl text-[#141413]",
							children: "还没有动态"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-2 text-sm text-[#8A8377]",
							children: "市场短评与即时观点会显示在这里。"
						})]
					}) : sortedPosts.slice((postsPage - 1) * 5, postsPage * 5).map((post) => {
						const { cleanText, urls } = extractPostLinks(post.body);
						const quoteParsed = post.quote ? extractPostLinks(post.quote.body) : null;
						return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Link, {
							to: "/notes/posts/$id",
							params: { id: String(post.id) },
							className: "group block rounded-2xl border border-[#E6E1D6] bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D97757]/55 hover:shadow-[0_10px_26px_rgba(20,20,19,0.05)]",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-xs font-medium text-[#8A8377]",
									children: etDate(post.publishedAt)
								}),
								cleanText ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mt-2 line-clamp-3 whitespace-pre-line text-[15px] leading-7 text-[#141413]",
									children: cleanText
								}) : null,
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SourceLinkButtons, {
									urls,
									compact: true
								}),
								quoteParsed ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mt-3 rounded-xl border border-[#E6E1D6] bg-[#FAF9F5] px-3.5 py-2.5",
									children: [quoteParsed.cleanText ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "line-clamp-2 text-sm leading-6 text-[#6B665C]",
										children: quoteParsed.cleanText
									}) : null, /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SourceLinkButtons, {
										urls: quoteParsed.urls,
										compact: true
									})]
								}) : null
							]
						}, post.id);
					}), sortedPosts != null && sortedPosts.length > 5 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-center gap-2 pt-4",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: postsPage <= 1,
								onClick: () => setPostsPage((p) => Math.max(1, p - 1)),
								className: "rounded-lg border border-[#E6E1D6] bg-white px-3 py-1.5 text-sm text-[#6B665C] disabled:opacity-40",
								children: "上一页"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "text-sm tabular-nums text-[#6B665C]",
								children: [
									postsPage,
									" / ",
									Math.ceil(sortedPosts.length / 5)
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: postsPage >= Math.ceil(sortedPosts.length / 5),
								onClick: () => setPostsPage((p) => p + 1),
								className: "rounded-lg border border-[#E6E1D6] bg-white px-3 py-1.5 text-sm text-[#6B665C] disabled:opacity-40",
								children: "下一页"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "number",
								min: 1,
								max: Math.ceil(sortedPosts.length / 5),
								value: postsJump,
								onChange: (e) => setPostsJump(e.target.value),
								onKeyDown: (e) => {
									if (e.key === "Enter") {
										const n = Number(postsJump);
										const max = Math.ceil(sortedPosts.length / 5);
										if (n >= 1 && n <= max) setPostsPage(n);
										setPostsJump("");
									}
								},
								placeholder: "跳转",
								className: "w-16 rounded-lg border border-[#E6E1D6] bg-white px-2 py-1.5 text-center text-sm text-[#6B665C] outline-none"
							})
						]
					}) : null]
				})
			]
		})
	});
}
//#endregion
export { NotesPage as component };
