import { w as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/source-link-button-Dlq1169f.js
var import_jsx_runtime = require_jsx_runtime();
var URL_REGEX = /https?:\/\/[^\s<>"'）)》】\]，。,；;]+/g;
function cleanNoteTitle(title) {
	return title.replace(/^\s*#+\s*/, "").trim();
}
function extractPostLinks(raw) {
	const withoutTags = raw.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, "$1 $2").replace(/<[^>]+>/g, "");
	const seen = /* @__PURE__ */ new Set();
	const urls = [];
	return {
		cleanText: withoutTags.replace(URL_REGEX, (match) => {
			const clean = match.replace(/[.,;:!?]+$/, "");
			if (clean && !seen.has(clean)) {
				seen.add(clean);
				urls.push(clean);
			}
			return "";
		}).replace(/[#>*_`]/g, "").replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim(),
		urls
	};
}
function stripUrlsFromHtml(html) {
	const seen = /* @__PURE__ */ new Set();
	const urls = [];
	const addUrl = (raw) => {
		const clean = raw.replace(/[.,;:!?]+$/, "");
		if (clean && !seen.has(clean)) {
			seen.add(clean);
			urls.push(clean);
		}
	};
	let next = html.replace(/<a\s+[^>]*href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, href, inner) => {
		addUrl(href);
		const trimmedInner = inner.replace(/<[^>]+>/g, "").trim();
		if (!trimmedInner || /^https?:\/\//i.test(trimmedInner)) return "";
		return trimmedInner;
	});
	next = next.replace(/(^|[^"'>=])(https?:\/\/[^\s<>"'）)》】\]，。,；;]+)/g, (_m, prefix, url) => {
		addUrl(url);
		return prefix;
	});
	next = next.replace(/<p>\s*<\/p>/g, "");
	return {
		cleanHtml: next,
		urls
	};
}
function SiteLogo({ url }) {
	try {
		const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
		if (host === "x.com" || host === "twitter.com" || host.endsWith(".x.com")) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", {
			viewBox: "0 0 24 24",
			className: "size-3.5 shrink-0 text-[#141413]",
			"aria-hidden": "true",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				fill: "currentColor",
				d: "M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.727-8.835L1.254 2.25H8.08l4.253 5.622L18.244 2.25zm-1.161 17.52h1.833L7.084 4.126H5.117z"
			})
		});
		return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
			src: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`,
			alt: "",
			className: "size-4 shrink-0 rounded-[3px] object-contain",
			loading: "lazy"
		});
	} catch {
		return null;
	}
}
function SourceLinkButtons({ urls, compact = false }) {
	if (urls.length === 0) return null;
	const stop = (event) => {
		event.stopPropagation();
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: `flex flex-wrap items-center gap-2 ${compact ? "mt-2.5" : "mt-3.5"}`,
		children: urls.map((url) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("a", {
			href: url,
			target: "_blank",
			rel: "noreferrer",
			onClick: stop,
			className: "inline-flex items-center gap-2 rounded-full border border-[#DFD9CC] bg-[#FAF9F5] px-3.5 py-1.5 text-xs font-medium text-[#141413] no-underline transition-all hover:border-[#D97757] hover:bg-[#FDF6F2] hover:text-[#C6613F]",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SiteLogo, { url }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "前往原文阅读" }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", {
					viewBox: "0 0 16 16",
					className: "size-3 shrink-0 opacity-65",
					fill: "none",
					stroke: "currentColor",
					strokeWidth: "1.6",
					"aria-hidden": "true",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
						d: "M5 11 11 5M6 5h5v5",
						strokeLinecap: "round",
						strokeLinejoin: "round"
					})
				})
			]
		}, url))
	});
}
//#endregion
export { stripUrlsFromHtml as i, cleanNoteTitle as n, extractPostLinks as r, SourceLinkButtons as t };
