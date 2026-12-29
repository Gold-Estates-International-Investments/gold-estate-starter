/**
 * Region and town pages ("Nieuwbouw in Jávea"): the regions, their names and addresses per
 * language. /nl-be/regios → /nl-be/regios/costa-blanca-noord → /nl-be/regios/costa-blanca-noord/javea
 * (English: /regions/costa-blanca-north/javea). The towns come from the homes in the database
 * (src/lib/places.ts); a town gets its own page from MIN_HOMES homes for sale.
 */
import type { Locale } from "@/i18n/locales";

// 2 since 29 Dec 2026 (was 3): more towns where we have homes get a text and, once the text is
// approved, a page of their own (areas.server.ts: no page without an approved text).
export const MIN_HOMES = 2;

/** The word for "regions" in the address, per language. */
export const AREAS_WORD: Record<Locale, string> = {
  nl: "regios",
  "nl-be": "regios",
  en: "regions",
  fr: "regions",
  "fr-be": "regions",
  es: "regiones",
  pl: "regiony",
  de: "regionen",
};

export interface Region {
  key: string;
  /** properties.region in the database. */
  db: string;
  country: "es" | "ae";
  slug: Record<Locale, string>;
  name: Record<Locale, string>;
  /** A city whose places are communities (Dubai): "in Dubai", "Wijken", not "aan de Costa". */
  city?: boolean;
}

const same = (s: string): Record<Locale, string> => ({
  nl: s,
  "nl-be": s,
  en: s,
  fr: s,
  "fr-be": s,
  es: s,
  pl: s,
  de: s,
});

export const REGIONS: Region[] = [
  {
    key: "costa-blanca-north",
    db: "Costa Blanca North",
    country: "es",
    slug: {
      nl: "costa-blanca-noord",
      "nl-be": "costa-blanca-noord",
      en: "costa-blanca-north",
      fr: "costa-blanca-nord",
      "fr-be": "costa-blanca-nord",
      es: "costa-blanca-norte",
      pl: "costa-blanca-polnoc",
      de: "costa-blanca-nord",
    },
    name: {
      nl: "Costa Blanca Noord",
      "nl-be": "Costa Blanca Noord",
      en: "Costa Blanca North",
      fr: "Costa Blanca Nord",
      "fr-be": "Costa Blanca Nord",
      es: "Costa Blanca Norte",
      pl: "Costa Blanca Północ",
      de: "Costa Blanca Nord",
    },
  },
  {
    key: "costa-blanca-south",
    db: "Costa Blanca South",
    country: "es",
    slug: {
      nl: "costa-blanca-zuid",
      "nl-be": "costa-blanca-zuid",
      en: "costa-blanca-south",
      fr: "costa-blanca-sud",
      "fr-be": "costa-blanca-sud",
      es: "costa-blanca-sur",
      pl: "costa-blanca-poludnie",
      de: "costa-blanca-sued",
    },
    name: {
      nl: "Costa Blanca Zuid",
      "nl-be": "Costa Blanca Zuid",
      en: "Costa Blanca South",
      fr: "Costa Blanca Sud",
      "fr-be": "Costa Blanca Sud",
      es: "Costa Blanca Sur",
      pl: "Costa Blanca Południe",
      de: "Costa Blanca Süd",
    },
  },
  {
    key: "costa-calida",
    db: "Costa Calida",
    country: "es",
    slug: same("costa-calida"),
    name: same("Costa Cálida"),
  },
  {
    key: "costa-del-sol",
    db: "Costa del Sol",
    country: "es",
    slug: same("costa-del-sol"),
    name: same("Costa del Sol"),
  },
  {
    key: "costa-de-almeria",
    db: "Costa de Almeria",
    country: "es",
    slug: same("costa-de-almeria"),
    name: same("Costa de Almería"),
  },
  {
    key: "tenerife",
    db: "Costa de Tenerife",
    country: "es",
    slug: same("tenerife"),
    name: same("Tenerife"),
  },
  {
    // Every Dubai home has town "Dubai"; its places are the communities (Business Bay, JVC …).
    key: "dubai",
    db: "",
    country: "ae",
    slug: same("dubai"),
    name: same("Dubai"),
    city: true,
  },
];

/** Address part of a town: "Jávea" → "javea", "Pilar de la Horadada" → "pilar-de-la-horadada". */
export const townSlug = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const regionByDb = (db: string | null | undefined) => REGIONS.find((r) => r.db === db);
export const regionBySlug = (code: Locale, slug: string) =>
  REGIONS.find((r) => r.slug[code] === slug);

import { localeFromSegment, localePrefix } from "@/i18n/locales";

/** "/nl-be/regios", "/regions" (English at the root). */
export const areasPath = (code: Locale) => `${localePrefix(code)}/${AREAS_WORD[code]}`;
export const regionPath = (code: Locale, r: Region) => `${areasPath(code)}/${r.slug[code]}`;
export const townPath = (code: Locale, r: Region, town: string) =>
  `${regionPath(code, r)}/${townSlug(town)}`;

/** The language of /{lang}/{word} when the word is "regios", "regions", … in that language. */
export const localeForAreas = (lang: string | undefined, word: string): Locale | undefined => {
  const code = localeFromSegment(lang);
  return code && AREAS_WORD[code] === word ? code : undefined;
};

/** Type pages ("Nieuwbouwvilla's in Calpe"): from this many homes of the type in the town. */
export const MIN_TYPE_HOMES = 5;
export type AreaType = "villa" | "apartment" | "penthouse";
export const AREA_TYPES: AreaType[] = ["apartment", "penthouse", "villa"];

export const TYPE_SLUG: Record<AreaType, Record<Locale, string>> = {
  villa: {
    nl: "villas",
    "nl-be": "villas",
    en: "villas",
    fr: "villas",
    "fr-be": "villas",
    es: "villas",
    pl: "wille",
    de: "villen",
  },
  apartment: {
    nl: "appartementen",
    "nl-be": "appartementen",
    en: "apartments",
    fr: "appartements",
    "fr-be": "appartements",
    es: "apartamentos",
    pl: "apartamenty",
    de: "wohnungen",
  },
  penthouse: {
    nl: "penthouses",
    "nl-be": "penthouses",
    en: "penthouses",
    fr: "penthouses",
    "fr-be": "penthouses",
    es: "aticos",
    pl: "penthouse",
    de: "penthaeuser",
  },
};

export const typePath = (code: Locale, r: Region, town: string, type: AreaType) =>
  `${townPath(code, r, town)}/${TYPE_SLUG[type][code]}`;
export const typeBySlug = (code: Locale, slug: string) =>
  AREA_TYPES.find((t) => TYPE_SLUG[t][code] === slug);
