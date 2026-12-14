/**
 * Server functions for PMS user management. Runtime helpers live in
 * ./users.server.ts; this file only declares the RPCs.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertPermission } from "./access.server";
import {
  assertAdmin,
  createUser,
  deleteUser,
  teamInviteLink,
  teamInviteStatus,
} from "./users.server";

const createSchema = z.object({
  email: z.string().email(),
  fullName: z.string().min(1).max(200),
  // "" = no PMS role: the user only fills in their own e-mail signature.
  role: z.enum(["admin", "employee", "agent", ""]),
  password: z.string().min(10).max(200).optional().or(z.literal("")),
  redirectTo: z.string().url(),
});

export const createPmsUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => createSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    return createUser({ ...data, password: data.password || undefined });
  });

export const deletePmsUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => z.object({ userId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    if (data.userId === context.userId) throw new Error("Je kunt jezelf niet verwijderen.");
    await deleteUser(data.userId);
    return { ok: true };
  });

/** Admin or "signatures" right: a personal login link for one team member, to send by WhatsApp (no e-mail sent). */
export const createTeamInviteLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) =>
    z
      .object({
        localPart: z.string().regex(/^[a-z0-9._-]+$/),
        fullName: z.string().min(1).max(200),
        redirectTo: z.string().url(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertPermission(context.userId, "signatures", "Alleen beheerders kunnen uitnodigen.");
    return teamInviteLink(data.localPart, data.fullName, data.redirectTo, context.userId);
  });

/** Admin or "signatures" right: who opened their invitation and saved their signature. */
export const getTeamInviteStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertPermission(context.userId, "signatures", "Alleen beheerders zien dit.");
    return teamInviteStatus();
  });
