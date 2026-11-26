/**
 * Natural-language property search — local stand-in.
 *
 * `parseQuery` turns a sentence into structured filters with simple patterns. It recognises
 * the main words in all site languages (EN, NL, FR, ES, PL, DE). In production, replace it with
 * a server function that sends the sentence to an LLM (API key in AI Studio Secrets) and returns
 * the same `Filters` shape, plus a short reason per listing.
 */
import type { Listing, PropertyStatus, PropertyType, Scope } from "@/data/gold-estates";
import type { Dict } from "@/i18n";

export interface Filters {
  scope: Scope;
  region?: string;
  type?: PropertyType;
  beds?: number;
  max?: number;
  around?: number | null;
  sea?: boolean;
  golf?: boolean;
  status?: PropertyStatus;
  yield?: boolean;
  /** The words typed: the server finds a town or zone in them (src/lib/places.ts). */
  text?: string;
}

export type FilterKey = Exclude<keyof Filters, "around" | "text">;
type FormatPrice = (n: number) => string;

const regionWords: Record<string, RegExp> = {
  "Costa Blanca South":
    /costa blanca\s*(south|zuid|sud|sur|süd|południe)|torrevieja|orihuela|guardamar|pilar de la horadada|rojales|quesada|algorfa|san miguel de salinas/,
  "Costa Blanca North":
    /villajoyosa|vila joiosa|altea|j[aá]vea|benidorm|costa blanca|benissa|calpe|finestrat|denia|moraira|alicante/,
  "Costa Calida":
    /costa c[aá]lida|murcia|mar menor|los alc[aá]zares|san pedro del pinatar|la manga/,
  "Costa de Almeria": /almer[ií]a|moj[aá]car/,
  "Costa de Valencia": /valencia|val[eè]ncia|gandia|gand[ií]a/,
  "Costa Tropical": /costa tropical|almu[ñn][eé]car|salobre[ñn]a|granada/,
  "Costa del Sol": /costa del sol|marbella|estepona|oj[eé]n|m[aá]laga/,
  "Costa de Tenerife": /tenerife|adeje|canar|kanar/,
  "Palm Jumeirah": /palm/,
  "Downtown Dubai": /downtown|burj/,
  "Dubai Hills Estate": /dubai hills|hills/,
  "Business Bay": /business bay/,
  "Dubai Marina": /marina/,
};

const dubaiWords = /dub[aá][iïíj]|uae|emirat|palm|downtown|marina|business bay/;
const spainWords =
  /spain|spanje|espagne|espa[ñn]a|spanien|hiszpan|costa|alicante|villajoyosa|marbella|tenerife|altea|torrevieja|orihuela|murcia|almer[ií]a|valencia/;

const numberWords: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  een: 1,
  twee: 2,
  drie: 3,
  vier: 4,
  vijf: 5,
  un: 1,
  deux: 2,
  trois: 3,
  quatre: 4,
  cinq: 5,
  uno: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  jeden: 1,
  dwie: 2,
  trzy: 3,
  cztery: 4,
  pięć: 5,
  ein: 1,
  zwei: 2,
  drei: 3,
  fünf: 5,
};
const bedWords = "bed|bedroom|slaapkamer|chambre|dormitorio|habitaci|sypial|schlafzimmer";
const bedsRe = new RegExp(`(\\d+|${Object.keys(numberWords).join("|")})\\s*-?\\s*(${bedWords})`);

// Amounts as people type them: 300000, 300.000, 300,000, 300 000, 300k, 1,5 miljoen, €1.2m.
const moneyRe =
  /(under|below|max|onder|maximum|up to|tot|moins de|menos de|unter|bis|do|around|rond|environ|autour de|unos|alrededor de|um|około|±|~)?\s*€?\s*(\d{1,3}(?:[.,\s ]\d{3})+(?![.,]?\d)|\d+(?:[.,]\d+)?)\s*(million|miljoen|millones|millions?|mio|mln|k|m)?(?![a-z])/;

/** "300.000" / "300,000" / "300 000" → 300000; "1,5" → 1.5. */
function amount(raw: string): number {
  if (/^\d{1,3}(?:[.,\s ]\d{3})+$/.test(raw)) return Number(raw.replace(/[.,\s ]/g, ""));
  return parseFloat(raw.replace(",", "."));
}
const aroundRe = /around|rond|environ|autour|unos|alrededor|^um$|około|±|~/;

const DUBAI_REGIONS = new Set([
  "Palm Jumeirah",
  "Downtown Dubai",
  "Dubai Hills Estate",
  "Business Bay",
  "Dubai Marina",
]);

/** Country of a region name ("Dubai Marina" → ae, "Costa del Sol" → es). */
export const regionCountry = (region: string): "es" | "ae" =>
  DUBAI_REGIONS.has(region) || /dubai/i.test(region) ? "ae" : "es";

/**
 * `lockScope`: the visitor clicked Spain / Dubai / Both. That choice wins over the country the
 * words point to, and a region in the other country is dropped (e.g. "Costa del Sol" + Dubai).
 */
