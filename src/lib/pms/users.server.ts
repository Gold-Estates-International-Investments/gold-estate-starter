/**
 * Server-only user management for the PMS. Creates and removes Cloud auth
 * users with the service-role client, after checking that the caller is an
 * active PMS admin.
 */
import type { AppRole } from "./db";
import { forgetAccess, userAccess } from "./access.server";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export async function assertAdmin(userId: string): Promise<void> {
  const { roles, active } = await userAccess(userId);
  if (!roles.includes("admin") || !active) {
    throw new Error("Alleen beheerders kunnen gebruikers beheren.");
  }
}

export interface CreateUserInput {
  email: string;
  fullName: string;
  /** "" = no PMS role (only the own e-mail signature page). */
  role: AppRole | "";
  /** Empty: Cloud e-mails an invitation and the user chooses a password. */
  password?: string | undefined;
  redirectTo: string;
}

export async function createUser(
  input: CreateUserInput,
): Promise<{ id: string; invited: boolean }> {
  const db = await admin();
  const email = input.email.trim().toLowerCase();

  let userId: string;
  let invited = false;
  if (input.password) {
    const { data, error } = await db.auth.admin.createUser({
      email,
      password: input.password,
      email_confirm: true,
      user_metadata: { full_name: input.fullName },
    });
    if (error) throw new Error(translate(error.message));
    userId = data.user.id;
  } else {
    const { data, error } = await db.auth.admin.inviteUserByEmail(email, {
      data: { full_name: input.fullName },
      redirectTo: input.redirectTo,
    });
    if (error) throw new Error(translate(error.message));
    userId = data.user.id;
    invited = true;
  }

  // The on_auth_user_created trigger creates the profile; make sure the name is set.
  await db.from("profiles").upsert({ id: userId, email, full_name: input.fullName });
  if (input.role) {
    const { error: roleError } = await db
      .from("user_roles")
      .upsert({ user_id: userId, role: input.role }, { onConflict: "user_id,role" });
    if (roleError) throw new Error(roleError.message);
  }

  return { id: userId, invited };
}

export async function deleteUser(userId: string): Promise<void> {
  const db = await admin();
  const { error } = await db.auth.admin.deleteUser(userId);
  if (error) throw new Error(translate(error.message));
  forgetAccess(userId);
}

function translate(message: string): string {
  if (/already (been )?registered|already exists/i.test(message)) {
    return "Er bestaat al een gebruiker met dit e-mailadres.";
  }
  if (/password/i.test(message)) return `Wachtwoord niet geldig: ${message}`;
  return message;
}
