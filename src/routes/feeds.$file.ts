import { createFileRoute } from "@tanstack/react-router";

/**
 * GET /feeds/iconic.xml (or any own project: /feeds/pure-sea.xml …): the available units as a
 * Kyero v3 XML feed for partner agents, always up to date from the PMS
 * (src/lib/project-feed.server.ts). ?option=1 also lists units under option.
 */
export const Route = createFileRoute("/feeds/$file")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const m = /^([a-z0-9-]{2,60})\.xml$/.exec(params.file);
        if (!m) return new Response("Not found", { status: 404 });
        const { projectFeed } = await import("@/lib/project-feed.server");
        const withOption = new URL(request.url).searchParams.get("option") === "1";
        const xml = await projectFeed(m[1]!, withOption).catch(() => null);
        if (!xml) return new Response("Not found", { status: 404 });
        return new Response(xml, {
          headers: {
            "content-type": "application/xml; charset=utf-8",
            "cache-control": "public, max-age=900, s-maxage=900",
            "x-robots-tag": "noindex",
          },
        });
      },
    },
  },
});
