import { createFileRoute } from "@tanstack/react-router";
import { llmsTxt } from "@/lib/llms.server";

/** GET /llms.txt — the site map for AI assistants (see src/lib/llms.server.ts). */
export const Route = createFileRoute("/llms.txt")({
  server: { handlers: { GET: () => llmsTxt() } },
});
