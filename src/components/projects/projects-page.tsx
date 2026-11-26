import { Link } from "@tanstack/react-router";
import { Icon } from "@/components/icons";
import { ProjectFade } from "@/components/projects/project-fade";
import {
  contentLocale,
  dictionaries,
  projectPath,
  projectsPath,
  useI18n,
  type Locale,
} from "@/i18n";
import type { SiteProject } from "@/lib/projects.server";
import { languageLinks, shareMeta } from "@/lib/seo";

/** Slug of a project in a language (stored per language in the PMS). */
export const projectSlug = (p: Pick<SiteProject, "slug" | "slug_i18n">, code: Locale): string =>
  p.slug_i18n[contentLocale(code)] ?? p.slug_i18n["en"] ?? p.slug;

export function projectsHead(code: Locale) {
  const t = dictionaries[code].projects;
  return {
    meta: [
      { title: t.metaTitle },
      { name: "description", content: t.metaDescription },
      ...shareMeta({
        code,
        title: t.metaTitle,
        description: t.metaDescription,
        path: projectsPath(code),
      }),
    ],
    links: languageLinks(code, projectsPath),
  };
}

function ProjectCard({ p, index }: { p: SiteProject; index: number }) {
  const { t, locale, formatPrice } = useI18n();
  const tp = t.projects;
  const href = projectPath(locale.code, projectSlug(p, locale.code));
  const status = p.sold_out ? tp.soldOut : p.status === "coming_soon" ? tp.comingSoon : tp.selling;
  const images = p.images.map((i) => i.url).filter((u): u is string => Boolean(u));
  return (
    <article className={`project-card${p.sold_out ? " is-sold" : ""}`}>
      <Link className="project-card-link" to={href as never}>
        <ProjectFade
          images={images}
          alt={p.title}
          interval={5200 + index * 700}
          eager={index < 2}
        />
        <div className="project-card-body">
          <p className="project-card-meta">
            <span className={`project-status is-${p.sold_out ? "sold" : p.status}`}>{status}</span>
            <span>{[p.town, p.province].filter(Boolean).join(" · ")}</span>
          </p>
          <h2>{p.title}</h2>
          {p.excerpt && <p className="project-card-excerpt">{p.excerpt}</p>}
          <p className="project-card-facts">
            {!p.sold_out && p.total > 0 && (
              <span className="num">{tp.availability(p.available, p.total)}</span>
            )}
            {!p.sold_out && p.price_from ? (
              <span className="num">
                {tp.from} {formatPrice(p.price_from)}
              </span>
            ) : null}
          </p>
          <span className="project-card-more">
            {tp.view} <Icon name="arrow" />
          </span>
        </div>
      </Link>
    </article>
  );
}

export function ProjectsView({ projects }: { projects: SiteProject[] }) {
  const { t } = useI18n();
  const tp = t.projects;
  const active = projects.filter((p) => !p.sold_out);
  const done = projects.filter((p) => p.sold_out);
  return (
    <main id="top" className="listings-page projects-page">
      <section className="listings-head wrap">
        <h1>{tp.title}</h1>
        <p className="listings-intro">{tp.intro}</p>
      </section>
      <section className="wrap projects-grid">
        {active.map((p, i) => (
          <ProjectCard key={p.id} p={p} index={i} />
        ))}
      </section>
      {done.length > 0 && (
        <section className="wrap projects-done" aria-labelledby="projects-done">
          <h2 id="projects-done" className="label">
            {tp.references}
          </h2>
          <p className="projects-done-intro">{tp.referencesIntro}</p>
          <div className="projects-grid is-small">
            {done.map((p, i) => (
              <ProjectCard key={p.id} p={p} index={active.length + i} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
