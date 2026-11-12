/**
 * Server-only helpers for PMS → Aanvragen & beveiliging: the staff check, Cloudflare Turnstile
 * analytics (GraphQL Analytics API, dataset turnstileAdaptiveGroups) and resending leads.
 *
 * Secret read at call time: CLOUDFLARE_API_TOKEN (Account Analytics: Read).
 */
import { CLOUDFLARE_ACCOUNT_ID, TURNSTILE_SITE_KEY } from "@/lib/cloudflare";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/** Any active PMS user (admin, employee or agent). */
export async function assertStaff(userId: string): Promise<void> {
  const db = await admin();
  const [{ data: roles, error: rolesError }, { data: profile, error: profileError }] =
    await Promise.all([
      db.from("user_roles").select("role").eq("user_id", userId),
      db.from("profiles").select("active").eq("id", userId).maybeSingle(),
    ]);
  if (rolesError) throw new Error(rolesError.message);
  if (profileError) throw new Error(profileError.message);
  if (!(roles ?? []).length || !profile?.active) throw new Error("Geen toegang.");
}

export interface TurnstileStats {
  ok: boolean;
  /** Why there are no figures (no token, no access, Cloudflare error). */
  error?: string;
  /** Totals per event type ("challenge_solved", …) over the period. */
  totals: Record<string, number>;
  /** Per day and event type, oldest first. */
  days: Array<{ date: string; counts: Record<string, number> }>;
}

const QUERY = `query TurnstileStats($accountTag: string!, $siteKey: string!, $start: Time!, $end: Time!) {
  viewer {
    accounts(filter: { accountTag: $accountTag }) {
      turnstileAdaptiveGroups(
        limit: 10000
        filter: { siteKey: $siteKey, datetime_geq: $start, datetime_leq: $end }
        orderBy: [date_ASC]
      ) {
        count
        dimensions { date eventType }
      }
    }
  }
}`;

export async function turnstileStats(days: number): Promise<TurnstileStats> {
  const token = process.env["CLOUDFLARE_API_TOKEN"];
  if (!token)
    return {
      ok: false,
      error: "CLOUDFLARE_API_TOKEN staat niet in de secrets.",
      totals: {},
      days: [],
    };
  const end = new Date();
  const start = new Date(end.getTime() - days * 864e5);
  try {
    const res = await fetch("https://api.cloudflare.com/client/v4/graphql", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        query: QUERY,
        variables: {
          accountTag: CLOUDFLARE_ACCOUNT_ID,
          siteKey: TURNSTILE_SITE_KEY,
          start: start.toISOString(),
          end: end.toISOString(),
        },
      }),
    });
    const body = (await res.json()) as {
      data?: {
        viewer?: {
          accounts?: Array<{
            turnstileAdaptiveGroups?: Array<{
              count: number;
              dimensions: { date: string; eventType: string };
            }>;
          }>;
        };
      };
      errors?: Array<{ message: string }> | null;
    };
    if (!res.ok || body.errors?.length) {
      const msg = body.errors?.map((e) => e.message).join("; ") || `HTTP ${res.status}`;
      console.error("turnstile stats:", msg);
      return { ok: false, error: `Cloudflare: ${msg}`.slice(0, 400), totals: {}, days: [] };
    }
    const rows = body.data?.viewer?.accounts?.[0]?.turnstileAdaptiveGroups ?? [];
    const totals: Record<string, number> = {};
    const byDay = new Map<string, Record<string, number>>();
    for (const r of rows) {
      const type = r.dimensions.eventType || "unknown";
      totals[type] = (totals[type] ?? 0) + r.count;
      const day = byDay.get(r.dimensions.date) ?? {};
      day[type] = (day[type] ?? 0) + r.count;
      byDay.set(r.dimensions.date, day);
    }
    return {
      ok: true,
      totals,
      days: [...byDay.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, counts]) => ({ date, counts })),
    };
  } catch (err) {
    console.error("turnstile stats failed", err);
    return { ok: false, error: "Cloudflare is niet bereikbaar.", totals: {}, days: [] };
  }
}
