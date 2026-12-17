/**
 * Follow-up mails, test step (17 Dec 2026, Bruno): send one rendered mail from the Gmail of a
 * seller (GOAT user) to the logged-in admin only, optionally put a note on a GOAT test contact,
 * and check the thread for a reply. Sending goes through XMS Messenger, which holds the Google
 * service account (src/server/xms-messenger.ts). Admins only; the recipient is never free input.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const TEAM_DOMAINS = /@gold-estates\.(be|com)$/i;

async function adminEmail(userId: string, claims: Record<string, unknown>): Promise<string> {
  const { userAccess } = await import("./access.server");
  const { roles, active } = await userAccess(userId);
  if (!roles.includes("admin") || !active) throw new Error("Alleen voor beheerders.");
  const email = String(claims["email"] ?? "").toLowerCase();
  if (!email.includes("@")) throw new Error("Je PMS-account heeft geen e-mailadres.");
  return email;
}

export interface FollowupSeller {
  name: string;
  email: string;
}

/** Active GOAT users with a team address: the people a follow-up mail can be sent as. */
export const followupSellers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<FollowupSeller[]> => {
    await adminEmail(context.userId, context.claims as Record<string, unknown>);
    const key = process.env["GOAT_API_KEY"];
    if (!key) throw new Error("GOAT_API_KEY ontbreekt.");
    const url =
      process.env["GOAT_GET_USERS_URL"] ||
      "https://n8n.srv1410779.hstgr.cloud/webhook/get-all-users";
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`GOAT antwoordde ${res.status}.`);
    const body = (await res.json()) as unknown;
    const list = (
      Array.isArray(body)
        ? body
        : ((body as Record<string, unknown>)["users"] ??
          (body as Record<string, unknown>)["data"] ??
          [])
    ) as Array<Record<string, unknown>>;
    return list
      .filter((u) => u["is_active"] !== false && u["active"] !== false)
      .map((u) => ({
        name: String(u["name"] ?? u["full_name"] ?? u["email"] ?? ""),
        email: String(u["email"] ?? "").toLowerCase(),
      }))
      .filter((u) => TEAM_DOMAINS.test(u.email))
      .sort((a, b) => a.name.localeCompare(b.name));
  });

const testInput = z.object({
  seller: z.string().email().regex(TEAM_DOMAINS),
  sellerName: z.string().min(2).max(80),
  subject: z.string().min(1).max(200),
  html: z.string().min(20).max(110_000),
  label: z.string().max(80),
  /** Phone of a GOAT TEST contact for the note; empty = no note. */
  notePhone: z.string().max(30).optional(),
});

export const sendFollowupTest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => testInput.parse(d))
  .handler(async ({ data, context }) => {
    const to = await adminEmail(context.userId, context.claims as Record<string, unknown>);
    const { xms } = await import("@/server/xms-messenger");
    const sent = await xms.sendFollowupMail({
      seller: data.seller,
      sellerName: data.sellerName,
      to,
      subject: `[TEST] ${data.subject}`,
      html: data.html,
    });
    let note: string | null = null;
    if (data.notePhone?.trim()) {
      try {
        await xms.goatNote({
          phone: data.notePhone.trim(),
          note: `✉️ TEST opvolgmail verzonden: ${data.label}\n👤 Afzender: ${data.sellerName} <${sent.from}>\n📝 Onderwerp: ${data.subject}`,
        });
        note = "ok";
      } catch (err) {
        note = err instanceof Error ? err.message : String(err);
      }
    }
    return { to, ...sent, note };
  });

export const checkFollowupTest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z.object({ seller: z.string().email().regex(TEAM_DOMAINS), threadId: z.string() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await adminEmail(context.userId, context.claims as Record<string, unknown>);
    const { xms } = await import("@/server/xms-messenger");
    return xms.checkFollowupThread(data);
  });
