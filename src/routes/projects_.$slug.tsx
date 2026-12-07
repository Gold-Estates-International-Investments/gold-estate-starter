import { createFileRoute } from "@tanstack/react-router";
import { projectHead, ProjectView } from "@/components/projects/project-page";
import { loadProjectPage } from "@/lib/detail-routes";

/**
 * A project in English without its keywords (/projects/ge-blr, or an old address such as
 * /projects/blue-line-residence-exclusive-frontline-beach-project): one 301 to its fixed address
 * (projects_.$slug_.$words.tsx).
 */
export const Route = createFileRoute("/projects_/$slug")({
  loader: ({ params, location }) =>
    loadProjectPage("en", params.slug, `/projects/${params.slug}`, location.searchStr),
  head: ({ loaderData }) => projectHead("en", loaderData?.project ?? null),
  component: Page,
  notFoundComponent: () => <ProjectView p={null} />,
});

function Page() {
  return <ProjectView p={Route.useLoaderData().project} />;
}
