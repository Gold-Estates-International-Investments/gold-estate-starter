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
};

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
      const terms = key ? PILLAR_TERMS[key] : undefined;
      const text = g.text[code] ?? g.text[code === "nl" ? "nl-be" : "nl"];
      if (!terms || !text) continue;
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
