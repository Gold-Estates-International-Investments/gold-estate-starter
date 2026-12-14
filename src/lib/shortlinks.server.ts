/**
 * Shortlinks on goldestat.es (db/pms/104, PMS → Shortlinks).
 *
 * - goldestat.es/<code> and gold-estates.com/s/<code>: 302 to the link's target, one click row
 *   saved after the answer (country, device, referrer host, bot or not; never the IP address).
 * - goldestat.es/u/<code>: invitation → gold-estates.com/uitnodiging/<code> (db/pms/103), so the
 *   login link is always made on the main domain. Names are never login links.
 * - goldestat.es without a code, or an unknown/inactive code: the main site.
 *
 * AI Studio answers extra domains with a 301 to the primary domain (path kept), so in practice
 * goldestat.es/pieter arrives as gold-estates.com/pieter. That address has no page (404), and
 * src/server.ts then asks shortLinkForNotFound(): a real page always wins over a code.
 */
import { runInBackground } from "./background.server";

export const SHORT_HOSTS = ["goldestat.es", "www.goldestat.es"];
const MAIN = "https://gold-estates.com";

const BOT =
  /bot|crawl|spider|slurp|preview|whatsapp|facebookexternalhit|facebot|telegram|skype|discord|embedly|quora|pinterest|vkshare|linkedin|headless|curl|wget|python|httpclient/i;

interface LinkRow {
  id: number;
  target_url: string;
  add_utm: boolean;
  active: boolean;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  utm_term: string | null;
  expires_at: string | null;
  expired_url: string | null;
}

export type UtmFields = Partial<
  Pick<LinkRow, "utm_source" | "utm_medium" | "utm_campaign" | "utm_content" | "utm_term">
>;

// Small cache per Worker instance: a printed link can get many clicks in a short time.
const cache = new Map<string, { at: number; row: LinkRow | null }>();
const CACHE_MS = 60_000;

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

async function findLink(code: string): Promise<LinkRow | null> {
  const hit = cache.get(code);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.row;
  const db = await admin();
  const { data, error } = await db
    .from("short_links")
    .select(
      "id, target_url, add_utm, active, utm_source, utm_medium, utm_campaign, utm_content, utm_term, expires_at, expired_url",
    )
    .eq("code", code)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const row = (data as LinkRow | null) ?? null;
  cache.set(code, { at: Date.now(), row });
  if (cache.size > 500) cache.delete(cache.keys().next().value as string);
  return row;
}

/**
 * utm_* added to targets on our own site (only where the target has none of its own). Empty
 * fields fall back to goldestat.es / shortlink / <code>; content and term only when filled in.
 */
export function withUtm(target: string, code: string, utm: UtmFields = {}): string {
  let url: URL;
  try {
    url = new URL(target);
  } catch {
    return target;
  }
  if (!/(^|\.)gold-estates\.com$/.test(url.hostname)) return target;
  if ([...url.searchParams.keys()].some((k) => k.startsWith("utm_"))) return target;
  url.searchParams.set("utm_source", utm.utm_source?.trim() || "goldestat.es");
  url.searchParams.set("utm_medium", utm.utm_medium?.trim() || "shortlink");
  url.searchParams.set("utm_campaign", utm.utm_campaign?.trim() || code);
  if (utm.utm_content?.trim()) url.searchParams.set("utm_content", utm.utm_content.trim());
  if (utm.utm_term?.trim()) url.searchParams.set("utm_term", utm.utm_term.trim());
  return url.toString();
}

/** First language of the browser, e.g. "nl" (for the language report). */
function language(request: Request): string | null {
  const m = (request.headers.get("accept-language") ?? "").match(/^\s*([a-z]{2})/i);
  return m?.[1] ? m[1].toLowerCase() : null;
}

function device(ua: string): "mobile" | "tablet" | "desktop" {
  if (/ipad|tablet|kindle|silk|(android(?!.*mobile))/i.test(ua)) return "tablet";
  if (/mobi|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(ua)) return "mobile";
  return "desktop";
}

