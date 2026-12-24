/**
 * Campaign landing page of the Pure Sea penthouse 3.07 in Villajoyosa
 * (/nl-be/lp/pure-sea-penthouse, /en/lp/pure-sea-penthouse). Every fact comes from the dossier
 * (the brochures, see media() below); the photos are real, not visualisations.
 */
import type { SocialStyle } from "@/components/pms/campaign-video";

export const PURE_SEA_SLUG = "pure-sea-penthouse";
/** Starts with "vragenlijst": the server then also sends the Lead to Meta (lead.functions.ts). */
export const PURE_SEA_FORM = "vragenlijst-pure-sea";
/** A buyer with more to spend: a Pure Sea lead who can also be shown larger villas. */
export const PURE_SEA_FORM_HIGHER = "vragenlijst-pure-sea-hoger-budget";
/** Visitors of the page with a lower budget: an ordinary lead, clearly marked (src/lib/forms.ts). */
export const PURE_SEA_FORM_OTHER = "vragenlijst-pure-sea-ander-budget";
export const PURE_SEA_REF = "GE_PEN_ALICA_I7383";
export const PURE_SEA_PRICE = 2_200_000;

export type PureSeaLang = "nl" | "en";

/** The photos and brochures come from the media library: AI Studio takes over no binary files. */
const media = (file: string) => `https://files.leadconnectorhq.com/file/${file}`;
export const PURE_SEA_IMG = {
  hero: media("6b2d09cf68321c455a65b6cb/pure-sea-307-lp-hero.webp"),
  heroMobile: media("6b2d09cf39728eea0475c4e1/pure-sea-307-lp-hero-m.webp"),
  suite: media("6b2d09d0666e5342579f8ec0/pure-sea-307-lp-suite.webp"),
  keuken: media("6b2d09cf39728eea0475c4f1/pure-sea-307-lp-keuken.webp"),
  strand: media("6b2d09d06ba147edf93df045/pure-sea-307-lp-strand.webp"),
  terras: media("6b2d09d07a4d74967399f212/pure-sea-307-lp-terras.webp"),
  sauna: media("6b2d09d064d9377c053b921c/pure-sea-307-lp-sauna.webp"),
  solarium: media("6b2d09d049195ed203c8540a/pure-sea-307-lp-solarium.webp"),
  living: media("6b2d09cf64d9377c053b9203/pure-sea-307-lp-living.webp"),
  bad: media("6b2d09cf6ba147edf93deff5/pure-sea-307-lp-bad.webp"),
  eethoek: media("6b2d09cf6ba147edf93df000/pure-sea-307-lp-eethoek.webp"),
  dressing: media("6b2d09cf0d9ed86d4bfc885d/pure-sea-307-lp-dressing.webp"),
  douche: media("6b2d09cf49195ed203c853f2/pure-sea-307-lp-douche.webp"),
  gastenbad: media("6b2d09cf7a4d74967399f1da/pure-sea-307-lp-gastenbad.webp"),
  zwembad: media("6b2d09d064d9377c053b9251/pure-sea-307-lp-zwembad.webp"),
  og: media("6b2d09cf2af8f74da2ebcefe/pure-sea-307-lp-og.jpg"),
};
const LIVING = { src: "/img/pure-sea/plan-woonniveau.webp", w: 1140, h: 1303 };
const UPPER = { src: "/img/pure-sea/plan-bovenniveau.webp", w: 1110, h: 1040 };

