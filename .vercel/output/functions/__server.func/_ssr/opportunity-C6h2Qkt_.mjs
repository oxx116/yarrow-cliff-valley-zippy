import { o as __toESM } from "../_runtime.mjs";
import { Z as require_react, w as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { n as createServerFn } from "./ssr.mjs";
import { t as createSsrRpc } from "./createSsrRpc-D75-wYbG.mjs";
import { t as authMiddleware } from "./middleware-BY4uWNcV.mjs";
import { s as parseBrief } from "./brief-BecoVJF8.mjs";
import { t as TickerLogo } from "./ticker-logo-zHJUc61q.mjs";
import { t as RequireAccess } from "./require-access-D9SEGxIv.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/opportunity-C6h2Qkt_.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
var listOpportunities = createServerFn({ method: "GET" }).middleware([authMiddleware]).handler(createSsrRpc("c96d43c8cd04153a2d68fd0067bf567f882ebe99166bad221bb47e77390cfb01"));
function money(raw) {
	const value = Number(raw);
	if (!Number.isFinite(value)) return "—";
	return `$${value.toLocaleString("en-US", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2
	})}`;
}
function MiniCandles({ candles }) {
	if (candles.length === 0) return null;
	const highs = candles.map((bar) => bar.h);
	const lows = candles.map((bar) => bar.l);
	const top = Math.max(...highs);
	const span = top - Math.min(...lows) || 1;
	const width = candles.length * 16 + 8;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", {
		viewBox: `0 0 ${width} 48`,
		className: "h-12 w-auto shrink-0",
		"aria-hidden": "true",
		children: candles.map((bar, index) => {
			const x = 8 + index * 16;
			const color = bar.c >= bar.o ? "#1f7a3a" : "#c0392b";
			const yHigh = (top - bar.h) / span * 40 + 4;
			const yLow = (top - bar.l) / span * 40 + 4;
			const yOpen = (top - bar.o) / span * 40 + 4;
			const yClose = (top - bar.c) / span * 40 + 4;
			const bodyTop = Math.min(yOpen, yClose);
			const bodyHeight = Math.max(1, Math.abs(yClose - yOpen));
			return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("line", {
				x1: x,
				y1: yHigh,
				x2: x,
				y2: yLow,
				stroke: color,
				strokeWidth: "1"
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
				x: x - 3,
				y: bodyTop,
				width: "6",
				height: bodyHeight,
				fill: color
			})] }, index);
		})
	});
}
function MiniCard({ item }) {
	const hot = item.score > 80;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("a", {
		href: `/?q=${encodeURIComponent(item.ticker)}`,
		onClick: () => sessionStorage.setItem("mt-opp-scroll", String(window.scrollY)),
		className: `group flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3.5 transition-all hover:-translate-y-0.5 hover:shadow-md ${hot ? "border-[#b7e0c2] bg-[#e8f6ec]" : "border-black/5 bg-white hover:border-black/10"}`,
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
			className: "flex min-w-0 flex-col",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "flex items-center gap-2",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TickerLogo, { ticker: item.ticker }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "truncate text-base font-bold text-ink",
							children: item.ticker
						}),
						item.score > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: `shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${hot ? "bg-[#1f7a3a] text-white" : "bg-[#eef3f6] text-[#3d6f8f]"}`,
							children: item.score
						}) : null
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "mt-2 text-sm font-semibold text-ink",
					children: money(item.close)
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "mt-1 line-clamp-2 text-xs leading-5 text-[#5c6770]",
					children: [
						item.frame,
						" · ",
						item.label
					]
				}),
				item.on ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "mt-1 text-[11px] text-[#8b9198]",
					children: ["ET ", item.on]
				}) : null,
				item.notes.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
					className: "mt-2 space-y-0.5 border-t border-black/5 pt-2",
					children: item.notes.map((note) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", {
						className: "text-[11px] leading-4 text-[#3d6f8f]",
						children: note
					}, note))
				}) : null
			]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
			className: "flex shrink-0 flex-col items-end justify-between self-stretch",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(MiniCandles, { candles: item.candles }), item.zone ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "text-[11px] font-medium text-[#3d6f8f]",
				children: item.zone
			}) : null]
		})]
	});
}
function ZonePosition({ brief, close, open }) {
	if (!brief) return null;
	const price = Number(close);
	const openPrice = Number(open);
	const parsed = parseBrief(brief);
	const zones = [...parsed.support.map((z) => ({
		low: Number(z.low),
		high: Number(z.high),
		kind: "支撑"
	})), ...parsed.resistance.map((z) => ({
		low: Number(z.low),
		high: Number(z.high),
		kind: "压力"
	}))].filter((z) => Number.isFinite(z.low) && Number.isFinite(z.high) && z.high >= z.low);
	if (zones.length === 0) return null;
	let target = zones.find((z) => Number.isFinite(price) && price >= z.low && price <= z.high);
	if (!target) target = zones[0];
	const span = target.high - target.low || 1;
	const raw = Number.isFinite(price) ? (price - target.low) / span * 100 : 50;
	const pct = Math.max(4, Math.min(96, raw));
	const barColor = target.kind === "支撑" ? "#1d7a45" : "#c41e16";
	const up = Number.isFinite(price) && Number.isFinite(openPrice) ? price > openPrice : null;
	const priceColor = up === null ? "text-ink" : up ? "text-[#00a650]" : "text-[#c41e16]";
	const pctLabel = Number.isFinite(price) ? `${Math.round(raw)}%` : "—";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
		className: "mt-2 block w-full",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
			className: "relative block pt-4",
			children: [Number.isFinite(price) ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
				className: `absolute -top-0.5 -translate-x-1/2 text-[9px] font-semibold ${priceColor}`,
				style: { left: `${pct}%` },
				children: [pctLabel, /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "block text-center text-[8px] leading-none",
					children: "▼"
				})]
			}) : null, /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "relative block h-1.5 w-full rounded-full bg-black/10",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "absolute top-0 bottom-0 left-0 rounded-full",
					style: {
						width: `${Math.max(0, Math.min(100, raw))}%`,
						background: barColor
					}
				})
			})]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
			className: "mt-1 flex justify-between text-[10px] text-[#8b9198]",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: target.low }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: target.high })]
		})]
	});
}
function ZoneCard({ item }) {
	const close = Number(item.close);
	const open = Number(item.open);
	const up = Number.isFinite(close) && Number.isFinite(open) ? close > open : null;
	const priceColor = up === null ? "text-ink" : up ? "text-[#00a650]" : "text-[#c41e16]";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("a", {
		href: `/?q=${encodeURIComponent(item.ticker)}`,
		onClick: () => sessionStorage.setItem("mt-opp-scroll", String(window.scrollY)),
		className: "flex flex-col rounded-xl border border-black/5 bg-white px-2.5 py-2 transition-all hover:-translate-y-0.5 hover:shadow-md",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
				className: "flex items-center justify-between gap-1.5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "flex items-center gap-1.5 min-w-0",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TickerLogo, { ticker: item.ticker }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "truncate text-sm font-bold text-ink",
						children: item.ticker
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: `shrink-0 text-base font-bold tabular-nums ${priceColor}`,
					children: money(item.close)
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "mt-1 text-sm font-medium text-[#3d6f8f]",
				children: item.label
			}),
			item.on ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "mt-0.5 text-[10px] text-[#8b9198]",
				children: item.on
			}) : null,
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ZonePosition, {
				brief: item.brief,
				close: item.close,
				open: item.open
			})
		]
	});
}
function ZoneBoard({ title, items, accent }) {
	const [q, setQ] = (0, import_react.useState)("");
	const [byPct, setByPct] = (0, import_react.useState)(false);
	const filtered = items.filter((item) => !q || item.ticker.toUpperCase().includes(q.toUpperCase()));
	const sorted = [...filtered].sort((a, b) => {
		if (byPct) return (b.pct ?? 0) - (a.pct ?? 0) || a.ticker.localeCompare(b.ticker);
		return String(b.enteredAt ?? "").localeCompare(String(a.enteredAt ?? "")) || a.ticker.localeCompare(b.ticker);
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "rounded-3xl border border-black/5 bg-white p-5 shadow-sm md:p-7",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-start justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-start gap-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `mt-1.5 h-8 w-1 shrink-0 rounded-full ${accent}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
						className: "text-xl font-semibold text-ink",
						children: title
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => setByPct((v) => !v),
						className: `rounded-full px-3 py-1 text-sm font-medium transition-colors ${byPct ? "bg-[#3d6f8f] text-white" : "bg-black/[0.04] text-[#3d6f8f] hover:bg-black/[0.08]"}`,
						children: byPct ? "按进度 ↓" : "按进度"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "rounded-full bg-[#f4f8fb] px-3 py-1 text-sm font-semibold text-[#3d6f8f]",
						children: filtered.length
					})]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
				className: "mt-4 flex max-w-xs items-center gap-2 rounded-full border border-black/10 bg-[#fafafa] px-3 py-2",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
					value: q,
					onChange: (e) => setQ(e.target.value),
					placeholder: "搜索代码",
					className: "w-full bg-transparent text-sm outline-none placeholder:text-[#8b9198]"
				})
			}),
			sorted.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-6 text-sm text-muted",
				children: "暂无"
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4",
				children: sorted.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ZoneCard, { item }, `${item.ticker}-${item.label}`))
			})
		]
	});
}
function FrameGroup({ frame, items }) {
	if (items.length === 0) return null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "mt-6",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mb-3 flex items-center gap-2",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "h-1.5 w-1.5 rounded-full bg-[#3d6f8f]" }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-sm font-semibold text-[#3d6f8f]",
					children: frame
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "text-xs text-[#8b9198]",
					children: items.length
				})
			]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4",
			children: items.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MiniCard, { item }, `${item.ticker}-${item.label}-${item.on}`))
		})]
	});
}
function Board({ title, note, items, empty, accent }) {
	const live = items.filter((item) => !/失效|击破/.test(`${item.label} ${item.notes.join(" ")}`));
	const daily = live.filter((item) => item.frame === "日K");
	const weekly = live.filter((item) => item.frame === "周K");
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "rounded-3xl border border-black/5 bg-white p-5 shadow-sm md:p-7",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex flex-wrap items-start justify-between gap-3",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-start gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `mt-1.5 h-8 w-1 shrink-0 rounded-full ${accent}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
					className: "text-xl font-semibold text-ink",
					children: title
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-1 text-sm text-[#5c7d90]",
					children: note
				})] })]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "rounded-full bg-[#f4f8fb] px-3 py-1 text-sm font-semibold text-[#3d6f8f]",
				children: live.length
			})]
		}), live.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-6 text-sm text-muted",
			children: empty
		}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(FrameGroup, {
			frame: "日K",
			items: daily
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FrameGroup, {
			frame: "周K",
			items: weekly
		})] })]
	});
}
function OpportunityPage() {
	(0, import_react.useEffect)(() => {
		const saved = sessionStorage.getItem("mt-opp-scroll");
		if (saved) {
			const y = Number(saved);
			if (Number.isFinite(y) && y > 0) requestAnimationFrame(() => window.scrollTo({
				top: y,
				behavior: "instant"
			}));
			sessionStorage.removeItem("mt-opp-scroll");
		}
	}, []);
	const [board, setBoard] = (0, import_react.useState)(null);
	const [failed, setFailed] = (0, import_react.useState)(false);
	const [query, setQuery] = (0, import_react.useState)("");
	const [frame, setFrame] = (0, import_react.useState)("全部");
	const [pattern, setPattern] = (0, import_react.useState)("全部");
	(0, import_react.useEffect)(() => {
		let alive = true;
		listOpportunities().then((next) => {
			if (alive) setBoard(next);
		}).catch(() => {
			if (alive) setFailed(true);
		});
		return () => {
			alive = false;
		};
	}, []);
	const needle = query.trim().toUpperCase();
	const match = (item) => !/失效|击破/.test(`${item.label} ${item.notes.join(" ")}`) && (!needle || item.ticker.includes(needle)) && (frame === "全部" || item.frame === frame) && (pattern === "全部" || item.label.startsWith(pattern));
	const strong = board?.strong.filter(match) ?? [];
	const watch = board?.watch.filter(match) ?? [];
	const structure = board?.structure.filter(match) ?? [];
	const matched = strong.length + watch.length + structure.length;
	const patterns = Array.from(new Set([
		...board?.strong ?? [],
		...board?.watch ?? [],
		...board?.structure ?? []
	].map((item) => item.label.split(" · ")[0]))).sort();
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RequireAccess, { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
		className: "min-h-screen bg-[#f4f3ef]",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mx-auto max-w-7xl px-4 py-8 sm:px-5 md:py-10",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-end justify-between gap-4",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
						className: "font-latin text-4xl font-medium tracking-[0.04em] text-ink",
						children: "Opportunity"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-2 text-sm text-[#5c7d90]",
						children: "止跌形态和结构见底只作观察，不构成交易意见。"
					})] }), board ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex gap-4 text-sm",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "text-[#5c7d90]",
								children: ["强烈 ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
									className: "text-ink",
									children: strong.length
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "text-[#5c7d90]",
								children: ["观察 ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
									className: "text-ink",
									children: watch.length
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "text-[#5c7d90]",
								children: ["结构 ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
									className: "text-ink",
									children: structure.length
								})]
							})
						]
					}) : null]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mt-6 flex flex-wrap items-center gap-3",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "flex max-w-sm flex-1 items-center gap-2 rounded-full border border-black/10 bg-white px-4 py-2.5 shadow-sm",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
								viewBox: "0 0 24 24",
								className: "h-4 w-4 text-[#5c7d90]",
								"aria-hidden": "true",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
									cx: "11",
									cy: "11",
									r: "6.5",
									fill: "none",
									stroke: "currentColor",
									strokeWidth: "2"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
									d: "M16 16l5 5",
									fill: "none",
									stroke: "currentColor",
									strokeWidth: "2",
									strokeLinecap: "round"
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								value: query,
								onChange: (event) => setQuery(event.target.value),
								placeholder: "Search ticker",
								className: "w-full bg-transparent text-sm text-ink outline-none placeholder:text-[#8b9198]"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "flex rounded-full border border-black/10 bg-white p-1 text-sm shadow-sm",
							children: [
								"全部",
								"日K",
								"周K"
							].map((option) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setFrame(option),
								className: `rounded-full px-4 py-1.5 font-medium transition-colors ${frame === option ? "bg-[#3d6f8f] text-white" : "text-[#5c7d90] hover:text-ink"}`,
								children: option
							}, option))
						}),
						patterns.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap gap-1.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setPattern("全部"),
								className: `rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${pattern === "全部" ? "bg-[#1f7a3a] text-white" : "bg-white text-[#5c7d90] hover:text-ink"}`,
								children: "全部形态"
							}), patterns.map((name) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setPattern(name),
								className: `rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${pattern === name ? "bg-[#1f7a3a] text-white" : "bg-white text-[#5c7d90] hover:text-ink"}`,
								children: name
							}, name))]
						}) : null
					]
				}),
				failed ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-8 text-sm text-bad",
					children: "暂时读不到机会列表"
				}) : null,
				!board && !failed ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-8 text-sm text-muted",
					children: "正在汇总…"
				}) : null,
				board ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mt-8 flex flex-col gap-6",
					children: [
						needle && matched === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-sm text-muted",
							children: "无观察结果，敬请期待"
						}) : null,
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Board, {
							title: "强烈止跌",
							note: "日K或周K出现止跌形态，评分 85 分及以上",
							items: strong,
							empty: "目前没有 85 分以上的止跌形态",
							accent: "bg-[#1f7a3a]"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Board, {
							title: "可观察止跌",
							note: "日K或周K出现止跌形态，评分 60 分及以上、低于 85 分",
							items: watch,
							empty: "目前没有这个区间的止跌形态",
							accent: "bg-[#3d6f8f]"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Board, {
							title: "结构见底",
							note: "近 250 根日K或周K出现 W底、杯柄形态或头肩底",
							items: structure,
							empty: "目前没有识别到结构见底",
							accent: "bg-[#8a6a3d]"
						})
					]
				}) : null
			]
		}), board ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mt-8 space-y-8",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ZoneBoard, {
					title: "强压力区中的票",
					items: board.strongPressure,
					accent: "bg-[#c41e16]"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ZoneBoard, {
					title: "强支撑区中的票",
					items: board.strongSupport,
					accent: "bg-[#1d7a45]"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ZoneBoard, {
					title: "股票异动",
					items: board.anomalies,
					accent: "bg-[#d97706]"
				})
			]
		}) : null]
	}) });
}
//#endregion
export { OpportunityPage as component };
