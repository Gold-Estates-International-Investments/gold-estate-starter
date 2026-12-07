import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { localeHome } from "./i18n/locales";
import { chooseLocale, isBot } from "./lib/language-choice";
import { withEdgeCache } from "./lib/edge-cache";
import { legacyTarget, type LegacyLookup, type ProjectLookup } from "./lib/legacy-redirects";
import { contentLocale } from "./i18n/locales";
import { projectPath } from "./i18n";
import { PRODUCTION_HOSTS } from "./lib/seo";
import { countRequest, flushTraffic } from "./lib/traffic.server";
import { withRequestContext } from "./lib/background.server";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

/**
 * Security headers on every response:
 * - HSTS: browsers only use HTTPS for this site for a year (no downgrade to http).
 * - nosniff: files are only run as the type the server says they are.
 * - Referrer-Policy: other sites only see our domain, never full PMS URLs.
 * - Permissions-Policy: no camera, microphone, location or payment APIs.
 * Frame blocking is left out on purpose: the AI Studio editor shows the site in a frame, and
 * the PMS login lives in the browser's storage, which browsers do not share with frames on
 * other sites.
 */
const SECURITY_HEADERS: Record<string, string> = {
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
};

function withSecurityHeaders(request: Request, response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!headers.has(k)) headers.set(k, v);
  // The PMS and its API are never meant for search engines or shared caches.
  const { pathname: path, hostname } = new URL(request.url);
  // Only the live domain may be indexed; previews (AI Studio) would be duplicate content.
  if (!PRODUCTION_HOSTS.includes(hostname)) headers.set("x-robots-tag", "noindex, nofollow");
  if (path.startsWith("/pms-admin") || path.startsWith("/api/")) {
    headers.set("x-robots-tag", "noindex, nofollow");
    if (!headers.has("cache-control")) headers.set("cache-control", "private, no-store");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/**
 * Public HTML pages may be kept 5 minutes at the Cloudflare edge (and served stale for a day
 * while a fresh copy is made), so visitors and Google get an answer in ~100 ms instead of a
 * new page from the database. The hosting rewrites Cache-Control on HTML to "no-cache", so
 * the edge rule is given in the headers Cloudflare reads for its own cache only
 * (Cloudflare-CDN-Cache-Control / CDN-Cache-Control); browsers keep revalidating. Only for
 * anonymous GET pages that answer 200: never the PMS, the API, previews (?voorbeeld=…),
 * redirects, errors or anything that sets a cookie. Needs a Cache Rule in Cloudflare that
 * makes HTML eligible for cache and follows these headers (docs/stand-van-zaken.md).
 */
export const CDN_HTML = "public, s-maxage=300, stale-while-revalidate=86400";

function withCdnCache(request: Request, response: Response): Response {
  if (request.method !== "GET" || response.status !== 200) return response;
  if (!(response.headers.get("content-type") ?? "").includes("text/html")) return response;
  if (response.headers.has("set-cookie") || request.headers.get("authorization")) return response;
  const url = new URL(request.url);
  if (!PRODUCTION_HOSTS.includes(url.hostname)) return response;
  if (/^\/(pms-admin|api|_build|assets)(\/|$)/.test(url.pathname)) return response;
  if (url.searchParams.has("voorbeeld")) return response;
  const headers = new Headers(response.headers);
  headers.set(
    "cache-control",
    `public, max-age=0, must-revalidate, s-maxage=300, stale-while-revalidate=86400`,
  );
  headers.set("cloudflare-cdn-cache-control", CDN_HTML);
  headers.set("cdn-cache-control", CDN_HTML);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/** Finds an old Mediaelx home number in the database (db/pms/027_legacy_property.sql). */
const lookupLegacyHome: LegacyLookup = async (mediaelxId) => {
  const url = process.env["SUPABASE_URL"] ?? (import.meta.env["VITE_SUPABASE_URL"] as string);
  const key =
    process.env["SUPABASE_PUBLISHABLE_KEY"] ??
    (import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string);
  const res = await fetch(`${url}/rest/v1/rpc/legacy_property`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ _mediaelx_id: mediaelxId }),
  });
  if (!res.ok) throw new Error(`legacy_property ${res.status}`);
  const rows = (await res.json()) as Array<{
    reference: string | null;
    town: string | null;
    region: string | null;
    sold?: boolean | null;
  }>;
  const home = rows[0] ?? null;
  if (!home?.reference) return home;
  // The fixed keywords (db/pms/088), so the old link goes straight to the final address.
  const { propertyUrlSlugs } = await import("./lib/property-urls.server");
  const slugs = await propertyUrlSlugs(home.reference).catch(() => null);
  return { ...home, slugs };
};

