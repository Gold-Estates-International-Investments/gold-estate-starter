/**
 * The approved "Top 3" additions (db/pms/081), read with the public key: only status "live"
 * is visible. All of them in memory for 10 minutes (a few hundred at most).
 */
import { memo } from "./memo.server";

export interface PageBoost {
  heading: string;
  paragraphs: string[];
  faq: Array<{ q: string; a: string }>;
  links: Array<{ label: string; href: string }>;
}

function dbConfig() {
  const url =
    process.env["SUPABASE_URL"] ??
    (import.meta.env["VITE_SUPABASE_URL"] as string | undefined) ??
    "";
  const key =
    process.env["SUPABASE_PUBLISHABLE_KEY"] ??
    (import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined) ??
    "";
  return { url, key };
}

async function all(): Promise<Map<string, PageBoost>> {
  const { url, key } = dbConfig();
  if (!url || !key) return new Map();
  const res = await fetch(`${url}/rest/v1/page_boosts?select=path,content&status=eq.live`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  // The table does not exist yet (081 not run): no additions.
  if (!res.ok) return new Map();
  const rows = (await res.json()) as Array<{ path: string; content: Partial<PageBoost> }>;
  return new Map(
    rows.map((r) => [
      r.path.replace(/\/+$/, "") || "/",
      {
        heading: String(r.content.heading ?? ""),
        paragraphs: (r.content.paragraphs ?? []).map(String),
        faq: (r.content.faq ?? []).filter((f) => f?.q && f?.a),
        links: (r.content.links ?? []).filter((l) => l?.href?.startsWith("/") && l.label),
      },
    ]),
  );
}

export async function pageBoostFor(path: string): Promise<PageBoost | null> {
  const map = await memo("page-boosts", 10 * 60_000, all).catch(() => new Map<string, PageBoost>());
  return map.get(path.replace(/\/+$/, "") || "/") ?? null;
}
