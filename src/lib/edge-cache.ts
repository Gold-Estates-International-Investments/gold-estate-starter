/**
 * Edge page cache: public HTML pages are kept for a short time at the Cloudflare location
 * closest to the visitor (Cache API), so even the first visitor after a quiet period gets
 * the page at once.
 *
 * - Fresh for 60 seconds; up to 10 minutes the stored page is still served immediately
 *   (refreshed in the background where the host allows it). Older pages are made again, but
 *   a copy is kept 24 hours as a safety net: when the database does not answer within 8
 *   seconds or the page fails, the visitor gets that copy (x-edge-cache: SAFETY-COPY).
 * - Only anonymous GET requests for pages that answer 200 with HTML and set no cookie.
 *   Never the PMS, the API, sitemaps or redirects (language, old website: those run before).
 * - Every publish starts with an empty cache (the build id is part of the key).
 * - Where the Cache API is not available (local development, previews), nothing changes.
 * - A second layer in the memory of the server instance (same rules) answers even where the
 *   Cache API stores nothing; x-edge-cache says which layer answered (MEM, HIT, STALE, MISS)
 *   and x-edge-cache-why why a page was not stored.
 */
declare const __BUILD_ID__: string;

const FRESH_MS = 60_000;
/** Up to this age a stored page is served without waiting (and refreshed when possible). */
const STALE_MS = 600_000;
/** Kept this long as a safety copy: served when the database does not answer in time. */
const KEEP_S = 86_400;
/** How long a visitor waits for a new page before getting the safety copy. */
const RENDER_WAIT_MS = 8_000;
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

/** Why a response cannot be stored, or null when it can. */
function notStorable(response: Response): string | null {
  const type = response.headers.get("content-type") ?? "";
  if (response.status !== 200) return `status ${response.status}`;
  if (!type.includes("text/html")) return "not html";
  if (response.headers.has("set-cookie")) return "sets a cookie";
  return null;
}

async function store(cache: Cache, key: Request, response: Response) {
  if (notStorable(response)) return;
  const copy = new Response(response.body, response);
  copy.headers.set("cache-control", `public, max-age=${KEEP_S}`);
  copy.headers.set("x-cached-at", String(Date.now()));
  await cache.put(key, copy);
}

// Memory layer: the last pages of this server instance (at most ~25 MB).
interface MemEntry {
  body: ArrayBuffer;
  status: number;
  headers: [string, string][];
  at: number;
}
const MEM = new Map<string, MemEntry>();
const MEM_MAX = 250;
let lastPutError = "";
// The hosting may forbid the Cloudflare cache ("not permitted to access the default cache"):
// then it is skipped for the rest of this instance's life.
let cacheForbidden = false;

function memGet(key: string): MemEntry | undefined {
  const e = MEM.get(key);
  if (!e) return undefined;
  if (Date.now() - e.at > KEEP_S * 1000) {
    MEM.delete(key);
    return undefined;
  }
  // Most recently used last, so the oldest is dropped first.
  MEM.delete(key);
  MEM.set(key, e);
  return e;
}

async function memPut(key: string, response: Response) {
  if (notStorable(response)) return;
  const body = await response.arrayBuffer();
  if (body.byteLength > 600_000) return;
  MEM.set(key, { body, status: response.status, headers: [...response.headers], at: Date.now() });
  while (MEM.size > MEM_MAX) MEM.delete(MEM.keys().next().value as string);
}

