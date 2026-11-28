/**
 * Server functions for the blog. Articles come from the database (PMS → Blog); the fixed
 * articles in src/data/blog.ts and src/content/blog are the fallback when it cannot be read.
 * The article HTML was cleaned on import (basic text tags, images and links only).
 */
import { createServerFn } from "@tanstack/react-start";
import { setResponseHeaders } from "@tanstack/react-start/server";
import { z } from "zod";
import { blogPosts, type BlogPost } from "@/data/blog";
import { blogArticleHtml, blogIndex } from "./blog-db.server";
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
    const html =
      (await blogArticleHtml(data.id, data.lang)) ?? (await articleHtml(data.id, data.lang));
    if (html) setResponseHeaders(new Headers({ "cache-control": CACHE }));
    return html;
  });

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
