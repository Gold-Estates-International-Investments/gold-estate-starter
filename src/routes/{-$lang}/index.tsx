import { createFileRoute, notFound } from "@tanstack/react-router";
import { DepartureBoard } from "@/components/home/departure-board";
import { Hero } from "@/components/home/hero";
import { Results } from "@/components/home/results";
import { Builder, Jobs, MobileCta, Talk, Voice } from "@/components/home/sections";
import { dictionaries, localeFromSegment, localeHome, locales } from "@/i18n";

/**
 * Homepage in every language: "/" (English), "/nl", "/nl-be", "/fr", "/es", "/pl", "/de".
 * Design proposal B "Departures" — styles live in src/departures.css, texts in src/i18n.
 */
export const Route = createFileRoute("/{-$lang}/")({
  beforeLoad: ({ params }) => {
    // "/en" is not a separate URL: English lives at "/". Anything else unknown is a 404.
    if (!localeFromSegment(params.lang)) throw notFound();
  },
  head: ({ params }) => {
    const code = localeFromSegment(params.lang) ?? "en";
    const t = dictionaries[code];
    return {
      meta: [
        { title: t.meta.title },
        { name: "description", content: t.meta.description },
        { property: "og:title", content: t.meta.title },
        { property: "og:description", content: t.meta.description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
      // Tell search engines about every language version of this page.
      links: [
        ...locales.map((l) => ({
          rel: "alternate",
          hrefLang: l.htmlLang,
          href: localeHome(l.code),
        })),
        { rel: "alternate", hrefLang: "x-default", href: "/" },
      ],
    };
  },
  component: Home,
});

function Home() {
  return (
    <>
      <main id="top">
        <Hero />
        <DepartureBoard />
        <Results />
        <Jobs />
        <Builder />
        <Voice />
        <Talk />
      </main>
      <MobileCta />
    </>
  );
}
