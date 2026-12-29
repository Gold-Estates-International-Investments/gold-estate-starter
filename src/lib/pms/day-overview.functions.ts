/** PMS dashboard "Per dag" (./day-overview.tsx): what happened per calendar day. Admins only. */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { OverviewDay } from "./day-overview.server";

export const getDayOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<OverviewDay[]> => {
    const { userAccess } = await import("./access.server");
    const { roles, active } = await userAccess(context.userId);
    if (!roles.includes("admin") || !active) throw new Error("Alleen voor beheerders.");
    return (await import("./day-overview.server")).dayOverview();
  });
