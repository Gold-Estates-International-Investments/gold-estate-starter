import { createFileRoute, notFound } from "@tanstack/react-router";
import { TypeView, typeHead } from "@/components/areas/area-page";
import { RubricView, rubricHead } from "@/components/areas/rubric-page";
import { rubricBySlug } from "@/lib/rubrics";
import { getRubricPage } from "@/lib/rubrics.functions";
import { localeForAreas, regionBySlug, typeBySlug } from "@/lib/areas";
import { getTownPage, getTownTypePage } from "@/lib/areas.functions";
import { missingTown, missingType } from "@/lib/area-redirect";

/** A type page (/nl-be/regios/costa-blanca-noord/calpe/villas) or a guide page (…/calpe/hotels). */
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
    // A guide page of the town: /nl-be/regios/costa-blanca-noord/calpe/hotels.
    const rubric = rubricBySlug(code, params.type);
    if (rubric) {
      const guide = await getRubricPage({ data: { slug: params.town, rubric } });
      if (!guide) return missingType(code, r, params.town);
      return { kind: "rubric" as const, code, r, town: town.name, guide };
    }
    const page = type
      ? await getTownTypePage({ data: { code, key: r.key, slug: params.town, type } })
      : null;
    if (!page) return missingType(code, r, params.town);
    return { kind: "type" as const, code, r, page };
  },
  head: ({ loaderData }) =>
    !loaderData
      ? { meta: [] }
      : loaderData.kind === "rubric"
        ? rubricHead(loaderData.code, loaderData.r, loaderData.town, loaderData.guide)
        : typeHead(loaderData.code, loaderData.r, loaderData.page),
  component: Page,
});

function Page() {
  const d = Route.useLoaderData();
  if (d.kind === "rubric") return <RubricView r={d.r} town={d.town} data={d.guide} />;
  return <TypeView r={d.r} data={d.page} />;
}
