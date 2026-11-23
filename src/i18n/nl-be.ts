import type { Dict } from "./en";
import { nl } from "./nl";

/**
 * Vlaams (België). Neemt het Nederlands over en past alleen de Vlaamse woordkeuze aan:
 * raadgever, gsm, bezoek inplannen, "Laat ons praten". Alles wat hier niet staat, komt uit nl.ts.
 */
export const nlBe: Dict = {
  ...nl,
  nav: { ...nl.nav, letsTalk: "Laat ons praten" },
  results: {
    ...nl.results,
    book: "Plan een bezoek",
    bookMessage: (title, ref) => `Ik wil graag een bezoek inplannen voor “${title}” (ref. ${ref}).`,
    advisorText:
      "Niet elke woning die we verkopen staat op de website. Laat je wensenlijst achter en een raadgever komt binnen twee werkdagen terug met een shortlist.",
    advisorCta: "Laat een raadgever zoeken",
  },
  journal: {
    ...nl.journal,
    all: "Alle artikels",
    seeAll: "Bekijk alle artikels",
    ctaText: "Een raadgever die beide markten kent, helpt je vrijblijvend op weg.",
  },
  detail: {
    ...nl.detail,
    viewingMessage: "Ik wil graag meer weten over deze woning en een bezoek inplannen.",
  },
  talk: {
    ...nl.talk,
    titleA: "Laat ons",
    titleB: "praten",
    lead: "Vertel ons wat je in gedachten hebt. Een raadgever die beide markten kent, neemt binnen één werkdag contact met je op, in het Nederlands, Frans of Engels.",
    phone: "Gsm",
    errPhone: "Vul je gsm-nummer in (minstens 8 cijfers).",
    thanks: "Bedankt. Een raadgever neemt binnen één werkdag contact met je op.",
  },
};
