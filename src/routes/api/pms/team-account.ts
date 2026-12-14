import { createFileRoute } from "@tanstack/react-router";
import {
  createTeamAccount,
  isTeamAccessAuthorized,
  teamAccountSchema,
} from "@/lib/pms/team-access.server";

/**
 * POST /api/pms/team-account — for XMS Messenger after a new team member is created: a PMS
 * login without a role (only the own e-mail signature). Body {email, full_name}.
 * 201 created, 409 already exists (counts as success for XMS). Bearer = TEAM_ACCESS_TOKEN.
 */
export const Route = createFileRoute("/api/pms/team-account")({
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
        const parsed = teamAccountSchema.safeParse(body);
        if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });
        try {
          const res = await createTeamAccount(parsed.data);
          return Response.json(res, { status: res.status === "created" ? 201 : 409 });
        } catch (err) {
          console.error("[team-account]", err instanceof Error ? err.message : err);
          return Response.json({ error: "Server error" }, { status: 500 });
        }
      },
    },
  },
});
