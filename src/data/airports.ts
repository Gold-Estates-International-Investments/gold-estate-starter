/**
 * Departure airports for the departure board on the homepage (src/lib/airport.ts).
 * Country from the site language: nl-be / fr-be → Belgium, nl → Netherlands, fr → France,
 * de → Germany, pl → Poland, en → United Kingdom, es → Spain. Per country the largest airport
 * first. Which routes are direct and how long they take is in the database (flight_routes,
 * PMS → Instellingen), not here.
 */
import type { Locale } from "@/i18n/locales";

export type AirportCountry = "BE" | "NL" | "FR" | "DE" | "PL" | "GB" | "ES";

export interface Airport {
  code: string;
  country: AirportCountry;
  /** Name per language (nominative); en is the fallback. */
  name: { en: string; nl?: string; fr?: string; de?: string; es?: string; pl?: string };
  /** Polish title "Odloty z …" needs the genitive. */
  plFrom?: string;
}

const a = (
  code: string,
  country: AirportCountry,
  name: Airport["name"],
  plFrom?: string,
): Airport => ({ code, country, name, ...(plFrom ? { plFrom } : {}) });

export const AIRPORTS: Airport[] = [
  // Belgium
  a(
    "BRU",
    "BE",
    {
      en: "Brussels",
      nl: "Brussel",
      fr: "Bruxelles",
      de: "Brüssel",
      es: "Bruselas",
      pl: "Bruksela",
    },
    "Brukseli",
  ),
  a("CRL", "BE", { en: "Charleroi" }, "Charleroi"),
  a(
    "ANR",
    "BE",
    {
      en: "Antwerp",
      nl: "Antwerpen",
      fr: "Anvers",
      de: "Antwerpen",
      es: "Amberes",
      pl: "Antwerpia",
    },
    "Antwerpii",
  ),
  a("LGG", "BE", { en: "Liège", nl: "Luik", de: "Lüttich", es: "Lieja" }, "Liège"),
  a(
    "OST",
    "BE",
    { en: "Ostend", nl: "Oostende", fr: "Ostende", de: "Ostende", es: "Ostende", pl: "Ostenda" },
    "Ostendy",
  ),
  // Netherlands
  a("AMS", "NL", { en: "Amsterdam" }, "Amsterdamu"),
  a("EIN", "NL", { en: "Eindhoven" }, "Eindhoven"),
  a("RTM", "NL", { en: "Rotterdam" }, "Rotterdamu"),
  a("MST", "NL", { en: "Maastricht" }, "Maastricht"),
  a("GRQ", "NL", { en: "Groningen" }, "Groningen"),
  // France
  a(
    "CDG",
    "FR",
    { en: "Paris-Charles de Gaulle", es: "París-Charles de Gaulle", pl: "Paryż-Charles de Gaulle" },
    "Paryża-Charles de Gaulle",
  ),
  a("ORY", "FR", { en: "Paris-Orly", es: "París-Orly", pl: "Paryż-Orly" }, "Paryża-Orly"),
  a("LYS", "FR", { en: "Lyon", es: "Lyon", pl: "Lyon" }, "Lyonu"),
  a("NCE", "FR", { en: "Nice", de: "Nizza", es: "Niza", pl: "Nicea" }, "Nicei"),
  a("MRS", "FR", { en: "Marseille", es: "Marsella", pl: "Marsylia" }, "Marsylii"),
  a("LIL", "FR", { en: "Lille", nl: "Rijsel" }, "Lille"),
  // Germany
  a("FRA", "DE", { en: "Frankfurt", fr: "Francfort", es: "Fráncfort" }, "Frankfurtu"),
  a("DUS", "DE", { en: "Düsseldorf" }, "Düsseldorfu"),
  a(
    "MUC",
    "DE",
    { en: "Munich", nl: "München", de: "München", es: "Múnich", pl: "Monachium" },
    "Monachium",
  ),
  a(
    "CGN",
    "DE",
    { en: "Cologne", nl: "Keulen", de: "Köln", es: "Colonia", pl: "Kolonia" },
    "Kolonii",
  ),
  a("BER", "DE", { en: "Berlin", nl: "Berlijn", es: "Berlín" }, "Berlina"),
  a("HAM", "DE", { en: "Hamburg", fr: "Hambourg", es: "Hamburgo" }, "Hamburga"),
  // Poland
  a(
    "WAW",
    "PL",
    {
      en: "Warsaw",
      nl: "Warschau",
      fr: "Varsovie",
      de: "Warschau",
      es: "Varsovia",
      pl: "Warszawa",
    },
    "Warszawy",
  ),
  a(
    "KRK",
    "PL",
    { en: "Kraków", nl: "Krakau", fr: "Cracovie", de: "Krakau", es: "Cracovia" },
    "Krakowa",
  ),
  a("KTW", "PL", { en: "Katowice", de: "Kattowitz" }, "Katowic"),
  a("GDN", "PL", { en: "Gdańsk", de: "Danzig" }, "Gdańska"),
  a("WRO", "PL", { en: "Wrocław", de: "Breslau" }, "Wrocławia"),
  // United Kingdom
  a(
    "LHR",
    "GB",
    {
      en: "London Heathrow",
      nl: "Londen Heathrow",
      fr: "Londres Heathrow",
      de: "London Heathrow",
      es: "Londres Heathrow",
      pl: "Londyn Heathrow",
    },
    "Londynu Heathrow",
  ),
  a(
    "LGW",
    "GB",
    {
      en: "London Gatwick",
      nl: "Londen Gatwick",
      fr: "Londres Gatwick",
      de: "London Gatwick",
      es: "Londres Gatwick",
      pl: "Londyn Gatwick",
    },
    "Londynu Gatwick",
  ),
  a(
    "STN",
    "GB",
    {
      en: "London Stansted",
      nl: "Londen Stansted",
      fr: "Londres Stansted",
      de: "London Stansted",
      es: "Londres Stansted",
      pl: "Londyn Stansted",
    },
    "Londynu Stansted",
  ),
  a("MAN", "GB", { en: "Manchester" }, "Manchesteru"),
  a("BHX", "GB", { en: "Birmingham" }, "Birmingham"),
  a("BRS", "GB", { en: "Bristol" }, "Bristolu"),
  a(
    "EDI",
    "GB",
    {
      en: "Edinburgh",
      nl: "Edinburgh",
      fr: "Édimbourg",
      de: "Edinburgh",
      es: "Edimburgo",
      pl: "Edynburg",
    },
    "Edynburga",
  ),
  // Spain
  a("MAD", "ES", { en: "Madrid", pl: "Madryt" }, "Madrytu"),
  a("BCN", "ES", { en: "Barcelona", pl: "Barcelona" }, "Barcelony"),
];

