import { createFileRoute } from "@tanstack/react-router";
import { markMailEvent } from "@/lib/weekly-mail.server";

/**
 * /api/mail/event — sent by the browser when a visitor arrives through a link in one of our
 * mails (?gm=<key>, src/lib/interest.ts): the mail counts as "clicked", with the page. Sent
 * from the page itself, so link scanners of mail programs do not count as clicks.
 */
export const Route = createFileRoute("/api/mail/event")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = (await request.json()) as { m?: unknown; path?: unknown };
          if (typeof body.m === "string")
            await markMailEvent(
              body.m,
              "clicked",
              typeof body.path === "string" ? body.path : undefined,
            );
        } catch {
          // Not JSON: ignored.
        }
        return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
      },
    },
  },
});
