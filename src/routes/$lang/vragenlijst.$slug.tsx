import { createFileRoute, notFound } from "@tanstack/react-router";
import { QuestionnaireView } from "@/components/landing/questionnaire";
import { questionnaireBySlug } from "@/data/questionnaires";
import { getQuestionnaireStart } from "@/lib/questionnaire.functions";

/**
 * Campaign questionnaire per region (/nl-be/vragenlijst/costa-blanca-noord): Meta ads land here.
 * Only questions, one per screen, with a live count of the matching homes. Not indexed.
 */
export const Route = createFileRoute("/$lang/vragenlijst/$slug")({
  loader: async ({ params }) => {
    if (!/^(nl|nl-be)$/.test(params.lang)) throw notFound();
    const q = questionnaireBySlug(params.slug);
    if (!q) throw notFound();
    const start = await getQuestionnaireStart({ data: { slug: q.slug } });
    return { slug: q.slug, start };
  },
  head: ({ loaderData }) => {
    const q = loaderData ? questionnaireBySlug(loaderData.slug) : undefined;
    return {
      meta: [
        { title: q ? `${q.headline} | Gold Estates` : "Gold Estates" },
        { name: "robots", content: "noindex, follow" },
        { name: "description", content: q?.lead ?? "" },
      ],
    };
  },
  component: Page,
});

function Page() {
  const { slug, start } = Route.useLoaderData();
  return <QuestionnaireView q={questionnaireBySlug(slug)!} start={start} />;
}
