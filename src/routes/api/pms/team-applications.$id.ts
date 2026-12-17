import { createFileRoute } from "@tanstack/react-router";
import { isTeamAccessAuthorized } from "@/lib/pms/team-access.server";
import {
  actionSchema,
  decideApplication,
  getApplication,
} from "@/lib/pms/team-applications.server";

/**
 * For XMS Messenger, Bearer = TEAM_ACCESS_TOKEN.
 *  GET  → the full application (for the approver in Claude).
 *  POST {action: "afwijzen" | "intrekken" | "aangemaakt", by, …} → 200 {ok, status},
 *       409 when the application is not in a state that allows it.
 */
export const Route = createFileRoute("/api/pms/team-applications/$id")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        if (!isTeamAccessAuthorized(request.headers.get("authorization")))
          return Response.json({ error: "Unauthorized" }, { status: 401 });
        try {
          const app = await getApplication(params.id);
          return app ? Response.json(app) : Response.json({ error: "Not found" }, { status: 404 });
        } catch (err) {
          console.error("[team-applications]", err instanceof Error ? err.message : err);
          return Response.json({ error: "Server error" }, { status: 500 });
        }
      },
      POST: async ({ request, params }) => {
        if (!isTeamAccessAuthorized(request.headers.get("authorization")))
          return Response.json({ error: "Unauthorized" }, { status: 401 });
        const parsed = actionSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });
        try {
          const res = await decideApplication(params.id, parsed.data);
          return Response.json(res, { status: res.ok ? 200 : 409 });
        } catch (err) {
          console.error("[team-applications]", err instanceof Error ? err.message : err);
          return Response.json({ error: "Server error" }, { status: 500 });
        }
      },
    },
  },
});
