import { createFileRoute } from "@tanstack/react-router";
import type { z } from "zod";
import {
  handleImport,
  importRequestSchema,
  isAuthorized,
  type ImportRequest,
} from "@/lib/pms/import.server";
import {
  handlePartnerRequest,
  PARTNER_ACTIONS,
  partnerRequestSchema,
} from "@/lib/pms/partner-conversations.server";
import {
  handleSocialRequest,
  SOCIAL_ACTIONS,
  socialRequestSchema,
} from "@/lib/pms/social-comments-run.server";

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
        // The partner conversations and the social comments have their own schema and file.
        const action = String((body as { action?: unknown } | null)?.action ?? "");
        const partner = PARTNER_ACTIONS.has(action);
        if (SOCIAL_ACTIONS.has(action)) {
          const req = socialRequestSchema.safeParse(body);
          if (!req.success) return Response.json({ error: "Invalid request" }, { status: 400 });
          try {
            return Response.json(await handleSocialRequest(req.data));
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            console.error("[pms-import]", action, message);
            return Response.json({ error: message }, { status: 500 });
          }
        }
        const parsed = partner
          ? partnerRequestSchema.safeParse(body)
          : importRequestSchema.safeParse(body);
        if (!parsed.success) {
          return Response.json(
            { error: "Invalid request", issues: parsed.error.issues.slice(0, 5) },
            { status: 400 },
          );
        }
        try {
          return Response.json(
            partner
              ? await handlePartnerRequest(parsed.data as z.infer<typeof partnerRequestSchema>)
              : await handleImport(parsed.data as ImportRequest),
          );
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          console.error("[pms-import]", parsed.data.action, message);
          return Response.json({ error: message }, { status: 500 });
        }
      },
    },
  },
});
