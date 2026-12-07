/**
 * The approved editorial texts of the town pages (db/pms/089 area_texts, PMS → Gemeenten), read
 * with the public key: only status "approved" is visible. All of them in memory for 10 minutes
 * (a few thousand rows at most), so a text is online within 10 minutes of its approval.
 */
import { normalizeBlocks, type AreaBlocks } from "./area-blocks";
import { memo } from "./memo.server";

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

/** "region/town-slug" → language → blocks. */
export type ApprovedTexts = Map<string, Record<string, AreaBlocks>>;

async function load(): Promise<ApprovedTexts> {
  const { url, key } = dbConfig();
  const out: ApprovedTexts = new Map();
  if (!url || !key) return out;
  const res = await fetch(
    `${url}/rest/v1/area_texts?select=region,town_slug,locale,blocks&status=eq.approved&limit=5000`,
    { headers: { apikey: key, Authorization: `Bearer ${key}` } },
  );
  // The table does not exist yet (089 not run): the texts of src/data/areas only.
  if (!res.ok) return out;
  const rows = (await res.json()) as Array<{
    region: string;
    town_slug: string;
    locale: string;
    blocks: unknown;
  }>;
  for (const r of rows) {
    const k = `${r.region}/${r.town_slug}`;
    const m = out.get(k) ?? {};
    const b = normalizeBlocks(r.blocks);
    if (b.intro.length || b.location.length) m[r.locale] = b;
    out.set(k, m);
  }
  return out;
}

export const approvedAreaTexts = () =>
  memo("area-texts", 10 * 60_000, load).catch(() => new Map() as ApprovedTexts);

/** The approved blocks of a town in a language (French also for fr-be), else English, else none. */
export function pickBlocks(
  texts: ApprovedTexts,
  region: string,
  slug: string,
  locale: string,
): AreaBlocks | null {
  const m = texts.get(`${region}/${slug}`);
  if (!m) return null;
  return m[locale] ?? m["en"] ?? null;
}
