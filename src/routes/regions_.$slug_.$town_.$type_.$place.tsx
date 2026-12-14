import { createFileRoute, notFound } from "@tanstack/react-router";
import { PlaceView, placeHead } from "@/components/areas/place-page";
import { regionBySlug } from "@/lib/areas";
import { getTownPage } from "@/lib/areas.functions";
import { missingTown, missingType } from "@/lib/area-redirect";
import { rubricBySlug } from "@/lib/rubrics";
import { getPlacePage } from "@/lib/rubrics.functions";

/** A guide page about one place in English: /regions/costa-blanca-north/calpe/hotels/hotel-bahia. */
export const Route = createFileRoute("/regions_/$slug_/$town_/$type_/$place")({
  loader: async ({ params }) => {
    const r = regionBySlug("en", params.slug);
    const rubric = rubricBySlug("en", params.type);
    if (!r || !rubric || !/^[a-z0-9-]{2,60}$/.test(params.place)) throw notFound();
    const town = /^[a-z0-9-]{2,60}$/.test(params.town)
      ? await getTownPage({ data: { code: "en", key: r.key, slug: params.town } })
      : null;
    if (!town) return missingTown("en", r, params.town);
    const place = await getPlacePage({ data: { slug: params.town, rubric, place: params.place } });
    if (!place) return missingType("en", r, params.town);
    return { r, town: town.name, homes: town.homes, place };
  },
  head: ({ loaderData }) =>
    loaderData ? placeHead("en", loaderData.r, loaderData.town, loaderData.place) : { meta: [] },
  component: Page,
});

function Page() {
  const d = Route.useLoaderData();
  return <PlaceView r={d.r} town={d.town} data={d.place} homes={d.homes} />;
}
