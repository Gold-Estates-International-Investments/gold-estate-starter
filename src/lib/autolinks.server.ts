/**
 * Link targets per language for src/lib/autolinks.ts: the pillar guides first (21 Dec 2026:
 * Google needs internal links to the pages that must rank for the main search terms), then
 * town and region pages. Kept 30 min.
 */
import type { Locale } from "@/i18n/locales";
import { REGIONS, regionPath, townPath } from "./areas";
import { addLinks, cleanTargets, type LinkTarget } from "./autolinks";
import { memo } from "./memo.server";

/**
 * The words that point to each pillar guide (Dutch only: the pillar guides are written for
 * Belgian and Dutch buyers). The guide is found by its cover photo guides/pillar-<key>.jpg
 * (scripts/pms-import/write-guide.mjs PILLARS); longest phrase first.
 */
export const PILLAR_TERMS: Record<string, string[]> = {
  "huis-kopen-spanje": [
    "woning kopen in Spanje",
    "woning in Spanje kopen",
    "huis kopen in Spanje",
    "huis in Spanje kopen",
    "huis kopen Spanje",
  ],
  "appartement-kopen-dubai": [
    "appartement kopen in Dubai",
    "appartement in Dubai kopen",
    "appartement kopen Dubai",
  ],
  "investeren-dubai-vastgoed": [
    "investeren in vastgoed in Dubai",
    "investeren in Dubai vastgoed",
    "investeren in Dubai",
    "beleggen in Dubai",
  ],
  "villa-kopen-spanje": ["villa kopen in Spanje", "villa in Spanje kopen"],
  "nieuwbouw-spanje": ["nieuwbouw in Spanje", "nieuwbouw Spanje"],
  "off-plan-dubai": ["off-plan kopen in Dubai", "off-plan in Dubai", "off plan Dubai"],
  "huis-kopen-costa-blanca": [
    "woning kopen aan de Costa Blanca",
    "huis kopen aan de Costa Blanca",
    "huis kopen Costa Blanca",
  ],
  "tweede-verblijf-spanje": ["tweede verblijf in Spanje", "tweede verblijf Spanje"],
  // Second and third series (29-30 Dec 2026). A pillar missing here still gets its own key as
  // a phrase ("huis kopen tenerife"), see pillarPhrases.
  "huis-kopen-tenerife": ["huis kopen op Tenerife", "huis kopen Tenerife", "woning op Tenerife"],
  "huis-kopen-dubai": ["huis kopen in Dubai", "huis in Dubai kopen", "villa kopen in Dubai"],
  "huis-kopen-costa-del-sol": [
    "huis kopen aan de Costa del Sol",
    "woning kopen aan de Costa del Sol",
    "huis kopen Costa del Sol",
  ],
  "golden-visa-dubai": ["golden visa in Dubai", "golden visa Dubai", "gouden visum"],
  "wonen-in-dubai": ["wonen in Dubai", "verhuizen naar Dubai"],
  "huis-kopen-costa-calida": [
    "huis kopen aan de Costa Cálida",
    "huis kopen in Murcia",
    "huis kopen Costa Calida",
  ],
  "pensioen-in-spanje": ["met pensioen in Spanje", "pensioen in Spanje"],
  "appartement-kopen-costa-blanca": [
    "appartement kopen aan de Costa Blanca",
    "appartement aan de Costa Blanca",
  ],
  "huis-kopen-aan-zee-spanje": ["huis aan zee in Spanje", "huis kopen aan zee"],
  "vakantiewoning-kopen-spanje": ["vakantiewoning kopen in Spanje", "vakantiewoning in Spanje"],
  "overwinteren-spanje": ["overwinteren in Spanje", "overwinteren Spanje"],
  "vastgoed-spanje": ["vastgoed in Spanje", "vastgoed Spanje"],
  "huis-kopen-andalusie": ["huis kopen in Andalusië", "woning in Andalusië"],
};

