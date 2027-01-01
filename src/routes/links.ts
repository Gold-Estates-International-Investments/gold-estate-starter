import { createFileRoute } from "@tanstack/react-router";

/** GET /links — the page behind the link in the Instagram bio (src/lib/bio-page.ts). */
export const Route = createFileRoute("/links")({
  server: {
    handlers: {
      GET: async () => {
        const [{ bioPage }, { bioPosts }] = await Promise.all([
          import("@/lib/bio-page"),
          import("@/lib/bio-page.server"),
        ]);
        const posts = await bioPosts().catch((err: unknown) => {
          console.error("[bio page]", err);
          return [];
        });
        return new Response(bioPage(posts), {
          headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex" },
        });
      },
    },
  },
});
