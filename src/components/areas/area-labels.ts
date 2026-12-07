/**
 * Headings and labels of the market block and the editorial blocks of a town page
 * (area-page.tsx), per language. Kept apart from the big dictionaries: only these pages use them.
 */
import type { Locale } from "@/i18n";

type Kind = "apartment" | "penthouse" | "bungalow" | "townhouse" | "villa";

export interface AreaLabels {
  marketTitle: (name: string) => string;
  marketLead: (n: number, name: string) => string;
  marketNote: string;
  kind: string;
  homes: string;
  median: string;
  from: string;
  perM2: string;
  all: string;
  kinds: Record<Kind, string>;
  seaView: string;
  beach: string;
  pool: string;
  newBuild: string;
  resale: string;
  location: (name: string) => string;
  access: string;
  advantages: (name: string) => string;
  watchouts: string;
  suited: string;
  notSuited: string;
  faq: (name: string) => string;
  /** schema.org text: "62 homes for sale; median price €395,000 …". */
  summary: (n: number, median: string | null, m2: string | null) => string;
}

const nl: AreaLabels = {
  marketTitle: (name) => `De markt in ${name}`,
  marketLead: (n, name) =>
    `Wat ${n} woningen die nu te koop staan in ${name} vertellen over prijzen en aanbod.`,
  marketNote:
    "Bron: ons actuele aanbod, dagelijks bijgewerkt. De mediaan is de middelste prijs: de helft van de woningen kost minder, de helft meer.",
  kind: "Soort woning",
  homes: "Woningen",
  median: "Mediaanprijs",
  from: "Vanaf",
  perM2: "Per m²",
  all: "Alle woningen",
  kinds: {
    apartment: "Appartementen",
    penthouse: "Penthouses",
    bungalow: "Bungalows",
    townhouse: "Rijwoningen",
    villa: "Villa's",
  },
  seaView: "met zeezicht",
  beach: "op max. 1 km van het strand",
  pool: "met zwembad",
  newBuild: "nieuwbouw",
  resale: "herverkoop",
  location: (name) => `Ligging en sfeer in ${name}`,
  access: "Bereikbaarheid",
  advantages: (name) => `Waarom kopers kiezen voor ${name}`,
  watchouts: "Goed om te weten",
  suited: "Ideaal voor",
  notSuited: "Minder geschikt voor",
  faq: (name) => `Veelgestelde vragen over ${name}`,
  summary: (n, median, m2) =>
    [
      `${n} woningen te koop`,
      median ? `mediaanprijs ${median}` : null,
      m2 ? `mediaan ${m2} per m²` : null,
    ]
      .filter(Boolean)
      .join("; ") + ".",
};

const nlBe: AreaLabels = { ...nl };

const en: AreaLabels = {
  marketTitle: (name) => `The market in ${name}`,
  marketLead: (n, name) =>
    `What the ${n} homes for sale in ${name} right now tell you about prices and choice.`,
  marketNote:
    "Source: our current listings, updated daily. The median is the middle price: half of the homes cost less, half cost more.",
  kind: "Kind of home",
  homes: "Homes",
  median: "Median price",
  from: "From",
  perM2: "Per m²",
  all: "All homes",
  kinds: {
    apartment: "Apartments",
    penthouse: "Penthouses",
    bungalow: "Bungalows",
    townhouse: "Townhouses",
    villa: "Villas",
  },
  seaView: "with sea views",
  beach: "within 1 km of the beach",
  pool: "with a pool",
  newBuild: "new build",
  resale: "resale",
  location: (name) => `Location and atmosphere in ${name}`,
  access: "Getting there",
  advantages: (name) => `Why buyers choose ${name}`,
  watchouts: "Good to know",
  suited: "Ideal for",
  notSuited: "Less suited to",
  faq: (name) => `Frequently asked questions about ${name}`,
  summary: (n, median, m2) =>
    [
      `${n} homes for sale`,
      median ? `median price ${median}` : null,
      m2 ? `median ${m2} per m²` : null,
    ]
      .filter(Boolean)
      .join("; ") + ".",
};

const fr: AreaLabels = {
  marketTitle: (name) => `Le marché à ${name}`,
  marketLead: (n, name) =>
    `Ce que les ${n} biens actuellement en vente à ${name} disent des prix et de l'offre.`,
  marketNote:
    "Source : notre offre actuelle, mise à jour chaque jour. La médiane est le prix du milieu : la moitié des biens coûte moins, l'autre moitié plus.",
  kind: "Type de bien",
  homes: "Biens",
  median: "Prix médian",
  from: "À partir de",
  perM2: "Par m²",
  all: "Tous les biens",
  kinds: {
    apartment: "Appartements",
    penthouse: "Penthouses",
    bungalow: "Bungalows",
    townhouse: "Maisons mitoyennes",
    villa: "Villas",
  },
  seaView: "avec vue sur la mer",
  beach: "à 1 km maximum de la plage",
  pool: "avec piscine",
  newBuild: "neuf",
  resale: "revente",
  location: (name) => `Situation et ambiance à ${name}`,
  access: "Accès",
  advantages: (name) => `Pourquoi les acheteurs choisissent ${name}`,
  watchouts: "Bon à savoir",
  suited: "Idéal pour",
  notSuited: "Moins adapté à",
  faq: (name) => `Questions fréquentes sur ${name}`,
  summary: (n, median, m2) =>
    [
      `${n} biens à vendre`,
      median ? `prix médian ${median}` : null,
      m2 ? `médiane ${m2} par m²` : null,
    ]
      .filter(Boolean)
      .join(" ; ") + ".",
};

