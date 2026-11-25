/**
 * Acumbamail (acumbamail.com): second sending service, for the weekly property mails.
 *
 * - The API (sendOne) cannot add headers such as List-Unsubscribe, so weekly mails go out over
 *   SMTP (smtp.acumbamail.com:465). Cloudflare cannot speak SMTP: the site prepares the mails
 *   (runWeekly) and the GitHub Action "Weekly property mails" delivers them
 *   (scripts/mail-smtp/send.mjs), then reports back (reportQueued).
 * - Ramp-up: 200 a day in the first week, doubling every week (ACUMBAMAIL_START = first day,
 *   default: the first Acumbamail mail), at most ACUMBAMAIL_DAILY_MAX (default 15000).
 * - Webhook /api/mail/acumbamail?k=…: bounces and complaints → same unsubscribe logic as Resend.
 * - Subscribers are kept in the Acumbamail list "Woningmails" for later newsletters.
 * Secrets: ACUMBAMAIL_AUTH_TOKEN (API + SMTP password), ACUMBAMAIL_SMTP_USER (login e-mail of
 * the Acumbamail account; used by the GitHub Action).
 */
const API = "https://acumbamail.com/api/1";
const LIST_NAME = "Woningmails";

export const acumbaToken = () => process.env["ACUMBAMAIL_AUTH_TOKEN"] ?? "";
export const acumbaEnabled = () => acumbaToken().length > 10;

async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

