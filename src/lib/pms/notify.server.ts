/**
 * WhatsApp notices for the owner (14 Dec 2026, Bruno: "ik lees weinig mails"). Sent through XMS
 * Messenger (postbus kind "notice", template xms_melding_nl) to the staff named in pms_settings
 * "notify_staff" (default Bruno), and kept in pms_settings "notices" (last 50) for the PMS
 * dashboard. Three kinds:
 *  - right away: a partner answered a partner mail (conversationNotice);
 *  - right away: a scheduled task failed (alerts.server, once per problem per day);
 *  - the daily report at 18:00 (workflow daily-report.yml on the clock): partner mails, replies,
 *    website requests and open problems of today.
 * A notice never breaks the caller: errors are logged and kept with the notice.
 */
async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

export interface NoticeLog {
  at: string;
  title: string;
  text: string;
  ok: boolean;
  error: string | null;
}

const LOG_KEY = "notices";
const KEEP = 50;

async function setting<T>(key: string): Promise<T | null> {
  const db = await admin();
  const r = await db.from("pms_settings").select("value").eq("key", key).maybeSingle();
  return ((r.data as { value?: T } | null)?.value ?? null) as T | null;
}

async function staffNames(): Promise<string[]> {
  const v = await setting<string[] | string>("notify_staff");
  const list = Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : [];
  const clean = list.map((x) => String(x).trim()).filter((x) => x.length >= 2);
  return clean.length ? clean.slice(0, 5) : ["Bruno"];
}

export async function recentNotices(): Promise<NoticeLog[]> {
  return (await setting<NoticeLog[]>(LOG_KEY)) ?? [];
}

/** Sends one notice; returns whether XMS Messenger accepted it. Never throws. */
export async function notify(title: string, text: string): Promise<boolean> {
  let ok = false;
  let error: string | null = null;
  try {
    const { xms } = await import("@/server/xms-messenger");
    await xms.notice({
      staff: await staffNames(),
      title: title.slice(0, 120),
      text: text.slice(0, 900),
    });
    ok = true;
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
    console.error("[notify]", error);
  }
  try {
    const db = await admin();
    const log = [
      { at: new Date().toISOString(), title, text, ok, error },
      ...(await recentNotices()),
    ];
    await db.from("pms_settings").upsert({ key: LOG_KEY, value: log.slice(0, KEEP) });
  } catch (e) {
    console.error("[notify] log", e);
  }
  return ok;
}

const TZ = "Europe/Brussels";

/** How far Brussels is ahead of UTC at this moment, in ms. */
function offsetMs(at: Date): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: TZ,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(at)
      .map((x) => [x.type, x.value]),
  );
  const local = Date.UTC(
    +p["year"]!,
    +p["month"]! - 1,
    +p["day"]!,
    +p["hour"]!,
    +p["minute"]!,
    +p["second"]!,
  );
  return local - Math.floor(at.getTime() / 1000) * 1000;
}

/** Midnight in Brussels of the day (or, with month, the first of the month) of `now`, as ISO. */
export function brusselsMidnight(now = new Date(), month = false): string {
  const day = now.toLocaleDateString("en-CA", { timeZone: TZ });
  const guess = Date.parse(`${month ? `${day.slice(0, 8)}01` : day}T00:00:00Z`);
  return new Date(guess - offsetMs(new Date(guess))).toISOString();
}

export interface PartnerReply {
  name: string;
  town: string | null;
  email: string | null;
  replied_at: string;
}

export interface Digest {
  since: string;
  partners: {
    mailedToday: number;
    remindedToday: number;
    mailedMonth: number;
    monthTarget: number;
    repliesToday: PartnerReply[];
    /** Answers not followed up yet (status still "geantwoord"), newest first. */
    openReplies: PartnerReply[];
    bouncesToday: number;
    queue: number;
  };
  /** Requests through the website's own forms today (lead_source "website"). */
  requestsToday: Array<{ name: string; interest: string | null }>;
  /** Requests through Meta lead forms today (not part of the website goal). */
  metaToday: number;
  /** Bruno's goal (14 Dec 2026): at least 60 website leads a month by mid-March 2027. */
  goal: {
    target: number;
    deadline: string;
    month: number;
    lastMonth: number;
    /** This month's pace over the whole month. */
    projected: number;
  };
  /** The last nightly link check (src/lib/pms/link-audit.server.ts), or null. */
  links: {
    at: string;
    checked: number;
    broken: number;
    redirects: number;
    autolinks: number;
    /** The first 50 broken addresses: where and in which page or text. */
    list?: Array<{ path: string; status: number; from: string }>;
  } | null;
  /** Guide pages per place (db/pms/098): live in all, refused, still to write. */
  places?: { live: number; refused: number; waiting: number } | null;
  problems: Array<{ title: string; detail: string }>;
  /** What went online and the property import in the last 24 hours (./day-overview.server). */
  day?: string[] | undefined;
}

export { LEAD_GOAL, LEAD_GOAL_DEADLINE, ORGANIC_TAGS, goalFor } from "@/lib/lead-goal";
import { LEAD_GOAL_DEADLINE, ORGANIC_TAGS, goalFor } from "@/lib/lead-goal";

