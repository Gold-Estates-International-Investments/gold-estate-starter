import { createFileRoute, notFound } from "@tanstack/react-router";
import {
  listingsHead,
  ListingsView,
  loadListingsPage,
  searchSchema,
} from "@/components/listings/listings-page";
import { projectsHead, ProjectsView } from "@/components/projects/projects-page";
import { contentLocale, localeForListings, localeForProjects, type Locale } from "@/i18n";
import { getProjects } from "@/lib/projects.functions";

/**
 * Second-level pages in the other languages (English lives at /properties and /projects):
 * - listings: /nl/aanbod, /fr/biens, /de/immobilien, …
 * - projects: /nl-be/projecten, /fr-be/projets, /es/proyectos, …
 */
export const Route = createFileRoute("/$lang/$listings")({
  validateSearch: searchSchema,
  beforeLoad: ({ params }) => {
    if (
      !params.lang ||
      (!localeForListings(params.lang, params.listings) &&
        !localeForProjects(params.lang, params.listings))
    )
      throw notFound();
  },
  loaderDeps: ({ search }) => search,
  loader: async ({ params, deps }) => {
    const projects = localeForProjects(params.lang, params.listings);
    if (projects)
      return {
        kind: "projects" as const,
        projects: await getProjects({ data: { locale: contentLocale(projects) } }),
      };
    return {
      kind: "listings" as const,
      initial: await loadListingsPage(
        localeForListings(params.lang, params.listings) as Locale,
        deps,
      ),
    };
  },
  head: ({ params, match }) => {
    const projects = localeForProjects(params.lang, params.listings);
    if (projects) return projectsHead(projects);
    return listingsHead(localeForListings(params.lang, params.listings) ?? "en", match.search);
  },
  component: Page,
});

function Page() {
  const data = Route.useLoaderData();
  return data.kind === "projects" ? (
    <ProjectsView projects={data.projects} />
  ) : (
    <ListingsView initial={data.initial} />
  );
}
