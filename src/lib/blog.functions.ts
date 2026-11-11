/**
 * Server function for blog articles. The article HTML was cleaned when it was imported
 * (only basic text tags, images and links), so the page can render it as is.
 */
import { createServerFn } from "@tanstack/react-start";
import { setResponseHeaders } from "@tanstack/react-start/server";
import { z } from "zod";
import { articleHtml } from "./blog.server";

const CACHE = "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400";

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
    const html = await articleHtml(data.id, data.lang);
    if (html) setResponseHeaders(new Headers({ "cache-control": CACHE }));
    return html;
  });
