/**
 * Server-only safety net for website leads (db/pms/018_leads.sql): every enquiry is stored
 * before it goes to HighLevel, so a CRM hiccup never loses a lead. Failed ones are sent again
 * by retryLeads() (nightly, through the import endpoint).
 */
import {
  ghlKey,
  leadNote,
  submitLead,
  withEmoji,
  type LeadInput,
  type LeadResult,
} from "./lead.server";
import { formInfo } from "./forms";
import type { XmsJourney } from "./xms-journey";
import type { Locale } from "@/i18n";
import { getRequest } from "@tanstack/react-start/server";
import { xms, describeVisitor } from "@/server/xms-messenger";

async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

const TAG_UNVERIFIED = "website-lead-unverified";

/** Where a website lead came from (Meta ad, UTM, pixel cookies), from sendLead. */
export interface LeadOrigin {
  campaign_id?: string | undefined;
  adset_id?: string | undefined;
  ad_id?: string | undefined;
  fbclid?: string | undefined;
  clicked_at?: number | undefined;
  utm_source?: string | undefined;
  utm_medium?: string | undefined;
  utm_campaign?: string | undefined;
  utm_content?: string | undefined;
  utm_term?: string | undefined;
  fbp?: string | undefined;
  fbc?: string | undefined;
  country?: string | undefined;
}

/**
 * Saves the origin of a lead and the home it was about (db/pms/086). Never breaks the form:
 * before 086 the columns do not exist and nothing happens.
 */
async function storeOrigin(
  id: number,
  origin: LeadOrigin | undefined,
  propertyRef: string | undefined,
) {
  try {
    const client = await db();
    const { fbcFromClick } = await import("./meta/attribution");
    const blank = (v: string | undefined) => (v && v.trim() ? v.trim() : null);
    let propertyId: number | null = null;
    if (propertyRef) {
      const ref = propertyRef.trim().slice(0, 80);
      for (const col of ["reference", "legacy_reference"]) {
        const { data } = await client.from("properties").select("id").eq(col, ref).limit(1);
        propertyId = (data as Array<{ id: number }> | null)?.[0]?.id ?? null;
        if (propertyId) break;
      }
    }
    const country = blank(origin?.country);
    await client
      .from("leads")
      .update({
        lead_source: "website",
        meta_campaign_id: blank(origin?.campaign_id),
        meta_adset_id: blank(origin?.adset_id),
        meta_ad_id: blank(origin?.ad_id),
        fbclid: blank(origin?.fbclid),
        // The pixel's _fbc cookie when there is one, else built from the click ID.
        fbc:
          blank(origin?.fbc) ??
          fbcFromClick(blank(origin?.fbclid), origin?.clicked_at ?? Date.now()),
        fbp: blank(origin?.fbp),
        utm_source: blank(origin?.utm_source),
        utm_medium: blank(origin?.utm_medium),
        utm_campaign: blank(origin?.utm_campaign),
        utm_content: blank(origin?.utm_content),
        utm_term: blank(origin?.utm_term),
        country:
          country && /^[A-Z]{2}$/i.test(country) && country !== "XX" ? country.toUpperCase() : null,
        property_id: propertyId,
      })
      .eq("id", id);
  } catch {
    // Before db/pms/086: no origin columns yet.
  }
}

/** The consent this person agreed to: version, language, exact text and time (db/pms/078). */
async function consentColumns(language: string) {
  try {
    const [{ dictionaries }, { CONSENT_VERSION, consentPlain }] = await Promise.all([
      import("@/i18n"),
      import("./consent-version"),
    ]);
    const dict =
      (dictionaries as Record<string, { talk: { consent: string } }>)[language] ?? dictionaries.nl;
    return {
      consent_version: CONSENT_VERSION,
      consent_locale: language,
      consent_text: consentPlain(dict.talk.consent),
      consent_at: new Date().toISOString(),
    };
  } catch {
    return {};
  }
}

/**
 * Stores the lead in one insert (with consent, tags, page and airport); returns its id, or
 * null when it could not be stored. Older databases lack some columns: then it is stored
 * with fewer columns (consent before 078, airport before 054, tags/page before 045).
 */
