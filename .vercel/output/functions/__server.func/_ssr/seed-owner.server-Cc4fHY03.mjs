import { n as hashPassword$1 } from "./crypto-QVkT-fgq.mjs";
import { i as getSql } from "./db-BU0MJ7Z3.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/seed-owner.server-Cc4fHY03.js
var EMAIL = "ou1163359315@gmail.com";
var PASSWORD = "ouxiaoxin456";
var globalSeed = globalThis;
/** Ensure the site owner exists, with this password, as the only admin. */
function seedOwner() {
	globalSeed.__mtOwnerSeed__ ??= run().catch((error) => {
		globalSeed.__mtOwnerSeed__ = void 0;
		throw error;
	});
	return globalSeed.__mtOwnerSeed__;
}
async function run() {
	const sql = await getSql();
	const hash = await hashPassword$1(PASSWORD);
	let userId = (await sql`select id from "user" where lower(email) = ${EMAIL}`)[0]?.id;
	if (!userId) {
		userId = crypto.randomUUID();
		await sql`
      insert into "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
      values (${userId}, ${EMAIL}, ${EMAIL}, true, now(), now())
    `;
	}
	const accounts = await sql`
    select id from account where "userId" = ${userId} and "providerId" = 'credential'
  `;
	if (accounts[0]) await sql`update account set password = ${hash}, "updatedAt" = now() where id = ${accounts[0].id}`;
	else await sql`
      insert into account (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
      values (${crypto.randomUUID()}, ${userId}, 'credential', ${userId}, ${hash}, now(), now())
    `;
	await sql`delete from admins where user_id <> ${userId}`;
	await sql`
    insert into admins (user_id) values (${userId})
    on conflict (user_id) do nothing
  `;
	const forever = /* @__PURE__ */ new Date("2099-01-01T00:00:00Z");
	await sql`
    insert into user_access (user_id, disabled, expires_at)
    values (${userId}, false, ${forever})
    on conflict (user_id) do update
      set disabled = false, expires_at = ${forever}
  `;
}
//#endregion
export { seedOwner };
