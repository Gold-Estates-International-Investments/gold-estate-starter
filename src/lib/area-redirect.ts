/**
 * Town and type addresses without a page (src/routes/…$town.tsx): one permanent redirect (301)
 * to the same town under its other spelling, else to the region page above it, in the same
 * language. Google found such addresses through old "nearby" links; they used to give a 404.
 */
import { redirect } from "@tanstack/react-router";
import type { Locale } from "@/i18n/locales";
import { regionPath, townPath, type Region } from "./areas";
import { getTownRedirect } from "./areas.functions";

export async function missingTown(code: Locale, r: Region, slug: string): Promise<never> {
  const to = /^[A-Za-z0-9-]{2,120}$/.test(slug)
    ? await getTownRedirect({ data: { key: r.key, slug } }).catch(() => null)
    : null;
  throw redirect({ href: to ? townPath(code, r, to) : regionPath(code, r), statusCode: 301 });
}

/** A type page that does not exist (unknown word or too few homes): the town page. */
export function missingType(code: Locale, r: Region, town: string): never {
  throw redirect({ href: townPath(code, r, town), statusCode: 301 });
}
