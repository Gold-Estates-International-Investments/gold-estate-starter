/**
 * Shared helpers for the "SEO data" task (scripts/seo-data/run.mjs, db/pms/092). No packages:
 * Node 22's fetch and crypto only.
 *
 * Env: SITE_URL (where the PMS lives: gold-estates.com or the preview), IMPORT_TOKEN,
 * GOOGLE_SERVICE_ACCOUNT_JSON, and per source its own key (see run.mjs).
 */
import { createSign } from "node:crypto";

export const env = process.env;
export const SITE_URL = (env.SITE_URL ?? "").replace(/\/$/, "");
/** The public site: submissions and checks are always about gold-estates.com itself. */
export const PUBLIC_URL = "https://gold-estates.com";
export const GSC_PROPERTY = env.GSC_SITE || "sc-domain:gold-estates.com";
/** True when the data goes to the live PMS (a run on the preview never submits anything). */
export const IS_PROD = !/vibepreview|localhost/.test(SITE_URL);
/** IndexNow key: public by design, also in public/<key>.txt. */
export const INDEXNOW_KEY = "d13a24da13faf3b79b26a5a653184936";
/** At most this many items per source (a small test run sets LIMIT=3). */
export const LIMIT = Number(env.LIMIT || 0) || null;
export const RUN_URL =
  env.GITHUB_RUN_ID && env.GITHUB_REPOSITORY
    ? `${env.GITHUB_SERVER_URL || "https://github.com"}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`
    : null;

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const day = (offset = 0) => new Date(Date.now() - offset * 864e5).toISOString().slice(0, 10);

/** POST to /api/pms/import, 3 attempts. */
export async function api(body) {
  if (!SITE_URL || (env.IMPORT_TOKEN ?? "").length < 24)
    throw new Error("SITE_URL and IMPORT_TOKEN are required.");
  let last = "";
  for (let i = 0; i < 3; i++) {
    const res = await fetch(`${SITE_URL}/api/pms/import`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.IMPORT_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch((e) => ({ ok: false, status: 0, text: async () => String(e) }));
    const text = await res.text();
    if (res.ok) return JSON.parse(text);
    last = `${res.status} ${text.slice(0, 300)}`;
    // A 400 is a wrong request (or the site was not published yet): retrying does not help.
    if (res.status === 400 || res.status === 401) break;
    // A database statement timeout means the database is busy with another night task
    // (28 Dec 2026: seo_actions_build failed 3 times in 15 s at 01:23, fine at 10:30): wait longer.
    await sleep(/statement timeout/i.test(text) ? 60000 * (i + 1) : 5000 * (i + 1));
  }
  throw new Error(`${body.action} failed: ${last}`);
}

/** fetch with a timeout and retries on 429 / 5xx / network errors. Returns the Response. */
export async function http(url, opts = {}, { tries = 3, timeout = 60_000 } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(timeout) });
      if (res.status !== 429 && res.status < 500) return res;
      last = new Error(`${res.status} ${(await res.text()).slice(0, 200)}`);
    } catch (e) {
      last = e;
    }
    await sleep(3000 * 2 ** i);
  }
  throw last;
}

export async function json(url, opts = {}, retry) {
  const res = await http(url, opts, retry);
  const text = await res.text();
  if (!res.ok) throw new Error(`${res.status} ${url.split("?")[0]}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}

const b64url = (b) => Buffer.from(b).toString("base64url");
const tokens = new Map();

/** OAuth token for the Google service account (JWT bearer flow, RS256). */
export async function googleToken(scope) {
  const hit = tokens.get(scope);
  if (hit && hit.until > Date.now() + 60_000) return hit.token;
  const raw = env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON is not set");
  const sa = JSON.parse(raw);
  const now = Math.floor(Date.now() / 1000);
  const aud = sa.token_uri ?? "https://oauth2.googleapis.com/token";
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(
    JSON.stringify({ iss: sa.client_email, scope, aud, iat: now, exp: now + 3600 }),
  );
  const sig = createSign("RSA-SHA256").update(`${head}.${claim}`).sign(sa.private_key);
  const res = await http(aud, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${head}.${claim}.${b64url(sig)}`,
    }),
  });
  const body = await res.json();
  if (!body.access_token)
    throw new Error(
      `Google login failed: ${body.error ?? res.status} ${body.error_description ?? ""}`,
    );
  tokens.set(scope, {
    token: body.access_token,
    until: Date.now() + (body.expires_in ?? 3600) * 1000,
  });
  return body.access_token;
}

export const SCOPE = {
  gscRead: "https://www.googleapis.com/auth/webmasters.readonly",
  /** Search Console with write rights: only used to (re)submit sitemaps. */
  gscWrite: "https://www.googleapis.com/auth/webmasters",
  ga4: "https://www.googleapis.com/auth/analytics.readonly",
};

let sitemapCache = null;

/** Every <url> of the public sitemaps: [{ url, lastmod }]. Fetched once per run. */
export async function sitemapUrls() {
  if (sitemapCache) return sitemapCache;
  const get = async (u) => {
    const res = await http(u, { headers: { "user-agent": "GoldEstatesSEOData/1.0" } });
    if (!res.ok) throw new Error(`${res.status} ${u}`);
    return res.text();
  };
  const index = await get(`${PUBLIC_URL}/sitemap.xml`);
  const files = [...index.matchAll(/<sitemap>\s*<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
  const out = new Map();
  for (const f of files.length ? files : [`${PUBLIC_URL}/sitemap.xml`]) {
    const xml = await get(f.replace(/&amp;/g, "&"));
    for (const m of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
      const loc = /<loc>([^<]+)<\/loc>/.exec(m[1])?.[1]?.trim().replace(/&amp;/g, "&");
      const lastmod = /<lastmod>([^<]+)<\/lastmod>/.exec(m[1])?.[1]?.trim() ?? null;
      if (loc) out.set(loc, { url: loc, lastmod: lastmod ? lastmod.slice(0, 10) : null });
    }
  }
  sitemapCache = { files, urls: [...out.values()] };
  return sitemapCache;
}

let synced = false;

/** Sends the sitemap URLs to the PMS (seo_urls), once per run. Returns them. */
export async function syncUrls() {
  const { urls } = await sitemapUrls();
  if (!synced) {
    for (let i = 0; i < urls.length; i += 2000)
      await api({ action: "seo_urls_sync", urls: urls.slice(i, i + 2000) });
    synced = true;
  }
  return urls;
}

/** Runs fn over items with at most n at a time. */
export async function pool(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}

/** Saves fact rows in parts of 2,000 (the first part may clear the period). */
export async function saveFacts(source, rows, replace) {
  let saved = 0;
  if (!rows.length && replace) {
    await api({ action: "seo_facts_save", source, rows: [], replace });
    return 0;
  }
  for (let i = 0; i < rows.length; i += 2000) {
    const r = await api({
      action: "seo_facts_save",
      source,
      rows: rows.slice(i, i + 2000),
      ...(i === 0 && replace ? { replace } : {}),
    });
    saved += r.saved;
  }
  return saved;
}

export const num = (x) => {
  const n = Number(x);
  return Number.isFinite(n) ? n : 0;
};
