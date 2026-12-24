import { createFileRoute } from "@tanstack/react-router";
import { isTeamAccessAuthorized } from "@/lib/pms/team-access.server";
import { teamLogin, teamLoginSchema } from "@/lib/pms/team-login.server";

/**
 * POST /api/pms/team-login — for XMS Messenger when a team member leaves or comes back.
 * Body {action: "status" | "disable" | "enable", emails}. Returns {logins}, also after a change.
 * Bearer = TEAM_ACCESS_TOKEN. Nothing is deleted.
 */
export const Route = createFileRoute("/api/pms/team-login")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isTeamAccessAuthorized(request.headers.get("authorization"))) {
          return Response.json({ error: "Unauthorized" }, { status: 401 });
        }
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return Response.json({ error: "Invalid JSON" }, { status: 400 });
        }
        const parsed = teamLoginSchema.safeParse(body);
        if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });
        try {
          return Response.json({ logins: await teamLogin(parsed.data) });
        } catch (err) {
          console.error("[team-login]", err instanceof Error ? err.message : err);
          return Response.json({ error: "Server error" }, { status: 500 });
        }
      },
    },
  },
});
