import { createFileRoute } from "@tanstack/react-router";
import { sitemapFile } from "@/lib/sitemap.server";

/** GET /sitemaps/pages.xml, /sitemaps/blog.xml, /sitemaps/homes-nl.xml … */
export const Route = createFileRoute("/sitemaps/$file")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const name = params.file.replace(/\.xml$/, "");
        try {
          return (await sitemapFile(name)) ?? new Response("Not found", { status: 404 });
        } catch (err) {
          console.error("sitemap failed", err);
          return new Response("Sitemap temporarily unavailable", { status: 503 });
        }
      },
    },
  },
});
