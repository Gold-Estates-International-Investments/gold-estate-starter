/**
 * Server functions for PMS → Meta-advertenties and the Meta block on a home (docs/meta-ads.md).
 * Reading: every PMS user. Making drafts, pausing and marking viewings/sales: admin or employee.
 * Nothing here switches a campaign on; the rules are enforced in graph.server.ts.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { userAccess } from "@/lib/pms/access.server";
import type { MetaCosts as MetaCostsData } from "./costs.server";

async function assertStaff(userId: string) {
  const { roles, active } = await userAccess(userId);
  if (!roles.length || !active) throw new Error("Geen toegang.");
}

async function assertEditor(userId: string) {
  const { roles, active } = await userAccess(userId);
  if (!active || !roles.some((r) => r === "admin" || r === "employee"))
    throw new Error("Alleen beheerders en medewerkers.");
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

export interface CampaignLead {
  id: number;
  created_at: string;
  name: string;
  form: string;
  lead_source: string | null;
  meta_ad_id: string | null;
  goat_stage: string | null;
  qualified_at: string | null;
  viewing_at: string | null;
  sold_at: string | null;
  sale_value: number | null;
  milestones_by: string | null;
  consent_at: string | null;
}

const errorText = (err: unknown) => String((err as Error)?.message ?? err).slice(0, 300);

/** The whole dashboard: settings (no secrets), campaigns, homes and drafts. */
export const getMetaOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((d: { days: number }) => z.object({ days: z.number().int().min(1).max(400) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertStaff(context.userId);
    const { metaStatus } = await import("./config.server");
    const { dashboard } = await import("./insights.server");
    try {
      return { ok: true as const, status: metaStatus(), ...(await dashboard(data.days)) };
    } catch (err) {
      return { ok: false as const, status: metaStatus(), error: errorText(err) };
    }
  });

/** Campaign figures and drafts of one home (the block on the home's page). */
export const getPropertyMeta = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((d: { propertyId: number; days: number }) =>
    z
      .object({ propertyId: z.number().int().positive(), days: z.number().int().min(1).max(400) })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertStaff(context.userId);
    const { metaStatus } = await import("./config.server");
    const { dashboard } = await import("./insights.server");
    try {
      const d = await dashboard(data.days);
      return {
        ok: true as const,
        status: metaStatus(),
        figures: d.properties.find((p) => p.id === data.propertyId) ?? null,
        campaigns: d.campaigns.filter((c) => c.propertyIds.includes(data.propertyId)),
        drafts: (d.drafts as Array<{ property_id: number | null }>).filter(
          (x) => x.property_id === data.propertyId,
        ),
      };
    } catch (err) {
      return { ok: false as const, status: metaStatus(), error: errorText(err) };
    }
  });

/** Name, texts, link and photo a new draft starts with. */
export const getDraftDefaults = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((d: { propertyId: number }) =>
    z.object({ propertyId: z.number().int().positive() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertStaff(context.userId);
    const { draftDefaults } = await import("./campaigns.server");
    return draftDefaults(data.propertyId);
  });

const draftSchema = z.object({
  propertyId: z.number().int().positive(),
  // The rules refuse above € 50 too; this is only the first check.
  dailyBudgetEuro: z.number().min(1).max(50),
  destination: z.enum(["website", "form", "whatsapp"]),
  whatsappText: z.string().min(5).max(300).optional(),
  leadFormId: z
    .string()
    .regex(/^\d{6,25}$/)
    .optional(),
  suffix: z.string().max(60).optional(),
  headline: z.string().min(3).max(120),
  primaryText: z.string().min(10).max(2000),
});

/** Campaign + ad set + ad from a home, all PAUSED; saved as a draft for review. */
export const createMetaDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: z.infer<typeof draftSchema>) => draftSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertEditor(context.userId);
    const { createDraftFromProperty } = await import("./campaigns.server");
    try {
      return await createDraftFromProperty(data, context.userId);
    } catch (err) {
      return { ok: false as const, error: errorText(err) };
    }
  });

