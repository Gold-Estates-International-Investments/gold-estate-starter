/**
 * Form-tracking helper for the Gold Estates "Let's talk" lead form.
 *
 * Posts an external_form_submission event to the connected form-tracking
 * source so the submission is joined to the visit's page views. Fire-and-
 * forget from the client; the server function (lead.functions.ts) is the
 * source of truth for CRM writes.
 */

// trackingPayload.formData/formLabels are only for standard CRM field keys.
// Non-standard/custom fields must go through customFields/fileFields/imageDataFields
// using the id returned by register_custom_field. Labels stay human-readable.
type StandardTrackingFieldKey = string;
type RegisteredCustomFieldId = string;
type TrackingCustomField = { value?: unknown; label: string };
type TrackingFileField = { file?: File; label: string };
type TrackingImageDataField = { dataUrl?: string; label: string };

export const TRACKING_IDS = {
  trackingId: "tk_14742615371d457c8d2f70d2e569c41f",
  locationId: "0fu8c2Te17KqLDYyr8RE",
  projectId: "1794307468708265784",
} as const;

/** Custom-field IDs returned by register_custom_field for the non-standard fields. */
export const CUSTOM_FIELD_IDS = {
  interest: "B4tvYAVCGME2y0D9nsoP",
  lookingFor: "Vf28IXb6e9vC0fg7SBta",
  language: "OrHJaaBQItYas6kRLOUL",
} as const;

const INTEREST_LABEL: Record<string, string> = {
  es: "Spain",
  ae: "Dubai",
  both: "Spain & Dubai",
};

export function postTrackingEvent(
  trackingPayload: Record<string, unknown> & {
    formData: Record<StandardTrackingFieldKey, unknown>;
    formLabels: Record<StandardTrackingFieldKey, string>;
  },
  options: {
    customFields?: Record<RegisteredCustomFieldId, TrackingCustomField>;
    fileFields?: Record<RegisteredCustomFieldId, TrackingFileField>;
    imageDataFields?: Record<RegisteredCustomFieldId, TrackingImageDataField>;
  } = {},
) {
  const { customFields = {}, fileFields = {}, imageDataFields = {} } = options;
  const eventPayload = {
    ...trackingPayload,
    formData: { ...trackingPayload.formData },
    formLabels: { ...trackingPayload.formLabels },
  };
  const body = new FormData();

  for (const [key, field] of Object.entries(customFields)) {
    if (field.value === undefined) continue;
    eventPayload.formData[key] = field.value;
    eventPayload.formLabels[key] = field.label;
  }

  for (const [key, field] of Object.entries(imageDataFields)) {
    const dataUrl = field.dataUrl;
    if (!dataUrl) continue;
    if (!dataUrl.startsWith("data:image/")) {
      throw new Error("Image data field must be a data:image/* base64 string");
    }
    eventPayload.formData[key] = dataUrl;
    eventPayload.formLabels[key] = field.label;
  }

  for (const [key, field] of Object.entries(fileFields)) {
    const file = field.file;
    if (!file) continue;
    if (file.size > 50 * 1024 * 1024) {
      throw new Error("File must be 50 MB or smaller");
    }
    eventPayload.formData[key] = {
      filename: file.name,
      size: file.size,
      type: file.type || "application/octet-stream",
    };
    eventPayload.formLabels[key] = field.label;
    body.append(key, file, file.name);
  }

  for (const key of Object.keys(eventPayload.formData)) {
    eventPayload.formLabels[key] ||= key;
  }

  body.append("event", JSON.stringify(eventPayload));

  fetch("https://backend.leadconnectorhq.com/external-tracking/events", {
    method: "POST",
    headers: {
      version: "2021-07-28",
    },
    body,
  }).catch(() => {}); // Fire-and-forget — don't block form UX
}

// Reuse the published site's analytics session (set by /__vibe/analytics.js) so the
// submission joins the visit's page views; fall back to a fresh id when it is absent
// or unreadable (document.cookie throws in a sandboxed iframe).
function getTrackingSessionId() {
  try {
    const sid = document.cookie.match(/(?:^|;\s*)__vibe_sid=([0-9a-f-]{36})(?:;|$)/)?.[1];
    if (sid) return sid;
  } catch {
    // Cookies unavailable (e.g. sandboxed iframe): fall through to a fresh id.
  }
  return crypto.randomUUID();
}

/** "Jan De Smet" → "Jan" / "De Smet" (one word: only a first name). */
const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";
const lastName = (name: string) => name.trim().split(/\s+/).slice(1).join(" ");

export interface LeadFormValues {
  name: string;
  email: string;
  phone: string;
  interest: "es" | "ae" | "both";
  message: string;
  language: string;
  firstName?: string;
  lastName?: string;
}

/**
 * HighLevel → Form submissions. Form ID and form name stay exactly as they were for every form:
 * the GHL workflow (tags, WhatsApp, GOAT webhook) is triggered by them. Giving each form its own
 * ID/name (20-11-2026) silently stopped that workflow for the favourites form. Which form a lead
 * came from is shown at the start of the message ("Looking for") instead.
 */
const FORM_ID = "gold-estates-talk";
const FORM_NAME = "Gold Estates — Let's talk";
const FORM_LABEL = {
  contact: "",
  viewing: "[Bezichtiging / Viewing] ",
  favorites: "[Favorieten / Favourites] ",
} as const;
type FormKind = keyof typeof FORM_LABEL;

export function trackLeadSubmission(values: LeadFormValues, form: FormKind = "contact") {
  const trackingPayload = {
    type: "external_form_submission",
    timestamp: Date.now(),
    // Stable slug — do not change after publish (workflow Form filter uses it;
    // use formName for display renames).
    formId: FORM_ID,
    formData: {
      // Standard CRM keys only.
      first_name: values.firstName || firstName(values.name),
      last_name: values.lastName || lastName(values.name),
      full_name: values.name,
      email: values.email,
      phone: values.phone,
      calendar_notes: FORM_LABEL[form] + values.message,
    },
    formLabels: {
      first_name: "First name",
      last_name: "Last name",
      full_name: "Name",
      email: "Email",
      phone: "Phone",
      calendar_notes: "Looking for",
    },
    url: window.location.href,
    title: document.title,
    path: window.location.pathname,
    userAgent: navigator.userAgent,
    trackingId: TRACKING_IDS.trackingId,
    locationId: TRACKING_IDS.locationId,
    projectId: TRACKING_IDS.projectId,
    sessionId: getTrackingSessionId(),
    properties: {
      deviceType: /Mobile|Android|iPhone/i.test(navigator.userAgent) ? "mobile" : "desktop",
      source: "ai_studio",
      projectId: TRACKING_IDS.projectId,
      formName: FORM_NAME,
    },
  };

  postTrackingEvent(trackingPayload, {
    customFields: {
      [CUSTOM_FIELD_IDS.interest]: {
        value: INTEREST_LABEL[values.interest] ?? values.interest,
        label: "Interest",
      },
      [CUSTOM_FIELD_IDS.lookingFor]: {
        value: FORM_LABEL[form] + values.message,
        label: "Looking for",
      },
      [CUSTOM_FIELD_IDS.language]: {
        value: values.language,
        label: "Language",
      },
    },
  });
}
