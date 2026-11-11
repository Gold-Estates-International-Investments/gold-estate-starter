import { createFileRoute, notFound } from "@tanstack/react-router";
import { articleHead, ArticleView } from "@/components/blog/article-page";
import { localeFromSegment } from "@/i18n";
import { loadArticle } from "@/lib/blog-route";

/** Blog article in the other languages: /nl/blog/503-10-overtuigende-redenen-… */
export const Route = createFileRoute("/$lang/blog_/$slug")({
  loader: ({ params }) => {
    const locale = params.lang ? localeFromSegment(params.lang) : undefined;
    if (!locale || locale === "en") throw notFound();
    return loadArticle(locale, params.slug);
  },
  head: ({ loaderData, params }) => articleHead(localeFromSegment(params.lang) ?? "en", loaderData),
  component: Page,
});

function Page() {
  return <ArticleView data={Route.useLoaderData()} />;
}
