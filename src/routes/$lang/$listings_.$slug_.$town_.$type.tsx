import { createFileRoute, notFound } from "@tanstack/react-router";
import { TypeView, typeHead } from "@/components/areas/area-page";
import { localeForAreas, regionBySlug, typeBySlug } from "@/lib/areas";
import { getTownTypePage } from "@/lib/areas.functions";

/** A type page: /nl-be/regios/costa-blanca-noord/calpe/villas, … */
export const Route = createFileRoute("/$lang/$listings_/$slug_/$town_/$type")({
  loader: async ({ params }) => {
    const code = localeForAreas(params.lang, params.listings);
    const r = code ? regionBySlug(code, params.slug) : undefined;
    const type = code ? typeBySlug(code, params.type) : undefined;
    if (!code || !r || !type || !/^[a-z0-9-]{2,60}$/.test(params.town)) throw notFound();
    const page = await getTownTypePage({ data: { code, key: r.key, slug: params.town, type } });
    if (!page) throw notFound();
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
