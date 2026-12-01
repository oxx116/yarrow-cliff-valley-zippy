import { o as __toESM } from "../_runtime.mjs";
import { Z as require_react, b as Link, w as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { l as loadBrief } from "./access-BQuRc2aQ.mjs";
import { t as TickerLogo } from "./ticker-logo-zHJUc61q.mjs";
import { m as saveBreakoutEntry, n as deleteBreakoutEntry, s as listBreakoutBook } from "./levels-YfXnoSUx.mjs";
import { t as RedirectToSignIn } from "./gates-e0zVTxsy.mjs";
import { i as useCurrentUserState } from "./router-C5VIFrTY.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/manage_.returns--34ZV4oz.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function ReturnsPage() {
	const { user, isPending } = useCurrentUserState();
	const [allowed, setAllowed] = (0, import_react.useState)(false);
	const [busy, setBusy] = (0, import_react.useState)(false);
	const [note, setNote] = (0, import_react.useState)("");
	const [holdings, setHoldings] = (0, import_react.useState)([]);
	const [ticker, setTicker] = (0, import_react.useState)("");
	const [cost, setCost] = (0, import_react.useState)("");
	const [take, setTake] = (0, import_react.useState)("");
	const [stop, setStop] = (0, import_react.useState)("");
	const [editing, setEditing] = (0, import_react.useState)(false);
	const [query, setQuery] = (0, import_react.useState)("");
	const [drop, setDrop] = (0, import_react.useState)("");
	(0, import_react.useEffect)(() => {
		if (!user) return;
		let alive = true;
		loadBrief(user.id).then(async (brief) => {
			if (!alive || !brief.isAdmin) return;
			setAllowed(true);
			setHoldings(await listBreakoutBook());
		}).catch(() => void 0);
		return () => {
			alive = false;
		};
	}, [user]);
	if (isPending) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", { className: "mx-auto max-w-3xl px-5 py-16" });
	if (!user) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RedirectToSignIn, {});
	if (!allowed) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", {
		className: "mx-auto max-w-3xl px-5 py-16 text-sm text-muted",
		children: "这个账户不是管理员。"
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
		className: "mx-auto max-w-3xl px-5 py-14 md:py-20",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
				to: "/manage",
				className: "text-sm text-muted",
				children: "返回更新位置"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
				className: "mt-4 text-4xl font-semibold tracking-tight",
				children: "右侧突破后的累计投资收益。"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-3 text-sm leading-6 text-muted",
				children: "这里只管理已经计入累计投资收益的股票。开盘价或收盘价触及止盈、止损后，会自动移出这个板块。止损必须低于止盈。"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
				className: "card-shadow mt-6 space-y-3 rounded-3xl bg-surface p-6",
				onSubmit: (event) => {
					event.preventDefault();
					setBusy(true);
					setNote("");
					saveBreakoutEntry({ data: {
						ticker,
						cost,
						takeProfit: take,
						stopLoss: stop
					} }).then(async () => {
						setHoldings(await listBreakoutBook());
						setNote(editing ? `已修改 ${ticker.trim().toUpperCase()}` : `已加入 ${ticker.trim().toUpperCase()}`);
						setTicker("");
						setCost("");
						setTake("");
						setStop("");
						setEditing(false);
					}).catch((cause) => setNote(cause instanceof Error ? cause.message : "没有写入")).finally(() => setBusy(false));
				},
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
						label: "股票代码",
						value: ticker,
						placeholder: "例如 TSM",
						onChange: editing ? () => void 0 : setTicker
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
						label: "建仓价格",
						value: cost,
						placeholder: "回踩当天的收盘价",
						onChange: setCost
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
						label: "止盈价格",
						value: take,
						placeholder: "可以留空",
						onChange: setTake
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
						label: "止损价格",
						value: stop,
						placeholder: "可以留空",
						onChange: setStop
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "submit",
							disabled: busy,
							className: "h-12 rounded-full bg-ink px-6 text-sm font-medium text-surface disabled:opacity-60",
							children: editing ? "保存修改" : "添加"
						}), editing ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "h-12 rounded-full px-5 text-sm text-muted",
							onClick: () => {
								setEditing(false);
								setTicker("");
								setCost("");
								setTake("");
								setStop("");
							},
							children: "取消"
						}) : null]
					}),
					note ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-sm text-muted",
						children: note
					}) : null
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
				value: query,
				placeholder: "查找代码",
				onChange: (event) => setQuery(event.target.value),
				className: "mt-4 h-12 w-full rounded-full bg-surface px-5 text-base text-ink outline-none placeholder:text-faint"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "mt-4 space-y-3",
				children: holdings.filter((item) => item.ticker.includes(query.trim().toUpperCase())).map((item) => {
					const entry = Number(item.cost);
					const close = Number(item.close);
					const ret = Number.isFinite(entry) && entry > 0 && Number.isFinite(close) ? (close - entry) / entry : null;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
						className: "rounded-2xl bg-surface px-4 py-3 card-shadow",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between gap-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "flex items-center gap-2 font-semibold text-ink",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TickerLogo, { ticker: item.ticker }), item.ticker]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: `text-sm font-semibold tabular-nums ${ret == null ? "text-muted" : ret > 0 ? "text-[#00a650]" : ret < 0 ? "text-bad" : "text-muted"}`,
									children: ret == null ? "—" : `${ret > 0 ? "+" : ret < 0 ? "-" : ""}${Math.abs(ret * 100).toFixed(2)}%`
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "mt-2 text-sm text-muted",
								children: [
									"建仓 ",
									item.cost,
									item.enteredOn ? ` · ${item.enteredOn}` : "",
									item.close ? ` · 现价 ${item.close}` : ""
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "mt-1 text-sm text-muted",
								children: [
									"止盈 ",
									item.takeProfit || "未设",
									" · 止损 ",
									item.stopLoss || "未设"
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mt-3 flex gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "h-9 rounded-full bg-bg px-4 text-sm text-ink",
									onClick: () => {
										setEditing(true);
										setTicker(item.ticker);
										setCost(item.cost);
										setTake(item.takeProfit);
										setStop(item.stopLoss);
										setDrop("");
									},
									children: "修改"
								}), drop === item.ticker ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "h-9 rounded-full bg-bad px-4 text-sm text-white",
									onClick: () => {
										setBusy(true);
										deleteBreakoutEntry({ data: { ticker: item.ticker } }).then(async () => {
											setHoldings(await listBreakoutBook());
											setDrop("");
											setNote(`已移出 ${item.ticker}`);
										}).catch((cause) => setNote(cause instanceof Error ? cause.message : "没有删除")).finally(() => setBusy(false));
									},
									children: "确认删除"
								}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "h-9 rounded-full px-4 text-sm text-bad",
									onClick: () => setDrop(item.ticker),
									children: "删除"
								})]
							})
						]
					}, item.ticker);
				})
			})
		]
	});
}
function Field({ label, value, onChange, placeholder }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
		className: "block text-sm text-muted",
		children: [label, /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
			value,
			placeholder,
			onChange: (event) => onChange(event.target.value),
			className: "mt-1 h-12 w-full rounded-2xl bg-bg px-4 text-base text-ink outline-none placeholder:text-faint"
		})]
	});
}
//#endregion
export { ReturnsPage as component };
