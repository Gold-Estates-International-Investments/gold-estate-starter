/**
 * Server-only: the blog from the database (PMS → Blog, db/pms/017_blog.sql), in the shape the
 * site's blog components use (src/data/blog.ts → BlogPost). Read with the public key, so only
 * published articles whose date has passed are ever returned.
 *
 * Article numbers in URLs stay the same: imported articles keep their old number (legacy_id),
 * new ones use their own id (from 1000).
 */
import { blogPosts as fixedPosts, type BlogPost, type BlogTopic } from "@/data/blog";
import { PHOTO_WIDTHS, resized } from "./photo";
import { memo } from "./memo.server";
import type { Locale } from "@/i18n/locales";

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
  if (!res.ok) throw new Error(`blog ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as T;
}

/** The site groups articles in five topics; Dubai and news go with the closest one. */
const TOPIC: Record<string, BlogTopic> = {
  invest: "invest",
  buying: "buying",
  regions: "regions",
  living: "living",
  events: "events",
  dubai: "invest",
  news: "living",
};

interface Row {
  id: number;
  legacy_id: number | null;
  published_at: string | null;
  refreshed_at?: string | null;
  topic: string;
  cover_path: string | null;
  cover_url: string | null;
  blog_authors: { name: string } | null;
  featured: boolean;
  blog_post_translations: Array<{ locale: Locale; title: string; excerpt: string | null }>;
}

export type DbBlogPost = BlogPost & { featured?: boolean };

/** Every published article, newest first; null when the database cannot be read. */
/**
 * Articles without a photo of their own (the old site lost some): a photo of the same topic
 * from the designer's set, always the same one per article.
 */
function fallbackImage(topic: BlogPost["topic"], id: number) {
  const pool = fixedPosts.filter((p) => p.topic === topic && p.image);
  const from = pool.length ? pool : fixedPosts.filter((p) => p.image);
  return from.length ? from[id % from.length]!.image : "";
}

/** Every published article (memory cache: 5 minutes, refreshed in the background). */
export function blogIndex(): Promise<DbBlogPost[] | null> {
  return memo("blogIndex", 5 * 60_000, loadBlogIndex);
}

async function loadBlogIndex(): Promise<DbBlogPost[] | null> {
  try {
    const query =
      "blog_posts?select=id,legacy_id,published_at,refreshed_at,topic,cover_path,cover_url,featured,blog_authors(name),blog_post_translations(locale,title,excerpt)&status=eq.published&order=published_at.desc&limit=2000";
    // Guides (db/pms/043) have their own pages; before 043 the "kind" column does not exist.
    // Before db/pms/072 there is no refreshed_at; before 043 no kind.
    const rows = await rest<Row[]>(`${query}&kind=neq.guide`)
      .catch((err: unknown) => {
        if (/refreshed_at/.test(String(err)))
          return rest<Row[]>(`${query.replace("refreshed_at,", "")}&kind=neq.guide`);
        throw err;
      })
      .catch((err: unknown) => {
        if (/kind/.test(String(err))) return rest<Row[]>(query.replace("refreshed_at,", ""));
        throw err;
      });
    const base = dbConfig().url;
    return rows
      .filter((r) => r.blog_post_translations?.length)
      .map((r) => {
        const text: Record<string, { title: string; excerpt: string }> = {};
        for (const t of r.blog_post_translations)
          text[t.locale] = { title: t.title, excerpt: t.excerpt ?? "" };
        return {
          id: r.legacy_id ?? r.id,
          // Brought up to date (db/pms/072): that date is the article's date, marked "updated".
          date: (r.refreshed_at ?? r.published_at ?? "").slice(0, 10),
          ...(r.refreshed_at
            ? { updated: true, published: (r.published_at ?? "").slice(0, 10) }
            : {}),
          image: r.cover_path
            ? `${base}/storage/v1/object/public/blog-images/${r.cover_path}`
            : r.cover_url || fallbackImage(TOPIC[r.topic] ?? "living", r.id),
          topic: TOPIC[r.topic] ?? "living",
          text: text as BlogPost["text"],
          featured: r.featured,
          ...(r.blog_authors?.name ? { author: r.blog_authors.name } : {}),
        };
      })
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  } catch (err) {
    console.error("blogIndex failed:", err);
    return null;
  }
}

/** Article text in one language (best match chosen by the caller); null if not found. */
/**
 * Photos inside an article: resized WebP versions (src/lib/photo.ts) with the original as
 * fallback when the resize service cannot be reached.
 */
function withResizedPhotos(html: string) {
  // Leftovers of the old site: "back to search results" links without an address.
  html = html.replace(
    /<a(?:\s+(?:href="#?"|[a-z-]+="[^"]*"))*\s*>(?:(?!<\/a>)[\s\S]){0,200}<\/a>/gi,
    (tag) => (/href="[^"#][^"]*"/i.test(tag) ? tag : ""),
  );
  return html.replace(
    /<img\b([^>]*?)\ssrc="(https?:\/\/[^"]+)"([^>]*)>/gi,
    (tag, before, src, after) => {
      if (/srcset=|\.svg(\?|")/i.test(tag)) return tag;
      const set = [PHOTO_WIDTHS.sm, PHOTO_WIDTHS.md, PHOTO_WIDTHS.lg]
        .map((w) => `${resized(src, w)} ${w}w`)
        .join(", ");
      const safe = src.replace(/'/g, "%27");
      return `<img${before} src="${resized(src, PHOTO_WIDTHS.md)}" srcset="${set}" sizes="(max-width: 800px) 100vw, 760px" onerror="this.onerror=null;this.removeAttribute('srcset');this.src='${safe}'"${after}>`;
    },
  );
}

/**
 * Links in old articles to old-site addresses (/nieuws/263/…, /woningen/?coast[]=17 …) point
 * straight to the current page, in the reader's language: no detour through a 301 (Google
 * counts every internal link that redirects). Homes, old-site and this site's own older
 * addresses alike, go to their fixed address (db/pms/089).
 */
export async function withCurrentLinks(html: string, lang: Locale): Promise<string> {
  // A link written without https:// ("www.gold-estates.be/corona-deal") opens as a path under
  // the article itself, always a 404: keep its text, drop the link.
  html = html.replace(/<a\b[^>]*\bhref="www\.gold-?estates\.[^"]*"[^>]*>([\s\S]*?)<\/a>/gi, "$1");
  // Photo galleries of the old Mediaelx site link each photo to its large version on
  // /media/images/… (often written as "//media/…"). Those files are gone (410); the photo itself
  // was moved to our storage. Keep the photo, drop the link.
  html = html.replace(
    /<a\b[^>]*\bhref="(?:https?:)?(?:\/\/(?:www\.)?gold-?estates\.(?:com|be))?\/+media\/images\/[^"]*"[^>]*>([\s\S]*?)<\/a>/gi,
    "$1",
  );
  if (!/href="(?:https?:\/\/(?:www\.)?gold-?estates\.(?:com|be))?\/[a-z]/i.test(html)) return html;
  const [
    { isOldHomeWord, isOldNewsWord, isOldListingsWord, legacyTarget },
    { postPath },
    { blogPath, listingsPath, propertyPath, referenceFromSlug },
    { locales },
    { legacyHome, propertyWords },
  ] = await Promise.all([
    import("./legacy-redirects"),
    import("@/data/blog"),
    import("@/i18n"),
    import("@/i18n/locales"),
    import("./property-urls.server"),
  ]);
  const posts = (await blogIndex()) ?? [];
  const byId = new Map(posts.map((p) => [p.id, p]));
  const found = new Map<string, string>();
  const blogCode = (clean: string) =>
    locales.find((l) => clean.startsWith(`${blogPath(l.code)}/`))?.code;
  const re = /href="(?:https?:\/\/(?:www\.)?gold-?estates\.(?:com|be))?(\/[^"#]*)"/gi;
  for (const m of html.matchAll(re)) {
    const path = m[1]!;
    if (found.has(path)) continue;
    const parts = path.split("?")[0]!.split("/").filter(Boolean);
    const first = /^[a-z]{2}$/.test(parts[0] ?? "") ? parts[1] : parts[0];
    const num = /^[a-z]{2}$/.test(parts[0] ?? "") ? parts[2] : parts[1];
    // A home of this site at an older address (title words, reference alone): its fixed
    // address (db/pms/089), so the article never links to a 301.
    const [clean, query] = path.split("?") as [string, string | undefined];
    const code = locales.find((l) => clean.startsWith(`${listingsPath(l.code)}/`))?.code;
    const rest = code ? clean.slice(listingsPath(code).length + 1).split("/") : [];
    const reference = code && rest.length <= 2 ? referenceFromSlug(rest[0] ?? "") : undefined;
    if (code && reference) {
      const words = await propertyWords(code, reference).catch(() => null);
      const to = words ? propertyPath(code, reference, words) : null;
      if (to && to !== clean) found.set(path, query ? `${to}?${query}` : to);
    } else if (blogCode(clean)) {
      // An article of this site with other address words (e.g. a translated text that kept
      // the words of the language it came from): its own address in that language.
      const code = blogCode(clean)!;
      const n = Number(clean.slice(blogPath(code).length + 1).match(/^(\d{1,6})(?:-|$)/)?.[1]);
      const post = n ? byId.get(n) : undefined;
      const to = post ? postPath(code, post) : null;
      if (to && to !== clean) found.set(path, query ? `${to}?${query}` : to);
    } else if (
      /^[a-z]{2}-[a-z]{2}$/.test(parts[0] ?? "") &&
      parts[1] === "blog" &&
      !locales.some((l) => l.code === parts[0])
    ) {
      // A language code the site does not have (e.g. "de-be" made up in a translation).
      const n = Number(parts[2]?.match(/^(\d{1,6})(?:-|$)/)?.[1]);
      const post = n ? byId.get(n) : undefined;
      found.set(path, post ? postPath(lang, post) : blogPath(lang));
    } else if (first && isOldNewsWord(first)) {
      const post = num && /^\d{1,6}$/.test(num) ? byId.get(Number(num)) : undefined;
      found.set(path, post ? postPath(lang, post) : blogPath(lang));
    } else if (first && (isOldListingsWord(first) || isOldHomeWord(first))) {
      // Old-site overviews, and old-site homes straight to their fixed address.
      const to = await legacyTarget(clean, legacyHome).catch(() => null);
      if (to) found.set(path, to);
    }
  }
  if (!found.size) return html;
  return html.replace(re, (tag, path: string) =>
    found.has(path) ? `href="${found.get(path)}"` : tag,
  );
}

export async function blogArticleHtml(id: number, lang: Locale): Promise<string | null> {
  try {
    const column = id >= 1000 ? "id" : "legacy_id";
    const rows = await rest<
      Array<{ blog_post_translations: Array<{ locale: string; html: string }> }>
    >(
      `blog_posts?select=blog_post_translations(locale,html)&${column}=eq.${id}&status=eq.published&limit=1`,
    );
    const texts = rows[0]?.blog_post_translations ?? [];
    const html = texts.find((t) => t.locale === lang)?.html;
    return html ? withResizedPhotos(await withCurrentLinks(html, lang)) : null;
  } catch (err) {
    console.error("blogArticleHtml failed:", err);
    return null;
  }
}

/** The questions and answers of an article in one language (db/pms/072: refreshed articles). */
export async function blogArticleFaq(
  id: number,
  lang: Locale,
): Promise<Array<{ q: string; a: string }>> {
  try {
    const column = id >= 1000 ? "id" : "legacy_id";
    const rows = await rest<
      Array<{ blog_post_translations: Array<{ locale: string; faq: unknown }> }>
    >(
      `blog_posts?select=blog_post_translations(locale,faq)&${column}=eq.${id}&status=eq.published&limit=1`,
    );
    const faq = rows[0]?.blog_post_translations.find((t) => t.locale === lang)?.faq;
    return Array.isArray(faq)
      ? (faq as Array<{ q?: unknown; a?: unknown }>)
          .filter((f) => typeof f.q === "string" && typeof f.a === "string" && f.q && f.a)
          .map((f) => ({ q: f.q as string, a: f.a as string }))
          .slice(0, 8)
      : [];
  } catch {
    return [];
  }
}
