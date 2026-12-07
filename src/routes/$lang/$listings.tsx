import { createFileRoute, notFound } from "@tanstack/react-router";
import {
  listingsHead,
  ListingsView,
  loadListingsPage,
  searchSchema,
} from "@/components/listings/listings-page";
import { guidesHead, GuidesView } from "@/components/guides/guides-page";
import { legalHead, LegalView } from "@/components/legal/legal-page";
import { teamHead, TeamView } from "@/components/team/team-page";
import { privacyHead, PrivacyView } from "@/components/legal/privacy-page";
import { projectsHead, ProjectsView } from "@/components/projects/projects-page";
import {
  contentLocale,
  localeForGuides,
  localeForLegal,
  localeForPrivacy,
  localeForListings,
  localeForProjects,
  localeForTeam,
  type Locale,
} from "@/i18n";
import { getGuides } from "@/lib/guides.functions";
import { AreasView, areasHead } from "@/components/areas/area-page";
import { localeForAreas } from "@/lib/areas";
import { getAreasOverview } from "@/lib/areas.functions";
import { getProjects } from "@/lib/projects.functions";
import { localeForPartners, partnersHead, PartnersView } from "@/components/partners/partner-page";
import { getPartners } from "@/lib/partners.functions";

/**
 * Second-level pages in the other languages (English lives at /properties and /projects):
 * - listings: /nl/aanbod, /fr/biens, /de/immobilien, …
 * - projects: /nl-be/projecten, /fr-be/projets, /es/proyectos, …
 * - guides:   /nl/gidsen, /es/guias, /de/ratgeber, …
 * - legal:    /nl/wettelijke-informatie, /fr/informations-legales, …
 * - team:     /nl-be/team, /fr/equipe, /es/equipo, /pl/zespol
 * - regions:  /nl-be/regios, /fr/regions, /es/regiones, … (src/components/areas)
 */
export const Route = createFileRoute("/$lang/$listings")({
  validateSearch: searchSchema,
  beforeLoad: ({ params }) => {
    if (
      !params.lang ||
      (!localeForListings(params.lang, params.listings) &&
        !localeForProjects(params.lang, params.listings) &&
        !localeForGuides(params.lang, params.listings) &&
        !localeForLegal(params.lang, params.listings) &&
        !localeForTeam(params.lang, params.listings) &&
        !localeForAreas(params.lang, params.listings) &&
        !localeForPartners(params.lang, params.listings) &&
        !localeForPrivacy(params.lang, params.listings))
    )
      throw notFound();
  },
  loaderDeps: ({ search }) => search,
  loader: async ({ params, deps }) => {
    if (localeForLegal(params.lang, params.listings)) return { kind: "legal" as const };
    if (localeForTeam(params.lang, params.listings)) return { kind: "team" as const };
    if (localeForPartners(params.lang, params.listings))
      return { kind: "partners" as const, partners: await getPartners() };
    const areas = localeForAreas(params.lang, params.listings);
    if (areas)
      return { kind: "areas" as const, areas: await getAreasOverview({ data: { code: areas } }) };
    if (localeForPrivacy(params.lang, params.listings)) return { kind: "privacy" as const };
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
    const team = localeForTeam(params.lang, params.listings);
    if (team) return teamHead(team);
    const partners = localeForPartners(params.lang, params.listings);
    if (partners) return partnersHead(partners);
    const areas = localeForAreas(params.lang, params.listings);
    if (areas) return areasHead(areas);
    const privacy = localeForPrivacy(params.lang, params.listings);
    if (privacy) return privacyHead(privacy);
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
  if (data.kind === "team") return <TeamView />;
  if (data.kind === "partners") return <PartnersView partners={data.partners} />;
  if (data.kind === "areas") return <AreasView data={data.areas} />;
  if (data.kind === "privacy") return <PrivacyView />;
  return data.kind === "projects" ? (
    <ProjectsView projects={data.projects} />
  ) : (
    <ListingsView initial={data.initial} />
  );
}
