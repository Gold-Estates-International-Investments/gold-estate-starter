/**
 * Editorial texts of the town pages (db/pms/089, scripts/pms-import/area-texts.mjs, PMS →
 * Gemeenten): the queue of towns still to write (biggest first) with the facts the writer may
 * use, and saving a written text as a concept in every language.
 */
import { AREA_TEXT_LOCALES, normalizeBlocks } from "@/lib/area-blocks";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

/**
 * Towns to write: every town or community with at least 3 homes for sale, most homes first,
 * without a concept or approved text yet (a rejected one may be written again after 14 days).
 * `only` ("region/slug") picks towns by hand, also ones that already have a text.
 */
export async function areaTodo(limit = 8, only: string[] = []) {
  const { townsForTexts, marketFor } = await import("@/lib/areas.server");
  const db = await admin();
  const all = await townsForTexts();
  const since = new Date(Date.now() - 14 * 864e5).toISOString();
  const r = await db
    .from("area_texts")
    .select("region,town_slug,status,created_at")
    .or(`status.in.(concept,approved),and(status.eq.rejected,created_at.gte.${since})`);
  if (r.error) throw new Error(r.error.message);
  const busy = new Set(
    ((r.data ?? []) as Array<{ region: string; town_slug: string }>).map(
      (x) => `${x.region}/${x.town_slug}`,
    ),
  );
  const want = new Set(only);
  const picked = (
    want.size
      ? all.filter((t) => want.has(`${t.region}/${t.slug}`))
      : all.filter((t) => !busy.has(`${t.region}/${t.slug}`))
  ).slice(0, Math.min(Math.max(limit, 1), 30));
  return Promise.all(
    picked.map(async (t) => ({ ...t, market: await marketFor(t.region, t.names) })),
  );
}

export interface AreaTextRow {
  region: string;
  town_slug: string;
  town_name: string;
  locale: string;
  blocks: unknown;
  author: string;
  model: string;
}

/** Saves one town in every language as concepts of one batch; older concepts are replaced. */
export async function areaTextSave(rows: AreaTextRow[], facts: unknown) {
  const db = await admin();
  const ok = rows.filter((x) => (AREA_TEXT_LOCALES as readonly string[]).includes(x.locale));
  if (!ok.length) throw new Error("no rows");
  const batch = crypto.randomUUID();
  const { region, town_slug } = ok[0]!;
  // One concept per town at a time: an older unread concept goes away.
  const old = await db
    .from("area_texts")
    .update({ status: "replaced" })
    .eq("region", region)
    .eq("town_slug", town_slug)
    .eq("status", "concept");
  if (old.error) throw new Error(old.error.message);
  const ins = await db
    .from("area_texts")
    .insert(
      ok.map((x) => ({
        region: x.region,
        town_slug: x.town_slug,
        town_name: x.town_name,
        locale: x.locale,
        blocks: normalizeBlocks(x.blocks),
        author: x.author,
        model: x.model,
        status: "concept",
        batch,
        facts,
      })),
    )
    .select("id");
  if (ins.error) throw new Error(ins.error.message);
  return { batch, ids: ((ins.data ?? []) as Array<{ id: number }>).map((x) => x.id) };
}
