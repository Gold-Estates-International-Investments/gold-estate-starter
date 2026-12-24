import { createFileRoute, notFound } from "@tanstack/react-router";
import { PureSeaLanding } from "@/components/landing/pure-sea-landing";
import { ReportLandingView } from "@/components/landing/report-landing";
import { PURE_SEA, PURE_SEA_SLUG } from "@/data/pure-sea";
import { getGuide } from "@/lib/guides.functions";
import { getListings } from "@/lib/listings.functions";

/**
 * Campaign landing pages (no menu, the form at once): /nl/lp/marktbarometer-dubai,
 * /nl/lp/marktbarometer-spanje. Not indexed by search engines; the full report stays in the
 * guides library (/nl/gidsen/…). Also the page of the Pure Sea penthouse, in Dutch and English:
 * /en/lp/pure-sea-penthouse (src/data/pure-sea.ts).
 */
export const Route = createFileRoute("/$lang/lp/$slug")({
  loader: async ({ params }) => {
    if (params.slug === PURE_SEA_SLUG) {
      if (!/^(nl|nl-be|en)$/.test(params.lang)) throw notFound();
      const lang = params.lang === "en" ? ("en" as const) : ("nl" as const);
      // The size and lowest price of our own stock, for visitors with another budget.
      const page = await getListings({
        data: { locale: lang, status: "new", sort: "asc", pageSize: 1 },
      }).catch(() => null);
      const from = page?.ok ? page.items[0]?.price : undefined;
      const stock = page?.ok && from ? { total: page.total, from } : null;
      return { g: null, pureSea: lang, stock };
    }
    if (!/^(nl|nl-be)$/.test(params.lang)) throw notFound();
    const g = await getGuide({ data: { slug: params.slug, locale: params.lang } });
    if (!g?.report) throw notFound();
    return { g, pureSea: null, stock: null };
  },
  head: ({ loaderData }) => {
    if (loaderData?.pureSea) {
      const c = PURE_SEA[loaderData.pureSea];
      return {
        meta: [
          { title: `${c.metaTitle} | Gold Estates` },
          { name: "robots", content: "noindex, follow" },
          { name: "description", content: c.metaDescription },
          { property: "og:title", content: c.metaTitle },
          { property: "og:description", content: c.metaDescription },
          { property: "og:image", content: "https://gold-estates.com/img/pure-sea/lp/og.jpg" },
        ],
      };
    }
    const g = loaderData?.g;
    return {
      meta: [
        { title: g ? `${g.report?.headline} | Gold Estates` : "Gold Estates" },
        { name: "robots", content: "noindex, follow" },
        { name: "description", content: g?.text[g.lang]?.excerpt ?? "" },
      ],
    };
  },
  component: Page,
});

function Page() {
  const { g, stock } = Route.useLoaderData();
  return g ? <ReportLandingView g={g} /> : <PureSeaLanding stock={stock} />;
}