/** One API call (form POST, JSON answer). Throws with Acumbamail's message on failure. */
export async function acumba<T = unknown>(
  fn: string,
  params: Record<string, string | number | Record<string, string>> = {},
): Promise<T> {
  const body = new URLSearchParams({ auth_token: acumbaToken(), response_type: "json" });
  for (const [k, v] of Object.entries(params)) {
    if (typeof v === "object")
      for (const [mk, mv] of Object.entries(v)) body.set(`${k}[${mk}]`, mv);
    else body.set(k, String(v));
  }
  const res = await fetch(`${API}/${fn}/`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(20_000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`acumbamail ${fn} ${res.status}: ${text.slice(0, 200)}`);
  try {
    return JSON.parse(text) as T;
  } catch {
    return text as T;
  }
}

/** The webhook's secret key, derived from the token (no extra secret needed). */
export async function webhookKey(): Promise<string> {
  const data = new TextEncoder().encode(`gold-estates-acumba-webhook:${acumbaToken()}`);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return [...hash.slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The "Woningmails" list id (created when missing). */
export async function listId(): Promise<number> {
  const lists = await acumba<Record<string, { name?: string }>>("getLists");
  for (const [id, l] of Object.entries(lists ?? {})) if (l?.name === LIST_NAME) return Number(id);
  const from = process.env["MAIL_FROM"] ?? "";
  const sender = from.match(/<([^>]+)>/)?.[1] ?? from;
  const id = await acumba<number | string>("createList", {
    name: LIST_NAME,
    sender_email: sender || "info@gold-estates.com",
    company: "Gold Estates International Investments",
    country: "Belgium",
    city: "",
    address: "",
    phone: "",
  });
  return Number(id);
}

/** Check + one-time setup: token works, list exists, SMTP webhook points to this site. */
export async function acumbaSetup(site: string) {
  if (!acumbaEnabled()) return { enabled: false };
  const lists = await acumba<Record<string, { name?: string }>>("getLists");
  const list = await listId();
  const credits = await acumba<{ Creditos?: number } | number>("getCreditsSMTP").catch(() => null);
  const callback = `${site.replace(/\/$/, "")}/api/mail/acumbamail?k=${await webhookKey()}`;
  let webhook: unknown = null;
  try {
    webhook = await acumba("configSMTPWebhook", {
      callback_url: callback,
      delivered: 1,
      hard_bounce: 1,
      soft_bounce: 1,
      complain: 1,
      opens: 0,
      click: 0,
      active: 1,
    });
  } catch (err) {
    webhook = `failed: ${String(err).slice(0, 160)}`;
  }
  return {
    enabled: true,
    lists: Object.keys(lists ?? {}).length,
    list,
    credits: typeof credits === "object" && credits ? credits.Creditos : credits,
    webhook,
  };
}

/** Today's Acumbamail allowance (ramp-up: 200, doubling every week). */
export async function acumbaRoom(): Promise<{ cap: number; today: number; room: number }> {
  if (!acumbaEnabled()) return { cap: 0, today: 0, room: 0 };
  const client = await db();
  const max = Number(process.env["ACUMBAMAIL_DAILY_MAX"] ?? 15000) || 15000;
  let start = process.env["ACUMBAMAIL_START"] ? Date.parse(process.env["ACUMBAMAIL_START"]) : NaN;
  if (!Number.isFinite(start)) {
    const first = await client
      .from("mail_log")
      .select("sent_at")
      .eq("provider", "acumbamail")
      .order("sent_at")
      .limit(1)
      .maybeSingle();
    start = first.data ? Date.parse((first.data as { sent_at: string }).sent_at) : Date.now();
  }
  const weeks = Math.max(0, Math.floor((Date.now() - start) / (7 * 864e5)));
  const cap = Math.min(max, 200 * 2 ** Math.min(weeks, 10));
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Brussels",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const r = await client
    .from("mail_log")
    .select("id", { count: "exact", head: true })
    .eq("provider", "acumbamail")
    .gte("sent_at", new Date(`${parts}T00:00:00+01:00`).toISOString())
    .neq("status", "failed");
  const today = r.count ?? 0;
  return { cap, today, room: Math.max(0, cap - today) };
}

/** Keeps the list "Woningmails" in step with the subscribers (new, unsubscribed). */
export async function syncList(limit = 100) {
  if (!acumbaEnabled()) return { synced: 0 };
  const client = await db();
  const id = await listId();
  const rows = await client
    .from("mail_subscribers")
    .select("id, email, first_name, last_name, locale, unsubscribed_at, acumba_state")
    .or(
      "and(unsubscribed_at.is.null,acumba_state.is.null),and(unsubscribed_at.is.null,acumba_state.eq.unsub),and(unsubscribed_at.not.is.null,acumba_state.eq.active)",
    )
    .limit(limit);
  let synced = 0;
  const errors: string[] = [];
  for (const s of (rows.data ?? []) as Array<{
    id: number;
    email: string;
    unsubscribed_at: string | null;
  }>) {
    try {
      if (s.unsubscribed_at) {
        await acumba("unsubscribeSubscriber", { list_id: id, email: s.email });
        await client.from("mail_subscribers").update({ acumba_state: "unsub" }).eq("id", s.id);
      } else {
        await acumba("addSubscriber", {
          list_id: id,
          merge_fields: { email: s.email },
          double_optin: 0,
          update_subscriber: 1,
        });
        await client.from("mail_subscribers").update({ acumba_state: "active" }).eq("id", s.id);
      }
      synced++;
      await new Promise((r) => setTimeout(r, 250)); // API limit: 5 a second
    } catch (err) {
      errors.push(String(err).slice(0, 120));
      if (errors.length >= 5) break;
    }
  }
  return { synced, ...(errors.length ? { errors } : {}) };
}

const RANK: Record<string, number> = {
  queued: 0,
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

/** Events in Acumbamail's webhook call (format not documented: read leniently). */
function eventsOf(payload: unknown): Array<{ email: string; event: string }> {
  const items = Array.isArray(payload)
    ? payload
    : payload &&
        typeof payload === "object" &&
        Array.isArray((payload as { events?: unknown }).events)
      ? (payload as { events: unknown[] }).events
      : [payload];
  const out: Array<{ email: string; event: string }> = [];
  for (const it of items) {
    if (!it || typeof it !== "object") continue;
    const o = it as Record<string, unknown>;
    const email = Object.entries(o)
      .filter(([k]) => /mail|recipient|to/i.test(k))
      .map(([, v]) => String(v ?? ""))
      .find((v) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v));
    const event = String(
      o["event"] ?? o["type"] ?? o["event_type"] ?? o["status"] ?? "",
    ).toLowerCase();
    if (email && event) out.push({ email: email.toLowerCase(), event });
  }
  return out;
}

const statusOf = (event: string) =>
  /complain|spam/.test(event)
    ? "complained"
    : /hard/.test(event)
      ? "bounced"
      : /soft/.test(event)
        ? "delivery_delayed"
        : /deliver/.test(event)
          ? "delivered"
          : /open/.test(event)
            ? "opened"
            : /click/.test(event)
              ? "clicked"
              : null;

/** Acumbamail webhook: status on the latest Acumbamail mail; hard bounce / complaint unsubscribe. */
export async function applyAcumbaEvent(payload: unknown) {
  const client = await db();
  const events = eventsOf(payload);
  let applied = 0;
  for (const e of events) {
    const status = statusOf(e.event);
    if (!status) continue;
    const last = await client
      .from("mail_log")
      .select("id, status, events, subscriber_id")
      .eq("provider", "acumbamail")
      .eq("to_email", e.email)
      .order("sent_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const row = last.data as {
      id: number;
      status: string;
      events: unknown[];
      subscriber_id: number | null;
    } | null;
    if (row) {
      await client
        .from("mail_log")
        .update({
          ...((RANK[status] ?? 0) > (RANK[row.status] ?? 0) ? { status } : {}),
          events: [...(row.events ?? []), { type: status, at: new Date().toISOString() }].slice(
            -30,
          ),
          updated_at: new Date().toISOString(),
        })
        .eq("id", row.id);
      applied++;
    }
    if (status === "bounced" || status === "complained") {
      await client
        .from("mail_subscribers")
        .update({ unsubscribed_at: new Date().toISOString(), unsubscribe_reason: status })
        .eq("email", e.email)
        .is("unsubscribed_at", null);
    }
  }
  return { ok: true, events: events.length, applied };
}
