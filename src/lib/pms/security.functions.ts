/**
 * Server functions for PMS → Aanvragen & beveiliging (staff only).
 * Runtime helpers live in ./security.server.ts and ../leads.server.ts.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { retryLeads } from "@/lib/leads.server";
import { assertStaff, turnstileStats } from "./security.server";

export const getTurnstileStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((data: { days: number }) =>
    z.object({ days: z.number().int().min(1).max(30) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertStaff(context.userId);
    return turnstileStats(data.days);
  });

/** Sends the leads that did not reach HighLevel yet (normally done every night). */
export const resendLeads = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertStaff(context.userId);
    return retryLeads(25);
  });
