import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { propertyHead, PropertyView } from "@/components/listings/property-page";
import { propertyPath, referenceFromSlug } from "@/i18n";
import { getProperty } from "@/lib/listings.functions";
import { projectHrefFor } from "@/lib/project-link";
import { getProjects } from "@/lib/projects.functions";

/** Property detail page in English: /properties/ge-app-alica-i13755-sunny-apartment-in-altea */
export const Route = createFileRoute("/properties_/$slug")({
  loader: async ({ params }) => {
    const reference = referenceFromSlug(params.slug);
    if (!reference) throw notFound();
    // The home and the project list (for the link to its project) at the same time.
    const projects = getProjects({ data: { locale: "en" } });
    projects.catch(() => {});
    const p = await getProperty({ data: { reference, locale: "en" } });
    if (!p) throw notFound();
    // One address per home: old or shortened links move to the current one.
    const canonical = propertyPath("en", p.reference, p.titles["en"] ?? p.text?.title);
    if (`/properties/${params.slug}` !== canonical)
      throw redirect({ href: canonical, statusCode: 301 });
    return { p, projectHref: await projectHrefFor(p.project, "en", projects) };
  },
  head: ({ loaderData }) => propertyHead("en", loaderData?.p ?? null),
  component: Page,
  notFoundComponent: () => <PropertyView p={null} />,
});

function Page() {
  const { p, projectHref } = Route.useLoaderData();
  return <PropertyView p={p} projectHref={projectHref} />;
}
