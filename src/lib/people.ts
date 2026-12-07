/**
 * Team members as authors: the byline on guides and articles, and their Person data for search
 * engines and AI assistants (name, job title, photo, employer, link to the team page).
 */
import { team } from "@/data/gold-estates";
import { dictionaries, teamPath, type Locale } from "@/i18n";
import { abs, publisherRef } from "./seo";

export type TeamMember = (typeof team)[number];

/** The team member with this author slug or name, or undefined (e.g. "Gold Estates"). */
export const teamMember = (key: string | null | undefined): TeamMember | undefined =>
  key ? team.find((m) => m.slug === key || m.name === key) : undefined;

/** Anchor of a person on the team page. */
export const personPath = (code: Locale, m: TeamMember) => `${teamPath(code)}#${m.slug}`;

/** schema.org Person, linked to the company. */
export function personLd(code: Locale, m: TeamMember) {
  return {
    "@type": "Person",
    "@id": `${abs(teamPath("en"))}#${m.slug}`,
    name: m.name,
    jobTitle: dictionaries[code].team.roles[m.id],
    image: abs(m.photo),
    url: abs(personPath(code, m)),
    worksFor: publisherRef,
  };
}

/** Author for Article/BlogPosting: the person when known, else the company. */
export const authorLd = (code: Locale, key: string | null | undefined) => {
  const m = teamMember(key);
  return m ? personLd(code, m) : publisherRef;
};
