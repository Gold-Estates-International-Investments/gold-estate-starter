/** Server functions for the guides pages (db/pms/043; helpers in ./guides.server.ts). */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { guideBySlug, guidesIndex } from "./guides.server";

const locale = z.enum(["nl", "nl-be", "en", "fr", "fr-be", "es", "pl", "de"]);

export const getGuides = createServerFn({ method: "GET" }).handler(() => guidesIndex());

export const getGuide = createServerFn({ method: "GET" })
  .validator((data: { slug: string; locale: string }) =>
    z.object({ slug: z.string().min(1).max(200), locale }).parse(data),
  )
  .handler(async ({ data }) => {
    const g = await guideBySlug(data.slug, data.locale);
    if (!g) return null;
    // A market report: the landing data on top of the guide (Dutch, for the campaigns).
    const { REPORT_SLUGS, reportLanding } = await import("./reports.server");
    const market = REPORT_SLUGS[g.text.nl?.slug ?? ""];
    const report = market && g.lang.startsWith("nl") ? await reportLanding(market) : null;
    // The other market, for "Ook interesse in …?" at the bottom of the landing.
    const other = report ? await reportLanding(market === "ae" ? "es" : "ae") : null;
    return { ...g, report: report ? { ...report, other } : null };
  });
