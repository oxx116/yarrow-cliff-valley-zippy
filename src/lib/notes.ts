import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { requireActive } from "@/lib/access";

export type Note = {
  id: number;
  title: string;
  body: string;
  publishedAt: string;
  updatedAt: string;
  views: number;
};

type NoteRow = {
  id: number;
  title: string;
  body: string;
  published_at: string;
  updated_at: string;
  views: number;
};

async function ensureNotesTable(sql: Awaited<ReturnType<(typeof import("@/lib/db"))["getSql"]>>) {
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

function toNote(row: NoteRow): Note {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
    views: row.views,
  };
}

export const listNotes = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<Note[]> => {
    await requireActive(context.userId);
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    await ensureNotesTable(sql);
    const rows = await sql<NoteRow>`
      select id, title, body, views,
             to_char(published_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as published_at,
             to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as updated_at
      from notes
      order by published_at desc, id desc
    `;
    return rows.map(toNote);
  });

export const getNote = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const id = Number((input as { id?: unknown })?.id);
    if (!Number.isFinite(id)) throw new Error("无效 ID");
    return { id };
  })
  .handler(async ({ data, context }): Promise<Note | null> => {
    await requireActive(context.userId);
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    await ensureNotesTable(sql);
    const rows = await sql<NoteRow>`
      select id, title, body, views,
             to_char(published_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as published_at,
             to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as updated_at
      from notes
      where id = ${data.id}
    `;
    if (rows[0]) {
      await sql`update notes set views = views + 1 where id = ${data.id}`;
    }
    return rows[0] ? toNote(rows[0]) : null;
  });

async function requireAdmin(userId: string) {
  const { getSql } = await import("@/lib/db");
  const sql = await getSql();
  const rows = await sql<{ is_admin: boolean }>`
    select exists(select 1 from admins where user_id = ${userId}) as is_admin
  `;
  if (!rows[0]?.is_admin) throw new Error("不是管理员");
  return sql;
}

export const saveNote = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const body = input as { id?: unknown; title?: unknown; content?: unknown; publishedAt?: unknown };
    const title = String(body.title ?? "").trim();
    if (!title) throw new Error("请填写标题");
    const content = String(body.content ?? "").trim();
    const publishedAt = body.publishedAt ? String(body.publishedAt) : null;
    const id = body.id != null ? Number(body.id) : null;
    return { id, title, content, publishedAt };
  })
  .handler(async ({ data, context }) => {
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
    const rows = await sql<{ id: number }>`
      insert into notes (title, body, published_at)
      values (${data.title}, ${data.content}, coalesce(${data.publishedAt}::timestamptz, now()))
      returning id
    `;
    return { id: rows[0]?.id };
  });

export const deleteNote = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const id = Number((input as { id?: unknown })?.id);
    if (!Number.isFinite(id)) throw new Error("无效 ID");
    return { id };
  })
  .handler(async ({ data, context }) => {
    const sql = await requireAdmin(context.userId);
    await ensureNotesTable(sql);
    await sql`delete from notes where id = ${data.id}`;
    return { id: data.id };
  });

export type Post = {
  id: number;
  body: string;
  publishedAt: string;
  views: number;
  quoteId: number | null;
  quoteKind: "post" | "note" | null;
  quote: { id: number; body: string; publishedAt: string; kind: "post" | "note" } | null;
};

async function ensurePostsTable(sql: Awaited<ReturnType<(typeof import("@/lib/db"))["getSql"]>>) {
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

function toPost(row: {
  id: number;
  body: string;
  published_at: string;
  views: number;
  quote_id: number | null;
  quote_kind: string | null;
  quote_body?: string | null;
  quote_at?: string | null;
}): Post {
  const kind = row.quote_kind === "note" ? "note" : row.quote_kind === "post" ? "post" : null;
  return {
    id: row.id,
    body: row.body,
    publishedAt: row.published_at,
    views: row.views,
    quoteId: row.quote_id,
    quoteKind: kind,
    quote: row.quote_id && row.quote_body && kind ? { id: row.quote_id, body: row.quote_body, publishedAt: row.quote_at ?? "", kind } : null,
  };
}

export const listPosts = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const limit = Number((input as { limit?: unknown })?.limit ?? 10);
    return { limit: Number.isFinite(limit) ? Math.min(Math.max(limit, 1), 100) : 10 };
  })
  .handler(async ({ data, context }): Promise<Post[]> => {
    await requireActive(context.userId);
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    await ensurePostsTable(sql);
    const rows = await sql<{
      id: number;
      body: string;
      published_at: string;
      views: number;
      quote_id: number | null;
      quote_kind: string | null;
      quote_body: string | null;
      quote_at: string | null;
    }>`
      select p.id, p.body, p.views, p.quote_id, p.quote_kind,
             to_char(p.published_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as published_at,
             case when p.quote_kind = 'note' then n.title || E'\n' || n.body else q.body end as quote_body,
             to_char(coalesce(q.published_at, n.published_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as quote_at
      from posts p
      left join posts q on p.quote_kind = 'post' and q.id = p.quote_id
      left join notes n on p.quote_kind = 'note' and n.id = p.quote_id
      order by p.published_at desc, p.id desc
      limit ${data.limit}
    `;
    return rows.map(toPost);
  });