/** One day in the penthouse: the photo, the room on the plan (in %) and the time. */
export const DAY = [
  { id: "suite", time: "07:30", img: PURE_SEA_IMG.suite, plan: UPPER, x: 18.7, y: 27 },
  { id: "keuken", time: "08:15", img: PURE_SEA_IMG.keuken, plan: LIVING, x: 18, y: 61 },
  { id: "strand", time: "10:00", img: PURE_SEA_IMG.strand, plan: null, x: 0, y: 0 },
  { id: "terras", time: "13:30", img: PURE_SEA_IMG.terras, plan: LIVING, x: 30, y: 85 },
  { id: "sauna", time: "17:00", img: PURE_SEA_IMG.sauna, plan: LIVING, x: 35, y: 20.6 },
  { id: "solarium", time: "19:30", img: PURE_SEA_IMG.solarium, plan: UPPER, x: 73, y: 58 },
  { id: "living", time: "22:00", img: PURE_SEA_IMG.living, plan: LIVING, x: 60.5, y: 62 },
] as const;

export type DayId = (typeof DAY)[number]["id"];

export const FINISHES = [
  { id: "bad", img: PURE_SEA_IMG.bad },
  { id: "eethoek", img: PURE_SEA_IMG.eethoek },
  { id: "dressing", img: PURE_SEA_IMG.dressing },
  { id: "douche", img: PURE_SEA_IMG.douche },
  { id: "gastenbad", img: PURE_SEA_IMG.gastenbad },
  { id: "zwembad", img: PURE_SEA_IMG.zwembad },
] as const;

export type FinishId = (typeof FINISHES)[number]["id"];

/** Upper limits of the other budgets, for the search on the site and the lead. */
export const OTHER_BUDGETS = [300_000, 500_000, 750_000, 1_500_000, 2_200_000];
/** The answers to the budget question that open another route. */
export const ABOVE_PRICE = 2;
export const BELOW_PRICE = 3;

interface Copy {
  price: string;
  metaTitle: string;
  metaDescription: string;
  title: string;
  where: string;
  /** The line under the title speaks the language of the ad the visitor clicked (utm_content). */
  lead: Record<SocialStyle | "default", string>;
  priceNote: string;
  ctaDossier: string;
  /** Same button in the narrow bar at the bottom. */
  ctaBar: string;
  ctaVisit: string;
  dayTitle: string;
  dayText: string;
  planLiving: string;
  planUpper: string;
  day: Record<DayId, { title: string; text: string }>;
  finishTitle: string;
  finishText: string;
  finishes: Record<FinishId, { title: string; text: string }>;
  allTitle: string;
  facts: { label: string; value: string }[];
  included: string[];
  placeTitle: string;
  placeText: string;
  distances: { value: string; label: string }[];
  formTitle: string;
  formText: string;
  step: (n: number, of: number) => string;
  back: string;
  wish: { q: string; options: string[] };
  when: { q: string; options: string[] };
  budget: { q: string; options: string[] };
  /** More to spend: the penthouse stays on the list and we may show larger villas too. */
  higher: { title: string; text: string; q: string; options: string[]; doneText: string };
  /** A lower budget: a warm way on to the rest of our homes (stock: live number and lowest price). */
  other: {
    title: string;
    text: (stock: string, from: string) => string;
    textNoStock: string;
    q: string;
    options: string[];
    contactTitle: string;
    submit: string;
    doneTitle: (first: string) => string;
    doneText: string;
    see: string;
    search: (max: number) => string;
    whatsappText: string;
  };
  contactTitle: string;
  first: string;
  last: string;
  submit: string;
  formNote: string;
  doneTitle: (first: string) => string;
  doneText: string;
  download: string;
  whatsapp: string;
  whatsappText: string;
  /** The chat bubble; the name of the penthouse in the message marks it as a Pure Sea lead. */
  notSent: string;
  sendAgain: string;
  chatLabel: string;
  chatText: string;
  /** Whoever chose a private viewing goes on to the WhatsApp assistant to ask for the visit. */
  visitDoneTitle: (first: string) => string;
  visitDoneText: string;
  visitWhatsapp: string;
  visitWhatsappText: (first: string) => string;
  pdf: string;
  rating: string;
  office: string;
  licence: string;
  disclaimer: string;
}

