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
  if (/eigenaar/i.test(message)) return "Het account van de eigenaar kan niet verwijderd worden.";
  if (/already (been )?registered|already exists/i.test(message)) {
    return "Er bestaat al een gebruiker met dit e-mailadres.";
  }
  if (/password/i.test(message)) return `Wachtwoord niet geldig: ${message}`;
  return message;
}

const TEAM_DOMAINS = ["gold-estates.be", "gold-estates.com"];

/**
 * A personal link for one team member (by the part of their e-mail before "@"), for Bruno to
 * send by WhatsApp. New people get a login without a PMS role (invite link, no e-mail is
 * sent); people who already have a login get a link to set a new password. Both land on
 * /pms-admin/account, where they choose a password, then go on to their e-mail signature.
 */
export async function teamInviteLink(
  localPart: string,
  fullName: string,
  redirectTo: string,
): Promise<{ link: string; email: string; existing: boolean }> {
  const db = await admin();
  const local = localPart.trim().toLowerCase();
  const { data: rows, error } = await db
    .from("profiles")
    .select("id, email")
    .in(
      "email",
      TEAM_DOMAINS.map((d) => `${local}@${d}`),
    );
  if (error) throw new Error(error.message);
  const found = (rows ?? [])[0] as { id: string; email: string } | undefined;

  if (found) {
    const { data, error: linkError } = await db.auth.admin.generateLink({
      type: "recovery",
      email: found.email,
      options: { redirectTo },
    });
    if (linkError) throw new Error(translate(linkError.message));
    return { link: data.properties.action_link, email: found.email, existing: true };
  }

  const email = `${local}@gold-estates.com`;
  const { data, error: linkError } = await db.auth.admin.generateLink({
    type: "invite",
    email,
    options: { data: { full_name: fullName }, redirectTo },
  });
  if (linkError) throw new Error(translate(linkError.message));
  // The on_auth_user_created trigger creates the profile; make sure the name is set.
  await db.from("profiles").upsert({ id: data.user.id, email, full_name: fullName });
  return { link: data.properties.action_link, email, existing: false };
}
