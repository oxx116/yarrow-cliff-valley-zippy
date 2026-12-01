import { o as __toESM } from "../_runtime.mjs";
import { Z as require_react, w as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { c as listWatch, d as removeWatch } from "./access-BQuRc2aQ.mjs";
import { t as TickerLogo } from "./ticker-logo-zHJUc61q.mjs";
import { t as RequireAccess } from "./require-access-D9SEGxIv.mjs";
import { n as refreshWatch } from "./watch-mark-DYWmI1E6.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/watch-Bqh5z_ch.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function money(raw) {
	const value = Number(raw);
	if (!Number.isFinite(value)) return "—";
	return `$${value.toLocaleString("en-US", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2
	})}`;
}
function moveOf(item) {
	const close = Number(item.close);
	const open = Number(item.open);
	if (!Number.isFinite(close) || !Number.isFinite(open) || open <= 0) return {
		up: null,
		pctValue: 0,
		pct: "",
		mark: ""
	};
	const pctValue = (close - open) / open * 100;
	return {
		up: close === open ? null : close > open,
		pctValue,
		pct: `${pctValue > 0 ? "+" : ""}${pctValue.toFixed(2)}%`,
		mark: close === open ? "—" : close > open ? "▲" : "▼"
	};
}
function WatchRemoveButton({ ticker, onGone }) {
	const [removing, setRemoving] = (0, import_react.useState)(false);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
		type: "button",
		title: `移出 ${ticker}`,
		"aria-label": `移出 ${ticker}`,
		disabled: removing,
		onClick: (event) => {
			event.preventDefault();
			event.stopPropagation();
			if (removing) return;
			setRemoving(true);
			removeWatch({ data: { ticker } }).then(() => onGone());
		},
		className: "grid size-7 shrink-0 place-items-center rounded-full border border-transparent text-[#D97757] transition-all hover:border-[#E8DCD4] hover:bg-[#FDF5F1] active:scale-95 disabled:opacity-40",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", {
			viewBox: "0 0 24 24",
			"aria-hidden": "true",
			className: "size-3.5",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M12 20.4 4.4 13.1a4.8 4.8 0 0 1 6.8-6.8L12 7.1l.8-.8a4.8 4.8 0 0 1 6.8 6.8L12 20.4z",
				fill: removing ? "none" : "currentColor",
				stroke: "currentColor",
				strokeWidth: "1.8",
				strokeLinejoin: "round"
			})
		})
	});
}
function WatchPage() {
	const [rows, setRows] = (0, import_react.useState)(null);
	const [query, setQuery] = (0, import_react.useState)("");
	const [sortBy, setSortBy] = (0, import_react.useState)("recent");
	function load() {
		return listWatch().then((next) => {
			setRows(next);
			refreshWatch();
		}).catch(() => setRows([]));
	}
	(0, import_react.useEffect)(() => {
		load();
	}, []);
	const stats = (0, import_react.useMemo)(() => {
		const list = rows ?? [];
		let upCount = 0;
		let downCount = 0;
		for (const item of list) {
			const m = moveOf(item);
			if (m.up === true) upCount += 1;
			else if (m.up === false) downCount += 1;
		}
		return {
			total: list.length,
			upCount,
			downCount
		};
	}, [rows]);
	const shown = (0, import_react.useMemo)(() => {
		const needle = query.trim().toLowerCase();
		const list = (rows ?? []).filter((item) => {
			if (!needle) return true;
			return item.ticker.toLowerCase().includes(needle) || item.name.toLowerCase().includes(needle);
		});
		if (sortBy === "change") return [...list].sort((a, b) => moveOf(b).pctValue - moveOf(a).pctValue);
		if (sortBy === "ticker") return [...list].sort((a, b) => a.ticker.localeCompare(b.ticker));
		return list;
	}, [
		rows,
		query,
		sortBy
	]);
	function onSubmit(event) {
		event.preventDefault();
	}
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RequireAccess, { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "min-h-[calc(100vh-8rem)] bg-[#FAF9F5]",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
			className: "mx-auto max-w-6xl px-5 py-10 sm:px-8 md:py-14",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("header", {
					className: "border-b border-[#E6E1D6] pb-7",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-col justify-between gap-6 md:flex-row md:items-end",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
							className: "font-display text-4xl font-medium tracking-tight text-[#141413] sm:text-5xl",
							children: "我的自选"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#6B665C]",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: rows ? `共 ${stats.total} 只标的` : "读取中…" }), rows && stats.total > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[#D4CEC2]",
									children: "·"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "tabular-nums text-[#2D6A4F]",
									children: [stats.upCount, " 上涨"]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[#D4CEC2]",
									children: "·"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "tabular-nums text-[#B83B2E]",
									children: [stats.downCount, " 下跌"]
								})
							] }) : null]
						})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-col gap-2.5 sm:flex-row sm:items-center",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
								onSubmit,
								className: "relative w-full sm:w-60",
								autoComplete: "off",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
									className: "block",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "sr-only",
											children: "查找自选代码或名称"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
											viewBox: "0 0 24 24",
											"aria-hidden": "true",
											className: "pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#8A8377]",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
												cx: "10.5",
												cy: "10.5",
												r: "6.25",
												fill: "none",
												stroke: "currentColor",
												strokeWidth: "2"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
												d: "M15.2 15.2 20 20",
												fill: "none",
												stroke: "currentColor",
												strokeWidth: "2",
												strokeLinecap: "round"
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											value: query,
											placeholder: "筛选代码或名称…",
											autoComplete: "off",
											autoCorrect: "off",
											spellCheck: false,
											onChange: (event) => setQuery(event.target.value),
											className: "h-10 w-full rounded-xl border border-[#DFD9CC] bg-white pr-8 pl-9 text-sm text-[#141413] outline-none transition-all placeholder:text-[#9A9386] focus:border-[#D97757] focus:ring-2 focus:ring-[#D97757]/15"
										})
									]
								}), query ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => setQuery(""),
									"aria-label": "清空筛选",
									className: "absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1 text-xs text-[#8A8377] hover:text-[#141413]",
									children: "✕"
								}) : null]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "inline-flex items-center rounded-xl border border-[#E6E1D6] bg-[#F2EFE8] p-1 text-xs font-medium",
								role: "tablist",
								"aria-label": "排序方式",
								children: [
									{
										key: "recent",
										label: "最新"
									},
									{
										key: "change",
										label: "涨幅"
									},
									{
										key: "ticker",
										label: "代码"
									}
								].map((tab) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									role: "tab",
									"aria-selected": sortBy === tab.key,
									onClick: () => setSortBy(tab.key),
									className: `rounded-lg px-3 py-1.5 transition-all ${sortBy === tab.key ? "bg-white text-[#141413] shadow-[0_1px_2px_rgba(20,20,19,0.06)]" : "text-[#6B665C] hover:text-[#141413]"}`,
									children: tab.label
								}, tab.key))
							})]
						})]
					})
				}),
				rows === null ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5",
					children: [
						0,
						1,
						2,
						3,
						4
					].map((idx) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-[124px] animate-pulse rounded-2xl border border-[#E8E3D9] bg-white/80 p-3.5" }, idx))
				}) : null,
				rows && shown.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mt-10 rounded-2xl border border-[#E6E1D6] bg-white px-6 py-14 text-center",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "font-display text-2xl text-[#141413]",
							children: query.trim() ? "没有匹配的自选标的" : "还没有加入自选的股票"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-2 text-sm text-[#6B665C]",
							children: query.trim() ? `未找到包含「${query.trim()}」的标的，可以清空筛选条件再看看。` : "在首页搜索股票后，点击代码旁的红心即可加入个人观察列表。"
						}),
						query.trim() ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setQuery(""),
							className: "mt-5 inline-flex h-10 items-center rounded-xl bg-[#141413] px-5 text-sm font-medium text-[#FAF9F5] transition-opacity hover:opacity-90",
							children: "清空筛选"
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
							href: "/",
							className: "mt-5 inline-flex h-10 items-center rounded-xl bg-[#141413] px-5 text-sm font-medium text-[#FAF9F5] transition-opacity hover:opacity-90",
							children: "前往首页搜索 →"
						})
					]
				}) : null,
				shown.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
					className: "mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5",
					children: shown.map((item) => {
						const move = moveOf(item);
						const priceColor = move.up === null ? "text-[#141413]" : move.up ? "text-[#2D6A4F]" : "text-[#B83B2E]";
						const badgeStyle = move.up === null ? "bg-[#F2EFE8] text-[#6B665C]" : move.up ? "bg-[#EAF4EE] text-[#2D6A4F]" : "bg-[#FBECEB] text-[#B83B2E]";
						return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("a", {
							href: `/?q=${encodeURIComponent(item.ticker)}&from=watch`,
							className: "group flex h-full flex-col justify-between rounded-2xl border border-[#E6E1D6] bg-white px-4 py-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D97757]/55 hover:shadow-[0_10px_24px_rgba(20,20,19,0.06)]",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex min-w-0 items-center gap-2.5",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TickerLogo, { ticker: item.ticker }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "min-w-0",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
												className: "truncate text-[15px] font-semibold leading-tight tracking-tight text-[#141413]",
												children: item.ticker
											}), item.name && item.name !== item.ticker ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
												className: "mt-0.5 truncate text-[11px] leading-tight text-[#8A8377]",
												children: item.name
											}) : null]
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(WatchRemoveButton, {
										ticker: item.ticker,
										onGone: () => void load()
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mt-4 flex items-center justify-between gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: `text-xl font-semibold tabular-nums tracking-tight leading-none ${priceColor}`,
										children: money(item.close)
									}), move.pct ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: `inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-bold tabular-nums ${badgeStyle}`,
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[10px]",
											children: move.mark
										}), move.pct]
									}) : null]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mt-3 flex items-center justify-between gap-2 border-t border-[#EFECE4] pt-2.5 text-[11px]",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "truncate tabular-nums text-[#8A8377]",
										children: ["开盘 ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "font-medium text-[#544F46]",
											children: money(item.open)
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "shrink-0 font-medium text-[#9A9386] transition-all group-hover:translate-x-0.5 group-hover:text-[#C6613F]",
										children: "→"
									})]
								})
							]
						}) }, item.ticker);
					})
				}) : null
			]
		})
	}) });
}
//#endregion
export { WatchPage as component };