/** Destinations on the board (arrival airports). */
export const DESTINATIONS = ["AGP", "ALC", "RMU", "LEI", "TFS", "DXB"] as const;
export type Destination = (typeof DESTINATIONS)[number];

export const COUNTRY_ORDER: AirportCountry[] = ["BE", "NL", "FR", "DE", "PL", "GB", "ES"];

/** Country of the site language (the flag the visitor chose). */
export function countryForLocale(code: Locale): AirportCountry {
  switch (code) {
    case "nl-be":
    case "fr-be":
      return "BE";
    case "nl":
      return "NL";
    case "fr":
      return "FR";
    case "de":
      return "DE";
    case "pl":
      return "PL";
    case "es":
      return "ES";
    default:
      return "GB";
  }
}

export const airportByCode = (code: string | null | undefined) =>
  AIRPORTS.find((x) => x.code === code?.toUpperCase());

export const airportsOf = (country: AirportCountry) =>
  AIRPORTS.filter((x) => x.country === country);

const lang = (code: Locale) =>
  (code.startsWith("nl") ? "nl" : code.startsWith("fr") ? "fr" : code) as
    "nl" | "fr" | "de" | "es" | "pl" | "en";

/** Name in the page language (menus). */
export function airportName(x: Airport, code: Locale): string {
  const l = lang(code);
  return (l !== "en" ? x.name[l] : undefined) ?? x.name.en;
}

/** Name as used after "from" in the title (Polish genitive). */
export function airportNameFrom(x: Airport, code: Locale): string {
  return lang(code) === "pl" ? (x.plFrom ?? airportName(x, code)) : airportName(x, code);
}

/** Routes per departure airport: direct + block minutes, or with a connection (null). */
export type FlightTable = Record<
  string,
  Partial<Record<Destination, { direct: boolean; minutes: number | null }>>
>;

/** Airports of a country with at least one direct flight to our destinations (largest first). */
export function airportsWithFlights(country: AirportCountry, table: FlightTable): Airport[] {
  return airportsOf(country).filter((x) =>
    Object.values(table[x.code] ?? {}).some((r) => r?.direct),
  );
}
