import { createFileRoute } from "@tanstack/react-router";

/** GET /api/country — the visitor's country (Cloudflare), for the language suggestion. */
export const Route = createFileRoute("/api/country")({
  server: {
    handlers: {
      GET: ({ request }) => {
        const cf = (request as Request & { cf?: { country?: string } }).cf;
        const country = cf?.country ?? request.headers.get("cf-ipcountry") ?? null;
        return Response.json(
          { country: country && country !== "XX" ? country : null },
          { headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex" } },
        );
      },
    },
  },
});
