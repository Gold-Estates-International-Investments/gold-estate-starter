/**
 * Which language a visitor sees on the bare home page ("/"), and remembering their own choice.
 *
 * Order: 1. the language the visitor picked in the menu before (cookie ge_lang),
 * 2. the languages set on their device (Accept-Language), 3. their country (Cloudflare, by IP).
 * Dutch or French speakers who are in Belgium always get the Belgian version.
 * Belgium: Dutch speakers get Belgian Dutch, French speakers Belgian French (Belgian flag). Search engines are
 * never redirected, so Google keeps indexing every language under its own address.
 */
import type { Locale } from "@/i18n/locales";

export const LANG_COOKIE = "ge_lang";
const SUPPORTED: Locale[] = ["nl", "nl-be", "en", "fr", "fr-be", "es", "pl", "de"];

/** Called from the language menu: the choice wins over automatic detection for a year. */
export function rememberLanguage(code: Locale) {
  try {
    document.cookie = `${LANG_COOKIE}=${code}; path=/; max-age=31536000; SameSite=Lax; Secure`;
  } catch {
    // Cookies blocked: detection simply keeps working.
  }
}

const BY_COUNTRY: Record<string, Locale> = {
  BE: "nl-be",
  NL: "nl",
  SR: "nl",
  FR: "fr",
  LU: "fr",
  MC: "fr",
  ES: "es",
  MX: "es",
  AR: "es",
  CO: "es",
  CL: "es",
  PE: "es",
  PL: "pl",
  DE: "de",
  AT: "de",
  LI: "de",
};

/** "nl-BE,nl;q=0.9,en;q=0.8" → [["nl","be",1], ["nl","",0.9], ["en","",0.8]] by preference. */
function languages(header: string) {
  return header
    .split(",")
    .map((part) => {
      const [tag = "", ...params] = part.trim().toLowerCase().split(";");
      const q = Number(params.find((p) => p.trim().startsWith("q="))?.split("=")[1] ?? 1);
      const [lang = "", region = ""] = tag.split("-");
      return { lang, region, q: Number.isFinite(q) ? q : 0 };
    })
    .filter((l) => l.lang && l.lang !== "*" && l.q > 0)
    .sort((a, b) => b.q - a.q);
}

export function chooseLocale(input: {
  cookie?: string | null;
  acceptLanguage?: string | null;
  country?: string | null;
}): Locale {
  const saved = input.cookie?.match(new RegExp(`(?:^|;\\s*)${LANG_COOKIE}=([a-z-]+)`))?.[1];
  if (saved && (SUPPORTED as string[]).includes(saved)) return saved as Locale;

  const country = (input.country ?? "").toUpperCase();
  // Someone in Belgium gets the Belgian version, even when the device says "nl-NL" or
  // "fr-FR" (a Mac set to "Nederlands" often sends nl-NL, also in Flanders).
  const inBelgium = country === "BE";
  for (const { lang, region } of languages(input.acceptLanguage ?? "")) {
    if (lang === "nl") return region === "be" || inBelgium ? "nl-be" : "nl";
    if (lang === "vls" || lang === "li") return "nl-be";
    if (lang === "fr") return region === "be" || inBelgium ? "fr-be" : "fr";
    if (lang === "es" || lang === "pl" || lang === "de" || lang === "en") return lang;
    if (lang === "ca" || lang === "gl" || lang === "eu") return "es";
  }
  return BY_COUNTRY[country] ?? "en";
}

const BOTS =
  /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|embedly|whatsapp|telegram|linkedin|preview|lighthouse|headless/i;
export const isBot = (userAgent: string | null) => !userAgent || BOTS.test(userAgent);
