/**
 * Roles and "active" of a PMS user for server checks, kept 60 seconds per user in memory:
 * a page that calls several server functions asks the database once, not per call.
 * A role change or deactivation takes effect within a minute (the database rules apply at once).
 */
import type { AppRole } from "./db";

const cache = new Map<string, { at: number; value: Promise<Access> }>();
const TTL = 60_000;

export interface Access {
  roles: AppRole[];
  active: boolean;
  /** Extra rights (db/pms/102_permissions.sql); empty before that file runs. */
  permissions: string[];
}

export async function userAccess(userId: string): Promise<Access> {
  const hit = cache.get(userId);
  if (hit && Date.now() - hit.at < TTL) {
    const { awaitShared } = await import("../shared-promise.server");
    return awaitShared(hit.value, () => {
      cache.delete(userId);
      return userAccess(userId);
    });
  }
  const value = (async () => {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const [roles, profile, perms] = await Promise.all([
      db.from("user_roles").select("role").eq("user_id", userId),
      db.from("profiles").select("active").eq("id", userId).maybeSingle(),
      db
        .from("user_permissions" as never)
        .select("permission")
        .eq("user_id" as never, userId as never),
    ]);
    if (roles.error) throw new Error(roles.error.message);
    if (profile.error) throw new Error(profile.error.message);
    return {
      roles: ((roles.data ?? []) as Array<{ role: AppRole }>).map((r) => r.role),
      active: Boolean((profile.data as { active?: boolean } | null)?.active),
      permissions: ((perms.data ?? []) as Array<{ permission: string }>).map((p) => p.permission),
    };
  })();
  cache.set(userId, { at: Date.now(), value });
  value.catch(() => cache.delete(userId)); // a failure is not remembered
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return value;
}

/** After a change to a user's roles or profile (PMS → Gebruikers). */
export function forgetAccess(userId: string) {
  cache.delete(userId);
}

/** Throws unless the user is an active admin or has this right (PMS → Gebruikers → Rechten). */
export async function assertPermission(
  userId: string,
  permission: string,
  message = "Je hebt hier geen rechten voor.",
): Promise<void> {
  const { roles, active, permissions } = await userAccess(userId);
  if (!active || !(roles.includes("admin") || permissions.includes(permission))) {
    throw new Error(message);
  }
}
