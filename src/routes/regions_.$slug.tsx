import { createFileRoute, notFound } from "@tanstack/react-router";
import { RegionView, regionHead } from "@/components/areas/area-page";
import { regionBySlug } from "@/lib/areas";
import { getRegionPage } from "@/lib/areas.functions";

/** A region page in English: /regions/costa-blanca-north. */
export const Route = createFileRoute("/regions_/$slug")({
  loader: async ({ params }) => {
    const r = regionBySlug("en", params.slug);
    if (!r) throw notFound();
    return { r, region: await getRegionPage({ data: { code: "en", key: r.key } }) };
  },
  head: ({ loaderData }) =>
    loaderData ? regionHead("en", loaderData.r, loaderData.region) : { meta: [] },
  component: Page,
});

function Page() {
  const { r, region } = Route.useLoaderData();
  return <RegionView r={r} data={region} />;
}
