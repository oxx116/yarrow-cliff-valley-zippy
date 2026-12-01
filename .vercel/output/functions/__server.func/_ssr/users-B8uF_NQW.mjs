import { o as __toESM } from "../_runtime.mjs";
import { Z as require_react, w as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { i as createMember, m as setMemberAccess, o as listMembers, p as resetMemberPassword, r as batchMembers, s as listStockClicks } from "./access-BQuRc2aQ.mjs";
import { t as TickerLogo } from "./ticker-logo-zHJUc61q.mjs";
import { a as getAdminStatus } from "./levels-YfXnoSUx.mjs";
import { t as RedirectToSignIn } from "./gates-e0zVTxsy.mjs";
import { t as RequireAccess } from "./require-access-D9SEGxIv.mjs";
import { i as useCurrentUserState, r as ProviderMark } from "./router-C5VIFrTY.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/users-B8uF_NQW.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function statusOf(member) {
	if (member.isAdmin) return "管理员";
	if (member.disabled) return "已停用";
	if (member.active) return "可访问";
	return "已到期";
}
function UsersPage() {
	const { user, isPending } = useCurrentUserState();
	const [admin, setAdmin] = (0, import_react.useState)(false);
	const [ready, setReady] = (0, import_react.useState)(false);
	const [rows, setRows] = (0, import_react.useState)([]);
	const [message, setMessage] = (0, import_react.useState)("");
	const [tone, setTone] = (0, import_react.useState)("bad");
	const [email, setEmail] = (0, import_react.useState)("");
	const [password, setPassword] = (0, import_react.useState)("");
	const [days, setDays] = (0, import_react.useState)("30");
	const [adding, setAdding] = (0, import_react.useState)(false);
	const [query, setQuery] = (0, import_react.useState)("");
	const [filter, setFilter] = (0, import_react.useState)("全部");
	const [focusId, setFocusId] = (0, import_react.useState)(null);
	const detailRef = (0, import_react.useRef)(null);
	const [picked, setPicked] = (0, import_react.useState)([]);
	const [batchDays, setBatchDays] = (0, import_react.useState)("30");
	const [confirmIds, setConfirmIds] = (0, import_react.useState)(null);
	async function load() {
		setRows(await listMembers());
	}
	(0, import_react.useEffect)(() => {
		if (!user) return;
		let alive = true;
		getAdminStatus().then(async (status) => {
			if (!alive) return;
			setAdmin(status.isAdmin);
			setReady(true);
			if (status.isAdmin) await load();
			else window.location.replace("/");
		}).catch(() => {
			if (alive) setReady(true);
		});
		return () => {
			alive = false;
		};
	}, [user]);
	(0, import_react.useEffect)(() => {
		if (!focusId) return;
		detailRef.current?.scrollIntoView({
			behavior: "smooth",
			block: "start"
		});
	}, [focusId]);
	const counts = (0, import_react.useMemo)(() => {
		return {
			全部: rows.length,
			可访问: rows.filter((member) => !member.isAdmin && member.active && !member.disabled).length,
			已到期: rows.filter((member) => !member.isAdmin && !member.disabled && !member.active).length,
			已停用: rows.filter((member) => member.disabled).length,
			管理员: rows.filter((member) => member.isAdmin).length
		};
	}, [rows]);
	const shown = (0, import_react.useMemo)(() => {
		const needle = query.trim().toLowerCase();
		return rows.filter((member) => {
			const status = statusOf(member);
			if (filter !== "全部" && status !== filter) return false;
			if (!needle) return true;
			return member.name.toLowerCase().includes(needle) || member.email.toLowerCase().includes(needle);
		});
	}, [
		rows,
		query,
		filter
	]);
	function findUser(event) {
		event.preventDefault();
		const needle = query.trim().toLowerCase();
		if (!needle) {
			setFocusId(null);
			setMessage("");
			return;
		}
		const exact = rows.find((member) => member.name.toLowerCase() === needle || member.email.toLowerCase() === needle);
		const fuzzy = rows.filter((member) => member.name.toLowerCase().includes(needle) || member.email.toLowerCase().includes(needle));
		const hit = exact ?? (fuzzy.length === 1 ? fuzzy[0] : null);
		if (!hit) {
			setFocusId(null);
			setTone("bad");
			setMessage(fuzzy.length > 1 ? "有多个用户名匹配，请输入更完整的用户名。" : "没有这个用户名。");
			return;
		}
		setMessage("");
		setFocusId(hit.id);
	}
	async function add(event) {
		event.preventDefault();
		setMessage("");
		setAdding(true);
		try {
			await createMember({ data: {
				email,
				password,
				days
			} });
			setEmail("");
			setPassword("");
			setDays("30");
			setTone("ok");
			setMessage("已添加用户。");
			await load();
		} catch (cause) {
			setTone("bad");
			setMessage(cause instanceof Error ? cause.message : "没有添加");
		} finally {
			setAdding(false);
		}
	}
	async function run(task, ok = "") {
		setMessage("");
		try {
			await task();
			setPicked([]);
			setConfirmIds(null);
			if (ok) {
				setTone("ok");
				setMessage(ok);
			}
			await load();
			return true;
		} catch (cause) {
			setTone("bad");
			setMessage(cause instanceof Error ? cause.message : "没有完成");
			return false;
		}
	}
	if (isPending || user && !ready) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", {
		className: "mx-auto max-w-3xl px-5 py-16",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-10 w-40 rounded-full bg-surface" })
	});
	if (!user) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RedirectToSignIn, {});
	const selectable = shown.filter((member) => !member.isAdmin);
	const focus = rows.find((member) => member.id === focusId) ?? null;
	function toggle(id) {
		setPicked((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
	}
	async function batch(action, ids = picked) {
		await run(() => batchMembers({ data: {
			userIds: ids,
			action,
			days: action === "renew" ? batchDays : void 0
		} }), action === "delete" ? `已删除 ${ids.length} 个账户` : action === "disable" ? `已停用 ${ids.length} 个账户` : action === "enable" ? `已恢复 ${ids.length} 个账户` : `已续期 ${ids.length} 个账户`);
		if (action === "delete") setFocusId(null);
	}
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RequireAccess, { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
		className: "mx-auto max-w-3xl px-5 py-14",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
				className: "text-4xl font-semibold tracking-tight",
				children: "用户。"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-3 text-sm leading-6 text-muted",
				children: "用 Google 或 X 注册的，名字旁边会有对应标记。本站注册的不标记。密码已加密，不能查看，只能重设。"
			}),
			!admin ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-8 text-sm text-muted",
				children: "只有管理员可以管理用户。"
			}) : null,
			admin ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "mt-6 grid grid-cols-2 gap-2 sm:grid-cols-5",
					children: Object.keys(counts).map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => {
							setFilter(item);
							setFocusId(null);
							setPicked([]);
						},
						className: `rounded-2xl px-3 py-3 text-left transition-colors ${filter === item ? "bg-ink text-surface" : "bg-surface text-ink card-shadow"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: `block text-xs ${filter === item ? "text-white/70" : "text-faint"}`,
							children: item
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "mt-1 block text-xl font-semibold tabular-nums",
							children: counts[item]
						})]
					}, item))
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
					onSubmit: add,
					className: "card-shadow mt-5 space-y-3 rounded-3xl bg-surface p-5",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-sm font-semibold text-ink",
							children: "添加用户"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid gap-3 sm:grid-cols-[1fr_1fr_5.5rem]",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "email",
									required: true,
									value: email,
									placeholder: "邮箱",
									onChange: (event) => setEmail(event.target.value),
									className: "h-12 rounded-2xl bg-bg px-4 text-sm outline-none"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "password",
									required: true,
									minLength: 8,
									value: password,
									placeholder: "初始密码，至少 8 位",
									onChange: (event) => setPassword(event.target.value),
									className: "h-12 rounded-2xl bg-bg px-4 text-sm outline-none"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									inputMode: "numeric",
									value: days,
									"aria-label": "访问天数",
									placeholder: "天数",
									onChange: (event) => setDays(event.target.value),
									className: "h-12 rounded-2xl bg-bg px-4 text-sm outline-none"
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between gap-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-xs text-faint",
								children: "默认 30 天。天数是从今天起可以访问的时长。"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "submit",
								disabled: adding,
								className: "h-11 shrink-0 rounded-full bg-ink px-5 text-sm font-medium text-surface disabled:opacity-60",
								children: adding ? "添加中" : "添加用户"
							})]
						})
					]
				}),
				message ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: `mt-4 text-sm ${tone === "ok" ? "text-[#1d7a45]" : "text-bad"}`,
					children: message
				}) : null,
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
					onSubmit: findUser,
					className: "mt-6 flex gap-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						value: query,
						placeholder: "输入用户名或邮箱，边输边筛",
						onChange: (event) => {
							setQuery(event.target.value);
							setFocusId(null);
							setMessage("");
						},
						className: "h-12 min-w-0 flex-1 rounded-full bg-surface px-5 text-sm outline-none card-shadow"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "submit",
						className: "h-12 shrink-0 rounded-full bg-ink px-5 text-sm font-medium text-surface",
						children: "打开"
					})]
				}),
				focus ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					ref: detailRef,
					className: "mt-4 scroll-mt-24",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: "mb-3 text-sm text-muted",
						onClick: () => setFocusId(null),
						children: "返回列表"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MemberCard, {
						member: focus,
						picked: false,
						open: true,
						onToggle: () => void 0,
						onRun: run,
						onDelete: () => setConfirmIds([focus.id])
					})]
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-4 flex flex-wrap items-center gap-3 text-sm",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "text-muted",
								onClick: () => setPicked(picked.length === selectable.length ? [] : selectable.map((member) => member.id)),
								children: picked.length === selectable.length && selectable.length > 0 ? "取消全选" : "全选"
							}),
							picked.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "text-faint",
								children: ["已选 ", picked.length]
							}) : null,
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "ml-auto text-faint",
								children: [
									shown.length,
									" / ",
									rows.length
								]
							})
						]
					}),
					picked.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-surface px-3 py-3 card-shadow",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "h-10 rounded-full bg-bg px-3 text-sm",
								onClick: () => void batch("disable"),
								children: "批量停用"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "h-10 rounded-full bg-bg px-3 text-sm",
								onClick: () => void batch("enable"),
								children: "批量恢复"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								value: batchDays,
								inputMode: "numeric",
								"aria-label": "批量续期天数",
								onChange: (event) => setBatchDays(event.target.value),
								className: "h-10 w-16 rounded-full bg-bg px-3 text-sm outline-none"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-sm text-muted",
								children: "天后到期"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "h-10 rounded-full bg-ink px-4 text-sm text-surface",
								onClick: () => void batch("renew"),
								children: "保存"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "h-10 rounded-full px-3 text-sm text-bad",
								onClick: () => setConfirmIds(picked),
								children: "批量删除"
							})
						]
					}) : null,
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-4 space-y-3",
						children: [shown.map((member) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MemberCard, {
							member,
							picked: picked.includes(member.id),
							onToggle: () => toggle(member.id),
							onRun: run,
							onDelete: () => setConfirmIds([member.id])
						}, member.id)), shown.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "py-8 text-center text-sm text-muted",
							children: "没有符合条件的用户。"
						}) : null]
					})
				] }),
				confirmIds ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "fixed inset-0 z-50 grid place-items-end bg-black/30 p-4 sm:place-items-center",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "w-full max-w-sm rounded-3xl bg-surface px-5 py-5 card-shadow",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-base font-semibold text-ink",
								children: "确认删除"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "mt-2 text-sm leading-6 text-muted",
								children: [
									"这 ",
									confirmIds.length,
									" 个账户删除后不能恢复。"
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mt-5 flex justify-end gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "h-10 rounded-full px-4 text-sm text-muted",
									onClick: () => setConfirmIds(null),
									children: "取消"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "h-10 rounded-full bg-bad px-4 text-sm text-white",
									onClick: () => void batch("delete", confirmIds),
									children: "确认删除"
								})]
							})
						]
					})
				}) : null
			] }) : null
		]
	}) });
}
function MemberCard({ member, picked, open = false, onToggle, onRun, onDelete }) {
	const [days, setDays] = (0, import_react.useState)("30");
	const [password, setPassword] = (0, import_react.useState)("");
	const [manage, setManage] = (0, import_react.useState)(open);
	const [clicksOpen, setClicksOpen] = (0, import_react.useState)(false);
	const [clicks, setClicks] = (0, import_react.useState)(null);
	const state = statusOf(member);
	const label = member.name && member.name !== member.email ? member.name : member.email;
	const chip = state === "管理员" ? "bg-ink text-surface" : state === "可访问" ? "bg-good-soft text-good" : state === "已停用" ? "bg-bg text-muted" : "bg-bad-soft text-bad";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
		className: `rounded-3xl bg-surface px-5 py-4 card-shadow ${picked ? "ring-1 ring-ink/15" : ""}`,
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-start justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "flex min-w-0 items-center gap-2 font-semibold",
					children: [
						member.isAdmin ? null : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "checkbox",
							checked: picked,
							onChange: onToggle,
							"aria-label": `选择 ${member.email}`,
							className: "h-4 w-4 shrink-0"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "truncate",
							children: label
						}),
						member.via.map((via) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ProviderMark, { via }, via))
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: `shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${chip}`,
					children: state
				})]
			}),
			label !== member.email ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-1 truncate text-sm text-muted",
				children: member.email
			}) : null,
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "mt-1 text-xs text-faint",
				children: [
					"注册 ",
					member.createdOn,
					member.isAdmin ? " · 永久访问" : member.expiresOn ? ` · 到 ${member.expiresOn}` : " · 暂无期限",
					member.hasPassword ? " · 密码已加密" : ""
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-3 flex flex-wrap gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: "h-9 rounded-full bg-bg px-4 text-sm text-ink",
					onClick: () => {
						if (clicksOpen) {
							setClicksOpen(false);
							return;
						}
						setClicks(null);
						setClicksOpen(true);
						listStockClicks({ data: { userId: member.id } }).then(setClicks).catch(() => setClicks([]));
					},
					children: "关注的股票"
				}), member.isAdmin ? null : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: "h-9 rounded-full bg-bg px-4 text-sm text-ink",
					onClick: () => setManage((value) => !value),
					children: manage ? "收起管理" : "管理"
				})]
			}),
			manage && !member.isAdmin ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-3 space-y-2 border-t border-line pt-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-center gap-2",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "h-10 rounded-full bg-bg px-3 text-sm",
							onClick: () => void onRun(() => setMemberAccess({ data: {
								userId: member.id,
								disabled: !member.disabled
							} }), member.disabled ? "已恢复访问" : "已停用"),
							children: member.disabled ? "恢复访问" : "停用"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: days,
							inputMode: "numeric",
							"aria-label": "访问天数",
							onChange: (event) => setDays(event.target.value),
							className: "h-10 w-16 rounded-full bg-bg px-3 text-sm outline-none"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-sm text-muted",
							children: "天后到期"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "h-10 rounded-full bg-ink px-4 text-sm text-surface",
							onClick: () => void onRun(() => setMemberAccess({ data: {
								userId: member.id,
								days
							} }), `已改为 ${days} 天后到期`),
							children: "保存"
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-center gap-2",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "password",
							value: password,
							placeholder: "新密码",
							onChange: (event) => setPassword(event.target.value),
							className: "h-10 w-40 rounded-full bg-bg px-3 text-sm outline-none"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "h-10 rounded-full bg-ink px-4 text-sm text-surface",
							onClick: () => {
								onRun(() => resetMemberPassword({ data: {
									userId: member.id,
									password
								} }), "密码已修改").then((ok) => {
									if (ok) setPassword("");
								});
							},
							children: "修改密码"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "h-10 rounded-full px-3 text-sm text-bad",
							onClick: onDelete,
							children: "删除"
						})
					]
				})]
			}) : null
		]
	}), clicksOpen ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
		className: "card-shadow mt-3 max-h-80 overflow-y-auto rounded-3xl bg-surface px-5 py-4",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
					className: "font-bold text-ink",
					children: "关注的股票"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: "text-sm text-muted",
					onClick: () => setClicksOpen(false),
					children: "收起"
				})]
			}),
			clicks == null ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-3 text-sm text-muted",
				children: "读取中"
			}) : null,
			clicks?.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-3 text-sm text-muted",
				children: "还没有点开过股票"
			}) : null,
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "mt-3 space-y-2",
				children: clicks?.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "flex items-center justify-between gap-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "flex items-center gap-2 text-base font-bold text-ink",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TickerLogo, { ticker: item.ticker }), item.ticker]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "text-base font-bold tabular-nums text-bad",
						children: item.hits
					})]
				}, item.ticker))
			})
		]
	}) : null] });
}
//#endregion
export { UsersPage as component };
