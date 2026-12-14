import { createFileRoute, notFound } from "@tanstack/react-router";
import { TownView, townHead } from "@/components/areas/area-page";
import { regionBySlug } from "@/lib/areas";
import { getTownPage } from "@/lib/areas.functions";
import { getTownRubrics } from "@/lib/rubrics.functions";
import { missingTown } from "@/lib/area-redirect";

/** A town page in English: /regions/costa-blanca-north/javea. */
export const Route = createFileRoute("/regions_/$slug_/$town")({
  loader: async ({ params }) => {
    const r = regionBySlug("en", params.slug);
    if (!r) throw notFound();
    const ok = /^[a-z0-9-]{2,60}$/.test(params.town);
    const [town, rubrics] = ok
      ? await Promise.all([
          getTownPage({ data: { code: "en", key: r.key, slug: params.town } }),
          getTownRubrics({ data: { slug: params.town } }).catch(() => []),
        ])
      : [null, []];
    if (!town) return missingTown("en", r, params.town);
    return { r, town, rubrics };
  },
  head: ({ loaderData }) =>
    loaderData ? townHead("en", loaderData.r, loaderData.town) : { meta: [] },
  component: Page,
});

function Page() {
  const { r, town, rubrics } = Route.useLoaderData();
  return <TownView r={r} data={town} rubrics={rubrics} />;
}
