/**
 * Night job "blogcta" (scripts/pms-import/blog-cta.mjs, db/pms/070): published blog articles
 * that have no question for the adviser yet, and saving the questions Claude wrote. Questions
 * edited by hand (origin "manual") are never overwritten.
 */
async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

export async function blogCtaTodo(limit: number) {
  const db = await admin();
  const done = await db.from("blog_cta").select("post_id");
  if (done.error) throw new Error(done.error.message);
  const have = new Set((done.data ?? []).map((r: { post_id: number }) => r.post_id));
  const posts = await db
    .from("blog_posts")
    .select("id, topic, kind, blog_post_translations(locale, title, excerpt, html)")
    .eq("status", "published")
    .neq("kind", "guide")
    .order("published_at", { ascending: false })
    .limit(2000);
  if (posts.error) throw new Error(posts.error.message);
  type P = {
    id: number;
    topic: string;
    blog_post_translations: Array<{
      locale: string;
      title: string;
      excerpt: string | null;
      html: string;
    }>;
  };
  return ((posts.data ?? []) as P[])
    .filter((p) => !have.has(p.id) && p.blog_post_translations.length)
    .slice(0, limit)
    .map((p) => {
      const tr = p.blog_post_translations;
      const src = tr.find((t) => t.locale === "nl") ?? tr.find((t) => t.locale === "en") ?? tr[0]!;
      return {
        id: p.id,
        topic: p.topic,
        locales: tr.map((t) => t.locale),
        title: src.title,
        excerpt: src.excerpt ?? "",
        text: plain(src.html).slice(0, 2500),
      };
    });
}

export interface CtaInput {
  post_id: number;
  locale: string;
  question: string;
  prefill: string;
  country: "es" | "ae" | "both";
  place: string | null;
}

export async function blogCtaSave(rows: CtaInput[]) {
  const db = await admin();
  const ids = [...new Set(rows.map((r) => r.post_id))];
  const manual = await db
    .from("blog_cta")
    .select("post_id, locale")
    .in("post_id", ids)
    .eq("origin", "manual");
  if (manual.error) throw new Error(manual.error.message);
  const keep = new Set(
    (manual.data ?? []).map((r: { post_id: number; locale: string }) => `${r.post_id}:${r.locale}`),
  );
  const out = rows
    .filter((r) => !keep.has(`${r.post_id}:${r.locale}`))
    .map((r) => ({ ...r, origin: "ai", updated_at: new Date().toISOString() }));
  if (!out.length) return { saved: 0 };
  const res = await db.from("blog_cta").upsert(out, { onConflict: "post_id,locale" });
  if (res.error) throw new Error(res.error.message);
  return { saved: out.length };
}
