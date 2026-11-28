import { createFileRoute } from "@tanstack/react-router";
import { partnersHead, PartnersView } from "@/components/partners/partner-page";
import { getPartners } from "@/lib/partners.functions";

/** Partners overview in English (other languages: /nl/partners, /fr/partners, … via $lang). */
export const Route = createFileRoute("/partners")({
  loader: () => getPartners(),
  head: () => partnersHead("en"),
  component: Page,
});

function Page() {
  return <PartnersView partners={Route.useLoaderData()} />;
}
