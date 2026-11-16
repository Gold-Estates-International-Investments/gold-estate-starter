import { createFileRoute } from "@tanstack/react-router";
import { guidesHead, GuidesView } from "@/components/guides/guides-page";
import { getGuides } from "@/lib/guides.functions";

/** Guides overview in English (other languages: /nl/gidsen, /es/guias, … via $lang/$listings). */
export const Route = createFileRoute("/guides")({
  head: () => guidesHead("en"),
  loader: () => getGuides(),
  component: Page,
});

function Page() {
  return <GuidesView guides={Route.useLoaderData()} />;
}
