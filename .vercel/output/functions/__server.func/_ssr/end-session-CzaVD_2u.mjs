import { n as createServerFn } from "./ssr.mjs";
import { t as createServerRpc } from "./createServerRpc-CN-evIEF.mjs";
import { t as SIGNED_OUT_COOKIE } from "./signed-out-BdFgRLvI.mjs";
import { t as GATE_SESSION_MARKER_COOKIE } from "./gate-session-marker-DTvv0j6N.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/end-session-CzaVD_2u.js
var COOKIES = [
	"__Host-grok-auth.session_token",
	"__Host-grok-auth.session_data",
	"__Host-grok-auth.account_data",
	"__Host-grok-auth.dont_remember",
	GATE_SESSION_MARKER_COOKIE
];
var endSession_createServerFn_handler = createServerRpc({
	id: "5b9ad51e2b561ff30289d9207cd1920cae71ff4625138577aa092d8dd060cee3",
	name: "endSession",
	filename: "src/lib/auth/end-session.ts"
}, (opts) => endSession.__executeServer(opts));
var endSession = createServerFn({ method: "POST" }).handler(endSession_createServerFn_handler, async () => {
	const { getRequestHeaders, setCookie } = await import("./server-MgG1NBhs.mjs").then((n) => n.i).then((n) => n.t);
	const { auth } = await import("./server-BAtmvMT1.mjs").then((n) => n.r);
	const headers = getRequestHeaders();
	try {
		const session = await auth.api.getSession({ headers }).catch(() => null);
		if (session?.user?.id) {
			const { getSql } = await import("./db-BU0MJ7Z3.mjs").then((n) => n.t).then((n) => n.t);
			await (await getSql())`delete from "session" where "userId" = ${session.user.id}`;
		}
		await auth.api.signOut({ headers }).catch(() => void 0);
		const { forgetVerified } = await import("./verify.server-BEhCuPF3.mjs");
		forgetVerified();
	} finally {
		for (const name of COOKIES) setCookie(name, "", {
			path: "/",
			secure: true,
			sameSite: "lax",
			maxAge: 0,
			httpOnly: name !== GATE_SESSION_MARKER_COOKIE
		});
		setCookie(SIGNED_OUT_COOKIE, "1", {
			path: "/",
			secure: true,
			sameSite: "lax",
			maxAge: 86400,
			httpOnly: false
		});
	}
	return { ok: true };
});
//#endregion
export { endSession_createServerFn_handler };
