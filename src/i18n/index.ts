import { useRouterState } from "@tanstack/react-router";
import { de } from "./de";
import { en, type Dict } from "./en";
import { es } from "./es";
import { fr } from "./fr";
import {
  contentLocale,
  getLocale,
  localeFromPathname,
  localeFromSegment,
  localePrefix,
  type Locale,
  type LocaleInfo,
} from "./locales";
import { nl } from "./nl";
import { nlBe } from "./nl-be";
import { pl } from "./pl";

export * from "./locales";
export type { Dict };

export const dictionaries: Record<Locale, Dict> = {
  nl,
  "nl-be": nlBe,
  en,
  fr,
  // Belgian French: the French texts (only the flag and the address differ).
  "fr-be": fr,
  es,
  pl,
  de,
};

/** Current language, read from the URL (works in the header and footer too). */
export function useLocale(): LocaleInfo {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return getLocale(localeFromPathname(pathname));
}

/** Texts and helpers for the current language. */
export function useI18n() {
  const locale = useLocale();
  const t = dictionaries[locale.code];
  const formatPrice = (n: number) =>
    new Intl.NumberFormat(locale.intl, {
      style: "currency",
      currency: "EUR",
      maximumFractionDigits: 0,
    }).format(n);
  return { t, locale, prefix: localePrefix(locale.code), formatPrice };
}

/** URL of the listings page in a language: "/properties", "/nl/aanbod", "/fr/biens", … */
export const listingsPath = (code: Locale) =>
  `${localePrefix(code)}/${dictionaries[code].listings.slug}`;

/** URL of the projects overview: "/projects", "/nl-be/projecten", "/fr-be/projets", … */
export const projectsPath = (code: Locale) =>
  `${localePrefix(code)}/${dictionaries[code].projects.slug}`;

/** Language whose projects word matches, for a URL like /nl-be/projecten. */
export const localeForProjects = (lang: string | undefined, slug: string): Locale | undefined => {
  const code = localeFromSegment(lang);
  return code && dictionaries[code].projects.slug === slug ? code : undefined;
};

/**
 * A slug that can go into an address: never empty, "null" or "undefined" (a missing value
 * turned into text would send visitors to /…/null, a 404). Without one, links go to the
 * overview instead.
 */
export const usableSlug = (slug: unknown): slug is string | number =>
  (typeof slug === "string" || typeof slug === "number") &&
  String(slug).trim() !== "" &&
  !/^(null|undefined|nan)$/i.test(String(slug).trim());

/** Project page: /nl-be/projecten/pure-sea-… (the project's own slug in that language). */
export const projectPath = (code: Locale, slug: string | null | undefined) =>
  usableSlug(slug) ? `${projectsPath(code)}/${slug}` : projectsPath(code);

/** Legal information: "/legal-information", "/nl/wettelijke-informatie", … */
export const legalPath = (code: Locale) => `${localePrefix(code)}/${dictionaries[code].legal.slug}`;

/** Language whose legal-information word matches. */
export const localeForLegal = (lang: string | undefined, slug: string): Locale | undefined => {
  const code = localeFromSegment(lang);
  return code && dictionaries[code].legal.slug === slug ? code : undefined;
};

/** Privacy and cookie policy: "/privacy", "/nl/privacy", "/fr/confidentialite", … (src/content/legal/privacy.ts). */
const PRIVACY_SLUG: Record<string, string> = {
  nl: "privacy",
  en: "privacy",
  fr: "confidentialite",
  es: "privacidad",
  de: "datenschutz",
  pl: "prywatnosc",
};
const privacyKey = (code: Locale) => (code === "nl-be" ? "nl" : code === "fr-be" ? "fr" : code);
export const privacyPath = (code: Locale) =>
  `${localePrefix(code)}/${PRIVACY_SLUG[privacyKey(code)]}`;
export const localeForPrivacy = (lang: string | undefined, slug: string): Locale | undefined => {
  const code = localeFromSegment(lang);
  return code && PRIVACY_SLUG[privacyKey(code)] === slug ? code : undefined;
};

