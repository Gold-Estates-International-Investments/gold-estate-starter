import { createFileRoute } from "@tanstack/react-router";
import { handleImport, importRequestSchema, isAuthorized } from "@/lib/pms/import.server";

/**
 * POST /api/pms/import — receives small batches from the importer
 * (scripts/pms-import, run by a GitHub Action). Protected with a bearer token
 * that must match the IMPORT_TOKEN Cloud secret.
 */
export const Route = createFileRoute("/api/pms/import")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isAuthorized(request.headers.get("authorization"))) {
          return Response.json({ error: "Unauthorized" }, { status: 401 });
        }
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return Response.json({ error: "Invalid JSON" }, { status: 400 });
        }
        const parsed = importRequestSchema.safeParse(body);
        if (!parsed.success) {
          return Response.json(
            { error: "Invalid request", issues: parsed.error.issues.slice(0, 5) },
            { status: 400 },
          );
        }
        try {
          return Response.json(await handleImport(parsed.data));
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          console.error("[pms-import]", parsed.data.action, message);
          return Response.json({ error: message }, { status: 500 });
        }
      },
    },
  },
});
