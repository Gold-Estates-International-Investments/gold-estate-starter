// @ts-nocheck
import { describe, expect, test } from "bun:test";
import { brusselsMidnight, reportText } from "../pms/notify.server";

describe("notify", () => {
  test("Brussels midnight in winter and summer", () => {
    expect(brusselsMidnight(new Date("2026-12-14T17:00:00Z"))).toBe("2026-12-13T23:00:00.000Z");
    expect(brusselsMidnight(new Date("2026-07-01T10:00:00Z"))).toBe("2026-06-30T22:00:00.000Z");
    expect(brusselsMidnight(new Date("2026-12-14T23:30:00Z"))).toBe("2026-12-14T23:00:00.000Z");
    expect(brusselsMidnight(new Date("2026-12-14T17:00:00Z"), true)).toBe(
      "2026-11-30T23:00:00.000Z",
    );
  });

  test("daily report: one line per subject, first names only for requests", () => {
    const t = reportText({
      since: "",
      partners: {
        mailedToday: 14,
        remindedToday: 2,
        mailedMonth: 29,
        monthTarget: 300,
        repliesToday: [{ name: "Hotel Bahía", town: "Mazarrón", email: "x@y.es", replied_at: "" }],
        openReplies: [{ name: "Hotel Bahía", town: "Mazarrón", email: "x@y.es", replied_at: "" }],
        bouncesToday: 0,
        queue: 150,
      },
      requestsToday: [{ name: "Adriana Cukaj", interest: null }],
      metaToday: 3,
      goal: { target: 60, deadline: "2027-03-14", month: 12, lastMonth: 9, projected: 26 },
      links: { at: "", checked: 1200, broken: 2, redirects: 0, autolinks: 300 },
      problems: [],
    });
    expect(t.split("\n")).toEqual([
      "Partner-mails: 14 verstuurd, 2 herinneringen (deze maand 29/300)",
      "Antwoorden: Hotel Bahía (Mazarrón)",
      "Nog op te volgen: 1",
      "Websiteaanvragen: 1 (Adriana)",
      "Meta-formulieren: 3",
      "Doel websiteleads: 12/60 deze maand, op koers voor 26",
      "Links: 2 kapot van 1200 (zie PMS)",
      "Taken: alles in orde",
    ]);
  });
});
