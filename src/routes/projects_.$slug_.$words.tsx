import { createFileRoute } from "@tanstack/react-router";
import { projectHead, ProjectView } from "@/components/projects/project-page";
import { loadProjectPage } from "@/lib/detail-routes";

/**
 * A project in English at its fixed address:
 * /projects/ge-blr/blue-line-residence-new-build-benidorm (db/pms/089).
 */
export const Route = createFileRoute("/projects_/$slug_/$words")({
  loader: ({ params, location }) =>
    loadProjectPage(
      "en",
      params.slug,
      `/projects/${params.slug}/${params.words}`,
      location.searchStr,
    ),
  head: ({ loaderData }) => projectHead("en", loaderData?.project ?? null),
  component: Page,
  notFoundComponent: () => <ProjectView p={null} />,
});

function Page() {
  return <ProjectView p={Route.useLoaderData().project} />;
}
