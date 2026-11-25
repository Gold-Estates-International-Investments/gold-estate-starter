/**
 * Weekly property mails (db/pms/046_mail.sql) and the mail log.
 *
 * - subscribe(): someone ticked "send me new homes every week" on a form. Their interests
 *   (homes looked at, searches, favourites: src/lib/interest.ts) form a profile.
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
import { renderListMail, sendMail, type MailItem } from "./mail.server";
import { searchListings } from "./listings.server";

const SITE = () =>
  (process.env["PUBLIC_SITE_URL"] ?? "https://gold-estates.com").replace(/\/$/, "");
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
function queriesFor(p: Profile) {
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
 * 3–6 homes (random), best matches first with a little variety. There is always a mail:
 * first only homes new to this person, then (all new ones used up) also homes mailed or viewed
 * before, and as the very last step homes from the other country.
 */
async function pickHomes(p: Profile, locale: Locale, alreadySent: Set<string>): Promise<Listing[]> {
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
  const queries = queriesFor(p);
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
    image: /^https?:\/\//.test(l.img) ? l.img : l.img ? `${SITE()}${l.img}` : "",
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
}) {
  try {
    const client = await db();
    await client.from("mail_log").insert({
      kind: row.kind,
      to_email: row.to,
      subject: row.subject,
      resend_id: row.resendId ?? null,
      status: row.resendId ? "sent" : "failed",
      error: row.error ?? null,
      subscriber_id: row.subscriberId ?? null,
      property_refs: row.refs ?? [],
    });
  } catch (err) {
    console.error("mail log failed", err);
  }
}

const days = (n: number) => new Date(Date.now() + n * 864e5).toISOString();
const nextDate = () => days(6 + Math.random() * 2);

/** Someone ticked the weekly box: add them (or update their profile and language). */
export async function subscribe(input: {
  email: string;
  firstName?: string | undefined;
  lastName?: string | undefined;
  locale: string;
  source: string;
  snapshot: InterestSnapshot;
}) {
  try {
    const client = await db();
    const email = input.email.trim().toLowerCase();
    const found = await client
      .from("mail_subscribers")
      .select("id, profile, unsubscribed_at")
      .eq("email", email)
      .maybeSingle();
    const profile = mergeProfile((found.data?.profile as Profile | null) ?? null, input.snapshot);
    const row = {
      email,
      first_name: input.firstName ?? null,
      last_name: input.lastName ?? null,
      locale: input.locale,
      profile,
      consent_at: new Date().toISOString(),
      consent_source: input.source,
      unsubscribed_at: null,
      unsubscribe_reason: null,
      updated_at: new Date().toISOString(),
    };
    // Unsubscribed (link, bounce, spam): stays unsubscribed; only the profile is kept up to date.
    if (found.data?.unsubscribed_at)
      await client
        .from("mail_subscribers")
        .update({ profile, updated_at: row.updated_at })
        .eq("id", found.data.id);
    else if (found.data) await client.from("mail_subscribers").update(row).eq("id", found.data.id);
    // First mail within one or two days, then every 6–8 days.
    else
      await client
        .from("mail_subscribers")
        .insert({ ...row, next_send_at: days(1 + Math.random()) });
  } catch (err) {
    console.error("weekly subscribe failed", err);
  }
}

/**
 * A visitor came back through a link in the weekly mail: what they look at and search for on
 * the site updates their profile, so the next mail follows their search. Never throws.
 */
export async function trackVisit(visitorId: string, snap: InterestSnapshot) {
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
        updated_at: new Date().toISOString(),
      })
      .eq("id", found.data.id);
  } catch (err) {
    console.error("weekly track failed", err);
  }
}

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
  const count = async (since: string) => {
    const r = await client
      .from("mail_log")
      .select("id", { count: "exact", head: true })
      .gte("sent_at", since)
      .neq("status", "failed");
    return r.count ?? 0;
  };
  return {
    today: await count(today),
    month: await count(month),
    daily: DAILY(),
    monthly: MONTHLY(),
  };
}

/** Sends the weekly mails that are due today, within the limits. */
export async function runWeekly(opts: { dryRun?: boolean } = {}) {
  const client = await db();
  const counts = await mailCounts();
  const room = Math.max(0, Math.min(counts.daily - counts.today, counts.monthly - counts.month));
  const due = await client
    .from("mail_subscribers")
    .select("id, email, first_name, locale, token, visitor_id, profile")
    .is("unsubscribed_at", null)
    .lte("next_send_at", new Date().toISOString())
    .order("next_send_at")
    .limit(room);
  if (due.error) throw new Error(due.error.message);
  const out = { due: due.data?.length ?? 0, room, sent: 0, failed: 0, skipped: 0 };
  for (const s of (due.data ?? []) as Array<{
    id: number;
    email: string;
    first_name: string | null;
    locale: string;
    token: string;
    visitor_id: string;
    profile: Profile;
  }>) {
    const locale = (s.locale in dictionaries ? s.locale : "en") as Locale;
    const sentRefs = await client
      .from("mail_sent_properties")
      .select("reference")
      .eq("subscriber_id", s.id);
    const already = new Set((sentRefs.data ?? []).map((r: { reference: string }) => r.reference));
    const homes = await pickHomes(s.profile ?? empty(), locale, already);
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
    });
    if (opts.dryRun) {
      out.sent++;
      continue;
    }
    const r = await sendMail({
      to: s.email,
      ...mail,
      bcc: false,
      headers: {
        "List-Unsubscribe": `<${unsubscribeUrl}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    });
    await logMail({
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
      await client
        .from("mail_sent_properties")
        .upsert(homes.map((h) => ({ subscriber_id: s.id, reference: h.id })));
      await client
        .from("mail_subscribers")
        .update({ last_sent_at: new Date().toISOString(), next_send_at: nextDate() })
        .eq("id", s.id);
    } else {
      out.failed++;
    }
  }
  return out;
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
  bounced: 6,
  complained: 7,
};

/** A Resend webhook event (email.delivered, email.bounced, email.complained, …). */
export async function applyResendEvent(event: {
  type?: string;
  created_at?: string;
  data?: { email_id?: string; to?: string[]; bounce?: { type?: string } };
}) {
  const id = event.data?.email_id;
  const status = event.type?.replace(/^email\./, "").replace(/-/g, "_");
  if (!id || !status || !(status in RANK)) return { ok: true, ignored: true };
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
  const better = (RANK[status] ?? 0) >= (RANK[row.status] ?? 0);
  await client
    .from("mail_log")
    .update({
      ...(better ? { status } : {}),
      events: [
        ...(row.events ?? []),
        { type: status, at: event.created_at ?? new Date().toISOString() },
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