async function store(
  lead: LeadInput,
  form: string,
  verified: boolean | null,
  tags: string[],
  page: string | undefined,
  airport?: { code: string; chosen: boolean },
): Promise<number | null> {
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
    const consent = await consentColumns(lead.language);
    const withAirport = airport ? { airport: airport.code, airport_chosen: airport.chosen } : {};
    const tries = [
      { ...row, tags, page: page ?? null, ...withAirport, ...consent },
      { ...row, tags, page: page ?? null, ...withAirport },
      { ...row, tags, page: page ?? null },
      row,
    ];
    let lastError: unknown = null;
    for (const values of tries) {
      const { data, error } = await client.from("leads").insert(values).select("id").single();
      if (!error) return (data as { id: number }).id;
      lastError = error;
      // Only a missing column is worth a smaller insert; anything else is a real failure.
      if (!/column|schema cache|consent|airport|tags|page/i.test(error.message)) break;
    }
    throw lastError;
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

/** Tag (and PMS label "limiet bereikt") of a request over the abuse limit: stored for review,
 *  never sent to HighLevel or XMS Messenger, skipped by the nightly retry. */
export const TAG_LIMITED = "limiet-bereikt";

/**
 * Is the same request (same e-mail, form and page) already stored in the last 2 minutes?
 * A double click or a second tap: answered "thank you" without a second lead.
 */
export async function isDuplicate(
  email: string,
  form: string,
  page: string | undefined,
): Promise<boolean> {
  try {
    const client = await db();
    const since = new Date(Date.now() - 2 * 60_000).toISOString();
    let q = client
      .from("leads")
      .select("id")
      .ilike(
        "email",
        email.trim().replace(/[\\%_]/g, (c) => `\\${c}`),
      )
      .eq("form", form)
      .gte("created_at", since)
      .limit(1);
    q = page ? q.eq("page", page) : q.is("page", null);
    const { data, error } = await q;
    if (error) return false;
    return (data ?? []).length > 0;
  } catch {
    return false;
  }
}

export interface LeadDelivery {
  lead: LeadInput;
  form: string;
  verified: boolean | null;
  tags: string[];
  page?: string | undefined;
  airport?: { code: string; chosen: boolean } | undefined;
  journey?: XmsJourney | null | undefined;
  origin?: LeadOrigin | undefined;
}

/**
 * Step 1, while the visitor waits: store the lead. Returns its id, or null when the database
 * could not take it (then deliverLead must run before answering, so the lead is not lost).
 */
export async function storeLead(d: LeadDelivery): Promise<number | null> {
  return store(d.lead, d.form, d.verified, d.tags, d.page, d.airport);
}

/**
 * Step 2, after the answer (runInBackground): origin, HighLevel and XMS Messenger. A failed
 * HighLevel send stays 'failed' and the nightly retry (retryLeads) sends it again.
 */
export async function deliverLead(id: number | null, d: LeadDelivery): Promise<LeadResult> {
  const { lead, form, verified, tags, page, airport, journey, origin } = d;
  const [, result] = await Promise.all([
    id != null ? storeOrigin(id, origin, journey?.property_ref) : Promise.resolve(),
    submitLead(lead, [...tags, ...(verified === false ? [TAG_UNVERIFIED] : [])]),
  ]);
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
    // The home of the form at its fixed address (db/pms/089), in the visitor's language.
    let propertyUrl = "";
    if (journey?.property_ref) {
      try {
        const { propertyHref } = await import("./property-urls.server");
        const { siteUrl } = await import("./site-url.server");
        const code = (
          ["nl", "nl-be", "en", "fr", "fr-be", "es", "pl", "de"].includes(lead.language)
            ? lead.language
            : "nl-be"
        ) as Locale;
        propertyUrl = `${siteUrl()}${await propertyHref(code, journey.property_ref)}`;
      } catch {
        propertyUrl = "";
      }
    }
    // The visitor's journey as a readable note (stap 4a): one fact per line.
    const journeyNote = journey
      ? [
          journey.property_title
            ? `Woning van het formulier: ${[
                journey.property_title,
                journey.property_ref,
                journey.property_price,
              ]
                .filter(Boolean)
                .join(", ")}`
            : "",
          propertyUrl ? `Woning op de site: ${propertyUrl}` : "",
          journey.page_url ? `Pagina: ${journey.page_url}` : "",
          journey.referrer ? `Herkomst: ${journey.referrer}` : "",
          journey.utm_campaign || journey.utm_source
            ? `Campagne: ${[journey.utm_source, journey.utm_medium, journey.utm_campaign]
                .filter(Boolean)
                .join(" / ")}`
            : "",
          journey.visits
            ? `Bezoeken: ${journey.visits}${journey.first_visit ? ` (eerste bezoek: ${journey.first_visit})` : ""}`
            : "",
          journey.viewed
            ? `Bekeken woningen: ${journey.viewed_count ?? "?"} — ${journey.viewed}`
            : "",
          journey.favorites_count ? `Favorieten: ${journey.favorites_count}` : "",
          journey.budget_hint ? `Budget: ${journey.budget_hint}` : "",
        ]
          .filter(Boolean)
          .join("\n")
      : "";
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
        departure_airport: airport?.code ?? null,
        departure_airport_chosen: airport ? airport.chosen : null,
        note:
          leadNote(lead, tags, info.name, page) +
          (journeyNote ? `\n\n${withEmoji(journeyNote)}` : ""),
        // The visitor's search behaviour (stap 4a): only what the browser sent, all as text.
        ...Object.fromEntries(
          Object.entries(journey ?? {}).filter(([, v]) => v != null && v !== ""),
        ),
      },
    });
  } catch (err) {
    console.error("xms: could not register lead", err);
  }
  return result;
}

