import { createFileRoute } from "@tanstack/react-router";
import { sitemapFile } from "@/lib/sitemap.server";

/**
 * GET /sitemaps/pages.xml, /sitemaps/blog.xml, /sitemaps/homes-nl.xml …
 * Three layers, so Google always gets an answer at once: the Cloudflare edge cache (fresh for
 * an hour, kept a day: an older copy is served while a new one is fetched), the stored copy in
 * the database (db/pms/049), and only then building it (src/lib/sitemap.server.ts).
 */
const FRESH_MS = 3600_000;
// Homes: an hour at the edge. Small sitemaps (guides, blog …): 5 minutes, so new posts show soon.
const freshFor = (name: string) => (name.startsWith("homes-") ? FRESH_MS : 5 * 60_000);
const KEEP_S = 86_400;

function edgeCache(): Cache | null {
  const c = (globalThis as { caches?: CacheStorage & { default?: Cache } }).caches;
  return c?.default ?? null;
}

async function produce(name: string, cache: Cache | null, key: Request) {
  const res = await sitemapFile(name);
  if (!res) return null;
  if (cache && res.status === 200) {
    const copy = new Response(res.clone().body, res);
    copy.headers.set("cache-control", `public, max-age=${KEEP_S}`);
    copy.headers.set("x-cached-at", String(Date.now()));
    await cache.put(key, copy).catch(() => {});
  }
  return res;
}

export const Route = createFileRoute("/sitemaps/$file")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const name = params.file.replace(/\.xml$/, "");
        const cache = edgeCache();
        const key = new Request(new URL(request.url).origin + `/sitemaps/${name}.xml`);
        try {
          const hit = cache ? await cache.match(key).catch(() => undefined) : undefined;
          if (hit) {
            const age = Date.now() - Number(hit.headers.get("x-cached-at") ?? 0);
            // Older than an hour: still served now, refreshed in the background.
            if (age > freshFor(name)) void produce(name, cache, key).catch(() => {});
            const out = new Response(hit.body, hit);
            out.headers.set("cache-control", "public, max-age=3600");
            out.headers.set("x-edge-cache", age > freshFor(name) ? "STALE" : "HIT");
            out.headers.delete("x-cached-at");
            return out;
          }
          return (await produce(name, cache, key)) ?? new Response("Not found", { status: 404 });
        } catch (err) {
          console.error("sitemap failed", err);
          return new Response("Sitemap temporarily unavailable", {
            status: 503,
            headers: { "retry-after": "60" },
          });
        }
      },
    },
  },
});
