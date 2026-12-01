import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/notes/image")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const { assertSameSiteRequest } = await import("@/lib/auth/isolation.server");
          const { requireUserId } = await import("@/lib/auth/verify.server");
          assertSameSiteRequest();
          const userId = await requireUserId();
          const { getSql } = await import("@/lib/db");
          const sql = await getSql();
          const admins = await sql<{ is_admin: boolean }>`
            select exists(select 1 from admins where user_id = ${userId}) as is_admin
          `;
          if (!admins[0]?.is_admin) return Response.json({ error: "不是管理员" }, { status: 403 });
          const form = await request.formData();
          const file = form.get("file") as File | null;
          if (!file) return Response.json({ error: "no file" }, { status: 400 });
          const bytes = new Uint8Array(await file.arrayBuffer());
          await sql`
            create table if not exists note_images (
              id serial primary key,
              data bytea not null,
              mime text not null,
              created_at timestamptz not null default now()
            )
          `;
          const rows = await sql<{ id: number }>`
            insert into note_images (data, mime) values (${bytes}, ${file.type || "application/octet-stream"}) returning id
          `;
          return Response.json({ id: rows[0]?.id, url: `/api/notes/image/${rows[0]?.id}` });
        } catch (error) {
          const status = error instanceof Error && "status" in error && typeof error.status === "number" ? error.status : 401;
          const message = error instanceof Error ? error.message : "Unauthorized";
          return Response.json({ error: message }, { status });
        }
      },
    },
  },
});
