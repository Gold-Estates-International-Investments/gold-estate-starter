/**
 * Server-only CRM helper for the Gold Estates "Let's talk" lead form.
 *
 * Talks to the HighLevel (leadconnectorhq) CRM REST API on behalf of a
 * submitted lead: upserts a contact (creating or updating by email/phone),
 * tags it "website-lead", stores the interest / "looking for" message /
 * visitor language as custom fields. No opportunity is created.
 *
 * API keys are read from process.env INSIDE these functions (call-time
 * injection on the Worker runtime), never at module scope and never in the
 * client bundle.
 */
import { airportByCode, airportName } from "@/data/airports";
import { sourceName } from "./lead-tags";
import { phoneForCrm } from "./phone-e164";

const CRM_BASE = "https://services.leadconnectorhq.com";
const API_VERSION = "2021-07-28";

/** IDs returned by register_custom_field for the non-standard form fields. */
export const CUSTOM_FIELD_IDS = {
  interest: "B4tvYAVCGME2y0D9nsoP",
  lookingFor: "Vf28IXb6e9vC0fg7SBta",
  language: "OrHJaaBQItYas6kRLOUL",
} as const;

/** IDs from the connected form-tracking integration. */
export const TRACKING_IDS = {
  trackingId: "tk_14742615371d457c8d2f70d2e569c41f",
  locationId: "0fu8c2Te17KqLDYyr8RE",
  projectId: "1794307468708265784",
} as const;

export interface LeadInput {
  name: string;
  email: string;
  phone: string;
  /** "es" | "ae" | "both" — mapped to a human label before sending. */
  interest: "es" | "ae" | "both";
  /** Free-text "Looking for" message. */
  message: string;
  /** Visitor language code from useI18n().locale.code. */
  language: string;
  /** Browser time zone of the visitor, for the XMS Messenger notification. */
  timezone?: string | undefined;
  firstName?: string | undefined;
  lastName?: string | undefined;
  /** Favourites form: the homes, for the e-mail with the list. */
  items?: import("./mail.server").MailItem[] | undefined;
}

export interface LeadResult {
  ok: boolean;
  /** Set when ok === false — a short reason suitable for the UI. */
  error?: string;
  /** Server only: the CRM's own error message (shown in PMS → Aanvragen). */
  detail?: string;
  contactId?: string;
}

const INTEREST_LABEL: Record<LeadInput["interest"], string> = {
  es: "Spain",
  ae: "Dubai",
  both: "Spain & Dubai",
};

/**
 * The HighLevel key: the secret GHL_PRIVATE_TOKEN (a Private Integration token "pit-…" of the
 * Gold Estates sub-account); the older secret CRM_API_KEY only when that one is not set.
 */
export const ghlKey = () => process.env["GHL_PRIVATE_TOKEN"] || process.env["CRM_API_KEY"] || "";

