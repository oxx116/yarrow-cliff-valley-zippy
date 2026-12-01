import { o as __toESM } from "../_runtime.mjs";
import { Z as require_react, b as Link, w as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { l as loadBrief } from "./access-BQuRc2aQ.mjs";
import { t as RedirectToSignIn } from "./gates-e0zVTxsy.mjs";
import { a as listNotes } from "./notes-9Vx0l7_R.mjs";
import { n as cleanNoteTitle } from "./source-link-button-Dlq1169f.mjs";
import { i as useCurrentUserState } from "./router-C5VIFrTY.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/notes_.all-DCr6qBna.js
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
function AllNotesPage() {
	const { user, isPending } = useCurrentUserState();
	const [notes, setNotes] = (0, import_react.useState)(null);
	(0, import_react.useEffect)(() => {
		if (!user) return;
		let alive = true;
		loadBrief(user.id).then(() => listNotes()).then((rows) => {
			if (alive) setNotes(rows);
		}).catch(() => void 0);
		return () => {
			alive = false;
		};
	}, [user]);
	if (isPending) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", { className: "mx-auto max-w-3xl px-5 py-16" });
	if (!user) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RedirectToSignIn, {});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", {
		className: "min-h-[calc(100vh-8rem)] bg-[#FAF9F5]",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mx-auto max-w-3xl px-5 py-10 md:py-14",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
					to: "/notes",
					className: "inline-flex items-center gap-1.5 rounded-full border border-[#E6E1D6] bg-white px-3.5 py-1.5 text-xs font-medium text-[#6B665C] transition-colors hover:border-[#D97757]/55 hover:text-[#C6613F]",
					children: "← 返回 Lei Notes"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
					className: "mt-5 font-display text-3xl font-medium text-[#141413] sm:text-4xl",
					children: "全部笔记"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "mt-6 space-y-3",
					children: [...notes ?? []].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).map((note) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Link, {
						to: "/notes/$id",
						params: { id: String(note.id) },
						className: "group block rounded-2xl border border-[#E6E1D6] bg-white p-4 transition-all hover:border-[#D97757]/55 hover:shadow-[0_8px_20px_rgba(20,20,19,0.05)]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "font-medium text-[#141413] transition-colors group-hover:text-[#C6613F]",
							children: cleanNoteTitle(note.title)
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "mt-1.5 text-xs tabular-nums text-[#8A8377]",
							children: [
								etDate(note.publishedAt),
								" · ",
								note.views,
								" 次阅读"
							]
						})]
					}, note.id))
				})
			]
		})
	});
}
//#endregion
export { AllNotesPage as component };