/** What happened today: the daily report and the PMS dashboard use the same figures. */
export async function digest(now = new Date()): Promise<Digest> {
  const db = await admin();
  const since = brusselsMidnight(now);
  const month = brusselsMidnight(now, true);
  const { MONTHLY_MAILS } = await import("./partners.server");
  const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
  const lp = () => db.from("link_prospects").select("id", { count: "exact", head: true });
  const replyRows = (rows: unknown) =>
    (
      (rows ?? []) as Array<{
        name: string;
        page_town: string | null;
        email: string | null;
        replied_at: string;
      }>
    ).map((r) => ({ name: r.name, town: r.page_town, email: r.email, replied_at: r.replied_at }));
  const prevMonth = brusselsMidnight(new Date(Date.parse(month) - 86400e3), true);
  const site = () =>
    db
      .from("leads")
      .select("id", { count: "exact", head: true })
      .eq("is_test", false)
      .eq("lead_source", "website");
  const [
    mailedToday,
    remindedToday,
    mailedMonth,
    bouncesToday,
    queue,
    today,
    open,
    reqs,
    alerts,
    goalMonth,
    goalLast,
    metaToday,
    links,
    places,
  ] = await Promise.all([
    count(lp().gte("mailed_at", since)),
    count(lp().gte("reminded_at", since)),
    count(lp().gte("mailed_at", month)),
    count(
      db
        .from("outreach_stop")
        .select("value", { count: "exact", head: true })
        .eq("reason", "bounce")
        .gte("created_at", since),
    ),
    count(lp().eq("status", "idee").eq("outreach_step", 0).not("email", "is", null)),
    db
      .from("link_prospects")
      .select("name, page_town, email, replied_at")
      .gte("replied_at", since)
      .order("replied_at", { ascending: false })
      .limit(20),
    db
      .from("link_prospects")
      .select("name, page_town, email, replied_at")
      .eq("status", "geantwoord")
      .order("replied_at", { ascending: false })
      .limit(20),
    db
      .from("leads")
      .select("name, interest")
      .gte("created_at", since)
      .eq("is_test", false)
      .eq("lead_source", "website")
      .order("created_at", { ascending: false })
      .limit(20),
    import("./alerts.server").then((m) => m.openAlerts()).catch(() => []),
    count(site().overlaps("tags", ORGANIC_TAGS).gte("created_at", month)),
    count(
      site().overlaps("tags", ORGANIC_TAGS).gte("created_at", prevMonth).lt("created_at", month),
    ),
    count(
      db
        .from("leads")
        .select("id", { count: "exact", head: true })
        .eq("is_test", false)
        .eq("lead_source", "meta_form")
        .gte("created_at", since),
    ),
    setting<Digest["links"]>("link_audit").catch(() => null),
    import("./place-pages.server").then((m) => m.placeCounts()).catch(() => null),
  ]);
  const elapsed = Math.max(1, (now.getTime() - Date.parse(month)) / 86400e3);
  const monthDays = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
  return {
    since,
    partners: {
      mailedToday,
      remindedToday,
      mailedMonth,
      monthTarget: MONTHLY_MAILS,
      repliesToday: replyRows(today.data),
      openReplies: replyRows(open.data),
      bouncesToday,
      queue,
    },
    requestsToday: ((reqs.data ?? []) as Array<{ name: string; interest: string | null }>).map(
      (r) => ({
        name: r.name,
        interest: r.interest,
      }),
    ),
    metaToday,
    goal: {
      target: goalFor(now),
      deadline: LEAD_GOAL_DEADLINE,
      month: goalMonth,
      lastMonth: goalLast,
      projected: Math.round((goalMonth / elapsed) * monthDays),
    },
    links: links ?? null,
    places,
    problems: (alerts as Array<{ title: string; detail: string; resolved_at: string | null }>)
      .filter((a) => !a.resolved_at)
      .map((a) => ({ title: a.title, detail: a.detail })),
  };
}

const firstName = (n: string) => n.trim().split(/\s+/)[0] ?? n;

/** The daily report as one WhatsApp text (one line per subject; the hub joins lines with " · "). */
export function reportText(d: Digest): string {
  const p = d.partners;
  const lines = [
    ...(d.day ?? []),
    `Partner-mails: ${p.mailedToday} verstuurd${p.remindedToday ? `, ${p.remindedToday} herinneringen` : ""} (deze maand ${p.mailedMonth}/${p.monthTarget})`,
    p.repliesToday.length
      ? `Antwoorden: ${p.repliesToday.map((r) => `${r.name}${r.town ? ` (${r.town})` : ""}`).join(", ")}`
      : "Antwoorden: geen nieuwe",
    p.openReplies.length ? `Nog op te volgen: ${p.openReplies.length}` : "",
    p.bouncesToday ? `Onbestelbaar: ${p.bouncesToday}` : "",
    d.requestsToday.length
      ? `Websiteaanvragen: ${d.requestsToday.length} (${d.requestsToday.map((r) => firstName(r.name)).join(", ")})`
      : "Websiteaanvragen: geen",
    d.metaToday ? `Meta-formulieren: ${d.metaToday}` : "",
    `Doel organische leads: ${d.goal.month}/${d.goal.target} deze maand, op koers voor ${d.goal.projected}`,
    // Only when something is wrong: a notice is cut at 900 characters.
    d.links?.broken ? `Links: ${d.links.broken} kapot van ${d.links.checked} (zie PMS)` : "",
    d.problems.length
      ? `Problemen: ${d.problems.map((x) => x.title).join("; ")}`
      : "Taken: alles in orde",
  ];
  return lines.filter(Boolean).join("\n");
}

