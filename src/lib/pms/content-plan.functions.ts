/**
 * Server functions for PMS → Blog "Contentplanning" and the alerts at the top of the PMS
 * (src/lib/pms/content-plan.server.ts, src/lib/pms/alerts.server.ts). Staff only; changing the
 * mix needs an editor.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertStaff } from "./security.server";

export const getContentPlan = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertStaff(context.userId);
    const { contentPlan } = await import("./content-plan.server");
    return contentPlan();
  });

export const setContentMix = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: { es: number }) =>
    z.object({ es: z.number().int().min(0).max(100) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { userAccess } = await import("./access.server");
    const { roles, active } = await userAccess(context.userId);
    if (!active || !(roles.includes("admin") || roles.includes("employee")))
      throw new Error("Alleen beheerders en medewerkers kunnen de verhouding wijzigen.");
    const { saveContentMix } = await import("./content-plan.server");
    return saveContentMix(data.es);
  });

export const getOpsAlerts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertStaff(context.userId);
    const { openAlerts } = await import("./alerts.server");
    return openAlerts();
  });
