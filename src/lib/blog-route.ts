/**
 * Shared loader for the article routes (/blog/$slug and /$lang/blog/$slug): finds the article,
 * sends old or mistyped slugs to the right URL and loads the text in the best language.
 */
import { notFound, redirect } from "@tanstack/react-router";
import type { ArticleData } from "@/components/blog/article-page";
import {
  postIdFromSlug,
  postLocale,
  postPath,
  postsForLocale,
  postText,
  twinsFor,
  type BlogPost,
} from "@/data/blog";
import { blogPath, type Locale } from "@/i18n";
import { getArticle, getArticleCta, getArticleFaq, getBlogIndex } from "./blog.functions";

/**
 * Up to three other articles: in the reader's language before fallbacks, same topic before
 * other topics, newest first within each group.
 */
function related(all: BlogPost[], post: BlogPost, code: Locale) {
  const score = (p: BlogPost) =>
    (postLocale(p, code) !== code ? 2 : 0) + (p.topic === post.topic ? 0 : 1);
  return postsForLocale(all, code)
    .filter((p) => p.id !== post.id)
    .map((p, i) => ({ p, s: score(p) * 10000 + i }))
    .sort((a, b) => a.s - b.s)
    .slice(0, 3)
    .map(({ p }) => p);
}

export async function loadArticle(locale: Locale, slug: string): Promise<ArticleData> {
  const id = postIdFromSlug(slug);
  const all = await getBlogIndex();
  const post = id === undefined ? undefined : all.find((p) => p.id === id);
  // An old article that no longer exists: the blog overview instead of an error page.
  if (!post) {
    if (id !== undefined) throw redirect({ href: blogPath(locale), statusCode: 301 });
    throw notFound();
  }
  // The same article under another number (old site, one copy per language): the original.
  const twin = twinsFor(all, locale).get(post.id);
  if (twin) throw redirect({ href: postPath(locale, twin), statusCode: 301 });
  const canonical = postPath(locale, post);
  if (canonical.split("/").pop() !== slug) throw redirect({ href: canonical, statusCode: 301 });
  const lang = postLocale(post, locale);
  const [html, cta, faq] = await Promise.all([
    getArticle({ data: { id: post.id, lang } }),
    getArticleCta({
      data: { id: post.id, lang: locale, title: postText(post, locale).title },
    }).catch(() => null),
    getArticleFaq({ data: { id: post.id, lang } }).catch(() => []),
  ]);
  if (!html) throw notFound();
  return { id: post.id, lang, html, post, related: related(all, post, locale), cta, faq };
}
