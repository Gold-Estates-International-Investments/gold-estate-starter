/**
 * Automatic publishing (Bruno, 7 and 12 Dec 2026: "ik wil zelf niets meer goedkeuren"):
 * everything the automatic tasks write goes online without a human click when it passes this
 * quality gate; what fails stays a concept, with the reason in the log of the run.
 *
 *  - Blog refreshes (blog_refresh "te_keuren"): the same as approve_blog_refresh() in
 *    db/pms/072 (texts replaced at the same address, refreshed_at = now).
 *  - New articles and guides written by Claude (blog_posts "review", source "ai"): published
 *    on their planned date (published_at), signed by Bruno De Troch (docs/stand-van-zaken.md:
 *    until the other authors agree to automatic texts under their name).
 *  - Town texts (area_texts "concept"): all languages of one run approved together.
 *  - Top 3 additions (page_boosts "concept"): live.
 *
 * The gate: enough text, sources for facts (refreshes), no names of competitors or portals,
 * no placeholders or editor notes in the text, only our regions in a new title, and complete
 * (all languages of a run, a cover photo for an article). Social posts, the market report and
 * translations of online texts never waited for approval; partner pages are not automatic.
 * Runs at the end of the night (GitHub Action "Auto publish") and by hand (dry run possible).
 */

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

const BANNED =
  /hipestates|azull|hihomes|spaansvastgoed|uniqestates|idealista|fotocasa|kyero|thinkspain|rightmove|bayut|property ?finder|lorem ipsum|\bTODO\b|NA TE KIJKEN|\[(naam|name|link|bron|source|e-mail|nummer)\]|commissie(percentage)? van|commission rate/i;
const OTHER_REGIONS =
  /mallorca|majorca|ibiza|menorca|costa brava|costa daurada|costa dorada|algarve|gran canaria|lanzarote|fuerteventura|la palma\b|abu dhabi|ras al khaimah|sharjah/i;

