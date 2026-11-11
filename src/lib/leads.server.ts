/**
 * Server-only safety net for website leads (db/pms/018_leads.sql): every enquiry is stored
 * before it goes to HighLevel, so a CRM hiccup never loses a lead. Failed ones are sent again
 * by retryLeads() (nightly, through the import endpoint).
 */
import { submitLead, type LeadInput, type LeadResult } from "./lead.server";

async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

const TAG_UNVERIFIED = "website-lead-unverified";

/** Stores the lead; returns its id, or null when the table is not there (before 018). */
async function store(lead: LeadInput, form: string, verified: boolean | null) {
  try {
    const client = await db();
    const { data, error } = await client
      .from("leads")
      .insert({
        form,
        name: lead.name,
        email: lead.email,
        phone: lead.phone || null,
        interest: lead.interest,
        message: lead.message || null,
        language: lead.language,
        verified,
      })
      .select("id")
      .single();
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
          : { crm_status: "failed", crm_error: result.error ?? "unknown", attempts },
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
): Promise<LeadResult> {
  const id = await store(lead, form, verified);
  const tags = verified === false ? [TAG_UNVERIFIED] : [];
  const result = await submitLead(lead, tags);
  if (id != null) {
    await mark(id, result, 1);
    if (!result.ok) return { ok: true };
  }
  return result;
}

/** Sends stored leads that did not reach HighLevel yet (up to 7 days old, 10 attempts). */
export async function retryLeads(limit = 25) {
  const client = await db();
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const { data, error } = await client
    .from("leads")
    .select("id, name, email, phone, interest, message, language, verified, attempts")
    .neq("crm_status", "sent")
    .lt("attempts", 10)
    .gte("created_at", since)
    .order("created_at")
    .limit(limit);
  if (error) throw new Error(error.message);
  let sent = 0;
  let failed = 0;
  for (const row of (data ?? []) as Array<{
    id: number;
    name: string;
    email: string;
    phone: string | null;
    interest: string | null;
    message: string | null;
    language: string | null;
    verified: boolean | null;
    attempts: number;
  }>) {
    const lead: LeadInput = {
      name: row.name,
      email: row.email,
      phone: row.phone ?? "",
      interest: (row.interest as LeadInput["interest"]) ?? "both",
      message: row.message ?? "",
      language: row.language ?? "en",
    };
    const result = await submitLead(lead, row.verified === false ? [TAG_UNVERIFIED] : []);
    await mark(row.id, result, row.attempts + 1);
    if (result.ok) sent++;
    else failed++;
  }
  return { checked: (data ?? []).length, sent, failed };
}
