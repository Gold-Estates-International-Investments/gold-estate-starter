/**
 * Full article text, read on the server only. Each article is a separate JSON file in
 * src/content/blog, so a page loads just the one it shows.
 */
import type { Locale } from "@/i18n/locales";

type ArticleFile = Partial<Record<Locale, { html: string }>>;

const files = import.meta.glob<ArticleFile>("/src/content/blog/*.json", { import: "default" });

export async function articleHtml(id: number, lang: Locale): Promise<string | null> {
  const load = files[`/src/content/blog/${id}.json`];
  if (!load) return null;
  const file = await load();
  return file[lang]?.html ?? file.en?.html ?? null;
}
