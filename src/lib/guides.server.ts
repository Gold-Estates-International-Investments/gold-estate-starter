/**
 * Server-only: guides (db/pms/043_guides.sql) — blog posts of kind "guide", with questions
 * and answers per language. Read with the public key: only published guides are returned.
 */
import type { Locale } from "@/i18n/locales";
import { memo } from "./memo.server";

type TextLocale = Exclude<Locale, "fr-be">;

export interface GuideFaq {
  q: string;
  a: string;
}

export interface GuideText {
  title: string;
  slug: string;
  excerpt: string;
}

export interface GuideSummary {
  id: number;
  image: string;
  sort: number;
  updated: string;
  text: Partial<Record<TextLocale, GuideText>>;
  /** Languages with a downloadable PDF (db/pms/071); empty before 071 or before the first run. */
  pdf: string[];
  /** When it went online (for "new on our site" in the weekly mail). */
  published: string | null;
}

export interface GuideDetail extends GuideSummary {
  /** Language the text is in (may differ from the page language when missing). */
  lang: TextLocale;
  html: string;
  faq: GuideFaq[];
  seoTitle: string | null;
  seoDescription: string | null;
  /** Author slug (blog_authors.slug, chosen when approving), or null: the company. */
  author: string | null;
}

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

async function rest<T>(path: string): Promise<T> {
  const { url, key } = dbConfig();
  if (!url || !key) throw new Error("Database URL or key missing");
  const res = await fetch(`${url}/rest/v1/${path}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  if (!res.ok) throw new Error(`guides ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as T;
}

interface Row {
  id: number;
  sort_order: number;
  updated_at: string;
  published_at?: string | null;
  cover_path: string | null;
  cover_url: string | null;
  blog_authors?: { slug: string; name: string } | null;
  blog_post_translations: Array<{
    locale: TextLocale;
    title: string;
    slug: string;
    excerpt: string | null;
    html?: string;
    faq?: unknown;
    seo_title?: string | null;
    seo_description?: string | null;
  }>;
}

const image = (r: Row) =>
  r.cover_path
    ? `${dbConfig().url}/storage/v1/object/public/blog-images/${r.cover_path}`
    : (r.cover_url ?? "");

function summary(r: Row): GuideSummary {
  const text: GuideSummary["text"] = {};
  for (const t of r.blog_post_translations)
    text[t.locale] = { title: t.title, slug: t.slug, excerpt: t.excerpt ?? "" };
  return {
    id: r.id,
    image: image(r),
    sort: r.sort_order,
    updated: r.updated_at,
    text,
    pdf: [],
    published: r.published_at ?? null,
  };
}

/** Best language for a guide: the page language, then Dutch/Flemish, English, any. */
export function guideLocale(text: GuideSummary["text"], code: Locale): TextLocale | undefined {
  const want: TextLocale = code === "fr-be" ? "fr" : code;
  const order: TextLocale[] = [
    want,
    ...(want === "nl-be" ? (["nl"] as const) : want === "nl" ? (["nl-be"] as const) : []),
    "en",
    "nl",
  ];
  return order.find((l) => text[l]) ?? (Object.keys(text)[0] as TextLocale | undefined);
}

/** Every published guide (memory cache 5 minutes). Empty before 043 or without guides. */
/** Which guides have a PDF in which languages (db/pms/071). */
function pdfLocales(): Promise<Map<number, string[]>> {
  return memo("guidePdfs", 5 * 60_000, async () => {
    const map = new Map<number, string[]>();
    try {
      const rows = await rest<Array<{ post_id: number; locale: string }>>(
        "guide_pdfs?select=post_id,locale&limit=2000",
      );
      for (const r of rows) map.set(r.post_id, [...(map.get(r.post_id) ?? []), r.locale]);
    } catch {
      // before 071
    }
    return map;
  });
}

export function guidesIndex(): Promise<GuideSummary[]> {
  return memo("guidesIndex", 5 * 60_000, async () => {
    try {
      const [rows, pdfs] = await Promise.all([
        rest<Row[]>(
          "blog_posts?select=id,sort_order,updated_at,published_at,cover_path,cover_url,blog_post_translations(locale,title,slug,excerpt)&kind=eq.guide&status=eq.published&order=sort_order.asc,id.asc&limit=500",
        ),
        pdfLocales(),
      ]);
      return rows
        .filter((r) => r.blog_post_translations?.length)
        .map((r) => ({ ...summary(r), pdf: pdfs.get(r.id) ?? [] }));
    } catch (err) {
      // Before db/pms/043 there is no "kind" column: no guides yet.
      if (!/kind/.test(String(err))) console.error("guidesIndex failed:", err);
      return [];
    }
  });
}

/** One guide by its slug in any language, with the text in the best language. */
export async function guideBySlug(slug: string, code: Locale): Promise<GuideDetail | null> {
  if (!/^[a-z0-9-]{1,200}$/.test(slug)) return null;
  try {
    const hit = await rest<Array<{ post_id: number }>>(
      `blog_post_translations?select=post_id&slug=eq.${slug}&limit=1`,
    );
    const id = hit[0]?.post_id;
    if (!id) return null;
    const rows = await rest<Row[]>(
      `blog_posts?select=id,sort_order,updated_at,published_at,cover_path,cover_url,blog_authors(slug,name),blog_post_translations(locale,title,slug,excerpt,html,faq,seo_title,seo_description)&id=eq.${id}&kind=eq.guide&status=eq.published&limit=1`,
    );
    const r = rows[0];
    if (!r) return null;
    const base = { ...summary(r), pdf: (await pdfLocales()).get(r.id) ?? [] };
    const lang = guideLocale(base.text, code);
    const t = r.blog_post_translations.find((x) => x.locale === lang);
    if (!lang || !t) return null;
    const faq = Array.isArray(t.faq)
      ? (t.faq as Array<Partial<GuideFaq>>)
          .filter((f) => f && typeof f.q === "string" && typeof f.a === "string" && f.q && f.a)
          .map((f) => ({ q: f.q!, a: f.a! }))
      : [];
    return {
      ...base,
      lang,
      html: t.html ?? "",
      faq,
      seoTitle: t.seo_title ?? null,
      seoDescription: t.seo_description ?? null,
      author: r.blog_authors?.slug ?? null,
    };
  } catch (err) {
    console.error("guideBySlug failed:", err);
    return null;
  }
}

/** Words of a slug; "dubaju" and "dubaj" (Polish cases) count as the same word. */
const STOP = /^(the|and|van|tot|des|von|bis|und|del|les)$/;
const words = (slug: string) => slug.split("-").filter((w) => w.length >= 3 && !STOP.test(w));
const sameWord = (a: string, b: string) =>
  a === b || (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a)));

/**
 * A guide whose address changed after Google found it ("…-denia-to-estepona-and-tenerife" →
 * "…-denia-estepona-tenerife"): the published guide whose slug in any language shares most
 * words with the old one, or null when none is clearly the same guide.
 */
export async function guideByOldSlug(slug: string): Promise<GuideSummary | null> {
  const old = words(slug);
  if (old.length < 2) return null;
  const scored = (await guidesIndex()).map((g) => {
    let best = 0;
    for (const t of Object.values(g.text)) {
      if (!t?.slug) continue;
      const now = words(t.slug);
      const shared = old.filter((w) => now.some((n) => sameWord(w, n))).length;
      // Share of the current address found in the old one (old ones were often longer).
      if (shared >= 3) best = Math.max(best, shared / now.length);
    }
    return { g, best };
  });
  scored.sort((a, b) => b.best - a.best);
  const [first, second] = scored;
  if (!first || first.best < 0.5) return null;
  if (second && second.best >= first.best - 0.15) return null;
  return first.g;
}
