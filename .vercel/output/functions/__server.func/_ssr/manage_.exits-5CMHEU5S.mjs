import { o as __toESM } from "../_runtime.mjs";
import { Z as require_react, b as Link, w as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { l as loadBrief } from "./access-BQuRc2aQ.mjs";
import { t as TickerLogo } from "./ticker-logo-zHJUc61q.mjs";
import { c as listBreakoutExits, h as saveBreakoutExit, r as deleteBreakoutExit } from "./levels-YfXnoSUx.mjs";
import { t as RedirectToSignIn } from "./gates-e0zVTxsy.mjs";
import { i as useCurrentUserState } from "./router-C5VIFrTY.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/manage_.exits-5CMHEU5S.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function ExitsPage() {
	const { user, isPending } = useCurrentUserState();
	const [allowed, setAllowed] = (0, import_react.useState)(false);
	const [busy, setBusy] = (0, import_react.useState)(false);
	const [note, setNote] = (0, import_react.useState)("");
	const [exits, setExits] = (0, import_react.useState)([]);
	const [exitId, setExitId] = (0, import_react.useState)(null);
	const [ticker, setTicker] = (0, import_react.useState)("");
	const [cost, setCost] = (0, import_react.useState)("");
	const [price, setPrice] = (0, import_react.useState)("");
	const [entered, setEntered] = (0, import_react.useState)("");
	const [left, setLeft] = (0, import_react.useState)("");
	const [query, setQuery] = (0, import_react.useState)("");
	const [kind, setKind] = (0, import_react.useState)("全部");
	const [drop, setDrop] = (0, import_react.useState)(null);
	(0, import_react.useEffect)(() => {
		if (!user) return;
		let alive = true;
		loadBrief(user.id).then(async (brief) => {
			if (!alive || !brief.isAdmin) return;
			setAllowed(true);
			setExits(await listBreakoutExits());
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
	const shown = exits.filter((item) => kind === "全部" ? true : item.kind === kind).filter((item) => item.ticker.includes(query.trim().toUpperCase()));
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
				children: "历史止盈和历史止损。"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-3 text-sm leading-6 text-muted",
				children: "离场价高于建仓价记为止盈，低于建仓价记为止损。改完会重新算进累计收益。"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
				className: "card-shadow mt-6 space-y-3 rounded-3xl bg-surface p-6",
				onSubmit: (event) => {
					event.preventDefault();
					setBusy(true);
					setNote("");
					saveBreakoutExit({ data: {
						id: exitId,
						ticker,
						cost,
						exitPrice: price,
						enteredOn: entered,
						exitedOn: left
					} }).then(async (saved) => {
						setExits(await listBreakoutExits());
						setNote(exitId == null ? `已加入${saved.kind} ${saved.ticker}` : `已修改 ${saved.ticker}`);
						setExitId(null);
						setTicker("");
						setCost("");
						setPrice("");
						setEntered("");
						setLeft("");
					}).catch((cause) => setNote(cause instanceof Error ? cause.message : "没有写入")).finally(() => setBusy(false));
				},
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
						label: "股票代码",
						value: ticker,
						placeholder: "例如 TSM",
						onChange: setTicker
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
						label: "建仓价格",
						value: cost,
						placeholder: "成本",
						onChange: setCost
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
						label: "离场价格",
						value: price,
						placeholder: "止盈或止损时的价格",
						onChange: setPrice
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
						label: "建仓日期",
						value: entered,
						placeholder: "2026-11-10，可留空",
						onChange: setEntered
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
						label: "离场日期",
						value: left,
						placeholder: "2026-11-10，可留空",
						onChange: setLeft
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "submit",
							disabled: busy,
							className: "h-12 rounded-full bg-ink px-6 text-sm font-medium text-surface disabled:opacity-60",
							children: exitId == null ? "添加" : "保存修改"
						}), exitId != null ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "h-12 rounded-full px-5 text-sm text-muted",
							onClick: () => {
								setExitId(null);
								setTicker("");
								setCost("");
								setPrice("");
								setEntered("");
								setLeft("");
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
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "mt-4 flex gap-2",
				children: [
					"全部",
					"止盈",
					"止损"
				].map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: `h-9 rounded-full px-4 text-sm ${kind === item ? "bg-ink text-surface" : "bg-surface text-muted"}`,
					onClick: () => setKind(item),
					children: item
				}, item))
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
				value: query,
				placeholder: "查找代码",
				onChange: (event) => setQuery(event.target.value),
				className: "mt-3 h-12 w-full rounded-full bg-surface px-5 text-base text-ink outline-none placeholder:text-faint"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-4 space-y-3",
				children: [shown.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
					className: "rounded-2xl bg-surface px-4 py-3 card-shadow",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between gap-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "flex items-center gap-2 font-semibold text-ink",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TickerLogo, { ticker: item.ticker }), item.ticker]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: `text-sm font-semibold ${item.kind === "止盈" ? "text-[#00a650]" : "text-bad"}`,
								children: item.kind
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "mt-2 text-sm text-muted",
							children: [
								"建仓 ",
								item.cost,
								item.enteredOn ? ` · ${item.enteredOn}` : "",
								" · 离场 ",
								item.exitPrice,
								item.exitedOn ? ` · ${item.exitedOn}` : ""
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mt-3 flex gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "h-9 rounded-full bg-bg px-4 text-sm text-ink",
								onClick: () => {
									setExitId(item.id);
									setTicker(item.ticker);
									setCost(item.cost);
									setPrice(item.exitPrice);
									setEntered(item.enteredOn);
									setLeft(item.exitedOn);
									setDrop(null);
								},
								children: "修改"
							}), drop === item.id ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "h-9 rounded-full bg-bad px-4 text-sm text-white",
								onClick: () => {
									setBusy(true);
									deleteBreakoutExit({ data: { id: item.id } }).then(async () => {
										setExits(await listBreakoutExits());
										setDrop(null);
										setNote(`已删除 ${item.ticker}`);
									}).catch((cause) => setNote(cause instanceof Error ? cause.message : "没有删除")).finally(() => setBusy(false));
								},
								children: "确认删除"
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "h-9 rounded-full px-4 text-sm text-bad",
								onClick: () => setDrop(item.id),
								children: "删除"
							})]
						})
					]
				}, item.id)), shown.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-sm text-muted",
					children: "暂无"
				}) : null]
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
export { ExitsPage as component };
