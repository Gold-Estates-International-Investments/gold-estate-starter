import { createFileRoute, notFound } from "@tanstack/react-router";
import { blogHead, BlogView } from "@/components/blog/blog-page";
import { getBlogIndex } from "@/lib/blog.functions";
import { localeFromSegment } from "@/i18n";

/** Blog overview in the other languages: /nl/blog, /fr/blog, … (English lives at /blog). */
export const Route = createFileRoute("/$lang/blog")({
  beforeLoad: ({ params }) => {
    if (!params.lang || !localeFromSegment(params.lang)) throw notFound();
  },
  head: ({ params }) => blogHead(localeFromSegment(params.lang) ?? "en"),
  loader: () => getBlogIndex(),
  component: Page,
});

function Page() {
  return <BlogView posts={Route.useLoaderData()} />;
}
