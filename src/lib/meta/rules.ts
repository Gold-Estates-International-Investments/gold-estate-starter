/**
 * Hard rules for everything the PMS writes to Meta (docs/meta-ads.md §2). Pure functions, no
 * imports: tested with `npm test` (src/lib/meta/rules.test.ts). Every write in
 * graph.server.ts goes through these checks first; a rule that fails throws MetaRuleError and
 * nothing is sent.
 */

/** Campaigns the PMS may never touch, by ID, whatever their name. */
export const PROTECTED_CAMPAIGN_IDS: readonly string[] = ["120251920916900389"];

/** Max daily budget per campaign or ad set, in euro cents (Meta uses minor units). */
export const MAX_DAILY_BUDGET_CENTS = 5000;

/** Every name the PMS creates starts with this. */
export const NEW_NAME_PREFIX = "[PMS] ";

/** Campaigns whose name starts like this may be modified by the PMS. */
const MANAGED_NAME = /^\[PMS(-BDT)?\]/;

export const SPECIAL_AD_CATEGORY = "HOUSING";
export const SPECIAL_AD_COUNTRIES: readonly string[] = ["BE", "NL"];
export const OBJECTIVE = "OUTCOME_LEADS";
export const AGE_MIN = 18;
export const AGE_MAX = 65;

export class MetaRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MetaRuleError";
  }
}

const fail = (message: string): never => {
  throw new MetaRuleError(message);
};

export function isProtectedCampaign(id: string | null | undefined): boolean {
  return Boolean(id) && PROTECTED_CAMPAIGN_IDS.includes(String(id).trim());
}

/** Is this a campaign name the PMS may modify ("[PMS]" or "[PMS-BDT]")? */
export function isManagedName(name: string | null | undefined): boolean {
  return typeof name === "string" && MANAGED_NAME.test(name);
}

/** May the PMS modify this campaign (or an ad set / ad inside it)? */
export function canModifyCampaign(campaign: { id: string; name: string | null }): boolean {
  return !isProtectedCampaign(campaign.id) && isManagedName(campaign.name);
}

export function assertCanModifyCampaign(campaign: { id: string; name: string | null }): void {
  if (isProtectedCampaign(campaign.id))
    fail(`Campagne ${campaign.id} is beschermd en wordt nooit aangepast door de PMS.`);
  if (!isManagedName(campaign.name))
    fail(
      `Campagne "${campaign.name ?? campaign.id}" is niet door de PMS gemaakt ([PMS] of [PMS-BDT]) en is alleen-lezen.`,
    );
}

/** A new name: must start with "[PMS] " and have something after it. */
export function assertNewName(name: unknown): void {
  if (typeof name !== "string" || !name.startsWith(NEW_NAME_PREFIX))
    fail(`De naam moet beginnen met "${NEW_NAME_PREFIX}".`);
  if ((name as string).slice(NEW_NAME_PREFIX.length).trim().length < 3) fail("De naam is te kort.");
  if ((name as string).length > 250) fail("De naam is te lang (max. 250 tekens).");
}

/** The PMS never switches anything on: only PAUSED is allowed as status. */
export function assertNotActivating(params: Record<string, unknown>): void {
  for (const key of ["status", "configured_status", "effective_status"]) {
    if (key in params && params[key] !== "PAUSED")
      fail("De PMS zet nooit een campagne, advertentieset of advertentie aan (alleen PAUSED).");
  }
}

/** Daily budget in cents: a whole number from 100 (€ 1) up to the maximum. */
export function assertBudget(params: Record<string, unknown>): void {
  for (const key of ["lifetime_budget", "spend_cap", "daily_spend_cap", "daily_min_spend_target"]) {
    if (key in params && params[key] != null && params[key] !== "")
      fail(`${key} is niet toegestaan; gebruik een dagbudget van max. € 50.`);
  }
  if (!("daily_budget" in params) || params["daily_budget"] == null) return;
  const cents = Number(params["daily_budget"]);
  if (!Number.isInteger(cents) || cents < 100) fail("Dagbudget ongeldig (minimum € 1).");
  if (cents > MAX_DAILY_BUDGET_CENTS)
    fail(`Dagbudget € ${(cents / 100).toFixed(2)} is hoger dan het maximum van € 50 per dag.`);
}

