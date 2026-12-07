/**
 * Permanent redirects (301) from the old website (Mediaelx, gold-estates.com) to the new one,
 * so Google rankings and old links keep working after the domain moves:
 * - homes:     /woning/57/villa/…/  → the home's page (or similar homes when it is gone)
 * - articles:  /nieuws/503/…/       → /nl-be/blog/503 (the article page adds its title)
 * - pages:     /over-ons/, /costa-del-sol.html, /en/properties/ … → the matching new page
 * - projects:  /en/projects/27/blue-line/ (+ /all/, /available/, /sold/) → the project page
 * - towns:     /en/costa-blanca-north/altea.html → the listings for that town
 * - fixed pages (services, testimonials, privacy, cookies, legal note, premium / exclusive /
 *   budget selections, register, login) and news categories, matched on their words in every
 *   old language, since the old site's exact translations are not all known.
 *
 * Language: on the old site no prefix meant Belgian Dutch; on the new site it means English.
 */
import {
  blogPath,
  legalPath,
  listingsPath,
  localeHome,
  privacyPath,
  projectsPath,
  propertyPath,
  type Locale,
  type UrlSlugs,
} from "@/i18n";

/**
 * Old Mediaelx project numbers → project id in the new PMS. A phase that has no page of its
 * own on the new site goes to the main project (all Iconic Tenerife phases share one page).
 */
const OLD_PROJECTS: Record<string, number> = {
  "27": 1, // Blue Line Residence
  "37": 2, // Gran Mirador IV
  "47": 5, // Iconic Tenerife phase 3
  "48": 4, // Iconic Tenerife phase 2
  "49": 3, // Iconic Tenerife phase 1
  "50": 6, // Pure Sea
};

/** The page address of a new project in a language (null: unknown / not on the website). */
export type ProjectLookup = (projectId: number, code: Locale) => Promise<string | null>;

// Fixed pages of the old site, by the words in their address (all old languages).
const SERVICES =
  /^(services?|diensten|dienstverlening|servicios|leistungen|dienstleistungen|uslugi|serwis)$/;
const TESTIMONIALS =
  /^(testimonials?|getuigenissen|ervaringen|referenties|temoignages|testimonios|opiniones|erfahrungsberichte|referenzen|kundenstimmen|opinie|referencje|rekomendacje)$/;
const PRIVACY =
  /^(privacy|privacy-policy|privacybeleid|privacyverklaring|privacidad|politica-de-privacidad|confidentialite|politique-de-confidentialite|vie-privee|datenschutz|datenschutzerklarung|prywatnosc|polityka-prywatnosci)$/;
const COOKIES =
  /^(cookies?|cookie-policy|cookiebeleid|politica-de-cookies|politique-de-cookies|cookie-richtlinie|polityka-cookies|ciasteczka)$/;
const LEGAL =
  /^(legal-note|legal-notice|legal|juridische-mededeling|juridische-informatie|wettelijke-vermeldingen|disclaimer|aviso-legal|nota-legal|mentions-legales|avis-legal|impressum|rechtliche-hinweise|nota-prawna|informacje-prawne)$/;
const PREMIUM =
  /^(premium-selection|premium-selectie|premium|seleccion-premium|selection-premium|premium-auswahl|wybor-premium|selekcja-premium)$/;
const EXCLUSIVE =
  /^(exclusive-properties|exclusieve-woningen|exclusieve-eigendommen|exclusief|propiedades-exclusivas|proprietes-exclusives|biens-exclusifs|exklusive-immobilien|exklusive-eigenschaften|ekskluzywne-nieruchomosci|ekskluzywne-wlasciwosci)$/;
const BUDGET =
  /^(budget-friendly|budgetvriendelijk|budget-vriendelijk|voordelig|economico|economicas|asequible|bon-marche|petit-budget|budget|preiswert|gunstig|budgetfreundlich|budzetowe|ekonomiczne|tanie)$/;
const ACCOUNT =
  /^(register|registreren|registratie|registro|registrarse|inscription|s-inscrire|registrieren|anmelden|rejestracja|login|log-in|inloggen|aanmelden|iniciar-sesion|acceso|connexion|se-connecter|einloggen|logowanie|zaloguj)$/;
const CATEGORY = /^(category|categorie|categoria|categorie|kategorie|kategoria)$/;

/**
 * Single old addresses that real visitors still arrive on (404 log, PMS → Aanvragen), without
 * the trailing "/" the old site used. A target may name a project (by its new PMS id); the
 * site then follows any further redirect of the target itself, so it is always one 301.
 */
const OLD_EXACT: Record<string, string | { project: number }> = {
  // Paperwork and steps of a purchase: the step-by-step buying guide.
  "/15-tips-om-de-spaanse-bureaucratie-te-verslaan":
    "/nl-be/gidsen/een-woning-kopen-in-spanje-stap-voor-stap",
  "/belgische-tv-kijken-in-spanje": "/nl-be/blog/232",
  "/iconic-event-registration": { project: 5 }, // Iconic Tenerife, latest phase
  "/pure-sea": { project: 6 },
  "/exclusief-vastgoed": "/nl-be/aanbod?sort=desc",
  "/woningen": "/nl-be/aanbod",
  "/sitemap": "/nl-be",
};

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
/** First word of an old-site home address (/woning/57/…, /en/property/57/…). */
export const isOldHomeWord = (w: string) => HOME_WORDS.has(w);
/** First word of an old-site article address (/nieuws/263/…, /en/news/12/…). */
export const isOldNewsWord = (w: string) => NEWS_WORDS.has(w);
/** First word of an old-site search or overview address (/woningen/?coast[]=17 …). */
export const isOldListingsWord = (w: string) => TO_LISTINGS.has(w);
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
  /** Fixed keywords of the home's address per language (db/pms/089). */
  slugs?: UrlSlugs | null;
  town: string | null;
  region: string | null;
  /** Known as sold in the PMS (db/pms/036); unknown before that. */
  sold?: boolean | null;
} | null>;

