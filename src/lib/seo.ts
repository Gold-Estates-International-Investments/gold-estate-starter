/**
 * Search engines and AI assistants: absolute addresses, language versions and structured data
 * (schema.org JSON-LD) shared by every page.
 *
 * SITE_ORIGIN is the live domain. Other hosts (AI Studio previews) get "noindex" in
 * src/server.ts, so only gold-estates.com is ever indexed.
 */
import { contact, googleProfile, socialProfiles } from "@/data/gold-estates";
import { dictionaries, getLocale, locales, localeHome, type Locale } from "@/i18n";

export const SITE_ORIGIN = "https://gold-estates.com";
export const PRODUCTION_HOSTS = ["gold-estates.com", "www.gold-estates.com"];

/** "/nl/aanbod" → "https://gold-estates.com/nl/aanbod" (absolute URLs are required for hreflang). */
export const abs = (path: string) => (/^https?:\/\//.test(path) ? path : `${SITE_ORIGIN}${path}`);

/** Photo for sharing when a page has none of its own. */
export const DEFAULT_IMAGE = `${SITE_ORIGIN}/assets/spain-cove.jpg`;

/**
 * hreflang codes per site language: Belgium nl-BE / fr-BE; the Netherlands and France get
 * their country code (nl-NL, fr-FR) and also the plain language (nl, fr), so Dutch and French
 * speakers elsewhere land on those versions too.
 */
export function hreflangsFor(code: Locale): string[] {
  const lang = getLocale(code).htmlLang;
  if (lang === "nl") return ["nl-NL", "nl"];
  if (lang === "fr") return ["fr-FR", "fr"];
  return [lang];
}

/**
 * Canonical address and every language version of a page. `pathFor` gives the page's address
 * in a language; `codes` limits the versions (articles exist in some languages only).
 */
export function languageLinks(
  code: Locale,
  pathFor: (code: Locale) => string,
  codes: readonly Locale[] = locales.map((l) => l.code),
  canonicalPath = pathFor(code),
) {
  const xDefault = codes.includes("en") ? "en" : codes[0];
  return [
    { rel: "canonical", href: abs(canonicalPath) },
    ...codes.flatMap((c) =>
      hreflangsFor(c).map((hrefLang) => ({ rel: "alternate", hrefLang, href: abs(pathFor(c)) })),
    ),
    ...(xDefault
      ? [{ rel: "alternate", hrefLang: "x-default", href: abs(pathFor(xDefault)) }]
      : []),
  ];
}

/** Social sharing tags (Facebook, LinkedIn, WhatsApp, X). */
export function shareMeta(input: {
  code: Locale;
  title: string;
  description: string;
  path: string;
  image?: string | null | undefined;
  type?: "website" | "article";
}) {
  const image = input.image ? abs(input.image) : DEFAULT_IMAGE;
  return [
    { property: "og:title", content: input.title },
    { property: "og:description", content: input.description },
    { property: "og:type", content: input.type ?? "website" },
    { property: "og:url", content: abs(input.path) },
    { property: "og:image", content: image },
    { property: "og:site_name", content: "Gold Estates" },
    { property: "og:locale", content: getLocale(input.code).htmlLang.replace("-", "_") },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:image", content: image },
  ];
}

export const jsonLd = (data: unknown) => ({
  type: "application/ld+json",
  children: JSON.stringify(data),
});

const ORG_ID = `${SITE_ORIGIN}/#organization`;

/** The company, for the home page: what AI assistants and Google's knowledge panel read. */
export function organizationLd(code: Locale) {
  const t = dictionaries[code];
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "RealEstateAgent",
        "@id": ORG_ID,
        name: "Gold Estates International Investments",
        alternateName: "Gold Estates",
        url: abs(localeHome(code)),
        // The company's own profiles: helps Google see the site as the brand's home.
        sameAs: [...socialProfiles.map((p) => p.url), googleProfile],
        logo: `${SITE_ORIGIN}/assets/logo-positive.svg`,
        image: DEFAULT_IMAGE,
        description: t.meta.description,
        email: contact.email,
        telephone: contact.vipPhone.replace(/\s/g, ""),
        address: {
          "@type": "PostalAddress",
          streetAddress: "Calle Valentia 7",
          postalCode: "03570",
          addressLocality: "La Vila Joiosa",
          addressRegion: "Alicante",
          addressCountry: "ES",
        },
        // Second office: Dubai (docs/bedrijfsgegevens.md).
        location: [
          {
            "@type": "Place",
            name: "Gold Estates – Spain office",
            address: {
              "@type": "PostalAddress",
              streetAddress: "Calle Valentia 7",
              postalCode: "03570",
              addressLocality: "La Vila Joiosa",
              addressRegion: "Alicante",
              addressCountry: "ES",
            },
          },
          {
            "@type": "Place",
            name: "Gold Estates – Dubai office (E S T E Properties L.L.C)",
            address: {
              "@type": "PostalAddress",
              streetAddress: "Office 1-345, Bin Dasmal Building 1, Al Quoz Industrial First",
              addressLocality: "Dubai",
              addressCountry: "AE",
            },
          },
        ],
        areaServed: [
          { "@type": "Place", name: "Costa Blanca, Spain" },
          { "@type": "Place", name: "Costa Calida, Spain" },
          { "@type": "Place", name: "Costa del Sol, Spain" },
          { "@type": "Place", name: "Tenerife, Spain" },
          { "@type": "City", name: "Dubai, United Arab Emirates" },
        ],
        knowsLanguage: ["nl", "en", "fr", "es", "pl", "de"],
        contactPoint: {
          "@type": "ContactPoint",
          telephone: contact.vipPhone.replace(/\s/g, ""),
          email: contact.email,
          contactType: "sales",
          availableLanguage: ["Dutch", "English", "French", "Spanish"],
        },
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_ORIGIN}/#website`,
        url: SITE_ORIGIN,
        name: "Gold Estates",
        inLanguage: getLocale(code).htmlLang,
        publisher: { "@id": ORG_ID },
      },
    ],
  };
}

/** Breadcrumbs as Google shows them under a result. */
export function breadcrumbLd(items: Array<{ name: string; path: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: abs(item.path),
    })),
  };
}

export const publisherRef = { "@id": ORG_ID };
