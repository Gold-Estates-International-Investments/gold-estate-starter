/**
 * Loading a home or project page from its address, shared by the routes with and without the
 * keywords (/nl/aanbod/<reference> and /nl/aanbod/<reference>/<keywords>, same for projects).
 *
 * The first part is the fixed key (the full reference, or the project key); whatever follows
 * (old title words, outdated keywords, nothing) gets exactly one 301 to the page's fixed address
 * (db/pms/089), with the query string kept (utm, gv …).
 */
import { notFound, redirect } from "@tanstack/react-router";
import { projectSlug } from "@/components/projects/projects-page";
import { contentLocale, projectPath, propertyPath, referenceFromSlug, type Locale } from "@/i18n";
import { getProperty } from "./listings.functions";
import { projectHrefFor } from "./project-link";
import { getProject, getProjects } from "./projects.functions";

const withQuery = (path: string, searchStr: string | undefined) =>
  searchStr && searchStr !== "?"
    ? `${path}${searchStr.startsWith("?") ? "" : "?"}${searchStr}`
    : path;

export async function loadPropertyPage(
  locale: Locale,
  slug: string,
  current: string,
  searchStr?: string,
) {
  const reference = referenceFromSlug(slug);
  if (!reference) throw notFound();
  // The home and the project list (for the link to its project) at the same time.
  const projects = getProjects({ data: { locale: contentLocale(locale) } });
  projects.catch(() => {});
  const p = await getProperty({ data: { reference, locale: contentLocale(locale) } });
  if (!p) throw notFound();
  // One address per home: the reference and its fixed keywords, never the title.
  const canonical = propertyPath(locale, p.reference, p.urlSlugs);
  if (current !== canonical)
    throw redirect({ href: withQuery(canonical, searchStr), statusCode: 301 });
  return {
    kind: "property" as const,
    p,
    locale,
    projectHref: await projectHrefFor(p.project, locale, projects),
  };
}

export async function loadProjectPage(
  locale: Locale,
  slug: string,
  current: string,
  searchStr?: string,
) {
  const project = await getProject({ data: { slug, locale: contentLocale(locale) } });
  if (!project) throw notFound();
  const canonical = projectPath(locale, projectSlug(project, locale));
  if (current !== canonical)
    throw redirect({ href: withQuery(canonical, searchStr), statusCode: 301 });
  return { kind: "project" as const, project, locale };
}