/**
 * The new address for an old path, or null when the path is not an old-site address.
 * `lookup` finds a home by its Mediaelx number (db/pms/027_legacy_property.sql).
 */
export async function legacyTarget(
  pathname: string,
  lookup: LegacyLookup,
  projects?: ProjectLookup,
): Promise<string | null> {
  const target = await mapLegacy(pathname, lookup, projects);
  // Never send a page to itself (only a trailing slash apart).
  if (!target || target.split(/[?#]/)[0] === pathname.replace(/\/+$/, "")) return null;
  return target;
}

async function mapLegacy(
  pathname: string,
  lookup: LegacyLookup,
  projects?: ProjectLookup,
): Promise<string | null> {
  const exact = OLD_EXACT[pathname.toLowerCase().replace(/\/+$/, "")];
  if (exact) {
    if (typeof exact === "string") return exact;
    try {
      const path = projects ? await projects(exact.project, "nl-be") : null;
      if (path) return path;
    } catch (err) {
      console.error("legacy project lookup failed", err);
    }
    return projectsPath("nl-be");
  }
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
    // Straight to the fixed address (reference + keywords): one 301, never via another address.
    if (found?.reference) return propertyPath(code, found.reference, found.slugs);
    // Similar homes, with a message on top: sold, or no longer available. A home that is
    // still in the PMS but deliberately not shown (e.g. resale, db/pms/041): no message.
    const hidden = found && !found.sold;
    const gone = hidden ? "" : `gone=${found?.sold ? "sold" : "gone"}`;
    const where = found?.town ?? town ?? found?.region;
    if (where) return gone ? `${search(code, where)}&${gone}` : search(code, where);
    return gone ? `${listingsPath(code)}?${gone}` : listingsPath(code);
  }

  // Articles: /nieuws/503/slug/ → the article (same number on the new site).
  // News categories: /news/category/3/market/ → the blog.
  if (NEWS_WORDS.has(first)) {
    if (second && /^\d{1,6}$/.test(second)) return `${blogPath(code)}/${second}`;
    if (!second || CATEGORY.test(second)) return blogPath(code);
    return null;
  }

  // Projects: /en/projects/27/blue-line-residence/ (+ /all/, /available/, /sold/).
  if ((TO_PROJECTS.has(first) || first === "projekty") && second && /^\d{1,6}$/.test(second)) {
    const id = OLD_PROJECTS[second];
    if (id && projects) {
      try {
        const path = await projects(id, code);
        if (path) return path;
      } catch (err) {
        console.error("legacy project lookup failed", err);
      }
    }
    return projectsPath(code);
  }

  // Town pages: /en/costa-blanca-north/altea.html → the homes in that town.
  if (
    parts.length === 2 &&
    /^costa-|tenerife|kostaryka|costa-blanca/.test(first) &&
    second?.endsWith(".html")
  ) {
    const town = titleCase(second.replace(/\.html$/, ""));
    return town ? search(code, town) : listingsPath(code);
  }

  // Testimonial detail pages: /en/testimonials/12/name/ → the testimonials on the homepage.
  if (TESTIMONIALS.test(first)) return `${localeHome(code)}#voices`;

  if (parts.length !== 1) return null;
  // Old pages always ended in "/" (or .html); new pages never do. This keeps new addresses
  // such as /properties or /es/propiedades from being treated as old ones.
  // Under /en/ nothing is new (English has no prefix on the new site): "/en/privacy" is old.
  if (!pathname.endsWith("/") && !first.endsWith(".html") && lang !== "en") return null;
  // Region pages: /costa-del-sol.html, /nl/costa-blanca-south.html
  if (first.endsWith(".html")) {
    const region = REGIONS.find(([re]) => re.test(first))?.[1];
    if (region) return search(code, region);
  }
  if (TO_PROJECTS.has(first) || first === "projekty") return projectsPath(code);
  if (TO_LISTINGS.has(first)) return listingsPath(code);
  const page = first.replace(/\.html$/, "");
  if (SERVICES.test(page)) return `${localeHome(code)}#builder`;
  if (PRIVACY.test(page) || COOKIES.test(page)) return privacyPath(code);
  if (LEGAL.test(page)) return legalPath(code);
  if (PREMIUM.test(page) || EXCLUSIVE.test(page)) return `${listingsPath(code)}?sort=desc`;
  if (BUDGET.test(page)) return `${listingsPath(code)}?sort=asc`;
  if (ACCOUNT.test(page)) return localeHome(code);
  if (TO_CONTACT.has(first)) return `${localeHome(code)}#talk`;
  if (TO_HOME.has(first)) return localeHome(code);
  // Any other old .html page: the listings.
  if (first.endsWith(".html")) return listingsPath(code);
  return null;
}
