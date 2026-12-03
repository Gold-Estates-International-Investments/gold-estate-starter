/**
 * PMS → Aanvragen: are the website leads in HighLevel and in GOAT?
 * A lead whose own send to HighLevel failed may still be there (XMS Messenger and GOAT put
 * leads in HighLevel too): then it is marked 'found' and leaves the list of missed leads.
 * GOAT is asked through its find-contact webhook (docs/goat-api.md).
 * Secrets read at call time: GHL_PRIVATE_TOKEN (else CRM_API_KEY), GOAT_API_KEY (optional: GOAT_FIND_CONTACT_URL).
 */
import { crmFetch, ghlKey, TRACKING_IDS } from "@/lib/lead.server";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

const GOAT_FIND = () =>
  process.env["GOAT_FIND_CONTACT_URL"] || "https://n8n.srv1410779.hstgr.cloud/webhook/find-contact";

/** The HighLevel contact with this e-mail address or phone number, or null. */
export async function findInHighLevel(
  email: string | null,
  phone: string | null,
): Promise<{ id: string } | null> {
  const key = ghlKey();
  if (!key) throw new Error("GHL_PRIVATE_TOKEN ontbreekt");
  const tries: Array<Record<string, string>> = [];
  if (email) tries.push({ email: email.trim().toLowerCase() });
  if (phone && phone.replace(/\D/g, "").length >= 8)
    tries.push({ number: phone.replace(/\s/g, "") });
  for (const q of tries) {
    const qs = new URLSearchParams({ locationId: TRACKING_IDS.locationId, ...q });
    const res = await crmFetch(`/contacts/search/duplicate?${qs}`, { method: "GET" }, key);
    if (!res.ok) throw new Error(`HighLevel antwoordde ${res.status}`);
    const body = (await res.json()) as { contact?: { id?: string } | null };
    if (body.contact?.id) return { id: body.contact.id };
  }
  return null;
}

/** Is the contact in GOAT? Found when GOAT's answer contains the e-mail or the phone number. */
export async function findInGoat(
  email: string | null,
  phone: string | null,
): Promise<{ status: "found" | "missing" | "error"; note: string }> {
  const key = process.env["GOAT_API_KEY"];
  if (!key) return { status: "error", note: "GOAT_API_KEY ontbreekt" };
  try {
    const res = await fetch(GOAT_FIND(), {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ...(phone ? { phone } : {}), ...(email ? { email } : {}) }),
      signal: AbortSignal.timeout(15_000),
    });
    const text = await res.text();
    if (!res.ok) return { status: "error", note: `GOAT ${res.status}: ${text.slice(0, 120)}` };
    const hay = text.toLowerCase();
    const digits = (phone ?? "").replace(/\D/g, "").slice(-8);
    const found =
      (email && hay.includes(email.trim().toLowerCase())) ||
      (digits.length === 8 && hay.replace(/\D/g, "").includes(digits));
    // A short, address-free summary of the answer, to check what GOAT returns.
    const note = text
      .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "<e-mail>")
      .replace(/\+?\d[\d\s-]{6,}\d/g, "<nummer>")
      .slice(0, 160);
    return { status: found ? "found" : "missing", note };
  } catch (err) {
    return { status: "error", note: String(err).slice(0, 160) };
  }
}

export interface LeadCheckResult {
  checked: number;
  foundInHighLevel: number;
  missingInHighLevel: number;
  foundInGoat: number;
  missingInGoat: number;
  errors: string[];
  /** One answer of GOAT (without addresses or numbers), to see what find-contact returns. */
  goatSample?: string;
}

/** Checks the leads not (yet) known as sent, newest first (max. `limit`). */
export async function checkLeads(limit = 200): Promise<LeadCheckResult> {
  const db = await admin();
  const { data, error } = await db
    .from("leads")
    .select("id, email, phone, crm_status")
    .neq("crm_status", "sent")
    .is("handled_at", null)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  const out: LeadCheckResult = {
    checked: 0,
    foundInHighLevel: 0,
    missingInHighLevel: 0,
    foundInGoat: 0,
    missingInGoat: 0,
    errors: [],
  };
  const rows = (data ?? []) as Array<{ id: number; email: string | null; phone: string | null }>;
  for (let i = 0; i < rows.length; i += 4) {
    await Promise.all(
      rows.slice(i, i + 4).map(async (l) => {
        out.checked++;
        const now = new Date().toISOString();
        const patch: Record<string, unknown> = { crm_checked_at: now, goat_checked_at: now };
        try {
          const hl = await findInHighLevel(l.email, l.phone);
          if (hl) {
            out.foundInHighLevel++;
            Object.assign(patch, { crm_status: "found", crm_contact_id: hl.id });
          } else out.missingInHighLevel++;
        } catch (err) {
          if (out.errors.length < 5) out.errors.push(String(err).slice(0, 160));
        }
        const goat = await findInGoat(l.email, l.phone);
        out.goatSample ??= goat.note;
        if (goat.status === "found") out.foundInGoat++;
        if (goat.status === "missing") out.missingInGoat++;
        if (goat.status === "error" && out.errors.length < 5) out.errors.push(goat.note);
        Object.assign(patch, { goat_status: goat.status, goat_note: goat.note });
        await db.from("leads").update(patch).eq("id", l.id);
      }),
    );
  }
  return out;
}

/**
 * Lead figures without personal data (import action leads_stats): per day, form, language and
 * page kind over the last `days` days, and how many reached the CRM.
 */
export async function leadsStats(days = 60) {
  const db = await admin();
  const since = new Date(Date.now() - days * 864e5).toISOString();
  const { data, error } = await db
    .from("leads")
    .select("created_at, form, language, page, crm_status, is_test")
    .gte("created_at", since)
    .order("created_at", { ascending: true })
    .limit(5000);
  if (error) throw new Error(error.message);
  const tests = ((data ?? []) as Array<{ is_test?: boolean }>).filter((r) => r.is_test).length;
  const rows = ((data ?? []) as Array<{ is_test?: boolean }>).filter((r) => !r.is_test) as Array<{
    created_at: string;
    form: string;
    language: string | null;
    page: string | null;
    crm_status: string;
  }>;
  const count = (key: (r: (typeof rows)[number]) => string) =>
    rows.reduce<Record<string, number>>((m, r) => {
      const k = key(r) || "–";
      m[k] = (m[k] ?? 0) + 1;
      return m;
    }, {});
  const kind = (p: string | null) => {
    const path = (p ?? "").replace(/^https?:\/\/[^/]+/, "");
    if (/\/lp\//.test(path)) return "landingspagina";
    if (/\/(blog)\/|\/[0-9]{2,6}-/.test(path)) return "blog";
    if (/\/(gidsen|guides|guias|ratgeber|poradniki)\//.test(path)) return "gids";
    if (/\/(aanbod|properties|biens|propiedades|immobilien|nieruchomosci)\//.test(path))
      return "woning";
    if (/\/(projecten|projects|projets|proyectos|projekte|inwestycje)\//.test(path))
      return "project";
    if (/\/(regios|regions|regiones|regionen|regiony)\//.test(path)) return "regio";
    return path ? "home/overig" : "–";
  };
  return {
    days,
    total: rows.length,
    tests,
    perDay: count((r) => r.created_at.slice(0, 10)),
    perForm: count((r) => r.form),
    perLanguage: count((r) => r.language ?? ""),
    perPageKind: count((r) => kind(r.page)),
    crm: count((r) => r.crm_status),
  };
}
