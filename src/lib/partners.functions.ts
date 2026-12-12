/** Server functions for the partner pages (db/pms/067; helpers in ./partners.server.ts). */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { REGIONS, townSlug } from "./areas";
import { partnerLocale } from "./partner-paths";
import { partnerBySlug, partnersIndex, type PartnerPage } from "./partners.server";

export const getPartners = createServerFn({ method: "GET" }).handler(() => partnersIndex());

export const getPartner = createServerFn({ method: "GET" })
  .validator((data: { slug: string; token?: string | undefined; locale?: string | undefined }) =>
    z
      .object({
        slug: z.string().min(1).max(80),
        token: z.string().max(40).optional(),
        locale: z.string().max(8).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const p = await partnerBySlug(data.slug, data.token);
    return p ? withHomes(inLocale(p, data.locale)) : p;
  });

/**
 * The page in the asked language: its own text, or a translation from the PMS (db/pms/094,
 * page_translations { "en": { title, intro, body }, … }). Without one the page keeps its own
 * language, and the route sends the visitor there.
 */
function inLocale(p: PartnerPage, want: string | undefined): PartnerPage {
  if (!want || want === partnerLocale(p)) return p;
  const tr = p.translations?.[want];
  if (!tr || !tr.title || !tr.body) return p;
  return {
    ...p,
    locale: want,
    title: tr.title,
    intro: tr.intro ?? p.intro,
    body: tr.body,
    photos: tr.photos ?? p.photos ?? null,
  };
}

/**
 * A place with a region and town also gets our homes for sale in that town (the same cards as
 * the town page) and their number, so the page shows what a guest can come and see nearby.
 */
async function withHomes(p: PartnerPage): Promise<PartnerPage> {
  const r = REGIONS.find((x) => x.key === p.region);
  if (!r || !p.town) return p;
  try {
    const { townPage } = await import("./areas.server");
    const t = await townPage(partnerLocale(p), r, townSlug(p.town));
    return t ? { ...p, homes: t.homes.slice(0, 6), homesTotal: t.figures.homes } : p;
  } catch {
    return p;
  }
}
