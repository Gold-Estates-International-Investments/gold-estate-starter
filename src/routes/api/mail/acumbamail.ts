import { createFileRoute } from "@tanstack/react-router";
import { acumbaEnabled, applyAcumbaEvent, webhookKey } from "@/lib/acumbamail.server";

/**
 * POST /api/mail/acumbamail?k=<key> — Acumbamail's SMTP webhook (delivered, bounces,
 * complaints). Set up automatically by the weekly mail run (acumbaSetup); the key in the URL
 * is derived from ACUMBAMAIL_AUTH_TOKEN, so only Acumbamail knows it.
 */
export const Route = createFileRoute("/api/mail/acumbamail")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const k = new URL(request.url).searchParams.get("k") ?? "";
        if (!acumbaEnabled() || k !== (await webhookKey()))
          return new Response("Unauthorized", { status: 401 });
        const raw = await request.text();
        let payload: unknown;
        try {
          payload = JSON.parse(raw);
        } catch {
          // Form-encoded: one event as fields.
          payload = Object.fromEntries(new URLSearchParams(raw));
        }
        try {
          const r = await applyAcumbaEvent(payload);
          if (!r.events) console.warn("[acumbamail webhook] no events in", raw.slice(0, 300));
          return Response.json(r);
        } catch (err) {
          console.error("[acumbamail webhook]", err);
          return Response.json({ ok: false }, { status: 500 });
        }
      },
      // Some services check the URL with a GET first.
      GET: () => new Response("OK"),
    },
  },
});
