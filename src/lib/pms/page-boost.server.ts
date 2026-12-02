/**
 * "Top 3" (db/pms/081, scripts/pms-import/page-boost.mjs): pages Google already shows at
 * positions 4–20, and saving Claude's addition for a page as a concept (PMS → SEO & Content).
 */
async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

/** Blog articles have their own refresh (blog-refresh); the home page stays as designed. */
const SKIP_KINDS = new Set(["blog", "home"]);

export async function pageBoostCandidates(limit = 12) {
  const db = await admin();
  const r = await db.rpc("page_boost_candidates", { _days: 28, _limit: 120 });
  if (r.error) throw new Error(r.error.message);
  const rows = (r.data ?? []) as Array<{ path: string; kind: string; lang: string }>;
  return rows.filter((x) => !SKIP_KINDS.has(x.kind)).slice(0, Math.min(Math.max(limit, 1), 40));
}

export interface BoostContent {
  heading: string;
  paragraphs: string[];
  faq: Array<{ q: string; a: string }>;
  links: Array<{ label: string; href: string }>;
  title_suggestion?: string;
  meta_suggestion?: string;
}

export async function pageBoostSave(row: {
  path: string;
  locale: string;
  kind: string;
  queries: unknown[];
  mode: "append" | "rewrite";
  reason: string;
  content: BoostContent;
  before: unknown;
}) {
  const db = await admin();
  const r = await db
    .from("page_boosts")
    .insert({ ...row, status: "concept" })
    .select("id")
    .single();
  if (r.error) throw new Error(r.error.message);
  return { id: (r.data as { id: number }).id };
}

/** Pages that already have an addition (not rejected) from the last 28 days. */
export async function pageBoostRecent(paths: string[]) {
  const db = await admin();
  const since = new Date(Date.now() - 28 * 864e5).toISOString();
  const r = await db
    .from("page_boosts")
    .select("path")
    .in("path", paths)
    .neq("status", "rejected")
    .gte("created_at", since);
  if (r.error) throw new Error(r.error.message);
  return [...new Set(((r.data ?? []) as Array<{ path: string }>).map((x) => x.path))];
}

/** Rejects concepts (e.g. written in the wrong language); live additions stay. */
export async function pageBoostReject(ids: number[]) {
  const db = await admin();
  const r = await db
    .from("page_boosts")
    .update({ status: "rejected" })
    .in("id", ids)
    .eq("status", "concept")
    .select("id");
  if (r.error) throw new Error(r.error.message);
  return { rejected: ((r.data ?? []) as Array<{ id: number }>).map((x) => x.id) };
}
