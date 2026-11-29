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

/** PMS → SEO & Content → "Kansen voor pagina's" (src/lib/pms/content.server.ts). */
export const getPageChances = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((data: { days: number }) =>
    z.object({ days: z.number().int().min(7).max(500) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertStaff(context.userId);
    const { pageChances } = await import("./content.server");
    return pageChances(data.days);
  });

/** PMS → Aanvragen: look the not-sent leads up in HighLevel and GOAT (src/lib/pms/lead-check.server.ts). */
export const checkLeadsNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertStaff(context.userId);
    const { checkLeads } = await import("./lead-check.server");
    return checkLeads();
  });

/** PMS → SEO & Content → Links: is our link still there (src/lib/pms/links.server.ts)? */
export const checkProspectLinks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: { id?: number }) =>
    z.object({ id: z.number().int().positive().optional() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertStaff(context.userId);
    const { checkLinks } = await import("./links.server");
    return checkLinks(data.id);
  });

/** PMS → SEO & Content → Social: the social accounts connected in HighLevel (src/lib/pms/social.server.ts). */
export const getSocialAccounts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertStaff(context.userId);
    const { socialAccountRoles } = await import("./social.server");
    try {
      return { ok: true as const, accounts: await socialAccountRoles() };
    } catch (err) {
      return {
        ok: false as const,
        error: String((err as Error)?.message ?? err).slice(0, 200),
        accounts: [],
      };
    }
  });
