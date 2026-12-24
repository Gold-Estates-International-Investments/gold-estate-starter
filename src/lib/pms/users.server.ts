/**
 * Server-only user management for the PMS. Creates and removes Cloud auth
 * users with the service-role client, after checking that the caller is an
 * active PMS admin.
 */
import type { AppRole } from "./db";
import { forgetAccess, userAccess } from "./access.server";
import { isOwnerEmail } from "./owner";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/** team_invites is newer than the generated types (db/pms/103_team_invites.sql). */
async function invites() {
  const db = (await admin()) as unknown as import("@supabase/supabase-js").SupabaseClient;
  return db.from("team_invites");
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
const PUBLIC_ORIGIN = "https://gold-estates.com";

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
  /** PMS user id, or null when XMS Messenger makes the link (new team member flow). */
  createdBy: string | null,
): Promise<{ link: string; email: string; existing: boolean }> {
  const db = await admin();
  const local = localPart.trim().toLowerCase();
  let found = await findTeamProfile(local);
  const existing = Boolean(found);
  // Such a link sets a new password: nobody but the owner can make one for the owner's account.
  if (TEAM_DOMAINS.some((d) => isOwnerEmail(`${local}@${d}`)) && createdBy !== found?.id)
    throw new Error("Een link voor het account van de eigenaar kan alleen de eigenaar zelf maken.");

  if (!found) {
    // New team member: create the login now (no e-mail is sent; the generated link is not
    // used). The short link below makes a fresh login link each time it is opened.
    const email = `${local}@gold-estates.com`;
    const { data, error: linkError } = await db.auth.admin.generateLink({
      type: "invite",
      email,
      options: { data: { full_name: fullName }, redirectTo: `${PUBLIC_ORIGIN}/pms-admin/account` },
    });
    if (linkError) throw new Error(translate(linkError.message));
    // The on_auth_user_created trigger creates the profile; make sure the name is set.
    await db.from("profiles").upsert({ id: data.user.id, email, full_name: fullName });
    found = { id: data.user.id, email };
  }

  // One valid short code per person: older ones stop working.
  const now = new Date().toISOString();
  await (
    await invites()
  )
    .update({ revoked_at: now })
    .eq("local_part", local)
    .is("revoked_at", null);
  const code = inviteCode();
  const { error } = await (
    await invites()
  ).insert({ code, local_part: local, created_by: createdBy });
  if (error) throw new Error(error.message);

  return {
    // Always the live site, also when the link is made from the AI Studio preview.
    link: `${PUBLIC_ORIGIN}/uitnodiging/${code}`,
    email: found.email,
    existing,
  };
}

async function findTeamProfile(local: string): Promise<{ id: string; email: string } | undefined> {
  const db = await admin();
  const { data: rows, error } = await db
    .from("profiles")
    .select("id, email")
    .in(
      "email",
      TEAM_DOMAINS.map((d) => `${local}@${d}`),
    );
  if (error) throw new Error(error.message);
  return (rows ?? [])[0] as { id: string; email: string } | undefined;
}

/** 10 characters from a-z and 2-9 (no 0/1 to avoid o/l mix-ups): about 50 bits. */
function inviteCode(): string {
  const alphabet = "abcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

/**
 * Opening a short invitation link: checks the code, records the visit and returns a fresh
 * one-time login link (new-password flow) that lands on /pms-admin/account. Null when the code
 * is unknown, replaced by a newer one or older than 7 days.
 */
export async function openTeamInvite(code: string): Promise<string | null> {
  if (!/^[a-z0-9]{8,32}$/.test(code)) return null;
  const db = await admin();
  const { data, error } = await (
    await invites()
  )
    .select("code, local_part, expires_at, revoked_at, first_opened_at, open_count")
    .eq("code", code)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const invite = data as {
    code: string;
    local_part: string;
    expires_at: string;
    revoked_at: string | null;
    first_opened_at: string | null;
    open_count: number;
  } | null;
  if (!invite || invite.revoked_at || new Date(invite.expires_at) < new Date()) return null;

  const profile = await findTeamProfile(invite.local_part);
  if (!profile) return null;
  const { data: link, error: linkError } = await db.auth.admin.generateLink({
    type: "recovery",
    email: profile.email,
    options: { redirectTo: `${PUBLIC_ORIGIN}/pms-admin/account` },
  });
  if (linkError) throw new Error(translate(linkError.message));

  const now = new Date().toISOString();
  await (
    await invites()
  )
    .update({
      first_opened_at: invite.first_opened_at ?? now,
      last_opened_at: now,
      open_count: invite.open_count + 1,
    })
    .eq("code", code);
  return link.properties.action_link;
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
  /** When the newest short invitation link was first opened. */
  openedAt: string | null;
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
      openedAt: null,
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
  const { data: inviteRows, error: inviteError } = await (
    await invites()
  )
    .select("local_part, created_at, first_opened_at")
    .is("revoked_at", null);
  if (inviteError) throw new Error(inviteError.message);
  for (const i of (inviteRows ?? []) as {
    local_part: string;
    created_at: string;
    first_opened_at: string | null;
  }[]) {
    const row = byLocal.get(i.local_part);
    if (!row) continue;
    row.linkAt = i.created_at;
    row.openedAt = i.first_opened_at;
  }
  return [...byLocal.values()];
}
