import { createFileRoute } from "@tanstack/react-router";
import { DepartureBoard } from "@/components/home/departure-board";
import { Hero } from "@/components/home/hero";
import { Results } from "@/components/home/results";
import { Builder, Jobs, MobileCta, Talk, Voice } from "@/components/home/sections";

const title = "Gold Estates — Property in Spain & Dubai";
const description =
  "Gold Estates sells, develops and builds property on the Spanish coasts and in Dubai.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

/**
 * Homepage — design proposal B "Departures": square edges, hairlines, one split-flap moment.
 * Styles live in src/departures.css.
 */
function Index() {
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
