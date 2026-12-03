/**
 * Conversions API events for qualified leads and sales (docs/meta-ads.md §6). Pure apart from
 * Web Crypto (available in Workers and Node): normalising, hashing and building the event.
 * Sending is in capi.server.ts. Tested in capi.test.ts.
 */

export type CapiEventName = "QualifiedLead" | "Purchase";

export interface CapiLead {
  id: number;
  name: string | null;
  first_name?: string | null;
  last_name?: string | null;
  email: string | null;
  phone: string | null;
  country?: string | null;
  consent_at: string | null;
  is_test?: boolean | null;
  fbc?: string | null;
  fbp?: string | null;
  meta_leadgen_id?: string | null;
  page?: string | null;
  lead_source?: string | null;
}

export async function sha256(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const normEmail = (e: string | null | undefined) => (e ?? "").trim().toLowerCase();

/**
 * Digits only with country code, no leading zeros or "+": "+32 470 12 34 56" → "32470123456",
 * "0470 12 34 56" with country BE → "32470123456". Unknown country and a local number: null.
 */
export function normPhone(p: string | null | undefined, country?: string | null): string | null {
  const raw = (p ?? "").trim();
  if (!raw) return null;
  let digits = raw.replace(/\D/g, "");
  if (raw.startsWith("+")) return digits.length >= 8 ? digits : null;
  if (digits.startsWith("00")) return digits.slice(2).length >= 8 ? digits.slice(2) : null;
  const codes: Record<string, string> = { be: "32", nl: "31", es: "34", fr: "33", de: "49" };
  const code = codes[(country ?? "").toLowerCase()];
  if (digits.startsWith("0") && code) digits = code + digits.replace(/^0+/, "");
  else if (!code) return digits.length >= 10 ? digits : null;
  return digits.length >= 8 ? digits : null;
}

/** Lowercase, no accents or punctuation (Meta's rule for fn/ln). */
export const normName = (n: string | null | undefined) =>
  (n ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");

/**
 * A lead from a Meta instant form without our consent box (decision Bruno, 3 Dec 2026): it may be
 * sent, but with Meta's own lead ID only and no contact details. Meta already knows that person
 * from its own form.
 */
export function isLeadIdOnly(
  lead: Pick<CapiLead, "consent_at" | "lead_source" | "meta_leadgen_id">,
): boolean {
  return !lead.consent_at && lead.lead_source === "meta_form" && Boolean(lead.meta_leadgen_id);
}

/**
 * Never tests. Leads that agreed to the consent text (db/pms/078), or Meta form leads with a
 * lead ID (sent with that ID only, see isLeadIdOnly).
 */
export function mayBeSent(
  lead: Pick<CapiLead, "consent_at" | "is_test" | "lead_source" | "meta_leadgen_id">,
): boolean {
  if (lead.is_test) return false;
  return Boolean(lead.consent_at) || isLeadIdOnly(lead);
}

export const eventId = (leadId: number, name: CapiEventName) => `pms-lead-${leadId}-${name}`;

/** Meta refuses events older than 7 days. */
export const MAX_EVENT_AGE_S = 7 * 24 * 3600;

export async function buildEvent(
  lead: CapiLead,
  name: CapiEventName,
  at: Date,
  opts: { value?: number | null; now?: Date } = {},
): Promise<Record<string, unknown>> {
  if (!mayBeSent(lead)) throw new Error("Lead zonder toestemming of testlead: niet versturen.");
  const user: Record<string, unknown> = {};
  if (isLeadIdOnly(lead)) user["lead_id"] = lead.meta_leadgen_id;
  else await addIdentifiers(user, lead);

  const custom: Record<string, unknown> = {
    event_source: "crm",
    lead_event_source: "Gold Estates PMS",
  };
  if (name === "Purchase") {
    custom["currency"] = "EUR";
    custom["value"] = opts.value && opts.value > 0 ? Math.round(opts.value) : 0;
  }
  return {
    event_name: name,
    event_time: Math.floor(at.getTime() / 1000),
    event_id: eventId(lead.id, name),
    action_source: "system_generated",
    user_data: user,
    custom_data: custom,
  };
}

/** Hashed contact details, click IDs and our own ID, for leads that gave consent. */
async function addIdentifiers(user: Record<string, unknown>, lead: CapiLead) {
  const first = lead.first_name ?? (lead.name ?? "").trim().split(/\s+/)[0] ?? "";
  const last = lead.last_name ?? (lead.name ?? "").trim().split(/\s+/).slice(1).join(" ");
  const email = normEmail(lead.email);
  if (email) user["em"] = [await sha256(email)];
  const phone = normPhone(lead.phone, lead.country);
  if (phone) user["ph"] = [await sha256(phone)];
  if (normName(first)) user["fn"] = [await sha256(normName(first))];
  if (normName(last)) user["ln"] = [await sha256(normName(last))];
  if (lead.country && /^[a-z]{2}$/i.test(lead.country))
    user["country"] = [await sha256(lead.country.toLowerCase())];
  if (lead.fbc) user["fbc"] = lead.fbc;
  if (lead.fbp) user["fbp"] = lead.fbp;
  if (lead.meta_leadgen_id) user["lead_id"] = lead.meta_leadgen_id;
  user["external_id"] = [await sha256(`gold-estates-lead-${lead.id}`)];
}

export function isTooOld(at: Date, now = new Date()): boolean {
  return (now.getTime() - at.getTime()) / 1000 > MAX_EVENT_AGE_S;
}
