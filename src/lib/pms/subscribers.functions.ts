/**
 * Removing weekly-mail subscribers from the PMS (e-mail page). Only addresses that are already
 * unsubscribed can be removed, and only by an admin: an active subscriber is first unsubscribed,
 * so nobody disappears from the mailing by accident. Their mail log stays (subscriber_id is set
 * to null), the list of properties already sent to them goes with them.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdmin } from "./users.server";

export const deleteUnsubscribed = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) =>
    z
      .union([
        z.object({ ids: z.array(z.number().int().positive()).min(1).max(500) }),
        z.object({ reason: z.literal("pms") }),
      ])
      .parse(data),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let q = supabaseAdmin.from("mail_subscribers").delete().not("unsubscribed_at", "is", null);
    q = "ids" in data ? q.in("id", data.ids) : q.eq("unsubscribe_reason", data.reason);
    const r = await q.select("id");
    if (r.error) throw new Error(r.error.message);
    return { deleted: r.data?.length ?? 0 };
  });
