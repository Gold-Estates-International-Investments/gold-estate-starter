import { useRouterState } from "@tanstack/react-router";
import { de } from "./de";
import { en, type Dict } from "./en";
import { es } from "./es";
import { fr } from "./fr";
import {
  getLocale,
  localeFromPathname,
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