export const PURE_SEA: Record<PureSeaLang, Copy> = {
  nl: {
    price: "€ 2.200.000",
    metaTitle: "Pure Sea Penthouse 3.07, Villajoyosa: € 2.200.000",
    metaDescription:
      "Duplex-penthouse van 245 m² op 50 meter van het strand Playa El Torres in Villajoyosa. Volledig ingericht, met privésolarium, sauna en garage voor zes wagens.",
    title: "Elke ochtend begint met de zee",
    where: "Pure Sea Penthouse 3.07 in Villajoyosa, Costa Blanca",
    lead: {
      default:
        "Een duplex van 245 m² op 50 meter van het strand. Volledig ingericht, met een privésolarium van 80 m², een sauna en een eigen garage voor zes wagens.",
      pioneer:
        "Koffie op je eigen solarium, een duik voor de lunch en 's avonds film met de zee achter het glas. Alles staat er al, jij hoeft alleen nog te komen.",
      driver:
        "245 m², volledig ingericht, garage voor zes wagens, 50 meter van het strand. Eén prijs, één dossier en één bezoek om te beslissen.",
      harmonizer:
        "Drie slaapkamers met elk een eigen badkamer, een lange tafel op het terras en het strand op 50 meter. Hier is plaats voor iedereen die je graag ziet.",
      analyst:
        "130 m² binnen, 35 m² terras en 80 m² solarium, samen 245 m². Alle plannen, merken en technieken staan in het dossier.",
    },
    priceNote: "Vraagprijs, meubels en inrichting inbegrepen",
    ctaDossier: "Ontvang het volledige dossier",
    ctaBar: "Bekijk dossier",
    ctaVisit: "Plan een privébezichtiging",
    dayTitle: "Een dag in 3.07",
    dayText: "Scrol van de eerste koffie tot de laatste film, kamer per kamer.",
    planLiving: "Woonniveau",
    planUpper: "Bovenverdieping",
    day: {
      suite: {
        title: "Wakker worden boven alles",
        text: "De mastersuite heeft de bovenverdieping voor zich alleen, met schuiframen naar je solarium.",
      },
      keuken: {
        title: "Koffie aan het marmer",
        text: "Een marmeren keukeneiland met zitbank, volledig uitgerust met toestellen van Gaggenau.",
      },
      strand: {
        title: "Vijftig meter tot het water",
        text: "Playa El Torres ligt voor de deur. Je neemt een handdoek mee, geen auto.",
      },
      terras: {
        title: "Lunch met zicht op zee",
        text: "Het terras van 35 m² loopt langs de hele zeegevel, met glazen balustrades.",
      },
      sauna: {
        title: "Je eigen sauna",
        text: "Voor twee personen, met infrarood en een klassieke Finse kachel.",
      },
      solarium: {
        title: "De avond op het solarium",
        text: "80 m² privé onder de open hemel, met buitenluidsprekers van Bowers & Wilkins.",
      },
      living: {
        title: "Film met de zee achter het glas",
        text: "Een grote Sony-tv van 65 inch schuift uit het plafond, met Dolby Atmos rondom. Licht, zonwering en temperatuur regel je met één tik.",
      },
    },
    finishTitle: "Op maat gemaakt, tot in de kast",
    finishText: "Eén ontwerp voor de hele woning, uitgevoerd in marmer, eik en warm hout.",
    finishes: {
      bad: { title: "Vrijstaand bad", text: "In de mastersuite, naast het raam" },
      eethoek: { title: "Eethoek", text: "Vaste bank, ronde tafel, wand in warm hout" },
      dressing: { title: "Inloopdressing", text: "Met verlichting van DARK" },
      douche: { title: "Inloopdouche", text: "Natuursteen, kranen van Gessi in Metalgun" },
      gastenbad: {
        title: "Badkamers voor je gasten",
        text: "Elke slaapkamer heeft een eigen badkamer",
      },
      zwembad: { title: "Zwembad", text: "Gemeenschappelijk, tussen de pijnbomen" },
    },
    allTitle: "Alles inbegrepen",
    facts: [
      { label: "Totaal", value: "245 m²" },
      { label: "Wonen", value: "130 m²" },
      { label: "Terras", value: "35 m²" },
      { label: "Solarium", value: "80 m²" },
      { label: "Slaapkamers", value: "3, elk met badkamer" },
      { label: "Garage", value: "6 wagens, 2 laadpalen" },
    ],
    included: [
      "Volledig gemeubeld, op maat ontworpen",
      "Keuken met Gaggenau, marmeren eiland",
      "Domotica met twee touchscreens en een app",
      "Airco met warmtepomp, regelbaar per kamer",
      "Bluesound-muziek binnen en buiten",
      "Afgesloten privégarage met berging",
    ],
    placeTitle: "Eerstelijns in Villajoyosa",
    placeText:
      "Pure Sea is een kleinschalig project tussen Alicante en Benidorm. Ons kantoor in La Vila Joiosa ligt op enkele minuten, dus na je aankoop is er altijd iemand in de buurt.",
    distances: [
      { value: "50 m", label: "strand Playa El Torres" },
      { value: "10 km", label: "Terra Natura, Benidorm" },
      { value: "51 km", label: "luchthaven Alicante-Elche" },
    ],
    formTitle: "Zie het eerst zelf",
    formText:
      "We beginnen met je budget, zodat je meteen ziet wat bij je past. Daarna open je meteen het volledige dossier met plannen, en belt een adviseur je voor een privébezichtiging als je dat wil.",
    step: (n, of) => `Stap ${n} van ${of}`,
    back: "Terug",
    wish: {
      q: "Wat wil je graag?",
      options: [
        "Het volledige dossier",
        "Een privébezichtiging ter plaatse",
        "Eerst een gesprek met een adviseur",
      ],
    },
    when: {
      q: "Wanneer wil je kopen?",
      options: [
        "Binnen 3 maanden",
        "Binnen 3 tot 6 maanden",
        "Binnen een jaar",
        "Ik kijk nog rond",
      ],
    },
    budget: {
      q: "Past € 2.200.000 bij je plannen?",
      options: [
        "Ja, met eigen middelen",
        "Ja, deels met een lening",
        "Mijn budget ligt hoger",
        "Mijn budget ligt lager",
      ],
    },
    higher: {
      title: "Mooi. Dan kunnen we je nog meer tonen.",
      text: "Pure Sea 3.07 blijft op je lijst staan. Daarnaast begeleiden we je graag naar ruimere villa's, zoals in Las Colinas en aan de noordelijke Costa Blanca.",
      q: "Tot welk budget mogen we meekijken?",
      options: [
        "€ 2.200.000 tot € 3.000.000",
        "€ 3.000.000 tot € 5.000.000",
        "€ 5.000.000 tot € 10.000.000",
        "Meer dan € 10.000.000",
      ],
      doneText:
        "Het dossier van Pure Sea kan je nu openen. Een adviseur neemt binnen 1 werkdag contact op, met ook enkele ruimere villa's binnen je budget.",
    },
    other: {
      title: "Jammer, deze past net niet. We zoeken graag met je verder.",
      text: (n, from) =>
        `Pure Sea is één van de ruim ${n} woningen in ons aanbod, en die beginnen vanaf ${from}. Dezelfde zon, dezelfde begeleiding, met een prijs die bij jou past.`,
      textNoStock:
        "Pure Sea is maar één van de vele woningen in ons aanbod. Dezelfde zon, dezelfde begeleiding, met een prijs die bij jou past.",
      q: "Welk budget voelt wel goed?",
      options: [
        "Tot € 300.000",
        "€ 300.000 tot € 500.000",
        "€ 500.000 tot € 750.000",
        "€ 750.000 tot € 1.500.000",
        "€ 1.500.000 tot € 2.200.000",
      ],
      contactTitle: "Waar mag je persoonlijke selectie naartoe?",
      submit: "Toon mijn woningen",
      doneTitle: (f) => `Bedankt, ${f}. We gaan voor je op zoek.`,
      doneText:
        "Een adviseur stelt een selectie samen binnen je budget en neemt binnen 1 werkdag contact op. Je kan nu al rondkijken.",
      see: "Bekijk woningen binnen je budget",
      search: (max) => `nieuwbouw tot ${max} euro`,
      whatsappText: "Hallo, ik zoek een woning in Spanje en wil graag een gesprek plannen.",
    },
    contactTitle: "Waar mag het dossier naartoe?",
    first: "Voornaam",
    last: "Achternaam",
    submit: "Open het dossier",
    formNote: "Vrijblijvend. Een adviseur neemt binnen 1 werkdag contact op.",
    doneTitle: (f) => `Bedankt, ${f}. Je dossier staat klaar.`,
    doneText:
      "Een adviseur van Gold Estates neemt binnen 1 werkdag contact op. Liever meteen een moment kiezen? Stuur ons een bericht.",
    download: "Download het dossier (pdf)",
    notSent: "Je aanvraag kwam niet bij ons aan.",
    sendAgain: "Verstuur opnieuw",
    chatLabel: "Vragen? Chat via WhatsApp",
    chatText: "Hallo, ik heb een vraag over Pure Sea Penthouse 3.07 in Villajoyosa (€ 2.200.000).",
    whatsapp: "Kies een moment via WhatsApp",
    whatsappText:
      "Hallo, ik wil graag een bezichtiging van Pure Sea Penthouse 3.07 in Villajoyosa plannen.",
    visitDoneTitle: (f) => `Bedankt, ${f}. Nog één stap voor je bezoek.`,
    visitDoneText:
      "Vraag je bezoek aan via WhatsApp. Je bericht staat al klaar, je hoeft het alleen te versturen. Een adviseur spreekt de dag met je af.",
    visitWhatsapp: "Vraag mijn bezoek aan via WhatsApp",
    visitWhatsappText: (f) =>
      `Hallo, ik ben ${f}. Ik wil graag een bezoek plannen aan Pure Sea Penthouse 3.07 in Villajoyosa (€ 2.200.000). Wanneer kan dat?`,
    pdf: media("6b2d0e9b7a4d7496739a6ae1/pure-sea-307-lp-pure-sea-penthouse-nl-v3.pdf"),
    rating: "4,8 op 5 op Google, uit meer dan 80 reviews",
    office: "Kantoor: Calle Valentia 7, La Vila Joiosa",
    licence: "Erkend: API RAICV 3400 (Spanje), BIV 509647 (België)",
    disclaimer:
      "Vraagprijs op 24 december 2026. Aankoopkosten en belastingen komen erbij; je notaris of belastingadviseur geeft je de exacte bedragen. Deze pagina is informatief en geen contract.",
  },
  en: {
    price: "€2,200,000",
    metaTitle: "Pure Sea Penthouse 3.07, Villajoyosa: €2,200,000",
    metaDescription:
      "Duplex penthouse of 245 m², 50 metres from Playa El Torres beach in Villajoyosa. Fully furnished, with a private solarium, sauna and garage for six cars.",
    title: "Every morning starts with the sea",
    where: "Pure Sea Penthouse 3.07 in Villajoyosa, Costa Blanca, Spain",
    lead: {
      default:
        "A 245 m² duplex, 50 metres from the beach. Fully furnished, with a private 80 m² solarium, a sauna and your own garage for six cars.",
      pioneer:
        "Coffee on your own solarium, a swim before lunch and a film at night with the sea behind the glass. Everything is already there. All it needs is you.",
      driver:
        "245 m², fully furnished, garage for six cars, 50 metres from the beach. One price, one dossier and one visit to decide.",
      harmonizer:
        "Three bedrooms, each with its own bathroom, a long table on the terrace and the beach 50 metres away. There is room for everyone you love.",
      analyst:
        "130 m² inside, 35 m² of terrace and an 80 m² solarium: 245 m² in total. Every plan, brand and system is in the dossier.",
    },
    priceNote: "Asking price, furniture and interior included",
    ctaDossier: "Get the full dossier",
    ctaBar: "Get the dossier",
    ctaVisit: "Arrange a private viewing",
    dayTitle: "A day in 3.07",
    dayText: "Scroll from the first coffee to the last film, room by room.",
    planLiving: "Living level",
    planUpper: "Upper level",
    day: {
      suite: {
        title: "Wake up above it all",
        text: "The master suite has the upper floor to itself, with sliding doors to your solarium.",
      },
      keuken: {
        title: "Coffee at the marble",
        text: "A marble kitchen island with bench seating, fully equipped with Gaggenau appliances.",
      },
      strand: {
        title: "Fifty metres to the water",
        text: "Playa El Torres is on your doorstep. Bring a towel, leave the car.",
      },
      terras: {
        title: "Lunch with a sea view",
        text: "The 35 m² terrace runs along the entire sea-facing façade, behind glass balustrades.",
      },
      sauna: {
        title: "Your own sauna",
        text: "For two, with infrared and a classic Finnish stove.",
      },
      solarium: {
        title: "Evenings on the solarium",
        text: "80 m² of private open sky, with Bowers & Wilkins outdoor speakers.",
      },
      living: {
        title: "Film night by the sea",
        text: "A 65-inch Sony TV glides out of the ceiling, with Dolby Atmos all around. Lights, shutters and temperature follow one tap.",
      },
    },
    finishTitle: "Made to measure, down to the wardrobe",
    finishText: "One design for the whole home, in marble, oak and warm timber.",
    finishes: {
      bad: { title: "Freestanding bath", text: "In the master suite, by the window" },
      eethoek: { title: "Dining corner", text: "Built-in bench, round table, warm timber wall" },
      dressing: { title: "Walk-in wardrobe", text: "With lighting by DARK" },
      douche: { title: "Walk-in shower", text: "Natural stone, Gessi taps in Metalgun" },
      gastenbad: { title: "Bathrooms for your guests", text: "Every bedroom has its own bathroom" },
      zwembad: { title: "Pool", text: "Shared, among the pine trees" },
    },
    allTitle: "Everything included",
    facts: [
      { label: "Total", value: "245 m²" },
      { label: "Living area", value: "130 m²" },
      { label: "Terrace", value: "35 m²" },
      { label: "Solarium", value: "80 m²" },
      { label: "Bedrooms", value: "3, all en suite" },
      { label: "Garage", value: "6 cars, 2 EV chargers" },
    ],
    included: [
      "Fully furnished, bespoke interior",
      "Gaggenau kitchen with marble island",
      "Home automation with two touchscreens and an app",
      "Air conditioning with heat pump, room by room",
      "Bluesound music indoors and outdoors",
      "Closed private garage with storage",
    ],
    placeTitle: "Beachfront in Villajoyosa",
    placeText:
      "Pure Sea is a boutique development between Alicante and Benidorm. Our office in La Vila Joiosa is a few minutes away, so there is always someone nearby after you buy.",
    distances: [
      { value: "50 m", label: "Playa El Torres beach" },
      { value: "10 km", label: "Terra Natura, Benidorm" },
      { value: "51 km", label: "Alicante-Elche airport" },
    ],
    formTitle: "See it for yourself first",
    formText:
      "We start with your budget, so you see straight away what fits. Then you open the full dossier with floor plans straight away, and an adviser calls you to arrange a private viewing if you want one.",
    step: (n, of) => `Step ${n} of ${of}`,
    back: "Back",
    wish: {
      q: "What would you like?",
      options: ["The full dossier", "A private viewing on site", "A call with an adviser first"],
    },
    when: {
      q: "When do you want to buy?",
      options: [
        "Within 3 months",
        "In 3 to 6 months",
        "Within a year",
        "I am still looking around",
      ],
    },
    budget: {
      q: "Does €2,200,000 fit your plans?",
      options: [
        "Yes, with my own funds",
        "Yes, partly with a mortgage",
        "My budget is higher",
        "My budget is lower",
      ],
    },
    higher: {
      title: "Wonderful. Then there is more to show you.",
      text: "Pure Sea 3.07 stays on your list. We can also guide you to larger villas, for example in Las Colinas and on the northern Costa Blanca.",
      q: "Up to which budget may we look?",
      options: [
        "€2,200,000 to €3,000,000",
        "€3,000,000 to €5,000,000",
        "€5,000,000 to €10,000,000",
        "More than €10,000,000",
      ],
      doneText:
        "You can open the Pure Sea dossier now. An adviser contacts you within 1 working day, with a few larger villas within your budget as well.",
    },
    other: {
      title: "A pity this one is just out of reach. Let's find the one that fits.",
      text: (n, from) =>
        `Pure Sea is one of more than ${n} homes we offer, and they start from ${from}. The same sun and the same guidance, at a price that suits you.`,
      textNoStock:
        "Pure Sea is only one of the many homes we offer. The same sun and the same guidance, at a price that suits you.",
      q: "Which budget feels right for you?",
      options: [
        "Up to €300,000",
        "€300,000 to €500,000",
        "€500,000 to €750,000",
        "€750,000 to €1,500,000",
        "€1,500,000 to €2,200,000",
      ],
      contactTitle: "Where should we send your personal selection?",
      submit: "Show my homes",
      doneTitle: (f) => `Thank you, ${f}. We are on it.`,
      doneText:
        "An adviser puts together a selection within your budget and contacts you within 1 working day. You can start looking around now.",
      see: "See homes within your budget",
      search: (max) => `new build up to ${max} euro`,
      whatsappText: "Hello, I am looking for a home in Spain and would like to arrange a call.",
    },
    contactTitle: "Where should we send the dossier?",
    first: "First name",
    last: "Last name",
    submit: "Open the dossier",
    formNote: "No obligation. An adviser contacts you within 1 working day.",
    doneTitle: (f) => `Thank you, ${f}. Your dossier is ready.`,
    doneText:
      "A Gold Estates adviser will contact you within 1 working day. Prefer to pick a time right now? Send us a message.",
    download: "Download the dossier (PDF)",
    notSent: "Your request did not reach us.",
    sendAgain: "Send it again",
    chatLabel: "Questions? Chat on WhatsApp",
    chatText: "Hello, I have a question about Pure Sea Penthouse 3.07 in Villajoyosa (€2,200,000).",
    whatsapp: "Pick a time on WhatsApp",
    whatsappText:
      "Hello, I would like to arrange a viewing of Pure Sea Penthouse 3.07 in Villajoyosa.",
    visitDoneTitle: (f) => `Thank you, ${f}. One last step for your visit.`,
    visitDoneText:
      "Request your visit on WhatsApp. Your message is ready, all you do is send it. An adviser agrees the day with you.",
    visitWhatsapp: "Request my visit on WhatsApp",
    visitWhatsappText: (f) =>
      `Hello, I am ${f}. I would like to plan a visit to Pure Sea Penthouse 3.07 in Villajoyosa (€2,200,000). When is that possible?`,
    pdf: media("6b2d0e9b0d9ed86d4bfcfe77/pure-sea-307-lp-pure-sea-penthouse-en-v3.pdf"),
    rating: "4.8 out of 5 on Google, from more than 80 reviews",
    office: "Office: Calle Valentia 7, La Vila Joiosa",
    licence: "Licensed: API RAICV 3400 (Spain), BIV 509647 (Belgium)",
    disclaimer:
      "Asking price on 24 December 2026. Purchase costs and taxes come on top; your notary or tax adviser gives you the exact amounts. This page is for information only and is not a contract.",
  },
};
