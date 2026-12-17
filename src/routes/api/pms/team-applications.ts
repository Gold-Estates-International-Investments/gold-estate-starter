import { createFileRoute } from "@tanstack/react-router";
import { isTeamAccessAuthorized } from "@/lib/pms/team-access.server";
import {
  createApplication,
  createSchema,
  listApplications,
} from "@/lib/pms/team-applications.server";

/**
 * For XMS Messenger (Claude tools teamlid_uitnodigen / teamlid_aanmeldingen), Bearer =
 * TEAM_ACCESS_TOKEN. XMS checks who is calling (team_create list) before it calls this.
 *  POST {created_by, name_hint?} → {id, link, expires_at}: a new 7-day application link.
 *  GET ?status=open|ingediend|aangemaakt|afgewezen|ingetrokken|alle → short list (30 days).
 */
export const Route = createFileRoute("/api/pms/team-applications")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!isTeamAccessAuthorized(request.headers.get("authorization")))
          return Response.json({ error: "Unauthorized" }, { status: 401 });
        const status = new URL(request.url).searchParams.get("status") ?? undefined;
        try {
          return Response.json({ applications: await listApplications(status) });
        } catch (err) {
          console.error("[team-applications]", err instanceof Error ? err.message : err);
          return Response.json({ error: "Server error" }, { status: 500 });
        }
      },
      POST: async ({ request }) => {
        if (!isTeamAccessAuthorized(request.headers.get("authorization")))
          return Response.json({ error: "Unauthorized" }, { status: 401 });
        const parsed = createSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });
        try {
          return Response.json(await createApplication(parsed.data), { status: 201 });
        } catch (err) {
          console.error("[team-applications]", err instanceof Error ? err.message : err);
          return Response.json({ error: "Server error" }, { status: 500 });
        }
      },
    },
  },
});
