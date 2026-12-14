import { createFileRoute, notFound } from "@tanstack/react-router";
import { TownView, townHead } from "@/components/areas/area-page";
import { propertyHead, PropertyView } from "@/components/listings/property-page";
import { projectHead, ProjectView } from "@/components/projects/project-page";
import { localeForListings, localeForProjects, type Locale } from "@/i18n";
import { localeForAreas, regionBySlug } from "@/lib/areas";
import { getTownPage } from "@/lib/areas.functions";
import { getTownRubrics } from "@/lib/rubrics.functions";
import { missingTown } from "@/lib/area-redirect";
import { loadProjectPage, loadPropertyPage } from "@/lib/detail-routes";

/**
 * Three-part addresses in the other languages:
 * - a home:    /nl/aanbod/ge-app-malag-i7683/nieuwbouw-appartement-estepona (fixed address)
 * - a project: /nl/projecten/ge-blr/blue-line-residence-nieuwbouw-benidorm (fixed address)
 * - a town:    /nl-be/regios/costa-blanca-noord/javea
 */
export const Route = createFileRoute("/$lang/$listings_/$slug_/$town")({
  loader: async ({ params, location }) => {
    const current = `/${params.lang}/${params.listings}/${params.slug}/${params.town}`;
    const listingsLocale = localeForListings(params.lang, params.listings);
    if (listingsLocale)
      return loadPropertyPage(listingsLocale, params.slug, current, location.searchStr);
    const projectLocale = localeForProjects(params.lang, params.listings);
    if (projectLocale)
      return loadProjectPage(projectLocale, params.slug, current, location.searchStr);
    const code = localeForAreas(params.lang, params.listings);
    const r = code ? regionBySlug(code, params.slug) : undefined;
    if (!code || !r) throw notFound();
    const ok = /^[a-z0-9-]{2,60}$/.test(params.town);
    const [town, rubrics] = ok
      ? await Promise.all([
          getTownPage({ data: { code, key: r.key, slug: params.town } }),
          getTownRubrics({ data: { slug: params.town } }).catch(() => []),
        ])
      : [null, []];
    if (!town) return missingTown(code, r, params.town);
    return { kind: "town" as const, code, r, town, rubrics };
  },
  head: ({ loaderData, params }) => {
    if (loaderData?.kind === "town")
      return townHead(loaderData.code, loaderData.r, loaderData.town);
    if (loaderData?.kind === "project") return projectHead(loaderData.locale, loaderData.project);
    if (loaderData?.kind === "property") return propertyHead(loaderData.locale, loaderData.p);
    const listings = localeForListings(params.lang, params.listings) as Locale | undefined;
    return listings ? propertyHead(listings, null) : { meta: [] };
  },
  component: Page,
  notFoundComponent: NotFound,
});

function NotFound() {
  const { lang, listings } = Route.useParams();
  return localeForListings(lang, listings) ? <PropertyView p={null} /> : null;
}

function Page() {
  const data = Route.useLoaderData();
  if (data.kind === "property") return <PropertyView p={data.p} projectHref={data.projectHref} />;
  if (data.kind === "project") return <ProjectView p={data.project} />;
  return <TownView r={data.r} data={data.town} rubrics={data.rubrics} />;
}