function fromMem(e: MemEntry, stale: boolean) {
  const out = new Response(e.body.slice(0), { status: e.status, headers: e.headers });
  out.headers.set("cache-control", "public, max-age=0, must-revalidate");
  out.headers.set("x-edge-cache", stale ? "MEM-STALE" : "MEM");
  return out;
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
  const cache = cacheForbidden ? null : edgeCache();
  if (!cacheable(request)) return render();
  const key = keyFor(request);
  const waitUntil = (p: Promise<unknown>) => {
    const w = (ctx as Ctx)?.waitUntil;
    if (typeof w === "function") w.call(ctx, p);
    else void p.catch(() => {});
  };
  // Without waitUntil a background refresh is cut off after the answer, but its database
  // queries still run: skip it there, the stored page then simply lives its 10 minutes.
  const canRefresh = typeof (ctx as Ctx)?.waitUntil === "function";
  const refresh = () =>
    render()
      .then(async (fresh) => {
        await memPut(key.url, fresh.clone());
        if (cache) await store(cache, key, fresh);
      })
      .catch(() => {});

  // 1. Memory of this server instance.
  const mem = memGet(key.url);
  const memAge = mem ? Date.now() - mem.at : Infinity;
  if (mem && memAge <= STALE_MS) {
    const stale = memAge > FRESH_MS;
    if (stale && canRefresh) {
      mem.at = Date.now() - FRESH_MS; // one refresh at a time
      waitUntil(refresh());
    }
    return fromMem(mem, stale);
  }

  // 2. Cloudflare's cache at this location.
  let hit: Response | undefined;
  if (cache) {
    try {
      hit = await cache.match(key);
    } catch {
      hit = undefined;
    }
  }
  const hitAge = hit ? Date.now() - Number(hit.headers.get("x-cached-at") ?? 0) : Infinity;
  if (hit && hitAge <= STALE_MS) {
    if (hitAge > FRESH_MS && canRefresh) waitUntil(refresh());
    const out = new Response(hit.body, hit);
    out.headers.set("cache-control", "public, max-age=0, must-revalidate");
    out.headers.set("x-edge-cache", hitAge > FRESH_MS ? "STALE" : "HIT");
    out.headers.delete("x-cached-at");
    waitUntil(memPut(key.url, out.clone()).catch(() => {}));
    return out;
  }

  // An older copy (up to 24 hours) is the safety net: when the database does not answer in
  // time or the page fails, the visitor gets that copy instead of waiting or an error page.
  const safety = (): Response | null => {
    if (hit) {
      const out = new Response(hit.body, hit);
      out.headers.delete("x-cached-at");
      return out;
    }
    return mem ? fromMem(mem, true) : null;
  };

  // 3. Make the page; keep it in both layers. Stored before answering: without waitUntil a
  //    background write may be cut off when the answer is sent.
  const rendering = render();
  let response: Response;
  if (hit || mem) {
    const timer = new Promise<null>((r) => setTimeout(() => r(null), RENDER_WAIT_MS));
    const made = await Promise.race([rendering.catch(() => null), timer]);
    if (!made || made.status >= 500) {
      const copy = safety()!;
      copy.headers.set("cache-control", "public, max-age=0, must-revalidate");
      copy.headers.set("x-edge-cache", "SAFETY-COPY");
      copy.headers.set("x-edge-cache-why", made ? `page failed (${made.status})` : "slow database");
      return copy;
    }
    response = made;
  } else {
    response = await rendering;
  }
  const why = notStorable(response);
  if (!why) {
    await memPut(key.url, response.clone()).catch(() => {});
    if (cache) {
      const put = store(cache, key, response.clone()).catch((err: unknown) => {
        lastPutError = String((err as Error)?.message ?? err).slice(0, 120);
        if (/not permitted/i.test(lastPutError)) cacheForbidden = true;
      });
      // Without waitUntil (the host does not pass it) a write after the answer is cut off,
      // so the page was never stored and every visit rebuilt it from the database: store it
      // first (a few milliseconds), at most 1.5 seconds.
      if (typeof (ctx as Ctx)?.waitUntil === "function") waitUntil(put);
      else await Promise.race([put, new Promise((r) => setTimeout(r, 1500))]);
    }
  }
  const out = new Response(response.body, response);
  out.headers.set("x-edge-cache", "MISS");
  const reason =
    why ??
    [
      cache ? "" : "no cache api",
      typeof (ctx as Ctx)?.waitUntil === "function" ? "" : "no waitUntil (stored before answering)",
      lastPutError ? `last put failed: ${lastPutError}` : "",
    ]
      .filter(Boolean)
      .join("; ");
  if (reason) out.headers.set("x-edge-cache-why", reason);
  return out;
}
