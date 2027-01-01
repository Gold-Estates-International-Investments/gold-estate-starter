/**
 * Alerts for the owner (7 Dec 2026): a scheduled task that failed, or no approved blog article
 * planned within 10 days. Shown at the top of every PMS page and mailed to the PMS admins
 * (pms_settings "alert_email" overrides the address) once per problem per day, never on
 * every attempt. Kept in pms_settings "ops_alerts"; no personal data.
 *
 * Raised by the GitHub workflow "Alerts" (workflow_run of the scheduled tasks) through the
 * import actions alert_raise / alert_resolve / content_check.
 */
async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

export interface OpsAlert {
  key: string;
  title: string;
  detail: string;
  url: string | null;
  first_at: string;
  last_at: string;
  /** Brussels day of the last mail about this problem. */
  mailed_day: string | null;
  resolved_at: string | null;
}

const KEY = "ops_alerts";
/** How long a solved problem stays listed (as solved) before it is dropped. */
const KEEP_MS = 7 * 864e5;
/** No approved article this many days ahead: alert. */
export const APPROVED_AHEAD_DAYS = 10;

const brusselsDay = (d = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" }).format(d);

async function load(): Promise<OpsAlert[]> {
  const db = await admin();
  const r = await db.from("pms_settings").select("value").eq("key", KEY).maybeSingle();
  const v = (r.data as { value?: { items?: OpsAlert[] } } | null)?.value;
  return Array.isArray(v?.items) ? v.items : [];
}

async function save(items: OpsAlert[]) {
  const db = await admin();
  const now = Date.now();
  const kept = items.filter((a) => !a.resolved_at || now - Date.parse(a.resolved_at) < KEEP_MS);
  const r = await db
    .from("pms_settings")
    .upsert({ key: KEY, value: { items: kept }, updated_at: new Date().toISOString() });
  if (r.error) throw new Error(r.error.message);
}

/** The open problems (newest first), for the PMS banner. */
export async function openAlerts(): Promise<OpsAlert[]> {
  return (await load())
    .filter((a) => !a.resolved_at)
    .sort((a, b) => Date.parse(b.last_at) - Date.parse(a.last_at));
}

const EXCLUDED_ALERT_EMAILS = new Set(["pmellema@brandnow.nl"]);

export async function adminEmails(): Promise<string[]> {
  const db = await admin();
  const set = await db.from("pms_settings").select("value").eq("key", "alert_email").maybeSingle();
  const own = (set.data as { value?: unknown } | null)?.value;
  if (typeof own === "string" && own.includes("@")) {
    const list = own
      .split(/[,\s]+/)
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.includes("@") && !EXCLUDED_ALERT_EMAILS.has(s));
    if (list.length) return list;
  }
  if (Array.isArray(own)) {
    const list = own
      .filter((x): x is string => typeof x === "string" && x.includes("@"))
      .map((s) => s.trim().toLowerCase())
      .filter((s) => !EXCLUDED_ALERT_EMAILS.has(s));
    if (list.length) return list;
  }
  const roles = await db.from("user_roles").select("user_id").eq("role", "admin");
  const ids = ((roles.data ?? []) as Array<{ user_id: string }>).map((r) => r.user_id);
  if (!ids.length) return [];
  const prof = await db.from("profiles").select("email, active").in("id", ids);
  return ((prof.data ?? []) as Array<{ email: string | null; active: boolean | null }>)
    .filter(
      (p) =>
        p.active !== false && p.email && !EXCLUDED_ALERT_EMAILS.has(p.email.trim().toLowerCase()),
    )
    .map((p) => p.email!.trim().toLowerCase());
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function mail(a: OpsAlert) {
  const { sendMail } = await import("@/lib/mail.server");
  const site = (process.env["SITE_URL"] ?? "https://gold-estates.com").replace(/\/$/, "");
  const link = a.url ?? `${site}/pms-admin`;
  const to = await adminEmails();
  const subject = `PMS-melding: ${a.title}`;
  const text = `${a.title}\n\n${a.detail}\n\n${link}\n\nJe krijgt hoogstens één mail per probleem per dag. Ook bovenaan in de PMS.`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#0e0f11;max-width:560px">
<h2 style="font-size:18px">${esc(a.title)}</h2><p>${esc(a.detail).replace(/\n/g, "<br>")}</p>
<p><a href="${esc(link)}" style="color:#8a6d2f;font-weight:600">Bekijken →</a></p>
<p style="color:#6b6b6b;font-size:13px">Je krijgt hoogstens één mail per probleem per dag. De melding staat ook bovenaan in de PMS.</p></div>`;
  let sent = 0;
  for (const addr of to) {
    const r = await sendMail({ to: addr, subject, html, text, bcc: false });
    if (r.sent) sent += 1;
  }
  return sent;
}

/** Records a problem; mails it when it was not mailed yet today. */
export async function raiseAlert(input: {
  key: string;
  title: string;
  detail: string;
  url?: string | null;
}) {
  const items = await load();
  const now = new Date().toISOString();
  const today = brusselsDay();
  let a = items.find((x) => x.key === input.key);
  if (!a || a.resolved_at) {
    if (a) items.splice(items.indexOf(a), 1);
    a = {
      key: input.key,
      title: input.title,
      detail: input.detail,
      url: input.url ?? null,
      first_at: now,
      last_at: now,
      mailed_day: null,
      resolved_at: null,
    };
    items.push(a);
  } else {
    Object.assign(a, {
      title: input.title,
      detail: input.detail,
      url: input.url ?? a.url,
      last_at: now,
    });
  }
  let mailed = 0;
  if (a.mailed_day !== today) {
    mailed = await mail(a);
    // Also on WhatsApp (14 Dec 2026), with the same once-per-problem-per-day rule.
    const { notify } = await import("./notify.server");
    await notify(`probleem: ${a.title}`, a.detail);
    // Counted as mailed even when no mail could go out (no admin address): the banner shows it.
    a.mailed_day = today;
  }
  await save(items);
  return { key: a.key, mailed };
}

/** The problem is solved (the task succeeded again, or articles were approved). */
export async function resolveAlert(key: string) {
  const items = await load();
  const a = items.find((x) => x.key === key && !x.resolved_at);
  if (!a) return { key, resolved: false };
  a.resolved_at = new Date().toISOString();
  await save(items);
  return { key, resolved: true };
}

/** An active feed not imported for this long: alert (one nightly import plus a margin). */
export const FEED_STALE_HOURS = 30;

/**
 * Checks that the nightly property import ran: every active feed (partner feeds and Alnair Dubai)
 * must have a successful import within the last 30 hours. A task that is simply not started never
 * fails, so the workflow alert alone does not catch it (night of 7-8 Dec 2026).
 */
export async function feedCheck(now = new Date()) {
  const db = await admin();
  const r = await db.from("feeds").select("name, last_run_at, last_status").eq("active", true);
  if (r.error) throw new Error(r.error.message);
  const feeds = (r.data ?? []) as {
    name: string;
    last_run_at: string | null;
    last_status: string | null;
  }[];
  const limit = now.getTime() - FEED_STALE_HOURS * 36e5;
  const stale = feeds.filter(
    (f) => !f.last_run_at || Date.parse(f.last_run_at) < limit || f.last_status === "failed",
  );
  const key = "feeds:stale";
  if (!stale.length) {
    await resolveAlert(key);
    return { ok: true, feeds: feeds.length };
  }
  const last = stale
    .map((f) => f.last_run_at)
    .filter(Boolean)
    .sort()
    .at(0);
  const site = (process.env["SITE_URL"] ?? "https://gold-estates.com").replace(/\/$/, "");
  await raiseAlert({
    key,
    title: `Panden niet bijgewerkt: ${stale.length} feed(s) zonder import in ${FEED_STALE_HOURS} uur`,
    detail: `${stale.map((f) => f.name).join(", ")}. Oudste laatste import: ${last ? last.slice(0, 16).replace("T", " ") + " UTC" : "nooit"}. Controleer PMS → Planning (taak Panden-import) en de run in GitHub.`,
    url: `${site}/pms-admin/feeds`,
  });
  return { ok: false, stale: stale.map((f) => f.name) };
}

/** Checks the blog plan: an approved article must be planned within the coming 10 days. */
export async function contentCheck(now = new Date()) {
  try {
    await feedCheck(now);
  } catch (e) {
    console.log(`feed check: ${String(e)}`);
  }
  const { contentPlan } = await import("./content-plan.server");
  const plan = await contentPlan(now);
  const limit = now.getTime() + APPROVED_AHEAD_DAYS * 864e5;
  const approvedSoon = plan.posts.some(
    (p) =>
      p.kind === "article" &&
      p.status === "published" &&
      Date.parse(p.at) > now.getTime() &&
      Date.parse(p.at) <= limit,
  );
  if (approvedSoon) {
    await resolveAlert("content:approved");
    return { ok: true, approvedUntil: plan.approvedUntil, pending: plan.pending };
  }
  const until = plan.approvedUntil
    ? `Het laatste goedgekeurde artikel staat gepland op ${plan.approvedUntil.slice(0, 10)}.`
    : "Er staat geen enkel goedgekeurd artikel meer gepland.";
  const site = (process.env["SITE_URL"] ?? "https://gold-estates.com").replace(/\/$/, "");
  await raiseAlert({
    key: "content:approved",
    title: `Binnen ${APPROVED_AHEAD_DAYS} dagen geen goedgekeurd blogartikel gepland`,
    detail: `${until} ${plan.pending.articlesAll} artikel(s) wachten op goedkeuring in PMS → Blog.`,
    url: `${site}/pms-admin/blog`,
  });
  return { ok: false, approvedUntil: plan.approvedUntil, pending: plan.pending };
}
