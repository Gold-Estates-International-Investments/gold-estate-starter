/**
 * Guide pages per town ("rubrieken", Bruno 14 Dec 2026): hotels, restaurants, things to do,
 * notaries and lawyers in a town, from public data (OpenStreetMap, db/pms/096 guide_places)
 * with a free Wikimedia Commons photo where one exists (db/pms/097). They live next to the
 * type pages: /nl-be/regios/costa-blanca-noord/calpe/hotels, /regions/…/calpe/lawyers.
 * A page exists from MIN_PLACES places of its kind in the town.
 */
import type { Locale } from "@/i18n/locales";
import { townPath, type Region } from "./areas";

export type Rubric = "hotel" | "restaurant" | "attractie" | "notaris" | "advocaat";
export const RUBRICS: Rubric[] = ["hotel", "restaurant", "attractie", "notaris", "advocaat"];
export const MIN_PLACES = 3;

type PerLocale = Record<Locale, string>;
const L = (nl: string, en: string, fr: string, es: string, pl: string, de: string): PerLocale => ({
  nl,
  "nl-be": nl,
  en,
  fr,
  "fr-be": fr,
  es,
  pl,
  de,
});

/** The last part of the address; never the same as a type page word (TYPE_SLUG). */
export const RUBRIC_SLUG: Record<Rubric, PerLocale> = {
  hotel: L("hotels", "hotels", "hotels", "hoteles", "hotele", "hotels"),
  restaurant: L(
    "restaurants",
    "restaurants",
    "restaurants",
    "restaurantes",
    "restauracje",
    "restaurants",
  ),
  attractie: L(
    "bezienswaardigheden",
    "things-to-do",
    "a-visiter",
    "que-ver",
    "atrakcje",
    "sehenswuerdigkeiten",
  ),
  notaris: L("notarissen", "notaries", "notaires", "notarias", "notariusze", "notare"),
  advocaat: L("advocaten", "lawyers", "avocats", "abogados", "prawnicy", "anwaelte"),
};

export const rubricBySlug = (code: Locale, slug: string) =>
  RUBRICS.find((k) => RUBRIC_SLUG[k][code] === slug);
export const rubricPath = (code: Locale, r: Region, town: string, k: Rubric) =>
  `${townPath(code, r, town)}/${RUBRIC_SLUG[k][code]}`;

/** A guide page about one place: …/calpe/hotels/hotel-bahia (db/pms/098). */
export const placePath = (code: Locale, r: Region, town: string, k: Rubric, slug: string) =>
  `${rubricPath(code, r, town, k)}/${slug}`;

/** A town list is indexed once this many of its places have a page of their own. */
export const MIN_GUIDES = 3;

/** "Hotels in Calpe". Polish uses a dash: the town names do not decline. */
const TITLE: Record<Rubric, PerLocale> = {
  hotel: L("Hotels in", "Hotels in", "Hôtels à", "Hoteles en", "Hotele –", "Hotels in"),
  restaurant: L(
    "Restaurants in",
    "Restaurants in",
    "Restaurants à",
    "Restaurantes en",
    "Restauracje –",
    "Restaurants in",
  ),
  attractie: L(
    "Bezienswaardigheden in",
    "Things to do in",
    "À voir à",
    "Qué ver en",
    "Atrakcje –",
    "Sehenswürdigkeiten in",
  ),
  notaris: L(
    "Notarissen in",
    "Notaries in",
    "Notaires à",
    "Notarías en",
    "Notariusze –",
    "Notare in",
  ),
  advocaat: L("Advocaten in", "Lawyers in", "Avocats à", "Abogados en", "Prawnicy –", "Anwälte in"),
};
export const rubricTitle = (code: Locale, k: Rubric, town: string) => `${TITLE[k][code]} ${town}`;

type Words = {
  /** "Leven in Calpe" above the links on the town page. */
  living: (town: string) => string;
  lead: (n: number, town: string) => string;
  /** For notaries and lawyers: why it matters when buying. */
  legal: string;
  source: string;
  website: string;
  ourPage: string;
  phone: string;
  photo: string;
  back: (town: string) => string;
  others: string;
};

