import { o as __toESM } from "../_runtime.mjs";
import { Z as require_react, w as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { c as listWatch, d as removeWatch, n as addWatch } from "./access-BQuRc2aQ.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/watch-mark-DYWmI1E6.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
var cache = null;
function loadSet(force = false) {
	if (force || !cache) cache = listWatch().then((rows) => new Set(rows.map((row) => row.ticker.toUpperCase()))).catch(() => /* @__PURE__ */ new Set());
	return cache;
}
function refreshWatch() {
	cache = null;
	window.dispatchEvent(new Event("watch-changed"));
}
function WatchMark({ ticker, quiet = false }) {
	const key = ticker.trim().toUpperCase();
	const [on, setOn] = (0, import_react.useState)(false);
	const [fx, setFx] = (0, import_react.useState)("");
	const wish = (0, import_react.useRef)(null);
	const fxWave = (0, import_react.useRef)(0);
	function play(kind) {
		const wave = fxWave.current + 1;
		fxWave.current = wave;
		if (kind === "beat") {
			setFx("beat");
			window.setTimeout(() => {
				if (fxWave.current === wave) setFx("");
			}, 780);
			return;
		}
		setFx("break");
		window.setTimeout(() => {
			if (fxWave.current === wave) setFx("back");
		}, 1850);
		window.setTimeout(() => {
			if (fxWave.current === wave) setFx("");
		}, 2270);
	}
	(0, import_react.useEffect)(() => {
		let alive = true;
		const read = () => {
			loadSet().then((set) => {
				if (!alive) return;
				setOn(wish.current === null ? set.has(key) : wish.current);
				if (wish.current !== null && set.has(key) === wish.current) wish.current = null;
			});
		};
		read();
		window.addEventListener("watch-changed", read);
		return () => {
			alive = false;
			window.removeEventListener("watch-changed", read);
		};
	}, [key]);
	if (!key) return null;
	const lightRed = "#e7a0a0";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
		type: "button",
		"aria-pressed": on,
		"aria-label": on ? "移出自选" : "加入自选",
		onClick: (event) => {
			event.preventDefault();
			event.stopPropagation();
			const next = !on;
			wish.current = next;
			setOn(next);
			play(next ? "beat" : "break");
			(next ? addWatch({ data: { ticker: key } }) : removeWatch({ data: { ticker: key } })).then((result) => {
				if (next && result && "ok" in result && result.ok === false) {
					wish.current = null;
					setOn(false);
					return;
				}
				refreshWatch();
			}).catch(() => {
				wish.current = on;
				setOn(on);
			});
		},
		className: `relative z-20 grid shrink-0 place-items-center ${quiet ? "size-9" : "size-11"}`,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", {
			viewBox: "0 0 24 24",
			"aria-hidden": "true",
			className: `${quiet ? "size-6" : "size-7"} ${fx === "beat" ? "heart-beat" : ""}`,
			children: fx === "break" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("g", {
				className: "heart-half heart-half-left",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
					d: "M12 20.4 4.4 13.1a4.8 4.8 0 0 1 6.8-6.8L12 7.1l.8-.8a4.8 4.8 0 0 1 6.8 6.8L12 20.4z",
					fill: "#c5c5c1"
				})
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("g", {
				className: "heart-half heart-half-right",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
					d: "M12 20.4 4.4 13.1a4.8 4.8 0 0 1 6.8-6.8L12 7.1l.8-.8a4.8 4.8 0 0 1 6.8 6.8L12 20.4z",
					fill: "#b7b7b3"
				})
			})] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M12 20.4 4.4 13.1a4.8 4.8 0 0 1 6.8-6.8L12 7.1l.8-.8a4.8 4.8 0 0 1 6.8 6.8L12 20.4z",
				fill: on ? lightRed : "none",
				stroke: on ? lightRed : "#8a8a86",
				strokeWidth: on ? 0 : 1.8,
				strokeLinejoin: "round",
				className: fx === "back" ? "heart-pop" : void 0,
				style: {
					fill: on ? lightRed : "none",
					stroke: on ? lightRed : "#8a8a86"
				}
			})
		})
	});
}
//#endregion
export { refreshWatch as n, WatchMark as t };
