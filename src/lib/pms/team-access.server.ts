/**
 * Endpoints for XMS Messenger (tool "teamlid aanmaken"), protected with the TEAM_ACCESS_TOKEN
 * secret (same value in both projects):
 *  - who may create team members, with which GOAT roles (PMS → Gebruikers → Rechten,
 *    right "team_create"), read on every call by XMS, so never cached here;
 *  - a PMS login without a role for a new team member (only the own e-mail signature).
 * No names or e-mail addresses are logged.
 */
import { z } from "zod";

const OWN_DOMAINS = ["gold-estates.be", "gold-estates.com"];
const GOAT_ALLOWED = new Set(["employee", "manager", "admin"]);

export function isTeamAccessAuthorized(header: string | null): boolean {
  const expected = process.env["TEAM_ACCESS_TOKEN"];
  if (!expected || expected.length < 24 || !header?.startsWith("Bearer ")) return false;
  const given = header.slice(7);
  if (given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export interface TeamCreateAccess {
  email: string;
  /** The same mailbox on our other domain (pieter@gold-estates.be ↔ pieter@gold-estates.com). */
  aliases: string[];
  goat_roles: string[];
  daily_limit?: number;
  active: boolean;
}

export async function listTeamCreateAccess(): Promise<TeamCreateAccess[]> {
  const db = await admin();
  const perms = await db
    .from("user_permissions" as never)
    .select("user_id, options")
    .eq("permission" as never, "team_create" as never);
  if (perms.error) throw new Error(perms.error.message);
  const rows = (perms.data ?? []) as Array<{
    user_id: string;
    options: { goat_roles?: unknown; daily_limit?: unknown } | null;
  }>;
  if (rows.length === 0) return [];
  const profiles = await db
    .from("profiles")
    .select("id, email, active")
    .in(
      "id",
      rows.map((r) => r.user_id),
    );
  if (profiles.error) throw new Error(profiles.error.message);
  const byId = new Map(
    ((profiles.data ?? []) as Array<{ id: string; email: string; active: boolean }>).map((p) => [
      p.id,
      p,
    ]),
  );
  return rows.flatMap((r) => {
    const p = byId.get(r.user_id);
    if (!p) return [];
    const email = p.email.toLowerCase();
    const [local, domain] = email.split("@");
    const aliases = OWN_DOMAINS.includes(domain ?? "")
      ? OWN_DOMAINS.filter((d) => d !== domain).map((d) => `${local}@${d}`)
      : [];
    const roles = Array.isArray(r.options?.goat_roles)
      ? (r.options.goat_roles as unknown[]).filter(
          (x): x is string => typeof x === "string" && GOAT_ALLOWED.has(x),
        )
      : [];
    const limit = Number(r.options?.daily_limit);
    return [
      {
        email,
        aliases,
        goat_roles: roles,
        ...(Number.isInteger(limit) && limit > 0 ? { daily_limit: limit } : {}),
        active: p.active,
      },
    ];
  });
}

export const teamAccountSchema = z.object({
  email: z.string().email().max(200),
  full_name: z.string().trim().min(1).max(200),
  /** From the application page (db/pms/106): prefilled in the e-mail signature. */
  phone: z.string().trim().max(40).optional(),
  job_title: z.string().trim().max(120).optional(),
  /** true: also return a personal 7-day link to set the PMS password (for the welcome mail). */
  invite: z.boolean().optional(),
});

/**
 * A PMS login without a role: the person only sees their own e-mail signature and the guide.
 * No e-mail is sent; they log in with the invitation link from the signatures page.
 */
export async function createTeamAccount(
  input: z.infer<typeof teamAccountSchema>,
): Promise<{ status: "created" | "exists"; id: string; invite_link?: string }> {
  const res = await ensureTeamAccount(input);
  await prefillSignature(input);
  if (!input.invite) return res;
  const [local, domain] = input.email.trim().toLowerCase().split("@");
  if (!local || !OWN_DOMAINS.includes(domain ?? "")) return res;
  const { teamInviteLink } = await import("./users.server");
  const { link } = await teamInviteLink(local, input.full_name, "/pms-admin/account", null);
  return { ...res, invite_link: link };
}

/** Phone and job title from the application, only where the signature has none yet. */
async function prefillSignature(input: z.infer<typeof teamAccountSchema>) {
  if (!input.phone && !input.job_title) return;
  const [local, domain] = input.email.trim().toLowerCase().split("@");
  if (!local || !OWN_DOMAINS.includes(domain ?? "") || !/^[a-z0-9._-]+$/.test(local)) return;
  const db = (await admin()) as unknown as import("@supabase/supabase-js").SupabaseClient;
  const { data } = await db
    .from("email_signatures")
    .select("phone, job_title")
    .eq("local_part", local)
    .maybeSingle();
  const row = (data ?? {}) as { phone?: string | null; job_title?: string | null };
  const patch: Record<string, string> = {};
  if (input.phone && !row.phone) patch["phone"] = input.phone;
  if (input.job_title && !row.job_title) patch["job_title"] = input.job_title;
  if (Object.keys(patch).length)
    await db.from("email_signatures").update(patch).eq("local_part", local);
}

async function ensureTeamAccount(
  input: z.infer<typeof teamAccountSchema>,
): Promise<{ status: "created" | "exists"; id: string }> {
  const db = await admin();
  const email = input.email.trim().toLowerCase();
  const existing = await db.from("profiles").select("id").ilike("email", email).maybeSingle();
  if (existing.error) throw new Error(existing.error.message);
  if (existing.data) return { status: "exists", id: (existing.data as { id: string }).id };

  const { data, error } = await db.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { full_name: input.full_name },
  });
  if (error) {
    if (/already (been )?registered|already exists/i.test(error.message)) {
      return { status: "exists", id: "" };
    }
    throw new Error(error.message);
  }
  const id = data.user.id;
  await db.from("profiles").upsert({ id, email, full_name: input.full_name });

  // Their signature row, so the page is ready when they first log in.
  const [local, domain] = email.split("@");
  if (local && OWN_DOMAINS.includes(domain ?? "") && /^[a-z0-9._-]+$/.test(local)) {
    await db
      .from("email_signatures" as never)
      .upsert({ local_part: local, full_name: input.full_name } as never, {
        onConflict: "local_part",
        ignoreDuplicates: true,
      });
  }
  return { status: "created", id };
}
