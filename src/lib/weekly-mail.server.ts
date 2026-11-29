/**
 * Weekly property mails (db/pms/046_mail.sql) and the mail log.
 *
 * - subscribe(): everyone who sends a form. Their interests (homes looked at, searches,
 *   favourites: src/lib/interest.ts) form a profile. Someone who unsubscribed before gets one
 *   "welcome back" mail with a link to the preferences page instead (at most once a month).
 * - Preferences page (/api/mail/preferences): email / WhatsApp, country, regions, types,
 *   budget, bedrooms. Stated preferences come first when homes are picked, behaviour second.
 * - runWeekly(): once a day (GitHub Action "Weekly property mails"). Sends to subscribers whose
 *   next_send_at has passed, oldest first, up to the daily limit; then sets the next date 6–8
 *   days later at random, so the day moves through the week. 3–6 homes per mail (random), new
 *   ones first, otherwise similar, never a home twice.
 * - Limits (Resend): MAIL_DAILY_LIMIT (default 90, all mails of the day together, so the
 *   favourites mail keeps room under Resend's 100/day) and MAIL_MONTHLY_LIMIT (default 2900).
 * - applyResendEvent(): Resend webhook → status in mail_log; a hard bounce or a spam complaint
 *   unsubscribes the person for good.
 */
import { dictionaries, getLocale, propertyPath, type Locale } from "@/i18n";
import type { Listing, PropertyType } from "@/data/gold-estates";
import { renderListMail, renderNoticeMail, sendMail, type MailItem } from "./mail.server";
import { searchListings } from "./listings.server";

import { siteUrl as SITE } from "./site-url.server";
import { originalPhoto } from "./photo";
const DAILY = () => Number(process.env["MAIL_DAILY_LIMIT"] ?? 90) || 90;
const MONTHLY = () => Number(process.env["MAIL_MONTHLY_LIMIT"] ?? 2900) || 2900;

async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

/** What the browser remembered about the visitor (src/lib/interest.ts). */
export interface InterestSnapshot {
  views?: Array<{
    ref?: string;
    c?: "es" | "ae";
    region?: string;
    type?: string;
    price?: number;
    beds?: number;
  }>;
  searches?: Array<{ scope?: string; region?: string; type?: string; beds?: number; max?: number }>;
}

/** What the visitor told us on the preferences page. */
export interface Prefs {
  country?: "es" | "ae";
  regions?: string[];
  /** Towns from a property alert in a blog article (db/pms/079). */
  towns?: string[];
  types?: PropertyType[];
  max?: number;
  beds?: number;
}

const pickOne = <T>(a: T[] | undefined) =>
  a?.length ? a[Math.floor(Math.random() * a.length)] : undefined;

interface Profile {
  countries: Record<string, number>;
  regions: Record<string, number>;
  types: Record<string, number>;
  beds: number[];
  prices: number[];
  refs: string[];
}

const empty = (): Profile => ({
  countries: {},
  regions: {},
  types: {},
  beds: [],
  prices: [],
  refs: [],
});
const bump = (o: Record<string, number>, k?: string, n = 1) => {
  if (k) o[k] = (o[k] ?? 0) + n;
};

/** Adds what someone looked at, searched for and saved to their profile (last 60 items kept). */
export function mergeProfile(old: Partial<Profile> | null, snap: InterestSnapshot): Profile {
  const p: Profile = { ...empty(), ...(old ?? {}) } as Profile;
  for (const v of snap.views ?? []) {
    bump(p.countries, v.c);
    bump(p.regions, v.region);
    bump(p.types, v.type);
    if (v.beds) p.beds.push(v.beds);
    if (v.price) p.prices.push(v.price);
    if (v.ref) p.refs.push(v.ref);
  }
  for (const s of snap.searches ?? []) {
    // A search says more about what someone wants than a single look: count it double.
    if (s.scope === "es" || s.scope === "ae") bump(p.countries, s.scope, 2);
    bump(p.regions, s.region, 2);
    bump(p.types, s.type, 2);
    if (s.beds) p.beds.push(s.beds);
    if (s.max) p.prices.push(s.max * 0.85);
  }
  p.beds = p.beds.slice(-60);
  p.prices = p.prices.slice(-60);
  p.refs = [...new Set(p.refs)].slice(-60);
  return p;
}

const top = (o: Record<string, number>) =>
  Object.entries(o).sort((a, b) => b[1] - a[1])[0] as [string, number] | undefined;
