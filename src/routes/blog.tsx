import { createFileRoute } from "@tanstack/react-router";
import { blogHead, BlogView } from "@/components/blog/blog-page";
import { postsForLocale } from "@/data/blog";
import { getBlogIndex } from "@/lib/blog.functions";

/** Blog overview in English (the default language lives at the root). */
export const Route = createFileRoute("/blog")({
  head: () => blogHead("en"),
  loader: async () => postsForLocale(await getBlogIndex(), "en"),
  component: Page,
});

function Page() {
  return <BlogView posts={Route.useLoaderData()} />;
}
