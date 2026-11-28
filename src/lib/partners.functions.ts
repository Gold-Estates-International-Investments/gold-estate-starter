/** Server functions for the partner pages (db/pms/067; helpers in ./partners.server.ts). */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { partnerBySlug, partnersIndex } from "./partners.server";

export const getPartners = createServerFn({ method: "GET" }).handler(() => partnersIndex());

export const getPartner = createServerFn({ method: "GET" })
  .validator((data: { slug: string; token?: string | undefined }) =>
    z.object({ slug: z.string().min(1).max(80), token: z.string().max(40).optional() }).parse(data),
  )
  .handler(({ data }) => partnerBySlug(data.slug, data.token));
