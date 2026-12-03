/**
 * Figures for the Meta dashboard (docs/meta-ads.md §7): every campaign of the ad account (also
 * the ones not made by the PMS; read-only) and its spend and leads per day, plus the nightly
 * sync that also pulls lead form leads, GOAT stages and sends Conversions API events.
 */
import { metaConfig } from "./config.server";
import { graphList } from "./graph.server";
import { canModifyCampaign } from "./rules";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

/** Leads in Meta's action list: "lead" is the total; otherwise the largest specific one. */
export function leadsFromActions(
  actions: Array<{ action_type: string; value: string }> | undefined,
) {
  if (!actions?.length) return 0;
  const total = actions.find((a) => a.action_type === "lead");
  if (total) return Number(total.value) || 0;
  return Math.max(
    0,
    ...actions
      .filter((a) => /(^|\.)lead(_grouped)?$|fb_pixel_lead$/.test(a.action_type))
      .map((a) => Number(a.value) || 0),
  );
}

export async function syncCampaigns() {
  const c = metaConfig();
  if (c.demo) return { demo: true, campaigns: 0 };
  const list = await graphList<{
    id: string;
    name: string;
    status?: string;
    effective_status?: string;
    objective?: string;
    daily_budget?: string;
    created_time?: string;
  }>(`${c.adAccountId}/campaigns`, {
    fields: "id,name,status,effective_status,objective,daily_budget,created_time",
  });
  const now = new Date().toISOString();
  const rows = list.map((x) => ({
    meta_id: x.id,
    name: x.name,
    status: x.status ?? null,
    effective_status: x.effective_status ?? null,
    objective: x.objective ?? null,
    daily_budget_cents: x.daily_budget ? Number(x.daily_budget) : null,
    created_time: x.created_time ?? null,
    managed: canModifyCampaign({ id: x.id, name: x.name }),
    synced_at: now,
  }));
  const db = await admin();
  for (let i = 0; i < rows.length; i += 200) {
    const r = await db
      .from("meta_campaigns")
      .upsert(rows.slice(i, i + 200), { onConflict: "meta_id" });
    if (r.error) throw new Error(r.error.message);
  }
  return { demo: false, campaigns: rows.length };
}

const ymd = (d: Date) => d.toISOString().slice(0, 10);

/** Spend, impressions, clicks and leads per campaign per day for the last `days` days. */
export async function syncInsights(days = 7) {
  const c = metaConfig();
  if (c.demo) return { demo: true, rows: 0 };
  const until = new Date();
  const since = new Date(Date.now() - (Math.min(Math.max(days, 1), 400) - 1) * 864e5);
  const list = await graphList<{
    date_start: string;
    campaign_id: string;
    spend?: string;
    impressions?: string;
    clicks?: string;
    actions?: Array<{ action_type: string; value: string }>;
  }>(
    `${c.adAccountId}/insights`,
    {
      level: "campaign",
      time_increment: 1,
      fields: "campaign_id,campaign_name,spend,impressions,clicks,actions",
      time_range: { since: ymd(since), until: ymd(until) },
    },
    50,
  );
  const now = new Date().toISOString();
  const rows = list.map((x) => ({
    day: x.date_start,
    campaign_id: x.campaign_id,
    spend: Number(x.spend ?? 0),
    impressions: Number(x.impressions ?? 0),
    clicks: Number(x.clicks ?? 0),
    leads: leadsFromActions(x.actions),
    synced_at: now,
  }));
  const db = await admin();
  for (let i = 0; i < rows.length; i += 500) {
    const r = await db
      .from("meta_insights_daily")
      .upsert(rows.slice(i, i + 500), { onConflict: "day,campaign_id" });
    if (r.error) throw new Error(r.error.message);
  }
  return { demo: false, rows: rows.length };
}

