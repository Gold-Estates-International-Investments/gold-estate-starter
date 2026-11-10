import { createFileRoute, notFound } from "@tanstack/react-router";
import {
  listingsHead,
  ListingsView,
  loadListingsPage,
  searchSchema,
} from "@/components/listings/listings-page";
import { localeForListings, type Locale } from "@/i18n";

/** Listings page in the other languages: /nl/aanbod, /fr/biens, /de/immobilien, … */
export const Route = createFileRoute("/$lang/$listings")({
  validateSearch: searchSchema,
  beforeLoad: ({ params }) => {
    // Only the listings word of that language (and never English, which lives at /properties).
    if (!params.lang || !localeForListings(params.lang, params.listings)) throw notFound();
  },
  loaderDeps: ({ search }) => search,
  loader: ({ params, deps }) =>
    loadListingsPage(localeForListings(params.lang, params.listings) as Locale, deps),
  head: ({ params, match }) =>
    listingsHead(localeForListings(params.lang, params.listings) ?? "en", match.search),
  component: Page,
});

function Page() {
  return <ListingsView initial={Route.useLoaderData()} />;
}
