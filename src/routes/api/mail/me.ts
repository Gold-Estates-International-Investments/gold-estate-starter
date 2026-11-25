import { createFileRoute } from "@tanstack/react-router";
import { visitorData } from "@/lib/weekly-mail.server";

/**
 * /api/mail/me?v=<visitor id> — a browser that arrived through a mail link gets the favourites
 * saved for that person back (src/lib/interest.ts). Nothing personal is returned.
 */
export const Route = createFileRoute("/api/mail/me")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const v = new URL(request.url).searchParams.get("v") ?? "";
        const data = await visitorData(v);
        return Response.json(data ?? { favorites: [] }, {
          headers: { "cache-control": "no-store", "x-robots-tag": "noindex" },
        });
      },
    },
  },
});
