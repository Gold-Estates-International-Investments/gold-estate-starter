/**
 * Server functions for the blog. Articles come from the database (PMS → Blog); the fixed
 * articles in src/data/blog.ts and src/content/blog are the fallback when it cannot be read.
 * The article HTML was cleaned on import (basic text tags, images and links only).
 */
import { createServerFn } from "@tanstack/react-start";
import { setResponseHeaders } from "@tanstack/react-start/server";
import { z } from "zod";
import { blogPosts, postsForLocale, type BlogPost } from "@/data/blog";
import { blogArticleFaq, blogArticleHtml, blogIndex } from "./blog-db.server";
import { articleHtml } from "./blog.server";

const CACHE = "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400";

/** Every published article, newest first (with a "featured" flag from the PMS). */
export const getBlogIndex = createServerFn({ method: "GET" }).handler(
  async (): Promise<Array<BlogPost & { featured?: boolean }>> => {
    const fromDb = await blogIndex();
    if (fromDb && fromDb.length) {
      setResponseHeaders(new Headers({ "cache-control": CACHE }));
      return fromDb;
    }
    return blogPosts;
  },
);

/**
 * The three articles of the homepage in one language: those marked "featured" in the PMS first,
 * then the newest. Chosen on the server, so a visit to the homepage never downloads the whole
 * blog index (all articles in all languages).
 */
export const getHomeJournal = createServerFn({ method: "GET" })
  .validator((data: { lang: string }) =>
    z.object({ lang: z.enum(["nl", "nl-be", "en", "fr", "fr-be", "es", "pl", "de"]) }).parse(data),
  )
  .handler(async ({ data }): Promise<Array<BlogPost & { featured?: boolean }>> => {
    const fromDb = await blogIndex();
    const all: Array<BlogPost & { featured?: boolean }> = fromDb?.length ? fromDb : blogPosts;
    if (fromDb?.length) setResponseHeaders(new Headers({ "cache-control": CACHE }));
    const mine = postsForLocale(all, data.lang as Parameters<typeof postsForLocale>[1]);
    const featured = mine.filter((p) => p.featured);
    return [...new Map([...featured, ...mine].map((p) => [p.id, p])).values()].slice(0, 3);
  });

export const getArticle = createServerFn({ method: "GET" })
  .validator((data: { id: number; lang: string }) =>
    z
      .object({
        id: z.number().int().min(1).max(999999),
        lang: z.enum(["nl", "nl-be", "en", "fr", "es", "pl", "de"]),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const raw =
      (await blogArticleHtml(data.id, data.lang)) ?? (await articleHtml(data.id, data.lang));
    // A few links to the town and region pages it names (src/lib/autolinks.ts).
    const { withLinks } = await import("./autolinks.server");
    const html = raw ? await withLinks(raw, data.lang, { max: 4 }) : raw;
    if (html) setResponseHeaders(new Headers({ "cache-control": CACHE }));
    return html;
  });

/** The questions and answers of an article (FAQ block and FAQPage data). */
export const getArticleFaq = createServerFn({ method: "GET" })
  .validator((data: { id: number; lang: string }) =>
    z
      .object({
        id: z.number().int().min(1).max(999999),
        lang: z.enum(["nl", "nl-be", "en", "fr", "es", "pl", "de"]),
      })
      .parse(data),
  )
  .handler(({ data }) => blogArticleFaq(data.id, data.lang));

/** The article's question for the adviser, and three matching homes (db/pms/070). */
export const getArticleCta = createServerFn({ method: "GET" })
  .validator((data: { id: number; lang: string; title: string }) =>
    z
      .object({
        id: z.number().int().min(1).max(999999),
        lang: z.enum(["nl", "nl-be", "en", "fr", "fr-be", "es", "pl", "de"]),
        title: z.string().max(400),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { articleCta } = await import("./blog-cta.server");
    return articleCta(data.id, data.lang, data.title);
  });

/** A few random articles in a language, as title + link (the site footer changes on every visit). */
export const getRandomArticles = createServerFn({ method: "GET" })
  .validator((data: { lang: string; count?: number }) =>
    z
      .object({ lang: z.string().max(8), count: z.number().int().min(1).max(8).optional() })
      .parse(data),
  )
  .handler(async ({ data }): Promise<Array<{ title: string; href: string }>> => {
    const { locales, contentLocale } = await import("@/i18n/locales");
    const { postPath, postText } = await import("@/data/blog");
    const code = locales.find((l) => l.code === data.lang)?.code;
    if (!code) return [];
    const lang = contentLocale(code);
    const all = ((await blogIndex()) ?? blogPosts).filter((p) => p.text[lang]?.title);
    const out: Array<{ title: string; href: string }> = [];
    const pool = all.slice();
    while (pool.length && out.length < (data.count ?? 4)) {
      const p = pool.splice(Math.floor(Math.random() * pool.length), 1)[0]!;
      out.push({ title: postText(p, code).title, href: postPath(code, p) });
    }
    return out;
  });
