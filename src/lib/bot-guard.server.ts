/**
 * Server-only protection for the website forms (contact and viewing requests). Layers:
 * 1. honeypot (checked by the caller), 2. minimum fill-in time, 3. link spam: these three stop
 * a request (silently). 4. Cloudflare Turnstile and 5. the limit per visitor
 * (db/pms/015_form_rate_limit.sql) never stop a person: the request is accepted and labelled
 * ("niet bevestigd", "limiet bereikt") so staff can review it in PMS → Aanvragen.
 *
 * Secrets are read at call time (Worker runtime): TURNSTILE_SECRET_KEY. Without it the
 * Turnstile check is skipped (logged), so the forms keep working until the keys are set.
 */
import { getRequest } from "@tanstack/react-start/server";

export type GuardResult =
  | {
      ok: true;
      verified: boolean | null;
      /** Over the abuse limit: accepted and stored, labelled "limiet bereikt", never sent on. */
      limited: boolean;
    }
  | { ok: false; reason: "bot" | "spam"; silent: true };

/** Faster than this from opening the form to sending it is not a person. */
const MIN_FILL_MS = 2500;
/**
 * Per visitor (IP), only a safety net against abuse: a buyer who asks about many homes must
 * never be stopped. Over the limit the request is still accepted and stored for review.
 */
const LIMITS = [
  { minutes: 10, max: 20 },
  { minutes: 24 * 60, max: 50 },
];
/** Cloudflare could not confirm a person (ad blocker, company network): accepted and
 *  labelled; only a clear pattern counts as abuse. */
const LIMITS_UNVERIFIED = [
  { minutes: 10, max: 10 },
  { minutes: 24 * 60, max: 50 },
];

function clientIp(): string {
  const h = getRequest()?.headers;
  return (
    h?.get("cf-connecting-ip") ??
    h?.get("x-real-ip") ??
    h?.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}

async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function verifyTurnstile(token: string | undefined, ip: string): Promise<boolean | null> {
  const secret = process.env["TURNSTILE_SECRET_KEY"];
  if (!secret) {
    console.warn("bot-guard: TURNSTILE_SECRET_KEY not set, Turnstile check skipped");
    return null;
  }
  if (!token) return false;
  try {
    const body = new FormData();
    body.append("secret", secret);
    body.append("response", token);
    if (ip !== "unknown") body.append("remoteip", ip);
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body,
      // Normally ±100 ms; a slow Cloudflare never holds up the visitor (counts as unchecked).
      signal: AbortSignal.timeout(2500),
    });
    const data = (await res.json()) as { success?: boolean; "error-codes"?: string[] };
    if (!data.success) console.warn("bot-guard: Turnstile refused", data["error-codes"]);
    return data.success === true;
  } catch (err) {
    // Cloudflare unreachable: do not lock real visitors out; the other layers still apply.
    console.error("bot-guard: Turnstile verify failed", err);
    return null;
  }
}

async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

/** When this visitor sent forms in the last day (newest first), in one query. */
async function recentSubmissions(ipHash: string): Promise<number[]> {
  try {
    const client = await db();
    const since = new Date(Date.now() - 24 * 3600_000).toISOString();
    const { data, error } = await client
      .from("form_submissions")
      .select("created_at")
      .eq("ip_hash", ipHash)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(Math.max(...[...LIMITS, ...LIMITS_UNVERIFIED].map((l) => l.max)));
    if (error) throw error;
    return ((data ?? []) as Array<{ created_at: string }>).map((r) => Date.parse(r.created_at));
  } catch (err) {
    // Table missing (before 015) or database hiccup: allow, the other layers still apply.
    console.error("bot-guard: rate limit check failed", err);
    return [];
  }
}

/** True when these submissions reach one of the limits. */
function overLimit(times: number[], limits: typeof LIMITS): boolean {
  const now = Date.now();
  return limits.some((l) => times.filter((t) => t >= now - l.minutes * 60_000).length >= l.max);
}

export type BlockLayer = "honeypot" | "too_fast" | "links" | "rate";

