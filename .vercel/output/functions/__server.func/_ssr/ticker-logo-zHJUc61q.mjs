import { w as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/ticker-logo-zHJUc61q.js
var import_jsx_runtime = require_jsx_runtime();
function TickerLogo({ ticker }) {
	const symbol = ticker.trim().toUpperCase();
	if (!symbol) return null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
		src: `https://assets.parqet.com/logos/symbol/${symbol}`,
		alt: "",
		width: 32,
		height: 32,
		className: "ticker-mark h-8 w-8 shrink-0 rounded-lg object-contain",
		onError: (event) => event.currentTarget.remove()
	});
}
//#endregion
export { TickerLogo as t };
