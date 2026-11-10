/**
 * Natural-language property search — local stand-in.
 *
 * `parseQuery` turns a sentence into structured filters with simple patterns. In production,
 * replace it with a server function that sends the sentence to an LLM (API key in AI Studio
 * Secrets) and returns the same `Filters` shape, plus a short reason per listing.
 */
import {
  countryName,
  type Listing,
  type PropertyStatus,
  type PropertyType,
  type Scope,
} from "@/data/gold-estates";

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
}

export type FilterKey = Exclude<keyof Filters, "around">;

export const formatPrice = (n: number) => "€" + n.toLocaleString("en-US");

const regionWords: Record<string, RegExp> = {
  "Costa Blanca North":
    /villajoyosa|vila joiosa|altea|j[aá]vea|benidorm|costa blanca( north)?|benissa|alicante/,
  "Costa del Sol": /costa del sol|marbella|estepona|oj[eé]n|m[aá]laga/,
  "Costa de Tenerife": /tenerife|adeje|canar/,
  "Palm Jumeirah": /palm/,
  "Downtown Dubai": /downtown|burj/,
  "Dubai Hills Estate": /dubai hills|hills/,
  "Business Bay": /business bay/,
  "Dubai Marina": /marina/,
};

const moneyRe =
  /(under|below|max|onder|maximum|up to|tot|around|rond|±|~)?\s*€?\s*(\d+(?:[.,]\d+)?)\s*(k|m|million|miljoen)?/;
const aroundRe = /around|rond|±|~/;

export function parseQuery(text: string, scope: Scope): Filters {
  const t = text.toLowerCase();
  const f: Filters = { scope };

  if (
    /dubai|uae|emirat|palm|downtown|marina|business bay/.test(t) &&
    !/spain|spanje|espagne|costa/.test(t)
  )
    f.scope = "ae";
  else if (
    /spain|spanje|espagne|costa|alicante|villajoyosa|marbella|tenerife|altea/.test(t) &&
    !/dubai/.test(t)
  )
    f.scope = "es";

  for (const [region, re] of Object.entries(regionWords)) {
    if (re.test(t)) {
      f.region = region;
      break;
    }
  }

  if (/villa/.test(t)) f.type = "villa";
  else if (/penthouse|terrace|terras/.test(t)) f.type = "penthouse";
  else if (/apartment|appartement|flat/.test(t)) f.type = "apartment";

  const beds =
    t.match(/(\d+|one|two|three|four|five)\s*-?\s*(bed|bedroom|slaapkamer|chambre)/) ||
    t.match(/(\d)\s*(bd|br)\b/);
  if (beds) {
    const words: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5 };
    const raw = beds[1] ?? "";
    const n = Number(raw) || words[raw];
    if (n) f.beds = n;
  }

  for (const m of t.match(new RegExp(moneyRe.source, "g")) ?? []) {
    const mm = m.match(moneyRe);
    if (!mm) continue;
    let n = parseFloat((mm[2] ?? "0").replace(",", "."));
    const unit = mm[3];
    if (unit === "k") n *= 1e3;
    else if (unit) n *= 1e6;
    if (n >= 50000) {
      const isAround = aroundRe.test(mm[1] ?? "");
      f.max = isAround ? n * 1.2 : n;
      f.around = isAround ? n : null;
      break;
    }
  }

  if (/sea|zee|mer|ocean|water|beach|strand|plage/.test(t)) f.sea = true;
  if (/golf/.test(t)) f.golf = true;
  if (/new build|nieuwbouw|off-plan|new/.test(t)) f.status = "new";
  if (/resale|move-in|instap|ready/.test(t)) f.status = "resale";
  if (/rent|rental|yield|invest|rendement|income|huur/.test(t)) f.yield = true;
  return f;
}

export function filterChips(f: Filters): Array<[FilterKey, string]> {
  const chips: Array<[FilterKey, string]> = [];
  chips.push(["scope", f.scope === "both" ? "Spain & Dubai" : countryName[f.scope]]);
  if (f.region) chips.push(["region", f.region]);
  if (f.type) chips.push(["type", f.type.charAt(0).toUpperCase() + f.type.slice(1)]);
  if (f.beds) chips.push(["beds", `${f.beds}+ bedrooms`]);
  if (f.max)
    chips.push([
      "max",
      f.around ? "Around " + formatPrice(f.around) : "Up to " + formatPrice(f.max),
    ]);
  if (f.sea) chips.push(["sea", "Sea views"]);
  if (f.golf) chips.push(["golf", "Golf nearby"]);
  if (f.status) chips.push(["status", f.status === "new" ? "New build" : "Resale"]);
  if (f.yield) chips.push(["yield", "Rental potential"]);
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
export function whyItFits(l: Listing, f: Filters): string {
  const bits: string[] = [];
  if (f.sea) bits.push("sea views");
  if (f.golf) bits.push("golf within reach");
  if (f.yield)
    bits.push(l.c === "ae" ? "strong short-let demand in " + l.region : "holiday-rental potential");
  if (f.max)
    bits.push(
      f.around ? "close to your budget" : formatPrice(f.max - l.price) + " under your budget",
    );
  if (f.beds) bits.push(`${l.beds} bedrooms`);
  if (f.status) bits.push(l.status === "new" ? "new build" : "ready to move in");
  if (!bits.length) bits.push(`${l.region}, ${l.m2} m²`);
  const s = bits.slice(0, 3).join(", ");
  return s.charAt(0).toUpperCase() + s.slice(1) + ".";
}
