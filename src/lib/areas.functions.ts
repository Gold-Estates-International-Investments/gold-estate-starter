/** Server functions for the region and town pages (src/lib/areas.server.ts). */
import { createServerFn } from "@tanstack/react-start";
import { setResponseHeaders } from "@tanstack/react-start/server";
import { z } from "zod";
import { locales, type Locale } from "@/i18n/locales";
import { REGIONS } from "./areas";

const CACHE = "public, max-age=300, s-maxage=600, stale-while-revalidate=3600";
const code = z.enum(locales.map((l) => l.code) as [Locale, ...Locale[]]);

export const getAreasOverview = createServerFn({ method: "GET" })
  .validator((d: { code: Locale }) => z.object({ code }).parse(d))
  .handler(async ({ data }) => {
    const { areasOverview } = await import("./areas.server");
    const out = await areasOverview(data.code);
    setResponseHeaders(new Headers({ "cache-control": CACHE }));
    return out;
  });

export const getRegionPage = createServerFn({ method: "GET" })
  .validator((d: { code: Locale; key: string }) =>
    z.object({ code, key: z.enum(REGIONS.map((r) => r.key) as [string, ...string[]]) }).parse(d),
  )
  .handler(async ({ data }) => {
    const { regionPage } = await import("./areas.server");
    const r = REGIONS.find((x) => x.key === data.key)!;
    const out = await regionPage(data.code, r);
    setResponseHeaders(new Headers({ "cache-control": CACHE }));
    return out;
  });

export const getTownPage = createServerFn({ method: "GET" })
  .validator((d: { code: Locale; key: string; slug: string }) =>
    z
      .object({
        code,
        key: z.enum(REGIONS.map((r) => r.key) as [string, ...string[]]),
        slug: z.string().regex(/^[a-z0-9-]{2,60}$/),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { townPage } = await import("./areas.server");
    const r = REGIONS.find((x) => x.key === data.key)!;
    const page = await townPage(data.code, r, data.slug);
    if (!page) return page;
    setResponseHeaders(new Headers({ "cache-control": CACHE }));
    // The introduction names nearby towns: a few links to them (src/lib/autolinks.ts).
    if (!page.text?.intro) return page;
    const { withLinks, regionPillarLine } = await import("./autolinks.server");
    const { townPath } = await import("./areas");
    const linked = await withLinks(page.text.intro, data.code, {
      self: townPath(data.code, r, page.name),
      max: 3,
    });
    // Plus a link to the region's pillar guide (Dutch pages), unless the text already has it.
    const line = await regionPillarLine(data.code, r.key);
    const href = /href="([^"]+)"/.exec(line)?.[1];
    const intro = line && href && !linked.includes(href) ? `${linked}${line}` : linked;
    return { ...page, text: { ...page.text, intro } };
  });

export const getTownTypePage = createServerFn({ method: "GET" })
  .validator((d: { code: Locale; key: string; slug: string; type: string }) =>
    z
      .object({
        code,
        key: z.enum(REGIONS.map((r) => r.key) as [string, ...string[]]),
        slug: z.string().regex(/^[a-z0-9-]{2,60}$/),
        type: z.enum(["villa", "apartment", "penthouse"]),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { townTypePage } = await import("./areas.server");
    const r = REGIONS.find((x) => x.key === data.key)!;
    const out = await townTypePage(data.code, r, data.slug, data.type);
    if (out) setResponseHeaders(new Headers({ "cache-control": CACHE }));
    return out;
  });

/**
 * A town address without a page: the slug of the same town's page under its other spelling,
 * or null (then the caller sends the visitor to the region page). Both with a 301.
 */
export const getTownRedirect = createServerFn({ method: "GET" })
  .validator((d: { key: string; slug: string }) =>
    z
      .object({
        key: z.enum(REGIONS.map((r) => r.key) as [string, ...string[]]),
        slug: z.string().max(120),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { townRedirect } = await import("./areas.server");
    const r = REGIONS.find((x) => x.key === data.key)!;
    return townRedirect(r, data.slug);
  });
