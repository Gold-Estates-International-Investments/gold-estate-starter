import { createFileRoute } from "@tanstack/react-router";
import { articleHead, ArticleView } from "@/components/blog/article-page";
import { loadArticle } from "@/lib/blog-route";

/** Blog article in English: /blog/503-10-compelling-reasons-… */
export const Route = createFileRoute("/blog_/$slug")({
  loader: ({ params }) => loadArticle("en", params.slug),
  head: ({ loaderData }) => articleHead("en", loaderData),
  component: Page,
});

function Page() {
  return <ArticleView data={Route.useLoaderData()} />;
}
