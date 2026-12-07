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
import { getGuide, getGuideByOldSlug, getGuides } from "@/lib/guides.functions";
import { RegionView, regionHead } from "@/components/areas/area-page";
import { localeForAreas, regionBySlug } from "@/lib/areas";
import { getRegionPage } from "@/lib/areas.functions";
import { getProperty } from "@/lib/listings.functions";
import { projectHrefFor } from "@/lib/project-link";
import { getProject, getProjects } from "@/lib/projects.functions";
import {
  localeForPartners,
  partnerHead,
  partnerLocale,
  partnerPath,
  PartnerView,
} from "@/components/partners/partner-page";
import { getPartner } from "@/lib/partners.functions";

/**
 * Detail pages in the other languages:
 * - a property: /nl/aanbod/ge-app-alica-i13755-…
 * - a project:  /nl-be/projecten/pure-sea-…
 * - a guide:    /nl/gidsen/een-woning-kopen-in-spanje
 * - a region:   /nl-be/regios/costa-blanca-noord
 */
export const Route = createFileRoute("/$lang/$listings_/$slug")({
  loader: async ({ params, location }) => {
    const current = `/${params.lang}/${params.listings}/${params.slug}`;
    const partnerSite = localeForPartners(params.lang, params.listings);
    if (partnerSite) {
      // A concept opens only with its preview token (?voorbeeld=…, from the proposal mail).
      const raw = (location.search as { voorbeeld?: unknown }).voorbeeld;
      const token = typeof raw === "string" ? raw : undefined;
      const partner = await getPartner({ data: { slug: params.slug, token } });
      if (!partner) throw notFound();
      const code = partnerLocale(partner);
      const canonical = partnerPath(code, partner.slug);
      if (current !== canonical)
        throw redirect({
          href: `${canonical}${token ? `?voorbeeld=${token}` : ""}`,
          statusCode: 301,
        });
      return { kind: "partner" as const, partner, locale: code };
    }
    const guideLocale = localeForGuides(params.lang, params.listings);
    if (guideLocale) {
      const [g, others] = await Promise.all([
        getGuide({ data: { slug: params.slug, locale: guideLocale } }),
        getGuides(),
      ]);
      if (!g) {
        // An address that changed after publication: one 301 to the guide's current address.
        const moved = await getGuideByOldSlug({ data: { slug: params.slug } });
        if (moved) throw redirect({ href: guideHref(moved, guideLocale), statusCode: 301 });
        throw notFound();
      }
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
    if (loaderData?.kind === "partner") return partnerHead(loaderData.locale, loaderData.partner);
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
  if (data.kind === "partner") return <PartnerView p={data.partner} />;
  if (data.kind === "region") return <RegionView r={data.r} data={data.region} />;
  return data.kind === "project" ? (
    <ProjectView p={data.project} />
  ) : (
    <PropertyView p={data.p} projectHref={data.projectHref} />
  );
}
