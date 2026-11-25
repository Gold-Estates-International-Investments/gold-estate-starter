/**
 * Server-only safety net for website leads (db/pms/018_leads.sql): every enquiry is stored
 * before it goes to HighLevel, so a CRM hiccup never loses a lead. Failed ones are sent again
 * by retryLeads() (nightly, through the import endpoint).
 */
import { leadNote, submitLead, type LeadInput, type LeadResult } from "./lead.server";
import { formInfo } from "./forms";
import { getRequest } from "@tanstack/react-start/server";
import { xms, describeVisitor } from "@/server/xms-messenger";

async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

const TAG_UNVERIFIED = "website-lead-unverified";

/** Stores the lead; returns its id, or null when the table is not there (before 018). */
async function store(
  lead: LeadInput,
  form: string,
  verified: boolean | null,
  tags: string[],
  page: string | undefined,
) {
  try {
    const client = await db();
    const row = {
      form,
      name: lead.name,
      email: lead.email,
      phone: lead.phone || null,
      interest: lead.interest,
      message: lead.message || null,
      language: lead.language,
      verified,
    };
    let { data, error } = await client
      .from("leads")
      .insert({ ...row, tags, page: page ?? null })
      .select("id")
      .single();
    // Before db/pms/045 there are no tags/page columns.
    if (error && /tags|page/.test(error.message))
      ({ data, error } = await client.from("leads").insert(row).select("id").single());
    if (error) throw error;
    return (data as { id: number }).id;
  } catch (err) {
    console.error("leads: could not store lead", err);
    return null;
  }
}

async function mark(id: number, result: LeadResult, attempts: number) {
  try {
    const client = await db();
    await client
      .from("leads")
      .update(
        result.ok
          ? {
              crm_status: "sent",
              crm_contact_id: result.contactId ?? null,
              crm_error: null,
              attempts,
              sent_at: new Date().toISOString(),
            }
          : {
              crm_status: "failed",
              crm_error: (result.detail ?? result.error ?? "unknown").slice(0, 500),
              attempts,
            },
      )
      .eq("id", id);
  } catch (err) {
    console.error("leads: could not update lead", id, err);
  }
}

/**
 * Store, then send to HighLevel. The visitor gets "ok" as soon as the lead is safely stored,
 * even if HighLevel fails (the nightly retry takes over).
 */
export async function acceptLead(
  lead: LeadInput,
  form: string,
  verified: boolean | null,
  tags: string[] = [],
  page?: string,
): Promise<LeadResult> {
  const id = await store(lead, form, verified, tags, page);
  const result = await submitLead(lead, [...tags, ...(verified === false ? [TAG_UNVERIFIED] : [])]);
  if (id != null) await mark(id, result, 1);
  // XMS Messenger: notify staff on WhatsApp about the new lead. Never breaks the form.
  // Runs regardless of whether the CRM accepted the lead — it is an independent notification
  // channel, so a CRM outage (or a rejected API key) must not silence the WhatsApp alert.
  try {
    const visitor = await describeVisitor(getRequest(), {
      timezone: lead.timezone,
      onSiteTimezones: ["Atlantic/Canary"],
    });
    // Everything XMS needs for the WhatsApp messages, the tags and the GOAT webhook: which form
    // (own ID and name per form, src/lib/forms.ts), all tags, the page and a ready-made note.
    const info = formInfo(form);
    await xms.newLead({
      name: lead.name,
      phone: lead.phone,
      email: lead.email,
      // Unchanged source: XMS Messenger's rules (tags, GOAT) may key on it. The form is in data.
      source: "gold-estates-website",
      ...(id != null ? { externalRef: `lead-${id}` } : {}),
      data: {
        form: form,
        form_id: info.id,
        form_name: info.name,
        tags: ["website-lead", ...tags],
        first_name: lead.firstName ?? null,
        last_name: lead.lastName ?? null,
        interest: lead.interest,
        message: lead.message,
        language: lead.language,
        page: page ?? null,
        current_location: visitor.label,
        note: leadNote(lead, tags, info.name, page),
      },
    });
  } catch (err) {
    console.error("xms: could not register lead", err);
  }
  // Favourites: the promised e-mail with the list, from our own address (src/lib/mail.server.ts).
  if (form === "favorites" && lead.items?.length) {
    try {
      const { favoritesMail, sendMail } = await import("./mail.server");
      const mail = favoritesMail({
        locale: lead.language,
        firstName: lead.firstName ?? lead.name.split(" ")[0] ?? "",
        items: lead.items,
      });
      const r = await sendMail({ to: lead.email, ...mail });
      if (!r.sent) console.error("favourites mail not sent:", r.error);
      const { logMail } = await import("./weekly-mail.server");
      await logMail({
        kind: "favorites",
        to: lead.email,
        subject: mail.subject,
        resendId: r.id,
        error: r.error,
      });
    } catch (err) {
      console.error("favourites mail failed", err);
    }
  }
  // The visitor gets "ok" as soon as the lead is safely stored, even if the CRM failed
  // (the nightly retry takes over). The CRM's own error text stays on the server only.
  if (id != null && !result.ok) return { ok: true };
  const { detail: _detail, ...visible } = result;
  return visible;
}

/** Sends stored leads that did not reach HighLevel yet (up to 7 days old, 10 attempts). */
export async function retryLeads(limit = 25) {
  const client = await db();
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const columns = "id, name, email, phone, interest, message, language, verified, attempts";
  const query = (cols: string) =>
    client
      .from("leads")
      .select(cols)
      .neq("crm_status", "sent")
      .lt("attempts", 10)
      .gte("created_at", since)
      .order("created_at")
      .limit(limit);
  let { data, error } = await query(`${columns}, tags`);
  // Before db/pms/045 there is no tags column.
  if (error && /tags/.test(error.message)) ({ data, error } = await query(columns));
  if (error) throw new Error(error.message);
  let sent = 0;
  let failed = 0;
  for (const row of (data ?? []) as unknown as Array<{
    id: number;
    name: string;
    email: string;
    phone: string | null;
    interest: string | null;
    message: string | null;
    language: string | null;
    verified: boolean | null;
    attempts: number;
    tags?: string[] | null;
  }>) {
    const lead: LeadInput = {
      name: row.name,
      email: row.email,
      phone: row.phone ?? "",
      interest: (row.interest as LeadInput["interest"]) ?? "both",
      message: row.message ?? "",
      language: row.language ?? "en",
    };
    const result = await submitLead(lead, [
      ...(row.tags ?? []),
      ...(row.verified === false ? [TAG_UNVERIFIED] : []),
    ]);
    await mark(row.id, result, row.attempts + 1);
    if (result.ok) sent++;
    else failed++;
  }
  return { checked: (data ?? []).length, sent, failed };
}
