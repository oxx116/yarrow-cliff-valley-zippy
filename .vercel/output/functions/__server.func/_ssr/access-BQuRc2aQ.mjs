import { t as __exportAll } from "./rolldown-runtime-D7D4PA-g.mjs";
import { n as createServerFn } from "./ssr.mjs";
import { t as createSsrRpc } from "./createSsrRpc-D75-wYbG.mjs";
import { t as authMiddleware } from "./middleware-BY4uWNcV.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/access-BQuRc2aQ.js
var access_exports = /* @__PURE__ */ __exportAll({
	accessStatus: () => accessStatus,
	addWatch: () => addWatch,
	batchMembers: () => batchMembers,
	createMember: () => createMember,
	firstArrival: () => firstArrival,
	forgetGate: () => forgetGate,
	grantAccess: () => grantAccess,
	grantForever: () => grantForever,
	listMembers: () => listMembers,
	listStockClicks: () => listStockClicks,
	listWatch: () => listWatch,
	loadBrief: () => loadBrief,
	noteStockClick: () => noteStockClick,
	readBrief: () => readBrief,
	removeWatch: () => removeWatch,
	requireActive: () => requireActive,
	resetMemberPassword: () => resetMemberPassword,
	sessionBrief: () => sessionBrief,
	setMemberAccess: () => setMemberAccess
});
async function sqlClient() {
	const { getSql } = await import("./db-BU0MJ7Z3.mjs").then((n) => n.t).then((n) => n.t);
	return getSql();
}
async function grantAccess(userId, days) {
	const sql = await sqlClient();
	const span = Math.min(3650, Math.max(1, Math.round(days)));
	forgetGate(userId);
	const expires = new Date(Date.now() + span * 24 * 60 * 60 * 1e3);
	await sql`
    insert into user_access (user_id, disabled, expires_at)
    values (${userId}, false, ${expires})
    on conflict (user_id) do update
      set disabled = false,
          expires_at = ${expires}
  `;
}
async function grantForever(userId) {
	forgetGate(userId);
	const sql = await sqlClient();
	const expires = /* @__PURE__ */ new Date("2099-01-01T00:00:00Z");
	await sql`
    insert into user_access (user_id, disabled, expires_at)
    values (${userId}, false, ${expires})
    on conflict (user_id) do update
      set disabled = false,
          expires_at = ${expires}
  `;
}
var OWNER_EMAIL = "ou1163359315@gmail.com";
var gateCache = /* @__PURE__ */ new Map();
function forgetGate(userId) {
	if (userId) gateCache.delete(userId);
	else gateCache.clear();
}
async function readBrief(userId) {
	const hit = gateCache.get(userId);
	if (hit && Date.now() - hit.at < 2e4) return hit.value;
	const sql = await sqlClient();
	const row = (await sql`
    select u.email, u.name,
           exists(select 1 from admins where user_id = u.id) as is_admin,
           a.disabled, a.expires_at,
           (select string_agg(distinct "providerId", ',') from "account" where "userId" = u.id) as providers
    from "user" u
    left join user_access a on a.user_id = u.id
    where u.id = ${userId}
    limit 1
  `)[0];
	const email = row?.email ?? "";
	const isOwner = email.toLowerCase() === OWNER_EMAIL;
	let isAdmin = Boolean(row?.is_admin) || isOwner;
	if (isOwner && !row?.is_admin) {
		await sql`delete from admins where user_id <> ${userId}`;
		await sql`insert into admins (user_id) values (${userId}) on conflict (user_id) do nothing`;
		if (!row?.expires_at || new Date(row.expires_at).getTime() < Date.UTC(2090, 0, 1)) await grantForever(userId);
		isAdmin = true;
	}
	let status = "ok";
	if (!isAdmin) {
		if (row?.disabled) status = "disabled";
		else if (!row?.expires_at) {
			await grantAccess(userId, 30);
			status = "ok";
		} else if (new Date(row.expires_at).getTime() <= Date.now()) status = "expired";
	}
	const value = {
		status,
		isAdmin,
		label: row?.name && row.name !== email ? row.name : email,
		via: providerMarks(row?.providers ?? "")
	};
	gateCache.set(userId, {
		at: Date.now(),
		value
	});
	return value;
}
async function accessStatus(userId) {
	return { status: (await readBrief(userId)).status };
}
async function requireActive(userId) {
	const access = await accessStatus(userId);
	if (access.status === "ok") return;
	throw new Error(access.status === "disabled" ? "账户已停用，请联系管理员" : "访问已到期，请联系管理员续期");
}
var noteStockClick = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const ticker = String(input?.ticker ?? "").trim();
	if (!ticker || ticker.length > 80) throw new Error("没有这只股票");
	return { ticker };
}).handler(createSsrRpc("04b5cf06efcae00a0edd624db2451d220a43da85e726eb2ab0cd28251db3c45d"));
var listStockClicks = createServerFn({ method: "GET" }).middleware([authMiddleware]).validator((input) => {
	const userId = String(input?.userId ?? "").trim();
	if (!userId) throw new Error("没有这个用户");
	return { userId };
}).handler(createSsrRpc("a5fc55e198f4eb543b573d511de17e1edfdc622dd4226713094fdfdd345752dd"));
createServerFn({ method: "GET" }).middleware([authMiddleware]).handler(createSsrRpc("d3f01cefcdf233bb91e7cfefb5360180feb8d97ecae64edc9adf2317c9b1add5"));
var sessionBrief = createServerFn({ method: "GET" }).middleware([authMiddleware]).handler(createSsrRpc("d5e2ef6be4bdce8e738a82c4925a840090b1d2d317998a9ed7a178a03dacc61e"));
var briefCache = null;
var briefFlight = null;
function loadBrief(userId) {
	if (briefCache && briefCache.userId === userId && Date.now() - briefCache.at < 2e4) return Promise.resolve(briefCache.value);
	if (briefFlight?.userId === userId) return briefFlight.promise;
	const promise = sessionBrief().then((value) => {
		briefCache = {
			userId,
			at: Date.now(),
			value
		};
		briefFlight = null;
		return value;
	}).catch((error) => {
		briefFlight = null;
		throw error;
	});
	briefFlight = {
		userId,
		promise
	};
	return promise;
}
var listMembers = createServerFn({ method: "GET" }).middleware([authMiddleware]).handler(createSsrRpc("fe1e79e48995fb18a7406006c621082a0cb42d829d82225b4135e044c2c97fd6"));
function providerMarks(raw) {
	const marks = /* @__PURE__ */ new Set();
	for (const name of raw.split(",")) {
		const id = name.trim().toLowerCase();
		if (id.includes("google")) marks.add("google");
		if (id.includes("twitter") || id.includes("grok-x") || id === "x" || id.endsWith("-x")) marks.add("x");
	}
	return [...marks];
}
createServerFn({ method: "GET" }).middleware([authMiddleware]).handler(createSsrRpc("80fb5986a1687821e7c7a01933bdaa9525581f30de55d4fe7ca2cf45754b44fd"));
function cleanDays(value) {
	const days = Number(value);
	if (!Number.isInteger(days) || days < 1 || days > 3650) throw new Error("天数要在 1 到 3650 之间");
	return days;
}
var setMemberAccess = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const raw = input;
	const userId = String(raw.userId ?? "");
	if (!userId) throw new Error("无效用户");
	return {
		userId,
		disabled: raw.disabled == null ? null : Boolean(raw.disabled),
		days: raw.days == null || raw.days === "" ? null : cleanDays(raw.days)
	};
}).handler(createSsrRpc("dedc3b001280529b8733546cf73cb377d490898a48f7a0462a2761f885201062"));
createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const userId = String(input?.userId ?? "");
	if (!userId) throw new Error("无效用户");
	return { userId };
}).handler(createSsrRpc("27e6e1e01d08a5383784972354597521f48f4fe81354e05df50e264356d7ed5c"));
var batchMembers = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const raw = input;
	const userIds = Array.isArray(raw.userIds) ? [...new Set(raw.userIds.map((id) => String(id)).filter(Boolean))] : [];
	if (userIds.length === 0 || userIds.length > 100) throw new Error("请先选择用户");
	const action = raw.action;
	if (action !== "disable" && action !== "enable" && action !== "delete" && action !== "renew") throw new Error("无效操作");
	return {
		userIds,
		action,
		days: action === "renew" ? cleanDays(raw.days) : null
	};
}).handler(createSsrRpc("20472c4229f33f3c077f21c1bb5bbcd0b1c180d5a54cfeceed203b6b0c89e5bd"));
var createMember = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const raw = input;
	const email = String(raw.email ?? "").trim().toLowerCase();
	const password = String(raw.password ?? "");
	if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("邮箱不对");
	if (password.length < 8) throw new Error("密码至少 8 位");
	return {
		email,
		password,
		days: raw.days == null || raw.days === "" ? 30 : cleanDays(raw.days)
	};
}).handler(createSsrRpc("d4b29c48e91ed95a13c23a0e5e9df1724cdab66ef681d453e9009c232979a0c6"));
var resetMemberPassword = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const raw = input;
	const userId = String(raw.userId ?? "");
	const password = String(raw.password ?? "");
	if (!userId) throw new Error("无效用户");
	if (password.length < 8) throw new Error("密码至少 8 位");
	return {
		userId,
		password
	};
}).handler(createSsrRpc("22edf8415625cd449e936b7a5fe825ca36cf7ef364ddd21856dd518fb74bbd76"));
var firstArrival = createServerFn({ method: "GET" }).middleware([authMiddleware]).handler(createSsrRpc("8fb83e82aec27803e0481eb2ed66c2cfdc9839c3f3b434ea3ee5424141ad9c04"));
var listWatch = createServerFn({ method: "GET" }).middleware([authMiddleware]).handler(createSsrRpc("1de1faf2e328e0e312243878a265e4a935b3bc366b0e128edf8ac3fc25872d7a"));
var addWatch = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const ticker = String(input?.ticker ?? "").trim();
	if (!ticker || ticker.length > 80) throw new Error("没有这只股票");
	return { ticker };
}).handler(createSsrRpc("1d0c43e0fe84845dcd010357a4ed101b5e16abc680af116df356a089b717f0ca"));
var removeWatch = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const ticker = String(input?.ticker ?? "").trim().toUpperCase();
	if (!ticker) throw new Error("没有这只股票");
	return { ticker };
}).handler(createSsrRpc("55b1ae3db69afa7d2398c508d931da62f38d0b3bdd411fb378dea8031d184e17"));
//#endregion
export { firstArrival as a, listWatch as c, removeWatch as d, requireActive as f, createMember as i, loadBrief as l, setMemberAccess as m, addWatch as n, listMembers as o, resetMemberPassword as p, batchMembers as r, listStockClicks as s, access_exports as t, noteStockClick as u };
