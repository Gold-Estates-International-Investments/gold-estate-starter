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
  // Search Console (db/pms/080): clicks and impressions of the last 90 days, old addresses
  // included; the 50 best articles are refreshed first.
  const rank = await db.rpc("blog_gsc_ranking", { _days: 90 });
  const ranking = (
    (rank.data ?? []) as Array<{
      post_id: number;
      clicks: number;
      impressions: number;
      avg_position: number | null;
    }>
  ).map((r, i) => ({ ...r, rank: i + 1 }));
  const byId = new Map(ranking.map((r) => [r.post_id, r]));
  const withGsc = list.map((c) => {
    const r = byId.get(c.id);
    return {
      ...c,
      clicks: r?.clicks ?? 0,
      impressions: r?.impressions ?? 0,
      rank: r?.rank ?? null,
    };
  });
  // pending: articles waiting for approval (the job pauses when too many wait).
  return { pending, list: withGsc, ranked: ranking.length };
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

/** Pages an article may link to (region pages, guides, listings), in one language. */
export async function blogLinkTargets(lang: string) {
  const [{ REGIONS, regionPath }, { guidesIndex, guideLocale }, i18n] = await Promise.all([
    import("@/lib/areas"),
    import("@/lib/guides.server"),
    import("@/i18n"),
  ]);
  const code = (i18n.locales.some((l) => l.code === lang) ? lang : "nl") as Parameters<
    typeof regionPath
  >[0];
  const site = "https://gold-estates.com";
  const guides = (await guidesIndex()).flatMap((g) => {
    const l = guideLocale(g.text, code);
    const t = l ? g.text[l] : undefined;
    return t ? [{ title: t.title, url: `${site}${i18n.guidePath(code, t.slug)}` }] : [];
  });
  return {
    regions: REGIONS.map((r) => ({
      name: r.name[code] ?? r.db,
      url: `${site}${regionPath(code, r)}`,
    })),
    guides,
    listings: `${site}${i18n.listingsPath(code)}`,
  };
}
