import { createFileRoute, notFound } from "@tanstack/react-router";
import {
  listingsHead,
  ListingsView,
  loadListingsPage,
  searchSchema,
} from "@/components/listings/listings-page";
import { guidesHead, GuidesView } from "@/components/guides/guides-page";
import { legalHead, LegalView } from "@/components/legal/legal-page";
import { projectsHead, ProjectsView } from "@/components/projects/projects-page";
import {
  contentLocale,
  localeForGuides,
  localeForLegal,
  localeForListings,
  localeForProjects,
  type Locale,
} from "@/i18n";
import { getGuides } from "@/lib/guides.functions";
import { getProjects } from "@/lib/projects.functions";

/**
 * Second-level pages in the other languages (English lives at /properties and /projects):
 * - listings: /nl/aanbod, /fr/biens, /de/immobilien, …
 * - projects: /nl-be/projecten, /fr-be/projets, /es/proyectos, …
 * - guides:   /nl/gidsen, /es/guias, /de/ratgeber, …
 * - legal:    /nl/wettelijke-informatie, /fr/informations-legales, …
 */
export const Route = createFileRoute("/$lang/$listings")({
  validateSearch: searchSchema,
  beforeLoad: ({ params }) => {
    if (
      !params.lang ||
      (!localeForListings(params.lang, params.listings) &&
        !localeForProjects(params.lang, params.listings) &&
        !localeForGuides(params.lang, params.listings) &&
        !localeForLegal(params.lang, params.listings))
    )
      throw notFound();
  },
  loaderDeps: ({ search }) => search,
  loader: async ({ params, deps }) => {
    if (localeForLegal(params.lang, params.listings)) return { kind: "legal" as const };
    if (localeForGuides(params.lang, params.listings))
      return { kind: "guides" as const, guides: await getGuides() };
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
    const legal = localeForLegal(params.lang, params.listings);
    if (legal) return legalHead(legal);
    const guides = localeForGuides(params.lang, params.listings);
    if (guides) return guidesHead(guides);
    const projects = localeForProjects(params.lang, params.listings);
    if (projects) return projectsHead(projects);
    return listingsHead(localeForListings(params.lang, params.listings) ?? "en", match.search);
  },
  component: Page,
});

function Page() {
  const data = Route.useLoaderData();
  if (data.kind === "guides") return <GuidesView guides={data.guides} />;
  if (data.kind === "legal") return <LegalView />;
  return data.kind === "projects" ? (
    <ProjectsView projects={data.projects} />
  ) : (
    <ListingsView initial={data.initial} />
  );
}
