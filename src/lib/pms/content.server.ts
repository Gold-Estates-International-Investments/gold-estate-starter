/**
 * Content engine, step 1: chances for new pages from Search Console (PMS → SEO & Content →
 * "Kansen voor pagina's"). A search term that names
 * - a town or community of ours without a page → "town" / "zone" (with homes there),
 * - a place of ours with no homes now → "nearby" (homes close by),
 * - a region where we do not sell (Costa Brava, Mallorca, Algarve …) together with a buying
 *   word → "compare" (honest comparison with our regions),
 * becomes a chance. Chosen and rejected subjects (rejected: three months) are left out.
 */
import { MIN_HOMES } from "@/lib/areas";
import { findPlace } from "@/lib/places";
import { placeIndex } from "@/lib/places.server";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;
}

// Words of someone who wants to buy or live there, in the site languages.
export const BUYING =
  /nieuwbouw|te koop|kopen|huis|woning|appartement|villa|penthouse|vastgoed|wonen|emigr|new build|for sale|property|buy|apartment|house|real estate|live in|immobilier|acheter|maison|à vendre|vivre|obra nueva|comprar|piso|casa|venta|neubau|kaufen|immobilie|wohnung|haus|nieruchom|kupi|dom|mieszkan/i;
// Regions and places where Gold Estates does not sell (for an honest comparison page).
const OTHER_REGIONS: Array<[string, RegExp]> = [
  ["Costa Brava", /costa brava/i],
  ["Costa Dorada", /costa dau?rada|costa dorada/i],
  ["Costa de la Luz", /costa de la luz/i],
  ["Costa Verde", /costa verde/i],
  ["Costa del Azahar", /costa (del )?azahar/i],
  ["Mallorca", /mallorca|majorca/i],
  ["Ibiza", /ibiza|eivissa/i],
  ["Menorca", /menorca|minorca/i],
  ["Gran Canaria", /gran canaria/i],
  ["Lanzarote", /lanzarote/i],
  ["Fuerteventura", /fuerteventura/i],
  ["Barcelona", /barcelona/i],
  ["Madrid", /madrid/i],
  ["Sevilla", /sevilla|seville|s[eé]ville/i],
  ["Valencia (stad)", /\bvalencia stad|valencia city|ville de valence/i],
  ["Algarve", /algarve/i],
  ["Portugal", /portugal/i],
  ["Madeira", /madeira/i],
  ["Côte d'Azur", /c[oô]te d.azur|french riviera/i],
  ["Italië", /itali[eë]|italy|italie|toscane|tuscany|sicili/i],
  ["Griekenland", /grieken|greece|gr[eè]ce|kreta|crete/i],
  ["Kroatië", /kroati|croatia|croatie/i],
  ["Turkije", /turkije|turkey|turquie|alanya|antalya/i],
  ["Cyprus", /cyprus|chypre/i],
];
// Our own name: never a chance.
const BRAND = /gold\s*estate/i;
// Words that are no place name (link words, countries, coasts, buying words …).
const NOT_A_NAME =
  /^(de|het|een|del|dels|la|las|los|el|les|le|l|des|du|y|i|e|en|in|te|op|aan|bij|van|voor|met|the|of|for|to|a|an|à|au|aux|und|im|am|w|na|z|spanje|spain|espagne|espana|españa|spanien|hiszpania|hiszpanii|costa|blanca|sol|calida|cálida|almeria|almería|murcia|alicante|malaga|málaga|nieuw|nieuwe|new|neu|neue|nueva|nuevo|nouveau|neuf|kopen|koop|obra|vente|venta|buy|sale|kaufen|comprar|acheter|prijs|price|prix|precio|preis|cena|zee|sea|mer|mar|meer|strand|beach|plage|playa|golf|zwembad|pool|piscina|weer|weather|sonne|sun|soleil|mercadillo|markt|market|marché|wat|what|hoe|how|is|ist|es|est)$/i;

