import { o as __toESM } from "../_runtime.mjs";
import { Z as require_react, w as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { n as createServerFn } from "./ssr.mjs";
import { t as createSsrRpc } from "./createSsrRpc-D75-wYbG.mjs";
import { a as firstArrival, u as noteStockClick } from "./access-BQuRc2aQ.mjs";
import { c as parseValueBand, i as isRightBreak, l as rightBreakZone, n as etDateLabel, o as listedBoard, s as parseBrief, t as currentZoneLabel, u as usEasternStamp } from "./brief-BecoVJF8.mjs";
import { a as getYahooFacts, i as getBoardSparks } from "./yahoo-HaUMtrx3.mjs";
import { t as WelcomeSplash } from "./welcome-splash-qmz3iMYO.mjs";
import { t as TickerLogo } from "./ticker-logo-zHJUc61q.mjs";
import { l as listHome, o as getLevel } from "./levels-YfXnoSUx.mjs";
import { t as ZoneChain } from "./zones-YXGhEVb3.mjs";
import { t as RequireAccess } from "./require-access-D9SEGxIv.mjs";
import { i as syncPatternMarks, r as reviewPatterns, t as getTechCandles } from "./patterns-Dg4GPkxR.mjs";
import { t as scanStructures } from "./structures-B8BpzGpq.mjs";
import { n as useShortcutLabel } from "./router-C5VIFrTY.mjs";
import { t as WatchMark } from "./watch-mark-DYWmI1E6.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/routes-BeH04A4f.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
var btcQuote = createServerFn({ method: "GET" }).handler(createSsrRpc("56544295865268f52687671ac347c1bbf4c46a737cdf203c9f74a821007d9be7"));
var oilQuote = createServerFn({ method: "GET" }).handler(createSsrRpc("b17ad88b5f2e274eb1db8a9401e8ad7d07d26286bdae211f293d4b9f9e7f3995"));
var cnnFearGreed = createServerFn({ method: "GET" }).handler(createSsrRpc("e4188124784275ca6811a1cc2aab70e542938cadd8bc1da1646c23197c969364"));
var indicesQuote = createServerFn({ method: "GET" }).handler(createSsrRpc("8ecacff27521623dc93b8b24034c1bdd903b2f1f30fcca8fcc84cd51d920d530"));
var indexQuote = createServerFn({ method: "GET" }).validator((input) => {
	const symbol = String(input?.symbol ?? "");
	if (symbol !== "^VIX" && symbol !== "DX-Y.NYB") throw new Error("无效代码");
	return { symbol };
}).handler(createSsrRpc("4b07d22a5b158043c5b89cae07f8d336afde0d21cc030d64e860fe7f27f32e34"));
function dayOf(ms) {
	const parts = new Intl.DateTimeFormat("en-US", {
		timeZone: "America/New_York",
		year: "numeric",
		month: "2-digit",
		day: "2-digit"
	}).formatToParts(new Date(ms));
	const part = (type) => parts.find((item) => item.type === type)?.value ?? "";
	return `${part("year")}-${part("month")}-${part("day")}`;
}
function monthDay(value) {
	const parts = value.split("-");
	return parts.length >= 3 ? `${parts[1]}-${parts[2]}` : value;
}
function MiniCandles({ bars, labels }) {
	const low = Math.min(...bars.map((bar) => bar.l));
	const high = Math.max(...bars.map((bar) => bar.h));
	const span = high - low || 1;
	const width = 168;
	const height = 188;
	const gap = 14;
	const body = 28;
	const start = (width - (bars.length * body + (bars.length - 1) * gap)) / 2;
	const y = (price) => 8 + (high - price) / span * 156;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", {
		viewBox: `0 0 ${width} ${height}`,
		className: "mx-auto h-48 w-40",
		"aria-hidden": "true",
		children: bars.map((bar, index) => {
			const x = start + index * 42 + body / 2;
			const color = bar.c >= bar.o ? "#1d7a45" : "#c41e16";
			const top = y(Math.max(bar.o, bar.c));
			const bottom = y(Math.min(bar.o, bar.c));
			return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", { children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("line", {
					x1: x,
					x2: x,
					y1: y(bar.h),
					y2: y(bar.l),
					stroke: color,
					strokeWidth: "2.2"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
					x: x - body / 2,
					y: top,
					width: body,
					height: Math.max(3, bottom - top),
					rx: "1.5",
					fill: color
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
					x,
					y: 182,
					textAnchor: "middle",
					fontSize: "12",
					fill: "#6e6e73",
					children: labels[index] ?? ""
				})
			] }, bar.t);
		})
	});
}
function StructureSketch({ hit }) {
	const points = hit.points;
	const low = Math.min(...points.map((point) => point.price));
	const high = Math.max(...points.map((point) => point.price));
	const span = high - low || 1;
	const width = 560;
	const height = 220;
	const pad = 28;
	const x = (index) => pad + index / Math.max(points.length - 1, 1) * 504;
	const y = (price) => 24 + (high - price) / span * 148;
	const neck = points.filter((point) => point.role === "neck");
	const path = points.map((point, index) => `${index === 0 ? "M" : "L"} ${x(index)} ${y(point.price)}`).join(" ");
	const neckLine = neck.length >= 2 ? {
		x1: x(points.indexOf(neck[0])),
		y1: y(neck[0].price),
		x2: x(points.indexOf(neck[neck.length - 1])),
		y2: y(neck[neck.length - 1].price)
	} : null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
		viewBox: `0 0 ${width} ${height}`,
		className: "mt-3 h-52 w-full",
		role: "img",
		"aria-label": hit.name,
		children: [
			neckLine ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("line", {
				x1: neckLine.x1,
				y1: neckLine.y1,
				x2: neckLine.x2,
				y2: neckLine.y2,
				stroke: "#8a6200",
				strokeDasharray: "4 4",
				strokeWidth: "1.5"
			}) : null,
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: path,
				fill: "none",
				stroke: hit.kind === "见顶" ? "#c41e16" : "#1d7a45",
				strokeWidth: "2.2"
			}),
			points.map((point, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", { children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
					cx: x(index),
					cy: y(point.price),
					r: "4",
					fill: point.role === "neck" ? "#8a6200" : "#123a6b"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("text", {
					x: x(index),
					y: index % 2 === 0 ? y(point.price) - 12 : y(point.price) + 18,
					textAnchor: "middle",
					fontSize: "11",
					fill: "#1d1d1f",
					children: [
						point.label,
						" ",
						point.price.toFixed(2)
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("text", {
					x: x(index),
					y: 210,
					textAnchor: "middle",
					fontSize: "10",
					fill: "#6e6e73",
					children: ["ET ", monthDay(point.on)]
				})
			] }, `${point.label}-${point.on}`))
		]
	});
}
function StructureCard({ daily, weekly }) {
	const hits = [...scanStructures(daily, "日K"), ...scanStructures(weekly, "周K")];
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
		className: "mt-4 rounded-2xl border border-[#e4e0d6] bg-[#f7f4ee] px-4 py-4",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
				className: "text-base font-bold text-ink",
				children: "结构判断"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-1 text-xs text-faint",
				children: "看近 250 根日K或周K。关键点标注美东日期，只作结构观察。"
			}),
			hits.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-3 text-sm text-muted",
				children: "未发现顶或底结构"
			}) : null,
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "mt-3 grid gap-3 lg:grid-cols-2",
				children: hits.map((hit) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-2xl bg-white px-3 py-3",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "text-sm font-bold text-ink",
								children: [
									hit.frame,
									" · ",
									hit.name
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: `rounded-sm border px-2 py-0.5 text-xs font-bold ${hit.kind === "见顶" ? "border-[#c41e16] text-[#c41e16]" : "border-[#1d7a45] text-[#1d7a45]"}`,
								children: hit.kind
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-1 text-xs text-[#5c6770]",
							children: hit.status
						}),
						hit.measure ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-1 text-xs font-semibold text-ink",
							children: hit.measure
						}) : null,
						hit.nearNote ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-1 text-xs font-semibold text-[#8a6200]",
							children: hit.nearNote
						}) : null,
						hit.broken ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "mt-2 rounded-lg bg-bad-soft px-2.5 py-1.5 text-xs font-medium leading-5 text-bad",
							children: [
								"美东 ",
								hit.on,
								" 出现的",
								hit.name,
								"于美东 ",
								hit.brokenOn,
								"已失效。",
								hit.brokenNote
							]
						}) : null,
						hit.missing.length > 0 && !hit.broken ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mt-2 rounded-xl bg-[#f7f4ee] px-3 py-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-xs font-semibold text-[#8a6200]",
								children: "为什么是疑似"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
								className: "mt-1 space-y-1",
								children: hit.missing.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
									className: "text-xs leading-5 text-[#8a6200]",
									children: ["缺：", item]
								}, item))
							})]
						}) : null,
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(StructureSketch, { hit }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
							className: "mt-2 space-y-1",
							children: hit.points.map((point) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
								className: "flex items-baseline justify-between gap-2 text-xs",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-medium text-ink",
										children: point.label
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-faint",
										children: ["ET ", monthDay(point.on)]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "tabular-nums text-ink",
										children: point.price.toFixed(2)
									})
								]
							}, `${point.label}-${point.on}`))
						})
					]
				}, `${hit.frame}-${hit.name}-${hit.on}`))
			})
		]
	});
}
function shortfall(explain) {
	return explain.replace(/合计\s*\d+，.*?形态(强烈|标准|及格|可观察|无效)。?/g, "").replace(/量能(强放量|明显放量|最低放量|平量)。?/g, "").trim();
}
function PatternList({ marks }) {
	const today = dayOf(Date.now());
	if (marks.length === 0) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
		className: "mt-2 text-sm text-muted",
		children: "未发现有可靠的形态"
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
		className: "mt-2 space-y-2",
		children: marks.map((mark) => {
			const broken = mark.status === "broken";
			const misplaced = Boolean(mark.placeNote);
			const quiet = misplaced && /抱线|孕线/.test(mark.name);
			const reason = shortfall(mark.explain);
			return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
				className: "space-y-1.5",
				children: [broken && !misplaced ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "rounded-lg bg-bg px-2.5 py-1.5 text-xs font-medium leading-5 text-bad",
					children: [
						"美东 ",
						mark.signalOn,
						" 出现的",
						mark.name,
						mark.brokenOn === today ? "今日" : `于美东 ${mark.brokenOn}`,
						"已击破，已经失效。"
					]
				}) : null, /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-lg bg-bg px-2.5 py-1.5",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-[1fr_auto_1fr] items-center gap-2",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "text-sm font-semibold text-ink",
									children: [mark.name, /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "ml-1.5 text-[11px] font-normal text-faint",
										children: ["美东 ", mark.signalOn]
									})]
								}),
								misplaced ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "inline-flex items-center justify-center rounded-sm border border-[#8a6200] px-2 py-0.5 text-sm font-bold leading-none text-[#8a6200]",
									children: "位置不对"
								}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: `inline-flex items-center justify-center rounded-sm border px-2 py-0.5 text-sm font-bold leading-none ${mark.kind === "止跌" ? "border-[#1d7a45] text-[#1d7a45]" : "border-[#c41e16] text-[#c41e16]"}`,
									children: mark.kind === "止跌" ? "见底" : "见顶"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: `text-right text-xs font-semibold ${mark.grade === "无效" ? "text-bad" : mark.grade === "可观察" ? "text-[#8a6200]" : "text-[#1d7a45]"}`,
									children: quiet || broken ? "" : `${mark.score}分 ${mark.name}形态${mark.grade}`
								})
							]
						}),
						misplaced ? null : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: `mt-0.5 text-[11px] font-medium leading-4 ${broken ? "text-bad" : "text-[#1d7a45]"}`,
							children: broken ? `${mark.name}被击破，已失效` : `${mark.name}有效`
						}),
						mark.placeNote ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-[11px] font-medium leading-4 text-[#8a6200]",
							children: mark.placeNote
						}) : null,
						!quiet && reason ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-[11px] leading-4 text-muted",
							children: reason
						}) : null
					]
				})]
			}, mark.id);
		})
	});
}
function weekStart(ms) {
	const [year, month, day] = dayOf(ms).split("-").map(Number);
	const date = new Date(Date.UTC(year, month - 1, day));
	const weekday = date.getUTCDay();
	date.setUTCDate(date.getUTCDate() + (weekday === 0 ? -6 : 1 - weekday));
	return date.toISOString().slice(0, 10);
}
function closedWeeks(days) {
	const groups = /* @__PURE__ */ new Map();
	for (const bar of days) {
		const key = weekStart(bar.t);
		const existing = groups.get(key);
		if (!existing) {
			groups.set(key, { ...bar });
			continue;
		}
		existing.h = Math.max(existing.h, bar.h);
		existing.l = Math.min(existing.l, bar.l);
		existing.c = bar.c;
		existing.v += bar.v;
		existing.t = bar.t;
	}
	const weeks = [...groups.values()];
	const current = weekStart(Date.now());
	return weeks.filter((bar) => {
		const weekday = new Intl.DateTimeFormat("en-US", {
			timeZone: "America/New_York",
			weekday: "short"
		}).format(new Date(bar.t));
		return weekStart(bar.t) < current || weekday === "Fri";
	});
}
function ThreeCandleCard({ ticker }) {
	const [bars, setBars] = (0, import_react.useState)(null);
	const [marks, setMarks] = (0, import_react.useState)(null);
	(0, import_react.useEffect)(() => {
		if (!ticker) return;
		let alive = true;
		setBars(null);
		setMarks(null);
		getTechCandles({ data: { ticker } }).then(async (next) => {
			if (!alive) return;
			setBars(next);
			try {
				const saved = await syncPatternMarks({ data: {
					ticker,
					bars: next
				} });
				if (alive) setMarks(saved);
			} catch {
				if (alive) setMarks([]);
			}
		}).catch(() => {
			if (!alive) return;
			setBars([]);
			setMarks([]);
		});
		return () => {
			alive = false;
		};
	}, [ticker]);
	const three = bars?.slice(-3) ?? [];
	const weeks = bars ? closedWeeks(bars) : [];
	const weekly = weeks.length >= 3 ? reviewPatterns(weeks) : [];
	const weekBars = weeks.slice(-3);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "card-shadow mt-4 rounded-3xl bg-surface px-5 py-5 md:px-6",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
				className: "flex items-center gap-2 text-base font-bold text-ink",
				children: ["有限技术参考", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "rounded-md bg-[#ececee] px-1.5 py-0.5 text-[10px] font-semibold leading-none tracking-wide text-[#3a3a3c]",
					children: "Beta"
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-1 text-xs text-faint",
				children: "该板块仅作分析，不代表任何交易意见，非投资参考！"
			}),
			bars === null ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-4 text-sm text-muted",
				children: "正在读取"
			}) : null,
			bars ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-4 grid items-stretch gap-4 md:grid-cols-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
					className: "h-full rounded-2xl border border-[#e4e0d6] bg-[#f7f4ee] px-4 py-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
							className: "text-base font-bold text-ink",
							children: "日K"
						}),
						three.length < 3 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-3 text-sm text-muted",
							children: "日K不够三根。"
						}) : null,
						three.length === 3 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mt-3 grid gap-4 md:grid-cols-[16rem_minmax(0,1fr)]",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "flex justify-center rounded-2xl bg-white px-2 py-2",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MiniCandles, {
									bars: three,
									labels: [
										"前天",
										"昨日",
										"当天"
									]
								})
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
								className: "grid gap-2",
								children: three.map((bar, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
									className: "flex flex-wrap items-baseline justify-between gap-2 text-sm",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "font-medium text-ink",
											children: [
												"前天",
												"昨日",
												"当天"
											][index]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "text-xs text-faint",
											children: ["ET ", monthDay(dayOf(bar.t))]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: `tabular-nums ${bar.c >= bar.o ? "text-[#1d7a45]" : "text-bad"}`,
											children: [
												"开 ",
												bar.o.toFixed(2),
												" 收 ",
												bar.c.toFixed(2)
											]
										})
									]
								}, bar.t))
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "mt-4 border-t border-black/5 pt-4",
							children: marks === null ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-sm text-muted",
								children: "正在记录形态"
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PatternList, { marks })
						})] }) : null
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
					className: "h-full rounded-2xl border border-[#d5e0ea] bg-[#f3f7fb] px-4 py-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
							className: "text-base font-bold text-ink",
							children: "周K"
						}),
						weekBars.length < 3 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-3 text-sm text-muted",
							children: "周K不够三根。"
						}) : null,
						weekBars.length === 3 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mt-3 grid gap-4 md:grid-cols-[16rem_minmax(0,1fr)]",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "flex justify-center rounded-2xl bg-white px-2 py-2",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MiniCandles, {
									bars: weekBars,
									labels: [
										"前两周",
										"上一周",
										"当周"
									]
								})
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
								className: "grid gap-2",
								children: weekBars.map((bar, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
									className: "flex flex-wrap items-baseline justify-between gap-2 text-sm",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "font-medium text-ink",
											children: [
												"前两周",
												"上一周",
												"当周"
											][index]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "text-xs text-faint",
											children: ["ET ", monthDay(dayOf(bar.t))]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: `tabular-nums ${bar.c >= bar.o ? "text-[#1d7a45]" : "text-bad"}`,
											children: [
												"开 ",
												bar.o.toFixed(2),
												" 收 ",
												bar.c.toFixed(2)
											]
										})
									]
								}, bar.t))
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "mt-4 border-t border-black/5 pt-4",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PatternList, { marks: weekly })
						})] }) : null
					]
				})]
			}) : null,
			bars ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RsiCard, {
				daily: bars,
				weekly: weeks
			}) : null,
			bars ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StructureCard, {
				daily: bars,
				weekly: weeks
			}) : null
		]
	});
}
function rsiSeries(closes, period) {
	if (closes.length <= period) return [];
	const out = new Array(period).fill(null);
	let gain = 0;
	let loss = 0;
	for (let i = 1; i <= period; i += 1) {
		const delta = closes[i] - closes[i - 1];
		if (delta >= 0) gain += delta;
		else loss -= delta;
	}
	let avgGain = gain / period;
	let avgLoss = loss / period;
	out.push(avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss));
	for (let i = period + 1; i < closes.length; i += 1) {
		const delta = closes[i] - closes[i - 1];
		avgGain = (avgGain * (period - 1) + Math.max(delta, 0)) / period;
		avgLoss = (avgLoss * (period - 1) + Math.max(-delta, 0)) / period;
		out.push(avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss));
	}
	return out;
}
function pivots(values, look, span = 3) {
	const found = [];
	for (let i = span; i < values.length - span; i += 1) {
		const v = values[i];
		let ok = true;
		for (let j = i - span; j <= i + span; j += 1) {
			if (j === i) continue;
			if (look === "high" ? values[j] > v : values[j] < v) {
				ok = false;
				break;
			}
		}
		if (ok) found.push(i);
	}
	return found;
}
function crosses(rsi6, rsi24) {
	const found = [];
	const length = Math.min(rsi6.length, rsi24.length);
	for (let i = 1; i < length; i += 1) {
		if (rsi6[i] == null || rsi24[i] == null || rsi6[i - 1] == null || rsi24[i - 1] == null) continue;
		const prev = rsi6[i - 1] - rsi24[i - 1];
		const now = rsi6[i] - rsi24[i];
		if (prev === 0 || now === 0 || prev * now < 0) found.push(i);
	}
	return found;
}
function findDivergence(bars, rsi6, rsi24) {
	const crossPoints = crosses(rsi6, rsi24);
	const cut = crossPoints.at(-1);
	const segmentStart = cut != null ? cut + 1 : Math.max(0, bars.length - 80);
	const highs = pivots(bars.map((bar) => bar.c), "high").filter((index) => index >= segmentStart);
	const lows = pivots(bars.map((bar) => bar.c), "low").filter((index) => index >= segmentStart);
	const repairedAfter = (pivotIndex, kind) => {
		if (crossPoints.some((point) => point > pivotIndex)) return true;
		const rsiB = rsi6[pivotIndex];
		if (rsiB == null) return false;
		for (let i = pivotIndex + 1; i < rsi6.length; i += 1) {
			if (rsi6[i] == null) continue;
			if (kind === "底背离" && rsi6[i] < rsiB) return true;
			if (kind === "顶背离" && rsi6[i] > rsiB) return true;
		}
		return false;
	};
	if (highs.length >= 2) {
		const b = highs[highs.length - 1];
		const a = highs[highs.length - 2];
		const rsiA = rsi6[a];
		const rsiB = rsi6[b];
		if (rsiA != null && rsiB != null && bars[b].c > bars[a].c && rsiB < rsiA && !repairedAfter(b, "顶背离")) return {
			kind: "顶背离",
			a,
			b,
			rsiA,
			rsiB
		};
	}
	if (lows.length >= 2) {
		const b = lows[lows.length - 1];
		const a = lows[lows.length - 2];
		const rsiA = rsi6[a];
		const rsiB = rsi6[b];
		if (rsiA != null && rsiB != null && bars[b].c < bars[a].c && rsiB > rsiA && !repairedAfter(b, "底背离")) return {
			kind: "底背离",
			a,
			b,
			rsiA,
			rsiB
		};
	}
	return null;
}
function RsiRangeBar({ v6, v24 }) {
	const c6 = Math.min(100, Math.max(0, v6));
	const c24 = v24 != null ? Math.min(100, Math.max(0, v24)) : null;
	const tone = c6 >= 80 ? "#B83B2E" : c6 <= 20 ? "#2D6A4F" : "#C6613F";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "mt-3",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "relative h-5",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "absolute inset-x-0 top-1.5 flex h-2 overflow-hidden rounded-full bg-[#EFECE4]",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "h-full w-[20%] bg-[#D4ECDF]" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "h-full w-[60%] bg-[#EFECE4]" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "h-full w-[20%] bg-[#F7D9D6]" })
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "absolute top-1 left-[20%] h-3 w-px bg-[#2D6A4F]/35" }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "absolute top-1 left-[50%] h-3 w-px bg-[#B5AFA2]/70" }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "absolute top-1 left-[80%] h-3 w-px bg-[#B83B2E]/35" }),
				c24 != null ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					title: `RSI24: ${c24.toFixed(1)}`,
					className: "absolute top-0.5 size-4 -translate-x-1/2 rounded-full border-2 border-[#3D6F8F] bg-white shadow-xs transition-all",
					style: { left: `${c24}%` }
				}) : null,
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					title: `RSI6: ${c6.toFixed(1)}`,
					className: "absolute top-0.5 size-4 -translate-x-1/2 rounded-full border-2 border-white shadow-sm transition-all",
					style: {
						left: `${c6}%`,
						background: tone
					}
				})
			]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mt-0.5 flex justify-between text-[10px] tabular-nums text-[#9A9386]",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "0" }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "text-[#2D6A4F]",
					children: "20 超卖"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "50" }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "text-[#B83B2E]",
					children: "80 超买"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "100" })
			]
		})]
	});
}
function DivergenceChart({ title, bars, rsi6, rsi24, hit }) {
	const from = Math.max(0, hit.a - 5);
	const to = Math.min(bars.length - 1, hit.b + 3);
	const slice = bars.slice(from, to + 1);
	const s6 = rsi6.slice(from, to + 1);
	const s24 = rsi24.slice(from, to + 1);
	const priceLow = Math.min(...slice.map((b) => b.l));
	const priceHigh = Math.max(...slice.map((b) => b.h));
	const valid6 = s6.filter((v) => v != null);
	const valid24 = s24.filter((v) => v != null);
	const rsiMin = Math.min(...valid6, ...valid24) - 3;
	const rsiMax = Math.max(...valid6, ...valid24) + 3;
	const width = 480;
	const padL = 8;
	const totalH = 184;
	const x = (i) => padL + (i - from) / Math.max(to - from, 1) * 464;
	const yPrice = (p) => 8 + (priceHigh - p) / (priceHigh - priceLow || 1) * 64;
	const yRsi = (v) => 8 + (rsiMax - v) / (rsiMax - rsiMin || 1) * 64;
	const pricePath = slice.map((b, i) => `${i === 0 ? "M" : "L"}${x(from + i).toFixed(1)} ${yPrice(b.c).toFixed(1)}`).join(" ");
	const path6 = s6.map((v, i) => v == null ? "" : `${i === 0 || s6[i - 1] == null ? "M" : "L"}${x(from + i).toFixed(1)} ${yRsi(v).toFixed(1)}`).filter(Boolean).join(" ");
	const path24 = s24.map((v, i) => v == null ? "" : `${i === 0 || s24[i - 1] == null ? "M" : "L"}${x(from + i).toFixed(1)} ${yRsi(v).toFixed(1)}`).filter(Boolean).join(" ");
	const isTop = hit.kind === "顶背离";
	const accent = isTop ? "#B83B2E" : "#2D6A4F";
	const dateA = monthDay(dayOf(bars[hit.a].t));
	const dateB = monthDay(dayOf(bars[hit.b].t));
	const priceA = bars[hit.a].c;
	const priceB = bars[hit.b].c;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "mt-3 rounded-2xl border border-[#E6E1D6] bg-white p-4",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center justify-between border-b border-[#EFECE4] pb-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "text-sm font-semibold text-[#141413]",
					children: title
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: `rounded-full px-2 py-0.5 text-xs font-semibold ${isTop ? "bg-[#FBECEB] text-[#B83B2E]" : "bg-[#EAF4EE] text-[#2D6A4F]"}`,
					children: hit.kind
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-2 flex items-center gap-4 text-xs tabular-nums text-[#6B665C]",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "flex items-center gap-1",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "inline-block h-0.5 w-4 rounded bg-[#141413]" }), "股价"]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "flex items-center gap-1",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "inline-block h-0.5 w-4 rounded",
							style: { background: accent }
						}), "RSI6"]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "flex items-center gap-1",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "inline-block h-0.5 w-4 rounded border-b border-dashed border-[#3D6F8F]" }), "RSI24"]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
						"ET ",
						dateA,
						" → ",
						dateB
					] })
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
				viewBox: `0 0 ${width} ${totalH}`,
				className: "mt-2 w-full",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
						d: pricePath,
						fill: "none",
						stroke: "#141413",
						strokeWidth: "1.5"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
						cx: x(hit.a),
						cy: yPrice(priceA),
						r: "4",
						fill: accent
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
						cx: x(hit.b),
						cy: yPrice(priceB),
						r: "4",
						fill: accent
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("line", {
						x1: x(hit.a),
						y1: yPrice(priceA),
						x2: x(hit.b),
						y2: yPrice(priceB),
						stroke: "#B83B2E",
						strokeWidth: "1.5"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
						x: width / 2,
						y: 78,
						textAnchor: "middle",
						className: "fill-[#8A8377] text-[10px]",
						children: "股价"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", {
						transform: `translate(0, 88)`,
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
								d: path24,
								fill: "none",
								stroke: "#3D6F8F",
								strokeWidth: "1.2",
								strokeDasharray: "4 2"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
								d: path6,
								fill: "none",
								stroke: accent,
								strokeWidth: "1.8"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
								cx: x(hit.a),
								cy: yRsi(hit.rsiA),
								r: "4",
								fill: accent
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
								cx: x(hit.b),
								cy: yRsi(hit.rsiB),
								r: "4",
								fill: accent
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("line", {
								x1: x(hit.a),
								y1: yRsi(hit.rsiA),
								x2: x(hit.b),
								y2: yRsi(hit.rsiB),
								stroke: "#B83B2E",
								strokeWidth: "1.5"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
								x: width / 2,
								y: 78,
								textAnchor: "middle",
								className: "fill-[#8A8377] text-[10px]",
								children: "RSI6 / RSI24"
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
						x: x(hit.a),
						y: 182,
						textAnchor: "middle",
						className: "fill-[#6B665C] text-[9px]",
						children: dateA
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
						x: x(hit.b),
						y: 182,
						textAnchor: "middle",
						className: "fill-[#6B665C] text-[9px]",
						children: dateB
					})
				]
			})
		]
	});
}
function RsiPane({ title, bars, r6, r24, hit }) {
	const v6 = r6.at(-1);
	const v24 = r24.at(-1);
	const spread = v6 != null && v24 != null ? v6 - v24 : null;
	const status = v6 == null ? {
		label: "数据不足",
		tone: "bg-[#F2EFE8] text-[#8A8377]"
	} : v6 >= 80 ? {
		label: "超买",
		tone: "bg-[#FBECEB] text-[#B83B2E]"
	} : v6 <= 20 ? {
		label: "超卖",
		tone: "bg-[#EAF4EE] text-[#2D6A4F]"
	} : {
		label: "正常",
		tone: "bg-[#F2EFE8] text-[#6B665C]"
	};
	const numColor = v6 == null ? "text-[#141413]" : v6 >= 80 ? "text-[#B83B2E]" : v6 <= 20 ? "text-[#2D6A4F]" : "text-[#141413]";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "rounded-2xl border border-[#E6E1D6] bg-white p-4 shadow-[0_2px_10px_rgba(20,20,19,0.03)]",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-center justify-between gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-sm font-semibold text-[#141413]",
						children: title
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: `rounded-full px-2 py-0.5 text-[11px] font-semibold ${status.tone}`,
						children: status.label
					})]
				}), hit ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: `rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${hit.kind === "顶背离" ? "bg-[#FBECEB] text-[#B83B2E]" : "bg-[#EAF4EE] text-[#2D6A4F]"}`,
					children: ["发现", hit.kind]
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "text-[11px] text-[#9A9386]",
					children: "暂无背离"
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-3 flex flex-wrap items-baseline justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-baseline gap-2.5",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: `text-3xl font-semibold tabular-nums tracking-tight leading-none ${numColor}`,
						children: v6 != null ? v6.toFixed(1) : "—"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "inline-flex items-center gap-1 text-xs font-medium text-[#6B665C]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "size-2 rounded-full bg-[#C6613F]" }), "RSI6"]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-3 text-xs tabular-nums",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "inline-flex items-center gap-1.5 text-[#544F46]",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "size-2 rounded-full border-[1.5px] border-[#3D6F8F] bg-white" }),
							"RSI24 ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
								className: "font-semibold text-[#141413]",
								children: v24 != null ? v24.toFixed(1) : "—"
							})
						]
					}), spread != null ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: `rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${spread > 0 ? "bg-[#EAF4EE] text-[#2D6A4F]" : spread < 0 ? "bg-[#FBECEB] text-[#B83B2E]" : "bg-[#F2EFE8] text-[#6B665C]"}`,
						children: [spread > 0 ? "+" : "", spread.toFixed(1)]
					}) : null]
				})]
			}),
			v6 != null ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RsiRangeBar, {
				v6,
				v24
			}) : null
		]
	});
}
function RsiCard({ daily, weekly }) {
	const dailyCloses = daily.map((bar) => bar.c);
	const weeklyCloses = weekly.map((bar) => bar.c);
	const dailyR6 = rsiSeries(dailyCloses, 6);
	const dailyR24 = rsiSeries(dailyCloses, 24);
	const weeklyR6 = rsiSeries(weeklyCloses, 6);
	const weeklyR24 = rsiSeries(weeklyCloses, 24);
	const dailyHit = daily.length > 30 ? findDivergence(daily, dailyR6, dailyR24) : null;
	const weeklyHit = weekly.length > 30 ? findDivergence(weekly, weeklyR6, weeklyR24) : null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
		className: "mt-4 rounded-2xl border border-[#E6E1D6] bg-[#FAF9F5] px-4 py-4 sm:px-5 sm:py-5",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-baseline justify-between gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
					className: "text-base font-bold text-[#141413]",
					children: "RSI 背离"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-0.5 text-xs text-[#8A8377]",
					children: "RSI6 / RSI24"
				})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-3 text-[11px] text-[#7A7469]",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "inline-flex items-center gap-1.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "h-0.5 w-3 rounded-full bg-[#C6613F]" }), "RSI6"]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "inline-flex items-center gap-1.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "h-0.5 w-3 rounded-full bg-[#3D6F8F]" }), "RSI24"]
					})]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-3.5 grid items-start gap-3.5 md:grid-cols-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RsiPane, {
					title: "日线",
					bars: daily,
					r6: dailyR6,
					r24: dailyR24,
					hit: dailyHit
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RsiPane, {
					title: "周线",
					bars: weekly,
					r6: weeklyR6,
					r24: weeklyR24,
					hit: weeklyHit
				})]
			}),
			dailyHit ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(DivergenceChart, {
				title: "日线",
				bars: daily,
				rsi6: dailyR6,
				rsi24: dailyR24,
				hit: dailyHit
			}) : null,
			weeklyHit ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(DivergenceChart, {
				title: "周线",
				bars: weekly,
				rsi6: weeklyR6,
				rsi24: weeklyR24,
				hit: weeklyHit
			}) : null
		]
	});
}
var boards = [
	{
		key: "右侧突破",
		title: "Breakout",
		subtitle: "放量站上右侧突破区",
		tone: "text-[#006747]",
		topBar: "bg-[#1d7a45]",
		bar: "bg-[#1d7a45]"
	},
	{
		key: "破位走空",
		title: "Breakdown",
		subtitle: "跌破核心支撑走空",
		tone: "text-[#9b1c1c]",
		topBar: "bg-[#c41e16]",
		bar: "bg-[#c41e16]"
	},
	{
		key: "破位走弱",
		title: "Weakening",
		subtitle: "跌破趋势支撑转弱",
		tone: "text-[#c2410c]",
		topBar: "bg-[#ea580c]",
		bar: "bg-[#ea580c]"
	}
];
function money(value, digits = 2) {
	return value.toLocaleString("en-US", {
		minimumFractionDigits: digits,
		maximumFractionDigits: digits
	});
}
function FearGreed() {
	const [data, setData] = (0, import_react.useState)(null);
	(0, import_react.useEffect)(() => {
		let alive = true;
		const load = async () => {
			try {
				const result = await cnnFearGreed();
				if (alive && result) setData(result);
			} catch {}
		};
		const isTradingDay = () => {
			const day = new Date((/* @__PURE__ */ new Date()).toLocaleString("en-US", { timeZone: "America/New_York" })).getDay();
			return day >= 1 && day <= 5;
		};
		load();
		const id = setInterval(() => {
			if (isTradingDay()) load();
		}, 3e5);
		return () => {
			alive = false;
			clearInterval(id);
		};
	}, []);
	if (!data) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-[116px] animate-pulse rounded-3xl bg-gradient-to-br from-[#cc0000] to-[#990000]" });
	const labels = {
		"extreme fear": "极度恐惧",
		fear: "恐惧",
		neutral: "中性",
		greed: "贪婪",
		"extreme greed": "极度贪婪"
	};
	const score = Math.max(0, Math.min(100, data.score));
	const needleDeg = -90 + score / 100 * 180;
	const activeSeg = score <= 25 ? 0 : score <= 45 ? 1 : score <= 55 ? 2 : score <= 75 ? 3 : 4;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "relative flex h-[116px] items-center gap-3 overflow-hidden rounded-3xl bg-gradient-to-br from-[#cc0000] via-[#b80000] to-[#8f0000] px-3.5 py-3 text-white card-shadow board-lift",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "pointer-events-none absolute -top-8 -right-8 size-28 rounded-full bg-white/[0.06]" }),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "pointer-events-none absolute -right-1 -bottom-2.5 text-[42px] font-black leading-none tracking-tighter text-white/[0.14] select-none",
				children: "CNN"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "relative flex w-[92px] shrink-0 flex-col items-center justify-center",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
					viewBox: "0 0 120 72",
					className: "w-[92px] overflow-visible",
					"aria-hidden": "true",
					children: [
						[
							{
								d: "M 16 60 A 44 44 0 0 1 24.4 34.1",
								color: "rgba(255,255,255,0.38)"
							},
							{
								d: "M 27.6 30.3 A 44 44 0 0 1 46.4 18.2",
								color: "rgba(255,255,255,0.52)"
							},
							{
								d: "M 51.2 16.9 A 44 44 0 0 1 68.8 16.9",
								color: "rgba(255,255,255,0.68)"
							},
							{
								d: "M 73.6 18.2 A 44 44 0 0 1 92.4 30.3",
								color: "rgba(255,255,255,0.84)"
							},
							{
								d: "M 95.6 34.1 A 44 44 0 0 1 104 60",
								color: "#ffffff"
							}
						].map((seg, idx) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
							d: seg.d,
							fill: "none",
							stroke: idx === activeSeg ? "#ffffff" : seg.color,
							strokeWidth: idx === activeSeg ? "9.5" : "7",
							strokeLinecap: "round",
							opacity: idx === activeSeg ? 1 : .48
						}, idx)),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("g", {
							style: {
								transform: `rotate(${needleDeg}deg)`,
								transformOrigin: "60px 60px",
								transition: "transform 0.7s cubic-bezier(0.22, 1, 0.36, 1)"
							},
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("polygon", {
								points: "58,60 62,60 60.6,23 59.4,23",
								fill: "#ffffff"
							})
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
							cx: "60",
							cy: "60",
							r: "5",
							fill: "#ffffff"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
							cx: "60",
							cy: "60",
							r: "2.2",
							fill: "#b80000"
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "-mt-0.5 text-lg font-extrabold leading-none tabular-nums text-white",
					children: score
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "relative min-w-0 flex-1",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-[10px] font-bold uppercase tracking-[0.14em] text-white/75",
						children: "Fear & Greed"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-0.5 text-sm font-bold text-white",
						children: labels[data.rating] ?? data.rating
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "mt-1 text-xs tabular-nums text-white/80",
						children: [
							"昨日 ",
							data.prev,
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "ml-1.5 font-semibold text-white",
								children: score > data.prev ? "↑" : score < data.prev ? "↓" : "→"
							})
						]
					})
				]
			})
		]
	});
}
function BtcCard() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LiveCard, { kind: "btc" });
}
function VixCard() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LiveCard, { kind: "vix" });
}
function WtiCard() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LiveCard, { kind: "wti" });
}
function DxyCard() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LiveCard, { kind: "dxy" });
}
function IndicesCard() {
	const [data, setData] = (0, import_react.useState)(null);
	const [pair, setPair] = (0, import_react.useState)(0);
	(0, import_react.useEffect)(() => {
		let alive = true;
		const load = async () => {
			try {
				const results = await indicesQuote();
				if (alive && results.length > 0) setData(results);
			} catch {}
		};
		load();
		const id = setInterval(load, 2e3);
		return () => {
			alive = false;
			clearInterval(id);
		};
	}, []);
	(0, import_react.useEffect)(() => {
		if (!data || data.length < 4) return;
		const id = setInterval(() => setPair((p) => (p + 1) % 2), 5e3);
		return () => clearInterval(id);
	}, [data]);
	if (!data || data.length === 0) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-[116px] animate-pulse rounded-3xl bg-gradient-to-br from-[#f0fdf4] to-[#dcfce7]" });
	const shown = data.slice(pair * 2, pair * 2 + 2);
	const anyDown = shown.some((item) => item.change < 0);
	const bg = anyDown ? "border-[#ef4444]/20 bg-gradient-to-br from-[#fef2f2] via-white to-[#fee2e2]" : "border-[#22c55e]/20 bg-gradient-to-br from-[#f0fdf4] via-white to-[#dcfce7]";
	const accent = anyDown ? "text-[#991b1b]" : "text-[#166534]";
	const badgeBg = anyDown ? "bg-[#ef4444]/15 text-[#991b1b]" : "bg-[#22c55e]/15 text-[#166534]";
	const iconColor = anyDown ? "text-[#ef4444]/15" : "text-[#22c55e]/15";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: `relative flex h-[116px] flex-col justify-between overflow-hidden rounded-3xl border px-4 py-3 card-shadow board-lift ${bg}`,
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", {
				className: `absolute right-2 top-2 size-12 ${iconColor}`,
				viewBox: "0 0 24 24",
				fill: "currentColor",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M3 13h2v8H3zm4-6h2v14H7zm4-4h2v18h-2zm4 8h2v10h-2zm4-6h2v16h-2z" })
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "relative flex items-center justify-between",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: `text-sm font-bold tracking-wide ${accent}`,
					children: "指数"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: `rounded-full px-2 py-0.5 text-[10px] font-semibold ${badgeBg}`,
					children: "YAHOO"
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "relative flex flex-col gap-1",
				children: shown.map((item) => {
					const up = item.change > 0;
					const tone = up ? "text-[#008f4c]" : "text-bad";
					const changeBg = up ? "bg-[#e7f6ee] text-[#008f4c]" : "bg-[#fdecec] text-bad";
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: `flex items-center gap-1 text-xs font-medium ${accent}`,
							children: [item.name, /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "rounded bg-black/5 px-1 py-0.5 text-[9px] opacity-70",
								children: item.session
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: `text-lg font-bold tabular-nums ${tone}`,
								children: item.price.toLocaleString(void 0, { maximumFractionDigits: 0 })
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: `rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${changeBg}`,
								children: [
									up ? "+" : "",
									item.change.toFixed(2),
									"%"
								]
							})]
						})]
					}, item.name);
				})
			})
		]
	});
}
function AssetWatermark({ kind }) {
	if (kind === "wti") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", {
		viewBox: "0 0 64 64",
		"aria-hidden": "true",
		className: "pointer-events-none absolute -right-2 -bottom-2 size-20 text-[#926115]/[0.11]",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
			fill: "currentColor",
			d: "M32 6C32 6 16 24.4 16 37a16 16 0 0 0 32 0C48 24.4 32 6 32 6zm-5.5 35.5a6.5 6.5 0 0 1-3.8-5.9c0-2.1.8-4.5 2-6.8-.1 3.7 1.3 7.5 4.2 10.2.8.7.2 2.9-2.4 2.5z"
		})
	});
	if (kind === "btc") return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
		viewBox: "0 0 64 64",
		"aria-hidden": "true",
		className: "pointer-events-none absolute -right-2 -bottom-2 size-20 text-[#d48806]/[0.11]",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
			cx: "32",
			cy: "32",
			r: "24",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "3.5"
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
			fill: "currentColor",
			d: "M35.5 28.8c1.9-.9 3-2.5 2.7-4.8-.4-2.8-2.6-4-6.2-4.2V16h-2.6v3.7h-2.1V16h-2.6v3.7h-4.7v2.7h2.1c1 0 1.3.5 1.3 1.2v16.7c0 .7-.3 1.2-1.2 1.2h-2.2V44h4.7v4h2.6v-4h2.1v4h2.6v-4c4.7-.3 7.6-2.2 8-5.8.3-2.9-1-4.8-3.7-5.4zm-6.1-6.3c2.2 0 4 .5 4 2.6s-1.8 2.6-4 2.6h-2.1v-5.2h2.1zm.5 18.8h-2.6v-6h2.6c2.6 0 4.6.6 4.6 3s-2 3-4.6 3z"
		})]
	});
	if (kind === "vix") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", {
		viewBox: "0 0 64 64",
		"aria-hidden": "true",
		className: "pointer-events-none absolute -right-1 -bottom-2 size-20 text-[#4f46e5]/[0.11]",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "3.8",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			d: "M6 36h10l6-16 8 28 8-34 7 22h13"
		})
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
		viewBox: "0 0 64 64",
		"aria-hidden": "true",
		className: "pointer-events-none absolute -right-2 -bottom-2 size-20 text-[#1d4ed8]/[0.1]",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "32",
				cy: "32",
				r: "22",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "3"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ellipse", {
				cx: "32",
				cy: "32",
				rx: "10",
				ry: "22",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "2.4"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M10 32h44M14 21h36M14 43h36",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "2.2"
			})
		]
	});
}
var liveStyle = {
	btc: {
		title: "BTC/USDT",
		source: "BINANCE",
		accent: "text-[#b7791f]",
		badge: "bg-[#f0b90b]/15 text-[#9c6709]",
		bg: "border-[#f0b90b]/20 bg-gradient-to-br from-[#fffcf2] via-white to-[#fff5d6]",
		prefix: "$",
		every: 500
	},
	vix: {
		title: "VIX",
		source: "CBOE",
		accent: "text-[#4338ca]",
		badge: "bg-[#4f46e5]/10 text-[#4338ca]",
		bg: "border-[#4f46e5]/15 bg-gradient-to-br from-[#f6f7ff] via-white to-[#eceeff]",
		prefix: "",
		every: 1e4
	},
	wti: {
		title: "WTI 原油",
		source: "BINANCE",
		accent: "text-[#8a5a14]",
		badge: "bg-[#b47b2b]/15 text-[#7c4d0e]",
		bg: "border-[#b47b2b]/20 bg-gradient-to-br from-[#fdf9f2] via-white to-[#f7ecd8]",
		prefix: "$",
		every: 500
	},
	dxy: {
		title: "DXY",
		source: "ICE",
		accent: "text-[#1e40af]",
		badge: "bg-[#2563eb]/10 text-[#1e40af]",
		bg: "border-[#2563eb]/15 bg-gradient-to-br from-[#f3f8ff] via-white to-[#e6f0ff]",
		prefix: "",
		every: 1e4
	}
};
function LiveCard({ kind }) {
	const style = liveStyle[kind];
	const [quote, setQuote] = (0, import_react.useState)(null);
	(0, import_react.useEffect)(() => {
		let alive = true;
		const pull = () => {
			(kind === "btc" ? btcQuote() : kind === "wti" ? oilQuote() : indexQuote({ data: { symbol: kind === "dxy" ? "DX-Y.NYB" : "^VIX" } })).then((next) => {
				if (alive && next) setQuote(next);
			}).catch(() => void 0);
		};
		pull();
		const id = setInterval(pull, style.every);
		return () => {
			alive = false;
			clearInterval(id);
		};
	}, [kind, style.every]);
	const up = (quote?.change ?? 0) > 0;
	const down = (quote?.change ?? 0) < 0;
	const tone = up ? "text-[#008f4c]" : down ? "text-bad" : "text-ink";
	const changeBg = up ? "bg-[#e7f6ee] text-[#008f4c]" : down ? "bg-[#fdecec] text-bad" : "bg-black/[0.05] text-muted";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: `relative flex h-[116px] flex-col justify-between overflow-hidden rounded-3xl border px-4 py-3.5 card-shadow board-lift ${style.bg}`,
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(AssetWatermark, { kind }),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "relative flex items-center justify-between gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: `text-sm font-bold tracking-wide ${style.accent}`,
					children: style.title
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: `rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide ${style.badge}`,
					children: style.source
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: `relative text-2xl font-bold tabular-nums leading-none tracking-tight ${tone}`,
				children: quote ? `${style.prefix}${money(quote.price)}` : "—"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "relative flex items-center",
				children: quote ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: `inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${changeBg}`,
					children: [
						quote.change > 0 ? "+" : "",
						money(quote.change),
						"  ",
						quote.percent > 0 ? "+" : "",
						quote.percent.toFixed(2),
						"%"
					]
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "text-xs text-faint",
					children: "连接中…"
				})
			})
		]
	});
}
function SearchGlass({ color = false }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
		viewBox: "0 0 24 24",
		"aria-hidden": "true",
		className: color ? "search-glass-color absolute inset-0 size-9" : "size-9",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "10.5",
				cy: "10.5",
				r: "6.25",
				fill: "none",
				stroke: color ? "url(#gemini-glass)" : "currentColor",
				strokeWidth: "2.6"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M15.2 15.2 20 20",
				fill: "none",
				stroke: color ? "url(#gemini-glass)" : "currentColor",
				strokeWidth: "2.6",
				strokeLinecap: "round"
			}),
			color ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("defs", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("linearGradient", {
				id: "gemini-glass",
				x1: "2",
				y1: "2",
				x2: "22",
				y2: "22",
				gradientUnits: "userSpaceOnUse",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("stop", {
						offset: "0%",
						stopColor: "#4285F4"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("stop", {
						offset: "38%",
						stopColor: "#9B72CB"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("stop", {
						offset: "68%",
						stopColor: "#D96570"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("stop", {
						offset: "100%",
						stopColor: "#F4B400"
					})
				]
			}) }) : null
		]
	});
}
function initialQuery() {
	if (typeof window === "undefined") return "";
	return new URLSearchParams(window.location.search).get("q")?.trim() ?? "";
}
function Home() {
	const [rows, setRows] = (0, import_react.useState)(null);
	const [moves, setMoves] = (0, import_react.useState)([]);
	const [exits, setExits] = (0, import_react.useState)([]);
	const [entered, setEntered] = (0, import_react.useState)({});
	const [sparks, setSparks] = (0, import_react.useState)({});
	const [failed, setFailed] = (0, import_react.useState)(false);
	const [query, setQuery] = (0, import_react.useState)(initialQuery);
	const [submitted, setSubmitted] = (0, import_react.useState)(initialQuery);
	const [focus, setFocus] = (0, import_react.useState)(null);
	const [spark, setSpark] = (0, import_react.useState)(0);
	const [hello, setHello] = (0, import_react.useState)("");
	const glassWave = (0, import_react.useRef)(0);
	const keys = useShortcutLabel();
	(0, import_react.useEffect)(() => {
		const oauth = sessionStorage.getItem("mt-oauth-hello") === "1";
		const back = sessionStorage.getItem("mt-welcome-back") === "1";
		if (!oauth && !back) return;
		sessionStorage.removeItem("mt-oauth-hello");
		sessionStorage.removeItem("mt-welcome-back");
		firstArrival().then((row) => {
			const key = row?.id ? `mt-welcomed:${row.id}` : "";
			const seen = key ? localStorage.getItem(key) === "1" : false;
			if (row?.fresh && row.id && !seen) {
				localStorage.setItem(key, "1");
				setHello("new");
				return;
			}
			setHello("back");
		}).catch(() => setHello("back"));
	}, []);
	(0, import_react.useEffect)(() => {
		let alive = true;
		const q = initialQuery();
		if (q) getLevel({ data: { ticker: q } }).then((level) => {
			if (!alive || !level) return;
			setRows([level]);
		}).catch(() => void 0);
		listHome().then((next) => {
			if (!alive) return;
			setRows(next.levels);
			setMoves(next.moves);
			setExits(next.exits ?? []);
			setEntered(next.boardEntered ?? {});
		}).catch(() => {
			if (alive) setFailed(true);
		});
		return () => {
			alive = false;
		};
	}, []);
	(0, import_react.useEffect)(() => {
		const reset = () => {
			setQuery("");
			setSubmitted("");
			setFocus(null);
		};
		const find = (event) => {
			const ticker = String(event.detail ?? "").trim();
			if (!ticker) return;
			setFocus(null);
			setQuery(ticker);
			setSubmitted(ticker);
		};
		window.addEventListener("app-home", reset);
		window.addEventListener("app-find", find);
		return () => {
			window.removeEventListener("app-home", reset);
			window.removeEventListener("app-find", find);
		};
	}, []);
	const needle = submitted.trim().toLowerCase();
	const shown = (0, import_react.useMemo)(() => {
		if (!needle || !rows) return null;
		return rows.find((level) => level.ticker.toLowerCase() === needle || level.name.toLowerCase() === needle) ?? rows.find((level) => level.ticker.toLowerCase().includes(needle) || level.name.toLowerCase().includes(needle)) ?? null;
	}, [needle, rows]);
	(0, import_react.useEffect)(() => {
		if (!shown?.ticker) return;
		noteStockClick({ data: { ticker: shown.ticker } }).catch(() => void 0);
		window.dispatchEvent(new CustomEvent("app-stock", { detail: shown.ticker }));
		const url = `/?q=${encodeURIComponent(shown.ticker)}`;
		if (window.location.search !== `?q=${encodeURIComponent(shown.ticker)}`) {
			if (!sessionStorage.getItem("mt-home-scroll")) sessionStorage.setItem("mt-home-scroll", String(window.scrollY));
			window.history.pushState({ q: shown.ticker }, "", url);
		}
		return () => {
			window.dispatchEvent(new CustomEvent("app-stock", { detail: "" }));
		};
	}, [shown?.ticker]);
	(0, import_react.useEffect)(() => {
		const onPop = () => {
			const q = new URLSearchParams(window.location.search).get("q") ?? "";
			setQuery(q);
			setSubmitted(q);
			if (!q) {
				const saved = sessionStorage.getItem("mt-home-scroll");
				if (saved) {
					const y = Number(saved);
					if (Number.isFinite(y) && y > 0) requestAnimationFrame(() => window.scrollTo({
						top: y,
						behavior: "instant"
					}));
					sessionStorage.removeItem("mt-home-scroll");
				}
			}
		};
		window.addEventListener("popstate", onPop);
		return () => window.removeEventListener("popstate", onPop);
	}, []);
	(0, import_react.useEffect)(() => {
		if (shown) return;
		const saved = sessionStorage.getItem("mt-home-scroll");
		if (!saved) return;
		const y = Number(saved);
		if (!Number.isFinite(y) || y <= 0) return;
		sessionStorage.removeItem("mt-home-scroll");
		requestAnimationFrame(() => window.scrollTo({
			top: y,
			behavior: "instant"
		}));
	}, [shown]);
	function openStock(ticker) {
		sessionStorage.setItem("mt-home-scroll", String(window.scrollY));
		setQuery(ticker);
		setSubmitted(ticker);
	}
	function search(event) {
		event.preventDefault();
		sessionStorage.setItem("mt-home-scroll", String(window.scrollY));
		const wave = glassWave.current + 1;
		glassWave.current = wave;
		setSpark(wave);
		window.setTimeout(() => {
			if (glassWave.current === wave) setSpark(0);
		}, 1600);
		setFocus(null);
		setSubmitted(query.trim());
	}
	const grouped = (0, import_react.useMemo)(() => {
		const map = {
			右侧突破: [],
			破位走空: [],
			破位走弱: []
		};
		for (const level of rows ?? []) {
			const board = listedBoard(level.brief, level.lastClose, level.lastOpen, level.rightPhase === "in" || level.rightPhase === "watch");
			if (board) map[board].push(level);
		}
		const rank = (level) => entered[level.ticker.toUpperCase()] || "";
		for (const key of Object.keys(map)) map[key].sort((a, b) => rank(b).localeCompare(rank(a)));
		return map;
	}, [rows, entered]);
	const holdings = (0, import_react.useMemo)(() => (rows ?? []).filter((level) => level.rightPhase === "in"), [rows]);
	const sparkKey = (0, import_react.useMemo)(() => {
		const tickers = [
			...holdings.map((level) => level.ticker),
			...grouped["右侧突破"].slice(0, 8).map((level) => level.ticker),
			...grouped["破位走空"].slice(0, 8).map((level) => level.ticker),
			...grouped["破位走弱"].slice(0, 8).map((level) => level.ticker)
		];
		return [...new Set(tickers.map((ticker) => ticker.toUpperCase()))].slice(0, 40).join(",");
	}, [holdings, grouped]);
	(0, import_react.useEffect)(() => {
		const unique = sparkKey.split(",").filter(Boolean);
		if (!unique.length) return;
		let alive = true;
		getBoardSparks({ data: { tickers: unique } }).then((next) => {
			if (alive) setSparks(next);
		}).catch(() => void 0);
		return () => {
			alive = false;
		};
	}, [sparkKey]);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(RequireAccess, { children: [hello ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(WelcomeSplash, {
		line: hello === "back" ? "歡迎回來" : "歡迎",
		onDone: () => setHello("")
	}) : null, /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
		className: "mx-auto max-w-7xl px-4 pb-12 sm:px-5 md:pb-16",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: shown || needle ? "hidden" : void 0,
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
					className: "mx-auto w-full max-w-xl pb-1 pt-8 text-center md:pt-12",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h1", {
							className: "font-latin text-4xl font-medium tracking-[0.04em] text-[#006747] md:text-5xl",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-ink",
									children: "F"
								}),
								"ind ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-ink",
									children: "a"
								}),
								" ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-ink",
									children: "S"
								}),
								"tock"
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
							onSubmit: search,
							className: "mx-auto mt-5 flex items-center gap-2 text-left",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "relative min-w-0 flex-1",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "sr-only",
										children: "Search ticker or name"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										id: "stock-search",
										value: query,
										placeholder: "Search ticker or name, e.g. TSM",
										autoComplete: "off",
										onChange: (event) => setQuery(event.target.value),
										className: "h-14 w-full rounded-full border border-black/10 bg-white px-6 pr-20 text-lg text-ink shadow-sm outline-none placeholder:text-faint"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("kbd", {
										className: "pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 rounded-md border border-black/10 bg-white/90 px-1.5 py-0.5 text-[11px] tracking-wide text-faint",
										children: keys
									})
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "submit",
								"aria-label": "Search",
								className: "grid h-14 w-14 shrink-0 place-items-center text-ink",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "relative grid size-9 place-items-center",
									children: spark > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SearchGlass, { color: true }, spark) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SearchGlass, {})
								})
							})]
						}),
						failed ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-6 text-sm text-bad",
							children: "位置暂时读不出来，刷新再试。"
						}) : null,
						needle && rows && !shown ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-6 text-sm text-ink",
							children: "无观察结果，敬请期待"
						}) : null
					]
				}), needle || focus && focus !== "持仓" ? null : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mx-auto mt-8 grid max-w-7xl grid-cols-2 gap-3 lg:grid-cols-6 lg:gap-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(FearGreed, {}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(BtcCard, {}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(VixCard, {}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(WtiCard, {}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(DxyCard, {}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(IndicesCard, {})
					]
				})]
			}),
			needle && !shown ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "pt-16 text-center text-sm text-muted",
				children: rows ? "无观察结果，敬请期待" : "正在打开"
			}) : null,
			needle && shown ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StockView, {
				level: shown,
				onBack: () => {
					if (window.history.length > 1) window.history.back();
					else {
						setQuery("");
						setSubmitted("");
						if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
					}
				}
			}) : null,
			needle || !rows ? null : focus === "变动" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Changes, {
				moves,
				open: true,
				onToggle: () => setFocus(null),
				onOpen: (ticker) => openStock(ticker)
			}) : focus && focus !== "持仓" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Board, {
				title: boards.find((board) => board.key === focus)?.title ?? "",
				tone: boards.find((board) => board.key === focus)?.tone ?? "",
				rows: grouped[focus],
				sparks,
				open: true,
				onToggle: () => setFocus(null),
				onOpen: (level) => openStock(level.ticker)
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				className: "mt-8 grid items-start gap-4 md:grid-cols-2 xl:grid-cols-4",
				children: [boards.map((board) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Board, {
					title: board.title,
					tone: board.tone,
					rows: grouped[board.key],
					sparks,
					open: false,
					onToggle: () => {
						setFocus(board.key);
						window.scrollTo({
							top: 0,
							behavior: "smooth"
						});
					},
					onOpen: (level) => openStock(level.ticker)
				}, board.key)), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Changes, {
					moves,
					open: false,
					onToggle: () => {
						setFocus("变动");
						window.scrollTo({
							top: 0,
							behavior: "smooth"
						});
					},
					onOpen: (ticker) => openStock(ticker)
				})]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Holdings, {
				rows: holdings,
				exits,
				sparks,
				open: focus === "持仓",
				onToggle: () => setFocus(focus === "持仓" ? null : "持仓"),
				onOpen: (level) => openStock(level.ticker)
			})] })
		]
	})] });
}
function priceTone(level) {
	const close = Number(level.lastClose);
	const open = Number(level.lastOpen);
	if (!Number.isFinite(close) || !Number.isFinite(open) || close === open) return "text-ink";
	return close > open ? "text-[#00a650]" : "text-bad";
}
function MiniSpark({ points, up }) {
	const gradId = (0, import_react.useId)();
	if (!points || points.length < 2) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "block h-9" });
	const min = Math.min(...points);
	const span = Math.max(...points) - min || 1;
	const line = points.map((price, index) => {
		const x = index / (points.length - 1) * 140;
		const y = 32 - (price - min) / span * 26;
		return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
	}).join(" ");
	const color = up === null ? "#b0b5bb" : up ? "#1d7a45" : "#d64545";
	const areaPath = `${line} L140 34 L0 34 Z`;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
		viewBox: "0 0 140 36",
		className: "h-9 w-full",
		"aria-hidden": "true",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("defs", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("linearGradient", {
				id: gradId,
				x1: "0",
				y1: "0",
				x2: "0",
				y2: "1",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("stop", {
					offset: "0%",
					stopColor: up === null ? "rgba(176,181,187,0.08)" : up ? "rgba(29,122,69,0.12)" : "rgba(214,69,69,0.12)"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("stop", {
					offset: "100%",
					stopColor: "transparent"
				})]
			}) }),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: areaPath,
				fill: `url(#${gradId})`
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: line,
				fill: "none",
				stroke: color,
				strokeWidth: "1.6",
				strokeLinejoin: "round",
				strokeLinecap: "round"
			})
		]
	});
}
function moveOf(level) {
	const close = Number(level.lastClose);
	const open = Number(level.lastOpen);
	if (!Number.isFinite(close) || !Number.isFinite(open)) return {
		up: null,
		arrow: ""
	};
	if (close === open) return {
		up: null,
		arrow: "—"
	};
	return close > open ? {
		up: true,
		arrow: "▲"
	} : {
		up: false,
		arrow: "▼"
	};
}
function PositionBar({ brief, close }) {
	const parsed = parseBrief(brief);
	const price = Number(close);
	const zones = [...parsed.support.map((z) => ({
		low: Number(z.low),
		high: Number(z.high),
		kind: isRightBreak(z.note) ? "右侧" : "支撑"
	})), ...parsed.resistance.map((z) => ({
		low: Number(z.low),
		high: Number(z.high),
		kind: isRightBreak(z.note) ? "右侧" : "压力"
	}))].filter((z) => Number.isFinite(z.low) && Number.isFinite(z.high) && z.high >= z.low);
	if (zones.length === 0) return null;
	const hasPrice = close.trim() !== "" && Number.isFinite(price);
	let target = zones.find((z) => hasPrice && price >= z.low && price <= z.high) ?? null;
	if (!target && hasPrice) target = zones.reduce((best, z) => {
		const dist = (item) => price < item.low ? item.low - price : price > item.high ? price - item.high : 0;
		return dist(z) < dist(best) ? z : best;
	});
	if (!target) target = zones[0];
	const span = target.high - target.low || 1;
	const rawPct = hasPrice ? (price - target.low) / span * 100 : 50;
	const arrowPct = Math.max(2, Math.min(98, rawPct));
	const barBg = target.kind === "支撑" ? "bg-[#1d7a45]/25" : target.kind === "右侧" ? "bg-[#d97706]/25" : "bg-[#c41e16]/25";
	const dotBg = target.kind === "支撑" ? "bg-[#1d7a45]" : target.kind === "右侧" ? "bg-[#d97706]" : "bg-[#c41e16]";
	const fillBg = target.kind === "支撑" ? "bg-[#1d7a45]" : target.kind === "右侧" ? "bg-[#d97706]" : "bg-[#c41e16]";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
		className: "mt-2.5 block",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
			className: "relative block pt-2.5",
			children: [hasPrice ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "absolute top-0 -translate-x-1/2 text-[9px] leading-none text-ink",
				style: { left: `${arrowPct}%` },
				"aria-hidden": "true",
				children: "▼"
			}) : null, /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: `relative block h-1.5 w-full overflow-hidden rounded-full ${barBg}`,
				children: hasPrice ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: `absolute top-0 bottom-0 left-0 rounded-full ${fillBg}`,
					style: { width: `${Math.max(0, Math.min(100, rawPct))}%` }
				}) : null
			})]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
			className: "mt-1 flex items-center justify-between text-[10px] leading-none text-faint",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
				className: "inline-flex items-center gap-1",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `size-1.5 rounded-full ${dotBg}` }),
					target.kind,
					" ",
					target.low,
					"–",
					target.high
				]
			}), hasPrice && (price < target.low || price > target.high) ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: price < target.low ? "低于区间" : "高于区间" }) : null]
		})]
	});
}
function zoneLine(level) {
	return currentZoneLabel(level.brief, level.lastClose) || "";
}
function Board({ title, tone, rows, sparks, open, onToggle, onOpen }) {
	const [filter, setFilter] = (0, import_react.useState)("");
	const shown = open ? rows.filter((level) => level.ticker.toLowerCase().includes(filter.trim().toLowerCase())) : rows.slice(0, 5);
	const boardInfo = boards.find((board) => board.title === title);
	const topBar = boardInfo?.topBar ?? "bg-[#1d7a45]";
	boardInfo?.bar;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: open ? "mt-8" : "relative overflow-hidden rounded-3xl border border-black/[0.05] bg-white p-5 card-shadow-lg board-lift",
		children: [
			!open ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `absolute top-0 right-6 left-6 h-[3px] rounded-b-full ${topBar}` }) : null,
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-2.5",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
						className: `font-latin text-xl font-semibold tracking-wide ${tone}`,
						children: title
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "rounded-full bg-[#f4f5f7] px-2 py-0.5 text-xs font-bold text-muted",
						children: rows.length
					})]
				}), !open && boardInfo?.subtitle ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-0.5 text-[11px] text-faint",
					children: boardInfo.subtitle
				}) : null] }), open ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: onToggle,
					className: "rounded-full bg-black/[0.04] px-3 py-1 text-sm font-medium text-[#3d6f8f] transition-colors hover:bg-black/[0.08]",
					children: "返回"
				}) : null]
			}),
			open ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
				value: filter,
				placeholder: "Search this list",
				onChange: (event) => setFilter(event.target.value),
				className: "mt-5 h-11 w-full max-w-sm rounded-full border border-black/8 bg-white/80 px-4 text-sm outline-none backdrop-blur-sm placeholder:text-faint"
			}) : null,
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: open ? "mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" : "mt-4 space-y-2",
				children: [shown.map((level) => {
					const move = moveOf(level);
					const tonePrice = move.up === null ? "text-ink" : move.up ? "text-[#00a650]" : "text-bad";
					const zone = zoneLine(level);
					const right = rightBreakZone(level.brief);
					const when = etDateLabel(level.closeAt);
					const close = Number(level.lastClose);
					const openPrice = Number(level.lastOpen);
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => onOpen(level),
						className: `relative w-full overflow-hidden rounded-2xl border border-black/[0.04] py-2.5 pr-3.5 pl-4 text-left transition-all hover:bg-white hover:shadow-md ${open ? "bg-white" : "bg-[#f8f9fa]"}`,
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `absolute top-2.5 bottom-2.5 left-1.5 w-[3px] rounded-full ${!Number.isFinite(close) || !Number.isFinite(openPrice) || close === openPrice ? "bg-gray-400" : close > openPrice ? "bg-[#00a650]" : "bg-bad"}` }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "flex items-center justify-between gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "flex min-w-0 items-center gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TickerLogo, { ticker: level.ticker }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "truncate text-lg font-bold tracking-tight text-ink",
										children: level.ticker
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: `shrink-0 text-sm font-bold tabular-nums ${tonePrice}`,
									children: [
										move.arrow,
										" ",
										level.lastClose || "—"
									]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "mt-1.5 flex items-baseline justify-between gap-2 whitespace-nowrap",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "min-w-0 truncate text-xs font-semibold text-[#4b5563]",
									children: zone || (right ? `右侧 ${right.low}–${right.high}` : "—")
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: `shrink-0 text-[11px] tabular-nums text-faint`,
									children: when ? `ET ${when}` : ""
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(PositionBar, {
								brief: level.brief,
								close: level.lastClose
							})
						]
					}, level.id);
				}), rows.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "rounded-2xl border border-dashed border-black/[0.08] bg-[#fafafa] py-7 text-center",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-xs font-medium text-faint",
						children: "暂无触发信号"
					})
				}) : null]
			}),
			!open && rows.length > 5 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "mt-4 text-right",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: onToggle,
					className: "rounded-full bg-black/[0.04] px-3 py-1 text-sm font-medium text-[#3d6f8f] transition-colors hover:bg-black/[0.08]",
					children: "查看全部 →"
				})
			}) : null
		]
	});
}
function Changes({ moves, open, onToggle, onOpen }) {
	const sorted = [...moves].sort((a, b) => b.movedAt.localeCompare(a.movedAt));
	const preview = sorted.slice(0, 8);
	const groups = [];
	for (const move of sorted) {
		const day = etDateLabel(move.movedAt) || "—";
		const last = groups.at(-1);
		if (last?.day === day) last.items.push(move);
		else groups.push({
			day,
			items: [move]
		});
	}
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: open ? "mt-8" : "relative overflow-hidden rounded-3xl border border-black/[0.05] bg-white p-5 card-shadow-lg board-lift",
		children: [
			!open ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "absolute top-0 right-6 left-6 h-[3px] rounded-b-full bg-[#1e3a8a]" }) : null,
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-2.5",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
						className: "font-latin text-xl font-semibold tracking-wide text-[#1e3a8a]",
						children: "Changes"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "rounded-full bg-[#f4f5f7] px-2 py-0.5 text-xs font-bold text-muted",
						children: sorted.length
					})]
				}), !open ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-0.5 text-[11px] text-faint",
					children: "近期点位与状态变动"
				}) : null] }), open ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: onToggle,
					className: "rounded-full bg-black/[0.04] px-3 py-1 text-sm font-medium text-[#3d6f8f] transition-colors hover:bg-black/[0.08]",
					children: "返回"
				}) : null]
			}),
			open ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-6 space-y-8",
				children: [groups.map((group) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "text-sm font-semibold tracking-wide text-[#1e3a8a]",
					children: ["ET ", group.day]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "mt-3 grid grid-cols-3 gap-2 sm:gap-3 md:grid-cols-4 xl:grid-cols-6",
					children: group.items.map((move) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChangeCard, {
						move,
						onOpen
					}, move.id))
				})] }, group.day)), groups.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "py-8 text-center text-sm text-muted",
					children: "暂无"
				}) : null]
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "relative mt-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "absolute top-2 bottom-2 left-[7px] w-px bg-[#d6dee6]" }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "absolute top-0 left-[3px] text-[10px] leading-none text-[#1e3a8a]",
						children: "▲"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "space-y-1",
						children: preview.map((move) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => onOpen(move.ticker),
							className: "relative w-full rounded-xl py-2 pr-2 pl-6 text-left transition-all hover:bg-[#f6f8fb]",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "absolute top-4 left-[4px] size-[7px] rounded-full bg-[#1e3a8a] ring-2 ring-white" }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "flex items-center gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TickerLogo, { ticker: move.ticker }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-bold text-ink",
										children: move.ticker
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "mt-1 block text-xs leading-5 text-muted",
									children: [
										move.action === "加入" ? "增加到" : "从",
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "mx-0.5 font-bold text-[#1e3a8a]",
											children: move.board
										}),
										move.action === "加入" ? "" : "移除"
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "mt-0.5 block whitespace-nowrap text-[11px] text-faint",
									children: etDateLabel(move.movedAt) ? `ET ${etDateLabel(move.movedAt)}` : ""
								})
							]
						}, move.id))
					}),
					preview.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "py-8 text-center text-sm text-muted",
						children: "暂无"
					}) : null,
					sorted.length > 6 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "mt-4 text-right",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: onToggle,
							className: "rounded-full bg-black/[0.04] px-3 py-1 text-sm font-medium text-[#3d6f8f] transition-colors hover:bg-black/[0.08]",
							children: "查看全部 →"
						})
					}) : null
				]
			})
		]
	});
}
function ChangeCard({ move, onOpen }) {
	const added = move.action === "加入";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
		type: "button",
		onClick: () => onOpen(move.ticker),
		className: "group flex flex-col gap-1.5 rounded-2xl border border-black/5 bg-white px-2.5 py-2.5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#b7e0c2] hover:shadow-md sm:gap-2 sm:px-3 sm:py-3",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
			className: "flex items-center gap-1.5 sm:gap-2",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TickerLogo, { ticker: move.ticker }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "truncate text-sm font-bold text-ink sm:text-base",
				children: move.ticker
			})]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
			className: "truncate text-[11px] leading-4 text-muted sm:text-xs sm:leading-5",
			children: [
				added ? "增加到" : "从",
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "mx-0.5 font-bold text-[#1e3a8a]",
					children: move.board
				}),
				added ? "" : "移除"
			]
		})]
	});
}
function Holdings({ rows, exits, sparks, open, onToggle, onOpen }) {
	const cost = rows.reduce((sum, level) => sum + (Number(level.rightCost) || 0), 0);
	const now = rows.reduce((sum, level) => sum + (Number(level.lastClose) || 0), 0);
	const realized = exits.reduce((sum, exit) => sum + ((Number(exit.exitPrice) || 0) - (Number(exit.cost) || 0)), 0);
	const total = now - cost + realized;
	const base = cost + exits.reduce((sum, exit) => sum + (Number(exit.cost) || 0), 0);
	const pnl = base > 0 ? total / base * 100 : 0;
	const pnlBadge = pnl > 0 ? "bg-[#e7f6ee] text-[#00a650]" : pnl < 0 ? "bg-[#fdecec] text-bad" : "bg-black/[0.05] text-muted";
	const shown = open ? rows : rows.slice(0, 6);
	const [panel, setPanel] = (0, import_react.useState)("持仓");
	const wins = exits.filter((exit) => exit.kind === "止盈");
	const losses = exits.filter((exit) => exit.kind === "止损");
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "mt-8 overflow-hidden rounded-3xl border border-black/[0.04] bg-white p-5 card-shadow-lg md:p-6",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex flex-wrap items-center justify-between gap-3",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center gap-3",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "h-7 w-1 shrink-0 rounded-full bg-[#006747]" }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
						className: "font-latin text-xl font-semibold tracking-wide text-[#006747]",
						children: panel === "持仓" ? "Holdings" : panel === "止盈" ? "历史止盈" : "历史止损"
					}),
					rows.length || exits.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: `rounded-full px-3 py-0.5 text-sm font-bold tabular-nums ${pnlBadge}`,
						children: [
							pnl > 0 ? "+" : "",
							pnl.toFixed(2),
							"%"
						]
					}) : null
				]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center gap-1.5 rounded-full bg-[#f4f5f7] p-1",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setPanel("持仓"),
						className: `rounded-full px-3.5 py-1 text-xs font-semibold transition-all ${panel === "持仓" ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"}`,
						children: [
							"持仓 (",
							rows.length,
							")"
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setPanel("止盈"),
						className: `rounded-full px-3.5 py-1 text-xs font-semibold transition-all ${panel === "止盈" ? "bg-[#e7f6ee] text-[#006747] shadow-sm" : "text-muted hover:text-[#006747]"}`,
						children: [
							"止盈 (",
							wins.length,
							")"
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setPanel("止损"),
						className: `rounded-full px-3.5 py-1 text-xs font-semibold transition-all ${panel === "止损" ? "bg-[#fdecec] text-bad shadow-sm" : "text-muted hover:text-bad"}`,
						children: [
							"止损 (",
							losses.length,
							")"
						]
					})
				]
			})]
		}), panel === "持仓" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3",
				children: shown.map((level) => {
					const entry = Number(level.rightCost);
					const close = Number(level.lastClose);
					const ret = entry > 0 && Number.isFinite(close) ? (close - entry) / entry * 100 : 0;
					const retTone = ret > 0 ? "bg-[#00a650]/10 text-[#00a650]" : ret < 0 ? "bg-[#c41e16]/10 text-bad" : "bg-black/[0.05] text-muted";
					const wash = ret > 0 ? "border-[#b7e0c2]/60 bg-gradient-to-br from-[#eefaf3] to-[#f7fcf9]" : ret < 0 ? "border-[#f5c2c2]/60 bg-gradient-to-br from-[#fef1f1] to-[#fff8f8]" : "border-black/[0.05] bg-[#f8f9fa]";
					const leftBar = ret > 0 ? "bg-[#1d7a45]" : ret < 0 ? "bg-[#c41e16]" : "bg-[#8b9096]";
					const move = moveOf(level);
					const when = etDateLabel(level.closeAt);
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => onOpen(level),
						className: `group relative overflow-hidden rounded-2xl border py-3.5 pr-4 pl-5 text-left transition-all hover:-translate-y-0.5 hover:shadow-md ${wash}`,
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `absolute top-3 bottom-3 left-1.5 w-[3px] rounded-full ${leftBar}` }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "flex items-center justify-between gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "flex items-center gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TickerLogo, { ticker: level.ticker }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-lg font-bold tracking-tight text-ink",
										children: level.ticker
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: `rounded-full px-2.5 py-0.5 text-sm font-bold tabular-nums ${retTone}`,
									children: entry ? `${ret > 0 ? "+" : ""}${ret.toFixed(2)}%` : "—"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "my-1",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MiniSpark, {
									points: sparks[level.ticker.toUpperCase()],
									up: move.up
								})
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "flex items-end justify-between gap-2 whitespace-nowrap border-t border-black/[0.04] pt-2 text-xs text-muted",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
									"成本 ",
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", {
										className: "font-semibold text-ink tabular-nums",
										children: ["$", level.rightCost || "—"]
									}),
									when ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "mt-0.5 block text-[11px] text-faint",
										children: ["ET ", when]
									}) : null
								] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "text-right",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "block text-[11px] text-faint",
										children: "现价"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: `text-base font-bold tabular-nums ${move.up === false ? "text-bad" : move.up ? "text-[#00a650]" : "text-ink"}`,
										children: ["$", Number.isFinite(close) ? money(close) : "—"]
									})]
								})]
							})
						]
					}, level.id);
				})
			}),
			rows.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "py-10 text-center text-sm text-muted",
				children: "暂无持仓"
			}) : null,
			rows.length > 6 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "mt-4 text-right",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: onToggle,
					className: "rounded-full bg-black/[0.04] px-3.5 py-1 text-sm font-medium text-[#3d6f8f] transition-colors hover:bg-black/[0.08]",
					children: open ? "收起" : `查看全部 (${rows.length}) →`
				})
			}) : null
		] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ExitList, {
			rows: panel === "止盈" ? wins : losses,
			onOpen
		})]
	});
}
function ExitList({ rows, onOpen }) {
	if (rows.length === 0) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
		className: "py-10 text-center text-sm text-muted",
		children: "暂无记录"
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3",
		children: rows.map((exit) => {
			const cost = Number(exit.cost);
			const price = Number(exit.exitPrice);
			const ret = cost > 0 && Number.isFinite(price) ? (price - cost) / cost * 100 : 0;
			const win = exit.kind === "止盈";
			return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				onClick: () => onOpen({ ticker: exit.ticker }),
				className: `relative overflow-hidden rounded-2xl border py-3.5 pr-4 pl-5 text-left transition-all hover:-translate-y-0.5 hover:shadow-md ${win ? "border-[#b7e0c2]/60 bg-gradient-to-br from-[#eefaf3] to-[#f7fcf9]" : "border-black/[0.05] bg-gradient-to-br from-[#f5f5f7] to-[#fafafa]"}`,
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `absolute top-3 bottom-3 left-1.5 w-[3px] rounded-full ${win ? "bg-[#1d7a45]" : "bg-[#8b9096]"}` }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "flex items-center justify-between gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TickerLogo, { ticker: exit.ticker }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-lg font-bold tracking-tight text-ink",
								children: exit.ticker
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: `rounded-full px-2.5 py-0.5 text-sm font-bold tabular-nums ${win ? "bg-[#00a650]/10 text-[#00a650]" : "bg-[#c41e16]/10 text-bad"}`,
							children: [
								ret > 0 ? "+" : "",
								ret.toFixed(2),
								"%"
							]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "mt-3 block text-xs text-muted tabular-nums",
						children: [
							"Cost ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", {
								className: "font-semibold text-ink",
								children: ["$", exit.cost || "—"]
							}),
							" · Exit ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", {
								className: "font-semibold text-ink",
								children: ["$", exit.exitPrice || "—"]
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "mt-1 block text-[11px] text-faint",
						children: ["ET ", etDateLabel(exit.exitedOn) || exit.exitedOn]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: `pointer-events-none absolute right-3 bottom-2 text-2xl font-black tracking-widest select-none ${win ? "text-[#00a650]/20" : "text-[#8b9096]/25"}`,
						children: win ? "WIN" : "LOSS"
					})
				]
			}, exit.id);
		})
	});
}
function StockView({ level, onBack }) {
	const [pos, setPos] = (0, import_react.useState)({
		x: 12,
		y: 0
	});
	const [faded, setFaded] = (0, import_react.useState)(false);
	const drag = (0, import_react.useRef)(null);
	const timer = (0, import_react.useRef)(null);
	const resetFade = () => {
		setFaded(false);
		if (timer.current) window.clearTimeout(timer.current);
		timer.current = window.setTimeout(() => setFaded(true), 3e3);
	};
	(0, import_react.useEffect)(() => {
		resetFade();
		return () => {
			if (timer.current) window.clearTimeout(timer.current);
		};
	}, []);
	(0, import_react.useEffect)(() => {
		window.scrollTo({
			top: 0,
			behavior: "auto"
		});
	}, [level.ticker]);
	const onPointerDown = (e) => {
		drag.current = {
			startX: e.clientX,
			startY: e.clientY,
			origX: pos.x,
			origY: pos.y
		};
		resetFade();
		e.target.setPointerCapture(e.pointerId);
	};
	const onPointerMove = (e) => {
		if (!drag.current) return;
		const dx = e.clientX - drag.current.startX;
		const dy = e.clientY - drag.current.startY;
		setPos({
			x: drag.current.origX + dx,
			y: drag.current.origY + dy
		});
	};
	const onPointerUp = () => {
		drag.current = null;
	};
	const parsed = parseBrief(level.brief);
	const y26 = parseValueBand(level.value2026);
	const y27 = parseValueBand(level.value2027);
	const zone = currentZoneLabel(level.brief, level.lastClose);
	const move = moveOf(level);
	const closeNum = Number(level.lastClose);
	const openNum = Number(level.lastOpen);
	const pctMove = Number.isFinite(closeNum) && Number.isFinite(openNum) && openNum > 0 ? (closeNum - openNum) / openNum * 100 : null;
	const [facts, setFacts] = (0, import_react.useState)(null);
	(0, import_react.useEffect)(() => {
		let alive = true;
		getYahooFacts({ data: { ticker: level.ticker } }).then((next) => {
			if (alive) setFacts(next);
		}).catch(() => void 0);
		return () => {
			alive = false;
		};
	}, [level.ticker]);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "mx-auto max-w-6xl pt-6",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				onClick: onBack,
				onPointerDown,
				onPointerMove,
				onPointerUp,
				"aria-label": "返回上一层",
				className: "fixed z-50 grid size-10 place-items-center rounded-full border border-black/10 bg-white/90 text-[#3d6f8f] shadow-md backdrop-blur transition-opacity hover:opacity-100 active:scale-95",
				style: {
					left: pos.x,
					top: `calc(50% + ${pos.y}px)`,
					opacity: faded ? .1 : 1,
					transform: "translateY(-50%)"
				},
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", {
					viewBox: "0 0 24 24",
					className: "size-5",
					fill: "none",
					stroke: "currentColor",
					strokeWidth: "2",
					strokeLinecap: "round",
					strokeLinejoin: "round",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M15 18l-6-6 6-6" })
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
				className: "mt-4 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-black/[0.06] bg-white px-5 py-4 card-shadow-lg sm:px-6",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex min-w-0 items-center gap-3.5",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TickerLogo, { ticker: level.ticker }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "min-w-0",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center gap-2",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
									className: "text-2xl font-extrabold tracking-tight text-ink sm:text-3xl",
									children: level.ticker
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(WatchMark, { ticker: level.ticker }),
								zone ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "rounded-full border border-black/[0.06] bg-[#f4f6f9] px-2.5 py-0.5 text-xs font-semibold text-[#334155]",
									children: zone
								}) : null
							]
						}), level.name && level.name !== level.ticker ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-0.5 truncate text-xs text-muted",
							children: level.name
						}) : null]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-baseline gap-2.5",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: `text-3xl font-extrabold tabular-nums tracking-tight ${priceTone(level)}`,
						children: level.lastClose ? `$${level.lastClose}` : "—"
					}), pctMove != null ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: `rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${move.up ? "bg-[#e7f6ee] text-[#008f4c]" : move.up === false ? "bg-[#fdecec] text-bad" : "bg-black/[0.05] text-muted"}`,
						children: [
							move.up ? "▲" : move.up === false ? "▼" : "",
							" ",
							pctMove > 0 ? "+" : "",
							pctMove.toFixed(2),
							"%"
						]
					}) : null]
				})]
			}),
			level.comment ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
				className: "relative mt-4 overflow-hidden rounded-3xl border border-[#e7e2d7] bg-gradient-to-br from-[#faf8f3] to-[#f4f1ea] px-6 py-5 card-shadow",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "absolute top-4 bottom-4 left-0 w-1 rounded-r-full bg-[#006747]" }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center justify-between gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-sm font-bold tracking-wide text-[#006747]",
							children: "快评"
						}), level.commentAt ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "rounded-full border border-black/[0.05] bg-white/80 px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-faint",
							children: ["最后修改 ", usEasternStamp(level.commentAt)]
						}) : null]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-2.5 whitespace-pre-wrap text-[15px] font-semibold leading-7 text-[#2c3136]",
						children: level.comment
					})
				]
			}) : null,
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-4 grid items-start gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(19rem,1fr)]",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-3xl border border-black/[0.06] bg-white p-5 card-shadow-lg sm:p-6",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mb-4 flex items-center justify-between border-b border-black/[0.05] pb-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "h-4 w-1 rounded-full bg-[#1e3a8a]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
								className: "text-sm font-bold tracking-wide text-ink",
								children: "关键点位与行情结构"
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-[11px] text-faint",
							children: "按最近两档展示"
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ZoneChain, {
						support: parsed.support,
						resistance: parsed.resistance,
						close: level.lastClose,
						open: level.lastOpen,
						closeAt: level.closeAt,
						openAt: level.openAt,
						supportAt: level.supportAt,
						resistanceAt: level.resistanceAt
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "grid gap-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(FactsCard, { facts }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ValueCard, {
							year: "2026 价值交易区间",
							band: y26,
							close: level.lastClose,
							raw: level.value2026
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ValueCard, {
							year: "2027 价值交易区间",
							band: y27,
							close: level.lastClose,
							raw: level.value2027
						})
					]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ThreeCandleCard, { ticker: level.ticker })
		]
	});
}
function FactsCard({ facts }) {
	const pe = Number(facts?.pe);
	const hasPe = Number.isFinite(pe) && pe > 0;
	const pct = hasPe ? Math.min(100, Math.min(pe, 50) / 50 * 100) : 0;
	const tone = !hasPe ? "#1d1d1f" : pe < 15 ? "#1d7a45" : pe <= 30 ? "#9a6b16" : "#c41e16";
	const badgeTone = !hasPe ? "bg-black/[0.05] text-muted" : pe < 15 ? "bg-[#e7f6ee] text-[#1d7a45]" : pe <= 30 ? "bg-[#fef3c7] text-[#92400e]" : "bg-[#fdecec] text-[#c41e16]";
	const label = !hasPe ? "" : pe < 15 ? "估值偏低" : pe <= 30 ? "估值中等" : "估值偏高";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "relative overflow-hidden rounded-3xl border border-black/[0.06] bg-white p-5 card-shadow-lg",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "absolute top-0 right-6 left-6 h-[3px] rounded-b-full",
				style: { background: tone }
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center justify-between gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-xs font-bold tracking-wide text-muted",
					children: "市盈率 (P/E)"
				}), label ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: `rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badgeTone}`,
					children: label
				}) : null]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-2 text-3xl font-extrabold tabular-nums tracking-tight leading-none",
				style: { color: tone },
				children: facts?.pe || "—"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "relative mt-4 h-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "absolute inset-x-0 top-1 flex h-1.5 overflow-hidden rounded-full",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "h-full w-[30%] bg-[#bbf7d0]" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "h-full w-[30%] bg-[#fde68a]" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "h-full w-[40%] bg-[#fecaca]" })
					]
				}), hasPe ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "absolute top-0 size-3.5 -translate-x-1/2 rounded-full border-2 border-white shadow-sm",
					style: {
						left: `${pct}%`,
						background: tone
					}
				}) : null]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-1 flex justify-between text-[10px] tabular-nums text-faint",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "0" }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "15" }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "30" }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "50+" })
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-4 grid grid-cols-2 gap-2.5 border-t border-black/[0.05] pt-3.5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl bg-[#f7f9fc] px-3 py-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-[11px] text-faint",
						children: "日内最高"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-0.5 text-sm font-bold tabular-nums text-ink",
						children: facts?.dayHigh || "—"
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl bg-[#f7f9fc] px-3 py-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-[11px] text-faint",
						children: "日内最低"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-0.5 text-sm font-bold tabular-nums text-ink",
						children: facts?.dayLow || "—"
					})]
				})]
			})
		]
	});
}
function ValueCard({ year, band, close, raw }) {
	if (!band) return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "rounded-3xl border border-black/[0.06] bg-white p-5 card-shadow-lg",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "text-base font-bold text-ink",
			children: year
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-2 text-sm text-muted",
			children: raw.trim() ? raw : "暂无数据"
		})]
	});
	const low = Math.round(band.low);
	const high = Math.round(band.high);
	const mid = Math.round((band.low + band.high) / 2);
	const price = Number(close);
	const hasPrice = Number.isFinite(price);
	const span = high - low || 1;
	const pct = hasPrice ? Math.min(108, Math.max(-8, (price - low) / span * 100)) : 50;
	const clampPct = Math.min(100, Math.max(0, pct));
	const midPct = (mid - low) / span * 100;
	const vs = hasPrice && mid ? (price - mid) / mid * 100 : null;
	const outside = hasPrice && (price < low || price > high);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "rounded-3xl border border-black/[0.06] bg-white p-5 card-shadow-lg",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-start justify-between gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-base font-bold tracking-tight text-ink",
					children: year
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "mt-0.5 text-xs tabular-nums text-faint",
					children: [
						"合理范围 ",
						low,
						" – ",
						high
					]
				})] }), vs != null ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: `shrink-0 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${vs == null ? "bg-black/[0.05] text-muted" : vs > 0 ? "bg-[#e7f6ee] text-[#008f4c]" : vs < 0 ? "bg-[#fdecec] text-bad" : "bg-black/[0.05] text-muted"}`,
					children: [
						vs > 0 ? "+" : "",
						vs.toFixed(1),
						"% vs 中位"
					]
				}) : null]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "relative mt-5 h-7",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "absolute top-2.5 right-0 left-0 h-2 overflow-hidden rounded-full bg-[#eef1f5]",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "h-full rounded-full bg-gradient-to-r from-[#bbf7d0] via-[#86efac] to-[#d1fae5]",
							style: { width: `${clampPct}%` }
						})
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "absolute top-1 h-5 w-[2px] -translate-x-1/2 rounded-full bg-[#8a7a55]",
						style: { left: `${midPct}%` }
					}),
					hasPrice ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "absolute top-1 size-4.5 -translate-x-1/2 rounded-full border-[2.5px] border-white shadow-md",
						style: {
							left: `${clampPct}%`,
							background: outside ? "#c41e16" : "#1d1d1f"
						}
					}) : null
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-1 flex justify-between text-[11px] tabular-nums text-faint",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["低估 ", low] }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "font-semibold text-[#6b5d3e]",
						children: ["中位 ", mid]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["高估 ", high] })
				]
			}),
			hasPrice ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-3.5 flex items-center justify-between gap-2 rounded-xl bg-[#f7f9fc] px-3.5 py-2 text-xs",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "text-muted",
					children: ["当前现价 ", /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", {
						className: "ml-1 text-sm font-bold tabular-nums text-ink",
						children: ["$", price.toFixed(2)]
					})]
				}), outside ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "rounded-full bg-[#fdecec] px-2 py-0.5 text-[11px] font-semibold text-bad",
					children: price < low ? "低于区间" : "高于区间"
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "text-[11px] font-medium tabular-nums text-muted",
					children: [
						"区间分位 ",
						Math.round(clampPct),
						"%"
					]
				})]
			}) : null
		]
	});
}
//#endregion
export { Home as component };
