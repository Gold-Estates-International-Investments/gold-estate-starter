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

/**
 * Blog articles after the top 50 (scripts/pms-import/blog-refresh.mjs): every online article,
 * also the ones refreshed before, with Search Console for the last 28 days and the 28 days
 * before (from blog_gsc_ranking over 28 and 56 days), so the script can see which ones lost
 * ground. `waiting`: a new version is already waiting for approval.
 */
export async function blogSignalCandidates() {
  const db = await admin();
  const [busy, posts, r28, r56] = await Promise.all([
    db.from("blog_refresh").select("post_id").eq("status", "te_keuren"),
    db
      .from("blog_posts")
      .select("id, topic, published_at, refreshed_at, blog_post_translations(locale, title)")
      .eq("status", "published")
      .neq("kind", "guide")
      .limit(2000),
    db.rpc("blog_gsc_ranking", { _days: 28 }),
    db.rpc("blog_gsc_ranking", { _days: 56 }),
  ]);
  for (const r of [busy, posts, r28, r56]) if (r.error) throw new Error(r.error.message);
  const waiting = new Set(((busy.data ?? []) as Array<{ post_id: number }>).map((r) => r.post_id));
  type G = { post_id: number; clicks: number; impressions: number; avg_position: number | null };
  const now = new Map(((r28.data ?? []) as G[]).map((g) => [g.post_id, g]));
  const both = new Map(((r56.data ?? []) as G[]).map((g) => [g.post_id, g]));
  type P = {
    id: number;
    topic: string;
    published_at: string | null;
    refreshed_at: string | null;
    blog_post_translations: Array<{ locale: string; title: string }>;
  };
  const round = (n: number | null) => (n == null ? null : Math.round(n * 10) / 10);
  const articles = ((posts.data ?? []) as P[])
    .filter((p) => p.blog_post_translations.length)
    .map((p) => {
      const tr = p.blog_post_translations;
      const t = tr.find((x) => x.locale === "nl") ?? tr.find((x) => x.locale === "en") ?? tr[0]!;
      const a = now.get(p.id);
      const b = both.get(p.id);
      const clicks = Number(a?.clicks ?? 0);
      const impressions = Number(a?.impressions ?? 0);
      const prevClicks = Math.max(0, Number(b?.clicks ?? 0) - clicks);
      const prevImpr = Math.max(0, Number(b?.impressions ?? 0) - impressions);
      // Position of the 28 days before: the impression-weighted average of 56 days minus the last 28.
      const prevPos =
        prevImpr > 0 && b?.avg_position != null
          ? (Number(b.avg_position) * Number(b.impressions) -
              Number(a?.avg_position ?? 0) * impressions) /
            prevImpr
          : null;
      return {
        id: p.id,
        topic: p.topic,
        title: t.title,
        locales: tr.map((x) => x.locale),
        published_at: (p.published_at ?? "").slice(0, 10),
        refreshed_at: p.refreshed_at,
        waiting: waiting.has(p.id),
        clicks,
        impressions,
        position: round(a?.avg_position ?? null),
        prevClicks,
        prevImpressions: prevImpr,
        prevPosition: round(prevPos),
      };
    });
  return { pending: waiting.size, articles };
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

const BLOG_LOCALES = ["nl", "nl-be", "en", "fr", "es", "de", "pl"] as const;

/**
 * Published articles and guides that miss one or more site languages, for translating them
 * (scripts/pms-import/blog-translate.mjs). `ids` are article numbers as in the address
 * (/fr/blog/269-…: below 1000 the old-site number, legacy_id; else the id); without ids every
 * article that misses a language, up to `limit`.
 */
export async function blogTranslateTodo(ids: number[] | undefined, limit: number) {
  const db = await admin();
  let q = db
    .from("blog_posts")
    .select("id, legacy_id, kind, blog_post_translations(locale)")
    .eq("status", "published")
    .order("published_at", { ascending: false });
  if (ids?.length) {
    const legacy = ids.filter((i) => i < 1000);
    const own = ids.filter((i) => i >= 1000);
    const parts = [
      legacy.length ? `legacy_id.in.(${legacy.join(",")})` : "",
      own.length ? `id.in.(${own.join(",")})` : "",
    ].filter(Boolean);
    q = q.or(parts.join(","));
  }
  const r = await q.limit(2000);
  if (r.error) throw new Error(r.error.message);
  type Row = {
    id: number;
    legacy_id: number | null;
    kind: string;
    blog_post_translations: Array<{ locale: string }>;
  };
  return ((r.data ?? []) as Row[])
    .map((p) => {
      const have = p.blog_post_translations.map((t) => t.locale);
      return {
        id: p.id,
        legacy_id: p.legacy_id,
        kind: p.kind,
        have,
        missing: BLOG_LOCALES.filter((l) => !have.includes(l)),
      };
    })
    .filter((p) => p.have.length && p.missing.length)
    .slice(0, limit);
}

/**
 * New language versions of an online article (a faithful translation of its approved text):
 * only languages the article does not have yet, never overwriting a text. A slug already used
 * in that language gets the article number added.
 */
export async function blogTranslationAdd(
  rows: Array<{
    post_id: number;
    locale: string;
    title: string;
    slug: string;
    excerpt: string;
    html: string;
    faq?: Array<{ q: string; a: string }> | undefined;
  }>,
) {
  const db = await admin();
  let saved = 0;
  for (const t of rows) {
    const has = await db
      .from("blog_post_translations")
      .select("locale")
      .eq("post_id", t.post_id)
      .eq("locale", t.locale)
      .maybeSingle();
    if (has.error) throw new Error(has.error.message);
    if (has.data) continue;
    const row = { ...t, faq: t.faq ?? [], origin: "ai", locked: false };
    let res = await db.from("blog_post_translations").insert(row);
    if (res.error && /slug/.test(res.error.message))
      res = await db
        .from("blog_post_translations")
        .insert({ ...row, slug: `${t.slug}-${t.post_id}` });
    if (res.error) throw new Error(res.error.message);
    saved += 1;
  }
  return { saved, skipped: rows.length - saved };
}
