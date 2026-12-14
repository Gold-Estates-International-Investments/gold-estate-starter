/**
 * PMS dashboard "Vandaag" (src/routes/pms-admin/index.tsx): today's partner mails and replies,
 * website requests, open problems and the WhatsApp notices sent (src/lib/pms/notify.server.ts).
 * Admins only: it shows names and e-mail addresses.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Digest, NoticeLog } from "./notify.server";

export const getToday = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ digest: Digest; notices: NoticeLog[] }> => {
    const { userAccess } = await import("./access.server");
    const { roles, active } = await userAccess(context.userId);
    if (!roles.includes("admin") || !active) throw new Error("Alleen voor beheerders.");
    const n = await import("./notify.server");
    const [digest, notices] = await Promise.all([n.digest(), n.recentNotices()]);
    return { digest, notices: notices.slice(0, 10) };
  });