/** Sends stored leads that did not reach HighLevel yet (up to 7 days old, 10 attempts). */
export async function retryLeads(limit = 25) {
  const client = await db();
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const columns = "id, name, email, phone, interest, message, language, verified, attempts";
  const query = (cols: string, checked = true) => {
    let q = client
      .from("leads")
      .select(cols)
      .lt("attempts", 10)
      .gte("created_at", since)
      .order("created_at")
      .limit(limit);
    // From db/pms/065: leads found in HighLevel or marked handled in the PMS are done.
    q = checked
      ? q.not("crm_status", "in", "(sent,found)").is("handled_at", null)
      : q.neq("crm_status", "sent");
    // Requests over the abuse limit wait for a person in PMS → Aanvragen (db/pms/045: tags).
    if (cols.includes("tags")) q = q.not("tags", "cs", `{${TAG_LIMITED}}`);
    return q;
  };
  let { data, error } = await query(`${columns}, tags`);
  // Before db/pms/065 (handled_at) and 045 (tags).
  if (error && /handled_at|found/.test(error.message))
    ({ data, error } = await query(`${columns}, tags`, false));
  if (error && /tags/.test(error.message)) ({ data, error } = await query(columns, false));
  if (error) throw new Error(error.message);
  let sent = 0;
  let failed = 0;
  // Why sending failed (for the log of the GitHub Action), without names or addresses.
  const reasons = new Map<string, number>();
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
    // Already in HighLevel (through XMS Messenger or GOAT)? Then do not send it a second time.
    try {
      const { findInHighLevel } = await import("./pms/lead-check.server");
      const hl = await findInHighLevel(row.email, row.phone);
      if (hl) {
        await client
          .from("leads")
          .update({
            crm_status: "found",
            crm_contact_id: hl.id,
            crm_checked_at: new Date().toISOString(),
          })
          .eq("id", row.id);
        sent++;
        continue;
      }
    } catch {
      // HighLevel search not possible: send as before.
    }
    const result = await submitLead(lead, [
      ...(row.tags ?? []),
      ...(row.verified === false ? [TAG_UNVERIFIED] : []),
    ]);
    await mark(row.id, result, row.attempts + 1);
    if (result.ok) sent++;
    else {
      failed++;
      const why = (
        ghlKey() ? (result.detail ?? result.error ?? "unknown") : "GHL_PRIVATE_TOKEN ontbreekt"
      )
        .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "<e-mail>")
        .replace(/\+?\d[\d\s-]{6,}\d/g, "<nummer>")
        .slice(0, 160);
      reasons.set(why, (reasons.get(why) ?? 0) + 1);
    }
  }
  return {
    checked: (data ?? []).length,
    sent,
    failed,
    ...(reasons.size ? { reasons: Object.fromEntries(reasons) } : {}),
  };
}