/** Words of a search term that may form a place name ("cerros del aguila"), or "". */
export function nameWords(text: string): string {
  const words = text
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((w) => w.length > 1);
  const kept = words.filter((w) => !BUYING.test(w) && !NOT_A_NAME.test(w));
  // Keep link words between kept words ("cerros del aguila").
  const first = words.findIndex((w) => kept.includes(w));
  const last = words.length - 1 - [...words].reverse().findIndex((w) => kept.includes(w));
  if (first < 0) return "";
  return words
    .slice(first, last + 1)
    .filter((w) => kept.includes(w) || /^(de|del|la|las|los|el|les|des|du|d)$/.test(w))
    .join(" ");
}
export const titleCase = (s: string) =>
  s
    .replace(/(^|\s)(\p{L})/gu, (_, sp: string, c: string) => sp + c.toUpperCase())
    .replace(/ (De|Del|La|Las|Los|El|Les|Des|Du) /g, (m) => m.toLowerCase());

export interface PageChance {
  subject: string;
  kind: "town" | "zone" | "nearby" | "compare";
  region: string | null;
  homes: number;
  impressions: number;
  clicks: number;
  position: number | null;
  queries: string[];
}

export async function pageChances(days = 90): Promise<PageChance[]> {
  const db = await admin();
  const to = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
  const from = new Date(Date.now() - (days + 2) * 864e5).toISOString().slice(0, 10);
  const [rows, index, decided] = await Promise.all([
    db.rpc("seo_group_admin", { _from: from, _to: to, _by: "query", _limit: 500 }),
    placeIndex(),
    db.from("content_ideas").select("subject, kind, status, decided_at"),
  ]);
  if (rows.error) throw new Error(rows.error.message);
  // Towns that have a page already (src/data/areas).
  const { areaTownsForSitemap } = await import("@/lib/areas.server");
  const withPage = new Set((await areaTownsForSitemap()).map((t) => t.name));
  const skip = new Set(
    (
      (decided.data ?? []) as Array<{
        subject: string;
        kind: string;
        status: string;
        decided_at: string;
      }>
    )
      .filter((d) => d.status !== "afgewezen" || Date.now() - Date.parse(d.decided_at) < 90 * 864e5)
      .map((d) => `${d.kind}|${d.subject}`),
  );

  const out = new Map<string, PageChance & { posSum: number }>();
  const add = (c: Omit<PageChance, "queries" | "position" | "impressions" | "clicks">, q: Row) => {
    const id = `${c.kind}|${c.subject}`;
    if (skip.has(id)) return;
    const x = out.get(id) ?? {
      ...c,
      impressions: 0,
      clicks: 0,
      position: null,
      queries: [],
      posSum: 0,
    };
    x.impressions += Number(q.impressions);
    x.clicks += Number(q.clicks);
    x.posSum += Number(q.avg_position ?? 0) * Number(q.impressions);
    if (x.queries.length < 8) x.queries.push(q.key);
    out.set(id, x);
  };
  type Row = { key: string; clicks: number; impressions: number; avg_position: number | null };
  for (const q of (rows.data ?? []) as Row[]) {
    if (!q.key || BRAND.test(q.key)) continue;
    const m = index ? findPlace(index, q.key) : null;
    if (m) {
      const p = m.place;
      if (p.country !== "es") continue; // Dubai comes later
      if (p.town && withPage.has(p.label)) {
        // A community or residence inside a town with a page ("cerros del aguila mijas").
        const rest = nameWords(m.rest);
        if (rest.split(" ").length >= 2)
          add(
            {
              subject: `${titleCase(rest)} (${p.label})`,
              kind: "nearby",
              region: p.region,
              homes: p.available,
            },
            q,
          );
        continue;
      }
      const kind = p.available >= MIN_HOMES ? (p.town ? "town" : "zone") : "nearby";
      add({ subject: p.label, kind, region: p.region, homes: p.available }, q);
      continue;
    }
    const other = OTHER_REGIONS.find(([, re]) => re.test(q.key));
    if (other && BUYING.test(q.key))
      add({ subject: other[0], kind: "compare", region: null, homes: 0 }, q);
  }
  return [...out.values()]
    .map(({ posSum, ...x }) => ({ ...x, position: x.impressions ? posSum / x.impressions : null }))
    .sort((a, b) => b.impressions - a.impressions);
}
