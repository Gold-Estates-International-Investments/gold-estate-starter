/**
 * Every form on the website that sends a lead. Each has its own ID and name, used everywhere:
 * HighLevel → Form submissions, the cloud database (PMS → Aanvragen), the tags (form-<key>) and
 * XMS Messenger (data.form_id / data.form_name / data.tags), which sends the WhatsApp messages,
 * sets the tags and calls the GOAT webhook.
 *
 * A NEW FORM: add one line here and send it with sendLead({ ..., form: "<key>" }) and
 * trackLeadSubmission(values, "<key>"). It then follows the whole flow automatically.
 * Do not change an existing ID: reports and automations in XMS/GHL may use it.
 */
export const FORMS = {
  contact: { id: "gold-estates-talk", name: "Gold Estates — Let's talk" },
  viewing: { id: "gold-estates-viewing", name: "Gold Estates — Viewing request" },
  favorites: { id: "gold-estates-favorites", name: "Gold Estates — Favourites" },
} as const;

export type FormKey = keyof typeof FORMS;
export const FORM_KEYS = Object.keys(FORMS) as [FormKey, ...FormKey[]];

export const formInfo = (key: string) =>
  key in FORMS
    ? FORMS[key as FormKey]
    : { id: `gold-estates-${key}`, name: `Gold Estates — ${key}` };
