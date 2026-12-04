/**
 * GOAT → PMS: the stage of every lead's contact (docs/meta-ads.md §5). Reads get-all-leads
 * (docs/goat-api.md), matches contacts to our leads on e-mail or the last 8 digits of the phone
 * number and saves the GOAT ID, stage and status. Which stage means qualified / viewing / sale
 * is fixed in GOAT_STAGES below (hot lead/intake = qualified, infotrip = viewing, sold = sale).
 * Milestones set by hand in the PMS (milestones_by = 'manual') are never overwritten.
 * Response (checked 3 Dec 2026): { success, total_leads, contacts: [{ id, full_name, email, phone,
 * pipeline, stage, lead_source, call_counter, meeting_counter, plane_counter, drop_reason,
 * created_at, updated_at, assigned_user, … }] }. No sale price or home in it.
 */

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

const GOAT_ALL = () =>
  process.env["GOAT_ALL_LEADS_URL"] || "https://n8n.srv1410779.hstgr.cloud/webhook/get-all-leads";

export interface GoatContact {
  id: string | null;
  email: string | null;
  phone8: string | null;
  stage: string | null;
  status: string | null;
  updatedAt: string | null;
  value: number | null;
}

const str = (v: unknown) =>
  typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : null;

/** Reads GOAT's answer whatever its shape: a list, or a list under data/leads/contacts. */
export function parseGoatContacts(body: unknown): GoatContact[] {
  const list = Array.isArray(body)
    ? body
    : body && typeof body === "object"
      ? (["data", "leads", "contacts", "items"]
          .map((k) => (body as Record<string, unknown>)[k])
          .find(Array.isArray) ?? [])
      : [];
  return (list as Array<Record<string, unknown>>)
    .map((r) =>
      r && typeof r === "object" && "json" in r ? (r["json"] as Record<string, unknown>) : r,
    )
    .filter((r) => r && typeof r === "object")
    .map((r) => {
      const digits = (str(r["phone"]) ?? str(r["phone_number"]) ?? "").replace(/\D/g, "");
      const value = Number(r["sale_value"] ?? r["deal_value"] ?? r["value"]);
      return {
        id: str(r["id"]) ?? str(r["contact_id"]) ?? str(r["_id"]),
        email: (str(r["email"]) ?? "").toLowerCase() || null,
        phone8: digits.length >= 8 ? digits.slice(-8) : null,
        stage: str(r["stage"]) ?? str(r["pipeline_stage"]) ?? str(r["stage_name"]),
        // GOAT has no status field; its pipeline (Call / Intake / Infotrip) plays that role.
        status: str(r["status"]) ?? str(r["lead_status"]) ?? str(r["pipeline"]),
        updatedAt: str(r["updated_at"]) ?? str(r["updatedAt"]) ?? str(r["last_updated"]),
        value: Number.isFinite(value) && value > 0 ? value : null,
      };
    });
}

/**
 * Which GOAT stage or pipeline means which milestone (checked on the real data, 3 Dec 2026).
 * Not secret, so it lives here. Hot leads count as qualified on purpose: hot lead + intake +
 * infotrip together are the "qualified lead" signal for Meta (one CAPI event, QualifiedLead).
 * A secret with the same name still overrides a list, should GOAT rename a stage.
 */
export const GOAT_STAGES = {
  qualified: ["hot leads", "intake booked", "intake"],
  viewing: ["trip booked", "infotrip"],
  sale: ["sold"],
} as const;

