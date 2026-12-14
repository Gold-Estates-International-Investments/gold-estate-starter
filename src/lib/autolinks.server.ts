/** Link targets per language for src/lib/autolinks.ts: town and region pages. Kept 30 min. */
import type { Locale } from "@/i18n/locales";
import { REGIONS, regionPath, townPath } from "./areas";
import { addLinks, cleanTargets, type LinkTarget } from "./autolinks";
import { memo } from "./memo.server";

export function linkTargets(code: Locale): Promise<LinkTarget[]> {
  return memo(`autolinks:${code}`, 30 * 60_000, async () => {
    const { areaTownsForSitemap } = await import("./areas.server");
    const towns = await areaTownsForSitemap();
    return cleanTargets([
      ...REGIONS.map((r) => ({ term: r.name[code], path: regionPath(code, r) })),
      ...towns.map((x) => ({ term: x.name, path: townPath(code, x.region, x.name) })),
    ]);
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
