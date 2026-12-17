import type { SocialStyle } from "@/components/pms/campaign-video";

/**
 * The Meta ads of a questionnaire campaign, as Bruno approves them before they go live: one ad
 * set per social style, each with 10 videos (the variants of campaignPreview), 5 texts,
 * 5 headlines, 5 descriptions and 5 buttons (his fixed set-up, 17 dec 2026). Figures come from
 * gold-estates.com on the date in `asOf`.
 */
export interface StyleAds {
  texts: string[];
  headlines: string[];
  descriptions: string[];
}

export interface CampaignAds {
  slug: string;
  campaign: string;
  asOf: string;
  budgetPerDay: number;
  countries: string[];
  styles: Record<SocialStyle, StyleAds>;
}

/** Meta button types and how Facebook shows them in Dutch. */
export const CTAS: { type: string; nl: string }[] = [
  { type: "SIGN_UP", nl: "Inschrijven" },
  { type: "APPLY_NOW", nl: "Nu aanvragen" },
  { type: "LEARN_MORE", nl: "Meer info" },
  { type: "GET_QUOTE", nl: "Offerte aanvragen" },
  // SEE_DETAILS is refused by Meta for lead objectives in dynamic creative.
  { type: "CONTACT_US", nl: "Contact opnemen" },
];

/** Every text ends with this line. */
export const PRICE_NOTE = "Prijzen zonder belastingen en aankoopkosten.";

