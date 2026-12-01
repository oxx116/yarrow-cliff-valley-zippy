import { o as __toESM } from "../_runtime.mjs";
import { S as useParams, Z as require_react, b as Link, w as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { l as loadBrief } from "./access-BQuRc2aQ.mjs";
import { t as RedirectToSignIn } from "./gates-e0zVTxsy.mjs";
import { i as getPost } from "./notes-9Vx0l7_R.mjs";
import { t as x } from "../_libs/marked.mjs";
import { i as stripUrlsFromHtml, r as extractPostLinks, t as SourceLinkButtons } from "./source-link-button-Dlq1169f.mjs";
import { i as useCurrentUserState } from "./router-C5VIFrTY.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/notes_.posts._id-DkikfR6Y.js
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
function PostPage() {
	const { id } = useParams({ from: "/notes_/posts/$id" });
	const { user, isPending } = useCurrentUserState();
	const [post, setPost] = (0, import_react.useState)(void 0);
	const [error, setError] = (0, import_react.useState)("");
	const [zoom, setZoom] = (0, import_react.useState)("");
	(0, import_react.useEffect)(() => {
		if (!user) return;
		let alive = true;
		loadBrief(user.id).then(() => getPost({ data: { id: Number(id) } })).then((row) => {
			if (alive) setPost(row);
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
	const parsedPost = post ? stripUrlsFromHtml(x.parse(post.body, { async: false })) : null;
	const parsedQuote = post?.quote ? extractPostLinks(post.quote.body) : null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", {
		className: "min-h-[calc(100vh-8rem)] bg-[#FAF9F5]",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mx-auto max-w-3xl px-5 py-10 md:py-14",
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
				post === void 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "mt-8 h-64 animate-pulse rounded-2xl border border-[#E6E1D6] bg-white/80" }) : post == null ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-16 text-center text-[#6B665C]",
					children: "动态不存在"
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
					className: "mt-6 rounded-2xl border border-[#E6E1D6] bg-white px-6 py-8 shadow-[0_4px_20px_rgba(20,20,19,0.03)] md:px-10",
					onClick: (event) => {
						const target = event.target;
						if (target.tagName === "IMG") setZoom(target.src);
					},
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-3 text-xs text-[#8A8377]",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "rounded-full bg-[#F5F2EB] px-2.5 py-1 font-medium text-[#6B665C]",
								children: etDate(post.publishedAt)
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "tabular-nums",
								children: [post.views, " 次阅读"]
							})]
						}),
						parsedPost?.cleanHtml ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "note-md mt-5 text-base text-[#2C2A27] [&_a]:text-[#C6613F] [&_a]:underline [&_img]:cursor-zoom-in",
							style: { lineHeight: 1.85 },
							dangerouslySetInnerHTML: { __html: parsedPost.cleanHtml }
						}) : null,
						parsedPost ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SourceLinkButtons, { urls: parsedPost.urls }) : null,
						post.quote && parsedQuote ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Link, {
							to: "/notes/posts/$id",
							params: { id: String(post.quote.id) },
							className: "mt-5 block rounded-xl border border-[#E6E1D6] bg-[#FAF9F5] px-4 py-3.5 transition-colors hover:border-[#D97757]/55",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-xs text-[#8A8377]",
									children: etDate(post.quote.publishedAt)
								}),
								parsedQuote.cleanText ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mt-1.5 text-sm leading-6 text-[#141413]",
									children: parsedQuote.cleanText
								}) : null,
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SourceLinkButtons, {
									urls: parsedQuote.urls,
									compact: true
								})
							]
						}) : null
					]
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
export { PostPage as component };
