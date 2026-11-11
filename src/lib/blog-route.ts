/**
 * Shared loader for the article routes (/blog/$slug and /$lang/blog/$slug): finds the article,
 * sends old or mistyped slugs to the right URL and loads the text in the best language.
 */
import { notFound, redirect } from "@tanstack/react-router";
import type { ArticleData } from "@/components/blog/article-page";
import { findPost, postIdFromSlug, postLocale, postPath } from "@/data/blog";
import type { Locale } from "@/i18n";
import { getArticle } from "./blog.functions";

export async function loadArticle(locale: Locale, slug: string): Promise<ArticleData> {
  const id = postIdFromSlug(slug);
  const post = id === undefined ? undefined : findPost(id);
  if (!post) throw notFound();
  const canonical = postPath(locale, post);
  if (canonical.split("/").pop() !== slug) throw redirect({ href: canonical, statusCode: 301 });
  const lang = postLocale(post, locale);
  const html = await getArticle({ data: { id: post.id, lang } });
  if (!html) throw notFound();
  return { id: post.id, lang, html };
}
