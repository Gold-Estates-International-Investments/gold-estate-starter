import { createFileRoute, notFound } from "@tanstack/react-router";
import { postsForLocale } from "@/data/blog";
import { jsonLd, languageLinks, organizationLd, shareMeta } from "@/lib/seo";
import { DepartureBoard } from "@/components/home/departure-board";
import { Hero, heroSrcSet } from "@/components/home/hero";
import { Journal } from "@/components/home/journal";
import { Results } from "@/components/home/results";
import { Builder, Jobs, MobileCta, Talk, Team, Voice } from "@/components/home/sections";
import { dictionaries, localeFromSegment, localeHome, locales } from "@/i18n";
import { getBlogIndex } from "@/lib/blog.functions";
import { getFlightTable, getRegionCounts } from "@/lib/listings.functions";
import { loadListings } from "@/lib/use-listings";

/**
 * Homepage in every language: "/" (English), "/nl", "/nl-be", "/fr", "/es", "/pl", "/de".
 * Design proposal B "Departures" — styles live in src/departures.css, texts in src/i18n.
 */
export const Route = createFileRoute("/{-$lang}/")({
  beforeLoad: ({ params }) => {
    // "/en" is not a separate URL: English lives at "/". Anything else unknown is a 404.
    if (!localeFromSegment(params.lang)) throw notFound();
  },
  // The featured selection is rendered on the server (fast first paint, visible to Google).
  loader: async ({ params }) => {
    const code = localeFromSegment(params.lang) ?? "en";
    const data = await Promise.all([
      loadListings({
        locale: localeFromSegment(params.lang) ?? "en",
        scope: "both",
        filters: null,
        sort: "match",
        page: 1,
        pageSize: 6,
      }),
      // Homes per region for the departure board (empty when the database is unavailable).
      getRegionCounts().catch(() => ({ es: {}, ae: {} })),
      getBlogIndex().catch(() => []),
      // Direct flights per departure airport for the board (db/pms/054).
      getFlightTable().catch(() => ({})),
    ]).then(([selection, counts, blog, flights]) => {
      // Homepage articles in the visitor's language: those marked "featured" in the PMS
      // first, then the newest. Only these three go to the browser.
      const mine = postsForLocale(blog, code);
      const featured = mine.filter((p) => "featured" in p && p.featured);
      const journal = [...new Map([...featured, ...mine].map((p) => [p.id, p])).values()];
      return { selection, counts, flights, journal: journal.slice(0, 3) };
    });
    return data;
  },
  head: ({ params }) => {
    const code = localeFromSegment(params.lang) ?? "en";
    const t = dictionaries[code];
    return {
      meta: [
        { title: t.meta.title },
        { name: "description", content: t.meta.description },
        ...shareMeta({
          code,
          title: t.meta.title,
          description: t.meta.description,
          path: localeHome(code),
        }),
      ],
      // Canonical address and every language version of this page (absolute, for Google).
      links: [
        ...languageLinks(code, localeHome),
        // The hero photo is the largest thing on the page (LCP): fetch it at once.
        {
          rel: "preload",
          as: "image",
          type: "image/avif",
          imageSrcSet: heroSrcSet("/assets/spain-cove.jpg", "avif"),
          imageSizes: "100vw",
          fetchPriority: "high",
        },
      ],
      // Who Gold Estates is, for Google's knowledge panel and AI assistants.
      scripts: [jsonLd(organizationLd(code))],
    };
  },
  component: Home,
});

function Home() {
  const { selection, counts, flights, journal } = Route.useLoaderData();
  return (
    <>
      <main id="top">
        <Hero counts={counts} />
        <DepartureBoard counts={counts} flights={flights} />
        <Results initial={selection} />
        <Jobs />
        <Builder />
        <Voice />
        <Team />
        <Journal posts={journal} />
        <Talk />
      </main>
      <MobileCta />
    </>
  );
}