export const getPost = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const id = Number((input as { id?: unknown })?.id);
    if (!Number.isFinite(id)) throw new Error("无效 ID");
    return { id };
  })
  .handler(async ({ data, context }): Promise<Post | null> => {
    await requireActive(context.userId);
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    await ensurePostsTable(sql);
    const rows = await sql<{
      id: number;
      body: string;
      published_at: string;
      views: number;
      quote_id: number | null;
      quote_kind: string | null;
      quote_body: string | null;
      quote_at: string | null;
    }>`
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

export const savePost = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const body = input as { id?: unknown; content?: unknown; publishedAt?: unknown; quoteId?: unknown; quoteKind?: unknown };
    const content = String(body.content ?? "").trim();
    if (!content) throw new Error("请填写内容");
    const publishedAt = body.publishedAt ? String(body.publishedAt) : null;
    const id = body.id != null ? Number(body.id) : null;
    const quoteId = body.quoteId != null && Number.isFinite(Number(body.quoteId)) ? Number(body.quoteId) : null;
    const quoteKind = body.quoteKind === "note" || body.quoteKind === "post" ? body.quoteKind : null;
    return { id, content, publishedAt, quoteId, quoteKind };
  })
  .handler(async ({ data, context }) => {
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
    const rows = await sql<{ id: number }>`
      insert into posts (body, published_at, quote_id, quote_kind)
      values (${data.content}, coalesce(${data.publishedAt}::timestamptz, now()), ${data.quoteId}, ${data.quoteKind})
      returning id
    `;
    return { id: rows[0]?.id };
  });

export const deletePost = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => {
    const id = Number((input as { id?: unknown })?.id);
    if (!Number.isFinite(id)) throw new Error("无效 ID");
    return { id };
  })
  .handler(async ({ data, context }) => {
    const sql = await requireAdmin(context.userId);
    await ensurePostsTable(sql);
    await sql`delete from posts where id = ${data.id}`;
    return { id: data.id };
  });

export const exportTestClone = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await requireAdmin(context.userId);
    await ensureNotesTable(sql);
    await ensurePostsTable(sql);
    const levels = await sql`
      select id, ticker, name, brief, comment,
             to_char(comment_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "commentAt",
             to_char(support_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "supportAt",
             to_char(resistance_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "resistanceAt",
             value_2026 as "value2026", value_2027 as "value2027",
             last_open as "lastOpen", last_close as "lastClose",
             to_char(open_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "openAt",
             to_char(close_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "closeAt"
      from levels
      order by ticker
    `;
    const notes = await sql`
      select id, title, body,
             to_char(published_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "publishedAt",
             to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "updatedAt"
      from notes
      order by published_at desc, id desc
    `;
    const posts = await sql`
      select id, body,
             to_char(published_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "publishedAt",
             quote_id as "quoteId", quote_kind as "quoteKind"
      from posts
      order by published_at desc, id desc
    `;
    return {
      _readme: {
        purpose: "MetricTrader 测试克隆。只含点位、快评、笔记、动态。不含用户、密码、会话。",
        levels:
          "写入表 levels，一行一只股票。brief 是「更新位置」里的支撑/压力长文本，用 src/lib/brief.ts 的 parseBrief 切开。comment 是快评，commentAt 是快评最后修改时间（只改点位时不要改它）。supportAt、resistanceAt 分别是支撑、压力的最后修改时间。value2026、value2027 是价值交易区间原文。lastOpen、lastClose 是开盘价和收盘价。",
        notes: "写入表 notes。Lei Notes 的笔记。title 是标题，body 是 Markdown 正文。",
        posts: "写入表 posts。Lei Notes 的动态。body 是正文。quoteKind 为 post 或 note，quoteId 指向 posts.id 或 notes.id。",
      },
      levels,
      notes,
      posts,
    };
  });
