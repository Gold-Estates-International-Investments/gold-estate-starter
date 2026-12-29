// @ts-nocheck: bun-only test (bun:test has no types in this project).
/** Per-day overview (src/lib/pms/day-overview.server.ts). Run: bun test src/lib/bun-tests/day-overview.test.ts */
import { describe, expect, test } from "bun:test";
import { buildDays, importOf, lastDays, overviewLines, runsOn } from "../pms/day-overview.server";
import { TASKS } from "../pms/planning.server";

const now = new Date("2026-12-29T08:00:00Z"); // Tuesday 09:00 Brussels
const feeds = [
  { id: 2, name: "RedSP" },
  { id: 3, name: "Murcia" },
];
const run = (feed_id, started_at, status = "success", created_count = 0) => ({
  feed_id,
  started_at,
  status,
  created_count,
  updated_count: 1,
  removed_count: 2,
});
const empty = {
  posts: [],
  refreshed: [],
  boosts: [],
  towns: [],
  places: [],
  social: [],
  partnerMails: [],
  homeMails: [],
  feeds,
  imports: [],
  runs: [],
};

describe("day overview", () => {
  test("days are Brussels calendar days, also around midnight and the clock change", () => {
    expect(lastDays(3, now)).toEqual(["2026-12-27", "2026-12-28", "2026-12-29"]);
    expect(lastDays(1, new Date("2026-12-28T23:30:00Z"))).toEqual(["2026-12-29"]);
    expect(lastDays(3, new Date("2027-03-28T22:30:00Z"))).toEqual([
      "2027-03-27",
      "2027-03-28",
      "2027-03-29",
    ]);
  });

  test("a text of 00:30 Brussels belongs to that day, not to the UTC day before", () => {
    const d = buildDays(
      {
        ...empty,
        posts: [
          { kind: "guide", published_at: "2026-12-27T23:30:00Z", title: "Gids A" },
          { kind: "article", published_at: "2026-12-28T09:00:00Z", title: "Blog B" },
        ],
        towns: ["2026-12-28T05:47:00Z", "2026-12-28T05:47:01Z"],
      },
      lastDays(2, now),
      now,
    );
    expect(d[0].counts).toMatchObject({ guides: 1, articles: 1, towns: 2, places: 0 });
    expect(d[0].titles).toEqual(["Gids: Gids A", "Blog: Blog B"]);
    expect(d[1].counts.towns).toBe(0);
  });

  test("import: failed, unfinished and missing feeds are named; today may still come", () => {
    const rows = [run(2, "2026-12-28T21:17:00Z", "success", 5)];
    expect(importOf(rows, feeds, true)).toEqual({
      created: 5,
      updated: 1,
      removed: 2,
      ok: 1,
      feeds: 2,
      problems: ["Murcia: niet gelopen"],
    });
    expect(importOf([], feeds, false).problems).toEqual([]);
    expect(importOf([run(2, "", "failed"), run(3, "", "running")], feeds, true).problems).toEqual([
      "RedSP: mislukt",
      "Murcia: niet afgewerkt",
    ]);
    // A second, good run repairs the first.
    expect(importOf([run(2, "", "failed"), run(2, ""), run(3, "")], feeds, true).ok).toBe(2);
  });

  test("tasks: failed and never started are shown, not on days they do not run", () => {
    const refresh = TASKS.find((t) => t.key === "blog-refresh"); // Mondays
    expect(runsOn(refresh, "2026-12-28")).toBe(true);
    expect(runsOn(refresh, "2026-12-29")).toBe(false);
    const all = TASKS.map((t) => ({
      workflow: t.workflow,
      at: "2026-12-28T03:00:00Z",
      status: "completed",
      conclusion: t.key === "blog-refresh" ? "failure" : "success",
      url: "https://github.com/run",
    })).filter((r) => r.workflow !== "translation-fix.yml");
    const [mon, tue] = buildDays({ ...empty, runs: all }, lastDays(2, now), now);
    expect(mon.tasks).toEqual([
      { label: "Blogvernieuwing", problem: "mislukt", url: "https://github.com/run" },
      { label: "Slechte vertalingen herschrijven", problem: "niet gestart", url: null },
    ]);
    // Today is not over: nothing is "not started" yet.
    expect(tue.tasks).toEqual([]);
    expect(buildDays({ ...empty, runs: null }, lastDays(1, now), now)[0].tasks).toBeNull();
  });

  test("WhatsApp lines: singular and plural, zeros left out", () => {
    const c = {
      guides: 1,
      articles: 0,
      refreshed: 0,
      boosts: 0,
      towns: 6,
      places: 2,
      social: 0,
      partnerMails: 19,
      homeMails: 6,
    };
    const i = { created: 6, updated: 10, removed: 5, ok: 5, feeds: 5, problems: [] };
    expect(overviewLines(c, i)).toEqual([
      "Online laatste 24 u: 1 gids, 6 gemeenten, 2 bedrijfspagina's",
      "Panden: 6 nieuw, 10 gewijzigd, 5 weg (5/5 feeds goed)",
    ]);
    expect(overviewLines({ ...c, guides: 0, towns: 0, places: 0 }, i)[0]).toBe(
      "Online laatste 24 u: niets nieuws",
    );
  });
});