const sameSet = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && [...a].sort().join() === [...b].sort().join();

/** Meta accepts arrays as real arrays or as JSON strings (form posts). */
function asArray(value: unknown): unknown[] | null {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

function asObject(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value))
    return value as Record<string, unknown>;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  return null;
}

/** POST act_…/campaigns */
export function validateCampaignCreate(params: Record<string, unknown>): void {
  assertNewName(params["name"]);
  if (params["status"] !== "PAUSED") fail("Een nieuwe campagne moet PAUSED zijn.");
  assertNotActivating(params);
  if (params["objective"] !== OBJECTIVE) fail(`Doel moet ${OBJECTIVE} zijn.`);
  const cats = asArray(params["special_ad_categories"]);
  if (!cats || !sameSet(cats.map(String), [SPECIAL_AD_CATEGORY]))
    fail(`Speciale advertentiecategorie moet ${SPECIAL_AD_CATEGORY} zijn.`);
  const countries = asArray(params["special_ad_category_country"]);
  if (!countries || !sameSet(countries.map(String), SPECIAL_AD_COUNTRIES))
    fail("Landen van de speciale categorie moeten BE en NL zijn.");
  assertBudget(params);
}

/** Targeting keys allowed for housing ads; everything else is refused. */
const ALLOWED_TARGETING = new Set([
  "geo_locations",
  "age_min",
  "age_max",
  "locales",
  "publisher_platforms",
  "facebook_positions",
  "instagram_positions",
  "messenger_positions",
  "audience_network_positions",
  "device_platforms",
  "targeting_automation",
]);
const ALLOWED_GEO = new Set(["countries", "location_types"]);

/** Housing rules: 18–65+, all genders, BE/NL only, no postcodes, exclusions or audiences. */
export function validateHousingTargeting(raw: unknown): void {
  const t = asObject(raw);
  if (!t) fail("Doelgroep ontbreekt.");
  const targeting = t as Record<string, unknown>;
  for (const key of Object.keys(targeting)) {
    if (!ALLOWED_TARGETING.has(key))
      fail(`Doelgroep-instelling "${key}" is niet toegestaan voor woningadvertenties.`);
  }
  if (Number(targeting["age_min"]) !== AGE_MIN) fail("Minimumleeftijd moet 18 zijn.");
  if (Number(targeting["age_max"]) !== AGE_MAX) fail("Maximumleeftijd moet 65+ zijn.");
  const geo = asObject(targeting["geo_locations"]);
  if (!geo) fail("Landen ontbreken.");
  for (const key of Object.keys(geo as Record<string, unknown>)) {
    if (!ALLOWED_GEO.has(key))
      fail(`Locatie "${key}" is niet toegestaan (alleen landen; geen postcodes of steden).`);
  }
  const countries = asArray((geo as Record<string, unknown>)["countries"]);
  if (!countries || !countries.length) fail("Landen ontbreken.");
  for (const c of countries as unknown[]) {
    if (!SPECIAL_AD_COUNTRIES.includes(String(c)))
      fail(`Land ${String(c)} is niet toegestaan (alleen BE en NL).`);
  }
  const automation = asObject(targeting["targeting_automation"]);
  if (automation) {
    for (const [k, v] of Object.entries(automation)) {
      if (k !== "advantage_audience" || Number(v) !== 0)
        fail("Automatische doelgroepuitbreiding is niet toegestaan.");
    }
  }
}

/** POST act_…/adsets */
export function validateAdSetCreate(
  params: Record<string, unknown>,
  campaign: { id: string; name: string | null },
): void {
  assertCanModifyCampaign(campaign);
  assertNewName(params["name"]);
  if (params["status"] !== "PAUSED") fail("Een nieuwe advertentieset moet PAUSED zijn.");
  assertNotActivating(params);
  if (params["daily_budget"] == null) fail("Een advertentieset heeft een dagbudget nodig.");
  assertBudget(params);
  validateHousingTargeting(params["targeting"]);
}

