import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { propertyHead, PropertyView } from "@/components/listings/property-page";
import {
  contentLocale,
  localeForListings,
  propertyPath,
  referenceFromSlug,
  type Locale,
} from "@/i18n";
import { getProperty } from "@/lib/listings.functions";

/** Property detail page in the other languages: /nl/aanbod/ge-app-alica-i13755-… */
export const Route = createFileRoute("/$lang/$listings_/$slug")({
  loader: async ({ params }) => {
    const locale = localeForListings(params.lang, params.listings) as Locale | undefined;
    const reference = referenceFromSlug(params.slug);
    if (!locale || !reference) throw notFound();
    const p = await getProperty({ data: { reference, locale: contentLocale(locale) } });
    if (!p) throw notFound();
    const canonical = propertyPath(
      locale,
      p.reference,
      p.titles[contentLocale(locale)] ?? p.text?.title,
    );
    const current = `/${params.lang}/${params.listings}/${params.slug}`;
    if (current !== canonical) throw redirect({ href: canonical, statusCode: 301 });
    return { p, locale };
  },
  head: ({ loaderData, params }) =>
    propertyHead(
      loaderData?.locale ?? (localeForListings(params.lang, params.listings) as Locale) ?? "en",
      loaderData?.p ?? null,
    ),
  component: Page,
  notFoundComponent: () => <PropertyView p={null} />,
});

function Page() {
  return <PropertyView p={Route.useLoaderData().p} />;
}
