import { n as createServerFn } from "./ssr.mjs";
import { t as authMiddleware } from "./middleware-BY4uWNcV.mjs";
import { t as createServerRpc } from "./createServerRpc-CN-evIEF.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/access-BjGJWtBE.js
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
async function requireAdminSql(userId) {
	const sql = await sqlClient();
	if ((await sql`select 1 as ok from admins where user_id = ${userId} limit 1`).length === 0) throw new Error("只有管理员可以管理用户");
	return sql;
}
async function ensureStockClicks(sql) {
	await sql`
    create table if not exists stock_clicks (
      user_id text not null,
      ticker text not null,
      hits integer not null default 0,
      primary key (user_id, ticker)
    )
  `;
}
var noteStockClick_createServerFn_handler = createServerRpc({
	id: "04b5cf06efcae00a0edd624db2451d220a43da85e726eb2ab0cd28251db3c45d",
	name: "noteStockClick",
	filename: "src/lib/access.ts"
}, (opts) => noteStockClick.__executeServer(opts));
var noteStockClick = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const ticker = String(input?.ticker ?? "").trim();
	if (!ticker || ticker.length > 80) throw new Error("没有这只股票");
	return { ticker };
}).handler(noteStockClick_createServerFn_handler, async ({ data, context }) => {
	await requireActive(context.userId);
	const sql = await sqlClient();
	await ensureStockClicks(sql);
	const ticker = (await sql`
      select ticker from levels
      where upper(ticker) = ${data.ticker.toUpperCase()} or lower(name) = ${data.ticker.toLowerCase()}
      limit 1
    `)[0]?.ticker?.trim().toUpperCase();
	if (!ticker) return { ok: false };
	await sql`
      insert into stock_clicks (user_id, ticker, hits)
      values (${context.userId}, ${ticker}, 1)
      on conflict (user_id, ticker) do update set hits = stock_clicks.hits + 1
    `;
	return { ok: true };
});
var listStockClicks_createServerFn_handler = createServerRpc({
	id: "a5fc55e198f4eb543b573d511de17e1edfdc622dd4226713094fdfdd345752dd",
	name: "listStockClicks",
	filename: "src/lib/access.ts"
}, (opts) => listStockClicks.__executeServer(opts));
var listStockClicks = createServerFn({ method: "GET" }).middleware([authMiddleware]).validator((input) => {
	const userId = String(input?.userId ?? "").trim();
	if (!userId) throw new Error("没有这个用户");
	return { userId };
}).handler(listStockClicks_createServerFn_handler, async ({ data, context }) => {
	const sql = await requireAdminSql(context.userId);
	await ensureStockClicks(sql);
	return (await sql`
      select ticker, hits from stock_clicks
      where user_id = ${data.userId}
      order by hits desc, ticker
    `).map((row) => ({
		ticker: row.ticker,
		hits: Number(row.hits)
	}));
});
var siteAccess_createServerFn_handler = createServerRpc({
	id: "d3f01cefcdf233bb91e7cfefb5360180feb8d97ecae64edc9adf2317c9b1add5",
	name: "siteAccess",
	filename: "src/lib/access.ts"
}, (opts) => siteAccess.__executeServer(opts));
var siteAccess = createServerFn({ method: "GET" }).middleware([authMiddleware]).handler(siteAccess_createServerFn_handler, async ({ context }) => accessStatus(context.userId));
var sessionBrief_createServerFn_handler = createServerRpc({
	id: "d5e2ef6be4bdce8e738a82c4925a840090b1d2d317998a9ed7a178a03dacc61e",
	name: "sessionBrief",
	filename: "src/lib/access.ts"
}, (opts) => sessionBrief.__executeServer(opts));
var sessionBrief = createServerFn({ method: "GET" }).middleware([authMiddleware]).handler(sessionBrief_createServerFn_handler, async ({ context }) => readBrief(context.userId));
var listMembers_createServerFn_handler = createServerRpc({
	id: "fe1e79e48995fb18a7406006c621082a0cb42d829d82225b4135e044c2c97fd6",
	name: "listMembers",
	filename: "src/lib/access.ts"
}, (opts) => listMembers.__executeServer(opts));
var listMembers = createServerFn({ method: "GET" }).middleware([authMiddleware]).handler(listMembers_createServerFn_handler, async ({ context }) => {
	return (await (await requireAdminSql(context.userId))`
      select u.id, u.email, u.name,
             to_char(u."createdAt" at time zone 'Asia/Shanghai', 'YYYY-MM-DD') as created_on,
             a.disabled,
             a.expires_at > now() as active,
             to_char(a.expires_at at time zone 'Asia/Shanghai', 'YYYY-MM-DD') as expires_on,
             exists(select 1 from admins where user_id = u.id) as is_admin,
             exists(select 1 from "account" where "userId" = u.id and "providerId" = 'credential' and password is not null) as has_password,
             (select string_agg(distinct "providerId", ',') from "account" where "userId" = u.id) as providers
      from "user" u
      left join user_access a on a.user_id = u.id
      order by u."createdAt" desc
    `).map((row) => ({
		id: row.id,
		email: row.email,
		name: row.name,
		createdOn: row.created_on,
		disabled: Boolean(row.disabled),
		active: row.active !== false,
		expiresOn: row.expires_on ?? "",
		isAdmin: row.is_admin,
		hasPassword: row.has_password,
		via: providerMarks(row.providers ?? "")
	}));
});
function providerMarks(raw) {
	const marks = /* @__PURE__ */ new Set();
	for (const name of raw.split(",")) {
		const id = name.trim().toLowerCase();
		if (id.includes("google")) marks.add("google");
		if (id.includes("twitter") || id.includes("grok-x") || id === "x" || id.endsWith("-x")) marks.add("x");
	}
	return [...marks];
}
var myAccount_createServerFn_handler = createServerRpc({
	id: "80fb5986a1687821e7c7a01933bdaa9525581f30de55d4fe7ca2cf45754b44fd",
	name: "myAccount",
	filename: "src/lib/access.ts"
}, (opts) => myAccount.__executeServer(opts));
var myAccount = createServerFn({ method: "GET" }).middleware([authMiddleware]).handler(myAccount_createServerFn_handler, async ({ context }) => {
	const row = (await (await sqlClient())`
      select u.name, u.email,
             (select string_agg(distinct "providerId", ',') from "account" where "userId" = u.id) as providers
      from "user" u
      where u.id = ${context.userId}
      limit 1
    `)[0];
	const email = row?.email ?? "";
	const name = row?.name ?? "";
	return {
		label: name && name !== email ? name : email,
		via: providerMarks(row?.providers ?? "")
	};
});
function cleanDays(value) {
	const days = Number(value);
	if (!Number.isInteger(days) || days < 1 || days > 3650) throw new Error("天数要在 1 到 3650 之间");
	return days;
}
var setMemberAccess_createServerFn_handler = createServerRpc({
	id: "dedc3b001280529b8733546cf73cb377d490898a48f7a0462a2761f885201062",
	name: "setMemberAccess",
	filename: "src/lib/access.ts"
}, (opts) => setMemberAccess.__executeServer(opts));
var setMemberAccess = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const raw = input;
	const userId = String(raw.userId ?? "");
	if (!userId) throw new Error("无效用户");
	return {
		userId,
		disabled: raw.disabled == null ? null : Boolean(raw.disabled),
		days: raw.days == null || raw.days === "" ? null : cleanDays(raw.days)
	};
}).handler(setMemberAccess_createServerFn_handler, async ({ data, context }) => {
	const sql = await requireAdminSql(context.userId);
	if (data.days != null) await grantAccess(data.userId, data.days);
	if (data.disabled != null) {
		if ((await sql`select 1 as ok from user_access where user_id = ${data.userId}`).length === 0) await grantAccess(data.userId, 30);
		await sql`update user_access set disabled = ${data.disabled} where user_id = ${data.userId}`;
		forgetGate(data.userId);
	}
	return { ok: true };
});
var deleteMember_createServerFn_handler = createServerRpc({
	id: "27e6e1e01d08a5383784972354597521f48f4fe81354e05df50e264356d7ed5c",
	name: "deleteMember",
	filename: "src/lib/access.ts"
}, (opts) => deleteMember.__executeServer(opts));
var deleteMember = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const userId = String(input?.userId ?? "");
	if (!userId) throw new Error("无效用户");
	return { userId };
}).handler(deleteMember_createServerFn_handler, async ({ data, context }) => {
	const sql = await requireAdminSql(context.userId);
	if (data.userId === context.userId) throw new Error("不能删除自己的管理员账户");
	if ((await sql`select 1 as ok from admins where user_id = ${data.userId}`).length > 0) throw new Error("不能删除管理员");
	await sql`delete from "user" where id = ${data.userId}`;
	forgetGate(data.userId);
	return { ok: true };
});
var batchMembers_createServerFn_handler = createServerRpc({
	id: "20472c4229f33f3c077f21c1bb5bbcd0b1c180d5a54cfeceed203b6b0c89e5bd",
	name: "batchMembers",
	filename: "src/lib/access.ts"
}, (opts) => batchMembers.__executeServer(opts));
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
}).handler(batchMembers_createServerFn_handler, async ({ data, context }) => {
	const sql = await requireAdminSql(context.userId);
	const admins = await sql`select user_id from admins`;
	const blocked = new Set(admins.map((row) => row.user_id));
	blocked.add(context.userId);
	const ids = data.userIds.filter((id) => !blocked.has(id));
	if (ids.length === 0) throw new Error("管理员不能这样处理");
	for (const id of ids) if (data.action === "delete") {
		await sql`delete from "user" where id = ${id}`;
		forgetGate(id);
	} else if (data.action === "renew" && data.days != null) await grantAccess(id, data.days);
	else if (data.action === "disable" || data.action === "enable") {
		if ((await sql`select 1 as ok from user_access where user_id = ${id}`).length === 0) await grantAccess(id, 30);
		await sql`update user_access set disabled = ${data.action === "disable"} where user_id = ${id}`;
	}
	return { count: ids.length };
});
var createMember_createServerFn_handler = createServerRpc({
	id: "d4b29c48e91ed95a13c23a0e5e9df1724cdab66ef681d453e9009c232979a0c6",
	name: "createMember",
	filename: "src/lib/access.ts"
}, (opts) => createMember.__executeServer(opts));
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
}).handler(createMember_createServerFn_handler, async ({ data, context }) => {
	const sql = await requireAdminSql(context.userId);
	const { hashPassword } = await import("./crypto-QVkT-fgq.mjs").then((n) => n.t).then((n) => n.t);
	const id = crypto.randomUUID();
	const hash = await hashPassword(data.password);
	const now = /* @__PURE__ */ new Date();
	await sql`
      insert into "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
      values (${id}, ${data.email}, ${data.email}, false, ${now}, ${now})
    `;
	await sql`
      insert into "account" (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
      values (${crypto.randomUUID()}, ${id}, 'credential', ${id}, ${hash}, ${now}, ${now})
    `;
	await grantAccess(id, data.days);
	return { id };
});
var resetMemberPassword_createServerFn_handler = createServerRpc({
	id: "22edf8415625cd449e936b7a5fe825ca36cf7ef364ddd21856dd518fb74bbd76",
	name: "resetMemberPassword",
	filename: "src/lib/access.ts"
}, (opts) => resetMemberPassword.__executeServer(opts));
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
}).handler(resetMemberPassword_createServerFn_handler, async ({ data, context }) => {
	const sql = await requireAdminSql(context.userId);
	const { hashPassword } = await import("./crypto-QVkT-fgq.mjs").then((n) => n.t).then((n) => n.t);
	if ((await sql`
      update "account"
      set password = ${await hashPassword(data.password)}, "updatedAt" = now()
      where "userId" = ${data.userId} and "providerId" = 'credential'
      returning id
    `).length === 0) throw new Error("这个账户是用 Google 或 X 登录的，没有密码");
	return { ok: true };
});
var firstArrival_createServerFn_handler = createServerRpc({
	id: "8fb83e82aec27803e0481eb2ed66c2cfdc9839c3f3b434ea3ee5424141ad9c04",
	name: "firstArrival",
	filename: "src/lib/access.ts"
}, (opts) => firstArrival.__executeServer(opts));
var firstArrival = createServerFn({ method: "GET" }).middleware([authMiddleware]).handler(firstArrival_createServerFn_handler, async ({ context }) => {
	const row = (await (await sqlClient())`
      select id, "createdAt" > now() - interval '20 minutes' as fresh
      from "user"
      where id = ${context.userId}
    `)[0];
	return {
		id: row?.id ?? "",
		fresh: Boolean(row?.fresh)
	};
});
async function ensureWatchlist(sql) {
	await sql`
    create table if not exists watchlist (
      user_id text not null,
      ticker text not null,
      added_at timestamptz not null default now(),
      primary key (user_id, ticker)
    )
  `;
}
async function resolveTicker(sql, raw) {
	return (await sql`
    select ticker from levels
    where upper(ticker) = ${raw.trim().toUpperCase()} or lower(name) = ${raw.trim().toLowerCase()}
    limit 1
  `)[0]?.ticker?.trim().toUpperCase() ?? "";
}
var listWatch_createServerFn_handler = createServerRpc({
	id: "1de1faf2e328e0e312243878a265e4a935b3bc366b0e128edf8ac3fc25872d7a",
	name: "listWatch",
	filename: "src/lib/access.ts"
}, (opts) => listWatch.__executeServer(opts));
var listWatch = createServerFn({ method: "GET" }).middleware([authMiddleware]).handler(listWatch_createServerFn_handler, async ({ context }) => {
	await requireActive(context.userId);
	const sql = await sqlClient();
	await ensureWatchlist(sql);
	return (await sql`
      select w.ticker,
             coalesce(l.name, '') as name,
             w.added_at,
             coalesce(l.last_close, '') as last_close,
             coalesce(l.last_open, '') as last_open
      from watchlist w
      left join levels l on upper(l.ticker) = w.ticker
      where w.user_id = ${context.userId}
      order by w.added_at desc, w.ticker
    `).map((row) => ({
		ticker: row.ticker,
		name: row.name ?? "",
		addedAt: row.added_at,
		close: row.last_close ?? "",
		open: row.last_open ?? ""
	}));
});
var addWatch_createServerFn_handler = createServerRpc({
	id: "1d0c43e0fe84845dcd010357a4ed101b5e16abc680af116df356a089b717f0ca",
	name: "addWatch",
	filename: "src/lib/access.ts"
}, (opts) => addWatch.__executeServer(opts));
var addWatch = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const ticker = String(input?.ticker ?? "").trim();
	if (!ticker || ticker.length > 80) throw new Error("没有这只股票");
	return { ticker };
}).handler(addWatch_createServerFn_handler, async ({ data, context }) => {
	await requireActive(context.userId);
	const sql = await sqlClient();
	await ensureWatchlist(sql);
	const ticker = await resolveTicker(sql, data.ticker);
	if (!ticker) return { ok: false };
	await sql`
      insert into watchlist (user_id, ticker, added_at)
      values (${context.userId}, ${ticker}, now())
      on conflict (user_id, ticker) do update set added_at = now()
    `;
	return {
		ok: true,
		ticker
	};
});
var removeWatch_createServerFn_handler = createServerRpc({
	id: "55b1ae3db69afa7d2398c508d931da62f38d0b3bdd411fb378dea8031d184e17",
	name: "removeWatch",
	filename: "src/lib/access.ts"
}, (opts) => removeWatch.__executeServer(opts));
var removeWatch = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const ticker = String(input?.ticker ?? "").trim().toUpperCase();
	if (!ticker) throw new Error("没有这只股票");
	return { ticker };
}).handler(removeWatch_createServerFn_handler, async ({ data, context }) => {
	await requireActive(context.userId);
	const sql = await sqlClient();
	await ensureWatchlist(sql);
	await sql`delete from watchlist where user_id = ${context.userId} and ticker = ${data.ticker}`;
	return { ok: true };
});
//#endregion
export { addWatch_createServerFn_handler, batchMembers_createServerFn_handler, createMember_createServerFn_handler, deleteMember_createServerFn_handler, firstArrival_createServerFn_handler, listMembers_createServerFn_handler, listStockClicks_createServerFn_handler, listWatch_createServerFn_handler, myAccount_createServerFn_handler, noteStockClick_createServerFn_handler, removeWatch_createServerFn_handler, resetMemberPassword_createServerFn_handler, sessionBrief_createServerFn_handler, setMemberAccess_createServerFn_handler, siteAccess_createServerFn_handler };