/** Pause the campaign of a PMS draft (the only status the PMS may set). */
export const pauseMetaDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: number }) => z.object({ id: z.number().int().positive() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertEditor(context.userId);
    const { pauseDraft } = await import("./campaigns.server");
    try {
      const r = await pauseDraft(data.id);
      return { ok: true as const, demo: r.demo };
    } catch (err) {
      return { ok: false as const, error: errorText(err) };
    }
  });

/** "Nu bijwerken": the same as the nightly sync. */
export const syncMetaNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { days: number }) => z.object({ days: z.number().int().min(1).max(400) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertStaff(context.userId);
    const { syncAll } = await import("./insights.server");
    // A plain summary per step (counts or an error), as text for the PMS.
    const out = await syncAll({ days: data.days });
    return Object.fromEntries(
      Object.entries(out).map(([k, v]) => [k, JSON.stringify(v)]),
    ) as Record<string, string>;
  });

/** The leads of one campaign, newest first (staff see leads in Aanvragen as well). */
export const getCampaignLeads = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((d: { campaignId: string; campaignName: string; days: number }) =>
    z
      .object({
        campaignId: z.string().max(40),
        campaignName: z.string().max(300),
        days: z.number().int().min(1).max(400),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertStaff(context.userId);
    const db = await admin();
    const since = new Date(Date.now() - (data.days - 1) * 864e5).toISOString();
    const cols =
      "id, created_at, name, form, lead_source, meta_ad_id, goat_stage, qualified_at, viewing_at, sold_at, sale_value, milestones_by, consent_at";
    const [byId, byName] = await Promise.all([
      db
        .from("leads")
        .select(cols)
        .eq("meta_campaign_id", data.campaignId)
        .eq("is_test", false)
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(200),
      db
        .from("leads")
        .select(cols)
        .is("meta_campaign_id", null)
        .eq("utm_campaign", data.campaignName)
        .eq("is_test", false)
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(200),
    ]);
    if (byId.error) throw new Error(byId.error.message);
    return [...(byId.data ?? []), ...(byName.data ?? [])] as CampaignLead[];
  });

/** Set by hand: viewing done / sold (with price). A manual mark is never overwritten by GOAT. */
export const setLeadMilestone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { leadId: number; viewing: boolean; sold: boolean; saleValue?: number | null }) =>
    z
      .object({
        leadId: z.number().int().positive(),
        viewing: z.boolean(),
        sold: z.boolean(),
        saleValue: z.number().min(0).max(1e9).nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertEditor(context.userId);
    const db = await admin();
    const cur = await db
      .from("leads")
      .select("qualified_at, viewing_at, sold_at")
      .eq("id", data.leadId)
      .maybeSingle();
    if (cur.error) throw new Error(cur.error.message);
    const row = cur.data as {
      qualified_at: string | null;
      viewing_at: string | null;
      sold_at: string | null;
    } | null;
    if (!row) throw new Error("Lead niet gevonden.");
    const now = new Date().toISOString();
    const viewing = data.viewing || data.sold;
    const { error } = await db
      .from("leads")
      .update({
        qualified_at: viewing ? (row.qualified_at ?? now) : row.qualified_at,
        viewing_at: viewing ? (row.viewing_at ?? now) : null,
        sold_at: data.sold ? (row.sold_at ?? now) : null,
        sale_value: data.sold ? (data.saleValue ?? null) : null,
        milestones_by: "manual",
      })
      .eq("id", data.leadId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** PMS → Meta-advertenties → Kosten: spend of every ad account and WhatsApp account, live. */
export const getMetaCosts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((d: { months: number }) =>
    z.object({ months: z.number().int().min(1).max(24) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { assertPermission } = await import("@/lib/pms/access.server");
    await assertPermission(context.userId, "costs", "Alleen voor wie Kosten mag bekijken.");
    const { metaStatus } = await import("./config.server");
    const { metaCosts } = await import("./costs.server");
    try {
      const costs: MetaCostsData = await metaCosts(data.months);
      return { status: metaStatus(), costs, error: null as string | null };
    } catch (err) {
      return { status: metaStatus(), costs: null as MetaCostsData | null, error: errorText(err) };
    }
  });
