/**
 * Campaign questionnaires (/nl-be/vragenlijst/<slug>): one question per screen, a live count of
 * the homes that match, then the contact step. One entry per region campaign (Meta ads); the
 * questions are shared (src/components/landing/questionnaire.tsx), only the places, the budget
 * bands differ per region. The advisor is whoever the lead is assigned to in GOAT.
 */
export interface QuestionnaireTowns {
  id: string;
  label: string;
  /** Town names as written in the database (all spellings are found via the place index). */
  names: string[];
}

export interface QuestionnaireBudget {
  id: string;
  label: string;
  min?: number;
  max?: number;
}

export interface Questionnaire {
  slug: string;
  /** REGIONS key (src/lib/areas.ts). */
  regionKey: string;
  regionName: string;
  /** Form key: HighLevel tag form-<key>, PMS → Aanvragen, XMS Messenger and GOAT. */
  formKey: string;
  headline: string;
  lead: string;
  towns: QuestionnaireTowns[];
  budgets: QuestionnaireBudget[];
}

export const QUESTIONNAIRES: Questionnaire[] = [
  {
    slug: "costa-blanca-noord",
    regionKey: "costa-blanca-north",
    regionName: "Costa Blanca Noord",
    formKey: "vragenlijst-cbn",
    headline: "Welke nieuwbouw aan de Costa Blanca Noord past bij jou?",
    lead: "Negen korte vragen. Je ziet meteen hoeveel woningen er overblijven, en je adviseur stuurt je de selectie die echt bij jou past.",
    towns: [
      { id: "villajoyosa", label: "Villajoyosa", names: ["Villajoyosa"] },
      { id: "finestrat", label: "Finestrat en Sierra Cortina", names: ["Finestrat"] },
      { id: "benidorm", label: "Benidorm", names: ["Benidorm"] },
      { id: "altea", label: "Altea en Alfaz del Pi", names: ["Altea", "Alfaz del Pi"] },
      {
        id: "nucia",
        label: "La Nucía, Polop en het binnenland",
        names: ["La Nucia", "Polop", "Relleu", "Penaguila"],
      },
      { id: "calpe", label: "Calpe en Benissa", names: ["Calpe", "Benissa"] },
      { id: "moraira", label: "Moraira en Benitachell", names: ["Moraira", "Benitachell"] },
      { id: "javea", label: "Jávea, Dénia en El Verger", names: ["Javea", "Denia", "El Verger"] },
      {
        id: "alicante",
        label: "Alicante, El Campello en Mutxamel",
        names: ["Alicante", "El Campello", "Mutxamel"],
      },
    ],
    budgets: [
      { id: "b1", label: "Tot € 250.000", max: 250_000 },
      { id: "b2", label: "€ 250.000 tot 400.000", min: 250_000, max: 400_000 },
      { id: "b3", label: "€ 400.000 tot 600.000", min: 400_000, max: 600_000 },
      { id: "b4", label: "€ 600.000 tot 1 miljoen", min: 600_000, max: 1_000_000 },
      { id: "b5", label: "Meer dan 1 miljoen", min: 1_000_000 },
    ],
  },
];

export const questionnaireBySlug = (slug: string) => QUESTIONNAIRES.find((q) => q.slug === slug);

/** Home types of the questionnaire and their property_types codes. */
export const Q_TYPES = {
  apartment: { label: "Appartement", codes: ["apartment", "bungalow"] },
  penthouse: { label: "Penthouse", codes: ["penthouse", "atico"] },
  townhouse: {
    label: "Rijwoning of duplex",
    codes: [
      "townhouse",
      "town-house",
      "new-build-townhouse",
      "terraced-house",
      "terraced-houses",
      "semi-detached-house",
      "duplex",
    ],
  },
  villa: { label: "Villa", codes: ["villa", "casas", "country-house"] },
} as const;
export type QType = keyof typeof Q_TYPES;

/** What must be there: the ones the database knows filter the count, the others are noted. */
export const Q_WISHES = {
  sea: { label: "Zeezicht of dicht bij zee", filter: "sea" },
  pool: { label: "Zwembad", filter: "pool" },
  golf: { label: "Golf in de buurt", filter: "golf" },
  quiet: { label: "Rust en groen", filter: null },
  town: { label: "Dorp of stad om de hoek", filter: null },
} as const;
export type QWish = keyof typeof Q_WISHES;

/** The filters that change the count. */
export interface QuestionnaireFilter {
  slug: string;
  types?: QType[] | undefined;
  towns?: string[] | undefined;
  wishes?: QWish[] | undefined;
  beds?: number | undefined;
  budget?: string | undefined;
}
