/**
 * What every blog article is about (db/pms/079), for its lead blocks: the list of articles to
 * do (with a piece of their text and the places and regions the site knows), and saving the
 * result. Articles edited by hand in the PMS are kept.
 */
async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export async function blogTargetsTodo(force: boolean) {
  const db = await admin();
  const [posts, done, places] = await Promise.all([
    db
      .from("blog_posts")
      .select("id, kind, topic, blog_post_translations(locale, title, html)")
      .eq("status", "published")
      .eq("kind", "article"),
    db.from("blog_targets").select("post_id, edited"),
    db.rpc("site_places"),
  ]);
  if (posts.error) throw new Error(posts.error.message);
  const skip = new Set(
    ((done.data ?? []) as Array<{ post_id: number; edited: boolean }>)
      .filter((r) => r.edited || !force)
      .map((r) => r.post_id),
  );
  type P = {
    id: number;
    topic: string;
    blog_post_translations: Array<{ locale: string; title: string; html: string }>;
  };
  const items = ((posts.data ?? []) as P[])
    .filter((p) => !skip.has(p.id) && p.blog_post_translations.length)
    .map((p) => {
      const t =
        p.blog_post_translations.find((x) => x.locale === "nl") ??
        p.blog_post_translations.find((x) => x.locale === "en") ??
        p.blog_post_translations[0]!;
      return { id: p.id, topic: p.topic, title: t.title, text: plain(t.html).slice(0, 2500) };
    });
  type Place = { name: string; kind: string; country_code: string; region: string | null };
  const known = ((places.data ?? []) as Place[]).map((p) => ({
    name: p.name,
    country: p.country_code,
    region: p.region,
  }));
  return { items, places: known };
}

export interface BlogTargetRow {
  post_id: number;
  country: "es" | "ae" | "both";
  places: string[];
  regions: string[];
  kind: "regio" | "kopen" | "investeren" | "levensstijl";
}

export async function blogTargetsSave(rows: BlogTargetRow[]) {
  const db = await admin();
  const edited = await db
    .from("blog_targets")
    .select("post_id")
    .eq("edited", true)
    .in(
      "post_id",
      rows.map((r) => r.post_id),
    );
  const keep = new Set(((edited.data ?? []) as Array<{ post_id: number }>).map((r) => r.post_id));
  const out = rows
    .filter((r) => !keep.has(r.post_id))
    .map((r) => ({ ...r, edited: false, updated_at: new Date().toISOString() }));
  if (!out.length) return { saved: 0 };
  const r = await db.from("blog_targets").upsert(out, { onConflict: "post_id" });
  if (r.error) throw new Error(r.error.message);
  return { saved: out.length };
}
