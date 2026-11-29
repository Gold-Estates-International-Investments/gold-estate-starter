import { createFileRoute, notFound } from "@tanstack/react-router";
import { ReportLandingView } from "@/components/landing/report-landing";
import { getGuide } from "@/lib/guides.functions";

/**
 * Campaign landing pages (no menu, the form at once): /nl/lp/marktbarometer-dubai,
 * /nl/lp/marktbarometer-spanje. Not indexed by search engines; the full report stays in the
 * guides library (/nl/gidsen/…).
 */
export const Route = createFileRoute("/$lang/lp/$slug")({
  loader: async ({ params }) => {
    if (!/^(nl|nl-be)$/.test(params.lang)) throw notFound();
    const g = await getGuide({ data: { slug: params.slug, locale: params.lang } });
    if (!g?.report) throw notFound();
    return { g };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData ? `${loaderData.g.report?.headline} | Gold Estates` : "Gold Estates" },
      { name: "robots", content: "noindex, follow" },
      { name: "description", content: loaderData?.g.text[loaderData.g.lang]?.excerpt ?? "" },
    ],
  }),
  component: Page,
});

function Page() {
  const { g } = Route.useLoaderData();
  return <ReportLandingView g={g} />;
}
