import { createFileRoute, notFound } from "@tanstack/react-router";
import { PlaceView, placeHead } from "@/components/areas/place-page";
import { localeForAreas, regionBySlug } from "@/lib/areas";
import { getTownPage } from "@/lib/areas.functions";
import { missingTown, missingType } from "@/lib/area-redirect";
import { rubricBySlug } from "@/lib/rubrics";
import { getPlacePage } from "@/lib/rubrics.functions";

/** A guide page about one place (db/pms/098): /nl-be/regios/costa-blanca-noord/calpe/hotels/hotel-bahia. */
export const Route = createFileRoute("/$lang/$listings_/$slug_/$town_/$type_/$place")({
  loader: async ({ params }) => {
    const code = localeForAreas(params.lang, params.listings);
    const r = code ? regionBySlug(code, params.slug) : undefined;
    const rubric = code ? rubricBySlug(code, params.type) : undefined;
    if (!code || !r || !rubric || !/^[a-z0-9-]{2,60}$/.test(params.place)) throw notFound();
    const town = /^[a-z0-9-]{2,60}$/.test(params.town)
      ? await getTownPage({ data: { code, key: r.key, slug: params.town } })
      : null;
    if (!town) return missingTown(code, r, params.town);
    const place = await getPlacePage({ data: { slug: params.town, rubric, place: params.place } });
    if (!place) return missingType(code, r, params.town);
    return { code, r, town: town.name, homes: town.homes, place };
  },
  head: ({ loaderData }) =>
    loaderData
      ? placeHead(loaderData.code, loaderData.r, loaderData.town, loaderData.place)
      : { meta: [] },
  component: Page,
});

function Page() {
  const d = Route.useLoaderData();
  return <PlaceView r={d.r} town={d.town} data={d.place} homes={d.homes} />;
}
