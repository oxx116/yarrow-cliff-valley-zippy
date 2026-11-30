import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/notes/image_/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const id = Number(params.id);
        if (!Number.isFinite(id)) return new Response("invalid", { status: 400 });
        const { getSql } = await import("@/lib/db");
        const sql = await getSql();
        const rows = await sql<{ data: Buffer; mime: string }>`
          select data, mime from note_images where id = ${id}
        `;
        if (!rows[0]) return new Response("not found", { status: 404 });
        return new Response(rows[0].data, {
          headers: {
            "content-type": rows[0].mime,
            "cache-control": "public, max-age=31536000",
          },
        });
      },
    },
  },
});
