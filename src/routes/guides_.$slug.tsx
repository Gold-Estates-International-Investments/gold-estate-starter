import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { guideHead, guideHref, GuideView } from "@/components/guides/guides-page";
import { getGuide, getGuides } from "@/lib/guides.functions";

/** A guide in English: /guides/buying-a-home-in-spain */
export const Route = createFileRoute("/guides_/$slug")({
  loader: async ({ params }) => {
    const [g, others] = await Promise.all([
      getGuide({ data: { slug: params.slug, locale: "en" } }),
      getGuides(),
    ]);
    if (!g) throw notFound();
    const canonical = guideHref(g, "en");
    if (canonical !== `/guides/${params.slug}`)
      throw redirect({ href: canonical, statusCode: 301 });
    return { g, others };
  },
  head: ({ loaderData }) => guideHead("en", loaderData?.g ?? null),
  component: Page,
  notFoundComponent: () => <GuideView g={null} others={[]} />,
});

function Page() {
  const { g, others } = Route.useLoaderData();
  return <GuideView g={g} others={others} />;
}
