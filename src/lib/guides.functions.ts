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
  .handler(({ data }) => guideBySlug(data.slug, data.locale));
