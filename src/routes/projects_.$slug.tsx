import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { projectHead, ProjectView } from "@/components/projects/project-page";
import { projectSlug } from "@/components/projects/projects-page";
import { projectPath } from "@/i18n";
import { getProject } from "@/lib/projects.functions";

/** Project page in English: /projects/pure-sea-… */
export const Route = createFileRoute("/projects_/$slug")({
  loader: async ({ params }) => {
    const p = await getProject({ data: { slug: params.slug, locale: "en" } });
    if (!p) throw notFound();
    const canonical = projectPath("en", projectSlug(p, "en"));
    if (canonical !== `/projects/${params.slug}`)
      throw redirect({ href: canonical, statusCode: 301 });
    return p;
  },
  head: ({ loaderData }) => projectHead("en", loaderData ?? null),
  component: Page,
  notFoundComponent: () => <ProjectView p={null} />,
});

function Page() {
  return <ProjectView p={Route.useLoaderData()} />;
}
