import { createFileRoute } from "@tanstack/react-router";
import { blogHead, BlogView } from "@/components/blog/blog-page";

/** Blog overview in English (the default language lives at the root). */
export const Route = createFileRoute("/blog")({
  head: () => blogHead("en"),
  component: BlogView,
});