/**
 * A project's page in a language, for old project links: the same unique addresses as the
 * projects overview and sitemap (src/lib/projects.server.ts), e.g. the three Iconic Tenerife
 * phases share a slug in the PMS and get iconic-tenerife-fase-1/2/3 on the site.
 */
const lookupProject: ProjectLookup = async (projectId, code) => {
  const { siteProjects } = await import("./lib/projects.server");
  const list = await siteProjects(contentLocale(code));
  const p = list.find((x) => x.id === projectId);
  return p ? projectPath(code, p.slug) : null;
};

/**
 * Remembers addresses that end in "not found" on the live site (db/pms/030_not_found_log.sql),
 * so missing redirects show up in PMS → Aanvragen. Never delays or breaks the response.
 */
function logNotFound(request: Request, response: Response, ctx: unknown) {
  if (response.status !== 404 || request.method !== "GET") return;
  const url = new URL(request.url);
  if (!PRODUCTION_HOSTS.includes(url.hostname)) return;
  if (/^\/(api|pms-admin|assets|_build|@)/.test(url.pathname)) return;
  const supabaseUrl =
    process.env["SUPABASE_URL"] ?? (import.meta.env["VITE_SUPABASE_URL"] as string);
  const key =
    process.env["SUPABASE_PUBLISHABLE_KEY"] ??
    (import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string);
  const referrer = request.headers.get("referer");
  const task = fetch(`${supabaseUrl}/rest/v1/rpc/log_not_found`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      _path: url.pathname,
      _referrer: referrer && !referrer.includes(url.hostname) ? referrer : null,
    }),
  }).catch(() => {});
  const waitUntil = (ctx as { waitUntil?: (p: Promise<unknown>) => void } | null)?.waitUntil;
  if (typeof waitUntil === "function") waitUntil.call(ctx, task);
}

/**
 * Technical addresses of the old Mediaelx site (/modules/property/save_web.php?…, /includes/,
 * /ajax/, any .php …; tens of thousands in Google): 410 Gone, so Google drops them faster than
 * after a 404 or 403. robots.txt must not block them, or Google never sees the 410.
 * Old photos (/img/obra-nueva-apartment-mutxamel-parque-rio_18846_xl.jpg): the homes in the
 * town named in the file name (301), else also 410.
 */
const OLD_TECHNICAL = /^\/(modules|intranet|includes|ajax|resources|cgi-bin|media)(\/|$)|\.php$/i;

async function oldTechnical(request: Request): Promise<Response | null> {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const { pathname } = new URL(request.url);
  const photo = pathname.match(/^\/img\/([^/]+)\.(jpe?g|png|gif|webp)$/i)?.[1];
  if (!OLD_TECHNICAL.test(pathname) && !photo) return null;
  if (photo) {
    try {
      const { placeIndex } = await import("./lib/places.server");
      const { norm } = await import("./lib/places");
      const index = await placeIndex();
      const words = ` ${norm(photo.replace(/_\d+(_[a-z]+)?$/i, "").replace(/[-_]+/g, " "))} `;
      // Every place named in the file name; a town before a zone ("mutxamel-parque-rio").
      const named = (index?.keys ?? [])
        .filter((k) => words.includes(` ${k} `))
        .flatMap((k) => index!.byKey.get(k) ?? []);
      const place = named.find((p) => p.town) ?? named[0];
      const hit = place ? { place } : null;
      if (hit)
        return new Response(null, {
          status: 301,
          headers: {
            location: `/nl-be/aanbod?q=${encodeURIComponent(hit.place.label)}`,
            "cache-control": "public, max-age=86400",
          },
        });
    } catch (err) {
      console.error("old photo lookup failed", err);
    }
  }
  return new Response("Gone", {
    status: 410,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=86400",
      "x-robots-tag": "noindex",
    },
  });
}