const total = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

/** The search for this profile, from strict to broad. */
function behaviourQueries(p: Profile) {
  const country = top(p.countries);
  const both = (p.countries["es"] ?? 0) > 0 && (p.countries["ae"] ?? 0) > 0;
  const scope = both ? undefined : (country?.[0] as "es" | "ae" | undefined);
  const region = top(p.regions);
  const type = top(p.types);
  const beds = p.beds.length ? Math.max(1, Math.min(...p.beds)) : undefined;
  // The latest prices count: what someone looks at now says more than what they looked at months ago.
  const recent = p.prices.slice(-15);
  const max = recent.length ? Math.round(Math.max(...recent) * 1.25) : undefined;
  const strict = {
    country: scope,
    region: region && region[1] >= 2 ? region[0] : undefined,
    type:
      type && type[1] / Math.max(1, total(p.types)) >= 0.4 ? (type[0] as PropertyType) : undefined,
    beds,
    max,
  };
  return [
    strict,
    { ...strict, region: undefined },
    { ...strict, region: undefined, type: undefined },
    {
      country: scope,
      region: undefined,
      type: undefined,
      beds: undefined,
      max: max ? Math.round(max * 1.3) : undefined,
    },
    // Last resort within their country: anything.
    { country: scope, region: undefined, type: undefined, beds: undefined, max: undefined },
  ];
}

/**
 * Stated preferences first (one of their regions and types at random, so the weeks vary),
 * then their behaviour on the site.
 */
function queriesFor(p: Profile, prefs: Prefs = {}) {
  const behaviour = behaviourQueries(p);
  const has =
    prefs.country ||
    prefs.regions?.length ||
    prefs.towns?.length ||
    prefs.types?.length ||
    prefs.max ||
    prefs.beds;
  if (!has) return behaviour;
  const base = behaviour[0]!;
  const stated = {
    country: prefs.country ?? base.country,
    region: pickOne(prefs.regions) ?? base.region,
    type: pickOne(prefs.types) ?? base.type,
    beds: prefs.beds ?? base.beds,
    max: prefs.max ?? base.max,
  };
  // A town from their property alert first (that town, or the nearest towns with homes).
  const town = pickOne(prefs.towns);
  return [
    ...(town ? [{ ...stated, region: undefined, text: town }] : []),
    stated,
    { ...stated, region: prefs.regions?.length ? pickOne(prefs.regions) : undefined },
    { ...stated, type: undefined },
    // Within the stated country and budget, whatever the behaviour says.
    ...behaviour.map((q) => ({
      ...q,
      country: prefs.country ?? q.country,
      max: prefs.max ?? q.max,
    })),
  ];
}

/**
 * 3–6 homes (random), best matches first with a little variety. There is always a mail:
 * first only homes new to this person, then (all new ones used up) also homes mailed or viewed
 * before, and as the very last step homes from the other country.
 */
async function pickHomes(
  p: Profile,
  locale: Locale,
  alreadySent: Set<string>,
  prefs: Prefs = {},
): Promise<Listing[]> {
  const want = 3 + Math.floor(Math.random() * 4);
  const chosen: Listing[] = [];
  const taken = new Set<string>();
  const fill = async (queries: ReturnType<typeof queriesFor>, skip: Set<string>) => {
    for (const q of queries) {
      if (chosen.length >= want) return;
      const page = await searchListings({
        locale,
        ...(q.country ? { country: q.country } : {}),
        region: q.region,
        ...("text" in q && q.text ? { text: q.text } : {}),
        type: q.type,
        beds: q.beds,
        max: q.max,
        sort: "match",
        page: 1,
        pageSize: 40,
      } as Parameters<typeof searchListings>[0]);
      const fresh = page.items.filter(
        (l) => l.pid && l.price > 0 && !skip.has(l.id) && !taken.has(l.id),
      );
      // Shuffle the best twelve a little, so two weeks never look the same.
      const head = fresh.slice(0, 12).sort(() => Math.random() - 0.5);
      for (const l of [...head, ...fresh.slice(12)]) {
        if (chosen.length >= want) return;
        chosen.push(l);
        taken.add(l.id);
      }
    }
  };
  const queries = queriesFor(p, prefs);
  await fill(queries, new Set([...alreadySent, ...p.refs]));
  await fill(queries, new Set());
  await fill(
    [{ country: undefined, region: undefined, type: undefined, beds: undefined, max: undefined }],
    new Set(),
  );
  return chosen;
}

