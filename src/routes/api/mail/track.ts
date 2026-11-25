import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { trackVisit, type InterestSnapshot } from "@/lib/weekly-mail.server";

/**
 * /api/mail/track — someone who came back through a weekly mail link (?gv=<visitor id>) sends
 * the homes and searches they look at, so their next mail follows their search
 * (src/lib/interest.ts). Answers 204 always; unknown ids are ignored.
 */
const entry = z.record(z.string(), z.union([z.string().max(200), z.number()]));
const body = z.object({
  v: z.string().uuid(),
  views: z.array(entry).max(30).optional(),
  searches: z.array(entry).max(10).optional(),
  favorites: z
    .array(z.record(z.string(), z.union([z.string().max(500), z.number(), z.null()])))
    .max(100)
    .optional(),
});

export const Route = createFileRoute("/api/mail/track")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const text = await request.text();
        if (text.length < 100_000) {
          try {
            const parsed = body.safeParse(JSON.parse(text));
            if (parsed.success)
              await trackVisit(
                parsed.data.v,
                {
                  views: (parsed.data.views ?? []) as NonNullable<InterestSnapshot["views"]>,
                  searches: (parsed.data.searches ?? []) as NonNullable<
                    InterestSnapshot["searches"]
                  >,
                },
                parsed.data.favorites,
              );
          } catch {
            // Not JSON: ignored.
          }
        }
        return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
      },
    },
  },
});