/** POST act_…/ads */
export function validateAdCreate(
  params: Record<string, unknown>,
  campaign: { id: string; name: string | null },
): void {
  assertCanModifyCampaign(campaign);
  assertNewName(params["name"]);
  if (params["status"] !== "PAUSED") fail("Een nieuwe advertentie moet PAUSED zijn.");
  assertNotActivating(params);
}

/** Fields the PMS may change on an existing [PMS] object. */
const UPDATABLE = new Set(["name", "status", "daily_budget"]);

/** POST /{id} on an existing campaign, ad set or ad (its campaign decides). */
export function validateUpdate(
  params: Record<string, unknown>,
  campaign: { id: string; name: string | null },
): void {
  assertCanModifyCampaign(campaign);
  const keys = Object.keys(params);
  if (!keys.length) fail("Niets om aan te passen.");
  for (const key of keys) {
    if (!UPDATABLE.has(key)) fail(`"${key}" mag de PMS niet aanpassen.`);
  }
  assertNotActivating(params);
  if ("name" in params && !isManagedName(String(params["name"])))
    fail("Een nieuwe naam moet met [PMS] blijven beginnen.");
  assertBudget(params);
}

/** "350K" / "1,2M" / "95K" for a campaign name. */
export function priceLabel(price: number | null | undefined): string {
  if (!price || price <= 0) return "Prijs op aanvraag";
  if (price >= 1_000_000) {
    const m = Math.round(price / 100_000) / 10;
    return `${String(m).replace(".", ",")}M`;
  }
  return `${Math.round(price / 1000)}K`;
}

/** Plain text for a name part: no brackets (they would mimic the prefix), single spaces. */
const clean = (s: string | null | undefined) =>
  (s ?? "").replace(/[[\]]/g, "").replace(/\s+/g, " ").trim();

/** "[PMS] 350K - Appartementen - Estepona - Malaga" */
export function campaignName(p: {
  price: number | null | undefined;
  typePlural: string | null | undefined;
  town: string | null | undefined;
  province: string | null | undefined;
  suffix?: string | null | undefined;
}): string {
  const parts = [
    priceLabel(p.price),
    clean(p.typePlural) || "Woningen",
    clean(p.town),
    clean(p.province),
  ]
    .filter(Boolean)
    // "Málaga" → "Malaga": plain names, as in the existing campaigns.
    .map((x) => x.normalize("NFD").replace(/[̀-ͯ]/g, ""));
  const base = `${NEW_NAME_PREFIX}${parts.join(" - ")}`;
  return clean(p.suffix) ? `${base} - ${clean(p.suffix)}` : base;
}

/** Dutch plural for a campaign name, from the English type name ("Apartment" → "Appartementen"). */
export function typePlural(type: string | null | undefined): string {
  const t = (type ?? "").toLowerCase();
  const map: Array<[RegExp, string]> = [
    [/penthouse/, "Penthouses"],
    [/apartment|flat|appartement/, "Appartementen"],
    [/villa/, "Villa's"],
    [/town ?house|terraced|semi/, "Rijwoningen"],
    [/bungalow/, "Bungalows"],
    [/duplex/, "Duplexen"],
    [/studio/, "Studio's"],
    [/plot|land/, "Bouwgronden"],
    [/finca|country/, "Fincas"],
  ];
  return map.find(([re]) => re.test(t))?.[1] ?? "Woningen";
}

/** The targeting every PMS ad set gets: housing rules, BE + NL, 18–65+. */
export function housingTargeting(): Record<string, unknown> {
  return {
    geo_locations: { countries: [...SPECIAL_AD_COUNTRIES], location_types: ["home", "recent"] },
    age_min: AGE_MIN,
    age_max: AGE_MAX,
    targeting_automation: { advantage_audience: 0 },
  };
}

/** Euro (as typed in the PMS) → cents, refused above the maximum. */
export function euroToCents(euro: number): number {
  const cents = Math.round(euro * 100);
  assertBudget({ daily_budget: cents });
  return cents;
}
