import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { propertyHead, PropertyView } from "@/components/listings/property-page";
import { guideHead, guideHref, GuideView } from "@/components/guides/guides-page";
import { projectHead, ProjectView } from "@/components/projects/project-page";
import { projectSlug } from "@/components/projects/projects-page";
import {
  contentLocale,
  localeForGuides,
  localeForListings,
  localeForProjects,
  projectPath,
  propertyPath,
  referenceFromSlug,
  type Locale,
} from "@/i18n";
import { getGuide, getGuides } from "@/lib/guides.functions";
import { RegionView, regionHead } from "@/components/areas/area-page";
import { localeForAreas, regionBySlug } from "@/lib/areas";
import { getRegionPage } from "@/lib/areas.functions";
import { getProperty } from "@/lib/listings.functions";
import { projectHrefFor } from "@/lib/project-link";
import { getProject, getProjects } from "@/lib/projects.functions";

/**
 * Detail pages in the other languages:
 * - a property: /nl/aanbod/ge-app-alica-i13755-…
 * - a project:  /nl-be/projecten/pure-sea-…
 * - a guide:    /nl/gidsen/een-woning-kopen-in-spanje
 * - a region:   /nl-be/regios/costa-blanca-noord
 */
export const Route = createFileRoute("/$lang/$listings_/$slug")({
  loader: async ({ params }) => {
    const current = `/${params.lang}/${params.listings}/${params.slug}`;
    const guideLocale = localeForGuides(params.lang, params.listings);
    if (guideLocale) {
      const [g, others] = await Promise.all([
        getGuide({ data: { slug: params.slug, locale: guideLocale } }),
        getGuides(),
      ]);
      if (!g) throw notFound();
      const canonical = guideHref(g, guideLocale);
      if (current !== canonical) throw redirect({ href: canonical, statusCode: 301 });
      return { kind: "guide" as const, g, others, locale: guideLocale };
    }
    const areaLocale = localeForAreas(params.lang, params.listings);
    if (areaLocale) {
      const r = regionBySlug(areaLocale, params.slug);
      if (!r) throw notFound();
      const region = await getRegionPage({ data: { code: areaLocale, key: r.key } });
      return { kind: "region" as const, r, region, locale: areaLocale };
    }
    const projectLocale = localeForProjects(params.lang, params.listings);
    if (projectLocale) {
      const project = await getProject({
        data: { slug: params.slug, locale: contentLocale(projectLocale) },
      });
      if (!project) throw notFound();
      const canonical = projectPath(projectLocale, projectSlug(project, projectLocale));
      if (current !== canonical) throw redirect({ href: canonical, statusCode: 301 });
      return { kind: "project" as const, project, locale: projectLocale };
    }
    const locale = localeForListings(params.lang, params.listings) as Locale | undefined;
    const reference = referenceFromSlug(params.slug);
    if (!locale || !reference) throw notFound();
    // The home and the project list (for the link to its project) at the same time.
    const projects = getProjects({ data: { locale: contentLocale(locale) } });
    projects.catch(() => {});
    const p = await getProperty({ data: { reference, locale: contentLocale(locale) } });
    if (!p) throw notFound();
    const canonical = propertyPath(
      locale,
      p.reference,
      p.titles[contentLocale(locale)] ?? p.text?.title,
    );
    if (current !== canonical) throw redirect({ href: canonical, statusCode: 301 });
    return {
      kind: "property" as const,
      p,
      locale,
      projectHref: await projectHrefFor(p.project, locale, projects),
    };
  },
  head: ({ loaderData, params }) => {
    if (loaderData?.kind === "guide") return guideHead(loaderData.locale, loaderData.g);
    if (loaderData?.kind === "region")
      return regionHead(loaderData.locale, loaderData.r, loaderData.region);
    if (loaderData?.kind === "project") return projectHead(loaderData.locale, loaderData.project);
    return propertyHead(
      loaderData?.locale ?? (localeForListings(params.lang, params.listings) as Locale) ?? "en",
      loaderData?.kind === "property" ? loaderData.p : null,
    );
  },
  component: Page,
  notFoundComponent: () => <PropertyView p={null} />,
});

function Page() {
  const data = Route.useLoaderData();
  if (data.kind === "guide") return <GuideView g={data.g} others={data.others} />;
  if (data.kind === "region") return <RegionView r={data.r} data={data.region} />;
  return data.kind === "project" ? (
    <ProjectView p={data.project} />
  ) : (
    <PropertyView p={data.p} projectHref={data.projectHref} />
  );
}