function mailItems(list: Listing[], locale: Locale, visitor: string): MailItem[] {
  const t = dictionaries[locale];
  const money = new Intl.NumberFormat(getLocale(locale).intl, {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  });
  return list.map((l) => ({
    title: l.title,
    url: `${SITE()}${propertyPath(locale, l.id, l.title)}?utm_source=weekly-mail&utm_medium=email&utm_campaign=weekly&gv=${visitor}`,
    // Mail programs (Outlook) do not all show WebP: the original photo, not the ready-made one.
    image: /^https?:\/\//.test(l.img) ? originalPhoto(l.img) : l.img ? `${SITE()}${l.img}` : "",
    price: l.price ? money.format(l.price) : "",
    place: [l.town, l.region].filter(Boolean).join(" · "),
    facts: [l.beds ? `${l.beds} ${t.detail.bedrooms.toLowerCase()}` : "", l.m2 ? `${l.m2} m²` : ""]
      .filter(Boolean)
      .join(" · "),
  }));
}

/** Writes one mail to the log (PMS → E-mail). Never throws. */
export async function logMail(row: {
  kind: string;
  to: string;
  subject: string;
  resendId?: string | undefined;
  error?: string | undefined;
  subscriberId?: number | null;
  refs?: string[];
  trackKey?: string;
  provider?: "resend" | "acumbamail";
  queued?: boolean;
}): Promise<number | null> {
  try {
    const client = await db();
    const ins = await client
      .from("mail_log")
      .insert({
        ...(row.provider && row.provider !== "resend" ? { provider: row.provider } : {}),
        kind: row.kind,
        to_email: row.to,
        subject: row.subject,
        resend_id: row.resendId ?? null,
        status: row.queued ? "queued" : row.resendId ? "sent" : "failed",
        error: row.error ?? null,
        subscriber_id: row.subscriberId ?? null,
        property_refs: row.refs ?? [],
        ...(row.trackKey ? { track_key: row.trackKey } : {}),
      })
      .select("id")
      .single();
    return (ins.data as { id: number } | null)?.id ?? null;
  } catch (err) {
    console.error("mail log failed", err);
    return null;
  }
}

const days = (n: number) => new Date(Date.now() + n * 864e5).toISOString();
const nextDate = () => days(6 + Math.random() * 2);

const prefsUrl = (token: string) => `${SITE()}/api/mail/preferences?t=${token}`;

/** Everyone who sends a form: add them (or update their profile and language). */
export async function subscribe(input: {
  email: string;
  firstName?: string | undefined;
  lastName?: string | undefined;
  phone?: string | undefined;
  country?: string | undefined;
  locale: string;
  source: string;
  snapshot: InterestSnapshot;
}): Promise<{ token: string; visitorId: string } | null> {
  try {
    const client = await db();
    const email = input.email.trim().toLowerCase();
    const found = await client
      .from("mail_subscribers")
      .select("id, profile, unsubscribed_at, welcome_sent_at, token, visitor_id")
      .eq("email", email)
      .maybeSingle();
    const old = found.data as {
      id: number;
      profile: Profile | null;
      unsubscribed_at: string | null;
      welcome_sent_at: string | null;
      token: string;
      visitor_id: string;
    } | null;
    const profile = mergeProfile(old?.profile ?? null, input.snapshot);
    const now = new Date().toISOString();
    const contact = {
      first_name: input.firstName ?? null,
      last_name: input.lastName ?? null,
      ...(input.phone ? { phone: input.phone } : {}),
      ...(input.country && /^[A-Z]{2}$/.test(input.country) ? { country: input.country } : {}),
      locale: input.locale,
      profile,
      updated_at: now,
    };
    if (old?.unsubscribed_at) {
      // Unsubscribed before, now a new request: one mail that lets them choose again (email,
      // WhatsApp, what they look for). At most once a month; nothing else until they choose.
      const recent =
        old.welcome_sent_at && Date.now() - Date.parse(old.welcome_sent_at) < 30 * 864e5;
      await client.from("mail_subscribers").update(contact).eq("id", old.id);
      if (!recent) {
        const code = (input.locale in dictionaries ? input.locale : "en") as Locale;
        const m = dictionaries[code].mail;
        const mail = renderNoticeMail({
          locale: code,
          firstName: input.firstName ?? "",
          subject: m.welcomeSubject,
          text: m.welcomeText,
          button: { url: prefsUrl(old.token), text: m.welcomeButton },
        });
        const trackKey = crypto.randomUUID();
        const r = await sendMail({
          to: email,
          ...mail,
          bcc: false,
          track: { key: trackKey, site: SITE() },
        });
        await logMail({
          trackKey,
          kind: "welcome-back",
          to: email,
          subject: mail.subject,
          resendId: r.id,
          error: r.error,
          subscriberId: old.id,
        });
        if (r.sent)
          await client.from("mail_subscribers").update({ welcome_sent_at: now }).eq("id", old.id);
      }
      return { token: old.token, visitorId: old.visitor_id };
    }
    const row = { ...contact, email, consent_at: now, consent_source: input.source };
    if (old) {
      await client.from("mail_subscribers").update(row).eq("id", old.id);
      return { token: old.token, visitorId: old.visitor_id };
    }
    // First mail within one or two days, then every 6–8 days.
    const made = await client
      .from("mail_subscribers")
      .insert({ ...row, next_send_at: days(1 + Math.random()) })
      .select("token, visitor_id")
      .single();
    const n = made.data as { token: string; visitor_id: string } | null;
    return n ? { token: n.token, visitorId: n.visitor_id } : null;
  } catch (err) {
    console.error("weekly subscribe failed", err);
    return null;
  }
}

