import { o as __toESM, r as __exportAll } from "../_runtime.mjs";
import { C as useRouter, Z as require_react, _ as lazyRouteComponent, b as Link, d as Scripts, f as HeadContent, g as Outlet, h as createRouter, p as useRouterState, v as createFileRoute, w as require_jsx_runtime, x as useNavigate, y as createRootRoute } from "../_libs/@tanstack/react-router+[...].mjs";
import { l as loadBrief } from "./access-BQuRc2aQ.mjs";
import { L as string, N as number, P as object, R as union, j as literal } from "../_libs/@better-auth/core+[...].mjs";
import { n as clearSignedOutLocal } from "./signed-out-BdFgRLvI.mjs";
import { a as signOut, t as authClient } from "./client--Zc4NRoT.mjs";
import { t as TickerLogo } from "./ticker-logo-zHJUc61q.mjs";
import { l as listHome, p as runCronQuotes } from "./levels-YfXnoSUx.mjs";
import { t as auth } from "./server-BAtmvMT1.mjs";
import { t as TriangleAlert } from "../_libs/lucide-react.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/use-current-user-Q2TY8Arx.js
var import_react = /* @__PURE__ */ __toESM(require_react());
/**
* Current user + loading state. Same behavior in live preview and when deployed:
*   - Auth enabled -> the real signed-in user; `user` is `null` while
*                            the session resolves (`isPending: true`) and when
*                            signed out (`isPending: false`). Session comes from
*                            Better Auth `useSession()` → `/api/auth/get-session`
*                            (cookie when deployed; bearer in live preview).
*   - Auth disabled (`VITE_AUTH_ENABLED=false`) -> `DEV_USER`, never pending.
*
* Protect a route by waiting out `isPending` before acting on `user` —
* redirecting on `user: null` alone bounces signed-in visitors to sign-in on
* every hard reload:
*
*   import { RedirectToSignIn } from "@/lib/auth/gates";
*   const { user, isPending } = useCurrentUserState();
*   if (isPending) return null;              // still resolving — don't redirect yet
*   if (!user) return <RedirectToSignIn />;  // definitely signed out
*
* `authEnabled` is a module-level constant fixed at load, so the guarded hook
* call keeps a stable hook order across every render of a given component.
*/
function useCurrentUserState() {
	return useSessionUserState();
}
function useSessionUserState() {
	const { data, isPending } = authClient.useSession();
	const id = data?.user.id;
	const displayName = data?.user.name ?? null;
	const primaryEmail = data?.user.email ?? null;
	const profileImageUrl = data?.user.image ?? null;
	const user = (0, import_react.useMemo)(() => id ? {
		id,
		displayName,
		primaryEmail,
		profileImageUrl,
		isDevFallback: false
	} : null, [
		id,
		displayName,
		primaryEmail,
		profileImageUrl
	]);
	return (0, import_react.useMemo)(() => ({
		user,
		isPending
	}), [user, isPending]);
}
//#endregion
//#region node_modules/.nitro/vite/services/ssr/assets/provider-mark-CuJpdw3Y.js
var import_jsx_runtime = require_jsx_runtime();
function ProviderMark({ via }) {
	const title = via === "google" ? "Google" : "X";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
		title,
		className: "inline-flex h-4 w-4 shrink-0 items-center justify-center text-ink",
		children: via === "google" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
			width: "14",
			height: "14",
			viewBox: "0 0 48 48",
			"aria-label": title,
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
					fill: "#FFC107",
					d: "M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3.1l5.7-5.7C34.2 6.1 29.4 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.7-.4-3.5z"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
					fill: "#FF3D00",
					d: "M6.3 14.7l6.6 4.8C14.7 16 19 12 24 12c3.1 0 5.8 1.2 8 3.1l5.7-5.7C34.2 6.1 29.4 4 24 4 16.3 4 9.6 8.3 6.3 14.7z"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
					fill: "#4CAF50",
					d: "M24 44c5.2 0 10-2 13.6-5.2l-6.3-5.3C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
					fill: "#1976D2",
					d: "M43.6 20.5H42V20H24v8h11.3c-1 2.9-3.1 5.2-5.9 6.5l6.3 5.3C38.2 37.3 44 32 44 24c0-1.3-.1-2.7-.4-3.5z"
				})
			]
		}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", {
			width: "12",
			height: "12",
			viewBox: "0 0 24 24",
			"aria-label": title,
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				fill: "currentColor",
				d: "M18.2 2H21l-6.5 7.4L22 22h-6.8l-4.3-6.6L6 22H3.2l7-8L2 2h7l3.9 6.1L18.2 2zm-1.2 18h1.8L7.1 3.9H5.2L17 20z"
			})
		})
	});
}
//#endregion
//#region node_modules/.nitro/vite/services/ssr/assets/command-search-BZ3zHI4M.js
function useShortcutLabel() {
	const [label, setLabel] = (0, import_react.useState)("Ctrl K");
	(0, import_react.useEffect)(() => {
		if (/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)) setLabel("⌘K");
	}, []);
	return label;
}
function visibleSearch() {
	const box = document.getElementById("stock-search");
	return box instanceof HTMLInputElement && box.offsetParent !== null ? box : null;
}
function CommandSearch() {
	const label = useShortcutLabel();
	const [open, setOpen] = (0, import_react.useState)(false);
	const [query, setQuery] = (0, import_react.useState)("");
	const [rows, setRows] = (0, import_react.useState)(null);
	const [active, setActive] = (0, import_react.useState)(0);
	const input = (0, import_react.useRef)(null);
	(0, import_react.useEffect)(() => {
		const onKey = (event) => {
			if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
			if (window.location.pathname === "/login") return;
			event.preventDefault();
			const box = visibleSearch();
			if (box) {
				box.focus();
				box.select();
				return;
			}
			setOpen(true);
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);
	(0, import_react.useEffect)(() => {
		if (!open) return;
		setQuery("");
		setActive(0);
		const frame = window.requestAnimationFrame(() => input.current?.focus());
		if (!rows) listHome().then((next) => setRows(next.levels.map((level) => ({
			ticker: level.ticker,
			name: level.name
		})))).catch(() => setRows([]));
		const onKey = (event) => {
			if (event.key === "Escape") setOpen(false);
		};
		window.addEventListener("keydown", onKey);
		return () => {
			window.cancelAnimationFrame(frame);
			window.removeEventListener("keydown", onKey);
		};
	}, [open, rows]);
	const hits = (0, import_react.useMemo)(() => {
		const needle = query.trim().toLowerCase();
		if (!needle) return (rows ?? []).slice(0, 8);
		return (rows ?? []).filter((row) => row.ticker.toLowerCase().includes(needle) || row.name.toLowerCase().includes(needle)).slice(0, 8);
	}, [rows, query]);
	function choose(ticker) {
		const symbol = ticker.trim().toUpperCase();
		if (!symbol) return;
		setOpen(false);
		if (window.location.pathname === "/") {
			window.dispatchEvent(new CustomEvent("app-find", { detail: symbol }));
			return;
		}
		window.location.assign(`/?q=${encodeURIComponent(symbol)}`);
	}
	if (!open) return null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "fixed inset-0 z-50 bg-black/35 px-4 pt-[12vh]",
		onMouseDown: () => setOpen(false),
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mx-auto w-full max-w-xl overflow-hidden rounded-3xl bg-[#f4f3ef] shadow-xl",
			onMouseDown: (event) => event.stopPropagation(),
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("form", {
					onSubmit: (event) => {
						event.preventDefault();
						const pick = hits[active] ?? hits[0];
						if (pick) choose(pick.ticker);
					},
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: "flex items-center gap-3 border-b border-black/10 px-4",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "sr-only",
								children: "搜索股票代码"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								ref: input,
								value: query,
								autoComplete: "off",
								placeholder: "搜索股票代码",
								onChange: (event) => {
									setQuery(event.target.value);
									setActive(0);
								},
								onKeyDown: (event) => {
									if (event.key === "ArrowDown") {
										event.preventDefault();
										setActive((index) => Math.min(index + 1, Math.max(hits.length - 1, 0)));
									} else if (event.key === "ArrowUp") {
										event.preventDefault();
										setActive((index) => Math.max(index - 1, 0));
									}
								},
								className: "h-14 min-w-0 flex-1 bg-transparent text-lg text-ink outline-none placeholder:text-faint"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("kbd", {
								className: "rounded-md border border-black/10 bg-white px-1.5 py-0.5 text-[11px] text-faint",
								children: label
							})
						]
					})
				}),
				rows === null ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "px-4 py-4 text-sm text-muted",
					children: "正在读取"
				}) : null,
				rows && hits.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "px-4 py-4 text-sm text-muted",
					children: "无观察结果，敬请期待"
				}) : null,
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { children: hits.map((row, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					className: `flex w-full items-center gap-2 px-4 py-3 text-left ${index === active ? "bg-white" : ""}`,
					onMouseEnter: () => setActive(index),
					onClick: () => choose(row.ticker),
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TickerLogo, { ticker: row.ticker }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "font-bold text-ink",
							children: row.ticker
						}),
						row.name ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "truncate text-sm text-faint",
							children: row.name
						}) : null
					]
				}) }, row.ticker)) })
			]
		})
	});
}
//#endregion
//#region node_modules/.nitro/vite/services/ssr/assets/router-C5VIFrTY.js
var router_C5VIFrTY_exports = /* @__PURE__ */ __exportAll({ getRouter: () => getRouter });
var FALLBACK_MESSAGE = "An unexpected error occurred. Try reloading the page.";
function errorMessage(error) {
	if (error instanceof Error && error.message) return error.message;
	if (typeof error === "string" && error) return error;
	return FALLBACK_MESSAGE;
}
function AppErrorComponent({ error }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
		className: "flex min-h-screen flex-col items-center justify-center gap-3 px-6 text-center bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "text-red-500",
				"aria-hidden": "true",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, {
					className: "size-10",
					strokeWidth: 2
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
				className: "text-lg font-semibold",
				children: "Something went wrong"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "max-w-md text-sm break-words text-zinc-500 dark:text-zinc-400",
				children: errorMessage(error)
			})
		]
	});
}
/**
* Path-based preview hosts serve the dev server under `/{port_id}/` and strip
* that prefix before forwarding, so SSR sees `/` while the browser URL keeps the
* prefix. TanStack Start resets `basepath` on hydration, so a `rewrite` keeps
* client routing and generated links aligned with the public URL.
*/
var PATH_BASED_PREVIEW_HOSTS = /* @__PURE__ */ new Set([
	"preview.grok.genai.mil",
	"preview.grok.mil",
	"preview.grokgsac.com"
]);
var PORT_ID_PREFIX = /^\/hds-[a-z0-9]+-\d+-[a-z0-9]+(?=\/|$)/i;
function previewPathPrefix(hostname, pathname) {
	if (!PATH_BASED_PREVIEW_HOSTS.has(hostname.toLowerCase())) return void 0;
	return PORT_ID_PREFIX.exec(pathname)?.[0];
}
function prefixRewrite(prefix) {
	return {
		input: ({ url }) => {
			if (url.pathname === prefix) url.pathname = "/";
			else if (url.pathname.startsWith(`${prefix}/`)) url.pathname = url.pathname.slice(prefix.length);
			return url;
		},
		output: ({ url }) => {
			url.pathname = `${prefix}${url.pathname}`;
			return url;
		}
	};
}
function previewPathRewrite() {
	if (typeof window === "undefined") return void 0;
	const prefix = previewPathPrefix(window.location.hostname, window.location.pathname);
	return prefix ? prefixRewrite(prefix) : void 0;
}
/**
* App-wide client provider mounted once near the root (in `src/routes/__root.tsx`):
*
*   <AuthProvider><Outlet /></AuthProvider>
*
* Better Auth's React client (`@/lib/auth/client`) needs NO context provider —
* its `useSession()` works standalone — so this is a passthrough today. It's
* kept as the single, stable mount point for any future client-side providers
* (e.g. a toast or theme provider) without churning the root shell.
*/
function AuthProvider({ children }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_jsx_runtime.Fragment, { children });
}
var CONNECTOR_TOKEN_READY_EVENT = "grok:connector-token-ready";
function isGrokEmbedderOrigin(origin) {
	try {
		const url = new URL(origin);
		if (url.protocol !== "https:" && url.protocol !== "http:") return false;
		const host = url.hostname.toLowerCase();
		if (host === "grok.com" || host.endsWith(".grok.com")) return true;
		if (host === "localhost" || host === "127.0.0.1" || host === "[::1]") return true;
		return false;
	} catch {
		return false;
	}
}
function isSandboxPreviewGuestHost(hostname) {
	const host = hostname.toLowerCase();
	return host === "grok-sandbox.com" || host.endsWith(".grok-sandbox.com");
}
function isRemintPreviewPair(guestHost, parentHost) {
	const guest = guestHost.toLowerCase();
	const parent = parentHost.toLowerCase();
	const i = guest.indexOf(".preview.");
	if (i <= 0) return false;
	const label = guest.slice(0, i);
	const rest = guest.slice(i + 9);
	if (label.includes(".") || !rest.includes(".")) return false;
	return parent === rest || parent === `grok.${rest}`;
}
function resolveParentEmbedderOrigin(parentIsSelf, referrer, ancestorOrigin, guestHostname = "") {
	if (parentIsSelf) return null;
	for (const candidate of [referrer, ancestorOrigin ?? ""].filter(Boolean)) try {
		const url = new URL(candidate.includes("://") ? candidate : `https://${candidate}`);
		if (url.protocol !== "https:" && url.protocol !== "http:") continue;
		if (isGrokEmbedderOrigin(url.origin)) return url.origin;
		if (isSandboxPreviewGuestHost(guestHostname) || isRemintPreviewPair(guestHostname, url.hostname)) return url.origin;
	} catch {}
	return null;
}
/**
* Guest side of the grok-web ↔ sandbox preview postMessage bridge.
*
* Activates only when this page is framed by an allowlisted Grok embedder.
* Top-level runs (download/export, local `npm run dev`, deployed sites) noop.
*/
var PREVIEW_BRIDGE_CHANNEL = "grok-preview-bridge";
var EnvelopeSchema = object({
	channel: literal(PREVIEW_BRIDGE_CHANNEL),
	version: number().int().positive(),
	type: string().min(1)
});
var HelloSchema = EnvelopeSchema.extend({ type: literal("hello") });
var NavigateSchema = EnvelopeSchema.extend({
	type: literal("navigate"),
	path: string().min(1)
});
var HistorySchema = EnvelopeSchema.extend({
	type: literal("history"),
	delta: union([literal(-1), literal(1)])
});
var ConnectorTokenReadySchema = EnvelopeSchema.extend({ type: literal("connector-token-ready") });
function isSafeBridgePath(path) {
	if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) return false;
	try {
		return new URL(path, "https://preview.invalid").origin === "https://preview.invalid";
	} catch {
		return false;
	}
}
/**
* Origin of the Grok embedder framing this page, or null when the page runs
* top-level (download/export, local `npm run dev`, deployed sites) or under a
* non-Grok parent. Client-only; null during SSR.
*/
function resolveCurrentEmbedderOrigin() {
	if (typeof window === "undefined") return null;
	const ancestorOrigin = typeof location.ancestorOrigins !== "undefined" && location.ancestorOrigins.length > 0 ? location.ancestorOrigins[0] : null;
	return resolveParentEmbedderOrigin(window.parent === window, document.referrer, ancestorOrigin, window.location.hostname);
}
/**
* Install host↔guest messaging. Returns a dispose function.
* Noops (returns a no-op dispose) when not embedded under a Grok parent.
*/
function installPreviewHostBridge(options = {}) {
	const parentOrigin = resolveCurrentEmbedderOrigin();
	if (parentOrigin === null) return () => {};
	const ROOT_STATE_KEY = "__grokPreviewBridgeRoot";
	const originalPushState = window.history.pushState.bind(window.history);
	const originalReplaceState = window.history.replaceState.bind(window.history);
	const isAtHistoryRoot = () => {
		const state = window.history.state;
		return Boolean(state && typeof state === "object" && state[ROOT_STATE_KEY] === true);
	};
	try {
		const current = window.history.state;
		if (!(current !== null && typeof current === "object" && Object.prototype.hasOwnProperty.call(current, ROOT_STATE_KEY))) {
			const isRoot = window.history.length <= 1;
			originalReplaceState(current && typeof current === "object" ? {
				...current,
				[ROOT_STATE_KEY]: isRoot
			} : { [ROOT_STATE_KEY]: isRoot }, "", window.location.href);
		}
	} catch {}
	const post = (message) => {
		window.parent.postMessage(message, parentOrigin);
	};
	const reportLocation = () => {
		post({
			channel: PREVIEW_BRIDGE_CHANNEL,
			version: 1,
			type: "location",
			path: window.location.pathname || "/",
			search: window.location.search,
			hash: window.location.hash
		});
	};
	const reportRoutes = () => {
		const paths = options.getRoutePaths?.() ?? [];
		post({
			channel: PREVIEW_BRIDGE_CHANNEL,
			version: 1,
			type: "routes",
			paths
		});
	};
	const defaultNavigate = (path) => {
		if (!isSafeBridgePath(path)) return;
		try {
			const url = new URL(path, window.location.origin);
			if (url.origin !== window.location.origin) return;
			const next = `${url.pathname}${url.search}${url.hash}`;
			window.history.pushState(window.history.state, "", next);
			window.dispatchEvent(new PopStateEvent("popstate", { state: window.history.state }));
		} catch {}
	};
	const navigate = (path) => {
		if (!isSafeBridgePath(path)) return;
		if (options.navigate) {
			options.navigate(path);
			return;
		}
		defaultNavigate(path);
	};
	const announce = () => {
		reportLocation();
		reportRoutes();
		post({
			channel: PREVIEW_BRIDGE_CHANNEL,
			version: 1,
			type: "ready"
		});
	};
	const onHello = (data) => {
		if (!HelloSchema.safeParse(data).success) return;
		announce();
	};
	const onNavigate = (data) => {
		const parsed = NavigateSchema.safeParse(data);
		if (!parsed.success) return;
		navigate(parsed.data.path);
		queueMicrotask(reportLocation);
	};
	const onHistory = (data) => {
		const parsed = HistorySchema.safeParse(data);
		if (!parsed.success) return;
		if (parsed.data.delta === -1 && isAtHistoryRoot()) return;
		window.history.go(parsed.data.delta);
	};
	const onConnectorTokenReady = (data) => {
		if (!ConnectorTokenReadySchema.safeParse(data).success) return;
		window.dispatchEvent(new Event(CONNECTOR_TOKEN_READY_EVENT));
	};
	const hostMessageHandlers = /* @__PURE__ */ new Map([
		["hello", onHello],
		["navigate", onNavigate],
		["history", onHistory],
		["connector-token-ready", onConnectorTokenReady]
	]);
	const onMessage = (event) => {
		if (event.source !== window.parent) return;
		if (event.origin !== parentOrigin) return;
		const envelope = EnvelopeSchema.safeParse(event.data);
		if (!envelope.success || envelope.data.version !== 1) return;
		hostMessageHandlers.get(envelope.data.type)?.(event.data);
	};
	const onPopState = () => {
		reportLocation();
	};
	const onHashChange = () => {
		reportLocation();
	};
	window.history.pushState = (data, unused, url) => {
		const next = data && typeof data === "object" ? {
			...data,
			[ROOT_STATE_KEY]: false
		} : data;
		originalPushState(next, unused, url);
		reportLocation();
	};
	window.history.replaceState = (data, unused, url) => {
		const next = isAtHistoryRoot() ? {
			...data && typeof data === "object" ? data : {},
			[ROOT_STATE_KEY]: true
		} : data;
		originalReplaceState(next, unused, url);
		reportLocation();
	};
	window.addEventListener("message", onMessage);
	window.addEventListener("popstate", onPopState);
	window.addEventListener("hashchange", onHashChange);
	announce();
	return () => {
		window.removeEventListener("message", onMessage);
		window.removeEventListener("popstate", onPopState);
		window.removeEventListener("hashchange", onHashChange);
		window.history.pushState = originalPushState;
		window.history.replaceState = originalReplaceState;
	};
}
/** Collect static path patterns from a TanStack route tree (best-effort). */
function collectRoutePathsFromTree(routeTree) {
	const paths = /* @__PURE__ */ new Set();
	const walk = (node) => {
		if (!node || typeof node !== "object") return;
		const record = node;
		const full = typeof record.fullPath === "string" ? record.fullPath : typeof record.path === "string" ? record.path : null;
		if (full !== null && full !== "") paths.add(full.startsWith("/") ? full : `/${full}`);
		else if (full === "") paths.add("/");
		const children = record.children;
		if (Array.isArray(children)) for (const child of children) walk(child);
		else if (children && typeof children === "object") for (const child of Object.values(children)) walk(child);
	};
	walk(routeTree);
	return [...paths];
}
/**
* Mount once in `__root.tsx` so the Grok preview chrome can drive navigation
* (and later receive registered routes). Noops when the app is not embedded.
*/
function PreviewHostBridge() {
	const router = useRouter();
	(0, import_react.useEffect)(() => {
		return installPreviewHostBridge({
			navigate: (path) => {
				router.history.push(path);
			},
			getRoutePaths: () => collectRoutePathsFromTree(router.routeTree)
		});
	}, [router]);
	return null;
}
function SiteHeader() {
	const path = useRouterState({ select: (state) => state.location.pathname });
	const navigate = useNavigate();
	const onLogin = path === "/login";
	const atHome = path === "/";
	const admin = useAdminFlag();
	const [menu, setMenu] = (0, import_react.useState)(false);
	const [dock, setDock] = (0, import_react.useState)(false);
	const [query, setQuery] = (0, import_react.useState)("");
	const [spark, setSpark] = (0, import_react.useState)(0);
	const [stock, setStock] = (0, import_react.useState)("");
	const lastY = (0, import_react.useRef)(0);
	const glassWave = (0, import_react.useRef)(0);
	const openedAt = (0, import_react.useRef)(0);
	(0, import_react.useEffect)(() => {
		const onScroll = () => {
			const y = window.scrollY;
			const down = y > lastY.current + 8;
			if (menu && down && Date.now() - openedAt.current > 450) setMenu(false);
			if (atHome) setDock(y > 160);
			else setDock(false);
			lastY.current = y;
		};
		onScroll();
		window.addEventListener("scroll", onScroll, { passive: true });
		return () => window.removeEventListener("scroll", onScroll);
	}, [atHome, menu]);
	(0, import_react.useEffect)(() => {
		const onView = (event) => setStock(String(event.detail ?? "").trim().toUpperCase());
		window.addEventListener("app-stock", onView);
		return () => window.removeEventListener("app-stock", onView);
	}, []);
	(0, import_react.useEffect)(() => {
		setMenu(false);
	}, [path]);
	if (onLogin) return null;
	function home() {
		window.dispatchEvent(new Event("app-home"));
		if (path !== "/") navigate({ to: "/" });
		window.scrollTo({
			top: 0,
			behavior: "smooth"
		});
	}
	function toggleMenu() {
		setMenu((open) => {
			const next = !open;
			if (next) openedAt.current = Date.now();
			return next;
		});
	}
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
		className: "sticky top-0 z-40 border-b border-black/5",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			"aria-hidden": "true",
			className: "pointer-events-none absolute inset-0 bg-[#f4f3ef]/95 backdrop-blur-xl"
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "relative mx-auto max-w-7xl px-5",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "relative flex h-16 items-center justify-between gap-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex min-w-0 items-center gap-6",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									"aria-label": "返回首页",
									className: `flex min-w-0 items-center gap-2 text-ink ${dock && stock ? "max-md:invisible" : ""}`,
									onClick: home,
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
										width: "34",
										height: "36",
										viewBox: "0 0 34 36",
										"aria-hidden": "true",
										className: "shrink-0",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
												fill: "currentColor",
												d: "M1 25.5V6.5h3.2l5.3 12.4L14.8 6.5H18v19h-3.1v-9.4L10.2 25h-2.4L3.1 16.1v9.4H1z"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
												fill: "currentColor",
												d: "M16.5 6.2h16.2v2.6H16.5z"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
												d: "M24.6 8.8v24",
												stroke: "#1d7a45",
												strokeWidth: "1.2"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
												x: "21.8",
												y: "11.2",
												width: "5.6",
												height: "18.4",
												rx: "0.6",
												fill: "#1d7a45"
											})
										]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: `truncate font-display text-[1.65rem] font-medium leading-none tracking-[0.06em] ${dock ? "max-md:hidden" : ""}`,
										children: "MetricTrader"
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: `hidden text-sm font-medium md:inline ${atHome ? "text-ink" : "text-muted"}`,
									onClick: home,
									children: "首页"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
									to: "/opportunity",
									className: `hidden text-sm font-medium md:inline ${path === "/opportunity" ? "text-ink" : "text-muted"}`,
									children: "Opportunity"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
									to: "/notes",
									className: `hidden text-sm font-medium md:inline ${path.startsWith("/notes") ? "text-ink" : "text-muted"}`,
									children: "Lei Notes"
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "hidden items-center gap-5 md:flex",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
									to: "/watch",
									className: `text-sm font-medium ${path === "/watch" ? "text-ink" : "text-muted"}`,
									children: "我的自选"
								}),
								admin ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
										to: "/manage",
										className: `text-sm font-medium ${path === "/manage" ? "text-ink" : "text-muted"}`,
										children: "更新位置"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
										to: "/manage/notes",
										className: `text-sm font-medium ${path === "/manage/notes" ? "text-ink" : "text-muted"}`,
										children: "笔记管理"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
										to: "/users",
										className: `text-sm font-medium ${path === "/users" ? "text-ink" : "text-muted"}`,
										children: "用户管理"
									})
								] }) : null,
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(AuthSlot, {})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "relative z-30 grid size-11 shrink-0 place-items-center rounded-full text-ink touch-manipulation md:hidden",
							"aria-label": menu ? "关闭菜单" : "打开菜单",
							"aria-expanded": menu,
							onClick: toggleMenu,
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", {
								viewBox: "0 0 24 24",
								"aria-hidden": "true",
								className: "size-5",
								children: menu ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
									d: "M6 6l12 12M18 6 6 18",
									fill: "none",
									stroke: "currentColor",
									strokeWidth: "1.7",
									strokeLinecap: "round"
								}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
									d: "M4 7h16M4 12h16M4 17h16",
									fill: "none",
									stroke: "currentColor",
									strokeWidth: "1.7",
									strokeLinecap: "round"
								})
							})
						})
					]
				}),
				dock && !menu ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("form", {
					onSubmit: (event) => {
						event.preventDefault();
						const ticker = query.trim();
						if (!ticker) return;
						const wave = glassWave.current + 1;
						glassWave.current = wave;
						setSpark(wave);
						window.setTimeout(() => {
							if (glassWave.current === wave) setSpark(0);
						}, 1600);
						if (path === "/") window.dispatchEvent(new CustomEvent("app-find", { detail: ticker }));
						else window.location.assign(`/?q=${encodeURIComponent(ticker)}`);
					},
					className: `absolute top-1/2 left-1/2 z-10 -translate-x-1/2 -translate-y-1/2 ${stock ? "max-md:hidden" : ""}`,
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: "relative block",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "sr-only",
								children: "搜索股票代码"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								value: query,
								onChange: (event) => setQuery(event.target.value),
								placeholder: "Ticker",
								autoComplete: "off",
								className: "h-8 w-28 border-0 border-b border-black/25 bg-transparent px-1 pr-6 pb-0 pt-2 text-base leading-none text-ink outline-none placeholder:text-faint"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "submit",
								"aria-label": "Search",
								className: "absolute right-0 bottom-0.5 grid size-5 place-items-center text-ink",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "relative grid size-5 place-items-center",
									children: spark > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(HeaderGlass, { color: true }, spark) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(HeaderGlass, {})
								})
							})
						]
					})
				}) : null,
				dock && stock && !menu ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					className: "absolute top-1/2 left-1/2 z-10 flex max-w-[calc(100%-6.5rem)] -translate-x-1/2 -translate-y-1/2 items-center gap-2 md:hidden",
					onClick: () => window.scrollTo({
						top: 0,
						behavior: "smooth"
					}),
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TickerLogo, { ticker: stock }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "text-lg font-bold tracking-tight text-ink",
						children: stock
					})]
				}) : null,
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("nav", {
					className: `absolute top-full right-0 left-0 z-30 space-y-1 overflow-hidden bg-[#f4f3ef]/98 px-5 shadow-lg transition-all duration-300 ease-out md:hidden ${menu ? "max-h-96 border-t border-black/5 py-3 opacity-100" : "pointer-events-none max-h-0 border-transparent py-0 opacity-0 shadow-none"}`,
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: `block w-full rounded-2xl px-3 py-3 text-left text-base ${atHome ? "bg-white text-ink" : "text-ink"}`,
							onClick: home,
							children: "首页"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
							to: "/opportunity",
							className: `block rounded-2xl px-3 py-3 text-base ${path === "/opportunity" ? "bg-white text-ink" : "text-ink"}`,
							children: "Opportunity"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
							to: "/notes",
							className: `block rounded-2xl px-3 py-3 text-base ${path.startsWith("/notes") ? "bg-white text-ink" : "text-ink"}`,
							children: "Lei Notes"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
							to: "/watch",
							className: `block rounded-2xl px-3 py-3 text-base ${path === "/watch" ? "bg-white text-ink" : "text-ink"}`,
							children: "我的自选"
						}),
						admin ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
								to: "/manage",
								className: `block rounded-2xl px-3 py-3 text-base ${path === "/manage" ? "bg-white text-ink" : "text-ink"}`,
								children: "更新位置"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
								to: "/manage/notes",
								className: `block rounded-2xl px-3 py-3 text-base ${path === "/manage/notes" ? "bg-white text-ink" : "text-ink"}`,
								children: "笔记管理"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
								to: "/users",
								className: `block rounded-2xl px-3 py-3 text-base ${path === "/users" ? "bg-white text-ink" : "text-ink"}`,
								children: "用户管理"
							})
						] }) : null,
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "border-t border-black/5 pt-2",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AuthSlot, { stacked: true })
						})
					]
				})
			]
		})]
	});
}
function HeaderGlass({ color = false }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
		viewBox: "0 0 24 24",
		"aria-hidden": "true",
		className: color ? "search-glass-color absolute inset-0 size-5" : "size-5",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "10.5",
				cy: "10.5",
				r: "6.25",
				fill: "none",
				stroke: color ? "url(#gemini-glass-bar)" : "currentColor",
				strokeWidth: "2.6"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M15.2 15.2 20 20",
				fill: "none",
				stroke: color ? "url(#gemini-glass-bar)" : "currentColor",
				strokeWidth: "2.6",
				strokeLinecap: "round"
			}),
			color ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("defs", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("linearGradient", {
				id: "gemini-glass-bar",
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
function useAdminFlag() {
	const { user } = useCurrentUserState();
	const [admin, setAdmin] = (0, import_react.useState)(false);
	(0, import_react.useEffect)(() => {
		if (!user) {
			setAdmin(false);
			return;
		}
		let alive = true;
		loadBrief(user.id).then((brief) => {
			if (alive) setAdmin(brief.isAdmin);
		}).catch(() => {
			if (alive) setAdmin(false);
		});
		return () => {
			alive = false;
		};
	}, [user]);
	return admin;
}
function savedVia(userId) {
	try {
		const raw = sessionStorage.getItem(`mt-via:${userId}`);
		const parsed = raw ? JSON.parse(raw) : [];
		if (!Array.isArray(parsed)) return [];
		return parsed.filter((item) => item === "google" || item === "x");
	} catch {
		return [];
	}
}
function AuthSlot({ stacked = false }) {
	const { user, isPending } = useCurrentUserState();
	const [signingOut, setSigningOut] = (0, import_react.useState)(false);
	const [signOutFailed, setSignOutFailed] = (0, import_react.useState)(false);
	const [via, setVia] = (0, import_react.useState)([]);
	(0, import_react.useEffect)(() => {
		if (!user) return;
		const known = savedVia(user.id);
		if (known.length > 0) setVia(known);
		let alive = true;
		loadBrief(user.id).then((account) => {
			if (!alive) return;
			const next = account.via.length > 0 ? account.via : known;
			setVia(next);
			if (next.length > 0) sessionStorage.setItem(`mt-via:${user.id}`, JSON.stringify(next));
		}).catch(() => {
			if (alive && known.length === 0) setVia([]);
		});
		return () => {
			alive = false;
		};
	}, [user?.id]);
	if (user) clearSignedOutLocal();
	if (isPending || !user) return null;
	const label = user.displayName && user.displayName !== user.primaryEmail ? user.displayName : user.primaryEmail;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: stacked ? "flex flex-col gap-1 px-1" : "flex items-center gap-3",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
			className: `flex items-center gap-1.5 text-sm text-muted ${stacked ? "px-2 py-2" : "max-w-[16rem]"}`,
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: stacked ? "break-all" : "truncate",
				children: label
			}), via.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ProviderMark, { via: item }, item))]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
			type: "button",
			disabled: signingOut,
			onClick: () => {
				setSignOutFailed(false);
				setSigningOut(true);
				signOut("/login").catch(() => {
					setSigningOut(false);
					setSignOutFailed(true);
				});
			},
			className: stacked ? "rounded-2xl px-3 py-3 text-left text-base text-ink disabled:opacity-60" : "text-sm text-muted disabled:opacity-60",
			children: signingOut ? "正在退出" : signOutFailed ? "再试一次" : "退出"
		})]
	});
}
function SiteFooter() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("footer", {
		className: "mx-auto max-w-4xl px-5 py-10 text-center",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "text-sm font-bold tracking-wide text-[#6B665C]",
			children: "不是实时行情，也不构成投资建议。"
		})
	});
}
var styles_default = "/assets/styles-BzDxZsDA.css";
function ScrollRestore() {
	(0, import_react.useEffect)(() => {
		const key = "mt-scroll-" + location.pathname + location.search;
		const saved = sessionStorage.getItem(key);
		if (saved) {
			const y = Number(saved);
			if (Number.isFinite(y) && y > 0) requestAnimationFrame(() => window.scrollTo({
				top: y,
				behavior: "smooth"
			}));
			sessionStorage.removeItem(key);
		}
		const save = () => {
			const k = "mt-scroll-" + location.pathname + location.search;
			sessionStorage.setItem(k, String(window.scrollY));
		};
		window.addEventListener("beforeunload", save);
		document.addEventListener("click", (e) => {
			const a = e.target.closest("a");
			if (a && a.href && !a.href.startsWith("#")) save();
		}, true);
		return () => window.removeEventListener("beforeunload", save);
	}, []);
	return null;
}
function DropCachedPage() {
	(0, import_react.useEffect)(() => {
		const onShow = (event) => {
			if (event.persisted) window.location.reload();
		};
		window.addEventListener("pageshow", onShow);
		return () => window.removeEventListener("pageshow", onShow);
	}, []);
	return null;
}
function RecoverStalePage({ error }) {
	(0, import_react.useEffect)(() => {
		const message = error instanceof Error ? error.message : "";
		if (!/dynamically imported module|Failed to fetch/i.test(message)) return;
		const key = "mt-chunk-reload";
		if (sessionStorage.getItem(key) === "1") return;
		sessionStorage.setItem(key, "1");
		window.location.reload();
	}, [error]);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
		className: "mx-auto max-w-3xl px-5 py-16",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
				className: "text-3xl font-semibold tracking-tight",
				children: "页面需要刷新"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-3 text-sm text-muted",
				children: "刚才的脚本已经更新，请再打开一次。"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				className: "mt-6 h-11 rounded-full bg-ink px-5 text-sm font-medium text-white",
				onClick: () => window.location.reload(),
				children: "刷新"
			})
		]
	});
}
var Route$17 = createRootRoute({
	headers: () => ({ "Cache-Control": "no-store" }),
	head: () => ({
		meta: [
			{ charSet: "utf-8" },
			{
				name: "viewport",
				content: "width=device-width, initial-scale=1"
			},
			{ title: "MetricTrader — 支撑、压力、右侧" },
			{
				name: "description",
				content: "看收盘价落在压力还是支撑。突破压力后该档变为支撑，跌进支撑后该档变为压力。"
			},
			{
				name: "theme-color",
				content: "#f5f5f7"
			}
		],
		links: [
			{
				rel: "icon",
				type: "image/svg+xml",
				href: "/favicon.svg"
			},
			{
				rel: "stylesheet",
				href: styles_default
			},
			{
				rel: "manifest",
				href: "/__grok/manifest.webmanifest"
			},
			{
				rel: "apple-touch-icon",
				href: "/__grok/icon-180.png"
			}
		]
	}),
	errorComponent: RecoverStalePage,
	component: () => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("html", {
		lang: "zh-CN",
		suppressHydrationWarning: true,
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("head", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(HeadContent, {}) }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("body", { children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(PreviewHostBridge, {}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(DropCachedPage, {}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ScrollRestore, {}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)(AuthProvider, { children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SiteHeader, {}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CommandSearch, {}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Outlet, {}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SiteFooter, {})
			] }),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Scripts, {})
		] })]
	})
});
var $$splitComponentImporter$12 = () => import("./routes-BeH04A4f.mjs");
var Route$16 = createFileRoute("/")({ component: lazyRouteComponent($$splitComponentImporter$12, "component") });
var $$splitComponentImporter$11 = () => import("./login-CXbBfwqm.mjs");
var Route$15 = createFileRoute("/login")({ component: lazyRouteComponent($$splitComponentImporter$11, "component") });
var $$splitComponentImporter$10 = () => import("./manage-C8dmvxu5.mjs");
var Route$14 = createFileRoute("/manage")({ component: lazyRouteComponent($$splitComponentImporter$10, "component") });
var $$splitComponentImporter$9 = () => import("./notes-CVNPK-46.mjs");
var Route$13 = createFileRoute("/notes")({ component: lazyRouteComponent($$splitComponentImporter$9, "component") });
var $$splitComponentImporter$8 = () => import("./opportunity-C6h2Qkt_.mjs");
var Route$12 = createFileRoute("/opportunity")({ component: lazyRouteComponent($$splitComponentImporter$8, "component") });
var $$splitComponentImporter$7 = () => import("./users-B8uF_NQW.mjs");
var Route$11 = createFileRoute("/users")({ component: lazyRouteComponent($$splitComponentImporter$7, "component") });
var $$splitComponentImporter$6 = () => import("./watch-Bqh5z_ch.mjs");
var Route$10 = createFileRoute("/watch")({ component: lazyRouteComponent($$splitComponentImporter$6, "component") });
var $$splitComponentImporter$5 = () => import("./manage_.exits-5CMHEU5S.mjs");
var Route$9 = createFileRoute("/manage_/exits")({ component: lazyRouteComponent($$splitComponentImporter$5, "component") });
var $$splitComponentImporter$4 = () => import("./manage_.notes-BMjVZ4vz.mjs");
var Route$8 = createFileRoute("/manage_/notes")({ component: lazyRouteComponent($$splitComponentImporter$4, "component") });
var $$splitComponentImporter$3 = () => import("./manage_.returns--34ZV4oz.mjs");
var Route$7 = createFileRoute("/manage_/returns")({ component: lazyRouteComponent($$splitComponentImporter$3, "component") });
var $$splitComponentImporter$2 = () => import("./notes_._id-CUjge07X.mjs");
var Route$6 = createFileRoute("/notes_/$id")({ component: lazyRouteComponent($$splitComponentImporter$2, "component") });
var $$splitComponentImporter$1 = () => import("./notes_.all-DCr6qBna.mjs");
var Route$5 = createFileRoute("/notes_/all")({ component: lazyRouteComponent($$splitComponentImporter$1, "component") });
var Route$4 = createFileRoute("/api/auth/$")({ server: { handlers: {
	GET: ({ request }) => auth.handler(request),
	POST: ({ request }) => auth.handler(request)
} } });
var Route$3 = createFileRoute("/api/cron/quotes")({ server: { handlers: { GET: async ({ request }) => {
	const auth = request.headers.get("authorization");
	const secret = process.env.CRON_SECRET;
	if (secret && auth !== `Bearer ${secret}`) return new Response("unauthorized", { status: 401 });
	await runCronQuotes();
	return Response.json({
		ok: true,
		at: (/* @__PURE__ */ new Date()).toISOString()
	});
} } } });
var Route$2 = createFileRoute("/api/notes/image")({ server: { handlers: { POST: async ({ request }) => {
	const file = (await request.formData()).get("file");
	if (!file) return Response.json({ error: "no file" }, { status: 400 });
	const bytes = new Uint8Array(await file.arrayBuffer());
	const { getSql } = await import("./db-BU0MJ7Z3.mjs").then((n) => n.t).then((n) => n.t);
	const sql = await getSql();
	await sql`
          create table if not exists note_images (
            id serial primary key,
            data bytea not null,
            mime text not null,
            created_at timestamptz not null default now()
          )
        `;
	const rows = await sql`
          insert into note_images (data, mime) values (${bytes}, ${file.type}) returning id
        `;
	return Response.json({
		id: rows[0]?.id,
		url: `/api/notes/image/${rows[0]?.id}`
	});
} } } });
var $$splitComponentImporter = () => import("./notes_.posts._id-DkikfR6Y.mjs");
var Route$1 = createFileRoute("/notes_/posts/$id")({ component: lazyRouteComponent($$splitComponentImporter, "component") });
var Route = createFileRoute("/api/notes/image_/$id")({ server: { handlers: { GET: async ({ params }) => {
	const id = Number(params.id);
	if (!Number.isFinite(id)) return new Response("invalid", { status: 400 });
	const { getSql } = await import("./db-BU0MJ7Z3.mjs").then((n) => n.t).then((n) => n.t);
	const rows = await (await getSql())`
          select data, mime from note_images where id = ${id}
        `;
	if (!rows[0]) return new Response("not found", { status: 404 });
	return new Response(rows[0].data, { headers: {
		"content-type": rows[0].mime,
		"cache-control": "public, max-age=31536000"
	} });
} } } });
var rootRouteChildren = {
	IndexRoute: Route$16.update({
		id: "/",
		path: "/",
		getParentRoute: () => Route$17
	}),
	LoginRoute: Route$15.update({
		id: "/login",
		path: "/login",
		getParentRoute: () => Route$17
	}),
	ManageRoute: Route$14.update({
		id: "/manage",
		path: "/manage",
		getParentRoute: () => Route$17
	}),
	NotesRoute: Route$13.update({
		id: "/notes",
		path: "/notes",
		getParentRoute: () => Route$17
	}),
	OpportunityRoute: Route$12.update({
		id: "/opportunity",
		path: "/opportunity",
		getParentRoute: () => Route$17
	}),
	UsersRoute: Route$11.update({
		id: "/users",
		path: "/users",
		getParentRoute: () => Route$17
	}),
	WatchRoute: Route$10.update({
		id: "/watch",
		path: "/watch",
		getParentRoute: () => Route$17
	}),
	ManageExitsRoute: Route$9.update({
		id: "/manage_/exits",
		path: "/manage/exits",
		getParentRoute: () => Route$17
	}),
	ManageNotesRoute: Route$8.update({
		id: "/manage_/notes",
		path: "/manage/notes",
		getParentRoute: () => Route$17
	}),
	ManageReturnsRoute: Route$7.update({
		id: "/manage_/returns",
		path: "/manage/returns",
		getParentRoute: () => Route$17
	}),
	NotesIdRoute: Route$6.update({
		id: "/notes_/$id",
		path: "/notes/$id",
		getParentRoute: () => Route$17
	}),
	NotesAllRoute: Route$5.update({
		id: "/notes_/all",
		path: "/notes/all",
		getParentRoute: () => Route$17
	}),
	ApiAuthSplatRoute: Route$4.update({
		id: "/api/auth/$",
		path: "/api/auth/$",
		getParentRoute: () => Route$17
	}),
	ApiCronQuotesRoute: Route$3.update({
		id: "/api/cron/quotes",
		path: "/api/cron/quotes",
		getParentRoute: () => Route$17
	}),
	ApiNotesImageRoute: Route$2.update({
		id: "/api/notes/image",
		path: "/api/notes/image",
		getParentRoute: () => Route$17
	}),
	NotesPostsIdRoute: Route$1.update({
		id: "/notes_/posts/$id",
		path: "/notes/posts/$id",
		getParentRoute: () => Route$17
	}),
	ApiNotesImageIdRoute: Route.update({
		id: "/api/notes/image_/$id",
		path: "/api/notes/image/$id",
		getParentRoute: () => Route$17
	})
};
var routeTree = Route$17._addFileChildren(rootRouteChildren)._addFileTypes();
function getRouter() {
	return createRouter({
		routeTree,
		rewrite: previewPathRewrite(),
		defaultErrorComponent: AppErrorComponent
	});
}
//#endregion
export { getRouter, useCurrentUserState as i, useShortcutLabel as n, ProviderMark as r, router_C5VIFrTY_exports as t };
