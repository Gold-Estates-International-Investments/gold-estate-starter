/**
 * PMS → Aanvragen: are the website leads in HighLevel and in GOAT?
 * A lead whose own send to HighLevel failed may still be there (XMS Messenger and GOAT put
 * leads in HighLevel too): then it is marked 'found' and leaves the list of missed leads.
 * GOAT is asked through its find-contact webhook (docs/goat-api.md): first by e-mail, then by
 * phone in E.164; an empty answer means "not found". Contact id, stage and assigned seller are
 * stored on the lead (db/pms/086).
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

export interface GoatFind {
  status: "found" | "missing" | "error";
  /** What was searched and what came back, without addresses or numbers. */
  note: string;
  contactId?: string;
  stage?: string | null;
  /** GOAT's status, or else its pipeline (Call / Intake / Infotrip). */
  leadStatus?: string | null;
  /** Assigned seller (GOAT's assigned_user), also in the note shown in PMS → Aanvragen. */
  assigned?: string | null;
}

/** A readable value of GOAT's assigned user (a name, an e-mail or an object with one). */
function personLabel(v: unknown): string | null {
  if (!v) return null;
  if (typeof v === "string") return v.slice(0, 120);
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    const name = o["full_name"] ?? o["name"] ?? o["email"] ?? o["id"];
    return name ? String(name).slice(0, 120) : null;
  }
  return String(v).slice(0, 120);
}

/** One find-contact call. An empty body (200, 0 bytes) is GOAT's way of saying "not found". */
async function goatQuery(
  key: string,
  query: { email: string } | { phone: string },
): Promise<{ ok: true; contact: Record<string, unknown> | null } | { ok: false; note: string }> {
  const res = await fetch(GOAT_FIND(), {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(query),
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  if (!res.ok)
    return {
      ok: false,
      note: `GOAT ${res.status}: ${text
        .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "<e-mail>")
        .replace(/\+?\d[\d\s-]{6,}\d/g, "<nummer>")
        .slice(0, 120)}`,
    };
  if (!text.trim()) return { ok: true, contact: null };
  try {
    const body = JSON.parse(text) as {
      success?: boolean;
      contact?: Record<string, unknown> | null;
    };
    const c = body.contact;
    return { ok: true, contact: body.success === true && c && c["id"] != null ? c : null };
  } catch {
    return { ok: false, note: "GOAT gaf geen leesbaar antwoord (geen JSON)" };
  }
}

/**
 * Is the contact in GOAT? First by e-mail alone, then by phone alone in E.164 (find-contact
 * answers nothing at all when one of two given fields does not match exactly).
 */
export async function findInGoat(
  email: string | null,
  phone: string | null,
  hint: { language?: string | null; country?: string | null } = {},
): Promise<GoatFind> {
  const key = process.env["GOAT_API_KEY"];
  if (!key) return { status: "error", note: "GOAT_API_KEY ontbreekt" };
  const { toE164 } = await import("@/lib/phone-e164");
  const tries: Array<{ label: string; query: { email: string } | { phone: string } }> = [];
  if (email?.trim()) tries.push({ label: "e-mail", query: { email: email.trim().toLowerCase() } });
  const e164 = toE164(phone, hint);
  if (/^\+\d{8,15}$/.test(e164)) tries.push({ label: "telefoon", query: { phone: e164 } });
  if (!tries.length) return { status: "missing", note: "Geen e-mail of telefoon om te zoeken" };
  const searched: string[] = [];
  try {
    for (const t of tries) {
      searched.push(t.label);
      const r = await goatQuery(key, t.query);
      if (!r.ok) return { status: "error", note: `Gezocht op ${searched.join(", ")}: ${r.note}` };
      if (r.contact) {
        const c = r.contact;
        const text = (v: unknown) => (v == null || v === "" ? null : String(v).slice(0, 120));
        const assigned = personLabel(c["assigned_user"] ?? c["assigned_to"] ?? c["owner"]);
        return {
          status: "found",
          note: `Gevonden op ${t.label}${assigned ? ` · verkoper: ${assigned}` : " · nog niet toegewezen"}`,
          contactId: String(c["id"]),
          // Same columns and meaning as the nightly GOAT sync (src/lib/meta/goat-sync.server.ts).
          stage: text(c["stage"]),
          leadStatus: text(c["status"]) ?? text(c["lead_status"]) ?? text(c["pipeline"]),
          assigned,
        };
      }
    }
    return { status: "missing", note: `Niet gevonden (gezocht op ${searched.join(" en ")})` };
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

/**
 * Checks the leads of the last 30 days, newest first (max. `limit`): HighLevel for the ones not
 * known as sent, GOAT for all (also the sent ones: whether and where they arrived in GOAT).
 */
export async function checkLeads(limit = 200): Promise<LeadCheckResult> {
  const db = await admin();
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const load = (cols: string) =>
    db
      .from("leads")
      .select(cols)
      .gte("created_at", since)
      .is("handled_at", null)
      .order("created_at", { ascending: false })
      .limit(limit);
  let { data, error } = await load("id, email, phone, crm_status, language, country");
  // Before db/pms/086 there is no country column.
  if (error && /country/.test(error.message))
    ({ data, error } = await load("id, email, phone, crm_status, language"));
  if (error) throw new Error(error.message);
  const out: LeadCheckResult = {
    checked: 0,
    foundInHighLevel: 0,
    missingInHighLevel: 0,
    foundInGoat: 0,
    missingInGoat: 0,
    errors: [],
  };
  const rows = (data ?? []) as unknown as Array<{
    id: number;
    email: string | null;
    phone: string | null;
    crm_status: string;
    language: string | null;
    country?: string | null;
  }>;
  for (let i = 0; i < rows.length; i += 4) {
    await Promise.all(
      rows.slice(i, i + 4).map(async (l) => {
        out.checked++;
        const now = new Date().toISOString();
        const patch: Record<string, unknown> = { goat_checked_at: now };
        if (l.crm_status !== "sent" && l.crm_status !== "found") {
          patch["crm_checked_at"] = now;
          try {
            const hl = await findInHighLevel(l.email, l.phone);
            if (hl) {
              out.foundInHighLevel++;
              Object.assign(patch, { crm_status: "found", crm_contact_id: hl.id });
            } else out.missingInHighLevel++;
          } catch (err) {
            if (out.errors.length < 5) out.errors.push(String(err).slice(0, 160));
          }
        }
        const goat = await findInGoat(l.email, l.phone, {
          language: l.language,
          country: l.country ?? null,
        });
        out.goatSample ??= goat.note;
        if (goat.status === "found") out.foundInGoat++;
        if (goat.status === "missing") out.missingInGoat++;
        if (goat.status === "error" && out.errors.length < 5) out.errors.push(goat.note);
        Object.assign(patch, { goat_status: goat.status, goat_note: goat.note });
        const extra =
          goat.status === "found"
            ? {
                goat_contact_id: goat.contactId ?? null,
                goat_stage: goat.stage ?? null,
                goat_lead_status: goat.leadStatus ?? null,
              }
            : {};
        const { error: upErr } = await db
          .from("leads")
          .update({ ...patch, ...extra })
          .eq("id", l.id);
        // Before db/pms/086 there are no goat_contact_id / goat_stage / goat_lead_status columns.
        if (upErr && /goat_(contact_id|stage|lead_status)/.test(upErr.message))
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
    if (/\/(lp|vragenlijst)\//.test(path)) return "landingspagina";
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
