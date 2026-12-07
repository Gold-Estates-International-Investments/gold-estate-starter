import { createFileRoute, notFound } from "@tanstack/react-router";
import { TypeView, typeHead } from "@/components/areas/area-page";
import { localeForAreas, regionBySlug, typeBySlug } from "@/lib/areas";
import { getTownPage, getTownTypePage } from "@/lib/areas.functions";
import { missingTown, missingType } from "@/lib/area-redirect";

/** A type page: /nl-be/regios/costa-blanca-noord/calpe/villas, … */
export const Route = createFileRoute("/$lang/$listings_/$slug_/$town_/$type")({
  loader: async ({ params }) => {
    const code = localeForAreas(params.lang, params.listings);
    const r = code ? regionBySlug(code, params.slug) : undefined;
    const type = code ? typeBySlug(code, params.type) : undefined;
    if (!code || !r) throw notFound();
    const town = /^[a-z0-9-]{2,60}$/.test(params.town)
      ? await getTownPage({ data: { code, key: r.key, slug: params.town } })
      : null;
    if (!town) return missingTown(code, r, params.town);
    const page = type
      ? await getTownTypePage({ data: { code, key: r.key, slug: params.town, type } })
      : null;
    if (!page) return missingType(code, r, params.town);
    return { code, r, page };
  },
  head: ({ loaderData }) =>
    loaderData ? typeHead(loaderData.code, loaderData.r, loaderData.page) : { meta: [] },
  component: Page,
});

function Page() {
  const { r, page } = Route.useLoaderData();
  return <TypeView r={r} data={page} />;
}