/**
 * "/nl/aanbod/null", "/blog/undefined": a link built from a missing value somewhere (the
 * link builders in src/i18n refuse such values now). One 301 to the overview above it.
 */
function nullSlugRedirect(request: Request): Response | null {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const url = new URL(request.url);
  const m = url.pathname.match(/^(.*?)\/(?:null|undefined)\/?$/i);
  if (!m) return null;
  return new Response(null, {
    status: 301,
    headers: { location: m[1] || "/", "cache-control": "public, max-age=86400" },
  });
}

/** 301 for addresses of the old website (src/lib/legacy-redirects.ts), else null. */
async function legacyRedirect(request: Request): Promise<Response | null> {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const url = new URL(request.url);
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/pms-admin")) return null;
  let target = await legacyTarget(url.pathname, lookupLegacyHome, lookupProject);
  // "/nl/" → "/nl": one address per page, permanently (the router would answer 307).
  if (!target && url.pathname.length > 1 && url.pathname.endsWith("/"))
    target = `${url.pathname.replace(/\/+$/, "")}${url.search}`;
  if (!target) return null;
  // An old English page lands on the English home "/": keep it English for this visit, so
  // the language choice of "/" does not send it on to another language (a second redirect).
  if (/^\/(?:[#?]|$)/.test(target))
    return new Response(null, {
      status: 301,
      headers: {
        location: target,
        "cache-control": "private, max-age=3600",
        "set-cookie": "ge_keep=1; Path=/; Max-Age=600; SameSite=Lax; Secure",
      },
    });
  return new Response(null, {
    status: 301,
    headers: { location: target, "cache-control": "public, max-age=86400" },
  });
}

/** Regional versions of one language: same texts, other flag (Belgium vs. the Netherlands/France). */

/**
 * The bare home page "/" is the English page and the x-default of every hreflang set: it always
 * answers 200 with the same page, for search engines and visitors alike (no redirect on
 * language or location, which Google's inspection tool, without "bot" in its name, saw as a
 * 302). Only a visitor who picked a language in the menu before (cookie ge_lang, never sent by
 * search engines) goes to that language, temporary (302). Everyone else gets a small
 * suggestion for their own language on the page (src/components/locale-hint.tsx).
 */
function languageRedirect(request: Request): Response | null {
  if (request.method !== "GET") return null;
  const url = new URL(request.url);
  if (/^\/(api|pms-admin|assets|sitemap|sitemaps|_build)\b/.test(url.pathname)) return null;
  // Only the bare home page "/" goes to the visitor's language. A page under /nl or /fr stays
  // where it is: Belgian visitors get a small suggestion instead (src/components/locale-hint.tsx).
  if (url.pathname !== "/") return null;
  if (isBot(request.headers.get("user-agent"))) return null;
  // Arrived through an old address in a language: that language wins (one redirect, not two).
  if (/(?:^|;\s*)ge_keep=1/.test(request.headers.get("cookie") ?? "")) return null;
  const saved = request.headers.get("cookie")?.match(/(?:^|;\s*)ge_lang=([a-z-]+)/)?.[1];
  if (!saved) return null;
  const code = chooseLocale({ cookie: request.headers.get("cookie") });
  const home = localeHome(code);
  const target = home !== "/" ? home : null;
  if (!target) return null;
  return new Response(null, {
    status: 302,
    headers: {
      location: `${target}${url.search}${url.hash}`,
      "cache-control": "private, no-store",
      vary: "cookie",
    },
  });
}

/**
 * One address per page: www.gold-estates.com, the .be domains and plain http go to
 * https://gold-estates.com (301, path and query kept), so search engines never see the same
 * page twice.
 */
function canonicalHostRedirect(request: Request): Response | null {
  const url = new URL(request.url);
  const www = url.hostname === "www.gold-estates.com";
  const http = url.protocol === "http:" && url.hostname.endsWith("gold-estates.com");
  // The old site's sitemaps (robots.txt, Search Console) → the new sitemap.
  if (/^\/(sitemap-index\.xml|sitemap\d*\.xml\.gz)$/.test(url.pathname))
    return new Response(null, {
      status: 301,
      headers: { location: "https://gold-estates.com/sitemap.xml" },
    });
  // Our Belgian domains (gold-estates.be, goldestates.be, with or without www), when they are
  // added as extra domains in AI Studio: one permanent redirect to the main site, so they never
  // show a copy of it. Their home page goes to the Belgian version (/nl-be).
  if (/^(www\.)?gold-?estates\.be$/.test(url.hostname))
    return new Response(null, {
      status: 301,
      headers: {
        location: `https://gold-estates.com${url.pathname === "/" ? "/nl-be" : url.pathname}${url.search}`,
        "cache-control": "public, max-age=86400",
      },
    });
  if (!www && !http) return null;
  return new Response(null, {
    status: 301,
    headers: { location: `https://gold-estates.com${url.pathname}${url.search}` },
  });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    // Our own traffic figures (db/pms/069): count every answer, send the counters now and then.
    const started = Date.now();
    let status = 500;
    try {
      // The Worker context is reachable from server functions: forms answer the visitor at
      // once and finish the CRM, WhatsApp and mails after the response (src/lib/background.server.ts).
      const response = await withRequestContext(ctx, () => handle(request, env, ctx));
      status = response.status;
      return response;
    } finally {
      if (PRODUCTION_HOSTS.includes(new URL(request.url).hostname)) {
        countRequest(request, status, Date.now() - started);
        await flushTraffic(ctx).catch(() => {});
      }
    }
  },
};

/**
 * One redirect, never a chain: an old address first lands on e.g. /de/immobilien/ge-vil-…-i14675,
 * which the page itself would send on to its full address with the title. Follow the site's own
 * permanent redirects here (at most 4) and answer with the last address at once.
 */
async function finalTarget(
  request: Request,
  moved: Response,
  env: unknown,
  ctx: unknown,
): Promise<Response> {
  const origin = new URL(request.url).origin;
  let location = moved.headers.get("location");
  if (!location) return moved;
  for (let hop = 0; hop < 4; hop++) {
    const next: URL = new URL(location, origin);
    if (next.origin !== origin) break;
    const headers = new Headers();
    for (const h of ["user-agent", "accept-language", "cf-ipcountry"]) {
      const v = request.headers.get(h);
      if (v) headers.set(h, v);
    }
    const res = await handle(new Request(next.href, { method: "GET", headers }), env, ctx, true);
    const to = res.headers.get("location");
    await res.body?.cancel().catch(() => {});
    if ((res.status !== 301 && res.status !== 308) || !to) break;
    const after: URL = new URL(to, origin);
    if (after.origin !== origin) break;
    location = `${after.pathname}${after.search}${after.hash || next.hash}`;
  }
  if (location === moved.headers.get("location")) return moved;
  const headers = new Headers(moved.headers);
  headers.set("location", location);
  return new Response(null, { status: 301, headers });
}

async function handle(
  request: Request,
  env: unknown,
  ctx: unknown,
  inner = false,
): Promise<Response> {
  try {
    const canonical = canonicalHostRedirect(request);
    if (canonical) return canonical;
    const nullSlug = nullSlugRedirect(request);
    if (nullSlug)
      return withSecurityHeaders(
        request,
        inner ? nullSlug : await finalTarget(request, nullSlug, env, ctx),
      );
    const gone = await oldTechnical(request);
    if (gone) return withSecurityHeaders(request, gone);
    const moved = await legacyRedirect(request);
    if (moved)
      return withSecurityHeaders(
        request,
        inner ? moved : await finalTarget(request, moved, env, ctx),
      );
    const language = languageRedirect(request);
    if (language) return withSecurityHeaders(request, language);
    const handler = await getServerEntry();
    // Public pages come from the edge cache when possible (src/lib/edge-cache.ts).
    const response = await withEdgeCache(request, ctx, async () =>
      normalizeCatastrophicSsrResponse(await handler.fetch(request, env, ctx)),
    );
    if (!inner) logNotFound(request, response, ctx);
    return withSecurityHeaders(request, withCdnCache(request, response));
  } catch (error) {
    console.error(error);
    return withSecurityHeaders(
      request,
      new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      }),
    );
  }
}