export async function crmFetch(path: string, init: RequestInit, apiKey: string) {
  return fetch(`${CRM_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Version: API_VERSION,
      Accept: "application/json",
      ...init.headers,
    },
  });
}

/** Upsert a contact; returns the contact id (creates or updates by email/phone). */
async function upsertContact(
  lead: LeadInput,
  apiKey: string,
  extraTags: string[] = [],
): Promise<string> {
  const body = {
    locationId: TRACKING_IDS.locationId,
    name: lead.name,
    // First and last name separately too: the contact list in HighLevel shows these.
    firstName: lead.firstName || (lead.name.trim().split(/\s+/)[0] ?? lead.name),
    lastName: lead.lastName || lead.name.trim().split(/\s+/).slice(1).join(" ") || undefined,
    email: lead.email,
    phone: phoneForCrm(lead.phone) || undefined,
    tags: ["website-lead", ...extraTags],
    customFields: [
      { id: CUSTOM_FIELD_IDS.interest, field_value: INTEREST_LABEL[lead.interest] },
      { id: CUSTOM_FIELD_IDS.lookingFor, field_value: lead.message || "" },
      { id: CUSTOM_FIELD_IDS.language, field_value: lead.language },
    ],
  };

  const res = await crmFetch(
    "/contacts/upsert",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
    apiKey,
  );

  if (!res.ok) {
    const detail = await safeText(res);
    throw new Error(`Contact upsert failed (${res.status}): ${detail}`);
  }

  const data = (await res.json()) as { contact?: { id?: string }; id?: string };
  const id = data.contact?.id ?? data.id;
  if (!id) throw new Error("Contact upsert returned no contact id");
  return id;
}

/**
 * The visitor's message as a Note on the contact (HighLevel → contact → Notes), with the
 * form, page, interest and language. A failed note never fails the lead.
 */
/** The note for a lead: which form and page it came from, interest, language, then the message. */
/** "Vertrekluchthaven: EIN (Eindhoven) · zelf gekozen" from the tags luchthaven-… */
function airportLine(tags: string[]) {
  const code = tags.find((t) => /^luchthaven-[A-Z]{3}$/.test(t))?.slice(11);
  if (!code) return "";
  const a = airportByCode(code);
  const how = tags.includes("luchthaven-gekozen") ? "zelf gekozen" : "automatisch getoond";
  return `Vertrekluchthaven: ${code}${a ? ` (${airportName(a, "nl")})` : ""} · ${how}`;
}

const STYLE_LABEL: Record<string, string> = {
  pioneer: "Pionier (dominant, mensgericht)",
  driver: "Controlerend (dominant, taakgericht)",
  harmonizer: "Faciliterend (meegaand, mensgericht)",
  analyst: "Analytisch (meegaand, taakgericht)",
};

/** Social style of the Meta ad set the lead came through (tag stijl-…, set in sendLead). */
function styleLine(tags: string[]): string {
  const key = tags.find((t) => t.startsWith("stijl-"))?.slice(6) ?? "";
  return STYLE_LABEL[key]
    ? `Sociale stijl: ${STYLE_LABEL[key]}, via adset ${key.toUpperCase()}`
    : "";
}

/** Emoji per "Label: value" line, so the note reads at a glance in HighLevel and GOAT (Bruno). */
const LINE_EMOJI: Array<[RegExp, string]> = [
  [/^Formulier:/, "📋"],
  [/^Pagina:/, "🌐"],
  [/^Bron:/, "📣"],
  [/^Interesse:/, "🏠"],
  [/^Telefoon:/, "📞"],
  [/^Vertrekluchthaven:/, "✈️"],
  [/^Sociale stijl:/, "🧭"],
  [/^Vragenlijst /, "📝"],
  [/^Woning van het formulier:/, "🏠"],
  [/^Woning op de site:/, "🔗"],
  [/^Woning:/, "🏡"],
  [/^Doel:/, "🎯"],
  [/^Gebied:/, "📍"],
  [/^Moet erbij:/, "✨"],
  [/^Slaapkamers:/, "🛏️"],
  [/^Budget:/, "💶"],
  [/^Termijn:/, "⏳"],
  [/^Kreeg na het versturen/, "📅"],
  [/^Betaling:/, "🏦"],
  [/^Passende woningen/, "🔎"],
  [/^Herkomst:/, "↩️"],
  [/^Campagne:/, "📣"],
  [/^Bezoeken:/, "👣"],
  [/^Bekeken woningen:/, "👀"],
  [/^Favorieten:/, "❤️"],
];

/** Puts the matching emoji in front of each known line; other lines stay as they are. */
export function withEmoji(text: string): string {
  return text
    .split("\n")
    .map((line) => {
      const hit = LINE_EMOJI.find(([re]) => re.test(line.trim()));
      return hit ? `${hit[1]} ${line.trim()}` : line;
    })
    .join("\n");
}

export function leadNote(lead: LeadInput, tags: string[], formName?: string, page?: string) {
  const pick = (prefix: string) =>
    tags.find((t) => t.startsWith(prefix))?.slice(prefix.length) ?? "";
  const head = [
    `Formulier: ${formName ?? (pick("form-") || "contact")}`,
    page
      ? `Pagina: https://gold-estates.com${page}`
      : pick("page-")
        ? `Pagina: ${pick("page-")}`
        : "",
    `Bron: ${sourceName(pick("utm-source-") || pick("source-")) || "?"}${pick("utm-campaign-") ? ` · campagne: ${pick("utm-campaign-")}` : ""}`,
    `Interesse: ${INTEREST_LABEL[lead.interest]} · Taal: ${lead.language}${pick("country-") ? ` · Land: ${pick("country-").toUpperCase()}` : ""}`,
    lead.phone ? `Telefoon: ${lead.phone}` : "",
    airportLine(tags),
    styleLine(tags),
  ].filter(Boolean);
  return withEmoji(`${head.join("\n")}\n\n${lead.message || "(geen bericht)"}`);
}

async function addNote(contactId: string, lead: LeadInput, tags: string[], apiKey: string) {
  const body = leadNote(lead, tags);
  try {
    const res = await crmFetch(
      `/contacts/${contactId}/notes`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      },
      apiKey,
    );
    if (!res.ok) console.error("addNote failed", res.status, await safeText(res));
  } catch (err) {
    console.error("addNote failed", err);
  }
}

async function safeText(res: Response): Promise<string> {
  try {
    const t = await res.text();
    return t.slice(0, 300);
  } catch {
    return "";
  }
}

/**
 * Full lead submission: create or update the contact, with its tags (no opportunity).
 * Returns a plain DTO for the server function to pass back to the client.
 */
export async function submitLead(lead: LeadInput, extraTags: string[] = []): Promise<LeadResult> {
  const apiKey = ghlKey();
  if (!apiKey) {
    return { ok: false, error: "server" };
  }

  try {
    const contactId = await upsertContact(lead, apiKey, extraTags);
    await addNote(contactId, lead, extraTags, apiKey);
    return { ok: true, contactId };
  } catch (err) {
    console.error("submitLead failed:", err);
    return { ok: false, error: "server", detail: String(err).slice(0, 500) };
  }
}
