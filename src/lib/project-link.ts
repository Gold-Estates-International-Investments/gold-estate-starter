/** Link from a home to the page of its project (when that project is on the website). */
import { projectSlug } from "@/components/projects/projects-page";
import { contentLocale, projectPath, type Locale } from "@/i18n";
import { getProjects } from "./projects.functions";

export async function projectHrefFor(
  name: string | null | undefined,
  locale: Locale,
  /** The project list, when the page already asked for it (at the same time as the home). */
  projects?: Promise<Awaited<ReturnType<typeof getProjects>>>,
) {
  if (!name) return null;
  try {
    const list = await (projects ?? getProjects({ data: { locale: contentLocale(locale) } }));
    const hit = list.find((p) => p.name === name);
    return hit ? projectPath(locale, projectSlug(hit, locale)) : null;
  } catch {
    return null;
  }
}
