import type { FlagCode } from "@/components/flags";

/**
 * Site languages (same set as gold-estates.com). English lives at "/", every other language
 * under its own path, e.g. /nl, /nl-be, /fr — good for Google (one URL per language).
 */
export type Locale = "nl" | "nl-be" | "en" | "fr" | "fr-be" | "es" | "pl" | "de";

export interface LocaleInfo {
  code: Locale;
  /** URL path segment; "" for the default language. */
  path: string;
  /** Value for <html lang> and hreflang. */
  htmlLang: string;
  /** Locale for number and currency formatting. */
  intl: string;
  short: string;
  label: string;
  flag: FlagCode;
}

export const locales: readonly LocaleInfo[] = [
  {
    code: "nl",
    path: "nl",
    htmlLang: "nl",
    intl: "nl-NL",
    short: "NL",
    label: "Nederlands",
    flag: "nl",
  },
  {
    code: "nl-be",
    path: "nl-be",
    htmlLang: "nl-BE",
    intl: "nl-BE",
    short: "NL",
    label: "Nederlands (België)",
    flag: "be",
  },
  {
    code: "en",
    path: "",
    htmlLang: "en",
    intl: "en-GB",
    short: "EN",
    label: "English",
    flag: "gb",
  },
  {
    code: "fr",
    path: "fr",
    htmlLang: "fr",
    intl: "fr-FR",
    short: "FR",
    label: "Français",
    flag: "fr",
  },
  {
    code: "fr-be",
    path: "fr-be",
    htmlLang: "fr-BE",
    intl: "fr-BE",
    short: "FR",
    label: "Français (Belgique)",
    flag: "be",
  },
  {
    code: "es",
    path: "es",
    htmlLang: "es",
    intl: "es-ES",
    short: "ES",
    label: "Español",
    flag: "es",
  },
  {
    code: "pl",
    path: "pl",
    htmlLang: "pl",
    intl: "pl-PL",
    short: "PL",
    label: "Polski",
    flag: "pl",
  },
  {
    code: "de",
    path: "de",
    htmlLang: "de",
    intl: "de-DE",
    short: "DE",
    label: "Deutsch",
    flag: "de",
  },
];

export const defaultLocale: Locale = "en";

/**
 * Language of the stored texts (homes, articles) for a site language: the Belgian versions
 * use the Dutch and French texts. (nl-be also has texts of its own; the data layer prefers
 * them and falls back to nl.)
 */
export const contentLocale = (code: Locale): Exclude<Locale, "fr-be"> =>
  code === "fr-be" ? "fr" : code;

export const getLocale = (code: Locale): LocaleInfo => locales.find((l) => l.code === code)!;

/** Locale for a URL path segment, or undefined when the segment is not a language. */
export const localeFromSegment = (segment: string | undefined): Locale | undefined =>
  segment ? locales.find((l) => l.path && l.path === segment.toLowerCase())?.code : defaultLocale;

/** Locale of a full pathname such as "/nl-be/" (falls back to the default language). */
export const localeFromPathname = (pathname: string): Locale =>
  localeFromSegment(pathname.split("/")[1] || undefined) ?? defaultLocale;

/** Path prefix for links: "" for English, "/nl" for Dutch, … */
export const localePrefix = (code: Locale) => {
  const path = getLocale(code).path;
  return path ? `/${path}` : "";
};

/** Home URL of a language: "/" or "/nl". */
export const localeHome = (code: Locale) => localePrefix(code) || "/";
