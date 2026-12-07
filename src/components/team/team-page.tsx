import { Talk, Team } from "@/components/home/sections";
import { team } from "@/data/gold-estates";
import { dictionaries, localeHome, teamPath, type Locale } from "@/i18n";
import { personLd } from "@/lib/people";
import { breadcrumbLd, jsonLd, languageLinks, publisherRef, shareMeta } from "@/lib/seo";

/**
 * The team page (/team, /nl-be/team, /fr/equipe …): who works at Gold Estates, with a Person
 * entry per team member. Bylines on guides and articles link to each person's card here.
 */
export function teamHead(code: Locale) {
  const t = dictionaries[code].team;
  const title = `${t.metaTitle} | Gold Estates`;
  const path = teamPath(code);
  return {
    meta: [
      { title },
      { name: "description", content: t.metaDescription },
      ...shareMeta({ code, title, description: t.metaDescription, path }),
    ],
    links: languageLinks(code, teamPath),
    scripts: [
      jsonLd({
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "AboutPage",
            name: t.metaTitle,
            description: t.metaDescription,
            about: publisherRef,
            mainEntity: team.map((m) => personLd(code, m)),
          },
          breadcrumbLd([
            { name: "Gold Estates", path: localeHome(code) },
            { name: t.nav, path },
          ]),
        ],
      }),
    ],
  };
}

export function TeamView() {
  return (
    <main id="top" className="team-page">
      <Team page />
      <Talk />
    </main>
  );
}