const stages = (name: string, fallback: readonly string[]) => {
  const own = (process.env[name] ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return own.length ? own : [...fallback];
};

/** Which milestone a GOAT stage/status means, from the configured lists. */
export function milestoneOf(
  c: Pick<GoatContact, "stage" | "status">,
  lists = {
    qualified: stages("GOAT_QUALIFIED_STAGES", GOAT_STAGES.qualified),
    viewing: stages("GOAT_VIEWING_STAGES", GOAT_STAGES.viewing),
    sale: stages("GOAT_SALE_STAGES", GOAT_STAGES.sale),
  },
): "sale" | "viewing" | "qualified" | null {
  const values = [c.stage, c.status].filter(Boolean).map((v) => v!.toLowerCase());
  const has = (list: string[]) => values.some((v) => list.includes(v));
  if (has(lists.sale)) return "sale";
  if (has(lists.viewing)) return "viewing";
  if (has(lists.qualified)) return "qualified";
  return null;
}

export async function syncGoat() {
  const key = process.env["GOAT_API_KEY"];
  if (!key) return { ok: false, error: "GOAT_API_KEY ontbreekt" };
  const res = await fetch(GOAT_ALL(), {
    headers: { Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) return { ok: false, error: `GOAT antwoordde ${res.status}` };
  const contacts = parseGoatContacts(await res.json().catch(() => null));
  const byEmail = new Map<string, GoatContact>();
  const byPhone = new Map<string, GoatContact>();
  for (const c of contacts) {
    if (c.email) byEmail.set(c.email, c);
    if (c.phone8) byPhone.set(c.phone8, c);
  }
  const db = await admin();
  const since = new Date(Date.now() - 400 * 864e5).toISOString();
  const { data, error } = await db
    .from("leads")
    .select(
      "id, email, phone, goat_stage, goat_lead_status, qualified_at, viewing_at, sold_at, sale_value, milestones_by",
    )
    .eq("is_test", false)
    .gte("created_at", since)
    .limit(10000);
  if (error) throw new Error(error.message);
  let matched = 0;
  let updated = 0;
  const now = new Date().toISOString();
  // Unique stage names seen (no personal data): to agree the lists with Goat Marketing.
  const seenStages = new Map<string, number>();
  for (const c of contacts) {
    const k = [c.stage, c.status].filter(Boolean).join(" / ") || "–";
    seenStages.set(k, (seenStages.get(k) ?? 0) + 1);
  }
  for (const l of (data ?? []) as Array<{
    id: number;
    email: string | null;
    phone: string | null;
    goat_stage: string | null;
    goat_lead_status: string | null;
    qualified_at: string | null;
    viewing_at: string | null;
    sold_at: string | null;
    sale_value: number | null;
    milestones_by: string | null;
  }>) {
    const digits = (l.phone ?? "").replace(/\D/g, "");
    const c =
      (l.email ? byEmail.get(l.email.trim().toLowerCase()) : undefined) ??
      (digits.length >= 8 ? byPhone.get(digits.slice(-8)) : undefined);
    if (!c) continue;
    matched++;
    const patch: Record<string, unknown> = {
      goat_contact_id: c.id,
      goat_stage: c.stage,
      goat_lead_status: c.status,
      goat_synced_at: now,
      goat_status: "found",
    };
    const m = milestoneOf(c);
    if (m && l.milestones_by !== "manual") {
      const at =
        c.updatedAt && !Number.isNaN(Date.parse(c.updatedAt))
          ? new Date(c.updatedAt).toISOString()
          : now;
      // A viewing or sale also means the lead was qualified; a sale also means a viewing.
      if (!l.qualified_at) patch["qualified_at"] = at;
      if ((m === "viewing" || m === "sale") && !l.viewing_at) patch["viewing_at"] = at;
      if (m === "sale" && !l.sold_at) patch["sold_at"] = at;
      if (m === "sale" && c.value && !l.sale_value) patch["sale_value"] = c.value;
      if (Object.keys(patch).length > 5) patch["milestones_by"] = "goat";
    }
    const changed =
      c.stage !== l.goat_stage || c.status !== l.goat_lead_status || "milestones_by" in patch;
    if (!changed) continue;
    const u = await db.from("leads").update(patch).eq("id", l.id);
    if (u.error) throw new Error(u.error.message);
    updated++;
  }
  return {
    ok: true,
    goatContacts: contacts.length,
    matched,
    updated,
    stages: Object.fromEntries([...seenStages.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30)),
  };
}
