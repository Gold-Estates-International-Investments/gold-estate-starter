import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Gold Estates Platform — Distinctive Property" },
      {
        name: "description",
        content:
          "Gold Estates is a new platform for distinguished real estate — curated listings, trusted agents, and a seamless path home.",
      },
      { property: "og:title", content: "Gold Estates Platform — Distinctive Property" },
      {
        property: "og:description",
        content:
          "A new platform for distinguished real estate — curated listings, trusted agents, and a seamless path home.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <main className="flex flex-1 flex-col items-center justify-center px-6 py-24 text-center">
        <span className="text-xs font-semibold uppercase tracking-[0.4em] text-accent">
          A New Platform
        </span>
        <h1 className="mt-7 max-w-3xl font-display text-5xl font-medium leading-[1.05] text-foreground sm:text-6xl">
          Gold Estates Platform
        </h1>
        <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
          A new home for distinguished real estate. Curated listings, trusted agents, and a seamless
          path home — coming soon.
        </p>
        <div className="mt-10 flex flex-col gap-3 sm:flex-row">
          <a
            href="#"
            className="rounded-sm bg-accent px-7 py-3 text-sm font-semibold uppercase tracking-wider text-accent-foreground transition-opacity hover:opacity-90"
          >
            Get Early Access
          </a>
          <a
            href="#"
            className="rounded-sm border border-border px-7 py-3 text-sm font-semibold uppercase tracking-wider text-foreground transition-colors hover:border-accent hover:text-accent"
          >
            Learn More
          </a>
        </div>
      </main>
    </div>
  );
}
