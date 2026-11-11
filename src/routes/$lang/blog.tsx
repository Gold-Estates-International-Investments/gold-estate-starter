import { createFileRoute, notFound } from "@tanstack/react-router";
import { blogHead, BlogView } from "@/components/blog/blog-page";
import { localeFromSegment } from "@/i18n";

/** Blog overview in the other languages: /nl/blog, /fr/blog, … (English lives at /blog). */
export const Route = createFileRoute("/$lang/blog")({
  beforeLoad: ({ params }) => {
    if (!params.lang || !localeFromSegment(params.lang)) throw notFound();
  },
  head: ({ params }) => blogHead(localeFromSegment(params.lang) ?? "en"),
  component: BlogView,
});
