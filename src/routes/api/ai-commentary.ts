import { createFileRoute } from "@tanstack/react-router";

/**
 * Passive-only AI commentary endpoint.
 * Never invoked by cron jobs or list-page prefetches — only responds to active
 * single-stock detail page requests, with per-IP rate limiting (10 real LLM calls/min)
 * and server-side in-flight deduplication.
 */
export const Route = createFileRoute("/api/ai-commentary")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const { assertSameSiteRequest } = await import("@/lib/auth/isolation.server");
          const { requireUserId } = await import("@/lib/auth/verify.server");
          const { requireActive } = await import("@/lib/access");
          const { getSql } = await import("@/lib/db");
          const {
            extractClientIp,
            generateAiCommentaryServer,
            validateCommentaryRequest,
          } = await import("@/lib/ai-commentary");

          assertSameSiteRequest();
          const userId = await requireUserId();
          await requireActive(userId);

          const body = await request.json();
          const validated = validateCommentaryRequest(body);
          const clientKey = extractClientIp(request, `user:${userId}`);
          const sql = await getSql();
          const result = await generateAiCommentaryServer(sql, validated, clientKey);
          return Response.json(result);
        } catch (error) {
          const { RateLimitError } = await import("@/lib/ai-commentary");
          if (error instanceof RateLimitError) {
            return Response.json(
              { error: error.message, retryAfterSeconds: error.retryAfterSeconds },
              {
                status: 429,
                headers: { "retry-after": String(error.retryAfterSeconds) },
              },
            );
          }
          const status =
            error instanceof Error && "status" in error && typeof error.status === "number"
              ? error.status
              : error instanceof Error && /缺少|无效/.test(error.message)
                ? 400
                : 500;
          const message = error instanceof Error ? error.message : "生成盘面快评失败";
          return Response.json({ error: message }, { status });
        }
      },
    },
  },
});
