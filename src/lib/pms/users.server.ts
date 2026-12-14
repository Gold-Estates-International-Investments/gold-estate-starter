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

export interface TeamInviteStatus {
  /** Local part of the team member's address (before the @). */
  localPart: string;
  /** When the last invitation or new-password link was made. */
  linkAt: string | null;
  /** Last time this person logged in (opening the link logs them in). */
  lastSignInAt: string | null;
  /** When this person last saved their own signature themselves. */
  signatureAt: string | null;
}

/**
 * Follow-up of the WhatsApp invitations: per team address when the link was made, when the
 * person last logged in and when they saved their own signature. Reads auth users with the
 * service-role client, so callers must check rights first.
 */
export async function teamInviteStatus(): Promise<TeamInviteStatus[]> {
  const db = await admin();
  const users: {
    id: string;
    email?: string;
    invited_at?: string;
    recovery_sent_at?: string;
    last_sign_in_at?: string;
  }[] = [];
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(translate(error.message));
    users.push(...data.users);
    if (data.users.length < 1000) break;
  }
  const { data: sigs, error } = await db
    .from("email_signatures")
    .select("local_part, updated_at, updated_by");
  if (error) throw new Error(error.message);
  const latest = (a?: string | null, b?: string | null) =>
    !a ? (b ?? null) : !b ? a : a > b ? a : b;

  const byLocal = new Map<string, TeamInviteStatus>();
  const ids = new Map<string, string[]>();
  for (const u of users) {
    const [local, domain] = (u.email ?? "").toLowerCase().split("@");
    if (!local || !domain || !TEAM_DOMAINS.includes(domain)) continue;
    const prev = byLocal.get(local);
    byLocal.set(local, {
      localPart: local,
      linkAt: latest(prev?.linkAt, latest(u.invited_at, u.recovery_sent_at)),
      lastSignInAt: latest(prev?.lastSignInAt, u.last_sign_in_at),
      signatureAt: null,
    });
    ids.set(local, [...(ids.get(local) ?? []), u.id]);
  }
  for (const s of (sigs ?? []) as {
    local_part: string;
    updated_at: string;
    updated_by: string | null;
  }[]) {
    const row = byLocal.get(s.local_part);
    if (row && s.updated_by && ids.get(s.local_part)?.includes(s.updated_by)) {
      row.signatureAt = s.updated_at;
    }
  }
  return [...byLocal.values()];
}