/** Everything, each step on its own (one failing step does not stop the others). */
export async function syncAll(opts: { days?: number } = {}) {
  const out: Record<string, unknown> = { demo: metaConfig().demo };
  const step = async (name: string, fn: () => Promise<unknown>) => {
    try {
      out[name] = await fn();
    } catch (err) {
      out[name] = { error: String((err as Error)?.message ?? err).slice(0, 300) };
    }
  };
  await step("campaigns", syncCampaigns);
  await step("insights", () => syncInsights(opts.days ?? 7));
  await step("leadForms", async () =>
    (await import("./leadgen.server")).syncLeadForms(Math.min(opts.days ?? 3, 90)),
  );
  await step("goat", async () => (await import("./goat-sync.server")).syncGoat());
  await step("conversions", async () => (await import("./capi.server")).sendConversions());
  return out;
}

export interface CampaignFigures {
  id: string;
  name: string;
  status: string | null;
  managed: boolean;
  protected: boolean;
  dailyBudget: number | null;
  propertyIds: number[];
  spend: number;
  impressions: number;
  clicks: number;
  metaLeads: number;
  leads: number;
  viewings: number;
  sales: number;
  saleValue: number;
  costPerLead: number | null;
  costPerSale: number | null;
}

const per = (spend: number, n: number) => (n > 0 ? Math.round((spend / n) * 100) / 100 : null);

/**
 * Per campaign and per home, over the last `days` days: spend and Meta leads (from the
 * insights), leads in the PMS, viewings and sales (leads created in the period).
 */
