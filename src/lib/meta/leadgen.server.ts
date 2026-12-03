/**
 * Meta lead form (instant form) leads into the PMS (docs/meta-ads.md §4). Today these go straight
 * to HighLevel/GOAT and never reached the PMS; now the nightly sync reads them from the page's
 * forms with their campaign, ad set, ad, form and leadgen ID, so a sale can be traced back.
 * They are stored with crm_status 'found' (already in HighLevel through its own Meta link), so
 * the nightly HighLevel retry never sends them twice.
 */
import { metaConfig } from "./config.server";
import { graphList } from "./graph.server";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

interface MetaLead {
  id: string;
  created_time: string;
  ad_id?: string;
  adset_id?: string;
  campaign_id?: string;
  form_id?: string;
  platform?: string;
  is_organic?: boolean;
  field_data?: Array<{ name: string; values?: string[] }>;
}

/** The answer to a form question, by the usual Meta field names. */
function field(lead: MetaLead, ...names: string[]): string | null {
  for (const n of names) {
    const v = lead.field_data?.find((f) => f.name.toLowerCase() === n)?.values?.[0]?.trim();
    if (v) return v;
  }
  return null;
}

/** Map a Meta lead to a row of `leads` (pure; exported for clarity). */
export function leadRow(l: MetaLead, formName: string | null) {
  const first = field(l, "first_name", "voornaam");
  const last = field(l, "last_name", "achternaam");
  const name =
    field(l, "full_name", "naam", "name") ??
    ([first, last].filter(Boolean).join(" ") || "Meta-lead");
  const country = field(l, "country", "land");
  return {
    created_at: l.created_time,
    form: "meta-leadform",
    name: name.slice(0, 200),
    email: (field(l, "email", "e-mail") ?? "").toLowerCase().slice(0, 200),
    phone: field(l, "phone_number", "phone", "telefoonnummer", "gsm"),
    message: formName ? `Meta-formulier: ${formName}` : null,
    crm_status: "found",
    lead_source: "meta_form",
    meta_campaign_id: l.campaign_id ?? null,
    meta_adset_id: l.adset_id ?? null,
    meta_ad_id: l.ad_id ?? null,
    meta_form_id: l.form_id ?? null,
    meta_leadgen_id: l.id,
    utm_source: l.platform === "ig" ? "instagram" : "facebook",
    country: country && /^[A-Z]{2}$/i.test(country) ? country.toUpperCase() : null,
  };
}

/** Reads the leads of all forms of the page from the last `days` days and stores new ones. */
export async function syncLeadForms(days = 3) {
  const c = metaConfig();
  if (c.demo) return { demo: true, forms: 0, read: 0, added: 0 };
  const db = await admin();
  const forms = await graphList<{ id: string; name?: string; status?: string }>(
    `${c.pageId}/leadgen_forms`,
    { fields: "id,name,status" },
    5,
  );
  const since = Math.floor((Date.now() - Math.min(Math.max(days, 1), 90) * 864e5) / 1000);
  let read = 0;
  let added = 0;
  for (const form of forms) {
    const leads = await graphList<MetaLead>(
      `${form.id}/leads`,
      {
        fields: "id,created_time,ad_id,adset_id,campaign_id,form_id,platform,is_organic,field_data",
        filtering: [{ field: "time_created", operator: "GREATER_THAN", value: since }],
      },
      10,
    );
    read += leads.length;
    if (!leads.length) continue;
    const { data: known, error } = await db
      .from("leads")
      .select("meta_leadgen_id")
      .in(
        "meta_leadgen_id",
        leads.map((l) => l.id),
      );
    if (error) throw new Error(error.message);
    const seen = new Set(
      ((known ?? []) as Array<{ meta_leadgen_id: string }>).map((k) => k.meta_leadgen_id),
    );
    const rows = leads.filter((l) => !seen.has(l.id)).map((l) => leadRow(l, form.name ?? null));
    if (!rows.length) continue;
    const ins = await db.from("leads").insert(rows);
    if (ins.error) throw new Error(ins.error.message);
    added += rows.length;
  }
  return { demo: false, forms: forms.length, read, added };
}