export interface PrefsView {
  locale: string;
  firstName: string;
  email: boolean;
  whatsapp: boolean;
  prefs: Prefs;
  /** From their behaviour, to pre-fill an empty form. */
  guess: Prefs;
}

/** The preferences page: what is stored for this link (null: unknown link). */
export async function getPrefs(token: string): Promise<PrefsView | null> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
  const client = await db();
  const r = await client
    .from("mail_subscribers")
    .select("locale, first_name, unsubscribed_at, whatsapp, prefs, profile")
    .eq("token", token)
    .maybeSingle();
  const d = r.data as {
    locale: string;
    first_name: string | null;
    unsubscribed_at: string | null;
    whatsapp: boolean;
    prefs: Prefs | null;
    profile: Profile | null;
  } | null;
  if (!d) return null;
  const q = behaviourQueries({ ...empty(), ...(d.profile ?? {}) } as Profile)[0]!;
  return {
    locale: d.locale,
    firstName: d.first_name ?? "",
    email: !d.unsubscribed_at,
    whatsapp: d.whatsapp,
    prefs: d.prefs ?? {},
    guess: {
      ...(q.country ? { country: q.country } : {}),
      ...(q.region ? { regions: [q.region] } : {}),
      ...(q.type ? { types: [q.type] } : {}),
      ...(q.max ? { max: Math.round(q.max / 1.25 / 10000) * 10000 } : {}),
      ...(q.beds ? { beds: q.beds } : {}),
    },
  };
}

/** Saves the preferences page. Email on again: the next mail comes within a day. */
export async function savePrefs(
  token: string,
  input: { email: boolean; whatsapp: boolean; prefs: Prefs },
): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
  const client = await db();
  const cur = await client
    .from("mail_subscribers")
    .select("id, locale, unsubscribed_at")
    .eq("token", token)
    .maybeSingle();
  const d = cur.data as { id: number; locale: string; unsubscribed_at: string | null } | null;
  if (!d) return null;
  const now = new Date().toISOString();
  await client
    .from("mail_subscribers")
    .update({
      prefs: input.prefs,
      whatsapp: input.whatsapp,
      updated_at: now,
      ...(input.email
        ? d.unsubscribed_at
          ? {
              unsubscribed_at: null,
              unsubscribe_reason: null,
              consent_at: now,
              consent_source: "preferences",
              next_send_at: days(0.5 + Math.random() * 0.5),
            }
          : {}
        : d.unsubscribed_at
          ? {}
          : { unsubscribed_at: now, unsubscribe_reason: "preferences" }),
    })
    .eq("id", d.id);
  return d.locale;
}

/**
 * Every mail received on contact.gold-estates.com (Resend inbound) is kept for PMS → E-mail,
 * with its links: e.g. Acumbamail's "verify this sender address" mail. The webhook carries no
 * body, so it is fetched from Resend (GET /emails/receiving/<id>). Never throws.
 */
