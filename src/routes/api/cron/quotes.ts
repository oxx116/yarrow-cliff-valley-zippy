import { createFileRoute } from "@tanstack/react-router";
import { runCronQuotes } from "@/lib/levels";

export const Route = createFileRoute("/api/cron/quotes")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = request.headers.get("authorization");
        const secret = process.env.CRON_SECRET;
        if (secret && auth !== `Bearer ${secret}`) {
          return new Response("unauthorized", { status: 401 });
        }
        await runCronQuotes();
        return Response.json({ ok: true, at: new Date().toISOString() });
      },
    },
  },
});
