/**
 * New blog articles written by Claude (scripts/pms-import/write-blog.mjs): stored as concepts
 * ("review") with a planned publication date and a cover photo from Pexels. An editor approves
 * them in PMS → Blog ("Nieuwe artikels klaar"); approved articles go online by themselves on
 * their date. The same key never makes a second article.
 */
async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

export interface ArticleInput {
  key: string;
  topic: string;
  coverQuery: string;
  publishAt: string;
  translations: Array<{
    locale: string;
    title: string;
    slug: string;
    excerpt: string;
    html: string;
  }>;
}

export async function articleUpsert(a: ArticleInput) {
  const db = await admin();
  const marker = `article:${a.key}`;
  const found = await db
    .from("blog_posts")
    .select("id, status")
    .contains("legacy_urls", [marker])
    .limit(1);
  if (found.error) throw new Error(found.error.message);
  let id = (found.data?.[0] as { id: number } | undefined)?.id;
  if (!id) {
    const { suggestedAuthorId } = await import("./authors");
    const titleOf = (l: string) => a.translations.find((t) => t.locale === l)?.title ?? "";
    const author = await suggestedAuthorId(db, a.topic, titleOf("nl") || titleOf("en"));
    const ins = await db
      .from("blog_posts")
      .insert({
        ...(author ? { author_id: author } : {}),
        kind: "article",
        status: "review",
        topic: a.topic,
        source: "ai",
        legacy_urls: [marker],
        published_at: a.publishAt,
      })
      .select("id")
      .single();
    if (ins.error) throw new Error(ins.error.message);
    id = (ins.data as { id: number }).id;
  }
  const { guideCover } = await import("./import.server");
  const cover = await guideCover(db as never, `article-${a.key}`, a.coverQuery);
  if (cover) await db.from("blog_posts").update({ cover_path: cover }).eq("id", id);
  for (const t of a.translations) {
    const row = { post_id: id, ...t, origin: "ai", locked: false };
    let res = await db.from("blog_post_translations").upsert(row, { onConflict: "post_id,locale" });
    if (res.error && /slug/.test(res.error.message))
      res = await db
        .from("blog_post_translations")
        .upsert({ ...row, slug: `${t.slug}-${id}` }, { onConflict: "post_id,locale" });
    if (res.error) throw new Error(res.error.message);
  }
  return { id, cover, saved: a.translations.length };
}
