/**
 * Permanent redirects (301) from the old website (Mediaelx, gold-estates.com) to the new one,
 * so Google rankings and old links keep working after the domain moves:
 * - homes:     /woning/57/villa/…/  → the home's page (or similar homes when it is gone)
 * - articles:  /nieuws/503/…/       → /nl-be/blog/503 (the article page adds its title)
 * - pages:     /over-ons/, /costa-del-sol.html, /en/properties/ … → the matching new page
 *
 * Language: on the old site no prefix meant Belgian Dutch; on the new site it means English.
 */
import {
  blogPath,
  listingsPath,
  localeHome,
  projectsPath,
  propertyPath,
  type Locale,
} from "@/i18n";

const OLD_LANG: Record<string, Locale> = {
  "": "nl-be",
  nl: "nl",
  en: "en",
  fr: "fr",
  es: "es",
  pl: "pl",
  de: "de",
};

const HOME_WORDS = new Set(["woning", "property", "propriete", "propiedad", "eigentum"]);
const NEWS_WORDS = new Set(["nieuws", "news", "nouvelles", "noticias", "nachrichten"]);

const TO_LISTINGS = new Set([
  "woningen",
  "properties",
  "propiedades",
  "proprietes",
  "eigenschaften",
  "wlasciwosci",
  "geavanceerd-zoeken",
  "advanced-search",
  "busqueda-avanzada",
  "recherche-avancee",
  "erweiterte-suche",
  "eigenschappen-kaart",
  "properties-map",
  "mapa-de-propiedades",
  "carte-des-proprietes",
  "eigenschaften-karte",
  "gebieden",
  "areas",
  "zones",
  "bereiche",
  "favorieten",
  "favorites",
  "favoritos",
  "favoris",
  "favoriten",
  "ulubione",
]);
const TO_PROJECTS = new Set([
  "projecten",
  "projects",
  "proyectos",
  "projets",
  "projekte",
  "projektowanie",
]);
const TO_CONTACT = new Set([
  "verkopen-van-uw-woning",
  "sell-your-property",
  "vender-su-propiedad",
  "vendre-votre-propriete",
  "verkaufen-sie-ihre-immobilie",
]);
const TO_HOME = new Set([
  "over-ons",
  "about-us",
  "sobre-nosotros",
  "a-propos-de-nous",
  "uber-uns",
  "firma",
  "sitemap",
  "mapa-del-sitio",
  "plan-du-site",
]);

const REGIONS: Array<[RegExp, string]> = [
  [/costa-blanca-(north|nord|norte)|polnoc-costa-blanca/, "Costa Blanca North"],
  [/costa-blanca-(south|sud|sur)|poludnie-costa-blanca/, "Costa Blanca South"],
  [/costa-calida|kostaryka-kalida/, "Costa Calida"],
  [/costa-del-sol/, "Costa del Sol"],
  [/costa-de-la-luz/, "Costa de la Luz"],
  [/tenerife/, "Costa de Tenerife"],
];

const titleCase = (s: string) =>
  decodeURIComponent(s)
    .replace(/[-_]+/g, " ")
    .replace(/\b\p{L}/gu, (m) => m.toUpperCase())
    .trim();

const search = (code: Locale, q: string) => `${listingsPath(code)}?q=${encodeURIComponent(q)}`;

export type LegacyLookup = (mediaelxId: number) => Promise<{
  reference: string | null;
  town: string | null;
  region: string | null;
  /** Known as sold in the PMS (db/pms/036); unknown before that. */
  sold?: boolean | null;
} | null>;

/**
 * The new address for an old path, or null when the path is not an old-site address.
 * `lookup` finds a home by its Mediaelx number (db/pms/027_legacy_property.sql).
 */
export async function legacyTarget(pathname: string, lookup: LegacyLookup): Promise<string | null> {
  const target = await mapLegacy(pathname, lookup);
  // Never send a page to itself (only a trailing slash apart).
  if (!target || target.split(/[?#]/)[0] === pathname.replace(/\/+$/, "")) return null;
  return target;
}

async function mapLegacy(pathname: string, lookup: LegacyLookup): Promise<string | null> {
  const parts = pathname.split("/").filter(Boolean);
  if (!parts.length) return null;
  let lang = "";
  if (parts[0]! in OLD_LANG && parts[0] !== "") lang = parts.shift()!;
  const code = OLD_LANG[lang]!;
  const [first, second] = parts;

  // Old language home: /en/ (the new site has no /en prefix).
  if (!first) return lang === "en" ? localeHome(code) : null;

  // Homes: /woning/57/villa/nieuwbouw/spanje/alicante/polop/pau1/
  if (HOME_WORDS.has(first) && second && /^\d{1,9}$/.test(second)) {
    const town = parts[6] ? titleCase(parts[6]) : null;
    let found: Awaited<ReturnType<LegacyLookup>> = null;
    try {
      found = await lookup(Number(second));
    } catch (err) {
      // Database hiccup: similar homes are better than an error page.
      console.error("legacy redirect lookup failed", err);
    }
    if (found?.reference) return propertyPath(code, found.reference);
    // Similar homes, with a message on top: sold, or no longer available. A home that is
    // still in the PMS but deliberately not shown (e.g. resale, db/pms/041): no message.
    const hidden = found && !found.sold;
    const gone = hidden ? "" : `gone=${found?.sold ? "sold" : "gone"}`;
    const where = found?.town ?? town ?? found?.region;
    if (where) return gone ? `${search(code, where)}&${gone}` : search(code, where);
    return gone ? `${listingsPath(code)}?${gone}` : listingsPath(code);
  }

  // Articles: /nieuws/503/slug/ → the article (same number on the new site).
  if (NEWS_WORDS.has(first)) {
    if (second && /^\d{1,6}$/.test(second)) return `${blogPath(code)}/${second}`;
    if (!second) return blogPath(code);
    return null;
  }

  if (parts.length !== 1) return null;
  // Old pages always ended in "/" (or .html); new pages never do. This keeps new addresses
  // such as /properties or /es/propiedades from being treated as old ones.
  if (!pathname.endsWith("/") && !first.endsWith(".html")) return null;
  // Region pages: /costa-del-sol.html, /nl/costa-blanca-south.html
  if (first.endsWith(".html")) {
    const region = REGIONS.find(([re]) => re.test(first))?.[1];
    return region ? search(code, region) : listingsPath(code);
  }
  if (TO_PROJECTS.has(first)) return projectsPath(code);
  if (TO_LISTINGS.has(first)) return listingsPath(code);
  if (TO_CONTACT.has(first)) return `${localeHome(code)}#talk`;
  if (TO_HOME.has(first)) return localeHome(code);
  return null;
}
