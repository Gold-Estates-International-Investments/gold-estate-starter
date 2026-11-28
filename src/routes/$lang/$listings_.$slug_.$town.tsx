import { createFileRoute, notFound } from "@tanstack/react-router";
import { TownView, townHead } from "@/components/areas/area-page";
import { localeForAreas, regionBySlug } from "@/lib/areas";
import { getTownPage } from "@/lib/areas.functions";

/** A town page in the other languages: /nl-be/regios/costa-blanca-noord/javea, … */
export const Route = createFileRoute("/$lang/$listings_/$slug_/$town")({
  loader: async ({ params }) => {
    const code = localeForAreas(params.lang, params.listings);
    const r = code ? regionBySlug(code, params.slug) : undefined;
    if (!code || !r || !/^[a-z0-9-]{2,60}$/.test(params.town)) throw notFound();
    const town = await getTownPage({ data: { code, key: r.key, slug: params.town } });
    if (!town) throw notFound();
    return { code, r, town };
  },
  head: ({ loaderData }) =>
    loaderData ? townHead(loaderData.code, loaderData.r, loaderData.town) : { meta: [] },
  component: Page,
});

function Page() {
  const { r, town } = Route.useLoaderData();
  return <TownView r={r} data={town} />;
}
