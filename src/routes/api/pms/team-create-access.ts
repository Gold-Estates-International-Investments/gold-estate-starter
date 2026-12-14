import { createFileRoute } from "@tanstack/react-router";
import { isTeamAccessAuthorized, listTeamCreateAccess } from "@/lib/pms/team-access.server";

/**
 * GET /api/pms/team-create-access — for XMS Messenger: who may create team members and which
 * GOAT roles they may give (PMS → Gebruikers → Rechten → "Teamleden aanmaken").
 * Bearer token = TEAM_ACCESS_TOKEN. Never cached.
 */
export const Route = createFileRoute("/api/pms/team-create-access")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!isTeamAccessAuthorized(request.headers.get("authorization"))) {
          return Response.json({ error: "Unauthorized" }, { status: 401 });
        }
        try {
          return Response.json(
            { users: await listTeamCreateAccess() },
            { headers: { "cache-control": "no-store" } },
          );
        } catch (err) {
          console.error("[team-create-access]", err instanceof Error ? err.message : err);
          return Response.json({ error: "Server error" }, { status: 500 });
        }
      },
    },
  },
});
