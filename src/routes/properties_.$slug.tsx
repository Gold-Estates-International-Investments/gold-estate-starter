import { createFileRoute } from "@tanstack/react-router";
import { propertyHead, PropertyView } from "@/components/listings/property-page";
import { loadPropertyPage } from "@/lib/detail-routes";

/**
 * A home in English without its keywords (/properties/ge-app-malag-i7683, or an old address
 * with the title): one 301 to its fixed address (properties_.$slug_.$words.tsx).
 */
export const Route = createFileRoute("/properties_/$slug")({
  loader: ({ params, location }) =>
    loadPropertyPage("en", params.slug, `/properties/${params.slug}`, location.searchStr),
  head: ({ loaderData }) => propertyHead("en", loaderData?.p ?? null),
  component: Page,
  notFoundComponent: () => <PropertyView p={null} />,
});

function Page() {
  const { p, projectHref } = Route.useLoaderData();
  return <PropertyView p={p} projectHref={projectHref} />;
}
