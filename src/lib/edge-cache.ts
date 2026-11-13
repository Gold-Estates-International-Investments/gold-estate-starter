/**
 * Edge page cache: public HTML pages are kept for a short time at the Cloudflare location
 * closest to the visitor (Cache API), so even the first visitor after a quiet period gets
 * the page at once.
 *
 * - Fresh for 60 seconds; after that the stored page is still served immediately while a
 *   new one is made in the background (nobody waits). Kept at most 10 minutes.
 * - Only anonymous GET requests for pages that answer 200 with HTML and set no cookie.
 *   Never the PMS, the API, sitemaps or redirects (language, old website: those run before).
 * - Every publish starts with an empty cache (the build id is part of the key).
 * - Where the Cache API is not available (local development, previews), nothing changes.
 */
declare const __BUILD_ID__: string;

const FRESH_MS = 60_000;
const KEEP_S = 600;
const BUILD = typeof __BUILD_ID__ === "string" ? __BUILD_ID__ : "dev";

type Ctx = { waitUntil?: (p: Promise<unknown>) => void } | null | undefined;

function edgeCache(): Cache | null {
  const c = (globalThis as { caches?: CacheStorage & { default?: Cache } }).caches;
  return c?.default ?? null;
}

function cacheable(request: Request) {
  if (request.method !== "GET") return false;
  const url = new URL(request.url);
  if (/^\/(pms-admin|api|sitemap|sitemaps|_build|assets)\b/.test(url.pathname)) return false;
  if (/\.[a-z0-9]{2,5}$/i.test(url.pathname)) return false;
  // Signed-in PMS users and anything with credentials are never cached.
  if (request.headers.get("authorization")) return false;
  return true;
}

function keyFor(request: Request) {
  const url = new URL(request.url);
  url.searchParams.set("__b", BUILD);
  return new Request(url.toString(), { method: "GET" });
}

async function store(cache: Cache, key: Request, response: Response) {
  const type = response.headers.get("content-type") ?? "";
  if (response.status !== 200 || !type.includes("text/html") || response.headers.has("set-cookie"))
    return;
  const copy = new Response(response.body, response);
  copy.headers.set("cache-control", `public, max-age=${KEEP_S}`);
  copy.headers.set("x-cached-at", String(Date.now()));
  await cache.put(key, copy);
}

/**
 * Serves `request` from the edge cache when possible; `render` makes the page. The returned
 * response always has its own cache headers for browsers (no browser caching of HTML).
 */
export async function withEdgeCache(
  request: Request,
  ctx: unknown,
  render: () => Promise<Response>,
): Promise<Response> {
  const cache = edgeCache();
  if (!cache || !cacheable(request)) return render();
  const key = keyFor(request);
  const waitUntil = (p: Promise<unknown>) => {
    const w = (ctx as Ctx)?.waitUntil;
    if (typeof w === "function") w.call(ctx, p);
    else void p.catch(() => {});
  };

  let hit: Response | undefined;
  try {
    hit = await cache.match(key);
  } catch {
    hit = undefined;
  }
  if (hit) {
    const age = Date.now() - Number(hit.headers.get("x-cached-at") ?? 0);
    if (age > FRESH_MS) {
      // Stale: serve it now, refresh in the background.
      waitUntil(
        render()
          .then((fresh) => store(cache, key, fresh))
          .catch(() => {}),
      );
    }
    const out = new Response(hit.body, hit);
    out.headers.set("cache-control", "public, max-age=0, must-revalidate");
    out.headers.set("x-edge-cache", age > FRESH_MS ? "STALE" : "HIT");
    out.headers.delete("x-cached-at");
    return out;
  }

  const response = await render();
  if (response.status === 200) waitUntil(store(cache, key, response.clone()).catch(() => {}));
  const out = new Response(response.body, response);
  out.headers.set("x-edge-cache", "MISS");
  return out;
}
