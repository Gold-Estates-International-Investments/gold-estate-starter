import { createFileRoute } from "@tanstack/react-router";
import { projectsHead, ProjectsView } from "@/components/projects/projects-page";
import { getProjects } from "@/lib/projects.functions";

/** Projects overview in English (the default language lives at the root). */
export const Route = createFileRoute("/projects")({
  loader: () => getProjects({ data: { locale: "en" } }),
  head: () => projectsHead("en"),
  component: Page,
});

function Page() {
  return <ProjectsView projects={Route.useLoaderData()} />;
}
