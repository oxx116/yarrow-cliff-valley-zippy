import { o as __toESM } from "../_runtime.mjs";
import { Z as require_react, w as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/welcome-splash-qmz3iMYO.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function WelcomeSplash({ onDone, line = "歡迎" }) {
	const done = (0, import_react.useRef)(onDone);
	done.current = onDone;
	(0, import_react.useEffect)(() => {
		const timer = window.setTimeout(() => done.current(), 4200);
		return () => window.clearTimeout(timer);
	}, []);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "welcome-splash",
		role: "status",
		"aria-live": "polite",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "welcome-word",
			children: line
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "welcome-name",
			children: "MetricTrader"
		})]
	});
}
//#endregion
export { WelcomeSplash as t };