const NL: Words = {
  living: (t) => `Leven in ${t}`,
  lead: (n, t) =>
    `${n} adressen in en rond ${t}, met adres, telefoon en website. Een praktische lijst voor wie hier een woning zoekt of al woont.`,
  legal:
    "Koopt u een woning in Spanje? Laat het dossier altijd nakijken door een onafhankelijke advocaat; de notaris verlijdt de akte. Wij helpen u graag kiezen.",
  source:
    "Gegevens: OpenStreetMap (ODbL). Foto's: Wikimedia Commons, met maker en licentie. Geen betaalde vermelding.",
  website: "Website",
  ourPage: "Lees meer",
  phone: "Telefoon",
  photo: "Foto",
  back: (t) => `Terug naar ${t}`,
  others: "Ook in deze gemeente",
};
const W: Record<string, Words> = {
  nl: NL,
  en: {
    living: (t) => `Living in ${t}`,
    lead: (n, t) =>
      `${n} places in and around ${t}, with address, phone and website. A practical list for anyone looking for a home here or already living here.`,
    legal:
      "Buying a home in Spain? Always have an independent lawyer check the file; the notary signs the deed. We are happy to help you choose.",
    source:
      "Data: OpenStreetMap (ODbL). Photos: Wikimedia Commons, with author and licence. No paid listings.",
    website: "Website",
    ourPage: "Read more",
    phone: "Phone",
    photo: "Photo",
    back: (t) => `Back to ${t}`,
    others: "Also in this town",
  },
  fr: {
    living: (t) => `Vivre à ${t}`,
    lead: (n, t) =>
      `${n} adresses à ${t} et aux alentours, avec adresse, téléphone et site web. Une liste pratique pour qui cherche un logement ici ou y vit déjà.`,
    legal:
      "Vous achetez en Espagne ? Faites toujours vérifier le dossier par un avocat indépendant ; le notaire signe l'acte. Nous vous aidons volontiers à choisir.",
    source:
      "Données : OpenStreetMap (ODbL). Photos : Wikimedia Commons, avec auteur et licence. Aucune mention payée.",
    website: "Site web",
    ourPage: "En savoir plus",
    phone: "Téléphone",
    photo: "Photo",
    back: (t) => `Retour à ${t}`,
    others: "Aussi dans cette commune",
  },
  es: {
    living: (t) => `Vivir en ${t}`,
    lead: (n, t) =>
      `${n} direcciones en ${t} y alrededores, con dirección, teléfono y web. Una lista práctica para quien busca vivienda aquí o ya vive aquí.`,
    legal:
      "¿Compra una vivienda en España? Haga revisar siempre el expediente por un abogado independiente; el notario firma la escritura. Le ayudamos a elegir.",
    source:
      "Datos: OpenStreetMap (ODbL). Fotos: Wikimedia Commons, con autor y licencia. Sin menciones pagadas.",
    website: "Web",
    ourPage: "Leer más",
    phone: "Teléfono",
    photo: "Foto",
    back: (t) => `Volver a ${t}`,
    others: "También en este municipio",
  },
  pl: {
    living: (t) => `Życie – ${t}`,
    lead: (n, t) =>
      `${n} adresów – ${t} i okolice, z adresem, telefonem i stroną. Praktyczna lista dla szukających tu domu lub już tu mieszkających.`,
    legal:
      "Kupujesz dom w Hiszpanii? Zawsze zleć sprawdzenie dokumentów niezależnemu prawnikowi; notariusz podpisuje akt. Chętnie pomożemy wybrać.",
    source:
      "Dane: OpenStreetMap (ODbL). Zdjęcia: Wikimedia Commons, z autorem i licencją. Bez płatnych wpisów.",
    website: "Strona",
    ourPage: "Więcej",
    phone: "Telefon",
    photo: "Zdjęcie",
    back: (t) => `Wróć – ${t}`,
    others: "Również w tej gminie",
  },
  de: {
    living: (t) => `Leben in ${t}`,
    lead: (n, t) =>
      `${n} Adressen in und um ${t}, mit Adresse, Telefon und Website. Eine praktische Liste für alle, die hier eine Immobilie suchen oder schon hier wohnen.`,
    legal:
      "Sie kaufen in Spanien? Lassen Sie die Unterlagen immer von einem unabhängigen Anwalt prüfen; der Notar beurkundet den Kauf. Wir helfen Ihnen gern bei der Wahl.",
    source:
      "Daten: OpenStreetMap (ODbL). Fotos: Wikimedia Commons, mit Urheber und Lizenz. Keine bezahlten Einträge.",
    website: "Website",
    ourPage: "Mehr lesen",
    phone: "Telefon",
    photo: "Foto",
    back: (t) => `Zurück zu ${t}`,
    others: "Auch in dieser Gemeinde",
  },
};
export const rubricWords = (code: Locale): Words => W[code.split("-")[0] ?? "en"] ?? W["en"]!;
