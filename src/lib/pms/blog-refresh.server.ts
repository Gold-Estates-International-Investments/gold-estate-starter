/**
 * Night job "Blog refresh" (scripts/pms-import/blog-refresh.mjs, db/pms/072): published blog
 * articles that were not brought up to date yet, one article's texts, and saving the new
 * versions as "te_keuren" (an editor approves them in PMS → Blog).
 */
async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

export async function blogRefreshCandidates() {
  const db = await admin();
  const busy = await db.from("blog_refresh").select("post_id, status");
  if (busy.error) throw new Error(busy.error.message);
  const rows = (busy.data ?? []) as Array<{ post_id: number; status: string }>;
  const skip = new Set(rows.map((r) => r.post_id));
  const pending = new Set(rows.filter((r) => r.status === "te_keuren").map((r) => r.post_id)).size;
  const posts = await db
    .from("blog_posts")
    .select("id, topic, published_at, refreshed_at, blog_post_translations(locale, title, excerpt)")
    .eq("status", "published")
    .neq("kind", "guide")
    .is("refreshed_at", null)
    .order("published_at", { ascending: false })
    .limit(2000);
  if (posts.error) throw new Error(posts.error.message);
  type P = {
    id: number;
    topic: string;
    published_at: string | null;
    blog_post_translations: Array<{ locale: string; title: string; excerpt: string | null }>;
  };
  const list = ((posts.data ?? []) as P[])
    .filter((p) => !skip.has(p.id) && p.blog_post_translations.length)
    .map((p) => {
      const tr = p.blog_post_translations;
      const t = tr.find((x) => x.locale === "nl") ?? tr.find((x) => x.locale === "en") ?? tr[0]!;
      return {
        id: p.id,
        topic: p.topic,
        date: (p.published_at ?? "").slice(0, 10),
        title: t.title,
        excerpt: (t.excerpt ?? "").slice(0, 200),
        locales: tr.map((x) => x.locale),
      };
    });
  // pending: articles waiting for approval (the job pauses when too many wait).
  return { pending, list };
}

export async function blogRefreshSource(postId: number) {
  const db = await admin();
  const r = await db
    .from("blog_post_translations")
    .select("locale, title, excerpt, html, faq")
    .eq("post_id", postId);
  if (r.error) throw new Error(r.error.message);
  return r.data ?? [];
}

export async function blogRefreshSave(
  rows: Array<{
    post_id: number;
    locale: string;
    title: string;
    excerpt: string;
    html: string;
    summary: string;
    faq?: Array<{ q: string; a: string }> | undefined;
    sources: Array<{ title: string; url: string }>;
  }>,
) {
  const db = await admin();
  const res = await db.from("blog_refresh").upsert(
    rows.map((r) => ({ ...r, status: "te_keuren", created_at: new Date().toISOString() })),
    { onConflict: "post_id,locale" },
  );
  if (res.error) throw new Error(res.error.message);
  return { saved: rows.length };
}

/** All guides that are online or waiting (for expanding them, scripts/pms-import/expand-guides.mjs). */
export async function guidesAll() {
  const db = await admin();
  const r = await db
    .from("blog_posts")
    .select("id, status, blog_post_translations(locale, title)")
    .eq("kind", "guide")
    .in("status", ["published", "review"])
    .order("sort_order", { ascending: true });
  if (r.error) throw new Error(r.error.message);
  type P = {
    id: number;
    status: string;
    blog_post_translations: Array<{ locale: string; title: string }>;
  };
  return ((r.data ?? []) as P[]).map((p) => ({
    id: p.id,
    status: p.status,
    title:
      p.blog_post_translations.find((t) => t.locale === "nl")?.title ??
      p.blog_post_translations[0]?.title ??
      "",
    locales: p.blog_post_translations.map((t) => t.locale),
  }));
}