/** The team page: "/team", "/nl-be/team", "/fr/equipe", … */
export const teamPath = (code: Locale) => `${localePrefix(code)}/${dictionaries[code].team.slug}`;
export const localeForTeam = (lang: string | undefined, slug: string): Locale | undefined => {
  const code = localeFromSegment(lang);
  return code && dictionaries[code].team.slug === slug ? code : undefined;
};

/** URL of the guides overview: "/guides", "/nl/gidsen", "/es/guias", "/de/ratgeber", … */
export const guidesPath = (code: Locale) =>
  `${localePrefix(code)}/${dictionaries[code].guides.slug}`;

/** Language whose guides word matches, for a URL like /nl/gidsen. */
export const localeForGuides = (lang: string | undefined, slug: string): Locale | undefined => {
  const code = localeFromSegment(lang);
  return code && dictionaries[code].guides.slug === slug ? code : undefined;
};

/** A guide: /nl/gidsen/een-woning-kopen-in-spanje (the guide's own slug in that language). */
export const guidePath = (code: Locale, slug: string | null | undefined) =>
  usableSlug(slug) ? `${guidesPath(code)}/${slug}` : guidesPath(code);

/** URL of the blog overview: "/blog", "/nl/blog", … */
export const blogPath = (code: Locale) => `${localePrefix(code)}/blog`;

/** Language whose listings slug matches, for a URL like /nl/aanbod. */
export const localeForListings = (lang: string | undefined, slug: string): Locale | undefined => {
  const code = localeFromSegment(lang);
  return code && dictionaries[code].listings.slug === slug ? code : undefined;
};

/** "Zonnig appartement in Altea" → "zonnig-appartement-in-altea". */
export const slugify = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70)
    .replace(/-+[^-]*$/, (m) => (m.length < 4 ? "" : m));

/**
 * Keywords of a page per language, stored once in the database (db/pms/088_fixed_urls.sql):
 * { nl: "nieuwbouw-appartement-estepona", en: "new-build-apartment-estepona", … }.
 */
export type UrlSlugs = Partial<Record<string, string | null | undefined>>;

/** Only stored keywords go into an address (lowercase words and dashes), never a title. */
export const cleanUrlWords = (words: unknown): string =>
  typeof words === "string" && words.length <= 80 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(words)
    ? words
    : "";

/** Keywords for one language: the language's own, else those of its text language (fr-be → fr). */
export const urlWordsFor = (code: Locale, words: string | UrlSlugs | null | undefined): string =>
  words && typeof words === "object"
    ? cleanUrlWords(words[code]) || cleanUrlWords(words[contentLocale(code)])
    : cleanUrlWords(words);

/** "GE_APP_MALAG_I7683" → "ge-app-malag-i7683": the fixed key of a home's address. */
export const propertyKey = (reference: string | number) =>
  String(reference).toLowerCase().replace(/_/g, "-");

/**
 * Detail page URL: /nl/aanbod/ge-app-malag-i7683/nieuwbouw-appartement-estepona — the full
 * reference, then the home's fixed keywords in that language (one string, or all languages).
 * A title never goes into the address: it changes when a text is rewritten.
 */
export const propertyPath = (
  code: Locale,
  reference: string | null | undefined,
  words?: string | UrlSlugs | null,
) => {
  if (!usableSlug(reference)) return listingsPath(code);
  const w = urlWordsFor(code, words);
  return `${listingsPath(code)}/${propertyKey(reference)}${w ? `/${w}` : ""}`;
};

/** Reference from a detail URL slug ("ge-app-alica-i13755-…" → "GE_APP_ALICA_I13755"). */
export const referenceFromSlug = (slug: string) => {
  const m = slug.toLowerCase().match(/^([a-z0-9]+-[a-z0-9]+-[a-z0-9]+-i\d+)(?:-|$)/);
  return m ? m[1]!.toUpperCase().replace(/-/g, "_") : undefined;
};
