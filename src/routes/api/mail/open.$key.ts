import { createFileRoute } from "@tanstack/react-router";
import { markMailEvent } from "@/lib/weekly-mail.server";

/** /api/mail/open/<key>.gif — the invisible image in our mails: counts the opening. */
const GIF = Uint8Array.from(atob("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"), (c) =>
  c.charCodeAt(0),
);

export const Route = createFileRoute("/api/mail/open/$key")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        await markMailEvent(params.key.replace(/\.gif$/, ""), "opened");
        return new Response(GIF, {
          headers: {
            "content-type": "image/gif",
            "cache-control": "no-store, max-age=0",
            "x-robots-tag": "noindex",
          },
        });
      },
    },
  },
});
