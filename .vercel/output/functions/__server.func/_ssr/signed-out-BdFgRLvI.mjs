//#region node_modules/.nitro/vite/services/ssr/assets/signed-out-BdFgRLvI.js
var SIGNED_OUT_COOKIE = "mt-signed-out";
var SIGNED_OUT_STORAGE = "mt-signed-out";
function markSignedOutLocal() {
	try {
		window.sessionStorage.setItem(SIGNED_OUT_STORAGE, "1");
	} catch {}
}
function clearSignedOutLocal() {
	try {
		window.sessionStorage.removeItem(SIGNED_OUT_STORAGE);
	} catch {}
	document.cookie = `${SIGNED_OUT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
	document.cookie = `${SIGNED_OUT_COOKIE}=; Path=/; Max-Age=0; Secure; SameSite=Lax`;
}
//#endregion
export { clearSignedOutLocal as n, markSignedOutLocal as r, SIGNED_OUT_COOKIE as t };
