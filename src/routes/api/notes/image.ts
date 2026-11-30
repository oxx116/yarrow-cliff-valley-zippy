import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/notes/image")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const form = await request.formData();
        const file = form.get("file") as File | null;
        if (!file) return Response.json({ error: "no file" }, { status: 400 });
        const bytes = new Uint8Array(await file.arrayBuffer());
        const { getSql } = await import("@/lib/db");
        const sql = await getSql();
        await sql`
          create table if not exists note_images (
            id serial primary key,
            data bytea not null,
            mime text not null,
            created_at timestamptz not null default now()
          )
        `;
        const rows = await sql<{ id: number }>`
          insert into note_images (data, mime) values (${bytes}, ${file.type}) returning id
        `;
        return Response.json({ id: rows[0]?.id, url: `/api/notes/image/${rows[0]?.id}` });
      },
    },
  },
});
