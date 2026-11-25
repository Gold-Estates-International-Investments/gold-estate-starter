/**
 * Server-only protection for the website forms (contact and viewing requests). Layers:
 * 1. honeypot (checked by the caller), 2. minimum fill-in time, 3. Cloudflare Turnstile,
 * 4. rate limit per visitor (db/pms/015_form_rate_limit.sql), 5. link spam.
 *
 * Secrets are read at call time (Worker runtime): TURNSTILE_SECRET_KEY. Without it the
 * Turnstile check is skipped (logged), so the forms keep working until the keys are set.
 */
import { getRequest } from "@tanstack/react-start/server";

export type GuardResult =
  | { ok: true; verified: boolean | null }
  | { ok: false; reason: "bot" | "rate" | "spam"; silent?: boolean };

/** Faster than this from opening the form to sending it is not a person. */
const MIN_FILL_MS = 2500;
/** Per visitor (IP): at most this many accepted submissions… */
const LIMITS = [
  { minutes: 10, max: 5 },
  { minutes: 24 * 60, max: 20 },
];
/** …and stricter when Cloudflare could not confirm a person (still accepted: no friction). */
const LIMITS_UNVERIFIED = [
  { minutes: 60, max: 2 },
  { minutes: 24 * 60, max: 5 },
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

/** True when this visitor already sent too many forms recently. */
async function overLimit(ipHash: string, limits = LIMITS): Promise<boolean> {
  try {
    const client = await db();
    for (const l of limits) {
      const since = new Date(Date.now() - l.minutes * 60_000).toISOString();
      const { count, error } = await client
        .from("form_submissions")
        .select("id", { count: "exact", head: true })
        .eq("ip_hash", ipHash)
        .gte("created_at", since);
      if (error) throw error;
      if ((count ?? 0) >= l.max) return true;
    }
    return false;
  } catch (err) {
    // Table missing (before 015) or database hiccup: allow, the other layers still apply.
    console.error("bot-guard: rate limit check failed", err);
    return false;
  }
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

async function remember(form: string, ipHash: string) {
  try {
    const client = await db();
    await client.from("form_submissions").insert({ form, ip_hash: ipHash });
  } catch (err) {
    console.error("bot-guard: could not record submission", err);
  }
}

/** Checks a submission before it reaches the CRM. Call after the honeypot check. */
export async function guardSubmission(input: {
  form: string;
  token?: string | undefined;
  elapsedMs?: number | undefined;
  text: string;
}): Promise<GuardResult> {
  // Bots fill in and send instantly. Pretend it worked so they do not adapt.
  if (input.elapsedMs != null && input.elapsedMs < MIN_FILL_MS) {
    await recordBlock(input.form, "too_fast");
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
    await recordBlock(input.form, "links");
    return { ok: false, reason: "spam", silent: true };
  }
  const ip = clientIp();
  // No confirmation (ad blocker, company network, Cloudflare down) is not proof of a bot:
  // a real person must never be turned away. Accept, but with a stricter limit and a tag.
  const human = await verifyTurnstile(input.token, ip);

  const ipHash = await visitorHash();
  if (await overLimit(ipHash, human === false ? LIMITS_UNVERIFIED : LIMITS)) {
    await recordBlock(input.form, "rate", ipHash);
    return { ok: false, reason: "rate" };
  }
  await remember(input.form, ipHash);
  return { ok: true, verified: human };
}
