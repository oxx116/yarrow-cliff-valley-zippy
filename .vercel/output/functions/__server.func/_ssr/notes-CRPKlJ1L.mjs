import { n as createServerFn } from "./ssr.mjs";
import { t as authMiddleware } from "./middleware-BY4uWNcV.mjs";
import { f as requireActive } from "./access-BQuRc2aQ.mjs";
import { t as createServerRpc } from "./createServerRpc-CN-evIEF.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/notes-CRPKlJ1L.js
async function ensureNotesTable(sql) {
	await sql`
    create table if not exists notes (
      id serial primary key,
      title text not null,
      body text not null default '',
      published_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      views integer not null default 0
    )
  `;
	await sql`alter table notes add column if not exists views integer not null default 0`;
}
function toNote(row) {
	return {
		id: row.id,
		title: row.title,
		body: row.body,
		publishedAt: row.published_at,
		updatedAt: row.updated_at,
		views: row.views
	};
}
var listNotes_createServerFn_handler = createServerRpc({
	id: "9893a21cecf9328291c97894ea74488705ec15ba3d1f7ca6fc87d219049cfd2c",
	name: "listNotes",
	filename: "src/lib/notes.ts"
}, (opts) => listNotes.__executeServer(opts));
var listNotes = createServerFn({ method: "GET" }).middleware([authMiddleware]).handler(listNotes_createServerFn_handler, async ({ context }) => {
	await requireActive(context.userId);
	const { getSql } = await import("./db-BU0MJ7Z3.mjs").then((n) => n.t).then((n) => n.t);
	const sql = await getSql();
	await ensureNotesTable(sql);
	return (await sql`
      select id, title, body, views,
             to_char(published_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as published_at,
             to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as updated_at
      from notes
      order by published_at desc, id desc
    `).map(toNote);
});
var getNote_createServerFn_handler = createServerRpc({
	id: "255b13ac911579347c5713dd351fab276b77a09b7b8458f17d7b82836d951ae2",
	name: "getNote",
	filename: "src/lib/notes.ts"
}, (opts) => getNote.__executeServer(opts));
var getNote = createServerFn({ method: "GET" }).middleware([authMiddleware]).validator((input) => {
	const id = Number(input?.id);
	if (!Number.isFinite(id)) throw new Error("无效 ID");
	return { id };
}).handler(getNote_createServerFn_handler, async ({ data, context }) => {
	await requireActive(context.userId);
	const { getSql } = await import("./db-BU0MJ7Z3.mjs").then((n) => n.t).then((n) => n.t);
	const sql = await getSql();
	await ensureNotesTable(sql);
	const rows = await sql`
      select id, title, body, views,
             to_char(published_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as published_at,
             to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as updated_at
      from notes
      where id = ${data.id}
    `;
	if (rows[0]) await sql`update notes set views = views + 1 where id = ${data.id}`;
	return rows[0] ? toNote(rows[0]) : null;
});
async function requireAdmin(userId) {
	const { getSql } = await import("./db-BU0MJ7Z3.mjs").then((n) => n.t).then((n) => n.t);
	const sql = await getSql();
	if (!(await sql`
    select exists(select 1 from admins where user_id = ${userId}) as is_admin
  `)[0]?.is_admin) throw new Error("不是管理员");
	return sql;
}
var saveNote_createServerFn_handler = createServerRpc({
	id: "d3826788380753f55a2590d4f171c267b0cdeb4d3645de9dbeedaaa908c0ea3e",
	name: "saveNote",
	filename: "src/lib/notes.ts"
}, (opts) => saveNote.__executeServer(opts));
var saveNote = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const body = input;
	const title = String(body.title ?? "").trim();
	if (!title) throw new Error("请填写标题");
	const content = String(body.content ?? "").trim();
	const publishedAt = body.publishedAt ? String(body.publishedAt) : null;
	return {
		id: body.id != null ? Number(body.id) : null,
		title,
		content,
		publishedAt
	};
}).handler(saveNote_createServerFn_handler, async ({ data, context }) => {
	const sql = await requireAdmin(context.userId);
	await ensureNotesTable(sql);
	if (data.id != null && Number.isFinite(data.id)) {
		await sql`
        update notes
        set title = ${data.title},
            body = ${data.content},
            published_at = coalesce(${data.publishedAt}::timestamptz, published_at),
            updated_at = now()
        where id = ${data.id}
      `;
		return { id: data.id };
	}
	return { id: (await sql`
      insert into notes (title, body, published_at)
      values (${data.title}, ${data.content}, coalesce(${data.publishedAt}::timestamptz, now()))
      returning id
    `)[0]?.id };
});
var deleteNote_createServerFn_handler = createServerRpc({
	id: "8c350fde04f578d8874eb0eea84945499e78d41e154a13e3a1ea907ccb2cf963",
	name: "deleteNote",
	filename: "src/lib/notes.ts"
}, (opts) => deleteNote.__executeServer(opts));
var deleteNote = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const id = Number(input?.id);
	if (!Number.isFinite(id)) throw new Error("无效 ID");
	return { id };
}).handler(deleteNote_createServerFn_handler, async ({ data, context }) => {
	const sql = await requireAdmin(context.userId);
	await ensureNotesTable(sql);
	await sql`delete from notes where id = ${data.id}`;
	return { id: data.id };
});
async function ensurePostsTable(sql) {
	await sql`
    create table if not exists posts (
      id serial primary key,
      body text not null default '',
      published_at timestamptz not null default now(),
      views integer not null default 0,
      quote_id integer,
      quote_kind text
    )
  `;
	await sql`alter table posts add column if not exists quote_id integer`;
	await sql`alter table posts add column if not exists quote_kind text`;
}
function toPost(row) {
	const kind = row.quote_kind === "note" ? "note" : row.quote_kind === "post" ? "post" : null;
	return {
		id: row.id,
		body: row.body,
		publishedAt: row.published_at,
		views: row.views,
		quoteId: row.quote_id,
		quoteKind: kind,
		quote: row.quote_id && row.quote_body && kind ? {
			id: row.quote_id,
			body: row.quote_body,
			publishedAt: row.quote_at ?? "",
			kind
		} : null
	};
}
var listPosts_createServerFn_handler = createServerRpc({
	id: "138cd9834155f0134e2c10f9bdef98ce176880923ac9dac12facf5679673285c",
	name: "listPosts",
	filename: "src/lib/notes.ts"
}, (opts) => listPosts.__executeServer(opts));
var listPosts = createServerFn({ method: "GET" }).middleware([authMiddleware]).validator((input) => {
	const limit = Number(input?.limit ?? 10);
	return { limit: Number.isFinite(limit) ? Math.min(Math.max(limit, 1), 100) : 10 };
}).handler(listPosts_createServerFn_handler, async ({ data, context }) => {
	await requireActive(context.userId);
	const { getSql } = await import("./db-BU0MJ7Z3.mjs").then((n) => n.t).then((n) => n.t);
	const sql = await getSql();
	await ensurePostsTable(sql);
	return (await sql`
      select p.id, p.body, p.views, p.quote_id, p.quote_kind,
             to_char(p.published_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as published_at,
             case when p.quote_kind = 'note' then n.title || E'\n' || n.body else q.body end as quote_body,
             to_char(coalesce(q.published_at, n.published_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as quote_at
      from posts p
      left join posts q on p.quote_kind = 'post' and q.id = p.quote_id
      left join notes n on p.quote_kind = 'note' and n.id = p.quote_id
      order by p.published_at desc, p.id desc
      limit ${data.limit}
    `).map(toPost);
});
var getPost_createServerFn_handler = createServerRpc({
	id: "b76ee9a4a7534124df077920b365cde484f6867eac4a76967404291af285b443",
	name: "getPost",
	filename: "src/lib/notes.ts"
}, (opts) => getPost.__executeServer(opts));
var getPost = createServerFn({ method: "GET" }).middleware([authMiddleware]).validator((input) => {
	const id = Number(input?.id);
	if (!Number.isFinite(id)) throw new Error("无效 ID");
	return { id };
}).handler(getPost_createServerFn_handler, async ({ data, context }) => {
	await requireActive(context.userId);
	const { getSql } = await import("./db-BU0MJ7Z3.mjs").then((n) => n.t).then((n) => n.t);
	const sql = await getSql();
	await ensurePostsTable(sql);
	const rows = await sql`
      select p.id, p.body, p.views, p.quote_id, p.quote_kind,
             to_char(p.published_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as published_at,
             case when p.quote_kind = 'note' then n.title || E'\n' || n.body else q.body end as quote_body,
             to_char(coalesce(q.published_at, n.published_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as quote_at
      from posts p
      left join posts q on p.quote_kind = 'post' and q.id = p.quote_id
      left join notes n on p.quote_kind = 'note' and n.id = p.quote_id
      where p.id = ${data.id}
    `;
	if (rows[0]) await sql`update posts set views = views + 1 where id = ${data.id}`;
	return rows[0] ? toPost(rows[0]) : null;
});
var savePost_createServerFn_handler = createServerRpc({
	id: "9b066d5ca6cf4e604d7a675c47bc4218dc4de504d4640d96efda028650b1244e",
	name: "savePost",
	filename: "src/lib/notes.ts"
}, (opts) => savePost.__executeServer(opts));
var savePost = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const body = input;
	const content = String(body.content ?? "").trim();
	if (!content) throw new Error("请填写内容");
	const publishedAt = body.publishedAt ? String(body.publishedAt) : null;
	return {
		id: body.id != null ? Number(body.id) : null,
		content,
		publishedAt,
		quoteId: body.quoteId != null && Number.isFinite(Number(body.quoteId)) ? Number(body.quoteId) : null,
		quoteKind: body.quoteKind === "note" || body.quoteKind === "post" ? body.quoteKind : null
	};
}).handler(savePost_createServerFn_handler, async ({ data, context }) => {
	const sql = await requireAdmin(context.userId);
	await ensurePostsTable(sql);
	if (data.id != null && Number.isFinite(data.id)) {
		await sql`
        update posts
        set body = ${data.content},
            published_at = coalesce(${data.publishedAt}::timestamptz, published_at),
            quote_id = ${data.quoteId},
            quote_kind = ${data.quoteKind}
        where id = ${data.id}
      `;
		return { id: data.id };
	}
	return { id: (await sql`
      insert into posts (body, published_at, quote_id, quote_kind)
      values (${data.content}, coalesce(${data.publishedAt}::timestamptz, now()), ${data.quoteId}, ${data.quoteKind})
      returning id
    `)[0]?.id };
});
var deletePost_createServerFn_handler = createServerRpc({
	id: "686543df040bfc0465c69f2f0200a4cdb5bad0b8d3f1d4282ef09cb3197e4a51",
	name: "deletePost",
	filename: "src/lib/notes.ts"
}, (opts) => deletePost.__executeServer(opts));
var deletePost = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const id = Number(input?.id);
	if (!Number.isFinite(id)) throw new Error("无效 ID");
	return { id };
}).handler(deletePost_createServerFn_handler, async ({ data, context }) => {
	const sql = await requireAdmin(context.userId);
	await ensurePostsTable(sql);
	await sql`delete from posts where id = ${data.id}`;
	return { id: data.id };
});
//#endregion
export { deleteNote_createServerFn_handler, deletePost_createServerFn_handler, getNote_createServerFn_handler, getPost_createServerFn_handler, listNotes_createServerFn_handler, listPosts_createServerFn_handler, saveNote_createServerFn_handler, savePost_createServerFn_handler };
