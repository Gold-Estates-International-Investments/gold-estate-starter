/**
 * Our own traffic figures (db/pms/069): every request is counted in memory per 5 minutes, by
 * kind (people, Google, other bots) and section of the site (first word of the address), with
 * slow answers (over 3 s), errors (5xx) and the total time. About once a minute the counters
 * go to the database in one call. Nothing personal: no IP addresses, no full addresses.
 * Never delays a visitor by more than a moment and never breaks a page.
 */
import { isBot } from "./language-choice";

type Kind = "mens" | "google" | "bot";
interface Counter {
  bucket: string;
  kind: Kind;
  section: string;
  hits: number;
  slow: number;
  errors: number;
  ms: number;
}

const counters = new Map<string, Counter>();
/** Visits by people through a social post link (utm_campaign "sp-…", db/pms/074). */
const campaigns = new Map<string, number>();
let lastFlush = Date.now();
let flushing = false;
const FLUSH_MS = 60_000;
const MAX_KEYS = 2_000;

const GOOGLE = /googlebot|google-inspectiontool|googleother|storebot-google|adsbot-google/i;
const LANGS = /^(nl|nl-be|fr|fr-be|en|es|de|pl)$/;

function kindOf(userAgent: string | null): Kind {
  if (userAgent && GOOGLE.test(userAgent)) return "google";
  if (isBot(userAgent)) return "bot";
  // Browsers all say "Mozilla/"; tools and scripts (curl, python, headless browsers) do not.
  if (
    !/^Mozilla\//.test(userAgent ?? "") ||
    /bot|crawl|spider|headless|curl|wget|python|scrapy|http-client|monitor/i.test(userAgent ?? "")
  )
    return "bot";
  return "mens";
}

/** "home", "aanbod", "regios", "pms-admin", "api", … (first word after the language). */
function sectionOf(pathname: string): string {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] && LANGS.test(parts[0])) parts.shift();
  const word = (parts[0] ?? "home")
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "")
    .slice(0, 30);
  return word || "home";
}

function bucketOf(now: number) {
  return new Date(Math.floor(now / 300_000) * 300_000).toISOString();
}

/** Counts one answered request. */
export function countRequest(request: Request, status: number, ms: number) {
  try {
    const url = new URL(request.url);
    if (/^\/(assets|_build|@|favicon)/.test(url.pathname)) return;
    if (/\.[a-z0-9]{2,5}$/i.test(url.pathname) && !url.pathname.endsWith(".xml")) return;
    const c: Omit<Counter, "hits" | "slow" | "errors" | "ms"> = {
      bucket: bucketOf(Date.now()),
      kind: kindOf(request.headers.get("user-agent")),
      // Unknown addresses (bots trying paths) all count as one section.
      section: status === 404 ? "niet-gevonden" : sectionOf(url.pathname),
    };
    const camp = url.searchParams.get("utm_campaign") ?? "";
    if (c.kind === "mens" && /^sp-[a-z0-9-]{4,70}$/.test(camp) && campaigns.size < 500)
      campaigns.set(camp, (campaigns.get(camp) ?? 0) + 1);
    const key = `${c.bucket}|${c.kind}|${c.section}`;
    let row = counters.get(key);
    if (!row) {
      if (counters.size >= MAX_KEYS) return;
      row = { ...c, hits: 0, slow: 0, errors: 0, ms: 0 };
      counters.set(key, row);
    }
    row.hits += 1;
    row.ms += Math.round(ms);
    if (ms > 3_000) row.slow += 1;
    if (status >= 500) row.errors += 1;
  } catch {
    // Counting never breaks a page.
  }
}

/** Sends the counters (about once a minute); waits at most 1 second. */
export async function flushTraffic(ctx: unknown) {
  if (
    flushing ||
    Date.now() - lastFlush < FLUSH_MS ||
    (counters.size === 0 && campaigns.size === 0)
  )
    return;
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!url || !key) return;
  flushing = true;
  lastFlush = Date.now();
  const rows = [...counters.values()];
  counters.clear();
  const clicks = [...campaigns.entries()].map(([campaign, n]) => ({ campaign, clicks: n }));
  campaigns.clear();
  const clickTask = !clicks.length
    ? Promise.resolve()
    : fetch(`${url}/rest/v1/rpc/social_click_add`, {
        method: "POST",
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ _rows: clicks }),
        signal: AbortSignal.timeout(5_000),
      })
        .then(() => undefined)
        .catch(() => undefined);
  const task = fetch(`${url}/rest/v1/rpc/traffic_add`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ _rows: rows }),
    signal: AbortSignal.timeout(5_000),
  })
    .then((res) => {
      if (!res.ok && res.status !== 404) throw new Error(String(res.status)); // 404: before 069
    })
    .catch(() => {
      // Database busy: keep the counts for the next try (within the limit).
      for (const r of rows) {
        const k = `${r.bucket}|${r.kind}|${r.section}`;
        const cur = counters.get(k);
        if (cur) {
          cur.hits += r.hits;
          cur.slow += r.slow;
          cur.errors += r.errors;
          cur.ms += r.ms;
        } else if (counters.size < MAX_KEYS) counters.set(k, r);
      }
    })
    .finally(() => {
      flushing = false;
    });
  const waitUntil = (ctx as { waitUntil?: (p: Promise<unknown>) => void } | null)?.waitUntil;
  const both = Promise.all([task, clickTask]);
  if (typeof waitUntil === "function") waitUntil.call(ctx, both);
  else await Promise.race([both, new Promise((r) => setTimeout(r, 1_000))]);
}
