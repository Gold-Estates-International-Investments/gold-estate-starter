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
  return rows[0] ?? null;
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
 * The visitor's own language version (src/lib/language-choice.ts), for real visitors only
 * (never search engines), temporary (302):
 * - the bare home page "/" → the visitor's language;
 * - a page under /nl or /fr → the same page under /nl-be or /fr-be for visitors from Belgium,
 *   and the other way round. Deeper pages never switch to another language.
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
  const code = chooseLocale({
    cookie: request.headers.get("cookie"),
    acceptLanguage: request.headers.get("accept-language"),
    country: request.headers.get("cf-ipcountry"),
  });
  const home = localeHome(code);
  const target = home !== "/" ? home : null;
  if (!target) return null;
  return new Response(null, {
    status: 302,
    headers: {
      location: `${target}${url.search}${url.hash}`,
      "cache-control": "private, no-store",
      vary: "accept-language, cookie",
    },
  });
}

/**
 * One address per page: www.gold-estates.com and plain http go to https://gold-estates.com
 * (301, path and query kept), so search engines never see the same page twice.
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

async function handle(request: Request, env: unknown, ctx: unknown): Promise<Response> {
  try {
    const canonical = canonicalHostRedirect(request);
    if (canonical) return canonical;
    const moved = await legacyRedirect(request);
    if (moved) return withSecurityHeaders(request, moved);
    const language = languageRedirect(request);
    if (language) return withSecurityHeaders(request, language);
    const handler = await getServerEntry();
    // Public pages come from the edge cache when possible (src/lib/edge-cache.ts).
    const response = await withEdgeCache(request, ctx, async () =>
      normalizeCatastrophicSsrResponse(await handler.fetch(request, env, ctx)),
    );
    logNotFound(request, response, ctx);
    return withSecurityHeaders(request, response);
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
