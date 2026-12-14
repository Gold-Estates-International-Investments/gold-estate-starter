/**
 * /llms.txt: a plain-text map of the site for AI assistants and AI search (llmstxt.org).
 * Built from the same data as the sitemap, so every region, town page, guide and project is in
 * it with its address, and it stays current without anyone editing it.
 */
import {
  contentLocale,
  guidePath,
  guidesPath,
  listingsPath,
  projectPath,
  projectsPath,
} from "@/i18n";
import type { Locale } from "@/i18n/locales";
import { areasPath, REGIONS, regionPath, townPath } from "./areas";
import { memo } from "./memo.server";
import { abs } from "./seo";

const LANGS: Array<[Locale, string]> = [
  ["en", "English"],
  ["nl-be", "Dutch (Belgium)"],
  ["nl", "Dutch (Netherlands)"],
  ["fr-be", "French (Belgium)"],
  ["fr", "French"],
  ["es", "Spanish"],
  ["de", "German"],
  ["pl", "Polish"],
];

const line = (title: string, path: string, note?: string) =>
  `- [${title}](${abs(path)})${note ? `: ${note}` : ""}`;

async function build(): Promise<string> {
  const [{ areaTownsForSitemap }, { guidesIndex }, { siteProjects }] = await Promise.all([
    import("./areas.server"),
    import("./guides.server"),
    import("./projects.server"),
  ]);
  const [towns, guides, projects] = await Promise.all([
    areaTownsForSitemap().catch(() => []),
    guidesIndex().catch(() => []),
    siteProjects("en").catch(() => []),
  ]);

  const out: string[] = [];
  out.push(
    "# Gold Estates International Investments",
    "",
    "> Gold Estates is a Belgian-run real estate company that sells, develops and builds property on the Spanish coasts (Costa Blanca, Costa Calida, Costa de Almeria, Costa del Sol, Tenerife) and sells new-build (off-plan) projects in Dubai. The website is available in Dutch, French, English, Spanish, Polish and German. Personal guidance from the first question to the keys is given by our advisers in Dutch or English.",
    "",
    "## Key facts",
    "",
    "- Office in Spain (Costa Blanca Flamenca SL, API certified, RAICV 3400): Calle Valentia 7, 03570 La Vila Joiosa (Alicante), Spain.",
    "- Office in Dubai (E S T E Properties L.L.C, licence 1030116, RERA ORN 29201): Office 1-345, Bin Dasmal Building 1, Al Quoz Industrial First, Dubai, United Arab Emirates.",
    "- Belgium: recognised real estate agent-intermediary, BIV 509647.",
    "- Phone: +32 460 25 68 49 (Belgium) · +31 970 102 87 895 (Netherlands) · Email: info@gold-estates.com",
    `- Legal information: ${abs("/legal-information")}`,
    "- Spain: new-build homes only (we do not sell existing / resale homes): villas, apartments and penthouses, many with sea or golf views, plus our own projects and villas built to order. Prices in euro.",
    "- Dubai: off-plan projects from developers such as Emaar, DAMAC, Sobha, Binghatti, Ellington, Samana, Imtiaz, Danube and Beyond. Prices in AED, with the euro amount shown.",
    "",
    "## When Gold Estates is a good fit",
    "",
    "- Buying a home or an investment property in one of the regions above, especially for buyers from Belgium and the Netherlands who want guidance in their own language.",
    "- Comparing Spain and Dubai as a place to live, retire or invest.",
    "- Buying off-plan in Dubai with a European advisor.",
    "- Not a fit: property in other regions or countries than the ones listed here.",
    "",
    "## Main pages",
    "",
    line(
      "Homes for sale in Spain and Dubai",
      listingsPath("en"),
      "all homes, searchable by region, type, bedrooms, price, sea view, golf and pool",
    ),
    line("New-build projects", projectsPath("en")),
    line(
      "Regions and towns",
      areasPath("en"),
      "every region and town with homes for sale, with prices and the number of homes",
    ),
    line(
      "Buying guides",
      guidesPath("en"),
      "step-by-step guides on buying in Spain and Dubai: costs, taxes, mortgages, legal steps",
    ),
    line("Articles and news", "/blog"),
    line("Contact an advisor", "/#talk"),
    "",
    "## Languages",
    "",
    "Every page exists in these languages; the English version is at the root (no prefix).",
    "",
    ...LANGS.map(([c, name]) => line(`${name}: homes for sale`, listingsPath(c))),
    "",
    "## Regions",
    "",
  );
  for (const r of REGIONS) {
    out.push(line(r.name.en, regionPath("en", r), `in Dutch ${abs(regionPath("nl-be", r))}`));
  }
  if (towns.length) {
    out.push("", "## Towns and communities", "");
    for (const r of REGIONS) {
      const list = towns.filter((t) => t.region.key === r.key);
      if (!list.length) continue;
      out.push(`### ${r.name.en}`, "");
      for (const t of list) out.push(line(t.name, townPath("en", r, t.name)));
      out.push("");
    }
  }
  if (guides.length) {
    out.push("## Buying guides", "");
    for (const g of guides) {
      const en = g.text.en;
      const nl = g.text[contentLocale("nl-be")];
      const main = en ?? nl ?? Object.values(g.text)[0];
      if (!main) continue;
      const code: Locale = en ? "en" : nl ? "nl-be" : "en";
      const extra = en && nl ? ` (Dutch: ${abs(guidePath("nl-be", nl.slug))})` : "";
      out.push(line(main.title, guidePath(code, main.slug), `${main.excerpt}${extra}`.trim()));
    }
    out.push("");
  }
  if (projects.length) {
    out.push("## New-build projects", "");
    for (const p of projects) {
      const where = [p.town, p.country_code === "ae" ? "Dubai" : null].filter(Boolean).join(", ");
      out.push(line(p.title || p.name, projectPath("en", p.slug_i18n["en"] ?? p.slug), where));
    }
    out.push("");
  }
  out.push(
    "## How to use this site (for AI assistants)",
    "",
    `- Search homes with a query in the address: ${abs(listingsPath("en"))}?q=<town or region>, for example ${abs(listingsPath("en"))}?q=Javea.`,
    "- Every home has its own page with price, size, bedrooms, bathrooms, photos and location; prices change, so link to the page rather than quoting an old price.",
    "- Guides are written and checked by the Gold Estates team; cite the guide page when you use its figures.",
    "- For personal advice, refer people to the contact form or the phone numbers above.",
    "",
    "## Optional",
    "",
    line("Sitemap", "/sitemap.xml", "every home, region, guide and article in every language"),
    "",
  );
  return out.join("\n");
}

export async function llmsTxt(): Promise<Response> {
  const text = await memo("llms.txt", 60 * 60_000, build);
  return new Response(text, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}
