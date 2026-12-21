/** Server functions for the guides pages (db/pms/043; helpers in ./guides.server.ts). */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { guideByOldSlug, guideBySlug, guidesIndex } from "./guides.server";

const locale = z.enum(["nl", "nl-be", "en", "fr", "fr-be", "es", "pl", "de"]);

export const getGuides = createServerFn({ method: "GET" }).handler(() => guidesIndex());

export const getGuide = createServerFn({ method: "GET" })
  .validator((data: { slug: string; locale: string }) =>
    z.object({ slug: z.string().min(1).max(200), locale }).parse(data),
  )
  .handler(async ({ data }) => {
    const found = await guideBySlug(data.slug, data.locale);
    if (!found) return null;
    // A few links to the town and region pages it names (src/lib/autolinks.ts).
    const { withLinks } = await import("./autolinks.server");
    const { guidePath } = await import("@/i18n");
    const own = found.text[found.lang]?.slug;
    const g = {
      ...found,
      html: await withLinks(found.html, data.locale, {
        max: 4,
        self: own ? guidePath(data.locale, own) : null,
      }),
    };
    // A market report: the landing data on top of the guide (Dutch, for the campaigns).
    const { REPORT_SLUGS, reportLanding } = await import("./reports.server");
    const market = REPORT_SLUGS[g.text.nl?.slug ?? ""];
    const full = market && g.lang.startsWith("nl") ? await reportLanding(market) : null;
    // The other market, for "Ook interesse in …?" at the bottom of the landing.
    const otherFull = full ? await reportLanding(market === "ae" ? "es" : "ae") : null;
    // The page needs no magazine text (that is for the PDF).
    const lean = (r: NonNullable<typeof full>) => {
      const { mag: _mag, other: _other, ...rest } = r;
      return rest;
    };
    const report = full ? { ...lean(full), other: otherFull ? lean(otherFull) : null } : null;
    return { ...g, report };
  });

/** The guide behind an old guide address (slug changed after publication), or null. */
export const getGuideByOldSlug = createServerFn({ method: "GET" })
  .validator((data: { slug: string }) => z.object({ slug: z.string().min(1).max(200) }).parse(data))
  .handler(({ data }) => guideByOldSlug(data.slug));
