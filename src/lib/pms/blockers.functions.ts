/** PMS → Wie mag blokkeren: a short pass for the owner's browser (see drive-access.server.ts). */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getBlockersPass = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { drivePassFor } = await import("./drive-access.server");
    return drivePassFor(context.userId, "vertrek-rechten");
  });
