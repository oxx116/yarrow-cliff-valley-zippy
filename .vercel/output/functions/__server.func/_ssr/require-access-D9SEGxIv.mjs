import { o as __toESM } from "../_runtime.mjs";
import { Z as require_react, w as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { l as loadBrief } from "./access-BQuRc2aQ.mjs";
import { i as useCurrentUserState } from "./router-C5VIFrTY.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/require-access-D9SEGxIv.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function justEntered() {
	try {
		const at = Number(sessionStorage.getItem("mt-entering") || 0);
		return at > 0 && Date.now() - at < 2e4;
	} catch {
		return false;
	}
}
function leave(notice) {
	if (justEntered()) return;
	window.location.replace(notice ? `/login?notice=${notice}` : "/login");
}
function RequireAccess({ children }) {
	const { user, isPending } = useCurrentUserState();
	const [status, setStatus] = (0, import_react.useState)("loading");
	(0, import_react.useEffect)(() => {
		if (isPending || !user) return;
		let alive = true;
		loadBrief(user.id).then((access) => {
			if (!alive) return;
			sessionStorage.removeItem("mt-entering");
			sessionStorage.removeItem("mt-login-draft");
			if (access.status === "ok" || access.isAdmin) setStatus("ok");
			else setStatus(access.status);
		}).catch(() => {
			if (alive) setStatus("ok");
		});
		return () => {
			alive = false;
		};
	}, [user, isPending]);
	(0, import_react.useEffect)(() => {
		if (isPending || user) return;
		const wait = justEntered() ? 4e3 : 800;
		const timer = window.setTimeout(() => {
			sessionStorage.removeItem("mt-entering");
			leave();
		}, wait);
		return () => window.clearTimeout(timer);
	}, [isPending, user]);
	(0, import_react.useEffect)(() => {
		if (status === "expired" || status === "disabled") leave(status);
	}, [status]);
	if (isPending || !user && justEntered()) return null;
	if (!user || status === "expired" || status === "disabled") return null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_jsx_runtime.Fragment, { children });
}
//#endregion
export { RequireAccess as t };
