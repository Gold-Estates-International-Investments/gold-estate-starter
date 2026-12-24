/**
 * Form ID and name for every form that sends a lead, used everywhere: HighLevel → Form
 * submissions, the cloud database (PMS → Aanvragen), the tags (form-<key>) and XMS Messenger
 * (source, data.form_id, data.form_name, data.tags), which handles WhatsApp, tags and GOAT.
 *
 * Nothing to register: any form key sent with sendLead({ form: "<key>" }) automatically gets
 * its own ID "gold-estates-<key>" and name "Gold Estates — <Key>". The first three forms below keep
 * the IDs they already had, so nothing changes for them.
 */
const KNOWN: Record<string, { id: string; name: string }> = {
  contact: { id: "gold-estates-talk", name: "Gold Estates — Let's talk" },
  viewing: { id: "gold-estates-viewing", name: "Gold Estates — Viewing request" },
  favorites: { id: "gold-estates-favorites", name: "Gold Estates — Favourites" },
  // Campaign page of the penthouse: a buyer for it, or an ordinary lead with another budget.
  "vragenlijst-pure-sea": {
    id: "gold-estates-vragenlijst-pure-sea",
    name: "Gold Estates — PURE SEA Penthouse 3.07",
  },
  "vragenlijst-pure-sea-hoger-budget": {
    id: "gold-estates-vragenlijst-pure-sea-hoger-budget",
    name: "Gold Estates — PURE SEA Penthouse 3.07, hoger budget",
  },
  "vragenlijst-pure-sea-chat": {
    id: "gold-estates-vragenlijst-pure-sea-chat",
    name: "Gold Estates — PURE SEA Penthouse 3.07, via chat",
  },
  "vragenlijst-pure-sea-ander-budget": {
    id: "gold-estates-vragenlijst-pure-sea-ander-budget",
    name: "Gold Estates — Gewone lead via Pure Sea-campagne",
  },
};

/** "newsletter-dubai" → "Newsletter dubai" */
const label = (key: string) => (key.charAt(0).toUpperCase() + key.slice(1)).replace(/[-_]+/g, " ");

export function formInfo(key: string): { id: string; name: string } {
  const k = (key || "contact").toLowerCase();
  return KNOWN[k] ?? { id: `gold-estates-${k}`, name: `Gold Estates — ${label(k)}` };
}
