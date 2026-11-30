/**
 * Night job "Guide PDFs" (scripts/pms-import/guide-pdf.mjs, db/pms/071): which guides need a
 * (new) PDF per language, a signed upload address for the file, and recording it as made.
 */
async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

export const pdfPath = (postId: number, locale: string) => `guides/${postId}/${locale}.pdf`;

/** Published guides whose PDF is missing or older than the text, per language. */
export async function guidePdfTodo(force: boolean) {
  const db = await admin();
  const posts = await db
    .from("blog_posts")
    .select(
      "id, topic, cover_path, cover_url, legacy_urls, blog_post_translations(locale, title, excerpt, html, faq, updated_at)",
    )
    .eq("kind", "guide")
    // Market reports already as a concept, so the PDF can be read before approving.
    .or(
      "status.eq.published,and(status.eq.review,legacy_urls.cs.{guide:marktbarometer-dubai}),and(status.eq.review,legacy_urls.cs.{guide:marktbarometer-spanje})",
    );
  if (posts.error) throw new Error(posts.error.message);
  const made = await db.from("guide_pdfs").select("post_id, locale, made_at");
  if (made.error) throw new Error(made.error.message);
  const when = new Map(
    (made.data ?? []).map((r: { post_id: number; locale: string; made_at: string }) => [
      `${r.post_id}:${r.locale}`,
      r.made_at,
    ]),
  );
  const base = process.env["SUPABASE_URL"] ?? "";
  type T = {
    locale: string;
    title: string;
    excerpt: string | null;
    html: string;
    faq: Array<{ q: string; a: string }> | null;
    updated_at: string | null;
  };
  type P = {
    id: number;
    topic: string;
    cover_path: string | null;
    cover_url: string | null;
    legacy_urls: string[] | null;
    blog_post_translations: T[];
  };
  // Market reports: the map (Spain) and the other market's key figures in the PDF.
  const { reportLanding } = await import("@/lib/reports.server");
  const reportOf = (p: P) =>
    p.legacy_urls?.includes("guide:marktbarometer-dubai")
      ? ("ae" as const)
      : p.legacy_urls?.includes("guide:marktbarometer-spanje")
        ? ("es" as const)
        : null;
  const out = [];
  for (const p of (posts.data ?? []) as P[]) {
    const cover = p.cover_path
      ? `${base}/storage/v1/object/public/blog-images/${p.cover_path}`
      : p.cover_url;
    const report = reportOf(p);
    const other = report ? await reportLanding(report === "ae" ? "es" : "ae", true) : null;
    const own = report ? await reportLanding(report, true) : null;
    for (const t of p.blog_post_translations) {
      const at = when.get(`${p.id}:${t.locale}`);
      if (!force && at && (!t.updated_at || at >= t.updated_at)) continue;
      out.push({
        id: p.id,
        topic: p.topic,
        locale: t.locale,
        title: t.title,
        excerpt: t.excerpt ?? "",
        html: t.html,
        faq: t.faq ?? [],
        cover,
        report,
        other: other
          ? { market: other.market, edition: other.edition, key_stats: other.key_stats }
          : null,
        // The specialist of a market report: on the cover and on a page of their own.
        specialist: own?.specialist ?? null,
        // The landing data of a market report (key figures, hook, edition, licence).
        landing: own
          ? {
              market: own.market,
              edition: own.edition,
              headline: own.headline,
              key_stats: own.key_stats,
              licence: own.licence,
              mag: own.mag ?? null,
            }
          : null,
      });
    }
  }
  return out;
}

export async function guidePdfUpload(postId: number, locale: string) {
  const db = await admin();
  const path = pdfPath(postId, locale);
  const r = await db.storage.from("guide-pdfs").createSignedUploadUrl(path, { upsert: true });
  if (r.error) throw new Error(r.error.message);
  return { path, url: r.data.signedUrl };
}

export async function guidePdfDone(postId: number, locale: string, bytes: number, pages: number) {
  const db = await admin();
  const res = await db.from("guide_pdfs").upsert(
    {
      post_id: postId,
      locale,
      path: pdfPath(postId, locale),
      bytes,
      pages,
      made_at: new Date().toISOString(),
    },
    { onConflict: "post_id,locale" },
  );
  if (res.error) throw new Error(res.error.message);
  return { ok: true };
}

/** A temporary download link for a visitor who filled in the form (7 days). */
export async function guidePdfLink(postId: number, locale: string): Promise<string | null> {
  const db = await admin();
  const row = await db
    .from("guide_pdfs")
    .select("locale, path")
    .eq("post_id", postId)
    .in("locale", [locale, locale === "nl-be" ? "nl" : locale, "en", "nl"]);
  if (row.error || !row.data?.length) return null;
  type R = { locale: string; path: string };
  const rows = row.data as R[];
  const pick =
    rows.find((r) => r.locale === locale) ??
    rows.find((r) => r.locale === "nl" && locale === "nl-be") ??
    rows.find((r) => r.locale === "en") ??
    rows[0]!;
  const r = await db.storage
    .from("guide-pdfs")
    .createSignedUrl(pick.path, 7 * 24 * 3600, { download: true });
  return r.error ? null : r.data.signedUrl;
}
