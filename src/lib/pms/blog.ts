/** Blog module of the PMS (db/pms/017_blog.sql): shared types and labels. */
import { db } from "./db";

export type BlogStatus = "draft" | "review" | "scheduled" | "published" | "archived";
export type BlogTopic = "invest" | "buying" | "regions" | "living" | "events" | "dubai" | "news";

export const BLOG_STATUS: Record<BlogStatus, { label: string; cls: string }> = {
  draft: { label: "Concept", cls: "bg-paper text-muted-foreground" },
  review: { label: "Nalezen", cls: "bg-amber-50 text-amber-800" },
  scheduled: { label: "Gepland", cls: "bg-sky-50 text-sky-800" },
  published: { label: "Gepubliceerd", cls: "bg-emerald-50 text-emerald-800" },
  archived: { label: "Gearchiveerd", cls: "bg-paper text-muted-foreground line-through" },
};

/** Shown status: approved with a date in the future = "Gepland" (goes online on that date). */
export const shownStatus = (status: BlogStatus, publishedAt: string | null): BlogStatus =>
  status === "published" && publishedAt && Date.parse(publishedAt) > Date.now()
    ? "scheduled"
    : status;

export const BLOG_TOPICS: Record<BlogTopic, string> = {
  invest: "Investeren",
  buying: "Kopen",
  regions: "Regio's",
  living: "Wonen & leven",
  events: "Evenementen",
  dubai: "Dubai",
  news: "Nieuws",
};

export interface BlogPostRow {
  id: number;
  legacy_id: number | null;
  status: BlogStatus;
  topic: BlogTopic;
  author_id: number | null;
  region: string | null;
  cover_path: string | null;
  cover_url: string | null;
  featured: boolean;
  /** db/pms/043: "guide" = shown under Gidsen (undefined before 043). */
  kind?: "article" | "guide";
  sort_order?: number;
  published_at: string | null;
  source: "import" | "ai" | "manual";
  legacy_urls: string[];
  updated_at: string;
}

export interface BlogTranslation {
  post_id: number;
  locale: string;
  title: string;
  slug: string;
  excerpt: string | null;
  html: string;
  seo_title: string | null;
  seo_description: string | null;
  /** Questions and answers (used by guides; FAQ data for search engines). */
  faq?: Array<{ q: string; a: string }>;
  origin: "import" | "ai" | "manual";
  locked: boolean;
}

export interface BlogAuthor {
  id: number;
  slug: string;
  name: string;
  role_i18n: Record<string, string>;
  active: boolean;
}

/** Public URL of a blog photo: an uploaded one (bucket blog-images) or an external one. */
export function blogImageUrl(p: Pick<BlogPostRow, "cover_path" | "cover_url"> | null | undefined) {
  if (!p) return null;
  if (p.cover_path) return db.storage.from("blog-images").getPublicUrl(p.cover_path).data.publicUrl;
  return p.cover_url;
}

/** "Met pensioen in Spanje" → "met-pensioen-in-spanje" */
export function blogSlug(text: string) {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
