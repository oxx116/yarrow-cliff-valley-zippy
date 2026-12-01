import { o as __toESM } from "../_runtime.mjs";
import { Z as require_react, b as Link, w as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { l as loadBrief } from "./access-BQuRc2aQ.mjs";
import { c as parseValueBand, s as parseBrief, u as usEasternStamp } from "./brief-BecoVJF8.mjs";
import { t as TickerLogo } from "./ticker-logo-zHJUc61q.mjs";
import { d as refreshClosesOnly, f as refreshOpensOnly, g as saveLevel, i as deleteLevel, t as claimAdmin, u as listLevels } from "./levels-YfXnoSUx.mjs";
import { t as ZoneChain } from "./zones-YXGhEVb3.mjs";
import { t as RedirectToSignIn } from "./gates-e0zVTxsy.mjs";
import { i as useCurrentUserState } from "./router-C5VIFrTY.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/manage-C8dmvxu5.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
var empty = {
	ticker: "",
	brief: "",
	value2026: "",
	value2027: "",
	comment: ""
};
function ManagePage() {
	const { user, isPending } = useCurrentUserState();
	const [access, setAccess] = (0, import_react.useState)("loading");
	const [rows, setRows] = (0, import_react.useState)([]);
	const [draft, setDraft] = (0, import_react.useState)(empty);
	const [editing, setEditing] = (0, import_react.useState)(null);
	const [message, setMessage] = (0, import_react.useState)("");
	const [note, setNote] = (0, import_react.useState)("");
	const [busy, setBusy] = (0, import_react.useState)(false);
	const [listQuery, setListQuery] = (0, import_react.useState)("");
	const [listNeedle, setListNeedle] = (0, import_react.useState)("");
	const parsed = parseBrief(draft.brief);
	const editingLevel = editing == null ? null : rows.find((row) => row.id === editing) ?? null;
	(0, import_react.useEffect)(() => {
		if (!user) return;
		let alive = true;
		loadBrief(user.id).then(async (brief) => {
			if (!alive) return;
			if (!brief.isAdmin) {
				setAccess("locked");
				return;
			}
			setAccess("admin");
			try {
				setRows(await listLevels());
			} catch (cause) {
				if (alive) setMessage(cause instanceof Error ? cause.message : "列表没有读出来");
			}
		}).catch(() => {
			if (alive) setAccess("locked");
		});
		return () => {
			alive = false;
		};
	}, [user]);
	if (isPending || user && access === "loading") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", {
		className: "mx-auto max-w-3xl px-5 py-16",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-10 w-40 rounded-full bg-surface" })
	});
	if (!user) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RedirectToSignIn, {});
	async function claim() {
		setBusy(true);
		setMessage("");
		try {
			if (!(await claimAdmin()).isAdmin) {
				setAccess("locked");
				setMessage("管理员已经确定，不能再有第二个。");
				return;
			}
			setAccess("admin");
			setRows(await listLevels());
		} catch (cause) {
			setMessage(cause instanceof Error ? cause.message : "没有设成管理员");
		} finally {
			setBusy(false);
		}
	}
	async function pullOpens() {
		setBusy(true);
		setMessage("");
		try {
			const result = await refreshOpensOnly();
			setRows(await listLevels());
			setNote(`已更新 ${result.opens} 只股票的开盘价。`);
		} catch (cause) {
			setMessage(cause instanceof Error ? cause.message : "开盘价没有拉下来");
		} finally {
			setBusy(false);
		}
	}
	async function pullCloses() {
		setBusy(true);
		setMessage("");
		try {
			const result = await refreshClosesOnly();
			setRows(await listLevels());
			setNote(`已更新 ${result.closes} 只股票的收盘价。`);
		} catch (cause) {
			setMessage(cause instanceof Error ? cause.message : "收盘价没有拉下来");
		} finally {
			setBusy(false);
		}
	}
	async function save(event) {
		event.preventDefault();
		setBusy(true);
		setMessage("");
		try {
			await saveLevel({ data: editing == null ? draft : {
				...draft,
				id: editing
			} });
			setRows(await listLevels());
			setDraft(empty);
			setEditing(null);
		} catch (cause) {
			setMessage(cause instanceof Error ? cause.message : "没有保存");
		} finally {
			setBusy(false);
		}
	}
	async function remove(id) {
		setBusy(true);
		setMessage("");
		try {
			await deleteLevel({ data: { id } });
			setRows(await listLevels());
			if (editing === id) {
				setEditing(null);
				setDraft(empty);
			}
		} catch (cause) {
			setMessage(cause instanceof Error ? cause.message : "没有删除");
		} finally {
			setBusy(false);
		}
	}
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
		className: "mx-auto max-w-7xl px-4 py-8 sm:px-6 md:py-12",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-end justify-between gap-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
					className: "text-3xl font-semibold tracking-tight text-ink md:text-4xl",
					children: "更新位置"
				}), access === "admin" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "mt-1.5 text-sm text-muted",
					children: [
						"共 ",
						rows.length,
						" 只股票 · 左侧编辑，右侧快速检索"
					]
				}) : null] }), access === "admin" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap gap-2",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							disabled: busy,
							onClick: () => void pullOpens(),
							className: "h-10 rounded-full bg-ink px-4 text-sm font-medium text-surface transition-opacity hover:opacity-90 disabled:opacity-60",
							children: busy ? "更新中…" : "更新开盘价"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							disabled: busy,
							onClick: () => void pullCloses(),
							className: "h-10 rounded-full bg-ink px-4 text-sm font-medium text-surface transition-opacity hover:opacity-90 disabled:opacity-60",
							children: busy ? "更新中…" : "更新收盘价"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
							to: "/manage/returns",
							className: "inline-flex h-10 items-center rounded-full border border-black/[0.06] bg-surface px-4 text-sm font-medium text-ink card-shadow transition-colors hover:bg-white",
							children: "累计投资收益"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
							to: "/manage/exits",
							className: "inline-flex h-10 items-center rounded-full border border-black/[0.06] bg-surface px-4 text-sm font-medium text-ink card-shadow transition-colors hover:bg-white",
							children: "历史止盈止损"
						})
					]
				}) : null]
			}),
			access === "open" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				disabled: busy,
				onClick: () => void claim(),
				className: "mt-8 h-12 rounded-full bg-ink px-6 text-sm font-medium text-surface disabled:opacity-60",
				children: "把这个账户设为管理员"
			}) : null,
			access === "locked" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-8 text-sm text-muted",
				children: "这个账户不是管理员，不能改位置。"
			}) : null,
			access === "admin" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [note ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-4 inline-block rounded-full bg-[#e7f6ee] px-4 py-1.5 text-sm font-medium text-[#006747]",
				children: note
			}) : null, /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(21rem,0.85fr)] lg:items-stretch",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
					onSubmit: save,
					className: "card-shadow-lg flex flex-col gap-4 rounded-3xl border border-black/[0.05] bg-surface p-5 md:p-6",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between gap-3 border-b border-black/[0.05] pb-3.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-2.5",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `h-5 w-1 rounded-full ${editing == null ? "bg-[#006747]" : "bg-[#3d6f8f]"}` }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "text-base font-semibold text-ink",
										children: editing == null ? "添加股票" : `正在编辑 ${draft.ticker || "股票"}`
									}),
									editing != null ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "rounded-full bg-[#3d6f8f]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#3d6f8f]",
										children: "编辑模式"
									}) : null
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-2",
								children: [(draft.ticker || draft.comment || draft.brief || draft.value2026 || draft.value2027) && editing == null ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "rounded-full px-3 py-1 text-xs font-medium text-faint transition-colors hover:bg-black/[0.05] hover:text-ink",
									onClick: () => setDraft(empty),
									children: "清空"
								}) : null, editing != null ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "rounded-full bg-black/[0.05] px-3 py-1 text-xs font-medium text-muted transition-colors hover:bg-black/[0.1] hover:text-ink",
									onClick: () => {
										setEditing(null);
										setDraft(empty);
									},
									children: "退出编辑"
								}) : null]
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid gap-3.5 sm:grid-cols-[12rem_minmax(0,1fr)]",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
								label: "股票代码",
								value: draft.ticker,
								placeholder: "如 TSM（不填取第一行）",
								onChange: (ticker) => setDraft({
									...draft,
									ticker
								})
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-2 gap-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ValueField, {
									label: "2026 价值区间",
									value: draft.value2026,
									placeholder: "258-476",
									onChange: (value2026) => setDraft({
										...draft,
										value2026
									})
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ValueField, {
									label: "2027 价值区间",
									value: draft.value2027,
									placeholder: "333-614",
									onChange: (value2027) => setDraft({
										...draft,
										value2027
									})
								})]
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "block text-xs font-semibold tracking-wide text-muted",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "flex items-center justify-between gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "快评" }), editingLevel?.commentAt && draft.comment.trim() ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "text-[11px] font-normal tabular-nums text-faint",
									children: ["最后修改 ", usEasternStamp(editingLevel.commentAt)]
								}) : null]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
								value: draft.comment,
								rows: 3,
								placeholder: "对这只股票的看法，用户搜索后会显示在代码下方…",
								onChange: (event) => setDraft({
									...draft,
									comment: event.target.value
								}),
								className: "mt-1.5 w-full resize-y rounded-2xl border border-black/[0.07] bg-bg px-3.5 py-2.5 text-sm leading-6 text-ink outline-none transition-colors placeholder:text-faint focus:border-[#3d6f8f]/50 focus:bg-white focus:ring-2 focus:ring-[#3d6f8f]/10"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "block text-xs font-semibold tracking-wide text-muted",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "flex items-center justify-between gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "支撑和压力" }), draft.brief.trim() ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "flex items-center gap-1.5 text-[11px] font-medium",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "rounded-full bg-[#e8f6ee] px-2 py-0.5 text-[#1d7a45]",
										children: ["支撑 ", parsed.support.length]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "rounded-full bg-[#fdeceb] px-2 py-0.5 text-[#c41e16]",
										children: ["压力 ", parsed.resistance.length]
									})]
								}) : null]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
								value: draft.brief,
								rows: 8,
								placeholder: "TSM\n支撑\n320-350（强）长线\n\n压力\n360-378（强）长线\n410-424（强）右侧突破",
								onChange: (event) => {
									const brief = event.target.value;
									const next = parseBrief(brief);
									setDraft((current) => ({
										...current,
										brief,
										ticker: current.ticker || next.ticker
									}));
								},
								className: "mt-1.5 w-full resize-y rounded-2xl border border-black/[0.07] bg-bg px-3.5 py-2.5 text-sm leading-6 text-ink outline-none transition-colors placeholder:text-faint focus:border-[#3d6f8f]/50 focus:bg-white focus:ring-2 focus:ring-[#3d6f8f]/10"
							})]
						}),
						draft.brief.trim() ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-2xl border border-black/[0.05] bg-bg/70 px-4 py-3",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "text-xs font-medium text-faint",
									children: [
										"实时预览 · 支撑 ",
										parsed.support.length,
										" 档 · 压力 ",
										parsed.resistance.length,
										" 档",
										parsed.ticker ? ` · 代码 ${parsed.ticker}` : ""
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ZoneChain, {
									support: parsed.support,
									resistance: parsed.resistance,
									close: ""
								}),
								parsed.skipped.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "mt-2.5 text-xs font-medium text-bad",
									children: ["未识别行：", parsed.skipped.join("、")]
								}) : null
							]
						}) : null,
						message ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "rounded-xl bg-[#fdeceb] px-3.5 py-2 text-xs font-medium text-bad",
							children: message
						}) : null,
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between gap-3 border-t border-black/[0.05] pt-3.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-2.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "submit",
									disabled: busy,
									className: `h-10 rounded-full px-6 text-sm font-semibold text-white shadow-sm transition-all hover:opacity-90 active:scale-[0.99] disabled:opacity-60 ${editing == null ? "bg-[#006747]" : "bg-[#3d6f8f]"}`,
									children: busy ? "保存中…" : editing == null ? "确认添加" : "保存修改"
								}), editing != null ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "h-10 rounded-full border border-black/[0.08] bg-white px-4 text-sm font-medium text-muted transition-colors hover:bg-black/[0.03] hover:text-ink",
									onClick: () => {
										setEditing(null);
										setDraft(empty);
									},
									children: "取消"
								}) : null]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[11px] text-faint",
								children: "每行一个区间，自动识别强弱与右侧"
							})]
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "relative flex flex-col gap-3 lg:h-full",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-col gap-3 lg:absolute lg:inset-0",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
							className: "flex shrink-0 gap-2 rounded-3xl border border-black/[0.05] bg-surface p-2 card-shadow",
							onSubmit: (event) => {
								event.preventDefault();
								setListNeedle(listQuery.trim().toUpperCase());
							},
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									value: listQuery,
									placeholder: "搜索已添加的代码或名称…",
									autoComplete: "off",
									onChange: (event) => {
										const next = event.target.value;
										setListQuery(next);
										setListNeedle(next.trim().toUpperCase());
									},
									className: "h-10 min-w-0 flex-1 rounded-full bg-transparent px-4 text-sm text-ink outline-none placeholder:text-faint"
								}),
								listQuery ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => {
										setListQuery("");
										setListNeedle("");
									},
									className: "grid size-10 shrink-0 place-items-center rounded-full text-sm text-faint hover:bg-black/[0.04] hover:text-ink",
									"aria-label": "清空搜索",
									children: "✕"
								}) : null,
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "submit",
									className: "h-10 shrink-0 rounded-full bg-ink px-5 text-sm font-medium text-surface transition-opacity hover:opacity-90",
									children: "搜索"
								})
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "space-y-2.5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-1",
							children: (() => {
								const matched = rows.filter((level) => {
									if (!listNeedle) return true;
									return level.ticker.toUpperCase().includes(listNeedle) || level.name.toUpperCase().includes(listNeedle);
								});
								const visible = matched.slice(0, 5);
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
									visible.map((level) => {
										const brief = parseBrief(level.brief);
										const isEditing = editing === level.id;
										return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
											className: `rounded-2xl border bg-surface px-4 py-3 transition-all card-shadow ${isEditing ? "border-[#3d6f8f] ring-2 ring-[#3d6f8f]/15" : "border-black/[0.05] hover:border-black/15"}`,
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "flex items-start justify-between gap-3",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
														className: "min-w-0",
														children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
															className: "flex flex-wrap items-center gap-x-2 gap-y-1",
															children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
																className: "flex items-center gap-2 text-base font-bold text-ink",
																children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TickerLogo, { ticker: level.ticker || level.name }), level.ticker || level.name]
															}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
																className: "text-[11px] text-faint",
																children: level.updatedOn
															})]
														}), level.name && level.name !== level.ticker ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
															className: "mt-0.5 truncate text-xs text-muted",
															children: level.name
														}) : null]
													}), level.lastClose ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
														className: "shrink-0 text-base font-bold tabular-nums tracking-tight text-ink",
														children: ["$", level.lastClose]
													}) : null]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "mt-2 flex flex-wrap gap-1.5 text-[11px]",
													children: [
														/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
															className: "rounded-full bg-[#e8f6ee] px-2.5 py-0.5 font-medium text-[#1d7a45]",
															children: ["支撑 ", brief.support.length]
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
															className: "rounded-full bg-[#fdeceb] px-2.5 py-0.5 font-medium text-[#c41e16]",
															children: ["压力 ", brief.resistance.length]
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
															className: "rounded-full bg-bg px-2.5 py-0.5 text-muted",
															children: ["2026 ", valueText(level.value2026)]
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
															className: "rounded-full bg-bg px-2.5 py-0.5 text-muted",
															children: ["2027 ", valueText(level.value2027)]
														})
													]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "mt-2.5 flex items-center justify-end gap-2 border-t border-black/[0.04] pt-2",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
														type: "button",
														className: `h-8 rounded-full px-4 text-xs font-medium transition-colors ${isEditing ? "bg-[#3d6f8f] text-white" : "bg-bg text-ink hover:bg-black/[0.08]"}`,
														onClick: () => {
															setEditing(level.id);
															setDraft({
																ticker: level.ticker,
																brief: level.brief,
																value2026: level.value2026,
																value2027: level.value2027,
																comment: level.comment
															});
															if (window.innerWidth < 1024) window.scrollTo({
																top: 0,
																behavior: "smooth"
															});
														},
														children: isEditing ? "正在编辑" : "编辑"
													}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
														type: "button",
														className: "h-8 rounded-full px-3 text-xs font-medium text-bad transition-colors hover:bg-[#fdeceb]",
														onClick: () => void remove(level.id),
														children: "删除"
													})]
												})
											]
										}, level.id);
									}),
									matched.length > 5 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
										className: "py-1.5 text-center text-[11px] text-faint",
										children: [
											"显示前 5 只（共 ",
											matched.length,
											" 只），输入代码可精确查找"
										]
									}) : null,
									listNeedle && matched.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "rounded-2xl border border-dashed border-black/10 py-10 text-center text-sm text-muted",
										children: "没有找到这只股票"
									}) : null
								] });
							})()
						})]
					})
				})]
			})] }) : null
		]
	});
}
function valueText(raw) {
	const band = parseValueBand(raw);
	return band ? `${band.low}–${band.high}` : "暂无数据";
}
function ValueField({ label, value, onChange, placeholder }) {
	const band = parseValueBand(value);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
		className: "block text-xs font-semibold tracking-wide text-muted",
		children: [
			label,
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
				value,
				placeholder,
				onChange: (event) => onChange(event.target.value),
				className: "mt-1.5 h-10 w-full rounded-xl border border-black/[0.07] bg-bg px-3.5 text-sm font-medium text-ink outline-none transition-colors placeholder:font-normal placeholder:text-faint focus:border-[#3d6f8f]/50 focus:bg-white focus:ring-2 focus:ring-[#3d6f8f]/10"
			}),
			value.trim() ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: `mt-1 block text-[11px] font-normal ${band ? "text-faint" : "text-bad"}`,
				children: band ? `区间 ${band.low}–${band.high} · 中位 ${Math.round((band.low + band.high) / 2)}` : "未识别区间"
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "mt-1 block text-[11px] font-normal text-faint",
				children: "例：258-476"
			})
		]
	});
}
function Field({ label, value, onChange, placeholder }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
		className: "block text-xs font-semibold tracking-wide text-muted",
		children: [label, /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
			value,
			placeholder,
			onChange: (event) => onChange(event.target.value),
			className: "mt-1.5 h-10 w-full rounded-xl border border-black/[0.07] bg-bg px-3.5 text-sm font-semibold uppercase text-ink outline-none transition-colors placeholder:font-normal placeholder:normal-case placeholder:text-faint focus:border-[#3d6f8f]/50 focus:bg-white focus:ring-2 focus:ring-[#3d6f8f]/10"
		})]
	});
}
//#endregion
export { ManagePage as component };
