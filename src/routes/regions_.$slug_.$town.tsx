import { createFileRoute, notFound } from "@tanstack/react-router";
import { TownView, townHead } from "@/components/areas/area-page";
import { regionBySlug } from "@/lib/areas";
import { getTownPage } from "@/lib/areas.functions";

/** A town page in English: /regions/costa-blanca-north/javea. */
export const Route = createFileRoute("/regions_/$slug_/$town")({
  loader: async ({ params }) => {
    const r = regionBySlug("en", params.slug);
    if (!r || !/^[a-z0-9-]{2,60}$/.test(params.town)) throw notFound();
    const town = await getTownPage({ data: { code: "en", key: r.key, slug: params.town } });
    if (!town) throw notFound();
    return { r, town };
  },
  head: ({ loaderData }) =>
    loaderData ? townHead("en", loaderData.r, loaderData.town) : { meta: [] },
  component: Page,
});

function Page() {
  const { r, town } = Route.useLoaderData();
  return <TownView r={r} data={town} />;
}
