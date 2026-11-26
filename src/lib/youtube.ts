/**
 * YouTube for homes: recognising a video link (website player) and the parts of the YouTube
 * texts that the PMS builds itself from the home's data (figures, link, contact, playlist).
 * Claude only writes the title, the opening sentences, tags and hashtags
 * (src/lib/pms/youtube.server.ts); figures never come from Claude.
 */
import { contact } from "@/data/gold-estates";
import { propertyPath, type Locale } from "@/i18n";
import { SITE_ORIGIN } from "@/lib/seo";

/** Video ID from youtube.com/watch?v=, youtu.be/, youtube.com/shorts/, /embed/, /live/. */
export function youtubeId(url: string | null | undefined): { id: string; shorts: boolean } | null {
  if (!url) return null;
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www|m|music)\./, "");
  let id: string | null | undefined = null;
  let shorts = false;
  if (host === "youtu.be") id = u.pathname.split("/")[1];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const m = u.pathname.match(/^\/(shorts|embed|live|v)\/([^/?#]+)/);
    if (m) {
      id = m[2];
      shorts = m[1] === "shorts";
    } else id = u.searchParams.get("v");
  }
  return id && /^[\w-]{11}$/.test(id) ? { id, shorts } : null;
}

export const YT_LANGS = ["nl", "fr", "en", "de", "es", "pl"] as const;
export type YtLang = (typeof YT_LANGS)[number];
export const YT_LANG_NAMES: Record<YtLang, string> = {
  nl: "Nederlands",
  fr: "Frans",
  en: "Engels",
  de: "Duits",
  es: "Spaans",
  pl: "Pools",
};
/** The website language the link in the description points to. */
const SITE_LOCALE: Record<YtLang, Locale> = {
  nl: "nl-be",
  fr: "fr-be",
  en: "en",
  de: "de",
  es: "es",
  pl: "pl",
};
/** Translation of the page title used for the link (fr-be shows the French texts). */
export const CONTENT_LOCALE: Record<YtLang, string> = {
  nl: "nl-be",
  fr: "fr",
  en: "en",
  de: "de",
  es: "es",
  pl: "pl",
};
const INTL: Record<YtLang, string> = {
  nl: "nl-BE",
  fr: "fr-BE",
  en: "en-GB",
  de: "de-DE",
  es: "es-ES",
  pl: "pl-PL",
};

/** The home's data from the PMS: the only source of figures. */
export interface YtFacts {
  reference: string;
  price: number | null;
  built_m2: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  terrace_m2: number | null;
  solarium_m2: number | null;
  pool: string | null;
  distance_beach_m: number | null;
  town: string | null;
  region: string | null;
  country_code: string | null;
  /** Page title per content language (for the address of the page). */
  titles: Record<string, string>;
}

export interface YtTexts {
  title: string;
  intro: string;
  tags: string[];
  hashtags: string[];
}

const L = {
  price: { nl: "Prijs", fr: "Prix", en: "Price", de: "Preis", es: "Precio", pl: "Cena" },
  built: {
    nl: "Woonoppervlakte",
    fr: "Surface habitable",
    en: "Living area",
    de: "Wohnfläche",
    es: "Superficie",
    pl: "Powierzchnia",
  },
  beds: {
    nl: "Slaapkamers",
    fr: "Chambres",
    en: "Bedrooms",
    de: "Schlafzimmer",
    es: "Dormitorios",
    pl: "Sypialnie",
  },
  baths: {
    nl: "Badkamers",
    fr: "Salles de bains",
    en: "Bathrooms",
    de: "Bäder",
    es: "Baños",
    pl: "Łazienki",
  },
  terrace: {
    nl: "Terras",
    fr: "Terrasse",
    en: "Terrace",
    de: "Terrasse",
    es: "Terraza",
    pl: "Taras",
  },
  solarium: {
    nl: "Solarium",
    fr: "Solarium",
    en: "Solarium",
    de: "Solarium",
    es: "Solárium",
    pl: "Solarium",
  },
  pool: { nl: "Zwembad", fr: "Piscine", en: "Pool", de: "Pool", es: "Piscina", pl: "Basen" },
  beach: {
    nl: "Strand",
    fr: "Plage",
    en: "Beach",
    de: "Strand",
    es: "Playa",
    pl: "Plaża",
  },
  privatePool: {
    nl: "privé",
    fr: "privée",
    en: "private",
    de: "privat",
    es: "privada",
    pl: "prywatny",
  },
  sharedPool: {
    nl: "gemeenschappelijk",
    fr: "commune",
    en: "communal",
    de: "Gemeinschaftspool",
    es: "comunitaria",
    pl: "wspólny",
  },
  yes: { nl: "ja", fr: "oui", en: "yes", de: "ja", es: "sí", pl: "tak" },
  more: {
    nl: "Alle foto's, het grondplan en een bezoek plannen",
    fr: "Toutes les photos, le plan et une visite",
    en: "All photos, the floor plan and booking a viewing",
    de: "Alle Fotos, Grundriss und Besichtigung",
    es: "Todas las fotos, el plano y reservar una visita",
    pl: "Wszystkie zdjęcia, plan i umówienie wizyty",
  },
  contact: {
    nl: "Contact",
    fr: "Contact",
    en: "Contact",
    de: "Kontakt",
    es: "Contacto",
    pl: "Kontakt",
  },
  phone: {
    nl: "Telefoon",
    fr: "Téléphone",
    en: "Phone",
    de: "Telefon",
    es: "Teléfono",
    pl: "Telefon",
  },
  about: {
    nl: "Gold Estates begeleidt Belgen en Nederlanders bij de aankoop van vastgoed in Spanje en Dubai, van de eerste kennismaking tot de sleuteloverdracht.",
    fr: "Gold Estates accompagne les acheteurs belges et français dans l’achat d’un bien en Espagne et à Dubaï, du premier contact à la remise des clés.",
    en: "Gold Estates guides buyers through purchasing property in Spain and Dubai, from the first conversation to the handover of the keys.",
    de: "Gold Estates begleitet Käufer beim Erwerb von Immobilien in Spanien und Dubai, vom ersten Gespräch bis zur Schlüsselübergabe.",
    es: "Gold Estates acompaña a compradores internacionales en la compra de propiedades en España y Dubái, desde el primer contacto hasta la entrega de llaves.",
    pl: "Gold Estates pomaga kupującym w zakupie nieruchomości w Hiszpanii i Dubaju, od pierwszej rozmowy aż po przekazanie kluczy.",
  },
} satisfies Record<string, Record<YtLang, string>>;

const num = (lang: YtLang, n: number) => n.toLocaleString(INTL[lang], { maximumFractionDigits: 0 });

/** The home's page with the YouTube UTM tags (the full address, so no redirect drops them). */
export function ytLink(lang: YtLang, f: YtFacts) {
  const title = f.titles[CONTENT_LOCALE[lang]] ?? f.titles["en"] ?? null;
  const path = propertyPath(SITE_LOCALE[lang], f.reference, title);
  return `${SITE_ORIGIN}${path}?utm_source=youtube&utm_medium=video&utm_campaign=${encodeURIComponent(f.reference)}`;
}

/** Key figures, only from the PMS; a figure that is not filled in is left out. */
export function ytFigures(lang: YtLang, f: YtFacts): string[] {
  const out: string[] = [];
  if (f.price)
    out.push(
      `${L.price[lang]}: ${f.price.toLocaleString(INTL[lang], { style: "currency", currency: "EUR", maximumFractionDigits: 0 })}`,
    );
  if (f.built_m2) out.push(`${L.built[lang]}: ${num(lang, f.built_m2)} m²`);
  if (f.bedrooms) out.push(`${L.beds[lang]}: ${f.bedrooms}`);
  if (f.bathrooms) out.push(`${L.baths[lang]}: ${f.bathrooms}`);
  if (f.terrace_m2) out.push(`${L.terrace[lang]}: ${num(lang, f.terrace_m2)} m²`);
  if (f.solarium_m2) out.push(`${L.solarium[lang]}: ${num(lang, f.solarium_m2)} m²`);
  const pool = (f.pool ?? "").trim();
  if (pool && !/^(no|none|false|0|nee|non)$/i.test(pool)) {
    const kind = /priv/i.test(pool)
      ? L.privatePool[lang]
      : /comun|commun|shared|gemeensch|urbaniz/i.test(pool)
        ? L.sharedPool[lang]
        : L.yes[lang];
    out.push(`${L.pool[lang]}: ${kind}`);
  }
  if (f.distance_beach_m)
    out.push(
      `${L.beach[lang]}: ${f.distance_beach_m >= 1000 ? `${num(lang, f.distance_beach_m / 1000)} km` : `${num(lang, f.distance_beach_m)} m`}`,
    );
  return out;
}

/** The full YouTube description: Claude's sentences + figures, link, contact, about, hashtags. */
export function ytDescription(lang: YtLang, f: YtFacts, t: YtTexts): string {
  const wa = `https://wa.me/${contact.vipPhone.replace(/\D/g, "")}`;
  return [
    t.intro.trim(),
    ytFigures(lang, f)
      .map((x) => `• ${x}`)
      .join("\n"),
    `${L.more[lang]}:\n${ytLink(lang, f)}`,
    `${L.contact[lang]}\n${L.phone[lang]}: ${contact.vipPhone}\nWhatsApp: ${wa}\nE-mail: ${contact.email}`,
    L.about[lang],
    t.hashtags.join(" "),
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Tags as YouTube wants them: comma-separated, at most 500 characters. */
export function ytTags(t: YtTexts): string {
  const seen = new Set<string>();
  const out: string[] = [];
  let length = 0;
  for (const raw of [...t.tags, "Gold Estates"]) {
    const tag = raw.replace(/[<>,]/g, " ").replace(/\s+/g, " ").trim();
    if (!tag || seen.has(tag.toLowerCase())) continue;
    if (length + tag.length + 2 > 500) break;
    seen.add(tag.toLowerCase());
    out.push(tag);
    length += tag.length + 2;
  }
  return out.join(", ");
}

/** Suggested playlist per region of the home. */
export function ytPlaylist(f: Pick<YtFacts, "region" | "country_code">): string {
  const r = (f.region ?? "").toLowerCase();
  if (f.country_code === "ae" || /dubai/.test(r)) return "Dubai";
  if (/blanca north|blanca noord/.test(r)) return "Costa Blanca North";
  if (/blanca south|blanca zuid/.test(r)) return "Costa Blanca South";
  if (/c[aá]lida/.test(r)) return "Costa Cálida";
  if (/del sol/.test(r)) return "Costa del Sol";
  if (/almer/.test(r)) return "Costa de Almería";
  if (/tenerife|canar/.test(r)) return "Tenerife";
  return f.region ?? "Spanje";
}
