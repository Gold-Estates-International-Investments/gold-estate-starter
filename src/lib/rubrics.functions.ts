/** Server functions for the guide pages per town (src/lib/rubrics.server.ts). */
import { createServerFn } from "@tanstack/react-start";
import { setResponseHeaders } from "@tanstack/react-start/server";
import { z } from "zod";
import { RUBRICS, type Rubric } from "./rubrics";

const CACHE = "public, max-age=300, s-maxage=600, stale-while-revalidate=3600";
const slug = z.string().regex(/^[a-z0-9-]{2,60}$/);

export const getTownRubrics = createServerFn({ method: "GET" })
  .validator((d: { slug: string }) => z.object({ slug }).parse(d))
  .handler(async ({ data }) => {
    const { townRubrics } = await import("./rubrics.server");
    return townRubrics(data.slug);
  });

export const getRubricPage = createServerFn({ method: "GET" })
  .validator((d: { slug: string; rubric: Rubric }) =>
    z.object({ slug, rubric: z.enum(RUBRICS as [Rubric, ...Rubric[]]) }).parse(d),
  )
  .handler(async ({ data }) => {
    const { rubricPage } = await import("./rubrics.server");
    const out = await rubricPage(data.slug, data.rubric);
    if (out) setResponseHeaders(new Headers({ "cache-control": CACHE }));
    return out;
  });

export const getPlacePage = createServerFn({ method: "GET" })
  .validator((d: { slug: string; rubric: Rubric; place: string }) =>
    z.object({ slug, rubric: z.enum(RUBRICS as [Rubric, ...Rubric[]]), place: slug }).parse(d),
  )
  .handler(async ({ data }) => {
    const { placePage } = await import("./rubrics.server");
    const out = await placePage(data.slug, data.rubric, data.place);
    if (out) setResponseHeaders(new Headers({ "cache-control": CACHE }));
    return out;
  });
