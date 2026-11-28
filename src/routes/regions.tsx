import { createFileRoute } from "@tanstack/react-router";
import { AreasView, areasHead } from "@/components/areas/area-page";
import { getAreasOverview } from "@/lib/areas.functions";

/** Regions overview in English (the default language lives at the root). */
export const Route = createFileRoute("/regions")({
  loader: () => getAreasOverview({ data: { code: "en" } }),
  head: () => areasHead("en"),
  component: Page,
});

function Page() {
  return <AreasView data={Route.useLoaderData()} />;
}
