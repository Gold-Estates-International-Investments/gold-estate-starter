import { createFileRoute } from "@tanstack/react-router";
import { propertyHead, PropertyView } from "@/components/listings/property-page";
import { loadPropertyPage } from "@/lib/detail-routes";

/**
 * A home in English at its fixed address:
 * /properties/ge-app-malag-i7683/new-build-apartment-estepona (db/pms/089). Other keywords
 * after the reference get one 301 to this address.
 */
export const Route = createFileRoute("/properties_/$slug_/$words")({
  loader: ({ params, location }) =>
    loadPropertyPage(
      "en",
      params.slug,
      `/properties/${params.slug}/${params.words}`,
      location.searchStr,
    ),
  head: ({ loaderData }) => propertyHead("en", loaderData?.p ?? null),
  component: Page,
  notFoundComponent: () => <PropertyView p={null} />,
});

function Page() {
  const { p, projectHref } = Route.useLoaderData();
  return <PropertyView p={p} projectHref={projectHref} />;
}
