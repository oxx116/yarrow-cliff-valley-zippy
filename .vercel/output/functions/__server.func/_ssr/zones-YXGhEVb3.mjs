import { w as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { a as layoutChain, i as isRightBreak, n as etDateLabel, r as gapNotice, u as usEasternStamp } from "./brief-BecoVJF8.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/zones-YXGhEVb3.js
var import_jsx_runtime = require_jsx_runtime();
function zoneDistance(zone, price) {
	const low = Number(zone.low);
	const high = Number(zone.high);
	if (price >= low && price <= high) return 0;
	if (price < low) return low - price;
	return price - high;
}
function nearestTwo(zones, price) {
	const picked = [...zones].sort((a, b) => zoneDistance(a, price) - zoneDistance(b, price) || Number(b.high) - Number(a.high)).slice(0, 2);
	picked.sort((a, b) => Number(b.high) - Number(a.high) || Number(b.low) - Number(a.low));
	return picked;
}
function formatQuote(raw) {
	const value = Number(raw);
	if (!raw || !Number.isFinite(value)) return "—";
	return value.toFixed(3);
}
function signed(value, digits) {
	const text = Math.abs(value).toFixed(digits);
	if (value > 0) return `+${text}`;
	if (value < 0) return `-${text}`;
	return text;
}
function quoteMove(close, prev) {
	const now = Number(close);
	const before = Number(prev);
	if (!Number.isFinite(now) || !Number.isFinite(before) || before === 0) return null;
	const delta = now - before;
	return {
		delta,
		pct: delta / before * 100,
		up: delta > 0,
		down: delta < 0
	};
}
function distanceBadge(zone, price) {
	if (!Number.isFinite(price) || price <= 0) return null;
	const low = Number(zone.low);
	const high = Number(zone.high);
	if (!Number.isFinite(low) || !Number.isFinite(high)) return null;
	if (price >= low && price <= high) return null;
	if (price < low) return {
		text: `距下沿 +${((low - price) / price * 100).toFixed(1)}%`,
		tone: "text-[#c41e16] bg-[#fdeceb]"
	};
	return {
		text: `距上沿 ${((high - price) / price * 100).toFixed(1)}%`,
		tone: "text-[#1d7a45] bg-[#e8f6ee]"
	};
}
function ZoneChain({ support, resistance, close, closeAt, openAt, open, prevClose, supportAt, resistanceAt }) {
	const { above, below, current } = layoutChain(support, resistance, close ?? "");
	const closeDate = etDateLabel(closeAt ?? "");
	const openDate = etDateLabel(openAt ?? "");
	const notice = gapNotice(support, resistance, open ?? "", prevClose ?? "", close ?? "", current?.role ?? null);
	const move = quoteMove(close, open);
	const tone = move?.up ? "text-[#00994d]" : move?.down ? "text-bad" : "text-ink";
	const price = Number(close);
	const pressure = Number.isFinite(price) ? nearestTwo(above, price) : above.slice(0, 2);
	const supportZones = Number.isFinite(price) ? nearestTwo(below, price) : below.slice(0, 2);
	const currentTone = current?.role === "支撑" ? "bg-[#e7f6ee] text-[#006747] border-[#b7e0c2]" : current?.role === "压力" ? "bg-[#fdecec] text-[#9b1c1c] border-[#f5c2c2]" : "bg-[#eef3f8] text-[#1e3a8a] border-[#d3e0ee]";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-4",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ZoneBlock, {
				title: "压力",
				zones: pressure,
				editedAt: resistanceAt,
				close
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "relative overflow-hidden rounded-2xl border border-[#dce4ec] bg-gradient-to-br from-[#f8fafc] via-white to-[#f1f6fb] shadow-sm",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `absolute top-0 right-0 left-0 h-[3px] ${current?.role === "支撑" ? "bg-[#1d7a45]" : current?.role === "压力" ? "bg-[#c41e16]" : "bg-[#1e3a8a]"}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "px-5 pt-4 pb-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.05] pb-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: `inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${currentTone}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `size-1.5 rounded-full ${current?.role === "支撑" ? "bg-[#1d7a45]" : current?.role === "压力" ? "bg-[#c41e16]" : "bg-[#1e3a8a]"}` }), current ? `当前处于${current.role}区` : "实时行情"]
							}), current ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "text-sm font-bold tabular-nums tracking-tight text-ink",
									children: [
										current.low,
										"–",
										current.high
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StrengthMark, { strength: current.strength })]
							}) : null]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mt-4 grid gap-4 sm:grid-cols-2 sm:items-end",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-xl border border-black/[0.04] bg-white/80 px-4 py-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "text-xs font-medium text-muted",
										children: "开盘价"
									}), openDate ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-[11px] tabular-nums text-faint",
										children: ["ET ", openDate]
									}) : null]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mt-1.5 text-2xl font-bold tabular-nums tracking-tight text-ink",
									children: formatQuote(open)
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-xl border border-black/[0.05] bg-white px-4 py-3 shadow-xs",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "text-xs font-semibold text-[#0a3d7a]",
										children: "收盘 / 最新"
									}), closeDate ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-[11px] tabular-nums text-faint",
										children: ["ET ", closeDate]
									}) : null]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mt-1.5 flex flex-wrap items-baseline justify-between gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: `text-3xl font-extrabold tabular-nums tracking-tight leading-none ${tone}`,
										children: formatQuote(close)
									}), move ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: `inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${move.up ? "bg-[#e7f6ee] text-[#008f4c]" : move.down ? "bg-[#fdecec] text-bad" : "bg-black/[0.05] text-muted"}`,
										children: [
											move.up ? "▲" : move.down ? "▼" : "",
											signed(move.delta, 3),
											" (",
											signed(move.pct, 2),
											"%)"
										]
									}) : null]
								})]
							})]
						}),
						notice ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-3 rounded-xl border border-[#f5c2c2]/70 bg-[#fff5f5] px-3.5 py-2 text-xs font-medium leading-5 text-bad",
							children: notice
						}) : null
					]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ZoneBlock, {
				title: "支撑",
				zones: supportZones,
				editedAt: supportAt,
				close
			})
		]
	});
}
function ZoneBlock({ title, zones, editedAt, close }) {
	const edited = editedAt ? usEasternStamp(editedAt) : "";
	const price = Number(close);
	const hasPrice = !!close && Number.isFinite(price);
	const isSupport = title === "支撑";
	const accentDot = isSupport ? "bg-[#1d7a45]" : "bg-[#c41e16]";
	const accentText = isSupport ? "text-[#006747]" : "text-[#9b1c1c]";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mb-2.5 flex flex-wrap items-center justify-between gap-2 px-1",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center gap-2",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `size-2 rounded-full ${accentDot}` }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
						className: `text-sm font-bold tracking-wide ${accentText}`,
						children: [title, "区间"]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "rounded-full bg-black/[0.05] px-2 py-0.5 text-[11px] font-semibold text-muted",
						children: zones.length
					})
				]
			}), edited ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
				className: "rounded-full bg-black/[0.03] px-2.5 py-0.5 text-[11px] tabular-nums text-faint",
				children: ["更新 ", edited]
			}) : null]
		}),
		zones.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "rounded-2xl border border-dashed border-black/[0.08] bg-[#fafafa] px-4 py-4 text-center text-xs text-faint",
			children: [
				"暂无",
				title,
				"区间"
			]
		}) : null,
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
			className: "space-y-2",
			children: zones.map((zone) => {
				const low = Number(zone.low);
				const span = Number(zone.high) - low || 1;
				const pct = hasPrice ? (price - low) / span * 100 : -1;
				const inRange = hasPrice && pct >= 0 && pct <= 100;
				const nearRange = hasPrice && !inRange;
				const clampPct = Math.max(0, Math.min(100, pct));
				const barFill = isSupport ? "#1d7a45" : "#c41e16";
				const barTrack = isSupport ? "rgba(29,122,69,0.14)" : "rgba(196,30,22,0.14)";
				const dotRing = isSupport ? "#dcf0e4" : "#fde8e6";
				const dist = hasPrice ? distanceBadge(zone, price) : null;
				const activeCard = isSupport ? "border-[#a7dcc0] bg-gradient-to-br from-[#eefaf3] via-[#f6fcf8] to-white shadow-sm" : "border-[#f0c78a] bg-gradient-to-br from-[#fff8e6] via-[#fffcf2] to-white shadow-sm";
				return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
					className: `relative overflow-hidden rounded-2xl border px-4 py-3 transition-all ${zone.current ? activeCard : "border-black/[0.05] bg-[#f8f9fb]/80 hover:border-black/[0.1] hover:bg-white"}`,
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `absolute top-2.5 bottom-2.5 left-0 w-[3px] rounded-r-full ${zone.current ? isSupport ? "bg-[#1d7a45]" : "bg-[#d97706]" : isSupport ? "bg-[#1d7a45]/40" : "bg-[#c41e16]/40"}` }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center gap-2.5",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "min-w-[7.5rem] text-lg font-bold tabular-nums tracking-tight text-ink",
									children: [
										zone.low,
										"–",
										zone.high
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(StrengthMark, { strength: zone.strength }),
								isRightBreak(zone.note) ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "rounded-full bg-ink px-2 py-0.5 text-[11px] font-bold text-surface",
									children: "右侧"
								}) : null,
								zone.note ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-sm font-bold text-[#1a4b7a]",
									children: zone.note
								}) : null,
								zone.current ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: `ml-auto rounded-full px-2.5 py-0.5 text-[11px] font-bold ${isSupport ? "bg-[#1d7a45]/12 text-[#006747]" : "bg-[#d97706]/15 text-[#92400e]"}`,
									children: "当前区间"
								}) : dist ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: `ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${dist.tone}`,
									children: dist.text
								}) : null
							]
						}),
						zone.current && hasPrice ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mt-3 rounded-xl bg-white/75 px-3 py-2.5 border border-black/[0.04]",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "relative h-2.5 w-full overflow-hidden rounded-full",
								style: { background: barTrack },
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "absolute inset-y-0 left-0 rounded-full transition-all duration-500",
									style: {
										width: `${clampPct}%`,
										background: barFill,
										opacity: .7
									}
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[2.5px] shadow-sm transition-all duration-500",
									style: {
										left: `${clampPct}%`,
										background: barFill,
										borderColor: dotRing
									}
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mt-1.5 flex items-center justify-between text-[11px] tabular-nums text-faint",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["下沿 ", zone.low] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "font-bold",
										style: { color: barFill },
										children: [
											"现价 ",
											price.toFixed(2),
											inRange ? ` · 位于区间 ${Math.round(pct)}%` : nearRange && price < low ? " · 低于区间" : " · 高于区间"
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["上沿 ", zone.high] })
								]
							})]
						}) : null
					]
				}, `${title}-${zone.low}-${zone.high}-${zone.note}`);
			})
		})
	] });
}
function StrengthMark({ strength, large = false }) {
	const tone = strength === "超强" ? "bg-[#c41e16] text-white" : strength === "强" ? "bg-[#fde8e6] text-[#c41e16]" : strength === "中" ? "bg-[#fff3c4] text-[#8a6200]" : strength === "小" ? "bg-[#e5f6ea] text-[#1d7a45]" : "";
	if (!tone) return null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
		className: `${large ? "inline-flex h-9 min-w-9 items-center justify-center px-2.5 text-sm font-semibold" : "inline-flex h-6 min-w-6 items-center justify-center px-2 text-xs font-semibold"} rounded-full ${tone}`,
		children: strength
	});
}
//#endregion
export { ZoneChain as t };