async function storeInbound(data: {
  email_id?: string;
  from?: string;
  to?: string[];
  subject?: string;
}) {
  try {
    let text = "";
    let html = "";
    const key = process.env["RESEND_API_KEY"];
    if (key && data.email_id) {
      const res = await fetch(`https://api.resend.com/emails/receiving/${data.email_id}`, {
        headers: { Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) {
        const body = (await res.json()) as { text?: string | null; html?: string | null };
        text = body.text ?? "";
        html = body.html ?? "";
      }
    }
    const links = [
      ...new Set(
        [...`${html} ${text}`.matchAll(/https?:\/\/[^\s"'<>)]+/g)].map((m) =>
          m[0].replace(/&amp;/g, "&"),
        ),
      ),
    ].slice(0, 40);
    const plain =
      text ||
      html
        .replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, "")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    const client = await db();
    await client.from("mail_inbound").upsert(
      {
        resend_id: data.email_id ?? null,
        from_email: data.from ?? null,
        to_email: (data.to ?? []).join(", "),
        subject: data.subject ?? null,
        text: plain.slice(0, 20_000),
        links,
      },
      { onConflict: "resend_id" },
    );
  } catch (err) {
    console.error("inbound store failed", err);
  }
}

/**
 * A reply to one of our mails (Resend inbound, email.received; the reply-to of our mails
 * includes the inbound address). Marks their latest mail as "replied".
 */
async function applyReply(from: string, at: string) {
  const email = (from.match(/<([^>]+)>/)?.[1] ?? from).trim().toLowerCase();
  if (!email.includes("@")) return { ok: true, ignored: true };
  const client = await db();
  const last = await client
    .from("mail_log")
    .select("id, events")
    .eq("to_email", email)
    .order("sent_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const row = last.data as { id: number; events: unknown[] } | null;
  if (!row) return { ok: true, unknown: true };
  await client
    .from("mail_log")
    .update({
      status: "replied",
      events: [...(row.events ?? []), { type: "replied", at }].slice(-20),
      updated_at: new Date().toISOString(),
    })
    .eq("id", row.id);
  return { ok: true };
}

/**
 * A visitor came back through a link in the weekly mail: what they look at and search for on
 * the site updates their profile, so the next mail follows their search. Never throws.
 */
export async function trackVisit(
  visitorId: string,
  snap: InterestSnapshot,
  favorites?: unknown[] | undefined,
) {
  try {
    const client = await db();
    const found = await client
      .from("mail_subscribers")
      .select("id, profile")
      .eq("visitor_id", visitorId)
      .maybeSingle();
    if (!found.data) return;
    await client
      .from("mail_subscribers")
      .update({
        profile: mergeProfile((found.data.profile as Profile | null) ?? null, snap),
        ...(favorites ? { favorites: favorites.slice(0, 100) } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq("id", found.data.id);
  } catch (err) {
    console.error("weekly track failed", err);
  }
}

/**
 * Own measuring (db/pms/047): "opened" (the invisible image) or "clicked" (the visitor arrived on
 * the site through a link in the mail; `path` = which page, e.g. which home). Never downgrades
 * a status (a reply or a bounce stays). Never throws.
 */
export async function markMailEvent(key: string, type: "opened" | "clicked", path?: string) {
  if (!/^[0-9a-f-]{36}$/i.test(key)) return;
  try {
    const client = await db();
    const cur = await client
      .from("mail_log")
      .select("id, status, events")
      .eq("track_key", key)
      .maybeSingle();
    const row = cur.data as { id: number; status: string; events: unknown[] } | null;
    if (!row) return;
    const events = (row.events ?? []) as Array<{ type?: string; path?: string }>;
    // Mail clients load the image more than once: one "opened" is enough.
    if (type === "opened" && events.some((e) => e.type === "opened")) return;
    if (type === "clicked" && events.some((e) => e.type === "clicked" && e.path === path)) return;
    const better = (RANK[type] ?? 0) > (RANK[row.status] ?? 0);
    await client
      .from("mail_log")
      .update({
        ...(better ? { status: type } : {}),
        events: [
          ...events,
          { type, at: new Date().toISOString(), ...(path ? { path: path.slice(0, 300) } : {}) },
        ].slice(-30),
        updated_at: new Date().toISOString(),
      })
      .eq("id", row.id);
  } catch (err) {
    console.error("mail event failed", err);
  }
}

/** For a browser that arrives through a mail link: the saved favourites (nothing personal). */
export async function visitorData(visitorId: string): Promise<{ favorites: unknown[] } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(visitorId)) return null;
  try {
    const client = await db();
    const r = await client
      .from("mail_subscribers")
      .select("favorites")
      .eq("visitor_id", visitorId)
      .maybeSingle();
    const d = r.data as { favorites: unknown[] | null } | null;
    return d ? { favorites: d.favorites ?? [] } : null;
  } catch {
    return null;
  }
}

export { prefsUrl };

/** Mails sent since midnight (Brussels) and since the 1st of the month: for the limits. */
export async function mailCounts() {
  const client = await db();
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Brussels",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const today = new Date(`${parts}T00:00:00+01:00`).toISOString();
  const month = new Date(`${parts.slice(0, 8)}01T00:00:00+01:00`).toISOString();
  // Resend's limits count only what Resend sent (Acumbamail has its own, src/lib/acumbamail.server.ts).
  const count = async (since: string) => {
    const r = await client
      .from("mail_log")
      .select("id", { count: "exact", head: true })
      .gte("sent_at", since)
      .neq("status", "failed")
      .eq("provider", "resend");
    if (!r.error) return r.count ?? 0;
    const all = await client
      .from("mail_log")
      .select("id", { count: "exact", head: true })
      .gte("sent_at", since)
      .neq("status", "failed");
    return all.count ?? 0; // before db/pms/050
  };
  return {
    today: await count(today),
    month: await count(month),
    daily: DAILY(),
    monthly: MONTHLY(),
  };
}

/** Sends the weekly mails that are due today, within the limits. */
/** A weekly mail prepared for Acumbamail; the GitHub Action delivers it over SMTP. */
export interface QueuedMail {
  logId: number;
  to: string;
  from: string;
  replyTo: string;
  subject: string;
  html: string;
  text: string;
  headers: Record<string, string>;
}

/**
 * Sends the weekly mails that are due, in batches of `batch` (the GitHub Action calls again
 * while `more` is true). Acumbamail first, within its ramp-up allowance (prepared here, sent by
 * the Action over SMTP: `queued`); the rest through Resend within Resend's limits.
 */
/** New guides and blog articles of the past 8 days, per language (for "new on our site"). */
async function newReading() {
  const since = Date.now() - 8 * 864e5;
  const [{ guidesIndex }, { blogIndex }] = await Promise.all([
    import("./guides.server"),
    import("./blog-db.server"),
  ]);
  const [guides, posts] = await Promise.all([guidesIndex(), blogIndex()]);
  const { guidePath } = await import("@/i18n");
  const { postPath, postText } = await import("@/data/blog");
  return (locale: Locale) => {
    const m = dictionaries[locale].mail;
    const text = locale === "fr-be" ? "fr" : locale;
    const items: Array<{ label: string; title: string; excerpt: string; url: string }> = [];
    for (const g of guides) {
      if (!g.published || Date.parse(g.published) < since) continue;
      const t =
        g.text[text as keyof typeof g.text] ??
        (text === "nl-be" ? g.text.nl : undefined) ??
        g.text.en ??
        g.text.nl;
      if (t)
        items.push({
          label: m.readingGuide,
          title: t.title,
          excerpt: t.excerpt,
          url: `${SITE()}${guidePath(locale, t.slug)}`,
        });
    }
    for (const p of posts ?? []) {
      if (!p.date || Date.parse(p.date) < since) continue;
      const t = postText(p, locale);
      items.push({
        label: m.readingPost,
        title: t.title,
        excerpt: t.excerpt,
        url: `${SITE()}${postPath(locale, p)}`,
      });
    }
    return items.length ? { title: m.readingTitle, items: items.slice(0, 5) } : undefined;
  };
}

export async function runWeekly(opts: { dryRun?: boolean; batch?: number } = {}) {
  const client = await db();
  const readingFor = await newReading().catch(() => () => undefined);
  const counts = await mailCounts();
  const resendRoom = Math.max(
    0,
    Math.min(counts.daily - counts.today, counts.monthly - counts.month),
  );
  const { acumbaRoom, acumbaEnabled, acumbaFrom } = await import("./acumbamail.server");
  const acumba = acumbaEnabled() ? await acumbaRoom() : { cap: 0, today: 0, room: 0 };
  const room = resendRoom + acumba.room;
  const batch = Math.max(1, Math.min(opts.batch ?? 40, 100));
  const due = await client
    .from("mail_subscribers")
    .select("id, email, first_name, locale, token, visitor_id, profile, prefs")
    .is("unsubscribed_at", null)
    .lte("next_send_at", new Date().toISOString())
    .order("next_send_at")
    .limit(Math.min(room, batch));
  if (due.error) throw new Error(due.error.message);
  const out = {
    due: due.data?.length ?? 0,
    resendRoom,
    acumbamail: acumba,
    sent: 0,
    failed: 0,
    skipped: 0,
    queued: [] as QueuedMail[],
    more: false,
  };
  let acumbaLeft = acumba.room;
  // Acumbamail sends from its own verified address on contact.gold-estates.com.
  const from = acumbaFrom();
  const mainFrom = process.env["MAIL_FROM"] ?? "";
  const replyTo =
    process.env["MAIL_REPLY_TO"] || (mainFrom.match(/<([^>]+)>/)?.[1] ?? mainFrom.trim());
  for (const s of (due.data ?? []) as Array<{
    id: number;
    email: string;
    first_name: string | null;
    locale: string;
    token: string;
    visitor_id: string;
    profile: Profile;
    prefs: Prefs | null;
  }>) {
    const locale = (s.locale in dictionaries ? s.locale : "en") as Locale;
    const sentRefs = await client
      .from("mail_sent_properties")
      .select("reference")
      .eq("subscriber_id", s.id);
    const already = new Set((sentRefs.data ?? []).map((r: { reference: string }) => r.reference));
    const homes = await pickHomes(s.profile ?? empty(), locale, already, s.prefs ?? {});
    if (!homes.length) {
      // Only when there are no homes on the site at all (e.g. import running): try tomorrow.
      out.skipped++;
      if (!opts.dryRun)
        await client
          .from("mail_subscribers")
          .update({ next_send_at: days(1) })
          .eq("id", s.id);
      continue;
    }
    const m = dictionaries[locale].mail;
    const unsubscribeUrl = `${SITE()}/api/mail/unsubscribe?t=${s.token}`;
    const mail = renderListMail({
      locale,
      firstName: s.first_name ?? "",
      subject: m.weeklySubject,
      intro: m.weeklyIntro,
      items: mailItems(homes, locale, s.visitor_id),
      unsubscribeUrl,
      unsubscribeText: m.unsubscribe,
      prefsUrl: prefsUrl(s.token),
      prefsText: m.prefsLink,
      reading: readingFor(locale),
    });
    const headers = {
      "List-Unsubscribe": `<${unsubscribeUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    };
    const viaAcumba = acumbaLeft > 0 && !!from;
    if (opts.dryRun) {
      if (viaAcumba) acumbaLeft--;
      out.sent++;
      continue;
    }
    const trackKey = crypto.randomUUID();
    if (viaAcumba) {
      acumbaLeft--;
      const { trackedHtml } = await import("./mail.server");
      const logId = await logMail({
        trackKey,
        kind: "weekly",
        to: s.email,
        subject: mail.subject,
        subscriberId: s.id,
        refs: homes.map((h) => h.id),
        provider: "acumbamail",
        queued: true,
      });
      if (!logId) {
        out.failed++;
        continue;
      }
      out.queued.push({
        logId,
        to: s.email,
        from,
        replyTo,
        subject: mail.subject,
        html: trackedHtml(mail.html, { key: trackKey, site: SITE() }),
        text: mail.text,
        headers,
      });
      // Reserved until the Action reports back (reportQueued), so no batch picks it twice.
      await client
        .from("mail_subscribers")
        .update({ next_send_at: days(0.25) })
        .eq("id", s.id);
      continue;
    }
    const r = await sendMail({
      track: { key: trackKey, site: SITE() },
      to: s.email,
      ...mail,
      bcc: false,
      headers,
    });
    await logMail({
      trackKey,
      kind: "weekly",
      to: s.email,
      subject: mail.subject,
      resendId: r.id,
      error: r.error,
      subscriberId: s.id,
      refs: homes.map((h) => h.id),
    });
    if (r.sent) {
      out.sent++;
      await markSent(
        s.id,
        homes.map((h) => h.id),
      );
    } else {
      out.failed++;
    }
  }
  out.more = !opts.dryRun && out.due >= batch && room > out.due;
  return out;
}

async function markSent(subscriberId: number, refs: string[]) {
  const client = await db();
  if (refs.length)
    await client
      .from("mail_sent_properties")
      .upsert(refs.map((reference) => ({ subscriber_id: subscriberId, reference })));
  await client
    .from("mail_subscribers")
    .update({ last_sent_at: new Date().toISOString(), next_send_at: nextDate() })
    .eq("id", subscriberId);
}

/** The GitHub Action reports what it delivered over SMTP (Acumbamail). */
export async function reportQueued(
  results: Array<{ logId: number; messageId?: string | undefined; error?: string | undefined }>,
) {
  const client = await db();
  let sent = 0;
  let failed = 0;
  for (const r of results) {
    const row = (
      await client
        .from("mail_log")
        .select("id, subscriber_id, property_refs, status")
        .eq("id", r.logId)
        .maybeSingle()
    ).data as {
      id: number;
      subscriber_id: number | null;
      property_refs: string[];
      status: string;
    } | null;
    if (!row || row.status !== "queued") continue;
    if (r.error) {
      failed++;
      await client
        .from("mail_log")
        .update({
          status: "failed",
          error: r.error.slice(0, 300),
          updated_at: new Date().toISOString(),
        })
        .eq("id", row.id);
      if (row.subscriber_id)
        await client
          .from("mail_subscribers")
          .update({ next_send_at: days(1) })
          .eq("id", row.subscriber_id);
    } else {
      sent++;
      await client
        .from("mail_log")
        .update({
          status: "sent",
          provider_id: r.messageId ?? null,
          sent_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", row.id);
      if (row.subscriber_id) await markSent(row.subscriber_id, row.property_refs ?? []);
    }
  }
  return { sent, failed };
}

/** One-click unsubscribe (link in every weekly mail). Returns the language for the page. */
export async function unsubscribe(token: string, reason = "link"): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
  const client = await db();
  const r = await client
    .from("mail_subscribers")
    .update({ unsubscribed_at: new Date().toISOString(), unsubscribe_reason: reason })
    .eq("token", token)
    .select("locale")
    .maybeSingle();
  return (r.data as { locale?: string } | null)?.locale ?? null;
}

const RANK: Record<string, number> = {
  failed: 0,
  sent: 1,
  delivery_delayed: 2,
  delivered: 3,
  opened: 4,
  clicked: 5,
  replied: 6,
  bounced: 7,
  complained: 8,
};

/** A Resend webhook event (email.delivered, email.bounced, email.complained, …). */
export async function applyResendEvent(
  event: {
    type?: string;
    created_at?: string;
    data?: {
      email_id?: string;
      to?: string[];
      from?: string;
      subject?: string;
      bounce?: { type?: string };
    };
  },
  eventId?: string,
) {
  if (event.type === "email.received" && event.data?.from) {
    await storeInbound(event.data);
    return applyReply(event.data.from, event.created_at ?? new Date().toISOString());
  }
  const id = event.data?.email_id;
  const status = event.type?.replace(/^email\./, "").replace(/-/g, "_");
  if (!id || !status || !(status in RANK) || status === "replied")
    return { ok: true, ignored: true };
  const client = await db();
  const cur = await client
    .from("mail_log")
    .select("id, status, events, subscriber_id")
    .eq("resend_id", id)
    .maybeSingle();
  if (!cur.data) return { ok: true, unknown: true };
  const row = cur.data as {
    id: number;
    status: string;
    events: unknown[];
    subscriber_id: number | null;
  };
  // The same event through a second webhook (preview + live address): counted once.
  if (eventId && (row.events ?? []).some((e) => (e as { id?: string })?.id === eventId))
    return { ok: true, duplicate: true };
  const better = (RANK[status] ?? 0) >= (RANK[row.status] ?? 0);
  await client
    .from("mail_log")
    .update({
      ...(better ? { status } : {}),
      events: [
        ...(row.events ?? []),
        {
          type: status,
          at: event.created_at ?? new Date().toISOString(),
          ...(eventId ? { id: eventId } : {}),
        },
      ].slice(-20),
      updated_at: new Date().toISOString(),
    })
    .eq("id", row.id);
  // Marked as spam, or the address does not exist (hard bounce): never mail them again.
  const hard = status === "bounced" && (event.data?.bounce?.type ?? "Permanent") !== "Transient";
  if ((status === "complained" || hard) && row.subscriber_id)
    await client
      .from("mail_subscribers")
      .update({ unsubscribed_at: new Date().toISOString(), unsubscribe_reason: status })
      .eq("id", row.subscriber_id);
  return { ok: true };
}
