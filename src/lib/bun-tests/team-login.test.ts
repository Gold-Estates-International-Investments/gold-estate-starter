// @ts-nocheck: bun-only test (bun:test has no types in this project).
import { beforeEach, expect, mock, test } from "bun:test";

type Row = Record<string, unknown>;
let tables: Record<string, Row[]>;
let banned: Record<string, string | null>;
let writes: string[];

mock.module("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: (table: string) => ({
      select: () => {
        const all = tables[table] ?? [];
        return Object.assign(Promise.resolve({ data: all, error: null }), {
          in: async (col: string, values: unknown[]) => ({
            data: all.filter((r) => values.includes(r[col])),
            error: null,
          }),
        });
      },
      update: (patch: Row) => ({
        eq: async (col: string, value: unknown) => {
          for (const r of tables[table] ?? []) if (r[col] === value) Object.assign(r, patch);
          writes.push(`${table}:${String(value)}:${JSON.stringify(patch)}`);
          return { error: null };
        },
      }),
    }),
    auth: {
      admin: {
        getUserById: async (id: string) => ({
          data: { user: { id, banned_until: banned[id] ?? null } },
          error: null,
        }),
        updateUserById: async (id: string, attrs: { ban_duration: string }) => {
          banned[id] = attrs.ban_duration === "none" ? null : "2126-01-01T00:00:00Z";
          writes.push(`ban:${id}:${attrs.ban_duration}`);
          return { data: {}, error: null };
        },
      },
    },
  },
}));

const { teamLogin, teamLoginSchema } = await import("../pms/team-login.server");

beforeEach(() => {
  banned = {};
  writes = [];
  tables = {
    profiles: [
      { id: "o", email: "owner@example.com", active: true },
      { id: "j", email: "jan@example.com", active: true },
    ],
    user_roles: [{ user_id: "j", role: "agent" }],
    pms_bootstrap_admins: [{ email: "Owner@example.com" }],
  };
});

test("status only reads", async () => {
  expect(await teamLogin({ action: "status", emails: ["jan@example.com"] })).toEqual([
    {
      id: "j",
      email: "jan@example.com",
      active: true,
      can_sign_in: true,
      roles: ["agent"],
      protected: false,
    },
  ]);
  expect(writes).toEqual([]);
});

test("disable switches profile and sign-in off, enable switches both on, roles stay", async () => {
  const [off] = await teamLogin({ action: "disable", emails: ["jan@example.com"] });
  expect(off).toMatchObject({ active: false, can_sign_in: false, roles: ["agent"] });
  const [on] = await teamLogin({ action: "enable", emails: ["jan@example.com"] });
  expect(on).toMatchObject({ active: true, can_sign_in: true, roles: ["agent"] });
});

test("the owner is never switched off", async () => {
  const [owner] = await teamLogin({ action: "disable", emails: ["owner@example.com"] });
  expect(owner).toMatchObject({ protected: true, active: true, can_sign_in: true });
  expect(writes).toEqual([]);
});

test("only known actions", () => {
  expect(teamLoginSchema.safeParse({ action: "delete", emails: ["a@b.co"] }).success).toBe(false);
});
