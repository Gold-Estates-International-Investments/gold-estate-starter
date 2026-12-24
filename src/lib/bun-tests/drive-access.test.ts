// @ts-nocheck: bun-only test (bun:test has no types in this project).
import { beforeEach, expect, mock, test } from "bun:test";
import { createHmac } from "node:crypto";

const OWNER = "bruno@gold-estates.be";
let user: { email: string; email_confirmed_at: string | null };
let profiles: Array<{ id: string; email: string }>;
let created: string[];

mock.module("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    auth: { admin: { getUserById: async () => ({ data: { user }, error: null }) } },
    from: (table: string) => {
      const done = Promise.resolve({ data: null, error: null });
      const chain = { eq: () => chain, is: () => done };
      return {
        select: () => ({
          in: async (_c: string, v: string[]) => ({
            data: profiles.filter((p) => v.includes(p.email)),
            error: null,
          }),
        }),
        update: () => chain,
        insert: async (row: { local_part: string }) => {
          created.push(`${table}:${row.local_part}`);
          return { error: null };
        },
      };
    },
  },
}));

const { drivePassFor, signDrivePass } = await import("../pms/drive-access.server");
const { teamInviteLink } = await import("../pms/users.server");
const { navAllowed, PMS_NAV } = await import("../../components/pms/nav");
const SECRET = "a-test-secret-of-at-least-24-chars";

beforeEach(() => {
  process.env["TEAM_ACCESS_TOKEN"] = SECRET;
  user = { email: OWNER, email_confirmed_at: "2026-01-01T00:00:00Z" };
  profiles = [
    { id: "owner", email: OWNER },
    { id: "someone", email: "someone@gold-estates.be" },
  ];
  created = [];
});

test("the pass is signed for one purpose, 10 minutes, and never holds the secret", async () => {
  const [body, mac] = (await signDrivePass(SECRET, 1_000)).split(".");
  expect(JSON.parse(Buffer.from(body, "base64url").toString())).toEqual({
    doel: "drive-toegang",
    exp: 601_000,
  });
  expect(mac).toBe(
    createHmac("sha256", SECRET).update(`drive-toegang.${body}`).digest("base64url"),
  );
});

test("only the owner's confirmed login gets a pass", async () => {
  expect((await drivePassFor("owner")).pass).toContain(".");
  user = { ...user, email: "someone@gold-estates.be" };
  await expect(drivePassFor("someone")).rejects.toThrow("alleen voor de eigenaar");
  user = { email: OWNER, email_confirmed_at: null };
  await expect(drivePassFor("owner")).rejects.toThrow("alleen voor de eigenaar");
});

test("no pass without the shared secret", async () => {
  delete process.env["TEAM_ACCESS_TOKEN"];
  await expect(drivePassFor("owner")).rejects.toThrow("TEAM_ACCESS_TOKEN");
});

test("the menu item is hidden for other admins", () => {
  const item = PMS_NAV.find((n) => n.key === "drive");
  const auth = (email: string) => ({
    isAdmin: true,
    can: () => true,
    session: { user: { email } },
  });
  expect(navAllowed(auth(OWNER), item)).toBe(true);
  expect(navAllowed(auth("someone@gold-estates.be"), item)).toBe(false);
});

test("nobody else can make a new-password link for the owner's account", async () => {
  for (const by of ["someone", null])
    await expect(teamInviteLink("bruno", "B", "https://x.test", by)).rejects.toThrow("eigenaar");
  profiles = [];
  await expect(teamInviteLink("bruno", "B", "https://x.test", "someone")).rejects.toThrow(
    "eigenaar",
  );
  expect(created).toEqual([]);
  profiles = [
    { id: "owner", email: OWNER },
    { id: "someone", email: "someone@gold-estates.be" },
  ];
  await teamInviteLink("bruno", "B", "https://x.test", "owner");
  await teamInviteLink("someone", "S", "https://x.test", "owner");
  expect(created).toEqual(["team_invites:bruno", "team_invites:someone"]);
});