export function plainText(html: string): string {
  return String(html ?? "")
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const words = (html: string) => plainText(html).split(" ").filter(Boolean).length;

/** Problems with one text (empty: it passes). */
export function textProblems(
  t: { title: string; html: string },
  opts: { minWords: number; newTitle?: boolean },
): string[] {
  const out: string[] = [];
  const n = words(t.html);
  if (n < opts.minWords) out.push(`te kort (${n} woorden, min. ${opts.minWords})`);
  const hit = `${t.title} ${plainText(t.html)}`.match(BANNED);
  if (hit) out.push(`verboden woord of plaatshouder: "${hit[0]}"`);
  if (opts.newTitle) {
    const r = t.title.match(OTHER_REGIONS);
    if (r) out.push(`regio waar we niet actief zijn in de titel: "${r[0]}"`);
  }
  return out;
}

type Result = { id: string; ok: boolean; problems: string[] };

async function brunoAuthorId(db: Awaited<ReturnType<typeof admin>>) {
  const { DEFAULT_AUTHOR } = await import("./authors");
  const r = await db.from("blog_authors").select("id").eq("slug", DEFAULT_AUTHOR).limit(1);
  return ((r.data?.[0] as { id: number } | undefined)?.id ?? null) || null;
}

async function refreshes(db: Awaited<ReturnType<typeof admin>>, dry: boolean): Promise<Result[]> {
  const r = await db
    .from("blog_refresh")
    .select("post_id, locale, title, excerpt, html, faq, sources")
    .eq("status", "te_keuren");
  if (r.error) throw new Error(r.error.message);
  type Row = {
    post_id: number;
    locale: string;
    title: string;
    excerpt: string | null;
    html: string;
    faq: unknown;
    sources: unknown;
  };
  const byPost = new Map<number, Row[]>();
  for (const x of (r.data ?? []) as Row[])
    byPost.set(x.post_id, [...(byPost.get(x.post_id) ?? []), x]);
  const out: Result[] = [];
  for (const [postId, rows] of byPost) {
    const problems = rows.flatMap((x) =>
      textProblems(x, { minWords: 250 }).map((p) => `${x.locale}: ${p}`),
    );
    if (!rows.some((x) => Array.isArray(x.sources) && x.sources.length > 0))
      problems.push("geen bronnen voor de feiten");
    const ok = problems.length === 0;
    out.push({ id: `vernieuwing #${postId}`, ok, problems });
    if (!ok || dry) continue;
    for (const x of rows) {
      const u = await db
        .from("blog_post_translations")
        .update({
          title: x.title,
          html: x.html,
          ...(x.excerpt ? { excerpt: x.excerpt } : {}),
          ...(x.faq ? { faq: x.faq } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq("post_id", postId)
        .eq("locale", x.locale);
      if (u.error) throw new Error(u.error.message);
    }
    const now = new Date().toISOString();
    const s = await db
      .from("blog_refresh")
      .update({ status: "goedgekeurd", decided_at: now })
      .eq("post_id", postId)
      .eq("status", "te_keuren");
    if (s.error) throw new Error(s.error.message);
    const p = await db.from("blog_posts").update({ refreshed_at: now }).eq("id", postId);
    if (p.error) throw new Error(p.error.message);
  }
  return out;
}

async function newTexts(db: Awaited<ReturnType<typeof admin>>, dry: boolean): Promise<Result[]> {
  const r = await db
    .from("blog_posts")
    .select("id, kind, cover_path, cover_url, blog_post_translations(locale, title, html)")
    .eq("status", "review")
    .eq("source", "ai");
  if (r.error) throw new Error(r.error.message);
  type P = {
    id: number;
    kind: string;
    cover_path: string | null;
    cover_url: string | null;
    blog_post_translations: Array<{ locale: string; title: string; html: string }>;
  };
  const author = dry ? null : await brunoAuthorId(db);
  const out: Result[] = [];
  for (const p of (r.data ?? []) as P[]) {
    const guide = p.kind === "guide";
    const tr = p.blog_post_translations;
    const problems = tr.flatMap((t) =>
      textProblems(t, { minWords: guide ? 900 : 500, newTitle: true }).map(
        (x) => `${t.locale}: ${x}`,
      ),
    );
    if (!tr.some((t) => t.locale === "nl" || t.locale === "nl-be" || t.locale === "en"))
      problems.push("geen Nederlandse of Engelse tekst");
    if (!guide && !p.cover_path && !p.cover_url) problems.push("geen coverfoto");
    const ok = problems.length === 0;
    out.push({ id: `${guide ? "gids" : "artikel"} #${p.id}`, ok, problems });
    if (!ok || dry) continue;
    const u = await db
      .from("blog_posts")
      .update({ status: "published", ...(author ? { author_id: author } : {}) })
      .eq("id", p.id)
      .eq("status", "review");
    if (u.error) throw new Error(u.error.message);
  }
  return out;
}

async function townTexts(db: Awaited<ReturnType<typeof admin>>, dry: boolean): Promise<Result[]> {
  const r = await db
    .from("area_texts")
    .select("id, region, town_slug, locale, blocks, batch")
    .eq("status", "concept");
  if (r.error) throw new Error(r.error.message);
  type Row = {
    id: number;
    region: string;
    town_slug: string;
    locale: string;
    blocks: Record<string, unknown> | null;
    batch: string | null;
  };
  const groups = new Map<string, Row[]>();
  for (const x of (r.data ?? []) as Row[]) {
    const k = x.batch ?? `${x.region}/${x.town_slug}`;
    groups.set(k, [...(groups.get(k) ?? []), x]);
  }
  const out: Result[] = [];
  for (const rows of groups.values()) {
    const town = `${rows[0]!.region}/${rows[0]!.town_slug}`;
    const problems: string[] = [];
    if (!rows.some((x) => x.locale === "nl-be")) problems.push("geen Vlaamse basistekst");
    for (const x of rows) {
      const { check: _check, ...blocks } = x.blocks ?? {};
      const text = JSON.stringify(blocks);
      const n = plainText(text).split(" ").length;
      if (n < 150) problems.push(`${x.locale}: te kort (${n} woorden)`);
      const hit = text.match(BANNED);
      if (hit) problems.push(`${x.locale}: verboden woord of plaatshouder "${hit[0]}"`);
    }
    const ok = problems.length === 0;
    out.push({ id: `gemeente ${town}`, ok, problems });
    if (!ok || dry) continue;
    const u = await db
      .from("area_texts")
      .update({ status: "approved" })
      .in(
        "id",
        rows.map((x) => x.id),
      );
    if (u.error) throw new Error(u.error.message);
  }
  return out;
}

async function boosts(db: Awaited<ReturnType<typeof admin>>, dry: boolean): Promise<Result[]> {
  const r = await db.from("page_boosts").select("id, path, content").eq("status", "concept");
  if (r.error) throw new Error(r.error.message);
  const out: Result[] = [];
  for (const b of (r.data ?? []) as Array<{ id: number; path: string; content: unknown }>) {
    const text = JSON.stringify(b.content ?? {});
    const problems: string[] = [];
    const n = plainText(text).split(" ").length;
    if (n < 80) problems.push(`te kort (${n} woorden)`);
    const hit = text.match(BANNED);
    if (hit) problems.push(`verboden woord of plaatshouder "${hit[0]}"`);
    const ok = problems.length === 0;
    out.push({ id: `Top 3 ${b.path}`, ok, problems });
    if (!ok || dry) continue;
    const u = await db
      .from("page_boosts")
      .update({ status: "live" })
      .eq("id", b.id)
      .eq("status", "concept");
    if (u.error) throw new Error(u.error.message);
  }
  return out;
}

/** Puts everything that passes the gate online; `dry`: only reports. */
export async function autoPublish(dry = false) {
  const db = await admin();
  const results = [
    ...(await refreshes(db, dry)),
    ...(await newTexts(db, dry)),
    ...(await townTexts(db, dry)),
    ...(await boosts(db, dry)),
  ];
  return {
    dry,
    published: results.filter((r) => r.ok).map((r) => r.id),
    held: results.filter((r) => !r.ok).map((r) => ({ id: r.id, problems: r.problems })),
  };
}