function referrerHost(request: Request): string | null {
  const ref = request.headers.get("referer");
  if (!ref) return null;
  try {
    return new URL(ref).hostname.slice(0, 253) || null;
  } catch {
    return null;
  }
}

function redirect(location: string): Response {
  return new Response(null, {
    status: 302,
    headers: {
      location,
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
    },
  });
}

/** The code in a path: "/pieter" or "/s/pieter" → "pieter"; anything else → null. */
export function codeFromPath(path: string, prefix: "" | "/s"): string | null {
  const m = path.match(prefix ? /^\/s\/([^/]+)\/?$/ : /^\/([^/]+)\/?$/);
  if (!m) return null;
  let code: string;
  try {
    code = decodeURIComponent(m[1] ?? "").toLowerCase();
  } catch {
    return null;
  }
  return /^[a-z0-9][a-z0-9-]{0,62}$/.test(code) ? code : null;
}

/** Answers a shortlink request; null when the path is not a shortlink (only on the main site). */
export async function shortLinkResponse(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  const onShortHost = SHORT_HOSTS.includes(url.hostname);
  if (request.method !== "GET" && request.method !== "HEAD")
    return onShortHost ? new Response(null, { status: 405 }) : null;

  if (onShortHost) {
    if (url.pathname === "/" || url.pathname === "") return redirect(`${MAIN}/`);
    if (url.pathname === "/robots.txt")
      return new Response("User-agent: *\nDisallow: /\n", {
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    // Invitations: random codes only, the login link itself is made on the main domain.
    const invite = url.pathname.match(/^\/u\/([a-z0-9]{8,32})\/?$/i);
    if (invite?.[1]) return redirect(`${MAIN}/uitnodiging/${invite[1].toLowerCase()}`);
  }

  const code = codeFromPath(url.pathname, onShortHost ? "" : "/s");
  if (!code) return onShortHost ? redirect(`${MAIN}/`) : null;
  return (await followLink(request, code)) ?? redirect(`${MAIN}/`);
}

/**
 * gold-estates.com/<code> or /u/<invitation> that gave a 404: the shortlink, else null (the 404
 * stays). Only GET, only one path segment.
 */
export async function shortLinkForNotFound(request: Request): Promise<Response | null> {
  if (request.method !== "GET") return null;
  const path = new URL(request.url).pathname;
  const invite = path.match(/^\/u\/([a-z0-9]{8,32})\/?$/i);
  if (invite?.[1]) return redirect(`${MAIN}/uitnodiging/${invite[1].toLowerCase()}`);
  const code = codeFromPath(path, "");
  return code ? followLink(request, code) : null;
}

/** Redirect to the link's target and record the click; null for an unknown or inactive code. */
async function followLink(request: Request, code: string): Promise<Response | null> {
  let link: LinkRow | null = null;
  try {
    link = await findLink(code);
  } catch (err) {
    console.error("[shortlink]", err instanceof Error ? err.message : err);
  }
  if (!link || !link.active) return null;

  if (link.expires_at && Date.parse(link.expires_at) < Date.now())
    return redirect(link.expired_url || `${MAIN}/`);

  const ua = request.headers.get("user-agent") ?? "";
  const country = (request.headers.get("cf-ipcountry") ?? "").toUpperCase();
  const row = {
    link_id: link.id,
    country: /^[A-Z]{2}$/.test(country) && country !== "XX" && country !== "T1" ? country : null,
    device: device(ua),
    referrer_host: referrerHost(request),
    language: language(request),
    via_qr: new URL(request.url).searchParams.get("qr") === "1",
    is_bot: !ua || BOT.test(ua) || request.method === "HEAD",
  };
  runInBackground("shortlink click", async () => {
    const db = await admin();
    const { error } = await db.from("short_link_clicks").insert(row);
    if (error) throw new Error(error.message);
  });

  return redirect(link.add_utm ? withUtm(link.target_url, code, link) : link.target_url);
}
