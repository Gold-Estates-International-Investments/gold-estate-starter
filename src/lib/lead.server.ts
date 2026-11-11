/**
 * Server-only CRM helper for the Gold Estates "Let's talk" lead form.
 *
 * Talks to the HighLevel (leadconnectorhq) CRM REST API on behalf of a
 * submitted lead: upserts a contact (creating or updating by email/phone),
 * tags it "website-lead", stores the interest / "looking for" message /
 * visitor language as custom fields, and opens a sales opportunity.
 *
 * API keys are read from process.env INSIDE these functions (call-time
 * injection on the Worker runtime), never at module scope and never in the
 * client bundle.
 */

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
}

export interface LeadResult {
  ok: boolean;
  /** Set when ok === false — a short reason suitable for the UI. */
  error?: string;
  contactId?: string;
  opportunityId?: string;
}

const INTEREST_LABEL: Record<LeadInput["interest"], string> = {
  es: "Spain",
  ae: "Dubai",
  both: "Spain & Dubai",
};

async function crmFetch(path: string, init: RequestInit, apiKey: string) {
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
    email: lead.email,
    phone: lead.phone || undefined,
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

/** Fetch the first pipeline of the location and its first stage as a default. */
async function getDefaultPipeline(
  apiKey: string,
): Promise<{ pipelineId: string; stageId: string }> {
  const res = await crmFetch(
    `/opportunities/pipelines?locationId=${TRACKING_IDS.locationId}`,
    { method: "GET" },
    apiKey,
  );
  if (!res.ok) {
    const detail = await safeText(res);
    throw new Error(`Pipelines fetch failed (${res.status}): ${detail}`);
  }
  const data = (await res.json()) as {
    pipelines?: Array<{ id: string; stages?: Array<{ id: string }> }>;
  };
  const pipeline = data.pipelines?.[0];
  const stage = pipeline?.stages?.[0];
  if (!pipeline?.id || !stage?.id) {
    throw new Error("No pipeline or stage found for this location");
  }
  return { pipelineId: pipeline.id, stageId: stage.id };
}

/** Create an open opportunity for the lead in the sales pipeline. */
async function createOpportunity(
  contactId: string,
  lead: LeadInput,
  apiKey: string,
): Promise<string | undefined> {
  const { pipelineId, stageId } = await getDefaultPipeline(apiKey);
  const body = {
    pipelineId,
    locationId: TRACKING_IDS.locationId,
    name: `${lead.name} — ${INTEREST_LABEL[lead.interest]}`,
    pipelineStageId: stageId,
    status: "open",
    contactId,
    monetaryValue: 0,
  };

  const res = await crmFetch(
    "/opportunities/",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
    apiKey,
  );

  if (!res.ok) {
    const detail = await safeText(res);
    throw new Error(`Opportunity create failed (${res.status}): ${detail}`);
  }
  const data = (await res.json()) as { id?: string; opportunity?: { id?: string } };
  return data.id ?? data.opportunity?.id;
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
 * Full lead submission: upsert contact, then open an opportunity.
 * Returns a plain DTO for the server function to pass back to the client.
 */
export async function submitLead(lead: LeadInput, extraTags: string[] = []): Promise<LeadResult> {
  const apiKey = process.env["CRM_API_KEY"];
  if (!apiKey) {
    return { ok: false, error: "server" };
  }

  try {
    const contactId = await upsertContact(lead, apiKey, extraTags);
    let opportunityId: string | undefined;
    try {
      opportunityId = await createOpportunity(contactId, lead, apiKey);
    } catch (err) {
      // The contact was created/updated; a failed opportunity is non-fatal, but log it.
      console.error("submitLead: opportunity not created:", err);
    }
    const result: LeadResult = { ok: true, contactId };
    if (opportunityId) result.opportunityId = opportunityId;
    return result;
  } catch (err) {
    console.error("submitLead failed:", err);
    return { ok: false, error: "server" };
  }
}