export const CAMPAIGN_ADS: CampaignAds[] = [
  {
    slug: "costa-blanca-noord",
    campaign: "[PMS] CAMP/48 - Nieuwbouw - Costa Blanca Noord - Vragenlijst - 17 dec 2026",
    asOf: "17 dec 2026",
    budgetPerDay: 50,
    countries: ["België", "Nederland"],
    styles: {
      pioneer: {
        texts: [
          "🏠 +++NIEUW+++ 465 nieuwbouwwoningen aan de Costa Blanca Noord. ❤️ Wij kozen er 4 voor jou.\n\nVan een terras met zeezicht in Calpe tot een villa met zwembad in Finestrat. In de video zie je per woning de vanafprijs, één echt pluspunt en één ding dat goed is om te weten.\n\n✅ Instap: Calpe, vanaf €240.000\n✅ Middenklasse: Benidorm, vanaf €372.450\n✅ Hogere klasse: Benitachell, vanaf €1.865.000\n✅ Top van de kust: Finestrat, vanaf €2.600.000\n\n👉 Welke past bij jou? Doe de gratis check: 8 korte vragen en je ziet meteen welke woningen passen.\n\nBron: gold-estates.com, 17 dec 2026.",
          "🏠 +++NIEUW+++ Zon, zee en een nieuwe woning aan de Costa Blanca Noord? ❤️ Ontdek in 1 minuut wat bij je past.\n\nFinestrat, Calpe, Villajoyosa, Altea, Jávea: de mooiste plekken van de kust, met 465 nieuwbouwwoningen in ons aanbod.\n\n🚨 Zeezicht, zwembad of dicht bij het strand: jij kiest\n🚨 Van appartement tot villa\n🚨 Je vaste adviseur helpt je verder via WhatsApp\n\n👉 Doe de gratis check: 8 klikvragen, en je ziet meteen hoeveel woningen passen.",
          "🏠 +++NIEUW+++ Je eigen plek aan de Middellandse Zee begint met één klik. ❤️\n\nWij bekeken alle 465 nieuwbouwwoningen aan de Costa Blanca Noord. Beantwoord 8 korte vragen over budget, type en ligging, en je ziet welke woningen écht bij jou passen.\n\n✅ Gratis en vrijblijvend\n✅ Resultaat meteen op je scherm\n✅ Persoonlijke opvolging door je vaste adviseur\n\n👉 Start de check en ontdek je match.",
          "🏠 +++NIEUW+++ Wie vroeg kijkt, heeft het meest te kiezen. ❤️\n\nNieuwbouw gaat vaak per fase in verkoop. Ontdek nu welke van onze 465 woningen aan de Costa Blanca Noord bij jou passen.\n\n🚨 Finestrat: 173 woningen\n🚨 Calpe: 103 woningen\n🚨 Villajoyosa: 93 woningen\n\n👉 Doe de gratis check: 8 vragen, meteen resultaat.\n\nAantallen: gold-estates.com, 17 dec 2026.",
          "🏠 +++NIEUW+++ Droom je van een terras met zeezicht? ❤️ Wij tonen je welke woningen passen.\n\nVan een appartement in Calpe vanaf €240.000 tot een villa in Finestrat vanaf €2.600.000: aan de Costa Blanca Noord is er voor elk plan iets. Tweede verblijf, investering of allebei.\n\n👉 8 korte vragen, gratis, en je ziet meteen je selectie. Daarna helpt je vaste adviseur je verder.",
        ],
        headlines: [
          "Welke woning aan zee past bij jou?",
          "Nieuwbouw Costa Blanca Noord",
          "📍Costa Blanca Noord: 465 woningen",
          "Ontdek je match in 1 minuut",
          "Van Calpe tot Finestrat",
        ],
        descriptions: [
          "Gratis check: 8 vragen",
          "Meteen je match",
          "Vanaf €240.000",
          "Gratis en vrijblijvend",
          "Doe de check",
        ],
      },
      driver: {
        texts: [
          "🏠 +++RESULTAAT+++ Geen eindeloos scrollen. ✅ In 1 minuut zie je welke woningen passen.\n\n465 nieuwbouwwoningen aan de Costa Blanca Noord. 8 vragen over budget, type, slaapkamers en ligging. Jij krijgt meteen je selectie.\n\n✅ Instap: vanaf €240.000 (Calpe)\n✅ Top: vanaf €2.600.000 (Finestrat)\n\n👉 Doe de check. Jij beslist wat je ermee doet.",
          "🏠 +++RESULTAAT+++ Jij bepaalt budget en ligging. Wij filteren. 📋\n\nKies je budget, type woning, aantal slaapkamers en wat je wilt: zeezicht, golf of dicht bij het strand. Je ziet direct welke van onze 465 woningen aan de Costa Blanca Noord overblijven.\n\n👉 8 vragen. Gratis. Meteen resultaat.",
          "🏠 +++RESULTAAT+++ Kopen aan de Costa Blanca Noord? Begin bij de juiste shortlist. ✅\n\nWij selecteren uit 465 nieuwbouwwoningen wat binnen jouw budget en wensen valt. Daarna één vaste adviseur en één aanspreekpunt.\n\n🚨 Geen verplichtingen\n🚨 Directe selectie op je scherm\n🚨 Opvolging via WhatsApp, op jouw tempo\n\n👉 Start de check.",
          "🏠 +++RESULTAAT+++ 4 woningen, 4 budgetten, 1 minuut. 🎯\n\nCalpe vanaf €240.000. Benidorm vanaf €372.450. Benitachell vanaf €1.865.000. Finestrat vanaf €2.600.000.\n\nWil je weten welke van de 465 woningen aan de Costa Blanca Noord in jouw budget passen? Beantwoord 8 vragen en je hebt je selectie.\n\n👉 Doe de gratis check.\n\nBron: gold-estates.com, 17 dec 2026.",
          "🏠 +++RESULTAAT+++ Weet wat je kunt kopen voor je naar Spanje vliegt. ✈️\n\nMet 8 korte vragen zie je welke nieuwbouw aan de Costa Blanca Noord past bij je budget en plannen. Zo plan je een bezoek alleen voor de woningen die ertoe doen.\n\n✅ 465 woningen in ons aanbod\n✅ Van appartement tot villa\n✅ Eén vaste adviseur\n\n👉 Doe de check.",
        ],
        headlines: [
          "Jouw selectie in 1 minuut",
          "465 woningen, gefilterd op jou",
          "Costa Blanca Noord: jouw shortlist",
          "Budget kiezen, resultaat zien",
          "Nieuwbouw vanaf €240.000",
        ],
        descriptions: [
          "8 vragen, meteen resultaat",
          "Vanaf €240.000",
          "Gratis, geen verplichtingen",
          "Jouw shortlist in 1 minuut",
          "Start nu",
        ],
      },
      harmonizer: {
        texts: [
          "🏠 +++SAMEN+++ Rustig ontdekken wat bij je past, zonder druk. 🤝\n\nEen woning aan de Costa Blanca Noord kies je niet op één avond. Beantwoord 8 eenvoudige vragen en je ziet welke van onze 465 nieuwbouwwoningen passen bij jou en je gezin.\n\n✅ Gratis en vrijblijvend\n✅ Je vaste adviseur denkt met je mee\n✅ Vragen stellen kan altijd via WhatsApp\n\n👉 Doe de check, op je eigen tempo.",
          "🏠 +++SAMEN+++ Een tweede thuis aan zee, met iemand die je de weg wijst. 🤝\n\nGold Estates | International Investments begeleidt Belgische en Nederlandse kopers bij nieuwbouw in Spanje. Na de check krijg je één vaste adviseur die je in je eigen taal helpt.\n\n👉 8 korte vragen, en je ziet welke woningen aan de Costa Blanca Noord bij je passen.",
          "🏠 +++SAMEN+++ Samen genieten van zon, zee en rust aan de Costa Blanca Noord. ☀️\n\nAltea, Calpe, Moraira, Jávea: rustige dorpen, gezellige pleintjes en de zee om de hoek. In ons aanbod staan 465 nieuwbouwwoningen in de regio.\n\n✅ Appartementen met terras\n✅ Villa’s met eigen zwembad\n✅ Woningen dicht bij het strand\n\n👉 Ontdek met 8 vragen welke bij jullie passen.",
          "🏠 +++SAMEN+++ Twijfel je nog? Dat is normaal. 🤝\n\nDaarom begin je bij ons niet met een verkoopgesprek, maar met 8 eenvoudige vragen. Je ziet welke nieuwbouwwoningen aan de Costa Blanca Noord passen, en jij beslist of je daarna met je adviseur praat.\n\n👉 Doe de gratis check. Afspraak is afspraak.",
          "🏠 +++SAMEN+++ Een plek waar de kinderen en kleinkinderen graag komen. ❤️\n\nAan de Costa Blanca Noord vind je nieuwbouw met zwembad, terras en zeezicht, dicht bij het strand en de luchthaven van Alicante. Wij tonen je welke woningen bij jullie plannen passen.\n\n👉 8 korte vragen, gratis en vrijblijvend. Daarna helpt je vaste adviseur je rustig verder.",
        ],
        headlines: [
          "Rustig ontdekken wat bij je past",
          "Je vaste adviseur helpt je",
          "Samen zoeken aan zee",
          "Nieuwbouw Costa Blanca Noord",
          "Zonder druk, op je eigen tempo",
        ],
        descriptions: [
          "Gratis en vrijblijvend",
          "Op je eigen tempo",
          "Met je vaste adviseur",
          "Vragen? Via WhatsApp",
          "8 eenvoudige vragen",
        ],
      },
      analyst: {
        texts: [
          "🏠 +++ZEKERHEID+++ Eerst vergelijken, dan beslissen. 📊\n\n465 nieuwbouwwoningen aan de Costa Blanca Noord in ons aanbod. Wij legden er 4 naast elkaar:\n\n✅ Calpe: 2 slpk, 66 m², vanaf €240.000\n✅ Benidorm: 2 slpk, 98 m², vanaf €372.450\n✅ Benitachell: 3 slpk, 414 m², vanaf €1.865.000\n✅ Finestrat: 5 slpk, 365 m², vanaf €2.600.000\n\n👉 Met 8 vragen filter je zelf op budget, type, slaapkamers en ligging.\n\nBron: gold-estates.com, 17 dec 2026. Onder voorbehoud.",
          "🏠 +++ZEKERHEID+++ Weet waar het aanbod zit voor je kiest. 📍\n\nVan de 465 nieuwbouwwoningen aan de Costa Blanca Noord in ons aanbod liggen er 173 in Finestrat, 103 in Calpe en 93 in Villajoyosa (gold-estates.com, 17 dec 2026).\n\nDe check toont per antwoord hoeveel woningen overblijven. Zo zie je zwart op wit wat binnen je budget valt.\n\n👉 Doe de check: 8 vragen, gratis.",
          "🏠 +++ZEKERHEID+++ Bij elke woning: één pluspunt én één ding om te weten. 🔍\n\nIn onze video zie je niet alleen de vanafprijs, maar ook wat je moet weten, zoals de oppervlakte. Zo vergelijk je eerlijk.\n\n👉 Beantwoord 8 vragen en zie welke woningen aan de Costa Blanca Noord aan jouw criteria voldoen.\n\nBelastingen en aankoopkosten komen bovenop de prijs: laat je daarover adviseren door notaris of boekhouder.",
          "🏠 +++ZEKERHEID+++ Nieuwbouw aan de Costa Blanca Noord, met de cijfers erbij. 📋\n\n✅ Prijs per woning\n✅ Aantal slaapkamers en woonoppervlakte\n✅ Ligging: zeezicht, golf, strand\n✅ Aantal passende woningen, live uit ons aanbod\n\n👉 8 korte vragen, en je ziet je selectie meteen. Je vaste adviseur bezorgt je daarna de details per project.",
          "🏠 +++ZEKERHEID+++ Investeren, tweede verblijf of allebei? Begin met de juiste vergelijking. ⚖️\n\nDe check vraagt naar je doel, budget en wensen en toont welke van onze 465 nieuwbouwwoningen aan de Costa Blanca Noord passen. Geen beloftes over rendement, wel een duidelijk overzicht.\n\n👉 Doe de gratis check.\n\nBron: gold-estates.com, 17 dec 2026.",
        ],
        headlines: [
          "Vergelijk 465 nieuwbouwwoningen",
          "Costa Blanca Noord in cijfers",
          "Van €240.000 tot €2,6 miljoen",
          "Filter op budget en ligging",
          "📍Costa Blanca Noord: vergelijk",
        ],
        descriptions: [
          "Prijzen zonder taksen en kosten",
          "Bron: gold-estates.com",
          "Live aantallen per gemeente",
          "8 vragen, gratis",
          "Vanaf €240.000",
        ],
      },
    },
  },
];

export const campaignAds = (slug: string) => CAMPAIGN_ADS.find((c) => c.slug === slug);

/** Ad set name in Meta, as in Bruno's account ("[PMS] PIONEER - …"). */
export const adSetName = (style: SocialStyle, region: string, asOf: string) =>
  `[PMS] ${style.toUpperCase()} - ${region} - ${asOf}`;
