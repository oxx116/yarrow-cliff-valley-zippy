import { o as __toESM } from "../_runtime.mjs";
import { S as useParams, Z as require_react, b as Link, w as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { l as loadBrief } from "./access-BQuRc2aQ.mjs";
import { t as RedirectToSignIn } from "./gates-e0zVTxsy.mjs";
import { a as listNotes, r as getNote } from "./notes-9Vx0l7_R.mjs";
import { t as x } from "../_libs/marked.mjs";
import { n as cleanNoteTitle } from "./source-link-button-Dlq1169f.mjs";
import { i as useCurrentUserState } from "./router-C5VIFrTY.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/notes_._id-CUjge07X.js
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
function NotePage() {
	const { id } = useParams({ from: "/notes_/$id" });
	const { user, isPending } = useCurrentUserState();
	const [note, setNote] = (0, import_react.useState)(void 0);
	const [others, setOthers] = (0, import_react.useState)([]);
	const [error, setError] = (0, import_react.useState)("");
	const [zoom, setZoom] = (0, import_react.useState)("");
	(0, import_react.useEffect)(() => {
		if (!user) return;
		let alive = true;
		loadBrief(user.id).then(async () => {
			const [current, all] = await Promise.all([getNote({ data: { id: Number(id) } }), listNotes()]);
			return {
				current,
				all
			};
		}).then(({ current, all }) => {
			if (!alive) return;
			setNote(current);
			setOthers(all.filter((item) => item.id !== Number(id)).slice(0, 4));
		}).catch((cause) => {
			if (alive) setError(cause instanceof Error ? cause.message : "没有读出来");
		});
		return () => {
			alive = false;
		};
	}, [user, id]);
	if (isPending) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", {
		className: "mx-auto max-w-3xl px-5 py-16",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-10 w-40 rounded-full bg-surface" })
	});
	if (!user) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RedirectToSignIn, {});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", {
		className: "min-h-[calc(100vh-8rem)] bg-[#FAF9F5]",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mx-auto max-w-5xl px-5 py-10 md:py-14",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Link, {
					to: "/notes",
					className: "inline-flex items-center gap-1.5 rounded-full border border-[#E6E1D6] bg-white px-3.5 py-1.5 text-xs font-medium text-[#6B665C] transition-colors hover:border-[#D97757]/55 hover:text-[#C6613F]",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", {
						viewBox: "0 0 16 16",
						className: "size-3.5",
						fill: "none",
						stroke: "currentColor",
						strokeWidth: "1.6",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
							d: "M13 8H3M7 4l-4 4 4 4",
							strokeLinecap: "round",
							strokeLinejoin: "round"
						})
					}), "返回 Lei Notes"]
				}),
				error ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-6 text-sm text-bad",
					children: error
				}) : null,
				note === void 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "mt-8 h-96 animate-pulse rounded-2xl border border-[#E6E1D6] bg-white/80" }) : note == null ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-16 text-center text-[#6B665C]",
					children: "笔记不存在"
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mt-6 grid gap-8 lg:grid-cols-[1fr_280px]",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
						className: "relative overflow-hidden rounded-2xl border border-[#E6E1D6] bg-white shadow-[0_4px_20px_rgba(20,20,19,0.03)]",
						onClick: (event) => {
							const target = event.target;
							if (target.tagName === "IMG") setZoom(target.src);
						},
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#D97757] via-[#E5A087] to-[#D97757]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "px-6 py-8 md:px-10 md:py-10",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-3 text-xs text-[#8A8377]",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "rounded-full bg-[#F5F2EB] px-3 py-1 font-medium text-[#6B665C]",
										children: etDate(note.publishedAt)
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "tabular-nums",
										children: [note.views, " 次阅读"]
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
									className: "mt-5 text-2xl font-semibold tracking-tight text-[#141413] md:text-3xl lg:text-4xl",
									children: cleanNoteTitle(note.title)
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "mt-6 h-px bg-gradient-to-r from-[#E6E1D6] via-[#E6E1D6] to-transparent" }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "note-md mt-8 max-w-none text-base text-[#2C2A27] [&_a]:text-[#C6613F] [&_a]:underline [&_img]:cursor-zoom-in",
									style: { lineHeight: 1.85 },
									dangerouslySetInnerHTML: { __html: x.parse(note.body, { async: false }) }
								})
							]
						})]
					}), others.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", {
						className: "lg:sticky lg:top-24 lg:self-start",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mb-3.5 text-xs font-semibold tracking-wide text-[#8A8377]",
							children: "更多笔记"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "space-y-3",
							children: others.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Link, {
								to: "/notes/$id",
								params: { id: String(item.id) },
								className: "group block rounded-2xl border border-[#E6E1D6] bg-white p-4 transition-all hover:border-[#D97757]/55 hover:shadow-[0_8px_20px_rgba(20,20,19,0.05)]",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-sm font-medium text-[#141413] transition-colors group-hover:text-[#C6613F]",
									children: cleanNoteTitle(item.title)
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mt-1.5 text-xs text-[#8A8377]",
									children: etDate(item.publishedAt)
								})]
							}, item.id))
						})]
					}) : null]
				}), zoom ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: () => setZoom(""),
					className: "fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
						src: zoom,
						alt: "",
						className: "max-h-full max-w-full rounded-xl"
					})
				}) : null] })
			]
		})
	});
}
//#endregion
export { NotePage as component };
