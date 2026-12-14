import { createFileRoute, notFound } from "@tanstack/react-router";
import { TypeView, typeHead } from "@/components/areas/area-page";
import { RubricView, rubricHead } from "@/components/areas/rubric-page";
import { rubricBySlug } from "@/lib/rubrics";
import { getRubricPage } from "@/lib/rubrics.functions";
import { regionBySlug, typeBySlug } from "@/lib/areas";
import { getTownPage, getTownTypePage } from "@/lib/areas.functions";
import { missingTown, missingType } from "@/lib/area-redirect";

/** A type page in English (/regions/costa-blanca-north/calpe/villas) or a guide page (…/calpe/hotels). */
export const Route = createFileRoute("/regions_/$slug_/$town_/$type")({
  loader: async ({ params }) => {
    const r = regionBySlug("en", params.slug);
    const type = typeBySlug("en", params.type);
    if (!r) throw notFound();
    const town = /^[a-z0-9-]{2,60}$/.test(params.town)
      ? await getTownPage({ data: { code: "en", key: r.key, slug: params.town } })
      : null;
    if (!town) return missingTown("en", r, params.town);
    // A guide page of the town: /regions/costa-blanca-north/calpe/hotels.
    const rubric = rubricBySlug("en", params.type);
    if (rubric) {
      const guide = await getRubricPage({ data: { slug: params.town, rubric } });
      if (!guide) return missingType("en", r, params.town);
      return { kind: "rubric" as const, r, town: town.name, guide };
    }
    const page = type
      ? await getTownTypePage({ data: { code: "en", key: r.key, slug: params.town, type } })
      : null;
    if (!page) return missingType("en", r, params.town);
    return { kind: "type" as const, r, page };
  },
  head: ({ loaderData }) =>
    !loaderData
      ? { meta: [] }
      : loaderData.kind === "rubric"
        ? rubricHead("en", loaderData.r, loaderData.town, loaderData.guide)
        : typeHead("en", loaderData.r, loaderData.page),
  component: Page,
});

function Page() {
  const d = Route.useLoaderData();
  if (d.kind === "rubric") return <RubricView r={d.r} town={d.town} data={d.guide} />;
  return <TypeView r={d.r} data={d.page} />;
}
