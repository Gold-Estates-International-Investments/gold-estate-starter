// @ts-nocheck
import { expect, test } from "bun:test";
import { mailDays, mailProblem } from "../pms/partner-mail-log";

const row = { name: "Hotel X", email: "x@example.com", page_town: "Altea", outreach_error: null };

test("mails per Brussels day, newest first, reminder on its own day", () => {
  const days = mailDays([
    { ...row, id: 1, mailed_at: "2026-12-21T08:41:00Z", reminded_at: "2026-12-28T08:42:00Z" },
    // 23:30 UTC is already the next day in Brussels.
    { ...row, id: 2, mailed_at: "2026-12-27T23:30:00Z", reminded_at: null },
    { ...row, id: 3, mailed_at: null, reminded_at: null, outreach_error: "bounce" },
  ]);
  expect(days.map((d) => [d.day, d.mails.map((m) => m.key)])).toEqual([
    ["2026-12-28", ["2-eerste mail", "1-herinnering"]],
    ["2026-12-21", ["1-eerste mail"]],
  ]);
});

test("reasons in Dutch", () => {
  expect(mailProblem("skip: website answers 404")).toBe("website werkt niet");
  expect(mailProblem("hold: Google: makelaar")).toBe("eerst na te kijken: Google: makelaar");
  expect(mailProblem("550 no such user")).toBe("550 no such user");
});