const SOURCE_NAMES: Record<string, string> = {
  google: "Google",
  bing: "Bing",
  ai: "AI",
  facebook: "Facebook",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  email: "e-mail",
  direct: "direct",
  other: "andere site",
  campaign: "campagne",
};

/**
 * Monday growth report (growth plan of 17 Dec 2026, goal 60 website leads a month): last week's
 * website leads per source, Google clicks against the week before, guides waiting for review
 * and this week's top actions from the SEO dashboard. Only figures, no names.
 */
export async function weeklyGrowth(now = new Date()): Promise<string> {
  const db = await admin();
  const day = 86400e3;
  const weekAgo = new Date(now.getTime() - 7 * day).toISOString();
  const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
  const [leads, gsc, review, actions] = await Promise.all([
    db
      .from("leads")
      .select("tags")
      .eq("is_test", false)
      .eq("lead_source", "website")
      .gte("created_at", weekAgo),
    // Search Console is 2-3 days behind: compare the last 7 days with data to the 7 before.
    db
      .from("gsc_days")
      .select("date, clicks")
      .gte("date", iso(now.getTime() - 17 * day))
      .order("date", { ascending: false }),
    db
      .from("blog_posts")
      .select("id", { count: "exact", head: true })
      .eq("kind", "guide")
      .eq("status", "review"),
    db.from("seo_actions").select("items").order("week", { ascending: false }).limit(1),
  ]);
  const per: Record<string, number> = {};
  for (const r of (leads.data ?? []) as Array<{ tags: string[] | null }>) {
    const tag = (r.tags ?? []).find((t) => t.startsWith("source-"))?.slice(7) ?? "onbekend";
    const name = SOURCE_NAMES[tag] ?? tag;
    per[name] = (per[name] ?? 0) + 1;
  }
  const total = Object.values(per).reduce((a, b) => a + b, 0);
  const days = ((gsc.data ?? []) as Array<{ date: string; clicks: number }>).filter(
    (r) => r.clicks > 0,
  );
  const last = days.slice(0, 7).reduce((a, r) => a + r.clicks, 0);
  const prev = days.slice(7, 14).reduce((a, r) => a + r.clicks, 0);
  const change = prev ? Math.round(((last - prev) / prev) * 100) : null;
  const items = ((actions.data?.[0] as { items?: unknown } | undefined)?.items ?? []) as Array<{
    title?: string;
  }>;
  const lines = [
    "Weekoverzicht groei",
    `Websiteleads vorige 7 dagen: ${total}${
      total
        ? ` (${Object.entries(per)
            .sort((a, b) => b[1] - a[1])
            .map(([k, v]) => `${k} ${v}`)
            .join(", ")})`
        : ""
    }`,
    days.length >= 7
      ? `Google-klikken 7 dagen: ${last}${change !== null ? ` (${change >= 0 ? "+" : ""}${change}% t.o.v. week ervoor)` : ""}`
      : "",
    review.count ? `Gidsen klaar om na te lezen in PMS → Blog: ${review.count}` : "",
    items.length
      ? `Acties deze week: ${items
          .slice(0, 3)
          .map((i) => i.title)
          .filter(Boolean)
          .join("; ")}`
      : "",
  ];
  return lines.filter(Boolean).join("\n");
}

export async function dailyReport(now = new Date()) {
  const d = await digest(now);
  // Never breaks the report: without these two lines the rest still goes out.
  d.day = await import("./day-overview.server")
    .then((m) => m.last24h(now))
    .catch((e) => (console.error("[day-overview]", e), []));
  const day = now.toLocaleDateString("nl-BE", { timeZone: TZ, day: "numeric", month: "long" });
  // Mondays: the weekly growth figures after the daily lines (never breaks the daily report).
  const monday = now.toLocaleDateString("en-GB", { timeZone: TZ, weekday: "short" }) === "Mon";
  const week = monday ? await weeklyGrowth(now).catch(() => "") : "";
  // On the 1st: last month's partner mails, answers and links.
  const first = now.toLocaleDateString("en-GB", { timeZone: TZ, day: "numeric" }) === "1";
  const partners = first
    ? await import("./partner-conversations.server")
        .then((m) => m.partnerMonthLine(now))
        .catch(() => "")
    : "";
  const sent = await notify(
    `Gold Estates dagrapport ${day}`,
    [partners, reportText(d), week].filter(Boolean).join("\n\n"),
  );
  return { sent, digest: d };
}