async function visitorHash() {
  return sha256(`${process.env["TURNSTILE_SECRET_KEY"] ?? "ge"}:${clientIp()}`);
}

/** Records a stopped submission for PMS → Aanvragen & beveiliging (db/pms/024). Never throws. */
export async function recordBlock(form: string, layer: BlockLayer, ipHash?: string) {
  try {
    const client = await db();
    const { error } = await client
      .from("form_blocks")
      .insert({ form: form.slice(0, 40), layer, ip_hash: ipHash ?? (await visitorHash()) });
    if (error) throw error;
  } catch (err) {
    // Table missing (before 024): the protection itself still works.
    console.error("bot-guard: could not record block", err);
  }
}

/** The visitor's hash for a counter of its own (the chat), apart from the forms. */
export async function visitorKey(counter: string) {
  return sha256(`${counter}:${await visitorHash()}`);
}

/** Turnstile alone: true = a person, false = not confirmed, null = could not be checked. */
export async function checkVisitor(token: string | undefined) {
  return verifyTurnstile(token, clientIp());
}

async function remember(form: string, ipHash: string) {
  try {
    const client = await db();
    await client.from("form_submissions").insert({ form, ip_hash: ipHash });
  } catch (err) {
    console.error("bot-guard: could not record submission", err);
  }
}

/**
 * Checks a submission before it reaches the CRM. Call after the honeypot check. Only the
 * three checks that never hinder a person stop a request (silently): too fast, link spam
 * (and the honeypot, in the caller). Everything else is accepted.
 */
export async function guardSubmission(input: {
  form: string;
  token?: string | undefined;
  elapsedMs?: number | undefined;
  text: string;
}): Promise<GuardResult> {
  const { runInBackground } = await import("./background.server");
  // Bots fill in and send instantly. Pretend it worked so they do not adapt.
  if (input.elapsedMs != null && input.elapsedMs < MIN_FILL_MS) {
    runInBackground("record block", () => recordBlock(input.form, "too_fast"));
    return { ok: false, reason: "bot", silent: true };
  }
  // Link spam: a real enquiry rarely contains more than two *external* links.
  // Links to this site's own domains (and relative paths) don't count, so
  // viewing/favourites requests that list the site's own properties pass;
  // external-link protection stays exactly as strict as before.
  const OWN_DOMAINS = ["gold-estates.com", "gold-estate-starter.vibepreview.app"];
  const allLinks = input.text.match(/https?:\/\/[^\s/]+|www\.[^\s/]+/gi) ?? [];
  const reqHost = ((getRequest()?.headers?.get("host") ?? "").split(":")[0] ?? "").toLowerCase();
  const ownHosts = [...OWN_DOMAINS, reqHost].filter(Boolean);
  const externalLinks = allLinks.filter((link) => {
    let host = link.replace(/^https?:\/\//i, "").replace(/^www\./i, "");
    host = (host.split(/[/:]/)[0] ?? "").toLowerCase();
    if (!host) return true; // non-link fragment; do not count
    host = host.toLowerCase();
    return !ownHosts.some((d) => host === d || host.endsWith(`.${d}`));
  });
  if (externalLinks.length > 2) {
    runInBackground("record block", () => recordBlock(input.form, "links"));
    return { ok: false, reason: "spam", silent: true };
  }
  const ip = clientIp();
  const ipHash = await visitorHash();
  // No confirmation (ad blocker, company network, Cloudflare down) is not proof of a bot:
  // a real person must never be turned away. Turnstile and the count run side by side.
  const [human, times] = await Promise.all([
    verifyTurnstile(input.token, ip),
    recentSubmissions(ipHash),
  ]);
  const limited = overLimit(times, human === false ? LIMITS_UNVERIFIED : LIMITS);
  // Counted after the answer: the visitor does not wait for it.
  runInBackground("record submission", async () => {
    await remember(input.form, ipHash);
    if (limited) await recordBlock(input.form, "rate", ipHash);
  });
  return { ok: true, verified: human, limited };
}