export async function dashboard(days = 30) {
  const db = await admin();
  const since = new Date(Date.now() - (days - 1) * 864e5);
  const [campaigns, insights, leads, drafts] = await Promise.all([
    db
      .from("meta_campaigns")
      .select("meta_id, name, status, effective_status, daily_budget_cents, managed"),
    db
      .from("meta_insights_daily")
      .select("campaign_id, spend, impressions, clicks, leads")
      .gte("day", ymd(since))
      .limit(20000),
    db
      .from("leads")
      .select("meta_campaign_id, utm_campaign, property_id, viewing_at, sold_at, sale_value")
      .eq("is_test", false)
      .gte("created_at", since.toISOString())
      .limit(20000),
    db
      .from("meta_drafts")
      .select(
        "id, property_id, name, daily_budget_cents, destination, status, error, demo, meta_campaign_id, created_at, properties(reference, town)",
      )
      .order("created_at", { ascending: false })
      .limit(200),
  ]);
  for (const r of [campaigns, insights, leads, drafts])
    if (r.error) throw new Error(r.error.message);

  const { isProtectedCampaign } = await import("./rules");
  const byId = new Map<string, CampaignFigures>();
  const nameToId = new Map<string, string>();
  const draftRows = (drafts.data ?? []) as Array<{
    id: number;
    property_id: number | null;
    name: string;
    meta_campaign_id: string | null;
  }>;
  const ensure = (id: string, name = id) => {
    let f = byId.get(id);
    if (!f) {
      f = {
        id,
        name,
        status: null,
        managed: false,
        protected: isProtectedCampaign(id),
        dailyBudget: null,
        propertyIds: [],
        spend: 0,
        impressions: 0,
        clicks: 0,
        metaLeads: 0,
        leads: 0,
        viewings: 0,
        sales: 0,
        saleValue: 0,
        costPerLead: null,
        costPerSale: null,
      };
      byId.set(id, f);
    }
    return f;
  };
  for (const c of (campaigns.data ?? []) as Array<{
    meta_id: string;
    name: string;
    status: string | null;
    effective_status: string | null;
    daily_budget_cents: number | null;
    managed: boolean;
  }>) {
    const f = ensure(c.meta_id, c.name);
    f.status = c.effective_status ?? c.status;
    f.managed = c.managed && !f.protected;
    f.dailyBudget = c.daily_budget_cents != null ? c.daily_budget_cents / 100 : null;
    nameToId.set(c.name, c.meta_id);
  }
  // Demo drafts have no figures, but they are shown with their home.
  for (const d of draftRows) {
    if (!d.meta_campaign_id) continue;
    const f = ensure(d.meta_campaign_id, d.name);
    f.managed = !f.protected;
    if (d.property_id && !f.propertyIds.includes(d.property_id)) f.propertyIds.push(d.property_id);
    nameToId.set(d.name, d.meta_campaign_id);
  }
  for (const i of (insights.data ?? []) as Array<{
    campaign_id: string;
    spend: number;
    impressions: number;
    clicks: number;
    leads: number;
  }>) {
    const f = ensure(i.campaign_id);
    f.spend += Number(i.spend);
    f.impressions += Number(i.impressions);
    f.clicks += Number(i.clicks);
    f.metaLeads += Number(i.leads);
  }
  const perProperty = new Map<
    number,
    { leads: number; viewings: number; sales: number; saleValue: number }
  >();
  for (const l of (leads.data ?? []) as Array<{
    meta_campaign_id: string | null;
    utm_campaign: string | null;
    property_id: number | null;
    viewing_at: string | null;
    sold_at: string | null;
    sale_value: number | null;
  }>) {
    // Website leads of ads without the PMS URL tags: recognised on the campaign name.
    const id = l.meta_campaign_id ?? (l.utm_campaign ? nameToId.get(l.utm_campaign) : undefined);
    if (id) {
      const f = ensure(id);
      f.leads++;
      if (l.viewing_at) f.viewings++;
      if (l.sold_at) {
        f.sales++;
        f.saleValue += Number(l.sale_value ?? 0);
      }
    }
    if (l.property_id) {
      const p = perProperty.get(l.property_id) ?? { leads: 0, viewings: 0, sales: 0, saleValue: 0 };
      p.leads++;
      if (l.viewing_at) p.viewings++;
      if (l.sold_at) {
        p.sales++;
        p.saleValue += Number(l.sale_value ?? 0);
      }
      perProperty.set(l.property_id, p);
    }
  }
  const list = [...byId.values()].map((f) => ({
    ...f,
    spend: Math.round(f.spend * 100) / 100,
    costPerLead: per(f.spend, f.leads || f.metaLeads),
    costPerSale: per(f.spend, f.sales),
  }));
  list.sort((a, b) => b.spend - a.spend || a.name.localeCompare(b.name));

  // Per home: its PMS campaigns' spend, plus every lead about the home (any source).
  const properties = new Map<number, { spend: number; campaigns: string[] }>();
  for (const f of list)
    for (const pid of f.propertyIds) {
      const p = properties.get(pid) ?? { spend: 0, campaigns: [] };
      p.spend += f.spend;
      p.campaigns.push(f.id);
      properties.set(pid, p);
    }
  for (const pid of perProperty.keys())
    if (!properties.has(pid)) properties.set(pid, { spend: 0, campaigns: [] });
  const refs = new Map<number, string>();
  for (const d of (drafts.data ?? []) as Array<{
    property_id: number | null;
    properties?: { reference?: string } | null;
  }>)
    if (d.property_id && d.properties?.reference) refs.set(d.property_id, d.properties.reference);
  const missing = [...properties.keys()].filter((id) => !refs.has(id));
  if (missing.length) {
    const r = await db.from("properties").select("id, reference").in("id", missing.slice(0, 500));
    for (const p of (r.data ?? []) as Array<{ id: number; reference: string }>)
      refs.set(p.id, p.reference);
  }
  const propertyList = [...properties.entries()]
    .map(([id, p]) => {
      const l = perProperty.get(id) ?? { leads: 0, viewings: 0, sales: 0, saleValue: 0 };
      return {
        id,
        reference: refs.get(id) ?? String(id),
        campaigns: p.campaigns.length,
        spend: Math.round(p.spend * 100) / 100,
        ...l,
        costPerLead: per(p.spend, l.leads),
        costPerSale: per(p.spend, l.sales),
      };
    })
    .sort((a, b) => b.spend - a.spend || b.leads - a.leads)
    .slice(0, 200);

  const lastSync = await db
    .from("meta_campaigns")
    .select("synced_at")
    .order("synced_at", { ascending: false })
    .limit(1);
  return {
    days,
    campaigns: list,
    properties: propertyList,
    drafts: drafts.data ?? [],
    lastSync: ((lastSync.data ?? []) as Array<{ synced_at: string }>)[0]?.synced_at ?? null,
  };
}
