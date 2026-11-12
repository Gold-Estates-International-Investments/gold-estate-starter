import { createFileRoute } from "@tanstack/react-router";
import { sitemapIndex } from "@/lib/sitemap.server";

/** GET /sitemap.xml — index of the sitemaps (see src/lib/sitemap.server.ts). */
export const Route = createFileRoute("/sitemap.xml")({
  server: { handlers: { GET: () => sitemapIndex() } },
});
