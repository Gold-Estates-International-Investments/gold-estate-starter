/**
 * Market reports ("Marktbarometer", scripts/pms-import/write-report.mjs): a guide with a landing
 * page on top (headline, key figures, contents, the specialist). The landing data is saved per
 * market in pms_settings ("report_ae", "report_es") by the import action report_save and read
 * here with the service role (memory cache 5 minutes).
 */
import { memo } from "./memo.server";

export interface ReportLanding {
  market: "ae" | "es";
  key: string;
  edition: string;
  headline: string;
  intro: string;
  key_stats: Array<{ value: string; label: string; source: string }>;
  contents: string[];
  specialist: { team: string; name: string; role: string; text: string };
  licence: string;
  updated: string;
  /** The whole magazine (write-report.mjs), for the PDF. */
  mag?: Record<string, unknown> | undefined;
  /** The report of the other market (only on the landing page). */
  other?: ReportLanding | null;
}

/** The guide slug (any language starts with it in Dutch) → market. */
export const REPORT_SLUGS: Record<string, "ae" | "es"> = {
  "marktbarometer-dubai": "ae",
  "marktbarometer-spanje": "es",
};

/** `fresh`: straight from the database (the PDF maker must never get an older copy). */
export function reportLanding(market: "ae" | "es", fresh = false): Promise<ReportLanding | null> {
  if (fresh) return loadLanding(market);
  return memo(`report_${market}`, 5 * 60_000, () => loadLanding(market));
}

async function loadLanding(market: "ae" | "es"): Promise<ReportLanding | null> {
  {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const db = supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
      const r = await db
        .from("pms_settings")
        .select("value")
        .eq("key", `report_${market}`)
        .maybeSingle();
      const v = (r.data as { value?: ReportLanding } | null)?.value;
      return v && Array.isArray(v.key_stats) ? v : null;
    } catch {
      return null;
    }
  }
}

/** Saves the landing data of a report (import action report_save). */
export async function reportSave(market: "ae" | "es", data: ReportLanding) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
  const r = await db
    .from("pms_settings")
    .upsert({ key: `report_${market}`, value: data, updated_at: new Date().toISOString() });
  if (r.error) throw new Error(r.error.message);
  return { saved: market };
}
