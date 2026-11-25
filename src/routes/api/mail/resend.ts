import { createFileRoute } from "@tanstack/react-router";
import { applyResendEvent } from "@/lib/weekly-mail.server";

/**
 * POST /api/mail/resend — Resend webhook (delivered, bounced, complained, opened, clicked, …).
 * Set it up in Resend → Webhooks with this URL; put its signing secret (whsec_…) in the Cloud
 * secret RESEND_WEBHOOK_SECRET. Requests without a valid signature are refused.
 */
async function verified(request: Request, body: string): Promise<boolean> {
  const secret = process.env["RESEND_WEBHOOK_SECRET"];
  if (!secret) return false;
  const id = request.headers.get("svix-id");
  const ts = request.headers.get("svix-timestamp");
  const sigs = request.headers.get("svix-signature");
  if (!id || !ts || !sigs) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 600) return false;
  const raw = Uint8Array.from(atob(secret.replace(/^whsec_/, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const mac = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${id}.${ts}.${body}`),
  );
  const expected = btoa(String.fromCharCode(...new Uint8Array(mac)));
  return sigs.split(" ").some((s) => s.split(",")[1] === expected);
}

export const Route = createFileRoute("/api/mail/resend")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = await request.text();
        if (!(await verified(request, body))) return new Response("Unauthorized", { status: 401 });
        try {
          return Response.json(await applyResendEvent(JSON.parse(body)));
        } catch (err) {
          console.error("[resend webhook]", err);
          return Response.json({ ok: false }, { status: 500 });
        }
      },
    },
  },
});
