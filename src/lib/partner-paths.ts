/** Addresses of the partner pages (db/pms/067): /partners, /nl/partners/<slug>, … */
import { localeFromSegment, localePrefix, usableSlug, type Locale } from "@/i18n";

export const PARTNERS_WORD = "partners";
export const partnersPath = (code: Locale) => `${localePrefix(code)}/${PARTNERS_WORD}`;
export const partnerPath = (code: Locale, slug: string | null | undefined) =>
  usableSlug(slug) ? `${partnersPath(code)}/${slug}` : partnersPath(code);
export const localeForPartners = (lang: string | undefined, word: string) =>
  word === PARTNERS_WORD ? localeFromSegment(lang) : undefined;

/** The site language of a partner page ("nl", "fr", "en", … as stored in the PMS). */
export function partnerLocale(p: { locale: string }): Locale {
  return localeFromSegment(p.locale === "en" ? undefined : p.locale) ?? "nl";
}