export function parseQuery(text: string, scope: Scope, lockScope = false): Filters {
  const t = text.toLowerCase();
  const f: Filters = { scope, text: text.trim().slice(0, 200) };

  if (!lockScope) {
    if (dubaiWords.test(t) && !spainWords.test(t)) f.scope = "ae";
    else if (spainWords.test(t) && !/dub[aá][iïíj]/.test(t)) f.scope = "es";
  }

  for (const [region, re] of Object.entries(regionWords)) {
    if (re.test(t)) {
      const country = DUBAI_REGIONS.has(region) ? "ae" : "es";
      if (!lockScope || scope === "both" || scope === country) f.region = region;
      break;
    }
  }

  // A whole word only: "Villajoyosa", "Villamartín" or "Villena" are towns, not villas.
  if (/(^|[^\p{L}])(villas?|villa's|willas?|willi)(?![\p{L}])/u.test(t)) f.type = "villa";
  else if (/penthouse|[áa]tico|attique|terrace|terras|taras/.test(t)) f.type = "penthouse";
  else if (/apartment|appartement|apartament|mieszkanie|wohnung|\bflat\b/.test(t))
    f.type = "apartment";

  const beds = t.match(bedsRe) || t.match(/(\d)\s*(bd|br)\b/);
  if (beds) {
    const raw = beds[1] ?? "";
    const n = Number(raw) || numberWords[raw];
    if (n) f.beds = n;
  }

  for (const m of t.match(new RegExp(moneyRe.source, "g")) ?? []) {
    const mm = m.match(moneyRe);
    if (!mm) continue;
    let n = amount(mm[2] ?? "0");
    const unit = mm[3];
    if (unit === "k") n *= 1e3;
    else if (unit) n *= 1e6;
    if (n >= 50000) {
      const isAround = aroundRe.test((mm[1] ?? "").trim());
      f.max = isAround ? n * 1.2 : n;
      f.around = isAround ? n : null;
      break;
    }
  }

  if (
    /sea|zee|\bmer\b|ocean|oc[ée]an|water|beach|strand|plage|\bmar\b|playa|morz|meerblick|\bmeer\b/.test(
      t,
    )
  )
    f.sea = true;
  if (/golf/.test(t)) f.golf = true;
  if (/new build|nieuwbouw|off-plan|\bnew\b|neuf|obra nueva|pierwotn|neubau/.test(t))
    f.status = "new";
  if (
    /resale|herverkoop|move-in|instap|ready|revente|segunda mano|wtórn|bestand|bezugsfertig/.test(t)
  )
    f.status = "resale";
  if (
    /rent|rental|yield|invest|rendement|income|huur|locati|\bloue|alquil|wynaj|vermiet|rendite/.test(
      t,
    )
  )
    f.yield = true;
  return f;
}

export function filterChips(
  f: Filters,
  t: Dict,
  formatPrice: FormatPrice,
): Array<[FilterKey, string]> {
  const chips: Array<[FilterKey, string]> = [];
  chips.push(["scope", t.countries[f.scope]]);
  if (f.region) chips.push(["region", f.region]);
  if (f.type) chips.push(["type", t.search.types[f.type]]);
  if (f.beds) chips.push(["beds", t.search.chips.bedrooms(f.beds)]);
  if (f.max)
    chips.push([
      "max",
      f.around
        ? t.search.chips.around(formatPrice(f.around))
        : t.search.chips.upTo(formatPrice(f.max)),
    ]);
  if (f.sea) chips.push(["sea", t.search.chips.seaViews]);
  if (f.golf) chips.push(["golf", t.search.chips.golf]);
  if (f.status)
    chips.push(["status", f.status === "new" ? t.search.chips.newBuild : t.search.chips.resale]);
  if (f.yield) chips.push(["yield", t.search.chips.rental]);
  return chips;
}

export function matches(l: Listing, f: Filters): boolean {
  if (f.scope !== "both" && l.c !== f.scope) return false;
  if (f.region && l.region !== f.region) return false;
  if (f.type && l.type !== f.type) return false;
  if (f.beds && l.beds < f.beds) return false;
  if (f.max && l.price > f.max) return false;
  if (f.sea && !l.tags.includes("sea")) return false;
  if (f.golf && !l.tags.includes("golf")) return false;
  if (f.status && l.status !== f.status) return false;
  if (f.yield && !l.tags.includes("yield")) return false;
  return true;
}

/** One-line reason why a listing fits the search. */
export function whyItFits(l: Listing, f: Filters, t: Dict, formatPrice: FormatPrice): string {
  const w = t.search.why;
  const bits: string[] = [];
  if (f.sea) bits.push(w.seaViews);
  if (f.golf) bits.push(w.golf);
  if (f.yield) bits.push(l.c === "ae" ? w.shortLet(l.region) : w.holidayRental);
  if (f.max) bits.push(f.around ? w.closeToBudget : w.underBudget(formatPrice(f.max - l.price)));
  if (f.beds) bits.push(w.bedrooms(l.beds));
  if (f.status) bits.push(l.status === "new" ? w.newBuild : w.readyToMove);
  if (!bits.length) bits.push(`${l.region}, ${l.m2} m²`);
  const s = bits.slice(0, 3).join(", ");
  return s.charAt(0).toUpperCase() + s.slice(1) + ".";
}