/** The phrases for a pillar key: the list above, else the key itself ("huis kopen tenerife"). */
export function pillarPhrases(key: string): string[] {
  return PILLAR_TERMS[key] ?? (key.includes("-") ? [key.replace(/-/g, " ")] : []);
}

async function pillarTargets(code: Locale): Promise<LinkTarget[]> {
  if (code !== "nl" && code !== "nl-be") return [];
  try {
    const [{ guidesIndex }, { guidePath }] = await Promise.all([
      import("./guides.server"),
      import("@/i18n"),
    ]);
    const out: LinkTarget[] = [];
    for (const g of await guidesIndex()) {
      const key = /\/guides\/pillar-([a-z-]+)\./.exec(g.image)?.[1];
      const terms = key ? pillarPhrases(key) : undefined;
      const text = g.text[code] ?? g.text[code === "nl" ? "nl-be" : "nl"];
      if (!terms?.length || !text) continue;
      const path = guidePath(code, text.slug);
      for (const term of terms) out.push({ term, path, ci: true });
    }
    return out.sort((a, b) => b.term.length - a.term.length);
  } catch {
    return [];
  }
}

export function linkTargets(code: Locale): Promise<LinkTarget[]> {
  return memo(`autolinks:${code}`, 30 * 60_000, async () => {
    const { areaTownsForSitemap } = await import("./areas.server");
    const towns = await areaTownsForSitemap();
    return [
      ...(await pillarTargets(code)),
      ...cleanTargets([
        ...REGIONS.map((r) => ({ term: r.name[code], path: regionPath(code, r) })),
        ...towns.map((x) => ({ term: x.name, path: townPath(code, x.region, x.name) })),
      ]),
    ];
  });
}

/** The text with its internal links; the text unchanged when anything goes wrong. */
export async function withLinks(
  html: string,
  code: Locale,
  opts: { self?: string | null; max?: number } = {},
): Promise<string> {
  try {
    return addLinks(html, await linkTargets(code), opts).html;
  } catch (err) {
    console.error("autolinks failed:", err);
    return html;
  }
}

/** The pillar guide for each region's town pages (2 Jan 2027), first one that is online wins. */
const REGION_PILLARS: Record<string, string[]> = {
  "costa-blanca-north": ["huis-kopen-costa-blanca", "appartement-kopen-costa-blanca"],
  "costa-blanca-south": ["huis-kopen-costa-blanca", "appartement-kopen-costa-blanca"],
  "costa-calida": ["huis-kopen-costa-calida", "nieuwbouw-spanje"],
  "costa-del-sol": ["huis-kopen-costa-del-sol", "huis-kopen-andalusie", "villa-kopen-spanje"],
  "costa-de-almeria": ["huis-kopen-andalusie", "huis-kopen-aan-zee-spanje", "huis-kopen-spanje"],
  tenerife: ["huis-kopen-tenerife"],
  dubai: ["appartement-kopen-dubai", "huis-kopen-dubai", "investeren-dubai-vastgoed"],
};

/**
 * A closing line for a Dutch town introduction that links the region's pillar guide, so each
 * of the 150+ town pages passes its weight to the page that must rank for the main search
 * term. Empty for other languages or when no such guide is online.
 */
export async function regionPillarLine(code: Locale, region: string): Promise<string> {
  if (code !== "nl" && code !== "nl-be") return "";
  try {
    const [{ guidesIndex }, { guidePath }] = await Promise.all([
      import("./guides.server"),
      import("@/i18n"),
    ]);
    const all = await guidesIndex();
    for (const key of REGION_PILLARS[region] ?? []) {
      const g = all.find((x) => x.image.includes(`/guides/pillar-${key}.`));
      const text = g && (g.text[code] ?? g.text[code === "nl" ? "nl-be" : "nl"]);
      if (!text) continue;
      const esc = (s: string) =>
        s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
      return `<p>Alles over kopen in deze regio lees je in onze gids <a href="${esc(guidePath(code, text.slug))}">${esc(text.title)}</a>.</p>`;
    }
  } catch {
    // no line
  }
  return "";
}
