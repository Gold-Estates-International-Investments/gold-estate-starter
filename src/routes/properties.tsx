import { createFileRoute } from "@tanstack/react-router";
import {
  listingsHead,
  ListingsView,
  loadListingsPage,
  searchSchema,
} from "@/components/listings/listings-page";

/** Listings page in English (the default language lives at the root). */
export const Route = createFileRoute("/properties")({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => loadListingsPage("en", deps),
  head: ({ match }) => listingsHead("en", match.search),
  component: Page,
});

function Page() {
  return <ListingsView initial={Route.useLoaderData()} />;
}
