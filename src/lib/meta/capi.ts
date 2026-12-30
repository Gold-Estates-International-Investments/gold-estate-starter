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

/** Only leads that agreed to the consent text (db/pms/078) and are not tests. */
export function mayBeSent(lead: Pick<CapiLead, "consent_at" | "is_test">): boolean {
  return Boolean(lead.consent_at) && !lead.is_test;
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
  const first = lead.first_name ?? (lead.name ?? "").trim().split(/\s+/)[0] ?? "";
  const last = lead.last_name ?? (lead.name ?? "").trim().split(/\s+/).slice(1).join(" ");
  const user: Record<string, unknown> = {};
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

export function isTooOld(at: Date, now = new Date()): boolean {
  return (now.getTime() - at.getTime()) / 1000 > MAX_EVENT_AGE_S;
}

/** The external_id of a lead (hashed), the same in the pixel, the website Lead and buildEvent. */
export const leadExternalId = (leadId: number) => sha256(`gold-estates-lead-${leadId}`);

/** A browser event id from the questionnaire (crypto.randomUUID or similar). */
export const isEventId = (v: unknown): v is string =>
  typeof v === "string" && /^[A-Za-z0-9-]{8,64}$/.test(v);

/**
 * The website "Lead" for the Conversions API: the same event_id as the pixel Lead of the
 * questionnaires in the browser (Meta keeps one of the two), but with the hashed e-mail, phone,
 * first and last name, country and external_id the pixel event lacks. Only sent when the
 * visitor agreed (marketing cookies or the box in the form; the browser only makes an event id
 * then).
 */
export async function buildWebLeadEvent(input: {
  eventId: string;
  at: Date;
  form: string;
  externalId?: string | null;
  lead: {
    name: string;
    firstName?: string | null | undefined;
    lastName?: string | null | undefined;
    email: string;
    phone?: string | null | undefined;
    country?: string | null | undefined;
  };
  url?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  fbc?: string | null;
  fbp?: string | null;
}): Promise<Record<string, unknown>> {
  const { lead } = input;
  const first = lead.firstName || (lead.name ?? "").trim().split(/\s+/)[0] || "";
  const last = lead.lastName || (lead.name ?? "").trim().split(/\s+/).slice(1).join(" ");
  const user: Record<string, unknown> = {};
  const email = normEmail(lead.email);
  if (email) user["em"] = [await sha256(email)];
  const phone = normPhone(lead.phone, lead.country);
  if (phone) user["ph"] = [await sha256(phone)];
  if (normName(first)) user["fn"] = [await sha256(normName(first))];
  if (normName(last)) user["ln"] = [await sha256(normName(last))];
  if (lead.country && /^[a-z]{2}$/i.test(lead.country))
    user["country"] = [await sha256(lead.country.toLowerCase())];
  if (input.externalId) user["external_id"] = [input.externalId];
  if (input.ip) user["client_ip_address"] = input.ip;
  if (input.userAgent) user["client_user_agent"] = input.userAgent;
  if (input.fbc) user["fbc"] = input.fbc;
  if (input.fbp) user["fbp"] = input.fbp;
  return {
    event_name: "Lead",
    event_time: Math.floor(input.at.getTime() / 1000),
    event_id: input.eventId,
    action_source: "website",
    ...(input.url ? { event_source_url: input.url } : {}),
    user_data: user,
    custom_data: {
      content_name: input.form,
      content_category: input.form.startsWith("vragenlijst") ? "vragenlijst" : "website",
    },
  };
}
