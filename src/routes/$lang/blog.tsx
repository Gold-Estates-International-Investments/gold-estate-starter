import { createFileRoute, notFound } from "@tanstack/react-router";
import { blogHead, BlogView } from "@/components/blog/blog-page";
import { postsForLocale } from "@/data/blog";
import { getBlogIndex } from "@/lib/blog.functions";
import { localeFromSegment } from "@/i18n";

/** Blog overview in the other languages: /nl/blog, /fr/blog, … (English lives at /blog). */
export const Route = createFileRoute("/$lang/blog")({
  beforeLoad: ({ params }) => {
    if (!params.lang || !localeFromSegment(params.lang)) throw notFound();
  },
  head: ({ params }) => blogHead(localeFromSegment(params.lang) ?? "en"),
  // Only the reader's articles go to the browser (smaller, faster page).
  loader: async ({ params }) =>
    postsForLocale(await getBlogIndex(), localeFromSegment(params.lang) ?? "en"),
  component: Page,
});

function Page() {
  return <BlogView posts={Route.useLoaderData()} />;
}