const es: AreaLabels = {
  marketTitle: (name) => `El mercado en ${name}`,
  marketLead: (n, name) =>
    `Lo que dicen las ${n} viviendas en venta ahora en ${name} sobre precios y oferta.`,
  marketNote:
    "Fuente: nuestra oferta actual, actualizada a diario. La mediana es el precio central: la mitad de las viviendas cuesta menos y la otra mitad más.",
  kind: "Tipo de vivienda",
  homes: "Viviendas",
  median: "Precio mediano",
  from: "Desde",
  perM2: "Por m²",
  all: "Todas las viviendas",
  kinds: {
    apartment: "Apartamentos",
    penthouse: "Áticos",
    bungalow: "Bungalows",
    townhouse: "Adosados",
    villa: "Villas",
  },
  seaView: "con vistas al mar",
  beach: "a 1 km o menos de la playa",
  pool: "con piscina",
  newBuild: "obra nueva",
  resale: "reventa",
  location: (name) => `Ubicación y ambiente en ${name}`,
  access: "Cómo llegar",
  advantages: (name) => `Por qué los compradores eligen ${name}`,
  watchouts: "Conviene saber",
  suited: "Ideal para",
  notSuited: "Menos indicado para",
  faq: (name) => `Preguntas frecuentes sobre ${name}`,
  summary: (n, median, m2) =>
    [
      `${n} viviendas en venta`,
      median ? `precio mediano ${median}` : null,
      m2 ? `mediana ${m2} por m²` : null,
    ]
      .filter(Boolean)
      .join("; ") + ".",
};

const de: AreaLabels = {
  marketTitle: (name) => `Der Markt in ${name}`,
  marketLead: (n, name) =>
    `Was die ${n} Immobilien, die derzeit in ${name} zum Verkauf stehen, über Preise und Angebot verraten.`,
  marketNote:
    "Quelle: unser aktuelles Angebot, täglich aktualisiert. Der Median ist der mittlere Preis: Die Hälfte der Immobilien kostet weniger, die andere Hälfte mehr.",
  kind: "Art der Immobilie",
  homes: "Immobilien",
  median: "Medianpreis",
  from: "Ab",
  perM2: "Pro m²",
  all: "Alle Immobilien",
  kinds: {
    apartment: "Wohnungen",
    penthouse: "Penthäuser",
    bungalow: "Bungalows",
    townhouse: "Reihenhäuser",
    villa: "Villen",
  },
  seaView: "mit Meerblick",
  beach: "höchstens 1 km vom Strand",
  pool: "mit Pool",
  newBuild: "Neubau",
  resale: "Wiederverkauf",
  location: (name) => `Lage und Atmosphäre in ${name}`,
  access: "Anreise",
  advantages: (name) => `Warum sich Käufer für ${name} entscheiden`,
  watchouts: "Gut zu wissen",
  suited: "Ideal für",
  notSuited: "Weniger geeignet für",
  faq: (name) => `Häufige Fragen zu ${name}`,
  summary: (n, median, m2) =>
    [
      `${n} Immobilien zu verkaufen`,
      median ? `Medianpreis ${median}` : null,
      m2 ? `Median ${m2} pro m²` : null,
    ]
      .filter(Boolean)
      .join("; ") + ".",
};

const pl: AreaLabels = {
  marketTitle: (name) => `Rynek nieruchomości: ${name}`,
  marketLead: (n, name) =>
    `Ceny i oferta na podstawie ${n} nieruchomości, które są obecnie na sprzedaż (${name}).`,
  marketNote:
    "Źródło: nasza aktualna oferta, aktualizowana codziennie. Mediana to cena środkowa: połowa nieruchomości kosztuje mniej, połowa więcej.",
  kind: "Rodzaj nieruchomości",
  homes: "Nieruchomości",
  median: "Cena mediana",
  from: "Od",
  perM2: "Za m²",
  all: "Wszystkie nieruchomości",
  kinds: {
    apartment: "Apartamenty",
    penthouse: "Penthouse'y",
    bungalow: "Bungalowy",
    townhouse: "Domy szeregowe",
    villa: "Wille",
  },
  seaView: "z widokiem na morze",
  beach: "do 1 km od plaży",
  pool: "z basenem",
  newBuild: "nowe",
  resale: "z rynku wtórnego",
  location: (name) => `Położenie i atmosfera: ${name}`,
  access: "Dojazd",
  advantages: (name) => `Dlaczego kupujący wybierają ${name}`,
  watchouts: "Warto wiedzieć",
  suited: "Idealne dla",
  notSuited: "Mniej odpowiednie dla",
  faq: (name) => `Najczęstsze pytania: ${name}`,
  summary: (n, median, m2) =>
    [
      `${n} nieruchomości na sprzedaż`,
      median ? `cena mediana ${median}` : null,
      m2 ? `mediana ${m2} za m²` : null,
    ]
      .filter(Boolean)
      .join("; ") + ".",
};

export const AREA_LABELS: Record<Locale, AreaLabels> = {
  nl,
  "nl-be": nlBe,
  en,
  fr,
  "fr-be": fr,
  es,
  de,
  pl,
};
