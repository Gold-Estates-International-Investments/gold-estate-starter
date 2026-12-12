import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import {
  partnerHead,
  partnerLocale,
  partnerPath,
  PartnerView,
} from "@/components/partners/partner-page";
import { getPartner } from "@/lib/partners.functions";

/** One partner page in English; a page in another language redirects to its own address. */
export const Route = createFileRoute("/partners_/$slug")({
  loader: async ({ params, location }) => {
    const token = (location.search as { voorbeeld?: unknown }).voorbeeld;
    const p = await getPartner({
      data: {
        slug: params.slug,
        token: typeof token === "string" ? token : undefined,
        locale: "en",
      },
    });
    if (!p) throw notFound();
    const code = partnerLocale(p);
    if (code !== "en")
      throw redirect({
        href: `${partnerPath(code, p.slug)}${typeof token === "string" ? `?voorbeeld=${token}` : ""}`,
        statusCode: 301,
      });
    return p;
  },
  head: ({ loaderData }) => partnerHead("en", loaderData ?? null),
  component: Page,
  notFoundComponent: () => <PartnerView p={null} />,
});

function Page() {
  return <PartnerView p={Route.useLoaderData()} />;
}
