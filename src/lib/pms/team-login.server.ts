/**
 * PMS logins of a team member who leaves (or comes back), for XMS Messenger's offboarding.
 * Protected with TEAM_ACCESS_TOKEN (see team-access.server.ts). Nothing is deleted: a login is
 * switched off (profile inactive + auth ban) and can be switched on again. The caller keeps the
 * state before the change, so a restore never gives more than there was.
 */
import { z } from "zod";

export const teamLoginSchema = z.object({
  action: z.enum(["status", "disable", "enable"]),
  /** All addresses of one person (primary address and aliases). */
  emails: z.array(z.string().trim().toLowerCase().email().max(200)).min(1).max(40),
});

export interface TeamLogin {
  id: string;
  email: string;
  active: boolean;
  /** No active sign-in ban. */
  can_sign_in: boolean;
  roles: string[];
  /** Owner of the PMS: never switched off from outside. */
  protected: boolean;
}

/** Long enough to never end by itself; "none" lifts the ban. */
const BAN = "876000h";

type Db = import("@supabase/supabase-js").SupabaseClient;

async function admin(): Promise<Db> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as Db;
}

async function find(db: Db, emails: string[]): Promise<TeamLogin[]> {
  const profiles = await db.from("profiles").select("id, email, active").in("email", emails);
  if (profiles.error) throw new Error(profiles.error.message);
  const rows = (profiles.data ?? []) as Array<{ id: string; email: string; active: boolean }>;
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [roles, owners] = await Promise.all([
    db.from("user_roles").select("user_id, role").in("user_id", ids),
    db.from("pms_bootstrap_admins").select("email"),
  ]);
  if (roles.error) throw new Error(roles.error.message);
  if (owners.error) throw new Error(owners.error.message);
  const ownerSet = new Set(
    ((owners.data ?? []) as Array<{ email: string }>).map((o) => o.email.toLowerCase()),
  );
  return Promise.all(
    rows.map(async (r) => {
      const user = await db.auth.admin.getUserById(r.id);
      if (user.error) throw new Error(user.error.message);
      const until = (user.data.user as { banned_until?: string | null }).banned_until;
      return {
        id: r.id,
        email: r.email.toLowerCase(),
        active: r.active,
        can_sign_in: !until || Date.parse(until) <= Date.now(),
        roles: ((roles.data ?? []) as Array<{ user_id: string; role: string }>)
          .filter((x) => x.user_id === r.id)
          .map((x) => x.role),
        protected: ownerSet.has(r.email.toLowerCase()),
      };
    }),
  );
}

/** Reads, switches off or switches on; returns the logins as they are afterwards. */
export async function teamLogin(input: z.infer<typeof teamLoginSchema>): Promise<TeamLogin[]> {
  const db = await admin();
  const logins = await find(db, input.emails);
  if (input.action === "status") return logins;
  const on = input.action === "enable";
  for (const login of logins) {
    if (login.protected) continue;
    const ban = await db.auth.admin.updateUserById(login.id, { ban_duration: on ? "none" : BAN });
    if (ban.error) throw new Error(ban.error.message);
    const profile = await db.from("profiles").update({ active: on }).eq("id", login.id);
    if (profile.error) throw new Error(profile.error.message);
  }
  return find(db, input.emails);
}
