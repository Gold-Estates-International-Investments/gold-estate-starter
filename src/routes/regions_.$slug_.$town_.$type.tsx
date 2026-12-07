import { createFileRoute, notFound } from "@tanstack/react-router";
import { TypeView, typeHead } from "@/components/areas/area-page";
import { regionBySlug, typeBySlug } from "@/lib/areas";
import { getTownPage, getTownTypePage } from "@/lib/areas.functions";
import { missingTown, missingType } from "@/lib/area-redirect";

/** A type page in English: /regions/costa-blanca-north/calpe/villas. */
export const Route = createFileRoute("/regions_/$slug_/$town_/$type")({
  loader: async ({ params }) => {
    const r = regionBySlug("en", params.slug);
    const type = typeBySlug("en", params.type);
    if (!r) throw notFound();
    const town = /^[a-z0-9-]{2,60}$/.test(params.town)
      ? await getTownPage({ data: { code: "en", key: r.key, slug: params.town } })
      : null;
    if (!town) return missingTown("en", r, params.town);
    const page = type
      ? await getTownTypePage({ data: { code: "en", key: r.key, slug: params.town, type } })
      : null;
    if (!page) return missingType("en", r, params.town);
    return { r, page };
  },
  head: ({ loaderData }) =>
    loaderData ? typeHead("en", loaderData.r, loaderData.page) : { meta: [] },
  component: Page,
});

function Page() {
  const { r, page } = Route.useLoaderData();
  return <TypeView r={r} data={page} />;
}
